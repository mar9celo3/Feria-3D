// Modern 16-bit SNES pixel-art sprite baker & crisp pixel drawing helpers

export function bakePixelSprite(
  rows: string[],
  palette: Record<string, string>,
): HTMLCanvasElement {
  const h = rows.length;
  const w = rows.reduce((max, r) => Math.max(max, r.length), 0);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, w);
  canvas.height = Math.max(1, h);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

export function drawPixelSprite(
  ctx: CanvasRenderingContext2D,
  sprite: HTMLCanvasElement,
  cx: number,
  cy: number,
  pixelSize: number,
  flipX = false,
  anchorY = 0.5,
) {
  const dw = sprite.width * pixelSize;
  const dh = sprite.height * pixelSize;
  const rx = Math.round(cx);
  const ry = Math.round(cy);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(rx, ry);
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(sprite, Math.round(-dw / 2), Math.round(-dh * anchorY), Math.round(dw), Math.round(dh));
  ctx.restore();
}

/**
 * Draws a crisp 16-bit SNES beveled box with stepped pixel corners (1px notch at each corner),
 * outer dark outline, inner top highlight bevel, and bottom shade bevel.
 */
export function drawSnesBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: {
    fill: string;
    border?: string;
    highlight?: string;
    shade?: string;
    px?: number;
  },
) {
  const p = opts.px ?? 3;
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const border = opts.border ?? '#16241B';

  // Stepped pixel border (outer silhouette with notched corners)
  ctx.fillStyle = border;
  ctx.fillRect(rx + p, ry, rw - p * 2, rh);
  ctx.fillRect(rx, ry + p, rw, rh - p * 2);

  // Inner fill
  ctx.fillStyle = opts.fill;
  ctx.fillRect(rx + p, ry + p, rw - p * 2, rh - p * 2);

  // Top-left 16-bit bevel highlight
  if (opts.highlight) {
    ctx.fillStyle = opts.highlight;
    ctx.fillRect(rx + p, ry + p, rw - p * 2, p);
    ctx.fillRect(rx + p, ry + p, p, rh - p * 2);
  }

  // Bottom-right 16-bit bevel shade
  if (opts.shade) {
    ctx.fillStyle = opts.shade;
    ctx.fillRect(rx + p, ry + rh - p * 2, rw - p * 2, p);
    ctx.fillRect(rx + rw - p * 2, ry + p, p, rh - p * 2);
  }
}

/**
 * Draws a horizontal 16-bit pixel dithering band between two colors (classic SNES sky/water transition).
 */
export function drawPixelDitherBand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  color: string,
  px = 4,
  rows = 2,
) {
  ctx.fillStyle = color;
  for (let r = 0; r < rows; r++) {
    const startOffset = (r % 2) * px;
    for (let cx = x + startOffset; cx < x + w; cx += px * 2) {
      ctx.fillRect(cx, y + r * px, px, px);
    }
  }
}
