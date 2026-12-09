```js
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

async function loadCatalogue() {
  var cacheKey = new Request("https://lumine-catalogue.local/v2");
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
    published("reflections").catch(function () { return []; })
  ]);

  var items = [];
  results[0].forEach(function (row) { items.push(normalizeItem(row, "article")); });
  results[1].forEach(function (row) { items.push(normalizeItem(row, "note")); });
  results[2].forEach(function (row) { items.push(normalizeItem(row, "newsletter")); });

  try {
    await caches.default.put(
      cacheKey,
      new Response(JSON.stringify({ items: items }), {
        headers: { "content-type": "application/json", "cache-control": "max-age=300" }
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

  var hits = [];
  try {
    var catalogue = await loadCatalogue();
    hits = searchCatalogue(catalogue, question);
  } catch (e) {
    hits = [];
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
    sourcesBlock(hits)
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
```
