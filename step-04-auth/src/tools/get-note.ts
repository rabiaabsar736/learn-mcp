import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Person } from "../auth/door.ts";
import { noteNotFound } from "../errors.ts";
import { getNote, noteAsText, noteId, storedNote } from "../notes.ts";

const getNoteInput = z.object({
	id: noteId.describe("The note's ID from list_notes, for example note_1a2b3c4d5e6f"),
});

export function registerGetNote(server: McpServer, person: Person): void {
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
			const note = await getNote(person, id);
			if (note === null) return noteNotFound(id);
			return {
				content: [{ type: "text", text: noteAsText(note) }],
				structuredContent: note,
			};
		},
	);
}
