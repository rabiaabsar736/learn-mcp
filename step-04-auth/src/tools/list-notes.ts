import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Person } from "../auth/door.ts";
import { listNotes, noteSummary, noteType } from "../notes.ts";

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

const listNotesOutput = z.object({
	notes: z.array(noteSummary).describe("The notes shown, newest first"),
	total_matches: z
		.number()
		.int()
		.describe("How many notes match. More than the notes shown means some were left out."),
});

export function registerListNotes(server: McpServer, person: Person): void {
	server.registerTool(
		"list_notes",
		{
			title: "List customer notes",
			description:
				"Lists or finds customer notes, newest first, by customer name or type. Use it when the user asks which notes there are, or about a customer without giving a note ID. Returns each note's ID and only the start of its text. For the full text of one note, use get_note.",
			inputSchema: listNotesInput,
			outputSchema: listNotesOutput,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async ({ customer, type, limit }) => {
			const wanted = customer?.toLowerCase();
			const matches = (await listNotes(person)).filter(
				(note) =>
					(wanted === undefined || note.customer.toLowerCase().includes(wanted)) &&
					(type === undefined || note.type === type),
			);
			if (matches.length === 0) {
				// Finding nothing isn't an error, but the model still needs a next step.
				const hint =
					customer === undefined && type === undefined
						? "There are no notes yet."
						: "No notes match. Try a shorter part of the customer's name, or leave out customer and type to see all notes.";
				return {
					content: [{ type: "text", text: hint }],
					structuredContent: { notes: [], total_matches: 0 },
				};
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
				structuredContent: { notes: shown, total_matches: matches.length },
			};
		},
	);
}
