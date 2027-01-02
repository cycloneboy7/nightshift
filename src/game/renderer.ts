import { PLAYER_DRAW_SCALE, VIEW_HEIGHT , VIEW_WIDTH, GLADIATOR_ANIMS, GLADIATOR_CELL_SIZE, GLADIATOR_BASE_SCALE } from './constants';
import {
  TerrainObstacle,
  drawTerrainLayer,
  drawTerrainObstacle,
  getNearbyObstacles,
} from './terrain';
import { ArenaTheme, CharacterId, Enemy, MapId, PlayerState, SpriteAssets } from './types';

export interface RenderState {
    theme: ArenaTheme;
    mapId: MapId;
    terrainSeed: number;
    brokenObstacles: Set<string>;
    viewWidth?: number;
    viewHeight?: number;
    showPlayer?:  boolean;
    character: CharacterId; 
    camX: number;
    camY: number;
    worldTime: number;
    player: PlayerState;
    shakeX?: number;
    shakeY?: number;
    flashAlpha?: number;

    eneimes: Enemy[];
    sprites: SpriteAssets;
}

const glowSpriteCache = new Map<string, HTMLCanvasElement>();

export function getGlowSprite(
    key: string,
    inner: string,
    outer =  'rgba(0,0,0,0)'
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

function drawPlayer(
    ctx: CanvasRenderingContext2D,
    player: PlayerState,
    _character: CharacterId,
    camX: number,
    camY: number,
    sprites: SpriteAssets,
    worldTime: number
) {
    const sx = player.x - camX;
    const sy = player.y - camY;

    ctx.save();

    const isBlinking = player.invulnTimer > 0 && player.dashTimer <= 0 &&
        player.sheildTimer <= 0 && Math.floor(worldTime * 18) % 2 === 0;
    
    if (isBlinking) ctx.globalAlpha = 0.45;


    //shadow 
    ctx.fillStyle = 'rgba(34, 16, 26, 0.28)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 5, 16, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    if (player.frenzyTimer > 0) {
        const p = 0.5 + 0.5 * Math.sin(worldTime * 16);
        ctx.strokeStyle = `rgba(245, 196, 94, ${0.65 + p * 0.35})`;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.ellipse(sx, sy + 2, 26 + p * 5, 12 + p * 3, 0, 0, Math.PI * 2);
        ctx.stroke();
    }

    if (player.sheildTimer > 0) {
        const p = 0.5 + 0.5 * Math.sin(worldTime * 10);
        ctx.fillStyle = `rgba(255, 226, 138, ${0.14 + p * 0.08})`;
        ctx.strokeStyle = `rgba(255, 226, 138, ${0.72 + p * 0.24})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(sx, sy - 20, 31, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    }

    const bob = player.dashTimer > 0? -4 : Math.sin(player.wingPhase * 2) * 3;
    const drawX = sx;
    const drawY = sy + bob;

    // wings
    const flap = Math.sin(player.wingPhase * 3.1) * 5;
    ctx.save();
    ctx.translate(drawX, drawY - 20);
    for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.translate(7, -2);
        ctx.rotate(-0.18 + flap * 0.045);
        ctx.fillStyle = '#2B131E';
        ctx.fillRect(0, -10, 18, 10);
        ctx.fillRect(4, -2, 12, 7);
        ctx.fillStyle = player.dashTimer > 0 || player.frenzyTimer > 0? '#FFE6A8' : '#FFF9F0';
        ctx.fillRect(2, -8, 14, 6);
        ctx.fillRect(5, -1, 9, 4);
        ctx.fillStyle = '#F6C2C7';
        ctx.fillRect(3, -4, 10, 2.5);
        ctx.restore();
    }
    ctx.restore();

    // body
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const w = 16 * PLAYER_DRAW_SCALE;
    const h = 16 * PLAYER_DRAW_SCALE;

    ctx.translate(drawX, drawY);

    if(player.facing === -1) ctx.scale(-1, 1);
    if (player.dashTimer > 0) ctx.rotate(0.18);
    else if (player.recoilTimer > 0) ctx.rotate(-0.08);

    if (sprites.player) {
        ctx.drawImage(sprites.player, -w * 0.45, -h + 5, w, h);
    } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-13, -34, 26, 34);
    }

    if (player.hitFlash > 0) {
        ctx.fillStyle = `rgba(255, 80, 110, ${Math.min(0.6, player.hitFlash * 2.5)})`;
        ctx.fillRect(-16, -h + 6, 32, h - 6);
    }
    ctx.restore();

    // golden crown floating

    ctx.strokeStyle = '#F5C45E';
    ctx.lineWidth = 2.4; 
    ctx.beginPath();
    ctx.ellipse(drawX, drawY - 44 + Math.sin(worldTime * 5) * 1.4, 10, 3.2, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Bow

    ctx.save();
    ctx.translate(drawX, drawY - 20);
    ctx.rotate(player.aimAngle);
    ctx.strokeStyle = '#3B1823';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(9, 0, 14, -1.05, 1.05);
    ctx.stroke();
    ctx.strokeStyle = player.frenzyTimer > 0? '#FFE28A':'#E8B85F';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(9, 0, 14, -1.0, 1.0);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
}   

function drawEnemy(
    ctx: CanvasRenderingContext2D,
    e: Enemy,
    camX: number,
    camY: number,
    sprites: SpriteAssets,
    _worldTime: number,
    viewW: number,
    viewH: number
) {
    const sx = e.x - camX;
    const sy = e.y - camY;

    if (sx < -120 || sx > viewW + 120 || sy < -140 || sy > viewH + 120) return;

    ctx.save();
    if (e.dying) {
        ctx.globalAlpha = Math.max(0, e.deathTimer / 0.45);
    }

    const sizeScale = e.scale / 2.55;
    ctx.fillStyle = 'rgba(34, 16, 26, 0.30)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 5, 19 * sizeScale, 7.5 * sizeScale, 0, 0, Math.PI * 2);
    ctx.fill();

    const w = GLADIATOR_CELL_SIZE * e.scale;
    const h = GLADIATOR_CELL_SIZE * e.scale;
    const anim = GLADIATOR_ANIMS[e.animState];
    const frame = Math.min(Math.max(0, e.animFrame), anim.frames - 1);
    const sheet = e.facing === -1? sprites.gladiatorLeft : sprites.gladiatorRight;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(sx, sy);
    if (e.hitFlash > 0) ctx.scale(1.07, 0.94);

    if (sheet) {
        ctx.drawImage(
            sheet,
            frame * GLADIATOR_CELL_SIZE,
            anim.row * GLADIATOR_CELL_SIZE,
            GLADIATOR_CELL_SIZE,
            GLADIATOR_CELL_SIZE,
            -w / 2,
            -h + 7,
            w,
            h
        );
    } else {
        ctx.fillStyle = '#E8B894';
        ctx.fillRect(-18 * sizeScale, -54 * sizeScale, 36 * sizeScale, 54 * sizeScale);
    }

    if (e.hitFlash > 0) {
        ctx.fillStyle = `rgba(255, 210, 224, ${Math.min(0.52, e.hitFlash * 3.0)})`;
        ctx.beginPath();
        ctx.ellipse(0, -h * 0.42, 22 * sizeScale, 26 * sizeScale, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();

    ctx.restore();
}


interface SortEntry {
    kind: 'obs' | 'enemy' |'player';
    y: number;
    obs?: TerrainObstacle;
    enemy?: Enemy;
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

    for(let i = 0; i < state.eneimes.length; i++) {
        const enemy = state.eneimes[i];
        if (enemy.x < cullLeft || enemy.x > cullRight || enemy.y < cullTop || enemy.y > cullBottom) continue;
        sortQueue.push({kind: 'enemy', y: enemy.y, enemy});
    }

    if (state.showPlayer !== false) {
        sortQueue.push({kind: 'player', y: state.player.y});
    }

    sortQueue.sort((a,b) => a.y - b.y);

    for(let i = 0; i < sortQueue.length; i++) {
        const it = sortQueue[i];
        if(it.kind === 'obs' && it.obs) {
            drawTerrainObstacle(ctx, it.obs, state.mapId, cx, cy, state.worldTime);
        } else if (it.kind === 'player') {
            drawPlayer(ctx, state.player, state.character, cx, cy, state.sprites, state.worldTime);
        } else if (it.kind === 'enemy' && it.enemy) {
            drawEnemy(ctx, it.enemy, cx, cy, state.sprites, state.worldTime, viewW, viewH);
        }
    }

    if (!cachedVigGrad || cachedVigW !== viewW || cachedVigH !== viewH || cachedVigColor !== state.theme.vignette) {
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