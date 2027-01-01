import { 
    ARENA_THEMES,
    CHARACTERS,
    DASH_COOLDOWN, 
    DASH_DURATION, 
    DASH_SPEED, 
    PLAYER_BASE_SPEED, 
    PLAYER_RADIUS, 
    SPRITE_PATHS, 
    VIEW_HEIGHT, 
    VIEW_WIDTH
} from "./constants";
import { renderFrame } from "./renderer";
import { resolveTerrainCollision, getNearbyObstacles } from "./terrain";
import { CharacterId, PlayerState, SpriteAssets } from "./types";


export class ArenaEndlessEngine {
    private canvas: HTMLCanvasElement;
    private ctx: CanvasRenderingContext2D;
    private rafId: number | null = null;
    private lastTs = 0;

    private viewWidth = VIEW_WIDTH;
    private viewHeight = VIEW_HEIGHT;
    private camX = -VIEW_WIDTH / 2;
    private camY = -VIEW_HEIGHT / 2;
    private worldTime = 0;
    private terrainSeed = 12345;

    private brokenObstacles = new Set<string>();

    private shakeIntensity = 0;
    private flashAlpha = 0;

    private character: CharacterId = 'chery';
    private player: PlayerState;
    private sprites: SpriteAssets = {
        gladiatorLeft: null,
        gladiatorRight: null,
        player: null,
        loaded: false
    }

    private keys = new Set<string>();
    private pointerNormX = 0.5;
    private pointerNormY = 0.5;
    private pointerActive = false;
    private manualAimDown = false;
    private mobileMoveX = 0;
    private mobileMoveY = 0;


    constructor(canvas: HTMLCanvasElement) {
        this.canvas = canvas;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error("Could nt initialize 2D context");
        this.ctx = ctx;

        this.player = this.createPlayer();
        this.loadSprites();
    }

    private loadSprites() {
        const loadImg = (src: string): Promise<HTMLImageElement | null> =>
            new Promise((resolve) => {
                const img = new Image();
                img.onload = () => resolve(img);
                img.onerror = () => resolve(null);
                img.src = src;
            })
        Promise.all([
            loadImg(SPRITE_PATHS.gladiatorRight),
            loadImg(SPRITE_PATHS.gladiatorLeft),
            loadImg(SPRITE_PATHS.player)
        ]).then(([right, left, player]) => {
            this.sprites = {
                gladiatorRight: right,
                gladiatorLeft: left,
                player, loaded: true
            }
        })
    }

    private createPlayer(): PlayerState {
        const maxHp = 100 + CHARACTERS[this.character].bonusHp;
        return {
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            facing: 1,
            aimAngle: 0,
            hp: maxHp,
            level: 1,
            xp: 0,
            xpToNext: 10,
            invulnTimer: 0,
            dashTimer: 0,
            dashCooldown: 0,
            dashDirX: 1,
            dashDirY: 0,
            frenzyTimer: 0,
            frenzyMax: 8.5,
            sheildTimer: 0,
            shieldMax: 3.0,
            wingPhase: 0,
            recoilTimer: 0,
            hitFlash: 0,
            serviceRegenTimer: 22,
            hubCooldown: 0,
            maxHp,
        }
    }

    public setCharacter(c: CharacterId) {
        this.character = c;
        const cfg = CHARACTERS[c];
        const targetMax = 100 + cfg.bonusHp;
        this.player.maxHp = targetMax;
        this.player.hp = Math.min(this.player.hp , targetMax)
    }

    private getMoveSpeed(): number {
        return PLAYER_BASE_SPEED * CHARACTERS[this.character].speedMult;
    }

    private getBaseDamageMult(): number {
        return CHARACTERS[this.character].damageMult;
    }

    public start() {
        if (this.rafId !== null) return;
        this.lastTs = performance.now();

        const tick = (ts: number) => {
            const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));

