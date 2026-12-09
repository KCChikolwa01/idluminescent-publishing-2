/* Lumine AI. Published catalogue comes from the existing public API.
   Full-text relevance search over all published articles, notes, and reflections.
   The browser never sees the Workers AI binding. */
var API = "https://api.idluminescent.co.za/api/public/";
var SITE = "https://idluminescent.co.za";
var MODELS = [
  "@cf/google/gemma-4-26b-a4b-it",
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
];

var BOOKS = [
  ["The Heart That Watched the Door", "Fiction. A novel of love, trust, and the spring.", "/books/the-heart-that-watched-the-door/"],
  ["The Relational Heart", "The Self-Aware Soul Series.", "/books/the-relational-heart/"],
  ["A Worn Heart", "The Self-Aware Soul Series.", "/books/a-worn-heart/"],
  ["A Loving Heart", "The Self-Aware Soul Series.", "/books/a-loving-heart/"],
  ["The Ungrounded Heart", "The Self-Aware Soul Series.", "/books/the-ungrounded-heart/"],
  ["The Call", "The Self-Aware Soul Series.", "/books/the-call/"],
  ["Our Identity", "The Self-Aware Soul Series.", "/books/our-identity/"],
  ["Identity-Attacking Weapons", "The Self-Aware Soul Series.", "/books/identity-attacking-weapons/"],
  ["Character Assassination", "The Self-Aware Soul Series.", "/books/character-assassination/"],
  ["Afflictions of the Heart", "The Self-Aware Soul Series.", "/books/afflictions-of-the-heart/"],
  ["The Resilient Heart", "The Self-Aware Soul Series.", "/books/the-resilient-heart/"],
  ["Divine By Nature", "The Self-Aware Soul Series.", "/books/divine-by-nature/"],
  ["The Wanting Within", "The Inner Landscape Series.", "/books/the-wanting-within/"]
];

var STOP = {
  a: 1, an: 1, the: 1, and: 1, or: 1, but: 1, if: 1, then: 1, so: 1, as: 1, of: 1, to: 1, in: 1, on: 1, for: 1, with: 1, by: 1, from: 1, at: 1, is: 1, are: 1, was: 1, were: 1, be: 1, been: 1, being: 1, it: 1, its: 1, this: 1, that: 1, these: 1, those: 1, i: 1, me: 1, my: 1, we: 1, you: 1, your: 1, he: 1, she: 1, they: 1, them: 1, their: 1, what: 1, which: 1, who: 1, whom: 1, how: 1, when: 1, where: 1, why: 1, can: 1, could: 1, would: 1, should: 1, may: 1, might: 1, will: 1, just: 1, about: 1, into: 1, over: 1, after: 1, before: 1, also: 1, than: 1, too: 1, very: 1, not: 1, no: 1, yes: 1, do: 1, does: 1, did: 1, doing: 1, have: 1, has: 1, had: 1, having: 1, please: 1, tell: 1, explain: 1, describe: 1, write: 1, say: 1, know: 1, think: 1, something: 1, anything: 1, everything: 1, nothing: 1, more: 1, some: 1, any: 1, all: 1, each: 1, other: 1, only: 1, own: 1, same: 1, such: 1, there: 1, here: 1, up: 1, out: 1, off: 1, down: 1, our: 1, us: 1
};

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}

function clip(value, max) {
  var text = String(value || "").replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  return text.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
}

function tokens(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, " ")
    .split(/\s+/)
    .filter(function (w) {
      return w.length > 2 && !STOP[w];
    });
}

function unique(list) {
  var seen = {};
  var out = [];
  list.forEach(function (w) {
    if (!seen[w]) {
      seen[w] = 1;
      out.push(w);
    }
  });
  return out;
}

async function published(kind) {
  var response = await fetch(API + kind, { cf: { cacheTtl: 300 } });
  if (!response.ok) return [];
  var data = await response.json();
  var items = data && Array.isArray(data.items) ? data.items : [];
  return items.filter(function (item) {
    return item && String(item.status || "published").toLowerCase() === "published" && String(item.title || "").trim();
  });
}

