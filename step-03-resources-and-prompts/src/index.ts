import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { registerSummarizeNotes } from "./prompts/summarize-notes.ts";
import { registerNoteResources } from "./resources/notes.ts";
import { registerCreateNote } from "./tools/create-note.ts";
import { registerDeleteNote } from "./tools/delete-note.ts";
import { registerGetNote } from "./tools/get-note.ts";
import { registerListNotes } from "./tools/list-notes.ts";

// The factory: the handler calls this for EVERY request, so each request gets
// its own new McpServer and no two users ever share one.
function createServer(): McpServer {
	const server = new McpServer({ name: "learn-mcp-step-03", version: "1.0.0" });
	registerListNotes(server);
	registerGetNote(server);
	registerCreateNote(server, notesChanged);
	registerDeleteNote(server, notesChanged);
	registerNoteResources(server);
	registerSummarizeNotes(server);
	return server;
}

// The handler is created once, when the Worker starts. That is safe because it
// holds no data about any request. The notes are in Workers KV, never in a
// variable here. It answers at /mcp, and 404 anywhere else.
const handler = createMcpHandler(createServer);

// Tells apps that the list of notes changed. It reaches only apps that hold a
// subscriptions/listen stream open on this same handler, in the same running copy of
// the Worker. Other apps see the change the next time they ask for the list.
function notesChanged(): void {
	handler.notify.resourcesChanged();
}

export default {
	fetch(request, env, ctx) {
		return handler(request, env, ctx);
	},
} satisfies ExportedHandler;
