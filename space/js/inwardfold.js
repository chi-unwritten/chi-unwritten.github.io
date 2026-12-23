/* ==========================================================================
   Where the Light Folded Into Itself (빛이 제 안에 접힌 자리), 2026 — CHI
   Live floor field for Room XXXVI of the 3D gallery. The same field as the
   still plate (code/sample_30.py). The folded constellation of the
   twenty-ninth turns inward once more: the same nodes, threads and closed
   faces narrow toward their centre in ten layers, each layer turned a
   little as it folds in, and every face folds its outer side toward the
   middle. Light thickens as the layers stack while the outer rim closes
   quietly into the dark, and a pearl and pale amber warmth condenses deep
   in the centre into one quiet core — a room of light folded into itself.
   Each cell of the lattice fills from the outside toward the centre. As
   you stand in the room the layers breathe, a ring of light travels inward
   from the outer layer to the centre and gathers there, and the nodes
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
const LOOP = 20.0;                           // seconds per slow inward pass of light

// the plate is 1800 × 2400; the canvas maps it to 720 × 960
const SX = W / 1800, SY = H / 2400;

// 깊은 물 — 검은 남청에서 검은 비취빛까지
const WATER = [
  [2, 3, 6], [3, 5, 10], [4, 8, 15], [5, 12, 21], [7, 17, 28], [10, 23, 37],
  [14, 30, 46], [20, 39, 57], [27, 49, 69], [36, 61, 82], [48, 76, 97],
];
// 결절·실·막의 빛 — 깊은 남청에서 검은 비취, 맑은 비취, 청백, 가장 밝은 자리의 진주빛까지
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

// 스물일곱 번째의 세 고리 가족 — 이제 더 깊이 물러나 거의 보이지 않는다 (sample_30.py 와 같은 값)
const CENTERS = [
  { n: "a", cx: 735, cy: 1150, lam: 44.0, ph: 0.18, th0: 0.9, kap: 0.0021, wob: 3.2, wk: 3, wp: 0.6, gain: 1.00 },
  { n: "b", cx: 1060, cy: 1375, lam: 47.0, ph: 0.62, th0: 2.7, kap: -0.0019, wob: 2.6, wk: 4, wp: 1.9, gain: 0.96 },
  { n: "c", cx: 865, cy: 1545, lam: 50.2, ph: 0.90, th0: 4.4, kap: 0.0017, wob: 3.0, wk: 5, wp: 3.1, gain: 0.90 },
];
const NCEN = CENTERS.length;
const PROFILE_P = 7.5, SOFT_P = 2.0;
const GHOST_RING = 0.060, GHOST_SOFT = 0.040, GHOST_KEEP = 0.10;
const MAX_NODES = 44, NODE_MIN_D = 150.0;
const MAX_FACE_EDGE = 480.0, MIN_FACE_AREA = 3000.0, MERGE_P = 0.44;

// 스물아홉 번째의 망이 접혀 들어오는 중심 — 그 망의 면 무게중심
const CENTER = [1080, 1189];
// 안쪽을 향해 겹겹이 접혀 들어오는 열 겹
const LAYER_SCALES = [1.000, 0.862, 0.743, 0.640, 0.551, 0.475, 0.409, 0.352, 0.303, 0.261];
const LAYER_ROTS = [0.0, 4.6, 9.2, 13.8, 18.4, 23.0, 27.6, 32.2, 36.8, 41.4];
const NL = LAYER_SCALES.length;

// membrane colours, as they are added onto the plate
const MEM_COL = {
  j: "70,204,170",
  c: "152,214,238",
  w: "250,230,198",
  a: "255,206,146",
};
const CREASE_COL = "242,248,236";
const THREAD_COL = { j: "72,208,172", c: "158,222,244", w: "255,236,202" };
const NODE_COL = { pearl: "244,240,224", amber: "255,204,136" };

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

/* ------------------------------------------------------------ ring field */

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

/* ------------------------------------------------------------ polygon helpers */

function polyArea(poly) {
  let a = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const p = poly[i], q = poly[(i + 1) % n];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return 0.5 * a;
}
function ccw(poly) { return polyArea(poly) > 0 ? poly.slice() : poly.slice().reverse(); }

function clipHalfplane(poly, ax, ay, nx, ny) {
  const out = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const p = poly[i], q = poly[(i + 1) % n];
    const dp = (p[0] - ax) * nx + (p[1] - ay) * ny;
    const dq = (q[0] - ax) * nx + (q[1] - ay) * ny;
    if (dp >= 0) out.push(p);
    if ((dp >= 0) !== (dq >= 0)) {
      const t = dp / (dp - dq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}
function clipConvex(subject, convex) {
  const cv = ccw(convex);
  let poly = subject.slice();
  const n = cv.length;
  for (let i = 0; i < n; i++) {
    const a = cv[i], b = cv[(i + 1) % n];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    poly = clipHalfplane(poly, a[0], a[1], -ey, ex);
    if (poly.length < 3) return [];
  }
  return poly;
}
function reflectPt(p, a, dx, dy) {
  const vx = p[0] - a[0], vy = p[1] - a[1];
  const t = vx * dx + vy * dy;
  return [a[0] + 2 * t * dx - vx, a[1] + 2 * t * dy - vy];
}
function linePolyHits(poly, a, dx, dy) {
  const hits = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const p = poly[i], q = poly[(i + 1) % n];
    const ex = q[0] - p[0], ey = q[1] - p[1];
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / den;
    const u = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / den;
    if (u >= -1e-6 && u <= 1.0 + 1e-6) hits.push([a[0] + dx * t, a[1] + dy * t]);
  }
  return hits;
}
function quadOk(poly) {
  let sgn = 0;
  for (let i = 0; i < 4; i++) {
    const a = poly[i], b = poly[(i + 1) % 4], c = poly[(i + 2) % 4];
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cr) < 1e-6) return false;
    const s = cr > 0 ? 1 : -1;
    if (sgn === 0) sgn = s;
    else if (s !== sgn) return false;
  }
  return true;
}
function centroid(poly) {
  let x = 0, y = 0;
  for (const p of poly) { x += p[0]; y += p[1]; }
  return [x / poly.length, y / poly.length];
}
function ptInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

