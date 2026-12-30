import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

// cf dev and cf deploy build the Worker with Vite and Cloudflare's plugin.
export default defineConfig({
	plugins: [cloudflare()],
});
