import { expect, it, vi } from "vitest";
import "./stubs.mjs";
import { retireAdvancedLighting } from "../../scripts/host/retired-settings.js";

const world = (value, isActiveGM = true) => {
  const stored = value === undefined ? undefined : { value, delete: vi.fn(async () => {}) }, info = vi.fn();
  game.user = { isGM: true, isActiveGM };
  game.settings.storage = new Map([["world", { getSetting: key => (key === "wall-profile.advancedLighting" ? stored : undefined) }]]);
  globalThis.ui = { notifications: { info } };
  return { stored, info };
};

it.each([[false, 1], ["false", 1], [true, 0]])("a world that stored %s: the setting is removed, and %i notice shown", async (value, notices) => {
  const { stored, info } = world(value);
  await retireAdvancedLighting();
  expect(stored.delete).toHaveBeenCalledTimes(1);
  expect(info).toHaveBeenCalledTimes(notices);
});

it("a world that never stored it, and a client that is not the active GM, do nothing", async () => {
  const untouched = world(undefined);
  await retireAdvancedLighting();
  expect(untouched.info).not.toHaveBeenCalled();
  const other = world(false, false);
  await retireAdvancedLighting();
  expect(other.stored.delete).not.toHaveBeenCalled();
});
