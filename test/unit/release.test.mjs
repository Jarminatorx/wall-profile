import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, expect, it } from "vitest";
import { forbidden } from "../../tools/release.mjs";

const dir = mkdtempSync(join(tmpdir(), "wall-profile-release-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

it("refuses tests, package manifests and node_modules other than the panel kit", () => {
  for (const entry of ["test/unit/lean.test.mjs", "tools/release.mjs", "docs/x.md", "checks/build.mjs", "checks/scenes/wall-profile-heights.json", "package.json", "node_modules/acorn/index.js"]) expect(forbidden(entry), entry).toBe(true);
  for (const entry of ["scripts/wall-profile.js", "checks/index.js", "checks/panel/scripts/panel.js", "packs/check-scenes/CURRENT", "node_modules/panel-kit/host/index.js"]) expect(forbidden(entry), entry).toBe(false);
});

it("builds a zip with the module and every kit file its code imports", () => {
  const out = join(dir, "wall-profile.zip");
  execFileSync(process.execPath, ["tools/release.mjs", out], { cwd: fileURLToPath(new URL("../..", import.meta.url)) });
  const entries = execFileSync("unzip", ["-Z1", out], { encoding: "utf8" }).split("\n").filter(Boolean);
  const { esmodules, languages } = JSON.parse(readFileSync(new URL("../../module.json", import.meta.url), "utf8"));
  for (const path of ["module.json", "LICENSE", ...esmodules, ...languages.map(({ path }) => path)]) expect(entries).toContain(path);
  expect(entries).toContain("packs/check-scenes/CURRENT");
  for (const path of ["host/index.js", "session/index.js", "lib/settings.js", "lib/cut.js", "foundry/operators.js", "foundry/render.js"]) expect(entries).toContain(`node_modules/panel-kit/${path}`);
  expect(entries.filter(forbidden)).toEqual([]);
});
