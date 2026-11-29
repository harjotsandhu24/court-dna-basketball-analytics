import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
      // "server-only" throws outside a React Server Components build; tests import server modules directly
      "server-only": fileURLToPath(new URL("./tests/helpers/serverOnlyStub.ts", import.meta.url)),
    },
  },
});
