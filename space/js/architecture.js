/* ==========================================================================
   CHI — In Space · architecture
   A single continuous sequence carved out of procedural concrete:

     I   Corridor      compressed, tilted walls, a slit of light overhead
     II  Court         sky-lit square court, black reflecting pool, floating wall
     III Gallery 01    dark concrete room, Unwritten Revision on the axis
     IV  Passage       low dark link
     V   Gallery 02    cool daylight room, frosted luminous ceiling, Breathing Grid (live)
     VI  Passage       low dark link
     VII Gallery 03    warm plaster room, three skewed blades of light, Exposed Several Times
     VIII Passage      the last, darkest link
     IX  Silent Room   black chamber, one spot, one red bead of light, The Last Stroke
     X   Link 45       low dark link heading north
     XI  The Fold      pale room split by two blades; a slit of light along the crease, Where They Touched
     XII Link 56       low dry link east through the pale face of the fold
     XII The Dry Room  pale plaster room with a waterline on its walls, cracked dry floor, open late sky, After the Water Left
     XIII Link 67      low dim link north from the dry room
     XIII The Returned Water  pale plaster room, two long slits over two dark basins either side of a dry causeway,
                       a higher second waterline round the walls, Where the Water Returned
     XIV Link 78       low link north through the work wall of the returned water
     XIV The Twice-Dried Room  no water left: a cockled paper-pale floor, a dark ceiling crossed by pale fissures,
                       two ring slits round the ceiling (the double border, in light), a double line low on the walls,
                       a red thread on the floor that stops at the foot of the work wall, Where It Dried Twice

   All dimensions are metres. Floor y = 0, north = −Z.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";
import { createTextures, createMaterials, makeLabelTexture, makeRoomMarkTexture } from "./textures.js";
import { WORKS, VIEWS } from "./data.js";

const TILE = 2.4; // one repeat of the surface textures = 2.4 m
const PI = Math.PI;

/* ------------------------------------------------------------------ utils */

function uvBox(geo, w, h, d, tile) {
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    const su = dims[f][0] / tile, sv = dims[f][1] / tile;
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, uv.getX(k) * su, uv.getY(k) * sv);
    }
  }
  uv.needsUpdate = true;
}

function box(parent, x0, x1, y0, y1, z0, z1, mat, opts = {}) {
  const w = x1 - x0, h = y1 - y0, d = z1 - z0;
  const geo = new THREE.BoxGeometry(w, h, d);
  if (mat.map) uvBox(geo, w, h, d, opts.tile || TILE);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  if (opts.name) mesh.name = opts.name;
  parent.add(mesh);
  return mesh;
}

// Wall perpendicular to the X axis (spans x0..x1), opening along Z.
function wallX(parent, x0, x1, z0, z1, h, mat, opening, y0 = 0) {
  if (!opening) { box(parent, x0, x1, y0, h, z0, z1, mat); return; }
  const { a0, a1, top } = opening;
  if (a0 > z0 + 1e-4) box(parent, x0, x1, y0, h, z0, a0, mat);
  if (a1 < z1 - 1e-4) box(parent, x0, x1, y0, h, a1, z1, mat);
  box(parent, x0, x1, top, h, a0, a1, mat);
}

// Wall perpendicular to the Z axis (spans z0..z1), opening along X.
function wallZ(parent, x0, x1, z0, z1, h, mat, opening, y0 = 0) {
  if (!opening) { box(parent, x0, x1, y0, h, z0, z1, mat); return; }
  const { a0, a1, top } = opening;
  if (a0 > x0 + 1e-4) box(parent, x0, a0, y0, h, z0, z1, mat);
  if (a1 < x1 - 1e-4) box(parent, a1, x1, y0, h, z0, z1, mat);
  box(parent, a0, a1, top, h, z0, z1, mat);
}

function subtractRect(r, h) {
  const ix0 = Math.max(r.x0, h.x0), ix1 = Math.min(r.x1, h.x1);
  const iz0 = Math.max(r.z0, h.z0), iz1 = Math.min(r.z1, h.z1);
  if (ix1 <= ix0 + 1e-5 || iz1 <= iz0 + 1e-5) return [r];
  const out = [];
  if (h.x0 > r.x0 + 1e-5) out.push({ x0: r.x0, x1: Math.min(h.x0, r.x1), z0: r.z0, z1: r.z1 });
  if (h.x1 < r.x1 - 1e-5) out.push({ x0: Math.max(h.x1, r.x0), x1: r.x1, z0: r.z0, z1: r.z1 });
  if (h.z0 > r.z0 + 1e-5) out.push({ x0: ix0, x1: ix1, z0: r.z0, z1: Math.min(h.z0, r.z1) });
  if (h.z1 < r.z1 - 1e-5) out.push({ x0: ix0, x1: ix1, z0: Math.max(h.z1, r.z0), z1: r.z1 });
  return out.filter((q) => q.x1 - q.x0 > 1e-4 && q.z1 - q.z0 > 1e-4);
}

// Horizontal slab (ceiling / roof) with rectangular holes cut out of it.
function slab(parent, x0, x1, y0, y1, z0, z1, holes, mat) {
  let rects = [{ x0, x1, z0, z1 }];
  for (const h of holes || []) {
    const next = [];
    for (const r of rects) next.push(...subtractRect(r, h));
    rects = next;
  }
  for (const r of rects) box(parent, r.x0, r.x1, y0, y1, r.z0, r.z1, mat);
}

// Vertical quad from four corner points (counter-clockwise seen from the front).
function quad(parent, pts, mat, uvScale) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(12);
  pts.forEach((p, i) => { pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2]; });
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const su = uvScale ? uvScale[0] : 1, sv = uvScale ? uvScale[1] : 1;
  geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 0, su, 0, su, sv, 0, sv]), 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  parent.add(mesh);
  return mesh;
}

function planeMesh(parent, w, h, mat, opts = {}) {
  const geo = new THREE.PlaneGeometry(w, h);
  if (mat.map && !opts.rawUv) {
    const uv = geo.attributes.uv;
    const su = w / (opts.tile || TILE), sv = h / (opts.tile || TILE);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  }
  const mesh = new THREE.Mesh(geo, mat);
  if (opts.pos) mesh.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
  if (opts.rot) mesh.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  if (opts.order != null) mesh.renderOrder = opts.order;
  parent.add(mesh);
  return mesh;
}

/* ------------------------------------------------------------ shader bits */

function glowRectMaterial(color, opacity, softX, softY, power = 1.0) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uSoft: { value: new THREE.Vector2(softX, softY) },
      uPow: { value: power },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uOpacity; uniform vec2 uSoft; uniform float uPow; varying vec2 vUv;
      float edge(float t, float s){ return smoothstep(0.0, s, t) * smoothstep(0.0, s, 1.0 - t); }
      void main(){
        float a = edge(vUv.x, uSoft.x) * edge(vUv.y, uSoft.y);
        a = pow(a, uPow);
        gl_FragColor = vec4(uColor * a * uOpacity, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

function glowSpotMaterial(color, opacity, power = 1.8) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uPow: { value: power },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uOpacity; uniform float uPow; varying vec2 vUv;
      void main(){
        float d = length((vUv - 0.5) * 2.0);
        float a = pow(clamp(1.0 - d, 0.0, 1.0), uPow) * smoothstep(1.0, 0.86, d);
        gl_FragColor = vec4(uColor * a * uOpacity, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

// the keyhole-shaped pool of golden light where the shaft lands on the floor (bulb above, slot tapering toward the viewer)
function keyholePoolMaterial(color, opacity) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
      float ss(float a, float b, float x){ return smoothstep(a, b, x); }
      float kh(vec2 q, float R, float L){
        float f = 1.0 - length(q) / R;
        if (q.y < 0.0 && q.y > -L) {
          float t = clamp(-q.y / L, 0.0, 1.0);
          float hw = 0.60 * R * pow(max(1.0 - pow(t, 1.15), 0.0), 0.85) + 0.02;
          f = max(f, (1.0 - abs(q.x) / hw) * ss(-L, -L + 0.12, q.y));
        }
        return f;
      }
      void main(){
        vec2 q = (vUv - 0.5) * vec2(1.7, 3.2);
        q.y -= 0.78;                       // bulb centre sits 0.78 above the plane's centre
        float f = kh(q, 0.56, 1.76);
        float body = ss(0.0, 0.16, f);
        float outHalo = ss(-0.30, 0.02, f) * (1.0 - body) * 0.45;
        float grain = 0.72 + 0.36 * vn(q * 34.0);
        vec3 col = uColor * (body * grain + outHalo + 0.06 * body);
        gl_FragColor = vec4(col * uOpacity, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

function beamMaterial(color, opacity) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uOpacity; uniform float uTime; varying vec2 vUv;
      void main(){
        float ex = smoothstep(0.0, 0.32, vUv.x) * smoothstep(0.0, 0.32, 1.0 - vUv.x);
        float ey = pow(clamp(vUv.y, 0.0, 1.0), 1.7);
        float streak = 0.82 + 0.18 * sin(vUv.x * 21.0 + vUv.y * 3.0 + uTime * 0.22);
        float a = ex * ey * streak * uOpacity;
        gl_FragColor = vec4(uColor * a, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

function threadMaterial(color, opacity) {
  // a hairline of pigment lying on the floor, dense at one end and thinning out along its length
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv;
      void main(){
        float across = smoothstep(0.0, 0.40, vUv.y) * smoothstep(0.0, 0.40, 1.0 - vUv.y);
        float along = smoothstep(0.0, 0.90, vUv.x);
        float brk = 0.66 + 0.34 * sin(vUv.x * 53.0 + 0.7) * sin(vUv.x * 17.0 + 2.1);
        float a = across * along * along * clamp(brk, 0.0, 1.0) * uOpacity;
        gl_FragColor = vec4(uColor, a);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
}

function sedimentLineMaterial(color, opacity) {
  // a thin band of settled pigment lying on the ground — it breaks here and there like a dry seam
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv;
      void main(){
        float across = smoothstep(0.0, 0.44, vUv.y) * smoothstep(0.0, 0.44, 1.0 - vUv.y);
        float brk = 0.56 + 0.44 * sin(vUv.x * 61.0 + 0.8) * sin(vUv.x * 23.0 + 2.4);
        float ends = smoothstep(0.0, 0.07, vUv.x) * smoothstep(0.0, 0.07, 1.0 - vUv.x);
        float a = across * clamp(brk, 0.0, 1.0) * ends * uOpacity;
        gl_FragColor = vec4(uColor, a);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
}


/* ---------------------------------------------------- rooms 48–50 wall paintings */
// The side walls of the last three rooms are painted in the shader itself: additive light over the dark
// wall, so each room costs two planes instead of hundreds of strips and stays sharp on a phone.

function resonanceWallMaterial() {
  // room 48 — the chamber of unwritten resonance: nested straight openings narrowing toward a far slot
  // of light, its diffraction fans, the thin echo frames of the slot, platinum verticals and cinnabar
  // horizontals over a deep umber and navy ink ground.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform float uW; uniform float uH; varying vec2 vUv;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main(){
        vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
        float x = p.x, y = p.y + 0.42;
        float ax = abs(x), ay = abs(y);
        // ink ground — umber and navy laid on hanji, the paper's grain showing through
        float n1 = vn(vec2(x * 0.30, y * 0.55) + 2.3);
        float n2 = vn(vec2(x * 1.25 + 4.0, y * 1.6 + 1.0));
        float n3 = vn(vec2(x * 7.0, y * 9.0));
        vec3 umber = vec3(0.080, 0.048, 0.030);
        vec3 navy  = vec3(0.026, 0.040, 0.082);
        vec3 col = mix(umber, navy, smoothstep(0.34, 0.74, n1)) * (0.50 + 0.55 * n2) * (0.86 + 0.28 * n3);

        // eight openings, each narrower and lower than the one before, sharing one centre
        float wk[8]; float hk[8]; float q[8];
        for (int k = 0; k < 8; k++) {
          float t = float(k) / 7.0;
          wk[k] = mix(2.72, 0.115, pow(t, 0.80));
          hk[k] = mix(2.02, 0.60, pow(t, 0.90));
          q[k] = max(ax / wk[k], ay / hk[k]);
        }
        vec3 hanji = vec3(0.96, 0.90, 0.78);
        vec3 plat = vec3(0.95, 0.93, 0.87);
        vec3 cinn = vec3(0.72, 0.23, 0.14);
        float lip = 0.0, band = 0.0, haze = 0.0;
        vec3 bandCol = vec3(0.0);
        for (int k = 0; k < 8; k++) {
          float t = float(k) / 7.0;
          float dl = abs(q[k] - 1.0) * hk[k];
          lip += exp(-pow(dl / 0.017, 2.0)) * mix(0.10, 0.80, t * t);
          haze += step(q[k], 1.0) * 0.045;
          if (k < 7) {
            float m = step(q[k], 1.0) * step(1.0, q[k + 1]);
            float d = (q[k + 1] - 1.0) * hk[k + 1];
            float bw = max(hk[k] - hk[k + 1], 0.06);
            float prof = exp(-d / (0.46 * bw + 0.06));
            float w = m * prof * mix(0.30, 1.0, t);
            band += w;
            bandCol += w * mix(vec3(0.86, 0.74, 0.55), vec3(0.98, 0.95, 0.88), t);
          }
        }
        // the innermost opening — the far slot of light — and its bloom
        float inSlot = step(q[7], 1.0);
        float taper = 1.0 - 0.32 * pow(min(ay / hk[7], 1.0), 2.2);
        float dSlot = max(q[7] - 1.0, 0.0) * hk[7];
        float bloom = exp(-dSlot / 0.17) * 0.50 * step(1.0, q[7]);

        // echoes — thin frames in the likeness of the far slot, ringing outward between the openings
        float echo = 0.0;
        for (int j = 1; j <= 5; j++) {
          float he = 0.60 + 0.52 * float(j);
          float we = 0.115 * (he / 0.60);
          float qe = max(ax / we, ay / he);
          float de = abs(qe - 1.0) * he;
          echo += exp(-pow(de / 0.011, 2.0)) * 0.62 * pow(0.74, float(j));
        }

        // diffraction — fine bands fanning above and below the slot and spreading to either side
        float diff = 0.0, blue = 0.0;
        float dy = ay - hk[7];
        if (dy > 0.0) {
          float ph = ax / (0.10 + 0.62 * dy) * 8.5;
          float fan = pow(0.5 + 0.5 * cos(ph), 5.0);
          float reach = 1.0 - smoothstep(0.30, 0.95, ax / (0.34 + 0.85 * dy));
          float amp = exp(-dy * 0.55) * reach * smoothstep(0.0, 0.05, dy);
          diff += fan * amp * 0.62;
          blue += fan * amp * 0.28 * smoothstep(0.35, 0.9, ax / (0.34 + 0.85 * dy));
        }
        float dxs = ax - wk[7];
        if (dxs > 0.0) {
          float ph = ay / (0.08 + 0.52 * dxs) * 10.0;
          float fan = pow(0.5 + 0.5 * cos(ph), 5.0);
          float reach = 1.0 - smoothstep(0.25, 0.80, ay / (0.30 + 0.75 * dxs));
          diff += fan * exp(-dxs * 1.3) * reach * 0.18;
        }

        // axis lines — three platinum verticals (golden sections and the axis), two cinnabar horizontals
        float vline = 0.0;
        for (int i = 0; i < 3; i++) {
          float vx = (i == 0) ? -1.32 : ((i == 1) ? 0.0 : 1.32);
          float w = (i == 1) ? 0.013 : 0.011;
          float br = 0.72 + 0.22 * sin(y * 5.0 + float(i) * 1.9);
          vline += exp(-pow((x - vx) / w, 2.0)) * br;
        }
        float hline = 0.0;
        for (int i = 0; i < 2; i++) {
          float hyy = (i == 0) ? -0.64 : 0.64;
          float br = 0.68 + 0.30 * sin(x * 4.0 + float(i) * 2.3);
          hline += exp(-pow((y - hyy) / 0.010, 2.0)) * br;
        }

        col += bandCol * band * 0.92;
        col += plat * lip * 0.46;
        col += hanji * haze * 0.55;
        col += hanji * inSlot * taper * 1.02;
        col += hanji * bloom * 0.55;
        col += plat * echo * 0.42;
        col += vec3(0.84, 0.90, 0.99) * diff * 0.50;
        col += vec3(0.42, 0.60, 1.0) * blue * 0.50;
        col += plat * vline * 0.46;
        col += cinn * hline * 0.62;
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

function latticeWallMaterial() {
  // room 49 — the lattice where infinity folded: a dark sky over a thin horizon of light, below it a
  // folded field of triangular facets that recede toward the horizon, oblique light from the upper left
  // turning one face to platinum and the next to indigo, a cinnabar seam and platinum verticals.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform float uW; uniform float uH; varying vec2 vUv;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main(){
        vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
        float x = p.x, y = p.y;
        float yh = 0.92;                       // the horizon
        float dd = yh - y;
        vec3 ink    = vec3(0.022, 0.030, 0.066);
        vec3 indigo = vec3(0.115, 0.175, 0.400);
        vec3 plat   = vec3(0.95, 0.92, 0.84);
        vec3 cinn   = vec3(0.70, 0.22, 0.13);
        float n1 = vn(vec2(x * 0.30 + 1.0, y * 0.50));
        float n2 = vn(vec2(x * 1.60, y * 2.20 + 5.0));
        vec3 col = mix(ink, vec3(0.050, 0.070, 0.140), n1 * 0.6) * (0.70 + 0.50 * n2);
        // horizon: a thin line of light and its halo
        float hg = exp(-pow((y - yh) / 0.055, 2.0));
        float halo = exp(-abs(y - yh) / 0.30) * 0.40;
        col += plat * (hg * 1.25 + halo);

        if (dd > 0.0) {
          float inv = 1.0 / (dd + 0.16);
          float gx = x * inv * 1.9;
          float gy = inv * 1.55;
          vec2 r = vec2(gx + gy, gx - gy) * 0.7071;
          vec2 id = floor(r);
          vec2 f = fract(r);
          vec2 c = f - 0.5;
          float cx = abs(c.x), cy = abs(c.y);
          float isX = step(cy, cx);
          float left = isX * step(c.x, 0.0);
          float right = isX * step(0.0, c.x);
          float top = (1.0 - isX) * step(0.0, c.y);
          float bot = (1.0 - isX) * step(c.y, 0.0);
          float facet = left * 1.0 + top * 0.46 + bot * 0.26 + right * 0.055;
          float fade = smoothstep(0.10, 0.62, dd);
          // the oblique path of light, upper left to lower right
          float sd = (dd - 0.708 * x - 1.84) / 1.225;
          float path = exp(-pow(sd / 0.95, 2.0));
          float cellVar = 0.78 + 0.44 * h21(id + 3.0);
          float b = facet * (0.22 + 1.05 * path) * cellVar * fade;
          // layered films: a faint second grid slipped out of register
          b *= 0.86 + 0.14 * cos((r.x - r.y) * 1.3 + 1.2 * sin(r.y * 0.7));
          vec3 lc = mix(vec3(0.10, 0.16, 0.36), plat, clamp(facet * 1.25, 0.0, 1.0));
          // sediment lines in the creases and along the folded ridges
          float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
          float eLine = smoothstep(0.055, 0.0, edge) * (0.30 + 0.70 * path) * fade;
          float dLine = smoothstep(0.050, 0.0, abs(cx - cy) * 0.7071) * step(0.30, facet) * fade;
          col += lc * b * 0.95;
          col += plat * eLine * 0.46;
          col += plat * dLine * 0.30 * (0.4 + 0.6 * path);
          // a faint cinnabar seam across the field
          float cl = exp(-pow((y + 0.62) / 0.014, 2.0)) * (0.55 + 0.45 * sin(x * 3.1 + 0.6));
          col += cinn * cl * 0.75 * smoothstep(0.05, 0.5, dd);
        }

        // platinum verticals on the golden sections — clear in the sky, faint and broken over the field
        float vx = abs(x) - 1.32;
        float pl = exp(-pow(vx / 0.012, 2.0));
        float vbr = (y > yh) ? (0.62 + 0.12 * sin(y * 6.0)) : (0.20 + 0.14 * sin(y * 9.0 + x));
        col += plat * pl * max(vbr, 0.0);
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

function strataWallMaterial() {
  // room 50 — invisible pillars and strata of light: horizontal strata of pale platinum, old gold, a
  // clear pale blue and two thin cinnabar veins swell across a deep ink field and stop at five pillars
  // that are never drawn; the strata bend upward beside them and a thin thread catches on each edge.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform float uW; uniform float uH; varying vec2 vUv;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main(){
        vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
        float x = p.x, y = p.y + 0.10;
        const int NL = 14;
        float ycs[NL] = float[NL](2.36, 1.80, 1.38, 0.96, 0.60, 0.28, -0.06, -0.50, -0.80, -1.12, -1.55, -2.00, -2.38, -0.29);
        float ths[NL] = float[NL](0.36, 0.15, 0.24, 0.34, 0.055, 0.22, 0.40, 0.24, 0.05, 0.26, 0.34, 0.24, 0.20, 0.10);
        float its[NL] = float[NL](0.17, 0.30, 0.23, 0.28, 0.72, 0.30, 0.88, 0.42, 0.78, 0.34, 0.26, 0.16, 0.10, 0.42);
        vec3 ccs[NL] = vec3[NL](
          vec3(0.42, 0.55, 0.78), vec3(0.92, 0.90, 0.84), vec3(0.78, 0.62, 0.36), vec3(0.86, 0.84, 0.78),
          vec3(0.72, 0.24, 0.15), vec3(0.50, 0.66, 0.92), vec3(0.96, 0.90, 0.76), vec3(0.80, 0.62, 0.34),
          vec3(0.72, 0.24, 0.15), vec3(0.90, 0.88, 0.82), vec3(0.76, 0.60, 0.36), vec3(0.44, 0.56, 0.80),
          vec3(0.52, 0.54, 0.62), vec3(0.90, 0.88, 0.82));

        // ink ground
        float n1 = vn(vec2(x * 0.30, y * 0.55) + 1.7);
        float n2 = vn(vec2(x * 1.4 + 3.0, y * 1.7));
        vec3 col = mix(vec3(0.060, 0.040, 0.026), vec3(0.022, 0.034, 0.070), smoothstep(0.32, 0.74, n1)) * (0.55 + 0.5 * n2);

        // the five pillars: (x centre, half width, distance weight)
        float px[5] = float[5](-5.78, 0.0, 1.42, 2.78, 3.68);
        float pw[5] = float[5](0.56, 0.42, 0.115, 0.085, 0.14);
        float pd[5] = float[5](1.0, 1.0, 0.95, 0.55, 0.45);
        float wave = 0.13 * sin(x * 0.52 + 0.7) + 0.055 * sin(x * 1.27 + 2.1) + 0.022 * sin(x * 2.9 + 0.3);
        float lift = 0.0, inside = 0.0, edgeD = 9.0, edgeK = 0.0;
        for (int k = 0; k < 5; k++) {
          float d = abs(x - px[k]) - pw[k];
          float near = exp(-max(d, 0.0) / 0.30);
          lift += (0.30 + 0.10 * sin(float(k) * 1.7 + 0.5)) * pd[k] * near;
          float ins = 1.0 - smoothstep(-0.012, 0.012, d);
          inside = max(inside, ins * (0.5 + 0.5 * pd[k]));
          float ed = abs(d);
          if (ed < edgeD) { edgeD = ed; edgeK = pd[k]; }
        }
        float yy = y - wave - lift;
        float S = 0.0;
        vec3 C = vec3(0.0);
        for (int i = 0; i < NL; i++) {
          float d = (yy - ycs[i]) / ths[i];
          float band = smoothstep(1.15, 0.70, abs(d));
          float lam = 0.74 + 0.26 * sin(d * 13.0 + float(i) * 1.9 + 0.9 * sin(x * 0.85 + float(i)));
          float edg = exp(-pow((abs(d) - 1.0) * 1.9, 2.0)) * 0.55;
          float v = (band * lam + edg) * its[i];
          C += ccs[i] * v;
          S += v;
        }
        float env = 0.42 + 0.40 * exp(-pow((x - 0.35) / 3.5, 2.0));
        float nz = 0.86 + 0.28 * vn(vec2(x * 0.6, yy * 2.4) + 3.0);
        float atten = 1.0 - 0.95 * inside;
        vec3 strataCol = C * env * nz * atten;
        // the faint ghost of the strata inside a pillar's body, and its vertical grain
        float grain = 0.86 + 0.14 * sin(x * 57.0 + sin(y * 1.3));
        strataCol *= mix(1.0, grain, inside);
        col += strataCol * 0.66;
        // fine crystals settled in the bright bands
        vec2 gp = vec2(x, yy) * 44.0;
        vec2 gi = floor(gp); vec2 gf = fract(gp) - 0.5;
        float star = step(0.95, h21(gi + 11.0)) * smoothstep(0.30, 0.0, length(gf)) * clamp(S * atten, 0.0, 1.0);
        col += vec3(1.0, 0.95, 0.82) * star * 0.55;
        // the thread of light caught on a pillar's edge, only where a bright stratum meets it
        float thread = exp(-pow(edgeD / 0.012, 2.0)) * edgeK * clamp(S, 0.0, 1.3) * 0.95;
        float eglow = exp(-edgeD / 0.11) * edgeK * clamp(S, 0.0, 1.0) * 0.13;
        col += vec3(0.96, 0.92, 0.82) * (thread + eglow);

        // axis lines — straight on the sheet, over pillar and strata alike
        float hl = exp(-pow((y + 0.64) / 0.010, 2.0)) * (0.66 + 0.30 * sin(x * 4.2 + 1.0))
                 + exp(-pow((y - 0.64) / 0.010, 2.0)) * (0.66 + 0.30 * sin(x * 3.6 + 2.4));
        float vl = exp(-pow((x + 1.32) / 0.011, 2.0)) * (0.66 + 0.22 * sin(y * 5.0 + 0.4))
                 + exp(-pow(x / 0.013, 2.0)) * (0.74 + 0.20 * sin(y * 4.4 + 1.8))
                 + exp(-pow((x - 1.32) / 0.011, 2.0)) * (0.66 + 0.22 * sin(y * 5.0 + 3.1));
        col += vec3(0.72, 0.23, 0.14) * hl * 0.58;
        col += vec3(0.95, 0.93, 0.87) * vl * 0.50;
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}


/* ---------------------------------------------------- room 51 wall painting */
// The side walls of room LVII are painted in the shader itself: additive light over the dark wall, so the
// room costs two planes instead of hundreds of strips and stays sharp on a phone.

function interferenceWallMaterial() {
  // room 51 — interference before touch: on one sheet of hanji two pools of ink face each other across a
  // narrow gap; concentric capillary ripples spread from each rim and overlap without erasing each other —
  // crests lift the pigment to bare paper, troughs pool it into night, a quiet lattice of hyperbolas
  // stands between them, platinum and old-gold threads lie on the wavefronts, and a thin neck of liquid
  // pinches to a bead at the centre. Three platinum verticals and two cinnabar horizontals cross the sheet.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform float uW; uniform float uH; varying vec2 vUv;
      const float PI = 3.14159265;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main(){
        vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
        float x = p.x, y = p.y;

        // night rolling in from above and below over warm hanji
        float n1 = vn(vec2(x * 0.40 + 3.0, y * 0.62 + 1.0));
        float n2 = vn(vec2(x * 1.3, y * 1.6 + 4.0));
        float n3 = vn(vec2(x * 9.0, y * 10.0));
        vec3 navy  = vec3(0.028, 0.042, 0.080);
        vec3 umber = vec3(0.086, 0.052, 0.034);
        vec3 night = mix(navy, umber, clamp(0.18 + 0.55 * smoothstep(-2.0, 2.5, x) + 0.40 * (n1 - 0.5), 0.0, 1.0));
        night *= 0.55 + 0.65 * n1 + 0.20 * n2;
        vec3 hanji = vec3(0.82, 0.75, 0.62);
        vec3 paper = hanji * (0.82 + 0.22 * n3) * (0.88 + 0.24 * n2);

        // the courtyard where the light falls — bright across the middle, closed in by the night above and below
        float courtY = exp(-pow((y - 0.02) / 1.72, 2.0));
        float courtX = exp(-pow((x + 0.05) / 4.3, 2.0));
        float court = clamp(courtY * (0.55 + 0.55 * courtX) * (0.86 + 0.28 * (n2 - 0.5)), 0.0, 1.0);
        court *= smoothstep(0.0, 0.30, 2.72 - abs(y) + 0.45 * (n1 - 0.5));

        // two sources
        vec2 cL = vec2(-1.32, 0.05); float rL = 1.10;
        vec2 cR = vec2( 1.30, 0.02); float rR = 1.08;
        vec2 dLv = p - cL; vec2 dRv = p - cR;
        float dL = length(dLv) - rL, dR = length(dRv) - rR;
        float outL = smoothstep(-0.01, 0.01, dL), outR = smoothstep(-0.01, 0.01, dR);
        float angL = atan(dLv.y, dLv.x), angR = atan(dRv.y, dRv.x);

        // ripples — stronger toward the other source, gone inside the pool
        float kL = 20.0, kR = 18.3;
        float phL = kL * max(dL, 0.0) + 1.2 * sin(angL * 2.0 + dL * 1.3) + 0.4 * sin(angL * 5.0 + 0.7);
        float phR = kR * max(dR, 0.0) + 1.2 * sin(angR * 2.0 + dR * 1.1) + 0.4 * sin(angR * 5.0 + 2.0) + 0.5 * sin(y * 1.1 + 0.4);
        float dirL = 0.70 + 0.46 * exp(-pow(angL / 1.15, 2.0));
        float dirR = 0.70 + 0.46 * exp(-pow((angR - PI) / 1.15, 2.0));
        float attL = exp(-max(dL, 0.0) / 1.55) * outL * dirL;
        float attR = exp(-max(dR, 0.0) / 1.55) * outR * dirR;
        float wL = cos(phL), wR = cos(phR);
        float aL = attL * sign(wL) * pow(abs(wL), 0.72);
        float aR = attR * sign(wR) * pow(abs(wR), 0.72);
        float a = aL + aR;

        // pigment lifted at the crest (paper shows), pooled in the trough (night); a crest meeting a trough stays quiet
        float darkT = clamp(smoothstep(0.86, 1.0, -wL) * attL + smoothstep(0.86, 1.0, -wR) * attR, 0.0, 1.0);
        float gain = clamp(0.68 + 0.72 * a, 0.05, 1.62) * (1.0 - 0.42 * darkT);

        // drying rings and capillary bleeds hugging the rims of the pools
        float fL = 0.5 + 0.5 * sin(angL * 29.0 + 2.0 * sin(angL * 5.0 + 1.0));
        float fR = 0.5 + 0.5 * sin(angR * 31.0 + 2.0 * sin(angR * 4.0 + 2.0));
        float bleed = exp(-max(dL, 0.0) / (0.085 + 0.22 * fL * fL)) * outL
                    + exp(-max(dR, 0.0) / (0.085 + 0.22 * fR * fR)) * outR;
        gain *= 1.0 - 0.40 * clamp(bleed, 0.0, 1.0);
        float ring = (exp(-pow((dL - 0.10) / 0.028, 2.0)) + 0.7 * exp(-pow((dL - 0.24) / 0.024, 2.0))) * outL
                   + (exp(-pow((dR - 0.10) / 0.028, 2.0)) + 0.7 * exp(-pow((dR - 0.24) / 0.024, 2.0))) * outR;
        gain *= 1.0 - 0.30 * clamp(ring, 0.0, 1.0);

        vec3 col = night * (0.62 + 0.40 * n2) + paper * court * gain;

        // threads of the wavefronts — cold platinum on the left crests, old gold on the right
        float tL = smoothstep(0.90, 1.0, wL) * attL;
        float tR = smoothstep(0.90, 1.0, wR) * attR;
        col += vec3(0.86, 0.92, 1.0) * tL * 0.55 * (0.35 + 0.65 * court);
        col += vec3(0.95, 0.79, 0.46) * tR * 0.55 * (0.35 + 0.65 * court);

        // the two pools — indigo and ink on the left, burnt cinnabar and umber on the right
        float swL = vn(dLv * 1.7 + vec2(2.0, 0.0));
        float swR = vn(dRv * 1.6 + vec2(4.0, 1.0));
        vec3 poolL = mix(vec3(0.040, 0.056, 0.105), vec3(0.150, 0.185, 0.310), swL);
        vec3 poolR = mix(vec3(0.190, 0.115, 0.050), vec3(0.520, 0.360, 0.140), swR);
        float inL = smoothstep(0.012, -0.012, dL), inR = smoothstep(0.012, -0.012, dR);
        float sheenL = exp(-pow((dLv.x + 0.34) / 0.70, 2.0) - pow((dLv.y - 0.38) / 0.42, 2.0));
        float sheenR = exp(-pow((dRv.x - 0.30) / 0.66, 2.0) - pow((dRv.y - 0.34) / 0.40, 2.0));
        poolL += vec3(0.55, 0.62, 0.78) * sheenL * 0.16;
        poolR += vec3(0.92, 0.66, 0.34) * sheenR * 0.20;
        col = mix(col, poolL, inL);
        col = mix(col, poolR, inR);
        // meniscus light along the inner rim
        float rimL = exp(-pow(dL / 0.030, 2.0)), rimR = exp(-pow(dR / 0.030, 2.0));
        col += vec3(0.80, 0.87, 1.0) * rimL * 0.42 * (0.45 + 0.55 * smoothstep(-0.6, 0.9, dLv.x));
        col += vec3(0.98, 0.78, 0.46) * rimR * 0.42 * (0.45 + 0.55 * smoothstep(0.6, -0.9, dRv.x));

        // the neck before touch — a thin bridge pinched to a bead in the gap
        float yc = 0.035;
        float nW = 0.032 + 0.088 * exp(-pow(x / 0.085, 2.0));
        float nSpan = smoothstep(0.30, 0.20, abs(x));
        float neck = smoothstep(nW, nW * 0.55, abs(y - yc)) * nSpan;
        vec3 neckCol = mix(vec3(0.085, 0.115, 0.225), vec3(0.430, 0.290, 0.105), smoothstep(-0.13, 0.13, x));
        col = mix(col, neckCol, neck);
        float neckTop = smoothstep(0.018, 0.004, abs(abs(y - yc) - nW * 0.92)) * nSpan * step(yc, y);
        col += vec3(0.96, 0.94, 0.86) * neckTop * 0.60;
        // a few satellite beads beside the neck
        float drops = 0.0;
        drops += smoothstep(0.030, 0.012, length(p - vec2(-0.20, 0.38)));
        drops += smoothstep(0.024, 0.010, length(p - vec2( 0.22, -0.34)));
        drops += smoothstep(0.020, 0.009, length(p - vec2( 0.13,  0.52)));
        drops += smoothstep(0.018, 0.008, length(p - vec2(-0.24, -0.46)));
        drops += smoothstep(0.016, 0.007, length(p - vec2( 0.05,  0.30)));
        col = mix(col, vec3(0.78, 0.74, 0.66), clamp(drops, 0.0, 1.0) * 0.55);

        // fine crystals glinting on the wavefronts
        vec2 gp = p * 62.0; vec2 gi = floor(gp); vec2 gf = fract(gp) - 0.5;
        float sp = step(0.952, h21(gi + 7.0)) * smoothstep(0.36, 0.0, length(gf)) * clamp(attL + attR, 0.0, 1.0) * smoothstep(0.10, 0.60, a);
        col += vec3(1.0, 0.96, 0.86) * sp * 0.70 * court;

        // axis lines — three platinum verticals (golden sections and the axis), two cinnabar horizontals
        float vl = exp(-pow((x + 1.32) / 0.011, 2.0)) * (0.64 + 0.22 * sin(y * 5.0 + 0.4))
                 + exp(-pow(x / 0.013, 2.0)) * (0.76 + 0.18 * sin(y * 4.4 + 1.8))
                 + exp(-pow((x - 1.32) / 0.011, 2.0)) * (0.64 + 0.22 * sin(y * 5.0 + 3.1));
        float hl = exp(-pow((y - 0.64) / 0.010, 2.0)) * (0.64 + 0.28 * sin(x * 4.2 + 1.0))
                 + exp(-pow((y + 0.64) / 0.010, 2.0)) * (0.64 + 0.28 * sin(x * 3.6 + 2.4));
        col += vec3(0.88, 0.92, 0.97) * vl * 0.55;
        col += vec3(0.72, 0.23, 0.14) * hl * 0.72;
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}


/* ---------------------------------------------------- room 52 wall painting */
// The side walls of room LVIII are painted in the shader itself: a pale bone hanji sheet on which two
// families of hairline coordinates — streamlines and equipotential lines of a flow bending around a round
// obstacle — crowd inward around one darkness at the golden crossing. Dial graduations ring the darkness,
// a small second darkness sits at the other golden corner, survey crosses mark the nodes of the net, and
// two ink verticals and two horizontals, one of them minium red, cross the sheet with margin ticks.

function coordsWallMaterial() {
  // room 52 — coordinates left by darkness: the paper gives almost all the light; ink lines darken it.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform float uW; uniform float uH; varying vec2 vUv;
      const float PI = 3.14159265;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
      float nearInt(float t){ return abs(fract(t + 0.5) - 0.5); }
      void main(){
        vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
        float x = p.x, y = p.y;

        // ---- faded bone hanji ground: long fibres, cool lower left, warm upper right, dry edges
        float n1 = vn(vec2(x * 0.50 + 2.0, y * 0.80 + 1.0));
        float n2 = vn(vec2(x * 2.4, y * 3.1 + 4.0));
        float fib1 = vn(vec2(x * 0.9 + 5.0, y * 21.0));
        float fib2 = vn(vec2(x * 24.0, y * 1.1 + 3.0));
        float grain = vn(vec2(x * 34.0, y * 34.0));
        vec3 hanji = vec3(0.885, 0.855, 0.775);
        vec3 paper = hanji * (0.90 + 0.09 * n1 + 0.045 * n2) * (0.955 + 0.075 * fib1) * (0.97 + 0.05 * fib2) * (0.985 + 0.03 * grain);
        paper *= mix(vec3(1.0), vec3(1.025, 1.0, 0.955), smoothstep(-4.0, 5.0, x * 0.55 + y * 0.55));
        paper *= mix(vec3(0.965, 0.985, 1.025), vec3(1.0), smoothstep(-5.0, 3.0, x * 0.55 - y * 0.45));
        float edge = min(min(vUv.x, 1.0 - vUv.x) * uW, min(vUv.y, 1.0 - vUv.y) * uH);
        paper *= 0.93 + 0.07 * smoothstep(0.0, 0.9, edge);

        // ---- the golden crossings: the great darkness upper left, the small darkness lower right
        vec2 c1 = vec2(-1.34, 0.76);
        vec2 c2 = vec2( 1.34, -0.73);
        float rOrb = 0.80;
        vec2 q = p - c1;
        float r = length(q);
        float th = atan(q.y, q.x);

        // ---- flow coordinates — potential flow past a round obstacle: streamlines psi, equipotentials phi
        float a2 = 0.62;
        float rr = max(r * r, a2 * 1.02);
        float psi = q.y * (1.0 - a2 / rr) + 0.20 * log(max(r, 0.32));
        float phi = q.x * (1.0 + a2 / rr) - 0.20 * th;
        float kS = 4.6, kP = 4.0;
        float tS = psi * kS, tP = phi * kP;
        float dS = nearInt(tS), dP = nearInt(tP);
        float mS = 1.0 - step(0.5, mod(floor(tS + 0.5) + 100.0, 5.0));
        float mP = 1.0 - step(0.5, mod(floor(tP + 0.5) + 100.0, 5.0));
        float wS = 0.052 + 0.034 * mS;
        float wP = 0.052 + 0.034 * mP;
        float brk = 0.62 + 0.38 * smoothstep(0.18, 0.72, vn(vec2(phi * 1.25, psi * 1.05) * 2.2));
        float lS = exp(-pow(dS / wS, 2.0)) * brk;
        float lP = exp(-pow(dP / wP, 2.0)) * (0.72 + 0.28 * vn(vec2(phi * 2.1, psi * 1.7) * 1.6));
        float inOrb = smoothstep(rOrb + 0.025, rOrb - 0.025, r);
        float outOrb = 1.0 - inOrb;
        float netInk = outOrb * (lS * (0.30 + 0.42 * mS) + lP * (0.26 + 0.38 * mP));
        // streamlines thin out where they crowd too tightly right at the rim
        netInk *= 0.55 + 0.45 * smoothstep(0.0, 0.10, r - rOrb);

        // particle tracks — dotted and dashed trails on a few streamlines, vanishing into the darkness
        float laneId = floor(tS + 0.5);
        float lane = step(0.60, h21(vec2(laneId, 17.0)));
        float along = q.x * 1.10 + laneId * 0.37;
        float dots = smoothstep(0.58, 0.88, sin(along * 9.5) * 0.5 + 0.5) * smoothstep(0.72, 0.96, sin(along * 2.1 + 1.0) * 0.5 + 0.5);
        float dashes = smoothstep(0.55, 0.80, sin(along * 5.5 + 2.0) * 0.5 + 0.5) * step(0.80, h21(vec2(laneId, 41.0)));
        float trail = outOrb * exp(-pow(dS / 0.075, 2.0)) * lane * max(dots * 0.36, dashes * 0.30) * smoothstep(0.05, 0.30, r - rOrb);

        // ---- inside the darkness: rings and rays crowding until the paper is gone
        float sR = log(max(r, 0.05)) * 11.5;
        float ringL = exp(-pow(nearInt(sR) / 0.090, 2.0));
        float tAng = th / (2.0 * PI) * 26.0;
        float radL = exp(-pow(nearInt(tAng) / 0.080, 2.0));
        float orbInk = inOrb * (ringL * 0.52 + radL * 0.30) * (0.80 + 0.20 * vn(q * 4.5));
        float core = inOrb * smoothstep(0.47, 0.14, r + 0.06 * (vn(q * 7.0) - 0.5));

        // ---- the dial: rim, light seam, outer graduations
        float rim = exp(-pow((r - rOrb) / 0.019, 2.0));
        float seam = exp(-pow((r - (rOrb + 0.055)) / 0.011, 2.0));
        float nt = 64.0;
        float ta = th / (2.0 * PI) * nt;
        float tickAng = nearInt(ta) / nt * 2.0 * PI * r;
        float majT = 1.0 - step(0.5, mod(floor(ta + 0.5) + 100.0, 4.0));
        float tLen = 0.055 + 0.085 * majT;
        float band = smoothstep(rOrb + 0.028, rOrb + 0.042, r) * (1.0 - smoothstep(rOrb + 0.028 + tLen - 0.012, rOrb + 0.028 + tLen, r));
        float ticks = exp(-pow(tickAng / 0.011, 2.0)) * band * (0.62 + 0.30 * majT);

        // ---- the small darkness at the other golden corner: pool, two rings, eight ticks, a minium point
        vec2 q2 = p - c2;
        float r2 = length(q2);
        float th2 = atan(q2.y, q2.x);
        float inS = smoothstep(0.128, 0.104, r2 + 0.020 * (vn(q2 * 26.0 + 3.0) - 0.5));
        float ring2 = exp(-pow((r2 - 0.158) / 0.007, 2.0)) * 0.62 + exp(-pow((r2 - 0.205) / 0.006, 2.0)) * 0.42;
        float ta2 = th2 / (2.0 * PI) * 8.0;
        float tick2 = exp(-pow(nearInt(ta2) * 0.785 * r2 / 0.011, 2.0)) * smoothstep(0.108, 0.125, r2) * (1.0 - smoothstep(0.225, 0.245, r2));
        float dot2 = smoothstep(0.032, 0.014, r2);

        // ---- survey crosses at the nodes of the net
        vec2 gp = p / 1.42;
        vec2 gc = floor(gp);
        vec2 gf = fract(gp);
        float gh = h21(gc + 13.0);
        vec2 mp = vec2(h21(gc + 3.7), h21(gc + 8.1)) * 0.60 + 0.20;
        vec2 dm = (gf - mp) * 1.42;
        float md = length(dm);
        float mOn = step(0.44, gh);
        float mRing = exp(-pow((md - 0.050) / 0.006, 2.0));
        float mAx = max(step(abs(dm.x), 0.006) * step(abs(dm.y), 0.088), step(abs(dm.y), 0.006) * step(abs(dm.x), 0.088));
        float mDot = smoothstep(0.016, 0.007, md);
        float mAll = mOn * max(max(mRing * 0.78, mAx * 0.82), mDot);
        mAll *= smoothstep(0.94, 1.12, r) * smoothstep(0.26, 0.36, r2) * smoothstep(0.30, 0.48, edge);
        float mRed = mAll * step(0.82, h21(gc + 21.0));

        // ---- axis lines: two ink verticals (through both crossings) and two horizontals — minium above, ink below
        float vln = (exp(-pow((x + 1.34) / 0.015, 2.0)) + exp(-pow((x - 1.34) / 0.015, 2.0))) * (0.62 + 0.24 * vn(vec2(x * 5.0, y * 1.1)));
        float hRed = exp(-pow((y - 0.76) / 0.012, 2.0)) * (0.74 + 0.24 * vn(vec2(x * 1.4, y * 9.0)));
        float hInk = exp(-pow((y + 0.73) / 0.014, 2.0)) * (0.62 + 0.24 * vn(vec2(x * 1.3, y * 8.0)));

        // ---- margin graduations and corner brackets
        float ex = min(x + uW * 0.5, uW * 0.5 - x);
        float ey = min(y + uH * 0.5, uH * 0.5 - y);
        float txp = x / 0.305;
        float txd = nearInt(txp) * 0.305;
        float txMaj = 1.0 - step(0.5, mod(floor(txp + 0.5) + 100.0, 5.0));
        float tLenX = 0.045 + 0.055 * txMaj;
        float tickX = exp(-pow(txd / 0.0075, 2.0)) * (1.0 - smoothstep(tLenX - 0.008, tLenX, ey));
        float typ = y / 0.305;
        float tyd = nearInt(typ) * 0.305;
        float tyMaj = 1.0 - step(0.5, mod(floor(typ + 0.5) + 100.0, 5.0));
        float tLenY = 0.045 + 0.055 * tyMaj;
        float tickY = exp(-pow(tyd / 0.0075, 2.0)) * (1.0 - smoothstep(tLenY - 0.008, tLenY, ex));
        float cbH = exp(-pow((ey - 0.20) / 0.0075, 2.0)) * step(ex, 0.20);
        float cbV = exp(-pow((ex - 0.20) / 0.0075, 2.0)) * step(ey, 0.20);
        float corner = max(cbH, cbV) * step(ex, 0.24) * step(ey, 0.24);

        // ---- compose: ink darkens the hanji; minium red is laid on top only where it belongs
        float ink = max(max(netInk + trail, orbInk), core * 0.97);
        ink = max(ink, rim * 0.85);
        ink = max(ink, ticks * 0.78);
        ink = max(ink, inS * 0.94);
        ink = max(ink, ring2 * 0.55 + tick2 * 0.42);
        ink = max(ink, mAll * (1.0 - step(0.82, h21(gc + 21.0))) * 0.88);
        ink = max(ink, vln * 0.66);
        ink = max(ink, hInk * 0.68);
        ink = max(ink, tickX * 0.55 + tickY * 0.55);
        ink = max(ink, corner * 0.62);

        float red = max(max(dot2, mRed * 0.90), hRed * 0.86);

        vec3 col = paper * (1.0 - 0.93 * clamp(ink, 0.0, 1.0));
        col = mix(col, vec3(0.70, 0.215, 0.125), clamp(red, 0.0, 1.0) * 0.88);
        col += vec3(0.98, 0.95, 0.86) * seam * 0.22 * outOrb;
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}


/* ---------------------------------------------------- room 53 wall painting */
// The side walls of room LIX are painted in the shader itself: a thin sheet of hanji laid slightly out of
// register (+3.2°) over a deep indigo sheet (−2.8°), so that where the two overlap their laid lines fall
// out of step and beat into a moiré of slow waves — a pattern that exists only where both sheets are
// present. Along a diagonal fold the papers part into a hair-thin slit where a fine gold-ochre light
// catches, broken and resumed, with flakes of gold leaf and dust around it. From openings along the slit
// the night's moisture seeps out first, wide and fast, leaving pale tide lines, and ink follows more
// slowly, dense and dark, in blue-violet blooms with layered rims and feathered edges.

function twoSheetsWallMaterial() {
  // room 53 — night between two sheets: deep indigo under thin translucent hanji; gold in the slit.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform float uW; uniform float uH; varying vec2 vUv;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
      float gs(float t, float s){ t = t / s; return exp(-t * t); }

      // one seeping opening along the slit: moisture (wide, fast), ink (slow, dense) with rims and feather
      void seep(float sw, float nw, float xc, float R, float ph, float drift, float fine, float fiber,
                out float wet, out float tide, out float fill, out float rim, out float feather, out float thinS){
        float s_ = sw - xc;
        float n_ = nw - drift + 0.10 * sin(s_ / 0.85 + ph) + 0.05 * sin(s_ / 0.33 + ph * 1.9);
        float ss_ = s_ / 1.58;
        float d = sqrt(ss_ * ss_ + n_ * n_);
        float ang = atan(n_, s_);
        float rag = 1.0 + 0.060 * sin(3.0 * ang + ph * 2.0) + 0.048 * sin(5.0 * ang - ph)
                  + 0.034 * sin(9.0 * ang + ph * 3.1) + 0.020 * sin(15.0 * ang + ph * 4.3);
        d = d * rag + 0.10 * (fine - 0.5) + 0.06 * (fiber - 0.5);

        // moisture: runs far ahead, faster
        float Rm = R * (1.60 + 0.22 * sin(ph * 1.7));
        wet = smoothstep(Rm * 1.05, Rm * 0.42, d);
        float sn5 = sin(ang * 5.0 + ph);
        float tl = gs(d - Rm * (1.0 + 0.07 * (fiber - 0.5)), 0.035 + 0.02 * fine) * (0.42 + 0.58 * sn5 * sn5) * (0.55 + 0.45 * fiber);
        float tl2 = gs(d - Rm * 1.62, 0.040 + 0.02 * fine) * 0.26 * (0.4 + 0.6 * fiber);
        tide = max(tl, tl2);

        // ink: slower, denser, with several fronts and rims
        fill = pow(smoothstep(R * 1.03, R * 0.16, d), 1.25) * (0.84 + 0.32 * fiber);
        float g0 = 0.40 + 0.60 * clamp((sin(ang * 3.0 + ph) * 0.5 + 0.5) * 1.5, 0.0, 1.0);
        float g1 = 0.40 + 0.60 * clamp((sin(ang * 4.0 + ph * 2.0) * 0.5 + 0.5) * 1.5, 0.0, 1.0);
        float g2 = 0.40 + 0.60 * clamp((sin(ang * 5.0 + ph * 3.0) * 0.5 + 0.5) * 1.5, 0.0, 1.0);
        rim = gs(d - R * 0.44, 0.026) * 0.10 * g0
            + gs(d - R * 0.72, 0.038) * 0.24 * g1
            + gs(d - R * 1.00, 0.060) * 0.56 * g2;
        rim *= (0.68 + 0.32 * fiber);
        // feathery capillary fringe breathing just past the front
        float fingers = clamp((sin(ang * 41.0 + ph * 6.0) * 0.5 + 0.5) * 1.3 + (fine - 0.42) * 1.8, 0.0, 1.0);
        feather = gs(d - R * 1.04, 0.10 + 0.08 * (fiber - 0.4)) * pow(fingers, 1.4) * 0.95;
        // thin translucent stain spreading wider than the dense body
        thinS = smoothstep(R * 1.26, R * 0.70, d) * 0.40 * (0.6 + 0.4 * fiber);
      }

      void main(){
        vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
        float x = p.x, y = p.y;
        float edge = min(min(vUv.x, 1.0 - vUv.x) * uW, min(vUv.y, 1.0 - vUv.y) * uH);

        // ---- shared noise fields
        float nA = vn(vec2(x * 0.42 + 1.3, y * 0.60 + 2.1));
        float nB = vn(vec2(x * 1.15 + 4.2, y * 1.55 + 0.7));
        float nC = vn(vec2(x * 3.4 + 9.1, y * 4.3 + 3.3));
        float nD = vn(vec2(x * 11.0 + 2.7, y * 12.0 + 5.5));
        float nE = vn(vec2(x * 1.7 + 21.0, y * 1.7 + 6.0));
        float fib1 = vn(vec2(x * 0.75 + 5.0, y * 15.0));
        float fib2 = vn(vec2(x * 16.0 + 2.0, y * 0.95 + 3.0));
        float fib3 = vn(vec2(x * 7.0 + 1.7, y * 8.0 + 8.1));

        // ---- sheet frames: the thin hanji (front) lies +3.2 deg, the deep indigo sheet (back) -2.8 deg
        float cA = cos(0.056), sA = sin(0.056);
        vec2 qA = vec2(cA * x + sA * y, -sA * x + cA * y);
        float cB = cos(-0.049), sB = sin(-0.049);
        vec2 qB = vec2(cB * x + sB * y, -sB * x + cB * y);

        // ---- deckle edges (torn edges of both sheets)
        float sdA = max(abs(qA.x) - 5.50, abs(qA.y) - 2.34);
        float wobA = (nC - 0.5) * 0.15 + (nD - 0.5) * 0.05 + 0.040 * sin(y * 0.85 + 0.6) + 0.026 * sin(x * 1.15 + 1.9);
        float dA = sdA + wobA;
        float maskA = smoothstep(0.014, -0.014, dA);
        float sdB = max(abs(qB.x) - 5.88, abs(qB.y) - 2.56);
        float wobB = (nC * 0.7 + nB * 0.3 - 0.5) * 0.14 + (nD - 0.5) * 0.05 + 0.034 * sin(y * 0.75 + 2.2) + 0.022 * sin(x * 1.05 + 0.4);
        float dB = sdB + wobB;
        float maskB = smoothstep(0.014, -0.014, dB);

        // ---- the floor of the night below both sheets
        vec3 floorCol = vec3(0.016, 0.020, 0.030) * (0.8 + 0.5 * nA);

        // ---- back sheet — the indigo night
        float gx_ = (x - 3.5) / 3.0, gy_ = (y - 1.2) / 1.9;
        float glow = exp(-(gx_ * gx_ + gy_ * gy_)) * (0.50 + 0.65 * nA);
        glow = clamp(glow, 0.0, 1.0);
        float deep = smoothstep(0.15, 0.95, 0.55 * (0.5 - x / 12.2) + 0.45 * (0.5 - y / 5.4) + 0.35 * (nA - 0.5));
        vec3 indM = vec3(0.050, 0.082, 0.170);
        vec3 indHi = vec3(0.105, 0.155, 0.275);
        vec3 indD = vec3(0.020, 0.032, 0.080);
        float cloud = smoothstep(0.32, 0.68, nA * 0.6 + nB * 0.4);
        vec3 back = mix(indM, indHi, 0.55 * cloud);
        back = mix(back, indD, 0.52 * deep);
        back = mix(back, indHi, 0.55 * glow);
        back *= 0.84 + 0.32 * nE;

        // ribs and chain lines of the indigo mould, and its two soft creases
        float warpB = (nE - 0.5) * 21.0 + ((nB + nD) * 0.5 - 0.5) * 11.0 + 0.7;
        float phB = 6.2831853 * qB.y / 0.098 + warpB;
        float ridgeB = pow(0.5 + 0.5 * cos(phB), 4.0);
        float sheen = 0.30 + 0.70 * clamp(glow * 1.15 + 0.20 * cloud, 0.0, 1.0);
        back += indHi * (0.20 * ridgeB * sheen);
        float triB = abs(fract(qB.x / 2.85 + 0.81) - 0.5) * 2.0;
        back += indHi * (0.14 * gs(triB, 0.030) * sheen);
        float cr1 = qB.y - (0.62 * qB.x - 1.7) + (nC - 0.5) * 0.30;
        back *= 1.0 + 0.17 * (cr1 / 0.15) * gs(cr1, 0.15);
        back += indHi * (0.08 * gs(cr1, 0.025));
        float cr2 = qB.y - (-0.45 * qB.x + 0.9) + (nC - 0.5) * 0.30;
        back *= 1.0 + 0.17 * (cr2 / 0.15) * gs(cr2, 0.15);
        back += indHi * (0.08 * gs(cr2, 0.025));
        // pale fibres of the indigo sheet
        back += vec3(0.16, 0.25, 0.42) * (0.34 * smoothstep(0.80, 0.98, fib3) * (0.45 + 0.55 * sheen));
        back += indHi * (0.16 * gs(dB, 0.030));

        // ---- front sheet — thin hanji
        float warm = smoothstep(0.20, 0.95, 0.52 * (0.5 - x / 12.2) + 0.42 * (0.5 - y / 5.4) + 0.42 * (nA - 0.5));
        vec3 hanji = vec3(0.640, 0.600, 0.515);
        vec3 hanjiHi = vec3(0.840, 0.795, 0.685);
        vec3 front = mix(hanji, hanjiHi, 0.60 * warm);
        front *= 0.885 + 0.215 * warm;
        front *= 0.93 + 0.13 * nB;
        float aged = smoothstep(-0.55, 0.0, dA) * (0.55 + 0.45 * nC);
        front = mix(front, vec3(0.585, 0.530, 0.415), 0.22 * aged);
        front *= 0.90 + 0.16 * smoothstep(0.30, 0.95, fib1);
        front *= 1.0 - 0.10 * smoothstep(0.55, 0.95, fib2);
        front += vec3(0.90, 0.86, 0.76) * (0.09 * smoothstep(0.82, 0.99, fib3));

        // ---- the main fold and the soft second fold (across the hanji)
        float f1 = y - (0.165 * x + 0.235 * sin(x * 0.40 + 0.5) + 0.060 * sin(x * 1.30 + 1.9) + 0.10 * (nE - 0.5));
        float f2 = y - (-0.125 * x + 0.32 + 0.12 * sin(x * 0.46 + 2.1) + 0.08 * (vn(vec2(x * 0.8 + 13.0, 7.0)) - 0.5));
        float w1 = 0.17, w2 = 0.36;
        float foldShade = 0.20 * (f1 / w1) * gs(f1, w1) + 0.42 * 0.20 * (f2 / w2) * gs(f2, w2)
                        + 0.030 * clamp(f1 / 0.10, -1.0, 1.0) + 0.012 * clamp(f2 / 0.22, -1.0, 1.0);
        float foldHi = 0.085 * gs(f1, 0.024) + 0.036 * gs(f2, 0.040);

        // ---- laid lines of the hanji — they meet the indigo ribs as a moiré
        float warpF = (nA - 0.5) * 23.0 + (nB - 0.5) * 12.0 + (nC - 0.5) * 2.6 + 1.6 * clamp(f1 / 0.11, -1.0, 1.0);
        float phF = 6.2831853 * qA.y / 0.094 + warpF;
        float ridgeF = pow(0.5 + 0.5 * cos(phF), 3.0);
        float triF = abs(fract(qA.x / 3.10 + 0.62) - 0.5) * 2.0;
        float chainF = gs(triF, 0.028);
        float ribVis = 0.38 + 0.62 * smoothstep(0.30, 0.68, nB);
        front *= 1.0 + foldShade;
        front *= 1.0 - 0.075 * ridgeF * ribVis - 0.045 * chainF;
        front += hanjiHi * (foldHi * (0.55 + 0.45 * warm));
        // loose edge catches the light
        front += hanjiHi * ((0.16 * gs(dA + 0.10, 0.10) + 0.10 * gs(dA, 0.020)) * maskA);

        // ---- shadow of the front sheet on the night below
        vec2 qAs = vec2(cA * (x + 0.10) + sA * (y - 0.12), -sA * (x + 0.10) + cA * (y - 0.12));
        float sdAs = max(abs(qAs.x) - 5.50, abs(qAs.y) - 2.34) + wobA;
        float shadowF = smoothstep(0.075, -0.075, sdAs) * (1.0 - maskA);
        vec3 under = mix(floorCol, back, maskB);
        under *= 1.0 - 0.52 * shadowF * (0.35 + 0.65 * maskB);
        under *= 1.0 - 0.32 * exp(-max(dA, 0.0) / 0.06) * (1.0 - maskA);

        // ---- the translucent hanji over the night
        float thick = 0.5 + 0.5 * smoothstep(0.30, 0.70, nA);
        float tF = 0.60 * (0.76 + 0.48 * thick) * maskB + 0.16 * (1.0 - maskB);
        float tMod = 1.0 - 0.24 * ridgeF;
        vec3 cool = vec3(1.0 - 0.150 * maskB, 1.0 - 0.105 * maskB, 1.0);
        vec3 compOver = front * cool * (1.0 - tF) * (1.0 - 0.14 * maskB) + under * tF * tMod;
        compOver = mix(compOver, under * 0.70 + front * 0.30, 0.07 * maskB);
        compOver += indHi * (0.16 * glow * maskB);
        vec3 col = mix(under, compOver, maskA);

        // ---- moiré: where only the two sheets overlap, cos(phF - phB)
        float moireAmp = 0.085 + 0.155 * smoothstep(0.25, 0.70, nB);
        float moire = cos(phF - phB + 0.45) * maskA * maskB;
        col *= 1.0 + moireAmp * (moire + 0.20 * cos(2.0 * (phF - phB) + 0.9) * maskA * maskB);
        col += vec3(0.93, 0.725, 0.34) * (0.040 * pow(max(moire, 0.0), 2.0));
        col *= 1.0 - 0.050 * max(-moire, 0.0) * maskB;

        // ---- moisture and ink seeping out of the slit at different speeds
        float wu = (vn(vec2(x * 1.35 + 11.0, y * 1.35 + 2.0)) - 0.5) * 0.9 + (nC - 0.5) * 0.14;
        float wv = (vn(vec2(x * 1.35 + 5.0, y * 1.35 + 17.0)) - 0.5) * 0.9 + (nD - 0.5) * 0.10;
        float xs = x + wu, ys = y + wv;
        float fine = nC * 0.55 + nD * 0.45;
        float fiber = nE;
        float nW = ys - (0.165 * xs + 0.235 * sin(xs * 0.40 + 0.5) + 0.060 * sin(xs * 1.30 + 1.9));

        float wetM = 0.0, tideM = 0.0, fillM = 0.0, rimM = 0.0, featherM = 0.0, thinM = 0.0;
        float a1, a2, a3, a4, a5, a6;
        seep(xs, nW, -3.50, 0.42, 0.31, -0.08, fine, fiber, a1, a2, a3, a4, a5, a6);
        wetM = max(wetM, a1); tideM = max(tideM, a2); fillM = max(fillM, a3); rimM = max(rimM, a4); featherM = max(featherM, a5); thinM = max(thinM, a6);
        seep(xs, nW, -2.20, 0.74, 1.17, 0.10, fine, fiber, a1, a2, a3, a4, a5, a6);
        wetM = max(wetM, a1); tideM = max(tideM, a2); fillM = max(fillM, a3); rimM = max(rimM, a4); featherM = max(featherM, a5); thinM = max(thinM, a6);
        seep(xs, nW, -0.85, 0.62, 2.42, -0.05, fine, fiber, a1, a2, a3, a4, a5, a6);
        wetM = max(wetM, a1); tideM = max(tideM, a2); fillM = max(fillM, a3); rimM = max(rimM, a4); featherM = max(featherM, a5); thinM = max(thinM, a6);
        seep(xs, nW, 0.45, 0.46, 3.63, 0.08, fine, fiber, a1, a2, a3, a4, a5, a6);
        wetM = max(wetM, a1); tideM = max(tideM, a2); fillM = max(fillM, a3); rimM = max(rimM, a4); featherM = max(featherM, a5); thinM = max(thinM, a6);
        seep(xs, nW, 1.70, 0.33, 4.41, -0.04, fine, fiber, a1, a2, a3, a4, a5, a6);
        wetM = max(wetM, a1); tideM = max(tideM, a2); fillM = max(fillM, a3); rimM = max(rimM, a4); featherM = max(featherM, a5); thinM = max(thinM, a6);
        seep(xs, nW, 2.70, 0.18, 5.20, 0.10, fine, fiber, a1, a2, a3, a4, a5, a6);
        wetM = max(wetM, a1); tideM = max(tideM, a2); fillM = max(fillM, a3); rimM = max(rimM, a4); featherM = max(featherM, a5); thinM = max(thinM, a6);
        seep(xs, nW, -1.45, 0.17, 0.92, -0.12, fine, fiber, a1, a2, a3, a4, a5, a6);
        wetM = max(wetM, a1); tideM = max(tideM, a2); fillM = max(fillM, a3); rimM = max(rimM, a4); featherM = max(featherM, a5); thinM = max(thinM, a6);
        seep(xs, nW, 3.15, 0.13, 2.05, 0.06, fine, fiber, a1, a2, a3, a4, a5, a6);
        wetM = max(wetM, a1); tideM = max(tideM, a2); fillM = max(fillM, a3); rimM = max(rimM, a4); featherM = max(featherM, a5); thinM = max(thinM, a6);

        // apply moisture: wet paper darkens slightly & cools; then the tide lines
        col = mix(col, col * vec3(0.72, 0.78, 0.86), 0.22 * wetM * maskA);
        col = mix(col, vec3(0.740, 0.710, 0.620), 0.30 * tideM * maskA * (0.55 + 0.45 * maskB));
        // apply ink: thin violet stain first, then the body, then rims & feather
        vec3 inkV = vec3(0.130, 0.115, 0.215);
        vec3 inkD = vec3(0.020, 0.022, 0.036);
        col = mix(col, inkV, 0.32 * thinM * maskA);
        float seamB = gs(f1, 0.085 + 0.06 * fiber);
        float body = clamp((fillM * 0.74 + rimM * 0.82 + 0.26 * fillM * seamB) * maskA, 0.0, 0.985);
        vec3 inkCol = inkD * (0.50 + 0.50 * clamp(fillM, 0.0, 1.0)) + inkV * (0.26 * (1.0 - clamp(fillM, 0.0, 1.0)));
        col = col * (1.0 - body) + inkCol * body;
        col = mix(col, inkV, 0.40 * featherM * maskA);
        col = mix(col, inkD, 0.30 * clamp(featherM * rimM * 2.0, 0.0, 1.0) * maskA);

        // ---- the slit of gold light between the sheets
        float openGate = smoothstep(-4.5, -3.3, x) * (1.0 - smoothstep(3.0, 4.3, x));
        float seg = 0.62 + 0.38 * clamp(sin(x / 0.62 + 0.4) * 0.65 + 0.42 * sin(x / 0.27 + 1.7), -1.0, 1.0);
        float gate = openGate * (0.42 + 0.58 * smoothstep(0.26, 0.70, seg)) * (0.80 + 0.20 * clamp(fiber * 1.6 - 0.25, 0.0, 1.0)) * maskA;
        float qS = f1 - 0.012 * sin(x / 0.21 + 0.3);
        // the lip of the lifted sheet throws a dark breath just beneath the light
        col *= 1.0 - 0.42 * gs(qS + 0.040, 0.022) * gate;
        float wS = 0.008 + 0.011 * clamp(0.5 + 0.5 * sin(x / 0.40 + 1.1), 0.0, 1.0);
        float core = gs(qS, wS);
        float halo1 = gs(qS, 0.075);
        float halo2 = gs(qS, 0.28);
        float bright = 0.70 + 0.30 * clamp(sin(x / 0.86 + 2.3) * 0.5 + 0.5, 0.0, 1.0);
        col += vec3(0.93, 0.725, 0.34) * (0.98 * core * gate * bright);
        col += vec3(0.99, 0.90, 0.63) * (0.75 * core * core * gate * bright);
        col += vec3(0.70, 0.51, 0.225) * (0.30 * halo1 * gate * bright + 0.11 * halo2 * gate * (0.4 + 0.6 * bright));

        // a second, fainter breath of light where the second fold crosses the gap
        float gate2 = gs(x + 0.6, 0.55) * gs(f2, 0.022) * (0.35 + 0.65 * clamp(fiber * 1.8 - 0.3, 0.0, 1.0)) * maskA;
        col += vec3(0.70, 0.51, 0.225) * (0.34 * gate2 + 0.16 * gs(x + 0.6, 0.70) * gs(f2, 0.09) * maskA);

        // ---- gold-leaf flecks and gold dust scattered around the slit
        vec2 gp = p / 0.21;
        vec2 gc = floor(gp);
        vec2 gf = fract(gp) - 0.5;
        float gh = h21(gc + 3.3);
        float band = gs(f1, 0.34) * openGate * maskA;
        float clump = 0.16 + 0.84 * max(0.0, 0.55 * sin(x / 0.55 + 1.3) + 0.45 * sin(x / 0.20 + 0.4) + 0.22);
        vec2 fpos = (gf - (vec2(h21(gc + 5.1), h21(gc + 7.7)) - 0.5) * 0.5) * 0.21;
        float flake = smoothstep(0.011, 0.003, length(fpos * vec2(1.0, 1.30))) * step(0.74, gh) * band * min(clump, 1.0);
        float dust = step(0.955, h21(gc + 31.0)) * smoothstep(0.05, 0.012, length(fpos)) * band * 0.8;
        col += vec3(0.93, 0.725, 0.34) * (flake * 1.05) + vec3(0.78, 0.55, 0.22) * (dust * 0.55);

        // ---- finish: the night thickens toward the corners; a hint of paper grain
        float vx_ = x / (uW * 0.62), vy_ = y / (uH * 0.62);
        float rv = sqrt(vx_ * vx_ + vy_ * vy_);
        col *= 1.0 - 0.30 * smoothstep(0.72, 1.30, rv);
        col *= 0.94 + 0.10 * smoothstep(0.0, 0.5, edge);
        col += (h21(floor(gl_FragCoord.xy * vec2(0.7, 0.7))) - 0.5) * 0.014;
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}


/* ---------------------------------------------------- room 54 wall painting */
// The side walls of room LX are painted in the shader itself: a dark smoked-wood table under a thick
// slab of glass that lies slightly askew. Light enters from the upper left and bends through the glass's
// slow swells, its frozen lenses and its bevelled edge; where the Jacobian of that map of light falls to
// zero, the light gathers into a thin web of caustics — double rings around each lens, a bright ring along
// the bevel crease, straight rays from the corners. A brass inlay line crosses the table and slips and
// bends where it passes under the glass; the glass tints the wood deep blue-green, holds air bubbles and
// a small fracture star with shell-like arcs, and catches a rim of total internal reflection.

function glassDepthWallMaterial() {
  // room 54 — the depth where light gathers: smoked wood, deep blue-green glass, pale gold caustic web.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform float uW; uniform float uH; varying vec2 vUv;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
      float gs(float t, float s){ t = t / s; return exp(-t * t); }
      float sdr(vec2 p, vec2 b, float r){ vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }

      // one smooth lens frozen in the glass: height potential's gradient (g) and Hessian (h) in slab units
      void lens(inout vec2 g, inout vec3 h, vec2 u, vec2 c, float lr, float lc){
        vec2 d = u - c; float ir = 1.0 / (lr * lr); float ex = exp(-dot(d, d) * ir);
        float kk = 2.0 * lc * ex * ir;
        g += -kk * d;
        h.x += kk * (2.0 * d.x * d.x * ir - 1.0);
        h.y += kk * (2.0 * d.y * d.y * ir - 1.0);
        h.z += kk * (2.0 * d.x * d.y * ir);
      }

      void main(){
        vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
        float x = p.x, y = p.y;
        float edge = min(min(vUv.x, 1.0 - vUv.x) * uW, min(vUv.y, 1.0 - vUv.y) * uH);

        // ---- shared noise fields
        float nB = vn(vec2(x * 0.95 + 4.2, y * 1.30 + 0.7));
        float nC = vn(vec2(x * 3.1 + 9.1, y * 3.8 + 3.3));
        float nD = vn(vec2(x * 9.0 + 2.7, y * 10.0 + 5.5));
        float nF = vn(vec2(x * 0.55 + 33.0, y * 0.55 + 17.0));

        // ---- the slab of glass: slightly askew, centered on the wall
        vec2 sc = vec2(0.10, -0.05);
        float sa = 0.055, cs = cos(sa), sn = sin(sa);
        vec2 q = vec2(cs * (x - sc.x) + sn * (y - sc.y), -sn * (x - sc.x) + cs * (y - sc.y));
        vec2 hsz = vec2(2.95, 2.36);
        float sd = sdr(q, hsz, 0.16) + (nC - 0.5) * 0.035 + (nD - 0.5) * 0.012;
        float mask = smoothstep(0.018, -0.018, sd);
        float bevelT = smoothstep(-0.40, -0.01, sd);      // 0 deep inside · 1 at the bevel
        vec2 u = q / hsz;

        // ---- the frozen lenses: gradient and Hessian of the height potential
        vec2 g = vec2(0.0); vec3 h = vec3(0.0);
        lens(g, h, u, vec2(-0.498, 0.624), 0.384, 2.65);
        lens(g, h, u, vec2(0.400, 0.446), 0.335, -2.50);
        lens(g, h, u, vec2(-0.034, 0.047), 0.428, 2.55);
        lens(g, h, u, vec2(0.632, -0.254), 0.314, -2.45);
        lens(g, h, u, vec2(-0.567, -0.403), 0.351, 2.75);
        lens(g, h, u, vec2(0.162, -0.770), 0.346, 2.60);
        lens(g, h, u, vec2(0.848, 0.067), 0.232, 2.50);
        lens(g, h, u, vec2(-0.237, 0.281), 0.209, -2.60);
        lens(g, h, u, vec2(-0.858, 0.062), 0.245, -2.50);
        lens(g, h, u, vec2(-0.351, 0.405), 0.124, 3.10);
        lens(g, h, u, vec2(0.126, -0.167), 0.111, -3.30);
        lens(g, h, u, vec2(0.544, 0.189), 0.131, 3.15);
        lens(g, h, u, vec2(-0.453, -0.116), 0.118, 3.20);
        lens(g, h, u, vec2(-0.074, -0.585), 0.114, -3.20);

        float JG = 0.120;
        float det = (1.0 + JG * h.x) * (1.0 + JG * h.y) - (JG * h.z) * (JG * h.z);
        float hsc = 1.0 + JG * (abs(h.x) + abs(h.y) + 2.0 * abs(h.z));
        float dn = det / (hsc * hsc);

        // ---- the table seen through thick glass: its lines bent by the slope there, and pinched by the bevel
        vec2 qr = q - (g * hsz) * 0.0125;
        qr = qr * (1.0 - 0.085 * bevelT);
        vec2 dq = qr - q;
        vec2 tw = p + mask * vec2(cs * dq.x - sn * dq.y, sn * dq.x + cs * dq.y);

        // ---- the smoked dark wood of the table (its grain runs with the brass inlay line)
        vec2 wg = vec2(tw.x * 0.92 + tw.y * 0.14, tw.y - 0.15 * tw.x);
        float w1 = vn(vec2(wg.x * 0.34 + 3.0, wg.y * 1.55 + 0.55 * sin(wg.x * 0.46 + 1.0)));
        float w2 = vn(vec2(wg.x * 0.88 + 11.0, wg.y * 4.6 + 1.2 * sin(wg.x * 0.63 + 2.2) + 2.2 * w1));
        float w3 = vn(vec2(wg.x * 2.5 + 5.0, wg.y * 13.0 + 3.0 * w1));
        float grain = 0.50 * w1 + 0.34 * w2 + 0.16 * w3;
        float streak = smoothstep(0.40, 0.78, grain);
        float lit = clamp(0.52 - tw.x * 0.048 + tw.y * 0.052, 0.05, 1.0);
        vec3 woodD = vec3(0.030, 0.025, 0.020);
        vec3 woodM = vec3(0.105, 0.084, 0.062);
        vec3 woodV = vec3(0.235, 0.168, 0.108);
        vec3 table = mix(woodD, woodM, smoothstep(0.22, 0.72, w2));
        table = mix(table, woodV, 0.62 * streak * lit);
        table *= 0.66 + 0.62 * lit;
        table = mix(table, vec3(0.050, 0.058, 0.066), 0.22 * smoothstep(0.55, 0.95, 0.5 - lit + 0.30 * (nF - 0.5)));

        // ---- the brass inlay line on the table, straight outside the glass and slipping where it goes under
        float bl = 0.150;
        float by0 = -0.42;
        float dl = (tw.y - (by0 + bl * tw.x)) * 0.9889;
        float bp = 0.50 + 0.50 * clamp(vn(vec2(tw.x * 1.15 + 7.0, 0.5)) * 0.7 + vn(vec2(tw.x * 3.2 + 2.0, 1.5)) * 0.45, 0.0, 1.0);
        float bcore = gs(dl, 0.020);
        float bhi = gs(dl - 0.028, 0.0055);
        float bthin = gs(dl + 0.072, 0.0045);
        float bsh = gs(dl - 0.060, 0.034);
        table *= 1.0 - 0.55 * bsh;
        table += vec3(0.93, 0.72, 0.36) * (0.80 * bcore * bp) + vec3(1.0, 0.88, 0.60) * (0.50 * bhi * bp) + vec3(0.80, 0.62, 0.30) * (0.30 * bthin);
        vec2 np = tw - vec2(1.35, by0 + bl * 1.35);
        float nail = gs(length(np), 0.034);
        table += vec3(0.93, 0.72, 0.36) * (0.85 * nail * bp) + vec3(1.0, 0.90, 0.62) * (0.45 * gs(length(np - vec2(-0.008, 0.010)), 0.012));

        // ---- the soft shadow the slab throws on the table beyond its edge (light from the upper left)
        float sdS = sdr(q - vec2(0.09, -0.13), hsz, 0.16);
        float shadow = (1.0 - mask) * smoothstep(0.55, -0.04, sdS) * 0.55;
        vec3 col = table * (1.0 - 0.62 * shadow);

        // ---- seen through the glass: the table tinted deep blue-green, thicker at the bevel
        vec3 gT = mix(vec3(0.78, 0.93, 0.87), vec3(0.50, 0.78, 0.72), clamp(0.32 + 0.68 * bevelT, 0.0, 1.0));
        vec3 inside = table * gT;
        inside += vec3(0.050, 0.115, 0.095) * (0.42 + 0.58 * lit) * (0.75 + 0.45 * w2);

        // ---- the rim: total internal reflection, the inner crease of the bevel, spectral threads
        float rimCore = gs(sd + 0.032, 0.014);
        float rimHalo = gs(sd + 0.10, 0.13);
        float bevFace = smoothstep(-0.075, -0.01, sd) * mask;
        inside += vec3(0.78, 0.95, 0.86) * (0.62 * rimCore + 0.10 * rimHalo + 0.075 * bevFace * (0.4 + 0.6 * clamp(-q.x * 0.22 + 0.5, 0.0, 1.0)));
        inside += vec3(0.52, 0.88, 0.93) * (0.11 * gs(sd + 0.195, 0.013));
        inside += vec3(1.0, 0.69, 0.40) * (0.10 * gs(sd + 0.165, 0.011));

        // ---- the web of light: the critical set of the map (Jacobian zero) across the slab
        float gate = 1.0 - smoothstep(-0.30, -0.08, sd);
        float core = gs(dn, 0.011);
        float halo = gs(dn, 0.050);
        float neg = smoothstep(0.02, -0.50, dn);
        float bRing = gs(sd + 0.175, 0.020) + 0.45 * gs(sd + 0.42, 0.016);
        inside += vec3(1.0, 0.88, 0.56) * (0.50 * core + 0.055 * halo + 0.022 * neg) * gate;
        inside += vec3(1.0, 0.96, 0.78) * (0.34 * core * core) * gate;
        inside += vec3(0.90, 0.97, 0.72) * (0.55 * bRing) * mask;
        // corner rays: short diagonals leaving the inner corners of the bevel
        vec2 aq = abs(q);
        float dxi = aq.x - (hsz.x - 0.175), dyi = aq.y - (hsz.y - 0.175);
        float ray = gs(dxi - dyi, 0.016) * smoothstep(-2.2, -0.05, dxi);
        inside += vec3(1.0, 0.90, 0.60) * (0.42 * ray) * gate;

        // ---- air bubbles frozen in the glass (sparse, each a small spherical mirror)
        vec2 bg = q / 0.47;
        vec2 bci = floor(bg);
        vec2 bf = fract(bg) - 0.5;
        float hb = h21(bci + 13.7);
        float pres = step(0.855, hb);
        vec2 bj = (vec2(h21(bci + 2.1), h21(bci + 7.7)) - 0.5) * 0.58;
        float br = mix(0.026, 0.098, h21(bci + 5.3));
        vec2 bq = (bf - bj) * 0.47;
        float bd = length(bq);
        float bring = gs(bd - br, 0.008 + br * 0.07) * pres;
        float bhl = gs(length(bq - vec2(-0.42, 0.46) * br), br * 0.40) * pres;
        float bcres = gs(bd - br * 0.84, br * 0.20) * smoothstep(0.10, 0.85, dot(bq / (bd + 0.0001), vec2(0.60, -0.62))) * pres;
        inside *= 1.0 - 0.55 * bring * mask;
        inside += vec3(0.92, 0.98, 0.90) * (0.85 * bhl) * mask + vec3(0.76, 0.93, 0.86) * (0.32 * bcres) * mask;

        // ---- the fracture: a small impact, a star of cracks, shell-like arcs around it
        vec2 fv = q - vec2(0.88, -1.20);
        float fr = length(fv);
        float fa = atan(fv.y, fv.x);
        float seg = 6.2831853 / 9.0;
        float i0 = floor((fa + 3.14159265 + 0.35) / seg);
        float da = mod(fa + 3.14159265 + 0.35, seg) - seg * 0.5;
        da += (vn(q * 3.4 + 7.1) - 0.5) * 0.20 * smoothstep(0.08, 0.5, fr);
        float ln = fr * abs(sin(da));
        float len = 0.45 + 0.75 * h21(vec2(i0, 3.1));
        float rGate = step(0.04, fr) * step(fr, len);
        float flick = 0.30 + 0.70 * clamp(sin(fa * 2.1 + 1.2) * 0.5 + 0.52, 0.0, 1.0);
        float rays = gs(ln, 0.009) * rGate * flick;
        float arcs = gs(fr - 0.36, 0.016) * smoothstep(0.15, 0.75, sin(fa * 3.0 + 0.6) * 0.5 + 0.5)
                   + 0.85 * gs(fr - 0.58, 0.014) * smoothstep(0.20, 0.80, sin(fa * 4.0 + 2.0) * 0.5 + 0.5)
                   + 0.70 * gs(fr - 0.82, 0.012) * smoothstep(0.30, 0.85, sin(fa * 5.0 + 4.0) * 0.5 + 0.5);
        float fcore = gs(fr, 0.032);
        inside += vec3(0.93, 0.975, 0.90) * ((0.80 * rays + 0.46 * arcs + 0.90 * fcore + 0.22 * gs(fr, 0.10)) * mask);
        inside += vec3(1.0, 0.90, 0.70) * (0.14 * gs(fr, 0.17) * mask);

        // ---- a very slow sheen crossing the top face
        float sheen = gs(dot(q, vec2(0.72, 0.69)) + 0.55, 0.55);
        inside += vec3(0.84, 0.96, 0.90) * (0.045 * sheen * mask);

        // ---- finish: the table darkens toward the edges; a hint of grain
        col = mix(col, inside, mask);
        float vx_ = x / (uW * 0.60), vy_ = y / (uH * 0.60);
        float rv = sqrt(vx_ * vx_ + vy_ * vy_);
        col *= 1.0 - 0.42 * smoothstep(0.70, 1.32, rv);
        col *= 0.92 + 0.12 * smoothstep(0.0, 0.5, edge);
        col += (h21(floor(gl_FragCoord.xy * vec2(0.7, 0.7))) - 0.5) * 0.012;
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}


/* ---------------------------------------------------- room 55 wall painting */
// The side walls of room LXI are painted in the shader itself: a square plate of black-lacquered steel
// lies on a dark brushed-steel workbench, held at its centre by a brass collar. On the plate, fine sand
// has settled along the nodal lines of the plate's own (4,5) standing wave — w = cos(4πu)cos(5πv) +
// cos(5πu)cos(4πv) — into thin, granular ridges: one great diamond, nested rounded rings inside it,
// wave-like partitions in the four corners. The ridge width follows the slope of the eigenfunction, so
// the lines thin where the plate changes steeply and scatter into clusters where several nodal lines
// meet. Light enters obliquely from the upper left; two soft diagonal bands cross the lacquer, lathe
// rings turn faintly about the centre, a faint arc of rosin dust marks the right rim, and a little sand
// has fallen from the lower-left edge onto the bench.

function chladniRidgeWallMaterial() {
  // room 55 — the ridge where silence settles: black lacquer, brass collar, (4,5) sand ridges.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform float uW; uniform float uH; varying vec2 vUv;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
      float gs(float t, float s){ t = t / s; return exp(-t * t); }
      float sdr(vec2 p, vec2 b, float r){ vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }

      void main(){
        float PI = 3.14159265;
        vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
        float x = p.x, y = p.y;
        float edge = min(min(vUv.x, 1.0 - vUv.x) * uW, min(vUv.y, 1.0 - vUv.y) * uH);

        // ---- shared noise
        float nB = vn(vec2(x * 0.95 + 4.2, y * 1.25 + 0.7));
        float nC = vn(vec2(x * 3.1 + 9.1, y * 3.8 + 3.3));
        float nD = vn(vec2(x * 11.0 + 2.7, y * 12.0 + 5.5));
        float nF = vn(vec2(x * 0.50 + 33.0, y * 0.50 + 17.0));

        // ---- the workbench: old dark brushed steel, hairline streaks, rare rust specks
        float bn1 = vn(vec2(x * 0.42 + 3.0, y * 21.0 + 7.0));
        float bn2 = vn(vec2(x * 1.35 + 1.2, y * 52.0 + 2.0));
        float bn3 = vn(vec2(x * 0.20 + 9.0, y * 3.2 + 1.0));
        vec3 bench = mix(vec3(0.020, 0.023, 0.028), vec3(0.072, 0.075, 0.080), 0.42 * bn1 + 0.32 * bn2 + 0.26 * bn3);
        float bLit = clamp(0.52 - x * 0.040 + y * 0.035, 0.0, 1.0);
        bench *= 0.62 + 0.70 * bLit;
        float rust = smoothstep(0.935, 1.0, vn(vec2(x * 2.3 + 13.0, y * 2.7 + 5.0)));
        bench += vec3(0.30, 0.10, 0.045) * (0.42 * rust);

        // ---- the plate: square, centred, gently aged edges
        vec2 pc = vec2(0.0, 0.05);
        float hs = 2.05;
        vec2 q = p - pc;
        float rough = (nC - 0.5) * 0.014 + (nD - 0.5) * 0.005;
        float sd = sdr(q, vec2(hs, hs), 0.040) + rough;
        float mask = smoothstep(0.016, -0.016, sd);

        // shadow the plate throws to the lower right on the bench (light from upper left)
        float sdS = sdr(q - vec2(0.12, -0.14), vec2(hs, hs), 0.040);
        float shadow = (1.0 - mask) * smoothstep(0.58, -0.03, sdS) * 0.62;
        vec3 col = bench * (1.0 - shadow);

        // ---- black lacquer over steel: blue-black to warm umber, lit from the upper left
        float lit = clamp(0.55 - q.x * 0.115 + q.y * 0.095, 0.0, 1.0);
        float cool = clamp(0.22 + q.x * 0.10 - q.y * 0.085, 0.0, 1.0);
        float mott = 0.55 * nB + 0.45 * nC;
        vec3 lacD = vec3(0.012, 0.016, 0.025);
        vec3 lacM = vec3(0.040, 0.041, 0.045);
        vec3 lacW = vec3(0.088, 0.072, 0.055);
        vec3 plate = mix(lacD, lacM, smoothstep(0.22, 0.78, mott));
        plate = mix(plate, lacW, 0.52 * lit * smoothstep(0.30, 0.86, mott));
        plate *= 0.48 + 0.92 * lit;
        plate += vec3(0.028, 0.048, 0.072) * (0.40 * cool * (1.0 - 0.5 * lit));

        // lathe lines turning about the centre
        float rr = length(q);
        float lathe = 0.5 + 0.5 * sin(rr * 92.0 + 2.6 * vn(q * 1.7) + atan(q.y, q.x) * 0.35);
        plate *= 0.92 + 0.11 * lathe;

        // two soft diagonal bands of the room's light across the lacquer
        float band1 = gs(dot(q, normalize(vec2(0.62, 0.78))) + 0.38, 0.95);
        float band2 = gs(dot(q, normalize(vec2(0.62, 0.78))) - 0.88, 1.40);
        plate += vec3(0.078, 0.072, 0.060) * (0.22 * band1 + 0.10 * band2) * (0.52 + 0.48 * lit);

        // ---- the (4,5) Chladni eigenfunction and its nodal lines
        vec2 u = q / hs;
        float w = cos(4.0 * PI * u.x) * cos(5.0 * PI * u.y) + cos(5.0 * PI * u.x) * cos(4.0 * PI * u.y);
        float wx = -4.0 * PI * sin(4.0 * PI * u.x) * cos(5.0 * PI * u.y) - 5.0 * PI * sin(5.0 * PI * u.x) * cos(4.0 * PI * u.y);
        float wy = -5.0 * PI * cos(4.0 * PI * u.x) * sin(5.0 * PI * u.y) - 4.0 * PI * cos(5.0 * PI * u.x) * sin(4.0 * PI * u.y);
        float gm = length(vec2(wx, wy)) / hs;                 // |∇w| in per-metre
        float dist = abs(w) / max(gm, 0.0007);                // ~distance to the nodal line in metres

        // grain-rough edge and the ridge width set by the slope (thin where steep, wide near nodes)
        float gn1 = vn(vec2(q.x * 13.0 + 7.0, q.y * 13.0 + 3.0));
        float gn2 = vn(vec2(q.x * 36.0 + 1.0, q.y * 33.0 + 9.0));
        float gn3 = vn(vec2(q.x * 4.8 + 2.0, q.y * 4.8 + 5.0));
        float rag = (gn1 - 0.5) * 0.026 + (gn2 - 0.5) * 0.011;
        float dR = dist + rag;
        float gN = smoothstep(1.20, 9.20, gm);
        float wR = mix(0.058, 0.019, gN) * (0.85 + 0.30 * gn3);
        float core = exp(-pow(dR / max(wR, 0.008), 2.0));
        float core2 = exp(-pow(dR / (wR * 2.05), 2.0));
        float speck = 0.56 + 0.44 * vn(q * 64.0 + 4.0);

        // light across the ridge: left/upper shoulder bright, right/lower shoulder shaded
        vec2 gnrm = normalize(vec2(wx, wy) + 1e-5);
        float shoulder = 0.5 + 0.5 * dot(gnrm, vec2(-0.66, 0.76));
        float shR = exp(-pow((dR - 0.012) / (wR * 1.15), 2.0)) * (1.0 - core);
        plate *= 1.0 - 0.34 * shR;

        vec3 sandC = vec3(0.74, 0.66, 0.52);
        vec3 sandHi = vec3(0.95, 0.90, 0.78);
        vec3 ridgeCol = mix(sandC, sandHi, clamp(0.46 * shoulder + 0.34 * lit, 0.0, 1.0));
        ridgeCol *= 0.58 + 0.48 * speck;
        float ridgeA = clamp(core * (0.72 + 0.28 * speck) + 0.07 * core2, 0.0, 1.0);
        plate = mix(plate, ridgeCol, ridgeA * 0.96);
        // coarse glints on the ridge
        float glint = smoothstep(0.86, 0.995, vn(q * 84.0 + 3.0)) * core;
        plate += sandHi * (0.42 * glint);

        // ---- where several nodal lines meet: powder cannot close up and scatters into small clusters
        vec2 cg = q / 0.048;
        vec2 ci = floor(cg), cf = fract(cg) - 0.5;
        float ch = h21(ci + 5.7);
        vec2 cj = (vec2(h21(ci + 1.3), h21(ci + 7.1)) - 0.5) * 0.78;
        float cr = mix(0.09, 0.30, h21(ci + 3.9));
        float cd = length(cf - cj);
        float clusterDot = (1.0 - smoothstep(cr * 0.22, cr, cd)) * step(0.52, ch);
        float clusterMask = smoothstep(2.20, 0.70, gm) * smoothstep(0.70, 0.16, abs(w));
        plate = mix(plate, mix(sandC, sandHi, 0.35) * 0.94, clusterDot * clusterMask * 0.90);

        // ---- faint haze of powder lifted over the antinodes, with a few loose specks
        float ant = smoothstep(0.52, 1.0, abs(w) * 0.5);
        float haze = ant * (0.10 + 0.05 * vn(q * 7.5 + 2.0));
        plate += vec3(0.42, 0.39, 0.34) * (0.44 * haze) * mask;
        vec2 fg = q / 0.095;
        vec2 fi = floor(fg), ff = fract(fg) - 0.5;
        float fh = h21(fi + 9.3);
        vec2 fj = (vec2(h21(fi + 4.1), h21(fi + 2.7)) - 0.5) * 0.72;
        float fdot = gs(length(ff - fj), 0.055) * step(0.955, fh) * ant;
        plate += sandHi * (0.55 * fdot);

        // ---- the rim of the plate: upper and left edges catch a thin bright line, lower and right sink
        float border = min(hs - abs(q.x), hs - abs(q.y));
        float rimLine = gs(border - 0.006, 0.010) * mask;
        float rimW = clamp(0.46 - q.x / hs * 0.55 + q.y / hs * 0.55, 0.0, 1.0);
        plate += vec3(0.66, 0.68, 0.64) * (rimLine * (0.16 + 0.72 * rimW));

        // ---- rosin dust arc inside the right rim, where the bow touched
        float ang = atan(q.y, q.x);
        float rArc = gs(rr - hs * 0.885, 0.020);
        float arcSpan = smoothstep(0.30, 0.12, abs(ang - 0.02)) + 0.55 * smoothstep(0.18, 0.05, abs(ang + 0.52));
        float arcNoise = smoothstep(0.20, 0.78, vn(vec2(ang * 17.0, rr * 36.0)));
        plate += vec3(0.82, 0.70, 0.44) * (0.46 * rArc * arcSpan * arcNoise) * mask;

        // ---- brass collar at the centre: outer rim, inner ring, dark recess, hex nut, steel axle
        float cr0 = rr;
        float cLit = clamp(0.56 - q.x * 3.4 + q.y * 3.4, 0.0, 1.0);
        float rimO = gs(cr0 - 0.176, 0.014);
        float rimI = gs(cr0 - 0.146, 0.009);
        float inner = smoothstep(0.150, 0.140, cr0);
        // small shadow cast around the collar
        plate *= 1.0 - 0.48 * gs(length(q - vec2(0.025, -0.030)) - 0.178, 0.045) * (1.0 - rimO) * mask;
        plate = mix(plate, vec3(0.014, 0.013, 0.012), inner * 0.86);
        vec3 brass = mix(vec3(0.30, 0.21, 0.08), vec3(0.88, 0.68, 0.30), cLit);
        brass += vec3(1.0, 0.88, 0.55) * (0.45 * gs(cr0 - 0.168, 0.007) * cLit);
        plate = mix(plate, brass, clamp(rimO + rimI, 0.0, 1.0));
        float hd = max(max(abs(q.x), abs(q.x) * 0.5 + abs(q.y) * 0.866), abs(-q.x * 0.5 + abs(q.y) * 0.866));
        float hexM = smoothstep(0.092, 0.086, hd);
        vec3 hexC = mix(vec3(0.075, 0.073, 0.070), vec3(0.40, 0.385, 0.35), clamp(0.50 - q.x * 4.5 + q.y * 4.5, 0.0, 1.0));
        plate = mix(plate, hexC, hexM);
        float ax = smoothstep(0.034, 0.028, cr0);
        plate = mix(plate, mix(vec3(0.035, 0.035, 0.040), vec3(0.62, 0.60, 0.54), cLit), ax);
        plate += vec3(1.0, 0.94, 0.78) * (0.55 * gs(length(q - vec2(-0.012, 0.014)), 0.008) * (1.0 - 0.35 * hexM));

        // ---- a little sand that slid from the lower-left edge onto the bench
        vec2 hc = pc + vec2(-hs - 0.10, -hs - 0.28);
        vec2 hp = (p - hc) * vec2(0.82, 1.65);
        float hd2 = length(hp) + (gn1 - 0.5) * 0.055 + (gn2 - 0.5) * 0.03;
        float heap = smoothstep(0.26, 0.015, hd2);
        float hDust = exp(-dot(hp, hp) / 0.22);
        col += vec3(0.78, 0.70, 0.55) * (0.82 * heap + 0.26 * hDust) * (1.0 - mask) * (0.72 + 0.28 * speck);

        // ---- finish
        col = mix(col, plate, mask);
        float vx_ = x / (uW * 0.60), vy_ = y / (uH * 0.60);
        float rv = sqrt(vx_ * vx_ + vy_ * vy_);
        col *= 1.0 - 0.42 * smoothstep(0.70, 1.32, rv);
        col *= 0.92 + 0.12 * smoothstep(0.0, 0.5, edge);
        col += (h21(floor(gl_FragCoord.xy * vec2(0.7, 0.7))) - 0.5) * 0.012;
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}






/* ---------------------------------------------------- room 56 wall painting */
// The side walls of room LXII are painted in the shader itself: on a dark slate table a round glass dish
// holds a pool of black ferrofluid. A hidden magnet pulls the mirror surface upward until it breaks into
// a hexagonal lattice of black peaks — three critical waves meeting at 120° — each peak a black dome with
// a white band of window caught on its shoulder and a tiny point of light at its summit. Every highlight
// is a computed mirror reflection of the room (a tall mullioned window at the upper left, a pale sky
// overhead, blue darkness elsewhere) tinted by Fresnel reflectance; the smooth mirror ring outside the
// lattice catches a bright slant of the window and the dark arc of its mullion. On the table at the upper
// right lie two overlapping silver disc magnets; at the lower left three spilled beads of fluid have set.

function magneticPeaksWallMaterial() {
  // room 56 — the peaks where pull rises: slate table, glass dish of ferrofluid, hexagonal peaks.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform float uW; uniform float uH; varying vec2 vUv;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return s; }
      float gs(float t, float s){ t = t / s; return exp(-t * t); }
      vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

      // the room seen in the mirror: a tall mullioned window at the upper left, a pale sky overhead, blue darkness elsewhere
      vec3 roomEnv(vec3 rd){
        float rr = length(rd.xy);
        float e = asin(clamp(rr, 0.0, 1.0));
        float az = atan(rd.y, rd.x);
        float A0 = 2.25;
        float da = az - A0; da = mod(da + 3.14159265, 6.2831853) - 3.14159265;
        float sky = 2.75 * exp(-e * e / 0.50) * (0.55 + 0.45 * cos(da));
        vec3 c = vec3(0.012, 0.013, 0.017) * (0.35 + 0.90 * e);
        c += vec3(0.93, 0.96, 1.0) * sky;
        float wa = 1.0 - smoothstep(0.50, 0.60, abs(da));
        float we = smoothstep(0.16, 0.26, e) * (1.0 - smoothstep(1.06, 1.18, e));
        float mull = 1.0 - 0.88 * (gs(da + 0.25, 0.022) + gs(da, 0.022) + gs(da - 0.25, 0.022));
        mull *= 1.0 - 0.80 * gs(e - 0.66, 0.030);
        float prof = exp(-pow((e - 0.42) / 0.50, 2.0));
        c += vec3(1.0, 0.968, 0.905) * (15.0 * prof * wa * we * mull);
        return c;
      }

      // the fluid surface seen from above: slope (a, b) = (dh/dx, dh/dy) -> mirror reflection
      vec3 fluidAt(vec2 slope){
        vec3 n = normalize(vec3(-slope.x, -slope.y, 1.0));
        vec3 rd = reflect(vec3(0.0, 0.0, -1.0), n);
        float F = 0.045 + 0.955 * pow(1.0 - n.z, 5.0);
        vec3 body = vec3(0.004, 0.005, 0.007);
        return body + F * roomEnv(rd);
      }

      void main(){
        float PI = 3.14159265;
        vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
        float x = p.x, y = p.y;
        float edge = min(min(vUv.x, 1.0 - vUv.x) * uW, min(vUv.y, 1.0 - vUv.y) * uH);

        vec2 pc = vec2(0.0, 0.06);
        float Rd = 2.40;
        vec2 q = p - pc;
        float r = length(q);
        float ang = atan(q.y, q.x);

        // ---- the table: old honed slate, cloudy veins, left-right honing streaks, mica specks, fine scratches
        float v1 = fbm(vec2(x * 0.45 + 2.0, y * 1.05 + 5.0));
        float v2 = fbm(vec2(x * 1.6 + 8.0, y * 3.4 + 1.0));
        float cloud = fbm(vec2(x * 0.95 + 13.0, y * 1.8 + 7.0));
        float stk = 0.62 * vn(vec2(x * 0.30, y * 19.0)) + 0.38 * vn(vec2(x * 0.85 + 3.0, y * 46.0 + 2.0));
        vec3 bench = mix(vec3(0.020, 0.024, 0.032), vec3(0.080, 0.090, 0.108), clamp(0.42 * v1 + 0.34 * v2 + 0.34 * cloud, 0.0, 1.0));
        bench *= 0.70 + 0.48 * stk;
        // mica
        vec2 mg = p * 10.0; vec2 mi = floor(mg), mf = fract(mg) - 0.5;
        float mh = h21(mi + 4.7);
        vec2 mj = (vec2(h21(mi + 1.9), h21(mi + 6.3)) - 0.5) * 0.85;
        float mica = gs(length(mf - mj), 0.060) * step(0.86, mh);
        bench += vec3(0.55, 0.62, 0.72) * (mica * (0.20 + 0.45 * h21(mi + 2.2)));
        // scratches (two crossing families)
        float sa1 = (-x * 0.42 + y * 0.91) * 1.7 + 0.10 * vn(p * 0.7 + 3.0);
        float sl1 = floor(sa1), sf1 = abs(fract(sa1) - 0.5);
        float lg1 = x * 0.91 + y * 0.42;
        float seg1 = step(0.80, h21(vec2(sl1, 3.7))) * step(0.55, vn(vec2(lg1 * 1.2 + sl1 * 7.3, sl1 * 2.1)));
        bench += vec3(0.42, 0.47, 0.52) * (gs(sf1, 0.006) * seg1 * 0.18);
        float sa2 = (x * 0.72 + y * 0.69) * 1.3 + 0.10 * vn(p * 0.6 + 11.0);
        float sl2 = floor(sa2), sf2 = abs(fract(sa2) - 0.5);
        float lg2 = -x * 0.69 + y * 0.72;
        float seg2 = step(0.86, h21(vec2(sl2, 9.1))) * step(0.60, vn(vec2(lg2 * 1.1 + sl2 * 5.7, sl2 * 3.3)));
        bench += vec3(0.42, 0.47, 0.52) * (gs(sf2, 0.006) * seg2 * 0.14);
        // light from the upper left; blue darkness at the lower right
        float litB = clamp(0.50 - x * 0.080 + y * 0.095, 0.0, 1.0);
        bench *= 0.40 + 1.08 * litB;
        float pool = gs(length(p - vec2(-4.4, 1.9)), 2.7);
        bench += vec3(0.080, 0.090, 0.108) * (0.55 * pool);
        bench += vec3(0.010, 0.018, 0.034) * clamp(0.30 + x * 0.09 - y * 0.10, 0.0, 1.0);

        // soft shadow of the dish to the lower right
        float sdw = length(q - vec2(0.30, -0.34));
        bench *= 1.0 - 0.46 * smoothstep(Rd + 0.52, Rd - 0.10, sdw);

        vec3 col = bench;

        // ---- the disc magnets on the table at the upper right (back disc first, then the front one)
        float rmc = 0.140 * Rd;
        for (int k = 0; k < 2; k++) {
          vec2 mc = pc + (k == 0 ? vec2(0.863, 0.845) : vec2(0.840, 0.900)) * Rd;
          vec2 d = p - mc;
          float rdc = length(d);
          // shadow cast to the lower right
          float shd = smoothstep(rmc + 0.16, rmc - 0.06, length(d - vec2(0.10, -0.11)));
          col *= 1.0 - 0.42 * shd;
          float mm = smoothstep(rmc + 0.006, rmc - 0.006, rdc);
          float lx = d.x / rmc, ly = d.y / rmc;
          float mlit = clamp(0.58 - lx * 0.30 + ly * 0.36, 0.0, 1.0);
          float rings = 0.5 + 0.5 * sin(rdc * 70.0 + 1.2 * vn(d * 3.0 + float(k) * 3.0));
          float radial = 0.5 + 0.5 * cos(atan(d.y, d.x) * 36.0 + rdc * 22.0 + float(k) * 2.0);
          float sheen = 0.5 + 0.5 * cos(atan(d.y, d.x) - 0.75 + float(k) * 0.4);
          vec3 silver = mix(vec3(0.050, 0.055, 0.065), vec3(0.56, 0.59, 0.63), pow(mlit, 1.15));
          silver *= 0.93 + 0.07 * rings;
          silver *= 0.94 + 0.06 * radial;
          silver += vec3(0.70, 0.73, 0.77) * (0.12 * sheen * sheen * mlit);
          float cham = gs(rdc - (rmc - 0.020), 0.009);
          silver += vec3(1.0, 0.99, 0.97) * (0.42 * cham * smoothstep(0.05, 0.60, clamp(0.50 - lx * 0.72 + ly * 0.72, 0.0, 1.0)));
          silver *= 1.0 - 0.55 * gs(rdc - rmc, 0.011);
          col = mix(col, silver, mm);
        }

        // ---- spilled beads of fluid at the lower left (and one drop far at the lower right)
        for (int k = 0; k < 4; k++) {
          vec2 bc; float rb;
          if (k == 0) { bc = pc + vec2(-0.940, -0.980) * Rd; rb = 0.072 * Rd; }
          else if (k == 1) { bc = pc + vec2(-0.990, -0.940) * Rd; rb = 0.026 * Rd; }
          else if (k == 2) { bc = pc + vec2(-0.860, -1.040) * Rd; rb = 0.037 * Rd; }
          else { bc = pc + vec2(0.990, -1.050) * Rd; rb = 0.017 * Rd; }
          vec2 d = p - bc;
          float dd = length(d);
          float bsh = smoothstep(rb * 1.4 + 0.10, rb * 0.6, length(d - vec2(0.045, -0.05)));
          col *= 1.0 - 0.40 * bsh;
          float bm = smoothstep(rb + 0.004, rb - 0.004, dd);
          if (bm > 0.001) {
            float nz = sqrt(max(1.0 - (dd / rb) * (dd / rb), 0.0));
            vec2 slope = -(d / rb) / max(nz, 0.06);
            vec3 bcol = fluidAt(slope);
            col = mix(col, bcol, bm);
          }
        }

        // ---- the dish: glass rim
        float Rg = Rd - 0.085;
        float rimW = 0.5 + 0.5 * cos(ang - 2.25);
        float glassM = smoothstep(Rd + 0.008, Rd - 0.008, r) * smoothstep(Rg - 0.030, Rg + 0.030, r);
        vec3 glassC = vec3(0.018, 0.026, 0.032) + vec3(0.070, 0.090, 0.105) * (0.35 * rimW);
        col = mix(col, glassC, glassM);
        float line1 = gs(r - (Rd - 0.008), 0.011);
        float line2 = gs(r - (Rd - 0.060), 0.009);
        float groove = gs(r - (Rd - 0.034), 0.018);
        col += vec3(0.80, 0.86, 0.82) * ((0.62 * line1 + 0.46 * line2) * (0.28 + 0.72 * rimW));
        col *= 1.0 - 0.50 * groove * (0.35 + 0.65 * (1.0 - rimW));

        // ---- the fluid surface inside the dish
        float fm = smoothstep(Rg + 0.006, Rg - 0.010, r);
        if (fm > 0.001) {
          vec2 u = q / Rd;
          float rn = r / Rd;
          // three critical waves meeting at 120 degrees
          float lam = 0.150;
          float kc = 2.0 * PI / lam;
          vec2 k1 = vec2(0.0, 1.0), k2 = vec2(0.8660254, -0.5), k3 = vec2(-0.8660254, -0.5);
          vec2 uu = u + 0.020 * (vec2(vn(u * 2.6 + 3.0), vn(u * 2.6 + 7.0)) - 0.5);
          float t1 = dot(k1, uu) * kc, t2 = dot(k2, uu) * kc, t3 = dot(k3, uu) * kc;
          float s = (cos(t1) + cos(t2) + cos(t3)) / 3.0;
          vec2 gradS = -(k1 * sin(t1) + k2 * sin(t2) + k3 * sin(t3)) * (kc / 3.0);

          // envelope of the lattice inside the dish (irregular edge)
          float edgeN = 0.055 * (fbm(u * 3.4 + 5.0) - 0.47);
          float en = 1.0 - smoothstep(0.655, 0.745, rn + edgeN);

          // dome with a small summit crater
          float us = clamp((s - 0.10) / 0.90, 0.0, 1.0);
          float dome = 1.0 - pow(1.0 - us, 1.8);
          float ddome = (us < 0.999) ? 1.8 * pow(1.0 - us, 0.8) / 0.90 : 0.0;
          float wc = 0.030;
          float tc = (1.0 - s) / wc;
          float cg = exp(-tc * tc);
          float crater = 0.14 * cg;
          float dcrater = 0.14 * (2.0 * tc * cg / wc);
          float fS = dome - crater;
          float dfS = ddome - dcrater;

          float Hm = 0.075;
          float hfall = 1.0 - 0.16 * smoothstep(0.05, 0.68, rn);
          vec2 slopeLat = (Hm * hfall / Rd) * en * dfS * gradS;

          // slow undulation of the open mirror ring, and the slight tilt of the dish
          float wx = 0.026 * cos(u.x * 7.5 + 2.0 * vn(u * 1.6 + 1.0)) + 0.014 * sin(u.y * 6.0 + u.x * 4.0 + 2.5 * vn(u * 1.2 + 5.0));
          float wy = 0.026 * cos(u.y * 8.5 + 2.0 * vn(u * 1.4 + 8.0)) + 0.014 * sin(u.x * 5.0 - u.y * 3.0 + 2.0 * vn(u * 1.1 + 2.0));
          vec2 ud = u / max(rn, 0.001);
          float slant = smoothstep(-0.35, 0.85, dot(ud, vec2(-0.72, 0.69)));
          vec2 tilt = vec2(0.030, -0.022) + vec2(0.085, -0.080) * slant;
          vec2 slope = tilt + vec2(wx, wy) + slopeLat;

          // meniscus climbing the glass wall
          float men = exp(-(Rg - r) / 0.040);
          slope += (q / max(r, 0.001)) * (0.34 * men);

          vec3 fcol = fluidAt(slope);
          col = mix(col, fcol, fm);
        }

        // ---- the refracted thread of light just inside the lower-right glass
        float thAng = ang + 0.95;
        thAng = mod(thAng + PI, 2.0 * PI) - PI;
        float thread = gs(r - (Rg - 0.030), 0.011) * smoothstep(0.42, 0.06, abs(thAng));
        col += vec3(0.90, 0.94, 0.96) * (0.55 * thread * fm);

        // ---- finish: tone, vignette, grain
        col = pow(aces(col * 1.05), vec3(1.0 / 2.2));
        float vx_ = x / (uW * 0.60), vy_ = y / (uH * 0.60);
        float rv = sqrt(vx_ * vx_ + vy_ * vy_);
        col *= 1.0 - 0.40 * smoothstep(0.70, 1.32, rv);
        col *= 0.92 + 0.12 * smoothstep(0.0, 0.5, edge);
        col += (h21(floor(gl_FragCoord.xy * vec2(0.7, 0.7))) - 0.5) * 0.012;
        gl_FragColor = vec4(max(col, 0.0), 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 57 wall painting */
// The side walls of room LXIII are painted in the shader itself: on a dark slate table a round hoop of darkened
// brass stretches a single soap film, just lifted from the basin. Its colour is born only of thickness: the Airy
// reflectance of a film of index 1.34 is read at 655 / 532 / 440 nm and multiplied by the room's light — a warm
// mullioned window at the upper left, a pale sky, blue darkness and two small lamps. The thickness field is a
// domain-warped, swirled scalar in six soft plateaux — black film, gold, magenta, blue, amber, rose — threaded by
// thin rainbow lines where it crosses an order, with a dark black-film pool just below centre and Newton rings
// climbing the inner wall of the rim. Two soap bubbles float at the upper right, three small bubbles rest at the
// lower left and a spilled puddle of soap solution pools in blue and violet with a warm rim at the lower right; a
// small brass tab with a slotted screw hangs from the hoop at six o'clock.

function soapFilmWallMaterial() {
  // room 57 — the thickness where light overlaps: slate table, brass hoop, soap film.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
precision highp float;
uniform float uW; uniform float uH; varying vec2 vUv;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return s; }
float gs(float t, float s){ t = t / s; return exp(-t * t); }
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

const float NW = 1.34;
const float PI = 3.14159265;

// thin-film reflectance (Airy, small-r approximation), three channels at 640 / 532 / 458 nm
vec3 filmRefl(float d, float cosT){
  vec3 lam = vec3(655.0, 532.0, 440.0);
  vec3 ph = 6.2831853 * NW * d * cosT / lam;
  vec3 s = sin(ph);
  return 0.088 * s * s;
}

// the room's light around direction (e, az): mullioned window at upper left, pale sky, darkness, two small lamps
vec3 roomEnv(float e, float az){
  float da = az - 2.243; // window azimuth 128.5 deg (upper left)
  da = mod(da + PI, 6.2831853) - PI;
  float wa = 1.0 - smoothstep(0.15, 0.25, abs(da));
  float we = smoothstep(0.115, 0.155, e) * (1.0 - smoothstep(0.385, 0.425, e));
  float mull = (1.0 - 0.86 * gs(da, 0.016)) * (1.0 - 0.84 * gs(e - 0.27, 0.016));
  float prof = 0.55 + 0.45 * exp(-pow((e - 0.27) / 0.15, 2.0));
  vec3 c = vec3(1.000, 0.968, 0.905) * (9.2 * prof * wa * we * mull);
  float sky = 1.35 * exp(-e * e / 0.55) * (0.55 + 0.45 * cos(da));
  c += vec3(0.93, 0.95, 0.97) * sky;
  c += vec3(0.030, 0.040, 0.060) * (0.30 + 1.0 * e);
  // two small lamps: elevation 0.36 az -100 deg, elevation 0.14 az -152 deg
  float d1 = length(vec2((e - 0.36) / 0.055, (az - 1.745) * 0.92 / 0.055));
  float d2 = length(vec2((e - 0.14) / 0.060, (az - 2.653) * 0.96 / 0.060));
  c += vec3(1.0, 0.95, 0.86) * (40.0 * exp(-d1 * d1) + 9.0 * exp(-d2 * d2));
  return c;
}

// one floating or resting bubble: sphere normal -> reflected room * doubled-film interference
vec4 bubbleLayer(vec2 p, vec2 bc, float rb, float seed, float floating){
  vec2 d = (p - bc) / rb;
  float rr = length(d);
  if (rr > 1.0) return vec4(0.0);
  float nz = sqrt(max(1.0 - rr * rr, 0.0001));
  vec3 rd = vec3(2.0 * d.x * nz, 2.0 * d.y * nz, 2.0 * nz * nz - 1.0);
  float e = acos(clamp(rd.z, -1.0, 1.0));
  float az = atan(rd.y, rd.x);
  vec3 E = roomEnv(e, az);
  // a bubble floats above the table and takes the window as a broad sky all around
  E += vec3(1.0, 0.95, 0.88) * (0.95 * smoothstep(1.45, 0.25, e) + 0.50 * exp(-pow((e - 1.05) / 0.35, 2.0)));
  float tb = 2.0 * (95.0 + 245.0 * (0.5 - 0.5 * d.y) + 26.0 * sin(d.x * 5.0 + d.y * 2.4 + seed));
  vec3 R = filmRefl(tb, max(nz, 0.22));
  vec3 c = E * R * 0.82 + vec3(0.012, 0.016, 0.020) * nz;
  // soft white bloom of the window at the heart of a floating bubble
  c += vec3(1.0, 0.97, 0.90) * (floating * (0.18 * exp(-pow(rr / 0.50, 2.0)) + 0.34 * exp(-pow(rr / 0.52, 2.0)) * smoothstep(-0.35, 0.55, dot(d, vec2(-0.42, 0.91)))) * nz);
  // thin pale rim turning at the lower edge
  float rim = pow(1.0 - nz, 2.4);
  c += vec3(0.55, 0.62, 0.70) * (0.28 * rim * smoothstep(-0.2, 0.8, 0.5 - 0.5 * d.y));
  c *= 1.0 - 0.38 * smoothstep(0.90, 1.0, rr);
  return vec4(c, smoothstep(1.0, 0.965, rr));
}

// the spilled puddle of soap solution: an irregular thin film, thickest at its edge
vec4 puddleLayer(vec2 p, vec2 bc, vec2 ra, float seed){
  vec2 d = (p - bc) / ra;
  float rr = length(d);
  float a = atan(d.y, d.x);
  float edgeN = 0.20 * (fbm(p * 2.9 + seed) - 0.5) + 0.07 * sin(a * 4.0 + seed);
  float rb = rr + edgeN;
  if (rb > 1.05) return vec4(0.0);
  float m = smoothstep(1.02, 0.92, rb);
  vec2 sw = vec2(0.055 * (fbm(p * 2.3 + seed) - 0.5) + 0.035 * sin(p.y * 6.0 + p.x * 2.2 + seed),
                 0.055 * (fbm(p * 2.3 + seed + 4.0) - 0.5) + 0.035 * sin(p.x * 5.4 - p.y * 2.6 + seed));
  vec2 rd = vec2(-0.047, 0.174) + sw * 1.8;
  float e = length(rd);
  float az = atan(rd.y, rd.x);
  vec3 E = roomEnv(e, az);
  float tp = 220.0 + 130.0 * (fbm(p * 2.7 + seed) - 0.5) + 235.0 * exp(-max(1.0 - rb, 0.0) / 0.15);
  vec3 R = filmRefl(tp, 0.95);
  vec3 c = E * R * 0.72 + vec3(0.014, 0.018, 0.024);
  c *= 0.70 + 0.30 * smoothstep(1.0, 0.45, rb);
  return vec4(c, m);
}

void main(){
  vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
  float x = p.x, y = p.y;
  float edge = min(min(vUv.x, 1.0 - vUv.x) * uW, min(vUv.y, 1.0 - vUv.y) * uH);

  vec2 pc = vec2(-0.18, 0.06);
  float Rf = 1.92;
  float Ro = 2.045;
  vec2 q = p - pc;
  float r = length(q);
  float ang = atan(q.y, q.x);

  // ---- the table: old honed slate, pale clouds, left-right honing streaks, mica specks, fine scratches
  float v1 = fbm(vec2(x * 0.42 + 2.0, y * 1.02 + 5.0));
  float v2 = fbm(vec2(x * 1.65 + 8.0, y * 3.5 + 1.0));
  float cloud = fbm(vec2(x * 0.92 + 13.0, y * 1.75 + 7.0));
  float stk = 0.62 * vn(vec2(x * 0.32, y * 21.0)) + 0.38 * vn(vec2(x * 0.88 + 3.0, y * 50.0 + 2.0));
  vec3 table = mix(vec3(0.020, 0.024, 0.032), vec3(0.086, 0.094, 0.112), clamp(0.40 * v1 + 0.32 * v2 + 0.34 * cloud, 0.0, 1.0));
  table *= 0.68 + 0.52 * stk;
  // mica
  vec2 mg = p * 9.0; vec2 mi = floor(mg), mf = fract(mg) - 0.5;
  float mh = h21(mi + 4.7);
  vec2 mj = (vec2(h21(mi + 1.9), h21(mi + 6.3)) - 0.5) * 0.85;
  float mica = gs(length(mf - mj), 0.060) * step(0.86, mh);
  table += vec3(0.55, 0.62, 0.72) * (mica * (0.18 + 0.42 * h21(mi + 2.2)));
  // scratches (two crossing families)
  float sa1 = (-x * 0.42 + y * 0.91) * 1.6 + 0.10 * vn(p * 0.7 + 3.0);
  float sl1 = floor(sa1), sf1 = abs(fract(sa1) - 0.5);
  float lg1 = x * 0.91 + y * 0.42;
  float seg1 = step(0.82, h21(vec2(sl1, 3.7))) * step(0.55, vn(vec2(lg1 * 1.2 + sl1 * 7.3, sl1 * 2.1)));
  table += vec3(0.42, 0.47, 0.52) * (gs(sf1, 0.006) * seg1 * 0.16);
  float sa2 = (x * 0.72 + y * 0.69) * 1.25 + 0.10 * vn(p * 0.6 + 11.0);
  float sl2 = floor(sa2), sf2 = abs(fract(sa2) - 0.5);
  float lg2 = -x * 0.69 + y * 0.72;
  float seg2 = step(0.87, h21(vec2(sl2, 9.1))) * step(0.60, vn(vec2(lg2 * 1.1 + sl2 * 5.7, sl2 * 3.3)));
  table += vec3(0.42, 0.47, 0.52) * (gs(sf2, 0.006) * seg2 * 0.12);
  // light from the upper left; blue darkness at the lower right
  float litB = clamp(0.50 - x * 0.080 + y * 0.090, 0.0, 1.0);
  table *= 0.38 + 1.10 * litB;
  table += vec3(0.080, 0.090, 0.106) * (0.55 * gs(length(p - vec2(-4.5, 1.8)), 2.8));
  table += vec3(0.010, 0.018, 0.034) * clamp(0.30 + x * 0.085 - y * 0.095, 0.0, 1.0);

  // soft shadow of the hoop cast to the lower right
  float sdw = length(q - vec2(0.14, -0.16));
  table *= 1.0 - 0.52 * smoothstep(Ro + 0.50, Ro - 0.05, sdw);

  // 6 o'clock brass tab: its soft shadow on the slate
  vec2 tc = pc + vec2(0.0, -Ro - 0.105);
  vec2 td = p - tc;
  table *= 1.0 - 0.42 * smoothstep(0.30, 0.05, length(td - vec2(0.06, -0.07)));

  // faint damp ring around the hoop
  float wet = gs(r - (Ro + 0.085), 0.060);
  table += vec3(0.045, 0.052, 0.066) * wet * (0.35 + 0.65 * clamp(0.55 - x * 0.10 + y * 0.12, 0.0, 1.0));

  vec3 col = table;

  // ---- floating bubbles at the upper right, small resting bubbles at the lower left, spilled puddle at the lower right
  // soft shadows on the slate beneath the bubbles and the puddle
  col *= 1.0 - 0.30 * smoothstep(0.62, 0.16, length(p - (pc + vec2(Rf * 1.06, -Rf * 0.66))));
  col *= 1.0 - 0.26 * smoothstep(0.95, 0.30, length((p - (pc + vec2(Rf * 0.90, -Rf * 1.14))) / vec2(1.0, 0.72)));

  vec4 pl = puddleLayer(p, pc + vec2(Rf * 0.90, -Rf * 1.12), vec2(Rf * 0.44, Rf * 0.30), 5.0);
  col = mix(col, pl.rgb, pl.a);

  vec4 b1 = bubbleLayer(p, pc + vec2(Rf * 1.04, Rf * 0.62), 0.235 * Rf, 1.0, 1.0);
  col = mix(col, b1.rgb, b1.a);
  vec4 b2 = bubbleLayer(p, pc + vec2(Rf * 1.30, Rf * 1.26), 0.072 * Rf, 2.0, 1.0);
  col = mix(col, b2.rgb, b2.a);
  vec4 b3 = bubbleLayer(p, pc + vec2(-Rf * 0.98, -Rf * 1.28), 0.062 * Rf, 3.0, 0.5);
  col = mix(col, b3.rgb, b3.a);
  vec4 b4 = bubbleLayer(p, pc + vec2(-Rf * 1.09, -Rf * 1.38), 0.022 * Rf, 4.0, 0.5);
  col = mix(col, b4.rgb, b4.a);
  vec4 b5 = bubbleLayer(p, pc + vec2(-Rf * 0.86, -Rf * 1.37), 0.030 * Rf, 5.0, 0.5);
  col = mix(col, b5.rgb, b5.a);

  // ---- the film inside the hoop
  if (r < Rf + 0.02) {
    vec2 u = q / Rf;
    float gap = max(Rf - r, 0.0);

    // thickness field: domain-warped folds in six soft plateaux — black film, gold, magenta, blue, amber, rose
    float w1 = fbm(u * 2.1 + vec2(2.7, 5.3));
    float w2 = fbm(u * 2.1 + vec2(9.1, 1.4));
    vec2 uw = u + 0.66 * (vec2(w1, w2) - 0.5);
    float tw = 1.9 * fbm(u * 1.45 + vec2(6.0, 1.0)) - 0.95 + 0.55 * length(u);
    float cs = cos(tw), sn = sin(tw);
    uw = vec2(cs * uw.x - sn * uw.y, sn * uw.x + cs * uw.y);
    float f1 = fbm(uw * 1.85 + vec2(4.2, 2.9));
    float f2 = fbm(uw * 3.7 + vec2(12.0, 7.0));
    float f3 = fbm(uw * 5.6 + vec2(2.0, 15.0));
    float s = 0.5 + 0.84 * (f1 - 0.5) + 0.16 * (f2 - 0.5) + 0.10 * (f3 - 0.5) + 0.16 * sin(4.6 * uw.y + 2.8 * uw.x + 2.2 * f1);
    s = clamp(s, 0.0, 0.999);
    float sf = s * 6.0;
    float qb = floor(sf);
    float fr = fract(sf);
    float p6 = qb + smoothstep(0.26, 0.66, fr);
    float d = 8.0 + 474.0 * pow(p6 / 6.0, 0.86);
    d += 26.0 * (f2 - 0.5) + 14.0 * sin(uw.x * 9.0 + uw.y * 7.0 + 3.0 * f1);
    // thin rainbow threads where the folded thickness crosses an order
    float tA = fract(uw.x * 1.15 + uw.y * 0.80 + 2.6 * fbm(uw * 1.6 + vec2(3.0, 7.0)) + 0.6);
    float tB = fract(uw.x * 0.55 - uw.y * 1.35 + 2.2 * fbm(uw * 1.9 + vec2(9.0, 2.0)) + 0.15);
    float thread = exp(-pow((tA - 0.5) / 0.040, 2.0)) + 0.85 * exp(-pow((tB - 0.5) / 0.034, 2.0));
    d += 150.0 * thread;

    // the black-film pool just below and left of centre
    vec2 bq = (u - vec2(-0.10, -0.13)) / vec2(0.30, 0.22);
    float bAng = atan(bq.y, bq.x);
    float bR = length(bq) + 0.24 * (fbm(u * 3.2 + 8.0) - 0.5) + 0.08 * sin(bAng * 3.0 + 0.7);
    float blackM = smoothstep(1.0, 0.70, bR);
    d = mix(d, 4.0 + 6.0 * f2, blackM);

    // Newton rings climbing the inner wall of the rim
    d += 330.0 * exp(-gap / 0.070) + 60.0 * exp(-gap / 0.012);
    d *= 1.0 + 0.03 * sin(3.1 * u.x + 2.3 * u.y);

    // the film's slow swells -> reflected direction
    vec2 sw;
    sw.x = 0.052 * cos(u.x * 3.3 + 1.1 * sin(u.y * 2.2 + 0.4) + 0.6) + 0.030 * sin(u.y * 5.0 + u.x * 1.7 + 1.0);
    sw.y = 0.052 * cos(u.y * 4.1 + 1.2 * sin(u.x * 2.6 - 0.7) + 1.4) + 0.030 * sin(u.x * 4.3 - u.y * 2.1 + 2.0);
    float men = exp(-gap / 0.12);
    sw += (q / max(r, 0.001)) * (-0.080 * men);
    vec2 rd = vec2(-0.047, 0.174) + sw;
    float e = length(rd);
    float az = atan(rd.y, rd.x);
    vec3 E = roomEnv(e, az);

    vec3 R = filmRefl(d, 0.995);
    vec3 film = E * R * 0.76 + table * 0.42 + vec3(0.004, 0.007, 0.012);
    float flum = dot(film, vec3(0.299, 0.587, 0.114));
    film = max(mix(vec3(flum), film, 1.26), 0.0);
    // the rim's thin shadow on the film
    film *= 1.0 - 0.50 * exp(-gap / 0.045);
    // a soft bloom of colour just inside the rim
    film += vec3(0.30, 0.26, 0.18) * (0.16 * exp(-gap / 0.020));

    float fm = smoothstep(Rf + 0.004, Rf - 0.008, r);
    col = mix(col, film, fm);
  }

  // ---- the darkened brass hoop
  float rimM = smoothstep(Rf - 0.003, Rf + 0.005, r) * smoothstep(Ro + 0.004, Ro - 0.005, r);
  if (rimM > 0.001) {
    float rn = clamp((r - Rf) / (Ro - Rf), 0.0, 1.0);
    float grooves = 0.5 + 0.5 * sin(rn * 150.0 + 2.0 * vn(vec2(ang * 4.0, rn * 30.0)));
    float litA = pow(0.5 + 0.5 * cos(ang - 2.243), 3.2);
    vec3 brass = mix(vec3(0.040, 0.028, 0.014), vec3(0.22, 0.155, 0.062), 0.20 + 0.34 * grooves + 0.30 * litA);
    // the long gold glint on the upper-left shoulder
    float shoulder = pow(max(cos(ang - 2.243), 0.0), 3.0);
    brass += vec3(1.0, 0.80, 0.45) * (0.55 * shoulder * (0.35 + 0.65 * sin(rn * PI)));
    // outer and inner edge lines
    float oEdge = gs(r - (Ro - 0.012), 0.012);
    float iEdge = gs(r - (Rf + 0.010), 0.010);
    brass += vec3(0.95, 0.80, 0.52) * (0.20 * oEdge * (0.22 + 0.78 * litA) + 0.14 * iEdge * (0.2 + 0.8 * litA));
    brass *= 1.0 - 0.55 * gs(r - Ro, 0.008) - 0.42 * gs(r - Rf, 0.008);
    col = mix(col, brass, rimM);
  }

  // ---- the small brass tab with its slotted screw at six o'clock
  {
    vec2 hq = abs(td) - vec2(0.082, 0.120);
    float bsd = length(max(hq, 0.0)) + min(max(hq.x, hq.y), 0.0) - 0.028;
    float tabM = smoothstep(0.006, -0.006, bsd);
    if (tabM > 0.001) {
      float tlit = clamp(0.62 - td.x * 2.4 + td.y * 1.2, 0.0, 1.0);
      vec3 tb = mix(vec3(0.20, 0.15, 0.08), vec3(0.62, 0.50, 0.28), tlit);
      tb *= 0.86 + 0.14 * sin(td.x * 90.0 + td.y * 30.0);
      float sr = length(td - vec2(0.0, 0.012));
      float screw = smoothstep(0.030, 0.025, sr);
      float slot = smoothstep(0.007, 0.002, abs(dot(td - vec2(0.0, 0.012), vec2(cos(0.62), sin(0.62))))) * smoothstep(0.028, 0.022, sr);
      tb = mix(tb, vec3(0.40, 0.33, 0.19), screw);
      tb = mix(tb, vec3(0.025, 0.020, 0.014), slot);
      tb *= 1.0 - 0.30 * smoothstep(0.75, 1.0, length(td / vec2(0.11, 0.148)));
      col = mix(col, tb, tabM);
    }
  }

  // ---- finish: filmic tone, vignette, grain
  col = pow(aces(col * 1.04), vec3(1.0 / 2.2));
  float vx_ = x / (uW * 0.60), vy_ = y / (uH * 0.60);
  float rv = sqrt(vx_ * vx_ + vy_ * vy_);
  col *= 1.0 - 0.40 * smoothstep(0.70, 1.32, rv);
  col *= 0.92 + 0.12 * smoothstep(0.0, 0.5, edge);
  col += (h21(floor(gl_FragCoord.xy * vec2(0.7, 0.7))) - 0.5) * 0.012;
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
      `,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 58 wall painting */
// The side walls of room LXIV are painted in the shader itself: a shallow pan of polished black obsidian on a
// dark smoky table, heated from below. A thin film of oil has risen into a honeycomb of hexagonal cells — each
// crown tilted a little its own way so the lamp overhead (upper left) breaks into gold on some and falls into
// dark bronze on others; the grooves between the cells sink into dark amber; a few crowns wear a small star
// where the filament catches. Around the pan runs a hammered copper band with ten round rivets, inside it a ring
// of blue-black obsidian wall with a cold sheen on the upper-left shoulder, and a meniscus of oil catching the
// lamp in a bright arc. A hammered copper lid lies at the upper right, a brass dial thermometer at the lower right
// and a spilled pool of oil with three drops at the lower left.

function warmHexWallMaterial() {
  // room 58 — the hexagons where warmth rises: obsidian pan, hammered copper band, hexagonal oil cells.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
precision highp float;
uniform float uW; uniform float uH; varying vec2 vUv;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return s; }
float gs(float t, float s){ t = t / s; return exp(-t * t); }
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

// hex tiling: centres at (i, j*sqrt3) and (i+0.5, j*sqrt3+sqrt3/2); circumradius 0.577, inradius 0.5
vec4 hexCoords(vec2 uv){
  const vec2 s = vec2(1.0, 1.7320508);
  vec4 hC = floor(vec4(uv, uv - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
  vec4 h = vec4(uv - hC.xy * s, uv - (hC.zw + 0.5) * s);
  return dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, hC.xy) : vec4(h.zw, hC.zw + 0.5);
}

void main(){
  float PI = 3.14159265;
  vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
  float x = p.x, y = p.y;
  float edge = min(min(vUv.x, 1.0 - vUv.x) * uW, min(vUv.y, 1.0 - vUv.y) * uH);

  vec2 pc = vec2(0.0, 0.04);
  float Ro = 2.22;              // outer copper radius
  float Rb = Ro - 0.17;         // copper inner = obsidian outer
  float Rg = Rb - 0.065;        // oil radius (obsidian inner)
  vec2 q = p - pc;
  float r = length(q);
  float ang = atan(q.y, q.x);

  // ---------------------------------------------------------------- the table: dark smoky obsidian floor
  float v1 = fbm(vec2(x * 0.42 + 2.0, y * 0.85 + 5.0));
  float v2 = fbm(vec2(x * 1.5 + 8.0, y * 3.0 + 1.0));
  float cloud = fbm(vec2(x * 0.95 + 13.0, y * 1.7 + 7.0));
  float stk = 0.6 * vn(vec2(x * 0.5, y * 9.0)) + 0.4 * vn(vec2(x * 1.1 + 3.0, y * 22.0 + 2.0));
  vec3 table = mix(vec3(0.010, 0.006, 0.005), vec3(0.105, 0.052, 0.030), clamp(0.45 * v1 + 0.30 * v2 + 0.38 * cloud, 0.0, 1.0));
  table *= 0.68 + 0.50 * stk;
  // warm lamp glow entering from the upper left
  float litB = clamp(0.50 - x * 0.080 + y * 0.115, 0.0, 1.0);
  table *= 0.28 + 1.15 * litB;
  table += vec3(0.075, 0.036, 0.015) * (0.55 * gs(length(p - vec2(-4.2, 1.9)), 2.8));
  table += vec3(0.016, 0.008, 0.004) * clamp(0.35 + x * 0.06 - y * 0.06, 0.0, 1.0);
  // a faint diagonal streak of light across the table (the lamp's sheen)
  float streak = gs((x * 0.42 + y * 0.90) + 0.9 + 0.25 * vn(p * 0.6), 0.55);
  table += vec3(0.06, 0.032, 0.015) * (0.35 * streak * clamp(0.55 - x * 0.06 + y * 0.06, 0.0, 1.0));
  // pan shadow cast to the lower right
  float sdw = length(q - vec2(0.28, -0.32));
  table *= 1.0 - 0.52 * smoothstep(Ro + 0.55, Ro - 0.05, sdw);
  table *= 1.0 - 0.30 * smoothstep(Ro - 0.02, Ro + 0.02, r) * smoothstep(Ro + 0.9, Ro + 0.02, r) * 0.0;
  vec3 col = table;

  // ---------------------------------------------------------------- the lid, upper right (under the pan shadow layer)
  {
    vec2 lc = pc + vec2(2.72, 2.02);
    float rm = 0.40;
    vec2 dl = p - lc; float rl = length(dl);
    float shd = smoothstep(rm + 0.20, rm - 0.06, length(dl - vec2(0.09, -0.10)));
    col *= 1.0 - 0.45 * shd;
    float lidM = smoothstep(rm + 0.006, rm - 0.006, rl);
    if (lidM > 0.001) {
      float lx = dl.x / rm, ly = dl.y / rm;
      float llit = clamp(0.60 - lx * 0.42 + ly * 0.46, 0.0, 1.0);
      float turns = 0.5 + 0.5 * sin(rl * 58.0 + 2.2 * vn(dl * 3.0 + 4.0));
      float ham = fbm(dl * 5.0 + 7.0);
      vec3 lidC = mix(vec3(0.14, 0.055, 0.018), vec3(0.88, 0.48, 0.15), pow(llit, 1.25));
      lidC *= 0.78 + 0.22 * turns + 0.26 * (ham - 0.45);
      lidC += vec3(1.0, 0.72, 0.36) * (0.50 * pow(llit, 5.0));
      lidC *= 1.0 - 0.35 * gs(rl - rm, 0.016);
      lidC += vec3(1.0, 0.86, 0.58) * (0.22 * gs(rl - rm * 0.88, 0.018));
      // the knob at the centre
      float kn = smoothstep(0.085, 0.060, rl);
      if (kn > 0.001) {
        float kl = clamp(0.55 - dl.x * 9.0 + dl.y * 9.0, 0.0, 1.0);
        vec3 kc = mix(vec3(0.24, 0.13, 0.05), vec3(1.0, 0.88, 0.58), kl);
        kc += vec3(1.0, 0.95, 0.8) * (0.55 * gs(length(dl - vec2(-0.022, 0.026)), 0.018));
        lidC = mix(lidC, kc, kn);
      }
      col = mix(col, lidC, lidM);
    }
  }

  // ---------------------------------------------------------------- the thermometer, lower right
  {
    vec2 tc = pc + vec2(2.92, -2.08);
    float rm = 0.265;
    vec2 dt2 = p - tc; float rt = length(dt2);
    float shd = smoothstep(rm + 0.17, rm - 0.04, length(dt2 - vec2(0.07, -0.08)));
    col *= 1.0 - 0.42 * shd;
    float bez = smoothstep(rm + 0.006, rm - 0.006, rt) * smoothstep(rm * 0.80 - 0.006, rm * 0.80 + 0.006, rt);
    if (bez > 0.001) {
      float bl = clamp(0.58 - dt2.x / rm * 0.34 + dt2.y / rm * 0.40, 0.0, 1.0);
      vec3 br = mix(vec3(0.18, 0.10, 0.035), vec3(0.86, 0.62, 0.28), pow(bl, 1.1));
      br += vec3(1.0, 0.86, 0.55) * (0.35 * pow(bl, 4.0));
      br *= 1.0 - 0.30 * gs(rt - rm, 0.012);
      col = mix(col, br, bez);
    }
    float face = smoothstep(rm * 0.80 + 0.004, rm * 0.80 - 0.006, rt);
    if (face > 0.001) {
      vec3 fc = vec3(0.90, 0.85, 0.74) * (0.88 + 0.10 * (0.5 - dt2.y / rm * 0.5));
      float aa = atan(dt2.y, dt2.x);
      float tt = mod(-0.75 * PI - aa, 2.0 * PI);
      // ticks around the 270-degree dial
      if (tt < 1.5 * PI) {
        float tk = abs(fract(tt / (1.5 * PI) * 36.0) - 0.5);
        float tick = smoothstep(0.46, 0.40, tk) * smoothstep(rm * 0.46, rm * 0.52, rt) * smoothstep(rm * 0.72, rm * 0.66, rt);
        fc = mix(fc, vec3(0.22, 0.17, 0.12), 0.75 * tick);
      }
      // warm zone band (55-135), red
      float warm = smoothstep(0.64, 0.74, tt) * smoothstep(1.36, 1.26, tt);
      fc = mix(fc, vec3(0.72, 0.20, 0.10), 0.75 * warm * smoothstep(rm * 0.62, rm * 0.68, rt) * smoothstep(rm * 0.80, rm * 0.74, rt));
      // needle pointing to the upper right
      vec2 nd = vec2(0.7071, 0.7071);
      float along = dot(dt2, nd);
      float perp = abs(dot(dt2, vec2(-0.7071, 0.7071)));
      float needle = smoothstep(0.016, 0.006, perp) * smoothstep(0.0, 0.02, along) * smoothstep(rm * 0.74, rm * 0.66, along);
      fc = mix(fc, vec3(0.72, 0.15, 0.07), needle);
      fc = mix(fc, vec3(0.30, 0.22, 0.12), smoothstep(0.030, 0.020, rt));
      // glass sheen across the face
      float gl = gs((dt2.x * 0.55 + dt2.y * 0.83) + 0.05, 0.045) * (1.0 - smoothstep(rm * 0.1, rm * 0.75, rt)) * 0.35;
      fc += vec3(1.0, 0.98, 0.94) * gl;
      fc *= 1.0 - 0.30 * smoothstep(rm * 0.62, rm * 0.82, rt);
      col = mix(col, fc, face);
    }
  }

  // ---------------------------------------------------------------- the spilled pool and three drops, lower left
  {
    vec2 pl = pc + vec2(-3.28, -2.02);
    vec2 dq = p - pl;
    float ca = cos(-0.26), sa = sin(-0.26);
    vec2 er = vec2(ca * dq.x - sa * dq.y, sa * dq.x + ca * dq.y);
    float pn = 0.08 * (vn(p * 3.4 + 5.0) - 0.5);
    float rr = length(er / vec2(0.66, 0.285)) + pn;
    float poolM = smoothstep(1.03, 0.96, rr);
    if (poolM > 0.001) {
      float dome = sqrt(max(1.0 - rr * rr, 0.0));
      float pv = 0.5 + 0.5 * er.y / 0.285;       // 0 lower .. 1 upper edge
      vec3 pcA = mix(vec3(0.16, 0.070, 0.018), vec3(0.72, 0.36, 0.075), clamp(0.25 + 0.75 * dome, 0.0, 1.0));
      // the lamp's band across the pool
      float band = gs(er.y + 0.055 + 0.05 * er.x, 0.055);
      pcA += vec3(1.0, 0.74, 0.30) * (0.80 * band * (0.45 + 0.55 * dome));
      pcA += vec3(1.0, 0.90, 0.65) * (0.50 * gs(er.y + 0.085 + 0.05 * er.x, 0.018) * dome);
      // dark contact line and golden rim
      float contact = smoothstep(0.90, 0.97, rr) * smoothstep(1.03, 0.99, rr);
      pcA = mix(pcA, vec3(0.05, 0.025, 0.010), 0.55 * contact);
      pcA += vec3(1.0, 0.70, 0.32) * (0.35 * gs(rr - 0.985, 0.022) * clamp(0.55 - dq.x * 0.5 + dq.y * 0.7, 0.0, 1.0));
      col = mix(col, pcA, poolM);
    }
    // three drops
    vec2 dc0 = pl + vec2(-0.78, -0.10); float rd0 = 0.075;
    vec2 dc1 = pl + vec2(-0.60, -0.30); float rd1 = 0.045;
    vec2 dc2 = pl + vec2(0.72, -0.16);  float rd2 = 0.032;
    for (int k = 0; k < 3; k++) {
      vec2 dc = (k == 0) ? dc0 : ((k == 1) ? dc1 : dc2);
      float rd = (k == 0) ? rd0 : ((k == 1) ? rd1 : rd2);
      vec2 dd = p - dc;
      col *= 1.0 - 0.40 * smoothstep(rd * 1.5 + 0.05, rd * 0.5, length(dd - vec2(0.03, -0.03)));
      float dm = smoothstep(rd + 0.004, rd - 0.004, length(dd));
      if (dm > 0.001) {
        float nz = sqrt(max(1.0 - dot(dd, dd) / (rd * rd), 0.0));
        vec3 dcol = mix(vec3(0.30, 0.14, 0.035), vec3(0.95, 0.55, 0.13), 0.45 + 0.45 * nz);
        dcol += vec3(1.0, 0.88, 0.60) * (0.70 * gs(length(dd - vec2(-rd * 0.30, rd * 0.34)), rd * 0.34));
        dcol *= 1.0 - 0.30 * gs(length(dd) - rd, 0.008);
        col = mix(col, dcol, dm);
      }
    }
  }

  // ---------------------------------------------------------------- the pan: copper band
  float band = smoothstep(Ro + 0.006, Ro - 0.008, r) * smoothstep(Rb - 0.006, Rb + 0.008, r);
  if (band > 0.001) {
    float ringT = (r - Rb) / (Ro - Rb);
    float hammer = fbm(vec2(x * 1.15 + 3.7, y * 1.15 + 9.1));
    float facet = 0.55 * vn(vec2(x * 2.7 + 1.0, y * 2.7 + 4.0)) + 0.45 * vn(vec2(x * 5.6, y * 5.6));
    float litC = clamp(0.52 - q.x * 0.155 + q.y * 0.185, 0.0, 1.0);
    vec3 cuDark = vec3(0.13, 0.045, 0.012);
    vec3 cuMid  = vec3(0.52, 0.225, 0.058);
    vec3 cuHi   = vec3(1.00, 0.60, 0.20);
    vec3 cop = mix(cuDark, cuMid, clamp(litC * 1.30, 0.0, 1.0));
    cop = mix(cop, cuHi, pow(clamp(litC, 0.0, 1.0), 3.0) * 0.70);
    cop *= 0.56 + 0.58 * hammer + 0.26 * (facet - 0.5);
    cop *= 0.90 + 0.10 * sin(ringT * 30.0 + 1.5 * vn(p * 2.0));
    // a faint verdigris in the crevices at the lower right
    cop = mix(cop, vec3(0.09, 0.16, 0.13), 0.35 * clamp(0.30 - q.x * 0.10 - q.y * 0.06, 0.0, 1.0));
    cop *= 1.0 - 0.35 * gs(r - Ro, 0.010) - 0.30 * gs(r - Rb, 0.008);
    // ten round rivets
    float rk = floor((ang + PI) / (2.0 * PI) * 10.0 + 0.5);
    float aa = (rk / 10.0) * 2.0 * PI - PI;
    vec2 rc = vec2(cos(aa), sin(aa)) * (Rb + 0.085);
    vec2 rq = q - rc; float rrv = length(rq);
    float riv = smoothstep(0.046, 0.036, rrv);
    if (riv > 0.001) {
      float rlit = clamp(0.58 - rq.x * 14.0 + rq.y * 14.0, 0.0, 1.0);
      vec3 rcol = mix(vec3(0.26, 0.13, 0.05), vec3(1.0, 0.87, 0.58), rlit);
      rcol *= 0.78 + 0.30 * smoothstep(0.046, 0.006, rrv);
      rcol *= 1.0 - 0.45 * gs(rrv - 0.044, 0.006);
      cop = mix(cop, rcol, riv);
    }
    col = mix(col, cop, band);
  }

  // ---------------------------------------------------------------- the obsidian wall inside the band
  float obsM = smoothstep(Rb + 0.006, Rb - 0.006, r) * smoothstep(Rg - 0.006, Rg + 0.006, r);
  if (obsM > 0.001) {
    float sh = exp(-pow((ang - 2.35) / 0.62, 2.0));
    float sc0 = fbm(vec2(ang * 3.0, (r - Rg) * 22.0));
    vec3 obs = vec3(0.008, 0.012, 0.022);
    obs += vec3(0.03, 0.07, 0.15) * (0.10 + 0.90 * sh) * (0.45 + 0.55 * sc0);
    obs += vec3(0.50, 0.66, 0.84) * (0.55 * pow(sh, 4.0) * gs(r - (Rb - 0.008), 0.010));
    obs += vec3(0.22, 0.35, 0.52) * (0.25 * pow(sh, 3.0) * gs(r - (Rg + 0.010), 0.008));
    col = mix(col, obs, obsM);
  }

  // ---------------------------------------------------------------- the oil: hexagons of warm oil
  float oilM = smoothstep(Rg + 0.004, Rg - 0.010, r);
  if (oilM > 0.001) {
    vec2 lut = vec2(-1.20, 1.08);              // the lamp, in the plane of the pan, upper left
    vec2 req = -(lut - q) / 4.0;               // the slope that returns the lamp

    // rotate the hex lattice slightly, let the cells grow toward the rim, and warp the walls so they meander
    float ca = cos(0.20), sa = sin(0.20);
    float rr = clamp(r / Rg, 0.0, 1.0);
    vec2 cq = vec2(ca * q.x - sa * q.y, sa * q.x + ca * q.y) / (0.455 + 0.17 * rr);
    cq += 0.11 * (vec2(vn(cq * 0.75 + 3.0), vn(cq * 0.75 + 11.0)) - 0.5);

    vec4 hx = hexCoords(cq);
    vec2 hl = hx.xy; vec2 hid = hx.zw;
    float e = 0.5 - max(abs(hl.x), 0.5 * abs(hl.x) + 0.8660254 * abs(hl.y));
    float sc = clamp(e / 0.5, 0.0, 1.0);       // 0 at wall, 1 at centre

    // the cells fade into a smooth mirror ring at the cold rim
    float cellFade = 1.0 - smoothstep(0.74, 0.95, rr);
    float top = smoothstep(0.045, 0.25, sc);
    top *= cellFade;

    // each cell its own tilt and its own warmth
    float t1 = h21(hid + 1.7), t2 = h21(hid + 5.3), t3 = h21(hid + 9.1);
    float ta = 6.2831853 * t1;
    float tm = (0.26 + 0.72 * t2) * (0.70 + 0.42 * length(req));
    vec2 T = tm * vec2(cos(ta), sin(ta));
    float d2 = dot(T * cellFade - req, T * cellFade - req);
    float crown = exp(-d2 / 0.40);
    // the slight lean of the whole pan toward the lamp
    crown = mix(crown, 1.0, 0.06 * cellFade);
    // some cells run hotter than others, and each crown's surface is a little mottled like wet glass
    float mot = 0.72 + 0.56 * vn(hl * 4.5 + hid * 3.1);
    crown *= (0.42 + 0.78 * t3) * mot;

    // the smooth amber mirror at the rim
    float mreq = dot(req, req);
    float mirror = exp(-mreq / 2.2) * 0.55 + 0.05;

    float b = 0.030 + (0.16 + 0.80 * crown) * top;
    b = mix(mirror, b, smoothstep(0.0, 0.45, cellFade));

    vec3 cDark = vec3(0.060, 0.022, 0.006);
    vec3 cAmber = vec3(0.46, 0.21, 0.040);
    vec3 cGold = vec3(1.00, 0.64, 0.19);
    vec3 cc = mix(cDark, cAmber, clamp(b * 1.5, 0.0, 1.0));
    cc = mix(cc, cGold, pow(clamp(b - 0.20, 0.0, 1.0), 1.3) * 1.10);
    // the crown's dome: a gentle lift toward its centre
    cc *= 0.78 + 0.40 * smoothstep(0.25, 1.0, sc) * cellFade;
    // grooves darken toward the wall
    cc *= 0.55 + 0.45 * top + 0.30 * (1.0 - cellFade) * (0.35 + 0.65 * exp(-mreq / 1.2));

    // a star-like spark where the filament catches a shoulder
    vec2 sp = vec2((h21(hid + 13.3) - 0.5) * 0.5, (h21(hid + 17.9) - 0.5) * 0.5);
    float sparkDot = smoothstep(0.060, 0.010, length(hl - sp));
    float sparkOn = step(0.72, h21(hid + 21.1)) * smoothstep(0.30, 0.70, crown) * cellFade * smoothstep(0.3, 0.7, sc);
    cc += vec3(1.0, 0.82, 0.50) * (0.75 * sparkDot * sparkOn);

    // the meniscus of oil climbing the obsidian wall: a bright arc on the lamp side
    float men = gs(r - (Rg - 0.050), 0.036) * (0.22 + 0.78 * pow(0.5 + 0.5 * cos(ang - 2.32), 2.0));
    cc += vec3(1.00, 0.72, 0.32) * (0.85 * men);
    // the thin dark shadow the wall casts inside the oil, on the far side from the lamp
    cc *= 1.0 - 0.50 * gs(r - (Rg - 0.085), 0.030) * (0.35 + 0.65 * pow(0.5 + 0.5 * cos(ang + 0.82), 1.5));

    // a soft warm glow lying on the oil from the lamp
    cc += vec3(0.10, 0.045, 0.014) * (0.55 * exp(-length(q - lut) * 0.55));

    col = mix(col, cc, oilM);
  }

  // ---------------------------------------------------------------- finish: filmic tone, vignette, grain
  col = pow(aces(col * 0.95), vec3(1.0 / 2.2));
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = clamp(mix(vec3(lum), col, 1.14), 0.0, 1.0);
  float vx_ = x / (uW * 0.58), vy_ = y / (uH * 0.58);
  float rv = sqrt(vx_ * vx_ + vy_ * vy_);
  col *= 1.0 - 0.38 * smoothstep(0.72, 1.34, rv);
  col *= 0.92 + 0.12 * smoothstep(0.0, 0.5, edge);
  col += (h21(floor(gl_FragCoord.xy * vec2(0.7, 0.7))) - 0.5) * 0.012;
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
      `,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 59 wall painting */
// The side walls of room LXV are painted in the shader itself: a tall window painted cold black is divided by a
// mullion and a transom into four panes on a winter night. On the glass frost has grown as six-branched dendritic
// crystals and feather fronds creeping in from the frame and the bars — the six-fold symmetry of an anisotropic
// ice boundary. In the upper-right pane a large crystal spreads its arms; in the upper-left pane the round moon
// hangs in a halo crossed by a bare branch; beyond the glass lie stars, thin clouds, snow-capped roofs and one lit
// window. Where a fingertip once touched, the ice melted and froze again as rose and straw frost with clear beads.
// Below the glass a dark slate sill holds a line of blown frost.

function frostWindowWallMaterial() {
  // room 59 — the glass where frost remembers: black window frame, winter night, dendritic frost crystals.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
precision highp float;
uniform float uW; uniform float uH; varying vec2 vUv;

float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return s; }
float gs(float t, float s){ t = t / s; return exp(-t * t); }

float seg(vec2 p, vec2 a, vec2 b, float w){
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - w;
}

// a six-branched dendritic ice crystal with feathered side branches (ferns at 60 degrees)
float crystal(vec2 p, vec2 c, float R, float rot, float seed){
  vec2 d = p - c;
  float r = length(d);
  float rr = r / R;
  if (rr > 1.0) return 0.0;
  float a = atan(d.y, d.x) - rot;
  float sec = 1.0471976;
  float a2 = mod(a + sec * 0.5, sec) - sec * 0.5;
  float lat = abs(r * sin(a2)) / R;
  float al  = r * cos(a2) / R;
  // the main arm, widening a little toward the centre
  float wArm = 0.070 * (1.0 - rr) + 0.024;
  float arm = smoothstep(wArm, wArm * 0.55, lat);
  arm = max(arm, smoothstep(0.13, 0.05, rr));
  // side teeth at +/- 60 degrees: parent position along the arm
  float rr0 = al - lat * 0.57735;
  rr0 += 0.035 * (vn(vec2(rr0 * 11.0, lat * 11.0) + seed * 7.0) - 0.5);
  float f = 7.5;
  float cell = fract(rr0 * f + seed * 3.7);
  float maxLat = 0.50 * (1.0 - rr0) * smoothstep(0.04, 0.17, rr0);
  float tw = 0.76 - 0.30 * clamp(lat / max(maxLat, 0.001), 0.0, 1.0);
  float tooth = smoothstep(tw, tw - 0.14, cell) * smoothstep(0.0, 0.05, cell)
              * smoothstep(maxLat, maxLat * 0.60, lat) * step(0.035, rr0);
  // small sub-teeth on the side branches
  float rr1 = (al - 0.25 * lat) - (lat - 0.10) * 0.57735;
  float cell1 = fract(rr1 * 15.0 + seed * 5.1);
  float sub = smoothstep(0.60, 0.42, cell1) * smoothstep(0.0, 0.08, cell1)
            * smoothstep(maxLat * 0.95, maxLat * 0.45, lat) * smoothstep(0.12, 0.28, lat);
  return clamp(max(max(arm, tooth * 0.95), sub * 0.55), 0.0, 1.0);
}

float ovalT(vec2 p, vec2 c, vec2 rad, float rot, float wob){
  vec2 d = p - c;
  float ca = cos(rot), sa = sin(rot);
  vec2 q = vec2(ca * d.x + sa * d.y, -sa * d.x + ca * d.y) / rad;
  return length(q) + wob;
}

void addBead(inout vec3 col, vec2 p, vec2 c, float rb){
  vec2 d = p - c; float r = length(d);
  float m = smoothstep(rb, rb - 0.006, r);
  if (m > 0.001) {
    float nz = sqrt(max(1.0 - dot(d, d) / (rb * rb), 0.0));
    vec3 bc = mix(vec3(0.22, 0.34, 0.52), vec3(0.72, 0.84, 0.95), 0.35 + 0.65 * nz);
    bc += vec3(1.0, 1.0, 1.0) * (0.95 * gs(length(d - vec2(-rb * 0.30, rb * 0.34)), rb * 0.26));
    bc *= 1.0 - 0.40 * gs(r - rb, 0.006);
    col = mix(col, bc, m * 0.92);
  }
}

float ray(vec2 d, float ang, float s){
  float ca = cos(ang), sa = sin(ang);
  vec2 q = vec2(ca * d.x + sa * d.y, -sa * d.x + ca * d.y);
  return exp(-abs(q.x) / (s * 0.85)) * exp(-abs(q.y) / (s * 0.055));
}
float glint(vec2 p, vec2 c, float s){
  vec2 d = p - c;
  float g = ray(d, 0.0, s) + ray(d, 1.0471976, s) + ray(d, 2.0943951, s);
  g += 1.4 * exp(-dot(d, d) / (s * s * 0.018));
  return g;
}

void main(){
  float PI = 3.14159265;
  vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
  float x = p.x, y = p.y;

  // ------------------------------------------------------------ pane geometry
  float xl = x < 0.0 ? -5.25 : 0.055;
  float xr = x < 0.0 ? -0.055 : 5.25;
  float yb = (y < 0.28) ? -2.15 : 0.325;
  float yt = (y < 0.28) ? 0.235 : 2.15;
  float dxe = min(x - xl, xr - x);
  float dye = min(y - yb, yt - y);
  float de = min(dxe, dye);
  float inWin = step(-5.25, x) * step(x, 5.25) * step(-2.15, y) * step(y, 2.15);
  float glass = smoothstep(-0.004, 0.004, de) * inWin;

  // ------------------------------------------------------------ the night beyond the glass
  vec3 sky = mix(vec3(0.045, 0.095, 0.220), vec3(0.130, 0.235, 0.460), clamp((y + 2.2) / 4.4, 0.0, 1.0));
  // thin clouds lying level
  float cl = fbm(vec2(x * 0.30 + 1.3, y * 1.55 + 4.2));
  cl = smoothstep(0.54, 0.86, cl) * (0.35 + 0.65 * smoothstep(-1.2, 1.2, y)) * 0.26;
  sky += vec3(0.19, 0.27, 0.42) * cl;
  // stars
  vec2 sg = floor(p * 2.7); vec2 sf = fract(p * 2.7);
  float sh = h21(sg);
  vec2 sp = vec2(0.22 + 0.56 * h21(sg + 1.7), 0.22 + 0.56 * h21(sg + 4.3));
  float star = smoothstep(0.075, 0.0, length(sf - sp)) * step(0.80, sh) * (0.35 + 0.65 * h21(sg + 9.1));
  sky += vec3(0.78, 0.86, 1.0) * (star * 0.85);

  // the moon in the upper-left pane, its halo and the faint 22-degree ring
  vec2 mc = vec2(-3.55, 1.38);
  float rm = 0.30;
  float dm = length(p - mc);
  sky += vec3(0.50, 0.62, 0.90) * (0.50 * gs(dm, 0.92) + 0.14 * gs(dm, 1.8));
  sky += vec3(0.52, 0.63, 0.84) * (0.055 * gs(dm - 0.86, 0.050));
  float moonM = smoothstep(rm, rm - 0.012, dm);
  float mshade = 0.88 + 0.12 * (vn(p * 19.0) * 0.6 + vn(p * 6.0) * 0.4);
  sky = mix(sky, vec3(0.975, 0.985, 1.0) * mshade, moonM);

  // snow-capped roofs of the neighbouring houses along the bottom of the lower panes
  float ridge = -1.92 + 0.095 * sin(x * 1.15 + 0.6) + 0.050 * sin(x * 2.7 + 2.1) + 0.06 * (vn(vec2(x * 1.9, 3.0)) - 0.5);
  if (y < 0.28) {
    float snow = gs(y - ridge - 0.010, 0.020);
    sky += vec3(0.46, 0.60, 0.82) * (0.85 * snow * smoothstep(0.25, 0.6, fbm(vec2(x * 3.0, y * 6.0) + 5.0) + 0.35));
    float roofM = smoothstep(0.012, -0.012, y - ridge);
    vec3 roofC = vec3(0.012, 0.018, 0.040) + vec3(0.02, 0.028, 0.05) * fbm(vec2(x * 4.0, y * 12.0));
    sky = mix(sky, roofC, roofM);
    // one small lit window, low in the lower-left pane
    vec2 lw = p - vec2(-3.18, -1.80);
    float win = smoothstep(0.095, 0.080, abs(lw.x)) * smoothstep(0.125, 0.110, abs(lw.y));
    float mullW = clamp(smoothstep(0.014, 0.004, abs(lw.x)) + smoothstep(0.012, 0.004, abs(lw.y + 0.012)), 0.0, 1.0);
    sky += vec3(1.0, 0.58, 0.20) * (win * (1.0 - 0.75 * mullW));
    sky += vec3(1.0, 0.55, 0.20) * (0.30 * gs(length(lw), 0.20));
  }

  // a bare branch reaching across the moon
  float br = seg(p, vec2(-4.98, 0.60), vec2(-2.28, 1.88), 0.021);
  br = min(br, seg(p, vec2(-4.15, 1.07), vec2(-3.55, 1.72), 0.011));
  br = min(br, seg(p, vec2(-3.72, 1.28), vec2(-3.02, 1.44), 0.010));
  br = min(br, seg(p, vec2(-3.28, 1.51), vec2(-2.72, 1.30), 0.009));
  br = min(br, seg(p, vec2(-4.55, 0.88), vec2(-4.32, 1.34), 0.010));
  br = min(br, seg(p, vec2(-2.72, 1.63), vec2(-2.36, 1.36), 0.008));
  br = min(br, seg(p, vec2(-4.62, 0.83), vec2(-5.02, 0.44), 0.009));
  br = min(br, seg(p, vec2(-3.52, 1.72), vec2(-3.34, 1.94), 0.006));
  float brM = smoothstep(0.012, -0.006, br);
  sky = mix(sky, vec3(0.010, 0.016, 0.032), brM);

  // faint veil and a slanted reflection on the glass
  sky += vec3(0.10, 0.14, 0.22) * (0.10 * gs(x * 0.36 + y * 0.93 - 0.4, 0.55));
  sky += vec3(0.06, 0.09, 0.15) * 0.45;

  // ------------------------------------------------------------ the frost on the glass
  float cr = 0.0;
  // upper-right pane: the large six-branched crystal
  cr = max(cr, crystal(p, vec2(2.72, 1.14), 1.16, 0.22, 0.13));
  cr = max(cr, crystal(p, vec2(0.98, 0.86), 0.56, 0.55, 0.71));
  cr = max(cr, crystal(p, vec2(4.55, 0.72), 0.62, 0.10, 0.37));
  cr = max(cr, crystal(p, vec2(4.25, 1.72), 0.46, 0.34, 0.59));
  // lower-left pane
  cr = max(cr, crystal(p, vec2(-2.60, -0.52), 0.84, 0.10, 0.83));
  cr = max(cr, crystal(p, vec2(-3.98, -1.34), 0.74, 0.45, 0.29));
  cr = max(cr, crystal(p, vec2(-1.48, -1.52), 0.60, 0.20, 0.47));
  cr = max(cr, crystal(p, vec2(-1.18, -0.44), 0.42, 0.70, 0.91));
  // lower-right pane
  cr = max(cr, crystal(p, vec2(1.62, -0.36), 0.82, 0.30, 0.17));
  cr = max(cr, crystal(p, vec2(3.62, -0.92), 0.78, 0.05, 0.63));
  cr = max(cr, crystal(p, vec2(2.32, -1.48), 0.54, 0.50, 0.77));
  cr = max(cr, crystal(p, vec2(4.78, -0.22), 0.50, 0.60, 0.41));
  cr = max(cr, crystal(p, vec2(0.78, -1.28), 0.44, 0.40, 0.53));
  // upper-left pane: a little frost beside the moon, the rest kept clear
  cr = max(cr, crystal(p, vec2(-4.78, 0.62), 0.40, 0.30, 0.61));
  cr = max(cr, crystal(p, vec2(-1.12, 0.86), 0.42, 0.25, 0.09));
  // large fronds growing in from the frame and the bars, half hidden by the wood
  cr = max(cr, crystal(p, vec2(-1.95, 2.26), 0.88, 0.50, 0.21));
  cr = max(cr, crystal(p, vec2(-0.50, 0.95), 0.68, 0.90, 0.31));
  cr = max(cr, crystal(p, vec2(-5.34, 0.40), 0.80, 0.30, 0.43));
  cr = max(cr, crystal(p, vec2(-3.80, 0.30), 0.72, 0.60, 0.57));
  cr = max(cr, crystal(p, vec2(1.10, 2.26), 0.85, 0.40, 0.11));
  cr = max(cr, crystal(p, vec2(5.34, 1.35), 0.80, 0.20, 0.23));
  cr = max(cr, crystal(p, vec2(2.85, 2.30), 0.74, 0.90, 0.33));
  cr = max(cr, crystal(p, vec2(0.22, 0.42), 0.70, 0.60, 0.49));
  cr = max(cr, crystal(p, vec2(4.42, 2.26), 0.68, 1.10, 0.67));
  cr = max(cr, crystal(p, vec2(-5.34, -0.60), 0.85, 0.20, 0.79));
  cr = max(cr, crystal(p, vec2(-5.34, -1.92), 0.80, 0.50, 0.87));
  cr = max(cr, crystal(p, vec2(-3.62, 0.34), 0.74, 0.30, 0.93));
  cr = max(cr, crystal(p, vec2(-1.22, 0.34), 0.74, 0.80, 0.15));
  cr = max(cr, crystal(p, vec2(-0.36, -0.92), 0.78, 0.40, 0.27));
  cr = max(cr, crystal(p, vec2(0.36, 0.18), 0.74, 0.50, 0.39));
  cr = max(cr, crystal(p, vec2(5.34, -0.45), 0.80, 0.40, 0.51));
  cr = max(cr, crystal(p, vec2(5.34, -1.76), 0.80, 0.10, 0.63));
  cr = max(cr, crystal(p, vec2(2.62, 0.34), 0.78, 0.70, 0.75));
  cr = max(cr, crystal(p, vec2(0.52, -1.94), 0.80, 0.90, 0.85));
  cr = max(cr, crystal(p, vec2(-2.30, 0.30), 0.66, 0.20, 0.05));

  // feather frost creeping inward from the frame and the bars
  float fn = fbm(p * 2.4 + vec2(3.1, 8.7));
  float fingers = fbm(vec2(p.x * 6.5, p.y * 6.5) + 1.7);
  float reach = 1.05 * (0.30 + 0.85 * fn) + 0.28 * fingers;
  float feather = smoothstep(0.60, 0.14, de / max(reach, 0.05));
  feather *= 0.64 + 0.36 * smoothstep(0.30, 0.62, fbm(p * 4.0 + vec2(9.0, 3.0)));
  feather *= 0.70 + 0.30 * vn(p * 15.0);
  // a fine dust of frost over the panes
  float dust = smoothstep(0.60, 0.86, fbm(p * 3.3 + vec2(11.0, 2.0))) * 0.36;

  float frostAmt = clamp(max(cr, max(feather, dust)), 0.0, 1.0);
  frostAmt *= glass;
  float grain = 0.55 * vn(p * 27.0) + 0.45 * vn(p * 58.0);
  float frostBody = smoothstep(0.22, 0.72, frostAmt) * (0.80 + 0.20 * grain);
  vec3 frostCol = mix(vec3(0.60, 0.73, 0.92), vec3(0.93, 0.96, 1.00), smoothstep(0.30, 0.95, frostAmt));
  frostCol *= 0.85 + 0.22 * grain;
  vec3 gcol = mix(sky, frostCol, frostBody);
  // a faint cold haze around the frost
  gcol += vec3(0.10, 0.16, 0.28) * (0.30 * smoothstep(0.02, 0.40, frostAmt) * (1.0 - frostBody));

  // ------------------------------------------------------------ the places a fingertip touched: rose and straw frost, thirty degrees turned
  float w1 = 0.06 * (vn(p * 10.0 + 1.0) - 0.5);
  float t1 = ovalT(p, vec2(-2.86, 0.70), vec2(0.25, 0.20), 0.30, w1);
  float t2 = min(ovalT(p, vec2(1.52, -1.60), vec2(0.29, 0.34), 0.22, w1),
             min(ovalT(p, vec2(2.04, -1.66), vec2(0.26, 0.33), 0.22, w1),
                 ovalT(p, vec2(2.50, -1.74), vec2(0.22, 0.28), 0.22, w1)));
  float thaw1 = smoothstep(1.02, 0.92, t1);
  float thaw2 = smoothstep(1.02, 0.92, t2);
  float thaw = max(thaw1, thaw2) * glass;
  // warm frost pattern: fern-like patches in rose and straw
  float wp = smoothstep(0.34, 0.64, fbm(p * 8.0 + vec2(4.0, 6.0))) * 0.75 + 0.28 * vn(p * 34.0);
  vec3 warmCol = mix(vec3(0.96, 0.78, 0.69), vec3(0.98, 0.91, 0.72), clamp(vn(p * 16.0 + 2.0) * 1.3 - 0.15, 0.0, 1.0));
  warmCol *= 0.82 + 0.34 * wp;
  gcol = mix(gcol, mix(sky * 0.85 + vec3(0.30, 0.20, 0.14) * 0.40, warmCol, 0.50 + 0.46 * wp), thaw);
  // a thin white tide line along the edge of each melted place
  float wt = min(smoothstep(0.075, 0.0, abs(t1 - 0.99)), smoothstep(0.075, 0.0, abs(t2 - 0.99)));
  gcol = mix(gcol, vec3(0.90, 0.92, 0.94), 0.55 * wt * glass);
  // clear water beads left in the melted places
  addBead(gcol, p, vec2(-2.90, 0.74), 0.030);
  addBead(gcol, p, vec2(-2.80, 0.65), 0.022);
  addBead(gcol, p, vec2(-2.94, 0.62), 0.018);
  addBead(gcol, p, vec2(1.38, -1.52), 0.040);
  addBead(gcol, p, vec2(1.74, -1.72), 0.034);
  addBead(gcol, p, vec2(2.16, -1.58), 0.030);
  addBead(gcol, p, vec2(2.42, -1.80), 0.026);
  addBead(gcol, p, vec2(1.62, -1.84), 0.024);
  addBead(gcol, p, vec2(2.26, -1.84), 0.022);

  // star-like glints on the crystals
  float gl = 0.0;
  gl += glint(p, vec2(2.30, 1.06), 0.34);
  gl += glint(p, vec2(3.28, 1.32), 0.30);
  gl += glint(p, vec2(2.98, 0.62), 0.26);
  gl += glint(p, vec2(1.96, 1.62), 0.24);
  gl += glint(p, vec2(0.96, 0.98), 0.24);
  gl += glint(p, vec2(4.44, 0.80), 0.26);
  gl += glint(p, vec2(-2.46, -0.46), 0.30);
  gl += glint(p, vec2(-2.86, -0.82), 0.26);
  gl += glint(p, vec2(-3.84, -1.22), 0.26);
  gl += glint(p, vec2(-1.36, -1.38), 0.24);
  gl += glint(p, vec2(1.50, -0.28), 0.30);
  gl += glint(p, vec2(3.48, -0.80), 0.30);
  gl += glint(p, vec2(3.84, -1.14), 0.24);
  gl += glint(p, vec2(2.42, -1.36), 0.24);
  gl += glint(p, vec2(4.70, -0.30), 0.24);
  gcol += vec3(0.93, 0.97, 1.0) * (gl * 0.95 * smoothstep(0.12, 0.5, frostAmt + thaw * 0.4) * glass);

  // the frame's shadow on the glass, darkening toward the wood
  gcol *= 0.58 + 0.42 * smoothstep(0.0, 0.10, de);

  // ------------------------------------------------------------ the cold black frame and the slate sill
  float fd = max(-de, 0.0);
  float g1 = fbm(vec2(x * 0.9 + y * 0.45, y * 8.0 + x * 1.4) + 2.0);
  float g2 = fbm(vec2(x * 2.4 + 1.0, y * 20.0 + 3.0) + 7.0);
  vec3 wood = vec3(0.046, 0.058, 0.080);
  wood *= 0.66 + 0.58 * g1 + 0.26 * (g2 - 0.5);
  float crack = smoothstep(0.030, 0.0, abs(fbm(vec2(x * 1.7 + y * 0.3, y * 10.0) + 4.0) - 0.5));
  wood += vec3(0.055, 0.070, 0.098) * (crack * 0.55);
  // the bevel next to the glass catches the cold light
  wood += vec3(0.20, 0.26, 0.36) * (0.60 * exp(-fd * 46.0));
  // hoarfrost dust on the frame beside the glass
  float fdd = smoothstep(0.085, 0.0, fd) * smoothstep(0.34, 0.78, vn(p * 30.0) * 0.55 + 0.45 * fbm(p * 9.0));
  wood += vec3(0.44, 0.54, 0.70) * (fdd * 0.62);
  // darker toward the outer edge of the sheet
  float eg = min(min(6.1 - abs(x), 2.7 - abs(y)), 2.0);
  wood *= 0.52 + 0.48 * smoothstep(0.0, 0.9, eg);

  if (y < -2.15) {
    float tt = clamp((-2.15 - y) / 0.55, 0.0, 1.0);
    wood = mix(vec3(0.090, 0.108, 0.140), vec3(0.022, 0.028, 0.044), smoothstep(0.0, 1.0, tt));
    wood *= 0.80 + 0.36 * fbm(vec2(x * 3.0 + 1.0, y * 26.0));
    wood += vec3(0.55, 0.66, 0.84) * (0.60 * smoothstep(0.085, 0.0, abs(y + 2.13)) * smoothstep(0.30, 0.78, vn(p * 24.0) * 0.5 + 0.5 * fbm(p * 8.0 + 3.0)));
    wood += vec3(0.10, 0.12, 0.16) * (0.50 * smoothstep(0.02, 0.0, abs(y + 2.16)));
  }

  vec3 col = mix(wood, gcol, glass);

  // ------------------------------------------------------------ finish: slight grain and vignette
  col *= 0.90 + 0.20 * smoothstep(0.0, 0.45, min(min(vUv.x, 1.0 - vUv.x) * 1.6, min(vUv.y, 1.0 - vUv.y) * 1.6));
  col += (h21(floor(gl_FragCoord.xy * vec2(0.7, 0.7))) - 0.5) * 0.010;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
      `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 60 wall painting */
// The side walls of room LXVI are painted in the shader itself: a matte black-glazed stoneware plate sits on a
// black basalt millstone carved with eleven curved wings of furrows, on a charred table under one low winter window
// from the upper left. A shallow film of salt water inside the plate has dried from its edge; where the water was
// pinned to the glaze the salt settled as cubic hopper crystals along the contact line — the coffee-ring effect —
// leaving white rings that thicken and break as the edge stuck and slipped inwards. A second pool at the upper
// right re-dissolved part of the first and laid its own rings; two drops ate round holes; two fingertip pushes
// laid fans of fine arcs beyond the old ring. Outside the plate: a white porcelain dish of coarse sea salt, a black-
// glazed cup still holding brine with its first thin white ring, and a salt flower of large hopper crystals.

function saltRingsWallMaterial() {
  // room 60 — the white rings left by drying: basalt millstone, black-glazed plate, halite hopper-crystal rings.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
precision highp float;
uniform float uW; uniform float uH; varying vec2 vUv;

float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return s; }
float gs(float t, float s){ t = t / s; return exp(-t * t); }

// the pinned contact line is not a circle: F1 (wavenumbers 2–5) and F2 (7–13) close slowly wobbling outlines
float F1(float a){
  return 0.40 * cos(2.0 * a + 0.6) + 0.34 * cos(3.0 * a - 1.2) + 0.27 * cos(4.0 * a + 2.1) + 0.20 * cos(5.0 * a + 0.3);
}
float F2(float a){
  return 0.22 * cos(7.0 * a + 1.1) + 0.19 * cos(8.0 * a - 0.4) + 0.16 * cos(9.0 * a + 2.6)
       + 0.14 * cos(10.0 * a + 0.9) + 0.12 * cos(11.0 * a - 1.7) + 0.10 * cos(13.0 * a + 0.2);
}

// a coffee ring: sharp exponential cut outside the contact line, Gaussian tail inside
float ringAt(float ra, float R, float k, float wOut, float wIn){
  float d = ra - k * R;
  return d < 0.0 ? exp(d / wOut) : exp(-(d / wIn) * (d / wIn));
}

// one large hopper crystal: returns (coverage, shade); l is the local square in [-1,1]
vec2 hopper(vec2 p, vec2 c, float sz, float rot, float n){
  vec2 d = p - c;
  float cs = cos(rot), sn = sin(rot);
  vec2 l = vec2(d.x * cs + d.y * sn, -d.x * sn + d.y * cs) / sz;
  float t = max(abs(l.x), abs(l.y));
  if (t > 1.0) return vec2(0.0);
  float x = t * n;
  float h = (floor(x) + 0.18 + 0.74 * fract(x)) / n;
  float lit = 0.70 + 0.42 * dot(normalize(d + vec2(1e-4)), vec2(-0.707, 0.707));
  lit = clamp(lit, 0.34, 1.18);
  float edge = smoothstep(0.0, 0.10, 1.0 - t);
  float sh = (0.30 + 0.84 * h) * lit;
  return vec2(edge, clamp(sh, 0.0, 1.35));
}

void main(){
  float PI = 3.14159265;
  vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
  float x = p.x, y = p.y;
  float eg = min(min(6.1 - abs(x), 2.7 - abs(y)), 2.0);
  // the window stands high at the upper left: everything is lit along (-x, +y)
  vec2 ldir = vec2(-0.7071, 0.7071);
  float litB = clamp(0.46 - x * 0.070 + y * 0.105, 0.0, 1.0);

  vec2 pc = vec2(0.0, 0.06);          // the plate centre
  float Rp = 1.78;                    // the outer edge of the rolled lip
  vec2 pm = pc + vec2(0.03, -0.02);   // the millstone centre
  float Ro = 2.18;                    // the outer edge of the millstone
  vec2 q = p - pc;
  float r = length(q);
  float ang = atan(q.y, q.x);
  vec2 qm = p - pm;
  float rm = length(qm);
  float am = atan(qm.y, qm.x);

  // ================================================================ the charred table
  float g1 = fbm(vec2(x * 0.50 + 2.0, y * 0.95 + 5.0));
  float g2 = fbm(vec2(x * 1.35 + 8.0, y * 3.1 + 1.0));
  float g3 = fbm(vec2(x * 0.42 + 13.0, y * 14.0 + 7.0));       // long charred grain lying along x
  float stk = 0.55 * vn(vec2(x * 0.55 + y * 0.06, y * 10.5)) + 0.45 * vn(vec2(x * 1.3 + 3.0, y * 27.0 + 2.0));
  vec3 table = mix(vec3(0.018, 0.017, 0.016), vec3(0.132, 0.124, 0.114), clamp(0.50 * g1 + 0.30 * g2 + 0.34 * g3, 0.0, 1.0));
  table *= 0.62 + 0.62 * stk;
  table *= 0.22 + 1.26 * litB;
  // the low winter window lying across the table as a soft long streak at the upper left
  float streak = gs((x * 0.55 + y * 0.83) + 1.6 + 0.30 * vn(p * 0.5), 0.50);
  table += vec3(0.070, 0.066, 0.058) * (0.42 * streak * clamp(0.60 - x * 0.09 + y * 0.10, 0.0, 1.0));
  table += vec3(0.030, 0.029, 0.027) * (0.45 * gs(length(p - vec2(-4.6, 2.0)), 3.2));
  // the shadow of the millstone pulled long to the lower right
  table *= 1.0 - 0.55 * smoothstep(Ro + 0.62, Ro - 0.04, length(qm - vec2(0.26, -0.30)));
  // darker towards the far ends of the wall
  table *= 0.55 + 0.45 * smoothstep(0.0, 1.6, eg);

  vec3 col = table;

  // ================================================================ the white porcelain dish of coarse salt, upper right
  vec2 pd = vec2(3.55, 1.62);
  {
    vec2 dp = p - pd; float rd = length(dp);
    float rmD = 0.43;
    col *= 1.0 - 0.50 * smoothstep(rmD + 0.17, rmD - 0.03, length(dp - vec2(0.085, -0.095)));
    float dm = smoothstep(rmD + 0.008, rmD - 0.008, rd);
    if (dm > 0.001) {
      float d = rd / rmD;
      float lg = clamp(0.55 + 0.55 * dot(normalize(dp + vec2(1e-4)), ldir), 0.0, 1.2);
      vec3 por = vec3(0.64, 0.62, 0.575) * (0.58 + 0.52 * lg);
      // inner wall: the top of the inner wall falls into shadow, the room side catches the light
      por *= mix(0.72, 1.06, smoothstep(0.64, 0.80, d));
      // the rolled outer rim catches a thin sheen on the upper left
      por += vec3(0.22, 0.21, 0.195) * (0.55 * smoothstep(0.80, 0.86, d) * smoothstep(0.985, 0.90, d) * smoothstep(0.2, 0.9, lg));
      // the outer lip falls away
      por *= mix(1.0, 0.62, smoothstep(0.93, 1.0, d));
      // the heap of coarse sea salt, a hollowed dome of small hopper and cube crystals
      vec2 dh = dp / vec2(0.270, 0.252);
      float rh = length(dh);
      float hm = smoothstep(1.03, 0.94, rh);
      vec3 dishC = por;
      if (hm > 0.001) {
        vec2 cg = dp * 46.0; vec2 ci = floor(cg); vec2 lc = fract(cg) - 0.5;
        float cr = h21(ci + 41.0);
        float tt = max(abs(lc.x), abs(lc.y)) * 2.0;
        float stp = floor(tt * 3.0 + cr) / 4.0;
        float fac = 0.62 + 0.46 * stp + 0.16 * cr;
        float dome = 0.74 + 0.42 * (1.0 - rh * rh) * clamp(0.5 + 0.5 * dot(normalize(dh + vec2(1e-4)), ldir), 0.0, 1.0);
        float hollow = 0.86 + 0.20 * rh;
        vec3 sc = vec3(0.88, 0.87, 0.84) * fac * dome * hollow;
        dishC = mix(por, sc, smoothstep(0.0, 0.30, hm));
      }
      col = mix(col, dishC, dm);
    }
    // a few crystals that fell out of the dish lie scattered on the charred table below it
    vec2 sg = dp * 26.0; vec2 si = floor(sg); vec2 sl = fract(sg) - 0.5;
    float sr = h21(si + 7.7);
    float scat = step(0.84, sr) * smoothstep(0.42, 0.25, max(abs(sl.x), abs(sl.y)))
               * smoothstep(0.56, 0.50, rd) * smoothstep(0.62, 0.86, rd) * step(dp.y, 0.25) * smoothstep(-1.1, -0.8, dp.y);
    col = mix(col, vec3(0.80, 0.79, 0.76) * (0.72 + 0.5 * h21(si + 2.2)), clamp(scat, 0.0, 1.0) * (1.0 - dm));
  }

  // ================================================================ the small black-glazed cup still holding brine, lower left
  vec2 pcup = vec2(-3.55, -1.60);
  {
    vec2 dp = p - pcup; float rd = length(dp);
    float rmC = 0.37;
    col *= 1.0 - 0.50 * smoothstep(rmC + 0.15, rmC - 0.03, length(dp - vec2(0.07, -0.08)));
    float cm = smoothstep(rmC + 0.008, rmC - 0.008, rd);
    if (cm > 0.001) {
      float d = rd / rmC;
      float lg = clamp(0.55 + 0.55 * dot(normalize(dp + vec2(1e-4)), ldir), 0.0, 1.2);
      vec3 cup = vec3(0.070, 0.076, 0.086) * (0.62 + 0.62 * lg) * (0.86 + 0.26 * vn(dp * 40.0));
      // the rolled lip with a thin sheen on the upper-left shoulder
      cup += vec3(0.17, 0.175, 0.19) * (0.62 * smoothstep(0.80, 0.86, d) * smoothstep(0.985, 0.90, d) * smoothstep(0.2, 0.9, lg));
      cup *= mix(1.0, 0.55, smoothstep(0.93, 1.0, d));
      // the inner wall of the cup
      float wallM = smoothstep(0.70, 0.76, d) * smoothstep(0.86, 0.78, d);
      cup = mix(cup, cup * 1.25 + vec3(0.03, 0.032, 0.036), wallM);
      // the brine: a mirror lying to 0.70 of the radius; the window lies on it as a blurred oval, meniscus bright at the edge
      float wt = smoothstep(0.705, 0.69, d);
      if (wt > 0.001) {
        vec2 dw = dp / rmC;
        float oval = smoothstep(1.0, 0.35, length((dw - vec2(-0.10, 0.06)) / vec2(0.34, 0.20)));
        vec3 brine = vec3(0.095, 0.110, 0.130);
        brine += vec3(0.42, 0.44, 0.47) * (oval * 0.62);
        brine += vec3(0.55, 0.57, 0.60) * (0.30 * gs(length((dw - vec2(-0.16, 0.13)) / vec2(0.18, 0.06)), 1.0));
        brine *= 0.70 + 0.40 * smoothstep(0.0, 0.65, d);
        // the first thin white ring just forming along the water line, tiny crystals riding on it
        float rr = abs(d - 0.690);
        float ring = smoothstep(0.034, 0.010, rr);
        float cg = h21(floor(vec2(atan(dw.y, dw.x) * 30.0, 1.0)) + floor(dw * 60.0)) ;
        brine = mix(brine, vec3(0.86, 0.86, 0.84) * (0.72 + 0.45 * cg), ring * (0.72 + 0.28 * cg));
        // bright meniscus line at the outer edge of the water
        brine += vec3(0.44, 0.46, 0.50) * (0.50 * smoothstep(0.016, 0.002, abs(d - 0.700)));
        cup = mix(cup, brine, wt);
      }
      col = mix(col, cup, cm);
    }
  }

  // ================================================================ the salt flower, lower right — eight large hopper crystals leaning together
  vec2 pf = vec2(3.74, -1.52);
  {
    col *= 1.0 - 0.42 * smoothstep(0.62, 0.08, length((p - pf) - vec2(0.07, -0.08)));
    vec2 h1 = hopper(p, pf + vec2(-0.14, 0.11), 0.165, 0.32, 4.0);
    vec2 h2 = hopper(p, pf + vec2(0.04, 0.17), 0.155, 0.95, 3.0);
    vec2 h3 = hopper(p, pf + vec2(0.17, 0.05), 0.170, 0.12, 5.0);
    vec2 h4 = hopper(p, pf + vec2(0.19, -0.14), 0.160, 0.66, 4.0);
    vec2 h5 = hopper(p, pf + vec2(0.05, -0.20), 0.150, 1.22, 3.0);
    vec2 h6 = hopper(p, pf + vec2(-0.14, -0.17), 0.165, 0.48, 4.0);
    vec2 h7 = hopper(p, pf + vec2(-0.20, -0.02), 0.155, 1.05, 5.0);
    vec2 h8 = hopper(p, pf + vec2(-0.01, -0.01), 0.180, 0.22, 4.0);
    // inner glow of the salt flower
    float glow = gs(length(p - pf), 0.30);
    col += vec3(0.42, 0.42, 0.41) * (0.22 * glow);
    vec3 fc = vec3(0.86, 0.86, 0.84);
    // blend the crystals back to front by coverage
    float cov = 0.0; float shd = 0.0;
    if (h1.x > cov) { cov = h1.x; shd = h1.y; }
    if (h2.x > cov) { cov = h2.x; shd = h2.y; }
    if (h3.x > cov) { cov = h3.x; shd = h3.y; }
    if (h4.x > cov) { cov = h4.x; shd = h4.y; }
    if (h5.x > cov) { cov = h5.x; shd = h5.y; }
    if (h6.x > cov) { cov = h6.x; shd = h6.y; }
    if (h7.x > cov) { cov = h7.x; shd = h7.y; }
    if (h8.x > cov) { cov = h8.x; shd = h8.y; }
    col = mix(col, fc * shd, clamp(cov, 0.0, 1.0) * 0.96);
    // crumbs of crystal around the flower
    vec2 bg = (p - pf) * 30.0; vec2 bi = floor(bg); vec2 bl = fract(bg) - 0.5;
    float br = h21(bi + 13.0);
    float crumb = step(0.80, br) * smoothstep(0.44, 0.24, max(abs(bl.x), abs(bl.y))) * smoothstep(0.38, 0.50, length(p - pf)) * smoothstep(0.74, 0.52, length(p - pf));
    col = mix(col, vec3(0.78, 0.78, 0.76) * (0.65 + 0.5 * h21(bi + 6.0)), clamp(crumb * (1.0 - cov), 0.0, 1.0));
  }

  // ================================================================ the millstone — black basalt, eleven curved wings of furrows
  float millM = smoothstep(Ro + 0.006, Ro - 0.006, rm) * smoothstep(Rp - 0.02, Rp + 0.04, rm);
  // the thickness of the millstone showing along the near (lower) side
  float sideD = length(qm - vec2(0.0, -0.088)) - Ro;
  float sideM = smoothstep(0.010, -0.010, sideD) * smoothstep(Ro - 0.012, Ro + 0.006, rm) * smoothstep(Ro + 2.0, Ro + 0.4, length(qm));
  if (sideM > 0.001) {
    vec3 side = vec3(0.040, 0.038, 0.035) * (0.72 + 0.55 * vn(vec2(qm.x * 40.0, qm.y * 7.0)));
    side *= 0.70 + 0.50 * clamp(0.5 - (qm.x) * 0.14, 0.0, 1.0);
    side += vec3(0.10, 0.098, 0.092) * (0.55 * smoothstep(0.022, 0.0, abs(sideD + 0.008)));
    col = mix(col, side, sideM);
  }
  if (millM > 0.001) {
    float tm = clamp((rm - Rp) / (Ro - Rp), 0.0, 1.0);
    float w0 = fract((am + 0.88 * tm) * 11.0 / (2.0 * PI));
    float gMain = smoothstep(0.050, 0.014, abs(w0 - 0.090));
    float c4 = abs(fract((w0 - 0.20) / 0.090) - 0.5) * 0.090;
    float gComb = smoothstep(0.022, 0.005, c4) * step(0.20, w0) * step(w0, 0.57);
    float c10 = abs(fract((w0 - 0.59) / 0.0405) - 0.5) * 0.0405;
    float gTooth = smoothstep(0.012, 0.003, c10) * step(0.59, w0) * step(w0, 0.985);
    float g = max(gMain, max(gComb * 0.85, gTooth * 0.62));
    float wear = 0.70 + 0.60 * vn(vec2(am * 2.2 + 3.0, tm * 3.4));
    g *= wear;
    float lgm = clamp(0.50 + 0.55 * dot(normalize(qm + vec2(1e-4)), ldir), 0.0, 1.25);
    vec3 bas = vec3(0.118, 0.112, 0.104) * (0.62 + 0.55 * fbm(qm * 6.0 + 2.0)) * (0.45 + 0.78 * lgm);
    // chisel dressing marks and small pits
    bas *= 0.88 + 0.26 * vn(qm * 55.0 + 3.0);
    float pit = step(0.955, h21(floor(qm * 42.0) + 9.0));
    bas *= 1.0 - 0.55 * pit * smoothstep(0.42, 0.18, max(abs(fract(qm.x * 42.0) - 0.5), abs(fract(qm.y * 42.0) - 0.5)));
    // the furrows sink into dark
    bas *= 1.0 - 0.74 * g;
    // a faint raised edge at the lip of every groove catches the window
    float ridge = max(smoothstep(0.062, 0.052, abs(w0 - 0.090)) * smoothstep(0.040, 0.052, abs(w0 - 0.090)), 0.0);
    bas += vec3(0.10, 0.096, 0.090) * (0.55 * ridge * smoothstep(0.1, 0.9, lgm));
    // the rounded outer edge of the millstone
    bas += vec3(0.085, 0.080, 0.072) * (0.75 * smoothstep(0.045, 0.006, abs(rm - Ro + 0.012)) * smoothstep(0.25, 0.95, clamp(0.5 + 0.5 * dot(normalize(qm), ldir), 0.0, 1.0)));
    // three old knocks on the edge
    float knock = 0.0;
    knock = max(knock, smoothstep(0.050, 0.012, length(vec2((am - 2.55) * rm, rm - Ro + 0.035))));
    knock = max(knock, smoothstep(0.042, 0.010, length(vec2((am + 0.50) * rm, rm - Ro + 0.030))));
    knock = max(knock, smoothstep(0.058, 0.014, length(vec2((am + 2.30) * rm, rm - Ro + 0.040))));
    bas *= 1.0 - 0.62 * knock;
    // mica glints, rare and tiny
    vec2 mg = qm * 70.0; vec2 mi = floor(mg); vec2 ml = fract(mg) - 0.5;
    float mr = h21(mi + 31.0);
    float mica = step(0.9965, mr) * smoothstep(0.20, 0.04, length(ml)) * smoothstep(0.25, 0.85, lgm);
    bas += vec3(0.62, 0.60, 0.55) * (0.85 * mica);
    col = mix(col, bas, millM);
  }

  // ================================================================ the plate — matte black glaze, hand-thrown stoneware
  float rimM = smoothstep(Rp + 0.006, Rp - 0.006, r) * (1.0 - smoothstep(Rp * 0.795 - 0.015, Rp * 0.795 + 0.02, r));
  // 1) the rim: inner wall (rho 0.795–0.838), the broad shoulder (0.838–0.968) and the rolled lip (0.968–0.995)
  {
    float rimM2 = smoothstep(Rp + 0.006, Rp - 0.006, r) * smoothstep(Rp * 0.795 - 0.02, Rp * 0.80 - 0.005, r);
    if (rimM2 > 0.001) {
      float rho = r / Rp;
      float lgd = clamp(0.50 + 0.55 * dot(normalize(q + vec2(1e-4)), ldir), 0.0, 1.15);
      float flash = fbm(vec2(cos(ang) * 1.6 + 1.0, sin(ang) * 1.6 + rho * 4.0 + 2.0));
      vec3 glaze = vec3(0.058, 0.062, 0.071) + vec3(0.026, 0.020, 0.012) * (flash - 0.5) * 1.3;
      // the wheel's turning ripples on the broad shoulder
      float wheel = 0.5 + 0.5 * sin(rho * 155.0 + 0.9 * vn(q * 6.0));
      glaze *= 0.86 + 0.22 * wheel + 0.20 * (vn(vec2(ang * 14.0, rho * 90.0)) - 0.5);
      // a few iron specks and small pinholes in the glaze
      vec2 pg = q * 52.0; vec2 pi_ = floor(pg); vec2 pl = fract(pg) - 0.5;
      float pr = h21(pi_ + 17.0);
      glaze *= 1.0 - 0.45 * step(0.972, pr) * smoothstep(0.30, 0.08, length(pl));
      glaze += vec3(0.10, 0.075, 0.050) * (0.55 * step(0.965, pr) * step(pr, 0.972) * smoothstep(0.26, 0.06, length(pl)));
      // matte glaze returns the window as a broad blurred sheen: upper-left shoulder and lower-right inner wall
      float sh1 = smoothstep(0.838, 0.885, rho) * smoothstep(0.972, 0.925, rho) * pow(lgd, 2.2);
      float sh2 = smoothstep(0.797, 0.812, rho) * smoothstep(0.842, 0.822, rho) * pow(1.0 - lgd, 1.8);
      glaze += vec3(0.150, 0.158, 0.176) * (0.86 * sh1);
      glaze += vec3(0.120, 0.124, 0.136) * (0.80 * sh2);
      // the rolled lip where the glaze thinned: iron burns red-brown
      float lip = smoothstep(0.962, 0.980, rho) * smoothstep(1.0, 0.990, rho);
      glaze = mix(glaze, vec3(0.215, 0.105, 0.060) * (0.55 + 0.75 * lgd), 0.78 * lip * (0.55 + 0.45 * flash));
      glaze *= 0.80 + 0.30 * lgd;
      // the shadow of the plate on the millstone, already laid under the rim
      col = mix(col, glaze, rimM2);
    }
  }
  // 2) the well — the shallow floor inside the plate, where the water dried
  float wellM = smoothstep(Rp * 0.795 + 0.025, Rp * 0.795 - 0.015, r);
  if (wellM > 0.001) {
    float rho = r / Rp;
    float lgd = clamp(0.50 + 0.55 * dot(normalize(q + vec2(1e-4)), ldir), 0.0, 1.15);
    vec3 glaze = vec3(0.050, 0.054, 0.062) * (0.85 + 0.28 * vn(q * 30.0));
    glaze *= 0.78 + 0.30 * lgd;
    // the window hides behind the far inner wall: a soft shadow crescent at the upper-left edge of the well
    float crescent = smoothstep(0.795, 0.70, rho) * smoothstep(0.52, 0.74, rho) * pow(lgd, 2.6);
    glaze *= 1.0 - 0.34 * crescent;
    // a faint glaze sheen low on the lower-right floor
    glaze += vec3(0.050, 0.054, 0.060) * (0.55 * smoothstep(0.795, 0.70, rho) * pow(1.0 - lgd, 2.2));

    // ---------------------------------------------- the rings of halite crystals
    // well coordinates: the edge of the well is the unit circle; v is turned so the angles match the plate
    vec2 w = vec2(q.x, -q.y) / (Rp * 0.795);

    // A — the first pool: centre (−0.055, 0.025), seven rings along a slowly wobbling outline
    vec2 dA = w - vec2(-0.055, 0.025);
    float ra = length(dA);
    float th = atan(dA.y, dA.x);
    float RA = 0.70 * (1.0 + 0.06 * F1(th) + 0.03 * F2(th));
    float angMod = clamp(0.62 + 0.42 * sin(2.0 * th + 0.8) + 0.24 * sin(5.0 * th + 2.4) + 0.16 * sin(8.0 * th - 0.6), 0.12, 1.5);
    float gate = smoothstep(-0.52, 0.18, sin(3.0 * th + 0.7) + 0.55 * sin(5.0 * th + 2.2) + 0.35 * sin(7.0 * th - 1.0));
    float ripple = 0.0040 * sin(47.0 * th) + 0.0022 * sin(83.0 * th + 1.0);   // fine ripples at the growing front
    float raJ = ra - ripple * (ra / RA - 0.5);
    float A = 0.0;
    float island = 0.52 + 0.68 * smoothstep(0.25, 0.75, vn(vec2(th * 4.0 + 1.0, 2.0)));
    A += 1.02 * angMod * island * ringAt(raJ, RA, 1.000, 0.0048, 0.036);
    A += 0.40 * angMod * ringAt(raJ, RA, 0.958, 0.0046, 0.028);
    A += 0.54 * angMod * ringAt(raJ, RA, 0.884, 0.0054, 0.022);
    A += 0.42 * angMod * gate * ringAt(raJ, RA, 0.766, 0.0060, 0.019);
    A += 0.30 * angMod * gate * ringAt(raJ, RA, 0.632, 0.0064, 0.016);
    A += 0.25 * angMod * gate * ringAt(raJ, RA, 0.482, 0.0068, 0.014);
    A += 0.20 * angMod * gate * ringAt(raJ, RA, 0.312, 0.0070, 0.012);
    // the coarse cluster where the last drop dried
    A += 0.60 * smoothstep(0.112, 0.094, ra / RA) * (0.82 + 0.36 * vn(vec2(th * 9.0, 3.0)));
    // the thin film's wash of micro-crystals between the rings, and the scatter of satellite crystals outside
    A += 0.045 * smoothstep(RA * 1.02, RA * 0.90, ra) * (0.35 + 0.9 * vn(w * 40.0));
    A += 0.11 * smoothstep(RA * 1.13, RA * 1.02, ra) * smoothstep(RA * 0.985, RA * 1.01, ra) * vn(w * 90.0);

    // the two places a fingertip pushed the water's edge outwards: a fan of three finer arcs, the old ring cut
    for (int k = 0; k < 2; k++) {
      float phi = k == 0 ? -0.16 : 1.32;
      vec2 n = vec2(cos(phi), sin(phi));
      vec2 tg = vec2(-n.y, n.x);
      float Rp_ = 0.70 * (1.0 + 0.06 * F1(phi) + 0.03 * F2(phi));
      float s = dot(w, n) - Rp_;                 // outward distance beyond the old contact line
      float qq = abs(dot(w, tg));                // sideways offset
      float L = 0.25 + 0.03 * (phi < 0.0 ? 1.0 : -1.0);
      float corridor = gs(qq, 0.040) * smoothstep(-0.10, -0.045, s) * smoothstep(0.040, 0.005, s);
      A *= 1.0 - 0.90 * corridor;
      float along = clamp(s / L, 0.0, 1.0);
      float fanW = 0.020 + 0.085 * along;
      float fanM = smoothstep(fanW, fanW * 0.25, qq) * smoothstep(-0.004, 0.006, s) * smoothstep(L * 1.16, L * 0.96, s);
      float arcs = 0.42 * gs(s - 0.30 * L, 0.0072) + 0.62 * gs(s - 0.64 * L, 0.0064) + 0.95 * gs(s - 1.00 * L, 0.0056);
      arcs *= 0.72 + 0.45 * vn(vec2(s * 26.0, 4.0 + float(k)));
      A += fanM * arcs;
    }

    // B — the second pool, upper right: it re-dissolved part of A's rings and laid its own
    vec2 dB = w - vec2(0.365, -0.435);
    float rb = length(dB);
    float thb = atan(dB.y, dB.x);
    float RB = 0.365 * (1.0 + 0.030 * sin(3.0 * thb + 1.0) + 0.018 * sin(5.0 * thb - 0.4));
    float modB = clamp(0.68 + 0.34 * sin(2.0 * thb + 0.2) + 0.20 * sin(6.0 * thb + 1.5), 0.2, 1.3);
    A *= 1.0 - 0.82 * smoothstep(RB * 1.045, RB * 0.955, rb);
    float B = 0.0;
    B += 0.96 * modB * (0.75 + 0.45 * smoothstep(0.3, 0.8, vn(vec2(thb * 5.0, 7.0)))) * ringAt(rb, RB, 1.000, 0.0040, 0.020);
    B += 0.36 * modB * ringAt(rb, RB, 0.952, 0.0040, 0.016);
    B += 0.50 * modB * ringAt(rb, RB, 0.790, 0.0046, 0.016);
    B += 0.34 * modB * ringAt(rb, RB, 0.560, 0.0048, 0.014);
    B += 0.50 * smoothstep(0.070, 0.050, rb);
    B += 0.040 * smoothstep(RB * 0.98, RB * 0.86, rb) * vn(w * 40.0 + 3.0);

    // C — a fallen drop of brine, upper left of the plate
    vec2 dC = w - vec2(-0.212, 0.321);
    float rc = length(dC);
    float thc = atan(dC.y, dC.x);
    float RC = 0.125 * (1.0 + 0.05 * sin(3.0 * thc + 0.6));
    A *= 1.0 - 0.86 * smoothstep(RC * 1.06, RC * 0.94, rc);
    float C = 0.0;
    C += 0.82 * ringAt(rc, RC, 1.000, 0.0034, 0.0110);
    C += 0.42 * ringAt(rc, RC, 0.680, 0.0036, 0.0085);
    C += 0.30 * ringAt(rc, RC, 0.380, 0.0036, 0.0065);
    C += 0.46 * gs(rc, 0.014);

    // D — a smaller drop, lower left of the plate
    vec2 dD = w - vec2(-0.50, -0.30);
    float rdd = length(dD);
    float thd = atan(dD.y, dD.x);
    float RD = 0.088 * (1.0 + 0.05 * sin(3.0 * thd + 2.0));
    A *= 1.0 - 0.80 * smoothstep(RD * 1.06, RD * 0.94, rdd);
    float D = 0.0;
    D += 0.74 * ringAt(rdd, RD, 1.000, 0.0030, 0.0085);
    D += 0.36 * ringAt(rdd, RD, 0.550, 0.0030, 0.0065);
    D += 0.36 * gs(rdd, 0.010);

    float F = max(A, 0.0) + B + C + D;

    // ---------------------------------------------- the crystals themselves: cubic hopper crystals with stepped terraces
    vec2 cg = w * 46.0; vec2 ci = floor(cg); vec2 lc = fract(cg) - 0.5;
    float cr = h21(ci + 2.7);
    float nSt = 3.0 + floor(cr * 3.0);                    // 3 to 5 steps
    float tt = max(abs(lc.x), abs(lc.y)) * 2.0;           // Chebyshev distance, 0 at the centre of the cube
    float x1 = tt * nSt;
    float stp = (floor(x1) + 0.74 * fract(x1)) / nSt;      // the saw-tooth stair: highest at the outer rim
    float sideLit = dot(normalize(lc + vec2(1e-4)), vec2(-0.70, 0.70));   // window at upper left
    float facet = (0.46 + 0.86 * stp) * (0.84 + 0.26 * sideLit);
    float lean = 0.78 + 0.46 * h21(ci + 11.3);              // each crystal leans a little its own way
    float grain2 = 0.88 + 0.26 * h21(ci + 5.9);
    // fine cubes of 2–6 px sit in the ground between the hoppers
    vec2 mg2 = w * 105.0; vec2 mi2 = floor(mg2); float mr2 = h21(mi2 + 4.1);
    float fine = (0.45 + 0.55 * mr2) * smoothstep(0.30, 0.10, max(abs(fract(mg2.x) - 0.5), abs(fract(mg2.y) - 0.5)));
    float S = F * facet * lean * grain2;
    // the micro-crystal crust where the deposit is thin
    float crust = smoothstep(0.008, 0.060, F) * (0.40 + 0.75 * vn(w * 62.0)) * fine;
    float body = clamp(S * 1.42, 0.0, 1.45);
    vec3 saltShadow = vec3(0.105, 0.122, 0.160);
    vec3 saltBody = vec3(0.86, 0.852, 0.815);
    vec3 saltHi = vec3(1.00, 0.985, 0.950);
    vec3 sc = mix(saltShadow, saltBody, clamp(body * 1.25, 0.0, 1.0));
    sc = mix(sc, saltHi, clamp((body - 0.80) * 2.4, 0.0, 1.0) * 0.85);
    float cov = clamp(smoothstep(0.045, 0.30, F) * (0.72 + 0.36 * cr) + crust * 0.60, 0.0, 1.0);
    // tiny shadow thrown to the lower right by each crystal
    vec2 sg = (w - vec2(-0.007, -0.008)) * 46.0; float nbr = h21(floor(sg) + 2.7);
    float selfShadow = smoothstep(0.20, 0.55, F * 0.6) * (1.0 - cov) * step(0.35, nbr);
    vec3 saltOut = mix(sc, saltShadow * 0.55, selfShadow * 0.75);
    // scattered sparkle where a facet meets the window
    float spark = step(0.985, h21(ci + 23.0)) * smoothstep(0.35, 0.9, cov) * smoothstep(0.1, 0.5, sideLit);
    saltOut += vec3(0.55, 0.54, 0.50) * (0.75 * spark);
    glaze = mix(glaze, saltOut, cov);
    // a faint white bloom around the salt
    glaze += vec3(0.80, 0.80, 0.78) * (0.040 * clamp(F, 0.0, 1.0));
    col = mix(col, glaze, wellM);
  }

  // the plate shadow on the millstone / table, laid as a soft dark ring just outside the lip
  col *= 1.0 - 0.30 * smoothstep(Rp + 0.14, Rp - 0.01, length(q - vec2(0.085, -0.10))) * smoothstep(Rp - 0.03, Rp + 0.01, r);

  // ================================================================ finish
  col *= 0.86 + 0.22 * smoothstep(0.0, 0.55, min(min(vUv.x, 1.0 - vUv.x) * 1.7, min(vUv.y, 1.0 - vUv.y) * 1.7));
  col += (h21(floor(gl_FragCoord.xy * vec2(0.7, 0.7))) - 0.5) * 0.010;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
      `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 61 wall painting */
// The side walls of room LXVII are painted in the shader itself: a dark cast-iron window sill seen from above after
// rain, laid out in five bands — wet glass with beads of rain, the cast-iron frame rail with two copper rivets, the
// sill plate with a shallow groove cut lengthwise, the rolled front lip and face, and two courses of stone wall. Four
// pools of dark rain water still stand in the groove; where the water drew back, dissolved iron settled as yellow-
// ochre goethite on the thin rim, red hematite in the thicker body and a dark bluish magnetite core in the deepest
// centres — ring after ring. Twenty-seven thin rust-water trickles ran from the seam down to the groove, three
// copper screws wear halos of blue-green verdigris, four old pool scars and dried raindrop rims mark the open iron,
// and seventeen streaks of rust water ran down the stone wall below.

function rustSillWallMaterial() {
  // room 61 — rust along the rain-touched sill: cast-iron sill, shallow groove, three-oxide rings, verdigris, run-off.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
precision highp float;
uniform float uW; uniform float uH; varying vec2 vUv;

float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return s; }
float gs(float t, float s){ t = t / s; return exp(-t * t); }
float ss(float a, float b, float x){ return smoothstep(a, b, x); }

// the bands of the sill, in wall units (y up, x right; wall 12.2 x 5.4)
const float Y_RAIL_T = 2.36;   // top of the frame rail / bottom of the wet glass
const float Y_RAIL_B = 1.98;   // bottom of the frame rail / seam above the sill plate
const float Y_LIP_T = -0.97;   // top of the rolled front lip
const float Y_WALL = -1.35;    // bottom of the lip face / top of the stone wall
const float GHW = 0.40;        // groove half-width

float grooveC(float x){ return 0.04 + 0.060 * sin(0.50 * x + 0.5) + 0.030 * sin(1.27 * x + 2.0); }

// a coffee ring: sharp exponential cut outside the contact line, Gaussian tail inside
float ringP(float rn, float k, float wOut, float wIn){
  float d = rn - k;
  return d > 0.0 ? exp(-d / wOut) : exp(-(d / wIn) * (d / wIn));
}

// one thin rust-water trickle running down the sill from the seam to the groove
float strand(float x, float y, float x0, float w, float ytop, float yend, float seed){
  float t = (ytop - y) / (ytop - yend);
  if (t < -0.04 || t > 1.04) return 0.0;
  float tt = clamp(t, 0.0, 1.0);
  float cx = x0 + 0.048 * sin(tt * 5.5 + seed * 7.0) + 0.020 * sin(tt * 13.0 + seed * 3.0);
  float ww = w * (0.78 + 0.60 * tt);
  float d = abs(x - cx);
  float core = exp(-(d / ww) * (d / ww));
  float rim = exp(-pow((d - ww * 1.02) / (ww * 0.42), 2.0));
  float along = 0.86 + 0.20 * sin(tt * 19.0 + seed * 5.0) + 0.26 * (vn(vec2(seed * 5.0, tt * 8.0)) - 0.5);
  float grain = 0.70 + 0.62 * vn(vec2(x * 24.0, y * 5.0 + seed * 2.0));
  float body = (core * 0.80 + rim * 0.38) * along * grain;
  float fade = ss(ytop + 0.02, ytop - 0.05, y) * ss(yend - 0.06, yend + 0.10, y);
  float cxe = x0 + 0.048 * sin(5.5 + seed * 7.0) + 0.020 * sin(13.0 + seed * 3.0);
  float drop = gs(x - cxe, w * 1.5) * gs(y - (yend - 0.035), w * 1.15);
  return body * fade * 0.86 + drop * 0.90;
}

// one copper screw with its halo of blue-green verdigris; returns rgb and coverage
vec4 screwCoat(vec2 p, vec2 c, float R, float rot, float seed){
  vec2 d = p - c;
  float rr = length(d) / R;
  if (rr > 3.0) return vec4(0.0);
  float a = atan(d.y, d.x);
  // the verdigris crust spreads in uneven lobes to about twice the head radius
  float lobe = 1.0 + 0.13 * sin(3.0 * a + 0.6 + seed) + 0.085 * sin(5.0 * a - 0.4 + seed * 2.0) + 0.05 * sin(8.0 * a + 1.7);
  float e = (rr + 0.12 * (vn(p * 34.0 + seed * 3.1) - 0.5)) / (2.05 * lobe);
  float crn = vn(p * vec2(70.0, 110.0) + seed);
  float crn2 = vn(p * vec2(26.0, 40.0) + seed * 1.7);
  float crust = ss(1.02, 0.80, e) * (0.66 + 0.34 * exp(-e * 1.5));
  // crystal shell texture
  crust *= 0.62 + 0.52 * crn * (0.6 + 0.7 * crn2);
  // green run below the screw
  float runM = gs(d.x / (0.64 * R), 1.0) * ss(-0.80 * R, -1.30 * R, d.y) * ss(-5.2 * R, -3.2 * R, d.y);
  runM *= 0.45 + 0.55 * vn(vec2(d.x * 40.0 / R, d.y * 9.0 / R + seed));
  float cov = clamp(crust + runM * 0.60, 0.0, 1.0);
  vec3 deep = vec3(0.075, 0.270, 0.230);
  vec3 brt = vec3(0.190, 0.520, 0.430);
  vec3 dust = vec3(0.460, 0.720, 0.620);
  vec3 vc = mix(deep, brt, clamp(0.15 + 0.95 * crn * crn2, 0.0, 1.0));
  // the window catches the upper-left of the crust
  float hl = clamp(0.5 + 0.5 * dot(normalize(d + vec2(1e-4)), vec2(-0.70, 0.70)), 0.0, 1.0);
  vc = mix(vc, dust, clamp((crn - 0.52) * 1.8, 0.0, 1.0) * (0.35 + 0.65 * hl) * 0.80);
  vc *= 0.50 + 0.66 * hl;
  if (rr < 1.62) {
    // the dome head: half sphere with a single slot
    float cs = cos(rot), sn = sin(rot);
    vec2 h = vec2(d.x * cs + d.y * sn, -d.x * sn + d.y * cs) / R;
    float rh = length(h);
    if (rh < 1.0) {
      float nz = sqrt(max(1.0 - rh * rh, 0.0));
      vec3 n = vec3(h.x, h.y, nz);
      vec3 L = normalize(vec3(-0.50, 0.60, 0.62));
      float dif = max(dot(n, L), 0.0);
      vec3 cop = vec3(0.530, 0.250, 0.112) * (0.30 + 0.95 * dif);
      cop = mix(cop, vec3(0.180, 0.075, 0.042), 0.30 * vn(h * 5.0 + seed));
      // the slot: a bar across the head
      float slot = ss(0.150, 0.085, abs(h.y)) * ss(0.50, 0.42, abs(h.x));
      cop = mix(cop, vec3(0.035, 0.028, 0.024), slot * 0.92);
      // green settles in the slot and round the lower rim
      cop = mix(cop, vec3(0.10, 0.25, 0.20), slot * 0.35 * (0.4 + 0.6 * vn(h * 20.0)));
      cop = mix(cop, vec3(0.10, 0.27, 0.22), ss(0.72, 0.98, rh) * ss(0.2, -0.6, h.y) * 0.65);
      // window specular on the left shoulder
      float spec = pow(max(dot(n, normalize(vec3(-0.42, 0.52, 0.74))), 0.0), 26.0);
      cop += vec3(1.0, 0.80, 0.62) * (0.85 * spec);
      float aa = ss(1.02, 0.94, rh);
      vc = mix(vc, cop, aa);
      cov = max(cov, aa);
    }
  }
  return vec4(vc, cov);
}

// distance (in pool-normalized units) outside the nearest standing pool
float wetHalo(vec2 p){
  float h = 10.0;
  { vec2 q = vec2((p.x + 3.22) / 2.10, (p.y - 0.03) / 0.350); h = min(h, length(q) - 0.80); }
  { vec2 q = vec2((p.x - 3.06) / 1.90, (p.y - 0.03) / 0.350); h = min(h, length(q) - 0.79); }
  { vec2 q = vec2((p.x + 0.28) / 0.70, (p.y - 0.04) / 0.300); h = min(h, length(q) - 0.66); }
  { vec2 q = vec2((p.x - 5.46) / 0.42, (p.y - 0.03) / 0.200); h = min(h, length(q) - 0.68); }
  return h;
}

void main(){
  vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
  float x = p.x, y = p.y;
  float yc = grooveC(x);
  float dv = (y - yc) / GHW;                       // 0 at groove centre, |dv| = 1 at the rims
  float inG = ss(1.005, 0.985, abs(dv));

  float nFine = vn(p * 120.0);
  float nMed = vn(vec2(x * 12.0, y * 19.0));

  // ====================================================================== cast-iron sill (base)
  vec3 iron = vec3(0.112, 0.122, 0.150);
  iron *= 0.70 + 0.62 * fbm(vec2(x * 0.8 + 3.0, y * 1.5 + 1.0));
  iron *= 0.82 + 0.36 * nMed;
  iron *= 0.84 + 0.32 * nFine;
  // small casting pits
  vec2 pg = p * 42.0; vec2 pi_ = floor(pg); vec2 pl = fract(pg) - 0.5;
  float pr = h21(pi_ + 9.0);
  iron *= 1.0 - 0.42 * step(0.93, pr) * ss(0.38, 0.10, abs(pl.x) + abs(pl.y) * 0.6);
  // the window stands above at the upper left: the plate falls off to the lower right
  float litS = clamp(0.62 - x * 0.030 + y * 0.060, 0.28, 1.0);
  iron *= 0.52 + 0.78 * litS;
  // the groove: its floor darkens, its upper wall falls into shade
  float gDepth = pow(max(1.0 - dv * dv, 0.0), 1.35);
  iron *= 1.0 - inG * (0.16 + 0.24 * gDepth * smoothstep(-0.55, 0.75, dv));
  // the lower inner wall catches a little window light
  iron += vec3(0.045, 0.050, 0.060) * (inG * ss(-0.72, -0.98, dv));
  // a thin shadow just outside the top rim
  iron *= 1.0 - 0.22 * (ss(1.10, 1.0, dv) * ss(0.99, 1.0, dv));

  // ====================================================================== rust: a potential of overlapping events
  float P = 0.0;

  // a) the two rims of the groove (outside strong, inside a little weaker), broken by noise and a slow gate
  float dvn = dv + 0.030 * (vn(vec2(x * 7.0, y * 11.0)) - 0.5);
  float nRim = 0.58 + 0.70 * fbm(vec2(x * 2.4, (dv > 0.0 ? 0.0 : 5.0) + 2.0));
  float rOut = ss(1.0, 1.004, abs(dvn)) * exp(-(abs(dvn) - 1.0) / 0.050);
  float rIn  = ss(1.0, 0.996, abs(dvn)) * exp(-(1.0 - abs(dvn)) / 0.042);
  P += (rOut * 1.00 + rIn * 0.80) * nRim;
  // the outer shoulder of each rim swells in clotted plaques
  P += 0.30 * ss(1.05, 1.02, abs(dvn)) * ss(0.95, 1.01, abs(dvn)) * (0.4 + 0.9 * vn(vec2(x * 9.0, dv > 0.0 ? 1.0 : 3.0)));

  // b) thin ferric film on the groove floor
  P += 0.14 * inG * (0.50 + 0.75 * vn(vec2(x * 5.0, y * 9.0))) * (0.35 + 0.65 * gDepth);

  // c) the seam band along the foot of the frame rail
  float seamY = 1.955 + 0.025 * (vn(vec2(x * 4.0, 1.0)) - 0.5);
  P += 0.62 * gs(y - seamY, 0.050) * (0.62 + 0.58 * vn(vec2(x * 5.5, 3.0)));

  // d) soft washes behind the three main leaks
  P += 0.26 * gs(x + 2.55, 0.50) * gs(y - 1.15, 0.80);
  P += 0.26 * gs(x - 0.74, 0.46) * gs(y - 1.20, 0.78);
  P += 0.26 * gs(x - 3.68, 0.46) * gs(y - 1.15, 0.80);

  P += 0.10 * vn(vec2(x * 2.1 + 3.0, y * 3.3 + 1.0));     // faint ferric bloom over the whole plate

  // e) the trickles from the seam down to the groove (three main leaks and the smaller runs)
  P += 0.92 * strand(x, y, -2.62, 0.068, 1.95, 0.47, 1.3);
  P += 0.78 * strand(x, y, -2.42, 0.048, 1.95, 0.32, 2.7);
  P += 0.70 * strand(x, y, -2.84, 0.040, 1.95, 0.56, 4.1);
  P += 0.60 * strand(x, y, -2.30, 0.030, 1.95, 0.66, 5.6);
  P += 0.88 * strand(x, y, 0.72, 0.060, 1.95, 0.52, 6.2);
  P += 0.72 * strand(x, y, 0.90, 0.042, 1.95, 0.40, 7.9);
  P += 0.66 * strand(x, y, 0.54, 0.036, 1.95, 0.70, 9.4);
  P += 0.90 * strand(x, y, 3.62, 0.066, 1.95, 0.48, 3.5);
  P += 0.76 * strand(x, y, 3.86, 0.048, 1.95, 0.36, 8.3);
  P += 0.70 * strand(x, y, 3.42, 0.036, 1.95, 0.58, 2.1);
  P += 0.58 * strand(x, y, 4.04, 0.028, 1.95, 0.72, 4.8);
  P += 0.56 * strand(x, y, -5.02, 0.030, 1.95, 0.90, 5.1);
  P += 0.52 * strand(x, y, -4.16, 0.028, 1.95, 1.00, 6.7);
  P += 0.58 * strand(x, y, -1.50, 0.030, 1.95, 0.78, 7.2);
  P += 0.60 * strand(x, y, -0.58, 0.032, 1.95, 0.86, 8.6);
  P += 0.56 * strand(x, y, 1.72, 0.030, 1.95, 0.92, 9.8);
  P += 0.54 * strand(x, y, 2.34, 0.028, 1.95, 0.88, 1.9);
  P += 0.52 * strand(x, y, 4.92, 0.030, 1.95, 0.94, 3.1);
  P += 0.50 * strand(x, y, 5.42, 0.026, 1.95, 1.02, 4.4);
  P += 0.48 * strand(x, y, -0.05, 0.024, 1.95, 1.10, 5.9);
  P += 0.46 * strand(x, y, 1.15, 0.022, 1.95, 1.16, 7.4);
  P += 0.46 * strand(x, y, -3.55, 0.024, 1.95, 1.08, 8.1);

  // f) the pools in the groove — rings where the water drew back, and the dark water that still stands
  vec3 wcol = vec3(0.0); float wmask = 0.0;

  // left big pool — rings 1.000 · 0.958 · 0.930 · 0.888 · 0.856 · 0.828, water at 0.800
  {
    vec2 q = vec2((x + 3.22) / 2.10, (y - 0.03) / 0.350);
    float rn = length(q); float a = atan(q.y, q.x);
    float rw = rn * (1.0 + 0.022 * sin(3.0 * a + 1.0) + 0.014 * sin(5.0 * a + 2.2));
    float am = clamp(0.62 + 0.34 * sin(2.0 * a + 0.6) + 0.22 * sin(4.0 * a + 1.7), 0.12, 1.35);
    float isl = 0.55 + 0.70 * ss(0.25, 0.75, vn(vec2(a * 1.6 + 1.0, 2.0)));
    P += 1.00 * am * isl * ringP(rw, 1.000, 0.012, 0.060);
    P += 0.42 * am * ringP(rw, 0.958, 0.012, 0.042);
    P += 0.52 * am * ringP(rw, 0.930, 0.012, 0.038);
    P += 0.46 * am * ringP(rw, 0.888, 0.012, 0.034);
    P += 0.40 * am * ringP(rw, 0.856, 0.012, 0.030);
    P += 0.50 * am * ringP(rw, 0.828, 0.012, 0.028);
    P += 0.30 * ss(0.90, 0.99, rw) * ss(1.0, 0.985, rw) * (0.3 + 0.9 * vn(q * 30.0));
    float wt = ss(0.803, 0.793, rw);
    if (wt > 0.001) {
      vec3 wc = vec3(0.046, 0.055, 0.068);
      float refl = gs(q.y - 0.50, 0.17) * ss(0.86, 0.30, abs(q.x));
      wc += vec3(0.22, 0.25, 0.30) * (0.70 * refl);
      wc += vec3(0.34, 0.37, 0.42) * (0.34 * exp(-pow((rw - 0.800) / 0.010, 2.0)));
      wc *= 0.80 + 0.34 * gs(q.x, 1.0);
      wcol = mix(wcol, wc, wt); wmask = max(wmask, wt);
    }
  }
  // right big pool — rings 1.000 · 0.950 · 0.912 · 0.870, water at 0.790
  {
    vec2 q = vec2((x - 3.06) / 1.90, (y - 0.03) / 0.350);
    float rn = length(q); float a = atan(q.y, q.x);
    float rw = rn * (1.0 - 0.020 * sin(3.0 * a + 0.4) + 0.013 * sin(5.0 * a + 1.0));
    float am = clamp(0.62 + 0.32 * sin(2.0 * a + 2.0) + 0.20 * sin(4.0 * a + 0.3), 0.12, 1.35);
    float isl = 0.55 + 0.70 * ss(0.25, 0.75, vn(vec2(a * 1.6 + 6.0, 4.0)));
    P += 1.00 * am * isl * ringP(rw, 1.000, 0.012, 0.055);
    P += 0.42 * am * ringP(rw, 0.950, 0.012, 0.040);
    P += 0.52 * am * ringP(rw, 0.912, 0.012, 0.036);
    P += 0.46 * am * ringP(rw, 0.870, 0.012, 0.030);
    P += 0.30 * ss(0.88, 0.98, rw) * ss(1.0, 0.985, rw) * (0.3 + 0.9 * vn(q * 30.0));
    float wt = ss(0.793, 0.783, rw);
    if (wt > 0.001) {
      vec3 wc = vec3(0.046, 0.055, 0.068);
      float refl = gs(q.y - 0.50, 0.17) * ss(0.86, 0.30, abs(q.x));
      wc += vec3(0.22, 0.25, 0.30) * (0.70 * refl);
      wc += vec3(0.34, 0.37, 0.42) * (0.34 * exp(-pow((rw - 0.790) / 0.010, 2.0)));
      wc *= 0.80 + 0.34 * gs(q.x, 1.0);
      wcol = mix(wcol, wc, wt); wmask = max(wmask, wt);
    }
  }
  // small middle pool — rings 1.000 · 0.820, water at 0.660
  {
    vec2 q = vec2((x + 0.28) / 0.70, (y - 0.04) / 0.300);
    float rn = length(q); float a = atan(q.y, q.x);
    float rw = rn * (1.0 + 0.030 * sin(3.0 * a + 2.0));
    float am = clamp(0.80 + 0.25 * sin(2.0 * a + 1.0), 0.3, 1.2);
    P += 0.86 * am * ringP(rw, 1.000, 0.014, 0.050);
    P += 0.46 * am * ringP(rw, 0.820, 0.014, 0.030);
    float wt = ss(0.664, 0.654, rw);
    if (wt > 0.001) {
      vec3 wc = vec3(0.046, 0.055, 0.068);
      wc += vec3(0.21, 0.24, 0.29) * (0.62 * gs(q.y - 0.42, 0.24) * ss(0.85, 0.3, abs(q.x)));
      wc += vec3(0.32, 0.35, 0.40) * (0.30 * exp(-pow((rw - 0.660) / 0.014, 2.0)));
      wcol = mix(wcol, wc, wt); wmask = max(wmask, wt);
    }
  }
  // small right pool — rings 1.000 · 0.860, water at 0.680
  {
    vec2 q = vec2((x - 5.46) / 0.42, (y - 0.03) / 0.200);
    float rn = length(q); float a = atan(q.y, q.x);
    float rw = rn * (1.0 + 0.030 * sin(3.0 * a + 0.3));
    P += 0.80 * ringP(rw, 1.000, 0.014, 0.050);
    P += 0.42 * ringP(rw, 0.860, 0.014, 0.030);
    float wt = ss(0.684, 0.674, rw);
    if (wt > 0.001) {
      vec3 wc = vec3(0.046, 0.055, 0.068);
      wc += vec3(0.20, 0.23, 0.28) * (0.58 * gs(q.y - 0.42, 0.25) * ss(0.85, 0.3, abs(q.x)));
      wc += vec3(0.30, 0.33, 0.38) * (0.28 * exp(-pow((rw - 0.680) / 0.016, 2.0)));
      wcol = mix(wcol, wc, wt); wmask = max(wmask, wt);
    }
  }
  // two dried places in the groove: a small spot right of centre, a large one at the left edge
  {
    vec2 q = vec2((x - 0.70) / 0.34, (y - 0.03) / 0.210);
    float rn = length(q); float a = atan(q.y, q.x);
    float rw = rn * (1.0 + 0.05 * sin(3.0 * a + 1.0));
    P += 0.64 * ringP(rw, 1.000, 0.030, 0.070);
    P += 0.46 * ringP(rw, 0.760, 0.030, 0.060);
    P += 0.42 * ringP(rw, 0.520, 0.030, 0.060);
    P += 0.38 * ringP(rw, 0.280, 0.030, 0.060);
    P += 0.22 * ss(0.98, 0.20, rw) * (0.5 + 0.8 * vn(q * 14.0));
  }
  {
    vec2 q = vec2((x + 5.45) / 0.78, (y - 0.03) / 0.310);
    float rn = length(q); float a = atan(q.y, q.x);
    float rw = rn * (1.0 + 0.05 * sin(3.0 * a + 2.5));
    P += 0.62 * ringP(rw, 1.000, 0.030, 0.070);
    P += 0.44 * ringP(rw, 0.900, 0.030, 0.060);
    P += 0.40 * ringP(rw, 0.700, 0.030, 0.060);
    P += 0.36 * ringP(rw, 0.480, 0.030, 0.060);
    P += 0.22 * ss(0.98, 0.15, rw) * (0.5 + 0.8 * vn(q * 14.0));
  }

  // g) four old pool scars on the open sill — five rings, a mottled interior and a pale wash
  {
    vec2 q = vec2((x + 4.07) / 0.62, (y - 1.26) / 0.230);
    float rn = length(q); float a = atan(q.y, q.x);
    float rw = rn * (1.0 + 0.13 * sin(2.0 * a + 0.7) + 0.09 * sin(3.0 * a + 2.1) + 0.06 * sin(5.0 * a + 0.3));
    float am = clamp(0.70 + 0.32 * sin(2.0 * a + 1.1) + 0.20 * sin(4.0 * a + 0.4), 0.2, 1.3);
    if (rw < 1.45) {
      float sc = 0.56 * am * ringP(rw, 1.000, 0.05, 0.10) + 0.26 * am * ringP(rw, 0.860, 0.05, 0.07)
               + 0.26 * am * ringP(rw, 0.720, 0.05, 0.07) + 0.24 * am * ringP(rw, 0.580, 0.05, 0.07)
               + 0.22 * am * ringP(rw, 0.440, 0.05, 0.07);
      float inside = ss(1.02, 0.90, rw) * (0.92 + 0.24 * vn(vec2(x * 8.0, y * 8.0)));
      P += sc * 0.85 + 0.42 * inside * (0.50 + 0.85 * fbm(vec2(x * 3.5 + 1.0, y * 7.0 + 2.0)));
      P += 0.18 * ss(1.22, 1.00, rw) * ss(0.98, 1.04, rw);
    }
  }
  {
    vec2 q = vec2((x - 0.35) / 0.50, (y - 1.50) / 0.215);
    float rn = length(q); float a = atan(q.y, q.x);
    float rw = rn * (1.0 + 0.12 * sin(2.0 * a + 2.2) + 0.08 * sin(3.0 * a + 0.4) + 0.05 * sin(5.0 * a + 1.2));
    float am = clamp(0.70 + 0.30 * sin(2.0 * a + 0.2) + 0.20 * sin(4.0 * a + 2.0), 0.2, 1.3);
    if (rw < 1.45) {
      float sc = 0.52 * am * ringP(rw, 1.000, 0.05, 0.10) + 0.24 * am * ringP(rw, 0.850, 0.05, 0.07)
               + 0.24 * am * ringP(rw, 0.700, 0.05, 0.07) + 0.22 * am * ringP(rw, 0.550, 0.05, 0.07)
               + 0.20 * am * ringP(rw, 0.400, 0.05, 0.07);
      float inside = ss(1.02, 0.90, rw) * (0.92 + 0.24 * vn(vec2(x * 8.0 + 5.0, y * 8.0)));
      P += sc * 0.85 + 0.40 * inside * (0.50 + 0.85 * fbm(vec2(x * 3.5 + 8.0, y * 7.0 + 4.0)));
      P += 0.18 * ss(1.22, 1.00, rw) * ss(0.98, 1.04, rw);
    }
  }
  {
    vec2 q = vec2((x + 3.86) / 0.56, (y + 0.66) / 0.225);
    float rn = length(q); float a = atan(q.y, q.x);
    float rw = rn * (1.0 + 0.13 * sin(2.0 * a + 1.5) + 0.08 * sin(3.0 * a + 2.8) + 0.05 * sin(5.0 * a + 0.1));
    float am = clamp(0.70 + 0.32 * sin(2.0 * a + 2.6) + 0.20 * sin(4.0 * a + 1.1), 0.2, 1.3);
    if (rw < 1.45) {
      float sc = 0.54 * am * ringP(rw, 1.000, 0.05, 0.10) + 0.25 * am * ringP(rw, 0.860, 0.05, 0.07)
               + 0.25 * am * ringP(rw, 0.720, 0.05, 0.07) + 0.22 * am * ringP(rw, 0.580, 0.05, 0.07)
               + 0.20 * am * ringP(rw, 0.440, 0.05, 0.07);
      float inside = ss(1.02, 0.90, rw) * (0.92 + 0.24 * vn(vec2(x * 8.0 + 9.0, y * 8.0 + 3.0)));
      P += sc * 0.85 + 0.42 * inside * (0.50 + 0.85 * fbm(vec2(x * 3.5 + 3.0, y * 7.0 + 9.0)));
      P += 0.18 * ss(1.22, 1.00, rw) * ss(0.98, 1.04, rw);
    }
  }
  {
    vec2 q = vec2((x - 1.55) / 0.42, (y + 0.70) / 0.190);
    float rn = length(q); float a = atan(q.y, q.x);
    float rw = rn * (1.0 + 0.13 * sin(2.0 * a + 0.3) + 0.08 * sin(3.0 * a + 1.6) + 0.05 * sin(5.0 * a + 2.4));
    float am = clamp(0.70 + 0.30 * sin(2.0 * a + 0.9) + 0.20 * sin(4.0 * a + 2.7), 0.2, 1.3);
    if (rw < 1.45) {
      float sc = 0.50 * am * ringP(rw, 1.000, 0.05, 0.10) + 0.24 * am * ringP(rw, 0.850, 0.05, 0.07)
               + 0.24 * am * ringP(rw, 0.700, 0.05, 0.07) + 0.22 * am * ringP(rw, 0.550, 0.05, 0.07)
               + 0.20 * am * ringP(rw, 0.400, 0.05, 0.07);
      float inside = ss(1.02, 0.90, rw) * (0.92 + 0.24 * vn(vec2(x * 8.0 + 2.0, y * 8.0 + 7.0)));
      P += sc * 0.85 + 0.38 * inside * (0.50 + 0.85 * fbm(vec2(x * 3.5 + 6.0, y * 7.0 + 1.0)));
      P += 0.18 * ss(1.22, 1.00, rw) * ss(0.98, 1.04, rw);
    }
  }

  // h) thirty-five dried raindrop rims scattered over the open iron
  for (int i = 0; i < 28; i++) {
    float fi = float(i);
    vec2 c = vec2(mix(-5.9, 5.9, h21(vec2(fi, 3.1))), mix(-0.84, 1.84, h21(vec2(fi, 9.7))));
    float rad = mix(0.045, 0.170, h21(vec2(fi, 5.3)));
    vec2 d = vec2((x - c.x) / rad, (y - c.y) / (rad * 0.72));
    float rr = length(d);
    if (rr < 1.65) {
      float k1 = h21(vec2(fi, 7.7));
      float s = 0.62 + 0.42 * k1;
      float m = ringP(rr, 1.0, 0.10, 0.32);
      if (k1 > 0.50) m += 0.58 * ringP(rr, 0.60, 0.10, 0.30);
      if (k1 > 0.80) m += 0.38 * ringP(rr, 0.32, 0.12, 0.30);
      P += m * s * 0.85;
    }
  }

  // i) the rust ring round each copper screw
  P += 0.55 * exp(-pow((length(p - vec2(-3.29, 0.90)) - 0.40) / 0.075, 2.0));
  P += 0.55 * exp(-pow((length(p - vec2(2.30, 0.71)) - 0.37) / 0.075, 2.0));
  P += 0.50 * exp(-pow((length(p - vec2(3.81, -0.60)) - 0.34) / 0.070, 2.0));

  // ====================================================================== oxides: goethite · hematite · magnetite
  float Pn = P * (0.84 + 0.32 * vn(vec2(x * 2.3 + 1.0, y * 6.5 + 2.0)));
  float goe = ss(0.21, 0.33, Pn) * (1.0 - 0.90 * ss(0.35, 0.52, Pn));
  float hem = ss(0.31, 0.52, Pn) * (1.0 - 0.82 * ss(0.72, 0.92, Pn));
  float mag = ss(0.78, 1.04, Pn);
  float h1 = vn(vec2(x * 1.5 + 4.0, y * 3.1 + 1.0));
  float h2 = vn(vec2(x * 2.6 + 9.0, y * 4.4 + 6.0));
  float mott = 0.55 + 0.78 * fbm(vec2(x * 0.9 + 2.0, y * 4.7 + 3.0));
  float grain = 0.72 + 0.56 * nFine;
  vec3 goeC = mix(vec3(0.325, 0.140, 0.028), vec3(0.52, 0.27, 0.06), h1);
  vec3 hemC = mix(vec3(0.165, 0.040, 0.017), vec3(0.46, 0.120, 0.030), h2);
  vec3 magC = mix(vec3(0.024, 0.025, 0.032), vec3(0.070, 0.070, 0.082), h1);
  float covS = goe + hem + mag;
  vec3 rustC = (goeC * goe + hemC * hem + magC * mag) / max(covS, 1e-3);
  rustC *= mott * grain;
  float rustA = clamp(covS * 1.22, 0.0, 1.0);

  vec3 col = iron;
  // a dark brown ferric stain bleeds into the iron wherever the potential is small
  col = mix(col, vec3(0.120, 0.060, 0.032) * (0.80 + 0.45 * grain), clamp(Pn * 0.45, 0.0, 0.62));
  col = mix(col, rustC, rustA);
  // wet-iron dark halo around the standing water
  float wh = wetHalo(p);
  col *= 1.0 - 0.24 * (ss(0.20, 0.0, wh) * ss(-0.03, 0.02, wh));

  // water over the rust
  col = mix(col, wcol, wmask);

  // beads of rain not yet dry on the open sill — twelve small domes holding a point of window light
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    vec2 c = vec2(mix(-5.7, 5.7, h21(vec2(fi, 13.1))), mix(-0.80, 1.80, h21(vec2(fi, 19.7))));
    float rad = mix(0.018, 0.044, h21(vec2(fi, 15.3)));
    vec2 d = (p - c) / rad;
    float rr = length(d);
    if (rr < 1.25) {
      float shadow = ss(1.35, 0.85, length(vec2(d.x - 0.35, d.y + 0.45)));
      col *= 1.0 - 0.45 * shadow;
      float aa = ss(1.0, 0.82, rr);
      vec3 bc = vec3(0.090, 0.100, 0.120) + vec3(0.30, 0.33, 0.38) * (0.9 * gs(length(d - vec2(-0.30, 0.30)), 0.35));
      col = mix(col, bc, aa * 0.92);
    }
  }

  // copper screws and their verdigris
  vec4 s1 = screwCoat(p, vec2(-3.29, 0.90), 0.200, 0.55, 1.7);
  col = mix(col, s1.rgb, s1.a);
  vec4 s2 = screwCoat(p, vec2(2.30, 0.71), 0.185, -0.40, 4.2);
  col = mix(col, s2.rgb, s2.a);
  vec4 s3 = screwCoat(p, vec2(3.81, -0.60), 0.170, 0.25, 7.9);
  col = mix(col, s3.rgb, s3.a);

  // ====================================================================== front lip and face
  {
    vec3 lip = vec3(0.095, 0.102, 0.124);
    lip *= 0.78 + 0.44 * fbm(vec2(x * 0.9 + 7.0, y * 2.2 + 3.0));
    lip *= 0.85 + 0.30 * nFine;
    // the rounded roll catches the window near its shoulder
    lip *= 0.72 + 0.66 * gs(y + 1.005, 0.055);
    // the vertical face below falls into shadow under the lip
    lip *= 0.48 + 0.52 * ss(-1.22, -1.10, y);
    // a few rust-water smudges spill over the face
    float sm = ss(-1.16, -1.33, y) * (0.35 + 0.50 * vn(vec2(x * 3.1 + 2.0, 4.0)));
    lip = mix(lip, vec3(0.26, 0.13, 0.05) * (0.7 + 0.4 * grain), sm * 0.45);
    float m = ss(Y_WALL - 0.004, Y_WALL + 0.004, y) * ss(Y_LIP_T + 0.004, Y_LIP_T - 0.004, y);
    col = mix(col, lip, m);
  }

  // ====================================================================== frame rail above the sill
  {
    vec3 rail = vec3(0.108, 0.118, 0.144);
    rail *= 0.80 + 0.40 * fbm(vec2(x * 0.8 + 11.0, y * 3.0 + 2.0));
    rail *= 0.82 + 0.36 * vn(vec2(x * 10.0, y * 26.0));
    rail *= 0.86 + 0.28 * nFine;
    rail *= 0.58 + 0.72 * ss(2.22, 2.35, y);                       // the upper chamfer takes the light
    rail += vec3(0.065, 0.070, 0.085) * (0.75 * exp(-pow((y - 2.205) / 0.032, 2.0)));   // rounded bead
    rail *= 0.38 + 0.62 * ss(1.99, 2.11, y);                       // the lower chamfer sinks into shade
    // rust bleeding up the seam
    rail = mix(rail, vec3(0.30, 0.12, 0.04), 0.55 * gs(y - 2.00, 0.030) * (0.5 + 0.7 * vn(vec2(x * 4.0, 5.0))));
    // two copper rivets with their little rings of verdigris
    vec2 rv = vec2(-3.82, 2.17); vec2 rv2 = vec2(4.05, 2.17);
    float r1 = length(p - rv), r2 = length(p - rv2);
    float ring1 = ss(0.115, 0.080, r1) * 0.90;
    float ring2 = ss(0.115, 0.080, r2) * 0.90;
    vec3 vg = vec3(0.10, 0.36, 0.30) * (0.7 + 0.6 * nFine);
    rail = mix(rail, vg, max(ring1, ring2));
    float d1 = ss(0.070, 0.055, r1), d2 = ss(0.070, 0.055, r2);
    vec3 cop = vec3(0.42, 0.22, 0.10) * (0.55 + 0.7 * gs(p.y - 2.17 + 0.02, 0.05));
    rail = mix(rail, cop, max(d1, d2));
    float m = ss(Y_RAIL_B - 0.004, Y_RAIL_B + 0.004, y) * ss(Y_RAIL_T + 0.004, Y_RAIL_T - 0.004, y);
    col = mix(col, rail, m);
  }

  // ====================================================================== wet glass above the rail
  {
    vec3 gl = vec3(0.075, 0.090, 0.115);
    // the pale overcast sky reflected at the upper left
    gl += vec3(0.13, 0.15, 0.19) * (gs(x + 3.4, 2.6) * gs(y - 2.56, 0.09));
    // water that ran down the pane in fine vertical curtains
    gl *= 0.72 + 0.55 * vn(vec2(x * 3.2, y * 1.2));
    gl *= 0.86 + 0.28 * vn(vec2(x * 26.0, 1.0));
    // beads of rain held on the glass
    for (int i = 0; i < 26; i++) {
      float fi = float(i);
      vec2 c = vec2(mix(-5.95, 5.95, h21(vec2(fi, 23.1))), mix(2.39, 2.67, h21(vec2(fi, 29.7))));
      float rad = mix(0.020, 0.058, h21(vec2(fi, 25.3)));
      vec2 d = (p - c) / rad;
      float rr = length(d);
      if (rr < 1.15) {
        float aa = ss(1.0, 0.80, rr);
        vec3 bc = vec3(0.070, 0.085, 0.110) + vec3(0.42, 0.46, 0.52) * (gs(length(d - vec2(-0.32, 0.30)), 0.36) * 0.95);
        bc += vec3(0.30, 0.33, 0.38) * (0.55 * exp(-pow((rr - 0.86) / 0.16, 2.0)));
        gl = mix(gl, bc, aa * 0.92);
      }
    }
    float m = ss(Y_RAIL_T - 0.004, Y_RAIL_T + 0.004, y);
    col = mix(col, gl, m);
  }

  // ====================================================================== the stone wall below
  {
    vec3 st = vec3(0.122, 0.128, 0.148);
    float course = y > -2.03 ? 0.0 : 1.0;
    float jx = 0.0;
    if (course < 0.5) { jx = x < -1.95 ? 0.0 : (x < 2.68 ? 1.0 : 2.0); }
    else { jx = x < -3.86 ? 0.0 : (x < 0.54 ? 1.0 : (x < 5.01 ? 2.0 : 3.0)); }
    st *= 0.62 + 0.74 * h21(vec2(jx, course + 3.0));
    st *= 0.78 + 0.40 * fbm(vec2(x * 1.7 + 5.0, y * 2.6 + 1.0));
    st *= 0.86 + 0.28 * nFine;
    // joints
    float hj = exp(-pow((y + 2.03) / 0.013, 2.0));
    float vjU = max(exp(-pow((x + 1.95) / 0.012, 2.0)), exp(-pow((x - 2.68) / 0.012, 2.0)));
    float vjL = max(max(exp(-pow((x + 3.86) / 0.012, 2.0)), exp(-pow((x - 0.54) / 0.012, 2.0))), exp(-pow((x - 5.01) / 0.012, 2.0)));
    float vj = mix(vjL, vjU, course < 0.5 ? 1.0 : 0.0);
    st *= 1.0 - 0.55 * hj - 0.50 * vj;
    // a lit lower lip to each joint
    st += vec3(0.045, 0.048, 0.056) * (exp(-pow((y + 2.015) / 0.009, 2.0)) * 0.60);
    // the sill casts its shadow on the top of the wall
    st *= 0.54 + 0.46 * ss(-1.68, -1.40, y);

    // seventeen rust-water streaks that overflowed the front lip and ran down the wall
    float runP = 0.0;
    for (int i = 0; i < 17; i++) {
      float fi = float(i);
      float cx = mix(-5.85, 5.85, (fi + 0.5 + 0.55 * (h21(vec2(fi, 4.4)) - 0.5)) / 17.0);
      float w = mix(0.022, 0.105, h21(vec2(fi, 2.2)));
      float len = mix(0.50, 1.30, h21(vec2(fi, 8.8)));
      float t = (-1.35 - y) / len;
      if (t > -0.02 && t < 1.02) {
        float tt = clamp(t, 0.0, 1.0);
        float me = cx + 0.030 * sin(tt * 5.0 + fi * 1.7) * tt + 0.014 * sin(tt * 13.0 + fi * 2.6) * tt;
        float ww = w * (0.50 + 0.62 * pow(tt + 0.02, 0.55)) * (0.82 + 0.30 * sin(tt * 7.0 + fi));
        float d = abs(x - me);
        float body = exp(-(d / ww) * (d / ww));
        float rim = exp(-pow((d - ww * 0.92) / (ww * 0.34), 2.0));
        float streak = 0.48 + 0.62 * vn(vec2(me * 34.0 + fi, y * 2.6));
        float cut = 0.62 + 0.58 * vn(vec2(me * 7.0, y * 11.0 + fi));
        float fade = 0.28 + 0.72 * ss(1.0, 0.25, tt);
        float m = (body * 0.70 + rim * 0.58) * streak * cut * fade * (0.60 + 0.55 * h21(vec2(fi, 1.1)));
        runP += m;
      }
      float cyE = -1.35 - len - 0.03;
      runP += 0.90 * gs(x - cx, w * 0.75) * gs(y - cyE, w * 0.55) * (0.6 + 0.5 * h21(vec2(fi, 3.3)));
    }
    runP *= 0.80 + 0.40 * nFine;
    vec3 runC = mix(vec3(0.250, 0.092, 0.036), vec3(0.34, 0.175, 0.054), 0.35 + 0.5 * fbm(vec2(x * 3.0, y * 5.0)));
    runC *= 0.75 + 0.55 * vn(vec2(x * 5.0 + 2.0, y * 3.0));
    st = mix(st, runC, clamp(runP * 1.35, 0.0, 0.88));

    float m = ss(Y_WALL + 0.004, Y_WALL - 0.004, y);
    col = mix(col, st, m);
  }

  // ====================================================================== finish
  col *= 0.84 + 0.26 * smoothstep(0.0, 0.55, min(min(vUv.x, 1.0 - vUv.x) * 1.7, min(vUv.y, 1.0 - vUv.y) * 1.7));
  col += (h21(floor(gl_FragCoord.xy * vec2(0.7, 0.7))) - 0.5) * 0.012;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
      `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 62 wall painting */
// The side walls of room LXVIII are painted in the shader itself: an old white plaster ceiling seen from below, in
// three bands — a white crown moulding at the top with its fascia, beads, cove, astragal, ogee and open seam; the
// plaster ceiling field in the middle with trowel sweeps, thirty hairline cracks and one thick structural crack that
// forks in two, nine flakes of brown base coat, and at its centre a plaster ceiling rose of twenty-four petals round
// a dark hook hole; and the near cornice along the bottom, parted from the ceiling by a jagged cracked gap. From an
// unseen candle beneath, a warm convective plume has struck the ceiling and left a velvet black cloud of carbon soot
// round the rose — a black core, fingers of convection reaching outward into brown tar and a thin amber film, soot
// creeping along the cracks and pooled in the recesses of the mouldings, an old ghost plume at the upper left. Inside
// the black, three fingertip strokes, two pressed prints and one sweep of a feather of forty-six white barbs have
// revealed the white plaster beneath.

function sootCeilingWallMaterial() {
  // room 62 — soot along the plaster ceiling: plaster, ceiling rose, cracks, moulding, soot cloud, fingertip & feather marks.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
precision highp float;
uniform float uW; uniform float uH; varying vec2 vUv;

float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm3(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a * vn(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return s; }
float gs(float t, float s){ t = t / s; return exp(-t * t); }
float ss(float a, float b, float x){ return smoothstep(a, b, x); }

const float PI = 3.14159265;
const float Y0 = 2.10;      // the crown seam — top of the ceiling field
const float Y1 = -2.02;     // the cracked gap above the near cornice — bottom of the ceiling field
const float RCX = -0.35;    // the plaster ceiling rose
const float RCY = 0.06;
const float RR = 0.88;
const float PCX = -0.47;    // where the plume struck the ceiling
const float PCY = -0.15;
const float FX = -0.45;     // the unseen flame below

// the crown moulding profile: (t, height toward the viewer in px) — fascia, bead, cove, astragal, ogee, bead, seam
float moldProf(float t){
  float h = 44.0;
  h = mix(h, 37.0, ss(22.0, 27.0, t));
  h = mix(h, 45.0, ss(33.0, 38.0, t));
  h = mix(h, 47.0, ss(38.0, 42.0, t));
  h = mix(h, 37.0, ss(46.0, 50.0, t));
  h = mix(h, 33.0, ss(50.0, 55.0, t));
  h = mix(h, 27.0, ss(55.0, 72.0, t));
  h = mix(h, 21.0, ss(72.0, 94.0, t));
  h = mix(h, 17.0, ss(94.0, 114.0, t));
  h = mix(h, 16.0, ss(114.0, 122.0, t));
  h = mix(h, 17.0, ss(122.0, 126.0, t));
  h = mix(h, 25.0, ss(126.0, 132.0, t));
  h = mix(h, 29.0, ss(132.0, 137.0, t));
  h = mix(h, 25.0, ss(137.0, 142.0, t));
  h = mix(h, 17.0, ss(142.0, 147.0, t));
  h = mix(h, 16.0, ss(147.0, 151.0, t));
  h = mix(h, 13.0, ss(151.0, 165.0, t));
  h = mix(h, 9.5, ss(165.0, 180.0, t));
  h = mix(h, 6.5, ss(180.0, 196.0, t));
  h = mix(h, 5.0, ss(196.0, 204.0, t));
  h = mix(h, 10.0, ss(208.0, 213.0, t));
  h = mix(h, 11.5, ss(213.0, 218.0, t));
  h = mix(h, 7.5, ss(218.0, 223.0, t));
  h = mix(h, 4.0, ss(223.0, 228.0, t));
  h = mix(h, 2.0, ss(228.0, 232.0, t));
  h = mix(h, 0.0, ss(232.0, 236.0, t));
  h -= 9.0 * gs(t - 231.5, 3.0);      // the open seam at the ceiling line
  return h;
}

// the plaster ceiling rose: height toward the viewer (px), q = radius / RR, th = angle
float roseH(float q, float th){
  float wob = 0.30 * sin(3.0 * th + 0.6) + 0.16 * sin(7.0 * th + 1.9);
  float lobe = 0.5 + 0.5 * cos(24.0 * th + wob);
  float h = 16.0 * ss(0.150, 0.118, q);
  h += 9.0 * ss(0.132, 0.152, q) * ss(0.316, 0.288, q);
  float pw = pow(max(sin(PI * clamp((q - 0.338) / 0.292, 0.0, 1.0)), 0.0), 0.55);
  h += (2.0 + 12.0 * lobe) * pw;
  h += 9.0 * pow(ss(0.675, 0.930, q), 1.7);
  h += 5.0 * gs(q - 0.945, 0.030);
  h -= 6.0 * gs(q - 0.325, 0.024);
  h -= 4.0 * gs(q - 0.650, 0.030);
  h -= 15.0 * gs(q, 0.042);
  return h * ss(1.005, 0.975, q);
}

// the thick structural crack, x as a function of y (wall units, y from Y0 down to Y1)
float crackX(float y){
  float x = 0.0143; x = x * y + 0.01432; x = x * y - 0.01918; x = x * y - 0.11222; x = x * y + 0.14309; x = x * y + 0.5421;
  x += 0.045 * sin(y * 5.7 + 0.4) + 0.028 * sin(y * 11.3 + 1.7);
  return x;
}
// the right branch, y as a function of x (x from the fork to the right edge)
float brA(float x){
  float t = x - 0.47;
  return 0.72 + t * (-0.23014 + t * (0.02763 + t * (-0.00182))) + 0.055 * sin(x * 2.5 + 0.6) + 0.025 * sin(x * 6.3 + 1.9);
}
// the left branch, y as a function of x (x from the fork down to the left)
float brB(float x){
  return ((-0.06127 * x - 0.25567) * x + 0.20293) * x + 0.67304 + 0.050 * sin(x * 2.9 + 0.3) + 0.022 * sin(x * 6.7 + 2.2);
}

// distance to a segment, and where along it the nearest point lies
vec2 segD(vec2 p, vec2 a, vec2 b){
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return vec2(length(pa - ba * h), h);
}
// distance to a quadratic curve sampled in eight straight pieces: (distance, t along, signed sideways offset)
vec3 strokeD(vec2 p, vec2 a, vec2 c, vec2 b){
  float bd = 1e3, bt = 0.0, bs = 0.0;
  for (int i = 0; i < 8; i++) {
    float t0 = float(i) / 8.0, t1 = float(i + 1) / 8.0;
    vec2 qa = mix(mix(a, c, t0), mix(c, b, t0), t0);
    vec2 qb = mix(mix(a, c, t1), mix(c, b, t1), t1);
    vec2 r = segD(p, qa, qb);
    if (r.x < bd) {
      bd = r.x; bt = mix(t0, t1, r.y);
      vec2 tg = normalize(qb - qa);
      bs = dot(p - mix(qa, qb, r.y), vec2(-tg.y, tg.x));
    }
  }
  return vec3(bd, bt, bs);
}

void main(){
  vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
  float x = p.x, y = p.y;

  float topM = ss(Y0 - 0.003, Y0 + 0.003, y);
  float botM = ss(Y1 + 0.003, Y1 - 0.003, y);
  float inCeil = clamp(1.0 - topM - botM, 0.0, 1.0);
  float ytT = clamp((2.7 - y) / 0.60, 0.0, 1.0) * 236.0;
  float ytB = clamp((y + 2.7) / 0.68, 0.0, 1.0) * 236.0;

  float nFine = vn(p * 78.0);
  float micro = vn(p * 46.0 + 3.0);
  float grain = vn(p * 165.0 + 1.7);
  float pm = fbm3(p * 2.2 + vec2(3.0, 1.0));
  float mott = fbm3(p * 1.15 + vec2(7.0, 2.0));
  float gB = fbm3(p * 0.75 + vec2(1.0, 5.0));

  // ====================================================================== plaster
  vec3 pl = vec3(0.845, 0.800, 0.715);
  pl *= 0.88 + 0.20 * fbm3(p * 0.50 + 2.0);
  pl *= 0.94 + 0.12 * gB;
  pl *= 0.93 + 0.10 * nFine + 0.10 * (grain - 0.5);
  float age = ss(0.50, 0.84, fbm3(p * 0.42 + 9.0));
  pl = mix(pl, vec3(0.725, 0.665, 0.560) * (0.90 + 0.20 * gB), 0.40 * age);
  // trowel sweeps and whitewash brush strokes
  float tr1 = vn(vec2((x * 0.91 + y * 0.42) * 1.10 + 3.0, (-x * 0.42 + y * 0.91) * 7.5 + 1.0));
  float tr2 = vn(vec2((x * 0.62 - y * 0.79) * 1.25 + 8.0, (x * 0.79 + y * 0.62) * 8.5 + 4.0));
  float br1 = vn(vec2((x * 0.96 + y * 0.26) * 1.45 + 2.0, (-x * 0.26 + y * 0.96) * 34.0 + 6.0));
  pl *= 1.0 + 0.045 * (tr1 - 0.5) + 0.035 * (tr2 - 0.5) + 0.060 * (br1 - 0.5);
  pl *= 1.0 + 0.025 * (topM + botM);

  // the warm candle light from below, strongest around the flame and falling off to the corners
  float lit = 0.78 + 0.30 * gs(x - FX + 0.2, 4.4) * gs(y - 0.1, 2.6);

  // ====================================================================== relief: moulding and ceiling rose
  float hA = moldProf((topM > 0.5 ? ytT : ytB) - 0.7);
  float hB = moldProf((topM > 0.5 ? ytT : ytB) + 0.7);
  float hyM = (hB - hA) / 1.4 * mix(347.0, -393.0, topM) * mix(0.68 / 236.0, 0.60 / 236.0, topM);
  hyM *= mix(1.28, 1.0, topM);

  vec2 rp = p - vec2(RCX, RCY);
  float rlen = length(rp);
  float rq = rlen / RR;
  float thm = atan(rp.y, rp.x);
  float hR = roseH(rq, thm);
  float dhdq = (roseH(rq + 0.012, thm) - roseH(rq - 0.012, thm)) / 0.024;
  float dhr = dhdq * 0.0036 / RR;
  float hxR = dhr * rp.x / max(rlen, 1e-4);
  float hyR = dhr * rp.y / max(rlen, 1e-4);

  float shade = 1.0 + 1.05 * (hyM + hyR) + 0.15 * hxR * (FX - x) * 0.25;
  shade = clamp(shade, 0.42, 1.42);

  // ====================================================================== cracks
  float CM = 0.0;
  float CHalo = 0.0;

  // the thick structural crack, top to bottom
  float yc = clamp(y, Y1, Y0);
  float cx = crackX(yc);
  float cxd = (crackX(yc + 0.01) - crackX(yc - 0.01)) / 0.02;
  float dM = abs(x - cx) / sqrt(1.0 + cxd * cxd);
  dM += length(vec2(max(Y0 - y, 0.0), max(y - Y1, 0.0)));
  float tM = clamp((Y0 - y) / (Y0 - Y1), 0.0, 1.0);
  float wM = 0.0085 + 0.018 * tM + 0.006 * ss(0.75, 1.0, tM);
  wM *= 0.88 + 0.24 * vn(vec2(y * 9.0, 2.0));
  float mM = 1.0 - ss(wM * 0.55, wM * 1.7, dM);

  // the right branch
  float xa = clamp(x, 0.47, 5.95);
  float ya = brA(xa);
  float yad = (brA(xa + 0.01) - brA(xa - 0.01)) / 0.02;
  float dA = abs(y - ya) / sqrt(1.0 + yad * yad) + length(vec2(max(0.47 - x, 0.0), max(x - 5.95, 0.0)));
  float tA = clamp((xa - 0.47) / (5.95 - 0.47), 0.0, 1.0);
  float wA = 0.0072 * (1.0 - 0.55 * tA) + 0.0022;
  float mA = 1.0 - ss(wA * 0.55, wA * 1.7, dA);

  // the left branch
  float xb = clamp(x, -2.85, 0.47);
  float yb = brB(xb);
  float ybd = (brB(xb + 0.01) - brB(xb - 0.01)) / 0.02;
  float dB = abs(y - yb) / sqrt(1.0 + ybd * ybd) + length(vec2(max(-2.85 - x, 0.0), max(x - 0.47, 0.0)));
  float tB = clamp((0.47 - xb) / (0.47 + 2.85), 0.0, 1.0);
  float wB = 0.0076 * (1.0 - 0.50 * tB) + 0.0022;
  float mB = 1.0 - ss(wB * 0.55, wB * 1.7, dB);

  // the cracked gap where the ceiling plaster parts from the near cornice
  float ygap = Y1 + 0.010 * sin(x * 1.9 + 0.7) + 0.007 * sin(x * 4.3 + 1.9) + 0.004 * sin(x * 9.1 + 0.3);
  float dG = abs(y - ygap);
  float wG = 0.007 + 0.003 * sin(x * 2.3 + 1.0) + 0.025 * gs(x - 0.25, 0.55);
  float mG = 1.0 - ss(wG * 0.55, wG * 1.8, dG);

  CM = max(max(mM, mA), max(mB, mG * 0.96));
  CHalo += 0.85 * gs(min(min(dM, dA), min(dB, dG)), 0.030) + 0.30 * gs(min(min(dM, dA), min(dB, dG)), 0.080);

  // thirty hairline cracks wandering over the plaster
  for (int i = 0; i < 30; i++) {
    float fi = float(i);
    vec2 s0 = vec2(mix(-5.75, 5.55, h21(vec2(fi, 1.3))), mix(Y1 + 0.22, Y0 - 0.22, h21(vec2(fi, 7.7))));
    float ang = h21(vec2(fi, 4.1)) * 6.2832;
    float L = mix(0.55, 2.15, h21(vec2(fi, 9.2)));
    vec2 dir = vec2(cos(ang), sin(ang));
    vec2 q = p - s0;
    float t = dot(q, dir);
    float c = dot(q, vec2(-dir.y, dir.x));
    if (t > -0.03 && t < L + 0.05) {
      float tt = clamp(t / L, 0.0, 1.0);
      float wob = 0.085 * sin(tt * 7.0 + fi * 2.1) + 0.042 * sin(tt * 17.0 + fi * 1.3) + 0.018 * sin(tt * 36.0 + fi);
      float d = abs(c - wob);
      float w = mix(0.0038, 0.0072, h21(vec2(fi, 2.6))) * (1.0 - 0.55 * tt) + 0.0018;
      float fade = ss(0.0, 0.10, tt) * ss(1.0, 0.84, tt);
      float m = (1.0 - ss(w * 0.5, w * 1.8, d)) * fade;
      CM = max(CM, m * 0.72);
      CHalo += (0.55 * gs(d, 0.020) + 0.20 * gs(d, 0.055)) * fade * 0.8;
      // a small branch on one in three
      if (mod(fi, 3.0) < 1.0 && tt > 0.32 && tt < 0.68) {
        float ba = ang + (h21(vec2(fi, 5.5)) - 0.5) * 2.4;
        vec2 bdir = vec2(cos(ba), sin(ba));
        vec2 bq = vec2(c, t - L * 0.5) - vec2(0.0, 0.0);
        float bt = dot(bq, bdir);
        float bc = dot(bq, vec2(-bdir.y, bdir.x));
        float bL = L * 0.32;
        if (bt > -0.02 && bt < bL) {
          float bw = 0.030 * sin(bt * 24.0 + fi) * ss(bL, 0.0, bt) * ss(0.0, 0.08, bt);
          float bd = abs(bc - bw);
          float bm = (1.0 - ss(w * 0.35, w * 1.3, bd)) * ss(bL, bL * 0.8, bt);
          CM = max(CM, bm * 0.55);
        }
      }
    }
  }

  // nine flakes of plaster fallen away along the thick crack — brown base coat showing
  float chipM = 0.0, chipRim = 0.0;
  for (int i = 0; i < 9; i++) {
    float fi = float(i);
    float tt = mix(0.14, 0.94, h21(vec2(fi, 3.3)));
    float cy = Y0 - tt * (Y0 - Y1);
    vec2 cc = vec2(crackX(cy) + (h21(vec2(fi, 6.1)) - 0.5) * 0.09, cy);
    float rx = mix(0.045, 0.095, h21(vec2(fi, 8.4)));
    float ry = rx * mix(0.45, 0.62, h21(vec2(fi, 2.9)));
    float rot = h21(vec2(fi, 4.7)) * 3.14;
    vec2 d = p - cc;
    vec2 e = vec2(d.x * cos(rot) + d.y * sin(rot), -d.x * sin(rot) + d.y * cos(rot)) / vec2(rx, ry);
    float rr = length(e);
    float tha = atan(e.y, e.x);
    float rw = 1.0 + 0.16 * cos(3.0 * tha + rot * 5.0) + 0.09 * cos(5.0 * tha + fi);
    float rm = rr / rw;
    chipM = max(chipM, ss(1.02, 0.90, rm));
    chipRim = max(chipRim, gs(rm - 1.03, 0.10));
  }

  // the cracks themselves: a dark line wider than a hair
  vec3 crackCol = vec3(0.060, 0.050, 0.043);
  vec3 underCol = vec3(0.345, 0.265, 0.185) * (0.72 + 0.55 * gB);

  // ====================================================================== soot potential
  vec2 d = p - vec2(PCX, PCY);
  float ca = cos(-0.52), sa = sin(-0.52);
  vec2 dw = d + (vec2(vn(p * 1.5 + 2.0), vn(p * 1.5 + 9.0)) - 0.5) * 0.55;
  vec2 dr = vec2(dw.x * ca + dw.y * sa, -dw.x * sa + dw.y * ca);
  float re = length(vec2(dr.x / 1.12, dr.y / 0.90));
  float thp = atan(dr.y, dr.x);
  float F1 = 0.30 * sin(2.0 * thp + 0.7) + 0.22 * sin(3.0 * thp + 2.1) + 0.16 * sin(4.0 * thp + 4.0) + 0.12 * sin(5.0 * thp + 5.3);
  float F2 = 0.10 * sin(7.0 * thp + 1.1) + 0.09 * sin(8.0 * thp + 3.3) + 0.08 * sin(9.0 * thp + 0.4) + 0.07 * sin(11.0 * thp + 5.0);
  float Rout = 1.70 * (1.0 + 0.16 * F1 + 0.06 * F2) * (1.0 + 0.36 * gs(thp - 1.40, 0.68) + 0.10 * gs(thp - 0.30, 0.60));
  float u = re / Rout;

  float uw = u * (0.90 + 0.24 * pm);
  float core = pow(ss(1.30, 0.50, uw), 1.55);
  float cloud = 0.76 + 0.42 * fbm3(p * 2.3 + 1.0);
  float S = 2.25 * core * cloud * (0.86 + 0.24 * mott);

  // the fingers of convection — fine radial streaks that drift with ln r
  float lr = log(max(re, 0.12));
  float warp = 0.14 * cos(2.0 * thp + 0.50 * lr + 1.0) + 0.07 * cos(3.0 * thp + 0.90 * lr + 2.7) + 0.047 * cos(4.0 * thp + 1.10 * lr + 4.1);
  float thw = thp + warp;
  float fn1 = vn(vec2(thw * 7.0, lr * 0.95 + 3.0));
  float fn2 = vn(vec2((thw + 0.21) * 2.86 + 11.0, lr * 0.72 + 5.0));
  float fn3 = vn(vec2((thw - 0.10) * 15.3 + 23.0, lr * 1.43 + 8.0));
  float stk = 0.48 * fn1 + 0.30 * fn2 + 0.22 * fn3;
  float fingers = ss(0.44, 0.64, stk);
  float sec = 0.5 + 0.5 * sin(thp * 3.0 + 1.3);
  float reach = 1.52 + 0.90 * ss(0.30, 0.80, sec);
  float fingEnv = ss(reach, 0.88, u) * ss(0.32, 0.72, u);
  S += 1.30 * fingers * fingEnv * (0.52 + 0.60 * pm);
  S += 0.20 * ss(2.6, 0.70, u) * (0.45 + 0.75 * pm) * (0.70 + 0.40 * gB);

  // the older, paler ghost plume at the upper left
  vec2 dg = p - vec2(-2.30, 1.25);
  float reg = length(vec2(dg.x / 1.25, dg.y / 0.85));
  float thg = atan(dg.y, dg.x);
  float Gout = 1.25 * (1.0 + 0.22 * sin(2.0 * thg + 0.4) + 0.10 * sin(3.0 * thg + 1.9) + 0.06 * sin(5.0 * thg + 2.7));
  S += 0.30 * ss(1.25, 0.22, reg / Gout) * (0.55 + 0.65 * mott) * (0.62 + 0.55 * fingers);

  float nearPl = ss(2.2, 0.55, u);
  S += (1.15 * CM + CHalo) * (0.50 + 0.70 * nearPl) * (0.60 + 0.60 * pm);
  S += 0.55 * CM * (0.4 + 0.6 * pm);

  // soot gathered in the recesses of the crown moulding and the near cornice
  {
    float coveT = ss(52.0, 58.0, ytT) * ss(104.0, 80.0, ytT);
    float seamT = gs(ytT - 233.5, 4.6);
    float ogvT = gs(ytT - 207.0, 5.0);
    float g1T = gs(ytT - 50.0, 3.4);
    float coveB = ss(52.0, 58.0, ytB) * ss(104.0, 80.0, ytB);
    float seamB = gs(ytB - 233.5, 4.6);
    float ogvB = gs(ytB - 207.0, 5.0);
    float g1B = gs(ytB - 50.0, 3.4);
    float corn = topM * (0.42 * coveT + 1.05 * seamT + 0.38 * ogvT + 0.55 * g1T)
               + botM * (0.38 * coveB + 1.10 * seamB + 0.34 * ogvB + 0.45 * g1B);
    float nearx = gs(x - FX, 2.35);
    S += corn * (0.30 + 0.70 * nearx) * (0.78 + 0.34 * pm);
  }

  // soot on the ceiling rose: the recesses fill first, the raised faces keep only a thin film
  float inMed = ss(1.01, 0.985, rq);
  float crev = ss(12.0, 0.0, hR);
  float Smed = (0.35 + 0.72 * nearPl) * (0.105 + 0.07 * mott + 1.05 * crev) + 0.05 * nearPl
             + 1.30 * gs(rq, 0.05) + 0.40 * gs(rq - 0.955, 0.045);
  Smed *= (0.86 + 0.28 * pm);
  S = mix(S, Smed, inMed);

  // ====================================================================== wiping: finger strokes, dabs, feather
  float Wipe = 0.0;
  float Ridge = 0.0;

  // 1) a fingertip dragged below the rose
  {
    vec3 s1 = strokeD(p, vec2(-2.02, -1.17), vec2(-0.91, -0.90), vec2(0.20, -1.36));
    float hw = 0.115 * (0.82 + 0.20 * sin(PI * s1.y) + 0.06 * sin(s1.y * 13.0)) * (0.74 + 0.50 * pm) + 0.02 * (micro - 0.5);
    float pr = ss(0.0, 0.14, s1.y) * ss(1.0, 0.84, s1.y);
    float cov = ss(hw + 0.030, hw - 0.030, s1.x) * pr;
    float across = s1.z / max(hw, 0.02);
    float res = 0.020 + 0.030 * cos(across * PI * 3.2 + 0.0) + 0.05 * ss(0.60, 1.0, abs(across)) + 0.07 * (pm - 0.5);
    res = clamp(res, 0.0, 0.35);
    float skip = 0.90 + 0.10 * ss(0.28, 0.62, 0.7 * pm + 0.3 * micro);
    Wipe = max(Wipe, clamp(cov * (1.0 - res) * skip / 0.86, 0.0, 1.0));
    Ridge = max(Ridge, gs(s1.x - (hw + 0.022), 0.026) * pr * (0.05 + 0.22 * ss(-0.1, 0.6, across)));
  }
  // 2) along the left of the rose, pulled upward
  {
    vec3 s2 = strokeD(p, vec2(-1.69, -0.86), vec2(-2.19, -0.18), vec2(-2.05, 0.50));
    float hw = 0.105 * (0.82 + 0.20 * sin(PI * s2.y) + 0.06 * sin(s2.y * 13.0)) * (0.74 + 0.50 * pm) + 0.02 * (micro - 0.5);
    float pr = ss(0.0, 0.14, s2.y) * ss(1.0, 0.84, s2.y);
    float cov = ss(hw + 0.030, hw - 0.030, s2.x) * pr;
    float across = s2.z / max(hw, 0.02);
    float res = 0.020 + 0.030 * cos(across * PI * 3.2 + 0.6) + 0.05 * ss(0.60, 1.0, abs(across)) + 0.07 * (pm - 0.5);
    res = clamp(res, 0.0, 0.35);
    float skip = 0.90 + 0.10 * ss(0.28, 0.62, 0.7 * pm + 0.3 * micro);
    Wipe = max(Wipe, clamp(cov * (1.0 - res) * skip / 0.86, 0.0, 1.0));
    Ridge = max(Ridge, gs(s2.x - (hw + 0.022), 0.026) * pr * (0.05 + 0.22 * ss(-0.1, 0.6, across)));
  }
  // 3) at the lower right, swept up obliquely
  {
    vec3 s3 = strokeD(p, vec2(0.47, -1.24), vec2(0.85, -0.35), vec2(1.12, -0.74));
    float hw = 0.155 * (0.82 + 0.20 * sin(PI * s3.y) + 0.06 * sin(s3.y * 13.0)) * (0.74 + 0.50 * pm) + 0.02 * (micro - 0.5);
    float pr = ss(0.0, 0.14, s3.y) * ss(1.0, 0.84, s3.y);
    float cov = ss(hw + 0.030, hw - 0.030, s3.x) * pr;
    float across = s3.z / max(hw, 0.02);
    float res = 0.020 + 0.030 * cos(across * PI * 3.2 + 1.2) + 0.05 * ss(0.60, 1.0, abs(across)) + 0.07 * (pm - 0.5);
    res = clamp(res, 0.0, 0.35);
    float skip = 0.90 + 0.10 * ss(0.28, 0.62, 0.7 * pm + 0.3 * micro);
    Wipe = max(Wipe, clamp(cov * (1.0 - res) * skip / 0.86, 0.0, 1.0));
    Ridge = max(Ridge, gs(s3.x - (hw + 0.022), 0.026) * pr * (0.05 + 0.22 * ss(-0.1, 0.6, across)));
  }
  // two pressed prints
  {
    vec2 d1 = p - vec2(-0.53, -1.47);
    float r1 = length(d1) / 0.144;
    float th1 = atan(d1.y, d1.x);
    float rw1 = 1.0 + 0.06 * cos(3.0 * th1 + 1.2) + 0.04 * cos(5.0 * th1 + 0.6);
    float cov1 = ss(1.10, 0.50, r1 / rw1);
    float res1 = clamp(0.03 + 0.025 * cos(r1 / rw1 * 3.4 * PI + 0.6) + 0.07 * (pm - 0.5), 0.0, 0.3);
    Wipe = max(Wipe, clamp(cov1 * (1.0 - res1), 0.0, 0.95));
    Ridge = max(Ridge, gs(length(d1) - 0.144 - 0.035, 0.028) * 0.16 * (0.5 + 0.5 * cos(th1 + 0.6)));

    vec2 d2 = p - vec2(-0.94, 0.76);
    float r2 = length(d2) / 0.129;
    float th2 = atan(d2.y, d2.x);
    float rw2 = 1.0 + 0.06 * cos(3.0 * th2 + 5.8) + 0.04 * cos(5.0 * th2 + 2.9);
    float cov2 = ss(1.10, 0.50, r2 / rw2);
    float res2 = clamp(0.03 + 0.025 * cos(r2 / rw2 * 3.4 * PI + 2.9) + 0.07 * (pm - 0.5), 0.0, 0.3);
    Wipe = max(Wipe, clamp(cov2 * (1.0 - res2), 0.0, 0.95));
    Ridge = max(Ridge, gs(length(d2) - 0.129 - 0.035, 0.028) * 0.16 * (0.5 + 0.5 * cos(th2 + 2.9)));
  }
  // one sweep of a feather — quill and forty-six barbs fanning back off the shaft
  {
    vec2 P0 = vec2(0.605, 1.212), Pc = vec2(1.387, 0.524), P2 = vec2(1.409, -0.463);
    float dq = 1e3;
    for (int i = 0; i < 6; i++) {
      float t = (float(i) + 0.5) / 6.0;
      vec2 q = mix(mix(P0, Pc, t), mix(Pc, P2, t), t);
      float dd = length(p - q);
      dq = min(dq, dd);
    }
    float WF = ss(0.014, 0.004, dq) * 0.92;

    for (int i = 0; i < 46; i++) {
      float fi = float(i);
      float uu = (fi + 0.5) / 46.0;
      float s = 0.04 + 0.92 * uu;
      vec2 base = mix(mix(P0, Pc, s), mix(Pc, P2, s), s);
      vec2 tang = normalize(2.0 * mix(Pc - P0, P2 - Pc, s));
      vec2 nor = vec2(tang.y, -tang.x);
      float ang = radians(38.0 + 46.0 * uu);
      vec2 dirb = -tang * cos(ang) + nor * sin(ang);
      float L = 0.53 + 0.42 * sin(PI * min(1.0, uu * 1.08)) + 0.10 * sin(fi * 1.7);
      float curv = 0.20 + 0.13 * sin(fi * 0.9 + 0.4);
      float ba = 0.62 + 0.34 * sin(PI * uu) + 0.08 * sin(fi * 2.3);
      float qmin = 1e3;
      for (int j = 0; j < 4; j++) {
        float tt = (float(j) + 1.0) / 4.0;
        vec2 q = base + dirb * (1.0 - curv * tt) * L * tt - tang * curv * L * tt * tt * 0.9
                 + nor * (0.012 * sin(tt * 6.5 + fi * 0.7));
        vec2 pd = p - q;
        qmin = min(qmin, dot(pd, pd));
      }
      float dbb = sqrt(qmin);
      float wbb = mix(0.0072, 0.0032, uu) * 0.5;
      float m = ss(wbb + 0.006, wbb, dbb) * 0.70 + ss(wbb + 0.030, wbb + 0.004, dbb) * 0.30 * 0.55;
      WF = max(WF, m * ba * 0.92);
    }
    Wipe = max(Wipe, clamp(WF, 0.0, 0.95));
  }

  S = S * (1.0 - 0.96 * Wipe) + 1.15 * Ridge * (0.22 + 0.78 * ss(0.95, 0.20, u));

  // ====================================================================== the three layers of soot
  float Sg = S * (0.84 + 0.34 * pm) * (0.88 + 0.24 * grain);
  float thin = ss(0.035, 0.220, Sg);
  float tarL = ss(0.140, 0.640, Sg);
  float coreL = ss(0.420, 1.060, Sg);

  vec3 col = pl * shade * lit;

  // chips of fallen plaster and their lifted lips
  col = mix(col, underCol, chipM * 0.94);
  col *= 1.0 + 0.20 * chipRim * (1.0 - chipM);
  // the cracks
  col = mix(col, crackCol, clamp(CM * 0.96, 0.0, 1.0));
  // plaster revealed by a fingertip or a feather — cleaner and a little brighter
  col = mix(col, vec3(0.955, 0.925, 0.860) * (0.93 + 0.12 * micro), Wipe * 0.55);

  // thin amber film
  col *= mix(vec3(1.0), vec3(0.88, 0.765, 0.555), 0.86 * thin);
  // brown tar
  float htar = ss(0.36, 0.72, fbm3(p * 3.3 + 4.0));
  vec3 tc = mix(vec3(0.520, 0.330, 0.140), vec3(0.305, 0.190, 0.086), htar);
  tc *= 0.76 + 0.46 * grain;
  col = mix(col, tc, tarL * 0.93);
  // velvet carbon black
  vec3 cc = mix(vec3(0.095, 0.078, 0.066), vec3(0.038, 0.032, 0.030), ss(0.80, 1.85, Sg));
  cc *= 0.78 + 0.50 * grain * (0.55 + 0.55 * micro);
  col = mix(col, cc, coreL);

  // ====================================================================== finish
  float vg = smoothstep(0.0, 0.60, min(min(vUv.x, 1.0 - vUv.x) * 1.7, min(vUv.y, 1.0 - vUv.y) * 1.7));
  col *= 0.86 + 0.16 * vg;
  col += (h21(floor(gl_FragCoord.xy * vec2(0.7, 0.7))) - 0.5) * 0.012;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
      `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 66 wall painting */
// The side walls of room LXXII are painted in the shader itself: a still night water surface with seven vortices beneath it.
// The 5.4-unit wall height is the full depth of the 1800 × 2400 plate (444 px per unit): the top of the wall is the silvered
// surface and the bottom the black-blue abyss. Seven very slow plane waves (the same components as the plate) ripple the
// surface; where their slopes fold refracted rays (the Jacobian determinant of p − C∇h approaching zero) a fine net of
// light (caustics) settles in the top of the water and sinks away below. Seven vortices turn at their own depths — a small
// bright eddy just under the surface, a great mid-water vortex, a tiny corner vortex, a small left eddy, the large slow deep
// rotation with a warm pearl in its core, a lower companion and a soft abyssal vortex — each unspooling log-spiral threads
// (φ = arms·θ/2π + k·ln(r/core)/2π) through an envelope that darkens its eye and fades at its rim, refracted by the ripple
// slope, and softly blurred in proportion to its depth. Six overlapping pairs beat into thin interference fringes
// (0.5 + 0.5·cos 2π(φi − φj))^7. Sparse glints glimmer on the surface's first 190 px and tiny specks glint only where there
// is light. Cool dark corners and film grain close the picture.

function stillWaterWallMaterial() {
  // room 66 — rotation beneath still water: seven log-spiral vortices, phase interference, caustic net, glints, specks, warm pearl.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
precision highp float;
uniform float uW; uniform float uH; varying vec2 vUv;

float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float ss(float a, float b, float x){ return smoothstep(a, b, x); }
float gs(float t, float s){ t = t / s; return exp(-t * t); }

const float PI = 3.14159265;
const float TAU = 6.2831853;
// one world unit = 444 artwork pixels of the 1800 x 2400 plate: the 5.4-unit wall height is the full depth of the sheet,
// from the silvered surface at the top to the black-blue abyss at the bottom.
const float PXU = 444.4444;

// one very slow ripple of the surface: height h = A cos(kx x + ky y + ph), gradient (hx, hy) and Hessian (hxx, hxy, hyy)
void addW(float A, float kx, float ky, float ph, vec2 p, inout vec3 g, inout vec3 hh){
  float th = kx * p.x + ky * p.y + ph;
  float s = sin(th), c = cos(th);
  g += vec3(-A * kx * s, -A * ky * s, A * c);
  hh += vec3(-A * kx * kx * c, -A * kx * ky * c, -A * ky * ky * c);
}

// a vortices' log-spiral phase and its envelope (see the plate: phi = arms*theta/2pi + k*ln(r/core)/2pi)
float vPhi(vec2 p, vec2 c, float arms, float k, float core){
  vec2 q = p - c;
  float rr = max(length(q), core * 0.02);
  float th = atan(q.y, q.x);
  float warp = 0.20 * (vn(q * 2.1 + c * 4.7) - 0.5);       // the slow warp that leans the spiral a little
  return arms * th / TAU + k * log(rr / core) / TAU + warp;
}
float vAmp(vec2 p, vec2 c, float R, float core){
  float rr = length(p - c);
  float env = ss(0.5 * core, 2.0 * core, rr) / (1.0 + pow(rr / (0.88 * R), 2.4));
  float thin = 0.25 + 0.75 * exp(-pow(rr / (0.90 * R), 1.8));
  return env * thin;
}
vec2 vField(vec2 p, vec2 c, float arms, float k, float core, float R){
  return vec2(vPhi(p, c, arms, k, core), vAmp(p, c, R, core));
}
// threads: (0.5 + 0.5 cos 2pi phi)^sharp; deeper vortices are softer (a soft term mixed in for their blur)
float vThread(float phi, float amp, float sharp, float depth){
  float c = 0.5 + 0.5 * cos(TAU * phi);
  float hard = pow(c, sharp);
  float soft = pow(c, 4.0);
  return amp * ((1.0 - 0.35 * depth) * hard + 0.30 * depth * soft);
}
float vLight(vec2 f, float sharp, float depth){
  return vThread(f.x, f.y, sharp, depth) * (0.40 + 0.60 * (1.0 - 0.72 * depth));
}
// refraction through the surface ripples: the sample is shifted in proportion to the ripple's slope and the vortex's depth
vec2 vRef(vec2 p, vec2 grad, float d){ return p - grad * (0.085 * (0.22 + 1.05 * d)); }

void main(){
  vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
  float dy = 0.5 * uH - p.y;             // 0 at the surface (top of the wall) ... 5.4 at the abyss
  float dpx = dy * PXU;                  // the same distance in plate pixels below the surface
  float xpx = (p.x + 0.5 * uW) * PXU;

  // ---------------------------------------------------------------- the surface ripples: seven very slow waves
  vec3 g = vec3(0.0), hh = vec3(0.0);
  addW(0.01712, 6.730, 2.317, 0.7, p, g, hh);
  addW(0.01261, 10.218, 1.986, 2.1, p, g, hh);
  addW(0.00901, 13.014, 6.633, 4.0, p, g, hh);
  addW(0.00608, 20.043, 1.050, 1.3, p, g, hh);
  addW(0.00473, 23.842, 16.083, 5.2, p, g, hh);
  addW(0.00518, 4.480, -7.169, 3.1, p, g, hh);
  addW(0.00405, 3.653, 11.243, 0.4, p, g, hh);
  vec2 grad = g.xy;

  // the net of light: where the ripples fold their refracted rays (the Jacobian determinant of p - C grad h approaches zero)
  float C = 0.597;
  float det = (1.0 - C * hh.x) * (1.0 - C * hh.z) - (C * hh.y) * (C * hh.y);
  float dens = 1.0 / max(abs(det), 0.10);
  float att = (0.012 + 0.988 * exp(-pow(dpx / 400.0, 2.0))) * ss(1080.0, 820.0, dpx);
  float net = pow(clamp((dens - 1.30) * 0.86, 0.0, 2.4), 1.30);
  float glow = clamp((dens - 0.62) * 0.5, 0.0, 1.6);
  float caus = net * att;

  // ---------------------------------------------------------------- the deep water
  vec3 col = mix(vec3(0.090, 0.200, 0.255), vec3(0.030, 0.085, 0.118), ss(0.15, 1.9, dy));
  col = mix(col, vec3(0.010, 0.026, 0.040), ss(1.9, 5.3, dy));
  // the far surface brushed by the sky: a silvered band at the very top
  float surf = ss(0.72, 0.0, dy);
  col += vec3(0.110, 0.165, 0.195) * surf * (0.55 + 0.45 * vn(vec2(p.x * 0.9 + 2.0, dy * 2.4)));
  col += vec3(0.70, 0.91, 0.97) * (caus * 0.20 + glow * att * 0.030);

  // sparse near-horizontal glints on the surface's first 190 px
  float gph = dpx / 19.0 + 0.010 * xpx + 6.2 * vn(vec2(xpx / 320.0, dpx / 320.0)) + 1.1 * vn(vec2(xpx / 60.0, dpx / 60.0));
  float glint = pow(max(cos(gph), 0.0), 18.0) * ss(200.0, 30.0, dpx) * ss(0.42, 0.72, vn(vec2(xpx / 150.0, 7.3)));
  col += vec3(0.80, 0.91, 0.96) * glint * 0.26;

  // ---------------------------------------------------------------- the seven vortices
  vec2 c0 = vec2(-2.00, -1.25);   // the deep rotation (depth 0.86) - the large slow vortex, lower left, with the warm pearl
  vec2 c1 = vec2( 2.55,  0.95);   // the great mid-water vortex, upper right (depth 0.30)
  vec2 c2 = vec2(-3.55,  1.55);   // the small bright eddy just under the surface, upper left (depth 0.05)
  vec2 c3 = vec2( 1.70, -1.60);   // the lower companion (depth 0.62)
  vec2 c4 = vec2(-4.90,  0.05);   // the small left eddy in mid-water (depth 0.46)
  vec2 c5 = vec2( 4.05, -1.95);   // the abyssal vortex, lower right (depth 0.96)
  vec2 c6 = vec2( 4.40,  1.90);   // the tiny corner vortex, upper right (depth 0.12)

  vec2 f0 = vField(vRef(p, grad, 0.86), c0, 8.0, 40.0, 0.090, 2.55);
  vec2 f1 = vField(vRef(p, grad, 0.30), c1, 7.0, 32.0, 0.048, 1.65);
  vec2 f2 = vField(vRef(p, grad, 0.05), c2, 6.0, 23.0, 0.027, 0.92);
  vec2 f3 = vField(vRef(p, grad, 0.62), c3, 5.0, 21.0, 0.037, 1.28);
  vec2 f4 = vField(vRef(p, grad, 0.46), c4, 5.0, 20.0, 0.030, 0.82);
  vec2 f5 = vField(vRef(p, grad, 0.96), c5, 5.0, 28.0, 0.056, 1.32);
  vec2 f6 = vField(vRef(p, grad, 0.12), c6, 4.0, 15.4, 0.020, 0.56);

  float lit = 0.0;

  // 0 — the deep rotation, deep teal, the warm pearl in its core
  {
    vec2 q = p - c0; float rr = length(q);
    float L = vLight(f0, 18.0, 0.86) * (0.42 + 0.58 * vn(q * 3.1 + 11.0));
    col += vec3(0.235, 0.640, 0.740) * L * 1.65;
    lit += L;
    col += vec3(0.235, 0.640, 0.740) * 0.10 * exp(-pow(rr / (0.36 * 2.55), 2.0));
    float pearl = exp(-pow(rr / (1.40 * 0.090), 2.0));
    col += mix(vec3(0.235, 0.640, 0.740), vec3(1.00, 0.83, 0.56), 0.80) * pearl * 1.25;
    col += vec3(1.00, 0.83, 0.56) * gs(rr, 0.30) * 0.22;
  }
  // 1 — the great mid-water vortex, upper right
  {
    vec2 q = p - c1; float rr = length(q);
    float L = vLight(f1, 22.0, 0.30) * (0.42 + 0.58 * vn(q * 3.1 + 21.0));
    col += vec3(0.430, 0.810, 0.870) * L * 1.55;
    lit += L;
    col += vec3(0.430, 0.810, 0.870) * 0.082 * exp(-pow(rr / (0.34 * 1.65), 2.0));
    float pearl = exp(-pow(rr / (1.40 * 0.048), 2.0));
    col += mix(vec3(0.430, 0.810, 0.870), vec3(0.95, 0.99, 1.00), 0.70) * pearl * 1.05;
  }
  // 2 — the small bright eddy just under the surface, upper left
  {
    vec2 q = p - c2; float rr = length(q);
    float L = vLight(f2, 24.0, 0.05) * (0.45 + 0.55 * vn(q * 3.1 + 31.0));
    col += vec3(0.760, 0.950, 0.970) * L * 1.60;
    lit += L * 1.15;
    col += vec3(0.760, 0.950, 0.970) * 0.07 * exp(-pow(rr / (0.34 * 0.92), 2.0));
    float pearl = exp(-pow(rr / (1.40 * 0.027), 2.0));
    col += vec3(0.95, 0.99, 1.00) * pearl * 0.95;
  }
  // 3 — the lower companion
  {
    vec2 q = p - c3; float rr = length(q);
    float L = vLight(f3, 20.0, 0.62) * (0.42 + 0.58 * vn(q * 3.1 + 41.0));
    col += vec3(0.300, 0.690, 0.780) * L * 1.55;
    lit += L;
    col += vec3(0.300, 0.690, 0.780) * 0.082 * exp(-pow(rr / (0.34 * 1.28), 2.0));
    float pearl = exp(-pow(rr / (1.40 * 0.037), 2.0));
    col += vec3(0.86, 0.96, 1.00) * pearl * 0.98;
  }
  // 4 — the small left eddy in mid-water
  {
    vec2 q = p - c4; float rr = length(q);
    float L = vLight(f4, 21.0, 0.46) * (0.42 + 0.58 * vn(q * 3.1 + 51.0));
    col += vec3(0.380, 0.740, 0.830) * L * 1.55;
    lit += L;
    col += vec3(0.380, 0.740, 0.830) * 0.075 * exp(-pow(rr / (0.34 * 0.82), 2.0));
    float pearl = exp(-pow(rr / (1.40 * 0.030), 2.0));
    col += vec3(0.90, 0.98, 1.00) * pearl * 0.92;
  }
  // 5 — the abyssal vortex, lower right, soft and blue, barely there
  {
    vec2 q = p - c5; float rr = length(q);
    float L = vLight(f5, 14.0, 0.96) * (0.42 + 0.58 * vn(q * 3.1 + 61.0));
    col += vec3(0.165, 0.400, 0.560) * L * 1.55;
    lit += L * 0.7;
    col += vec3(0.165, 0.400, 0.560) * 0.085 * exp(-pow(rr / (0.36 * 1.32), 2.0));
    float pearl = exp(-pow(rr / (1.50 * 0.056), 2.0));
    col += vec3(0.62, 0.80, 0.95) * pearl * 0.80;
  }
  // 6 — the tiny corner vortex, upper right
  {
    vec2 q = p - c6; float rr = length(q);
    float L = vLight(f6, 24.0, 0.12) * (0.45 + 0.55 * vn(q * 3.1 + 71.0));
    col += vec3(0.640, 0.890, 0.930) * L * 1.55;
    lit += L;
    float pearl = exp(-pow(rr / (1.40 * 0.020), 2.0));
    col += vec3(0.93, 0.98, 1.00) * pearl * 0.85;
  }

  // ---------------------------------------------------------------- phase interference: six overlapping pairs
  // where the phases of two spirals slip past each other a fine (0.5 + 0.5 cos 2pi (phi_i - phi_j))^7 moire settles
  vec3 ic = vec3(0.0);
  float w;
  w = pow(0.5 + 0.5 * cos(TAU * (f0.x - f2.x)), 7.0) * sqrt(max(f0.y * f2.y, 0.0)); ic += vec3(0.50, 0.795, 0.855) * w;
  w = pow(0.5 + 0.5 * cos(TAU * (f0.x - f4.x)), 7.0) * sqrt(max(f0.y * f4.y, 0.0)); ic += vec3(0.31, 0.690, 0.785) * w;
  w = pow(0.5 + 0.5 * cos(TAU * (f0.x - f3.x)), 7.0) * sqrt(max(f0.y * f3.y, 0.0)); ic += vec3(0.27, 0.665, 0.760) * w;
  w = pow(0.5 + 0.5 * cos(TAU * (f1.x - f3.x)), 7.0) * sqrt(max(f1.y * f3.y, 0.0)); ic += vec3(0.365, 0.750, 0.825) * w;
  w = pow(0.5 + 0.5 * cos(TAU * (f1.x - f6.x)), 7.0) * sqrt(max(f1.y * f6.y, 0.0)); ic += vec3(0.535, 0.850, 0.900) * w;
  w = pow(0.5 + 0.5 * cos(TAU * (f3.x - f5.x)), 7.0) * sqrt(max(f3.y * f5.y, 0.0)); ic += vec3(0.233, 0.545, 0.670) * w;
  col += ic * 1.45;
  lit += dot(ic, vec3(0.3333)) * 2.2;

  // ---------------------------------------------------------------- drifting specks: only where there is light
  float sp = 0.0;
  for (int L = 0; L < 2; L++) {
    float gg = (L == 0) ? 30.0 : 54.0;
    vec2 gp = p * gg;
    vec2 ci = floor(gp); vec2 cf = fract(gp) - 0.5;
    float hh2 = h21(ci + float(L) * 17.3 + 4.2);
    vec2 off = (vec2(h21(ci + 3.1), h21(ci + 7.7)) - 0.5) * 0.62;
    float d = length(cf - off);
    float rad = (L == 0) ? (0.085 + 0.06 * h21(ci + 1.3)) : (0.055 + 0.04 * h21(ci + 5.9));
    float grain = (1.0 - ss(rad, rad + 0.03, d)) * step((L == 0) ? 0.55 : 0.68, hh2);
    sp += grain * ((L == 0) ? 1.0 : 0.6) * (0.45 + 0.55 * h21(ci + 9.1));
  }
  float deepDim = 1.0 - 0.50 * ss(1.4, 5.2, dy);
  col += vec3(0.78, 0.92, 1.00) * sp * clamp(lit * 2.4 + caus * 1.2 + 0.08, 0.0, 1.0) * deepDim * 0.95;

  // ---------------------------------------------------------------- cool dark corners and film grain
  float vg = smoothstep(0.0, 0.55, min(min(vUv.x, 1.0 - vUv.x) * 3.2, min(vUv.y, 1.0 - vUv.y) * 1.6));
  col *= 0.80 + 0.22 * vg;
  col = mix(col, col * vec3(0.72, 0.80, 0.96), (1.0 - vg) * 0.30);
  col += (h21(floor(gl_FragCoord.xy * vec2(0.7, 0.7))) - 0.5) * 0.012;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
      `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 67 wall painting */
// The side walls of room LXXIII are painted in the shader itself: a pleated veil of light against deep indigo.
// The 12.2 x 5.4-unit wall is worked in 1807 x 800 working pixels (1 unit = 148 wp). The pleat axis leans 9.2° off
// vertical (TH 0.160), the pitch opens 22 → 27 wp from top to bottom with a quadratic tightening to the right, and every
// fold has its own life. About two-fifths down runs the unfolded band: the pleat height sinks by 90%, the pitch widens
// by 62% and a calm warm light rests along the band's axis, crossed by a fine 27 wp (9 wp) grain. A champagne key
// light from the upper left (with a raking diagonal shaft) wakes the ridges; a lamp behind the veil bleeds amber
// through the valleys; a thin film between the two faces of each fold interferes (Airy, 0.855 · 1.000 · 1.205) in
// gold, rose and pale teal; a second grating 2.6° off and 0.8x pitch beats against the first in lozenges of moiré.
// At the right the hem rises and falls in a slow curve, light spills past it (a soft pool and the shadow of the great
// pleats), and eighteen beams in seven clusters fan out into the dark; tiny golden motes glint only where there is
// light. ACES, saturation 1.16, gamma, S-curve, vignette and film grain close the picture.

function unfoldedPleatsWallMaterial() {
  // room 67 — unfolded pleats of light: accordion pleats, unfolded band, thin-film interference, moire, hem and 18 beams.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
precision highp float;
uniform float uW; uniform float uH; varying vec2 vUv;

float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float ss(float a, float b, float x){ return smoothstep(a, b, x); }
float gs(float t, float s){ t = t / s; return exp(-t * t); }
// fbm as in the plate generator: octaves of value noise, each octave with a fixed offset and half the cell
float fb2(vec2 q, float c){ return (vn(q / c) + 0.5 * vn((q + vec2(37.7, 21.3)) / (c * 0.5))) / 1.5; }
float fb3(vec2 q, float c){ return (vn(q / c) + 0.5 * vn((q + vec2(37.7, 21.3)) / (c * 0.5)) + 0.25 * vn((q + vec2(75.4, 42.6)) / (c * 0.25))) / 1.75; }
float aces(float x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 aces3(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

const float PI = 3.14159265;
const float TAU = 6.2831853;
// working pixels: the wall is 12.2 x 5.4 units = 1807 x 800 wp (1 unit = 148.15 wp). The still plate's pleat pitch,
// line widths and light radii are kept (three times coarser than the plate in true scale), the vertical layout is
// re-fitted to the wall: the unfolded band runs about two-fifths of the way down, at Y ~ 343 wp.
const float TH = 0.160;
const float TH2 = 0.045;
const float KF = 4.2;

// one blade of light spilling past the hem: direction ang (rad, from +x, downward positive), length L, start width w0,
// brightness br, bend (rad)
float blade(vec2 d, float ang, float L, float w0, float br, float bend){
  float ca = cos(ang), sa = sin(ang);
  float s = d.x * ca + d.y * sa;
  float n = -d.x * sa + d.y * ca;
  float sc = max(s, 0.0);
  n += tan(bend) * sc * sc / max(L, 1.0) * 0.9;
  float wd = w0 + 0.032 * sc;
  float env = exp(-(n / wd) * (n / wd)) * exp(-sc / (0.46 * L)) * ss(0.0, 26.0, s) * (1.0 - ss(L * 0.72, L, s));
  float aura = exp(-(n / (wd * 3.2 + 3.0)) * (n / (wd * 3.2 + 3.0))) * exp(-sc / (0.46 * L)) * ss(0.0, 26.0, s) * (1.0 - ss(L * 0.72, L, s));
  return br * (env + 0.55 * aura);
}

void main(){
  vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
  float X = (p.x + 0.5 * uW) * 148.0;          // 0 .. 1807 wp across the wall
  float Y = (0.5 * uH - p.y) * 148.0;          // 0 at the top of the wall .. 800 wp at the bottom
  float CT = cos(TH), ST = sin(TH);
  float a = X * CT + Y * ST;
  float b = -X * ST + Y * CT;

  // ================================================================ the unfolded band E
  float yc = 343.0 - 0.070 * (X - 900.0) + 9.33 * sin(X / 275.0 + 0.8) + 32.0 * (fb2(vec2(X * 0.5, 37.0), 470.0) - 0.5);
  float wb = max(56.0 + 16.0 * sin(X / 330.0 + 2.2) + 26.0 * (fb2(vec2(X * 0.5, 5.5), 520.0) - 0.5), 26.0);
  float Gx = 0.42 + 0.58 * exp(-pow((X - 860.0) / 640.0, 2.0));
  float dband = abs(Y - yc) / wb;
  float E = clamp((1.0 - ss(0.16, 1.0, dband)) * Gx, 0.0, 1.0);

  // ================================================================ the pleat phase field
  float P = (22.0 + 27.0 * pow(clamp(Y / 800.0, 0.0, 1.0), 0.95)) * (1.0 + 0.085 * sin(Y / 143.0 + 0.8));
  float Pb = P;
  P = P * (1.0 + 0.62 * E);
  vec2 W = vec2(X, Y);
  float w1 = 210.0 * (fb3(W * 0.42, 206.7) - 0.5);
  float w2 = 14.0 * (fb2(W * 0.90, 50.0) - 0.5);
  float w3 = 5.0 * sin(b / 50.0 + 6.0 * (fb2(W * 0.30, 133.3) - 0.5));
  float q = (a + w1 + w2 + w3) / P + KF * pow(a / 2000.0, 2.0);
  float fr = q - floor(q);
  float tri = 1.0 - abs(2.0 * fr - 1.0);
  float T = 0.80 * (2.0 * tri - 1.0) + 0.20 * sin(TAU * q);
  float dT = (fr < 0.5 ? 3.2 : -3.2) + 1.2566 * cos(TAU * q);

  // fold existence: every fold has its own life
  float exist = vn(vec2(floor(q) * 7.31 + 3.1, b * 0.0066));
  float foldvis = 0.28 + 0.72 * ss(0.30, 0.62, exist);
  float amp = 9.5 * (0.78 + 0.44 * fb2(W * 0.33, 206.7))
            * (0.80 + 0.20 * sin(b / 83.3 + 0.6))
            * (0.88 + 0.12 * sin(b / 29.3 + 1.9 + 4.0 * (fb2(W * 0.5, 100.0) - 0.5)))
            * (0.60 + 0.40 * foldvis) * (1.0 - 0.90 * E);

  float gx = dT * (amp / P) * CT;
  float gy = dT * (amp / P) * ST;
  float slope_abs = sqrt(gx * gx + gy * gy);
  float inv = 1.0 / sqrt(1.0 + gx * gx + gy * gy);
  vec3 nrm = vec3(-gx * inv, -gy * inv, inv);
  float diff = clamp(dot(nrm, vec3(-0.699, -0.340, 0.629)), 0.0, 1.5);
  float hc = clamp(dot(nrm, vec3(-0.385, -0.187, 0.895)), 0.0, 1.0);
  float spec = pow(hc, 36.0);

  // analytic distances to the crease lines (wp)
  float op = 1.0 - 0.82 * E;
  float uc = abs(fr - 0.5) * P;
  float uv = min(fr, 1.0 - fr) * P;
  float Rc = exp(-pow(uc / 1.45, 2.0)) * op;
  float Rh = exp(-pow(uc / 6.5, 2.0)) * op;
  float Vc = exp(-pow(uv / 1.25, 2.0)) * op;
  float Vh = exp(-pow(uv / 5.5, 2.0)) * op;
  float sheen = exp(-uc / (0.32 * P)) * op;
  float vglow = exp(-uv / (0.32 * P)) * op;

  // ================================================================ light on the sheet
  float Id = 0.018
           + 0.92 * exp(-pow((X - 590.0) / 470.0, 2.0) - pow((Y - 213.0) / 200.0, 2.0))
           + 0.12 * (fb2(W * 0.40, 173.3) - 0.5) * 2.0 * exp(-pow((Y - 233.0) / 300.0, 2.0))
           + 0.16 * exp(-pow((X - 480.0) / 560.0, 2.0) - pow((Y - 600.0) / 140.0, 2.0));
  Id = Id * (0.42 + 0.58 * (1.0 - ss(350.0, 750.0, Y)));
  float n_sh = (X - 250.0) * 0.74 - (Y - 43.3) * 0.67;
  Id = Id * (0.80 + 0.42 * exp(-pow(n_sh / 71.7, 2.0)));
  Id = clamp(Id, 0.012, 1.05);
  float It = exp(-pow((X - 880.0) / 520.0, 2.0) - pow((Y - 337.0) / 127.0, 2.0))
           + 0.10 + 0.12 * (fb2(W * 0.35, 206.7) - 0.5) * 2.0;
  It = It * (0.40 + 0.60 * (1.0 - ss(467.0, 793.0, Y)));
  It = clamp(It, 0.03, 1.30);

  float lmod = (0.22 + 0.78 * clamp(slope_abs / 0.90, 0.0, 1.0)) * (0.55 + 0.45 * foldvis);
  float litgate = ss(0.22, 0.74, diff);

  // the second, ghostly grating a few degrees off, and its beat against the first
  float a2 = X * cos(TH2) + Y * sin(TH2);
  float w1b = 0.45 * 70.0 * (fb3(W * 0.42, 206.7) - 0.5) + 56.7 * (fb2(W * 0.31, 233.3) - 0.5);
  float q2 = (a2 + w1b) / (0.80 * Pb) + KF * pow(a2 / 2000.0, 2.0);
  float fr2 = q2 - floor(q2);
  float uc2 = abs(fr2 - 0.5) * (0.80 * Pb);
  float L2 = (exp(-pow(uc2 / 1.5, 2.0)) + 0.22 * exp(-pow(uc2 / 6.5, 2.0))) * (1.0 - E);
  float beat = 0.5 + 0.5 * cos(TAU * (q - q2));
  float gate = 0.74 + 0.26 * beat;

  const vec3 HI = vec3(1.000, 0.830, 0.580);
  const vec3 AMB = vec3(0.0060, 0.0095, 0.0300);
  const vec3 TRANS = vec3(1.000, 0.500, 0.200);
  const vec3 SPEC = vec3(1.000, 0.960, 0.890);
  const vec3 RIM = vec3(1.000, 0.880, 0.700);
  const vec3 MOTE = vec3(1.000, 0.880, 0.660);
  const vec3 BLADE = vec3(1.000, 0.820, 0.580);

  vec3 sheet = AMB * (0.45 + 0.55 * diff);
  sheet += HI * (Id * gate * (0.013 * diff * litgate + 0.036 * sheen * litgate + 0.72 * Rc * lmod + 0.095 * Rh * lmod));
  sheet += TRANS * (It * gate * (0.010 * vglow + 0.40 * Vc * lmod + 0.060 * Vh * lmod));
  sheet += SPEC * (spec * Id * 0.15);
  sheet += HI * (Id * 0.11 * L2 * (0.35 + 0.65 * Id));
  float bead = pow(vn(W * 1.7 / 11.3), 7.0);
  sheet += SPEC * (bead * Rc * Id * 1.5);

  // thin-film interference on the folds
  float film = 2.15 + 1.05 * (fb2(W * 0.42, 173.3) - 0.5) * 2.0 + 0.42 * (fb2(W * 0.95, 36.7) - 0.5) * 2.0;
  vec3 frc = 0.5 + 0.5 * cos(TAU * film * vec3(0.855, 1.000, 1.205));
  float fw = (0.75 * Rc + 0.25 * Vc) * (0.30 + 0.70 * clamp(Id + It * 0.6, 0.0, 1.0)) * op * 0.050;
  sheet += (frc - 0.5) * 2.0 * fw;
  sheet = max(sheet, 0.0);

  // the calm glow where the pleats lie unfolded
  float core = exp(-pow((Y - yc) / (0.42 * wb), 2.0));
  float glowTex = 0.55 + 0.45 * fb3(W * 0.45, 100.0);
  float strand = pow(0.5 + 0.5 * cos(TAU * (Y - yc + 3.33 * sin(X / 43.3 + 0.7)) / 9.0), 3.0);
  sheet += (0.60 * HI + 0.40 * TRANS) * (E * glowTex * (0.068 + 0.095 * core + 0.030 * strand * core));

  // ================================================================ the hem and the darkness beyond
  float xe = 1280.0 + 128.0 * sin(Y / 216.7 + 0.55) + 84.0 * (fb2(vec2(91.7, Y * 2.7), 520.0) - 0.5);
  float M = 1.0 - ss(xe - 16.0, xe + 12.0, X);
  float hem_lit = 0.30 + 0.70 * exp(-pow((Y - 307.0) / 240.0, 2.0));
  float rim = exp(-pow((X - (xe - 4.0)) / 2.6, 2.0)) * hem_lit;
  float rim_soft = exp(-pow((X - (xe - 4.0)) / 15.0, 2.0)) * hem_lit;

  float dc = ss(0.0, 1.0, Y / 800.0);
  vec3 bg = mix(vec3(0.0060, 0.0080, 0.0260), vec3(0.0015, 0.0020, 0.0075), ss(0.0, 0.55, dc));
  float halo = exp(-pow((X - 900.0) / 640.0, 2.0) - pow((Y - 340.0) / 157.0, 2.0));
  bg += vec3(0.085, 0.050, 0.032) * (halo * 0.80);
  bg += vec3(0.014, 0.016, 0.042) * (fb2(W * 0.30, 233.3) * 0.55);

  // the shadow of the great pleats, cast as light behind the veil
  float Pg = 2.55 * P;
  float qg = (a + 80.0 * (fb2(W * 0.35, 233.3) - 0.5) + 20.0 * (fb2(W * 0.8, 66.7) - 0.5)) / Pg + 0.42 * KF * pow(a / 2000.0, 2.0) + 0.31;
  float ghost = pow(0.5 + 0.5 * cos(TAU * qg), 2.6);
  float dist_out = max(X - xe, 0.0);
  float spill = exp(-dist_out / 213.0) * hem_lit * ss(-6.0, 40.0, X - xe);
  bg += BLADE * (ghost * spill * 0.012);
  bg += BLADE * (exp(-dist_out / 70.0) * hem_lit * ss(-10.0, 30.0, X - xe) * 0.065);
  float pool = exp(-pow((X - 1650.0) / 260.0, 2.0) - pow((Y - 393.0) / 143.0, 2.0));
  bg += vec3(0.045, 0.027, 0.016) * (pool * ss(0.0, 30.0, X - xe));

  vec3 img = bg;
  img += sheet * M;
  img += RIM * (rim * 0.30 + rim_soft * 0.045);

  // ================================================================ blades of light past the hem (7 clusters, 18 beams)
  // each cluster carries its own height falloff hl
  float bl = 0.0;
  { float xs = 1280.0 + 128.0 * sin(110.0 / 216.7 + 0.55); vec2 d = vec2(X - xs, Y - 110.0); float h = 0.35 + 0.65 * exp(-pow((110.0 - 317.0) / 233.0, 2.0));
    bl += h * (blade(d, radians(-10.0), 300.0, 2.4, 0.42, radians(-2.0)) + blade(d, radians(-3.0), 380.0, 2.8, 0.55, radians(-1.0))); }
  { float xs = 1280.0 + 128.0 * sin(213.3 / 216.7 + 0.55); vec2 d = vec2(X - xs, Y - 213.3); float h = 0.35 + 0.65 * exp(-pow((213.3 - 317.0) / 233.0, 2.0));
    bl += h * (blade(d, radians(4.0), 380.0, 2.8, 0.66, radians(1.5)) + blade(d, radians(12.0), 300.0, 2.4, 0.54, radians(2.5)) + blade(d, radians(20.0), 230.0, 2.0, 0.40, radians(3.0))); }
  { float xs = 1280.0 + 128.0 * sin(310.0 / 216.7 + 0.55); vec2 d = vec2(X - xs, Y - 310.0); float h = 0.35 + 0.65 * exp(-pow((310.0 - 317.0) / 233.0, 2.0));
    bl += h * (blade(d, radians(8.0), 430.0, 3.0, 0.84, radians(2.0)) + blade(d, radians(16.0), 360.0, 2.6, 0.72, radians(3.0)) + blade(d, radians(25.0), 280.0, 2.2, 0.56, radians(3.5)) + blade(d, radians(34.0), 200.0, 1.9, 0.40, radians(4.0))); }
  { float xs = 1280.0 + 128.0 * sin(403.3 / 216.7 + 0.55); vec2 d = vec2(X - xs, Y - 403.3); float h = 0.35 + 0.65 * exp(-pow((403.3 - 317.0) / 233.0, 2.0));
    bl += h * (blade(d, radians(12.0), 440.0, 3.0, 0.80, radians(2.0)) + blade(d, radians(22.0), 350.0, 2.5, 0.64, radians(3.0)) + blade(d, radians(31.0), 260.0, 2.1, 0.48, radians(3.5))); }
  { float xs = 1280.0 + 128.0 * sin(510.0 / 216.7 + 0.55); vec2 d = vec2(X - xs, Y - 510.0); float h = 0.35 + 0.65 * exp(-pow((510.0 - 317.0) / 233.0, 2.0));
    bl += h * (blade(d, radians(16.0), 400.0, 2.7, 0.60, radians(2.5)) + blade(d, radians(26.0), 300.0, 2.3, 0.46, radians(3.0)) + blade(d, radians(36.0), 210.0, 1.9, 0.34, radians(3.5))); }
  { float xs = 1280.0 + 128.0 * sin(616.7 / 216.7 + 0.55); vec2 d = vec2(X - xs, Y - 616.7); float h = 0.35 + 0.65 * exp(-pow((616.7 - 317.0) / 233.0, 2.0));
    bl += h * (blade(d, radians(20.0), 330.0, 2.4, 0.40, radians(2.0)) + blade(d, radians(31.0), 240.0, 2.0, 0.30, radians(3.0))); }
  { float xs = 1280.0 + 128.0 * sin(710.0 / 216.7 + 0.55); vec2 d = vec2(X - xs, Y - 710.0); float h = 0.35 + 0.65 * exp(-pow((710.0 - 317.0) / 233.0, 2.0));
    bl += h * (blade(d, radians(24.0), 230.0, 2.0, 0.26, radians(2.0))); }
  img += BLADE * (bl * 0.34);

  // ================================================================ golden motes, only where there is light
  float lit = dot(sheet, vec3(0.30, 0.59, 0.11)) * M + dot(bg, vec3(0.30, 0.59, 0.11)) + rim * 0.3;
  float sp = 0.0;
  for (int L = 0; L < 2; L++) {
    float gg = (L == 0) ? 40.0 : 70.0;
    vec2 gp = W * gg / 148.0 * 5.0;
    vec2 ci = floor(gp); vec2 cf = fract(gp) - 0.5;
    float hh2 = h21(ci + float(L) * 17.3 + 4.2);
    vec2 off = (vec2(h21(ci + 3.1), h21(ci + 7.7)) - 0.5) * 0.62;
    float d = length(cf - off);
    float rad = (L == 0) ? (0.085 + 0.06 * h21(ci + 1.3)) : (0.055 + 0.04 * h21(ci + 5.9));
    float grain = (1.0 - ss(rad, rad + 0.03, d)) * step((L == 0) ? 0.50 : 0.62, hh2);
    sp += grain * ((L == 0) ? 1.0 : 0.6) * (0.45 + 0.55 * h21(ci + 9.1));
  }
  float deepDim = 1.0 - 0.45 * ss(360.0, 790.0, Y);
  img += MOTE * sp * clamp(lit * 2.6, 0.0, 1.0) * deepDim * 0.70;

  // ================================================================ bloonless finish: ACES, saturation, gamma, S-curve, vignette, grain
  img = aces3(img * 1.08);
  float lum = img.r * 0.30 + img.g * 0.59 + img.b * 0.11;
  img = max(lum + (img - lum) * 1.16, 0.0);
  img = pow(clamp(img, 0.0, 1.0), vec3(1.0 / 2.2));
  img = img * img * (3.0 - 2.0 * img) * 0.46 + img * 0.54;
  float rv = sqrt(pow((X - 900.0) / (1807.0 * 0.72), 2.0) + pow((Y - 400.0) / (800.0 * 0.72), 2.0));
  img *= 1.0 - 0.52 * ss(0.50, 1.30, rv);
  img += (h21(floor(gl_FragCoord.xy * vec2(0.7, 0.7))) - 0.5) * 0.010;
  gl_FragColor = vec4(clamp(img, 0.0, 1.0), 1.0);
}
      `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 79 wall painting */
// The side walls of room LXXXV are painted by work 79's still plate re-rendered natively at the wall's
// 1807 x 800 px (assets/wall_79.jpg). The work's own generator was run with the wall viewport: the
// 1800 x 2400 plate scaled to 600 x 800 (1/3) and centred on the wall — x 603..1203, y 0..800, with the
// bands at BX0 640, BW_PX 526, BH 39, GAP 7, TOP 58 (15 bands: 15*39 + 14*7 = 683 px) — so the whole
// plate stands centred like a specimen at x 603..1203 of the 1807 x 800 wall (margins 603 left and right,
// none above or below). Everything is the work's own paint(): a dark #0A0908 ground with a faint fbm
// cloud (±22%); fifteen horizontal bands, generation I at the top and XV at the bottom, each the
// spectrogram of a 2.4 s record on a log axis 30–2,000 Hz (1,024-sample Hann window 64 ms, hop 16 (1 ms),
// nfft 4096, σ 2.6 px time smoothing, per-band maximum mapped from −55 dB to 0 then pressed by t^1.12);
// #0A0908 → deep bronze → bronze #C69D6B → ivory #ECE7DB → cold white (0.87, 0.945, 1.06); small bronze
// Roman numerals I–XV in the left margin (Liberation Serif 15 px); 83 faint bronze mode ticks below
// f_S = 252.99 Hz at the right edge of every band; glow σ 3.2 px × 0.42 and σ 16 px × 0.16, ACES 1.05,
// saturation 1.05, gamma 2.2, gentle S-curve 0.30, vignette 0.38, grain ±0.0075. Band I is the room's
// first answer to a synthetic voice (110 Hz, 45 harmonics, six vowels gliding through 1.6 s; generation 0);
// bands II–XV are the same sound played back into the room of three numbers (4.20 × 3.10 × 2.40 m,
// T₆₀ = 0.50 s) again and again, X_n = H^n·X₀, until band XV keeps one thin thread at 1,568.7 Hz. The
// material samples the image raw (the stored sRGB bytes straight to the canvas, toneMapped false).

function roomSaidWallMaterial(map) {
  // room 79 — what the room said instead: fifteen spectrogram bands on a dark plate, bronze to cold white.
  return new THREE.ShaderMaterial({
    uniforms: { uMap: { value: map } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform sampler2D uMap; varying vec2 vUv;
      void main(){
        gl_FragColor = vec4(texture2D(uMap, vUv).rgb, 1.0);
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 81 wall painting */
// The side walls of room LXXXVII are painted by work 81's still plate re-rendered natively at 1/3 scale:
// the work's own generator (build_page → boundary_surprisal → paint) was run with its pixel geometry set to
// the plate's 600 x 800 viewport — 40 columns × 13 px (x 40..560), 80 rows × 9 px (y 40..760), 1.4 px line
// cores, blur sigmas (halo 2.2 / 9.0, glow 8 / 30, edge fade 40, bloom 14) taken at 1/3 — and laid centred
// on the 1807 x 800 wall at x 603..1203, y 0..800. Inside the plate everything is the work's own paint():
// the page of the Library of Babel (seed 1941, grammar row j = 50), the 6,280 boundaries that shine only
// where two neighbouring symbols differ, the 5 × 5 code-distance colour ramp #0A0908 → #6A4B2E → #C69D6B
// → #ECE7DB, the ivory inner light #EDE4CF of the 40 grammar-row cells (alpha 0.18 · r × 2.5 with σ 8 and
// σ 30 halos at 1/3), ACES 1.05, gamma 2.2, S-curve 0.42/0.58, corner darkness 0.60, film grain ±0.009 and
// 1,100 dust motes. The wall ground is the work's own #0A0908 with a faint low-frequency cloud (±10%),
// tooth ±1.5%, a thin ivory–bronze halo and vignette 0.38; the plate's outermost 24 px are feathered into
// the ground. Wall mean luminance 0.0902, plate box 0.2055 vs the still plate's 0.1027 (the lattice is
// brighter on the wall because the 1.4 px lines keep their width at 1/3 scale). The material samples the
// image raw (stored sRGB bytes straight to the canvas, toneMapped false).

function roomPageWallMaterial(map) {
  // room 81 — the page where only one line makes sense: a bronze–ivory lattice of difference on a dark page,
  // one ivory row (j = 50) across it, centred on the wall.
  return new THREE.ShaderMaterial({
    uniforms: { uMap: { value: map } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform sampler2D uMap; varying vec2 vUv;
      void main(){
        gl_FragColor = vec4(texture2D(uMap, vUv).rgb, 1.0);
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 80 wall painting */
// The side walls of room LXXXVI are painted by work 80's still plate re-rendered natively at the wall's
// 1807 x 800 px (assets/wall_80.jpg). The work's own generator was run with its cached t* field
// (u, v, T at 8,000 steps, 540 x 720 cells) and its own paint() at scale 1/3: the 1800 x 2400 plate
// becomes 600 x 800 and stands centred on the wall at x 603..1203, y 0..800 (margins 603 left/right,
// none above/below), the same place the other rooms hang their plates. Inside the plate everything is
// the work's own paint(): colour ramp #0A0908 -> #2A1D14 -> #6A4B2E -> #C69D6B -> #ECE7DB -> #FFFDF5
// (p = clip(v/0.42), L = p^0.72), ±1.5% ground grain, eight contour lines of v (levels 0.10 -> 0.38,
// 1.2 px, +6% lightness), the amber rim (g > 0 and covered within the last 1,600 steps, sigma 9 + 32 px
// at 0.18x, colour (1.00, 0.62, 0.22) x 1.55), 40 px edge fade, bloom, ACES 1.05, gamma 2.2, S-curve
// 0.42/0.58, corner darkness 0.60, film grain ±0.009 and 1,200 dust motes. The wall ground is the
// work's own #0A0908 with a faint low-frequency cloud (±10%), tooth ±1.5%, a thin amber halo and
// vignette 0.38; the plate's outermost 24 px are feathered into the ground. Wall mean luminance 0.0599,
// plate box 0.1143 vs the still plate's 0.1112. The material samples the image raw (stored sRGB bytes
// straight to the canvas, toneMapped false).

function roomPatternWallMaterial(map) {
  // room 80 — where the pattern began itself: a coral medallion of reaction–diffusion ridges on a dark
  // plate, bronze through ivory to amber, centred on the wall.
  return new THREE.ShaderMaterial({
    uniforms: { uMap: { value: map } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform sampler2D uMap; varying vec2 vUv;
      void main(){
        gl_FragColor = vec4(texture2D(uMap, vUv).rgb, 1.0);
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 78 wall painting */
// The side walls of room LXXXIV are painted by work 78's still plate re-rendered natively at the wall's
// 1807 x 800 px (assets/wall_78.jpg). Instead of upscaling the 1800 x 2400 plate, the work's own generator
// was run with the wall viewport — SW 1807, SH 800, CELL 3 (3 px a cell -> the 256 x 256 plate becomes
// 768 x 768 px), PLATE_PX 768, X0 519, Y0 16 — so the plate sits centred like a specimen at x 519..1287,
// y 16..784 of the 1807 x 800 wall (margins 519 left and right, 16 above and below). Everything is the
// work's own code: a 256 x 256 Abelian sandpile (BTW) filled from empty with fixed seed 78092, at the
// instant t* it first becomes recurrent — the 145,348th grain, mean height <z> = 2.11815, 4,797 of 65,536
// sites empty (z = 0, 7.32%) flipped into cold white stars (0.760, 0.875, 1.000), z = 1 · 2 · 3 the three
// steps of darkness from deepest bronze to dimmed ivory, and the 14,967,398 topplings of the fill laid over
// the plate as a heavy amber exposure e = (topplings / 489)^2.7 that burns in the heart (centre 474 topples)
// and cools at the rim (corner 1) — with the rim fade, aura (70 px x 0.085), bloom (0.22+, 11 px x 0.42),
// ACES 1.08, saturation 1.12, vignette 0.55, grain ±0.0105 and 2,076 drifting motes. The material samples
// the image raw (the stored sRGB bytes straight to the canvas, toneMapped false).

function emptySiteWallMaterial(map) {
  // room 78 — where the empty site shines: a square plate thick with cold white stars, amber in the heart,
  // bronze at the corners.
  return new THREE.ShaderMaterial({
    uniforms: { uMap: { value: map } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform sampler2D uMap; varying vec2 vUv;
      void main(){
        gl_FragColor = vec4(texture2D(uMap, vUv).rgb, 1.0);
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 77 wall painting */
// The side walls of room LXXXIII are painted by work 77's still plate re-rendered natively at the wall's
// 1807 x 800 px (assets/wall_77.jpg). Instead of upscaling the 1800 x 2400 plate, the work's own generator
// was run with the wall viewport — SW 1807, SH 800, FOCAL 1368.73 and YOFF +6.77 (the plate's 3215 px focal
// scaled by 0.42573) — so the structure's plate bounding box (x 91.4..1708.6, y 370.3..2061.5 at
// 1800 x 2400) becomes a 688.4 x 720 px box at x 559.3..1247.7, y 40..760 of the 1807 x 800 wall. Everything
// is the work's own code: one elastic beam (x ∈ [−1.90, 1.90] at y = 2.00) with two pendulums A and B hung
// from it (pivots x = −0.70, +0.70; strings 4.80; bobs of radius 0.16), coupled through the beam's twist —
// θ̈_A + ω₀²θ_A + κ(θ_A − θ_B) = 0, θ̈_B + ω₀²θ_B + κ(θ_B − θ_A) = 0, ω₀ = 2π/6 rad/s, ω_a = ω₀ + 2π/T,
// κ = 0.5706914 (T = 14.0 s) — with the 42 s long exposure gathered into the gold fan of A and the azure fan
// of B (overlapping across 712.6 px), 41,664 grains of resonant powder on the beam, 2,198 dust motes, the
// night ground and the ACES / S-curve / vignette / grain finish. At the still instant t* = 1.75 s:
// θ_A = −0.21372 rad, θ_B = +0.11537 rad. The material samples the image raw (the stored sRGB bytes
// straight to the canvas, toneMapped false).

function twoPendulumsWallMaterial(map) {
  // room 77 — two pendulums on a shared beam: two bobs hanging from one elastic beam, coupled by its twist,
  // leaving gold and azure fans of long-exposure light in the dark.
  return new THREE.ShaderMaterial({
    uniforms: { uMap: { value: map } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform sampler2D uMap; varying vec2 vUv;
      void main(){
        gl_FragColor = vec4(texture2D(uMap, vUv).rgb, 1.0);
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 76 wall painting */
// The side walls of room LXXXII are painted by work 76's still plate re-rendered natively at the wall's
// 1807 x 800 px (assets/wall_76.jpg). Instead of upscaling the 1800 x 2400 plate, the work's own generator
// was run with the wall viewport — SW 1807, SH 800, FOCAL 968.14 and YOFF −6.44 (the plate's 2330 px focal
// scaled by 0.41551) — so the structure's plate bounding box (x 268.9..1531.1, y 318.1..2050.9 at
// 1800 x 2400) becomes a 524.5 x 720 px box at x 641.3..1165.7, y 40..760 of the 1807 x 800 wall. Everything
// is the work's own code: a closed resonant tube (radius 1, length 2.9) whose two ends y = +1.45 (membrane A)
// and y = −1.45 (membrane B) are closed by two circular membranes both ringing in the (3, 3) Bessel standing
// wave — three nodal diameters and two nodal circles (r = 0.49021, 0.74997) with 940,000 grains of sand on
// the nodal lines — coupled through the air column's pressure (p = P cos(πy/L), u = U sin(πy/L)), with 30
// wavefront rings on the near wall, the glass generator lines, 2,278 dust motes, the night ground and the
// ACES / S-curve / vignette / grain finish. At the still instant t* = 1.75 s: q_A = +0.8106, q_B = −0.3510.
// The material samples the image raw (the stored sRGB bytes straight to the canvas, toneMapped false).

function columnOfAirWallMaterial(map) {
  // room 76 — across the column of air: two circular membranes closing a resonant tube, coupled through the
  // pressure and flow of the air column between them.
  return new THREE.ShaderMaterial({
    uniforms: { uMap: { value: map } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform sampler2D uMap; varying vec2 vUv;
      void main(){
        gl_FragColor = vec4(texture2D(uMap, vUv).rgb, 1.0);
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 75 wall painting */
// The side walls of room LXXXI are painted by work 75's still plate re-rendered natively at the wall's
// 1807 x 800 px (assets/wall_75.jpg). Instead of upscaling the 1800 x 2400 plate, the work's own generator
// was run with the wall viewport — SW 1807, SH 800, FOCAL 1063.12 and YOFF 87.60 (the plate's 2330 px
// focal and 150 px lift scaled by 0.45627) — so the room cube's plate bounding box (x 63..1655, y 453..2031
// at 1800 x 2400) becomes a 726.5 x 720 px box at x 522..1248, y 40..760 of the 1807 x 800 wall. Everything
// is the work's own code: three taut strings along the axes — string X along x (mode 7, six nodes, tension
// 1), string Y along y (mode 5, four nodes, tension 1), string Z along z (mode 3, two nodes, tension 9),
// frequencies 7 : 5 : 9 — the three-dimensional Lissajous knot P(τ) = (−cos 9τ, −cos(7τ + 0.5004),
// −cos(5τ + 0.2145)) lit gold toward the viewer (z > 0) and azure away, the three 2D Lissajous shadows on
// the walls (back 9 × 7, left 7 × 5, floor 9 × 5), twelve nodal beads, 21 visible wall touch points, the
// room's edges, 1,592 motes, the night ground and the ACES / S-curve / vignette / grain finish.
// The material samples the image raw (the stored sRGB bytes straight to the canvas, toneMapped false).

function threeStringsWallMaterial(map) {
  // room 75 — knots of three strings: three standing-wave strings along the axes of a dark room corner and the
  // 3D Lissajous knot their centres draw, with its gold and azure shadows on the walls.
  return new THREE.ShaderMaterial({
    uniforms: { uMap: { value: map } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform sampler2D uMap; varying vec2 vUv;
      void main(){
        gl_FragColor = vec4(texture2D(uMap, vUv).rgb, 1.0);
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 74 wall painting */
// The side walls of room LXXX are painted by a shader from the field of work 74. Re-laid for the wide wall
// (1807 x 800 working pixels), the still plate (1800 x 2400 plate px) is laid by the union's bounding box —
// plate x 60..1740, y 330..2080 (1680 x 1750 plate px) — as a 748.8 x 780 px box at (529.1, 10) .. (1277.9, 790),
// so 1 wall px = 2.2436 plate px — with the night ground on either side. Two circular rings of radius 660 plate px:
// ring A centre (720, 990), Bessel mode (3, 2), zeta 9.7610231, N 0.43439; ring B centre (1080, 1420), mode (5, 2),
// zeta 12.3386042, N 0.37409; W = c1 psi_A + c2 psi_B, c1 = c2 = 1/sqrt 2 = 0.70711. psi = J_m(zeta r/R) cos(m theta)/N
// about each ring's own centre (theta from the line joining the centres, 50.06 deg) and J_m by its power series in the
// shader. The analytic gradient (in plate px) gives the distance to the nodal line d = |W| / |grad W| in plate px:
//   sand — core 1.15 exp(-(d/1.8)^2) capped 1.25 (35.7 grains per px of nodal line, half of work 73's 75.8, so the
//   line is narrower), halo 0.05 exp(-(d/6)^2) + 0.04 exp(-(d/16)^2), grain hash (0.55 + 0.9 h), 1.5 % sparkle, x0.85;
//   contour — nearest |W| = k * 0.115 (k = 1..8), exp(-(d_k/2.8)^2) * (0.46 + 0.07 (8 - k)) x0.42, gold on crests,
//   azure in troughs; glow 0.37 |W|^2.2; pearl peak 0.19 |W|^7; light powder: measured still-plate law
//   pf x 0.36 ~ 0.55 |W|^3.6, sparse specks with probability min(1, 4 x 0.55 |W|^3.6) x (0.5 + h), x0.36;
//   plate surface 0.0130 0.0170 0.0270 x tone (each ring its own edge 280 px and sheen at (-0.20, -0.20)R; in the
//   lens max + 0.45 min), 116 px fbm; two full circular rims lit from the upper left, 2 px x0.42 and inner 26 px x0.14;
//   outside — night ground 0.0038 0.0062 0.0155 -> 0.0012 0.0020 0.0055, 341 px cloud, spill x0.08 over 18 plate px;
//   pearl motes only where there is light; ACES x0.88, saturation 1.14, gamma 2.2, S-curve (0.46 . 0.54),
//   vignette 0.55, film grain +-0.010.
// Preview: plate area (union) mean luminance 0.241 (still plate union 0.241; mean RGB 0.223 0.244 0.274 against
// 0.220 0.244 0.287); whole wall 0.087.

function twoRingsWallMaterial() {
  // room 74 — where two resonant rings meet: two overlapping Bessel standing-wave plates, nodal sand lines, gold
  // crests and azure troughs, eight contours.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
precision highp float;
uniform float uW; uniform float uH; varying vec2 vUv;

float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float ss(float a, float b, float x){ return smoothstep(a, b, x); }
float fb3(vec2 q, float c){ return (vn(q / c) + 0.5 * vn((q + vec2(37.7, 21.3)) / (c * 0.5)) + 0.25 * vn((q + vec2(75.4, 42.6)) / (c * 0.25))) / 1.75; }
vec3 aces3(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

// Bessel J_m(x), integer order m (2..6), by its power series: sum_k (-1)^k (x/2)^(2k+m) / (k! (k+m)!)
float bes(float m, float x){
  float h = 0.5 * x;
  float term = 1.0;
  for (int i = 1; i <= 6; i++) { if (float(i) <= m) term *= h / float(i); }
  float s = term;
  for (int k = 1; k < 30; k++) {
    term = -term * h * h / (float(k) * (float(k) + m));
    s += term;
  }
  return s;
}

const vec3 GOLD = vec3(1.000, 0.680, 0.320);
const vec3 AZURE = vec3(0.240, 0.620, 1.000);
const vec3 PEARL = vec3(1.000, 0.950, 0.860);
const vec3 SANDC = vec3(1.000, 0.930, 0.780);
const vec3 HALOC = vec3(1.000, 0.860, 0.620);
const vec3 CONTW = vec3(1.000, 0.740, 0.440);
const vec3 CONTC = vec3(0.440, 0.740, 1.000);
const vec3 PLATEC = vec3(0.0130, 0.0170, 0.0270);
const vec3 GTOP = vec3(0.0038, 0.0062, 0.0155);
const vec3 GBOT = vec3(0.0012, 0.0020, 0.0055);

void main(){
  // Room LXXX — where two resonant rings meet, on its 1807 x 800 working pixels (left .. right, top .. bottom).
  // The still plate (1800 x 2400 plate px) is laid on the wall by the union's bounding box — plate x 60..1740,
  // y 330..2080 (1680 x 1750 plate px) — as a 748.8 x 780 px box at (529.1, 10)..(1277.9, 790):
  // 1 wall px = 2.2436 plate px (k = 0.44571 wall px per plate px). Ring A: centre (720, 990), radius 660 plate px,
  // Bessel mode (3, 2); ring B: centre (1080, 1420), radius 660, mode (5, 2). W = c1 psi_A + c2 psi_B with
  // c1 = c2 = 1/sqrt 2 = 0.70711. psi = J_m(zeta r/R) cos(m theta) / N about each ring's own centre, theta measured
  // from the line joining the centres (axis 50.06 deg); graded analytically: dpsi/dr = J_m'(zeta r/R) zeta/R cos/N,
  // dpsi/dtheta = -m J_m sin(m theta)/N. The gradient (in plate px) gives the distance to the nodal line
  // d = |W| / |grad W| in plate px, and the shader draws the plate's light law directly (no field maps are traced):
  //   sand — core 1.15 exp(-(d/1.8)^2) capped 1.25 (35.7 grains per px of nodal line, half of work 73's 75.8, so
  //   the line is narrower), halo 0.05 exp(-(d/6)^2) + 0.04 exp(-(d/16)^2), grain hash (0.55 + 0.9 h), 1.5 %
  //   sparkle, x0.85 in sand pearl (1.000, 0.930, 0.780);
  //   contour — nearest |W| = k * 0.115 (k = 1..8), exp(-(d_k/2.8)^2) * (0.46 + 0.07 (8 - k)) x0.42, gold
  //   (1.000, 0.740, 0.440) on crests, azure (0.440, 0.740, 1.000) in troughs;
  //   glow 0.37 |W|^2.2 (gold 1.000 0.680 0.320 / azure 0.240 0.620 1.000), pearl peak 0.19 |W|^7
  //   (1.000, 0.950, 0.860), light powder: measured still-plate law pf x 0.36 ~ 0.55 |W|^3.6, here per wall px as
  //   sparse specks with probability min(1, 4 x 0.55 |W|^3.6), brightness (0.55 |W|^3.6 / p) x (0.5 + h), x0.36;
  //   plate surface 0.0130 0.0170 0.0270 x tone (each ring its own edge 280 px and sheen at (-0.20, -0.20)R;
  //   in the lens max + 0.45 min), 116 px fbm; rims: two full circles, each lit from the upper left
  //   0.30 + 0.70 ((1 + cos(phi - 225 deg))/2)^1.5, 2 px line x0.42 and inner line at 26 px (1.4 px, x0.14);
  //   outside — night ground 0.0038 0.0062 0.0155 -> 0.0012 0.0020 0.0055, 341 px cloud, spill x0.08 over 18
  //   plate px; pearl motes only where there is light; ACES x0.88, saturation 1.14, gamma 2.2, S-curve
  //   (0.46 . 0.54), vignette 0.55, film grain +-0.010.
  // Preview: plate area (union) mean luminance 0.241 (still plate's union 0.241; mean RGB 0.223 0.244 0.274 against
  // 0.220 0.244 0.287); whole wall 0.087.
  float X = vUv.x * 1807.0;          // 0 .. 1807 wall px (left .. right)
  float Y = (1.0 - vUv.y) * 800.0;   // 0 .. 800 wall px (top .. bottom)
  float px = 60.0 + (X - 529.1) * 2.24358974;
  float py = 330.0 + (Y - 10.0) * 2.24358974;

  const float CAA = 0.64193666, SAA = 0.76675767;
  const float C1 = 0.70710678;

  // ---- ring A — (3, 2), zeta 9.7610231, N 0.43439
  float dxa = px - 720.0, dya = py - 990.0;
  float ra = sqrt(dxa * dxa + dya * dya);
  float psiA = 0.0, gxA = 0.0, gyA = 0.0;
  float mA = step(ra, 660.0);
  if (ra < 660.0) {
    float xa = 9.7610231 * (ra / 660.0);
    float fA = bes(3.0, xa) / 0.43439;
    float fpA = 0.5 * (bes(2.0, xa) - bes(4.0, xa)) * 0.01478943 / 0.43439;
    float dua = dxa * CAA + dya * SAA;
    float dva = -dxa * SAA + dya * CAA;
    float thA = atan(dva, dua);
    float csA = cos(3.0 * thA), snA = sin(3.0 * thA);
    psiA = fA * csA;
    float ddrA = fpA * csA;
    float ddtA = -3.0 * fA * snA;
    float rrA = max(ra, 1e-4);
    float cuA = dua / rrA, suA = dva / rrA;
    float guA = ddrA * cuA - ddtA * suA / rrA;
    float gvA = ddrA * suA + ddtA * cuA / rrA;
    gxA = guA * CAA - gvA * SAA;
    gyA = guA * SAA + gvA * CAA;
  }

  // ---- ring B — (5, 2), zeta 12.3386042, N 0.37409
  float dxb = px - 1080.0, dyb = py - 1420.0;
  float rb = sqrt(dxb * dxb + dyb * dyb);
  float psiB = 0.0, gxB = 0.0, gyB = 0.0;
  float mB = step(rb, 660.0);
  if (rb < 660.0) {
    float xb = 12.3386042 * (rb / 660.0);
    float fB = bes(5.0, xb) / 0.37409;
    float fpB = 0.5 * (bes(4.0, xb) - bes(6.0, xb)) * 0.01869485 / 0.37409;
    float dub = dxb * CAA + dyb * SAA;
    float dvb = -dxb * SAA + dyb * CAA;
    float thB = atan(dvb, dub);
    float csB = cos(5.0 * thB), snB = sin(5.0 * thB);
    psiB = fB * csB;
    float ddrB = fpB * csB;
    float ddtB = -5.0 * fB * snB;
    float rrB = max(rb, 1e-4);
    float cuB = dub / rrB, suB = dvb / rrB;
    float guB = ddrB * cuB - ddtB * suB / rrB;
    float gvB = ddrB * suB + ddtB * cuB / rrB;
    gxB = guB * CAA - gvB * SAA;
    gyB = guB * SAA + gvB * CAA;
  }

  float Wf = C1 * psiA + C1 * psiB;
  float gx = C1 * gxA + C1 * gxB;
  float gy = C1 * gyA + C1 * gyB;
  float gg = sqrt(gx * gx + gy * gy) + 1e-7;
  float A = abs(Wf);
  float pm = max(mA, mB);
  float dp = A / gg;                 // distance to the nodal line, plate px

  float fx = floor(X), fy = floor(Y);
  float rn1 = h12(vec2(fx, fy));
  float rn2 = h12(vec2(fx + 3.1, fy + 7.7));
  float rn3 = h12(vec2(fx + 17.3, fy + 5.9));
  float rn4 = h12(vec2(fx + 9.4, fy + 1.3));

  // sand settled on the nodal lines
  float sc = min(1.25, 1.15 * exp(-(dp / 1.8) * (dp / 1.8)));
  float shl = 0.05 * exp(-(dp / 6.0) * (dp / 6.0)) + 0.04 * exp(-(dp / 16.0) * (dp / 16.0));
  float sc_ = sc * (0.55 + 0.9 * rn1);
  if (rn3 > 0.985) sc_ += 0.10 * min(1.6, sc * 1.6);

  // amplitude contour hairline (nearest of the eight levels)
  float kk = floor(A / 0.115 + 0.5);
  float ctc = 0.0;
  if (kk >= 1.0 && kk <= 8.0) {
    float dl = abs(A - kk * 0.115) / gg;
    ctc = exp(-(dl / 2.8) * (dl / 2.8)) * (0.46 + 0.07 * (8.0 - kk));
  }

  // glow at crests and troughs, the pearl peak, the light powder
  float ag = max(min(A, 1.3), 1e-4);
  float warm = clamp(Wf, 0.0, 1.0);
  float cold = clamp(-Wf, 0.0, 1.0);
  float pw_ = 0.55 * pow(ag, 3.6);
  float pr_ = clamp(pw_ * 4.0, 0.0, 1.0);
  float pw = 0.0;
  if (rn2 < pr_) pw = (pw_ / max(pr_, 1e-6)) * (0.5 + rn4);

  // the two plates' own dark surfaces: each ring its edge falloff and its sheen from its own upper left, 116 px fbm
  float edA = 660.0 - ra, edB = 660.0 - rb;
  float snA = exp(-((dxa / 660.0 + 0.20) / 0.60) * ((dxa / 660.0 + 0.20) / 0.60) - ((dya / 660.0 + 0.20) / 0.45) * ((dya / 660.0 + 0.20) / 0.45));
  float snB = exp(-((dxb / 660.0 + 0.20) / 0.60) * ((dxb / 660.0 + 0.20) / 0.60) - ((dyb / 660.0 + 0.20) / 0.45) * ((dyb / 660.0 + 0.20) / 0.45));
  float toneA = mA * (0.42 + 0.58 * clamp(edA / 280.0, 0.0, 1.0)) * (0.55 + 1.0 * snA);
  float toneB = mB * (0.42 + 0.58 * clamp(edB / 280.0, 0.0, 1.0)) * (0.55 + 1.0 * snB);
  float tone = max(toneA, toneB) + 0.45 * min(toneA, toneB);
  float ptex = 0.78 + 0.44 * fb3(vec2(X, Y), 115.8857);

  vec3 plate = PLATEC * (tone * ptex);
  plate += GOLD * (pow(warm, 2.2) * 0.37) + AZURE * (pow(cold, 2.2) * 0.37);
  plate += PEARL * ((pow(warm, 7.0) + pow(cold, 7.0)) * 0.19);
  plate += (Wf >= 0.0) ? GOLD * (pw * 0.36) + CONTW * (ctc * warm * 0.42) : AZURE * (pw * 0.36) + CONTC * (ctc * cold * 0.42);
  plate += SANDC * (0.85 * sc_) + HALOC * shl;
  plate *= pm;

  // the rims — two full circles, each lit from the upper left (225 deg)
  float phiA = atan(dya, dxa), phiB = atan(dyb, dxb);
  float lwA = 0.30 + 0.70 * pow((1.0 + cos(phiA - 3.9269908)) / 2.0, 1.5);
  float lwB = 0.30 + 0.70 * pow((1.0 + cos(phiB - 3.9269908)) / 2.0, 1.5);
  float rimA = lwA * exp(-((ra - 660.0) / 2.0) * ((ra - 660.0) / 2.0)) * step(ra, 663.0);
  float rimB = lwB * exp(-((rb - 660.0) / 2.0) * ((rb - 660.0) / 2.0)) * step(rb, 663.0);
  float rim2A = lwA * exp(-((ra - 634.0) / 1.4) * ((ra - 634.0) / 1.4)) * step(ra, 660.0);
  float rim2B = lwB * exp(-((rb - 634.0) / 1.4) * ((rb - 634.0) / 1.4)) * step(rb, 660.0);
  plate += vec3(0.95, 0.97, 1.00) * (max(rimA, rimB) * 0.42) + vec3(0.75, 0.80, 0.92) * (max(rim2A, rim2B) * 0.14);

  // the dark outside the discs: night ground, a 341 px cloud
  float dcy = clamp(Y / 800.0, 0.0, 1.0);
  vec3 img = mix(GTOP, GBOT, dcy) * (0.70 + 0.60 * fb3(vec2(X, Y), 341.0));

  // the rings' spill onto the dark wall: sand + rim at the nearest rim, fading over 18 plate px
  float dmin = min(ra, rb);
  float dout = max(dmin - 660.0, 0.0);
  float lwNear = (ra < rb) ? lwA : lwB;
  vec3 spillCol = SANDC * (0.85 * 1.15 * 0.8) + vec3(0.95, 0.97, 1.00) * 0.42;
  float spf = 0.36 * 0.08 * exp(-dout / 18.0);
  img += plate + spillCol * (spf * (1.0 - pm));

  // motes of pearl, gathered only where there is light (two grid scales)
  float litm = clamp(dot(img, vec3(0.30, 0.59, 0.11)) * 1.4, 0.0, 1.0);
  float s2m = 0.0;
  for (int L = 0; L < 2; L++) {
    float cs = (L == 0) ? 46.0 : 67.0;
    vec2 gp = vec2(X, Y) / cs + float(L) * 17.3;
    vec2 ci = floor(gp); vec2 cf = fract(gp) - 0.5;
    float hh = h21(ci + float(L) * 17.3 + 4.2);
    vec2 off = (vec2(h21(ci + 3.1), h21(ci + 7.7)) - 0.5) * 0.62;
    float dd = length(cf - off);
    float rad = (L == 0) ? (0.034 + 0.022 * h21(ci + 1.3)) : (0.024 + 0.016 * h21(ci + 5.9));
    float grain = (1.0 - ss(rad, rad + 0.02, dd)) * step((L == 0) ? 0.58 : 0.72, hh);
    s2m += grain * ((L == 0) ? 1.0 : 0.6) * (0.45 + 0.55 * h21(ci + 9.1));
  }
  img += PEARL * (s2m * litm * 0.42);

  // finish: ACES (x0.88), saturation 1.14, gamma, S-curve, vignette 0.55, grain
  img = aces3(img * 0.88);
  float lum = dot(img, vec3(0.30, 0.59, 0.11));
  img = max(lum + (img - lum) * 1.14, 0.0);
  img = pow(clamp(img, 0.0, 1.0), vec3(1.0 / 2.2));
  img = img * img * (3.0 - 2.0 * img) * 0.46 + img * 0.54;
  float rv = sqrt(pow((X - 903.5) / (1807.0 * 0.72), 2.0) + pow((Y - 400.0) / (800.0 * 0.72), 2.0));
  img *= 1.0 - 0.55 * ss(0.50, 1.30, rv);
  img += (h12(floor(gl_FragCoord.xy * 0.7)) - 0.5) * 0.010;
  gl_FragColor = vec4(clamp(img, 0.0, 1.0), 1.0);
}
      `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 73 wall painting */
// The side walls of room LXXIX are painted by a shader from the field of work 73. Re-laid for the wide wall
// (1807 x 800 working pixels), the square resonance plate (1600 x 1600 plate px) is laid centred as a 780 x 780
// px square — (513.5, 10) to (1293.5, 790), so 1 wall px = 2.051 plate px — with the night ground on either
// side. On the plate the still plate's two standing waves overlap: W(u,v) = c1 sin(4 pi u) sin(2 pi v) +
// c2 sin(2 pi u) sin(3 pi v), c1 = cos 36 = 0.80902 (mode (4,2), m² + n² = 20), c2 = sin 36 = 0.58779 (mode
// (2,3), m² + n² = 13). The analytic gradient gives the distance to the nodal line d = |W| * 1600 / |grad W| in
// plate px, and the shader draws the plate's light law directly (no field maps are traced):
//   sand — core 1.15 exp(-(d/6.2)^2) capped 1.25, halo 0.15 exp(-(d/8)^2) + 0.08 exp(-(d/22)^2), grain hash
//   (0.55 + 0.9 h), 1.5 % sparkle, x0.85 in sand pearl (1.000, 0.930, 0.780);
//   contour — nearest |W| = k * 0.115 (k = 1..7), exp(-(d_k/2.8)^2) * (0.46 + 0.07 (7 - k)) x0.20, gold
//   (1.000, 0.740, 0.440) on crests, azure (0.440, 0.740, 1.000) in troughs;
//   glow 0.30 |W|^2.2 (gold 1.000 0.680 0.320 / azure 0.240 0.620 1.000), pearl peak 0.18 |W|^7
//   (1.000, 0.950, 0.860), light powder 0.12 |W|^2.6 per wall px at brightness 0.30 (0.55 + 0.45 h);
//   plate surface 0.0130 0.0170 0.0270 x tone (edge 280 px, sheen at (0.30, 0.20), 130 px fbm), rim 2 px lines
//   (top 1.00 left 0.68 right 0.40 bottom 0.32, x0.42) and inner line at 26 px (1.4 px, x0.14);
//   outside — night ground 0.0038 0.0062 0.0155 -> 0.0012 0.0020 0.0055, 341 px cloud, spill x0.10 over 60
//   plate px; pearl motes only where there is light; ACES x0.685, saturation 1.14, gamma 2.2, S-curve
//   (0.46 . 0.54), vignette 0.55, film grain +-0.010.
// Preview: plate area mean luminance 0.287 (plate's own plate area 0.291; mean RGB 0.273 0.291 0.309 against
// 0.266 0.297 0.334); whole wall 0.133 (plate whole 0.185).

function standingWaveWallMaterial() {
  // room 73 — standing waves on a breathing plate: nodal sand lines, gold crests and azure troughs, contours.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
precision highp float;
uniform float uW; uniform float uH; varying vec2 vUv;

float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float ss(float a, float b, float x){ return smoothstep(a, b, x); }
float fb3(vec2 q, float c){ return (vn(q / c) + 0.5 * vn((q + vec2(37.7, 21.3)) / (c * 0.5)) + 0.25 * vn((q + vec2(75.4, 42.6)) / (c * 0.25))) / 1.75; }
vec3 aces3(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

const vec3 GOLD = vec3(1.000, 0.680, 0.320);
const vec3 AZURE = vec3(0.240, 0.620, 1.000);
const vec3 PEARL = vec3(1.000, 0.950, 0.860);
const vec3 SANDC = vec3(1.000, 0.930, 0.780);
const vec3 HALOC = vec3(1.000, 0.860, 0.620);
const vec3 CONTW = vec3(1.000, 0.740, 0.440);
const vec3 CONTC = vec3(0.440, 0.740, 1.000);
const vec3 PLATEC = vec3(0.0130, 0.0170, 0.0270);
const vec3 GTOP = vec3(0.0038, 0.0062, 0.0155);
const vec3 GBOT = vec3(0.0012, 0.0020, 0.0055);

void main(){
  // Room LXXIX — standing waves on a breathing plate, on its 1807 x 800 working pixels (left .. right, top .. bottom).
  // The square resonance plate (1600 x 1600 plate px) is laid centred as a 780 x 780 px square: (513.5, 10) to
  // (1293.5, 790), so 1 wall px = 2.051 plate px. On it the still plate's two standing waves overlap:
  // W(u,v) = c1 sin(4 pi u) sin(2 pi v) + c2 sin(2 pi u) sin(3 pi v), c1 = cos 36 = 0.80902 (mode (4,2), m²+n² = 20),
  // c2 = sin 36 = 0.58779 (mode (2,3), m²+n² = 13). The analytic gradient (dW/du, dW/dv) gives the distance to the
  // nodal line d = |W| * 1600 / |grad W| in plate px. From it: the sand (Chladni grains) — core 1.15 exp(-(d/6.2)^2)
  // capped 1.25, halo 0.15 exp(-(d/8)^2) + 0.08 exp(-(d/22)^2), grain hash (0.55 + 0.9 h), 1.5 % sparkle, x0.85 in
  // sand pearl (1.000, 0.930, 0.780); the amplitude contour hairline at the nearest |W| = k * 0.115 (k = 1..7):
  // exp(-(d_k/2.8)^2) * (0.46 + 0.07 (7 - k)) x0.20, gold (1.000, 0.740, 0.440) on crests, azure (0.440, 0.740, 1.000)
  // in troughs; the glow 0.30 |W|^2.2 in gold (1.000, 0.680, 0.320) / azure (0.240, 0.620, 1.000); the pearl peak
  // 0.18 |W|^7 (1.000, 0.950, 0.860); the light powder 0.12 |W|^2.6 per wall px, brightness 0.30 (0.55 + 0.45 h);
  // the dark plate surface (0.0130, 0.0170, 0.0270) x tone (edge 280 px, sheen at (0.30, 0.20), 130 px fbm); the rim
  // at the four edges (2 px, weights top 1.00 left 0.68 right 0.40 bottom 0.32, x0.42) and at 26 px inset (1.4 px,
  // x0.14); outside the plate the night ground 0.0038 0.0062 0.0155 -> 0.0012 0.0020 0.0055 with a 341 px cloud and
  // the plate's spill (x0.10, 60 plate px); pearl motes only where there is light; then ACES x0.685, saturation 1.14,
  // gamma 2.2, S-curve (0.46 . 0.54), vignette 0.55 and film grain +-0.010.
  // Preview: plate area mean luminance 0.287 (plate's own plate area 0.291; mean RGB 0.273 0.291 0.309 against
  // 0.266 0.297 0.334); whole wall 0.133 (plate whole 0.185).
  float X = vUv.x * 1807.0;          // 0 .. 1807 wall px (left .. right)
  float Y = (1.0 - vUv.y) * 800.0;   // 0 .. 800 wall px (top .. bottom)
  float u = (X - 513.5) / 780.0;
  float v = (Y - 10.0) / 780.0;
  float pm = step(0.0, u) * step(u, 1.0) * step(0.0, v) * step(v, 1.0);
  float uc = clamp(u, 0.0, 1.0), vc = clamp(v, 0.0, 1.0);

  float A1 = 12.5663706, B1 = 6.2831853, A2 = 6.2831853, B2 = 9.4247780;
  float C1 = 0.8090170, C2 = 0.5877853;
  float s1 = sin(A1 * uc), s2 = sin(B1 * vc), s3 = sin(A2 * uc), s4 = sin(B2 * vc);
  float Wf = C1 * s1 * s2 + C2 * s3 * s4;
  float dWdu = C1 * A1 * cos(A1 * uc) * s2 + C2 * A2 * cos(A2 * uc) * s4;
  float dWdv = C1 * B1 * s1 * cos(B1 * vc) + C2 * B2 * s3 * cos(B2 * vc);
  float gg = sqrt(dWdu * dWdu + dWdv * dWdv) + 1e-7;
  float A = abs(Wf);
  float dp = A * 1600.0 / gg;        // distance to the nodal line, plate px

  float fx = floor(X), fy = floor(Y);
  float rn1 = h12(vec2(fx, fy));
  float rn2 = h12(vec2(fx + 3.1, fy + 7.7));
  float rn3 = h12(vec2(fx + 17.3, fy + 5.9));
  float rn4 = h12(vec2(fx + 9.4, fy + 1.3));

  // sand settled on the nodal line
  float sc = min(1.25, 1.15 * exp(-(dp / 6.2) * (dp / 6.2)));
  float shl = 0.15 * exp(-(dp / 8.0) * (dp / 8.0)) + 0.08 * exp(-(dp / 22.0) * (dp / 22.0));
  float sc_ = sc * (0.55 + 0.9 * rn1);
  if (rn3 > 0.985) sc_ += 0.10 * min(1.6, sc * 1.6);

  // amplitude contour hairline (nearest level of |W|)
  float kk = floor(A / 0.115 + 0.5);
  float ctc = 0.0;
  if (kk >= 1.0 && kk <= 7.0) {
    float dl = abs(A - kk * 0.115) * 1600.0 / gg;
    ctc = exp(-(dl / 2.8) * (dl / 2.8)) * (0.46 + 0.07 * (7.0 - kk));
  }

  // glow at crests and troughs, the pearl peak, the light powder
  float ag = max(min(A, 1.3), 1e-4);
  float gw_ = 0.30 * pow(ag, 2.2);
  float pk_ = 0.18 * pow(ag, 7.0);
  float pw = 0.0;
  if (rn2 < 0.12 * pow(ag, 2.6)) pw = (0.55 + 0.45 * rn4) * 0.30;

  // the plate's own dark surface: edge falloff, a soft sheen from the upper left, texture
  float ed = min(min(uc, 1.0 - uc), min(vc, 1.0 - vc)) * 1600.0;
  float sheen = exp(-((uc - 0.30) / 0.60) * ((uc - 0.30) / 0.60) - ((vc - 0.20) / 0.45) * ((vc - 0.20) / 0.45));
  float tex = 0.78 + 0.44 * fb3(vec2(uc * 1600.0, vc * 1600.0), 130.0);
  float tone = (0.42 + 0.58 * clamp(ed / 280.0, 0.0, 1.0)) * (0.55 + 1.0 * sheen) * tex;

  vec3 plate = PLATEC * tone + SANDC * (0.85 * sc_) + HALOC * shl;
  if (Wf >= 0.0) plate += GOLD * (gw_ + pw) + PEARL * pk_ + CONTW * (ctc * 0.20);
  else           plate += AZURE * (gw_ + pw) + PEARL * pk_ + CONTC * (ctc * 0.20);

  // the rim of the plate — four edges lit from the upper left, and the thin inner line at 26 px
  float dt_ = vc * 1600.0, db_ = (1.0 - vc) * 1600.0, dl_ = uc * 1600.0, dr_ = (1.0 - uc) * 1600.0;
  float rim = max(max(1.00 * exp(-(dt_ / 2.0) * (dt_ / 2.0)), 0.68 * exp(-(dl_ / 2.0) * (dl_ / 2.0))),
                  max(0.40 * exp(-(dr_ / 2.0) * (dr_ / 2.0)), 0.32 * exp(-(db_ / 2.0) * (db_ / 2.0))));
  float rim2 = max(max(1.00 * exp(-((dt_ - 26.0) / 1.4) * ((dt_ - 26.0) / 1.4)), 0.68 * exp(-((dl_ - 26.0) / 1.4) * ((dl_ - 26.0) / 1.4))),
                   max(0.40 * exp(-((dr_ - 26.0) / 1.4) * ((dr_ - 26.0) / 1.4)), 0.32 * exp(-((db_ - 26.0) / 1.4) * ((db_ - 26.0) / 1.4))));
  plate += vec3(0.95, 0.97, 1.00) * (rim * 0.42) + vec3(0.75, 0.80, 0.92) * (rim2 * 0.14);
  plate *= pm;

  // the dark outside the plate: night ground, a 341 px cloud, the plate's spill (60 plate px)
  float dcy = clamp(Y / 800.0, 0.0, 1.0);
  vec3 img = mix(GTOP, GBOT, dcy) * (0.70 + 0.60 * fb3(vec2(X, Y), 341.0));
  float dxo = max(max(513.5 - X, 0.0), X - 1293.5);
  float dyo = max(max(10.0 - Y, 0.0), Y - 790.0);
  float dout = sqrt(dxo * dxo + dyo * dyo) / 0.4875;
  float spill = (plate.r + plate.g + plate.b) * 0.36 * 0.10 * exp(-dout / 29.25);
  img += spill * (1.0 - pm);
  img += plate;

  // motes of pearl, gathered only where there is light (two grid scales)
  float litm = clamp(dot(img, vec3(0.30, 0.59, 0.11)) * 1.4, 0.0, 1.0);
  float s2m = 0.0;
  for (int L = 0; L < 2; L++) {
    float cs = (L == 0) ? 46.0 : 67.0;
    vec2 gp = vec2(X, Y) / cs + float(L) * 17.3;
    vec2 ci = floor(gp); vec2 cf = fract(gp) - 0.5;
    float hh = h21(ci + float(L) * 17.3 + 4.2);
    vec2 off = (vec2(h21(ci + 3.1), h21(ci + 7.7)) - 0.5) * 0.62;
    float dd = length(cf - off);
    float rad = (L == 0) ? (0.034 + 0.022 * h21(ci + 1.3)) : (0.024 + 0.016 * h21(ci + 5.9));
    float grain = (1.0 - ss(rad, rad + 0.02, dd)) * step((L == 0) ? 0.58 : 0.72, hh);
    s2m += grain * ((L == 0) ? 1.0 : 0.6) * (0.45 + 0.55 * h21(ci + 9.1));
  }
  img += PEARL * (s2m * litm * 0.42);

  // finish: ACES (x0.685), saturation 1.14, gamma, S-curve, vignette 0.55, grain
  img = aces3(img * 0.685);
  float lum = dot(img, vec3(0.30, 0.59, 0.11));
  img = max(lum + (img - lum) * 1.14, 0.0);
  img = pow(clamp(img, 0.0, 1.0), vec3(1.0 / 2.2));
  img = img * img * (3.0 - 2.0 * img) * 0.46 + img * 0.54;
  float rv = sqrt(pow((X - 903.5) / (1807.0 * 0.72), 2.0) + pow((Y - 400.0) / (800.0 * 0.72), 2.0));
  img *= 1.0 - 0.55 * ss(0.50, 1.30, rv);
  img += (h12(floor(gl_FragCoord.xy * 0.7)) - 0.5) * 0.010;
  gl_FragColor = vec4(clamp(img, 0.0, 1.0), 1.0);
}
      `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 72 wall painting */
// The side walls of room LXXVIII are painted by a shader from the field of work 72. Re-laid for the wide wall
// (1807 x 800 working pixels), two circular arcs stand facing each other in the dark: the left mirror with radius
// 1800 px, vertex (300, 400) — x = 300 + 1800 - sqrt(1800^2 - (y - 400)^2) — and the right mirror with radius
// 1200 px, vertex (1400, 450) — x = 1400 - 1200 + sqrt(1200^2 - (y - 450)^2) — 1.5 times more bent. Their waists
// sit 50 px apart across a lens-shaped cavity 1100 px wide: g1 = 1 - 1100/1800 = 0.389, g2 = 1 - 1100/1200 = 0.083,
// g1g2 = 0.032, a stable resonator; focal lengths 900 and 600 px. From just below the bottom edge, centred on
// (940, 860), 81 rays 170 px wide set out side by side at 14 deg above the horizon toward the left; each advances
// 2.0 px a step for 6000 steps, turns on an arc by d' = d - 2(d.n)n (normal of the left mirror (1, -dxL/dy), of the
// right (-1, dxR/dy), pointing into the cavity) and keeps 88% of its light at every reflection (0.88^b), stopping
// after 9 reflections — 81 x 9 = 729 impacts, as in the still plate. The entering beam fades in over its first
// 520 px. Light leaving the left mirror (odd b) is azure, leaving the right (even b > 0) gold, the entering beam
// pearl. Every sample is splatted bilinearly into three density plates and the total density, and into the complex
// amplitude e^{i(kL + pi b)} (k = 2pi/64 px). The plates are blurred at half the wall's pixel resolution
// (904 x 400) — core 1.1, halo 4 and 14 px (0.55, 2.0, 7.0 at half resolution), complex 7 px — and packed into
// three RGBA maps, and the impact energy along y (800 bins, blurred 12 px, 96th percentile, 0.30 + 0.70 E) into a
// 800 x 1 mirror map. The wall shader (warpedMirrorWallMaterial) turns them into light:
//   map 1 — R gold core dnG/nref (÷4.5), G gold halo 4 px (÷1.6), B gold halo 14 px (÷2.2), A azure core (÷4.5)
//   map 2 — R azure halo 4 px (÷1.6), G azure halo 14 px (÷2.2), B pearl core (÷1.3), A pearl halo 4 px (÷1.6)
//   map 3 — R all three together, core density (÷4.5), G interference min(|A|/aref, 1.5)^1.5 (÷1.5), B pearl halo 14 px (÷2.2)
// nref is the 97th percentile of the blurred total core density (1.572), aref the 99.5th percentile of |A| (1.530).
// Preview of the wall shader: mean luminance 0.170 (plate 0.143), mean RGB 0.169 · 0.168 · 0.186 (plate 0.140 · 0.141 · 0.177).

function warpedMirrorFieldTextures() {
  const W = 1807, H = 800, TW = 904, TH = 400, S = 0.5;
  const LMX = 300, LMY = 400, LMR = 1800, RMX = 1400, RMY = 450, RMR = 1200;
  const APX = 940, APY = 860, ANG = 14 * Math.PI / 180, BW = 170, NR = 81, MAXB = 9, DECAY = 0.88, FADE = 520;
  const LAMBDA = 64, K0 = 2 * Math.PI / LAMBDA, N1 = TW * TH;
  const dn = new Float32Array(N1), re = new Float32Array(N1), im = new Float32Array(N1);
  const dn0 = new Float32Array(N1), dnC = new Float32Array(N1), dnG = new Float32Array(N1);
  let rs = 72041229;
  const rnd = () => ((rs = (rs * 1664525 + 1013904223) >>> 0) / 4294967296);
  const rb = new Float32Array(NR);
  for (let r = 0; r < NR; r++) rb[r] = 0.55 + 0.45 * Math.pow(rnd(), 1.4);

  function xL(y) { const s = LMR * LMR - (y - LMY) * (y - LMY); return [LMX + LMR - Math.sqrt(Math.max(s, 0)), s > 0]; }
  function xR(y) { const s = RMR * RMR - (y - RMY) * (y - RMY); return [RMX - RMR + Math.sqrt(Math.max(s, 0)), s > 0]; }
  function dxL(y) { return (y - LMY) / Math.sqrt(Math.max(LMR * LMR - (y - LMY) * (y - LMY), 1e-9)); }
  function dxR(y) { return -(y - RMY) / Math.sqrt(Math.max(RMR * RMR - (y - RMY) * (y - RMY), 1e-9)); }

  function splat(x, y, w, ph, which) {
    const px = x * S - 0.5, py = y * S - 0.5;
    if (px < 0 || px >= TW - 1 || py < 0 || py >= TH - 1) return;
    const ix = px | 0, iy = py | 0, fx = px - ix, fy = py - iy, i00 = iy * TW + ix, i01 = i00 + TW;
    const w00 = (1 - fx) * (1 - fy) * w, w10 = fx * (1 - fy) * w, w01 = (1 - fx) * fy * w, w11 = fx * fy * w;
    dn[i00] += w00; dn[i00 + 1] += w10; dn[i01] += w01; dn[i01 + 1] += w11;
    const c = Math.cos(ph) * w, si = Math.sin(ph) * w, c00 = (1 - fx) * (1 - fy) * c, c10 = fx * (1 - fy) * c, c01 = (1 - fx) * fy * c, c11 = fx * fy * c;
    re[i00] += c00; re[i00 + 1] += c10; re[i01] += c01; re[i01 + 1] += c11;
    const s00 = (1 - fx) * (1 - fy) * si, s10 = fx * (1 - fy) * si, s01 = (1 - fx) * fy * si, s11 = fx * fy * si;
    im[i00] += s00; im[i00 + 1] += s10; im[i01] += s01; im[i01 + 1] += s11;
    const P = which === 0 ? dn0 : which === 1 ? dnC : dnG;
    P[i00] += w00; P[i00 + 1] += w10; P[i01] += w01; P[i01 + 1] += w11;
  }

  // trace the 81 rays; the impact energy along y for the glint of each mirror
  const EL = new Float32Array(H), ER = new Float32Array(H);
  const tx0 = -Math.cos(ANG), ty0 = -Math.sin(ANG), px = Math.sin(ANG), py = -Math.cos(ANG);
  for (let r = 0; r < NR; r++) {
    const off = -BW / 2 + BW * r / (NR - 1);
    let x = APX + px * off, y = APY + py * off, tx = tx0, ty = ty0, L = 0, b = 0;
    for (let s = 0; s < 6000; s++) {
      if (x < -200 || x > W + 200 || y < -200 || y > H + 200) {
        if (s > 30) break;
      }
      const fade = b === 0 ? (() => { const t = Math.min(1, Math.max(0, L / FADE)); return t * t * (3 - 2 * t); })() : 1;
      const w = rb[r] * Math.pow(DECAY, b) * fade;
      splat(x, y, w, K0 * L + Math.PI * (b & 1), b === 0 ? 0 : (b & 1) ? 1 : 2);
      x += 2.0 * tx; y += 2.0 * ty; L += 2.0;
      const xl = xL(y), xr = xR(y);
      let hit = false, isL = false;
      if (xl[1] && x <= xl[0] && y > -20 && y < H + 20) { hit = true; isL = true; }
      else if (xr[1] && x >= xr[0] && y > -20 && y < H + 20) { hit = true; isL = false; }
      if (hit) {
        let nx, ny;
        if (isL) { nx = 1; ny = -dxL(y); } else { nx = -1; ny = dxR(y); }
        const nn = Math.sqrt(nx * nx + ny * ny); nx /= nn; ny /= nn;
        const dot = tx * nx + ty * ny;
        tx -= 2 * dot * nx; ty -= 2 * dot * ny;
        x = isL ? xl[0] : xr[0];
        b += 1;
        const ww = rb[r] * Math.pow(DECAY, b - 1);
        const yy = Math.min(H - 1, Math.max(0, y | 0));
        if (isL) EL[yy] += ww; else ER[yy] += ww;
        if (b >= MAXB) break;
      }
    }
  }

  // separable gaussian blur on the half-resolution plate
  function blur(src, sigma) {
    const rad = Math.max(1, Math.ceil(sigma * 2.6));
    const ker = new Float32Array(2 * rad + 1);
    let sum = 0;
    for (let k = -rad; k <= rad; k++) { const v = Math.exp(-0.5 * k * k / (sigma * sigma)); ker[k + rad] = v; sum += v; }
    for (let k = 0; k < ker.length; k++) ker[k] /= sum;
    const tmp = new Float32Array(N1), out = new Float32Array(N1);
    for (let y = 0; y < TH; y++) {
      const row = y * TW;
      for (let x = 0; x < TW; x++) {
        let acc = 0; const k0 = Math.max(-rad, -x), k1 = Math.min(rad, TW - 1 - x);
        for (let k = k0; k <= k1; k++) acc += src[row + x + k] * ker[k + rad];
        tmp[row + x] = acc;
      }
    }
    for (let y = 0; y < TH; y++) {
      const k0 = Math.max(-rad, -y), k1 = Math.min(rad, TH - 1 - y);
      for (let x = 0; x < TW; x++) {
        let acc = 0;
        for (let k = k0; k <= k1; k++) acc += tmp[(y + k) * TW + x] * ker[k + rad];
        out[y * TW + x] = acc;
      }
    }
    return out;
  }
  function pct(arr, thr, p) {
    const v = [];
    for (let i = 0; i < arr.length; i++) if (arr[i] > thr) v.push(arr[i]);
    if (!v.length) return 1;
    v.sort((a, b) => a - b);
    return v[Math.min(v.length - 1, Math.floor(p * v.length))];
  }
  function blur1(a, sigma) {
    const rad = Math.ceil(sigma * 2.6), ker = new Float32Array(2 * rad + 1);
    let sum = 0;
    for (let k = -rad; k <= rad; k++) { const v = Math.exp(-0.5 * k * k / (sigma * sigma)); ker[k + rad] = v; sum += v; }
    const out = new Float32Array(a.length);
    for (let i = 0; i < a.length; i++) {
      let acc = 0; const k0 = Math.max(-rad, -i), k1 = Math.min(rad, a.length - 1 - i);
      for (let k = k0; k <= k1; k++) acc += a[i + k] * ker[k + rad] / sum;
      out[i] = acc;
    }
    return out;
  }

  const dGc = blur(dnG, 0.55), dGh = blur(dnG, 2.0), dGw = blur(dnG, 7.0);
  const dCc = blur(dnC, 0.55), dCh = blur(dnC, 2.0), dCw = blur(dnC, 7.0);
  const d0c = blur(dn0, 0.55), d0h = blur(dn0, 2.0), d0w = blur(dn0, 7.0);
  const dTc = blur(dn, 0.55);
  const nref = pct(dTc, 0.01, 0.97);
  const reS = blur(re, 3.5), imS = blur(im, 3.5);
  const amp = new Float32Array(N1);
  for (let i = 0; i < N1; i++) amp[i] = Math.sqrt(reS[i] * reS[i] + imS[i] * imS[i]);
  const aref = pct(amp, 1e-4, 0.995);
  const fr = new Float32Array(N1);
  for (let i = 0; i < N1; i++) { const v = Math.min(amp[i] / aref, 1.5); fr[i] = Math.pow(v, 1.5); }

  // mirror glint energy along y: blur 12 px, normalise by the 96th percentile, 0.30 + 0.70 E (clipped 1.4)
  function normE(e) {
    const b = blur1(e, 12.0);
    const ref = pct(b, 1e-6, 0.96);
    for (let i = 0; i < H; i++) b[i] = Math.min(1.4, Math.max(0, b[i] / ref));
    return b;
  }
  const eL = normE(EL), eR = normE(ER);

  // pack the three RGBA maps (row 0 of the data = bottom of the wall, v = 0)
  const data1 = new Uint8Array(N1 * 4), data2 = new Uint8Array(N1 * 4), data3 = new Uint8Array(N1 * 4);
  const mir = new Uint8Array(H * 4);
  for (let y = 0; y < H; y++) { mir[y * 4] = 255 * Math.min(1, eL[y] / 1.4); mir[y * 4 + 1] = 255 * Math.min(1, eR[y] / 1.4); mir[y * 4 + 3] = 255; }
  for (let y = 0; y < TH; y++) {
    const ty = TH - 1 - y;
    for (let x = 0; x < TW; x++) {
      const i = y * TW + x, o = (ty * TW + x) * 4;
      const dG = dGc[i] / nref, hG = dGh[i] / nref, wG = dGw[i] / nref, dC = dCc[i] / nref;
      const hC = dCh[i] / nref, wC = dCw[i] / nref, dP = d0c[i] / nref, hP = d0h[i] / nref;
      const dT = dTc[i] / nref, wP = d0w[i] / nref;
      data1[o] = 255 * Math.min(1, dG / 4.5); data1[o + 1] = 255 * Math.min(1, hG / 1.6);
      data1[o + 2] = 255 * Math.min(1, wG / 2.2); data1[o + 3] = 255 * Math.min(1, dC / 4.5);
      data2[o] = 255 * Math.min(1, hC / 1.6); data2[o + 1] = 255 * Math.min(1, wC / 2.2);
      data2[o + 2] = 255 * Math.min(1, dP / 1.3); data2[o + 3] = 255 * Math.min(1, hP / 1.6);
      data3[o] = 255 * Math.min(1, dT / 4.5); data3[o + 1] = 255 * Math.min(1, fr[i] / 1.5);
      data3[o + 2] = 255 * Math.min(1, wP / 2.2); data3[o + 3] = 255;
    }
  }
  function dt(data, w, h) {
    const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
    t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
    t.generateMipmaps = false; t.needsUpdate = true;
    return t;
  }
  return { tex1: dt(data1, TW, TH), tex2: dt(data2, TW, TH), tex3: dt(data3, TW, TH), texM: dt(mir, H, 1), nref: nref, aref: aref };
}

function warpedMirrorWallMaterial(field) {
  // room 72 — light between two warped mirrors: arcs, staircase of reflections, interference, caustic, motes.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 }, tField1: { value: field.tex1 }, tField2: { value: field.tex2 }, tField3: { value: field.tex3 }, tMirror: { value: field.texM }, uMirL: { value: 0.751 }, uMirR: { value: 0.608 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
precision highp float;
uniform float uW; uniform float uH; varying vec2 vUv;
uniform sampler2D tField1; uniform sampler2D tField2; uniform sampler2D tField3; uniform sampler2D tMirror;
uniform float uMirL; uniform float uMirR;

float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float ss(float a, float b, float x){ return smoothstep(a, b, x); }
float fb3(vec2 q, float c){ return (vn(q / c) + 0.5 * vn((q + vec2(37.7, 21.3)) / (c * 0.5)) + 0.25 * vn((q + vec2(75.4, 42.6)) / (c * 0.25))) / 1.75; }
vec3 aces3(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

const vec3 GOLD = vec3(1.000, 0.800, 0.500);
const vec3 AZURE = vec3(0.450, 0.800, 1.000);
const vec3 ROSE = vec3(1.000, 0.820, 0.880);
const vec3 PEARL = vec3(1.000, 0.960, 0.900);

void main(){
  // Room LXXVIII — light between two warped mirrors, on its 1807 x 800 working pixels (left .. right, top .. bottom).
  // The wall shader takes the field that warpedMirrorFieldTextures() traced once — two circular arcs standing
  // facing each other (left radius 1800 px, vertex (300, 400); right radius 1200 px, vertex (1400, 450) — 1.5x more
  // bent; cavity 1100 px at its waist; g1g2 = 0.389 x 0.083 = 0.032), 81 rays 170 px wide entering at (940, 860) at
  // 14 deg above the horizon and bouncing 9 times each by d' = d - 2(d.n)n (729 impacts) — and turns its three RGBA
  // maps into light: azure where light leaves the left mirror, gold where it leaves the right, pearl for the
  // entering beam, the white heat of the caustic throats and pearls where rays cross, the pale-rose interference of
  // the complex amplitude A = sum w e^{i(kL + pi b)}, a 700-px cloud of light, the two arcs drawn analytically and
  // glinting (0.30 + 0.70 E(y)) only where light touches them, the top-to-bottom dark, motes gathered where there
  // is light, then ACES (x0.56, the plate's 12-px bloom folded into the gain), saturation 1.20, gamma 2.2, a
  // gentle S-curve (0.46 . 0.54), corner darkening (0.55) and film grain (+-0.010) — the light law of the still plate.
  float X = vUv.x * 1807.0;          // 0 .. 1807 wall px (left .. right)
  float Y = (1.0 - vUv.y) * 800.0;   // 0 .. 800 wall px (top .. bottom)
  vec2 fuv = vec2(X / 1807.0, 1.0 - Y / 800.0);
  vec4 f1 = texture2D(tField1, fuv);
  vec4 f2 = texture2D(tField2, fuv);
  vec4 f3 = texture2D(tField3, fuv);

  float dG = f1.r * 4.5;   // gold core        dnG_c / nref
  float hG = f1.g * 1.6;   // gold halo 4 px
  float wG = f1.b * 2.2;   // gold halo 14 px
  float dC = f1.a * 4.5;   // azure core       dnC_c / nref
  float hC = f2.r * 1.6;   // azure halo 4 px
  float wC = f2.g * 2.2;   // azure halo 14 px
  float dP = f2.b * 1.3;   // pearl core       (entering beam, b = 0)
  float hP = f2.a * 1.6;   // pearl halo 4 px
  float dT = f3.r * 4.5;   // all three together, core density
  float fr = f3.g * 1.5;   // interference  min(|A|/aref, 1.5)^1.5
  float wP = f3.b * 2.2;   // pearl halo 14 px

  // the cloud of light, 700 px
  float cl = 0.72 + 0.28 * (0.35 + 0.65 * fb3(vec2(X, Y), 700.0));

  float lightG = pow(clamp(dG, 0.0, 1.3), 1.6) * 0.62 + clamp(hG, 0.0, 1.6) * 0.17 + clamp(wG, 0.0, 2.2) * 0.085;
  float lightC = pow(clamp(dC, 0.0, 1.3), 1.6) * 0.62 + clamp(hC, 0.0, 1.6) * 0.17 + clamp(wC, 0.0, 2.2) * 0.085;
  float lightP = pow(clamp(dP, 0.0, 1.3), 1.6) * 0.62 + clamp(hP, 0.0, 1.6) * 0.17 + clamp(wP, 0.0, 2.2) * 0.085;
  float heat   = pow(clamp((dT - 1.35) / 2.6, 0.0, 1.0), 1.3);   // the caustic throat
  float pearlT = pow(clamp((dT - 0.75) / 1.1, 0.0, 1.0), 2.0);   // pearls at the crossings

  vec3 img = AZURE * (lightC * cl) + GOLD * (lightG * cl) + PEARL * (lightP * cl)
           + PEARL * ((heat * 1.30 + pearlT * 0.42) * cl)
           + ROSE * (fr * 0.95 * cl);

  // the two mirrors: the arcs themselves, glinting only where the light lands (E(y) from the 800 x 1 mirror map)
  {
    vec4 em = texture2D(tMirror, vec2((Y + 0.5) / 800.0, 0.5));
    // left mirror: x = 300 + 1800 - sqrt(1800^2 - (y - 400)^2)
    float sL = 1800.0 * 1800.0 - (Y - 400.0) * (Y - 400.0);
    float xL = 300.0 + 1800.0 - sqrt(max(sL, 0.0));
    float dL = abs(X - xL);
    float gL = step(0.0, sL) * (0.30 + 0.70 * em.r * 1.4);
    float cL = exp(-0.5 * (dL / 0.9) * (dL / 0.9)) * gL;
    float hL = exp(-0.5 * (dL / 5.0) * (dL / 5.0)) * gL;
    float wL = exp(-0.5 * (dL / 16.0) * (dL / 16.0)) * gL;
    img += AZURE * (clamp(cL / uMirL, 0.0, 1.3) * 0.52 + clamp(hL / uMirL, 0.0, 1.8) * 0.16 + clamp(wL / uMirL, 0.0, 2.2) * 0.035);
    img += PEARL * (clamp(cL / uMirL - 0.85, 0.0, 1.0) * 0.5);
    // right mirror: x = 1400 - 1200 + sqrt(1200^2 - (y - 450)^2)
    float sR = 1200.0 * 1200.0 - (Y - 450.0) * (Y - 450.0);
    float xR = 1400.0 - 1200.0 + sqrt(max(sR, 0.0));
    float dR = abs(X - xR);
    float gR = step(0.0, sR) * (0.30 + 0.70 * em.g * 1.4);
    float cR = exp(-0.5 * (dR / 0.9) * (dR / 0.9)) * gR;
    float hR = exp(-0.5 * (dR / 5.0) * (dR / 5.0)) * gR;
    float wR = exp(-0.5 * (dR / 16.0) * (dR / 16.0)) * gR;
    img += GOLD * (clamp(cR / uMirR, 0.0, 1.3) * 0.52 + clamp(hR / uMirR, 0.0, 1.8) * 0.16 + clamp(wR / uMirR, 0.0, 2.2) * 0.035);
    img += PEARL * (clamp(cR / uMirR - 0.85, 0.0, 1.0) * 0.5);
  }

  // the dark, top to bottom
  float gb = ss(0.0, 1.0, Y / 800.0);
  img += mix(vec3(0.0050, 0.0048, 0.0190), vec3(0.0014, 0.0012, 0.0058), gb);

  // motes of pearl, gathered only where there is light
  {
    float litm = dot(img, vec3(0.30, 0.59, 0.11));
    float s2 = 0.0;
    for (int L = 0; L < 2; L++) {
      float cs = (L == 0) ? 46.0 : 67.0;
      vec2 gp = vec2(X, Y) / cs + float(L) * 17.3;
      vec2 ci = floor(gp); vec2 cf = fract(gp) - 0.5;
      float hh = h21(ci + float(L) * 17.3 + 4.2);
      vec2 off = (vec2(h21(ci + 3.1), h21(ci + 7.7)) - 0.5) * 0.62;
      float dd = length(cf - off);
      float rad = (L == 0) ? (0.034 + 0.022 * h21(ci + 1.3)) : (0.024 + 0.016 * h21(ci + 5.9));
      float grain = (1.0 - ss(rad, rad + 0.02, dd)) * step((L == 0) ? 0.58 : 0.72, hh);
      s2 += grain * ((L == 0) ? 1.0 : 0.6) * (0.45 + 0.55 * h21(ci + 9.1));
    }
    img += PEARL * (s2 * clamp(litm * 2.6, 0.0, 1.0) * 0.42);
  }

  // finish: ACES (x0.56), saturation, gamma, S-curve, vignette, grain
  img = aces3(img * 0.56);
  float lum = dot(img, vec3(0.30, 0.59, 0.11));
  img = max(lum + (img - lum) * 1.20, 0.0);
  img = pow(clamp(img, 0.0, 1.0), vec3(1.0 / 2.2));
  img = img * img * (3.0 - 2.0 * img) * 0.46 + img * 0.54;
  float rv = sqrt(pow((X - 903.5) / (1807.0 * 0.72), 2.0) + pow((Y - 400.0) / (800.0 * 0.72), 2.0));
  img *= 1.0 - 0.55 * ss(0.50, 1.30, rv);
  img += (h21(floor(gl_FragCoord.xy * 0.7)) - 0.5) * 0.010;
  gl_FragColor = vec4(clamp(img, 0.0, 1.0), 1.0);
}
      `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 71 wall painting */
// The side walls of room LXXVII are painted by a shader from the field of work 71. The slowness map
// n(x,y) = 1 + 0.90·S is re-laid for the wide wall on 1807 x 800 working pixels — four slow-time wells and one
// slow river: W1 (880, 590) σ 300 px · 1.00, W2 (1500, 380) σ 215 px · 0.55, W3 (410, 470) σ 190 px · 0.50,
// W4 (700, 160) σ 210 px · 0.45, the river x = −260 + 0.52·y, σ 230 px, 0.30. From just below the bottom edge
// (y = 860) 110 gold rays set out side by side at x = 20..1787 and climb; from just beyond the right edge
// (x = 1867) 36 pale-blue rays seep in at y = 30..560, 9.17° below the leftward horizon. Each ray climbs the ray
// equation d(nt)/ds = ∇n — dt/ds = (∇n − t(t·∇n))/n, dL/ds = n — in 1400 steps of 1.0 px, its samples splatted
// bilinearly into a density plate and into the complex amplitudes e^{ikL} (k = 2π/150 px). Where L crosses m·150
// the equal-phase wavefronts are joined across neighbouring rays. The plates are blurred at half the wall's
// pixel resolution (904 x 400) — gold 1.3 · 5 · 16 px, wavefronts 1.0 · 4 px, blue 1.3 · 5 px, complex fields
// 14 px — and packed into two RGBA maps, which the wall shader (bundleBentWallMaterial) turns into light:
//   map 1 — R gold core dn1c/nref (÷4.5), G halo 5 px (÷1.5), B halo 16 px (÷2.0), A wavefront core wf1c/wref (÷1.5)
//   map 2 — R wavefront halo 4 px (÷1.5), G blue core dn2c/nref2 (÷1.2), B blue halo 5 px (÷1.5), A interference
// nref is the 97th percentile of the gold core density, wref the 99.5th of the core wavefront, nref2 the 97th of
// the blue core; the interference is cos Δφ (positive part), weighted by (|A₁||A₂|)^0.6 and smoothed at 2 px.
// The wall shader reads: mean luminance 0.325 in a 1100 x 720 render (offline preview 0.302) against the plate's 0.272; mean RGB 0.329 · 0.328 · 0.301 (preview 0.311 · 0.303 · 0.275) against 0.281 · 0.273 · 0.252. See the note.

function bundleFieldTextures() {
  const W = 1807, H = 800, TW = 904, TH = 400, S = 0.5, D = 0.90;
  const WELLS = [[880, 590, 300, 1.00], [1500, 380, 215, 0.55], [410, 470, 190, 0.50], [700, 160, 210, 0.45]];
  const RX0 = -260, RSL = 0.52, RSG = 230, RAMP = 0.30;
  const LAMBDA = 150, K0 = 2 * Math.PI / LAMBDA, N1 = TW * TH, NR = 110, NMAX = 24;
  const dn1 = new Float32Array(N1), dn2 = new Float32Array(N1);
  const re1 = new Float32Array(N1), im1 = new Float32Array(N1), re2 = new Float32Array(N1), im2 = new Float32Array(N1);
  const wf = new Float32Array(N1);
  const wx = new Float32Array(NMAX * NR), wy = new Float32Array(NMAX * NR);
  wx.fill(-9999); wy.fill(-9999);
  let rs = 71041229;
  const rnd = () => ((rs = (rs * 1664525 + 1013904223) >>> 0) / 4294967296);

  // n and its gradient: S = four wells + river; light bends toward the slow
  let _n = 1, _gx = 0, _gy = 0;
  function ng(x, y) {
    let S_ = 0, gx = 0, gy = 0;
    for (let k = 0; k < 4; k++) {
      const w = WELLS[k], dx = x - w[0], dy = y - w[1], s2 = w[2] * w[2];
      const e = w[3] * Math.exp(-(dx * dx + dy * dy) / s2);
      S_ += e; gx += e * (-2 * dx / s2); gy += e * (-2 * dy / s2);
    }
    const dxv = x - (RX0 + RSL * y), s2r = RSG * RSG;
    const er = RAMP * Math.exp(-dxv * dxv / s2r);
    S_ += er; gx += er * (-2 * dxv / s2r); gy += er * (-2 * dxv / s2r) * (-RSL);
    _n = 1 + D * S_; _gx = D * gx; _gy = D * gy;
  }

  function splat(dn, re, im, x, y, L, w) {
    const px = x * S - 0.5, py = y * S - 0.5;
    if (px < 0 || px >= TW - 1 || py < 0 || py >= TH - 1) return;
    const ix = px | 0, iy = py | 0, fx = px - ix, fy = py - iy;
    const ph = K0 * L, c = Math.cos(ph), si = Math.sin(ph);
    const i00 = iy * TW + ix, i01 = i00 + TW;
    const w00 = (1 - fx) * (1 - fy) * w, w10 = fx * (1 - fy) * w, w01 = (1 - fx) * fy * w, w11 = fx * fy * w;
    dn[i00] += w00; dn[i00 + 1] += w10; dn[i01] += w01; dn[i01 + 1] += w11;
    re[i00] += w00 * c; re[i00 + 1] += w10 * c; re[i01] += w01 * c; re[i01 + 1] += w11 * c;
    im[i00] += w00 * si; im[i00 + 1] += w10 * si; im[i01] += w01 * si; im[i01 + 1] += w11 * si;
  }

  // trace one ray of a bundle; for the gold bundle (ray >= 0) record where L crosses m·150
  function trace(x, y, tx, ty, w, dn, re, im, ray) {
    let L = 0;
    for (let s = 0; s < 1400; s++) {
      splat(dn, re, im, x, y, L, w);
      ng(x, y);
      const n = _n, tg = tx * _gx + ty * _gy;
      const ax = (_gx - tx * tg) / n, ay = (_gy - ty * tg) / n;
      let t2x = tx + 0.5 * ax, t2y = ty + 0.5 * ay;
      const nn = Math.sqrt(t2x * t2x + t2y * t2y); t2x /= nn; t2y /= nn;
      const L0 = L, x0 = x, y0 = y;
      x += t2x; y += t2y; L += n; tx = t2x; ty = t2y;
      if (ray >= 0 && L >= LAMBDA) {
        for (let m = Math.floor(L0 / LAMBDA) + 1; m * LAMBDA <= L && m < NMAX; m++) {
          const tt = (m * LAMBDA - L0) / (L - L0);
          wx[m * NR + ray] = x0 + tt * (x - x0); wy[m * NR + ray] = y0 + tt * (y - y0);
        }
      }
      if (x < -80 || x > W + 80 || y < -60 || y > H + 140) { if (s > 30) break; }
    }
  }

  // the 110 gold rays, from below the frame, climbing
  const rbG = new Float32Array(NR), rbB = new Float32Array(36);
  for (let r = 0; r < NR; r++) rbG[r] = 0.35 + 0.65 * Math.pow(rnd(), 1.2);
  for (let r = 0; r < 36; r++) rbB[r] = 0.35 + 0.65 * Math.pow(rnd(), 1.2);
  for (let r = 0; r < NR; r++) {
    const x = 20 + (1787 - 20) * r / (NR - 1);
    trace(x, 860, 0, -1, rbG[r], dn1, re1, im1, r);
  }
  // the 36 pale-blue rays, from beyond the right edge, toward the left and a little down
  const cosT = Math.cos(0.16), sinT = Math.sin(0.16);
  for (let r = 0; r < 36; r++) {
    const y = 30 + (560 - 30) * r / 35;
    trace(1867, y, -cosT, sinT, rbB[r], dn2, re2, im2, -1);
  }

  // equal-phase wavefronts: join the crossing points of neighbouring gold rays into curves
  for (let m = 0; m < NMAX; m++) {
    for (let r = 0; r < NR - 1; r++) {
      const x1 = wx[m * NR + r], y1 = wy[m * NR + r], x2 = wx[m * NR + r + 1], y2 = wy[m * NR + r + 1];
      if (x1 < -9000 || x2 < -9000) continue;
      const ln = Math.hypot(x2 - x1, y2 - y1);
      if (ln > 60) continue;
      const npt = Math.max(2, Math.ceil(ln / 0.55) + 1);
      const ww = 0.5 * (rbG[r] + rbG[r + 1]);
      for (let i = 0; i < npt; i++) {
        const tt = i / (npt - 1), xx = x1 + (x2 - x1) * tt, yy = y1 + (y2 - y1) * tt;
        const px = xx * S - 0.5, py = yy * S - 0.5;
        if (px < 0 || px >= TW - 1 || py < 0 || py >= TH - 1) continue;
        const ix = px | 0, iy = py | 0, fx = px - ix, fy = py - iy, i00 = iy * TW + ix, i01 = i00 + TW;
        wf[i00] += (1 - fx) * (1 - fy) * ww; wf[i00 + 1] += fx * (1 - fy) * ww;
        wf[i01] += (1 - fx) * fy * ww; wf[i01 + 1] += fx * fy * ww;
      }
    }
  }

  // separable gaussian blur on the half-resolution plate
  function blur(src, sigma) {
    const rad = Math.max(1, Math.ceil(sigma * 2.6));
    const ker = new Float32Array(2 * rad + 1);
    let sum = 0;
    for (let k = -rad; k <= rad; k++) { const v = Math.exp(-0.5 * k * k / (sigma * sigma)); ker[k + rad] = v; sum += v; }
    for (let k = 0; k < ker.length; k++) ker[k] /= sum;
    const tmp = new Float32Array(N1), out = new Float32Array(N1);
    for (let y = 0; y < TH; y++) {
      const row = y * TW;
      for (let x = 0; x < TW; x++) {
        let acc = 0; const k0 = Math.max(-rad, -x), k1 = Math.min(rad, TW - 1 - x);
        for (let k = k0; k <= k1; k++) acc += src[row + x + k] * ker[k + rad];
        tmp[row + x] = acc;
      }
    }
    for (let y = 0; y < TH; y++) {
      const k0 = Math.max(-rad, -y), k1 = Math.min(rad, TH - 1 - y);
      for (let x = 0; x < TW; x++) {
        let acc = 0;
        for (let k = k0; k <= k1; k++) acc += tmp[(y + k) * TW + x] * ker[k + rad];
        out[y * TW + x] = acc;
      }
    }
    return out;
  }
  function pct(arr, thr, p) {
    const v = [];
    for (let i = 0; i < arr.length; i++) if (arr[i] > thr) v.push(arr[i]);
    if (!v.length) return 1;
    v.sort((a, b) => a - b);
    return v[Math.min(v.length - 1, Math.floor(p * v.length))];
  }

  const dn1c = blur(dn1, 0.65), dn1h = blur(dn1, 2.5), dn1w = blur(dn1, 8.0);
  const wf1c = blur(wf, 0.5), wf1h = blur(wf, 2.0);
  const dn2c = blur(dn2, 0.65), dn2h = blur(dn2, 2.5);
  const nref = pct(dn1c, 0.01, 0.97), wref = pct(wf1c, 1e-4, 0.995), nref2 = pct(dn2c, 0.01, 0.97);

  // the complex amplitudes smoothed at 14 wall px (7 at half resolution) → cos Δφ weighted by (|A₁||A₂|)^0.6
  const re1s = blur(re1, 7.0), im1s = blur(im1, 7.0), re2s = blur(re2, 7.0), im2s = blur(im2, 7.0);
  const fr = new Float32Array(N1);
  for (let i = 0; i < N1; i++) {
    const a1 = re1s[i] * re1s[i] + im1s[i] * im1s[i], a2 = re2s[i] * re2s[i] + im2s[i] * im2s[i];
    const cr = 2 * (re1s[i] * re2s[i] + im1s[i] * im2s[i]), den = 2 * Math.sqrt(a1 * a2);
    if (den > 1e-9) {
      const presN = Math.pow(Math.min(1, Math.sqrt(a1 * a2) / (nref * nref2)), 0.6);
      fr[i] = Math.max(0, cr / den) * presN;
    }
  }
  const fr2 = blur(fr, 1.0);

  // pack the two RGBA maps (row 0 of the data = bottom of the wall, v = 0)
  const data1 = new Uint8Array(N1 * 4), data2 = new Uint8Array(N1 * 4);
  for (let y = 0; y < TH; y++) {
    const ty = TH - 1 - y;
    for (let x = 0; x < TW; x++) {
      const i = y * TW + x, o = (ty * TW + x) * 4;
      data1[o] = 255 * Math.min(1, dn1c[i] / nref / 4.5);
      data1[o + 1] = 255 * Math.min(1, dn1h[i] / nref / 1.5);
      data1[o + 2] = 255 * Math.min(1, dn1w[i] / nref / 2.0);
      data1[o + 3] = 255 * Math.min(1, wf1c[i] / wref / 1.5);
      data2[o] = 255 * Math.min(1, wf1h[i] / wref / 1.5);
      data2[o + 1] = 255 * Math.min(1, dn2c[i] / nref2 / 1.2);
      data2[o + 2] = 255 * Math.min(1, dn2h[i] / nref2 / 1.5);
      data2[o + 3] = 255 * Math.min(1, fr2[i]);
    }
  }
  function dt(data) {
    const t = new THREE.DataTexture(data, TW, TH, THREE.RGBAFormat);
    t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
    t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
    t.generateMipmaps = false; t.needsUpdate = true;
    return t;
  }
  return { tex1: dt(data1), tex2: dt(data2), nref: nref, wref: wref, nref2: nref2 };
}

function bundleBentWallMaterial(field) {
  // room 71 — the bundle of light bent by time: slowness field, caustic, wavefronts, interference, motes.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 }, tField1: { value: field.tex1 }, tField2: { value: field.tex2 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
precision highp float;
uniform float uW; uniform float uH; varying vec2 vUv;
uniform sampler2D tField1; uniform sampler2D tField2;

float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float ss(float a, float b, float x){ return smoothstep(a, b, x); }
float fb3(vec2 q, float c){ return (vn(q / c) + 0.5 * vn((q + vec2(37.7, 21.3)) / (c * 0.5)) + 0.25 * vn((q + vec2(75.4, 42.6)) / (c * 0.25))) / 1.75; }
vec3 aces3(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

const vec3 GOLD = vec3(1.000, 0.820, 0.530);
const vec3 CYAN = vec3(0.490, 0.820, 1.000);
const vec3 ROSE = vec3(1.000, 0.860, 0.900);
const vec3 PEARL = vec3(1.000, 0.960, 0.900);
const vec3 WG = vec3(1.000, 0.930, 0.780);

// the slowness field S of the wall (wall px): four slow-time wells and one slow river, re-laid for the wide wall
float slowS(vec2 q){
  float s = 0.0;
  vec2 d0 = q - vec2(880.0, 590.0);  s += 1.00 * exp(-dot(d0, d0) / 90000.0);   // W1 — the great well, sigma 300 px
  vec2 d1 = q - vec2(1500.0, 380.0); s += 0.55 * exp(-dot(d1, d1) / 46225.0);   // W2 — right, sigma 215 px
  vec2 d2 = q - vec2(410.0, 470.0);  s += 0.50 * exp(-dot(d2, d2) / 36100.0);   // W3 — left, sigma 190 px
  vec2 d3 = q - vec2(700.0, 160.0);  s += 0.45 * exp(-dot(d3, d3) / 44100.0);   // W4 — upper, sigma 210 px
  float dr = q.x - (-260.0 + 0.52 * q.y); s += 0.30 * exp(-dr * dr / 52900.0);   // the slow river, sigma 230 px, slope 0.52
  return s;
}

void main(){
  // Room LXXVII — the bundle of light bent by time, on its 1807 x 800 working pixels (left .. right, top .. bottom).
  // The wall shader takes the field that bundleFieldTextures() traced once — the slowness map n = 1 + 0.90*S, 110 gold
  // rays climbing from below the frame and 36 pale-blue rays seeping in from the right, bent along d(nt)/ds = grad n —
  // and turns its two RGBA maps into light: gold cores, the white-gold heat of the caustic, pearls where rays cross,
  // the equal-phase wavefronts (every 150 px of optical path), the pale-rose interference of the two bundles, a 300-px
  // cloud of light, the medium's faint glow where time is slow, the top-to-bottom dark, motes gathered where there is
  // light, then ACES (x0.80, the plate's 14-px bloom folded into the gain), saturation 1.15, gamma 2.2, a gentle S-curve
  // (0.46 . 0.54), corner darkening (0.55) and film grain (+-0.010) — the light law of the still plate.
  float X = vUv.x * 1807.0;          // 0 .. 1807 wall px (left .. right)
  float Y = (1.0 - vUv.y) * 800.0;   // 0 .. 800 wall px (top .. bottom)
  vec2 fuv = vec2(X / 1807.0, 1.0 - Y / 800.0);
  vec4 f1 = texture2D(tField1, fuv);
  vec4 f2 = texture2D(tField2, fuv);

  float d    = f1.r * 4.5;     // gold core density  dn1c / nref   (heat saturates at 4.5, clip 1.2 for the core)
  float dh   = f1.g * 1.5;     // gold halo 5 px     dn1h / nref
  float dw   = f1.b * 2.0;     // gold halo 16 px    dn1w / nref
  float wfc  = f1.a * 1.5;     // wavefront core     wf1c / wref
  float wfh  = f2.r * 1.5;     // wavefront halo 4px wf1h / wref
  float d2c  = f2.g * 1.2;     // blue core          dn2c / nref2
  float d2h  = f2.b * 1.5;     // blue halo 5 px     dn2h / nref2
  float fr   = f2.a;           // interference: cos dphi (positive part) weighted by (|A1||A2|)^0.6

  // the cloud of light, 300 px
  float cl = 0.65 + 0.35 * (0.35 + 0.65 * fb3(vec2(X, Y), 300.0));

  float lightA = pow(clamp(d, 0.0, 1.2), 1.5) * 0.70 + clamp(dh, 0.0, 1.5) * 0.20 + clamp(dw, 0.0,2.0) * 0.13;
  float lightW = clamp(wfc, 0.0, 1.5) * 0.15 + clamp(wfh, 0.0, 1.5) * 0.09;
  float lightB = pow(clamp(d2c, 0.0, 1.2), 1.5) * 0.44 + clamp(d2h, 0.0, 1.5) * 0.11;
  float heat   = pow(clamp((d - 1.5) / 3.0, 0.0, 1.0), 1.3);     // the caustic throat, 1.5x density and hotter
  float pearlT = pow(clamp((d - 0.75) / 1.2, 0.0, 1.0), 2.0);    // pearls at the crossings

  vec3 img = GOLD * (lightA * cl)
           + CYAN * ((lightW + lightB) * cl)
           + ROSE * (fr * 1.30)
           + WG * ((heat * 1.30 + pearlT * 0.50) * cl);

  // the slow medium's own faint glow: (n - 1)^1.6 * 0.075 where D*S = n - 1
  float slow = clamp(0.90 * slowS(vec2(X, Y)), 0.0, 1.4);
  img += vec3(0.16, 0.42, 0.62) * (pow(slow, 1.6) * 0.075);

  // the dark, top to bottom
  float gb = ss(0.0, 1.0, Y / 800.0);
  img += mix(vec3(0.0040, 0.0060, 0.0160), vec3(0.0010, 0.0014, 0.0042), gb);

  // motes of pearl, gathered only where there is light
  {
    float litm = dot(img, vec3(0.30, 0.59, 0.11));
    float s2 = 0.0;
    for (int L = 0; L < 2; L++) {
      float cs = (L == 0) ? 46.0 : 67.0;
      vec2 gp = vec2(X, Y) / cs + float(L) * 17.3;
      vec2 ci = floor(gp); vec2 cf = fract(gp) - 0.5;
      float hh = h21(ci + float(L) * 17.3 + 4.2);
      vec2 off = (vec2(h21(ci + 3.1), h21(ci + 7.7)) - 0.5) * 0.62;
      float dd = length(cf - off);
      float rad = (L == 0) ? (0.034 + 0.022 * h21(ci + 1.3)) : (0.024 + 0.016 * h21(ci + 5.9));
      float grain = (1.0 - ss(rad, rad + 0.02, dd)) * step((L == 0) ? 0.58 : 0.72, hh);
      s2 += grain * ((L == 0) ? 1.0 : 0.6) * (0.45 + 0.55 * h21(ci + 9.1));
    }
    img += PEARL * (s2 * clamp(litm * 2.6, 0.0, 1.0) * 0.42);
  }

  // finish: ACES, saturation, gamma, S-curve, vignette, grain
  img = aces3(img * 0.80);
  float lum = dot(img, vec3(0.30, 0.59, 0.11));
  img = max(lum + (img - lum) * 1.15, 0.0);
  img = pow(clamp(img, 0.0, 1.0), vec3(1.0 / 2.2));
  img = img * img * (3.0 - 2.0 * img) * 0.46 + img * 0.54;
  float rv = sqrt(pow((X - 903.5) / (1807.0 * 0.72), 2.0) + pow((Y - 400.0) / (800.0 * 0.72), 2.0));
  img *= 1.0 - 0.55 * ss(0.50, 1.30, rv);
  img += (h21(floor(gl_FragCoord.xy * 0.7)) - 0.5) * 0.010;
  gl_FragColor = vec4(clamp(img, 0.0, 1.0), 1.0);
}
      `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 70 wall painting */
// The side walls of room LXXVI are painted in the shader itself: the sphere of work 70, one constant curvature
// K = 1/R², its geodesics drawn as two pencils of light bands. The 12.2 x 5.4-unit wall is worked in 1807 x 800
// working pixels (1 unit = 148 wp); the sphere is re-laid for the wide wall in wall pixels with its stereographic
// chart centred (900, 400) and radius RW = 350 wp, so all four poles sit inside the wall — gold poles at
// (853.7, 70.8) and (951.3, 764.8), blue poles at (1192.0, 282.0) and (539.5, 545.7). The two axes keep the plate's
// 75.77° angle (the same normalised chart poles), so the crossing angle of the two families differs everywhere:
// every pixel reads U = (X − 900)/RW, V = (Y − 400)/RW, p = (2U, 2V, 1 − U² − V²)/(1 + U² + V²), then the azimuth φ
// around each axis (e1, e2 = orthonormal basis square to it): s = n·φ/2π, dist = RW·sinψ·(2π/n)·|frac(s) − 0.5|,
// 84 gold meridians (amp 0.86) and 56 blue geodesics (amp 0.42), section exp(−(d/wc)²) + halo·exp(−(d/wh)²) with
// gold 1.1 · 4.2 wp (0.30), blue 1.0 · 3.8 wp (0.26), per-band brightness 0.30 + 0.70·hash^1.35, light lifted at the
// poles by glow = clip(1/(sinψ + 0.05) − 0.9, 0, 12)^0.75 → 1 + 0.55·glow. The blue band is turned at every point by
// the geometric phase Δφ_B = 0.5·π(1 − cos ψ_A) (holonomy of Gauss–Bonnet), twisting the lattice into a spiral around
// the gold poles; a pearl of 3.4 wp sigma sits wherever a gold and a blue band cross (1.55 × cloud); a cloud of light
// (217 wp, 0.34 + 0.66·(0.18 + 0.82·fbm)) falls unevenly; the dark sinks top to bottom from 0.0040·0.0060·0.0160 to
// 0.0010·0.0014·0.0042; pearl motes gather only where there is light. ACES (the plate's 1.06 × 0.85 gain, its 14-px
// bloom folded in), saturation 1.15, gamma, S-curve, vignette and film grain close the picture. Preview stats: mean
// luminance 0.339 against the plate's 0.336, mean RGB 0.337 · 0.343 · 0.332 against 0.340 · 0.340 · 0.314.

function bandsTurnedWallMaterial() {
  // room 70 — the bands of light turned by curvature: sphere chart, 84 gold meridians, 56 blue geodesics, holonomy, pearls, motes.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
precision highp float;
uniform float uW; uniform float uH; varying vec2 vUv;

float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float ss(float a, float b, float x){ return smoothstep(a, b, x); }
float fb3(vec2 q, float c){ return (vn(q / c) + 0.5 * vn((q + vec2(37.7, 21.3)) / (c * 0.5)) + 0.25 * vn((q + vec2(75.4, 42.6)) / (c * 0.25))) / 1.75; }
vec3 aces3(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float h1(float n, float a){ float v = sin(n * 127.1 + a * 311.7) * 43758.5453; return v - floor(v); }

const float PI = 3.14159265359;
const float TAU = 6.28318530718;
const float RW = 350.0;          // radius of the sphere on the wall, in wall px (curvature K = 1/RW²)
const float HOLO = 0.5;          // geometric phase factor: Δφ_B = HOLO · π(1 − cos ψ_A)

// chart pole (normalised by the plate's chart: ((px − 900)/1000, (py − 1200)/1000)) → unit axis on the sphere
vec3 axisOf(vec2 ab){
  float t2 = ab.x * ab.x + ab.y * ab.y;
  return vec3(2.0 * ab.x, 2.0 * ab.y, 1.0 - t2) / (1.0 + t2);
}
void basisOf(vec3 a, out vec3 e1, out vec3 e2){
  vec3 ex = vec3(-a.y, a.x, 0.0);
  float n1 = length(ex);
  if (n1 < 1e-7) ex = vec3(1.0, 0.0, 0.0); else ex /= n1;
  e1 = ex;
  e2 = cross(a, ex);
}

// one pencil of geodesics (meridians of an axis): azimuth φ around the axis is constant along a band.
// returns (sinψ, dist to the nearest band on the sphere in wall px, light, cosψ)
vec4 pencil(vec3 p, vec3 a, vec3 e1, vec3 e2, float n, float amp, float wc, float wh, float halo, float ph0, float shift, float cloud){
  float c1 = dot(p, e1), c2 = dot(p, e2);
  float ca = dot(p, a);
  float sinpsi = length(vec2(c1, c2));
  float phi = atan(c1, c2) + shift;
  float s = n * phi / TAU;
  float f = fract(s);
  float df = min(f, 1.0 - f);
  float dist = RW * sinpsi * (TAU / n) * df;
  float tv = exp(-(dist / wc) * (dist / wc)) + halo * exp(-(dist / wh) * (dist / wh));
  float idx = mod(floor(s + 0.5), n);
  float b = 0.30 + 0.70 * pow(h1(idx, ph0), 1.35);
  float glow = pow(clamp(1.0 / (sinpsi + 0.05) - 0.9, 0.0, 12.0), 0.75);
  float light = tv * b * amp * cloud * (1.0 + 0.55 * glow);
  return vec4(sinpsi, dist, light, ca);
}

void main(){
  // The wall is 12.2 x 5.4 units = 1807 x 800 working pixels (1 unit = 148 wp). The sphere of work 70 is re-laid for
  // the wide wall in wall pixels: its stereographic chart is centred (900, 400) with radius RW = 350 wp, so all four
  // poles sit inside the wall — the gold poles at (853.7, 70.8) and (951.3, 764.8), the blue poles at (1192.0, 282.0)
  // and (539.5, 545.7). The two axes keep the plate's 75.77° angle (the same normalised chart poles), so the crossing
  // angle of the two families still differs everywhere. Every pixel looks at its sphere point p through the chart:
  //   U = (X − 900)/RW, V = (Y − 400)/RW, p = (2U, 2V, 1 − U² − V²)/(1 + U² + V²)
  // and the two pencils are meridians of axes a and b: s = n·φ/2π, dist = RW·sinψ·(2π/n)·|frac(s) − 0.5|,
  // section exp(−(d/wc)²) + halo·exp(−(d/wh)²) — gold 1.1 · 4.2 wp (0.30), blue 1.0 · 3.8 wp (0.26), thinned to the
  // wall's pitch of 26.2 · 39.3 wp so the light falls the way it does on the 1800-px plate — per-band brightness
  // 0.30 + 0.70·hash^1.35 (gold laid at 0.86, blue at 0.42), light lifted at the poles by glow = clip(1/(sinψ + 0.05) −
  // 0.9, 0, 12)^0.75 → 1 + 0.55·glow. The blue band is turned at every point by the geometric phase Δφ_B = 0.5·π(1 − cos ψ_A)
  // (Gauss–Bonnet holonomy), which twists the blue lattice into a spiral around the gold poles; a pearl of 3.4 wp sigma
  // (1.55×cloud) sits where a gold and a blue band cross; a cloud of light (0.34 + 0.66·(0.18 + 0.82·fbm), 217 wp) falls
  // unevenly; the dark sinks top to bottom from 0.0040·0.0060·0.0160 to 0.0010·0.0014·0.0042; pearl motes gather only
  // where there is light. ACES (the plate's 1.06 × 0.85 gain, with its 14-px bloom folded in), saturation 1.15, gamma,
  // S-curve, vignette and film grain close the picture.
  float X = vUv.x * 1807.0;      // 0 .. 1807 wall px (left .. right)
  float Y = (1.0 - vUv.y) * 800.0; // 0 .. 800 wall px (top .. bottom of the wall)

  // ================================================================ 1 . the sphere, read through the chart
  float U = (X - 900.0) / RW;
  float V = (Y - 400.0) / RW;
  float DD = 1.0 + U * U + V * V;
  vec3 p = vec3(2.0 * U / DD, 2.0 * V / DD, (1.0 - U * U - V * V) / DD);

  vec3 a = axisOf(vec2(-0.1322, -0.9407));   // plate chart pole (767.8, 259.3)
  vec3 b = axisOf(vec2(0.8344, -0.3373));    // plate chart pole (1734.4, 862.7)
  vec3 a1, a2, b1, b2;
  basisOf(a, a1, a2);
  basisOf(b, b1, b2);

  float cloud = 0.34 + 0.66 * (0.18 + 0.82 * fb3(vec2(X, Y), 217.0));

  // ================================================================ 2 . the two pencils of geodesics
  vec4 A = pencil(p, a, a1, a2, 84.0, 0.86, 1.1, 4.2, 0.30, 1.3 + 767.8 * 0.013, 0.0, cloud);
  float hol = HOLO * PI * (1.0 - A.w);
  vec4 B = pencil(p, b, b1, b2, 56.0, 0.42, 1.0, 3.8, 0.26, 4.1 + 1734.4 * 0.013, hol, cloud);

  const vec3 GOLD = vec3(1.000, 0.820, 0.530);
  const vec3 COOL = vec3(0.490, 0.820, 1.000);
  const vec3 PEARL = vec3(1.000, 0.960, 0.900);

  float bead = exp(-(A.y / 3.4) * (A.y / 3.4)) * exp(-(B.y / 3.4) * (B.y / 3.4));
  vec3 img = GOLD * A.z + COOL * B.z + PEARL * (bead * 1.55 * cloud);

  // ================================================================ 3 . the dark, top to bottom
  float gb = ss(0.0, 1.0, Y / 800.0);
  img += mix(vec3(0.0040, 0.0060, 0.0160), vec3(0.0010, 0.0014, 0.0042), gb);

  // ================================================================ 4 . motes of pearl, gathered where there is light
  {
    float litm = dot(img, vec3(0.30, 0.59, 0.11));
    float s2 = 0.0;
    for (int L = 0; L < 2; L++) {
      float cs = (L == 0) ? 42.0 : 61.0;
      vec2 gp = vec2(X, Y) / cs + float(L) * 17.3;
      vec2 ci = floor(gp); vec2 cf = fract(gp) - 0.5;
      float hh = h21(ci + float(L) * 17.3 + 4.2);
      vec2 off = (vec2(h21(ci + 3.1), h21(ci + 7.7)) - 0.5) * 0.62;
      float d = length(cf - off);
      float rad = (L == 0) ? (0.034 + 0.022 * h21(ci + 1.3)) : (0.024 + 0.016 * h21(ci + 5.9));
      float grain = (1.0 - ss(rad, rad + 0.02, d)) * step((L == 0) ? 0.58 : 0.72, hh);
      s2 += grain * ((L == 0) ? 1.0 : 0.6) * (0.45 + 0.55 * h21(ci + 9.1));
    }
    img += PEARL * (s2 * clamp(litm * 2.6, 0.0, 1.0) * 0.42);
  }

  // ================================================================ 5 . finish: ACES, saturation, gamma, S-curve, vignette, grain
  img = aces3(img * 0.90);   // 1.06 (plate) × 0.85: the plate's 14-px bloom is folded into the gain (mean lum → 0.339 vs 0.336)
  float lum = dot(img, vec3(0.30, 0.59, 0.11));
  img = max(lum + (img - lum) * 1.15, 0.0);
  img = pow(clamp(img, 0.0, 1.0), vec3(1.0 / 2.2));
  img = img * img * (3.0 - 2.0 * img) * 0.46 + img * 0.54;
  float rv = sqrt(pow((X - 903.5) / (1807.0 * 0.72), 2.0) + pow((Y - 400.0) / (800.0 * 0.72), 2.0));
  img *= 1.0 - 0.50 * ss(0.50, 1.30, rv);
  img += (h21(floor(gl_FragCoord.xy * 0.7)) - 0.5) * 0.010;
  gl_FragColor = vec4(clamp(img, 0.0, 1.0), 1.0);
}
      `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 69 wall painting */
// The side walls of room LXXV are painted in the shader itself: the cloth of light of work 69, woven of gold warp
// and pale blue weft on a loom tilted 9.5°, bent around four unseen weights strung down its middle. The 12.2 x 5.4-unit
// wall is worked in 1807 x 800 working pixels (1 unit = 148 wp); the cloth is re-laid for the wide wall in wall pixels,
// so the Einstein rings stay true circles on the wall: weights at (899,155) thetaE 39, (896,253) 75, (906,400) 215 (the
// heaviest, in the centre) and (888,630) 65.
// Every pixel theta solves the lens equation backwards: beta = theta - sum thetaE_i^2 (theta - theta_c_i)/|theta - theta_c_i|^2
// (soft 1 wp^2 core). The Jacobian A = I - sum k(I - 2nn^T), k = thetaE^2/r^2, gives det and the magnification
// mu = 1/max(|det|, 0.012); glow = clip(mu - 1, 0, 30)^0.72 lifts the light by 1 + 0.55 glow, so each weight stands as a
// bright Einstein ring and the cloth turns over inside it into a dense rosette. The cloth is sampled at beta: warp
// threads 78 wp apart (GOLD 1.000 . 0.820 . 0.530, 0.85x), weft 72 wp apart (COOL 0.490 . 0.820 . 1.000, 0.62x), each a
// 2.8 wp core with a 10 wp halo and its own brightness 0.45 + 0.55 hash; a pearl (4.2 wp sigma) sits where they cross;
// a 520 wp cloud shades the cloth 0.42 + 0.58 cloud; distant sparkles on the source plane bend into small arcs where
// the cloth bends. The dark sinks top to bottom with a faint warmth exp(-r/260) at the weight column and a 30% dark
// core exp(-(r/60)^2) where the weight hides; pearl motes gather where there is light. ACES, saturation 1.15, gamma,
// S-curve, vignette and film grain close the picture.

function lensWeaveWallMaterial() {
  // room 69 — the cloth of light bent by weight: lens field, Einstein rings, gold warp, blue weft, sparkles, motes.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
precision highp float;
uniform float uW; uniform float uH; varying vec2 vUv;

float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float ss(float a, float b, float x){ return smoothstep(a, b, x); }
float fb2(vec2 q, float c){ return (vn(q / c) + 0.5 * vn((q + vec2(37.7, 21.3)) / (c * 0.5))) / 1.5; }
float fb3(vec2 q, float c){ return (vn(q / c) + 0.5 * vn((q + vec2(37.7, 21.3)) / (c * 0.5)) + 0.25 * vn((q + vec2(75.4, 42.6)) / (c * 0.25))) / 1.75; }
vec3 aces3(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

const float PI = 3.14159265;
const float TAU = 6.2831853;
const float TH = 0.1658063;   // 9.5 degrees
const float CT = 0.9862856;   // cos 9.5
const float ST = 0.1650476;   // sin 9.5

void addWeight(vec2 th, vec2 c, float e, inout vec2 b, inout float a00, inout float a11, inout float a01){
  vec2 d = th - c;
  float r2 = dot(d, d) + 1.0;
  float k = (e * e) / r2;
  b -= k * d;
  float inv = 1.0 / r2;
  a00 += k * (2.0 * d.x * d.x * inv - 1.0);
  a11 += k * (2.0 * d.y * d.y * inv - 1.0);
  a01 += k * (2.0 * d.x * d.y * inv);
}

void main(){
  // The wall is 12.2 x 5.4 units = 1807 x 800 working pixels (1 unit = 148 wp). The cloth of work 69 is re-laid for the
  // wide wall in wall pixels: the four weights stand in a column down the centre (x ~ 900), the heavy one at (906, 400)
  // with Einstein radius 215 wp, the others 75, 39 and 65 wp; the loom is centred (900, 400), tilted 9.5 degrees, with
  // threads 78 and 72 wp apart. Circles in wp are circles on the wall.
  vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
  float X = (p.x + 0.5 * uW) * 148.0;     // 0 .. 1806 wall px
  float Y = (0.5 * uH - p.y) * 148.0;     // 0 .. 798 wall px (top .. bottom of the wall)

  vec2 th = vec2(X, Y);

  // ================================================================ 1 . the lens field: where this pixel looks (beta)
  vec2 b = th;
  float a00 = 1.0, a11 = 1.0, a01 = 0.0;
  addWeight(th, vec2(899.0, 155.0), 39.0, b, a00, a11, a01);
  addWeight(th, vec2(896.0, 253.0), 75.0, b, a00, a11, a01);
  addWeight(th, vec2(906.0, 400.0), 215.0, b, a00, a11, a01);
  addWeight(th, vec2(888.0, 630.0), 65.0, b, a00, a11, a01);

  float det = a00 * a11 - a01 * a01;
  float mu = 1.0 / max(abs(det), 0.012);
  float glow = pow(clamp(mu - 1.0, 0.0, 30.0), 0.72);

  // ================================================================ 2 . the cloth, sampled where the light came from
  float u0 = b.x - 900.0, v0 = b.y - 400.0;
  float brx = 900.0 + u0 * CT + v0 * ST;
  float bry = 400.0 - u0 * ST + v0 * CT;
  float U = brx / 78.0, V = bry / 72.0;
  float fu = fract(U), fv = fract(V);
  float dvx = min(fu, 1.0 - fu) * 78.0;
  float dvy = min(fv, 1.0 - fv) * 72.0;

  float tv = exp(-pow(dvx / 2.8, 2.0)) + 0.32 * exp(-pow(dvx / 10.0, 2.0));
  float thh = exp(-pow(dvy / 2.8, 2.0)) + 0.32 * exp(-pow(dvy / 10.0, 2.0));
  float bv = 0.45 + 0.55 * h21(vec2(floor(U + 0.5), 1.3));
  float bh = 0.45 + 0.55 * h21(vec2(floor(V + 0.5), 4.1));
  float bead = exp(-(dvx * dvx + dvy * dvy) / (4.2 * 4.2));

  float cloud = fb3(b, 520.0);
  float shade = 0.42 + 0.58 * cloud;

  // distant sparkles on the source plane, read back at beta — they bend into arcs where the cloth bends
  float sp = 0.0;
  for (int L = 0; L < 2; L++) {
    float cs = (L == 0) ? 52.0 : 74.0;
    vec2 gp = b / cs + float(L) * 11.7;
    vec2 ci = floor(gp); vec2 cf = fract(gp) - 0.5;
    float hh = h21(ci + float(L) * 23.1 + 2.7);
    vec2 off = (vec2(h21(ci + 3.1), h21(ci + 7.7)) - 0.5) * 0.60;
    float d = length(cf - off);
    float rad = (L == 0) ? 0.030 : 0.022;
    float grain = (1.0 - ss(rad, rad + 0.020, d)) * step(0.45, hh);
    sp += grain * ((L == 0) ? 1.0 : 0.7) * (0.10 + 0.90 * h21(ci + 9.1));
  }

  const vec3 GOLD = vec3(1.000, 0.820, 0.530);
  const vec3 COOL = vec3(0.490, 0.820, 1.000);
  const vec3 PEARL = vec3(1.000, 0.960, 0.900);

  vec3 src = (GOLD * (tv * bv) * 0.85 + COOL * (thh * bh) * 0.62 + PEARL * (bead * 1.10)) * shade;
  src += PEARL * (sp * 0.85);
  vec3 img = src * (1.0 + 0.55 * glow);

  // ================================================================ 3 . darkness, warmth, the dark inside the weight
  float gb = ss(0.0, 1.0, Y / 800.0);
  vec3 bg = mix(vec3(0.0040, 0.0060, 0.0160), vec3(0.0010, 0.0014, 0.0042), gb);
  float rr = length(th - vec2(900.0, 400.0));
  bg += vec3(0.040, 0.030, 0.018) * exp(-rr / 260.0);
  float core = 1.0 - 0.30 * exp(-pow(rr / 60.0, 2.0));
  img = img * core + bg;

  // ================================================================ 4 . motes of pearl, gathered where there is light
  {
    float litm = dot(img, vec3(0.30, 0.59, 0.11));
    float s2 = 0.0;
    for (int L = 0; L < 2; L++) {
      float cs = (L == 0) ? 40.0 : 58.0;
      vec2 gp = th / cs + float(L) * 17.3;
      vec2 ci = floor(gp); vec2 cf = fract(gp) - 0.5;
      float hh = h21(ci + float(L) * 17.3 + 4.2);
      vec2 off = (vec2(h21(ci + 3.1), h21(ci + 7.7)) - 0.5) * 0.62;
      float d = length(cf - off);
      float rad = (L == 0) ? (0.034 + 0.022 * h21(ci + 1.3)) : (0.024 + 0.016 * h21(ci + 5.9));
      float grain = (1.0 - ss(rad, rad + 0.02, d)) * step((L == 0) ? 0.58 : 0.72, hh);
      s2 += grain * ((L == 0) ? 1.0 : 0.6) * (0.45 + 0.55 * h21(ci + 9.1));
    }
    img += PEARL * (s2 * clamp(litm * 2.6, 0.0, 1.0) * 0.42);
  }

  // ================================================================ 5 . finish: ACES, saturation, gamma, S-curve, vignette, grain
  img = aces3(img * 1.06);
  float lum = dot(img, vec3(0.30, 0.59, 0.11));
  img = max(lum + (img - lum) * 1.15, 0.0);
  img = pow(clamp(img, 0.0, 1.0), vec3(1.0 / 2.2));
  img = img * img * (3.0 - 2.0 * img) * 0.46 + img * 0.54;
  float rv = sqrt(pow((X - 900.0) / (1800.0 * 0.72), 2.0) + pow((Y - 400.0) / (800.0 * 0.72), 2.0));
  img *= 1.0 - 0.50 * ss(0.50, 1.30, rv);
  img += (h21(floor(gl_FragCoord.xy * 0.7)) - 0.5) * 0.010;
  gl_FragColor = vec4(clamp(img, 0.0, 1.0), 1.0);
}
      `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 68 wall painting */
// The side walls of room LXXIV are painted in the shader itself: two tall panes of glass standing face to face
// against the deep blue-black dark, meeting along one bright pearl seam. The 12.2 x 5.4-unit wall is worked in
// 1807 x 800 working pixels (1 unit = 148 wp); the plate's own 1800 x 2400 space is re-fitted to the wall (X stays in
// plate pixels, Y is the wall's height stretched x3).
// The seam is xs(Y) = 900 + 20 sin(Y/560 + 0.4) + 9 sin(Y/190 + 1.3), a 1.9 wp pearl thread with a 20 wp halo and a
// 130 wp breath; either side at 8.5 wp run the blue-green cut edges of the two panes. The thin air layer thickens with
// distance u from the seam: the fringe order P = 0.62 (u/100)^1.52 (1 + 0.16 driftY) + drift + 0.18 [right], and the
// three channel orders r_c = 0.5 + 0.5 cos(2 pi P ratio_c), ratio 0.800 . 1.000 . 1.230, sit on a pearl white ground
// in pale teal on the left pane and rose-amber on the right, coherence exp(-u/640), the umbrellas Au and Sy, a 280 wp
// mottling. Every 236 px down the height a node of the standing resonance lays a ring ph_n = ((Yw - 196)/236)(1 + 0.14
// (u/300)^1.25) - 0.26 (u/300)^0.8 whose rings bow outward like bows, each with its own life, gating the fringes by
// Vn^3.4 life and carrying a hairline Vn^40 life (11-13 wp) and a bead of light on the seam. Inside each pane the seam
// is mirrored four times (120 . 250 . 400 . 560 px), a slanted window reflection drifts across the upper glass, the cut
// edges carry red/blue dispersion, a faint pool rests at the foot of the seam, and pearl motes drift where there is
// light. ACES, saturation 1.18, gamma, S-curve, vignette and film grain close the picture.

function twoPanesWallMaterial() {
  // room 68 — resonance between two panes: seam, wedge interference, standing-wave rings, ghost reflections, cut edges.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
precision highp float;
uniform float uW; uniform float uH; varying vec2 vUv;

float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float ss(float a, float b, float x){ return smoothstep(a, b, x); }
// fbm as in the plate generator: octaves of value noise, each octave with a fixed offset and half the cell
float fb2(vec2 q, float c){ return (vn(q / c) + 0.5 * vn((q + vec2(37.7, 21.3)) / (c * 0.5))) / 1.5; }
float fb3(vec2 q, float c){ return (vn(q / c) + 0.5 * vn((q + vec2(37.7, 21.3)) / (c * 0.5)) + 0.25 * vn((q + vec2(75.4, 42.6)) / (c * 0.25))) / 1.75; }
vec3 aces3(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

const float PI = 3.14159265;
const float TAU = 6.2831853;

void main(){
  // The wall is 12.2 x 5.4 units = 1807 x 800 working pixels (1 unit = 148 wp). The plate's own 1800 x 2400 space
  // is re-fitted to the wall: X stays in plate pixels across the wall, Y is the wall's height stretched x3 to the
  // plate's 2400. Every formula of the still plate is then evaluated in (X, Y).
  vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
  float X = (p.x + 0.5 * uW) * 148.0;          // 0 .. 1806 plate px
  float Y = (0.5 * uH - p.y) * 148.0 * 3.0;    // 0 .. 2398 plate px (top .. bottom of the wall)

  // ================================================================ the pointed window: seam, outer edges, masks
  float xs = 900.0 + 20.0 * sin(Y / 560.0 + 0.4) + 9.0 * sin(Y / 190.0 + 1.3);
  float xl = 168.0 + 17.0 * sin(Y / 700.0 + 0.9) + 4.0 * sin(Y / 210.0 + 0.2);
  float xr = 1632.0 + 17.0 * sin(Y / 700.0 + 2.4) + 4.0 * sin(Y / 210.0 + 1.7);
  float topL = 196.0 + (900.0 - X) * (136.0 / 732.0);
  float topR = 196.0 + (X - 900.0) * (150.0 / 732.0);

  float aaY = 8.0;     // 2.7 wp softness (the plate's 1.4 px scaled to the wall)
  float mTopL = ss(-aaY, aaY, Y - topL);
  float mBotL = ss(-aaY, aaY, 2170.0 - Y);
  float mTopR = ss(-aaY, aaY, Y - topR);
  float mBotR = ss(-aaY, aaY, 2170.0 - Y);
  float mL = mTopL * mBotL * ss(-4.0, 4.0, X - xl) * ss(-4.0, 4.0, xs - X);
  float mR = mTopR * mBotR * ss(-4.0, 4.0, xr - X) * ss(-4.0, 4.0, X - xs);
  float pane = clamp(mL + mR, 0.0, 1.0);

  float u = abs(X - xs);
  float sidev = X >= xs ? 1.0 : -1.0;

  // ================================================================ 1 . the wedge of air and its interference colours
  float drift = 0.92 * (fb2(vec2(X * 0.25, Y * 0.25), 520.0) - 0.5);
  float drift_y = 0.60 * sin(Y / 310.0 + 0.7) + 0.30 * sin(Y / 127.0 + 2.1);
  float ue = u + 24.0 * (fb2(vec2(X * 0.9, Y * 0.9), 120.0) - 0.5);
  float P = 0.62 * pow(max(ue, 0.0) / 100.0, 1.52) * (1.0 + 0.16 * drift_y) + drift;
  P = P + 0.18 * (sidev > 0.0 ? 1.0 : 0.0);
  float r_r = 0.5 + 0.5 * cos(TAU * P * 0.800);
  float r_g = 0.5 + 0.5 * cos(TAU * P * 1.000);
  float r_b = 0.5 + 0.5 * cos(TAU * P * 1.230);
  vec3 rc = vec3(r_r, r_g, r_b);

  float Sy = ss(150.0, 640.0, Y) * (1.0 - ss(1740.0, 2240.0, Y));
  float Au = (0.80 * exp(-u / 250.0) + 0.20 * exp(-u / 780.0)) * (1.0 - ss(700.0, 900.0, u));
  float coh = exp(-u / 640.0);

  float Yw = Y + 60.0 * (fb2(vec2(0.37 * X, 0.37 * Y), 300.0) - 0.5);
  float bow = 0.14 * pow(max(u, 0.0) / 300.0, 1.25);
  float ph_n = ((Yw - 196.0) / 236.0) * (1.0 + bow) - 0.26 * pow(max(u, 0.0) / 300.0, 0.8);
  float Vn = 0.5 + 0.5 * cos(TAU * ph_n);
  float nid = floor(ph_n + 0.5);
  float life = 0.45 + 0.55 * vn(vec2(nid * 3.17 + 1.3, 7.7));
  float Vn_s = pow(Vn, 3.4) * life;
  float mot = 0.62 + 0.38 * fb3(vec2(0.33 * X, 0.33 * Y), 280.0);
  float env = Au * Sy * (0.60 + 0.40 * Vn_s) * mot;

  const vec3 PEARL = vec3(1.000, 0.960, 0.910);
  const vec3 COOL = vec3(0.700, 0.930, 1.000);
  const vec3 WARM = vec3(1.000, 0.800, 0.560);
  const vec3 EDGE = vec3(0.560, 0.940, 0.800);
  const vec3 GLARE = vec3(0.760, 0.870, 1.000);
  const vec3 BEAD = vec3(1.000, 0.930, 0.800);
  const vec3 GLASS = vec3(0.0050, 0.0080, 0.0135);
  vec3 tint = sidev > 0.0 ? WARM : COOL;

  vec3 field = env * (PEARL * (0.46 + 0.54 * r_g) * 0.082 + tint * (rc + vec3(0.14)) * 0.92 * coh * 0.21);
  field += PEARL * (Au * Sy * pow(Vn, 9.0) * life * 0.040);
  float thread = pow(Vn, 40.0) * life * Sy * (0.12 + 0.88 * exp(-u / 250.0));
  field += PEARL * (thread * 0.082);
  field += PEARL * (Au * Sy * (0.35 + 0.65 * Vn_s) * 0.040);

  vec3 img = field * pane;

  // ================================================================ 2 . the seam and its beads
  float Sy_seam = ss(188.0, 426.0, Y) * (1.0 - ss(1890.0, 2170.0, Y));
  float sway = 0.88 + 0.12 * sin(Y / 210.0 + 0.5) + 0.12 * (fb2(vec2(0.2 * X, 0.5 * Y), 260.0) - 0.5);
  float seamI = (0.40 * exp(-pow(u / 1.9, 2.0)) * sway + 0.075 * exp(-pow(u / 20.0, 2.0)) + 0.026 * exp(-u / 130.0)) * Sy_seam;
  img += PEARL * (seamI * 0.72);
  float b6 = pow(Vn, 6.0) * life * Sy_seam;
  img += BEAD * ((exp(-pow(u / 3.2, 2.0)) * 0.50 + exp(-pow(u / 10.0, 2.0)) * 0.08) * b6);
  float mist = exp(-u / 240.0) * Sy_seam * pow(Vn, 2.0);
  img += vec3(0.055, 0.048, 0.040) * (mist * 0.55);

  // the two cut edges of the panes, kissing either side of the seam
  {
    float d1 = X - (xs - 8.5);
    float d2 = X - (xs + 8.5);
    float bcore = (exp(-pow(d1 / 1.5, 2.0)) + exp(-pow(d2 / 1.5, 2.0))) * Sy_seam * sway;
    float bhalo = (exp(-pow(d1 / 7.0, 2.0)) + exp(-pow(d2 / 7.0, 2.0))) * Sy_seam * 0.22;
    img += (0.55 * EDGE + 0.45 * PEARL) * (bcore * 0.30 + bhalo * 0.30);
  }

  // ================================================================ 3 . the ghost reflections of the seam inside each pane
  {
    vec3 ghostCol = sidev > 0.0 ? (0.55 * PEARL + 0.45 * WARM) : (0.60 * PEARL + 0.40 * COOL);
    float vn2 = 0.55 + 0.45 * pow(Vn, 2.0);
    float gg = 0.0;
    float gd;
    gd = X - (xs + sidev * 120.0);
    gg += exp(-pow(gd / 2.0, 2.0)) * 0.30 * Sy_seam * vn2 + exp(-pow(gd / 10.0, 2.0)) * 0.30 * 0.16 * Sy_seam;
    gd = X - (xs + sidev * 250.0);
    gg += exp(-pow(gd / 2.6, 2.0)) * 0.16 * Sy_seam * vn2 + exp(-pow(gd / 13.0, 2.0)) * 0.16 * 0.16 * Sy_seam;
    gd = X - (xs + sidev * 400.0);
    gg += exp(-pow(gd / 3.4, 2.0)) * 0.085 * Sy_seam * vn2 + exp(-pow(gd / 17.0, 2.0)) * 0.085 * 0.16 * Sy_seam;
    gd = X - (xs + sidev * 560.0);
    gg += exp(-pow(gd / 4.6, 2.0)) * 0.045 * Sy_seam * vn2 + exp(-pow(gd / 23.0, 2.0)) * 0.045 * 0.16 * Sy_seam;
    img += ghostCol * (gg * pane * 0.55);
  }

  // ================================================================ 4 . the body of the glass
  float glassL = 0.65 + 0.55 * ss(xs - 520.0, xs, X);
  float glassR = 0.65 + 0.55 * ss(xs + 520.0, xs, X);
  img += (GLASS * glassL * mL + GLASS * glassR * mR) * 1.15;

  // slanted window reflection sliding diagonally across each pane
  float dL = (X - 168.0) * 0.63 + (Y - 240.0) * 0.78;
  float bandL = exp(-pow((dL - 640.0) / 190.0, 2.0)) + 0.55 * exp(-pow((dL - 1010.0) / 70.0, 2.0))
              + 0.40 * exp(-pow((dL - 1180.0) / 34.0, 2.0));
  float dR = (1632.0 - X) * 0.60 + (Y - 250.0) * 0.80;
  float bandR = exp(-pow((dR - 760.0) / 210.0, 2.0)) + 0.50 * exp(-pow((dR - 1180.0) / 80.0, 2.0));
  float gnoise = 0.75 + 0.25 * fb2(vec2(0.4 * X, 0.4 * Y), 420.0);
  img += GLARE * (bandL * mL * (0.50 + 0.50 * Sy) * gnoise * 0.030 + bandR * mR * (0.50 + 0.50 * Sy) * gnoise * 0.024);
  img += GLARE * (exp(-pow((X - (xl + 70.0)) / 26.0, 2.0)) * mL * (0.5 + 0.5 * ss(300.0, 1900.0, Y)) * 0.016
                + exp(-pow((X - (xr - 80.0)) / 30.0, 2.0)) * mR * (0.5 + 0.5 * ss(300.0, 1900.0, Y)) * 0.013);

  // ================================================================ 5 . the cut edges of the glass
  {
    float d = X - xl;
    vec3 v = EDGE * (exp(-pow(d / 1.7, 2.0)) * 0.34 + exp(-pow(d / 13.0, 2.0)) * 0.050);
    v.r += 0.55 * exp(-pow((d + 1.9) / 1.7, 2.0)) * 0.20;
    v.b += 0.55 * exp(-pow((d - 1.9) / 1.7, 2.0)) * 0.20;
    img += v * (mTopL * mBotL);
    d = X - xr;
    v = EDGE * (exp(-pow(d / 1.7, 2.0)) * 0.34 + exp(-pow(d / 13.0, 2.0)) * 0.050);
    v.r += 0.55 * exp(-pow((d + 1.9) / 1.7, 2.0)) * 0.20;
    v.b += 0.55 * exp(-pow((d - 1.9) / 1.7, 2.0)) * 0.20;
    img += v * (mTopR * mBotR);
  }
  {
    float ml = ss(-4.0, 4.0, X - xl) * ss(-4.0, 4.0, xs - X);
    float mr = ss(-4.0, 4.0, X - xs) * ss(-4.0, 4.0, xr - X);
    float dl;
    float e = 0.0;
    dl = Y - topL; e += (exp(-pow(dl / 1.6, 2.0)) * 0.26 + exp(-pow(dl / 11.0, 2.0)) * 0.26 * 0.14) * ml;
    dl = Y - topR; e += (exp(-pow(dl / 1.6, 2.0)) * 0.26 + exp(-pow(dl / 11.0, 2.0)) * 0.26 * 0.14) * mr;
    dl = Y - 2170.0; e += (exp(-pow(dl / 1.6, 2.0)) * 0.20 + exp(-pow(dl / 11.0, 2.0)) * 0.20 * 0.14) * ml;
    dl = Y - 2170.0; e += (exp(-pow(dl / 1.6, 2.0)) * 0.20 + exp(-pow(dl / 11.0, 2.0)) * 0.20 * 0.14) * mr;
    img += EDGE * (e * 0.85);
  }

  // ================================================================ 6 . the ground
  {
    float dc = ss(0.0, 1.0, Y / 2400.0);
    vec3 ground = mix(vec3(0.0038, 0.0058, 0.0150), vec3(0.0012, 0.0016, 0.0048), ss(0.0, 0.20, dc));
    ground += vec3(0.006, 0.008, 0.014) * (fb2(vec2(0.3 * X, 0.3 * Y), 620.0) * 0.6);
    float pool = exp(-pow((X - 900.0) / 420.0, 2.0) - pow((Y - 2210.0) / 105.0, 2.0));
    ground += vec3(0.022, 0.022, 0.030) * (pool * 0.60);
    img += ground * (1.0 - pane);
    float spill = exp(-pow((X - xs) / 150.0, 2.0)) * (exp(-pow((Y - 186.0) / 130.0, 2.0)) + 0.6 * exp(-pow((Y - 2210.0) / 120.0, 2.0)));
    img += vec3(0.050, 0.048, 0.048) * (spill * (1.0 - pane) * 0.55);
  }

  // ================================================================ 7 . motes of light, gathered where there is light
  {
    vec2 Wp = vec2(X, Y / 3.0);
    float litm = dot(img, vec3(0.30, 0.59, 0.11));
    float sp = 0.0;
    for (int L = 0; L < 2; L++) {
      float cs = (L == 0) ? 44.0 : 62.0;
      vec2 gp = Wp / cs + float(L) * 17.3;
      vec2 ci = floor(gp); vec2 cf = fract(gp) - 0.5;
      float hh = h21(ci + float(L) * 17.3 + 4.2);
      vec2 off = (vec2(h21(ci + 3.1), h21(ci + 7.7)) - 0.5) * 0.62;
      float d = length(cf - off);
      float rad = (L == 0) ? (0.030 + 0.022 * h21(ci + 1.3)) : (0.020 + 0.015 * h21(ci + 5.9));
      float grain = (1.0 - ss(rad, rad + 0.02, d)) * step((L == 0) ? 0.55 : 0.70, hh);
      sp += grain * ((L == 0) ? 1.0 : 0.6) * (0.45 + 0.55 * h21(ci + 9.1));
    }
    img += PEARL * (sp * clamp(litm * 2.6, 0.0, 1.0) * 0.42);
  }

  // ================================================================ 8 . finish: ACES, saturation, gamma, S-curve, vignette, grain
  img = aces3(img * 1.17);
  float lum = dot(img, vec3(0.30, 0.59, 0.11));
  img = max(lum + (img - lum) * 1.18, 0.0);
  img = pow(clamp(img, 0.0, 1.0), vec3(1.0 / 2.2));
  img = img * img * (3.0 - 2.0 * img) * 0.46 + img * 0.54;
  float rv = sqrt(pow((X - 900.0) / (1800.0 * 0.72), 2.0) + pow((Y - 1200.0) / (2400.0 * 0.72), 2.0));
  img *= 1.0 - 0.50 * ss(0.50, 1.30, rv);
  img += (h21(floor(gl_FragCoord.xy * vec2(0.7, 0.7))) - 0.5) * 0.010;
  gl_FragColor = vec4(clamp(img, 0.0, 1.0), 1.0);
}
      `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 65 wall painting */
// The side walls of room LXXI are painted in the shader itself: the dark, weathered oak face of a closed door.
// Four vertical boards of old oak carry broad banded grain, growth-ring lines, fine fibres, pores and dark seams,
// worn paler in a round patch where hands have touched it and stained by old water below. Set into the wood is an
// oval brass escutcheon: a raised bead ring and an incised groove, an inner oval boss, two slotted brass screws above
// and below, twenty-six dents, straight grazes and arcs swung round the keyhole by old keys, blue-green verdigris
// settled in the grooves and hollows, and a small teardrop keyhole cover hinged above and swung open 85° to the
// left, blackened by age and leaving its soft shadow on the plate. In the heart of the plate the keyhole — a round
// bulb of radius 40 px and a tapering slot — glows with warm cream afternoon light, four nested blooms halo the hole.
// From the keyhole a narrow shaft takes the keyhole's own outline, round head and slender slot, down and to the right
// at 33.5° from vertical, swelling to 2.5× its size across the dark door, the union of every copy being the convex
// hull of the keyhole and its landed copy. Inside the shaft the light weakens as 0.07 + 0.93·exp(−u/430), dust
// streaks run down it, and 817-odd golden grains glint only inside the light, with seven faint bokeh discs. The shaft
// lands as a keyhole-shaped pool of golden light on the floorboards at the lower right, haloed, and the cool dark
// room corners sink into a blue-black.

function keyholeLightWallMaterial() {
  // room 65 — light inside the keyhole: oak door, brass escutcheon, keyhole glow, shaft, pool, golden dust.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
precision highp float;
uniform float uW; uniform float uH; varying vec2 vUv;

float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm3(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a * vn(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return s; }
float gs(float t, float s){ t = t / s; return exp(-t * t); }
float ss(float a, float b, float x){ return smoothstep(a, b, x); }

const float PI = 3.14159265;
// one world unit ≈ 340 artwork pixels of the 1800 × 2400 plate
const float PXU = 340.0;
const vec2 E = vec2(-1.00, 1.40);       // centre of the brass escutcheon
const vec2 K = vec2(-1.00, 1.412);      // centre of the round bulb of the keyhole
const vec2 DIR = vec2(0.552, -0.834);   // the shaft's direction: 33.5° from vertical, down-right
const vec2 NRM = vec2(0.834, 0.552);
const float SLEN = 3.624;               // 1232 px
const vec2 POOL = K + DIR * SLEN;       // the keyhole-shaped pool where the shaft lands
const float BULB = 0.1176;              // 40 px
const float SLOT = 0.4618;              // 157 px from the bulb centre to the slot tip
const float S2 = 2.5;                   // the pool is 2.5× the keyhole

// inside-depth of a keyhole (1 at the centre, 0 at the rim; negative outside)
float kh(vec2 q){
  float f = 1.0 - length(q) / BULB;
  if (q.y < 0.0 && q.y > -SLOT) {
    float t = clamp(-q.y / SLOT, 0.0, 1.0);
    float hw = (24.0 * pow(max(1.0 - pow(t, 1.15), 0.0), 0.85) + 1.2) / PXU;
    float fs = 1.0 - abs(q.x) / hw;
    f = max(f, fs * ss(-SLOT, -SLOT + 0.05, q.y));
  }
  return f;
}

// the shaft: the convex hull of the keyhole and its 2.5× copy landed on the floor (every intermediate outline is an affine blend of the two)
float hullDist(vec2 p){
  float dd = 1e3;
  dd = min(dd, dot(p, vec2(0.99144, 0.13053)) - (-0.92381));
  dd = min(dd, dot(p, vec2(0.96915, 0.24649)) - (-0.73880));
  dd = min(dd, dot(p, vec2(0.96427, 0.26494)) - (-0.71598));
  dd = min(dd, dot(p, vec2(0.88100, 0.47312)) - (-0.43464));
  dd = min(dd, dot(p, vec2(-0.00000, 1.00000)) - (-2.76467));
  dd = min(dd, dot(p, vec2(-0.96427, 0.26493)) - (-1.70541));
  dd = min(dd, dot(p, vec2(-0.96915, 0.24649)) - (-1.66033));
  dd = min(dd, dot(p, vec2(-0.99144, 0.13053)) - (-1.49341));
  dd = min(dd, dot(p, vec2(-0.99144, -0.13053)) - (-1.07305));
  dd = min(dd, dot(p, vec2(-0.92388, -0.38268)) - (-0.59944));
  dd = min(dd, dot(p, vec2(-0.80620, -0.59164)) - (-0.14601));
  dd = min(dd, dot(p, vec2(-0.79335, -0.60876)) - (-0.18271));
  dd = min(dd, dot(p, vec2(-0.60876, -0.79335)) - (-0.62791));
  dd = min(dd, dot(p, vec2(-0.38268, -0.92388)) - (-1.03826));
  dd = min(dd, dot(p, vec2(-0.13053, -0.99144)) - (-1.38580));
  dd = min(dd, dot(p, vec2(0.13053, -0.99144)) - (-1.64686));
  dd = min(dd, dot(p, vec2(0.38268, -0.92388)) - (-1.80362));
  dd = min(dd, dot(p, vec2(0.60876, -0.79335)) - (-1.84543));
  dd = min(dd, dot(p, vec2(0.79335, -0.60876)) - (-1.76942));
  dd = min(dd, dot(p, vec2(0.92388, -0.38268)) - (-1.58078));
  dd = min(dd, dot(p, vec2(0.99144, -0.13053)) - (-1.29236));
  return dd;
}

// the keyhole cover, swung open 85° to the left from its hinge above the plate
float coverMask(vec2 q){
  vec2 H = E + vec2(0.0, 0.182);
  vec2 dC = vec2(-0.996, -0.087);
  vec2 nC = vec2(-dC.y, dC.x);
  vec2 r = q - H;
  float t = dot(r, dC) / 0.335;
  float v = dot(r, nC);
  if (t < 0.0 || t > 1.0) return 0.0;
  float hw = 0.097 * pow(sin(PI * pow(t, 0.72)), 0.85);
  return 1.0 - ss(hw - 0.010, hw + 0.010, abs(v));
}

void main(){
  vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
  vec2 q = p - E;
  vec2 k = p - K;          // relative to the keyhole bulb

  // ---------------------------------------------------------------- the oak door: boards, grain, pores, seams
  float wx = p.x + 0.028 * sin(p.y * 0.9 + 1.0) + 0.012 * sin(p.y * 2.3 + 0.4);
  float bw = 1.30;
  float bf = fract(wx / bw);
  float bi = floor(wx / bw);
  float bseed = h21(vec2(bi, 3.7));
  float seamD = min(bf, 1.0 - bf) * bw;

  float broad = fbm3(vec2(bi * 5.1 + wx * 1.1, p.y * 0.55 + bi * 2.3));
  float band  = 0.5 + 0.5 * sin((p.y * 0.75 + broad * 2.6 + bi * 1.9) * 7.0);
  float rings = 0.5 + 0.5 * sin(wx * 92.0 + 4.0 * vn(vec2(bi * 2.0, p.y * 0.7)) + broad * 6.0);
  rings = ss(0.86, 1.0, rings) * ss(0.30, 0.62, vn(vec2(bi * 1.7 + 3.0, p.y * 1.1)));
  float fibre = vn(vec2(wx * 190.0, p.y * 2.7 + bi * 4.0));
  float pore  = ss(0.80, 0.93, vn(vec2(wx * 120.0 + bi * 9.0, p.y * 21.0)));
  float groove = 1.0 - ss(0.004, 0.022, seamD);
  float lip = gs(seamD - 0.030, 0.012) * step(bf, 0.5) * 0.5;

  vec3 oak = mix(vec3(0.066, 0.040, 0.022), vec3(0.118, 0.074, 0.040), broad);
  oak *= 0.80 + 0.40 * bseed;
  oak += vec3(0.045, 0.028, 0.014) * band * (0.5 + 0.5 * broad);
  oak += vec3(0.055, 0.036, 0.018) * rings;
  oak *= 0.82 + 0.36 * fibre;
  oak *= 1.0 - 0.38 * pore;
  oak *= 1.0 - 0.62 * groove;
  oak += vec3(0.10, 0.068, 0.036) * lip;

  // hand-wear around the plate: paler and a little greyer (660 × 600 px); a faint water stain below it
  float wear = 1.0 - ss(0.80, 1.0, length(q / vec2(0.97, 0.88)));
  oak = mix(oak, oak * 0.75 + vec3(0.105, 0.085, 0.062), wear * 0.45);
  float stain = ss(0.45, 0.75, vn(vec2(p.x * 9.0, p.y * 0.45 + 3.1))) * (1.0 - ss(0.15, 0.85, p.y)) * (1.0 - wear);
  oak *= 1.0 - 0.22 * stain;

  // the keyhole's point light on the oak: 1/(1+(d/90px)^2) + 0.20/(1+(d/430px)^2)
  float dK = length(k);
  float att = 1.0 / (1.0 + pow(dK / 0.265, 2.0)) + 0.20 / (1.0 + pow(dK / 1.265, 2.0));
  vec3 keyCol = vec3(1.00, 0.80, 0.52);
  vec3 col = oak * (vec3(0.50, 0.54, 0.66) * 0.20 + keyCol * (0.82 * att * 2.10));

  // ---------------------------------------------------------------- the brass escutcheon
  vec2 ea = vec2(0.40, 0.729);
  float er = pow(pow(abs(q.x) / ea.x, 2.3) + pow(abs(q.y) / ea.y, 2.3), 1.0 / 2.3);
  float plate = 1.0 - ss(0.975, 1.01, er);
  float bead = ss(0.835, 0.862, er) * (1.0 - ss(0.930, 0.958, er));      // raised bead ring (0.845–0.948)
  float grooveR = ss(0.752, 0.775, er) * (1.0 - ss(0.822, 0.846, er));   // incised groove (0.768–0.838)

  vec2 bq = (q - vec2(0.0, -0.129)) / vec2(0.265, 0.429);
  float br = pow(pow(abs(bq.x), 2.3) + pow(abs(bq.y), 2.3), 1.0 / 2.3);
  float boss = 1.0 - ss(0.96, 1.03, br);
  float grooveB = ss(1.00, 1.05, br) * (1.0 - ss(1.10, 1.16, br));

  // two slotted brass screws above and below the keyhole
  float screw = 0.0; float slot = 0.0;
  for (int i = 0; i < 2; i++) {
    float sy = (i == 0) ? 0.606 : -0.606;
    vec2 sq = q - vec2(0.0, sy);
    float sr = length(sq) / 0.0456;
    screw = max(screw, 1.0 - ss(0.94, 1.04, sr));
    slot = max(slot, (1.0 - ss(0.004, 0.008, abs(sq.y))) * (1.0 - ss(0.032, 0.038, abs(sq.x))) * (1.0 - ss(0.9, 1.0, sr)));
  }

  // arcs swung round the keyhole and straight grazes, where old keys wore the brass bright
  float arcs = 0.0;
  for (int i = 0; i < 11; i++) {
    float fi = float(i);
    float ri = 0.14 + 0.38 * h21(vec2(fi, 2.3));
    float a0 = 6.283 * h21(vec2(fi, 4.1));
    float aw = 0.5 + 1.3 * h21(vec2(fi, 6.7));
    float ang = atan(k.y, k.x);
    float da = abs(mod(ang - a0 + PI, 2.0 * PI) - PI);
    arcs = max(arcs, gs(length(k) - ri, 0.004) * (1.0 - ss(aw, aw + 0.15, da)));
  }
  float scratches = 0.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float a = h21(vec2(fi, 11.3)) * PI;
    vec2 d = vec2(cos(a), sin(a));
    vec2 n2 = vec2(-d.y, d.x);
    float off = (h21(vec2(fi, 13.7)) - 0.5) * 0.6;
    float t2 = dot(q, d);
    float v2 = dot(q, n2) - off;
    scratches = max(scratches, gs(v2, 0.0035) * (1.0 - ss(0.20, 0.45, abs(t2))) * ss(0.55, 0.75, vn(vec2(t2 * 40.0, fi * 3.0))));
  }

  // verdigris settles in the grooves and the hollows of the rim
  float verd = clamp(grooveR * 0.9 + grooveB * 0.8 + ss(0.86, 0.99, er) * 0.5, 0.0, 1.0) * ss(0.42, 0.72, vn(q * 36.0 + vec2(4.0, 1.0)));
  verd = clamp(verd + ss(0.55, 0.8, vn(q * 55.0 + 7.0)) * grooveR, 0.0, 1.0);

  // brass: brightest toward the keyhole and the lower half, dark tarnish toward the rim
  float worn = clamp((1.0 - ss(0.10, 0.62, er)) * (0.55 + 0.45 * (1.0 - ss(-0.55, 0.35, q.y))) + 0.40 * bead + 0.30 * boss, 0.0, 1.0);
  worn = clamp(worn + 0.35 * arcs + 0.45 * scratches, 0.0, 1.0);
  vec3 brass = mix(vec3(0.125, 0.080, 0.036), vec3(0.86, 0.68, 0.34), worn);
  float prox = clamp(gs(length(k), 0.42) * 0.65 + att * 0.45, 0.0, 1.3);
  brass *= 0.50 + 0.85 * prox;
  brass *= 1.0 + 0.22 * bead - 0.55 * grooveR - 0.45 * grooveB - 0.40 * groove;
  brass *= 1.0 - 0.55 * slot;
  brass = mix(brass, vec3(0.12, 0.32, 0.26) * (0.45 + 0.7 * prox), verd * 0.85);
  brass += vec3(0.35, 0.26, 0.12) * screw * 0.35;

  // the cover: blackened by age, bright on the worn edge; its soft shadow falls (9 px left, 5 px down)
  float cov = coverMask(q);
  float covS = coverMask(q + vec2(0.0265, 0.0147));
  float hinge = 1.0 - ss(0.027, 0.034, length(q - (E + vec2(0.0, 0.182))));
  vec3 covCol = mix(vec3(0.070, 0.052, 0.028), vec3(0.62, 0.48, 0.24), 0.25 * worn + 0.35 * ss(0.0, 0.3, cov));
  covCol *= 0.7 + 0.9 * clamp(att, 0.0, 1.0);

  vec3 plateCol = mix(brass, covCol, cov);
  plateCol = mix(plateCol, mix(vec3(0.16, 0.12, 0.05), vec3(0.55, 0.42, 0.20), hinge), hinge);
  plateCol *= 1.0 - 0.55 * (covS * (1.0 - cov));
  col = mix(col, plateCol, plate);

  // the keyhole itself: warm cream light from beyond the door, 0.30 + 1.02·core, with four nested blooms
  float qk = kh(k);
  float inK = ss(0.0, 0.035, qk);
  vec3 holCol = vec3(1.00, 0.93, 0.74) * (0.30 + 1.02 * clamp(qk, 0.0, 1.0));
  col = mix(col, holCol, inK);
  col += vec3(0.90, 0.72, 0.38) * gs(qk, 0.075) * 0.45 * plate;   // the bright worn brass lip
  float bloom = 0.95 * gs(dK, 0.045) + 0.52 * gs(dK, 0.14) + 0.28 * gs(dK, 0.42) + 0.12 * gs(dK, 1.10);
  col += vec3(1.00, 0.86, 0.60) * bloom * 0.38;

  // ---------------------------------------------------------------- the shaft: the keyhole's outline carried 33.5° down-right to the pool
  float poolF = kh((p - POOL) / S2);
  float u = clamp(dot(k, DIR), 0.0, SLEN);
  float v = dot(k, NRM);
  float fall = 0.07 + 0.93 * exp(-u / 1.265);
  float streak = 0.80 + 0.34 * vn(vec2(v * 24.0, u * 0.85));
  float hd = hullDist(p);
  float shaftBody = ss(-0.014, 0.020, hd);
  float shaftEdge = ss(-0.12, -0.010, hd) * (1.0 - shaftBody);
  col += vec3(1.00, 0.80, 0.46) * shaftBody * fall * streak * 0.44;
  col += vec3(1.00, 0.76, 0.42) * shaftEdge * fall * 0.10;
  // the pool where the shaft lands (the floorboards' own grain survives under it)
  float poolM = ss(0.0, 0.22, poolF);
  float poolHalo = gs(poolF, 0.12);
  col = mix(col, col * 1.2 + vec3(1.00, 0.78, 0.40) * 0.62 * (0.72 + 0.28 * streak), poolM);
  col += vec3(1.00, 0.72, 0.36) * poolHalo * 0.16;

  // ---------------------------------------------------------------- golden dust: only inside the shaft and the pool
  float lit = max(shaftBody * fall, poolM * 0.9);
  float dust = 0.0;
  for (int L = 0; L < 2; L++) {
    float gg = (L == 0) ? 44.0 : 82.0;
    vec2 g = p * gg;
    vec2 ci = floor(g); vec2 cf = fract(g) - 0.5;
    float hh = h21(ci + float(L) * 31.7);
    vec2 off = (vec2(h21(ci + 3.1), h21(ci + 7.7)) - 0.5) * 0.55;
    float d = length(cf - off);
    float rad = (L == 0) ? (0.10 + 0.07 * h21(ci + 1.3)) : (0.06 + 0.045 * h21(ci + 5.9));
    float grain = (1.0 - ss(rad, rad + 0.025, d)) * step((L == 0) ? 0.55 : 0.68, hh);
    dust += grain * ((L == 0) ? 1.0 : 0.65) * (0.45 + 0.55 * h21(ci + 9.1));
  }
  col += vec3(1.00, 0.79, 0.40) * dust * pow(clamp(lit, 0.0, 1.0), 1.35) * 0.95;
  // seven soft bokeh discs, only where the shaft is dense
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    vec2 c = K + DIR * (0.55 + 1.9 * h21(vec2(fi, 21.0))) + NRM * (h21(vec2(fi, 23.0)) - 0.5) * 0.5;
    float rr = 0.035 + 0.065 * h21(vec2(fi, 27.0));
    col += vec3(1.00, 0.82, 0.48) * gs(length(p - c) - rr, 0.014) * 0.11 * shaftBody;
  }

  // cool dark room: the corners sink into a blue-black
  float vg = smoothstep(0.0, 0.55, min(min(vUv.x, 1.0 - vUv.x) * 3.2, min(vUv.y, 1.0 - vUv.y) * 1.6));
  col *= 0.80 + 0.22 * vg;
  col = mix(col, col * vec3(0.72, 0.78, 0.95), (1.0 - vg) * 0.35);
  col += (h21(floor(gl_FragCoord.xy * vec2(0.7, 0.7))) - 0.5) * 0.012;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
      `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 64 wall painting */
// The side walls of room LXX are painted in the shader itself: the front of an old lime-plastered brick wall after
// rain. A deep zigzag crack comes down from the top and stops where the lower wall has fallen away in ragged steps —
// the peeled lime finish, a band of fine warm plaster, the coarse sandy render, and the red brick courses, three
// bricks missing to dark cavities, chips of broken corner and old limewash clinging under the break. Pale young moss
// creeps along the damp mortar joints and around the mouth of the crack, grey-green lichen discs sit on the lime,
// twenty hairlines and eight branches wander across it, crumbs of fallen plaster lie scattered on the brick, and from
// the fallen edge five young tendrils climb toward the shaft of late afternoon sunlight at the upper right — stems,
// alternating leaves with a pale midrib and a bead of dew on the young buds — their shadows falling to the lower left.

function firstTendrilWallMaterial() {
  // room 64 — the first tendril over the fallen wall: lime finish, three exposed steps, red brick, cracks, damp, moss, lichen, five tendrils and their leaves, sun shaft.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
precision highp float;
uniform float uW; uniform float uH; varying vec2 vUv;

float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm3(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a * vn(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return s; }
float gs(float t, float s){ t = t / s; return exp(-t * t); }
float ss(float a, float b, float x){ return smoothstep(a, b, x); }
vec2 rot2(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
float zig(float t){ return abs(fract(t) * 2.0 - 1.0) * 2.0 - 1.0; }

const float PI = 3.14159265;
// one world unit ≈ 294 artwork pixels (1800 × 2400 plate) — every feature below is scaled to this
const float BW = 0.90;      // brick length (264 px)
const float BH = 0.335;     // brick course height (98 px + joint 14 px)
const float JW = 0.030;     // half of the 14 px mortar joint
const float YTOP = 2.70;

// the broken edge: y of the fallen plaster line (lime above; plaster band, render band, brick below)
float breakY(float x){
  return -0.34 - 0.030 * x + 0.235 * sin(0.89 * x + 3.40) + 0.130 * sin(2.45 * x + 7.50) + 0.070 * sin(6.25 * x + 0.50);
}
// the heavy zigzag crack — x as a function of y, from the top of the wall down to the break
float crackX(float y){
  return -1.62 + 0.035 * (YTOP - y) + 0.255 * zig(y * 1.02 + 0.15) + 0.095 * zig(y * 2.35 + 0.55) + 0.040 * sin(y * 13.0 + 0.7);
}

// distance to a quadratic Bezier sampled in twelve straight pieces: (distance, t along, signed sideways offset)
vec3 quadD(vec2 p, vec2 A, vec2 B, vec2 C){
  vec3 best = vec3(1e3, 0.0, 0.0);
  vec2 qa = A;
  for (int i = 0; i < 12; i++) {
    float t0 = float(i) / 12.0, t1 = float(i + 1) / 12.0;
    float u1 = 1.0 - t1;
    vec2 qb = u1 * u1 * A + 2.0 * u1 * t1 * B + t1 * t1 * C;
    vec2 ba = qb - qa, pa = p - qa;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    float d = length(pa - ba * h);
    if (d < best.x) {
      best.x = d; best.y = mix(t0, t1, h);
      vec2 tg = normalize(ba + vec2(1e-6, 0.0));
      best.z = dot(pa - ba * h, vec2(-tg.y, tg.x));
    }
    qa = qb;
  }
  return best;
}
vec2 qbez(vec2 A, vec2 B, vec2 C, float t){ float u = 1.0 - t; return u * u * A + 2.0 * u * t * B + t * t * C; }
vec2 qtan(vec2 A, vec2 B, vec2 C, float t){ return normalize(2.0 * (1.0 - t) * (B - A) + 2.0 * t * (C - B) + vec2(1e-5, 0.0)); }

// a branch from the crack: quadratic, tapered
float branchM(vec2 p, vec2 A, vec2 B, vec2 C, float w0, float w1){
  vec3 q = quadD(p, A, B, C);
  float w = mix(w0, w1, q.y);
  return 1.0 - ss(w * 0.45, w + 0.006, q.x);
}

// shared light for the tendrils (set in main)
float gSun, gBeam, gHaze;

// one tendril: stem, alternating leaves, midribs, dew. res = (stem, leaf, rib, dew); lcol = accumulated leaf colour
void tendril(vec2 p, vec2 A, vec2 B, vec2 C, float w0, float wmin, float leafMax, float nLeaves, float seed, inout vec4 res, inout vec3 lcol){
  vec3 q = quadD(p, A, B, C);
  float t = q.y;
  float rad = (w0 - wmin) * pow(max(1.0 - t, 0.0), 0.70) + wmin;
  float stem = (1.0 - ss(rad * 0.72, rad * 1.18, q.x)) * ss(-0.004, 0.010, t);
  res.x = max(res.x, stem * (0.72 + 0.28 * clamp(q.z / max(rad, 1e-4), -1.0, 1.0)));

  for (int i = 0; i < 11; i++) {
    if (float(i) >= nLeaves) break;
    float fi = float(i);
    float lt = mix(0.10, 0.95, (fi + 0.5) / nLeaves) + 0.014 * sin(seed * 7.0 + fi * 2.3);
    lt = clamp(lt, 0.02, 0.985);
    vec2 Q = qbez(A, B, C, lt);
    vec2 tg = qtan(A, B, C, lt);
    float side = mod(fi, 2.0) < 0.5 ? 1.0 : -1.0;
    float ang = side * (0.86 + 0.22 * sin(seed * 3.1 + fi * 1.7));
    vec2 dir = rot2(tg, ang);
    float ell = leafMax * (0.42 + 0.58 * ss(0.06, 0.52, lt)) * (0.86 + 0.14 * sin(fi * 2.1 + seed));
    vec2 d = p - Q;
    float s = dot(d, dir) / ell;
    float nx = dot(d, vec2(-dir.y, dir.x));
    nx -= 0.20 * ell * s * s * side;         // gentle bend along the blade
    float sc = clamp(s, 0.0, 1.0);
    float hw = 0.60 * ell * pow(sc, 0.42) * pow(max(1.0 - sc, 0.0), 0.62);
    float inside = step(0.0, s) * step(s, 1.0);
    float leaf = inside * (1.0 - ss(hw * 0.78, hw * 1.06 + 1e-5, abs(nx)));
    float rib = inside * gs(nx, max(hw * 0.17, 0.0018)) * ss(0.05, 0.30, sc) * ss(1.0, 0.72, sc);
    float nl = abs(nx) / max(hw, 1e-4);
    float lean = 0.5 + 0.5 * sign(nx) * side;    // which half turns toward the light
    // leaf colour: dark green at the base → light green at the tip; one half catches the sun
    vec3 lc = mix(vec3(0.095, 0.185, 0.045), vec3(0.270, 0.400, 0.105), sc);
    lc *= (0.58 + 0.20 * lean) + (0.52 + 0.30 * lean) * gSun;
    lc *= 0.86 + 0.28 * ss(0.15, 0.75, sc);
    lc *= 1.0 + 0.55 * rib;
    lc += vec3(0.50, 0.58, 0.20) * (0.42 * gBeam + 0.10 * gHaze) * ss(0.05, 0.9, sc);
    lc *= 0.90 + 0.20 * vn(p * 130.0 + fi);       // 3–5 px leaf texture
    float lcov = clamp(leaf * (0.72 + 0.28 * lean) * 1.5, 0.0, 1.0);
    res.y = max(res.y, lcov);
    res.z = max(res.z, rib * leaf);
    lcol = mix(lcol, lc, lcov);

    // a bead of dew on some of the young leaves
    float hb = h21(vec2(seed + 4.1, fi * 3.7 + 1.0));
    if (hb > 0.55 && inside > 0.5) {
      float sb = 0.32 + 0.36 * fract(hb * 7.3);
      float nb = (h21(vec2(seed + fi, 2.2)) - 0.5) * 1.1 * hw;
      float r0 = 0.010 + 0.008 * fract(hb * 13.1);
      vec2 dd = vec2((s - sb) * ell, nx - nb);
      float bead = 1.0 - ss(r0 * 0.55, r0 * 1.25, length(dd));
      res.w = max(res.w, bead * leaf);
    }
  }
}

// all five tendrils: res = (stem, leaf, rib, dew), lcol = leaf colour
void tendrilField(vec2 p, out vec4 res, out vec3 lcol){
  res = vec4(0.0); lcol = vec3(0.0);
  // T1 — the leading, largest tendril, a quiet S climbing from the crack mouth into the sun
  tendril(p, vec2(-1.50, -0.42), vec2(1.30, 2.30), vec2(1.20, 1.32), 0.0185, 0.0038, 0.215, 11.0, 1.7, res, lcol);
  // T2 — from the fallen edge right of the crack, up into the sun
  tendril(p, vec2(0.19, -0.47), vec2(2.75, 1.715), vec2(2.39, 1.00), 0.0150, 0.0035, 0.165, 9.0, 3.3, res, lcol);
  // T3 — a small one from the lower left
  tendril(p, vec2(-2.26, -0.30), vec2(-1.255, 0.78), vec2(-0.83, 0.46), 0.0115, 0.0031, 0.125, 6.0, 5.1, res, lcol);
  // T4 — low, near the right
  tendril(p, vec2(1.57, -0.54), vec2(2.10, -0.365), vec2(2.43, -0.01), 0.0095, 0.0028, 0.097, 5.0, 7.9, res, lcol);
  // T5 — right of the crack mouth
  tendril(p, vec2(-0.76, -0.50), vec2(-0.435, -0.30), vec2(-0.05, -0.02), 0.0100, 0.0029, 0.103, 5.0, 9.4, res, lcol);
}

void main(){
  vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
  float x = p.x, y = p.y;

  // ================================================================== noise fields
  float nFine = vn(p * 62.0);
  float nPore = vn(p * 18.0 + 1.3);
  float nMed  = fbm3(p * 5.0 + 2.0);
  float nBig  = fbm3(p * 1.25 + 5.0);
  float gB    = fbm3(p * 0.42 + 9.0);
  float pm    = fbm3(p * 0.85 + vec2(3.0, 1.0));

  // ================================================================== the broken edge and the three steps
  float yb = breakY(x);
  yb += 0.030 * (vn(vec2(x * 6.5, 1.7)) - 0.5) + 0.016 * (vn(vec2(x * 17.0, 4.1)) - 0.5);
  float bw = mix(0.52, 1.48, 0.5 + 0.5 * sin(x * 1.45 + 0.7));
  bw *= 0.85 + 0.30 * vn(vec2(x * 1.3, 7.7));
  float d1 = 0.185 * bw;                        // fine plaster band
  float d2 = d1 + 0.082 * bw;                   // coarse render band beneath it
  float y1 = yb - d1, y2 = yb - d2;
  y1 += 0.022 * (vn(vec2(x * 11.0, 2.2)) - 0.5);
  y2 += 0.020 * (vn(vec2(x * 10.0, 5.5)) - 0.5);
  float mLime   = 1.0 - ss(yb + 0.006, yb - 0.006, y);
  float mFine   = ss(yb + 0.006, yb - 0.006, y) * ss(y1 - 0.008, y1 + 0.008, y);
  float mCoarse = ss(y1 + 0.006, y1 - 0.006, y) * ss(y2 - 0.008, y2 + 0.008, y);
  float mBrick  = ss(y2 + 0.008, y2 - 0.008, y);

  // ================================================================== light: late afternoon sun from the upper right
  vec2 sc = vec2(1.55, 1.28);
  vec2 sp = rot2(p - sc, 0.86);                       // long axis runs upper-right to lower-left
  float e1 = length(vec2(sp.x / 0.99, sp.y / 0.60));
  float beam = exp(-pow(e1 * e1, 1.2));
  float e2 = length(vec2(sp.x / 1.75, sp.y / 1.10));
  float haze = exp(-e2 * e2 * 1.15);
  // the broad warmer glow of the late afternoon upper right
  vec2 gp = (p - vec2(2.05, 1.65)) / vec2(3.30, 2.10);
  float gd = length(gp);
  float glow = ss(1.06, 0.72, gd);
  float sun = 0.74 + 0.32 * glow + 0.10 * beam + 0.04 * haze;
  // the far shadow corner at the upper left falls away
  float nproj = 0.46 * (x - 1.55) - 0.60 * (y - 1.28);
  sun *= 1.0 - 0.42 * ss(2.6, 4.2, -nproj);

  // ================================================================== the old lime finish
  vec3 lime = vec3(0.960, 0.905, 0.795);
  lime *= 0.91 + 0.18 * nBig;
  lime *= 0.94 + 0.12 * nMed;
  lime *= 0.95 + 0.10 * (nFine - 0.5);
  // trowel sweeps — great arcs centred far below the frame
  float trR = length(vec2(x * 0.95, y + 9.5));
  float trArc = sin(trR * 17.0 + 1.3 * sin(x * 0.9 + 0.4));
  float trBand = vn(vec2(trR * 1.55, 3.0));
  lime *= 0.978 + 0.044 * trArc * (0.35 + 0.65 * trBand);
  float trR2 = length(vec2(x * 0.9 + 0.7, y + 6.4));
  lime *= 0.988 + 0.024 * sin(trR2 * 22.0 + 0.8 * sin(x * 1.3));
  // lime grains and small pits (16 px)
  lime *= 0.93 + 0.14 * (nFine - 0.5) + 0.09 * (vn(p * 110.0) - 0.5);
  // the stucco relief: fine bumps lit from the upper right, embossed by a small offset
  float st1 = vn(p * 26.0 + 6.0) * 0.65 + vn(p * 54.0 + 2.0) * 0.35;
  float st2 = vn((p + vec2(0.014, -0.014)) * 26.0 + 6.0) * 0.65 + vn((p + vec2(0.014, -0.014)) * 54.0 + 2.0) * 0.35;
  lime *= 1.0 + 0.55 * (st1 - st2) * (0.45 + 0.55 * glow);
  float st3 = fbm3(p * 5.5 + 14.0);
  float st4 = fbm3((p + vec2(0.022, -0.022)) * 5.5 + 14.0);
  lime *= 1.0 + 0.55 * (st3 - st4);
  float pit = ss(0.80, 0.94, nPore) * ss(0.50, 0.72, vn(p * 6.3 + 2.0));
  lime *= 1.0 - 0.24 * pit;
  // faint grey-green age stains
  float age = ss(0.50, 0.80, fbm3(p * 0.45 + 12.0));
  lime = mix(lime, lime * vec3(0.86, 0.90, 0.82), 0.38 * age);

  // ================================================================== the fine plaster band
  vec3 fine = vec3(0.86, 0.775, 0.575);
  fine *= 0.92 + 0.16 * fbm3(p * 5.5 + 4.0);
  fine *= 0.95 + 0.10 * (nFine - 0.5);
  fine *= 1.0 - 0.12 * ss(0.6, 0.9, nPore);
  fine *= 0.86 + 0.24 * vn(p * 3.3 + 8.0);

  // ================================================================== the coarse sandy render
  vec3 rend = vec3(0.60, 0.47, 0.285);
  rend *= 0.86 + 0.28 * fbm3(p * 1.6 + 8.0);
  rend *= 0.84 + 0.30 * vn(p * 15.0 + 1.0);            // 20 px coarse grain
  rend *= 0.88 + 0.24 * (vn(p * 110.0 + 4.0) - 0.5);   // 2.6 px sand grain

  // ================================================================== the red brick courses
  float xw = x + 0.035 * sin(y * 2.2 + 0.5) + 0.014 * sin(y * 5.3 + 1.0);
  float yw = y + 0.026 * sin(x * 1.9 + 0.3) + 0.014 * sin(x * 4.1 + 1.7);
  float row = floor(yw / BH);
  float xo = xw + mod(row + 80.0, 2.0) * 0.5 * BW + 0.12 * (h21(vec2(row, 7.0)) - 0.5);
  float colI = floor(xo / BW);
  float fx = xo / BW - colI;
  float fy = yw / BH - row;
  vec2 bid = vec2(colI, row);
  float jx = min(fx, 1.0 - fx) * BW;
  float jy = min(fy, 1.0 - fy) * BH;
  float gn = 0.010 * (vn(vec2(x * 22.0, y * 16.0)) - 0.5) * 2.0;
  float jd = min(jx, jy) + gn;
  float joint = 1.0 - ss(JW * 0.45, JW * 1.05, jd);

  // one brick, its own colour
  float hb = h21(bid + vec2(3.7, 9.1));
  float hc = h21(bid + vec2(11.3, 2.9));
  vec3 bcol = vec3(0.600, 0.295, 0.155);
  if (hb > 0.28 && hb < 0.54) bcol = vec3(0.430, 0.200, 0.115);
  else if (hb >= 0.54 && hb < 0.72) bcol = vec3(0.330, 0.195, 0.130);
  else if (hb >= 0.72 && hb < 0.87) bcol = vec3(0.690, 0.335, 0.160);
  else if (hb >= 0.87) bcol = vec3(0.510, 0.260, 0.150);
  bcol *= 0.72 + 0.52 * h21(bid + vec2(5.9, 1.3));
  bcol *= 0.84 + 0.32 * (vn(p * 80.0) - 0.5);
  bcol *= 0.82 + 0.36 * fbm3(p * 3.5 + 2.0);
  bcol *= 1.0 + 0.12 * ss(0.62, 1.0, fy) - 0.12 * ss(0.36, 0.0, fy);
  // a broken corner on almost a quarter of the bricks — pale biscuit face showing
  float chip = 0.0;
  if (hc < 0.24) {
    float cx0 = h21(bid + vec2(8.1, 4.4)) < 0.5 ? 0.0 : 1.0;
    float cy0 = h21(bid + vec2(2.3, 6.6)) < 0.5 ? 0.0 : 1.0;
    vec2 cq = vec2((fx - cx0) * BW, (fy - cy0) * BH);
    float cd = length(vec2(cq.x / 0.26, cq.y / 0.115)) + 0.30 * (vn(p * 42.0) - 0.5);
    chip = 1.0 - ss(0.78, 1.02, cd);
  }
  vec3 chipCol = vec3(0.80, 0.62, 0.43) * (0.86 + 0.28 * vn(p * 70.0));
  bcol = mix(bcol, chipCol, chip * 0.92);

  // mortar joints
  vec3 jcol = vec3(0.33, 0.275, 0.205) * (0.80 + 0.36 * vn(p * 90.0)) * (0.90 + 0.16 * fbm3(p * 5.0 + 6.0));
  vec3 brick = mix(bcol, jcol, joint);
  // the brick sits proud of its mortar: a soft dark seam against the joint
  brick *= 1.0 - 0.30 * ss(JW * 1.0, JW * 1.9, jd) * (1.0 - ss(JW * 1.9, JW * 3.2, jd));
  // three bricks missing altogether — dark cavities
  float hole = 0.0;
  {
    float hd = max(abs(x - 3.33) - (BW * 0.5 - JW * 0.8), abs(y + 2.02) - (BH * 0.5 - JW * 0.6));
    hole = max(hole, ss(0.016, -0.016, hd));
    hd = max(abs(x + 2.33) - (BW * 0.5 - JW * 0.8), abs(y + 1.52) - (BH * 0.5 - JW * 0.6));
    hole = max(hole, ss(0.016, -0.016, hd));
    hd = max(abs(x - 0.75) - (BW * 0.5 - JW * 0.8), abs(y + 2.52) - (BH * 0.5 - JW * 0.6));
    hole = max(hole, ss(0.016, -0.016, hd));
  }
  // old limewash clinging just under the break, and lime dust veiling the brick
  float lw = ss(y2 - 0.26, y2 - 0.03, y) * (0.42 + 0.36 * vn(vec2(x * 7.0, y * 3.0)));
  brick = mix(brick, vec3(0.72, 0.66, 0.53), lw * 0.50 * (1.0 - 0.6 * joint));
  float dust = 0.40 * gs(max(y - y2, 0.0), 0.36);
  brick = mix(brick, vec3(0.70, 0.655, 0.55), dust);
  brick *= 0.55 + 0.45 * ss(-2.72, -0.55, y);

  // ================================================================== assemble the wall's albedo
  vec3 alb = lime;
  alb = mix(alb, fine, mFine);
  alb = mix(alb, rend, mCoarse);
  alb = mix(alb, brick, mBrick);
  // the step edges: a thin dark line where each layer sits on the next, a lifted pale lip just above
  float se0 = gs(y - yb, 0.013), se1 = gs(y - y1, 0.012), se2 = gs(y - y2, 0.012);
  alb *= 1.0 - 0.36 * se0 - 0.32 * se1 - 0.28 * se2;
  alb *= 1.0 + 0.12 * gs(y - (yb + 0.018), 0.016) + 0.09 * gs(y - (y1 + 0.017), 0.013) + 0.07 * gs(y - (y2 + 0.017), 0.013);
  // the broken shelf drops its shadow across the brick just under it (to the lower left)
  alb *= 1.0 - 0.32 * ss(y2 + 0.025, y2 - 0.04, y) * ss(y2 - 0.14, y2 - 0.03, y) * mBrick;

  vec3 col = alb * sun;
  // the coolest shade leans a touch blue
  col = mix(col * vec3(0.95, 0.985, 1.045), col, ss(0.70, 0.95, sun));

  // ================================================================== the heavy zigzag crack and its branches
  float yc = clamp(y, yb - 0.03, YTOP);
  float cx = crackX(yc);
  float cxd = (crackX(yc + 0.05) - crackX(yc - 0.05)) / 0.10;
  float dM = abs(x - cx) / sqrt(1.0 + cxd * cxd);
  dM += length(vec2(max(y - YTOP, 0.0), max((yb - 0.03) - y, 0.0)));
  float tM = clamp((YTOP - y) / max(YTOP - yb, 0.1), 0.0, 1.0);
  float wM = 0.0055 + 0.021 * pow(tM, 1.30);
  wM *= 0.70 + 0.86 * vn(vec2(y * 9.0, 2.0)) * (0.80 + 0.40 * vn(vec2(y * 34.0, 5.0)));
  float crackM = 1.0 - ss(wM * 0.40, wM * 1.25, dM);
  float crackHalo = gs(dM, 0.055);

  // eight branches reaching out from the crack
  float CM = crackM;
  vec2 a1 = vec2(crackX(1.72), 1.72);
  vec2 a2 = a1 + vec2(0.95, 0.62); vec2 a3 = a1 + vec2(0.30, 0.20);
  CM = max(CM, branchM(p, a1, a1 + vec2(0.36, 0.36), a2, 0.0060, 0.0022));
  vec2 t1 = qbez(a1, a1 + vec2(0.36, 0.36), a2, 0.52);
  CM = max(CM, branchM(p, t1, t1 + vec2(0.12, 0.22), t1 + vec2(0.30, 0.28), 0.0042, 0.0018));
  vec2 b1 = vec2(crackX(0.98), 0.98);
  vec2 b2 = b1 + vec2(-0.92, -0.12); vec2 b3 = b1 + vec2(-0.30, 0.10);
  CM = max(CM, branchM(p, b1, b3, b2, 0.0060, 0.0022));
  vec2 u1 = qbez(b1, b3, b2, 0.46);
  CM = max(CM, branchM(p, u1, u1 + vec2(-0.16, 0.16), u1 + vec2(-0.32, 0.22), 0.0042, 0.0018));
  vec2 c1 = vec2(crackX(0.32), 0.32);
  vec2 c2 = c1 + vec2(0.80, 0.16); vec2 c3 = c1 + vec2(0.26, -0.06);
  CM = max(CM, branchM(p, c1, c3, c2, 0.0055, 0.0022));
  vec2 v1 = qbez(c1, c3, c2, 0.50);
  CM = max(CM, branchM(p, v1, v1 + vec2(0.14, -0.20), v1 + vec2(0.30, -0.30), 0.0040, 0.0018));
  vec2 d1p = vec2(crackX(2.10), 2.10);
  CM = max(CM, branchM(p, d1p, d1p + vec2(-0.18, 0.26), d1p + vec2(-0.52, 0.42), 0.0055, 0.0022));
  vec2 e1p = vec2(crackX(yb + 0.02) + 0.10, yb + 0.02);
  CM = max(CM, branchM(p, e1p, e1p + vec2(0.28, 0.34), e1p + vec2(0.68, 0.52), 0.0050, 0.0022));

  // twenty hairline cracks, mostly on the left and upper lime
  float HM = 0.0;
  for (int i = 0; i < 20; i++) {
    float fi = float(i);
    float h1 = h21(vec2(fi, 1.3)), h2 = h21(vec2(fi, 7.7)), h3 = h21(vec2(fi, 4.1));
    vec2 s0 = vec2(mix(-5.9, 4.2, h1) - 1.0 * step(0.72, h1), mix(-0.1, 2.55, h2));
    if (s0.y < breakY(s0.x) + 0.10) s0.y = breakY(s0.x) + 0.10 + 0.25 * h2;
    float ang = h3 < 0.62 ? (1.5708 + (h3 - 0.31) * 1.7) : ((h3 - 0.81) * 2.4);
    float L = mix(0.28, 1.30, h21(vec2(fi, 9.2)));
    vec2 dir = vec2(cos(ang), sin(ang));
    vec2 q = p - s0;
    float t = dot(q, dir);
    float c = dot(q, vec2(-dir.y, dir.x));
    if (t > -0.02 && t < L) {
      float tt = clamp(t / L, 0.0, 1.0);
      float wob = 0.024 * sin(tt * 5.0 + fi * 2.1) + 0.012 * sin(tt * 13.0 + fi * 1.3) + 0.005 * sin(tt * 31.0 + fi);
      float d = abs(c - wob);
      float w = mix(0.0019, 0.0034, h21(vec2(fi, 2.6))) * (1.0 - 0.45 * tt) + 0.0010;
      float fade = ss(0.0, 0.12, tt) * ss(1.0, 0.82, tt);
      HM = max(HM, (1.0 - ss(w * 0.5, w * 2.0, d)) * fade);
    }
  }
  CM = max(CM, HM * 0.82);

  vec3 crackCol = vec3(0.042, 0.036, 0.032);
  col = mix(col, crackCol, clamp(CM * 0.97, 0.0, 1.0));
  // the groove holds a shadow; the lifted lime lip catches the sun on the upper-right side
  float sideM = (x - crackX(yc)) / sqrt(1.0 + cxd * cxd);
  float lipSide = ss(-0.02, 0.02, sideM);
  col *= 1.0 - 0.26 * crackHalo * (1.0 - CM);
  col += vec3(1.0, 0.90, 0.74) * 0.20 * gs(dM - wM * 1.20, 0.012) * lipSide * sun;
  col *= 1.0 - 0.16 * HM;

  // ================================================================== damp, moss, lichen, crumbs
  float dCrack = abs(x - crackX(clamp(y, yb - 0.1, YTOP))) / sqrt(1.0 + cxd * cxd) + 2.2 * max((yb - 0.08) - y, 0.0);
  float dLow = 0.34 * ss(-0.5, -2.6, y);
  float halo = 0.30 * gs(dCrack, 0.24) + 0.24 * gs(dCrack, 0.055);
  float streak = 0.20 * (vn(vec2(x * 4.6, y * 0.5) + 3.0) - 0.5) * 2.0 + 0.09 * (vn(vec2(x * 11.0, y * 1.1) + 7.0) - 0.5) * 2.0;
  float damp = clamp(0.20 + dLow + halo + streak, 0.0, 1.0);
  // the wet plaster sinks darker and warmer
  float wetv = ss(0.42, 0.88, damp);
  col *= mix(vec3(1.0), vec3(0.76, 0.70, 0.63), wetv * 0.8);
  // the drying tide-line: a mineral bloom where damp crosses the threshold
  col += vec3(0.50, 0.46, 0.37) * 0.09 * gs(damp - 0.48, 0.03) * sun;

  // moss — the first pale colony along the damp: joints, the crack halo, the fallen edge
  float f78 = fbm3(p * 3.8 + 1.0);
  float f22 = fbm3(p * 13.0 + 5.0);
  float f65 = vn(p * 44.0 + 2.0);
  float msel = (0.52 * f78 + 0.30 * f22 + 0.18 * f65) - 0.50;
  float colony = ss(0.40, 0.66, fbm3(p * 1.55 + 11.0));
  float bandB = exp(-pow((y - (yb - 0.07)) / 0.22, 2.0));
  float jointM = joint * mBrick;
  float mossField = 0.88 * msel + 0.80 * damp + 0.34 * jointM + 0.20 * gs(dCrack, 0.16) + 0.42 * bandB - 0.52;
  float moss = ss(0.05, 0.24, mossField) * (0.25 + 0.75 * colony);
  float fuzz = fbm3(p * 62.0 + 4.0);
  moss *= 0.62 + 0.38 * ss(0.30, 0.72, fuzz);
  vec3 mcol = mix(vec3(0.075, 0.130, 0.042), vec3(0.170, 0.285, 0.082), ss(0.15, 0.55, moss));
  mcol = mix(mcol, vec3(0.310, 0.420, 0.160), ss(0.45, 0.85, moss) * 0.8);
  mcol = mix(mcol, vec3(0.430, 0.520, 0.255), ss(0.75, 1.0, moss) * 0.55);
  mcol *= 0.72 + 0.52 * fuzz;
  mcol *= 0.72 + 0.42 * ss(0.2, 0.8, vn(p * 24.0 + 8.0));
  col = mix(col, mcol * sun * 1.12, clamp(moss * 1.15, 0.0, 1.0));

  // lichen discs on the lime
  float lich = 0.0, lichRim = 0.0;
  for (int i = 0; i < 24; i++) {
    float fi = float(i);
    vec2 c2 = vec2(mix(-5.8, 5.8, h21(vec2(fi, 2.3))), mix(0.15, 2.58, h21(vec2(fi, 5.1))));
    if (c2.y < breakY(c2.x) + 0.14) c2.y = breakY(c2.x) + 0.14 + 0.30 * h21(vec2(fi, 8.8));
    float rr = mix(0.028, 0.115, h21(vec2(fi, 3.9)));
    vec2 d = p - c2;
    float dl2 = length(d);
    float th = atan(d.y, d.x);
    float rw = 1.0 + 0.20 * cos(3.0 * th + fi * 1.9) + 0.12 * cos(5.0 * th + fi * 0.7) + 0.14 * (vn(p * 55.0 + fi) - 0.5);
    float rq = dl2 / (rr * rw);
    float disc = ss(1.02, 0.84, rq) * ss(0.06, 0.30, rq);
    float perf = 0.55 + 0.45 * ss(0.25, 0.6, vn(p * 46.0 + fi * 3.0));
    lich = max(lich, disc * perf * (0.50 + 0.50 * h21(vec2(fi, 6.2))));
    lichRim = max(lichRim, gs(rq - 1.0, 0.10));
  }
  vec3 lichCol = mix(vec3(0.50, 0.55, 0.42), vec3(0.66, 0.70, 0.56), vn(p * 34.0 + 3.0)) * sun;
  col = mix(col, lichCol, lich * 0.62);
  col += vec3(0.8, 0.82, 0.7) * 0.05 * lichRim * sun;

  // crumbs of fallen lime on the brick below the break
  float crumb = 0.0;
  for (int i = 0; i < 40; i++) {
    float fi = float(i);
    float cxp = mix(-5.9, 5.9, h21(vec2(fi, 1.7)));
    float ybp = breakY(cxp);
    float cyp = ybp - mix(0.05, 0.30, h21(vec2(fi, 4.9)));
    float rr = mix(0.008, 0.030, h21(vec2(fi, 6.3)));
    vec2 d = p - vec2(cxp, cyp);
    float rm = length(d) / rr;
    rm += 0.22 * (vn(p * 70.0 + fi) - 0.5);
    crumb = max(crumb, ss(1.05, 0.85, rm));
  }
  col = mix(col, vec3(0.74, 0.68, 0.55) * sun, crumb * 0.85);

  // ================================================================== the five tendrils, their leaves, and their shadows
  gSun = sun; gBeam = beam; gHaze = haze;
  vec4 tf; vec3 lfcol;
  tendrilField(p, tf, lfcol);
  vec4 ts; vec3 dummy;
  tendrilField(p + vec2(0.045, 0.038), ts, dummy);       // shadow falls to the lower left
  float shMask = clamp(max(ts.x, ts.y) * 0.9, 0.0, 1.0) * (1.0 - max(tf.x, tf.y));
  col *= 1.0 - 0.46 * shMask * (0.55 + 0.55 * sun);

  // the stem: an olive green half-cylinder, lit on the upper right
  vec3 stemCol = mix(vec3(0.105, 0.175, 0.050), vec3(0.235, 0.335, 0.095), 0.35) * (0.55 + 0.62 * sun);
  col = mix(col, stemCol, clamp(tf.x * 2.2, 0.0, 1.0));
  // the leaves
  col = mix(col, lfcol, clamp(tf.y, 0.0, 1.0));
  // beads of dew
  col = mix(col, vec3(0.96, 0.98, 0.86), clamp(tf.w * 1.5, 0.0, 1.0) * (0.55 + 0.45 * sun));

  // ================================================================== finish
  float vg = smoothstep(0.0, 0.55, min(min(vUv.x, 1.0 - vUv.x) * 3.2, min(vUv.y, 1.0 - vUv.y) * 1.6));
  col *= 0.86 + 0.16 * vg;
  col += (h21(floor(gl_FragCoord.xy * vec2(0.7, 0.7))) - 0.5) * 0.012;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
      `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

/* ---------------------------------------------------- room 63 wall painting */
// The side walls of room LXIX are painted in the shader itself: an old, thick red-copper pot seen from straight above
// on a dark walnut table. The rolled, hammered rim carries hammer marks, planishing rings, seventy dings, twenty-four
// long scratches, four handle rivets, three maker's punches and freckles of green verdigris; inside the shoulder edge
// of the rim a band of lathed inner wall drops — its lower right lit by the lamp, darkening into patina, the warm
// light of the liquid bouncing back up onto the copper and a wet meniscus line at the very edge — to the round
// surface of dark amber broth. On it a thin translucent skin has set: radial shrink wrinkles reach in from the copper
// wall (262 grooves and a finer 476-groove set), four broken bands of concentric ripples lie further in, a 46 px and
// 19 px crinkle network shimmers across the interior, seventeen blisters wear rings of interference colour, and three
// thick cracks with branches and thirty hairlines part the skin onto the deep amber liquid. Thin-film interference
// shifts the skin through silver, straw gold, amber, copper red, violet, deep blue, teal and green as it thins or
// doubles. A wooden spoon swept a lane of pleats from the upper left to the lower right, and a fingertip drew an arc
// of fine folds at the lower right.

function copperPotWallMaterial() {
  // room 63 — the skin on a cooling copper pot: rim, inner wall, liquid and its skin, thin-film interference, cracks, spoon & finger marks.
  return new THREE.ShaderMaterial({
    uniforms: { uW: { value: 12.2 }, uH: { value: 5.4 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
precision highp float;
uniform float uW; uniform float uH; varying vec2 vUv;

float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm3(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a * vn(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return s; }
float gs(float t, float s){ t = t / s; return exp(-t * t); }
float ss(float a, float b, float x){ return smoothstep(a, b, x); }
float th1(float x){ float e = exp(2.0 * clamp(x, -6.0, 6.0)); return (e - 1.0) / (e + 1.0); }

const float PI = 3.14159265;
const float PXS = 346.4;     // artwork pixels per world unit (pot outer radius 852 px = 2.46 units)
const float RO = 852.0;      // outer radius of the copper rim, px
const float RRIM = 712.0;    // inner edge of the rim (top of the inner wall band)
const float RLIQ = 628.0;    // the liquid surface and its skin

// ---------------------------------------------------------------- the 13-stop cyclic palette of thin-film interference
// black -> silver grey -> pale straw gold -> amber gold -> copper red -> magenta violet -> deep blue -> teal ->
// green -> yellow-green -> warm yellow -> orange -> copper red again
vec3 fpal(float c){
  c = mod(c, 13.0);
  int i = int(floor(c));
  float f = fract(c);
  vec3 a = vec3(0.030, 0.030, 0.036), b = vec3(0.62, 0.64, 0.66);
  if (i == 1) { a = vec3(0.62, 0.64, 0.66); b = vec3(0.88, 0.81, 0.55); }
  else if (i == 2) { a = vec3(0.88, 0.81, 0.55); b = vec3(0.93, 0.66, 0.20); }
  else if (i == 3) { a = vec3(0.93, 0.66, 0.20); b = vec3(0.80, 0.29, 0.15); }
  else if (i == 4) { a = vec3(0.80, 0.29, 0.15); b = vec3(0.66, 0.24, 0.60); }
  else if (i == 5) { a = vec3(0.66, 0.24, 0.60); b = vec3(0.12, 0.22, 0.60); }
  else if (i == 6) { a = vec3(0.12, 0.22, 0.60); b = vec3(0.10, 0.55, 0.58); }
  else if (i == 7) { a = vec3(0.10, 0.55, 0.58); b = vec3(0.28, 0.62, 0.30); }
  else if (i == 8) { a = vec3(0.28, 0.62, 0.30); b = vec3(0.72, 0.82, 0.38); }
  else if (i == 9) { a = vec3(0.72, 0.82, 0.38); b = vec3(0.95, 0.80, 0.34); }
  else if (i == 10) { a = vec3(0.95, 0.80, 0.34); b = vec3(0.92, 0.53, 0.18); }
  else if (i == 11) { a = vec3(0.92, 0.53, 0.18); b = vec3(0.80, 0.29, 0.15); }
  return mix(a, b, f);
}

// ---------------------------------------------------------------- distance helpers (all in artwork px)
vec3 lineD(vec2 q, vec2 p0, vec2 dir, float len, float w1, float w2, float ph){
  vec2 d = normalize(dir); vec2 n = vec2(-d.y, d.x);
  vec2 r = q - p0;
  float t = dot(r, d);
  float w = w1 * sin(t * 0.019 + ph) + w2 * sin(t * 0.047 + ph * 1.7);
  float s = dot(r, n) - w;
  float tt = clamp(t, 0.0, len);
  float dist = abs(s);
  if (t < 0.0 || t > len) dist = length(r - d * tt);
  return vec3(dist, clamp(t / len, 0.0, 1.0), s);
}

vec2 spBez(float t){
  vec2 p0 = vec2(-340.0, 478.0), p1 = vec2(-150.0, 310.0), p2 = vec2(40.0, 30.0), p3 = vec2(228.0, -162.0);
  float u = 1.0 - t;
  return u * u * u * p0 + 3.0 * u * u * t * p1 + 3.0 * u * t * t * p2 + t * t * t * p3;
}
vec2 fgBez(float t){
  vec2 p0 = vec2(228.0, -270.0), p1 = vec2(440.0, -150.0), p2 = vec2(422.0, 52.0);
  float u = 1.0 - t;
  return u * u * p0 + 2.0 * u * t * p1 + t * t * p2;
}
vec3 curveD(vec2 q, float which){
  float bd = 1e3, bt = 0.0, bs = 0.0;
  for (int i = 0; i < 7; i++) {
    float t0 = float(i) / 7.0, t1 = float(i + 1) / 7.0;
    vec2 qa = which < 0.5 ? spBez(t0) : fgBez(t0);
    vec2 qb = which < 0.5 ? spBez(t1) : fgBez(t1);
    vec2 pa = q - qa, ba = qb - qa;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
    vec2 dd = pa - ba * h;
    float dl = length(dd);
    if (dl < bd) { bd = dl; bt = mix(t0, t1, h); vec2 tg = normalize(ba); bs = dot(dd, vec2(-tg.y, tg.x)); }
  }
  return vec3(bd, bt, bs);
}

// ---------------------------------------------------------------- the wrinkle height field W (px)
float rippleBand(vec2 q, float rho, float th, float c, float w, float pitch, float h, float ph){
  float band = gs(rho - c, w);
  if (band < 0.02) return 0.0;
  float ang = 0.50 + 0.50 * sin(2.0 * th + ph) * sin(5.0 * th + ph * 2.3) * sin(17.0 * th + ph * 0.7);
  float cut = ss(0.20, 0.62, ang) * (0.55 + 0.45 * vn(q * 0.0143 + ph));
  return h * band * cut * sin(6.2832 * (rho - c) / pitch);
}

float wrinkleW(vec2 q, float det){
  float r = length(q);
  float rho = r / RLIQ;
  float th = atan(q.y, q.x);
  float W = 0.0;

  // 1 — radial shrink wrinkles reaching in from the copper wall (262 grooves and a finer 476-groove pinching set)
  float slow = 1.6 * sin(2.0 * th + 0.5) + 1.1 * sin(5.0 * th + 1.3) + 0.8 * sin(11.0 * th + 2.1) + 0.5 * sin(17.0 * th + 0.2);
  float g1 = 262.0 * th - 20.0 * log(max(rho, 0.05) + 0.08) + slow;
  float p150 = 0.55 + 0.45 * sin(rho * 17.0 + 3.0 * sin(2.0 * th + 0.9));
  float a1 = 2.25 * ss(0.735, 0.80, rho) * ss(0.985, 0.955, rho) * (0.55 + 0.45 * p150);
  a1 *= 0.66 + 0.34 * cos(3.0 * th + 0.7);
  W += a1 * sin(g1);
  float g2 = 476.0 * th - 30.0 * log(max(rho, 0.05) + 0.06) + 0.7 * slow;
  float a2 = 0.90 * ss(0.845, 0.885, rho) * ss(0.985, 0.968, rho);
  W += a2 * sin(g2);

  // 2 — concentric shrink ripples: four broken bands of arcs
  W += rippleBand(q, rho, th, 0.876, 0.030, 0.0076, 1.25, 0.4);
  W += rippleBand(q, rho, th, 0.760, 0.036, 0.0086, 1.45, 1.9);
  W += rippleBand(q, rho, th, 0.610, 0.042, 0.0094, 1.20, 3.1);
  W += rippleBand(q, rho, th, 0.470, 0.036, 0.0086, 0.80, 4.7);

  // 3 — the inner crinkle network (46 px and 19 px ridges, appearing and vanishing with a 230 px pattern)
  float inner = ss(0.90, 0.72, rho);
  if (inner > 0.02) {
    float net = ss(0.28, 0.72, vn(q / 230.0 + 3.0));
    float rid1 = 1.0 - abs(2.0 * vn(q / 46.0 + 1.0) - 1.0);
    float rid2 = 1.0 - abs(2.0 * vn(q / 19.0 + 5.0) - 1.0);
    W += inner * net * (1.75 * (rid1 - 0.5) * 2.0 + 0.75 * (rid2 - 0.5) * 2.0);
  }

  // 4 — seventeen blisters under the skin
  if (rho < 0.92 && det > 0.5) {
    for (int i = 0; i < 17; i++) {
      float fi = float(i) + 0.5;
      vec2 c = (vec2(h21(vec2(fi, 1.7)), h21(vec2(fi, 5.3))) - 0.5) * 1000.0;
      float cr = length(c);
      if (cr > 520.0) c *= 520.0 / cr;
      float br = mix(15.0, 44.0, h21(vec2(fi, 9.1)));
      float bh = mix(1.6, 4.6, h21(vec2(fi, 12.7)));
      float d = length(q - c) / br;
      if (d < 1.3) {
        float dome = ss(1.0, 0.0, d); dome *= dome;
        W += bh * dome;
        W -= 0.16 * bh * gs(d - 0.88, 0.10);
      }
    }
  }

  // 5 — where the wooden spoon swept: pleats every 19 px, a scraped lane, a pushed pile, a taut trough ahead
  vec3 sp = curveD(q, 0.0);
  float spT = sp.y, spD = sp.x;
  if (spD < 90.0) {
    float hwB = mix(44.0, 28.0, spT) * (0.85 + 0.30 * vn(q * 0.030 + 1.0));
    float band = ss(hwB, hwB * 0.75, spD);
    float hwL = mix(2.0, 7.5, spT);
    float lane = ss(hwL + 1.2, hwL - 0.8, spD);
    float hwS = sp.z / max(hwB, 1.0);
    float skew = sp.z * 1.25 / 19.0;
    float pl = sin(6.2832 * ((spT * 878.0 + skew * 19.0) / 19.0) + 1.6 * vn(q * 0.024 + 4.0));
    W += 2.5 * band * (1.0 - lane) * pl * (0.75 + 0.25 * vn(q * 0.024 + 8.0));
    W += 2.9 * gs(spD - (hwL + 2.0), 2.6) * ss(0.02, 0.10, spT + 0.03);      // rolled lips along the lane
  }
  // the spoon's stopped end: a pushed pile (26 px, 9.5 px) and a taut trough 62 px ahead
  {
    vec2 e = spBez(1.0); vec2 d2 = normalize(spBez(1.0) - spBez(0.94));
    float pe = length(q - e);
    W += 9.5 * exp(-pow(pe / 26.0, 2.0) * 1.6);
    W -= 2.2 * gs(length(q - (e + d2 * 62.0)), 16.0);
  }

  // 6 — the arc a fingertip drew: fine folds every 10.5 px, a thin lane, a small pile at its end
  vec3 fg = curveD(q, 1.0);
  if (fg.x < 60.0) {
    float hwB = mix(30.0, 42.0, fg.y);
    float band = ss(hwB, hwB * 0.72, fg.x);
    float hwL = mix(1.6, 3.8, fg.y);
    float lane = ss(hwL + 0.9, hwL - 0.6, fg.x) * 0.72;
    float pl = sin(6.2832 * ((fg.y * 385.0 + fg.z * 1.25) / 10.5) + 1.3 * vn(q * 0.03 + 2.0));
    W += 3.3 * band * (1.0 - lane) * pl;
    W += 2.2 * gs(fg.x - (hwL + 1.5), 2.0);
  }
  {
    vec2 e = fgBez(1.0);
    W += 6.5 * exp(-pow(length(q - e) / 20.0, 2.0) * 1.6);
  }
  return W;
}

// ---------------------------------------------------------------- the cracks (distance in px, 0 on the line)
float crackDist(vec2 q){
  float d = 1e3;
  // A — from the upper-right wall (-56 deg) 470 px inward; branches 150 px (50%) and 105 px (76%)
  vec2 a0 = vec2(cos(-0.977), sin(-0.977)) * 628.0, a1 = -normalize(a0);
  vec3 r = lineD(q, a0, a1, 470.0, 10.0, 4.0, 0.3);
  float dd = r.x - mix(5.4, 0.9, r.y);
  d = min(d, dd);
  vec2 am1 = a0 + a1 * 470.0 * 0.50;
  r = lineD(q, am1, normalize(vec2(0.82, 0.57)), 150.0, 5.0, 2.0, 1.1);
  d = min(d, r.x - mix(2.6, 0.55, r.y));
  vec2 am2 = a0 + a1 * 470.0 * 0.76;
  r = lineD(q, am2, normalize(vec2(0.28, 0.96)), 105.0, 3.0, 1.5, 2.3);
  d = min(d, r.x - mix(1.8, 0.45, r.y));
  // B — from the lower-left wall (156 deg) 540 px inward; branches 180 px (44%) and 115 px (80%)
  vec2 b0 = vec2(cos(2.723), sin(2.723)) * 628.0, b1 = -normalize(b0);
  r = lineD(q, b0, b1, 540.0, 11.0, 4.5, 1.7);
  d = min(d, r.x - mix(5.0, 0.85, r.y));
  vec2 bm1 = b0 + b1 * 540.0 * 0.44;
  r = lineD(q, bm1, normalize(vec2(0.40, 0.92)), 180.0, 6.0, 2.2, 0.6);
  d = min(d, r.x - mix(2.7, 0.55, r.y));
  vec2 bm2 = b0 + b1 * 540.0 * 0.80;
  r = lineD(q, bm2, normalize(vec2(-0.66, 0.75)), 115.0, 3.0, 1.5, 2.9);
  d = min(d, r.x - mix(1.7, 0.45, r.y));
  // C — free of the wall, from (-254, 72) cutting 355 px across; branch 120 px (55%)
  vec2 c0 = vec2(-254.0, 72.0), c1 = normalize(vec2(0.76, -0.65));
  r = lineD(q, c0, c1, 355.0, 6.5, 2.5, 4.1);
  d = min(d, r.x - mix(2.9, 0.6, r.y));
  vec2 cm1 = c0 + c1 * 355.0 * 0.55;
  r = lineD(q, cm1, normalize(vec2(0.20, 0.98)), 120.0, 4.0, 1.5, 3.3);
  d = min(d, r.x - mix(1.5, 0.4, r.y));
  // thirty hairlines (55-215 px long, half-width 0.55-1.15 px) on a 6 x 6 grid of cells, biased outward
  vec2 cell = floor(q / 210.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 ci = cell + vec2(float(i), float(j));
      float hh = h21(ci + 3.3);
      if (hh > 0.80) continue;
      vec2 ctr = (ci + vec2(h21(ci + 1.1), h21(ci + 7.7))) * 210.0;
      if (length(ctr) > 600.0) continue;
      vec2 outw = normalize(ctr + vec2(0.001));
      float ang = atan(outw.y, outw.x) + (h21(ci + 4.4) - 0.5) * 1.6;
      vec2 dir = vec2(cos(ang), sin(ang));
      float len = mix(55.0, 215.0, h21(ci + 5.5));
      vec3 rr = lineD(q, ctr - dir * len * 0.5, dir, len, 3.0, 1.2, h21(ci + 6.6) * 6.0);
      d = min(d, rr.x - mix(1.15, 0.55, h21(ci + 8.8)));
    }
  }
  return d;
}

void main(){
  vec2 p = vec2((vUv.x - 0.5) * uW, (vUv.y - 0.5) * uH);
  vec2 q = p * PXS;                       // artwork px relative to the pot centre
  float r = length(q);
  float rho = r / RLIQ;
  float th = atan(q.y, q.x);

  vec3 col = vec3(0.0);

  // ================================================================ the dark walnut table around the pot
  float plankH = 330.0;
  float py = q.y / plankH;
  float pid = floor(py);
  float pf = fract(py);
  float ph1 = h21(vec2(pid, 3.1));
  float grain = vn(vec2(q.x / 520.0 + ph1 * 9.0, q.y / 9.0 + ph1 * 3.0)) * 0.6
              + vn(vec2(q.x / 150.0 + ph1 * 4.0, q.y / 3.0 + ph1)) * 0.4;
  vec3 table = mix(vec3(0.070, 0.036, 0.018), vec3(0.270, 0.150, 0.072), grain * 0.85 + 0.10 * ph1);
  table *= 0.82 + 0.20 * vn(q / 280.0 + 2.0);
  float tlit = clamp(0.5 + (-q.x * 0.55 + q.y * 0.60) / 1600.0, 0.0, 1.0);
  table *= 0.58 + 0.72 * tlit;
  table *= 1.0 - 0.14 * gs(pf - 0.5, 0.03);                        // the seam between planks
  // the pot's soft shadow slipped down-right, and the warm orange bounce of copper around the rim
  float shd = ss(RO + 150.0, RO - 60.0, length(q - vec2(54.0, -66.0)));
  table *= 1.0 - 0.62 * shd;
  table += vec3(0.95, 0.50, 0.15) * 0.36 * gs(r - (RO + 44.0), 46.0);
  table += vec3(1.0, 0.62, 0.26) * 0.16 * gs(r - (RO + 6.0), 12.0);

  if (r > RRIM) {
    // ============================================================== THE COPPER RIM (R 712-852)
    float t = clamp((r - RRIM) / (RO - RRIM), 0.0, 1.0);
    // rolled profile: inner shoulder 22.5 -> dished 17.2 -> rolled lip 37 -> falls to the dark at -38
    float hp = mix(22.5, 17.2, ss(0.10, 0.52, t));
    hp = mix(hp, 37.0, ss(0.52, 0.85, t));
    hp = mix(hp, -38.0, ss(0.86, 1.0, t));
    float hp2 = mix(22.5, 17.2, ss(0.10, 0.52, t + 0.02));
    hp2 = mix(hp2, 37.0, ss(0.52, 0.85, t + 0.02));
    hp2 = mix(hp2, -38.0, ss(0.86, 1.0, t + 0.02));
    float profSlope = (hp2 - hp) / (0.02 * (RO - RRIM));            // radial slope
    // hammer marks: 190 · 56 · 34 px (creased ridge) and fine grain, planishing rings at 6.8 px
    float hm = 4.75 * (vn(q / 190.0 + 1.0) - 0.5) * 2.0 + 4.5 * (vn(q / 56.0 + 3.0) - 0.5) * 2.0
             + 3.4 * (1.0 - abs(2.0 * vn(q / 34.0 + 5.0) - 1.0) - 0.5) * 2.0 + 1.3 * (vn(q / 9.0 + 7.0) - 0.5) * 2.0
             + 0.24 * sin(r * 6.2832 / 6.8);
    float hm2 = 4.75 * (vn((q + vec2(2.0, 0.0)) / 190.0 + 1.0) - 0.5) * 2.0 + 4.5 * (vn((q + vec2(2.0, 0.0)) / 56.0 + 3.0) - 0.5) * 2.0
              + 3.4 * (1.0 - abs(2.0 * vn((q + vec2(2.0, 0.0)) / 34.0 + 5.0) - 1.0) - 0.5) * 2.0 + 1.3 * (vn((q + vec2(2.0, 0.0)) / 9.0 + 7.0) - 0.5) * 2.0;
    float hm3 = 4.75 * (vn((q + vec2(0.0, 2.0)) / 190.0 + 1.0) - 0.5) * 2.0 + 4.5 * (vn((q + vec2(0.0, 2.0)) / 56.0 + 3.0) - 0.5) * 2.0
              + 3.4 * (1.0 - abs(2.0 * vn((q + vec2(0.0, 2.0)) / 34.0 + 5.0) - 1.0) - 0.5) * 2.0 + 1.3 * (vn((q + vec2(0.0, 2.0)) / 9.0 + 7.0) - 0.5) * 2.0;
    vec2 slopeH = vec2(hm2 - hm, hm3 - hm) / 2.0;
    vec2 rad = q / max(r, 1.0);
    vec2 nh = -rad * profSlope * 1.0 - slopeH * 0.30;
    vec3 n = normalize(vec3(nh, 1.0));
    vec3 L = normalize(vec3(-0.50, 0.60, 0.60));
    vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
    float diff = clamp(dot(n, L), 0.0, 1.0);
    float spec = 0.55 * pow(max(dot(n, H), 0.0), 110.0) + 0.30 * pow(max(dot(n, H), 0.0), 22.0) + 0.12 * pow(max(dot(n, H), 0.0), 6.0);
    // polished red copper and dark oxide alternate; the crest of the rolled lip and the inner shoulder edge catch the metal light
    float tone = 0.45 + 0.55 * h21(vec2(floor(th * 3.0), 7.0));
    float ox = ss(0.40, 0.72, fbm3(q / 95.0 + 4.0) + 0.25 * (0.5 - t));
    vec3 cop = mix(vec3(0.86, 0.36, 0.085), vec3(0.22, 0.065, 0.016), ox * 0.88);
    cop *= 0.50 + 0.82 * diff;
    cop += vec3(1.0, 0.68, 0.24) * 0.46 * gs(t - 0.85, 0.045) * (0.45 + 0.55 * diff * 2.0);
    cop += vec3(1.0, 0.74, 0.34) * 0.28 * gs(t - 0.13, 0.035) * diff * 1.7;
    cop += vec3(1.0, 0.74, 0.38) * spec * 0.80;
    cop += vec3(0.9, 0.45, 0.16) * 0.16 * (1.0 - t) * gs(r - RRIM, 14.0);     // warm bounce from the liquid
    // verdigris blooms in the dished recess and around the rivets and punches
    float vgN = fbm3(q / 130.0 + 9.0) + 0.18 * fbm3(q / 30.0 + 2.0);
    float vg = ss(0.54, 0.73, vgN) * (0.30 + 0.70 * gs(t - 0.46, 0.30));
    // four handle rivets: R 775, +-0.115 rad from each side; head radius 24, height 17
    for (int i = 0; i < 4; i++) {
      float an = (i < 2) ? (float(i) * 0.0 + 0.115 * (i == 0 ? -1.0 : 1.0)) : (PI + 0.115 * (i == 2 ? -1.0 : 1.0));
      vec2 rc = vec2(cos(an), sin(an)) * 775.0;
      float dr = length(q - rc);
      vg += 0.85 * ss(70.0, 26.0, dr);
      float dome = ss(24.0, 0.0, dr);
      float rl = clamp(dot(normalize(vec3(q - rc - vec2(6.0, 6.0), 26.0)), L), 0.0, 1.0);
      vec3 rcol = mix(vec3(0.42, 0.13, 0.045), vec3(1.0, 0.62, 0.28), ss(24.0, 4.0, dr) * rl);
      rcol *= 0.45 + 0.75 * ss(30.0, 16.0, dr) + 0.3 * dome;
      cop = mix(cop, rcol, ss(25.0, 21.0, dr));
      cop *= 1.0 - 0.45 * gs(dr - 26.0, 5.0);
    }
    // three maker's punches low on the rim (R 800, 1.325 · 1.345 · 1.36 rad) — small dark stamps
    for (int i = 0; i < 3; i++) {
      float an = -1.325 - 0.018 * float(i);
      vec2 pc = vec2(cos(an), sin(an)) * 800.0;
      float dp = length((q - pc) * vec2(1.0, 0.52));
      cop = mix(cop, vec3(0.15, 0.05, 0.02), 0.8 * ss(13.0, 6.0, dp) * (0.6 + 0.4 * sin(dp * 1.4)));
      vg += 0.4 * ss(22.0, 12.0, dp);
    }
    // long scratches (24): thin bright streaks wandering over the rim
    float sc = ss(0.88, 0.985, vn(vec2(th * 55.0 + 2.0, r * 0.020 + 4.0))) * ss(0.55, 0.9, vn(q / 140.0 + 11.0));
    cop += vec3(1.0, 0.78, 0.45) * 0.30 * sc;
    vec3 vgc = mix(vec3(0.10, 0.30, 0.26), vec3(0.42, 0.70, 0.60), 0.5 + 0.5 * vn(q / 14.0 + 6.0));
    cop = mix(cop, vgc * (0.55 + 0.65 * diff), clamp(vg, 0.0, 0.9) * 0.80);
    // the outer edge falls away into the dark of the table
    cop *= ss(1.0, 0.94, t) * 0.90 + 0.10;
    col = mix(cop, table, ss(RRIM + 0.5, RRIM - 0.5, r));
  } else if (r > RLIQ) {
    // ============================================================== THE INNER WALL BAND (R 628-712)
    float t = clamp((r - RLIQ) / (RRIM - RLIQ), 0.0, 1.0);
    float lathe = sin(r * 6.2832 / 5.4) * (0.5 + 0.5 * vn(vec2(th * 40.0, r * 0.05)));
    float lampT = max(0.0, cos(th + 0.875));
    float lit = 0.26 + 0.74 * pow(lampT, 1.4);
    vec3 wall = mix(vec3(0.30, 0.105, 0.030), vec3(0.80, 0.33, 0.085), lit);
    wall *= 0.72 + 0.34 * (0.5 + 0.5 * lathe);
    // darker into the deep patina and soot at the bottom of the wall
    wall = mix(wall, vec3(0.045, 0.068, 0.056), ss(0.42, 0.03, t) * 0.70);
    // the warm light of the liquid and its skin reflected back up onto the copper, just above the surface
    wall += vec3(0.92, 0.46, 0.13) * 0.46 * gs(t - 0.045, 0.085);
    // wet meniscus line at the very edge of the liquid
    wall += vec3(1.0, 0.80, 0.46) * 0.50 * gs(t, 0.018);
    // the shoulder edge at the top meets the rim's shadow
    wall *= 0.55 + 0.55 * ss(1.0, 0.55, t);
    col = wall;
  } else {
    // ============================================================== THE LIQUID AND ITS SKIN (R <= 628)
    float W = wrinkleW(q, 1.0);
    float Wx = wrinkleW(q + vec2(2.2, 0.0), 0.0);
    float Wy = wrinkleW(q + vec2(0.0, 2.2), 0.0);
    vec2 grad = vec2(Wx - W, Wy - W) / 2.2 * 1.18;
    vec3 n = normalize(vec3(-grad, 1.0));
    vec3 L = normalize(vec3(-0.50, 0.60, 0.60));
    vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
    float diff = clamp(dot(n, L), 0.0, 1.0);
    float spec = 0.42 * pow(max(dot(n, H), 0.0), 92.0) + 0.08 * pow(max(dot(n, H), 0.0), 20.0);
    float shade = 1.0 + 0.20 * ss(0.4, 3.2, W) - 0.36 * ss(0.4, 2.6, -W);

    // the thickness field and the interference
    float tb = 0.345 + 0.34 * (0.62 * vn(q / 330.0 + 2.0) + 0.38 * vn(q / 95.0 + 7.0) - 0.5)
             + 0.06 * clamp((-q.x - q.y) / 880.0, -1.0, 1.0);
    float stress = 0.78 * th1(W / 3.4) + 0.22 * th1(-W / 1.8);
    float T = max(tb + 0.44 * stress, 0.01);
    float cycle = 8.4 * T + 0.30;
    vec3 film = fpal(cycle);
    float mixv = mix(0.07, 0.38, ss(0.08, 0.50, T));
    vec3 skinCol = mix(film, vec3(0.455, 0.290, 0.120), mixv);
    float trans = exp(-2.9 * T);

    // the deep amber liquid beneath
    float warm = gs(length((q - vec2(70.0, -30.0)) * vec2(1.0, 1.05)), 420.0);
    float n58 = vn(q / 58.0 + 3.0), n18 = vn(q / 18.0 + 1.0);
    float sed = vn(q / 34.0 + 5.0);
    float micro = vn(q / 7.5 + 9.0);
    float gf = 0.72 + 0.42 * vn(vec2((q.x * 0.64 - q.y * 0.77) / 170.0, (q.x * 0.77 + q.y * 0.64) / 30.0) + 2.0);
    vec3 liq = mix(vec3(0.020, 0.0056, 0.0014), vec3(0.125, 0.034, 0.007), clamp(0.25 + 0.62 * n58 + 0.22 * warm, 0.0, 1.0));
    liq = mix(liq, vec3(0.560, 0.195, 0.036), clamp(0.16 + 0.34 * warm + 0.22 * n58 * gf, 0.0, 0.80));
    liq *= 0.86 + 0.26 * sed;
    liq *= gf;
    liq *= 0.92 + 0.12 * micro + 0.04 * n18;
    float glint = ss(0.80, 0.93, micro) * (0.40 + 0.60 * n18);
    liq += vec3(0.900, 0.470, 0.120) * 0.40 * glint;

    // what is open: cracks, the spoon lane, the fingertip lane, pinholes, delamination arcs at the wall
    float cd = crackDist(q);
    float crack = ss(1.2, -0.4, cd);
    float lip = gs(cd - 3.0, 2.4) * (1.0 - crack);
    vec3 sp = curveD(q, 0.0);
    float spLane = ss(mix(2.0, 7.5, sp.y) + 1.2, mix(2.0, 7.5, sp.y) - 0.8, sp.x) * ss(0.0, 0.05, sp.y);
    vec3 fg = curveD(q, 1.0);
    float fgLane = ss(mix(1.6, 3.8, fg.y) + 0.9, mix(1.6, 3.8, fg.y) - 0.6, fg.x) * 0.72;
    float pin = 0.0;
    for (int i = 0; i < 9; i++) {
      float fi = float(i) + 2.5;
      vec2 c = (vec2(h21(vec2(fi, 21.7)), h21(vec2(fi, 25.3))) - 0.5) * 900.0;
      float cr = length(c); if (cr > 480.0) c *= 480.0 / cr;
      pin = max(pin, ss(mix(6.5, 2.5, h21(vec2(fi, 29.1))), 0.0, length(q - c)));
    }
    float delam = ss(0.052, 0.030, abs(rho - 0.955)) * ss(0.48, 0.74, vn(vec2(th * 3.2, 1.0) + 4.0)) * ss(0.30, 0.85, sin(th * 17.0 + 2.6));
    float open = clamp(max(max(crack, spLane), max(max(fgLane, pin), delam * 0.85)), 0.0, 1.0);

    // exposed liquid is brighter and warmer, with golden glints sliding over it
    float openLit = 1.20 + 0.55 * open * (0.75 + 0.5 * warm);
    vec3 liqOpen = liq * openLit + vec3(0.90, 0.50, 0.14) * 0.10 * open * glint;
    liqOpen = mix(liqOpen, liqOpen * vec3(1.08, 0.96, 0.82), open * 0.5);

    // the skin: a waxy, translucent film lit by the upper-left lamp
    vec3 under = liq * (0.35 + 0.65 * trans);
    vec3 skin = skinCol * (0.36 + 0.64 * diff) * shade + spec * vec3(1.0, 0.90, 0.72);
    skin += under * 0.32;
    float opac = clamp(0.24 + 0.84 * (1.0 - trans), 0.0, 0.94) * (1.0 - open);
    col = mix(liqOpen, skin, opac);
    // the lifted lip of the skin along every crack, and the sheen along the rolled edges
    col += vec3(1.0, 0.86, 0.60) * 0.34 * lip;
    col += vec3(0.95, 0.70, 0.40) * 0.20 * (gs(sp.x - (mix(2.0, 7.5, sp.y) + 2.0), 2.2) + gs(fg.x - (mix(1.6, 3.8, fg.y) + 1.5), 1.8)) * (1.0 - open * 0.4);

    // the wet reflection of the lamp across the skin: a long pale ellipse at the upper left
    vec2 rq = q - vec2(-190.0, 225.0);
    float re1 = gs(length(rq * vec2(1.0 / 330.0, 1.0 / 150.0)), 1.0);
    float re2 = gs(length(rq * vec2(1.0 / 540.0, 1.0 / 270.0)), 1.0);
    col += vec3(1.0, 0.88, 0.66) * (0.050 * re1 + 0.024 * re2) * (0.6 + 0.4 * (1.0 - open));

    // the edge shadow where the skin clings to the wall — the wobble of a hand-beaten wall edge
    float wob = 2.2 * sin(th * 3.0 + 0.4) + 1.4 * sin(th * 7.0 + 1.9) + 0.9 * sin(th * 13.0 + 0.7);
    float edge = ss(RLIQ - 2.0, RLIQ - 12.0, r + wob);
    col *= 0.86 + 0.16 * edge;
    col *= 1.0 - 0.28 * gs(r - (RLIQ - 1.0), 5.0);
    // darken a little near the outer rim of the liquid to seat it into the wall
    col *= 1.0 - 0.22 * ss(0.90, 1.0, rho);

  }

  // ================================================================ finish
  float vg = smoothstep(0.0, 0.55, min(min(vUv.x, 1.0 - vUv.x) * 3.2, min(vUv.y, 1.0 - vUv.y) * 1.6));
  col *= 0.84 + 0.18 * vg;
  col += (h21(floor(gl_FragCoord.xy * vec2(0.7, 0.7))) - 0.5) * 0.012;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
      `,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

function aoMaterial(opacity) {
  return new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: opacity } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uOpacity; varying vec2 vUv;
      void main(){
        float a = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 2.0) * (0.75 + 0.25 * smoothstep(0.0, 0.12, vUv.x) * smoothstep(0.0, 0.12, 1.0 - vUv.x));
        gl_FragColor = vec4(0.0, 0.0, 0.0, a * uOpacity);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}

function skyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float;
      varying vec2 vUv; uniform float uTime;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
      }
      void main(){
        float g = smoothstep(0.0, 1.0, vUv.y);
        vec3 low = vec3(0.905, 0.892, 0.862);
        vec3 high = vec3(1.0, 0.985, 0.952);
        vec3 col = mix(low, high, g);
        float n = noise(vUv * vec2(4.0, 2.6) + vec2(uTime * 0.010, 0.0)) * 0.62
                + noise(vUv * vec2(9.0, 6.0) - vec2(uTime * 0.018, 0.0)) * 0.38;
        col -= vec3(0.040, 0.039, 0.044) * smoothstep(0.52, 0.88, n);
        vec2 f = vUv - vec2(0.52, 0.58);
        col += vec3(0.07, 0.055, 0.03) * (1.0 - smoothstep(0.0, 0.55, length(f)));
        gl_FragColor = vec4(col, 1.0);
      }`,
    side: THREE.DoubleSide, depthWrite: false, toneMapped: false,
  });
}

function waterMaterial(rtTexture, textureMatrix, opts = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: rtTexture },
      uTextureMatrix: { value: textureMatrix },
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color(...(opts.deep || [0.020, 0.024, 0.028])) },
      uCamPos: { value: new THREE.Vector3() },
      uBase: { value: opts.base != null ? opts.base : 0.42 },
      uFres: { value: opts.fres != null ? opts.fres : 0.55 },
      uRefl: { value: opts.refl != null ? opts.refl : 1.0 },
    },
    vertexShader: `
      uniform mat4 uTextureMatrix;
      varying vec4 vUv4; varying vec3 vWorld;
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vUv4 = uTextureMatrix * wp;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float uTime; uniform vec3 uDeep; uniform vec3 uCamPos;
      uniform float uBase; uniform float uFres; uniform float uRefl;
      varying vec4 vUv4; varying vec3 vWorld;
      void main(){
        vec2 uv = vUv4.xy / vUv4.w;
        float r1 = sin(vWorld.x * 5.2 + uTime * 0.55) * 0.5 + sin(vWorld.z * 3.9 - uTime * 0.42) * 0.5;
        float r2 = sin(vWorld.x * 11.0 - uTime * 0.7 + vWorld.z * 2.0) * 0.5;
        uv += vec2(r1, r2) * 0.0018;
        vec3 refl = texture2D(tDiffuse, uv).rgb * uRefl;
        vec3 V = normalize(uCamPos - vWorld);
        float fres = pow(1.0 - clamp(V.y, 0.0, 1.0), 2.3);
        vec3 col = mix(uDeep, refl, clamp(uBase + uFres * fres, 0.0, 0.92));
        col += vec3(0.018, 0.017, 0.014) * (0.5 + 0.5 * r1);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.FrontSide,
  });
}

/* ------------------------------------------------------------ navigation */

// Exact interior cells (metres). `zone` maps to ZONES labels.
export const NAV_CELLS = [
  { id: "cor", zone: "corridor", rect: [-1.35, 1.35, 4.8, 13.2] },
  { id: "d_cor", zone: "corridor", rect: [-0.6, 0.6, 4.4, 5.7] },
  { id: "court", zone: "court", rect: [-5.5, 5.5, -4.8, 4.8] },
  { id: "d_r01", zone: "court", rect: [-0.6, 0.6, -5.7, -4.4] },
  { id: "r01", zone: "r01", rect: [-4.5, 4.5, -14.3, -5.3] },
  { id: "d_l12a", zone: "r01", rect: [4.1, 5.3, -12.2, -11.0] },
  { id: "l12", zone: "l12", rect: [4.9, 7.7, -12.5, -10.7] },
  { id: "d_l12b", zone: "l12", rect: [7.3, 8.5, -12.2, -11.0] },
  { id: "r02", zone: "r02", rect: [8.1, 16.6, -14.7, -6.3] },
  { id: "d_l23a", zone: "r02", rect: [10.5, 11.7, -15.5, -14.3] },
  { id: "l23", zone: "l23", rect: [10.2, 12.0, -16.7, -15.1] },
  { id: "d_l23b", zone: "l23", rect: [10.5, 11.7, -17.5, -16.3] },
  { id: "r03", zone: "r03", rect: [6.6, 15.1, -25.1, -17.1] },
  { id: "d_l34a", zone: "r03", rect: [5.8, 7.0, -22.3, -21.1] },
  { id: "l34", zone: "l34", rect: [3.8, 6.2, -22.6, -20.8] },
  { id: "d_l34b", zone: "l34", rect: [3.0, 4.2, -22.3, -21.1] },
  { id: "r04", zone: "r04", rect: [-2.8, 3.4, -26.5, -18.7] },
  { id: "d_l45a", zone: "r04", rect: [1.0, 2.0, -27.2, -26.3] },
  { id: "l45", zone: "l45", rect: [1.0, 2.0, -30.2, -26.7] },
  { id: "d_l45b", zone: "l45", rect: [1.0, 2.0, -30.7, -30.1] },
  { id: "r05", zone: "r05", rect: [-3.5, 6.5, -39.0, -30.6] },
  { id: "d_l56a", zone: "r06", rect: [5.6, 7.4, -36.05, -34.55] },
  { id: "l56", zone: "r06", rect: [7.0, 10.85, -36.05, -34.55] },
  { id: "d_l56b", zone: "r06", rect: [10.45, 11.4, -36.05, -34.55] },
  { id: "r06", zone: "r06", rect: [10.9, 18.1, -40.2, -30.6] },
  { id: "d_l67a", zone: "r07", rect: [13.8, 15.6, -40.7, -40.1] },
  { id: "l67", zone: "r07", rect: [13.8, 15.6, -43.5, -40.6] },
  { id: "d_l67b", zone: "r07", rect: [13.8, 15.6, -43.9, -43.3] },
  { id: "r07", zone: "r07", rect: [10.3, 19.3, -53.8, -43.8] },
  { id: "l78", zone: "r08", rect: [17.4, 18.9, -56.5, -53.5] },
  { id: "r08", zone: "r08", rect: [13.6, 23.2, -66.8, -56.2] },
  { id: "l89", zone: "r09", rect: [10.7, 13.7, -61.6, -59.8] },
  { id: "r09", zone: "r09", rect: [1.4, 11.0, -69.2, -58.6] },
  { id: "l910", zone: "r10", rect: [4.8, 6.4, -71.7, -69.0] },
  { id: "r10", zone: "r10", rect: [-1.0, 12.2, -84.8, -71.2] },
  { id: "l1011", zone: "r11", rect: [-4.1, -0.7, -80.6, -78.6] },
  { id: "r11", zone: "r11", rect: [-16.6, -3.8, -86.6, -72.6] },
  { id: "l1112", zone: "r12", rect: [-10.5, -8.5, -72.8, -68.8] },
  { id: "r12", zone: "r12", rect: [-16.6, -3.8, -69.0, -55.0] },
  { id: "l1213", zone: "r13", rect: [-20.2, -16.4, -63.0, -61.0] },
  { id: "r13", zone: "r13", rect: [-32.8, -20.0, -69.0, -55.0] },
  { id: "d_l1314", zone: "r14", rect: [-27.2, -25.6, -69.55, -68.85] },
  { id: "r14", zone: "r14", rect: [-32.0, -20.8, -83.4, -69.4] },
  { id: "d_l1421", zone: "r15", rect: [-23.6, -22.0, -83.95, -83.25] },
  { id: "r15", zone: "r15", rect: [-32.0, -20.8, -96.0, -83.8] },
  { id: "d_l1522", zone: "r16", rect: [-23.6, -22.0, -96.55, -95.85] },
  { id: "r16", zone: "r16", rect: [-32.0, -20.8, -108.6, -96.4] },
  { id: "d_l1623", zone: "r17", rect: [-23.6, -22.0, -109.15, -108.45] },
  { id: "r17", zone: "r17", rect: [-32.0, -20.8, -121.2, -109.0] },
  { id: "d_l1724", zone: "r18", rect: [-23.6, -22.0, -121.75, -121.05] },
  { id: "r18", zone: "r18", rect: [-32.0, -20.8, -133.4, -121.2] },
  { id: "d_l1825", zone: "r19", rect: [-23.6, -22.0, -133.95, -133.25] },
  { id: "r19", zone: "r19", rect: [-32.0, -20.8, -145.6, -133.4] },
  { id: "d_l1926", zone: "r20", rect: [-23.6, -22.0, -146.15, -145.45] },
  { id: "r20", zone: "r20", rect: [-32.0, -20.8, -157.8, -145.6] },
  { id: "d_l2027", zone: "r21", rect: [-23.6, -22.0, -158.35, -157.65] },
  { id: "r21", zone: "r21", rect: [-32.0, -20.8, -170.0, -158.2] },
  { id: "d_l2128", zone: "r22", rect: [-23.6, -22.0, -170.55, -169.85] },
  { id: "r22", zone: "r22", rect: [-32.0, -20.8, -182.2, -170.2] },
  { id: "d_l2229", zone: "r23", rect: [-23.6, -22.0, -182.75, -182.05] },
  { id: "r23", zone: "r23", rect: [-32.0, -20.8, -194.4, -182.4] },
  { id: "d_l2324", zone: "r24", rect: [-23.6, -22.0, -194.95, -194.25] },
  { id: "r24", zone: "r24", rect: [-32.0, -20.8, -206.6, -194.6] },
  { id: "d_l2425", zone: "r25", rect: [-23.6, -22.0, -207.15, -206.45] },
  { id: "r25", zone: "r25", rect: [-32.0, -20.8, -218.8, -206.8] },
  { id: "d_l2526", zone: "r26", rect: [-23.6, -22.0, -219.35, -218.65] },
  { id: "r26", zone: "r26", rect: [-32.0, -20.8, -231.0, -219.0] },
  { id: "d_l2627", zone: "r27", rect: [-23.6, -22.0, -231.35, -230.65] },
  { id: "r27", zone: "r27", rect: [-32.0, -20.8, -243.2, -231.2] },
  { id: "d_l2728", zone: "r28", rect: [-23.6, -22.0, -243.75, -243.05] },
  { id: "r28", zone: "r28", rect: [-32.0, -20.8, -255.4, -243.4] },
  { id: "d_l2829", zone: "r29", rect: [-23.6, -22.0, -255.95, -255.25] },
  { id: "r29", zone: "r29", rect: [-32.0, -20.8, -267.6, -255.6] },
  { id: "d_l2930", zone: "r30", rect: [-23.6, -22.0, -268.15, -267.45] },
  { id: "r30", zone: "r30", rect: [-32.0, -20.8, -279.8, -267.8] },
  { id: "d_l3031", zone: "r31", rect: [-23.6, -22.0, -280.15, -279.45] },
  { id: "r31", zone: "r31", rect: [-32.0, -20.8, -292.0, -280.0] },
  { id: "d_l3132", zone: "r32", rect: [-23.6, -22.0, -292.35, -291.65] },
  { id: "r32", zone: "r32", rect: [-32.0, -20.8, -304.2, -292.0] },
  { id: "d_l3233", zone: "r33", rect: [-23.6, -22.0, -304.55, -303.85] },
  { id: "r33", zone: "r33", rect: [-32.0, -20.8, -316.4, -304.2] },
  { id: "d_l3334", zone: "r34", rect: [-23.6, -22.0, -316.75, -316.05] },
  { id: "r34", zone: "r34", rect: [-32.0, -20.8, -328.6, -316.4] },
  { id: "d_l3435", zone: "r35", rect: [-23.6, -22.0, -328.95, -328.25] },
  { id: "r35", zone: "r35", rect: [-32.0, -20.8, -340.8, -328.6] },
  { id: "d_l3536", zone: "r36", rect: [-23.6, -22.0, -341.15, -340.45] },
  { id: "r36", zone: "r36", rect: [-32.0, -20.8, -353.0, -340.8] },
  { id: "d_l3637", zone: "r37", rect: [-23.6, -22.0, -353.35, -352.65] },
  { id: "r37", zone: "r37", rect: [-32.0, -20.8, -365.2, -353.0] },
  { id: "d_l3738", zone: "r38", rect: [-23.6, -22.0, -365.55, -364.85] },
  { id: "r38", zone: "r38", rect: [-32.0, -20.8, -377.4, -365.2] },
  { id: "d_l3839", zone: "r39", rect: [-23.6, -22.0, -377.75, -377.05] },
  { id: "r39", zone: "r39", rect: [-32.0, -20.8, -389.6, -377.4] },
  { id: "d_l3940", zone: "r40", rect: [-23.6, -22.0, -389.95, -389.25] },
  { id: "r40", zone: "r40", rect: [-32.0, -20.8, -401.8, -389.6] },
  { id: "d_l4041", zone: "r41", rect: [-23.6, -22.0, -402.15, -401.45] },
  { id: "r41", zone: "r41", rect: [-32.0, -20.8, -414.0, -401.8] },
  { id: "d_l4142", zone: "r42", rect: [-23.6, -22.0, -414.35, -413.65] },
  { id: "r42", zone: "r42", rect: [-32.0, -20.8, -426.2, -414.0] },
  { id: "d_l4243", zone: "r43", rect: [-23.6, -22.0, -426.55, -425.85] },
  { id: "r43", zone: "r43", rect: [-32.0, -20.8, -438.4, -426.2] },
  { id: "d_l4344", zone: "r44", rect: [-23.6, -22.0, -438.75, -438.05] },
  { id: "r44", zone: "r44", rect: [-32.0, -20.8, -450.6, -438.4] },
  { id: "d_l4445", zone: "r45", rect: [-23.6, -22.0, -450.95, -450.25] },
  { id: "r45", zone: "r45", rect: [-32.0, -20.8, -462.8, -450.6] },
  { id: "d_l4546", zone: "r46", rect: [-23.6, -22.0, -463.42, -462.42] },
  { id: "r46", zone: "r46", rect: [-32.0, -20.8, -475.0, -463.2] },
  { id: "d_l4647", zone: "r47", rect: [-23.6, -22.0, -475.62, -474.62] },
  { id: "r47", zone: "r47", rect: [-32.0, -20.8, -487.2, -475.4] },
  { id: "d_l4748", zone: "r48", rect: [-23.6, -22.0, -487.82, -486.82] },
  { id: "r48", zone: "r48", rect: [-32.0, -20.8, -499.8, -487.6] },
  { id: "d_l4849", zone: "r49", rect: [-23.6, -22.0, -500.42, -499.42] },
  { id: "r49", zone: "r49", rect: [-32.0, -20.8, -512.4, -500.2] },
  { id: "d_l4950", zone: "r50", rect: [-23.6, -22.0, -513.02, -512.02] },
  { id: "r50", zone: "r50", rect: [-32.0, -20.8, -525.0, -512.8] },
  { id: "d_l5051", zone: "r51", rect: [-23.6, -22.0, -525.62, -524.62] },
  { id: "r51", zone: "r51", rect: [-32.0, -20.8, -537.6, -525.4] },
  { id: "d_l5152", zone: "r52", rect: [-23.6, -22.0, -538.22, -537.22] },
  { id: "r52", zone: "r52", rect: [-32.0, -20.8, -550.2, -538.0] },
  { id: "d_l5253", zone: "r53", rect: [-23.6, -22.0, -550.82, -549.82] },
  { id: "r53", zone: "r53", rect: [-32.0, -20.8, -562.8, -550.6] },
  { id: "d_l5354", zone: "r54", rect: [-23.6, -22.0, -563.42, -562.42] },
  { id: "r54", zone: "r54", rect: [-32.0, -20.8, -575.4, -563.2] },
  { id: "d_l5455", zone: "r55", rect: [-23.6, -22.0, -576.02, -575.02] },
  { id: "r55", zone: "r55", rect: [-32.0, -20.8, -588.0, -575.8] },
  { id: "d_l5556", zone: "r56", rect: [-23.6, -22.0, -588.62, -587.62] },
  { id: "r56", zone: "r56", rect: [-32.0, -20.8, -600.6, -588.4] },
  { id: "d_l5657", zone: "r57", rect: [-23.6, -22.0, -601.22, -600.22] },
  { id: "r57", zone: "r57", rect: [-32.0, -20.8, -612.8, -600.6] },
  { id: "d_l5758", zone: "r58", rect: [-23.6, -22.0, -613.82, -612.42] },
  { id: "r58", zone: "r58", rect: [-32.0, -20.8, -625.4, -613.2] },
  { id: "d_l5859", zone: "r59", rect: [-23.6, -22.0, -626.42, -625.02] },
  { id: "r59", zone: "r59", rect: [-32.0, -20.8, -638.0, -625.8] },
  { id: "d_l5960", zone: "r60", rect: [-23.6, -22.0, -639.02, -637.62] },
  { id: "r60", zone: "r60", rect: [-32.0, -20.8, -651.0, -638.4] },
  { id: "d_l6061", zone: "r61", rect: [-23.6, -22.0, -651.62, -650.22] },
  { id: "r61", zone: "r61", rect: [-32.0, -20.8, -663.6, -651.4] },
  { id: "d_l6162", zone: "r62", rect: [-23.6, -22.0, -664.22, -662.82] },
  { id: "r62", zone: "r62", rect: [-32.0, -20.8, -676.2, -664.0] },
  { id: "d_l6263", zone: "r63", rect: [-23.6, -22.0, -676.82, -675.42] },
  { id: "r63", zone: "r63", rect: [-32.0, -20.8, -688.8, -676.6] },
  { id: "d_l6364", zone: "r64", rect: [-23.6, -22.0, -689.42, -688.02] },
  { id: "r64", zone: "r64", rect: [-32.0, -20.8, -701.4, -689.2] },
  { id: "d_l6465", zone: "r65", rect: [-23.6, -22.0, -702.02, -700.62] },
  { id: "r65", zone: "r65", rect: [-32.0, -20.8, -714.0, -701.8] },
  { id: "d_l6566", zone: "r66", rect: [-23.6, -22.0, -714.62, -713.22] },
  { id: "r66", zone: "r66", rect: [-32.0, -20.8, -726.6, -714.4] },
  { id: "d_l6667", zone: "r67", rect: [-23.6, -22.0, -727.22, -725.82] },
  { id: "r67", zone: "r67", rect: [-32.0, -20.8, -739.2, -727.0] },
  { id: "d_l6768", zone: "r68", rect: [-23.6, -22.0, -739.82, -738.42] },
  { id: "r68", zone: "r68", rect: [-32.0, -20.8, -751.8, -739.6] },
  { id: "d_l6869", zone: "r69", rect: [-23.6, -22.0, -752.42, -751.02] },
  { id: "r69", zone: "r69", rect: [-32.0, -20.8, -764.4, -752.2] },
  { id: "d_l6970", zone: "r70", rect: [-23.6, -22.0, -765.02, -763.62] },
  { id: "r70", zone: "r70", rect: [-32.0, -20.8, -777.0, -764.8] },
  { id: "d_l7071", zone: "r71", rect: [-23.6, -22.0, -777.62, -776.22] },
  { id: "r71", zone: "r71", rect: [-32.0, -20.8, -789.6, -777.4] },
  { id: "d_l7172", zone: "r72", rect: [-23.6, -22.0, -790.22, -788.82] },
  { id: "r72", zone: "r72", rect: [-32.0, -20.8, -802.2, -789.6] },
  { id: "d_l7273", zone: "r73", rect: [-23.6, -22.0, -802.82, -801.42] },
  { id: "r73", zone: "r73", rect: [-32.0, -20.8, -814.8, -802.2] },
  { id: "d_l7374", zone: "r74", rect: [-23.6, -22.0, -815.42, -814.02] },
  { id: "r74", zone: "r74", rect: [-32.0, -20.8, -827.4, -814.8] },
  { id: "d_l7475", zone: "r75", rect: [-23.6, -22.0, -828.02, -826.62] },
  { id: "r75", zone: "r75", rect: [-32.0, -20.8, -840.0, -827.4] },
  { id: "d_l7576", zone: "r76", rect: [-23.6, -22.0, -840.62, -839.22] },
  { id: "r76", zone: "r76", rect: [-32.0, -20.8, -852.6, -840.0] },
  { id: "d_l7677", zone: "r77", rect: [-23.6, -22.0, -853.22, -851.82] },
  { id: "r77", zone: "r77", rect: [-32.0, -20.8, -865.2, -852.6] },
  { id: "d_l7778", zone: "r78", rect: [-23.6, -22.0, -865.82, -864.42] },
  { id: "r78", zone: "r78", rect: [-32.0, -20.8, -877.8, -865.2] },
  { id: "d_l7879", zone: "r79", rect: [-23.6, -22.0, -878.42, -877.02] },
  { id: "r79", zone: "r79", rect: [-32.0, -20.8, -890.4, -877.8] },
  { id: "d_l7980", zone: "r80", rect: [-23.6, -22.0, -891.02, -889.62] },
  { id: "r80", zone: "r80", rect: [-32.0, -20.8, -903.0, -890.4] },
  { id: "d_l8081", zone: "r81", rect: [-23.6, -22.0, -903.62, -902.22] },
  { id: "r81", zone: "r81", rect: [-32.0, -20.8, -915.6, -903.0] },
  { id: "d_l8182", zone: "r82", rect: [-23.6, -22.0, -916.22, -914.82] },
  { id: "r82", zone: "r82", rect: [-32.0, -20.8, -928.2, -915.6] },
  { id: "d_l8283", zone: "r83", rect: [-23.6, -22.0, -928.82, -927.42] },
  { id: "r83", zone: "r83", rect: [-32.0, -20.8, -940.8, -928.2] },
  { id: "d_l8384", zone: "r84", rect: [-23.6, -22.0, -941.42, -940.02] },
  { id: "r84", zone: "r84", rect: [-32.0, -20.8, -953.4, -940.8] },
  { id: "d_l8485", zone: "r85", rect: [-23.6, -22.0, -954.02, -952.62] },
  { id: "r85", zone: "r85", rect: [-32.0, -20.8, -966.0, -953.4] },
  { id: "d_l8586", zone: "r86", rect: [-23.6, -22.0, -966.62, -965.22] },
  { id: "r86", zone: "r86", rect: [-32.0, -20.8, -978.6, -966.0] },
  { id: "d_l8687", zone: "r87", rect: [-23.6, -22.0, -979.22, -977.82] },
  { id: "r87", zone: "r87", rect: [-32.0, -20.8, -991.2, -978.6] },
  { id: "d_l8788", zone: "r88", rect: [-23.6, -22.0, -991.82, -990.42] },
  { id: "r88", zone: "r88", rect: [-32.0, -20.8, -1003.8, -991.2] },
  { id: "d_l8889", zone: "r89", rect: [-23.6, -22.0, -1004.42, -1003.02] },
  { id: "r89", zone: "r89", rect: [-32.0, -20.8, -1016.4, -1003.8] },
  { id: "d_l8990", zone: "r90", rect: [-23.6, -22.0, -1017.02, -1015.62] },
  { id: "r90", zone: "r90", rect: [-32.0, -20.8, -1029.0, -1016.4] },
];

// Solid things standing on floors (kept out of the walkable area).
export const BLOCK_RECTS = [
  { id: "pool", rect: [-4.42, -0.93, -3.52, 1.12] },
  { id: "titleWall", rect: [2.7, 3.45, -4.35, 1.15] },
  { id: "benchCourt", rect: [1.15, 1.9, -2.3, 0.7] },
  { id: "bench01", rect: [-3.95, -3.2, -12.9, -10.7] },
  { id: "bench04", rect: [1.4, 2.05, -24.7, -22.6] },
  { id: "foldW", rect: [0.84, 1.00, -34.6, -31.8] },
  { id: "foldE", rect: [2.00, 2.16, -34.6, -31.8] },
  { id: "pool07W", rect: [11.48, 14.12, -52.72, -44.88] },
  { id: "pool07E", rect: [15.48, 18.12, -52.72, -44.88] },
];

/* ---------------------------------------------- room 08 · the cockled sheet */

function h2(ix, iz, sd) {
  const n = Math.sin(ix * 127.1 + iz * 311.7 + sd * 74.7) * 43758.5453;
  return n - Math.floor(n);
}
function vnoise2(x, z, sd) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = h2(ix, iz, sd), b = h2(ix + 1, iz, sd), c = h2(ix, iz + 1, sd), d = h2(ix + 1, iz + 1, sd);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function voroF1(x, z, cell, sd) {
  // jittered-grid Voronoi F1: each seed makes a pressed peak, cell borders make the creases between them
  const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
  let best = 1e9;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const gx = cx + dx, gz = cz + dz;
      const px = (gx + 0.15 + 0.70 * h2(gx, gz, sd)) * cell;
      const pz = (gz + 0.15 + 0.70 * h2(gx, gz, sd + 9.1)) * cell;
      const d = Math.hypot(x - px, z - pz);
      if (d < best) best = d;
    }
  }
  return best;
}
// the floor of room 08 — wetted twice: an irregular oval of cockled paper in the middle, quiet swell outside
function cockleHeight(x, z) {
  const qx = (x - 18.4) / 3.55, qz = (z + 61.5) / 3.15;
  const q = Math.sqrt(qx * qx + qz * qz) + 0.16 * (vnoise2(x * 0.42, z * 0.42, 3.3) - 0.5);
  const t = Math.min(1, Math.max(0, (q - 0.72) / 0.42));
  const S = 1 - t * t * (3 - 2 * t);                 // 1 in the overlap → 0 past its border
  let h = 0.022 * Math.sin(x * 0.62 + z * 0.31 + 1.3) * Math.sin(z * 0.52 - x * 0.18 + 0.6);
  h += 0.016 * (vnoise2(x * 0.55, z * 0.55, 5.7) - 0.5);
  if (S > 0.002) {
    const f1 = voroF1(x, z, 1.06, 1.1) / 1.06;
    const f2 = voroF1(x, z, 0.45, 2.3) / 0.45;
    const f3 = voroF1(x, z, 0.24, 4.7) / 0.24;
    h += S * (-0.028 + 0.150 * (0.50 - f1) + 0.085 * (0.50 - f2) + 0.040 * (0.50 - f3));
  }
  const e1 = (q - 0.86) / 0.045, e2 = (q - 0.955) / 0.035;
  h += 0.012 * (Math.exp(-e1 * e1) + 0.55 * Math.exp(-e2 * e2));   // the pressed double border round the overlap
  return h;
}

/* ----------------------------------------------- room 10 · the dried ground */

// the path of the valley that is cut through the floor of room 10 (a function of z)
function valleyX(z) {
  return 5.6 + 0.42 * Math.sin((z + 71.2) * 0.52 + 0.4) + 0.18 * Math.sin((z + 71.2) * 1.15 + 1.7);
}

// The floor of room 10 — the dried sheet read as ground. Terraces step up to a highland west of
// centre (the place pressed deepest stands highest), each step ringed by a pale contour band,
// and one shallow valley is cut from the door to the work wall.
function terrainHeight(x, z) {
  const cx = 4.7, cz = -79.8;
  let q = Math.hypot((x - cx) / 6.4, (z - cz) / 5.9);
  q += 0.15 * (vnoise2(x * 0.42, z * 0.42, 6.3) - 0.5) + 0.06 * (vnoise2(x * 1.15, z * 1.15, 2.1) - 0.5);
  let h = 0;
  const steps = [0.96, 0.82, 0.69, 0.57, 0.46, 0.36, 0.27, 0.19];
  for (let i = 0; i < steps.length; i++) {
    const t = Math.min(1, Math.max(0, (steps[i] + 0.0065 - q) / 0.013));
    h += 0.034 * (t * t * (3 - 2 * t));
  }
  h += 0.016 * (vnoise2(x * 0.62, z * 0.62, 4.4) - 0.5) + 0.008 * (vnoise2(x * 1.6, z * 1.6, 8.8) - 0.5);
  const dv = Math.abs(x - valleyX(z));
  const wv = 0.90 + 0.20 * Math.sin((z + 71.2) * 0.7 + 2.0);
  const tv = Math.min(1, Math.max(0, (dv - wv * 0.45) / (wv * 0.95)));
  h *= tv * tv * (3 - 2 * tv);
  return h;
}

/* ------------------------------------------------ room 11 · the frosted ground */

// The floor of room 11 — the same terrain sheet as room 10, turned a quarter so its valley runs from
// the door in the east wall to the work wall; here read as the ground under a first frost.
function frostHeight(x, z) {
  return terrainHeight(5.6 - (z + 79.6), x - 69.6);
}

/* ------------------------------------------------ room 12 · the thawed ground */

// The floor of room 12 — the same terrain sheet again, mirrored so the highland stands east of the
// valley, turned so the valley runs from the door in the north wall to the work wall.
function thawHeight(x, z) {
  return terrainHeight(5.6 - (x + 9.7), -71.2 - (z + 69.0) * 0.9714);
}
// the centre line of the valley in room 12 (x as a function of z)
function thawValleyX(z) {
  const tz = -71.2 - (z + 69.0) * 0.9714;
  return -4.1 - valleyX(tz);
}

/* ------------------------------------------------ room 13 · the waterlines */

// The floor of room 13 — the same terraced sheet once more, turned so the valley runs from the
// door in the east wall to the work wall; the valley floor is now dry.
function settledHeight(x, z) {
  return terrainHeight(5.6 - (z + 62.0), x - 53.4);
}
// the centre line of the valley in room 13 (z as a function of x)
function settledValleyZ(x) {
  return -56.4 - valleyX(x - 53.4);
}

/* -------------------------------------------------------------- builder */

export function buildExhibition({ scene, renderer, liveTexture, liveTexture09, liveTexture14, liveTexture15, liveTexture16, liveTexture17, liveTexture18, liveTexture19, liveTexture20, liveTexture21, liveTexture22, liveTexture23, liveTexture24, liveTexture25, liveTexture26, liveTexture27, liveTexture28, liveTexture29, liveTexture30, liveTexture31, liveTexture32, liveTexture33, liveTexture34, liveTexture35, liveTexture36, liveTexture37, liveTexture38, liveTexture39, liveTexture40, liveTexture41, liveTexture42, liveTexture43, liveTexture44, liveTexture45, liveTexture46, liveTexture47, liveTexture48, liveTexture49, liveTexture50, liveTexture51, liveTexture52, liveTexture53, liveTexture54, liveTexture55, liveTexture56, liveTexture57, liveTexture58, liveTexture59, liveTexture60, liveTexture61, liveTexture62, liveTexture63, liveTexture64, liveTexture65, liveTexture66, liveTexture67, liveTexture68, liveTexture69, liveTexture70, liveTexture71, liveTexture72, liveTexture73, liveTexture74, liveTexture75, liveTexture76, liveTexture77, liveTexture78, liveTexture79, liveTexture80, liveTexture81, liveTexture82, liveTexture83, liveTexture84, liveTexture85, liveTexture86, liveTexture87, liveTexture88, liveTexture89, liveTexture90, images = {} }) {
  const coarse = (typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches) || window.innerWidth < 760;
  const tex = createTextures(renderer);
  const M = createMaterials(renderer, tex);
  scene.environment = tex.env;
  scene.environmentIntensity = 0.55;
  scene.background = new THREE.Color(0x070708);

  const root = new THREE.Group();
  root.name = "exhibition";
  scene.add(root);

  const G = {
    shell: new THREE.Group(),     // walls, floors, ceilings
    prop: new THREE.Group(),      // pools, wall, bench, panels
    decal: new THREE.Group(),     // additive light patches / AO
    art: new THREE.Group(),       // artworks + frames + labels
    dyn: new THREE.Group(),       // beams, dust, water (hidden in reflection)
  };
  Object.values(G).forEach((g) => root.add(g));

  const floorMeshes = []; // for click-to-walk raycasting
  const artMeshes = [];   // { mesh, id }
  const beamMats = [];
  const ripples = [];     // shader materials needing uTime

  function addFloor(x0, x1, z0, z1, mat, zone) {
    const w = x1 - x0, d = z1 - z0;
    const m = planeMesh(G.shell, w, d, mat, {
      pos: [(x0 + x1) / 2, 0, (z0 + z1) / 2],
      rot: [-PI / 2, 0, 0],
    });
    m.userData.floor = true;
    floorMeshes.push(m);
    return m;
  }

  // AO strip along the bottom of a wall. dir = unit direction the strip faces.
  function ao(baseX, baseZ, dirX, dirZ, width, height, opacity = 0.42) {
    // strip lies against the wall; plane normal = dir, bottom at y=0
    const mat = aoMaterial(opacity);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
    // 12 mm clear of the wall face (less than that shimmers against the wall in mobile depth precision)
    m.position.set(baseX + dirX * 0.012, height / 2, baseZ + dirZ * 0.012);
    m.rotation.y = Math.atan2(dirX, dirZ);
    m.renderOrder = 1;
    G.decal.add(m);
    return m;
  }

  /* ============================================================== I. CORRIDOR */

  // corridor floor stops at the threshold: the court-side strip (4.8–5.3) is laid once, in floorCourt,
  // so the two floors meet edge to edge instead of overlapping at the corridor mouth
  addFloor(-1.35, 1.35, 5.3, 13.2, M.floorCorridor);
  addFloor(-1.35, 1.35, 4.8, 5.3, M.floorCourt); // threshold into the court

  const corWallMat = M.corridorWall.clone();
  corWallMat.side = THREE.DoubleSide;
  corWallMat.map = tex.darkConcrete;
  // tilted side walls (6° inward toward the top, like the ramp at Chichu)
  {
    const slope = Math.hypot(3.0, 0.315);
    const su = 8.4 / TILE, sv = slope / TILE;
    // east wall, inner face: single-sided is enough with FrontSide after ordering
    quad(G.shell, [[1.35, 0, 4.8], [1.35, 0, 13.2], [1.035, 3.0, 13.2], [1.035, 3.0, 4.8]], corWallMat, [su, sv]);
    quad(G.shell, [[-1.35, 0, 13.2], [-1.35, 0, 4.8], [-1.035, 3.0, 4.8], [-1.035, 3.0, 13.2]], corWallMat, [su, sv]);
  }
  // ceiling with a thin slit of sky running its length
  // (starts behind the court wall's lintel: the doorway soffit is the lintel itself, not a duplicate plane)
  slab(G.shell, -1.2, 1.2, 3.0, 3.3, 5.3, 13.2, [{ x0: -0.055, x1: 0.055, z0: 5.35, z1: 12.7 }], M.corridorWall);
  planeMesh(G.prop, 0.9, 7.4, M.skyStrip, { pos: [0, 3.72, 9.0], rot: [PI / 2, 0, 0], rawUv: true });

  // corridor mouth into the court (the court's south wall is built below)
  // south end wall behind the visitor, with one hairline of light
  box(G.shell, -1.8, 1.8, 0, 3.3, 13.2, 13.6, M.corridorWall);
  planeMesh(G.prop, 1.3, 0.055, M.baseLight, { pos: [0, 2.28, 13.186], rot: [0, PI, 0], rawUv: true });

  // light channels at the base of the tilted walls (lifted clear of the floor plane)
  planeMesh(G.prop, 0.075, 8.1, M.baseLight, { pos: [1.31, 0.012, 9.0], rot: [-PI / 2, 0, 0], rawUv: true });
  planeMesh(G.prop, 0.075, 8.1, M.baseLight, { pos: [-1.31, 0.012, 9.0], rot: [-PI / 2, 0, 0], rawUv: true });

  // light falling from the slit
  {
    const mat = beamMaterial(0xfff0d8, 0.085);
    beamMats.push(mat);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(7.3, 1.85), mat);
    m.position.set(0, 2.08, 9.0);
    m.rotation.y = PI / 2; // plane in Y-Z
    G.dyn.add(m);
    // floor patch under the slit
    planeMesh(G.decal, 0.42, 7.3, glowRectMaterial(0xfff0d8, 0.30, 0.4, 0.06), { pos: [0, 0.016, 9.0], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
    // glow at wall bases — laid on the tilted wall itself, 12 mm clear of its plane
    const gMat = glowRectMaterial(0xffe2c2, 0.14, 0.04, 0.5);
    const gy0 = 0.025, gy1 = 0.575, gz0 = 4.85, gz1 = 13.15;
    for (const side of [1, -1]) {
      const xb = side * (1.35 - 0.105 * gy0 - 0.012), xt = side * (1.35 - 0.105 * gy1 - 0.012);
      const gq = quad(G.decal, [[xb, gy0, gz0], [xb, gy0, gz1], [xt, gy1, gz1], [xt, gy1, gz0]], gMat, [1, 1]);
      gq.renderOrder = 2;
    }
  }
  // AO along corridor walls: strips lying on the 6° tilted faces, 12 mm toward the room
  for (const side of [1, -1]) {
    const mat = aoMaterial(0.5);
    const z0 = 4.85, z1 = 13.15, h = 0.9;
    const xb = side * (1.35 - 0.012), xt = side * (1.35 - 0.105 * h - 0.012);
    const m = quad(G.decal, [[xb, 0, z0], [xb, 0, z1], [xt, h, z1], [xt, h, z0]], mat, [1, 1]);
    m.renderOrder = 1;
  }

  /* ================================================================= II. COURT */

  const POOL = { x0: -4.3, x1: -1.05, z0: -3.4, z1: 1.0 };
  // court floor, with the pool footprint left open (no coplanar floor under the pool lining / water)
  for (const r of subtractRect({ x0: -5.5, x1: 5.5, z0: -4.8, z1: 4.8 }, POOL)) {
    addFloor(r.x0, r.x1, r.z0, r.z1, M.floorCourt);
  }

  // walls (0.5 m thick)
  wallZ(G.shell, -6.0, 6.0, 4.8, 5.3, 8.0, M.courtWall, { a0: -1.35, a1: 1.35, top: 3.0 });      // south (corridor)
  wallZ(G.shell, -6.0, 6.0, -5.3, -4.8, 8.0, M.courtWall, { a0: -0.9, a1: 0.9, top: 3.12 });    // north (gallery 01)
  box(G.shell, -6.0, -5.5, 0, 8.0, -4.8, 4.8, M.courtWall);                                      // west
  box(G.shell, 5.5, 6.0, 0, 8.0, -4.8, 4.8, M.courtWall);                                        // east

  // roof with a square oculus; a 0.95 m well rises to the sky
  const OC = { x0: -2.6, x1: 1.2, z0: -2.5, z1: 1.3 };
  slab(G.shell, -6.0, 6.0, 8.0, 8.4, -5.3, 5.3, [OC], M.courtWall);
  box(G.shell, -3.1, 1.7, 8.4, 9.4, -3.0, -2.5, M.courtWall);
  box(G.shell, -3.1, 1.7, 8.4, 9.4, 1.3, 1.8, M.courtWall);
  box(G.shell, -3.1, -2.6, 8.4, 9.4, -2.5, 1.3, M.courtWall);
  box(G.shell, 1.2, 1.7, 8.4, 9.4, -2.5, 1.3, M.courtWall);

  // sky
  const skyMat = skyMaterial();
  const skyMesh = planeMesh(G.dyn, 48, 48, skyMat, { pos: [-0.7, 9.42, -0.6], rot: [PI / 2, 0, 0], rawUv: true });
  skyMesh.renderOrder = -2;

  // reflecting pool (3.25 × 4.4 m) — flush with the floor, west of the axis
  // dark lining under the water (the court floor above is cut away here, so the lining sits alone)
  planeMesh(G.prop, POOL.x1 - POOL.x0, POOL.z1 - POOL.z0, new THREE.MeshBasicMaterial({ color: 0x05070a, toneMapped: false }),
    { pos: [(POOL.x0 + POOL.x1) / 2, 0.002, (POOL.z0 + POOL.z1) / 2], rot: [-PI / 2, 0, 0], rawUv: true });
  // stone edge
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x2b2a28, roughness: 0.45, metalness: 0.05, envMapIntensity: 0.5 });
  box(G.prop, POOL.x0 - 0.05, POOL.x1 + 0.05, 0, 0.022, POOL.z0 - 0.05, POOL.z0, edgeMat);
  box(G.prop, POOL.x0 - 0.05, POOL.x1 + 0.05, 0, 0.022, POOL.z1, POOL.z1 + 0.05, edgeMat);
  box(G.prop, POOL.x0 - 0.05, POOL.x0, 0, 0.022, POOL.z0, POOL.z1, edgeMat);
  box(G.prop, POOL.x1, POOL.x1 + 0.05, 0, 0.022, POOL.z0, POOL.z1, edgeMat);

  // water with real planar reflection
  const rtSize = coarse ? 256 : Math.min(768, Math.max(384, Math.floor(window.innerWidth * 0.5)));
  const waterRT = new THREE.WebGLRenderTarget(rtSize, rtSize, { depthBuffer: true });
  waterRT.texture.minFilter = THREE.LinearFilter;
  waterRT.texture.magFilter = THREE.LinearFilter;
  waterRT.texture.generateMipmaps = false;
  const textureMatrix = new THREE.Matrix4();
  const waterMat = waterMaterial(waterRT.texture, textureMatrix);
  ripples.push(waterMat);
  const water = planeMesh(G.dyn, POOL.x1 - POOL.x0, POOL.z1 - POOL.z0, waterMat, {
    pos: [(POOL.x0 + POOL.x1) / 2, 0.026, (POOL.z0 + POOL.z1) / 2],
    rot: [-PI / 2, 0, 0], rawUv: true,
  });
  water.renderOrder = 0;
  const virtualCam = new THREE.PerspectiveCamera();
  virtualCam.layers.enableAll();

  // floating title wall (east of the axis) with the exhibition title
  box(G.prop, 2.85, 3.30, 0.16, 6.8, -4.2, 1.0, M.courtWall);
  planeMesh(G.prop, 0.34, 5.2, M.baseLight, { pos: [3.075, 0.012, -1.6], rot: [-PI / 2, 0, 0], rawUv: true });
  planeMesh(G.prop, 3.2, 4.0, M.titleWall, {
    pos: [2.832, 3.28, -1.6], rot: [0, -PI / 2, 0], rawUv: true, order: 3,
  });
  // shadow under the floating wall
  planeMesh(G.decal, 3.3, 0.5, glowRectMaterial(0x000000, 0.5, 0.02, 0.4), { pos: [2.82, 0.24, -1.6], rot: [0, -PI / 2, 0], rawUv: true, order: 1 });

  // stone bench facing the pool
  box(G.prop, 1.25, 1.8, 0.1, 0.46, -2.2, 0.6, M.bench);
  box(G.prop, 1.3, 1.75, 0.0, 0.1, -2.1, -1.9, edgeMat);
  box(G.prop, 1.3, 1.75, 0.0, 0.1, 0.3, 0.5, edgeMat);

  // court light: the oculus shaft, floor pool, dust
  {
    const floorPool = planeMesh(G.decal, 4.9, 4.9, glowRectMaterial(0xfff0d8, 0.20, 0.22, 0.22), {
      pos: [-0.25, 0.016, -0.1], rot: [-PI / 2, 0, -0.2], rawUv: true, order: 2,
    });
    floorPool.name = "courtFloorLight";
    // four light curtains from the oculus to the floor
    const bm = beamMaterial(0xfff2dd, 0.055);
    beamMats.push(bm);
    const cy = 4.0, h = 8.0, wTop = 3.8, wBot = 4.4;
    const mk = (w) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), bm);
      G.dyn.add(m);
      return m;
    };
    // four sides (vertical planes); keep the volume gentle
    const s = [mk(3.8), mk(3.8), mk(3.8), mk(3.8)];
    s[0].rotation.y = 0; s[0].position.set(-0.7, cy, -2.5);
    s[1].rotation.y = PI; s[1].position.set(-0.7, cy, 1.3);
    s[2].rotation.y = PI / 2; s[2].position.set(-2.6, cy, -0.6);
    s[3].rotation.y = -PI / 2; s[3].position.set(1.2, cy, -0.6);
    // warm wall washes where the court light lands
    planeMesh(G.decal, 5.0, 5.0, glowSpotMaterial(0xfff0d8, 0.16), { pos: [-4.2, 3.4, -4.782], rot: [0, 0, 0], rawUv: true, order: 2 });
    planeMesh(G.decal, 5.5, 4.0, glowSpotMaterial(0xfff0d8, 0.10), { pos: [4.2, 3.2, 4.78], rot: [0, PI, 0], rawUv: true, order: 2 });
  }

  // dust drifting in the oculus light
  const dust = (() => {
    const N = 64;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 4242;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      base[i * 3] = -2.5 + rnd() * 3.6;
      base[i * 3 + 1] = 2.6 + rnd() * 5.2;
      base[i * 3 + 2] = -2.4 + rnd() * 3.5;
      pos[i * 3] = base[i * 3]; pos[i * 3 + 1] = base[i * 3 + 1]; pos[i * 3 + 2] = base[i * 3 + 2];
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfff4e4, size: 0.022, map: tex.glow, transparent: true, opacity: 0.30,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // AO at wall bases of the court (skipping door openings)
  ao(-3.5, 4.79, 0, -1, 4.0, 1.0, 0.36);
  ao(3.48, 4.79, 0, -1, 4.04, 1.0, 0.36);
  ao(-3.2, -4.79, 0, 1, 4.6, 1.0, 0.34);
  ao(3.2, -4.79, 0, 1, 4.6, 1.0, 0.34);
  ao(-5.49, 0, 1, 0, 9.4, 1.0, 0.36);
  ao(5.49, 0, -1, 0, 9.4, 1.0, 0.36);

  /* ============================================================ III. ROOM 01 */
  addFloor(-4.5, 4.5, -14.3, -5.3, M.floorDark);
  addFloor(-0.9, 0.9, -5.3, -4.8, M.floorDark); // threshold

  box(G.shell, -4.9, -4.5, 0, 5.4, -14.3, -5.3, M.darkWall);                                 // west
  box(G.shell, -4.9, 4.9, 0, 5.4, -14.7, -14.3, M.darkWall);                                 // north
  wallX(G.shell, 4.5, 4.9, -14.3, -5.3, 5.4, M.darkWall, { a0: -12.5, a1: -10.7, top: 3.0 }); // east (door)
  // dark lining on the court wall's room side (leaving the door open)
  planeMesh(G.shell, 3.6, 5.4, M.darkWall, { pos: [-2.7, 2.7, -5.322], rot: [0, PI, 0] });
  planeMesh(G.shell, 3.6, 5.4, M.darkWall, { pos: [2.7, 2.7, -5.322], rot: [0, PI, 0] });
  planeMesh(G.shell, 1.8, 2.28, M.darkWall, { pos: [0, 4.26, -5.322], rot: [0, PI, 0] });
  // ceiling with one long slit on the axis
  slab(G.shell, -4.9, 4.9, 5.4, 5.8, -14.7, -5.3, [{ x0: -0.11, x1: 0.11, z0: -13.5, z1: -6.1 }], M.darkWall);
  planeMesh(G.prop, 1.0, 8.0, M.skyStrip, { pos: [0, 6.1, -9.8], rot: [PI / 2, 0, 0], rawUv: true });

  // slit beam + floor blade
  {
    const bm = beamMaterial(0xffefd6, 0.075);
    beamMats.push(bm);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 2.3), bm);
    m.position.set(0, 4.2, -9.8);
    m.rotation.y = PI / 2;
    G.dyn.add(m);
    planeMesh(G.decal, 0.6, 7.5, glowRectMaterial(0xffefd6, 0.26, 0.4, 0.05), { pos: [0, 0.016, -9.8], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  }

  // light on work 01
  planeMesh(G.decal, 4.6, 4.9, glowSpotMaterial(0xfff0da, 0.5, 1.6), { pos: [0, 2.0, -14.282], rot: [0, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.5, 3.2, glowRectMaterial(0xfff3e2, 0.34, 0.3, 0.22), { pos: [0, 1.66, -14.272], rot: [0, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 3.6, 2.4, glowSpotMaterial(0xfff0da, 0.14), { pos: [0, 0.016, -12.6], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // AO room 01
  ao(-4.49, -9.8, 1, 0, 8.8, 0.8, 0.45);
  ao(4.49, -13.4, -1, 0, 1.8, 0.8, 0.45);
  ao(4.49, -8.0, -1, 0, 5.3, 0.8, 0.45);
  ao(0, -14.29, 0, 1, 9.0, 0.8, 0.45);
  ao(-2.7, -5.322, 0, -1, 3.6, 0.8, 0.45);
  ao(2.7, -5.322, 0, -1, 3.6, 0.8, 0.45);

  // bench on the west side
  box(G.prop, -3.9, -3.34, 0.1, 0.46, -12.8, -10.8, M.bench);

  /* ============================================================= IV. LINK 12 */
  addFloor(4.5, 4.9, -12.5, -10.7, M.floorDark);
  addFloor(4.9, 7.7, -12.5, -10.7, M.floorDark);
  addFloor(7.7, 8.1, -12.5, -10.7, M.floorDark);
  box(G.shell, 4.9, 7.7, 0, 3.0, -12.9, -12.5, M.linkWall);
  box(G.shell, 4.9, 7.7, 0, 3.0, -10.7, -10.3, M.linkWall);
  slab(G.shell, 4.9, 7.7, 3.0, 3.3, -12.9, -10.3, [], M.linkWall);
  planeMesh(G.prop, 0.06, 2.2, M.baseLight, { pos: [6.3, 2.98, -11.6], rot: [PI / 2, 0, 0], rawUv: true });
  planeMesh(G.decal, 1.9, 2.6, glowSpotMaterial(0xffe6c4, 0.16), { pos: [6.3, 0.016, -11.6], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  ao(6.3, -12.49, 0, 1, 2.8, 0.7, 0.5);
  ao(6.3, -10.71, 0, -1, 2.8, 0.7, 0.5);

  /* ============================================================ V. ROOM 02 */
  addFloor(8.1, 16.6, -14.7, -6.3, M.floorTerrazzo);

  wallX(G.shell, 7.7, 8.1, -14.7, -6.3, 5.2, M.lightWall, { a0: -12.5, a1: -10.7, top: 3.0 }); // west (door)
  box(G.shell, 16.6, 17.0, 0, 5.2, -14.7, -6.3, M.lightWall);                                  // east
  box(G.shell, 7.7, 17.0, 0, 5.2, -6.3, -5.9, M.lightWall);                                    // south
  wallZ(G.shell, 7.7, 17.0, -15.1, -14.7, 5.2, M.lightWall, { a0: 10.2, a1: 12.0, top: 3.0 }); // north (door)

  // ceiling with the luminous opening (4.6 × 4.8 m)
  const LC = { x0: 9.9, x1: 14.5, z0: -12.9, z1: -8.1 };
  slab(G.shell, 7.7, 17.0, 5.2, 5.6, -15.1, -5.9, [LC], M.lightWall);
  // the frosted glass ceiling, recessed a little
  planeMesh(G.prop, LC.x1 - LC.x0, LC.z1 - LC.z0, M.panelFrosted, {
    pos: [(LC.x0 + LC.x1) / 2, 5.66, (LC.z0 + LC.z1) / 2], rot: [PI / 2, 0, 0], rawUv: true,
  });
  // soft curtain of light under the ceiling + floor glow
  {
    const bm = beamMaterial(0xeef3f8, 0.07);
    beamMats.push(bm);
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(LC.x1 - LC.x0, 4.4), bm);
    p1.position.set((LC.x0 + LC.x1) / 2, 3.42, (LC.z0 + LC.z1) / 2);
    p1.rotation.y = PI / 2;
    G.dyn.add(p1);
    const p2 = new THREE.Mesh(new THREE.PlaneGeometry(LC.x1 - LC.x0, 4.4), bm);
    p2.position.copy(p1.position);
    G.dyn.add(p2);
    planeMesh(G.decal, 5.4, 5.6, glowRectMaterial(0xeef3f8, 0.22, 0.3, 0.3), { pos: [12.2, 0.016, -10.5], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
    planeMesh(G.decal, 4.6, 4.8, glowSpotMaterial(0xeef3f8, 0.5, 1.4), { pos: [12.2, 5.59, -10.5], rot: [PI / 2, 0, 0], rawUv: true, order: 2 });
    // gentle wash around work 02
    planeMesh(G.decal, 4.4, 4.4, glowSpotMaterial(0xf1f5f9, 0.28, 1.5), { pos: [16.585, 1.95, -10.6], rot: [0, -PI / 2, 0], rawUv: true, order: 2 });
  }

  ao(8.11, -13.6, 1, 0, 2.15, 0.7, 0.22);
  ao(8.11, -8.5, 1, 0, 4.3, 0.7, 0.22);
  ao(8.95, -14.69, 0, 1, 2.45, 0.7, 0.22);
  ao(14.5, -14.69, 0, 1, 4.9, 0.7, 0.22);
  ao(12.35, -6.31, 0, -1, 9.2, 0.7, 0.22);
  ao(16.59, -10.6, -1, 0, 8.3, 0.7, 0.22);

  /* ============================================================ VI. LINK 23 */
  addFloor(10.2, 12.0, -15.1, -14.7, M.floorDark);
  addFloor(10.2, 12.0, -16.7, -15.1, M.floorDark);
  addFloor(10.2, 12.0, -17.1, -16.7, M.floorDark);
  box(G.shell, 9.8, 10.2, 0, 3.0, -16.7, -15.1, M.linkWall);
  box(G.shell, 12.0, 12.4, 0, 3.0, -16.7, -15.1, M.linkWall);
  slab(G.shell, 9.8, 12.4, 3.0, 3.3, -16.7, -15.1, [], M.linkWall);
  planeMesh(G.prop, 0.06, 1.8, M.baseLight, { pos: [11.1, 2.98, -15.9], rot: [PI / 2, 0, 0], rawUv: true });
  planeMesh(G.decal, 1.5, 2.0, glowSpotMaterial(0xffe6c4, 0.14), { pos: [11.1, 0.016, -15.9], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  ao(10.21, -15.9, 1, 0, 1.5, 0.7, 0.5);
  ao(11.99, -15.9, -1, 0, 1.5, 0.7, 0.5);

  /* =========================================================== VII. ROOM 03 */
  addFloor(6.6, 15.1, -25.1, -17.1, M.floorWarm);

  wallZ(G.shell, 6.2, 15.5, -17.1, -16.7, 5.4, M.warmWall, { a0: 10.2, a1: 12.0, top: 3.0 });  // south (door)
  box(G.shell, 6.2, 15.5, 0, 5.4, -25.5, -25.1, M.warmWall);                                    // north
  box(G.shell, 15.1, 15.5, 0, 5.4, -25.5, -16.7, M.warmWall);                                   // east
  wallX(G.shell, 6.2, 6.6, -25.5, -16.7, 5.4, M.warmWall, { a0: -22.6, a1: -20.8, top: 3.0 });  // west (door)

  // three parallel slits in the roof — one plate of light, printed three times
  const SLIT_X = [8.58, 10.2, 11.82];
  const slitHoles = SLIT_X.map((cx) => ({ x0: cx - 0.15, x1: cx + 0.15, z0: -24.5, z1: -18.4 }));
  slab(G.shell, 6.2, 15.5, 5.4, 5.8, -25.5, -16.7, slitHoles, M.warmWall);
  for (const cx of SLIT_X) {
    planeMesh(G.prop, 0.95, 6.6, M.skyStrip, { pos: [cx, 6.15, -21.45], rot: [PI / 2, 0, 0], rawUv: true });
    const bm = beamMaterial(0xfff1dd, 0.10);
    beamMats.push(bm);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 4.7), bm);
    m.position.set(cx + 0.14, 3.05, -21.4);
    m.rotation.y = PI / 2;
    m.rotation.z = -0.07; // a slight lean, as if the plate were printed a little off
    G.dyn.add(m);
    // blade of light on the floor, tilted
    planeMesh(G.decal, 0.74, 6.0, glowRectMaterial(0xfff1dd, 0.52, 0.4, 0.07), {
      pos: [cx + 0.34, 0.016, -21.35], rot: [-PI / 2, 0, 0.07], rawUv: true, order: 2,
    });
    // the same blade grazing the north wall, slightly skewed
    planeMesh(G.decal, 0.84, 4.9, glowRectMaterial(0xfff1dd, 0.29, 0.42, 0.1), {
      pos: [cx + 0.34, 2.65, -25.08], rot: [0, 0, -0.055], rawUv: true, order: 2,
    });
  }
  // broad soft wash behind work 03
  planeMesh(G.decal, 4.6, 4.9, glowSpotMaterial(0xfff0dc, 0.30, 1.6), { pos: [10.2, 2.0, -25.072], rot: [0, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 3.8, 2.2, glowSpotMaterial(0xfff0dc, 0.14), { pos: [10.2, 0.016, -23.6], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  ao(6.61, -24.05, 1, 0, 2.85, 0.75, 0.4);
  ao(6.61, -18.75, 1, 0, 4.05, 0.75, 0.4);
  ao(15.09, -21.1, -1, 0, 8.7, 0.75, 0.4);
  ao(8.2, -17.11, 0, -1, 3.95, 0.75, 0.4);
  ao(13.75, -17.11, 0, -1, 3.45, 0.75, 0.4);
  ao(10.85, -25.09, 0, 1, 9.2, 0.75, 0.4);

  /* ============================================================ VIII. LINK 34 */
  addFloor(6.2, 6.6, -22.6, -20.8, M.floorDark);
  addFloor(3.8, 6.2, -22.6, -20.8, M.floorDark);
  addFloor(3.4, 3.8, -22.6, -20.8, M.floorDark);
  // the link closes between the two door walls (room 04's east wall at x=3.8, room 03's west wall at x=6.2):
  // its walls and ceiling no longer run into the door jambs and lintels, where their faces used to coincide
  box(G.shell, 3.8, 6.2, 0, 3.0, -23.0, -22.6, M.linkWall);
  box(G.shell, 3.8, 6.2, 0, 3.0, -20.8, -20.4, M.linkWall);
  slab(G.shell, 3.8, 6.2, 3.0, 3.3, -23.0, -20.4, [], M.linkWall);
  planeMesh(G.prop, 0.04, 1.6, M.baseLight, { pos: [5.0, 2.98, -21.7], rot: [PI / 2, 0, 0], rawUv: true });
  ao(5.0, -22.59, 0, 1, 2.36, 0.6, 0.55);
  ao(5.0, -20.81, 0, -1, 2.36, 0.6, 0.55);

  /* =========================================================== IX. ROOM 04 */
  addFloor(-2.8, 3.4, -26.5, -18.7, M.floorBlack);

  wallX(G.shell, 3.4, 3.8, -26.5, -18.7, 4.8, M.blackWall, { a0: -22.6, a1: -20.8, top: 3.0 }); // east (door)
  box(G.shell, -3.2, -2.8, 0, 4.8, -26.5, -18.7, M.blackWall);                                   // west
  wallZ(G.shell, -3.2, 3.8, -26.9, -26.5, 4.8, M.blackWall, { a0: 0.7, a1: 2.3, top: 3.0 }); // north (door to link 45)
  box(G.shell, -3.2, 3.8, 0, 4.8, -18.7, -18.3, M.blackWall);                                    // south
  slab(G.shell, -3.2, 3.8, 4.8, 5.2, -26.9, -18.3, [], M.blackWall);

  // one focused wash on the wall around work 04
  planeMesh(G.decal, 3.3, 3.8, glowSpotMaterial(0xfff0dc, 0.34, 1.7), { pos: [-2.785, 1.86, -22.6], rot: [0, PI / 2, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.5, 1.7, glowSpotMaterial(0xfff0dc, 0.10), { pos: [0.2, 0.016, -22.6], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // a single red bead of light, floating where the bead sits in the painting
  // (image 0.752 from the left, 0.331 from the top → viewer's right = −Z, up = +Y)
  const beadZ = -22.6 - (0.752 - 0.5) * 1.8;
  const beadY = 1.62 + (0.5 - 0.331) * 2.4;
  const bead = new THREE.Mesh(
    new THREE.SphereGeometry(0.022, 20, 16),
    new THREE.MeshBasicMaterial({ color: 0xd9572f, toneMapped: false })
  );
  bead.position.set(-2.8 + 0.42, beadY, beadZ);
  G.prop.add(bead);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex.glow, color: 0xd75a2f, blending: THREE.AdditiveBlending, transparent: true,
    depthWrite: false, toneMapped: false, opacity: 0.85,
  }));
  halo.scale.set(0.34, 0.34, 1);
  halo.position.copy(bead.position);
  G.prop.add(halo);
  const beadLight = new THREE.PointLight(0xd2552f, 0.9, 2.6, 2);
  beadLight.position.copy(bead.position);
  G.prop.add(beadLight);

  // a low bench in the dark, facing the work
  const blackBench = M.blackWall.clone();
  blackBench.color = new THREE.Color(0x8a8a8f);
  blackBench.map = tex.darkConcrete;
  box(G.prop, 1.5, 1.95, 0.1, 0.48, -24.6, -22.7, blackBench);

  /* ============================================================ X. LINK 45 */
  addFloor(0.7, 2.3, -26.9, -26.5, M.floorDark);   // threshold through room 04's north wall
  addFloor(0.7, 2.3, -30.2, -26.9, M.floorDark);
  addFloor(0.7, 2.3, -30.6, -30.2, M.floorDark);   // threshold through room 05's south wall
  box(G.shell, 0.3, 0.7, 0, 3.0, -30.2, -26.9, M.linkWall);
  box(G.shell, 2.3, 2.7, 0, 3.0, -30.2, -26.9, M.linkWall);
  slab(G.shell, 0.3, 2.7, 3.0, 3.3, -30.2, -26.9, [], M.linkWall);
  planeMesh(G.prop, 0.06, 2.6, M.baseLight, { pos: [1.5, 2.98, -28.55], rot: [PI / 2, 0, 0], rawUv: true });
  planeMesh(G.decal, 1.2, 2.4, glowSpotMaterial(0xffe6c4, 0.12), { pos: [1.5, 0.016, -28.55], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  ao(0.71, -28.55, 1, 0, 3.1, 0.7, 0.5);
  ao(2.29, -28.55, -1, 0, 3.1, 0.7, 0.5);

  /* =========================================================== XI. ROOM 05 */
  addFloor(-3.5, 6.5, -39.0, -30.6, M.floorPale);

  wallZ(G.shell, -3.9, 6.9, -30.6, -30.2, 5.2, M.lightWall, { a0: 0.7, a1: 2.3, top: 3.0 });   // south (door)
  box(G.shell, -3.5, 6.5, 0, 5.2, -39.4, -39.0, M.lightWall);                                   // north
  wallX(G.shell, 6.5, 6.9, -39.4, -30.6, 5.2, M.lightWall, { a0: -36.2, a1: -34.4, top: 3.0 }); // east — the pale face, door to link 56
  box(G.shell, -3.9, -3.5, 0, 5.2, -39.4, -30.6, M.warmWall);                                   // west — the inked face

  // one long slit in the ceiling along the fold — a single line of light
  slab(G.shell, -3.9, 6.9, 5.2, 5.6, -39.4, -30.2, [{ x0: 1.44, x1: 1.56, z0: -38.2, z1: -31.4 }], M.lightWall);
  planeMesh(G.prop, 0.95, 7.6, M.skyStrip, { pos: [1.5, 5.92, -34.8], rot: [PI / 2, 0, 0], rawUv: true });
  {
    const bm = beamMaterial(0xfff1de, 0.085);
    beamMats.push(bm);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6.9, 2.3), bm);
    m.position.set(1.5, 4.05, -34.8);
    m.rotation.y = PI / 2;
    G.dyn.add(m);
    // blade of light on the floor, running straight to the work
    planeMesh(G.decal, 0.46, 6.9, glowRectMaterial(0xfff1de, 0.34, 0.4, 0.055), {
      pos: [1.5, 0.016, -34.8], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
    });
  }

  // two tall blades facing each other — the two faces of the fold, a narrow walk between them
  box(G.prop, 0.84, 1.00, 0, 2.5, -34.6, -31.8, M.warmWall);   // west blade: the inked face
  box(G.prop, 2.00, 2.16, 0, 2.5, -34.6, -31.8, M.lightWall);  // east blade: the pale face

  // light on work 05
  planeMesh(G.decal, 4.6, 4.9, glowSpotMaterial(0xfff0dc, 0.34, 1.6), { pos: [1.5, 2.0, -38.972], rot: [0, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 3.4, 2.0, glowSpotMaterial(0xfff0dc, 0.14), { pos: [1.5, 0.016, -37.2], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  ao(-3.49, -35.0, 1, 0, 8.4, 0.7, 0.3);
  ao(6.49, -37.72, -1, 0, 2.86, 0.7, 0.3);
  ao(6.49, -32.62, -1, 0, 3.46, 0.7, 0.3);
  ao(1.5, -38.99, 0, 1, 9.6, 0.72, 0.36);
  ao(-1.4, -30.61, 0, -1, 4.2, 0.72, 0.3);
  ao(4.4, -30.61, 0, -1, 4.2, 0.72, 0.3);

  /* =========================================================== XII. LINK 56 */
  // a low, dry link east through the pale face of the fold room
  addFloor(6.9, 10.9, -36.2, -34.4, M.floorPale);
  box(G.shell, 6.9, 10.5, 0, 2.9, -36.6, -36.2, M.warmWall);   // north
  box(G.shell, 6.9, 10.5, 0, 2.9, -34.4, -34.0, M.warmWall);   // south
  slab(G.shell, 6.9, 10.5, 2.9, 3.2, -36.6, -34.0, [], M.warmWall);
  planeMesh(G.prop, 0.06, 3.2, M.baseLight, { pos: [8.7, 2.88, -35.3], rot: [PI / 2, 0, 0], rawUv: true });
  planeMesh(G.decal, 3.2, 1.4, glowSpotMaterial(0xffe6c4, 0.10), { pos: [8.7, 0.016, -35.3], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  ao(8.7, -36.19, 0, 1, 3.2, 0.6, 0.5);
  ao(8.7, -34.41, 0, -1, 3.2, 0.6, 0.5);

  /* ====================================================== XII. ROOM 06 — THE DRY ROOM */
  addFloor(10.9, 18.1, -40.2, -30.6, M.floorDry);

  wallX(G.shell, 10.5, 10.9, -40.6, -30.2, 4.8, M.lightWall, { a0: -36.2, a1: -34.4, top: 3.0 }); // west (door)
  box(G.shell, 18.1, 18.5, 0, 4.8, -40.6, -30.2, M.lightWall);                                    // east — the work wall
  wallZ(G.shell, 10.5, 18.5, -40.6, -40.2, 4.8, M.lightWall, { a0: 13.7, a1: 15.7, top: 3.0 }); // north (door to link 67)
  box(G.shell, 10.5, 18.5, 0, 4.8, -30.6, -30.2, M.lightWall);                                   // south

  // the ceiling has been let open: one wide opening to a pale, late sky
  const SKY6 = { x0: 12.3, x1: 16.8, z0: -37.7, z1: -32.5 };
  slab(G.shell, 10.5, 18.5, 4.8, 5.2, -40.6, -30.2, [SKY6], M.lightWall);
  const sky6Mat = skyMaterial();
  const sky6Mesh = planeMesh(G.dyn, SKY6.x1 - SKY6.x0 + 4.6, SKY6.z1 - SKY6.z0 + 4.6, sky6Mat, {
    pos: [(SKY6.x0 + SKY6.x1) / 2, 5.42, (SKY6.z0 + SKY6.z1) / 2], rot: [PI / 2, 0, 0], rawUv: true,
  });
  sky6Mesh.renderOrder = -2;

  // soft curtain of warm daylight falling from the opening
  {
    const cxa = (SKY6.x0 + SKY6.x1) / 2, cza = (SKY6.z0 + SKY6.z1) / 2;
    const bm = beamMaterial(0xfff0da, 0.055);
    beamMats.push(bm);
    const c1 = new THREE.Mesh(new THREE.PlaneGeometry(SKY6.z1 - SKY6.z0, 4.0), bm);
    c1.position.set(cxa, 2.9, cza);
    c1.rotation.y = PI / 2;
    G.dyn.add(c1);
    const c2 = new THREE.Mesh(new THREE.PlaneGeometry(SKY6.x1 - SKY6.x0, 4.0), bm);
    c2.position.set(cxa, 2.9, cza);
    G.dyn.add(c2);
    // pool of daylight on the dried floor
    planeMesh(G.decal, 5.8, 6.4, glowRectMaterial(0xfff0da, 0.20, 0.26, 0.26), {
      pos: [cxa, 0.016, cza], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
    });
    // glow around the opening on the ceiling
    planeMesh(G.decal, SKY6.x1 - SKY6.x0 + 1.0, SKY6.z1 - SKY6.z0 + 1.0, glowSpotMaterial(0xfff3e0, 0.15), {
      pos: [cxa, 4.788, cza], rot: [PI / 2, 0, 0], rawUv: true, order: 2,
    });
  }

  // the waterline: a faint tide mark of the water that once stood here, running round the walls
  function addWaterline(x, y, z, rotY, w, h = 1.32, tileLen = 4.0, mat = M.tideMark) {
    const geo = new THREE.PlaneGeometry(w, h);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / tileLen), uv.getY(i));
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(0, rotY, 0);
    m.renderOrder = 3;
    G.decal.add(m);
    return m;
  }
  addWaterline(18.088, 0.66, -35.4, -PI / 2, 9.4);          // east wall
  addWaterline(10.912, 0.66, -38.2, PI / 2, 4.0);           // west, north of the door
  addWaterline(10.912, 0.66, -32.5, PI / 2, 3.8);           // west, south of the door
  addWaterline(12.3, 0.66, -40.188, 0, 2.8);                // north, west of the door
  addWaterline(16.9, 0.66, -40.188, 0, 2.4);                // north, east of the door
  addWaterline(14.5, 0.66, -30.612, PI, 7.2);               // south
  addWaterline(8.7, 0.66, -36.188, 0, 3.6, 1.32, 3.2);      // link 56, north wall
  addWaterline(8.7, 0.66, -34.412, PI, 3.6, 1.32, 3.2);     // link 56, south wall

  // light on work 06
  planeMesh(G.decal, 4.6, 4.9, glowSpotMaterial(0xfff0dc, 0.32, 1.6), { pos: [18.072, 2.0, -35.2], rot: [0, -PI / 2, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 3.4, 2.2, glowSpotMaterial(0xfff0dc, 0.13), { pos: [16.6, 0.016, -35.2], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // AO room 06
  ao(12.3, -40.19, 0, 1, 2.7, 0.72, 0.30);
  ao(16.9, -40.19, 0, 1, 2.3, 0.72, 0.30);
  ao(14.5, -30.61, 0, -1, 7.1, 0.72, 0.30);
  ao(10.91, -38.2, 1, 0, 3.9, 0.72, 0.30);
  ao(10.91, -32.5, 1, 0, 3.7, 0.72, 0.30);
  ao(18.09, -35.4, -1, 0, 9.3, 0.72, 0.30);

  // the late drop: one small rust mark on the floor in front of the right side of the work
  {
    const drop = new THREE.Mesh(new THREE.CircleGeometry(0.054, 26), new THREE.MeshBasicMaterial({ color: 0x933a25, toneMapped: true }));
    drop.rotation.x = -PI / 2;
    drop.position.set(17.40, 0.012, -34.78);
    G.prop.add(drop);
    const dh = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex.glow, color: 0xb14a2c, blending: THREE.AdditiveBlending, transparent: true,
      depthWrite: false, toneMapped: false, opacity: 0.30,
    }));
    dh.scale.set(0.26, 0.26, 1);
    dh.position.set(17.40, 0.045, -34.78);
    G.prop.add(dh);
  }

  /* =========================================================== XIII. LINK 67 */
  // a low, dim link north from the dry room — toward the water that returned
  addFloor(13.7, 15.7, -40.6, -40.2, M.floorDry);                // threshold through room 06's north wall
  addFloor(13.7, 15.7, -43.4, -40.6, M.floorDry);                // the link
  addFloor(13.7, 15.7, -43.8, -43.4, M.floorDry);                // threshold through room 07's south wall
  box(G.shell, 13.4, 13.7, 0, 2.9, -43.4, -40.6, M.linkWall);    // west
  box(G.shell, 15.7, 16.0, 0, 2.9, -43.4, -40.6, M.linkWall);    // east
  slab(G.shell, 13.4, 16.0, 2.9, 3.2, -43.4, -40.6, [], M.linkWall);
  planeMesh(G.prop, 0.06, 1.9, M.baseLight, { pos: [14.7, 2.88, -42.0], rot: [PI / 2, 0, 0], rawUv: true });
  planeMesh(G.decal, 1.3, 2.2, glowSpotMaterial(0xffe6c4, 0.12), { pos: [14.7, 0.016, -42.0], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  ao(13.71, -42.0, 1, 0, 2.6, 0.62, 0.5);
  ao(15.69, -42.0, -1, 0, 2.6, 0.62, 0.5);

  /* =============================================== XIII. ROOM 07 — THE RETURNED WATER */
  // the same pale plaster as the dry room. A second, thinner water has come back:
  // two long dark basins stand either side of a dry causeway, two slits of sky lie over the water,
  // the higher line of the returned water runs round the walls, and the red drop rests at a basin's edge.
  const POOL7A = { x0: 11.6, x1: 14.0, z0: -52.6, z1: -45.0 };
  const POOL7B = { x0: 15.6, x1: 18.0, z0: -52.6, z1: -45.0 };

  {
    let rects = [{ x0: 10.3, x1: 19.3, z0: -53.8, z1: -43.8 }];
    for (const h of [POOL7A, POOL7B]) {
      const next = [];
      for (const r of rects) next.push(...subtractRect(r, h));
      rects = next;
    }
    for (const r of rects) addFloor(r.x0, r.x1, r.z0, r.z1, M.floorDry);
  }

  wallZ(G.shell, 10.0, 19.6, -43.8, -43.4, 5.2, M.lightWall, { a0: 13.7, a1: 15.7, top: 3.0 }); // south (door)
  wallZ(G.shell, 10.0, 19.6, -54.2, -53.8, 5.2, M.lightWall, { a0: 17.4, a1: 18.9, top: 2.6 }); // north — the work wall, door to link 78
  box(G.shell, 9.9, 10.3, 0, 5.2, -54.2, -43.4, M.lightWall);                                    // west
  box(G.shell, 19.3, 19.7, 0, 5.2, -54.2, -43.4, M.lightWall);                                   // east

  // two long slits in the ceiling: the first water's (narrow, dim) and the returned water's (wider, brighter)
  const SLIT7A = { x0: 12.92, x1: 13.08, z0: -51.6, z1: -45.4 };
  const SLIT7B = { x0: 16.42, x1: 16.72, z0: -51.2, z1: -45.8 };
  slab(G.shell, 10.0, 19.6, 5.2, 5.6, -54.2, -43.4, [SLIT7A, SLIT7B], M.lightWall);
  for (const [S, bladeW, bOp] of [[SLIT7A, 0.44, 0.085], [SLIT7B, 0.72, 0.105]]) {
    const cx = (S.x0 + S.x1) / 2, cz = (S.z0 + S.z1) / 2, len = S.z1 - S.z0;
    planeMesh(G.prop, 0.95, len + 0.6, M.skyStrip, { pos: [cx, 5.86, cz], rot: [PI / 2, 0, 0], rawUv: true });
    const bm = beamMaterial(0xfff0da, bOp);
    beamMats.push(bm);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len + 0.5, 4.5), bm);
    m.position.set(cx, 3.05, cz);
    m.rotation.y = PI / 2;
    G.dyn.add(m);
    // the blade of light falls into its basin and lies on the water
    planeMesh(G.decal, bladeW, len + 0.8, glowRectMaterial(0xfff0da, 0.24, 0.4, 0.07), {
      pos: [cx, 0.034, cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
    });
  }

  // the two basins: dark lining, water with a real planar reflection, a thin dark stone edge
  const edge7 = new THREE.MeshStandardMaterial({ color: 0x2b2a28, roughness: 0.42, metalness: 0.05, envMapIntensity: 0.5 });
  const darkLining7 = new THREE.MeshBasicMaterial({ color: 0x05070a, toneMapped: false });
  const rtSize7 = coarse ? 256 : window.innerWidth < 760 ? 384 : 640;
  const water07RT = new THREE.WebGLRenderTarget(rtSize7, rtSize7, { depthBuffer: true });
  water07RT.texture.minFilter = THREE.LinearFilter;
  water07RT.texture.magFilter = THREE.LinearFilter;
  water07RT.texture.generateMipmaps = false;
  const textureMatrix07 = new THREE.Matrix4();
  const water07Mat = waterMaterial(water07RT.texture, textureMatrix07, { base: 0.05, fres: 0.95, deep: [0.005, 0.007, 0.010], refl: 0.62 });
  for (const P of [POOL7A, POOL7B]) {
    planeMesh(G.prop, P.x1 - P.x0, P.z1 - P.z0, darkLining7,
      { pos: [(P.x0 + P.x1) / 2, 0.002, (P.z0 + P.z1) / 2], rot: [-PI / 2, 0, 0], rawUv: true });
    box(G.prop, P.x0 - 0.05, P.x1 + 0.05, 0, 0.022, P.z0 - 0.05, P.z0, edge7);
    box(G.prop, P.x0 - 0.05, P.x1 + 0.05, 0, 0.022, P.z1, P.z1 + 0.05, edge7);
    box(G.prop, P.x0 - 0.05, P.x0, 0, 0.022, P.z0, P.z1, edge7);
    box(G.prop, P.x1, P.x1 + 0.05, 0, 0.022, P.z0, P.z1, edge7);
  }
  const water07W = planeMesh(G.dyn, POOL7A.x1 - POOL7A.x0, POOL7A.z1 - POOL7A.z0, water07Mat, {
    pos: [(POOL7A.x0 + POOL7A.x1) / 2, 0.026, (POOL7A.z0 + POOL7A.z1) / 2], rot: [-PI / 2, 0, 0], rawUv: true,
  });
  water07W.renderOrder = 0;
  const water07E = planeMesh(G.dyn, POOL7B.x1 - POOL7B.x0, POOL7B.z1 - POOL7B.z0, water07Mat, {
    pos: [(POOL7B.x0 + POOL7B.x1) / 2, 0.026, (POOL7B.z0 + POOL7B.z1) / 2], rot: [-PI / 2, 0, 0], rawUv: true,
  });
  water07E.renderOrder = 0;

  // the walls: the first water's tide mark low down, and higher up the finer line of the water that returned
  addWaterline(19.288, 0.66, -48.8, -PI / 2, 9.8);                   // east
  addWaterline(10.312, 0.66, -48.8, PI / 2, 9.8);                    // west
  addWaterline(13.85, 0.66, -53.788, 0, 7.1);                        // north, west of the door
  addWaterline(12.0, 0.66, -43.812, PI, 3.4);                        // south, west of the door
  addWaterline(17.5, 0.66, -43.812, PI, 3.6);                        // south, east of the door
  addWaterline(13.712, 0.66, -42.0, PI / 2, 2.8, 1.32, 3.0);         // link 67 west
  addWaterline(15.688, 0.66, -42.0, -PI / 2, 2.8, 1.32, 3.0);        // link 67 east

  const HI_Y = 2.00, HI_H = 0.44, HI_TILE = 4.5;
  addWaterline(19.287, HI_Y, -48.8, -PI / 2, 9.8, HI_H, HI_TILE, M.secondLine);
  addWaterline(10.313, HI_Y, -48.8, PI / 2, 9.8, HI_H, HI_TILE, M.secondLine);
  addWaterline(13.85, HI_Y, -53.787, 0, 7.1, HI_H, HI_TILE, M.secondLine);
  addWaterline(12.0, HI_Y, -43.813, PI, 3.4, HI_H, HI_TILE, M.secondLine);
  addWaterline(17.5, HI_Y, -43.813, PI, 3.6, HI_H, HI_TILE, M.secondLine);
  addWaterline(13.713, HI_Y, -42.0, PI / 2, 2.8, HI_H, 3.0, M.secondLine);
  addWaterline(15.687, HI_Y, -42.0, -PI / 2, 2.8, HI_H, 3.0, M.secondLine);

  // light on work 07 — one focused wash from above, a soft spill on the dry strip below it
  planeMesh(G.decal, 4.6, 4.9, glowSpotMaterial(0xfff0dc, 0.32, 1.6), { pos: [14.8, 2.0, -53.772], rot: [0, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 3.2, 0.9, glowSpotMaterial(0xfff0dc, 0.12), { pos: [14.8, 0.018, -53.15], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // AO room 07
  ao(12.0, -43.81, 0, -1, 3.4, 0.72, 0.30);
  ao(17.5, -43.81, 0, -1, 3.6, 0.72, 0.30);
  ao(13.85, -53.79, 0, 1, 7.1, 0.72, 0.30);
  ao(10.31, -48.8, 1, 0, 9.7, 0.72, 0.30);
  ao(19.29, -48.8, -1, 0, 9.7, 0.72, 0.30);

  // the returned water's red drop, and the thin line it was carried along the basin's north edge
  {
    const beadX = 16.2, beadZ = -52.665;
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.030, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xd9572f, toneMapped: false }));
    bead.position.set(beadX, 0.045, beadZ);
    G.prop.add(bead);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex.glow, color: 0xd75a2f, blending: THREE.AdditiveBlending, transparent: true,
      depthWrite: false, toneMapped: false, opacity: 0.80,
    }));
    halo.scale.set(0.34, 0.34, 1);
    halo.position.set(beadX, 0.06, beadZ);
    G.prop.add(halo);
    const beadLight = new THREE.PointLight(0xd2552f, 0.55, 1.8, 2);
    beadLight.position.set(beadX, 0.10, beadZ);
    G.prop.add(beadLight);
    const tx0 = 12.3, tx1 = beadX;
    planeMesh(G.decal, tx1 - tx0, 0.045, threadMaterial(0x96422d, 0.95), {
      pos: [(tx0 + tx1) / 2, 0.03, beadZ], rot: [-PI / 2, 0, 0], rawUv: true, order: 4,
    });
  }

  /* =========================================================== XIV. LINK 78 */
  // a low link north through the work wall of the returned water, toward the twice-dried room
  addFloor(17.4, 18.9, -54.2, -53.8, M.floorDry);              // threshold through room 07's north wall
  addFloor(17.4, 18.9, -55.8, -54.2, M.floorPaper);            // the link
  addFloor(17.4, 18.9, -56.2, -55.8, M.floorPaper);            // threshold through room 08's south wall
  box(G.shell, 17.1, 17.4, 0, 2.9, -55.8, -54.2, M.linkWall);  // west
  box(G.shell, 18.9, 19.2, 0, 2.9, -55.8, -54.2, M.linkWall);  // east
  slab(G.shell, 17.1, 19.2, 2.9, 3.2, -55.8, -54.2, [], M.linkWall);
  planeMesh(G.prop, 0.06, 1.5, M.baseLight, { pos: [18.15, 2.88, -55.0], rot: [PI / 2, 0, 0], rawUv: true });
  planeMesh(G.decal, 1.2, 1.6, glowSpotMaterial(0xffe6c4, 0.11), { pos: [18.15, 0.016, -55.0], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  ao(17.41, -55.0, 1, 0, 1.6, 0.62, 0.5);
  ao(18.89, -55.0, -1, 0, 1.6, 0.62, 0.5);

  /* ========================================== XIV. ROOM 08 — THE TWICE-DRIED ROOM */
  // No water is left anywhere in this room. The floor is one great sheet of pale plaster, soaked twice
  // and dried: cockled into pressed ridges and fine wrinkles in its middle, quiet toward the walls.
  // Overhead a dark ceiling is crossed by pale fissures — the crack web turned inside out. Two ring slits
  // run round the ceiling, one inside the other: the double border, in light. And a single red thread lies
  // on the floor from the doorway and stops at a small knot at the foot of the work wall.
  const R8 = { x0: 13.6, x1: 23.2, z0: -66.8, z1: -56.2, cx: 18.4, cz: -61.5 };
  const H8 = 5.0;

  wallZ(G.shell, 13.2, 23.6, -56.2, -55.8, H8, M.lightWall, { a0: 17.4, a1: 18.9, top: 2.6 }); // south (door)
  box(G.shell, 13.2, 23.6, 0, H8, -67.2, -66.8, M.lightWall);                                   // north — the work wall
  wallX(G.shell, 13.2, 13.6, -67.2, -55.8, H8, M.lightWall, { a0: -61.6, a1: -59.8, top: 2.6 }); // west (door to link 89)
  box(G.shell, 23.2, 23.6, 0, H8, -67.2, -55.8, M.lightWall);                                   // east

  // the cockled floor — one displaced sheet
  {
    const segX = 144, segZ = 160;
    const geo = new THREE.PlaneGeometry(R8.x1 - R8.x0, R8.z1 - R8.z0, segX, segZ);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const su = (R8.x1 - R8.x0) / TILE, sv = (R8.z1 - R8.z0) / TILE;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i), ly = pos.getY(i);
      const wx = R8.cx + lx, wz = R8.cz - ly;          // rotation.x = −π/2 maps local (x, y) → world (x, −y)
      pos.setZ(i, cockleHeight(wx, wz));
      uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, M.floorPaper);
    m.position.set(R8.cx, 0, R8.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // ceiling: dark plaster crossed by pale fissures; two ring-shaped slits round the room
  const RING8A = { x0: 14.65, x1: 22.15, z0: -65.75, z1: -57.25 };    // outer slit, outer edge
  const RING8A2 = { x0: 14.82, x1: 21.98, z0: -65.58, z1: -57.42 };   // outer slit, inner edge
  const RING8B = { x0: 15.16, x1: 21.64, z0: -65.24, z1: -57.76 };    // inner slit, outer edge
  const RING8B2 = { x0: 15.33, x1: 21.47, z0: -65.07, z1: -57.93 };   // inner slit, inner edge
  slab(G.shell, 13.2, 23.6, H8, H8 + 0.4, -67.2, -55.8, [RING8A], M.ceilCracked);                      // outer frame
  slab(G.shell, RING8A2.x0, RING8A2.x1, H8, H8 + 0.4, RING8A2.z0, RING8A2.z1, [RING8B], M.ceilCracked); // band between the two rings
  slab(G.shell, RING8B2.x0, RING8B2.x1, H8, H8 + 0.4, RING8B2.z0, RING8B2.z1, [], M.ceilCracked);       // centre panel
  // the two rings of light themselves — emissive strips seated at the mouth of each slit
  function ringStrips(R1, R2, y) {
    const mx = (R1.x0 + R1.x1) / 2, mz = (R1.z0 + R1.z1) / 2;
    const wN = R2.z0 - R1.z0, wS = R1.z1 - R2.z1, wW = R2.x0 - R1.x0, wE = R1.x1 - R2.x1;
    planeMesh(G.prop, R1.x1 - R1.x0, wN, M.skyStrip, { pos: [mx, y, (R1.z0 + R2.z0) / 2], rot: [PI / 2, 0, 0], rawUv: true });
    planeMesh(G.prop, R1.x1 - R1.x0, wS, M.skyStrip, { pos: [mx, y, (R2.z1 + R1.z1) / 2], rot: [PI / 2, 0, 0], rawUv: true });
    planeMesh(G.prop, wW, R2.z1 - R2.z0, M.skyStrip, { pos: [(R1.x0 + R2.x0) / 2, y, mz], rot: [PI / 2, 0, 0], rawUv: true });
    planeMesh(G.prop, wE, R2.z1 - R2.z0, M.skyStrip, { pos: [(R2.x1 + R1.x1) / 2, y, mz], rot: [PI / 2, 0, 0], rawUv: true });
  }
  ringStrips(RING8A, RING8A2, H8 - 0.012);
  ringStrips(RING8B, RING8B2, H8 - 0.012);

  // the two rings of light lying on the dried sheet below the slits
  function ringLight(R, wd, op) {
    const mx = (R.x0 + R.x1) / 2, mz = (R.z0 + R.z1) / 2;
    const mat = glowRectMaterial(0xfff4e2, op, 0.5, 0.5);
    planeMesh(G.decal, R.x1 - R.x0 + wd, wd, mat, { pos: [mx, 0.085, R.z0], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
    planeMesh(G.decal, R.x1 - R.x0 + wd, wd, mat, { pos: [mx, 0.085, R.z1], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
    planeMesh(G.decal, wd, R.z1 - R.z0 + wd, mat, { pos: [R.x0, 0.085, mz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
    planeMesh(G.decal, wd, R.z1 - R.z0 + wd, mat, { pos: [R.x1, 0.085, mz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  }
  ringLight(RING8A, 0.20, 0.14);
  ringLight(RING8B, 0.16, 0.10);

  // the double border low round the walls — two lines side by side, the gutter between them clean
  const BL_Y = 1.02, BL_H = 0.72, BL_T = 3.2;
  addWaterline(23.188, BL_Y, -61.5, -PI / 2, 10.6, BL_H, BL_T, M.doubleLine);   // east
  addWaterline(13.612, BL_Y, -61.5, PI / 2, 10.6, BL_H, BL_T, M.doubleLine);    // west
  addWaterline(18.4, BL_Y, -66.788, 0, 9.6, BL_H, BL_T, M.doubleLine);          // north
  addWaterline(15.5, BL_Y, -56.212, PI, 3.8, BL_H, BL_T, M.doubleLine);         // south, west of the door
  addWaterline(21.05, BL_Y, -56.212, PI, 4.3, BL_H, BL_T, M.doubleLine);        // south, east of the door
  addWaterline(17.412, BL_Y, -55.0, PI / 2, 1.6, BL_H, 2.6, M.doubleLine);      // link 78 west
  addWaterline(18.888, BL_Y, -55.0, -PI / 2, 1.6, BL_H, 2.6, M.doubleLine);     // link 78 east

  // light on work 08 — focused wash from above, a soft spill on the floor at the foot of the wall
  planeMesh(G.decal, 4.6, 4.9, glowSpotMaterial(0xfff0dc, 0.32, 1.6), { pos: [18.4, 2.0, -66.772], rot: [0, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 3.2, 1.1, glowSpotMaterial(0xfff0dc, 0.11), { pos: [18.4, 0.09, -65.95], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // AO room 08
  ao(15.5, -56.21, 0, -1, 3.8, 0.72, 0.30);
  ao(21.05, -56.21, 0, -1, 4.3, 0.72, 0.30);
  ao(18.4, -66.79, 0, 1, 9.4, 0.72, 0.30);
  ao(13.61, -61.5, 1, 0, 10.4, 0.72, 0.30);
  ao(23.19, -61.5, -1, 0, 10.4, 0.72, 0.30);

  // the red thread that stopped — a hairline on the floor from the doorway to the foot of the work wall
  {
    const pts = [];
    const N = 56;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const x = 19.12 + 1.02 * t * t + 0.20 * Math.sin(t * Math.PI) + 0.035 * Math.sin(t * 19.0);
      const z = -56.9 - 9.5 * t;
      pts.push([x, z]);
    }
    const V = [], U = [], idx = [];
    const half = 0.032;
    for (let i = 0; i <= N; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)];
      let tx = b[0] - a[0], tz = b[1] - a[1];
      const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const nx = -tz, nz = tx;
      const p = pts[i];
      for (let k = 0; k < 2; k++) {
        const sd = k === 0 ? -half : half;
        const wx = p[0] + nx * sd, wz = p[1] + nz * sd;
        V.push(wx, cockleHeight(wx, wz) + 0.009, wz);
        U.push(i / N, k);
      }
      if (i < N) { const a0 = i * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(V, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const tm = new THREE.Mesh(g, threadMaterial(0x96422d, 0.95));
    tm.renderOrder = 4;
    G.decal.add(tm);
    // where it stops: a small red knot at the foot of the work wall
    const ex = pts[N][0], ez = pts[N][1], ey = cockleHeight(ex, ez) + 0.022;
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.026, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xd9572f, toneMapped: false }));
    bead.position.set(ex, ey, ez);
    G.prop.add(bead);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex.glow, color: 0xd75a2f, blending: THREE.AdditiveBlending, transparent: true,
      depthWrite: false, toneMapped: false, opacity: 0.55,
    }));
    halo.scale.set(0.22, 0.22, 1);
    halo.position.set(ex, ey + 0.015, ez);
    G.prop.add(halo);
    const beadLight = new THREE.PointLight(0xd2552f, 0.45, 1.5, 2);
    beadLight.position.set(ex, ey + 0.06, ez);
    G.prop.add(beadLight);
  }

  /* =========================================================== XV. LINK 89 */
  // a low link west through the west wall of the twice-dried room, toward the touched room
  addFloor(13.2, 13.6, -61.6, -59.8, M.floorPaper);            // threshold through room 08's west wall
  addFloor(11.0, 13.2, -61.6, -59.8, M.floorPaper);            // the link
  addFloor(10.6, 11.0, -61.6, -59.8, M.floorPaper);            // threshold through room 09's east wall
  box(G.shell, 11.0, 13.2, 0, 2.9, -62.0, -61.6, M.linkWall);  // north
  box(G.shell, 11.0, 13.2, 0, 2.9, -59.8, -59.4, M.linkWall);  // south
  slab(G.shell, 11.0, 13.2, 2.9, 3.2, -62.0, -59.4, [], M.linkWall);
  planeMesh(G.prop, 0.06, 1.5, M.baseLight, { pos: [12.1, 2.88, -60.7], rot: [PI / 2, 0, 0], rawUv: true });
  planeMesh(G.decal, 1.2, 1.6, glowSpotMaterial(0xffe6c4, 0.11), { pos: [12.1, 0.016, -60.7], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  ao(11.01, -60.7, 1, 0, 1.8, 0.62, 0.5);
  ao(13.19, -60.7, -1, 0, 1.8, 0.62, 0.5);

  /* ========================================== XV. ROOM 09 — THE TOUCHED ROOM */
  // A clean pale room: a sheet waiting. On the west wall hangs Where It Was Touched, alive —
  // wetted only where the visitor's hand touches it. One long slit in the ceiling runs from the
  // work wall straight across the room to the door: the line a hand drags. A single fine line at
  // hand height runs along the walls and stops at the work.
  const R9 = { x0: 1.4, x1: 11.0, z0: -69.2, z1: -58.6, cx: 6.2, cz: -63.9 };
  const H9 = 5.0;
  addFloor(R9.x0, R9.x1, R9.z0, R9.z1, M.floorPale);

  box(G.shell, 1.0, 1.4, 0, H9, -69.6, -58.2, M.lightWall);                                       // west — the work wall
  wallX(G.shell, 11.0, 11.4, -69.6, -58.2, H9, M.lightWall, { a0: -61.6, a1: -59.8, top: 2.6 });  // east (door to link 89)
  wallZ(G.shell, 1.0, 11.4, -69.6, -69.2, H9, M.lightWall, { a0: 4.8, a1: 6.4, top: 2.6 });      // north (door to link 910)
  box(G.shell, 1.0, 11.4, 0, H9, -58.6, -58.2, M.lightWall);                                      // south

  // one long slit in the ceiling, along the line from the work to the door
  const SLIT9 = { x0: 2.5, x1: 10.3, z0: -64.05, z1: -63.75 };
  slab(G.shell, 1.0, 11.4, H9, H9 + 0.4, -69.6, -58.2, [SLIT9], M.lightWall);
  {
    const cx9 = (SLIT9.x0 + SLIT9.x1) / 2, cz9 = (SLIT9.z0 + SLIT9.z1) / 2, len9 = SLIT9.x1 - SLIT9.x0;
    planeMesh(G.prop, len9 + 0.8, 0.95, M.skyStrip, { pos: [cx9, 5.86, cz9], rot: [PI / 2, 0, 0], rawUv: true });
    const bm = beamMaterial(0xfff0da, 0.095);
    beamMats.push(bm);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len9 + 0.5, 4.4), bm);
    m.position.set(cx9, 3.05, cz9);
    G.dyn.add(m);
    // the blade of light lies across the floor from the work wall to the door
    planeMesh(G.decal, len9 + 0.9, 0.58, glowRectMaterial(0xfff0da, 0.26, 0.4, 0.07), {
      pos: [cx9, 0.016, cz9], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
    });
  }

  // the touch line — one fine line at hand height running round the walls, stopping at the work
  {
    const TL_Y = 1.042, TL_H = 0.30, TL_T = 3.4;
    addWaterline(10.988, TL_Y, -65.4, -PI / 2, 7.6, TL_H, TL_T, M.secondLine);   // east, north of the door
    addWaterline(10.988, TL_Y, -59.2, -PI / 2, 1.2, TL_H, TL_T, M.secondLine);   // east, south of the door
    addWaterline(3.1, TL_Y, -69.188, 0, 3.4, TL_H, TL_T, M.secondLine);          // north, west of the door
    addWaterline(8.7, TL_Y, -69.188, 0, 4.6, TL_H, TL_T, M.secondLine);          // north, east of the door
    addWaterline(6.2, TL_Y, -58.612, PI, 9.6, TL_H, TL_T, M.secondLine);         // south
    addWaterline(1.412, TL_Y, -67.0, PI / 2, 4.4, TL_H, TL_T, M.secondLine);     // west, north of the work
    addWaterline(1.412, TL_Y, -60.8, PI / 2, 4.4, TL_H, TL_T, M.secondLine);     // west, south of the work
  }

  // light on work 09 — one focused wash from above and a soft spill on the light blade below it
  planeMesh(G.decal, 4.6, 4.9, glowSpotMaterial(0xfff0dc, 0.32, 1.6), { pos: [1.388, 2.0, -63.9], rot: [0, PI / 2, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 3.4, 2.4, glowSpotMaterial(0xfff0dc, 0.12), { pos: [3.1, 0.016, -63.9], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // AO room 09
  ao(3.1, -69.19, 0, 1, 3.4, 0.72, 0.30);
  ao(8.7, -69.19, 0, 1, 4.6, 0.72, 0.30);
  ao(6.2, -58.61, 0, -1, 9.4, 0.72, 0.30);
  ao(1.41, -63.9, 1, 0, 10.4, 0.72, 0.30);
  ao(10.99, -65.4, -1, 0, 7.4, 0.72, 0.30);
  ao(10.99, -59.2, -1, 0, 1.2, 0.72, 0.30);

  // a pale pressed ring in the floor before the work — where a hand rests
  {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.98, 1.04, 64),
      new THREE.MeshBasicMaterial({ color: 0x9a9384, transparent: true, opacity: 0.16, depthWrite: false }));
    ring.rotation.x = -PI / 2;
    ring.position.set(3.95, 0.018, -63.9);
    G.decal.add(ring);
  }

  /* =========================================================== XVI. LINK 910 */
  // a low link north through room 09's north wall, toward the terrain room
  addFloor(4.8, 6.4, -69.6, -69.2, M.floorPale);               // threshold through room 09's north wall
  addFloor(4.8, 6.4, -70.8, -69.6, M.floorPaper);              // the link
  addFloor(4.8, 6.4, -71.2, -70.8, M.floorPaper);              // threshold through room 10's south wall
  box(G.shell, 4.4, 4.8, 0, 2.9, -70.8, -69.6, M.linkWall);    // west
  box(G.shell, 6.4, 6.8, 0, 2.9, -70.8, -69.6, M.linkWall);    // east
  slab(G.shell, 4.4, 6.8, 2.9, 3.2, -70.8, -69.6, [], M.linkWall);
  planeMesh(G.prop, 0.06, 1.1, M.baseLight, { pos: [5.6, 2.88, -70.2], rot: [PI / 2, 0, 0], rawUv: true });
  planeMesh(G.decal, 1.2, 1.1, glowSpotMaterial(0xffe6c4, 0.11), { pos: [5.6, 0.016, -70.2], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  ao(4.81, -70.2, 1, 0, 1.2, 0.62, 0.5);
  ao(6.39, -70.2, -1, 0, 1.2, 0.62, 0.5);

  /* ============================================ XVI. ROOM 10 — THE TERRAIN ROOM */
  // After the hand has left. The floor is the dried sheet read as ground: terraces step up to a
  // highland west of centre, cut by one shallow valley from the door to the work wall. The ceiling
  // carries ten parallel contour slits; a red thread lies along the valley floor and stops at a
  // small knot at the foot of the work wall.
  const R10 = { x0: -1.0, x1: 12.2, z0: -84.8, z1: -71.2, cx: 5.6, cz: -78.0 };
  const H10 = 5.4;

  wallZ(G.shell, -1.4, 12.6, -71.2, -70.8, H10, M.lightWall, { a0: 4.8, a1: 6.4, top: 2.6 }); // south (door to link 910)
  box(G.shell, -1.4, 12.6, 0, H10, -85.2, -84.8, M.lightWall);                                 // north — the work wall
  wallX(G.shell, -1.4, -1.0, -85.2, -70.8, H10, M.lightWall, { a0: -80.6, a1: -78.6, top: 2.6 }); // west (door to link 1011)
  box(G.shell, 12.2, 12.6, 0, H10, -85.2, -70.8, M.lightWall);                                 // east

  // the terrain floor — one displaced sheet of pale plaster
  {
    const segX = 168, segZ = 172;
    const geo = new THREE.PlaneGeometry(R10.x1 - R10.x0, R10.z1 - R10.z0, segX, segZ);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const su = (R10.x1 - R10.x0) / TILE, sv = (R10.z1 - R10.z0) / TILE;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i), ly = pos.getY(i);
      const wx = R10.cx + lx, wz = R10.cz - ly;
      pos.setZ(i, terrainHeight(wx, wz));
      uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, M.floorPaper);
    m.position.set(R10.cx, 0, R10.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // the ceiling: ten parallel slits, stepping in length like contour lines across the room
  {
    const HL = [2.8, 4.0, 4.9, 5.5, 5.8, 5.8, 5.5, 4.9, 4.0, 2.8];
    const slits = [];
    for (let i = 0; i < 10; i++) {
      const zc = -73.14 - 1.08 * i;
      slits.push({ x0: 5.6 - HL[i], x1: 5.6 + HL[i], z0: zc - 0.075, z1: zc + 0.075 });
    }
    slab(G.shell, -1.4, 12.6, H10, H10 + 0.4, -85.2, -70.8, slits, M.lightWall);
    for (let i = 0; i < 10; i++) {
      const zc = -73.14 - 1.08 * i;
      const len = HL[i] * 2;
      planeMesh(G.prop, len + 0.30, 0.15, M.skyStrip, { pos: [5.6, H10 - 0.012, zc], rot: [PI / 2, 0, 0], rawUv: true });
      const bm = beamMaterial(0xfff4e4, 0.036);
      beamMats.push(bm);
      const bmMesh = new THREE.Mesh(new THREE.PlaneGeometry(len + 0.4, H10 - 1.1), bm);
      bmMesh.position.set(5.6, 2.95, zc);
      G.dyn.add(bmMesh);
    }
  }

  // light on work 10 — one focused wash from above
  planeMesh(G.decal, 4.6, 4.9, glowSpotMaterial(0xfff0dc, 0.32, 1.6), { pos: [5.6, 2.0, -84.772], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 10
  ao(5.6, -84.79, 0, 1, 13.0, 0.72, 0.30);
  ao(1.9, -71.21, 0, -1, 5.8, 0.72, 0.30);
  ao(9.3, -71.21, 0, -1, 5.8, 0.72, 0.30);
  ao(-0.99, -78.0, 1, 0, 13.4, 0.72, 0.30);
  ao(12.19, -78.0, -1, 0, 13.4, 0.72, 0.30);

  // the red thread dried onto the ground — along the valley floor from the doorway to the work wall
  {
    const pts = [];
    const N = 72;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const z = -71.9 - 12.55 * t;
      const x = valleyX(z) + 0.05 * Math.sin(t * 21.0 + 0.8) + 0.02 * Math.sin(t * 47.0);
      pts.push([x, z]);
    }
    const V = [], U = [], idx = [];
    const half = 0.030;
    for (let i = 0; i <= N; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)];
      let tx = b[0] - a[0], tz = b[1] - a[1];
      const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const nx = -tz, nz = tx;
      const p = pts[i];
      for (let k = 0; k < 2; k++) {
        const sd = k === 0 ? -half : half;
        const wx = p[0] + nx * sd, wz = p[1] + nz * sd;
        V.push(wx, terrainHeight(wx, wz) + 0.012, wz);
        U.push(i / N, k);
      }
      if (i < N) { const a0 = i * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(V, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const tm = new THREE.Mesh(g, threadMaterial(0x96422d, 0.95));
    tm.renderOrder = 4;
    G.decal.add(tm);
    // where it stops: a small red knot at the foot of the work wall
    const ex = pts[N][0], ez = pts[N][1], ey = terrainHeight(ex, ez) + 0.022;
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.026, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xd9572f, toneMapped: false }));
    bead.position.set(ex, ey, ez);
    G.prop.add(bead);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex.glow, color: 0xd75a2f, blending: THREE.AdditiveBlending, transparent: true,
      depthWrite: false, toneMapped: false, opacity: 0.55,
    }));
    halo.scale.set(0.22, 0.22, 1);
    halo.position.set(ex, ey + 0.015, ez);
    G.prop.add(halo);
    const beadLight = new THREE.PointLight(0xd2552f, 0.45, 1.5, 2);
    beadLight.position.set(ex, ey + 0.06, ez);
    G.prop.add(beadLight);
  }

  /* =========================================================== XVII. LINK 1011 */
  // a low link west through room 10's west wall, toward the frost room
  addFloor(-1.4, -1.0, -80.6, -78.6, M.floorPale);               // threshold through room 10's west wall
  addFloor(-3.4, -1.4, -80.6, -78.6, M.floorPaper);              // the link
  addFloor(-3.8, -3.4, -80.6, -78.6, M.floorPale);               // threshold through room 11's east wall
  box(G.shell, -3.4, -1.4, 0, 2.9, -81.0, -80.6, M.linkWall);   // north
  box(G.shell, -3.4, -1.4, 0, 2.9, -78.6, -78.2, M.linkWall);   // south
  slab(G.shell, -3.4, -1.4, 2.9, 3.2, -81.0, -78.2, [], M.linkWall);
  planeMesh(G.prop, 1.2, 0.06, M.baseLight, { pos: [-2.4, 2.88, -79.6], rot: [PI / 2, 0, 0], rawUv: true });
  planeMesh(G.decal, 1.1, 1.2, glowSpotMaterial(0xffe6c4, 0.11), { pos: [-2.4, 0.016, -79.6], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  ao(-2.4, -80.59, 0, 1, 1.8, 0.62, 0.5);
  ao(-2.4, -78.61, 0, -1, 1.8, 0.62, 0.5);

  /* ========================================== XVII. ROOM 11 — THE FROST ROOM */
  // The morning after. The same terraced sheet as room 10, turned a quarter so its valley runs
  // from the door in the east wall to the work wall, laid under a first frost. The ceiling is one
  // six-fold crystal cut as thin slits — six arms with two pairs of side branches — and a single
  // red thread runs down the valley floor to a small knot at the foot of the work wall.
  const R11 = { x0: -16.6, x1: -3.8, z0: -86.6, z1: -72.6, cx: -10.2, cz: -79.6 };
  const H11 = 5.4;

  wallX(G.shell, -3.8, -3.4, -87.0, -72.2, H11, M.lightWall, { a0: -80.6, a1: -78.6, top: 2.6 }); // east (door to link 1011)
  box(G.shell, -17.0, -3.4, 0, H11, -87.0, -86.6, M.lightWall);                                    // north
  wallZ(G.shell, -17.0, -3.4, -72.6, -72.2, H11, M.lightWall, { a0: -10.5, a1: -8.5, top: 2.6 }); // south (door to link 1112)
  box(G.shell, -17.0, -16.6, 0, H11, -87.0, -72.2, M.lightWall);                                   // west — the work wall

  // the frosted ground — the terrain sheet of room 10 under a first frost
  {
    const segX = 168, segZ = 184;
    const geo = new THREE.PlaneGeometry(R11.x1 - R11.x0, R11.z1 - R11.z0, segX, segZ);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const su = (R11.x1 - R11.x0) / TILE, sv = (R11.z1 - R11.z0) / TILE;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i), ly = pos.getY(i);
      const wx = R11.cx + lx, wz = R11.cz - ly;
      pos.setZ(i, frostHeight(wx, wz));
      uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, M.floorFrost);
    m.position.set(R11.cx, 0, R11.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // the ceiling: one six-fold crystal, cut as thin slits — six arms with two pairs of side branches
  {
    const shape = new THREE.Shape();
    shape.moveTo(-17.0, -87.0); shape.lineTo(-3.4, -87.0); shape.lineTo(-3.4, -72.2); shape.lineTo(-17.0, -72.2); shape.closePath();
    const holes = [];
    const slit = (px, pz, ang, r0, r1, half) => {
      const dx = Math.cos(ang), dz = Math.sin(ang), nx = -dz, nz = dx;
      const p = new THREE.Path();
      p.moveTo(px + dx * r0 + nx * half, pz + dz * r0 + nz * half);
      p.lineTo(px + dx * r1 + nx * half, pz + dz * r1 + nz * half);
      p.lineTo(px + dx * r1 - nx * half, pz + dz * r1 - nz * half);
      p.lineTo(px + dx * r0 - nx * half, pz + dz * r0 - nz * half);
      p.closePath();
      holes.push(p);
    };
    for (let k = 0; k < 6; k++) {
      const a = k * PI / 3;
      slit(R11.cx, R11.cz, a, 0.55, 4.55, 0.085);                            // arm
      for (const [r, len] of [[2.35, 1.15], [3.35, 0.78]]) {
        const qx = R11.cx + Math.cos(a) * r, qz = R11.cz + Math.sin(a) * r;
        slit(qx, qz, a + PI / 3, 0.0, len, 0.06);                            // side branch +
        slit(qx, qz, a - PI / 3, 0.0, len, 0.06);                            // side branch −
      }
    }
    shape.holes = holes;
    const geo = new THREE.ShapeGeometry(shape);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TILE, uv.getY(i) / TILE);
    geo.rotateX(PI / 2);          // shape (x, y) → world (x, 0, y), facing down
    const ceil = new THREE.Mesh(geo, M.lightWall);
    ceil.position.y = H11;
    G.shell.add(ceil);
    // the cold sky above the slits
    const skyCold = new THREE.MeshBasicMaterial({ color: 0xe9f1f9, toneMapped: false, side: THREE.DoubleSide });
    planeMesh(G.prop, R11.x1 - R11.x0 + 0.8, R11.z1 - R11.z0 + 0.8, skyCold, { pos: [R11.cx, H11 + 0.30, R11.cz], rot: [PI / 2, 0, 0], rawUv: true });
    // six blades of cold light falling through the arms
    for (let k = 0; k < 6; k++) {
      const a = k * PI / 3;
      const bm = beamMaterial(0xeaf2fb, 0.030);
      beamMats.push(bm);
      const armLen = 4.0;
      const bmMesh = new THREE.Mesh(new THREE.PlaneGeometry(armLen, H11 - 1.1), bm);
      const rm = 0.55 + armLen / 2;
      bmMesh.position.set(R11.cx + Math.cos(a) * rm, 2.95, R11.cz + Math.sin(a) * rm);
      bmMesh.rotation.y = -a;
      G.dyn.add(bmMesh);
    }
  }

  // light on work 11 — one focused cool wash from above
  planeMesh(G.decal, 4.6, 4.9, glowSpotMaterial(0xf0f6ff, 0.32, 1.6), { pos: [-16.588, 2.0, -79.6], rot: [0, PI / 2, 0], rawUv: true, order: 3 });

  // AO room 11
  ao(R11.cx, -86.59, 0, 1, 12.6, 0.72, 0.30);
  ao(R11.cx, -72.61, 0, -1, 12.6, 0.72, 0.30);
  ao(-16.59, -79.6, 1, 0, 13.6, 0.72, 0.30);
  ao(-3.81, -83.6, -1, 0, 6.0, 0.72, 0.30);
  ao(-3.81, -75.6, -1, 0, 6.0, 0.72, 0.30);

  // the red thread lying down the valley floor — from the east door to a small knot at the foot of the work wall
  {
    const pts = [];
    const N = 84;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const v = -73.3 - 12.55 * t;
      const u = valleyX(v) + 0.05 * Math.sin(t * 21.0 + 0.8) + 0.02 * Math.sin(t * 47.0);
      pts.push([v + 69.6, -74.0 - u]);
    }
    const V = [], U = [], idx = [];
    const half = 0.030;
    for (let i = 0; i <= N; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)];
      let tx = b[0] - a[0], tz = b[1] - a[1];
      const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const nx = -tz, nz = tx;
      const p = pts[i];
      for (let k = 0; k < 2; k++) {
        const sd = k === 0 ? -half : half;
        const wx = p[0] + nx * sd, wz = p[1] + nz * sd;
        V.push(wx, frostHeight(wx, wz) + 0.012, wz);
        U.push(i / N, k);
      }
      if (i < N) { const a0 = i * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(V, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const tm = new THREE.Mesh(g, threadMaterial(0x96422d, 0.95));
    tm.renderOrder = 4;
    G.decal.add(tm);
    // where it stops: a small red knot at the foot of the work wall, ringed with a crown of frost needles
    const ex = pts[N][0], ez = pts[N][1], ey = frostHeight(ex, ez) + 0.022;
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.026, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xd9572f, toneMapped: false }));
    bead.position.set(ex, ey, ez);
    G.prop.add(bead);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex.glow, color: 0xd75a2f, blending: THREE.AdditiveBlending, transparent: true,
      depthWrite: false, toneMapped: false, opacity: 0.55,
    }));
    halo.scale.set(0.22, 0.22, 1);
    halo.position.set(ex, ey + 0.015, ez);
    G.prop.add(halo);
    const beadLight = new THREE.PointLight(0xd2552f, 0.45, 1.5, 2);
    beadLight.position.set(ex, ey + 0.06, ez);
    G.prop.add(beadLight);
    const crownMat = new THREE.MeshBasicMaterial({ color: 0xeef4fa, toneMapped: false });
    for (let k = 0; k < 6; k++) {
      const a = k * PI / 3 + 0.26;
      const needle = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.008, 0.010), crownMat);
      needle.position.set(ex + Math.cos(a) * 0.070, ey + 0.004, ez + Math.sin(a) * 0.070);
      needle.rotation.y = -a;
      needle.rotation.z = 0.20;
      G.prop.add(needle);
    }
  }

  /* ========================================================= XVIII. LINK 1112 */
  // a low link south through room 11's south wall, toward the thaw room
  addFloor(-10.5, -8.5, -72.6, -72.2, M.floorPale);              // threshold through room 11's south wall
  addFloor(-10.5, -8.5, -72.2, -69.4, M.floorPaper);             // the link
  addFloor(-10.5, -8.5, -69.4, -69.0, M.floorPale);              // threshold through room 12's north wall
  box(G.shell, -10.9, -10.5, 0, 2.9, -72.2, -69.4, M.linkWall);   // west
  box(G.shell, -8.5, -8.1, 0, 2.9, -72.2, -69.4, M.linkWall);     // east
  slab(G.shell, -10.9, -8.1, 2.9, 3.2, -72.2, -69.4, [], M.linkWall);
  planeMesh(G.prop, 0.06, 1.2, M.baseLight, { pos: [-9.5, 2.88, -70.8], rot: [PI / 2, 0, 0], rawUv: true });
  planeMesh(G.decal, 1.1, 2.2, glowSpotMaterial(0xffe6c4, 0.11), { pos: [-9.5, 0.016, -70.8], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  ao(-10.49, -70.8, 1, 0, 2.6, 0.62, 0.5);
  ao(-8.51, -70.8, -1, 0, 2.6, 0.62, 0.5);

  /* ========================================== XVIII. ROOM 12 — THE THAW ROOM */
  // The morning has entered the whole sheet. The same terraced ground as room 11, mirrored so the
  // highland stands east of the valley; the valley runs from the door in the north wall to the work
  // wall and holds a shallow still sheet of meltwater that takes the sky's reflection. The ceiling is
  // cut as a field of round drops of light — the melted frost, hanging — and the red thread lies
  // along the water from the door to a small knot at the foot of the work wall, its colour bled a
  // little into the water beside it.
  const R12 = { x0: -16.6, x1: -3.8, z0: -69.0, z1: -55.0, cx: -10.2, cz: -62.0 };
  const H12 = 5.4;
  const W12_LEVEL = 0.018;

  wallZ(G.shell, -17.0, -3.4, -69.4, -69.0, H12, M.lightWall, { a0: -10.5, a1: -8.5, top: 2.6 }); // north (door to link 1112)
  box(G.shell, -17.0, -3.4, 0, H12, -55.0, -54.6, M.lightWall);                                    // south — the work wall
  wallX(G.shell, -17.0, -16.6, -69.4, -54.6, H12, M.lightWall, { a0: -63.0, a1: -61.0, top: 2.6 }); // west (door to link 1213)
  box(G.shell, -3.8, -3.4, 0, H12, -69.4, -54.6, M.lightWall);                                     // east

  // the thawed ground — the terraced sheet read again, mirrored
  {
    const segX = 168, segZ = 184;
    const geo = new THREE.PlaneGeometry(R12.x1 - R12.x0, R12.z1 - R12.z0, segX, segZ);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const su = (R12.x1 - R12.x0) / TILE, sv = (R12.z1 - R12.z0) / TILE;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i), ly = pos.getY(i);
      const wx = R12.cx + lx, wz = R12.cz - ly;
      pos.setZ(i, thawHeight(wx, wz));
      uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, M.floorFrost);
    m.position.set(R12.cx, 0, R12.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // the meltwater — one shallow still sheet lying where the ground dips below the water level.
  // It holds the room's soft sky-light the way a thin film on a plate does (no planar mirror pass).
  const water12Mat = new THREE.MeshStandardMaterial({
    color: 0x93aec8, roughness: 0.10, metalness: 0.0, envMapIntensity: 1.35,
    transparent: true, opacity: 0.84, depthWrite: false,
  });
  let water12;
  {
    const N = 160;
    const V = [], UV = [], idx = [];
    const edgeX = (z, dir) => {
      const xc = thawValleyX(z);
      let x = xc;
      for (let k = 0; k < 160; k++) {
        x += dir * 0.02;
        if (thawHeight(x, z) >= W12_LEVEL) break;
      }
      return x;
    };
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const z = R12.z0 + (R12.z1 - R12.z0) * t;
      const xl = edgeX(z, -1), xr = edgeX(z, 1);
      V.push(xl, W12_LEVEL, z, xr, W12_LEVEL, z);
      UV.push(0, t, 1, t);
      if (i < N) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(V, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    water12 = new THREE.Mesh(g, water12Mat);
    water12.renderOrder = 1;
    G.dyn.add(water12);
  }

  // the ceiling: a field of round drops of light — the melted frost, hanging above
  let dropBig = [];
  {
    const shape = new THREE.Shape();
    shape.moveTo(-17.0, -69.4); shape.lineTo(-3.4, -69.4); shape.lineTo(-3.4, -54.6); shape.lineTo(-17.0, -54.6); shape.closePath();
    const holes = [];
    let sd = 20261212;
    const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
    const drops = [];
    for (let i = 0; i < 600 && drops.length < 96; i++) {
      const x = -16.4 + rnd() * 12.4;
      const z = -68.8 + rnd() * 13.6;
      const near = Math.max(0, 1 - Math.abs(x - thawValleyX(z)) / 4.2);
      if (rnd() > 0.30 + 0.70 * near) continue;
      const r = 0.045 + (0.20 + 0.16 * near) * Math.pow(rnd(), 2.0);
      if (x < -16.5 + r || x > -3.9 - r || z < -68.9 + r || z > -55.5 - r) continue;
      let ok = true;
      for (const d of drops) { if (Math.hypot(d.x - x, d.z - z) < d.r + r + 0.16) { ok = false; break; } }
      if (!ok) continue;
      drops.push({ x, z, r });
      const p = new THREE.Path(); p.absarc(x, z, r, 0, PI * 2, true); holes.push(p);
    }
    shape.holes = holes;
    const geo = new THREE.ShapeGeometry(shape);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TILE, uv.getY(i) / TILE);
    geo.rotateX(PI / 2);
    const ceil = new THREE.Mesh(geo, M.lightWall);
    ceil.position.y = H12;
    G.shell.add(ceil);
    // the warm sky above the drops
    const skyWarm = new THREE.MeshBasicMaterial({ color: 0xfff1de, toneMapped: false, side: THREE.DoubleSide });
    planeMesh(G.prop, R12.x1 - R12.x0 + 0.8, R12.z1 - R12.z0 + 0.8, skyWarm, { pos: [R12.cx, H12 + 0.30, R12.cz], rot: [PI / 2, 0, 0], rawUv: true });
    // a few soft shafts of morning light under the largest drops
    drops.sort((a, b) => b.r - a.r);
    dropBig = drops.slice(0, 6);
    for (const d of dropBig) {
      const bm = beamMaterial(0xfff2e0, 0.028);
      beamMats.push(bm);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(d.r * 3.0, H12 - 1.1), bm);
      m.position.set(d.x, 2.95, d.z);
      G.dyn.add(m);
    }
  }

  // light on work 12 — one focused warm wash from above the room
  planeMesh(G.decal, 4.6, 4.9, glowSpotMaterial(0xfff1dc, 0.32, 1.6), { pos: [-10.2, 2.0, -55.012], rot: [0, PI, 0], rawUv: true, order: 3 });

  // AO room 12
  ao(-13.75, -68.99, 0, 1, 6.5, 0.72, 0.30);
  ao(-5.95, -68.99, 0, 1, 5.1, 0.72, 0.30);
  ao(-10.2, -55.01, 0, -1, 12.6, 0.72, 0.30);
  ao(-16.59, -62.0, 1, 0, 13.6, 0.72, 0.30);
  ao(-3.81, -62.0, -1, 0, 13.6, 0.72, 0.30);

  // the red thread lying along the valley, in the shallow water, from the door to the work wall
  {
    const pts = [];
    const N = 84;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const z = -68.5 + 13.25 * t;
      const x = thawValleyX(z) + 0.05 * Math.sin(t * 19.0 + 0.6) + 0.02 * Math.sin(t * 43.0);
      pts.push([x, z]);
    }
    const V = [], U = [], idx = [];
    const half = 0.036;
    for (let i = 0; i <= N; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)];
      let tx = b[0] - a[0], tz = b[1] - a[1];
      const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const nx = -tz, nz = tx;
      const p = pts[i];
      for (let k = 0; k < 2; k++) {
        const sd = k === 0 ? -half : half;
        const wx = p[0] + nx * sd, wz = p[1] + nz * sd;
        const y = Math.max(thawHeight(wx, wz) + 0.012, W12_LEVEL + 0.007);
        V.push(wx, y, wz);
        U.push(i / N, k);
      }
      if (i < N) { const a0 = i * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(V, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const tm = new THREE.Mesh(g, threadMaterial(0x96422d, 1.0));
    tm.renderOrder = 4;
    G.decal.add(tm);
    // where it stops: a small red knot at the foot of the work wall
    const ex = pts[N][0], ez = pts[N][1], ey = Math.max(thawHeight(ex, ez) + 0.020, W12_LEVEL + 0.015);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.026, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xd9572f, toneMapped: false }));
    bead.position.set(ex, ey, ez);
    G.prop.add(bead);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex.glow, color: 0xd75a2f, blending: THREE.AdditiveBlending, transparent: true,
      depthWrite: false, toneMapped: false, opacity: 0.55,
    }));
    halo.scale.set(0.22, 0.22, 1);
    halo.position.set(ex, ey + 0.015, ez);
    G.prop.add(halo);
    const beadLight = new THREE.PointLight(0xd2552f, 0.45, 1.5, 2);
    beadLight.position.set(ex, ey + 0.06, ez);
    G.prop.add(beadLight);
  }

  /* ========================================================= XIX. LINK 1213 */
  // a low link west through room 12's west wall, toward the waterline room
  addFloor(-17.0, -16.6, -63.0, -61.0, M.floorPale);             // threshold through room 12's west wall
  addFloor(-19.6, -17.0, -63.0, -61.0, M.floorPaper);            // the link
  addFloor(-20.0, -19.6, -63.0, -61.0, M.floorPale);             // threshold through room 13's east wall
  box(G.shell, -19.6, -17.0, 0, 2.9, -63.4, -63.0, M.linkWall);  // north
  box(G.shell, -19.6, -17.0, 0, 2.9, -61.0, -60.6, M.linkWall);  // south
  slab(G.shell, -19.6, -17.0, 2.9, 3.2, -63.4, -60.6, [], M.linkWall);
  planeMesh(G.prop, 1.2, 0.06, M.baseLight, { pos: [-18.3, 2.88, -62.0], rot: [PI / 2, 0, 0], rawUv: true });
  planeMesh(G.decal, 2.2, 1.1, glowSpotMaterial(0xffe6c4, 0.11), { pos: [-18.3, 0.016, -62.0], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  ao(-18.3, -62.99, 0, 1, 2.6, 0.62, 0.5);
  ao(-18.3, -61.01, 0, -1, 2.6, 0.62, 0.5);

  /* ========================================= XIX. ROOM 13 — THE WATERLINE ROOM */
  // The next hour: the water has almost all gone. The same terraced ground as room 12, turned so
  // the valley runs from the door in the east wall to the work wall. Where the water stood the
  // floor is a pale dried bed; at each height where it paused a fine waterline is left, and only
  // the deepest line of the valley still holds a thin thread of water. The ceiling is cut as a
  // set of long waterline slits over the valley, and the red thread lies along the south side of
  // the valley floor with thin red bands of settled pigment alongside it.
  const R13 = { x0: -32.8, x1: -20.0, z0: -69.0, z1: -55.0, cx: -26.4, cz: -62.0 };
  const H13 = 5.4;
  const W13_LEVEL = 0.018;

  // a slightly smoothed read of the ground, used only to lay the waterlines on it: averaging over
  // a hand's width takes out the narrow step edges of the terraces
  const h13 = (x, z) => {
    const d = 0.14;
    return (settledHeight(x - d, z) + settledHeight(x + d, z) + settledHeight(x, z - d) + settledHeight(x, z + d)
      + 2 * settledHeight(x, z)) / 6;
  };

  wallX(G.shell, -20.0, -19.6, -69.4, -54.6, H13, M.lightWall, { a0: -63.0, a1: -61.0, top: 2.6 }); // east (door to link 1213)
  box(G.shell, -33.2, -32.8, 0, H13, -69.4, -54.6, M.lightWall);                                    // west — the work wall
  wallZ(G.shell, -33.2, -19.6, -69.4, -69.0, H13, M.lightWall, { a0: -27.2, a1: -25.6, top: 2.7 });  // north — doorway to room 14
  box(G.shell, -33.2, -19.6, 0, H13, -55.0, -54.6, M.lightWall);                                    // south

  // the dried ground — the terraced sheet read once more, the valley now dry
  {
    const segX = 168, segZ = 184;
    const geo = new THREE.PlaneGeometry(R13.x1 - R13.x0, R13.z1 - R13.z0, segX, segZ);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const su = (R13.x1 - R13.x0) / TILE, sv = (R13.z1 - R13.z0) / TILE;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i), ly = pos.getY(i);
      const wx = R13.cx + lx, wz = R13.cz - ly;
      pos.setZ(i, settledHeight(wx, wz));
      uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, M.floorSettled);
    m.position.set(R13.cx, 0, R13.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // the dried bed — where the water stood, the valley floor lies pale and matte
  {
    const xa = R13.x0 + 0.30, xb = R13.x1 - 0.30, N = 140;
    const zEdge = (x, dir) => {
      let zp = settledValleyZ(x), hp = h13(x, zp);
      for (let k = 0; k < 160; k++) {
        const zn = zp + dir * 0.02, hn = h13(x, zn);
        if (hn >= W13_LEVEL) {
          const t = Math.min(1, Math.max(0, (W13_LEVEL - hp) / Math.max(hn - hp, 1e-6)));
          return zp + dir * 0.02 * t;
        }
        zp = zn; hp = hn;
      }
      return zp;
    };
    const smooth = (arr) => {
      for (let pass = 0; pass < 3; pass++) {
        const src = arr.slice();
        for (let i = 1; i < arr.length - 1; i++) arr[i] = 0.25 * src[i - 1] + 0.5 * src[i] + 0.25 * src[i + 1];
      }
    };
    const zn = new Float32Array(N + 1), zs = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) {
      const x = xa + (xb - xa) * (i / N);
      zn[i] = zEdge(x, -1); zs[i] = zEdge(x, 1);
    }
    smooth(zn); smooth(zs);
    const V = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const x = xa + (xb - xa) * (i / N);
      V.push(x, settledHeight(x, zn[i]) + 0.006, zn[i], x, settledHeight(x, zs[i]) + 0.006, zs[i]);
      if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(V, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const bedMat = new THREE.MeshStandardMaterial({
      color: 0xbfc7d0, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.18,
      transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(g, bedMat);
    m.renderOrder = 1;
    G.decal.add(m);
  }

  // the waterlines — at each height where the water paused, one fine line follows the ground
  {
    const xa = R13.x0 + 0.30, xb = R13.x1 - 0.30, N = 170;
    const LEVELS = [0.022, 0.046, 0.076, 0.112, 0.152, 0.197, 0.246];
    const zCross = (x, dir, L) => {
      let zp = settledValleyZ(x), hp = h13(x, zp);
      for (let k = 0; k < 260; k++) {
        const zn = zp + dir * 0.012, hn = h13(x, zn);
        if (hn >= L) {
          const t = Math.min(1, Math.max(0, (L - hp) / Math.max(hn - hp, 1e-6)));
          return zp + dir * 0.012 * t;
        }
        zp = zn; hp = hn;
      }
      return zp;
    };
    const smooth = (arr) => {
      for (let pass = 0; pass < 3; pass++) {
        const src = arr.slice();
        for (let i = 1; i < arr.length - 1; i++) arr[i] = 0.25 * src[i - 1] + 0.5 * src[i] + 0.25 * src[i + 1];
      }
    };
    LEVELS.forEach((L, li) => {
      const V = [], I = [];
      for (let side = 0; side < 2; side++) {
        const dir = side === 0 ? -1 : 1;
        const zs = new Float32Array(N + 1);
        for (let i = 0; i <= N; i++) zs[i] = zCross(xa + (xb - xa) * (i / N), dir, L);
        smooth(zs);
        const base = V.length / 3;
        for (let i = 0; i <= N; i++) {
          const x = xa + (xb - xa) * (i / N);
          const z = zs[i];
          V.push(x, settledHeight(x, z - 0.010) + 0.011, z - 0.010, x, settledHeight(x, z + 0.010) + 0.011, z + 0.010);
          if (i < N) { const a = base + i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(V, 3));
      g.setIndex(I);
      g.computeVertexNormals();
      const mat = new THREE.MeshBasicMaterial({
        color: 0x34383e, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        opacity: 0.54 - 0.05 * li,
      });
      const m = new THREE.Mesh(g, mat);
      m.renderOrder = 2;
      G.decal.add(m);
    });
  }

  // the last water — only the deepest line of the valley still holds a thin thread of water
  const water13Mat = new THREE.MeshStandardMaterial({
    color: 0x7f9fc0, roughness: 0.10, metalness: 0.0, envMapIntensity: 1.35,
    transparent: true, opacity: 0.86, depthWrite: false, side: THREE.DoubleSide,
  });
  let water13;
  {
    const xa = -29.7, xb = -20.6, N = 120;
    const V = [], idx = [];
    const halfW = (x) => {
      const t = (x - xa) / (xb - xa);
      const w = 0.050 + 0.085 * Math.max(0, Math.sin(t * 9.0 + 0.4)) ** 1.3;
      const ends = Math.min(1, Math.min(t, 1 - t) * 8.0);
      return Math.max(0.012, w * (0.25 + 0.75 * ends));
    };
    for (let i = 0; i <= N; i++) {
      const x = xa + (xb - xa) * (i / N);
      const zc = settledValleyZ(x) + 0.05 * Math.sin(x * 1.3);
      const hw = halfW(x);
      V.push(x, 0.016, zc - hw, x, 0.016, zc + hw);
      if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(V, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    water13 = new THREE.Mesh(g, water13Mat);
    water13.renderOrder = 3;
    G.dyn.add(water13);
  }

  // the red thread lying along the south side of the valley floor, from the door to a small knot
  // at the foot of the work wall — and the thin red bands of pigment settled beside it
  {
    const N = 96;
    const threadZ = (x) => settledValleyZ(x) + 0.26 + 0.03 * Math.sin(x * 2.1 + 0.6);
    const xa = -20.5, xb = -31.9;   // from the door side toward the work wall
    const ribbon = (x0, x1, zOff, half, mat, yLift, uStart, uSpan) => {
      const V = [], U = [], I = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const x = x0 + (x1 - x0) * t;
        const zc = threadZ(x) + zOff;
        const zn = zc - half, zs = zc + half;
        V.push(x, settledHeight(x, zn) + yLift, zn, x, settledHeight(x, zs) + yLift, zs);
        U.push(uStart + uSpan * t, 0, uStart + uSpan * t, 1);
        if (i < N) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(V, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
      g.setIndex(I);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.renderOrder = 4;
      G.decal.add(m);
      return m;
    };
    ribbon(xa, xb, 0.0, 0.030, threadMaterial(0x96422d, 1.0), 0.014, 0.0, 1.0);
    const BANDS = [[0.050, 0.0085, 0.78], [0.105, 0.0075, 0.64], [0.170, 0.0070, 0.52],
                   [0.245, 0.0065, 0.42], [0.335, 0.0060, 0.30]];
    for (const [off, hw, op] of BANDS) {
      ribbon(xa, xb, -off, hw, sedimentLineMaterial(0x8f3220, op), 0.011, 0.04, 0.92);
    }
    // where it stops: a small red knot at the foot of the work wall
    const ex = xb, ez = threadZ(xb), ey = settledHeight(ex, ez) + 0.024;
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.026, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xd9572f, toneMapped: false }));
    bead.position.set(ex, ey, ez);
    G.prop.add(bead);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex.glow, color: 0xd75a2f, blending: THREE.AdditiveBlending, transparent: true,
      depthWrite: false, toneMapped: false, opacity: 0.55,
    }));
    halo.scale.set(0.22, 0.22, 1);
    halo.position.set(ex, ey + 0.015, ez);
    G.prop.add(halo);
    const beadLight = new THREE.PointLight(0xd2552f, 0.45, 1.5, 2);
    beadLight.position.set(ex, ey + 0.06, ez);
    G.prop.add(beadLight);
  }

  // the ceiling: long thin waterline slits over the valley, stepping in length like the lines on
  // the floor below
  {
    const HL = [2.4, 4.2, 5.6, 6.8, 7.6, 7.6, 6.8, 5.6, 4.2];
    const slits = [];
    for (let i = 0; i < HL.length; i++) {
      const zc = -62.0 + (i - 4) * 0.46;
      slits.push({ x0: -26.4 - HL[i], x1: -26.4 + HL[i], z0: zc - 0.07, z1: zc + 0.07 });
    }
    slab(G.shell, -33.2, -19.6, H13, H13 + 0.4, -69.4, -54.6, slits, M.lightWall);
    for (let i = 0; i < HL.length; i++) {
      const zc = -62.0 + (i - 4) * 0.46;
      const len = HL[i] * 2;
      planeMesh(G.prop, len + 0.30, 0.14, M.skyStrip, { pos: [-26.4, H13 - 0.012, zc], rot: [PI / 2, 0, 0], rawUv: true });
      const bm = beamMaterial(0xfff4e4, 0.036);
      beamMats.push(bm);
      const bmMesh = new THREE.Mesh(new THREE.PlaneGeometry(len + 0.4, H13 - 1.1), bm);
      bmMesh.position.set(-26.4, 2.95, zc);
      G.dyn.add(bmMesh);
    }
  }

  // light on work 13 — one focused warm wash from above the work wall
  planeMesh(G.decal, 4.6, 4.9, glowSpotMaterial(0xfff1dc, 0.32, 1.6), { pos: [-32.785, 2.0, -62.0], rot: [0, PI / 2, 0], rawUv: true, order: 3 });

  // AO room 13
  ao(-29.9, -68.99, 0, 1, 6.6, 0.72, 0.30);
  ao(-23.1, -68.99, 0, 1, 6.4, 0.72, 0.30);
  ao(-26.4, -55.01, 0, -1, 12.8, 0.72, 0.30);
  ao(-32.79, -62.0, 1, 0, 14.0, 0.72, 0.30);
  ao(-20.01, -66.1, -1, 0, 6.2, 0.72, 0.30);
  ao(-20.01, -57.9, -1, 0, 5.8, 0.72, 0.30);


  /* ========================================== XX. ROOM 14 — THE AFTERGLOW ROOM */
  // The paper is folded away. A dark room: its floor is the lattice of the fourteenth work, a field
  // of small square lights that keeps turning under your feet; two thin blades of light stand on the
  // west and east walls, where the two lights come from; the still plate hangs on the north wall.
  const R14 = { x0: -32.0, x1: -20.8, z0: -83.4, z1: -69.4, cx: -26.4, cz: -76.4 };
  const H14 = 5.4;

  // threshold through the doorway from room 13's north wall
  addFloor(-27.2, -25.6, -69.4, -69.0, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H14, -83.8, -69.4, M.blackWall);                 // west
  box(G.shell, -20.8, -20.4, 0, H14, -83.8, -69.4, M.blackWall);                 // east
  wallZ(G.shell, -32.4, -20.4, -83.8, -83.4, H14, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — plate wall, doorway to room 15
  // the room-14 side of the shared wall with room 13, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -69.42, -69.40, H14, M.blackWall, { a0: -27.2, a1: -25.6, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H14, H14 + 0.4, -83.8, -69.4, [], M.blackWall);    // ceiling

  // the floor — the lattice itself, still turning (the live field of the fourteenth work)
  {
    const geo = new THREE.PlaneGeometry(R14.x1 - R14.x0, R14.z1 - R14.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture14, toneMapped: false }));
    m.position.set(R14.cx, 0.006, R14.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // two thin blades of light on the side walls — the two lights that enter the work
  for (const side of [-1, 1]) {
    const bx = side < 0 ? R14.x0 + 0.012 : R14.x1 - 0.012;
    planeMesh(G.prop, 0.14, 4.0, M.bladeLight, { pos: [bx, 2.3, R14.cz], rot: [0, side < 0 ? PI / 2 : -PI / 2, 0], rawUv: true });
    planeMesh(G.decal, 2.6, 5.2, glowRectMaterial(0xa9c4ff, 0.10, 0.55, 0.55), {
      pos: [side < 0 ? R14.x0 + 1.1 : R14.x1 - 1.1, 0.018, R14.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
    });
    // the light the blade spills onto its own wall
    planeMesh(G.decal, 2.4, 4.9, glowRectMaterial(0x9fc0ff, 0.26, 0.5, 0.5, 2.0), {
      pos: [side < 0 ? R14.x0 + 0.02 : R14.x1 - 0.02, 2.3, R14.cz], rot: [0, side < 0 ? PI / 2 : -PI / 2, 0], rawUv: true, order: 2,
    });
  }

  // light on work 14 — one cool focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe6efff, 0.30, 1.8), { pos: [R14.cx, 2.0, -83.385], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 14
  ao(-26.4, -69.41, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -76.4, 1, 0, 13.6, 0.72, 0.45);
  ao(-20.79, -76.4, -1, 0, 13.6, 0.72, 0.45);
  ao(-26.4, -83.39, 0, 1, 11.2, 0.72, 0.45);


  /* ========================================== XXI. ROOM 15 — THE AFTERIMAGE ROOM */
  // Next door to the afterglow: the same dark lattice, now crossed by arcs of light from beyond the
  // lower-left edge (the south-west corner of the floor) with an afterimage following half a beat late.
  // The floor is the live field of the fifteenth work; on the west wall near that corner stand a warm
  // blade of light and, half a step on, its cooler echo; the still plate hangs on the north wall.
  const R15 = { x0: -32.0, x1: -20.8, z0: -96.0, z1: -83.8, cx: -26.4, cz: -89.9 };
  const H15 = 5.4;

  // threshold through the doorway from room 14's north wall
  addFloor(-23.6, -22.0, -83.8, -83.4, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H15, -96.4, -83.4, M.blackWall);                 // west
  box(G.shell, -20.8, -20.4, 0, H15, -96.4, -83.4, M.blackWall);                 // east
  wallZ(G.shell, -32.4, -20.4, -96.4, -96.0, H15, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — plate wall, doorway to room 16
  // the room-15 side of the shared wall with room 14, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -83.82, -83.80, H15, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H15, H15 + 0.4, -96.4, -83.8, [], M.blackWall);    // ceiling

  // the floor — the lattice crossed by the arcs and their late afterimage, still moving outward
  {
    const geo = new THREE.PlaneGeometry(R15.x1 - R15.x0, R15.z1 - R15.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture15, toneMapped: false }));
    m.position.set(R15.cx, 0.006, R15.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // on the west wall near the south-west corner: a thin warm blade of light, and half a step north its cooler echo
  planeMesh(G.prop, 0.14, 4.0, M.bladeWarm, { pos: [R15.x0 + 0.012, 2.3, -85.4], rot: [0, PI / 2, 0], rawUv: true });
  planeMesh(G.prop, 0.10, 3.7, M.bladeEcho, { pos: [R15.x0 + 0.014, 2.18, -86.7], rot: [0, PI / 2, 0], rawUv: true });
  for (const [bz, col, op] of [[-85.4, 0xffe2b4, 0.20], [-86.7, 0x8fa8d8, 0.13]]) {
    planeMesh(G.decal, 2.8, 5.2, glowRectMaterial(col, op, 0.55, 0.55), {
      pos: [R15.x0 + 1.2, 0.018, bz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
    });
    planeMesh(G.decal, 2.4, 4.9, glowRectMaterial(col, op * 1.4, 0.5, 0.5, 2.0), {
      pos: [R15.x0 + 0.02, 2.3, bz], rot: [0, PI / 2, 0], rawUv: true, order: 2,
    });
  }

  // light on work 15 — one cool focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe6efff, 0.30, 1.8), { pos: [R15.cx, 2.0, -95.985], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 15
  ao(-26.4, -83.81, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -89.9, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -89.9, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -95.99, 0, 1, 11.2, 0.72, 0.45);


  /* ========================================== XXII. ROOM 16 — THE ECHO ROOM */
  // North of the afterimage room: the same dark lattice, now with a room around it. The light that
  // entered from beyond the lower-left edge strikes the two side walls of the room and returns, again
  // and again, a little weaker and a little later at every bounce, so the returned arcs cross the first
  // arc and weave into a net. The floor is the live field of the sixteenth work; two slender mirrors
  // face each other on the side walls, and along the walls a trail of echo blades dies away toward
  // the still plate on the north wall.
  const R16 = { x0: -32.0, x1: -20.8, z0: -108.6, z1: -96.4, cx: -26.4, cz: -102.5 };
  const H16 = 5.4;

  // threshold through the doorway from room 15's north wall
  addFloor(-23.6, -22.0, -96.4, -96.0, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H16, -109.0, -96.0, M.blackWall);                 // west
  box(G.shell, -20.8, -20.4, 0, H16, -109.0, -96.0, M.blackWall);                 // east
  wallZ(G.shell, -32.4, -20.4, -109.0, -108.6, H16, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — plate wall, doorway to room 17
  // the room-16 side of the shared wall with room 15, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -96.42, -96.40, H16, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H16, H16 + 0.4, -109.0, -96.4, [], M.blackWall);    // ceiling

  // the floor — the lattice where the light and all its returns cross and weave, still moving outward
  {
    const geo = new THREE.PlaneGeometry(R16.x1 - R16.x0, R16.z1 - R16.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture16, toneMapped: false }));
    m.position.set(R16.cx, 0.006, R16.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // two slender mirrors facing each other on the side walls — the walls that send the light back
  planeMesh(G.prop, 2.8, 3.6, M.mirrorSteel, { pos: [R16.x0 + 0.02, 2.0, -103.4], rot: [0, PI / 2, 0], rawUv: true });
  planeMesh(G.prop, 2.8, 3.6, M.mirrorSteel, { pos: [R16.x1 - 0.02, 2.0, -103.4], rot: [0, -PI / 2, 0], rawUv: true });
  for (const [mz, col, op] of [[-103.4, 0xa9c4ff, 0.10]]) {
    planeMesh(G.decal, 2.4, 4.2, glowRectMaterial(col, op, 0.5, 0.5, 2.0), {
      pos: [R16.x0 + 0.04, 2.0, mz], rot: [0, PI / 2, 0], rawUv: true, order: 2,
    });
    planeMesh(G.decal, 2.4, 4.2, glowRectMaterial(col, op, 0.5, 0.5, 2.0), {
      pos: [R16.x1 - 0.04, 2.0, mz], rot: [0, -PI / 2, 0], rawUv: true, order: 2,
    });
    planeMesh(G.decal, 2.4, 2.8, glowRectMaterial(col, op * 0.7, 0.55, 0.55), {
      pos: [R16.x0 + 1.1, 0.018, mz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
    });
    planeMesh(G.decal, 2.4, 2.8, glowRectMaterial(col, op * 0.7, 0.55, 0.55), {
      pos: [R16.x1 - 1.1, 0.018, mz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
    });
  }

  // along the walls toward the plate, a trail of echo blades — each return a little thinner and fainter
  for (const [side, bz, bmat, bw, bh, by, col, op] of [
    [-1, -98.2, M.bladeWarm, 0.14, 4.0, 2.3, 0xffe2b4, 0.20],
    [1, -99.5, M.bladeEcho, 0.10, 3.8, 2.2, 0x8fa8d8, 0.14],
    [-1, -100.8, M.bladeEcho, 0.07, 3.4, 2.05, 0x8fa8d8, 0.09],
  ]) {
    const bx = side < 0 ? R16.x0 + 0.012 : R16.x1 - 0.012;
    const ry = side < 0 ? PI / 2 : -PI / 2;
    planeMesh(G.prop, bw, bh, bmat, { pos: [bx, by, bz], rot: [0, ry, 0], rawUv: true });
    planeMesh(G.decal, 2.8, 5.2, glowRectMaterial(col, op, 0.55, 0.55), {
      pos: [side < 0 ? R16.x0 + 1.2 : R16.x1 - 1.2, 0.018, bz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
    });
    planeMesh(G.decal, 2.4, 4.9, glowRectMaterial(col, op * 1.4, 0.5, 0.5, 2.0), {
      pos: [side < 0 ? R16.x0 + 0.02 : R16.x1 - 0.02, by, bz], rot: [0, ry, 0], rawUv: true, order: 2,
    });
  }

  // light on work 16 — one cool focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe6efff, 0.30, 1.8), { pos: [R16.cx, 2.0, -108.585], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 16
  ao(-26.4, -96.41, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -102.5, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -102.5, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -108.59, 0, 1, 11.2, 0.72, 0.45);


  /* ========================================= XXIII. ROOM 17 — THE ERASURE ROOM */
  // North of the echo room: the same dark lattice, now with two lights standing face to face beyond the
  // two side walls. The cool light beyond the west wall and the warm light beyond the east wall push
  // their arcs inward; where the two meet a cell at equal strength they subtract, and the cell goes
  // dark. Along the exact middle of the room the two are always equally far away, so a dark seam of
  // no light runs from the doorway to the plate. The floor is the live field of the seventeenth work;
  // on either side wall stand two slender blades side by side — one cool, one amber — and a single
  // wash falls on the still plate on the north wall.
  const R17 = { x0: -32.0, x1: -20.8, z0: -121.2, z1: -109.0, cx: -26.4, cz: -115.1 };
  const H17 = 5.4;

  // threshold through the doorway from room 16's north wall
  addFloor(-23.6, -22.0, -109.0, -108.6, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H17, -121.6, -108.6, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H17, -121.6, -108.6, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -121.6, -121.2, H17, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — plate wall, doorway to room 18
  // the room-17 side of the shared wall with room 16, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -109.02, -109.00, H17, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H17, H17 + 0.4, -121.6, -109.0, [], M.blackWall);   // ceiling

  // the floor — the lattice where the two lights meet and erase each other, a dark seam down the middle
  {
    const geo = new THREE.PlaneGeometry(R17.x1 - R17.x0, R17.z1 - R17.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture17, toneMapped: false }));
    m.position.set(R17.cx, 0.006, R17.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }
  // the seam on the floor — a slender dark groove down the middle where no light is left
  box(G.prop, R17.cx - 0.045, R17.cx + 0.045, 0.007, 0.024, R17.z0 + 0.5, R17.z1 - 0.5, M.blackWall);

  // two slender blades standing face to face on the side walls: cool light beyond the west wall,
  // amber light beyond the east wall — each with a thinner partner half a step aside, the paired arcs
  for (const [side, bz, bmat, bw, bh, by, col, op] of [
    [-1, -114.6, M.bladeLight, 0.14, 4.0, 2.3, 0xbfd6ff, 0.20],
    [-1, -115.3, M.bladeAmber, 0.08, 3.4, 2.05, 0xffdca8, 0.12],
    [1, -114.6, M.bladeAmber, 0.14, 4.0, 2.3, 0xffdca8, 0.20],
    [1, -115.3, M.bladeLight, 0.08, 3.4, 2.05, 0xbfd6ff, 0.12],
  ]) {
    const bx = side < 0 ? R17.x0 + 0.012 : R17.x1 - 0.012;
    const ry = side < 0 ? PI / 2 : -PI / 2;
    planeMesh(G.prop, bw, bh, bmat, { pos: [bx, by, bz], rot: [0, ry, 0], rawUv: true });
    planeMesh(G.decal, 2.8, 5.2, glowRectMaterial(col, op, 0.55, 0.55), {
      pos: [side < 0 ? R17.x0 + 1.2 : R17.x1 - 1.2, 0.018, bz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
    });
    planeMesh(G.decal, 2.4, 4.9, glowRectMaterial(col, op * 1.4, 0.5, 0.5, 2.0), {
      pos: [side < 0 ? R17.x0 + 0.02 : R17.x1 - 0.02, by, bz], rot: [0, ry, 0], rawUv: true, order: 2,
    });
  }

  // light on work 17 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe9f0ff, 0.30, 1.8), { pos: [R17.cx, 2.0, -121.185], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 17
  ao(-26.4, -109.01, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -115.1, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -115.1, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -121.19, 0, 1, 11.2, 0.72, 0.45);


  /* ============================================ XXIV. ROOM 18 — THE RIFT ROOM */
  // North of the erasure room: the dark lattice splits open down the middle. The rift is widest at the
  // centre of the room and closes again at the doorway and the plate, its edges breaking one cell at a
  // time and sending out short splinters. Inside the opening a smaller, finer lattice glows in a third
  // temperature — neither the cool blue nor the warm amber, a verdigris grey passing to pearl. The
  // middle of the rift is the brightest; the outer cells that touch it catch the inner light on their
  // backs. The floor is the live field of the eighteenth work; a slender seam of pearl light lies down
  // the middle of the floor where the dark groove of the erasure room was, and on either side wall two
  // slender blades now stand in the same pearl light, no longer cool and amber.
  const R18 = { x0: -32.0, x1: -20.8, z0: -133.4, z1: -121.2, cx: -26.4, cz: -127.3 };
  const H18 = 5.4;

  // threshold through the doorway from room 17's north wall
  addFloor(-23.6, -22.0, -121.6, -121.2, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H18, -133.8, -121.6, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H18, -133.8, -121.6, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -133.8, -133.4, H18, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — plate wall, doorway to room 19
  // the room-18 side of the shared wall with room 17, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -121.22, -121.20, H18, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H18, H18 + 0.4, -133.8, -121.2, [], M.blackWall);   // ceiling

  // the floor — the lattice with the rift open, a live field
  {
    const geo = new THREE.PlaneGeometry(R18.x1 - R18.x0, R18.z1 - R18.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture18, toneMapped: false }));
    m.position.set(R18.cx, 0.006, R18.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }
  // the seam on the floor — the dark groove of the erasure room is now a slender seam of pearl light
  box(G.prop, R18.cx - 0.035, R18.cx + 0.035, 0.007, 0.022, R18.z0 + 0.7, R18.z1 - 0.7, M.bladePearl);
  planeMesh(G.decal, 2.6, 12.0, glowRectMaterial(0xf5efdc, 0.13, 0.92, 1.0), {
    pos: [R18.cx, 0.016, R18.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
  });

  // two slender blades on each side wall — once the cool and amber partners of room 23, now both pearl
  for (const [side, bz, bw, bh, by, op] of [
    [-1, -126.5, 0.14, 4.0, 2.3, 0.20],
    [-1, -127.2, 0.08, 3.4, 2.05, 0.12],
    [1, -126.5, 0.14, 4.0, 2.3, 0.20],
    [1, -127.2, 0.08, 3.4, 2.05, 0.12],
  ]) {
    const bx = side < 0 ? R18.x0 + 0.012 : R18.x1 - 0.012;
    const ry = side < 0 ? PI / 2 : -PI / 2;
    planeMesh(G.prop, bw, bh, M.bladePearl, { pos: [bx, by, bz], rot: [0, ry, 0], rawUv: true });
    planeMesh(G.decal, 2.8, 5.2, glowRectMaterial(0xf6efdc, op, 0.55, 0.55), {
      pos: [side < 0 ? R18.x0 + 1.2 : R18.x1 - 1.2, 0.018, bz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
    });
    planeMesh(G.decal, 2.4, 4.9, glowRectMaterial(0xf6efdc, op * 1.4, 0.5, 0.5, 2.0), {
      pos: [side < 0 ? R18.x0 + 0.02 : R18.x1 - 0.02, by, bz], rot: [0, ry, 0], rawUv: true, order: 2,
    });
  }

  // light on work 18 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfaf5e6, 0.30, 1.8), { pos: [R18.cx, 2.0, -133.385], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 18
  ao(-26.4, -121.21, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -127.3, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -127.3, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -133.39, 0, 1, 11.2, 0.72, 0.45);


  /* ============================================ XXV. ROOM 19 — THE OVERFLOW ROOM */
  // North of the rift room: the pearl light no longer stays inside the rift. It crosses the rift and pours
  // out over the outer lattice, laying a leaf-shaped flood that is widest at the centre of the room and curls
  // back toward the doorway and the plate. The flood steps down a level at a time from the rift to its shore;
  // three thin tide lines mark where the light paused; the farthest shoreline is a pale lilac — a fourth
  // temperature, neither cool blue nor amber — and a few small leaks run past the shore into the dark lattice
  // beyond. The floor is the live field of the nineteenth work; on either side wall the tide lines rise as
  // three thin horizontal bands of pale light.
  const R19 = { x0: -32.0, x1: -20.8, z0: -145.6, z1: -133.4, cx: -26.4, cz: -139.5 };
  const H19 = 5.4;

  // threshold through the doorway from room 18's north wall
  addFloor(-23.6, -22.0, -133.8, -133.4, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H19, -146.0, -133.8, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H19, -146.0, -133.8, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -146.0, -145.6, H19, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — plate wall, doorway to room 20
  // the room-19 side of the shared wall with room 18, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -133.42, -133.40, H19, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H19, H19 + 0.4, -146.0, -133.4, [], M.blackWall);   // ceiling

  // the floor — the light overflowed, a live field
  {
    const geo = new THREE.PlaneGeometry(R19.x1 - R19.x0, R19.z1 - R19.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture19, toneMapped: false }));
    m.position.set(R19.cx, 0.006, R19.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // three thin tide lines on each side wall — the light's pause lines climbing the walls
  for (const [side, by, bw, bh, op] of [
    [-1, 0.92, 11.0, 0.045, 0.18],
    [-1, 1.26, 9.2, 0.045, 0.15],
    [-1, 1.58, 7.6, 0.045, 0.22],
    [1, 0.92, 11.0, 0.045, 0.18],
    [1, 1.26, 9.2, 0.045, 0.15],
    [1, 1.58, 7.6, 0.045, 0.22],
  ]) {
    const bx = side < 0 ? R19.x0 + 0.012 : R19.x1 - 0.012;
    const ry = side < 0 ? PI / 2 : -PI / 2;
    planeMesh(G.prop, bw, bh, M.bladeLilac, { pos: [bx, by, R19.cz], rot: [0, ry, 0], rawUv: true });
    planeMesh(G.decal, 1.6, bw, glowRectMaterial(0xe6c8de, op, 0.5, 0.5), {
      pos: [side < 0 ? R19.x0 + 0.9 : R19.x1 - 0.9, 0.018, R19.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
    });
    planeMesh(G.decal, bw, 1.0, glowRectMaterial(0xe6c8de, op * 1.5, 0.5, 0.5, 2.0), {
      pos: [side < 0 ? R19.x0 + 0.02 : R19.x1 - 0.02, by, R19.cz], rot: [0, ry, 0], rawUv: true, order: 2,
    });
  }

  // light on work 19 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xf8f3f2, 0.30, 1.8), { pos: [R19.cx, 2.0, -145.585], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 19
  ao(-26.4, -133.41, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -139.5, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -139.5, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -145.59, 0, 1, 11.2, 0.72, 0.45);


  /* ============================================ XXVI. ROOM 20 — THE LIGHT COOLED ROOM */
  // North of the overflow room: the light has cooled. The same leaf-shaped extent left by the overflow lies
  // empty; thin old-gold sediment has settled in the bottom of the cells along the three tide lines and
  // slate-blue sediment thickens the farthest shore; fine crystal branches grow inward from the shore and the
  // tide lines and stop at the still-warm ground; a thin dull-gold thread is left down the centre of the
  // rift while its edges cool to ash; beyond the shore the lattice keeps only its outline and goes out cell by
  // cell. The floor is the live field of the twentieth work; on either side wall two slate-blue bands and a
  // thin gold band stand for the tide lines that cooled.
  const R20 = { x0: -32.0, x1: -20.8, z0: -157.8, z1: -145.6, cx: -26.4, cz: -151.7 };
  const H20 = 5.4;

  // threshold through the doorway from room 19's north wall
  addFloor(-23.6, -22.0, -146.0, -145.6, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H20, -158.2, -146.0, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H20, -158.2, -146.0, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -158.2, -157.8, H20, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — plate wall, doorway to room 21
  // the room-20 side of the shared wall with room 19, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -145.62, -145.60, H20, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H20, H20 + 0.4, -158.2, -145.6, [], M.blackWall);   // ceiling

  // the floor — the light cooled, a live field
  {
    const geo = new THREE.PlaneGeometry(R20.x1 - R20.x0, R20.z1 - R20.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture20, toneMapped: false }));
    m.position.set(R20.cx, 0.006, R20.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // the tide lines that cooled on each side wall — two slate bands and a thin gold band
  for (const [side, by, bw, bh, mat, col, op] of [
    [-1, 0.92, 11.0, 0.045, M.bladeSlate, 0xa9c2d6, 0.13],
    [-1, 1.26, 9.2, 0.045, M.bladeSlate, 0xa9c2d6, 0.11],
    [-1, 1.58, 7.6, 0.038, M.bladeGold, 0xd9b676, 0.20],
    [1, 0.92, 11.0, 0.045, M.bladeSlate, 0xa9c2d6, 0.13],
    [1, 1.26, 9.2, 0.045, M.bladeSlate, 0xa9c2d6, 0.11],
    [1, 1.58, 7.6, 0.038, M.bladeGold, 0xd9b676, 0.20],
  ]) {
    const bx = side < 0 ? R20.x0 + 0.012 : R20.x1 - 0.012;
    const ry = side < 0 ? PI / 2 : -PI / 2;
    planeMesh(G.prop, bw, bh, mat, { pos: [bx, by, R20.cz], rot: [0, ry, 0], rawUv: true });
    planeMesh(G.decal, 1.6, bw, glowRectMaterial(col, op, 0.5, 0.5), {
      pos: [side < 0 ? R20.x0 + 0.9 : R20.x1 - 0.9, 0.018, R20.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
    });
    planeMesh(G.decal, bw, 1.0, glowRectMaterial(col, op * 1.4, 0.5, 0.5, 2.0), {
      pos: [side < 0 ? R20.x0 + 0.02 : R20.x1 - 0.02, by, R20.cz], rot: [0, ry, 0], rawUv: true, order: 2,
    });
  }

  // light on work 20 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xeef0f2, 0.28, 1.8), { pos: [R20.cx, 2.0, -157.785], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 20
  ao(-26.4, -145.61, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -151.7, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -151.7, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -157.79, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================ XXVII. ROOM 21 — THE ASH GRAIN ROOM */
  // North of the light-cooled room: the light has become ash. Ash comes down from above, filling each cell
  // from its top edge, deepest along the three tide lines and the shore, where it lies a layer thicker like a
  // low bank; two families of hair-thin grain lines run across the leaf and break at the rift; small six-fold
  // crystal stars and short frost needles have settled again in the coldest places; the last gold thread of
  // the rift is now a silver thread without temperature; beyond the shore the lattice keeps only its outline
  // under ash. The floor is the live field of the twenty-first work; on either side wall two pale ash bands
  // and one hair-thin silver line stand for the tide lines that lie under the ash.
  const R21 = { x0: -32.0, x1: -20.8, z0: -170.0, z1: -157.8, cx: -26.4, cz: -163.9 };
  const H21 = 5.4;

  // threshold through the doorway from room 20's north wall
  addFloor(-23.6, -22.0, -158.2, -157.8, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H21, -170.4, -158.2, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H21, -170.4, -158.2, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -170.4, -170.0, H21, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — plate wall, doorway to room 22
  // the room-21 side of the shared wall with room 20, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -158.22, -158.20, H21, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H21, H21 + 0.4, -170.4, -157.8, [], M.blackWall);   // ceiling

  // the floor — the ash and its grain, a live field
  {
    const geo = new THREE.PlaneGeometry(R21.x1 - R21.x0, R21.z1 - R21.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture21, toneMapped: false }));
    m.position.set(R21.cx, 0.006, R21.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // the tide lines under the ash on each side wall — two pale ash bands and one hair-thin silver line
  for (const [side, by, bw, bh, mat, col, op] of [
    [-1, 0.92, 11.0, 0.032, M.bladeAsh, 0xbccbd8, 0.12],
    [-1, 1.26, 9.2, 0.032, M.bladeAsh, 0xbccbd8, 0.10],
    [-1, 1.58, 7.6, 0.016, M.bladeRime, 0xe6f0f8, 0.24],
    [1, 0.92, 11.0, 0.032, M.bladeAsh, 0xbccbd8, 0.12],
    [1, 1.26, 9.2, 0.032, M.bladeAsh, 0xbccbd8, 0.10],
    [1, 1.58, 7.6, 0.016, M.bladeRime, 0xe6f0f8, 0.24],
  ]) {
    const bx = side < 0 ? R21.x0 + 0.012 : R21.x1 - 0.012;
    const ry = side < 0 ? PI / 2 : -PI / 2;
    planeMesh(G.prop, bw, bh, mat, { pos: [bx, by, R21.cz], rot: [0, ry, 0], rawUv: true });
    planeMesh(G.decal, 1.6, bw, glowRectMaterial(col, op, 0.5, 0.5), {
      pos: [side < 0 ? R21.x0 + 0.9 : R21.x1 - 0.9, 0.018, R21.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
    });
    planeMesh(G.decal, bw, 1.0, glowRectMaterial(col, op * 1.4, 0.5, 0.5, 2.0), {
      pos: [side < 0 ? R21.x0 + 0.02 : R21.x1 - 0.02, by, R21.cz], rot: [0, ry, 0], rawUv: true, order: 2,
    });
  }

  // light on work 21 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xdce7f0, 0.26, 1.8), { pos: [R21.cx, 2.0, -169.985], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 21
  ao(-26.4, -157.81, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -163.9, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -163.9, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -169.99, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================ XXVIII. ROOM 22 — THE UNDER-ASH ROOM */
  // North of the ash grain room: the ash has closed, and beneath a low horizon light gathers and rises. A
  // single hair-thin line of light crosses the low horizon; above it the ash lattice keeps its top edge while
  // each cell the light reaches wakes from its bottom edge, rising higher where the light is stronger; below,
  // light pools in horizontal layers whose thin lines swell and arch over the currents; five or six
  // asymmetrical streams of hair-thin jade strands rise from the horizon, and only in the hottest places a
  // faint pearl and pale amber warmth is mixed in. The floor is the live field of the twenty-second work; on
  // either side wall two deep jade bands and one hair-thin pale amber line stand for the low layers.
  const R22 = { x0: -32.0, x1: -20.8, z0: -182.2, z1: -170.0, cx: -26.4, cz: -176.1 };
  const H22 = 5.4;

  // threshold through the doorway from room 21's north wall
  addFloor(-23.6, -22.0, -170.4, -170.0, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H22, -182.6, -170.0, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H22, -182.6, -170.0, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -182.6, -182.2, H22, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — plate wall, doorway to room 23
  // the room-22 side of the shared wall with room 21, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -170.22, -170.20, H22, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H22, H22 + 0.4, -182.6, -170.0, [], M.blackWall);   // ceiling

  // the floor — the light beneath the ash, a live field
  {
    const geo = new THREE.PlaneGeometry(R22.x1 - R22.x0, R22.z1 - R22.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture22, toneMapped: false }));
    m.position.set(R22.cx, 0.006, R22.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // the low layers on each side wall — two deep jade bands and one hair-thin pale amber line
  for (const [side, by, bw, bh, mat, col, op] of [
    [-1, 0.92, 11.0, 0.050, M.bladeJade, 0x4fbf9f, 0.14],
    [-1, 1.26, 9.2, 0.040, M.bladeJade, 0x4fbf9f, 0.11],
    [-1, 1.58, 7.6, 0.016, M.bladeAmber, 0xf0cfa0, 0.22],
    [1, 0.92, 11.0, 0.050, M.bladeJade, 0x4fbf9f, 0.14],
    [1, 1.26, 9.2, 0.040, M.bladeJade, 0x4fbf9f, 0.11],
    [1, 1.58, 7.6, 0.016, M.bladeAmber, 0xf0cfa0, 0.22],
  ]) {
    const bx = side < 0 ? R22.x0 + 0.012 : R22.x1 - 0.012;
    const ry = side < 0 ? PI / 2 : -PI / 2;
    planeMesh(G.prop, bw, bh, mat, { pos: [bx, by, R22.cz], rot: [0, ry, 0], rawUv: true });
    planeMesh(G.decal, 1.6, bw, glowRectMaterial(col, op, 0.5, 0.5), {
      pos: [side < 0 ? R22.x0 + 0.9 : R22.x1 - 0.9, 0.018, R22.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
    });
    planeMesh(G.decal, bw, 1.0, glowRectMaterial(col, op * 1.4, 0.5, 0.5, 2.0), {
      pos: [side < 0 ? R22.x0 + 0.02 : R22.x1 - 0.02, by, R22.cz], rot: [0, ry, 0], rawUv: true, order: 2,
    });
  }

  // light on work 22 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xb6ead4, 0.24, 1.8), { pos: [R22.cx, 2.0, -182.185], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 22
  ao(-26.4, -170.21, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -176.1, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -176.1, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -182.19, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================ XXIX. ROOM 23 — THE WIND-MET ROOM */
  // North of the under-ash room: the jade currents that rose above the low horizon climb higher and meet the
  // wind, an unseen horizontal current around the middle of the frame. The low horizon, the dark ash lattice
  // above it and the horizontal layers below it stay as they were; the stems bend at different heights, the
  // thickest left of centre sweeping far to the right while the right-side stems turn later or back to the
  // left, and their hundreds of hair-thin strands come loose into a broad curtain of light. Very thin
  // horizontal threads draw the wind across the upper frame, and where several stems overlap most thickly a
  // faint pearl and pale amber warmth remains. The floor is the live field of the twenty-third work; on
  // either side wall two deep jade bands and one hair-thin pale amber line stand for the curtain and the wind.
  const R23 = { x0: -32.0, x1: -20.8, z0: -194.4, z1: -182.2, cx: -26.4, cz: -188.3 };
  const H23 = 5.4;

  // threshold through the doorway from room 22's north wall
  addFloor(-23.6, -22.0, -182.6, -182.2, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H23, -194.8, -182.2, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H23, -194.8, -182.2, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -194.8, -194.4, H23, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — plate wall, doorway to room 24
  // the room-23 side of the shared wall with room 22, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -182.42, -182.40, H23, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H23, H23 + 0.4, -194.8, -182.2, [], M.blackWall);   // ceiling

  // the floor — the jade and the wind, a live field
  {
    const geo = new THREE.PlaneGeometry(R23.x1 - R23.x0, R23.z1 - R23.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture23, toneMapped: false }));
    m.position.set(R23.cx, 0.006, R23.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // the curtain and the wind on each side wall — two deep jade bands and one hair-thin pale amber line
  for (const [side, by, bw, bh, mat, col, op] of [
    [-1, 0.92, 11.0, 0.050, M.bladeJade, 0x4fbf9f, 0.14],
    [-1, 1.24, 9.6, 0.036, M.bladeJade, 0x4fbf9f, 0.10],
    [-1, 1.56, 8.4, 0.016, M.bladeAmber, 0xf0d2a8, 0.22],
    [1, 0.92, 11.0, 0.050, M.bladeJade, 0x4fbf9f, 0.14],
    [1, 1.24, 9.6, 0.036, M.bladeJade, 0x4fbf9f, 0.10],
    [1, 1.56, 8.4, 0.016, M.bladeAmber, 0xf0d2a8, 0.22],
  ]) {
    const bx = side < 0 ? R23.x0 + 0.012 : R23.x1 - 0.012;
    const ry = side < 0 ? PI / 2 : -PI / 2;
    planeMesh(G.prop, bw, bh, mat, { pos: [bx, by, R23.cz], rot: [0, ry, 0], rawUv: true });
    planeMesh(G.decal, 1.6, bw, glowRectMaterial(col, op, 0.5, 0.5), {
      pos: [side < 0 ? R23.x0 + 0.9 : R23.x1 - 0.9, 0.018, R23.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
    });
    planeMesh(G.decal, bw, 1.0, glowRectMaterial(col, op * 1.4, 0.5, 0.5, 2.0), {
      pos: [side < 0 ? R23.x0 + 0.02 : R23.x1 - 0.02, by, R23.cz], rot: [0, ry, 0], rawUv: true, order: 2,
    });
  }

  // light on work 23 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xb0e6d2, 0.24, 1.8), { pos: [R23.cx, 2.0, -194.385], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 23
  ao(-26.4, -182.41, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -188.3, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -188.3, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -194.39, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================ XXX. ROOM 24 — THE WIND-LEFT ROOM */
  // North of the wind-met room: the wind has passed. The jade strands that were scattered into the air come
  // slowly down as fine slanted strokes from the upper darkness, touch the low horizon as a quiet stipple of
  // pearl and pale amber dew, and set calm horizontal waves spreading below it. The low horizon and the dark
  // ash lattice stay as they were, though almost no light reaches the lattice above this time. The floor is
  // the live field of the twenty-fourth work; on either side wall two pale blue-white bands and one hair-thin
  // pearl line stand for the waves and the dew.
  const R24 = { x0: -32.0, x1: -20.8, z0: -206.6, z1: -194.4, cx: -26.4, cz: -200.5 };
  const H24 = 5.4;

  // threshold through the doorway from room 23's north wall
  addFloor(-23.6, -22.0, -194.8, -194.4, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H24, -207.0, -194.4, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H24, -207.0, -194.4, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -207.0, -206.6, H24, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — plate wall, doorway to room 25
  // the room-24 side of the shared wall with room 23, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -194.62, -194.60, H24, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H24, H24 + 0.4, -207.0, -194.4, [], M.blackWall);   // ceiling

  // the floor — what the wind left behind, a live field
  {
    const geo = new THREE.PlaneGeometry(R24.x1 - R24.x0, R24.z1 - R24.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture24, toneMapped: false }));
    m.position.set(R24.cx, 0.006, R24.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // the waves and the dew on each side wall — two pale blue-white bands and one hair-thin pearl line
  for (const [side, by, bw, bh, mat, col, op] of [
    [-1, 0.92, 11.0, 0.045, M.bladeSlate, 0x9fc4d8, 0.13],
    [-1, 1.26, 9.4, 0.034, M.bladeSlate, 0x9fc4d8, 0.10],
    [-1, 1.58, 8.2, 0.016, M.bladePearl, 0xf2ead6, 0.22],
    [1, 0.92, 11.0, 0.045, M.bladeSlate, 0x9fc4d8, 0.13],
    [1, 1.26, 9.4, 0.034, M.bladeSlate, 0x9fc4d8, 0.10],
    [1, 1.58, 8.2, 0.016, M.bladePearl, 0xf2ead6, 0.22],
  ]) {
    const bx = side < 0 ? R24.x0 + 0.012 : R24.x1 - 0.012;
    const ry = side < 0 ? PI / 2 : -PI / 2;
    planeMesh(G.prop, bw, bh, mat, { pos: [bx, by, R24.cz], rot: [0, ry, 0], rawUv: true });
    planeMesh(G.decal, 1.6, bw, glowRectMaterial(col, op, 0.5, 0.5), {
      pos: [side < 0 ? R24.x0 + 0.9 : R24.x1 - 0.9, 0.018, R24.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
    });
    planeMesh(G.decal, bw, 1.0, glowRectMaterial(col, op * 1.4, 0.5, 0.5, 2.0), {
      pos: [side < 0 ? R24.x0 + 0.02 : R24.x1 - 0.02, by, R24.cz], rot: [0, ry, 0], rawUv: true, order: 2,
    });
  }

  // light on work 24 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xcfe6f4, 0.24, 1.8), { pos: [R24.cx, 2.0, -206.585], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 24
  ao(-26.4, -194.61, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -200.5, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -200.5, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -206.59, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================ XXXI. ROOM 25 — THE SUNKEN-SKY ROOM */
  // North of the wind-left room: the horizon is raised a little and the water below it is a deeper, clearer
  // mirror than the darkness above. Only a few faint traces of afterlight and air remain above; in the dark
  // lattice of the water the currents that rose in the twenty-second and bent at the wind in the twenty-third
  // hang upside down — each cell takes the light at its top edge and sinks, fine pearl and pale blue-white
  // and jade particles drift, and long horizontal reflection ripples lie quietly glowing. The floor is the
  // live field of the twenty-fifth work; on either side wall two pale blue-white bands and one hair-thin
  // pearl line stand for the ripples and the sunken horizon light.
  const R25 = { x0: -32.0, x1: -20.8, z0: -218.8, z1: -206.6, cx: -26.4, cz: -212.7 };
  const H25 = 5.4;

  // threshold through the doorway from room 24's north wall
  addFloor(-23.6, -22.0, -207.0, -206.6, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H25, -219.2, -206.6, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H25, -219.2, -206.6, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -219.2, -218.8, H25, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — plate wall, doorway to room 26
  // the room-25 side of the shared wall with room 24, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -206.82, -206.80, H25, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H25, H25 + 0.4, -219.2, -206.6, [], M.blackWall);   // ceiling

  // the floor — the sunken sky reflected, a live field
  {
    const geo = new THREE.PlaneGeometry(R25.x1 - R25.x0, R25.z1 - R25.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture25, toneMapped: false }));
    m.position.set(R25.cx, 0.006, R25.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // the ripples and the sunken horizon light on each side wall — two pale blue-white bands and one hair-thin pearl line
  for (const [side, by, bw, bh, mat, col, op] of [
    [-1, 0.92, 11.0, 0.046, M.bladeSlate, 0x9fd3e0, 0.14],
    [-1, 1.26, 9.4, 0.034, M.bladeSlate, 0x9fd3e0, 0.10],
    [-1, 1.58, 8.2, 0.016, M.bladePearl, 0xf4efe2, 0.24],
    [1, 0.92, 11.0, 0.046, M.bladeSlate, 0x9fd3e0, 0.14],
    [1, 1.26, 9.4, 0.034, M.bladeSlate, 0x9fd3e0, 0.10],
    [1, 1.58, 8.2, 0.016, M.bladePearl, 0xf4efe2, 0.24],
  ]) {
    const bx = side < 0 ? R25.x0 + 0.012 : R25.x1 - 0.012;
    const ry = side < 0 ? PI / 2 : -PI / 2;
    planeMesh(G.prop, bw, bh, mat, { pos: [bx, by, R25.cz], rot: [0, ry, 0], rawUv: true });
    planeMesh(G.decal, 1.6, bw, glowRectMaterial(col, op, 0.5, 0.5), {
      pos: [side < 0 ? R25.x0 + 0.9 : R25.x1 - 0.9, 0.018, R25.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
    });
    planeMesh(G.decal, bw, 1.0, glowRectMaterial(col, op * 1.4, 0.5, 0.5, 2.0), {
      pos: [side < 0 ? R25.x0 + 0.02 : R25.x1 - 0.02, by, R25.cz], rot: [0, ry, 0], rawUv: true, order: 2,
    });
  }

  // light on work 25 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xd6e8f2, 0.30, 1.8), { pos: [R25.cx, 2.0, -218.785], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 25
  ao(-26.4, -206.81, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -212.7, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -212.7, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -218.79, 0, 1, 11.2, 0.72, 0.45);

  /* ================================ XXXII. ROOM 26 — THE TURNED-DEPTH ROOM */
  // North of the sunken-sky room: the low horizon is erased and the whole frame is inside the water —
  // a fine lattice of deep water from black navy to black jade. From the lower centre a great slow
  // convection blooms upward in soft asymmetrical arcs; each cell the flow reaches takes its light at
  // its bottom edge and fills upward; the pearl, pale blue-white and jade particles and hair-thin
  // streamlined strands that lay sunk rise slowly along the arcs; faint pearl and pale amber warmth
  // lingers only at the deepest rotation centre and where the strands cross. The floor is the live
  // field of the twenty-sixth work; on either side wall two pale blue-white bands and one hair-thin
  // warm pearl line stand for the rising flow and its warmth.
  const R26 = { x0: -32.0, x1: -20.8, z0: -231.0, z1: -218.8, cx: -26.4, cz: -224.9 };
  const H26 = 5.4;

  // threshold through the doorway from room 25's north wall
  addFloor(-23.6, -22.0, -219.2, -218.8, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H26, -231.4, -218.8, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H26, -231.4, -218.8, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -231.4, -231.0, H26, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — plate wall, doorway to room 27
  // the room-26 side of the shared wall with room 25, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -219.02, -219.00, H26, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H26, H26 + 0.4, -231.4, -218.8, [], M.blackWall);   // ceiling

  // the floor — the depth turned over, a live field
  {
    const geo = new THREE.PlaneGeometry(R26.x1 - R26.x0, R26.z1 - R26.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture26, toneMapped: false }));
    m.position.set(R26.cx, 0.006, R26.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // the rising flow and its warmth on each side wall — two pale blue-white bands and one hair-thin warm pearl line
  for (const [side, by, bw, bh, mat, col, op] of [
    [-1, 0.92, 11.0, 0.046, M.bladeSlate, 0x9fd3e0, 0.14],
    [-1, 1.26, 9.4, 0.034, M.bladeSlate, 0x9fd3e0, 0.10],
    [-1, 1.58, 8.2, 0.016, M.bladePearl, 0xf2e2c0, 0.24],
    [1, 0.92, 11.0, 0.046, M.bladeSlate, 0x9fd3e0, 0.14],
    [1, 1.26, 9.4, 0.034, M.bladeSlate, 0x9fd3e0, 0.10],
    [1, 1.58, 8.2, 0.016, M.bladePearl, 0xf2e2c0, 0.24],
  ]) {
    const bx = side < 0 ? R26.x0 + 0.012 : R26.x1 - 0.012;
    const ry = side < 0 ? PI / 2 : -PI / 2;
    planeMesh(G.prop, bw, bh, mat, { pos: [bx, by, R26.cz], rot: [0, ry, 0], rawUv: true });
    planeMesh(G.decal, 1.6, bw, glowRectMaterial(col, op, 0.5, 0.5), {
      pos: [side < 0 ? R26.x0 + 0.9 : R26.x1 - 0.9, 0.018, R26.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
    });
    planeMesh(G.decal, bw, 1.0, glowRectMaterial(col, op * 1.4, 0.5, 0.5, 2.0), {
      pos: [side < 0 ? R26.x0 + 0.02 : R26.x1 - 0.02, by, R26.cz], rot: [0, ry, 0], rawUv: true, order: 2,
    });
  }

  // the faint warmth of the rotation centre on the floor, south of the room's middle
  planeMesh(G.decal, 3.4, 3.4, glowRectMaterial(0xf2d8a8, 0.12, 0.5, 0.5, 2.2), { pos: [R26.cx, 0.02, -221.9], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // light on work 26 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xd9eef2, 0.28, 1.8), { pos: [R26.cx, 2.0, -230.985], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 26
  ao(-26.4, -219.01, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -224.9, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -224.9, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -230.99, 0, 1, 11.2, 0.72, 0.45);

  /* ================================ XXXIII. ROOM 27 — THE EDDY-RINGS ROOM */
  // North of the turned-depth room: the great convection has turned once and gone, and in the deep
  // water where its force has faded three families of thin, crisp jade and pale blue-white rings
  // remain from centres slightly out of step with one another and overlap and interfere. Across the
  // deep navy and black-jade lattice the rings cross into moiré and bright nodes; each cell the rings
  // reach opens outward from the centre that sent it; a pearl and pale amber warmth gathers only at
  // the crossings where the rings overlap most strongly. The floor is the live field of the
  // twenty-seventh work; on either side wall two rings of light — one jade, one pale blue-white —
  // and one hair-thin pearl line stand for the rings and their warmth.
  const R27 = { x0: -32.0, x1: -20.8, z0: -243.2, z1: -231.0, cx: -26.4, cz: -237.1 };
  const H27 = 5.4;

  // threshold through the doorway from room 26's north wall
  addFloor(-23.6, -22.0, -231.4, -231.0, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H27, -243.6, -231.0, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H27, -243.6, -231.0, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -243.6, -243.2, H27, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — plate wall, doorway to room 28
  // the room-27 side of the shared wall with room 26, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -231.22, -231.20, H27, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H27, H27 + 0.4, -243.6, -231.0, [], M.blackWall);   // ceiling

  // the floor — the rings left by the eddy, a live field
  {
    const geo = new THREE.PlaneGeometry(R27.x1 - R27.x0, R27.z1 - R27.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture27, toneMapped: false }));
    m.position.set(R27.cx, 0.006, R27.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // the rings and their warmth on each side wall — a jade ring, a pale blue-white ring and one hair-thin pearl line
  for (const [side, by, bw, bh, mat, col, op] of [
    [-1, 0.96, 11.0, 0.042, M.bladeJade, 0x7fe0c4, 0.14],
    [-1, 1.30, 9.4, 0.030, M.bladeSlate, 0x9fd3e0, 0.11],
    [-1, 1.60, 8.2, 0.016, M.bladePearl, 0xf2e2c0, 0.22],
    [1, 0.96, 11.0, 0.042, M.bladeJade, 0x7fe0c4, 0.14],
    [1, 1.30, 9.4, 0.030, M.bladeSlate, 0x9fd3e0, 0.11],
    [1, 1.60, 8.2, 0.016, M.bladePearl, 0xf2e2c0, 0.22],
  ]) {
    const bx = side < 0 ? R27.x0 + 0.012 : R27.x1 - 0.012;
    const ry = side < 0 ? PI / 2 : -PI / 2;
    planeMesh(G.prop, bw, bh, mat, { pos: [bx, by, R27.cz], rot: [0, ry, 0], rawUv: true });
    planeMesh(G.decal, 1.6, bw, glowRectMaterial(col, op, 0.5, 0.5), {
      pos: [side < 0 ? R27.x0 + 0.9 : R27.x1 - 0.9, 0.018, R27.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2,
    });
    planeMesh(G.decal, bw, 1.0, glowRectMaterial(col, op * 1.4, 0.5, 0.5, 2.0), {
      pos: [side < 0 ? R27.x0 + 0.02 : R27.x1 - 0.02, by, R27.cz], rot: [0, ry, 0], rawUv: true, order: 2,
    });
  }

  // the faint warmth of the strongest crossings on the floor, a little right of the room's middle
  planeMesh(G.decal, 2.8, 2.8, glowRectMaterial(0xf2d8a8, 0.10, 0.5, 0.5, 2.2), { pos: [R27.cx + 1.1, 0.02, R27.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // light on work 27 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xdcf0ee, 0.28, 1.8), { pos: [R27.cx, 2.0, -243.185], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 27
  ao(-26.4, -231.21, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -237.1, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -237.1, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -243.19, 0, 1, 11.2, 0.72, 0.45);

  /* ================================ XXXIV. ROOM 28 — THE COOLED-NODES ROOM */
  // North of the eddy-rings room: the rings have drawn back into the deep water and kept only a faint
  // outline. The crossings where they overlapped most strongly — some forty nodes — and the ultra-fine
  // threads of light joining them rise on the deep navy and black-jade lattice. The threads are taut,
  // or slightly bent by the water, and form an asymmetric polygon mesh like a constellation or a neural
  // net; each cell a thread or node passes opens outward from the nearest node; and only the few
  // largest nodes keep a pale amber warmth that is slowly cooling. The floor is the live field of the
  // twenty-eighth work; on either side wall three hair-thin threads — jade, pale blue-white, pearl —
  // and a few small node lights stand for the net and its cooled nodes.
  const R28 = { x0: -32.0, x1: -20.8, z0: -255.4, z1: -243.2, cx: -26.4, cz: -249.3 };
  const H28 = 5.4;

  // threshold through the doorway from room 27's north wall
  addFloor(-23.6, -22.0, -243.6, -243.2, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H28, -255.8, -243.2, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H28, -255.8, -243.2, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -255.8, -255.4, H28, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — plate wall, doorway to room 29
  // the room-28 side of the shared wall with room 27, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -243.42, -243.40, H28, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H28, H28 + 0.4, -255.8, -243.2, [], M.blackWall);   // ceiling

  // the floor — the net of nodes and threads that cooled, a live field
  {
    const geo = new THREE.PlaneGeometry(R28.x1 - R28.x0, R28.z1 - R28.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture28, toneMapped: false }));
    m.position.set(R28.cx, 0.006, R28.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // the threads and the cooled nodes on each side wall — three hair-thin threads and a few small node lights
  for (const side of [-1, 1]) {
    const bx = side < 0 ? R28.x0 + 0.012 : R28.x1 - 0.012;
    const ry = side < 0 ? PI / 2 : -PI / 2;
    for (const [by, bw, bh, mat, col, op] of [
      [0.90, 11.0, 0.020, M.bladeJade, 0x7fe0c4, 0.13],
      [1.26, 9.6, 0.016, M.bladeSlate, 0x9fd3e0, 0.11],
      [1.62, 8.4, 0.012, M.bladePearl, 0xf2e2c0, 0.20],
    ]) {
      planeMesh(G.prop, bw, bh, mat, { pos: [bx, by, R28.cz], rot: [0, ry, 0], rawUv: true });
      planeMesh(G.decal, bw, 0.9, glowRectMaterial(col, op, 0.5, 0.5, 2.0), {
        pos: [side < 0 ? R28.x0 + 0.02 : R28.x1 - 0.02, by, R28.cz], rot: [0, ry, 0], rawUv: true, order: 2,
      });
    }
    // small node lights along the wall, unevenly placed, one of them keeping the cooling amber
    for (const [nz, ny, col, op, sz] of [
      [-2.9, 1.16, 0xf4ecd6, 0.34, 0.46],
      [-0.6, 1.48, 0xffd79c, 0.30, 0.54],
      [1.9, 1.06, 0xf4ecd6, 0.28, 0.42],
      [3.4, 1.38, 0xe6f2f4, 0.26, 0.40],
    ]) {
      planeMesh(G.decal, sz, sz, glowSpotMaterial(col, op, 2.2), {
        pos: [side < 0 ? R28.x0 + 0.02 : R28.x1 - 0.02, ny, R28.cz + nz * (side < 0 ? 1 : -1)], rot: [0, ry, 0], rawUv: true, order: 3,
      });
    }
  }

  // the faint cooling warmth of the largest nodes on the floor, a little right of the room's middle
  planeMesh(G.decal, 2.4, 2.4, glowRectMaterial(0xffd8a0, 0.08, 0.5, 0.5, 2.2), { pos: [R28.cx + 0.9, 0.02, R28.cz - 0.5], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // light on work 28 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R28.cx, 2.0, -255.385], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 28
  ao(-26.4, -243.41, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -249.3, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -249.3, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -255.39, 0, 1, 11.2, 0.72, 0.45);

  /* ================================ XXXV. ROOM 29 — THE FOLDED-CONSTELLATION ROOM */
  // North of the cooled-nodes room: the nodes and the ultra-fine threads of the twenty-eighth remain on the
  // deep navy and black-jade lattice, and a thin translucent membrane of jade, pale blue-white and pearl light
  // now fills the closed triangular and quadrilateral faces between them. Some of those faces fold inward along
  // a crease and lie over themselves, so light thickens into layers only where the membranes overlap and fold —
  // a depth like stacked paper or glass — while the bounding threads and only the few most thickly folded edges
  // and nodes keep a faint pearl and pale amber warmth. The floor is the live field of the twenty-ninth work;
  // on either side wall thin translucent membranes lie at slight angles over one another, creased and bounded by
  // hair-thin threads, with a few small node lights.
  const R29 = { x0: -32.0, x1: -20.8, z0: -267.6, z1: -255.4, cx: -26.4, cz: -261.5 };
  const H29 = 5.4;

  // threshold through the doorway from room 28's north wall
  addFloor(-23.6, -22.0, -255.8, -255.4, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H29, -268.0, -255.4, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H29, -268.0, -255.4, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -268.0, -267.6, H29, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 30
  // the room-29 side of the shared wall with room 28, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -255.62, -255.60, H29, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H29, H29 + 0.4, -268.0, -255.4, [], M.blackWall);   // ceiling

  // the floor — the folded membranes over the constellation, a live field
  {
    const geo = new THREE.PlaneGeometry(R29.x1 - R29.x0, R29.z1 - R29.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture29, toneMapped: false }));
    m.position.set(R29.cx, 0.006, R29.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // the membranes and their folds on each side wall — thin translucent sheets lying at slight angles over one
  // another, creased, bounded by two hair-thin threads and a few small node lights
  for (const side of [-1, 1]) {
    const bx = side < 0 ? R29.x0 + 0.012 : R29.x1 - 0.012;
    const ry = side < 0 ? PI / 2 : -PI / 2;
    const wx = side < 0 ? R29.x0 + 0.02 : R29.x1 - 0.02;
    const sgn = side < 0 ? 1 : -1;
    // the boundary threads, hair-thin
    for (const [by, bw, bh, mat, col, op] of [
      [0.84, 11.2, 0.018, M.bladeJade, 0x7fe0c4, 0.12],
      [1.90, 8.8, 0.011, M.bladePearl, 0xf2e6c8, 0.16],
    ]) {
      planeMesh(G.prop, bw, bh, mat, { pos: [bx, by, R29.cz], rot: [0, ry, 0], rawUv: true });
      planeMesh(G.decal, bw, 0.9, glowRectMaterial(col, op, 0.5, 0.5, 2.0), {
        pos: [wx, by, R29.cz], rot: [0, ry, 0], rawUv: true, order: 2,
      });
    }
    // three thin translucent membranes lying at slight angles, overlapping each other
    for (const [nz, ny, nw, nh, tilt, col, op] of [
      [-2.6, 1.38, 4.4, 1.7, 0.16, 0x4fbf9f, 0.10],
      [-0.4, 1.44, 4.8, 2.0, -0.11, 0x9fd3e0, 0.075],
      [2.4, 1.34, 3.8, 1.6, 0.21, 0xf2e2c0, 0.085],
    ]) {
      planeMesh(G.decal, nw, nh, glowRectMaterial(col, op, 0.22, 0.26, 1.6), {
        pos: [wx, ny, R29.cz + nz * sgn], rot: [0, ry, tilt * sgn], rawUv: true, order: 2,
      });
    }
    // the creases along their folds
    for (const [nz, ny, nw, tilt] of [
      [-2.2, 1.44, 3.4, 0.16],
      [0.1, 1.54, 3.8, -0.11],
      [2.7, 1.30, 2.8, 0.21],
    ]) {
      planeMesh(G.prop, nw, 0.014, M.bladePearl, {
        pos: [bx, ny, R29.cz + nz * sgn], rot: [0, ry, tilt * sgn], rawUv: true,
      });
    }
    // small node lights, one keeping the faint amber of the thickest folds
    for (const [nz, ny, col, op, sz] of [
      [-3.0, 1.20, 0xf4ecd6, 0.30, 0.44],
      [-0.5, 1.58, 0xffd79c, 0.26, 0.50],
      [1.8, 1.10, 0xe6f2f4, 0.26, 0.40],
      [3.3, 1.42, 0xf4ecd6, 0.24, 0.38],
    ]) {
      planeMesh(G.decal, sz, sz, glowSpotMaterial(col, op, 2.2), {
        pos: [wx, ny, R29.cz + nz * sgn], rot: [0, ry, 0], rawUv: true, order: 3,
      });
    }
  }

  // a faint folded glow on the floor — a membrane lying slightly turned beside the middle, and the amber of the folds
  planeMesh(G.decal, 3.0, 2.1, glowRectMaterial(0x9fd8cf, 0.07, 0.5, 0.5, 2.0), { pos: [R29.cx - 0.8, 0.02, R29.cz - 0.4], rot: [-PI / 2, 0, 0.22], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.2, 2.2, glowRectMaterial(0xffd8a0, 0.05, 0.5, 0.5, 2.2), { pos: [R29.cx + 1.0, 0.02, R29.cz + 0.5], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // light on work 29 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R29.cx, 2.0, -267.585], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 29
  ao(-26.4, -255.61, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -261.5, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -261.5, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -267.59, 0, 1, 11.2, 0.72, 0.45);

  /* ================================ XXXVI. ROOM 30 — THE INWARD-FOLDED ROOM */
  // North of the folded-constellation room: the whole mesh folds inward once more. The same nodes, threads
  // and closed faces narrow toward their centre in ten layers, each layer turned a little as it folds in,
  // and every face folds its outer side in toward the middle. Light thickens as the layers stack while the
  // outer rim closes quietly into the dark, and a pearl and pale amber warmth condenses deep in the centre
  // into one quiet core — a room of light folded into itself. The floor is the live field of the thirtieth
  // work; on either side wall nested translucent sheets fold inward to a small warm pearl core, with a few
  // hair-thin boundary threads and node lights.
  const R30 = { x0: -32.0, x1: -20.8, z0: -279.8, z1: -267.6, cx: -26.4, cz: -273.7 };
  const H30 = 5.4;

  // threshold through the doorway from room 29's north wall
  addFloor(-23.6, -22.0, -268.0, -267.6, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H30, -280.2, -267.6, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H30, -280.2, -267.6, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -280.2, -279.8, H30, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 31
  // the room-30 side of the shared wall with room 29, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -267.82, -267.80, H30, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H30, H30 + 0.4, -280.2, -267.6, [], M.blackWall);   // ceiling

  // the floor — the inward-folded layers, a live field
  {
    const geo = new THREE.PlaneGeometry(R30.x1 - R30.x0, R30.z1 - R30.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture30, toneMapped: false }));
    m.position.set(R30.cx, 0.006, R30.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // the nested sheets on each side wall — translucent layers folding inward toward a small warm pearl core
  for (const side of [-1, 1]) {
    const bx = side < 0 ? R30.x0 + 0.012 : R30.x1 - 0.012;
    const ry = side < 0 ? PI / 2 : -PI / 2;
    const wx = side < 0 ? R30.x0 + 0.02 : R30.x1 - 0.02;
    const sgn = side < 0 ? 1 : -1;
    // the outermost sheet boundary threads, hair-thin
    for (const [by, bw, bh, mat, col, op] of [
      [0.60, 10.2, 0.016, M.bladeJade, 0x6fbfae, 0.12],
      [2.64, 10.2, 0.016, M.bladeJade, 0x6fbfae, 0.12],
      [1.62, 10.2, 0.011, M.bladePearl, 0xf2e6c8, 0.14],
    ]) {
      planeMesh(G.prop, bw, bh, mat, { pos: [bx, by, R30.cz], rot: [0, ry, 0], rawUv: true });
      planeMesh(G.decal, bw, 0.6, glowRectMaterial(col, op, 0.5, 0.5, 2.0), {
        pos: [wx, by, R30.cz], rot: [0, ry, 0], rawUv: true, order: 2,
      });
    }
    // six nested translucent sheets, each turned a quarter and narrowing toward the centre
    for (const [nz, ny, nw, nh, tilt, col, op] of [
      [0.0, 1.62, 6.4, 3.2, 0.80, 0x4fbf9f, 0.070],
      [0.0, 1.62, 5.2, 2.6, -0.74, 0x9fd3e0, 0.060],
      [0.0, 1.62, 4.2, 2.1, 0.68, 0xf2e2c0, 0.065],
      [0.0, 1.62, 3.2, 1.6, -0.62, 0xf6ead0, 0.075],
      [0.0, 1.62, 2.3, 1.15, 0.55, 0xffdca8, 0.085],
      [0.0, 1.62, 1.5, 0.75, -0.48, 0xffe6bc, 0.10],
    ]) {
      planeMesh(G.decal, nw, nh, glowRectMaterial(col, op, 0.24, 0.28, 1.6), {
        pos: [wx, ny, R30.cz + nz * sgn], rot: [0, ry, tilt * sgn], rawUv: true, order: 2,
      });
    }
    // the creases where the sheets fold — a hair-thin light across the inner sheets
    for (const [ny, nw, tilt] of [
      [1.72, 2.0, 0.55],
      [1.56, 1.2, -0.48],
    ]) {
      planeMesh(G.prop, nw, 0.012, M.bladePearl, {
        pos: [bx, ny, R30.cz], rot: [0, ry, tilt * sgn], rawUv: true,
      });
    }
    // the small node lights of the inner folds, and the warm pearl core at the centre
    for (const [nz, ny, col, op, sz] of [
      [-1.55, 1.30, 0xf4ecd6, 0.24, 0.36],
      [1.50, 1.95, 0xf4ecd6, 0.22, 0.34],
      [0.0, 2.42, 0xe6f2f4, 0.18, 0.30],
      [0.0, 0.86, 0xe6f2f4, 0.16, 0.28],
    ]) {
      planeMesh(G.decal, sz, sz, glowSpotMaterial(col, op, 2.2), {
        pos: [wx, ny, R30.cz + nz * sgn], rot: [0, ry, 0], rawUv: true, order: 3,
      });
    }
    planeMesh(G.decal, 0.62, 0.62, glowSpotMaterial(0xffe8c4, 0.42, 2.4), {
      pos: [wx, 1.62, R30.cz], rot: [0, ry, 0], rawUv: true, order: 3,
    });
  }

  // the condensed centre glow on the floor — warm pearl at the middle, a wider cooler halo around it
  planeMesh(G.decal, 5.2, 5.2, glowRectMaterial(0x7fd4c2, 0.07, 0.5, 0.5, 2.2), { pos: [R30.cx, 0.02, R30.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.3, 2.3, glowRectMaterial(0xffd8a0, 0.10, 0.5, 0.5, 2.2), { pos: [R30.cx, 0.02, R30.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // light on work 30 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R30.cx, 2.0, -279.785], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 30
  ao(-26.4, -267.61, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -273.7, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -273.7, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -279.79, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== XXXVII. ROOM 31 — THE FIRST-BREATH ROOM */
  // North of the inward-folded room: after the light folded into itself the old lattice has gone and a
  // clearer, deeper emptiness is left. At the seam where it folded lies one hair-thin horizontal thread
  // with the warmth of the breath still on it, and from it a faint first breath goes out level as delicate
  // horizontal ripples — one sheet of light, widening and cooling from warm rose-pearl through silver-sky
  // to pale jade, scattering into fine dust at their ends, while the empty dark trembles minutely. The floor
  // is the live field of the thirty-first work; on either side wall the seam sits at eye height as one warm
  // hairline with the level ripples as fainter horizontal bands spreading above and below.
  const R31 = { x0: -32.0, x1: -20.8, z0: -292.0, z1: -279.8, cx: -26.4, cz: -285.9 };
  const H31 = 5.4;

  // threshold through the doorway from room 30's north wall
  addFloor(-23.6, -22.0, -280.2, -279.8, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H31, -292.4, -279.8, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H31, -292.4, -279.8, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -292.4, -292.0, H31, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 32
  // the room-31 side of the shared wall with room 30, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -280.02, -280.00, H31, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H31, H31 + 0.4, -292.4, -279.8, [], M.blackWall);   // ceiling

  // the floor — the first breath's level ripples, a live field
  {
    const geo = new THREE.PlaneGeometry(R31.x1 - R31.x0, R31.z1 - R31.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture31, toneMapped: false }));
    m.position.set(R31.cx, 0.006, R31.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // on each side wall the seam sits at eye height as one warm hairline, with the level ripples as fainter
  // horizontal bands spreading above and below — warm near the thread, cooling to silver-sky and pale jade
  for (const side of [-1, 1]) {
    const bx = side < 0 ? R31.x0 + 0.012 : R31.x1 - 0.012;
    const ry = side < 0 ? PI / 2 : -PI / 2;
    const wx = side < 0 ? R31.x0 + 0.02 : R31.x1 - 0.02;
    // the wide breath lying along the seam
    planeMesh(G.decal, 10.6, 2.4, glowRectMaterial(0x5f9ca6, 0.055, 0.34, 0.42, 1.8), {
      pos: [wx, 1.62, R31.cz], rot: [0, ry, 0], rawUv: true, order: 2,
    });
    planeMesh(G.decal, 6.4, 1.05, glowRectMaterial(0xffcfb0, 0.07, 0.36, 0.46, 1.8), {
      pos: [wx, 1.62, R31.cz], rot: [0, ry, 0], rawUv: true, order: 2,
    });
    // the thread itself — a hairline of warm pearl, brightest at its middle and tapering to nothing at its ends
    planeMesh(G.decal, 7.8, 0.115, glowRectMaterial(0xffe0c8, 0.62, 0.46, 0.46, 1.5), {
      pos: [wx, 1.62, R31.cz], rot: [0, ry, 0], rawUv: true, order: 3,
    });
    planeMesh(G.decal, 7.8, 0.024, glowRectMaterial(0xfff0e2, 0.92, 0.47, 0.42, 1.6), {
      pos: [wx, 1.62, R31.cz], rot: [0, ry, 0], rawUv: true, order: 3,
    });
    // level ripples above and below the seam — thinner and fainter the further they lie
    for (const [dy, bw, bh, col, op] of [
      [0.34, 7.8, 0.050, 0xffd8c0, 0.40],
      [-0.36, 7.6, 0.046, 0xffd6be, 0.34],
      [0.72, 8.4, 0.040, 0xc4e0ee, 0.28],
      [-0.76, 8.2, 0.036, 0xbfe0ec, 0.24],
      [1.14, 9.0, 0.030, 0x9ad6c6, 0.18],
      [-1.20, 8.8, 0.026, 0x9ad6c6, 0.15],
    ]) {
      planeMesh(G.decal, bw, bh * 5.0, glowRectMaterial(col, op * 0.22, 0.42, 0.44, 1.6), {
        pos: [wx, 1.62 + dy, R31.cz], rot: [0, ry, 0], rawUv: true, order: 2,
      });
      planeMesh(G.decal, bw, bh, glowRectMaterial(col, op, 0.42, 0.44, 1.5), {
        pos: [wx, 1.62 + dy, R31.cz], rot: [0, ry, 0], rawUv: true, order: 3,
      });
    }
    // the faint micro shimmer of the empty dark — a few ultra-thin hairlines
    for (const [dy, bw, op] of [
      [0.18, 8.6, 0.06], [-0.20, 8.8, 0.05], [0.54, 9.4, 0.05], [-0.58, 9.2, 0.045],
      [1.56, 9.8, 0.04], [-1.60, 9.6, 0.035],
    ]) {
      planeMesh(G.decal, bw, 0.010, glowRectMaterial(0x74b4c4, op, 0.40, 0.45, 1.4), {
        pos: [wx, 1.62 + dy, R31.cz], rot: [0, ry, 0], rawUv: true, order: 3,
      });
    }
  }

  // the seam's faint warmth on the floor at the room's middle
  planeMesh(G.decal, 5.6, 1.5, glowRectMaterial(0xffd6ba, 0.09, 0.5, 0.5, 2.0), { pos: [R31.cx, 0.02, R31.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 3.0, 0.5, glowRectMaterial(0xffe2cc, 0.12, 0.5, 0.5, 2.0), { pos: [R31.cx, 0.02, R31.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // light on work 31 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R31.cx, 2.0, -291.985], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 31
  ao(-26.4, -279.81, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -285.9, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -285.9, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -291.99, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== XXXVIII. ROOM 32 — THE BREATH-TOUCHED ROOM */
  // North of the first-breath room: the first breath has spread out into the dark and touched the very fine grain
  // that lay hidden there. Where it has reached, the grain wakes in a shallow light — warm rose-pearl at the centre,
  // cooling through silver-sky to pale jade — and level rhythms lie over one another: the ripples from the fold, a
  // slow swell and two fine rhythms slipping out of step. The floor is the live field of the thirty-second work; on
  // either side wall the awakened grain sits at eye height as many hair-thin level lines over the breath's wide band.
  const R32 = { x0: -32.0, x1: -20.8, z0: -304.2, z1: -292.0, cx: -26.4, cz: -298.1 };
  const H32 = 5.4;

  // threshold through the doorway from room 31's north wall
  addFloor(-23.6, -22.0, -292.4, -292.0, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H32, -304.6, -292.0, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H32, -304.6, -292.0, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -304.6, -304.2, H32, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 33
  // the room-32 side of the shared wall with room 31, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -292.02, -292.00, H32, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H32, H32 + 0.4, -304.6, -292.0, [], M.blackWall);   // ceiling

  // the floor — the grain touched by breath, a live field
  {
    const geo = new THREE.PlaneGeometry(R32.x1 - R32.x0, R32.z1 - R32.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture32, toneMapped: false }));
    m.position.set(R32.cx, 0.006, R32.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // on each side wall the grain sits at eye height: the breath's wide band behind many hair-thin level lines —
  // warm near the middle, cooling to silver-sky and pale jade outward, thinner and fainter the further they lie
  for (const side of [-1, 1]) {
    const bx = side < 0 ? R32.x0 + 0.012 : R32.x1 - 0.012;
    const ry = side < 0 ? PI / 2 : -PI / 2;
    const wx = side < 0 ? R32.x0 + 0.02 : R32.x1 - 0.02;
    // the wide breath lying along the grain
    planeMesh(G.decal, 10.6, 2.7, glowRectMaterial(0x6a9ea6, 0.055, 0.34, 0.42, 1.8), {
      pos: [wx, 1.62, R32.cz], rot: [0, ry, 0], rawUv: true, order: 2,
    });
    planeMesh(G.decal, 6.4, 1.15, glowRectMaterial(0xffcfb0, 0.06, 0.36, 0.46, 1.8), {
      pos: [wx, 1.62, R32.cz], rot: [0, ry, 0], rawUv: true, order: 2,
    });
    // the thread of the fold, still warm but quieter than in the thirty-first
    planeMesh(G.decal, 7.6, 0.10, glowRectMaterial(0xffe0c8, 0.40, 0.46, 0.46, 1.5), {
      pos: [wx, 1.62, R32.cz], rot: [0, ry, 0], rawUv: true, order: 3,
    });
    planeMesh(G.decal, 7.6, 0.022, glowRectMaterial(0xfff0e2, 0.62, 0.47, 0.42, 1.6), {
      pos: [wx, 1.62, R32.cz], rot: [0, ry, 0], rawUv: true, order: 3,
    });
    // the level rhythms above and below — thinner and fainter the further they lie
    for (const [dy, bw, bh, col, op] of [
      [0.30, 8.0, 0.034, 0xffd8c4, 0.34],
      [-0.32, 7.8, 0.032, 0xffd6c2, 0.30],
      [0.62, 8.6, 0.028, 0xd8e4ee, 0.26],
      [-0.66, 8.4, 0.026, 0xd0e2ee, 0.22],
      [0.95, 9.0, 0.022, 0xc0e2e6, 0.20],
      [-1.00, 8.8, 0.022, 0xb8e2e0, 0.17],
      [1.30, 9.4, 0.018, 0x9ad6c6, 0.14],
      [-1.36, 9.2, 0.018, 0x9ad6c6, 0.12],
      [1.66, 9.8, 0.014, 0x8fd0c0, 0.10],
      [-1.72, 9.6, 0.014, 0x8fd0c0, 0.085],
    ]) {
      planeMesh(G.decal, bw, bh * 5.0, glowRectMaterial(col, op * 0.22, 0.42, 0.44, 1.6), {
        pos: [wx, 1.62 + dy, R32.cz], rot: [0, ry, 0], rawUv: true, order: 2,
      });
      planeMesh(G.decal, bw, bh, glowRectMaterial(col, op, 0.42, 0.44, 1.5), {
        pos: [wx, 1.62 + dy, R32.cz], rot: [0, ry, 0], rawUv: true, order: 3,
      });
    }
    // the fine grain of the empty dark — many ultra-thin hairlines
    for (const [dy, bw, op] of [
      [0.14, 8.8, 0.05], [-0.18, 9.0, 0.045], [0.46, 9.2, 0.045], [-0.50, 9.0, 0.04],
      [0.78, 9.6, 0.035], [-0.84, 9.4, 0.032], [1.12, 9.8, 0.03], [-1.18, 9.6, 0.028],
      [1.48, 10.0, 0.024], [-1.54, 9.8, 0.022], [1.86, 10.2, 0.02], [-1.92, 10.0, 0.018],
    ]) {
      planeMesh(G.decal, bw, 0.013, glowRectMaterial(0x86c4c8, op, 0.40, 0.45, 1.4), {
        pos: [wx, 1.62 + dy, R32.cz], rot: [0, ry, 0], rawUv: true, order: 3,
      });
    }
  }

  // the breath's faint warmth on the floor at the room's middle
  planeMesh(G.decal, 5.8, 1.6, glowRectMaterial(0xffd6ba, 0.08, 0.5, 0.5, 2.0), { pos: [R32.cx, 0.02, R32.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 3.2, 0.6, glowRectMaterial(0xffe2cc, 0.10, 0.5, 0.5, 2.0), { pos: [R32.cx, 0.02, R32.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // light on work 32 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R32.cx, 2.0, -304.185], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 32
  ao(-26.4, -292.01, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -298.1, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -298.1, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -304.01, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== XXXIX. ROOM 33 — THE BREATH-BECAME-COLOUR ROOM */
  // North of the breath-touched room: the breath that until now had been only light soaks into the paper and
  // becomes pigment. A deep sea of indigo covers the sheet — thin and pale above, where the grain of the paper
  // shows, sinking to near-black blue below — and only where the breath passed does a thin path of bare paper
  // lie open, ringed by hair-fine waterlines, with two drops of pigment left like small islands. Where the wave
  // arrived, the moment it reached hardens into the sediment pattern of the pigment — concentric rings around
  // each drop, rings slipping past one another where two waves meet — and along the edge of the breath's path a
  // thin warmth of burnt sienna remains. The floor is the same sea, quietly alive: the arrival contours drift
  // slowly outward again, the path of paper breathes with a soft bloom, and dust glints on the pale margins. On
  // either side wall the sea sits at eye height as the deep indigo band, the pale path of paper through its
  // middle and the sienna warmth along the path's edge.
  const R33 = { x0: -32.0, x1: -20.8, z0: -316.4, z1: -304.2, cx: -26.4, cz: -310.3 };
  const H33 = 5.4;

  // threshold through the doorway from room 32's north wall
  addFloor(-23.6, -22.0, -304.6, -304.2, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H33, -316.8, -304.2, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H33, -316.8, -304.2, M.blackWall);                // east
  box(G.shell, -32.4, -20.4, 0, H33, -316.8, -316.4, M.blackWall);                // north — the plate wall
  // the room-33 side of the shared wall with room 32, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -304.22, -304.20, H33, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H33, H33 + 0.4, -316.8, -304.2, [], M.blackWall);   // ceiling

  // the floor — the sea of pigment, a live field
  {
    const geo = new THREE.PlaneGeometry(R33.x1 - R33.x0, R33.z1 - R33.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture33, toneMapped: false }));
    m.position.set(R33.cx, 0.006, R33.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // on each side wall the sea sits at eye height: deep indigo over and under the pale path of bare paper,
  // with the fine waterlines ringing the path and the sienna warmth left at its edge
  for (const side of [-1, 1]) {
    const ry = side < 0 ? PI / 2 : -PI / 2;
    const wx = side < 0 ? R33.x0 + 0.02 : R33.x1 - 0.02;
    // the deep sea — wide indigo, a little brighter toward the middle band
    planeMesh(G.decal, 10.6, 2.9, glowRectMaterial(0x1b3478, 0.30, 0.34, 0.42, 1.8), {
      pos: [wx, 1.62, R33.cz], rot: [0, ry, 0], rawUv: true, order: 2,
    });
    planeMesh(G.decal, 6.6, 1.7, glowRectMaterial(0x2e56a8, 0.16, 0.38, 0.46, 1.8), {
      pos: [wx, 1.62, R33.cz], rot: [0, ry, 0], rawUv: true, order: 2,
    });
    // the path of bare paper — a hairline of paper light, widest at the middle and tapering at both ends
    planeMesh(G.decal, 7.8, 0.22, glowRectMaterial(0xf4efe2, 0.20, 0.46, 0.46, 1.5), {
      pos: [wx, 1.62, R33.cz], rot: [0, ry, 0], rawUv: true, order: 3,
    });
    planeMesh(G.decal, 7.8, 0.085, glowRectMaterial(0xf8f4ea, 0.62, 0.47, 0.44, 1.5), {
      pos: [wx, 1.62, R33.cz], rot: [0, ry, 0], rawUv: true, order: 3,
    });
    planeMesh(G.decal, 7.8, 0.024, glowRectMaterial(0xfffaf0, 0.86, 0.47, 0.42, 1.6), {
      pos: [wx, 1.62, R33.cz], rot: [0, ry, 0], rawUv: true, order: 3,
    });
    // the sienna warmth left at the water's edge, above and below the path
    for (const dy of [0.085, -0.085]) {
      planeMesh(G.decal, 7.6, 0.05, glowRectMaterial(0xd28a58, 0.22, 0.44, 0.46, 1.5), {
        pos: [wx, 1.62 + dy, R33.cz], rot: [0, ry, 0], rawUv: true, order: 3,
      });
      planeMesh(G.decal, 7.6, 0.018, glowRectMaterial(0xe8a070, 0.34, 0.46, 0.44, 1.5), {
        pos: [wx, 1.62 + dy, R33.cz], rot: [0, ry, 0], rawUv: true, order: 3,
      });
    }
    // the waterlines ringing the path — hair-fine level lines, paler near the path, fading into the sea
    for (const [dy, bw, bh, col, op] of [
      [0.20, 7.4, 0.026, 0xd6e4f6, 0.34],
      [-0.21, 7.3, 0.024, 0xcfe0f4, 0.30],
      [0.40, 7.8, 0.020, 0xbcd6f2, 0.24],
      [-0.42, 7.6, 0.020, 0xb4d0f0, 0.22],
      [0.64, 8.2, 0.016, 0x9cc2ec, 0.18],
      [-0.68, 8.0, 0.016, 0x94bce8, 0.16],
      [0.92, 8.8, 0.014, 0x7eacea, 0.13],
      [-0.96, 8.6, 0.012, 0x78a8e6, 0.11],
      [1.22, 9.4, 0.010, 0x6a9ce0, 0.09],
      [-1.28, 9.2, 0.010, 0x6a9ce0, 0.08],
    ]) {
      planeMesh(G.decal, bw, bh * 5.0, glowRectMaterial(col, op * 0.22, 0.42, 0.44, 1.6), {
        pos: [wx, 1.62 + dy, R33.cz], rot: [0, ry, 0], rawUv: true, order: 2,
      });
      planeMesh(G.decal, bw, bh, glowRectMaterial(col, op, 0.42, 0.44, 1.5), {
        pos: [wx, 1.62 + dy, R33.cz], rot: [0, ry, 0], rawUv: true, order: 3,
      });
    }
  }

  // the pale path's faint warmth on the floor at the room's middle
  planeMesh(G.decal, 6.0, 1.6, glowRectMaterial(0xf2ecdc, 0.10, 0.5, 0.5, 2.0), { pos: [R33.cx, 0.02, R33.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 3.2, 0.5, glowRectMaterial(0xfbf6ea, 0.12, 0.5, 0.5, 2.0), { pos: [R33.cx, 0.02, R33.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // light on work 33 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R33.cx, 2.0, -316.385], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 33
  ao(-26.4, -304.21, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -310.3, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -310.3, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -316.39, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== XL. ROOM 34 — THE COLOUR-TURN ROOM */
  // North of the breath-became-colour room: after the pigment settled into the paper, one turn of that same
  // pigment while it was still adrift in water. On a dark indigo ground, two arms of a swirl turn against each
  // other while round rings push outward from the centre; where a ring meets an arm the pigment gathers into a
  // bright crescent, and only the hottest core turns to warm gold. The floor is the live turning of the
  // thirty-fourth work — the last frame is the first, so the turn has neither seam nor end. On either side wall
  // the turn sits at eye height as the dark ground, the azure and porcelain arcs and the warm gold at their
  // heart.
  const R34 = { x0: -32.0, x1: -20.8, z0: -328.6, z1: -316.4, cx: -26.4, cz: -322.5 };
  const H34 = 5.4;

  // threshold through the doorway from room 33's north wall
  addFloor(-23.6, -22.0, -316.8, -316.4, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H34, -329.0, -316.4, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H34, -329.0, -316.4, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -329.0, -328.6, H34, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 35
  // the room-34 side of the shared wall with room 33, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -316.42, -316.40, H34, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H34, H34 + 0.4, -329.0, -316.4, [], M.blackWall);   // ceiling

  // the floor — the colour turning, a live field
  {
    const geo = new THREE.PlaneGeometry(R34.x1 - R34.x0, R34.z1 - R34.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture34, toneMapped: false }));
    m.position.set(R34.cx, 0.006, R34.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // on each side wall the turn sits at eye height: the dark indigo ground, the azure and porcelain arcs that
  // turn around the centre, the rings above and below them, and the warm gold only at the heart
  for (const side of [-1, 1]) {
    const ry = side < 0 ? PI / 2 : -PI / 2;
    const wx = side < 0 ? R34.x0 + 0.02 : R34.x1 - 0.02;
    // the dark indigo ground
    planeMesh(G.decal, 10.6, 3.0, glowRectMaterial(0x162b6a, 0.34, 0.34, 0.42, 1.8), {
      pos: [wx, 1.62, R34.cz], rot: [0, ry, 0], rawUv: true, order: 2,
    });
    // the arms — ultramarine and azure bands curving either side of the heart
    planeMesh(G.decal, 8.6, 1.7, glowRectMaterial(0x2c55a6, 0.22, 0.40, 0.46, 1.8), {
      pos: [wx, 1.62, R34.cz], rot: [0, ry, 0], rawUv: true, order: 2,
    });
    planeMesh(G.decal, 6.0, 0.9, glowRectMaterial(0x4f86c8, 0.26, 0.42, 0.46, 1.6), {
      pos: [wx, 1.62, R34.cz], rot: [0, ry, 0], rawUv: true, order: 3,
    });
    planeMesh(G.decal, 3.6, 0.42, glowRectMaterial(0xb4cdea, 0.40, 0.44, 0.46, 1.6), {
      pos: [wx, 1.62, R34.cz], rot: [0, ry, 0], rawUv: true, order: 3,
    });
    // the gold only at the heart
    planeMesh(G.decal, 1.9, 0.16, glowRectMaterial(0xffdca6, 0.50, 0.44, 0.44, 1.5), {
      pos: [wx, 1.62, R34.cz], rot: [0, ry, 0], rawUv: true, order: 3,
    });
    planeMesh(G.decal, 1.1, 0.05, glowRectMaterial(0xfff0c8, 0.88, 0.46, 0.42, 1.6), {
      pos: [wx, 1.62, R34.cz], rot: [0, ry, 0], rawUv: true, order: 3,
    });
    // the rings pushed out from the heart — azure and pale porcelain lines, fading into the dark
    for (const [dy, bw, bh, col, op] of [
      [0.32, 4.6, 0.030, 0x8fbce8, 0.34],
      [-0.33, 4.5, 0.028, 0x86b6e6, 0.30],
      [0.62, 5.8, 0.022, 0x6ea4dc, 0.24],
      [-0.64, 5.6, 0.022, 0x6a9fda, 0.22],
      [0.94, 7.0, 0.016, 0x4f86c8, 0.18],
      [-0.97, 6.8, 0.016, 0x4a82c4, 0.16],
      [1.26, 8.0, 0.012, 0x3a6cb4, 0.13],
      [-1.30, 7.8, 0.012, 0x3860ac, 0.11],
    ]) {
      planeMesh(G.decal, bw, bh * 5.0, glowRectMaterial(col, op * 0.22, 0.42, 0.44, 1.6), {
        pos: [wx, 1.62 + dy, R34.cz], rot: [0, ry, 0], rawUv: true, order: 2,
      });
      planeMesh(G.decal, bw, bh, glowRectMaterial(col, op, 0.42, 0.44, 1.5), {
        pos: [wx, 1.62 + dy, R34.cz], rot: [0, ry, 0], rawUv: true, order: 3,
      });
    }
  }

  // the warm heart's faint glow on the floor at the room's middle
  planeMesh(G.decal, 3.6, 1.4, glowRectMaterial(0xffd8a0, 0.10, 0.5, 0.5, 2.0), { pos: [R34.cx, 0.02, R34.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 1.8, 0.5, glowRectMaterial(0xffe6bc, 0.12, 0.5, 0.5, 2.0), { pos: [R34.cx, 0.02, R34.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // light on work 34 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R34.cx, 2.0, -328.585], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 34
  ao(-26.4, -316.41, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -322.5, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -322.5, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -328.59, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== XLI. ROOM 35 — THE POOLED-BREATH ROOM */
  // North of the colour-turn room: after the first breath left the fold it did not vanish into the dark — it
  // settled into the lowest hollow, where the horizontal currents slow down and overlap. Pale level bands of
  // mist lie across a dark slate ground, a hair-fine red thread stays taut across the middle — not a border
  // that separates but a quiet witness to what pooled below — and above it the higher mist thins into the
  // dark. The floor is the same field, quietly alive; on either side wall the pooled bands sit at eye height,
  // the red thread between them.
  const R35 = { x0: -32.0, x1: -20.8, z0: -340.8, z1: -328.6, cx: -26.4, cz: -334.7 };
  const H35 = 5.4;

  // threshold through the doorway from room 34's north wall
  addFloor(-23.6, -22.0, -329.0, -328.6, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H35, -341.2, -328.6, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H35, -341.2, -328.6, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -341.2, -340.8, H35, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 36
  // the room-35 side of the shared wall with room 34, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -328.62, -328.60, H35, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H35, H35 + 0.4, -341.2, -328.6, [], M.blackWall);   // ceiling

  // the floor — the live field of work 35
  {
    const geo = new THREE.PlaneGeometry(R35.x1 - R35.x0, R35.z1 - R35.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture35, toneMapped: false }));
    m.position.set(R35.cx, 0.006, R35.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  for (const side of [-1, 1]) {
    const ry = side < 0 ? PI / 2 : -PI / 2;
    const wx = side < 0 ? R35.x0 + 0.02 : R35.x1 - 0.02;
    // the dark slate of the low hollow
    planeMesh(G.decal, 10.6, 3.0, glowRectMaterial(0x1a2028, 0.30, 0.34, 0.42, 1.8), { pos: [wx, 1.62, R35.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    // the pooled breath — two wide horizontal bands of pale mist, the lower one fuller
    planeMesh(G.decal, 8.8, 0.62, glowRectMaterial(0x4a5a70, 0.24, 0.42, 0.46, 1.6), { pos: [wx, 1.90, R35.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    planeMesh(G.decal, 7.6, 0.24, glowRectMaterial(0x7c8ea6, 0.20, 0.44, 0.46, 1.6), { pos: [wx, 1.90, R35.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    planeMesh(G.decal, 9.2, 0.80, glowRectMaterial(0x566680, 0.26, 0.42, 0.46, 1.6), { pos: [wx, 1.44, R35.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    planeMesh(G.decal, 8.0, 0.28, glowRectMaterial(0x8e9fb6, 0.22, 0.44, 0.46, 1.6), { pos: [wx, 1.44, R35.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    // the red thread across the middle — not a border, a quiet witness
    planeMesh(G.decal, 8.6, 0.06, glowRectMaterial(0xc0392e, 0.16, 0.44, 0.46, 1.5), { pos: [wx, 1.66, R35.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    planeMesh(G.decal, 8.6, 0.018, glowRectMaterial(0xe05a48, 0.60, 0.44, 0.44, 1.5), { pos: [wx, 1.66, R35.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    // the higher and lower mist, thinning into the dark
    for (const [dy, bw, bh, col, op] of [
      [0.44, 6.8, 0.018, 0x5f7088, 0.22],
      [0.76, 7.6, 0.014, 0x4e5e74, 0.16],
      [1.10, 8.2, 0.012, 0x40506a, 0.12],
      [-0.50, 7.0, 0.020, 0x5a6a82, 0.20],
      [-0.84, 7.8, 0.016, 0x4a5a72, 0.15],
      [-1.18, 8.4, 0.012, 0x3e4e66, 0.11],
    ]) {
      planeMesh(G.decal, bw, bh * 4.0, glowRectMaterial(col, op * 0.3, 0.42, 0.44, 1.6), { pos: [wx, 1.66 + dy, R35.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
      planeMesh(G.decal, bw, bh, glowRectMaterial(col, op, 0.42, 0.44, 1.5), { pos: [wx, 1.66 + dy, R35.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    }
  }

  // the pooled breath's faint light on the floor at the room's middle
  planeMesh(G.decal, 9.6, 1.8, glowRectMaterial(0x3e4d62, 0.10, 0.5, 0.5, 2.0), { pos: [R35.cx, 0.02, R35.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 10.2, 0.035, glowRectMaterial(0xd24a38, 0.40, 0.5, 0.5, 1.6), { pos: [R35.cx, 0.022, R35.cz - 0.1], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // light on work 35 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R35.cx, 2.0, -340.785], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 35
  ao(-26.4, -328.61, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -334.7, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -334.7, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -340.81, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== XLII. ROOM 36 — THE NIGHT-LINE ROOM */
  // North of the pooled-breath room: the night that the first breath settled into. Concentric echoes measure
  // the stillness like ripples on an unseen surface, and across them a single pale diagonal line passes from
  // upper left to lower right without breaking a single ring — two orders of time sharing the same dark
  // paper. The floor is the same field, quietly alive; on either side wall the rings cross as level echoes
  // and one pale line tilts across them.
  const R36 = { x0: -32.0, x1: -20.8, z0: -353.0, z1: -340.8, cx: -26.4, cz: -346.9 };
  const H36 = 5.4;

  // threshold through the doorway from room 35's north wall
  addFloor(-23.6, -22.0, -341.2, -340.8, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H36, -353.4, -340.8, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H36, -353.4, -340.8, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -353.4, -353.0, H36, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 37
  // the room-36 side of the shared wall with room 35, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -340.82, -340.80, H36, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H36, H36 + 0.4, -353.4, -340.8, [], M.blackWall);   // ceiling

  // the floor — the live field of work 36
  {
    const geo = new THREE.PlaneGeometry(R36.x1 - R36.x0, R36.z1 - R36.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture36, toneMapped: false }));
    m.position.set(R36.cx, 0.006, R36.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  for (const side of [-1, 1]) {
    const ry = side < 0 ? PI / 2 : -PI / 2;
    const wx = side < 0 ? R36.x0 + 0.02 : R36.x1 - 0.02;
    // the night — near-black navy
    planeMesh(G.decal, 10.6, 3.0, glowRectMaterial(0x0e1420, 0.34, 0.34, 0.42, 1.8), { pos: [wx, 1.62, R36.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    // the concentric echoes, level where the rings cross the wall
    for (const [dy, bw, col, op] of [
      [0.16, 3.0, 0x4c5c78, 0.28], [-0.16, 3.0, 0x4c5c78, 0.28],
      [0.34, 3.8, 0x3e4e6a, 0.22], [-0.34, 3.8, 0x3e4e6a, 0.22],
      [0.56, 4.6, 0x34435e, 0.18], [-0.56, 4.6, 0x34435e, 0.18],
      [0.82, 5.4, 0x2c3a54, 0.14], [-0.82, 5.4, 0x2c3a54, 0.14],
      [1.10, 6.2, 0x26324a, 0.11], [-1.10, 6.2, 0x26324a, 0.11],
      [1.40, 7.0, 0x212c42, 0.08], [-1.40, 7.0, 0x212c42, 0.08],
    ]) {
      planeMesh(G.decal, bw, 0.024, glowRectMaterial(col, op, 0.42, 0.44, 1.5), { pos: [wx, 1.62 + dy, R36.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    }
    // the single line that crossed the night — one pale diagonal, unbroken
    planeMesh(G.decal, 9.4, 0.09, glowRectMaterial(0xd8cfb4, 0.14, 0.44, 0.46, 1.5), { pos: [wx, 1.62, R36.cz], rot: [0, ry, -0.36], rawUv: true, order: 3 });
    planeMesh(G.decal, 9.4, 0.030, glowRectMaterial(0xe8dcc0, 0.52, 0.44, 0.44, 1.5), { pos: [wx, 1.62, R36.cz], rot: [0, ry, -0.36], rawUv: true, order: 3 });
    // a single still centre where the line passes the rings
    planeMesh(G.decal, 1.1, 1.1, glowSpotMaterial(0xd8cfb4, 0.10, 1.8), { pos: [wx, 1.62, R36.cz - 0.85], rot: [0, ry, 0], rawUv: true, order: 3 });
  }

  // the rings' dim centre on the floor and the crossing line's faint echo
  planeMesh(G.decal, 5.0, 5.0, glowSpotMaterial(0x4a5a78, 0.10, 1.8), { pos: [R36.cx, 0.02, R36.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 13.0, 0.04, glowRectMaterial(0xd8cfb4, 0.16, 0.5, 0.5, 1.6), { pos: [R36.cx, 0.022, R36.cz], rot: [-PI / 2, 0, 0.62], rawUv: true, order: 3 });

  // light on work 36 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R36.cx, 2.0, -352.985], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 36
  ao(-26.4, -340.81, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -346.9, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -346.9, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -353.01, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== XLIII. ROOM 37 — THE DENSITY-OF-SILENCE ROOM */
  // North of the night-line room: the paper comes back pale, and on it dark sediment gathers where no sound
  // was made. Around the heaviest pools a faint vermilion waterline remembers the exact contour where the
  // weight stopped moving — silence here is not emptiness but what remains after everything loud has
  // evaporated. The floor is the same field, quietly alive; on either side wall the pale paper sits at eye
  // height with the vermilion waterlines and the dark pools.
  const R37 = { x0: -32.0, x1: -20.8, z0: -365.2, z1: -353.0, cx: -26.4, cz: -359.1 };
  const H37 = 5.4;

  // threshold through the doorway from room 36's north wall
  addFloor(-23.6, -22.0, -353.4, -353.0, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H37, -365.6, -353.0, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H37, -365.6, -353.0, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -365.6, -365.2, H37, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 38
  // the room-37 side of the shared wall with room 36, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -353.02, -353.00, H37, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H37, H37 + 0.4, -365.6, -353.0, [], M.blackWall);   // ceiling

  // the floor — the live field of work 37
  {
    const geo = new THREE.PlaneGeometry(R37.x1 - R37.x0, R37.z1 - R37.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture37, toneMapped: false }));
    m.position.set(R37.cx, 0.006, R37.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  for (const side of [-1, 1]) {
    const ry = side < 0 ? PI / 2 : -PI / 2;
    const wx = side < 0 ? R37.x0 + 0.02 : R37.x1 - 0.02;
    // the pale paper ground — a soft wash, dimmer than the plate so the room stays low
    planeMesh(G.decal, 10.6, 3.0, glowRectMaterial(0xcdc7c1, 0.16, 0.36, 0.44, 1.8), { pos: [wx, 1.62, R37.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    planeMesh(G.decal, 7.0, 1.5, glowRectMaterial(0xd8d2cb, 0.10, 0.42, 0.46, 1.8), { pos: [wx, 1.62, R37.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    // the pools where no sound was made — soft dark sediment left in the paper
    for (const [dz, dy, bw, bh] of [[-2.3, 0.18, 1.9, 1.1], [0.5, -0.22, 2.1, 1.2], [2.5, 0.30, 1.6, 0.9], [-0.8, -0.86, 1.5, 0.6]]) {
      planeMesh(G.decal, bw, bh, glowSpotMaterial(0x2c2825, 0.30, 1.6), { pos: [wx, 1.62 + dy, R37.cz + dz], rot: [0, ry, 0], rawUv: true, order: 3 });
    }
    // the vermilion waterline round the heaviest pools — where weight stopped moving
    for (const [dz, dy, bw, col, op] of [
      [-2.3, 0.72, 1.7, 0xc4472f, 0.34], [-2.3, -0.36, 1.6, 0xc4472f, 0.28],
      [0.5, 0.40, 1.9, 0xc4472f, 0.36], [0.5, -0.86, 1.8, 0xbc412d, 0.30],
      [2.5, 0.78, 1.4, 0xb83f2c, 0.24], [2.5, -0.18, 1.3, 0xb83f2c, 0.22],
    ]) {
      planeMesh(G.decal, bw, 0.05, glowRectMaterial(col, op, 0.44, 0.46, 1.5), { pos: [wx, 1.62 + dy, R37.cz + dz], rot: [0, ry, 0], rawUv: true, order: 3 });
      planeMesh(G.decal, bw * 0.9, 0.018, glowRectMaterial(col, op * 0.7, 0.44, 0.44, 1.5), { pos: [wx, 1.62 + dy, R37.cz + dz], rot: [0, ry, 0], rawUv: true, order: 3 });
    }
  }

  // the pale paper's faint warmth on the floor at the room's middle
  planeMesh(G.decal, 6.0, 1.8, glowRectMaterial(0xd2cbc0, 0.10, 0.5, 0.5, 2.0), { pos: [R37.cx, 0.02, R37.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.2, 1.2, glowSpotMaterial(0xc4472f, 0.08, 1.6), { pos: [R37.cx, 0.022, R37.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // light on work 37 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R37.cx, 2.0, -365.185], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 37
  ao(-26.4, -353.01, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -359.1, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -359.1, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -365.21, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== XLIV. ROOM 38 — THE TWO-WAVES ROOM */
  // North of the density-of-silence room: two separate ripples travel across the dark from opposite origins.
  // Neither erases the other — where their crests and troughs cross, a quiet lattice of bright nodes surfaces
  // briefly before returning to water. The floor is the same field, quietly alive; on either side wall the
  // two ring centres sit at eye height and the level lines of both families cross between them.
  const R38 = { x0: -32.0, x1: -20.8, z0: -377.4, z1: -365.2, cx: -26.4, cz: -371.3 };
  const H38 = 5.4;

  // threshold through the doorway from room 37's north wall
  addFloor(-23.6, -22.0, -365.6, -365.2, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H38, -377.8, -365.2, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H38, -377.8, -365.2, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -377.8, -377.4, H38, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 39
  // the room-38 side of the shared wall with room 37, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -365.22, -365.20, H38, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H38, H38 + 0.4, -377.8, -365.2, [], M.blackWall);   // ceiling

  // the floor — the live field of work 38
  {
    const geo = new THREE.PlaneGeometry(R38.x1 - R38.x0, R38.z1 - R38.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture38, toneMapped: false }));
    m.position.set(R38.cx, 0.006, R38.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  for (const side of [-1, 1]) {
    const ry = side < 0 ? PI / 2 : -PI / 2;
    const wx = side < 0 ? R38.x0 + 0.02 : R38.x1 - 0.02;
    // the dark teal water
    planeMesh(G.decal, 10.6, 3.0, glowRectMaterial(0x16232a, 0.34, 0.34, 0.42, 1.8), { pos: [wx, 1.62, R38.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    // the two origins, each a still centre with its own rings
    for (const [dz, col] of [[-1.7, 0x8fb8b8], [1.7, 0x6fa0a4]]) {
      planeMesh(G.decal, 1.7, 1.7, glowSpotMaterial(col, 0.20, 1.8), { pos: [wx, 1.62, R38.cz + dz], rot: [0, ry, 0], rawUv: true, order: 3 });
      planeMesh(G.decal, 0.5, 0.5, glowSpotMaterial(col, 0.30, 1.6), { pos: [wx, 1.62, R38.cz + dz], rot: [0, ry, 0], rawUv: true, order: 3 });
    }
    // the level lines of the two families crossing
    for (const [dy, bw, col, op] of [
      [0.14, 5.6, 0xa6c8c6, 0.26], [-0.15, 5.4, 0x9ac0c0, 0.24],
      [0.38, 6.8, 0x7fa8a8, 0.20], [-0.40, 6.6, 0x78a2a4, 0.18],
      [0.68, 8.0, 0x5e8a8e, 0.15], [-0.71, 7.8, 0x5a8588, 0.14],
      [1.02, 8.8, 0x487476, 0.11], [-1.06, 8.6, 0x446f72, 0.10],
    ]) {
      planeMesh(G.decal, bw, 0.028, glowRectMaterial(col, op, 0.42, 0.44, 1.5), { pos: [wx, 1.62 + dy, R38.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    }
    // where the two crests cross — a brief diamond lattice of light
    for (const tilt of [0.62, -0.62]) {
      planeMesh(G.decal, 7.4, 0.05, glowRectMaterial(0xb4d4d0, 0.13, 0.42, 0.44, 1.5), { pos: [wx, 1.62, R38.cz], rot: [0, ry, tilt], rawUv: true, order: 3 });
    }
  }

  // the two origins' faint light on the floor at the room's middle
  planeMesh(G.decal, 4.2, 2.2, glowRectMaterial(0x6fa0a4, 0.08, 0.5, 0.5, 2.0), { pos: [R38.cx, 0.02, R38.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 1.2, 1.2, glowSpotMaterial(0xb4d4d0, 0.12, 1.8), { pos: [R38.cx, 0.022, R38.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // light on work 38 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R38.cx, 2.0, -377.385], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 38
  ao(-26.4, -365.21, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -371.3, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -371.3, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -377.41, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== XLV. ROOM 39 — THE TEMPERATURE-BEFORE-THE-FOLD ROOM */
  // North of the two-waves room: before anything cooled or folded inward, a warm horizon held its layered
  // strata together in quiet tension. The glow is not a light source from outside but the memory of heat
  // still lingering inside the paper. The floor is the same field, quietly alive; on either side wall the
  // warm horizon sits at eye height with the strata lines above and below it.
  const R39 = { x0: -32.0, x1: -20.8, z0: -389.6, z1: -377.4, cx: -26.4, cz: -383.5 };
  const H39 = 5.4;

  // threshold through the doorway from room 38's north wall
  addFloor(-23.6, -22.0, -377.8, -377.4, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H39, -390.0, -377.4, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H39, -390.0, -377.4, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -390.0, -389.6, H39, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 40
  // the room-39 side of the shared wall with room 38, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -377.42, -377.40, H39, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H39, H39 + 0.4, -390.0, -377.4, [], M.blackWall);   // ceiling

  // the floor — the live field of work 39
  {
    const geo = new THREE.PlaneGeometry(R39.x1 - R39.x0, R39.z1 - R39.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture39, toneMapped: false }));
    m.position.set(R39.cx, 0.006, R39.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  for (const side of [-1, 1]) {
    const ry = side < 0 ? PI / 2 : -PI / 2;
    const wx = side < 0 ? R39.x0 + 0.02 : R39.x1 - 0.02;
    // the dark warm brown of the unlit paper
    planeMesh(G.decal, 10.6, 3.0, glowRectMaterial(0x1c1210, 0.34, 0.34, 0.42, 1.8), { pos: [wx, 1.62, R39.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    // the warm horizon, bright at its centre and cooling to the sides
    planeMesh(G.decal, 9.6, 1.15, glowRectMaterial(0xc2703f, 0.26, 0.42, 0.46, 1.6), { pos: [wx, 1.62, R39.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    planeMesh(G.decal, 8.2, 0.54, glowRectMaterial(0xe89458, 0.26, 0.42, 0.46, 1.6), { pos: [wx, 1.62, R39.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    planeMesh(G.decal, 6.0, 0.16, glowRectMaterial(0xffcf9c, 0.36, 0.44, 0.44, 1.5), { pos: [wx, 1.62, R39.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    // the strata lines — level layers held together by the horizon's tension
    for (const [dy, bw, col, op] of [
      [0.70, 8.6, 0x9a5c3c, 0.22], [-0.72, 8.4, 0x8f5436, 0.20],
      [1.02, 9.2, 0x7a4630, 0.16], [-1.04, 9.0, 0x73422e, 0.15],
      [1.34, 9.6, 0x5c3526, 0.12], [-1.36, 9.4, 0x563124, 0.11],
    ]) {
      planeMesh(G.decal, bw, 0.026, glowRectMaterial(col, op, 0.42, 0.44, 1.5), { pos: [wx, 1.62 + dy, R39.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    }
  }

  // the warm horizon's faint glow on the floor at the room's middle
  planeMesh(G.decal, 9.0, 1.6, glowRectMaterial(0xe89458, 0.09, 0.5, 0.5, 2.0), { pos: [R39.cx, 0.02, R39.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 4.2, 0.5, glowRectMaterial(0xffcf9c, 0.10, 0.5, 0.5, 2.0), { pos: [R39.cx, 0.022, R39.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // light on work 39 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R39.cx, 2.0, -389.585], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 39
  ao(-26.4, -377.41, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -383.5, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -383.5, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -389.61, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== XLVI. ROOM 40 — THE LIGHT-RESTED-STRATA ROOM */
  // North of the temperature room: slow currents bend and fold across the dark field until they settle into
  // geological strata of light — every curve records a direction that was once in motion and chose to rest.
  // The floor is the same field, quietly alive; on either side wall the strata bend at eye height as warm
  // cream and cool grey bands.
  const R40 = { x0: -32.0, x1: -20.8, z0: -401.8, z1: -389.6, cx: -26.4, cz: -395.7 };
  const H40 = 5.4;

  // threshold through the doorway from room 39's north wall
  addFloor(-23.6, -22.0, -390.0, -389.6, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H40, -402.2, -389.6, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H40, -402.2, -389.6, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -402.2, -401.8, H40, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 41
  // the room-40 side of the shared wall with room 39, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -389.62, -389.60, H40, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H40, H40 + 0.4, -402.2, -389.6, [], M.blackWall);   // ceiling

  // the floor — the live field of work 40
  {
    const geo = new THREE.PlaneGeometry(R40.x1 - R40.x0, R40.z1 - R40.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture40, toneMapped: false }));
    m.position.set(R40.cx, 0.006, R40.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  for (const side of [-1, 1]) {
    const ry = side < 0 ? PI / 2 : -PI / 2;
    const wx = side < 0 ? R40.x0 + 0.02 : R40.x1 - 0.02;
    // the dark grey field
    planeMesh(G.decal, 10.6, 3.0, glowRectMaterial(0x1c1c1e, 0.34, 0.34, 0.42, 1.8), { pos: [wx, 1.62, R40.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    // the soft folds of light — warm cream and cool grey lying one over the other
    planeMesh(G.decal, 8.4, 1.5, glowRectMaterial(0xc4b8a4, 0.16, 0.42, 0.46, 1.6), { pos: [wx, 1.62, R40.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    planeMesh(G.decal, 5.6, 0.7, glowRectMaterial(0x6c7a88, 0.14, 0.44, 0.46, 1.6), { pos: [wx, 1.36, R40.cz - 0.8], rot: [0, ry, 0], rawUv: true, order: 2 });
    // the strata lines
    for (const [dy, bw, col, op] of [
      [0.0, 7.6, 0xd8cdbc, 0.30],
      [0.30, 8.2, 0xb8ab96, 0.22], [-0.34, 8.0, 0xaa9d8a, 0.20],
      [0.64, 8.8, 0x8f8474, 0.16], [-0.68, 8.6, 0x867b6c, 0.15],
      [1.02, 9.2, 0x6e6558, 0.12], [-1.06, 9.0, 0x685f54, 0.11],
      [1.38, 9.6, 0x544d44, 0.09], [-1.42, 9.4, 0x4f4941, 0.08],
    ]) {
      planeMesh(G.decal, bw, 0.028, glowRectMaterial(col, op, 0.42, 0.44, 1.5), { pos: [wx, 1.62 + dy, R40.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    }
  }

  // the strata's faint warmth on the floor at the room's middle
  planeMesh(G.decal, 7.0, 1.8, glowRectMaterial(0xc4b8a4, 0.10, 0.5, 0.5, 2.0), { pos: [R40.cx, 0.02, R40.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 3.4, 0.5, glowRectMaterial(0xe0d6c6, 0.10, 0.5, 0.5, 2.0), { pos: [R40.cx, 0.022, R40.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // light on work 40 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R40.cx, 2.0, -401.785], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 40
  ao(-26.4, -389.61, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -395.7, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -395.7, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -401.81, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== XLVII. ROOM 41 — THE BREATH-WITHOUT-EDGE ROOM */
  // North of the strata room: warm and cool resonances overlap without a sharp contour, breathing in and out
  // of the paper's grain like a slow tide beneath twilight. Nothing in the frame has an edge. The floor is
  // the same field, quietly alive; on either side wall the warm and cool lights overlap as soft clouds
  // without a single line.
  const R41 = { x0: -32.0, x1: -20.8, z0: -414.0, z1: -401.8, cx: -26.4, cz: -407.9 };
  const H41 = 5.4;

  // threshold through the doorway from room 40's north wall
  addFloor(-23.6, -22.0, -402.2, -401.8, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H41, -414.4, -401.8, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H41, -414.4, -401.8, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -414.4, -414.0, H41, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 42
  // the room-41 side of the shared wall with room 40, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -401.82, -401.80, H41, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H41, H41 + 0.4, -414.4, -401.8, [], M.blackWall);   // ceiling

  // the floor — the live field of work 41
  {
    const geo = new THREE.PlaneGeometry(R41.x1 - R41.x0, R41.z1 - R41.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture41, toneMapped: false }));
    m.position.set(R41.cx, 0.006, R41.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  for (const side of [-1, 1]) {
    const ry = side < 0 ? PI / 2 : -PI / 2;
    const wx = side < 0 ? R41.x0 + 0.02 : R41.x1 - 0.02;
    // the dark twilight ground
    planeMesh(G.decal, 10.6, 3.0, glowRectMaterial(0x17181b, 0.34, 0.34, 0.42, 1.8), { pos: [wx, 1.62, R41.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    // the cool resonance — wide, soft, no edge
    planeMesh(G.decal, 10.0, 2.6, glowRectMaterial(0x2a3a55, 0.22, 0.48, 0.48, 1.6), { pos: [wx, 1.62, R41.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    planeMesh(G.decal, 6.0, 1.5, glowRectMaterial(0x4f6a96, 0.14, 0.48, 0.48, 1.6), { pos: [wx, 1.58, R41.cz - 0.7], rot: [0, ry, 0], rawUv: true, order: 3 });
    // the warm resonance — small, softer still
    planeMesh(G.decal, 3.6, 1.2, glowRectMaterial(0x9c8c74, 0.12, 0.48, 0.48, 1.6), { pos: [wx, 1.56, R41.cz + 0.9], rot: [0, ry, 0], rawUv: true, order: 3 });
    planeMesh(G.decal, 2.0, 0.8, glowRectMaterial(0xc8ad88, 0.10, 0.48, 0.48, 1.6), { pos: [wx, 1.70, R41.cz + 0.2], rot: [0, ry, 0], rawUv: true, order: 3 });
  }

  // the two resonances' faint glow on the floor at the room's middle
  planeMesh(G.decal, 6.4, 2.2, glowRectMaterial(0x4f5f80, 0.09, 0.5, 0.5, 2.0), { pos: [R41.cx, 0.02, R41.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.8, 1.4, glowRectMaterial(0xc8ad88, 0.08, 0.5, 0.5, 2.0), { pos: [R41.cx, 0.022, R41.cz + 0.4], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // light on work 41 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R41.cx, 2.0, -413.985], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 41
  ao(-26.4, -401.81, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -407.9, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -407.9, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -414.01, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== XLVIII. ROOM 42 — THE RED-THREAD-ANGLE ROOM */
  // North of the breath-without-edge room: across a softly trembling grid on pale paper, one red thread
  // tilts at an angle that resists alignment, remembering a gesture that refused to stay vertical or
  // horizontal. The floor is the same field, quietly alive; on either side wall the pale paper sits at eye
  // height with its grid and the one red thread laid across it at an angle.
  const R42 = { x0: -32.0, x1: -20.8, z0: -426.2, z1: -414.0, cx: -26.4, cz: -420.1 };
  const H42 = 5.4;

  // threshold through the doorway from room 41's north wall
  addFloor(-23.6, -22.0, -414.4, -414.0, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H42, -426.6, -414.0, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H42, -426.6, -414.0, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -426.6, -426.2, H42, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 43
  // the room-42 side of the shared wall with room 41, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -414.02, -414.00, H42, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H42, H42 + 0.4, -426.6, -414.0, [], M.blackWall);   // ceiling

  // the floor — the live field of work 42
  {
    const geo = new THREE.PlaneGeometry(R42.x1 - R42.x0, R42.z1 - R42.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture42, toneMapped: false }));
    m.position.set(R42.cx, 0.006, R42.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  for (const side of [-1, 1]) {
    const ry = side < 0 ? PI / 2 : -PI / 2;
    const wx = side < 0 ? R42.x0 + 0.02 : R42.x1 - 0.02;
    // the pale paper ground
    planeMesh(G.decal, 10.6, 3.0, glowRectMaterial(0xe3e3d8, 0.17, 0.36, 0.44, 1.8), { pos: [wx, 1.62, R42.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    // the softly trembling grid — level lines and upright lines crossing
    for (const [dy, bw, col, op] of [
      [0.30, 8.8, 0x9fb0ae, 0.22], [-0.30, 8.8, 0x9fb0ae, 0.22],
      [0.62, 9.0, 0x93a4a2, 0.19], [-0.62, 9.0, 0x93a4a2, 0.19],
      [0.94, 9.2, 0x879896, 0.16], [-0.94, 9.2, 0x879896, 0.16],
      [1.26, 9.4, 0x7c8c8a, 0.13], [-1.26, 9.4, 0x7c8c8a, 0.13],
    ]) {
      planeMesh(G.decal, bw, 0.022, glowRectMaterial(col, op, 0.42, 0.44, 1.5), { pos: [wx, 1.62 + dy, R42.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    }
    for (const dz of [-3.9, -2.9, -1.9, -0.9, 0.1, 1.1, 2.1, 3.1, 4.1]) {
      planeMesh(G.decal, 0.022, 3.0, glowRectMaterial(0x9fb0ae, 0.18, 0.42, 0.44, 1.5), { pos: [wx, 1.62, R42.cz + dz], rot: [0, ry, 0], rawUv: true, order: 3 });
    }
    // the one red thread, tilted at the angle that refuses to stay level
    planeMesh(G.decal, 8.8, 0.12, glowRectMaterial(0xd94b3a, 0.15, 0.44, 0.46, 1.5), { pos: [wx, 1.62, R42.cz], rot: [0, ry, -0.27], rawUv: true, order: 3 });
    planeMesh(G.decal, 8.8, 0.036, glowRectMaterial(0xe25a44, 0.60, 0.44, 0.44, 1.5), { pos: [wx, 1.62, R42.cz], rot: [0, ry, -0.27], rawUv: true, order: 3 });
  }

  // the pale paper's faint warmth on the floor and the red thread's echo
  planeMesh(G.decal, 6.0, 1.8, glowRectMaterial(0xe0dfd2, 0.09, 0.5, 0.5, 2.0), { pos: [R42.cx, 0.02, R42.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 12.4, 0.035, glowRectMaterial(0xe25a44, 0.28, 0.5, 0.5, 1.6), { pos: [R42.cx, 0.022, R42.cz], rot: [-PI / 2, 0, 0.56], rawUv: true, order: 3 });

  // light on work 42 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R42.cx, 2.0, -426.185], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 42
  ao(-26.4, -414.01, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -420.1, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -420.1, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -426.21, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== XLIX. ROOM 43 — THE LATTICE-BENEATH-DARK-WATER ROOM */
  // North of the red-thread room: what looks like a rigid grid from afar bends gently under dark water —
  // even structure yields to the current that carries it. The floor is the same field, quietly alive; on
  // either side wall the dark water sits at eye height and the pale lattice bends across it.
  const R43 = { x0: -32.0, x1: -20.8, z0: -438.4, z1: -426.2, cx: -26.4, cz: -432.3 };
  const H43 = 5.4;

  // threshold through the doorway from room 42's north wall
  addFloor(-23.6, -22.0, -426.6, -426.2, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H43, -438.8, -426.2, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H43, -438.8, -426.2, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -438.8, -438.4, H43, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 44
  // the room-43 side of the shared wall with room 42, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -426.22, -426.20, H43, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H43, H43 + 0.4, -438.8, -426.2, [], M.blackWall);   // ceiling

  // the floor — the live field of work 43
  {
    const geo = new THREE.PlaneGeometry(R43.x1 - R43.x0, R43.z1 - R43.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture43, toneMapped: false }));
    m.position.set(R43.cx, 0.006, R43.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  for (const side of [-1, 1]) {
    const ry = side < 0 ? PI / 2 : -PI / 2;
    const wx = side < 0 ? R43.x0 + 0.02 : R43.x1 - 0.02;
    // the dark water
    planeMesh(G.decal, 10.6, 3.0, glowRectMaterial(0x0d1218, 0.34, 0.34, 0.42, 1.8), { pos: [wx, 1.62, R43.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    // the lattice — level lines bending like the grid under water
    for (const [dy, bw, col, op] of [
      [0.26, 8.6, 0xa8bcc8, 0.26], [-0.26, 8.4, 0x9eb4c2, 0.24],
      [0.56, 9.0, 0x8aa2b2, 0.20], [-0.58, 8.8, 0x849caa, 0.19],
      [0.88, 9.4, 0x728a9a, 0.16], [-0.92, 9.2, 0x6c8494, 0.15],
      [1.22, 9.8, 0x5c7484, 0.12], [-1.26, 9.6, 0x587080, 0.11],
    ]) {
      planeMesh(G.decal, bw, 0.028, glowRectMaterial(col, op, 0.42, 0.44, 1.5), { pos: [wx, 1.62 + dy, R43.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    }
    for (const [dz, op] of [[-3.4, 0.14], [-2.4, 0.16], [-1.3, 0.18], [-0.2, 0.20], [0.9, 0.18], [2.0, 0.16], [3.1, 0.14]]) {
      planeMesh(G.decal, 0.028, 2.8, glowRectMaterial(0x8aa2b2, op, 0.42, 0.44, 1.5), { pos: [wx, 1.62, R43.cz + dz], rot: [0, ry, 0], rawUv: true, order: 3 });
    }
    // a few crossings keep a soft glint under the water
    for (const [dz, dy] of [[-1.3, 0.26], [0.9, -0.26], [2.0, 0.56]]) {
      planeMesh(G.decal, 0.5, 0.5, glowSpotMaterial(0xc8d8e0, 0.14, 1.6), { pos: [wx, 1.62 + dy, R43.cz + dz], rot: [0, ry, 0], rawUv: true, order: 3 });
    }
  }

  // the lattice's faint light on the floor at the room's middle
  planeMesh(G.decal, 6.0, 2.0, glowRectMaterial(0x42586a, 0.08, 0.5, 0.5, 2.0), { pos: [R43.cx, 0.02, R43.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 1.0, 1.0, glowSpotMaterial(0xb8c8d4, 0.08, 1.8), { pos: [R43.cx, 0.022, R43.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // light on work 43 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R43.cx, 2.0, -438.385], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 43
  ao(-26.4, -426.21, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -432.3, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -432.3, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -438.41, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== L. ROOM 44 — THE REVERBERATION ROOM */
  // North of the lattice-beneath-dark-water room: long after the centre
  // has dimmed, concentric rings continue to echo outward into the dark, keeping the memory of where light
  // once stood. The floor is the same field, quietly alive; on either side wall the rings cross at eye
  // height around the warm still centre whose light has all but gone.
  const R44 = { x0: -32.0, x1: -20.8, z0: -450.6, z1: -438.4, cx: -26.4, cz: -444.5 };
  const H44 = 5.4;

  // threshold through the doorway from room 43's north wall
  addFloor(-23.6, -22.0, -438.8, -438.4, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H44, -451.0, -438.4, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H44, -451.0, -438.4, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -451.0, -450.6, H44, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 45
  // the room-44 side of the shared wall with room 43, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -438.42, -438.40, H44, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H44, H44 + 0.4, -451.0, -438.4, [], M.blackWall);   // ceiling

  // the floor — the live field of work 44
  {
    const geo = new THREE.PlaneGeometry(R44.x1 - R44.x0, R44.z1 - R44.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture44, toneMapped: false }));
    m.position.set(R44.cx, 0.006, R44.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  for (const side of [-1, 1]) {
    const ry = side < 0 ? PI / 2 : -PI / 2;
    const wx = side < 0 ? R44.x0 + 0.02 : R44.x1 - 0.02;
    // the warm near-black after the light has gone
    planeMesh(G.decal, 10.6, 3.0, glowRectMaterial(0x14100e, 0.34, 0.34, 0.42, 1.8), { pos: [wx, 1.62, R44.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    // the still centre — the memory of where the light stood
    planeMesh(G.decal, 2.2, 2.2, glowRectMaterial(0x8a6038, 0.16, 0.46, 0.46, 1.6), { pos: [wx, 1.62, R44.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    planeMesh(G.decal, 1.2, 1.2, glowSpotMaterial(0xe8b070, 0.24, 1.8), { pos: [wx, 1.62, R44.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    planeMesh(G.decal, 0.5, 0.5, glowSpotMaterial(0xffd8a4, 0.18, 1.6), { pos: [wx, 1.62, R44.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    // the concentric rings continuing outward into the dark
    for (const [dy, bw, col, op] of [
      [0.17, 3.0, 0xc89a68, 0.34], [-0.17, 3.0, 0xc89a68, 0.34],
      [0.36, 4.0, 0xb08a5c, 0.27], [-0.36, 4.0, 0xb08a5c, 0.27],
      [0.58, 5.0, 0x94724c, 0.21], [-0.58, 5.0, 0x94724c, 0.21],
      [0.84, 6.0, 0x7a5c3c, 0.16], [-0.84, 6.0, 0x7a5c3c, 0.16],
      [1.14, 7.0, 0x604830, 0.12], [-1.14, 7.0, 0x604830, 0.12],
      [1.46, 8.0, 0x4c3826, 0.09], [-1.46, 8.0, 0x4c3826, 0.09],
    ]) {
      planeMesh(G.decal, bw, 0.026, glowRectMaterial(col, op, 0.42, 0.44, 1.5), { pos: [wx, 1.62 + dy, R44.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    }
  }

  // the reverberation's faint warmth on the floor at the room's middle
  planeMesh(G.decal, 4.6, 2.2, glowRectMaterial(0x8a6038, 0.10, 0.5, 0.5, 2.0), { pos: [R44.cx, 0.02, R44.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 1.2, 1.2, glowSpotMaterial(0xffd8a4, 0.10, 1.8), { pos: [R44.cx, 0.022, R44.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // light on work 44 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R44.cx, 2.0, -450.585], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 44
  ao(-26.4, -438.41, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -444.5, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -444.5, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -450.61, 0, 1, 11.2, 0.72, 0.45);


  /* ============================================== LI. ROOM 45 — THE PAPER-LEFT-BY-SOUND ROOM */
  // North of the reverberation room: a sound passed across a sheet of
  // hanji — where the plate stood still pigment settled into a coral-like sediment, where it shook the
  // pigment was combed away along the fibres; one chord in three voices, umber black, indigo and cinnabar.
  // The floor is the same field, quietly alive; on either side wall the warm hanji sits at eye height with
  // its dark nodal bands, the ochre combed between them, the thin indigo voice and the cinnabar threads.
  const R45 = { x0: -32.0, x1: -20.8, z0: -462.8, z1: -450.6, cx: -26.4, cz: -456.7 };
  const H45 = 5.4;

  // threshold through the doorway from room 44's north wall
  addFloor(-23.6, -22.0, -451.0, -450.6, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H45, -463.2, -450.6, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H45, -463.2, -450.6, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -463.2, -462.8, H45, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 46
  // the room-45 side of the shared wall with room 44, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -450.62, -450.60, H45, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H45, H45 + 0.4, -463.2, -450.6, [], M.blackWall);   // ceiling

  // the floor — the live field of work 45
  {
    const geo = new THREE.PlaneGeometry(R45.x1 - R45.x0, R45.z1 - R45.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture45, toneMapped: false }));
    m.position.set(R45.cx, 0.006, R45.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  for (const side of [-1, 1]) {
    const ry = side < 0 ? PI / 2 : -PI / 2;
    const wx = side < 0 ? R45.x0 + 0.02 : R45.x1 - 0.02;
    // the warm hanji ground
    planeMesh(G.decal, 10.6, 3.0, glowRectMaterial(0xd6c7a4, 0.15, 0.34, 0.42, 1.8), { pos: [wx, 1.62, R45.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    planeMesh(G.decal, 7.6, 1.7, glowRectMaterial(0xe4d5b2, 0.10, 0.40, 0.46, 1.8), { pos: [wx, 1.62, R45.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    // the ochre wash combed between the nodes
    planeMesh(G.decal, 8.6, 0.42, glowRectMaterial(0xc79f66, 0.11, 0.42, 0.46, 1.6), { pos: [wx, 1.62 + 0.46, R45.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    planeMesh(G.decal, 8.2, 0.34, glowRectMaterial(0xc79f66, 0.09, 0.42, 0.46, 1.6), { pos: [wx, 1.62 - 0.52, R45.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    // the dark nodal bands — pigment settled where the plate stood still (soft, broken sediment)
    for (const [dy, bw, bh, op] of [
      [0.78, 8.8, 0.46, 0.82], [-0.10, 9.4, 0.52, 0.86], [-0.86, 8.4, 0.40, 0.78],
    ]) {
      planeMesh(G.decal, bw, bh, sedimentLineMaterial(0x120f0c, op), { pos: [wx, 1.62 + dy, R45.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
      // the fine labyrinth breathing inside each band
      planeMesh(G.decal, bw * 0.82, 0.05, glowRectMaterial(0x8a7c66, 0.30, 0.44, 0.46, 1.5), { pos: [wx, 1.62 + dy + 0.05, R45.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
      planeMesh(G.decal, bw * 0.74, 0.03, glowRectMaterial(0xa79678, 0.24, 0.44, 0.46, 1.5), { pos: [wx, 1.62 + dy - 0.06, R45.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    }
    // the standing nodes — pigment pooled where the vertical lines of the field cross the bands
    for (const dz of [-3.1, 0.4, 2.9]) {
      planeMesh(G.decal, 1.92, 0.44, sedimentLineMaterial(0x120f0c, 0.66), { pos: [wx, 1.62, R45.cz + dz], rot: [0, ry, PI / 2], rawUv: true, order: 3 });
    }
    // the second voice — a thin indigo band crossing the sheet
    planeMesh(G.decal, 8.8, 0.10, glowRectMaterial(0x35588e, 0.26, 0.42, 0.44, 1.5), { pos: [wx, 1.62, R45.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    planeMesh(G.decal, 8.8, 0.03, glowRectMaterial(0x5d86c4, 0.34, 0.42, 0.44, 1.5), { pos: [wx, 1.62, R45.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    // the third voice — a cinnabar thread, thin and breaking where the black is heaviest
    planeMesh(G.decal, 8.6, 0.09, threadMaterial(0xb63a24, 0.86), { pos: [wx, 1.62, R45.cz], rot: [0, ry, -0.14], rawUv: true, order: 3 });
    planeMesh(G.decal, 8.6, 0.022, glowRectMaterial(0xe05a40, 0.55, 0.44, 0.44, 1.5), { pos: [wx, 1.62, R45.cz], rot: [0, ry, -0.14], rawUv: true, order: 3 });
    planeMesh(G.decal, 6.4, 0.075, threadMaterial(0xa83420, 0.78), { pos: [wx, 1.62, R45.cz], rot: [0, ry, 0.21], rawUv: true, order: 3 });
  }

  // the warm paper's faint glow on the floor and the cinnabar thread's echo
  planeMesh(G.decal, 6.0, 2.0, glowRectMaterial(0xd6c7a4, 0.09, 0.5, 0.5, 2.0), { pos: [R45.cx, 0.02, R45.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 11.6, 0.035, glowRectMaterial(0xe05a40, 0.26, 0.5, 0.5, 1.6), { pos: [R45.cx, 0.022, R45.cz], rot: [-PI / 2, 0, 0.42], rawUv: true, order: 3 });

  // light on work 45 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R45.cx, 2.0, -462.785], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 45
  ao(-26.4, -451.01, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -456.7, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -456.7, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -462.81, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LII. ROOM 46 — THE ARCHITECTURE-OF-PASSED-LIGHT ROOM */
  // North of the paper-left-by-sound room: light passed across a
  // sheet of hanji at several angles and left the skeleton of a long rib-vaulted nave — piers, pointed
  // arches gathering to one point of light, a rib vault, the same skeleton cast again toward other
  // vanishing points in indigo, gold and cinnabar. The floor is the same sheet, quietly alive; on
  // either side wall the warm hanji holds the dark piers and their pointed arches, gold on the crests,
  // indigo threads at eye height and a cinnabar ring at every apex.
  const R46 = { x0: -32.0, x1: -20.8, z0: -475.0, z1: -462.8, cx: -26.4, cz: -468.9 };
  const H46 = 5.4;

  // threshold through the doorway from room 45's north wall
  addFloor(-23.6, -22.0, -463.2, -462.8, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H46, -475.4, -462.8, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H46, -475.4, -462.8, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -475.4, -475.0, H46, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 47
  // the room-46 side of the shared wall with room 45, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -463.22, -463.20, H46, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H46, H46 + 0.4, -475.4, -462.8, [], M.blackWall);   // ceiling

  // the floor — the live field of work 46
  {
    const geo = new THREE.PlaneGeometry(R46.x1 - R46.x0, R46.z1 - R46.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture46, toneMapped: false }));
    m.position.set(R46.cx, 0.006, R46.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  for (const side of [-1, 1]) {
    const ry = side < 0 ? PI / 2 : -PI / 2;
    const wx = side < 0 ? R46.x0 + 0.02 : R46.x1 - 0.02;
    // the warm hanji ground
    planeMesh(G.decal, 10.6, 3.0, glowRectMaterial(0xd6c7a4, 0.15, 0.34, 0.42, 1.8), { pos: [wx, 1.62, R46.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    planeMesh(G.decal, 7.6, 1.7, glowRectMaterial(0xe4d5b2, 0.10, 0.40, 0.46, 1.8), { pos: [wx, 1.62, R46.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    // four bays between five piers: the dark bones of the nave and their pointed arches
    const cols = [-4.4, -2.2, 0.0, 2.2, 4.4];
    for (let pi = 0; pi < cols.length; pi++) {
      const dz = cols[pi];
      // the pier — a dark vertical bone with its capital and its two slender companions
      planeMesh(G.decal, 2.72, 0.26, sedimentLineMaterial(0x120f0c, 0.86), { pos: [wx, 1.66, R46.cz + dz], rot: [0, ry, PI / 2], rawUv: true, order: 3 });
      planeMesh(G.decal, 2.50, 0.07, sedimentLineMaterial(0x120f0c, 0.62), { pos: [wx, 1.72, R46.cz + dz - 0.22], rot: [0, ry, PI / 2], rawUv: true, order: 3 });
      planeMesh(G.decal, 2.50, 0.07, sedimentLineMaterial(0x120f0c, 0.62), { pos: [wx, 1.72, R46.cz + dz + 0.22], rot: [0, ry, PI / 2], rawUv: true, order: 3 });
      // the lit edge of the bone — a thin gold hairline down the side of the pier
      planeMesh(G.decal, 2.60, 0.026, sedimentLineMaterial(0xc79a4e, 0.66), { pos: [wx, 1.70, R46.cz + dz + 0.165], rot: [0, ry, PI / 2], rawUv: true, order: 3 });
      planeMesh(G.decal, 0.92, 0.07, sedimentLineMaterial(0x120f0c, 0.78), { pos: [wx, 2.94, R46.cz + dz], rot: [0, ry, 0], rawUv: true, order: 3 });
      planeMesh(G.decal, 0.86, 0.06, sedimentLineMaterial(0x120f0c, 0.66), { pos: [wx, 0.44, R46.cz + dz], rot: [0, ry, 0], rawUv: true, order: 3 });
    }
    for (let bi = 0; bi < cols.length - 1; bi++) {
      const dzc = (cols[bi] + cols[bi + 1]) * 0.5;      // centre of the bay
      const yS = 2.96;                                   // springing line
      const rise = 0.66, half = 1.10;                    // pointed arch: half-span and rise
      const len = Math.hypot(half, rise);
      const tilt = Math.atan2(rise, half);
      for (const s of [-1, 1]) {
        const midZ = R46.cz + dzc + s * half * 0.5;
        const midY = yS + rise * 0.5;
        const tz = -s * tilt * side;
        planeMesh(G.decal, len, 0.085, sedimentLineMaterial(0x120f0c, 0.80), { pos: [wx, midY, midZ], rot: [0, ry, tz], rawUv: true, order: 3 });
        // the lit crest — a gold hairline just above the arch
        planeMesh(G.decal, len * 0.94, 0.030, sedimentLineMaterial(0xc79a4e, 0.82), { pos: [wx, midY + 0.085, midZ], rot: [0, ry, tz], rawUv: true, order: 3 });
      }
      // the cinnabar ring at the apex where the two halves meet
      planeMesh(G.decal, 0.13, 0.13, glowSpotMaterial(0xd05a3a, 0.9, 1.4), { pos: [wx, yS + rise, R46.cz + dzc], rot: [0, ry, 0], rawUv: true, order: 4 });
      // a thin indigo diffraction line threading each bay
      planeMesh(G.decal, 1.85, 0.030, glowRectMaterial(0x4a6fa8, 0.42, 0.40, 0.44, 1.5), { pos: [wx, 1.62 + (bi % 2 === 0 ? 0.30 : -0.30), R46.cz + dzc], rot: [0, ry, (bi % 2 === 0 ? 0.10 : -0.10)], rawUv: true, order: 3 });
    }
    // the springing course and the dado course — a gold thread above a dark seam
    planeMesh(G.decal, 9.8, 0.05, sedimentLineMaterial(0x120f0c, 0.70), { pos: [wx, 2.96, R46.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    planeMesh(G.decal, 9.8, 0.03, sedimentLineMaterial(0xc79a4e, 0.74), { pos: [wx, 3.02, R46.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    planeMesh(G.decal, 9.6, 0.05, sedimentLineMaterial(0x120f0c, 0.60), { pos: [wx, 0.40, R46.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    // an indigo band crossing the sheet, and a cinnabar thread, as in the plate
    planeMesh(G.decal, 8.8, 0.10, glowRectMaterial(0x35588e, 0.26, 0.42, 0.44, 1.5), { pos: [wx, 1.62, R46.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    planeMesh(G.decal, 8.8, 0.03, glowRectMaterial(0x5d86c4, 0.34, 0.42, 0.44, 1.5), { pos: [wx, 1.62, R46.cz], rot: [0, ry, 0], rawUv: true, order: 3 });
    planeMesh(G.decal, 8.6, 0.085, threadMaterial(0xb63a24, 0.86), { pos: [wx, 1.62, R46.cz], rot: [0, ry, -0.14], rawUv: true, order: 3 });
    planeMesh(G.decal, 8.6, 0.022, glowRectMaterial(0xe05a40, 0.55, 0.44, 0.44, 1.5), { pos: [wx, 1.62, R46.cz], rot: [0, ry, -0.14], rawUv: true, order: 3 });
  }

  // the warm paper's faint glow on the floor and a gold path down its middle
  planeMesh(G.decal, 6.0, 2.0, glowRectMaterial(0xd6c7a4, 0.09, 0.5, 0.5, 2.0), { pos: [R46.cx, 0.02, R46.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 11.4, 0.035, glowRectMaterial(0xc79a4e, 0.26, 0.5, 0.5, 1.6), { pos: [R46.cx, 0.022, R46.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // light on work 46 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R46.cx, 2.0, -474.985], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 46
  ao(-26.4, -463.21, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -468.9, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -468.9, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -475.01, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LIII. ROOM 47 — THE ARC-LEFT-BY-FOLDED-TIME ROOM */
  // North of the architecture-of-passed-light room: a time axis is one
  // straight line laid open; fold it and at the crease every moment gathers, and each layer opens its arc at
  // its own angle. Deep navy and umber arcs gather at fold points and fan outward across warm hanji, fine
  // parallel arcs stacked inside each broad band, pale platinum hairlines and a few thin cinnabar threads
  // passing over the ink. The floor is the same sheet, quietly alive; on either side wall the warm hanji
  // holds the folded arc families and their platinum and cinnabar threads.
  const R47 = { x0: -32.0, x1: -20.8, z0: -487.2, z1: -475.0, cx: -26.4, cz: -481.1 };
  const H47 = 5.4;

  // threshold through the doorway from room 46's north wall
  addFloor(-23.6, -22.0, -475.4, -475.0, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H47, -487.6, -475.0, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H47, -487.6, -475.0, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -487.6, -487.2, H47, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 48
  // the room-47 side of the shared wall with room 46, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -475.42, -475.40, H47, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H47, H47 + 0.4, -487.6, -475.0, [], M.blackWall);   // ceiling

  // the floor — the live field of work 47
  {
    const geo = new THREE.PlaneGeometry(R47.x1 - R47.x0, R47.z1 - R47.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture47, toneMapped: false }));
    m.position.set(R47.cx, 0.006, R47.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // a family of arcs on a side wall: every arc is tangent to one line at the fold point (hz, hy) and opens
  // toward the normal on one side, so the arcs meet at the fold and spread apart as their radius grows.
  // One ribbon mesh per arc: vertices follow the circle, the uv runs along the arc (u) and across its width (v).
  function wallArc(side, wx, hz, hy, r, tdeg, span, thick, mat, order = 3) {
    const t = tdeg * PI / 180, sp = span * PI / 180;
    const ux = Math.cos(t), uy = Math.sin(t);      // tangent line through the fold (z, y)
    const nx = -Math.sin(t), ny = Math.cos(t);     // normal: the arcs bow toward this side
    const nSeg = Math.max(8, Math.ceil(span / 6));
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= nSeg; i++) {
      const th = (sp * i) / nSeg;
      const zc = hz + r * (nx * (1 - Math.cos(th)) + ux * Math.sin(th));
      const yc = hy + r * (ny * (1 - Math.cos(th)) + uy * Math.sin(th));
      const rx = -nx * Math.cos(th) + ux * Math.sin(th);   // radial direction outward from the arc's centre
      const ry2 = -ny * Math.cos(th) + uy * Math.sin(th);
      const half = thick / 2;
      pos.push(wx, yc + ry2 * half, zc + rx * half);
      pos.push(wx, yc - ry2 * half, zc - rx * half);
      uv.push(i / nSeg, 1, i / nSeg, 0);
    }
    for (let i = 0; i < nSeg; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, mat);
    if (order != null) mesh.renderOrder = order;
    G.decal.add(mesh);
    return mesh;
  }

  for (const side of [-1, 1]) {
    const ry = side < 0 ? PI / 2 : -PI / 2;
    const wx = side < 0 ? R47.x0 + 0.02 : R47.x1 - 0.02;
    // the warm hanji ground
    planeMesh(G.decal, 10.8, 3.2, glowRectMaterial(0xd8c9a6, 0.16, 0.34, 0.42, 1.8), { pos: [wx, 1.62, R47.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    planeMesh(G.decal, 7.9, 1.9, glowRectMaterial(0xe6d8b6, 0.11, 0.40, 0.46, 1.8), { pos: [wx, 1.62, R47.cz], rot: [0, ry, 0], rawUv: true, order: 2 });
    // the pale far arcs behind the ink — broad, soft washes
    planeMesh(G.decal, 8.4, 1.15, glowRectMaterial(0x33456b, 0.10, 0.42, 0.46, 1.6), { pos: [wx, 2.62, R47.cz], rot: [0, ry, 0.10], rawUv: true, order: 2 });
    planeMesh(G.decal, 7.0, 0.95, glowRectMaterial(0x5a4028, 0.08, 0.42, 0.46, 1.6), { pos: [wx, 1.08, R47.cz], rot: [0, ry, -0.16], rawUv: true, order: 2 });
    // creases of the sheet — hair-fine straight folds across the paper
    planeMesh(G.decal, 10.2, 0.030, glowRectMaterial(0xf4eedc, 0.30, 0.45, 0.45, 1.4), { pos: [wx, 1.62, R47.cz], rot: [0, ry, 0.055], rawUv: true, order: 3 });
    planeMesh(G.decal, 9.4, 0.024, glowRectMaterial(0xf4eedc, 0.24, 0.45, 0.45, 1.4), { pos: [wx, 2.12, R47.cz], rot: [0, ry, -0.10], rawUv: true, order: 3 });

    const PLAT = 0xf2ecd8, CINN = 0xb63a24;
    const arc = (h, hy, r, tg, sp, th, mat, order) => wallArc(side, wx, h, hy, r, tg, sp, th, mat, order);
    const sed = sedimentLineMaterial, thr = threadMaterial, glw = glowRectMaterial;
    // a broad arc of ink as it reads on the dark wall: a soft halo, the glowing core band, and two fine
    // parallel arcs stacked inside it (the leaves of the folded sheet); navy 0x46689f / 0x33528a,
    // umber 0x8b6240 / 0x6e4a2c, and a paler fine arc in the colour of the band
    const band = (h, hy, r, tg, sp, w, core, halo, fine) => {
      arc(h, hy, r, tg, sp, w * 1.75, glw(halo, 0.24, 0.45, 0.48, 1.6));
      arc(h, hy, r, tg, sp, w, glw(core, 0.62, 0.42, 0.46, 1.5));
      arc(h, hy, r - w * 0.20, tg, sp, 0.05, sed(fine, 0.62));
      arc(h, hy, r + w * 0.20, tg, sp, 0.05, sed(fine, 0.50));
    };

    // F1 — fold at the left of the wall; the family opens to the left and up
    const f1z = R47.cz - 2.4, f1y = 1.35, f1t = 80, f1s = 120;
    band(f1z, f1y, 0.90, f1t, f1s, 0.26, 0x93683f, 0x553a22, 0xdcb98c);
    band(f1z, f1y, 1.30, f1t, f1s, 0.30, 0x5273ad, 0x2a4578, 0xc2d6f2);
    band(f1z, f1y, 1.80, f1t, f1s, 0.34, 0x77502d, 0x4a311c, 0xdcb98c);
    band(f1z, f1y, 2.40, f1t, f1s, 0.42, 0x3d5b96, 0x243a68, 0xa9c4e8);
    arc(f1z, f1y, 0.55, f1t, f1s, 0.034, sed(PLAT, 0.82));
    arc(f1z, f1y, 1.05, f1t, f1s, 0.030, sed(PLAT, 0.70));
    arc(f1z, f1y, 2.06, f1t, f1s, 0.030, sed(PLAT, 0.76));
    arc(f1z, f1y, 1.52, f1t, f1s, 0.042, thr(CINN, 0.86));
    arc(f1z, f1y, 1.52, f1t, f1s, 0.020, glw(0xe05a40, 0.46, 0.44, 0.44, 1.5));
    arc(f1z, f1y, 2.20, f1t, f1s, 0.036, thr(CINN, 0.72));

    // F2 — fold above the middle, arcs opening toward the door (+z) and down
    const f2z = R47.cz + 1.7, f2y = 2.55, f2t = -82, f2s = 115;
    band(f2z, f2y, 0.95, f2t, f2s, 0.26, 0x93683f, 0x553a22, 0xdcb98c);
    band(f2z, f2y, 1.40, f2t, f2s, 0.30, 0x5273ad, 0x2a4578, 0xc2d6f2);
    band(f2z, f2y, 1.95, f2t, f2s, 0.32, 0x77502d, 0x4a311c, 0xdcb98c);
    band(f2z, f2y, 2.34, f2t, f2s, 0.36, 0x3d5b96, 0x243a68, 0xa9c4e8);
    arc(f2z, f2y, 0.60, f2t, f2s, 0.034, sed(PLAT, 0.82));
    arc(f2z, f2y, 1.12, f2t, f2s, 0.030, sed(PLAT, 0.70));
    arc(f2z, f2y, 2.16, f2t, f2s, 0.030, sed(PLAT, 0.74));
    arc(f2z, f2y, 1.68, f2t, f2s, 0.042, thr(CINN, 0.86));
    arc(f2z, f2y, 1.68, f2t, f2s, 0.020, glw(0xe05a40, 0.46, 0.44, 0.44, 1.5));

    // F3 — fold near the work wall, arcs opening back toward the middle and up
    const f3z = R47.cz + 3.9, f3y = 1.15, f3t = 68, f3s = 135;
    band(f3z, f3y, 0.80, f3t, f3s, 0.22, 0x93683f, 0x553a22, 0xdcb98c);
    band(f3z, f3y, 1.20, f3t, f3s, 0.26, 0x5273ad, 0x2a4578, 0xc2d6f2);
    band(f3z, f3y, 1.65, f3t, f3s, 0.30, 0x77502d, 0x4a311c, 0xdcb98c);
    band(f3z, f3y, 2.15, f3t, f3s, 0.34, 0x3d5b96, 0x243a68, 0xa9c4e8);
    arc(f3z, f3y, 0.50, f3t, f3s, 0.032, sed(PLAT, 0.80));
    arc(f3z, f3y, 1.45, f3t, f3s, 0.028, sed(PLAT, 0.68));
    arc(f3z, f3y, 1.90, f3t, f3s, 0.028, sed(PLAT, 0.72));
    arc(f3z, f3y, 1.00, f3t, f3s, 0.038, thr(CINN, 0.84));
    arc(f3z, f3y, 1.00, f3t, f3s, 0.018, glw(0xe05a40, 0.44, 0.44, 0.44, 1.5));

    // F4 — a small fold low at the far left
    const f4z = R47.cz - 4.2, f4y = 1.00, f4t = 100, f4s = 130;
    band(f4z, f4y, 0.60, f4t, f4s, 0.18, 0x93683f, 0x553a22, 0xdcb98c);
    band(f4z, f4y, 0.78, f4t, f4s, 0.20, 0x5273ad, 0x2a4578, 0xc2d6f2);
    arc(f4z, f4y, 0.45, f4t, f4s, 0.030, sed(PLAT, 0.78));
    arc(f4z, f4y, 0.52, f4t, f4s, 0.032, thr(CINN, 0.78));
  }

  // the warm paper's faint glow on the floor, a platinum thread and a cinnabar thread lying across it
  planeMesh(G.decal, 6.2, 2.0, glowRectMaterial(0xd8c9a6, 0.10, 0.5, 0.5, 2.0), { pos: [R47.cx, 0.02, R47.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 11.4, 0.032, glowRectMaterial(0xece4cf, 0.26, 0.5, 0.5, 1.6), { pos: [R47.cx, 0.022, R47.cz], rot: [-PI / 2, 0, 0.10], rawUv: true, order: 3 });
  planeMesh(G.decal, 9.2, 0.050, threadMaterial(0xb63a24, 0.55), { pos: [R47.cx, 0.024, R47.cz], rot: [-PI / 2, 0, -0.22], rawUv: true, order: 3 });

  // light on work 47 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R47.cx, 2.0, -487.185], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 47
  ao(-26.4, -475.43, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -481.1, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -481.1, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -487.21, 0, 1, 11.2, 0.72, 0.45);

  // a shader wall panel: the painting of a side wall laid over the dark wall of the room
  function wallPanel(room, H, side, mat) {
    const ry = side < 0 ? PI / 2 : -PI / 2;
    const wx = side < 0 ? room.x0 + 0.02 : room.x1 - 0.02;
    const zc = (room.z0 + room.z1 - 0.4) / 2;
    return planeMesh(G.decal, 12.2, H, mat, { pos: [wx, H / 2, zc], rot: [0, ry, 0], rawUv: true, order: 2 });
  }

  /* ============================================== LIV. ROOM 48 — THE CHAMBER-OF-UNWRITTEN-RESONANCE ROOM */
  // North of the arc-left-by-folded-time room: one narrow slot of light very far away; light passes
  // through nested rectangular openings and bends around their edges, leaving its echo on the sheet.
  // The floor is the same sheet, quietly alive; on either side wall the chamber is painted — nested
  // openings, diffraction fans, echo frames, platinum verticals and cinnabar horizontals.
  const R48 = { x0: -32.0, x1: -20.8, z0: -499.8, z1: -487.2, cx: -26.4, cz: -493.5 };
  const H48 = 5.4;

  // threshold through the doorway from room 47's north wall
  addFloor(-23.6, -22.0, -487.6, -487.2, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H48, -500.2, -487.2, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H48, -500.2, -487.2, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -500.2, -499.8, H48, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 49
  // the room-48 side of the shared wall with room 47, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -487.62, -487.60, H48, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H48, H48 + 0.4, -500.2, -487.2, [], M.blackWall);   // ceiling

  // the floor — the live field of work 48
  {
    const geo = new THREE.PlaneGeometry(R48.x1 - R48.x0, R48.z1 - R48.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture48, toneMapped: false }));
    m.position.set(R48.cx, 0.006, R48.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the chamber of unwritten resonance
  {
    const wallMat = resonanceWallMaterial();
    wallPanel(R48, H48, -1, wallMat);
    wallPanel(R48, H48, 1, wallMat);
  }

  // the sheet's faint warmth on the floor, the platinum verticals and the two cinnabar horizontals
  planeMesh(G.decal, 6.4, 2.4, glowRectMaterial(0xd8c9a6, 0.09, 0.5, 0.5, 2.0), { pos: [R48.cx, 0.02, R48.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 0.032, 11.6, glowRectMaterial(0xece4cf, 0.26, 0.5, 0.5, 1.6), { pos: [R48.cx, 0.022, R48.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.026, 11.4, glowRectMaterial(0xece4cf, 0.20, 0.5, 0.5, 1.6), { pos: [R48.cx - 1.32, 0.022, R48.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.026, 11.4, glowRectMaterial(0xece4cf, 0.20, 0.5, 0.5, 1.6), { pos: [R48.cx + 1.32, 0.022, R48.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 10.8, 0.045, threadMaterial(0xb63a24, 0.55), { pos: [R48.cx, 0.024, R48.cz - 0.64], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 10.8, 0.045, threadMaterial(0xb63a24, 0.55), { pos: [R48.cx, 0.024, R48.cz + 0.64], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // light on work 48 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R48.cx, 2.0, -499.785], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 48
  ao(-26.4, -487.63, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -493.5, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -493.5, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -499.81, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LV. ROOM 49 — THE LATTICE-WHERE-INFINITY-FOLDED ROOM */
  // North of the chamber of unwritten resonance: one sheet of hanji folded without end, the lattice
  // faces layered in thin films toward a thin horizon of light where the infinite folds shut. The floor
  // is the same sheet, quietly alive; on either side wall the night of ink, the horizon of light and
  // the folded field of triangular facets with the oblique path of light across it.
  const R49 = { x0: -32.0, x1: -20.8, z0: -512.4, z1: -499.8, cx: -26.4, cz: -506.1 };
  const H49 = 5.4;

  // threshold through the doorway from room 48's north wall
  addFloor(-23.6, -22.0, -500.2, -499.8, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H49, -512.8, -499.8, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H49, -512.8, -499.8, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -512.8, -512.4, H49, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 50
  // the room-49 side of the shared wall with room 48, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -500.22, -500.20, H49, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H49, H49 + 0.4, -512.8, -499.8, [], M.blackWall);   // ceiling

  // the floor — the live field of work 49
  {
    const geo = new THREE.PlaneGeometry(R49.x1 - R49.x0, R49.z1 - R49.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture49, toneMapped: false }));
    m.position.set(R49.cx, 0.006, R49.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the lattice where infinity folded
  {
    const wallMat = latticeWallMaterial();
    wallPanel(R49, H49, -1, wallMat);
    wallPanel(R49, H49, 1, wallMat);
  }

  // the sheet's cool glow on the floor, a band of horizon light, the cinnabar seam and the platinum verticals
  planeMesh(G.decal, 6.4, 2.6, glowRectMaterial(0x8ea2c8, 0.09, 0.5, 0.5, 2.0), { pos: [R49.cx, 0.02, R49.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 11.4, 0.30, glowRectMaterial(0xf4f0e4, 0.24, 0.5, 0.5, 1.6), { pos: [R49.cx, 0.022, R49.cz - 2.2], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.028, 11.4, glowRectMaterial(0xece4cf, 0.22, 0.5, 0.5, 1.6), { pos: [R49.cx - 1.32, 0.022, R49.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.028, 11.4, glowRectMaterial(0xece4cf, 0.22, 0.5, 0.5, 1.6), { pos: [R49.cx + 1.32, 0.022, R49.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 10.6, 0.050, threadMaterial(0xb63a24, 0.55), { pos: [R49.cx, 0.024, R49.cz + 1.3], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // light on work 49 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R49.cx, 2.0, -512.385], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 49
  ao(-26.4, -500.23, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -506.1, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -506.1, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -512.41, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LVI. ROOM 50 — THE INVISIBLE-PILLARS-AND-STRATA-OF-LIGHT ROOM */
  // North of the lattice where infinity folded: horizontal strata of
  // light swell across a deep ink field and stop at five pillars that are never drawn. The floor is the
  // same sheet, quietly alive; on either side wall the strata of pale platinum, old gold, pale blue and
  // two cinnabar veins, the bent light and the threads caught on the pillars' edges.
  const R50 = { x0: -32.0, x1: -20.8, z0: -525.0, z1: -512.4, cx: -26.4, cz: -518.7 };
  const H50 = 5.4;

  // threshold through the doorway from room 49's north wall
  addFloor(-23.6, -22.0, -512.8, -512.4, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H50, -525.4, -512.4, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H50, -525.4, -512.4, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -525.4, -525.0, H50, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 51
  // the room-50 side of the shared wall with room 49, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -512.82, -512.80, H50, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H50, H50 + 0.4, -525.4, -512.4, [], M.blackWall);   // ceiling

  // the floor — the live field of work 50
  {
    const geo = new THREE.PlaneGeometry(R50.x1 - R50.x0, R50.z1 - R50.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture50, toneMapped: false }));
    m.position.set(R50.cx, 0.006, R50.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: invisible pillars and strata of light
  {
    const wallMat = strataWallMaterial();
    wallPanel(R50, H50, -1, wallMat);
    wallPanel(R50, H50, 1, wallMat);
  }

  // the sheet's faint glow on the floor, strata of light lying across it, and the axis lines
  planeMesh(G.decal, 6.4, 2.4, glowRectMaterial(0xc9b48a, 0.09, 0.5, 0.5, 2.0), { pos: [R50.cx, 0.02, R50.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 11.0, 0.50, glowRectMaterial(0xd9c9a0, 0.22, 0.5, 0.5, 1.6), { pos: [R50.cx, 0.022, R50.cz - 0.1], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 10.4, 0.26, glowRectMaterial(0xb38a4a, 0.18, 0.5, 0.5, 1.6), { pos: [R50.cx, 0.022, R50.cz - 0.9], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 10.8, 0.22, glowRectMaterial(0x8fa8d0, 0.16, 0.5, 0.5, 1.6), { pos: [R50.cx, 0.022, R50.cz + 0.75], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.030, 11.6, glowRectMaterial(0xece4cf, 0.24, 0.5, 0.5, 1.6), { pos: [R50.cx, 0.024, R50.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.026, 11.4, glowRectMaterial(0xece4cf, 0.20, 0.5, 0.5, 1.6), { pos: [R50.cx - 1.32, 0.024, R50.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.026, 11.4, glowRectMaterial(0xece4cf, 0.20, 0.5, 0.5, 1.6), { pos: [R50.cx + 1.32, 0.024, R50.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 10.6, 0.050, threadMaterial(0xb63a24, 0.55), { pos: [R50.cx, 0.026, R50.cz - 0.64], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 10.6, 0.050, threadMaterial(0xb63a24, 0.55), { pos: [R50.cx, 0.026, R50.cz + 0.64], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // light on work 50 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R50.cx, 2.0, -524.985], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 50
  ao(-26.4, -512.83, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -518.7, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -518.7, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -525.01, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LVII. ROOM 51 — THE INTERFERENCE-BEFORE-TOUCH ROOM */
  // North of the invisible pillars and strata of light: on one sheet of
  // hanji two pools of ink face each other across a narrow gap, their capillary ripples overlapping without
  // erasing each other. The floor is the same sheet, quietly alive; on either side wall the two sources, the
  // interference lattice, the platinum and gold threads, and the thin neck pinching to a bead at the centre.
  const R51 = { x0: -32.0, x1: -20.8, z0: -537.6, z1: -525.0, cx: -26.4, cz: -531.3 };
  const H51 = 5.4;

  // threshold through the doorway from room 50's north wall
  addFloor(-23.6, -22.0, -525.4, -525.0, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H51, -538.0, -525.0, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H51, -538.0, -525.0, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -538.0, -537.6, H51, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 52
  // the room-51 side of the shared wall with room 50, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -525.42, -525.40, H51, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H51, H51 + 0.4, -538.0, -525.0, [], M.blackWall);   // ceiling

  // the floor — the live field of work 51
  {
    const geo = new THREE.PlaneGeometry(R51.x1 - R51.x0, R51.z1 - R51.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture51, toneMapped: false }));
    m.position.set(R51.cx, 0.006, R51.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: interference before touch
  {
    const wallMat = interferenceWallMaterial();
    wallPanel(R51, H51, -1, wallMat);
    wallPanel(R51, H51, 1, wallMat);
  }

  // the sheet's warm glow on the floor, the two pools of ink, the bead in the gap and the axis lines
  planeMesh(G.decal, 6.4, 2.4, glowRectMaterial(0xc9b48a, 0.09, 0.5, 0.5, 2.0), { pos: [R51.cx, 0.02, R51.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.3, 2.3, glowRectMaterial(0x33466e, 0.55, 0.5, 0.5, 1.2), { pos: [R51.cx - 1.32, 0.022, R51.cz + 0.05], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.25, 2.25, glowRectMaterial(0x8a5a24, 0.55, 0.5, 0.5, 1.2), { pos: [R51.cx + 1.30, 0.024, R51.cz + 0.02], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.34, 0.07, glowRectMaterial(0xf2ecdc, 0.60, 0.5, 0.5, 1.4), { pos: [R51.cx, 0.03, R51.cz + 0.04], rot: [-PI / 2, 0, 0], rawUv: true, order: 4 });
  planeMesh(G.decal, 0.030, 11.6, glowRectMaterial(0xece4cf, 0.24, 0.5, 0.5, 1.6), { pos: [R51.cx, 0.024, R51.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.026, 11.4, glowRectMaterial(0xece4cf, 0.20, 0.5, 0.5, 1.6), { pos: [R51.cx - 1.32, 0.024, R51.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.026, 11.4, glowRectMaterial(0xece4cf, 0.20, 0.5, 0.5, 1.6), { pos: [R51.cx + 1.32, 0.024, R51.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 10.6, 0.050, threadMaterial(0xb63a24, 0.55), { pos: [R51.cx, 0.026, R51.cz - 0.64], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 10.6, 0.050, threadMaterial(0xb63a24, 0.55), { pos: [R51.cx, 0.026, R51.cz + 0.64], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // light on work 51 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8f2ee, 0.26, 1.8), { pos: [R51.cx, 2.0, -537.585], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 51
  ao(-26.4, -525.43, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -531.3, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -531.3, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -537.61, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LVIII. ROOM 52 — THE COORDINATES-LEFT-BY-DARKNESS ROOM */
  // North of the interference before touch: on one pale sheet of faded
  // hanji two families of hairline coordinates bend around a golden crossing and crowd inward until the
  // paper between them disappears into one darkness. The floor is the same sheet, quietly alive; on either
  // side wall the coordinate net, the darkness and its dial, the small second darkness and the survey crosses.
  const R52 = { x0: -32.0, x1: -20.8, z0: -550.2, z1: -537.6, cx: -26.4, cz: -543.9 };
  const H52 = 5.4;

  // threshold through the doorway from room 51's north wall
  addFloor(-23.6, -22.0, -538.0, -537.6, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H52, -550.6, -537.6, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H52, -550.6, -537.6, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -550.6, -550.2, H52, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 53
  // the room-52 side of the shared wall with room 51, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -538.02, -538.00, H52, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H52, H52 + 0.4, -550.6, -537.6, [], M.blackWall);   // ceiling

  // the floor — the live field of work 52
  {
    const geo = new THREE.PlaneGeometry(R52.x1 - R52.x0, R52.z1 - R52.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture52, toneMapped: false }));
    m.position.set(R52.cx, 0.006, R52.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: coordinates left by darkness
  {
    const wallMat = coordsWallMaterial();
    wallPanel(R52, H52, -1, wallMat);
    wallPanel(R52, H52, 1, wallMat);
  }

  // the sheet's cool bone glow on the floor, the great darkness, the small one and the axis lines
  planeMesh(G.decal, 6.4, 2.6, glowRectMaterial(0xd8d2be, 0.07, 0.5, 0.5, 2.0), { pos: [R52.cx, 0.02, R52.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.05, 2.05, glowRectMaterial(0x2a3042, 0.42, 0.5, 0.5, 1.2), { pos: [R52.cx - 1.354, 0.022, R52.cz - 1.764], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.56, 0.56, glowRectMaterial(0x2e3340, 0.40, 0.5, 0.5, 1.2), { pos: [R52.cx + 1.34, 0.024, R52.cz + 1.70], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.13, 0.13, glowRectMaterial(0xb63a24, 0.45, 0.5, 0.5, 1.4), { pos: [R52.cx + 1.34, 0.03, R52.cz + 1.70], rot: [-PI / 2, 0, 0], rawUv: true, order: 4 });
  planeMesh(G.decal, 0.030, 12.0, glowRectMaterial(0xd8d2c0, 0.22, 0.5, 0.5, 1.6), { pos: [R52.cx - 1.354, 0.024, R52.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.030, 12.0, glowRectMaterial(0xd8d2c0, 0.22, 0.5, 0.5, 1.6), { pos: [R52.cx + 1.34, 0.024, R52.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 11.8, 0.050, threadMaterial(0xb63a24, 0.52), { pos: [R52.cx, 0.026, R52.cz - 1.764], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 11.8, 0.045, glowRectMaterial(0x3a3c48, 0.30, 0.5, 0.5, 1.6), { pos: [R52.cx, 0.026, R52.cz + 1.70], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // light on work 52 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xeef0e6, 0.24, 1.8), { pos: [R52.cx, 2.0, -550.185], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 52
  ao(-26.4, -538.03, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -543.9, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -543.9, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -550.21, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LIX. ROOM 53 — THE NIGHT-BETWEEN-TWO-SHEETS ROOM */
  // North of coordinates left by darkness: a thin sheet of hanji lies
  // slightly out of register over a deep indigo sheet, and where the two overlap their laid lines beat
  // into a moiré that exists only between them. Along a fold the papers part into a hair-thin slit of
  // gold light, and moisture and ink seep from it at different speeds. The floor is the same sheet,
  // quietly alive; on either side wall the two sheets, the moiré, the fold and its gold slit, and the seeps.
  const R53 = { x0: -32.0, x1: -20.8, z0: -562.8, z1: -550.2, cx: -26.4, cz: -556.5 };
  const H53 = 5.4;

  // threshold through the doorway from room 52's north wall
  addFloor(-23.6, -22.0, -550.6, -550.2, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H53, -563.2, -550.2, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H53, -563.2, -550.2, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -563.2, -562.8, H53, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 54
  // the room-53 side of the shared wall with room 52, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -550.62, -550.60, H53, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H53, H53 + 0.4, -563.2, -550.2, [], M.blackWall);   // ceiling

  // the floor — the live field of work 53
  {
    const geo = new THREE.PlaneGeometry(R53.x1 - R53.x0, R53.z1 - R53.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture53, toneMapped: false }));
    m.position.set(R53.cx, 0.006, R53.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: night between two sheets
  {
    const wallMat = twoSheetsWallMaterial();
    wallPanel(R53, H53, -1, wallMat);
    wallPanel(R53, H53, 1, wallMat);
  }

  // the night's cool glow on the floor, the ink pooled along the fold, the gold slit and the tide of moisture
  planeMesh(G.decal, 6.4, 2.6, glowRectMaterial(0x647aa8, 0.07, 0.5, 0.5, 2.0), { pos: [R53.cx, 0.02, R53.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 5.6, 1.25, glowRectMaterial(0x0d1322, 0.36, 0.5, 0.5, 1.3), { pos: [R53.cx - 0.46, 0.022, R53.cz + 1.22], rot: [-PI / 2, 0, 0.56], rawUv: true, order: 3 });
  planeMesh(G.decal, 6.4, 0.36, glowRectMaterial(0x9fb2d0, 0.09, 0.5, 0.5, 1.6), { pos: [R53.cx - 0.46, 0.022, R53.cz + 1.22], rot: [-PI / 2, 0, 0.56], rawUv: true, order: 3 });
  planeMesh(G.decal, 6.4, 0.045, glowRectMaterial(0xe0bd6a, 0.35, 0.5, 0.5, 1.4), { pos: [R53.cx - 0.46, 0.030, R53.cz + 1.22], rot: [-PI / 2, 0, 0.56], rawUv: true, order: 4 });

  // light on work 53 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xdde6f4, 0.24, 1.8), { pos: [R53.cx, 2.0, -562.785], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 53
  ao(-26.4, -550.63, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -556.5, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -556.5, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -562.81, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LX. ROOM 54 — THE DEPTH-WHERE-LIGHT-GATHERS ROOM */
  // North of the night between two sheets: a thick slab of glass lies
  // slightly askew on a dark smoked-wood table. Light from the upper left bends through its slow swells,
  // its frozen lenses and its bevel, and where the Jacobian of that map of light falls to zero the light
  // gathers on the table into a thin web of caustics. The floor is the same plate, quietly alive; on
  // either side wall the glass, its web of light, the bent brass inlay line, the bubbles and the fracture.
  const R54 = { x0: -32.0, x1: -20.8, z0: -575.4, z1: -562.8, cx: -26.4, cz: -569.1 };
  const H54 = 5.4;

  // threshold through the doorway from room 53's north wall
  addFloor(-23.6, -22.0, -563.2, -562.8, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H54, -575.8, -562.8, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H54, -575.8, -562.8, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -575.8, -575.4, H54, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 55
  // the room-54 side of the shared wall with room 53, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -563.22, -563.20, H54, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H54, H54 + 0.4, -575.8, -562.8, [], M.blackWall);   // ceiling

  // the floor — the live field of work 54
  {
    const geo = new THREE.PlaneGeometry(R54.x1 - R54.x0, R54.z1 - R54.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture54, toneMapped: false }));
    m.position.set(R54.cx, 0.006, R54.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the depth where light gathers
  {
    const wallMat = glassDepthWallMaterial();
    wallPanel(R54, H54, -1, wallMat);
    wallPanel(R54, H54, 1, wallMat);
  }

  // the caustic web's pale glow on the floor, the lens rings, the fracture star, the brass inlay line
  planeMesh(G.decal, 7.2, 3.4, glowRectMaterial(0xcfe6b0, 0.06, 0.5, 0.5, 2.0), { pos: [-26.8, 0.02, -568.9], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 1.7, 1.7, glowRectMaterial(0xcfe6b0, 0.06, 0.5, 0.5, 2.0), { pos: [-28.27, 0.022, -571.61], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 1.9, 1.9, glowRectMaterial(0xcfe6b0, 0.05, 0.5, 0.5, 2.0), { pos: [-24.84, 0.022, -570.84], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.3, 2.3, glowRectMaterial(0xcfe6b0, 0.06, 0.5, 0.5, 2.0), { pos: [-26.50, 0.022, -569.12], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 1.7, 1.7, glowRectMaterial(0xcfe6b0, 0.05, 0.5, 0.5, 2.0), { pos: [-23.96, 0.022, -567.82], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 1.9, 1.9, glowRectMaterial(0xcfe6b0, 0.05, 0.5, 0.5, 2.0), { pos: [-28.53, 0.022, -567.18], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 1.7, 1.7, glowRectMaterial(0xcfe6b0, 0.05, 0.5, 0.5, 2.0), { pos: [-25.75, 0.022, -565.59], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 12.6, 0.42, glowRectMaterial(0xe0bd6a, 0.05, 0.5, 0.5, 1.6), { pos: [-26.4, 0.023, -567.76], rot: [-PI / 2, 0, 0.140], rawUv: true, order: 3 });
  planeMesh(G.decal, 12.6, 0.035, glowRectMaterial(0xe2bd6a, 0.26, 0.5, 0.5, 1.4), { pos: [-26.4, 0.028, -567.76], rot: [-PI / 2, 0, 0.140], rawUv: true, order: 4 });
  planeMesh(G.decal, 1.0, 1.0, glowRectMaterial(0xdfeecd, 0.14, 0.5, 0.5, 1.8), { pos: [-25.11, 0.030, -566.57], rot: [-PI / 2, 0, 0], rawUv: true, order: 4 });

  // light on work 54 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xdcecdc, 0.24, 1.8), { pos: [R54.cx, 2.0, -575.385], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 54
  ao(-26.4, -563.23, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -569.1, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -569.1, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -575.41, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LXI. ROOM 55 — THE RIDGE-WHERE-SILENCE-SETTLES ROOM */
  // North of the depth where light gathers: a square plate of
  // black-lacquered steel lies on a dark brushed-steel workbench, held at its centre by a brass collar
  // and singing at one note. Fine sand settles along the nodal lines of the plate's own (4,5) standing
  // wave into thin granular ridges. The floor is the same plate, quietly alive; on either side wall the
  // plate, the brass collar, the sand ridges, the rosin arc and the fallen heap.
  const R55 = { x0: -32.0, x1: -20.8, z0: -588.0, z1: -575.4, cx: -26.4, cz: -581.7 };
  const H55 = 5.4;

  // threshold through the doorway from room 54's north wall
  addFloor(-23.6, -22.0, -575.8, -575.4, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H55, -588.4, -575.4, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H55, -588.4, -575.4, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -588.4, -588.0, H55, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 56
  // the room-55 side of the shared wall with room 54, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -575.82, -575.80, H55, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H55, H55 + 0.4, -588.4, -575.4, [], M.blackWall);   // ceiling

  // the floor — the live field of work 55
  {
    const geo = new THREE.PlaneGeometry(R55.x1 - R55.x0, R55.z1 - R55.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture55, toneMapped: false }));
    m.position.set(R55.cx, 0.006, R55.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the ridge where silence settles
  {
    const wallMat = chladniRidgeWallMaterial();
    wallPanel(R55, H55, -1, wallMat);
    wallPanel(R55, H55, 1, wallMat);
  }

  // the sand ridges' pale glow on the floor, the great diamond, the brass collar, the fallen sand heap
  planeMesh(G.decal, 7.2, 3.6, glowRectMaterial(0xd8c9a6, 0.06, 0.5, 0.5, 2.0), { pos: [R55.cx, 0.02, R55.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 0.55, 0.55, glowRectMaterial(0xd9b25e, 0.10, 0.5, 0.5, 1.8), { pos: [R55.cx, 0.022, R55.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  // the four edges of the great diamond of the (4,5) pattern, faintly lit on the floor
  planeMesh(G.decal, 6.9, 0.10, glowRectMaterial(0xd8c9a6, 0.10, 0.5, 0.5, 1.8), { pos: [R55.cx + 2.58, 0.021, R55.cz - 2.30], rot: [-PI / 2, 0, -0.73], rawUv: true, order: 3 });
  planeMesh(G.decal, 6.9, 0.10, glowRectMaterial(0xd8c9a6, 0.10, 0.5, 0.5, 1.8), { pos: [R55.cx + 2.58, 0.021, R55.cz + 2.30], rot: [-PI / 2, 0, 0.73], rawUv: true, order: 3 });
  planeMesh(G.decal, 6.9, 0.10, glowRectMaterial(0xd8c9a6, 0.10, 0.5, 0.5, 1.8), { pos: [R55.cx - 2.58, 0.021, R55.cz - 2.30], rot: [-PI / 2, 0, 0.73], rawUv: true, order: 3 });
  planeMesh(G.decal, 6.9, 0.10, glowRectMaterial(0xd8c9a6, 0.10, 0.5, 0.5, 1.8), { pos: [R55.cx - 2.58, 0.021, R55.cz + 2.30], rot: [-PI / 2, 0, -0.73], rawUv: true, order: 3 });
  // the sand fallen on the bench at the lower-left of the plate, and a cool blue shadow at the lower right
  planeMesh(G.decal, 1.1, 0.9, glowRectMaterial(0xd9c8a0, 0.14, 0.5, 0.5, 1.6), { pos: [R55.cx - 4.2, 0.022, R55.cz + 4.5], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 3.6, 2.8, glowRectMaterial(0x2f4058, 0.10, 0.5, 0.5, 1.6), { pos: [R55.cx + 2.9, 0.021, R55.cz + 3.4], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // light on work 55 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xeae0c6, 0.24, 1.8), { pos: [R55.cx, 2.0, -587.985], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 55
  ao(-26.4, -575.83, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -581.7, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -581.7, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -588.41, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LXII. ROOM 56 — THE PEAKS-WHERE-PULL-RISES ROOM */
  // North of the ridge where silence settles: on a dark slate table a
  // round glass dish holds a pool of black ferrofluid, and a hidden magnet pulls the mirror surface up
  // into a hexagonal lattice of black peaks. The floor is the same dish, quietly alive; on either side
  // wall the table, the dish, the peaks with the window on their shoulders, the ring of smooth mirror,
  // the two disc magnets and the spilled beads.
  const R56 = { x0: -32.0, x1: -20.8, z0: -600.6, z1: -588.0, cx: -26.4, cz: -594.3 };
  const H56 = 5.4;

  // threshold through the doorway from room 55's north wall
  addFloor(-23.6, -22.0, -588.4, -588.0, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H56, -601.0, -588.0, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H56, -601.0, -588.0, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -601.0, -600.6, H56, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 57
  // the room-56 side of the shared wall with room 55, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -588.42, -588.40, H56, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H56, H56 + 0.4, -601.0, -588.0, [], M.blackWall);   // ceiling

  // the floor — the live field of work 56
  {
    const geo = new THREE.PlaneGeometry(R56.x1 - R56.x0, R56.z1 - R56.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture56, toneMapped: false }));
    m.position.set(R56.cx, 0.006, R56.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the peaks where pull rises
  {
    const wallMat = magneticPeaksWallMaterial();
    wallPanel(R56, H56, -1, wallMat);
    wallPanel(R56, H56, 1, wallMat);
  }

  // the smooth mirror ring's pale glow on the floor, the window slant, the disc magnets, the spilled beads
  planeMesh(G.decal, 4.9, 4.9, glowRectMaterial(0xc9d5e0, 0.07, 0.5, 0.5, 2.0), { pos: [R56.cx, 0.02, R56.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 0.60, glowRectMaterial(0xf2efe6, 0.13, 0.5, 0.5, 1.8), { pos: [R56.cx - 1.15, 0.021, R56.cz - 1.05], rot: [-PI / 2, 0, 0.62], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.42, 0.42, glowRectMaterial(0xd8e0ea, 0.16, 0.5, 0.5, 1.8), { pos: [R56.cx + 2.02, 0.022, R56.cz - 2.16], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.36, 0.36, glowRectMaterial(0xd8e0ea, 0.11, 0.5, 0.5, 1.8), { pos: [R56.cx + 2.07, 0.022, R56.cz - 2.03], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.50, 0.50, glowRectMaterial(0xaab8c8, 0.08, 0.5, 0.5, 1.8), { pos: [R56.cx - 2.26, 0.022, R56.cz + 2.35], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  // the light pool on the table at the upper left, and a cool blue shadow at the lower right
  planeMesh(G.decal, 4.2, 3.4, glowRectMaterial(0x9aa8bc, 0.09, 0.5, 0.5, 1.6), { pos: [R56.cx - 2.6, 0.021, R56.cz - 2.0], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 3.6, 2.8, glowRectMaterial(0x2f4058, 0.10, 0.5, 0.5, 1.6), { pos: [R56.cx + 2.6, 0.021, R56.cz + 2.2], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // light on work 56 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xe8eef6, 0.24, 1.8), { pos: [R56.cx, 2.0, -600.585], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 56
  ao(-26.4, -588.43, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -594.3, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -594.3, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -601.01, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LXIII. ROOM 57 — THE THICKNESS-WHERE-LIGHT-OVERLAPS ROOM */
  // North of the peaks where pull rises: on a dark slate table a round hoop
  // of darkened brass stretches a single soap film, its colour born only of thickness — interference bands,
  // Newton rings, a black-film pool, floating bubbles and a spilled puddle. The floor is the film, quietly alive.
  const R57 = { x0: -32.0, x1: -20.8, z0: -613.2, z1: -600.6, cx: -26.4, cz: -606.9 };
  const H57 = 5.4;

  // threshold through the doorway from room 56's north wall
  addFloor(-23.6, -22.0, -601.0, -600.6, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H57, -613.6, -600.6, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H57, -613.6, -600.6, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -613.6, -613.2, H57, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 58
  // the room-57 side of the shared wall with room 56, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -601.02, -601.00, H57, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H57, H57 + 0.4, -613.6, -600.6, [], M.blackWall);   // ceiling

  // the floor — the live film of work 57
  {
    const geo = new THREE.PlaneGeometry(R57.x1 - R57.x0, R57.z1 - R57.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture57, toneMapped: false }));
    m.position.set(R57.cx, 0.006, R57.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the thickness where light overlaps
  {
    const wallMat = soapFilmWallMaterial();
    wallPanel(R57, H57, -1, wallMat);
    wallPanel(R57, H57, 1, wallMat);
  }

  // the film's soft prismatic glow, the window-lit patches, the floating bubbles, the spilled puddle
  planeMesh(G.decal, 4.6, 4.6, glowRectMaterial(0x9fd6d0, 0.06, 0.5, 0.5, 2.0), { pos: [R57.cx, 0.02, R57.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 0.70, glowRectMaterial(0xf2ecd8, 0.12, 0.5, 0.5, 1.8), { pos: [R57.cx - 1.15, 0.021, R57.cz - 1.15], rot: [-PI / 2, 0, 0.55], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.52, 0.52, glowRectMaterial(0xd8e4e6, 0.13, 0.5, 0.5, 1.8), { pos: [R57.cx + 1.72, 0.022, R57.cz - 1.55], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.22, 0.22, glowRectMaterial(0xd8e4e6, 0.10, 0.5, 0.5, 1.8), { pos: [R57.cx + 2.28, 0.022, R57.cz - 2.12], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.80, 0.52, glowRectMaterial(0x6f7fd0, 0.09, 0.5, 0.5, 1.8), { pos: [R57.cx + 1.30, 0.022, R57.cz + 2.15], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  // the light pool on the table at the upper left, and a cool blue shadow at the lower right
  planeMesh(G.decal, 4.2, 3.4, glowRectMaterial(0x9aa8bc, 0.09, 0.5, 0.5, 1.6), { pos: [R57.cx - 2.6, 0.021, R57.cz - 2.0], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 3.6, 2.8, glowRectMaterial(0x2f4058, 0.10, 0.5, 0.5, 1.6), { pos: [R57.cx + 2.6, 0.021, R57.cz + 2.2], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // light on work 57 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xeaf0f2, 0.24, 1.8), { pos: [R57.cx, 2.0, -613.185], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 57
  ao(-26.4, -601.03, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -606.9, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -606.9, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -613.61, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LXIV. ROOM 58 — THE HEXAGONS-WHERE-WARMTH-RISES ROOM */
  // North of the thickness where light overlaps: a shallow pan of polished black
  // obsidian holds a thin film of oil heated from below; warm oil rises from the middle of each cell and cool oil
  // sinks along the walls between them, so the surface has risen into a honeycomb of flat-topped lenses that
  // return the lamp overhead as gold — some bright, some dark bronze, a few with a small star where the filament
  // catches. A hammered copper band with ten rivets, a copper lid, a brass dial thermometer and a spilled pool of
  // oil lie around it. The floor is the same pan, quietly alive.
  const R58 = { x0: -32.0, x1: -20.8, z0: -625.8, z1: -613.2, cx: -26.4, cz: -619.5 };
  const H58 = 5.4;

  // threshold through the doorway from room 57's north wall
  addFloor(-23.6, -22.0, -613.2, -612.8, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H58, -626.2, -613.2, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H58, -626.2, -613.2, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -626.2, -625.8, H58, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 59
  // the room-58 side of the shared wall with room 57, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -613.22, -613.20, H58, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H58, H58 + 0.4, -626.2, -613.2, [], M.blackWall);   // ceiling

  // the floor — the live honeycomb of work 58
  {
    const geo = new THREE.PlaneGeometry(R58.x1 - R58.x0, R58.z1 - R58.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture58, toneMapped: false }));
    m.position.set(R58.cx, 0.006, R58.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the hexagons where warmth rises
  {
    const wallMat = warmHexWallMaterial();
    wallPanel(R58, H58, -1, wallMat);
    wallPanel(R58, H58, 1, wallMat);
  }

  // the pan's warm amber glow on the floor, the lamp's slant, the lid, the thermometer, the spilled pool
  planeMesh(G.decal, 4.8, 4.8, glowRectMaterial(0xffb452, 0.07, 0.5, 0.5, 2.0), { pos: [R58.cx, 0.02, R58.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 0.62, glowRectMaterial(0xffd27a, 0.14, 0.5, 0.5, 1.8), { pos: [R58.cx - 1.15, 0.021, R58.cz - 1.05], rot: [-PI / 2, 0, 0.60], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.48, 0.48, glowRectMaterial(0xffc060, 0.14, 0.5, 0.5, 1.8), { pos: [R58.cx + 1.75, 0.022, R58.cz - 1.62], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.30, 0.30, glowRectMaterial(0xf0e0c0, 0.13, 0.5, 0.5, 1.8), { pos: [R58.cx + 1.62, 0.022, R58.cz + 2.10], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.90, 0.50, glowRectMaterial(0xffa838, 0.11, 0.5, 0.5, 1.8), { pos: [R58.cx - 1.75, 0.022, R58.cz + 1.95], rot: [-PI / 2, 0, 0.30], rawUv: true, order: 3 });
  // the light pool on the table at the upper left, and a cool dark shadow at the lower right
  planeMesh(G.decal, 4.2, 3.4, glowRectMaterial(0xffb070, 0.10, 0.5, 0.5, 1.6), { pos: [R58.cx - 2.6, 0.021, R58.cz - 2.0], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 3.6, 2.8, glowRectMaterial(0x2a1a10, 0.12, 0.5, 0.5, 1.6), { pos: [R58.cx + 2.6, 0.021, R58.cz + 2.2], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // light on work 58 — one focused wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xffe2b4, 0.24, 1.8), { pos: [R58.cx, 2.0, -625.785], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 58
  ao(-26.4, -613.23, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -619.5, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -619.5, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -626.21, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LXV. ROOM 59 — THE GLASS-WHERE-FROST-REMEMBERS ROOM */
  // North of the hexagons where warmth rises: a tall black-painted wooden
  // window of four panes on a cold winter night. Frost has grown on the glass as six-branched dendritic crystals
  // and feather fronds creeping in from the frame and the bars; the moon hangs in the upper-left pane inside a
  // faint 22-degree halo with a bare branch crossing it, and beyond the glass lie snow-capped roofs and one lit
  // window. Where a fingertip once touched, the ice melted to clear beads and froze again as rose and straw frost
  // turned by thirty degrees. The floor is the same window glass, alive with growing frost.
  const R59 = { x0: -32.0, x1: -20.8, z0: -638.4, z1: -625.8, cx: -26.4, cz: -632.1 };
  const H59 = 5.4;

  // threshold through the doorway from room 58's north wall
  addFloor(-23.6, -22.0, -625.8, -625.4, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H59, -638.8, -625.8, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H59, -638.8, -625.8, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -638.8, -638.4, H59, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 60
  // the room-59 side of the shared wall with room 58, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -625.82, -625.80, H59, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H59, H59 + 0.4, -638.8, -625.8, [], M.blackWall);   // ceiling

  // the floor — the live frost window of work 59
  {
    const geo = new THREE.PlaneGeometry(R59.x1 - R59.x0, R59.z1 - R59.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture59, toneMapped: false }));
    m.position.set(R59.cx, 0.006, R59.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the glass where frost remembers
  {
    const wallMat = frostWindowWallMaterial();
    wallPanel(R59, H59, -1, wallMat);
    wallPanel(R59, H59, 1, wallMat);
  }

  // the window's cold blue light on the floor: the moon's pool, a pale sheen across the glass, the warm thawed places
  planeMesh(G.decal, 4.8, 4.8, glowRectMaterial(0x7fa8e0, 0.06, 0.5, 0.5, 2.0), { pos: [R59.cx, 0.02, R59.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 0.62, glowRectMaterial(0xb4cdf2, 0.13, 0.5, 0.5, 1.8), { pos: [R59.cx - 1.15, 0.021, R59.cz - 1.05], rot: [-PI / 2, 0, 0.60], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.50, 0.50, glowRectMaterial(0xd6e4fb, 0.13, 0.5, 0.5, 1.8), { pos: [R59.cx + 1.72, 0.022, R59.cz - 1.55], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.30, 0.30, glowRectMaterial(0xe6d2b4, 0.13, 0.5, 0.5, 1.8), { pos: [R59.cx - 0.95, 0.022, R59.cz + 0.85], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.90, 0.52, glowRectMaterial(0xf0d4b0, 0.10, 0.5, 0.5, 1.8), { pos: [R59.cx + 1.25, 0.022, R59.cz + 1.60], rot: [-PI / 2, 0, 0.30], rawUv: true, order: 3 });
  // the light pool of the moon at the upper left, and a cool blue shadow at the lower right
  planeMesh(G.decal, 4.2, 3.4, glowRectMaterial(0x9fb8dc, 0.09, 0.5, 0.5, 1.6), { pos: [R59.cx - 2.6, 0.021, R59.cz - 2.0], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 3.6, 2.8, glowRectMaterial(0x1a2234, 0.10, 0.5, 0.5, 1.6), { pos: [R59.cx + 2.6, 0.021, R59.cz + 2.2], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // light on work 59 — one focused cold wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xdce8ff, 0.24, 1.8), { pos: [R59.cx, 2.0, -638.385], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 59
  ao(-26.4, -625.83, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -632.1, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -632.1, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -638.81, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LXVI. ROOM 60 — THE WHITE-RINGS-LEFT-BY-DRYING ROOM */
  // North of the glass where frost remembers: a matte black-glazed stoneware
  // plate on a black basalt millstone cut with eleven curved wings of furrows, on a charred table under one low
  // winter window from the upper left. A shallow film of salt water inside the plate dried from its edge and left
  // white rings of cubic hopper crystals — the coffee-ring effect, ring after ring as the edge stuck and slipped
  // inwards; a second pool at the upper right re-dissolved part of the first; two drops ate round holes; two
  // fingertip pushes laid fans of arcs beyond the old ring. Outside the plate lie a white porcelain dish of coarse
  // salt, a black-glazed cup still holding brine with its first thin white ring, and a salt flower of hopper
  // crystals. The floor is the same plate, quietly alive.
  const R60 = { x0: -32.0, x1: -20.8, z0: -651.0, z1: -638.4, cx: -26.4, cz: -644.7 };
  const H60 = 5.4;

  // threshold through the doorway from room 59's north wall
  addFloor(-23.6, -22.0, -638.4, -638.0, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H60, -651.4, -638.4, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H60, -651.4, -638.4, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -651.4, -651.0, H60, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 61
  // the room-60 side of the shared wall with room 59, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -638.42, -638.40, H60, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H60, H60 + 0.4, -651.4, -638.4, [], M.blackWall);   // ceiling

  // the floor — the live plate of work 60
  {
    const geo = new THREE.PlaneGeometry(R60.x1 - R60.x0, R60.z1 - R60.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture60, toneMapped: false }));
    m.position.set(R60.cx, 0.006, R60.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the white rings left by drying
  {
    const wallMat = saltRingsWallMaterial();
    wallPanel(R60, H60, -1, wallMat);
    wallPanel(R60, H60, 1, wallMat);
  }

  // the winter window's low light on the floor: the plate's pale glow, the salt's white, the dish and the cup
  planeMesh(G.decal, 4.8, 4.8, glowRectMaterial(0xfff2e0, 0.05, 0.5, 0.5, 2.0), { pos: [R60.cx, 0.02, R60.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 0.62, glowRectMaterial(0xe8ecf0, 0.11, 0.5, 0.5, 1.8), { pos: [R60.cx - 1.15, 0.021, R60.cz - 1.05], rot: [-PI / 2, 0, 0.60], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.50, 0.50, glowRectMaterial(0xf2efe6, 0.13, 0.5, 0.5, 1.8), { pos: [R60.cx + 1.72, 0.022, R60.cz - 1.55], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.30, 0.30, glowRectMaterial(0xdfe3e8, 0.12, 0.5, 0.5, 1.8), { pos: [R60.cx - 0.95, 0.022, R60.cz + 0.85], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.90, 0.52, glowRectMaterial(0xc8ccd2, 0.09, 0.5, 0.5, 1.8), { pos: [R60.cx + 1.25, 0.022, R60.cz + 1.60], rot: [-PI / 2, 0, 0.30], rawUv: true, order: 3 });
  // the light pool of the window at the upper left, and the long millstone shadow at the lower right
  planeMesh(G.decal, 4.2, 3.4, glowRectMaterial(0xe6e2d6, 0.08, 0.5, 0.5, 1.6), { pos: [R60.cx - 2.6, 0.021, R60.cz - 2.0], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 3.6, 2.8, glowRectMaterial(0x1c1a18, 0.10, 0.5, 0.5, 1.6), { pos: [R60.cx + 2.6, 0.021, R60.cz + 2.2], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // light on work 60 — one focused warm-white wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfdf6e8, 0.24, 1.8), { pos: [R60.cx, 2.0, -650.985], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 60
  ao(-26.4, -638.43, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -644.7, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -644.7, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -651.41, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LXVII. ROOM 61 — THE RUST-ALONG-THE-RAIN-TOUCHED-SILL ROOM */
  // North of the white rings left by drying: a dark cast-iron window sill seen from
  // above after rain. Wet glass still holds beads of rain above the frame rail; the sill plate is cut lengthwise by a
  // shallow groove in which four pools of dark water stand, and where the water drew back iron settled ring after
  // ring — ochre goethite on the thin rim, red hematite in the thicker body, a dark bluish magnetite core in the
  // deepest centres. Three copper screws wear halos of blue-green verdigris, twenty-seven thin rust-water trickles
  // ran from the seam down to the groove, four old pool scars and dried raindrop rims scatter the plate, and beyond
  // the front lip seventeen streaks of rust water ran down the stone wall below. The floor is the same sill, alive.
  const R61 = { x0: -32.0, x1: -20.8, z0: -663.6, z1: -651.0, cx: -26.4, cz: -657.3 };
  const H61 = 5.4;

  // threshold through the doorway from room 60's north wall
  addFloor(-23.6, -22.0, -651.0, -650.6, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H61, -664.0, -651.0, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H61, -664.0, -651.0, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -664.0, -663.6, H61, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 62
  // the room-61 side of the shared wall with room 60, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -651.02, -651.00, H61, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H61, H61 + 0.4, -664.0, -651.0, [], M.blackWall);   // ceiling

  // the floor — the live sill of work 61
  {
    const geo = new THREE.PlaneGeometry(R61.x1 - R61.x0, R61.z1 - R61.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture61, toneMapped: false }));
    m.position.set(R61.cx, 0.006, R61.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: rust along the rain-touched sill
  {
    const wallMat = rustSillWallMaterial();
    wallPanel(R61, H61, -1, wallMat);
    wallPanel(R61, H61, 1, wallMat);
  }

  // the pale daylight after rain on the floor: the sill's cool grey, the rust's warm ochre, the verdigris teal
  planeMesh(G.decal, 5.0, 5.0, glowRectMaterial(0xdfe6f2, 0.05, 0.5, 0.5, 2.0), { pos: [R61.cx, 0.02, R61.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 3.0, 0.66, glowRectMaterial(0xd9e2ee, 0.10, 0.5, 0.5, 1.8), { pos: [R61.cx - 1.35, 0.021, R61.cz - 1.15], rot: [-PI / 2, 0, 0.52], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.42, 0.42, glowRectMaterial(0x3f9f8a, 0.10, 0.5, 0.5, 1.8), { pos: [R61.cx + 0.55, 0.022, R61.cz - 1.70], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.36, 0.36, glowRectMaterial(0x3f9f8a, 0.09, 0.5, 0.5, 1.8), { pos: [R61.cx - 0.95, 0.022, R61.cz + 1.05], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.92, 0.52, glowRectMaterial(0x9a5a2c, 0.09, 0.5, 0.5, 1.8), { pos: [R61.cx + 1.25, 0.022, R61.cz + 1.65], rot: [-PI / 2, 0, 0.24], rawUv: true, order: 3 });
  planeMesh(G.decal, 1.6, 0.42, glowRectMaterial(0xb0602a, 0.08, 0.5, 0.5, 1.8), { pos: [R61.cx - 0.2, 0.022, R61.cz + 0.1], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  // the light pool of the window at the upper left, and the soft shadow at the lower right
  planeMesh(G.decal, 4.0, 3.2, glowRectMaterial(0xd8dde6, 0.07, 0.5, 0.5, 1.6), { pos: [R61.cx - 2.7, 0.021, R61.cz - 2.1], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 3.4, 2.6, glowRectMaterial(0x14161a, 0.10, 0.5, 0.5, 1.6), { pos: [R61.cx + 2.6, 0.021, R61.cz + 2.2], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // light on work 61 — one focused cool-white wash from above the sill
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xf2f4f8, 0.24, 1.8), { pos: [R61.cx, 2.0, -663.585], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 61
  ao(-26.4, -651.03, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -657.3, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -657.3, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -663.61, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LXVIII. ROOM 62 — THE SOOT-ALONG-THE-PLASTER-CEILING ROOM */
  // North of the rust along the rain-touched sill: an old white plaster ceiling
  // seen from below. In the middle a plaster ceiling rose of twenty-four petals sits round a dark hook hole; from an
  // unseen candle beneath, a warm convective plume has struck the ceiling and left a velvet black cloud of carbon
  // soot round the rose — a black core, fingers of convection reaching out into brown tar and a thin amber film.
  // Soot creeps along one thick structural crack that forks in two and thirty hairline cracks, and pools in the cove
  // and seam of the crown moulding and in the jagged cracked gap above the near cornice. Inside the black, three
  // fingertip strokes, two pressed prints and one sweep of a feather of forty-six white barbs reveal the white
  // plaster beneath. The floor is the same ceiling, quietly alive.
  const R62 = { x0: -32.0, x1: -20.8, z0: -676.2, z1: -663.6, cx: -26.4, cz: -669.9 };
  const H62 = 5.4;

  // threshold through the doorway from room 61's north wall
  addFloor(-23.6, -22.0, -663.6, -663.2, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H62, -676.6, -663.6, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H62, -676.6, -663.6, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -676.6, -676.2, H62, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 63
  // the room-62 side of the shared wall with room 61, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -663.62, -663.60, H62, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H62, H62 + 0.4, -676.6, -663.6, [], M.blackWall);   // ceiling

  // the floor — the live ceiling of work 62
  {
    const geo = new THREE.PlaneGeometry(R62.x1 - R62.x0, R62.z1 - R62.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture62, toneMapped: false }));
    m.position.set(R62.cx, 0.006, R62.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: soot along the plaster ceiling
  {
    const wallMat = sootCeilingWallMaterial();
    wallPanel(R62, H62, -1, wallMat);
    wallPanel(R62, H62, 1, wallMat);
  }

  // the warm candle light on the floor: ivory plaster, amber film, brown tar, the dark heart under the rose
  planeMesh(G.decal, 5.0, 5.0, glowRectMaterial(0xf4e9d6, 0.05, 0.5, 0.5, 2.0), { pos: [R62.cx, 0.02, R62.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 3.0, 0.70, glowRectMaterial(0xd8b070, 0.09, 0.5, 0.5, 1.8), { pos: [R62.cx - 1.25, 0.021, R62.cz - 1.10], rot: [-PI / 2, 0, 0.52], rawUv: true, order: 3 });
  planeMesh(G.decal, 1.9, 1.9, glowRectMaterial(0x241b14, 0.11, 0.5, 0.5, 1.8), { pos: [R62.cx - 0.05, 0.022, R62.cz - 0.55], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.60, 0.60, glowRectMaterial(0x8a5a2a, 0.09, 0.5, 0.5, 1.8), { pos: [R62.cx - 1.10, 0.022, R62.cz + 0.95], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.46, 0.46, glowRectMaterial(0xe8c88a, 0.08, 0.5, 0.5, 1.8), { pos: [R62.cx + 1.55, 0.022, R62.cz - 1.35], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 1.6, 0.44, glowRectMaterial(0xf1e6d2, 0.07, 0.5, 0.5, 1.8), { pos: [R62.cx - 0.1, 0.022, R62.cz + 0.1], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  // the light pool of the faint cool window at the upper left, and the soft shadow at the lower right
  planeMesh(G.decal, 4.0, 3.2, glowRectMaterial(0xdfe3ea, 0.06, 0.5, 0.5, 1.6), { pos: [R62.cx - 2.7, 0.021, R62.cz - 2.1], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 3.4, 2.6, glowRectMaterial(0x16130f, 0.10, 0.5, 0.5, 1.6), { pos: [R62.cx + 2.6, 0.021, R62.cz + 2.2], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // light on work 62 — one focused warm-white wash from above the ceiling plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfdf4e2, 0.24, 1.8), { pos: [R62.cx, 2.0, -676.185], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 62
  ao(-26.4, -663.63, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -669.9, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -669.9, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -676.21, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LXIX. ROOM 63 — THE SKIN-ON-A-COOLING-COPPER-POT ROOM */
  // North of the soot along the plaster ceiling: an old, thick red-copper pot seen
  // from straight above on a dark walnut table. Its rolled, hammered rim carries four rivets, three maker's punches,
  // long scratches and freckles of green verdigris; inside the shoulder edge a band of lathed inner wall drops to a
  // round surface of dark amber broth cooling under a thin translucent skin. Radial shrink wrinkles reach in from the
  // copper wall, concentric ripples lie in broken arcs, thin-film interference shifts the skin through silver, straw
  // gold, amber, copper red, violet, deep blue, teal and green, seventeen blisters wear rings of interference colour,
  // three thick cracks with branches and thirty hairlines part the skin onto the deep liquid, a wooden spoon swept a
  // lane of pleats from the upper left to the lower right, and a fingertip drew an arc of fine folds at the lower
  // right. The floor is the same pot surface, quietly alive.
  const R63 = { x0: -32.0, x1: -20.8, z0: -688.8, z1: -676.2, cx: -26.4, cz: -682.5 };
  const H63 = 5.4;

  // threshold through the doorway from room 62's north wall
  addFloor(-23.6, -22.0, -676.2, -675.8, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H63, -689.2, -676.2, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H63, -689.2, -676.2, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -689.2, -688.8, H63, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 64
  // the room-63 side of the shared wall with room 62, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -676.22, -676.20, H63, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H63, H63 + 0.4, -689.2, -676.2, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 63
  {
    const geo = new THREE.PlaneGeometry(R63.x1 - R63.x0, R63.z1 - R63.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture63, toneMapped: false }));
    m.position.set(R63.cx, 0.006, R63.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the skin on a cooling copper pot
  {
    const wallMat = copperPotWallMaterial();
    wallPanel(R63, H63, -1, wallMat);
    wallPanel(R63, H63, 1, wallMat);
  }

  // the amber light on the floor: dark amber broth, the copper glow, the lamp's long wet reflection, the soft shadow
  planeMesh(G.decal, 5.0, 5.0, glowRectMaterial(0xffd9a0, 0.05, 0.5, 0.5, 2.0), { pos: [R63.cx, 0.02, R63.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 3.2, 1.0, glowRectMaterial(0xd8811e, 0.09, 0.5, 0.5, 1.8), { pos: [R63.cx - 1.15, 0.021, R63.cz - 1.05], rot: [-PI / 2, 0, 0.55], rawUv: true, order: 3 });
  planeMesh(G.decal, 1.2, 0.50, glowRectMaterial(0xffe2b0, 0.08, 0.5, 0.5, 1.8), { pos: [R63.cx - 0.6, 0.022, R63.cz - 0.55], rot: [-PI / 2, 0, 0.4], rawUv: true, order: 3 });
  planeMesh(G.decal, 1.6, 0.5, glowRectMaterial(0xd25e1a, 0.08, 0.5, 0.5, 1.8), { pos: [R63.cx + 1.55, 0.022, R63.cz + 1.45], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 0.9, 0.9, glowRectMaterial(0x7ad6c0, 0.06, 0.5, 0.5, 1.8), { pos: [R63.cx - 1.9, 0.022, R63.cz + 0.9], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  // the light pool of the lamp at the upper left, and the soft shadow at the lower right
  planeMesh(G.decal, 4.0, 3.2, glowRectMaterial(0xffe8c8, 0.07, 0.5, 0.5, 1.6), { pos: [R63.cx - 2.6, 0.021, R63.cz - 2.1], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 3.4, 2.6, glowRectMaterial(0x140c06, 0.10, 0.5, 0.5, 1.6), { pos: [R63.cx + 2.5, 0.021, R63.cz + 2.2], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // light on work 63 — one focused warm wash from above the pot plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff0d8, 0.24, 1.8), { pos: [R63.cx, 2.0, -688.785], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 63
  ao(-26.4, -676.23, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -682.5, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -682.5, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -688.81, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LXX. ROOM 64 — THE FIRST-TENDRIL-OVER-THE-FALLEN-WALL ROOM */
  // North of the skin on a cooling copper pot: the front of an old lime-plastered
  // brick wall after rain. A deep zigzag crack comes down from the top and stops where the lower wall has fallen
  // away; where the lime finish has peeled off the wall opens in steps — fine plaster, coarse sandy render, red
  // brick courses, three bricks missing to dark cavities. Pale young moss creeps along the damp joints and the mouth
  // of the crack, lichen discs sit on the lime, and from the fallen edge five young tendrils climb toward the shaft
  // of late afternoon sun at the upper right. The floor is the same wall surface, quietly alive.
  const R64 = { x0: -32.0, x1: -20.8, z0: -701.4, z1: -688.8, cx: -26.4, cz: -695.1 };
  const H64 = 5.4;

  // threshold through the doorway from room 63's north wall
  addFloor(-23.6, -22.0, -688.8, -688.4, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H64, -701.8, -688.8, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H64, -701.8, -688.8, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -701.8, -701.4, H64, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 65
  // the room-64 side of the shared wall with room 63, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -688.82, -688.80, H64, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H64, H64 + 0.4, -701.8, -688.8, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 64
  {
    const geo = new THREE.PlaneGeometry(R64.x1 - R64.x0, R64.z1 - R64.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture64, toneMapped: false }));
    m.position.set(R64.cx, 0.006, R64.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the first tendril over the fallen wall
  {
    const wallMat = firstTendrilWallMaterial();
    wallPanel(R64, H64, -1, wallMat);
    wallPanel(R64, H64, 1, wallMat);
  }

  // the late afternoon light on the floor: warm cream lime, the sun shaft at the upper right, moss along the fallen edge, the shadowed corner
  planeMesh(G.decal, 5.0, 5.0, glowRectMaterial(0xfff0d8, 0.05, 0.5, 0.5, 2.0), { pos: [R64.cx, 0.02, R64.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 3.2, 2.0, glowRectMaterial(0xffe2a8, 0.09, 0.5, 0.5, 1.8), { pos: [R64.cx + 1.75, 0.021, R64.cz - 1.85], rot: [-PI / 2, 0, 0.5], rawUv: true, order: 3 });
  planeMesh(G.decal, 1.4, 0.9, glowRectMaterial(0xfff6e2, 0.08, 0.5, 0.5, 1.8), { pos: [R64.cx + 0.95, 0.022, R64.cz - 1.25], rot: [-PI / 2, 0, 0.4], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.6, 0.55, glowRectMaterial(0x9fb45e, 0.07, 0.5, 0.5, 1.8), { pos: [R64.cx - 0.4, 0.022, R64.cz + 0.75], rot: [-PI / 2, 0, 0.05], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.2, 1.2, glowRectMaterial(0xa8522a, 0.06, 0.5, 0.5, 1.8), { pos: [R64.cx + 0.6, 0.022, R64.cz + 2.3], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  // the shadowed lower-left corner and the pale light pool of the upper right
  planeMesh(G.decal, 3.4, 2.6, glowRectMaterial(0x0e0c08, 0.10, 0.5, 0.5, 1.6), { pos: [R64.cx - 2.5, 0.021, R64.cz + 2.2], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 4.0, 3.2, glowRectMaterial(0xfff4e2, 0.07, 0.5, 0.5, 1.6), { pos: [R64.cx + 2.2, 0.021, R64.cz - 2.0], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // light on work 64 — one focused warm wash from above the wall plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff2dc, 0.22, 1.8), { pos: [R64.cx, 2.0, -701.385], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 64
  ao(-26.4, -688.83, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -695.1, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -695.1, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -701.41, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LXXI. ROOM 65 — THE LIGHT-INSIDE-THE-KEYHOLE ROOM */
  // North of the first tendril over the fallen wall: the dark oak face of a
  // closed door with an old brass escutcheon set into it. In the heart of the plate the keyhole — round bulb and
  // tapering slot — glows with warm afternoon light, and a narrow shaft takes the keyhole's own outline down and to
  // the right across the dark door and onto the floor, full of fine golden dust that glints only inside the light,
  // landing as a keyhole-shaped pool that touches the inner face of the door frame. The floor is the same plate
  // surface, quietly alive.
  const R65 = { x0: -32.0, x1: -20.8, z0: -714.0, z1: -701.4, cx: -26.4, cz: -707.7 };
  const H65 = 5.4;

  // threshold through the doorway from room 64's north wall
  addFloor(-23.6, -22.0, -701.4, -701.0, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H65, -714.4, -701.4, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H65, -714.4, -701.4, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -714.4, -714.0, H65, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 66
  // the room-65 side of the shared wall with room 64, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -701.42, -701.40, H65, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H65, H65 + 0.4, -714.4, -701.4, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 65
  {
    const geo = new THREE.PlaneGeometry(R65.x1 - R65.x0, R65.z1 - R65.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture65, toneMapped: false }));
    m.position.set(R65.cx, 0.006, R65.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the dark oak door, the brass escutcheon, the keyhole's shaft and its golden dust
  {
    const wallMat = keyholeLightWallMaterial();
    wallPanel(R65, H65, -1, wallMat);
    wallPanel(R65, H65, 1, wallMat);
  }

  // the warm keyhole light on the floor: a soft amber wash across the room, and the cool dark corner away from it
  planeMesh(G.decal, 5.4, 5.4, glowRectMaterial(0xffc97a, 0.05, 0.5, 0.5, 2.0), { pos: [R65.cx, 0.02, R65.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 3.4, 3.4, glowRectMaterial(0x2c3950, 0.09, 0.5, 0.5, 1.8), { pos: [R65.cx - 3.0, 0.021, R65.cz - 3.2], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // the keyhole-shaped pool of light on the floor, where the shaft lands (south-east of the room, as on the plate)
  planeMesh(G.decal, 1.7, 3.2, keyholePoolMaterial(0xffc46a, 0.62), { pos: [-22.49, 0.028, -703.35], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 3.4, 4.4, glowSpotMaterial(0xffb45a, 0.10, 2.0), { pos: [-22.49, 0.024, -703.55], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });

  // the shaft in the air: a faint warm veil falling from the keyhole on the plate to the pool on the floor
  {
    const A = new THREE.Vector3(-26.45, 1.94, -713.9);
    const B = new THREE.Vector3(-22.49, 0.05, -704.07);
    const ax = B.clone().sub(A).normalize();
    const side = ax.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
    const mkBeam = (wA, wB, color, op) => {
      const AL = A.clone().addScaledVector(side, -wA), AR = A.clone().addScaledVector(side, wA);
      const BL = B.clone().addScaledVector(side, -wB), BR = B.clone().addScaledVector(side, wB);
      const bm = beamMaterial(color, op);
      beamMats.push(bm);
      quad(G.dyn, [[BL.x, BL.y, BL.z], [BR.x, BR.y, BR.z], [AR.x, AR.y, AR.z], [AL.x, AL.y, AL.z]], bm, [1, 1]);
    };
    mkBeam(0.26, 0.60, 0xffd08a, 0.075);
    mkBeam(0.07, 0.22, 0xfff0cc, 0.055);
  }

  // golden dust motes drifting in the shaft between the keyhole and the pool
  const dust65 = (() => {
    const N = 150;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    const A = new THREE.Vector3(-26.45, 1.94, -713.9);
    const B = new THREE.Vector3(-22.49, 0.06, -704.07);
    const ax = B.clone().sub(A); const len = ax.length(); ax.normalize();
    const side = ax.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
    const upv = side.clone().cross(ax).normalize();
    let sd = 6565;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const t = rnd();
      const rad = (0.05 + 0.52 * t) * Math.sqrt(rnd());
      const ang = rnd() * Math.PI * 2;
      const p = A.clone().addScaledVector(ax, len * t)
        .addScaledVector(side, Math.cos(ang) * rad)
        .addScaledVector(upv, Math.sin(ang) * rad * 0.8);
      base[i * 3] = p.x; base[i * 3 + 1] = p.y; base[i * 3 + 2] = p.z;
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffc978, size: 0.036, map: tex.glow, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 65 — one focused warm wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff0d8, 0.22, 1.8), { pos: [R65.cx, 2.0, -713.985], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 65
  ao(-26.4, -701.43, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -707.7, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -707.7, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -714.01, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LXXII. ROOM 66 — THE ROTATION-BENEATH-STILL-WATER ROOM */
  // North of the light inside the keyhole: a still night water surface seen from
  // above, deepening from a silvered band at the top to the black-blue abyss at the bottom. Beneath the almost
  // mirror-like surface seven vortices turn at different depths, unspooling fine logarithmic-spiral threads that
  // refract under the faintest ripples, and where two vortices overlap their phases slip past each other into thin
  // moiré fringes; the ripples fold the light into a fine caustic net that sinks into the dark, and one small warm
  // pearl sits in the core of the deepest rotation. The floor is the same plate surface, quietly alive.
  const R66 = { x0: -32.0, x1: -20.8, z0: -726.6, z1: -714.0, cx: -26.4, cz: -720.3 };
  const H66 = 5.4;

  // threshold through the doorway from room 65's north wall
  addFloor(-23.6, -22.0, -714.0, -713.6, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H66, -727.0, -714.0, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H66, -727.0, -714.0, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -727.0, -726.6, H66, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 67
  // the room-66 side of the shared wall with room 65, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -714.02, -714.00, H66, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H66, H66 + 0.4, -727.0, -714.0, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 66
  {
    const geo = new THREE.PlaneGeometry(R66.x1 - R66.x0, R66.z1 - R66.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture66, toneMapped: false }));
    m.position.set(R66.cx, 0.006, R66.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the seven vortices beneath the still water, their interference and the refracted caustic net
  {
    const wallMat = stillWaterWallMaterial();
    wallPanel(R66, H66, -1, wallMat);
    wallPanel(R66, H66, 1, wallMat);
  }

  // the cool teal light on the floor: a soft deep-water wash across the room and the darker corner away from the surface
  planeMesh(G.decal, 5.6, 5.6, glowRectMaterial(0x3d95ad, 0.05, 0.5, 0.5, 2.0), { pos: [R66.cx, 0.02, R66.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 3.4, 3.4, glowRectMaterial(0x0a1c2e, 0.10, 0.5, 0.5, 1.8), { pos: [R66.cx + 2.8, 0.021, R66.cz - 3.0], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint warm breath where the pearl sits in the deepest rotation (lower left of the plate)
  planeMesh(G.decal, 1.6, 1.6, glowSpotMaterial(0xffd8a0, 0.10, 1.8), { pos: [R66.cx - 1.4, 0.023, R66.cz + 1.5], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // pale cyan motes drifting slowly in the deep water of the room
  const dust66 = (() => {
    const N = 130;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 6666;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R66.x0 + 0.5 + rnd() * (R66.x1 - R66.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R66.z0 + 0.6 + rnd() * (R66.z1 - R66.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0x9fdcf0, size: 0.032, map: tex.glow, transparent: true, opacity: 0.42,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 66 — one focused cool wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xcfefff, 0.20, 1.8), { pos: [R66.cx, 2.0, -726.585], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 66
  ao(-26.4, -714.03, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -720.3, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -720.3, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -726.61, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LXXIII. ROOM 67 — THE UNFOLDED-PLEATS-OF-LIGHT ROOM */
  // North of the rotation beneath still water: a pleated veil of light hangs across
  // deep indigo — golden champagne ridges in a raking light from the upper left, amber from a lamp behind the veil
  // through the valleys, a thin film interfering along the creases and a second grating a few degrees off beating
  // against the first in lozenges of moiré. About two-fifths of the way down lies a long unfolded band where the
  // pleats never fold and light rests on one calm surface; at the right the hem curves and eighteen beams spill into
  // the dark. The floor is the same plate surface, quietly alive.
  const R67 = { x0: -32.0, x1: -20.8, z0: -739.2, z1: -726.6, cx: -26.4, cz: -732.9 };
  const H67 = 5.4;

  // threshold through the doorway from room 66's north wall
  addFloor(-23.6, -22.0, -726.6, -726.2, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H67, -739.6, -726.6, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H67, -739.6, -726.6, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -739.6, -739.2, H67, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 68
  // the room-67 side of the shared wall with room 66, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -726.62, -726.60, H67, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H67, H67 + 0.4, -739.6, -726.6, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 67
  {
    const geo = new THREE.PlaneGeometry(R67.x1 - R67.x0, R67.z1 - R67.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture67, toneMapped: false }));
    m.position.set(R67.cx, 0.006, R67.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the pleated veil of light — its ridges, band, thin film, moiré, hem and fan of beams
  {
    const wallMat = unfoldedPleatsWallMaterial();
    wallPanel(R67, H67, -1, wallMat);
    wallPanel(R67, H67, 1, wallMat);
  }

  // the warm gold light on the floor: a soft amber wash across the room and the indigo corner away from it
  planeMesh(G.decal, 5.6, 5.6, glowRectMaterial(0xc9964e, 0.05, 0.5, 0.5, 2.0), { pos: [R67.cx, 0.02, R67.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 3.4, 3.4, glowRectMaterial(0x1a1540, 0.10, 0.5, 0.5, 1.8), { pos: [R67.cx - 2.8, 0.021, R67.cz + 3.0], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of gold where the band's light rests (the middle of the plate)
  planeMesh(G.decal, 2.4, 1.4, glowSpotMaterial(0xffd9a0, 0.09, 1.6), { pos: [R67.cx, 0.023, R67.cz + 0.9], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // golden motes drifting slowly in the light of the veil
  const dust67 = (() => {
    const N = 130;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 6767;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R67.x0 + 0.5 + rnd() * (R67.x1 - R67.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R67.z0 + 0.6 + rnd() * (R67.z1 - R67.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffd9a8, size: 0.032, map: tex.glow, transparent: true, opacity: 0.42,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 67 — one focused warm wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xffe6c0, 0.20, 1.8), { pos: [R67.cx, 2.0, -739.185], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 67
  ao(-26.4, -726.63, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -732.9, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -732.9, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -739.21, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LXXIV. ROOM 68 — THE RESONANCE-BETWEEN-TWO-PANES ROOM */
  // North of the unfolded pleats of light: two tall panes of glass stand face to
  // face in the deep blue-black dark and meet along one bright pearl seam — the thin air layer caught between them
  // thickens outward and light interferes in fringes of pearl, pale teal (left) and rose-amber (right), rings of a
  // standing resonance bow across the glass every 236 px, the seam is mirrored four times inside each pane, a slanted
  // window reflection drifts across the upper glass and green-blue cut edges wrap the window. The floor is the same
  // plate surface, quietly alive.
  const R68 = { x0: -32.0, x1: -20.8, z0: -751.8, z1: -739.2, cx: -26.4, cz: -745.5 };
  const H68 = 5.4;

  // threshold through the doorway from room 67's north wall
  addFloor(-23.6, -22.0, -739.6, -739.2, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H68, -752.2, -739.2, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H68, -752.2, -739.2, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -752.2, -751.8, H68, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 69
  // the room-68 side of the shared wall with room 67, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -739.62, -739.60, H68, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H68, H68 + 0.4, -752.2, -739.2, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 68
  {
    const geo = new THREE.PlaneGeometry(R68.x1 - R68.x0, R68.z1 - R68.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture68, toneMapped: false }));
    m.position.set(R68.cx, 0.006, R68.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the two panes of glass — their seam, interference fringes, resonance rings, ghosts and cut edges
  {
    const wallMat = twoPanesWallMaterial();
    wallPanel(R68, H68, -1, wallMat);
    wallPanel(R68, H68, 1, wallMat);
  }

  // the cool pearl light on the floor: a soft teal wash across the room and the indigo corner away from it
  planeMesh(G.decal, 5.6, 5.6, glowRectMaterial(0x9ad2dc, 0.05, 0.5, 0.5, 2.0), { pos: [R68.cx, 0.02, R68.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 3.4, 3.4, glowRectMaterial(0x14123a, 0.10, 0.5, 0.5, 1.8), { pos: [R68.cx - 2.8, 0.021, R68.cz + 3.0], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of pearl where the seam's light rests at the foot of the picture
  planeMesh(G.decal, 2.4, 1.4, glowSpotMaterial(0xffead2, 0.09, 1.6), { pos: [R68.cx, 0.023, R68.cz - 0.9], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // pearl motes drifting slowly in the light of the panes
  const dust68 = (() => {
    const N = 130;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 6868;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R68.x0 + 0.5 + rnd() * (R68.x1 - R68.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R68.z0 + 0.6 + rnd() * (R68.z1 - R68.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfff0dc, size: 0.032, map: tex.glow, transparent: true, opacity: 0.42,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 68 — one focused pearl wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff2e4, 0.20, 1.8), { pos: [R68.cx, 2.0, -751.785], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 68
  ao(-26.4, -739.63, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -745.5, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -745.5, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -751.81, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LXXV. ROOM 69 — THE CLOTH-OF-LIGHT-BENT-BY-WEIGHT ROOM */
  // North of the resonance between two panes: a cloth of light woven of
  // gold warp and pale blue weft on a loom tilted 9.5°, around four unseen weights strung down its middle — the
  // heaviest in the centre — bending the light into bright Einstein rings, the cloth turned over into a dense
  // rosette inside each ring, the threads bowing toward the weights in long arcs and distant sparkles bent into
  // small arcs. The floor is the same cloth, quietly alive.
  const R69 = { x0: -32.0, x1: -20.8, z0: -764.4, z1: -751.8, cx: -26.4, cz: -758.1 };
  const H69 = 5.4;

  // threshold through the doorway from room 68's north wall
  addFloor(-23.6, -22.0, -752.2, -751.8, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H69, -764.8, -751.8, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H69, -764.8, -751.8, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -764.8, -764.4, H69, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 70
  // the room-69 side of the shared wall with room 68, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -752.22, -752.20, H69, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H69, H69 + 0.4, -764.8, -751.8, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 69
  {
    const geo = new THREE.PlaneGeometry(R69.x1 - R69.x0, R69.z1 - R69.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture69, toneMapped: false }));
    m.position.set(R69.cx, 0.006, R69.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the cloth of light bent by weight — lens equation, Einstein rings, gold warp, blue weft, sparkles
  {
    const wallMat = lensWeaveWallMaterial();
    wallPanel(R69, H69, -1, wallMat);
    wallPanel(R69, H69, 1, wallMat);
  }

  // the gold and blue light on the floor: a soft gold wash across the room and a blue-violet corner away from it
  planeMesh(G.decal, 5.6, 5.6, glowRectMaterial(0xe8c988, 0.05, 0.5, 0.5, 2.0), { pos: [R69.cx, 0.02, R69.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 3.4, 3.4, glowRectMaterial(0x0c1440, 0.10, 0.5, 0.5, 1.8), { pos: [R69.cx - 2.8, 0.021, R69.cz + 3.0], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of pearl where the heaviest ring's light rests on the floor
  planeMesh(G.decal, 2.4, 1.4, glowSpotMaterial(0xfff0d4, 0.09, 1.6), { pos: [R69.cx, 0.023, R69.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // pearl motes drifting slowly in the light of the cloth
  const dust69 = (() => {
    const N = 130;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 6969;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R69.x0 + 0.5 + rnd() * (R69.x1 - R69.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R69.z0 + 0.6 + rnd() * (R69.z1 - R69.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfff0d8, size: 0.032, map: tex.glow, transparent: true, opacity: 0.42,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 69 — one focused warm pearl wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff4e2, 0.20, 1.8), { pos: [R69.cx, 2.0, -764.385], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 69
  ao(-26.4, -752.23, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -758.1, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -758.1, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -764.41, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LXXVI. ROOM 70 — THE BANDS-OF-LIGHT-TURNED-BY-CURVATURE ROOM */
  // North of the cloth of light bent by weight, and the second point of the eighth series: a single sphere of
  // constant curvature K = 1/R² where the two families of light bands run along its geodesics — 84 gold meridians
  // through the upper and lower poles, 56 pale blue geodesics through poles near the right edge and beyond the
  // left — crossing at an angle that is never the same twice, the blue family already turned at every point by the
  // geometric phase (holonomy) and the whole lattice twisting into a spiral around the gold poles, a small pearl at
  // every crossing and light gathering at the poles. The floor is the same sphere, quietly alive.
  const R70 = { x0: -32.0, x1: -20.8, z0: -777.0, z1: -764.4, cx: -26.4, cz: -770.7 };
  const H70 = 5.4;

  // threshold through the doorway from room 69's north wall
  addFloor(-23.6, -22.0, -764.8, -764.4, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H70, -777.4, -764.4, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H70, -777.4, -764.4, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -777.4, -777.0, H70, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 71
  // the room-70 side of the shared wall with room 69, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -764.82, -764.80, H70, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H70, H70 + 0.4, -777.4, -764.4, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 70
  {
    const geo = new THREE.PlaneGeometry(R70.x1 - R70.x0, R70.z1 - R70.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture70, toneMapped: false }));
    m.position.set(R70.cx, 0.006, R70.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the bands of light turned by curvature — sphere chart, gold meridians, blue geodesics, holonomy, pearls
  {
    const wallMat = bandsTurnedWallMaterial();
    wallPanel(R70, H70, -1, wallMat);
    wallPanel(R70, H70, 1, wallMat);
  }

  // the gold and blue light on the floor: a soft gold wash across the room and a blue-violet corner away from it
  planeMesh(G.decal, 5.6, 5.6, glowRectMaterial(0xe8c988, 0.05, 0.5, 0.5, 2.0), { pos: [R70.cx, 0.02, R70.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 3.4, 3.4, glowRectMaterial(0x0c1440, 0.10, 0.5, 0.5, 1.8), { pos: [R70.cx - 2.8, 0.021, R70.cz + 3.0], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of pearl where the crossing pearls of the sphere rest on the floor
  planeMesh(G.decal, 2.4, 1.4, glowSpotMaterial(0xfff0d4, 0.09, 1.6), { pos: [R70.cx, 0.023, R70.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // pearl motes drifting slowly in the light of the sphere
  const dust70 = (() => {
    const N = 130;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 7070;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R70.x0 + 0.5 + rnd() * (R70.x1 - R70.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R70.z0 + 0.6 + rnd() * (R70.z1 - R70.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfff0d8, size: 0.032, map: tex.glow, transparent: true, opacity: 0.42,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 70 — one focused warm pearl wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff4e2, 0.20, 1.8), { pos: [R70.cx, 2.0, -776.985], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 70
  ao(-26.4, -764.83, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -770.7, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -770.7, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -777.01, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LXXVII. ROOM 71 — THE BUNDLE-OF-LIGHT-BENT-BY-TIME ROOM */
  // North of the bands of light turned by curvature, and the third point of the eighth series: a medium in which
  // the very rate at which time flows differs from place to place — slowness n(x,y) = 1 + 0.90·S over four
  // slow-time wells and one slow river. From below, 110 gold rays climb and bend toward the slow; past each well
  // they curl inward, gather and scatter into caustic wings; equal-phase wavefronts cross the bundle every
  // 150 px of optical path, and 36 pale-blue rays seeping in from the right weave interference bands where the
  // two bundles overlap. The floor is the same field, quietly alive; either side wall is painted by that field.
  const R71 = { x0: -32.0, x1: -20.8, z0: -789.6, z1: -777.0, cx: -26.4, cz: -783.3 };
  const H71 = 5.4;

  // threshold through the doorway from room 70's north wall
  addFloor(-23.6, -22.0, -777.4, -777.0, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H71, -790.0, -777.0, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H71, -790.0, -777.0, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -790.0, -789.6, H71, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 72
  // the room-71 side of the shared wall with room 70, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -777.42, -777.40, H71, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H71, H71 + 0.4, -790.0, -777.0, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 71
  {
    const geo = new THREE.PlaneGeometry(R71.x1 - R71.x0, R71.z1 - R71.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture71, toneMapped: false }));
    m.position.set(R71.cx, 0.006, R71.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the bundle of light bent by time — slowness field, caustic, wavefronts, interference, motes
  {
    const wallMat = bundleBentWallMaterial(bundleFieldTextures());
    wallPanel(R71, H71, -1, wallMat);
    wallPanel(R71, H71, 1, wallMat);
  }

  // the gold and blue light on the floor: a soft gold wash across the room and a blue-violet corner away from it
  planeMesh(G.decal, 5.6, 5.6, glowRectMaterial(0xe8c988, 0.05, 0.5, 0.5, 2.0), { pos: [R71.cx, 0.02, R71.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 3.4, 3.4, glowRectMaterial(0x0c1440, 0.10, 0.5, 0.5, 1.8), { pos: [R71.cx - 2.8, 0.021, R71.cz + 3.0], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of pearl where the light of the bundle rests on the floor
  planeMesh(G.decal, 2.4, 1.4, glowSpotMaterial(0xfff0d4, 0.09, 1.6), { pos: [R71.cx, 0.023, R71.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // pearl motes drifting slowly in the light of the bundle
  const dust71 = (() => {
    const N = 130;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 7171;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R71.x0 + 0.5 + rnd() * (R71.x1 - R71.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R71.z0 + 0.6 + rnd() * (R71.z1 - R71.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfff0d8, size: 0.032, map: tex.glow, transparent: true, opacity: 0.42,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 71 — one focused warm pearl wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff4e2, 0.20, 1.8), { pos: [R71.cx, 2.0, -789.585], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 71
  ao(-26.4, -777.43, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -783.3, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -783.3, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -789.61, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LXXVIII. ROOM 72 — THE LIGHT-BETWEEN-TWO-WARPED-MIRRORS ROOM */
  // North of the bundle of light bent by time, and the fourth point of the eighth series: bending returns to the
  // surface of a mirror — two arcs of different curvature facing each other across a lens-shaped cavity (left
  // radius 1800 px, right 1200 px — 1.5x more bent — cavity 1100 px at its waist, g1g2 = 0.389 x 0.083 = 0.032).
  // 81 rays 170 px wide enter the lower gap and bounce nine times each (729 impacts), narrowing to their focus,
  // turning over and crossing the beams already laid; light leaving the left mirror is azure, leaving the right
  // gold, the entering beam pearl; where beams overlap their phases weave resonance fringes and each mirror glints
  // only where light touches it. The floor is the same field, quietly alive; either side wall is painted by it.
  const R72 = { x0: -32.0, x1: -20.8, z0: -802.2, z1: -789.6, cx: -26.4, cz: -795.9 };
  const H72 = 5.4;

  // threshold through the doorway from room 71's north wall
  addFloor(-23.6, -22.0, -790.0, -789.6, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H72, -802.6, -789.6, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H72, -802.6, -789.6, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -802.6, -802.2, H72, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 73
  // the room-72 side of the shared wall with room 71, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -789.62, -789.60, H72, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H72, H72 + 0.4, -802.6, -789.6, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 72
  {
    const geo = new THREE.PlaneGeometry(R72.x1 - R72.x0, R72.z1 - R72.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture72, toneMapped: false }));
    m.position.set(R72.cx, 0.006, R72.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: light between two warped mirrors — arcs, staircase of reflections, interference, caustic, motes
  {
    const wallMat = warpedMirrorWallMaterial(warpedMirrorFieldTextures());
    wallPanel(R72, H72, -1, wallMat);
    wallPanel(R72, H72, 1, wallMat);
  }

  // the azure and gold light on the floor: a soft pearl wash across the room, an azure corner on the left and a gold one on the right
  planeMesh(G.decal, 5.6, 5.6, glowRectMaterial(0xe8c988, 0.05, 0.5, 0.5, 2.0), { pos: [R72.cx, 0.02, R72.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x2a5a8c, 0.09, 0.5, 0.5, 1.8), { pos: [R72.cx - 3.0, 0.021, R72.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x8a6a2e, 0.09, 0.5, 0.5, 1.8), { pos: [R72.cx + 3.0, 0.021, R72.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of pearl where the light of the bundle rests on the floor
  planeMesh(G.decal, 2.4, 1.4, glowSpotMaterial(0xfff0d4, 0.09, 1.6), { pos: [R72.cx, 0.023, R72.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // pearl motes drifting slowly in the light of the bundle
  const dust72 = (() => {
    const N = 130;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 7272;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R72.x0 + 0.5 + rnd() * (R72.x1 - R72.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R72.z0 + 0.6 + rnd() * (R72.z1 - R72.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfff0d8, size: 0.032, map: tex.glow, transparent: true, opacity: 0.42,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 72 — one focused warm pearl wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff4e2, 0.20, 1.8), { pos: [R72.cx, 2.0, -802.185], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 72
  ao(-26.4, -789.63, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -795.9, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -795.9, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -802.21, 0, 1, 11.2, 0.72, 0.45);

  /* ============================================== LXXIX. ROOM 73 — THE STANDING-WAVES-ON-A-BREATHING-PLATE ROOM */
  // North of light between two warped mirrors, and the first point of the ninth series: light and mirrors are gone
  // and the plate itself trembles — a square resonance plate, 1600 px on a side, where two standing waves overlap:
  // mode (4, 2) and mode (2, 3), frequencies in the ratio 20 : 13, at this instant pressing with the weights 0.8090
  // and 0.5878. Where their sum is zero the nodal lines stand and sand has settled there; gold powder fills the
  // crests to +1.1875, azure sinks into the troughs to −1.1875, seven hairline contours at steps of 0.115 read the
  // amplitude and the left half mirrors the right with its sign turned over. The floor is the same field, quietly
  // alive; either side wall is painted by it.
  const R73 = { x0: -32.0, x1: -20.8, z0: -814.8, z1: -802.2, cx: -26.4, cz: -808.5 };
  const H73 = 5.4;

  // threshold through the doorway from room 72's north wall
  addFloor(-23.6, -22.0, -802.6, -802.2, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H73, -815.2, -802.2, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H73, -815.2, -802.2, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -815.2, -814.8, H73, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 74
  // the room-73 side of the shared wall with room 72, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -802.22, -802.20, H73, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H73, H73 + 0.4, -815.2, -802.2, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 73
  {
    const geo = new THREE.PlaneGeometry(R73.x1 - R73.x0, R73.z1 - R73.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture73, toneMapped: false }));
    m.position.set(R73.cx, 0.006, R73.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: standing waves on a breathing plate — nodal sand lines, gold crests, azure troughs, contours
  {
    const wallMat = standingWaveWallMaterial();
    wallPanel(R73, H73, -1, wallMat);
    wallPanel(R73, H73, 1, wallMat);
  }

  // the gold and azure light on the floor: a soft pearl wash across the room, an azure corner on the left and a gold one on the right
  planeMesh(G.decal, 5.6, 5.6, glowRectMaterial(0xe8c988, 0.05, 0.5, 0.5, 2.0), { pos: [R73.cx, 0.02, R73.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x2a5a8c, 0.09, 0.5, 0.5, 1.8), { pos: [R73.cx - 3.0, 0.021, R73.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x8a6a2e, 0.09, 0.5, 0.5, 1.8), { pos: [R73.cx + 3.0, 0.021, R73.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of pearl where the light of the plate rests on the floor
  planeMesh(G.decal, 2.4, 1.4, glowSpotMaterial(0xfff0d4, 0.09, 1.6), { pos: [R73.cx, 0.023, R73.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // pearl motes drifting slowly in the light of the plate
  const dust73 = (() => {
    const N = 130;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 7373;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R73.x0 + 0.5 + rnd() * (R73.x1 - R73.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R73.z0 + 0.6 + rnd() * (R73.z1 - R73.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfff0d8, size: 0.032, map: tex.glow, transparent: true, opacity: 0.42,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 73 — one focused warm pearl wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff4e2, 0.20, 1.8), { pos: [R73.cx, 2.0, -814.785], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 73
  ao(-26.4, -802.23, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -808.5, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -808.5, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -814.81, 0, 1, 11.2, 0.72, 0.45);
  /* ============================================== LXXX. ROOM 74 — THE WHERE-TWO-RESONANT-RINGS-MEET ROOM */
  // North of the standing-waves-on-a-breathing-plate room, and the second point of the ninth series: the square
  // plate is rounded and doubled. Two circular resonance plates of equal size (radius 660 px) lie with different
  // centres — ring A upper left, ring B lower right — each holding the other's centre, and ring in the Bessel
  // modes (3, 2) and (5, 2): frequencies in the ratio 1.59787, weights equal, 0.7071 each. Where their sum is zero
  // 560,000 grains of sand have settled; gold powder rises over the crests to +0.7490, azure sinks into the troughs
  // to −1.0314; eight hairline contours at steps of 0.115 read the amplitude; in the lens the two waves weave a
  // nodal web that belongs to neither alone, and the whole sheet mirrors about the line joining the two centres.
  // The floor is the same field, quietly alive; either side wall is painted by it.
  const R74 = { x0: -32.0, x1: -20.8, z0: -827.4, z1: -814.8, cx: -26.4, cz: -821.1 };
  const H74 = 5.4;

  // threshold through the doorway from room 73's north wall
  addFloor(-23.6, -22.0, -815.2, -814.8, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H74, -827.8, -814.8, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H74, -827.8, -814.8, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -827.8, -827.4, H74, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 75
  // the room-74 side of the shared wall with room 73, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -814.82, -814.80, H74, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H74, H74 + 0.4, -827.8, -814.8, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 74
  {
    const geo = new THREE.PlaneGeometry(R74.x1 - R74.x0, R74.z1 - R74.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture74, toneMapped: false }));
    m.position.set(R74.cx, 0.006, R74.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: two overlapping Bessel standing-wave plates — nodal sand lines, gold crests, azure troughs,
  // eight contours
  {
    const wallMat = twoRingsWallMaterial();
    wallPanel(R74, H74, -1, wallMat);
    wallPanel(R74, H74, 1, wallMat);
  }

  // the gold and azure light on the floor: a soft pearl wash across the room, an azure corner on the left and a gold one on the right
  planeMesh(G.decal, 5.6, 5.6, glowRectMaterial(0xe8c988, 0.05, 0.5, 0.5, 2.0), { pos: [R74.cx, 0.02, R74.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x2a5a8c, 0.09, 0.5, 0.5, 1.8), { pos: [R74.cx - 3.0, 0.021, R74.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x8a6a2e, 0.09, 0.5, 0.5, 1.8), { pos: [R74.cx + 3.0, 0.021, R74.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of pearl where the light of the plate rests on the floor
  planeMesh(G.decal, 2.4, 1.4, glowSpotMaterial(0xfff0d4, 0.09, 1.6), { pos: [R74.cx, 0.023, R74.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // pearl motes drifting slowly in the light of the plate
  const dust74 = (() => {
    const N = 130;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 7474;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R74.x0 + 0.5 + rnd() * (R74.x1 - R74.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R74.z0 + 0.6 + rnd() * (R74.z1 - R74.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfff0d8, size: 0.032, map: tex.glow, transparent: true, opacity: 0.42,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 74 — one focused warm pearl wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff4e2, 0.20, 1.8), { pos: [R74.cx, 2.0, -827.385], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 74
  ao(-26.4, -814.83, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -821.1, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -821.1, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -827.41, 0, 1, 11.2, 0.72, 0.45);
  /* ============================================== LXXXI. ROOM 75 — THE KNOTS-OF-THREE-STRINGS ROOM */
  // North of the where-two-resonant-rings-meet room, and the third point of the ninth series: the plate drops a
  // dimension to three taut one-dimensional strings hung along the three axes of a dark room corner. String X runs
  // along x with 7 half-waves (six nodes) at tension 1, string Y along y with 5 (four nodes) at tension 1, string Z
  // along z with 3 (two nodes) at tension 9: frequencies 7 : 5 : 9. The three strings' centres push one point —
  // P(τ) = (−cos 9τ, −cos(7τ + 0.5004), −cos(5τ + 0.2145)) — a three-dimensional Lissajous knot that touches the
  // six walls, its envelope, 42 times, while each wall holds the knot's 2D Lissajous shadow (9 × 7, 7 × 5, 9 × 5)
  // in gold where the light is toward the viewer and azure where it is away, and beads of sand sit on the twelve
  // standing-wave nodes. The floor is the same plate, quietly alive; either side wall is painted by it.
  const R75 = { x0: -32.0, x1: -20.8, z0: -840.0, z1: -827.4, cx: -26.4, cz: -833.7 };
  const H75 = 5.4;

  // threshold through the doorway from room 74's north wall
  addFloor(-23.6, -22.0, -827.8, -827.4, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H75, -840.4, -827.4, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H75, -840.4, -827.4, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -840.4, -840.0, H75, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 76
  // the room-75 side of the shared wall with room 74, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -827.42, -827.40, H75, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H75, H75 + 0.4, -840.4, -827.4, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 75
  {
    const geo = new THREE.PlaneGeometry(R75.x1 - R75.x0, R75.z1 - R75.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture75, toneMapped: false }));
    m.position.set(R75.cx, 0.006, R75.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: three taut strings along the axes, the 3D Lissajous knot and its gold and azure shadows
  {
    const wall75Tex = new THREE.Texture(images["wall75"] || images["75"]);
    wall75Tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    wall75Tex.needsUpdate = true;
    const wallMat = threeStringsWallMaterial(wall75Tex);
    wallPanel(R75, H75, -1, wallMat);
    wallPanel(R75, H75, 1, wallMat);
  }

  // the gold and azure light on the floor: a soft pearl wash across the room, an azure corner on the left and a gold one on the right
  planeMesh(G.decal, 5.6, 5.6, glowRectMaterial(0xe8c988, 0.05, 0.5, 0.5, 2.0), { pos: [R75.cx, 0.02, R75.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x2a5a8c, 0.09, 0.5, 0.5, 1.8), { pos: [R75.cx - 3.0, 0.021, R75.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x8a6a2e, 0.09, 0.5, 0.5, 1.8), { pos: [R75.cx + 3.0, 0.021, R75.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of pearl where the light of the plate rests on the floor
  planeMesh(G.decal, 2.4, 1.4, glowSpotMaterial(0xfff0d4, 0.09, 1.6), { pos: [R75.cx, 0.023, R75.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // pearl motes drifting slowly in the light of the plate
  const dust75 = (() => {
    const N = 130;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 7575;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R75.x0 + 0.5 + rnd() * (R75.x1 - R75.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R75.z0 + 0.6 + rnd() * (R75.z1 - R75.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfff0d8, size: 0.032, map: tex.glow, transparent: true, opacity: 0.42,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 75 — one focused warm pearl wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff4e2, 0.20, 1.8), { pos: [R75.cx, 2.0, -839.985], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 75
  ao(-26.4, -827.43, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -833.7, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -833.7, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -840.01, 0, 1, 11.2, 0.72, 0.45);
  /* ============================================== LXXXII. ROOM 76 — THE ACROSS-THE-COLUMN-OF-AIR ROOM */
  // North of the knots-of-three-strings room, and the fourth point of the ninth series: the plate returns as two
  // plates held apart by a column of air. At the two ends of a closed resonant tube (radius 1, length 2.9), y = +1.45
  // (membrane A) and y = −1.45 (membrane B), two circular membranes ring in the same (3, 3) Bessel standing wave —
  // three nodal diameters and two nodal circles (r = 0.49021, 0.74997) with 940,000 grains of sand on the nodal
  // lines — their amplitudes coupled through the column's pressure: p(y) = P cos(πy/L), u(y) = U sin(πy/L). Struck
  // on A, energy crosses the column to B and returns: a beat every 14 s. The floor is the same plate, quietly alive;
  // either side wall is painted by it.
  const R76 = { x0: -32.0, x1: -20.8, z0: -852.6, z1: -840.0, cx: -26.4, cz: -846.3 };
  const H76 = 5.4;

  // threshold through the doorway from room 75's north wall
  addFloor(-23.6, -22.0, -840.4, -840.0, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H76, -853.0, -840.0, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H76, -853.0, -840.0, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -853.0, -852.6, H76, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 77
  // the room-76 side of the shared wall with room 75, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -840.02, -840.00, H76, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H76, H76 + 0.4, -853.0, -840.0, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 76
  {
    const geo = new THREE.PlaneGeometry(R76.x1 - R76.x0, R76.z1 - R76.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture76, toneMapped: false }));
    m.position.set(R76.cx, 0.006, R76.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: two circular membranes closing a column of air and the light of its pressure and flow
  {
    const wall76Tex = new THREE.Texture(images["wall76"] || images["76"]);
    wall76Tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    wall76Tex.needsUpdate = true;
    const wallMat = columnOfAirWallMaterial(wall76Tex);
    wallPanel(R76, H76, -1, wallMat);
    wallPanel(R76, H76, 1, wallMat);
  }

  // the gold and azure light on the floor: a soft pearl wash across the room, an azure corner on the left and a gold one on the right
  planeMesh(G.decal, 5.6, 5.6, glowRectMaterial(0xe8c988, 0.05, 0.5, 0.5, 2.0), { pos: [R76.cx, 0.02, R76.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x2a5a8c, 0.09, 0.5, 0.5, 1.8), { pos: [R76.cx - 3.0, 0.021, R76.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x8a6a2e, 0.09, 0.5, 0.5, 1.8), { pos: [R76.cx + 3.0, 0.021, R76.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of pearl where the light of the plate rests on the floor
  planeMesh(G.decal, 2.4, 1.4, glowSpotMaterial(0xfff0d4, 0.09, 1.6), { pos: [R76.cx, 0.023, R76.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // pearl motes drifting slowly in the light of the plate
  const dust76 = (() => {
    const N = 130;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 7676;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R76.x0 + 0.5 + rnd() * (R76.x1 - R76.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R76.z0 + 0.6 + rnd() * (R76.z1 - R76.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfff0d8, size: 0.032, map: tex.glow, transparent: true, opacity: 0.42,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 76 — one focused warm pearl wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff4e2, 0.20, 1.8), { pos: [R76.cx, 2.0, -852.585], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 76
  ao(-26.4, -840.01, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -846.3, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -846.3, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -852.61, 0, 1, 11.2, 0.72, 0.45);
  /* ============================================== LXXXIII. ROOM 77 — THE TWO-PENDULUMS-ON-A-SHARED-BEAM ROOM */
  // North of the across-the-column-of-air room, and the fifth point of the ninth series: one elastic beam lies level in
  // the dark (x ∈ [−1.90, 1.90] at y = 2.00) and two pendulums hang side by side from it — pivots at x = −0.70 and +0.70,
  // strings 4.80, bobs of radius 0.16. Coupled through the beam's twist — θ̈_A + ω₀²θ_A + κ(θ_A − θ_B) = 0, θ̈_B + ω₀²θ_B +
  // κ(θ_B − θ_A) = 0, ω₀ = 2π/6 rad/s, ω_a = ω₀ + 2π/T, κ = 0.5706914 at T = 14.0 s — released on A at 0.38 rad they beat:
  // energy crosses to B and back (|θ_B| peaks at 0.3737 rad at 6.202 s) and the motion repeats every 3T = 42 s. The still
  // plate opens that 42 s long exposure over the gold fan of A and the azure fan of B (overlapping across 712.6 px), with
  // 41,664 grains of resonant powder on the beam. The floor is the same plate, quietly alive; either side wall is painted by it.
  const R77 = { x0: -32.0, x1: -20.8, z0: -865.2, z1: -852.6, cx: -26.4, cz: -858.9 };
  const H77 = 5.4;

  // threshold through the doorway from room 76's north wall
  addFloor(-23.6, -22.0, -853.0, -852.6, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H77, -865.6, -852.6, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H77, -865.6, -852.6, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -865.6, -865.2, H77, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 78
  // the room-77 side of the shared wall with room 76, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -852.62, -852.60, H77, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H77, H77 + 0.4, -865.6, -852.6, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 77
  {
    const geo = new THREE.PlaneGeometry(R77.x1 - R77.x0, R77.z1 - R77.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture77, toneMapped: false }));
    m.position.set(R77.cx, 0.006, R77.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: two pendulums hanging from one elastic beam, their long-exposure fans of gold and azure light
  {
    const wall77Tex = new THREE.Texture(images["wall77"] || images["77"]);
    wall77Tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    wall77Tex.needsUpdate = true;
    const wallMat = twoPendulumsWallMaterial(wall77Tex);
    wallPanel(R77, H77, -1, wallMat);
    wallPanel(R77, H77, 1, wallMat);
  }

  // the gold and azure light on the floor: a soft pearl wash across the room, an azure corner on the left and a gold one on the right
  planeMesh(G.decal, 5.6, 5.6, glowRectMaterial(0xe8c988, 0.05, 0.5, 0.5, 2.0), { pos: [R77.cx, 0.02, R77.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x2a5a8c, 0.09, 0.5, 0.5, 1.8), { pos: [R77.cx - 3.0, 0.021, R77.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x8a6a2e, 0.09, 0.5, 0.5, 1.8), { pos: [R77.cx + 3.0, 0.021, R77.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of pearl where the light of the plate rests on the floor
  planeMesh(G.decal, 2.4, 1.4, glowSpotMaterial(0xfff0d4, 0.09, 1.6), { pos: [R77.cx, 0.023, R77.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // pearl motes drifting slowly in the light of the plate
  const dust77 = (() => {
    const N = 130;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 7777;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R77.x0 + 0.5 + rnd() * (R77.x1 - R77.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R77.z0 + 0.6 + rnd() * (R77.z1 - R77.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfff0d8, size: 0.032, map: tex.glow, transparent: true, opacity: 0.42,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 77 — one focused warm pearl wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff4e2, 0.20, 1.8), { pos: [R77.cx, 2.0, -865.185], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 77
  ao(-26.4, -852.61, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -858.9, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -858.9, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -865.21, 0, 1, 11.2, 0.72, 0.45);
  /* ============================================== LXXXIV. ROOM 78 — THE WHERE-THE-EMPTY-SITE-SHINES ROOM */
  // North of the two-pendulums-on-a-shared-beam room, and the first point of the tenth series: a 256 x 256
  // Abelian sandpile (BTW) filled from empty with fixed seed 78092. At the instant t* it first becomes recurrent —
  // the 145,348th grain, mean height <z> = 2.11815 against the critical line 17/8 = 2.125 — 4,797 of 65,536 sites
  // (7.32%) are empty, z = 0, and each is turned into a cold white star (0.760, 0.875, 1.000); z = 1 · 2 · 3 become
  // three steps of darkness from deepest bronze to dimmed ivory; and the 14,967,398 topplings of the fill (centre
  // 474, corner 1) lie over the plate as a heavy amber exposure e = (topplings / 489)^2.7 — the heart burns and the
  // rim cools. The floor is the same plate, quietly alive; either side wall is painted by it.
  const R78 = { x0: -32.0, x1: -20.8, z0: -877.8, z1: -865.2, cx: -26.4, cz: -871.5 };
  const H78 = 5.4;

  // threshold through the doorway from room 77's north wall
  addFloor(-23.6, -22.0, -865.6, -865.2, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H78, -878.2, -865.2, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H78, -878.2, -865.2, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -878.2, -877.8, H78, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 79
  // the room-78 side of the shared wall with room 77, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -865.22, -865.20, H78, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H78, H78 + 0.4, -878.2, -865.2, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 78
  {
    const geo = new THREE.PlaneGeometry(R78.x1 - R78.x0, R78.z1 - R78.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture78, toneMapped: false }));
    m.position.set(R78.cx, 0.006, R78.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the square sandpile plate thick with cold stars, amber in the heart, bronze at the corners
  {
    const wall78Tex = new THREE.Texture(images["wall78"] || images["78"]);
    wall78Tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    wall78Tex.needsUpdate = true;
    const wallMat = emptySiteWallMaterial(wall78Tex);
    wallPanel(R78, H78, -1, wallMat);
    wallPanel(R78, H78, 1, wallMat);
  }

  // the amber heart and the bronze corners on the floor: a soft amber wash across the room, a cool bronze shadow at each corner
  planeMesh(G.decal, 5.4, 5.4, glowRectMaterial(0xc98a3c, 0.06, 0.5, 0.5, 2.2), { pos: [R78.cx, 0.02, R78.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x35507a, 0.08, 0.5, 0.5, 1.8), { pos: [R78.cx - 3.1, 0.021, R78.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x6b532c, 0.08, 0.5, 0.5, 1.8), { pos: [R78.cx + 3.1, 0.021, R78.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of cold starlight where the plate rests on the floor
  planeMesh(G.decal, 2.4, 1.4, glowSpotMaterial(0xdfe8ff, 0.10, 1.6), { pos: [R78.cx, 0.023, R78.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // cold star dust drifting slowly in the light of the plate
  const dust78 = (() => {
    const N = 130;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 7878;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R78.x0 + 0.5 + rnd() * (R78.x1 - R78.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R78.z0 + 0.6 + rnd() * (R78.z1 - R78.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xeaf1ff, size: 0.032, map: tex.glow, transparent: true, opacity: 0.42,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 78 — one focused warm wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff0d8, 0.20, 1.8), { pos: [R78.cx, 2.0, -877.785], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 78
  ao(-26.4, -865.21, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -871.5, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -871.5, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -877.81, 0, 1, 11.2, 0.72, 0.45);
  /* ============================================== LXXXV. ROOM 79 — THE WHAT-THE-ROOM-SAID-INSTEAD ROOM */
  // North of the where-the-empty-site-shines room, and the second point of the tenth series: fifteen
  // horizontal bands hang one below another on a dark plate. A synthetic voice — 110 Hz, 45 harmonics, six
  // vowels gliding through 1.6 s — is played back into a room of three numbers (Lx 4.20, Ly 3.10, Lz 2.40 m,
  // T60 0.50 s, 20,265 modes below 1,800 Hz) and recorded again, fifteen times: X_n = H^n·X0. Band I is the
  // room's first answer, its formants still rippling over the room's comb; going down, the waves dissolve and
  // the lines thin until band XV keeps one thin thread at 1,568.7 Hz (|H|'s highest peak, on a clump of 96
  // modes within ±2 Hz). Spectral entropy falls 6.70 → 3.23 bit and the lines above −20 dB fall 72 → 8. The
  // floor is the same plate, quietly alive; either side wall is painted by it.
  const R79 = { x0: -32.0, x1: -20.8, z0: -890.4, z1: -877.8, cx: -26.4, cz: -884.1 };
  const H79 = 5.4;

  // threshold through the doorway from room 78's north wall
  addFloor(-23.6, -22.0, -878.2, -877.8, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H79, -890.8, -877.8, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H79, -890.8, -877.8, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -890.8, -890.4, H79, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 80
  // the room-79 side of the shared wall with room 78, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -877.82, -877.80, H79, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H79, H79 + 0.4, -890.8, -877.8, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 79
  {
    const geo = new THREE.PlaneGeometry(R79.x1 - R79.x0, R79.z1 - R79.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture79, toneMapped: false }));
    m.position.set(R79.cx, 0.006, R79.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the fifteen spectrogram bands on their dark plate, bronze through ivory to cold white
  {
    const wall79Tex = new THREE.Texture(images["wall79"] || images["79"]);
    wall79Tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    wall79Tex.needsUpdate = true;
    const wallMat = roomSaidWallMaterial(wall79Tex);
    wallPanel(R79, H79, -1, wallMat);
    wallPanel(R79, H79, 1, wallMat);
  }

  // the bronze of the bands and the cool white of the surviving thread on the floor: a soft bronze wash across the room, a cool shade at the left, an ivory one at the right
  planeMesh(G.decal, 5.4, 5.4, glowRectMaterial(0xc69d6b, 0.06, 0.5, 0.5, 2.2), { pos: [R79.cx, 0.02, R79.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x5a6b86, 0.08, 0.5, 0.5, 1.8), { pos: [R79.cx - 3.1, 0.021, R79.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x8a7a5e, 0.08, 0.5, 0.5, 1.8), { pos: [R79.cx + 3.1, 0.021, R79.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of cold light where the one surviving line rests on the floor
  planeMesh(G.decal, 2.4, 1.4, glowSpotMaterial(0xdfe8ff, 0.10, 1.6), { pos: [R79.cx, 0.023, R79.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // bronze motes of air drifting slowly in the light of the plate
  const dust79 = (() => {
    const N = 130;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 7979;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R79.x0 + 0.5 + rnd() * (R79.x1 - R79.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R79.z0 + 0.6 + rnd() * (R79.z1 - R79.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffe6c4, size: 0.032, map: tex.glow, transparent: true, opacity: 0.40,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 79 — one focused warm wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff0dc, 0.20, 1.8), { pos: [R79.cx, 2.0, -890.385], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 79
  ao(-26.4, -877.81, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -884.1, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -884.1, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -890.41, 0, 1, 11.2, 0.72, 0.45);
  /* ============================================== LXXXVI. ROOM 80 — THE WHERE-THE-PATTERN-BEGAN-ITSELF ROOM */
  // North of the what-the-room-said-instead room, and the first point of the eleventh series: a uniform dark
  // plate of 540 x 720 cells under the Gray–Scott reaction–diffusion (D_u 1.0, D_v 0.5, F 0.0545, k 0.062,
  // reflective edges). The uniform state u = 1, v = 0 is linearly stable — no seed, no pattern. One 16 x 16
  // seed at the centre with ±1% noise; at t* = 8,000 steps the coral covers 7.59% of the plate, its leading
  // rim at 139.8 cells, the edges still darkness (edge v = 0.0000), the dominant wavelength 17.28 cells
  // (57.6 px) — a spacing set by reaction rates and diffusion, not by the size of the box. Ridges cool from
  // bronze to ivory; eight contour lines of v trace their flanks; only the youngest rim — cells covered
  // within the last 1,600 steps — burns amber. The floor is the same plate, quietly alive; either side
  // wall is painted by it.
  const R80 = { x0: -32.0, x1: -20.8, z0: -903.0, z1: -890.4, cx: -26.4, cz: -896.7 };
  const H80 = 5.4;

  // threshold through the doorway from room 79's north wall
  addFloor(-23.6, -22.0, -890.8, -890.4, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H80, -903.4, -890.4, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H80, -903.4, -890.4, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -903.4, -903.0, H80, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 81
  // the room-80 side of the shared wall with room 79, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -890.42, -890.40, H80, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H80, H80 + 0.4, -903.4, -890.4, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 80
  {
    const geo = new THREE.PlaneGeometry(R80.x1 - R80.x0, R80.z1 - R80.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture80, toneMapped: false }));
    m.position.set(R80.cx, 0.006, R80.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the coral medallion of reaction–diffusion ridges on its dark plate, bronze through ivory to amber
  {
    const wall80Tex = new THREE.Texture(images["wall80"] || images["80"]);
    wall80Tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    wall80Tex.needsUpdate = true;
    const wallMat = roomPatternWallMaterial(wall80Tex);
    wallPanel(R80, H80, -1, wallMat);
    wallPanel(R80, H80, 1, wallMat);
  }

  // the bronze of the ridges and the amber of the growing rim on the floor: a soft bronze wash across the room, a deep-earth shade at the left, an ivory one at the right
  planeMesh(G.decal, 5.4, 5.4, glowRectMaterial(0xc69d6b, 0.06, 0.5, 0.5, 2.2), { pos: [R80.cx, 0.02, R80.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x6a4b2e, 0.08, 0.5, 0.5, 1.8), { pos: [R80.cx - 3.1, 0.021, R80.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x8a7a5e, 0.08, 0.5, 0.5, 1.8), { pos: [R80.cx + 3.1, 0.021, R80.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of amber where the growing rim burns on the floor
  planeMesh(G.decal, 2.4, 1.6, glowSpotMaterial(0xffa040, 0.12, 1.6), { pos: [R80.cx, 0.023, R80.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // amber motes of air drifting slowly in the light of the plate
  const dust80 = (() => {
    const N = 130;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 8080;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R80.x0 + 0.5 + rnd() * (R80.x1 - R80.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R80.z0 + 0.6 + rnd() * (R80.z1 - R80.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffd9a0, size: 0.032, map: tex.glow, transparent: true, opacity: 0.40,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 80 — one focused warm wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff0dc, 0.20, 1.8), { pos: [R80.cx, 2.0, -902.985], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 80
  ao(-26.4, -890.41, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -896.7, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -896.7, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -903.01, 0, 1, 11.2, 0.72, 0.45);
  /* ============================================== LXXXVII. ROOM 81 — THE PAGE-WHERE-ONLY-ONE-LINE-MAKES-SENSE ROOM */
  // North of the where-the-pattern-began-itself room, and the second point of the eleventh series: one page
  // of Borges's Library of Babel stood upright — 40 columns x 80 rows = 3,200 cells, twenty-five symbols,
  // none of them drawn. Seventy-nine rows are i.i.d. uniform noise from a seed of 1941; only row j = 50 (the
  // golden place) is a 25 x 25 English bigram Markov chain tempered to 1.300 bit/symbol. What shines is only
  // the difference between neighbouring cells: on each of the 6,280 boundaries the surprisal s = -log2 P(x'|x)
  // becomes brightness (s / log2 25)^1.6, and the 5 x 5 code distance only sets how far up the bronze-to-ivory
  // ramp it may rise. The grammar row is the darkest line of all (mean b 0.152, 6.6 times darker than the
  // random 1.000), and only inside its 40 cells (0.963% of the plate) does the light of redundancy turn
  // ivory. The floor is the same page, quietly alive; either side wall is painted by it.
  const R81 = { x0: -32.0, x1: -20.8, z0: -915.6, z1: -903.0, cx: -26.4, cz: -909.3 };
  const H81 = 5.4;

  // threshold through the doorway from room 80's north wall
  addFloor(-23.6, -22.0, -903.4, -903.0, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H81, -916.0, -903.0, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H81, -916.0, -903.0, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -916.0, -915.6, H81, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 82
  // the room-81 side of the shared wall with room 80, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -903.02, -903.00, H81, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H81, H81 + 0.4, -916.0, -903.0, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 81
  {
    const geo = new THREE.PlaneGeometry(R81.x1 - R81.x0, R81.z1 - R81.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture81, toneMapped: false }));
    m.position.set(R81.cx, 0.006, R81.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the page of the Library of Babel on its dark plate — a lattice of difference, bronze through ivory, one ivory row
  {
    const wall81Tex = new THREE.Texture(images["wall81"] || images["81"]);
    wall81Tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    wall81Tex.needsUpdate = true;
    const wallMat = roomPageWallMaterial(wall81Tex);
    wallPanel(R81, H81, -1, wallMat);
    wallPanel(R81, H81, 1, wallMat);
  }

  // the bronze of the lattice and the ivory of the one grammatical row on the floor: a soft bronze wash across the room, a deep-bronze shade at the left, an ivory one at the right
  planeMesh(G.decal, 5.4, 5.4, glowRectMaterial(0xc69d6b, 0.06, 0.5, 0.5, 2.2), { pos: [R81.cx, 0.02, R81.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x6a4b2e, 0.08, 0.5, 0.5, 1.8), { pos: [R81.cx - 3.1, 0.021, R81.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x9a8a6a, 0.07, 0.5, 0.5, 1.8), { pos: [R81.cx + 3.1, 0.021, R81.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of ivory where the one grammatical row glows on the floor
  planeMesh(G.decal, 2.4, 1.6, glowSpotMaterial(0xfff0dc, 0.10, 1.6), { pos: [R81.cx, 0.023, R81.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // ivory-bronze motes of air drifting slowly in the light of the page
  const dust81 = (() => {
    const N = 120;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 8181;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R81.x0 + 0.5 + rnd() * (R81.x1 - R81.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R81.z0 + 0.6 + rnd() * (R81.z1 - R81.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffdfae, size: 0.030, map: tex.glow, transparent: true, opacity: 0.38,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 81 — one focused warm wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff2e0, 0.20, 1.8), { pos: [R81.cx, 2.0, -915.585], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 81
  ao(-26.4, -903.01, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -909.3, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -909.3, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -915.61, 0, 1, 11.2, 0.72, 0.45);
  /* ============================================== LXXXVIII. ROOM 82 — THE SINGLE-LINE-TOUCHES-ITSELF ROOM */
  // North of the page-where-only-one-line-makes-sense room, and the first point of the twelfth series: a
  // closed trefoil in three dimensions — x(t) = sin t + 2 sin 2t, y(t) = cos t - 2 cos 2t, z(t) = -sin 3t,
  // 20,000 samples, arc length L = 28.8263. Its shadow crosses itself three times (an equilateral triangle
  // 753.4 px on a side; the strands stand 1.452 apart in z) and never pierces itself. Its light is curvature:
  // b = 0.20 + 0.80 u^1.25 across the ramp #35291F -> #6A4B2E -> #A57C50 -> #C69D6B -> #F3ECDD, so the six
  // bends burn ivory and the straight runs sink to dark bronze; each over-strand stays unbroken and each
  // under-strand is cut within 13 px. Total curvature tau = 13.9503 = 4.44052 pi, eleven per cent above the
  // 4 pi floor of the Fary-Milnor theorem; the faint circle behind it is the unknot's 2 pi. The floor is the
  // same plate, quietly alive; either side wall is painted by it.
  const R82 = { x0: -32.0, x1: -20.8, z0: -928.2, z1: -915.6, cx: -26.4, cz: -921.9 };
  const H82 = 5.4;

  // threshold through the doorway from room 81's north wall
  addFloor(-23.6, -22.0, -916.0, -915.6, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H82, -928.6, -915.6, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H82, -928.6, -915.6, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -928.6, -928.2, H82, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 83
  // the room-82 side of the shared wall with room 81, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -915.62, -915.60, H82, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H82, H82 + 0.4, -928.6, -915.6, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 82
  {
    const geo = new THREE.PlaneGeometry(R82.x1 - R82.x0, R82.z1 - R82.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture82, toneMapped: false }));
    m.position.set(R82.cx, 0.006, R82.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the trefoil on its dark plate — a bronze-to-ivory line of curvature, one faint 2 pi circle behind it
  {
    const wall82Tex = new THREE.Texture(images["wall82"] || images["82"]);
    wall82Tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    wall82Tex.needsUpdate = true;
    const wallMat = roomPageWallMaterial(wall82Tex);
    wallPanel(R82, H82, -1, wallMat);
    wallPanel(R82, H82, 1, wallMat);
  }

  // the bronze of the line and the ivory of its six bends on the floor: a soft bronze wash across the room, a deep-bronze shade at the left, an ivory one at the right
  planeMesh(G.decal, 5.4, 5.4, glowRectMaterial(0xa57c50, 0.06, 0.5, 0.5, 2.2), { pos: [R82.cx, 0.02, R82.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x6a4b2e, 0.08, 0.5, 0.5, 1.8), { pos: [R82.cx - 3.1, 0.021, R82.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0xc69d6b, 0.07, 0.5, 0.5, 1.8), { pos: [R82.cx + 3.1, 0.021, R82.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of ivory where the knot's light gathers on the floor
  planeMesh(G.decal, 2.4, 2.4, glowSpotMaterial(0xfff0dc, 0.10, 1.6), { pos: [R82.cx, 0.023, R82.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // bronze-ivory motes of air drifting slowly in the light of the line
  const dust82 = (() => {
    const N = 120;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 8282;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R82.x0 + 0.5 + rnd() * (R82.x1 - R82.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R82.z0 + 0.6 + rnd() * (R82.z1 - R82.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffe4b8, size: 0.030, map: tex.glow, transparent: true, opacity: 0.38,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 82 — one focused warm wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff2e0, 0.20, 1.8), { pos: [R82.cx, 2.0, -928.185], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 82
  ao(-26.4, -915.61, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -921.9, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -921.9, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -928.21, 0, 1, 11.2, 0.72, 0.45);
  /* ============================================== LXXXIX. ROOM 83 — THE-MOST-NUMEROUS ROOM */
  // North of the single-line-touches-itself room, and the first point of the thirteenth series: 129 lines of
  // light stand in a row on a dark plate, and the height and brightness of each follow the number of cases —
  // W(k) = C(128,k), S = k_B ln W(k). The outer lines (k = 0, 128) have one way each and are almost out; the
  // centre line (k = 64) has C(128,64) = 2.3951e37 ways and burns tallest and brightest, b = 0.10 + 0.90 s^1.6
  // across #35291F -> #6A4B2E -> #A57C50 -> #C69D6B -> #F3ECDD. From the right foot one thread climbs the
  // ridge — one account, 512 flips, seed 13, k 128 -> 104 -> 90 -> 70 -> 64 -> 68 -> 66, first at the summit
  // t = 188. The floor is the same plate, quietly alive; either side wall is painted by it.
  const R83 = { x0: -32.0, x1: -20.8, z0: -940.8, z1: -928.2, cx: -26.4, cz: -934.5 };
  const H83 = 5.4;

  // threshold through the doorway from room 82's north wall
  addFloor(-23.6, -22.0, -928.6, -928.2, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H83, -941.2, -928.2, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H83, -941.2, -928.2, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -941.2, -940.8, H83, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 84
  // the room-83 side of the shared wall with room 82, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -928.22, -928.20, H83, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H83, H83 + 0.4, -941.2, -928.2, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 83
  {
    const geo = new THREE.PlaneGeometry(R83.x1 - R83.x0, R83.z1 - R83.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture83, toneMapped: false }));
    m.position.set(R83.cx, 0.006, R83.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the mountain of cases on its dark plate — 129 bronze-to-ivory pillars, one thread climbing the ridge
  {
    const wall83Tex = new THREE.Texture(images["wall83"] || images["83"]);
    wall83Tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    wall83Tex.needsUpdate = true;
    const wallMat = roomPageWallMaterial(wall83Tex);
    wallPanel(R83, H83, -1, wallMat);
    wallPanel(R83, H83, 1, wallMat);
  }

  // the bronze of the pillars and the ivory of their summit on the floor: a soft bronze wash across the room, a deep-bronze shade at the left, an ivory one at the right
  planeMesh(G.decal, 5.4, 5.4, glowRectMaterial(0xa57c50, 0.06, 0.5, 0.5, 2.2), { pos: [R83.cx, 0.02, R83.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x6a4b2e, 0.08, 0.5, 0.5, 1.8), { pos: [R83.cx - 3.1, 0.021, R83.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0xc69d6b, 0.07, 0.5, 0.5, 1.8), { pos: [R83.cx + 3.1, 0.021, R83.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of ivory where the mountain's light gathers on the floor
  planeMesh(G.decal, 2.4, 2.4, glowSpotMaterial(0xfff0dc, 0.10, 1.6), { pos: [R83.cx, 0.023, R83.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // bronze-ivory motes of air drifting slowly in the light of the pillars
  const dust83 = (() => {
    const N = 120;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 8383;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R83.x0 + 0.5 + rnd() * (R83.x1 - R83.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R83.z0 + 0.6 + rnd() * (R83.z1 - R83.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffe4b8, size: 0.030, map: tex.glow, transparent: true, opacity: 0.38,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 83 — one focused warm wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff2e0, 0.20, 1.8), { pos: [R83.cx, 2.0, -940.785], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 83
  ao(-26.4, -928.21, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -934.5, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -934.5, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -940.81, 0, 1, 11.2, 0.72, 0.45);
  /* ============================================== XC. ROOM 84 — THE-ONE-STEP-MEMORY ROOM */
  // North of the-most-numerous room, and the second point of the thirteenth series: on a dark plate 1,024
  // arrows stand in a 32 x 32 grid, each remembering only the direction of the one before it — 0.59525 stay,
  // 0.19925 turn +/-45, 0.00125 slip to any of the other five directions; lam2 = 0.874014, h = 1.433227
  // bits/step. An arrow's brightness is the surprise of its step, -log2 P: straight 0.7484 bits -> 0.30,
  // turn 2.3273 bits -> 0.78, slip 9.6439 bits -> 1.00, across #35291F -> #6A4B2E -> #A57C50 -> #C69D6B ->
  // #F3ECDD. Seed 19: 619 straight, 203 +45, 194 -45, 8 slips at steps 45, 287, 334, 341, 608, 662, 904,
  // 934 — eight ivory flashes; above the grid an 8 x 8 table of light holds the rule itself. The floor is
  // the same plate, quietly alive; either side wall is painted by it.
  const R84 = { x0: -32.0, x1: -20.8, z0: -953.4, z1: -940.8, cx: -26.4, cz: -947.1 };
  const H84 = 5.4;

  // threshold through the doorway from room 83's north wall
  addFloor(-23.6, -22.0, -941.2, -940.8, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H84, -953.8, -940.8, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H84, -953.8, -940.8, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -953.8, -953.4, H84, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 85
  // the room-84 side of the shared wall with room 83, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -940.82, -940.80, H84, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H84, H84 + 0.4, -953.8, -940.8, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 84
  {
    const geo = new THREE.PlaneGeometry(R84.x1 - R84.x0, R84.z1 - R84.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture84, toneMapped: false }));
    m.position.set(R84.cx, 0.006, R84.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: 1,024 arrows on their dark plate — mostly faint bronze, eight ivory slips, the 8 x 8 rule table above
  {
    const wall84Tex = new THREE.Texture(images["wall84"] || images["84"]);
    wall84Tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    wall84Tex.needsUpdate = true;
    const wallMat = roomPageWallMaterial(wall84Tex);
    wallPanel(R84, H84, -1, wallMat);
    wallPanel(R84, H84, 1, wallMat);
  }

  // the bronze of the arrows and the ivory of their slips on the floor: a soft bronze wash across the room, a deep-bronze shade at the left, an ivory one at the right
  planeMesh(G.decal, 5.4, 5.4, glowRectMaterial(0xa57c50, 0.06, 0.5, 0.5, 2.2), { pos: [R84.cx, 0.02, R84.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x6a4b2e, 0.08, 0.5, 0.5, 1.8), { pos: [R84.cx - 3.1, 0.021, R84.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0xc69d6b, 0.07, 0.5, 0.5, 1.8), { pos: [R84.cx + 3.1, 0.021, R84.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of ivory where the arrows' light gathers on the floor
  planeMesh(G.decal, 2.4, 2.4, glowSpotMaterial(0xfff0dc, 0.10, 1.6), { pos: [R84.cx, 0.023, R84.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // bronze-ivory motes of air drifting slowly in the light of the arrows
  const dust84 = (() => {
    const N = 120;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 8484;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R84.x0 + 0.5 + rnd() * (R84.x1 - R84.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R84.z0 + 0.6 + rnd() * (R84.z1 - R84.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffe4b8, size: 0.030, map: tex.glow, transparent: true, opacity: 0.38,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 84 — one focused warm wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff2e0, 0.20, 1.8), { pos: [R84.cx, 2.0, -953.385], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 84
  ao(-26.4, -940.81, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -947.1, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -947.1, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -953.41, 0, 1, 11.2, 0.72, 0.45);
  /* ============================================== XCI. ROOM 85 — THE-THREE-GATES ROOM */
  // North of the-one-step-memory room, and the closing point of the thirteenth series: on a dark plate
  // 1,024 arrows stand in a 32 x 32 grid. Down each row the brightness is the light through three gates,
  // b_r = sin^2(2 theta_r), theta_r = 90 r/31 — darkest at the ends, brightest at r 15, 16 (0.997435),
  // mirrored exactly. Across each column the direction is half the solid angle of a closed loop,
  // phi_c = 180 (1 - cos Theta_c), Theta_c = 90 c/31 — pointing up on the left (0), down on the right
  // (180), 49.54 and 55.99 in the two middle columns; 0.484375 mean, sum T 3.875. Above the grid a
  // ribbon of 32 gate bars repeats the brightness law exactly (top 312.36), across #35291F -> #6A4B2E
  // -> #A57C50 -> #C69D6B -> #F3ECDD. The floor is the same plate, quietly alive; either side wall is
  // painted by it.
  const R85 = { x0: -32.0, x1: -20.8, z0: -966.0, z1: -953.4, cx: -26.4, cz: -959.7 };
  const H85 = 5.4;

  // threshold through the doorway from room 84's north wall
  addFloor(-23.6, -22.0, -953.8, -953.4, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H85, -966.4, -953.4, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H85, -966.4, -953.4, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -966.4, -966.0, H85, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 86
  // the room-85 side of the shared wall with room 84, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -953.42, -953.40, H85, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H85, H85 + 0.4, -966.4, -953.4, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 85
  {
    const geo = new THREE.PlaneGeometry(R85.x1 - R85.x0, R85.z1 - R85.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture85, toneMapped: false }));
    m.position.set(R85.cx, 0.006, R85.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: 1,024 arrows on their dark plate — a bright band of bronze and ivory across the middle, the arrows turning from up to down, the ribbon of 32 gates above
  {
    const wall85Tex = new THREE.Texture(images["wall85"] || images["85"]);
    wall85Tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    wall85Tex.needsUpdate = true;
    const wallMat = roomPageWallMaterial(wall85Tex);
    wallPanel(R85, H85, -1, wallMat);
    wallPanel(R85, H85, 1, wallMat);
  }

  // the bronze band of the arrows and the ivory of the gates on the floor: a soft bronze wash across the room, a deep-bronze shade at the left, an ivory one at the right
  planeMesh(G.decal, 5.4, 5.4, glowRectMaterial(0xa57c50, 0.06, 0.5, 0.5, 2.2), { pos: [R85.cx, 0.02, R85.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x6a4b2e, 0.08, 0.5, 0.5, 1.8), { pos: [R85.cx - 3.1, 0.021, R85.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0xc69d6b, 0.07, 0.5, 0.5, 1.8), { pos: [R85.cx + 3.1, 0.021, R85.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of ivory where the arrows' light gathers on the floor
  planeMesh(G.decal, 2.4, 2.4, glowSpotMaterial(0xfff0dc, 0.10, 1.6), { pos: [R85.cx, 0.023, R85.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // bronze-ivory motes of air drifting slowly in the light of the arrows
  const dust85 = (() => {
    const N = 120;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 8585;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R85.x0 + 0.5 + rnd() * (R85.x1 - R85.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R85.z0 + 0.6 + rnd() * (R85.z1 - R85.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffe4b8, size: 0.030, map: tex.glow, transparent: true, opacity: 0.38,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 85 — one focused warm wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff2e0, 0.20, 1.8), { pos: [R85.cx, 2.0, -966.385], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 85
  ao(-26.4, -953.41, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -959.7, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -959.7, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -966.01, 0, 1, 11.2, 0.72, 0.45);
  /* ============================================== XCII. ROOM 86 — THE-SPLIT-ARROW ROOM */
  // The last room of the exhibition, north of the-three-gates room: on a dark plate 1,024 arrows stand in a
  // 32 x 32 grid. Across each column the parameter of the logistic map runs r_c = 3.40 + 0.60 c/31 (3.40 on
  // the left to 4.00 on the right); down each row the state runs x_j = (j + 0.5)/32. An arrow's brightness is
  // the share of time its column's orbit spends in that cell, b = 0.05 + 0.95 sqrt(rho) over 100,000 steps
  // after 10,000 (533 of 1,024 cells lit, max 0.7218) — so one bright arrow forks into two at 0.5000 each,
  // then four at 0.2500, then eight at 0.1250, the sum always one; past c = 9 the light spills like fog, at
  // c = 23 a period-3 window gathers it back into four bright cells, at c = 31 (r = 4) all 32 rows shine in a
  // smile. Its direction is the height the cell reaches next, phi = 180 (1 - f_{r_c}(x_j)). Above the grid a
  // ribbon of 32 Lyapunov exponents rises only over the chaotic columns (tallest 140 px at c = 31, deepest dip
  // 16.4 px at c = 5), across #35291F -> #6A4B2E -> #A57C50 -> #C69D6B -> #F3ECDD. The floor is the same
  // plate, quietly alive; either side wall is painted by it.
  const R86 = { x0: -32.0, x1: -20.8, z0: -978.6, z1: -966.0, cx: -26.4, cz: -972.3 };
  const H86 = 5.4;

  // threshold through the doorway from room 85's north wall
  addFloor(-23.6, -22.0, -966.4, -966.0, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H86, -979.0, -966.0, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H86, -979.0, -966.0, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -979.0, -978.6, H86, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 87
  // the room-86 side of the shared wall with room 85, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -966.02, -966.00, H86, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H86, H86 + 0.4, -979.0, -966.0, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 86
  {
    const geo = new THREE.PlaneGeometry(R86.x1 - R86.x0, R86.z1 - R86.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture86, toneMapped: false }));
    m.position.set(R86.cx, 0.006, R86.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: 1,024 arrows on their dark plate — arrows forking from one bright point to two, four, eight at the left, into fog, a period-3 window of four bright cells, a smile at the right edge; the ribbon of 32 exponents above
  {
    const wall86Tex = new THREE.Texture(images["wall86"] || images["86"]);
    wall86Tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    wall86Tex.needsUpdate = true;
    const wallMat = roomPageWallMaterial(wall86Tex);
    wallPanel(R86, H86, -1, wallMat);
    wallPanel(R86, H86, 1, wallMat);
  }

  // the bronze band of the arrows and the ivory of the bright cells on the floor: a soft bronze wash across the room, a deep-bronze shade at the left, a pale ivory one at the right
  planeMesh(G.decal, 5.4, 5.4, glowRectMaterial(0xa57c50, 0.06, 0.5, 0.5, 2.2), { pos: [R86.cx, 0.02, R86.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x6a4b2e, 0.08, 0.5, 0.5, 1.8), { pos: [R86.cx - 3.1, 0.021, R86.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0xc69d6b, 0.07, 0.5, 0.5, 1.8), { pos: [R86.cx + 3.1, 0.021, R86.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of ivory where the arrows' light gathers on the floor
  planeMesh(G.decal, 2.4, 2.4, glowSpotMaterial(0xfff0dc, 0.10, 1.6), { pos: [R86.cx, 0.023, R86.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // bronze-ivory motes of air drifting slowly in the light of the arrows
  const dust86 = (() => {
    const N = 120;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 8686;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R86.x0 + 0.5 + rnd() * (R86.x1 - R86.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R86.z0 + 0.6 + rnd() * (R86.z1 - R86.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffe4b8, size: 0.030, map: tex.glow, transparent: true, opacity: 0.38,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 86 — one focused warm wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff2e0, 0.20, 1.8), { pos: [R86.cx, 2.0, -978.585], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 86
  ao(-26.4, -966.01, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -972.3, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -972.3, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -978.61, 0, 1, 11.2, 0.72, 0.45);
  /* ============================================== XCIII. ROOM 87 — THE-THREE-CONTESTS ROOM */
  // The last room of the exhibition, north of the-split-arrow room: on a dark plate an equilateral triangle of
  // side 1,440 px holds 1,081 arrows on the lattice i + j + k = 48. At each point x = (i, j, k)/48 the replicator
  // of rock-paper-scissors pushes with velocity v = x (A0 x - x^T A0 x), A0 = [[0, -1, 1], [1, 0, -1], [-1, 1, 0]]:
  // each arrow's light is its speed s = ||v|| mapped b = 0.05 + 0.95 (s/s_max)^0.6 with s_max = 0.324398 at
  // (1, 23, 24)/48 (mean b 0.6604, 171 cells above 0.85), and its direction is the planar pull sum v_i V_i — the
  // flow winds counter-clockwise around the centre. At the exact centre (1/3, 1/3, 1/3) the speed is zero: one
  // dim dot at b = 0.05, the single quiet cell in the middle of the busiest plate. Over the field lie five slender
  // conserved rings x1 x2 x3 = c (0.004 . 0.010 . 0.020 . 0.030 . 0.036), ivory and bronze alternately (periods
  // 16.794 . 14.252 . 12.421 . 11.398 . 10.952). Across the top three small triangles show the three fates of
  // det A = a^3 - b^3: a spiral drawn in (+7, ESS), a closed loop (0, zero-sum), a spiral that escapes to the
  // corners (-7, heteroclinic). The floor is the same plate, quietly alive; either side wall is painted by it.
  const R87 = { x0: -32.0, x1: -20.8, z0: -991.2, z1: -978.6, cx: -26.4, cz: -984.9 };
  const H87 = 5.4;

  // threshold through the doorway from room 86's north wall
  addFloor(-23.6, -22.0, -979.0, -978.6, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H87, -991.6, -978.6, M.blackWall);                // west
  box(G.shell, -20.8, -20.4, 0, H87, -991.6, -978.6, M.blackWall);                // east
  wallZ(G.shell, -32.4, -20.4, -991.6, -991.2, H87, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 88
  // the room-87 side of the shared wall with room 86, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -978.62, -978.60, H87, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H87, H87 + 0.4, -991.6, -978.6, [], M.blackWall);   // ceiling

  // the floor — the live surface of work 87
  {
    const geo = new THREE.PlaneGeometry(R87.x1 - R87.x0, R87.z1 - R87.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture87, toneMapped: false }));
    m.position.set(R87.cx, 0.006, R87.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: 1,081 arrows of the rock-paper-scissors replicator on their dark plate, five ivory and bronze rings, three fate triangles det A = a^3 - b^3 above
  {
    const wall87Tex = new THREE.Texture(images["wall87"] || images["87"]);
    wall87Tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    wall87Tex.needsUpdate = true;
    const wallMat = roomPageWallMaterial(wall87Tex);
    wallPanel(R87, H87, -1, wallMat);
    wallPanel(R87, H87, 1, wallMat);
  }

  // the bronze band of the arrows and the ivory of the ring light on the floor: a soft bronze wash across the room, a deep-bronze shade at the left, a pale ivory one at the right
  planeMesh(G.decal, 5.4, 5.4, glowRectMaterial(0xa57c50, 0.06, 0.5, 0.5, 2.2), { pos: [R87.cx, 0.02, R87.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x6a4b2e, 0.08, 0.5, 0.5, 1.8), { pos: [R87.cx - 3.1, 0.021, R87.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0xc69d6b, 0.07, 0.5, 0.5, 1.8), { pos: [R87.cx + 3.1, 0.021, R87.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of ivory where the arrows' light gathers on the floor
  planeMesh(G.decal, 2.4, 2.4, glowSpotMaterial(0xfff0dc, 0.10, 1.6), { pos: [R87.cx, 0.023, R87.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // bronze-ivory motes of air drifting slowly in the light of the arrows
  const dust87 = (() => {
    const N = 120;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 8787;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R87.x0 + 0.5 + rnd() * (R87.x1 - R87.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R87.z0 + 0.6 + rnd() * (R87.z1 - R87.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffe4b8, size: 0.030, map: tex.glow, transparent: true, opacity: 0.38,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 87 — one focused warm wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff2e0, 0.20, 1.8), { pos: [R87.cx, 2.0, -991.185], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 87
  ao(-26.4, -978.61, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -984.9, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -984.9, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -991.21, 0, 1, 11.2, 0.72, 0.45);
  /* ============================================== XCIV. ROOM 88 — THE-TWO-MEMORIES ROOM */
  // North of the-three-contests room: on a dark plate a square 1,280 px on a side (x 260..1540, y 690..1970) holds
  // 1,681 arrows on the overlap plane (m1, m2) in [-1.1, 1.1]^2 of two memories. The terrain is the simplest T = 0
  // mean-field potential with the Onsager correction folded away, F(m1, m2) = 0.5 (m1^2 + m2^2) - 0.5 [g(m1 + m2) +
  // g(m1 - m2)], g(u) = u erf(u / sqrt(2 alpha)) + sqrt(alpha) sqrt(2/pi) exp(-u^2 / (2 alpha)), alpha = 0.05: four
  // wells at (m*, 0) and (0, +-m*), F = -0.500000; four saddles on the diagonals at (+-a, +-a), F = -0.339206 -- the
  // half-and-half fake memory; one peak at the centre, F = -0.178412. Each arrow points along -grad F and its light
  // is the speed s = ||grad F|| mapped b = 0.05 + 0.95 (s/s_max)^0.6 with s_max = 0.84853 at the four corners.
  // Eleven contour levels F = -0.49 .. 0.00 in ivory and bronze; the two diagonals m1 = +-m2 are the watershed.
  // Across the top, three small squares carry the same terrain and three cues: (0.75, 0.55) -> memory A, (0.62, 0.62)
  // -> the saddle, on the ridge, (0.55, 0.75) -> memory B. The floor is the same plate, quietly alive; either side
  // wall is painted by it.
  const R88 = { x0: -32.0, x1: -20.8, z0: -1003.8, z1: -991.2, cx: -26.4, cz: -997.5 };
  const H88 = 5.4;

  // threshold through the doorway from room 87's north wall
  addFloor(-23.6, -22.0, -991.6, -991.2, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H88, -1004.2, -991.2, M.blackWall);               // west
  box(G.shell, -20.8, -20.4, 0, H88, -1004.2, -991.2, M.blackWall);               // east
  wallZ(G.shell, -32.4, -20.4, -1004.2, -1003.8, H88, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 89
  // the room-88 side of the shared wall with room 87, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -991.22, -991.20, H88, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H88, H88 + 0.4, -1004.2, -991.2, [], M.blackWall);  // ceiling

  // the floor — the live surface of work 88
  {
    const geo = new THREE.PlaneGeometry(R88.x1 - R88.x0, R88.z1 - R88.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture88, toneMapped: false }));
    m.position.set(R88.cx, 0.006, R88.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: 1,681 arrows of the two-memory overlap plane on their dark plate, eleven ivory and bronze contours, three cue squares above
  {
    const wall88Tex = new THREE.Texture(images["wall88"] || images["88"]);
    wall88Tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    wall88Tex.needsUpdate = true;
    const wallMat = roomPageWallMaterial(wall88Tex);
    wallPanel(R88, H88, -1, wallMat);
    wallPanel(R88, H88, 1, wallMat);
  }

  // the bronze band of the arrows and the ivory of the contour light on the floor: a soft bronze wash across the room, a deep-bronze shade at the left, a pale ivory one at the right
  planeMesh(G.decal, 5.4, 5.4, glowRectMaterial(0xa57c50, 0.06, 0.5, 0.5, 2.2), { pos: [R88.cx, 0.02, R88.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x6a4b2e, 0.08, 0.5, 0.5, 1.8), { pos: [R88.cx - 3.1, 0.021, R88.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0xc69d6b, 0.07, 0.5, 0.5, 1.8), { pos: [R88.cx + 3.1, 0.021, R88.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of ivory where the arrows' light gathers on the floor
  planeMesh(G.decal, 2.4, 2.4, glowSpotMaterial(0xfff0dc, 0.10, 1.6), { pos: [R88.cx, 0.023, R88.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // bronze-ivory motes of air drifting slowly in the light of the arrows
  const dust88 = (() => {
    const N = 120;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 8888;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R88.x0 + 0.5 + rnd() * (R88.x1 - R88.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R88.z0 + 0.6 + rnd() * (R88.z1 - R88.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffe4b8, size: 0.030, map: tex.glow, transparent: true, opacity: 0.38,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 88 — one focused warm wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff2e0, 0.20, 1.8), { pos: [R88.cx, 2.0, -1003.785], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 88
  ao(-26.4, -991.21, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -997.5, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -997.5, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -1003.81, 0, 1, 11.2, 0.72, 0.45);
  /* ============================================== XCV. ROOM 89 — THE-UNSEEN-PATHS ROOM */
  // North of the-two-memories room: on a dark plate a square 1,280 px on a side (x 260..1540, y 690..1970) is the
  // plane of phase phi across and which-way knowledge D down. Five interference fringes run across it, phi(t) =
  // 2 pi (5t - 0.5), t = (x - 260)/1280 (period 256 px), and the brightness of every point is I(phi, D) = 0.5
  // (1 + V(D) cos phi), V(D) = sqrt(1 - D^2), b = 0.05 + 0.95 I^1.5: the top row is five knife-sharp fringes (bright
  // centres 388, 644, 900, 1156, 1412; dark centres 260, 516, 772, 1028, 1284, 1540), the bottom row one colour,
  // b = 0.385875, and every point of the square obeys V^2 + D^2 = 1. Across the top, three small 300 px plates
  // hold the same plate at D = 0, 0.6, 1 -- UNWATCHED (mean b 0.4532), HALF (0.4276), WATCHED (flat 0.3859). At
  // bottom left a quarter circle plots V against D (arc V = sqrt(1 - D^2), quarter disc pi/4 = 0.785398); at bottom
  // right the circle traced by 1 + e^{i delta} -- centre (1330, 2180), radius 150 px, origin (1180, 2180), twelve
  // dots every 30 degrees and a faint bronze fan, resultant r = 2 |cos(delta/2)|. The colour is washed toward slate
  // #6A686E with weight (1 - V)^1.6 as the share that adds runs out. The floor is the same plate, quietly alive;
  // either side wall is painted by it.
  const R89 = { x0: -32.0, x1: -20.8, z0: -1016.4, z1: -1003.8, cx: -26.4, cz: -1010.1 };
  const H89 = 5.4;

  // threshold through the doorway from room 88's north wall
  addFloor(-23.6, -22.0, -1004.2, -1003.8, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H89, -1016.8, -1003.8, M.blackWall);              // west
  box(G.shell, -20.8, -20.4, 0, H89, -1016.8, -1003.8, M.blackWall);              // east
  wallZ(G.shell, -32.4, -20.4, -1016.8, -1016.4, H89, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });  // north — the plate wall, doorway to room 90
  // the room-89 side of the shared wall with room 88, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -1003.82, -1003.80, H89, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H89, H89 + 0.4, -1016.8, -1003.8, [], M.blackWall);  // ceiling

  // the floor — the live surface of work 89
  {
    const geo = new THREE.PlaneGeometry(R89.x1 - R89.x0, R89.z1 - R89.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture89, toneMapped: false }));
    m.position.set(R89.cx, 0.006, R89.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: five fringes of the phase plate on their dark ground, a quarter circle V against D and the phasor circle below, three small plates above
  {
    const wall89Tex = new THREE.Texture(images["wall89"] || images["89"]);
    wall89Tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    wall89Tex.needsUpdate = true;
    const wallMat = roomPageWallMaterial(wall89Tex);
    wallPanel(R89, H89, -1, wallMat);
    wallPanel(R89, H89, 1, wallMat);
  }

  // the bronze of the fringes and the slate of the watched plate on the floor: a soft bronze wash across the room, a deep-bronze shade at the left, a pale ivory one at the right
  planeMesh(G.decal, 5.4, 5.4, glowRectMaterial(0xa57c50, 0.06, 0.5, 0.5, 2.2), { pos: [R89.cx, 0.02, R89.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x6a4b2e, 0.08, 0.5, 0.5, 1.8), { pos: [R89.cx - 3.1, 0.021, R89.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x6a686e, 0.07, 0.5, 0.5, 1.8), { pos: [R89.cx + 3.1, 0.021, R89.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of ivory where the fringes gather on the floor
  planeMesh(G.decal, 2.4, 2.4, glowSpotMaterial(0xfff0dc, 0.10, 1.6), { pos: [R89.cx, 0.023, R89.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // ivory-slate motes of air drifting slowly in the light of the fringes
  const dust89 = (() => {
    const N = 120;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 8989;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R89.x0 + 0.5 + rnd() * (R89.x1 - R89.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R89.z0 + 0.6 + rnd() * (R89.z1 - R89.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffe4b8, size: 0.030, map: tex.glow, transparent: true, opacity: 0.38,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 89 — one focused warm wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff2e0, 0.20, 1.8), { pos: [R89.cx, 2.0, -1016.385], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 89
  ao(-26.4, -1003.81, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -1010.1, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -1010.1, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -1016.41, 0, 1, 11.2, 0.72, 0.45);
  /* ============================================== XCVI. ROOM 90 — THE-THRESHOLD ROOM */
  // North of the-unseen-paths room: on a dark plate sits a square 1,280 px on a side (x 260..1540, y 560..1840)
  // holding 1,600 small arrows — Vicsek's self-driven particles — crossing a slope of noise that rises from left to
  // right. On an L = 20 square (population N = 1,600, density rho = 4, speed v = 0.03, neighbourhood r = 1) every
  // step each arrow takes the mean heading of its neighbours and adds a uniform angle noise, eta(x) = 0.5 + 5.0 x/L;
  // the colour of each arrow is its local alignment phi_i through six stops from slate #4A484E through #6A686E,
  // #6A4B2E, #A57C50, #C69D6B to ivory #F3ECDD. The left fifth is one flowing flock (phi 0.9114), the right fifth
  // slate dust (phi 0.0554), and the strip x 8..12 near the threshold eta_c = 3.1139 holds only 88 particles — an
  // empty winding river; global phi 0.556728, local mean 0.731685. Three small 300 px plates above fix eta 0.5, 3.0,
  // 5.0 (ORDERED 0.985371, THRESHOLD 0.566866, DISORDER 0.077144). Below: the curve phi(eta) through 14 measured
  // points to the floor sqrt(pi/(4N)) = 0.044311, and the phase ring at eta_c (r 0.459788, psi 52.834 degrees).
  // The floor is the same plate, quietly alive; either side wall is painted by it.
  const R90 = { x0: -32.0, x1: -20.8, z0: -1029.0, z1: -1016.4, cx: -26.4, cz: -1022.7 };
  const H90 = 5.4;

  // threshold through the doorway from room 89's north wall
  addFloor(-23.6, -22.0, -1016.8, -1016.4, M.floorDark);

  box(G.shell, -32.4, -32.0, 0, H90, -1029.4, -1016.4, M.blackWall);              // west
  box(G.shell, -20.8, -20.4, 0, H90, -1029.4, -1016.4, M.blackWall);              // east
  box(G.shell, -32.4, -20.4, 0, H90, -1029.4, -1029.0, M.blackWall);              // north — the plate wall (the last room)
  // the room-90 side of the shared wall with room 89, lined dark with the doorway left open
  wallZ(G.shell, -32.0, -20.8, -1016.42, -1016.40, H90, M.blackWall, { a0: -23.6, a1: -22.0, top: 2.7 });
  slab(G.shell, -32.4, -20.4, H90, H90 + 0.4, -1029.4, -1016.4, [], M.blackWall);  // ceiling

  // the floor — the live surface of work 90
  {
    const geo = new THREE.PlaneGeometry(R90.x1 - R90.x0, R90.z1 - R90.z0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: liveTexture90, toneMapped: false }));
    m.position.set(R90.cx, 0.006, R90.cz);
    m.rotation.x = -PI / 2;
    m.userData.floor = true;
    G.shell.add(m);
    floorMeshes.push(m);
  }

  // either side wall: the noise-slope flock on its dark ground, the phi(eta) curve and the phase ring below, three small plates above
  {
    const wall90Tex = new THREE.Texture(images["wall90"] || images["90"]);
    wall90Tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    wall90Tex.needsUpdate = true;
    const wallMat = roomPageWallMaterial(wall90Tex);
    wallPanel(R90, H90, -1, wallMat);
    wallPanel(R90, H90, 1, wallMat);
  }

  // the bronze of the arrows and the slate of the dust on the floor: a soft bronze wash across the room, an ivory shade at the ordered left, a slate one at the disorder right
  planeMesh(G.decal, 5.4, 5.4, glowRectMaterial(0xa57c50, 0.06, 0.5, 0.5, 2.2), { pos: [R90.cx, 0.02, R90.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 2 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0xffe2b4, 0.09, 0.5, 0.5, 1.8), { pos: [R90.cx - 3.1, 0.021, R90.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });
  planeMesh(G.decal, 2.6, 3.6, glowRectMaterial(0x6a686e, 0.07, 0.5, 0.5, 1.8), { pos: [R90.cx + 3.1, 0.021, R90.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // a faint pool of ivory where the ordered flock gathers on the floor
  planeMesh(G.decal, 2.4, 2.4, glowSpotMaterial(0xfff0dc, 0.10, 1.6), { pos: [R90.cx - 1.2, 0.023, R90.cz], rot: [-PI / 2, 0, 0], rawUv: true, order: 3 });

  // ivory-slate motes of air drifting slowly in the light of the arrows
  const dust90 = (() => {
    const N = 120;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    let sd = 9090;
    const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const x = R90.x0 + 0.5 + rnd() * (R90.x1 - R90.x0 - 1.0);
      const y = 0.25 + rnd() * 4.6;
      const z = R90.z0 + 0.6 + rnd() * (R90.z1 - R90.z0 - 1.2);
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xf2e6d0, size: 0.030, map: tex.glow, transparent: true, opacity: 0.38,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    G.dyn.add(pts);
    return { pts, base };
  })();

  // light on work 90 — one focused warm wash from above the plate
  planeMesh(G.decal, 4.6, 5.0, glowSpotMaterial(0xfff2e0, 0.20, 1.8), { pos: [R90.cx, 2.0, -1028.985], rot: [0, 0, 0], rawUv: true, order: 3 });

  // AO room 90
  ao(-26.4, -1016.81, 0, -1, 10.4, 0.72, 0.45);
  ao(-32.01, -1022.7, 1, 0, 12.0, 0.72, 0.45);
  ao(-20.79, -1022.7, -1, 0, 12.0, 0.72, 0.45);
  ao(-26.4, -1029.01, 0, 1, 11.2, 0.72, 0.45);




  /* ============================================================== ARTWORKS */

  const workInfo = {};

  function addArtwork(work, opts) {
    // opts: face: '+z' | '+x' | '-x' | '-z' ; center: [x,y,z] on the wall plane
    const [w, h] = opts.size;
    const [mx, my, mz] = opts.center;
    const g = new THREE.Group();
    G.art.add(g);

    let rotY = 0, nx = 0, nz = 1;
    if (opts.face === "+z") { rotY = 0; nx = 0; nz = 1; }
    if (opts.face === "-z") { rotY = PI; nx = 0; nz = -1; }
    if (opts.face === "+x") { rotY = PI / 2; nx = 1; nz = 0; }
    if (opts.face === "-x") { rotY = -PI / 2; nx = -1; nz = 0; }

    // slim dark frame (shadow-gap float frame), 5 cm proud of the wall
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.07, h + 0.07, 0.05), M.frame);
    frame.position.set(mx + nx * 0.025, my, mz + nz * 0.025);
    frame.rotation.y = rotY;
    g.add(frame);

    // the image itself, unlit so its colour is exactly the catalogue's
    let mat;
    if (work.live) {
      mat = new THREE.MeshBasicMaterial({ map: opts.liveTexture, toneMapped: true });
    } else {
      mat = new THREE.MeshBasicMaterial({ map: opts.texture, toneMapped: true, color: 0xfbfbfb });
    }
    const art = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    art.position.set(mx + nx * 0.056, my, mz + nz * 0.056);
    art.rotation.y = rotY;
    art.name = "work-" + work.id;
    g.add(art);
    artMeshes.push({ mesh: art, id: work.id });

    // tiny specular sheet (museum glass)
    const glare = planeMesh(g, w, h, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vUv; void main(){
        float g = smoothstep(0.0, 0.55, (vUv.x * 0.5 + (1.0 - vUv.y) * 0.55) - 0.72) * 0.06;
        gl_FragColor = vec4(vec3(1.0) * g, 1.0);
      }`,
    }), { pos: [mx + nx * 0.064, my, mz + nz * 0.064], rot: [0, rotY, 0], rawUv: true, order: 4 });

    // wall label, to the viewer's right of the work
    const labelTex = makeLabelTexture(work);
    const labelMat = new THREE.MeshBasicMaterial({
      map: labelTex, toneMapped: true, color: opts.labelTint || 0xffffff,
    });
    const [rx, rz] = rightOf(nx, nz);
    const lx = mx + rx * (w / 2 + 0.14 + 0.22) + nx * 0.024;
    const lz = mz + rz * (w / 2 + 0.14 + 0.22) + nz * 0.024;
    const label = planeMesh(g, 0.44, 0.229, labelMat, {
      pos: [lx, 1.24, lz], rot: [0, rotY, 0], rawUv: true,
    });

    const center = new THREE.Vector3(mx + nx * 0.056, my, mz + nz * 0.056);
    workInfo[work.id] = {
      id: work.id, mesh: art, center, normal: new THREE.Vector3(nx, 0, nz),
      width: w, height: h, frame, label,
    };
  }

  function rightOf(nx, nz) {
    // viewer looks along -normal; right = forward × up = (nz, -nx) in XZ
    // facing +Z (nz=1): right = +X → (1, 0)
    // facing -Z (nz=-1): right = -X → (-1, 0)
    // facing -X (nx=-1): right = -Z → (0,-1)
    // facing +X (nx=1): right = +Z → (0, 1)
    return [nz, -nx];
  }

  // textures for the still works (images arrive from the gallery; the first rooms
  // are loaded before the first frame, the rest are swapped in as they arrive)
  const artTextures = {};
  const placeholderCanvas = () => {
    const c = document.createElement("canvas");
    c.width = 8; c.height = 8;
    const x = c.getContext("2d");
    x.fillStyle = "#e7e3da"; x.fillRect(0, 0, 8, 8);
    return c;
  };
  const loadTex = (id) => {
    const t = new THREE.Texture(images[id] || placeholderCanvas());
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    t.needsUpdate = true;
    artTextures[id] = t;
    return t;
  };
  function setArtworkImage(id, img) {
    const info = workInfo[id];
    if (!img || !info) return false;
    const old = artTextures[id];
    // a fresh texture object: WebGL2 texture storage is immutable, so an image of a new
    // size cannot be pushed into the placeholder's storage — swap the material's map and
    // dispose the placeholder instead
    const t = new THREE.Texture(img);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = old ? old.anisotropy : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    t.needsUpdate = true;
    info.mesh.material.map = t;
    artTextures[id] = t;
    if (old) old.dispose();
    return true;
  }

  const [w01, w02, w03, w04, w05, w06, w07, w08, w09, w10, w11, w12, w13, w14, w15, w16, w17, w18, w19, w20, w21, w22, w23, w24, w25, w26, w27, w28, w29, w30, w31, w32, w33, w34, w35, w36, w37, w38, w39, w40, w41, w42, w43, w44, w45, w46, w47, w48, w49, w50, w51, w52, w53, w54, w55, w56, w57, w58, w59, w60, w61, w62, w63, w64, w65, w66, w67, w68, w69, w70, w71, w72, w73, w74, w75, w76, w77, w78, w79, w80, w81, w82, w83, w84, w85, w86, w87, w88, w89, w90] = WORKS;
  addArtwork(w01, { face: "+z", center: [0, 1.62, -14.3], size: [1.8, 2.4], texture: loadTex("01") });
  addArtwork(w02, { face: "-x", center: [16.6, 1.95, -10.6], size: [2.7, 2.7], liveTexture });
  addArtwork(w03, { face: "+z", center: [10.2, 1.62, -25.1], size: [1.8, 2.4], texture: loadTex("03") });
  addArtwork(w04, { face: "+x", center: [-2.8, 1.62, -22.6], size: [1.8, 2.4], texture: loadTex("04"), labelTint: 0x8f8b85 });
  addArtwork(w05, { face: "+z", center: [1.5, 1.62, -39.0], size: [1.8, 2.4], texture: loadTex("05") });
  addArtwork(w06, { face: "-x", center: [18.1, 1.62, -35.2], size: [1.8, 2.4], texture: loadTex("06") });
  addArtwork(w07, { face: "+z", center: [14.8, 1.62, -53.8], size: [1.8, 2.4], texture: loadTex("07") });
  addArtwork(w08, { face: "+z", center: [18.4, 1.62, -66.8], size: [1.8, 2.4], texture: loadTex("08") });
  addArtwork(w09, { face: "+x", center: [1.4, 1.62, -63.9], size: [1.8, 2.4], liveTexture: liveTexture09 });
  addArtwork(w10, { face: "+z", center: [5.6, 1.62, -84.8], size: [1.8, 2.4], texture: loadTex("10") });
  addArtwork(w11, { face: "+x", center: [-16.6, 1.62, -79.6], size: [1.8, 2.4], texture: loadTex("11") });
  addArtwork(w12, { face: "-z", center: [-10.2, 1.62, -55.0], size: [1.8, 2.4], texture: loadTex("12") });
  addArtwork(w13, { face: "+x", center: [-32.8, 1.62, -62.0], size: [1.8, 2.4], texture: loadTex("13") });
  addArtwork(w14, { face: "+z", center: [-26.4, 1.62, -83.4], size: [1.8, 2.4], texture: loadTex("14") });
  addArtwork(w15, { face: "+z", center: [-26.4, 1.62, -96.0], size: [1.8, 2.4], texture: loadTex("15") });
  addArtwork(w16, { face: "+z", center: [-26.4, 1.62, -108.6], size: [1.8, 2.4], texture: loadTex("16") });
  addArtwork(w17, { face: "+z", center: [-26.4, 1.62, -121.2], size: [1.8, 2.4], texture: loadTex("17") });
  addArtwork(w18, { face: "+z", center: [-26.4, 1.62, -133.4], size: [1.8, 2.4], texture: loadTex("18") });
  addArtwork(w19, { face: "+z", center: [-26.4, 1.62, -145.6], size: [1.8, 2.4], texture: loadTex("19") });
  addArtwork(w20, { face: "+z", center: [-26.4, 1.62, -157.8], size: [1.8, 2.4], texture: loadTex("20") });
  addArtwork(w21, { face: "+z", center: [-26.4, 1.62, -170.0], size: [1.8, 2.4], texture: loadTex("21") });
  addArtwork(w22, { face: "+z", center: [-26.4, 1.62, -182.2], size: [1.8, 2.4], texture: loadTex("22") });
  addArtwork(w23, { face: "+z", center: [-26.4, 1.62, -194.4], size: [1.8, 2.4], texture: loadTex("23") });
  addArtwork(w24, { face: "+z", center: [-26.4, 1.62, -206.6], size: [1.8, 2.4], texture: loadTex("24") });
  addArtwork(w25, { face: "+z", center: [-26.4, 1.62, -218.8], size: [1.8, 2.4], texture: loadTex("25") });
  addArtwork(w26, { face: "+z", center: [-26.4, 1.62, -231.0], size: [1.8, 2.4], texture: loadTex("26") });
  addArtwork(w27, { face: "+z", center: [-26.4, 1.62, -243.2], size: [1.8, 2.4], texture: loadTex("27") });
  addArtwork(w28, { face: "+z", center: [-26.4, 1.62, -255.4], size: [1.8, 2.4], texture: loadTex("28") });
  addArtwork(w29, { face: "+z", center: [-26.4, 1.62, -267.6], size: [1.8, 2.4], texture: loadTex("29") });
  addArtwork(w30, { face: "+z", center: [-26.4, 1.62, -279.8], size: [1.8, 2.4], texture: loadTex("30") });
  addArtwork(w31, { face: "+z", center: [-26.4, 1.62, -292.0], size: [1.8, 2.4], texture: loadTex("31") });
  addArtwork(w32, { face: "+z", center: [-26.4, 1.62, -304.2], size: [1.8, 2.4], texture: loadTex("32") });
  addArtwork(w33, { face: "+z", center: [-26.4, 1.62, -316.4], size: [1.8, 2.4], texture: loadTex("33") });
  addArtwork(w34, { face: "+z", center: [-26.4, 1.62, -328.6], size: [1.8, 2.4], texture: loadTex("34") });
  addArtwork(w35, { face: "+z", center: [-26.4, 1.62, -340.8], size: [1.8, 2.4], texture: loadTex("35") });
  addArtwork(w36, { face: "+z", center: [-26.4, 1.62, -353.0], size: [1.8, 2.4], texture: loadTex("36") });
  addArtwork(w37, { face: "+z", center: [-26.4, 1.62, -365.2], size: [1.8, 2.4], texture: loadTex("37") });
  addArtwork(w38, { face: "+z", center: [-26.4, 1.62, -377.4], size: [1.8, 2.4], texture: loadTex("38") });
  addArtwork(w39, { face: "+z", center: [-26.4, 1.62, -389.6], size: [1.8, 2.4], texture: loadTex("39") });
  addArtwork(w40, { face: "+z", center: [-26.4, 1.62, -401.8], size: [1.8, 2.4], texture: loadTex("40") });
  addArtwork(w41, { face: "+z", center: [-26.4, 1.62, -414.0], size: [1.8, 2.4], texture: loadTex("41") });
  addArtwork(w42, { face: "+z", center: [-26.4, 1.62, -426.2], size: [1.8, 2.4], texture: loadTex("42") });
  addArtwork(w43, { face: "+z", center: [-26.4, 1.62, -438.4], size: [1.8, 2.4], texture: loadTex("43") });
  addArtwork(w44, { face: "+z", center: [-26.4, 1.62, -450.6], size: [1.8, 2.4], texture: loadTex("44") });
  addArtwork(w45, { face: "+z", center: [-26.4, 1.62, -462.8], size: [1.8, 2.4], texture: loadTex("45") });
  addArtwork(w46, { face: "+z", center: [-26.4, 1.62, -475.0], size: [1.8, 2.4], texture: loadTex("46") });
  addArtwork(w47, { face: "+z", center: [-26.4, 1.62, -487.2], size: [1.8, 2.4], texture: loadTex("47") });
  addArtwork(w48, { face: "+z", center: [-26.4, 1.62, -499.8], size: [1.8, 2.4], texture: loadTex("48") });
  addArtwork(w49, { face: "+z", center: [-26.4, 1.62, -512.4], size: [1.8, 2.4], texture: loadTex("49") });
  addArtwork(w50, { face: "+z", center: [-26.4, 1.62, -525.0], size: [1.8, 2.4], texture: loadTex("50") });
  addArtwork(w51, { face: "+z", center: [-26.4, 1.62, -537.6], size: [1.8, 2.4], texture: loadTex("51") });
  addArtwork(w52, { face: "+z", center: [-26.4, 1.62, -550.2], size: [1.8, 2.4], texture: loadTex("52") });
  addArtwork(w53, { face: "+z", center: [-26.4, 1.62, -562.8], size: [1.8, 2.4], texture: loadTex("53") });
  addArtwork(w54, { face: "+z", center: [-26.4, 1.62, -575.4], size: [1.8, 2.4], texture: loadTex("54") });
  addArtwork(w55, { face: "+z", center: [-26.4, 1.62, -588.0], size: [1.8, 2.4], texture: loadTex("55") });
  addArtwork(w56, { face: "+z", center: [-26.4, 1.62, -600.6], size: [1.8, 2.4], texture: loadTex("56") });
  addArtwork(w57, { face: "+z", center: [-26.4, 1.62, -613.2], size: [1.8, 2.4], texture: loadTex("57") });
  addArtwork(w58, { face: "+z", center: [-26.4, 1.62, -625.8], size: [1.8, 2.4], texture: loadTex("58") });
  addArtwork(w59, { face: "+z", center: [-26.4, 1.62, -638.4], size: [1.8, 2.4], texture: loadTex("59") });
  addArtwork(w60, { face: "+z", center: [-26.4, 1.62, -651.0], size: [1.8, 2.4], texture: loadTex("60") });
  addArtwork(w61, { face: "+z", center: [-26.4, 1.62, -663.6], size: [1.8, 2.4], texture: loadTex("61") });
  addArtwork(w62, { face: "+z", center: [-26.4, 1.62, -676.2], size: [1.8, 2.4], texture: loadTex("62") });
  addArtwork(w63, { face: "+z", center: [-26.4, 1.62, -688.8], size: [1.8, 2.4], texture: loadTex("63") });
  addArtwork(w64, { face: "+z", center: [-26.4, 1.62, -701.4], size: [1.8, 2.4], texture: loadTex("64") });
  addArtwork(w65, { face: "+z", center: [-26.4, 1.62, -714.0], size: [1.8, 2.4], texture: loadTex("65") });
  addArtwork(w66, { face: "+z", center: [-26.4, 1.62, -726.6], size: [1.8, 2.4], texture: loadTex("66") });
  addArtwork(w67, { face: "+z", center: [-26.4, 1.62, -739.2], size: [1.8, 2.4], texture: loadTex("67") });
  addArtwork(w68, { face: "+z", center: [-26.4, 1.62, -751.8], size: [1.8, 2.4], texture: loadTex("68") });
  addArtwork(w69, { face: "+z", center: [-26.4, 1.62, -764.4], size: [1.8, 2.4], texture: loadTex("69") });
  addArtwork(w70, { face: "+z", center: [-26.4, 1.62, -777.0], size: [1.8, 2.4], texture: loadTex("70") });
  addArtwork(w71, { face: "+z", center: [-26.4, 1.62, -789.6], size: [1.8, 2.4], texture: loadTex("71") });
  addArtwork(w72, { face: "+z", center: [-26.4, 1.62, -802.2], size: [1.8, 2.4], texture: loadTex("72") });
  addArtwork(w73, { face: "+z", center: [-26.4, 1.62, -814.8], size: [1.8, 2.4], texture: loadTex("73") });
  addArtwork(w74, { face: "+z", center: [-26.4, 1.62, -827.4], size: [1.8, 2.4], texture: loadTex("74") });
  addArtwork(w75, { face: "+z", center: [-26.4, 1.62, -840.0], size: [1.8, 2.4], texture: loadTex("75") });
  addArtwork(w76, { face: "+z", center: [-26.4, 1.62, -852.6], size: [1.8, 2.4], texture: loadTex("76") });
  addArtwork(w77, { face: "+z", center: [-26.4, 1.62, -865.2], size: [1.8, 2.4], texture: loadTex("77") });
  addArtwork(w78, { face: "+z", center: [-26.4, 1.62, -877.8], size: [1.8, 2.4], texture: loadTex("78") });
  addArtwork(w79, { face: "+z", center: [-26.4, 1.62, -890.4], size: [1.8, 2.4], texture: loadTex("79") });
  addArtwork(w80, { face: "+z", center: [-26.4, 1.62, -903.0], size: [1.8, 2.4], texture: loadTex("80") });
  addArtwork(w81, { face: "+z", center: [-26.4, 1.62, -915.6], size: [1.8, 2.4], texture: loadTex("81") });
  addArtwork(w82, { face: "+z", center: [-26.4, 1.62, -928.2], size: [1.8, 2.4], texture: loadTex("82") });
  addArtwork(w83, { face: "+z", center: [-26.4, 1.62, -940.8], size: [1.8, 2.4], texture: loadTex("83") });
  addArtwork(w84, { face: "+z", center: [-26.4, 1.62, -953.4], size: [1.8, 2.4], texture: loadTex("84") });
  addArtwork(w85, { face: "+z", center: [-26.4, 1.62, -966.0], size: [1.8, 2.4], texture: loadTex("85") });
  addArtwork(w86, { face: "+z", center: [-26.4, 1.62, -978.6], size: [1.8, 2.4], texture: loadTex("86") });
  addArtwork(w87, { face: "+z", center: [-26.4, 1.62, -991.2], size: [1.8, 2.4], texture: loadTex("87") });
  addArtwork(w88, { face: "+z", center: [-26.4, 1.62, -1003.8], size: [1.8, 2.4], texture: loadTex("88") });
  addArtwork(w89, { face: "+z", center: [-26.4, 1.62, -1016.4], size: [1.8, 2.4], texture: loadTex("89") });
  addArtwork(w90, { face: "+z", center: [-26.4, 1.62, -1029.0], size: [1.8, 2.4], texture: loadTex("90") });

  /* ------------------------------------------------- room marks & labels */

  function addMark(work, face, pos, w = 1.0, light = false) {
    const t = makeRoomMarkTexture(work, light);
    const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: true });
    const rotY = face === "+z" ? 0 : face === "-z" ? PI : face === "+x" ? PI / 2 : -PI / 2;
    planeMesh(G.art, w, w * (256 / 768), mat, { pos, rot: [0, rotY, 0], rawUv: true, order: 3 });
  }
  addMark(w01, "+z", [1.95, 1.62, -4.782], 1.05);
  addMark(w02, "+x", [8.120, 1.62, -13.55], 1.0);
  addMark(w03, "-z", [8.25, 1.62, -17.120], 1.0);
  addMark(w05, "-z", [3.35, 1.62, -30.618], 1.0);
  addMark(w06, "+x", [10.92, 1.62, -37.35], 1.0);
  addMark(w07, "-z", [17.0, 1.62, -43.812], 1.0);
  addMark(w08, "-z", [15.5, 1.62, -56.212], 1.0);
  addMark(w09, "-x", [10.988, 1.62, -62.6], 1.0);
  addMark(w10, "-z", [7.7, 1.62, -71.212], 1.0);
  addMark(w11, "-x", [-3.812, 1.62, -82.4], 1.0);
  addMark(w12, "-z", [-12.45, 1.62, -55.012], 1.0);
  addMark(w13, "+x", [-32.788, 1.62, -64.25], 1.0);
  addMark(w14, "+z", [-28.9, 1.62, -83.388], 1.0, true);
  addMark(w15, "+z", [-28.9, 1.62, -95.988], 1.0, true);
  addMark(w16, "+z", [-28.9, 1.62, -108.588], 1.0, true);
  addMark(w17, "+z", [-28.9, 1.62, -121.188], 1.0, true);
  addMark(w18, "+z", [-28.9, 1.62, -133.388], 1.0, true);
  addMark(w19, "+z", [-28.9, 1.62, -145.588], 1.0, true);
  addMark(w20, "+z", [-28.9, 1.62, -157.788], 1.0, true);
  addMark(w21, "+z", [-28.9, 1.62, -169.988], 1.0, true);
  addMark(w22, "+z", [-28.9, 1.62, -182.188], 1.0, true);
  addMark(w23, "+z", [-28.9, 1.62, -194.388], 1.0, true);
  addMark(w24, "+z", [-28.9, 1.62, -206.588], 1.0, true);
  addMark(w25, "+z", [-28.9, 1.62, -218.788], 1.0, true);
  addMark(w26, "+z", [-28.9, 1.62, -230.988], 1.0, true);
  addMark(w27, "+z", [-28.9, 1.62, -243.188], 1.0, true);
  addMark(w28, "+z", [-28.9, 1.62, -255.388], 1.0, true);
  addMark(w29, "+z", [-28.9, 1.62, -267.588], 1.0, true);
  addMark(w30, "+z", [-28.9, 1.62, -279.788], 1.0, true);
  addMark(w31, "+z", [-28.9, 1.62, -291.988], 1.0, true);
  addMark(w32, "+z", [-28.9, 1.62, -304.188], 1.0, true);
  addMark(w33, "+z", [-28.9, 1.62, -316.388], 1.0, true);
  addMark(w34, "+z", [-28.9, 1.62, -328.588], 1.0, true);
  addMark(w35, "+z", [-28.9, 1.62, -340.788], 1.0, true);
  addMark(w36, "+z", [-28.9, 1.62, -352.988], 1.0, true);
  addMark(w37, "+z", [-28.9, 1.62, -365.188], 1.0, true);
  addMark(w38, "+z", [-28.9, 1.62, -377.388], 1.0, true);
  addMark(w39, "+z", [-28.9, 1.62, -389.588], 1.0, true);
  addMark(w40, "+z", [-28.9, 1.62, -401.788], 1.0, true);
  addMark(w41, "+z", [-28.9, 1.62, -413.988], 1.0, true);
  addMark(w42, "+z", [-28.9, 1.62, -426.188], 1.0, true);
  addMark(w43, "+z", [-28.9, 1.62, -438.388], 1.0, true);
  addMark(w44, "+z", [-28.9, 1.62, -450.588], 1.0, true);
  addMark(w45, "+z", [-28.9, 1.62, -462.788], 1.0, true);
  addMark(w46, "+z", [-28.9, 1.62, -474.988], 1.0, true);
  addMark(w47, "+z", [-28.9, 1.62, -487.188], 1.0, true);
  addMark(w48, "+z", [-28.9, 1.62, -499.788], 1.0, true);
  addMark(w49, "+z", [-28.9, 1.62, -512.388], 1.0, true);
  addMark(w50, "+z", [-28.9, 1.62, -524.988], 1.0, true);
  addMark(w51, "+z", [-28.9, 1.62, -537.588], 1.0, true);
  addMark(w52, "+z", [-28.9, 1.62, -550.188], 1.0, true);
  addMark(w53, "+z", [-28.9, 1.62, -562.788], 1.0, true);
  addMark(w54, "+z", [-28.9, 1.62, -575.388], 1.0, true);
  addMark(w55, "+z", [-28.9, 1.62, -587.988], 1.0, true);
  addMark(w56, "+z", [-28.9, 1.62, -600.588], 1.0, true);
  addMark(w57, "+z", [-28.9, 1.62, -613.188], 1.0, true);
  addMark(w58, "+z", [-28.9, 1.62, -625.788], 1.0, true);
  addMark(w59, "+z", [-28.9, 1.62, -638.388], 1.0, true);
  addMark(w60, "+z", [-28.9, 1.62, -650.988], 1.0, true);
  addMark(w61, "+z", [-28.9, 1.62, -663.588], 1.0, true);
  addMark(w62, "+z", [-28.9, 1.62, -676.188], 1.0, true);
  addMark(w63, "+z", [-28.9, 1.62, -688.788], 1.0, true);
  addMark(w64, "+z", [-28.9, 1.62, -701.388], 1.0, true);
  addMark(w65, "+z", [-28.9, 1.62, -713.988], 1.0, true);
  addMark(w66, "+z", [-28.9, 1.62, -726.588], 1.0, true);
  addMark(w67, "+z", [-28.9, 1.62, -739.188], 1.0, true);
  addMark(w68, "+z", [-28.9, 1.62, -751.788], 1.0, true);
  addMark(w69, "+z", [-28.9, 1.62, -764.388], 1.0, true);
  addMark(w70, "+z", [-28.9, 1.62, -776.988], 1.0, true);
  addMark(w71, "+z", [-28.9, 1.62, -789.588], 1.0, true);
  addMark(w72, "+z", [-28.9, 1.62, -802.188], 1.0, true);
  addMark(w73, "+z", [-28.9, 1.62, -814.788], 1.0, true);
  addMark(w74, "+z", [-28.9, 1.62, -827.388], 1.0, true);
  addMark(w75, "+z", [-28.9, 1.62, -839.988], 1.0, true);
  addMark(w76, "+z", [-28.9, 1.62, -852.588], 1.0, true);
  addMark(w77, "+z", [-28.9, 1.62, -865.188], 1.0, true);
  addMark(w78, "+z", [-28.9, 1.62, -877.788], 1.0, true);
  addMark(w79, "+z", [-28.9, 1.62, -890.388], 1.0, true);
  addMark(w80, "+z", [-28.9, 1.62, -902.988], 1.0, true);
  addMark(w81, "+z", [-28.9, 1.62, -915.588], 1.0, true);
  addMark(w82, "+z", [-28.9, 1.62, -928.188], 1.0, true);
  addMark(w83, "+z", [-28.9, 1.62, -940.788], 1.0, true);
  addMark(w84, "+z", [-28.9, 1.62, -953.388], 1.0, true);
  addMark(w85, "+z", [-28.9, 1.62, -965.988], 1.0, true);
  addMark(w86, "+z", [-28.9, 1.62, -978.588], 1.0, true);
  addMark(w87, "+z", [-28.9, 1.62, -991.188], 1.0, true);
  addMark(w88, "+z", [-28.9, 1.62, -1003.788], 1.0, true);
  addMark(w89, "+z", [-28.9, 1.62, -1016.388], 1.0, true);
  addMark(w90, "+z", [-28.9, 1.62, -1028.988], 1.0, true);

  /* ================================================================ LIGHTS */

  scene.add(new THREE.HemisphereLight(0xf4efe6, 0x201d18, 0.34));

  // corridor: barely there
  let L = new THREE.PointLight(0xffdcb8, 1.9, 10, 2); L.position.set(0, 2.35, 8.8); scene.add(L);

  // court
  L = new THREE.PointLight(0xfff0dc, 68, 28, 2); L.position.set(-0.4, 6.6, -0.3); scene.add(L);
  L = new THREE.DirectionalLight(0xfff3e2, 0.32); L.position.set(-2.5, 9, -2); scene.add(L);

  // room 01
  L = new THREE.PointLight(0xffeed9, 15, 13, 2); L.position.set(0, 4.55, -10.4); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff2e0, 78, 16, 0.5, 0.9, 2);
    S.position.set(0, 5.25, -12.7);
    S.target.position.set(0, 1.7, -14.3);
    scene.add(S); scene.add(S.target);
  }

  // link 12
  L = new THREE.PointLight(0xffe3c2, 3.2, 6, 2); L.position.set(6.3, 2.35, -11.6); scene.add(L);
  // link 23
  L = new THREE.PointLight(0xffe3c2, 2.8, 6, 2); L.position.set(11.1, 2.35, -15.9); scene.add(L);

  // room 02 — cool daylight from above
  L = new THREE.PointLight(0xeaf1f7, 32, 16, 2); L.position.set(12.2, 4.15, -10.5); scene.add(L);
  {
    const S = new THREE.SpotLight(0xf4f8fb, 26, 12, 0.52, 0.9, 2);
    S.position.set(14.9, 4.0, -10.6);
    S.target.position.set(16.6, 1.95, -10.6);
    scene.add(S); scene.add(S.target);
  }

  // room 03
  L = new THREE.PointLight(0xffeed9, 30, 14, 2); L.position.set(10.2, 4.3, -21.2); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff1de, 40, 14, 0.52, 0.9, 2);
    S.position.set(10.2, 5.3, -23.7);
    S.target.position.set(10.2, 1.75, -25.1);
    scene.add(S); scene.add(S.target);
  }

  // link 34 — nearly dark
  L = new THREE.PointLight(0xffe3c2, 0.7, 5, 2); L.position.set(5.0, 2.2, -21.7); scene.add(L);

  // room 04 — one spot, one bead
  {
    const S = new THREE.SpotLight(0xfff1de, 150, 18, 0.36, 0.85, 2);
    S.position.set(0.7, 4.3, -22.4);
    S.target.position.set(-2.8, 1.72, -22.6);
    scene.add(S); scene.add(S.target);
    L = new THREE.PointLight(0xffe6cd, 2.6, 8, 2); L.position.set(1.2, 3.4, -22.3); scene.add(L);
  }

  // link 45 — a low warm glow
  L = new THREE.PointLight(0xffe3c2, 0.9, 6, 2); L.position.set(1.5, 2.35, -28.5); scene.add(L);

  // room 05 — pale daylight falling down the fold
  L = new THREE.PointLight(0xfff0dc, 26, 15, 2); L.position.set(1.5, 4.35, -34.7); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff2e2, 44, 14, 0.52, 0.9, 2);
    S.position.set(1.5, 5.0, -36.6);
    S.target.position.set(1.5, 1.78, -39.0);
    scene.add(S); scene.add(S.target);
  }
  L = new THREE.PointLight(0xffe9cf, 3.6, 6, 2); L.position.set(1.5, 2.2, -33.2); scene.add(L);

  // link 56 — a low warm glow
  L = new THREE.PointLight(0xffe6c8, 1.2, 6, 2); L.position.set(8.7, 2.3, -35.3); scene.add(L);

  // room 06 — pale late daylight through the opening, one focused wash on the work
  L = new THREE.PointLight(0xffeedb, 24, 16, 2); L.position.set(14.4, 4.1, -35.2); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff2e2, 48, 14, 0.5, 0.9, 2);
    S.position.set(16.7, 4.85, -35.2);
    S.target.position.set(18.1, 1.78, -35.2);
    scene.add(S); scene.add(S.target);
  }

  // link 67 — a low warm glow
  L = new THREE.PointLight(0xffe6c8, 1.6, 6, 2); L.position.set(14.7, 2.3, -42.0); scene.add(L);

  // room 07 — pale daylight falling through the two slits, one focused wash on the work
  L = new THREE.PointLight(0xffeedb, 22, 18, 2); L.position.set(14.8, 4.1, -48.8); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff2e2, 46, 15, 0.5, 0.9, 2);
    S.position.set(14.8, 5.0, -51.3);
    S.target.position.set(14.8, 1.78, -53.8);
    scene.add(S); scene.add(S.target);
  }

  // link 78 — a dim warm glow
  L = new THREE.PointLight(0xffe6c8, 1.4, 6, 2); L.position.set(18.15, 2.3, -55.0); scene.add(L);

  // room 08 — a soft fill from the double ring above, one focused wash on the work, and a low raking
  // light from the south-east corner that lies almost along the floor and brings out the cockle
  L = new THREE.PointLight(0xfff0e0, 8, 20, 2); L.position.set(18.4, 4.1, -61.3); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff2e2, 40, 16, 0.5, 0.9, 2);
    S.position.set(18.4, 4.7, -64.4);
    S.target.position.set(18.4, 1.78, -66.8);
    scene.add(S); scene.add(S.target);
  }
  {
    const R = new THREE.SpotLight(0xfff2e4, 120, 22, 0.95, 0.7, 2);
    R.position.set(23.0, 1.0, -56.7);
    R.target.position.set(16.9, 0.0, -63.3);
    scene.add(R); scene.add(R.target);
  }

  // link 89 — a dim warm glow
  L = new THREE.PointLight(0xffe6c8, 1.4, 6, 2); L.position.set(12.1, 2.3, -60.7); scene.add(L);

  // room 09 — a soft fill under the long slit and one focused wash on the live sheet
  L = new THREE.PointLight(0xfff0e0, 8, 20, 2); L.position.set(6.2, 4.1, -63.4); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff2e2, 40, 16, 0.5, 0.9, 2);
    S.position.set(3.9, 4.7, -63.9);
    S.target.position.set(1.4, 1.78, -63.9);
    scene.add(S); scene.add(S.target);
  }

  // link 910 — a dim warm glow
  L = new THREE.PointLight(0xffe6c8, 1.4, 6, 2); L.position.set(5.6, 2.3, -70.2); scene.add(L);

  // room 10 — pale fill under the ten contour slits, one focused wash on the work, and two low raking
  // lights from the south corners that run along the floor and bring out the terraces
  L = new THREE.PointLight(0xfff0e0, 7, 22, 2); L.position.set(5.6, 4.4, -78.0); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff2e2, 42, 16, 0.5, 0.9, 2);
    S.position.set(5.6, 4.9, -82.3);
    S.target.position.set(5.6, 1.78, -84.8);
    scene.add(S); scene.add(S.target);
  }
  {
    const R = new THREE.SpotLight(0xfff2e4, 230, 24, 0.92, 0.72, 2);
    R.position.set(11.8, 1.2, -71.8);
    R.target.position.set(1.6, 0.0, -83.4);
    scene.add(R); scene.add(R.target);
  }
  {
    const R2 = new THREE.SpotLight(0xfff0de, 130, 22, 0.9, 0.75, 2);
    R2.position.set(-0.4, 1.3, -72.0);
    R2.target.position.set(8.8, 0.0, -83.8);
    scene.add(R2); scene.add(R2.target);
  }

  // link 1011 — a dim warm glow
  L = new THREE.PointLight(0xffe6c8, 1.4, 6, 2); L.position.set(-2.4, 2.3, -79.6); scene.add(L);

  // room 11 — thin cold light under the six-fold crystal slits, one focused wash on the work, and one low
  // raking light from the south-east corner that runs along the floor and brings out the frosted terraces
  L = new THREE.PointLight(0xeaf2fb, 9, 22, 2); L.position.set(-10.2, 4.3, -79.6); scene.add(L);
  {
    const S = new THREE.SpotLight(0xf0f6ff, 42, 16, 0.5, 0.9, 2);
    S.position.set(-13.6, 4.9, -79.6);
    S.target.position.set(-16.6, 1.78, -79.6);
    scene.add(S); scene.add(S.target);
  }
  {
    const R = new THREE.SpotLight(0xeaf2fb, 250, 24, 0.92, 0.72, 2);
    R.position.set(-4.3, 1.2, -73.2);
    R.target.position.set(-13.0, 0.0, -84.2);
    scene.add(R); scene.add(R.target);
  }
  {
    const R2 = new THREE.SpotLight(0xeef4fb, 120, 22, 0.9, 0.75, 2);
    R2.position.set(-4.4, 1.3, -85.8);
    R2.target.position.set(-13.6, 0.0, -75.6);
    scene.add(R2); scene.add(R2.target);
  }

  // link 1112 — a dim warm glow
  L = new THREE.PointLight(0xffe6c8, 1.4, 6, 2); L.position.set(-9.5, 2.3, -70.8); scene.add(L);

  // room 12 — the morning sun on the thaw: a warm fill from the field of drops above, one focused wash
  // on the work, and a low warm raking light from the east side that runs along the water
  L = new THREE.PointLight(0xfff1dc, 9, 22, 2); L.position.set(-10.2, 4.3, -62.0); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff4e4, 42, 16, 0.5, 0.9, 2);
    S.position.set(-10.2, 4.9, -57.9);
    S.target.position.set(-10.2, 1.78, -55.0);
    scene.add(S); scene.add(S.target);
  }
  {
    const R = new THREE.SpotLight(0xffe9c8, 240, 24, 0.92, 0.72, 2);
    R.position.set(-4.4, 1.25, -67.8);
    R.target.position.set(-11.6, 0.0, -57.0);
    scene.add(R); scene.add(R.target);
  }
  {
    const R2 = new THREE.SpotLight(0xfff0dc, 120, 22, 0.9, 0.75, 2);
    R2.position.set(-15.8, 1.3, -57.4);
    R2.target.position.set(-8.8, 0.0, -65.0);
    scene.add(R2); scene.add(R2.target);
  }

  // link 1213 — a dim warm glow
  L = new THREE.PointLight(0xffe6c8, 1.4, 6, 2); L.position.set(-18.3, 2.3, -62.0); scene.add(L);

  // room 13 — the deeper morning sun: a warm fill from the waterline slits overhead, one focused
  // wash on the work, and two low raking lights from the door corners that run along the dry bed
  L = new THREE.PointLight(0xfff1dc, 9, 22, 2); L.position.set(-26.4, 4.3, -62.0); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff4e4, 42, 16, 0.5, 0.9, 2);
    S.position.set(-30.7, 4.9, -62.0);
    S.target.position.set(-32.8, 1.78, -62.0);
    scene.add(S); scene.add(S.target);
  }
  {
    const R = new THREE.SpotLight(0xffe9c8, 240, 24, 0.92, 0.72, 2);
    R.position.set(-21.4, 1.25, -67.6);
    R.target.position.set(-28.6, 0.0, -56.8);
    scene.add(R); scene.add(R.target);
  }
  {
    const R2 = new THREE.SpotLight(0xfff0dc, 120, 22, 0.9, 0.75, 2);
    R2.position.set(-31.0, 1.3, -56.8);
    R2.target.position.set(-23.0, 0.0, -66.6);
    scene.add(R2); scene.add(R2.target);
  }

  // room 14 — the dark afterglow room: cold light at the two blades, one focused wash on the plate
  L = new THREE.PointLight(0xa8c4ff, 6.0, 20, 2); L.position.set(-26.4, 2.4, -76.4); scene.add(L);
  L = new THREE.PointLight(0x9fbcf5, 3.4, 10, 2); L.position.set(-31.2, 2.3, -76.4); scene.add(L);
  L = new THREE.PointLight(0x9fbcf5, 3.4, 10, 2); L.position.set(-21.6, 2.3, -76.4); scene.add(L);
  {
    const S = new THREE.SpotLight(0xf2f6ff, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -80.6);
    S.target.position.set(-26.4, 1.78, -83.4);
    scene.add(S); scene.add(S.target);
  }


  // room 15 — the dark afterimage room: a warm light at the blade in the corner, a cooler one at its echo, one wash on the plate
  L = new THREE.PointLight(0xa8c4ff, 5.4, 20, 2); L.position.set(-26.4, 2.4, -89.9); scene.add(L);
  L = new THREE.PointLight(0xffdcae, 3.0, 9, 2); L.position.set(-31.3, 2.3, -85.4); scene.add(L);
  L = new THREE.PointLight(0x9fbcf5, 1.9, 9, 2); L.position.set(-31.3, 2.2, -86.7); scene.add(L);
  {
    const S = new THREE.SpotLight(0xf2f6ff, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -93.2);
    S.target.position.set(-26.4, 1.78, -96.0);
    scene.add(S); scene.add(S.target);
  }


  // room 16 — the echo room: a cool fill, a warm light at the first echo blade, cooler ones along the trail, one wash on the plate
  L = new THREE.PointLight(0xa8c4ff, 5.4, 20, 2); L.position.set(-26.4, 2.4, -102.5); scene.add(L);
  L = new THREE.PointLight(0xffdcae, 3.0, 9, 2); L.position.set(-31.3, 2.3, -98.2); scene.add(L);
  L = new THREE.PointLight(0x9fbcf5, 1.9, 9, 2); L.position.set(-21.5, 2.2, -99.5); scene.add(L);
  L = new THREE.PointLight(0x9fbcf5, 1.2, 8, 2); L.position.set(-31.3, 2.1, -100.8); scene.add(L);
  {
    const S = new THREE.SpotLight(0xf2f6ff, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -105.3);
    S.target.position.set(-26.4, 1.78, -108.6);
    scene.add(S); scene.add(S.target);
  }


  // room 17 — the erasure room: a cool fill, a cool light at the west blade, a warm light at the east blade, one wash on the plate
  L = new THREE.PointLight(0xa8c4ff, 5.2, 20, 2); L.position.set(-26.4, 2.4, -115.1); scene.add(L);
  L = new THREE.PointLight(0x9fbcf5, 3.2, 10, 2); L.position.set(-31.3, 2.3, -114.6); scene.add(L);
  L = new THREE.PointLight(0xffd9a8, 3.2, 10, 2); L.position.set(-21.5, 2.3, -114.6); scene.add(L);
  L = new THREE.PointLight(0x9fbcf5, 1.0, 8, 2); L.position.set(-31.3, 2.1, -115.3); scene.add(L);
  L = new THREE.PointLight(0xffd9a8, 1.0, 8, 2); L.position.set(-21.5, 2.1, -115.3); scene.add(L);
  {
    const S = new THREE.SpotLight(0xf2f6ff, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -117.9);
    S.target.position.set(-26.4, 1.78, -121.2);
    scene.add(S); scene.add(S.target);
  }


  // room 18 — the rift room: a pearl fill, pale lights at the paired blades, one wash on the plate
  L = new THREE.PointLight(0xdde2d6, 5.0, 20, 2); L.position.set(-26.4, 2.4, -127.3); scene.add(L);
  L = new THREE.PointLight(0xf3ecd8, 3.0, 10, 2); L.position.set(-31.3, 2.3, -126.5); scene.add(L);
  L = new THREE.PointLight(0xf3ecd8, 3.0, 10, 2); L.position.set(-21.5, 2.3, -126.5); scene.add(L);
  L = new THREE.PointLight(0xf3ecd8, 1.0, 8, 2); L.position.set(-31.3, 2.1, -127.2); scene.add(L);
  L = new THREE.PointLight(0xf3ecd8, 1.0, 8, 2); L.position.set(-21.5, 2.1, -127.2); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfaf5e6, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -130.1);
    S.target.position.set(-26.4, 1.78, -133.4);
    scene.add(S); scene.add(S.target);
  }


  // room 19 — the overflow room: a pale lilac fill, lights at the tide bands, one wash on the plate
  L = new THREE.PointLight(0xe4dbe6, 5.0, 20, 2); L.position.set(-26.4, 2.4, -139.5); scene.add(L);
  L = new THREE.PointLight(0xeedfe8, 2.6, 10, 2); L.position.set(-31.3, 2.0, -139.5); scene.add(L);
  L = new THREE.PointLight(0xeedfe8, 2.6, 10, 2); L.position.set(-21.5, 2.0, -139.5); scene.add(L);
  {
    const S = new THREE.SpotLight(0xf8f3f2, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -142.3);
    S.target.position.set(-26.4, 1.78, -145.6);
    scene.add(S); scene.add(S.target);
  }

  // room 20 — the light cooled room: a dim warm-grey centre, slate lights at the cooled bands, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0xd9cec6, 4.0, 20, 2); L.position.set(-26.4, 2.4, -151.7); scene.add(L);
  L = new THREE.PointLight(0xa9c2d6, 2.3, 10, 2); L.position.set(-31.3, 2.0, -151.7); scene.add(L);
  L = new THREE.PointLight(0xa9c2d6, 2.3, 10, 2); L.position.set(-21.5, 2.0, -151.7); scene.add(L);
  {
    const S = new THREE.SpotLight(0xeef0f2, 36, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -154.5);
    S.target.position.set(-26.4, 1.78, -157.8);
    scene.add(S); scene.add(S.target);
  }


  // room 21 — the ash grain room: a dim cold-grey centre, pale ash lights at the sides, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0xc6cfd8, 3.6, 20, 2); L.position.set(-26.4, 2.4, -163.9); scene.add(L);
  L = new THREE.PointLight(0xb6c8d8, 2.0, 10, 2); L.position.set(-31.3, 2.0, -163.9); scene.add(L);
  L = new THREE.PointLight(0xb6c8d8, 2.0, 10, 2); L.position.set(-21.5, 2.0, -163.9); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe6eff7, 36, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -166.7);
    S.target.position.set(-26.4, 1.78, -170.0);
    scene.add(S); scene.add(S.target);
  }


  // room 22 — the under-ash room: a low jade centre, verdigris lights at the side bands, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0x8fd8c0, 3.6, 20, 2); L.position.set(-26.4, 2.4, -176.1); scene.add(L);
  L = new THREE.PointLight(0x6fc4ab, 2.0, 10, 2); L.position.set(-31.3, 1.5, -176.1); scene.add(L);
  L = new THREE.PointLight(0x6fc4ab, 2.0, 10, 2); L.position.set(-21.5, 1.5, -176.1); scene.add(L);
  {
    const S = new THREE.SpotLight(0xd6f2e4, 36, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -178.9);
    S.target.position.set(-26.4, 1.78, -182.2);
    scene.add(S); scene.add(S.target);
  }

  // room 23 — the wind-met room: a cool jade centre, verdigris lights at the side bands, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0x8fd8c0, 3.6, 20, 2); L.position.set(-26.4, 2.4, -188.3); scene.add(L);
  L = new THREE.PointLight(0x6fc4ab, 2.0, 10, 2); L.position.set(-31.3, 1.5, -188.3); scene.add(L);
  L = new THREE.PointLight(0x6fc4ab, 2.0, 10, 2); L.position.set(-21.5, 1.5, -188.3); scene.add(L);
  {
    const S = new THREE.SpotLight(0xd6f2e4, 36, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -191.1);
    S.target.position.set(-26.4, 1.78, -194.4);
    scene.add(S); scene.add(S.target);
  }

  // room 24 — the wind-left room: a calm pale-blue centre, slate lights at the side bands, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0xa6d4e0, 3.4, 20, 2); L.position.set(-26.4, 2.4, -200.5); scene.add(L);
  L = new THREE.PointLight(0x7fb6cc, 2.0, 10, 2); L.position.set(-31.3, 1.5, -200.5); scene.add(L);
  L = new THREE.PointLight(0x7fb6cc, 2.0, 10, 2); L.position.set(-21.5, 1.5, -200.5); scene.add(L);
  {
    const S = new THREE.SpotLight(0xdcecf4, 36, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -203.3);
    S.target.position.set(-26.4, 1.78, -206.6);
    scene.add(S); scene.add(S.target);
  }

  // room 25 — the sunken-sky room: a deep water-blue centre, cooler slate lights at the side bands, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0x9fd6e6, 3.6, 20, 2); L.position.set(-26.4, 2.4, -212.7); scene.add(L);
  L = new THREE.PointLight(0x77b9d0, 2.1, 10, 2); L.position.set(-31.3, 1.5, -212.7); scene.add(L);
  L = new THREE.PointLight(0x77b9d0, 2.1, 10, 2); L.position.set(-21.5, 1.5, -212.7); scene.add(L);
  {
    const S = new THREE.SpotLight(0xdcf0f6, 48, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -215.5);
    S.target.position.set(-26.4, 1.78, -218.8);
    scene.add(S); scene.add(S.target);
  }

  // room 26 — the turned-depth room: a deep water-blue centre, cooler slate lights at the side bands, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0x93cfe0, 3.6, 20, 2); L.position.set(-26.4, 2.4, -224.9); scene.add(L);
  L = new THREE.PointLight(0x6fb2c8, 2.1, 10, 2); L.position.set(-31.3, 1.5, -224.9); scene.add(L);
  L = new THREE.PointLight(0x6fb2c8, 2.1, 10, 2); L.position.set(-21.5, 1.5, -224.9); scene.add(L);
  {
    const S = new THREE.SpotLight(0xdcf0f6, 46, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -227.7);
    S.target.position.set(-26.4, 1.78, -231.0);
    scene.add(S); scene.add(S.target);
  }

  // room 27 — the eddy-rings room: a jade-cyan centre, cooler jade lights at the side rings, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0x8fd6d8, 3.6, 20, 2); L.position.set(-26.4, 2.4, -237.1); scene.add(L);
  L = new THREE.PointLight(0x6fc0c8, 2.1, 10, 2); L.position.set(-31.3, 1.5, -237.1); scene.add(L);
  L = new THREE.PointLight(0x6fc0c8, 2.1, 10, 2); L.position.set(-21.5, 1.5, -237.1); scene.add(L);
  {
    const S = new THREE.SpotLight(0xdcf2f0, 46, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -239.9);
    S.target.position.set(-26.4, 1.78, -243.2);
    scene.add(S); scene.add(S.target);
  }

  // room 28 — the cooled-nodes room: a pearl-jade centre, cooler pearl lights at the side threads, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0xa8d8d4, 3.4, 20, 2); L.position.set(-26.4, 2.4, -249.3); scene.add(L);
  L = new THREE.PointLight(0x88c2c4, 1.9, 10, 2); L.position.set(-31.3, 1.5, -249.3); scene.add(L);
  L = new THREE.PointLight(0x88c2c4, 1.9, 10, 2); L.position.set(-21.5, 1.5, -249.3); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 46, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -252.0);
    S.target.position.set(-26.4, 1.78, -255.4);
    scene.add(S); scene.add(S.target);
  }

  // room 29 — the folded-constellation room: a pearl-jade centre, cooler pale-blue lights at the side membranes, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0xa8d8d4, 3.4, 20, 2); L.position.set(-26.4, 2.4, -261.5); scene.add(L);
  L = new THREE.PointLight(0x88c2c4, 1.9, 10, 2); L.position.set(-31.3, 1.5, -261.5); scene.add(L);
  L = new THREE.PointLight(0x88c2c4, 1.9, 10, 2); L.position.set(-21.5, 1.5, -261.5); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 46, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -264.2);
    S.target.position.set(-26.4, 1.78, -267.6);
    scene.add(S); scene.add(S.target);
  }

  // room 30 — the inward-folded room: a warm pearl core in the middle, cooler jade lights at the side sheets, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0xffe0b4, 3.8, 20, 2); L.position.set(-26.4, 2.4, -273.7); scene.add(L);
  L = new THREE.PointLight(0x88c2b8, 1.8, 10, 2); L.position.set(-31.3, 1.6, -273.7); scene.add(L);
  L = new THREE.PointLight(0x88c2b8, 1.8, 10, 2); L.position.set(-21.5, 1.6, -273.7); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 46, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -276.4);
    S.target.position.set(-26.4, 1.78, -279.8);
    scene.add(S); scene.add(S.target);
  }

  // room 31 — the first-breath room: a warm rose-pearl centre, cooler sky-jade lights at the side seams, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0xffd8be, 3.4, 20, 2); L.position.set(-26.4, 2.4, -285.9); scene.add(L);
  L = new THREE.PointLight(0x8fc4cc, 1.6, 10, 2); L.position.set(-31.3, 1.6, -285.9); scene.add(L);
  L = new THREE.PointLight(0x8fc4cc, 1.6, 10, 2); L.position.set(-21.5, 1.6, -285.9); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -288.6);
    S.target.position.set(-26.4, 1.78, -292.0);
    scene.add(S); scene.add(S.target);
  }

  // room 32 — the breath-touched room: a warm rose-pearl centre on the awakened grain, cooler sky-jade lights at the sides, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0xffd8c4, 3.5, 20, 2); L.position.set(-26.4, 2.4, -298.1); scene.add(L);
  L = new THREE.PointLight(0x8cc8cc, 1.7, 10, 2); L.position.set(-31.3, 1.6, -298.1); scene.add(L);
  L = new THREE.PointLight(0x8cc8cc, 1.7, 10, 2); L.position.set(-21.5, 1.6, -298.1); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -300.8);
    S.target.position.set(-26.4, 1.78, -304.2);
    scene.add(S); scene.add(S.target);
  }

  // room 33 — the breath-became-colour room: a pale paper light over the thin sea, cooler indigo lights at the sides, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0xc2d2f0, 3.4, 20, 2); L.position.set(-26.4, 2.4, -310.3); scene.add(L);
  L = new THREE.PointLight(0x647cc4, 1.8, 10, 2); L.position.set(-31.3, 1.6, -310.3); scene.add(L);
  L = new THREE.PointLight(0x647cc4, 1.8, 10, 2); L.position.set(-21.5, 1.6, -310.3); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -313.0);
    S.target.position.set(-26.4, 1.78, -316.4);
    scene.add(S); scene.add(S.target);
  }

  // room 34 — the colour-turn room: the warm gold at the heart of the swirl, cooler azure lights at the sides, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0xffe2b4, 3.8, 20, 2); L.position.set(-26.4, 2.4, -322.5); scene.add(L);
  L = new THREE.PointLight(0x6484d4, 1.9, 10, 2); L.position.set(-31.3, 1.6, -322.5); scene.add(L);
  L = new THREE.PointLight(0x6484d4, 1.9, 10, 2); L.position.set(-21.5, 1.6, -322.5); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -325.2);
    S.target.position.set(-26.4, 1.78, -328.6);
    scene.add(S); scene.add(S.target);
  }

  // room 35 — the pooled-breath room: the pooled-breath room room; one centre light, cooler side lights, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0x93a0b6, 3.2, 20, 2); L.position.set(-26.4, 2.4, -334.7); scene.add(L);
  L = new THREE.PointLight(0x566a88, 1.75, 10, 2); L.position.set(-31.3, 1.6, -334.7); scene.add(L);
  L = new THREE.PointLight(0x566a88, 1.75, 10, 2); L.position.set(-21.5, 1.6, -334.7); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -337.4);
    S.target.position.set(-26.4, 1.78, -340.8);
    scene.add(S); scene.add(S.target);
  }

  // room 36 — the night-line room: the night-line room room; one centre light, cooler side lights, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0x8a94ac, 2.8, 20, 2); L.position.set(-26.4, 2.4, -346.9); scene.add(L);
  L = new THREE.PointLight(0x35415c, 1.5, 10, 2); L.position.set(-31.3, 1.6, -346.9); scene.add(L);
  L = new THREE.PointLight(0x35415c, 1.5, 10, 2); L.position.set(-21.5, 1.6, -346.9); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -349.6);
    S.target.position.set(-26.4, 1.78, -353.0);
    scene.add(S); scene.add(S.target);
  }

  // room 37 — the density-of-silence room: the density-of-silence room room; one centre light, cooler side lights, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0xd2cbc0, 2.9, 20, 2); L.position.set(-26.4, 2.4, -359.1); scene.add(L);
  L = new THREE.PointLight(0xc6c0b8, 1.5, 10, 2); L.position.set(-31.3, 1.6, -359.1); scene.add(L);
  L = new THREE.PointLight(0xc6c0b8, 1.5, 10, 2); L.position.set(-21.5, 1.6, -359.1); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -361.8);
    S.target.position.set(-26.4, 1.78, -365.2);
    scene.add(S); scene.add(S.target);
  }

  // room 38 — the two-waves room: the two-waves room room; one centre light, cooler side lights, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0x86a8ac, 3.0, 20, 2); L.position.set(-26.4, 2.4, -371.3); scene.add(L);
  L = new THREE.PointLight(0x3f6068, 1.7, 10, 2); L.position.set(-31.3, 1.6, -371.3); scene.add(L);
  L = new THREE.PointLight(0x3f6068, 1.7, 10, 2); L.position.set(-21.5, 1.6, -371.3); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -374.0);
    S.target.position.set(-26.4, 1.78, -377.4);
    scene.add(S); scene.add(S.target);
  }

  // room 39 — the temperature-before-the-fold room: the temperature-before-the-fold room room; one centre light, cooler side lights, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0xe8a070, 3.6, 20, 2); L.position.set(-26.4, 2.4, -383.5); scene.add(L);
  L = new THREE.PointLight(0x9c5a3c, 1.9, 10, 2); L.position.set(-31.3, 1.6, -383.5); scene.add(L);
  L = new THREE.PointLight(0x9c5a3c, 1.9, 10, 2); L.position.set(-21.5, 1.6, -383.5); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -386.2);
    S.target.position.set(-26.4, 1.78, -389.6);
    scene.add(S); scene.add(S.target);
  }

  // room 40 — the light-rested-strata room: the light-rested-strata room room; one centre light, cooler side lights, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0xd8cdbc, 3.2, 20, 2); L.position.set(-26.4, 2.4, -395.7); scene.add(L);
  L = new THREE.PointLight(0x8a8078, 1.8, 10, 2); L.position.set(-31.3, 1.6, -395.7); scene.add(L);
  L = new THREE.PointLight(0x8a8078, 1.8, 10, 2); L.position.set(-21.5, 1.6, -395.7); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -398.4);
    S.target.position.set(-26.4, 1.78, -401.8);
    scene.add(S); scene.add(S.target);
  }

  // room 41 — the breath-without-edge room: the breath-without-edge room room; one centre light, cooler side lights, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0x98a0b8, 3.0, 20, 2); L.position.set(-26.4, 2.4, -407.9); scene.add(L);
  L = new THREE.PointLight(0x4a5a80, 1.7, 10, 2); L.position.set(-31.3, 1.6, -407.9); scene.add(L);
  L = new THREE.PointLight(0x4a5a80, 1.7, 10, 2); L.position.set(-21.5, 1.6, -407.9); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -410.6);
    S.target.position.set(-26.4, 1.78, -414.0);
    scene.add(S); scene.add(S.target);
  }

  // room 42 — the red-thread-angle room: the red-thread-angle room room; one centre light, cooler side lights, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0xdcd8cc, 2.9, 20, 2); L.position.set(-26.4, 2.4, -420.1); scene.add(L);
  L = new THREE.PointLight(0xcfd2cc, 1.5, 10, 2); L.position.set(-31.3, 1.6, -420.1); scene.add(L);
  L = new THREE.PointLight(0xcfd2cc, 1.5, 10, 2); L.position.set(-21.5, 1.6, -420.1); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -422.8);
    S.target.position.set(-26.4, 1.78, -426.2);
    scene.add(S); scene.add(S.target);
  }

  // room 43 — the lattice-beneath-dark-water room: the lattice-beneath-dark-water room room; one centre light, cooler side lights, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0x7a8fa2, 2.8, 20, 2); L.position.set(-26.4, 2.4, -432.3); scene.add(L);
  L = new THREE.PointLight(0x33475a, 1.6, 10, 2); L.position.set(-31.3, 1.6, -432.3); scene.add(L);
  L = new THREE.PointLight(0x33475a, 1.6, 10, 2); L.position.set(-21.5, 1.6, -432.3); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -435.0);
    S.target.position.set(-26.4, 1.78, -438.4);
    scene.add(S); scene.add(S.target);
  }

  // room 44 — the reverberation room: the reverberation room room; one centre light, cooler side lights, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0xc89664, 3.0, 20, 2); L.position.set(-26.4, 2.4, -444.5); scene.add(L);
  L = new THREE.PointLight(0x6a5040, 1.6, 10, 2); L.position.set(-31.3, 1.6, -444.5); scene.add(L);
  L = new THREE.PointLight(0x6a5040, 1.6, 10, 2); L.position.set(-21.5, 1.6, -444.5); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -447.2);
    S.target.position.set(-26.4, 1.78, -450.6);
    scene.add(S); scene.add(S.target);
  }
  // room 45 — the paper-left-by-sound room: the paper-left-by-sound room room; one centre light, cooler side lights, one wash on the plate.
  // These are authored like every other room lamp; the pool below maps the nearest ones onto its 8 + 4 slots.
  L = new THREE.PointLight(0xd8c9a8, 3.0, 20, 2); L.position.set(-26.4, 2.4, -456.7); scene.add(L);
  L = new THREE.PointLight(0x8e7c62, 1.7, 10, 2); L.position.set(-31.3, 1.6, -456.7); scene.add(L);
  L = new THREE.PointLight(0x8e7c62, 1.7, 10, 2); L.position.set(-21.5, 1.6, -456.7); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -459.4);
    S.target.position.set(-26.4, 1.78, -462.8);
    scene.add(S); scene.add(S.target);
  }
  // room 46 — the architecture-of-passed-light room; one warm centre light, cool indigo side lights, one wash on the plate.
  L = new THREE.PointLight(0xd8c9a8, 3.0, 20, 2); L.position.set(-26.4, 2.4, -468.9); scene.add(L);
  L = new THREE.PointLight(0x8a97b0, 1.7, 10, 2); L.position.set(-31.3, 1.6, -468.9); scene.add(L);
  L = new THREE.PointLight(0x8a97b0, 1.7, 10, 2); L.position.set(-21.5, 1.6, -468.9); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -471.6);
    S.target.position.set(-26.4, 1.78, -475.0);
    scene.add(S); scene.add(S.target);
  }

  // room 47 — the arc-left-by-folded-time room; one warm centre light, cool indigo side lights, one wash on the plate.
  L = new THREE.PointLight(0xd8c9a8, 3.0, 20, 2); L.position.set(-26.4, 2.4, -481.1); scene.add(L);
  L = new THREE.PointLight(0x8a97b0, 1.7, 10, 2); L.position.set(-31.3, 1.6, -481.1); scene.add(L);
  L = new THREE.PointLight(0x8a97b0, 1.7, 10, 2); L.position.set(-21.5, 1.6, -481.1); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -483.8);
    S.target.position.set(-26.4, 1.78, -487.2);
    scene.add(S); scene.add(S.target);
  }

  // room 48 — the chamber-of-unwritten-resonance room; a warm centre light, cool ink-blue side lights, one wash on the plate.
  L = new THREE.PointLight(0xd8c9a8, 3.0, 20, 2); L.position.set(-26.4, 2.4, -493.5); scene.add(L);
  L = new THREE.PointLight(0x8692b4, 1.7, 10, 2); L.position.set(-31.3, 1.6, -493.5); scene.add(L);
  L = new THREE.PointLight(0x8692b4, 1.7, 10, 2); L.position.set(-21.5, 1.6, -493.5); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -496.1);
    S.target.position.set(-26.4, 1.78, -499.8);
    scene.add(S); scene.add(S.target);
  }

  // room 49 — the lattice-where-infinity-folded room; a cool platinum centre light, indigo side lights, one wash on the plate.
  L = new THREE.PointLight(0xcfd4de, 3.0, 20, 2); L.position.set(-26.4, 2.4, -506.1); scene.add(L);
  L = new THREE.PointLight(0x6f80b6, 1.7, 10, 2); L.position.set(-31.3, 1.6, -506.1); scene.add(L);
  L = new THREE.PointLight(0x6f80b6, 1.7, 10, 2); L.position.set(-21.5, 1.6, -506.1); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -508.7);
    S.target.position.set(-26.4, 1.78, -512.4);
    scene.add(S); scene.add(S.target);
  }

  // room 50 — the invisible-pillars-and-strata-of-light room; a warm old-gold centre light, pale side lights, one wash on the plate.
  L = new THREE.PointLight(0xd9c49c, 3.0, 20, 2); L.position.set(-26.4, 2.4, -518.7); scene.add(L);
  L = new THREE.PointLight(0x9a9484, 1.7, 10, 2); L.position.set(-31.3, 1.6, -518.7); scene.add(L);
  L = new THREE.PointLight(0x9a9484, 1.7, 10, 2); L.position.set(-21.5, 1.6, -518.7); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -521.3);
    S.target.position.set(-26.4, 1.78, -525.0);
    scene.add(S); scene.add(S.target);
  }

  // room 51 — the interference-before-touch room; a warm hanji centre light, an indigo left light, a cinnabar-umber right light, one wash on the plate.
  L = new THREE.PointLight(0xd8c9a8, 3.0, 20, 2); L.position.set(-26.4, 2.4, -531.3); scene.add(L);
  L = new THREE.PointLight(0x5f79b4, 1.7, 10, 2); L.position.set(-31.3, 1.6, -531.3); scene.add(L);
  L = new THREE.PointLight(0xb07a44, 1.7, 10, 2); L.position.set(-21.5, 1.6, -531.3); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8f2ee, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -533.9);
    S.target.position.set(-26.4, 1.78, -537.6);
    scene.add(S); scene.add(S.target);
  }

  // room 52 — the coordinates-left-by-darkness room; a pale bone centre light, a cool slate left light, a minium right light, one wash on the plate.
  L = new THREE.PointLight(0xe2dac6, 3.2, 20, 2); L.position.set(-26.4, 2.4, -543.9); scene.add(L);
  L = new THREE.PointLight(0x8ea2c2, 1.5, 10, 2); L.position.set(-31.3, 1.6, -543.9); scene.add(L);
  L = new THREE.PointLight(0xb85a38, 1.5, 10, 2); L.position.set(-21.5, 1.6, -543.9); scene.add(L);
  {
    const S = new THREE.SpotLight(0xeef0e6, 44, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -546.5);
    S.target.position.set(-26.4, 1.78, -550.2);
    scene.add(S); scene.add(S.target);
  }

  // room 53 — the night-between-two-sheets room; a cool blue-grey centre light, a deep indigo left light, a gold right light at the slit, one wash on the plate.
  L = new THREE.PointLight(0xb9c6de, 3.0, 20, 2); L.position.set(-26.4, 2.4, -556.5); scene.add(L);
  L = new THREE.PointLight(0x3f5a9e, 1.6, 10, 2); L.position.set(-31.3, 1.6, -556.5); scene.add(L);
  L = new THREE.PointLight(0xd9a24e, 1.4, 10, 2); L.position.set(-21.5, 1.6, -556.5); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe6ecf8, 42, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -559.1);
    S.target.position.set(-26.4, 1.78, -562.8);
    scene.add(S); scene.add(S.target);
  }

  // room 54 — the depth-where-light-gathers room; a pale glass-white centre light, a blue-green glass left light, a brass right light, one wash on the plate.
  L = new THREE.PointLight(0xd9e4cf, 3.0, 20, 2); L.position.set(-26.4, 2.4, -569.1); scene.add(L);
  L = new THREE.PointLight(0x4f8a80, 1.6, 10, 2); L.position.set(-31.3, 1.6, -569.1); scene.add(L);
  L = new THREE.PointLight(0xd9b25e, 1.4, 10, 2); L.position.set(-21.5, 1.6, -569.1); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe9f0e2, 42, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -571.7);
    S.target.position.set(-26.4, 1.78, -575.4);
    scene.add(S); scene.add(S.target);
  }

  // room 55 — the ridge-where-silence-settles room; a warm lacquer centre light, a brass left light, a cool steel right light, one wash on the plate.
  L = new THREE.PointLight(0xe2d4b6, 3.0, 20, 2); L.position.set(-26.4, 2.4, -581.7); scene.add(L);
  L = new THREE.PointLight(0xd8b25e, 1.5, 10, 2); L.position.set(-31.3, 1.6, -581.7); scene.add(L);
  L = new THREE.PointLight(0x8ba0b8, 1.4, 10, 2); L.position.set(-21.5, 1.6, -581.7); scene.add(L);
  {
    const S = new THREE.SpotLight(0xf2ead6, 42, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -584.3);
    S.target.position.set(-26.4, 1.78, -588.0);
    scene.add(S); scene.add(S.target);
  }

  // room 56 — the peaks-where-pull-rises room; a cool silver centre light, a blue-slate left light, a window-white right light, one wash on the plate.
  L = new THREE.PointLight(0xdfe6ee, 3.0, 20, 2); L.position.set(-26.4, 2.4, -594.3); scene.add(L);
  L = new THREE.PointLight(0x7387a0, 1.5, 10, 2); L.position.set(-31.3, 1.6, -594.3); scene.add(L);
  L = new THREE.PointLight(0xf2ecda, 1.6, 10, 2); L.position.set(-21.5, 1.6, -594.3); scene.add(L);
  {
    const S = new THREE.SpotLight(0xe8eef6, 42, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -596.9);
    S.target.position.set(-26.4, 1.78, -600.6);
    scene.add(S); scene.add(S.target);
  }

  // room 57 — the thickness-where-light-overlaps room; a cool pearly centre light, a deep-teal left light, a warm window-white right light, one wash on the plate.
  L = new THREE.PointLight(0xeaf0f0, 3.0, 20, 2); L.position.set(-26.4, 2.4, -606.9); scene.add(L);
  L = new THREE.PointLight(0x6f9fa0, 1.5, 10, 2); L.position.set(-31.3, 1.6, -606.9); scene.add(L);
  L = new THREE.PointLight(0xf2e6cf, 1.6, 10, 2); L.position.set(-21.5, 1.6, -606.9); scene.add(L);
  {
    const S = new THREE.SpotLight(0xeaf0f2, 42, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -609.5);
    S.target.position.set(-26.4, 1.78, -613.2);
    scene.add(S); scene.add(S.target);
  }

  // room 58 — the hexagons-where-warmth-rises room; a warm amber centre light, a honey-gold left light, a deep copper right light, one wash on the plate.
  L = new THREE.PointLight(0xffd8a0, 3.0, 20, 2); L.position.set(-26.4, 2.4, -619.5); scene.add(L);
  L = new THREE.PointLight(0xd98a34, 1.6, 10, 2); L.position.set(-31.3, 1.6, -619.5); scene.add(L);
  L = new THREE.PointLight(0x9a5426, 1.5, 10, 2); L.position.set(-21.5, 1.6, -619.5); scene.add(L);
  {
    const S = new THREE.SpotLight(0xffe6bc, 42, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -622.1);
    S.target.position.set(-26.4, 1.78, -625.8);
    scene.add(S); scene.add(S.target);
  }

  // room 59 — the glass-where-frost-remembers room; a cold moonlit centre light, a deep blue left light, a pale silver right light, one wash on the plate.
  L = new THREE.PointLight(0xc8dbf6, 3.0, 20, 2); L.position.set(-26.4, 2.4, -632.1); scene.add(L);
  L = new THREE.PointLight(0x7f9fd0, 1.5, 10, 2); L.position.set(-31.3, 1.6, -632.1); scene.add(L);
  L = new THREE.PointLight(0xa9bce0, 1.5, 10, 2); L.position.set(-21.5, 1.6, -632.1); scene.add(L);
  {
    const S = new THREE.SpotLight(0xdce8ff, 42, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -634.7);
    S.target.position.set(-26.4, 1.78, -638.4);
    scene.add(S); scene.add(S.target);
  }

  // room 60 — the white-rings-left-by-drying room; a soft warm-white centre light, a slate left light, a pale salt-white right light, one wash on the plate.
  L = new THREE.PointLight(0xfff0dc, 3.0, 20, 2); L.position.set(-26.4, 2.4, -644.7); scene.add(L);
  L = new THREE.PointLight(0xb9b4a8, 1.5, 10, 2); L.position.set(-31.3, 1.6, -644.7); scene.add(L);
  L = new THREE.PointLight(0xe2e4e6, 1.5, 10, 2); L.position.set(-21.5, 1.6, -644.7); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfdf6e8, 42, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -647.3);
    S.target.position.set(-26.4, 1.78, -651.4);
    scene.add(S); scene.add(S.target);
  }

  // room 61 — the rust-along-the-rain-touched-sill room; a cool daylight centre light, a blue-grey left light, a warm rust-ochre right light, one wash on the sill.
  L = new THREE.PointLight(0xe8edf6, 3.0, 20, 2); L.position.set(-26.4, 2.4, -657.3); scene.add(L);
  L = new THREE.PointLight(0xa9b4c4, 1.5, 10, 2); L.position.set(-31.3, 1.6, -657.3); scene.add(L);
  L = new THREE.PointLight(0xc9a98a, 1.5, 10, 2); L.position.set(-21.5, 1.6, -657.3); scene.add(L);
  {
    const S = new THREE.SpotLight(0xf2f4f8, 42, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -659.9);
    S.target.position.set(-26.4, 1.78, -663.6);
    scene.add(S); scene.add(S.target);
  }

  // room 62 — the soot-along-the-plaster-ceiling room; a warm candle centre light, an amber left light, an ivory right light, one wash on the plate.
  L = new THREE.PointLight(0xffe9c4, 3.0, 20, 2); L.position.set(-26.4, 2.4, -669.9); scene.add(L);
  L = new THREE.PointLight(0xd8b98a, 1.5, 10, 2); L.position.set(-31.3, 1.6, -669.9); scene.add(L);
  L = new THREE.PointLight(0xf3ead8, 1.5, 10, 2); L.position.set(-21.5, 1.6, -669.9); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfdf4e2, 42, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -672.5);
    S.target.position.set(-26.4, 1.78, -676.2);
    scene.add(S); scene.add(S.target);
  }

  // room 63 — the skin-on-a-cooling-copper-pot room; a warm lamp centre light, a copper-red left light, an amber right light, one wash on the plate.
  L = new THREE.PointLight(0xffe2b0, 3.0, 20, 2); L.position.set(-26.4, 2.4, -682.5); scene.add(L);
  L = new THREE.PointLight(0xc9803e, 1.5, 10, 2); L.position.set(-31.3, 1.6, -682.5); scene.add(L);
  L = new THREE.PointLight(0xffd49a, 1.5, 10, 2); L.position.set(-21.5, 1.6, -682.5); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff0d8, 42, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -685.1);
    S.target.position.set(-26.4, 1.78, -688.8);
    scene.add(S); scene.add(S.target);
  }

  // room 64 — the first-tendril-over-the-fallen-wall room; a warm cream centre light, a pale lime-gold left light, a sunlit amber right light, one wash on the plate.
  L = new THREE.PointLight(0xfff0d8, 3.0, 20, 2); L.position.set(-26.4, 2.4, -695.1); scene.add(L);
  L = new THREE.PointLight(0xd9c49a, 1.5, 10, 2); L.position.set(-31.3, 1.6, -695.1); scene.add(L);
  L = new THREE.PointLight(0xffe6b8, 1.5, 10, 2); L.position.set(-21.5, 1.6, -695.1); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff4e2, 42, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -697.7);
    S.target.position.set(-26.4, 1.78, -701.4);
    scene.add(S); scene.add(S.target);
  }

  // room 65 — the light-inside-the-keyhole room; a warm keyhole-amber centre light, a cool dark-blue left light, a golden right light, one wash on the plate.
  L = new THREE.PointLight(0xffd08a, 3.0, 20, 2); L.position.set(-26.4, 2.4, -707.7); scene.add(L);
  L = new THREE.PointLight(0x3c4c6a, 1.3, 10, 2); L.position.set(-31.3, 1.6, -707.7); scene.add(L);
  L = new THREE.PointLight(0xffb25e, 1.5, 10, 2); L.position.set(-21.5, 1.6, -707.7); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff0d8, 42, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -710.3);
    S.target.position.set(-26.4, 1.78, -714.0);
    scene.add(S); scene.add(S.target);
  }
  // room 66 — the rotation-beneath-still-water room; a cool surface-teal centre light, a deep-blue left light, a pale cyan right light, one wash on the plate.
  L = new THREE.PointLight(0xbfe8ff, 2.8, 20, 2); L.position.set(-26.4, 2.4, -720.3); scene.add(L);
  L = new THREE.PointLight(0x2c6c84, 1.3, 10, 2); L.position.set(-31.3, 1.6, -720.3); scene.add(L);
  L = new THREE.PointLight(0x7fd2e4, 1.5, 10, 2); L.position.set(-21.5, 1.6, -720.3); scene.add(L);
  {
    const S = new THREE.SpotLight(0xdff4ff, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -723.1);
    S.target.position.set(-26.4, 1.78, -726.6);
    scene.add(S); scene.add(S.target);
  }
  // room 67 — the unfolded-pleats-of-light room; a warm champagne centre light, a deep violet left light, an amber right light, one wash on the plate.
  L = new THREE.PointLight(0xffd9a0, 2.8, 20, 2); L.position.set(-26.4, 2.4, -732.9); scene.add(L);
  L = new THREE.PointLight(0x5a4a8c, 1.3, 10, 2); L.position.set(-31.3, 1.6, -732.9); scene.add(L);
  L = new THREE.PointLight(0xffb25e, 1.5, 10, 2); L.position.set(-21.5, 1.6, -732.9); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff0d0, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -735.7);
    S.target.position.set(-26.4, 1.78, -739.2);
    scene.add(S); scene.add(S.target);
  }
  // room 68 — the resonance-between-two-panes room; a pearl centre light, a pale teal left light, a rose-amber right light, one wash on the plate.
  L = new THREE.PointLight(0xffe6d2, 2.8, 20, 2); L.position.set(-26.4, 2.4, -745.5); scene.add(L);
  L = new THREE.PointLight(0x6fb6c8, 1.3, 10, 2); L.position.set(-31.3, 1.6, -745.5); scene.add(L);
  L = new THREE.PointLight(0xffb070, 1.5, 10, 2); L.position.set(-21.5, 1.6, -745.5); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff4ea, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -748.3);
    S.target.position.set(-26.4, 1.78, -751.8);
    scene.add(S); scene.add(S.target);
  }
  // room 69 — the cloth-of-light-bent-by-weight room; a warm pearl centre light, a pale gold left light, a deep blue right light, one wash on the plate.
  L = new THREE.PointLight(0xffe9cc, 2.8, 20, 2); L.position.set(-26.4, 2.4, -758.1); scene.add(L);
  L = new THREE.PointLight(0xffd58a, 1.3, 10, 2); L.position.set(-31.3, 1.6, -758.1); scene.add(L);
  L = new THREE.PointLight(0x5f9ad8, 1.5, 10, 2); L.position.set(-21.5, 1.6, -758.1); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff4e4, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -760.9);
    S.target.position.set(-26.4, 1.78, -764.4);
    scene.add(S); scene.add(S.target);
  }
  // room 70 — the bands-of-light-turned-by-curvature room; a warm pearl centre light, a pale gold left light, a deep blue right light, one wash on the plate.
  L = new THREE.PointLight(0xffe9cc, 2.8, 20, 2); L.position.set(-26.4, 2.4, -770.7); scene.add(L);
  L = new THREE.PointLight(0xffd58a, 1.3, 10, 2); L.position.set(-31.3, 1.6, -770.7); scene.add(L);
  L = new THREE.PointLight(0x5f9ad8, 1.5, 10, 2); L.position.set(-21.5, 1.6, -770.7); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff4e4, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -773.5);
    S.target.position.set(-26.4, 1.78, -777.0);
    scene.add(S); scene.add(S.target);
  }
  // room 71 — the bundle-of-light-bent-by-time room; a warm pearl centre light, a pale gold left light, a deep blue right light, one wash on the plate.
  L = new THREE.PointLight(0xffe9cc, 2.8, 20, 2); L.position.set(-26.4, 2.4, -783.3); scene.add(L);
  L = new THREE.PointLight(0xffd58a, 1.3, 10, 2); L.position.set(-31.3, 1.6, -783.3); scene.add(L);
  L = new THREE.PointLight(0x5f9ad8, 1.5, 10, 2); L.position.set(-21.5, 1.6, -783.3); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff4e4, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -786.1);
    S.target.position.set(-26.4, 1.78, -789.6);
    scene.add(S); scene.add(S.target);
  }
  // room 72 — the light-between-two-warped-mirrors room; a warm pearl centre light, an azure left light, a gold right light, one wash on the plate.
  L = new THREE.PointLight(0xffe9cc, 2.8, 20, 2); L.position.set(-26.4, 2.4, -795.9); scene.add(L);
  L = new THREE.PointLight(0x6aa8e0, 1.5, 10, 2); L.position.set(-31.3, 1.6, -795.9); scene.add(L);
  L = new THREE.PointLight(0xffd58a, 1.5, 10, 2); L.position.set(-21.5, 1.6, -795.9); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff4e4, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -798.7);
    S.target.position.set(-26.4, 1.78, -802.2);
    scene.add(S); scene.add(S.target);
  }
  // room 73 — the standing-waves-on-a-breathing-plate room; a warm pearl centre light, an azure left light, a gold right light, one wash on the plate.
  L = new THREE.PointLight(0xffe9cc, 2.8, 20, 2); L.position.set(-26.4, 2.4, -808.5); scene.add(L);
  L = new THREE.PointLight(0x6aa8e0, 1.5, 10, 2); L.position.set(-31.3, 1.6, -808.5); scene.add(L);
  L = new THREE.PointLight(0xffd58a, 1.5, 10, 2); L.position.set(-21.5, 1.6, -808.5); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff4e4, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -811.3);
    S.target.position.set(-26.4, 1.78, -814.8);
    scene.add(S); scene.add(S.target);
  }
  // room 74 — the where-two-resonant-rings-meet room; a warm pearl centre light, an azure left light, a gold right light, one wash on the plate.
  L = new THREE.PointLight(0xffe9cc, 2.8, 20, 2); L.position.set(-26.4, 2.4, -821.1); scene.add(L);
  L = new THREE.PointLight(0x6aa8e0, 1.5, 10, 2); L.position.set(-31.3, 1.6, -821.1); scene.add(L);
  L = new THREE.PointLight(0xffd58a, 1.5, 10, 2); L.position.set(-21.5, 1.6, -821.1); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff4e4, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -823.9);
    S.target.position.set(-26.4, 1.78, -827.4);
    scene.add(S); scene.add(S.target);
  }
  // room 75 — the knots-of-three-strings room; a warm pearl centre light, an azure left light, a gold right light, one wash on the plate.
  L = new THREE.PointLight(0xffe9cc, 2.8, 20, 2); L.position.set(-26.4, 2.4, -833.7); scene.add(L);
  L = new THREE.PointLight(0x6aa8e0, 1.5, 10, 2); L.position.set(-31.3, 1.6, -833.7); scene.add(L);
  L = new THREE.PointLight(0xffd58a, 1.5, 10, 2); L.position.set(-21.5, 1.6, -833.7); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff4e4, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -836.5);
    S.target.position.set(-26.4, 1.78, -840.0);
    scene.add(S); scene.add(S.target);
  }
  // room 76 — the across-the-column-of-air room; a warm pearl centre light, an azure left light, a gold right light, one wash on the plate.
  L = new THREE.PointLight(0xffe9cc, 2.8, 20, 2); L.position.set(-26.4, 2.4, -846.3); scene.add(L);
  L = new THREE.PointLight(0x6aa8e0, 1.5, 10, 2); L.position.set(-31.3, 1.6, -846.3); scene.add(L);
  L = new THREE.PointLight(0xffd58a, 1.5, 10, 2); L.position.set(-21.5, 1.6, -846.3); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff4e4, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -849.1);
    S.target.position.set(-26.4, 1.78, -852.6);
    scene.add(S); scene.add(S.target);
  }
  // room 77 — the two-pendulums-on-a-shared-beam room; a warm pearl centre light, an azure left light, a gold right light, one wash on the plate.
  L = new THREE.PointLight(0xffe9cc, 2.8, 20, 2); L.position.set(-26.4, 2.4, -858.9); scene.add(L);
  L = new THREE.PointLight(0x6aa8e0, 1.5, 10, 2); L.position.set(-31.3, 1.6, -858.9); scene.add(L);
  L = new THREE.PointLight(0xffd58a, 1.5, 10, 2); L.position.set(-21.5, 1.6, -858.9); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff4e4, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -861.7);
    S.target.position.set(-26.4, 1.78, -865.2);
    scene.add(S); scene.add(S.target);
  }
  // room 78 — the where-the-empty-site-shines room; a warm amber centre light, a cool left light, a bronze right light, one wash on the plate.
  L = new THREE.PointLight(0xffd9a6, 2.8, 20, 2); L.position.set(-26.4, 2.4, -871.5); scene.add(L);
  L = new THREE.PointLight(0x7aa0dc, 1.5, 10, 2); L.position.set(-31.3, 1.6, -871.5); scene.add(L);
  L = new THREE.PointLight(0xffc070, 1.5, 10, 2); L.position.set(-21.5, 1.6, -871.5); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff0dc, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -874.3);
    S.target.position.set(-26.4, 1.78, -877.8);
    scene.add(S); scene.add(S.target);
  }
  // room 79 — the what-the-room-said-instead room; a bronze centre light, a cool left light, an ivory right light, one wash on the plate.
  L = new THREE.PointLight(0xd8b88a, 2.8, 20, 2); L.position.set(-26.4, 2.4, -884.1); scene.add(L);
  L = new THREE.PointLight(0x8aa2c8, 1.5, 10, 2); L.position.set(-31.3, 1.6, -884.1); scene.add(L);
  L = new THREE.PointLight(0xffe4bc, 1.5, 10, 2); L.position.set(-21.5, 1.6, -884.1); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff2e0, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -886.9);
    S.target.position.set(-26.4, 1.78, -890.4);
    scene.add(S); scene.add(S.target);
  }
  // room 80 — the where-the-pattern-began-itself room; an amber centre light, a deep-bronze left light, an ivory right light, one wash on the plate.
  L = new THREE.PointLight(0xe0b482, 2.8, 20, 2); L.position.set(-26.4, 2.4, -896.7); scene.add(L);
  L = new THREE.PointLight(0x9a6e4a, 1.5, 10, 2); L.position.set(-31.3, 1.6, -896.7); scene.add(L);
  L = new THREE.PointLight(0xffe4bc, 1.5, 10, 2); L.position.set(-21.5, 1.6, -896.7); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff2e0, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -899.5);
    S.target.position.set(-26.4, 1.78, -903.0);
    scene.add(S); scene.add(S.target);
  }
  // room 81 — the page-where-only-one-line-makes-sense room; an ivory centre light, a deep-bronze left light, an ivory right light, one wash on the plate.
  L = new THREE.PointLight(0xe0c492, 2.8, 20, 2); L.position.set(-26.4, 2.4, -909.3); scene.add(L);
  L = new THREE.PointLight(0x9a7a55, 1.5, 10, 2); L.position.set(-31.3, 1.6, -909.3); scene.add(L);
  L = new THREE.PointLight(0xffe8c4, 1.5, 10, 2); L.position.set(-21.5, 1.6, -909.3); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff2e0, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -912.1);
    S.target.position.set(-26.4, 1.78, -915.6);
    scene.add(S); scene.add(S.target);
  }
  // room 82 — the single-line-touches-itself room; a bronze centre light, a deep-bronze left light, an ivory right light, one wash on the plate.
  L = new THREE.PointLight(0xd9b07a, 2.8, 20, 2); L.position.set(-26.4, 2.4, -921.9); scene.add(L);
  L = new THREE.PointLight(0x8a623e, 1.5, 10, 2); L.position.set(-31.3, 1.6, -921.9); scene.add(L);
  L = new THREE.PointLight(0xffe6c0, 1.5, 10, 2); L.position.set(-21.5, 1.6, -921.9); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff2e0, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -924.7);
    S.target.position.set(-26.4, 1.78, -928.2);
    scene.add(S); scene.add(S.target);
  }
  // room 83 — the-most-numerous room; a bronze centre light, a deep-bronze left light, an ivory right light, one wash on the plate.
  L = new THREE.PointLight(0xd9b07a, 2.8, 20, 2); L.position.set(-26.4, 2.4, -934.5); scene.add(L);
  L = new THREE.PointLight(0x8a623e, 1.5, 10, 2); L.position.set(-31.3, 1.6, -934.5); scene.add(L);
  L = new THREE.PointLight(0xffe6c0, 1.5, 10, 2); L.position.set(-21.5, 1.6, -934.5); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff2e0, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -937.3);
    S.target.position.set(-26.4, 1.78, -940.8);
    scene.add(S); scene.add(S.target);
  }
  // room 84 — the-one-step-memory room; a bronze centre light, a deep-bronze left light, an ivory right light, one wash on the plate.
  L = new THREE.PointLight(0xd9b07a, 2.8, 20, 2); L.position.set(-26.4, 2.4, -947.1); scene.add(L);
  L = new THREE.PointLight(0x8a623e, 1.5, 10, 2); L.position.set(-31.3, 1.6, -947.1); scene.add(L);
  L = new THREE.PointLight(0xffe6c0, 1.5, 10, 2); L.position.set(-21.5, 1.6, -947.1); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff2e0, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -950.0);
    S.target.position.set(-26.4, 1.78, -953.4);
    scene.add(S); scene.add(S.target);
  }
  // room 85 — the-three-gates room; a bronze centre light, a deep-bronze left light, an ivory right light, one wash on the plate.
  L = new THREE.PointLight(0xd9b07a, 2.8, 20, 2); L.position.set(-26.4, 2.4, -959.7); scene.add(L);
  L = new THREE.PointLight(0x8a623e, 1.5, 10, 2); L.position.set(-31.3, 1.6, -959.7); scene.add(L);
  L = new THREE.PointLight(0xffe6c0, 1.5, 10, 2); L.position.set(-21.5, 1.6, -959.7); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff2e0, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -962.6);
    S.target.position.set(-26.4, 1.78, -966.0);
    scene.add(S); scene.add(S.target);
  }
  // room 86 — the-split-arrow room; a bronze centre light, a deep-bronze left light, an ivory right light, one wash on the plate.
  L = new THREE.PointLight(0xd9b07a, 2.8, 20, 2); L.position.set(-26.4, 2.4, -972.3); scene.add(L);
  L = new THREE.PointLight(0x8a623e, 1.5, 10, 2); L.position.set(-31.3, 1.6, -972.3); scene.add(L);
  L = new THREE.PointLight(0xffe6c0, 1.5, 10, 2); L.position.set(-21.5, 1.6, -972.3); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff2e0, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -975.2);
    S.target.position.set(-26.4, 1.78, -978.6);
    scene.add(S); scene.add(S.target);
  }
  // room 87 — the-three-contests room; a bronze centre light, a deep-bronze left light, an ivory right light, one wash on the plate.
  L = new THREE.PointLight(0xd9b07a, 2.8, 20, 2); L.position.set(-26.4, 2.4, -984.9); scene.add(L);
  L = new THREE.PointLight(0x8a623e, 1.5, 10, 2); L.position.set(-31.3, 1.6, -984.9); scene.add(L);
  L = new THREE.PointLight(0xffe6c0, 1.5, 10, 2); L.position.set(-21.5, 1.6, -984.9); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff2e0, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -987.8);
    S.target.position.set(-26.4, 1.78, -991.2);
    scene.add(S); scene.add(S.target);
  }
  // room 88 — the-two-memories room; a bronze centre light, a deep-bronze left light, an ivory right light, one wash on the plate.
  L = new THREE.PointLight(0xd9b07a, 2.8, 20, 2); L.position.set(-26.4, 2.4, -997.5); scene.add(L);
  L = new THREE.PointLight(0x8a623e, 1.5, 10, 2); L.position.set(-31.3, 1.6, -997.5); scene.add(L);
  L = new THREE.PointLight(0xffe6c0, 1.5, 10, 2); L.position.set(-21.5, 1.6, -997.5); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff2e0, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -1000.4);
    S.target.position.set(-26.4, 1.78, -1003.8);
    scene.add(S); scene.add(S.target);
  }
  // room 89 — the-unseen-paths room; a bronze centre light, a deep-bronze left light, an ivory right light, one wash on the plate.
  L = new THREE.PointLight(0xd9b07a, 2.8, 20, 2); L.position.set(-26.4, 2.4, -1010.1); scene.add(L);
  L = new THREE.PointLight(0x8a623e, 1.5, 10, 2); L.position.set(-31.3, 1.6, -1010.1); scene.add(L);
  L = new THREE.PointLight(0xffe6c0, 1.5, 10, 2); L.position.set(-21.5, 1.6, -1010.1); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff2e0, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -1013.0);
    S.target.position.set(-26.4, 1.78, -1016.4);
    scene.add(S); scene.add(S.target);
  }
  // room 90 — the-threshold room; a bronze centre light, a deep-bronze left light, an ivory right light, one wash on the plate.
  L = new THREE.PointLight(0xd9b07a, 2.8, 20, 2); L.position.set(-26.4, 2.4, -1022.7); scene.add(L);
  L = new THREE.PointLight(0x8a623e, 1.5, 10, 2); L.position.set(-31.3, 1.6, -1022.7); scene.add(L);
  L = new THREE.PointLight(0xffe6c0, 1.5, 10, 2); L.position.set(-21.5, 1.6, -1022.7); scene.add(L);
  {
    const S = new THREE.SpotLight(0xfff2e0, 40, 16, 0.5, 0.9, 2);
    S.position.set(-26.4, 4.9, -1025.6);
    S.target.position.set(-26.4, 1.78, -1029.0);
    scene.add(S); scene.add(S.target);
  }
  /* ============================================================ LIGHT POOL */
  // The rooms above are authored with a set of lamps each (~48 point lamps and
  // 28 spotlights plus the little red bead lights). Keeping all of them in the scene
  // costs every standard-material fragment a loop over every light: the phone shader
  // grows to ~140 KB and the GPU evaluates ~80 lights per pixel, almost all of them
  // rooms away. Here the authored lights are captured as sources and the nearest ones
  // are mapped onto a fixed pool of 8 point + 4 spot slots. Fixed counts keep the
  // shader programs constant; as the visitor walks, a slot fades out, is re-pointed at
  // the nearest light of the room they are in (or the next room), and fades back in —
  // so each room keeps its own colours, intensity and angles.

  const POOL_POINTS = 8;
  const POOL_SPOTS = 4;
  const lightSources = { point: [], spot: [] };
  {
    const captured = [];
    scene.traverse((o) => {
      if (o.isPointLight || o.isSpotLight) captured.push(o);
    });
    for (const o of captured) {
      o.updateWorldMatrix(true, false);
      const pos = new THREE.Vector3();
      o.getWorldPosition(pos);
      if (o.isPointLight) {
        lightSources.point.push({
          pos, color: o.color.clone(), intensity: o.intensity,
          distance: o.distance, decay: o.decay,
        });
      } else {
        const target = new THREE.Vector3();
        o.target.updateWorldMatrix(true, false);
        o.target.getWorldPosition(target);
        lightSources.spot.push({
          pos, target, color: o.color.clone(), intensity: o.intensity,
          distance: o.distance, decay: o.decay, angle: o.angle, penumbra: o.penumbra,
        });
      }
      if (o.parent) o.parent.remove(o);
      if (o.isSpotLight && o.target && o.target.parent) o.target.parent.remove(o.target);
    }
  }

  function makeSlot(kind) {
    let light;
    if (kind === "point") light = new THREE.PointLight(0xffffff, 0, 10, 2);
    else { light = new THREE.SpotLight(0xffffff, 0, 10, 0.5, 0.9, 2); scene.add(light.target); }
    light.intensity = 0;
    scene.add(light);
    return { kind, light, src: null, want: null, level: 0 };
  }
  const pointSlots = Array.from({ length: POOL_POINTS }, () => makeSlot("point"));
  const spotSlots = Array.from({ length: POOL_SPOTS }, () => makeSlot("spot"));

  function applySource(slot, src) {
    const l = slot.light;
    if (!src) return;
    l.position.copy(src.pos);
    l.color.copy(src.color);
    l.distance = src.distance;
    l.decay = src.decay;
    if (slot.kind === "spot") {
      l.angle = src.angle;
      l.penumbra = src.penumbra;
      l.target.position.copy(src.target);
      l.target.updateMatrixWorld();
    }
  }

  // choose which sources belong to the slots: the nearest to the camera (within reach),
  // with a small bonus for the lights already in a slot so the set does not flicker at
  // the boundary between two rooms. Slots keep their current source when it stays in the
  // top set, so moving through a doorway changes one slot at a time rather than all of them.
  function assignPool(slots, sources, camPos) {
    const curSet = new Set();
    for (const sl of slots) if (sl.want) curSet.add(sl.want);
    const cands = [];
    for (const s of sources) {
      const d = Math.hypot(s.pos.x - camPos.x, s.pos.y - camPos.y, s.pos.z - camPos.z);
      if (d > s.distance + 4) continue;
      cands.push({ s, score: d - (curSet.has(s) ? 0.6 : 0) });
    }
    cands.sort((a, b) => a.score - b.score);
    const top = cands.slice(0, slots.length).map((c) => c.s);
    const topSet = new Set(top);
    const wants = new Array(slots.length).fill(null);
    const used = new Set();
    for (let i = 0; i < slots.length; i++) {
      const w = slots[i].want;
      if (w && topSet.has(w) && !used.has(w)) { wants[i] = w; used.add(w); }
    }
    for (let i = 0; i < slots.length; i++) {
      if (wants[i]) continue;
      for (const s of top) {
        if (!used.has(s)) { wants[i] = s; used.add(s); break; }
      }
    }
    return wants;
  }

  let poolLast = 0;
  function updateLightPool(camera, time) {
    const dt = Math.min(0.1, Math.max(0.001, time - poolLast || 0.016));
    poolLast = time;
    const camPos = camera.position;
    for (const [slots, sources] of [[pointSlots, lightSources.point], [spotSlots, lightSources.spot]]) {
      const wants = assignPool(slots, sources, camPos);
      for (let i = 0; i < slots.length; i++) {
        const sl = slots[i];
        sl.want = wants[i];
        if (sl.src !== sl.want && sl.level <= 0) {
          sl.src = sl.want;
          if (sl.src) applySource(sl, sl.src);
        }
        if (sl.src !== sl.want) sl.level = Math.max(0, sl.level - dt * 6);
        else sl.level = Math.min(1, sl.level + dt * 5);
        sl.light.intensity = sl.src ? sl.src.intensity * sl.level : 0;
      }
    }
  }

  const lightPool = {
    pointSlots, spotSlots,
    sourceCounts: { point: lightSources.point.length, spot: lightSources.spot.length },
    update: updateLightPool,
    info() {
      const describe = (slots) => slots.map((s) => ({
        level: Math.round(s.level * 100) / 100,
        intensity: Math.round(s.light.intensity * 100) / 100,
        pos: s.src ? [+s.src.pos.x.toFixed(2), +s.src.pos.y.toFixed(2), +s.src.pos.z.toFixed(2)] : null,
      })).filter((s) => s.pos);
      return {
        pointSlots: POOL_POINTS, spotSlots: POOL_SPOTS,
        sourcePoints: lightSources.point.length, sourceSpots: lightSources.spot.length,
        activePoints: describe(pointSlots), activeSpots: describe(spotSlots),
      };
    },
  };

  /* ====================================================== dynamic helpers */

  const REFLECT_HIDDEN = [water, water07W, water07E, water12, dust.pts, G.decal];
  const _frustum = new THREE.Frustum();
  const _projScreen = new THREE.Matrix4();
  const _mirrorCenter = new THREE.Vector3();
  let reflectionFrame = 0;
  const _n = new THREE.Vector3(), _rp = new THREE.Vector3(), _cp = new THREE.Vector3();
  const _view = new THREE.Vector3(), _look = new THREE.Vector3(), _target = new THREE.Vector3();
  const _rot = new THREE.Matrix4();

  // every still water surface in the building: the court's pool and the two basins of room 07
  const MIRRORS = [
    { mesh: water, rt: waterRT, tm: textureMatrix, radius: 4.0, sphere: new THREE.Sphere(new THREE.Vector3(), 4.0), inRegion: (p) => !(p.x < -6.2 || p.x > 6.2 || p.z < -5.6 || p.z > 13.6) },
    { mesh: water07W, rt: water07RT, tm: textureMatrix07, radius: 5.2, sphere: new THREE.Sphere(new THREE.Vector3(), 5.2), inRegion: (p) => !(p.x < 9.4 || p.x > 20.1 || p.z < -54.7 || p.z > -43.2) },
  ];

  function renderReflection(camera) {
    // only worth it while the visitor is in a room that has water and a mirror is in view;
    // on phones every other frame (≈30 fps) keeps the pass around half as often
    reflectionFrame++;
    if (coarse && (reflectionFrame & 1)) return;
    camera.updateMatrixWorld();
    _projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_projScreen);
    const p = camera.position;
    for (const mir of MIRRORS) {
      if (!mir.inRegion(p)) continue;
      mir.mesh.getWorldPosition(_mirrorCenter);
      mir.sphere.center.copy(_mirrorCenter);
      if (!_frustum.intersectsSphere(mir.sphere)) continue;
      camera.updateMatrixWorld();
      mir.mesh.updateMatrixWorld();
      _n.set(0, 0, 1).applyMatrix4(_rot.extractRotation(mir.mesh.matrixWorld));
      _rp.setFromMatrixPosition(mir.mesh.matrixWorld);
      _cp.setFromMatrixPosition(camera.matrixWorld);

      _view.copy(_rp).sub(_cp);
      if (_view.dot(_n) > 0) continue; // looking from below the mirror
      _view.reflect(_n).negate().add(_rp);

      _rot.extractRotation(camera.matrixWorld);
      _look.set(0, 0, -1).applyMatrix4(_rot).add(_cp);
      _target.copy(_rp).sub(_look).reflect(_n).negate().add(_rp);

      virtualCam.position.copy(_view);
      virtualCam.up.set(0, 1, 0).applyMatrix4(_rot).reflect(_n);
      virtualCam.lookAt(_target);
      virtualCam.near = camera.near;
      virtualCam.far = camera.far;
      virtualCam.updateMatrixWorld();
      virtualCam.projectionMatrix.copy(camera.projectionMatrix);
      virtualCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);

      mir.tm.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
      mir.tm.multiply(virtualCam.projectionMatrix);
      mir.tm.multiply(virtualCam.matrixWorldInverse);

      const wasVisible = REFLECT_HIDDEN.map((o) => o.visible);
      REFLECT_HIDDEN.forEach((o) => { o.visible = false; });
      const prevTarget = renderer.getRenderTarget();
      renderer.setRenderTarget(mir.rt);
      renderer.clear();
      renderer.render(scene, virtualCam);
      renderer.setRenderTarget(prevTarget);
      REFLECT_HIDDEN.forEach((o, i) => { o.visible = wasVisible[i]; });
    }
  }

  function tick(time, camera) {
    skyMat.uniforms.uTime.value = time;
    sky6Mat.uniforms.uTime.value = time;
    waterMat.uniforms.uTime.value = time;
    waterMat.uniforms.uCamPos.value.copy(camera.position);
    water07Mat.uniforms.uTime.value = time;
    water07Mat.uniforms.uCamPos.value.copy(camera.position);
    for (const bm of beamMats) bm.uniforms.uTime.value = time;

    // dust drifting slowly in the court light
    const arr = dust.pts.geometry.attributes.position.array;
    for (let i = 0; i < arr.length; i += 3) {
      const bx = dust.base[i], by = dust.base[i + 1], bz = dust.base[i + 2];
      arr[i] = bx + Math.sin(time * 0.11 + by * 1.7) * 0.22;
      arr[i + 1] = by + Math.sin(time * 0.07 + bx * 2.3) * 0.28;
      arr[i + 2] = bz + Math.cos(time * 0.09 + bx * 1.3) * 0.22;
    }
    dust.pts.geometry.attributes.position.needsUpdate = true;

    // golden dust drifting slowly in the shaft of room 65
    {
      const a65 = dust65.pts.geometry.attributes.position.array;
      for (let i = 0; i < a65.length; i += 3) {
        const bx = dust65.base[i], by = dust65.base[i + 1], bz = dust65.base[i + 2];
        a65[i] = bx + Math.sin(time * 0.13 + by * 1.9) * 0.045;
        a65[i + 1] = by + Math.sin(time * 0.09 + bx * 2.1) * 0.06;
        a65[i + 2] = bz + Math.cos(time * 0.11 + bx * 1.4) * 0.045;
      }
      dust65.pts.geometry.attributes.position.needsUpdate = true;
    }

    // pale motes drifting slowly in the deep water of room 66
    {
      const a66 = dust66.pts.geometry.attributes.position.array;
      for (let i = 0; i < a66.length; i += 3) {
        const bx = dust66.base[i], by = dust66.base[i + 1], bz = dust66.base[i + 2];
        a66[i] = bx + Math.sin(time * 0.11 + by * 1.7) * 0.16;
        a66[i + 1] = by + Math.sin(time * 0.08 + bx * 1.9) * 0.20;
        a66[i + 2] = bz + Math.cos(time * 0.10 + bx * 1.3) * 0.16;
      }
      dust66.pts.geometry.attributes.position.needsUpdate = true;
    }

    // golden motes drifting slowly in the light of room 67
    {
      const a67 = dust67.pts.geometry.attributes.position.array;
      for (let i = 0; i < a67.length; i += 3) {
        const bx = dust67.base[i], by = dust67.base[i + 1], bz = dust67.base[i + 2];
        a67[i] = bx + Math.sin(time * 0.11 + by * 1.7) * 0.16;
        a67[i + 1] = by + Math.sin(time * 0.08 + bx * 1.9) * 0.20;
        a67[i + 2] = bz + Math.cos(time * 0.10 + bx * 1.3) * 0.16;
      }
      dust67.pts.geometry.attributes.position.needsUpdate = true;
    }

    // pearl motes drifting slowly in the light of room 68
    {
      const a68 = dust68.pts.geometry.attributes.position.array;
      for (let i = 0; i < a68.length; i += 3) {
        const bx = dust68.base[i], by = dust68.base[i + 1], bz = dust68.base[i + 2];
        a68[i] = bx + Math.sin(time * 0.11 + by * 1.7) * 0.16;
        a68[i + 1] = by + Math.sin(time * 0.08 + bx * 1.9) * 0.20;
        a68[i + 2] = bz + Math.cos(time * 0.10 + bx * 1.3) * 0.16;
      }
      dust68.pts.geometry.attributes.position.needsUpdate = true;
    }

    // pearl motes drifting slowly in the light of room 69
    {
      const a69 = dust69.pts.geometry.attributes.position.array;
      for (let i = 0; i < a69.length; i += 3) {
        const bx = dust69.base[i], by = dust69.base[i + 1], bz = dust69.base[i + 2];
        a69[i] = bx + Math.sin(time * 0.11 + by * 1.7) * 0.16;
        a69[i + 1] = by + Math.sin(time * 0.08 + bx * 1.9) * 0.20;
        a69[i + 2] = bz + Math.cos(time * 0.10 + bx * 1.3) * 0.16;
      }
      dust69.pts.geometry.attributes.position.needsUpdate = true;
    }

    // pearl motes drifting slowly in the light of room 70
    {
      const a70 = dust70.pts.geometry.attributes.position.array;
      for (let i = 0; i < a70.length; i += 3) {
        const bx = dust70.base[i], by = dust70.base[i + 1], bz = dust70.base[i + 2];
        a70[i] = bx + Math.sin(time * 0.11 + by * 1.7) * 0.16;
        a70[i + 1] = by + Math.sin(time * 0.08 + bx * 1.9) * 0.20;
        a70[i + 2] = bz + Math.cos(time * 0.10 + bx * 1.3) * 0.16;
      }
      dust70.pts.geometry.attributes.position.needsUpdate = true;
    }

    // pearl motes drifting slowly in the light of room 71
    {
      const a71 = dust71.pts.geometry.attributes.position.array;
      for (let i = 0; i < a71.length; i += 3) {
        const bx = dust71.base[i], by = dust71.base[i + 1], bz = dust71.base[i + 2];
        a71[i] = bx + Math.sin(time * 0.11 + by * 1.7) * 0.16;
        a71[i + 1] = by + Math.sin(time * 0.08 + bx * 1.9) * 0.20;
        a71[i + 2] = bz + Math.cos(time * 0.10 + bx * 1.3) * 0.16;
      }
      dust71.pts.geometry.attributes.position.needsUpdate = true;
    }

    // pearl motes drifting slowly in the light of room 72
    {
      const a72 = dust72.pts.geometry.attributes.position.array;
      for (let i = 0; i < a72.length; i += 3) {
        const bx = dust72.base[i], by = dust72.base[i + 1], bz = dust72.base[i + 2];
        a72[i] = bx + Math.sin(time * 0.11 + by * 1.7) * 0.16;
        a72[i + 1] = by + Math.sin(time * 0.08 + bx * 1.9) * 0.20;
        a72[i + 2] = bz + Math.cos(time * 0.10 + bx * 1.3) * 0.16;
      }
      dust72.pts.geometry.attributes.position.needsUpdate = true;
    }

    // pearl motes drifting slowly in the light of room 73
    {
      const a73 = dust73.pts.geometry.attributes.position.array;
      for (let i = 0; i < a73.length; i += 3) {
        const bx = dust73.base[i], by = dust73.base[i + 1], bz = dust73.base[i + 2];
        a73[i] = bx + Math.sin(time * 0.11 + by * 1.7) * 0.16;
        a73[i + 1] = by + Math.sin(time * 0.08 + bx * 1.9) * 0.20;
        a73[i + 2] = bz + Math.cos(time * 0.10 + bx * 1.3) * 0.16;
      }
      dust73.pts.geometry.attributes.position.needsUpdate = true;
    }

    // pearl motes drifting slowly in the light of room 74
    {
      const a74 = dust74.pts.geometry.attributes.position.array;
      for (let i = 0; i < a74.length; i += 3) {
        const bx = dust74.base[i], by = dust74.base[i + 1], bz = dust74.base[i + 2];
        a74[i] = bx + Math.sin(time * 0.11 + by * 1.7) * 0.16;
        a74[i + 1] = by + Math.sin(time * 0.08 + bx * 1.9) * 0.20;
        a74[i + 2] = bz + Math.cos(time * 0.10 + bx * 1.3) * 0.16;
      }
      dust74.pts.geometry.attributes.position.needsUpdate = true;
    }

    // pearl motes drifting slowly in the light of room 75
    {
      const a75 = dust75.pts.geometry.attributes.position.array;
      for (let i = 0; i < a75.length; i += 3) {
        const bx = dust75.base[i], by = dust75.base[i + 1], bz = dust75.base[i + 2];
        a75[i] = bx + Math.sin(time * 0.11 + by * 1.7) * 0.16;
        a75[i + 1] = by + Math.sin(time * 0.08 + bx * 1.9) * 0.20;
        a75[i + 2] = bz + Math.cos(time * 0.10 + bx * 1.3) * 0.16;
      }
      dust75.pts.geometry.attributes.position.needsUpdate = true;
    }

    // pearl motes drifting slowly in the light of room 76
    {
      const a76 = dust76.pts.geometry.attributes.position.array;
      for (let i = 0; i < a76.length; i += 3) {
        const bx = dust76.base[i], by = dust76.base[i + 1], bz = dust76.base[i + 2];
        a76[i] = bx + Math.sin(time * 0.11 + by * 1.7) * 0.16;
        a76[i + 1] = by + Math.sin(time * 0.08 + bx * 1.9) * 0.20;
        a76[i + 2] = bz + Math.cos(time * 0.10 + bx * 1.3) * 0.16;
      }
      dust76.pts.geometry.attributes.position.needsUpdate = true;
    }

    // pearl motes drifting slowly in the light of room 77
    {
      const a77 = dust77.pts.geometry.attributes.position.array;
      for (let i = 0; i < a77.length; i += 3) {
        const bx = dust77.base[i], by = dust77.base[i + 1], bz = dust77.base[i + 2];
        a77[i] = bx + Math.sin(time * 0.11 + by * 1.7) * 0.16;
        a77[i + 1] = by + Math.sin(time * 0.08 + bx * 1.9) * 0.20;
        a77[i + 2] = bz + Math.cos(time * 0.10 + bx * 1.3) * 0.16;
      }
      dust77.pts.geometry.attributes.position.needsUpdate = true;
    }

    // cold star dust drifting slowly in the light of room 78
    {
      const a78 = dust78.pts.geometry.attributes.position.array;
      for (let i = 0; i < a78.length; i += 3) {
        const bx = dust78.base[i], by = dust78.base[i + 1], bz = dust78.base[i + 2];
        a78[i] = bx + Math.sin(time * 0.11 + by * 1.7) * 0.16;
        a78[i + 1] = by + Math.sin(time * 0.08 + bx * 1.9) * 0.20;
        a78[i + 2] = bz + Math.cos(time * 0.10 + bx * 1.3) * 0.16;
      }
      dust78.pts.geometry.attributes.position.needsUpdate = true;
    }

    // bronze motes of air drifting slowly in the light of room 79
    {
      const a79 = dust79.pts.geometry.attributes.position.array;
      for (let i = 0; i < a79.length; i += 3) {
        const bx = dust79.base[i], by = dust79.base[i + 1], bz = dust79.base[i + 2];
        a79[i] = bx + Math.sin(time * 0.10 + by * 1.6) * 0.15;
        a79[i + 1] = by + Math.sin(time * 0.07 + bx * 1.8) * 0.21;
        a79[i + 2] = bz + Math.cos(time * 0.09 + bx * 1.2) * 0.15;
      }
      dust79.pts.geometry.attributes.position.needsUpdate = true;
    }

    // amber motes of air drifting slowly in the light of room 80
    {
      const a80 = dust80.pts.geometry.attributes.position.array;
      for (let i = 0; i < a80.length; i += 3) {
        const bx = dust80.base[i], by = dust80.base[i + 1], bz = dust80.base[i + 2];
        a80[i] = bx + Math.sin(time * 0.10 + by * 1.6) * 0.15;
        a80[i + 1] = by + Math.sin(time * 0.07 + bx * 1.8) * 0.21;
        a80[i + 2] = bz + Math.cos(time * 0.09 + bx * 1.2) * 0.15;
      }
      dust80.pts.geometry.attributes.position.needsUpdate = true;
    }

    // ivory-bronze motes of air drifting slowly in the light of room 81
    {
      const a81 = dust81.pts.geometry.attributes.position.array;
      for (let i = 0; i < a81.length; i += 3) {
        const bx = dust81.base[i], by = dust81.base[i + 1], bz = dust81.base[i + 2];
        a81[i] = bx + Math.sin(time * 0.10 + by * 1.6) * 0.15;
        a81[i + 1] = by + Math.sin(time * 0.07 + bx * 1.8) * 0.21;
        a81[i + 2] = bz + Math.cos(time * 0.09 + bx * 1.2) * 0.15;
      }
      dust81.pts.geometry.attributes.position.needsUpdate = true;
    }

    // bronze-ivory motes of air drifting slowly in the light of room 82
    {
      const a82 = dust82.pts.geometry.attributes.position.array;
      for (let i = 0; i < a82.length; i += 3) {
        const bx = dust82.base[i], by = dust82.base[i + 1], bz = dust82.base[i + 2];
        a82[i] = bx + Math.sin(time * 0.10 + by * 1.6) * 0.15;
        a82[i + 1] = by + Math.sin(time * 0.07 + bx * 1.8) * 0.21;
        a82[i + 2] = bz + Math.cos(time * 0.09 + bx * 1.2) * 0.15;
      }
      dust82.pts.geometry.attributes.position.needsUpdate = true;
    }

    // bronze-ivory motes of air drifting slowly in the light of room 83
    {
      const a83 = dust83.pts.geometry.attributes.position.array;
      for (let i = 0; i < a83.length; i += 3) {
        const bx = dust83.base[i], by = dust83.base[i + 1], bz = dust83.base[i + 2];
        a83[i] = bx + Math.sin(time * 0.10 + by * 1.6) * 0.15;
        a83[i + 1] = by + Math.sin(time * 0.07 + bx * 1.8) * 0.21;
        a83[i + 2] = bz + Math.cos(time * 0.09 + bx * 1.2) * 0.15;
      }
      dust83.pts.geometry.attributes.position.needsUpdate = true;
    }

    // bronze-ivory motes of air drifting slowly in the light of room 84
    {
      const a84 = dust84.pts.geometry.attributes.position.array;
      for (let i = 0; i < a84.length; i += 3) {
        const bx = dust84.base[i], by = dust84.base[i + 1], bz = dust84.base[i + 2];
        a84[i] = bx + Math.sin(time * 0.10 + by * 1.6) * 0.15;
        a84[i + 1] = by + Math.sin(time * 0.07 + bx * 1.8) * 0.21;
        a84[i + 2] = bz + Math.cos(time * 0.09 + bx * 1.2) * 0.15;
      }
      dust84.pts.geometry.attributes.position.needsUpdate = true;
    }

    // bronze-ivory motes of air drifting slowly in the light of room 85
    {
      const a85 = dust85.pts.geometry.attributes.position.array;
      for (let i = 0; i < a85.length; i += 3) {
        const bx = dust85.base[i], by = dust85.base[i + 1], bz = dust85.base[i + 2];
        a85[i] = bx + Math.sin(time * 0.10 + by * 1.6) * 0.15;
        a85[i + 1] = by + Math.sin(time * 0.07 + bx * 1.8) * 0.21;
        a85[i + 2] = bz + Math.cos(time * 0.09 + bx * 1.2) * 0.15;
      }
      dust85.pts.geometry.attributes.position.needsUpdate = true;
    }

    // bronze-ivory motes of air drifting slowly in the light of room 86
    {
      const a86 = dust86.pts.geometry.attributes.position.array;
      for (let i = 0; i < a86.length; i += 3) {
        const bx = dust86.base[i], by = dust86.base[i + 1], bz = dust86.base[i + 2];
        a86[i] = bx + Math.sin(time * 0.10 + by * 1.6) * 0.15;
        a86[i + 1] = by + Math.sin(time * 0.07 + bx * 1.8) * 0.21;
        a86[i + 2] = bz + Math.cos(time * 0.09 + bx * 1.2) * 0.15;
      }
      dust86.pts.geometry.attributes.position.needsUpdate = true;
    }

    // bronze-ivory motes of air drifting slowly in the light of room 87
    {
      const a87 = dust87.pts.geometry.attributes.position.array;
      for (let i = 0; i < a87.length; i += 3) {
        const bx = dust87.base[i], by = dust87.base[i + 1], bz = dust87.base[i + 2];
        a87[i] = bx + Math.sin(time * 0.10 + by * 1.6) * 0.15;
        a87[i + 1] = by + Math.sin(time * 0.07 + bx * 1.8) * 0.21;
        a87[i + 2] = bz + Math.cos(time * 0.09 + bx * 1.2) * 0.15;
      }
      dust87.pts.geometry.attributes.position.needsUpdate = true;
    }

    // bronze-ivory motes of air drifting slowly in the light of room 88
    {
      const a88 = dust88.pts.geometry.attributes.position.array;
      for (let i = 0; i < a88.length; i += 3) {
        const bx = dust88.base[i], by = dust88.base[i + 1], bz = dust88.base[i + 2];
        a88[i] = bx + Math.sin(time * 0.10 + by * 1.6) * 0.15;
        a88[i + 1] = by + Math.sin(time * 0.07 + bx * 1.8) * 0.21;
        a88[i + 2] = bz + Math.cos(time * 0.09 + bx * 1.2) * 0.15;
      }
      dust88.pts.geometry.attributes.position.needsUpdate = true;
    }

    // ivory-slate motes of air drifting slowly in the light of room 89
    {
      const a89 = dust89.pts.geometry.attributes.position.array;
      for (let i = 0; i < a89.length; i += 3) {
        const bx = dust89.base[i], by = dust89.base[i + 1], bz = dust89.base[i + 2];
        a89[i] = bx + Math.sin(time * 0.10 + by * 1.6) * 0.15;
        a89[i + 1] = by + Math.sin(time * 0.07 + bx * 1.8) * 0.21;
        a89[i + 2] = bz + Math.cos(time * 0.09 + bx * 1.2) * 0.15;
      }
      dust89.pts.geometry.attributes.position.needsUpdate = true;
    }

    // ivory-slate motes of air drifting slowly in the light of room 90
    {
      const a90 = dust90.pts.geometry.attributes.position.array;
      for (let i = 0; i < a90.length; i += 3) {
        const bx = dust90.base[i], by = dust90.base[i + 1], bz = dust90.base[i + 2];
        a90[i] = bx + Math.sin(time * 0.10 + by * 1.6) * 0.15;
        a90[i + 1] = by + Math.sin(time * 0.07 + bx * 1.8) * 0.21;
        a90[i + 2] = bz + Math.cos(time * 0.09 + bx * 1.2) * 0.15;
      }
      dust90.pts.geometry.attributes.position.needsUpdate = true;
    }

    updateLightPool(camera, time);
    renderReflection(camera);
  }

  return {
    root, groups: G, tex, materials: M, workInfo, floorMeshes, artMeshes,
    tick, water, dust, skyMat, lightPool, setArtworkImage, artTextures,
  };
}
