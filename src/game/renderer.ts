import { VIEW_HEIGHT, VIEW_WIDTH } from './constants';
import {
  TerrainObstacle,
  drawTerrainLayer,
  drawTerrainObstacle,
  getNearbyObstacles,
} from './terrain';
import { ArenaTheme, MapId } from './types';

export interface RenderState {
    theme: ArenaTheme;
    mapId: MapId;
    terrainSeed: number;
    brokenObstacles: Set<string>;
    viewWidth?: number;
    viewHeight?: number;
    camX: number;
    camY: number;
    worldTime: number;
    shakeX?: number;
    shakeY?: number;
    flashAlpha?: number,
    probePos?: { x: number, y: number, r: number};
}

const glowSpriteCache = new Map<string, HTMLCanvasElement>();

export function getGlowSprite(
    key: string,
    inner: string,
    outer: 'rgba(0,0,0,0)'
): HTMLCanvasElement {
    const existing = glowSpriteCache.get(key);
    if (existing) return existing;

    const size = 64;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;

    const gctx = c.getContext('2d')!;
    const half = size / 2;
    const grad = gctx.createRadialGradient(half, half, 2, half, half,half);

    grad.addColorStop(0, inner);
    grad.addColorStop(1, outer);
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, size, size)

    glowSpriteCache.set(key, c);
    return c;
}

interface SortEntry {
    kind: 'obs' | 'probe';
    y: number;
    obs?: TerrainObstacle;
}

const sortQueue: SortEntry[] = [];
let cachedVigW = 0;
let cachedVigH = 0;
let cachedVigColor = '';
let cachedVigGrad: CanvasGradient | null = null;

export function renderFrame(ctx: CanvasRenderingContext2D, state: RenderState) {
    const viewW = state.viewWidth ?? VIEW_WIDTH;
    const viewH = state.viewHeight ?? VIEW_HEIGHT;
    const cx = state.camX - (state.shakeX ?? 0);
    const cy = state.camY - (state.shakeY ?? 0);

    ctx.save();

    drawTerrainLayer(ctx, state.theme, state.mapId, state.terrainSeed, cx, cy,
        viewW, viewH, state.worldTime
    );

    sortQueue.length = 0;
    const obstacleRadius = Math.max(700, Math.hypot(viewW, viewH) * 0.56);
    const obstacles = getNearbyObstacles(
        cx + viewW / 2,
        cy + viewH / 2,
        state.terrainSeed,
        state.mapId,
        obstacleRadius,
        undefined,
        state.brokenObstacles
    );

    const cullLeft = cx - 96;
    const cullRight = cx + viewW + 96;
    const cullTop = cy - 96;
    const cullBottom = cy + viewH + 128;

    for(let i = 0; i < obstacles.length; i++) {
        const obs = obstacles[i];
        if (obs.x < cullLeft || obs.x > cullRight || obs.y < cullTop || obs.y > cullBottom) continue;
        sortQueue.push({kind: 'obs', y: obs.y, obs});
    }

    if (state.probePos) {
        sortQueue.push({kind: 'probe', y: state.probePos.y});
    }

    sortQueue.sort((a,b) => a.y - b.y);

    for(let i = 0; i < sortQueue.length; i++) {
        const it = sortQueue[i];
        if(it.kind === 'obs' && it.obs) {
            drawTerrainObstacle(ctx, it.obs, state.mapId, cx, cy, state.worldTime);
        } else if (it.kind === 'probe' && state.probePos) {
            const px = state.probePos.x - cx;
            const py = state.probePos.y - cy;

            ctx.fillStyle = '#E8486B';
            ctx.strokeStyle = '#2B131E';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(px, py, state.probePos.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }
    }

    if (!cachedVigGrad || cachedVigW !== viewH || cachedVigH !== viewH || cachedVigColor !== state.theme.vignette) {
        cachedVigW = viewW;
        cachedVigH = viewH;
        cachedVigColor = state.theme.vignette;

        const g = ctx.createRadialGradient(
            viewW / 2, viewH / 2,
            Math.min(viewW, viewH) * 0.36,
            viewW / 2, viewH / 2,
            Math.max(viewW, viewH) * 0.64
        );

        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, state.theme.vignette);
        cachedVigGrad = g;
    }

    ctx.fillStyle = cachedVigGrad;
    ctx.fillRect(0,0, viewW, viewH);

    if (state.flashAlpha && state.flashAlpha > 0) {
        ctx.fillStyle = `rgba(255, 245, 232, ${Math.min(1, state.flashAlpha)})`;
        ctx.fillRect(0,0, viewW, viewH);
    }
    ctx.restore();
}