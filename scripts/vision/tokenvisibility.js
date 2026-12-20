// vision/tokenvisibility.js — Alternative Token Visibility (caewok, V14).
// When it is active it decides which tokens a token sees (3D, token to
// token); Wall Profile then leaves token visibility to it entirely.

import { moduleActive } from "../host/const.js";

const ATV_ID = "tokenvisibility";

export function isActive() {
  return moduleActive(ATV_ID);
}
