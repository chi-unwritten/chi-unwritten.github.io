/* ==========================================================================
   Breathing Grid (호흡하는 격자), 2026 — CHI
   Live canvas engine for the 3D gallery wall. The drawing is the same
   algorithm as the 2D catalogue (js/breathing-grid.js there): every thread's
   coordinate, period, wave and alpha is computed in each frame. Here it is
   drawn into a square canvas that becomes a THREE.CanvasTexture on a wall.
   The gaze — where the threads stand still and the red thread descends —
   follows the pointer in the room; when no pointer is on the work, the gaze
   drifts slowly across the cloth on its own, as if someone were looking.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const INK = "21,20,23";
const RUST = "146,64,45";
const PAPER = "#f3f0e9";

const LEVELS = 14;
const SEG = 30;
const ZONES = 6;
const THREADS = 118;

function hash01(i, salt) {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export class BreathingGrid {
  constructor({ size = 1024, anisotropy = 4 } = {}) {
    this.size = size;
    this.time = 0;            // seconds, advances while visible
    this.lastDraw = -1;
    this.minInterval = 1 / 26; // ~26 fps texture uploads
    this.running = true;

    this.canvas = document.createElement("canvas");
    this.canvas.width = this.canvas.height = size;
    this.ctx = this.canvas.getContext("2d");

    this.paper = document.createElement("canvas");
    this.paper.width = this.paper.height = size;

    this.pointer = {
      x: size * 0.615, y: size * 0.435,
      tx: size * 0.615, ty: size * 0.435,
      manual: false,
    };

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.texture.anisotropy = anisotropy;
    this.texture.needsUpdate = true;

    this._buildPaper();
    this._buildThreads();
    this._allocatePaths();
    this.draw(0);
  }

  /* --------------------------------------------------------------- paper */
  _buildPaper() {
    const S = this.size;
    const p = this.paper.getContext("2d");
    p.setTransform(1, 0, 0, 1, 0, 0);
    p.fillStyle = PAPER;
    p.fillRect(0, 0, S, S);

    // deterministic blotches so every visitor sees the same paper
    let seed = 20261218;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < 26; i++) {
      const cx = rnd() * S, cy = rnd() * S;
      const rr = (0.18 + rnd() * 0.45) * S;
      for (const ox of [-S, 0, S]) {
        for (const oy of [-S, 0, S]) {
          const g = p.createRadialGradient(cx + ox, cy + oy, 0, cx + ox, cy + oy, rr);
          g.addColorStop(0, "rgba(226,220,208," + (0.015 + rnd() * 0.035).toFixed(3) + ")");
          g.addColorStop(1, "rgba(226,220,208,0)");
          p.fillStyle = g;
          p.fillRect(cx + ox - rr, cy + oy - rr, rr * 2, rr * 2);
        }
      }
    }

    const img = p.getImageData(0, 0, S, S);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (rnd() - 0.5) * 8;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    p.putImageData(img, 0, 0);

    const g = p.createRadialGradient(S / 2, S / 2, S * 0.25, S / 2, S / 2, S * 0.78);
    g.addColorStop(0, "rgba(60,52,40,0)");
    g.addColorStop(1, "rgba(60,52,40,0.05)");
    p.fillStyle = g;
    p.fillRect(0, 0, S, S);
  }

  /* ------------------------------------------------------------- threads */
  _buildThreads() {
    const S = this.size;
    const W = S, H = S;
    this.MARGIN_X = Math.max(14, W * 0.056);
    this.TOP = Math.max(10, H * 0.05);
    this.BOT = H - Math.max(10, H * 0.05);
    this.SIG = Math.max(16, Math.min(W, H) * 0.062);
    this.SPACING = (W - this.MARGIN_X * 2) / (THREADS - 1);
    this.LW = Math.min(2.0, Math.max(0.95, Math.min(W, H) / 600));
    this.FADE = H * 0.075;

    const jitter = this.SPACING * 0.18;
    const threads = [];

    for (let i = 0; i < THREADS; i++) {
      const xb = this.MARGIN_X + i * this.SPACING + (hash01(i, 1) - 0.5) * jitter;
      const heavy = Math.pow(hash01(i, 9), 3.4);
      const y0 = this.TOP + H * 0.083 + H * 0.261 * Math.pow(1 - xb / W, 1.7)
               + H * 0.072 * (hash01(i, 7) - 0.5);
      const y1 = this.BOT - H * 0.067 - H * 0.261 * Math.pow(xb / W, 1.9)
               + H * 0.072 * (hash01(i, 8) - 0.5);

      if (y1 - y0 < H * 0.05) continue;

      threads.push({
        x: xb,
        amp: W * (0.0022 + 0.0083 * Math.pow(hash01(i, 2), 1.4)),
        f1: 0.9 + 1.7 * hash01(i, 3),
        f2: 2.4 + 3.6 * hash01(i, 4),
        p1: 6.2832 * hash01(i, 5),
        p2: 6.2832 * hash01(i, 6),
        y0: y0,
        y1: y1,
        a: 0.075 + 0.70 * heavy,
        ph: 6.2832 * hash01(i, 10),
      });
    }
    this.threads = threads;
  }

  _allocatePaths() {
    this.paths = [];
    for (let k = 0; k < LEVELS; k++) this.paths.push(new Path2D());
  }

  /* -------------------------------------------------------------- gaze */
  // u, v are 0..1 over the artwork as seen by the viewer (u = left→right)
  setGaze(u, v) {
    if (u == null || v == null) {
      this.pointer.manual = false;
      return;
    }
    const S = this.size;
    this.pointer.manual = true;
    this.pointer.tx = Math.max(0, Math.min(1, u)) * S;
    this.pointer.ty = Math.max(0, Math.min(1, v)) * S;
  }

  /* ------------------------------------------------------------- frame */
  // Called from the render loop with the gallery clock (seconds).
  update(now, visible) {
    if (!visible) return;
    if (now - this.lastDraw < this.minInterval) return;
    this.lastDraw = now;
    this.time += this.minInterval;
    this.draw(this.time);
    this.texture.needsUpdate = true;
  }

  draw(time) {
    const S = this.size, W = S, H = S;
    const ctx = this.ctx;
    const p = this.pointer;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(this.paper, 0, 0, W, H);

    // when nobody looks at the work, the gaze wanders on its own
    if (!p.manual) {
      p.tx = W * (0.615 + 0.055 * Math.sin(time * 0.085) + 0.020 * Math.sin(time * 0.21 + 1.2));
      p.ty = H * (0.435 + 0.050 * Math.sin(time * 0.118 + 0.7));
    }
    p.x += (p.tx - p.x) * 0.08;
    p.y += (p.ty - p.y) * 0.08;

    const paths = this.paths;
    for (let k = 0; k < LEVELS; k++) paths[k] = new Path2D();

    const breathT = time * 0.55;
    const sig2 = 2 * this.SIG * this.SIG;
    const perZone = Math.ceil(SEG / ZONES);

    for (let i = 0; i < this.threads.length; i++) {
      const th = this.threads[i];
      const s = Math.exp(-((th.x - p.x) * (th.x - p.x)) / sig2);
      const amp = th.amp * (1 - 0.93 * Math.pow(s, 3.2))
                * (1 + 0.10 * Math.sin(breathT + i * 0.21));
      const span = th.y1 - th.y0;

      const pts = [];
      for (let j = 0; j <= SEG; j++) {
        const t = j / SEG;
        const y = th.y0 + span * t;
        const wave = Math.sin(t * 6.2832 * th.f1 + th.p1 + time * 0.30)
                   + 0.42 * Math.sin(t * 6.2832 * th.f2 + th.p2 - time * 0.19);
        const x = th.x + amp * wave + amp * 0.35 * Math.sin(t * 0.9 + th.p1);
        pts.push([x, y]);
      }

      for (let z = 0; z < ZONES; z++) {
        const a0 = z * perZone;
        const a1 = Math.min(SEG, a0 + perZone);
        if (a1 <= a0) continue;

        let fade = 1;
        for (let f = a0; f <= a1; f++) {
          const fd = Math.min(1, (pts[f][1] - th.y0) / this.FADE, (th.y1 - pts[f][1]) / this.FADE);
          if (fd < fade) fade = fd;
        }
        fade = Math.pow(Math.max(0, fade), 0.75);

        const midT = ((a0 + a1) * 0.5) / SEG;
        const al = th.a * fade * (1 + 0.45 * s * s)
                 * (1 + 0.10 * Math.sin(midT * 6 + th.ph));
        if (al < 0.006) continue;

        const level = Math.min(LEVELS - 1, Math.floor(al * LEVELS));
        const path = paths[level];
        path.moveTo(pts[a0][0], pts[a0][1]);
        for (let q = a0 + 1; q <= a1; q++) path.lineTo(pts[q][0], pts[q][1]);
      }
    }

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = this.LW;
    for (let k = 0; k < LEVELS; k++) {
      const alpha = ((k + 0.5) / LEVELS) * 0.98;
      ctx.strokeStyle = "rgba(" + INK + "," + alpha.toFixed(3) + ")";
      ctx.stroke(paths[k]);
    }

    /* the gaze: one red thread */
    const rp = new Path2D();
    const rTop = this.TOP + H * 0.022, rBot = this.BOT - H * 0.022;
    for (let r = 0; r <= SEG; r++) {
      const tt = r / SEG;
      const yy = rTop + (rBot - rTop) * tt;
      const xx = p.x + 0.5 * Math.sin(tt * 4.0 + time * 0.2);
      if (r === 0) rp.moveTo(xx, yy); else rp.lineTo(xx, yy);
    }
    const grad = ctx.createLinearGradient(0, rTop, 0, rBot);
    grad.addColorStop(0, "rgba(" + RUST + ",0)");
    grad.addColorStop(0.18, "rgba(" + RUST + ",0.55)");
    grad.addColorStop(0.82, "rgba(" + RUST + ",0.55)");
    grad.addColorStop(1, "rgba(" + RUST + ",0)");
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(0.8, this.LW * 1.3);
    ctx.stroke(rp);

    /* one strand passes at the height of the gaze */
    const hp = new Path2D();
    const x0h = Math.max(12, W * 0.04), x1h = W - x0h;
    hp.moveTo(x0h, p.y);
    hp.lineTo(x1h, p.y);
    const hg = ctx.createLinearGradient(x0h, 0, x1h, 0);
    hg.addColorStop(0, "rgba(" + INK + ",0)");
    hg.addColorStop(0.5, "rgba(" + INK + ",0.16)");
    hg.addColorStop(1, "rgba(" + INK + ",0)");
    ctx.strokeStyle = hg;
    ctx.lineWidth = Math.max(0.6, this.LW * 0.8);
    ctx.stroke(hp);
  }
}
