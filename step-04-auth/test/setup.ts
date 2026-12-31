import { applyD1Migrations, type D1Migration, env } from "cloudflare:test";

// Create the sign-in tables in the tests' own pretend database.
const { TEST_MIGRATIONS } = env as unknown as { TEST_MIGRATIONS: D1Migration[] };
await applyD1Migrations(env.AUTH_DB, TEST_MIGRATIONS);
