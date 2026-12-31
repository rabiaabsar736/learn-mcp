import type { McpServer } from "@modelcontextprotocol/server";
import { ResourceNotFoundError, ResourceTemplate } from "@modelcontextprotocol/server";
import type { Person } from "../auth/door.ts";
import { getNote, listNotes, noteAsText, noteId, type NoteSummary } from "../notes.ts";

// The one line a person sees when choosing a note to attach. The customer comes
// first, because that is what a rep looks for.
export function menuLine(note: NoteSummary): string {
	const day = note.created_at.slice(0, 10);
	return `${note.customer} · ${note.type} · ${day} · ${note.preview}`;
}

// Publishes each of this person's notes at its own address, such as note://note_1a2b3c4d5e6f. A tool
// is called by the model. A resource is picked by the app, or by the person using it.
export function registerNoteResources(server: McpServer, person: Person): void {
	server.registerResource(
		"note",
		new ResourceTemplate("note://{id}", {
			// Answers resources/list, newest first. It uses the saved summaries, so it
			// doesn't open every note. It lists them all, which suits a small set.
			list: async () => ({
				resources: (await listNotes(person)).map((note) => ({
					uri: `note://${note.id}`,
					name: note.id,
					title: menuLine(note),
					mimeType: "text/plain",
				})),
			}),
		}),
		{
			title: "Customer note",
			description: "One customer note, with its customer, type, dates and full text.",
			mimeType: "text/plain",
		},
		// Answers resources/read.
		async (uri, { id }) => {
			// Anyone can type an address, so check the ID before looking it up.
			const parsed = noteId.safeParse(id);
			const note = parsed.success ? await getNote(person, parsed.data) : null;
			if (note === null) {
				throw new ResourceNotFoundError(
					uri.href,
					"No note has this address. It might be deleted. List the resources again to see the notes there are.",
				);
			}
			return {
				contents: [{ uri: uri.href, mimeType: "text/plain", text: noteAsText(note) }],
			};
		},
	);
}
