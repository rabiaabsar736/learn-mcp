// get_note and delete_note both need a note that exists, so they share this answer.
// isError tells the model that the call failed, and the text tells it what to do
// next, so it can recover without asking the user.
export function noteNotFound(id: string) {
	return {
		isError: true,
		content: [
			{
				type: "text" as const,
				text: `No note has the ID ${id}. The note might already be deleted. Call list_notes to see the available notes and find the right ID.`,
			},
		],
	};
}
