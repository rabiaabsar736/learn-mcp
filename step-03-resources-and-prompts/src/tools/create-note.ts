import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { createNote, noteType, storedNote } from "../notes.ts";

const createNoteInput = z.object({
	customer: z
		.string()
		.trim()
		.min(1, "The customer name is empty. Send the name of the shop or business.")
		.max(100)
		.describe("The name of the shop or business, for example Karachi Foods"),
	note: z
		.string()
		.trim()
		.min(1, "The note is empty. Say what happened and what needs to happen next.")
		.max(2000)
		.describe(
			"What happened and what needs to happen next, for example: Called Ali, wants a price list on Friday",
		),
	type: noteType.describe(
		"call: a phone call. visit: a meeting in person. follow-up: something still to do, with no new call or visit.",
	),
	due_date: z.iso
		.date(
			"This is not a real date in the form YYYY-MM-DD, for example 2027-01-15. Work out the date and try again, or leave due_date out.",
		)
		.optional()
		.describe(
			"The deadline as YYYY-MM-DD, for example 2027-01-15. Leave it out when no deadline is mentioned.",
		),
});

// notesChanged tells listening apps that the list of notes is different now.
export function registerCreateNote(server: McpServer, notesChanged: () => void): void {
	server.registerTool(
		"create_note",
		{
			title: "Create a customer note",
			description:
				"Saves a new note about one customer. Use it when the user wants to write down, record, log or remember a call, a visit or a follow-up. Returns the saved note with its ID. It can't change a note that already exists.",
			inputSchema: createNoteInput,
			outputSchema: storedNote,
			// It adds a note but never changes or removes one, so it isn't destructive.
			// It isn't idempotent: calling it twice saves two notes.
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				idempotentHint: false,
				openWorldHint: false,
			},
		},
		async (input) => {
			const note = await createNote(input);
			notesChanged();
			const due = note.due_date ? `, due ${note.due_date}` : "";
			return {
				content: [
					{
						type: "text",
						text: `Saved ${note.id}: ${note.type} note for ${note.customer}${due}. Created at ${note.created_at}.`,
					},
				],
				structuredContent: note,
			};
		},
	);
}
