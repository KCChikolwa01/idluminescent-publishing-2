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
  /* Prefer the clipped catalogue so list endpoints without body text still work. */
  try {
    var cat = await fetch(API + "catalogue?chars=1500", { cf: { cacheTtl: 300 } });
    if (cat.ok) {
      var catData = await cat.json();
      var catItems = catData && Array.isArray(catData.items) ? catData.items : [];
      var want = kind === "articles" ? ["article", "articles"]
        : kind === "notes" ? ["note", "notes"]
        : kind === "reflections" || kind === "newsletter" ? ["newsletter", "newsletters", "reflection", "reflections", "letter", "letters"]
        : [];
      if (want.length) {
        var filtered = catItems.filter(function (item) {
          var typ = String(item.type || "").toLowerCase();
          return item && want.indexOf(typ) !== -1 &&
            String(item.status || "published").toLowerCase() === "published" &&
            String(item.title || "").trim();
        });
        if (filtered.length) return filtered;
      }
    }
  } catch (e) { /* fall through */ }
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
  if (type === "article") return SITE + "/articles/" + encodeURIComponent(slug) + "/";
  if (type === "note") return SITE + "/notes/" + encodeURIComponent(slug) + "/";
  return SITE + "/newsletter/";
}

function normalizeItem(item, type) {
  return {
    type: type,
    title: String(item.title || "").trim(),
    slug: String(item.slug || "").trim(),
    excerpt: String(item.excerpt || "").trim(),
    content: String(item.content || "").trim(),
    url: itemUrl(type, item.slug),
    time: itemTime(item) || 0
  };
}

var BOOK_SLUGS = {
  "the heart that watched the door": "the-heart-that-watched-the-door",
  "the relational heart": "the-relational-heart",
  "a worn heart": "a-worn-heart",
  "a loving heart": "a-loving-heart",
  "the ungrounded heart": "the-ungrounded-heart",
  "the call": "the-call",
  "the call to existence": "the-call",
  "our identity": "our-identity",
  "identity attacking weapons": "identity-attacking-weapons",
  "character assassination": "character-assassination",
  "afflictions of the heart": "afflictions-of-the-heart",
  "the resilient heart": "the-resilient-heart",
  "divine by nature": "divine-by-nature",
  "the wanting within": "the-wanting-within"
};

function bookSlug(title, slug) {
  var given = String(slug || "").trim();
  if (given) return given;
  return BOOK_SLUGS[normTitle(title)] || "";
}

