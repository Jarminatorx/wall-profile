/** A PNG of 512 x 512 px: an opaque square inside a see-through border, with a see-through spot of 40 x 40 at its middle. */
export async function holedArt(page) {
  const url = await page.evaluate(() => {
    const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
    canvas.width = canvas.height = 512;
    ctx.fillRect(50, 50, 412, 412);
    ctx.clearRect(236, 236, 40, 40);
    return canvas.toDataURL("image/png");
  });
  return Buffer.from(url.split(",")[1], "base64");
}

/** The token art in the vision mask: its longest side, the alpha of its spot and its border, and its width on the map. */
export const revealedArt = (page) => page.evaluate(() => canvas.visibility.vision.sight.preview.children.filter((child) => child instanceof PIXI.Sprite).map((sprite) => {
  const { source } = sprite.texture.baseTexture.resource, copy = document.createElement("canvas"), ctx = copy.getContext("2d");
  copy.width = source.width;
  copy.height = source.height;
  ctx.drawImage(source, 0, 0);
  const alpha = (share) => ctx.getImageData(Math.floor(source.width * share), Math.floor(source.height * share), 1, 1).data[3];
  return { side: source.width, hole: alpha(0.5), outside: alpha(0.02), width: Math.round(sprite.width) };
}));
