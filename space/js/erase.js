/* ==========================================================================
   Where the Light Erased Itself (빛이 스스로를 지운 자리), 2026 — CHI
   Live floor field for Room XXIII of the 3D gallery. The same field as the
   still plate (downloads/code/sample_17.py): on the dark lattice a cool light
   stands beyond the west wall and a warm light beyond the east wall, face to
   face at the same height. Each pushes round arcs inward; where the two
   lights meet a cell at equal strength they do not add but subtract — the
   cell goes dark. Along the exact middle of the room the two lights are
   always equally far away, so the whole line is left at zero light: a dark
   seam that the arcs die into from either side, with paired blue and amber
   arcs standing beside it. Drawn into a canvas that becomes a
   THREE.CanvasTexture on the floor of the room — the same field, still
   cancelling under your feet.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const COLS = 48, ROWS = 60;
const PITCH = 5, GAP = 2;
const W = COLS * PITCH, H = ROWS * PITCH;   // 240 × 300
const FRAMES = 24;
const LOOP = 3.3;                           // seconds per turn (24 × 137.5 ms)

const COOL = [
  [6, 8, 15], [14, 22, 42], [26, 44, 82], [46, 78, 130],
  [84, 126, 186], [140, 176, 224], [206, 224, 245], [255, 232, 184],
];
const WARM = [
  [6, 8, 15], [24, 16, 14], [54, 33, 20], [96, 60, 30],
  [146, 96, 50], [196, 140, 76], [236, 184, 116], [255, 232, 184],
];
const K = COOL.length;

// the 480 × 600 reference plate (the same numbers as the still plate)
const ART_W = 480, ART_H = 600;
const SRC_L = [-140, 300];                  // WEST wall beyond — the cool light
const SRC_R = [620, 300];                   // EAST wall beyond — the warm light
const LAM = 130.0, THETA0 = 2.90;
const CREST = 16.0, REACH = 520.0;
const GAMMA = 0.70, HEADROOM = 1.0 / 0.72;

export class Erase {
  constructor({ anisotropy = 4 } = {}) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = this.canvas.getContext("2d");
    this.img = this.ctx.createImageData(W, H);

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.texture.anisotropy = anisotropy;

    // per-cell distances from the two lights
    const NC = COLS * ROWS;
    this.rl = new Float32Array(NC);
    this.rr = new Float32Array(NC);
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const x = (i + 0.5) * ART_W / COLS, y = (j + 0.5) * ART_H / ROWS;
        const q = j * COLS + i;
        this.rl[q] = Math.hypot(x - SRC_L[0], y - SRC_L[1]);
        this.rr[q] = Math.hypot(x - SRC_R[0], y - SRC_R[1]);
      }
    }
    this.al = new Float32Array(NC);
    this.ar = new Float32Array(NC);
    for (let q = 0; q < NC; q++) {
      this.al[q] = Math.exp(-this.rl[q] / REACH);
      this.ar[q] = Math.exp(-this.rr[q] / REACH);
    }

    // pixel → cell lookup (the gaps stay background)
    this.pixCell = new Int16Array(W * H).fill(-1);
    for (let y = 0; y < H; y++) {
      const j = Math.floor(y / PITCH), gy = y % PITCH;
      for (let x = 0; x < W; x++) {
        const i = Math.floor(x / PITCH), gx = x % PITCH;
        if (gx >= GAP && gy >= GAP) this.pixCell[y * W + x] = j * COLS + i;
      }
    }

    // colour lookups (level → r, g, b), one for each light
    this.lutC = new Uint8Array(K * 3);
    this.lutW = new Uint8Array(K * 3);
    for (let k = 0; k < K; k++) {
      this.lutC[k * 3] = COOL[k][0]; this.lutC[k * 3 + 1] = COOL[k][1]; this.lutC[k * 3 + 2] = COOL[k][2];
      this.lutW[k * 3] = WARM[k][0]; this.lutW[k * 3 + 1] = WARM[k][1]; this.lutW[k * 3 + 2] = WARM[k][2];
    }

    this.level = new Uint8Array(NC);
    this.warm = new Uint8Array(NC);
    this.lastK = -1;

    // the peak of the field, to set the headroom the same way as the plate
    this.peak = 1e-9;
    this._buf = new Float32Array(NC);
    this.fieldInto(this._buf, 0);
    this.advance(0);
    this.paint();
    this.texture.needsUpdate = true;
  }

  /* one frame of the field: the two lights pushing in toward the middle; where they meet, they subtract */
  fieldInto(buf, k) {
    const t = k / FRAMES;
    const wr = 2 * Math.PI / LAM;
    const ph = 2 * Math.PI * t;
    const rl = this.rl, rr = this.rr, al = this.al, ar = this.ar;
    let peak = 0;
    for (let q = 0; q < buf.length; q++) {
      const cl = 0.5 + 0.5 * Math.cos(rl[q] * wr - ph + THETA0);
      const cr = 0.5 + 0.5 * Math.cos(rr[q] * wr - ph + THETA0);
      const a = al[q] * Math.pow(cl, CREST);
      const b = ar[q] * Math.pow(cr, CREST);
      const I = Math.abs(a - b);
      buf[q] = I;
      if (I > peak) peak = I;
    }
    if (peak > this.peak) this.peak = peak;
  }

  /* step the field to frame k of the turn */
  advance(k) {
    if (k === this.lastK) return;
    this.lastK = k;
    this.fieldInto(this._buf, k);
  }

  paint() {
    const buf = this._buf, d = this.img.data, pc = this.pixCell;
    const lv = this.level, wm = this.warm;
    const wr = 2 * Math.PI / LAM;
    const ph = 2 * Math.PI * (Math.max(0, this.lastK) / FRAMES);
    const scale = HEADROOM / this.peak;
    const rl = this.rl, rr = this.rr, al = this.al, ar = this.ar;
    for (let q = 0; q < buf.length; q++) {
      let v = buf[q] * scale;
      if (v > 1) v = 1;
      v = v > 0 ? Math.pow(v, GAMMA) : 0;
      let idx = Math.floor(v * (K - 0.001));
      if (idx < 0) idx = 0;
      if (idx > K - 1) idx = K - 1;
      lv[q] = idx;
      // which light was left standing — the same comparison as the field
      const a = al[q] * Math.pow(0.5 + 0.5 * Math.cos(rl[q] * wr - ph + THETA0), CREST);
      const b = ar[q] * Math.pow(0.5 + 0.5 * Math.cos(rr[q] * wr - ph + THETA0), CREST);
      wm[q] = b > a ? 1 : 0;
    }
    const lutC = this.lutC, lutW = this.lutW;
    for (let p = 0, n = W * H; p < n; p++) {
      const q = pc[p];
      let r, g, b;
      if (q < 0) { r = COOL[0][0]; g = COOL[0][1]; b = COOL[0][2]; }
      else {
        const k = lv[q];
        if (wm[q]) { r = lutW[k * 3]; g = lutW[k * 3 + 1]; b = lutW[k * 3 + 2]; }
        else { r = lutC[k * 3]; g = lutC[k * 3 + 1]; b = lutC[k * 3 + 2]; }
      }
      d[p * 4] = r; d[p * 4 + 1] = g; d[p * 4 + 2] = b; d[p * 4 + 3] = 255;
    }
    this.ctx.putImageData(this.img, 0, 0);
  }

  /* called from the gallery loop with the gallery clock (seconds) */
  update(elapsed, visible) {
    if (!visible) return;
    const k = Math.floor(((elapsed % LOOP) / LOOP) * FRAMES) % FRAMES;
    if (k === this.lastK) return;
    this.advance(k);
    this.paint();
    this.texture.needsUpdate = true;
  }
}
