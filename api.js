/* ID Luminescent Publishing: public API connection (notes, articles, newsletter letters).
   API base: https://api.idluminescent.co.za/
   Public endpoints:
     /api/public/notes
     /api/public/articles
     /api/public/reflections
     /api/public/newsletter   (same letters)
   Notes list shows title + excerpt only; full note opens at /notes/<slug>/
   Articles list opens at /articles/<slug>/
   All API text is written with textContent / createTextNode only (no innerHTML). */
(function () {
  "use strict";
  var API = "https://api.idluminescent.co.za/";
  var ENDPOINTS = {
    notes: API + "api/public/notes",
    articles: API + "api/public/articles",
    reflections: API + "api/public/reflections",
    newsletter: API + "api/public/newsletter"
  };

  /* Manually written pieces that already exist on the site: never repeated from the API. */
  var MANUAL = {
    notes: {
      slugs: ["welcome", "a-final-note-from-the-author"],
      titles: ["welcome to id luminescent publishing", "a final note from the author"]
    },
    articles: {
      slugs: ["why-read-our-books", "why-read-these-books"],
      titles: ["why read our books", "why read these books"]
    },
    reflections: {
      slugs: [],
      titles: []
    }
  };

  function setCanonical(url) {
    if (!url) return;
    try {
      var link = document.querySelector('link[rel="canonical"]');
      if (!link) {
        link = document.createElement("link");
        link.rel = "canonical";
        document.head.appendChild(link);
      }
      link.setAttribute("href", url);
    } catch (e) { /* ignore */ }
  }

  function norm(s) {
    return String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function fetchItems(url) {
    var ctl = typeof AbortController === "function" ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 15000) : null;
    return fetch(url, {
      headers: { Accept: "application/json" },
      signal: ctl ? ctl.signal : undefined,
      credentials: "omit"
    })
      .then(function (r) {
        if (timer) clearTimeout(timer);
        return r.text().then(function (text) {
          var data = null;
          try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
          if (!r.ok) {
            var msg = (data && data.error) ? String(data.error) : ("HTTP " + r.status);
            var err = new Error(msg);
            err.status = r.status;
            err.apiError = data && data.error ? String(data.error) : "";
            throw err;
          }
          return data;
        });
      })
      .then(function (data) {
        var list = data && Array.isArray(data.items) ? data.items
          : Array.isArray(data) ? data
          : [];
        return list.filter(function (it) {
          if (!it || typeof it !== "object") return false;
          if (it.status != null && String(it.status).toLowerCase() !== "published") return false;
          return String(it.title || "").trim() !== "";
        });
      });
  }

  function fmtDate(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    try {
      return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    } catch (e) {
      return d.toISOString().slice(0, 10);
    }
  }

  /* Inline: **bold**, links. Safe (text nodes only). */
  function linkify(parent, text) {
    var str = String(text == null ? "" : text);
    var re = /(\*\*([^*]+)\*\*|https?:\/\/[^\s<>"']+)/g;
    var last = 0, m;
    while ((m = re.exec(str)) !== null) {
      if (m.index > last) parent.appendChild(document.createTextNode(str.slice(last, m.index)));
      if (m[2] != null) {
        var strong = document.createElement("strong");
        strong.textContent = m[2];
        parent.appendChild(strong);
      } else {
        var url = m[1], trail = "";
        var t = url.match(/[.,;:!?)\]}]+$/);
        if (t) { trail = t[0]; url = url.slice(0, -trail.length); }
        var a = document.createElement("a");
        a.href = url;
        a.textContent = url;
        a.target = "_blank";
        a.rel = "noopener noreferrer nofollow";
        parent.appendChild(a);
        if (trail) parent.appendChild(document.createTextNode(trail));
      }
      last = m.index + m[0].length;
    }
    if (last < str.length) parent.appendChild(document.createTextNode(str.slice(last)));
  }

  /* Block: ## / ### headings, bullet lists (- or *), paragraphs. */
  function appendRichText(parent, content) {
    var raw = String(content || "").replace(/\r\n/g, "\n").trim();
    if (!raw) return;
    var lines = raw.split("\n");
    var i = 0;
    function isBullet(line) { return /^[-*•]\s+/.test(line); }
    function isNumbered(line) { return /^\d+[.)]\s+/.test(line); }
    function flushList(kind, items) {
      if (!items.length) return;
      var list = document.createElement(kind === "ol" ? "ol" : "ul");
      list.className = "api-list-items";
      items.forEach(function (text) {
        var li = document.createElement("li");
        linkify(li, text);
        list.appendChild(li);
      });
      parent.appendChild(list);
    }
    while (i < lines.length) {
      var line = String(lines[i] || "").trim();
      i += 1;
      if (!line) continue;
      var h3 = line.match(/^###\s+(.+)$/);
      var h2 = line.match(/^##\s+(.+)$/);
      var h1 = line.match(/^#\s+(.+)$/);
      if (h3) { parent.appendChild(el("h3", "api-subhead", h3[1].trim())); continue; }
      if (h2) { parent.appendChild(el("h2", "api-subhead", h2[1].trim())); continue; }
      if (h1) { parent.appendChild(el("h2", "api-subhead", h1[1].trim())); continue; }
      var cta = line.match(/^[\"“']?((?:Read|Listen|Open|View)[^\"“”']{0,48})[\"”']?\s*\((.+?)\s+(https?:\/\/\S+?)\)?\s*$/i);
      if (cta) {
        var href = cta[3].replace(/[)\].,;:]+$/, "");
        parent.appendChild(letterButton(href, cta[1].trim() + " — " + cta[2].trim()));
        continue;
      }
      var onlyUrl = line.match(/^(https?:\/\/\S+)$/);
      if (onlyUrl) {
        var bare = onlyUrl[1].replace(/[)\].,;:]+$/, "");
        parent.appendChild(letterButton(bare, buttonLabel(bare)));
        continue;
      }
      if (isBullet(line) || isNumbered(line)) {
        var kind = isNumbered(line) ? "ol" : "ul";
        var items = [];
        i -= 1;
        while (i < lines.length) {
          var cur = String(lines[i] || "").trim();
          if (!cur) {
            var j = i + 1;
            while (j < lines.length && !String(lines[j] || "").trim()) j += 1;
            var peek = j < lines.length ? String(lines[j] || "").trim() : "";
            if (peek && ((kind === "ul" && isBullet(peek)) || (kind === "ol" && isNumbered(peek)))) {
              i = j;
              continue;
            }
            i += 1;
            break;
          }
          if (kind === "ul" && isBullet(cur)) {
            items.push(cur.replace(/^[-*•]\s+/, ""));
            i += 1;
            continue;
          }
          if (kind === "ol" && isNumbered(cur)) {
            items.push(cur.replace(/^\d+[.)]\s+/, ""));
            i += 1;
            continue;
          }
          break;
        }
        flushList(kind, items);
        continue;
      }
      var p = el("p", "api-text");
      linkify(p, line);
      parent.appendChild(p);
    }
  }

  function buttonLabel(href) {
    var path = "";
    try { path = new URL(href).pathname.toLowerCase(); } catch (e) { path = ""; }
    if (path.indexOf("/notes/") !== -1) return "Read the note";
    if (path.indexOf("/articles/") !== -1) return "Read the article";
    if (path.indexOf("/books/") !== -1) return "View the book";
    if (path.indexOf("/newsletter") !== -1) return "Read the letter";
    if (href.indexOf("idluminescent.co.za") !== -1) return "Open on the website";
    try { return "Open " + new URL(href).hostname.replace(/^www\./, ""); } catch (e2) { return "Open link"; }
  }

  function letterButton(href, label) {
    var button = document.createElement("a");
    button.className = "btn btn-glow btn-sm api-letter-btn";
    button.href = href;
    button.textContent = label;
    if (href.indexOf("idluminescent.co.za") === -1) {
      button.target = "_blank";
      button.rel = "noopener noreferrer";
    }
    return button;
  }

  function dedupe(items, kind) {
    var seenSlug = {}, seenTitle = {}, seenId = {};
    var man = MANUAL[kind] || { slugs: [], titles: [] };
    man.slugs.forEach(function (s) { seenSlug[s] = 1; });
    man.titles.forEach(function (t) { seenTitle[t] = 1; });
    return items.filter(function (it) {
      var slug = String(it.slug || "").toLowerCase(), title = norm(it.title), id = it.id != null ? String(it.id) : "";
      if ((slug && seenSlug[slug]) || seenTitle[title] || (id && seenId[id])) return false;
      if (slug) seenSlug[slug] = 1;
      seenTitle[title] = 1;
      if (id) seenId[id] = 1;
      return true;
    });
  }

  function byNewest(a, b) {
    return (Date.parse(b.created_at || b.published_at || 0) || 0) - (Date.parse(a.created_at || a.published_at || 0) || 0);
  }

  function setStatus(box, msg, isError) {
    box.textContent = "";
    var p = el("p", "api-status" + (isError ? " api-error" : ""), msg);
    p.setAttribute("role", isError ? "alert" : "status");
    box.appendChild(p);
  }

  function friendlyApiError(err, kind) {
    var status = err && err.status;
    var apiErr = (err && err.apiError) ? err.apiError.toLowerCase() : "";
    var msg = (err && err.message) ? String(err.message).toLowerCase() : "";
    if (status === 401 || apiErr.indexOf("sign in") !== -1 || msg.indexOf("sign in") !== -1) {
      return "The public " + kind + " feed is not available yet. The publishing API is currently asking for a sign-in on a public endpoint. This needs to be corrected on the Cloudflare Worker (api.idluminescent.co.za). Existing " + kind + " on this page remain available.";
    }
    if (apiErr.indexOf("unknown endpoint") !== -1 || msg.indexOf("unknown endpoint") !== -1) {
      return "The public " + kind + " endpoint is not recognised by the API Worker (\"Unknown endpoint\"). The Cloudflare Worker route for /api/public/" + kind + " needs to be fixed. Existing " + kind + " on this page remain available.";
    }
    if (status === 404) {
      return "The public " + kind + " endpoint was not found (404). Please check the Cloudflare Worker routes. Existing " + kind + " on this page remain available.";
    }
    return "We could not load additional " + kind + " just now. The content already on this page is still here — please try again in a little while.";
  }

  function metaLine(it) {
    var d = fmtDate(it.created_at || it.published_at);
    if (!d) return null;
    var span = el("span", "meta");
    var b = el("b", null, "KC Chikolwa");
    span.appendChild(b);
    span.appendChild(document.createTextNode(" · " + d));
    return span;
  }

  function ensureStyles() {
    if (document.getElementById("api-extra-style")) return;
    var s = document.createElement("style");
    s.id = "api-extra-style";
    s.textContent = ".api-photo{display:block;width:100%;height:auto;border-radius:13px;background:#efe8da}"
      + ".api-figure{margin:18px 0 22px}"
      + ".api-promo{display:grid;grid-template-columns:112px 1fr;gap:16px;align-items:center;margin-top:22px;padding:16px 18px;border-radius:18px;background:#3a332c;color:#f6f1e6}"
      + ".api-promo-cover{width:112px;height:168px;object-fit:cover;border-radius:8px;background:#efe8da}"
      + ".api-promo h4{font-size:22px;margin:0 0 6px;line-height:1.2;color:#f6f1e6}"
      + ".api-promo p{margin:0 0 10px;color:#f6f1e6;font-size:16px;line-height:1.45}"
      + ".api-promo-kicker{font-family:Inter,Arial,sans-serif;font-size:11px;letter-spacing:.16em;text-transform:uppercase;font-weight:800;color:#e7c27a;margin:0 0 6px}"
      + ".api-promo a{display:inline-block;background:#f6f1e6;color:#2b2622;text-decoration:none;font-family:Inter,Arial,sans-serif;font-weight:800;font-size:14px;padding:8px 12px;border-radius:999px}"
      + ".post.api-card-stack{display:block}"
      + ".post.api-card-stack > div{display:block}"
      + ".post .api-card-sub{margin:0.25rem 0 0.75rem;color:var(--soft,#6b5e4e);font-size:16px;line-height:1.45}"
      + ".post .api-thumb{border-radius:13px;overflow:hidden;background:#efe8da;min-height:120px;display:block;text-decoration:none;margin:12px 0 14px}"
      + ".post .api-thumb img{width:100%;height:100%;object-fit:cover;aspect-ratio:1.618/1;display:block}"
      + ".api-share{appearance:none;font-family:var(--sans,Inter,Arial,sans-serif);font-size:13px;font-weight:800;color:var(--flame,#8a5a32);background:transparent;border:1px solid var(--line,#c4b39a);border-radius:999px;padding:7px 14px;margin-top:12px;cursor:pointer}"
      + ".api-share:hover{background:var(--wash,#f6f1e6)}"
      + ".post .btn{margin-top:10px}"
      + ".api-body .api-subhead,.api-body h2.api-subhead{font-weight:800;font-size:26px;line-height:1.2;margin:1.2em 0 .5em;letter-spacing:-.01em;color:var(--ink,#2b2622)}"
      + ".api-body h3.api-subhead{font-weight:800;font-size:21px;line-height:1.25;margin:1em 0 .4em;color:var(--ink,#2b2622)}"
      + ".api-body p.api-text{margin:0 0 1em;white-space:pre-line;overflow-wrap:anywhere;font-size:19px;line-height:1.6}"
      + ".api-body p.api-text strong{font-weight:800}"
      + ".api-listen-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:12px 0 18px}"
      + ".api-listen{appearance:none;font-family:var(--sans,Inter,Arial,sans-serif);font-size:13px;font-weight:800;color:#f6f1e6;background:#5b3f2a;border:none;border-radius:999px;padding:9px 16px;cursor:pointer}"
      + ".api-listen:hover{background:#46301f}"
      + ".api-listen.is-on{background:#8a5a2b}"
      + ".api-listen[disabled]{opacity:.5;cursor:not-allowed}"
      + ".api-signup{margin:34px 0 12px;padding:22px 20px;border-radius:18px;background:var(--wash,#f6f1e6);border:1px solid var(--line,#c4b39a)}"
      + ".api-signup h2{font-size:24px;margin:0 0 8px;line-height:1.25}"
      + ".api-signup p{margin:0 0 14px;color:var(--soft,#6b5e4e);font-size:17px;line-height:1.5}"
      + ".post-page ul.api-list-items,.api-body ul.api-list-items{list-style:disc !important;display:block !important;margin:0 0 1em !important;padding-left:1.35em !important;gap:0 !important}"
      + ".post-page ol.api-list-items,.api-body ol.api-list-items{list-style:decimal !important;display:block !important;margin:0 0 1em !important;padding-left:1.35em !important;gap:0 !important}"
      + ".post-page .api-list-items li,.api-body .api-list-items li{display:list-item !important;margin:0 0 .45em !important;font-size:19px;line-height:1.55}"
      + "@media(max-width:600px){.api-promo{grid-template-columns:1fr}.api-promo-cover{width:100%;height:220px}}"
      + "a.api-letter-btn{display:inline-flex;align-items:center;max-width:100%;margin:6px 0 16px;text-decoration:none}"
      + ".api-close{margin:28px 0 8px;padding-top:18px;border-top:1px solid var(--line,#c4b39a)}"
      + ".api-ack p{margin:0 0 8px;font-size:16px;line-height:1.45;color:var(--soft,#6b5e4e)}"
      + ".api-ack strong{color:var(--ink,#2b2622);font-weight:800}"
      + ".api-sponsors{display:flex;flex-wrap:wrap;gap:12px;margin-top:14px}"
      + ".api-sponsor{display:flex;align-items:center;gap:10px;min-width:180px;max-width:100%;padding:10px 12px;border:1px solid var(--line,#c4b39a);border-radius:14px;background:#fffdf8;text-decoration:none;color:inherit}"
      + ".api-sponsor img{width:42px;height:42px;object-fit:contain;border-radius:8px;background:#fff}"
      + ".api-sponsor small{display:block;font-family:Inter,Arial,sans-serif;font-size:11px;letter-spacing:.12em;text-transform:uppercase;font-weight:800;color:#8a5a2b}"
      + ".api-sponsor b{display:block;font-size:15px;line-height:1.25}"
      + "@media (prefers-color-scheme: dark){.api-close{border-top-color:#3d342c}.api-sponsor{background:#2a2420;border-color:#5a4a38;color:#f0e8dc}.api-sponsor small{color:#d4b87a}.api-sponsor b{color:#f0e8dc}.api-sponsor img{background:#1c1916}}";
    document.head.appendChild(s);
  }

  function safeHttpUrl(value) {
    try {
      var u = new URL(String(value || "").trim());
      if (u.protocol !== "http:" && u.protocol !== "https:") return "";
      return u.href;
    } catch (e) {
      return "";
    }
  }

  function imageList(it) {
    var urls = [];
    var source = it && Array.isArray(it.images) ? it.images : [];
    if (!source.length && it && it.image_url) source = [it.image_url];
    source.forEach(function (raw) {
      var href = safeHttpUrl(raw);
      if (href && urls.indexOf(href) === -1) urls.push(href);
    });
    return urls;
  }

  function appendImages(parent, it) {
    placementList(it).forEach(function (pic) {
      parent.appendChild(makeFigure(pic));
    });
  }

  function splitParagraphs(text) {
    var raw = String(text || "").replace(/\r\n/g, "\n").trim();
    if (!raw) return [];
    var blocks = raw.split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean);
    if (blocks.length > 1) return blocks;
    var lines = raw.split(/\n/).map(function (p) { return p.trim(); }).filter(Boolean);
    return lines.length ? lines : blocks;
  }

  function placementList(it) {
    var list = [];
    var source = it && Array.isArray(it.placements) ? it.placements : [];
    source.forEach(function (item) {
      if (!item || typeof item !== "object") return;
      var href = safeHttpUrl(item.url);
      if (!href || list.some(function (pic) { return pic.url === href; })) return;
      var after = item.after === null || item.after === undefined || item.after === "" ? null : Number(item.after);
      list.push({
        url: href,
        alt: String(item.alt || "").slice(0, 180),
        after: isFinite(after) ? after : null
      });
    });
    if (!list.length) {
      imageList(it).forEach(function (href) {
        list.push({ url: href, alt: "", after: null });
      });
    }
    return list;
  }

  function makeFigure(pic) {
    var fig = el("figure", "api-figure");
    var img = document.createElement("img");
    img.className = "api-photo";
    img.src = pic.url;
    img.alt = pic.alt || "";
    img.loading = "lazy";
    fig.appendChild(img);
    return fig;
  }

  function appendPlaced(parent, content, placements) {
    var pics = placements || [];
    var positioned = pics.filter(function (pic) {
      return pic.after !== null && pic.after !== undefined && Number(pic.after) >= 1;
    });
    var loose = pics.filter(function (pic) { return positioned.indexOf(pic) === -1; });
    loose.forEach(function (pic) { parent.appendChild(makeFigure(pic)); });
    if (!positioned.length) {
      if (String(content || "").trim()) {
        var body = el("div", "api-body");
        appendRichText(body, content || "");
        parent.appendChild(body);
      }
      return;
    }
    var paras = splitParagraphs(content);
    if (!paras.length) {
      positioned.forEach(function (pic) { parent.appendChild(makeFigure(pic)); });
      return;
    }
    paras.forEach(function (text, i) {
      var block = el("div", "api-body");
      appendRichText(block, text);
      parent.appendChild(block);
      positioned.filter(function (pic) { return Number(pic.after) === i + 1; }).forEach(function (pic) {
        parent.appendChild(makeFigure(pic));
      });
    });
    positioned.filter(function (pic) { return Number(pic.after) > paras.length; }).forEach(function (pic) {
      parent.appendChild(makeFigure(pic));
    });
  }

  function appendClose(parent, it) {
    var many = String(it.ack_many_thanks || "").trim();
    var also = String(it.ack_and_thanks || "").trim();
    var primary = sponsorOf(it.sponsor_primary);
    var extra = sponsorOf(it.sponsor_secondary);
    if (extra && primary && extra.name === primary.name) extra = null;
    if (!many && !also && !primary && !extra) return;
    var box = el("aside", "api-close");
    if (many || also) {
      var ack = el("div", "api-ack");
      if (many) {
        var line = el("p");
        line.appendChild(el("strong", null, "Many thanks to "));
        line.appendChild(document.createTextNode(many));
        ack.appendChild(line);
      }
      if (also) {
        var line2 = el("p");
        line2.appendChild(el("strong", null, "And thanks to "));
        line2.appendChild(document.createTextNode(also));
        ack.appendChild(line2);
      }
      box.appendChild(ack);
    }
    if (primary || extra) {
      var row = el("div", "api-sponsors");
      if (primary) row.appendChild(sponsorChip(primary, "Sponsored by"));
      if (extra) row.appendChild(sponsorChip(extra, primary ? "And by" : "Sponsored by"));
      box.appendChild(row);
    }
    parent.appendChild(box);
  }

  function sponsorOf(value) {
    if (!value || typeof value !== "object") return null;
    var name = String(value.company_name || value.name || "").trim();
    if (!name) return null;
    return {
      name: name,
      logo: safeHttpUrl(value.logo_url || value.logo || ""),
      url: safeHttpUrl(value.website_url || value.url || "")
    };
  }

  function sponsorChip(sponsor, label) {
    var node = sponsor.url ? document.createElement("a") : el("div");
    node.className = "api-sponsor";
    if (sponsor.url) {
      node.href = sponsor.url;
      if (sponsor.url.indexOf("idluminescent.co.za") === -1) {
        node.target = "_blank";
        node.rel = "noopener noreferrer";
      }
    }
    if (sponsor.logo) {
      var img = document.createElement("img");
      img.src = sponsor.logo;
      img.alt = "";
      img.loading = "lazy";
      node.appendChild(img);
    }
    var copy = el("span");
    copy.appendChild(el("small", null, label));
    copy.appendChild(el("b", null, sponsor.name));
    node.appendChild(copy);
    return node;
  }

  function appendPromo(parent, promo) {
    if (!promo || typeof promo !== "object") return;
    var title = String(promo.title || "").trim();
    var text = String(promo.text || promo.description || "").trim();
    var url = safeHttpUrl(promo.url);
    var cover = safeHttpUrl(promo.cover_image || promo.image);
    if (!title && !text && !cover && !url) return;
    var card = el("aside", "api-promo");
    if (cover) {
      var img = document.createElement("img");
      img.src = cover;
      img.alt = "";
      img.className = "api-promo-cover";
      img.loading = "lazy";
      card.appendChild(img);
    }
    var copy = el("div");
    copy.appendChild(el("p", "api-promo-kicker", "From the shelf"));
    if (title) copy.appendChild(el("h4", null, title));
    if (text) copy.appendChild(el("p", null, text));
    if (url) {
      var a = document.createElement("a");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = "Read this book";
      copy.appendChild(a);
    }
    card.appendChild(copy);
    parent.appendChild(card);
  }

  function shortExcerpt(it) {
    var raw = String(it.content || "").replace(/\r\n/g, "\n").trim();
    var blocks = raw.split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean);

    function isHeading(block) {
      var line = block.replace(/\s+/g, " ").trim();
      if (!line || block.indexOf("\n") !== -1) return false;
      if (/^#{1,3}\s+/.test(line) || /^\*\*[^*]+\*\*$/.test(line)) return true;
      if (line.length < 8 || line.length > 78) return false;
      if (/[.!?;,:]$/.test(line)) return false;
      if (/^[-*•]\s+/.test(line) || /^\d+\.\s+/.test(line)) return false;
      return /^[A-Z0-9]/.test(line);
    }

    var parts = [];
    blocks.forEach(function (block) {
      if (isHeading(block)) return;
      var text = block.replace(/^#{1,3}\s+/gm, "").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\s+/g, " ").trim();
      if (!text || /^[-*•]\s+/.test(text) || /^\d+\.\s+/.test(text)) return;
      parts.push(text);
    });

    var opening = parts[0] || "";
    if (opening.length < 90 && parts[1]) opening = opening + " " + parts[1];
    if (opening.length > 320) opening = opening.slice(0, 317).replace(/\s+\S*$/, "") + "…";

    var label = String(it.excerpt || "").trim();
    if (label && opening && opening.indexOf(label) !== 0) return label + " — " + opening;
    return opening || label;
  }

  function addShareButton(parent, it, url) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "api-share";
    btn.textContent = "Share";
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      var payload = {
        title: String(it.title || "ID Luminescent Publishing"),
        text: String(it.excerpt || it.title || "").trim(),
        url: url
      };
      if (navigator.share) {
        navigator.share(payload).catch(function (err) {
          if (err && err.name === "AbortError") return;
          copyShareLink(btn, url);
        });
        return;
      }
      copyShareLink(btn, url);
    });
    parent.appendChild(btn);
  }

  function copyShareLink(btn, url) {
    var done = function () {
      btn.textContent = "Link copied";
      setTimeout(function () { btn.textContent = "Share"; }, 2000);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(function () {
        window.prompt("Copy this link", url);
      });
      return;
    }
    window.prompt("Copy this link", url);
  }

  function stopSpeaking() {
    try {
      if (window.speechSynthesis) window.speechSynthesis.cancel();
    } catch (e) { /* ignore */ }
  }

  function buildSpeakText(it) {
    var parts = [];
    var title = String(it.title || "").trim();
    var body = String(it.content || "").trim()
      .replace(/^#{1,3}\s+/gm, "")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/^[-*]\s+/gm, "");
    var excerpt = String(it.excerpt || "").trim();
    if (title) parts.push(title);
    if (body) parts.push(body);
    else if (excerpt) parts.push(excerpt);
    return parts.join(". ").replace(/\s+/g, " ").trim();
  }

  function pickVoice() {
    var voices = [];
    try { voices = window.speechSynthesis.getVoices() || []; } catch (e) { return null; }
    var prefer = [
      "Daniel (Enhanced)", "Serena (Enhanced)", "Daniel", "Serena",
      "Microsoft Ryan Online", "Microsoft Sonia Online",
      "Google UK English Male", "Google UK English Female",
      "Arthur", "Martha"
    ];
    var i, v, name;
    for (i = 0; i < prefer.length; i++) {
      for (v = 0; v < voices.length; v++) {
        name = voices[v].name || "";
        if (name.indexOf(prefer[i]) !== -1) return voices[v];
      }
    }
    for (v = 0; v < voices.length; v++) {
      if (String(voices[v].lang || "").indexOf("en-GB") === 0) return voices[v];
    }
    for (v = 0; v < voices.length; v++) {
      if (String(voices[v].lang || "").indexOf("en") === 0) return voices[v];
    }
    return null;
  }

  function addListenButton(parent, it) {
    if (!parent) return;
    var row = el("div", "api-listen-row");
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "api-listen";
    btn.textContent = "Listen";
    btn.setAttribute("aria-label", "Listen to this piece");
    var speaking = false;
    var keeper = null;

    function canSpeak() {
      return !!(window.speechSynthesis && typeof window.SpeechSynthesisUtterance !== "undefined");
    }
    function setIdle() {
      speaking = false;
      if (keeper) { clearInterval(keeper); keeper = null; }
      btn.textContent = "Listen";
      btn.classList.remove("is-on");
    }
    function setOn() {
      speaking = true;
      btn.textContent = "Stop";
      btn.classList.add("is-on");
    }

    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (!canSpeak()) {
        window.alert("Listening is not available in this browser. Try Chrome, Edge, or Safari.");
        return;
      }
      if (speaking) {
        stopSpeaking();
        setIdle();
        return;
      }
      var text = buildSpeakText(it);
      if (!text) {
        window.alert("Nothing to read on this page yet.");
        return;
      }
      stopSpeaking();
      var synth = window.speechSynthesis;
      var chunks = [];
      var rest = text;
      while (rest.length > 220) {
        var cut = rest.lastIndexOf(". ", 220);
        if (cut < 40) cut = rest.lastIndexOf(" ", 220);
        if (cut < 40) cut = 220;
        chunks.push(rest.slice(0, cut + 1).trim());
        rest = rest.slice(cut + 1).trim();
      }
      if (rest) chunks.push(rest);
      var n = 0;
      function next() {
        if (!speaking || n >= chunks.length) { setIdle(); return; }
        var utter = new SpeechSynthesisUtterance(chunks[n++]);
        var voice = pickVoice();
        if (voice) { utter.voice = voice; utter.lang = voice.lang || "en-GB"; }
        else utter.lang = "en-GB";
        utter.rate = 0.92;
        utter.pitch = 0.96;
        utter.onend = next;
        utter.onerror = setIdle;
        try { synth.speak(utter); } catch (err) { setIdle(); }
      }
      setOn();
      next();
      keeper = setInterval(function () {
        try { if (synth.speaking) synth.resume(); } catch (err) {}
      }, 8000);
    });

    if (!window.__idlListenUnloadBound) {
      window.__idlListenUnloadBound = true;
      window.addEventListener("beforeunload", stopSpeaking);
      window.addEventListener("pagehide", stopSpeaking);
    }

    row.appendChild(btn);
    parent.appendChild(row);
  }

  if (window.speechSynthesis) {
    try {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.onvoiceschanged = function () {
        try { window.speechSynthesis.getVoices(); } catch (e) {}
      };
    } catch (e) {}
  }

  function noteHref(it) {
    var slug = String(it.slug || "").trim();
    if (slug) return "/notes/" + encodeURIComponent(slug) + "/";
    if (it.id != null) return "/notes/read/?id=" + encodeURIComponent(String(it.id));
    return "";
  }

  function noteShareUrl(it) {
    var path = noteHref(it);
    if (!path) return "https://idluminescent.co.za/notes/";
    return "https://idluminescent.co.za" + path;
  }

  function renderNotes(box, items) {
    box.textContent = "";
    var head = el("p", "label", "More notes");
    box.appendChild(head);
    items.forEach(function (it) {
      var href = noteHref(it);
      var card = el("div", "post api-card-stack");
      var body = el("div");
      if (href) {
        var titleLink = document.createElement("a");
        titleLink.href = href;
        titleLink.style.textDecoration = "none";
        titleLink.style.color = "inherit";
        titleLink.appendChild(el("h3", null, it.title));
        body.appendChild(titleLink);
      } else {
        body.appendChild(el("h3", null, it.title));
      }
      var subtitle = String(it.subtitle || it.subheading || it.dek || "").trim();
      if (subtitle) body.appendChild(el("p", "api-card-sub", subtitle));
      var pics = imageList(it);
      if (pics.length) {
        var thumbWrap = document.createElement(href ? "a" : "div");
        if (href) thumbWrap.href = href;
        thumbWrap.className = "api-thumb";
        var img = document.createElement("img");
        img.src = pics[0];
        img.alt = "";
        img.loading = "lazy";
        thumbWrap.appendChild(img);
        body.appendChild(thumbWrap);
      }
      var ex = shortExcerpt(it);
      if (ex) body.appendChild(el("p", null, ex));
      var meta = metaLine(it);
      if (meta) body.appendChild(meta);
      if (href) {
        var open = document.createElement("a");
        open.href = href;
        open.className = "btn btn-line btn-sm";
        open.textContent = "Read note";
        body.appendChild(open);
      }
      addListenButton(body, it);
      addShareButton(body, it, noteShareUrl(it));
      card.appendChild(body);
      box.appendChild(card);
    });
  }

  function initNotes(box) {
    setStatus(box, "Loading more notes…", false);
    fetchItems(ENDPOINTS.notes).catch(function (err) {
      var msg = String((err && (err.apiError || err.message)) || "").toLowerCase();
      if (err && (err.status === 404 || msg.indexOf("unknown") !== -1)) return fetchItems(API + "api/public/note");
      throw err;
    }).then(function (items) {
      var more = dedupe(items, "notes").sort(byNewest);
      if (!more.length) {
        setStatus(box, "No additional notes have been published yet. Check back soon.", false);
        return;
      }
      renderNotes(box, more);
    }).catch(function (err) {
      setStatus(box, friendlyApiError(err, "notes"), true);
    });
  }

  function findItem(items, slug, id) {
    var found = null;
    items.forEach(function (row) {
      if (found) return;
      if (slug && String(row.slug || "") === slug) found = row;
      else if (id && String(row.id) === String(id)) found = row;
    });
    return found;
  }

  function initNoteReader(box) {
    var params = new URLSearchParams(location.search || "");
    var slug = params.get("slug") || "";
    if (!slug) {
      var noteParts = location.pathname.replace(/\/+$/, "").split("/");
      if (noteParts[1] === "notes" && noteParts[2] && noteParts[2] !== "read") slug = decodeURIComponent(noteParts[2]);
    }
    var id = params.get("id") || "";
    setStatus(box, "Loading the note…", false);
    fetchItems(ENDPOINTS.notes).then(function (items) {
      var it = findItem(items, slug, id);
      if (!it) throw new Error("Note not found");
      box.textContent = "";
      var back = el("a", "crumb", "← Notes");
      back.href = "/notes/";
      box.appendChild(back);
      box.appendChild(el("h1", null, it.title));
      var ex = String(it.excerpt || "").trim();
      if (ex) box.appendChild(el("p", "dek", ex));
      var by = el("div", "byline");
      var img = document.createElement("img");
      img.src = "/brand/mark.jpg";
      img.alt = "";
      by.appendChild(img);
      var who = el("div");
      who.appendChild(el("b", null, "KC Chikolwa"));
      var d = fmtDate(it.created_at || it.published_at);
      if (d) who.appendChild(document.createTextNode(" · " + d));
      by.appendChild(who);
      box.appendChild(by);
      addListenButton(box, it);
      addShareButton(box, it, noteShareUrl(it));
      appendPlaced(box, it.content || "", placementList(it));
      appendPromo(box, it.book_promo);
      appendClose(box, it);
      try {
        setCanonical(noteShareUrl(it));
        document.title = String(it.title || "Note") + " — ID Luminescent Publishing";
        var ogTitle = document.querySelector('meta[property="og:title"]');
        if (ogTitle) ogTitle.setAttribute("content", String(it.title || "Note"));
        var ogDesc = document.querySelector('meta[property="og:description"]');
        if (ogDesc && ex) ogDesc.setAttribute("content", ex);
        var pic = imageList(it)[0];
        if (pic) {
          var ogImage = document.querySelector('meta[property="og:image"]');
          if (ogImage) ogImage.setAttribute("content", pic);
          var twImage = document.querySelector('meta[name="twitter:image"]');
          if (twImage) twImage.setAttribute("content", pic);
        }
      } catch (e) { /* ignore meta updates */ }
    }).catch(function (err) {
      box.textContent = "";
      var back = el("a", "crumb", "← Notes");
      back.href = "/notes/";
      box.appendChild(back);
      box.appendChild(el("h1", null, "We could not load this note"));
      box.appendChild(el("p", "dek", friendlyApiError(err, "notes")));
    });
  }

  function articleHref(it) {
    var slug = String(it.slug || "").trim();
    if (slug) return "/articles/" + encodeURIComponent(slug) + "/";
    if (it.id != null) return "/articles/read/?id=" + encodeURIComponent(String(it.id));
    return "";
  }

  function articleShareUrl(it) {
    var path = articleHref(it);
    if (!path) return "https://idluminescent.co.za/articles/";
    return "https://idluminescent.co.za" + path;
  }

  function renderArticles(box, items) {
    box.textContent = "";
    var head = el("p", "label", "More articles");
    box.appendChild(head);
    items.forEach(function (it) {
      var href = articleHref(it);
      var card = el("div", "post api-card-stack");
      var body = el("div");
      if (href) {
        var titleLink = document.createElement("a");
        titleLink.href = href;
        titleLink.style.textDecoration = "none";
        titleLink.style.color = "inherit";
        titleLink.appendChild(el("h3", null, it.title));
        body.appendChild(titleLink);
      } else {
        body.appendChild(el("h3", null, it.title));
      }
      var subtitle = String(it.subtitle || it.subheading || it.dek || "").trim();
      if (subtitle) body.appendChild(el("p", "api-card-sub", subtitle));
      var pics = imageList(it);
      if (pics.length) {
        var thumbWrap = document.createElement(href ? "a" : "div");
        if (href) thumbWrap.href = href;
        thumbWrap.className = "api-thumb";
        var img = document.createElement("img");
        img.src = pics[0];
        img.alt = "";
        img.loading = "lazy";
        thumbWrap.appendChild(img);
        body.appendChild(thumbWrap);
      }
      var ex = shortExcerpt(it);
      if (ex) body.appendChild(el("p", null, ex));
      var meta = metaLine(it);
      if (meta) body.appendChild(meta);
      if (href) {
        var open = document.createElement("a");
        open.href = href;
        open.className = "btn btn-line btn-sm";
        open.textContent = "Read article";
        body.appendChild(open);
      }
      addListenButton(body, it);
      addShareButton(body, it, articleShareUrl(it));
      card.appendChild(body);
      box.appendChild(card);
    });
  }

  function initArticles(box) {
    setStatus(box, "Loading more articles…", false);
    fetchItems(ENDPOINTS.articles).catch(function (err) {
      var msg = String((err && (err.apiError || err.message)) || "").toLowerCase();
      if (err && (err.status === 404 || msg.indexOf("unknown") !== -1)) return fetchItems(API + "api/public/article");
      throw err;
    }).then(function (items) {
      var more = dedupe(items, "articles").sort(byNewest);
      if (!more.length) {
        setStatus(box, "No additional articles have been published yet. Check back soon.", false);
        return;
      }
      renderArticles(box, more);
    }).catch(function (err) {
      setStatus(box, friendlyApiError(err, "articles"), true);
    });
  }

  function initReader(box) {
    var params = new URLSearchParams(location.search || "");
    var slug = params.get("slug") || "";
    if (!slug) {
      var articleParts = location.pathname.replace(/\/+$/, "").split("/");
      if (articleParts[1] === "articles" && articleParts[2] && articleParts[2] !== "read") slug = decodeURIComponent(articleParts[2]);
    }
    var id = params.get("id") || "";
    setStatus(box, "Loading the article…", false);
    fetchItems(ENDPOINTS.articles).then(function (items) {
      var it = findItem(items, slug, id);
      if (!it) throw new Error("Article not found");
      box.textContent = "";
      var back = el("a", "crumb", "← Articles");
      back.href = "/articles/";
      box.appendChild(back);
      box.appendChild(el("h1", null, it.title));
      var ex = String(it.excerpt || "").trim();
      if (ex) box.appendChild(el("p", "dek", ex));
      var by = el("div", "byline");
      var img = document.createElement("img");
      img.src = "/brand/mark.jpg";
      img.alt = "";
      by.appendChild(img);
      var who = el("div");
      who.appendChild(el("b", null, "KC Chikolwa"));
      var d = fmtDate(it.created_at || it.published_at);
      if (d) who.appendChild(document.createTextNode(" · " + d));
      by.appendChild(who);
      box.appendChild(by);
      addListenButton(box, it);
      addShareButton(box, it, articleShareUrl(it));
      appendPlaced(box, it.content || "", placementList(it).slice(0, 2));
      appendPromo(box, it.book_promo);
      appendClose(box, it);
      appendArticleSignup(box);
      try {
        setCanonical(articleShareUrl(it));
        document.title = String(it.title || "Article") + " — ID Luminescent Publishing";
      } catch (e) { /* ignore */ }
    }).catch(function (err) {
      box.textContent = "";
      var back = el("a", "crumb", "← Articles");
      back.href = "/articles/";
      box.appendChild(back);
      box.appendChild(el("h1", null, "We could not load this article"));
      box.appendChild(el("p", "dek", friendlyApiError(err, "articles")));
    });
  }

  function ensureSenderScript() {
    if (window.sender || document.querySelector('script[src*="cdn.sender.net"]')) return;
    (function (s, e, n, d, er) {
      s["Sender"] = er;
      s[er] = s[er] || function () { (s[er].q = s[er].q || []).push(arguments); };
      s[er].l = 1 * new Date();
      s[er].on = function (event, callback) {
        s[er].listeners = s[er].listeners || {};
        (s[er].listeners[event] = s[er].listeners[event] || []).push(callback);
      };
      var a = e.createElement(n), m = e.getElementsByTagName(n)[0];
      a.async = 1;
      a.src = d;
      if (m && m.parentNode) m.parentNode.insertBefore(a, m);
      else e.head.appendChild(a);
    })(window, document, "script", "https://cdn.sender.net/accounts_resources/universal.js", "sender");
    try { window.sender("2fce9b847d0633"); } catch (e) { /* ignore */ }
  }

  function appendArticleSignup(parent) {
    if (!parent || parent.querySelector(".api-signup")) return;
    ensureSenderScript();
    var box = el("aside", "api-signup");
    box.appendChild(el("h2", null, "Enjoyed this reflection?"));
    box.appendChild(el("p", null, "Receive new reflections on love, relationships, identity and the human experience directly in your inbox."));
    var form = el("div");
    form.className = "sender-form-field";
    form.setAttribute("data-sender-form-id", "bmZr3O");
    form.style.textAlign = "left";
    box.appendChild(form);
    parent.appendChild(box);
  }

  function letterHref(it) {
    var slug = String(it.slug || "").trim();
    if (slug) return "/newsletter/" + encodeURIComponent(slug) + "/";
    if (it.id != null) return "/newsletter/read/?id=" + encodeURIComponent(String(it.id));
    return "";
  }

  function letterShareUrl(it) {
    var path = letterHref(it);
    if (!path) return "https://idluminescent.co.za/newsletter/";
    return "https://idluminescent.co.za" + path;
  }

  function renderReflections(box, items) {
    box.textContent = "";
    var head = el("p", "label", "Letters");
    box.appendChild(head);
    items.forEach(function (it) {
      var href = letterHref(it);
      var card = el("div", "post api-card-stack");
      var body = el("div");
      if (href) {
        var titleLink = document.createElement("a");
        titleLink.href = href;
        titleLink.style.textDecoration = "none";
        titleLink.style.color = "inherit";
        titleLink.appendChild(el("h3", null, it.title));
        body.appendChild(titleLink);
      } else {
        body.appendChild(el("h3", null, it.title));
      }
      var pics = imageList(it);
      if (pics.length) {
        var thumbWrap = document.createElement(href ? "a" : "div");
        if (href) thumbWrap.href = href;
        thumbWrap.className = "api-thumb";
        var img = document.createElement("img");
        img.src = pics[0];
        img.alt = "";
        img.loading = "lazy";
        thumbWrap.appendChild(img);
        body.appendChild(thumbWrap);
      }
      var ex = shortExcerpt(it);
      if (ex) body.appendChild(el("p", null, ex));
      var meta = metaLine(it);
      if (meta) body.appendChild(meta);
      if (href) {
        var open = document.createElement("a");
        open.href = href;
        open.className = "btn btn-line btn-sm";
        open.textContent = "Read letter";
        body.appendChild(open);
      }
      addListenButton(body, it);
      addShareButton(body, it, letterShareUrl(it));
      card.appendChild(body);
      box.appendChild(card);
    });
  }

  function initLetterReader(box) {
    var params = new URLSearchParams(location.search || "");
    var slug = params.get("slug") || "";
    if (!slug) {
      var parts = location.pathname.replace(/\/+$/, "").split("/");
      if (parts[1] === "newsletter" && parts[2] && parts[2] !== "read") slug = decodeURIComponent(parts[2]);
    }
    var id = params.get("id") || "";
    setStatus(box, "Loading the letter…", false);
    fetchItems(ENDPOINTS.newsletter).then(function (items) {
      var it = findItem(items, slug, id);
      if (!it) throw new Error("Letter not found");
      box.textContent = "";
      var back = el("a", "crumb", "← Newsletter");
      back.href = "/newsletter/";
      box.appendChild(back);
      box.appendChild(el("h1", null, it.title));
      var ex = String(it.excerpt || "").trim();
      if (ex) box.appendChild(el("p", "dek", ex));
      var by = el("div", "byline");
      var img = document.createElement("img");
      img.src = "/brand/mark.jpg";
      img.alt = "";
      by.appendChild(img);
      var who = el("div");
      who.appendChild(el("b", null, "KC Chikolwa"));
      var d = fmtDate(it.created_at || it.published_at);
      if (d) who.appendChild(document.createTextNode(" · " + d));
      by.appendChild(who);
      box.appendChild(by);
      addListenButton(box, it);
      addShareButton(box, it, letterShareUrl(it));
      appendPlaced(box, it.content || "", placementList(it).slice(0, 1));
      appendPromo(box, it.book_promo);
      appendClose(box, it);
      try {
        setCanonical(letterShareUrl(it));
        document.title = String(it.title || "Letter") + " — ID Luminescent Publishing";
      } catch (e) { /* ignore */ }
    }).catch(function (err) {
      box.textContent = "";
      var back = el("a", "crumb", "← Newsletter");
      back.href = "/newsletter/";
      box.appendChild(back);
      box.appendChild(el("h1", null, "We could not load this letter"));
      box.appendChild(el("p", "dek", friendlyApiError(err, "letters")));
    });
  }

  var mode = window.API_MODE, box = document.getElementById("api-box");
  if (!box) return;

  function homeHref(it, kind) {
    if (kind === "note") return noteHref(it) || "/notes/";
    return articleHref(it) || "/articles/";
  }

  function renderHome(box, items) {
    box.textContent = "";
    if (!items.length) {
      setStatus(box, "No new writing yet. Browse notes and articles.", false);
      return;
    }
    items.forEach(function (row) {
      var it = row.item;
      var kind = row.kind;
      var href = homeHref(it, kind);
      var card = document.createElement("a");
      card.className = "post";
      card.href = href;
      var left = el("div");
      left.appendChild(el("h3", null, it.title));
      var ex = shortExcerpt(it);
      if (ex) left.appendChild(el("p", null, ex));
      var meta = el("span", "meta");
      meta.appendChild(el("b", null, kind === "note" ? "Note" : "Article"));
      var d = fmtDate(it.created_at || it.published_at);
      if (d) meta.appendChild(document.createTextNode(" · " + d));
      left.appendChild(meta);
      card.appendChild(left);
      var pics = imageList(it);
      if (pics.length) {
        var thumb = el("div", "thumb");
        var img = document.createElement("img");
        img.src = pics[0];
        img.alt = "";
        img.loading = "lazy";
        img.style.width = "100%";
        img.style.height = "100%";
        img.style.objectFit = "cover";
        thumb.appendChild(img);
        card.appendChild(thumb);
      } else {
        var fallback = el("div", "thumb " + (kind === "note" ? "t1" : "t2"));
        fallback.textContent = kind === "note" ? "Note" : "Article";
        card.appendChild(fallback);
      }
      box.appendChild(card);
    });
    var more = el("p");
    more.style.marginTop = "21px";
    var a1 = document.createElement("a");
    a1.href = "/notes/";
    a1.className = "btn btn-line btn-sm";
    a1.textContent = "All notes";
    var a2 = document.createElement("a");
    a2.href = "/articles/";
    a2.className = "btn btn-line btn-sm";
    a2.style.marginLeft = "10px";
    a2.textContent = "All articles";
    more.appendChild(a1);
    more.appendChild(a2);
    box.appendChild(more);
  }

  function initHome(box) {
    setStatus(box, "Loading latest writing…", false);
    Promise.all([
      fetchItems(ENDPOINTS.notes).catch(function () { return []; }),
      fetchItems(ENDPOINTS.articles).catch(function () { return []; })
    ]).then(function (results) {
      var notes = dedupe(results[0] || [], "notes").map(function (it) {
        return { kind: "note", item: it, t: Date.parse(it.created_at || it.published_at || 0) || 0 };
      });
      var articles = dedupe(results[1] || [], "articles").map(function (it) {
        return { kind: "article", item: it, t: Date.parse(it.created_at || it.published_at || 0) || 0 };
      });
      var merged = notes.concat(articles).sort(function (a, b) { return b.t - a.t; }).slice(0, 5);
      renderHome(box, merged);
    }).catch(function () {
      setStatus(box, "We could not load the latest writing just now.", true);
    });
  }
function initReflections(box) {
    setStatus(box, "Loading letters…", false);
    fetchItems(ENDPOINTS.reflections).catch(function (err) {
      var msg = String((err && (err.apiError || err.message)) || "").toLowerCase();
      if (err && (err.status === 404 || msg.indexOf("unknown") !== -1)) return fetchItems(ENDPOINTS.newsletter);
      throw err;
    }).then(function (items) {
      var more = dedupe(items, "reflections").sort(byNewest);
      if (!more.length) {
        setStatus(box, "No letters have been published yet. Check back soon.", false);
        return;
      }
      renderReflections(box, more);
    }).catch(function (err) {
      setStatus(box, friendlyApiError(err, "reflections"), true);
    });
}
  ensureStyles();
  if (mode === "notes") initNotes(box);
  else if (mode === "articles") initArticles(box);
  else if (mode === "article") initReader(box);
  else if (mode === "note") initNoteReader(box);
  else if (mode === "reflections") initReflections(box);
  else if (mode === "letter") initLetterReader(box);
  else if (mode === "home") initHome(box);
})();