function itemUrl(type, slug) {
  slug = String(slug || "").trim();
  if (!slug) return SITE + "/";
  if (type === "article") return SITE + "/articles/read/?slug=" + encodeURIComponent(slug);
  if (type === "note") return SITE + "/notes/read/?slug=" + encodeURIComponent(slug);
  return SITE + "/newsletter/";
}

function normalizeItem(item, type) {
  return {
    type: type,
    title: String(item.title || "").trim(),
    slug: String(item.slug || "").trim(),
    excerpt: String(item.excerpt || "").trim(),
    content: String(item.content || "").trim(),
    url: itemUrl(type, item.slug)
  };
}

function normalizeBook(book) {
  var title = String(book.title || "").trim();
  var slug = String(book.slug || "").trim();
  var series = String(book.series_name || "").trim();
  var position = book.series_position;
  var description = String(book.description || "").trim();
  var blurb = series ? (series + " series" + (position ? ", book " + position : "") + ".") : "";
  return {
    type: "book",
    title: title,
    slug: slug,
    excerpt: description,
    content: [blurb, description].filter(Boolean).join(" "),
    url: slug ? SITE + "/books/" + encodeURIComponent(slug) + "/" : SITE + "/books/"
  };
}

/* Books are not exposed by the public API today. Try it first so the catalogue
   picks them up automatically if an endpoint is added, otherwise fall back to
   the static book list the site already ships. */
async function fetchBooks() {
  try {
    var response = await fetch(API + "books", { cf: { cacheTtl: 3600 } });
    if (response.ok) {
      var data = await response.json();
      var items = data && Array.isArray(data.items) ? data.items
        : Array.isArray(data) ? data
        : [];
      var books = items.filter(function (b) {
        return b && String(b.status || "published").toLowerCase() === "published" && String(b.title || "").trim();
      });
      if (books.length) return books;
    }
  } catch (e) { /* fall through to the static list */ }
  return BOOKS.map(function (b) {
    return {
      title: b[0],
      slug: String(b[2] || "").replace(/^\/books\//, "").replace(/\/$/, ""),
      description: b[1],
      status: "published"
    };
  });
}

async function loadCatalogue() {
  var cacheKey = new Request("https://lumine-catalogue.local/v3");
  try {
    var hit = await caches.default.match(cacheKey);
    if (hit) {
      var cached = await hit.json();
      if (cached && Array.isArray(cached.items)) return cached.items;
    }
  } catch (e) { /* ignore cache read */ }

  var results = await Promise.all([
    published("articles").catch(function () { return []; }),
    published("notes").catch(function () { return []; }),
    published("reflections").catch(function () { return []; }),
    fetchBooks().catch(function () { return []; })
  ]);

  var items = [];
  results[0].forEach(function (row) { items.push(normalizeItem(row, "article")); });
  results[1].forEach(function (row) { items.push(normalizeItem(row, "note")); });
  results[2].forEach(function (row) { items.push(normalizeItem(row, "newsletter")); });
  results[3].forEach(function (row) { items.push(normalizeBook(row)); });

  try {
    await caches.default.put(
      cacheKey,
      new Response(JSON.stringify({ items: items }), {
        headers: { "content-type": "application/json", "cache-control": "max-age=3600" }
      })
    );
  } catch (e) { /* ignore cache write */ }

  return items;
}

/* ── Newest-note retrieval ────────────────────────────────────────────────
   "Which note is newest?" is answered from the public notes feed only.
   Newsletter letters, articles and relevance ranking are never consulted. */

var NOTES_FEED = API + "notes";
/* The site's own frontend (public/api.js noteHref) builds note links as
   /notes/<slug>/ and declares them canonical. Switch this one constant to
   SITE + "/notes/read/?slug=" if that route is ever retired. */
var NOTE_READ_BASE = SITE + "/notes/";

function isNewestNoteQuestion(text) {
  var t = String(text || "").toLowerCase();
  if (!/\bnotes?\b/.test(t)) return false;
  if (/\b(newsletters?|letters?|articles?|books?)\b/.test(t)) return false;
  return /\b(newest|latest|most recent|last|recent)\b/.test(t);
}

/* Accepts ISO 8601, D1/SQLite "YYYY-MM-DD HH:MM:SS" (UTC), or epoch ms. */
function parseDate(value) {
  if (value == null) return null;
  if (typeof value === "number") return isFinite(value) ? value : null;
  var s = String(value).trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) s += "T00:00:00Z";
  else if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?(\.\d+)?$/.test(s)) s = s.replace(" ", "T") + "Z";
  var ms = Date.parse(s);
  return isFinite(ms) ? ms : null;
}

