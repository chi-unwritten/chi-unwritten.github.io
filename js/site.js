/* CHI — online exhibition, 2026
   Language, full-size viewing, full screen, and the running work. */
(function () {
  "use strict";

  var root = document.documentElement;

  /* ------------------------------------------------------------ language */
  var buttons = Array.prototype.slice.call(document.querySelectorAll("[data-lang-btn]"));

  function setLang(lang) {
    root.setAttribute("data-lang", lang);
    root.setAttribute("lang", lang);
    buttons.forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-lang-btn") === lang ? "true" : "false");
    });
    try { localStorage.setItem("chi.lang", lang); } catch (e) {}
  }

  buttons.forEach(function (b) {
    b.addEventListener("click", function () {
      setLang(b.getAttribute("data-lang-btn"));
    });
  });

  // keep the buttons in step with the language set before first paint
  (function () {
    var lang = root.getAttribute("data-lang") === "ko" ? "ko" : "en";
    root.setAttribute("data-lang", lang);
    buttons.forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-lang-btn") === lang ? "true" : "false");
    });
  })();

  /* ------------------------------------------------------------- masthead */
  var masthead = document.getElementById("masthead");
  var stuck = false;
  function onScroll() {
    var s = window.pageYOffset > 12;
    if (s !== stuck) {
      stuck = s;
      masthead.classList.toggle("is-stuck", s);
    }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* -------------------------------------------------------- scroll lock */
  function lock(on) { root.classList.toggle("is-locked", on); }

  /* ------------------------------------------------------------ lightbox */
  var lb = document.getElementById("lightbox");
  var lbClose = document.getElementById("lightbox-close");
  var lbImg = lb.querySelector("img");
  var lbCap = lb.querySelector(".lightbox__cap");
  var lastFocus = null;

  function openLB(a) {
    lastFocus = document.activeElement;
    var href = a && a.getAttribute("href");
    if (href) {
      if (lbImg.getAttribute("src") !== href) lbImg.setAttribute("src", href);
      var title = a.getAttribute("data-lb-title") || "";
      if (title) {
        lbCap.textContent = title;
        lb.setAttribute("aria-label", title.split(" · ")[0] + ", full size");
        lbImg.setAttribute("alt", title.split(" · ")[0] + ", at full size.");
      }
    }
    lb.classList.add("is-open");
    lb.setAttribute("aria-hidden", "false");
    lock(true);
    lbClose.focus();
  }
  function closeLB() {
    lb.classList.remove("is-open");
    lb.setAttribute("aria-hidden", "true");
    lock(false);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  Array.prototype.forEach.call(document.querySelectorAll("[data-zoom]"), function (a) {
    a.addEventListener("click", function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      openLB(a);
    });
  });
  lbClose.addEventListener("click", closeLB);
  lb.addEventListener("click", function (e) { if (e.target === lb) closeLB(); });

  /* ------------------------------------------------------- work 02 stage */
  var stage = document.getElementById("stage");
  var frame = document.getElementById("stage-frame");
  var canvas = document.getElementById("canvas");
  var expandBtn = document.getElementById("expand");
  var stageClose = document.getElementById("stage-close");
  var playBtn = document.getElementById("play");
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var lastStageFocus = null;

  var grid = (window.ChiGrid && canvas) ? window.ChiGrid.mount(frame, canvas) : null;

  if (!grid) {
    frame.classList.add("is-static", "no-play");
  } else if (reduced) {
    frame.classList.add("is-static");
  } else {
    grid.play();
  }

  playBtn.addEventListener("click", function () {
    if (!grid) return;
    frame.classList.remove("is-static");
    grid.play();
  });

  function setExpand(on) {
    if (on === stage.classList.contains("is-expanded")) return;
    if (on) lastStageFocus = document.activeElement;
    stage.classList.toggle("is-expanded", on);
    expandBtn.setAttribute("aria-expanded", on ? "true" : "false");
    lock(on);
    if (on) stageClose.focus();
    else if (lastStageFocus && lastStageFocus.focus) lastStageFocus.focus();
    if (grid) grid.relayout();
  }

  expandBtn.addEventListener("click", function () { setExpand(true); });
  stageClose.addEventListener("click", function () { setExpand(false); });
  stage.addEventListener("click", function (e) { if (e.target === stage) setExpand(false); });

  /* ------------------------------------------------------- work 09 sheet */
  var touchStage = document.getElementById("touch-stage");
  var touchFrame = document.getElementById("touch-frame");
  var touchCanvas = document.getElementById("touch-canvas");
  var touchReset = document.getElementById("touch-reset");
  var touchSave = document.getElementById("touch-save");
  var touch = (window.ChiTouch && touchCanvas) ? window.ChiTouch.mount(touchFrame, touchCanvas) : null;
  window.__CHI_TOUCH__ = touch;
  if (touch) {
    touchReset.addEventListener("click", function () { touch.reset(); });
    touchSave.addEventListener("click", function () { touch.save(); });
  }

  /* ------------------------------------------------------------- escape */
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (lb.classList.contains("is-open")) { closeLB(); return; }
    if (stage.classList.contains("is-expanded")) setExpand(false);
  });
})();
