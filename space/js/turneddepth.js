/* ==========================================================================
   Where the Depth Turned Over (물밑이 뒤집힌 자리), 2026 — CHI
   Live floor field for Room XXXII of the 3D gallery. The same field as the
   still plate (code/sample_26.py): the low horizon is erased and the whole
   frame goes inside the water — a fine lattice of deep water from black navy
   to black jade. From the lower centre a great slow convection blooms upward
   in soft asymmetrical arcs: tight curls around a small spiral eye, wider
   arcs rising on the right, crossing the top and sliding left. Each cell the
   flow reaches takes its light at its bottom edge and fills upward; the pearl,
   pale blue-white and jade particles and hair-thin streamlined strands that
   lay sunk rise slowly along the arcs; faint pearl and pale amber warmth
   lingers only at the deepest rotation centre and where the strands cross.
   As you stand in the room the rising light travels slowly up the arcs, the
   cells breathe, and the particles shimmer. Drawn into a canvas that becomes
   a THREE.CanvasTexture on the floor.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const COLS = 120, ROWS = 160;
const PITCH = 6, GAP = 2;
const CELL = PITCH - GAP;                    // 4 × 4 cell inside each 6 px block
const W = COLS * PITCH, H = ROWS * PITCH;    // 720 × 960
const PITCH_PLATE = 15;                      // the plate's block pitch
const FRAMES = 40;
const LOOP = 16.0;                           // seconds per slow pass of the turning water

// the plate is 1800 × 2400; the canvas maps it to 720 × 960
const SX = W / 1800, SY = H / 2400;
const CX = 906, CY = 1786;                   // the rotation centre at the lower centre
const ELL_X = 1.08;
const D2R = Math.PI / 180;

// 깊은 물 — 검은 남청에서 검은 비취빛까지
const WATER = [
  [2, 3, 6], [3, 5, 10], [4, 8, 15], [5, 12, 21], [7, 17, 28], [10, 23, 37],
  [14, 30, 46], [20, 39, 57], [27, 49, 69], [36, 61, 82], [48, 76, 97],
];
// 떠오르는 빛 — 깊은 남청에서 검은 비취, 맑은 비취, 청백, 진주빛까지
const LIFT = [
  [4, 6, 8], [5, 14, 14], [7, 25, 24], [9, 40, 37], [13, 58, 52], [19, 80, 70],
  [28, 106, 91], [42, 134, 114], [66, 163, 138], [108, 194, 164], [168, 222, 199], [228, 245, 238],
];
const KL = LIFT.length, KW = WATER.length;

function ramp(tab, K, lv) {
  lv = lv < 0 ? 0 : lv > K - 1.001 ? K - 1.001 : lv;
  const i0 = Math.floor(lv), f = lv - i0, i1 = Math.min(i0 + 1, K - 1);
  const a = tab[i0], b = tab[i1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}
const lift = (lv) => ramp(LIFT, KL, lv);
const water = (lv) => ramp(WATER, KW, lv);

// 소용돌이의 원호들 — 모두 반시계(오른쪽이 오르고, 위를 지나 왼쪽으로 스민다)
const RIBBONS = [
  { n: "c0", phi0: 232, sweep: 300, r0: 26, kap: 58, gam: 1.05, sig0: 13, sig1: 22, amp: 0.50 },
  { n: "c1", phi0: 150, sweep: 150, r0: 66, kap: 82, gam: 1.10, sig0: 20, sig1: 32, amp: 0.52 },
  { n: "c2", phi0: 206, sweep: 170, r0: 112, kap: 106, gam: 1.10, sig0: 24, sig1: 40, amp: 0.58 },
  { n: "a3", phi0: 168, sweep: 150, r0: 150, kap: 150, gam: 1.12, sig0: 30, sig1: 56, amp: 0.82 },
  { n: "a4", phi0: 186, sweep: 190, r0: 235, kap: 245, gam: 1.14, sig0: 34, sig1: 66, amp: 0.88 },
  { n: "a5", phi0: 200, sweep: 215, r0: 340, kap: 330, gam: 1.15, sig0: 38, sig1: 78, amp: 0.92 },
  { n: "a6", phi0: 212, sweep: 225, r0: 480, kap: 400, gam: 1.16, sig0: 42, sig1: 90, amp: 0.90 },
  { n: "a7", phi0: 222, sweep: 250, r0: 620, kap: 430, gam: 1.18, sig0: 46, sig1: 98, amp: 0.86 },
  { n: "a9", phi0: 95, sweep: 132, r0: 780, kap: 560, gam: 1.20, sig0: 48, sig1: 104, amp: 0.80 },
  { n: "a10", phi0: 78, sweep: 120, r0: 1000, kap: 380, gam: 1.20, sig0: 52, sig1: 110, amp: 0.70 },
  { n: "a11", phi0: 60, sweep: 86, r0: 1270, kap: 350, gam: 1.22, sig0: 54, sig1: 116, amp: 0.60 },
  { n: "r1", phi0: 298, sweep: 86, r0: 760, kap: 190, gam: 1.15, sig0: 40, sig1: 76, amp: 0.50 },
  { n: "l1", phi0: -15, sweep: 70, r0: 960, kap: 140, gam: 1.15, sig0: 40, sig1: 72, amp: 0.46 },
  { n: "b1", phi0: 35, sweep: 92, r0: 700, kap: 330, gam: 1.20, sig0: 44, sig1: 88, amp: 0.62 },
  { n: "a12", phi0: 85, sweep: 116, r0: 1500, kap: 250, gam: 1.20, sig0: 48, sig1: 92, amp: 0.50 },
];
const NR = RIBBONS.length;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function soft(rc) { return clamp(rc / (1.0 + 0.30 * rc), 0.0, 1.15); }

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(rng) {
  const u = Math.max(rng(), 1e-9), v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function ribCurve(rb, s) {
  const sw = rb.sweep * D2R;
  const phi = rb.phi0 * D2R - sw * s;
  const R = rb.r0 + rb.kap * Math.pow(s, rb.gam);
  return [CX + R * Math.sin(phi), CY - R * Math.cos(phi)];
}
function ribSigma(rb, s) {
  return rb.sig0 + (rb.sig1 - rb.sig0) * Math.pow(s, 1.15);
}
function ribEnv(rb, s) {
  const rise = clamp(s / 0.05, 0.0, 1.0);
  const fall = Math.pow(clamp((1.0 - s) / 0.22, 0.0, 1.0), 1.35);
  return rb.amp * rise * fall;
}

// the field of one ribbon at a plate-space point (x, y)
function ribFieldAt(rb, k, x, y) {
  const dx = x - CX, dy = y - CY;
  const r = Math.sqrt(dx * dx + dy * dy);
  const phi = Math.atan2(dx, -dy);
  const sw = rb.sweep * D2R, p0 = rb.phi0 * D2R;
  let best = 0;
  for (let w = -1; w <= 1; w++) {
    const ph = phi + w * 2 * Math.PI;
    let s = (p0 - ph) / sw;
    if (s < -0.03 || s > 1.03) continue;
    s = clamp(s, 0.0, 1.0);
    const R = rb.r0 + rb.kap * Math.pow(s, rb.gam);
    const sig = ribSigma(rb, s);
    const Rp = rb.kap * rb.gam * Math.pow(Math.max(s, 1e-4), rb.gam - 1) / sw;
    const rr = Math.max(R, 1.0);
    const d = Math.abs(r - R) / Math.sqrt(1.0 + (Rp / rr) * (Rp / rr));
    if (d > sig * 2.5) continue;
    const env = ribEnv(rb, s) * (0.78 + 0.22 * Math.cos(2 * Math.PI * s * 5.0 + k * 1.3));
    const v = env * Math.exp(-0.5 * (d / sig) * (d / sig));
    if (v > best) best = v;
  }
  return best;
}

function boxBlurGrid(a, cols, rows, radius, passes) {
  let cur = a;
  for (let p = 0; p < passes; p++) {
    const tmp = new Float32Array(a.length);
    const out = new Float32Array(a.length);
    const k = 2 * radius + 1;
    for (let j = 0; j < rows; j++) {
      let acc = 0;
      for (let i = -radius; i <= radius; i++) acc += cur[j * cols + clamp(i, 0, cols - 1)];
      for (let i = 0; i < cols; i++) {
        tmp[j * cols + i] = acc / k;
        acc += cur[j * cols + clamp(i + radius + 1, 0, cols - 1)] - cur[j * cols + clamp(i - radius, 0, cols - 1)];
      }
    }
    for (let i = 0; i < cols; i++) {
      let acc = 0;
      for (let j = -radius; j <= radius; j++) acc += tmp[clamp(j, 0, rows - 1) * cols + i];
      for (let j = 0; j < rows; j++) {
        out[j * cols + i] = acc / k;
        acc += tmp[clamp(j + radius + 1, 0, rows - 1) * cols + i] - tmp[clamp(j - radius, 0, rows - 1) * cols + i];
      }
    }
    cur = out;
  }
  return cur;
}
function percentile(arr, p) {
  const a = Float32Array.from(arr).sort();
  return a[clamp(Math.floor(p * (a.length - 1)), 0, a.length - 1)];
}

export class Turneddepth {
  constructor({ anisotropy = 4, seed = 2612 } = {}) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = this.canvas.getContext("2d");
    this.img = this.ctx.createImageData(W, H);
    // every pixel starts opaque black, so the additive layers composite against the
    // lattice (a transparent pixel would un-premultiply the layer colour to full brightness)
    for (let i = 3; i < this.img.data.length; i += 4) this.img.data[i] = 255;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.texture.anisotropy = anisotropy;

    const NC = COLS * ROWS;
    this.gBase = new Float32Array(NC);
    this.band = new Float32Array(NC);
    this.phi = new Float32Array(NC);
    this.warmR = new Float32Array(NC);
    this.warmG = new Float32Array(NC);
    this.warmB = new Float32Array(NC);
    this.n1 = new Float32Array(NC);
    this.n2 = new Float32Array(NC);
    this.n3 = new Float32Array(NC);
    const nrnd = mulberry32(seed + 5);
    for (let q = 0; q < NC; q++) { this.n1[q] = nrnd(); this.n2[q] = nrnd(); this.n3[q] = nrnd(); }

    // ---------------------------------------------------------- per-cell ribbon fields
    const ribFields = [];
    for (let k = 0; k < NR; k++) ribFields.push(new Float32Array(NC));
    const raw = new Float32Array(NC);
    const core = new Float32Array(NC);
    const halo = new Float32Array(NC);
    const depth = new Float32Array(NC);
    for (let j = 0; j < ROWS; j++) {
      const yc = (j + 0.5) * PITCH / SY;
      for (let i = 0; i < COLS; i++) {
        const xc = (i + 0.5) * PITCH / SX;
        const q = j * COLS + i;
        let sum = 0;
        for (let k = 0; k < NR; k++) {
          const v = ribFieldAt(RIBBONS[k], k, xc, yc);
          ribFields[k][q] = v;
          sum += v;
        }
        raw[q] = sum;
        const dx = xc - CX, dy = yc - CY;
        const re = Math.sqrt((dx / ELL_X) * (dx / ELL_X) + dy * dy);
        core[q] = 0.60 * Math.exp(-Math.pow(re / 118.0, 1.55)) + 0.28 * Math.exp(-Math.pow(re / 420.0, 1.05));
        halo[q] = 0.08 * Math.exp(-Math.pow(re / 1050.0, 1.25));
        const ax = Math.abs(xc - CX) / 900.0;
        depth[q] = 0.036 + 0.030 * Math.exp(-Math.pow((yc - 1560.0) / 950.0, 2)) * (1.0 - 0.45 * clamp(ax, 0.0, 1.0));
        this.phi[q] = Math.atan2(dx, -dy);
        this.band[q] = 0.86 + 0.14 * Math.sin(2 * Math.PI * (yc + 24 * Math.sin(2 * Math.PI * xc / 620 + 0.4)) / 112 + 0.7);
      }
    }

    const ref = percentile(raw, 0.985);
    const flow = new Float32Array(NC);
    for (let q = 0; q < NC; q++) flow[q] = raw[q] / ref;
    const bodyRaw = boxBlurGrid(flow, COLS, ROWS, 5, 2);
    const bref = percentile(bodyRaw, 0.98);
    const body = new Float32Array(NC);
    for (let q = 0; q < NC; q++) body[q] = bodyRaw[q] / bref;

    // pairwise crossings of the arcs — 결들이 엇갈리는 자리
    const cross = new Float32Array(NC);
    const acc = new Float32Array(NC);
    for (let k = 0; k < NR; k++) {
      let mx = 0;
      const f = ribFields[k];
      for (let q = 0; q < NC; q++) if (f[q] > mx) mx = f[q];
      const inv = mx > 1e-6 ? 1 / mx : 0;
      for (let q = 0; q < NC; q++) {
        const fn = f[q] * inv;
        cross[q] += fn * acc[q];
        acc[q] += fn;
      }
    }

    for (let q = 0; q < NC; q++) {
      const g = 0.90 * flow[q] + 0.40 * core[q] + halo[q] + 0.42 * body[q] + 0.16 * clamp(cross[q], 0.0, 1.5) + depth[q];
      this.gBase[q] = g;
      const cw = Math.pow(clamp(core[q], 0.0, 1.4), 1.4);
      const cc = Math.pow(clamp(cross[q], 0.0, 1.0), 1.2);
      this.warmR[q] = cw * 58 + cc * 62;
      this.warmG[q] = cw * 44 + cc * 42;
      this.warmB[q] = cw * 22 + cc * 17;
    }

    this.cross = cross;

    // ---------------------------------------------------------- static layers in plate space
    this.strandLayer = this._strandLayer(seed + 11);   // rising streamlined filaments along the arcs
    this.particleLayer = this._particleLayer(seed + 303); // lifted particles
    this.warmLayer = this._warmLayer(seed + 777);      // warmth at the core and the crossings
    this.grainLayer = this._grainLayer(seed + 555);   // the deep water's own hair-fine grain

    this.lastK = -1;
    this.frames = FRAMES;
    this.advance(0);
    this.paint(0);
  }

  _layer() {
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d");
    g.setTransform(SX, 0, 0, SY, 0, 0);
    g.lineCap = "round";
    g.lineJoin = "round";
    return [c, g];
  }

  _dashed(g, xs, ys, keep, color, width) {
    let open = false;
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    for (let k = 0; k < xs.length; k++) {
      if (!keep[k]) { open = false; continue; }
      if (!open) { g.moveTo(xs[k], ys[k]); open = true; }
      else g.lineTo(xs[k], ys[k]);
      const nk = k + 1 < xs.length ? keep[k + 1] : false;
      if (!nk) { g.stroke(); g.beginPath(); open = false; }
    }
    if (open) g.stroke();
  }

  _bead(g, x, y, r, color) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, 6.2832);
    g.fill();
  }

  _gridAt(x, y) {
    const i = clamp(Math.floor(x / PITCH_PLATE), 0, COLS - 1);
    const j = clamp(Math.floor(y / PITCH_PLATE), 0, ROWS - 1);
    return this.gBase[j * COLS + i];
  }

  _strandLayer(sseed) {
    const [cv, g] = this._layer();
    const rng = mulberry32(sseed);
    for (let k = 0; k < NR; k++) {
      const rb = RIBBONS[k];
      const nstr = Math.round((150 + 300 * rb.amp + 110 * (rb.n[0] === "a" ? 1.0 : 0.4)) * 0.34);
      for (let n = 0; n < nstr; n++) {
        const u0 = gauss(rng) * 0.62;
        const brN = 1.2 + 1.2 * rng();
        const brPh = rng() * 6.2832;
        const brAmp = 0.20 + 0.24 * rng();
        const wph = rng() * 6.2832;
        const u = rng();
        let ln;
        if (u < 0.30) ln = 0.05 + 0.08 * rng();
        else if (u < 0.68) ln = 0.13 + 0.23 * rng();
        else ln = 0.36 + 0.44 * rng();
        const s1 = 0.08 + 0.92 * rng();
        const s0 = Math.max(0.0, s1 - ln);
        if (s1 - s0 < 0.03) continue;

        // sample a coarse polyline first to find the arc length
        const NS = 26;
        const sxm = new Float64Array(NS), sym = new Float64Array(NS), sarc = new Float64Array(NS);
        for (let t = 0; t < NS; t++) {
          const s = s0 + (s1 - s0) * (t / (NS - 1));
          const p = ribCurve(rb, s);
          sxm[t] = p[0]; sym[t] = p[1];
          sarc[t] = t === 0 ? 0 : sarc[t - 1] + Math.hypot(sxm[t] - sxm[t - 1], sym[t] - sym[t - 1]);
        }
        const tot = sarc[NS - 1];
        if (tot < 26.0) continue;
        const m = Math.min(150, Math.max(8, Math.floor(tot / 2.2)));
        const xs = new Float64Array(m), ys = new Float64Array(m), keep = new Uint8Array(m);
        const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832, ph3 = rng() * 6.2832;
        const gapth = 0.06 + 0.34 * rng();
        const peak = 0.46 + 0.59 * rng();
        let wmean = 0, wc = 0;
        let prevX = 0, prevY = 0;
        for (let t = 0; t < m; t++) {
          const target = tot * (t / (m - 1));
          let lo = 0, hi = NS - 1;
          while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (sarc[mid] <= target) lo = mid; else hi = mid; }
          const f = sarc[hi] > sarc[lo] ? (target - sarc[lo]) / (sarc[hi] - sarc[lo]) : 0;
          const s = s0 + (s1 - s0) * ((lo + f) / (NS - 1));
          const p = ribCurve(rb, s);
          if (t > 0) { prevX = xs[t - 1]; prevY = ys[t - 1]; }
          // tangent from a small forward difference
          const pf = ribCurve(rb, Math.min(1.0, s + 0.002));
          let tx = pf[0] - p[0], ty = pf[1] - p[1];
          const tn = Math.hypot(tx, ty) + 1e-9;
          tx /= tn; ty /= tn;
          const nx = -ty, ny = tx;
          const sig = ribSigma(rb, s);
          const off = sig * (u0 + brAmp * Math.sin(2 * Math.PI * brN * s + brPh)) + 2.4 * Math.sin(Math.PI * s * 3.0 + wph);
          const x = p[0] + nx * off, y = p[1] + ny * off;
          xs[t] = x; ys[t] = y;
          const dash = Math.sin(t * 0.10 + ph1) + 0.5 * Math.sin(t * 0.037 + ph2);
          keep[t] = (dash <= (1.05 - gapth) && x > 3 && x < 1797 && y > 3 && y < 2397) ? 1 : 0;
          const taper = clamp((s - s0) / 0.022, 0.0, 1.0) * clamp((s1 - s) / 0.04, 0.0, 1.0);
          const w = peak * ribEnv(rb, s) * taper * (0.66 + 0.34 * Math.sin(t * 0.06 + ph3));
          if (keep[t]) { wmean += w; wc++; }
        }
        if (wc < 5) continue;
        const am = Math.min(0.92, (wmean / wc) * 0.55);
        if (am < 0.012) continue;
        const rcol = rng();
        let col;
        if (rcol < 0.46) col = `rgba(84,210,174,${am.toFixed(3)})`;
        else if (rcol < 0.86) col = `rgba(170,224,244,${am.toFixed(3)})`;
        else col = `rgba(248,232,200,${Math.min(0.9, am * 0.8).toFixed(3)})`;
        this._dashed(g, xs, ys, keep, col, 2.0);
        if (rng() < 0.07) {
          const jj = Math.floor(rng() * m);
          const r2 = rng();
          const dc = r2 < 0.30 ? `rgba(248,232,200,${Math.min(0.85, am * 1.1).toFixed(3)})`
            : r2 < 0.70 ? `rgba(178,228,246,${Math.min(0.85, am).toFixed(3)})`
              : `rgba(110,222,190,${Math.min(0.85, am * 0.9).toFixed(3)})`;
          this._bead(g, xs[jj], ys[jj], 1.0 + rng() * 0.9, dc);
        }
      }
    }
    return cv;
  }

  _particleLayer(sseed) {
    const [cv, g] = this._layer();
    const pr = mulberry32(sseed);
    let placed = 0, tries = 0;
    while (placed < 620 && tries < 90000) {
      tries++;
      const x = 4.0 + pr() * 1792.0, y = 4.0 + pr() * 2392.0;
      const gv = this._gridAt(x, y);
      const rr = Math.hypot(x - CX, y - CY);
      const baseW = 0.05 * Math.exp(-rr / 1400.0);
      if (pr() < (gv * 0.90 + baseW)) {
        const w = (0.30 + 0.68 * pr()) * (0.40 + 0.65 * Math.min(1.0, gv + 0.15));
        const c = pr();
        let col;
        if (c < 0.22) col = `rgba(248,232,200,${Math.min(0.9, w * 1.15).toFixed(3)})`;
        else if (c < 0.64) col = `rgba(178,228,246,${Math.min(0.9, w).toFixed(3)})`;
        else col = `rgba(110,222,190,${Math.min(0.9, w * 0.9).toFixed(3)})`;
        this._bead(g, x, y, 0.9 + pr() * 1.1, col);
        placed++;
      }
    }
    /* larger soft pearls — a few */
    for (let n = 0; n < 8; n++) {
      for (let t = 0; t < 60; t++) {
        const x = 10 + pr() * 1780, y = 10 + pr() * 2380;
        const gv = this._gridAt(x, y);
        if (pr() < gv * 0.60 + 0.035) {
          const w = (0.14 + pr() * 0.26) * (0.4 + 0.6 * Math.min(1.0, gv + 0.2));
          const cc = pr();
          const col = cc < 0.42 ? `rgba(248,232,200,${w.toFixed(3)})`
            : cc < 0.80 ? `rgba(178,228,246,${(w * 0.9).toFixed(3)})`
              : `rgba(110,222,190,${(w * 0.9).toFixed(3)})`;
          this._bead(g, x, y, 2.4 + pr() * 1.4, col);
          break;
        }
      }
    }
    return cv;
  }

  _warmLayer(sseed) {
    const [cv, g] = this._layer();
    const rng = mulberry32(sseed);
    /* the deepest rotation centre */
    for (let n = 0; n < 240; n++) {
      const th = (rng() * 2 - 1) * Math.PI;
      const rr0 = Math.abs(gauss(rng)) * 92.0 + rng() * 24.0;
      const x = CX + rr0 * ELL_X * Math.sin(th);
      const y = CY - rr0 * Math.cos(th);
      if (x < 4 || x > 1796 || y < 4 || y > 2396) continue;
      const w = (0.22 + 0.40 * rng()) * Math.exp(-rr0 / 150.0);
      const c = rng();
      const col = c < 0.50 ? `rgba(255,208,140,${Math.min(0.9, w * 0.95).toFixed(3)})`
        : `rgba(248,232,200,${Math.min(0.9, w).toFixed(3)})`;
      this._bead(g, x, y, 1.0 + rng() * 1.1, col);
    }
    /* where the strands cross — local peaks of the crossing field */
    const peaks = [];
    for (let j = 2; j < ROWS - 2; j++) {
      for (let i = 2; i < COLS - 2; i++) {
        const q = j * COLS + i;
        const v = this.cross[q];
        if (v < 0.16) continue;
        let isMax = true;
        for (let dj = -2; dj <= 2 && isMax; dj++) {
          for (let di = -2; di <= 2; di++) {
            if (dj === 0 && di === 0) continue;
            if (this.cross[(j + dj) * COLS + i + di] > v) { isMax = false; break; }
          }
        }
        if (isMax) peaks.push([v, (i + 0.5) * PITCH_PLATE, (j + 0.5) * PITCH_PLATE]);
      }
    }
    peaks.sort((a, b) => b[0] - a[0]);
    const chosen = [];
    for (const p of peaks) {
      if (chosen.length >= 46) break;
      if (chosen.some((c) => Math.hypot(c[1] - p[1], c[2] - p[2]) < 120)) continue;
      chosen.push(p);
    }
    for (const p of chosen) {
      const nd = Math.round(8 + 16 * Math.min(1.0, p[0]));
      for (let n = 0; n < nd; n++) {
        const x = p[1] + gauss(rng) * 11.0;
        const y = p[2] + gauss(rng) * 11.0;
        if (x < 4 || x > 1796 || y < 4 || y > 2396) continue;
        const w = (0.22 + 0.36 * rng()) * Math.min(1.0, 0.40 + 3.0 * p[0]);
        const c = rng();
        const col = c < 0.55 ? `rgba(255,208,140,${Math.min(0.9, w * 0.9).toFixed(3)})`
          : `rgba(248,232,200,${Math.min(0.9, w).toFixed(3)})`;
        this._bead(g, x, y, 1.0 + rng() * 1.0, col);
      }
    }
    return cv;
  }

  _grainLayer(sseed) {
    const [cv, g] = this._layer();
    const rng = mulberry32(sseed);
    for (let li = 0; li < 34; li++) {
      const yStart = 20 + rng() * 2360;
      const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832;
      const peak = 0.05 + rng() * 0.08;
      const gapth = 0.35 + rng() * 0.27;
      const xs = [], ys = [], keep = [];
      let x = 0, y = yStart, k = 0;
      while (x < 1798 && y > 2 && y < 2398) {
        const ang = 0.026 * Math.sin(2 * Math.PI * 1.5 * y / 2400 + 0.5 * Math.sin(2 * Math.PI * 1.2 * x / 1800 + ph1) + ph2)
          + 0.012 * Math.sin(2 * Math.PI * 4.0 * y / 2400 - 1.6 * x / 1800 + ph2 * 1.7);
        y += Math.tan(ang) * 4.0; x += 4.0; k++;
        const gv = this._gridAt(x, y);
        const s = Math.sin(k * 0.052 + ph1 * 3.1) + 0.55 * Math.sin(k * 0.152 + ph2 * 5.3);
        const ok = gv < 0.10 && s <= (1.05 - gapth) && y > 2 && y < 2398;
        xs.push(x); ys.push(y); keep.push(ok ? 1 : 0);
      }
      if (xs.length > 8) {
        this._dashed(g, xs, ys, keep, `rgba(56,90,108,${Math.min(0.4, 0.06 + peak * 0.9).toFixed(3)})`, 1.8);
      }
    }
    return cv;
  }

  advance(k) {
    if (k === this.lastK) return;
    this.lastK = k;
    this._k = k;
  }

  paint(k) {
    const t = (k % FRAMES) / FRAMES;
    const tau = 2 * Math.PI * t;
    const d = this.img.data;
    const NC = COLS * ROWS;
    const g = this._g || (this._g = new Float32Array(NC));
    const gapT = this._gapT || (this._gapT = new Float32Array(NC));
    const gapL = this._gapL || (this._gapL = new Float32Array(NC));
    const band = this.band, phi = this.phi, gBase = this.gBase;

    // per-cell field: the rising light travels slowly up the arcs; the cells breathe
    for (let q = 0; q < NC; q++) {
      const pulse = 0.5 + 0.5 * Math.cos(3.0 * phi[q] + tau);
      const breathe = 0.94 + 0.06 * Math.sin(tau + (q % 17) * 0.37);
      const r = soft(gBase[q] * (0.82 + 0.26 * pulse)) * breathe;
      g[q] = r * band[q];
    }
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const q = j * COLS + i;
        const v = g[q];
        gapT[q] = v * 0.5 + (j > 0 ? g[q - COLS] * 0.5 : 0);
        gapL[q] = v * 0.5 + (i > 0 ? g[q - 1] * 0.5 : 0);
      }
    }

    const n1 = this.n1, n2 = this.n2, n3 = this.n3;
    const warmR = this.warmR, warmG = this.warmG, warmB = this.warmB;
    for (let j = 0; j < ROWS; j++) {
      const by = j * PITCH;
      for (let i = 0; i < COLS; i++) {
        const q = j * COLS + i;
        const bx = i * PITCH;
        const a1 = n1[q], a2 = n2[q], a3 = n3[q];
        const gg = g[q];
        const wr = warmR[q], wg = warmG[q], wb = warmB[q];

        const gt = gapT[q], gl = gapL[q];
        if (gt > 0.05) {
          const c = lift(0.30 + 2.7 * Math.min(1.15, gt));
          for (let py = by; py < by + GAP; py++) {
            for (let px = bx; px < bx + PITCH; px++) {
              const o = (py * W + px) * 4;
              d[o] = Math.min(255, c[0] + wr); d[o + 1] = Math.min(255, c[1] + wg); d[o + 2] = Math.min(255, c[2] + wb); d[o + 3] = 255;
            }
          }
        }
        if (gl > 0.05) {
          const c = lift(0.30 + 2.7 * Math.min(1.15, gl));
          for (let py = by; py < by + PITCH; py++) {
            for (let px = bx; px < bx + GAP; px++) {
              const o = (py * W + px) * 4;
              d[o] = Math.min(255, c[0] + wr); d[o + 1] = Math.min(255, c[1] + wg); d[o + 2] = Math.min(255, c[2] + wb); d[o + 3] = 255;
            }
          }
        }

        const rr = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
        if (gg < 0.045) {
          // -------------------------------------------- 잠긴 물의 어두운 칸 — 아랫면에 물가선
          const baseLv = 0.35 + 0.40 * a2;
          rr[1] = water(baseLv); rr[2] = water(baseLv);
          rr[3] = water(1.30 + 0.85 * a1 + 0.40 * Math.sin(2 * Math.PI * j / 7.0 + 1.3 * Math.sin(2 * Math.PI * i / 11.0)));
          rr[0] = water(0.50 + 0.35 * a1);
          const gr = 1 + Math.floor(a3 * 2);
          if (gr < 3) rr[gr] = water(1.05 + 0.80 * a1);
        } else {
          // -------------------------------------------- 아래 가장자리부터 위로 차오르는 빛
          let nfill = Math.round(Math.pow(Math.max(0, Math.min(1.05, gg)), 1.06) * CELL + (a1 - 0.5) * 1.2);
          nfill = Math.max(1, Math.min(CELL, nfill));
          const peak = Math.min((0.22 + 0.74 * gg) * (KL - 1), KL - 1.0);
          const base = water(0.30);
          rr[0] = base; rr[1] = base; rr[2] = base;
          rr[3] = water(1.5 + 0.5 * a2);
          for (let kk = 0; kk < nfill; kk++) {
            const row = CELL - 1 - kk;
            const fr = nfill > 1 ? kk / (nfill - 1) : 0;
            let lv = peak * (1.0 - 0.60 * Math.pow(fr, 0.9));
            if (kk === 0) lv = Math.min(lv + 0.60, KL - 0.05);
            if (kk === nfill - 1 && nfill > 1) lv = Math.min(lv + 0.42, KL - 0.05);
            lv *= 0.92 + 0.16 * a3;
            rr[row] = lift(Math.min(lv, KL - 0.05));
          }
          if (nfill >= CELL) rr[0] = lift(Math.min(peak * 0.55 + 0.55, KL - 0.05));
        }

        for (let ry = 0; ry < CELL; ry++) {
          const c = rr[ry];
          const py = by + GAP + ry;
          for (let cx = 0; cx < CELL; cx++) {
            const px = bx + GAP + cx;
            const o = (py * W + px) * 4;
            const f = (cx === 0 || cx === CELL - 1) ? 0.78 : 1.0;
            d[o] = Math.min(255, c[0] * f + wr); d[o + 1] = Math.min(255, c[1] * f + wg); d[o + 2] = Math.min(255, c[2] * f + wb); d[o + 3] = 255;
          }
        }
      }
    }
    this.ctx.putImageData(this.img, 0, 0);

    // static layers, breathing over the lattice (additive)
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.86 + 0.10 * Math.sin(2 * Math.PI * t);
    ctx.drawImage(this.grainLayer, 0, 0);
    ctx.globalAlpha = 0.76 + 0.16 * Math.sin(2 * Math.PI * (t + 0.20));
    ctx.drawImage(this.strandLayer, 0, 0);
    ctx.globalAlpha = 0.66 + 0.24 * Math.sin(2 * Math.PI * (t + 0.45));
    ctx.drawImage(this.particleLayer, 0, 0);
    ctx.globalAlpha = 0.70 + 0.28 * Math.sin(2 * Math.PI * (t + 0.70));
    ctx.drawImage(this.warmLayer, 0, 0);
    ctx.restore();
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
