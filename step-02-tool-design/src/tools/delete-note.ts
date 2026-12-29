import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { deleteNote, noteId } from "../notes.ts";

const deleteNoteInput = z.object({
	id: noteId.describe("The ID of the note to delete, for example note_1a2b3c4d5e6f"),
});

export function registerDeleteNote(server: McpServer): void {
	server.registerTool(
		"delete_note",
		{
			title: "Delete a customer note",
			description:
				"Deletes one customer note for good. It can't be undone. Use it only when the user asks to delete or remove a note. It needs the note's ID, which list_notes gives.",
			inputSchema: deleteNoteInput,
		},
		async ({ id }) => {
			if (!(await deleteNote(id))) {
				return {
					isError: true,
					content: [{ type: "text", text: `No note has the ID ${id}.` }],
				};
			}
			return { content: [{ type: "text", text: `Deleted ${id}.` }] };
		},
	);
}
