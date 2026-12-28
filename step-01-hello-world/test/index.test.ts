import { createExecutionContext, env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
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
//
// We call the Worker's own fetch function, so calls sent together really do
// overlap. Through a separate connection each, they would run one by one, and
// the test below would miss a server that is shared between requests.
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

describe("greet", () => {
	it("gives 20 people calling at the same time their own greeting", async () => {
		const names = Array.from({ length: 20 }, (_, i) => `Customer ${i + 1}`);

		// Promise.all starts all 20 calls before waiting for any answer.
		const responses = await Promise.all(
			names.map((name, i) => callTool("greet", { name }, i + 1)),
		);

		responses.forEach((response, i) => {
			const greeting = `Hello, ${names[i]}! Welcome to Stockroom.`;
			expect(response.id).toBe(i + 1);
			expect(response.result.structuredContent).toEqual({ greeting });
			expect(response.result.content[0]?.text).toBe(greeting);
		});
	});

	it("refuses a name that is only spaces", async () => {
		const { result } = await callTool("greet", { name: "   " });
		expect(result.isError).toBe(true);
	});
});

describe("get_time", () => {
	it("uses UTC, and says so, when no timezone is given", async () => {
		const { result } = await callTool("get_time", {});
		expect(result.isError).not.toBe(true);
		expect(result.structuredContent).toMatchObject({
			timezone: "UTC",
			defaulted_to_utc: true,
		});
		expect(result.content[0]?.text).toContain("this is UTC");
	});

	it("gives the local time of a valid timezone", async () => {
		const { result } = await callTool("get_time", { timezone: "Asia/Karachi" });
		const time = z
			.object({
				timezone: z.string(),
				local_time: z.string(),
				utc_time: z.string(),
				defaulted_to_utc: z.boolean(),
			})
			.parse(result.structuredContent);

		// Karachi is 5 hours ahead of UTC all year, so we can work out the answer
		// ourselves instead of asking the same Intl code that the tool uses.
		const karachi = new Date(Date.parse(time.utc_time) + 5 * 60 * 60 * 1000);
		expect(time.local_time).toContain(karachi.toISOString().slice(11, 19));
		expect(time.timezone).toBe("Asia/Karachi");
		expect(time.defaulted_to_utc).toBe(false);
	});

	it("returns an error the model can fix for an unknown timezone", async () => {
		const { result } = await callTool("get_time", { timezone: "Mars/Olympus" });
		expect(result.isError).toBe(true);
		expect(result.content[0]?.text).toContain("Mars/Olympus");
		expect(result.content[0]?.text).toContain("Asia/Karachi");
	});
});
