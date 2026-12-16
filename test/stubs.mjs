// Foundry stubbed just enough for Enhanced Wall Height's modules (plain Node).
// Import this first, then the module files.

export const mods = new Map([["wall-height", { active: true }], ["enhanced-wall-height", {}]]);
export const settings = { enabled: true, debug: false };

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

export class Token { constructor(eye, elevation = 0) { this.losHeight = eye; this.document = { elevation }; this.b = eye; this.t = eye; } }
export class AmbientLight { constructor(e) { this.document = { elevation: e }; } }

globalThis.PIXI = { Point, Rectangle };
globalThis.CONST = { EDGE_SENSE_TYPES: { NONE: 0, LIMITED: 10, NORMAL: 20 } };
globalThis.foundry = { canvas: { placeables: { Token } } };
globalThis.game = {
  modules: { get: id => mods.get(id) },
  settings: { get: (_, k) => settings[k], register() {} },
  user: { isGM: true }, i18n: { localize: k => k, format: k => k }
};
globalThis.canvas = { ready: true, scene: { flags: {} } };
globalThis.WallHeight = { getWallBounds: w => { const f = (w.document ?? w).flags?.["wall-height"] ?? {}; return { top: f.top ?? Infinity, bottom: f.bottom ?? -Infinity }; } };

// A Wall placeable with Wall Height bounds (null / undefined = no limit).
export function wall(id, bottom, top) {
  return { id, document: { id, flags: { "wall-height": { bottom, top } } } };
}

// A shared (canvas) edge for a wall.
export function wallEdge(w, ax, ay, bx, by, extra = {}) {
  return new Edge({ x: ax, y: ay }, { x: bx, y: by }, { id: w?.id ?? extra.id, object: w, sight: 20, light: 20, move: 20, sound: 20, ...extra });
}

// A sight sweep as V14 leaves it after core _identifyEdges plus Wall Height's
// inclusion test: clones of the edges Wall Height keeps for this eye.
export function sweep(origin, object, sharedEdges, { type = "sight", box = new Rectangle(-2000, -2000, 4000, 4000), level = "L1" } = {}) {
  const poly = { origin: { ...origin }, config: { type, source: { object }, boundingBox: box }, edges: new Set(), level: { id: level }, scene: canvas.scene };
  const span = object ? { b: object.b ?? object.document?.elevation, t: object.t ?? object.document?.elevation } : null;
  const advanced = mods.get("wall-height")?.active && (canvas.scene.flags["wall-height"]?.advancedVision ?? true);
  for (const e of sharedEdges) {
    if (advanced && e.object && span) {
      const { bottom, top } = WallHeight.getWallBounds(e.object);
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

let fails = 0, checks = 0;
export function ok(cond, msg) { checks++; if (!cond) { fails++; console.log(`FAIL ${msg}`); } }
export function near(a, b, eps = 1e-6) { return Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)); }
export function done() {
  console.log(fails ? `${fails} of ${checks} failed` : `all passed (${checks} checks)`);
  process.exitCode = fails ? 1 : 0;
}
