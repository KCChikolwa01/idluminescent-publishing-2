/* ID Luminescent - first-party reader beacon.
 *
 * Repository path: reader-beacon.js  (repository root)
 * Served at:      https://idluminescent.co.za/reader-beacon.js
 * Injected on every HTML page by functions/_middleware.js.
 *
 * Sends to https://api.idluminescent.co.za/api/events:
 *   page_view   on load   - path, referrer origin, document response time
 *   book_click  on click  - internal /books/ links and retailer links
 *   outbound    on click  - any other link leaving the site
 *   subscribe   on demand - window.idlTrack("subscribe")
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
     Falls back to the legacy performance.timing entry, which is still populated
     in browsers that expose no navigation entry through getEntriesByType. */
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
})();
