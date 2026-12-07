import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import pkg from "./package.json" with { type: "json" };

// The server that `npm run dev` forwards the API calls to.
const backend = process.env.LLDAP_DEV_BACKEND ?? "http://localhost:17170";

export default defineConfig({
  // Relative URLs, resolved against the <base> that the server rewrites when LLDAP is served under
  // a sub-path.
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: {
    // The server caches everything in /static forever: only hashed files can go there.
    assetsDir: "static",
    assetsInlineLimit: 0,
  },
  server: {
    proxy: Object.fromEntries(
      ["/api", "/auth", "/settings"].map((path) => [path, backend]),
    ),
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
  },
});
