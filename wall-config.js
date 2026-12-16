// wall-config.js — the wall's configuration window (0.4.9).
//
// Foundry 14.367 (PlaceableConfig, probed): opening a wall's window hides the
// real wall and draws a copy of it (`_createPreview`: object.clone(),
// _previewType "config"), which follows the form's unsaved changes. The copy
// takes no mouse input, so the wall's points can't be dragged while the
// window is open, and Wall Height (which labels a wall only from
// Wall#refresh) never labels it.
//
// Live Wall Points (client, on by default): walls open with no copy
// (core's own path for a wall that isn't drawn: a document clone), so
// the real wall stays on the canvas, draggable, with Wall Height's label.
// The form's changes then show when saved (Update Wall, or at once with
// Apply Wall Changes Immediately). A dragged point is saved when it is
// dropped, as always. The window shows the wall's coordinates; Foundry
// redraws it when the wall changes, so after a drag it shows the new ones
// (and an unsaved change in it is lost, unless changes are applied at once).
//
// Off: core's copy, and this module writes Wall Height's label on it (same
// text and look), following the height sliders as they move.

import { MODULE_ID, log, setting } from "./const.js";
import * as wallHeight from "./compat/wall-height.js";
import { uprightAngle } from "./heights.js";
import * as slowDoors from "./compat/slow-doors.js";

export function liveWallPointsOn() {
  return setting("liveWallPoints") !== false;
}

// libWrapper MIXED on WallConfig#_createPreview (inherited from
// PlaceableConfig). Live Wall Points on, for a wall: returns what core itself
// returns when options.preview is off (a clone of the document that is never
// drawn), without calling through, so no copy is drawn and the real wall stays
// shown and live. Otherwise calls through. (0.4.9 set options.preview, but
// ApplicationV2 freezes its options, so that never took.)
export function createPreviewWrapper(wrapped, data = {}, ...rest) {
  if (liveWallPointsOn() && this?.document?.documentName === "Wall") {
    try {
      const preview = this.document.clone(data ?? {});
      preview._destroyed = true;
      log(`live wall points: no copy for wall ${this.document.id}`);
      return preview;
    } catch (err) { log(`live wall points failed, Foundry's copy instead: ${err?.message ?? err}`); }
  }
  return wrapped(data, ...rest);
}

// The copy a wall's window draws.
export function isConfigPreview(wall) {
  return !!wall?.isPreview && wall._previewType === "config";
}

// refreshWall hook: Wall Height's label on the window's copy.
export function labelPreview(wall) {
  if (!isConfigPreview(wall) || !wall.line || wall.destroyed) return false;
  const old = wall.line.children?.find(c => c.name === wallHeight.LABEL_NAME);
  const bounds = wallHeight.getBounds(wall.document);
  const show = wallHeight.heightsApply() && wallHeight.labelsOn()
    && (Number.isFinite(bounds.top) || Number.isFinite(bounds.bottom));
  if (!show) {
    if (old) { wall.line.removeChild(old); old.destroy?.(); }
    return false;
  }
  let text = old;
  if (!text) {
    const style = globalThis.CONFIG.canvasTextStyle.clone();
    style.fontSize /= 1.5;
    text = new foundry.canvas.containers.PreciseText("", style);
    text.name = wallHeight.LABEL_NAME;
    text.interactiveChildren = false;
    text.anchor.set(0.5, 0.5);
    wall.line.addChild(text);
  }
  try { text.style.fill = wall._getWallColor(); } catch { /* keep the last colour */ }
  text.text = wallHeight.labelText(bounds);
  const [x0, y0, x1, y1] = wall.document.c;
  text.position.set((x0 + x1) / 2, (y0 + y1) / 2);
  text.angle = uprightAngle(x0, y0, x1, y1);
  return true;
}

// Apply Wall Changes Immediately (client, on by default; 0.4.10): each change
// in a wall's window is saved as it is made, the same as Slow Doors' setting
// of that name, for people without Slow Doors. While Slow Doors' own is on,
// this stands aside (it already covers every wall).
export function applyImmediatelyOn() {
  return setting("applyImmediately") !== false;
}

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

// renderWallConfig hook: save each change as it is made.
export function watchChanges(app, root) {
  if (!root?.addEventListener) return false;
  root._ewhLiveWatch?.abort();
  if (!applyImmediatelyOn() || slowDoors.appliesWallChangesImmediately()) return false;
  const watch = root._ewhLiveWatch = new AbortController();
  const waiting = new Map();   // field name -> timer
  const saveField = async el => {
    clearTimeout(waiting.get(el.name)); waiting.delete(el.name);
    if (!el?.name || el.disabled || el.readOnly || slowDoors.ownsField(el)) return;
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
