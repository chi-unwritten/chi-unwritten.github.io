/* ==========================================================================
   First Breath After the Fold (접힌 뒤의 첫 숨), 2026 — CHI
   Live floor field for Room XXXVII of the 3D gallery. The same field as the
   still plate (code/sample_31.py). After the thirtieth folded shut, the old
   lattice is gone and a clearer, deeper emptiness is left: at the seam where
   it folded lies one hair-thin horizontal thread with the warmth of the
   breath still on it, and from it a faint first breath goes out level as
   delicate horizontal ripples — one sheet of light, widening and cooling from
   warm rose-pearl through silver-sky to pale jade, scattering into fine dust
   at their ends, while the empty dark trembles minutely. As you stand in the
   room the seam breathes, a soft wave of breath travels outward from the
   seam across the ripple lines, the dust twinkles, and the emptiness shimmers.
   Drawn into a canvas that becomes a THREE.CanvasTexture on the floor.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const W = 720, H = 960;
const SX = W / 1800, SY = H / 2400;
const FRAMES = 40;
const LOOP = 20.0;                            // seconds per slow exhale

const CX = 900.0, CY = 1215.0, HALF = 318.0;
const LAM0 = 32.0, SLOPE = 0.112;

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

/* ------------------------------------------------------------ the seam & the breath */

function seamYAt(x) {
  const u = (x - CX) / HALF;
  return CY - 9.0 * Math.exp(-Math.pow(u * 1.35, 2))
    + 2.4 * Math.sin(x / 152.0 + 0.6) * Math.exp(-Math.pow(u * 0.92, 2));
}
function wobAt(x, y) {
  return 2.35 * Math.sin(x / 121.0 + y / 312.0 + 0.4) + 1.25 * Math.sin(x / 49.0 - y / 127.0 + 1.7);
}
function rippleR(k) {
  return (LAM0 / SLOPE) * (Math.exp(SLOPE * k) - 1);
}

/* ------------------------------------------------------------ the class */

