// Wall Profile – Heights guided test: what a token sees under a raised wall and over a low one, and the numbers on the
// walls layer. Build it with `npx foundry-test guide test/scenes/heights-check-macro.js`.
(async () => {
  const test = "Wall Profile – Heights";
  if (!game.user.isGM) return ui.notifications.warn(`${test}: GM only.`);
  const guided = game.modules.get("guided-test");
  if (!guided?.active) return ui.notifications.error(`${test}: needs the Guided Test module, which foundry-test installs in test worlds. Build it with npx foundry-test guide.`);
  const api = game.modules.get("wall-profile")?.api;
  if (!api) return ui.notifications.error(`${test}: Wall Profile is off in this world.`);

  const g = 100, sq = n => n * g;
  const S = CONST.EDGE_SENSE_TYPES ?? CONST.WALL_SENSE_TYPES, M = CONST.WALL_MOVEMENT_TYPES ?? S;
  const mark = id => ({ flags: { "guided-test": { id } } });
  const heights = (bottom, top) => foundry.utils.expandObject(api.wallBoundsUpdate(bottom, top));
  const wall = (id, x0, y0, x1, y1, bottom, top) => foundry.utils.mergeObject(
    { c: [sq(x0), sq(y0), sq(x1), sq(y1)], move: M.NORMAL, sight: S.NORMAL, light: S.NORMAL, sound: S.NORMAL, ...heights(bottom, top) }, mark(id));
  const TINT = "#ff6a3d";
  const token = (id, name, x, y, height = null) => foundry.utils.mergeObject({
    name, x: sq(x), y: sq(y), width: 1, height: 1, displayName: CONST.TOKEN_DISPLAY_MODES.ALWAYS,
    texture: { src: "icons/svg/mystery-man.svg", tint: TINT }, sight: { enabled: false }, ...foundry.utils.expandObject(api.tokenHeightUpdate(height))
  }, mark(id));
  const viewer = (x, y) => ({ ...token("viewer", "Player POV", x, y), texture: { src: "icons/svg/eye.svg", tint: TINT }, sight: { enabled: true, range: 0 } });
  // Walls don't show on the token layer, so a line is drawn along each.
  const line = y => ({ x: 0, y: sq(y) - 4, shape: { type: "r", width: sq(14), height: 8 }, strokeWidth: 0, fillType: CONST.DRAWING_FILL_TYPES.SOLID, fillColor: "#ffb84d", fillAlpha: 1, interface: true });

  const data = () => ({
    width: sq(14), height: sq(12), padding: 0, grid: { size: g, distance: 5, units: "ft" },
    tokenVision: true, fog: { mode: CONST.FOG_EXPLORATION_MODES.DISABLED }, environment: { darknessLevel: 0, globalLight: { enabled: true } }
  });
  const make = (walls, tokens, lines) => async scene => {
    if (lines.length) await scene.createEmbeddedDocuments("Drawing", lines);
    await scene.createEmbeddedDocuments("Wall", walls);
    await scene.createEmbeddedDocuments("Token", tokens);
  };

  const setting = (key, value) => ({ do: "setting", key: `wall-profile.${key}`, value });
  const SETTINGS = [setting("enabled", true), setting("lean", true), setting("leanInset", 0.5), setting("leanRange", 20), setting("eyeFromDepth", true),
    setting("defaultWallHeight", 0), setting("autoTokenHeight", true), setting("tokenHeightMultiplier", 0.89)];
  const update = (type, id, changes) => ({ do: "update", type, id, changes });
  const bounds = (id, bottom, top) => update("Wall", id, heights(bottom, top));
  const raise = elevation => update("Token", "viewer", { elevation });
  const tall = (id, height) => update("Token", id, api.tokenHeightUpdate(height));
  const see = (x, y) => ({ do: "viewer", id: "viewer", x: sq(x), y: sq(y) });
  const flip = (label, actions, backLabel, backActions) => [{ label, actions, back: { label: backLabel, actions: backActions } }];
  const compare = label => `Look, then press ${label} to compare.`;
  // Everything a check names stands clear of the panel.
  const pan = { do: "pan", x: sq(3.75), y: sq(6), scale: 0.85 };
  const VIEW = "You see through the Player POV token, south of the wall. An orange line marks the wall.";

  const under = {
    key: "raised", title: "A raised wall", data: data(),
    make: make([wall("wall", 0, 6, 14, 6, 2, 20)], [token("a", "A", 9, 4), token("b", "B", 7, 1), viewer(9, 9)], [line(6)]),
    baseline: [...SETTINGS, bounds("wall", 2, 20), raise(0), see(9, 9)],
    steps: [
      {
        title: "A token sees the floor under a raised wall", conditions: `The wall starts 2 ft above the floor and is 20 ft tall. ${VIEW}`, you: compare("Lower the wall to the floor"),
        expect: "The floor beyond the wall shows for almost three squares, with token A on it. Past that it is black.", pass: "A shows and B does not. With the wall on the floor, everything beyond it is black.", fail: "Nothing shows beyond the raised wall, or B shows too.",
        setup: [pan], press: flip("Lower the wall to the floor", [bounds("wall", 0, 20)], "Raise the wall again", [bounds("wall", 2, 20)])
      },
      {
        title: "A higher token sees over a wall", conditions: "The wall is 8 ft tall and stands on the floor. The Player POV token stands close to it, 10 ft up.", you: compare("Bring the token down"),
        expect: "A strip of about a square and a half just beyond the wall is dark, and the floor past it shows, with tokens A and B.", pass: "A and B show. With the token down on the floor, everything beyond the wall is black.", fail: "Everything beyond the wall is black while the token is up, or no strip is dark.",
        setup: [bounds("wall", 0, 8), see(9, 7), raise(10), pan], press: flip("Bring the token down", [raise(0)], "Raise the token again", [raise(10)])
      }
    ]
  };

  const over = {
    key: "low", title: "A low wall", data: data(),
    make: make([wall("wall", 0, 6, 14, 6, 0, 3)], [token("a", "A", 5, 4), token("b", "B", 7, 4, 1), token("c", "C", 9, 0.5, 1), viewer(9, 7.5)], [line(6)]),
    baseline: [...SETTINGS, bounds("wall", 0, 3), raise(0), tall("b", 1), see(9, 7.5)],
    steps: [
      {
        title: "A low wall hides the floor just behind it", conditions: `The wall is 3 ft tall. ${VIEW}`, you: compare("Make the wall tall"),
        expect: "A strip almost four squares deep beyond the wall is dark, and the floor past it shows, with token C on it.", pass: "The strip is dark and the floor past it shows. With a tall wall, everything beyond it is black.", fail: "There is no dark strip, or nothing shows past it.",
        setup: [pan], press: flip("Make the wall tall", [bounds("wall", 0, null)], "Make the wall low again", [bounds("wall", 0, 3)])
      },
      {
        title: "A standing token shows over the wall, a crouched one doesn't", conditions: "The wall is 3 ft tall. Tokens A and B stand in the dark strip beyond it: A at its usual height, and B crouched to 1 ft.", you: compare("Stand B up"),
        expect: "Token A shows above the dark strip, with its name, and token B is hidden.", pass: "A shows and B does not. B shows once it stands up.", fail: "B shows while it is crouched, or A is hidden.",
        setup: [pan], press: flip("Stand B up", [tall("b", null)], "Crouch B again", [tall("b", 1)])
      },
      {
        title: "The dark strip shrinks as you walk up to the wall", conditions: "The wall is 3 ft tall, and the Player POV token stands two squares from it. Token B is crouched beyond it.", you: "Press Walk up to the wall and watch the dark strip.",
        expect: "Next to the wall, almost no floor is dark beyond it, and token B shows.", pass: "The strip all but closes and B appears.", fail: "The strip stays as deep as before, or B stays hidden.",
        setup: [pan], press: flip("Walk up to the wall", [see(9, 6)], "Step back", [see(9, 7.5)])
      }
    ]
  };

  const LAYER = [{ label: "Show the walls layer", js: 'canvas.walls.activate();\nreturn "The walls layer is active.";' }];
  const numbers = {
    key: "numbers", title: "Heights on the walls layer", data: data(),
    make: make([wall("wall", 4, 5, 11, 5, 3, 8), wall("plain", 4, 8, 11, 8, null, null)], [viewer(9, 10)], []),
    baseline: [...SETTINGS, setting("wallLabels", true), setting("scrollHeights", true), bounds("wall", 3, 8), bounds("plain", null, null), { do: "gm" }],
    steps: [
      {
        title: "A wall's heights are written on it", conditions: "The upper wall runs from 3 to 8 ft, and the lower wall has no heights of its own.", you: "Press Show the walls layer.",
        expect: "“8 / 3” is written along the middle of the upper wall, top first.", pass: "The upper wall says 8 / 3 and the lower one says nothing.", fail: "There are no numbers, or they are others.",
        setup: [pan], run: LAYER
      },
      {
        title: "The mouse wheel changes a wall's heights", conditions: "The upper wall runs from 3 to 8 ft.", you: "Press Show the walls layer and point at the upper wall. Hold Shift and turn the wheel up one notch, then hold Alt (Option on a Mac) and turn it down one notch.",
        expect: "The numbers go from 8 / 3 to 9 / 3, then to 9 / 2, and stay so.", pass: "Shift changes the first number and Alt the second, at once.", fail: "The view zooms instead, the wrong number changes, or a number jumps back.",
        setup: [pan], run: LAYER
      }
    ]
  };

  return guided.api.build({
    test, scenes: [under, over, numbers],
    report: { modules: ["wall-profile", "lib-wrapper", "penumbra", "slow-doors"], settings: SETTINGS.map(({ key }) => key) }
  });
})();
