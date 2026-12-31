import { cimd } from "@better-auth/cimd";
import { mcp } from "@better-auth/mcp";
import { type BetterAuthOptions, betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { jwt, organization } from "better-auth/plugins";
import { fetchClientDocument, isDocumentAllowed } from "./client-documents.ts";

// The settings of the sign-in server. It is separate from the Worker's own "env" so that
// auth.cli.ts can use the same settings to work out which tables are needed.
export type AuthSettings = {
	database: NonNullable<BetterAuthOptions["database"]>;
	baseURL: string;
	secret: string;
	googleClientId: string;
	googleClientSecret: string;
	// Who belongs to which company. See companies.ts.
	ensureCompany(userId: string): Promise<string>;
	listCompanyIds(userId: string): Promise<string[]>;
};

// The permission an app asks for, and the name of the company inside a token.
export const NOTES_SCOPE = "notes";
export const COMPANY_CLAIM = "org_id";

export function createAuth(settings: AuthSettings) {
	const { baseURL, ensureCompany, listCompanyIds } = settings;

	return betterAuth({
		appName: "Stockroom Notes",
		database: settings.database,
		// Our own public address, and the key that protects cookies and stored keys.
		baseURL,
		secret: settings.secret,
		// Google proves who the person is. We ask only for name and email, and we never
		// see a password.
		socialProviders: {
			google: {
				clientId: settings.googleClientId,
				clientSecret: settings.googleClientSecret,
				// Let people with several Google accounts choose one.
				prompt: "select_account",
			},
		},
		// Stop anyone who asks too often, such as a program that registers thousands of apps.
		// Cloudflare writes the caller's address in this header, so nobody can fake it. Each
		// running copy of the Worker counts for itself, so this slows attackers down but isn't
		// an exact limit.
		rateLimit: { enabled: true },
		advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
		// We need Google only for the moment of sign-in, so its tokens are stored encrypted.
		account: { encryptOAuthTokens: true },
		databaseHooks: {
			session: {
				create: {
					// Runs at every sign-in. The first one makes the personal company.
					before: async (session) => ({
						data: {
							...session,
							activeOrganizationId: await ensureCompany(session.userId),
						},
					}),
				},
			},
		},
		plugins: [
			// Signs each token, so that the server can tell a real one from a fake.
			jwt(),
			// Companies, members and roles. Whoever starts a company is its admin.
			organization({
				creatorRole: "admin",
				// Personal companies are made above. Nobody can make others from outside.
				allowUserToCreateOrganization: false,
			}),
			// The OAuth server that Claude and ChatGPT talk to.
			mcp({
				// A token is good for this one address only.
				resource: `${baseURL}/mcp`,
				loginPage: "/sign-in",
				consentPage: "/allow",
				scopes: ["openid", "profile", "email", "offline_access", NOTES_SCOPE],
				// A token works for one hour. The app then asks for a new one by itself.
				accessTokenExpiresIn: 60 * 60,
				// We build this object for every request (see index.ts). "process" remembers
				// that the address above is already saved, and skips a database read.
				resourceSeedScope: "process",
				// The older way for an app to register itself, kept for apps that don't
				// publish a document yet. Anyone can register, but an app gets no data until a
				// person signs in and allows it.
				allowDynamicClientRegistration: true,
				allowUnauthenticatedClientRegistration: true,
				postLogin: {
					page: "/choose-company",
					// Ask which company, unless the person has only one.
					shouldRedirect: async ({ user, session, isContinuation }) => {
						const companies = await listCompanyIds(user.id);
						const chosen = companies.includes(String(session.activeOrganizationId));
						return !chosen || (companies.length > 1 && !isContinuation);
					},
					// Remember the chosen company together with the person's "allow".
					consentReferenceId: async ({ user, session }) => {
						const orgId = String(session.activeOrganizationId);
						await requireMember(orgId, user.id);
						return orgId;
					},
				},
				// Write the company into the token. This also runs when an app renews a token,
				// so someone who was removed can't get a new one. The role is left out on
				// purpose, because it can change while the token still works.
				customAccessTokenClaims: async ({ user, referenceId }) => {
					if (!user || !referenceId) throw notAMember();
					await requireMember(referenceId, user.id);
					return { [COMPANY_CLAIM]: referenceId };
				},
			}),
			// The preferred way for an app to introduce itself. See client-documents.ts.
			cimd({
				fetchClientMetadataResource: fetchClientDocument,
				isMetadataDocumentUrlAllowed: isDocumentAllowed,
				metadataProfile: "mcp-2026-07-28",
			}),
		],
	});

	async function requireMember(orgId: string, userId: string): Promise<void> {
		if (!(await listCompanyIds(userId)).includes(orgId)) throw notAMember();
	}
}

function notAMember(): APIError {
	return new APIError("BAD_REQUEST", {
		error: "invalid_grant",
		error_description: "This person is not a member of the company.",
	});
}
