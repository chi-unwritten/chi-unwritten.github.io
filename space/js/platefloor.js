/* ==========================================================================
   Platefloor — the live floor field for Rooms XLI–L (works 35–44) of the 3D
   gallery. Each of the ten works is a still plate; its floor is the same
   plate, quietly alive. The colour does not move: a fine light breathes in
   the grain, and one slow swell passes through the field — level across the
   sheet, or outward from the middle where the work is built on rings.
   A small base image (assets/floor_XX.jpg, 300 × 400) is sampled into a low
   grid, stepped gently at a few frames a second, and lifted to a canvas that
   becomes a THREE.CanvasTexture on the floor.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const LW = 150, LH = 200;                 // the low grid the field is computed on
const FPS = 10;                           // ten repaints a second is enough for a slow breath

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Platefloor {
  constructor({ src, seed = 35, w = 480, h = 640, anisotropy = 4, gain = 1.0, amp = 0.06, swell = 0.045, mode = "level", rate = 1.0 } = {}) {
    this.W = w; this.H = h;
    this.canvas = document.createElement("canvas");
    this.canvas.width = w;
    this.canvas.height = h;
    this.ctx = this.canvas.getContext("2d");

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.generateMipmaps = true;
    this.texture.anisotropy = anisotropy;

    this.lowCanvas = document.createElement("canvas");
    this.lowCanvas.width = LW;
    this.lowCanvas.height = LH;
    this.lowCtx = this.lowCanvas.getContext("2d");
    this.lowImg = this.lowCtx.createImageData(LW, LH);
    const d = this.lowImg.data;
    for (let i = 3; i < d.length; i += 4) d[i] = 255;

    this.gain = gain;
    this.amp = amp;
    this.swell = swell;
    this.mode = mode;
    this.rate = rate;

    // per-cell constants: a phase for the fine breathing light, and the distance from the middle
    const N = LW * LH;
    this.ph = new Float32Array(N);
    this.rad = new Float32Array(N);
    this.row = new Float32Array(N);
    const rng = mulberry32(seed * 131 + 7);
    for (let j = 0; j < LH; j++) {
      const y = (j + 0.5) / LH - 0.5;
      for (let i = 0; i < LW; i++) {
        const x = (i + 0.5) / LW - 0.5;
        const q = j * LW + i;
        this.ph[q] = rng() * Math.PI * 2;
        this.rad[q] = Math.hypot(x, y * 0.75);
        this.row[q] = y;
      }
    }

    this.ready = false;
    this.lastT = -1;

    // until the base arrives the floor is the dark of the room
    this.ctx.fillStyle = "#0a0a0c";
    this.ctx.fillRect(0, 0, w, h);

    const im = new Image();
    im.onload = () => { this._sample(im); };
    im.onerror = () => {};
    im.src = src;
  }

  _sample(im) {
    this.lowCtx.drawImage(im, 0, 0, LW, LH);
    const d = this.lowCtx.getImageData(0, 0, LW, LH).data;
    this.base = new Uint8ClampedArray(d);
    this.ready = true;
    this.lastT = -1;
    this.paint(0);
  }

  paint(t) {
    if (!this.ready) return;
    const d = this.lowImg.data, base = this.base;
    const ph = this.ph, rad = this.rad, row = this.row;
    const g = this.gain, amp = this.amp, sw = this.swell;
    const N = LW * LH;
    const wt = t * 0.6 * this.rate;
    const ws = t * 0.32 * this.rate;
    const radial = this.mode === "radial";
    const ks = 2.0 * Math.PI * 3.4;
    for (let q = 0; q < N; q++) {
      const o = q * 4;
      const lum = (base[o] * 0.3 + base[o + 1] * 0.59 + base[o + 2] * 0.11) / 255;
      const glint = Math.sin(wt + ph[q]);                         // fine breathing light in the grain
      const swellV = radial
        ? Math.sin(rad[q] * ks - ws * 2.2)
        : Math.sin(row[q] * 9.0 - ws * 2.0 + Math.sin(rad[q] * 5.0) * 0.5);
      const f = g * (1.0 + amp * glint * (0.30 + 0.70 * lum) + sw * swellV);
      d[o] = base[o] * f;
      d[o + 1] = base[o + 1] * f;
      d[o + 2] = base[o + 2] * f;
    }
    this.lowCtx.putImageData(this.lowImg, 0, 0);
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(this.lowCanvas, 0, 0, LW, LH, 0, 0, this.W, this.H);
    this.texture.needsUpdate = true;
  }

  /* called from the gallery loop with the gallery clock (seconds) */
  update(elapsed, visible) {
    if (!visible || !this.ready) return;
    if (elapsed - this.lastT < 1 / FPS) return;
    this.lastT = elapsed;
    this.paint(elapsed);
  }
}
