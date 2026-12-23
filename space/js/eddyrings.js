/* ==========================================================================
   The Rings Left by the Eddy (소용돌이가 남긴 고리), 2026 — CHI
   Live floor field for Room XXXIII of the 3D gallery. The same field as the
   still plate (code/sample_27.py): after the great convection of the
   twenty-sixth has turned once and gone, three families of thin, crisp jade
   and pale blue-white wave rings remain in the deep water from centres
   slightly out of step with one another and overlap and interfere. On the
   deep navy and black-jade lattice the rings cross into moiré and bright
   nodes; each cell the rings reach opens outward from the centre that sent
   it; and a pearl and pale amber warmth gathers only at the crossings where
   the rings overlap most strongly. As you stand in the room a broad pulse of
   light travels slowly outward through the left-over rings, the cells
   breathe, and the particles and pearls shimmer. Drawn into a canvas that
   becomes a THREE.CanvasTexture on the floor.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const COLS = 120, ROWS = 160;
const PITCH = 6, GAP = 2;
const CELL = PITCH - GAP;                    // 4 × 4 cell inside each 6 px block
const W = COLS * PITCH, H = ROWS * PITCH;    // 720 × 960
const PITCH_PLATE = 15;                      // the plate's block pitch
const FRAMES = 40;
const LOOP = 16.0;                           // seconds per slow outward pass of the pulse of light through the rings

// the plate is 1800 × 2400; the canvas maps it to 720 × 960
const SX = W / 1800, SY = H / 2400;

// 깊은 물 — 검은 남청에서 검은 비취빛까지
const WATER = [
  [2, 3, 6], [3, 5, 10], [4, 8, 15], [5, 12, 21], [7, 17, 28], [10, 23, 37],
  [14, 30, 46], [20, 39, 57], [27, 49, 69], [36, 61, 82], [48, 76, 97],
];
// 고리의 빛 — 깊은 남청에서 검은 비취, 맑은 비취, 청백, 가장 밝은 자리의 진주빛까지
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

// 어긋난 세 중심 — 잦아든 회전이 남긴 자리 (sample_27.py 와 같은 값)
const CENTERS = [
  { n: "a", cx: 735, cy: 1150, lam: 44.0, ph: 0.18, th0: 0.9, kap: 0.0021, wob: 3.2, wk: 3, wp: 0.6, gain: 1.00, col: "j" },
  { n: "b", cx: 1060, cy: 1375, lam: 47.0, ph: 0.62, th0: 2.7, kap: -0.0019, wob: 2.6, wk: 4, wp: 1.9, gain: 0.96, col: "c" },
  { n: "c", cx: 865, cy: 1545, lam: 50.2, ph: 0.90, th0: 4.4, kap: 0.0017, wob: 3.0, wk: 5, wp: 3.1, gain: 0.90, col: "j" },
];
const NCEN = CENTERS.length;
const PROFILE_P = 7.5;
const SOFT_P = 2.0;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function soft(rc) { return clamp(rc / (1.0 + 0.30 * rc), 0.0, 1.15); }
function smooth(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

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

function ringGeom(cen, x, y) {
  const dx = x - cen.cx, dy = y - cen.cy;
  const r0 = Math.sqrt(dx * dx + dy * dy);
  const th = Math.atan2(dx, -dy);
  const r = Math.max(r0 + cen.wob * Math.sin(cen.wk * th + cen.wp), 0.0);
  return [r, th];
}
function ringAmp(cen, r, th) {
  const inner = 1.0 - Math.exp(-Math.pow(Math.max(r - 16.0, 0.0) / 104.0, 1.8));
  const outer = 1.0 / (1.0 + Math.pow(r / 1250.0, 3.0));
  const ang = 0.14 + 0.86 * (0.5 + 0.5 * Math.cos(th - cen.th0 - cen.kap * r));
  return inner * outer * ang * cen.gain;
}

export class Eddyrings {
  constructor({ anisotropy = 4, seed = 2712 } = {}) {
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
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.generateMipmaps = true;
    this.texture.anisotropy = anisotropy;

    const NC = COLS * ROWS;
    this.depth = new Float32Array(NC);
    this.band = new Float32Array(NC);
    this.dirX = new Float32Array(NC);
    this.dirY = new Float32Array(NC);
    this.f0 = new Float32Array(NC);
    this.s0 = new Float32Array(NC);
    this.f1 = new Float32Array(NC);
    this.s1 = new Float32Array(NC);
    this.f2 = new Float32Array(NC);
    this.s2 = new Float32Array(NC);
    this.n1 = new Float32Array(NC);
    this.n2 = new Float32Array(NC);
    this.n3 = new Float32Array(NC);
    const nrnd = mulberry32(seed + 5);
    for (let q = 0; q < NC; q++) { this.n1[q] = nrnd(); this.n2[q] = nrnd(); this.n3[q] = nrnd(); }

    // ---------------------------------------------------------- static per-cell field at t = 0
    const fs = [this.f0, this.f1, this.f2];
    const ss = [this.s0, this.s1, this.s2];
    const cxArr = new Float32Array(NC), cyArr = new Float32Array(NC);
    for (let j = 0; j < ROWS; j++) {
      const yc = (j + 0.5) * PITCH_PLATE;
      for (let i = 0; i < COLS; i++) {
        const xc = (i + 0.5) * PITCH_PLATE;
        const q = j * COLS + i;
        cxArr[q] = xc; cyArr[q] = yc;
        let best = -1, bi = 0;
        for (let k = 0; k < NCEN; k++) {
          const cen = CENTERS[k];
          const [r, th] = ringGeom(cen, xc, yc);
          const a = ringAmp(cen, r, th);
          const c = 0.5 + 0.5 * Math.cos(2 * Math.PI * (r / cen.lam + cen.ph));
          const f = a * Math.pow(Math.max(c, 0), PROFILE_P);
          const s = a * Math.pow(Math.max(c, 0), SOFT_P);
          fs[k][q] = f; ss[k][q] = s;
          const contrib = f + 0.35 * s;
          if (contrib > best) { best = contrib; bi = k; }
        }
        const cend = CENTERS[bi];
        const ddx = xc - cend.cx, ddy = yc - cend.cy;
        const nn = Math.sqrt(ddx * ddx + ddy * ddy) + 1e-6;
        this.dirX[q] = ddx / nn;
        this.dirY[q] = ddy / nn;
        const ax = Math.abs(xc - 900.0) / 900.0;
        this.depth[q] = 0.034 + 0.026 * Math.exp(-Math.pow((yc - 1330.0) / 950.0, 2)) * (1.0 - 0.35 * clamp(ax, 0.0, 1.0));
        this.band[q] = 0.86 + 0.14 * Math.sin(2 * Math.PI * (yc + 24 * Math.sin(2 * Math.PI * xc / 620.0 + 0.4)) / 112.0 + 0.7);
      }
    }

    // ---------------------------------------------------------- static layers in plate space
    this.ringLayer = this._ringLayer(seed + 500);        // the crisp jade and pale blue-white rings
    this.nodeLayer = this._nodeLayer(seed + 777);        // pearls and pale amber at the strongest crossings
    this.particleLayer = this._particleLayer(seed + 303); // fine particles in the dark water
    this.grainLayer = this._grainLayer(seed + 555);      // the deep water's own hair-fine grain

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

  _bead(g, x, y, r, color) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, 6.2832);
    g.fill();
  }

  _glow(g, x, y, r, rgb, a) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rgb},${a})`);
    gr.addColorStop(0.45, `rgba(${rgb},${(a * 0.36).toFixed(4)})`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, r, 0, 6.2832);
    g.fill();
  }

  _ringLayer(sseed) {
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";
    const rng = mulberry32(sseed);
    const rmax = 1760.0;
    for (let ci = 0; ci < NCEN; ci++) {
      const cen = CENTERS[ci];
      const lam = cen.lam;
      let k = 1;
      while (true) {
        const rk = (k - cen.ph) * lam;
        k++;
        if (rk < 14.0) continue;
        if (rk > rmax) break;
        const n = Math.max(48, Math.floor((2 * Math.PI * rk) / 2.4));
        const xs = new Float64Array(n), ys = new Float64Array(n), es = new Float64Array(n);
        const streak = 0.55 + 0.45 * (0.5 + 0.5 * Math.pow(Math.sin(k * 1.37 + ci * 2.1), 2));
        let any = false;
        for (let t = 0; t < n; t++) {
          const th = -Math.PI + (2 * Math.PI * t) / n;
          const rEff = rk + cen.wob * Math.sin(cen.wk * th + cen.wp);
          const amp = ringAmp(cen, rk, th);
          const grain = 0.84 + 0.16 * Math.sin(th * 19.0 + k * 2.3 + ci * 1.1);
          const e = amp * streak * grain;
          xs[t] = cen.cx + rEff * Math.sin(th);
          ys[t] = cen.cy - rEff * Math.cos(th);
          es[t] = e;
          if (e > 0.035) any = true;
        }
        if (!any) continue;
        // colour — family a jade, family b pale blue-white, family c mostly jade with a few pale blue-white
        const rr = rng();
        let rgb;
        if (ci === 0) rgb = rr < 0.82 ? "92,214,178" : "170,226,246";
        else if (ci === 1) rgb = rr < 0.74 ? "170,226,246" : "92,214,178";
        else rgb = rr < 0.62 ? "92,214,178" : "170,226,246";
        const chunk = Math.max(6, Math.floor(n / 64));
        g.lineWidth = 2.0;
        for (let a = 0; a < n; a += chunk) {
          const b = Math.min(n, a + chunk + 1);
          let em = 0;
          for (let t = a; t < b; t++) if (es[t] > em) em = es[t];
          if (em <= 0.035) continue;
          const alpha = Math.min(0.82, em * 0.95);
          g.strokeStyle = `rgba(${rgb},${alpha.toFixed(3)})`;
          g.beginPath();
          g.moveTo(xs[a], ys[a]);
          for (let t = a + 1; t < b; t++) g.lineTo(xs[t], ys[t]);
          g.stroke();
        }
        // tiny pearl sparks where the arc is strongest
        if (rng() < 0.36) {
          const cand = [];
          for (let t = 0; t < n; t++) if (es[t] > 0.68) cand.push(t);
          if (cand.length) {
            for (let c = 0; c < Math.min(3, cand.length); c++) {
              const t = cand[Math.floor(rng() * cand.length)];
              this._bead(g, xs[t], ys[t], 1.0 + rng() * 0.8, `rgba(250,236,208,${(0.25 + rng() * 0.3).toFixed(3)})`);
            }
          }
        }
      }
    }
    return cv;
  }

  _nodeLayer(sseed) {
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";
    const rng = mulberry32(sseed);
    const NC = COLS * ROWS;
    const node = new Float32Array(NC);
    for (let q = 0; q < NC; q++) {
      const a = this.f0[q], b = this.f1[q], c = this.f2[q];
      node[q] = a * b + b * c + a * c + 1.2 * a * b * c;
    }
    // local maxima of the node field (within 2 cells), threshold 0.40
    const peaks = [];
    for (let j = 2; j < ROWS - 2; j++) {
      for (let i = 2; i < COLS - 2; i++) {
        const q = j * COLS + i;
        const v = node[q];
        if (v < 0.40) continue;
        let isMax = true;
        for (let dj = -2; dj <= 2 && isMax; dj++) {
          for (let di = -2; di <= 2; di++) {
            if (dj === 0 && di === 0) continue;
            if (node[(j + dj) * COLS + i + di] > v) { isMax = false; break; }
          }
        }
        if (isMax) peaks.push([v, (i + 0.5) * PITCH_PLATE, (j + 0.5) * PITCH_PLATE]);
      }
    }
    peaks.sort((a, b) => b[0] - a[0]);
    const chosen = [];
    for (const p of peaks) {
      if (chosen.length >= 46) break;
      if (chosen.some((c) => Math.hypot(c[1] - p[1], c[2] - p[2]) < 150.0)) continue;
      chosen.push(p);
    }
    for (const p of chosen) {
      const strength = clamp((p[0] - 0.34) / 0.62, 0.15, 1.0);
      // soft warm glow — pale amber and pearl
      this._glow(g, p[1], p[2], 28 + 44 * strength, "255,206,140", 0.06 + 0.20 * strength);
      this._glow(g, p[1], p[2], 14 + 20 * strength, "250,232,206", 0.08 + 0.24 * strength);
      // the pearl at the crossing
      this._bead(g, p[1], p[2], 1.6 + 1.4 * strength, `rgba(252,242,222,${Math.min(0.92, 0.50 + 0.40 * strength).toFixed(3)})`);
      // warm specks around it
      const nd = Math.round(5 + 9 * strength);
      for (let n = 0; n < nd; n++) {
        const x = p[1] + gauss(rng) * (3.4 + 3.8 * strength);
        const y = p[2] + gauss(rng) * (3.4 + 3.8 * strength);
        if (x < 4 || x > 1796 || y < 4 || y > 2396) continue;
        const w = (0.22 + 0.38 * rng()) * (0.45 + 0.55 * strength);
        if (rng() < 0.52) this._bead(g, x, y, 0.9 + rng() * 1.0, `rgba(255,208,140,${Math.min(0.85, w).toFixed(3)})`);
        else this._bead(g, x, y, 0.9 + rng() * 0.9, `rgba(250,234,208,${Math.min(0.85, w).toFixed(3)})`);
      }
    }
    return cv;
  }

  _particleLayer(sseed) {
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";
    const pr = mulberry32(sseed);
    const NC = COLS * ROWS;
    const at = (x, y) => {
      const i = clamp(Math.floor(x / PITCH_PLATE), 0, COLS - 1);
      const j = clamp(Math.floor(y / PITCH_PLATE), 0, ROWS - 1);
      return this.f0[j * COLS + i] + this.f1[j * COLS + i] + this.f2[j * COLS + i] + 0.5 * (this.s0[j * COLS + i] + this.s1[j * COLS + i] + this.s2[j * COLS + i]);
    };
    let placed = 0, tries = 0;
    while (placed < 560 && tries < 120000) {
      tries++;
      const x = 4 + pr() * 1792, y = 4 + pr() * 2392;
      const fv = at(x, y);
      if (pr() < (fv * 0.55 + 0.045)) {
        const w = (0.16 + 0.36 * pr()) * (0.45 + 0.55 * Math.min(1.0, fv + 0.2));
        const c = pr();
        let col;
        if (c < 0.24) col = `rgba(250,234,204,${Math.min(0.85, w * 1.05).toFixed(3)})`;
        else if (c < 0.66) col = `rgba(172,224,244,${Math.min(0.85, w).toFixed(3)})`;
        else col = `rgba(84,208,172,${Math.min(0.85, w * 0.9).toFixed(3)})`;
        this._bead(g, x, y, 0.8 + pr() * 0.9, col);
        placed++;
      }
    }
    /* a few larger soft pearls — rare */
    for (let n = 0; n < 8; n++) {
      for (let t = 0; t < 80; t++) {
        const x = 10 + pr() * 1780, y = 10 + pr() * 2380;
        const fv = at(x, y);
        if (pr() < fv * 0.55 + 0.05) {
          const w = (0.10 + 0.22 * pr()) * (0.4 + 0.6 * Math.min(1.0, fv + 0.2));
          const cc = pr();
          const col = cc < 0.40 ? `rgba(250,234,204,${w.toFixed(3)})`
            : cc < 0.80 ? `rgba(172,224,244,${(w * 0.9).toFixed(3)})`
              : `rgba(84,208,172,${(w * 0.9).toFixed(3)})`;
          this._glow(g, x, y, 8 + pr() * 5, "190,230,240", 0.10 + 0.12 * pr());
          this._bead(g, x, y, 2.2 + pr() * 1.3, col);
          break;
        }
      }
    }
    /* dust in the dark */
    for (let n = 0; n < 130; n++) {
      const x = 4 + pr() * 1792, y = 4 + pr() * 2392;
      const fv = at(x, y);
      if (pr() < 0.62 + fv) continue;
      const w = 0.08 + 0.20 * pr();
      const c = pr();
      const col = c < 0.45 ? `rgba(172,224,244,${w.toFixed(3)})` : c < 0.80 ? `rgba(84,208,172,${(w * 0.9).toFixed(3)})` : `rgba(250,234,204,${(w * 0.8).toFixed(3)})`;
      this._bead(g, x, y, 0.7 + pr() * 0.7, col);
    }
    return cv;
  }

  _grainLayer(sseed) {
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";
    const rng = mulberry32(sseed);
    for (let li = 0; li < 32; li++) {
      const yStart = 20 + rng() * 2360;
      const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832;
      const peak = 0.05 + rng() * 0.07;
      const gapth = 0.36 + rng() * 0.26;
      g.strokeStyle = `rgba(54,88,106,${Math.min(0.4, 0.06 + peak * 0.9).toFixed(3)})`;
      g.lineWidth = 1.8;
      let x = 0, y = yStart, open = false, k = 0;
      g.beginPath();
      while (x < 1798 && y > 2 && y < 2398) {
        const ang = 0.024 * Math.sin(2 * Math.PI * 1.5 * y / 2400 + 0.5 * Math.sin(2 * Math.PI * 1.2 * x / 1800 + ph1) + ph2)
          + 0.011 * Math.sin(2 * Math.PI * 4.0 * y / 2400 - 1.6 * x / 1800 + ph2 * 1.7);
        y += Math.tan(ang) * 4.0; x += 4.0; k++;
        const i = clamp(Math.floor(x / PITCH_PLATE), 0, COLS - 1);
        const j = clamp(Math.floor(y / PITCH_PLATE), 0, ROWS - 1);
        const q = j * COLS + i;
        const F = this.f0[q] + this.f1[q] + this.f2[q];
        const S = this.s0[q] + this.s1[q] + this.s2[q];
        const gv = F + 0.3 * S + 0.034;
        const s = Math.sin(k * 0.052 + ph1 * 3.1) + 0.55 * Math.sin(k * 0.152 + ph2 * 5.3);
        const ok = gv < 0.12 && s <= (1.05 - gapth) && y > 2 && y < 2398;
        if (!ok) { open = false; continue; }
        if (!open) { g.moveTo(x, y); open = true; } else g.lineTo(x, y);
      }
      g.stroke();
    }
    return cv;
  }

  advance(k) {
    if (k === this.lastK) return;
    this.lastK = k;
    this._k = k;
  }

  paint(k) {
    const t = (k % FRAMES) / FRAMES;            // 0..1 — a pulse of light travels outward through the rings over LOOP
    const tau = 2 * Math.PI * t;
    const d = this.img.data;
    const NC = COLS * ROWS;
    const G = this._g || (this._g = new Float32Array(NC));
    const gapT = this._gapT || (this._gapT = new Float32Array(NC));
    const gapL = this._gapL || (this._gapL = new Float32Array(NC));
    const Wr = this._wr || (this._wr = new Float32Array(NC));
    const Wg = this._wg || (this._wg = new Float32Array(NC));
    const Wb = this._wb || (this._wb = new Float32Array(NC));
    const band = this.band, depth = this.depth;
    const f0 = this.f0, f1 = this.f1, f2 = this.f2, s0 = this.s0, s1 = this.s1, s2 = this.s2;

    // per-cell field: the rings stay where they were left; a broad pulse of light travels slowly outward
    // through each family (one ring after another brightening) and the cells breathe
    for (let j = 0; j < ROWS; j++) {
      const yc = (j + 0.5) * PITCH_PLATE;
      for (let i = 0; i < COLS; i++) {
        const xc = (i + 0.5) * PITCH_PLATE;
        const q = j * COLS + i;
        let F = 0, S = 0;
        let a0 = 0, a1 = 0, a2 = 0;
        for (let c = 0; c < NCEN; c++) {
          const cen = CENTERS[c];
          const [r, th] = ringGeom(cen, xc, yc);
          const amp = ringAmp(cen, r, th);
          const co = 0.5 + 0.5 * Math.cos(2 * Math.PI * (r / cen.lam + cen.ph));
          const cc = co < 0 ? 0 : co;
          // fast powers of cc: 7.5 = 7 + 0.5
          const c2 = cc * cc, c4 = c2 * c2, c7 = c4 * c2 * cc;
          const pulse = 0.80 + 0.30 * (0.5 + 0.5 * Math.cos(2 * Math.PI * (r / (cen.lam * 7.0) - t)));
          const fv = amp * c7 * Math.sqrt(cc) * pulse;
          const sv = amp * c2 * pulse;
          F += fv; S += sv;
          if (c === 0) a0 = fv; else if (c === 1) a1 = fv; else a2 = fv;
        }
        const cross = a0 * a1 + a1 * a2 + a0 * a2 + 1.2 * a0 * a1 * a2;
        const total = 1.04 * F + 0.34 * S + 0.64 * Math.min(1.6, cross) + depth[q] + 0.008;
        const breathe = 0.94 + 0.06 * Math.sin(tau + (q % 17) * 0.37);
        G[q] = soft(total) * band[q] * breathe;
        const cw = Math.pow(clamp(cross, 0, 1), 1.5);
        Wr[q] = cw * 44; Wg[q] = cw * 31; Wb[q] = cw * 13;
      }
    }
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const q = j * COLS + i;
        const v = G[q];
        gapT[q] = v * 0.5 + (j > 0 ? G[q - COLS] * 0.5 : 0);
        gapL[q] = v * 0.5 + (i > 0 ? G[q - 1] * 0.5 : 0);
      }
    }

    const n1 = this.n1, n2 = this.n2, n3 = this.n3;
    const dirX = this.dirX, dirY = this.dirY;

    for (let j = 0; j < ROWS; j++) {
      const by = j * PITCH;
      for (let i = 0; i < COLS; i++) {
        const q = j * COLS + i;
        const bx = i * PITCH;
        const a1n = n1[q], a2n = n2[q], a3 = n3[q];
        const gg = G[q];
        const wr = Wr[q], wg = Wg[q], wb = Wb[q];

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

        // the 4 × 4 cell
        if (gg < 0.045) {
          // -------------------------------------------- 잠긴 물의 어두운 칸 — 아랫면에 물가선
          const baseLv = water(0.35 + 0.40 * a2n);
          const topLv = water(0.50 + 0.35 * a1n);
          const sideLv = water(0.95 + 0.55 * a2n);
          const botLv = water(1.30 + 0.85 * a1n + 0.40 * Math.sin(2 * Math.PI * j / 7.0 + 1.3 * Math.sin(2 * Math.PI * i / 11.0)));
          const grainLv = water(1.05 + 0.80 * a1n);
          const gr = 1 + Math.floor(a3 * 2);
          for (let ry = 0; ry < CELL; ry++) {
            const py = by + GAP + ry;
            for (let cx = 0; cx < CELL; cx++) {
              const px = bx + GAP + cx;
              const o = (py * W + px) * 4;
              let c;
              if (ry === 0) c = topLv;
              else if (ry === CELL - 1) c = botLv;
              else if (cx === 0 || cx === CELL - 1) c = sideLv;
              else if (ry === gr) c = grainLv;
              else c = baseLv;
              d[o] = Math.min(255, c[0] + wr); d[o + 1] = Math.min(255, c[1] + wg); d[o + 2] = Math.min(255, c[2] + wb); d[o + 3] = 255;
            }
          }
        } else {
          // -------------------------------------------- 고리가 지나간 칸 — 중심에서 바깥으로 빛이 차오른다
          const tcol = Math.pow(Math.max(0, Math.min(1.05, gg)), 1.06);
          let nfill = tcol * CELL + (a1n - 0.5) * 1.2;
          nfill = Math.max(1.0, Math.min(CELL, nfill));
          const peak = Math.min((0.22 + 0.74 * Math.min(1.05, gg)) * (KL - 1), KL - 1.0);
          const ux = dirX[q], uy = dirY[q];
          const baseW = water(0.30);
          const sideR = water(0.85 + 0.40 * a2n);
          const topC = lift(Math.min(peak * 0.55 + 0.55, KL - 0.05));
          const em = 0.92 + 0.16 * a3;
          for (let ry = 0; ry < CELL; ry++) {
            const py = by + GAP + ry;
            for (let cx = 0; cx < CELL; cx++) {
              const px = bx + GAP + cx;
              const o = (py * W + px) * 4;
              const qp = ((cx - 1.5) * ux + (ry - 1.5) * uy) + 0.5 * CELL;
              let c, f = (cx === 0 || cx === CELL - 1) ? 0.80 : 1.0;
              if (qp < nfill) {
                const fr = clamp(qp / Math.max(nfill - 1.0, 1e-3), 0.0, 1.0);
                let lv = peak * (1.0 - 0.60 * Math.pow(fr, 0.9));
                if (qp < 0.95) lv = Math.min(lv + 0.60, KL - 0.05);
                if (qp > nfill - 1.45) lv = Math.min(lv + 0.42, KL - 0.05);
                lv *= em;
                c = lift(Math.min(lv, KL - 0.05));
              } else {
                c = (cx === 0 || cx === CELL - 1) ? sideR : baseW;
                f = 1.0;
              }
              if (nfill >= CELL - 0.01 && ry === 0) c = topC;
              d[o] = Math.min(255, c[0] * f + wr); d[o + 1] = Math.min(255, c[1] * f + wg); d[o + 2] = Math.min(255, c[2] * f + wb); d[o + 3] = 255;
            }
          }
        }
      }
    }
    this.ctx.putImageData(this.img, 0, 0);

    // static layers, breathing over the lattice (additive)
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.86 + 0.10 * Math.sin(tau);
    ctx.drawImage(this.grainLayer, 0, 0);
    ctx.globalAlpha = 0.78 + 0.14 * Math.sin(2 * Math.PI * (t + 0.15));
    ctx.drawImage(this.ringLayer, 0, 0);
    ctx.globalAlpha = 0.66 + 0.24 * Math.sin(2 * Math.PI * (t + 0.45));
    ctx.drawImage(this.particleLayer, 0, 0);
    ctx.globalAlpha = 0.78 + 0.18 * Math.sin(2 * Math.PI * (t + 0.60));
    ctx.drawImage(this.nodeLayer, 0, 0);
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
