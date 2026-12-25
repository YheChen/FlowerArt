import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)).replace(/\/$/, "") } },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    // Some tests draw whole bouquets on the CPU. On a busy computer that takes a while.
    testTimeout: 120_000,
    hookTimeout: 60_000,
  },
});
