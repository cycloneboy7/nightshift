export type MapId = 'colosseum';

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