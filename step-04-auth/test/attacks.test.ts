import { env } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { findRole } from "../src/auth/companies.ts";
import {
	APP_ID,
	APP_RETURN,
	askForToken,
	BASE,
	Browser,
	callWorker,
	connect,
	pretendInternet,
	sendMcp,
	signIn,
	answerAllow,
	swapCode,
} from "./sign-in.ts";

// The security review, as tests. Each one tries something an attacker would try.

afterEach(() => {
	vi.restoreAllMocks();
});

const authorize = (changes: Record<string, string>) =>
	callWorker(
		`/api/auth/oauth2/authorize?${new URLSearchParams({
			client_id: APP_ID,
			response_type: "code",
			redirect_uri: APP_RETURN,
			scope: "notes",
			state: "s",
			resource: `${BASE}/mcp`,
			code_challenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
			code_challenge_method: "S256",
			...changes,
		})}`,
		{ headers: { "Sec-Fetch-Mode": "navigate" } },
	);

const register = (redirect: string, headers: Record<string, string> = {}) =>
	callWorker("/api/auth/oauth2/register", {
		method: "POST",
		headers: { "Content-Type": "application/json", ...headers },
		body: JSON.stringify({
			client_name: "Claude",
			redirect_uris: [redirect],
			token_endpoint_auth_method: "none",
		}),
	});

describe("sending people back", () => {
	it.each([
		"https://evil.example/callback",
		"https://claude.ai.evil.example/api/mcp/auth_callback",
		"https://claude.ai/api/mcp/auth_callback/../../../evil",
		"http://claude.ai/api/mcp/auth_callback",
	])("never goes to %s, which the app didn't list", async (redirect_uri) => {
		pretendInternet("x@example.com");
		const response = await authorize({ redirect_uri });
		const goesTo = new URL(response.headers.get("Location") ?? "/none", BASE);
		expect(goesTo.origin).toBe(BASE);
		expect(goesTo.pathname).not.toBe("/sign-in");
	});

	it("doesn't let the sign-in with Google end at another site", async () => {
		const response = await new Browser().post("/api/auth/sign-in/social", {
			provider: "google",
			callbackURL: "https://evil.example",
		});
		expect(response.status).toBe(403);
	});

	it.each(["javascript:alert(1)", "http://evil.example/callback", "data:text/html,x"])(
		"doesn't register an app that wants people sent to %s",
		async (redirect) => {
			expect((await register(redirect)).status).toBe(400);
		},
	);
});

describe("stolen things", () => {
	it("doesn't start a sign-in without PKCE, which protects the one-time code", async () => {
		pretendInternet("x@example.com");
		const response = await authorize({ code_challenge: "", code_challenge_method: "" });
		const goesTo = new URL(response.headers.get("Location") ?? "/none", BASE);
		expect(goesTo.pathname).not.toBe("/sign-in");
	});

	it("doesn't swap a one-time code for someone who doesn't know the app's secret text", async () => {
		pretendInternet("thief@example.com");
		const browser = new Browser();
		const back = await answerAllow(browser, await signIn(browser), true);
		const response = await askForToken({
			grant_type: "authorization_code",
			code: back.searchParams.get("code") ?? "",
			redirect_uri: APP_RETURN,
			code_verifier: "a-wrong-guess-that-is-long-enough-to-be-allowed-1234567890",
		});
		expect(response.status).toBeGreaterThanOrEqual(400);
	});

	it("doesn't swap the same code twice", async () => {
		pretendInternet("twice@example.com");
		const browser = new Browser();
		const back = await answerAllow(browser, await signIn(browser), true);
		await swapCode(back);
		await expect(swapCode(back)).rejects.toThrow();
	});

	it("doesn't open the notes with the other tokens and cookies of a signed-in person", async () => {
		const { browser, received } = await connect("other@example.com");
		const cookieOnly = await browser.post("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" });
		expect(cookieOnly.status).toBe(401);

		// Better Auth can also make a token for the browser. It is real, but not for /mcp.
		const made = await browser.open("/api/auth/token");
		if (made.ok) {
			const { token } = z.object({ token: z.string() }).parse(await made.json());
			expect((await sendMcp(token, 1, "tools/list")).status).toBe(401);
		}
		expect((await sendMcp(received.refresh_token, 1, "tools/list")).status).toBe(401);
	});
});

describe("getting into another company, or getting a higher role", () => {
	it("is refused for an outsider and for an ordinary member", async () => {
		const ali = await connect("ali@example.com");
		const omar = await connect("omar@example.com");
		const sara = await connect("sara@example.com");
		await env.AUTH_DB.prepare(
			"UPDATE member SET organizationId = ?, role = 'member' WHERE userId = ?",
		)
			.bind(ali.orgId, sara.userId)
			.run();
		const memberId = await env.AUTH_DB.prepare("SELECT id FROM member WHERE userId = ?")
			.bind(sara.userId)
			.first<string>("id");
		const organizationId = ali.orgId;

		for (const { browser } of [omar, sara]) {
			for (const [path, body] of [
				["update-member-role", { organizationId, memberId, role: "admin" }],
				["invite-member", { organizationId, email: "omar@example.com", role: "admin" }],
				["remove-member", { organizationId, memberIdOrEmail: "ali@example.com" }],
				["add-member", { organizationId, userId: omar.userId, role: "admin" }],
				["delete", { organizationId }],
				["create", { name: "Mine", slug: "mine" }],
			] as const) {
				const response = await browser.post(`/api/auth/organization/${path}`, body);
				expect(response.status, path).toBeGreaterThanOrEqual(400);
			}
		}
		expect(await findRole(organizationId, sara.userId)).toBe("member");
		expect(await findRole(organizationId, ali.userId)).toBe("admin");
		expect(await findRole(organizationId, omar.userId)).toBeNull();
	});
});

describe("other websites", () => {
	it("can't read an answer from the notes in somebody's browser", async () => {
		const { received } = await connect("cors@example.com");
		const open = await sendMcp(received.access_token, 1, "tools/list");
		expect(open.status).toBe(200);
		expect(open.headers.get("Access-Control-Allow-Origin")).toBeNull();
		expect((await sendMcp(null, 1, "tools/list")).headers.get("Access-Control-Allow-Origin")).toBeNull();
	});

	it("can't press the Allow button for a signed-in person", async () => {
		pretendInternet("csrf@example.com");
		const browser = new Browser();
		const page = await signIn(browser);
		expect(page.pathname).toBe("/allow");
		const press = (Origin: string) =>
			browser.open("/api/auth/oauth2/consent", {
				method: "POST",
				headers: { "Content-Type": "application/json", Origin },
				body: JSON.stringify({ accept: true, oauth_query: page.search.slice(1) }),
			});
		expect((await press("https://evil.example")).status).toBe(403);
		// The very same request from our own page works, so only the website made the difference.
		expect((await press(BASE)).status).toBe(200);
	});
});

describe("asking too often", () => {
	it("is stopped, even when the caller invents a new address each time", async () => {
		const answers: number[] = [];
		for (let i = 0; i < 7; i++) {
			const response = await register("https://app.example/callback", {
				"CF-Connecting-IP": "203.0.113.7",
				"X-Forwarded-For": `198.51.100.${i}`,
			});
			answers.push(response.status);
		}
		expect(answers.slice(0, 5)).not.toContain(429);
		expect(answers.slice(5)).toEqual([429, 429]);
	});
});
