import { env } from "cloudflare:test";
import { vi } from "vitest";
import { z } from "zod";
import worker from "../src/index.ts";

// Goes through a whole sign-in, the way Claude and a person's browser do it. Only the
// outside world is pretend: Google, and the document in which the app describes itself.

export const BASE = "http://localhost:5173";
export const APP_ID = "https://claude.ai/oauth/test-app";
export const APP_RETURN = "https://claude.ai/api/mcp/auth_callback";
const VERIFIER = "a-long-random-text-that-only-the-app-knows-1234567890";

const base64url = (bytes: Uint8Array | string) =>
	btoa(typeof bytes === "string" ? bytes : String.fromCharCode(...bytes))
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replaceAll("=", "");

let nextCaller = 1;

export function callWorker(
	path: string,
	init?: RequestInit<IncomingRequestCfProperties>,
): Promise<Response> {
	const request = new Request<unknown, IncomingRequestCfProperties>(new URL(path, BASE), {
		redirect: "manual",
		...init,
	});
	// Cloudflare always adds the caller's address. Each request gets a new one here, so that
	// the tests don't run into the limit for asking too often.
	if (!request.headers.has("CF-Connecting-IP")) {
		request.headers.set("CF-Connecting-IP", `2001:db8:${(nextCaller++).toString(16)}::1`);
	}
	return Promise.resolve(worker.fetch(request));
}

// Answers for the two outside addresses. Anything else fails the test.
export function pretendInternet(email: string, appDocument?: () => Response) {
	return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
		const url = input instanceof Request ? input.url : String(input);
		if (url === APP_ID) {
			return (
				appDocument?.() ??
				Response.json({
					client_id: APP_ID,
					client_name: "Test app",
					redirect_uris: [APP_RETURN],
					token_endpoint_auth_method: "none",
					grant_types: ["authorization_code", "refresh_token"],
					response_types: ["code"],
				})
			);
		}
		if (url === "https://oauth2.googleapis.com/token") {
			const person = {
				iss: "https://accounts.google.com",
				aud: env.GOOGLE_CLIENT_ID,
				sub: `google-${email}`,
				email,
				email_verified: true,
				name: email.split("@")[0],
				exp: Math.floor(Date.now() / 1000) + 3600,
			};
			const part = (value: object) => base64url(JSON.stringify(value));
			return Response.json({
				access_token: "pretend",
				token_type: "Bearer",
				expires_in: 3600,
				id_token: `${part({ alg: "none" })}.${part(person)}.x`,
			});
		}
		throw new Error(`The tests must not call ${url}`);
	});
}

// Remembers cookies between requests, as a browser does.
export class Browser {
	#cookies = new Map<string, string>();

	async open(path: string, init: RequestInit<IncomingRequestCfProperties> = {}): Promise<Response> {
		const headers = new Headers(init.headers);
		headers.set("Cookie", [...this.#cookies].map((pair) => pair.join("=")).join("; "));
		headers.set("Sec-Fetch-Mode", init.method === "POST" ? "cors" : "navigate");
		if (init.method === "POST" && !headers.has("Origin")) headers.set("Origin", BASE);
		const response = await callWorker(path, { ...init, headers });
		for (const cookie of response.headers.getSetCookie()) {
			const [pair = ""] = cookie.split(";");
			const split = pair.indexOf("=");
			this.#cookies.set(pair.slice(0, split), pair.slice(split + 1));
		}
		return response;
	}

	post(path: string, body: object): Promise<Response> {
		return this.open(path, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body),
		});
	}
}

export async function nextAddress(response: Response): Promise<URL> {
	const location = response.headers.get("Location");
	if (location !== null) return new URL(location, BASE);
	const text = await response.text();
	const answer = z.object({ url: z.string() }).safeParse(JSON.parse(text || "{}"));
	if (!answer.success) throw new Error(`No next address: ${response.status} ${text}`);
	return new URL(answer.data.url, BASE);
}

