// compat/wall-height.js against Wall Height's own rules (tag 7.0.8 source).
import { mods, Token, ok, done } from "./stubs.mjs";
const wh = await import("../compat/wall-height.js");
mods.get("wall-height").active = false;
ok(wh.heightsApply() === false, "Wall Height not active: no heights");
mods.get("wall-height").active = true;
ok(wh.heightsApply() === true, "active, Advanced Vision unset: on (its default)");
canvas.scene.flags["wall-profile"] = { advancedVision: false };
ok(wh.heightsApply() === false, "Advanced Vision off for the scene: no heights");
canvas.scene.flags["wall-profile"] = { advancedVision: true };
const sweep = object => ({ config: { source: { object } } });
ok(JSON.stringify(wh.sourceSpan(sweep({ b: 5.3, t: 5.3 }))) === JSON.stringify({ b: 5.3, t: 5.3 }), "a token's span: Wall Height's b / t");
ok(wh.sourceSpan(sweep({ document: { elevation: 10 } })).b === 10, "nothing set: its elevation");
ok(wh.sourceSpan({ origin: {} }) === null, "no object: no span");
ok(wh.blocksSpan({ b: 5.3, t: 5.3 }, 0.5, 57) && !wh.blocksSpan({ b: 5.3, t: 5.3 }, 0, 0.5), "blocks when the eye is within the band");
const t = new Token(16, 10);
ok(wh.eyeOf(t) === 16 && wh.topOf(t) === 16 && wh.eyeOf({}) === null, "eye and top: losHeight");
ok(JSON.stringify(wh.getBounds({ flags: { "wall-profile": { bottom: 2, top: null } } })) === JSON.stringify({ bottom: 2, top: Infinity }), "null top: no limit");
done();
