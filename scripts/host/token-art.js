import { revealTexture as reveal } from "../../node_modules/panel-kit/foundry/render.js";
import { errorOnce } from "./log.js";

export const revealTexture = texture => reveal(texture, err =>
  errorOnce("token-reveal.copy", "a token's art can't be read (a picture from another site?); it is revealed with its see-through spots", err));
