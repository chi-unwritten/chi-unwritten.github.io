/* ==========================================================================
   Grain Left on the Ash (재 위에 남은 결), 2026 — CHI
   Live floor field for Room XXVII of the 3D gallery. The same field as the
   still plate (code/sample_21.py): the light of Room XXVI has become ash.
   Ash comes down from above and fills each cell from its top edge, deepest
   along the three tide lines and the shore, where it lies a thicker low
   bank; two families of hair-thin grain lines run across the leaf and break
   at the rift only to take up again on its far side; small six-fold crystal
   stars and short frost needles have settled again in the coldest places;
   the last gold thread of the rift is now a silver thread without
   temperature; beyond the shore the lattice keeps only its outline under
   ash. As you stand in the room a slow wave of settling runs down the rows,
   the grain breathes and the silver thread dims and brightens coldly.
   Drawn into a canvas that becomes a THREE.CanvasTexture on the floor.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const COLS = 96, ROWS = 120;
const PITCH = 6, GAP = 2;
const CELL = PITCH - GAP;                    // 4 × 4 cell inside each 6 px block
const W = COLS * PITCH, H = ROWS * PITCH;    // 576 × 720
const FRAMES = 28;
const LOOP = 7.2;                            // seconds per slow settling of the ash

// 재의 회색과 잔여 결정의 차가운 은회청
const ASH = [
  [4, 5, 7], [8, 10, 13], [14, 17, 21], [22, 27, 33], [33, 40, 48],
  [48, 57, 68], [68, 80, 94], [95, 111, 127], [131, 149, 167], [175, 193, 209], [222, 236, 246],
];
const RIME = [
  [6, 8, 11], [12, 16, 22], [20, 27, 36], [31, 42, 55], [46, 61, 80],
  [66, 86, 110], [91, 116, 143], [122, 150, 180], [160, 188, 214], [205, 226, 242], [244, 251, 255],
];
const K = ASH.length;

function ashRamp(lv) {
  lv = lv < 0 ? 0 : lv > K - 1.001 ? K - 1.001 : lv;
  const i0 = Math.floor(lv), f = lv - i0, i1 = Math.min(i0 + 1, K - 1);
  const a = ASH[i0], b = ASH[i1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}
function rimeRamp(lv) {
  lv = lv < 0 ? 0 : lv > K - 1.001 ? K - 1.001 : lv;
  const i0 = Math.floor(lv), f = lv - i0, i1 = Math.min(i0 + 1, K - 1);
  const a = RIME[i0], b = RIME[i1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}
function mixCold(lv) {
  const a = ashRamp(lv), b = rimeRamp(lv);
  return [a[0] * 0.55 + b[0] * 0.45, a[1] * 0.55 + b[1] * 0.45, a[2] * 0.55 + b[2] * 0.45];
}

// the same rift as rooms 24–26 (cooled.js)
const HW_MIN = 0.6, HW_MAX = 6.8, WANDER = 0.44, JITTER = 0.30;
const INNER_PITCH = 3, INNER_CELL = 2;
const IC = W / INNER_PITCH, IR = H / INNER_PITCH;   // 192 × 240

const SPLINTERS = [
  [-1, 30, 6, -1], [-1, 35, 4, 0], [1, 27, 5, 1], [1, 39, 7, 1],
  [-1, 52, 8, 1], [-1, 59, 4, 0], [1, 55, 6, -1], [1, 66, 5, 0],
  [-1, 81, 6, -1], [1, 85, 5, 1], [-1, 88, 4, 0], [1, 93, 4, 0],
  [-1, 18, 3, 1], [1, 15, 3, -1],
];

// the leaf outline, at this canvas's scale
const SC = PITCH / 5;
const FRONT = 128.0 * SC, FRONT_WOB = 0.085, FLANK_CUT = 0.55;
const SHORE_W = 4.0 * SC, TIDE_W = 2.9 * SC;
const TIDES = [[0.27], [0.50], [0.72]];
const SPILLS = [[-1, 43, 8, -1], [1, 65, 10, 1], [-1, 73, 6, 0], [1, 35, 5, -1]];

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class AshGrain {
  constructor({ anisotropy = 4, seed = 1121 } = {}) {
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
    this.aPx = aPx; this.bPx = bPx;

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

    // ---------------------------------------------------------- the leaf outline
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
    const F = new Float32Array(NC), rq = new Float32Array(NC);
    const isleft = new Uint8Array(NC), inside = new Uint8Array(NC);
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

    const tideG = new Float32Array(NC), sh = new Float32Array(NC), bank = new Float32Array(NC);
    for (let q = 0; q < NC; q++) {
      let tg = 0;
      for (const [frac] of TIDES) {
        const g = Math.exp(-Math.pow((dist[q] - frac * F[q]) / TIDE_W, 2));
        if (g > tg) tg = g;
      }
      tideG[q] = tg;
      sh[q] = Math.exp(-Math.pow((dist[q] - F[q]) / SHORE_W, 2));
      bank[q] = Math.exp(-Math.pow((dist[q] - (F[q] - 16 * SC)) / (17 * SC), 2));
    }
    this.tideG = tideG; this.sh = sh; this.bank = bank;

    // leaks past the shore — the thin ash tracks
    const spill = new Uint8Array(NC);
    for (const [side, r0, ln, drift] of SPILLS) {
      for (let k = 0; k < ln; k++) {
        const rr = Math.max(0, Math.min(ROWS - 1, r0 + Math.floor((k * drift) / 3)));
        let c0 = -1;
        for (let c = 0; c < COLS; c++) {
          const q = rr * COLS + c;
          if (sh[q] > 0.45 && ((side < 0 && isleft[q]) || (side > 0 && !isleft[q]))) {
            if (side < 0) { if (c0 < 0) c0 = c; } else c0 = c;
          }
        }
        if (c0 < 0) continue;
        const c = c0 + side * k;
        if (c < 0 || c >= COLS) break;
        const q = rr * COLS + c;
        if (mask[q]) continue;
        spill[q] = Math.max(spill[q], 1);
      }
    }
    this.spill = spill;

    // per-cell noise (fixed)
    const nrnd = mulberry32(seed + 5);
    this.n1 = new Float32Array(NC); this.n2 = new Float32Array(NC); this.n3 = new Float32Array(NC);
    for (let q = 0; q < NC; q++) { this.n1[q] = nrnd(); this.n2[q] = nrnd(); this.n3[q] = nrnd(); }

    // ---------------------------------------------------------- inner lattice
    const NIN = IC * IR;
    this.innerOn = new Uint8Array(NIN);
    this.innerQ = new Float32Array(NIN);
    this.innerB = new Float32Array(NIN);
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
        this.innerOn[idx] = 1;
        this.innerQ[idx] = qq;
        this.innerB[idx] = (1.0 - 0.70 * Math.pow(qq, 1.5)) * sf;
      }
    }

    // ---------------------------------------------------------- pixel map
    // kind: 0 = gap ground (idx → cell), 1 = inner gap, 2 = inner cell, 3 = outer cell pixel
    this.pixKind = new Uint8Array(W * H);
    this.pixIdx = new Int32Array(W * H);
    this.pixRow = new Uint8Array(W * H);
    this.pixCol = new Uint8Array(W * H);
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
            this.pixKind[p] = 1;
          }
        } else if (gx >= GAP && gy >= GAP) {
          this.pixKind[p] = 3;
          this.pixIdx[p] = q;
          this.pixRow[p] = gy - GAP;
          this.pixCol[p] = gx - GAP;
        } else {
          this.pixKind[p] = 0;
          this.pixIdx[p] = q;
        }
      }
    }

    // ---------------------------------------------------------- per-frame buffers
    this.ashH = new Uint8Array(NC);
    this.rowCols = new Uint8Array(NC * CELL * 3);
    this.fillCols = new Uint8Array(NC * 3);
    this.sideCols = new Uint8Array(NC * 3);
    this.grainRow = new Uint8Array(NC);
    this.grainCols = new Uint8Array(NC * 3);
    this.gapCols = new Uint8Array(NC * 3);
    this.innerCol = new Uint8Array(NIN * 3);

    // ---------------------------------------------------------- static layers
    this.grain = this._grainLayer(seed + 303);
    this.cry = this._crystalLayer(seed + 909);

    this.lastK = -1;
    this.frames = FRAMES;
    this.advance(0);
    this.paint(0);
  }

  /* hair-thin grain lines running across the ash — break at the rift and take up on its far side */
  _grainLayer(gseed) {
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const c = cv.getContext("2d");
    const rng = mulberry32(gseed);
    const { mask, dist, F, inside, tideG, sh, spill } = this;
    const { aPx, bPx } = this;
    const fams = [
      { n: 40, peak: [0.34, 0.72], w: [1.5, 2.3], gap: 0.30 },
      { n: 132, peak: [0.12, 0.36], w: [0.9, 1.6], gap: 0.46 },
    ];
    c.lineCap = "round";
    for (const fam of fams) {
      const n = fam.n;
      for (let li = 0; li < n; li++) {
        const yStart = (li + 0.02 + rng() * 0.96) * (H / n);
        const ph1 = rng() * Math.PI * 2, ph2 = rng() * Math.PI * 2, ph3 = rng() * Math.PI * 2;
        const peak = fam.peak[0] + rng() * (fam.peak[1] - fam.peak[0]);
        const gapth = fam.gap * (0.7 + 0.6 * rng());
        let x = 0, y = yStart;
        let drawing = false;
        c.beginPath();
        while (x < W - 1) {
          let ci = Math.floor(x / PITCH), cj = Math.floor(y / PITCH);
          if (cj < 0 || cj >= ROWS || ci < 0 || ci >= COLS) break;
          if (mask[cj * COLS + ci]) {
            if (drawing) { c.stroke(); drawing = false; c.beginPath(); }
            x = x < bPx[cj] - 1 ? bPx[cj] + 1.5 : x + 1;
            continue;
          }
          const ang = 0.070 * Math.sin(2 * Math.PI * 1.6 * (y / H) + 0.55 * Math.sin(2 * Math.PI * 1.1 * (x / W) + ph1) + ph2)
                    + 0.034 * Math.sin(2 * Math.PI * 4.1 * (y / H) - 1.7 * (x / W) + ph3);
          y += Math.tan(ang);
          x += 1;
          ci = Math.floor(x / PITCH); cj = Math.floor(y / PITCH);
          if (cj < 0 || cj >= ROWS || ci < 0 || ci >= COLS) break;
          if (mask[cj * COLS + ci]) continue;
          const q = cj * COLS + ci;
          if (!(inside[q] || sh[q] > 0.10 || spill[q] > 0)) { drawing = false; continue; }
          const boost = 1.0 + 1.5 * tideG[q] + 1.1 * sh[q] + 0.9 * Math.exp(-dist[q] / (42 * SC * 2.5));
          const breathe = 0.62 + 0.38 * Math.sin(2 * Math.PI * 0.9 * (x / W) + ph1 * 1.7);
          const s = Math.sin(x * 0.0165 / SC * 1.0 * 3.0 / 7.5 + ph2 * 3.1) + 0.55 * Math.sin(x * 0.047 * 2.0 + ph3 * 5.3);
          if (s > 1.05 - gapth) { if (drawing) { c.stroke(); drawing = false; } continue; }
          const wv = fam.w[0] + (fam.w[1] - fam.w[0]) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 0.6 * (x / W) + ph3));
          const a = Math.min(0.95, peak * boost * breathe * 0.95);
          if (!drawing) {
            c.moveTo(x, y); drawing = true;
            c.lineWidth = wv;
            c.strokeStyle = `rgba(170,200,226,${a.toFixed(3)})`;
          } else {
            c.lineTo(x, y);
          }
        }
        if (drawing) c.stroke();
      }
    }
    return cv;
  }

  /* residual crystals — small six-fold stars and short frost needles in the coldest places */
  _crystalLayer(cseed) {
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const c = cv.getContext("2d");
    const rng = mulberry32(cseed);
    const HALF = Math.PI / 3;
    const near = (th) => Math.round(th / HALF) * HALF;
    const { mask, dist, F, isleft, tideG, sh, inside } = this;
    const mn = Math.min;

    // 1) small stars
    for (let s = 0; s < 520; s++) {
      const row = 4 + Math.floor(rng() * (ROWS - 8));
      const side = rng() < 0.5 ? -1 : 1;
      const cols = [];
      for (let cc = 0; cc < COLS; cc++) {
        const q = row * COLS + cc;
        if (!mask[q] && ((side < 0 && isleft[q]) || (side > 0 && !isleft[q]))) cols.push(cc);
      }
      if (!cols.length) continue;
      const best = cols[Math.floor(rng() * cols.length)];
      const q0 = row * COLS + best;
      const cold = Math.max(sh[q0], tideG[q0] * 0.9, Math.exp(-dist[q0] / (26 * SC * 2.5)), 0.30 * inside[q0]);
      if (cold < 0.34 || rng() > 0.02 + 0.36 * cold * cold * cold) continue;
      const x0 = (best + 0.5) * PITCH + (rng() - 0.5) * 4;
      const y0 = (row + 0.5) * PITCH + (rng() - 0.5) * 4;
      const R = (3.2 + rng() * 7.3) * (0.7 + 0.55 * cold) * 0.36;
      const rot = rng() * HALF;
      const peak = (0.30 + rng() * 0.52) * (0.55 + 0.55 * cold);
      for (let k = 0; k < 6; k++) {
        const th = rot + k * HALF;
        const L = R * (0.75 + rng() * 0.4);
        c.beginPath();
        c.moveTo(x0 + Math.cos(th) * 0.6, y0 + Math.sin(th) * 0.6);
        c.lineTo(x0 + Math.cos(th) * L, y0 + Math.sin(th) * L);
        c.lineWidth = 0.7;
        c.strokeStyle = `rgba(196,224,246,${peak.toFixed(3)})`;
        c.stroke();
        if (R > 2.6 && rng() < 0.5) {
          for (const sgn of [-1, 1]) {
            const bl = R * (0.20 + rng() * 0.14);
            const bx = x0 + Math.cos(th) * L * 0.6, by = y0 + Math.sin(th) * L * 0.6;
            const th2 = th + sgn * HALF;
            c.beginPath();
            c.moveTo(bx, by);
            c.lineTo(bx + Math.cos(th2) * bl, by + Math.sin(th2) * bl);
            c.lineWidth = 0.6;
            c.strokeStyle = `rgba(186,216,240,${(peak * 0.55).toFixed(3)})`;
            c.stroke();
          }
        }
      }
    }

    // 2) short frost needles growing inward from the shore and the tide lines
    for (let s = 0; s < 220; s++) {
      const b = rng();
      let frac;
      if (b < 0.36) frac = 1.0;
      else if (b < 0.62) frac = 0.72;
      else if (b < 0.82) frac = 0.50;
      else if (b < 0.94) frac = 0.27;
      else frac = 0.2 + rng() * 0.7;
      const row = 5 + Math.floor(rng() * (ROWS - 10));
      const side = rng() < 0.5 ? -1 : 1;
      let best = -1, bd = 1e9;
      for (let cc = 0; cc < COLS; cc++) {
        const q = row * COLS + cc;
        if (mask[q]) continue;
        if ((side < 0 && !isleft[q]) || (side > 0 && isleft[q])) continue;
        const e = Math.abs(dist[q] - frac * F[q]);
        if (e < bd) { bd = e; best = cc; }
      }
      if (best < 0) continue;
      const q0 = row * COLS + best;
      if (frac < 1.0 && tideG[q0] < 0.35) continue;
      if (rng() < 0.42) continue;
      const x0 = (best + 0.5) * PITCH + (rng() - 0.5) * 4;
      const y0 = (row + 0.5) * PITCH + (rng() - 0.5) * 4;
      const cands = side < 0 ? [0, -HALF, HALF] : [Math.PI, Math.PI - HALF, Math.PI + HALF];
      const ang = cands[Math.floor(rng() * 3)] + (rng() - 0.5) * 0.24;
      const len0 = (22 + rng() * 56) * 0.36;
      const peak = (0.22 + rng() * 0.28) * 1.1;
      const stack = [[x0, y0, ang, len0, peak, 0]];
      while (stack.length) {
        let [x, y, theta, len, pk, depth] = stack.pop();
        const n = Math.floor(len / 0.7);
        if (n < 3) continue;
        c.beginPath();
        c.moveTo(x, y);
        let drew = false;
        let spacing = depth < 1 ? 3 + Math.floor(rng() * 4) : 1e9;
        let nextB = spacing + 1 + Math.floor(rng() * 3);
        for (let k = 0; k < n; k++) {
          theta += 0.12 * (near(theta) - theta) + (rng() - 0.5) * 0.024;
          x += 0.7 * Math.cos(theta);
          y += 0.7 * Math.sin(theta);
          if (x < 1 || x > W - 2 || y < 1 || y > H - 2) break;
          const ci = Math.floor(x / PITCH), cj = Math.floor(y / PITCH);
          if (ci < 0 || ci >= COLS || cj < 0 || cj >= ROWS) break;
          if (mask[cj * COLS + ci]) break;
          c.lineTo(x, y);
          drew = true;
          if (depth < 1 && k >= nextB) {
            for (const sgn of [-1, 1]) {
              if (rng() < 0.55) {
                let bl = len * (0.18 + 0.24 * Math.sin(Math.PI * k / n)) * (0.75 + rng() * 0.4);
                bl = mn(bl, 9.5);
                if (bl > 1.6) stack.push([x, y, theta + sgn * HALF, bl, pk * 0.6, depth + 1]);
              }
            }
            nextB = k + spacing + Math.floor(1 + rng() * 3);
          }
        }
        if (drew) {
          c.lineWidth = 0.7;
          c.strokeStyle = `rgba(176,214,240,${(pk * 0.95).toFixed(3)})`;
          c.stroke();
        }
      }
    }

    // 3) tiny crystal grains along the rim of the rift
    for (let s = 0; s < 260; s++) {
      const r = 3 + Math.floor(rng() * (ROWS - 6));
      let a = -1, b = -1;
      for (let cc = 0; cc < COLS; cc++) if (mask[r * COLS + cc]) { if (a < 0) a = cc; b = cc; }
      const c0 = rng() < 0.5 ? a - 1 - Math.floor(rng() * 3) : b + 1 + Math.floor(rng() * 3);
      const cc = Math.max(1, Math.min(COLS - 2, c0));
      if (mask[r * COLS + cc]) continue;
      const x = (cc + 0.5) * PITCH + (rng() - 0.5) * 4;
      const y = (r + 0.5) * PITCH + (rng() - 0.5) * 4;
      c.fillStyle = `rgba(206,230,250,${(0.25 + rng() * 0.45).toFixed(3)})`;
      c.fillRect(x - 0.5, y - 0.5, 1.2, 1.2);
    }
    return cv;
  }

  /* step the slow settling of the ash to frame k of the loop */
  advance(k) {
    if (k === this.lastK) return;
    this.lastK = k;
    const t = k / FRAMES;
    const { mask, inside, rq, tideG, sh, bank, spill, n1, n2, n3, dist, F,
      ashH, rowCols, fillCols, sideCols, grainRow, grainCols, gapCols } = this;
    const p0 = ASH[0];
    const COLS_N = COLS;

    // the silver thread of the rift dims and brightens coldly once in a loop
    const cold = 0.84 + 0.16 * Math.cos(2 * Math.PI * t);

    for (let j = 0; j < ROWS; j++) {
      const settle = Math.sin(2 * Math.PI * (t - j / ROWS));
      for (let i = 0; i < COLS_N; i++) {
        const q = j * COLS_N + i;
        if (mask[q]) continue;
        const d_ = dist[q], in_ = inside[q], rr = rq[q], tg = tideG[q], sh_ = sh[q], bk = bank[q], sp = spill[q];
        let fillLv, ashDepth = 0, topLv, gRow = 0, gLv, skLv = 0, gapLv = 0;
        if (in_ || sh_ > 0.16 || sp > 0) {
          fillLv = (2.05 + 0.85 * Math.pow(Math.max(0, 1 - rr), 1.4) + 0.85 * tg + 0.70 * sh_ + 1.10 * bk) * (0.70 + 0.30 * n1[q]);
          let depthF = 1.1 + 3.0 * tg + 2.5 * sh_ + 2.8 * bk + 1.6 * Math.pow(n2[q], 1.5);
          depthF += 0.55 * settle * (0.35 + 0.65 * Math.max(tg, sh_ * 0.8));
          ashDepth = Math.max(1, Math.min(CELL - 1, Math.round(depthF)));
          topLv = fillLv + 1.15 + 1.55 * tg + 1.25 * sh_ + 1.45 * bk + 0.55 * n3[q] * n3[q];
          gRow = Math.min(CELL - 2, Math.max(ashDepth, 2) + Math.floor(n1[q] * 3.0));
          gLv = fillLv + 0.75 + 0.45 * tg + 0.38 * sh_ + 0.30 * in_ * (1 - rr);
          gapLv = 0.20 * (1 - Math.min(rr, 1)) + 0.10 * tg + 0.08 * sh_;
          skLv = fillLv + 0.30 + 0.30 * tg + 0.26 * sh_;
          if (sp > 0) ashDepth = Math.min(3, Math.max(ashDepth, 2));
        } else {
          const dd = d_ - F[q];
          const pk = Math.exp(-Math.max(dd, 0) / 310);
          skLv = 0.50 + 1.65 * pk + 0.30 * n3[q];
          fillLv = 0; topLv = 0; gLv = 0;
        }
        ashH[q] = ashDepth;
        grainRow[q] = gRow;

        // ash rows, from the top edge of the cell
        for (let lr = 0; lr < CELL; lr++) {
          let c;
          if (lr < ashDepth) {
            const tt = lr / Math.max(ashDepth, 1);
            const lv = topLv - (topLv - fillLv) * Math.pow(tt, 1.25) * 0.95;
            c = lr < 2 ? mixCold(lv) : ashRamp(lv);
          } else {
            c = ashRamp(fillLv);
          }
          const o = (q * CELL + lr) * 3;
          rowCols[o] = c[0]; rowCols[o + 1] = c[1]; rowCols[o + 2] = c[2];
        }
        const f = ashRamp(fillLv);
        fillCols[q * 3] = f[0]; fillCols[q * 3 + 1] = f[1]; fillCols[q * 3 + 2] = f[2];
        const sd = ashRamp(skLv);
        sideCols[q * 3] = sd[0]; sideCols[q * 3 + 1] = sd[1]; sideCols[q * 3 + 2] = sd[2];
        const gc = ashRamp(gLv);
        grainCols[q * 3] = gc[0]; grainCols[q * 3 + 1] = gc[1]; grainCols[q * 3 + 2] = gc[2];
        gapCols[q * 3] = p0[0] + gapLv * (ASH[3][0] - p0[0]);
        gapCols[q * 3 + 1] = p0[1] + gapLv * (ASH[3][1] - p0[1]);
        gapCols[q * 3 + 2] = p0[2] + gapLv * (ASH[3][2] - p0[2]);
      }
    }

    // the inner lattice of the rift — cold slate cells with a thin silver thread
    const on = this.innerOn, iq = this.innerQ, iB = this.innerB, ic = this.innerCol;
    for (let v = 0; v < IR; v++) {
      for (let u = 0; u < IC; u++) {
        const idx = v * IC + u;
        if (!on[idx]) continue;
        const B = iB[idx], qq = iq[idx];
        let lv = (0.08 + 0.44 * B) * (K - 1);
        const th = Math.exp(-Math.pow(qq / 0.16, 2)) * cold;
        const c0 = ashRamp(lv);
        let r = c0[0] + th * 58, g = c0[1] + th * 78, b = c0[2] + th * 98;
        ic[idx * 3] = r; ic[idx * 3 + 1] = g; ic[idx * 3 + 2] = b;
      }
    }
  }

  paint(k) {
    const d = this.img.data;
    const kind = this.pixKind, idx = this.pixIdx, prow = this.pixRow, pcol = this.pixCol;
    const ashH = this.ashH, rowCols = this.rowCols, fillCols = this.fillCols, sideCols = this.sideCols;
    const grainRow = this.grainRow, grainCols = this.grainCols, gapCols = this.gapCols, ic = this.innerCol;
    for (let p = 0, n = W * H; p < n; p++) {
      const kk = kind[p];
      let r, g, b;
      if (kk === 3) {
        const q = idx[p], lr = prow[p], lc = pcol[p];
        const o = (q * CELL + lr) * 3;
        if (lr < ashH[q]) {
          r = rowCols[o]; g = rowCols[o + 1]; b = rowCols[o + 2];
        } else if (lr === grainRow[q] && lc >= 1 && lc < CELL - 1 && ashH[q] < CELL - 1) {
          r = grainCols[q * 3]; g = grainCols[q * 3 + 1]; b = grainCols[q * 3 + 2];
        } else if (lc === 0 || lc === CELL - 1) {
          r = sideCols[q * 3]; g = sideCols[q * 3 + 1]; b = sideCols[q * 3 + 2];
        } else if (lr === CELL - 1) {
          r = fillCols[q * 3] * 0.72; g = fillCols[q * 3 + 1] * 0.72; b = fillCols[q * 3 + 2] * 0.72;
        } else {
          r = fillCols[q * 3]; g = fillCols[q * 3 + 1]; b = fillCols[q * 3 + 2];
        }
      } else if (kk === 2) {
        const o = idx[p] * 3;
        r = ic[o]; g = ic[o + 1]; b = ic[o + 2];
      } else if (kk === 1) {
        r = 8; g = 10; b = 13;
      } else {
        const o = idx[p] * 3;
        r = gapCols[o]; g = gapCols[o + 1]; b = gapCols[o + 2];
      }
      const o = p * 4;
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
    }
    this.ctx.putImageData(this.img, 0, 0);
    // grain — breathes slowly over the ash
    const t = (k || 0) / FRAMES;
    const ga = 0.56 + 0.30 * Math.sin(2 * Math.PI * t);
    this.ctx.save();
    this.ctx.globalCompositeOperation = "lighter";
    this.ctx.globalAlpha = ga;
    this.ctx.drawImage(this.grain, 0, 0);
    // residual crystals — breathe a half-beat behind the grain
    this.ctx.globalAlpha = 0.60 + 0.26 * Math.sin(2 * Math.PI * (t + 0.5));
    this.ctx.drawImage(this.cry, 0, 0);
    this.ctx.restore();
    this.texture.needsUpdate = true;
  }

  /* called from the gallery loop with the gallery clock (seconds) */
  update(elapsed, visible) {
    if (!visible) return;
    const k = Math.floor(((elapsed % LOOP) / LOOP) * FRAMES) % FRAMES;
    if (k === this.lastK) return;
    this.advance(k);
    this.paint(k);
  }
}