function delaunay(pts) {
  const n = pts.length;
  let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
  for (const p of pts) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); }
  const dd = Math.max(maxx - minx, maxy - miny) * 20.0;
  const mx = (minx + maxx) * 0.5, my = (miny + maxy) * 0.5;
  const allp = pts.concat([[mx - dd, my - dd], [mx + dd, my - dd], [mx, my + dd]]);
  let tris = [[n, n + 1, n + 2]];
  function circum(t) {
    const [ax, ay] = allp[t[0]], [bx, by] = allp[t[1]], [cx, cy] = allp[t[2]];
    const D = 2.0 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
    if (Math.abs(D) < 1e-12) return [(ax + bx + cx) / 3, (ay + by + cy) / 3, 1e18];
    const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / D;
    const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / D;
    return [ux, uy, (ax - ux) ** 2 + (ay - uy) ** 2];
  }
  for (let i = 0; i < n; i++) {
    const [px, py] = pts[i];
    const bad = [], keep = [];
    for (const t of tris) {
      const [ux, uy, r2] = circum(t);
      if ((px - ux) ** 2 + (py - uy) ** 2 < r2 - 1e-9) bad.push(t);
      else keep.push(t);
    }
    const edgeSet = new Set();
    for (const t of bad) {
      for (const [a, b] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) {
        const k = a < b ? a * 10000 + b : b * 10000 + a;
        if (edgeSet.has(k)) edgeSet.delete(k);
        else edgeSet.add(k);
      }
    }
    for (const k of edgeSet) keep.push([Math.floor(k / 10000), k % 10000, i]);
    tris = keep;
  }
  return tris.filter((t) => Math.max(t[0], t[1], t[2]) < n);
}

export class Inwardfold {
  constructor({ anisotropy = 4, seed = 29 } = {}) {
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
    this.tcell = new Float32Array(NC);
    this.mcell = new Float32Array(NC);
    this.ncell = new Float32Array(NC);
    this.cellC = new Float32Array(NC);
    this.warm = new Float32Array(NC);
    this.n1 = new Float32Array(NC);
    this.n2 = new Float32Array(NC);
    this.n3 = new Float32Array(NC);
    const nrnd = mulberry32(seed + 5);
    for (let q = 0; q < NC; q++) { this.n1[q] = nrnd(); this.n2[q] = nrnd(); this.n3[q] = nrnd(); }

    // ---------------------------------------------------------- ring fields at cell centres
    this.cxArr = new Float32Array(NC);
    this.cyArr = new Float32Array(NC);
    for (let j = 0; j < ROWS; j++) {
      const yc = (j + 0.5) * PITCH_PLATE;
      for (let i = 0; i < COLS; i++) {
        const xc = (i + 0.5) * PITCH_PLATE;
        const q = j * COLS + i;
        this.cxArr[q] = xc; this.cyArr[q] = yc;
        const [fa, sa] = ringF(CENTERS[0], xc, yc);
        const [fb, sb] = ringF(CENTERS[1], xc, yc);
        const [fc, sc] = ringF(CENTERS[2], xc, yc);
        this.f0[q] = fa; this.f1[q] = fb; this.f2[q] = fc;
        this.s0[q] = sa; this.s1[q] = sb; this.s2[q] = sc;
        const ax = Math.abs(xc - 900.0) / 900.0;
        this.depth[q] = 0.030 + 0.016 * Math.exp(-Math.pow((yc - 1240.0) / 950.0, 2)) * (1.0 - 0.35 * clamp(ax, 0.0, 1.0));
        this.band[q] = 0.86 + 0.14 * Math.sin(2 * Math.PI * (yc + 24 * Math.sin(2 * Math.PI * xc / 620.0 + 0.4)) / 112.0 + 0.7);
        const rr = Math.hypot(xc - CENTER[0], yc - CENTER[1]);
        this.cellC[q] = Math.min(1.35, 0.45 * Math.exp(-Math.pow(rr / 300.0, 2)) + 0.32 * Math.exp(-Math.pow(rr / 130.0, 2)));
        this.warm[q] = Math.min(1.0, 0.85 * Math.exp(-Math.pow(rr / 250.0, 2)) + 0.55 * Math.exp(-Math.pow(rr / 110.0, 2)));
      }
    }

        this.nodes = this._findNodes();
        this.P = this.nodes.map((n) => [n.x, n.y]);

    // ---------------------------------------------------------- threads and closed faces (as in the twenty-ninth)
    this.edges = this._buildEdges(seed + 40);
    this.faces = this._buildFaces(seed + 3);
    this._addFaceEdges();

    // ---------------------------------------------------------- the ten inward-folded layers
    this.layers = [];
        this._buildLayers();
    
    // ---------------------------------------------------------- cell fields over every layer
        this._threadsToCells();
        this._membranesToCells();
        for (let q = 0; q < NC; q++) {
      let nc = 0;
      for (const ly of this.layers) {
        for (const nd of ly.nodes) {
          const s = 32.0 + 16.0 * nd.s;
          nc += (nd.s * ly.s) * Math.exp(-Math.pow((this.cxArr[q] - nd.x) / s, 2) - Math.pow((this.cyArr[q] - nd.y) / s, 2));
        }
      }
      this.ncell[q] = Math.min(1.40, nc);
      const dx = CENTER[0] - this.cxArr[q], dy = CENTER[1] - this.cyArr[q];
      const nn = Math.hypot(dx, dy) + 1e-6;
      this.dirX[q] = dx / nn; this.dirY[q] = dy / nn;
    }

    this.baseG = new Float32Array(NC);
    for (let q = 0; q < NC; q++) {
      const Fring = (this.f0[q] + this.f1[q] + this.f2[q]) * GHOST_RING;
      const Sring = (this.s0[q] + this.s1[q] + this.s2[q]) * GHOST_SOFT;
      const total = 0.18 * Fring + 0.07 * Sring + 0.58 * this.tcell[q] + 0.20 * this.ncell[q]
        + 0.17 * this.mcell[q] + 0.34 * this.cellC[q] + this.depth[q] + 0.006;
      this.baseG[q] = soft(total) * this.band[q];
    }
    this.Wr = new Float32Array(NC); this.Wg = new Float32Array(NC); this.Wb = new Float32Array(NC);
    for (let q = 0; q < NC; q++) {
      const wm = Math.pow(clamp(this.warm[q], 0, 1), 1.6);
      this.Wr[q] = wm * 26; this.Wg[q] = wm * 16; this.Wb[q] = wm * 7;
    }

    // ---------------------------------------------------------- static layers in plate space
    this.ghostLayer = this._ghostLayer(seed + 500);
    this.membraneLayer = this._membraneLayer();
    this.creaseLayer = this._creaseLayer();
    this.seamLayer = this._seamLayer();
    this.threadLayer = this._threadLayer(seed + 700);
    this.nodeLayer = this._nodeLayer(seed + 888);
    this.particleLayer = this._particleLayer(seed + 303);
    this.grainLayer = this._grainLayer(seed + 555);

    this.lastK = -1;
    this.frames = FRAMES;
    this.advance(0);
    this.paint(0);
  }

