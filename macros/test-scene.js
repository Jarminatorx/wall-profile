// Wall Profile — test scene (GM script macro; creates one new scene).
// Grid 100 px = 5 ft, no padding, global light on, token vision and fog on,
// Wall Height's Advanced Vision on. Wall Height default token height 6 ft.
//
//   Raised partition  y 1800, x 200..1600: bottom 10 ft, top 20 ft
//   Low stone walls   y 1000, x 200..1600: top 3 ft (for shadow strips, 0.2)
//   House             x 2200..3200, y 800..1800: 20 ft walls, a door on its west side
//   Tokens            south of the partition (y 2500), at 0, 10 and 50 ft
//
// What (1) should show, for each token looking north at the partition 700 px away:
//   0 ft  (eye 6):  under the partition's bottom: Wall Height lets it see past
//   10 ft (eye 16): inside its band: the floor beyond out to 700 x 16/6 = 1867 px (y 633)
//   50 ft (eye 56): over its top: sees past it (Wall Height)
(async () => {
  const S = 100;
  const scene = await Scene.create({
    name: "Wall Profile Test",
    width: 40 * S, height: 30 * S, padding: 0,
    grid: { size: S, distance: 5, units: "ft" },
    tokenVision: true,
    fog: { exploration: true },
    environment: { globalLight: { enabled: true } },
    flags: { "wall-profile": { advancedVision: true } }
  });
  const wh = (bottom, top) => ({ "wall-profile": { bottom, top } });
  const W = (c, flags, extra = {}) => ({ c, move: 20, sight: 20, light: 20, sound: 20, flags, ...extra });
  const walls = [];
  // Raised partition, in 4 pieces (so later tests can see crossings too)
  for (let x = 200; x < 1600; x += 350) walls.push(W([x, 1800, x + 350, 1800], wh(10, 20)));
  // Low stone walls, 3 ft
  for (let x = 200; x < 1600; x += 350) walls.push(W([x, 1000, x + 350, 1000], wh(null, 3)));
  // A side wall running north from the partition's east end (the pushed partition must stop at it)
  walls.push(W([1600, 400, 1600, 2800], wh(null, 20)));
  // House of 20 ft walls with a door on the west side
  const h = wh(null, 20);
  walls.push(W([2200, 800, 3200, 800], h), W([3200, 800, 3200, 1800], h), W([3200, 1800, 2200, 1800], h),
    W([2200, 1800, 2200, 1400], h), W([2200, 1200, 2200, 800], h),
    W([2200, 1400, 2200, 1200], h, { door: 1, ds: 0 }));
  await scene.createEmbeddedDocuments("Wall", walls);
  const T = (name, x, elevation) => ({
    name, x, y: 2500, elevation, width: 1, height: 1,
    texture: { src: "icons/svg/mystery-man.svg" },
    sight: { enabled: true, range: 200 },
    displayName: 30
  });
  await scene.createEmbeddedDocuments("Token", [T("Ground 0 ft", 500, 0), T("Ledge 10 ft", 900, 10), T("Flier 50 ft", 1300, 50)]);
  await scene.view();
  ui.notifications.info("Wall Profile Test scene ready. Control one token at a time (as a player, or with the GM's token vision).");
})();
