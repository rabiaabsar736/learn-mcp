import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Run the tests inside Cloudflare's Workers runtime, not in Node.js.
// "config: true" makes them use the settings in cloudflare.config.ts.
export default defineConfig({
	plugins: [cloudflareTest({ config: true })],
});
