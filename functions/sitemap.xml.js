/* Dynamic sitemap for published public pages only.
   Articles and notes come from the public API. Letters are published
   on /newsletter/, so that one page is listed rather than invented URLs. */
var ORIGIN = "https://idluminescent.co.za";
var API = "https://api.idluminescent.co.za/api/public/";

var STATIC = [
  ["/", "weekly", "1.0"],
  ["/books/", "weekly", "0.9"],
  ["/books/the-heart-that-watched-the-door/", "monthly", "0.8"],
  ["/books/the-relational-heart/", "monthly", "0.8"],
  ["/books/a-worn-heart/", "monthly", "0.8"],
  ["/books/a-loving-heart/", "monthly", "0.8"],
  ["/books/the-ungrounded-heart/", "monthly", "0.8"],
  ["/books/the-call/", "monthly", "0.8"],
  ["/books/our-identity/", "monthly", "0.8"],
  ["/books/identity-attacking-weapons/", "monthly", "0.8"],
  ["/books/character-assassination/", "monthly", "0.8"],
  ["/books/afflictions-of-the-heart/", "monthly", "0.8"],
  ["/books/the-resilient-heart/", "monthly", "0.8"],
  ["/books/divine-by-nature/", "monthly", "0.8"],
  ["/books/the-wanting-within/", "monthly", "0.8"],
  ["/series/", "monthly", "0.7"],
  ["/series/self-aware-soul/", "monthly", "0.7"],
  ["/series/inner-landscape/", "monthly", "0.7"],
  ["/articles/", "weekly", "0.8"],
  ["/articles/why-read-our-books/", "monthly", "0.7"],
  ["/notes/", "weekly", "0.8"],
  ["/notes/welcome/", "monthly", "0.6"],
  ["/notes/a-final-note-from-the-author/", "monthly", "0.6"],
  ["/newsletter/", "weekly", "0.7"],
  ["/about/", "monthly", "0.5"],
  ["/contact/", "yearly", "0.4"],
  ["/support/", "yearly", "0.4"],
  ["/advertising/", "yearly", "0.3"]
];

var SKIP = {
  notes: { welcome: 1, "a-final-note-from-the-author": 1 },
  articles: { "why-read-our-books": 1, "why-read-these-books": 1 }
};

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function lastmod(value) {
  var day = String(value || "").trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : "";
}

async function published(kind) {
  var response = await fetch(API + kind, { cf: { cacheTtl: 300 } });
  if (!response.ok) throw new Error("API " + response.status);
  var data = await response.json();
  var items = data && Array.isArray(data.items) ? data.items : [];
  return items.filter(function (item) {
    var slug = String(item && item.slug || "").trim();
    var status = String(item && item.status || "published").toLowerCase();
    if (!slug || status !== "published") return false;
    if (SKIP[kind] && SKIP[kind][slug]) return false;
    return true;
  });
}

function urlEntry(loc, freq, priority, modified) {
  var xml = "  <url>\n    <loc>" + escapeXml(loc) + "</loc>\n";
  if (modified) xml += "    <lastmod>" + escapeXml(modified) + "</lastmod>\n";
  xml += "    <changefreq>" + freq + "</changefreq>\n";
  xml += "    <priority>" + priority + "</priority>\n";
  xml += "  </url>";
  return xml;
}

export async function onRequest() {
  var entries = [];
  var seen = {};

  function add(path, freq, priority, modified) {
    var loc = ORIGIN + path;
    if (seen[loc]) return;
    seen[loc] = 1;
    entries.push(urlEntry(loc, freq, priority, modified));
  }

  STATIC.forEach(function (row) {
    add(row[0], row[1], row[2], "");
  });

  var articles = await published("articles");
  articles.forEach(function (item) {
    add("/articles/read/?slug=" + encodeURIComponent(item.slug), "monthly", "0.7", lastmod(item.updated_at || item.created_at));
  });

  var notes = await published("notes");
  notes.forEach(function (item) {
    add("/notes/read/?slug=" + encodeURIComponent(item.slug), "monthly", "0.6", lastmod(item.updated_at || item.created_at));
  });

  var xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n"
    + "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n"
    + entries.join("\n")
    + "\n</urlset>\n";

  return new Response(xml, {
    status: 200,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=3600"
    }
  });
      }
