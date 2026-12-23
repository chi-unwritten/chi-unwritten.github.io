/* ==========================================================================
   Where the Sunken Sky Reflected (가라앉은 하늘이 비친 자리), 2026 — CHI
   Live floor field for Room XXXI of the 3D gallery. The same field as the
   still plate (code/sample_25.py): after the wind has passed and the dew
   and waves have settled, the horizon is raised a little and the water
   below it has become a deeper, clearer mirror than the darkness above.
   Above the horizon only a few faint traces of afterlight and air remain
   among the dark ash lattice. Below, in the dark lattice of the water, the
   currents that rose in the twenty-second and bent at the wind in the
   twenty-third hang upside down; each cell takes the light at its top edge
   and sinks downward; fine pearl, pale blue-white and jade particles drift;
   long horizontal reflection ripples lie quietly glowing.
   As you stand in the room the horizontal slivers of the reflections drift
   down the water, the sunken band of sky breathes, and the particles
   shimmer. Drawn into a canvas that becomes a THREE.CanvasTexture on the
   floor.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const COLS = 120, ROWS = 160;
const PITCH = 6, GAP = 2;
const CELL = PITCH - GAP;                    // 4 × 4 cell inside each 6 px block
const W = COLS * PITCH, H = ROWS * PITCH;    // 720 × 960
const PITCH_PLATE = 15;                      // the plate's block pitch
const FRAMES = 40;
const LOOP = 14.0;                           // seconds per slow pass of the water

// the plate is 1800 × 2400; the canvas maps it to 720 × 960
const SX = W / 1800, SY = H / 2400;
const HZ = 1536;                             // the low horizon, in plate units

// 가라앉은 빛 — 깊은 남청에서 비취, 맑은 청백, 가장 밝은 자리의 진주빛까지
const JADE = [
  [4, 7, 8], [5, 15, 15], [7, 27, 26], [9, 43, 40], [13, 63, 57], [19, 87, 77],
  [28, 114, 98], [44, 143, 122], [72, 172, 145], [120, 200, 169], [186, 230, 202], [240, 252, 242],
];
// 지평 위의 재
const ASH = [
  [3, 4, 5], [6, 8, 9], [10, 13, 15], [15, 20, 22], [22, 30, 31], [31, 42, 43],
  [43, 58, 57], [59, 77, 74], [80, 100, 95], [106, 127, 120], [136, 155, 146],
];
// 지평 아래의 물 — 검은 남청에서 푸른 회녹까지
const WATER = [
  [2, 4, 7], [3, 6, 11], [4, 10, 17], [6, 15, 25], [9, 22, 34], [13, 30, 45],
  [19, 40, 57], [27, 53, 72], [37, 68, 88], [50, 86, 106], [68, 107, 126],
];
const KJ = JADE.length, KA = ASH.length, KW = WATER.length;

function ramp(tab, K, lv) {
  lv = lv < 0 ? 0 : lv > K - 1.001 ? K - 1.001 : lv;
  const i0 = Math.floor(lv), f = lv - i0, i1 = Math.min(i0 + 1, K - 1);
  const a = tab[i0], b = tab[i1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}
const jade = (lv) => ramp(JADE, KJ, lv);
const ash = (lv) => ramp(ASH, KA, lv);
const water = (lv) => ramp(WATER, KW, lv);

// 지평 아래로 거꾸로 매달린 기류 — 스물두 번째에서 솟고 스물세 번째에서 바람을 만난 그 여섯 줄기
const PLUMES = [
  { x0: 530, A: 1.02, pre: 30, dir: 1, B: 620, sig0: 52, sigw: 112, sigt: 230, reach: 1460, wob: 24, lam: 620, ph: 0.30, dyw: 400, blen: 760, pw: 1.45, wav: 44, wlam: 310, dec: 1.35, ep: 1.55 },
  { x0: 1160, A: 0.82, pre: -16, dir: 1, B: 200, sig0: 44, sigw: 98, sigt: 180, reach: 1340, wob: 18, lam: 560, ph: 1.70, dyw: 640, blen: 620, pw: 1.50, wav: 30, wlam: 290, dec: 1.50, ep: 1.60 },
  { x0: 1520, A: 0.62, pre: 20, dir: -1, B: 420, sig0: 40, sigw: 78, sigt: 150, reach: 1180, wob: 16, lam: 430, ph: 2.60, dyw: 500, blen: 700, pw: 1.45, wav: 30, wlam: 270, dec: 1.65, ep: 1.70 },
  { x0: 196, A: 0.64, pre: -18, dir: -1, B: 420, sig0: 42, sigw: 80, sigt: 160, reach: 1220, wob: 18, lam: 480, ph: 4.10, dyw: 470, blen: 700, pw: 1.50, wav: 26, wlam: 280, dec: 1.70, ep: 1.70 },
  { x0: 360, A: 0.30, pre: -8, dir: -1, B: 140, sig0: 34, sigw: 52, sigt: 92, reach: 860, wob: 12, lam: 360, ph: 5.20, dyw: 440, blen: 440, pw: 1.50, wav: 18, wlam: 230, dec: 2.00, ep: 1.80 },
  { x0: 1716, A: 0.42, pre: 10, dir: -1, B: 170, sig0: 34, sigw: 58, sigt: 110, reach: 1000, wob: 13, lam: 360, ph: 0.90, dyw: 470, blen: 560, pw: 1.50, wav: 18, wlam: 220, dec: 1.95, ep: 1.78 },
];
const NP = PLUMES.length;
const EXT = 900.0, EXT_P = 1.45;
const SLIVER_LAM = 30.0;
const FADE_UP = 650.0;
const GHOSTS = PLUMES.map((pl) => ({ x0: pl.x0, pre: pl.pre, ph: pl.ph, sig0: pl.sig0, A: pl.A, lam: pl.lam }));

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

function plumeCenter(pl, d) {
  const base = pl.x0 + pl.pre * (d / pl.reach);
  const damp = 1.0 - 0.35 * clamp(d / pl.dyw, 0.0, 1.0);
  const wob = pl.wob * damp * (
    Math.sin(2 * Math.PI * d / pl.lam + pl.ph)
    + 0.42 * Math.sin(2 * Math.PI * d / (pl.lam * 0.47) + pl.ph * 2.3));
  const over = Math.max(d - pl.dyw, 0.0);
  const s = over / pl.blen;
  const bend = pl.dir * pl.B * Math.pow(s, pl.pw);
  const drape = pl.dir * pl.wav * Math.sin(2 * Math.PI * over / pl.wlam + pl.ph) * clamp(s * 1.3, 0.0, 1.0);
  return base + wob + bend + drape;
}
function plumeSigma(pl, d) {
  const t = clamp(d / pl.dyw, 0.0, 1.0);
  const sigLow = pl.sig0 + (pl.sigw - pl.sig0) * Math.pow(t, 0.90);
  const over = Math.max(d - pl.dyw, 0.0);
  const sigHi = pl.sigw + (pl.sigt - pl.sigw) * (1.0 - Math.exp(-over / (pl.blen * 0.55)));
  return (d >= pl.dyw ? sigHi : sigLow) * 1.12;
}
function wobX(dv, x) {
  return (4.0 + 0.026 * dv) * Math.sin(2 * Math.PI * (HZ + dv) / 86.0 + 1.2 * Math.sin(2 * Math.PI * x / 430.0 + 0.4))
    + (2.0 + 0.010 * dv) * Math.sin(2 * Math.PI * (HZ + dv) / 27.0 + 0.7 * Math.sin(2 * Math.PI * x / 190.0));
}

// horizon profile from the six hanging plumes
const PROF = new Float32Array(1801);
for (let i = 0; i <= 1800; i++) {
  let p = 0;
  for (let n = 0; n < NP; n++) {
    const pl = PLUMES[n];
    p += pl.A * Math.exp(-0.5 * Math.pow((i - pl.x0) / (pl.sig0 * 2.2), 2));
  }
  PROF[i] = clamp(p, 0.0, 1.0);
}

// plate-space field at one point.
// returns [Gfloor, Gsliver, Grest, skyBand, slPh, slLam] for below / above merged:
//   y < HZ : Gfloor = above, Gsliver = 0, Grest = 0
function fieldAt(x, y) {
  if (y >= HZ) {
    const d = y - HZ;
    const wob = (4.0 + 0.026 * d) * Math.sin(2 * Math.PI * y / 86.0 + 1.2 * Math.sin(2 * Math.PI * x / 430.0 + 0.4))
      + (2.0 + 0.010 * d) * Math.sin(2 * Math.PI * y / 27.0 + 0.7 * Math.sin(2 * Math.PI * x / 190.0));
    const Xr = x + wob;
    let gFloor = 0, gAmp = 0;
    for (let n = 0; n < NP; n++) {
      const pl = PLUMES[n];
      const env = Math.exp(-pl.dec * Math.pow(Math.min(d / pl.reach, 3.0), pl.ep)) * Math.exp(-Math.pow(d / EXT, EXT_P));
      if (env < 0.004) continue;
      const xc = plumeCenter(pl, d);
      const sig = plumeSigma(pl, d);
      const u = (Xr - xc) / sig;
      if (u > 3.4 || u < -3.4) continue;
      const phase = 2 * Math.PI * d / (pl.lam * 1.9) + pl.ph * 1.7;
      const braid = 0.64 + 0.36 * Math.cos(3.0 * Math.PI * u * 0.62 + 1.5 * Math.sin(phase + 1.2 * u));
      const real = pl.A * 1.30 * env * braid * Math.exp(-0.5 * (u * 0.86) * (u * 0.86));
      gFloor += real * 0.56;
      gAmp += real * 0.44;
    }
    const hx = 0.62 + 0.24 * Math.sin(2 * Math.PI * x / 940.0 + 0.5) + 0.12 * Math.sin(2 * Math.PI * x / 271.0 + 1.9);
    const pr = PROF[clamp(Math.round(x), 0, 1800)];
    const skyBand = 0.30 * Math.exp(-d / 150.0) * clamp(hx, 0.2, 1.0) * (0.60 + 0.55 * pr);
    const skyLine = 0.16 * Math.exp(-Math.pow((y - (HZ + 7.0)) / 4.5, 2)) * (0.55 + 0.45 * pr);
    let refl = 0;
    const lams = [96.0, 58.0, 156.0], amps = [0.085, 0.06, 0.055], ph0s = [0.8, 2.3, 4.1];
    for (let m = 0; m < 3; m++) {
      const ph = ph0s[m] + 0.9 * Math.sin(2 * Math.PI * x / 780.0 + ph0s[m]);
      const wav = Math.exp(-d / 540.0) * Math.pow(0.5 + 0.5 * Math.cos(2 * Math.PI * d / lams[m] + ph), 2.2);
      refl += amps[m] * wav;
    }
    refl *= (0.55 + 0.75 * clamp(gFloor + gAmp + 0.6 * skyBand, 0.0, 1.2)) * clamp(d / 16.0, 0.0, 1.0);
    const horiz = 0.20 * Math.exp(-Math.pow((y - HZ) / 8.0, 2)) * clamp(hx, 0.2, 1.0) * (0.70 + 0.52 * pr);
    const gRest = 0.95 * skyBand + 0.85 * skyLine + refl + horiz;
    const slPh = 1.2 * Math.sin(2 * Math.PI * x / 640.0 + 0.3) + 0.5 * Math.sin(2 * Math.PI * x / 232.0 + 1.4)
      + 0.15 * Math.sin(2 * Math.PI * d / 140.0);
    const slLam = SLIVER_LAM * (1.0 + 0.22 * Math.sin(2 * Math.PI * x / 470.0 + 0.9));
    return [gFloor, gAmp, gRest, skyBand, slPh, slLam, horiz];
  }
  // above the horizon: a few faint traces of afterlight and air
  const du = HZ - y;
  const hx = 0.62 + 0.24 * Math.sin(2 * Math.PI * x / 940.0 + 0.5) + 0.12 * Math.sin(2 * Math.PI * x / 271.0 + 1.9);
  const pr = PROF[clamp(Math.round(x), 0, 1800)];
  const after = 0.16 * Math.exp(-du / 110.0) * (0.55 + 0.45 * Math.sin(2 * Math.PI * x / 880.0 + 1.1));
  let ghosts = 0;
  for (let n = 0; n < NP; n++) {
    const g = GHOSTS[n];
    const xc = g.x0 + 0.5 * g.pre * clamp(du / 420.0, 0.0, 1.5) + 10.0 * Math.sin(2 * Math.PI * du / 520.0 + g.ph);
    const sig = g.sig0 * (1.0 + 0.30 * clamp(du / 800.0, 0.0, 1.0));
    const u = (x - xc) / sig;
    if (u > 3.2 || u < -3.2) continue;
    const br = 0.62 + 0.38 * Math.cos(3.0 * Math.PI * u * 0.62 + 1.4 * Math.sin(2 * Math.PI * du / (g.lam * 1.9) + g.ph * 1.7));
    ghosts += g.A * 0.13 * Math.exp(-du / 330.0) * clamp(du / 14.0, 0.0, 1.0) * br * Math.exp(-0.5 * (u * 0.9) * (u * 0.9));
  }
  const haze = 0.060 * Math.exp(-du / FADE_UP) * (0.5 + 0.5 * Math.cos(2 * Math.PI * du / 210.0 + 0.8 * Math.sin(2 * Math.PI * x / 700.0)));
  const horiz = 0.20 * Math.exp(-Math.pow((y - HZ) / 8.0, 2)) * clamp(hx, 0.2, 1.0) * (0.70 + 0.52 * pr);
  return [after + haze + ghosts + 0.55 * horiz, 0, 0, 0, 0, SLIVER_LAM, horiz];
}

export class Sunkensky {
  constructor({ anisotropy = 4, seed = 2512 } = {}) {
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

    // ---------------------------------------------------------- per-cell field
    const NC = COLS * ROWS;
    this.gFloor = new Float32Array(NC);
    this.gAmp = new Float32Array(NC);
    this.gRest = new Float32Array(NC);
    this.slPh = new Float32Array(NC);
    this.slLam = new Float32Array(NC);
    this.band = new Float32Array(NC);
    this.wR = new Float32Array(NC);
    this.wG = new Float32Array(NC);
    this.wB = new Float32Array(NC);
    this.n1 = new Float32Array(NC);
    this.n2 = new Float32Array(NC);
    this.n3 = new Float32Array(NC);
    this.isWater = new Uint8Array(NC);
    this.isTopRow = new Uint8Array(NC);
    const nrnd = mulberry32(seed + 5);
    for (let q = 0; q < NC; q++) { this.n1[q] = nrnd(); this.n2[q] = nrnd(); this.n3[q] = nrnd(); }

    for (let j = 0; j < ROWS; j++) {
      const byPlate = j * PITCH_PLATE;
      const waterRow = (byPlate + PITCH_PLATE * 0.5) > HZ;
      const topRow = waterRow && (byPlate + 6 <= HZ + 6);
      const yc = (j + 0.5) * PITCH / SY;
      for (let i = 0; i < COLS; i++) {
        const xc = (i + 0.5) * PITCH / SX;
        const q = j * COLS + i;
        const f = fieldAt(xc, yc);
        this.gFloor[q] = f[0];
        this.gAmp[q] = f[1];
        this.gRest[q] = f[2];
        this.slPh[q] = f[4];
        this.slLam[q] = f[5];
        this.isWater[q] = waterRow ? 1 : 0;
        this.isTopRow[q] = topRow ? 1 : 0;
        this.band[q] = 0.86 + 0.14 * Math.sin(2 * Math.PI * (yc + 24 * Math.sin(2 * Math.PI * xc / 620 + 0.4)) / 112 + 0.7);
        const sb = clamp(f[3], 0.0, 1.3);
        const k = Math.pow(sb, 1.5);
        this.wR[q] = 44 * k;
        this.wG[q] = 58 * k;
        this.wB[q] = 62 * k;
      }
    }

    // ---------------------------------------------------------- static layers in plate space
    this.waterLayer = this._waterLayer(seed + 11);   // hanging filaments, streaks, wavelets, particles, horizon
    this.airLayer = this._airLayer(seed + 47);       // faint threads, sparse strokes, motes in the upper dark
    this.grainLayer = this._grainLayer(seed + 555);  // water's own hair-fine horizontal grain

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

  /* draw a dashed polyline in plate space: xs, ys arrays with a keep mask */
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

  _waterLayer(sseed) {
    const [cv, g] = this._layer();
    const rng = mulberry32(sseed);
    const wsum = PLUMES.reduce((a, pl) => a + Math.pow(pl.A, 1.2), 0);
    const wts = PLUMES.map((pl) => Math.pow(pl.A, 1.2) / wsum);

    /* 1) hanging filaments — the inverted currents */
    const nfall = 1350;
    for (let n = 0; n < nfall; n++) {
      let ti = -1, xi0, Aref = 0.30, pl = null;
      if (rng() < 0.16) {
        xi0 = 24 + rng() * 1752;
      } else {
        let r = rng(), k = 0;
        while (k < NP - 1 && r > wts[k]) { r -= wts[k]; k++; }
        ti = k; pl = PLUMES[k]; Aref = pl.A;
        xi0 = clamp(pl.x0 + gauss(rng) * pl.sig0 * 0.72, 18.0, 1782.0);
      }
      const dvEnd = 40 + rng() * 820;
      const u = rng();
      let L;
      if (u < 0.42) L = 24 + rng() * 72;
      else if (u < 0.76) L = 96 + rng() * 184;
      else L = 280 + rng() * 340;
      const dvStart = Math.max(2.0, dvEnd - L);
      if (dvEnd - dvStart < 14.0) continue;
      const m = Math.max(3, Math.floor((dvEnd - dvStart) / 4.2));
      const xs = new Float64Array(m), ys = new Float64Array(m), keep = new Uint8Array(m);
      const uu = gauss(rng) * 0.70;
      const wph = rng() * 6.2832, wlam = 120 + rng() * 110;
      const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832, ph3 = rng() * 6.2832;
      const gapth = 0.10 + rng() * 0.32;
      const peak = (0.34 + rng() * 0.50) * (0.55 + 0.45 * Aref);
      let wmean = 0, wc = 0;
      for (let k = 0; k < m; k++) {
        const dv = dvStart + (dvEnd - dvStart) * (k / (m - 1));
        const y = HZ + dv;
        let x;
        if (pl) x = plumeCenter(pl, dv) + uu * plumeSigma(pl, dv) + (xi0 - pl.x0) * Math.exp(-dv / 300.0);
        else x = xi0 + gauss(rng) * 0.0 + 0.15 * dv * 0.0;
        x = x + wobX(dv, x) * 0.45 + (1.2 + 0.012 * dv) * Math.sin(2 * Math.PI * dv / wlam + wph);
        xs[k] = x; ys[k] = y;
        const env = Math.exp(-Math.pow(dv / EXT, EXT_P)) * Math.exp(-0.55 * clamp((dv - 320.0) / 540.0, 0.0, 1.0));
        const slPh = 1.2 * Math.sin(2 * Math.PI * x / 640.0 + 0.3) + 0.5 * Math.sin(2 * Math.PI * x / 232.0 + 1.4) + 0.15 * Math.sin(2 * Math.PI * dv / 140.0);
        const slLam = SLIVER_LAM * (1.0 + 0.22 * Math.sin(2 * Math.PI * x / 470.0 + 0.9));
        const sliver = 0.52 + 0.48 * Math.pow(0.5 + 0.5 * Math.cos(2 * Math.PI * dv / slLam + slPh), 1.10);
        const dash = Math.sin(k * 0.36 + ph1) + 0.5 * Math.sin(k * 0.14 + ph2);
        keep[k] = (dash <= (1.05 - gapth) && x > 2.0 && x < 1798.0) ? 1 : 0;
        const rampIn = clamp((dv - dvStart) / 26.0 + 0.25, 0.0, 1.0);
        const w = peak * env * sliver * rampIn * (0.70 + 0.30 * Math.sin(k * 0.46 + ph3))
          * (1.0 + 0.55 * Math.exp(-Math.max(dv - 40.0, 0) / 70.0));
        if (keep[k]) { wmean += w; wc++; }
      }
      if (wc < 4) continue;
      const am = Math.min(0.92, (wmean / wc) * 0.55);
      const rcol = rng();
      let col;
      if (rcol < 0.30) col = `rgba(170,224,244,${am.toFixed(3)})`;
      else if (rcol < 0.36) col = `rgba(248,232,200,${Math.min(0.9, am * 0.8).toFixed(3)})`;
      else col = `rgba(84,210,174,${am.toFixed(3)})`;
      this._dashed(g, xs, ys, keep, col, 2.0);
      if (rng() < 0.10) {
        const jj = Math.floor(rng() * m);
        const r2 = rng();
        const dc = r2 < 0.30 ? `rgba(248,232,200,${Math.min(0.85, am * 1.1).toFixed(3)})`
          : r2 < 0.70 ? `rgba(178,228,246,${Math.min(0.85, am).toFixed(3)})`
            : `rgba(110,222,190,${Math.min(0.85, am * 0.9).toFixed(3)})`;
        this._bead(g, xs[jj], ys[jj], 1.0 + rng() * 0.9, dc);
      }
    }

    /* 2) long horizontal reflection streaks */
    for (let n = 0; n < 230; n++) {
      const dv = 6.0 + (2400 - HZ - 14.0) * Math.pow(rng(), 1.40);
      const y0 = HZ + dv;
      let xc;
      if (rng() < 0.82) {
        let r = rng(), k = 0;
        while (k < NP - 1 && r > wts[k]) { r -= wts[k]; k++; }
        const pl = PLUMES[k];
        xc = clamp(plumeCenter(pl, dv) + gauss(rng) * plumeSigma(pl, dv) * 0.9, 0.0, 1800.0);
      } else xc = rng() * 1800.0;
      const L = (60 + rng() * 360) * (0.55 + 0.45 * rng());
      const x0 = Math.max(2.0, Math.min(1800.0 - L - 2.0, xc - L * 0.5));
      const m = Math.floor(L / 1.6);
      if (m < 10) continue;
      const xs = new Float64Array(m), ys = new Float64Array(m), keep = new Uint8Array(m);
      const wl = 180 + rng() * 240, wa = 1.2 + rng() * 2.2, wph = rng() * 6.2832;
      const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832;
      const gapth = 0.08 + rng() * 0.26;
      let wmean = 0, wc = 0;
      for (let k = 0; k < m; k++) {
        const x = x0 + L * (k / (m - 1));
        const y = y0 + wa * Math.sin(2 * Math.PI * x / wl + wph);
        xs[k] = x; ys[k] = y;
        const dash = Math.sin(k * 0.055 + ph1) + 0.5 * Math.sin(k * 0.020 + ph2);
        keep[k] = (dash <= (1.05 - gapth) && y > HZ + 2.0 && y < 2398.0) ? 1 : 0;
        const f = fieldAt(x, y);
        const gx = f[0] + f[1] * 0.7 + f[2];
        const profX = PROF[clamp(Math.round(x), 0, 1800)];
        const fall = Math.exp(-dv / 470.0);
        const envx = clamp(Math.min(k, m - 1 - k) / (m * 0.22), 0.0, 1.0);
        const w = (0.20 + rng() * 0.36) * (0.40 + 0.75 * clamp(gx + 0.35 * profX, 0.0, 1.1)) * (0.35 + 0.65 * fall) * envx;
        if (keep[k]) { wmean += w; wc++; }
      }
      if (wc < 5) continue;
      const am = Math.min(0.8, (wmean / wc) * 0.62);
      if (am < 0.02) continue;
      const cr = rng();
      const col = cr < 0.34 ? `rgba(240,246,244,${am.toFixed(3)})`
        : cr < 0.72 ? `rgba(170,224,244,${am.toFixed(3)})`
          : `rgba(84,210,174,${am.toFixed(3)})`;
      this._dashed(g, xs, ys, keep, col, 1.9);
    }

    /* 3) fine wavelets across the whole water surface */
    for (let yb = HZ + 5.0; yb < 2394.0; yb += 7.0 + rng() * 4.0) {
      const dv = yb - HZ;
      const m = 400;
      const xs = new Float64Array(m), ys = new Float64Array(m), keep = new Uint8Array(m);
      const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832;
      const wl = 280 + rng() * 240;
      const amp = 2.2 + 4.2 * Math.min(dv / 600.0, 1.0);
      const gapth = 0.20 + rng() * 0.32;
      const peak = (0.10 + rng() * 0.16) * (0.55 + 0.50 * Math.min(dv / 260.0, 1.0));
      let wmean = 0, wc = 0;
      for (let k = 0; k < m; k++) {
        const x = k * 4.5 + 2.0;
        const y = yb + amp * Math.sin(2 * Math.PI * x / wl + ph2) + 0.42 * amp * Math.sin(2 * Math.PI * x / 148.0 + ph1);
        xs[k] = x; ys[k] = y;
        const s = Math.sin(k * 0.135 + ph1) + 0.5 * Math.sin(k * 0.061 + ph2);
        keep[k] = (s <= (1.05 - gapth) && y > HZ + 2.0 && y < 2398.0 && x < 1799) ? 1 : 0;
        const f = fieldAt(x, y);
        const gl = f[0] + f[1] * 0.7 + f[2];
        if (keep[k]) { wmean += peak * (0.10 + 0.85 * clamp(gl, 0.0, 1.05)); wc++; }
      }
      if (wc < 6) continue;
      const am = Math.min(0.7, (wmean / wc) * 0.55);
      if (am < 0.015) continue;
      const cr = rng();
      const col = cr < 0.22 ? `rgba(232,244,244,${am.toFixed(3)})`
        : cr < 0.58 ? `rgba(170,224,244,${am.toFixed(3)})`
          : `rgba(84,210,174,${am.toFixed(3)})`;
      this._dashed(g, xs, ys, keep, col, 1.7);
    }

    /* 4) sunken particles */
    const pr = mulberry32(sseed + 303);
    let placed = 0, tries = 0;
    while (placed < 1500 && tries < 140000) {
      tries++;
      const x = 4.0 + pr() * 1792.0, y = HZ + 3.0 + pr() * (2396.0 - HZ);
      const f = fieldAt(x, y);
      const gv = f[0] + f[1] * 0.7 + f[2];
      const baseW = 0.05 * Math.exp(-(y - HZ) / 700.0);
      if (pr() < (gv * 0.95 + baseW)) {
        const w = (0.30 + pr() * 0.65) * (0.40 + 0.65 * Math.min(1.0, gv + 0.15));
        const c = pr();
        let col;
        if (c < 0.24) col = `rgba(248,232,200,${Math.min(0.9, w * 1.15).toFixed(3)})`;
        else if (c < 0.66) col = `rgba(178,228,246,${Math.min(0.9, w).toFixed(3)})`;
        else col = `rgba(110,222,190,${Math.min(0.9, w * 0.9).toFixed(3)})`;
        this._bead(g, x, y, 0.9 + pr() * 1.4, col);
        placed++;
      }
    }
    /* larger soft sunken pearls — a few */
    for (let n = 0; n < 14; n++) {
      for (let t = 0; t < 60; t++) {
        const x = 10 + pr() * 1780, y = HZ + 24 + pr() * (2390 - HZ - 24);
        const f = fieldAt(x, y);
        const gv = f[0] + f[1] * 0.7 + f[2];
        if (pr() < gv * 0.65 + 0.05) {
          const w = (0.14 + pr() * 0.24) * (0.4 + 0.6 * Math.min(1.0, gv + 0.2));
          const cc = pr();
          const col = cc < 0.45 ? `rgba(248,232,200,${w.toFixed(3)})`
            : cc < 0.80 ? `rgba(178,228,246,${(w * 0.9).toFixed(3)})`
              : `rgba(110,222,190,${(w * 0.9).toFixed(3)})`;
          this._bead(g, x, y, 2.4 + pr() * 1.4, col);
          break;
        }
      }
    }
    /* sparkles along the horizon's sunken line */
    for (let n = 0; n < 110; n++) {
      const x = 4 + pr() * 1792;
      const y = HZ + gauss(pr) * 5.0 + 2.0;
      const w = (0.25 + pr() * 0.6) * (0.5 + 0.5 * PROF[clamp(Math.round(x), 0, 1800)]);
      const c = pr();
      const col = c < 0.34 ? `rgba(248,232,200,${Math.min(0.9, w * 1.2).toFixed(3)})`
        : c < 0.72 ? `rgba(178,228,246,${Math.min(0.9, w).toFixed(3)})`
          : `rgba(110,222,190,${Math.min(0.9, w * 0.85).toFixed(3)})`;
      this._bead(g, x, y, 0.9 + pr() * 0.9, col);
    }

    /* 5) the horizon line and its sunken echo */
    const lines = [
      [0.0, 0.78, 0.30, HZ - 40, HZ + 1.0],
      [-1.3, 0.52, 0.46, HZ - 40, HZ + 1.0],
      [2.6, 0.68, 0.34, HZ + 1.0, HZ + 40],
      [7.5, 0.40, 0.48, HZ + 1.0, HZ + 40],
    ];
    for (let li = 0; li < lines.length; li++) {
      const [yOff, peak, gapth, yLo, yHi] = lines[li];
      const m = 700;
      const xs = new Float64Array(m), ys = new Float64Array(m), keep = new Uint8Array(m);
      const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832;
      for (let k = 0; k < m; k++) {
        const x = k * 2.6 + 1.3;
        const y = HZ + yOff + 2.4 * Math.sin(2 * Math.PI * x / 310.0 + ph2) + 1.1 * Math.sin(2 * Math.PI * x / 97.0 + ph1);
        xs[k] = x; ys[k] = y;
        const s = Math.sin(k * 0.037 + ph1) + 0.5 * Math.sin(k * 0.083 + ph2);
        keep[k] = (s <= (1.05 - gapth) && y > yLo && y < yHi) ? 1 : 0;
      }
      const am = peak * (0.30 + 0.62 * 0.4);
      const col = li === 0 || li === 2 ? `rgba(240,246,244,${Math.min(0.9, am * 0.7 + 0.20).toFixed(3)})`
        : `rgba(150,220,240,${Math.min(0.9, am * 0.7 + 0.16).toFixed(3)})`;
      this._dashed(g, xs, ys, keep, col, li === 0 ? 3.2 : 2.0);
    }
    return cv;
  }

  _airLayer(sseed) {
    const [cv, g] = this._layer();
    const rng = mulberry32(sseed);
    /* long, very faint curved threads high in the dark */
    for (let n = 0; n < 70; n++) {
      const y0 = 50 + rng() * (HZ - 260);
      const x0 = -40 + rng() * 1840;
      const L = 260 + rng() * 660;
      const slope = -0.10 + rng() * 0.26;
      const m = Math.floor(L / 2.6);
      if (m < 14) continue;
      const xs = new Float64Array(m), ys = new Float64Array(m), keep = new Uint8Array(m);
      const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832;
      const amp1 = 4 + rng() * 12, wl1 = 360 + rng() * 340, amp2 = 1.5 + rng() * 2.5;
      const gapth = 0.28 + rng() * 0.32;
      let cnt = 0;
      for (let k = 0; k < m; k++) {
        const x = x0 + L * (k / (m - 1));
        const y = y0 + slope * (x - x0) + amp1 * Math.sin(2 * Math.PI * x / wl1 + ph2) + amp2 * Math.sin(2 * Math.PI * x / 120.0 + ph1);
        xs[k] = x; ys[k] = y;
        const s = Math.sin(k * 0.036 + ph1) + 0.5 * Math.sin(k * 0.015 + ph2);
        keep[k] = (s <= (1.05 - gapth) && x > 2 && x < 1798 && y > 3 && y < HZ - 1) ? 1 : 0;
        if (keep[k]) cnt++;
      }
      if (cnt < 10) continue;
      const am = Math.min(0.45, 0.075 + rng() * 0.075);
      const col = rng() < 0.42 ? `rgba(150,220,240,${am.toFixed(3)})` : `rgba(84,210,174,${(am * 0.9).toFixed(3)})`;
      this._dashed(g, xs, ys, keep, col, 1.6);
    }
    /* very sparse falling strokes, only near the horizon */
    for (let n = 0; n < 120; n++) {
      const yEnd = HZ - 460 + rng() * 452;
      const L = rng() < 0.72 ? 18 + rng() * 60 : 78 + rng() * 112;
      const yStart = Math.max(4, yEnd - L);
      if (yEnd - yStart < 10) continue;
      const slope = clamp(0.10 + 0.05 * gauss(rng), 0.02, 0.22);
      const xi = 20 + rng() * 1760;
      const m = Math.max(3, Math.floor((yEnd - yStart) / 4.0));
      const xs = new Float64Array(m), ys = new Float64Array(m), keep = new Uint8Array(m);
      const wph = rng() * 6.2832, ph1 = rng() * 6.2832, ph2 = rng() * 6.2832;
      for (let k = 0; k < m; k++) {
        const y = yStart + (yEnd - yStart) * (k / (m - 1));
        const x = xi - slope * (yEnd - y) + 1.4 * Math.sin(2 * Math.PI * y / 190.0 + wph);
        xs[k] = x; ys[k] = y;
        const s = Math.sin(k * 0.25 + ph1) + 0.5 * Math.sin(k * 0.10 + ph2);
        keep[k] = s <= (0.55 + rng() * 0.0 + 0.27) ? 1 : 0;
      }
      const dyy = HZ - (yStart + yEnd) * 0.5;
      const am = Math.min(0.5, Math.exp(-dyy / 300.0) * 0.10);
      const col = rng() < 0.45 ? `rgba(150,220,240,${am.toFixed(3)})` : `rgba(84,210,174,${(am * 0.9).toFixed(3)})`;
      this._dashed(g, xs, ys, keep, col, 1.6);
    }
    /* dim motes in the upper dark */
    for (let n = 0; n < 140; n++) {
      const x = 4 + rng() * 1792, y = 10 + rng() * (HZ - 16);
      const du = HZ - y;
      const w = (0.10 + rng() * 0.24) * (0.35 + 0.65 * clamp(du / 1100.0, 0.0, 1.0));
      const col = rng() < 0.45 ? `rgba(150,220,240,${w.toFixed(3)})` : `rgba(84,210,174,${(w * 0.9).toFixed(3)})`;
      this._bead(g, x, y, 0.9 + rng() * 0.8, col);
    }
    return cv;
  }

  _grainLayer(sseed) {
    const [cv, g] = this._layer();
    const rng = mulberry32(sseed);
    for (let li = 0; li < 40; li++) {
      const yStart = HZ + 10 + rng() * (2400 - HZ - 18);
      const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832;
      const peak = 0.06 + rng() * 0.10;
      const gapth = 0.35 + rng() * 0.27;
      const xs = [], ys = [], keep = [];
      let x = 0, y = yStart, k = 0;
      while (x < 1798 && y > HZ + 2 && y < 2398) {
        const ang = 0.022 * Math.sin(2 * Math.PI * 1.5 * y / 2400 + 0.5 * Math.sin(2 * Math.PI * 1.2 * x / 1800 + ph1) + ph2)
          + 0.010 * Math.sin(2 * Math.PI * 4.0 * y / 2400 - 1.6 * x / 1800 + ph2 * 1.7);
        y += Math.tan(ang); x += 2.2; k++;
        const s = Math.sin(k * 0.030 + ph1 * 3.1) + 0.55 * Math.sin(k * 0.085 + ph2 * 5.3);
        xs.push(x); ys.push(y); keep.push(s <= (1.05 - gapth) ? 1 : 0);
      }
      if (xs.length > 8) {
        this._dashed(g, xs, ys, keep, `rgba(64,96,112,${Math.min(0.4, 0.06 + peak * 0.9).toFixed(3)})`, 1.8);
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
    const band = this.band;

    // per-cell field: the horizontal slivers of the reflections drift slowly down the water
    for (let q = 0; q < NC; q++) {
      let sl = 0;
      if (this.isWater[q]) {
        const amp = this.gAmp[q];
        if (amp > 0.002) {
          const c = 0.5 + 0.5 * Math.cos(2 * Math.PI * ((q % COLS) * PITCH / SX) / this.slLam[q] + this.slPh[q] + tau * 0.5);
          sl = amp * Math.pow(c, 1.10);
        }
      }
      const breathe = this.isWater[q] ? (0.94 + 0.06 * Math.sin(tau + (q % 17) * 0.37)) : 1.0;
      const r = soft(this.gFloor[q] + sl + this.gRest[q]) * breathe;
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
    const wR = this.wR, wG = this.wG, wB = this.wB;
    for (let j = 0; j < ROWS; j++) {
      const by = j * PITCH;
      const isWaterRow = this.isWater[j * COLS] === 1;
      const isTopRow = this.isTopRow[j * COLS] === 1;
      for (let i = 0; i < COLS; i++) {
        const q = j * COLS + i;
        const bx = i * PITCH;
        const wave = 0.93 + 0.07 * Math.sin(2 * Math.PI * (t - (j / ROWS) * 0.5 - (i / COLS) * 0.10));
        const a1 = n1[q], a2 = n2[q], a3 = n3[q];
        const gg = g[q] * wave;

        const gt = gapT[q], gl = gapL[q];
        if (gt > 0.05) {
          const c = jade(0.30 + 2.7 * Math.min(1.15, gt));
          for (let py = by; py < by + GAP; py++) {
            for (let px = bx; px < bx + PITCH; px++) {
              const o = (py * W + px) * 4;
              d[o] = Math.min(255, c[0] + wR[q]); d[o + 1] = Math.min(255, c[1] + wG[q]); d[o + 2] = Math.min(255, c[2] + wB[q]); d[o + 3] = 255;
            }
          }
        }
        if (gl > 0.05) {
          const c = jade(0.30 + 2.7 * Math.min(1.15, gl));
          for (let py = by; py < by + PITCH; py++) {
            for (let px = bx; px < bx + GAP; px++) {
              const o = (py * W + px) * 4;
              d[o] = Math.min(255, c[0] + wR[q]); d[o + 1] = Math.min(255, c[1] + wG[q]); d[o + 2] = Math.min(255, c[2] + wB[q]); d[o + 3] = 255;
            }
          }
        }

        const rr = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
        if (!isWaterRow) {
          // -------------------------------------------- 지평 위 — 재의 격자
          if (gg < 0.045) {
            const topLv = 1.75 + 1.05 * a1 + 0.45 * Math.sin(2 * Math.PI * j / 9.0 + 1.3 * Math.sin(2 * Math.PI * i / 11.0));
            rr[0] = ash(topLv);
            const baseLv = 0.58 + 0.50 * a2;
            rr[1] = ash(baseLv); rr[2] = ash(baseLv); rr[3] = ash(0.40);
            const gr = 1 + Math.floor(a3 * 2);
            if (gr < 3) rr[gr] = ash(1.15 + 0.80 * a1);
          } else {
            let nrise = Math.round(Math.pow(Math.max(0, Math.min(1.05, gg)), 1.10) * CELL + (a1 - 0.5) * 1.2);
            nrise = Math.max(1, Math.min(CELL, nrise));
            const peak = Math.min((0.22 + 0.74 * gg) * (KJ - 1), KJ - 1.0);
            rr[0] = ash(0.55 + 0.55 * a2);
            rr[1] = ash(0.22); rr[2] = ash(0.22); rr[3] = ash(0.22);
            for (let kk = 0; kk < nrise; kk++) {
              const row = CELL - 1 - kk;
              const fr = nrise > 1 ? kk / (nrise - 1) : 0;
              let lv = peak * (1.0 - 0.60 * Math.pow(fr, 0.9));
              if (kk === 0) lv = Math.min(lv + 0.55, KJ - 0.05);
              if (kk === nrise - 1 && nrise > 1) lv = Math.min(lv + 0.45, KJ - 0.05);
              lv *= 0.92 + 0.16 * a3;
              rr[row] = jade(Math.min(lv, KJ - 0.05));
            }
            if (nrise >= CELL) rr[0] = jade(Math.min(peak * 0.80 + 1.15, KJ - 0.05));
          }
        } else if (isTopRow) {
          // -------------------------------------------- 지평선에 걸친 맨 윗줄 — 잠긴 하늘의 물가선
          rr[0] = jade(1.15 + 0.55 * a1);
          const wl = water(1.2 + 0.7 * a2);
          rr[1] = wl; rr[2] = wl; rr[3] = wl;
        } else if (gg < 0.045) {
          // -------------------------------------------- 잠긴 격자 — 물의 어두운 칸
          const base = water(0.35 + 0.40 * a2);
          rr[1] = base; rr[2] = base; rr[3] = base;
          rr[0] = water(1.30 + 0.85 * a1 + 0.40 * Math.sin(2 * Math.PI * j / 7.0 + 1.3 * Math.sin(2 * Math.PI * i / 11.0)));
          const gr = 1 + Math.floor(a3 * 2);
          if (gr < 3) rr[gr] = water(1.05 + 0.80 * a1);
        } else {
          // -------------------------------------------- 위 가장자리부터 아래로 가라앉는 빛
          let nfill = Math.round(Math.pow(Math.max(0, Math.min(1.05, gg)), 1.06) * CELL + (a1 - 0.5) * 1.2);
          nfill = Math.max(1, Math.min(CELL, nfill));
          const peak = Math.min((0.22 + 0.74 * gg) * (KJ - 1), KJ - 1.0);
          const base = water(0.30);
          rr[0] = water(1.5 + 0.5 * a2);
          rr[1] = base; rr[2] = base; rr[3] = base;
          for (let kk = 0; kk < nfill; kk++) {
            const row = kk;
            const fr = nfill > 1 ? kk / (nfill - 1) : 0;
            let lv = peak * (1.0 - 0.60 * Math.pow(fr, 0.9));
            if (kk === 0) lv = Math.min(lv + 0.60, KJ - 0.05);
            if (kk === nfill - 1 && nfill > 1) lv = Math.min(lv + 0.42, KJ - 0.05);
            lv *= 0.92 + 0.16 * a3;
            rr[row] = jade(Math.min(lv, KJ - 0.05));
          }
          if (nfill >= CELL) rr[CELL - 1] = jade(Math.min(peak * 0.55 + 0.55, KJ - 0.05));
        }

        const wr = wR[q], wg = wG[q], wb = wB[q];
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

    // static layers, breathing over the lattice (additive); the water slowly shifts
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.86 + 0.10 * Math.sin(2 * Math.PI * t);
    ctx.drawImage(this.grainLayer, 0, 0);
    ctx.globalAlpha = 0.70 + 0.22 * Math.sin(2 * Math.PI * (t + 0.25));
    ctx.drawImage(this.waterLayer, 0, 0);
    ctx.globalAlpha = 0.78 + 0.16 * Math.sin(2 * Math.PI * (t + 0.55));
    ctx.drawImage(this.airLayer, 0, 0);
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
