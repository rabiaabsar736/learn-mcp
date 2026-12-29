import { env } from "cloudflare:workers";
import { z } from "zod";

// This file is the only one that touches the storage. The tools call these
// functions, so the way notes are stored can change without changing a tool.

// The fixed choices for a note's type. The model can't invent another one.
export const noteType = z.enum(["call", "visit", "follow-up"]);

// Every ID looks like note_1a2b3c4d5e6f, so a customer's name sent as an ID is
// refused before we look anything up.
export const noteId = z.string().regex(/^note_[0-9a-f]{12}$/);

const newNote = z.object({
	customer: z.string(),
	note: z.string(),
	type: noteType,
	due_date: z.string().optional(),
});

const storedNote = newNote.extend({ id: noteId, created_at: z.string() });

// What a list shows for each note: a short preview instead of the full text.
const noteSummary = storedNote.omit({ note: true }).extend({ preview: z.string() });

export type NewNote = z.infer<typeof newNote>;
export type Note = z.infer<typeof storedNote>;
export type NoteSummary = z.infer<typeof noteSummary>;

const KEY_PREFIX = "note:";
const PREVIEW_LENGTH = 60;

function makePreview(text: string): string {
	const oneLine = text.replace(/\s+/g, " ");
	return oneLine.length > PREVIEW_LENGTH
		? `${oneLine.slice(0, PREVIEW_LENGTH)}…`
		: oneLine;
}

export async function createNote(input: NewNote): Promise<Note> {
	const id = `note_${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
	const note: Note = { id, ...input, created_at: new Date().toISOString() };
	const { note: text, ...rest } = note;
	const summary: NoteSummary = { ...rest, preview: makePreview(text) };

	// The summary is saved as metadata (at most 1,024 bytes). KV returns metadata
	// when it lists keys, so a list doesn't have to open every note.
	await env.NOTES.put(KEY_PREFIX + id, JSON.stringify(note), { metadata: summary });
	return note;
}

export async function getNote(id: string): Promise<Note | null> {
	const saved = await env.NOTES.get(KEY_PREFIX + id, "json");
	return saved === null ? null : storedNote.parse(saved);
}

// Returns false when there was no such note, because KV itself doesn't say.
export async function deleteNote(id: string): Promise<boolean> {
	if ((await env.NOTES.get(KEY_PREFIX + id)) === null) return false;
	await env.NOTES.delete(KEY_PREFIX + id);
	return true;
}

// Returns every summary, newest first. KV gives at most 1,000 keys at a time, so
// we ask again until the list is complete. That suits a small set of notes. For
// thousands of records we would use a real database, as step 5 does.
export async function listNotes(): Promise<NoteSummary[]> {
	const summaries: NoteSummary[] = [];
	let cursor: string | undefined;
	do {
		const page = await env.NOTES.list({ prefix: KEY_PREFIX, cursor });
		for (const key of page.keys) summaries.push(noteSummary.parse(key.metadata));
		cursor = page.list_complete ? undefined : page.cursor;
	} while (cursor !== undefined);
	return summaries.sort((a, b) => b.created_at.localeCompare(a.created_at));
}
