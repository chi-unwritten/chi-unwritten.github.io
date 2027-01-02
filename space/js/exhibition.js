/* ==========================================================================
   CHI — In Space · gallery controller
   Renderer, camera, walking (click-to-walk A* on a 0.22 m grid + WASD),
   drag-to-look, hover/tap on works, quick navigation, bilingual panel,
   and the entry sequence.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";
import { WORKS, ZONES, STR, VIEWS, TWO_D_URL } from "./data.js";
import { BreathingGrid } from "./breathing-grid.js";
import { TouchedPaper } from "./touched-paper.js";
import { Afterglow } from "./afterglow.js";
import { Afterimage } from "./afterimage.js";
import { Echo } from "./echo.js";
import { Erase } from "./erase.js";
import { Rift } from "./rift.js";
import { Overflow } from "./overflow.js";
import { Cooled } from "./cooled.js";
import { AshGrain } from "./ashgrain.js";
import { Beneath } from "./beneath.js";
import { Windmet } from "./windmet.js";
import { Windleft } from "./windleft.js";
import { Sunkensky } from "./sunkensky.js";
import { Turneddepth } from "./turneddepth.js";
import { Eddyrings } from "./eddyrings.js";
import { Nodescooled } from "./nodescooled.js";
import { Foldedmesh } from "./foldedmesh.js";
import { Inwardfold } from "./inwardfold.js";
import { Firstbreath } from "./firstbreath.js";
import { Grainbreath } from "./grainbreath.js";
import { Breathcolour } from "./breathcolour.js";
import { Colourturns } from "./colourturns.js";
import { Platefloor } from "./platefloor.js";
import { buildExhibition, NAV_CELLS, BLOCK_RECTS } from "./architecture.js";
import { Ambience } from "./ambience.js";

const $ = (id) => document.getElementById(id);
const rootEl = document.documentElement;
const canvas = $("scene");
const veil = $("veil");
const veilFill = $("veil-fill");
const fade = $("fade");
const panel = $("panel");
const panelBody = $("panel-body");
const navButtons = Array.from(document.querySelectorAll(".rail-btn"));
const hoverTip = $("hoverTip");

const params = new URLSearchParams(location.search);
let lang = rootEl.getAttribute("data-lang") === "ko" ? "ko" : "en";
const isCoarse = matchMedia("(pointer: coarse)").matches || innerWidth < 760;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const EYE = 1.58;

const L = (o) => (o ? (o[lang] != null ? o[lang] : o.en) : "");
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* --------------------------------------------------------------- fallback */

function showFallback() {
  veil.classList.add("is-out");
  const fb = $("fallback");
  fb.hidden = false;
  $("fallback-link").textContent = (/^https?:/.test(TWO_D_URL) ? TWO_D_URL.replace(/^https?:\/\//, "") : "chi-unwritten.github.io") + " →";
  $("fallback-link").href = TWO_D_URL;
}

/* -------------------------------------------------------------- renderer */

let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas, antialias: !isCoarse, alpha: false, stencil: false,
    powerPreference: "high-performance",
  });
  const gl = renderer.getContext();
  if (!gl || (typeof WebGLRenderingContext !== "undefined" && !(gl instanceof WebGLRenderingContext) && !(gl instanceof WebGL2RenderingContext))) {
    throw new Error("no webgl context");
  }
} catch (e) {
  showFallback();
  throw e;
}

const dprOverride = parseFloat(params.get("dpr"));
// phones: cap the drawing buffer at 1.25× to cut fragment work by ~60% against DPR 2
const dprCap = isCoarse ? 1.25 : 2;
const dpr = Number.isFinite(dprOverride) ? clamp(dprOverride, 0.5, 2) : Math.min(window.devicePixelRatio || 1, dprCap);
renderer.setPixelRatio(dpr);
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
// near/far kept tight (0.18 / 80) — a 0.05 near plane on a mobile depth buffer loses precision across the 40 m gallery
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.18, 80);
camera.rotation.order = "YXZ";

function fovFor(aspect) {
  if (aspect < 0.8) return 74;
  if (aspect < 1.25) return 62;
  return 55;
}
function onResize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = fovFor(camera.aspect);
  camera.updateProjectionMatrix();
}
camera.fov = fovFor(innerWidth / innerHeight);
camera.updateProjectionMatrix();
addEventListener("resize", onResize);

/* -------------------------------------------------------------- preload */

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error("image " + src));
    im.src = src;
  });
}

$("back2d").href = TWO_D_URL + "works.html";
if (veilFill) veilFill.style.width = "10%";

let images = {};
// First frame waits only for the court and the opening rooms; the other plates are
// swapped in on the wall as they arrive (see loadRestInBackground below).
const PRIORITY_IDS = ["01", "03", "04"];
const stills = WORKS.filter((w) => !w.live);
const priorityWorks = stills.filter((w) => PRIORITY_IDS.includes(w.id));
const restWorks = stills.filter((w) => !PRIORITY_IDS.includes(w.id));
const loadedIds = new Set();
try {
  await Promise.all(priorityWorks.map(async (w) => { images[w.id] = await loadImage(w.image); loadedIds.add(w.id); }));
} catch (e) {
  console.warn("image preload problem", e);
}
if (veilFill) veilFill.style.width = "46%";
try { images["wall75"] = await loadImage("assets/wall_75.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall76"] = await loadImage("assets/wall_76.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall77"] = await loadImage("assets/wall_77.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall78"] = await loadImage("assets/wall_78.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall79"] = await loadImage("assets/wall_79.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall80"] = await loadImage("assets/wall_80.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall81"] = await loadImage("assets/wall_81.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall82"] = await loadImage("assets/wall_82.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall83"] = await loadImage("assets/wall_83.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall84"] = await loadImage("assets/wall_84.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall85"] = await loadImage("assets/wall_85.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall86"] = await loadImage("assets/wall_86.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall87"] = await loadImage("assets/wall_87.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall88"] = await loadImage("assets/wall_88.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall89"] = await loadImage("assets/wall_89.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall90"] = await loadImage("assets/wall_90.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall91"] = await loadImage("assets/wall_91.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall92"] = await loadImage("assets/wall_92.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall93"] = await loadImage("assets/wall_93.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall94"] = await loadImage("assets/wall_94.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall95"] = await loadImage("assets/wall_95.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall96"] = await loadImage("assets/wall_96.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall97"] = await loadImage("assets/wall_97.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall98"] = await loadImage("assets/wall_98.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall99"] = await loadImage("assets/wall_99.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall100"] = await loadImage("assets/wall_100.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall101"] = await loadImage("assets/wall_101.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall102"] = await loadImage("assets/wall_102.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall103"] = await loadImage("assets/wall_103.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall104"] = await loadImage("assets/wall_104.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall105"] = await loadImage("assets/wall_105.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall106"] = await loadImage("assets/wall_106.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall107"] = await loadImage("assets/wall_107.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall108"] = await loadImage("assets/wall_108.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall109"] = await loadImage("assets/wall_109.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall110"] = await loadImage("assets/wall_110.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall111"] = await loadImage("assets/wall_111.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall112"] = await loadImage("assets/wall_112.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall113"] = await loadImage("assets/wall_113.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall114"] = await loadImage("assets/wall_114.jpg"); } catch (e) { console.warn("wall image problem", e); }
try { images["wall115"] = await loadImage("assets/wall_115.jpg"); } catch (e) { console.warn("wall image problem", e); }

