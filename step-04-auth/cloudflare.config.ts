import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig(({ mode }) => ({
	worker: {
		// The Worker's name becomes part of its public URL when it is deployed.
		name: "learn-mcp-step-04",
		// Fixes the version of Cloudflare's runtime behaviour this code was written for.
		compatibilityDate: "2026-12-30",
		entrypoint,
		// Connects the notes storage (Workers KV) to the code, under the name NOTES.
		// The ID comes from "cf kv namespaces create". It is an address, not a secret.
		env: {
			NOTES: bindings.kv({ id: "b4c374bf5bf642b984500f14ec5db313" }),
			// The sign-in database (D1): people, companies, roles and registered apps. No notes.
			// The ID comes from "cf d1 create". It is an address, not a secret.
			AUTH_DB: bindings.d1({ id: "1da460d6-4d81-4f0d-8646-54568d388028" }),
			// This server's own address: on this computer while developing, and the public one
			// everywhere else. Sign-in works only when it matches the address in the browser.
			BETTER_AUTH_URL: bindings.text(
				mode === "development"
					? "http://localhost:5173"
					: "https://learn-mcp-step-04.rabia-mcp-lab.workers.dev",
			),
			// Secrets. Only their names are here. The values are set with "cf workers secrets".
			BETTER_AUTH_SECRET: bindings.secret(),
			GOOGLE_CLIENT_ID: bindings.secret(),
			GOOGLE_CLIENT_SECRET: bindings.secret(),
		},
		// Keep the logs of the deployed Worker, so errors can be read in the dashboard.
		observability: {
			enabled: true,
			logs: { enabled: true },
		},
	},
}));