            this.lastTs = ts;
            this.update(dt);
            this.draw();
            this.rafId = requestAnimationFrame(tick);
        }
        this.rafId = requestAnimationFrame(tick);
    }

    public destroy() {
        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId)
            this.rafId = null;
        }
    }

    private syncViewportFromCanvas() {
        const rect = this.canvas.getBoundingClientRect();

        if (rect.width <= 0 || rect.height <= 0) return;
        const aspect = rect.width / rect.height;
        let vw = VIEW_WIDTH;
        let vh = VIEW_HEIGHT;

        if (aspect >= 1) {
            vh = VIEW_HEIGHT;
            vw = Math.max(540, Math.min(1260, Math.round(VIEW_HEIGHT * aspect)));
        } else {
            vw = 480;
            vh = Math.max(480, Math.min(1180, Math.round(vw / aspect)));
        }

        if (vw !== this.viewWidth || vh !== this.viewHeight) {
            const centerX = this.camX + this.viewWidth / 2;
            const centerY = this.camY + this.viewHeight / 2;

            this.viewWidth = vw;
            this.viewHeight = vh;

            this.camX = centerX - vw / 2;
            this.camY = centerY - vh / 2;
        }
    }

    private update(dt: number) {
        this.worldTime += dt;

        if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.8);
        if (this.shakeIntensity > 0) this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 28);

       
        const p = this.player;
        p.invulnTimer = Math.max(0, p.invulnTimer - dt)
        p.dashCooldown = Math.max(0, p.dashCooldown - dt);
        p.recoilTimer = Math.max(0, p.recoilTimer - dt);
        p.hitFlash = Math.max(0, p.hitFlash - dt);
        p.frenzyTimer = Math.max(0, p.frenzyTimer - dt);
        p.sheildTimer = Math.max(0, p.sheildTimer - dt);
        p.hubCooldown = Math.max(0, p.hubCooldown - dt);

        let mx = this.mobileMoveX;
        let my = this.mobileMoveY;

        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;

        const len = Math.hypot(mx, my);
        if (len > 0) {
            mx /= Math.max(1, len);
            my /= Math.max(1, len);
        }

        if (p.dashTimer > 0) {
            p.dashTimer = Math.max(0, p.dashTimer - dt);
            p.vx = p.dashDirX * DASH_SPEED;
            p.vy = p.dashDirY * DASH_SPEED;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            this.tryBreakPropsInRadius(p.x, p.y, 44)
        } else {
            const moveSpeed = this.getMoveSpeed();
            p.vx = mx * moveSpeed;
            p.vy = my * moveSpeed;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
        }

        //Collisons aganist nearby props
        const resolved = resolveTerrainCollision(
            p.x,
            p.y,
            PLAYER_RADIUS,
            this.terrainSeed,
            'colosseum',
            undefined,
            this.brokenObstacles
        )
        p.x = resolved.x;
        p.y = resolved.y;

        // physics of wings and aiming

        const moving = Math.hypot(p.vx, p.vy) > 10;
        p.wingPhase += dt * (p.dashTimer > 0 ? 8 : moving ? 5.2: 2.6);

        if(this.pointerActive) {
            const pointerWorldX = this.camX + this.pointerNormX * this.viewWidth;
            const pointerWorldY = this.camY + this.pointerNormY * this.viewHeight;

            p.aimAngle = Math.atan2(pointerWorldY - (p.y - 20), pointerWorldX - p.x);

            if(this.manualAimDown || (mx === 0 && p.dashTimer <= 0)) {
                p.facing = Math.cos(p.aimAngle) >= 0 ? 1 : -1;
            } else if (p.dashTimer > 0 && Math.abs(p.dashDirX) > 0.05) {
                p.facing = p.dashTimer >= 0? 1 : -1;
            } else if (mx !== 0) {
                p.facing = mx > 0 ? 1 : -1;
            }
        } else if (mx !== 0 || my !== 0) {
            p.aimAngle = Math.atan2(my, mx);
            if (mx !== 0) p.facing = mx > 0 ? 1: -1;
        }

        // camera player link

        this.camX += (p.x - this.viewWidth / 2 - this.camX) * Math.min(1, dt * 10);
        this.camY += (p.y - this.viewHeight / 2 - this.camY) * Math.min(1, dt * 10);

    }

    private draw() {
        this.syncViewportFromCanvas()
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const targetW = Math.round(this.viewWidth * dpr);
        const targetH = Math.round(this.viewHeight * dpr);

        if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
            this.canvas.width = targetW;
            this.canvas.height = targetH;
        }

        const ctx = this.ctx;
        ctx.save()
        ctx.scale(dpr, dpr)
        ctx.imageSmoothingEnabled = false;

        const shakeX = this.shakeIntensity > 0 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;
        const shakeY = this.shakeIntensity > 0 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;

        renderFrame(ctx, {
            theme: ARENA_THEMES[0],
            mapId: 'colosseum',
            terrainSeed: this.terrainSeed,
            brokenObstacles: this.brokenObstacles,
            viewWidth: this.viewWidth,
            viewHeight: this.viewHeight,
            showPlayer: true,
            character: this.character,
            camX: this.camX,
            camY: this.camY,
            worldTime: this.worldTime,
            player: this.player,
            sprites: this.sprites,
            shakeX,
            shakeY,
            flashAlpha: this.flashAlpha,
        })
        ctx.restore();
    }

    // Controls

    public handleKeyDown(code: string) {
        this.keys.add(code);
        if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
            this.tryDash();
        }
    }

    public handleKeyUp(code: string) {
        this.keys.delete(code);
    }

    public handlePointerMove(normX: number, normY: number) {
        this.pointerNormX = normX;
        this.pointerNormY = normY;
        this.pointerActive = true;
    }

    public handlePointerDown(button: number) {
        if (button === 2) this.tryDash();
        else this.manualAimDown = true;
    }

    public handlePointerUp(button: number) {
        if (button !== 2) this.manualAimDown = false;
    }

    public handleBlur() {
        this.keys.clear();
        this.manualAimDown = false;
        this.mobileMoveX = 0; 
        this.mobileMoveY = 0;
    }

    public setMobileMove(x: number, y: number) {
        this.mobileMoveX = x;
        this.mobileMoveY = y;
    }
    // dageing attacks / dash
    private tryDash() {
        const p = this.player;
        if (p.dashCooldown > 0 || p.dashTimer > 0) return;

        let dx = this.mobileMoveX;
        let dy = this.mobileMoveY;

        if(this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
        if(this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
        if(this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
        if(this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;

        if (dx === 0 && dy === 0) {
            dx = Math.cos(p.aimAngle);
            dy = Math.sin(p.aimAngle);
        }

        const len = Math.hypot(dx, dy) || 1;
        p.dashDirX = dx / len;
        p.dashDirY = dy / len;
        p.dashTimer = DASH_DURATION;
        p.dashCooldown = DASH_COOLDOWN;
        p.invulnTimer = Math.max(p.invulnTimer, DASH_DURATION + 0.12);
        this.shakeIntensity = Math.max(this.shakeIntensity, 2.5);
    }

    public triggerMobileDash() {
        this.tryDash();
    }

    private tryBreakPropsInRadius(x: number, y: number, radius: number): boolean {
        const nearby = getNearbyObstacles(
            x, y,
            this.terrainSeed,
            'colosseum',
            radius + 36,
            undefined,
            this.brokenObstacles
        )

        let brokeAny = false;
        for (const obs of nearby) {
            if (!obs.breakable) continue;
            if (Math.hypot(obs.x - x, obs.y - y) > radius + obs.r) continue;
            this.brokenObstacles.add(obs.id)
            brokeAny = true;
        }
        if (brokeAny) {
            this.shakeIntensity = Math.max(this.shakeIntensity, 4.5);
        }
        return brokeAny;
    }
}