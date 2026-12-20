// height-config.js — height fields in the wall, light, sound, token and scene
// windows (height-flags.js).

import { errorOnce } from "../host/const.js";
import { settingOr } from "../host/settings.js";
import { field, wallBounds, tokenHeight, lightRangeTop, advancedLighting, heightsOn } from "../host/height-flags.js";
import { eye as eyeOf } from "../height-model/eye.js";

const KEY = "WALLPROFILE.Heights";

function t(key) {
  return game.i18n.localize(`${KEY}.${key}`);
}

function esc(value) {
  return foundry.utils.escapeHTML(String(value ?? ""));
}

export function rootOf(app, html) {
  if (html instanceof HTMLElement) return html;
  return html?.[0] ?? app?.element ?? null;
}

function has(root, name) {
  return !!root?.querySelector?.(`[name="${name}"]`);
}

function anchor(root, name, container) {
  return root?.querySelector?.(`[name="${name}"]`)?.closest?.(container) ?? null;
}

function unitsOf(scene) {
  return scene?.grid?.units || globalThis.game?.system?.grid?.units || t("Distance");
}

function finiteText(v) {
  return Number.isFinite(v) ? String(v) : "";
}

function numberInput(name, value, placeholder) {
  return `<input type="number" step="any" name="${name}" value="${esc(value)}" placeholder="${esc(placeholder)}">`;
}

function checkbox(name, checked, disabled = false) {
  const attrs = [`type="checkbox"`, `name="${name}"`];
  if (checked) attrs.push("checked");
  if (disabled) attrs.push("disabled");
  return `<input ${attrs.join(" ")}>`;
}

function hint(text) {
  return `<p class="hint">${esc(text)}</p>`;
}

function formGroup(label, input, { units, hints = [] } = {}) {
  const unitsHtml = units ? ` <span class="units">(${esc(units)})</span>` : "";
  return `<div class="form-group"><label>${esc(label)}${unitsHtml}</label><div class="form-fields">${input}</div>${hints.join("")}</div>`;
}

function fieldset(groups) {
  return `<fieldset><legend>${esc(t("Legend"))}</legend>${groups.join("")}</fieldset>`;
}

function fitted(app, added) {
  if (added) app?.setPosition?.({ height: "auto" });
  return added;
}

// api.wallConfigSection: the fieldset renderWallConfig adds to a wall's window, or null.
export function wallConfigSection(root) {
  return anchor(root, field("top"), "fieldset");
}

export function renderWallConfig(app, html) {
  const root = rootOf(app, html);
  if (!root || !heightsOn() || has(root, field("top"))) return false;
  const after = anchor(root, "door", "fieldset");
  if (!after) return false;
  const { top, bottom } = wallBounds(app.document);
  after.insertAdjacentHTML("afterend", fieldset([
    formGroup(t("WallTop"), numberInput(field("top"), finiteText(top), "Infinity")),
    formGroup(t("WallBottom"), numberInput(field("bottom"), finiteText(bottom), "-Infinity"))
  ]));
  return fitted(app, true);
}

export function renderAmbientLightConfig(app, html) {
  const root = rootOf(app, html);
  if (!root || !heightsOn()) return false;
  const doc = app.document ?? {};
  let added = false;
  const lightingName = field("advancedLighting");
  const walls = anchor(root, "walls", ".form-group");
  if (walls && !has(root, lightingName)) {
    const global = settingOr("advancedLighting");
    const hints = [global && hint(t("AdvancedLightingGlobal")), hint(t("AdvancedLightingHint"))].filter(Boolean);
    const own = advancedLighting(doc);
    walls.insertAdjacentHTML("afterend", formGroup(t("AdvancedLighting"), checkbox(lightingName, own, global), { hints }));
    added = true;
  }
  const rangeName = field("rangeTop");
  const elevation = anchor(root, "elevation", ".form-group");
  if (elevation && !has(root, rangeName)) {
    const input = numberInput(rangeName, finiteText(lightRangeTop(doc)), "Infinity");
    elevation.insertAdjacentHTML("afterend", formGroup(t("RangeTop"), input, { units: unitsOf(doc.parent) }));
    added = true;
  }
  return fitted(app, added);
}

export const renderAmbientSoundConfig = renderAmbientLightConfig;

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
    hints.push(hint(game.i18n.format(`${KEY}.TokenHeightHint`, { height, eye: round2(eye) })));
  }
  const input = numberInput(name, value, t("Automatic"));
  after.insertAdjacentHTML("afterend", formGroup(t("TokenHeight"), input, { units: unitsOf(globalThis.canvas?.scene), hints }));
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
  renderWallConfig,
  renderAmbientLightConfig,
  renderAmbientSoundConfig,
  renderTokenConfig,
  renderPrototypeTokenConfig: renderTokenConfig,
  renderSceneConfig
};

export function installHeightConfig() {
  for (const [hook, render] of Object.entries(RENDERERS)) {
    Hooks.on(hook, (app, html) => {
      try { render(app, html); } catch (err) { errorOnce(`height-config.${hook}`, `${hook}: the height fields failed; the window shows without them`, err); }
    });
  }
}
