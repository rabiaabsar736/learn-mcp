import { env } from "cloudflare:workers";
import { z } from "zod";
import type { Person } from "./auth/door.ts";

// This file is the only one that touches the storage. The tools call these
// functions, so the way notes are stored can change without changing a tool.

// The fixed choices for a note's type. The model can't invent another one.
export const noteType = z.enum(["call", "visit", "follow-up"]);

// Every ID looks like note_1a2b3c4d5e6f, so a customer's name sent as an ID is
// refused before we look anything up. The message replaces Zod's own, which would
// only show the model the pattern.
export const noteId = z
	.string()
	.regex(
		/^note_[0-9a-f]{12}$/,
		"This is not a note ID. IDs look like note_1a2b3c4d5e6f. Call list_notes to find the note and its ID.",
	);

// One full note. The same schema checks what we read from storage and tells
// programs what the tools return.
export const storedNote = z.object({
	id: noteId.describe("The note's ID, used by get_note and delete_note"),
	customer: z.string().describe("The shop or business the note is about"),
	note: z.string().describe("The full text of the note"),
	type: noteType,
	due_date: z.string().optional().describe("The deadline as YYYY-MM-DD, if there is one"),
	created_at: z.string().describe("When the note was saved, in UTC"),
});

// What a list shows for each note: a short preview instead of the full text.
export const noteSummary = storedNote
	.omit({ note: true })
	.extend({ preview: z.string().describe("The start of the note's text") });

export type Note = z.infer<typeof storedNote>;
export type NewNote = Omit<Note, "id" | "created_at">;
export type NoteSummary = z.infer<typeof noteSummary>;

// Every note's label (its key in KV) starts with the company and then the person, for
// example org:7f3a:user:b81c:note:note_1a2b3c4d5e6f. Both come from the sign-in. All the
// functions below use this one, so none of them can reach another person's notes.
function keyPrefix({ orgId, userId }: Person): string {
	return `org:${orgId}:user:${userId}:note:`;
}

const PREVIEW_LENGTH = 60;

function makePreview(text: string): string {
	const oneLine = text.replace(/\s+/g, " ");
	return oneLine.length > PREVIEW_LENGTH
		? `${oneLine.slice(0, PREVIEW_LENGTH)}…`
		: oneLine;
}

// The full note as plain text. get_note and the note's resource both use it, so the
// model reads the same thing whichever way the note arrives.
export function noteAsText(note: Note): string {
	const due = note.due_date ? `\nDue: ${note.due_date}` : "";
	return `ID: ${note.id}\nCustomer: ${note.customer}\nType: ${note.type}${due}\nCreated: ${note.created_at}\nNote: ${note.note}`;
}

export async function createNote(person: Person, input: NewNote): Promise<Note> {
	const id = `note_${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
	const note: Note = { id, ...input, created_at: new Date().toISOString() };
	const { note: text, ...rest } = note;
	const summary: NoteSummary = { ...rest, preview: makePreview(text) };

	// The summary is saved as metadata (at most 1,024 bytes). KV returns metadata
	// when it lists keys, so a list doesn't have to open every note.
	await env.NOTES.put(keyPrefix(person) + id, JSON.stringify(note), { metadata: summary });
	return note;
}

export async function getNote(person: Person, id: string): Promise<Note | null> {
	const saved = await env.NOTES.get(keyPrefix(person) + id, "json");
	return saved === null ? null : storedNote.parse(saved);
}

// Returns false when this person has no such note, because KV itself doesn't say.
export async function deleteNote(person: Person, id: string): Promise<boolean> {
	if ((await env.NOTES.get(keyPrefix(person) + id)) === null) return false;
	await env.NOTES.delete(keyPrefix(person) + id);
	return true;
}

// Returns every summary of this person's notes, newest first. KV gives at most 1,000 keys at a time, so
// we ask again until the list is complete. That suits a small set of notes. For
// thousands of records we would use a real database, as step 5 does.
export async function listNotes(person: Person): Promise<NoteSummary[]> {
	const summaries: NoteSummary[] = [];
	let cursor: string | undefined;
	do {
		const page = await env.NOTES.list({ prefix: keyPrefix(person), cursor });
		for (const key of page.keys) summaries.push(noteSummary.parse(key.metadata));
		cursor = page.list_complete ? undefined : page.cursor;
	} while (cursor !== undefined);
	return summaries.sort((a, b) => b.created_at.localeCompare(a.created_at));
}
