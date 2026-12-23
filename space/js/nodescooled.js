/* ==========================================================================
   After the Nodes Cooled (결절이 식은 뒤), 2026 — CHI
   Live floor field for Room XXXIV of the 3D gallery. The same field as the
   still plate (code/sample_28.py): the rings of the twenty-seventh have
   drawn back into the water and kept only a faint outline; the crossings
   where they overlapped most strongly — some forty nodes — and the
   ultra-fine threads of light joining them rise on the dark deep-water
   lattice. The threads are taut, or slightly bent by the water, and form an
   asymmetric polygon mesh like a constellation or a neural net; only the
   few largest nodes keep a pale amber warmth that is slowly cooling. Each
   cell a thread or node passes opens outward from the nearest node. As you
   stand in the room a pulse of light travels from node to node along the
   threads, the nodes breathe, and the particles shimmer. Drawn into a
   canvas that becomes a THREE.CanvasTexture on the floor.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const COLS = 120, ROWS = 160;
const PITCH = 6, GAP = 2;
const CELL = PITCH - GAP;                    // 4 × 4 cell inside each 6 px block
const W = COLS * PITCH, H = ROWS * PITCH;    // 720 × 960
const PITCH_PLATE = 15;                      // the plate's block pitch
const FRAMES = 40;
const LOOP = 16.0;                           // seconds per slow pass of the pulse through the net

// the plate is 1800 × 2400; the canvas maps it to 720 × 960
const SX = W / 1800, SY = H / 2400;

// 깊은 물 — 검은 남청에서 검은 비취빛까지
const WATER = [
  [2, 3, 6], [3, 5, 10], [4, 8, 15], [5, 12, 21], [7, 17, 28], [10, 23, 37],
  [14, 30, 46], [20, 39, 57], [27, 49, 69], [36, 61, 82], [48, 76, 97],
];
// 결절과 실의 빛 — 깊은 남청에서 검은 비취, 맑은 비취, 청백, 가장 밝은 자리의 진주빛까지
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

// 스물일곱 번째의 세 고리 가족 — 이제 거의 희미한 윤곽만 남았다 (sample_28.py 와 같은 값)
const CENTERS = [
  { n: "a", cx: 735, cy: 1150, lam: 44.0, ph: 0.18, th0: 0.9, kap: 0.0021, wob: 3.2, wk: 3, wp: 0.6, gain: 1.00 },
  { n: "b", cx: 1060, cy: 1375, lam: 47.0, ph: 0.62, th0: 2.7, kap: -0.0019, wob: 2.6, wk: 4, wp: 1.9, gain: 0.96 },
  { n: "c", cx: 865, cy: 1545, lam: 50.2, ph: 0.90, th0: 4.4, kap: 0.0017, wob: 3.0, wk: 5, wp: 3.1, gain: 0.90 },
];
const NCEN = CENTERS.length;
const PROFILE_P = 7.5, SOFT_P = 2.0;
const GHOST_RING = 0.17, GHOST_SOFT = 0.10, GHOST_KEEP = 0.09;
const MAX_NODES = 44, NODE_MIN_D = 150.0;
const WARM_COUNT = 7;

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
function ringF(cen, x, y) {
  const [r, th] = ringGeom(cen, x, y);
  const a = ringAmp(cen, r, th);
  const c = 0.5 + 0.5 * Math.cos(2 * Math.PI * (r / cen.lam + cen.ph));
  const cc = Math.max(c, 0);
  return [a * Math.pow(cc, PROFILE_P), a * Math.pow(cc, SOFT_P)];
}
function nodeField(x, y) {
  const a = ringF(CENTERS[0], x, y)[0];
  const b = ringF(CENTERS[1], x, y)[0];
  const c = ringF(CENTERS[2], x, y)[0];
  return a * b + b * c + a * c + 1.2 * a * b * c;
}
function nodeStrength(v) { return clamp((v - 0.34) / 0.62, 0.15, 1.0); }

export class Nodescooled {
  constructor({ anisotropy = 4, seed = 2812 } = {}) {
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
    this.tcell = new Float32Array(NC);      // light of the threads folded into the cells
    this.ncell = new Float32Array(NC);      // light of the nodes and their glow
    this.warm = new Float32Array(NC);       // residual warmth at the largest nodes
    this.n1 = new Float32Array(NC);
    this.n2 = new Float32Array(NC);
    this.n3 = new Float32Array(NC);
    const nrnd = mulberry32(seed + 5);
    for (let q = 0; q < NC; q++) { this.n1[q] = nrnd(); this.n2[q] = nrnd(); this.n3[q] = nrnd(); }

    // ---------------------------------------------------------- ring fields at cell centres
    const cxArr = new Float32Array(NC), cyArr = new Float32Array(NC);
    for (let j = 0; j < ROWS; j++) {
      const yc = (j + 0.5) * PITCH_PLATE;
      for (let i = 0; i < COLS; i++) {
        const xc = (i + 0.5) * PITCH_PLATE;
        const q = j * COLS + i;
        cxArr[q] = xc; cyArr[q] = yc;
        const [fa, sa] = ringF(CENTERS[0], xc, yc);
        const [fb, sb] = ringF(CENTERS[1], xc, yc);
        const [fc, sc] = ringF(CENTERS[2], xc, yc);
        this.f0[q] = fa; this.f1[q] = fb; this.f2[q] = fc;
        this.s0[q] = sa; this.s1[q] = sb; this.s2[q] = sc;
        const ax = Math.abs(xc - 900.0) / 900.0;
        this.depth[q] = 0.034 + 0.022 * Math.exp(-Math.pow((yc - 1330.0) / 950.0, 2)) * (1.0 - 0.35 * clamp(ax, 0.0, 1.0));
        this.band[q] = 0.86 + 0.14 * Math.sin(2 * Math.PI * (yc + 24 * Math.sin(2 * Math.PI * xc / 620.0 + 0.4)) / 112.0 + 0.7);
      }
    }

    // ---------------------------------------------------------- the nodes — where the rings overlapped most strongly
    this.nodes = this._findNodes(cxArr, cyArr);
    this.warmSet = new Set();
    for (let i = 0; i < Math.min(WARM_COUNT, this.nodes.length); i++) this.warmSet.add(i);
    this.edges = this._buildEdges(seed + 40);

    // continuous thread field folded into the cells (for particles and the lattice)
    this._threadsToCells(seed + 700);

    for (let q = 0; q < NC; q++) {
      let nc = 0;
      for (const nd of this.nodes) {
        const sx = 34.0 + 16.0 * nd.s, sy = sx;
        nc += nd.s * Math.exp(-Math.pow((cxArr[q] - nd.x) / sx, 2) - Math.pow((cyArr[q] - nd.y) / sy, 2));
      }
      this.ncell[q] = Math.min(1.35, nc);
      let wm = 0;
      for (const idx of this.warmSet) {
        const nd = this.nodes[idx];
        const r = 46.0 + 20.0 * nd.s;
        wm += nd.s * Math.exp(-Math.pow((cxArr[q] - nd.x) / r, 2) - Math.pow((cyArr[q] - nd.y) / r, 2));
      }
      this.warm[q] = Math.min(1.0, wm);
    }

    // each cell opens outward from the node nearest to it
    for (let q = 0; q < NC; q++) {
      const xc = cxArr[q], yc = cyArr[q];
      let best = 1e9, bi = 0;
      for (let k = 0; k < this.nodes.length; k++) {
        const nd = this.nodes[k];
        const d = Math.hypot(xc - nd.x, yc - nd.y) - 30.0 * nd.s;
        if (d < best) { best = d; bi = k; }
      }
      const nd = this.nodes[bi];
      const dx = xc - nd.x, dy = yc - nd.y, nn = Math.hypot(dx, dy) + 1e-6;
      this.dirX[q] = dx / nn; this.dirY[q] = dy / nn;
    }

    // precompute each cell's total light
    this.baseG = new Float32Array(NC);
    for (let q = 0; q < NC; q++) {
      const Fring = (this.f0[q] + this.f1[q] + this.f2[q]) * GHOST_RING;
      const Sring = (this.s0[q] + this.s1[q] + this.s2[q]) * GHOST_SOFT;
      const total = 0.32 * Fring + 0.12 * Sring + 1.00 * this.tcell[q] + 0.46 * this.ncell[q] + this.depth[q] + 0.010;
      this.baseG[q] = soft(total) * this.band[q];
    }
    // residual warmth folded into the grid at cell level
    this.Wr = new Float32Array(NC); this.Wg = new Float32Array(NC); this.Wb = new Float32Array(NC);
    for (let q = 0; q < NC; q++) {
      const wm = Math.pow(clamp(this.warm[q], 0, 1), 1.6);
      this.Wr[q] = wm * 40; this.Wg[q] = wm * 27; this.Wb[q] = wm * 11;
    }

    // ---------------------------------------------------------- static layers in plate space
    this.ghostLayer = this._ghostLayer(seed + 500);       // the receding rings — faint outlines
    this.threadLayer = this._threadLayer(seed + 701);     // hair-fine threads between the nodes
    this.nodeLayer = this._nodeLayer(seed + 888);         // pearl nodes and the cooling amber
    this.particleLayer = this._particleLayer(seed + 303); // fine particles in the dark water
    this.grainLayer = this._grainLayer(seed + 555);       // the deep water's own hair-fine grain

    this.lastK = -1;
    this.frames = FRAMES;
    this.advance(0);
    this.paint(0);
  }

  /* ------------------------------------------------------------ the nodes */

  _findNodes(cxArr, cyArr) {
    // the crisp ring profile is too narrow to sample on the 15 px cell grid, so the crossings
    // are searched on the continuous field around the cells where the soft fields of all
    // three ring families meet — the same nodes as the still plate
    const peaks = [];
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const q = j * COLS + i;
        if (Math.min(this.s0[q], this.s1[q], this.s2[q]) <= 0.10) continue;
        const cx = (i + 0.5) * PITCH_PLATE, cy = (j + 0.5) * PITCH_PLATE;
        let bx = cx, by = cy, bv = nodeField(cx, cy);
        for (let yy = -10; yy <= 10; yy += 2.5) {
          for (let xx = -10; xx <= 10; xx += 2.5) {
            const px = cx + xx, py = cy + yy;
            const pv = nodeField(px, py);
            if (pv > bv) { bv = pv; bx = px; by = py; }
          }
        }
        // hill-climb to the peak, then halve the step when it settles
        let step = 1.5;
        for (let it = 0; it < 8; it++) {
          let moved = false;
          for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
            const pv = nodeField(bx + dx, by + dy);
            if (pv > bv) { bv = pv; bx += dx; by += dy; moved = true; }
          }
          if (!moved) step *= 0.5;
        }
        if (bv > 0.40) peaks.push([bv, bx, by]);
      }
    }
    peaks.sort((a, b) => b[0] - a[0]);
    const chosen = [];
    for (const p of peaks) {
      if (chosen.length >= MAX_NODES) break;
      if (chosen.some((c) => Math.hypot(c.x - p[1], c.y - p[2]) < NODE_MIN_D)) continue;
      chosen.push({ x: p[1], y: p[2], v: p[0], s: nodeStrength(p[0]) });
    }
    return chosen;
  }

  _buildEdges(sseed) {
    const rng = mulberry32(sseed);
    const P = this.nodes;
    const N = P.length;
    const D = [];
    for (let i = 0; i < N; i++) {
      D.push(new Float32Array(N));
      for (let j = 0; j < N; j++) {
        D[i][j] = i === j ? 1e9 : Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y);
      }
    }
    const map = new Map();
    // relative neighbourhood graph — no other node is closer to both ends than the edge itself
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        const d = D[i][j];
        let m = 1e9;
        for (let k = 0; k < N; k++) {
          const mk = Math.max(D[i][k], D[j][k]);
          if (mk < m) m = mk;
        }
        if (m >= d - 1e-6) map.set(i * 1000 + j, { i, j, d, nn: false });
      }
    }
    // every node keeps its nearest thread
    const nnKeys = new Set();
    for (let i = 0; i < N; i++) {
      let j = 0, bd = 1e9;
      for (let k = 0; k < N; k++) if (D[i][k] < bd) { bd = D[i][k]; j = k; }
      const key = Math.min(i, j) * 1000 + Math.max(i, j);
      nnKeys.add(key);
      if (!map.has(key)) map.set(key, { i: Math.min(i, j), j: Math.max(i, j), d: bd, nn: true });
      else map.get(key).nn = true;
    }
    // leave some of the longest non-nearest RNG threads out so the net stays airy and quiet
    const longOnes = [...map.values()].filter((e) => e.d > 380.0 && !e.nn).sort((a, b) => b.d - a.d);
    const keepLong = 14;
    for (let n = keepLong; n < longOnes.length; n++) {
      if (rng() < 0.32) map.delete(longOnes[n].i * 1000 + longOnes[n].j);
    }
    // a few longer constellation chords — second and third neighbours that cross the mesh
    for (let i = 0; i < N; i++) {
      const order = Array.from({ length: N }, (_, k) => k).sort((a, b) => D[i][a] - D[i][b]);
      if (rng() < 0.72) {
        const j = order[1];
        if (D[i][j] < 640.0) {
          const key = Math.min(i, j) * 1000 + Math.max(i, j);
          if (!map.has(key)) map.set(key, { i: Math.min(i, j), j: Math.max(i, j), d: D[i][j], nn: false });
        }
      }
      if (rng() < 0.16) {
        const j = order[2];
        if (D[i][j] < 780.0) {
          const key = Math.min(i, j) * 1000 + Math.max(i, j);
          if (!map.has(key)) map.set(key, { i: Math.min(i, j), j: Math.max(i, j), d: D[i][j], nn: false });
        }
      }
    }
    // curve each thread slightly: a bow and a slow ripple, taut but bent by the water
    const edges = [...map.values()].sort((a, b) => a.d - b.d);
    for (const e of edges) {
      const p0 = P[e.i], p1 = P[e.j], L = e.d;
      const tx = (p1.x - p0.x) / L, ty = (p1.y - p0.y) / L;
      e.nx = -ty; e.ny = tx;
      e.bow = (rng() * 2 - 1) * L * 0.055;
      e.lam1 = 170 + rng() * 160; e.ph1 = rng() * 6.2832; e.a1 = L * (0.006 + rng() * 0.010);
      e.lam2 = 70 + rng() * 50; e.ph2 = rng() * 6.2832; e.a2 = 0.4 + rng() * 1.0;
      e.base = (0.36 + rng() * 0.60) * (0.78 + 0.22 * Math.min(1.0, L / 420.0));
      const rr = rng();
      e.col = rr < 0.42 ? "j" : rr < 0.76 ? "c" : "w";
      e.n = Math.max(24, Math.floor(L / 1.0) + 1);
      e.phase = rng();
      e.dew = rng() < 0.55 ? (1 + Math.floor(rng() * 2)) : 0;
      e.dewU = [rng() * 0.76 + 0.12, rng() * 0.76 + 0.12];
    }
    return edges;
  }

  _edgePoint(e, u) {
    const p0 = this.nodes[e.i], p1 = this.nodes[e.j], L = e.d;
    const off = e.bow * 4.0 * u * (1.0 - u)
      + e.a1 * Math.sin(2 * Math.PI * (u * L / e.lam1 + e.ph1))
      + e.a2 * Math.sin(2 * Math.PI * (u * L / e.lam2 + e.ph2)) * Math.sin(Math.PI * u);
    return [p0.x + (p1.x - p0.x) * u + e.nx * off, p0.y + (p1.y - p0.y) * u + e.ny * off];
  }

  _threadsToCells(sseed) {
    // rasterise the thread curves to get each cell's thread light, in the same units
    // as the plate's cell field (clip(mean / 0.26, 0, 1.25))
    const acc = new Float32Array(COLS * ROWS);
    for (const e of this.edges) {
      const n = Math.max(24, Math.floor(e.d / 2.5));
      for (let k = 0; k <= n; k++) {
        const [x, y] = this._edgePoint(e, k / n);
        const i = clamp(Math.floor(x / PITCH_PLATE), 0, COLS - 1);
        const j = clamp(Math.floor(y / PITCH_PLATE), 0, ROWS - 1);
        acc[j * COLS + i] += e.base * 0.130;
      }
    }
    // a little spread to the neighbouring cells so the light sits on the grid softly
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        let s = acc[j * COLS + i] * 1.0;
        if (i > 0) s += acc[j * COLS + i - 1] * 0.15;
        if (i < COLS - 1) s += acc[j * COLS + i + 1] * 0.15;
        if (j > 0) s += acc[(j - 1) * COLS + i] * 0.15;
        if (j < ROWS - 1) s += acc[(j + 1) * COLS + i] * 0.15;
        this.tcell[j * COLS + i] = Math.min(1.25, s);
      }
    }
  }

  /* ------------------------------------------------------------ static layers */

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

  _ghostLayer(sseed) {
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
          if (e > GHOST_KEEP) any = true;
        }
        if (!any) continue;
        const rr = rng();
        let rgb;
        if (ci === 0) rgb = rr < 0.82 ? "78,204,168" : "152,216,238";
        else if (ci === 1) rgb = rr < 0.74 ? "152,216,238" : "78,204,168";
        else rgb = rr < 0.62 ? "78,204,168" : "152,216,238";
        const chunk = Math.max(6, Math.floor(n / 64));
        for (const [lw, k2] of [[5.0, 0.30], [1.7, 1.0]]) {
          g.lineWidth = lw;
          for (let a = 0; a < n; a += chunk) {
            const b = Math.min(n, a + chunk + 1);
            let em = 0;
            for (let t = a; t < b; t++) if (es[t] > em) em = es[t];
            if (em <= GHOST_KEEP) continue;
            const alpha = Math.min(0.22, em * 0.21 * k2);
            g.strokeStyle = `rgba(${rgb},${alpha.toFixed(3)})`;
            g.beginPath();
            g.moveTo(xs[a], ys[a]);
            for (let t = a + 1; t < b; t++) g.lineTo(xs[t], ys[t]);
            g.stroke();
          }
        }
      }
    }
    return cv;
  }

  _threadLayer(sseed) {
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";
    const rng = mulberry32(sseed);
    const COL = {
      j: "72,208,172", c: "158,222,244", w: "255,236,202",
    };
    for (const e of this.edges) {
      const n = e.n;
      const xs = new Float64Array(n), ys = new Float64Array(n);
      for (let k = 0; k < n; k++) {
        const [x, y] = this._edgePoint(e, k / n);
        xs[k] = x; ys[k] = y;
      }
      const rgb = COL[e.col];
      // soft halo then the hair-fine core
      for (const [lw, k2] of [[3.6, 0.22], [1.35, 1.0]]) {
        g.lineWidth = lw;
        for (let a = 0; a < n - 1; a += 6) {
          const b = Math.min(n - 1, a + 7);
          const u = (a + 0.5) / (n - 1);
          const env = 0.80 + 0.20 * Math.pow(Math.cos(2 * Math.PI * (u - 0.5)), 2);
          const alpha = Math.min(0.86, e.base * env * 0.86 * k2);
          g.strokeStyle = `rgba(${rgb},${alpha.toFixed(3)})`;
          g.beginPath();
          g.moveTo(xs[a], ys[a]);
          for (let k = a + 1; k <= b; k++) g.lineTo(xs[k], ys[k]);
          g.stroke();
        }
      }
      // a few tiny beads of dew along the thread
      for (let d = 0; d < e.dew; d++) {
        const u = e.dewU[d % 2];
        const p = this._edgePoint(e, u);
        this._glow(g, p[0], p[1], 4.5, "250,238,214", 0.20);
        this._bead(g, p[0], p[1], 1.2, `rgba(250,238,214,${(0.35 + rng() * 0.3).toFixed(3)})`);
      }
    }
    return cv;
  }

  _nodeLayer(sseed) {
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";
    const rng = mulberry32(sseed);
    for (let idx = 0; idx < this.nodes.length; idx++) {
      const nd = this.nodes[idx];
      const s = nd.s;
      const warm = this.warmSet.has(idx);
      // cold pearl glow
      this._glow(g, nd.x, nd.y, 14 + 22 * s, "244,240,224", 0.08 + 0.20 * s);
      this._glow(g, nd.x, nd.y, 5.5 + 6.5 * s, "250,244,228", 0.12 + 0.30 * s);
      // the cooling amber warmth — only at the few largest nodes
      if (warm) {
        this._glow(g, nd.x, nd.y, 20 + 26 * s, "255,204,136", 0.05 + 0.14 * s);
        this._glow(g, nd.x, nd.y, 7 + 8 * s, "255,216,164", 0.07 + 0.18 * s);
      }
      // the pearl at the node
      this._bead(g, nd.x, nd.y, 1.6 + 1.5 * s, `rgba(252,246,232,${Math.min(0.92, 0.55 + 0.35 * s).toFixed(3)})`);
      // fine specks around it
      const ndots = Math.round(4 + 8 * s);
      for (let n = 0; n < ndots; n++) {
        const x = nd.x + gauss(rng) * (3.2 + 3.6 * s);
        const y = nd.y + gauss(rng) * (3.2 + 3.6 * s);
        if (x < 4 || x > 1796 || y < 4 || y > 2396) continue;
        const w = (0.14 + 0.30 * rng()) * (0.45 + 0.55 * s);
        if (warm && rng() < 0.38) this._bead(g, x, y, 0.9 + rng() * 0.9, `rgba(255,208,148,${Math.min(0.8, w).toFixed(3)})`);
        else this._bead(g, x, y, 0.9 + rng() * 0.9, `rgba(250,240,224,${Math.min(0.8, w).toFixed(3)})`);
      }
    }
    return cv;
  }

  _densAt(x, y) {
    const i = clamp(Math.floor(x / PITCH_PLATE), 0, COLS - 1);
    const j = clamp(Math.floor(y / PITCH_PLATE), 0, ROWS - 1);
    const q = j * COLS + i;
    return this.tcell[q] + 0.55 * this.ncell[q];
  }

  _particleLayer(sseed) {
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";
    const pr = mulberry32(sseed);
    let placed = 0, tries = 0;
    while (placed < 560 && tries < 120000) {
      tries++;
      const x = 4 + pr() * 1792, y = 4 + pr() * 2392;
      const fv = this._densAt(x, y);
      if (pr() < (fv * 0.60 + 0.038)) {
        const w = (0.15 + 0.34 * pr()) * (0.42 + 0.55 * Math.min(1.0, fv + 0.2));
        const c = pr();
        let col;
        if (c < 0.26) col = `rgba(250,240,222,${Math.min(0.85, w * 1.05).toFixed(3)})`;
        else if (c < 0.68) col = `rgba(170,222,244,${Math.min(0.85, w).toFixed(3)})`;
        else col = `rgba(80,206,170,${Math.min(0.85, w * 0.9).toFixed(3)})`;
        this._bead(g, x, y, 0.8 + pr() * 0.9, col);
        placed++;
      }
    }
    /* a few larger soft pearls — rare */
    for (let n = 0; n < 8; n++) {
      for (let t = 0; t < 80; t++) {
        const x = 10 + pr() * 1780, y = 10 + pr() * 2380;
        const fv = this._densAt(x, y);
        if (pr() < fv * 0.55 + 0.05) {
          const w = (0.10 + 0.22 * pr()) * (0.4 + 0.6 * Math.min(1.0, fv + 0.2));
          const cc = pr();
          const col = cc < 0.42 ? `rgba(250,240,222,${w.toFixed(3)})`
            : cc < 0.82 ? `rgba(170,222,244,${(w * 0.9).toFixed(3)})`
              : `rgba(80,206,170,${(w * 0.9).toFixed(3)})`;
          this._glow(g, x, y, 8 + pr() * 5, "190,226,238", 0.09 + 0.11 * pr());
          this._bead(g, x, y, 2.2 + pr() * 1.3, col);
          break;
        }
      }
    }
    /* dust in the dark */
    for (let n = 0; n < 130; n++) {
      const x = 4 + pr() * 1792, y = 4 + pr() * 2392;
      const fv = this._densAt(x, y);
      if (pr() < 0.62 + fv) continue;
      const w = 0.07 + 0.19 * pr();
      const c = pr();
      const col = c < 0.45 ? `rgba(170,222,244,${w.toFixed(3)})` : c < 0.80 ? `rgba(80,206,170,${(w * 0.9).toFixed(3)})` : `rgba(250,240,222,${(w * 0.8).toFixed(3)})`;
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
      const peak = 0.045 + rng() * 0.060;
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
        const gv = this.baseG[q] + 0.04;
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
    const t = (k % FRAMES) / FRAMES;
    const tau = 2 * Math.PI * t;
    const d = this.img.data;
    const NC = COLS * ROWS;
    const G = this._g || (this._g = new Float32Array(NC));
    const gapT = this._gapT || (this._gapT = new Float32Array(NC));
    const gapL = this._gapL || (this._gapL = new Float32Array(NC));
    const baseG = this.baseG;

    for (let q = 0; q < NC; q++) {
      const breathe = 0.94 + 0.06 * Math.sin(tau + (q % 17) * 0.37);
      G[q] = baseG[q] * breathe;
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
    const Wr = this.Wr, Wg = this.Wg, Wb = this.Wb;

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
          const c = lift(0.34 + 2.5 * Math.min(1.15, gt));
          for (let py = by; py < by + GAP; py++) {
            for (let px = bx; px < bx + PITCH; px++) {
              const o = (py * W + px) * 4;
              d[o] = Math.min(255, c[0] + wr); d[o + 1] = Math.min(255, c[1] + wg); d[o + 2] = Math.min(255, c[2] + wb); d[o + 3] = 255;
            }
          }
        }
        if (gl > 0.05) {
          const c = lift(0.34 + 2.5 * Math.min(1.15, gl));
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
          const baseLv = water(0.42 + 0.42 * a2n);
          const topLv = water(0.58 + 0.35 * a1n);
          const sideLv = water(1.05 + 0.55 * a2n);
          const botLv = water(1.40 + 0.85 * a1n + 0.40 * Math.sin(2 * Math.PI * j / 7.0 + 1.3 * Math.sin(2 * Math.PI * i / 11.0)));
          const grainLv = water(1.12 + 0.80 * a1n);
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
          // -------------------------------------------- 결절과 실이 지나간 칸 — 가장 가까운 결절에서 바깥으로 빛이 차오른다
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
    ctx.globalAlpha = 0.62 + 0.16 * Math.sin(2 * Math.PI * (t + 0.10));
    ctx.drawImage(this.ghostLayer, 0, 0);
    ctx.globalAlpha = 0.80 + 0.16 * Math.sin(2 * Math.PI * (t + 0.25));
    ctx.drawImage(this.threadLayer, 0, 0);
    ctx.globalAlpha = 0.66 + 0.24 * Math.sin(2 * Math.PI * (t + 0.45));
    ctx.drawImage(this.particleLayer, 0, 0);
    ctx.globalAlpha = 0.80 + 0.18 * Math.sin(2 * Math.PI * (t + 0.60));
    ctx.drawImage(this.nodeLayer, 0, 0);

    // a slow pulse of light travels from node to node along the threads; the nodes breathe
    ctx.setTransform(SX, 0, 0, SY, 0, 0);
    ctx.lineCap = "round";
    const COL = { j: "120,224,190", c: "186,232,250", w: "255,242,214" };
    for (const e of this.edges) {
      const u = ((t + e.phase) % 1.0 + 1.0) % 1.0;
      const [px, py] = this._edgePoint(e, u);
      const fade = Math.sin(Math.PI * u);
      const a = Math.min(0.9, (0.30 + 0.45 * fade) * (0.4 + 0.6 * e.base));
      // short trail behind the bead, along the curve
      const tail = 0.10;
      const rgb = COL[e.col];
      ctx.strokeStyle = `rgba(${rgb},${(a * 0.55).toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      const u0 = Math.max(0, u - tail);
      const [x0, y0] = this._edgePoint(e, u0);
      ctx.moveTo(x0, y0);
      for (let s = 1; s <= 5; s++) {
        const uu = u0 + (u - u0) * (s / 5);
        const [xx, yy] = this._edgePoint(e, uu);
        ctx.lineTo(xx, yy);
      }
      ctx.stroke();
      this._glow(ctx, px, py, 10, rgb, a * 0.55);
      this._glow(ctx, px, py, 4, "250,246,232", a * 0.8);
    }
    for (let idx = 0; idx < this.nodes.length; idx++) {
      const nd = this.nodes[idx];
      const ph = 0.5 + 0.5 * Math.sin(tau + idx * 0.77);
      const s = nd.s;
      this._glow(ctx, nd.x, nd.y, 8 + 12 * s, this.warmSet.has(idx) ? "255,212,150" : "240,244,236", 0.05 + 0.10 * ph * s + 0.04);
    }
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
