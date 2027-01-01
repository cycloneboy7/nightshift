export type MapId = 'colosseum';
export type CharacterId = 'chery'
export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  aimAngle: number;
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpToNext: number;
  invulnTimer: number;
  dashTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirY: number;
  frenzyTimer: number;
  frenzyMax: number;
  shieldMax: number;
  sheildTimer: number;
  wingPhase: number;
  recoilTimer: number;
  hitFlash: number;
  serviceRegenTimer: number;
  hubCooldown: number;
}

export interface Vec2 {
    x: number;
    y: number;
}

export interface ArenaTheme {
  name: string;
  tileA: string;    // Primary checkerboard stone/ground color
  tileB: string;    // Alternating checkerboard tone
  grout: string;    // Mortar lines between tiles
  accent: string;   // Subtle highlight tint
  vignette: string; // Outer screen edge shadow color
  banner: string;   // Accent color for flags/banners
}

export interface SpriteAssets {
  gladiatorRight: HTMLImageElement | null;
  gladiatorLeft: HTMLImageElement | null;
  player: HTMLImageElement | null;
  loaded: boolean;
}