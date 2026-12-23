/* ==========================================================================
   Where It Was Touched (건드린 자리), 2026 — CHI
   Interactive web painting. Canvas 2D, no external libraries.

   The sheet starts dry and blank. Water exists only where a hand touches it:
     · press         a pool wells up where the fingertip lands and spreads by itself
     · drag          water follows the path the hand draws across the sheet
     · rest          hovering still for a moment, the paper wets very slowly
   As the water leaves it dries from its edge inward: each pause leaves a line of
   pigment, thick places part into fine fissures, the wetted paper cockles.
   Touching a place already dry loosens the old ink again — the place turns
   inside out. A red thread follows the pointer only over water; where the
   water dries it stays, knots at its end, and stops.
   ========================================================================== */
(function () {
  "use strict";

  var GW = 240, GH = 320;             // simulation grid (3 : 4)
  var N = GW * GH;
  var INK_R = 22, INK_G = 21, INK_B = 24;
  var PAPER = "#f3f0e9";

  /* ------------------------------------------------------------ utilities */

  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function h2(ix, iy, sd) {
    var n = Math.sin(ix * 127.1 + iy * 311.7 + sd * 74.7) * 43758.5453;
    return n - Math.floor(n);
  }
  function ss(e0, e1, x) {
    var t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function latticeNoise(rng, nx, ny) {
    // smooth value noise 0..1 over the simulation grid
    var lat = new Float32Array((nx + 1) * (ny + 1));
    for (var i = 0; i < lat.length; i++) lat[i] = rng();
    var out = new Float32Array(N);
    for (var y = 0; y < GH; y++) {
      var fy = (y / (GH - 1)) * (ny - 0.0001), iy = Math.floor(fy), ty = fy - iy;
      ty = ty * ty * (3 - 2 * ty);
      for (var x = 0; x < GW; x++) {
        var fx = (x / (GW - 1)) * (nx - 0.0001), ix = Math.floor(fx), tx = fx - ix;
        tx = tx * tx * (3 - 2 * tx);
        var a = lat[iy * (nx + 1) + ix], b = lat[iy * (nx + 1) + ix + 1];
        var c = lat[(iy + 1) * (nx + 1) + ix], d = lat[(iy + 1) * (nx + 1) + ix + 1];
        out[y * GW + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
      }
    }
    return out;
  }

  // jittered-grid Voronoi with a gentle warp: returns F1 and the F2−F1 edge distance
  function voronoi(cell, seedWarp) {
    var f1 = new Float32Array(N), edge = new Float32Array(N);
    for (var y = 0; y < GH; y++) {
      for (var x = 0; x < GW; x++) {
        var wx = x + 3.0 * Math.sin(y * 0.12 + seedWarp) + 1.4 * Math.sin(x * 0.061 + y * 0.047 + seedWarp * 2);
        var wy = y + 3.0 * Math.sin(x * 0.10 + seedWarp * 3) + 1.4 * Math.sin(y * 0.07 - x * 0.05 + seedWarp);
        var cx = Math.floor(wx / cell), cy = Math.floor(wy / cell);
        var a = 1e9, b = 1e9;
        for (var gy = cy - 1; gy <= cy + 1; gy++) {
          for (var gx = cx - 1; gx <= cx + 1; gx++) {
            var px = (gx + 0.15 + 0.70 * h2(gx, gy, seedWarp)) * cell;
            var py = (gy + 0.15 + 0.70 * h2(gx, gy, seedWarp + 9.1)) * cell;
            var dx = wx - px, dy = wy - py;
            var d = Math.sqrt(dx * dx + dy * dy);
            if (d < a) { b = a; a = d; } else if (d < b) { b = d; }
          }
        }
        var i = y * GW + x;
        f1[i] = a;
        edge[i] = b - a;
      }
    }
    return { f1: f1, edge: edge };
  }

  /* ---------------------------------------------------------------- mount */

  function mount(frame, canvas) {
    if (!frame || !canvas) return null;
    var ctx = canvas.getContext && canvas.getContext("2d");
    if (!ctx) return null;

    var W = 0, H = 0, DPR = 1;
    var lastW = 0, lastH = 0;

    /* --------------------------------------------------- static paper fields */
    var rng = mulberry32(20261221);
    var absorb = latticeNoise(rng, 10, 13);
    var absorb2 = latticeNoise(rng, 34, 46);
    var abs = new Float32Array(N);
    var i;
    for (i = 0; i < N; i++) abs[i] = 0.62 + 0.56 * absorb[i] + 0.30 * (absorb2[i] - 0.5);

    var grain = new Float32Array(N);
    for (i = 0; i < N; i++) grain[i] = rng();
    // soften the grain a touch
    (function () {
      var tmp = new Float32Array(N);
      for (var y = 1; y < GH - 1; y++) {
        for (var x = 1; x < GW - 1; x++) {
          var k = y * GW + x;
          tmp[k] = (grain[k] * 2 + grain[k - 1] + grain[k + 1] + grain[k - GW] + grain[k + GW]) / 6;
        }
      }
      grain.set(tmp);
    })();

    var vCrack = voronoi(5.7, 1.3);
    var crack = new Float32Array(N);
    var cpres = latticeNoise(rng, 14, 18);
    var cpres2 = latticeNoise(rng, 42, 56);
    for (i = 0; i < N; i++) {
      var c = Math.exp(-Math.pow(vCrack.edge[i] / 1.15, 2));
      var pc = 0.45 * cpres[i] + 0.55 * cpres2[i];
      crack[i] = c * ss(0.24, 0.5, pc) * (0.5 + 0.6 * cpres2[i]);
    }

    // cockle light: lit relief of a pressed-grain Voronoi field
    var vWr = voronoi(10.5, 4.7);
    var wrl = new Float32Array(N);
    (function () {
      var f = vWr.f1, gx, gy, k;
      var max = 1e-6;
      for (var y = 1; y < GH - 1; y++) {
        for (var x = 1; x < GW - 1; x++) {
          k = y * GW + x;
          gx = f[k + 1] - f[k - 1];
          gy = f[k + GW] - f[k - GW];
          var l = gx * (-0.78) + gy * (-0.72);
          wrl[k] = l;
          if (Math.abs(l) > max) max = Math.abs(l);
        }
      }
      for (k = 0; k < N; k++) wrl[k] = clamp(wrl[k] / max, -1, 1);
    })();

    /* ------------------------------------------------------- dynamic fields */
    var wet = new Float32Array(N);
    var sus = new Float32Array(N);
    var dep = new Float32Array(N);
    var ring = new Float32Array(N);
    var ret = new Float32Array(N);
    var wrk = new Float32Array(N);
    var bnd = new Uint8Array(N);
    var wetPrev = new Uint8Array(N);
    var abuf = new Float32Array(N);
    var abuf2 = new Float32Array(N);

    var simCanvas = document.createElement("canvas");
    simCanvas.width = GW; simCanvas.height = GH;
    var simCtx = simCanvas.getContext("2d");
    var img = simCtx.createImageData(GW, GH);
    var px = img.data;
    for (i = 0; i < N; i++) { px[i * 4] = INK_R; px[i * 4 + 1] = INK_G; px[i * 4 + 2] = INK_B; px[i * 4 + 3] = 0; }

    var paperCanvas = document.createElement("canvas");

    /* ------------------------------------------------------------ physics */
    var EVAP = 0.016;      // water lost per second (thin water goes first)
    var KSPR = 1.15;       // spread rate of water
    var KSUS = 1.05;       // spread rate of carried pigment
    var REL = 0.22;        // how fast old ink loosens again in new water
    var DEP = 0.062;       // how fast carried pigment settles
    var RINGR = 0.52;      // tide line laid down while the edge dries
    var PIG = 6.6;         // pigment carried by each unit of water
    var CLIP = 0.0016;     // below this a cell snaps dry

    var time = 0;
    var rnd = Math.random;

    function stepSim(dt) {
      time += dt;
      var k, x, y, wa, wb, d, f, g;
      var kRun = KSPR * dt;
      var kSus = KSUS * dt;

      // --- spread of water and carried pigment (pairwise, mass conserving)
      for (y = 1; y < GH - 1; y++) {
        var row = y * GW;
        for (x = 1; x < GW - 1; x++) {
          k = row + x;
          // right neighbour
          wa = wet[k]; wb = wet[k + 1];
          if (wa > 0.003 || wb > 0.003) {
            d = wa - wb;
            if (d > 0) f = kRun * d * ss(0.004, 0.085, wa) * abs[k + 1];
            else f = kRun * d * ss(0.004, 0.085, wb) * abs[k];
            if (d > 0) { wet[k] = wa - f; wet[k + 1] = wb + f; }
            else { wet[k] = wa - f; wet[k + 1] = wb + f; }
            // pigment travels inside the water
            d = sus[k] - sus[k + 1];
            if (d !== 0) {
              g = kSus * d * Math.min(1, Math.max(wet[k], wet[k + 1]) / 0.05);
              sus[k] -= g; sus[k + 1] += g;
            }
          }
          // lower neighbour
          wa = wet[k]; wb = wet[k + GW];
          if (wa > 0.003 || wb > 0.003) {
            d = wa - wb;
            if (d > 0) f = kRun * d * ss(0.004, 0.085, wa) * abs[k + GW];
            else f = kRun * d * ss(0.004, 0.085, wb) * abs[k];
            wet[k] = wa - f; wet[k + GW] = wb + f;
            d = sus[k] - sus[k + GW];
            if (d !== 0) {
              g = kSus * d * Math.min(1, Math.max(wet[k], wet[k + GW]) / 0.05);
              sus[k] -= g; sus[k + GW] += g;
            }
          }
        }
      }

      // --- evaporation, drying edge, re-dissolving ink, settling pigment
      var pulse = 0.05 + 0.95 * Math.pow(Math.max(0, Math.sin(time * 1.9)), 5);
      for (y = 1; y < GH - 1; y++) {
        for (x = 1; x < GW - 1; x++) {
          k = y * GW + x;
          var w = wet[k];
          if (w > 0) {
            w -= EVAP * dt * (0.55 + 0.45 * Math.min(1, w));
            if (w < CLIP) w = 0;
            wet[k] = w;
          }
          if (w > 0.004) {
            // a wet edge: one or more dry neighbours
            var dryN = (wet[k - 1] <= 0.004 ? 1 : 0) + (wet[k + 1] <= 0.004 ? 1 : 0)
                     + (wet[k - GW] <= 0.004 ? 1 : 0) + (wet[k + GW] <= 0.004 ? 1 : 0);
            bnd[k] = dryN > 0 ? 1 : 0;
            // old ink loosens again
            var dp = dep[k];
            if (dp > 0) {
              var rel = Math.min(dp, REL * dt * (0.35 + 0.65 * Math.min(1, w * 2.2)));
              dep[k] = dp - rel; sus[k] += rel;
            }
            // new water arriving on ink that had already dried marks the place as wetted again
            if (!wetPrev[k] && dp > 0.12) ret[k] = Math.min(1.5, ret[k] + 0.9);
            wetPrev[k] = 1;
            if (dryN > 0) ring[k] += RINGR * dt * pulse * (0.4 + 0.6 * Math.min(1, w * 3)) * (0.6 + 0.8 * abs[k]);
            var s = sus[k];
            if (s > 0.0002) {
              var rate = DEP * dt * (1 + 1.05 * dryN + 1.7 * Math.max(0, 1 - w / 0.055));
              var dd = Math.min(s, s * rate);
              sus[k] = s - dd; dep[k] += dd;
            }
            if (wrk[k] < 1) { wrk[k] = Math.min(1, wrk[k] + dt * 0.42); }
          } else {
            bnd[k] = 0; wetPrev[k] = 0;
            if (sus[k] > 0.0002) {
              var dq = Math.min(sus[k], sus[k] * 0.33 * dt + 0.0006 * dt);
              sus[k] -= dq; dep[k] += dq;
            }
          }
        }
      }
    }

    /* ------------------------------------------------------ water from hand */

    function addBlob(gx, gy, sigma, amount) {
      // add water and its carried pigment to a gaussian spot
      var r = sigma * 2.8;
      var x0 = Math.max(1, Math.floor(gx - r)), x1 = Math.min(GW - 2, Math.ceil(gx + r));
      var y0 = Math.max(1, Math.floor(gy - r)), y1 = Math.min(GH - 2, Math.ceil(gy + r));
      var inv = 1 / (2 * sigma * sigma);
      for (var y = y0; y <= y1; y++) {
        var dy = y - gy;
        for (var x = x0; x <= x1; x++) {
          var dx = x - gx;
          var e = Math.exp(-(dx * dx + dy * dy) * inv);
          if (e < 0.012) continue;
          var a = amount * e;
          var k = y * GW + x;
          wet[k] = Math.min(1.6, wet[k] + a);
          sus[k] += a * PIG;
        }
      }
    }

    function press(gx, gy) {
      addBlob(gx, gy, 5.0, 1.18);
      // a few small droplets splashed to the side of the press
      for (var j = 0; j < 3; j++) {
        var ang = rnd() * Math.PI * 2, rr = 9 + rnd() * 9;
        var sx = gx + Math.cos(ang) * rr, sy = gy + Math.sin(ang) * rr;
        if (sx > 3 && sx < GW - 4 && sy > 3 && sy < GH - 4) addBlob(sx, sy, 1.25, 0.42);
      }
    }

    function drag(x0, y0, x1, y1) {
      var dx = x1 - x0, dy = y1 - y0;
      var L = Math.sqrt(dx * dx + dy * dy);
      if (L < 0.01) return;
      var n = Math.max(1, Math.ceil(L / 0.55));
      for (var j = 1; j <= n; j++) {
        var t = j / n;
        addBlob(x0 + dx * t, y0 + dy * t, 2.9, 0.060);
      }
    }

    /* ------------------------------------------------------------- red thread */
    var threads = [];       // frozen: { pts: Float32Array, n, knot: [x,y] }
    var live = { on: false, x: 0, y: 0, pts: [], knot: null };
    var MAXTHREADS = 48;

    function wetAt(gx, gy) {
      var x = clamp(Math.round(gx), 0, GW - 1), y = clamp(Math.round(gy), 0, GH - 1);
      return wet[y * GW + x];
    }

    function freezeThread() {
      if (!live.on) return;
      if (live.pts.length >= 4) {
        var arr = new Float32Array(live.pts.length * 2);
        for (var j = 0; j < live.pts.length; j++) { arr[j * 2] = live.pts[j][0]; arr[j * 2 + 1] = live.pts[j][1]; }
        threads.push({ pts: arr, n: live.pts.length, knot: [live.x, live.y] });
        if (threads.length > MAXTHREADS) threads.shift();
      }
      live.on = false; live.pts = []; live.knot = null;
    }

    function updateThread(dt, tx, ty, hasTarget) {
      // thread only starts where water is present
      if (!live.on) {
        if (hasTarget && wetAt(tx, ty) > 0.03) {
          live.on = true; live.x = tx; live.y = ty;
          live.pts = [[tx, ty]]; live.knot = null;
        }
        return;
      }
      var wh = wetAt(live.x, live.y);
      var mobility = wh > 0.02 ? 1.0 : 0.085;
      if (hasTarget) {
        var dx = tx - live.x, dy = ty - live.y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        var sp = Math.min(dist, dt * 46 * mobility);
        if (dist > 0.001) { live.x += (dx / dist) * sp; live.y += (dy / dist) * sp; }
      }
      var last = live.pts[live.pts.length - 1];
      if (Math.hypot(live.x - last[0], live.y - last[1]) > 0.42) {
        live.pts.push([live.x, live.y]);
        if (live.pts.length > 520) live.pts.shift();
      }
      // the water under the thread has dried → the thread stays and stops
      if (wh < 0.004 && (!hasTarget || Math.hypot(tx - live.x, ty - live.y) > 1.5)) {
        freezeThread();
      }
    }

    /* ------------------------------------------------------------- pointer */
    var ptr = { x: 0, y: 0, over: false, down: false, anchorX: 0, anchorY: 0, still: 0, moved: 0 };
    function toGrid(e) {
      var r = canvas.getBoundingClientRect();
      return [
        ((e.clientX - r.left) / r.width) * GW,
        ((e.clientY - r.top) / r.height) * GH
      ];
    }

    var lastPX = 0, lastPY = 0;

    canvas.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      var p = toGrid(e);
      ptr.x = lastPX = p[0]; ptr.y = lastPY = p[1];
      ptr.over = true; ptr.down = true; ptr.still = 0; ptr.moved = 0;
      ptr.anchorX = p[0]; ptr.anchorY = p[1];
      press(p[0], p[1]);
      if (!live.on) { live.on = true; live.x = p[0]; live.y = p[1]; live.pts = [[p[0], p[1]]]; live.knot = null; }
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      wake();
    }, { passive: false });

    canvas.addEventListener("pointermove", function (e) {
      var p = toGrid(e);
      ptr.x = p[0]; ptr.y = p[1]; ptr.over = true;
      wake();
      if (ptr.down) {
        var dist = Math.hypot(p[0] - lastPX, p[1] - lastPY);
        if (dist > 0.6) {
          // break very long jumps into a few reachable segments
          if (dist > 60) {
            var n = Math.ceil(dist / 60);
            for (var j = 1; j <= n; j++) {
              drag(lastPX + (p[0] - lastPX) * (j - 1) / n, lastPY + (p[1] - lastPY) * (j - 1) / n,
                   lastPX + (p[0] - lastPX) * j / n, lastPY + (p[1] - lastPY) * j / n);
            }
          } else drag(lastPX, lastPY, p[0], p[1]);
          lastPX = p[0]; lastPY = p[1];
          wake();
        }
        e.preventDefault();
      }
    }, { passive: false });

    function endDown(e) {
      if (!ptr.down) return;
      ptr.down = false;
      if (e && e.pointerType !== "mouse") ptr.over = false;
    }
    canvas.addEventListener("pointerup", endDown);
    canvas.addEventListener("pointercancel", endDown);
    canvas.addEventListener("pointerleave", function () { if (!ptr.down) ptr.over = false; });
    canvas.addEventListener("pointerenter", function (e) { ptr.over = true; wake(); });

    /* ------------------------------------------------------------- render */

    function render() {
      // field → ink coverage (alpha) on the warm-black ink, laid over the paper
      var a0 = abuf;
      a0.fill(0);
      for (var y = 1; y < GH - 1; y++) {
        for (var x = 1; x < GW - 1; x++) {
          var k = y * GW + x;
          var d = dep[k], rg = ring[k], w = wet[k];
          if (d < 0.0015 && rg < 0.0015 && w < 0.004 && ret[k] < 0.002 && wrk[k] < 0.002) continue;
          var wetf = w > 1 ? 1 : w;
          var dry = 1 - Math.min(1, wetf * 3);
          // a place wetted again turns inside out: its plane pales a little, its old fissures fill dark
          var rn = Math.min(1, ret[k] * 1.2), rw = Math.min(1, ret[k] * 0.9);
          var D = (d + rg * 0.86) * (1 - 0.22 * rw);
          // pale fissures on thick dry ink
          var fis = crack[k] * ss(0.34, 0.86, d) * dry;
          D *= 1 - 0.72 * fis * (1 - 0.9 * rw);
          D += 0.70 * crack[k] * rn * (0.5 + 0.5 * (1 - Math.min(1, d * 1.3)));
          var a = 1 - Math.exp(-1.62 * D);
          // water darkens the sheet a little while it is still wet
          if (w > 0.004) {
            a += (1 - a) * 0.085 * Math.min(1, w * 1.4);
            if (bnd[k]) a += 0.022 * (1 - a);
          }
          // cockle: the sheet takes light on one side of each fold and shades the other
          if (wrk[k] > 0.01) {
            var sh = wrl[k] * wrk[k];
            if (sh > 0) a *= 1 - 0.18 * sh; else a += 0.095 * (-sh) * (0.25 + 0.75 * a);
          }
          a *= 0.90 + 0.17 * grain[k];
          if (a < 0.002) a = 0; else if (a > 1) a = 1;
          a0[k] = a;
        }
      }
      // soften one grid step so the washes and fissures read as ink on paper, not cells
      var a1 = abuf2, xx, yy, kk;
      for (var pass = 0; pass < 2; pass++) {
        for (yy = 1; yy < GH - 1; yy++) {
          for (xx = 1; xx < GW - 1; xx++) {
            kk = yy * GW + xx;
            a1[kk] = (a0[kk - 1] + a0[kk] * 2 + a0[kk + 1]) * 0.25;
          }
          a1[yy * GW] = 0; a1[yy * GW + GW - 1] = 0;
        }
        for (yy = 1; yy < GH - 1; yy++) {
          for (xx = 1; xx < GW - 1; xx++) {
            kk = yy * GW + xx;
            a0[kk] = (a1[kk - GW] + a1[kk] * 2 + a1[kk + GW]) * 0.25;
          }
        }
      }
      for (var k2 = 0; k2 < N; k2++) px[k2 * 4 + 3] = (a0[k2] * 255) | 0;
      simCtx.putImageData(img, 0, 0);

      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.drawImage(paperCanvas, 0, 0, W, H);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(simCanvas, 0, 0, W, H);

      // the red threads
      var sx = W / GW, sy = H / GH;
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      for (var t = 0; t < threads.length; t++) drawThread(threads[t].pts, threads[t].n, threads[t].knot, sx, sy, 1);
      if (live.on && live.pts.length > 1) {
        var arr = ownPoints(live.pts);
        drawThread(arr, arr.length / 2, null, sx, sy, 1);
        drawKnot(live.x * sx, live.y * sy, sx, false);
      }
    }

    function ownPoints(pts) {
      var out = new Float32Array(pts.length * 2);
      for (var j = 0; j < pts.length; j++) { out[j * 2] = pts[j][0]; out[j * 2 + 1] = pts[j][1]; }
      return out;
    }

    function drawThread(pts, n, knot, sx, sy, alphaMul) {
      if (n < 2) { if (knot) drawKnot(knot[0] * sx, knot[1] * sy, sx, true); return; }
      ctx.strokeStyle = "rgba(152, 55, 36, " + (0.86 * alphaMul).toFixed(3) + ")";
      ctx.lineWidth = Math.max(1.05, Math.min(2.0, sx * 0.62));
      ctx.beginPath();
      ctx.moveTo(pts[0] * sx, pts[1] * sy);
      for (var j = 1; j < n; j++) {
        ctx.lineTo(pts[j * 2] * sx, pts[j * 2 + 1] * sy);
      }
      ctx.stroke();
      // soft halo of pigment bled into the sheet
      ctx.strokeStyle = "rgba(156, 66, 44, " + (0.16 * alphaMul).toFixed(3) + ")";
      ctx.lineWidth = Math.max(2.4, sx * 1.9);
      ctx.stroke();
      if (knot) drawKnot(knot[0] * sx, knot[1] * sy, sx, true);
    }

    function drawKnot(cx, cy, sx, frozen) {
      ctx.fillStyle = frozen ? "rgba(150, 52, 33, 0.94)" : "rgba(152, 55, 36, 0.80)";
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(1.7, sx * 0.72), Math.max(1.5, sx * 0.58), 0.5, 0, Math.PI * 2);
      ctx.fill();
      if (frozen) {
        ctx.fillStyle = "rgba(150, 52, 33, 0.42)";
        var j;
        for (j = 0; j < 4; j++) {
          var a = 0.4 + j * 1.55, r = sx * (1.9 + j * 0.75);
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.max(0.7, sx * 0.17), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    /* -------------------------------------------------------------- layout */

    function buildPaper() {
      paperCanvas.width = Math.max(2, Math.round(W * DPR));
      paperCanvas.height = Math.max(2, Math.round(H * DPR));
      var p = paperCanvas.getContext("2d");
      var pw = paperCanvas.width, ph = paperCanvas.height;
      p.setTransform(pw / W, 0, 0, ph / H, 0, 0);
      p.fillStyle = PAPER;
      p.fillRect(0, 0, W, H);

      var r = mulberry32(9917);
      for (var j = 0; j < 26; j++) {
        var cx = r() * W, cy = r() * H;
        var rr = (0.20 + r() * 0.5) * Math.max(W, H) * 0.55;
        var g = p.createRadialGradient(cx, cy, 0, cx, cy, rr);
        g.addColorStop(0, "rgba(224,218,205," + (0.02 + r() * 0.045).toFixed(3) + ")");
        g.addColorStop(1, "rgba(224,218,205,0)");
        p.fillStyle = g;
        p.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
      }
      // fine fibre streaks
      p.globalAlpha = 0.05;
      for (j = 0; j < 240; j++) {
        var fx = r() * W, fy = r() * H, len = 6 + r() * 26, ang = (r() - 0.5) * 0.55;
        p.strokeStyle = r() > 0.5 ? "rgba(120,112,98,1)" : "rgba(255,252,244,1)";
        p.lineWidth = 0.5 + r() * 0.6;
        p.beginPath(); p.moveTo(fx, fy); p.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len); p.stroke();
      }
      p.globalAlpha = 1;

      // grain
      var im = p.getImageData(0, 0, pw, ph);
      var dd = im.data;
      var gr = mulberry32(4411);
      for (var q = 0; q < dd.length; q += 4) {
        var n = (gr() - 0.5) * 9;
        dd[q] += n; dd[q + 1] += n; dd[q + 2] += n;
      }
      p.putImageData(im, 0, 0);

      var vg = p.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.78);
      vg.addColorStop(0, "rgba(60,52,40,0)");
      vg.addColorStop(1, "rgba(60,52,40,0.06)");
      p.fillStyle = vg;
      p.fillRect(0, 0, W, H);
    }

    function layout() {
      var r = frame.getBoundingClientRect();
      var w = Math.round(r.width), h = Math.round(r.height);
      if (!w || !h) return;
      if (w === lastW && h === lastH) return;
      lastW = w; lastH = h;
      W = w; H = h;
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      buildPaper();
      render();
    }

    /* ---------------------------------------------------------------- loop */
    var wanted = true, inView = true, raf = 0, last = 0, lastRender = 0, acc = 0;
    var active = true;

    function anyWet() {
      for (var k = 0; k < N; k++) if (wet[k] > 0.0) return true;
      return false;
    }

    // the loop only runs while there is something to animate; wake() restarts it
    function wake() { lastRender = 0; start(); }

    function tick(now) {
      raf = 0;
      if (!inView || document.hidden) return;
      var dt = last ? Math.min(0.05, Math.max(0.001, (now - last) / 1000)) : 0.016;
      last = now;

      // dwell: hovering still wets the sheet very slowly
      var dwelling = false;
      if (ptr.over && !ptr.down) {
        var dm = Math.hypot(ptr.x - ptr.anchorX, ptr.y - ptr.anchorY);
        if (dm > 1.2) { ptr.anchorX = ptr.x; ptr.anchorY = ptr.y; ptr.still = 0; }
        else {
          ptr.still += dt;
          if (ptr.still > 0.55 && ptr.still < 4.4) {
            dwelling = true;
            if (dt > 0) addBlob(ptr.x, ptr.y, 2.3, 0.085 * dt);
          }
        }
      } else { ptr.still = 0; }

      var wetNow = anyWet();
      if (wetNow || dwelling) {
        acc = Math.min(acc + dt, 0.12);
        while (acc >= 1 / 30) { stepSim(1 / 30); acc -= 1 / 30; }
      } else {
        acc = 0;
      }

      // the red thread follows the pointer over wet paper
      updateThread(dt, ptr.x, ptr.y, ptr.over);

      var nowActive = wetNow || dwelling || live.on || (ptr.over && ptr.down);
      var interval = 1000 / 26;
      if (nowActive && now - lastRender >= interval) {
        lastRender = now;
        render();
      } else if (active && !nowActive && lastRender !== 0) {
        // settled: one last render so the dried sheet is clean
        lastRender = 0;
        render();
      }
      active = nowActive;
      // keep ticking only while the sheet is wet, drying, dwelling, dragged, or a still
      // pointer rests on it (so a resting hand can begin to seep). Once dry and idle the
      // loop stops and is woken again by a pointer event or reset().
      if (nowActive || (ptr.over && !ptr.down && ptr.still < 4.5)) {
        raf = requestAnimationFrame(tick);
      } else {
        last = 0;
      }
    }

    function pause() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
    function start() { if (!raf && inView && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } }

    /* ------------------------------------------------------------- public */

    function reset() {
      wet.fill(0); sus.fill(0); dep.fill(0); ring.fill(0); ret.fill(0); wrk.fill(0); bnd.fill(0); wetPrev.fill(0);
      threads.length = 0; live.on = false; live.pts = []; live.knot = null;
      time = 0; lastRender = 0;
      render();
    }

    function save() {
      render();
      var name = "chi-where-it-was-touched.png";
      if (canvas.toBlob) {
        canvas.toBlob(function (blob) {
          var a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = name;
          document.body.appendChild(a); a.click();
          setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400);
        }, "image/png");
      } else {
        var a2 = document.createElement("a");
        a2.href = canvas.toDataURL("image/png"); a2.download = name;
        document.body.appendChild(a2); a2.click(); a2.remove();
      }
    }

    /* ----------------------------------------------------------- observers */
    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(function () { layout(); }).observe(frame);
    } else {
      window.addEventListener("resize", layout);
    }
    if (typeof IntersectionObserver !== "undefined") {
      new IntersectionObserver(function (entries) {
        inView = entries[0].isIntersecting;
        if (inView) { last = 0; start(); } else pause();
      }, { threshold: 0.01 }).observe(frame);
    }
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) pause(); else start();
    });

    layout();
    start();

    return {
      reset: reset,
      save: save,
      relayout: layout,
      isRunning: function () { return !!raf; },
      // advance the water by hand (used for checks and stills)
      debugStep: function (steps) {
        for (var j = 0; j < steps; j++) stepSim(1 / 30);
        lastRender = 0;
        render();
      },
      debugState: function () {
        var m = 0, d = 0;
        for (var k = 0; k < N; k++) { m += wet[k]; d += dep[k]; }
        return { wet: m, ink: d, threads: threads.length, live: live.on };
      }
    };
  }

  window.ChiTouch = { mount: mount };
})();
