// Wall Profile — benchmark (script macro; select one token with vision first).
// Read-only: nothing is saved. Times, on your scene and computer:
//   1. the token's sight sweep, with this module and without (this client only)
//   2. its shadow strips worked out fresh, at High / Medium / Low
//   3. the token visibility test for every token on the scene, with and without
//   4. one redraw of the vision (strips cached, as between moves)
// While a token moves, Foundry does 1 and 2 every frame it re-sweeps sight:
// (1 extra) + (2) is what this module adds per frame. At 60 fps a frame is 16.7 ms.
(async () => {
  const api = game.modules.get("wall-profile")?.api;
  const token = canvas.tokens.controlled[0];
  const source = token?.vision;
  if (!api || !source?.los) return ui.notifications.warn("Benchmark: select one token with vision (and have Wall Profile active).");
  const N = 30, Poly = CONFIG.Canvas.polygonBackends.sight;
  const avg = fn => { fn(); const t0 = performance.now(); for (let i = 0; i < N; i++) fn(); return (performance.now() - t0) / N; };
  const sweep = () => Poly.create(source.los.origin, { ...source.los.config });
  const rows = [];
  try {
    // 1. sight sweep
    api.debug.setBypass(true); const sweepOff = avg(sweep);
    api.debug.setBypass(false); const sweepOn = avg(sweep);
    rows.push(["Sight sweep", `${sweepOn.toFixed(2)} ms`, `${sweepOff.toFixed(2)} ms without (+${(sweepOn - sweepOff).toFixed(2)})`]);
    // 2. strips, fresh
    for (const q of ["high", "medium", "low"]) {
      let r; const ms = avg(() => { r = api.debug.measureStrips(source, q); });
      rows.push([`Strips (${q})`, `${ms.toFixed(2)} ms`, r ? `${r.strips} strips from ${r.walls} low walls, ${r.overhead} raised` : "none here"]);
    }
    // 3. token visibility
    const tokens = canvas.tokens.placeables.filter(t => t !== token);
    const vis = () => { for (const t of tokens) void t.isVisible; };
    api.debug.setBypass(true); const visOff = avg(vis);
    api.debug.setBypass(false); const visOn = avg(vis);
    rows.push([`Visibility, ${tokens.length} tokens`, `${visOn.toFixed(2)} ms`, `${visOff.toFixed(2)} ms without`]);
    // 4. redraw (cached)
    const redraw = avg(() => canvas.visibility.refreshVisibility());
    rows.push(["Vision redraw", `${redraw.toFixed(2)} ms`, "strips cached"]);
  } finally {
    api.debug.setBypass(false);
    canvas.perception.update({ refreshVision: true });   // leave the vision as it was
  }
  const walls = canvas.walls.placeables.length;
  const html = `<p>${walls} walls, ${canvas.tokens.placeables.length} tokens, quality now: ${game.settings.get("wall-profile", "quality")}</p>
    <table><tr><th></th><th>Time</th><th></th></tr>${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join("")}</table>
    <p>Per moving frame this module adds about the sweep difference plus the strips at your quality.</p>`;
  console.log("wall-profile | benchmark\n" + rows.map(r => r.join(" | ")).join("\n"));
  foundry.applications.api.DialogV2.prompt({ window: { title: "Wall Profile benchmark" }, content: html, position: { width: 560 } });
})();
