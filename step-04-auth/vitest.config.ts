import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Run the tests inside Cloudflare's Workers runtime, not in Node.js.
// "config: true" makes them use the settings in cloudflare.config.ts.
export default defineConfig({
	plugins: [
		cloudflareTest(async () => ({
			config: true,
			miniflare: {
				// Made-up values, so the tests never use or need the real ones in .dev.vars.
				bindings: {
					BETTER_AUTH_URL: "http://localhost:5173",
					BETTER_AUTH_SECRET: "a-made-up-secret-that-only-the-tests-use",
					GOOGLE_CLIENT_ID: "test-client-id",
					GOOGLE_CLIENT_SECRET: "test-client-secret",
					TEST_MIGRATIONS: await readD1Migrations("./migrations"),
				},
			},
		})),
	],
	test: { setupFiles: ["./test/setup.ts"] },
});
