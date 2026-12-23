/* ==========================================================================
   Where the Jade Met the Wind (비취가 바람을 만난 자리), 2026 — CHI
   Live floor field for Room XXIX of the 3D gallery. The same field as the
   still plate (code/sample_23.py): the jade currents that rose above the
   low horizon in Room XXVIII climb higher and meet the wind, an unseen
   horizontal current around the middle of the frame.
   The low horizon, the dark ash lattice above it and the horizontal layers
   below it stay as they were; the stems bend at different heights, the
   thickest left of centre sweeping far to the right while the right-side
   stems turn later or back to the left, and their hundreds of hair-thin
   strands come loose into a broad curtain of light. Very thin horizontal
   threads draw the wind across the upper frame. Where several stems
   overlap most thickly — upper right of centre — a faint pearl and pale
   amber warmth remains.
   As you stand in the room a slow wave of waking runs up the rows at a
   slant, the wind threads brighten and settle in gusts, and the strands
   breathe. Drawn into a canvas that becomes a THREE.CanvasTexture on the floor.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const COLS = 120, ROWS = 160;
const PITCH = 6, GAP = 2;
const CELL = PITCH - GAP;                    // 4 × 4 cell inside each 6 px block
const W = COLS * PITCH, H = ROWS * PITCH;    // 720 × 960
const FRAMES = 40;
const LOOP = 11.0;                           // seconds per slow pass of the wind

// the plate is 1800 × 2400; the canvas maps it to 720 × 960
const SX = W / 1800, SY = H / 2400;
const HZ = 1680;                             // the low horizon, in plate units

// 자라는 빛 — 깊은 녹청에서 비취, 가장 밝은 자리의 진주빛까지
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

// 스물두 번째의 줄기가 올라와, 줄기마다 다른 높이(dyw)에서 바람을 만나 꺾인다
const PLUMES = [
  { x0: 530, A: 1.02, pre: 30, dir: 1, B: 620, sig0: 52, sigw: 112, sigt: 230, reach: 1460, wob: 24, lam: 620, ph: 0.30, dyw: 400, blen: 760, pw: 1.45, wav: 44, wlam: 310, dec: 1.35, ep: 1.55 },
  { x0: 1160, A: 0.82, pre: -16, dir: 1, B: 200, sig0: 44, sigw: 98, sigt: 180, reach: 1340, wob: 18, lam: 560, ph: 1.70, dyw: 640, blen: 620, pw: 1.50, wav: 30, wlam: 290, dec: 1.50, ep: 1.60 },
  { x0: 1520, A: 0.62, pre: 20, dir: -1, B: 420, sig0: 40, sigw: 78, sigt: 150, reach: 1180, wob: 16, lam: 430, ph: 2.60, dyw: 500, blen: 700, pw: 1.45, wav: 30, wlam: 270, dec: 1.65, ep: 1.70 },
  { x0: 196, A: 0.64, pre: -18, dir: -1, B: 420, sig0: 42, sigw: 80, sigt: 160, reach: 1220, wob: 18, lam: 480, ph: 4.10, dyw: 470, blen: 700, pw: 1.50, wav: 26, wlam: 280, dec: 1.70, ep: 1.70 },
  { x0: 360, A: 0.30, pre: -8, dir: -1, B: 140, sig0: 34, sigw: 52, sigt: 92, reach: 860, wob: 12, lam: 360, ph: 5.20, dyw: 440, blen: 440, pw: 1.50, wav: 18, wlam: 230, dec: 2.00, ep: 1.80 },
  { x0: 1716, A: 0.42, pre: 10, dir: -1, B: 170, sig0: 34, sigw: 58, sigt: 110, reach: 1000, wob: 13, lam: 360, ph: 0.90, dyw: 470, blen: 560, pw: 1.50, wav: 18, wlam: 220, dec: 1.95, ep: 1.78 },
];

function plumeCenter(pl, dy) {
  const base = pl.x0 + pl.pre * (dy / pl.reach);
  const damp = 1.0 - 0.35 * Math.max(0, Math.min(1, dy / pl.dyw));
  const wob = pl.wob * damp * (
    Math.sin(2 * Math.PI * dy / pl.lam + pl.ph)
    + 0.42 * Math.sin(2 * Math.PI * dy / (pl.lam * 0.47) + pl.ph * 2.3));
  const over = Math.max(0, dy - pl.dyw);
  const s = over / pl.blen;
  const bend = pl.dir * pl.B * Math.pow(s, pl.pw);
  const drape = pl.dir * pl.wav * Math.sin(2 * Math.PI * over / pl.wlam + pl.ph) * Math.min(1, s * 1.3);
  return base + wob + bend + drape;
}
function plumeSigma(pl, dy) {
  if (dy < pl.dyw) {
    const t = Math.max(0, Math.min(1, dy / pl.dyw));
    return pl.sig0 + (pl.sigw - pl.sig0) * Math.pow(t, 0.90);
  }
  const over = dy - pl.dyw;
  return pl.sigw + (pl.sigt - pl.sigw) * (1 - Math.exp(-over / (pl.blen * 0.55)));
}
function plumeEnv(pl, dy) {
  if (dy >= 0) return Math.exp(-pl.dec * Math.pow(Math.min(dy / pl.reach, 3.0), pl.ep));
  return Math.exp(dy * (pl.reach / 160));
}

// plate-space field at one point: returns [G, O, under, horiz]
function fieldAt(x, y) {
  const dy = HZ - y;
  let G = 0, S2 = 0;
  for (let n = 0; n < PLUMES.length; n++) {
    const pl = PLUMES[n];
    const env = plumeEnv(pl, dy);
    if (env < 0.002) continue;
    const xc = plumeCenter(pl, dy);
    const sig = plumeSigma(pl, dy);
    const u = (x - xc) / sig;
    if (u > 3.2 || u < -3.2) continue;
    const phase = 2 * Math.PI * dy / (pl.lam * 1.9) + pl.ph * 1.7;
    const braid = 0.72 + 0.28 * Math.cos(3.0 * Math.PI * u * 0.62 + 1.5 * Math.sin(phase + 1.2 * u));
    const gi = pl.A * env * braid * Math.exp(-0.5 * (u * 0.95) * (u * 0.95));
    G += gi; S2 += gi * gi;
  }
  const O = Math.max(0, 0.5 * (G * G - S2));
  const bx = 0.26 + 0.11 * Math.sin(2 * Math.PI * x / 1150 + 0.8) + 0.06 * Math.sin(2 * Math.PI * x / 430 + 2.1);
  const undStrata = 0.58 + 0.42 * Math.cos(2 * Math.PI * (y - HZ) / 64 + 0.8 * Math.sin(2 * Math.PI * x / 700 + 0.3));
  const onset = Math.max(0, Math.min(1, (y - (HZ - 40)) / 90));
  const under = bx * undStrata * Math.exp(-Math.max(0, y - HZ) / 245) * onset;
  const hx = 0.66 + 0.22 * Math.sin(2 * Math.PI * x / 980 + 0.5) + 0.12 * Math.sin(2 * Math.PI * x / 287 + 1.9);
  const horiz = 0.22 * Math.exp(-Math.pow((y - HZ) / 11, 2)) * Math.max(0.2, Math.min(1, hx));
  return [G, O, under, horiz];
}
function totalAt(x, y) {
  const [G, , under, horiz] = fieldAt(x, y);
  return G + 0.85 * under + horiz;
}
function soft(rc) {
  return Math.max(0, Math.min(1.15, rc / (1 + 0.30 * rc)));
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Windmet {
  constructor({ anisotropy = 4, seed = 2312 } = {}) {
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

    // ---------------------------------------------------------- per-cell field
    const NC = COLS * ROWS;
    this.rc = new Float32Array(NC);           // soft field (with the wind above lowered, as on the plate)
    this.rb = new Float32Array(NC);           // with the horizontal band
    this.n1 = new Float32Array(NC);
    this.n2 = new Float32Array(NC);
    this.n3 = new Float32Array(NC);
    this.wR = new Float32Array(NC);           // overlap warmth, per channel
    this.wG = new Float32Array(NC);
    this.wB = new Float32Array(NC);
    const nrnd = mulberry32(seed + 5);
    for (let q = 0; q < NC; q++) { this.n1[q] = nrnd(); this.n2[q] = nrnd(); this.n3[q] = nrnd(); }

    for (let j = 0; j < ROWS; j++) {
      const yc = (j + 0.5) * PITCH / SY;      // plate y of the cell centre
      for (let i = 0; i < COLS; i++) {
        const xc = (i + 0.5) * PITCH / SX;
        const [G, O, under, horiz] = fieldAt(xc, yc);
        const over = Math.max(0, Math.min(1, ((HZ - yc) - 340) / 700));
        const r = soft(G * (1 - 0.42 * over) + 0.85 * under + horiz);
        const band = 0.86 + 0.14 * Math.sin(2 * Math.PI * (yc + 24 * Math.sin(2 * Math.PI * xc / 620 + 0.4)) / 112 + 0.7);
        const q = j * COLS + i;
        this.rc[q] = r;
        this.rb[q] = r * band;
        let ow = Math.min(1.8, O / 0.17);
        ow = ow / (1.0 + 0.45 * ow);
        const a1 = Math.pow(ow, 1.20), a2 = Math.pow(ow, 3.0);
        this.wR[q] = 108 * a1 + 58 * a2;
        this.wG[q] = 96 * a1 + 56 * a2;
        this.wB[q] = 72 * a1 + 48 * a2;
      }
    }

    // ---------------------------------------------------------- static layers in plate space
    this.strands = this._strandLayer(seed + 11);   // jade + warm threads, bending at the wind
    this.wind = this._windLayer(seed + 909);       // threads of wind crossing the upper frame
    this.strata = this._strataLayer(seed + 77);    // horizontal layers below the horizon
    this.ashes = this._ashLayer(seed + 555);       // hair-thin grain of the dark ash + motes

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

  /* rising strands — hundreds of hair-thin threads per stem, bending at the wind; warm only in thick overlap */
  _strandLayer(sseed) {
    const [cv, g] = this._layer();
    const rng = mulberry32(sseed);
    const counts = [270, 190, 115, 115, 60, 60];
    for (let pi = 0; pi < PLUMES.length; pi++) {
      const pl = PLUMES[pi];
      const ncount = counts[pi];
      for (let n = 0; n < ncount; n++) {
        const gauss = () => {
          const u = Math.max(rng(), 1e-9), v = rng();
          return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
        };
        const o = Math.max(-1.35, Math.min(1.35, gauss() * 0.60));
        const bph = rng() * 6.2832, bfreq = 0.5 + rng() * 1.1, bamp = 0.10 + rng() * 0.22;
        const wph = rng() * 6.2832, wamp = 4 + rng() * 11;
        const peak = (0.34 + rng() * 0.71) * (0.45 + 0.55 * pl.A);
        let bendf = 0.50 + rng() * 1.05;
        if (rng() < 0.18) bendf *= 1.30 + rng() * 0.75;    // strands that fly long in the wind
        const dywS = pl.dyw + (-80 + rng() * 180);
        const gapth = 0.16 + rng() * 0.30;
        const hfrac = 0.50 + rng() * 0.56;
        const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832, ph3 = rng() * 6.2832;
        const yStart = HZ + (-30 + rng() * 180);
        const yEnd = HZ - pl.reach * hfrac;
        const step = 6.0;                       // plate px per sample
        const m = Math.max(2, Math.floor((yStart - yEnd) / step));
        const xs = new Float64Array(m), ys = new Float64Array(m), keep = new Uint8Array(m);
        let wsum = 0, cnt = 0, osum = 0, minY = 1e9, maxY = -1e9;
        for (let k = 0; k < m; k++) {
          const y = yStart - k * step;
          const dy = HZ - y;
          const xc = plumeCenter(pl, dy);
          const sig = plumeSigma(pl, dy);
          const over = Math.max(0, dy - dywS);
          const sN = over / pl.blen;
          const fOver = Math.min(1.8, over / 320);
          const extra = pl.dir * pl.B * (bendf - 1.0) * Math.pow(sN, pl.pw);
          const x = xc + extra + o * sig * (1.0 + bamp * Math.sin(2 * Math.PI * bfreq * (dy / pl.reach) + bph))
            + wamp * Math.sin(2 * Math.PI * dy / 260 + wph) * Math.max(0, Math.min(1, dy / 200)) * (1.0 + 1.5 * fOver);
          xs[k] = x; ys[k] = y;
          const dash = Math.sin(k * 0.42 + ph1) + 0.55 * Math.sin(k * 0.156 + ph2) + 0.30 * fOver * Math.sin(k * 1.02 + ph3);
          const gapS = gapth * (1.0 + 0.55 * fOver);
          keep[k] = (dash <= (1.05 - gapS) && x > -40 && x < 1840) ? 1 : 0;
          if (keep[k]) {
            const f = fieldAt(x, y);
            const tot = f[0] + 0.85 * f[2] + 0.6 * f[3];
            wsum += soft(tot); osum += f[1]; cnt++;
            if (y < minY) minY = y; if (y > maxY) maxY = y;
          }
        }
        if (cnt < 4) continue;
        const avg = wsum / cnt;
        const mol = osum / cnt;
        const env = plumeEnv(pl, Math.max(0, HZ - (minY + maxY) / 2));
        const fo = Math.min(1.4, Math.max(0, (HZ - (minY + maxY) / 2) - dywS) / 320);
        let a = Math.max(0.03, Math.min(0.92, peak * (0.16 + 0.92 * Math.min(1.05, avg)) * (0.55 + 0.45 * Math.min(1, env)) * 0.42 * (1 + 0.45 * fo)));
        const warm = rng() < Math.max(0, Math.min(0.85, (mol - 0.045) * 7.5));
        if (warm) {
          this._dashed(g, xs, ys, keep, `rgba(252,206,134,${Math.min(0.95, a * 1.55).toFixed(3)})`, 3.6);
        } else {
          this._dashed(g, xs, ys, keep, `rgba(96,214,180,${a.toFixed(3)})`, 2.6);
        }
      }
    }

    // the horizon line itself — one long, thin, broken glow
    const hlines = [[0.0, 0.85, 0.30], [-1.4, 0.60, 0.48], [1.6, 0.30, 0.46], [-24.0, 0.22, 0.55], [34.0, 0.30, 0.58]];
    for (let li = 0; li < hlines.length; li++) {
      const [yOff, peak, gapth] = hlines[li];
      const m = 1280;
      const xs = new Float64Array(m), ys = new Float64Array(m), keep = new Uint8Array(m);
      const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832;
      for (let k = 0; k < m; k++) {
        const x = k * 1.4 + 0.7;
        xs[k] = x;
        ys[k] = HZ + yOff + 3.2 * Math.sin(2 * Math.PI * x / 310 + ph2) + 1.4 * Math.sin(2 * Math.PI * x / 97 + ph1);
        const s = Math.sin(k * 0.025 + ph1) + 0.5 * Math.sin(k * 0.056 + ph2);
        keep[k] = s <= (1.05 - gapth) ? 1 : 0;
      }
      const a = Math.min(0.95, 0.28 + 0.6 * peak);
      this._dashed(g, xs, ys, keep, `rgba(110,222,190,${a.toFixed(3)})`, li === 0 ? 4.2 : 2.4);
    }
    return cv;
  }

  /* the wind — long hair-thin threads crossing the upper frame, lifting softly over the stems */
  _windLayer(sseed) {
    const [cv, g] = this._layer();
    const rng = mulberry32(sseed);
    let y0 = HZ - 1500;
    while (y0 < HZ - 330) {
      const dy0 = HZ - y0;
      const m = 1200;
      const xs = new Float64Array(m), ys = new Float64Array(m), keep = new Uint8Array(m);
      const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832, ph3 = rng() * 6.2832;
      const amp = 4 + 9 * (dy0 / 1500);
      const tilt = -12 + rng() * 24;
      const gapth = 0.22 + rng() * 0.34;
      const gust = 0.55 + 0.65 * Math.exp(-Math.pow((dy0 - 560) / 260, 2));
      const peak = (0.22 + rng() * 0.28) * gust;
      const lifts = [];
      for (let n = 0; n < PLUMES.length; n++) {
        const pl = PLUMES[n];
        const env = plumeEnv(pl, dy0);
        if (env < 0.03) continue;
        lifts.push([plumeCenter(pl, dy0), plumeSigma(pl, dy0), 52.0 * env * pl.A]);
      }
      for (let k = 0; k < m; k++) {
        const x = k * 1.5 + 0.75;
        let y = y0 + amp * Math.sin(2 * Math.PI * x / 520 + ph2) + 0.45 * amp * Math.sin(2 * Math.PI * x / 170 + ph1)
          + tilt * (x / 1800 - 0.5) + 5.0 * Math.sin(2 * Math.PI * x / 900 + ph3);
        for (let n = 0; n < lifts.length; n++) {
          const u = (x - lifts[n][0]) / (lifts[n][1] * 1.25);
          y -= lifts[n][2] * Math.exp(-0.5 * u * u);
        }
        xs[k] = x; ys[k] = y;
        const s = Math.sin(k * 0.050 + ph1) + 0.5 * Math.sin(k * 0.021 + ph2);
        keep[k] = s <= (1.05 - gapth) ? 1 : 0;
      }
      // brightness follows the field along the line: brighter where it meets light, faint in the dark
      let pk = 0;
      for (let k = 0; k < m; k += 6) {
        if (!keep[k]) continue;
        const f = fieldAt(xs[k], ys[k]);
        const gl = f[0] + 0.85 * f[2];
        const w = peak * (gl < 0.04 ? (0.95 + 1.15 * Math.min(0.95, gl)) * 0.92 : (0.95 + 1.15 * Math.min(0.95, gl)));
        if (w > pk) pk = w;
      }
      const a = Math.min(0.85, 0.10 + pk * 0.62);
      this._dashed(g, xs, ys, keep, `rgba(104,212,180,${a.toFixed(3)})`, 1.9);
      y0 += 3.4 + rng() * 3.8;
    }
    return cv;
  }

  /* horizontal layers below the horizon */
  _strataLayer(sseed) {
    const [cv, g] = this._layer();
    const rng = mulberry32(sseed);
    for (let y0 = HZ - 150; y0 < HZ + 640; y0 += 6.2) {
      const m = 900;
      const xs = new Float64Array(m), ys = new Float64Array(m), keep = new Uint8Array(m);
      const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832;
      const gapth = 0.24 + rng() * 0.26;
      const peak = 0.16 + rng() * 0.26;
      for (let k = 0; k < m; k++) {
        const x = k * 2.0 + 1.0;
        const y = y0 + 2.2 * Math.sin(2 * Math.PI * x / 420 + ph2) + 1.0 * Math.sin(2 * Math.PI * x / 130 + ph1);
        xs[k] = x; ys[k] = y;
        const s = Math.sin(k * 0.055 + ph1) + 0.5 * Math.sin(k * 0.023 + ph2);
        keep[k] = s <= (1.05 - gapth) ? 1 : 0;
      }
      const a = Math.min(0.85, 0.16 + 0.75 * peak);
      this._dashed(g, xs, ys, keep, `rgba(96,214,180,${a.toFixed(3)})`, 2.0);
    }
    return cv;
  }

  /* the dark ash lattice's own hair-thin grain in the dark + motes carried by the wind */
  _ashLayer(sseed) {
    const [cv, g] = this._layer();
    const rng = mulberry32(sseed);
    for (let li = 0; li < 120; li++) {
      const yStart = rng() * 2400;
      const ph1 = rng() * 6.2832, ph2 = rng() * 6.2832;
      const peak = 0.08 + rng() * 0.16;
      const gapth = 0.35 + rng() * 0.27;
      const xs = [], ys = [], keep = [];
      let x = 0, y = yStart, k = 0;
      while (x < 1798 && y > 2 && y < 2398) {
        const ang = 0.030 * Math.sin(2 * Math.PI * 1.5 * y / 2400 + 0.5 * Math.sin(2 * Math.PI * 1.2 * x / 1800 + ph1) + ph2)
          + 0.014 * Math.sin(2 * Math.PI * 4.0 * y / 2400 - 1.6 * x / 1800 + ph2 * 1.7);
        y += Math.tan(ang); x += 2.0; k++;
        const tot = totalAt(x, y);
        const s = Math.sin(k * 0.028 + ph1 * 3.1) + 0.55 * Math.sin(k * 0.082 + ph2 * 5.3);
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
    while (placed < 900 && tries < 40000) {
      tries++;
      const x = mrng() * 1800, y = 10 + mrng() * 2380;
      const tot = totalAt(x, y);
      if (mrng() < tot * 0.55) {
        const a = Math.min(0.9, 0.25 + mrng() * 0.6 * (0.35 + 0.65 * Math.min(1, tot)));
        g.fillStyle = `rgba(170,236,210,${a.toFixed(3)})`;
        g.fillRect(x, y, 3.0, 3.0);
        placed++;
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
    const d = this.img.data;
    const rb = this.rb, n1 = this.n1, n2 = this.n2, n3 = this.n3;
    const wR = this.wR, wG = this.wG, wB = this.wB;
    const gapT = this._gapT || (this._gapT = new Float32Array(COLS * ROWS));
    const gapL = this._gapL || (this._gapL = new Float32Array(COLS * ROWS));

    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const q = j * COLS + i;
        const v = rb[q];
        gapT[q] = v * 0.5 + (j > 0 ? rb[q - COLS] * 0.5 : 0);
        gapL[q] = v * 0.5 + (i > 0 ? rb[q - 1] * 0.5 : 0);
      }
    }

    // per-row waking wave — a slow rise from the horizon, slanted a little as if passed by wind
    for (let j = 0; j < ROWS; j++) {
      const rowPhase = (-(j * PITCH) / H) * 0.9;
      const by = j * PITCH;
      for (let i = 0; i < COLS; i++) {
        const q = j * COLS + i;
        const bx = i * PITCH;
        const wave = 0.90 + 0.10 * Math.sin(2 * Math.PI * (t + rowPhase - (i / COLS) * 0.12));
        const a1 = n1[q], a2 = n2[q], a3 = n3[q];
        const g = rb[q] * wave;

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
        if (g < 0.045) {
          const topLv = 1.75 + 1.05 * a1 + 0.45 * Math.sin(2 * Math.PI * j / 9.0 + 1.3 * Math.sin(2 * Math.PI * i / 11.0));
          rr[0] = ash(topLv);
          const baseLv = 0.58 + 0.50 * a2;
          rr[1] = ash(baseLv); rr[2] = ash(baseLv); rr[3] = ash(0.40);
          const gr = 1 + Math.floor(a3 * 2);
          if (gr < 3) rr[gr] = ash(1.15 + 0.80 * a1);
        } else {
          let nrise = Math.round(Math.pow(Math.max(0, Math.min(1.05, g)), 1.10) * CELL + (a1 - 0.5) * 1.2);
          nrise = Math.max(1, Math.min(CELL, nrise));
          const peak = Math.min((0.22 + 0.74 * g) * (KJ - 1), KJ - 1.0);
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

    // static layers, breathing over the lattice (additive, like light over ash); the wind in gusts
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.88 + 0.10 * Math.sin(2 * Math.PI * t);
    ctx.drawImage(this.ashes, 0, 0);
    ctx.globalAlpha = 0.66 + 0.24 * Math.sin(2 * Math.PI * (t + 0.25));
    ctx.drawImage(this.strata, 0, 0);
    ctx.globalAlpha = 0.56 + 0.34 * (0.5 + 0.5 * Math.sin(2 * Math.PI * (t + 0.55)));
    ctx.drawImage(this.wind, 0, 0);
    ctx.globalAlpha = 0.74 + 0.20 * Math.sin(2 * Math.PI * (t + 0.10));
    ctx.drawImage(this.strands, 0, 0);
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
