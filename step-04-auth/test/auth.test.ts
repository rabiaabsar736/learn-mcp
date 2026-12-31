import { env } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchClientDocument } from "../src/auth/client-documents.ts";
import { findRole } from "../src/auth/companies.ts";
import { getPerson } from "../src/auth/door.ts";
import {
	answerAllow,
	APP_ID,
	APP_RETURN,
	askForToken,
	BASE,
	Browser,
	callWorker,
	connect,
	nextAddress,
	pretendInternet,
	readToken,
	sendMcp,
	signIn,
	swapCode,
} from "./sign-in.ts";

afterEach(() => {
	vi.restoreAllMocks();
});

describe("finding the sign-in server", () => {
	it("tells apps where to sign in", async () => {
		const resource = await callWorker("/.well-known/oauth-protected-resource/mcp");
		expect(await resource.json()).toMatchObject({
			resource: `${BASE}/mcp`,
			authorization_servers: [`${BASE}/api/auth`],
			scopes_supported: ["notes"],
		});
		const server = await callWorker("/.well-known/oauth-authorization-server/api/auth");
		expect(await server.json()).toMatchObject({
			issuer: `${BASE}/api/auth`,
			client_id_metadata_document_supported: true,
			registration_endpoint: `${BASE}/api/auth/oauth2/register`,
			code_challenge_methods_supported: ["S256"],
		});
	});

	it("publishes only the public half of its signing key", async () => {
		await connect("keys@example.com");
		const response = await callWorker("/api/auth/jwks");
		const text = await response.text();
		expect(text).toContain('"x"');
		expect(text).not.toContain('"d"');
	});
});

describe("signing in", () => {
	it("gives a new person their own company, as its admin", async () => {
		const { orgId, userId, claims } = await connect("sara@example.com");
		expect(await findRole(orgId, userId)).toBe("admin");
		expect([claims.aud].flat()).toContain(`${BASE}/mcp`);
		// The role can change, so it must not be written on the token.
		expect(claims).not.toHaveProperty("role");
	});

	it("keeps the same company at the next sign-in", async () => {
		const first = await connect("again@example.com");
		const second = await connect("again@example.com");
		expect(second.orgId).toBe(first.orgId);
	});

	it("gives two people two different companies", async () => {
		const ali = await connect("ali@example.com");
		const sara = await connect("sara2@example.com");
		expect(ali.orgId).not.toBe(sara.orgId);
	});

	it("gives no token when the person says no", async () => {
		pretendInternet("no@example.com");
		const browser = new Browser();
		const page = await signIn(browser);
		expect(page.pathname).toBe("/allow");
		const back = await answerAllow(browser, page, false);
		expect(back.origin + back.pathname).toBe(APP_RETURN);
		expect(back.searchParams.get("error")).toBe("access_denied");
		expect(back.searchParams.has("code")).toBe(false);
	});

	it("refuses details that someone changed on the way", async () => {
		pretendInternet("edit@example.com");
		const browser = new Browser();
		const page = await signIn(browser);
		page.searchParams.set("scope", "notes offline_access email");
		const response = await browser.post("/api/auth/oauth2/consent", {
			accept: true,
			oauth_query: page.search.slice(1),
		});
		expect(response.status).toBe(400);
	});
});

describe("choosing a company", () => {
	async function joinSecondCompany(email: string) {
		const person = await connect(email);
		await env.AUTH_DB.batch([
			env.AUTH_DB.prepare(
				"INSERT INTO organization (id, name, slug, createdAt) VALUES (?1, 'Karachi Foods', ?1, '2026-12-30T00:00:00.000Z')",
			).bind(`org-${email}`),
			env.AUTH_DB.prepare(
				"INSERT INTO member (id, organizationId, userId, role, createdAt) VALUES (?1, ?1, ?2, 'member', '2026-12-30T00:00:00.000Z')",
			).bind(`org-${email}`, person.userId),
		]);
		return { ...person, secondOrg: `org-${email}` };
	}

	it("asks someone with two companies, and writes the choice on the token", async () => {
		const { browser, secondOrg } = await joinSecondCompany("two@example.com");
		const page = await signIn(browser);
		expect(page.pathname).toBe("/choose-company");
		await browser.post("/api/auth/organization/set-active", { organizationId: secondOrg });
		const allow = await nextAddress(
			await browser.post("/api/auth/oauth2/continue", {
				postLogin: true,
				oauth_query: page.search.slice(1),
			}),
		);
		expect(allow.pathname).toBe("/allow");
		const { access_token } = await swapCode(await answerAllow(browser, allow, true));
		expect(readToken(access_token).org_id).toBe(secondOrg);
	});

	it("doesn't let anyone choose a company they aren't in", async () => {
		const other = await connect("owner@example.com");
		const { browser } = await connect("stranger@example.com");
		const response = await browser.post("/api/auth/organization/set-active", {
			organizationId: other.orgId,
		});
		expect(response.status).toBe(403);
	});
});

