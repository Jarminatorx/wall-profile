// Throwaway GM script macro for test worlds (not shipped): copies Wall
// Height's heights in every scene to Wall Profile's flags. Run once, after
// enabling Wall Profile.
(async () => {
  const num = v => (Number.isFinite(v) ? v : null);
  let scenes = 0, docs = 0;
  for (const scene of game.scenes) {
    const sv = scene.flags["wall-height"]?.advancedVision;
    if (typeof sv === "boolean") await scene.update({ "flags.wall-profile.advancedVision": sv });
    const walls = scene.walls.filter(w => w.flags["wall-height"]).map(w => ({
      _id: w.id,
      "flags.wall-profile.bottom": num(w.flags["wall-height"].bottom),
      "flags.wall-profile.top": num(w.flags["wall-height"].top)
    }));
    const tokens = scene.tokens.filter(t => Number.isFinite(t.flags["wall-height"]?.tokenHeight)).map(t => ({
      _id: t.id, "flags.wall-profile.tokenHeight": t.flags["wall-height"].tokenHeight
    }));
    const sourceUpdate = d => ({
      _id: d.id,
      "flags.wall-profile.advancedLighting": d.flags["wall-height"]?.advancedLighting === true,
      "flags.wall-profile.rangeTop": num(d.flags.levels?.rangeTop)
    });
    const lights = scene.lights.filter(l => l.flags["wall-height"] || l.flags.levels?.rangeTop != null).map(sourceUpdate);
    const sounds = scene.sounds.filter(s => s.flags["wall-height"] || s.flags.levels?.rangeTop != null).map(sourceUpdate);
    for (const [type, updates] of [["Wall", walls], ["Token", tokens], ["AmbientLight", lights], ["AmbientSound", sounds]]) {
      if (updates.length) await scene.updateEmbeddedDocuments(type, updates);
      docs += updates.length;
    }
    scenes++;
  }
  ui.notifications.info(`Wall Profile: copied Wall Height's heights for ${docs} documents in ${scenes} scenes.`);
})();
