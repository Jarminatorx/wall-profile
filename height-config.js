// height-config.js — height fields in the wall, light, sound, token and scene
// windows, stored in Wall Height 7.0.8's flags so globalThis.WallHeight and
// modules made for it read them. Runs only while the Wall Height module is not active.

import { log, setting } from "./const.js";
import { DATA_SCOPE, advancedVision, getWallBounds } from "./heights.js";

const KEY = "ENHANCEDWALLHEIGHT.Heights";

function t(key) {
  return game.i18n.localize(`${KEY}.${key}`);
}

function esc(value) {
  const text = String(value ?? "");
  const escape = globalThis.foundry?.utils?.escapeHTML;
  return typeof escape === "function" ? escape(text) : text;
}

export function rootOf(app, html) {
  if (typeof HTMLElement !== "undefined" && html instanceof HTMLElement) return html;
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

function formGroup(label, field, { units, hints = [] } = {}) {
  const unitsHtml = units ? ` <span class="units">(${esc(units)})</span>` : "";
  return `<div class="form-group"><label>${esc(label)}${unitsHtml}</label><div class="form-fields">${field}</div>${hints.join("")}</div>`;
}

function fieldset(groups) {
  return `<fieldset><legend>${esc(t("Legend"))}</legend>${groups.join("")}</fieldset>`;
}

function fitted(app, added) {
  if (added) app?.setPosition?.({ height: "auto" });
  return added;
}

export function renderWallConfig(app, html) {
  const root = rootOf(app, html);
  if (!root || !advancedVision() || has(root, `flags.${DATA_SCOPE}.top`)) return false;
  const after = anchor(root, "door", "fieldset");
  if (!after) return false;
  const { top, bottom } = getWallBounds(app.document);
  after.insertAdjacentHTML("afterend", fieldset([
    formGroup(t("WallTop"), numberInput(`flags.${DATA_SCOPE}.top`, finiteText(top), "Infinity")),
    formGroup(t("WallBottom"), numberInput(`flags.${DATA_SCOPE}.bottom`, finiteText(bottom), "-Infinity"))
  ]));
  return fitted(app, true);
}

export function renderAmbientLightConfig(app, html) {
  const root = rootOf(app, html);
  if (!root || !advancedVision()) return false;
  const doc = app.document ?? {};
  let added = false;
  const lightingName = `flags.${DATA_SCOPE}.advancedLighting`;
  const walls = anchor(root, "walls", ".form-group");
  if (walls && !has(root, lightingName)) {
    const global = setting("advancedLighting") !== false;
    const hints = [global && hint(t("AdvancedLightingGlobal")), hint(t("AdvancedLightingHint"))].filter(Boolean);
    const own = doc.flags?.[DATA_SCOPE]?.advancedLighting === true;
    walls.insertAdjacentHTML("afterend", formGroup(t("AdvancedLighting"), checkbox(lightingName, own, global), { hints }));
    added = true;
  }
  const rangeName = "flags.levels.rangeTop";
  const elevation = anchor(root, "elevation", ".form-group");
  if (elevation && !game.modules.get("levels")?.active && !has(root, rangeName)) {
    const field = numberInput(rangeName, finiteText(doc.flags?.levels?.rangeTop), "Infinity");
    elevation.insertAdjacentHTML("afterend", formGroup(t("RangeTop"), field, { units: unitsOf(doc.parent) }));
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
  const name = `flags.${DATA_SCOPE}.tokenHeight`;
  if (!root || has(root, name)) return false;
  const after = anchor(root, "lockRotation", ".form-group");
  if (!after) return false;
  const data = app.token ?? app.document ?? {};
  const own = Number(data.flags?.[DATA_SCOPE]?.tokenHeight);
  const value = Number.isFinite(own) && own !== 0 ? String(own) : "";
  const hints = [];
  const eye = app.document?.object?.losHeight;
  if (Number.isFinite(eye)) {
    const height = round2(eye - Number(data.elevation ?? 0));
    hints.push(hint(game.i18n.format(`${KEY}.TokenHeightHint`, { height, eye: round2(eye) })));
  }
  const field = numberInput(name, value, t("Automatic"));
  after.insertAdjacentHTML("afterend", formGroup(t("TokenHeight"), field, { units: unitsOf(globalThis.canvas?.scene), hints }));
  return fitted(app, true);
}

export function renderSceneConfig(app, html) {
  const root = rootOf(app, html);
  const name = `flags.${DATA_SCOPE}.advancedVision`;
  if (!root || has(root, name)) return false;
  const after = anchor(root, "environment.globalLight.enabled", "fieldset");
  if (!after) return false;
  const field = checkbox(name, advancedVision(app.document));
  after.insertAdjacentHTML("afterend", fieldset([
    formGroup(t("AdvancedVision"), field, { hints: [hint(t("AdvancedVisionHint"))] })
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
      try { render(app, html); } catch (err) { log(`${hook} heights: ${err?.message ?? err}`); }
    });
  }
}
