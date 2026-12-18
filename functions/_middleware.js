/* Server-render Open Graph and X Card metadata for every HTML page.
   Individual articles/notes are resolved from the public publishing API before
   the HTML response is returned, so social crawlers do not need JavaScript. */
var API = "https://api.idluminescent.co.za/api/public/";
var SITE = "https://idluminescent.co.za";

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function absoluteUrl(value, fallback) {
  var raw = String(value || "").trim();
  if (!raw) return fallback || "";
  if (raw.indexOf("//") === 0) raw = "https:" + raw;
  else if (raw.charAt(0) === "/") raw = SITE + raw;
  try {
    var parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : (fallback || "");
  } catch (error) {
    return fallback || "";
  }
}

function firstImage(item) {
  var choices = [];
  if (item && Array.isArray(item.images)) choices = choices.concat(item.images);
  if (item) choices.push(item.image_url, item.cover_image, item.image);
  for (var i = 0; i < choices.length; i++) {
    var candidate = choices[i];
    if (candidate && typeof candidate === "object") candidate = candidate.url || candidate.src;
    var image = absoluteUrl(candidate);
    if (image) return image;
  }
  return SITE + "/og.jpg";
}

function setMeta(html, attr, key, value) {
  var tag = "<meta " + attr + '="' + key + '" content="' + escapeHtml(value) + '">';
  var re = new RegExp("<meta\\s+" + attr + '="' + key + '"\\s+content="[^"]*"[^>]*>', "i");
  if (re.test(html)) return html.replace(re, tag);
  return html.replace(/<\/head>/i, "\n" + tag + "\n</head>");
}

function readMeta(html, attr, key) {
  var re = new RegExp("<meta\\s+" + attr + '="' + key + '"\\s+content="([^"]*)"[^>]*>', "i");
  var match = html.match(re);
  return match ? match[1] : "";
}

function decodeHtml(value) {
  return String(value || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function pageDefaults(html, url) {
  var titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  var title = titleMatch ? decodeHtml(titleMatch[1].trim()) : "ID Luminescent Publishing";
  var description = decodeHtml(readMeta(html, "name", "description") || readMeta(html, "property", "og:description"));
  var image = absoluteUrl(decodeHtml(readMeta(html, "property", "og:image")), SITE + "/og.jpg");
  var canonicalMatch = html.match(/<link\s+[^>]*rel="canonical"[^>]*href="([^"]+)"[^>]*>/i);
  var canonical = absoluteUrl(canonicalMatch ? decodeHtml(canonicalMatch[1]) : "", url.origin + url.pathname + url.search);
  var articlePath = url.pathname.indexOf("/articles/") === 0 && url.pathname !== "/articles/";
  return {
    title: title,
    description: description || title,
    image: image,
    url: canonical,
    type: articlePath ? "article" : "website"
  };
}

function contentRoute(url) {
  var pathname = url.pathname;
  var kind = "";
  var slug = "";
  var id = url.searchParams.get("id") || "";
  if (pathname === "/articles/read" || pathname === "/articles/read/") {
    kind = "articles";
    slug = url.searchParams.get("slug") || "";
  } else if (pathname === "/notes/read" || pathname === "/notes/read/") {
    kind = "notes";
    slug = url.searchParams.get("slug") || "";
  } else if (pathname.indexOf("/articles/") === 0 && pathname !== "/articles/") {
    kind = "articles";
    slug = pathname.slice("/articles/".length).replace(/\/$/, "");
  } else if (pathname.indexOf("/notes/") === 0 && pathname !== "/notes/") {
    kind = "notes";
    slug = pathname.slice("/notes/".length).replace(/\/$/, "");
  }
  if (!kind || (!slug && !id)) return null;
  try { slug = decodeURIComponent(slug); } catch (error) {}
  return { kind: kind, slug: slug, id: id };
}

async function publishedItem(route) {
  if (!route) return null;
  try {
    var response = await fetch(API + route.kind, { cf: { cacheTtl: 120 } });
    if (!response.ok) return null;
    var data = await response.json();
    var items = data && Array.isArray(data.items) ? data.items : (Array.isArray(data) ? data : []);
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      if (!item || (item.status && String(item.status).toLowerCase() !== "published")) continue;
      if ((route.slug && String(item.slug || "") === route.slug) ||
          (route.id && String(item.id) === String(route.id))) return item;
    }
  } catch (error) {
    /* Preserve useful static metadata if the publishing API is unavailable. */
  }
  return null;
}

