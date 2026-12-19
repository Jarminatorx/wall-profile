import { test, expect } from 'foundry-test';

const SCENE = '__e2e_wall_profile_smoke';

test.afterEach(async ({ gmPage }) => {
  await gmPage.evaluate(async (name) => {
    const ids = game.scenes.filter((s) => s.name === name).map((s) => s.id);
    await Scene.deleteDocuments(ids);
  }, SCENE);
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
