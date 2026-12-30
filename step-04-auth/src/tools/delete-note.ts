import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { noteNotFound } from "../errors.ts";
import { deleteNote, noteId } from "../notes.ts";

const deleteNoteInput = z.object({
	id: noteId.describe("The ID of the note to delete, for example note_1a2b3c4d5e6f"),
});

const deleteNoteOutput = z.object({
	deleted_id: noteId.describe("The ID of the note that was deleted"),
});

// notesChanged tells listening apps that the list of notes is different now.
export function registerDeleteNote(server: McpServer, notesChanged: () => void): void {
	server.registerTool(
		"delete_note",
		{
			title: "Delete a customer note",
			description:
				"Deletes one customer note for good. It can't be undone. Use it only when the user asks to delete or remove a note. It needs the note's ID, which list_notes gives.",
			inputSchema: deleteNoteInput,
			outputSchema: deleteNoteOutput,
			// Tells the app that this call removes something, so it can ask the user first.
			// Deleting the same note twice removes nothing more, so it is idempotent.
			annotations: {
				readOnlyHint: false,
				destructiveHint: true,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async ({ id }) => {
			if (!(await deleteNote(id))) return noteNotFound(id);
			notesChanged();
			return {
				content: [{ type: "text", text: `Deleted ${id}.` }],
				structuredContent: { deleted_id: id },
			};
		},
	);
}
