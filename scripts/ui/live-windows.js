// The heights in the wall and light windows. The panel kit's host places them, and its session saves them live.

import { defineSchema } from "../../node_modules/panel-kit/lib/settings.js";
import { contribute, hosts, offerHost } from "../../node_modules/panel-kit/host/index.js";
import { HEIGHT_FLAGS } from "../core/flag-schema.js";
import { MODULE_ID, moduleActive } from "../host/const.js";
import { field, heightsOn, wallBounds } from "../host/height-flags.js";
import { errorOnce } from "../host/log.js";
import { edgesChanged } from "../height-model/registry.js";
import { refreshPerception } from "../vision/sight-wrappers.js";
import { anchor, fieldset, finiteText, formGroup, numberInput, rangeTopRow, t } from "./fields.js";

const LABELS = { top: "WallTop", bottom: "WallBottom", rangeTop: "RangeTop" };

const schemaOf = keys => defineSchema({
  module: MODULE_ID,
  name: field,
  text: key => t(LABELS[key]),
  settings: keys.map(key => ({ key, stored: HEIGHT_FLAGS[key], shown: { control: "number" } }))
});

// api.wallConfigSection, which Slow Doors 2 asks for.
export function wallConfigSection(root) {
  return anchor(root, field("top"), "fieldset");
}

function showHeights(doc) {
  edgesChanged();
  refreshPerception("sources");
  try { doc.object?.refresh(); } catch (err) { errorOnce("live-windows.refresh", "a wall failed to redraw; its height label may be stale", err); }
}

/** A drag changes the wall on this client with no update to announce it. Every edit is heard, because Slow Doors' height rows have names of their own. */
export function followHeights({ document: doc, session }) {
  const now = () => { const { bottom, top } = wallBounds(doc); return `${bottom}/${top}`; };
  let shown = now();
  return session.subscribe(() => {
    const next = now();
    if (next === shown) return;
    shown = next;
    showHeights(doc);
  });
}

export const wallHeights = {
  ref: { module: MODULE_ID, id: "heights" },
  window: "wall",
  place: "heights",
  schema: schemaOf(["top", "bottom"]),
  when: () => heightsOn(),
  mount(target, host) {
    const row = (key, none) => formGroup(t(LABELS[key]), numberInput(field(key), finiteText(host.session.get(field(key))), none));
    target.innerHTML = fieldset([row("top", "Infinity"), row("bottom", "-Infinity")]);
    return { destroy: followHeights(host) };
  }
};

export const lightRange = {
  ref: { module: MODULE_ID, id: "range-top" },
  window: "light",
  place: "placement",
  schema: schemaOf(["rangeTop"]),
  when: () => heightsOn(),
  mount(target, { session, document: doc }) {
    target.innerHTML = rangeTopRow(session.get(field("rangeTop")), doc.parent);
    return { destroy() {} };
  }
};

export function offerWindows() {
  offerHost({
    module: MODULE_ID,
    words: {
      get rejected() { return game.i18n.localize("WALLPROFILE.Window.Rejected"); },
      get restore() { return game.i18n.localize("WALLPROFILE.Window.RestoreFailed"); }
    }
  });
}

export function contributeSections() {
  contribute(wallHeights);
  contribute(lightRange);
}

const LIVE_SHEET = Symbol.for("rune-goblin.panel-live-sheet.1");

/** A neighbour from before the host saves its window's fields itself and cannot be told to stop. */
export function standDownForOldNeighbours() {
  if (moduleActive("slow-doors") && game.settings.settings.has("slow-doors.liveWallConfig")) hosts().standDown("wall", "this Slow Doors saves the wall window itself");
  const lightSheets = Object.values(CONFIG.AmbientLight.sheetClasses.base ?? {});
  if (moduleActive("penumbra") && !lightSheets.some(({ cls }) => cls?.[LIVE_SHEET])) hosts().standDown("light", "Penumbra's light window saves itself");
}
