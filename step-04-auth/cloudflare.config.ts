import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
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
		},
		// Keep the logs of the deployed Worker, so errors can be read in the dashboard.
		observability: {
			enabled: true,
			logs: { enabled: true },
		},
	},
});
