import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
export default defineConfig({
  test: { environment: "node", include: ["research/game_match_audit/**/*.audit.ts"], testTimeout: 3_600_000, hookTimeout: 3_600_000 },
  resolve: { alias: { "@": fileURLToPath(new URL("../..", import.meta.url)), "server-only": fileURLToPath(new URL("../../tests/helpers/serverOnlyStub.ts", import.meta.url)) } },
});