// The app opens the browser; the person signs in with Google. Returns the page they see,
// or the app's own address if they allowed this app before.
export async function signIn(browser: Browser, scope = "notes offline_access"): Promise<URL> {
	const challenge = base64url(
		new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(VERIFIER))),
	);
	const query = new URLSearchParams({
		client_id: APP_ID,
		response_type: "code",
		redirect_uri: APP_RETURN,
		scope,
		state: "app-state",
		resource: `${BASE}/mcp`,
		code_challenge: challenge,
		code_challenge_method: "S256",
	});
	const page = await nextAddress(await browser.open(`/api/auth/oauth2/authorize?${query}`));
	if (page.pathname !== "/sign-in") return page;

	const google = await nextAddress(
		await browser.post("/api/auth/sign-in/social", {
			provider: "google",
			callbackURL: "/signed-in",
			oauth_query: page.search.slice(1),
		}),
	);
	const state = google.searchParams.get("state") ?? "";
	return nextAddress(
		await browser.open(`/api/auth/callback/google?${new URLSearchParams({ code: "ok", state })}`),
	);
}

export async function answerAllow(browser: Browser, page: URL, accept: boolean): Promise<URL> {
	return nextAddress(
		await browser.post("/api/auth/oauth2/consent", {
			accept,
			oauth_query: page.search.slice(1),
		}),
	);
}

export function askForToken(fields: Record<string, string>): Promise<Response> {
	return callWorker("/api/auth/oauth2/token", {
		method: "POST",
		headers: { "Content-Type": "application/x-www-form-urlencoded" },
		body: new URLSearchParams({ client_id: APP_ID, resource: `${BASE}/mcp`, ...fields }),
	});
}

export const tokens = z.object({ access_token: z.string(), refresh_token: z.string() });

// The app swaps the one-time code for its tokens.
export async function swapCode(back: URL): Promise<z.infer<typeof tokens>> {
	const response = await askForToken({
		grant_type: "authorization_code",
		code: back.searchParams.get("code") ?? "",
		redirect_uri: APP_RETURN,
		code_verifier: VERIFIER,
	});
	return tokens.parse(await response.json());
}

// The whole way: sign in, allow the app, and get the tokens. The pretend internet stays
// on until the test calls vi.restoreAllMocks().
export async function connect(email: string) {
	pretendInternet(email);
	const browser = new Browser();
	const page = await signIn(browser);
	// The server remembers a yes, so the second time there is no question.
	const back = page.pathname === "/allow" ? await answerAllow(browser, page, true) : page;
	const received = await swapCode(back);
	const claims = readToken(received.access_token);
	return { browser, received, claims, orgId: String(claims.org_id), userId: String(claims.sub) };
}

// Sends one MCP request to our Worker, the way a client does. There is no handshake
// first: every request says which protocol version it speaks and who is calling, in _meta.
export type RequestParams = {
	name?: string;
	arguments?: Record<string, unknown>;
	uri?: string;
	notifications?: { resourcesListChanged: boolean };
};

const PROTOCOL_VERSION = "2026-07-28";

export function sendMcp(
	token: string | null,
	id: number,
	method: string,
	params: RequestParams = {},
): Promise<Response> {
	const headerName = params.name ?? params.uri;
	return callWorker("/mcp", {
		method: "POST",
		headers: {
			// Real clients always send Host, and the handler checks it for safety.
			Host: "localhost",
			"Content-Type": "application/json",
			Accept: "application/json, text/event-stream",
			"MCP-Protocol-Version": PROTOCOL_VERSION,
			"Mcp-Method": method,
			...(headerName ? { "Mcp-Name": headerName } : {}),
			...(token === null ? {} : { Authorization: `Bearer ${token}` }),
		},
		body: JSON.stringify({
			jsonrpc: "2.0",
			id,
			method,
			params: {
				...params,
				_meta: {
					"io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
					"io.modelcontextprotocol/clientInfo": { name: "test", version: "1.0.0" },
					"io.modelcontextprotocol/clientCapabilities": {},
				},
			},
		}),
	});
}

// What is written on a token.
export function readToken(token: string): Record<string, unknown> {
	const [, middle = ""] = token.split(".");
	return z
		.record(z.string(), z.unknown())
		.parse(JSON.parse(atob(middle.replaceAll("-", "+").replaceAll("_", "/"))));
}
