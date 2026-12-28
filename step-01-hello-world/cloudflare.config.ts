import { defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		// The Worker's name becomes part of its public URL when it is deployed.
		name: "learn-mcp-step-01",
		// Fixes the version of Cloudflare's runtime behaviour this code was written for.
		compatibilityDate: "2026-12-28",
		entrypoint,
		// Keep the logs of the deployed Worker, so errors can be read in the dashboard.
		observability: {
			enabled: true,
			logs: { enabled: true },
		},
	},
});