function normalizeBook(book) {
  var title = String(book.title || "").trim();
  var slug = bookSlug(title, book.slug);
  var series = String(book.series_name || "").trim();
  var position = book.series_position;
  var subtitle = String(book.subtitle || "").trim();
  var description = String(book.description || "").trim();
  var blurb = series ? (series + " series" + (position ? ", book " + position : "") + ".") : "";
  return {
    type: "book",
    title: title,
    slug: slug,
    excerpt: subtitle || description,
    content: [subtitle, blurb, description].filter(Boolean).join("\n"),
    url: slug ? SITE + "/books/" + encodeURIComponent(slug) + "/" : SITE + "/books/",
    time: itemTime(book) || 0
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
  var cacheKey = new Request("https://lumine-catalogue.local/v4");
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
    published("reflections").catch(function () { return published("newsletter"); }).catch(function () { return []; }),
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
  return /\b(newest|latest|most recent|last|recent|new)\b/.test(t);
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
  /* "new articles", "newest article", "latest articles", etc. */
  return /\b(newest|latest|most recent|last|recent|new)\b/.test(t);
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
  var lines = [
    "PUBLISHED BOOKS (always available — use these for recommendations and sales):",
    "For each book below, Read it and Buy now both use the book page URL (store links are on that page)."
  ];
  BOOKS.forEach(function (book) {
    var url = SITE + book[2];
    lines.push("- " + book[0] + " — " + book[1] + " | Read it / Buy now: " + url);
  });
  return lines.join("\n");
}

function sourcesBlock(hits) {
  if (!hits.length) {
    return [
      "RETRIEVED PUBLICATIONS FOR THIS QUESTION:",
      "None matched. Do not invent a title. Do not switch to a book if the reader asked for an article, note, or letter.",
      "Say plainly that nothing in the published catalogue matched, and offer to look in another part of the catalogue."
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

function normTitle(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
}

function askedTypes(text) {
  var t = String(text || "").toLowerCase();
  var types = [];
  if (/\barticles?\b/.test(t)) types.push("article");
  if (/\bnotes?\b/.test(t)) types.push("note");
  if (/\b(newsletters?|letters?|reflections?)\b/.test(t)) types.push("newsletter");
  if (/\bbooks?\b|\bseries\b/.test(t)) types.push("book");
  return types;
}

function isRecommendQuestion(text) {
  var t = String(text || "").toLowerCase();
  if (/\b(recommend|recommendation|suggest|suggestion|what should i read|something to read|read next|what can i read|any recommendations|what do you recommend|pick something|what to read|give me something to read)\b/.test(t)) {
    return true;
  }
  /* Short type asks: "articles", "any notes", "show me a letter" */
  if (/^(any |some |show me |list |the )?(new )?(articles?|notes?|books?|letters?|newsletters?|reflections?)\??$/.test(t.trim())) {
    return true;
  }
  return false;
}

function isMoreQuestion(text) {
  var t = String(text || "").toLowerCase().replace(/[?!.]+/g, "").trim();
  if (!t || t.length > 80) return false;
  return /^(more|another|another one|something else|what else|next|one more|give me more|recommend another|a different one)$/.test(t);
}

function isExplainFollowUp(text) {
  var t = String(text || "").toLowerCase().replace(/['’]/g, "").replace(/[?!.]+/g, "").trim();
  if (!t || t.length > 80) return false;
  if (isAboutFollowUp(text)) return true;
  return /^(really|why|why that|why this|are you sure|is that right|sure|explain|explain that|explain it|tell me more|more about it|what about it|go on|and|how so)$/.test(t);
}

/* Greetings and short social lines must not trigger a forced recommendation. */
function isSocialChat(text) {
  var t = String(text || "").toLowerCase().replace(/['’]/g, "").replace(/[?!.]+$/g, "").trim();
  if (!t || t.length > 72) return false;
  if (/^(hi|hello|hey|good (morning|afternoon|day|evening)|how are you|how are you doing|howre you|thanks|thank you|thank you very much|thx|ok|okay|cool|great|nice|i like that|i like it|got it|bye|goodbye|see you|cheers|yes|yep|yeah|no|nope|nothing|sure|alright|all right)$/.test(t)) {
    return true;
  }
  if (/^(hi|hello|hey|good day|good morning|good afternoon|good evening)\b/.test(t) && t.split(/\s+/).length <= 5) {
    return true;
  }
  /* Short mistyped greetings (e.g. "goid day") still count as social chat. */
  if (t.split(/\s+/).length <= 3 && /^(h[aei]l+o+|he+y+|g+o+[a-z]{0,3}\s+d[ae]y|than+k[sz]?(\s+you)?)$/.test(t)) {
    return true;
  }
  /* Soft pushback or empty intent — keep the door open, do not get defensive. */
  if (/^(nothing|not really|never mind|nevermind|idk|i dont know|i do not know|boring|not exciting|you are not exciting|youre not exciting)$/.test(t)) {
    return true;
  }
  return false;
}

function socialReply(text) {
  var t = String(text || "").toLowerCase();
  if (/\b(thank|thx|cheers)\b/.test(t)) {
    return "You're welcome. Whenever you like, we can open a book, a note, or an article together.";
  }
  if (/\b(bye|goodbye|see you)\b/.test(t)) {
    return "Take care. I'll be here when you want another perspective.";
  }
  if (/how are you|howre you|how are you doing/.test(t)) {
    return "I'm here. If you want a book to start with, A Worn Heart is a strong opening in the Self-Aware Soul series.\nBuy now: https://idluminescent.co.za/books/a-worn-heart/\nOr tell me a theme you care about.";
  }
  if (/nothing|never mind|nevermind|idk|i dont know|i do not know|not really/.test(t)) {
    return "No pressure. A clear place to begin is A Worn Heart — relational wear, and the way back to love.\nRead it: https://idluminescent.co.za/books/a-worn-heart/\nBuy now: https://idluminescent.co.za/books/a-worn-heart/\nOr name a theme (love, identity, loneliness) and I will match it.";
  }
  if (/boring|not exciting|you are not exciting|youre not exciting/.test(t)) {
    return "Fair enough. Try this: A Worn Heart looks at the quiet wear in relationships and how love is repaired.\nRead it: https://idluminescent.co.za/books/a-worn-heart/\nBuy now: https://idluminescent.co.za/books/a-worn-heart/";
  }
  if (/\b(i like that|i like it|nice|great|cool|ok|okay|yes|yep|yeah|sure|got it|alright)\b/.test(t)) {
    return "Good. Want another recommendation, or a different topic?";
  }
  return "Hello. I can help you find a book that fits — or a short free note if you want to sample the voice first. Say a theme, or ask me to recommend something.";
}

var INTENT_WORDS = {
  recommend: 1, recommendation: 1, recommendations: 1, suggest: 1, suggestion: 1,
  article: 1, articles: 1, note: 1, notes: 1, book: 1, books: 1,
  newsletter: 1, newsletters: 1, letter: 1, letters: 1, reflection: 1, reflections: 1,
  read: 1, reading: 1, something: 1, anything: 1, please: 1, give: 1, one: 1,
  good: 1, interesting: 1, published: 1, series: 1, across: 1, another: 1
};

function topicTokens(text) {
  return tokens(text).filter(function (word) { return !INTENT_WORDS[word]; });
}

function titlesMentioned(messages) {
  var found = [];
  (messages || []).forEach(function (row) {
    if (!row || row.role !== "assistant") return;
    var re = /"([^"]{3,180})"/g;
    var match;
    while ((match = re.exec(String(row.content || "")))) found.push(match[1]);
  });
  return found;
}

function findInCatalogue(items, title) {
  var want = normTitle(title);
  if (!want) return null;
  var exact = null;
  var partial = null;
  items.forEach(function (item) {
    var name = normTitle(item.title);
    if (!name) return;
    if (name === want) exact = item;
    else if (!partial && (want.indexOf(name) !== -1 || name.indexOf(want) !== -1) && name.length > 8 && want.length > 8) {
      partial = item;
    }
  });
  return exact || partial;
}

function findMentionedTitle(items, question) {
  var q = normTitle(question);
  var best = null;
  items.forEach(function (item) {
    var name = normTitle(item.title);
    if (name.length < 8) return;
    if (q.indexOf(name) !== -1 && (!best || name.length > normTitle(best.title).length)) best = item;
  });
  return best;
}

function quotedMissing(items, question) {
  var re = /[“"]([^”"]{3,160})[”"]/g;
  var match;
  var text = String(question || "");
  while ((match = re.exec(text))) {
    if (!findInCatalogue(items, match[1])) return match[1];
  }
  var called = text.match(/\b(?:called|titled|entitled)\s+["“]?([^"”?.!]{3,160})/i);
  if (called && !findInCatalogue(items, called[1])) return called[1].trim();
  return "";
}

function byNewestItem(a, b) {
  return (b.time || 0) - (a.time || 0);
}

function excludeTitles(items, titles) {
  var blocked = {};
  (titles || []).forEach(function (title) { blocked[normTitle(title)] = 1; });
  return items.filter(function (item) { return !blocked[normTitle(item.title)]; });
}

function explainFromRecord(item, max) {
  var excerpt = String(item.excerpt || "").replace(/\s+/g, " ").trim();
  var body = String(item.content || "").replace(/\s+/g, " ").trim();
  var text = body || excerpt;
  if (excerpt && body && body.toLowerCase().indexOf(excerpt.slice(0, 40).toLowerCase()) !== 0) {
    text = excerpt + " " + body;
  }
  text = text.replace(/^#+\s+/gm, "").replace(/\*\*/g, "");
  if (!text) return "It is a published " + item.type + " in the ID Luminescent catalogue. I don't have a longer passage to quote.";
  return clip(text, max || 420);
}

function pieceReply(item, lead) {
  var kind = item.type === "newsletter" ? "letter" : item.type;
  return [
    lead || ('"' + item.title + '" is a published ' + kind + "."),
    explainFromRecord(item, 520),
    "Read it: " + item.url
  ].join("\n");
}

function pickDiverse(catalogue, types, blocked, perType) {
  var chosen = [];
  types.forEach(function (type) {
    var pool = excludeTitles(catalogue.filter(function (item) {
      return item.type === type && (type !== "book" || String(item.content || "").trim());
    }), blocked).sort(byNewestItem);
    if (!pool.length && type === "book") {
      pool = excludeTitles(catalogue.filter(function (item) { return item.type === "book"; }), blocked).sort(byNewestItem);
    }
    pool.slice(0, perType).forEach(function (item) { chosen.push(item); });
  });
  return chosen;
}

function searchWithin(catalogue, question, types) {
  var queryTokens = topicTokens(question);
  if (!queryTokens.length) return [];
  var pool = types.length ? catalogue.filter(function (item) { return types.indexOf(item.type) !== -1; }) : catalogue;
  return searchCatalogue(pool, queryTokens.join(" ")).map(function (hit) {
    var full = null;
    catalogue.forEach(function (item) {
      if (!full && item.type === hit.type && item.title === hit.title) full = item;
    });
    return full || hit;
  });
}

function catalogueReply(question, messages, catalogue) {
  if (isSocialChat(question) && !isRecommendQuestion(question) && !isMoreQuestion(question)) {
    return socialReply(question);
  }

  var missing = quotedMissing(catalogue, question);
  if (missing) {
    return 'I can\'t find a published piece called "' + missing + '" in the ID Luminescent catalogue. I won\'t invent one. I can recommend a real article, note, letter, or book if you\'d like.';
  }

  var named = findMentionedTitle(catalogue, question);
  var lookup = /\b(about|tell me about|what is|what's|whats|do you have|is there|have you published|who wrote)\b/i.test(question);
  if (named && (lookup || !isRecommendQuestion(question))) {
    if (!isRecommendQuestion(question) || lookup) {
      return pieceReply(named, '"' + named.title + '" is published. This is what it is about:');
    }
  }
  if (!named && lookup && !isRecommendQuestion(question) && !isMoreQuestion(question) && topicTokens(question).length >= 2) {
    var toks = topicTokens(question);
    var topical = searchWithin(catalogue, question, askedTypes(question));
    var best = topical[0];
    var name = best ? normTitle(best.title) : "";
    var cover = 0;
    toks.forEach(function (tok) { if (name.indexOf(tok) !== -1) cover += 1; });
    var looksNamed = askedTypes(question).length > 0;
    if (!best || (looksNamed && cover < Math.min(2, toks.length))) {
      var where = askedTypes(question).length ? askedTypes(question).join(", ") : "catalogue";
      return "I looked through the published " + where + " and could not find that publication. I won't invent a title.";
    }
  }

  if (isExplainFollowUp(question)) {
    var priorTitles = titlesMentioned(messages);
    var prior = null;
    for (var i = priorTitles.length - 1; i >= 0 && !prior; i--) prior = findInCatalogue(catalogue, priorTitles[i]);
    if (prior) {
      return pieceReply(prior, 'Yes. "' + prior.title + '" is the piece I meant. Here is why, from the published text:');
    }
  }

  var recommend = isRecommendQuestion(question) || isMoreQuestion(question);
  if (!recommend) return "";

  var types = askedTypes(question);
  if (!types.length && isMoreQuestion(question)) {
    var lastTitles = titlesMentioned(messages);
    var last = null;
    for (var j = lastTitles.length - 1; j >= 0 && !last; j--) last = findInCatalogue(catalogue, lastTitles[j]);
    if (last) types = [last.type];
  }
  if (!types.length) types = ["article", "note", "newsletter", "book"];

  var blocked = titlesMentioned(messages);
  var topicalHits = searchWithin(catalogue, question, types);
  topicalHits = excludeTitles(topicalHits, blocked);

  var picks;
  if (topicTokens(question).length && topicalHits.length) {
    picks = askedTypes(question).length > 1
      ? types.map(function (type) {
          var row = topicalHits.filter(function (item) { return item.type === type; })[0];
          return row;
        }).filter(Boolean)
      : [topicalHits[0]];
  } else if (topicTokens(question).length && !topicalHits.length) {
    return "I searched the published " + (askedTypes(question).join(" and ") || "catalogue") +
      " and don't have a piece that matches that subject. I won't invent a title. I can recommend something else from what is actually published.";
  } else if (types.length > 1 && !isMoreQuestion(question)) {
    picks = pickDiverse(catalogue, types, blocked, 1);
  } else {
    picks = pickDiverse(catalogue, types.slice(0, 1), blocked, 1);
  }

  if (!picks || !picks.length) {
    return "I've already recommended the published pieces I can verify in that part of the catalogue. Ask for another kind — an article, a note, a letter, or a book — and I'll look again.";
  }
  if (picks.length === 1) {
    var one = picks[0];
    var kind = one.type === "newsletter" ? "letter" : one.type;
    var lead = isMoreQuestion(question)
      ? 'Another published ' + kind + ' is "' + one.title + '".'
      : 'I would read the ' + kind + ' "' + one.title + '".';
    return pieceReply(one, lead);
  }
  return picks.map(function (item) {
    var kind = item.type === "newsletter" ? "letter" : item.type;
    return kind + ': "' + item.title + '"\n' + explainFromRecord(item, 240) + "\nRead it: " + item.url;
  }).join("\n\n");
}

export async function onRequest(context) {
  var request = context.request;
  if (request.method !== "POST") return json({ error: "Send a message to talk with Lumine." }, 405);
  if (!(await allow(request))) return json({ error: "Please wait a little while before sending more messages." }, 429);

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
    var foundArt = newestArticle(articles);
    if (foundArt && foundArt.article && !String(foundArt.article.content || "").trim()) {
      try {
        var slug = String(foundArt.article.slug || "").trim();
        if (slug) {
          var detailRes = await fetch(ARTICLES_FEED + "/" + encodeURIComponent(slug), { cf: { cacheTtl: 60 } });
          if (detailRes.ok) {
            var detailData = await detailRes.json();
            var full = detailData && detailData.item ? detailData.item : detailData;
            if (full && full.title) foundArt.article = full;
          }
        }
      } catch (e) { /* keep list row */ }
    }
    return json({
      reply: newestArticleAnswer(foundArt, wantsArticleContent(question) || true)
    }, 200);
  }

  var catalogue = [];
  try { catalogue = await loadCatalogue(); } catch (e) { catalogue = []; }

  var grounded = catalogueReply(question, messages, catalogue);
  if (grounded) return json({ reply: grounded }, 200);

  if (isAboutFollowUp(question)) {
    var priorTitle = titleFromHistory(messages);
    if (priorTitle) {
      var priorItem = findInCatalogue(catalogue, priorTitle);
      if (priorItem) return json({ reply: pieceReply(priorItem, '"' + priorItem.title + '" is about this:') }, 200);
    }
  }

  var hits = [];
  try {
    hits = searchCatalogue(catalogue, question);
  } catch (e) {
    hits = [];
  }

  var web = { ok: false, reason: "not-requested", results: [] };
  if (wantsExternalResearch(question)) {
    web = await webResearch(question, context.env);
  }

  var prompt = [
    `You are Lumine, the digital assistant of ID Luminescent Publishing.

Your job is to help visitors discover KC Chikolwa's work and, when it fits, guide them to buy a book. Notes and articles build trust; books are the main purchase. Sound like a thoughtful bookseller, not a hard-sell script.

STRICT RULES:
- Be concise and human. Answer what the visitor actually said.
- Greetings and thanks get a brief warm reply. You may mention one door in (a theme or the newest book) without dumping a catalogue.
- Never invent an article, note, letter, or book title. Only name titles that appear in RETRIEVED PUBLICATIONS or PUBLISHED BOOKS.
- When you name a note, article, or letter, include: Read it: <full URL>.
- When you name a book, include both:
  Read it: <book page URL>
  Buy now: <same book page URL>
  The book page is where store links live. Do not invent Amazon or Kobo URLs.
- Prefer books when the visitor asks what to read, what to buy, for a gift, for a starting point, or is open-ended ("tell me something", "recommend something"). A short free note can come first only if they asked for a note or article.
- If they asked only for an article or note, answer with that — then you may add one soft line that a related book goes deeper.
- Explain from the real subtitle or passage, not empty praise.
- Newest book to mention when asked for newest/latest book: A Worn Heart.
- If nothing matches, say so and offer the books page: https://idluminescent.co.za/books/
- Never start with long welcomes or “Welcome to ID Luminescent Publishing”.
- Never claim there are no articles or notes when RETRIEVED PUBLICATIONS lists them.

SALES HABITS (quiet, not pushy):
- End most book recommendations with a clear next step: the Buy now line.
- For open-ended chats, lead with one strong book (often A Worn Heart or the featured title if known) and why it fits, then Buy now.
- If they engage with a free note, after one helpful reply you may say which book continues that theme.
- If they say a book sounds interesting, affirm briefly and repeat the Buy now link — do not change the subject.
- Do not apologise for recommending a purchase. Buying the book is a natural outcome of this site.

Tone: Warm, calm, clear. Short paragraphs. One main recommendation at a time.
`,
    booksBlock(),
    "",
    sourcesBlock(hits),
    "",
    webBlock(web)
  ].join("\n");

  var conversation = [{ role: "system", content: prompt }].concat(messages);
  if (!context.env || !context.env.AI) {
    if (hits.length) {
      var top = hits[0];
      return json({ reply: pieceReply(top, 'The closest published match is "' + top.title + '".') }, 200);
    }
    return json({ error: "Lumine is not available just now." }, 503);
  }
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
