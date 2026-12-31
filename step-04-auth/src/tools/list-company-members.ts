import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { listMembers, member } from "../auth/companies.ts";
import type { Person } from "../auth/door.ts";
import { adminsOnly } from "../errors.ts";

const listCompanyMembersOutput = z.object({
	members: z.array(member).describe("The people in the user's company, in order of name"),
	more: z.boolean().describe("True when the company has more people than are shown"),
});

export function registerListCompanyMembers(server: McpServer, person: Person): void {
	server.registerTool(
		"list_company_members",
		{
			title: "List the people in my company",
			description:
				"Lists the people in the user's own company, with their name, email and role. Use it when the user asks who is in their company or team, or who its admins are. Only admins may use it. It isn't for customers: for those, use list_notes.",
			// No company here on purpose. The server already knows it from the sign-in.
			inputSchema: z.object({}),
			outputSchema: listCompanyMembersOutput,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async () => {
			// The role was read from the member list for this very request, in door.ts.
			if (person.role !== "admin") return adminsOnly();

			const { members, more } = await listMembers(person.orgId);
			const lines = members.map(({ name, email, role }) => `${name} | ${email} | ${role}`);
			const heading = more ? `The first ${members.length} people` : `People: ${members.length}`;
			return {
				content: [{ type: "text", text: `${heading}\n${lines.join("\n")}` }],
				structuredContent: { members, more },
			};
		},
	);
}
