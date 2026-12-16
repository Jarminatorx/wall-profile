// Wall Profile — stress scene (GM script macro; creates one new scene).
// Thousands of walls of every kind Wall Profile handles, scattered
// over a 100 x 100 square map, and tokens at many elevations, to try speed
// and odd cases together. Then select a token and run macros/benchmark.js.
//   55% full-height walls, 25% low walls (2-6 ft), 10% raised partitions
//   (bottom 8-12, top 18-25), 10% tall walls with tops 15-30 ft;
//   12 tokens at 0, 5, 10, 15, 25, 50 ft (two each), all with vision.
(async () => {
  const n = Number(await foundry.applications.api.DialogV2.prompt({
    window: { title: "Wall Profile stress scene" },
    content: `<label>Walls <input name="n" type="number" value="3000" min="100" max="20000"></label>`,
    ok: { callback: (event, button) => button.form.elements.n.value }
  }));
  if (!(n > 0)) return;
  const S = 100, size = 100 * S;
  const scene = await Scene.create({
    name: `Wall Profile Stress ${n}`, width: size, height: size, padding: 0,
    grid: { size: S, distance: 5, units: "ft" }, tokenVision: true,
    fog: { exploration: true }, environment: { globalLight: { enabled: true } },
    flags: { "wall-profile": { advancedVision: true } }
  });
  const R = () => Math.random();
  const walls = [];
  for (let i = 0; i < n; i++) {
    const x = R() * size, y = R() * size, a = R() * Math.PI, L = 100 + R() * 400;
    const c = [x, y, x + Math.cos(a) * L, y + Math.sin(a) * L].map(v => Math.round(Math.min(Math.max(v, 0), size)));
    const k = R();
    const wh = k < 0.55 ? {} : k < 0.8 ? { top: 2 + Math.round(R() * 4) } : k < 0.9 ? { bottom: 8 + Math.round(R() * 4), top: 18 + Math.round(R() * 7) } : { top: 15 + Math.round(R() * 15) };
    walls.push({ c, move: 20, sight: 20, light: 20, sound: 20, flags: { "wall-profile": { bottom: wh.bottom ?? null, top: wh.top ?? null } } });
  }
  for (let i = 0; i < walls.length; i += 1000) await scene.createEmbeddedDocuments("Wall", walls.slice(i, i + 1000));
  const elevations = [0, 0, 5, 5, 10, 10, 15, 15, 25, 25, 50, 50];
  await scene.createEmbeddedDocuments("Token", elevations.map((e, i) => ({
    name: `T${i} ${e} ft`, x: Math.round(R() * (size - 2 * S) / S) * S, y: Math.round(R() * (size - 2 * S) / S) * S, elevation: e,
    texture: { src: "icons/svg/mystery-man.svg" }, sight: { enabled: true, range: 120 }, displayName: 30
  })));
  await scene.view();
  ui.notifications.info(`Wall Profile stress scene: ${n} walls, 12 tokens. Select one and run the benchmark macro.`);
})();
