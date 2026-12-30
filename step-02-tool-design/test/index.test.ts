import { createExecutionContext, env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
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

// Sends one MCP request to our Worker, the way a client does. There is no
// handshake first: every request says which protocol version it speaks and who
// is calling, in _meta.
async function sendRequest(
	id: number,
	method: string,
	params: { name?: string; arguments?: Record<string, unknown> } = {},
): Promise<unknown> {
	const request = new Request<unknown, IncomingRequestCfProperties>("http://localhost/mcp", {
		method: "POST",
		headers: {
			// Real clients always send Host, and the handler checks it for safety.
			Host: "localhost",
			"Content-Type": "application/json",
			Accept: "application/json, text/event-stream",
			"MCP-Protocol-Version": PROTOCOL_VERSION,
			"Mcp-Method": method,
			...(params.name ? { "Mcp-Name": params.name } : {}),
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
	return response.json();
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