  /* ------------------------------------------------------------ the nodes */

  _findNodes() {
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

  /* ------------------------------------------------------------ the threads (as in the twenty-eighth) */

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
    const nnKeys = new Set();
    for (let i = 0; i < N; i++) {
      let j = 0, bd = 1e9;
      for (let k = 0; k < N; k++) if (D[i][k] < bd) { bd = D[i][k]; j = k; }
      const key = Math.min(i, j) * 1000 + Math.max(i, j);
      nnKeys.add(key);
      if (!map.has(key)) map.set(key, { i: Math.min(i, j), j: Math.max(i, j), d: bd, nn: true });
      else map.get(key).nn = true;
    }
    const longOnes = [...map.values()].filter((e) => e.d > 380.0 && !e.nn).sort((a, b) => b.d - a.d);
    const keepLong = 14;
    for (let n = keepLong; n < longOnes.length; n++) {
      if (rng() < 0.32) map.delete(longOnes[n].i * 1000 + longOnes[n].j);
    }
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
    const edges = [...map.values()].sort((a, b) => a.d - b.d);
    for (const e of edges) {
      const p0 = P[e.i], p1 = P[e.j], L = e.d;
      const tx = (p1.x - p0.x) / L, ty = (p1.y - p0.y) / L;
      e.nx = -ty; e.ny = tx;
      e.bow = (rng() * 2 - 1) * L * 0.055;
      e.lam1 = 170 + rng() * 160; e.ph1 = rng() * 6.2832; e.a1 = L * (0.006 + rng() * 0.010);
      e.lam2 = 70 + rng() * 50; e.ph2 = rng() * 6.2832; e.a2 = 0.4 + rng() * 1.0;
      e.base = (0.34 + rng() * 0.56) * (0.78 + 0.22 * Math.min(1.0, L / 420.0)) * 0.92;
      const rr = rng();
      e.col = rr < 0.42 ? "j" : rr < 0.76 ? "c" : "w";
      e.phase = rng();
      e.dew = rng() < 0.55 ? (1 + Math.floor(rng() * 2)) : 0;
      e.dewU = [rng() * 0.76 + 0.12, rng() * 0.76 + 0.12];
      e.key = e.i * 1000 + e.j;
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

  /* ------------------------------------------------------------ the closed faces */

  _buildFaces(sseed) {
    const P = this.P;
    const tris = delaunay(P);
    const rng = mulberry32(sseed);
    const kept = [];
    for (const t of tris) {
      const a = P[t[0]], b = P[t[1]], c = P[t[2]];
      const e = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]), Math.hypot(b[0] - c[0], b[1] - c[1]), Math.hypot(c[0] - a[0], c[1] - a[1]));
      const ar = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * 0.5;
      if (e <= MAX_FACE_EDGE && ar >= MIN_FACE_AREA) kept.push(t.slice());
    }
    const edgeToTris = new Map();
    kept.forEach((t, ti) => {
      for (const [a, b] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) {
        const key = Math.min(a, b) * 1000 + Math.max(a, b);
        if (!edgeToTris.has(key)) edgeToTris.set(key, []);
        edgeToTris.get(key).push(ti);
      }
    });
    const shared = [...edgeToTris.entries()].filter(([, v]) => v.length === 2);
    for (let i = shared.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shared[i], shared[j]] = [shared[j], shared[i]];
    }
    const used = new Array(kept.length).fill(false);
    const faces = [];
    for (const [key, [t1, t2]] of shared) {
      if (used[t1] || used[t2]) continue;
      if (rng() > MERGE_P) continue;
      const a = Math.floor(key / 1000), b = key % 1000;
      const T1 = kept[t1], T2 = kept[t2];
      const c = T1.find((x) => x !== a && x !== b);
      const d = T2.find((x) => x !== a && x !== b);
      const quad = [a, c, b, d];
      if (!quadOk(quad.map((i) => P[i]))) continue;
      used[t1] = used[t2] = true;
      faces.push({ kind: "quad", v: quad });
    }
    kept.forEach((t, ti) => {
      if (used[ti]) return;
      faces.push({ kind: "tri", v: [t[0], t[1], t[2]] });
    });
    for (const f of faces) {
      f.poly = ccw(f.v.map((i) => P[i]));
      f.area = Math.abs(polyArea(f.poly));
    }
    return faces;
  }

  _addFaceEdges() {
    const have = new Set(this.edges.map((e) => e.key));
    const rng = mulberry32(29 + 91);
    const P = this.nodes;
    for (const f of this.faces) {
      const v = f.v;
      for (let i = 0; i < v.length; i++) {
        const a = v[i], b = v[(i + 1) % v.length];
        const key = Math.min(a, b) * 1000 + Math.max(a, b);
        if (have.has(key)) continue;
        have.add(key);
        const L = Math.hypot(P[a].x - P[b].x, P[a].y - P[b].y);
        const tx = (P[b].x - P[a].x) / L, ty = (P[b].y - P[a].y) / L;
        const e = {
          i: Math.min(a, b), j: Math.max(a, b), d: L, nn: true, key,
          nx: -ty, ny: tx,
          bow: (rng() * 2 - 1) * L * 0.04,
          lam1: 170 + rng() * 160, ph1: rng() * 6.2832, a1: L * (0.004 + rng() * 0.008),
          lam2: 70 + rng() * 50, ph2: rng() * 6.2832, a2: 0.3 + rng() * 0.7,
          base: (0.34 + rng() * 0.56) * (0.78 + 0.22 * Math.min(1.0, L / 420.0)) * 0.80,
          col: ["j", "c", "w"][Math.floor(rng() * 3)],
          phase: rng(),
          dew: rng() < 0.5 ? 1 : 0,
          dewU: [rng() * 0.76 + 0.12, rng() * 0.76 + 0.12],
        };
        this.edges.push(e);
      }
    }
  }

  /* ------------------------------------------------------------ the ten layers */

  _layerNodes(li) {
    const s = LAYER_SCALES[li];
    const a = LAYER_ROTS[li] * Math.PI / 180;
    const ca = Math.cos(a), sa = Math.sin(a);
    const [cx, cy] = CENTER;
    return this.nodes.map((n) => {
      const dx = (n.x - cx) * s, dy = (n.y - cy) * s;
      return { x: cx + dx * ca - dy * sa, y: cy + dx * sa + dy * ca, v: n.v, s: n.s };
    });
  }

  _buildLayers() {
    this.foldCount = 0;
    this.foldPulses = [];
    for (let li = 0; li < NL; li++) {
      const s = LAYER_SCALES[li];
      const t = li / (NL - 1.0);
      const rng = mulberry32(5000 + li * 137 + 11);
      const nodes = this._layerNodes(li);
      const alphaMul = 0.88 - 0.46 * Math.pow(t, 1.05);
      const crMul = 0.66 + 0.26 * t;
      const threadBright = 0.30 - 0.24 * t;
      const nodeBright = 0.22 - 0.13 * t;

      const pJade = 0.56 - 0.42 * t;
      const pBlue = 0.28 - 0.04 * t;
      const pPearl = 0.16 + 0.26 * t;
      const pAmber = Math.max(0.0, 0.20 * (t - 0.30) / 0.70);

      const faces = [];
      for (const base of this.faces) {
        const poly = ccw(base.v.map((i) => [nodes[i].x, nodes[i].y]));
        const area = Math.abs(polyArea(poly));
        const areaEff = area / (s * s);
        const face = { poly, area, areaEff, skip: false, folds: [] };
        if (areaEff < 2600.0) { face.skip = true; faces.push(face); continue; }

        const rr = rng();
        face.col = rr < pJade ? "j" : rr < pJade + pBlue ? "c" : rr < pJade + pBlue + pPearl ? "w"
          : rr < pJade + pBlue + pPearl + pAmber ? "a" : "w";
        const [cx, cy] = centroid(poly);
        face.cx = cx; face.cy = cy;
        let a0 = (0.056 + rng() * 0.060) * (1.0 - 0.16 * Math.min(1.0, areaEff / 90000.0));
        a0 *= (0.85 + rng() * 0.40) * alphaMul;
        face.a0 = a0;

        const ga = rng() * 2 * Math.PI;
        const gx = Math.cos(ga), gy = Math.sin(ga);
        const rad = Math.sqrt(Math.max(1200.0 * s * s, area));
        face.gp0 = [cx - gx * rad * 0.5, cy - gy * rad * 0.5];
        face.gp1 = [cx + gx * rad * 0.5, cy + gy * rad * 0.5];

        const isSmall = areaEff < 14500.0;
        let nfold = rng() < (0.78 + 0.16 * t) ? 1 : 0;
        if (rng() < (0.30 + 0.16 * t)) nfold += 1;
        if (isSmall && rng() < 0.40) nfold = Math.max(nfold, 1);
        if (areaEff > 62000.0 && rng() < 0.5) nfold = Math.max(nfold, 1);

        for (let k = 0; k < nfold; k++) {
          let radial = rng() < 0.72;
          let aPt, dx, dy, nx, ny, flap;
          if (radial) {
            let ux = cx - CENTER[0], uy = cy - CENTER[1];
            const nn = Math.hypot(ux, uy);
            if (nn < 1.0) radial = false;
            else {
              ux /= nn; uy /= nn;
              let radF = 0;
              for (const p of poly) radF = Math.max(radF, Math.hypot(p[0] - cx, p[1] - cy));
              const off = (rng() * 0.38 - 0.12) * radF;
              aPt = [cx + ux * off, cy + uy * off];
              dx = -uy; dy = ux;
              nx = ux; ny = uy;
              flap = clipHalfplane(poly, aPt[0], aPt[1], nx, ny);
            }
          }
          if (!radial) {
            let bPt, ref;
            if (poly.length === 3) {
              const pick = Math.floor(rng() * 3);
              const A = poly[pick], B = poly[(pick + 1) % 3], C = poly[(pick + 2) % 3];
              aPt = A; bPt = [(B[0] + C[0]) * 0.5, (B[1] + C[1]) * 0.5];
              ref = rng() < 0.5 ? B : C;
            } else if (rng() < 0.74) {
              const pick = Math.floor(rng() * 2);
              const A = poly[pick], B = poly[(pick + 1) % 4], C = poly[(pick + 2) % 4], D = poly[(pick + 3) % 4];
              aPt = A; bPt = C;
              ref = rng() < 0.5 ? B : D;
            } else {
              const [A, B, C, D] = poly;
              aPt = [(A[0] + B[0]) * 0.5, (A[1] + B[1]) * 0.5];
              bPt = [(C[0] + D[0]) * 0.5, (C[1] + D[1]) * 0.5];
              ref = rng() < 0.5 ? C : A;
            }
            dx = bPt[0] - aPt[0]; dy = bPt[1] - aPt[1];
            const ln = Math.hypot(dx, dy);
            if (ln < 12.0 * Math.max(s, 0.35)) continue;
            dx /= ln; dy /= ln;
            nx = -dy; ny = dx;
            if ((ref[0] - aPt[0]) * nx + (ref[1] - aPt[1]) * ny < 0) { nx = -nx; ny = -ny; }
            flap = clipHalfplane(poly, aPt[0], aPt[1], nx, ny);
          }
          if (!flap || flap.length < 3) continue;
          const refl = flap.map((p) => reflectPt(p, aPt, dx, dy));
          const folded = clipConvex(refl, poly);
          if (folded.length < 3) continue;
          const farea = Math.abs(polyArea(folded));
          const fareaEff = farea / (s * s);
          if (fareaEff < 900.0) continue;
          const af = a0 * (1.20 + rng() * 0.60) * (0.68 + 0.42 * Math.min(1.0, fareaEff / 16000.0));
          const [fcx, fcy] = centroid(folded);
          const hits = linePolyHits(folded, aPt, dx, dy).sort((h1, h2) => (h1[0] * dx + h1[1] * dy) - (h2[0] * dx + h2[1] * dy));
          let h0 = null, h1 = null;
          if (hits.length >= 2) {
            h0 = hits[0]; h1 = hits[hits.length - 1];
            if (Math.hypot(h1[0] - h0[0], h1[1] - h0[1]) <= 6.0) { h0 = null; h1 = null; }
          }
          const streaks = [];
          const nst = 1 + Math.floor(rng() * 3);
          for (let st = 0; st < nst; st++) {
            const off = (8.0 + rng() * 26.0) * (rng() < 0.5 ? 1 : -1) * Math.max(s, 0.45);
            const ph0 = [aPt[0] - dy * off, aPt[1] + dx * off];
            const hs = linePolyHits(poly, ph0, dx, dy).sort((p, q) => (p[0] * dx + p[1] * dy) - (q[0] * dx + q[1] * dy));
            if (hs.length >= 2) {
              const s0 = hs[0], s1 = hs[hs.length - 1];
              if (Math.hypot(s1[0] - s0[0], s1[1] - s0[1]) > 10.0 * Math.max(s, 0.35)) {
                streaks.push({ s0, s1, a: (0.016 + rng() * 0.018) * crMul });
              }
            }
          }
          const creaseA = (0.13 + rng() * 0.07) * crMul;
          const creaseW = 1.6 + rng() * 0.4;
          const rimA = 0.080 * crMul;
          face.folds.push({ aPt, dx, dy, nx, ny, folded, fc: [fcx, fcy], af, h0, h1, streaks, creaseA, creaseW, rimA });
          this.foldCount++;
          if (h0 && h1) {
            const mid = [(h0[0] + h1[0]) * 0.5, (h0[1] + h1[1]) * 0.5];
            this.foldPulses.push({ a: mid, c: [fcx, fcy], col: face.col, ph: rng(), rad: Math.sqrt(farea) * 0.55 + 18 });
          }
        }
        faces.push(face);
      }

      // edges of this layer — the same threads, bowed and rippled in proportion
      const erng = mulberry32(700 + li * 53);
      const edges = [];
      for (const e of this.edges) {
        const p0 = nodes[e.i], p1 = nodes[e.j];
        const L = e.d * s;
        const tx = (p1.x - p0.x) / L, ty = (p1.y - p0.y) / L;
        const bow = (erng() * 2 - 1) * L * 0.055;
        const lam1 = (170 + erng() * 160) * Math.max(s, 0.4), ph1 = erng() * 6.2832, a1 = L * (0.006 + erng() * 0.010);
        const lam2 = (70 + erng() * 50) * Math.max(s, 0.4), ph2 = erng() * 6.2832, a2 = (0.4 + erng() * 1.0) * Math.max(s, 0.4);
        let base = (0.34 + erng() * 0.56) * (0.78 + 0.22 * Math.min(1.0, e.d / 420.0)) * 0.92 * threadBright;
        const rr = erng();
        const pw = 0.20 + 0.26 * t;
        const pc = 0.32 + 0.04 * t;
        const col = rr < Math.max(0, 1 - pw - pc) ? "j" : rr < 1 - pw ? "c" : "w";
        const n = Math.max(18, Math.floor(L / 1.0) + 1);
        const xs = new Float64Array(n), ys = new Float64Array(n);
        const nX = -ty, nY = tx;
        for (let k = 0; k < n; k++) {
          const u = k / (n - 1);
          const off = bow * 4.0 * u * (1.0 - u)
            + a1 * Math.sin(2 * Math.PI * (u * L / lam1 + ph1))
            + a2 * Math.sin(2 * Math.PI * (u * L / lam2 + ph2)) * Math.sin(Math.PI * u);
          xs[k] = p0.x + (p1.x - p0.x) * u + nX * off;
          ys[k] = p0.y + (p1.y - p0.y) * u + nY * off;
        }
        const dew = erng() < 0.5 ? 1 + Math.floor(erng() * 2) : 0;
        const dewU = [erng() * 0.76 + 0.12, erng() * 0.76 + 0.12];
        edges.push({ d: L, base, col, n, xs, ys, dew, dewU, nd: 1 + Math.floor(erng() * 2) });
      }

      // warm nodes — the thickest folds at the rim, and toward the centre every node keeps a little warmth
      const foldsByNode = new Float32Array(nodes.length);
      for (const f of faces) {
        if (f.skip) continue;
        for (const fo of f.folds) {
          if (!fo.h0 || !fo.h1) continue;
          for (const h of [fo.h0, fo.h1]) {
            for (let vi = 0; vi < nodes.length; vi++) {
              if ((nodes[vi].x - h[0]) ** 2 + (nodes[vi].y - h[1]) ** 2 < 90.0) foldsByNode[vi] += 1.0;
            }
          }
        }
      }
      const ranked = Array.from({ length: nodes.length }, (_, i) => i)
        .sort((a, b) => foldsByNode[b] - foldsByNode[a]);
      const nwarm = 4 + Math.round(5 * t);
      const warmSet = new Set(ranked.slice(0, nwarm));

      this.layers.push({
        li, s, t, nodes, faces, edges, alphaMul, crMul, threadBright, nodeBright, warmSet,
      });
    }
  }

  /* ------------------------------------------------------------ cell fields */

  _threadsToCells() {
    const acc = new Float32Array(COLS * ROWS);
    for (const ly of this.layers) {
      for (const e of ly.edges) {
        const n = Math.max(16, Math.floor(e.d / 2.5));
        for (let k = 0; k <= n; k++) {
          const u = k / n;
          const idx = Math.min(e.n - 1, Math.round(u * (e.n - 1)));
          const x = e.xs[idx], y = e.ys[idx];
          const i = clamp(Math.floor(x / PITCH_PLATE), 0, COLS - 1);
          const j = clamp(Math.floor(y / PITCH_PLATE), 0, ROWS - 1);
          acc[j * COLS + i] += e.base * 0.130;
        }
      }
    }
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        let s = acc[j * COLS + i];
        if (i > 0) s += acc[j * COLS + i - 1] * 0.15;
        if (i < COLS - 1) s += acc[j * COLS + i + 1] * 0.15;
        if (j > 0) s += acc[(j - 1) * COLS + i] * 0.15;
        if (j < ROWS - 1) s += acc[(j + 1) * COLS + i] * 0.15;
        this.tcell[j * COLS + i] = Math.min(1.30, s / 0.85);
      }
    }
  }

  _membranesToCells() {
    const acc = new Float32Array(COLS * ROWS);
    const addPoly = (poly, alpha) => {
      let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
      for (const p of poly) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); }
      const i0 = clamp(Math.floor(minx / PITCH_PLATE), 0, COLS - 1);
      const i1 = clamp(Math.floor(maxx / PITCH_PLATE), 0, COLS - 1);
      const j0 = clamp(Math.floor(miny / PITCH_PLATE), 0, ROWS - 1);
      const j1 = clamp(Math.floor(maxy / PITCH_PLATE), 0, ROWS - 1);
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          let hit = 0;
          for (let sy = 0; sy < 3; sy++) {
            for (let sx = 0; sx < 3; sx++) {
              const px = i * PITCH_PLATE + 3.5 + sx * 4.0;
              const py = j * PITCH_PLATE + 3.5 + sy * 4.0;
              if (ptInPoly(px, py, poly)) hit++;
            }
          }
          if (hit) acc[j * COLS + i] += alpha * (hit / 9);
        }
      }
    };
    for (const ly of this.layers) {
      for (const f of ly.faces) {
        if (f.skip) continue;
        addPoly(f.poly, f.a0);
        for (const fo of f.folds) addPoly(fo.folded, fo.af);
      }
    }
    for (let q = 0; q < COLS * ROWS; q++) {
      // saturating accumulation over layers
      this.mcell[q] = Math.min(1.40, (1 - Math.exp(-acc[q])) / 0.70);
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

  _pathPoly(g, poly) {
    g.beginPath();
    g.moveTo(poly[0][0], poly[0][1]);
    for (let i = 1; i < poly.length; i++) g.lineTo(poly[i][0], poly[i][1]);
    g.closePath();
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
            const alpha = Math.min(0.085, em * 0.095 * k2);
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

  _membraneLayer() {
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";
    for (const ly of this.layers) {
      for (const f of ly.faces) {
        if (f.skip) continue;
        const rgb = MEM_COL[f.col];
        const a0 = f.a0;
        // ---- base membrane: light enters from one side and fades across the face
        const grd = g.createLinearGradient(f.gp0[0], f.gp0[1], f.gp1[0], f.gp1[1]);
        grd.addColorStop(0, `rgba(${rgb},${a0.toFixed(4)})`);
        grd.addColorStop(1, `rgba(${rgb},${(a0 * 0.52).toFixed(4)})`);
        g.fillStyle = grd;
        this._pathPoly(g, f.poly);
        g.fill();
        // ---- thin rim: the edge of the membrane catches a little more light
        g.strokeStyle = `rgba(${rgb},${Math.min(0.9, a0 * 1.7).toFixed(4)})`;
        g.lineWidth = 2.0;
        this._pathPoly(g, f.poly);
        g.stroke();
        // ---- the folded flaps: inner side folded over, brightest along the crease
        for (const fo of f.folds) {
          const fg = g.createLinearGradient(fo.aPt[0], fo.aPt[1], fo.fc[0], fo.fc[1]);
          fg.addColorStop(0, `rgba(${rgb},${Math.min(0.95, fo.af * 1.18).toFixed(4)})`);
          fg.addColorStop(1, `rgba(${rgb},${Math.max(0.0, fo.af * 0.46).toFixed(4)})`);
          g.fillStyle = fg;
          this._pathPoly(g, fo.folded);
          g.fill();
        }
      }
    }
    return cv;
  }

  _creaseLayer() {
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";
    for (const ly of this.layers) {
      for (const f of ly.faces) {
        if (f.skip) continue;
        g.strokeStyle = `rgba(${CREASE_COL},${(0.045 * ly.crMul).toFixed(4)})`;
        g.lineWidth = 1.6;
        this._pathPoly(g, f.poly);
        g.stroke();
        for (const fo of f.folds) {
          g.strokeStyle = `rgba(${CREASE_COL},${(fo.rimA * 1.55).toFixed(4)})`;
          g.lineWidth = 1.6;
          this._pathPoly(g, fo.folded);
          g.stroke();
          if (fo.h0 && fo.h1) {
            g.strokeStyle = `rgba(${CREASE_COL},${(0.022 * ly.crMul).toFixed(4)})`;
            g.lineWidth = 5.5;
            g.beginPath(); g.moveTo(fo.h0[0], fo.h0[1]); g.lineTo(fo.h1[0], fo.h1[1]); g.stroke();
            g.strokeStyle = `rgba(${CREASE_COL},${fo.creaseA.toFixed(3)})`;
            g.lineWidth = fo.creaseW;
            g.beginPath(); g.moveTo(fo.h0[0], fo.h0[1]); g.lineTo(fo.h1[0], fo.h1[1]); g.stroke();
          }
          for (const st of fo.streaks) {
            g.strokeStyle = `rgba(${CREASE_COL},${st.a.toFixed(3)})`;
            g.lineWidth = 1.1;
            g.beginPath(); g.moveTo(st.s0[0], st.s0[1]); g.lineTo(st.s1[0], st.s1[1]); g.stroke();
          }
        }
      }
    }
    return cv;
  }

  _seamLayer() {
    // the fold-lines: each node's fold-line drawn from one layer to the next, spiralling inward
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";
    const rng = mulberry32(4242);
    for (let li = 0; li < NL - 1; li++) {
      const t = li / (NL - 1.0);
      const A = this.layers[li].nodes, B = this.layers[li + 1].nodes;
      for (let i = 0; i < A.length; i++) {
        const a = 0.055 + 0.06 * rng();
        const alpha = Math.min(0.4, a * (0.55 + 0.60 * t) * 1.6);
        g.strokeStyle = `rgba(196,226,214,${alpha.toFixed(3)})`;
        g.lineWidth = 1.25 + 0.25 * rng();
        g.beginPath(); g.moveTo(A[i].x, A[i].y); g.lineTo(B[i].x, B[i].y); g.stroke();
      }
    }
    return cv;
  }

  _threadLayer(sseed) {
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";
    const rng = mulberry32(sseed);
    for (const ly of this.layers) {
      for (const e of ly.edges) {
        const n = e.n;
        const rgb = THREAD_COL[e.col];
        for (const [lw, k2] of [[3.2, 0.22], [1.3, 1.0]]) {
          g.lineWidth = lw;
          for (let a = 0; a < n - 1; a += 6) {
            const b = Math.min(n - 1, a + 7);
            const u = (a + 0.5) / (n - 1);
            const env = 0.80 + 0.20 * Math.pow(Math.cos(2 * Math.PI * (u - 0.5)), 2);
            const alpha = Math.min(0.82, e.base * env * 0.86 * k2);
            g.strokeStyle = `rgba(${rgb},${alpha.toFixed(3)})`;
            g.beginPath();
            g.moveTo(e.xs[a], e.ys[a]);
            for (let k = a + 1; k <= b; k++) g.lineTo(e.xs[k], e.ys[k]);
            g.stroke();
          }
        }
        for (let d = 0; d < e.dew; d++) {
          const u = e.dewU[d % 2];
          const k = Math.min(n - 1, Math.round(u * (n - 1)));
          this._glow(g, e.xs[k], e.ys[k], 4.0, "250,238,214", 0.16);
          this._bead(g, e.xs[k], e.ys[k], 1.0, `rgba(250,238,214,${(0.28 + rng() * 0.25).toFixed(3)})`);
        }
      }
    }
    return cv;
  }

  _nodeLayer(sseed) {
    const [cv, g] = this._layer();
    g.globalCompositeOperation = "lighter";
    const rng = mulberry32(sseed);
    for (const ly of this.layers) {
      const sc = Math.max(ly.s, 0.55);
      for (let idx = 0; idx < ly.nodes.length; idx++) {
        const nd = ly.nodes[idx];
        const s = nd.s;
        const warm = ly.warmSet.has(idx);
        const br = ly.nodeBright;
        this._glow(g, nd.x, nd.y, (14 + 22 * s) * sc, NODE_COL.pearl, (0.07 + 0.17 * s) * br * 2.2);
        this._glow(g, nd.x, nd.y, (5.5 + 6.5 * s) * sc, "250,244,228", Math.min(0.9, (0.10 + 0.24 * s) * br * 2.2));
        if (warm) {
          this._glow(g, nd.x, nd.y, (20 + 26 * s) * sc, NODE_COL.amber, (0.045 + 0.12 * s) * br * 2.4);
          this._glow(g, nd.x, nd.y, (7 + 8 * s) * sc, "255,216,164", (0.06 + 0.15 * s) * br * 2.4);
        }
        this._bead(g, nd.x, nd.y, (1.6 + 1.5 * s) * sc, `rgba(252,246,232,${Math.min(0.9, (0.5 + 0.32 * s) * br * 2.0).toFixed(3)})`);
        const ndots = Math.round(3 + 6 * s);
        for (let n = 0; n < ndots; n++) {
          const x = nd.x + gauss(rng) * (3.2 + 3.6 * s) * sc;
          const y = nd.y + gauss(rng) * (3.2 + 3.6 * s) * sc;
          if (x < 4 || x > 1796 || y < 4 || y > 2396) continue;
          const w = (0.14 + 0.30 * rng()) * (0.45 + 0.55 * s) * (0.55 + 0.5 * ly.t);
          if (warm && rng() < 0.42) this._bead(g, x, y, (0.9 + rng() * 0.9) * sc, `rgba(255,208,148,${Math.min(0.8, w).toFixed(3)})`);
          else this._bead(g, x, y, (0.9 + rng() * 0.9) * sc, `rgba(250,240,224,${Math.min(0.8, w).toFixed(3)})`);
        }
      }
    }
    return cv;
  }

  _densAt(x, y) {
    const i = clamp(Math.floor(x / PITCH_PLATE), 0, COLS - 1);
    const j = clamp(Math.floor(y / PITCH_PLATE), 0, ROWS - 1);
    const q = j * COLS + i;
    return this.tcell[q] + 0.65 * this.mcell[q] + 0.42 * this.ncell[q] + 0.55 * this.cellC[q];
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
      if (pr() < (fv * 0.46 + 0.030)) {
        const w = (0.15 + 0.34 * pr()) * (0.42 + 0.55 * Math.min(1.0, fv + 0.2));
        const c = pr();
        let col;
        if (c < 0.34) col = `rgba(250,240,222,${Math.min(0.85, w * 1.05).toFixed(3)})`;
        else if (c < 0.68) col = `rgba(170,222,244,${Math.min(0.85, w).toFixed(3)})`;
        else col = `rgba(80,206,170,${Math.min(0.85, w * 0.9).toFixed(3)})`;
        this._bead(g, x, y, 0.8 + pr() * 0.9, col);
        placed++;
      }
    }
    for (let n = 0; n < 9; n++) {
      for (let t = 0; t < 80; t++) {
        const x = 10 + pr() * 1780, y = 10 + pr() * 2380;
        const fv = this._densAt(x, y);
        if (pr() < fv * 0.55 + 0.05) {
          const w = (0.10 + 0.22 * pr()) * (0.4 + 0.6 * Math.min(1.0, fv + 0.2));
          const cc = pr();
          const col = cc < 0.52 ? `rgba(250,240,222,${w.toFixed(3)})`
            : cc < 0.84 ? `rgba(170,222,244,${(w * 0.9).toFixed(3)})`
              : `rgba(80,206,170,${(w * 0.9).toFixed(3)})`;
          this._glow(g, x, y, 8 + pr() * 5, "190,226,238", 0.09 + 0.11 * pr());
          this._bead(g, x, y, 2.2 + pr() * 1.3, col);
          break;
        }
      }
    }
    for (let n = 0; n < 120; n++) {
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
      g.strokeStyle = `rgba(54,88,106,${Math.min(0.35, 0.06 + peak * 0.9).toFixed(3)})`;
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

        if (gg < 0.045) {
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
          // 결절·실·막이 지나간 칸 — 바깥에서 안쪽(중심)을 향해 빛이 차오른다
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

    // static layers, breathing over the lattice
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.86 + 0.10 * Math.sin(tau);
    ctx.drawImage(this.grainLayer, 0, 0);
    ctx.globalAlpha = 0.58 + 0.16 * Math.sin(2 * Math.PI * (t + 0.10));
    ctx.drawImage(this.ghostLayer, 0, 0);
    // membranes and their folds stack inward and saturate like layered sheets
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = 0.62 + 0.08 * Math.sin(2 * Math.PI * (t + 0.22));
    ctx.drawImage(this.membraneLayer, 0, 0);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.86 + 0.12 * Math.sin(2 * Math.PI * (t + 0.34));
    ctx.drawImage(this.creaseLayer, 0, 0);
    ctx.globalAlpha = 0.70 + 0.16 * Math.sin(2 * Math.PI * (t + 0.40));
    ctx.drawImage(this.seamLayer, 0, 0);
    ctx.globalAlpha = 0.82 + 0.14 * Math.sin(2 * Math.PI * (t + 0.25));
    ctx.drawImage(this.threadLayer, 0, 0);
    ctx.globalAlpha = 0.66 + 0.24 * Math.sin(2 * Math.PI * (t + 0.45));
    ctx.drawImage(this.particleLayer, 0, 0);
    ctx.globalAlpha = 0.80 + 0.16 * Math.sin(2 * Math.PI * (t + 0.60));
    ctx.drawImage(this.nodeLayer, 0, 0);

    // a ring of light travels inward from the outer layer and gathers at the centre; the core breathes
    ctx.setTransform(SX, 0, 0, SY, 0, 0);
    const u = t;
    const rad = 880 * (1.0 - u) + 40;
    const fade = Math.sin(Math.PI * u);
    const warmMix = clamp(1.0 - rad / 700, 0, 1);
    const rgbRing = warmMix > 0.5 ? "255,226,180" : "150,226,204";
    // soft ring: a radial gradient band
    const inner = Math.max(0, rad - 90), outer = rad + 120;
    const gr = ctx.createRadialGradient(CENTER[0], CENTER[1], inner, CENTER[0], CENTER[1], outer);
    gr.addColorStop(0, `rgba(${rgbRing},0)`);
    gr.addColorStop(0.45, `rgba(${rgbRing},${(0.085 * fade).toFixed(4)})`);
    gr.addColorStop(1, `rgba(${rgbRing},0)`);
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(CENTER[0], CENTER[1], outer, 0, 6.2832); ctx.fill();

    // the quiet deep light at the centre — halo and core, breathing slowly
    const pulse = 0.5 + 0.5 * Math.sin(tau - 0.6);
    const haloA = 0.10 + 0.035 * pulse;
    const hc = ctx.createRadialGradient(CENTER[0], CENTER[1], 0, CENTER[0], CENTER[1], 430);
    hc.addColorStop(0, `rgba(255,228,188,${haloA.toFixed(4)})`);
    hc.addColorStop(0.32, `rgba(255,222,178,${(haloA * 0.42).toFixed(4)})`);
    hc.addColorStop(1, "rgba(255,220,170,0)");
    ctx.fillStyle = hc;
    ctx.beginPath(); ctx.arc(CENTER[0], CENTER[1], 430, 0, 6.2832); ctx.fill();
    this._glow(ctx, CENTER[0], CENTER[1], 120 + 22 * pulse, "255,236,206", 0.16 + 0.07 * pulse);

    // slow pulses along the creases of the inner layers
    const innerPulses = this.foldPulses.filter((_, i) => (i % 3) === 0);
    for (const fp of innerPulses) {
      const uu = ((t + fp.ph) % 1.0 + 1.0) % 1.0;
      const f2 = Math.sin(Math.PI * uu);
      const x = fp.a[0] + (fp.c[0] - fp.a[0]) * uu;
      const y = fp.a[1] + (fp.c[1] - fp.a[1]) * uu;
      const rgb = MEM_COL[fp.col];
      this._glow(ctx, x, y, fp.rad, rgb, 0.05 * f2);
    }
    // the innermost nodes shimmer
    const innerLayer = this.layers[this.layers.length - 1];
    for (let idx = 0; idx < innerLayer.nodes.length; idx++) {
      const nd = innerLayer.nodes[idx];
      const ph = 0.5 + 0.5 * Math.sin(tau + idx * 0.77);
      this._glow(ctx, nd.x, nd.y, 16 + 12 * nd.s, idx % 4 === 0 ? "255,212,150" : "240,244,236", 0.03 + 0.07 * ph * nd.s);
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
