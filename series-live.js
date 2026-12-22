/* Series pages follow the dashboard.
   Books come from the public books API, filtered to the series this page
   belongs to. The hardcoded cards already in the page are left in place as
   the fallback if the API is unavailable. */
(function () {
  "use strict";

  var API = "https://api.idluminescent.co.za/api/public/books";

  /* Same identifiers books-live.js uses, so a book can only ever belong
     to one series. */
  var FORMAT_KEY = {
    1: "a-worn-heart",
    2: "the-relational-heart",
    3: "a-loving-heart",
    4: "the-ungrounded-heart",
    5: "the-call",
    6: "our-identity",
    7: "identity-attacking-weapons",
    8: "character-assassination",
    9: "afflictions-of-the-heart",
    10: "the-resilient-heart",
    11: "divine-by-nature",
    12: "the-wanting-within",
    13: "the-heart-that-watched-the-door"
  };
  var SERIES = { 12: "Inner Landscape", 13: "Novel" };

  /* Page slug -> series name. */
  var PAGES = {
    "self-aware-soul": "Self-Aware Soul",
    "inner-landscape": "Inner Landscape"
  };

  function slug(title) {
    return String(title || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  function keyOf(book) {
    return FORMAT_KEY[book.id] || slug(book.title);
  }

  function seriesOf(book) {
    if (SERIES[book.id]) return SERIES[book.id];
    if (FORMAT_KEY[book.id]) return "Self-Aware Soul";
    return "";
  }

  function staticCover(book) {
    var key = keyOf(book);
    if (key === "the-call-to-existence") key = "the-call";
    return key ? "/covers/" + key + ".jpg" : "";
  }

  function coverSrc(book) {
    var direct = book.cover_image || book.cover_url || "";
    if (direct) return direct;
    return staticCover(book);
  }

  function pageKey() {
    var parts = location.pathname.replace(/\/+$/, "").split("/");
    var i = parts.indexOf("series");
    return i !== -1 && parts[i + 1] ? decodeURIComponent(parts[i + 1]) : "";
  }

  function findGrid() {
    var named = document.getElementById("seriesGrid");
    if (named) return named;
    var grids = document.querySelectorAll(".grid");
    for (var i = 0; i < grids.length; i++) {
      if (grids[i].querySelector("article.book")) return grids[i];
    }
    return null;
  }

  /* Remember the order and cover class the page already uses. */
  function readLayout(grid) {
    var layout = [];
    var nodes = grid.querySelectorAll("article.book a.cover");
    for (var i = 0; i < nodes.length; i++) {
      var m = /\/books\/([^\/]+)\/?$/.exec(nodes[i].getAttribute("href") || "");
      if (!m) continue;
      var cm = /(?:^|\s)(g\d+)(?:\s|$)/.exec(nodes[i].className || "");
      layout.push({ key: m[1], cls: cm ? cm[1] : "" });
    }
    return layout;
  }

  function card(book, index, seriesName, cls) {
    var href = "/books/" + keyOf(book) + "/";
    var article = document.createElement("article");
    article.className = "book";

    var link = document.createElement("a");
    link.className = "cover " + (cls || "g" + (index % 8));
    link.href = href;
    link.setAttribute("aria-label", book.title || "Book");

    var src = coverSrc(book);
    if (src) {
      var img = document.createElement("img");
      img.className = "real";
      img.src = src;
      img.alt = "Cover of " + (book.title || "book");
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      var triedStatic = false;
      img.onerror = function () {
        var fallback = staticCover(book);
        if (!triedStatic && fallback && this.getAttribute("src") !== fallback) {
          triedStatic = true;
          this.onerror = function () { this.remove(); };
          this.src = fallback;
          return;
        }
        this.remove();
      };
      link.appendChild(img);
    }

    var ring = document.createElement("div");
    ring.className = "ring";
    ring.appendChild(document.createElement("i"));
    link.appendChild(ring);

    var titleWrap = document.createElement("div");
    var ct = document.createElement("div");
    ct.className = "ct";
    ct.textContent = book.title || "";
    titleWrap.appendChild(ct);
    link.appendChild(titleWrap);

    var cb = document.createElement("div");
    cb.className = "cb";
    cb.textContent = "KC Chikolwa";
    link.appendChild(cb);

    article.appendChild(link);

    var fmt = document.createElement("p");
    fmt.className = "fmt";
    fmt.textContent = seriesName;
    article.appendChild(fmt);

    var h3 = document.createElement("h3");
    var a = document.createElement("a");
    a.href = href;
    a.style.textDecoration = "none";
    a.textContent = book.title || "";
    h3.appendChild(a);
    article.appendChild(h3);

    var open = document.createElement("a");
    open.className = "btn btn-ink btn-sm btn-block";
    open.href = href;
    open.textContent = "Open \u2192";
    article.appendChild(open);

    return article;
  }

  function run() {
    var grid = findGrid();
    if (!grid) return;
    var name = PAGES[pageKey()];
    if (!name) return;

    var layout = readLayout(grid);

    fetch(API, { headers: { Accept: "application/json" } })
      .then(function (response) {
        if (!response.ok) throw new Error("no");
        return response.json();
      })
      .then(function (data) {
        var books = (data && data.items) || [];
        var mine = books.filter(function (book) {
          return book && seriesOf(book) === name;
        });
        if (!mine.length) return;

        mine.sort(function (a, b) {
          var ia = -1, ib = -1, i;
          for (i = 0; i < layout.length; i++) {
            if (layout[i].key === keyOf(a)) ia = i;
            if (layout[i].key === keyOf(b)) ib = i;
          }
          if (ia === -1) ia = layout.length + Number(a.id);
          if (ib === -1) ib = layout.length + Number(b.id);
          return ia - ib;
        });

        grid.textContent = "";
        mine.forEach(function (book, index) {
          var cls = "";
          for (var i = 0; i < layout.length; i++) {
            if (layout[i].key === keyOf(book)) { cls = layout[i].cls; break; }
          }
          grid.appendChild(card(book, index, name, cls));
        });
      })
      .catch(function () { /* keep the hardcoded cards */ });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run);
  } else {
    run();
  }
})();
