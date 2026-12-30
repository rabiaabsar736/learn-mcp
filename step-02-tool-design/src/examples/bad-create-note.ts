// DON'T COPY THIS. It is create_note, badly designed on purpose, so that it can be
// compared with the good one in ../tools/create-note.ts. See TOOL-DESIGN.md.
//
// index.ts never registers it, so no app can see it or call it.
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

const processEntryInput = z.object({
	// Problem: which data? Nothing says that a customer and a note are needed.
	data: z.string(),
	// Problem: any text is accepted, so "call", "Phone" and "email" all get in.
	type: z.string().optional(),
	// Problem: "Friday", "soon" and "2027-02-30" are all accepted as dates.
	date: z.string().optional(),
});

export function registerProcessEntry(server: McpServer): void {
	server.registerTool(
		// Problem: people say "note", "write down" or "remember", never "process entry".
		"process_entry",
		{
			// Problem: it doesn't say what an entry is, or when to use the tool.
			description: "Processes an entry in the system.",
			inputSchema: processEntryInput,
			// Problem: no annotations, so an app can't tell whether this only reads,
			// adds something or deletes something.
		},
		async () => {
			// Problem: no ID comes back, so the model can't open or delete the note
			// later. (This example doesn't save anything.)
			return { content: [{ type: "text", text: "OK" }] };
		},
	);
}
