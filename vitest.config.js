import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/unit/*.test.mjs"],
    setupFiles: ["test/unit/setup.mjs"],
    pool: "forks",
    isolate: true
  }
});
