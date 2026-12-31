import { env } from "cloudflare:workers";
import { z } from "zod";

// This file is the only one that reads or writes who belongs to which company.
// Better Auth's organization plugin made these tables, and it calls a company an
// "organization".

// The only two roles in a company. "admin" can also see who else is in it.
export const role = z.enum(["member", "admin"]);
export type Role = z.infer<typeof role>;

// Reads the person's role from the member list, or null if they aren't in the company.
// Call it for every request and never keep the answer: a role can change at any time.
export async function findRole(orgId: string, userId: string): Promise<Role | null> {
	const found = await env.AUTH_DB.prepare(
		"SELECT role FROM member WHERE organizationId = ? AND userId = ?",
	)
		.bind(orgId, userId)
		.first<string>("role");
	return found === null ? null : role.parse(found);
}

export async function listCompanyIds(userId: string): Promise<string[]> {
	const { results } = await env.AUTH_DB.prepare(
		"SELECT organizationId FROM member WHERE userId = ? ORDER BY createdAt",
	)
		.bind(userId)
		.all<{ organizationId: string }>();
	return results.map((row) => row.organizationId);
}

// Returns the person's first company. Someone who has none, as on their first
// sign-in, gets a personal company and is its admin.
export async function ensureCompany(userId: string): Promise<string> {
	const [existing] = await listCompanyIds(userId);
	if (existing !== undefined) return existing;

	const orgId = crypto.randomUUID();
	const slug = `personal-${userId}`;
	const now = new Date().toISOString();
	// A batch is all or nothing, so there is never a company without its admin. The
	// slug is unique, so two sign-ins at the same moment can't make two companies.
	await env.AUTH_DB.batch([
		env.AUTH_DB.prepare(
			"INSERT INTO organization (id, name, slug, createdAt) VALUES (?, 'My company', ?, ?) ON CONFLICT (slug) DO NOTHING",
		).bind(orgId, slug, now),
		env.AUTH_DB.prepare(
			"INSERT INTO member (id, organizationId, userId, role, createdAt) SELECT ?, id, ?, 'admin', ? FROM organization WHERE id = ?",
		).bind(crypto.randomUUID(), userId, now, orgId),
	]);

	const [created] = await listCompanyIds(userId);
	if (created === undefined) throw new Error("The personal company could not be created.");
	return created;
}

export const member = z.object({ name: z.string(), email: z.string(), role });

const MOST_MEMBERS = 100;

// The people in one company. It asks for one more than it shows, to know if there are more.
export async function listMembers(
	orgId: string,
): Promise<{ members: z.infer<typeof member>[]; more: boolean }> {
	const { results } = await env.AUTH_DB.prepare(
		`SELECT user.name, user.email, member.role FROM member
		 JOIN user ON user.id = member.userId
		 WHERE member.organizationId = ? ORDER BY user.name, user.email LIMIT ?`,
	)
		.bind(orgId, MOST_MEMBERS + 1)
		.all();
	const members = z.array(member).parse(results);
	return { members: members.slice(0, MOST_MEMBERS), more: members.length > MOST_MEMBERS };
}
