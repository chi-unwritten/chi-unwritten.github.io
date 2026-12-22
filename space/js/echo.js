/* ==========================================================================
   Where the Light Echoed (빛이 메아리친 자리), 2026 — CHI
   Live floor field for Room XXII of the 3D gallery. The same field as the
   still plate (downloads/code/sample_16.py): on the dark lattice a light
   enters from beyond the lower-left edge, and the two walls of the room —
   the left and right edges — send it back, again and again, a little
   weaker and a little later at every bounce. The returned arcs cross the
   first arc and weave into a net; amber appears only where several
   returns meet in one cell. Drawn into a canvas that becomes a
   THREE.CanvasTexture on the floor of the room — the same field, still
   returning under your feet.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const COLS = 48, ROWS = 60;
const PITCH = 5, GAP = 2;
const W = COLS * PITCH, H = ROWS * PITCH;   // 240 × 300
const FRAMES = 24;
const LOOP = 2.64;                          // seconds per turn (24 × 110 ms)

const RAMP = [
  [6, 8, 15], [14, 22, 42], [26, 44, 82], [46, 78, 130],
  [84, 126, 186], [140, 176, 224], [206, 224, 245], [255, 232, 184],
];
const K = RAMP.length;

// the 480 × 600 reference plate (the same numbers as the still plate)
const ART_W = 480, ART_H = 600;
const SRC = [-50, 620];
const WALL_L = 0, WALL_R = ART_W;
const LAM = 46.0, THETA0 = 0.55;
const RHO = 0.84, LAG = 0.22, BOUNCES = 6;
const CREST = 12.0, REACH = 520.0;
const GAMMA = 0.70, HEADROOM = 1.0 / 0.72;

// the places the light returns from: the source, then mirrored across left, right, left, right...
function imageX() {
  const xs = [SRC[0]];
  let x = SRC[0];
  for (let n = 0; n < BOUNCES - 1; n++) {
    x = (n % 2 === 0) ? (2 * WALL_L - x) : (2 * WALL_R - x);
    xs.push(x);
  }
  return xs;
}

export class Echo {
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

    // per-cell distances from each return place
    const NC = COLS * ROWS;
    const xs = imageX();
    this.IMG = xs.length;
    this.rn = [];
    for (let n = 0; n < xs.length; n++) this.rn.push(new Float32Array(NC));
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const x = (i + 0.5) * ART_W / COLS, y = (j + 0.5) * ART_H / ROWS;
        const q = j * COLS + i;
        for (let n = 0; n < xs.length; n++) {
          this.rn[n][q] = Math.hypot(x - xs[n], y - SRC[1]);
        }
      }
    }
    this.amp = new Float64Array(xs.length);
    for (let n = 0; n < xs.length; n++) this.amp[n] = Math.pow(RHO, n);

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

    this.level = new Uint8Array(NC);
    this.lastK = -1;

    // the peak of the field, to set the headroom the same way as the plate
    this.peak = 1e-9;
    this._buf = new Float32Array(NC);
    this.fieldInto(this._buf, 0);
    this.advance(0);
    this.paint();
    this.texture.needsUpdate = true;
  }

  /* one frame of the field: the first light and every light returned from the two walls */
  fieldInto(buf, k) {
    const t = k / FRAMES;
    const wr = 2 * Math.PI / LAM;
    const ph = 2 * Math.PI * t;
    const rn = this.rn, amp = this.amp;
    let peak = 0;
    for (let q = 0; q < buf.length; q++) {
      let I = 0;
      for (let n = 0; n < rn.length; n++) {
        const rr = rn[n][q];
        const th = rr * wr - ph + THETA0 + n * LAG;
        const c = 0.5 + 0.5 * Math.cos(th);
        I += amp[n] * Math.pow(c, CREST) * Math.exp(-rr / REACH);
      }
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
    const buf = this._buf, d = this.img.data, pc = this.pixCell, lut = this.lut, lv = this.level;
    const scale = HEADROOM / this.peak;
    for (let q = 0; q < buf.length; q++) {
      let v = buf[q] * scale;
      if (v > 1) v = 1;
      v = v > 0 ? Math.pow(v, GAMMA) : 0;
      let idx = Math.floor(v * (K - 0.001));
      if (idx < 0) idx = 0;
      if (idx > K - 1) idx = K - 1;
      lv[q] = idx;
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
