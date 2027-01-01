
import { ARENA_THEMES, VIEW_HEIGHT, VIEW_WIDTH } from "./constants";
import { renderFrame } from "./renderer";
import { resolveTerrainCollision } from "./terrain";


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
    private probe = { x: 0, y:0, r:13};

    private shakeIntensity = 0;
    private flashAlpha = 0;

    constructor(canvas: HTMLCanvasElement) {
        this.canvas = canvas;
        const ctx = canvas.getContext('2d');
        if(!ctx) throw new Error("Could nt initialize 2D context");
        this.ctx = ctx;
    }

    public start() {
        if(this.rafId !== null) return;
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

        if(rect.width <= 0 || rect.height <= 0) return;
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

        const rawX = Math.cos(this.worldTime * 0.35) * 408;
        const rawY = Math.sin(this.worldTime * 0.35) * 320;
        const resolved = resolveTerrainCollision(rawX, rawY, 
            this.probe.r,
            this.terrainSeed,
            'colosseum',
            undefined,
            this.brokenObstacles
        );
        this.probe.x = resolved.x;
        this.probe.y = resolved.y;

        this.camX += (this.probe.x - this.viewWidth / 2 - this.camX) * Math.min(1, dt * 10);
        this.camY += (this.probe.y - this.viewHeight / 2 - this.camY) * Math.min(1, dt * 10);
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

        const shakeX = this.shakeIntensity > 0? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;
        const shakeY = this.shakeIntensity > 0? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;

        renderFrame(ctx, {
            theme: ARENA_THEMES[0],
            mapId: 'colosseum',
            terrainSeed: this.terrainSeed,
            brokenObstacles: this.brokenObstacles,
            viewWidth: this.viewWidth,
            viewHeight: this.viewHeight,
            camX: this.camX,
            camY: this.camY,
            worldTime: this.worldTime,
            shakeX,
            shakeY,
            flashAlpha: this.flashAlpha,
            probePos: this.probe,
        })
        ctx.restore();
    }
}