import { write } from "fs";
import { 
    ARENA_THEMES,
    CHARACTERS,
    DASH_COOLDOWN, 
    DASH_DURATION, 
    DASH_SPEED, 
    GLADIATOR_ANIMS,
    GLADIATOR_BASE_SCALE,
    MAX_ENEMIES,
    PLAYER_BASE_SPEED, 
    PLAYER_RADIUS, 
    SPRITE_PATHS, 
    VIEW_HEIGHT, 
    VIEW_WIDTH
} from "./constants";
import { renderFrame } from "./renderer";
import { resolveTerrainCollision, getNearbyObstacles, sampleBiomeAtWorld } from "./terrain";
import { CharacterId, Enemy, EnemyKind, PlayerState, SpriteAssets } from "./types";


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
    private nextId = 1;
    private enemies: Enemy[] = [];
    private spawnTimer = 0.6;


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


    private makeEnemy(kind: EnemyKind, x: number, y: number): Enemy {
        const isSprint = kind === 'sprinter';
        const isArcher = kind === 'archer';
        const maxHp = isArcher ? 28 : isSprint ? 18 : 32;
        const speed = isArcher ? 112 : isSprint ? 172 : 128;

        return {
            id: this.nextId++,
            kind,
            x, y,
            vx: 0, vy: 0,
            facing: x> this.player.x ? -1 : 1,
            hp: maxHp,
            speed,
            radius: isSprint ? 15:19,
            scale: isSprint ? GLADIATOR_BASE_SCALE * 0.86 : GLADIATOR_BASE_SCALE,
            damage: isSprint ? 14 : isArcher ? 16 : 18,
            xpValue: isArcher ? 3 : isSprint ? 2 : 1,
            animState: 'walk',
            animFrame: Math.floor(Math.random() * 6),
            animTimer: 0,
            hitFlash: 0,
            slowTimer: 0,
            knockX: 0,
            knockY: 0,
            actionState: 'chase',
            actionTimer: 0,
            aimAngle: 0,
            chargeDirX: 1,
            chargeDirY: 0,
            attackCooldown: isArcher ? 2.0 + Math.random() : 0,
            attackPhase: 0,
            dying: false,
            deathTimer: 0,
            blushIntensity: 0,
            speechText: null,
            speechTimer: 0,
            maxHp
        }
    }

    public spawnEnemyOnRing(kind: EnemyKind) {
        if (this.enemies.length >= MAX_ENEMIES) return;
        const angle = Math.random() * Math.PI * 2;
        const pad = 42 + Math.random() * 48;
        const rx = Math.min(460, this.viewWidth * 0.44) + pad;
        const ry = Math.min(390, this.viewHeight * 0.44) + pad;

        const x = this.player.x + Math.cos(angle) * rx;
        const y = this.player.y + Math.sin(angle) * ry;
        this.enemies.push(this.makeEnemy(kind, x, y));
    }

    public stepEnemyAnim(e: Enemy, dt: number) {
        const anim = GLADIATOR_ANIMS[e.animState];
        e.animTimer += dt;
        const frameDur = 1 / anim.fps;
        while (e.animTimer >= frameDur) {
            e.animTimer -= frameDur;
            if(e.animFrame < anim.frames - 1) e.animFrame++;
            else if (anim.loop) e.animFrame = 0;
        }
    }

    public updateEnemies(dt: number) {
        const enemies = this.enemies;
        const len = enemies.length;
        if (len === 0) return;

        const frameObstacles = getNearbyObstacles(
            this.player.x,
            this.player.y,
            this.terrainSeed,
            'colosseum',
            820, 
            undefined,
            this.brokenObstacles
        )
        const obsCount = frameObstacles.length;
        const px = this.player.x;
        const py = this.player.y;

        let writeIdx = 0;
        for (let i = 0; i < len; i++) {
            const e = enemies[i];
            if (e.dying) {
                e.deathTimer -= dt;
                this.stepEnemyAnim(e, dt);
                if (e.deathTimer > 0) enemies[writeIdx++] = e;
                continue;
            }

            if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
            if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);
            if (e.speechTimer > 0) e.speechTimer = Math.max(0, e.speechTimer - dt);

            const inWater = sampleBiomeAtWorld(e.x, e.y, this.terrainSeed) === 'water';
            const waterSlow = inWater ? 0.74 : 1.0;
            const slowMult = (e.slowTimer > 0 ? 0.62:1.0) * waterSlow;

            const dx = px - e.x;
            const dy = py - e.y;
            const dist = Math.hypot(dx, dy) || 1;
            e.facing = dx >= 0 ? 1 : -1;

            e.vx = (dx / dist) * e.speed * slowMult + e.knockX;
            e.vy = (dy / dist) * e.speed * slowMult + e.knockY;
            e.x += e.vx * dt;
            e.y += e.vy * dt;

            e.knockX *= 0.85;
            e.knockY *= 0.85;

            // swarn separation
            const sepLimit = Math.min(len, i+ 12);
            for ( let j = i + 1; j < sepLimit; j++) {
                const other = enemies[j];
                if (other.dying) continue;
                const sx = e.x - other.x;
                const sy = e.y - other.y;
                const minR = e.radius + other.radius;
                const sdSq = sx * sx + sy * sy;

                if (sdSq <= 0.01) { 
                    e.x += 0.5;
                    other.x -= 0.5;
                } else if (sdSq < minR * minR){
                    const sd = Math.sqrt(sdSq);
                    const push = ((minR - sd) * Math.min(0.45, 14 * dt)) / sd;
                    e.x += sx * push;
                    e.y += sy * push;
                    other.x -= sx * push;
                    other.y  -= sy * push;
                }
            }

            // collision agnist obstcles
            for (let o = 0; o < obsCount; o++) {
                const obs = frameObstacles[o];
                const odx = e.x - obs.x;
                const ody = e.y - obs.y;
                const minDist = obs.r + e.radius;
                const distSq = odx * odx + ody * ody;
                if(distSq < minDist * minDist) {
                    if (distSq < 0.001) {
                        e.x = obs.x + minDist;
                    } else {
                        const dObs = Math.sqrt(distSq);
                        const push = (minDist - dObs) / dObs;
                        e.x += odx * push;
                        e.y += ody * push;
                    }
                }
            }

            //no despawn - trailing

            if (e.kind !== 'megaboss' && dist > 680) {
                const flankAngle = Math.atan2(py - e.y, px - e.x) + (Math.random() - 0.5) * 0.9;
                e.x = px + Math.cos(flankAngle) * 390;
                e.y = py + Math.sin(flankAngle) * 320;
            }

            this.stepEnemyAnim(e, dt);
            enemies[writeIdx++] = e;
        }
        enemies.length = writeIdx;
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


        //enemeies spawn

        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0 && this.enemies.length < 18) {
            this.spawnTimer = 0.9;
            this.spawnEnemyOnRing('gladiator');
        }
        this.updateEnemies(dt);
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
            eneimes: this.enemies,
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