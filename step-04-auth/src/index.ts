import { McpServer, type McpRequestContext } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { env } from "cloudflare:workers";
import { createAuth } from "./auth/auth.ts";
import { ensureCompany, listCompanyIds } from "./auth/companies.ts";
import { getPerson, guard } from "./auth/door.ts";
import { servePage } from "./auth/pages.ts";
import { registerSummarizeNotes } from "./prompts/summarize-notes.ts";
import { registerNoteResources } from "./resources/notes.ts";
import { registerCreateNote } from "./tools/create-note.ts";
import { registerDeleteNote } from "./tools/delete-note.ts";
import { registerGetNote } from "./tools/get-note.ts";
import { registerListCompanyMembers } from "./tools/list-company-members.ts";
import { registerListNotes } from "./tools/list-notes.ts";

// The factory: the handler calls this for EVERY request, so each request gets
// its own new McpServer and no two users ever share one.
function createServer({ authInfo }: McpRequestContext): McpServer {
	// Who is calling. This throws if the request didn't come through the guard below.
	const person = getPerson(authInfo);
	const server = new McpServer(
		{ name: "learn-mcp-step-04", version: "1.0.0" },
		// We send no "the list changed" messages. The handler below would send them to
		// everyone who is listening, so one company would notice when another one works.
		{ capabilities: { resources: { listChanged: false } } },
	);
	registerListNotes(server, person);
	registerGetNote(server, person);
	registerCreateNote(server, person);
	registerDeleteNote(server, person);
	registerListCompanyMembers(server, person);
	registerNoteResources(server, person);
	registerSummarizeNotes(server);
	return server;
}

// The handler is created once, when the Worker starts. That is safe because it
// holds no data about any request. The notes are in Workers KV, never in a
// variable here. It answers at /mcp, and 404 anywhere else.
//
// No CORS headers: Claude and ChatGPT call us from their own servers, so no web page needs
// permission to read our answers.
const handler = createMcpHandler(createServer, { corsOptions: false });

// The sign-in server is built again for every request. On Workers, one that is kept
// between requests can hang, because a database call belongs to the request that made it.
function authForThisRequest() {
	return createAuth({
		database: env.AUTH_DB,
		baseURL: env.BETTER_AUTH_URL,
		secret: env.BETTER_AUTH_SECRET,
		googleClientId: env.GOOGLE_CLIENT_ID,
		googleClientSecret: env.GOOGLE_CLIENT_SECRET,
		ensureCompany,
		listCompanyIds,
	});
}

export default {
	async fetch(request) {
		const { pathname } = new URL(request.url);
		// Better Auth answers these: signing in, tokens, and the public documents that tell
		// an app where to sign in.
		if (pathname.startsWith("/api/auth/") || pathname.startsWith("/.well-known/")) {
			return authForThisRequest().handler(request);
		}
		if (pathname === "/mcp") {
			const checkThenServe = guard(authForThisRequest(), env.BETTER_AUTH_URL, (allowed, authInfo) =>
				handler.fetch(allowed, { authInfo }),
			);
			return checkThenServe(request);
		}
		return servePage(request) ?? new Response("Not found", { status: 404 });
	},
} satisfies ExportedHandler;
