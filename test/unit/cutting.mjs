import { createRequire } from "node:module";
import { stripQuads } from "../../core/strips.js";
import { cutPolygon } from "../../core/cut.js";

const ClipperLib = createRequire(import.meta.url)("clipper-lib");

// core/'s strip functions, with Clipper supplied as shadow-strips.js supplies it.
export const K = {
  stripQuads,
  cutPolygon: (points, quads, origin = null, C = ClipperLib) => cutPolygon(points, quads, origin, C)
};
