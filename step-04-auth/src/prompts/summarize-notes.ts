import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

const summarizeNotesArgs = z.object({
	// Some apps send an empty box as "", so an empty name means "all customers".
	customer: z
		.string()
		.trim()
		.max(100)
		.optional()
		.describe(
			"Only summarize notes for this customer, for example Karachi Foods. Leave it empty for all customers.",
		),
});

// A prompt is a ready-made request that a person picks from a menu. The server only
// sends back the text. The model then does the work with the notes tools.
export function registerSummarizeNotes(server: McpServer): void {
	server.registerPrompt(
		"summarize_notes",
		{
			title: "Summarize my notes",
			description: "Asks for a short summary of the customer notes, for one customer or for all.",
			argsSchema: summarizeNotesArgs,
		},
		({ customer }) => {
			// JSON.stringify puts the name in quotes, so it reads as a name and not as
			// part of the instructions.
			const about = customer ? `the customer ${JSON.stringify(customer)}` : "all customers";
			const filter = customer ? `customer set to ${JSON.stringify(customer)} and ` : "";
			return {
				messages: [
					{
						role: "user",
						content: {
							type: "text",
							text: `Summarize my customer notes for ${about}.

1. Call list_notes with ${filter}limit set to 50. It shows only the start of each note.
2. Call get_note for each note whose start isn't enough to understand it. If I attached notes to this chat (note:// resources), use their text and don't open them again.
3. Write a short summary, grouped by customer: what happened, in the order it happened, then what still needs to be done, with the due dates, earliest first.

Use only what the notes say. If there are no matching notes, say so. If list_notes found more notes than it showed, tell me how many are missing from the summary.`,
						},
					},
				],
			};
		},
	);
}
