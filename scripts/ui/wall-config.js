// wall-config.js — the wall's configuration window.
//
// Foundry 14.367 (PlaceableConfig, probed): opening a wall's window hides the
// real wall and draws a copy of it (`_createPreview`: object.clone(),
// _previewType "config"), which follows the form's unsaved changes. The copy
// takes no mouse input, so the wall's points can't be dragged while the
// window is open, and the height label (drawn from Wall#refresh) never
// appears on it.
//
// Live Wall Points (client, on by default): walls open with no copy
// (core's own path for a wall that isn't drawn: a document clone), so
// the real wall stays on the canvas, draggable, with its height label.
// The form's changes then show when saved (Update Wall, or at once with
// Apply Wall Changes Immediately). A dragged point is saved when it is
// dropped, as always. The window shows the wall's coordinates; Foundry
// redraws it when the wall changes, so after a drag it shows the new ones
// (and an unsaved change in it is lost, unless changes are applied at once).
//
// Off: core's copy, with the same height label written on it, following
// the height sliders as they move.

import { MODULE_ID } from "../host/const.js";
import { setting } from "../host/settings.js";
import { log, errorOnce } from "../host/log.js";
import { wallBounds } from "../host/height-flags.js";
import { drawLabel } from "./wall-label.js";
import { appliesWallChanges, ownsConfigField } from "../height-model/providers.js";

// libWrapper MIXED on WallConfig#_createPreview (inherited from
// PlaceableConfig). Live Wall Points on, for a wall: returns what core itself
// returns when options.preview is off (a clone of the document that is never
// drawn), without calling through, so no copy is drawn and the real wall stays
// shown and live. Otherwise calls through. (Setting options.preview does
// nothing: ApplicationV2 freezes its options.)
export function createPreviewWrapper(wrapped, data = {}, ...rest) {
  if (setting("liveWallPoints") && this?.document?.documentName === "Wall") {
    try {
      const preview = this.document.clone(data ?? {});
      preview._destroyed = true;
      log(`live wall points: no copy for wall ${this.document.id}`);
      return preview;
    } catch (err) { errorOnce("wall-config.livePoints", "Live Wall Points failed; Foundry's preview copy instead", err); }
  }
  return wrapped(data, ...rest);
}

// The copy a wall's window draws.
export function isConfigPreview(wall) {
  return !!wall?.isPreview && wall._previewType === "config";
}

// refreshWall hook: the height label on the window's copy.
export function labelPreview(wall) {
  if (!isConfigPreview(wall) || !wall.line || wall.destroyed) return false;
  return drawLabel(wall, wallBounds(wall.document), wall.document.c);
}

// Apply Wall Changes Immediately (client, on by default): each change
// in a wall's window is saved as it is made, the same as Slow Doors' setting
// of that name, for people without Slow Doors. While Slow Doors' own is on,
// this stands aside (it already covers every wall).

// A form field's value as the document takes it.
export function fieldValue(el) {
  if (el.type === "checkbox") return el.checked;
  if (el.type === "number" || el.type === "range") return el.value === "" ? null : Number(el.value);
  return el.value;
}

// The update for one changed field. The wall's points (c.0 .. c.3) go as the
// whole c array, read from the window's four fields.
export function changeFor(el, root, doc) {
  const name = el.name;
  if (/^c\.\d$/.test(name)) {
    const c = [...(doc.c ?? [])];
    for (let i = 0; i < 4; i++) {
      const f = root.querySelector?.(`[name="c.${i}"]`);
      const v = f ? Number(f.value) : NaN;
      if (Number.isFinite(v)) c[i] = v;
    }
    return c.length === 4 && c.every(Number.isFinite) ? { c } : null;
  }
  return { [name]: fieldValue(el) };
}

// Typed boxes and dragged sliders fire `input` as they go, `change` only on
// release or when the box loses focus (so a typed Proximity distance used to
// wait for a click elsewhere). Those are saved once typing or dragging pauses.
export const TYPING_PAUSE_MS = 300;
const LIVE_TYPES = new Set(["number", "text", "range", "search"]);

const watches = new WeakMap();   // a window's root element -> the AbortController of its listeners

// renderWallConfig hook: save each change as it is made.
export function watchChanges(app, root) {
  if (!root?.addEventListener) return false;
  watches.get(root)?.abort();
  if (!setting("applyImmediately") || appliesWallChanges()) return false;
  const watch = new AbortController();
  watches.set(root, watch);
  const waiting = new Map();   // field name -> timer
  const saveField = async el => {
    clearTimeout(waiting.get(el.name)); waiting.delete(el.name);
    if (!el?.name || el.disabled || el.readOnly || ownsConfigField(el)) return;
    const doc = app.document;
    if (!doc?.isOwner) return;
    const change = changeFor(el, root, doc);
    if (!change) return;
    try { await doc.update(change, { render: false }); }
    catch (err) { console.warn(`${MODULE_ID} | saving ${el.name} at once failed (Update Wall will still save it):`, err); }
  };
  root.addEventListener("change", ev => saveField(ev.target), { signal: watch.signal });
  root.addEventListener("input", ev => {
    const el = ev.target;
    if (!el?.name || !LIVE_TYPES.has(el.type)) return;
    // An emptied box (about to be retyped) or a half-typed number waits for change.
    if (el.type === "number" && (el.value === "" || !Number.isFinite(Number(el.value)))) return;
    clearTimeout(waiting.get(el.name));
    waiting.set(el.name, setTimeout(() => saveField(el), TYPING_PAUSE_MS));
  }, { signal: watch.signal });
  watch.signal.addEventListener("abort", () => { for (const t of waiting.values()) clearTimeout(t); waiting.clear(); });
  return true;
}
