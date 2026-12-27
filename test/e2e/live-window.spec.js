import { expect, test } from 'foundry-test';

const SCENE = '__e2e_wall_profile_live', ID = 'wall-profile';
const NEIGHBOURS = ['penumbra', 'slow-doors', 'wall-murals'];
const top = `[name="flags.${ID}.top"]`, bottom = `[name="flags.${ID}.bottom"]`, rangeTop = `[name="flags.${ID}.rangeTop"]`;

const ready = (page) => page.waitForFunction(() => globalThis.game?.ready && !canvas.loading && (canvas.ready || !game.scenes.viewed));

const switchModules = async (page, { ids, active }) => {
  await ready(page);
  const changed = await page.evaluate(async ({ ids, active }) => {
    const present = ids.filter((id) => game.modules.get(id) && game.modules.get(id).active !== active);
    if (present.length) await game.settings.set('core', 'moduleConfiguration', { ...game.settings.get('core', 'moduleConfiguration'), ...Object.fromEntries(present.map((id) => [id, active])) });
    return present;
  }, { ids, active });
  if (changed.length) await page.reload();
  return changed;
};

let switchedOff = [];
test.beforeAll(async ({ gmPage }) => { switchedOff = await switchModules(gmPage, { ids: NEIGHBOURS, active: false }); });
test.afterAll(async ({ gmPage }) => {
  await switchModules(gmPage, { ids: switchedOff, active: true });
  await ready(gmPage);
});

test.beforeEach(async ({ gmPage }) => {
  await ready(gmPage);
  await gmPage.evaluate(async (name) => {
    const scene = await Scene.create({
      name, width: 2000, height: 1500, padding: 0, grid: { size: 100 },
      walls: [{ c: [800, 400, 1200, 400], flags: { 'wall-profile': { top: 10, bottom: 0 } } }],
      lights: [{ x: 1000, y: 600, elevation: 5, config: { dim: 60, bright: 30 } }],
    });
    await scene.activate();
    await scene.view();
  }, SCENE);
  await gmPage.waitForFunction((name) => canvas.ready && canvas.scene?.name === name, SCENE);
  await gmPage.evaluate(() => {
    canvas.walls.activate();
    globalThis.writes = [];
    globalThis.watching = ['updateWall', 'updateAmbientLight'].map((hook) => [hook, Hooks.on(hook, (_, changes) => writes.push(foundry.utils.flattenObject(changes)))]);
  });
});

test.afterEach(async ({ gmPage }) => {
  await gmPage.evaluate(async (name) => {
    for (const [hook, id] of globalThis.watching ?? []) Hooks.off(hook, id);
    for (const app of foundry.applications.instances.values()) if (/Wall|AmbientLight/.test(app.document?.documentName)) await app.close();
    await Scene.deleteDocuments(game.scenes.filter((scene) => scene.name === name).map((scene) => scene.id));
  }, SCENE);
  await ready(gmPage);
});

async function open(page, collection) {
  const id = await page.evaluate(async (from) => {
    const { sheet } = canvas.scene[from].contents[0];
    await sheet.render({ force: true });
    return sheet.id;
  }, collection);
  return page.locator(`[id="${id}"]`);
}

/** The saved heights, what the wall's label says, and whether the light reaches a point past the wall. */
const state = (page) => page.evaluate(async () => {
  const [stored] = await foundry.documents.BaseWall.implementation.database.get(getDocumentClass('Wall'), { query: {}, parent: canvas.scene });
  await new Promise((resolve) => canvas.app.ticker.addOnce(() => setTimeout(resolve, 50)));
  const wall = canvas.walls.placeables[0], light = canvas.lighting.placeables[0];
  return {
    saved: [stored.flags['wall-profile'].top, stored.flags['wall-profile'].bottom],
    label: wall.line.children.find((child) => child.name === 'wall-profile-label')?.text,
    lit: light.lightSource.shape.contains(1000, 200),
  };
});
const writes = (page) => page.evaluate(() => globalThis.writes);

test('a height typed changes the label and the light at once, saves once at rest, and close restores', async ({ gmPage }) => {
  const sheet = await open(gmPage, 'walls');
  expect(await state(gmPage)).toEqual({ saved: [10, 0], label: '10 / 0', lit: false });
  await sheet.locator(top).fill('3');
  await expect.poll(() => state(gmPage)).toEqual({ saved: [10, 0], label: '3 / 0', lit: true });
  expect(await writes(gmPage)).toEqual([]);
  await sheet.locator(top).press('Tab');
  await expect.poll(() => state(gmPage)).toEqual({ saved: [3, 0], label: '3 / 0', lit: true });
  expect(await writes(gmPage)).toHaveLength(1);
  await sheet.locator('[data-action="close"]').first().click();
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => state(gmPage)).toEqual({ saved: [10, 0], label: '10 / 0', lit: false });
});

test('Escape restores a height that was still being typed', async ({ gmPage }) => {
  const sheet = await open(gmPage, 'walls');
  await sheet.locator(top).fill('3');
  await expect.poll(async () => (await state(gmPage)).lit).toBe(true);
  await gmPage.evaluate(() => canvas.scene.walls.contents[0].sheet.close());
  await expect.poll(() => state(gmPage)).toEqual({ saved: [10, 0], label: '10 / 0', lit: false });
});

test('Update keeps, an emptied height is no limit, and an untouched window saves nothing', async ({ gmPage }) => {
  let sheet = await open(gmPage, 'walls');
  await sheet.locator('button[type="submit"]').click();
  await expect(sheet).toHaveCount(0);
  expect(await writes(gmPage)).toEqual([]);
  sheet = await open(gmPage, 'walls');
  await sheet.locator(top).fill('');
  await sheet.locator(bottom).fill('2');
  await sheet.locator('button[type="submit"]').click();
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => state(gmPage)).toMatchObject({ saved: [null, 2], label: 'Inf / 2' });
});

test("another GM's height reaches the open window and stays on close", async ({ gmPage, joinAs }) => {
  const other = await joinAs('Assistant');
  await other.waitForFunction((name) => game.scenes.getName(name), SCENE);
  const sheet = await open(gmPage, 'walls');
  await sheet.locator(bottom).fill('1');
  await sheet.locator(bottom).press('Tab');
  await other.evaluate((name) => game.scenes.getName(name).walls.contents[0].update({ 'flags.wall-profile.top': 25 }).then(() => true), SCENE);
  await expect(sheet.locator(top)).toHaveValue('25');
  await gmPage.evaluate(() => canvas.scene.walls.contents[0].sheet.close());
  await expect.poll(() => state(gmPage)).toMatchObject({ saved: [25, 0] });
});

test("Range Top sits under Elevation in Foundry's own light window, and Update saves it", async ({ gmPage }) => {
  const sheet = await open(gmPage, 'lights');
  await expect(sheet.locator(`.form-group:has([name="elevation"]) ~ * ${rangeTop}, .form-group:has([name="elevation"]) ~ ${rangeTop}`)).toHaveCount(1);
  await expect(sheet.locator(`[name="flags.${ID}.advancedLighting"]`)).toHaveCount(0);
  await sheet.locator(rangeTop).fill('12');
  expect(await writes(gmPage)).toEqual([]);
  await sheet.locator('button[type="submit"]').click();
  await expect.poll(() => gmPage.evaluate(() => canvas.scene.lights.contents[0].flags['wall-profile']?.rangeTop)).toBe(12);
});
