import { ArenaTheme } from './types';

export const VIEW_WIDTH = 960;
export const VIEW_HEIGHT = 540;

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