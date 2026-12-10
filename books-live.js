/* The library and each book page follow the dashboard.
   A new title, cover, or description appears without editing HTML. */
(function () {
  var API = "https://api.idluminescent.co.za/api/public/books";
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
    12: "the-wanting-within"
  };
  var SERIES = {
    12: "Inner Landscape",
    13: "Novel"
  };
  var LEGACY = { "the-call": "5" };

  function slug(title) {
    return String(title || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  function seriesOf(book) {
    if (SERIES[book.id]) return SERIES[book.id];
    if (FORMAT_KEY[book.id]) return "Self-Aware Soul";
    return "";
  }

  function bookHref(book) {
    return "/books/" + slug(book.title) + "/";
  }

  function cap(value) {
    var text = String(value || "").trim();
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : "";
  }

  function shopLinks(book, formats) {
    var saved = (book.links || []).filter(function (link) {
      return link && /^https?:\/\//i.test(link.url || "");
    }).map(function (link) {
      var format = cap(link.format);
      var retailer = String(link.retailer || "").trim();
      return { label: format && retailer ? format + " · " + retailer : (format || retailer || "Buy"), url: link.url };
    });
    if (saved.length) return saved;
    var row = formats && formats[FORMAT_KEY[book.id]];
    if (!row) return [];
    return ["paperback", "ebook", "audiobook"].filter(function (key) {
      return row[key] && /^https?:\/\//i.test(row[key]);
    }).map(function (key) {
      return { label: cap(key), url: row[key] };
    });
  }

  function coverLink(book, className) {
    var link = document.createElement("a");
    link.className = className;
    link.href = bookHref(book);
    link.setAttribute("aria-label", book.title);
    if (book.cover_image) {
      var img = document.createElement("img");
      img.className = "real";
      img.src = book.cover_image;
      img.alt = "Cover of " + book.title;
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      img.onerror = function () { img.remove(); };
      link.appendChild(img);
    }
    var ring = document.createElement("div");
    ring.className = "ring";
    ring.appendChild(document.createElement("i"));
    var title = document.createElement("div");
    var ct = document.createElement("div");
    ct.className = "ct";
    ct.textContent = book.title;
    title.appendChild(ct);
    var author = document.createElement("div");
    author.className = "cb";
    author.textContent = "KC Chikolwa";
    link.appendChild(ring);
    link.appendChild(title);
    link.appendChild(author);
    return link;
  }

  function renderLibrary(books, formats) {
    var grid = document.querySelector("#library .grid");
    if (!grid) return;
    grid.textContent = "";
    books.forEach(function (book, index) {
      if (!book || !book.title) return;
      var card = document.createElement("article");
      card.className = "book";
      card.setAttribute("data-book-card", slug(book.title));
      var cover = coverLink(book, "cover g" + (index % 6));
      card.appendChild(cover);
      var series = seriesOf(book);
      if (series) {
        var fmt = document.createElement("p");
        fmt.className = "fmt";
        fmt.textContent = series;
        card.appendChild(fmt);
      }
      var h3 = document.createElement("h3");
      var titleLink = document.createElement("a");
      titleLink.href = bookHref(book);
      titleLink.style.textDecoration = "none";
      titleLink.style.color = "inherit";
      titleLink.textContent = book.title;
      h3.appendChild(titleLink);
      card.appendChild(h3);
      if (book.subtitle) {
        var sub = document.createElement("p");
        sub.className = "sub";
        sub.textContent = book.subtitle;
        card.appendChild(sub);
      }
      var links = shopLinks(book, formats);
      if (links.length) {
        var row = document.createElement("div");
        row.className = "book-formats";
        row.setAttribute("aria-label", "Available formats for " + book.title);
        links.forEach(function (item) {
          var a = document.createElement("a");
          a.href = item.url;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.textContent = item.label;
          row.appendChild(a);
        });
        card.appendChild(row);
      }
      var open = document.createElement("a");
      open.className = "btn btn-glow btn-sm btn-block";
      open.href = bookHref(book);
      open.textContent = "Open the book";
      card.appendChild(open);
      grid.appendChild(card);
    });
  }

  function paragraphs(text) {
    return String(text || "").split(/\n+/).map(function (part) { return part.trim(); }).filter(Boolean);
  }

  function fillBook(books, formats) {
    var box = document.getElementById("book-live");
    if (!box) return;
    var params = new URLSearchParams(location.search || "");
    var parts = location.pathname.replace(/\/+$/, "").split("/");
    var pathSlug = parts[1] === "books" && parts[2] && parts[2] !== "read" ? decodeURIComponent(parts[2]) : "";
    var id = params.get("id") || LEGACY[pathSlug] || "";
    var book = null;
    books.forEach(function (item) {
      if (book || !item) return;
      if (id && String(item.id) === String(id)) book = item;
      else if (pathSlug && slug(item.title) === pathSlug) book = item;
    });
    box.textContent = "";
    if (!book) {
      box.appendChild(document.createElement("h1")).textContent = "This book is not on the list";
      var back = document.createElement("a");
      back.className = "btn btn-line";
      back.href = "/books/";
      back.textContent = "Back to the library";
      box.appendChild(back);
      return;
    }
    document.title = book.title + " — KC Chikolwa";
    var page = document.createElement("div");
    page.className = "detail";
    var coverCol = document.createElement("div");
    coverCol.appendChild(coverLink(book, "cover g2"));
    var copy = document.createElement("div");
    var series = seriesOf(book);
    if (series) {
      var kicker = document.createElement("p");
      kicker.className = "kicker";
      kicker.textContent = series;
      copy.appendChild(kicker);
    }
    var h1 = document.createElement("h1");
    h1.textContent = book.title;
    copy.appendChild(h1);
    var by = document.createElement("p");
    by.className = "by";
    by.textContent = "KC Chikolwa";
    copy.appendChild(by);
    if (book.subtitle) {
      var sub = document.createElement("p");
      sub.className = "lede";
      sub.textContent = book.subtitle;
      copy.appendChild(sub);
    }
    var links = shopLinks(book, formats);
    if (links.length) {
      var buy = document.createElement("div");
      buy.className = "buy";
      links.forEach(function (item) {
        var row = document.createElement("div");
        row.className = "row";
        var label = document.createElement("div");
        var strong = document.createElement("b");
        strong.textContent = item.label;
        label.appendChild(strong);
        var a = document.createElement("a");
        a.className = "btn btn-glow btn-sm";
        a.href = item.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = "Open";
        row.appendChild(label);
        row.appendChild(a);
        buy.appendChild(row);
      });
      copy.appendChild(buy);
    }
    var about = document.createElement("div");
    about.className = "sect";
    var h2 = document.createElement("h2");
    h2.textContent = "About this title";
    about.appendChild(h2);
    var partsText = paragraphs(book.description);
    if (!partsText.length) {
      var empty = document.createElement("p");
      empty.textContent = "A description of this title has not been published yet.";
      about.appendChild(empty);
    } else {
      partsText.forEach(function (part) {
        var p = document.createElement("p");
        p.textContent = part;
        about.appendChild(p);
      });
    }
    copy.appendChild(about);
    var facts = document.createElement("dl");
    facts.className = "facts";
    [["Author", "KC Chikolwa"], ["Publisher", "ID Luminescent Publishing"]].forEach(function (pair) {
      if (pair[0] === "Series" && !series) return;
      var wrap = document.createElement("div");
      var dt = document.createElement("dt");
      dt.textContent = pair[0];
      var dd = document.createElement("dd");
      dd.textContent = pair[1];
      wrap.appendChild(dt);
      wrap.appendChild(dd);
      facts.appendChild(wrap);
    });
    if (series) {
      var wrap = document.createElement("div");
      var dt = document.createElement("dt");
      dt.textContent = "Series";
      var dd = document.createElement("dd");
      dd.textContent = series;
      wrap.appendChild(dt);
      wrap.appendChild(dd);
      facts.appendChild(wrap);
    }
    copy.appendChild(facts);
    page.appendChild(coverCol);
    page.appendChild(copy);
    box.appendChild(page);
  }

  Promise.all([
    fetch(API, { headers: { Accept: "application/json" } }).then(function (response) {
      if (!response.ok) throw new Error("no");
      return response.json();
    }),
    fetch("/formats.json").then(function (response) {
      return response.ok ? response.json() : {};
    }).catch(function () { return {}; })
  ]).then(function (result) {
    var books = (result[0] && result[0].items) || [];
    renderLibrary(books, result[1] || {});
    fillBook(books, result[1] || {});
  }).catch(function () {});
})();
