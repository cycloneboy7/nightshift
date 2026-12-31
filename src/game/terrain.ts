
import { ArenaTheme, MapId } from "./types";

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
    const i2 = v01 + (v11 - v01) * xf;

    return i1 + (i2 - i1) * yf;
}

const STARTER_ARCHETYPES: MapArchetype[] = ['courtyard', 'river'];
let cachedParams: SeedLayoutParaks | null = null;

function getSeedParamas(seed: number):SeedLayoutParaks {
    if (cachedParams && cachedParams.seed === seed) return cachedParams;

    const h0 = hash2D(17, 31, seed);
    const h1 = hash2D(53, 89, seed + 4177);
    const h2 = hash2D(101, 211, seed + 9323);
    const h3 = hash2D(277, 313, seed + 14891);
    const h4 = hash2D(401, 509, seed + 22111);

    const archetype = STARTER_ARCHETYPES[h0 % STARTER_ARCHETYPES.length];
    const angle = ((h1 % 3600) / 3600) * Math.PI * 2;
    const riverSign = (h2 & 1) === 0 ? 1:-1;

    cachedParams = {
        seed,
        archetype,
        cosA: Math.cos(angle),
        sinA: Math.sin(angle),
        baseFreq: 0.09 + (((h1 >>> 12) % 1000) / 1000) * 0.095,
        warpAmp: 1.6 + (((h2 >>> 4) % 1000) / 1000) * 2.8,
        waterShift: (((h3 >>> 14) % 1000) / 1000 - 0.5) * 0.14,
        grassShift: (((h3 >>> 3) % 1000) / 1000 - 0.5) * 0.14,
        sandWidth: 0.09 + (((h3 >>> 13) % 1000) / 1000) * 0.09,
        riverOffset: riverSign * (3.6 + ((h4 % 1000) / 1000) * 3.2),
        riverWidth: 1.55 + (((h4 >>> 10) % 1000) / 1000) * 1.1,
        riverWaveAmp: 2.2 + (((h4 >>> 20) % 1000) / 1000) * 3.0,
        riverWaveFreq: 0.09 + (((h0 >>> 8) % 1000) / 1000) * 0.08,
        bridgeSpacing: 8 + ((h0 >>> 16) % 4),
        bridgePhase: (((h3 >>> 20) % 1000) / 1000) * 10,
        offsetX: (((h3 % 1000) / 1000) - 0.5) * 240,
        offsetY: (((h4 % 1000) / 1000) - 0.5) * 240,
    };
    return cachedParams;
}

function warpedFbm(rx: number, ry: number, p: SeedLayoutParaks): number {
    const wx = valueNoise2D(rx * 0.08 + 11.4, ry * 0.08 - 7.1, p.seed + 17389) - 0.5;
    const wy = valueNoise2D(rx * 0.08 + 19.2, ry * 0.08 - 13.7, p.seed + 29101) - 0.5;
    const sx = rx + wx * p.warpAmp + p.offsetX;
    const sy = ry + wy * p.warpAmp + p.offsetY;

    const f = p.baseFreq;
    const n1 = valueNoise2D(sx * f, sy * f, p.seed)
    const n2 = valueNoise2D(sx * (f * 2.15), sy * (f * 2.15), p.seed + 7919);
    const n3 = valueNoise2D(sx * (f * 4.2), sy * (f * 4.2), p.seed + 19421);

    return n1 * 0.56 + n2 * 0.29 + n3 * 0.15;
}

const BIOME_CACHE_LIMIT = 8192;
let biomeCacheSeed:number | null = null;
const biomeCache = new Map<number, TerrainBiome>();

function biomeCacheKey(cx:number, cy: number): number {
    return (cx + 32768) * 65536 + (cy + 32768);
}

