// "Gone, not forgotten" corner (lower left). Only on the LAN table: the name, line and photo come from the
// server's memories/ folder, which stays off GitHub. The photo is shown as pixel art in the
// game's own browns; without a photo it shows a pixel silhouette.

import { byId } from './dom.js';

// Dark to light, from the earthen palette (see css/base.css).
const TONES = [[45, 31, 20], [107, 83, 64], [168, 138, 104], [217, 197, 167], [250, 245, 234]];

/** Draws the photo small (cropped to fill), then maps each pixel's brightness onto the palette. */
function drawPixelPortrait(canvas, img) {
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, (width - w) / 2, (height - h) / 2, w, h);

  const pixels = ctx.getImageData(0, 0, width, height);
  const { data } = pixels;
  for (let i = 0; i < data.length; i += 4) {
    const brightness = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
    const tone = TONES[Math.min(TONES.length - 1, Math.floor(brightness * TONES.length))];
    [data[i], data[i + 1], data[i + 2]] = tone;
  }
  ctx.putImageData(pixels, 0, 0);
}

/**
 * Until there's a photo (or when it can't be loaded): a pixel silhouette with headphones, in the same palette.
 * 0-4 index TONES, dark to light.
 */
function drawPlaceholderPortrait(canvas) {
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d');
  const cx = (width - 1) / 2;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const head = ((x - cx) / 4.6) ** 2 + ((y - 9) / 5.6) ** 2 <= 1;
      const ring = Math.hypot((x - cx) / 6.2, (y - 9) / 6.6);
      const band = ring >= 0.86 && ring <= 1.02 && y <= 8;
      const cup = (x <= 3 || x >= width - 4) && x >= 1 && x <= width - 2 && y >= 8 && y <= 12;
      const neck = Math.abs(x - cx) <= 1.6 && y >= 14 && y <= 16;
      const shoulders = y >= 17 && Math.abs(x - cx) <= Math.min(cx, 4 + (y - 17) * 1.8);
      let tone = 3;
      if (head || neck || shoulders) tone = 1;
      if (band || cup) tone = 0;
      if (cup && (x === 2 || x === width - 3) && y === 9) tone = 2;
      ctx.fillStyle = `rgb(${TONES[tone].join(' ')})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

export async function initMemorial() {
  let memorial;
  try {
    memorial = (await (await fetch('api/memories', { cache: 'no-store' })).json()).memorial;
  } catch {
    return;
  }
  if (!memorial) return;

  byId('memorial-name').textContent = memorial.name;
  byId('memorial-line').textContent = memorial.line;
  byId('memorial-line').classList.toggle('hidden', !memorial.line);
  byId('memorial').classList.remove('hidden');

  const canvas = byId('memorial-photo');
  const showPlaceholder = () => {
    drawPlaceholderPortrait(canvas);
    canvas.classList.remove('hidden');
  };
  if (!memorial.photoUrl) return showPlaceholder();
  const img = new Image();
  img.onload = () => {
    drawPixelPortrait(canvas, img);
    canvas.classList.remove('hidden');
  };
  img.onerror = showPlaceholder;
  img.src = memorial.photoUrl;
}
