// height-config.js — height fields in the sound, token and scene windows.
// The wall and light windows take theirs through live-windows.js.

import { errorOnce } from "../host/log.js";
import { field, tokenHeight, lightRangeTop, heightsOn } from "../host/height-flags.js";
import { eye as eyeOf } from "../height-model/eye.js";
import { anchor, checkbox, fieldset, formGroup, hint, numberInput, rangeTopRow, t, unitsOf } from "./fields.js";

function rootOf(app, html) {
  if (html instanceof HTMLElement) return html;
  return html?.[0] ?? app.element ?? null;
}

function has(root, name) {
  return !!root?.querySelector(`[name="${name}"]`);
}

function fitted(app, added) {
  if (added) app.setPosition({ height: "auto" });
  return added;
}

export function renderAmbientSoundConfig(app, html) {
  const root = rootOf(app, html);
  if (!root || !heightsOn() || has(root, field("rangeTop"))) return false;
  const elevation = anchor(root, "elevation", ".form-group");
  if (!elevation) return false;
  elevation.insertAdjacentHTML("afterend", rangeTopRow(lightRangeTop(app.document), app.document.parent));
  return fitted(app, true);
}

function round2(v) {
  return Math.round(v * 100) / 100;
}

export function renderTokenConfig(app, html) {
  const root = rootOf(app, html);
  const name = field("tokenHeight");
  if (!root || has(root, name)) return false;
  const after = anchor(root, "lockRotation", ".form-group");
  if (!after) return false;
  const data = app.token ?? app.document ?? {};
  const value = String(tokenHeight(data) ?? "");
  const hints = [];
  if (app.document?.object) {
    const eye = eyeOf(app.document);
    const height = round2(eye - Number(data.elevation ?? 0));
    hints.push(hint(game.i18n.format("WALLPROFILE.Heights.TokenHeightHint", { height, eye: round2(eye) })));
  }
  const input = numberInput(name, value, t("Automatic"));
  after.insertAdjacentHTML("afterend", formGroup(t("TokenHeight"), input, { units: unitsOf(canvas.scene), hints }));
  return fitted(app, true);
}

export function renderSceneConfig(app, html) {
  const root = rootOf(app, html);
  const name = field("advancedVision");
  if (!root || has(root, name)) return false;
  const after = anchor(root, "environment.globalLight.enabled", "fieldset");
  if (!after) return false;
  const input = checkbox(name, heightsOn(app.document));
  after.insertAdjacentHTML("afterend", fieldset([
    formGroup(t("AdvancedVision"), input, { hints: [hint(t("AdvancedVisionHint"))] })
  ]));
  return fitted(app, true);
}

const RENDERERS = {
  renderAmbientSoundConfig,
  renderTokenConfig,
  renderPrototypeTokenConfig: renderTokenConfig,
  renderSceneConfig
};

export const heightConfig = {
  hooks: Object.entries(RENDERERS).map(([hook, render]) => [hook, (app, html) => {
    try { render(app, html); } catch (err) { errorOnce(`height-config.${hook}`, `${hook}: the height fields failed; the window shows without them`, err); }
  }])
};
