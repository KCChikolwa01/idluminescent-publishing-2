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
      var parsed = new URL(String(value || ""), window.location.origin);
      return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : "";
    } catch (error) {
      return "";
    }
  }

  function links(book) {
    return (Array.isArray(book.links) ? book.links : []).map(function (link) {
      var url = safeUrl(link && link.url);
      if (!url) return "";
      var label = link.retailer || link.format || "Buy";
      return '<a class="book-buy-link" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + "</a>";
    }).join("");
  }

  function cover(book, eager) {
    var url = safeUrl(book.cover_image);
    return url ? '<img src="' + esc(url) + '" alt="Cover of ' + esc(book.title || "book") + '"' +
      (eager ? ' fetchpriority="high"' : ' loading="lazy"') + '>' : "";
  }

  function loadBooks() {
    var hero = document.getElementById("featuredBook");
    var grid = document.getElementById("bookGrid");
    if (!hero || !grid) return;

    fetch(API + "/api/public/books", { headers: { Accept: "application/json" }, credentials: "omit" })
      .then(function (response) {
        if (!response.ok) throw new Error("Books API returned " + response.status);
        return response.json();
      })
      .then(function (data) {
        var items = data && Array.isArray(data.items) ? data.items : [];
        if (!items.length) return; // Keep existing static catalogue as a fallback.

        var featured = items.find(function (book) { return Number(book.is_featured) === 1; });
        if (featured) {
          hero.innerHTML = '<div class="featured-card">' + cover(featured, true) + '<div>' +
            '<p class="eyebrow">Featured book</p><h2>' + esc(featured.title || "") + '</h2>' +
            (featured.subtitle ? '<p class="book-subtitle">' + esc(featured.subtitle) + '</p>' : "") +
            (featured.description ? '<p class="book-description">' + esc(featured.description) + '</p>' : "") +
            '<div class="book-buy-links">' + links(featured) + '</div></div></div>';
          hero.hidden = false;
        } else {
          hero.hidden = true;
          hero.textContent = "";
        }

        grid.innerHTML = items.map(function (book) {
          return '<article class="book-card">' + cover(book, false) +
            '<h3>' + esc(book.title || "") + '</h3>' +
            (book.subtitle ? '<p class="book-subtitle">' + esc(book.subtitle) + '</p>' : "") +
            (book.description ? '<p class="book-description">' + esc(book.description) + '</p>' : "") +
            '<div class="book-buy-links">' + links(book) + '</div></article>';
        }).join("");

        document.body.classList.add("api-books-loaded");
      })
      .catch(function (error) {
        var status = grid.querySelector(".api-status");
        if (status) status.textContent = "The live catalogue is unavailable. Showing the saved book list instead.";
        console.warn("Could not load live books catalogue:", error);
      });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", loadBooks);
  else loadBooks();
})();