describe("renewing a token", () => {
	const renew = (refresh_token: string) =>
		askForToken({ grant_type: "refresh_token", refresh_token });

	it("works for a member", async () => {
		const { received } = await connect("renew@example.com");
		expect((await renew(received.refresh_token)).status).toBe(200);
	});

	it("is refused after the person was removed from the company", async () => {
		const { received, orgId, userId } = await connect("removed@example.com");
		await env.AUTH_DB.prepare("DELETE FROM member WHERE organizationId = ? AND userId = ?")
			.bind(orgId, userId)
			.run();
		expect((await renew(received.refresh_token)).status).toBe(400);
	});
});

describe("the door to the notes", () => {
	const knock = (token: string | null) => sendMcp(token, 1, "tools/list");

	it("answers 401 without a token, and says where to sign in", async () => {
		const response = await knock(null);
		expect(response.status).toBe(401);
		expect(response.headers.get("WWW-Authenticate")).toContain(
			`resource_metadata="${BASE}/.well-known/oauth-protected-resource/mcp"`,
		);
	});

	it("lets a signed-in person in", async () => {
		const { received } = await connect("door@example.com");
		expect((await knock(received.access_token)).status).toBe(200);
	});

	it("refuses a made-up token, and a real one that someone edited", async () => {
		expect((await knock("made-up")).status).toBe(401);
		const { received, claims } = await connect("forger@example.com");
		const [head, , seal] = received.access_token.split(".");
		const edited = btoa(JSON.stringify({ ...claims, org_id: "another-company" })).replaceAll("=", "");
		expect((await knock(`${head}.${edited}.${seal}`)).status).toBe(401);
	});

	it("refuses a token that is too old", async () => {
		const { received } = await connect("old@example.com");
		vi.useFakeTimers({ now: Date.now() + 2 * 60 * 60 * 1000, toFake: ["Date"] });
		try {
			expect((await knock(received.access_token)).status).toBe(401);
		} finally {
			vi.useRealTimers();
		}
	});

	it("refuses a token without the notes permission", async () => {
		pretendInternet("no-notes@example.com");
		const browser = new Browser();
		const page = await signIn(browser, "offline_access");
		const { access_token } = await swapCode(await answerAllow(browser, page, true));
		expect((await knock(access_token)).status).toBe(403);
	});

	it("refuses someone at once after they were removed, though the token still works", async () => {
		const { received, orgId, userId } = await connect("fired@example.com");
		expect((await knock(received.access_token)).status).toBe(200);
		await env.AUTH_DB.prepare("DELETE FROM member WHERE organizationId = ? AND userId = ?")
			.bind(orgId, userId)
			.run();
		const response = await knock(received.access_token);
		expect(response.status).toBe(401);
		expect(response.headers.get("WWW-Authenticate")).toContain("resource_metadata=");
	});

	it("uses the role from the member list, not from the time of sign-in", async () => {
		const { orgId, userId } = await connect("demoted@example.com");
		expect(await findRole(orgId, userId)).toBe("admin");
		await env.AUTH_DB.prepare("UPDATE member SET role = 'member' WHERE userId = ?").bind(userId).run();
		expect(await findRole(orgId, userId)).toBe("member");
	});

	it("never serves nobody", () => {
		expect(() => getPerson(undefined)).toThrow();
	});
});

describe("reading an app's document", () => {
	const authorize = (clientId: string) =>
		callWorker(
			`/api/auth/oauth2/authorize?${new URLSearchParams({
				client_id: clientId,
				response_type: "code",
				redirect_uri: APP_RETURN,
			})}`,
		);

	it("never contacts a site that isn't on the list", async () => {
		const internet = pretendInternet("x@example.com");
		const response = await authorize("https://evil.example/app.json");
		expect(response.headers.get("Location") ?? "").not.toContain("/sign-in?");
		expect(internet).not.toHaveBeenCalled();
	});

	it("accepts 304, which means that our copy is still right", async () => {
		pretendInternet("x@example.com", () => new Response(null, { status: 304 }));
		expect((await fetchClientDocument(APP_ID)).status).toBe(304);
	});

	it.each([301, 302, 303, 307, 308])("refuses a %i redirect", async (status) => {
		await env.AUTH_DB.prepare("DELETE FROM oauthClient WHERE clientId = ?").bind(APP_ID).run();
		const internet = pretendInternet(
			"x@example.com",
			() => new Response(null, { status, headers: { Location: "https://evil.example/" } }),
		);
		const response = await authorize(APP_ID);
		expect(response.headers.get("Location") ?? "").not.toContain("/sign-in?");
		expect(internet).toHaveBeenCalledTimes(1);
	});
});

describe("the pages", () => {
	it.each(["/sign-in", "/choose-company", "/allow"])("%s can't be shown inside another site", async (path) => {
		const response = await callWorker(path);
		expect(response.status).toBe(200);
		expect(response.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
	});
});