export function sampleBiome(cx:number, cy: number, seed:number):TerrainBiome {
    if(biomeCacheSeed !== seed) {
        biomeCacheSeed = seed,
        biomeCache.clear()
    }
    const key = biomeCacheKey(cx, cy);
    const cached = biomeCache.get(key);
    if(cached !== undefined) return cached;

    const worldX = (cx + 0.5) * CELL_SIZE;
    const worldY = (cy + 0.5) * CELL_SIZE;
    const distSq = worldX * worldX + worldY * worldY;

    if (distSq < 96 * 96) {
        if(biomeCache.size >= BIOME_CACHE_LIMIT) biomeCache.clear();
        biomeCache.set(key, 'plaza');
        
        return 'plaza'
    }

    const distfromOrigin = Math.sqrt(distSq);
    const p = getSeedParamas(seed);
    const rx = cx * p.cosA - cy * p.sinA;
    const ry = cx * p.sinA + cy * p.cosA;

    const elev = warpedFbm(rx, ry, p);
    const moisture = valueNoise2D(
        (rx + p.offsetY * 0.5) * 0.11 + 31.7,
        (ry + p.offsetY * 0.5) * 0.11 + 15.9,
        seed + 31337
    );

    let result: TerrainBiome;

    if(p.archetype === 'river') {
        const curve = Math.sin(rx * p.riverWaveFreq + p.bridgePhase) * p.riverWaveAmp + (valueNoise2D(rx * 0.09, ry * 0.09, seed + 6623) - 0.5) * 1.9;

        const riverDist = Math.abs(ry - (p.riverOffset + curve));

        const bridgeMod = Math.abs(
            (((rx + p.bridgePhase * 3) % p.bridgeSpacing) + p.bridgeSpacing) % p.bridgeSpacing - p.bridgeSpacing * 0.5
        );

        const onBridge = bridgeMod < 1.25 && riverDist < p.riverWidth + 1.4;

        if(onBridge) result = 'plaza';
        else if (riverDist < p.riverWidth && distfromOrigin > 135) result = 'water';
        else if (riverDist < p.riverWidth + 1.25) result = 'sand';
        else if (elev > 0.55 + p.grassShift || moisture > 0.6) result = 'grass';
        else result = elev < 0.36 ? 'sand' : 'plaza';
    } else {
        const originBlend = distfromOrigin < 160 ? (160 - distfromOrigin) / 64 : 0;
        const adjElev = elev * (1 - originBlend * 0.45) + 0.52 * (originBlend * 0.45);
        const waterCut = 0.35 + p.waterShift;
        const sandCut = waterCut + p.sandWidth;
        const grassCut = 0.58 + p.grassShift;

        result = adjElev < waterCut && distfromOrigin > 140 ? 'water': adjElev < sandCut? 'sand':
            adjElev > grassCut || (adjElev > grassCut - 0.08 && moisture > 0.58)? 'grass':'plaza';
    }

    if(biomeCache.size >= BIOME_CACHE_LIMIT) biomeCache.clear();
    biomeCache.set(key, result);
    return result;
}

export function sampleBiomeAtWorld(wx: number, wy: number, seed: number): TerrainBiome {
    return sampleBiome(Math.floor(wx / CELL_SIZE), Math.floor(wy / CELL_SIZE), seed)
}

const BIOME_ELEVATION: Record<TerrainBiome, number> = {
    water: 0,
    sand: 1,
    plaza: 2,
    grass: 3
};

function drawElevtionEdges(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    biome: TerrainBiome,
    nTop: TerrainBiome,
    nBottom: TerrainBiome,
    nLeft: TerrainBiome,
    nRight: TerrainBiome
) {
    const el = BIOME_ELEVATION[biome];
    const elTop = BIOME_ELEVATION[nTop];
    const elBottom = BIOME_ELEVATION[nBottom]
    const elLeft = BIOME_ELEVATION[nLeft];
    const elRight = BIOME_ELEVATION[nRight];

    if (el > elBottom) {
        if (biome === 'grass') {
            ctx.fillStyle = '#6A533D';
            ctx.fillRect(sx, sy + CELL_SIZE - 5, CELL_SIZE + 0.6, 5);
            ctx.fillStyle = '#96B56E'
            ctx.fillRect(sx, sy + CELL_SIZE - 7, CELL_SIZE + 0.6, 2.5);
        } else if(biome == 'plaza') {
            ctx.fillStyle = '#9E7E5C';
            ctx.fillRect(sx, sy + CELL_SIZE - 4, CELL_SIZE + 0.6, 4);
            ctx.fillStyle = 'rgba(255,245,220,0.28)';
            ctx.fillRect(sx, sy + CELL_SIZE - 5.5, CELL_SIZE + 0.6, 1.5);
        } else if(biome === 'sand') {
            ctx.fillStyle = '#9F7946';
            ctx.fillRect(sx, sy + CELL_SIZE - 3, CELL_SIZE + 0.6, 3);
        }
    }

    if(el > elTop) {
        ctx.fillStyle = biome === 'grass'?'rgba(218, 242, 170, 0.42)':'rgba(255, 245, 220, 0.34)';
        ctx.fillRect(sx, sy, CELL_SIZE + 0.6, 2.5);
    }

    if(el > elLeft) {
        ctx.fillStyle = 'rgba(92, 62, 38, 0.24)';
        ctx.fillRect(sx, sy, 2.5, CELL_SIZE + 0.6)
    }

    if(el > elRight) {
        ctx.fillStyle = 'rgba(92, 62, 38, 0.28)';
        ctx.fillRect(sx + CELL_SIZE - 2.5, sy, 2.5, CELL_SIZE + 0.6);
    }

    // shadoww
    if(elTop > el) {
        ctx.fillStyle = biome === 'water'? 'rgba(12, 32, 38, 0.34)':'rgba(22,14,10,0.24)';
        ctx.fillRect(sx, sy, CELL_SIZE + 0.6, 6);

        if(biome === 'water') {
            ctx.fillStyle = 'rgba(225, 250, 255, 0.28)';
            ctx.fillRect(sx, sy + 6, CELL_SIZE + 0.6, 1.5);
        }
    }

    if(elLeft > el) {
        ctx.fillStyle = 'rgba(20, 14, 10, 0.16)';
        ctx.fillRect(sx, sy, 4, CELL_SIZE + 0.6);
    }

    if(elRight > el) {
        ctx.fillStyle = 'rgba(20, 14, 10, 0.14)';
        ctx.fillRect(sx + CELL_SIZE - 3.5, sy, 3.5, CELL_SIZE + 0.6)
    }
}

