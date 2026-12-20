// core/freeze.js — plain data made immutable.

const isObject = value => value !== null && typeof value === "object";

// Freezes `value` and every object inside it; returns it.
export function deepFreeze(value) {
  if (!isObject(value)) return value;
  if (Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}
