/* ID Luminescent - first-party reader beacon.
 *
 * Repository path: reader-beacon.js  (repository root)
 * Served at:      https://idluminescent.co.za/reader-beacon.js
 * Injected on every HTML page by functions/_middleware.js.
 *
 * Sends to https://api.idluminescent.co.za/api/events:
 *   page_view      on load   - path, referrer origin, document response time
 *   book_click     on click  - internal /books/ links and retailer links
 *   outbound       on click  - any other link leaving the site
 *   subscribe      on demand - window.idlTrack("subscribe")
 *   read_time      article/note pages - active seconds milestone
 *   scroll_depth   article/note pages - content scroll milestone
 *   read_summary   article/note pages - total active time and max scroll
 *
 * Identity model - no persistent server-side visitor identifier exists:
 *   - The server derives a daily-rotating hash from IP + user agent. It changes
 *     every UTC day and cannot link a reader across days.
 *   - sessionStorage holds a random UUID that expires with the browser tab. It
 *     is used only to order events within one visit.
 *   - localStorage holds a single boolean: has this browser visited before.
 *     That boolean is sent as returning: true|false. No identifier is sent.
 *   - The referrer is reduced to its origin, so no search query, path or token
 *     from the referring page ever leaves the browser.
 *   - Honours Do Not Track.
 *
 * Reading engagement:
 *   - Active time accumulates only while the tab is visible and foregrounded.
 *     It pauses on tab change, minimise and page hide.
 *   - Scroll depth is measured against the article or note content container,
 *     not the whole page.
 *   - Each milestone is sent at most once per page view.
 *   - A summary is sent when the page is hidden or unloaded.
 *
 * All comments are ASCII so the file cannot be corrupted by an encoding
 * mismatch between editor and server.
 */
