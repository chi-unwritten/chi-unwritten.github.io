/* ==========================================================================
   Where the Breath Became Colour (숨이 색이 된 자리), 2026 — CHI
   Live floor field for Room XXXIX of the 3D gallery. The same field as the
   still plate (code/sample_33.py). After the thirty-first and the
   thirty-second the breath that had been only light soaks into the paper
   and becomes pigment: a deep sea of indigo covers the sheet — thin and pale
   above, where the grain of the paper shows, sinking to near-black blue
   below — and only where the breath passed does a thin path of bare paper lie
   open, ringed by hair-fine waterlines, with two drops of pigment left like
   small islands. Where the wave arrived, the moment it reached hardens into
   the sediment pattern of the pigment (concentric rings around each drop,
   rings slipping past one another where two waves meet), and along the edge
   of the breath's path a thin warmth of burnt sienna remains.

   The painting does not go out: colour stays on the paper. So the floor is
   the sea at rest and quietly alive — the arrival contours of the wave drift
   slowly outward again as a faint deepening of the sediment rings, the path
   of bare paper breathes with a soft bloom, and dust glints on the pale
   margins.
   Drawn into a canvas that becomes a THREE.CanvasTexture on the floor.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const W = 720, H = 960;
const LW = 225, LH = 300;                      // mask grid (floor_33_masks.png)
const FRAMES = 220;
const LOOP = 44.0;                             // seconds per slow turn of the wave contours

const BASE_URL = "assets/floor_33.jpg";
const MASK_URL = "assets/floor_33_masks.png";

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Breathcolour {
  constructor({ anisotropy = 4, seed = 33 } = {}) {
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

    // the pulse layer: the wave's arrival contour, drifting slowly outward again
    this.pulseCanvas = document.createElement("canvas");
    this.pulseCanvas.width = LW;
    this.pulseCanvas.height = LH;
    this.pulseCtx = this.pulseCanvas.getContext("2d");
    this.pulseImg = this.pulseCtx.createImageData(LW, LH);

    // the channel layer: the path of bare paper, a soft bloom that breathes
    this.chanCanvas = document.createElement("canvas");
    this.chanCanvas.width = LW;
    this.chanCanvas.height = LH;
    this.chanCtx = this.chanCanvas.getContext("2d");
    this.chanImg = this.chanCtx.createImageData(LW, LH);

    this.cA = null;      // reach · cos Φ  (bipolar)
    this.sA = null;      // reach · sin Φ  (bipolar)
    this.chA = null;     // the breath channel (0..1)
    this.maskReady = false;
    this.baseReady = false;

    // dust on the pale margins
    this.dust = [];
    const rng = mulberry32(seed * 977 + 33);
    for (let i = 0; i < 150; i++) {
      const warm = rng() < 0.45;
      this.dust.push({
        x: rng() * W, y: rng() * H,
        r: 0.5 + 1.15 * rng(),
        a: 0.10 + 0.26 * Math.pow(rng(), 1.6),
        ph: rng() * 6.2832,
        sp: 1 + Math.floor(rng() * 2),
        rgb: warm ? "250,236,214" : (rng() < 0.5 ? "188,214,242" : "170,222,212"),
      });
    }

    this._load();
    this.paint(0);
    this.lastK = 0;
  }

  _load() {
    try {
      const base = new Image();
      base.onload = () => { this.baseReady = true; this.lastK = -1; };
      base.src = BASE_URL;
      this.base = base;

      const mask = new Image();
      mask.onload = () => {
        try {
          const c = document.createElement("canvas");
          c.width = LW; c.height = LH;
          const g = c.getContext("2d");
          g.drawImage(mask, 0, 0, LW, LH);
          const px = g.getImageData(0, 0, LW, LH).data;
          const N = LW * LH;
          this.cA = new Float32Array(N);
          this.sA = new Float32Array(N);
          this.chA = new Float32Array(N);
          const cd = this.chanImg.data;
          for (let q = 0; q < N; q++) {
            this.cA[q] = (px[q * 4] - 128) / 127;
            this.sA[q] = (px[q * 4 + 1] - 128) / 127;
            const ch = px[q * 4 + 2] / 255;
            this.chA[q] = ch;
            cd[q * 4] = 250; cd[q * 4 + 1] = 244; cd[q * 4 + 2] = 232;
            cd[q * 4 + 3] = Math.round(255 * clamp(ch, 0, 1));
          }
          this.chanCtx.putImageData(this.chanImg, 0, 0);
          this.maskReady = true;
          this.lastK = -1;
        } catch (e) { /* the mask could not be read — the sea simply stays still */ }
      };
      mask.src = MASK_URL;
      this.mask = mask;
    } catch (e) { /* no images available — the floor stays a quiet dark */ }
  }

  /* the arrival contour, drifting one slow period outward */
  _pulse(tau) {
    const ct = Math.cos(tau), st = Math.sin(tau);
    const cA = this.cA, sA = this.sA;
    const d = this.pulseImg.data;
    const N = LW * LH;
    for (let q = 0; q < N; q++) {
      const v = cA[q] * ct + sA[q] * st;       // reach · cos(Φ − 2πt)
      const o = q * 4;
      if (v > 0) {
        // the passing contour deepens the indigo, as the sediment did in the plate
        const a = Math.min(0.24, 0.24 * v);
        d[o] = 5; d[o + 1] = 9; d[o + 2] = 26;
        d[o + 3] = Math.round(255 * a);
      } else {
        // and behind it the sea lifts a very little toward the pale blue
        const a = Math.min(0.065, 0.055 * -v);
        d[o] = 128; d[o + 1] = 160; d[o + 2] = 222;
        d[o + 3] = Math.round(255 * a);
      }
    }
    this.pulseCtx.putImageData(this.pulseImg, 0, 0);
  }

  paint(k) {
    const t = (k % FRAMES) / FRAMES;
    const tau = 2 * Math.PI * t;
    const ctx = this.ctx;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    // 1) the sea of pigment
    if (this.baseReady) {
      ctx.drawImage(this.base, 0, 0, W, H);
    } else {
      ctx.fillStyle = "#0b1330";
      ctx.fillRect(0, 0, W, H);
    }

    // 2) the arrival contour drifting slowly outward — a quiet deepening of the rings
    if (this.maskReady) {
      this._pulse(tau);
      ctx.drawImage(this.pulseCanvas, 0, 0, LW, LH, 0, 0, W, H);

      // 3) the path of bare paper breathes with a soft bloom
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.15 + 0.12 * Math.sin(tau);
      ctx.drawImage(this.chanCanvas, 0, 0, LW, LH, 0, 0, W, H);
    }

    // 4) dust glints on the pale margins
    ctx.globalCompositeOperation = "lighter";
    for (const p of this.dust) {
      const tw = 0.5 + 0.5 * Math.sin(tau * p.sp + p.ph);
      const a = p.a * (0.25 + 0.75 * tw);
      if (a < 0.012) continue;
      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(${p.rgb},${a.toFixed(4)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, 6.2832);
      ctx.fill();
    }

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
