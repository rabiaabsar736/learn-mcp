import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { getNote, noteId, storedNote } from "../notes.ts";

const getNoteInput = z.object({
	id: noteId.describe("The note's ID from list_notes, for example note_1a2b3c4d5e6f"),
});

export function registerGetNote(server: McpServer): void {
	server.registerTool(
		"get_note",
		{
			title: "Read one customer note",
			description:
				"Opens one customer note and returns its full text. Use it when the user wants to read a note or its details, and the note's ID is known. Without an ID, find the note with list_notes.",
			inputSchema: getNoteInput,
			outputSchema: storedNote,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async ({ id }) => {
			const note = await getNote(id);
			if (note === null) {
				return {
					isError: true,
					content: [{ type: "text", text: `No note has the ID ${id}.` }],
				};
			}
			const due = note.due_date ? `\nDue: ${note.due_date}` : "";
			return {
				content: [
					{
						type: "text",
						text: `ID: ${note.id}\nCustomer: ${note.customer}\nType: ${note.type}${due}\nCreated: ${note.created_at}\nNote: ${note.note}`,
					},
				],
				structuredContent: note,
			};
		},
	);
}
