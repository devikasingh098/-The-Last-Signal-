import { audioEngine } from './audio';
import { LEVELS } from './data';
import {
  AnimalDef,
  DecorPatch,
  EngineSnapshot,
  InteractableDef,
  LevelDef,
  LevelId,
  Obstacle,
} from './types';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity?: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface EngineCallbacks {
  onSnapshot: (snap: EngineSnapshot) => void;
  onInteract: (interactable: InteractableDef) => void;
}

export interface EngineWorldState {
  levelId: LevelId;
  collectedIds: Set<string>;
  flags: Set<string>;
  hasBackpack: boolean;
  unlockedLevels: Set<LevelId>;
}

const PLAYER_RADIUS = 16;
const PLAYER_SPEED = 225;

export class AdventureCanvasEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private cb: EngineCallbacks;

  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;
  private running = false;
  private paused = false;

  private level: LevelDef = LEVELS[1];
  private worldState: EngineWorldState = {
    levelId: 1,
    collectedIds: new Set(),
    flags: new Set(),
    hasBackpack: false,
    unlockedLevels: new Set([1]),
  };

  // Player state
  private px = 430;
  private py = 470;
  private facing: 'down' | 'up' | 'left' | 'right' = 'right';
  private walkCycle = 0;
  private stepCooldown = 0;
  private isMoving = false;
  private squash = 0;

  // Camera
  private camX = 0;
  private camY = 0;
  private shake = 0;
  private transitionAlpha = 0;

  // Input state
  private keys = new Set<string>();
  private touchVec = { x: 0, y: 0 };

  // FX
  private particles: Particle[] = [];
  private floats: FloatingText[] = [];
  private fireflies: Array<{ x: number; y: number; phase: number; speed: number }> = [];
  private clouds: Array<{ x: number; y: number; r: number; speed: number }> = [];

  // Snapshot throttle
  private lastNearbyId: string | null = null;
  private lastReportedPos = { x: -999, y: -999 };
  private posTimer = 0;

  // Viewport
  private vw = 1280;
  private vh = 720;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not acquire 2D canvas context');
    this.ctx = ctx;
    this.cb = callbacks;

    this.initAmbientFX();
    this.handleResize();

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  private initAmbientFX(): void {
    this.fireflies = Array.from({ length: 22 }, (_, i) => ({
      x: 120 + (i * 53) % 1060,
      y: 120 + (i * 97) % 580,
      phase: Math.random() * Math.PI * 2,
      speed: 0.6 + Math.random() * 0.8,
    }));
    this.clouds = Array.from({ length: 6 }, (_, i) => ({
      x: i * 260,
      y: 70 + (i % 3) * 190,
      r: 55 + (i % 2) * 24,
      speed: 8 + (i % 3) * 4,
    }));
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      if (!this.running) return;
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    this.running = false;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.keys.clear();
      this.touchVec = { x: 0, y: 0 };
      this.isMoving = false;
    }
  }

  public setTouchVector(x: number, y: number): void {
    const len = Math.hypot(x, y);
    if (len > 1) {
      this.touchVec = { x: x / len, y: y / len };
    } else {
      this.touchVec = { x, y };
    }
  }

  public triggerInteract(): void {
    if (this.paused) return;
    const target = this.findNearbyInteractable();
    if (target) {
      this.squash = 0.25;
      this.cb.onInteract(target);
    }
  }

  public getPlayerPosition(): { x: number; y: number; facing: 'down' | 'up' | 'left' | 'right' } {
    return { x: Math.round(this.px), y: Math.round(this.py), facing: this.facing };
  }

  public loadLevel(levelId: LevelId, spawnPos?: { x: number; y: number }, facing?: 'down' | 'up' | 'left' | 'right'): void {
    this.level = LEVELS[levelId];
    this.px = spawnPos ? spawnPos.x : this.level.spawn.x;
    this.py = spawnPos ? spawnPos.y : this.level.spawn.y;
    this.facing = facing ?? 'right';
    this.transitionAlpha = 0.9;
    this.particles = [];
    this.floats = [];
    this.snapCamera();
    audioEngine.setLevel(levelId);
    this.lastNearbyId = null;
    this.emitSnapshot(true);
  }

  public syncWorldState(next: EngineWorldState): void {
    this.worldState = next;
    if (next.levelId !== this.level.id) {
      this.loadLevel(next.levelId);
    }
  }

  public spawnBurst(x: number, y: number, color: string, count = 14): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 45 + Math.random() * 95;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        size: 3 + Math.random() * 3.5,
        color,
        gravity: 130,
      });
    }
    this.shake = Math.min(this.shake + 3, 6);
  }

  public spawnFloatingText(x: number, y: number, text: string, color = '#fbf5e6'): void {
    this.floats.push({ x, y: y - 24, text, color, life: 1.3, maxLife: 1.3 });
  }

  private handleResize = (): void => {
    const parent = this.canvas.parentElement;
    const width = parent ? parent.clientWidth : window.innerWidth;
    const height = parent ? parent.clientHeight : window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.vw = width;
    this.vh = height;
    this.canvas.width = Math.max(1, Math.floor(width * dpr));
    this.canvas.height = Math.max(1, Math.floor(height * dpr));
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.snapCamera();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
      e.preventDefault();
    }
    if (this.paused) return;
    if ((k === 'e' || k === ' ') && !this.keys.has(k)) {
      this.triggerInteract();
    }
    this.keys.add(k);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key.toLowerCase());
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.touchVec = { x: 0, y: 0 };
    this.isMoving = false;
  };

  private getVisibleInteractables(): InteractableDef[] {
    return this.level.interactables.filter((item) => {
      if (item.kind === 'pickup' || item.kind === 'search_spot') {
        if (this.worldState.collectedIds.has(item.id)) return false;
      }
      if (item.kind === 'signal' || item.kind === 'inspect') {
        // Notes/signals remain visually inspectable (dimmed glow) or disappear after read
        if (this.worldState.collectedIds.has(item.id) && item.itemId) return false;
      }
      if (item.requiresFlag && !this.worldState.flags.has(item.requiresFlag)) {
        return false;
      }
      return true;
    });
  }

  private findNearbyInteractable(): InteractableDef | null {
    let best: InteractableDef | null = null;
    let bestDist = Infinity;
    for (const item of this.getVisibleInteractables()) {
      const r = item.radius ?? 56;
      const d = Math.hypot(item.x - this.px, item.y - this.py);
      if (d <= r && d < bestDist) {
        best = item;
        bestDist = d;
      }
    }
    return best;
  }

  private snapCamera(): void {
    const targetX = this.px - this.vw / 2;
    const targetY = this.py - this.vh / 2;
    this.camX = this.clampCam(targetX, this.level.width, this.vw);
    this.camY = this.clampCam(targetY, this.level.height, this.vh);
  }

  private clampCam(target: number, worldSize: number, viewSize: number): number {
    if (worldSize <= viewSize) {
      return (worldSize - viewSize) / 2;
    }
    return Math.max(0, Math.min(worldSize - viewSize, target));
  }

  private update(dt: number): void {
    this.elapsed += dt;
    if (this.transitionAlpha > 0) {
      this.transitionAlpha = Math.max(0, this.transitionAlpha - dt * 1.9);
    }
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 18);
    }
    if (this.squash > 0) {
      this.squash = Math.max(0, this.squash - dt * 1.8);
    }

    // Drift clouds gently even while paused
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x - c.r * 2 > this.level.width) c.x = -c.r * 2;
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.gravity) p.vy += p.gravity * dt;
    }

    // Floating feedback labels
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life -= dt;
      f.y -= 28 * dt;
      if (f.life <= 0) this.floats.splice(i, 1);
    }

    if (!this.paused) {
      let ix = 0;
      let iy = 0;
      if (this.keys.has('w') || this.keys.has('arrowup')) iy -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) iy += 1;
      if (this.keys.has('a') || this.keys.has('arrowleft')) ix -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) ix += 1;

      if (Math.abs(this.touchVec.x) > 0.08 || Math.abs(this.touchVec.y) > 0.08) {
        ix = this.touchVec.x;
        iy = this.touchVec.y;
      }

      const len = Math.hypot(ix, iy);
      if (len > 0.01) {
        const nx = ix / (len > 1 ? len : 1);
        const ny = iy / (len > 1 ? len : 1);
        this.isMoving = true;
        this.walkCycle += dt * 11;

        if (Math.abs(nx) >= Math.abs(ny)) {
          this.facing = nx > 0 ? 'right' : 'left';
        } else {
          this.facing = ny > 0 ? 'down' : 'up';
        }

        const speed = PLAYER_SPEED;
        this.moveAndCollide(nx * speed * dt, ny * speed * dt);

        this.stepCooldown -= dt;
        if (this.stepCooldown <= 0) {
          this.stepCooldown = 0.28;
          audioEngine.playStep();
          // Small dust puff behind feet
          this.particles.push({
            x: this.px + (Math.random() - 0.5) * 10,
            y: this.py + 12,
            vx: -nx * 15,
            vy: -8 - Math.random() * 12,
            life: 0.35,
            maxLife: 0.35,
            size: 3.5 + Math.random() * 2,
            color: 'rgba(245, 232, 200, 0.72)',
          });
        }
      } else {
        this.isMoving = false;
        this.walkCycle = 0;
      }
    }

    // Smooth camera follow
    const targetX = this.clampCam(this.px - this.vw / 2, this.level.width, this.vw);
    const targetY = this.clampCam(this.py - this.vh / 2, this.level.height, this.vh);
    this.camX += (targetX - this.camX) * Math.min(1, dt * 8);
    this.camY += (targetY - this.camY) * Math.min(1, dt * 8);

    // Emit throttled snapshot when nearby interactable changes or periodically on move
    this.posTimer += dt;
    const nearby = this.findNearbyInteractable();
    const nearbyId = nearby?.id ?? null;
    if (
      nearbyId !== this.lastNearbyId ||
      (this.posTimer > 0.35 && Math.hypot(this.px - this.lastReportedPos.x, this.py - this.lastReportedPos.y) > 8)
    ) {
      this.emitSnapshot(false);
    }
  }

  private emitSnapshot(force: boolean): void {
    const nearby = this.findNearbyInteractable();
    this.lastNearbyId = nearby?.id ?? null;
    if (force || Math.hypot(this.px - this.lastReportedPos.x, this.py - this.lastReportedPos.y) > 2) {
      this.lastReportedPos = { x: this.px, y: this.py };
    }
    this.posTimer = 0;
    this.cb.onSnapshot({
      levelId: this.level.id,
      playerPos: { x: Math.round(this.px), y: Math.round(this.py) },
      nearbyInteractable: nearby
        ? { id: nearby.id, name: nearby.name, promptText: nearby.promptText, kind: nearby.kind }
        : null,
    });
  }

  private moveAndCollide(dx: number, dy: number): void {
    // Separate X and Y for crisp sliding along obstacles
    const margin = 38;
    const nextX = Math.max(margin, Math.min(this.level.width - margin, this.px + dx));
    if (!this.collidesAt(nextX, this.py)) {
      this.px = nextX;
    }
    const nextY = Math.max(margin, Math.min(this.level.height - margin, this.py + dy));
    if (!this.collidesAt(this.px, nextY)) {
      this.py = nextY;
    }
  }

  private collidesAt(x: number, y: number): boolean {
    // Water zones
    for (const wz of this.level.waterZones) {
      if (!wz.solid) continue;
      if (wz.shape === 'rect' && wz.w !== undefined && wz.h !== undefined) {
        if (
          x + PLAYER_RADIUS > wz.x &&
          x - PLAYER_RADIUS < wz.x + wz.w &&
          y + PLAYER_RADIUS > wz.y &&
          y - PLAYER_RADIUS < wz.y + wz.h
        ) {
          return true;
        }
      } else if (wz.shape === 'ellipse' && wz.rx && wz.ry) {
        // Allow walking on Crystal Lake dock (x: 590..690, y: 410..505)
        if (this.level.id === 3 && x > 595 && x < 685 && y > 410 && y < 510) {
          continue;
        }
        const dx = (x - wz.x) / (wz.rx - 4 + PLAYER_RADIUS * 0.6);
        const dy = (y - wz.y) / (wz.ry - 4 + PLAYER_RADIUS * 0.6);
        if (dx * dx + dy * dy < 1) return true;
      }
    }

    // Obstacles
    for (const ob of this.level.obstacles) {
      if (!ob.solid) continue;
      if (ob.r !== undefined) {
        const d = Math.hypot(x - ob.x, y - ob.y);
        if (d < ob.r + PLAYER_RADIUS - 3) return true;
      } else if (ob.w !== undefined && ob.h !== undefined) {
        const hw = ob.w / 2;
        const hh = ob.h / 2;
        const cx = Math.max(ob.x - hw, Math.min(x, ob.x + hw));
        const cy = Math.max(ob.y - hh, Math.min(y, ob.y + hh));
        if (Math.hypot(x - cx, y - cy) < PLAYER_RADIUS - 2) return true;
      }
    }

    return false;
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.save();

    // Backdrop fill outside map bounds
    ctx.fillStyle =
      this.level.theme === 'beach'
        ? '#2898a8'
        : this.level.theme === 'tower'
          ? '#3b738f'
          : '#2f6a4d';
    ctx.fillRect(0, 0, this.vw, this.vh);

    // Camera transform + subtle shake
    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    ctx.translate(Math.round(-this.camX + sx), Math.round(-this.camY + sy));

    // Ground
    this.drawGround(ctx);

    // Water
    this.drawWater(ctx);

    // Paths
    this.drawPaths(ctx);

    // Crystal Lake Wooden Dock
    if (this.level.id === 3) {
      this.drawLakeDock(ctx);
    }

    // Ground decor
    for (const d of this.level.decor) {
      this.drawDecor(ctx, d);
    }

    // Depth-sorted entities (obstacles, interactables, animals, player)
    type DrawEntry = { y: number; draw: () => void };
    const entries: DrawEntry[] = [];

    for (const ob of this.level.obstacles) {
      entries.push({ y: ob.y + (ob.h ? ob.h * 0.45 : ob.r ?? 14), draw: () => this.drawObstacle(ctx, ob) });
    }

    for (const item of this.getVisibleInteractables()) {
      entries.push({ y: item.y + 8, draw: () => this.drawInteractable(ctx, item) });
    }

    for (const animal of this.level.animals) {
      if (animal.kind === 'seagull' || animal.kind === 'butterfly') continue;
      entries.push({ y: animal.y + 10, draw: () => this.drawAnimal(ctx, animal) });
    }

    entries.push({ y: this.py + 14, draw: () => this.drawPlayer(ctx) });

    entries.sort((a, b) => a.y - b.y);
    for (const entry of entries) entry.draw();

    // Airborne animals (seagulls, butterflies)
    for (const animal of this.level.animals) {
      if (animal.kind === 'seagull' || animal.kind === 'butterfly') {
        this.drawAnimal(ctx, animal);
      }
    }

    // Particles
    for (const p of this.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * a), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Gentle fireflies in cabin & tower levels
    if (this.level.theme === 'cabin' || this.level.theme === 'tower') {
      for (const ff of this.fireflies) {
        const fx = ff.x + Math.sin(this.elapsed * ff.speed + ff.phase) * 26;
        const fy = ff.y + Math.cos(this.elapsed * ff.speed * 0.8 + ff.phase) * 18;
        const glow = 0.35 + 0.65 * Math.sin(this.elapsed * 2.5 + ff.phase);
        ctx.fillStyle = `rgba(255, 232, 130, ${glow * 0.85})`;
        ctx.beginPath();
        ctx.arc(fx, fy, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(255, 232, 130, ${glow * 0.22})`;
        ctx.beginPath();
        ctx.arc(fx, fy, 9.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Soft floating cloud shadows
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    for (const c of this.clouds) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.arc(c.x + c.r * 0.75, c.y + 8, c.r * 0.72, 0, Math.PI * 2);
      ctx.arc(c.x - c.r * 0.7, c.y + 10, c.r * 0.64, 0, Math.PI * 2);
      ctx.fill();
    }

    // Nearby interaction indicator
    const nearby = this.findNearbyInteractable();
    if (nearby && !this.paused) {
      this.drawInteractionIndicator(ctx, nearby);
    }

    // Floating score / pickup text
    ctx.font = '700 15px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    for (const f of this.floats) {
      const a = Math.max(0, f.life / f.maxLife);
      ctx.globalAlpha = a;
      ctx.strokeStyle = 'rgba(34, 53, 44, 0.85)';
      ctx.lineWidth = 4;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;

    // Gentle atmosphere tint
    ctx.fillStyle = this.level.ambientLight;
    ctx.fillRect(0, 0, this.level.width, this.level.height);

    // Subtle island border vignette
    ctx.strokeStyle = 'rgba(34, 53, 44, 0.22)';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, this.level.width - 10, this.level.height - 10);

    ctx.restore();

    // Level transition cream fade
    if (this.transitionAlpha > 0) {
      ctx.fillStyle = `rgba(251, 245, 230, ${this.transitionAlpha})`;
      ctx.fillRect(0, 0, this.vw, this.vh);
    }
  }

  private drawGround(ctx: CanvasRenderingContext2D): void {
    const { width, height, theme, groundColor } = this.level;
    ctx.fillStyle = groundColor;
    ctx.fillRect(0, 0, width, height);

    if (theme === 'beach') {
      // Soft meadow strip along northern edge of beach
      const g = ctx.createLinearGradient(0, 0, 0, 220);
      g.addColorStop(0, '#6db06e');
      g.addColorStop(0.75, '#a8c98e');
      g.addColorStop(1, groundColor);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, 220);

      // Gentle contour dune lines
      ctx.fillStyle = 'rgba(220, 195, 138, 0.45)';
      ctx.beginPath();
      ctx.ellipse(380, 420, 260, 110, -0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(900, 390, 210, 95, 0.1, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme === 'forest') {
      // Soft dappled sunlit patches
      ctx.fillStyle = 'rgba(165, 214, 135, 0.4)';
      const spots = [
        [280, 240, 140],
        [680, 360, 180],
        [980, 290, 130],
        [450, 560, 150],
      ];
      for (const [x, y, r] of spots) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (theme === 'lake') {
      // Mountain silhouettes along top horizon
      const peaks = [
        { x: 240, w: 220, h: 120, c: '#7fa7bd' },
        { x: 520, w: 280, h: 145, c: '#6f96b0' },
        { x: 780, w: 240, h: 130, c: '#7fa7bd' },
        { x: 1030, w: 260, h: 115, c: '#6f96b0' },
      ];
      for (const pk of peaks) {
        ctx.fillStyle = pk.c;
        ctx.beginPath();
        ctx.moveTo(pk.x - pk.w / 2, 160);
        ctx.lineTo(pk.x, 160 - pk.h);
        ctx.lineTo(pk.x + pk.w / 2, 160);
        ctx.closePath();
        ctx.fill();
        // Snow cap
        ctx.fillStyle = '#f2f7fa';
        ctx.beginPath();
        ctx.moveTo(pk.x - pk.w * 0.16, 160 - pk.h * 0.68);
        ctx.lineTo(pk.x, 160 - pk.h);
        ctx.lineTo(pk.x + pk.w * 0.16, 160 - pk.h * 0.68);
        ctx.closePath();
        ctx.fill();
      }
      // Sandy lake shore ring
      ctx.fillStyle = '#ead8ad';
      ctx.beginPath();
      ctx.ellipse(625, 300, 355, 198, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme === 'cabin') {
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, '#72995f');
      grad.addColorStop(1, '#8eb16a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
      // Warm yard patch around cabin
      ctx.fillStyle = 'rgba(232, 204, 148, 0.35)';
      ctx.beginPath();
      ctx.ellipse(640, 385, 210, 95, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme === 'tower') {
      // Rocky plateau rim
      ctx.fillStyle = '#608057';
      ctx.fillRect(0, 120, width, height - 120);
      ctx.fillStyle = '#7e9f6b';
      ctx.beginPath();
      ctx.ellipse(640, 440, 560, 290, 0, 0, Math.PI * 2);
      ctx.fill();
      // Stone circle platform around tower
      ctx.fillStyle = '#d8ccb4';
      ctx.beginPath();
      ctx.ellipse(640, 350, 185, 92, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#b4a58b';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }

  private drawWater(ctx: CanvasRenderingContext2D): void {
    const wave = Math.sin(this.elapsed * 2.1);
    for (const wz of this.level.waterZones) {
      if (wz.shape === 'rect' && wz.w !== undefined && wz.h !== undefined) {
        const g = ctx.createLinearGradient(0, wz.y, 0, wz.y + wz.h);
        g.addColorStop(0, this.level.theme === 'tower' ? '#499ab8' : '#3fb9ca');
        g.addColorStop(1, this.level.theme === 'tower' ? '#2c6887' : '#258fa3');
        ctx.fillStyle = g;
        ctx.fillRect(wz.x, wz.y, wz.w, wz.h);

        // Animated shoreline foam
        if (this.level.theme === 'beach') {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
          ctx.lineWidth = 10;
          ctx.beginPath();
          for (let x = 0; x <= wz.w; x += 28) {
            const wy = wz.y + 6 + Math.sin(x * 0.02 + this.elapsed * 1.9) * 5 + wave * 3;
            if (x === 0) ctx.moveTo(x, wy);
            else ctx.lineTo(x, wy);
          }
          ctx.stroke();
        }

        // Gentle sparkle ripples
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        for (let i = 0; i < 9; i++) {
          const rx = ((i * 155 + this.elapsed * 14) % (wz.w - 60)) + 20;
          const ry = wz.y + 38 + (i % 3) * 38;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx + 28, ry);
          ctx.stroke();
        }
      } else if (wz.shape === 'ellipse' && wz.rx && wz.ry) {
        const g = ctx.createRadialGradient(wz.x, wz.y - 30, 30, wz.x, wz.y, wz.rx);
        g.addColorStop(0, '#5ad0df');
        g.addColorStop(1, '#269bb0');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(wz.x, wz.y, wz.rx, wz.ry, 0, 0, Math.PI * 2);
        ctx.fill();

        // Subtle inner shimmer ring
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.ellipse(wz.x, wz.y, wz.rx - 10 + wave * 2, wz.ry - 8 + wave * 1.5, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Water highlight dashes
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
        ctx.lineWidth = 2.5;
        for (let i = 0; i < 7; i++) {
          const rx = wz.x - 190 + i * 62 + Math.sin(this.elapsed * 1.4 + i) * 8;
          const ry = wz.y - 55 + (i % 3) * 48;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx + 24, ry);
          ctx.stroke();
        }
      }
    }
  }

  private drawPaths(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const path of this.level.paths) {
      if (path.length < 2) continue;
      // Soft darker rim
      ctx.strokeStyle = 'rgba(130, 102, 62, 0.22)';
      ctx.lineWidth = 64;
      ctx.beginPath();
      path.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();

      // Main warm path
      ctx.strokeStyle = this.level.pathColor;
      ctx.lineWidth = 54;
      ctx.beginPath();
      path.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawLakeDock(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.fillStyle = 'rgba(20, 60, 75, 0.28)';
    ctx.fillRect(606, 412, 76, 86);

    ctx.fillStyle = '#a87447';
    ctx.strokeStyle = '#3b2c20';
    ctx.lineWidth = 2.5;
    ctx.fillRect(602, 405, 76, 82);
    ctx.strokeRect(602, 405, 76, 82);

    // Planks
    for (let y = 418; y < 485; y += 13) {
      ctx.beginPath();
      ctx.moveTo(602, y);
      ctx.lineTo(678, y);
      ctx.stroke();
    }
    // Corner posts
    const posts = [
      [602, 405],
      [678, 405],
      [602, 487],
      [678, 487],
    ];
    for (const [x, y] of posts) {
      ctx.fillStyle = '#7e522e';
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawDecor(ctx: CanvasRenderingContext2D, d: DecorPatch): void {
    const s = d.scale ?? 1;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.scale(s, s);
    switch (d.kind) {
      case 'flower_cluster': {
        const offsets = [
          [-9, -3],
          [7, -5],
          [1, 6],
        ];
        for (const [ox, oy] of offsets) {
          ctx.fillStyle = '#4e9158';
          ctx.beginPath();
          ctx.arc(ox, oy + 4, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = d.color ?? '#f6c959';
          ctx.beginPath();
          ctx.arc(ox, oy, 5.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#f6c959';
          if (d.color === '#f6c959') ctx.fillStyle = '#fbf5e6';
          ctx.beginPath();
          ctx.arc(ox, oy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'mushroom':
        ctx.fillStyle = 'rgba(0,0,0,0.14)';
        ctx.beginPath();
        ctx.ellipse(0, 7, 10, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fbf5e6';
        ctx.strokeStyle = '#2d4036';
        ctx.lineWidth = 2;
        ctx.fillRect(-4.5, -2, 9, 10);
        ctx.strokeRect(-4.5, -2, 9, 10);
        ctx.fillStyle = d.color ?? '#ee7b54';
        ctx.beginPath();
        ctx.arc(0, -2, 11, Math.PI, 0, false);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fbf5e6';
        ctx.beginPath();
        ctx.arc(-4, -7, 2.1, 0, Math.PI * 2);
        ctx.arc(4, -6, 1.8, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'lilypad': {
        const bob = Math.sin(this.elapsed * 1.8 + d.x) * 2;
        ctx.translate(0, bob);
        ctx.fillStyle = '#4e9c61';
        ctx.strokeStyle = '#28573a';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0.25, Math.PI * 1.9);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffb5b5';
        ctx.beginPath();
        ctx.arc(2, -3, 4.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'shell':
        ctx.fillStyle = d.color ?? '#f6c959';
        ctx.strokeStyle = '#5c4b37';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 6.5, Math.PI, 0);
        ctx.lineTo(0, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      case 'grass_tuft':
        ctx.strokeStyle = '#3d7d4e';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-6, 4);
        ctx.lineTo(-9, -6);
        ctx.moveTo(0, 4);
        ctx.lineTo(0, -9);
        ctx.moveTo(6, 4);
        ctx.lineTo(9, -6);
        ctx.stroke();
        break;
      case 'pebbles':
        ctx.fillStyle = '#b4b1a3';
        ctx.beginPath();
        ctx.ellipse(-6, 0, 6, 4, 0.2, 0, Math.PI * 2);
        ctx.ellipse(6, 3, 5, 3.2, -0.3, 0, Math.PI * 2);
        ctx.ellipse(1, -5, 4, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'reed': {
        const sway = Math.sin(this.elapsed * 2 + d.x * 0.05) * 3;
        ctx.strokeStyle = '#39734a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-5, 8);
        ctx.quadraticCurveTo(-5 + sway * 0.5, -6, -3 + sway, -18);
        ctx.moveTo(3, 8);
        ctx.quadraticCurveTo(3 + sway * 0.6, -8, 6 + sway, -22);
        ctx.stroke();
        ctx.fillStyle = '#8b5e3c';
        ctx.beginPath();
        ctx.ellipse(6 + sway, -22, 3, 6, 0.1, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'lantern_post':
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.beginPath();
        ctx.ellipse(0, 12, 9, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#3d2c20';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, 12);
        ctx.lineTo(0, -18);
        ctx.stroke();
        ctx.fillStyle = 'rgba(246, 201, 89, 0.25)';
        ctx.beginPath();
        ctx.arc(0, -18, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f6c959';
        ctx.strokeStyle = '#3d2c20';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -18, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      case 'moss_sparkle':
        ctx.fillStyle = 'rgba(127, 209, 174, 0.5)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 26, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      default:
        break;
    }
    ctx.restore();
  }

  private drawObstacle(ctx: CanvasRenderingContext2D, ob: Obstacle): void {
    const s = ob.scale ?? 1;
    const sway = Math.sin(this.elapsed * 1.6 + ob.x * 0.02) * 2.5;
    ctx.save();
    ctx.translate(ob.x, ob.y);
    ctx.scale(s, s);

    switch (ob.kind) {
      case 'pine':
        // Ground shadow
        ctx.fillStyle = 'rgba(25, 48, 35, 0.22)';
        ctx.beginPath();
        ctx.ellipse(6, 22, 34, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        // Trunk
        ctx.fillStyle = '#7e5233';
        ctx.strokeStyle = '#2a3d34';
        ctx.lineWidth = 2.2;
        ctx.fillRect(-7, 0, 14, 24);
        ctx.strokeRect(-7, 0, 14, 24);
        // Layered rounded pine tiers
        const tiers = [
          { y: -4, w: 40, h: 36, c: '#2f6f4e' },
          { y: -24, w: 32, h: 32, c: '#3f8a5e' },
          { y: -42, w: 24, h: 28, c: '#54a36d' },
        ];
        tiers.forEach((t, i) => {
          ctx.fillStyle = t.c;
          ctx.beginPath();
          ctx.moveTo(sway * (i * 0.35), t.y - t.h);
          ctx.lineTo(-t.w, t.y);
          ctx.quadraticCurveTo(0, t.y + 10, t.w, t.y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        });
        break;
      case 'oak':
        ctx.fillStyle = 'rgba(25, 48, 35, 0.22)';
        ctx.beginPath();
        ctx.ellipse(6, 24, 38, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8b5a36';
        ctx.strokeStyle = '#2a3d34';
        ctx.lineWidth = 2.2;
        ctx.fillRect(-9, -4, 18, 28);
        ctx.strokeRect(-9, -4, 18, 28);
        ctx.fillStyle = '#3f8a5e';
        ctx.beginPath();
        ctx.arc(-18 + sway * 0.4, -18, 24, 0, Math.PI * 2);
        ctx.arc(18 + sway * 0.4, -18, 23, 0, Math.PI * 2);
        ctx.arc(sway * 0.5, -36, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Highlight puff
        ctx.fillStyle = '#6db878';
        ctx.beginPath();
        ctx.arc(-4 + sway * 0.5, -42, 16, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'palm':
        ctx.fillStyle = 'rgba(25, 48, 35, 0.18)';
        ctx.beginPath();
        ctx.ellipse(10, 20, 32, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#8b5a36';
        ctx.lineWidth = 11;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 18);
        ctx.quadraticCurveTo(10, -18, 6 + sway * 0.4, -48);
        ctx.stroke();
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI * 2 * i) / 6 + 0.3;
          ctx.save();
          ctx.translate(6 + sway * 0.4, -48);
          ctx.rotate(ang);
          ctx.fillStyle = i % 2 === 0 ? '#4ca361' : '#65b86e';
          ctx.strokeStyle = '#264d36';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(22, 0, 24, 8.5, 0.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        break;
      case 'boulder':
      case 'rock': {
        const rr = ob.kind === 'boulder' ? 30 : 22;
        ctx.fillStyle = 'rgba(25, 48, 35, 0.2)';
        ctx.beginPath();
        ctx.ellipse(4, rr * 0.5, rr * 1.1, rr * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8d9ca0';
        ctx.strokeStyle = '#2a3d34';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, rr, rr * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#b1bec2';
        ctx.beginPath();
        ctx.ellipse(-rr * 0.24, -rr * 0.2, rr * 0.46, rr * 0.28, -0.2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'bush':
        ctx.fillStyle = 'rgba(25, 48, 35, 0.18)';
        ctx.beginPath();
        ctx.ellipse(0, 12, 26, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#488d59';
        ctx.strokeStyle = '#264a34';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(-11, 2, 13, 0, Math.PI * 2);
        ctx.arc(11, 2, 13, 0, Math.PI * 2);
        ctx.arc(0, -6, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f6c959';
        ctx.beginPath();
        ctx.arc(-6, -4, 3, 0, Math.PI * 2);
        ctx.arc(9, 1, 2.8, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'plane':
        // Crashed cute coral-and-cream seaplane
        ctx.save();
        ctx.rotate(-0.14);
        ctx.fillStyle = 'rgba(130, 102, 58, 0.28)';
        ctx.beginPath();
        ctx.ellipse(0, 26, 92, 26, 0, 0, Math.PI * 2);
        ctx.fill();
        // Wings
        ctx.fillStyle = '#fbf5e6';
        ctx.strokeStyle = '#2a3d34';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.roundRect(-24, -68, 42, 128, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ee7b54';
        ctx.fillRect(-16, -60, 12, 112);
        // Fuselage
        ctx.fillStyle = '#fbf5e6';
        ctx.beginPath();
        ctx.roundRect(-84, -22, 168, 44, 22);
        ctx.fill();
        ctx.stroke();
        // Coral stripe & nose
        ctx.fillStyle = '#ee7b54';
        ctx.beginPath();
        ctx.roundRect(54, -20, 30, 40, 16);
        ctx.fill();
        ctx.stroke();
        // Cockpit window
        ctx.fillStyle = '#79c2e8';
        ctx.beginPath();
        ctx.roundRect(14, -14, 30, 20, 6);
        ctx.fill();
        ctx.stroke();
        // Propeller
        ctx.strokeStyle = '#2a3d34';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(86, -24);
        ctx.lineTo(86, 24);
        ctx.stroke();
        // Tail fin
        ctx.fillStyle = '#ee7b54';
        ctx.beginPath();
        ctx.roundRect(-92, -32, 22, 22, 5);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        break;
      case 'tent':
        ctx.fillStyle = 'rgba(20, 40, 28, 0.24)';
        ctx.beginPath();
        ctx.ellipse(0, 26, 62, 18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ee7b54';
        ctx.strokeStyle = '#2a3d34';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-54, 24);
        ctx.lineTo(0, -34);
        ctx.lineTo(54, 24);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f6c959';
        ctx.beginPath();
        ctx.moveTo(-16, 24);
        ctx.lineTo(0, -6);
        ctx.lineTo(16, 24);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      case 'campfire':
        // Stones ring
        ctx.fillStyle = '#8b9699';
        ctx.strokeStyle = '#2a3d34';
        ctx.lineWidth = 1.8;
        for (let i = 0; i < 7; i++) {
          const ang = (Math.PI * 2 * i) / 7;
          ctx.beginPath();
          ctx.arc(Math.cos(ang) * 16, Math.sin(ang) * 10, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        // Crossed logs
        ctx.strokeStyle = '#7e4f2d';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(-12, 4);
        ctx.lineTo(12, -4);
        ctx.moveTo(-12, -4);
        ctx.lineTo(12, 4);
        ctx.stroke();
        // Animated gentle flame
        const f = Math.sin(this.elapsed * 9) * 2;
        ctx.fillStyle = '#ee7b54';
        ctx.beginPath();
        ctx.arc(0, -4, 9 + f * 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f6c959';
        ctx.beginPath();
        ctx.arc(0, -2, 5.2, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'cabin':
        // Shadow
        ctx.fillStyle = 'rgba(20, 35, 25, 0.26)';
        ctx.beginPath();
        ctx.roundRect(-124, -40, 248, 128, 16);
        ctx.fill();
        // Walls
        ctx.fillStyle = '#b97e4c';
        ctx.strokeStyle = '#2a3d34';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-112, -32, 224, 102, 6);
        ctx.fill();
        ctx.stroke();
        // Log lines
        ctx.strokeStyle = 'rgba(65, 38, 18, 0.35)';
        ctx.lineWidth = 2;
        for (let y = -12; y < 64; y += 16) {
          ctx.beginPath();
          ctx.moveTo(-110, y);
          ctx.lineTo(110, y);
          ctx.stroke();
        }
        // Door
        ctx.fillStyle = '#6c4223';
        ctx.strokeStyle = '#2a3d34';
        ctx.lineWidth = 2.6;
        ctx.fillRect(-24, 10, 48, 60);
        ctx.strokeRect(-24, 10, 48, 60);
        // Warm glowing windows
        ctx.fillStyle = '#f9dc84';
        ctx.fillRect(-86, 8, 42, 34);
        ctx.strokeRect(-86, 8, 42, 34);
        ctx.fillRect(44, 8, 42, 34);
        ctx.strokeRect(44, 8, 42, 34);
        // Roof
        ctx.fillStyle = '#3b6f5c';
        ctx.beginPath();
        ctx.moveTo(-132, -16);
        ctx.lineTo(0, -108);
        ctx.lineTo(132, -16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Chimney + gentle smoke puff
        ctx.fillStyle = '#8b9699';
        ctx.fillRect(58, -96, 26, 46);
        ctx.strokeRect(58, -96, 26, 46);
        const sm = (this.elapsed * 18) % 28;
        ctx.fillStyle = `rgba(255, 255, 255, ${0.55 - sm / 55})`;
        ctx.beginPath();
        ctx.arc(71 + Math.sin(this.elapsed * 2) * 5, -108 - sm, 9 + sm * 0.25, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'tower': {
        const powered = this.worldState.flags.has('tower_tuned');
        const pulse = (this.elapsed * 0.75) % 1;
        // Signal rings from top
        ctx.strokeStyle = powered
          ? `rgba(246, 201, 89, ${1 - pulse})`
          : `rgba(255, 255, 255, ${(1 - pulse) * 0.55})`;
        ctx.lineWidth = powered ? 4.5 : 2.5;
        ctx.beginPath();
        ctx.arc(0, -172, 18 + pulse * (powered ? 130 : 75), 0, Math.PI * 2);
        ctx.stroke();

        // Shadow
        ctx.fillStyle = 'rgba(20, 35, 25, 0.28)';
        ctx.beginPath();
        ctx.ellipse(0, 42, 68, 22, 0, 0, Math.PI * 2);
        ctx.fill();

        // Base house
        ctx.fillStyle = '#fbf5e6';
        ctx.strokeStyle = '#2a3d34';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.roundRect(-48, 0, 96, 44, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ee7b54';
        ctx.fillRect(-48, 0, 96, 12);

        // Red-and-white lattice spire
        const levels = [
          { y0: 0, y1: -44, w0: 34, w1: 25, c: '#ee7b54' },
          { y0: -44, y1: -88, w0: 25, w1: 18, c: '#fbf5e6' },
          { y0: -88, y1: -132, w0: 18, w1: 11, c: '#ee7b54' },
          { y0: -132, y1: -168, w0: 11, w1: 5, c: '#fbf5e6' },
        ];
        for (const lv of levels) {
          ctx.fillStyle = lv.c;
          ctx.beginPath();
          ctx.moveTo(-lv.w0, lv.y0);
          ctx.lineTo(-lv.w1, lv.y1);
          ctx.lineTo(lv.w1, lv.y1);
          ctx.lineTo(lv.w0, lv.y0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Cross brace
          ctx.beginPath();
          ctx.moveTo(-lv.w0, lv.y0);
          ctx.lineTo(lv.w1, lv.y1);
          ctx.moveTo(lv.w0, lv.y0);
          ctx.lineTo(-lv.w1, lv.y1);
          ctx.stroke();
        }
        // Beacon bulb
        ctx.fillStyle = powered ? '#f6c959' : '#e05a47';
        ctx.beginPath();
        ctx.arc(0, -174, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'fence_h':
        ctx.fillStyle = '#c58f5c';
        ctx.strokeStyle = '#3b2b1d';
        ctx.lineWidth = 2;
        ctx.fillRect(-58, -10, 116, 8);
        ctx.strokeRect(-58, -10, 116, 8);
        ctx.fillRect(-58, 2, 116, 8);
        ctx.strokeRect(-58, 2, 116, 8);
        for (const px of [-50, -16, 16, 50]) {
          ctx.fillStyle = '#a36e3e';
          ctx.fillRect(px - 5, -16, 10, 30);
          ctx.strokeRect(px - 5, -16, 10, 30);
        }
        break;
      case 'crate':
        ctx.fillStyle = '#c48d56';
        ctx.strokeStyle = '#3b2b1d';
        ctx.lineWidth = 2.2;
        ctx.fillRect(-22, -20, 44, 40);
        ctx.strokeRect(-22, -20, 44, 40);
        ctx.beginPath();
        ctx.moveTo(-22, -20);
        ctx.lineTo(22, 20);
        ctx.moveTo(22, -20);
        ctx.lineTo(-22, 20);
        ctx.stroke();
        break;
      case 'log':
        ctx.fillStyle = '#99643a';
        ctx.strokeStyle = '#2d3f36';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-40, -12, 80, 24, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e3be8d';
        ctx.beginPath();
        ctx.ellipse(-34, 0, 6, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      case 'stump':
        ctx.fillStyle = '#94613a';
        ctx.strokeStyle = '#2d3f36';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e3be8d';
        ctx.beginPath();
        ctx.arc(0, -2, 12, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'mailbox':
        ctx.fillStyle = '#8b5a36';
        ctx.strokeStyle = '#2a3d34';
        ctx.lineWidth = 2;
        ctx.fillRect(-4, -2, 8, 22);
        ctx.strokeRect(-4, -2, 8, 22);
        ctx.fillStyle = '#ee7b54';
        ctx.beginPath();
        ctx.roundRect(-14, -18, 28, 18, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f6c959';
        ctx.fillRect(10, -26, 4, 12);
        break;
      default:
        break;
    }
    ctx.restore();
  }

  private drawInteractable(ctx: CanvasRenderingContext2D, item: InteractableDef): void {
    const bob = Math.sin(this.elapsed * 3.4 + item.x * 0.05) * 4;
    const pulse = (this.elapsed * 0.9) % 1;
    ctx.save();
    ctx.translate(item.x, item.y);

    // Subtle ground highlight halo
    if (item.kind !== 'exit_gate' && item.kind !== 'animal') {
      ctx.fillStyle = item.visual === 'signal_beacon'
        ? `rgba(246, 201, 89, ${0.4 - pulse * 0.35})`
        : 'rgba(255, 245, 195, 0.34)';
      ctx.beginPath();
      ctx.ellipse(0, 6, 22 + (item.visual === 'signal_beacon' ? pulse * 26 : 0), 10 + (item.visual === 'signal_beacon' ? pulse * 10 : 0), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = '#24362e';
    ctx.lineWidth = 2.2;

    switch (item.visual) {
      case 'backpack':
        ctx.translate(0, bob * 0.5);
        ctx.fillStyle = '#ee7b54';
        ctx.beginPath();
        ctx.roundRect(-13, -14, 26, 26, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f6c959';
        ctx.fillRect(-8, -2, 16, 8);
        ctx.strokeRect(-8, -2, 16, 8);
        break;
      case 'water':
        ctx.translate(0, bob * 0.6);
        ctx.fillStyle = '#79c2e8';
        ctx.beginPath();
        ctx.roundRect(-8, -12, 16, 22, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ee7b54';
        ctx.fillRect(-5, -16, 10, 5);
        ctx.strokeRect(-5, -16, 10, 5);
        break;
      case 'radio':
        ctx.translate(0, bob * 0.5);
        ctx.fillStyle = '#f2e6c9';
        ctx.beginPath();
        ctx.roundRect(-14, -10, 28, 20, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#7fd1ae';
        ctx.fillRect(-10, -6, 11, 11);
        ctx.strokeRect(-10, -6, 11, 11);
        ctx.fillStyle = '#ee7b54';
        ctx.beginPath();
        ctx.arc(8, 0, 3.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'wood':
        ctx.translate(0, bob * 0.4);
        ctx.rotate(-0.25);
        ctx.fillStyle = '#a87043';
        ctx.beginPath();
        ctx.roundRect(-15, -6, 30, 12, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e3be8d';
        ctx.beginPath();
        ctx.arc(-11, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'berries':
        ctx.translate(0, bob * 0.45);
        ctx.fillStyle = '#4e9c61';
        ctx.beginPath();
        ctx.arc(0, -10, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ee7b54';
        ctx.beginPath();
        ctx.arc(-6, 0, 6.5, 0, Math.PI * 2);
        ctx.arc(6, 0, 6.5, 0, Math.PI * 2);
        ctx.arc(0, -4, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      case 'note':
        ctx.translate(0, bob * 0.7);
        ctx.rotate(Math.sin(this.elapsed * 2) * 0.08);
        ctx.fillStyle = '#fbf5e6';
        ctx.beginPath();
        ctx.roundRect(-11, -13, 22, 26, 3);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#ee7b54';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-6, -6);
        ctx.lineTo(6, -6);
        ctx.moveTo(-6, 0);
        ctx.lineTo(6, 0);
        ctx.moveTo(-6, 6);
        ctx.lineTo(2, 6);
        ctx.stroke();
        break;
      case 'photo':
        ctx.translate(0, bob * 0.65);
        ctx.rotate(0.12);
        ctx.fillStyle = '#fbf5e6';
        ctx.fillRect(-12, -11, 24, 24);
        ctx.strokeRect(-12, -11, 24, 24);
        ctx.fillStyle = '#79c2e8';
        ctx.fillRect(-9, -8, 18, 13);
        break;
      case 'signal_beacon':
        // Expanding radio wave rings
        ctx.strokeStyle = `rgba(246, 201, 89, ${1 - pulse})`;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, 12 + pulse * 44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#f6c959';
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#24362e';
        ctx.lineWidth = 2;
        ctx.stroke();
        break;
      case 'moss_glow': {
        const spark = 0.6 + 0.4 * Math.sin(this.elapsed * 4);
        ctx.fillStyle = `rgba(246, 201, 89, ${spark})`;
        ctx.beginPath();
        ctx.arc(-8, -4 + bob * 0.5, 4, 0, Math.PI * 2);
        ctx.arc(8, 2 - bob * 0.4, 3.2, 0, Math.PI * 2);
        ctx.arc(0, -10 + bob * 0.6, 5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'chest': {
        const opened = this.worldState.flags.has('chest_opened');
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.ellipse(0, 14, 24, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = opened ? '#7b5230' : '#b2743f';
        ctx.beginPath();
        ctx.roundRect(-20, -14, 40, 28, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f6c959';
        ctx.fillRect(-5, -4, 10, 9);
        ctx.strokeRect(-5, -4, 10, 9);
        break;
      }
      case 'whistle':
        ctx.translate(0, bob * 0.65);
        ctx.fillStyle = '#79c2e8';
        ctx.beginPath();
        ctx.roundRect(-12, -7, 24, 14, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f6c959';
        ctx.beginPath();
        ctx.arc(-4, 0, 3, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'coil':
        ctx.translate(0, bob * 0.65);
        ctx.fillStyle = '#e68a5c';
        ctx.beginPath();
        ctx.roundRect(-13, -9, 26, 18, 7);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#f6c959';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-6, -9);
        ctx.lineTo(-6, 9);
        ctx.moveTo(0, -9);
        ctx.lineTo(0, 9);
        ctx.moveTo(6, -9);
        ctx.lineTo(6, 9);
        ctx.stroke();
        break;
      case 'cabin_lock': {
        const unlocked = this.worldState.flags.has('cabin_unlocked');
        ctx.fillStyle = unlocked ? '#7fd1ae' : '#f6c959';
        ctx.beginPath();
        ctx.roundRect(-13, -10, 26, 22, 5);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -10, 7, Math.PI, 0);
        ctx.stroke();
        break;
      }
      case 'console': {
        const tuned = this.worldState.flags.has('tower_tuned');
        ctx.fillStyle = '#d8d2c3';
        ctx.beginPath();
        ctx.roundRect(-28, -22, 56, 40, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = tuned ? '#7fd1ae' : '#2f5d6b';
        ctx.fillRect(-20, -14, 28, 18);
        ctx.strokeRect(-20, -14, 28, 18);
        // Sine indicator inside screen
        ctx.strokeStyle = tuned ? '#fbf5e6' : '#f6c959';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let sx = -18; sx <= 6; sx += 3) {
          const sy = -5 + Math.sin(sx * 0.45 + this.elapsed * (tuned ? 6 : 3)) * 5;
          if (sx === -18) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        ctx.fillStyle = '#ee7b54';
        ctx.beginPath();
        ctx.arc(17, -5, 5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'trail_sign': {
        const unlocked = item.targetLevel ? this.worldState.unlockedLevels.has(item.targetLevel) : true;
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.beginPath();
        ctx.ellipse(0, 22, 16, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#7e5230';
        ctx.fillRect(-4, -12, 8, 34);
        ctx.strokeRect(-4, -12, 8, 34);
        ctx.fillStyle = unlocked ? '#f6c959' : '#c9c2b2';
        ctx.beginPath();
        ctx.moveTo(-24, -22);
        ctx.lineTo(18, -22);
        ctx.lineTo(30, -11);
        ctx.lineTo(18, 0);
        ctx.lineTo(-24, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      default:
        break;
    }

    ctx.restore();
  }

  private drawAnimal(ctx: CanvasRenderingContext2D, animal: AnimalDef): void {
    const t = this.elapsed * animal.speed + animal.phase;
    const ox = Math.cos(t) * animal.patrolRadius;
    const oy = Math.sin(t * (animal.kind === 'butterfly' ? 2 : 0.7)) * (animal.patrolRadius * 0.45);
    const x = animal.x + ox;
    const y = animal.y + oy;

    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#24362e';
    ctx.lineWidth = 1.8;

    switch (animal.kind) {
      case 'crab':
        ctx.fillStyle = '#ee7b54';
        ctx.beginPath();
        ctx.ellipse(0, 0, 9, 6.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#24362e';
        ctx.beginPath();
        ctx.arc(-3, -3, 1.3, 0, Math.PI * 2);
        ctx.arc(3, -3, 1.3, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'seagull': {
        const wing = Math.sin(this.elapsed * 6 + animal.phase) * 5;
        ctx.strokeStyle = '#fbf5e6';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-12, wing);
        ctx.quadraticCurveTo(-5, -6, 0, 0);
        ctx.quadraticCurveTo(5, -6, 12, wing);
        ctx.stroke();
        break;
      }
      case 'fox': {
        const facingLeft = -Math.sin(t) < 0;
        if (facingLeft) ctx.scale(-1, 1);
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.beginPath();
        ctx.ellipse(0, 12, 14, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        // Tail
        ctx.fillStyle = '#ee7b54';
        ctx.beginPath();
        ctx.ellipse(-14, 4, 9, 5, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Body
        ctx.beginPath();
        ctx.ellipse(0, 4, 12, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Head + ears
        ctx.beginPath();
        ctx.arc(9, -6, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fbf5e6';
        ctx.beginPath();
        ctx.arc(13, -4, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#24362e';
        ctx.beginPath();
        ctx.arc(12, -8, 1.4, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'bunny':
        ctx.fillStyle = 'rgba(0,0,0,0.15)';
        ctx.beginPath();
        ctx.ellipse(0, 10, 9, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fbf5e6';
        ctx.beginPath();
        ctx.ellipse(0, 2, 8.5, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(-3, -10, 2.5, 6.5, -0.2, 0, Math.PI * 2);
        ctx.ellipse(3, -10, 2.5, 6.5, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      case 'otter':
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.beginPath();
        ctx.ellipse(0, 12, 13, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8b6346';
        ctx.beginPath();
        ctx.ellipse(0, 2, 11, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#d9bea0';
        ctx.beginPath();
        ctx.ellipse(0, 4, 6, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8b6346';
        ctx.beginPath();
        ctx.arc(0, -11, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#24362e';
        ctx.beginPath();
        ctx.arc(-3, -12, 1.4, 0, Math.PI * 2);
        ctx.arc(3, -12, 1.4, 0, Math.PI * 2);
        ctx.arc(0, -9, 1.8, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'butterfly': {
        const fl = 0.5 + 0.5 * Math.sin(this.elapsed * 14 + animal.phase);
        ctx.fillStyle = '#f6c959';
        ctx.beginPath();
        ctx.ellipse(-5 * fl, -2, 6 * fl, 4.5, -0.3, 0, Math.PI * 2);
        ctx.ellipse(5 * fl, -2, 6 * fl, 4.5, 0.3, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      default:
        break;
    }
    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D): void {
    const bob = this.isMoving ? Math.abs(Math.sin(this.walkCycle)) * 4.5 : Math.sin(this.elapsed * 2.5) * 1.2;
    const leg = this.isMoving ? Math.sin(this.walkCycle) * 5.5 : 0;
    const scaleX = 1 + this.squash * 0.16;
    const scaleY = 1 - this.squash * 0.14;

    ctx.save();
    ctx.translate(this.px, this.py);

    // Shadow
    ctx.fillStyle = 'rgba(20, 40, 28, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 15, 16, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.scale(scaleX, scaleY);
    ctx.translate(0, -bob);
    ctx.strokeStyle = '#24362e';
    ctx.lineWidth = 2.4;

    // Backpack (shown once collected!)
    if (this.worldState.hasBackpack) {
      const bx = this.facing === 'right' ? -13 : this.facing === 'left' ? 5 : -10;
      const bw = this.facing === 'left' || this.facing === 'right' ? 9 : 20;
      ctx.fillStyle = '#ee7b54';
      ctx.beginPath();
      ctx.roundRect(bx, -10, bw, 17, 4);
      ctx.fill();
      ctx.stroke();
    }

    // Boots / Legs
    ctx.fillStyle = '#5c4130';
    ctx.beginPath();
    ctx.roundRect(-9, 7 + leg * 0.5, 7, 8, 3);
    ctx.roundRect(2, 7 - leg * 0.5, 7, 8, 3);
    ctx.fill();
    ctx.stroke();

    // Torso (warm cream shirt)
    ctx.fillStyle = '#fbf5e6';
    ctx.beginPath();
    ctx.roundRect(-11, -9, 22, 19, 7);
    ctx.fill();
    ctx.stroke();

    // Mint green scarf
    const scarfWave = Math.sin(this.elapsed * 5 + (this.isMoving ? 3 : 0)) * 2.5;
    ctx.fillStyle = '#7fd1ae';
    ctx.beginPath();
    ctx.roundRect(-11, -11, 22, 6, 3);
    ctx.fill();
    ctx.stroke();
    if (this.facing !== 'up') {
      ctx.beginPath();
      ctx.moveTo(4, -7);
      ctx.lineTo(10 + scarfWave, 4);
      ctx.lineTo(4 + scarfWave * 0.6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Head
    ctx.fillStyle = '#f6cfb0';
    ctx.beginPath();
    ctx.arc(0, -21, 13.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tousled chestnut hair
    ctx.fillStyle = '#7c4c32';
    ctx.beginPath();
    ctx.arc(0, -24, 14, Math.PI * 0.92, Math.PI * 2.08);
    ctx.quadraticCurveTo(10, -26, 13, -18);
    ctx.lineTo(10, -24);
    ctx.quadraticCurveTo(0, -29, -10, -23);
    ctx.lineTo(-13, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cute face eyes & blush (unless facing away)
    if (this.facing !== 'up') {
      const ex = this.facing === 'right' ? 3 : this.facing === 'left' ? -3 : 0;
      ctx.fillStyle = '#24362e';
      ctx.beginPath();
      ctx.arc(-4.5 + ex, -19, 1.8, 0, Math.PI * 2);
      ctx.arc(4.5 + ex, -19, 1.8, 0, Math.PI * 2);
      ctx.fill();
      // Rosy cheeks
      ctx.fillStyle = 'rgba(238, 123, 84, 0.38)';
      ctx.beginPath();
      ctx.ellipse(-7.5 + ex, -15.5, 3, 1.8, 0, 0, Math.PI * 2);
      ctx.ellipse(7.5 + ex, -15.5, 3, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawInteractionIndicator(ctx: CanvasRenderingContext2D, item: InteractableDef): void {
    const bob = Math.sin(this.elapsed * 5) * 4;
    const x = item.x;
    const y = item.y - 44 + bob;
    const text = `[E] ${item.promptText}`;

    ctx.save();
    ctx.font = '600 13px "DM Sans", sans-serif';
    const w = Math.max(82, ctx.measureText(text).width + 24);
    const h = 30;

    // Warm cream tag
    ctx.fillStyle = 'rgba(251, 245, 230, 0.96)';
    ctx.strokeStyle = '#24362e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, 10);
    ctx.fill();
    ctx.stroke();

    // Small downward pointer triangle
    ctx.beginPath();
    ctx.moveTo(x - 6, y + h / 2 - 1);
    ctx.lineTo(x + 6, y + h / 2 - 1);
    ctx.lineTo(x, y + h / 2 + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#22352c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }
}
