/* ID Luminescent Publishing: public API connection (notes, articles, newsletter letters).
   API base: https://api.idluminescent.co.za/
   Public endpoints:
     /api/public/notes
     /api/public/articles
     /api/public/reflections
     /api/public/newsletter   (same letters)
   Notes list shows title + excerpt only; full note opens at /notes/<slug>/
   Articles list opens at /articles/<slug>/
   Letters list uses the same cards; full letter opens at /newsletter/<slug>/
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

  function fetchJson(url) {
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
      });
  }

  function publishedFilter(it) {
    if (!it || typeof it !== "object") return false;
    if (it.status != null && String(it.status).toLowerCase() !== "published") return false;
    return String(it.title || "").trim() !== "";
  }

  function fetchItems(url) {
    return fetchJson(url).then(function (data) {
      var list = data && Array.isArray(data.items) ? data.items
        : data && data.item && typeof data.item === "object" ? [data.item]
        : Array.isArray(data) ? data
        : [];
      return list.filter(publishedFilter);
    });
  }

  /* Public lists no longer include body text. Load one piece from the detail route. */
  function loadItem(kind, slug, id) {
    var base = ENDPOINTS[kind];
    if (!base) return Promise.reject(new Error("Unknown kind"));
    var attempts = [];
    if (slug) {
      attempts.push(base.replace(/\/?$/, "/") + encodeURIComponent(slug));
      attempts.push(base + (base.indexOf("?") === -1 ? "?" : "&") + "slug=" + encodeURIComponent(slug));
    }
    if (id) {
      attempts.push(base.replace(/\/?$/, "/") + encodeURIComponent(String(id)));
      attempts.push(base + (base.indexOf("?") === -1 ? "?" : "&") + "id=" + encodeURIComponent(String(id)));
    }
    function tryNext(i) {
      if (i >= attempts.length) {
        return fetchItems(base).then(function (items) {
          var it = findItem(items, slug, id);
          if (!it) throw new Error("Not found");
          return it;
        });
      }
      return fetchJson(attempts[i]).then(function (data) {
        var it = data && data.item && typeof data.item === "object" ? data.item
          : data && Array.isArray(data.items) ? findItem(data.items, slug, id)
          : data && data.title ? data
          : null;
        if (it && publishedFilter(it)) return it;
        return tryNext(i + 1);
      }).catch(function () {
        return tryNext(i + 1);
      });
    }
    return tryNext(0);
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
        var href = cta[3].replace(/[)\]}.,;:]+$/, "");
        var button = document.createElement("a");
        button.className = "btn btn-glow btn-sm api-letter-btn";
        button.href = href;
        button.textContent = cta[1].trim() + " — " + cta[2].trim();
        if (href.indexOf("idluminescent.co.za") === -1) {
          button.target = "_blank";
          button.rel = "noopener noreferrer";
        }
        parent.appendChild(button);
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

  function dedupe(items, kind) {
    var seenSlug = {}, seenTitle = {}, seenId = {};
    var man = MANUAL[kind] || { slugs: [], titles: [] };
    man.slugs.forEach(function (s) { seenSlug[s] = 1; });
    man.titles.forEach(function (t) { seenTitle[t] = 1; });
    /* Letters often share a series title ("The Luminescent Letter"). Dedupe by
       slug/id only so each edition still appears. */
    var titleDedupe = kind !== "reflections" && kind !== "newsletter";
    return items.filter(function (it) {
      var slug = String(it.slug || "").toLowerCase(), title = norm(it.title), id = it.id != null ? String(it.id) : "";
      if (slug && seenSlug[slug]) return false;
      if (id && seenId[id]) return false;
      if (titleDedupe && title && seenTitle[title]) return false;
      if (slug) seenSlug[slug] = 1;
      if (titleDedupe && title) seenTitle[title] = 1;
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

  function dateEl(it, prefix) {
    var raw = it.created_at || it.published_at || "";
    var label = fmtDate(raw);
    if (!label) return null;
    var t = document.createElement("time");
    t.className = "date";
    var d = new Date(raw);
    if (!isNaN(d.getTime())) t.setAttribute("datetime", d.toISOString());
    t.textContent = (prefix ? prefix + " \u00b7 " : "") + label;
    return t;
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
      + ":root{--s1:13px;--s2:21px;--s3:34px;--s4:55px;--s5:89px;--phi:1.618}"
      + ".api-figure{margin:var(--s2,21px) 0 var(--s3,34px)}"
      + ".api-promo{display:grid;grid-template-columns:112px 1fr;gap:var(--s2,21px);align-items:center;margin-top:var(--s3,34px);padding:var(--s2,21px);border-radius:var(--s2,21px);background:#3a332c;color:#f6f1e6}"
      + ".api-promo-cover{width:112px;aspect-ratio:1 / 1.618;height:auto;object-fit:cover;border-radius:8px;background:#efe8da}"
      + ".api-promo h4{font-size:21px;margin:0 0 var(--s1,13px);line-height:calc(1.618 / 1.4);color:#f6f1e6}"
      + ".api-promo p{margin:0 0 var(--s2,21px);color:#f6f1e6;font-size:13px;line-height:1.618}"
      + ".api-promo-kicker{font-family:Inter,Arial,sans-serif;font-size:13px;letter-spacing:.16em;text-transform:uppercase;font-weight:800;color:#e7c27a;margin:0 0 var(--s1,13px)}"
      + ".api-promo a{display:inline-flex;align-items:center;justify-content:center;min-height:var(--s3,34px);padding:0 var(--s2,21px);background:#f6f1e6;color:#2b2622;text-decoration:none;font-family:Inter,Arial,sans-serif;font-weight:800;font-size:13px;line-height:1;border-radius:var(--s3,34px);box-sizing:border-box}"
      + ".post.api-card-stack{display:flex;flex-direction:column;gap:var(--s1,13px)}"
      + ".post.api-card-stack > *{order:0 !important;grid-area:auto !important;float:none !important}"
      + ".post.api-card-stack > div{display:block}"
      + ".post .api-card-sub{margin:0;color:var(--soft,#6b5e4e);font-size:13px;line-height:1.618}"
      + ".post.api-card-stack .date{display:block;margin:0;font-family:var(--sans,Inter,Arial,sans-serif);font-size:13px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--soft,#6b5e4e)}"
      + ".post .api-thumb{border-radius:13px;overflow:hidden;background:#efe8da;display:block;text-decoration:none;margin:0;width:100%;aspect-ratio:1.618 / 1}"
      + ".post .api-thumb img{width:100%;height:100%;object-fit:cover;aspect-ratio:1.618 / 1;display:block}"
      + ".api-list .post.api-feed-card .api-thumb,.post.api-feed-card .api-thumb{position:relative !important;display:block !important;width:calc(100% - 26px) !important;margin:13px 13px 0 !important;aspect-ratio:1.618 / 1 !important;border-radius:13px !important;overflow:hidden !important;flex:0 0 auto !important}"
      + ".api-list .post.api-feed-card .api-thumb img,.post.api-feed-card .api-thumb img{width:100% !important;height:100% !important;object-fit:cover !important;aspect-ratio:auto !important;border-radius:0 !important;display:block !important}"
      + ".post.api-feed-card .api-card-title-on{position:absolute;left:0;right:0;bottom:0;z-index:2;display:block;padding:34px 21px 13px;background:linear-gradient(to top,rgba(36,31,27,.28) 0%,rgba(36,31,27,.08) 50%,rgba(36,31,27,0) 100%);pointer-events:none}"
      + ".post.api-feed-card .api-card-title-on h3{margin:0 !important;color:#fbf8f0 !important;background:transparent !important;font-size:26px;line-height:1.15;font-weight:800;text-shadow:0 1px 8px rgba(36,31,27,.4)}"
      + ".api-list .post.api-feed-card .api-card-body,.api-feed-card .api-card-body{position:relative !important;z-index:1 !important;margin:0 !important;background:#fbf8f0 !important}"
      + "@media (prefers-color-scheme: dark){.api-list .post.api-feed-card .api-card-body,.api-feed-card .api-card-body{background:#2a2420 !important}}"
      + ".post.api-card-stack .api-thumb-fallback{display:flex;align-items:center;justify-content:center;height:auto;font-family:var(--sans,Inter,Arial,sans-serif);font-size:13px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#6b5e4e}"
      + ".post.api-card-stack .api-read{align-self:flex-start;margin-top:0}"
      + ".api-actions{display:flex !important;flex-direction:row !important;flex-wrap:wrap !important;align-items:center !important;gap:var(--s1,13px) 0 !important;margin:var(--s2,21px) 0 0 !important}"
      + ".api-actions > *{margin:0 !important;flex:0 0 auto !important}"
      + ".api-actions > * + *{margin-left:var(--s1,13px) !important}"
      + ".api-actions .btn,.api-actions .api-read,.api-actions .api-share,.api-actions .api-listen,.api-listen-row .api-listen{display:inline-flex !important;align-items:center !important;justify-content:center !important;min-height:var(--s3,34px) !important;padding:0 var(--s2,21px) !important;border-radius:var(--s3,34px) !important;font:800 13px/1 var(--sans,Inter,Arial,sans-serif) !important;letter-spacing:.02em !important;box-sizing:border-box !important;margin:0 !important;width:auto !important;max-width:100% !important;white-space:nowrap !important;text-decoration:none !important;float:none !important}"
      + ".api-share{appearance:none;color:var(--flame,#8a5a32);background:transparent;border:1px solid var(--line,#c4b39a);cursor:pointer}"
      + ".api-share:hover{background:var(--wash,#f6f1e6)}"
      + ".post .btn{margin-top:var(--s2,21px)}"
      + ".post.api-card-stack .btn{margin-top:0}"
      + ".api-body{max-width:61.8ch}"
      + ".api-body .api-subhead,.api-body h2.api-subhead{font-weight:800;font-size:34px;line-height:calc(1.618 / 1.4);margin:var(--s3,34px) 0 var(--s1,13px);letter-spacing:-.01em;color:var(--ink,#2b2622)}"
      + ".api-body h3.api-subhead{font-weight:800;font-size:21px;line-height:1.3;margin:var(--s2,21px) 0 var(--s1,13px);color:var(--ink,#2b2622)}"
      + ".api-body p.api-text{margin:0 0 var(--s2,21px);white-space:pre-line;overflow-wrap:anywhere;font-size:21px;line-height:1.618}"
      + ".api-body p.api-text strong{font-weight:800}"
      + ".api-listen-row{display:flex;flex-wrap:wrap;gap:var(--s1,13px);align-items:center;margin:var(--s2,21px) 0 var(--s3,34px)}"
      + ".api-listen{appearance:none;color:#f6f1e6;background:#5b3f2a;border:none;cursor:pointer}"
      + ".api-listen:hover{background:#46301f}"
      + ".api-listen.is-on{background:#8a5a2b}"
      + ".api-listen[disabled]{opacity:.5;cursor:not-allowed}"
      + ".api-signup{margin:var(--s4,55px) 0 var(--s3,34px);padding:var(--s3,34px) var(--s2,21px);border-radius:var(--s2,21px);background:var(--wash,#f6f1e6);border:1px solid var(--line,#c4b39a)}"
      + ".api-signup h2{font-size:34px;margin:0 0 var(--s1,13px);line-height:calc(1.618 / 1.4)}"
      + ".api-signup p{margin:0 0 var(--s2,21px);color:var(--soft,#6b5e4e);font-size:21px;line-height:1.618}"
      + "#api-box > h1{font-size:55px;line-height:calc(1.618 / 1.5);margin:0 0 var(--s2,21px);letter-spacing:-.02em}"
      + "#api-box > .dek{font-size:21px;line-height:1.618;margin:0 0 var(--s3,34px)}"
      + "#api-box > .byline{margin:0 0 var(--s3,34px)}"
      + "@media(max-width:700px){#api-box > h1{font-size:34px}}"
      + ".post-page ul.api-list-items,.api-body ul.api-list-items{list-style:disc !important;display:block !important;margin:0 0 var(--s2,21px) !important;padding-left:1.35em !important;gap:0 !important}"
      + ".post-page ol.api-list-items,.api-body ol.api-list-items{list-style:decimal !important;display:block !important;margin:0 0 var(--s2,21px) !important;padding-left:1.35em !important;gap:0 !important}"
      + ".post-page .api-list-items li,.api-body .api-list-items li{display:list-item !important;margin:0 0 var(--s1,13px) !important;font-size:21px;line-height:1.618}"
      + "@media(max-width:600px){.api-promo{grid-template-columns:1fr}.api-promo-cover{width:100%;height:220px}}"
      + "a.api-letter-btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--s3,34px);padding:0 var(--s2,21px);border-radius:var(--s3,34px);max-width:100%;margin:var(--s1,13px) 0 var(--s3,34px);text-decoration:none;box-sizing:border-box}"
      + ".pub-credits{display:block!important;margin:var(--s4,55px) auto 0!important;padding:var(--s3,34px) 0 var(--s1,13px)!important;max-width:61.8ch;border-top:1px solid #c4b39a!important;color:#2b2622!important;font-size:13px!important;line-height:1.618!important;text-align:left!important}"
      + ".pub-credits .pub-credits__block+.pub-credits__block{margin-top:var(--s3,34px)!important}"
      + ".pub-credits .pub-credits__heading{margin:0 0 var(--s1,13px)!important;font-family:Inter,Arial,sans-serif!important;font-weight:800!important;font-size:13px!important;letter-spacing:.14em!important;text-transform:uppercase!important;color:#8a5a32!important;font-style:normal!important}"
      + ".pub-credits .pub-credits__line{margin:0 0 var(--s1,13px)!important;display:flex!important;flex-wrap:wrap!important;align-items:baseline!important;gap:var(--s1,13px)!important}"
      + ".pub-credits .pub-credits__line:last-child{margin-bottom:0!important}"
      + ".pub-credits .pub-credits__label{color:#6b5e4e!important;font-style:italic!important;white-space:nowrap!important;font-weight:400!important}"
      + ".pub-credits .pub-credits__value{color:#2b2622!important;font-style:normal!important}"
      + ".pub-credits .pub-credits__divider{border:0!important;border-top:1px solid #c4b39a!important;margin:var(--s3,34px) 0!important;opacity:.8!important}"
      + ".pub-credits .pub-credits__sponsor{display:inline-flex!important;align-items:center!important;gap:var(--s1,13px)!important;text-decoration:none!important;color:inherit!important}"
      + ".pub-credits a.pub-credits__sponsor:hover .pub-credits__sponsor-name{text-decoration:underline!important;text-underline-offset:2px!important}"
      + ".pub-credits .pub-credits__logo{display:inline-block!important;height:var(--s3,34px)!important;width:auto!important;max-width:9rem!important;object-fit:contain!important;vertical-align:middle!important;background:#fff!important;border-radius:4px!important;padding:2px 4px!important;filter:none!important}"
      + ".pub-credits .pub-credits__sponsor-name{font-weight:800!important;color:#2b2622!important;font-style:normal!important}"
      + "@media(max-width:600px){.pub-credits{margin-top:2rem!important;padding-top:1.25rem!important;font-size:.9rem!important}.pub-credits .pub-credits__line{flex-direction:column!important;gap:.15rem!important}.pub-credits .pub-credits__label{white-space:normal!important}.pub-credits .pub-credits__logo{height:1.75rem!important;max-width:7rem!important}}";
    document.head.appendChild(s);
  }

  function ensureCardStyles() {
    if (document.getElementById("api-card-style")) return;
    var s = document.createElement("style");
    s.id = "api-card-style";
    s.textContent =
      ".post.api-feed-card{display:grid!important;grid-template-columns:38.2% 1fr!important;align-items:stretch!important;gap:0!important;height:auto!important;max-height:none!important;min-height:0!important;padding:34px!important;overflow:hidden!important;border-radius:21px!important}"
      + ".post.api-feed-card:not(:has(.api-thumb)){grid-template-columns:1fr!important}"
      + ".post.api-feed-card>.api-card-title-link,.post.api-feed-card>h3{grid-column:1 / -1!important;grid-row:1!important;display:block!important;padding:0 0 21px!important;margin:0!important;text-decoration:none!important;color:inherit!important;overflow:visible!important}"
      + ".post.api-feed-card h3{margin:0!important;font-size:34px!important;line-height:1.2!important;font-weight:800!important;letter-spacing:-.01em!important;overflow:visible!important}"
      + ".post.api-feed-card .api-thumb{grid-column:1!important;grid-row:2!important;position:relative!important;display:block!important;width:100%!important;height:100%!important;min-height:233px!important;margin:0!important;aspect-ratio:auto!important;border-radius:13px!important;overflow:hidden!important;background:#efe8da!important}"
      + ".post.api-feed-card .api-thumb img{position:absolute!important;inset:0!important;z-index:0!important;width:100%!important;height:100%!important;object-fit:cover!important;object-position:center top!important;display:block!important;border-radius:0!important}"
      + ".post.api-feed-card .api-card-on-pic{position:absolute!important;left:0!important;right:0!important;bottom:0!important;z-index:3!important;display:block!important;padding:34px 21px 13px!important;background:linear-gradient(to top,rgba(36,31,27,.55) 0%,rgba(36,31,27,.12) 55%,rgba(36,31,27,0) 100%)!important;pointer-events:none!important}"
      + ".post.api-feed-card .api-card-on-pic .api-card-sub{margin:0!important;color:#fbf8f0!important;font-size:21px!important;line-height:1.618!important;opacity:1!important;text-shadow:0 1px 8px rgba(36,31,27,.45)!important}"
      + ".post.api-feed-card .api-card-body{grid-column:2!important;grid-row:2!important;position:static!important;z-index:auto!important;margin:0!important;padding:0 0 0 34px!important;background:transparent!important;display:flex!important;flex-direction:column!important;justify-content:flex-start!important;gap:13px!important;height:auto!important;max-height:none!important;overflow:visible!important}"
      + ".post.api-feed-card:not(:has(.api-thumb)) .api-card-body{grid-column:1!important;grid-row:2!important;padding:0!important}"
      + ".post.api-feed-card .api-card-brand{display:flex!important;align-items:center!important;gap:13px!important;margin:0!important}"
      + ".post.api-feed-card .api-card-brand-mark{width:34px!important;height:34px!important;border-radius:50%!important;object-fit:cover!important;flex:0 0 auto!important;display:block!important}"
      + ".post.api-feed-card .api-card-brand-copy{display:flex!important;flex-direction:column!important;min-width:0!important}"
      + ".post.api-feed-card .api-card-brand-name{font:800 13px/1.618 var(--sans,Inter,Arial,sans-serif)!important;letter-spacing:.02em!important}"
      + ".post.api-feed-card .api-card-brand-meta{font:600 13px/1.618 var(--sans,Inter,Arial,sans-serif)!important;letter-spacing:.08em!important;text-transform:uppercase!important;opacity:.7!important}"
      + ".post.api-feed-card .api-card-title-link{display:block!important;text-decoration:none!important;color:inherit!important}"
      + ".post.api-feed-card .api-card-sub{margin:0!important;font-size:21px!important;line-height:1.618!important;opacity:.8!important}"
      + ".post.api-feed-card .api-card-excerpt{margin:0!important;font-size:21px!important;line-height:1.618!important;display:-webkit-box!important;-webkit-box-orient:vertical!important;-webkit-line-clamp:3!important;line-clamp:3!important;overflow:hidden!important;opacity:.86!important}"
      + ".post.api-feed-card .api-actions{position:static!important;inset:auto!important;top:auto!important;right:auto!important;bottom:auto!important;left:auto!important;transform:none!important;display:flex!important;flex-direction:row!important;flex-wrap:wrap!important;gap:13px!important;margin:13px 0 0!important;padding:0!important;background:none!important;border-top:0!important;width:auto!important}"
      + ".post.api-feed-card .api-actions>*{margin:0!important;flex:0 0 auto!important}"
      + ".post.api-feed-card .api-actions>*+*{margin-left:0!important}"
      + ".post.api-feed-card .api-actions .btn,.post.api-feed-card .api-actions .api-read,.post.api-feed-card .api-actions .api-listen,.post.api-feed-card .api-actions .api-share{display:inline-flex!important;align-items:center!important;justify-content:center!important;min-height:34px!important;padding:0 21px!important;border-radius:34px!important;font:800 13px/1 var(--sans,Inter,Arial,sans-serif)!important;letter-spacing:.02em!important;box-sizing:border-box!important}"
      + ".api-note{display:flex!important;flex-direction:column!important;gap:13px!important;margin:0 0 34px!important;padding:34px!important;border-radius:21px!important;background:transparent!important;border:1px solid var(--line,#c4b39a)!important}"
      + ".api-note:last-child{margin-bottom:0!important}"
      + ".api-note>h3{margin:0!important;font-size:34px!important;line-height:1.2!important;font-weight:800!important;letter-spacing:-.01em!important}"
      + ".api-note>.meta{display:block!important;margin:0!important;font:800 13px/1.618 var(--sans,Inter,Arial,sans-serif)!important;letter-spacing:.12em!important;text-transform:uppercase!important;color:var(--soft,#6b5e4e)!important}"
      + ".api-note .api-actions{margin:0!important}"
      + ".api-note .api-body{max-width:61.8ch!important}"
      + ".api-note .api-body p.api-text{font-size:21px!important;line-height:1.618!important;margin:0 0 21px!important}"
      + ".api-note .api-body p.api-text:last-child{margin-bottom:0!important}"
      + ".api-note .api-figure{margin:13px 0 21px!important}"
      + ".api-note .api-promo{margin-top:21px!important}"
      + ".api-note .pub-credits{margin-top:34px!important}"
      + "@media(max-width:860px){"
      + ".post.api-feed-card{grid-template-columns:1fr!important;padding:21px!important}"
      + ".post.api-feed-card>.api-card-title-link,.post.api-feed-card>h3,.post.api-feed-card .api-thumb,.post.api-feed-card .api-card-body,.post.api-feed-card:not(:has(.api-thumb)) .api-card-body{grid-column:1!important;grid-row:auto!important}"
      + ".post.api-feed-card>.api-card-title-link,.post.api-feed-card>h3{padding:0 0 13px!important}"
      + ".post.api-feed-card h3{font-size:21px!important}"
      + ".post.api-feed-card .api-thumb{height:auto!important;min-height:0!important;aspect-ratio:1.618/1!important}"
      + ".post.api-feed-card .api-thumb img{position:static!important;width:100%!important;height:100%!important}"
      + ".post.api-feed-card .api-card-body{padding:13px 0 0!important}"
      + ".post.api-feed-card .api-card-sub,.post.api-feed-card .api-card-excerpt{font-size:13px!important}"
      + ".post.api-feed-card .api-card-brand-mark{width:21px!important;height:21px!important}"
      + ".post.api-feed-card .api-actions>*{flex:1 1 0!important;min-width:0!important;min-height:44px!important;padding:0 13px!important}"
      + ".api-note{padding:21px!important;border-radius:13px!important;margin-bottom:21px!important}"
      + ".api-note>h3{font-size:21px!important}"
      + "}"
      + ".api-continue{display:inline-flex;align-items:center;justify-content:center;align-self:flex-start;margin-top:16px;min-height:44px;padding:0 24px;border:1px solid #3a332c;border-radius:999px;background:#3a332c;color:#f6f1e6;font:800 13px/1 Inter,Arial,sans-serif;letter-spacing:.04em;text-decoration:none;box-sizing:border-box;max-width:100%;white-space:nowrap}"
      + ".api-continue:hover{background:#2b2622;border-color:#2b2622;color:#f6f1e6}"
      + ".api-continue:focus-visible{outline:2px solid #8a5a32;outline-offset:3px}"
      + ".api-card-actions{display:flex;flex-direction:row;flex-wrap:nowrap;align-items:center;gap:8px;margin:12px 0 24px;padding:0 16px;box-sizing:border-box;max-width:100%;overflow:visible}"
      + ".api-card-actions .api-icon-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;flex:0 0 auto;min-width:44px;height:44px;padding:0 10px;border:1px solid #c4b39a;border-radius:999px;background:transparent;color:#6b5e4e;font:800 13px/1 Inter,Arial,sans-serif;line-height:1;cursor:pointer;box-sizing:border-box;text-decoration:none}"
      + ".api-card-actions .api-icon-btn:hover{color:#3a332c;border-color:#8a5a32;background:#f6f1e6}"
      + ".api-card-actions .api-icon-btn:focus-visible{outline:2px solid #8a5a32;outline-offset:2px}"
      + ".api-card-actions .api-icon{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px}"
      + ".api-card-actions .api-icon svg{display:block;width:20px;height:20px}"
      + ".api-card-actions .api-listen.is-on{color:#8a5a2b;border-color:#8a5a2b;background:#f6f1e6}"
      + ".api-card-actions .api-share.is-copied{color:#3a332c;border-color:#3a332c;background:#f6f1e6}"
      + ".api-card-actions .api-like.is-on{color:#a8452f;border-color:#a8452f}"
      + ".api-card-actions .api-like.is-on .api-icon svg{fill:currentColor}"
      + ".api-like-count{font:800 13px/1 Inter,Arial,sans-serif;min-width:0}"
      + ".api-like-count[hidden]{display:none}"
      + "body .api-list .post:has(+ .api-card-actions){margin-bottom:0 !important}"
      + ".api-list{padding-bottom:32px}"
      + "@media(max-width:860px){.api-card-actions{margin:12px 0 24px;padding:0 16px}.api-list{padding-bottom:calc(48px + env(safe-area-inset-bottom,0px))}}";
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

  /* First loose picture stays at the top; remaining ones sit mid-article. */
  function assignLoosePositions(paras, loose) {
    if (!loose.length) return { top: [], mid: [] };
    if (loose.length === 1) return { top: [loose[0]], mid: [] };
    var top = [loose[0]];
    var rest = loose.slice(1);
    var total = paras.length;
    var mid = rest.map(function (pic, index) {
      var after = Math.round(((index + 1) * total) / (rest.length + 1));
      if (after < 1) after = 1;
      if (after > total) after = total;
      return { url: pic.url, alt: pic.alt || "", after: after };
    });
    return { top: top, mid: mid };
  }

  function appendPlaced(parent, content, placements) {
    var pics = placements || [];
    var positioned = pics.filter(function (pic) {
      return pic.after !== null && pic.after !== undefined && Number(pic.after) >= 1;
    });
    var loose = pics.filter(function (pic) { return positioned.indexOf(pic) === -1; });
    var paras = splitParagraphs(content);
    if (!positioned.length && loose.length && paras.length) {
      var assigned = assignLoosePositions(paras, loose);
      loose = assigned.top;
      positioned = assigned.mid;
    }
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

  function creditsHasText(v) { return typeof v === "string" && v.trim() !== ""; }
  function creditsSponsorHas(s) { return !!s && (creditsHasText(s.company_name) || creditsHasText(s.logo_url)); }

  function creditsSponsorNode(sp) {
    var url = safeHttpUrl(sp.website_url);
    var wrap = document.createElement(url ? "a" : "span");
    wrap.className = "pub-credits__sponsor";
    if (url) { wrap.href = url; wrap.target = "_blank"; wrap.rel = "noopener sponsored"; }
    if (creditsHasText(sp.logo_url)) {
      var img = document.createElement("img");
      img.className = "pub-credits__logo";
      img.src = sp.logo_url.trim();
      img.alt = creditsHasText(sp.company_name) ? sp.company_name : "Sponsor";
      img.loading = "lazy";
      wrap.appendChild(img);
    }
    if (creditsHasText(sp.company_name)) wrap.appendChild(el("span", "pub-credits__sponsor-name", sp.company_name.trim()));
    return wrap;
  }

  function creditsLine(label, valueNode) {
    var p = el("p", "pub-credits__line");
    p.appendChild(el("span", "pub-credits__label", label));
    p.appendChild(valueNode);
    return p;
  }

  function appendAckSponsorship(parent, it) {
    if (!parent || !it) return;
    var ackMany = creditsHasText(it.ack_many_thanks) ? it.ack_many_thanks.trim() : "";
    var ackAnd = creditsHasText(it.ack_and_thanks) ? it.ack_and_thanks.trim() : "";
    var primary = creditsSponsorHas(it.sponsor_primary) ? it.sponsor_primary : null;
    var secondary = creditsSponsorHas(it.sponsor_secondary) ? it.sponsor_secondary : null;
    var showAck = !!(ackMany || ackAnd);
    var showSponsor = !!(primary || secondary);
    if (!showAck && !showSponsor) return;

    var section = el("section", "pub-credits");
    section.setAttribute("aria-label", "Acknowledgements and sponsorship");

    if (showAck) {
      var ack = el("div", "pub-credits__block pub-credits__ack");
      ack.appendChild(el("h2", "pub-credits__heading", "Acknowledgements"));
      if (ackMany) ack.appendChild(creditsLine("Many thanks to", el("span", "pub-credits__value", ackMany)));
      if (ackAnd) ack.appendChild(creditsLine("And thanks to", el("span", "pub-credits__value", ackAnd)));
      section.appendChild(ack);
    }

    if (showAck && showSponsor) section.appendChild(el("hr", "pub-credits__divider"));

    if (showSponsor) {
      var sp = el("div", "pub-credits__block pub-credits__sponsorship");
      sp.appendChild(el("h2", "pub-credits__heading", "Sponsorship"));
      if (primary) sp.appendChild(creditsLine("Sponsored by", creditsSponsorNode(primary)));
      if (secondary) sp.appendChild(creditsLine("And by", creditsSponsorNode(secondary)));
      section.appendChild(sp);
    }

    parent.appendChild(section);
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

  var ICONS = {
    headphones: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 14.5V12a8 8 0 0 1 16 0v2.5"/><rect x="2.6" y="13.6" width="4.6" height="7.2" rx="2.3"/><rect x="16.8" y="13.6" width="4.6" height="7.2" rx="2.3"/></svg>',
    share: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="17.5" cy="5.5" r="2.6"/><circle cx="6.5" cy="12" r="2.6"/><circle cx="17.5" cy="18.5" r="2.6"/><path d="M8.9 10.7l6.2-3.4"/><path d="M8.9 13.3l6.2 3.4"/></svg>',
    heart: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 20.4 4.6 13a4.7 4.7 0 0 1 6.6-6.7l.8.8.8-.8A4.7 4.7 0 0 1 19.4 13Z"/></svg>'
  };

  function iconSpan(name) {
    var s = document.createElement("span");
    s.className = "api-icon";
    s.setAttribute("aria-hidden", "true");
    s.innerHTML = ICONS[name] || "";
    return s;
  }

  // ---------------------------------------------------------------------
  // Sharing. One Share control, which opens a small inline menu: the device
  // share sheet where the browser supports it, plus the individual
  // destinations. Each choice is tagged with data-share so reader-beacon.js
  // records it. A click proves the reader started a share - never that a link
  // was delivered, opened or read.
  // ---------------------------------------------------------------------
  var SHARE_TARGETS = [
    { platform: "whatsapp", label: "WhatsApp" },
    { platform: "facebook", label: "Facebook" },
    { platform: "x", label: "X" },
    { platform: "email", label: "Email" },
    { platform: "copy_link", label: "Copy link" }
  ];

  /* Simple brand marks as inline SVG — no external image requests. */
  var SHARE_LOGOS = {
    native: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#241f1b" d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z"/></svg>',
    whatsapp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#25D366" d="M12.04 2C6.58 2 2.15 6.4 2.15 11.84c0 1.99.59 3.84 1.61 5.4L2 22l4.92-1.61a9.86 9.86 0 0 0 5.12 1.42h.01c5.46 0 9.89-4.4 9.89-9.84C21.94 6.4 17.5 2 12.04 2zm5.75 14.06c-.24.67-1.18 1.23-1.93 1.39-.51.11-1.18.2-3.43-.74-2.88-1.19-4.74-4.15-4.88-4.34-.14-.19-1.15-1.53-1.15-2.92 0-1.39.73-2.07.99-2.36.26-.29.57-.36.76-.36h.55c.17 0 .4-.06.62.48.24.58.81 2 .88 2.14.07.15.12.32.02.51-.1.19-.14.32-.28.49-.14.17-.3.38-.43.51-.14.14-.29.29-.12.56.17.28.74 1.22 1.59 1.98 1.1.97 2.02 1.27 2.3 1.42.29.14.45.12.62-.07.17-.19.72-.84.91-1.13.19-.29.38-.24.64-.14.26.1 1.66.78 1.95.92.28.14.47.21.54.33.07.12.07.69-.17 1.36z"/></svg>',
    facebook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#1877F2" d="M22 12.07C22 6.48 17.52 2 11.93 2S1.86 6.48 1.86 12.07c0 5.02 3.66 9.18 8.44 9.93v-7.02H7.9v-2.91h2.4V9.84c0-2.37 1.41-3.68 3.56-3.68 1.03 0 2.11.18 2.11.18v2.33h-1.19c-1.17 0-1.54.73-1.54 1.48v1.78h2.62l-.42 2.91h-2.2V22c4.78-.75 8.44-4.91 8.44-9.93z"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#241f1b" d="M18.24 2H21l-6.52 7.45L22.5 22h-6.9l-4.4-6.12L5.6 22H2.82l7.01-8.01L1.5 2h7.08l3.97 5.61L18.24 2zm-1.21 18h1.91L7.12 3.9H5.08L17.03 20z"/></svg>',
    email: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#80643e" d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5L4 8V6l8 5 8-5v2z"/></svg>',
    copy_link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#241f1b" d="M3.9 12a5 5 0 0 1 5-5h4v2h-4a3 3 0 1 0 0 6h4v2h-4a5 5 0 0 1-5-5zm5-1h6v2h-6v-2zm6.1-4h4a5 5 0 1 1 0 10h-4v-2h4a3 3 0 1 0 0-6h-4V7z"/></svg>'
  };

  function shareLogo(platform) {
    var wrap = document.createElement("span");
    wrap.className = "api-share-logo";
    wrap.setAttribute("aria-hidden", "true");
    wrap.innerHTML = SHARE_LOGOS[platform] || SHARE_LOGOS.native;
    return wrap;
  }

  function shareMenuLabel(platform, label) {
    var row = document.createDocumentFragment();
    row.appendChild(shareLogo(platform));
    var span = document.createElement("span");
    span.textContent = label;
    row.appendChild(span);
    return row;
  }

  var shareMenus = [];

  function closeShareMenus(except) {
    shareMenus.forEach(function (m) {
      if (m.wrap === except) return;
      if (m.menu.hidden) return;
      m.menu.hidden = true;
      m.btn.setAttribute("aria-expanded", "false");
    });
  }

  document.addEventListener("click", function (e) {
    shareMenus.forEach(function (m) {
      if (m.menu.hidden) return;
      if (m.wrap.contains(e.target)) return;
      m.menu.hidden = true;
      m.btn.setAttribute("aria-expanded", "false");
    });
  });

  function injectShareStyles() {
    if (document.getElementById("api-share-styles")) return;
    var s = document.createElement("style");
    s.id = "api-share-styles";
    /* Fixed panel colours so dark-mode --ink (light text) cannot wash out the menu. */
    s.textContent = ".api-share-wrap{position:relative;display:inline-flex}"
      + ".api-share-menu{position:absolute;z-index:40;top:calc(100% + 6px);left:0;min-width:188px;display:flex;flex-direction:column;padding:6px;background:#fffdf7;border:1px solid #c4b39a;border-radius:12px;box-shadow:0 10px 24px rgba(43,38,34,.22);color:#241f1b}"
      + ".api-share-menu[hidden]{display:none}"
      + ".api-share-item{appearance:none;background:transparent;border:0;display:flex;align-items:center;gap:10px;text-align:left;padding:9px 12px;border-radius:8px;font:600 14px/1.2 var(--sans,Inter,Arial,sans-serif);color:#241f1b !important;cursor:pointer;white-space:nowrap;width:100%;box-sizing:border-box}"
      + ".api-share-item:hover,.api-share-item:focus-visible{background:#efe8da;outline:none;color:#241f1b !important}"
      + ".api-share-logo{flex:0 0 20px;width:20px;height:20px;display:inline-flex;align-items:center;justify-content:center}"
      + ".api-share-logo svg{width:18px;height:18px;display:block}";
    document.head.appendChild(s);
  }

  function shareKindOf(it) {
    var kind = String((it && it.__kind) || "").toLowerCase();
    if (kind === "article" || kind === "note" || kind === "newsletter") return kind;
    var path = String(location.pathname || "");
    if (path.indexOf("/articles/") === 0) return "article";
    if (path.indexOf("/notes/") === 0) return "note";
    return "newsletter";
  }

  function shareDestination(platform, url, title, text) {
    var u = encodeURIComponent(url);
    var t = encodeURIComponent(title || "");
    var body = encodeURIComponent((text ? text + " " : "") + url);
    if (platform === "whatsapp") return "https://wa.me/?text=" + body;
    if (platform === "facebook") return "https://www.facebook.com/sharer/sharer.php?u=" + u;
    if (platform === "x") return "https://twitter.com/intent/tweet?url=" + u + "&text=" + t;
    if (platform === "email") return "mailto:?subject=" + t + "&body=" + u;
    return "";
  }

  function addShareButton(parent, it, url, opts) {
    opts = opts || {};
    injectShareStyles();
    var iconOnly = !!opts.iconOnly;
    var kind = opts.kind || shareKindOf(it);
    var slug = String((it && (it.slug || it.id)) || "").trim();
    var title = String((it && it.title) || "ID Luminescent Publishing");
    var text = String((it && (it.excerpt || it.title)) || "").trim();

    var wrap = document.createElement("span");
    wrap.className = "api-share-wrap";

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "api-share" + (iconOnly ? " api-icon-btn" : "");
    btn.setAttribute("aria-label", "Share this piece");
    btn.setAttribute("aria-haspopup", "true");
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("title", "Share");
    var label = null;
    if (iconOnly) {
      btn.appendChild(iconSpan("share"));
    } else {
      label = document.createElement("span");
      label.textContent = "Share";
      btn.appendChild(label);
    }

    var menu = document.createElement("span");
    menu.className = "api-share-menu";
    menu.setAttribute("role", "menu");
    menu.hidden = true;

    function close() {
      menu.hidden = true;
      btn.setAttribute("aria-expanded", "false");
    }

    function tagItem(item, platform) {
      item.setAttribute("data-share", platform);
      item.setAttribute("data-content-type", kind);
      item.setAttribute("data-content-slug", slug);
    }

    if (navigator.share) {
      var nativeBtn = document.createElement("button");
      nativeBtn.type = "button";
      nativeBtn.className = "api-share-item";
      nativeBtn.setAttribute("role", "menuitem");
      nativeBtn.appendChild(shareMenuLabel("native", "Share…"));
      tagItem(nativeBtn, "native");
      nativeBtn.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        close();
        navigator.share({ title: title, text: text, url: url }).catch(function () { /* reader dismissed */ });
      });
      menu.appendChild(nativeBtn);
    }

    SHARE_TARGETS.forEach(function (target) {
      var item = document.createElement("button");
      item.type = "button";
      item.className = "api-share-item";
      item.setAttribute("role", "menuitem");
      item.appendChild(shareMenuLabel(target.platform, target.label));
      tagItem(item, target.platform);
      if (target.platform === "copy_link") {
        item.addEventListener("click", function (e) {
          e.preventDefault();
          e.stopPropagation();
          close();
          copyShareLink(btn, url, label);
        });
      } else {
        var href = shareDestination(target.platform, url, title, text);
        item.addEventListener("click", function (e) {
          e.preventDefault();
          e.stopPropagation();
          close();
          if (target.platform === "email") window.location.href = href;
          else window.open(href, "_blank", "noopener,noreferrer");
        });
      }
      menu.appendChild(item);
    });

    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      var willOpen = menu.hidden;
      closeShareMenus(wrap);
      menu.hidden = !willOpen;
      btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
    });

    shareMenus.push({ wrap: wrap, menu: menu, btn: btn });
    wrap.appendChild(btn);
    wrap.appendChild(menu);
    parent.appendChild(wrap);
  }

  function copyShareLink(btn, url, label) {
    var done = function () {
      btn.classList.add("is-copied");
      btn.setAttribute("aria-label", "Link copied");
      btn.setAttribute("title", "Link copied");
      if (label) label.textContent = "Link copied";
      setTimeout(function () {
        btn.classList.remove("is-copied");
        btn.setAttribute("aria-label", "Share this piece");
        btn.setAttribute("title", "Share");
        if (label) label.textContent = "Share";
      }, 2000);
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

  function addListenButton(parent, it, intoRow, opts) {
    if (!parent) return;
    opts = opts || {};
    var iconOnly = !!opts.iconOnly;
    var row = el("div", "api-listen-row");
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "api-listen" + (iconOnly ? " api-icon-btn" : "");
    btn.setAttribute("aria-label", "Listen to this piece");
    btn.setAttribute("aria-pressed", "false");
    btn.setAttribute("title", "Listen to this piece");
    var label = null;
    if (iconOnly) {
      btn.appendChild(iconSpan("headphones"));
    } else {
      label = document.createElement("span");
      label.textContent = "Listen";
      btn.appendChild(label);
    }
    var speaking = false;
    var keeper = null;

    function canSpeak() {
      return !!(window.speechSynthesis && typeof window.SpeechSynthesisUtterance !== "undefined");
    }
    function setIdle() {
      speaking = false;
      if (keeper) { clearInterval(keeper); keeper = null; }
      if (label) label.textContent = "Listen";
      btn.classList.remove("is-on");
      btn.setAttribute("aria-pressed", "false");
      btn.setAttribute("aria-label", "Listen to this piece");
      btn.setAttribute("title", "Listen to this piece");
    }
    function setOn() {
      speaking = true;
      if (label) label.textContent = "Stop";
      btn.classList.add("is-on");
      btn.setAttribute("aria-pressed", "true");
      btn.setAttribute("aria-label", "Stop listening");
      btn.setAttribute("title", "Stop listening");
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

    if (intoRow) {
      parent.appendChild(btn);
      return;
    }
    row.appendChild(btn);
    parent.appendChild(row);
  }

  function addCardActions(parent, it, href, shareUrl, kind) {
    var row = el("div", "api-actions");
    if (href) {
      var open = document.createElement("a");
      open.href = href;
      open.className = "btn btn-line btn-sm api-read";
      open.textContent = "Read";
      row.appendChild(open);
    }
    addListenButton(row, it, true);
    if (shareUrl) addShareButton(row, it, shareUrl, { kind: kind });
    addLikeButton(row, it, kind);
    parent.appendChild(row);
  }

  function addContinueReading(parent, href) {
    if (!parent || !href) return;
    var a = document.createElement("a");
    a.href = href;
    a.className = "api-continue";
    a.textContent = "Continue Reading";
    parent.appendChild(a);
  }

  /* ---- Section C: Likes (C0–C7) ---- */
  var LIKES_URL = "https://api.idluminescent.co.za/api/public/likes";
  var LIKE_MIGRATE_FLAG = "idl:like:migrated:v1";

  function normalizeLikeKind(kind) {
    var k = String(kind || "").toLowerCase().trim();
    if (k === "article" || k === "articles") return "article";
    if (k === "note" || k === "notes") return "note";
    if (k === "newsletter" || k === "reflection" || k === "reflections" || k === "letter" || k === "letters") {
      return "newsletter";
    }
    return k || "unknown";
  }

  function likeKey(kind, it) {
    var k = normalizeLikeKind(kind);
    if (!it) return "idl:like:" + k + ":unknown";
    var slug = String(it.slug || "").trim();
    if (slug) return "idl:like:" + k + ":" + slug;
    if (it.id != null) return "idl:like:" + k + ":id:" + String(it.id);
    return "idl:like:" + k + ":" + String(it.title || "").trim().slice(0, 60).toLowerCase();
  }

  function legacyLikeKey(it) {
    if (!it) return "idl:like:unknown";
    var slug = String(it.slug || "").trim();
    if (slug) return "idl:like:" + slug;
    if (it.id != null) return "idl:like:id:" + String(it.id);
    return "idl:like:" + String(it.title || "").trim().slice(0, 60).toLowerCase();
  }

  function migrateLikeKeysOnce() {
    try {
      if (window.localStorage.getItem(LIKE_MIGRATE_FLAG)) return;
      window.localStorage.setItem(LIKE_MIGRATE_FLAG, "1");
    } catch (e) { /* ignore */ }
  }

  function readLikeState(kind, it) {
    migrateLikeKeysOnce();
    var key = likeKey(kind, it);
    try {
      var raw = window.localStorage.getItem(key);
      if (raw) {
        var v = JSON.parse(raw) || {};
        return { liked: !!v.liked };
      }
      /* One-time legacy fallback: copy liked flag into the kind-scoped key. */
      var legacy = legacyLikeKey(it);
      var lr = window.localStorage.getItem(legacy);
      if (lr) {
        var lv = JSON.parse(lr) || {};
        if (lv.liked) {
          writeLikeState(kind, it, { liked: true });
          return { liked: true };
        }
      }
      return { liked: false };
    } catch (e) {
      return { liked: false };
    }
  }

  function writeLikeState(kind, it, state) {
    try {
      window.localStorage.setItem(likeKey(kind, it), JSON.stringify({ liked: !!(state && state.liked) }));
    } catch (e) { /* ignore */ }
  }

  function serverLikeCount(it) {
    if (!it) return 0;
    var raw = it.like_count != null ? it.like_count : it.likes;
    return Math.max(0, parseInt(raw, 10) || 0);
  }

  function postLike(kind, it, liked) {
    /* Worker expects: { kind, slug|id, liked } — not publication_type. */
    var body = {
      kind: normalizeLikeKind(kind),
      liked: !!liked
    };
    var slug = it && String(it.slug || "").trim();
    if (slug) {
      body.slug = slug;
    } else if (it && it.id != null) {
      body.id = it.id;
    }
    return fetch(LIKES_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      credentials: "omit",
      body: JSON.stringify(body)
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok) {
          var err = new Error((data && data.error) || "like failed");
          err.status = response.status;
          throw err;
        }
        return data || {};
      });
    });
  }

  function addLikeButton(parent, it, kind) {
    if (!parent || !it) return;
    if (parent.querySelector(".api-like")) return;

    var k = normalizeLikeKind(kind);
    var countVal = serverLikeCount(it);
    var state = readLikeState(k, it);

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "api-like api-icon-btn";
    btn.appendChild(iconSpan("heart"));
    var count = document.createElement("span");
    count.className = "api-like-count";
    btn.appendChild(count);

    function paint() {
      var total = countVal;
      btn.classList.toggle("is-on", state.liked);
      btn.setAttribute("aria-pressed", state.liked ? "true" : "false");
      btn.setAttribute("aria-label", (state.liked ? "Unlike this piece" : "Like this piece") + (total ? ", " + total + " likes" : ""));
      btn.setAttribute("title", state.liked ? "Unlike" : "Like");
      count.textContent = total ? String(total) : "";
      count.hidden = !total;
    }

    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (btn.disabled) return;
      var next = !state.liked;
      var prevLiked = state.liked;
      var prevCount = countVal;
      state.liked = next;
      writeLikeState(k, it, state);
      /* Optimistic display only — final number comes from the server. */
      countVal = next ? countVal + 1 : Math.max(0, countVal - 1);
      paint();
      btn.disabled = true;
      postLike(k, it, next).then(function (data) {
        if (data && data.like_count != null) {
          countVal = Math.max(0, parseInt(data.like_count, 10) || 0);
          it.like_count = countVal;
        }
        if (data && typeof data.liked === "boolean") {
          state.liked = data.liked;
          writeLikeState(k, it, state);
        }
        paint();
      }).catch(function () {
        state.liked = prevLiked;
        countVal = prevCount;
        writeLikeState(k, it, state);
        paint();
      }).then(function () {
        btn.disabled = false;
      });
    });

    paint();
    parent.appendChild(btn);
  }

  function addCardActionBar(box, it, shareUrl, kind) {
    if (!box) return;
    /* One bar per card — do not use box.querySelector(".api-card-actions"),
       which stopped after the first card and hid symbols on the rest. */
    var bar = el("div", "api-card-actions");
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Actions for this piece");
    addListenButton(bar, it, true, { iconOnly: true });
    if (shareUrl) addShareButton(bar, it, shareUrl, { iconOnly: true, kind: kind });
    addLikeButton(bar, it, kind);
    box.appendChild(bar);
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

  function brandRow(it, kindLabel) {
    var row = el("div", "api-card-brand");
    var img = document.createElement("img");
    img.src = "/brand/mark.jpg";
    img.alt = "";
    img.className = "api-card-brand-mark";
    row.appendChild(img);
    var copy = el("div", "api-card-brand-copy");
    copy.appendChild(el("span", "api-card-brand-name", "ID Luminescent Publishing"));
    var metaBits = [];
    if (kindLabel) metaBits.push(kindLabel);
    var d = fmtDate(it.created_at || it.published_at);
    if (d) metaBits.push(d);
    if (metaBits.length) copy.appendChild(el("span", "api-card-brand-meta", metaBits.join(" · ")));
    row.appendChild(copy);
    return row;
  }

  function appendFeedCard(box, it, href, kindLabel, shareUrl, kind) {
    var card = el("div", "post api-card-stack api-feed-card");
    var pics = imageList(it);
    var subtitle = String(it.subtitle || it.subheading || it.dek || "").trim();
    var title = el("h3", null, it.title);
    if (href) {
      var titleLink = document.createElement("a");
      titleLink.href = href;
      titleLink.className = "api-card-title-link";
      titleLink.appendChild(title);
      card.appendChild(titleLink);
    } else {
      card.appendChild(title);
    }
    if (pics.length) {
      var thumbWrap = document.createElement(href ? "a" : "div");
      if (href) thumbWrap.href = href;
      thumbWrap.className = "api-thumb";
      var img = document.createElement("img");
      img.src = pics[0];
      img.alt = "";
      img.loading = "lazy";
      thumbWrap.appendChild(img);
      if (subtitle) {
        var cap = document.createElement("span");
        cap.className = "api-card-on-pic";
        cap.appendChild(el("p", "api-card-sub", subtitle));
        thumbWrap.appendChild(cap);
      }
      card.appendChild(thumbWrap);
    }
    var body = el("div", "api-card-body");
    body.appendChild(brandRow(it, kindLabel));
    if (!pics.length && subtitle) body.appendChild(el("p", "api-card-sub", subtitle));
    var ex = shortExcerpt(it);
    if (ex) body.appendChild(el("p", "api-card-excerpt", ex));
    if (href) addContinueReading(body, href);
    card.appendChild(body);
    box.appendChild(card);
    addCardActionBar(box, it, shareUrl || href || "", kind);
  }

  function renderNotes(box, items) {
    box.textContent = "";
    var head = el("p", "label", "More notes");
    box.appendChild(head);
    items.forEach(function (it) {
      appendFeedCard(box, it, noteHref(it), "Note", noteShareUrl(it), "note");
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
    ensureRelatedScript();
    var params = new URLSearchParams(location.search || "");
    var slug = params.get("slug") || "";
    if (!slug) {
      var noteParts = location.pathname.replace(/\/+$/, "").split("/");
      if (noteParts[1] === "notes" && noteParts[2] && noteParts[2] !== "read") slug = decodeURIComponent(noteParts[2]);
    }
    var id = params.get("id") || "";
    setStatus(box, "Loading the note…", false);
    loadItem("notes", slug, id).then(function (it) {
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
      addCardActions(box, it, "", noteShareUrl(it), "note");
      appendPlaced(box, it.content || "", placementList(it));
      appendPromo(box, it.book_promo);
      appendAckSponsorship(box, it);
      appendArticleSignup(box);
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

  function renderArticles(box, items) {
    box.textContent = "";
    var head = el("p", "label", "More articles");
    box.appendChild(head);
    items.forEach(function (it) {
      appendFeedCard(box, it, articleHref(it), "Article", articleShareUrl(it), "article");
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
    ensureRelatedScript();
    var params = new URLSearchParams(location.search || "");
    var slug = params.get("slug") || "";
    if (!slug) {
      var articleParts = location.pathname.replace(/\/+$/, "").split("/");
      if (articleParts[1] === "articles" && articleParts[2] && articleParts[2] !== "read") slug = decodeURIComponent(articleParts[2]);
    }
    var id = params.get("id") || "";
    setStatus(box, "Loading the article…", false);
    loadItem("articles", slug, id).then(function (it) {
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
      addCardActions(box, it, "", articleShareUrl(it), "article");
      appendPlaced(box, it.content || "", placementList(it));
      appendPromo(box, it.book_promo);
      appendAckSponsorship(box, it);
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
    /* Prefer the static #newsletter block (Sender only fills forms present at load). */
    if (document.querySelector("#newsletter .sender-form-field, section#newsletter")) return;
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
    /* Form is injected after first Sender scan — re-init so fields render. */
    function activateSenderForm() {
      try {
        if (typeof window.sender === "function") {
          window.sender("2fce9b847d0633");
        }
      } catch (e) { /* ignore */ }
    }
    activateSenderForm();
    setTimeout(activateSenderForm, 400);
    setTimeout(activateSenderForm, 1200);
  }

  function ensureRelatedScript() {
    if (window.LumineRelated || document.querySelector('script[src="/related.js"]')) return;
    var script = document.createElement("script");
    script.src = "/related.js";
    script.defer = true;
    document.head.appendChild(script);
  }

  function appendRelatedSlot(parent, type, slug) {
    if (!parent || !slug) return;
    ensureRelatedScript();
    var slot = el("div", "related-slot");
    slot.setAttribute("data-related-type", type);
    slot.setAttribute("data-related-slug", slug);
    parent.appendChild(slot);
  }

  function ensureLetterCardStyles() {
    if (document.getElementById("api-letter-card-styles")) return;
    var s = document.createElement("style");
    s.id = "api-letter-card-styles";
    /* Fixed cream palette — site dark mode must not invert letter card text. */
    s.textContent = ""
      + "#api-box.api-list{display:flex;flex-direction:column;gap:21px}"
      + "#api-box.api-list>.label{margin:0 0 8px;color:#494139}"
      + ".api-letter-wrap{display:flex;flex-direction:column;gap:13px;margin:0 0 8px}"
      + "#api-box .post.api-feed-card.api-letter-card{"
      + "display:flex!important;flex-direction:column!important;gap:0!important;"
      + "grid-template-columns:none!important;padding:21px!important;"
      + "background:#fffdf7!important;border:1px solid #c4b39a!important;"
      + "border-radius:21px!important;box-shadow:0 8px 24px rgba(36,31,27,.1)!important;"
      + "color:#241f1b!important}"
      + "#api-box .post.api-letter-card>.api-card-title-link,"
      + "#api-box .post.api-letter-card>h3,"
      + "#api-box .post.api-letter-card .api-thumb,"
      + "#api-box .post.api-letter-card .api-card-body,"
      + "#api-box .post.api-letter-card a{"
      + "grid-column:auto!important;grid-row:auto!important;width:100%!important;"
      + "color:#241f1b!important;background:transparent!important}"
      + "#api-box .post.api-letter-card>.api-card-title-link,"
      + "#api-box .post.api-letter-card>h3{padding:0 0 13px!important;text-decoration:none!important}"
      + "#api-box .post.api-letter-card h3{"
      + "font-size:clamp(22px,4vw,28px)!important;line-height:1.2!important;font-weight:700!important;"
      + "color:#241f1b!important;margin:0!important}"
      + "#api-box .post.api-letter-card .api-thumb{"
      + "position:relative!important;display:block!important;min-height:200px!important;"
      + "aspect-ratio:1.618/1!important;border-radius:13px!important;overflow:hidden!important;"
      + "margin:0 0 13px!important;background:#efe8da!important}"
      + "#api-box .post.api-letter-card .api-thumb img{"
      + "position:absolute!important;inset:0!important;width:100%!important;height:100%!important;"
      + "object-fit:cover!important;object-position:center!important}"
      + "#api-box .post.api-letter-card .api-card-body{"
      + "padding:0!important;display:flex!important;flex-direction:column!important;gap:13px!important;"
      + "background:transparent!important;color:#241f1b!important}"
      + "#api-box .post.api-letter-card .api-card-brand,"
      + "#api-box .post.api-letter-card .api-card-brand-copy,"
      + "#api-box .post.api-letter-card .api-card-brand-name,"
      + "#api-box .post.api-letter-card .api-card-brand-meta{"
      + "background:transparent!important;color:#241f1b!important}"
      + "#api-box .post.api-letter-card .api-card-brand{"
      + "display:flex!important;align-items:center!important;gap:13px!important;margin:0!important}"
      + "#api-box .post.api-letter-card .api-card-brand-name{"
      + "display:block!important;font:700 14px/1.3 Inter,Arial,sans-serif!important;color:#241f1b!important}"
      + "#api-box .post.api-letter-card .api-card-brand-meta{"
      + "display:block!important;font:600 12px/1.3 Inter,Arial,sans-serif!important;"
      + "letter-spacing:.04em!important;text-transform:uppercase!important;color:#5a5148!important}"
      + "#api-box .post.api-letter-card .api-card-excerpt{"
      + "font-size:16px!important;line-height:1.55!important;color:#494139!important;"
      + "margin:0!important;background:transparent!important}"
      + "#api-box .post.api-letter-card .api-continue{"
      + "align-self:flex-start!important;margin-top:4px!important;"
      + "display:inline-flex!important;align-items:center!important;justify-content:center!important;"
      + "padding:11px 18px!important;border-radius:999px!important;"
      + "border:1px solid #c4b39a!important;background:#fffdf7!important;"
      + "color:#241f1b!important;font:600 14px/1 Inter,Arial,sans-serif!important;"
      + "text-decoration:none!important;box-shadow:none!important}"
      + "#api-box .post.api-letter-card .api-continue:hover,"
      + "#api-box .post.api-letter-card .api-continue:focus-visible{"
      + "background:#efe8da!important;color:#241f1b!important}"
      + "#api-box .post.api-letter-card .api-letter-fallback{"
      + "display:flex!important;align-items:center!important;justify-content:center!important;"
      + "min-height:160px!important;border-radius:13px!important;margin:0 0 13px!important;"
      + "background:linear-gradient(145deg,#f6f1e6 0%,#efe8da 55%,#e7dcc8 100%)!important;"
      + "border:1px solid rgba(196,179,154,.55)!important}"
      + "#api-box .post.api-letter-card .api-letter-fallback img{"
      + "width:55px!important;height:55px!important;border-radius:50%!important;object-fit:cover!important;"
      + "box-shadow:0 4px 14px rgba(36,31,27,.12)!important}"
      + "#api-box .api-letter-wrap .api-card-actions{"
      + "display:flex!important;gap:13px!important;align-items:center!important;"
      + "padding:0 4px!important;margin:0!important;background:transparent!important}"
      + "#api-box .api-letter-wrap .api-card-actions .api-icon-btn,"
      + "#api-box .api-letter-wrap .api-card-actions .api-share{"
      + "background:transparent!important;color:#c9b896!important;border-color:rgba(201,184,150,.45)!important}"
      + "#api-box .api-letter-wrap .api-card-actions .api-icon-btn svg,"
      + "#api-box .api-letter-wrap .api-card-actions .api-share svg{"
      + "stroke:currentColor!important}";
    document.head.appendChild(s);
  }

  function appendLetterCard(box, it) {
    ensureLetterCardStyles();
    var href = letterHref(it);
    var wrap = el("div", "api-letter-wrap");
    var card = el("div", "post api-card-stack api-feed-card api-letter-card");
    var pics = imageList(it);
    var title = el("h3", null, it.title);
    if (href) {
      var titleLink = document.createElement("a");
      titleLink.href = href;
      titleLink.className = "api-card-title-link";
      titleLink.appendChild(title);
      card.appendChild(titleLink);
    } else {
      card.appendChild(title);
    }
    if (pics.length) {
      var thumbWrap = document.createElement(href ? "a" : "div");
      if (href) thumbWrap.href = href;
      thumbWrap.className = "api-thumb";
      var img = document.createElement("img");
      img.src = pics[0];
      img.alt = "";
      img.loading = "lazy";
      thumbWrap.appendChild(img);
      card.appendChild(thumbWrap);
    } else {
      var fallback = el("div", "api-letter-fallback");
      var mark = document.createElement("img");
      mark.src = "/brand/mark.jpg";
      mark.alt = "";
      fallback.appendChild(mark);
      if (href) {
        var flink = document.createElement("a");
        flink.href = href;
        flink.className = "api-thumb-link";
        flink.style.textDecoration = "none";
        flink.style.color = "inherit";
        flink.appendChild(fallback);
        card.appendChild(flink);
      } else {
        card.appendChild(fallback);
      }
    }
    var body = el("div", "api-card-body");
    body.appendChild(brandRow(it, "Letter"));
    var ex = shortExcerpt(it);
    if (ex) body.appendChild(el("p", "api-card-excerpt", ex));
    if (href) addContinueReading(body, href);
    card.appendChild(body);
    wrap.appendChild(card);
    box.appendChild(wrap);
    addCardActionBar(wrap, it, letterShareUrl(it), "newsletter");
  }

  function renderReflections(box, items) {
    ensureLetterCardStyles();
    box.textContent = "";
    var head = el("p", "label", "Letters");
    box.appendChild(head);
    items.forEach(function (it) {
      appendLetterCard(box, it);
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
      setStatus(box, friendlyApiError(err, "newsletter"), true);
    });
  }

  function initLetterReader(box) {
    ensureRelatedScript();
    var params = new URLSearchParams(location.search || "");
    var slug = params.get("slug") || "";
    if (!slug) {
      var parts = location.pathname.replace(/\/+$/, "").split("/");
      if (parts[1] === "newsletter" && parts[2] && parts[2] !== "read") {
        slug = decodeURIComponent(parts[2]);
      }
    }
    var id = params.get("id") || "";
    setStatus(box, "Loading the letter…", false);
    loadItem("reflections", slug, id).catch(function () {
      return loadItem("newsletter", slug, id);
    }).then(function (it) {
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
      addCardActions(box, it, "", letterShareUrl(it), "newsletter");
      appendPlaced(box, it.content || "", placementList(it));
      appendPromo(box, it.book_promo);
      appendAckSponsorship(box, it);
      appendArticleSignup(box);
      appendRelatedSlot(box, "reflections", it.slug);
      try {
        setCanonical(letterShareUrl(it));
        document.title = String(it.title || "Letter") + " — ID Luminescent Publishing";
        var ogTitle = document.querySelector('meta[property="og:title"]');
        if (ogTitle) ogTitle.setAttribute("content", String(it.title || "Letter"));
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
      var back = el("a", "crumb", "← Newsletter");
      back.href = "/newsletter/";
      box.appendChild(back);
      box.appendChild(el("h1", null, "We could not load this letter"));
      box.appendChild(el("p", "dek", friendlyApiError(err, "newsletter")));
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
      var label = kind === "note" ? "Note" : "Article";
      var share = kind === "note" ? noteShareUrl(it) : articleShareUrl(it);
      var pubKind = kind === "note" ? "note" : "article";
      appendFeedCard(box, it, href, label, share, pubKind);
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
    a2.style.marginLeft = "13px";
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

  ensureStyles();
  ensureCardStyles();
  if (mode === "notes") initNotes(box);
  else if (mode === "articles") initArticles(box);
  else if (mode === "article") initReader(box);
  else if (mode === "note") initNoteReader(box);
  else if (mode === "reflections") initReflections(box);
  else if (mode === "letter") initLetterReader(box);
  else if (mode === "home") initHome(box);
})();
