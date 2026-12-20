import { wrap } from "./lib-wrapper.js";

// A part declares its libWrapper targets, its hooks, its window listeners and what it drops when the canvas is torn down.
// True when every wrap registered.
export function install({ wraps = [], hooks = [], listeners = [] }) {
  for (const [hook, fn] of hooks) Hooks.on(hook, fn);
  for (const listener of listeners) window.addEventListener(...listener);
  return wraps.map(target => wrap(...target)).every(Boolean);
}

export function tearDown(parts) {
  for (const part of parts) part.tearDown?.();
}
