/* Dashboard books: featured panel, subtitle, and shop links.
   The printed library stays. This only updates a book the dashboard knows. */
(function () {
  var API = "https://api.idluminescent.co.za/api/public/books";

  function slug(title) {
    return String(title || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  function clip(text, max) {
    var value = String(text || "").replace(/\s+/g, " ").trim();
    if (value.length <= max) return value;
    return value.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
  }

  function addLinks(box, links) {
    (links || []).forEach(function (link) {
      if (!link || !/^https?:\/\//i.test(link.url || "")) return;
      var a = document.createElement("a");
      a.href = link.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = (link.format ? link.format + " · " : "") + (link.retailer || "Buy");
      box.appendChild(a);
    });
  }

  function showFeatured(book) {
    if (document.getElementById("featuredBook")) return;
    var library = document.getElementById("library");
    if (!library) return;
    var section = document.createElement("section");
    section.className = "shelf";
    section.id = "featuredBook";
    var wrap = document.createElement("div");
    wrap.className = "wrap";
    var panel = document.createElement("div");
    panel.className = "feature";
    if (book.cover_image) {
      var cover = document.createElement("a");
      cover.className = "cover";
      cover.href = "/books/" + slug(book.title) + "/";
      var img = document.createElement("img");
      img.src = book.cover_image;
      img.alt = "Cover of " + book.title;
      cover.appendChild(img);
      panel.appendChild(cover);
    }
    var copy = document.createElement("div");
    var kicker = document.createElement("p");
    kicker.className = "kicker";
    kicker.textContent = "Featured book";
    var title = document.createElement("h2");
    title.textContent = book.title || "";
    copy.appendChild(kicker);
    copy.appendChild(title);
    if (book.subtitle) {
      var sub = document.createElement("p");
      sub.className = "lede";
      sub.textContent = book.subtitle;
      copy.appendChild(sub);
    }
    if (book.description) {
      var about = document.createElement("p");
      about.textContent = clip(book.description, 320);
      copy.appendChild(about);
    }
    var shops = document.createElement("div");
    shops.className = "book-formats";
    addLinks(shops, book.links);
    copy.appendChild(shops);
    var open = document.createElement("a");
    open.className = "btn btn-glow btn-sm";
    open.href = "/books/" + slug(book.title) + "/";
    open.textContent = "Open the book";
    open.style.marginTop = "14px";
    copy.appendChild(open);
    panel.appendChild(copy);
    wrap.appendChild(panel);
    section.appendChild(wrap);
    library.parentNode.insertBefore(section, library);
  }

  function updateCard(book) {
    var card = document.querySelector('[data-book-card="' + slug(book.title) + '"]');
    if (!card) return;
    var heading = card.querySelector("h3");
    if (book.subtitle && heading && !card.querySelector(".sub")) {
      var sub = document.createElement("p");
      sub.className = "sub";
      sub.textContent = book.subtitle;
      heading.insertAdjacentElement("afterend", sub);
    }
    var formats = card.querySelector(".book-formats");
    if (!formats || !(book.links || []).length) return;
    formats.textContent = "";
    addLinks(formats, book.links);
  }

  fetch(API, { headers: { Accept: "application/json" } })
    .then(function (response) { if (!response.ok) throw new Error("no"); return response.json(); })
    .then(function (data) {
      var items = (data && data.items) || [];
      items.forEach(updateCard);
      var featured = items.filter(function (book) { return Number(book.is_featured) === 1; })[0];
      if (featured) showFeatured(featured);
    })
    .catch(function () {});
})();
