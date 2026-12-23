/* ==========================================================================
   What the Wind Left Behind (바람이 남긴 것), 2026 — CHI
   Live floor field for Room XXX of the 3D gallery. The same field as the
   still plate (code/sample_24.py): after the wind has passed, the jade
   strands that were scattered into the air come slowly down as fine
   slanted strokes through the upper darkness, touch the low horizon as a
   quiet stipple of pearl and pale amber dew, and set calm horizontal
   waves spreading below it. The low horizon and the dark ash lattice of
   the twenty-second stay as they were; almost no light reaches the
   lattice above this time.
   As you stand in the room the ripple rings spread outward over the
   lattice, the falling strands brighten and settle a little, and the
   dew twinkles. Drawn into a canvas that becomes a THREE.CanvasTexture
   on the floor.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const COLS = 120, ROWS = 160;
const PITCH = 6, GAP = 2;
const CELL = PITCH - GAP;                    // 4 × 4 cell inside each 6 px block
const W = COLS * PITCH, H = ROWS * PITCH;    // 720 × 960
const FRAMES = 40;
const LOOP = 12.0;                           // seconds per slow pass of the falling quiet

// the plate is 1800 × 2400; the canvas maps it to 720 × 960
const SX = W / 1800, SY = H / 2400;
const HZ = 1680;                             // the low horizon, in plate units

// 남아 있는 빛 — 깊은 녹청에서 비취, 가장 밝은 자리의 진주빛까지
const JADE = [
  [4, 7, 8], [5, 15, 15], [7, 27, 26], [9, 43, 40], [13, 63, 57], [19, 87, 77],
  [28, 114, 98], [44, 143, 122], [72, 172, 145], [120, 200, 169], [186, 230, 202], [240, 252, 242],
];
// 재의 바닥
const ASH = [
  [3, 4, 5], [6, 8, 9], [10, 13, 15], [15, 20, 22], [22, 30, 31], [31, 42, 43],
  [43, 58, 57], [59, 77, 74], [80, 100, 95], [106, 127, 120], [136, 155, 146],
];
const KJ = JADE.length, KA = ASH.length;

function ramp(tab, K, lv) {
  lv = lv < 0 ? 0 : lv > K - 1.001 ? K - 1.001 : lv;
  const i0 = Math.floor(lv), f = lv - i0, i1 = Math.min(i0 + 1, K - 1);
  const a = tab[i0], b = tab[i1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}
const jade = (lv) => ramp(JADE, KJ, lv);
const ash = (lv) => ramp(ASH, KA, lv);

// 지평에 닿는 자리 — 바람이 지나간 뒤 결들이 내려앉는 자리
const TOUCH = [
  { x: 560, A: 1.00, sig: 120, rip: 1.00, ph: 0.4 },
  { x: 1010, A: 0.58, sig: 92, rip: 0.66, ph: 1.9 },
  { x: 1330, A: 0.80, sig: 108, rip: 0.88, ph: 3.1 },
  { x: 1690, A: 0.40, sig: 72, rip: 0.46, ph: 4.4 },
  { x: 190, A: 0.46, sig: 84, rip: 0.54, ph: 5.2 },
  { x: 800, A: 0.30, sig: 60, rip: 0.34, ph: 2.7 },
];
const NT = TOUCH.length;
const SLANT = 0.15;
const FADE = 700.0;
const FADE_FIELD = 440.0;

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

// plate-space field pieces at one point (no ring term, which is animated per frame)
function baseFields(x, y) {
  const dy = HZ - y;
  let G = 0;
  for (let n = 0; n < NT; n++) {
    const t = TOUCH[n];
    const xc = t.x - SLANT * dy;
    const sig = t.sig * (0.80 + 0.40 * clamp(dy / 1100.0, 0.0, 1.0));
    const env = Math.exp(-Math.max(dy, 0.0) / FADE_FIELD) * Math.exp(-Math.max(-dy, 0.0) / 34.0);
    if (env < 0.002) continue;
    const u = (x - xc) / sig;
    if (u > 3.2 || u < -3.2) continue;
    const phase = 2 * Math.PI * dy / 420.0 + t.ph;
    const braid = 0.74 + 0.26 * Math.cos(2 * Math.PI * u * 2.1 + 0.9 * Math.sin(phase));
    G += 0.58 * t.A * env * braid * Math.exp(-0.5 * (u * 0.95) * (u * 0.95));
  }
  const dyy = y - HZ;
  let touch = 0;
  for (let n = 0; n < NT; n++) {
    const t = TOUCH[n];
    const gx = Math.exp(-0.5 * Math.pow((x - t.x) / (t.sig * 0.80), 2));
    const band = Math.exp(-Math.pow(dyy / 22.0, 2))
      + (dyy >= 0 ? 0.30 * Math.exp(-Math.max(dyy, 0) / 62.0) : 0.36 * Math.exp(-Math.max(-dyy, 0) / 55.0));
    touch += t.A * gx * band;
  }
  const depth = Math.max(y - HZ, 0.0);
  const phi = 0.9 * Math.sin(2 * Math.PI * x / 760.0 + 0.5) + 0.45 * Math.sin(2 * Math.PI * x / 310.0 + 1.7);
  const wav = Math.pow(0.5 + 0.5 * Math.cos(2 * Math.PI * depth / 48.0 + phi), 1.6);
  let base = 0.44 * Math.exp(-depth / 640.0) * (0.30 + 0.70 * wav) * clamp(depth / 18.0, 0.0, 1.0);
  const phi2 = 1.1 * Math.sin(2 * Math.PI * x / 540.0 + 2.3) + 0.5 * Math.sin(2 * Math.PI * x / 230.0 + 0.4);
  const wav2 = Math.pow(0.5 + 0.5 * Math.cos(2 * Math.PI * depth / 74.0 + phi2), 2.8);
  base += 0.18 * Math.exp(-depth / 520.0) * wav2 * clamp(depth / 30.0, 0.0, 1.0);
  let prof = 0;
  for (let n = 0; n < NT; n++) {
    const t = TOUCH[n];
    prof += t.A * Math.exp(-0.5 * Math.pow((x - t.x) / (t.sig * 1.15), 2));
  }
  prof = clamp(prof, 0.0, 1.0);
  const hx = 0.66 + 0.22 * Math.sin(2 * Math.PI * x / 980.0 + 0.5) + 0.12 * Math.sin(2 * Math.PI * x / 287.0 + 1.9);
  const horiz = 0.22 * Math.exp(-Math.pow((y - HZ) / 11.0, 2)) * clamp(hx, 0.2, 1.0) * (0.72 + 0.50 * prof);
  return [G, touch, base, horiz];
}

export class Windleft {
  constructor({ anisotropy = 4, seed = 2412 } = {}) {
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
    this.baseRaw = new Float32Array(NC);    // G + 0.85*base + horiz + 0.20*touch (before soft)
    this.band = new Float32Array(NC);
    this.wR = new Float32Array(NC);
    this.wG = new Float32Array(NC);
    this.wB = new Float32Array(NC);
    this.n1 = new Float32Array(NC);
    this.n2 = new Float32Array(NC);
    this.n3 = new Float32Array(NC);
    // ring term per touch, per cell — animated outward in paint()
    this.ringAmp = [];
    this.ringPhase = [];
    for (let n = 0; n < NT; n++) {
      this.ringAmp.push(new Float32Array(NC));
      this.ringPhase.push(new Float32Array(NC));
    }
    const nrnd = mulberry32(seed + 5);
    for (let q = 0; q < NC; q++) { this.n1[q] = nrnd(); this.n2[q] = nrnd(); this.n3[q] = nrnd(); }

    for (let j = 0; j < ROWS; j++) {
      const yc = (j + 0.5) * PITCH / SY;
      for (let i = 0; i < COLS; i++) {
        const xc = (i + 0.5) * PITCH / SX;
        const [G, touch, base, horiz] = baseFields(xc, yc);
        const q = j * COLS + i;
        this.baseRaw[q] = G + 0.85 * base + horiz + 0.20 * touch;
        this.band[q] = 0.86 + 0.14 * Math.sin(2 * Math.PI * (yc + 24 * Math.sin(2 * Math.PI * xc / 620 + 0.4)) / 112 + 0.7);
        const tw = clamp(touch, 0.0, 1.25);
        const a1 = Math.pow(tw, 1.3), a2 = Math.pow(tw, 2.4);
        this.wR[q] = 42 * a1 + 32 * a2;
        this.wG[q] = 36 * a1 + 30 * a2;
        this.wB[q] = 26 * a1 + 24 * a2;
        const dv = Math.max(yc - HZ, 0);
        for (let n = 0; n < NT; n++) {
          const t = TOUCH[n];
          const dx = xc - t.x;
          const r = Math.sqrt(dx * dx + Math.pow(dv / 0.42, 2));
          const lam = 46.0 + 8.0 * t.rip;
          const envr = Math.exp(-r / (380.0 + 180.0 * t.A)) * t.rip;
          const cl = clamp((r - 10.0) / 26.0, 0.0, 1.0) * clamp(r / 70.0, 0.30, 1.0) * (dv > 0 ? 1 : 0);
          this.ringAmp[n][q] = envr * cl;
          this.ringPhase[n][q] = 2 * Math.PI * r / lam + 0.9 * t.ph;
        }
      }
    }
    this.ringRings = TOUCH.map((t) => 46.0 + 8.0 * t.rip);

    // ---------------------------------------------------------- static layers in plate space
    this.fall = this._fallLayer(seed + 11);        // falling strands, drizzle, dew, wavelets, arcs
    this.ash = this._ashLayer(seed + 555);         // hair-thin grain of the dark ash + motes
    this.horizon = this._horizonLayer(seed + 1212); // the horizon line itself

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

  /* a small round dew bead — soft dot drawn with a tiny radial gradient (plate units) */
  _bead(g, x, y, r, color) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, 6.2832);
    g.fill();
  }

  _fallLayer(sseed) {
    const [cv, g] = this._layer();
    const rng = mulberry32(sseed);
    const wsum = TOUCH.reduce((a, t) => a + Math.pow(t.A, 1.2), 0);
    const wts = TOUCH.map((t) => Math.pow(t.A, 1.2) / wsum);

    /* 1) falling strands — hatch and drizzle coming down from the upper darkness */
    const nfall = 1500;
    for (let n = 0; n < nfall; n++) {
      let ti = -1, xi, A = 0.35;
      if (rng() < 0.22) {
        xi = 26 + rng() * (1800 - 52);
      } else {
        let r = rng(), k = 0;
        while (k < NT - 1 && r > wts[k]) { r -= wts[k]; k++; }
        ti = k; A = TOUCH[k].A;
        xi = clamp(TOUCH[k].x + gauss(rng) * TOUCH[k].sig * 0.66, 24.0, 1776.0);
      }
      const slope = clamp(0.135 + 0.05 * gauss(rng), 0.035, 0.27);
      const u = rng();
      let L;
      if (u < 0.50) L = 22 + rng() * 70;
      else if (u < 0.80) L = 92 + rng() * 208;
      else L = 300 + rng() * 600;
      const land = rng() < 0.60;
      const yEnd = land ? HZ + (-3 + rng() * 13) : (HZ - 1250 + rng() * 1220);
      const yStart = Math.max(3.0, yEnd - L);
      if (yEnd - yStart < 14.0) continue;
      const m = Math.max(3, Math.floor((yEnd - yStart) / 3.4));
      const xs = new Float64Array(m), ys = new Float64Array(m), keep = new Uint8Array(m);
      const wobPh = rng() * 6.2832;
      const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832, ph3 = rng() * 6.2832;
      const gapth = 0.08 + rng() * 0.32;
      let peak = (0.30 + rng() * 0.48) * (0.62 + 0.38 * A);
      if (L > 300) peak *= 0.72;
      let wsum = 0, wcount = 0;
      for (let k = 0; k < m; k++) {
        const y = yStart + (yEnd - yStart) * (k / (m - 1));
        const x = xi - slope * (yEnd - y) + 1.8 * Math.sin(2 * Math.PI * y / 210.0 + wobPh);
        xs[k] = x; ys[k] = y;
        const dyS = HZ - y;
        const fall = 0.20 + 0.80 * Math.exp(-Math.max(dyS, 0) / FADE);
        const rampIn = clamp((y - yStart) / 34.0, 0.0, 1.0);
        const dash = Math.sin(k * 0.22 + ph1) + 0.5 * Math.sin(k * 0.085 + ph2);
        const kp = dash <= (1.05 - gapth) && x > 2.0 && x < 1798.0;
        keep[k] = kp ? 1 : 0;
        if (kp) { wsum += peak * fall * rampIn * (0.72 + 0.28 * Math.sin(k * 0.30 + ph3)); wcount++; }
      }
      if (wcount < 4) continue;
      const wmean = wsum / wcount;
      const am = Math.min(0.95, wmean * 0.42);
      const core = ti >= 0 && Math.abs(xi - TOUCH[ti].x) < TOUCH[ti].sig * 0.5;
      const rcol = rng();
      let col;
      if (core && rcol < 0.16) col = `rgba(252,214,142,${Math.min(0.95, am * 0.9).toFixed(3)})`;
      else if (rcol < (core ? 0.50 : 0.36)) col = `rgba(178,224,242,${am.toFixed(3)})`;
      else col = `rgba(96,214,180,${am.toFixed(3)})`;
      this._dashed(g, xs, ys, keep, col, 2.0);
      if (land && yEnd <= HZ + 12.0) {
        const wdot = peak * (0.7 + rng() * 0.7);
        const sdot = 1.1 + rng() * 1.1;
        const wr = rng();
        let col;
        if (ti >= 0 && wr < 0.42) col = `rgba(252,214,142,${Math.min(0.95, wdot * 1.25).toFixed(3)})`;
        else if (rng() < 0.40) col = `rgba(190,232,248,${Math.min(0.95, wdot * 0.85).toFixed(3)})`;
        else col = `rgba(120,226,192,${Math.min(0.95, wdot * 0.85).toFixed(3)})`;
        this._bead(g, xi, HZ + (-2 + rng() * 5), sdot, col);
      }
      if (rng() < 0.10) {
        const jj = Math.floor(rng() * m);
        const wd = peak * (0.5 + rng() * 0.6);
        const col = rng() < 0.5 ? `rgba(178,224,242,${Math.min(0.9, wd).toFixed(3)})` : `rgba(96,214,180,${Math.min(0.9, wd).toFixed(3)})`;
        this._bead(g, xs[jj], ys[jj], 0.9 + rng() * 0.8, col);
      }
    }

    /* 1b) high drizzle — the darkness above, faint hatch coming down */
    const nd = 680;
    for (let n = 0; n < nd; n++) {
      const yEnd = 40 + rng() * (HZ - 180);
      const u = rng();
      let L;
      if (u < 0.62) L = 22 + rng() * 62;
      else if (u < 0.92) L = 84 + rng() * 126;
      else L = 210 + rng() * 210;
      const yStart = Math.max(3.0, yEnd - L);
      if (yEnd - yStart < 12.0) continue;
      const slope = clamp(0.135 + 0.05 * gauss(rng), 0.035, 0.27);
      const xi = 14 + rng() * 1772;
      const m = Math.max(3, Math.floor((yEnd - yStart) / 3.4));
      const xs = new Float64Array(m), ys = new Float64Array(m), keep = new Uint8Array(m);
      const wobPh = rng() * 6.2832;
      const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832, ph3 = rng() * 6.2832;
      const gapth = 0.10 + rng() * 0.36;
      const peak = 0.40 + rng() * 0.45;
      let wmean = 0;
      for (let k = 0; k < m; k++) {
        const y = yStart + (yEnd - yStart) * (k / (m - 1));
        const x = xi - slope * (yEnd - y) + 1.8 * Math.sin(2 * Math.PI * y / 210.0 + wobPh);
        xs[k] = x; ys[k] = y;
        const dyS = HZ - y;
        const fall = 0.20 + 0.80 * Math.exp(-Math.max(dyS, 0) / FADE);
        const rampIn = clamp((y - yStart) / 34.0, 0.0, 1.0);
        const dash = Math.sin(k * 0.22 + ph1) + 0.5 * Math.sin(k * 0.085 + ph2);
        keep[k] = (dash <= (1.05 - gapth) && x > 2.0 && x < 1798.0) ? 1 : 0;
        const w = peak * fall * rampIn * (0.72 + 0.28 * Math.sin(k * 0.30 + ph3)) * (1.0 + 0.50 * clamp(dyS / 1200.0, 0.0, 1.0));
        if (keep[k]) wmean += w;
      }
      wmean /= m;
      const am = Math.min(0.9, wmean * 0.42);
      const col = rng() < 0.40 ? `rgba(178,224,242,${am.toFixed(3)})` : `rgba(96,214,180,${am.toFixed(3)})`;
      this._dashed(g, xs, ys, keep, col, 1.8);
    }

    /* 2) wind left behind — very faint threads, high up */
    let y0 = HZ - 1480.0;
    while (y0 < HZ - 760.0) {
      const dy0 = HZ - y0;
      const m = 760;
      const xs = new Float64Array(m), ys = new Float64Array(m), keep = new Uint8Array(m);
      const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832;
      const amp = 5.0 + 8.0 * (dy0 / 1500.0);
      const tilt = -10 + rng() * 20;
      const gapth = 0.30 + rng() * 0.32;
      const gust = 0.5 + 0.5 * Math.exp(-Math.pow((dy0 - 1050.0) / 360.0, 2));
      const peak = (0.10 + rng() * 0.12) * gust;
      for (let k = 0; k < m; k++) {
        const x = k * 2.4 + 1.2;
        const y = y0 + amp * Math.sin(2 * Math.PI * x / 560.0 + ph2) + 0.45 * amp * Math.sin(2 * Math.PI * x / 190.0 + ph1) + tilt * (x / 1800 - 0.5);
        xs[k] = x; ys[k] = y;
        const s = Math.sin(k * 0.075 + ph1) + 0.5 * Math.sin(k * 0.031 + ph2);
        keep[k] = (s <= (1.05 - gapth) && x > 1 && x < 1799) ? 1 : 0;
      }
      this._dashed(g, xs, ys, keep, `rgba(178,224,242,${Math.min(0.6, peak * 0.42).toFixed(3)})`, 1.5);
      y0 += 5.0 + rng() * 5.0;
    }

    /* 3) horizontal wavelets below the horizon */
    for (let yb = HZ + 6.0; yb < 2392.0; yb += 7.5 + rng() * 4.0) {
      const depth = yb - HZ;
      const m = 640;
      const xs = new Float64Array(m), ys = new Float64Array(m), keep = new Uint8Array(m);
      const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832;
      const wl = 300 + rng() * 220;
      const amp = 3.0 + 5.5 * Math.min(depth / 640.0, 1.0);
      const gapth = 0.16 + rng() * 0.28;
      const peak = (0.18 + rng() * 0.24) * (0.62 + 0.46 * Math.min(depth / 300.0, 1.0));
      let wmean = 0;
      for (let k = 0; k < m; k++) {
        const x = k * 2.8 + 1.4;
        const y = yb + amp * Math.sin(2 * Math.PI * x / wl + ph2) + 0.42 * amp * Math.sin(2 * Math.PI * x / 155.0 + ph1);
        xs[k] = x; ys[k] = y;
        const s = Math.sin(k * 0.063 + ph1) + 0.5 * Math.sin(k * 0.028 + ph2);
        keep[k] = (s <= (1.05 - gapth) && y > HZ + 2.0 && y < 2398.0) ? 1 : 0;
        if (keep[k]) {
          const f = baseFields(x, y);
          const gl = f[0] + 0.85 * f[2] + 0.6 * f[3];
          wmean += peak * (0.16 + 1.05 * clamp(gl, 0.0, 1.05));
        }
      }
      wmean = Math.min(0.85, wmean / Math.max(1, m) * 0.6);
      const col = rng() < 0.55 ? `rgba(178,224,242,${wmean.toFixed(3)})` : `rgba(96,214,180,${wmean.toFixed(3)})`;
      this._dashed(g, xs, ys, keep, col, 1.9);
    }

    /* 3b) ring crests spreading from the touch points */
    for (let n = 0; n < NT; n++) {
      const t = TOUCH[n];
      const lam = 46.0 + 8.0 * t.rip;
      let rr = lam * (0.55 + rng() * 0.30);
      while (rr < 900.0) {
        const npts = Math.max(48, Math.floor(rr * 1.25));
        const xs = new Float64Array(npts), ys = new Float64Array(npts), keep = new Uint8Array(npts);
        const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832;
        const gapth = 0.30 + rng() * 0.32;
        let wmean = 0;
        for (let k = 0; k < npts; k++) {
          const th = Math.PI * k / (npts - 1);
          const x = t.x + rr * Math.cos(th);
          const y = HZ + rr * 0.42 * Math.sin(th) + 1.6 * Math.sin(2 * Math.PI * x / 180.0 + rr);
          xs[k] = x; ys[k] = y;
          const s = Math.sin(k * 0.62 + ph1) + 0.5 * Math.sin(k * 0.23 + ph2);
          keep[k] = (s <= (1.05 - gapth) && x > 2 && x < 1798 && y < 2398 && y > HZ + 1) ? 1 : 0;
          const w = t.rip * Math.exp(-rr / (360.0 + 180.0 * t.A)) * (0.55 + rng() * 0.40) * (0.45 + 0.55 * Math.pow(Math.sin(th), 0.6));
          if (keep[k]) wmean += w;
        }
        wmean = Math.min(0.85, (wmean / Math.max(1, npts)) * 0.7);
        if (wmean > 0.02) {
          const col = rng() < 0.6 ? `rgba(178,224,242,${wmean.toFixed(3)})` : `rgba(96,214,180,${wmean.toFixed(3)})`;
          this._dashed(g, xs, ys, keep, col, 1.9);
        }
        rr += lam * (0.78 + rng() * 0.18);
      }
    }

    /* 4) dew stipple at the touch points */
    for (let n = 0; n < NT; n++) {
      const t = TOUCH[n];
      const cnt = Math.floor(150 * t.A + 25);
      for (let i = 0; i < cnt; i++) {
        const x = clamp(t.x + gauss(rng) * t.sig * 0.56, 5.0, 1794.0);
        const u = rng();
        let y;
        if (u < 0.58) y = HZ + gauss(rng) * 6.0;
        else if (u < 0.82) y = HZ + Math.abs(gauss(rng)) * 26.0 + 3.0;
        else y = HZ - Math.abs(gauss(rng)) * 42.0;
        y = clamp(y, 5.0, 2394.0);
        const w = (0.4 + rng() * 0.75) * (0.45 + 0.55 * t.A);
        const c = rng();
        let col, rad;
        if (c < 0.40) { col = `rgba(252,214,142,${Math.min(0.95, w * 1.35).toFixed(3)})`; rad = 1.2 + rng() * 1.0; }
        else if (c < 0.72) { col = `rgba(190,232,248,${Math.min(0.95, w * 1.0).toFixed(3)})`; rad = 1.0 + rng() * 0.9; }
        else { col = `rgba(120,226,192,${Math.min(0.95, w * 0.85).toFixed(3)})`; rad = 0.9 + rng() * 0.8; }
        this._bead(g, x, y, rad, col);
      }
    }
    for (let i = 0; i < 130; i++) {
      const x = 6 + rng() * 1788;
      const y = HZ + gauss(rng) * 5.5;
      const w = 0.25 + rng() * 0.55;
      const col = rng() < 0.6 ? `rgba(190,232,248,${w.toFixed(3)})` : `rgba(120,226,192,${w.toFixed(3)})`;
      this._bead(g, x, y, 0.9 + rng() * 0.7, col);
    }

    return cv;
  }

  _ashLayer(sseed) {
    const [cv, g] = this._layer();
    const rng = mulberry32(sseed);
    for (let li = 0; li < 60; li++) {
      const yStart = rng() * 2400;
      const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832;
      const peak = 0.08 + rng() * 0.16;
      const gapth = 0.35 + rng() * 0.27;
      const xs = [], ys = [], keep = [];
      let x = 0, y = yStart, k = 0;
      while (x < 1798 && y > 2 && y < 2398) {
        const ang = 0.030 * Math.sin(2 * Math.PI * 1.5 * y / 2400 + 0.5 * Math.sin(2 * Math.PI * 1.2 * x / 1800 + ph1) + ph2)
          + 0.014 * Math.sin(2 * Math.PI * 4.0 * y / 2400 - 1.6 * x / 1800 + ph2 * 1.7);
        y += Math.tan(ang); x += 2.2; k++;
        const f = baseFields(x, y);
        const tot = f[0] + 0.85 * (f[2]) + f[3] + 0.20 * f[1];
        const s = Math.sin(k * 0.026 + ph1 * 3.1) + 0.55 * Math.sin(k * 0.077 + ph2 * 5.3);
        const ok = tot < 0.10 && s <= (1.05 - gapth);
        xs.push(x); ys.push(y);
        keep.push(ok ? 1 : 0);
      }
      if (xs.length > 8) {
        const a = Math.min(0.5, 0.10 + peak * 0.9);
        this._dashed(g, xs, ys, keep, `rgba(120,134,127,${a.toFixed(3)})`, 1.8);
      }
    }
    const mrng = mulberry32(sseed + 333);
    let placed = 0, tries = 0;
    while (placed < 480 && tries < 20000) {
      tries++;
      const x = mrng() * 1800, y = 10 + mrng() * 2380;
      const f = baseFields(x, y);
      const tot = f[0] + 0.85 * f[2] + f[3] + 0.20 * f[1];
      if (mrng() < tot * 0.5) {
        const a = Math.min(0.9, 0.25 + mrng() * 0.6 * (0.35 + 0.65 * Math.min(1, tot)));
        g.fillStyle = `rgba(170,236,210,${a.toFixed(3)})`;
        g.fillRect(x, y, 3.0, 3.0);
        placed++;
      }
    }
    return cv;
  }

  _horizonLayer(sseed) {
    const [cv, g] = this._layer();
    const rng = mulberry32(sseed);
    const prof = new Float32Array(1801);
    for (let i = 0; i <= 1800; i++) {
      let p = 0;
      for (let n = 0; n < NT; n++) {
        const t = TOUCH[n];
        p += t.A * Math.exp(-0.5 * Math.pow((i - t.x) / (t.sig * 1.15), 2));
      }
      prof[i] = clamp(p, 0.0, 1.0);
    }
    const lines = [[0.0, 0.80, 0.30], [-1.4, 0.60, 0.48], [1.6, 0.30, 0.46], [-24.0, 0.20, 0.55], [34.0, 0.30, 0.58]];
    for (let li = 0; li < lines.length; li++) {
      const [yOff, peak, gapth] = lines[li];
      const m = 1000;
      const xs = new Float64Array(m), ys = new Float64Array(m), keep = new Uint8Array(m);
      const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832;
      for (let k = 0; k < m; k++) {
        const x = k * 1.8 + 0.9;
        const y = HZ + yOff + 3.2 * Math.sin(2 * Math.PI * x / 310.0 + ph2) + 1.4 * Math.sin(2 * Math.PI * x / 97.0 + ph1);
        xs[k] = x; ys[k] = y;
        const s = Math.sin(k * 0.030 + ph1) + 0.5 * Math.sin(k * 0.068 + ph2);
        const amp = 0.55 + 0.45 * Math.sin(2 * Math.PI * x / 860.0 + 0.6);
        keep[k] = s <= (1.05 - gapth) ? 1 : 0;
        xs[k] = x;
      }
      const wmean = peak * (0.38 + 0.55 * 0.35);
      this._dashed(g, xs, ys, keep, `rgba(110,222,190,${Math.min(0.95, 0.20 + 0.55 * wmean).toFixed(3)})`, li === 0 ? 3.4 : 2.2);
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
    const baseRaw = this.baseRaw, band = this.band;
    const ringAmp = this.ringAmp, ringPhase = this.ringPhase;

    // per-cell field with the ripple rings spreading outward (phase -tau -> crests move out)
    for (let q = 0; q < NC; q++) {
      let ringt = 0;
      for (let n = 0; n < NT; n++) {
        const amp = ringAmp[n][q];
        if (amp < 0.002) continue;
        const c = 0.5 + 0.5 * Math.cos(ringPhase[n][q] - tau);
        ringt += amp * Math.pow(c, 2.3);
      }
      const r = soft(baseRaw[q] + 0.8925 * ringt);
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

    // static layers, breathing over the lattice (additive); the falling quiet settles in slow passes
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.86 + 0.10 * Math.sin(2 * Math.PI * t);
    ctx.drawImage(this.ash, 0, 0);
    ctx.globalAlpha = 0.68 + 0.24 * Math.sin(2 * Math.PI * (t + 0.25));
    ctx.drawImage(this.fall, 0, 0);
    ctx.globalAlpha = 0.80 + 0.16 * Math.sin(2 * Math.PI * (t + 0.55));
    ctx.drawImage(this.horizon, 0, 0);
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
