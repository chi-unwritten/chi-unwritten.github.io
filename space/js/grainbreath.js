/* ==========================================================================
   Grain Touched by Breath (숨이 닿은 결), 2026 — CHI
   Live floor field for Room XXXVIII of the 3D gallery. The same field as the
   still plate (code/sample_32.py). After the first breath of the thirty-first
   the dark was not empty: a very fine horizontal grain lay in it, unseen.
   Where the breath has reached, the grain wakes one thread at a time in a
   shallow light — warm rose-pearl at the centre, cooling through silver-sky to
   pale jade — and level rhythms lie over one another: the ripples from the
   fold, a long slow swell, and two fine rhythms that slip out of step. At the
   edge the breath has only just reached the grain shines clearest; beyond it
   the dark still holds the grain, barely visible, not yet awake.
   As you stand in the room the grain breathes, a slow swell of light travels
   up and down across it, a soft wave of breath goes out over the ripples,
   and the dust twinkles.
   Drawn into a canvas that becomes a THREE.CanvasTexture on the floor.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const W = 720, H = 960;
const SX = W / 1800, SY = H / 2400;
const FRAMES = 40;
const LOOP = 22.0;                            // seconds per slow breath

const CX = 900.0, CY = 1215.0, HALF = 318.0;
const LAM0 = 32.0, SLOPE = 0.108;

const LOWW = 180, LOWH = 240;                 // low-res base water field (10 px plate sampling)
const LOWSTEP = 10;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------ the seam, the front, the swell */

function seamYAt(x) {
  const u = (x - CX) / HALF;
  return CY - 9.0 * Math.exp(-Math.pow(u * 1.35, 2))
    + 2.4 * Math.sin(x / 152.0 + 0.6) * Math.exp(-Math.pow(u * 0.92, 2));
}
function wobAt(x, y) {
  return 2.35 * Math.sin(x / 121.0 + y / 312.0 + 0.4) + 1.25 * Math.sin(x / 49.0 - y / 127.0 + 1.7);
}
function rwAt(x, y) {
  return Math.max(Math.abs(y - seamYAt(x)) + wobAt(x, y), 0);
}
function frontAt(x, sy) {
  // sy = y - seam: upward (negative) the breath went a little further than down
  if (sy < 0) return 700.0 + 54.0 * Math.sin(x / 470.0 + 0.3) + 32.0 * Math.sin(x / 183.0 + 2.2) + 16.0 * Math.sin(x / 74.0 + 0.9);
  return 640.0 + 48.0 * Math.sin(x / 430.0 + 1.7) + 30.0 * Math.sin(x / 155.0 + 0.2) + 15.0 * Math.sin(x / 66.0 + 2.6);
}
function xwAt(y) {
  return 800.0 + 42.0 * Math.sin(y / 540.0 + 0.7) + 18.0 * Math.sin(y / 205.0 + 2.1);
}
function swellAt(x, y) {
  const ph = (2 * Math.PI * (y + 26.0 * Math.sin(x / 410.0 + 0.6) + 10.0 * Math.sin(x / 150.0 + 2.0))) / 118.0
    + 0.9 * Math.sin(x / 560.0 + 0.8) + 0.5 * Math.sin(x / 223.0 - 1.1);
  const c = 0.5 + 0.5 * Math.cos(ph);
  return c * c;
}
function wakeAt(x, y, rw, Fw, lf) {
  const d = (rw - (Fw - 118.0)) / 78.0;
  return Math.exp(-d * d) * lf;
}
function touchAt(x, y) {
  const rw = rwAt(x, y);
  const sy = y - seamYAt(x);
  const Fw = frontAt(x, sy);
  const XW = xwAt(y);
  const lf = 1.0 - smoothstep(0.66 * XW, 1.06 * XW, Math.abs(x - CX));
  const T = (1.0 - smoothstep(Fw - 135.0, Fw + 24.0, rw)) * lf;
  const wake = wakeAt(x, y, rw, Fw, lf);
  const wisp = 0.5 + 0.5 * Math.sin(x / 151.0 + 0.9 * Math.sin(y / 240.0 + 0.6) + y / 173.0 + 1.4);
  const T2 = (1.0 - smoothstep(Fw + 6.0, Fw + 215.0, rw)) * lf * Math.pow(wisp, 3) * 0.30;
  const sw = swellAt(x, y);
  const shade = (0.17 + 0.83 * sw) * (1.0 + 0.72 * wake);
  return { rw, T, wake, T2, sw, lf, w: T * shade + T2 * (0.45 + 0.55 * sw) + 0.03 * (1.0 - T) };
}
function colourAt(x, y, rw) {
  // warm rose-pearl at the seam, cooling through pale silver-sky to a faint pale jade outward
  const wc = Math.exp(-Math.pow(rw / 255.0, 1.45));
  const mj = 0.5 + 0.5 * Math.sin(x / 305.0 - rw / 410.0 + 0.8);
  const r = wc * 255.0 + (1 - wc) * (120.0 + 62.0 * mj);
  const g = wc * 214.0 + (1 - wc) * (218.0 + 4.0 * mj);
  const b = wc * 190.0 + (1 - wc) * (186.0 + 58.0 * mj);
  return [r, g, b];
}
function rippleR(k) {
  return (LAM0 / SLOPE) * (Math.exp(SLOPE * k) - 1);
}

