// Turns the photo into a 40x40 grid of shade indexes: -1 is background, 0..6 goes from dark to bright.
import sharp from 'sharp';

export const GRID = 40;
const SHADES = 7;

export async function portrait({ file, crop, outline }) {
  const path = new URL(file, import.meta.url).pathname;
  const area = crop
    ? { left: crop.left, top: crop.top, width: crop.size, height: crop.size }
    : await centredSquare(path);
  const { data, info } = await sharp(path)
    .extract(area)
    .resize(GRID, GRID, { kernel: 'lanczos3' })
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });
  const pixel = (i) => [...data.subarray(i * info.channels, i * info.channels + 3)];
  const light = (i) => pixel(i).reduce((sum, c, k) => sum + c * [0.299, 0.587, 0.114][k], 0);

  const cells = Array.from({ length: GRID * GRID }, (_, i) => i);
  const face = outline
    ? cells.filter((i) => {
        const scale = area.width / GRID;
        return inside(area.left + ((i % GRID) + 0.5) * scale, area.top + (Math.floor(i / GRID) + 0.5) * scale, outline);
      })
    : cells.filter(notPlainBackground(pixel));

  // Stretch the contrast between the 3rd and 97th percentiles of the face itself.
  const sorted = face.map(light).sort((a, b) => a - b);
  const low = sorted[Math.floor(sorted.length * 0.03)];
  const high = sorted[Math.floor(sorted.length * 0.97)];
  const shades = Array(GRID * GRID).fill(-1);
  for (const i of face) {
    const t = Math.min(1, Math.max(0, (light(i) - low) / (high - low || 1)));
    shades[i] = Math.min(SHADES - 1, Math.floor(t * SHADES));
  }
  return shades;
}

async function centredSquare(path) {
  const { width, height } = await sharp(path).metadata();
  const size = Math.min(width, height);
  return { left: Math.floor((width - size) / 2), top: Math.floor((height - size) / 2), width: size, height: size };
}

function inside(x, y, polygon) {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

// Without an outline, flood in from the top and side edges through colours close to the top corners.
function notPlainBackground(pixel) {
  const corners = [pixel(0), pixel(GRID - 1)];
  const close = (i) => corners.some((c) => Math.hypot(...pixel(i).map((v, k) => v - c[k])) < 48);
  const background = new Set();
  const queue = [];
  for (let n = 0; n < GRID; n++) queue.push(n, n * GRID, n * GRID + GRID - 1);
  while (queue.length) {
    const i = queue.pop();
    if (background.has(i) || !close(i)) continue;
    background.add(i);
    const x = i % GRID;
    if (x > 0) queue.push(i - 1);
    if (x < GRID - 1) queue.push(i + 1);
    if (i >= GRID) queue.push(i - GRID);
    if (i < GRID * (GRID - 1)) queue.push(i + GRID);
  }
  return (i) => !background.has(i);
}
