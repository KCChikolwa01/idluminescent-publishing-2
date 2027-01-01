/* header-autohide.js — smart auto-hiding site header
 *
 * Slides the shared site header out of view when the reader scrolls down and
 * brings it back when they scroll up. Pairs with /header-autohide.css.
 *
 * Design notes
 *  - Reusable: exposes window.initAutoHideHeader(selector) and self-runs once
 *    on the shared header. Safe to include twice (guarded by a global flag).
 *  - Only acts when the header is `position: sticky` or `fixed`. On a static
 *    header a transform would leave a gap where the header used to be, so the
 *    script does nothing rather than cause a layout shift.
 *  - Scroll work is throttled to one requestAnimationFrame per frame and the
 *    listener is passive, so mobile momentum scrolling stays smooth.
 *  - A small movement threshold plus "only react to real direction changes"
 *    stops the flicker you get when a slow scroll jitters by a pixel or two.
 *  - The header always stays visible near the top of the page, while the
 *    mobile menu is open, and while keyboard focus is inside the header.
 *  - Landing on an in-page anchor (e.g. /#newsletter) reveals the header, so
 *    the target is never hidden underneath it. The scroll events produced by
 *    the jump itself are ignored briefly so it is not hidden again at once.
 *  - Respects prefers-reduced-motion: the CSS drops the transition, the
 *    behaviour itself is unchanged.
 */
(function () {
  "use strict";

  if (window.__ilpHeaderAutoHide) return;
  window.__ilpHeaderAutoHide = true;

  var HIDDEN_CLASS = "is-header-hidden";
  var READY_CLASS = "has-autohide";
  var DEFAULT_SELECTOR = "header.bar, .site-header";

  // Hysteresis: it takes a little more downward movement to hide the header
  // than upward movement to bring it back. Showing is eager, hiding is
  // reluctant — that is what stops the flicker on a slow, jittery scroll.
  var HIDE_DELTA = 10; // px scrolled down before hiding
  var SHOW_DELTA = 4;  // px scrolled up before showing
  var TOP_ZONE = 80;   // px from the top where the header is always shown

  function initAutoHideHeader(selector) {
    var header = document.querySelector(selector || DEFAULT_SELECTOR);
    if (!header) return null;

    // A transform on a static header would leave a hole. Only proceed when the
    // header is out of the normal flow.
    var position = window.getComputedStyle(header).position;
    if (position !== "sticky" && position !== "fixed") return null;

    if (header.dataset.autohideBound === "true") return header;
    header.dataset.autohideBound = "true";
    header.classList.add(READY_CLASS);

    var mobileNav = document.getElementById("mnav");
    var lastY = window.pageYOffset || document.documentElement.scrollTop || 0;
    var hidden = false;
    var queued = false;
    var suppressUntil = 0; // ignore scroll direction until this timestamp

    function menuIsOpen() {
      return !!(mobileNav && mobileNav.classList.contains("open"));
    }

    function focusInHeader() {
      var active = document.activeElement;
      return !!(active && active !== document.body && header.contains(active));
    }

    function setHidden(next) {
      if (next === hidden) return;
      hidden = next;
      header.classList.toggle(HIDDEN_CLASS, next);
    }

    function update() {
      queued = false;

      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      var delta = y - lastY;

      // Just landed on an in-page anchor: stay visible and resync, so the
      // jump itself is not mistaken for the reader scrolling down.
      if (suppressUntil && Date.now() < suppressUntil) {
        setHidden(false);
        lastY = y;
        return;
      }

      // Always visible at the very top of the page.
      if (y <= TOP_ZONE) {
        setHidden(false);
        lastY = y;
        return;
      }

      // Never hide while the mobile menu or keyboard focus is in the header.
      if (menuIsOpen() || focusInHeader()) {
        setHidden(false);
        lastY = y;
        return;
      }

      // Ignore micro-movements; lastY is left alone so slow scrolling still
      // accumulates until it crosses the threshold.
      if (delta > HIDE_DELTA) {
        setHidden(true);
        lastY = y;
      } else if (delta < -SHOW_DELTA) {
        setHidden(false);
        lastY = y;
      }
    }

    function onScroll() {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(update);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    // Keyboard users tabbing into the header must be able to see it.
    header.addEventListener("focusin", function () {
      setHidden(false);
    });

    // Landing on an in-page anchor (e.g. /#newsletter) can put the target
    // right under the header. Reveal it, and ignore the scroll events the
    // jump produces — including a smooth-scroll animation — so it is not
    // hidden again the moment it appears.
    function revealForAnchor() {
      suppressUntil = Date.now() + 700;
      setHidden(false);
      lastY = window.pageYOffset || document.documentElement.scrollTop || 0;
    }

    window.addEventListener("hashchange", revealForAnchor);
    window.addEventListener("popstate", revealForAnchor);
    if (window.location.hash) revealForAnchor();

    // If the mobile menu is opened by any route, reveal the header first.
    if (mobileNav) {
      mobileNav.addEventListener("transitionend", function () {
        if (menuIsOpen()) setHidden(false);
      });
    }

    update();
    return header;
  }

  window.initAutoHideHeader = initAutoHideHeader;

  function boot() {
    initAutoHideHeader();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
(function () {
  var y = String(new Date().getFullYear());
  document.querySelectorAll("[data-year]").forEach(function (el) {
    el.textContent = y;
  });
})();
