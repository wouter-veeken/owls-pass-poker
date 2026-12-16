// Pixel-art avatars and card illustrations.
// Each entry is a background color plus the pixel <rect>s; the svg wrapper is shared.

import { raw } from '../core/html.js';

const avatarSvg = (bg, pixels) =>
  raw(`<svg viewBox="0 0 10 10" class="w-4 h-4 pixel-art shrink-0" aria-hidden="true"><rect width="10" height="10" rx="2" fill="${bg}"/>${pixels}</svg>`);

const artSvg = (bg, pixels) =>
  raw(`<svg viewBox="0 0 24 15" class="w-full h-full pixel-art" aria-hidden="true"><rect width="24" height="15" fill="${bg}"/>${pixels}</svg>`);

// Order is the avatar picker order. badgeBg is the tile behind the avatar in larger badges.
const AVATAR_DEFS = {
  owl:      { bg: '#e5d7be', pixels: '<rect x="2" y="2" width="6" height="6" fill="#8a5a36"/><rect x="3" y="3" width="2" height="2" fill="#faf5ea"/><rect x="5" y="3" width="2" height="2" fill="#faf5ea"/><rect x="3" y="4" width="1" height="1" fill="#2d1f14"/><rect x="6" y="4" width="1" height="1" fill="#2d1f14"/><rect x="4" y="5" width="2" height="1" fill="#d9a434"/>' },
  mushroom: { bg: '#e6c267', pixels: '<rect x="2" y="2" width="6" height="3" fill="#c45c2c"/><rect x="3" y="3" width="1" height="1" fill="#faf5ea"/><rect x="6" y="2" width="1" height="1" fill="#faf5ea"/><rect x="3" y="5" width="4" height="4" fill="#f2e4c9"/><rect x="4" y="6" width="1" height="1" fill="#2d1f14"/><rect x="6" y="6" width="1" height="1" fill="#2d1f14"/>' },
  acorn:    { bg: '#b8cf9e', pixels: '<rect x="4" y="1" width="2" height="1" fill="#593a22"/><rect x="2" y="2" width="6" height="2" fill="#7a4f2d"/><rect x="2" y="4" width="6" height="4" fill="#b87b44"/><rect x="3" y="8" width="4" height="1" fill="#8a5a36"/><rect x="3" y="5" width="1" height="1" fill="#2d1f14"/><rect x="6" y="5" width="1" height="1" fill="#2d1f14"/>' },
  bear:     { bg: '#f7e3d0', badgeBg: '#e3a878', pixels: '<rect x="1" y="2" width="2" height="2" fill="#6b4428"/><rect x="7" y="2" width="2" height="2" fill="#6b4428"/><rect x="2" y="3" width="6" height="5" fill="#7d5030"/><rect x="3" y="5" width="4" height="3" fill="#cfa87e"/><rect x="3" y="4" width="1" height="1" fill="#2d1f14"/><rect x="6" y="4" width="1" height="1" fill="#2d1f14"/><rect x="4" y="6" width="2" height="1" fill="#2d1f14"/>' },
  wouter:   { bg: '#b8cf9e', pixels: '<rect x="2" y="1" width="6" height="2" fill="#3f6336"/><rect x="1" y="3" width="8" height="1" fill="#3f6336"/><rect x="2" y="4" width="6" height="4" fill="#f2d5b2"/><rect x="3" y="5" width="1" height="1" fill="#2d1f14"/><rect x="6" y="5" width="1" height="1" fill="#2d1f14"/><rect x="3" y="8" width="4" height="2" fill="#3f6336"/>' },
  dave:     { bg: '#e3a878', pixels: '<rect x="1" y="1" width="2" height="2" fill="#b3522b"/><rect x="7" y="1" width="2" height="2" fill="#b3522b"/><rect x="2" y="3" width="6" height="5" fill="#cf7a42"/><rect x="3" y="6" width="4" height="2" fill="#faf5ea"/><rect x="3" y="4" width="1" height="1" fill="#2d1f14"/><rect x="6" y="4" width="1" height="1" fill="#2d1f14"/><rect x="4" y="6" width="2" height="1" fill="#2d1f14"/>' },
  johnny:   { bg: '#f4e4b5', pixels: '<rect x="4" y="1" width="3" height="2" fill="#d9a434"/><rect x="3" y="3" width="4" height="2" fill="#d9a434"/><rect x="4" y="5" width="3" height="2" fill="#b37422"/><rect x="3" y="7" width="2" height="2" fill="#b37422"/>' },
  bram:     { bg: '#dec8a4', pixels: '<rect x="2" y="2" width="6" height="6" fill="#6d9157"/><rect x="3" y="1" width="1" height="1" fill="#4b6b3a"/><rect x="5" y="1" width="1" height="1" fill="#4b6b3a"/><rect x="3" y="4" width="1" height="1" fill="#2d1f14"/><rect x="6" y="4" width="1" height="1" fill="#2d1f14"/><rect x="4" y="6" width="3" height="1" fill="#faf5ea"/>' },
};

