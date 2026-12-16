// Runs every Wall Profile test (test/*.test.mjs, plain Node, Foundry
// stubbed in test/stubs.mjs). From the module folder: node test/run-all.mjs
// The benchmark (test/bench.mjs) isn't a test; run it on its own.
import { readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const files = readdirSync(here).filter(f => f.endsWith(".test.mjs")).sort();
let failed = 0;
for (const f of files) {
  try {
    const out = execFileSync(process.execPath, [`${here}${f}`], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const last = out.trim().split("\n").pop() ?? "";
    const ok = /all passed/.test(last);
    if (!ok) failed++;
    console.log(`${ok ? "ok  " : "FAIL"} ${f}: ${ok ? last : out.trim().split("\n").slice(-6).join(" | ")}`);
  } catch (err) {
    failed++;
    console.log(`FAIL ${f}: ${(err.stdout || err.stderr || String(err)).trim().split("\n").slice(-6).join(" | ")}`);
  }
}
console.log(failed ? `\n${failed} of ${files.length} failed` : `\nall ${files.length} passed`);
process.exitCode = failed ? 1 : 0;
