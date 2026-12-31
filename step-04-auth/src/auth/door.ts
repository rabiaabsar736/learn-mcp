import { requireMcpAuth } from "@better-auth/mcp";
import type { AuthInfo } from "@modelcontextprotocol/server";
import { z } from "zod";
import { type createAuth, COMPANY_CLAIM, NOTES_SCOPE } from "./auth.ts";
import { findRole, role } from "./companies.ts";

// Who is calling. The tools get this from the server, never from the model, so nobody
// can ask for another person's or company's data by typing an ID.
const person = z.object({ userId: z.string().min(1), orgId: z.string().min(1), role });
export type Person = z.infer<typeof person>;

type Serve = (request: Request, authInfo: AuthInfo) => Promise<Response>;

// Checks every request before any MCP code runs. Without a real token for this server the
// answer is 401, with a WWW-Authenticate header that says where to sign in. With a token
// that lacks the "notes" permission it is 403.
export function guard(
	auth: ReturnType<typeof createAuth>,
	baseURL: string,
	serve: Serve,
): (request: Request) => Promise<Response> {
	return requireMcpAuth(
		auth,
		// Better Auth has checked the token by now: its signature, its expiry, who made it,
		// and that it was made for this server.
		async (request, claims) => {
			const userId = claims.sub;
			const orgId = claims[COMPANY_CLAIM];
			if (typeof userId !== "string" || typeof orgId !== "string") return signInAgain(baseURL);

			// The token says which company. Only the member list says if the person is still in
			// it, and as what. We ask on every request, so a change works at once.
			const currentRole = await findRole(orgId, userId);
			if (currentRole === null) return signInAgain(baseURL);

			const caller: Person = { userId, orgId, role: currentRole };
			return serve(request, {
				// The SDK wants the token here, but no tool needs it, so we don't pass it on.
				token: "",
				clientId: String(claims.azp),
				scopes: String(claims.scope ?? "").split(" "),
				extra: { person: caller },
			});
		},
		{ resource: `${baseURL}/mcp`, requiredScopes: [NOTES_SCOPE] },
	);
}

// Reads the person that guard() put there. It throws if there is none, so a tool can never
// run for "nobody", even if someone forgets the guard one day.
export function getPerson(authInfo: AuthInfo | undefined): Person {
	return person.parse(authInfo?.extra?.person);
}

function signInAgain(baseURL: string): Response {
	const message = "You are no longer a member of this company. Please sign in again.";
	return Response.json(
		{ jsonrpc: "2.0", error: { code: -32000, message }, id: null },
		{
			status: 401,
			headers: {
				"WWW-Authenticate": `Bearer error="invalid_token", error_description="${message}", resource_metadata="${baseURL}/.well-known/oauth-protected-resource/mcp"`,
			},
		},
	);
}