export const AVATARS = Object.fromEntries(
  Object.entries(AVATAR_DEFS).map(([key, { bg, badgeBg = bg, pixels }]) => [key, { key, badgeBg, svg: avatarSvg(bg, pixels) }]),
);

export const DEFAULT_AVATAR_KEY = 'owl';

export function getAvatar(player) {
  return AVATARS[player?.avatarKey] || AVATARS[player?.id] || AVATARS[DEFAULT_AVATAR_KEY];
}

const ART_DEFS = {
  babi_spek:         ['#f2dfc9', '<rect x="0" y="11" width="24" height="4" fill="#dec09e"/><rect x="4" y="10" width="16" height="3" fill="#faf5ea"/><rect x="6" y="9" width="12" height="2" fill="#b84f27"/><rect x="6" y="6" width="3" height="4" fill="#9c4b23"/><rect x="6" y="6" width="3" height="1" fill="#e6c267"/><rect x="10" y="5" width="4" height="5" fill="#873d1b"/><rect x="10" y="5" width="4" height="1" fill="#e6c267"/><rect x="15" y="6" width="3" height="4" fill="#9c4b23"/><rect x="15" y="6" width="3" height="1" fill="#e6c267"/>'],
  babi_gangbang:     ['#f2e2ba', '<rect x="4" y="8" width="16" height="2" fill="#523c2c"/><rect x="5" y="10" width="14" height="2" fill="#2d1f14"/><rect x="6" y="6" width="12" height="2" fill="#b34d25"/><rect x="8" y="4" width="8" height="2" fill="#cf7538"/><rect x="10" y="2" width="4" height="2" fill="#e6c267"/>'],
  certified_hater:   ['#f2dbc6', '<rect x="7" y="2" width="10" height="10" fill="#c96a38"/><rect x="8" y="3" width="8" height="8" fill="#de8652"/><rect x="9" y="6" width="1" height="2" fill="#2d1f14"/><rect x="14" y="6" width="1" height="2" fill="#2d1f14"/><rect x="9" y="9" width="6" height="1" fill="#2d1f14"/>'],
  haters_gonna_hate: ['#e4ecda', '<rect x="2" y="5" width="20" height="2" fill="#2d1f14"/><rect x="4" y="7" width="7" height="4" fill="#2d1f14"/><rect x="13" y="7" width="7" height="4" fill="#2d1f14"/><rect x="6" y="8" width="2" height="1" fill="#e6c267"/><rect x="15" y="8" width="2" height="1" fill="#e6c267"/>'],
  comeback_king:     ['#f4e6c0', '<rect x="6" y="4" width="2" height="6" fill="#d49e2a"/><rect x="11" y="2" width="2" height="8" fill="#d49e2a"/><rect x="16" y="4" width="2" height="6" fill="#d49e2a"/><rect x="6" y="7" width="12" height="4" fill="#d49e2a"/><rect x="11" y="8" width="2" height="2" fill="#b3522b"/>'],
  absolute_cinema:   ['#e6d7be', '<rect x="0" y="0" width="24" height="2" fill="#2d1f14"/><rect x="0" y="13" width="24" height="2" fill="#2d1f14"/><rect x="6" y="5" width="2" height="6" fill="#2d1f14"/><rect x="16" y="5" width="2" height="6" fill="#2d1f14"/><rect x="10" y="5" width="4" height="4" fill="#2d1f14"/><rect x="8" y="9" width="8" height="4" fill="#2d1f14"/>'],
  master_troll:      ['#dce6cd', '<rect x="7" y="6" width="10" height="7" fill="#faf5ea"/><rect x="9" y="8" width="2" height="1" fill="#2d1f14"/><rect x="13" y="8" width="2" height="1" fill="#2d1f14"/><rect x="8" y="10" width="8" height="2" fill="#2d1f14"/>'],
  snack_alchemist:   ['#e8ebd2', '<rect x="8" y="4" width="2" height="4" fill="#e0ad38"/><rect x="13" y="3" width="3" height="5" fill="#d4803b"/><rect x="5" y="8" width="14" height="3" fill="#7d583c"/><rect x="7" y="11" width="10" height="2" fill="#593c26"/>'],
  lan_whisperer:     ['#e4e8d4', '<rect x="6" y="5" width="12" height="6" fill="#543c29"/><rect x="8" y="7" width="2" height="2" fill="#82b869"/><rect x="11" y="7" width="2" height="2" fill="#e6c267"/><rect x="14" y="7" width="2" height="2" fill="#82b869"/>'],
  wooden_spoon:      ['#ebdfc9', '<rect x="7" y="2" width="5" height="6" fill="#b87239"/><rect x="9" y="8" width="2" height="6" fill="#b87239"/><rect x="14" y="8" width="8" height="5" fill="#2d1f14"/>'],
  bank_mint:         ['#dbe6ce', '<rect x="7" y="3" width="10" height="9" fill="#e3b84d"/><rect x="9" y="4" width="6" height="7" fill="#f5e3ad"/><rect x="11" y="7" width="2" height="2" fill="#3f6336"/>'],
  podium_1st:        ['#f6ebd0', '<rect x="8" y="2" width="8" height="5" fill="#e6c267"/><rect x="10" y="7" width="4" height="2" fill="#c9962c"/><rect x="6" y="11" width="12" height="4" fill="#d9a434"/>'],
  podium_2nd:        ['#f7e3d0', '<rect x="8" y="5" width="8" height="7" fill="#cf7a42"/><rect x="10" y="7" width="4" height="1" fill="#faf5ea"/>'],
  podium_3rd:        ['#e4ecda', '<rect x="9" y="4" width="6" height="7" fill="#8a5a36"/><rect x="8" y="12" width="8" height="2" fill="#6b4428"/>'],
  leg_gremlin:       ['#261738', '<rect x="18" y="2" width="3" height="3" fill="#fde047"/><rect x="7" y="4" width="10" height="8" fill="#581c87"/><rect x="9" y="6" width="2" height="2" fill="#facc15"/><rect x="13" y="6" width="2" height="2" fill="#facc15"/><rect x="10" y="10" width="4" height="1" fill="#f43f5e"/>'],
  leg_grill:         ['#361c1a', '<rect x="7" y="2" width="2" height="4" fill="#f97316"/><rect x="11" y="1" width="2" height="5" fill="#facc15"/><rect x="15" y="2" width="2" height="4" fill="#f97316"/><rect x="5" y="7" width="14" height="3" fill="#2d1f14"/><rect x="7" y="10" width="2" height="4" fill="#52525b"/><rect x="15" y="10" width="2" height="4" fill="#52525b"/>'],
  leg_mvp:           ['#2e1842', '<rect x="7" y="2" width="10" height="6" fill="#facc15"/><rect x="5" y="3" width="2" height="4" fill="#eab308"/><rect x="17" y="3" width="2" height="4" fill="#eab308"/><rect x="10" y="8" width="4" height="3" fill="#ca8a04"/><rect x="7" y="11" width="10" height="3" fill="#9333ea"/>'],
  leg_beer:          ['#2a193d', '<rect x="8" y="3" width="7" height="2" fill="#faf5ea"/><rect x="8" y="5" width="7" height="8" fill="#f59e0b"/><rect x="15" y="6" width="2" height="5" fill="#d97706"/>'],
  leg_mom:           ['#2b1b3d', '<rect x="7" y="3" width="10" height="10" fill="#a855f7"/><rect x="9" y="6" width="6" height="4" fill="#fde047"/><rect x="11" y="7" width="2" height="2" fill="#f43f5e"/>'],
  curse_skull:       ['#1c0f0c', '<rect x="8" y="2" width="8" height="7" fill="#d6c4b2"/><rect x="9" y="4" width="2" height="2" fill="#dc2626"/><rect x="13" y="4" width="2" height="2" fill="#dc2626"/><rect x="9" y="9" width="6" height="3" fill="#a89482"/>'],
};

export const CARD_ART = Object.fromEntries(
  Object.entries(ART_DEFS).map(([key, [bg, pixels]]) => [key, artSvg(bg, pixels)]),
);

export function getCardArt(artKey, fallbackKey = 'bank_mint') {
  return CARD_ART[artKey] || CARD_ART[fallbackKey];
}
