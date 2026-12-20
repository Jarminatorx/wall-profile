// Foundry stubbed just enough for Wall Profile's modules.
// Import this first, then the module files.
import { recordSpan, objectSpan } from "../../scripts/height-model/sweeps.js";
import { wallBounds, heightsOn } from "../../scripts/host/height-flags.js";
import { registerEdge } from "../../scripts/height-model/registry.js";
import { SETTINGS } from "../../scripts/host/settings.js";

export const mods = new Map([["wall-profile", {}]]);
// A setting a test has not set reads as its registered default, as game.settings.get gives it.
export const settings = {};

class Point { constructor(x, y) { this.x = x; this.y = y; } equals(p) { return p.x === this.x && p.y === this.y; } }
class Rectangle {
  constructor(x, y, w, h) { Object.assign(this, { x, y, width: w, height: h }); }
  normalize() { return this; }
}

// Like V14 14.367's Edge (constructor, clone, crossings), from the probe.
export class Edge {
  intersections = {};
  constructor(a, b, { id, object, direction, type, light, darkness, move, sight, sound, threshold = null, priority } = {}) {
    this.a = new Point(a.x, a.y); this.b = new Point(b.x, b.y);
    this.type = type || "wall";
    if (id) this.id = id;
    this.object = object;
    this.direction = direction ?? 0;
    this.light = light ?? 0; this.darkness = darkness ?? 0; this.move = move ?? 0; this.sight = sight ?? 0; this.sound = sound ?? 0;
    this.threshold = threshold; this.priority = priority ?? 0;
    const isSE = b.x === a.x ? b.y > a.y : b.x > a.x;
    this.nw = isSE ? this.a : this.b; this.se = isSE ? this.b : this.a;
  }
  // As core: true when the edge's threshold lets a source at point through
  // (Proximity: closer than the threshold; Reverse Proximity: farther).
  applyThreshold(type, point, externalRadius = 0) {
    const t = this.threshold?.[type];
    if (!t) return false;
    const dx = this.b.x - this.a.x, dy = this.b.y - this.a.y, L2 = dx * dx + dy * dy;
    const u = L2 ? Math.max(0, Math.min(1, ((point.x - this.a.x) * dx + (point.y - this.a.y) * dy) / L2)) : 0;
    const d = Math.hypot(this.a.x + dx * u - point.x, this.a.y + dy * u - point.y);
    return this[type] === 30 ? Math.max(d - externalRadius, 0) < t : (d + externalRadius) > t;
  }
  // 0 collinear, 1 / 2 the two sides (as V14's Edge#orientPoint).
  orientPoint(p) {
    const c = (this.b.x - this.a.x) * (p.y - this.a.y) - (this.b.y - this.a.y) * (p.x - this.a.x);
    return Math.abs(c) < 1e-9 ? 0 : c > 0 ? 1 : 2;
  }
  clone() {
    const c = new this.constructor(this.a, this.b, this);
    c.intersections = Object.fromEntries(Object.entries(this.intersections).map(([l, xs]) => [l, [...xs]]));
    return c;
  }
  getIntersection(o) {
    const { a: p, b: p2 } = this, { a: q, b: q2 } = o;
    const rx = p2.x - p.x, ry = p2.y - p.y, sx = q2.x - q.x, sy = q2.y - q.y;
    const den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-12) return;
    const t = ((q.x - p.x) * sy - (q.y - p.y) * sx) / den, u = ((q.x - p.x) * ry - (q.y - p.y) * rx) / den;
    if (t <= 0 || t >= 1 || u <= 0 || u >= 1) return;
    return { x: p.x + rx * t, y: p.y + ry * t, t0: t, t1: u };
  }
  recordIntersections(other, level) {
    if (other === this) return;
    const i = this.getIntersection(other); if (!i) return;
    (this.intersections[level] ??= []).push({ edge: other, intersection: i });
    (other.intersections[level] ??= []).push({ edge: this, intersection: { x: i.x, y: i.y, t0: i.t1, t1: i.t0 } });
  }
  static calls = [];
  static identifyEdgeIntersections(edges, level) {
    Edge.calls.push({ n: edges.size ?? edges.length, level });
    // V14 14.367's algorithm (sorted by north-west x, stop once past).
    const sorted = [];
    for (const e of edges) { delete e.intersections[level]; sorted.push(e); }
    sorted.sort((e1, e2) => (e1.nw.x - e2.nw.x) || (e1.se.x - e2.se.x));
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        if (sorted[j].nw.x > sorted[i].se.x) break;
        sorted[i].recordIntersections(sorted[j], level);
      }
    }
  }
}

