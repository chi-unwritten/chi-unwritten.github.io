/* ==========================================================================
   Where the Light Cooled (빛이 식은 자리), 2026 — CHI
   Live floor field for Room XXVI of the 3D gallery. The same field as the
   still plate (code/sample_20.py): the light that overflowed in Room XXV has
   cooled. The leaf-shaped extent is left empty; thin old-gold sediment fills
   the bottom of the cells along the three tide lines and slate-blue sediment
   thickens the farthest shore; fine crystal branches grow inward from the
   shore and the tide lines, at the six-fold angle, and stop at the still-warm
   ground; a thin dull-gold thread is left at the centre of the rift while
   its edges cool to ash; beyond the shore the lattice keeps only its outline
   and goes out cell by cell. As you stand in the room the sediment settles
   very slowly down the rows, the crystals breathe and the last gold thread
   dims and warms. Drawn into a canvas that becomes a THREE.CanvasTexture on
   the floor of the room.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const COLS = 96, ROWS = 120;
const PITCH = 6, GAP = 2;
const CELL = PITCH - GAP;                    // 4 × 4 cell inside each 6 px block
const W = COLS * PITCH, H = ROWS * PITCH;    // 576 × 720
const FRAMES = 28;
const LOOP = 6.6;                            // seconds per slow settling

// 회청빛 재와, 가라앉은 얇은 금빛
const COOL = [
  [6, 8, 12], [12, 17, 24], [21, 30, 42], [34, 47, 62], [52, 70, 90],
  [80, 102, 124], [116, 140, 160], [160, 182, 198], [208, 223, 232], [242, 248, 252],
];
const GOLD = [
  [12, 10, 7], [26, 20, 12], [46, 35, 20], [74, 56, 30], [108, 84, 46],
  [146, 116, 66], [184, 152, 94], [216, 186, 128], [238, 214, 166], [252, 238, 206],
];
const K = COOL.length;

function ramp(lv, mix) {
  lv = lv < 0 ? 0 : lv > K - 1.001 ? K - 1.001 : lv;
  const i0 = Math.floor(lv), f = lv - i0, i1 = Math.min(i0 + 1, K - 1);
  const c0 = COOL[i0], c1 = COOL[i1], g0 = GOLD[i0], g1 = GOLD[i1];
  const cr = c0[0] + (c1[0] - c0[0]) * f, cg = c0[1] + (c1[1] - c0[1]) * f, cb = c0[2] + (c1[2] - c0[2]) * f;
  const gr = g0[0] + (g1[0] - g0[0]) * f, gg = g0[1] + (g1[1] - g0[1]) * f, gb = g0[2] + (g1[2] - g0[2]) * f;
  return [cr + (gr - cr) * mix, cg + (gg - cg) * mix, cb + (gb - cb) * mix];
}

// the same rift as room 24 / 25 (overflow.js)
const HW_MIN = 0.6, HW_MAX = 6.8, WANDER = 0.44, JITTER = 0.30;
const INNER_PITCH = 3, INNER_CELL = 2;
const IC = W / INNER_PITCH, IR = H / INNER_PITCH;   // 192 × 240

const SPLINTERS = [
  [-1, 30, 6, -1], [-1, 35, 4, 0], [1, 27, 5, 1], [1, 39, 7, 1],
  [-1, 52, 8, 1], [-1, 59, 4, 0], [1, 55, 6, -1], [1, 66, 5, 0],
  [-1, 81, 6, -1], [1, 85, 5, 1], [-1, 88, 4, 0], [1, 93, 4, 0],
  [-1, 18, 3, 1], [1, 15, 3, -1],
];

// the flood outline, at this canvas's scale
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

export class Cooled {
  constructor({ anisotropy = 4, seed = 1120 } = {}) {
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

    // ---------------------------------------------------------- the flood outline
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

    const tideG = new Float32Array(NC), sh = new Float32Array(NC), wGold = new Float32Array(NC);
    for (let q = 0; q < NC; q++) {
      let tg = 0;
      for (const [frac] of TIDES) {
        const g = Math.exp(-Math.pow((dist[q] - frac * F[q]) / TIDE_W, 2));
        if (g > tg) tg = g;
      }
      tideG[q] = tg;
      sh[q] = Math.exp(-Math.pow((dist[q] - F[q]) / SHORE_W, 2));
      const warm = Math.max(0, Math.min(1, 1 - rq[q]));
      wGold[q] = Math.max(0, Math.min(1, warm * 1.55 - 0.62));
    }
    this.tideG = tideG; this.sh = sh; this.wGold = wGold;

    // leaks past the shore — the thin sediment paths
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
        this.innerB[idx] = (1.0 - 0.72 * Math.pow(qq, 1.5)) * sf;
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
    this.sedH = new Uint8Array(NC);
    this.rowCols = new Uint8Array(NC * CELL * 3);
    this.fillCols = new Uint8Array(NC * 3);
    this.skelCols = new Uint8Array(NC * 3);
    this.gapCols = new Uint8Array(NC * 3);
    this.innerCol = new Uint8Array(NIN * 3);

    // ---------------------------------------------------------- crystal layer (static)
    this.cry = this._crystalLayer(seed + 77);

    this.lastK = -1;
    this.frames = 28;
    this.advance(0);
    this.paint(0);
  }

  /* frost-fern crystal branches drawn into an offscreen canvas */
  _crystalLayer(cseed) {
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const c = cv.getContext("2d");
    const rng = mulberry32(cseed);
    const gauss = () => {
      const u = Math.max(rng(), 1e-9), v = rng();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };
    const HALF = Math.PI / 3;
    const near = (th) => Math.round(th / HALF) * HALF;
    const { mask, dist, F, isleft, tideG, wGold } = this;
    const mn = Math.min, mx = Math.max;

    for (let s = 0; s < 620; s++) {
      const b = rng();
      let frac;
      if (b < 0.30) frac = 1.0;
      else if (b < 0.54) frac = 0.72;
      else if (b < 0.74) frac = 0.50;
      else if (b < 0.90) frac = 0.27;
      else frac = 0.18 + rng() * 0.77;
      const row = 3 + Math.floor(rng() * (ROWS - 6));
      const side = rng() < 0.5 ? -1 : 1;
      // nearest column on this side to the wanted shore / tide distance
      let best = -1, bd = 1e9;
      for (let cc = 0; cc < COLS; cc++) {
        const q = row * COLS + cc;
        if (mask[q]) continue;
        if ((side < 0 && !isleft[q]) || (side > 0 && isleft[q])) continue;
        const target = frac * F[q];
        const e = Math.abs(dist[q] - target);
        if (e < bd) { bd = e; best = cc; }
      }
      if (best < 0) continue;
      const q0 = row * COLS + best;
      if (frac < 1.0 && tideG[q0] < 0.30) continue;
      if (rng() < 0.20 + 0.80 * wGold[q0]) continue;
      const isgold = frac < 1.0 && rng() < 0.70;
      const x0 = (best + 0.5) * PITCH + (rng() - 0.5) * 4;
      const y0 = (row + 0.5) * PITCH + (rng() - 0.5) * 4;
      const cands = side < 0 ? [0, -HALF, HALF] : [Math.PI, Math.PI - HALF, Math.PI + HALF];
      const ang = cands[Math.floor(rng() * 3)] + (rng() - 0.5) * 0.2;
      const length = (20 + rng() * 56) * (frac === 1.0 ? 1.15 : 0.85);
      const peak = (0.30 + rng() * 0.42) * (isgold ? 1.1 : 1.0);

      const stack = [[x0, y0, ang, length, peak, 0]];
      while (stack.length) {
        let [x, y, theta, len, pk, depth] = stack.pop();
        const n = Math.floor(len / 0.9);
        if (n < 3) continue;
        c.beginPath();
        c.moveTo(x, y);
        let drew = false;
        let spacing = depth < 1 ? 4 + Math.floor(rng() * 5) : 1e9;
        let nextB = spacing + 1 + Math.floor(rng() * 4);
        for (let k = 0; k < n; k++) {
          theta += 0.12 * (near(theta) - theta) + gauss() * 0.010;
          x += 0.9 * Math.cos(theta);
          y += 0.9 * Math.sin(theta);
          if (x < 1 || x > W - 2 || y < 1 || y > H - 2) break;
          const ci = Math.floor(x / PITCH), cj = Math.floor(y / PITCH);
          if (ci < 0 || ci >= COLS || cj < 0 || cj >= ROWS) break;
          const q = cj * COLS + ci;
          if (mask[q]) break;
          if (wGold[q] > 0.50) break;
          c.lineTo(x, y);
          drew = true;
          if (depth < 1 && k >= nextB) {
            for (const sgn of [-1, 1]) {
              if (rng() < 0.68) {
                let bl = len * (0.16 + 0.26 * Math.sin(Math.PI * k / n)) * (0.75 + rng() * 0.45);
                bl = mn(bl, 20);
                if (bl > 2.5) stack.push([x, y, theta + sgn * HALF, bl, pk * 0.62, depth + 1]);
              }
            }
            nextB = k + spacing + Math.floor(1 + rng() * 4 * (1 + 0.4 * depth));
          }
        }
        if (drew) {
          c.lineWidth = 0.8;
          c.strokeStyle = isgold
            ? `rgba(236,202,132,${(pk * 0.95).toFixed(3)})`
            : `rgba(150,190,222,${(pk * 0.95).toFixed(3)})`;
          c.stroke();
        }
      }
    }
    return cv;
  }

  /* step the slow settling to frame k of the loop */
  advance(k) {
    if (k === this.lastK) return;
    this.lastK = k;
    const t = k / FRAMES;
    const { mask, inside, rq, tideG, sh, wGold, spill, n1, n2, n3, sedH, rowCols, fillCols, skelCols, gapCols } = this;
    const NC = COLS * ROWS;
    const p0 = COOL[0], p2 = COOL[2];

    // the ember at the centre of the rift dims and warms once in a loop
    const ember = 0.86 + 0.14 * Math.cos(2 * Math.PI * t);

    for (let j = 0; j < ROWS; j++) {
      const settle = Math.sin(2 * Math.PI * (t - j / ROWS));
      for (let i = 0; i < COLS; i++) {
        const q = j * COLS + i;
        if (mask[q]) continue;
        const d_ = this.dist[q], in_ = inside[q], rr = rq[q], tg = tideG[q], sh_ = sh[q], wg = wGold[q], sp = spill[q];
        let sed, sedLv, gm, fillLv, fillMix, skLv, skMix;
        if (in_ || sh_ > 0.16 || sp > 0) {
          fillLv = (0.25 + 1.45 * Math.pow(Math.max(0, 1 - rr), 1.7) + 0.60 * tg) * (0.50 + 0.50 * n1[q]);
          fillMix = Math.max(0, Math.min(1, 0.75 * wg + 0.25 * tg));
          skLv = 1.35 + 1.10 * tg + 1.25 * sh_ + 1.05 * wg;
          skMix = Math.max(0, Math.min(1, 0.8 * wg + 0.35 * tg));
          let s = 0.65 + 2.7 * tg + 4.4 * (in_ ? sh_ : sh_ * 0.45) + 1.1 * wg + 1.1 * n2[q] * Math.max(tg, 0.35);
          if (sp > 0) s = Math.max(s, 1.6 + 0.4 * n2[q]);
          // a slow wave of settling runs down the rows
          s += 0.55 * settle * (0.35 + 0.65 * Math.max(tg, sh_ * 0.8));
          sed = Math.max(1, Math.min(CELL - 1, Math.round(s)));
          sedLv = 2.5 + 1.35 * tg + 1.75 * sh_ + 0.75 * wg;
          if (sp > 0) sedLv = 2.6;
          gm = Math.max(0, Math.min(1, 0.95 * wg + 0.68 * tg - 0.12 + 0.10 * (n3[q] - 0.5)));
          if (sp > 0) gm *= 0.35;
        } else {
          const dd = d_ - this.F[q];
          const pk = Math.exp(-Math.max(dd, 0) / 340);
          fillLv = 0; fillMix = 0;
          skLv = 0.55 + 1.75 * pk + 0.35 * n3[q];
          skMix = 0;
          sed = 0; sedLv = 0; gm = 0;
        }
        sedH[q] = sed;
        const f = ramp(fillLv, fillMix);
        fillCols[q * 3] = f[0]; fillCols[q * 3 + 1] = f[1]; fillCols[q * 3 + 2] = f[2];
        const s = ramp(skLv, skMix);
        skelCols[q * 3] = s[0]; skelCols[q * 3 + 1] = s[1]; skelCols[q * 3 + 2] = s[2];
        const g = 0.20 * (1 - Math.min(rr, 1)) + 0.10 * tg;
        gapCols[q * 3] = p0[0] + g * (p2[0] - p0[0]);
        gapCols[q * 3 + 1] = p0[1] + g * (p2[1] - p0[1]);
        gapCols[q * 3 + 2] = p0[2] + g * (p2[2] - p0[2]);
        for (let lr = 0; lr < CELL; lr++) {
          const kk = CELL - 1 - lr;   // 0 at the bottom row
          // row colour is used only where sediment reaches
          const lv = sedLv + 0.85 - 0.32 * kk + (kk === 0 && n3[q] > 0.72 ? 0.55 : 0);
          const c = ramp(lv, gm);
          const o = (q * CELL + lr) * 3;
          rowCols[o] = c[0]; rowCols[o + 1] = c[1]; rowCols[o + 2] = c[2];
        }
      }
    }

    // the inner lattice of the rift — the last heat, a dull gold thread
    const on = this.innerOn, iq = this.innerQ, iB = this.innerB, ic = this.innerCol;
    for (let v = 0; v < IR; v++) {
      for (let u = 0; u < IC; u++) {
        const idx = v * IC + u;
        if (!on[idx]) continue;
        const B = iB[idx], qq = iq[idx];
        const lv = (0.08 + 0.46 * B) * (K - 1) * (0.55 + 0.45 * ember);
        let gm = Math.max(0, Math.min(1, 1 - qq / 0.40));
        gm = Math.pow(gm, 1.2) * Math.min(1, 0.4 + 1.0 * B);
        const c = ramp(lv, gm);
        ic[idx * 3] = c[0]; ic[idx * 3 + 1] = c[1]; ic[idx * 3 + 2] = c[2];
      }
    }
  }

  paint(k) {
    const d = this.img.data;
    const kind = this.pixKind, idx = this.pixIdx, prow = this.pixRow, pcol = this.pixCol;
    const sedH = this.sedH, rowCols = this.rowCols, fillCols = this.fillCols, skelCols = this.skelCols;
    const gapCols = this.gapCols, ic = this.innerCol;
    for (let p = 0, n = W * H; p < n; p++) {
      const kk = kind[p];
      let r, g, b;
      if (kk === 3) {
        const q = idx[p], lr = prow[p], lc = pcol[p];
        const top = CELL - sedH[q];
        if (lr >= top) {
          const o = (q * CELL + lr) * 3;
          r = rowCols[o]; g = rowCols[o + 1]; b = rowCols[o + 2];
        } else if (lr === 0 || lc === 0 || lc === CELL - 1) {
          const o = q * 3;
          r = skelCols[o]; g = skelCols[o + 1]; b = skelCols[o + 2];
        } else {
          const o = q * 3;
          r = fillCols[o]; g = fillCols[o + 1]; b = fillCols[o + 2];
        }
      } else if (kk === 2) {
        const o = idx[p] * 3;
        r = ic[o]; g = ic[o + 1]; b = ic[o + 2];
      } else if (kk === 1) {
        r = 9; g = 11; b = 15;
      } else {
        const o = idx[p] * 3;
        r = gapCols[o]; g = gapCols[o + 1]; b = gapCols[o + 2];
      }
      const o = p * 4;
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
    }
    this.ctx.putImageData(this.img, 0, 0);
    // crystal layer — breathes very slowly over the cooled ground
    const t = (k || 0) / FRAMES;
    const a = 0.60 + 0.30 * Math.sin(2 * Math.PI * t);
    this.ctx.save();
    this.ctx.globalCompositeOperation = "lighter";
    this.ctx.globalAlpha = a;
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

