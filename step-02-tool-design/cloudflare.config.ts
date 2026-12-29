import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		// The Worker's name becomes part of its public URL when it is deployed.
		name: "learn-mcp-step-02",
		// Fixes the version of Cloudflare's runtime behaviour this code was written for.
		compatibilityDate: "2026-12-28",
		entrypoint,
		// Connects the notes storage (Workers KV) to the code, under the name NOTES.
		// The ID comes from "cf kv namespaces create". It is an address, not a secret.
		env: {
			NOTES: bindings.kv({ id: "f1191747992846a992c7adcf6e8db14f" }),
		},
		// Keep the logs of the deployed Worker, so errors can be read in the dashboard.
		observability: {
			enabled: true,
			logs: { enabled: true },
		},
	},
});
