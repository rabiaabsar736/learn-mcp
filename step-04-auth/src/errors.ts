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

// The answer when a member uses a tool that is only for admins. It says 403, the web's
// code for "I know who you are, but you may not do this", and it stops the model from
// trying again or looking for a way around it.
export function adminsOnly() {
	return {
		isError: true,
		content: [
			{
				type: "text" as const,
				text: "403 Forbidden: only an admin of the company may use this tool, and this user is a member. Don't try again. Tell the user to ask an admin of their company.",
			},
		],
	};
}