/* ------------------------------------------------------------ the class */

export class Grainbreath {
  constructor({ anisotropy = 4, seed = 32 } = {}) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = this.canvas.getContext("2d");

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.generateMipmaps = true;
    this.texture.anisotropy = anisotropy;

    // low-res base water field, scaled up smoothly every frame
    this.lowCanvas = document.createElement("canvas");
    this.lowCanvas.width = LOWW;
    this.lowCanvas.height = LOWH;
    this.lowCtx = this.lowCanvas.getContext("2d");
    this.lowImg = this.lowCtx.createImageData(LOWW, LOWH);
    for (let i = 3; i < this.lowImg.data.length; i += 4) this.lowImg.data[i] = 255;

    // static layers in plate space
    this.grainLayer = this._grainLayer(seed);
    this.seamLayer = this._seamLayer();
    this.rippleLayer = this._rippleLayer(false);
    this.echoLayer = this._rippleLayer(true);
    this.fineLayer = this._fineLayer();
    this.dustLayerA = this._dustLayer(seed + 303, 0);
    this.dustLayerB = this._dustLayer(seed + 304, 1);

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

  _glow(g, x, y, rx, ry, rgb, a) {
    g.save();
    g.translate(x, y);
    g.scale(rx, ry);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    gr.addColorStop(0, `rgba(${rgb},${a})`);
    gr.addColorStop(0.42, `rgba(${rgb},${(a * 0.42).toFixed(4)})`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.beginPath(); g.arc(0, 0, 1, 0, 6.2832); g.fill();
    g.restore();
  }

  /* ------------------------------------------------------------ the grain: minute fibres woken by the breath */

  _grainLayer(gseed) {
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";
    const rng = mulberry32(gseed * 7919 + 11);

    const drawThreads = (count, len0, len1, sig0, sig1, wamp0, wamp1, wl0, wl1, slopeSd, xpad) => {
      for (let ti = 0; ti < count; ti++) {
        const y0 = 120 + rng() * 2160;
        const x0 = -xpad + rng() * (1800 + xpad * 0.5);
        const len = len0 + rng() * (len1 - len0);
        const slope = (rng() - 0.5) * 2.0 * slopeSd;
        const wamp = wamp0 + rng() * (wamp1 - wamp0);
        const wl = wl0 + rng() * (wl1 - wl0);
        const ph = rng() * 6.283;
        const sigma = sig0 + rng() * (sig1 - sig0);
        const amp = 0.10 + 0.46 * Math.pow(rng(), 1.7) * (count > 2000 ? 0.72 : 1.0);

        const j0 = Math.max(0, Math.floor(x0)), j1 = Math.min(1800, Math.ceil(x0 + len));
        if (j1 - j0 < 10) continue;
        const step = 8;
        const np = Math.floor((j1 - j0) / step) + 1;
        const xs = new Float32Array(np), ys = new Float32Array(np), ts = new Float32Array(np);

        const CH = 6;
        let first = true;
        for (let i = 0; i < np; i++) {
          const x = j0 + i * step;
          const t = (x - x0) / len;
          const tap = Math.pow(Math.max(Math.sin(Math.PI * clamp(t, 0, 1)), 0), 0.85);
          const yc = y0 + slope * (x - x0) + wamp * Math.sin(x / wl + ph) + 0.42 * wamp * Math.sin(x / (wl * 0.41) + ph * 2.3);
          xs[i] = x; ys[i] = yc; ts[i] = tap;
          if (first || i === np - 1 || (i % CH) === CH - 1) {
            // close a small chunk of the thread
            const a0 = first ? 0 : i - CH;
            const mid = (a0 + i) >> 1;
            const w = touchAt(xs[mid], ys[mid]);
            const tp = ts[mid];
            if (tp > 0.01 && w.w > 0.004) {
              const col = colourAt(xs[mid], ys[mid], w.rw);
              const al = clamp(amp * tp * w.w * 0.62, 0, 0.9);
              g.lineWidth = sigma * 2.4;
              g.strokeStyle = `rgba(${col[0].toFixed(0)},${col[1].toFixed(0)},${col[2].toFixed(0)},${al.toFixed(4)})`;
              g.beginPath();
              g.moveTo(xs[a0], ys[a0]);
              for (let k = a0 + 1; k <= i; k++) g.lineTo(xs[k], ys[k]);
              g.stroke();
            }
            first = false;
          }
        }
      }
    };

    // long fibres, medium fibres, short broken dashes — the same weave as the plate
    drawThreads(1500, 280, 1150, 0.6, 1.45, 1.2, 6.5, 90, 420, 0.006, 360);
    drawThreads(2000, 70, 330, 0.65, 1.35, 0.6, 3.6, 50, 220, 0.010, 80);
    drawThreads(2600, 16, 92, 0.7, 1.5, 0.2, 1.6, 30, 110, 0.012, 20);

    // flecks of pulp
    for (let i = 0; i < 3200; i++) {
      const x = 2 + rng() * 1796, y = 2 + rng() * 2396;
      const w = touchAt(x, y);
      if (w.w < 0.01) continue;
      const col = colourAt(x, y, w.rw);
      const amp = 0.08 + 0.40 * rng() * rng();
      const al = clamp(amp * w.w * 0.55, 0, 0.8);
      const r = 0.8 + 1.2 * rng();
      g.fillStyle = `rgba(${col[0].toFixed(0)},${col[1].toFixed(0)},${col[2].toFixed(0)},${al.toFixed(4)})`;
      g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
    }
    return cv;
  }

  /* ------------------------------------------------------------ the seam layer (quieter now) */

  _seamLayer() {
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";

    // the wide warm breath lying along the seam
    this._glow(g, CX, CY - 3, 560, 265, "255,206,180", 0.030);
    this._glow(g, CX, CY - 3, 330, 130, "255,214,190", 0.042);

    // the hair-thin thread itself, fainter than in the thirty-first
    const steps = 40;
    const x0 = CX - HALF, x1 = CX + HALF, dx = (x1 - x0) / steps;
    for (let k = 0; k < steps; k++) {
      const xa = x0 + k * dx, xb = xa + dx;
      const xm = 0.5 * (xa + xb);
      const u = (xm - CX) / HALF;
      const env = Math.pow(clamp(1 - u * u, 0, 1), 2) * Math.exp(-Math.pow(u * 1.05, 2));
      if (env < 0.004) continue;
      const ya = seamYAt(xa), yb = seamYAt(xb);
      for (const [lw, al] of [[22.0, 0.018], [8.0, 0.052], [2.8, 0.30], [1.1, 0.56]]) {
        g.lineWidth = lw;
        g.strokeStyle = `rgba(255,236,216,${Math.min(0.9, al * env).toFixed(4)})`;
        g.beginPath(); g.moveTo(xa, ya); g.lineTo(xb, yb); g.stroke();
      }
    }
    return cv;
  }

  /* ------------------------------------------------------------ the ripples of the first breath, carried wide */

  _rippleLayer(echo) {
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";
    const kShift = echo ? 0.1305 : 0.0;       // the fainter trailing echo sits 0.82 rad behind
    const wMul = echo ? 0.30 : 1.0;
    const KMAX = 16;
    const xa = CX - 860, xb = CX + 860, dx = 4;
    const n = Math.round((xb - xa) / dx) + 1;
    const xs = new Float32Array(n), ys = new Float32Array(n), as = new Float32Array(n);
    const wcs = new Float32Array(n), mjs = new Float32Array(n);

    for (let k = 1; k <= KMAX; k++) {
      const kk = k - kShift;
      if (kk <= 0.02) continue;
      for (const sign of [-1, 1]) {
        let any = false;
        for (let i = 0; i < n; i++) {
          const x = xa + i * dx;
          let rk = rippleR(kk);
          let y = seamYAt(x) + sign * rk;
          for (let it = 0; it < 3; it++) {
            const phj = 0.60 * Math.sin(x / 268.0 + rk / 255.0 + 0.3);
            rk = rippleR(kk - phj / (2 * Math.PI));
            y = seamYAt(x) + sign * Math.max(rk - wobAt(x, y), 2.0);
          }
          const Ar = Math.exp(-Math.pow(rk / 560.0, 1.5));
          const hw = 390.0 + 1.08 * rk;
          const xfade = 1.0 - smoothstep(0.70 * hw, 1.22 * hw, Math.abs(x - CX));
          const modx = 0.78 + 0.22 * Math.sin(x / 262.0 + 0.6 * Math.sin(y / 208.0));
          const vib = 0.72 + 0.28 * Math.cos(x / 338.0 + rk / 505.0);
          const b1 = 0.5 + 0.5 * Math.sin(x / 61.0 + 1.15 * Math.sin(y / 39.0) + rk / 24.0);
          const b2 = 0.5 + 0.5 * Math.sin(x / 25.0 - y / 51.0 + 2.1);
          const bnk = clamp(0.60 * b1 + 0.40 * b2, 0, 1);
          const keep = 1.0 - smoothstep(90.0, 610.0, rk) * 0.88 * (1.0 - bnk);
          const leak = smoothstep(16.0, 80.0, rk);
          const sw = swellAt(x, y);
          const A = Ar * xfade * modx * vib * keep * leak * (0.50 + 0.50 * sw);
          xs[i] = x; ys[i] = y; as[i] = A;
          const wc = Math.exp(-Math.pow(rk / 255.0, 1.45));
          wcs[i] = wc;
          mjs[i] = 0.5 + 0.5 * Math.sin(x / 305.0 - rk / 410.0 + 0.8);
          if (A > 0.01) any = true;
        }
        if (!any) continue;

        const CH = 10;
        for (let a = 0; a < n - 1; a += CH) {
          const b = Math.min(n - 1, a + CH);
          let mA = 0, mwc = 0, mmj = 0;
          for (let i = a; i <= b; i++) { mA += as[i]; mwc += wcs[i]; mmj += mjs[i]; }
          const cnt = b - a + 1;
          mA /= cnt; mwc /= cnt; mmj /= cnt;
          if (mA < 0.004) continue;
          const wr = 255 * mwc + (120 + 62 * mmj) * (1 - mwc);
          const wg = 214 * mwc + (218 + 4 * mmj) * (1 - mwc);
          const wb = 190 * mwc + (186 + 58 * mmj) * (1 - mwc);
          const rgb = `${wr.toFixed(0)},${wg.toFixed(0)},${wb.toFixed(0)}`;
          for (const [lw, k2] of [[8.5, 0.115], [2.0, 0.56], [0.9, 0.34]]) {
            g.lineWidth = lw;
            g.strokeStyle = `rgba(${rgb},${Math.min(0.92, mA * k2 * wMul).toFixed(4)})`;
            g.beginPath();
            g.moveTo(xs[a], ys[a]);
            for (let i = a + 1; i <= b; i++) g.lineTo(xs[i], ys[i]);
            g.stroke();
          }
        }
      }
    }
    return cv;
  }

  /* ------------------------------------------------------------ the two fine rhythms, slipping out of step */

  _fineLayer() {
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";
    g.lineCap = "butt";

    const drawTrain = (lam, kw, kx, ky, kx2, kx3, ph0, patchPhase, ew, ehh) => {
      for (let k = 0; k * lam < 2400 + lam * 2; k++) {
        // trace y(x) for the crest PH = 2πk
        const xs = [], ys = [], es = [];
        for (let xi = 0; xi <= 1800; xi += 6) {
          let y = lam * k;
          for (let it = 0; it < 4; it++) {
            const rest = kw * Math.sin(xi / kx + y / ky) + kx2 * Math.sin(xi / 71.0 + 0.4) + kx3 * Math.sin(xi / 29.0);
            y = lam * (k - rest / (2 * Math.PI));
          }
          const rw = rwAt(xi, y);
          const sw = swellAt(xi, y);
          const XW = xwAt(y);
          const E = Math.exp(-Math.pow(rw / ew, ehh)) * (1.0 - smoothstep(0.60 * XW, 1.00 * XW, Math.abs(xi - CX)))
            * (0.30 + 0.70 * sw) * (0.12 + 0.88 * Math.pow(0.5 + 0.5 * Math.sin(xi / 233.0 + 1.2 * Math.sin(y / 360.0) + patchPhase), 2.2));
          xs.push(xi); ys.push(y); es.push(E);
        }
        for (let a = 0; a + 8 < xs.length; a += 8) {
          const b = Math.min(xs.length - 1, a + 8);
          let mean = 0;
          for (let i = a; i <= b; i++) mean += es[i];
          mean /= (b - a + 1);
          if (mean < 0.02) continue;
          const xm = 0.5 * (xs[a] + xs[b]), ym = 0.5 * (ys[a] + ys[b]);
          const rw = rwAt(xm, ym);
          const col = colourAt(xm, ym, rw);
          const al = clamp(mean * 0.34, 0, 0.6);
          g.lineWidth = 1.3;
          g.strokeStyle = `rgba(${col[0].toFixed(0)},${col[1].toFixed(0)},${col[2].toFixed(0)},${al.toFixed(4)})`;
          g.beginPath();
          g.moveTo(xs[a], ys[a]);
          for (let i = a + 1; i <= b; i++) g.lineTo(xs[i], ys[i]);
          g.stroke();
        }
      }
    };

    drawTrain(19.5, 1.6, 233.0, 141.0, 0.9, 0.5, 0.0, 0.6, 540.0, 1.6);
    drawTrain(17.3, 1.2, 181.0, 97.0, 0.6, 0.4, 1.3, 2.9, 470.0, 1.6);
    return cv;
  }

  /* ------------------------------------------------------------ dust carried on the breath */

  _dustLayer(sseed, parity) {
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";
    const rng = mulberry32(sseed);
    let idx = 0;
    for (let i = 0; i < 5200; i++) {
      const x = CX + (rng() * 2 - 1) * 820.0;
      const y = CY + (rng() * 2 - 1) * 800.0;
      const accept = rng();
      const w0 = 0.045 + 0.17 * Math.pow(rng(), 2.0);
      const s0 = 0.65 + 0.55 * rng();
      const kcol = rng();
      if (x < 4 || x > 1796 || y < 4 || y > 2396) continue;
      const rr = Math.abs(y - seamYAt(x));
      const hx = Math.max(0, 1.0 - Math.pow(Math.abs(x - CX) / 900.0, 2));
      const pb = Math.exp(-Math.pow(rr / 430.0, 1.45)) * hx;
      const dustBand = 0.70 + 0.30 * Math.sin(y / 96.0 + 0.8 * Math.sin(x / 262.0) + 0.6);
      if (accept > (0.05 + 0.72 * pb) * dustBand) continue;
      if ((idx++ % 2) !== parity) continue;
      const cw = Math.exp(-Math.pow(rr / 265.0, 1.45));
      let rgb;
      if (kcol < cw * 0.72) rgb = "255,232,212";
      else if (kcol < cw * 0.72 + (1 - cw * 0.72) * 0.66) rgb = "190,228,242";
      else rgb = "150,222,206";
      const al = clamp(w0 * 1.35, 0.05, 0.42);
      g.fillStyle = `rgba(${rgb},${al.toFixed(3)})`;
      g.beginPath(); g.arc(x, y, 0.8 + 0.9 * s0, 0, 6.2832); g.fill();
    }
    for (let i = 0; i < 26; i++) {
      const x = CX + (rng() * 2 - 1) * 680.0;
      const y = CY + (rng() * 2 - 1) * 640.0;
      const w = 0.030 + 0.035 * rng();
      const rr = Math.abs(y - seamYAt(x));
      const sRad = 2.4 + 2.6 * rng();
      if ((i % 2) !== parity) continue;
      const warm = rr < 260;
      this._glow(g, x, y, sRad * 1.8, sRad * 1.8, warm ? "255,226,206" : "190,224,240", w * 0.9);
    }
    return cv;
  }

  /* ------------------------------------------------------------ the base water field, per frame */

  _paintBase(tau) {
    const d = this.lowImg.data;
    const breathe = 0.90 + 0.10 * Math.sin(tau - 0.6);
    const fogA = 0.90 + 0.10 * Math.sin(tau - 0.4);
    const swellPhi = 0.55 * Math.sin(tau - 0.8);          // the slow swell rides up and down a little
    let o = 0;
    for (let j = 0; j < LOWH; j++) {
      const y = (j + 0.5) * LOWSTEP;
      const tmid = Math.exp(-Math.pow((y - CY) / 880.0, 2));
      for (let i = 0; i < LOWW; i++) {
        const x = (i + 0.5) * LOWSTEP;
        const slow = 0.5 + 0.5 * Math.sin((2 * Math.PI * y) / 318.0 + 0.55 * Math.sin(x / 430.0 + 0.7) + 0.22 * Math.sin(x / 97.0));
        const env = (0.86 + 0.14 * slow) * (0.985 + 0.015 * breathe);
        let R = (1.7 + 2.6 * tmid) * env;
        let G = (3.3 + 7.2 * tmid) * env;
        let B = (6.4 + 13.4 * tmid) * env;
        const dy = y - seamYAt(x);
        const rw = Math.max(Math.abs(dy) + wobAt(x, y), 0);
        const fog = Math.exp(-Math.pow(rw / 560.0, 2)) * Math.exp(-Math.pow((x - CX) / 640.0, 2)) * fogA;
        R += fog * 1.5; G += fog * 4.8; B += fog * 7.4;
        // the slow swell's soft wash, only where the breath has been
        const Fw = frontAt(x, dy);
        const XW = xwAt(y);
        const lf = 1.0 - smoothstep(0.66 * XW, 1.06 * XW, Math.abs(x - CX));
        const T = (1.0 - smoothstep(Fw - 135.0, Fw + 24.0, rw)) * lf;
        if (T > 0.002) {
          const ph = (2 * Math.PI * (y + 26.0 * Math.sin(x / 410.0 + 0.6) + 10.0 * Math.sin(x / 150.0 + 2.0))) / 118.0
            + 0.9 * Math.sin(x / 560.0 + 0.8) + 0.5 * Math.sin(x / 223.0 - 1.1) + swellPhi;
          const c = 0.5 + 0.5 * Math.cos(ph);
          const L2 = Math.pow(c * c, 2.2) * 0.055 * T;
          const col = colourAt(x, y, rw);
          R += L2 * col[0]; G += L2 * col[1]; B += L2 * col[2];
        }
        d[o] = R; d[o + 1] = G; d[o + 2] = B; d[o + 3] = 255;
        o += 4;
      }
    }
    this.lowCtx.putImageData(this.lowImg, 0, 0);
  }

  /* ------------------------------------------------------------ the frame */

  advance(k) {
    if (k === this.lastK) return;
    this.lastK = k;
    this._k = k;
  }

  paint(k) {
    const t = (k % FRAMES) / FRAMES;
    const tau = 2 * Math.PI * t;
    const ctx = this.ctx;

    // 1) deep water base with the swell wash and breath fog
    this._paintBase(tau);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.lowCanvas, 0, 0, W, H);

    // 2) static layers (720 × 960), additive, one to one with the canvas
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "lighter";

    // the grain, breathing slowly
    ctx.globalAlpha = 0.86 + 0.10 * Math.sin(tau - 0.4);
    ctx.drawImage(this.grainLayer, 0, 0);

    // the ripples of the first breath, carried wide — the whole field breathes
    ctx.globalAlpha = 0.84 + 0.10 * Math.sin(tau - 0.5);
    ctx.drawImage(this.rippleLayer, 0, 0);

    // the fainter trailing echoes breathe a little behind
    ctx.globalAlpha = 0.56 + 0.26 * Math.sin(tau + 0.9);
    ctx.drawImage(this.echoLayer, 0, 0);

    // the two fine rhythms, slipping
    ctx.globalAlpha = 0.72 + 0.18 * Math.sin(tau + 0.2);
    ctx.drawImage(this.fineLayer, 0, 0);

    // the dust twinkles, its two halves out of step
    ctx.globalAlpha = 0.58 + 0.34 * Math.sin(tau + 0.2);
    ctx.drawImage(this.dustLayerA, 0, 0);
    ctx.globalAlpha = 0.58 - 0.34 * Math.sin(tau + 0.2);
    ctx.drawImage(this.dustLayerB, 0, 0);

    // 3) a slow swell of light travelling across the awakened grain (up and down)
    {
      const yc = CY + 330.0 * Math.sin(tau - 0.8);
      const ycC = yc * SY;
      const bandX = (CX - 760) * SX, bandW = 1520 * SX;
      for (const [half, aMul] of [[190, 0.16], [110, 0.14]]) {
        const hC = half * SY;
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.beginPath();
        ctx.rect(bandX, ycC - hC, bandW, hC * 2);
        ctx.clip();
        ctx.globalAlpha = clamp(aMul * (0.6 + 0.4 * Math.sin(tau)), 0, 0.5);
        ctx.drawImage(this.grainLayer, 0, 0);
        ctx.restore();
      }
    }

    // 4) the breath leaving the seam: a soft wave that travels outward and fades
    const u = t;
    const front = 80.0 + 600.0 * u;
    const fade = Math.sin(Math.PI * u);
    if (fade > 0.01) {
      const bandX = (CX - 800) * SX, bandW = 1600 * SX;
      for (const sign of [-1, 1]) {
        const yc = CY + sign * front;
        const ycC = yc * SY;
        for (const [half, aMul] of [[150, 0.20], [80, 0.26], [36, 0.30]]) {
          const hC = half * SY;
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.beginPath();
          ctx.rect(bandX, ycC - hC, bandW, hC * 2);
          ctx.clip();
          ctx.globalAlpha = clamp(aMul * fade, 0, 0.5);
          ctx.drawImage(this.rippleLayer, 0, 0);
          ctx.restore();
        }
        // and the soft glow of the wave itself — warm near the seam, cool further out
        const mixJ = clamp(1 - front / 560, 0, 1);
        const rgb = mixJ > 0.5 ? "255,226,204" : "168,224,236";
        ctx.setTransform(SX, 0, 0, SY, 0, 0);
        this._glow(ctx, CX, yc, 660, 110, rgb, 0.050 * fade);
      }
    }

    // the seam itself breathes slowly, with a little warmth swelling and settling at its heart
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 0.88 + 0.10 * Math.sin(tau - 0.5);
    ctx.drawImage(this.seamLayer, 0, 0);
    ctx.setTransform(SX, 0, 0, SY, 0, 0);
    this._glow(ctx, CX, CY - 3, 380, 150, "255,212,186", 0.020 + 0.012 * Math.sin(tau - 0.5));

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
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
