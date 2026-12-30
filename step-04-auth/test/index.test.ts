import { createExecutionContext, env } from "cloudflare:test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import worker from "../src/index.ts";

const PROTOCOL_VERSION = "2026-07-28";

// The parts of a tools/call response that these tests read.
const toolResponse = z.object({
	id: z.number(),
	result: z.object({
		isError: z.boolean().optional(),
		content: z.array(z.object({ type: z.literal("text"), text: z.string() })),
		structuredContent: z.record(z.string(), z.unknown()).optional(),
	}),
});

type RequestParams = {
	name?: string;
	arguments?: Record<string, unknown>;
	uri?: string;
	notifications?: { resourcesListChanged: boolean };
};

// Sends one MCP request to our Worker, the way a client does. There is no
// handshake first: every request says which protocol version it speaks and who
// is calling, in _meta.
async function send(
	id: number,
	method: string,
	params: RequestParams = {},
): Promise<Response> {
	const headerName = params.name ?? params.uri;
	const request = new Request<unknown, IncomingRequestCfProperties>("http://localhost/mcp", {
		method: "POST",
		headers: {
			// Real clients always send Host, and the handler checks it for safety.
			Host: "localhost",
			"Content-Type": "application/json",
			Accept: "application/json, text/event-stream",
			"MCP-Protocol-Version": PROTOCOL_VERSION,
			"Mcp-Method": method,
			...(headerName ? { "Mcp-Name": headerName } : {}),
		},
		body: JSON.stringify({
			jsonrpc: "2.0",
			id,
			method,
			params: {
				...params,
				_meta: {
					"io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
					"io.modelcontextprotocol/clientInfo": { name: "test", version: "1.0.0" },
					"io.modelcontextprotocol/clientCapabilities": {},
				},
			},
		}),
	});
	const response = await worker.fetch(request, env, createExecutionContext());
	expect(response.status).toBe(200);
	return response;
}

// Sends a request and reads the whole answer. A listen stream has no end, so its test
// uses send instead.
async function sendRequest(
	id: number,
	method: string,
	params: RequestParams = {},
): Promise<unknown> {
	return (await send(id, method, params)).json();
}

async function callTool(
	name: string,
	args: Record<string, unknown>,
	id = 1,
): Promise<z.infer<typeof toolResponse>> {
	return toolResponse.parse(
		await sendRequest(id, "tools/call", { name, arguments: args }),
	);
}

// Calls a tool and returns its text, or fails the test if the tool failed.
async function callOk(name: string, args: Record<string, unknown>): Promise<string> {
	const { result } = await callTool(name, args);
	const text = result.content.map((part) => part.text).join("\n");
	expect(result.isError, text).not.toBe(true);
	return text;
}

// Calls a tool that should fail, and returns its error text.
async function callError(name: string, args: Record<string, unknown>): Promise<string> {
	const { result } = await callTool(name, args);
	expect(result.isError).toBe(true);
	return result.content.map((part) => part.text).join("\n");
}

// Creates a note and returns its ID.
async function createNote(args: Record<string, unknown>): Promise<string> {
	const text = await callOk("create_note", args);
	const id = /note_[0-9a-f]{12}/.exec(text)?.[0];
	if (id === undefined) throw new Error(`No note ID in: ${text}`);
	return id;
}

const aliCall = {
	customer: "Karachi Foods",
	note: "Called Ali, wants a price list on Friday",
	type: "call",
	due_date: "2027-01-01",
};
const MISSING_ID = "note_000000000000";

// Start every test with empty storage. This is a pretend KV on this computer,
// never the real one on Cloudflare.
beforeEach(async () => {
	const { keys } = await env.NOTES.list();
	await Promise.all(keys.map((key) => env.NOTES.delete(key.name)));
});

describe("notes tools", () => {
	it("offers exactly the four notes tools", async () => {
		const response = z
			.object({ result: z.object({ tools: z.array(z.object({ name: z.string() })) }) })
			.parse(await sendRequest(1, "tools/list"));
		expect(response.result.tools.map((tool) => tool.name).sort()).toEqual([
			"create_note",
			"delete_note",
			"get_note",
			"list_notes",
		]);
	});

	it("creates a note, reads it back in a later request, then deletes it", async () => {
		const id = await createNote(aliCall);

		const text = await callOk("get_note", { id });
		expect(text).toContain("Karachi Foods");
		expect(text).toContain("Called Ali, wants a price list on Friday");
		expect(text).toContain("2027-01-01");

		await callOk("delete_note", { id });
		await callError("get_note", { id });
		expect(await callOk("list_notes", {})).toBe("There are no notes yet.");
	});

	it("deletes only the note that was asked for", async () => {
		const first = await createNote(aliCall);
		const second = await createNote({ ...aliCall, customer: "Lahore Mart" });
		await callOk("delete_note", { id: first });
		expect(await callOk("get_note", { id: second })).toContain("Lahore Mart");
	});

});

