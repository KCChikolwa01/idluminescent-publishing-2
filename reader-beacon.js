/* ID Luminescent - first-party reader beacon.
 *
 * Repository path: reader-beacon.js (repository root)
 * Served at: https://idluminescent.co.za/reader-beacon.js
 * Injected on every HTML page by functions/_middleware.js.
 *
 *   page_view   on load   - path, referrer origin, document response time
 *   book_click  on click  - internal /books/ links and retailer links
 *   outbound    on click  - any other link leaving the site
 *   subscribe   on demand - window.idlTrack("subscribe")
 *   share_click on click  - a Share control: content type, slug, platform
 *   copy_link   on click  - the Copy link control
 *
 * A sharing event records that the reader started a share. It never proves the
 * link was delivered, opened or read. No recipient, address or message content
 * is ever collected.
 *
 * On article and note pages the engagement tracker below also sends read_time,
 * scroll_depth and read_summary. Those events, and the page view, carry
 * "instantComplete" when a page that genuinely needs scrolling reached the
 * bottom within three seconds. The Worker records that as suspected automation:
 * an indicator, never a confirmed bot verdict.
 */

(function () {
  var ENDPOINT = "https://api.idluminescent.co.za/api/events";
  var INTERNAL_HOSTS = [
    "idluminescent.co.za",
    "www.idluminescent.co.za"
  ];

  if (
    navigator.doNotTrack === "1" ||
    window.doNotTrack === "1" ||
    navigator.msDoNotTrack === "1"
  ) {
    return;
  }

  function environmentFlags() {
    var flags = { webdriver: navigator.webdriver === true, plugins: 0 };
    try { flags.plugins = (navigator.plugins && navigator.plugins.length) || 0; } catch (e) { }
    return flags;
  }

  function send(payload) {
    try {
      var body = payload;
      try { body = Object.assign({}, payload, environmentFlags()); } catch (e) { body = payload; }
      fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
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

      if (nav && nav.responseEnd) {
        return Math.round(nav.responseEnd);
      }

      var t = performance.timing;

      if (t && t.responseEnd && t.navigationStart) {
        return Math.round(t.responseEnd - t.navigationStart);
      }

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
        : String(Date.now()) + "-" +
          Math.random().toString(16).slice(2, 10);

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

      if (!seen) {
        localStorage.setItem(key, "1");
      }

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

    if (extra && extra.target) {
      payload.target = String(extra.target).slice(0, 300);
    }

    if (extra && typeof extra.loadMs === "number") {
      payload.loadMs = extra.loadMs;
    }

    if (extra && typeof extra.maxScroll === "number") {
      payload.maxScroll = extra.maxScroll;
    }

    /* Only ever added when true, so ordinary payloads stay unchanged. */
    if (extra && extra.instantComplete === true) {
      payload.instantComplete = true;
    }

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

  var RETAILER =
    /amazon\.|takealot\.|exclusivebooks\.|loot\.co\.za|bookdepository\.|kobo\.|barnesandnoble\./;

  function isBookLink(href, url) {
    if (RETAILER.test(href)) return true;
    if (!isInternal(url)) return false;

    var pathname = url.pathname;

    return pathname === "/books" ||
      pathname === "/books/" ||
      pathname.indexOf("/books/") === 0;
  }

  /* Page view tracking.
     On article and note pages the page view is deferred by up to
     INSTANT_SCROLL_MS so it can carry the behavioural verdict. Every other page
     sends immediately, because no engagement tracking runs there. */

  var pageViewSent = false;

  function sendPageView() {
    if (pageViewSent) return;
    pageViewSent = true;

    send(base("page_view", {
      loadMs: loadMs(),
      instantComplete: instantComplete
    }));
  }

  /* Book clicks and outbound links. */

  document.addEventListener("click", function (event) {
    var link = event.target && event.target.closest
      ? event.target.closest("a[href]")
      : null;

    if (!link) return;

    /* A Share control is a sharing event, never an outbound or book click. */
    if (link.hasAttribute("data-share") || link.closest("[data-share]")) return;

    var href = link.getAttribute("href") || "";

    if (!href || href.charAt(0) === "#") return;

    if (
      href.indexOf("mailto:") === 0 ||
      href.indexOf("tel:") === 0
    ) {
      return;
    }

    var url = resolve(href);

    if (isBookLink(href, url)) {
      send(base("book_click", {
        target: href
      }));
      return;
    }

    if (url && !isInternal(url)) {
      send(base("outbound", {
        target: href
      }));
    }
  }, true);

  window.idlTrack = function (type, extra) {
    if (type !== "subscribe" && type !== "outbound") return;
    send(base(type, extra));
  };

  /* ---- Sharing events ---- */
  /* The Share control in api.js tags each destination with data-share,
     data-content-type and data-content-slug. Only those values are sent, so
     no recipient, address or message content ever leaves the browser. */
  var SHARE_PLATFORMS = { whatsapp: true, facebook: true, x: true, email: true, copy_link: true, native: true };
  var lastShare = { key: "", at: 0 };

  function recordShare(control) {
    var platform = String(control.getAttribute("data-share") || "").toLowerCase();
    if (!SHARE_PLATFORMS[platform]) return;
    var contentType = String(control.getAttribute("data-content-type") || "").toLowerCase();
    var slug = String(control.getAttribute("data-content-slug") || "");
    if (!contentType || !slug) return;

    /* One event per control per second: a double tap, or a pointer/click pair,
       cannot record the same action twice. */
    var key = contentType + "|" + slug + "|" + platform;
    var now = Date.now();
    if (key === lastShare.key && now - lastShare.at < 1000) return;
    lastShare.key = key;
    lastShare.at = now;

    send({
      type: platform === "copy_link" ? "copy_link" : "share_click",
      path: location.pathname,
      referrer: referrerOrigin(),
      session: SESSION,
      returning: RETURNING,
      contentType: contentType,
      contentSlug: slug,
      platform: platform
    });
  }

  document.addEventListener("click", function (event) {
    var control = event.target && event.target.closest ? event.target.closest("[data-share]") : null;
    if (!control) return;
    recordShare(control);
  }, true);

  /* Only track article and note pages. */

  var path = location.pathname;

  var isContentPage =
    (path.indexOf("/articles/") === 0 &&
      path !== "/articles/") ||
    (path.indexOf("/notes/") === 0 &&
      path !== "/notes/");

  if (!isContentPage) {
    sendPageView();
    return;
  }

  /* Content selectors. */

  var ARTICLE_BOX = "#api-box";
  var PARAGRAPH_SELECTOR = ".api-body p.api-text";

  /* Milestone definitions must exist before engagement starts. */

  var TIME_MILESTONES = [15, 30, 60, 120];
  var SCROLL_MILESTONES = [25, 50, 75, 90, 100];

  /* Behavioural timing. Measures how long after the page started the reader
     reached the bottom. Used only to flag suspected automation - never to
     exclude a reader on speed alone. */

  var INSTANT_SCROLL_MS = 3000;
  /* Set once, when the article body actually exists. Starting the clock at
     script execution measured the fetch, not the reading. */
  var PAGE_START = 0;
  var instantComplete = false;

  function requiresScrolling() {
    try {
      if (!root) return false;
      return root.offsetHeight > (window.innerHeight || 0) * 1.2;
    } catch (e) {
      return false;
    }
  }

  /* Close the decision window, then send the page view with its verdict. */

  setTimeout(sendPageView, INSTANT_SCROLL_MS);

  /* Reading-time state. */

  var root = null;
  var engagementStarted = false;
  var contentObserver = null;

  var activeMs = 0;
  var lastTick = null;
  var running = false;
  var maxScroll = 0;

  var sentTime = {};
  var sentScroll = {};
  var summarySent = false;

  /* Scroll events are buffered until the verdict is known, so every milestone
     from one page carries the same classification. */

  var scrollBuffer = [];
  var scrollFlushed = false;

  function flushScrollBuffer() {
    if (scrollFlushed) return;

    scrollFlushed = true;

    var items = scrollBuffer;
    scrollBuffer = [];

    items.forEach(function (item, index) {
      setTimeout(function () {
        send(base("scroll_depth", {
          target: String(item.value),
          loadMs: item.loadMs,
          instantComplete: instantComplete
        }));
      }, index * 150);
    });
  }

  function queueScroll(value, elapsedMs) {
    if (scrollFlushed) {
      send(base("scroll_depth", {
        target: String(value),
        loadMs: elapsedMs,
        instantComplete: instantComplete
      }));
      return;
    }

    scrollBuffer.push({
      value: value,
      loadMs: elapsedMs
    });
  }

  setTimeout(flushScrollBuffer, INSTANT_SCROLL_MS);

  /* Find the rendered article or note. */

  function contentRoot() {
    var box = document.querySelector(ARTICLE_BOX);

    if (
      box &&
      box.querySelectorAll(PARAGRAPH_SELECTOR).length > 0
    ) {
      return box;
    }

    var body = document.querySelector(".api-body");

    if (
      body &&
      body.querySelectorAll("p.api-text").length > 0
    ) {
      return body;
    }

    return null;
  }

  /* Start and stop the active reading timer. */

  function startTimer() {
    if (!engagementStarted) return;
    if (document.visibilityState !== "visible") return;
    if (running) return;

    running = true;
    lastTick = Date.now();
  }

  function stopTimer() {
    if (!running || lastTick === null) return;

    var elapsed = Date.now() - lastTick;

    if (elapsed > 0) {
      activeMs += elapsed;
    }

    running = false;
    lastTick = null;
  }

  /* Return accumulated time including the current running interval. */

  function currentActiveMs() {
    var elapsed = activeMs;

    if (running && lastTick !== null) {
      var currentInterval = Date.now() - lastTick;

      if (currentInterval > 0) {
        elapsed += currentInterval;
      }
    }

    return elapsed;
  }

  /* Calculate the percentage of article content viewed. */

  function scrollPct() {
    try {
      if (!root) return 0;

      var rect = root.getBoundingClientRect();

      var top = rect.top +
        (window.pageYOffset ||
          document.documentElement.scrollTop ||
          0);

      var height = root.offsetHeight;

      if (!height) return 0;

      var viewportBottom =
        (window.pageYOffset || 0) +
        (window.innerHeight || 0);

      var seen = viewportBottom - top;

      return Math.max(
        0,
        Math.min(100, Math.round((seen / height) * 100))
      );
    } catch (e) {
      return 0;
    }
  }

  /* Check reading-time and scroll milestones. */

  function checkMilestones() {
    if (!engagementStarted) return;

    /* Self-heal: if the page is visible but the timer is not running, restart it. */
    if (!running && document.visibilityState === "visible") {
      startTimer();
    }

    /* Materialise the running interval so activeMs never lags behind. */
    if (running && lastTick !== null) {
      var delta = Date.now() - lastTick;

      if (delta > 0) {
        activeMs += delta;
        lastTick = Date.now();
      }
    }

    var elapsedMs = activeMs;
    var seconds = Math.floor(elapsedMs / 1000);

    var pendingTime = [];

    for (var i = 0; i < TIME_MILESTONES.length; i++) {
      var m = TIME_MILESTONES[i];

      if (seconds >= m && !sentTime[m]) {
        sentTime[m] = true;
        pendingTime.push(m);
      }
    }

    var pct = scrollPct();

    if (pct > maxScroll) {
      maxScroll = pct;
    }

    var pendingScroll = [];

    for (var j = 0; j < SCROLL_MILESTONES.length; j++) {
      var s = SCROLL_MILESTONES[j];

      if (maxScroll >= s && !sentScroll[s]) {
        sentScroll[s] = true;
        pendingScroll.push(s);

        /* The bottom was reached. Decide once, here. */
        if (s >= 100) {
          instantComplete = requiresScrolling() &&
            (Date.now() - PAGE_START) < INSTANT_SCROLL_MS;
        }
      }
    }

    /*
     * Stagger milestone requests by 150 ms.
     * Reading-time events go straight out; scroll events are buffered so they
     * all carry the same verdict as the 100% milestone.
     */

    pendingTime.forEach(function (value, index) {
      setTimeout(function () {
        send(base("read_time", {
          target: String(value),
          loadMs: elapsedMs,
          instantComplete: instantComplete
        }));
      }, index * 150);
    });

    pendingScroll.forEach(function (value) {
      queueScroll(value, elapsedMs);
    });

    /* Decided early: send the buffered milestones now, with the verdict. */
    if (instantComplete) {
      flushScrollBuffer();
    }
  }

  /* Send the final reading summary once. */

  function flushSummary() {
    if (summarySent || !engagementStarted) return;

    summarySent = true;

    var payload = base("read_summary", {
      loadMs: currentActiveMs(),
      maxScroll: maxScroll,
      instantComplete: instantComplete
    });

    if (maxScroll >= 100) {
      payload.target = "end";
    }

    send(payload);
  }

  /* Begin tracking only after article text has rendered. */

  function beginEngagement() {
    if (engagementStarted) return true;

    root = contentRoot();

    if (!root) return false;

    if (!PAGE_START) PAGE_START = Date.now();

    engagementStarted = true;

    if (document.visibilityState === "visible") {
      startTimer();
    }

    checkMilestones();

    if (contentObserver) {
      contentObserver.disconnect();
      contentObserver = null;
    }

    return true;
  }

  /* Watch for content rendered asynchronously. */

  function watchContent() {
    if (beginEngagement()) return;

    if (!window.MutationObserver || !document.body) return;

    contentObserver = new MutationObserver(function () {
      beginEngagement();
    });

    contentObserver.observe(
      document.getElementById("api-box") || document.body,
      {
        childList: true,
        subtree: true
      }
    );
  }

  /* Pause and resume reading time when visibility changes. */

  document.addEventListener("visibilitychange", function () {
    if (!engagementStarted) return;

    if (document.visibilityState === "visible") {
      startTimer();
    } else {
      stopTimer();
      checkMilestones();
    }
  });

  /* Finalize reading when the page is being left. */

  window.addEventListener("pagehide", function () {
    if (contentObserver) {
      contentObserver.disconnect();
      contentObserver = null;
    }

    stopTimer();

    var finalPct = scrollPct();

    if (finalPct > maxScroll) {
      maxScroll = finalPct;
    }

    /* Remaining milestones first, so a late 100% sets instantComplete
       before the summary is sent. */

    checkMilestones();

    flushSummary();

    /* Send anything still buffered, then the page view, carrying the verdict
       the final check may just have set. */

    flushScrollBuffer();

    sendPageView();
  });

  /* Track scrolling while the timer is running. */

  window.addEventListener("scroll", function () {
    if (running) {
      checkMilestones();
    }
  }, {
    passive: true
  });

  /* Check milestones every five seconds while reading. */

  var milestoneInterval = setInterval(function () {
    if (running) {
      checkMilestones();
    }
  }, 5000);

  /* Start content detection only after all state is initialized. */

  watchContent();

})();
