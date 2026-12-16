// compat/tokenvisibility.js — Alternative Token Visibility (caewok, V14).
// When it is active it decides which tokens a token sees (3D, token to
// token); Wall Profile then leaves token visibility to it entirely.

const ATV_ID = "tokenvisibility";

export function isActive() {
  return game.modules.get(ATV_ID)?.active === true;
}
