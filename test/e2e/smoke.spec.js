import { test, expect } from 'foundry-test';

const SCENE = '__e2e_wall_profile_smoke';

test.afterEach(async ({ gmPage }) => {
  await gmPage.evaluate(async (name) => {
    const ids = game.scenes.filter((s) => s.name === name).map((s) => s.id);
    await Scene.deleteDocuments(ids);
  }, SCENE);
});

test('doors follow a token raised to a new elevation, also when a second move interrupts the first', async ({ gmPage }) => {
  const shown = await gmPage.evaluate(async (name) => {
    const scene = await Scene.create({
      name, width: 1400, height: 1000, padding: 0, tokenVision: false,
      tokens: [{ name: 'viewer', x: 500, y: 600, sight: { enabled: true, range: 100 } }],
      walls: [{ c: [500, 500, 700, 500], door: 1, flags: { 'wall-profile': { bottom: 0, top: 10 } } }],
    });
    await scene.view();
    while (!canvas.ready || canvas.scene !== scene) await new Promise((r) => setTimeout(r, 20));
    const token = canvas.tokens.placeables[0], door = canvas.walls.placeables[0];
    const arrived = async () => { await token.movementAnimationPromise; await new Promise((r) => setTimeout(r, 100)); };
    const visible = () => door.doorControl.isVisible;
    canvas.tokens.activate();
    token.control();
    const out = { level: visible() };
    await token.document.update({ elevation: 20 });
    out.sliding = token.document.elevation < 20;
    await arrived();
    out.raised = visible();
    await token.document.update({ elevation: 40 });
    await token.document.update({ elevation: 0 });
    await arrived();
    out.lowered = visible();
    await token.document.update({ elevation: 20 }, { animate: false });
    await arrived();
    out.jumped = visible();
    return out;
  }, SCENE);

  expect(shown).toEqual({ level: true, sliding: true, raised: false, lowered: true, jumped: false });
});

test('a wall keeps its height and its window shows it', async ({ gmPage, moduleId }) => {
  const { sheetId, bounds } = await gmPage.evaluate(async ({ name, id }) => {
    const scene = await Scene.create({ name, width: 1400, height: 1000, padding: 0 });
    await scene.view();
    const [wall] = await scene.createEmbeddedDocuments('Wall', [{ c: [500, 500, 700, 500], flags: { [id]: { top: 10, bottom: 2 } } }]);
    await wall.sheet.render({ force: true });
    const { top, bottom } = game.modules.get(id).api.getWallBounds(wall);
    return { sheetId: wall.sheet.id, bounds: { top, bottom } };
  }, { name: SCENE, id: moduleId });

  expect(bounds).toEqual({ top: 10, bottom: 2 });
  const sheet = gmPage.locator(`[id="${sheetId}"]`);
  await expect(sheet.locator(`input[name="flags.${moduleId}.top"]`)).toHaveValue('10');
  await expect(sheet.locator(`input[name="flags.${moduleId}.bottom"]`)).toHaveValue('2');
});

test("a wall's height label follows it when it moves", async ({ gmPage, moduleId }) => {
  const label = await gmPage.evaluate(async ({ name, id }) => {
    const scene = await Scene.create({ name, width: 1400, height: 1000, padding: 0 });
    await scene.view();
    while (!canvas.ready || canvas.scene !== scene) await new Promise((r) => setTimeout(r, 20));
    await scene.createEmbeddedDocuments('Wall', [{ c: [500, 500, 700, 500], flags: { [id]: { top: 10, bottom: 0 } } }]);
    canvas.walls.activate();
    const at = async () => {
      await new Promise((r) => setTimeout(r, 300));
      const { text, x, y } = canvas.walls.placeables[0].line.children.find((c) => c.name === 'wall-profile-label');
      return { text, x, y };
    };
    const before = await at();
    await scene.walls.contents[0].update({ c: [300, 700, 300, 900] });
    return { before, after: await at() };
  }, { name: SCENE, id: moduleId });

  expect(label).toEqual({ before: { text: '10 / 0', x: 600, y: 500 }, after: { text: '10 / 0', x: 300, y: 800 } });
});
