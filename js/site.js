/* CHI — online exhibition, 2026
   Language, full-size viewing, full screen, the running works, and the catalogue filter.
   Shared by index.html (lobby), works.html (catalogue) and works/NN.html (one work). */
(function () {
  "use strict";

  var root = document.documentElement;

  /* ------------------------------------------------------------ language */
  var langButtons = Array.prototype.slice.call(document.querySelectorAll("[data-lang-btn]"));

  function setLang(lang) {
    root.setAttribute("data-lang", lang);
    root.setAttribute("lang", lang);
    langButtons.forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-lang-btn") === lang ? "true" : "false");
    });
    try { localStorage.setItem("chi.lang", lang); } catch (e) {}
  }

  langButtons.forEach(function (b) {
    b.addEventListener("click", function () {
      setLang(b.getAttribute("data-lang-btn"));
    });
  });

  // keep the buttons in step with the language set before first paint
  (function () {
    var lang = root.getAttribute("data-lang") === "ko" ? "ko" : "en";
    root.setAttribute("data-lang", lang);
    langButtons.forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-lang-btn") === lang ? "true" : "false");
    });
  })();

  /* ------------------------------------------------------------- masthead */
  var masthead = document.getElementById("masthead");
  function onScroll() {
    if (!masthead) return;
    masthead.classList.toggle("is-stuck", window.pageYOffset > 12);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* -------------------------------------------------------- scroll lock */
  function lock(on) { root.classList.toggle("is-locked", on); }

  /* ------------------------------------------------------------ lightbox */
  var lb = document.getElementById("lightbox");
  var lbClose = document.getElementById("lightbox-close");
  var lbImg = lb ? lb.querySelector("img") : null;
  var lbCap = lb ? lb.querySelector(".lightbox__cap") : null;
  var lastFocus = null;

  function openLB(a) {
    if (!lb) return;
    lastFocus = document.activeElement;
    var href = a && a.getAttribute("href");
    if (href && lbImg && lbImg.getAttribute("src") !== href) lbImg.setAttribute("src", href);
    var title = (a && a.getAttribute("data-lb-title")) || "";
    if (title) {
      if (lbCap) lbCap.textContent = title;
      lb.setAttribute("aria-label", title.split(" · ")[0] + ", full size");
      if (lbImg) lbImg.setAttribute("alt", title.split(" · ")[0] + ", at full size.");
    }
    lb.classList.add("is-open");
    lb.setAttribute("aria-hidden", "false");
    lock(true);
    if (lbClose) lbClose.focus();
  }
  function closeLB() {
    if (!lb) return;
    lb.classList.remove("is-open");
    lb.setAttribute("aria-hidden", "true");
    lock(false);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  if (lb) {
    Array.prototype.forEach.call(document.querySelectorAll("[data-zoom]"), function (a) {
      a.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        openLB(a);
      });
    });
    if (lbClose) lbClose.addEventListener("click", closeLB);
    lb.addEventListener("click", function (e) { if (e.target === lb) closeLB(); });
  }

  /* ------------------------------------------------------- work 02 stage */
  var stage = document.getElementById("stage");
  var frame = document.getElementById("stage-frame");
  var canvas = document.getElementById("canvas");
  var expandBtn = document.getElementById("expand");
  var stageClose = document.getElementById("stage-close");
  var playBtn = document.getElementById("play");
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var lastStageFocus = null;
  var grid = null;

  function setExpand(on) {
    if (!stage || on === stage.classList.contains("is-expanded")) return;
    if (on) lastStageFocus = document.activeElement;
    stage.classList.toggle("is-expanded", on);
    if (expandBtn) expandBtn.setAttribute("aria-expanded", on ? "true" : "false");
    lock(on);
    if (on && stageClose) stageClose.focus();
    else if (!on && lastStageFocus && lastStageFocus.focus) lastStageFocus.focus();
    if (grid && grid.relayout) grid.relayout();
  }

  if (stage && frame && canvas) {
    grid = (window.ChiGrid) ? window.ChiGrid.mount(frame, canvas) : null;

    if (!grid) {
      frame.classList.add("is-static", "no-play");
    } else if (reduced) {
      frame.classList.add("is-static");
    } else {
      grid.play();
    }

    if (playBtn) {
      playBtn.addEventListener("click", function () {
        if (!grid) return;
        frame.classList.remove("is-static");
        grid.play();
      });
    }

    if (expandBtn) expandBtn.addEventListener("click", function () { setExpand(true); });
    if (stageClose) stageClose.addEventListener("click", function () { setExpand(false); });
    stage.addEventListener("click", function (e) { if (e.target === stage) setExpand(false); });
  }

  /* ------------------------------------------------------- work 09 sheet */
  var touchFrame = document.getElementById("touch-frame");
  var touchCanvas = document.getElementById("touch-canvas");
  var touchReset = document.getElementById("touch-reset");
  var touchSave = document.getElementById("touch-save");
  var touch = (window.ChiTouch && touchFrame && touchCanvas) ? window.ChiTouch.mount(touchFrame, touchCanvas) : null;
  window.__CHI_TOUCH__ = touch;
  if (touch) {
    if (touchReset) touchReset.addEventListener("click", function () { touch.reset(); });
    if (touchSave) touchSave.addEventListener("click", function () { touch.save(); });
  }

  /* ------------------------------------------------------------- escape */
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (lb && lb.classList.contains("is-open")) { closeLB(); return; }
    if (stage && stage.classList.contains("is-expanded")) setExpand(false);
  });

  /* ------------------------------------------------------ catalogue filter */
  var filters = Array.prototype.slice.call(document.querySelectorAll("[data-filter]"));
  var catCards = Array.prototype.slice.call(document.querySelectorAll(".cards .card"));
  var seriesBlocks = Array.prototype.slice.call(document.querySelectorAll(".series-block"));
  var seriesJump = Array.prototype.slice.call(document.querySelectorAll(".series-jump a"));
  var filterStatus = document.getElementById("filter-status");

  function applyFilter(kind) {
    filters.forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-filter") === kind ? "true" : "false");
    });
    var shown = 0;
    catCards.forEach(function (c) {
      var k = c.getAttribute("data-kind");
      var hide = !(kind === "all" || k === kind);
      if (hide) c.setAttribute("hidden", "");
      else { c.removeAttribute("hidden"); shown++; }
    });
    seriesBlocks.forEach(function (b) {
      var visible = b.querySelectorAll(".card:not([hidden])").length;
      if (visible) b.removeAttribute("hidden");
      else b.setAttribute("hidden", "");
    });
    seriesJump.forEach(function (a) {
      var t = document.getElementById((a.getAttribute("href") || "").slice(1));
      var off = !t || t.hasAttribute("hidden");
      a.classList.toggle("is-off", off);
      if (off) a.setAttribute("aria-disabled", "true"); else a.removeAttribute("aria-disabled");
    });
    if (filterStatus) {
      var ko = root.getAttribute("data-lang") === "ko";
      filterStatus.textContent = ko
        ? (shown + "점 표시 중 / 전체 " + catCards.length + "점")
        : (shown + " of " + catCards.length + " works shown");
    }
  }

  if (filters.length) {
    filters.forEach(function (b) {
      b.addEventListener("click", function () { applyFilter(b.getAttribute("data-filter")); });
    });
    applyFilter("all");
    langButtons.forEach(function (b) {
      b.addEventListener("click", function () {
        var active = filters.filter(function (f) { return f.getAttribute("aria-pressed") === "true"; })[0];
        applyFilter(active ? active.getAttribute("data-filter") : "all");
      });
    });
  }
})();
