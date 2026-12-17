// Card motion: pointer tilt with foil highlight, and card flights between table areas.

import { cardHTML } from './card-view.js';
import { byId, whenSaved } from './dom.js';

const MAX_TILT_Y_DEG = 22;
const MAX_TILT_X_DEG = 20;
const STAR_PARALLAX_PX = 14;

let tiltedScene = null;

function resetTilt(scene) {
  scene.classList.remove('is-tilting');
  const inner = scene.querySelector('.tcg-card-inner');
  if (inner) inner.style.transform = '';
}

function applyTilt(scene, event) {
  const rect = scene.getBoundingClientRect();
  const px = (event.clientX - rect.left) / rect.width;
  const py = (event.clientY - rect.top) / rect.height;
  const baseFlip = scene.classList.contains('is-flipped') ? 180 : 0;
  const rotY = baseFlip + (px - 0.5) * MAX_TILT_Y_DEG;
  const rotX = (0.5 - py) * MAX_TILT_X_DEG;

  scene.classList.add('is-tilting');
  scene.querySelector('.tcg-card-inner').style.transform = `rotateX(${rotX.toFixed(1)}deg) rotateY(${rotY.toFixed(1)}deg)`;
  scene.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
  scene.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
  scene.style.setProperty('--sx', `${((px - 0.5) * STAR_PARALLAX_PX).toFixed(1)}px`);
  scene.style.setProperty('--sy', `${((py - 0.5) * STAR_PARALLAX_PX).toFixed(1)}px`);
}

/** One delegated listener tilts any card rendered with data-tilt="true". */
export function initCardTilt({ isDragging }) {
  document.addEventListener('pointermove', (event) => {
    const scene = event.target.closest?.('.tcg-card-scene[data-tilt="true"]') ?? null;
    if (tiltedScene && tiltedScene !== scene) {
      resetTilt(tiltedScene);
      tiltedScene = null;
    }
    if (!scene || isDragging() || scene.dataset.flipping) return;
    tiltedScene = scene;
    applyTilt(scene, event);
  });

  document.addEventListener('pointerout', (event) => {
    if (tiltedScene && !tiltedScene.contains(event.relatedTarget)) {
      resetTilt(tiltedScene);
      tiltedScene = null;
    }
  });
}

/** Flips a card scene, pausing tilt until the flip transition ends. */
export function flipCard(scene) {
  if (!scene) return;
  scene.dataset.flipping = '1';
  resetTilt(scene);
  scene.classList.toggle('is-flipped');
  setTimeout(() => delete scene.dataset.flipping, 520);
}

/** Animates a small copy of `card` from one screen rect to another. */
export function animateCardFlight(card, fromRect, toRect) {
  whenSaved(() => flyCard(card, fromRect, toRect));
}

function flyCard(card, fromRect, toRect) {
  const fxLayer = byId('fx-layer');
  if (!fxLayer || !fromRect || !toRect) return;

  const flyer = document.createElement('div');
  flyer.className = 'fixed pointer-events-none z-[9992]';
  flyer.style.left = `${fromRect.left}px`;
  flyer.style.top = `${fromRect.top}px`;
  flyer.style.transition = 'transform 0.44s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.44s ease';
  flyer.innerHTML = cardHTML(card, { size: 'sm', interactive: false });
  fxLayer.appendChild(flyer);

  const dx = toRect.left + toRect.width / 2 - (fromRect.left + fromRect.width / 2);
  const dy = toRect.top + toRect.height / 2 - (fromRect.top + fromRect.height / 2);
  requestAnimationFrame(() => {
    flyer.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx > 0 ? 12 : -12}deg) scale(0.86)`;
  });
  setTimeout(() => {
    flyer.style.opacity = '0';
    setTimeout(() => flyer.remove(), 180);
  }, 420);
}
