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
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function absoluteUrl(value, fallback) {
  var raw = String(value || "").trim();
  if (!raw) return fallback || "";
  if (raw.indexOf("//") === 0) raw = "https:" + raw;
  else if (raw.charAt(0) === "/") raw = SITE + raw;
  else if (raw.charAt(0) === "?") raw = SITE + raw;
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
    var image = absoluteUrl(choices[i]);
    if (image) return image;
  }
  return SITE + "/og.jpg";
}

function setMeta(html, attr, key, value) {
  var tag = "<meta " + attr + '=\"' + key + '\" content=\"' + escapeHtml(value) + '\">';
  var re = new RegExp("<meta\\s+" + attr + '=\"' + key + '\"\\s+content=\"[^\"]*\\">', "i");
  if (re.test(html)) return html.replace(re, tag);
  return html.replace(/<\/head>/i, "\n" + tag + "\n</head>");
}

function readMeta(html, attr, key) {
  var re = new RegExp("<meta\\s+" + attr + '=\"' + key + '\"\\s+content=\"([^\"]*)\"[^>]*>', "i");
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
  var titleMatch = html.match(/<title[^>]*>([\\s\\S]*?)<\\/title>/i);
  var title = titleMatch ? decodeHtml(titleMatch[1].trim()) : "ID Luminescent Publishing";
  var description = decodeHtml(readMeta(html, "name", "description") || readMeta(html, "property", "og:description"));
  var image = absoluteUrl(decodeHtml(readMeta(html, "property", "og:image")), SITE + "/og.jpg");
  var canonicalMatch = html.match(/<link\\s+[^>]*rel=\"canonical\"[^>]*href=\"([^\"]+)\"[^>]*>/i);
  var canonical = absoluteUrl(canonicalMatch ? decodeHtml(canonicalMatch[1]) : "", url.origin + url.pathname + url.search);
  var isArticle = /^\\/articles\\/(?:read\\/|[^/]+\\/?$)/i.test(url.pathname) && url.pathname !== "/articles/";
  return {
    title: title,
    description: description || title,
    image: image,
    url: canonical,
    type: isArticle ? "article" : "website"
  };
}

function articleOrNoteRoute(url) {
  var match;
  if (/^\\/articles\\/read\\/?$/.test(url.pathname)) {
    return { kind: "articles", slug: url.searchParams.get("slug") || "", id: url.searchParams.get("id") || "" };
  }
  if (/^\\/notes\\/read\\/?$/.test(url.pathname)) {
    return { kind: "notes", slug: url.searchParams.get("slug") || "", id: url.searchParams.get("id") || "" };
  }
  match = url.pathname.match(/^\\/articles\\/([^/]+)\\/?$/);
  if (match && match[1] !== "read") return { kind: "articles", slug: decodeURIComponent(match[1]), id: "" };
  match = url.pathname.match(/^\\/notes\\/([^/]+)\\/?$/);
  if (match && match[1] !== "read") return { kind: "notes", slug: decodeURIComponent(match[1]), id: "" };
  return null;
}

async function publishedItem(route) {
  if (!route || (!route.slug && !route.id)) return null;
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
    /* Keep the page's useful static metadata if the publishing API is unavailable. */
  }
  return null;
}

async function socialMetadata(html, url) {
  var meta = pageDefaults(html, url);
  var route = articleOrNoteRoute(url);
  var item = await publishedItem(route);
  if (item) {
    meta.title = String(item.title || meta.title) + " — ID Luminescent Publishing";
    meta.description = String(item.excerpt || item.description || item.title || meta.description).trim();
    meta.image = firstImage(item); // Preserve the actual public cover/media URL, including R2 URLs.
    meta.url = url.origin + url.pathname + url.search;
    meta.type = route.kind === "articles" ? "article" : "article";
    html = html.replace(/<title[^>]*>[\\s\\S]*?<\\/title>/i, "<title>" + escapeHtml(meta.title) + "</title>");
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

function addSiteScripts(html) {
  if (html.indexOf("</body>") === -1) return html;
  var scripts = "";
  if (html.indexOf("/lumine.js") === -1) scripts += '<script src="/lumine.js" defer></script>';
  if (html.indexOf("/sponsors.js") === -1) scripts += '<script src="/sponsors.js" defer></script>';
  return scripts ? html.replace("</body>", scripts + "</body>") : html;
}

export async function onRequest(context) {
  var response = await context.next();
  var type = response.headers.get("content-type") || "";
  if (type.indexOf("text/html") === -1) return response;
  var html = await response.text();
  html = await socialMetadata(html, new URL(context.request.url));
  html = addSiteScripts(html);
  var headers = new Headers(response.headers);
  headers.delete("content-length");
  return new Response(html, { status: response.status, headers: headers });
}