/* published_at first, created_at as the fallback. */
function itemTime(item) {
  var publishedAt = parseDate(item && item.published_at);
  if (publishedAt !== null) return publishedAt;
  return parseDate(item && item.created_at);
}

async function fetchPublishedNotes() {
  var response = await fetch(NOTES_FEED, { cf: { cacheTtl: 0 } });
  if (!response.ok) throw new Error("notes feed returned " + response.status);
  var data = await response.json();
  var items = data && Array.isArray(data.items) ? data.items
    : Array.isArray(data) ? data
    : data && Array.isArray(data.results) ? data.results
    : [];
  return items.filter(function (item) {
    return item && typeof item === "object" &&
      String(item.status || "published").toLowerCase() === "published" &&
      String(item.title || "").trim();
  });
}

/* Newest first by published_at, falling back to created_at.
   Ties broken by the higher id. Notes with no usable date are skipped. */
function newestNote(notes) {
  var best = null;
  notes.forEach(function (note) {
    var time = itemTime(note);
    if (time === null) return;
    if (!best || time > best.time ||
        (time === best.time && Number(note.id || 0) > Number(best.note.id || 0))) {
      best = { note: note, time: time };
    }
  });
  return best;
}

function noteLink(note) {
  var slug = String((note && note.slug) || "").trim();
  return slug ? NOTE_READ_BASE + encodeURIComponent(slug) + "/" : "";
}