describe("structured answers", () => {
	it("return the same facts as data", async () => {
		const created = (await callTool("create_note", aliCall)).result.structuredContent;
		expect(created).toMatchObject(aliCall);
		const id = created?.id;

		const opened = (await callTool("get_note", { id })).result.structuredContent;
		expect(opened).toEqual(created);

		const listed = (await callTool("list_notes", {})).result.structuredContent;
		expect(listed).toMatchObject({
			total_matches: 1,
			notes: [{ id, customer: "Karachi Foods", preview: aliCall.note }],
		});

		const deleted = (await callTool("delete_note", { id })).result.structuredContent;
		expect(deleted).toEqual({ deleted_id: id });

		const empty = (await callTool("list_notes", {})).result.structuredContent;
		expect(empty).toEqual({ notes: [], total_matches: 0 });
	});
});

describe("annotations", () => {
	it("say which tools only read, and which one deletes", async () => {
		const annotations = z.object({ readOnlyHint: z.boolean(), destructiveHint: z.boolean() });
		const { result } = z
			.object({
				result: z.object({ tools: z.array(z.object({ name: z.string(), annotations })) }),
			})
			.parse(await sendRequest(1, "tools/list"));
		expect(
			Object.fromEntries(result.tools.map((tool) => [tool.name, tool.annotations])),
		).toEqual({
			list_notes: { readOnlyHint: true, destructiveHint: false },
			get_note: { readOnlyHint: true, destructiveHint: false },
			create_note: { readOnlyHint: false, destructiveHint: false },
			delete_note: { readOnlyHint: false, destructiveHint: true },
		});
	});
});

describe("errors tell the model what to do next", () => {
	it.each(["get_note", "delete_note"])("%s, when the note is already deleted", async (tool) => {
		const id = await createNote(aliCall);
		await callOk("delete_note", { id });
		const text = await callError(tool, { id });
		expect(text).toContain(id);
		expect(text).toContain("might already be deleted");
		expect(text).toContain("Call list_notes");
	});

	it.each(["get_note", "delete_note"])("%s, when a name is sent as the ID", async (tool) => {
		const text = await callError(tool, { id: "Karachi Foods" });
		expect(text).toContain("note_1a2b3c4d5e6f");
		expect(text).toContain("Call list_notes");
	});

	it.each([
		["an empty customer", { customer: " " }, "customer name is empty"],
		["an empty note", { note: " " }, "note is empty"],
		["a date in words", { due_date: "Friday" }, "YYYY-MM-DD"],
		["a type that isn't on the list", { type: "email" }, "follow-up"],
		["a note that is too long", { note: "x".repeat(2001) }, "2000"],
	])("create_note, with %s", async (_name, change, expected) => {
		expect(await callError("create_note", { ...aliCall, ...change })).toContain(expected);
	});

	it("list_notes, when the filters match nothing", async () => {
		await createNote(aliCall);
		expect(await callOk("list_notes", { customer: "Quetta" })).toContain("leave out customer");
	});
});

describe("list_notes", () => {
	it("filters by customer and by type", async () => {
		await createNote(aliCall);
		await createNote({ customer: "Karachi Foods", note: "Met the owner", type: "visit" });
		await createNote({ customer: "Lahore Mart", note: "Called Sana", type: "call" });

		const byCustomer = await callOk("list_notes", { customer: "karachi" });
		expect(byCustomer).toContain("Showing 2 of 2");
		expect(byCustomer).not.toContain("Lahore Mart");

		const byBoth = await callOk("list_notes", { customer: "karachi", type: "visit" });
		expect(byBoth).toContain("Showing 1 of 1");
		expect(byBoth).toContain("Met the owner");
	});

	it("shows only the start of a long note, and says when notes are left out", async () => {
		await createNote({ ...aliCall, note: `${"long text ".repeat(30)}THE END` });
		await createNote(aliCall);
		const all = await callOk("list_notes", {});
		expect(all).toContain("Showing 2 of 2");
		expect(all).not.toContain("THE END");
		expect(await callOk("list_notes", { limit: 1 })).toContain("Showing 1 of 2");
	});

	it("accepts the longest note allowed, in Urdu", async () => {
		// Urdu letters take more bytes, and KV limits the size of a summary.
		const id = await createNote({
			...aliCall,
			customer: "ک".repeat(100),
			note: "ن".repeat(2000),
		});
		expect(await callOk("list_notes", {})).toContain(id);
	});
});

describe("create_note", () => {
	it.each([
		["a missing customer", { customer: undefined }],
		["a customer that is only spaces", { customer: "   " }],
		["a missing note", { note: undefined }],
		["a note that is too long", { note: "x".repeat(2001) }],
		["a missing type", { type: undefined }],
		["a type that isn't on the list", { type: "email" }],
		["a due date in words", { due_date: "Friday" }],
		["a date that doesn't exist", { due_date: "2027-02-30" }],
	])("refuses %s", async (_name, change) => {
		await callError("create_note", { ...aliCall, ...change });
		expect(await callOk("list_notes", {})).toBe("There are no notes yet.");
	});

	it("accepts a note with no due date", async () => {
		const id = await createNote({ ...aliCall, due_date: undefined });
		expect(await callOk("get_note", { id })).not.toContain("Due:");
	});
});

