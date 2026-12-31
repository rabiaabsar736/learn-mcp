import { DatabaseSync } from "node:sqlite";
import { createAuth } from "./src/auth/auth.ts";

// Used only by "npm run auth:generate", never by the Worker. Better Auth's tool can't
// open a D1 database, so it compares our settings with an empty one in memory and
// writes the tables that are missing.
export const auth = createAuth({
	database: new DatabaseSync(":memory:"),
	baseURL: "http://localhost:5173",
	secret: "only-for-generating-tables-never-deployed",
	googleClientId: "not-used",
	googleClientSecret: "not-used",
	ensureCompany: async () => "not-used",
	listCompanyIds: async () => [],
});
