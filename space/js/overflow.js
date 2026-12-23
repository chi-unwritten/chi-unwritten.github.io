/* ==========================================================================
   Where the Light Overflowed (빛이 넘쳐 흐른 자리), 2026 — CHI
   Live floor field for Room XXV of the 3D gallery. The same field as the
   still plate (downloads/code/sample_19.py): the pearl light that the fine
   inner lattice of the rift gave out does not stay inside it. The light
   crosses the rift and pours over the outer lattice, drawing a leaf-shaped
   flood that is widest at the centre of the room and curls back toward the
   doorway and the plate. The flood steps down one level at a time from the
   rift to its shore; three thin tide lines mark where the light paused; the
   farthest shoreline is a pale lilac — a fourth temperature, neither cool
   blue nor amber — and a few small leaks run past the shore into the dark
   lattice beyond. The tide lines slide slowly out and back as you stand in
   the room, the light gently breathing at its shore. Drawn into a canvas
   that becomes a THREE.CanvasTexture on the floor of the room.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const COLS = 96, ROWS = 120;
const PITCH = 5, GAP = 2;
const W = COLS * PITCH, H = ROWS * PITCH;   // 480 × 600
const FRAMES = 24;
const LOOP = 5.0;                           // seconds per breath

// 진주빛에서 옅은 자줏빛까지 — 열여덟 번째의 세 번째 온도에 네 번째 온도가 이어진다
const LIGHT = [
  [7, 8, 10], [18, 22, 23], [36, 44, 43], [60, 72, 68], [96, 110, 102],
  [145, 155, 143], [200, 203, 188], [246, 242, 226], [248, 219, 224], [232, 188, 218],
];
const K = LIGHT.length;

// the same rift as room 24 (rift.js)
const HW_MIN = 0.6, HW_MAX = 6.8, WANDER = 0.44, JITTER = 0.30;
const INNER_PITCH = 3, INNER_CELL = 2;
const IC = W / INNER_PITCH, IR = H / INNER_PITCH;   // 160 × 200

const SPLINTERS = [
  [-1, 30, 6, -1], [-1, 35, 4, 0], [1, 27, 5, 1], [1, 39, 7, 1],
  [-1, 52, 8, 1], [-1, 59, 4, 0], [1, 55, 6, -1], [1, 66, 5, 0],
  [-1, 81, 6, -1], [1, 85, 5, 1], [-1, 88, 4, 0], [1, 93, 4, 0],
  [-1, 18, 3, 1], [1, 15, 3, -1],
];

// the overflow, at this canvas's scale (the plate is 1800 × 2400)
const FRONT = 128.0, FRONT_WOB = 0.085, FLANK_CUT = 0.55;
const BODY_TOP = 0.62, BODY_BOT = 0.16, BODY_GAMMA = 0.85;
const SHORE_W = 4.0, TIDE_W = 2.9;
const TIDES = [[0.27, 5], [0.50, 6], [0.72, 7]];
const INTERIOR = 0.86;
// (side, start row, length, drift) — short leaks past the shore
const SPILLS = [[-1, 43, 8, -1], [1, 65, 10, 1], [-1, 73, 6, 0], [1, 35, 5, -1]];

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Overflow {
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

    // ---------------------------------------------------------- the rift (same as room 24)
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
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const q = j * COLS + i;
        if (mask[q]) { dist[q] = 0; continue; }
        let d = 1e9;
        for (let dj = -30; dj <= 30; dj++) {
          const jj = Math.max(0, Math.min(ROWS - 1, j + dj));
          const dx = Math.max(aPx[jj] - xc[i], xc[i] - bPx[jj], 0);
          const dd = Math.hypot(dx, yc[j] - yc[jj]);
          if (dd < d) d = dd;
        }
        dist[q] = d;
      }
    }
    this.dist = dist;

    // ---------------------------------------------------------- the shore
    const frontProfile = (off) => {
      const out = new Float64Array(ROWS);
      for (let r = 0; r < ROWS; r++) {
        const t = (r + 0.5) / ROWS;
        const w = Math.sin(2 * Math.PI * 0.9 * t + 0.4 + off) * 0.7 +
                  Math.sin(2 * Math.PI * 1.9 * t + 2.1 + off) * 0.3;
        out[r] = FRONT * (1 + FRONT_WOB * w) * (1 - FLANK_CUT * Math.pow(Math.abs(2 * t - 1), 3));
      }
      return out;
    };
    const pfL = frontProfile(0.0), pfR = frontProfile(1.4);
    const F = new Float32Array(NC);      // shore distance for this cell
    const rq = new Float32Array(NC);     // 0 at the rift → 1 at the shore
    const isleft = new Uint8Array(NC);
    const inside = new Uint8Array(NC);
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const q = j * COLS + i;
        const left = xc[i] < aPx[j];
        isleft[q] = left ? 1 : 0;
        F[q] = left ? pfL[j] : pfR[j];
        rq[q] = Math.min(1.5, dist[q] / Math.max(F[q], 1));
        inside[q] = dist[q] < F[q] ? 1 : 0;
      }
    }
    this.F = F; this.rq = rq; this.inside = inside; this.isleft = isleft;

    // shore cells (static) — one or two cells thick
    const shore = new Uint8Array(NC);
    for (let q = 0; q < NC; q++) {
      if (mask[q]) continue;
      const s = Math.exp(-Math.pow((dist[q] - F[q]) / SHORE_W, 2));
      if (s > 0.45) shore[q] = 2;
      else if (s > 0.25) shore[q] = 1;
    }
    this.shore = shore;

    // leaks past the shore (static)
    const spill = new Uint8Array(NC);
    for (const [side, r0, ln, drift] of SPILLS) {
      for (let k = 0; k < ln; k++) {
        const rr = Math.max(0, Math.min(ROWS - 1, r0 + Math.floor((k * drift) / 3)));
        let c0 = -1;
        for (let c = 0; c < COLS; c++) {
          const q = rr * COLS + c;
          if (shore[q] === 2 && ((side < 0 && isleft[q]) || (side > 0 && !isleft[q]))) {
            if (c0 < 0) c0 = c;
            if (side > 0) c0 = c;
          }
        }
        if (c0 < 0) continue;
        const c = c0 + side * k;
        if (c < 0 || c >= COLS) break;
        const q = rr * COLS + c;
        if (mask[q]) continue;
        const lvl = Math.round((K - 2) * Math.pow(1 - k / Math.max(ln, 1), 1.1)) + 1;
        spill[q] = Math.max(spill[q], Math.max(1, Math.min(K - 2, lvl)));
      }
    }
    this.spill = spill;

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
    this.groundCol = new Uint8Array(NC * 3);
    this.innerCol = new Uint8Array(NIN * 3);
    this.lastK = -1;
    this.advance(0);
    this.paint();
    this.texture.needsUpdate = true;
  }

  /* step the breath of the flood to frame k of the loop */
  advance(k) {
    if (k === this.lastK) return;
    this.lastK = k;
    const t = k / FRAMES;
    const { mask, rq, inside, shore, spill, F, dist } = this;
    const NC = COLS * ROWS;
    const col = this.mainCol, gc = this.groundCol;
    const p0 = LIGHT[0], p2 = LIGHT[2];

    // tide lines slide slowly out and back, each on its own beat
    const tideR = TIDES.map(([frac], i) => frac + 0.030 * Math.sin(2 * Math.PI * (t + i * 0.37)));

    for (let j = 0; j < ROWS; j++) {
      const swell = 0.91 + 0.09 * Math.cos(2 * Math.PI * (t - j / ROWS));
      for (let i = 0; i < COLS; i++) {
        const q = j * COLS + i;
        if (mask[q]) continue;
        let lv = 0;
        if (shore[q] === 2) {
          lv = K - 1;
        } else {
          if (inside[q]) {
            const rr = Math.min(1, rq[q]);
            const I = (BODY_BOT + (BODY_TOP - BODY_BOT) * Math.pow(1 - rr, BODY_GAMMA)) * swell;
            lv = Math.floor(Math.max(0, Math.min(1, I)) * (K - 0.001));
            for (let ti = 0; ti < TIDES.length; ti++) {
              const tl = TIDES[ti][1];
              const bw = TIDE_W / Math.max(F[q], 1);
              if (inside[q] && Math.abs(rq[q] - tideR[ti]) < bw * 0.62) lv = Math.max(lv, Math.min(tl, lv + 2));
            }
          } else if (spill[q]) {
            lv = Math.max(lv, spill[q]);
          }
          if (shore[q] === 1 && lv < K - 2) lv = K - 2;
        }
        if (lv < 0) lv = 0; if (lv > K - 1) lv = K - 1;
        const pc = LIGHT[lv];
        col[q * 3] = pc[0]; col[q * 3 + 1] = pc[1]; col[q * 3 + 2] = pc[2];
        // the gaps between cells hold a little of the light where it has overflowed
        const g = 0.22 * (lv / (K - 1));
        gc[q * 3] = p0[0] + g * (p2[0] - p0[0]);
        gc[q * 3 + 1] = p0[1] + g * (p2[1] - p0[1]);
        gc[q * 3 + 2] = p0[2] + g * (p2[2] - p0[2]);
      }
    }

    // the inner lattice of the rift — still the source, slowly breathing
    const on = this.innerOn, base = this.innerBase, ic = this.innerCol;
    for (let v = 0; v < IR; v++) {
      const swell = 0.92 + 0.08 * Math.cos(2 * Math.PI * (t - v / IR));
      for (let u = 0; u < IC; u++) {
        const idx = v * IC + u;
        if (!on[idx]) continue;
        const vv = Math.min(1, base[idx] * INTERIOR * (0.88 + 0.12 * swell));
        let lv = Math.floor(vv * (K - 0.001));
        if (lv < 1) lv = 1; if (lv > K - 1) lv = K - 1;
        const pc = LIGHT[lv];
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
