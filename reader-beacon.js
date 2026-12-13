/* ID Luminescent — first-party reader beacon.
 *
 * Repository path: reader-beacon.js  (repository root)
 * Served at:      https://idluminescent.co.za/reader-beacon.js
 * Injected on every HTML page by functions/_middleware.js.
 *
 * Sends to https://api.idluminescent.co.za/api/events:
 *   page_view   on load   — path, referrer origin, load time
 *   book_click  on click  — internal /books/ links and retailer links
 *   outbound    on click  — any other external link
 *   subscribe   on demand — call window.idlTrack("subscribe") after success
 *
 * Identity model — no persistent server-side visitor identifier exists:
 *   - The server derives a daily-rotating hash from IP + user agent. It changes
 *     every UTC day and cannot link a reader across days.
 *   - sessionStorage holds a random UUID that expires with the browser tab. It
 *     is used only to order events within one visit.
 *   - localStorage holds a single boolean: has this browser visited before.
 *     That boolean is sent as returning: true|false. No identifier is sent.
 *   - The referrer is reduced to its origin, so no search query, path or token
 *     from the referring page ever leaves the browser.
 *   - Honours Do Not Track.
 */
(function () {
  var ENDPOINT = "https://api.idluminescent.co.za/api/events";
  var HOST = location.hostname;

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

  function loadMs() {
    try {
      var nav = performance.getEntriesByType("navigation")[0];
      return nav && nav.duration ? Math.round(nav.duration) : 0;
    } catch (e) {
      return 0;
    }
  }

  /* Session UUID — sessionStorage only. Expires with the tab. */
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

  /* Returning flag — localStorage boolean only. Read before setting. */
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

  send(base("page_view", { loadMs: loadMs() }));

  /* Book interest: internal /books/ links and external retailer links. */
  var RETAILER = /amazon\.|takealot\.|exclusivebooks\.|loot\.co\.za|bookdepository\.|kobo\.|barnesandnoble\./;

  document.addEventListener("click", function (event) {
    var link = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (!link) return;
    var href = link.getAttribute("href") || "";
    if (!href || href.charAt(0) === "#") return;
    if (href.indexOf("mailto:") === 0 || href.indexOf("tel:") === 0) return;

    /* Book links take precedence so a retailer link is never counted twice. */
    if (href.indexOf("/books/") === 0 || RETAILER.test(href)) {
      send(base("book_click", { target: href }));
      return;
    }

    /* Outbound: any other link leaving this host. */
    try {
      var url = new URL(href, location.href);
      if (url.hostname && url.hostname !== HOST && url.hostname !== "www." + HOST) {
        send(base("outbound", { target: href }));
      }
    } catch (e) { /* ignore unparseable hrefs */ }
  }, true);

  /* Called by the newsletter page after a successful subscription, e.g.
   *   if (window.idlTrack) window.idlTrack("subscribe");
   * Only subscribe and outbound are accepted here, so this cannot be used to
   * forge page views or book clicks. */
  window.idlTrack = function (type, extra) {
    if (type !== "subscribe" && type !== "outbound") return;
    send(base(type, extra));
  };
})();