// A token whose eye is at `eye` (its own Token Height above its elevation).
export class Token { constructor(eye, elevation = 0) { this.document = { documentName: "Token", elevation, flags: { "wall-profile": { tokenHeight: eye - elevation } } }; } }
export class AmbientLight { constructor(e) { this.document = { elevation: e }; } }

globalThis.PIXI = { Point, Rectangle };
globalThis.CONST = {
  EDGE_SENSE_TYPES: { NONE: 0, LIMITED: 10, NORMAL: 20, PROXIMITY: 30, DISTANCE: 40 },
  EDGE_DIRECTION_MODES: { NORMAL: 0, REVERSED: 1, BOTH: 2 }
};
globalThis.CONFIG = { Wall: { sheetClasses: { base: {} } } };
globalThis.HTMLElement = class {};
globalThis.foundry = {
  canvas: { placeables: { Token, regions: { RegionMesh: class {} } } },
  applications: { sheets: {} },
  utils: { escapeHTML: s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;") }
};
globalThis.game = {
  modules: { get: id => mods.get(id) },
  settings: { get: (_, k) => (k in settings ? settings[k] : SETTINGS[k].default), register() {} },
  user: { isGM: true }, i18n: { localize: k => k, format: k => k },
  system: { grid: { units: "ft" } }
};
globalThis.window = { addEventListener() {} };
globalThis.HTMLVideoElement = class {};

// A drawn canvas with nothing on it: every layer the module reads, as V14 14.367 has them once a scene is viewed.
export function drawnCanvas(more = {}) {
  return {
    ready: true,
    scene: { flags: {}, dimensions: { distance: 5 } },
    dimensions: { size: 100, distance: 5 },
    walls: { placeables: [], controlled: [], active: false },
    tokens: { placeables: [] },
    lighting: { placeables: [] },
    effects: { visionSources: new Map(), illumination: { darknessLevelMeshes: { children: [] }, invalidateDarknessLevelContainer() {} } },
    visibility: { vision: { light: { global: { meshes: { children: [] } } } } },
    stage: { scale: { x: 1 } },
    app: { view: {} },
    ...more
  };
}
globalThis.canvas = drawnCanvas();

// A Wall placeable with heights (null / undefined = no limit).
export function wall(id, bottom, top) {
  return { id, document: { id, flags: { "wall-profile": { bottom, top } } } };
}

// A shared (canvas) edge for a wall.
export function wallEdge(w, ax, ay, bx, by, extra = {}) {
  return new Edge({ x: ax, y: ay }, { x: bx, y: by }, { id: w?.id ?? extra.id, object: w, sight: 20, light: 20, move: 20, sound: 20, ...extra });
}

// A sight sweep as V14 leaves it after core _identifyEdges plus the height
// inclusion test (sight-wrappers.js): clones of the edges kept for this span.
export function sweep(origin, object, sharedEdges, { type = "sight", box = new Rectangle(-2000, -2000, 4000, 4000), level = "L1" } = {}) {
  const poly = { origin: { ...origin }, config: { type, source: { object }, boundingBox: box }, edges: new Set(), level: { id: level }, scene: canvas.scene };
  const span = object ? objectSpan(object, type) : null;
  if (span) recordSpan(poly, span);
  const advanced = heightsOn(canvas.scene);
  for (const e of sharedEdges) {
    if (advanced && e.object && span) {
      const { bottom, top } = wallBounds(e.object);
      if (!(span.b >= bottom && span.t <= top)) continue;
    }
    poly.edges.add(e.clone());
  }
  return poly;
}

// How far a ray from `o` at `deg` degrees travels before an edge of `edges` stops it.
export function reach(o, deg, edges) {
  const dx = Math.cos(deg * Math.PI / 180), dy = Math.sin(deg * Math.PI / 180);
  let best = Infinity;
  for (const e of edges) {
    const sx = e.b.x - e.a.x, sy = e.b.y - e.a.y;
    const den = dx * sy - dy * sx;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((e.a.x - o.x) * sy - (e.a.y - o.y) * sx) / den;
    const u = ((e.a.x - o.x) * dy - (e.a.y - o.y) * dx) / den;
    if (t > 0 && u >= 0 && u <= 1) best = Math.min(best, t);
  }
  return best;
}

export function near(a, b, eps = 1e-6) { return Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)); }

// An edge another module makes, registered with Wall Profile as its owner registers it.
export function ownedEdge(edge, entry) {
  registerEdge(edge.id, entry);
  return edge;
}
