import { expect } from "vitest";

globalThis.Hooks = { on() {}, once() {}, callAll() {} };

// Relative tolerance, as the old near(): |a - b| <= eps * max(1, |b|).
expect.extend({
  toBeNear(received, expected, eps = 1e-6) {
    const pass = Math.abs(received - expected) <= eps * Math.max(1, Math.abs(expected));
    return {
      pass,
      message: () => `expected ${received} ${pass ? "not " : ""}to be within ${eps} (relative) of ${expected}`
    };
  }
});
