/**
 * ID Luminescent Publishing — site search
 * ------------------------------------------------------------------
 * Self-contained: injects its own styles, the nav search trigger and
 * the search panel. It does not touch Lumine AI, the existing nav
 * items, or any other script on the page.
 *
 * Add to every page, once, just before </body>:
 *   <script src="/search.js" defer></script>
 *
 * Talks to the existing Worker: GET /api/public/search?q=...
 */
(function () {
  "use strict";

  var API = "https://api.idluminescent.co.za/api/public/search";
  var DEBOUNCE = 220;
  var MIN_CHARS = 2;
  var LIMIT = 20;

  var ICON =
    '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">' +
    '<circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"></circle>' +
    '<line x1="16.5" y1="16.5" x2="21" y2="21" stroke="currentColor" stroke-width="2" stroke-linecap="round"></line>' +
    "</svg>";

  var CSS = [
    ":root{--ilp-cream:#f6f1e6;--ilp-ink:#2b2622;--ilp-brown:#80643e;--ilp-soft:#6b5e4e;--ilp-line:#e4dccd;--ilp-paper:#fffdf8}",
    ".ilp-search-trigger{display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;padding:0;border:1px solid transparent;border-radius:999px;background:transparent;color:inherit;cursor:pointer;line-height:1}",
    ".ilp-search-trigger:hover,.ilp-search-trigger:focus-visible{border-color:var(--ilp-line);background:rgba(128,100,62,.08);outline:none}",
    ".ilp-search-trigger:focus-visible{box-shadow:0 0 0 3px rgba(128,100,62,.28)}",
    ".ilp-search-trigger--mobile{display:none}",
    "@media(max-width:820px){.nav .ilp-search-trigger{display:none}.ilp-search-trigger--mobile{display:inline-flex;margin-left:8px}}",
    ".ilp-search-backdrop{position:fixed;inset:0;background:rgba(43,38,34,.46);z-index:9998;opacity:0;transition:opacity .18s ease}",
    ".ilp-search-backdrop.is-open{opacity:1}",
    ".ilp-search-panel{position:fixed;z-index:9999;left:50%;top:76px;transform:translate(-50%,-8px);width:min(720px,calc(100% - 32px));max-height:calc(100vh - 120px);display:flex;flex-direction:column;background:var(--ilp-cream);color:var(--ilp-ink);border:1px solid var(--ilp-line);border-radius:16px;box-shadow:0 24px 60px rgba(43,38,34,.28);opacity:0;pointer-events:none;transition:opacity .18s ease,transform .18s ease;font-family:Inter,Arial,sans-serif}",
    ".ilp-search-panel.is-open{opacity:1;transform:translate(-50%,0);pointer-events:auto}",
    ".ilp-search-inner{display:flex;flex-direction:column;min-height:0;padding:18px 18px 8px}",
    ".ilp-search-form{display:flex;align-items:center;gap:10px;border-bottom:1px solid var(--ilp-line);padding-bottom:12px;color:var(--ilp-brown)}",
    ".ilp-search-input{flex:1 1 auto;min-width:0;border:0;background:transparent;color:var(--ilp-ink);font:600 17px/1.4 Inter,Arial,sans-serif;padding:6px 0}",
    ".ilp-search-input:focus{outline:none}",
    ".ilp-search-input::placeholder{color:#9a8f80;font-weight:500}",
    ".ilp-search-input::-webkit-search-cancel-button{display:none}",
    ".ilp-search-btn{border:0;background:transparent;color:var(--ilp-soft);cursor:pointer;font:700 13px/1 Inter,Arial,sans-serif;padding:8px 10px;border-radius:8px}",
    ".ilp-search-btn:hover,.ilp-search-btn:focus-visible{background:rgba(128,100,62,.1);color:var(--ilp-ink);outline:none}",
    ".ilp-search-btn:focus-visible{box-shadow:0 0 0 3px rgba(128,100,62,.28)}",
    ".ilp-search-clear{font-size:20px;line-height:1;padding:4px 9px}",
    ".ilp-search-status{margin:12px 2px 6px;font-size:13px;color:var(--ilp-soft);min-height:18px}",
    ".ilp-search-results{list-style:none;margin:0;padding:0 2px 12px;overflow-y:auto;-webkit-overflow-scrolling:touch}",
    ".ilp-search-result{border-radius:12px}",
    ".ilp-search-result + .ilp-search-result{margin-top:2px}",
    ".ilp-search-link{display:block;padding:12px 12px;text-decoration:none;color:inherit;border-radius:12px;border:1px solid transparent}",
    ".ilp-search-link:hover,.ilp-search-link:focus-visible{background:var(--ilp-paper);border-color:var(--ilp-line);outline:none}",
    ".ilp-search-result.is-active .ilp-search-link{background:var(--ilp-paper);border-color:var(--ilp-brown)}",
    ".ilp-search-kicker{display:flex;align-items:center;gap:8px;margin:0 0 4px;font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:800;color:var(--ilp-brown)}",
    ".ilp-search-kicker .ilp-dot{width:4px;height:4px;border-radius:50%;background:var(--ilp-line)}",
    ".ilp-search-kicker .ilp-meta{letter-spacing:.04em;text-transform:none;font-weight:600;color:var(--ilp-soft)}",
    ".ilp-search-title{margin:0 0 4px;font:600 19px/1.3 'Source Serif 4',Georgia,serif;color:var(--ilp-ink)}",
    ".ilp-search-excerpt{margin:0;font-size:14px;line-height:1.55;color:var(--ilp-soft)}",
    ".ilp-search-excerpt mark{background:#f3e6b4;color:var(--ilp-ink);padding:0 1px;border-radius:2px}",
    ".ilp-search-empty{margin:6px 2px 18px;font-size:14px;line-height:1.6;color:var(--ilp-soft)}",
    ".ilp-search-empty strong{color:var(--ilp-ink)}",
    ".ilp-search-hint{margin:0 2px 16px;font-size:13px;color:var(--ilp-soft)}",
    "@media(max-width:820px){.ilp-search-panel{left:0;top:0;transform:none;width:100%;max-height:100vh;height:100vh;border-radius:0;border:0}.ilp-search-panel.is-open{transform:none}.ilp-search-inner{padding:16px 16px 4px}.ilp-search-title{font-size:18px}}",
    "@media(prefers-reduced-motion:reduce){.ilp-search-panel,.ilp-search-backdrop{transition:none}}"
  ].join("\n");

  function el(tag, attrs, html) {
    var node = document.createElement(tag);
    if (attrs) for (var k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) node.setAttribute(k, attrs[k]);
    if (html !== undefined) node.innerHTML = html;
    return node;
  }

  function escapeHtml(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function highlight(text, terms) {
    var safe = escapeHtml(text);
    if (!terms || !terms.length) return safe;
    var pattern = terms
      .filter(function (t) { return t.length > 1; })
      .map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); })
      .join("|");
    if (!pattern) return safe;
    try {
      return safe.replace(new RegExp("(" + pattern + ")", "gi"), "<mark>$1</mark>");
    } catch (e) {
      return safe;
    }
  }

  function terms(raw) {
    return String(raw || "").toLowerCase().split(/\s+/).filter(function (t) { return t.length > 1; });
  }

  function build() {
    if (document.getElementById("ilpSearchPanel")) return;

    document.head.appendChild(el("style", { id: "ilpSearchStyle" }, CSS));

    var triggerHtml = ICON;
    var desktop = el("button", {
      type: "button",
      class: "ilp-search-trigger",
      "aria-label": "Search publications",
      "aria-expanded": "false",
      "aria-controls": "ilpSearchPanel",
      title: "Search"
    }, triggerHtml);

    var nav = document.querySelector(".nav");
    if (nav) nav.appendChild(desktop);

    var mobile = el("button", {
      type: "button",
      class: "ilp-search-trigger ilp-search-trigger--mobile",
      "aria-label": "Search publications",
      "aria-expanded": "false",
      "aria-controls": "ilpSearchPanel",
      title: "Search"
    }, triggerHtml);
    var menuBtn = document.querySelector(".menu-btn");
    if (menuBtn && menuBtn.parentNode) menuBtn.parentNode.insertBefore(mobile, menuBtn.nextSibling);
    else if (nav) nav.appendChild(mobile);

    var backdrop = el("div", { class: "ilp-search-backdrop", hidden: "" });

    var panel = el("div", {
      class: "ilp-search-panel",
      id: "ilpSearchPanel",
      role: "dialog",
      "aria-modal": "true",
      "aria-label": "Search publications"
    });

    panel.innerHTML =
      '<div class="ilp-search-inner">' +
      '<form class="ilp-search-form" role="search" novalidate>' +
      ICON +
      '<input class="ilp-search-input" id="ilpSearchInput" type="search" name="q" placeholder="Search books, articles, notes, newsletters" aria-label="Search books, articles, notes and newsletters" autocomplete="off" autocapitalize="off" spellcheck="false" aria-controls="ilpSearchResults" aria-describedby="ilpSearchStatus">' +
      '<button class="ilp-search-btn ilp-search-clear" type="button" aria-label="Clear search" hidden>&times;</button>' +
      '<button class="ilp-search-btn ilp-search-close" type="button" aria-label="Close search">Close</button>' +
      "</form>" +
      '<p class="ilp-search-status" id="ilpSearchStatus" role="status" aria-live="polite"></p>' +
      '<ul class="ilp-search-results" id="ilpSearchResults" role="listbox" aria-label="Search results"></ul>' +
      "</div>";

    document.body.appendChild(backdrop);
    document.body.appendChild(panel);

    var input = panel.querySelector("#ilpSearchInput");
    var status = panel.querySelector("#ilpSearchStatus");
    var list = panel.querySelector("#ilpSearchResults");
    var clearBtn = panel.querySelector(".ilp-search-clear");
    var closeBtn = panel.querySelector(".ilp-search-close");
    var form = panel.querySelector(".ilp-search-form");

    var timer = null;
    var controller = null;
    var activeIndex = -1;
    var lastFocus = null;
    var currentQuery = "";

    function setStatus(text) {
      status.textContent = text || "";
    }

    function setExpanded(value) {
      desktop.setAttribute("aria-expanded", value);
      mobile.setAttribute("aria-expanded", value);
    }

    function open() {
      lastFocus = document.activeElement;
      backdrop.hidden = false;
      panel.classList.add("is-open");
      requestAnimationFrame(function () { backdrop.classList.add("is-open"); });
      setExpanded("true");
      input.focus();
      input.select();
    }

    function close() {
      panel.classList.remove("is-open");
      backdrop.classList.remove("is-open");
      setExpanded("false");
      window.setTimeout(function () { backdrop.hidden = true; }, 180);
      if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
    }

    function reset() {
      input.value = "";
      currentQuery = "";
      list.innerHTML = "";
      activeIndex = -1;
      clearBtn.hidden = true;
      setStatus("");
      input.focus();
    }

    function renderHint() {
      list.innerHTML = "";
      activeIndex = -1;
      var hint = el("li", { class: "ilp-search-hint" },
        "Search across books, series, articles, notes and newsletters.");
      list.appendChild(hint);
    }

    function renderMessage(html) {
      list.innerHTML = "";
      activeIndex = -1;
      list.appendChild(el("li", { class: "ilp-search-empty" }, html));
    }

    function renderResults(payload, query) {
      var results = (payload && payload.results) || [];
      var words = terms(query);
      list.innerHTML = "";
      activeIndex = -1;

      if (!results.length) {
        renderMessage(
          "No results for <strong>&ldquo;" + escapeHtml(query) + "&rdquo;</strong>.<br>" +
          "Try a shorter word, a different spelling, or browse " +
          '<a href="/books/">books</a>, <a href="/articles/">articles</a>, ' +
          '<a href="/notes/">notes</a> or <a href="/newsletter/">newsletters</a>.'
        );
        setStatus("No results found.");
        return;
      }

      setStatus(results.length + (results.length === 1 ? " result" : " results") +
        (payload.total && payload.total > results.length ? " of " + payload.total : ""));

      results.forEach(function (item, index) {
        var li = el("li", {
          class: "ilp-search-result",
          role: "option",
          id: "ilpSearchOption" + index,
          "aria-selected": "false"
        });
        var link = el("a", {
          class: "ilp-search-link",
          href: item.url,
          tabindex: "-1"
        });
        var kicker = '<p class="ilp-search-kicker"><span>' + escapeHtml(item.category || "") + "</span>";
        if (item.meta) kicker += '<span class="ilp-dot"></span><span class="ilp-meta">' + escapeHtml(item.meta) + "</span>";
        kicker += "</p>";
        link.innerHTML =
          kicker +
          '<p class="ilp-search-title">' + highlight(item.title, words) + "</p>" +
          (item.excerpt ? '<p class="ilp-search-excerpt">' + highlight(item.excerpt, words) + "</p>" : "");
        li.appendChild(link);
        list.appendChild(li);
      });
    }

    function setActive(index) {
      var options = list.querySelectorAll(".ilp-search-result");
      if (!options.length) return;
      if (index < 0) index = options.length - 1;
      if (index >= options.length) index = 0;
      for (var i = 0; i < options.length; i++) {
        options[i].classList.remove("is-active");
        options[i].setAttribute("aria-selected", "false");
      }
      activeIndex = index;
      var active = options[activeIndex];
      active.classList.add("is-active");
      active.setAttribute("aria-selected", "true");
      input.setAttribute("aria-activedescendant", active.id);
      if (active.scrollIntoView) active.scrollIntoView({ block: "nearest" });
    }

    function runSearch(query) {
      currentQuery = query;
      if (controller) controller.abort();
      controller = new AbortController();
      var signal = controller.signal;

      setStatus("Searching\u2026");
      list.setAttribute("aria-busy", "true");

      fetch(API + "?q=" + encodeURIComponent(query) + "&limit=" + LIMIT, {
        signal: signal,
        headers: { Accept: "application/json" }
      })
        .then(function (response) {
          if (!response.ok) throw new Error("HTTP " + response.status);
          return response.json();
        })
        .then(function (payload) {
          list.removeAttribute("aria-busy");
          if (query !== currentQuery) return;
          renderResults(payload, query);
        })
        .catch(function (error) {
          if (error && error.name === "AbortError") return;
          list.removeAttribute("aria-busy");
          if (query !== currentQuery) return;
          renderMessage("Search is unavailable right now. Please try again in a moment.");
          setStatus("Search error.");
        });
    }

    function schedule() {
      var query = input.value.trim();
      clearBtn.hidden = !query;
      if (timer) window.clearTimeout(timer);
      if (query.length < MIN_CHARS) {
        if (controller) controller.abort();
        setStatus("");
        renderHint();
        return;
      }
      timer = window.setTimeout(function () { runSearch(query); }, DEBOUNCE);
    }

    input.addEventListener("input", schedule);

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var query = input.value.trim();
      if (query.length < MIN_CHARS) return;
      var options = list.querySelectorAll(".ilp-search-result");
      if (activeIndex > -1 && options[activeIndex]) {
        window.location.href = options[activeIndex].querySelector("a").getAttribute("href");
        return;
      }
      if (timer) window.clearTimeout(timer);
      runSearch(query);
    });

    input.addEventListener("keydown", function (event) {
      if (event.key === "ArrowDown") { event.preventDefault(); setActive(activeIndex + 1); }
      else if (event.key === "ArrowUp") { event.preventDefault(); setActive(activeIndex - 1); }
      else if (event.key === "Escape") { event.preventDefault(); close(); }
    });

    panel.addEventListener("keydown", function (event) {
      if (event.key === "Escape") { event.preventDefault(); close(); }
      if (event.key === "Tab") {
        var focusable = panel.querySelectorAll("input, button, a[href]");
        if (!focusable.length) return;
        var first = focusable[0];
        var last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    });

    clearBtn.addEventListener("click", reset);
    closeBtn.addEventListener("click", close);
    backdrop.addEventListener("click", close);
    desktop.addEventListener("click", open);
    mobile.addEventListener("click", open);

    renderHint();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", build);
  } else {
    build();
  }
})();