export class Firstbreath {
  constructor({ anisotropy = 4, seed = 31 } = {}) {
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

    // reusable offscreen for the banded breath front
    this._bandCanvas = document.createElement("canvas");
    this._bandCanvas.width = W;
    this._bandCanvas.height = H;
    this._bandCtx = this._bandCanvas.getContext("2d");

    // static layers in plate space
    this.seamLayer = this._seamLayer();
    this.rippleLayer = this._rippleLayer(false);
    this.echoLayer = this._rippleLayer(true);
    this.shimmerLayer = this._shimmerLayer(seed + 555);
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

  /* ------------------------------------------------------------ the seam layer */

  _seamLayer() {
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";

    // the wide warm breath lying along the seam — rose-pearl near the thread, cooling outward
    this._glow(g, CX, CY - 3, 560, 265, "255,206,180", 0.052);
    this._glow(g, CX, CY - 3, 330, 130, "255,214,190", 0.070);
    this._glow(g, CX, CY - 3, 520, 210, "120,190,200", 0.022);

    // the hair-thin thread itself: one polyline in chunks, each chunk carrying its own taper
    const steps = 40;
    const x0 = CX - HALF, x1 = CX + HALF, dx = (x1 - x0) / steps;
    for (let k = 0; k < steps; k++) {
      const xa = x0 + k * dx, xb = xa + dx;
      const xm = 0.5 * (xa + xb);
      const u = (xm - CX) / HALF;
      const env = Math.pow(clamp(1 - u * u, 0, 1), 2) * Math.exp(-Math.pow(u * 1.05, 2));
      if (env < 0.004) continue;
      const ya = seamYAt(xa), yb = seamYAt(xb);
      for (const [lw, al] of [[26.0, 0.030], [10.0, 0.085], [3.2, 0.50], [1.25, 0.92]]) {
        g.lineWidth = lw;
        g.strokeStyle = `rgba(255,236,216,${Math.min(0.95, al * env).toFixed(4)})`;
        g.beginPath(); g.moveTo(xa, ya); g.lineTo(xb, yb); g.stroke();
      }
      void k;
    }
    return cv;
  }

  /* ------------------------------------------------------------ the ripple layers */

  _rippleLayer(echo) {
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";
    const kShift = echo ? 0.1305 : 0.0;       // the fainter trailing echo sits 0.82 rad behind
    const wMul = echo ? 0.30 : 1.0;
    const KMAX = 15;
    const xa = CX - 830, xb = CX + 830, dx = 4;
    const n = Math.round((xb - xa) / dx) + 1;
    const xs = new Float32Array(n), ys = new Float32Array(n), as = new Float32Array(n);
    const wcs = new Float32Array(n), mjs = new Float32Array(n);

    for (let k = 1; k <= KMAX; k++) {
      const kk = k - kShift;
      if (kk <= 0.02) continue;
      for (const sign of [-1, 1]) {
        // trace the crest y(x) — solve the small wobble fixed point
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
          // amplitude and colour weights (the same functions as the plate)
          const Ar = Math.exp(-Math.pow(rk / 372.0, 1.5));
          const hw = 330.0 + 1.02 * rk;
          const xfade = 1.0 - smoothstep(0.72 * hw, 1.24 * hw, Math.abs(x - CX));
          const modx = 0.78 + 0.22 * Math.sin(x / 262.0 + 0.6 * Math.sin(y / 208.0));
          const vib = 0.72 + 0.28 * Math.cos(x / 338.0 + rk / 505.0);
          const b1 = 0.5 + 0.5 * Math.sin(x / 61.0 + 1.15 * Math.sin(y / 39.0) + rk / 24.0);
          const b2 = 0.5 + 0.5 * Math.sin(x / 25.0 - y / 51.0 + 2.1);
          const bnk = clamp(0.60 * b1 + 0.40 * b2, 0, 1);
          const keep = 1.0 - smoothstep(90.0, 520.0, rk) * 0.88 * (1.0 - bnk);
          const leak = smoothstep(16.0, 80.0, rk);
          const A = Ar * xfade * modx * vib * keep * leak;
          xs[i] = x; ys[i] = y; as[i] = A;
          wcs[i] = Math.exp(-Math.pow(rk / 225.0, 1.45));
          mjs[i] = 0.5 + 0.5 * Math.sin(x / 305.0 - rk / 410.0 + 0.8);
          if (A > 0.01) any = true;
        }
        if (!any) continue;

        const CH = 10;                         // 40 px chunks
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
          // the soft breath around the crest, the hairline, and its thin bright centre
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

  /* ------------------------------------------------------------ the shimmer of the empty dark */

  _shimmerLayer(sseed) {
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";
    g.lineCap = "butt";
    const rng = mulberry32(sseed);
    const dyStep = 15.4;
    const xs = new Float32Array(301), ys = new Float32Array(301), es = new Float32Array(301);
    for (let nn = 0; nn <= 156; nn++) {
      const jit = 0.35 * (rng() - 0.5);
      let any = false;
      for (let i = 0; i <= 300; i++) {
        const x = i * 6.0;
        const phi = 1.55 * Math.sin(x / 248.0) + 0.95 * Math.sin(x / 76.0 + 0.4);
        const y = dyStep * (nn + jit - phi / (2 * Math.PI));
        xs[i] = x; ys[i] = y;
        const shenv = Math.exp(-Math.pow((y - CY) / 800.0, 2)) * 0.86 + 0.10;
        const shvib = 0.5 + 0.5 * Math.sin(x / 366.0 + 1.15 * Math.sin(y / 615.0 + 0.4) + 1.1);
        const shbrk = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(x / 71.0 + 2.0 * Math.sin(y / 133.0) + 0.7), 1.3);
        const e = shenv * (0.06 + 0.94 * Math.pow(Math.max(0, shvib), 2.4)) * shbrk;
        es[i] = e;
        if (e > 0.03) any = true;
      }
      if (!any) continue;
      for (let a = 0; a < 300; a += 15) {
        const b = Math.min(300, a + 15);
        let me = 0;
        for (let i = a; i <= b; i++) if (es[i] > me) me = es[i];
        if (me < 0.03) continue;
        g.lineWidth = 2.2;
        g.strokeStyle = `rgba(74,130,146,${Math.min(0.34, 0.30 * me).toFixed(4)})`;
        g.beginPath();
        g.moveTo(xs[a], ys[a]);
        for (let i = a + 1; i <= b; i++) g.lineTo(xs[i], ys[i]);
        g.stroke();
      }
    }
    return cv;
  }

  /* ------------------------------------------------------------ dust of the breath */

  _dustLayer(sseed, parity) {
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";
    const rng = mulberry32(sseed);
    let idx = 0;
    for (let i = 0; i < 3600; i++) {
      const x = CX + (rng() * 2 - 1) * 760.0;
      const y = CY + (rng() * 2 - 1) * 760.0;
      const accept = rng();
      const w0 = 0.045 + 0.17 * Math.pow(rng(), 2.0);
      const s0 = 0.65 + 0.55 * rng();
      const kcol = rng();
      if (x < 4 || x > 1796 || y < 4 || y > 2396) continue;
      const rr = Math.abs(y - seamYAt(x));
      const hx = Math.max(0, 1.0 - Math.pow(Math.abs(x - CX) / 840.0, 2));
      const pb = Math.exp(-Math.pow(rr / 380.0, 1.5)) * hx;
      const dustBand = 0.72 + 0.28 * Math.sin(y / 96.0 + 0.8 * Math.sin(x / 262.0) + 0.6);
      if (accept > (0.06 + 0.72 * pb) * dustBand) continue;
      if ((idx++ % 2) !== parity) continue;
      const cw = Math.exp(-Math.pow(rr / 225.0, 1.45));
      let rgb;
      if (kcol < cw * 0.75) rgb = "255,232,212";
      else if (kcol < cw * 0.75 + (1 - cw * 0.75) * 0.68) rgb = "190,228,242";
      else rgb = "150,222,206";
      const al = clamp(w0 * 1.35, 0.05, 0.42);
      g.fillStyle = `rgba(${rgb},${al.toFixed(3)})`;
      g.beginPath(); g.arc(x, y, 0.8 + 0.9 * s0, 0, 6.2832); g.fill();
    }
    // a very few larger, softer breaths hung in the water
    for (let i = 0; i < 22; i++) {
      const x = CX + (rng() * 2 - 1) * 620.0;
      const y = CY + (rng() * 2 - 1) * 560.0;
      const w = 0.030 + 0.035 * rng();
      const rr = Math.abs(y - seamYAt(x));
      const sRad = 2.4 + 2.6 * rng();
      if ((i % 2) !== parity) continue;
      const warm = rr < 240;
      this._glow(g, x, y, sRad * 1.8, sRad * 1.8, warm ? "255,226,206" : "190,224,240", w * 0.9);
    }
    return cv;
  }

  /* ------------------------------------------------------------ the base water field, per frame */

  _paintBase(tau) {
    const d = this.lowImg.data;
    const breathe = 0.90 + 0.10 * Math.sin(tau - 0.6);
    const fogA = 0.90 + 0.10 * Math.sin(tau - 0.4);
    let o = 0;
    for (let j = 0; j < LOWH; j++) {
      const y = (j + 0.5) * LOWSTEP;
      const tmid = Math.exp(-Math.pow((y - CY) / 830.0, 2));
      for (let i = 0; i < LOWW; i++) {
        const x = (i + 0.5) * LOWSTEP;
        const slow = 0.5 + 0.5 * Math.sin((2 * Math.PI * y) / 318.0 + 0.55 * Math.sin(x / 430.0 + 0.7) + 0.22 * Math.sin(x / 97.0));
        const env = (0.86 + 0.14 * slow) * (0.985 + 0.015 * breathe);
        let R = (1.7 + 2.5 * tmid) * env;
        let G = (3.3 + 6.9 * tmid) * env;
        let B = (6.4 + 12.6 * tmid) * env;
        const dy = y - seamYAt(x);
        const fog = Math.exp(-Math.pow(dy / 240.0, 2)) * Math.exp(-Math.pow((x - CX) / 590.0, 2)) * fogA;
        R += fog * 1.9; G += fog * 5.6; B += fog * 8.8;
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

    // 1) deep water base
    this._paintBase(tau);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.lowCanvas, 0, 0, W, H);

    // 2) static layers (720 × 960), additive, one to one with the canvas
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "lighter";

    // the fine shimmer of the empty dark — breathing slowly
    ctx.globalAlpha = 0.66 + 0.22 * Math.sin(tau + 0.4);
    ctx.drawImage(this.shimmerLayer, 0, 0);

    // the ripples — the whole field breathes
    ctx.globalAlpha = 0.84 + 0.10 * Math.sin(tau - 0.5);
    ctx.drawImage(this.rippleLayer, 0, 0);

    // the fainter trailing echoes breathe a little behind
    ctx.globalAlpha = 0.56 + 0.26 * Math.sin(tau + 0.9);
    ctx.drawImage(this.echoLayer, 0, 0);

    // the dust twinkles, its two halves out of step
    ctx.globalAlpha = 0.58 + 0.34 * Math.sin(tau + 0.2);
    ctx.drawImage(this.dustLayerA, 0, 0);
    ctx.globalAlpha = 0.58 - 0.34 * Math.sin(tau + 0.2);
    ctx.drawImage(this.dustLayerB, 0, 0);

    // 3) the breath leaving the seam: a soft wave that travels outward and fades
    const u = t;
    const front = 70.0 + 560.0 * u;
    const fade = Math.sin(Math.PI * u);
    if (fade > 0.01) {
      const bandX = (CX - 780) * SX, bandW = 1560 * SX;
      for (const sign of [-1, 1]) {
        const yc = CY + sign * front;
        const ycC = yc * SY;
        // a soft horizontal band of breath crossing the ripples
        for (const [half, aMul] of [[150, 0.20], [80, 0.28], [36, 0.34]]) {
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
        const mixJ = clamp(1 - front / 520, 0, 1);
        const rgb = mixJ > 0.5 ? "255,226,204" : "168,224,236";
        ctx.setTransform(SX, 0, 0, SY, 0, 0);
        this._glow(ctx, CX, yc, 640, 105, rgb, 0.055 * fade);
      }
    }

    // the seam itself breathes slowly, with a little warmth swelling and settling at its heart
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 0.90 + 0.10 * Math.sin(tau - 0.5);
    ctx.drawImage(this.seamLayer, 0, 0);
    ctx.setTransform(SX, 0, 0, SY, 0, 0);
    this._glow(ctx, CX, CY - 3, 380, 150, "255,212,186", 0.030 + 0.016 * Math.sin(tau - 0.5));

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
