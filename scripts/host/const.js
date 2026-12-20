export const MODULE_ID = "wall-profile";

export function moduleActive(id) {
  return game.modules.get(id)?.active === true;
}
