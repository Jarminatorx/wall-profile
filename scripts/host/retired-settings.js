import { MODULE_ID } from "./const.js";

const KEY = `${MODULE_ID}.advancedLighting`;

/** Advanced Lighting is always on now. A world that had it off is told once: its lights no longer follow the controlled token's eye. */
export async function retireAdvancedLighting() {
  if (!game.user.isActiveGM) return;
  const stored = game.settings.storage.get("world").getSetting(KEY);
  if (!stored) return;
  const wasOff = String(stored.value) === "false";
  await stored.delete();
  if (wasOff) ui.notifications.info(game.i18n.localize("WALLPROFILE.AdvancedLightingRetired"), { permanent: true });
}
