import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/*.test.mjs"],
    setupFiles: ["test/setup.mjs"],
    pool: "forks",
    isolate: true
  }
});
