/* ID Luminescent Publishing — Related Reading.
   Renders the manually chosen links an administrator set in the dashboard.
   Reads only; nothing is matched automatically and nothing is written here.

   Two ways to use it:

   1. Page-level. Drop one line on an article, note or book page:
        <script>window.RELATED = { type: "article", slug: "why-read-our-books" };</script>
        <script src="/related.js" defer></script>
      If window.RELATED is absent the type and slug are read from the URL:
        /articles/<slug>/  /notes/<slug>/  /books/<slug>/

   2. Slot-level. Any renderer (for example the newsletter letter list) can emit
        <div class="related-slot" data-related-type="reflection" data-related-slug="..."></div>
      and this script fills every slot it finds.

   The section is not rendered at all when there is nothing to show, so pages
   without links look exactly as they do today. */
(function () {
  "use strict";

  var API = "https://api.idluminescent.co.za/api/public/related";
  var LABEL = { article: "Article", note: "Note", book: "Book", reflection: "Letter" };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /* /articles/why-read-our-books/ -> { type: "article", slug: "why-read-our-books" } */
  function fromLocation() {
    var path = String(location.pathname || "");
    var match = path.match(/^\/(articles|notes|books)\/([^\/]+)\/?$/);
    if (!match) return null;
    var type = match[1] === "articles" ? "article" : match[1] === "notes" ? "note" : "book";
    return { type: type, slug: decodeURIComponent(match[2]) };
  }

  function fetchRelated(type, slug) {
    var url = API + "?type=" + encodeURIComponent(type) + "&slug=" + encodeURIComponent(slug);
    return fetch(url, { headers: { Accept: "application/json" }, credentials: "omit" })
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .then(function (data) {
        return data && Array.isArray(data.items) ? data.items : [];
      })
      .catch(function () { return []; });
  }

  /* Book card — the same markup the homepage and catalogue already use. */
  function bookCard(item) {
    var article = el("article", "book");
    var cover = document.createElement("a");
    cover.className = "cover g2";
    cover.href = item.url;
    cover.setAttribute("aria-label", item.title);
    if (item.image) {
      var img = document.createElement("img");
      img.className = "real";
      img.src = item.image;
      img.alt = "Cover of " + item.title;
      img.loading = "lazy";
      cover.appendChild(img);
    }
    article.appendChild(cover);
    article.appendChild(el("p", "fmt", LABEL[item.type] || "Book"));
    article.appendChild(el("h3", null, item.title));
    var cta = document.createElement("a");
    cta.className = "btn btn-glow btn-sm btn-block";
    cta.href = item.url;
    cta.textContent = "Open the book";
    article.appendChild(cta);
    return article;
  }

  /* Article / note / letter card — the same stack api.js renders. */
  function textCard(item) {
    var card = el("div", "post api-card-stack");

    var titleLink = document.createElement("a");
    titleLink.href = item.url;
    titleLink.style.textDecoration = "none";
    titleLink.style.color = "inherit";
    titleLink.appendChild(el("h3", null, item.title));
    card.appendChild(titleLink);

    /* A <time> element must carry a date; this is a type label, so it is a <p>. */
    card.appendChild(el("p", "date", LABEL[item.type] || "Reading"));

    if (item.image) {
      var thumb = document.createElement("a");
      thumb.className = "api-thumb";
      thumb.href = item.url;
      var img = document.createElement("img");
      img.src = item.image;
      img.alt = "";
      img.loading = "lazy";
      thumb.appendChild(img);
      card.appendChild(thumb);
    }

    if (item.excerpt) card.appendChild(el("p", null, item.excerpt));

    var read = document.createElement("a");
    read.className = "btn btn-line btn-sm api-read";
    read.href = item.url;
    read.textContent = "Read";
    card.appendChild(read);

    return card;
  }

  function buildSection(items) {
    var section = el("section", "shelf tint");
    section.id = "related-reading";
    var wrap = el("div", "wrap");

    var head = el("div", "shelf-head");
    var headText = el("div");
    headText.appendChild(el("p", "label", "Keep reading"));
    headText.appendChild(el("h2", null, "Related Reading"));
    head.appendChild(headText);
    wrap.appendChild(head);

    var books = items.filter(function (item) { return item.type === "book"; });
    var others = items.filter(function (item) { return item.type !== "book"; });

    if (others.length) {
      var textGrid = el("div", "grid");
      others.forEach(function (item) { textGrid.appendChild(textCard(item)); });
      wrap.appendChild(textGrid);
    }

    if (books.length) {
      var bookGrid = el("div", "grid");
      books.forEach(function (item) { bookGrid.appendChild(bookCard(item)); });
      wrap.appendChild(bookGrid);
    }

    section.appendChild(wrap);
    return section;
  }

  function renderInto(container, items) {
    if (!container) return;
    container.replaceChildren();
    if (!items.length) {
      container.hidden = true;
      return;
    }
    container.hidden = false;
    container.appendChild(buildSection(items));
  }

  function renderSlot(slot) {
    var type = slot.getAttribute("data-related-type");
    var slug = slot.getAttribute("data-related-slug");
    if (!type || !slug) return;
    fetchRelated(type, slug).then(function (items) {
      renderInto(slot, items);
    });
  }

  function start() {
    var slots = document.querySelectorAll(".related-slot[data-related-type]");
    for (var i = 0; i < slots.length; i++) renderSlot(slots[i]);

    var target = window.RELATED || fromLocation();
    if (!target || !target.type || !target.slug) return;

    var mount = document.getElementById("related-reading");
    if (mount) return; /* already server-rendered or filled by a slot */

    fetchRelated(target.type, target.slug).then(function (items) {
      if (!items.length) return;
      var main = document.querySelector("main") || document.body;
      var footer = document.querySelector("footer");
      var section = buildSection(items);
      if (footer && footer.parentNode === main) main.insertBefore(section, footer);
      else main.appendChild(section);
    });
  }

  window.LumineRelated = { render: renderInto, fetch: fetchRelated };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
