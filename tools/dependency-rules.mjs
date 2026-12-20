import { existsSync, readdirSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "acorn";
import { analyze } from "eslint-scope";

const LAYERS = ["core", "foundry-host", "compat", "height-model", "vision", "ui", "root"];
const ROOT_FILES = new Set(["wall-profile.js", "api.js"]);

// The one file each of rules 4, 5 and 6 exempts.
const SOLE_HOME = { compat: "height-model/edges.js", rawFlags: "height-flags.js", wraps: "compat/lib-wrapper.js" };

export const RULES = {
  layers: "1. A file imports only from its own layer or a lower one.",
  parts: "2. vision/ parts never import each other.",
  coreGlobals: "3. core/ references no Foundry global.",
  compat: `4. compat/ is imported only by ${SOLE_HOME.compat}.`,
  rawFlags: `5. Raw flags[MODULE_ID] access appears only in ${SOLE_HOME.rawFlags}.`,
  wraps: `6. libWrapper and direct prototype assignment appear only in ${SOLE_HOME.wraps}.`,
  cycles: "7. No import cycles."
};

// The layer the architecture review gives each file that still sits outside the layer directories. An entry leaves when its file moves.
export const PLANNED = {
  "compat/lib-wrapper.js": "foundry-host",
  "const.js": "foundry-host",
  "height-flags.js": "foundry-host",
  "settings.js": "foundry-host",
  "lean.js": "height-model",
  "quality.js": "vision",
  "see-under.js": "vision",
  "shadow-strips.js": "vision",
  "sight-wrappers.js": "vision",
  "token-reveal.js": "vision",
  "height-config.js": "ui",
  "overlay.js": "ui",
  "wall-config.js": "ui",
  "wall-label.js": "ui",
  "wall-scroll.js": "ui"
};

// Present in Node and in browsers alike, so a file that uses them still loads in a unit test.
const RUNTIME_GLOBALS = new Set([
  "Array", "ArrayBuffer", "Boolean", "Error", "Float32Array", "Float64Array", "Infinity", "Int32Array", "JSON", "Map",
  "Math", "NaN", "Number", "Object", "Promise", "RegExp", "Set", "String", "Symbol", "TypeError", "Uint8Array",
  "WeakMap", "WeakSet", "clearTimeout", "console", "isFinite", "isNaN", "parseFloat", "parseInt", "setTimeout", "undefined"
]);

const MODULE = "wall-profile";
const MODULE_NAMES = new Set(["MODULE_ID", "SCOPE"]);
const FLAG_PATH = /flags\??\.(?:-=)?(?:wall-profile|\$\{(?:MODULE_ID|SCOPE)\})/g;
const FLAG_CALLS = new Set(["getFlag", "setFlag", "unsetFlag"]);
const PROTOTYPE_WRITERS = new Set(["assign", "defineProperty", "defineProperties"]);

const homeOf = path => (path in PLANNED ? `${PLANNED[path]}/${posix.basename(path)}` : path);

function layerOf(path) {
  if (ROOT_FILES.has(path)) return "root";
  const top = homeOf(path).split("/")[0];
  if (!LAYERS.includes(top)) throw new Error(`${path} has no layer: move it under a layer directory or add it to PLANNED`);
  return top;
}

function* nodesOf(value) {
  if (Array.isArray(value)) {
    for (const item of value) yield* nodesOf(item);
  } else if (value && typeof value.type === "string") {
    yield value;
    for (const child of Object.values(value)) if (child && typeof child === "object") yield* nodesOf(child);
  }
}

const named = (node, name) => node?.type === "Identifier" && node.name === name;
const propertyIs = (node, name) => node?.type === "MemberExpression" && !node.computed && named(node.property, name);
const isModuleId = node => (node?.type === "Identifier" && MODULE_NAMES.has(node.name)) || (node?.type === "Literal" && node.value === MODULE);

function reachesPrototype(node) {
  for (let n = node; n?.type === "MemberExpression"; n = n.object) if (propertyIs(n, "prototype")) return true;
  return false;
}

function templateText(node) {
  return node.quasis.map((quasi, i) => {
    const hole = node.expressions[i];
    return quasi.value.cooked + (hole ? `\${${hole.type === "Identifier" ? hole.name : ""}}` : "");
  }).join("");
}

function flagSites(node) {
  switch (node.type) {
    case "MemberExpression":
      return node.computed && isModuleId(node.property) ? 1 : 0;
    case "Property":
      return node.computed && isModuleId(node.key) ? 1 : 0;
    case "CallExpression":
      return node.callee.type === "MemberExpression" && FLAG_CALLS.has(node.callee.property.name) && isModuleId(node.arguments[0]) ? 1 : 0;
    case "Literal":
      return typeof node.value === "string" ? [...node.value.matchAll(FLAG_PATH)].length : 0;
    case "TemplateLiteral":
      return [...templateText(node).matchAll(FLAG_PATH)].length;
    default:
      return 0;
  }
}

// An assignment through a computed owner (owner[method] = fn) names no prototype and goes uncounted.
function wrapSites(node) {
  switch (node.type) {
    case "Identifier":
      return node.name === "libWrapper" ? 1 : 0;
    case "AssignmentExpression":
      return reachesPrototype(node.left) ? 1 : 0;
    case "CallExpression":
      return node.callee.type === "MemberExpression" && named(node.callee.object, "Object")
        && PROTOTYPE_WRITERS.has(node.callee.property.name) && reachesPrototype(node.arguments[0]) ? 1 : 0;
    default:
      return 0;
  }
}

function importSource(node) {
  if (node.type === "ImportDeclaration" || node.type === "ExportAllDeclaration" || node.type === "ExportNamedDeclaration") return node.source?.value;
  if (node.type === "ImportExpression" && node.source.type === "Literal") return node.source.value;
  return undefined;
}

function scan(source) {
  const ast = parse(source, { ecmaVersion: "latest", sourceType: "module", ranges: true });
  const found = { imports: new Set(), flags: 0, wraps: 0 };
  for (const node of nodesOf(ast)) {
    const from = importSource(node);
    if (from) found.imports.add(from);
    found.flags += flagSites(node);
    found.wraps += wrapSites(node);
  }
  const free = analyze(ast, { ecmaVersion: 2022, sourceType: "module" }).globalScope.through.map(ref => ref.identifier.name);
  found.globals = [...new Set(free)].filter(name => !RUNTIME_GLOBALS.has(name)).sort();
  return found;
}

function resolve(from, specifier, known) {
  if (!specifier.startsWith(".")) return null;
  const target = posix.normalize(posix.join(posix.dirname(from), specifier));
  if (!known.has(target)) throw new Error(`${from} imports ${specifier}, which is no runtime file`);
  return target;
}

function cyclesIn(graph) {
  const index = new Map(), low = new Map(), stack = [], cycles = [];
  const visit = file => {
    index.set(file, index.size);
    low.set(file, index.get(file));
    stack.push(file);
    for (const next of graph.get(file)) {
      if (!index.has(next)) {
        visit(next);
        low.set(file, Math.min(low.get(file), low.get(next)));
      } else if (stack.includes(next)) {
        low.set(file, Math.min(low.get(file), index.get(next)));
      }
    }
    if (low.get(file) !== index.get(file)) return;
    const members = stack.splice(stack.indexOf(file));
    if (members.length > 1 || graph.get(file).has(file)) cycles.push(members.sort().join(" <-> "));
  };
  for (const file of graph.keys()) if (!index.has(file)) visit(file);
  return cycles.sort();
}

function recordImport(breaches, file, target) {
  const layer = layerOf(file), targetLayer = layerOf(target);
  const edge = `${file} -> ${target}`;
  if (LAYERS.indexOf(targetLayer) > LAYERS.indexOf(layer)) breaches.layers.push(`${edge} (${layer} -> ${targetLayer})`);
  if (layer === "vision" && targetLayer === "vision") breaches.parts.push(edge);
  if (targetLayer === "compat" && file !== SOLE_HOME.compat) breaches.compat.push(edge);
}

/** The breaches of each rule in `sources`, a map from a path under the module's root to the file's text. */
export function findBreaches(sources) {
  const known = new Set(Object.keys(sources));
  const breaches = { layers: [], parts: [], coreGlobals: [], compat: [], rawFlags: {}, wraps: {}, cycles: [] };
  const graph = new Map();

  for (const file of [...known].sort()) {
    const { imports, flags, wraps, globals } = scan(sources[file]);
    const targets = [...imports].sort().map(specifier => resolve(file, specifier, known)).filter(Boolean);
    for (const target of targets) recordImport(breaches, file, target);
    graph.set(file, new Set(targets));

    if (layerOf(file) === "core") breaches.coreGlobals.push(...globals.map(name => `${file} uses ${name}`));
    if (flags && file !== SOLE_HOME.rawFlags) breaches.rawFlags[file] = flags;
    if (wraps && file !== SOLE_HOME.wraps) breaches.wraps[file] = wraps;
  }

  breaches.cycles = cyclesIn(graph);
  return breaches;
}

/** The breaches in `found` that `recorded` lacks: a new entry, or a file with more sites than its recorded count. */
export function growth(found, recorded) {
  const grown = [];
  for (const [rule, value] of Object.entries(found)) {
    if (Array.isArray(value)) {
      const was = recorded[rule] ?? [];
      grown.push(...value.filter(breach => !was.includes(breach)).map(breach => `${RULES[rule]} ${breach}`));
      continue;
    }
    for (const [file, sites] of Object.entries(value)) {
      const was = recorded[rule]?.[file] ?? 0;
      if (sites > was) grown.push(`${RULES[rule]} ${file} has ${sites} sites, ${was} recorded`);
    }
  }
  return grown;
}

/** The module's runtime files: the .js files at its root, bar tool configuration, and those under a layer directory. */
export function readSources(dir = fileURLToPath(new URL("../", import.meta.url))) {
  const atRoot = readdirSync(dir).filter(name => name.endsWith(".js") && !name.endsWith(".config.js"));
  const inLayers = LAYERS.filter(layer => existsSync(posix.join(dir, layer))).flatMap(layer =>
    readdirSync(posix.join(dir, layer), { recursive: true }).map(name => `${layer}/${name.split("\\").join("/")}`).filter(name => name.endsWith(".js")));
  return Object.fromEntries([...atRoot, ...inLayers].map(name => [name, readFileSync(posix.join(dir, name), "utf8")]));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(findBreaches(readSources()), null, 2));
}