/* ------------------------------------------------------------ the building */

const grid = new BreathingGrid({
  size: isCoarse ? 640 : 1024,
  anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
});

const paper09 = new TouchedPaper({
  gw: isCoarse ? 120 : 150,
  gh: isCoarse ? 160 : 200,
  texW: isCoarse ? 420 : 720,
  texH: isCoarse ? 560 : 960,
  anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
});
const afterglow = new Afterglow({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const afterimage = new Afterimage({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const echo = new Echo({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const erase = new Erase({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const rift = new Rift({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const overflow = new Overflow({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const cooled = new Cooled({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const ashgrain = new AshGrain({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const beneath = new Beneath({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const windmet = new Windmet({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const windleft = new Windleft({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const sunkensky = new Sunkensky({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const turneddepth = new Turneddepth({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const eddyrings = new Eddyrings({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const nodescooled = new Nodescooled({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const foldedmesh = new Foldedmesh({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const inwardfold = new Inwardfold({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const firstbreath = new Firstbreath({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const grainbreath = new Grainbreath({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const breathcolour = new Breathcolour({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
const colourturns = new Colourturns({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
// works 35–44: each room's floor is its own plate, quietly alive (small base image → living field)
const floorBase = (n, o) => new Platefloor({
  src: `assets/floor_${n}.jpg`, seed: n,
  w: isCoarse ? 360 : 480, h: isCoarse ? 480 : 640,
  anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()), ...o,
});
const floor35 = floorBase(35, { gain: 0.95, amp: 0.055, swell: 0.045 });
const floor36 = floorBase(36, { gain: 1.0, amp: 0.05, swell: 0.04, mode: "radial", rate: 0.8 });
const floor37 = floorBase(37, { gain: 0.72, amp: 0.035, swell: 0.03, rate: 0.8 });
const floor38 = floorBase(38, { gain: 1.0, amp: 0.055, swell: 0.045, rate: 0.9 });
const floor39 = floorBase(39, { gain: 1.0, amp: 0.05, swell: 0.05, rate: 0.8 });
const floor40 = floorBase(40, { gain: 0.95, amp: 0.05, swell: 0.04, rate: 0.8 });
const floor41 = floorBase(41, { gain: 1.0, amp: 0.045, swell: 0.045, rate: 0.7 });
const floor42 = floorBase(42, { gain: 0.72, amp: 0.03, swell: 0.025, rate: 0.8 });
const floor43 = floorBase(43, { gain: 1.0, amp: 0.05, swell: 0.045, rate: 0.8 });
const floor44 = floorBase(44, { gain: 1.0, amp: 0.05, swell: 0.04, mode: "radial", rate: 0.7 });
const floor45 = floorBase(45, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.75 });
const floor46 = floorBase(46, { gain: 0.90, amp: 0.05, swell: 0.04, rate: 0.8 });
const floor47 = floorBase(47, { gain: 0.95, amp: 0.05, swell: 0.04, rate: 0.8 });
const floor48 = floorBase(48, { gain: 1.0, amp: 0.04, swell: 0.035, rate: 0.7 });
const floor49 = floorBase(49, { gain: 1.0, amp: 0.045, swell: 0.035, rate: 0.75 });
const floor50 = floorBase(50, { gain: 0.95, amp: 0.05, swell: 0.04, rate: 0.65 });
const floor51 = floorBase(51, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor52 = floorBase(52, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor53 = floorBase(53, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor54 = floorBase(54, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor55 = floorBase(55, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor56 = floorBase(56, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor57 = floorBase(57, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor58 = floorBase(58, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor59 = floorBase(59, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor60 = floorBase(60, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor61 = floorBase(61, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor62 = floorBase(62, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor63 = floorBase(63, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor64 = floorBase(64, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor65 = floorBase(65, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor66 = floorBase(66, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor67 = floorBase(67, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor68 = floorBase(68, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor69 = floorBase(69, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor70 = floorBase(70, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor71 = floorBase(71, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor72 = floorBase(72, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor73 = floorBase(73, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor74 = floorBase(74, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor75 = floorBase(75, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor76 = floorBase(76, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor77 = floorBase(77, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor78 = floorBase(78, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor79 = floorBase(79, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor80 = floorBase(80, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor81 = floorBase(81, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor82 = floorBase(82, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor83 = floorBase(83, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor84 = floorBase(84, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor85 = floorBase(85, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor86 = floorBase(86, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor87 = floorBase(87, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor88 = floorBase(88, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor89 = floorBase(89, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor90 = floorBase(90, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor91 = floorBase(91, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor92 = floorBase(92, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor93 = floorBase(93, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor94 = floorBase(94, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor95 = floorBase(95, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor96 = floorBase(96, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor97 = floorBase(97, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor98 = floorBase(98, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor99 = floorBase(99, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor100 = floorBase(100, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor101 = floorBase(101, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor102 = floorBase(102, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor103 = floorBase(103, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor104 = floorBase(104, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor105 = floorBase(105, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor106 = floorBase(106, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor107 = floorBase(107, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor108 = floorBase(108, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor109 = floorBase(109, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor110 = floorBase(110, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor111 = floorBase(111, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor112 = floorBase(112, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor113 = floorBase(113, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor114 = floorBase(114, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const floor115 = floorBase(115, { gain: 1.0, amp: 0.05, swell: 0.04, rate: 0.7 });
const platefloors = { 35: floor35, 36: floor36, 37: floor37, 38: floor38, 39: floor39, 40: floor40, 41: floor41, 42: floor42, 43: floor43, 44: floor44, 45: floor45, 46: floor46, 47: floor47, 48: floor48, 49: floor49, 50: floor50, 51: floor51, 52: floor52, 53: floor53, 54: floor54, 55: floor55, 56: floor56, 57: floor57, 58: floor58, 59: floor59, 60: floor60, 61: floor61, 62: floor62, 63: floor63, 64: floor64, 65: floor65, 66: floor66, 67: floor67, 68: floor68, 69: floor69, 70: floor70, 71: floor71, 72: floor72, 73: floor73, 74: floor74, 75: floor75, 76: floor76, 77: floor77, 78: floor78, 79: floor79, 80: floor80, 81: floor81, 82: floor82, 83: floor83, 84: floor84, 85: floor85, 86: floor86, 87: floor87, 88: floor88, 89: floor89, 90: floor90, 91: floor91, 92: floor92, 93: floor93, 94: floor94, 95: floor95, 96: floor96, 97: floor97, 98: floor98, 99: floor99, 100: floor100, 101: floor101, 102: floor102, 103: floor103, 104: floor104, 105: floor105, 106: floor106, 107: floor107, 108: floor108, 109: floor109, 110: floor110, 111: floor111, 112: floor112, 113: floor113, 114: floor114, 115: floor115 };
const api = buildExhibition({ scene, renderer, liveTexture: grid.texture, liveTexture09: paper09.texture, liveTexture14: afterglow.texture, liveTexture15: afterimage.texture, liveTexture16: echo.texture, liveTexture17: erase.texture, liveTexture18: rift.texture, liveTexture19: overflow.texture, liveTexture20: cooled.texture, liveTexture21: ashgrain.texture, liveTexture22: beneath.texture, liveTexture23: windmet.texture, liveTexture24: windleft.texture, liveTexture25: sunkensky.texture, liveTexture26: turneddepth.texture, liveTexture27: eddyrings.texture, liveTexture28: nodescooled.texture, liveTexture29: foldedmesh.texture, liveTexture30: inwardfold.texture, liveTexture31: firstbreath.texture, liveTexture32: grainbreath.texture, liveTexture33: breathcolour.texture, liveTexture34: colourturns.texture, liveTexture35: floor35.texture, liveTexture36: floor36.texture, liveTexture37: floor37.texture, liveTexture38: floor38.texture, liveTexture39: floor39.texture, liveTexture40: floor40.texture, liveTexture41: floor41.texture, liveTexture42: floor42.texture, liveTexture43: floor43.texture, liveTexture44: floor44.texture, liveTexture45: floor45.texture, liveTexture46: floor46.texture, liveTexture47: floor47.texture, liveTexture48: floor48.texture, liveTexture49: floor49.texture, liveTexture50: floor50.texture, liveTexture51: floor51.texture, liveTexture52: floor52.texture, liveTexture53: floor53.texture, liveTexture54: floor54.texture, liveTexture55: floor55.texture, liveTexture56: floor56.texture, liveTexture57: floor57.texture, liveTexture58: floor58.texture, liveTexture59: floor59.texture, liveTexture60: floor60.texture, liveTexture61: floor61.texture, liveTexture62: floor62.texture, liveTexture63: floor63.texture, liveTexture64: floor64.texture, liveTexture65: floor65.texture, liveTexture66: floor66.texture, liveTexture67: floor67.texture, liveTexture68: floor68.texture, liveTexture69: floor69.texture, liveTexture70: floor70.texture, liveTexture71: floor71.texture, liveTexture72: floor72.texture, liveTexture73: floor73.texture, liveTexture74: floor74.texture, liveTexture75: floor75.texture, liveTexture76: floor76.texture, liveTexture77: floor77.texture, liveTexture78: floor78.texture, liveTexture79: floor79.texture, liveTexture80: floor80.texture, liveTexture81: floor81.texture, liveTexture82: floor82.texture, liveTexture83: floor83.texture, liveTexture84: floor84.texture, liveTexture85: floor85.texture, liveTexture86: floor86.texture, liveTexture87: floor87.texture, liveTexture88: floor88.texture, liveTexture89: floor89.texture, liveTexture90: floor90.texture, liveTexture91: floor91.texture, liveTexture92: floor92.texture, liveTexture93: floor93.texture, liveTexture94: floor94.texture, liveTexture95: floor95.texture, liveTexture96: floor96.texture, liveTexture97: floor97.texture, liveTexture98: floor98.texture, liveTexture99: floor99.texture, liveTexture100: floor100.texture, liveTexture101: floor101.texture, liveTexture102: floor102.texture, liveTexture103: floor103.texture, liveTexture104: floor104.texture, liveTexture105: floor105.texture, liveTexture106: floor106.texture, liveTexture107: floor107.texture, liveTexture108: floor108.texture, liveTexture109: floor109.texture, liveTexture110: floor110.texture, liveTexture111: floor111.texture, liveTexture112: floor112.texture, liveTexture113: floor113.texture, liveTexture114: floor114.texture, liveTexture115: floor115.texture, images });
const mesh09 = api.artMeshes.find((a) => a.id === "09").mesh;
if (veilFill) veilFill.style.width = "115%";

let restStarted = false;
async function loadRestInBackground() {
  if (restStarted) return;
  restStarted = true;
  const queue = restWorks.slice();
  const worker = async () => {
    while (queue.length) {
      const w = queue.shift();
      try {
        const img = await loadImage(w.image);
        images[w.id] = img;
        api.setArtworkImage(w.id, img);
        loadedIds.add(w.id);
      } catch (e) { console.warn("image load problem", e); }
      // let the frame breathe between uploads
      await new Promise((r) => setTimeout(r, 24));
    }
  };
  await Promise.all([worker(), worker()]);
}

/* ============================================================ NAVIGATION */

const SAMPLE = [
  [0, 0], [1, 0], [-1, 0], [0, 1], [0, -1],
  [0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, 0.7071], [-0.7071, -0.7071],
];
const BODY_R = 0.30;

function pointOk(x, z) {
  for (let i = 0; i < NAV_CELLS.length; i++) {
    const r = NAV_CELLS[i].rect;
    if (x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3]) {
      for (let b = 0; b < BLOCK_RECTS.length; b++) {
        const q = BLOCK_RECTS[b].rect;
        if (x >= q[0] && x <= q[1] && z >= q[2] && z <= q[3]) return false;
      }
      return true;
    }
  }
  return false;
}

function canStand(x, z) {
  for (let i = 0; i < SAMPLE.length; i++) {
    if (!pointOk(x + SAMPLE[i][0] * BODY_R, z + SAMPLE[i][1] * BODY_R)) return false;
  }
  return true;
}

function zoneAt(x, z) {
  for (let i = 0; i < NAV_CELLS.length; i++) {
    const r = NAV_CELLS[i].rect;
    if (x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3]) return NAV_CELLS[i].zone;
  }
  return "court";
}

/* ------------------------------------------------------------ A* grid map */

const GC = 0.22;
const BX0 = -33.6, BX1 = 23.8, BZ0 = -1344.0, BZ1 = 14.2;
const GW = Math.ceil((BX1 - BX0) / GC);
const GH = Math.ceil((BZ1 - BZ0) / GC);
const GN = GW * GH;
const walkable = new Uint8Array(GN);
for (let iz = 0; iz < GH; iz++) {
  for (let ix = 0; ix < GW; ix++) {
    const cx = BX0 + (ix + 0.5) * GC, cz = BZ0 + (iz + 0.5) * GC;
    walkable[iz * GW + ix] = canStand(cx, cz) ? 1 : 0;
  }
}

const cellX = (ix) => BX0 + (ix + 0.5) * GC;
const cellZ = (iz) => BZ0 + (iz + 0.5) * GC;

function cellOf(x, z) {
  const ix = Math.floor((x - BX0) / GC), iz = Math.floor((z - BZ0) / GC);
  if (ix < 0 || iz < 0 || ix >= GW || iz >= GH) return -1;
  const idx = iz * GW + ix;
  return walkable[idx] ? idx : -1;
}

function nearestWalkable(x, z, maxR = 24) {
  const ix0 = clamp(Math.floor((x - BX0) / GC), 0, GW - 1);
  const iz0 = clamp(Math.floor((z - BZ0) / GC), 0, GH - 1);
  let best = -1, bestD = Infinity;
  for (let r = 0; r <= maxR; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const ix = ix0 + dx, iz = iz0 + dz;
        if (ix < 0 || iz < 0 || ix >= GW || iz >= GH) continue;
        const idx = iz * GW + ix;
        if (!walkable[idx]) continue;
        const d = (cellX(ix) - x) ** 2 + (cellZ(iz) - z) ** 2;
        if (d < bestD) { bestD = d; best = idx; }
      }
    }
    if (best >= 0) return best;
  }
  return -1;
}

class MinHeap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) {
    const k = this.k, v = this.v;
    let i = k.length; k.push(key); v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= k[i]) break;
      [k[p], k[i]] = [k[i], k[p]]; [v[p], v[i]] = [v[i], v[p]];
      i = p;
    }
  }
  pop() {
    const k = this.k, v = this.v;
    const topV = v[0];
    const lk = k.pop(), lv = v.pop();
    if (k.length) {
      k[0] = lk; v[0] = lv;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < k.length && k[l] < k[m]) m = l;
        if (r < k.length && k[r] < k[m]) m = r;
        if (m === i) break;
        [k[m], k[i]] = [k[i], k[m]]; [v[m], v[i]] = [v[i], v[m]];
        i = m;
      }
    }
    return topV;
  }
}

const gScore = new Float32Array(GN);
const cameFrom = new Int32Array(GN);
const closed = new Uint8Array(GN);

const NB = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142],
];

function lineWalkable(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(1, Math.ceil(d / 0.09));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!canStand(ax + (bx - ax) * t, az + (bz - az) * t)) return false;
  }
  return true;
}

function findPath(sx, sz, tx, tz) {
  let start = cellOf(sx, sz); if (start < 0) start = nearestWalkable(sx, sz, 8);
  let goal = cellOf(tx, tz); if (goal < 0) goal = nearestWalkable(tx, tz, 14);
  if (start < 0 || goal < 0) return null;

  gScore.fill(Infinity); cameFrom.fill(-1); closed.fill(0);
  const gx = goal % GW, gz = (goal / GW) | 0;
  const hfun = (idx) => {
    const ix = idx % GW, iz = (idx / GW) | 0;
    const dx = Math.abs(ix - gx), dz = Math.abs(iz - gz);
    return (Math.max(dx, dz) + 0.4142 * Math.min(dx, dz));
  };

  const open = new MinHeap();
  gScore[start] = 0;
  open.push(hfun(start), start);
  let found = false;
  let guard = 0;

  while (open.size && guard++ < 60000) {
    const cur = open.pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goal) { found = true; break; }
    const ix = cur % GW, iz = (cur / GW) | 0;
    for (let n = 0; n < 8; n++) {
      const jx = ix + NB[n][0], jz = iz + NB[n][1];
      if (jx < 0 || jz < 0 || jx >= GW || jz >= GH) continue;
      const nb = jz * GW + jx;
      if (!walkable[nb] || closed[nb]) continue;
      if (n >= 4) {
        // no corner cutting
        if (!walkable[iz * GW + jx] || !walkable[jz * GW + ix]) continue;
      }
      const ng = gScore[cur] + NB[n][2];
      if (ng < gScore[nb]) {
        gScore[nb] = ng; cameFrom[nb] = cur;
        open.push(ng + hfun(nb), nb);
      }
    }
  }
  if (!found) return null;

  const pts = [];
  let c = goal;
  while (c >= 0) {
    pts.push({ x: cellX(c % GW), z: cellZ((c / GW) | 0) });
    c = cameFrom[c];
  }
  pts.reverse();

  // exact target appended when it is walkable
  if (canStand(tx, tz)) {
    const last = pts[pts.length - 1];
    if (Math.hypot(last.x - tx, last.z - tz) > 0.05) pts.push({ x: tx, z: tz });
  }

  // string-pull: begin from the exact current position
  const raw = [{ x: sx, z: sz }, ...pts];
  const out = [];
  let i = 0;
  while (i < raw.length - 1) {
    let j = raw.length - 1;
    for (; j > i + 1; j--) {
      if (lineWalkable(raw[i].x, raw[i].z, raw[j].x, raw[j].z)) break;
    }
    out.push(raw[j]);
    i = j;
  }
  // drop a first point that is essentially where we stand
  if (out.length && Math.hypot(out[0].x - sx, out[0].z - sz) < 0.06) out.shift();
  return out;
}

/* ============================================================== CAMERA */

const holder = {
  pos: new THREE.Vector3(VIEWS.hero.pos[0], EYE, VIEWS.hero.pos[2]),
  yaw: VIEWS.hero.yaw,
  pitch: VIEWS.hero.pitch,
};

const walk = { active: false, path: [], idx: 0, speed: 2.7, entry: false, pendingWork: null, align: null };

function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function easeYawTo(target, dt, rate) {
  const d = angDiff(target, holder.yaw);
  holder.yaw += d * (1 - Math.exp(-dt * rate));
  if (Math.abs(d) < 0.004) { holder.yaw = target; return true; }
  return false;
}

function cancelWalkOnManual() {
  walk.active = false; walk.path = []; walk.idx = 0;
  walk.pendingWork = null; walk.align = null; walk.entry = false;
}
function cancelEntry() {
  if (walk.entry) { walk.active = false; walk.path = []; walk.idx = 0; walk.entry = false; }
}

function applyCamera() {
  camera.position.set(holder.pos.x, EYE, holder.pos.z);
  camera.rotation.set(holder.pitch, holder.yaw, 0, "YXZ");
  camera.updateMatrixWorld();
}

function updateWalk(dt) {
  if (walk.active) {
    let remain = walk.speed * dt;
    let guard = 0;
    while (remain > 0 && walk.idx < walk.path.length && guard++ < 8) {
      const t = walk.path[walk.idx];
      const dx = t.x - holder.pos.x, dz = t.z - holder.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= remain + 1e-4) {
        holder.pos.x = t.x; holder.pos.z = t.z;
        remain -= dist; walk.idx++;
      } else {
        holder.pos.x += (dx / dist) * remain;
        holder.pos.z += (dz / dist) * remain;
        if (!pointer.active) easeYawTo(Math.atan2(-dx, -dz), dt, 4.0);
        remain = 0;
      }
    }
    if (walk.idx >= walk.path.length) {
      walk.active = false;
      if (walk.pendingWork) {
        const v = getWorkView(walk.pendingWork);
        walk.align = { yaw: v.yaw, pitch: v.pitch, work: walk.pendingWork, t: 0 };
        walk.pendingWork = null;
      }
    }
  }
  if (walk.align) {
    const a = walk.align;
    const doneY = easeYawTo(a.yaw, dt, 5.5);
    holder.pitch += (a.pitch - holder.pitch) * (1 - Math.exp(-dt * 5.5));
    a.t += dt;
    if ((doneY && Math.abs(a.pitch - holder.pitch) < 0.012) || a.t > 1.15) {
      const id = a.work; walk.align = null;
      holder.pitch = a.pitch;
      openPanel(id);
    }
  }
}

const keys = new Set();
function updateKeys(dt) {
  if (pointer.active) return;
  const k = keys;
  const fwd = ((k.has("w") || k.has("arrowup")) ? 1 : 0) - ((k.has("s") || k.has("arrowdown")) ? 1 : 0);
  const strafe = ((k.has("d") || k.has("arrowright")) ? 1 : 0) - ((k.has("a") || k.has("arrowleft")) ? 1 : 0);
  const turn = (k.has("q") ? 1 : 0) - (k.has("e") ? 1 : 0);
  if (turn) { holder.yaw += turn * 1.7 * dt; cancelEntry(); cancelWalkOnManual(); }
  if (!fwd && !strafe) return;
  cancelEntry(); cancelWalkOnManual(); hoverHide();
  const speed = (k.has("shift") ? 4.6 : 2.75) * dt;
  const sy = Math.sin(holder.yaw), cy = Math.cos(holder.yaw);
  let dx = -sy * fwd + cy * strafe;
  let dz = -cy * fwd - sy * strafe;
  const len = Math.hypot(dx, dz) || 1;
  dx = (dx / len) * speed; dz = (dz / len) * speed;
  const x = holder.pos.x, z = holder.pos.z;
  if (canStand(x + dx, z)) holder.pos.x = x + dx;
  if (canStand(holder.pos.x, z + dz)) holder.pos.z = z + dz;
}

/* ============================================================== POINTER */

const pointer = { active: false, id: null, x: 0, y: 0, sx: 0, sy: 0, moved: false, downT: 0, type: "mouse" };

// touching the live sheet of room 09 (where it was touched)
const paint = { active: false, id: null };
let hover09 = false;
let prevIn9 = false;
let presenceT = 0;
const _presRay = new THREE.Raycaster();
const _presCtr = new THREE.Vector2(0, 0);

function hit09(e) {
  const r = canvas.getBoundingClientRect();
  ndc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
  ndc.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const h = raycaster.intersectObject(mesh09, false);
  return h.length ? h[0] : null;
}
function inGallery09() {
  return holder.pos.x > 0.9 && holder.pos.x < 13.5 && holder.pos.z > -69.8 && holder.pos.z < -58.0;
}

function pointerFromEvent(e) { pointer.x = e.clientX; pointer.y = e.clientY; }

canvas.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse" && e.button !== 0) return;
  // standing before Where It Was Touched: pressing and dragging on the work touches the sheet
  if (!fade.classList.contains("is-on")) {
    const h09 = hit09(e);
    if (h09 && h09.distance < 6.0 && h09.uv) {
      paint.active = true; paint.id = e.pointerId;
      pointer.active = false; pointer.id = null;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      cancelEntry(); cancelWalkOnManual(); hoverHide();
      closePanel();
      hover09 = true;
      paper09.press(h09.uv.x, 1 - h09.uv.y);
      canvas.style.cursor = "crosshair";
      return;
    }
  }
  pointer.active = true; pointer.id = e.pointerId;
  pointerFromEvent(e); pointer.sx = e.clientX; pointer.sy = e.clientY;
  pointer.moved = false; pointer.downT = performance.now(); pointer.type = e.pointerType;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  cancelEntry();
});

canvas.addEventListener("pointermove", (e) => {
  if (paint.active && e.pointerId === paint.id) {
    const h = hit09(e);
    if (h && h.uv) paper09.drag(h.uv.x, 1 - h.uv.y);
    return;
  }
  if (pointer.active && e.pointerId === pointer.id) {
    const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
    pointerFromEvent(e);
    if (!pointer.moved && Math.hypot(e.clientX - pointer.sx, e.clientY - pointer.sy) > 5) {
      pointer.moved = true;
      canvas.classList.add("is-dragging");
      cancelWalkOnManual(); hoverHide();
    }
    if (pointer.moved) {
      holder.yaw += dx * 0.0032;
      holder.pitch = clamp(holder.pitch + dy * 0.0026, -1.05, 1.05);
    }
  } else {
    hoverAt(e);
  }
});

function endPointer(e) {
  if (paint.active && e.pointerId === paint.id) {
    paint.active = false; paint.id = null;
    paper09.lift();
    canvas.style.cursor = "";
    if (e.pointerType !== "mouse") { paper09.hover(null); hover09 = false; }
    return;
  }
  if (!pointer.active || e.pointerId !== pointer.id) return;
  pointer.active = false;
  canvas.classList.remove("is-dragging");
  const dt = performance.now() - pointer.downT;
  if (!pointer.moved && dt < 800) handleClick(e);
  if (pointer.type !== "mouse") { hoverHide(); grid.setGaze(null); }
}
canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", (e) => {
  if (paint.active && e.pointerId === paint.id) {
    paint.active = false; paint.id = null; paper09.lift(); canvas.style.cursor = ""; return;
  }
  if (pointer.id === e.pointerId) { pointer.active = false; canvas.classList.remove("is-dragging"); }
});
canvas.addEventListener("pointerleave", () => {
  if (pointer.active || paint.active) return;
  hoverHide(); if (grid.pointer.manual) grid.setGaze(null);
  if (hover09) { hover09 = false; paper09.hover(null); }
});

/* ------------------------------------------------------------- raycasting */

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const ART_LIST = api.artMeshes.map((a) => a.mesh);

function pick(e, list) {
  const r = canvas.getBoundingClientRect();
  ndc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
  ndc.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  return raycaster.intersectObjects(list, false);
}

function hitWork(e) {
  const hits = pick(e, ART_LIST);
  if (!hits.length) return null;
  const h = hits[0];
  return { id: h.object.name.replace("work-", ""), uv: h.uv, hit: h };
}
function hitFloor(e) {
  const hits = pick(e, api.floorMeshes);
  return hits.length ? hits[0] : null;
}

/* ------------------------------------------------------------ actions */

function getWorkView(id) {
  const v = VIEWS["work" + id];
  // in a portrait frame the horizontal field is narrow: step back from the widest work
  if (id === "02" && innerWidth / innerHeight < 0.8) {
    return { pos: [12.05, 1.58, -10.6], yaw: v.yaw, pitch: v.pitch };
  }
  return v;
}

function goToWork(id, opts = {}) {
  const v = getWorkView(id);
  if (opts.jump) { jumpToView(v, id); return; }
  const path = findPath(holder.pos.x, holder.pos.z, v.pos[0], v.pos[2]);
  if (!path) return;
  closePanel(); cancelEntry(); hoverHide();
  walk.path = path; walk.idx = 0; walk.speed = 2.9;
  walk.active = true; walk.pendingWork = id; walk.align = null; walk.entry = false;
  setActiveNav(id);
}

function goToPoint(tx, tz) {
  const path = findPath(holder.pos.x, holder.pos.z, tx, tz);
  if (!path || !path.length) return false;
  closePanel(); cancelEntry(); hoverHide();
  walk.path = path; walk.idx = 0; walk.speed = 2.75;
  walk.active = true; walk.pendingWork = null; walk.align = null; walk.entry = false;
  return true;
}

function jumpToView(v, workId = null) {
  cancelEntry(); cancelWalkOnManual(); hoverHide();
  const apply = () => {
    holder.pos.set(v.pos[0], EYE, v.pos[2]);
    holder.yaw = v.yaw; holder.pitch = v.pitch;
    if (workId) openPanel(workId); else closePanel();
  };
  if (reducedMotion) { apply(); return; }
  fade.classList.add("is-on");
  setTimeout(() => {
    apply();
    requestAnimationFrame(() => setTimeout(() => fade.classList.remove("is-on"), 70));
  }, 270);
}

function handleClick(e) {
  if (fade.classList.contains("is-on")) return;
  const w = hitWork(e);
  if (w) {
    if (w.id === "02" && w.uv) grid.setGaze(w.uv.x, 1 - w.uv.y);
    goToWork(w.id);
    return;
  }
  const f = hitFloor(e);
  if (f) goToPoint(f.point.x, f.point.z);
}

function hoverAt(e) {
  if (pointer.active || paint.active) return;
  if (e.pointerType && e.pointerType !== "mouse") return;
  const w = hitWork(e);
  if (w) {
    canvas.classList.add("is-hover");
    showHoverTip(w.id);
    if (w.id === "02" && w.uv) grid.setGaze(w.uv.x, 1 - w.uv.y);
    if (w.id === "09" && w.uv && w.hit.distance < 6.0) {
      hover09 = true;
      canvas.style.cursor = "crosshair";
      paper09.hover(w.uv.x, 1 - w.uv.y);
    } else if (hover09) { hover09 = false; canvas.style.cursor = ""; paper09.hover(null); }
  } else {
    canvas.classList.remove("is-hover");
    hoverHide();
    if (grid.pointer.manual) grid.setGaze(null);
    if (hover09) { hover09 = false; canvas.style.cursor = ""; paper09.hover(null); }
  }
}

let hoverId = null;
function showHoverTip(id) {
  if (hoverId === id) return;
  hoverId = id;
  const w = WORKS.find((x) => x.id === id);
  $("hoverTip-n").textContent = w.id;
  $("hoverTip-t").textContent = w.en + " · " + w.ko;
  hoverTip.classList.add("is-on");
}
function hoverHide() {
  if (hoverId === null) return;
  hoverId = null;
  hoverTip.classList.remove("is-on");
  canvas.classList.remove("is-hover");
}

/* ================================================================ PANEL */

let panelWork = null;
let currentZone = "corridor";

function setActiveNav(id) {
  let active = null;
  navButtons.forEach((b) => { const on = b.dataset.work === id; b.classList.toggle("is-active", on); if (on) active = b; });
  const rail = $("navrail");
  if (active && rail && rail.scrollWidth > rail.clientWidth + 1) {
    // keep the current work's button in sight on a narrow rail
    const left = active.offsetLeft - rail.clientWidth / 2 + active.clientWidth / 2;
    rail.scrollLeft = Math.max(0, Math.min(rail.scrollWidth - rail.clientWidth, left));
  }
}

function buildPanelHTML(work) {
  const primary = lang === "en" ? work.en : work.ko;
  const other = lang === "en" ? work.ko : work.en;
  const note = work.note[lang].map((p) => `<p>${esc(p)}</p>`).join("");
  const live = work.live
    ? `<p class="p-live">${esc(L(work.id === "09" ? STR.liveHint09 : STR.liveHint))}</p>`
    : "";
  return `
    <p class="p-num">${lang === "en" ? "Work" : "작품"} ${work.id} <i>/ ${String(WORKS.length).padStart(2, "0")}</i></p>
    <h2 class="p-title-en" id="panel-title">${esc(primary)}</h2>
    <p class="p-title-other">${esc(other)}</p>
    <dl class="p-meta">
      <dt>${esc(L(STR.year))}</dt><dd>${esc(work.year)}</dd>
      <dt>${esc(L(STR.medium))}</dt><dd>${esc(L(work.medium))}</dd>
      <dt>${esc(L(STR.dims))}</dt><dd>${esc(L(work.dims))}</dd>
    </dl>
    <p class="p-note-label">${esc(L(STR.note))}</p>
    <div class="p-note">${note}</div>
    ${live}
    <a class="p-link" href="../works/${work.id}.html" target="_blank" rel="noopener">${esc(L(STR.fullNote))} <span aria-hidden="true">↗</span></a>
  `;
}

function openPanel(id) {
  const work = WORKS.find((w) => w.id === id);
  if (!work) return;
  panelWork = id;
  panelBody.innerHTML = buildPanelHTML(work);
  panelBody.scrollTop = 0;
  panel.classList.add("is-open");
  panel.setAttribute("aria-hidden", "false");
  document.body.classList.add("panel-open");
  setActiveNav(id);
  // the room's address: ../space/#work09
  try { history.replaceState(null, "", location.pathname + location.search + "#work" + id); } catch (e) {}
}

function closePanel() {
  if (!panelWork) return;
  panelWork = null;
  panel.classList.remove("is-open");
  panel.setAttribute("aria-hidden", "true");
  document.body.classList.remove("panel-open");
  setActiveNav(zoneToWork(currentZone));
  document.activeElement && document.activeElement.blur && document.activeElement.blur();
}

function zoneToWork(z) {
  return { r01: "01", r02: "02", r03: "03", r04: "04", r05: "05", r06: "06", r07: "07", r08: "08", r09: "09", r10: "10", r11: "11", r12: "12", r13: "13", r14: "14", r15: "15", r16: "16", r17: "17", r18: "18", r19: "19", r20: "20", r21: "21", r22: "22", r23: "23", r24: "24", r25: "25", r26: "26", r27: "27", r28: "28", r29: "29", r30: "30", r31: "31", r32: "32", r33: "33", r34: "34", r35: "35", r36: "36", r37: "37", r38: "38", r39: "39", r40: "40", r41: "41", r42: "42", r43: "43", r44: "44", r45: "45", r46: "46", r47: "47", r48: "48", r49: "49", r50: "50", r51: "51", r52: "52", r53: "53", r54: "54", r55: "55", r56: "56", r57: "57", r58: "58", r59: "59", r60: "60", r61: "61", r62: "62", r63: "63", r64: "64", r65: "65", r66: "66", r67: "67", r68: "68", r69: "69", r70: "70", r71: "71", r72: "72", r73: "73", r74: "74", r75: "75", r76: "76", r77: "77", r78: "78", r79: "79", r80: "80", r81: "81", r82: "82", r83: "83", r84: "84", r85: "85", r86: "86", r87: "87", r88: "88", r89: "89", r90: "90", r91: "91", r92: "92", r93: "93", r94: "94", r95: "95", r96: "96", r97: "97", r98: "98", r99: "99", r100: "100", r101: "101", r102: "102", r103: "103", r104: "104", r105: "105", r106: "106", r107: "107", r108: "108", r109: "109", r110: "110", r111: "111", r112: "112", r113: "113", r114: "114", r115: "115" }[z] || null;
}

function updateZoneUI(z) {
  currentZone = z;
  const zz = ZONES[z] || ZONES.court;
  const en = $("zone-en"), ko = $("zone-ko");
  en.textContent = zz.en; ko.textContent = zz.ko;
  en.className = "zone__t" + (lang === "ko" ? " zone__t--other" : "");
  ko.className = "zone__t" + (lang === "en" ? " zone__t--other" : "");
  ambience.setZone(z);
  if (!panelWork) setActiveNav(zoneToWork(z));
}

const ambience = new Ambience();

/* ================================================================ LANGUAGE */

function setLang(l) {
  lang = l === "ko" ? "ko" : "en";
  rootEl.setAttribute("data-lang", lang);
  rootEl.setAttribute("lang", lang);
  document.title = L(STR.docTitle);
  document.querySelectorAll("[data-lang-btn]").forEach((b) => {
    b.setAttribute("aria-pressed", b.getAttribute("data-lang-btn") === lang ? "true" : "false");
  });
  try { localStorage.setItem("chi.lang", lang); } catch (e) {}
  updateZoneUI(currentZone);
  if (panelWork) openPanel(panelWork);
}

document.querySelectorAll("[data-lang-btn]").forEach((b) => {
  b.addEventListener("click", () => setLang(b.getAttribute("data-lang-btn")));
});
setLang(lang);

/* ================================================================== SOUND */

const soundBtn = $("sound");
soundBtn.addEventListener("click", async () => {
  if (ambience.on) {
    ambience.disable();
    soundBtn.setAttribute("aria-pressed", "false");
  } else {
    const ok = await ambience.enable();
    soundBtn.setAttribute("aria-pressed", ok ? "true" : "false");
    if (ok) ambience.setZone(currentZone);
  }
});

/* ================================================================ BUTTONS */

panel.addEventListener("click", (e) => {
  if (e.target.closest("#panel-close")) closePanel();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closePanel();
});

navButtons.forEach((b) => {
  b.addEventListener("click", () => goToWork(b.dataset.work, { jump: true }));
});
$("next").addEventListener("click", () => {
  const base = panelWork || zoneToWork(currentZone) || "00";
  const n = (parseInt(base, 10) % WORKS.length) + 1;
  goToWork(String(n).padStart(2, "0"), { jump: true });
});
$("brand").addEventListener("click", () => jumpToView(VIEWS.court, null));

/* =============================================================== KEYBOARD */

const KEYNAMES = new Set(["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift", "q", "e"]);
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (KEYNAMES.has(k)) {
    keys.add(k);
    cancelEntry();
    if (k.startsWith("arrow")) e.preventDefault();
  }
});
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
addEventListener("blur", () => keys.clear());

/* ================================================================ ENTRY */

function startEntry() {
  if (reducedMotion) return;
  if (holder.pos.z < 10.5) return;
  walk.active = true; walk.entry = true;
  walk.speed = 1.15;
  walk.path = [{ x: 0, z: 6.4 }]; walk.idx = 0;
  walk.pendingWork = null; walk.align = null;
}

/* ================================================================= LOOP */

let last = performance.now();
let elapsed = 0;
let firstFrame = true;
let running = true;
let rafId = 0;

function inGallery02() {
  return holder.pos.x > 7.6 && holder.pos.x < 17.2 && holder.pos.z > -15.2 && holder.pos.z < -6.0;
}

function simulate(dt) {
  elapsed += dt;
  updateWalk(dt);
  updateKeys(dt);
  applyCamera();

  const z = zoneAt(holder.pos.x, holder.pos.z);
  if (z !== currentZone) updateZoneUI(z);

  // the live works: Breathing Grid breathes in room 02; the sheet in room 09 is touched by the visitor
  grid.update(elapsed, inGallery02() && !reducedMotion);
  afterglow.update(elapsed, z === "r14");
  afterimage.update(elapsed, z === "r15");
  echo.update(elapsed, z === "r16");
  erase.update(elapsed, z === "r17");
  rift.update(elapsed, z === "r18");
  overflow.update(elapsed, z === "r19");
  cooled.update(elapsed, z === "r20");
  ashgrain.update(elapsed, z === "r21");
  beneath.update(elapsed, z === "r22");
  windmet.update(elapsed, z === "r23");
  windleft.update(elapsed, z === "r24");
  sunkensky.update(elapsed, z === "r25");
  turneddepth.update(elapsed, z === "r26");
  eddyrings.update(elapsed, z === "r27");
  nodescooled.update(elapsed, z === "r28");
  foldedmesh.update(elapsed, z === "r29");
  inwardfold.update(elapsed, z === "r30");
  firstbreath.update(elapsed, z === "r31");
  grainbreath.update(elapsed, z === "r32");
  breathcolour.update(elapsed, z === "r33");
  colourturns.update(elapsed, z === "r34");
  for (const k of ["35", "36", "37", "38", "39", "40", "41", "42", "43", "44", "45", "46", "47", "48", "49", "50", "51", "52", "53", "54", "55", "56", "57", "58", "59", "60", "61", "62", "63", "64", "65", "66", "67", "68", "69", "70", "71", "72", "73", "74", "75", "76", "77", "78", "79", "80", "81", "82", "83", "84", "85", "86", "87", "88", "89", "90", "91", "92", "93", "94", "95", "96", "97", "98", "99", "100", "101", "102", "103", "104", "105", "106", "107", "108", "109", "110", "111", "112", "113", "114", "115"]) platefloors[k].update(elapsed, z === "r" + k);
  const in9 = inGallery09();
  if (in9 !== prevIn9) { if (!in9) { hover09 = false; paper09.hover(null); canvas.style.cursor = ""; } prevIn9 = in9; }
  if (in9 && !paint.active && !hover09) {
    // standing close before the sheet, what one looks at seeps in very slowly
    presenceT += dt;
    if (presenceT > 0.10) {
      presenceT = 0;
      _presRay.setFromCamera(_presCtr, camera);
      const hits = _presRay.intersectObject(mesh09, false);
      if (hits.length && hits[0].distance < 4.6 && hits[0].uv) paper09.hover(hits[0].uv.x, 1 - hits[0].uv.y);
      else paper09.hover(null);
    }
  }
  paper09.update(dt, in9);
  ambience.tick(elapsed);
  api.tick(elapsed, camera);
}

function frame(now) {
  if (!running) return;
  rafId = requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;

  simulate(dt);
  renderer.render(scene, camera);

  if (firstFrame) {
    firstFrame = false;
    if (veilFill) veilFill.style.width = "100%";
    setTimeout(reveal, 380);
    setTimeout(loadRestInBackground, 60);
  }
}

function reveal() {
  veil.classList.add("is-out");
  // deep link: ../space/#work09 (or #work-09) opens that work's room directly
  var id = hashWorkId();
  if (id) setTimeout(() => goToWork(id, { jump: true }), 650);
  else setTimeout(startEntry, 650);
}

// #workNN — the work whose room to stand in on arrival (2D work pages link here); one to three digits (01 … 100)
function hashWorkId() {
  var m = (location.hash || "").match(/^#work-?(\d{1,3})$/i);
  if (!m) return null;
  var num = parseInt(m[1], 10);
  var id = num < 100 ? ("0" + num).slice(-2) : String(num);
  return WORKS.some((w) => w.id === id) ? id : null;
}

addEventListener("hashchange", () => {
  var id = hashWorkId();
  if (id) goToWork(id, { jump: true });
});

// initial camera before first render
applyCamera();
updateZoneUI(zoneAt(holder.pos.x, holder.pos.z));

/* ============================================================== DEBUG API */

window.__CHI3D__ = {
  ready: true,
  pause() { running = false; cancelAnimationFrame(rafId); },
  resume() {
    if (running) return;
    running = true; last = performance.now();
    rafId = requestAnimationFrame(frame);
  },
  // advance the simulation by dt and render one frame (used for stills / checks)
  step(dt = 0.5, gaze = null) {
    if (gaze) grid.setGaze(gaze[0], gaze[1]);
    simulate(dt);
    grid.lastDraw = -1;
    grid.update(elapsed + 1, inGallery02() && !reducedMotion);
    if (gaze) grid.setGaze(null);
    renderer.render(scene, camera);
    applyCamera();
  },
  state: holder,
  grid,
  paper09,
  afterglow,
  afterimage,
  echo,
  erase,
  rift,
  overflow,
  cooled,
  ashgrain,
  beneath,
  windmet,
  windleft,
  sunkensky,
  turneddepth,
  eddyrings,
  nodescooled,
  foldedmesh,
  inwardfold,
  firstbreath,
  grainbreath,
  breathcolour,
  colourturns,
  platefloors,
  paint,
  renderer,
  camera,
  api,
  zone: () => currentZone,
  teleport(name) {
    let v = typeof name === "string" ? VIEWS[name] : name;
    if (typeof name === "string" && name.indexOf("work") === 0) v = getWorkView(name.slice(4));
    if (!v) return false;
    cancelEntry(); cancelWalkOnManual(); hoverHide(); closePanel();
    holder.pos.set(v.pos[0], EYE, v.pos[2]);
    holder.yaw = v.yaw; holder.pitch = v.pitch;
    applyCamera();
    return true;
  },
  setView(pos, yaw, pitch) {
    cancelEntry(); cancelWalkOnManual();
    holder.pos.set(pos[0], EYE, pos[2]); holder.yaw = yaw; holder.pitch = pitch;
    applyCamera();
  },
  walkTo(x, z) { return goToPoint(x, z); },
  pathTo(x, z) { const p = findPath(holder.pos.x, holder.pos.z, x, z); return p ? p.length : -1; },
  goToWork(id) { goToWork(id); },
  openWork(id) { goToWork(id, { jump: true }); },
  openPanel(id) { openPanel(id); },
  closePanel() { closePanel(); },
  setLang: setLang,
  info() {
    return {
      zone: currentZone, pos: [holder.pos.x, holder.pos.z], yaw: holder.yaw, pitch: holder.pitch,
      calls: renderer.info.render.calls, tris: renderer.info.render.triangles,
      texts: renderer.info.memory.textures, geometries: renderer.info.memory.geometries,
      walking: walk.active, panel: panelWork, lang,
      pixelRatio: renderer.getPixelRatio(),
      lights: api.lightPool.info(),
      assets: { loaded: Array.from(loadedIds), rest: restWorks.length, allLoaded: loadedIds.size >= stills.length },
    };
  },
};

requestAnimationFrame(frame);