(function () {
  var ENDPOINT = "https://api.idluminescent.co.za/api/events";

  /* Apex and www are the same site. Any other host counts as outbound. */
  var INTERNAL_HOSTS = ["idluminescent.co.za", "www.idluminescent.co.za"];

  if (navigator.doNotTrack === "1" || window.doNotTrack === "1" || navigator.msDoNotTrack === "1") {
    return;
  }

  function send(payload) {
    try {
      fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
        credentials: "omit",
        mode: "cors"
      }).catch(function () { /* never surface errors to the reader */ });
    } catch (e) { /* never break the page */ }
  }

  /* Origin only: never send the referring page's path or query string. */
  function referrerOrigin() {
    try {
      if (!document.referrer) return "";
      return new URL(document.referrer).origin;
    } catch (e) {
      return "";
    }
  }

  /* Document response time - NOT full page-load time. The beacon runs with
     defer, before the load event, so PerformanceNavigationTiming.duration is
     still 0 at this point. responseEnd is final once the response arrives.
     Falls back to the legacy performance.timing entry. */
  function loadMs() {
    try {
      var nav = performance.getEntriesByType("navigation")[0];
      if (nav && nav.responseEnd) return Math.round(nav.responseEnd);
      var t = performance.timing;
      if (t && t.responseEnd && t.navigationStart) return Math.round(t.responseEnd - t.navigationStart);
      return 0;
    } catch (e) {
      return 0;
    }
  }

  /* Session UUID - sessionStorage only. Expires with the tab. */
  function sessionId() {
    try {
      var key = "idl_session";
      var existing = sessionStorage.getItem(key);
      if (existing) return existing;
      var id = (window.crypto && crypto.randomUUID)
        ? crypto.randomUUID()
        : String(Date.now()) + "-" + Math.random().toString(16).slice(2, 10);
      sessionStorage.setItem(key, id);
      return id;
    } catch (e) {
      return "";
    }
  }

  /* Returning flag - localStorage boolean only. Read before setting. */
  function returningFlag() {
    try {
      var key = "idl_seen";
      var seen = localStorage.getItem(key) === "1";
      if (!seen) localStorage.setItem(key, "1");
      return seen;
    } catch (e) {
      return false;
    }
  }

  /* Computed once per page load, so every event in this visit agrees. */
  var SESSION = sessionId();
  var RETURNING = returningFlag();

  function base(type, extra) {
    var payload = {
      type: type,
      path: location.pathname,
      referrer: referrerOrigin(),
      session: SESSION,
      returning: RETURNING
    };
    if (extra && extra.target) payload.target = String(extra.target).slice(0, 300);
    if (extra && typeof extra.loadMs === "number") payload.loadMs = extra.loadMs;
    if (extra && typeof extra.maxScroll === "number") payload.maxScroll = extra.maxScroll;
    return payload;
  }

  /* Resolve relative, root-relative, protocol-relative and absolute hrefs. */
  function resolve(href) {
    try {
      return new URL(href, location.href);
    } catch (e) {
      return null;
    }
  }

  function isInternal(url) {
    if (!url) return false;
    var host = String(url.hostname || "").toLowerCase();
    return INTERNAL_HOSTS.indexOf(host) !== -1;
  }

  /* Recognised book retailers, matched against the raw href. */
  var RETAILER = /amazon\.|takealot\.|exclusivebooks\.|loot\.co\.za|bookdepository\.|kobo\.|barnesandnoble\./;

  /* A book link is either a retailer link, or an internal /books/ path in any
     URL form: "/books/x", "books/x", "//host/books/x", "https://host/books/x". */
  function isBookLink(href, url) {
    if (RETAILER.test(href)) return true;
    if (!isInternal(url)) return false;
    var pathname = url.pathname;
    return pathname === "/books" || pathname === "/books/" || pathname.indexOf("/books/") === 0;
  }

  send(base("page_view", { loadMs: loadMs() }));

  document.addEventListener("click", function (event) {
    var link = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (!link) return;

    var href = link.getAttribute("href") || "";
    if (!href || href.charAt(0) === "#") return;
    if (href.indexOf("mailto:") === 0 || href.indexOf("tel:") === 0) return;

    var url = resolve(href);

    /* Book links take precedence, so a retailer link is never counted twice. */
    if (isBookLink(href, url)) {
      send(base("book_click", { target: href }));
      return;
    }

    /* Outbound: resolved to a host that is not this site. */
    if (url && !isInternal(url)) {
      send(base("outbound", { target: href }));
    }
  }, true);

  /* Available for a future custom newsletter form. The current Sender.net
   * embed cannot call this, because it submits inside its own context.
   * Only subscribe and outbound are accepted, so this cannot forge page views
   * or book clicks. */
  window.idlTrack = function (type, extra) {
    if (type !== "subscribe" && type !== "outbound") return;
    send(base(type, extra));
  };

  /* ---------------------------------------------------------------------
   * Reading engagement - article and note pages only.
   * ------------------------------------------------------------------- */
  var path = location.pathname;
  var isContentPage = (path.indexOf("/articles/") === 0 && path !== "/articles/") ||
                      (path.indexOf("/notes/") === 0 && path !== "/notes/");
  if (!isContentPage) return;

  /* The article or note body. Tried in order; the first match wins. */
  var CONTENT_SELECTORS = [
    "[data-reading-content]",
    "article .article-body",
    "article .post-body",
    "article .entry-content",
    ".article-body",
    ".post-body",
    ".note-body",
    "article",
    "main"
  ];

  function contentRoot() {
    /* 1. Explicit selectors first. */
    for (var i = 0; i < CONTENT_SELECTORS.length; i++) {
      var node = document.querySelector(CONTENT_SELECTORS[i]);
      if (node && node.offsetHeight > 200) return node;
    }
    /* 2. Fallback: the element carrying the most paragraph text. This finds the
       article body even when the markup has no semantic wrapper, and avoids
       measuring scroll against the whole page. */
    var best = null;
    var bestLength = 0;
    var candidates = document.querySelectorAll("main div, main article, article div, body div");
    for (var j = 0; j < candidates.length; j++) {
      var el = candidates[j];
      if (el.offsetHeight <= 200) continue;
      var paragraphs = el.querySelectorAll("p");
      if (paragraphs.length < 3) continue;
      var length = 0;
      for (var k = 0; k < paragraphs.length; k++) {
        length += (paragraphs[k].textContent || "").length;
      }
      if (length > bestLength) { bestLength = length; best = el; }
    }
    return best;
  }

  var root = contentRoot();
  if (!root) return;

  var TIME_MILESTONES = [15, 30, 60, 120];
  var SCROLL_MILESTONES = [25, 50, 75, 90, 100];

  var activeMs = 0;
  var lastTick = null;
  var running = false;
  var maxScroll = 0;
  var sentTime = {};
  var sentScroll = {};
  var summarySent = false;

  function startTimer() {
    if (running) return;
    running = true;
    lastTick = Date.now();
  }

  function stopTimer() {
    if (!running) return;
    activeMs += Date.now() - lastTick;
    running = false;
    lastTick = null;
  }

  /* How far through the content container the reader has reached. */
  function scrollPct() {
    try {
      var rect = root.getBoundingClientRect();
      var top = rect.top + (window.pageYOffset || document.documentElement.scrollTop || 0);
      var height = root.offsetHeight;
      if (!height) return 0;
      var viewportBottom = (window.pageYOffset || 0) + (window.innerHeight || 0);
      var seen = viewportBottom - top;
      return Math.max(0, Math.min(100, Math.round((seen / height) * 100)));
    } catch (e) {
      return 0;
    }
  }

  function checkMilestones() {
    var seconds = Math.floor(activeMs / 1000);
    for (var i = 0; i < TIME_MILESTONES.length; i++) {
      var m = TIME_MILESTONES[i];
      if (seconds >= m && !sentTime[m]) {
        sentTime[m] = true;
        send(base("read_time", { target: String(m), loadMs: activeMs }));
      }
    }

    var pct = scrollPct();
    if (pct > maxScroll) maxScroll = pct;
    for (var j = 0; j < SCROLL_MILESTONES.length; j++) {
      var s = SCROLL_MILESTONES[j];
      if (maxScroll >= s && !sentScroll[s]) {
        sentScroll[s] = true;
        send(base("scroll_depth", { target: String(s), loadMs: activeMs }));
      }
    }
  }

  function flushSummary() {
    if (summarySent) return;
    summarySent = true;
    var payload = base("read_summary", { loadMs: activeMs, maxScroll: maxScroll });
    if (maxScroll >= 100) payload.target = "end";
    send(payload);
  }

  /* Start only when the tab is actually visible. */
  if (document.visibilityState === "visible") startTimer();

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      startTimer();
    } else {
      stopTimer();
      checkMilestones();
      flushSummary();
    }
  });

  window.addEventListener("pagehide", function () {
    stopTimer();
    checkMilestones();
    flushSummary();
  });

  /* Milestones are evaluated every few seconds, never on every tick. */
  setInterval(function () {
    if (running) checkMilestones();
  }, 5000);

  /* Scroll is checked on a short throttle so milestones land promptly. */
  var scrollTimer = null;
  window.addEventListener("scroll", function () {
    if (scrollTimer) return;
    scrollTimer = setTimeout(function () {
      scrollTimer = null;
      if (running) checkMilestones();
    }, 500);
  }, { passive: true });
})();
