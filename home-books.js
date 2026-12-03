(function () {
  "use strict";
  var API = "https://api.idluminescent.co.za";

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[character];
    });
  }

  function safeUrl(value) {
    try {
      var url = new URL(String(value || ""), window.location.origin);
      return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
    } catch (error) { return ""; }
  }

  function slugFor(book) {
    var slug = String(book.slug || "").trim();
    if (slug) return "/books/" + encodeURIComponent(slug) + "/";
    var title = String(book.title || "").toLowerCase().trim();
    return title ? "/books/" + title.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "/" : "/books/";
  }

  function firstBuyLink(book) {
    var links = Array.isArray(book.links) ? book.links : [];
    for (var i = 0; i < links.length; i++) {
      var url = safeUrl(links[i].url);
      if (url) return { url: url, label: links[i].retailer || links[i].format || "Buy now" };
    }
    return null;
  }

  function coverImage(book, eager) {
    var url = safeUrl(book.cover_image);
    if (!url) return '<span class="ct">' + esc(book.title || "") + '</span>';
    return '<img class="real" src="' + esc(url) + '" alt="Cover of ' + esc(book.title || "") + '"' +
      (eager ? ' fetchpriority="high"' : ' loading="lazy"') + '>';
  }

  function renderHero(featured) {
    var box = document.querySelector("main.feed > section.feature");
    if (!box || !featured) return;
    var href = slugFor(featured);
    var buy = firstBuyLink(featured);

    box.innerHTML =
      '<div><a class="cover g4" href="' + esc(href) + '" aria-label="' + esc(featured.title || "Featured book") + '">' +
      coverImage(featured, true) + '</a></div>' +
      '<div><p class="kicker">Featured book</p>' +
      '<h2>' + esc(featured.title || "") + '</h2>' +
      (featured.subtitle ? '<p class="sub">' + esc(featured.subtitle) + '</p>' : '') +
      '<p class="blurb">' + esc(featured.description || "") + '</p>' +
      '<div class="cta-row">' +
      '<a class="btn btn-sun" href="' + esc(href) + '">Explore the book</a>' +
      (buy ? '<a class="btn btn-line" href="' + esc(buy.url) + '" target="_blank" rel="noopener noreferrer">' + esc(buy.label) + '</a>' : '') +
      '</div></div>';
  }

  function renderRemaining(items, featured) {
    var section = document.getElementById("more-books");
    if (!section) return;
    var grid = section.querySelector(".grid");
    if (!grid) return;

    var remaining = items.filter(function (book) {
      return featured !== book && Number(book.is_featured) !== 1;
    });
    if (!remaining.length) return;

    grid.innerHTML = remaining.slice(0, 8).map(function (book, index) {
      var href = slugFor(book);
      return '<article class="book">' +
        '<a class="cover g' + (index % 8) + '" href="' + esc(href) + '" aria-label="' + esc(book.title || "Book") + '">' +
        coverImage(book, false) + '</a>' +
        '<h3><a href="' + esc(href) + '" style="text-decoration:none">' + esc(book.title || "") + '</a></h3>' +
        (book.subtitle ? '<p class="sub">' + esc(book.subtitle) + '</p>' : '') +
        '<p class="fmt">Read or listen</p></article>';
    }).join("");
  }

  fetch(API + "/api/public/books", { headers: { Accept: "application/json" }, credentials: "omit" })
    .then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    })
    .then(function (data) {
      var items = data && Array.isArray(data.items) ? data.items : [];
      if (!items.length) return;
      var featured = items.find(function (book) { return Number(book.is_featured) === 1; }) || null;
      renderHero(featured);
      renderRemaining(items, featured);
    })
    .catch(function (error) { console.warn("Could not refresh the homepage books:", error); });
})();
