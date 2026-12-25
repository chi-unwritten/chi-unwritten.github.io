/* ==========================================================================
   Where the Colour Turns (색이 도는 자리), 2026 — CHI
   Live floor field for Room XL of the 3D gallery. The same field as the
   looping GIF (code/sample_34.py). After the pigment settled into the paper
   of the thirty-third, this is one turn of that pigment while it was still
   adrift in water: on a dark indigo ground, two arms of a swirl turn against
   each other while round rings push outward from the centre. Where a ring
   meets an arm, pigment gathers into a bright crescent; only the hottest
   core turns to warm gold. One turn ends exactly where it began — the last
   frame is the first, and the step from the end back to the start is laid
   down at the same size as any other step, so the turn has neither seam nor
   end.
   Drawn into a canvas that becomes a THREE.CanvasTexture on the floor.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const W = 720, H = 960;
const LW = 150, LH = 200;                     // low-res field, lifted smoothly to the canvas
const FRAMES = 40;
const LOOP = 2.2;                             // seconds per turn (the GIF's twenty frames × 110 ms)

// the art plane is 4:5 — width 0.8, height 1.0 (height is 1.0)
const ART_W = 0.8;
const CX = 0.022, CY = 0.0;

// deep indigo ground → ultramarine → azure → porcelain → warm pearl
const STOPS = [
  [0.00, [6, 8, 18]],
  [0.16, [10, 18, 40]],
  [0.32, [16, 30, 68]],
  [0.48, [28, 58, 116]],
  [0.62, [48, 92, 158]],
  [0.74, [78, 128, 196]],
  [0.84, [122, 168, 222]],
  [0.92, [174, 204, 236]],
  [1.00, [252, 232, 188]],
];

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* smooth colour ramp → LUT (512 × 3) */
function smoothLut(n = 512) {
  const lut = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    let k = 0;
    while (k < STOPS.length - 2 && x > STOPS[k + 1][0]) k++;
    const a = STOPS[k], b = STOPS[k + 1];
    const t = clamp((x - a[0]) / (b[0] - a[0]), 0, 1);
    lut[i * 3] = Math.round(a[1][0] + (b[1][0] - a[1][0]) * t);
    lut[i * 3 + 1] = Math.round(a[1][1] + (b[1][1] - a[1][1]) * t);
    lut[i * 3 + 2] = Math.round(a[1][2] + (b[1][2] - a[1][2]) * t);
  }
  return lut;
}

export class Colourturns {
  constructor({ anisotropy = 4, seed = 34 } = {}) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = W;
    this.canvas.height = H;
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

    // per-cell constants of the field: the three phases (cos/sin pre-taken) and the envelope
    const N = LW * LH;
    this.c1 = new Float32Array(N); this.s1 = new Float32Array(N);
    this.c2 = new Float32Array(N); this.s2 = new Float32Array(N);
    this.c3 = new Float32Array(N); this.s3 = new Float32Array(N);
    this.env = new Float32Array(N);
    this.core = new Float32Array(N);
    for (let j = 0; j < LH; j++) {
      const Y = (j + 0.5) / LH - 0.5 - CY;
      for (let i = 0; i < LW; i++) {
        const X = ((i + 0.5) / LW - 0.5) * ART_W - CX;
        const q = j * LW + i;
        const R = Math.hypot(X, Y);
        const TH = Math.atan2(Y, X);
        const p1 = 2.0 * TH + (2.0 * Math.PI * R) / 0.105;
        const p2 = 2.0 * TH - (2.0 * Math.PI * R) / 0.160 + 1.1;
        const p3 = (2.0 * Math.PI * R) / 0.072 + 0.4;
        this.c1[q] = Math.cos(p1); this.s1[q] = Math.sin(p1);
        this.c2[q] = Math.cos(p2); this.s2[q] = Math.sin(p2);
        this.c3[q] = Math.cos(p3); this.s3[q] = Math.sin(p3);
        const r = R / 0.30;
        this.env[q] = Math.exp(-(r * r) * (r * r));               // exp(-(R/0.30)^4)
        const rc = R / 0.045;
        this.core[q] = Math.exp(-rc * rc);                         // exp(-(R/0.045)^2)
      }
    }

    this.lut = smoothLut();

    // a fine static tooth over the field, like the grain of the archival still
    this.tooth = this._tooth(seed + 341);

    this.lastK = -1;
    this.frames = FRAMES;
    this.paint(0);
    this.lastK = 0;
  }

  _tooth(tseed) {
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d");
    const img = g.createImageData(W, H);
    const d = img.data;
    const rng = mulberry32(tseed);
    for (let i = 0; i < d.length; i += 4) {
      const v = 128 + Math.round((rng() - 0.5) * 46);
      d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  /* the field at turn t (0..1) → the low-res canvas */
  _field(t) {
    const wv = 2 * Math.PI * t;
    const cw = Math.cos(wv), sw = Math.sin(wv);
    const d = this.lowImg.data, lut = this.lut;
    const c1 = this.c1, s1 = this.s1, c2 = this.c2, s2 = this.s2, c3 = this.c3, s3 = this.s3;
    const env = this.env, core = this.core;
    const N = LW * LH;
    for (let q = 0; q < N; q++) {
      const a1 = c1[q] * cw + s1[q] * sw;        // cos(p1 − wv)
      const a2 = c2[q] * cw - s2[q] * sw;        // cos(p2 + wv)
      const rad = c3[q] * cw + s3[q] * sw;       // cos(p3 − wv)
      const f = 0.46 * a1 + 0.34 * a2 + 0.30 * rad;
      let inten = 0.5 + 0.5 * Math.tanh(1.6 * f);
      inten = inten * (0.18 + 0.82 * env[q]) + 0.55 * core[q] * env[q];
      inten = clamp(inten, 0, 1);
      const k = (inten * 511) | 0;
      const o = q * 4, l = k * 3;
      d[o] = lut[l]; d[o + 1] = lut[l + 1]; d[o + 2] = lut[l + 2];
    }
    this.lowCtx.putImageData(this.lowImg, 0, 0);
  }

  paint(k) {
    const t = (k % FRAMES) / FRAMES;
    const ctx = this.ctx;
    this._field(t);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(this.lowCanvas, 0, 0, LW, LH, 0, 0, W, H);

    // the fine tooth — a quiet archival grain over the smooth field
    ctx.globalCompositeOperation = "overlay";
    ctx.globalAlpha = 0.20;
    ctx.drawImage(this.tooth, 0, 0);

    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    this.texture.needsUpdate = true;
  }

  /* called from the gallery loop with the gallery clock (seconds) */
  update(elapsed, visible) {
    if (!visible) return;
    const k = Math.floor(((elapsed % LOOP) / LOOP) * FRAMES) % FRAMES;
    if (k === this.lastK) return;
    this.lastK = k;
    this.paint(k);
  }
}
