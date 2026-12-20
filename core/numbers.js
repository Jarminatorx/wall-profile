// core/numbers.js — numbers that may be missing.

export const finiteOr = (value, none) => (Number.isFinite(value) ? value : none);
