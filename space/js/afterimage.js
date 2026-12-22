/* ==========================================================================
   Where the Afterimage Slipped (잔상이 어긋난 자리), 2026 — CHI
   Live floor field for Room XXI of the 3D gallery. The same field as the
   still plate (downloads/code/sample_15.py): a lattice of small squares on
   a dark ground; from beyond the lower-left edge of the frame arcs of light
   enter, and an afterimage follows each arc half a beat late. Where the two
   meet they fuse into one warm amber crest; farther on the afterimage
   slips, and the arc forks into two faint blue lines; the slip also drifts
   around the circumference, so an arc burns on one side and splits on the
   other. Drawn into a canvas that becomes a THREE.CanvasTexture on the
   floor of the room — the same field, still moving outward under your feet.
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
const LAM = 46.0, SLIP = 230.0, M_ANG = 1.0, THETA0 = 0.55;
const AMP = 0.95, CREST = 12.0, REACH = 760.0, ECHO_REACH = 900.0;
const GAMMA = 0.70, HEADROOM = 1.0 / 0.72;

export class Afterimage {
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

    // per-cell geometry: distance from the unseen light beyond the lower-left edge, and angle
    const NC = COLS * ROWS;
    this.r = new Float32Array(NC);
    this.phi = new Float32Array(NC);
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const x = (i + 0.5) * ART_W / COLS, y = (j + 0.5) * ART_H / ROWS;
        const q = j * COLS + i;
        const dx = x - SRC[0], dy = y - SRC[1];
        this.r[q] = Math.hypot(dx, dy);
        this.phi[q] = Math.atan2(dy, dx);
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

    this.level = new Uint8Array(NC);
    this.lastK = -1;

    // the peak of the field, to set the headroom the same way as the plate
    this.peak = 1e-9;
    this.fieldInto(new Float32Array(NC), 0);
    this.advance(0);
    this.paint();
    this.texture.needsUpdate = true;
  }

  /* one frame of the field: the light on an arc now, and its afterimage half a beat late */
  fieldInto(buf, k) {
    const t = k / FRAMES;
    const wr = 2 * Math.PI / LAM, ws = 2 * Math.PI / SLIP;
    const ph = 2 * Math.PI * t;
    const r = this.r, phi = this.phi;
    let peak = 0;
    for (let q = 0; q < buf.length; q++) {
      const rr = r[q];
      const th = rr * wr - ph + THETA0;
      const light = Math.pow(0.5 + 0.5 * Math.cos(th), CREST);
      const slip = rr * ws + M_ANG * phi[q];
      const echo = AMP * Math.exp(-rr / ECHO_REACH) * Math.pow(0.5 + 0.5 * Math.cos(th + slip), CREST);
      const I = (light + echo) * Math.exp(-rr / REACH);
      buf[q] = I;
      if (I > peak) peak = I;
    }
    if (peak > this.peak) this.peak = peak;
  }

  /* step the field to frame k of the turn */
  advance(k) {
    if (k === this.lastK) return;
    this.lastK = k;
    if (!this._buf) this._buf = new Float32Array(this.r.length);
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
