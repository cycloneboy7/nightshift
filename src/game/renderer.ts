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
    probePos?: { x: number, y: number, r: number};
}

interface SortEntry {
    kind: 'obs' | 'probe';
    y: number;
    obs?: TerrainObstacle;
}

const sortQueue: SortEntry[] = [];

export function renderFrame(ctx: CanvasRenderingContext2D, state: RenderState) {
    const viewW = state.viewWidth ?? VIEW_WIDTH;
    const viewH = state.viewHeight ?? VIEW_HEIGHT;

    ctx.save();

    drawTerrainLayer(ctx, state.theme, state.mapId, state.terrainSeed, state.camX,
        state.camY, viewW, viewH
    );

    sortQueue.length = 0;
    const obstacleRadius = Math.max(700, Math.hypot(viewW, viewH) * 0.56);
    const obstacles = getNearbyObstacles(
        state.camX + viewW / 2,
        state.camY + viewH / 2,
        state.terrainSeed,
        state.mapId,
        obstacleRadius,
        undefined,
        state.brokenObstacles
    );

    const cullLeft = state.camX - 96;
    const cullRight = state.camX + viewW + 96;
    const cullTop = state.camY - 96;
    const cullBottom = state.camY + viewH + 128;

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
            drawTerrainObstacle(ctx, it.obs, state.mapId, state.camX, state.camY, state.worldTime);
        } else if (it.kind === 'probe' && state.probePos) {
            const px = state.probePos.x - state.camX;
            const py = state.probePos.y - state.camY;

            ctx.fillStyle = '#E8486B';
            ctx.strokeStyle = '#2B131E';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(px, py, state.probePos.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }
    }
    ctx.restore();
}