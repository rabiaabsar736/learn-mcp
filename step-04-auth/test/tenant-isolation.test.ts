import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { connect, sendMcp } from "./sign-in.ts";

// Ali and Sara work at Karachi Foods, where Ali is the admin. Omar works somewhere else.
type Caller = Awaited<ReturnType<typeof connect>>;
let ali: Caller;
let sara: Caller;
let omar: Caller;
let aliNote: string;

const answer = z.object({
	result: z.object({
		isError: z.boolean().optional(),
		content: z.array(z.object({ text: z.string() })),
	}),
});

async function call(who: Caller, name: string, args: Record<string, unknown> = {}) {
	const response = await sendMcp(who.received.access_token, 1, "tools/call", {
		name,
		arguments: args,
	});
	const { result } = answer.parse(await response.json());
	return { failed: result.isError === true, text: result.content.map((c) => c.text).join("\n") };
}

beforeAll(async () => {
	ali = await connect("ali@example.com");
	omar = await connect("omar@example.com");
	// Sara signs in once, joins Ali's company as a member, and connects again there.
	const alone = await connect("sara@example.com");
	await env.AUTH_DB.prepare(
		"UPDATE member SET organizationId = ?, role = 'member' WHERE userId = ?",
	)
		.bind(ali.orgId, alone.userId)
		.run();
	sara = await connect("sara@example.com");
	vi.restoreAllMocks();

	const saved = await call(ali, "create_note", {
		customer: "Karachi Foods",
		note: "Ali's secret price",
		type: "call",
	});
	aliNote = /note_[0-9a-f]{12}/.exec(saved.text)?.[0] ?? "";
	expect(aliNote).not.toBe("");
});

describe("one person's notes", () => {
	it("are saved under the company and the person", async () => {
		const { keys } = await env.NOTES.list();
		expect(keys.map((key) => key.name)).toEqual([
			`org:${ali.orgId}:user:${ali.userId}:note:${aliNote}`,
		]);
	});

	it("can be used by that person", async () => {
		expect((await call(ali, "get_note", { id: aliNote })).text).toContain("Ali's secret price");
	});

	// Each of them knows the note's exact ID, which is the strongest attempt they can make.
	describe.each([
		["a colleague in the same company", () => sara],
		["someone in another company", () => omar],
	])("can't be reached by %s", (_, who) => {
		it("with the tools", async () => {
			expect(who().orgId === ali.orgId).toBe(who() === sara);
			expect((await call(who(), "list_notes")).text).toBe("There are no notes yet.");
			for (const tool of ["get_note", "delete_note"]) {
				const { failed, text } = await call(who(), tool, { id: aliNote });
				expect(failed).toBe(true);
				// The same answer as for a note that never existed, so it gives nothing away.
				expect(text).toContain("No note has the ID");
			}
			expect((await call(ali, "get_note", { id: aliNote })).failed).toBe(false);
		});

		it("as resources", async () => {
			const token = who().received.access_token;
			const list = await sendMcp(token, 1, "resources/list");
			expect(await list.text()).not.toContain(aliNote);
			const opened = await sendMcp(token, 2, "resources/read", { uri: `note://${aliNote}` });
			expect(await opened.text()).not.toContain("secret");
		});

		it("by sending somebody else's company and person as extra input", async () => {
			const { text } = await call(who(), "list_notes", {
				orgId: ali.orgId,
				userId: ali.userId,
				org_id: ali.orgId,
			});
			expect(text).not.toContain("secret");
		});
	});
});

describe("list_company_members", () => {
	it("shows an admin the people in their own company only", async () => {
		const { failed, text } = await call(ali, "list_company_members");
		expect(failed).toBe(false);
		expect(text).toContain("ali@example.com | admin");
		expect(text).toContain("sara@example.com | member");
		expect(text).not.toContain("omar@example.com");
	});

	it("answers a member with a clear 403", async () => {
		const { failed, text } = await call(sara, "list_company_members");
		expect(failed).toBe(true);
		expect(text).toContain("403 Forbidden");
		expect(text).not.toContain("ali@example.com");
	});

	it("stops working at once for an admin who becomes a member, with the same token", async () => {
		const setRole = (role: string) =>
			env.AUTH_DB.prepare("UPDATE member SET role = ? WHERE userId = ?")
				.bind(role, omar.userId)
				.run();
		expect((await call(omar, "list_company_members")).failed).toBe(false);
		await setRole("member");
		expect((await call(omar, "list_company_members")).text).toContain("403 Forbidden");
		await setRole("admin");
	});
});
