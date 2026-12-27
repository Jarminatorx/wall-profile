import { field } from "../host/height-flags.js";

export function t(key) {
  return game.i18n.localize(`WALLPROFILE.Heights.${key}`);
}

function esc(value) {
  return foundry.utils.escapeHTML(String(value ?? ""));
}

export function anchor(root, name, container) {
  return root?.querySelector(`[name="${name}"]`)?.closest(container) ?? null;
}

export function unitsOf(scene) {
  return scene?.grid?.units || game.system.grid.units || t("Distance");
}

export function finiteText(v) {
  return Number.isFinite(v) ? String(v) : "";
}

export function numberInput(name, value, placeholder) {
  return `<input type="number" step="any" name="${name}" value="${esc(value)}" placeholder="${esc(placeholder)}">`;
}

export function checkbox(name, checked) {
  return `<input type="checkbox" name="${name}"${checked ? " checked" : ""}>`;
}

export function hint(text) {
  return `<p class="hint">${esc(text)}</p>`;
}

export function formGroup(label, input, { units, hints = [] } = {}) {
  const unitsHtml = units ? ` <span class="units">(${esc(units)})</span>` : "";
  return `<div class="form-group"><label>${esc(label)}${unitsHtml}</label><div class="form-fields">${input}</div>${hints.join("")}</div>`;
}

export function fieldset(groups) {
  return `<fieldset><legend>${esc(t("Legend"))}</legend>${groups.join("")}</fieldset>`;
}

export function rangeTopRow(value, scene) {
  return formGroup(t("RangeTop"), numberInput(field("rangeTop"), finiteText(value), "Infinity"), { units: unitsOf(scene) });
}
