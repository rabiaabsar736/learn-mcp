import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { listNotes, noteType } from "../notes.ts";

const listNotesInput = z.object({
	customer: z
		.string()
		.trim()
		.min(1)
		.max(100)
		.optional()
		.describe(
			"Only notes whose customer name contains this text, for example Karachi. Capital letters don't matter.",
		),
	type: noteType.optional().describe("Only notes of this type"),
	limit: z
		.number()
		.int()
		.min(1)
		.max(50)
		.default(20)
		.describe("The most notes to return, from 1 to 50"),
});

export function registerListNotes(server: McpServer): void {
	server.registerTool(
		"list_notes",
		{
			title: "List customer notes",
			description:
				"Lists or finds customer notes, newest first, by customer name or type. Use it when the user asks which notes there are, or about a customer without giving a note ID. Returns each note's ID and only the start of its text. For the full text of one note, use get_note.",
			inputSchema: listNotesInput,
		},
		async ({ customer, type, limit }) => {
			const wanted = customer?.toLowerCase();
			const matches = (await listNotes()).filter(
				(note) =>
					(wanted === undefined || note.customer.toLowerCase().includes(wanted)) &&
					(type === undefined || note.type === type),
			);
			if (matches.length === 0) {
				return { content: [{ type: "text", text: "No notes match." }] };
			}

			const shown = matches.slice(0, limit);
			const lines = shown.map((note) => {
				const due = note.due_date ? ` | due ${note.due_date}` : "";
				return `${note.id} | ${note.customer} | ${note.type}${due} | ${note.preview}`;
			});
			// Say when notes were left out, so the model doesn't think it saw them all.
			return {
				content: [
					{
						type: "text",
						text: `Showing ${shown.length} of ${matches.length} notes.\n${lines.join("\n")}`,
					},
				],
			};
		},
	);
}