async function socialMetadata(html, url) {
  var meta = pageDefaults(html, url);
  var route = contentRoute(url);
  var item = await publishedItem(route);
  if (item) {
    meta.title = String(item.title || meta.title) + " — ID Luminescent Publishing";
    meta.description = String(item.excerpt || item.description || item.title || meta.description).trim();
    meta.image = firstImage(item);
    meta.url = url.origin + url.pathname + url.search;
    meta.type = "article";
    html = html.replace(/<title[^>]*>[\s\S]*?<\/title>/i, "<title>" + escapeHtml(meta.title) + "</title>");
  }

  html = setMeta(html, "name", "description", meta.description);
  html = setMeta(html, "property", "og:title", meta.title);
  html = setMeta(html, "property", "og:description", meta.description);
  html = setMeta(html, "property", "og:image", meta.image);
  html = setMeta(html, "property", "og:type", meta.type);
  html = setMeta(html, "property", "og:url", meta.url);
  html = setMeta(html, "name", "twitter:card", "summary_large_image");
  html = setMeta(html, "name", "twitter:title", meta.title);
  html = setMeta(html, "name", "twitter:description", meta.description);
  html = setMeta(html, "name", "twitter:image", meta.image);
  return html;
}

function addBooksCatalogue(html, url) {
  if (url.pathname !== "/books/" && url.pathname !== "/books") return html;
  if (html.indexOf('id="apiBookCatalogue"') !== -1) return html;
  var section = '<section class="shelf api-books-shelf" id="apiBookCatalogue"><div class="wrap">' +
    '<div class="shelf-head"><div><p class="label">The library</p><h2>Books by KC Chikolwa</h2></div></div>' +
    '<section id="featuredBook" hidden></section><div id="bookGrid" class="book-grid" aria-live="polite">' +
    '<p class="api-status" role="status">Loading the library…</p></div></div></section>';
  html = html.replace(/<section class="shelf dark"[^>]*>/i, section + '<!-- existing book shelves retained as an API-failure fallback -->\n<section class="shelf dark"');
  if (html.indexOf('id="apiBookCatalogue"') === -1) return html;
  html = html.replace(/<\/head>/i, '<link rel="stylesheet" href="/books/catalogue.css">\n</head>');
  html = html.replace(/<\/body>/i, '<script src="/books/catalogue.js" defer></script>\n</body>');
  return html;
}

function addSiteScripts(html) {
  if (html.indexOf("</body>") === -1) return html;
  var scripts = "";
  if (html.indexOf("/lumine.js") === -1) scripts += '<script src="/lumine.js" defer></script>';
  if (html.indexOf("/sponsors.js") === -1) scripts += '<script src="/sponsors.js" defer></script>';
  if (html.indexOf("/reader-beacon.js") === -1) scripts += '<script src="/reader-beacon.js" defer></script>';
  if (html.indexOf("/search.js") === -1) scripts += '<script src="/search.js" defer></script>';
  return scripts ? html.replace("</body>", scripts + "</body>") : html;
}

/* Smart auto-hiding header: stylesheet in <head>, script before </body>.
   Injected here so every page that renders the shared header gets the
   behaviour — home, books, series, articles, notes, newsletter, about,
   contact, support, sponsorship and the reader pages — with no per-page
   edits. Remove this function and its call (plus the two files) to revert. */
function addHeaderAutoHide(html) {
  if (html.indexOf("/header-autohide.css") === -1) {
    html = html.replace(/<\/head>/i, '<link rel="stylesheet" href="/header-autohide.css">\n</head>');
  }
  if (html.indexOf("/header-autohide.js") === -1) {
    html = html.replace(/<\/body>/i, '<script src="/header-autohide.js" defer></script>\n</body>');
  }
  return html;
}

export async function onRequest(context) {
  var response = await context.next();
  var type = response.headers.get("content-type") || "";
  if (type.indexOf("text/html") === -1) return response;
  var html = await response.text();
  var url = new URL(context.request.url);
  html = await socialMetadata(html, url);
  html = addBooksCatalogue(html, url);
  html = addSiteScripts(html);
  html = addHeaderAutoHide(html);
  var headers = new Headers(response.headers);
  headers.delete("content-length");
  return new Response(html, { status: response.status, headers: headers });
}
