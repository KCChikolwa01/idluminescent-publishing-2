/* ID Luminescent - first-party reader beacon.
 *
 * Repository path: reader-beacon.js  (repository root)
 * Served at:      https://idluminescent.co.za/reader-beacon.js
 * Injected on every HTML page by functions/_middleware.js.
 *
 * TEMPORARY DIAGNOSTIC BUILD: logs the chosen content container and every
 * candidate to the console. Remove the console.log line once the container
 * class is confirmed.
 */
(function () {
  var ENDPOINT = "https://api.idluminescent.co.za/api/events";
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
      }).catch(function () {});
    } catch (e) {}
  }

  function referrerOrigin() {
    try {
      if (!document.referrer) return "";
      return new URL(document.referrer).origin;
    } catch (e) {
      return "";
    }
  }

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

  var RETAILER = /amazon\.|takealot\.|exclusivebooks\.|loot\.co\.za|bookdepository\.|kobo\.|barnesandnoble\./;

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
    if (isBookLink(href, url)) {
      send(base("book_click", { target: href }));
      return;
    }
    if (url && !isInternal(url)) {
      send(base("outbound", { target: href }));
    }
  }, true);

  window.idlTrack = function (type, extra) {
    if (type !== "subscribe" && type !== "outbound") return;
    send(base(type, extra));
  };

  var path = location.pathname;
  var isContentPage = (path.indexOf("/articles/") === 0 && path !== "/articles/") ||
                      (path.indexOf("/notes/") === 0 && path !== "/notes/");
  if (!isContentPage) return;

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
    for (var i = 0; i < CONTENT_SELECTORS.length; i++) {
      var node = document.querySelector(CONTENT_SELECTORS[i]);
      if (node && node.offsetHeight > 200) return node;
    }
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

  console.log("IDL content root:", root, "candidates:", Array.from(document.querySelectorAll("main div, article div, body div")).filter(function(e){return e.querySelectorAll("p").length >= 3;}).map(function(e){return [e.tagName, e.className, e.offsetHeight, e.querySelectorAll("p").length];}));

  if (!root) {
    var contentTries = 0;
    var contentPoll = setInterval(function () {
      contentTries++;
      root = contentRoot();
      if (root) {
        clearInterval(contentPoll);
        startTimer();
        checkMilestones();
      } else if (contentTries >= 24) {
        clearInterval(contentPoll);
      }
    }, 250);
  }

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

  function scrollPct() {
    try {
      if (!root) return 0;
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

  window.addEventListener("scroll", function () {
    if (running) checkMilestones();
  }, { passive: true });

  setInterval(function () {
    if (running) checkMilestones();
  }, 5000);

  if (document.visibilityState === "visible") startTimer();
})();
