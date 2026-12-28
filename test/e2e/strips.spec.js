import { test, expect } from 'foundry-test';
import { holedArt, revealedArt } from '../support/art.mjs';

const SCENE = '__e2e_wall_profile_strips';

test.afterEach(async ({ gmPage }) => {
  await gmPage.evaluate(async (name) => {
    await Scene.deleteDocuments(game.scenes.filter((s) => s.name === name).map((s) => s.id));
  }, SCENE);
});

test('a token leaning over a low wall sees none of the floor in its shadow, out to the ends', async ({ gmPage }) => {
  const seen = await gmPage.evaluate(async (name) => {
    const scene = await Scene.create({
      name, width: 3000, height: 2000, padding: 0, tokenVision: true, grid: { size: 100, distance: 5 },
      tokens: [{ name: 'viewer', x: 1450, y: 950, sight: { enabled: true, range: 200 } }],
      walls: [{ c: [1400, 1060, 1600, 1060], flags: { 'wall-profile': { bottom: 0, top: 4 } } }],
    });
    await scene.view();
    while (!canvas.ready || canvas.scene !== scene) await new Promise((r) => setTimeout(r, 20));
    canvas.tokens.activate();
    canvas.tokens.placeables[0].control();
    await new Promise((r) => setTimeout(r, 300));
    const { sight } = canvas.visibility.vision;
    const drawn = (dx, dy) => sight.containsPoint(sight.toGlobal(new PIXI.Point(1500 + dx, 1000 + dy)));
    return { before: drawn(0, 40), middle: drawn(0, 190), left: drawn(-600, 190), right: drawn(600, 190), beyond: drawn(0, 400) };
  }, SCENE);

  expect(seen).toEqual({ before: true, middle: false, left: false, right: false, beyond: true });
});

test('the art of a token seen over a low wall is revealed with its small holes filled', async ({ gmPage }) => {
  await gmPage.route('**/modules/wall-profile/e2e-art.png', async (route) => route.fulfill({ contentType: 'image/png', body: await holedArt(gmPage) }));
  await gmPage.evaluate(async (name) => {
    const scene = await Scene.create({
      name, width: 3000, height: 2000, padding: 0, tokenVision: true, grid: { size: 100, distance: 5 },
      tokens: [
        { name: 'viewer', x: 1450, y: 950, sight: { enabled: true, range: 200 } },
        { name: 'seen', x: 1450, y: 1150, texture: { src: 'modules/wall-profile/e2e-art.png' } },
      ],
      walls: [{ c: [1400, 1060, 1600, 1060], flags: { 'wall-profile': { bottom: 0, top: 4 } } }],
    });
    await scene.view();
    while (!canvas.ready || canvas.scene !== scene) await new Promise((r) => setTimeout(r, 20));
    canvas.tokens.activate();
    canvas.tokens.placeables.find((t) => t.name === 'viewer').control();
  }, SCENE);

  await expect.poll(() => revealedArt(gmPage)).toEqual([{ side: 256, hole: 255, outside: 0, width: 100 }]);
});
