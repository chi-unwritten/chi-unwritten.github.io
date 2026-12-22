/* ==========================================================================
   Where the Light Lingered (빛이 머문 자리), 2026 — CHI
   Live floor field for Room XX of the 3D gallery. The same field as the
   looping GIF (downloads/code/sample_14.py): a lattice of small squares on
   a dark ground, two waves of light entering from either side of the frame,
   and a cell memory that keeps half of what it had. The light that has just
   arrived is warm; as it cools it turns blue. Where the two waves meet in a
   cell that cell burns amber. Drawn into a canvas that becomes a
   THREE.CanvasTexture on the floor of the room — the same field, still
   turning, under your feet.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const COLS = 48, ROWS = 60;
const PITCH = 5, GAP = 2;
const W = COLS * PITCH, H = ROWS * PITCH;   // 240 × 300
const FRAMES = 20;
const LOOP = 2.2;                           // seconds per turn (20 × 110 ms)

const RAMP = [
  [6, 8, 15], [14, 22, 42], [26, 44, 82], [46, 78, 130],
  [84, 126, 186], [140, 176, 224], [206, 224, 245], [255, 232, 184],
];
const K = RAMP.length;

// the 480 × 600 reference plate
const ART_W = 480, ART_H = 600;
const SOURCES = [[-40, 150], [520, 450]];
const LAM = [90, 78], CYCLES = [1, 1];
const CREST = 4.0, REACH = 550.0, DECAY = 0.50, MMAX = 1.10, GAMMA = 0.80;
const BURN = 6;                             // turns run before the first frame is shown

export class Afterglow {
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

    // per-cell geometry: distance and reach of the two lights
    const NC = COLS * ROWS;
    this.r0 = new Float32Array(NC);
    this.a0 = new Float32Array(NC);
    this.r1 = new Float32Array(NC);
    this.a1 = new Float32Array(NC);
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const x = (i + 0.5) * ART_W / COLS, y = (j + 0.5) * ART_H / ROWS;
        const q = j * COLS + i;
        const d0 = Math.hypot(x - SOURCES[0][0], y - SOURCES[0][1]);
        const d1 = Math.hypot(x - SOURCES[1][0], y - SOURCES[1][1]);
        this.r0[q] = d0; this.a0[q] = Math.exp(-d0 / REACH);
        this.r1[q] = d1; this.a1[q] = Math.exp(-d1 / REACH);
      }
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

    // colour lookup (level → r, g, b)
    this.lut = new Uint8Array(K * 3);
    for (let k = 0; k < K; k++) { this.lut[k * 3] = RAMP[k][0]; this.lut[k * 3 + 1] = RAMP[k][1]; this.lut[k * 3 + 2] = RAMP[k][2]; }

    this.M = new Float32Array(NC);
    this.level = new Uint8Array(NC);
    this.lastK = -1;

    // settle the memory so the first frame shown already belongs to a closed turn
    for (let c = 0; c < BURN; c++) for (let k = 0; k < FRAMES; k++) this.stepField(k);
    this.lastK = FRAMES - 1;
    this.advance(0);
    this.paint();
    this.texture.needsUpdate = true;
  }

  /* one frame of the field: the light on a cell now, or half of what it kept */
  stepField(k) {
    const t = k / FRAMES;
    const M = this.M;
    const w0 = 2 * Math.PI / LAM[0], w1 = 2 * Math.PI / LAM[1];
    const p0 = 2 * Math.PI * CYCLES[0] * t, p1 = 2 * Math.PI * CYCLES[1] * t;
    for (let q = 0; q < M.length; q++) {
      const g0 = Math.pow(0.5 + 0.5 * Math.cos(this.r0[q] * w0 - p0), CREST);
      const g1 = Math.pow(0.5 + 0.5 * Math.cos(this.r1[q] * w1 - p1), CREST);
      const I = this.a0[q] * g0 + this.a1[q] * g1;
      const keep = DECAY * M[q];
      M[q] = I > keep ? I : keep;
    }
  }

  /* step the memory forward until it stands at frame k of the turn */
  advance(k) {
    let guard = 0;
    while (this.lastK !== k && guard++ < FRAMES) {
      this.lastK = (this.lastK + 1) % FRAMES;
      this.stepField(this.lastK);
    }
  }

  paint() {
    const d = this.img.data, M = this.M, pc = this.pixCell, lut = this.lut, lv = this.level;
    for (let q = 0; q < M.length; q++) {
      let v = Math.min(M[q], MMAX) / MMAX;
      v = Math.pow(Math.max(0, v), GAMMA) * (K - 0.001);
      lv[q] = Math.max(0, Math.min(K - 1, Math.floor(v)));
    }
    for (let p = 0, n = W * H; p < n; p++) {
      const q = pc[p];
      const k = q < 0 ? 0 : lv[q];
      d[p * 4] = lut[k * 3]; d[p * 4 + 1] = lut[k * 3 + 1]; d[p * 4 + 2] = lut[k * 3 + 2]; d[p * 4 + 3] = 255;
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
