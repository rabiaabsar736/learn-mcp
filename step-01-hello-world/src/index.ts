import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { registerGetTime } from "./tools/get-time.ts";
import { registerGreet } from "./tools/greet.ts";

// The factory: the handler calls this for EVERY request, so each request gets
// its own new McpServer and no two users ever share one.
function createServer(): McpServer {
	const server = new McpServer({ name: "learn-mcp-step-01", version: "1.0.0" });
	registerGreet(server);
	registerGetTime(server);
	return server;
}

// The handler is created once, when the Worker starts. That is safe because it
// holds no data about any request. It answers at /mcp, and 404 anywhere else.
const handler = createMcpHandler(createServer);

export default {
	fetch(request, env, ctx) {
		return handler(request, env, ctx);
	},
} satisfies ExportedHandler;
