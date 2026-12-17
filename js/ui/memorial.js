// "Gone, not forgotten" corner (lower left). Only on the LAN table: the name, line and photo come from the
// server's memories/ folder, which stays off GitHub. The photo is shown as pixel art in the
// game's own browns.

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

  if (!memorial.photoUrl) return;
  const img = new Image();
  img.onload = () => {
    const canvas = byId('memorial-photo');
    drawPixelPortrait(canvas, img);
    canvas.classList.remove('hidden');
  };
  img.src = memorial.photoUrl;
}
