import { deepFreeze } from "../../node_modules/panel-kit/lib/freeze.js";

/** What the store takes for each height with a row in the wall or light window. null: no limit. */
export const HEIGHT_FLAGS = deepFreeze({
  top: { kind: "number", default: null },
  bottom: { kind: "number", default: null },
  rangeTop: { kind: "number", default: null }
});
