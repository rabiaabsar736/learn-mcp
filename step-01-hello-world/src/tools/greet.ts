import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

// Zod checks the input before our code runs, and the model reads the same schema
// (with its descriptions) to learn how to call the tool.
const greetInput = z.object({
	name: z
		.string()
		.trim()
		.min(1)
		.max(100)
		.describe("The name of the person to greet, for example Ayesha"),
});

const greetOutput = z.object({
	greeting: z.string().describe("The finished greeting"),
});

export function registerGreet(server: McpServer): void {
	server.registerTool(
		"greet",
		{
			title: "Greet someone",
			description:
				"Returns a friendly greeting for one person. Use it when the user asks to greet, welcome or say hello to someone by name.",
			inputSchema: greetInput,
			outputSchema: greetOutput,
			// Hints for the client: this tool changes nothing and uses no outside system.
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async ({ name }) => {
			const greeting = `Hello, ${name}! Welcome to Stockroom.`;
			return {
				// Text for people to read, and the same answer as data for programs.
				content: [{ type: "text", text: greeting }],
				structuredContent: { greeting },
			};
		},
	);
}