describe("notes as resources", () => {
	const listed = z.object({
		result: z.object({
			cacheScope: z.string(),
			resources: z.array(z.object({ uri: z.string(), title: z.string() })),
		}),
	});
	const read = z.object({
		result: z.object({ contents: z.array(z.object({ uri: z.string(), text: z.string() })) }),
	});
	const failed = z.object({ error: z.object({ code: z.number(), message: z.string() }) });

	it("lists a note with one clear line, then reads it by its address", async () => {
		const id = await createNote(aliCall);
		const { result } = listed.parse(await sendRequest(1, "resources/list"));
		const today = new Date().toISOString().slice(0, 10);
		expect(result.resources).toEqual([
			{ uri: `note://${id}`, title: `Karachi Foods · call · ${today} · ${aliCall.note}` },
		]);
		// No shared cache may hand one person's notes to another.
		expect(result.cacheScope).toBe("private");

		const uri = result.resources[0]?.uri;
		const opened = read.parse(await sendRequest(2, "resources/read", { uri }));
		expect(opened.result.contents[0]?.text).toContain("Customer: Karachi Foods");
		expect(opened.result.contents[0]?.text).toContain(aliCall.note);
	});

	it("offers the address pattern for every note", async () => {
		const answer = JSON.stringify(await sendRequest(1, "resources/templates/list"));
		expect(answer).toContain("note://{id}");
	});

	it.each([`note://${MISSING_ID}`, "note://Karachi"])("says that %s isn't there", async (uri) => {
		const { error } = failed.parse(await sendRequest(1, "resources/read", { uri }));
		expect(error.code).toBe(-32602);
		expect(error.message).toContain("List the resources again");
	});

	it("tells a listening app when a note is created or deleted, and not otherwise", async () => {
		const stream = await send(99, "subscriptions/listen", {
			notifications: { resourcesListChanged: true },
		});
		if (stream.body === null) throw new Error("The listen stream has no body");
		const reader = stream.body.getReader();
		const decoder = new TextDecoder();
		let received = "";
		// Keeps collecting what the stream sends, while the test does other things.
		const reading = (async () => {
			for (;;) {
				const { done, value } = await reader.read();
				if (done) return;
				received += decoder.decode(value, { stream: true });
			}
		})();
		const changes = () => received.split("notifications/resources/list_changed").length - 1;
		const soon = () => new Promise((resolve) => setTimeout(resolve, 100));

		await vi.waitFor(() => expect(received).toContain("subscriptions/acknowledged"));
		const id = await createNote(aliCall);
		await vi.waitFor(() => expect(changes()).toBe(1));

		// Reading a list, or failing to delete, changes nothing.
		await callOk("list_notes", {});
		await callError("delete_note", { id: MISSING_ID });
		await soon();
		expect(changes()).toBe(1);

		await callOk("delete_note", { id });
		await vi.waitFor(() => expect(changes()).toBe(2));
		await reader.cancel();
		await reading;
	});
});

describe("the summarize_notes prompt", () => {
	const prompt = z.object({
		result: z.object({
			messages: z.array(z.object({ role: z.string(), content: z.object({ text: z.string() }) })),
		}),
	});
	async function getText(args: Record<string, unknown>): Promise<string> {
		const { result } = prompt.parse(
			await sendRequest(1, "prompts/get", { name: "summarize_notes", arguments: args }),
		);
		expect(result.messages.map((message) => message.role)).toEqual(["user"]);
		return result.messages[0]?.content.text ?? "";
	}

	it("is the only prompt, and its customer box is optional", async () => {
		const listed = z
			.object({
				result: z.object({
					prompts: z.array(
						z.object({
							name: z.string(),
							arguments: z.array(
								z.object({ name: z.string(), required: z.boolean().optional() }),
							),
						}),
					),
				}),
			})
			.parse(await sendRequest(1, "prompts/list"));
		const [only, ...others] = listed.result.prompts;
		expect(others).toEqual([]);
		expect(only?.name).toBe("summarize_notes");
		expect(only?.arguments.map((box) => box.name)).toEqual(["customer"]);
		expect(only?.arguments[0]?.required).not.toBe(true);
	});

	it("asks about one customer, and points to the notes tools and resources", async () => {
		const text = await getText({ customer: "Karachi Foods" });
		expect(text).toContain('customer set to "Karachi Foods"');
		expect(text).toContain("list_notes");
		expect(text).toContain("get_note");
		expect(text).toContain("note://");
	});

	it.each([
		["left out", {}],
		["empty", { customer: "" }],
		["only spaces", { customer: "  " }],
	])("asks about all customers when the box is %s", async (_name, args) => {
		const text = await getText(args);
		expect(text).toContain("for all customers");
		expect(text).not.toContain("customer set to");
	});
});
