// wall-label.js — "top / bottom" written along a wall on the walls layer.

import { setting } from "../host/settings.js";
import { heightsOn } from "../host/height-flags.js";

export const LABEL_NAME = "wall-profile-label";

export function labelText({ bottom, top }) {
  return `${Number.isFinite(top) ? top : "Inf"} / ${Number.isFinite(bottom) ? bottom : "-Inf"}`;
}

export function labelsShown({ bottom, top }) {
  return setting("wallLabels") && heightsOn() && (Number.isFinite(top) || Number.isFinite(bottom));
}

// The angle of the line from (x0, y0) to (x1, y1), turned so text along it reads upright.
export function uprightAngle(x0, y0, x1, y1) {
  let angle = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI;
  while (angle > 90) angle -= 180;
  while (angle <= -90) angle += 180;
  return angle;
}

export function findLabel(wall) {
  return wall.line?.children.find(c => c.name === LABEL_NAME) ?? null;
}

function place(label, [x0, y0, x1, y1]) {
  label.position.set((x0 + x1) / 2, (y0 + y1) / 2);
  label.angle = uprightAngle(x0, y0, x1, y1);
}

// Puts a wall's label, if it has one, where the wall is now. Its text stays: the wheel shows heights not saved yet.
export function placeLabel(wall) {
  const label = wall.line && !wall.destroyed ? findLabel(wall) : null;
  if (label) place(label, wall.coords);
}

// Draws, updates or removes the label on a wall (or the wall window's copy),
// at the middle of its coords [x0, y0, x1, y1]. Returns whether it is shown.
export function drawLabel(wall, bounds, coords) {
  const line = wall.line;
  let label = findLabel(wall);
  if (!labelsShown(bounds)) {
    if (label) { line.removeChild(label); label.destroy(); }
    return false;
  }
  if (!label) {
    const style = CONFIG.canvasTextStyle.clone();
    style.fontSize = style.fontSize * 2 / 3;
    label = new foundry.canvas.containers.PreciseText("", style);
    label.name = LABEL_NAME;
    label.anchor.set(0.5);
    label.interactiveChildren = false;
    line.addChild(label);
  }
  label.style.fill = wall._getWallColor();
  label.text = labelText(bounds);
  place(label, coords);
  return true;
}
