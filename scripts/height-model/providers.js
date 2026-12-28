// height-model/providers.js — the questions about a wall that another module
// answers. A module registers its answers once; sweeps and strips ask them all.

import { errorOnce } from "../host/log.js";

const QUESTIONS = ["seesUnder", "shadowsDoor", "countsForLean", "appliesWallChanges", "ownsConfigField", "readsLightEdges", "standingBounds", "groundBehind"];
const providers = new Map();

// answers: any of { seesUnder(wallId), shadowsDoor(wallId, visionSource), countsForLean(wallId),
// appliesWallChanges(), ownsConfigField(element), readsLightEdges(),
// standingBounds(wall, bounds, level), groundBehind({ o, a, b, eye, height, level }) }.
// A module that registers again replaces its earlier answers.
export function registerProvider(moduleId, answers) {
  if (typeof moduleId !== "string" || !moduleId) throw new TypeError("registerProvider: moduleId must be the module's id");
  const provider = {};
  for (const question of QUESTIONS) {
    const answer = answers?.[question];
    if (answer === undefined) continue;
    if (typeof answer !== "function") throw new TypeError(`registerProvider: ${question} must be a function`);
    provider[question] = answer;
  }
  providers.set(moduleId, provider);
}

// A provider that throws counts as answering no.
function anySays(question, ...args) {
  for (const [moduleId, provider] of providers) {
    try {
      if (provider[question]?.(...args) === true) return true;
    } catch (err) {
      errorOnce(`provider.${moduleId}.${question}`, `${moduleId}'s ${question} failed; Wall Profile takes its answer as no`, err);
    }
  }
  return false;
}

// The first answer `usable` accepts, or null. A provider that throws gives none.
function firstAnswer(question, usable, ...args) {
  for (const [moduleId, provider] of providers) {
    try {
      const answer = provider[question]?.(...args);
      if (usable(answer)) return answer;
    } catch (err) {
      errorOnce(`provider.${moduleId}.${question}`, `${moduleId}'s ${question} failed; Wall Profile goes without its answer`, err);
    }
  }
  return null;
}

const isBounds = b => typeof b?.bottom === "number" && typeof b.top === "number" && b.bottom <= b.top;

// Where a wall really is, { bottom, top }, for one that stands on something other than its level's floor. `bounds`: its
// own heights, Default Wall Height counted from 0.
export const standingBounds = (wall, bounds, level) => firstAnswer("standingBounds", isBounds, wall, bounds, level);

// How high the ground is where the line of sight from `eye` at `o`, passing the wall a-b at `height`, comes down to it.
export function groundBehind({ o, a, b, eye, height, level }) {
  if (!(height < eye)) return null;   // a line that never comes down
  return firstAnswer("groundBehind", Number.isFinite, { o, a, b, eye, height, level });
}

// Whether a module looks under this wall itself: see-under leaves it alone.
export const seesUnder = wallId => anySays("seesUnder", wallId);

// Whether a module hides this door for this vision source itself: no strips and no token hiding behind its pieces.
export const shadowsDoor = (wallId, visionSource) => anySays("shadowsDoor", wallId, visionSource);

// Whether a wall with no strip of Wall Profile's still pulls the eye's lean point.
export const countsForLean = wallId => anySays("countsForLean", wallId);

// Whether a module saves each change in a wall's window itself: Apply Wall Changes Immediately stands aside.
export const appliesWallChanges = () => anySays("appliesWallChanges");

// Whether a field of a wall's window is one a module saves itself.
export const ownsConfigField = element => anySays("ownsConfigField", element);

// Whether a module draws light from edges registered as "light": their maker places them only then.
export const lightEdgesRead = () => anySays("readsLightEdges");