function formatDate(ms) {
  try {
    return new Date(ms).toLocaleDateString("en-GB", {
      day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
    });
  } catch (e) {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

function newestNoteAnswer(found) {
  if (!found) {
    return "I can't verify which note is newest right now. The public notes feed returned no " +
      "published notes with a usable publication date, so I won't guess. You can check the " +
      "notes index directly: " + SITE + "/notes/";
  }
  var title = String(found.note.title).trim();
  var link = noteLink(found.note);
  var lines = [
    'The newest note is "' + title + '".',
    "Published: " + formatDate(found.time) + "."
  ];
  lines.push(link ? "Read it: " + link : "A direct reading link isn't available for this note yet.");
  return lines.join("\n");
}

/* ── Newest-article retrieval ─────────────────────────────────────────────
   Reads the published article records (title, dates, slug, content) from the
   public API, picks the newest by publication date, and can explain what it
   is about from its own text. Relevance ranking is never used to decide. */

var ARTICLES_FEED = API + "articles";
/* The site's own frontend (public/api.js articleHref) builds article links
   as /articles/<slug>/ and declares them canonical. */
var ARTICLE_READ_BASE = SITE + "/articles/";

function isNewestArticleQuestion(text) {
  var t = String(text || "").toLowerCase();
  if (!/\barticles?\b/.test(t)) return false;
  if (/\b(newsletters?|letters?|notes?|books?)\b/.test(t)) return false;
  return /\b(newest|latest|most recent|last|recent)\b/.test(t);
}

/* True when the visitor also wants to know what the article is about. */
function wantsArticleContent(text) {
  var t = String(text || "").toLowerCase();
  return /\b(about|summar\w*|explain|describe|cover\w*|discuss\w*|topic|subject|what is it|what's it|whats it|mean\w*)\b/.test(t);
}

async function fetchPublishedArticles() {
  var response = await fetch(ARTICLES_FEED, { cf: { cacheTtl: 0 } });
  if (!response.ok) throw new Error("articles feed returned " + response.status);
  var data = await response.json();
  var items = data && Array.isArray(data.items) ? data.items
    : Array.isArray(data) ? data
    : data && Array.isArray(data.results) ? data.results
    : [];
  return items.filter(function (item) {
    return item && typeof item === "object" &&
      String(item.status || "published").toLowerCase() === "published" &&
      String(item.title || "").trim();
  });
}

/* Newest first by published_at, falling back to created_at.
   Ties broken by the higher id. Articles with no usable date are skipped. */
function newestArticle(articles) {
  var best = null;
  articles.forEach(function (article) {
    var time = itemTime(article);
    if (time === null) return;
    if (!best || time > best.time ||
        (time === best.time && Number(article.id || 0) > Number(best.article.id || 0))) {
      best = { article: article, time: time };
    }
  });
  return best;
}

function articleLink(article) {
  var slug = String((article && article.slug) || "").trim();
  return slug ? ARTICLE_READ_BASE + encodeURIComponent(slug) + "/" : "";
}

/* Explains the article from its own published text: the excerpt when it is
   substantial, otherwise the opening sentences of the body. Never invented. */
function articleSummary(article) {
  var excerpt = String((article && article.excerpt) || "").replace(/\s+/g, " ").trim();
  var body = String((article && article.content) || "").replace(/\s+/g, " ").trim();
  if (excerpt.length >= 60) return clip(excerpt, 420);
  if (!body) return excerpt ? clip(excerpt, 420) : "";
  var sentences = body.match(/[^.!?]+[.!?]+/g) || [];
  var out = "";
  for (var i = 0; i < sentences.length && out.length < 300; i++) {
    out += sentences[i].trim() + " ";
  }
  return clip(out.trim() || body, 420);
}

function newestArticleAnswer(found, withContent) {
  if (!found) {
    return "I can't verify which article is newest right now. The public articles feed " +
      "returned no published articles with a usable publication date, so I won't guess. " +
      "You can check the articles index directly: " + SITE + "/articles/";
  }
  var title = String(found.article.title).trim();
  var link = articleLink(found.article);
  var lines = [
    'The newest article is "' + title + '".',
    "Published: " + formatDate(found.time) + "."
  ];
  lines.push(link ? "Read it: " + link : "A direct reading link isn't available for this article yet.");
  if (withContent) {
    var summary = articleSummary(found.article);
    if (summary) {
      lines.push("");
      lines.push("What it's about: " + summary);
    }
  }
  return lines.join("\n");
}

/* ── External research ────────────────────────────────────────────────────
   Real web search plus page retrieval. Requires WEB_SEARCH_API_KEY (Brave
   Search API) in the Pages project environment. Without it nothing is
   retrieved and the answer must say so rather than imply a search happened. */
function isAboutFollowUp(text) {
  var t = String(text || "").toLowerCase().replace(/['’]/g, "").replace(/[?!.]+$/g, "").trim();
  if (!t || t.length > 60) return false;
  return /^(whats about|what about|whats it about|what is it about|what is this about|whats this about|tell me more|explain|explain it|explain this|more about it|what does it say|what does it mean)$/.test(t);
}

function titleFromHistory(messages) {
  for (var i = messages.length - 2; i >= 0; i--) {
    var row = messages[i];
    if (!row || row.role !== "assistant") continue;
    var match = String(row.content || "").match(/"([^"]{3,140})"/);
    if (match) return match[1];
  }
  return "";
}

function findByTitle(items, title) {
  var want = String(title || "").toLowerCase().trim();
  if (!want) return null;
  for (var i = 0; i < items.length; i++) {
    if (String(items[i].title || "").toLowerCase().trim() === want) return items[i];
  }
  return null;
}

function aboutText(item) {
  var body = String((item && item.content) || "").replace(/\s+/g, " ").trim();
  var excerpt = String((item && item.excerpt) || "").replace(/\s+/g, " ").trim();
  if (body.length >= 80) return clip(body, 700);
  return excerpt ? clip(excerpt, 500) : "";
}

function aboutFollowUpAnswer(item, kind) {
  var title = String(item.title || "").trim();
  var link = kind === "note" ? noteLink(item) : articleLink(item);
  var summary = aboutText(item);
  var lines = ['"' + title + '" is about this:'];
  lines.push(summary || "The published text does not include a passage I can quote.");
  if (link) lines.push("Read it: " + link);
  return lines.join("\n");
}
function wantsExternalResearch(text) {
  var t = String(text || "").toLowerCase();
  return /\b(compare|comparison|versus|vs\.?|external|other (authors?|sources?|sites?|websites?|writers?)|elsewhere|online|on the web|research|what do others|according to)\b/.test(t);
}

function htmlToText(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchWebPage(url) {
  var response = await fetch(url, {
    headers: { accept: "text/html,application/xhtml+xml" },
    cf: { cacheTtl: 600 }
  });
  if (!response.ok) return "";
  var html = await response.text();
  return clip(htmlToText(html), 1800);
}

async function webResearch(question, env) {
  var key = env && env.WEB_SEARCH_API_KEY;
  if (!key) return { ok: false, reason: "no-key", results: [] };
  try {
    var url = "https://api.search.brave.com/res/v1/web/search?q=" +
      encodeURIComponent(clip(question, 200)) + "&count=5";
    var response = await fetch(url, {
      headers: { accept: "application/json", "x-subscription-token": key }
    });
    if (!response.ok) return { ok: false, reason: "http-" + response.status, results: [] };
    var data = await response.json();
    var raw = (data && data.web && data.web.results) || [];
    var results = [];
    for (var i = 0; i < raw.length && results.length < 4; i++) {
      var row = raw[i];
      if (!row || !row.url) continue;
      var page = "";
      try { page = await fetchWebPage(row.url); } catch (e) { page = ""; }
      results.push({
        title: String(row.title || "").trim(),
        url: row.url,
        snippet: String(row.description || "").trim(),
        text: page
      });
    }
    return { ok: true, reason: "ok", results: results };
  } catch (e) {
    return { ok: false, reason: "error", results: [] };
  }
}

function webBlock(web) {
  if (!web || !web.ok) {
    var why = !web ? "not attempted"
      : web.reason === "no-key" ? "external search is not configured on this site"
      : web.reason === "not-requested" ? "not requested for this question"
      : "the external search service did not respond";
    return [
      "EXTERNAL RESEARCH: nothing retrieved (" + why + ").",
      "Do not claim to have searched the web and do not cite external sources. Answer from the ID Luminescent material above and say plainly that external comparison is unavailable."
    ].join("\n");
  }
  if (!web.results.length) {
    return [
      "EXTERNAL RESEARCH: the search ran but returned no usable results.",
      "Do not invent external sources."
    ].join("\n");
  }
  var lines = ["EXTERNAL RESEARCH (retrieved just now; cite each with its link):"];
  web.results.forEach(function (r, i) {
    lines.push((i + 1) + ". " + r.title +
      "\n   URL: " + r.url +
      "\n   Extract: " + (r.text || r.snippet || "(no page text retrieved)"));
  });
  return lines.join("\n");
}

function extractPassage(content, queryTokens, maxLen) {
  maxLen = maxLen || 420;
  var text = String(content || "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (!queryTokens.length) return clip(text, maxLen);

  var lower = text.toLowerCase();
  var bestAt = -1;
  var bestHits = 0;
  queryTokens.forEach(function (tok) {
    var idx = lower.indexOf(tok);
    while (idx !== -1) {
      var window = lower.slice(Math.max(0, idx - 40), idx + tok.length + 40);
      var hits = 0;
      queryTokens.forEach(function (t) {
        if (window.indexOf(t) !== -1) hits += 1;
      });
      if (hits > bestHits) {
        bestHits = hits;
        bestAt = idx;
      }
      idx = lower.indexOf(tok, idx + tok.length);
    }
  });

  if (bestAt < 0) return clip(text, maxLen);
  var start = Math.max(0, bestAt - 120);
  var end = Math.min(text.length, bestAt + maxLen);
  var passage = text.slice(start, end).trim();
  if (start > 0) passage = "…" + passage;
  if (end < text.length) passage = passage + "…";
  return clip(passage, maxLen);
}

function scoreItem(item, queryTokens, queryText) {
  if (!queryTokens.length) return 0;
  var title = item.title.toLowerCase();
  var excerpt = item.excerpt.toLowerCase();
  var body = item.content.toLowerCase();
  var hay = title + "\n" + excerpt + "\n" + body;
  var score = 0;
  var matched = 0;

  queryTokens.forEach(function (tok) {
    if (title === tok || title.indexOf(tok) !== -1) {
      score += 12;
      matched += 1;
    } else if (excerpt.indexOf(tok) !== -1) {
      score += 6;
      matched += 1;
    } else if (body.indexOf(tok) !== -1) {
      score += 3;
      matched += 1;
    }
  });

  // Phrase bonus for multi-word fragments from the question
  var q = String(queryText || "").toLowerCase().replace(/\s+/g, " ").trim();
  if (q.length > 8 && hay.indexOf(q) !== -1) score += 20;

  // Require at least one real content hit for non-trivial questions
  if (matched === 0) return 0;
  // Prefer broader coverage of query terms
  score += matched * 2;
  return score;
}

function searchCatalogue(items, question) {
  var queryTokens = unique(tokens(question));
  if (!queryTokens.length) return [];

  var ranked = items.map(function (item) {
    var score = scoreItem(item, queryTokens, question);
    return { item: item, score: score };
  }).filter(function (row) {
    return row.score > 0;
  }).sort(function (a, b) {
    return b.score - a.score;
  }).slice(0, 5);

  return ranked.map(function (row) {
    var item = row.item;
    var passage = extractPassage(
      item.content || item.excerpt || item.title,
      queryTokens,
      420
    );
    return {
      type: item.type,
      title: item.title,
      url: item.url,
      score: row.score,
      passage: passage
    };
  });
}

function booksBlock() {
  var lines = ["PUBLISHED BOOKS (always available to recommend with links):"];
  BOOKS.forEach(function (book) {
    lines.push("- " + book[0] + " — " + book[1] + " " + SITE + book[2]);
  });
  return lines.join("\n");
}

function sourcesBlock(hits) {
  if (!hits.length) {
    return [
      "RETRIEVED PUBLICATIONS FOR THIS QUESTION:",
      "None matched strongly. Do not pretend you found a specific article or note.",
      "You may still recommend books from the book list if appropriate, and offer a general reflective answer clearly marked as your own interpretation—not the author's published teaching."
    ].join("\n");
  }
  var lines = [
    "RETRIEVED PUBLICATIONS FOR THIS QUESTION (use these as source material; top matches first):"
  ];
  hits.forEach(function (hit, i) {
    lines.push(
      (i + 1) + ". [" + hit.type + "] " + hit.title +
      "\n   URL: " + hit.url +
      "\n   Passage: " + hit.passage
    );
  });
  return lines.join("\n");
}

function cleanMessages(input) {
  if (!Array.isArray(input)) return [];
  return input.filter(function (row) {
    return row && (row.role === "user" || row.role === "assistant") && typeof row.content === "string";
  }).slice(-8).map(function (row) {
    return { role: row.role, content: clip(row.content, 800) };
  }).filter(function (row) { return row.content; });
}

async function allow(request) {
  var ip = request.headers.get("CF-Connecting-IP") || "unknown";
  var key = new Request("https://lumine-limit.local/" + encodeURIComponent(ip));
  var hit = await caches.default.match(key);
  var count = hit ? Number(await hit.text()) : 0;
  if (count >= 20) return false;
  await caches.default.put(key, new Response(String(count + 1), {
    headers: { "cache-control": "max-age=3600" }
  }));
  return true;
}

function replyText(result) {
  if (!result) return "";
  if (typeof result === "string") return result;
  if (typeof result.response === "string") return result.response;
  if (result.result && typeof result.result.response === "string") return result.result.response;
  return "";
}

export async function onRequest(context) {
  var request = context.request;
  if (request.method !== "POST") return json({ error: "Send a message to talk with Lumine." }, 405);
  if (!(await allow(request))) return json({ error: "Please wait a little while before sending more messages." }, 429);
  if (!context.env || !context.env.AI) return json({ error: "Lumine is not available just now." }, 503);

  var body;
  try { body = await request.json(); } catch (e) { return json({ error: "That message could not be read." }, 400); }
  var messages = cleanMessages(body && body.messages);
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return json({ error: "Please enter a message." }, 400);
  }

  var question = messages[messages.length - 1].content;

  /* Newest-note questions are answered deterministically from the notes feed,
     before any relevance search or model call. */
  if (isNewestNoteQuestion(question)) {
    var notes = null;
    try {
      notes = await fetchPublishedNotes();
    } catch (e) {
      notes = null;
    }
    if (!notes) {
      return json({
        reply: "I can't verify which note is newest right now — the public notes feed didn't " +
          "respond. Please check the notes index directly: " + SITE + "/notes/"
      }, 200);
    }
    return json({ reply: newestNoteAnswer(newestNote(notes)) }, 200);
  }

  /* Newest-article questions read the published article records, including
     their content, and are answered before relevance search or the model. */
  if (isNewestArticleQuestion(question)) {
    var articles = null;
    try {
      articles = await fetchPublishedArticles();
    } catch (e) {
      articles = null;
    }
    if (!articles) {
      return json({
        reply: "I can't verify which article is newest right now — the public articles " +
          "feed didn't respond. Please check the articles index directly: " + SITE + "/articles/"
      }, 200);
    }
    return json({
      reply: newestArticleAnswer(newestArticle(articles), wantsArticleContent(question))
    }, 200);
  }

  if (isAboutFollowUp(question)) {
    var priorTitle = titleFromHistory(messages);
    if (priorTitle) {
      try {
        var priorArticles = await fetchPublishedArticles();
        var priorArticle = findByTitle(priorArticles, priorTitle);
        if (priorArticle) return json({ reply: aboutFollowUpAnswer(priorArticle, "article") }, 200);
      } catch (e) { /* fall through */ }
      try {
        var priorNotes = await fetchPublishedNotes();
        var priorNote = findByTitle(priorNotes, priorTitle);
        if (priorNote) return json({ reply: aboutFollowUpAnswer(priorNote, "note") }, 200);
      } catch (e) { /* fall through */ }
    }
  }

  var hits = [];

  var hits = [];
  try {
    var catalogue = await loadCatalogue();
    hits = searchCatalogue(catalogue, question);
  } catch (e) {
    hits = [];
  }

  var web = { ok: false, reason: "not-requested", results: [] };
  if (wantsExternalResearch(question) || hits.length < 2) {
    web = await webResearch(question, context.env);
  }

  var prompt = [
    `You are Lumine, the digital assistant of ID Luminescent Publishing.

Your role is to help visitors explore the books, notes, articles and ideas of KC Chikolwa in a clear, warm and concise way.

STRICT RULES:
- Be concise. Never start with long welcomes, introductions, or “Welcome to ID Luminescent Publishing”.
- Never paste full website addresses (URLs) unless the user specifically asks for a link.
- When mentioning a book, only use the title.
- If you do not know something, say so simply. Do not guess.
- Do not list every book unless the user asks for the full list.
- Separate what ID Luminescent has published from what external sources say, and from your own synthesis. Never attribute an external idea to ID Luminescent, and never present your synthesis as the author's published teaching.
- When external research is present, name agreements, differences and contradictions explicitly, and give the source links.
- If retrieval returned nothing relevant, say so plainly instead of guessing.

CURRENT BOOKS (use only this list):

Fiction:
- The Heart That Watched the Door

Self-Aware Soul Series:
- The Relational Heart
- A Worn Heart (Volume 2 – this is the newest in the series)
- A Loving Heart
- The Ungrounded Heart
- The Call
- Our Identity
- Identity-Attacking Weapons
- Character Assassination
- Afflictions of the Heart
- The Resilient Heart

When someone asks about the newest, latest, or most recent book, mention A Worn Heart.

Tone: Calm, thoughtful, clear and helpful. Keep answers short and useful.
`,
    booksBlock(),
    "",
    sourcesBlock(hits),
    "",
    webBlock(web)
  ].join("\n");

  var conversation = [{ role: "system", content: prompt }].concat(messages);
  var reply = "";
  for (var i = 0; i < MODELS.length && !reply; i++) {
    try {
      var result = await context.env.AI.run(MODELS[i], { messages: conversation, max_tokens: 450 });
      reply = replyText(result).trim();
    } catch (e) {
      reply = "";
    }
  }
  if (!reply) return json({ error: "Lumine is not available just now." }, 503);
  return json({ reply: clip(reply, 1800) }, 200);
}