function drawPlazaCell(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    cx: number,
    cy: number,
    theme: ArenaTheme,
    seed: number
) {
    const isAlt = ((cx + cy) & 1) === 0;
    ctx.fillStyle = isAlt ? theme.tileA:theme.tileB;
    ctx.fillRect(sx, sy, CELL_SIZE + 0.6, CELL_SIZE + 0.6);

    ctx.strokeStyle = theme.grout;
    ctx.lineWidth = 1;
    ctx.strokeRect(sx + 0.5, sy + 0.5, CELL_SIZE - 1, CELL_SIZE - 1);

    const h = hash2D(cx, cy, seed + 1237)
    const subVar = h % 100;

    if(subVar < 14) {
        ctx.fillStyle = 'rgba(255, 248, 230, 0.09)'
        ctx.fillRect(sx + 2, sy + 2, CELL_SIZE - 4, CELL_SIZE - 4   )
    } else if(subVar < 28) {
        const px = sx + 10 + (h % 24);
        const py = sy + 10 + ((h >>> 5) % 24);
        ctx.fillStyle = 'rgba(232, 82, 114, 0.38)';
        ctx.fillRect(px, py, 3, 2);
        ctx.fillStyle = 'rgba(248, 178, 198, 0.42)';
        ctx.fillRect(px + 9, py + 6, 2.5, 2.5);
    }
}

function drawSandCell(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    cx: number,
    cy: number,
    seed: number
) {
    const h = hash2D(cx, cy, seed + 2287)
    const sub = h % 100;

    ctx.fillStyle = ((cx + cy) & 1) === 0? '#D4AC72':'#CBA065';
    ctx.fillRect(sx, sy, CELL_SIZE + 0.6, CELL_SIZE + 0.6);

    //wind riple
    const ry = sy + 14 + (h % 8);
    ctx.strokeStyle = 'rgba(255, 236, 194, 0.34)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx + 6, ry);
    ctx.quadraticCurveTo(sx + 24, ry - 4, sx + 42, ry + 1);
    ctx.stroke();

    if(sub < 48) {
        ctx.fillStyle = '#A87C48';
        ctx.fillRect(sx + 10 + (h % 28), sy + 10 + ((h>>>4) % 28), 3, 2);
        ctx.fillStyle = '#EBD2A4';
        ctx.fillRect(sx + 12 + ((h >>> 4) % 26), sy + 28 - ((h >>> 8) % 16), 2, 2)
    }
}

function drawGrassCell(
    ctx:CanvasRenderingContext2D,
    sx: number,
    sy: number,
    cx: number,
    cy: number,
    seed: number
) {
    const h = hash2D(cx, cy, seed + 4099);
    const sub = h % 100;

    ctx.fillStyle = ((cx + cy) & 1) === 0? '#7E9E5E': '#739354'
    ctx.fillRect(sx, sy, CELL_SIZE + 0.6, CELL_SIZE + 0.6);

    const gx = sx + 9 + (h % 24);
    const gy = sy + 14 + ((h >>> 5) % 22);
    ctx.fillStyle = '#53723B';
    ctx.fillRect(gx, gy - 6, 2, 6);
    ctx.fillRect(gx + 3, gy - 4, 2, 5);
    ctx.fillRect(gx - 3, gy - 3, 2, 4)

    if(sub < 36) {
        const fx = sx + 22 + ((h >>> 7) % 16);
        const fy = sy + 12 + ((h >>> 9) % 22);
        ctx.fillStyle = '#4A6934';
        ctx.fillRect(fx, fy + 2, 2, 3);
        ctx.fillStyle = sub < 12? '#F25C7A': sub < 24? '#FFF3D1': '#F6C65B';
        ctx.fillRect(fx - 1, fy, 4, 3);
    }
}

