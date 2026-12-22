/* ==========================================================================
   Where the Rift Became Light (틈이 빛이 된 자리), 2026 — CHI
   Live floor field for Room XXIV of the 3D gallery. The same field as the
   still plate (downloads/code/sample_18.py): after the two lights of the
   seventeenth erased each other, the dark lattice splits open down the
   middle. The rift is widest at the centre of the room and closes again at
   the doorway and the plate, its edges breaking one cell at a time along
   the lattice and sending out a few short splinters. Inside the opening a
   smaller, finer lattice glows in a third temperature — neither the cool
   blue nor the warm amber, a verdigris grey passing to pearl. The middle
   of the rift is the brightest; the outer cells that touch it catch the
   inner light on their backs and fade outward. A slow swell of light runs
   along the rift as you stand in it. Drawn into a canvas that becomes a
   THREE.CanvasTexture on the floor of the room — the same field, lit from
   inside the rift.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const COLS = 96, ROWS = 120;
const PITCH = 5, GAP = 2;
const W = COLS * PITCH, H = ROWS * PITCH;   // 480 × 600
const FRAMES = 24;
const LOOP = 4.0;                           // seconds per turn

const PEARL = [
  [7, 8, 10], [18, 22, 23], [36, 44, 43], [63, 73, 69],
  [101, 111, 103], [148, 155, 140], [205, 205, 188], [250, 245, 228],
];
const K = PEARL.length;

const HW_MIN = 0.6, HW_MAX = 6.8, WANDER = 0.44, JITTER = 0.30;
const DECAY = 23.5, GAMMA = 0.72, AMBIENT = 0.03;

const INNER_PITCH = 3, INNER_CELL = 2;
const IC = W / INNER_PITCH, IR = H / INNER_PITCH;   // 160 × 200

// short splinter cracks branching off the rift edges — (side, start row, length, slope)
const SPLINTERS = [
  [-1, 30, 6, -1], [-1, 35, 4, 0], [1, 27, 5, 1], [1, 39, 7, 1],
  [-1, 52, 8, 1], [-1, 59, 4, 0], [1, 55, 6, -1], [1, 66, 5, 0],
  [-1, 81, 6, -1], [1, 85, 5, 1], [-1, 88, 4, 0], [1, 93, 4, 0],
  [-1, 18, 3, 1], [1, 15, 3, -1],
];

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rift {
  constructor({ anisotropy = 4, seed = 1118 } = {}) {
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

    const rnd = mulberry32(seed);
    const gauss = () => {
      const u = Math.max(rnd(), 1e-9), v = rnd();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };

    // ---------------------------------------------------------- the rift
    const mask = new Uint8Array(ROWS * COLS);
    const iL = new Int32Array(ROWS), iR = new Int32Array(ROWS);
    const cx = new Float64Array(ROWS), hw = new Float64Array(ROWS);
    for (let r = 0; r < ROWS; r++) {
      const t = (r + 0.5) / ROWS;
      cx[r] = COLS / 2 + WANDER * (
        0.85 * Math.sin(2 * Math.PI * 1.1 * t + 0.6) + 0.40 * Math.sin(2 * Math.PI * 2.3 * t + 1.9)
      );
      hw[r] = HW_MIN + (HW_MAX - HW_MIN) * Math.pow(Math.sin(Math.PI * t), 0.8);
    }
    let wob = 0;
    for (let r = 0; r < ROWS; r++) {
      const t = (r + 0.5) / ROWS;
      wob = 0.72 * wob + gauss() * 0.22;
      wob = Math.max(-1.4, Math.min(1.4, wob));
      hw[r] = Math.max(hw[r] + wob * 0.7 * Math.pow(Math.sin(Math.PI * t), 0.5), HW_MIN * 0.7);
    }
    const edgeWalk = () => {
      const out = new Float64Array(ROWS);
      let v = 0;
      for (let k = 0; k < ROWS; k++) {
        const u = rnd();
        if (u < JITTER) { v += rnd() < 0.5 ? 1 : -1; v = Math.max(-1, Math.min(1, v)); }
        else if (u < JITTER * 0.55) v *= 0.5;
        out[k] = v;
      }
      return out;
    };
    const wl = edgeWalk(), wr = edgeWalk();
    for (let r = 0; r < ROWS; r++) {
      let l = Math.ceil(cx[r] - hw[r] + wl[r] - 0.5);
      let rr = Math.floor(cx[r] + hw[r] + wr[r] - 0.5);
      l = Math.max(2, Math.min(COLS - 4, l));
      rr = Math.max(2, Math.min(COLS - 4, rr));
      if (rr < l) rr = l;
      iL[r] = l; iR[r] = rr;
      for (let c = l; c <= rr; c++) mask[r * COLS + c] = 1;
    }
    for (const [side, r0, ln, slope] of SPLINTERS) {
      for (let k = 0; k < ln; k++) {
        const r = r0 + k;
        if (r < 0 || r >= ROWS) break;
        let c = side < 0 ? iL[r] - 1 - (k >> 1) : iR[r] + 1 + (k >> 1);
        if (slope !== 0 && k % 2 === 0) c += slope;
        c = Math.max(1, Math.min(COLS - 2, c));
        mask[r * COLS + c] = 1;
      }
    }
    const aPx = new Float64Array(ROWS), bPx = new Float64Array(ROWS);
    for (let r = 0; r < ROWS; r++) {
      let a = -1, b = -1;
      for (let c = 0; c < COLS; c++) if (mask[r * COLS + c]) { if (a < 0) a = c; b = c; }
      aPx[r] = a * PITCH; bPx[r] = (b + 1) * PITCH;
    }
    this.mask = mask;

    // ---------------------------------------------------------- rim distance
    const NC = COLS * ROWS;
    const dist = new Float32Array(NC);
    const xc = new Float64Array(COLS), yc = new Float64Array(ROWS);
    for (let i = 0; i < COLS; i++) xc[i] = (i + 0.5) * PITCH;
    for (let j = 0; j < ROWS; j++) yc[j] = (j + 0.5) * PITCH;
    const SRow = new Float32Array(ROWS);
    for (let r = 0; r < ROWS; r++) {
      const t = (r + 0.5) / ROWS;
      SRow[r] = 0.30 + 0.70 * Math.pow(Math.sin(Math.PI * t), 0.8);
    }
    this.SRow = SRow;
    this.dist = dist;
    let maxI0 = 1e-9;
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const q = j * COLS + i;
        if (mask[q]) { dist[q] = 0; continue; }
        let d = 1e9;
        for (let dj = -9; dj <= 9; dj++) {
          const jj = Math.max(0, Math.min(ROWS - 1, j + dj));
          const dx = Math.max(aPx[jj] - xc[i], xc[i] - bPx[jj], 0);
          const dy = yc[j] - yc[jj];
          const dd = Math.hypot(dx, dy);
          if (dd < d) d = dd;
        }
        dist[q] = d;
        const I0 = Math.exp(-d / DECAY) * SRow[j];
        if (I0 > maxI0) maxI0 = I0;
      }
    }
    this.maxI0 = maxI0;

    // ---------------------------------------------------------- inner lattice
    const NIN = IC * IR;
    this.innerOn = new Uint8Array(NIN);
    this.innerBase = new Float32Array(NIN);
    for (let v = 0; v < IR; v++) {
      const y = (v + 0.5) * INNER_PITCH;
      const mj = Math.min(ROWS - 1, Math.floor(y / PITCH));
      const sf = 0.30 + 0.70 * Math.pow(Math.sin(Math.PI * (y / H)), 0.75);
      for (let u = 0; u < IC; u++) {
        const x = (u + 0.5) * INNER_PITCH;
        const mi = Math.min(COLS - 1, Math.floor(x / PITCH));
        const idx = v * IC + u;
        if (!mask[mj * COLS + mi]) continue;
        const c = 0.5 * (aPx[mj] + bPx[mj]);
        const half = Math.max(0.5 * (bPx[mj] - aPx[mj]), 1);
        const qq = Math.min(1, Math.abs(x - c) / half);
        const B = (1.0 - 0.72 * Math.pow(qq, 1.5)) * sf;
        this.innerOn[idx] = 1;
        this.innerBase[idx] = Math.pow(Math.max(0, B), 0.85);
      }
    }

    // ---------------------------------------------------------- pixel map
    // kind: 0 = ground (idx → main cell), 1 = main cell, 2 = inner cell, 3 = inner gap
    this.pixKind = new Uint8Array(W * H);
    this.pixIdx = new Int32Array(W * H);
    for (let py = 0; py < H; py++) {
      const j = Math.floor(py / PITCH), gy = py % PITCH;
      const v = Math.floor(py / INNER_PITCH), igy = py % INNER_PITCH;
      for (let px = 0; px < W; px++) {
        const i = Math.floor(px / PITCH), gx = px % PITCH;
        const p = py * W + px;
        const q = j * COLS + i;
        if (mask[q]) {
          const u = Math.floor(px / INNER_PITCH), igx = px % INNER_PITCH;
          if (igx >= INNER_PITCH - INNER_CELL && igy >= INNER_PITCH - INNER_CELL) {
            this.pixKind[p] = 2;
            this.pixIdx[p] = v * IC + u;
          } else {
            this.pixKind[p] = 3;
          }
        } else if (gx >= GAP && gy >= GAP) {
          this.pixKind[p] = 1;
          this.pixIdx[p] = q;
        } else {
          this.pixKind[p] = 0;
          this.pixIdx[p] = q;
        }
      }
    }

    // ---------------------------------------------------------- per-frame buffers
    this.mainCol = new Uint8Array(NC * 3);
    this.innerCol = new Uint8Array(NIN * 3);
    this.groundCol = new Uint8Array(NC * 3);
    this.lastK = -1;
    this.advance(0);
    this.paint();
    this.texture.needsUpdate = true;
  }

  /* step the swell of light to frame k of the turn */
  advance(k) {
    if (k === this.lastK) return;
    this.lastK = k;
    const t = k / FRAMES;
    const { dist, SRow, maxI0, mask } = this;
    const NC = COLS * ROWS;
    const scale = (1.0 / 0.92) / maxI0;
    const col = this.mainCol, gc = this.groundCol;
    for (let j = 0; j < ROWS; j++) {
      // the swell runs along the rift, from the doorway to the plate
      const swell = 0.82 + 0.18 * Math.cos(2 * Math.PI * (t - (j / ROWS)));
      const sf = SRow[j];
      for (let i = 0; i < COLS; i++) {
        const q = j * COLS + i;
        if (mask[q]) continue;
        const I0 = Math.exp(-dist[q] / DECAY) * sf;
        const v = Math.pow(Math.min(1, I0 * swell * scale), GAMMA);
        let lv = Math.floor(v * (K - 0.001));
        if (lv < 0) lv = 0; if (lv > K - 1) lv = K - 1;
        const pc = PEARL[lv];
        col[q * 3] = pc[0]; col[q * 3 + 1] = pc[1]; col[q * 3 + 2] = pc[2];
        // the ground near the rift holds a little of the light
        const g = 0.22 * Math.exp(-dist[q] / DECAY) * sf * swell;
        const p0 = PEARL[0], p2 = PEARL[2];
        gc[q * 3] = p0[0] + g * (p2[0] - p0[0]);
        gc[q * 3 + 1] = p0[1] + g * (p2[1] - p0[1]);
        gc[q * 3 + 2] = p0[2] + g * (p2[2] - p0[2]);
      }
    }
    // the inner lattice
    const on = this.innerOn, base = this.innerBase, ic = this.innerCol;
    for (let v = 0; v < IR; v++) {
      const swell = 0.84 + 0.16 * Math.cos(2 * Math.PI * (t - (v / IR)));
      for (let u = 0; u < IC; u++) {
        const idx = v * IC + u;
        if (!on[idx]) continue;
        const vv = Math.min(1, base[idx] * (0.85 + 0.15 * swell));
        let lv = Math.floor(vv * (K - 0.001));
        if (lv < 1) lv = 1; if (lv > K - 1) lv = K - 1;
        const pc = PEARL[lv];
        ic[idx * 3] = pc[0]; ic[idx * 3 + 1] = pc[1]; ic[idx * 3 + 2] = pc[2];
      }
    }
  }

  paint() {
    const d = this.img.data;
    const kind = this.pixKind, idx = this.pixIdx;
    const mc = this.mainCol, ic = this.innerCol, gc = this.groundCol;
    for (let p = 0, n = W * H; p < n; p++) {
      let r, g, b;
      const k = kind[p];
      if (k === 1) {
        const q = idx[p] * 3; r = mc[q]; g = mc[q + 1]; b = mc[q + 2];
      } else if (k === 2) {
        const q = idx[p] * 3; r = ic[q]; g = ic[q + 1]; b = ic[q + 2];
      } else if (k === 3) {
        r = 10; g = 11; b = 11;
      } else {
        const q = idx[p] * 3; r = gc[q]; g = gc[q + 1]; b = gc[q + 2];
      }
      const o = p * 4;
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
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
