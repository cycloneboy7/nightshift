import { MapId } from "./types";

interface SeedLayoutParaks {
    seed: number;
    archetype: MapArchetype;
    cosA: number;
    sinA: number;
    baseFreq: number;
    warpAmp: number;
    waterShift: number;
    grassShift: number;
    sandWidth: number;
    riverOffset: number;
    riverWidth: number;
    riverWaveAmp: number;
    riverWaveFreq: number;
    bridgeSpacing: number;
    bridgePhase: number;
    offsetX: number;
    offsetY: number;
}

export type TerrainBiome = 'water' | 'sand' | 'plaza' | 'grass';
export type MapArchetype = 'courtyard' | 'river' | 'archipelago' | 'crossroads' | 'basin' | 'gardens';

export const CELL_SIZE = 48;

export function hash2D(tx: number, ty: number, seed: number): number {

    let n = Math.imul(tx | 0, 374761393) + Math.imul(ty | 0, 668265263) + Math.imul(seed | 0, 1442695041);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274136177) >>> 0;
    return (n ^ (n >>> 16)) >>> 0;
}

function hashFloat(tx: number, ty: number, seed: number): number {
    return (hash2D(tx, ty, seed) % 10000) / 10000;
}

function smoothstep(t: number): number {
    return t * t * (3 - 2 * t);
}

function valueNoise2D(x: number, y: number, seed: number): number {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = smoothstep(x - xi);
    const yf = smoothstep(y - yi);

    const v00 = hashFloat(xi, yi, seed);
    const v10 = hashFloat(xi + 1, yi, seed);
    const v01 = hashFloat(xi, yi + 1, seed);
    const v11 = hashFloat(xi + 1, yi + 1, seed);    

    const i1 = v00 + (v10 - v00) * xf;
    const i2 = v00 + (v10 - v00) * xf;

    return i1 + (i2 - i1) * yf;
}
const STARTER_ARCHETYPES: MapArchetype[] = ['courtyard', 'river'];
let cachedParmas: SeedLayoutParaks | null = null;
