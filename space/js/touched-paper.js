/* ==========================================================================
   Where It Was Touched (건드린 자리), 2026 — CHI
   Live canvas engine for the 3D gallery wall (Room XV). The drawing is the
   same work as the 2D catalogue (js/touched-paper.js there): a blank sheet
   wetted only where it is touched. Here the sheet is drawn into a canvas that
   becomes a THREE.CanvasTexture on the wall of the room; the visitor's pointer
   on the work (raycast UV) presses, drags and rests on the paper, and simply
   standing close before the work lets the sheet seep where one is looking.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const INK_R = 22, INK_G = 21, INK_B = 24;
const PAPER = "#f3f0e9";

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function h2(ix, iy, sd) {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + sd * 74.7) * 43758.5453;
  return n - Math.floor(n);
}
function ss(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class TouchedPaper {
  constructor({ gw = 150, gh = 200, texW = 540, texH = 720, anisotropy = 4 } = {}) {
    this.gw = gw; this.gh = gh;
    this.sc = gw / 240;                // grid cells relative to the 2D catalogue sheet (240 wide)
    this.N = gw * gh;
    this.texW = texW; this.texH = texH;

    const N = this.N;
    const rng = mulberry32(20261221);

    const latticeNoise = (nx, ny) => {
      const lat = new Float32Array((nx + 1) * (ny + 1));
      for (let i = 0; i < lat.length; i++) lat[i] = rng();
      const out = new Float32Array(N);
      for (let y = 0; y < gh; y++) {
        const fy = (y / (gh - 1)) * (ny - 0.0001), iy = Math.floor(fy);
        let ty = fy - iy; ty = ty * ty * (3 - 2 * ty);
        for (let x = 0; x < gw; x++) {
          const fx = (x / (gw - 1)) * (nx - 0.0001), ix = Math.floor(fx);
          let tx = fx - ix; tx = tx * tx * (3 - 2 * tx);
          const a = lat[iy * (nx + 1) + ix], b = lat[iy * (nx + 1) + ix + 1];
          const c = lat[(iy + 1) * (nx + 1) + ix], d = lat[(iy + 1) * (nx + 1) + ix + 1];
          out[y * gw + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
        }
      }
      return out;
    };

    const voronoi = (cell, seedWarp) => {
      const f1 = new Float32Array(N), edge = new Float32Array(N);
      for (let y = 0; y < gh; y++) {
        for (let x = 0; x < gw; x++) {
          const wx = x + 3.0 * Math.sin(y * 0.16 + seedWarp) + 1.4 * Math.sin(x * 0.08 + y * 0.06 + seedWarp * 2);
          const wy = y + 3.0 * Math.sin(x * 0.13 + seedWarp * 3) + 1.4 * Math.sin(y * 0.09 - x * 0.065 + seedWarp);
          const cx = Math.floor(wx / cell), cy = Math.floor(wy / cell);
          let a = 1e9, b = 1e9;
          for (let gy = cy - 1; gy <= cy + 1; gy++) {
            for (let gx = cx - 1; gx <= cx + 1; gx++) {
              const px = (gx + 0.15 + 0.70 * h2(gx, gy, seedWarp)) * cell;
              const py = (gy + 0.15 + 0.70 * h2(gx, gy, seedWarp + 9.1)) * cell;
              const dx = wx - px, dy = wy - py;
              const d = Math.sqrt(dx * dx + dy * dy);
              if (d < a) { b = a; a = d; } else if (d < b) { b = d; }
            }
          }
          const i = y * gw + x;
          f1[i] = a; edge[i] = b - a;
        }
      }
      return { f1, edge };
    };

    /* ------------------------------------------------------ static fields */
    const absorb = latticeNoise(10, 13);
    const absorb2 = latticeNoise(34, 46);
    const abs = new Float32Array(N);
    for (let i = 0; i < N; i++) abs[i] = 0.62 + 0.56 * absorb[i] + 0.30 * (absorb2[i] - 0.5);

    const grain = new Float32Array(N);
    for (let i = 0; i < N; i++) grain[i] = rng();
    {
      const tmp = new Float32Array(N);
      for (let y = 1; y < gh - 1; y++) {
        for (let x = 1; x < gw - 1; x++) {
          const k = y * gw + x;
          tmp[k] = (grain[k] * 2 + grain[k - 1] + grain[k + 1] + grain[k - gw] + grain[k + gw]) / 6;
        }
      }
      grain.set(tmp);
    }

    const vCrack = voronoi(5.7, 1.3);
    const crack = new Float32Array(N);
    const cpres = latticeNoise(14, 18);
    const cpres2 = latticeNoise(42, 56);
    for (let i = 0; i < N; i++) {
      const c = Math.exp(-Math.pow(vCrack.edge[i] / 1.15, 2));
      const pc = 0.45 * cpres[i] + 0.55 * cpres2[i];
      crack[i] = c * ss(0.24, 0.5, pc) * (0.5 + 0.6 * cpres2[i]);
    }

    const vWr = voronoi(10.5, 4.7);
    const wrl = new Float32Array(N);
    {
      const f = vWr.f1;
      let max = 1e-6;
      for (let y = 1; y < gh - 1; y++) {
        for (let x = 1; x < gw - 1; x++) {
          const k = y * gw + x;
          const gx = f[k + 1] - f[k - 1], gy = f[k + gw] - f[k - gw];
          const l = gx * (-0.78) + gy * (-0.72);
          wrl[k] = l;
          if (Math.abs(l) > max) max = Math.abs(l);
        }
      }
      for (let k = 0; k < N; k++) wrl[k] = clamp(wrl[k] / max, -1, 1);
    }

    this.crack = crack; this.wrl = wrl; this.grain = grain; this.abs = abs;

    /* ----------------------------------------------------- dynamic fields */
    this.wet = new Float32Array(N);
    this.sus = new Float32Array(N);
    this.dep = new Float32Array(N);
    this.ring = new Float32Array(N);
    this.ret = new Float32Array(N);
    this.wrk = new Float32Array(N);
    this.bnd = new Uint8Array(N);
    this.wetPrev = new Uint8Array(N);
    this.abuf = new Float32Array(N);
    this.abuf2 = new Float32Array(N);

    /* ---- physics constants (identical to the 2D catalogue engine) */
    this.EVAP = 0.016;
    this.KSPR = 1.15;
    this.KSUS = 1.05;
    this.REL = 0.22;
    this.DEP = 0.062;
    this.RINGR = 0.52;
    this.PIG = 6.6;
    this.CLIP = 0.0016;

    this.simTime = 0;
    this.acc = 0;
    this.running = true;
    this.lastDraw = -1;
    this.minInterval = 1 / 18;
    this.rnd = Math.random;

    /* ---------------------------------------------------------- canvases */
    this.canvas = document.createElement("canvas");
    this.canvas.width = texW; this.canvas.height = texH;
    this.ctx = this.canvas.getContext("2d");

    this.simCanvas = document.createElement("canvas");
    this.simCanvas.width = gw; this.simCanvas.height = gh;
    this.simCtx = this.simCanvas.getContext("2d");
    this.img = this.simCtx.createImageData(gw, gh);
    this.px = this.img.data;
    for (let i = 0; i < N; i++) { this.px[i * 4] = INK_R; this.px[i * 4 + 1] = INK_G; this.px[i * 4 + 2] = INK_B; this.px[i * 4 + 3] = 0; }

    this.paperCanvas = document.createElement("canvas");
    this._buildPaper();

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.texture.anisotropy = anisotropy;
    this.texture.needsUpdate = true;

    /* --------------------------------------------------- pointer / thread */
    this.ptr = { x: 0, y: 0, over: false, down: false, anchorX: 0, anchorY: 0, still: 0 };
    this.threads = [];
    this.live = { on: false, x: 0, y: 0, pts: [], knot: null };
    this.MAXTHREADS = 40;

    this.render();
  }

  /* --------------------------------------------------------------- paper */
  _buildPaper() {
    const W = this.texW, H = this.texH;
    this.paperCanvas.width = W; this.paperCanvas.height = H;
    const p = this.paperCanvas.getContext("2d");
    p.setTransform(1, 0, 0, 1, 0, 0);
    p.fillStyle = PAPER;
    p.fillRect(0, 0, W, H);

    const r = mulberry32(9917);
    for (let j = 0; j < 26; j++) {
      const cx = r() * W, cy = r() * H;
      const rr = (0.20 + r() * 0.5) * Math.max(W, H) * 0.55;
      const g = p.createRadialGradient(cx, cy, 0, cx, cy, rr);
      g.addColorStop(0, "rgba(224,218,205," + (0.02 + r() * 0.045).toFixed(3) + ")");
      g.addColorStop(1, "rgba(224,218,205,0)");
      p.fillStyle = g;
      p.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
    }
    p.globalAlpha = 0.05;
    for (let j = 0; j < 200; j++) {
      const fx = r() * W, fy = r() * H, len = 5 + r() * 22, ang = (r() - 0.5) * 0.55;
      p.strokeStyle = r() > 0.5 ? "rgba(120,112,98,1)" : "rgba(255,252,244,1)";
      p.lineWidth = 0.5 + r() * 0.6;
      p.beginPath(); p.moveTo(fx, fy); p.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len); p.stroke();
    }
    p.globalAlpha = 1;

    const im = p.getImageData(0, 0, W, H);
    const dd = im.data;
    const gr = mulberry32(4411);
    for (let q = 0; q < dd.length; q += 4) {
      const n = (gr() - 0.5) * 7;
      dd[q] += n; dd[q + 1] += n; dd[q + 2] += n;
    }
    p.putImageData(im, 0, 0);

    const vg = p.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.78);
    vg.addColorStop(0, "rgba(60,52,40,0)");
    vg.addColorStop(1, "rgba(60,52,40,0.06)");
    p.fillStyle = vg;
    p.fillRect(0, 0, W, H);
  }

  /* ------------------------------------------------------------- physics */
  _step(dt) {
    const gw = this.gw, gh = this.gh;
    const wet = this.wet, sus = this.sus, dep = this.dep, ring = this.ring;
    const ret = this.ret, wrk = this.wrk, bnd = this.bnd, abs = this.abs, wetPrev = this.wetPrev;
    this.simTime += dt;
    const kRun = this.KSPR * dt, kSus = this.KSUS * dt;
    const EVAP = this.EVAP, REL = this.REL, DEP = this.DEP, RINGR = this.RINGR, CLIP = this.CLIP;

    for (let y = 1; y < gh - 1; y++) {
      const row = y * gw;
      for (let x = 1; x < gw - 1; x++) {
        const k = row + x;
        let wa = wet[k], wb = wet[k + 1], d, f, g;
        if (wa > 0.003 || wb > 0.003) {
          d = wa - wb;
          if (d > 0) f = kRun * d * ss(0.004, 0.085, wa) * abs[k + 1];
          else f = kRun * d * ss(0.004, 0.085, wb) * abs[k];
          wet[k] = wa - f; wet[k + 1] = wb + f;
          d = sus[k] - sus[k + 1];
          if (d !== 0) {
            g = kSus * d * Math.min(1, Math.max(wet[k], wet[k + 1]) / 0.05);
            sus[k] -= g; sus[k + 1] += g;
          }
        }
        wa = wet[k]; wb = wet[k + gw];
        if (wa > 0.003 || wb > 0.003) {
          d = wa - wb;
          if (d > 0) f = kRun * d * ss(0.004, 0.085, wa) * abs[k + gw];
          else f = kRun * d * ss(0.004, 0.085, wb) * abs[k];
          wet[k] = wa - f; wet[k + gw] = wb + f;
          d = sus[k] - sus[k + gw];
          if (d !== 0) {
            g = kSus * d * Math.min(1, Math.max(wet[k], wet[k + gw]) / 0.05);
            sus[k] -= g; sus[k + gw] += g;
          }
        }
      }
    }

    const pulse = 0.05 + 0.95 * Math.pow(Math.max(0, Math.sin(this.simTime * 1.9)), 5);
    for (let y = 1; y < gh - 1; y++) {
      for (let x = 1; x < gw - 1; x++) {
        const k = y * gw + x;
        let w = wet[k];
        if (w > 0) {
          w -= EVAP * dt * (0.55 + 0.45 * Math.min(1, w));
          if (w < CLIP) w = 0;
          wet[k] = w;
        }
        if (w > 0.004) {
          const dryN = (wet[k - 1] <= 0.004 ? 1 : 0) + (wet[k + 1] <= 0.004 ? 1 : 0)
                     + (wet[k - gw] <= 0.004 ? 1 : 0) + (wet[k + gw] <= 0.004 ? 1 : 0);
          bnd[k] = dryN > 0 ? 1 : 0;
          const dp = dep[k];
          if (dp > 0) {
            const rel = Math.min(dp, REL * dt * (0.35 + 0.65 * Math.min(1, w * 2.2)));
            dep[k] = dp - rel; sus[k] += rel;
          }
          if (!wetPrev[k] && dp > 0.12) ret[k] = Math.min(1.5, ret[k] + 0.9);
          wetPrev[k] = 1;
          if (dryN > 0) ring[k] += RINGR * dt * pulse * (0.4 + 0.6 * Math.min(1, w * 3)) * (0.6 + 0.8 * abs[k]);
          const s = sus[k];
          if (s > 0.0002) {
            const rate = DEP * dt * (1 + 1.05 * dryN + 1.7 * Math.max(0, 1 - w / 0.055));
            const dd = Math.min(s, s * rate);
            sus[k] = s - dd; dep[k] += dd;
          }
          if (wrk[k] < 1) wrk[k] = Math.min(1, wrk[k] + dt * 0.42);
        } else {
          bnd[k] = 0; wetPrev[k] = 0;
          if (sus[k] > 0.0002) {
            const dq = Math.min(sus[k], sus[k] * 0.33 * dt + 0.0006 * dt);
            sus[k] -= dq; dep[k] += dq;
          }
        }
      }
    }
  }

  _addBlob(gx, gy, sigma, amount) {
    const gw = this.gw, gh = this.gh;
    const wet = this.wet, sus = this.sus;
    const r = sigma * 2.8;
    const x0 = Math.max(1, Math.floor(gx - r)), x1 = Math.min(gw - 2, Math.ceil(gx + r));
    const y0 = Math.max(1, Math.floor(gy - r)), y1 = Math.min(gh - 2, Math.ceil(gy + r));
    const inv = 1 / (2 * sigma * sigma);
    for (let y = y0; y <= y1; y++) {
      const dy = y - gy;
      for (let x = x0; x <= x1; x++) {
        const dx = x - gx;
        const e = Math.exp(-(dx * dx + dy * dy) * inv);
        if (e < 0.012) continue;
        const a = amount * e;
        const k = y * gw + x;
        wet[k] = Math.min(1.6, wet[k] + a);
        sus[k] += a * this.PIG;
      }
    }
  }

  _press(gx, gy) {
    // brush sizes are given in cells of the 2D catalogue sheet (240 wide) and scaled to this grid
    const sc = this.sc;
    this._addBlob(gx, gy, 5.0 * sc, 1.18);
    for (let j = 0; j < 3; j++) {
      const ang = this.rnd() * Math.PI * 2, rr = (9 + this.rnd() * 9) * sc;
      const sx = gx + Math.cos(ang) * rr, sy = gy + Math.sin(ang) * rr;
      if (sx > 3 && sx < this.gw - 4 && sy > 3 && sy < this.gh - 4) this._addBlob(sx, sy, 1.25 * sc, 0.42);
    }
  }

  _drag(x0, y0, x1, y1) {
    const sc = this.sc;
    const dx = x1 - x0, dy = y1 - y0;
    const L = Math.sqrt(dx * dx + dy * dy);
    if (L < 0.01 * sc) return;
    const n = Math.max(1, Math.ceil(L / (0.55 * sc)));
    for (let j = 1; j <= n; j++) {
      const t = j / n;
      this._addBlob(x0 + dx * t, y0 + dy * t, 2.9 * sc, 0.060);
    }
  }

  /* ----------------------------------------------------------- red thread */
  _wetAt(gx, gy) {
    const x = clamp(Math.round(gx), 0, this.gw - 1), y = clamp(Math.round(gy), 0, this.gh - 1);
    return this.wet[y * this.gw + x];
  }

  _freezeThread() {
    const live = this.live;
    if (!live.on) return;
    if (live.pts.length >= 4) {
      const arr = new Float32Array(live.pts.length * 2);
      for (let j = 0; j < live.pts.length; j++) { arr[j * 2] = live.pts[j][0]; arr[j * 2 + 1] = live.pts[j][1]; }
      this.threads.push({ pts: arr, n: live.pts.length, knot: [live.x, live.y] });
      if (this.threads.length > this.MAXTHREADS) this.threads.shift();
      this.lastDraw = -1;
    }
    live.on = false; live.pts = []; live.knot = null;
  }

  _updateThread(dt, tx, ty, hasTarget) {
    const live = this.live;
    if (!live.on) {
      if (hasTarget && this._wetAt(tx, ty) > 0.03) {
        live.on = true; live.x = tx; live.y = ty; live.pts = [[tx, ty]]; live.knot = null;
      }
      return;
    }
    const wh = this._wetAt(live.x, live.y);
    const mobility = wh > 0.02 ? 1.0 : 0.085;
    if (hasTarget) {
      const dx = tx - live.x, dy = ty - live.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const sp = Math.min(dist, dt * 46 * this.sc * mobility);
      if (dist > 0.001) { live.x += (dx / dist) * sp; live.y += (dy / dist) * sp; }
    }
    const last = live.pts[live.pts.length - 1];
    if (Math.hypot(live.x - last[0], live.y - last[1]) > 0.42 * this.sc) {
      live.pts.push([live.x, live.y]);
      if (live.pts.length > 420) live.pts.shift();
    }
    if (wh < 0.004 && (!hasTarget || Math.hypot(tx - live.x, ty - live.y) > 1.5 * this.sc)) this._freezeThread();
  }

  /* --------------------------------------------------- public touch input */
  // u, v : 0..1 over the work as seen by the viewer (u left→right, v top→bottom)
  press(u, v) {
    const gx = clamp(u, 0, 1) * this.gw, gy = clamp(v, 0, 1) * this.gh;
    this.ptr.x = this._lastX = gx; this.ptr.y = this._lastY = gy;
    this.ptr.over = true; this.ptr.down = true; this.ptr.still = 0;
    this.ptr.anchorX = gx; this.ptr.anchorY = gy;
    this._press(gx, gy);
    if (!this.live.on) { this.live.on = true; this.live.x = gx; this.live.y = gy; this.live.pts = [[gx, gy]]; this.live.knot = null; }
    this.lastDraw = -1;
  }

  drag(u, v) {
    if (!this.ptr.down) { this.press(u, v); return; }
    const gx = clamp(u, 0, 1) * this.gw, gy = clamp(v, 0, 1) * this.gh;
    this.ptr.x = gx; this.ptr.y = gy; this.ptr.over = true;
    const dist = Math.hypot(gx - this._lastX, gy - this._lastY);
    if (dist > 0.6 * this.sc) {
      const maxSeg = 60 * this.sc;
      if (dist > maxSeg) {
        const n = Math.ceil(dist / maxSeg);
        for (let j = 1; j <= n; j++) {
          this._drag(this._lastX + (gx - this._lastX) * (j - 1) / n, this._lastY + (gy - this._lastY) * (j - 1) / n,
                     this._lastX + (gx - this._lastX) * j / n, this._lastY + (gy - this._lastY) * j / n);
        }
      } else this._drag(this._lastX, this._lastY, gx, gy);
      this._lastX = gx; this._lastY = gy;
      this.lastDraw = -1;
    }
  }

  lift() {
    this.ptr.down = false;
  }

  // hovering the pointer over the work (null when the pointer has left it)
  hover(u, v) {
    if (u == null || v == null) { this.ptr.over = false; return; }
    this.ptr.x = clamp(u, 0, 1) * this.gw; this.ptr.y = clamp(v, 0, 1) * this.gh;
    this.ptr.over = true;
    if (!this.ptr.down) {
      const dm = Math.hypot(this.ptr.x - this.ptr.anchorX, this.ptr.y - this.ptr.anchorY);
      if (dm > 1.2 * this.sc) { this.ptr.anchorX = this.ptr.x; this.ptr.anchorY = this.ptr.y; this.ptr.still = 0; }
    }
  }

  reset() {
    this.wet.fill(0); this.sus.fill(0); this.dep.fill(0); this.ring.fill(0); this.ret.fill(0); this.wrk.fill(0); this.bnd.fill(0); this.wetPrev.fill(0);
    this.threads.length = 0; this.live.on = false; this.live.pts = []; this.live.knot = null;
    this.simTime = 0; this.lastDraw = -1;
    this.render();
  }

  /* --------------------------------------------------------------- render */
  render() {
    const gw = this.gw, gh = this.gh, N = this.N;
    const wet = this.wet, dep = this.dep, ring = this.ring, ret = this.ret, wrk = this.wrk;
    const bnd = this.bnd, crack = this.crack, wrl = this.wrl, grain = this.grain;
    const a0 = this.abuf, a1 = this.abuf2;
    a0.fill(0);
    for (let y = 1; y < gh - 1; y++) {
      for (let x = 1; x < gw - 1; x++) {
        const k = y * gw + x;
        const d = dep[k], rg = ring[k], w = wet[k];
        if (d < 0.0015 && rg < 0.0015 && w < 0.004 && ret[k] < 0.002 && wrk[k] < 0.002) continue;
        const wetf = w > 1 ? 1 : w;
        const dry = 1 - Math.min(1, wetf * 3);
        const rn = Math.min(1, ret[k] * 1.2), rw = Math.min(1, ret[k] * 0.9);
        let D = (d + rg * 0.86) * (1 - 0.22 * rw);
        const fis = crack[k] * ss(0.34, 0.86, d) * dry;
        D *= 1 - 0.72 * fis * (1 - 0.9 * rw);
        D += 0.70 * crack[k] * rn * (0.5 + 0.5 * (1 - Math.min(1, d * 1.3)));
        let a = 1 - Math.exp(-1.62 * D);
        if (w > 0.004) {
          a += (1 - a) * 0.085 * Math.min(1, w * 1.4);
          if (bnd[k]) a += 0.022 * (1 - a);
        }
        if (wrk[k] > 0.01) {
          const sh = wrl[k] * wrk[k];
          if (sh > 0) a *= 1 - 0.18 * sh; else a += 0.095 * (-sh) * (0.25 + 0.75 * a);
        }
        a *= 0.90 + 0.17 * grain[k];
        if (a < 0.002) a = 0; else if (a > 1) a = 1;
        a0[k] = a;
      }
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let yy = 1; yy < gh - 1; yy++) {
        for (let xx = 1; xx < gw - 1; xx++) {
          const kk = yy * gw + xx;
          a1[kk] = (a0[kk - 1] + a0[kk] * 2 + a0[kk + 1]) * 0.25;
        }
        a1[yy * gw] = 0; a1[yy * gw + gw - 1] = 0;
      }
      for (let yy = 1; yy < gh - 1; yy++) {
        for (let xx = 1; xx < gw - 1; xx++) {
          const kk = yy * gw + xx;
          a0[kk] = (a1[kk - gw] + a1[kk] * 2 + a1[kk + gw]) * 0.25;
        }
      }
    }
    const px = this.px;
    for (let k2 = 0; k2 < N; k2++) px[k2 * 4 + 3] = (a0[k2] * 255) | 0;
    this.simCtx.putImageData(this.img, 0, 0);

    const W = this.texW, H = this.texH;
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.drawImage(this.paperCanvas, 0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(this.simCanvas, 0, 0, W, H);

    const sx = W / gw, sy = H / gh;
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (let t = 0; t < this.threads.length; t++) this._drawThread(ctx, this.threads[t].pts, this.threads[t].n, this.threads[t].knot, sx, sy);
    const live = this.live;
    if (live.on && live.pts.length > 1) {
      const arr = new Float32Array(live.pts.length * 2);
      for (let j = 0; j < live.pts.length; j++) { arr[j * 2] = live.pts[j][0]; arr[j * 2 + 1] = live.pts[j][1]; }
      this._drawThread(ctx, arr, live.pts.length, null, sx, sy);
      this._drawKnot(ctx, live.x * sx, live.y * sy, sx, false);
    }
    this.texture.needsUpdate = true;
  }

  _drawThread(ctx, pts, n, knot, sx, sy) {
    if (n < 2) { if (knot) this._drawKnot(ctx, knot[0] * sx, knot[1] * sy, sx, true); return; }
    ctx.strokeStyle = "rgba(152, 55, 36, 0.86)";
    ctx.lineWidth = Math.max(1.5, Math.min(3.2, sx * 0.62));
    ctx.beginPath();
    ctx.moveTo(pts[0] * sx, pts[1] * sy);
    for (let j = 1; j < n; j++) ctx.lineTo(pts[j * 2] * sx, pts[j * 2 + 1] * sy);
    ctx.stroke();
    ctx.strokeStyle = "rgba(156, 66, 44, 0.16)";
    ctx.lineWidth = Math.max(3.4, sx * 1.9);
    ctx.stroke();
    if (knot) this._drawKnot(ctx, knot[0] * sx, knot[1] * sy, sx, true);
  }

  _drawKnot(ctx, cx, cy, sx, frozen) {
    ctx.fillStyle = frozen ? "rgba(150, 52, 33, 0.94)" : "rgba(152, 55, 36, 0.80)";
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(2.4, sx * 0.72), Math.max(2.0, sx * 0.58), 0.5, 0, Math.PI * 2);
    ctx.fill();
    if (frozen) {
      ctx.fillStyle = "rgba(150, 52, 33, 0.42)";
      for (let j = 0; j < 4; j++) {
        const a = 0.4 + j * 1.55, r = sx * (1.9 + j * 0.75);
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.max(1.0, sx * 0.17), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /* ---------------------------------------------------------------- update */
  update(dt, visible) {
    if (!this.running) return;
    // off the room: let the water sit as it is. No simulation, no thread, no upload
    // until the visitor is back in front of the sheet.
    if (!visible) { this.acc = 0; return false; }
    if (dt > 0.08) dt = 0.08;
    // dwell: resting over the work wets it very slowly
    let dwelling = false;
    const p = this.ptr;
    if (p.over && !p.down) {
      p.still += dt;
      if (p.still > 0.55 && p.still < 4.4) {
        dwelling = true;
        this._addBlob(p.x, p.y, 2.3 * this.sc, 0.085 * dt);
        this.lastDraw = -1;
      }
    } else if (!p.down) { p.still = 0; }

    let anyWet = false;
    const wet = this.wet;
    for (let k = 0; k < this.N; k++) { if (wet[k] > 0) { anyWet = true; break; } }

    if (anyWet || dwelling) {
      this.acc = Math.min(this.acc + dt, 0.12);
      while (this.acc >= 1 / 30) { this._step(1 / 30); this.acc -= 1 / 30; }
    } else this.acc = 0;

    const tx = p.x / this.gw, ty = p.y / this.gh;
    this._updateThread(dt, p.x, p.y, p.over);

    const active = anyWet || dwelling || this.live.on || (p.over && p.down);
    const now = this.simTime + (typeof performance !== "undefined" ? performance.now() / 1000 : 0);
    if (visible && active && now - this.lastDraw >= this.minInterval) {
      this.lastDraw = now;
      this.render();
    } else if (visible && this.lastDraw === -1) {
      this.lastDraw = now;
      this.render();
    }
    return active;
  }

  /* ------------------------------------------------------------ debug API */
  debugStep(steps) {
    for (let j = 0; j < steps; j++) this._step(1 / 30);
    this.lastDraw = -1;
    this.render();
  }

  debugState() {
    let m = 0, d = 0;
    for (let k = 0; k < this.N; k++) { m += this.wet[k]; d += this.dep[k]; }
    return { wet: m, ink: d, threads: this.threads.length, live: this.live.on, time: this.simTime };
  }

  sample(u, v) {
    // the ink coverage at a point (0..255) — used to verify that pixels change
    const x = clamp(Math.round(u * (this.gw - 1)), 0, this.gw - 1);
    const y = clamp(Math.round(v * (this.gh - 1)), 0, this.gh - 1);
    return this.px[(y * this.gw + x) * 4 + 3];
  }
}
