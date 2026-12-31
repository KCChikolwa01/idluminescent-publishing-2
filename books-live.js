/* The library and each book page follow the dashboard.
   Shop links on a card show a store mark you can tap. */
(function () {
  var API = "https://api.idluminescent.co.za/api/public/books";
  var LEGACY = { "the-call": "5" };
  var STORES = {
    amazon: ["amazon", "#232f3e", "#ffffff"],
    kindle: ["kindle", "#232f3e", "#ff9900"],
    kobo: ["kobo", "#111111", "#ffffff"],
    apple: ["Apple Books", "#000000", "#ffffff"],
    eleven: ["ElevenReader", "#1a1a1a", "#ffffff"]
  };

  if (!document.getElementById("book-store-style")) {
    var style = document.createElement("style");
    style.id = "book-store-style";
    style.textContent = ""
      + ".book-formats{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-start}"
      + ".book-formats a.store-mark{display:flex;flex-direction:column;align-items:center;gap:3px;text-decoration:none;color:inherit;min-width:0}"
      + ".book-formats a.store-mark span{font:600 10px/1.2 Inter,Arial,sans-serif;color:#6d6458}"
      + ".store-logo{height:22px;width:auto;display:block;max-width:100%}"
      + ".buy .row .mark-line{display:flex;align-items:center;gap:8px}"
      + ".buy .row .store-logo{height:26px}"
      + "@media (prefers-color-scheme:dark){.book-formats a.store-mark span{color:#d4b87a}}";
    document.head.appendChild(style);
  }

  function slug(title) {
    return String(title || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  /* Series membership and URLs come from D1. */
  function seriesOf(book) {
    return String(book.series_name || "").trim();
  }

  function bookHref(book) {
    return "/books/" + (book.slug || slug(book.title)) + "/";
  }

  function cap(value) {
    var text = String(value || "").trim();
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : "";
  }

  function storeOf(text, url) {
    var value = (String(text || "") + " " + String(url || "")).toLowerCase();
    if (value.indexOf("apple") !== -1) return "apple";
    if (value.indexOf("kobo") !== -1) return "kobo";
    if (value.indexOf("eleven") !== -1) return "eleven";
    if (value.indexOf("kindle") !== -1) return "kindle";
    if (value.indexOf("amazon") !== -1) return "amazon";
    return "";
  }

  function storeMark(store) {
    var meta = STORES[store];
    if (!meta) return null;
    var img = document.createElement("img");
    img.className = "store-logo";
    img.alt = meta[0];
    img.src = "/store/" + store + ".svg";
    img.onerror = function () {
      this.onerror = null;
      this.replaceWith(fallbackMark(meta));
    };
    return img;
  }

  function fallbackMark(meta) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "store-logo");
    svg.setAttribute("viewBox", "0 0 80 24");
    svg.setAttribute("width", "80");
    svg.setAttribute("height", "24");
    var rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    rect.setAttribute("width", "80");
    rect.setAttribute("height", "24");
    rect.setAttribute("rx", "4");
    rect.setAttribute("fill", meta[1]);
    var text = document.createElementNS("http://www.w3.org/2000/svg", "text");
    text.setAttribute("x", "40");
    text.setAttribute("y", "16");
    text.setAttribute("text-anchor", "middle");
    text.setAttribute("fill", meta[2]);
    text.setAttribute("font-size", "10");
    text.setAttribute("font-family", "Inter,Arial,sans-serif");
    text.setAttribute("font-weight", "700");
    text.textContent = meta[0];
    svg.appendChild(rect);
    svg.appendChild(text);
    return svg;
  }

  /* The static cover path for a book, derived from its slug or title.
     Used both as the primary source when the database has no cover,
     and as the fallback when a database cover fails to load. */
  function staticCover(book) {
    var key = book.slug || slug(book.title);
    return key ? "/covers/" + key + ".jpg" : "";
  }

  /* The cover the dashboard controls wins. The static file is only
     used when the book has no cover_image/cover_url recorded. */
  function coverSrc(book) {
    var direct = book.cover_image || book.cover_url || "";
    if (direct) return direct;
    return staticCover(book);
  }

  function coverLink(book, className) {
    var link = document.createElement("a");
    link.className = className || "cover";
    link.href = bookHref(book);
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
    var title = document.createElement("div");
    var ct = document.createElement("div");
    ct.className = "ct";
    ct.textContent = book.title || "";
    title.appendChild(ct);
    var author = document.createElement("div");
    author.className = "cb";
    author.textContent = "KC Chikolwa";
    link.appendChild(ring);
    link.appendChild(title);
    link.appendChild(author);
    return link;
  }

  function shopLinks(book, formats) {
    var links = [];
    var key = book.slug || slug(book.title);
    var fromJson = formats[key] || formats[String(book.id)] || null;
    if (fromJson && typeof fromJson === "object") {
      Object.keys(fromJson).forEach(function (label) {
        var url = fromJson[label];
        if (!url) return;
        links.push({ label: cap(label), url: url, store: storeOf(label, url) });
      });
    }
    if (book.links && book.links.length) {
      book.links.forEach(function (item) {
        if (!item || !item.url) return;
        var label = item.retailer || item.format || "Open";
        links.push({ label: cap(label), url: item.url, store: storeOf(label, item.url) });
      });
    }
    if (book.buy_url) links.push({ label: "Buy", url: book.buy_url, store: storeOf("buy", book.buy_url) });
    if (book.amazon_url) links.push({ label: "Amazon", url: book.amazon_url, store: "amazon" });
    if (book.kobo_url) links.push({ label: "Kobo", url: book.kobo_url, store: "kobo" });
    if (book.apple_url) links.push({ label: "Apple Books", url: book.apple_url, store: "apple" });
    if (book.eleven_url) links.push({ label: "ElevenReader", url: book.eleven_url, store: "eleven" });
    var seen = {};
    return links.filter(function (item) {
      if (!item.url || seen[item.url]) return false;
      seen[item.url] = true;
      return true;
    });
  }

  function primaryBuy(book, formats) {
    var links = shopLinks(book, formats);
    if (!links.length) return null;
    var prefer = ["paperback", "amazon", "buy", "ebook", "kobo", "audiobook"];
    var i, j, label;
    for (i = 0; i < prefer.length; i++) {
      for (j = 0; j < links.length; j++) {
        label = String(links[j].label || "").toLowerCase();
        if (label.indexOf(prefer[i]) !== -1 || links[j].store === prefer[i]) return links[j];
      }
    }
    return links[0];
  }

  function buyButton(book, formats, className) {
    var a = document.createElement("a");
    a.className = className || "btn btn-glow btn-sm btn-block";
    var primary = primaryBuy(book, formats);
    if (primary) {
      a.href = primary.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = "Buy the book";
      a.title = "Buy — " + primary.label;
    } else {
      a.href = bookHref(book);
      a.textContent = "View the book";
    }
    return a;
  }

  function renderLibrary(books, formats) {
    var grid = document.querySelector("#library .grid");
    if (!grid) return;
    grid.textContent = "";
    books.forEach(function (book, index) {
      if (!book) return;
      var card = document.createElement("article");
      card.className = "book";
      card.appendChild(coverLink(book, "cover g" + (index % 6)));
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
        links.forEach(function (item) {
          var a = document.createElement("a");
          a.className = "store-mark";
          a.href = item.url;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.title = item.label;
          var mark = storeMark(item.store);
          if (mark) a.appendChild(mark);
          else {
            var name = document.createElement("span");
            name.textContent = item.label;
            a.appendChild(name);
          }
          var caption = document.createElement("span");
          caption.textContent = item.label;
          a.appendChild(caption);
          row.appendChild(a);
        });
        card.appendChild(row);
      }
      card.appendChild(buyButton(book, formats));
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
      else if (pathSlug && (item.slug || slug(item.title)) === pathSlug) book = item;
    });
    box.textContent = "";
    if (!book) {
      var missing = document.createElement("h1");
      missing.textContent = "This book is not on the list";
      box.appendChild(missing);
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
        label.className = "mark-line";
        var mark = storeMark(item.store);
        if (mark) label.appendChild(mark);
        var strong = document.createElement("b");
        strong.textContent = item.label;
        label.appendChild(strong);
        var a = document.createElement("a");
        a.className = "btn btn-glow btn-sm";
        a.href = item.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = "Buy";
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

    var related = books.filter(function (item) {
      return item && item.id !== book.id && seriesOf(item) && seriesOf(item) === series;
    });
    if (!related.length) {
      related = books.filter(function (item) {
        return item && item.id !== book.id;
      }).slice(0, 4);
    } else {
      related = related.slice(0, 4);
    }
    if (related.length) {
      var shelf = document.createElement("section");
      shelf.className = "shelf";
      shelf.style.marginTop = "34px";
      var wrap = document.createElement("div");
      wrap.className = "wrap";
      wrap.style.padding = "0";
      var head = document.createElement("div");
      head.className = "shelf-head";
      var headText = document.createElement("div");
      var label = document.createElement("p");
      label.className = "label";
      label.style.marginBottom = "8px";
      label.textContent = series ? "From the same series" : "Also from the house";
      var h2r = document.createElement("h2");
      h2r.textContent = series ? series : "More books";
      headText.appendChild(label);
      headText.appendChild(h2r);
      head.appendChild(headText);
      var all = document.createElement("a");
      all.className = "btn btn-line";
      all.href = series === "Inner Landscape" ? "/series/inner-landscape/" : (series === "Self-Aware Soul" ? "/series/self-aware-soul/" : "/books/");
      all.textContent = series ? "View the series" : "All books";
      head.appendChild(all);
      var grid = document.createElement("div");
      grid.className = "grid";
      related.forEach(function (item, index) {
        var card = document.createElement("article");
        card.className = "book";
        card.appendChild(coverLink(item, "cover g" + (index % 6)));
        var itemSeries = seriesOf(item);
        if (itemSeries) {
          var fmt = document.createElement("p");
          fmt.className = "fmt";
          fmt.textContent = itemSeries;
          card.appendChild(fmt);
        }
        var h3 = document.createElement("h3");
        var titleLink = document.createElement("a");
        titleLink.href = bookHref(item);
        titleLink.textContent = item.title;
        h3.appendChild(titleLink);
        card.appendChild(h3);
        if (item.subtitle) {
          var sub = document.createElement("p");
          sub.className = "sub";
          sub.textContent = item.subtitle;
          card.appendChild(sub);
        }
        card.appendChild(buyButton(item, formats));
        grid.appendChild(card);
      });
      wrap.appendChild(head);
      wrap.appendChild(grid);
      shelf.appendChild(wrap);
      box.appendChild(shelf);
    }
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
