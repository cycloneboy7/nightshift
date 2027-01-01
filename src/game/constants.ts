import { ArenaTheme, CharacterId, GladiatorAnimState } from './types';

export const VIEW_WIDTH = 960;
export const VIEW_HEIGHT = 540;
export const PLAYER_RADIUS = 13;
export const PLAYER_DRAW_SCALE = 2.85;
export const PLAYER_BASE_SPEED = 218;
export const DASH_SPEED = 590;
export const DASH_DURATION = 0.16;
export const DASH_COOLDOWN = 1.05;

export const GLADIATOR_CELL_SIZE = 32;
export const GLADIATOR_BASE_SCALE = 2.55;
export const MAX_ENEMIES = 280;

export const GLADIATOR_ANIMS: Record<GladiatorAnimState, {row: number; frames: number; fps: number; loop: boolean}> = {
  idle: {row: 0, frames: 5, fps: 7, loop: true},
  walk: { row: 1, frames: 8, fps: 12, loop: true},
  attack: {row: 2, frames: 7, fps: 13, loop: false},
  hurt: {row: 3, frames: 3, fps: 10, loop: false},
  defeat: {row: 4, frames: 7, fps: 7, loop:false}
}

export const SPRITE_PATHS = {
  gladiatorRight: '/assets/sprites/Gladiator-Sprite_Sheet_9623f593.png',
  gladiatorLeft: '/assets/sprites/Gladiator-Sprite_Sheet-Left_5da314ef.png',
  player: '/assets/sprites/player_dfd28239.png',
} as const;

export const ARENA_THEMES: ArenaTheme[] = [
  {
    name: 'Sunlit Courtyard',
    tileA: '#E7CFA8',
    tileB: '#D8B98D',
    grout: 'rgba(104, 68, 42, 0.16)',
    accent: 'rgba(232, 72, 107, 0.18)',
    vignette: 'rgba(42, 18, 26, 0.30)',
    banner: '#9E2A47',
  },
]

export interface CharacterConfig {
  id: CharacterId;
  name: string;
  tagline: string;
  weaponLabel: string;
  weaponShort: string;
  evolvedLabel: string;
  evolvedShort: string;
  accentColor: string;
  perk: string;
  speedMult: number;
  damageMult: number;
  xpMult: number;
  bonusHp: number;
}

export const CHARACTER_LIST: CharacterId[] = ['chery'];

export const CHARACTERS: Record<CharacterId, CharacterConfig> = {
  chery: {
    id: 'chery',
    name: 'Chery',
    tagline: 'Heart Bow & wings',
    weaponLabel: 'Heart Bow',
    weaponShort: 'Bow',
    evolvedLabel: 'Seraphim Volley',
    evolvedShort: 'Seraphim',
    accentColor: '#E8486B',
    perk: 'Balanced agile shooter with heart arrows & wings',
    speedMult: 1.0,
    damageMult: 1.0,
    xpMult: 1.0,
    bonusHp: 0,
  },
}