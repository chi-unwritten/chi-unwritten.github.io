/* ==========================================================================
   Breathing Grid (호흡하는 격자), 2026 — CHI
   Interactive web painting. Canvas 2D, no external libraries.
   Every thread's coordinate, period, wave and alpha is computed in each frame.

   Note on this integration: the drawing was written for a full screen, so its
   pixel constants (the 150 / 470 slant of the cloth, the thickness of a line)
   are expressed here in fractions of the canvas height. The cloth therefore
   keeps the proportions of the still image at any canvas size, from a phone
   to a projected wall.
   ========================================================================== */
(function () {
  "use strict";

  var INK = "21,20,23";
  var RUST = "146,64,45";
  var PAPER = "#f3f0e9";

  var LEVELS = 14;     // alpha grouped into paths
  var SEG = 30;        // samples along one thread
  var ZONES = 6;       // vertical zones, for the fading ends
  var THREADS = 118;

  function hash01(i, salt) {
    var x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  function mount(frame, canvas) {
    if (!frame || !canvas) return null;
    var ctx = canvas.getContext && canvas.getContext("2d");
    if (!ctx || typeof window.Path2D === "undefined") return null;

    var W = 0, H = 0, DPR = 1;
    var TOP = 0, BOT = 0, SIG = 0, MARGIN_X = 0, SPACING = 0, LW = 1, FADE = 1;

    var papers = document.createElement("canvas");
    var paths = [];
    var threads = [];

    var pointer = { x: 0, y: 0, tx: 0, ty: 0, has: false };
    var wanted = false, inView = true, raf = 0, resizeTimer = 0; // jshint ignore:line
    var lastW = 0, lastH = 0;

    /* ------------------------------------------------------------- paper */
    function buildPaper() {
      var px = Math.max(2, Math.round(W * DPR));
      var py = Math.max(2, Math.round(H * DPR));
      var ps = Math.min(1, 2400 / Math.max(px, py));
      papers.width = Math.max(2, Math.round(px * ps));
      papers.height = Math.max(2, Math.round(py * ps));

      var p = papers.getContext("2d");
      p.setTransform(papers.width / W, 0, 0, papers.height / H, 0, 0);

      p.fillStyle = PAPER;
      p.fillRect(0, 0, W, H);

      var i, g;
      for (i = 0; i < 24; i++) {
        var cx = Math.random() * W, cy = Math.random() * H;
        var rr = (0.18 + Math.random() * 0.45) * Math.max(W, H);
        g = p.createRadialGradient(cx, cy, 0, cx, cy, rr);
        g.addColorStop(0, "rgba(226,220,208," + (0.015 + Math.random() * 0.04).toFixed(3) + ")");
        g.addColorStop(1, "rgba(226,220,208,0)");
        p.fillStyle = g;
        p.fillRect(0, 0, W, H);
      }

      var img = p.getImageData(0, 0, papers.width, papers.height);
      var d = img.data;
      for (i = 0; i < d.length; i += 4) {
        var n = (Math.random() - 0.5) * 8;
        d[i] += n; d[i + 1] += n; d[i + 2] += n;
      }
      p.putImageData(img, 0, 0);

      g = p.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25,
                                W / 2, H / 2, Math.max(W, H) * 0.78);
      g.addColorStop(0, "rgba(60,52,40,0)");
      g.addColorStop(1, "rgba(60,52,40,0.05)");
      p.fillStyle = g;
      p.fillRect(0, 0, W, H);
    }

    /* ----------------------------------------------------------- threads */
    function buildThreads() {
      threads = [];
      MARGIN_X = Math.max(14, W * 0.056);
      TOP = Math.max(10, H * 0.05);
      BOT = H - Math.max(10, H * 0.05);
      SIG = Math.max(16, Math.min(W, H) * 0.062);
      SPACING = (W - MARGIN_X * 2) / (THREADS - 1);
      LW = Math.min(1.15, Math.max(0.5, Math.min(W, H) / 1400));
      FADE = H * 0.075;

      var jitter = SPACING * 0.18;

      for (var i = 0; i < THREADS; i++) {
        var xb = MARGIN_X + i * SPACING + (hash01(i, 1) - 0.5) * jitter;
        var heavy = Math.pow(hash01(i, 9), 3.4);
        var y0 = TOP + H * 0.083 + H * 0.261 * Math.pow(1 - xb / W, 1.7)
                 + H * 0.072 * (hash01(i, 7) - 0.5);
        var y1 = BOT - H * 0.067 - H * 0.261 * Math.pow(xb / W, 1.9)
                 + H * 0.072 * (hash01(i, 8) - 0.5);

        if (y1 - y0 < H * 0.05) continue;

        var t = {
          x: xb,
          amp: W * (0.0022 + 0.0083 * Math.pow(hash01(i, 2), 1.4)),
          f1: 0.9 + 1.7 * hash01(i, 3),
          f2: 2.4 + 3.6 * hash01(i, 4),
          p1: 6.2832 * hash01(i, 5),
          p2: 6.2832 * hash01(i, 6),
          y0: y0,
          y1: y1,
          a: 0.075 + 0.70 * heavy,
          ph: 6.2832 * hash01(i, 10)
        };
        threads.push(t);
      }
    }

    /* ------------------------------------------------------------ layout */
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

      buildThreads();
      buildPaper();

      paths = [];
      for (var k = 0; k < LEVELS; k++) paths.push(new Path2D());

      if (!pointer.has) {
        pointer.x = pointer.tx = W * 0.615;
        pointer.y = pointer.ty = H * 0.435;
      }
    }

    /* ------------------------------------------------------------- frame */
    function draw(now) {
      var time = now / 1000;

      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(papers, 0, 0, W, H);

      pointer.x += (pointer.tx - pointer.x) * 0.10;
      pointer.y += (pointer.ty - pointer.y) * 0.10;

      var k, level;
      for (k = 0; k < LEVELS; k++) paths[k] = new Path2D();

      var breathT = time * 0.55;
      var sig2 = 2 * SIG * SIG;
      var perZone = Math.ceil(SEG / ZONES);

      for (var i = 0; i < threads.length; i++) {
        var th = threads[i];
        var s = Math.exp(-((th.x - pointer.x) * (th.x - pointer.x)) / sig2);
        var amp = th.amp * (1 - 0.93 * Math.pow(s, 3.2))
                  * (1 + 0.10 * Math.sin(breathT + i * 0.21));
        var span = th.y1 - th.y0;

        var pts = [];
        var j, t, y, wave, x;
        for (j = 0; j <= SEG; j++) {
          t = j / SEG;
          y = th.y0 + span * t;
          wave = Math.sin(t * 6.2832 * th.f1 + th.p1 + time * 0.30)
               + 0.42 * Math.sin(t * 6.2832 * th.f2 + th.p2 - time * 0.19);
          x = th.x + amp * wave + amp * 0.35 * Math.sin(t * 0.9 + th.p1);
          pts.push([x, y]);
        }

        for (var z = 0; z < ZONES; z++) {
          var a0 = z * perZone;
          var a1 = Math.min(SEG, a0 + perZone);
          if (a1 <= a0) continue;

          var fade = 1;
          for (var f = a0; f <= a1; f++) {
            var fd = Math.min(1, (pts[f][1] - th.y0) / FADE, (th.y1 - pts[f][1]) / FADE);
            if (fd < fade) fade = fd;
          }
          fade = Math.pow(Math.max(0, fade), 0.75);

          var midT = ((a0 + a1) * 0.5) / SEG;
          var al = th.a * fade * (1 + 0.45 * s * s)
                   * (1 + 0.10 * Math.sin(midT * 6 + th.ph));
          if (al < 0.006) continue;

          level = Math.min(LEVELS - 1, Math.floor(al * LEVELS));
          var path = paths[level];
          path.moveTo(pts[a0][0], pts[a0][1]);
          for (var q = a0 + 1; q <= a1; q++) path.lineTo(pts[q][0], pts[q][1]);
        }
      }

      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = LW;
      for (k = 0; k < LEVELS; k++) {
        var alpha = (k + 0.5) / LEVELS * 0.92;
        ctx.strokeStyle = "rgba(" + INK + "," + alpha.toFixed(3) + ")";
        ctx.stroke(paths[k]);
      }

      /* the gaze: one red thread */
      var rp = new Path2D();
      var rTop = TOP + H * 0.022, rBot = BOT - H * 0.022;
      for (var r = 0; r <= SEG; r++) {
        var tt = r / SEG;
        var yy = rTop + (rBot - rTop) * tt;
        var xx = pointer.x + 0.5 * Math.sin(tt * 4.0 + time * 0.2);
        if (r === 0) rp.moveTo(xx, yy); else rp.lineTo(xx, yy);
      }
      var grad = ctx.createLinearGradient(0, rTop, 0, rBot);
      grad.addColorStop(0, "rgba(" + RUST + ",0)");
      grad.addColorStop(0.18, "rgba(" + RUST + ",0.55)");
      grad.addColorStop(0.82, "rgba(" + RUST + ",0.55)");
      grad.addColorStop(1, "rgba(" + RUST + ",0)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(0.8, LW * 1.3);
      ctx.stroke(rp);

      /* one strand passes at the height of the gaze */
      var hp = new Path2D();
      var x0h = Math.max(12, W * 0.04), x1h = W - x0h;
      hp.moveTo(x0h, pointer.y);
      hp.lineTo(x1h, pointer.y);
      var hg = ctx.createLinearGradient(x0h, 0, x1h, 0);
      hg.addColorStop(0, "rgba(" + INK + ",0)");
      hg.addColorStop(0.5, "rgba(" + INK + ",0.16)");
      hg.addColorStop(1, "rgba(" + INK + ",0)");
      ctx.strokeStyle = hg;
      ctx.lineWidth = Math.max(0.6, LW * 0.8);
      ctx.stroke(hp);
    }

    function tick(now) {
      raf = 0;
      if (!wanted || !inView || document.hidden) return;
      draw(now);
      raf = requestAnimationFrame(tick);
    }

    function start() {
      if (!W || !H) layout();
      if (!W || !H) return;
      frame.classList.add("is-live");
      if (!raf) raf = requestAnimationFrame(tick);
    }

    function pause() {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }

    function play() {
      wanted = true;
      start();
    }

    function stop() {
      wanted = false;
      pause();
    }

    /* ------------------------------------------------------------- input */
    function onMove(e) {
      var r = canvas.getBoundingClientRect();
      pointer.tx = e.clientX - r.left;
      pointer.ty = e.clientY - r.top;
      if (!pointer.has) {
        pointer.x = pointer.tx;
        pointer.y = pointer.ty;
        pointer.has = true;
      }
    }
    frame.addEventListener("pointermove", onMove, { passive: true });
    frame.addEventListener("pointerdown", onMove, { passive: true });

    /* ---------------------------------------------------------- observers */
    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(function () {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(layout, 160);
      }).observe(frame);
    } else {
      window.addEventListener("resize", function () {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(layout, 160);
      });
    }

    if (typeof IntersectionObserver !== "undefined") {
      new IntersectionObserver(function (entries) {
        inView = entries[0].isIntersecting;
        if (inView && wanted) start(); else pause();
      }, { threshold: 0 }).observe(frame);
    }

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) pause();
      else if (wanted && inView) start();
    });

    layout();

    return { play: play, stop: stop, relayout: layout, isRunning: function () { return !!raf; } };
  }

  window.ChiGrid = { mount: mount };
})();
