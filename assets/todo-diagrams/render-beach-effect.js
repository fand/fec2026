async () => {
  const image = new Image();
  image.src = new URL("beach-source.png", location.href).href;
  await image.decode();
  // Transform into frame coordinates before sampling a screen-aligned grid.
  const frame = document.createElement("canvas");
  frame.width = 672;
  frame.height = 480;
  const ctx = frame.getContext("2d");
  ctx.scale(2, 2);
  ctx.filter = "contrast(1.4) saturate(1.1)";
  ctx.translate(200, 132);
  ctx.rotate(-24 * Math.PI / 180);
  ctx.drawImage(image, -112, -63, 224, 126);
  const small = document.createElement("canvas");
  small.width = 56;
  small.height = 40;
  small.getContext("2d").drawImage(frame, 0, 0, 56, 40);
  const output = document.createElement("canvas");
  output.width = 672;
  output.height = 480;
  const out = output.getContext("2d");
  out.imageSmoothingEnabled = false;
  out.drawImage(small, 0, 0, 672, 480);
  return output.toDataURL("image/png").split(",")[1];
}