function drawWaterCell(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    cx: number,
    cy: number,
    seed: number
) {
    const h = hash2D(cx, cy, seed + 8191);
    const sub = h % 100;

    ctx.fillStyle = '#4A9BA8';
    ctx.fillRect(sx, sy, CELL_SIZE + 0.6, CELL_SIZE + 0.6);
    ctx.fillStyle = '#3F8B99';
    ctx.fillRect(sx + 4, sy + 4, CELL_SIZE - 8, CELL_SIZE -8);

    if (sub < 18) {
        const lx = sx + 18 + (h % 14);
        const ly = sy + 18 + ((h >>> 4) % 14);

        ctx.fillStyle = '#4E8F56';
        ctx.beginPath();
        ctx.arc(lx, ly, 6.5, 0.25, Math.PI * 2 - 0.25);
        ctx.lineTo(lx, ly);
        ctx.closePath();
        ctx.fill();
    }
}

// offscreen 8x8 chucks

const TERRAIN_CHUCK_TILES = 8;
const TERRAIN_CHUCK_PX = TERRAIN_CHUCK_TILES * CELL_SIZE;
const TERRAIN_CHUCK_CACHE_LIMIT = 48;

let terrainChuckKey = '';
const terrainChuckCache = new Map<string, HTMLCanvasElement>();

function getTerrainChuckCanvas(
    chunkX: number,
    chunkY: number,
    theme: ArenaTheme,
    mapId: MapId,
    seed: number
): HTMLCanvasElement {
    const modeKey = `${seed}|${mapId}|${theme.name}`;

    if(terrainChuckKey !== modeKey) {
        terrainChuckKey = modeKey;
        terrainChuckCache.clear();
    }

    const key = `${chunkX},${chunkY}`;
    const cached = terrainChuckCache.get(key);

    if(cached) return cached;

    const canvas = document.createElement('canvas');
    canvas.width = TERRAIN_CHUCK_PX;
    canvas.height = TERRAIN_CHUCK_PX;

    const cctx = canvas.getContext('2d')!;
    cctx.imageSmoothingEnabled = false;

    const baseCx = chunkX * TERRAIN_CHUCK_TILES;
    const baseCy = chunkY * TERRAIN_CHUCK_TILES;
    const pad = TERRAIN_CHUCK_PX;

    const grid: TerrainBiome[][] = new Array(pad);
    // pre saample 10x10 biome
    for (let r = 0; r < pad; r++) {
        const cy = baseCy - 1 + r;
        const row = new Array<TerrainBiome>(pad);
        for(let c = 0; c < pad; c++) {
            row[c] = sampleBiome(baseCx - 1 + c, cy, seed);
        }
        grid[r] = row;
    }

    //bake into 8x8
    for(let r = 0; r < TERRAIN_CHUCK_TILES; r++) {
        const cy = baseCy + r;
        const sy = r * CELL_SIZE;
        for(let c = 0; c < TERRAIN_CHUCK_TILES; c++) {
            const cx = baseCx + c;
            const sx = c * CELL_SIZE;
            const biome = grid[r + 1][c + 1];

            if (biome === 'plaza') {
                drawPlazaCell(cctx, sx, sy, cx, cy, theme, seed);
            } else if (biome === 'sand'){
                drawSandCell(cctx, sx, sy, cx, cy, seed);
            } else if (biome === 'grass') {
                drawGrassCell(cctx, sx, sy, cx, cy, seed);
            } else {
                drawWaterCell(cctx, sx, sy, cx, cy, seed);
            }

            drawElevtionEdges(
                cctx, sx, sy, biome,
                grid[r][c + 1],
                grid[r + 2][c + 1],
                grid[r + 1][c],
                grid[r + 1][c + 2]
            );
        }
    }

    if (terrainChuckCache.size >= TERRAIN_CHUCK_CACHE_LIMIT) {
        const oldest = terrainChuckCache.keys().next().value;

        if (oldest !== undefined)
            terrainChuckCache.delete(oldest)
    }

    terrainChuckCache.set(key, canvas);
    return canvas
}

export function drawTerrainLayer(
    ctx: CanvasRenderingContext2D,
    theme: ArenaTheme,
    mapId: MapId,
    seed:number,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number
) {
    const startChX = Math.floor(camX / TERRAIN_CHUCK_PX);
    const endChX = Math.floor((camX + viewW) / TERRAIN_CHUCK_PX);

    const startChY = Math.floor(camY / TERRAIN_CHUCK_PX);
    const endChY = Math.floor((camY + viewH) / TERRAIN_CHUCK_PX);

    for(let chy = startChY; chy <= endChY; chy++) {
        const sy = Math.round(chy * TERRAIN_CHUCK_PX - camY);
        for (let chx = startChX; chx <= endChX; chx++) {
            const sx = Math.round(chx * TERRAIN_CHUCK_PX - camX);
            const chunk = getTerrainChuckCanvas(chx, chy, theme, mapId, seed);
            ctx.drawImage(chunk, sx, sy);
        }
    }
}