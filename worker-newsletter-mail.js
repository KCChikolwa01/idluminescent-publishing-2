/* Newsletter email delivery for the Cloudflare Worker at api.idluminescent.co.za.
   Paste this above the Worker export. Do not put it in the public website api.js.
   The Sender token stays in the Worker secret SENDER_API_KEY. Never send it to the browser.

   Call sites, inside the existing reflections save/list code:

   1. After a letter is saved, and only after the database write has succeeded:
        const mailed = await NewsletterMail.afterSave(env, previousRow, savedRow);
      previousRow is the letter before this save, or null when it is new.
      savedRow is the letter after it was saved. If Sender fails, the letter stays published.

   2. When the dashboard lists letters:
        items = await NewsletterMail.attach(env, items);

   3. New admin route, after the existing auth check:
        if (request.method === "POST" && /^\/api\/reflections\/\d+\/mail$/.test(path)) {
          const id = Number(path.split("/")[3]);
          return json(await NewsletterMail.retry(env, id));
        }

   D1, run once:
        CREATE TABLE IF NOT EXISTS newsletter_delivery (
          reflection_id INTEGER PRIMARY KEY,
          status TEXT NOT NULL,
          campaign_id TEXT,
          sent_at TEXT,
          attempted_at TEXT,
          error TEXT
        );

   Worker secrets / vars:
        SENDER_API_KEY      secret, from Sender → Settings → API access tokens
        SENDER_REPLY_TO     info@idluminescent.co.za  (must already be a verified Sender domain)
        SENDER_GROUP_ID     optional; if empty, the group titled "ID Luminescent" is used
        SENDER_FROM_NAME    optional; defaults to "ID Luminescent Publishing"
*/
var NewsletterMail = (function () {
  var GROUP_NAME = "ID Luminescent";

  function now() {
    return new Date().toISOString();
  }

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&" + "amp;")
      .replace(/</g, "&" + "lt;")
      .replace(/>/g, "&" + "gt;")
      .replace(/"/g, "&" + "quot;");
  }

  function letterUrl(row) {
    return "https://idluminescent.co.za/newsletter/";
  }

  function formatBody(text) {
    var raw = String(text || "").replace(/\r\n/g, "\n");
    var blocks = raw.split(/\n\s*\n/);
    var btnStyle = "display:inline-block;background:#5b3f2a;color:#f6f1e6;text-decoration:none;font:800 14px Arial,sans-serif;padding:12px 18px;border-radius:999px;max-width:100%;";
    return blocks.map(function (block) {
      var line = block.trim();
      if (!line) return "";
      var heading = line.match(/^#{1,3}\s+(.+)$/);
      if (heading) {
        var h = esc(heading[1]).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
        return '<h2 style="font:800 22px Georgia,serif;color:#2b2622;margin:22px 0 8px;">' + h + "</h2>";
      }
      var ctaLabel = "", ctaHref = "";
      var ctaQuoted = line.match(/^[\"\u201C']((?:Read|Listen|Open|View)[^\"\u201D']{0,80})[\"\u201D']\s*\(\s*(https?:\/\/[^\s)]+)\s*\)\s*$/i);
      var ctaPlain = line.match(/^((?:Read|Listen|Open|View)[^()]{0,80}?)\s*\(\s*(https?:\/\/[^\s)]+)\s*\)\s*$/i);
      var ctaTriple = line.match(/^[\"\u201C']?((?:Read|Listen|Open|View)[^\"\u201D']{0,80})[\"\u201D']?\s*\((.+?)\s+(https?:\/\/\S+?)\)?\s*$/i);
      if (ctaQuoted) {
        ctaLabel = ctaQuoted[1].trim();
        ctaHref = ctaQuoted[2].replace(/[)\]}.,;:]+$/, "");
      } else if (ctaPlain) {
        ctaLabel = ctaPlain[1].trim();
        ctaHref = ctaPlain[2].replace(/[)\]}.,;:]+$/, "");
      } else if (ctaTriple && ctaTriple[3]) {
        ctaLabel = ctaTriple[1].trim();
        ctaHref = ctaTriple[3].replace(/[)\]}.,;:]+$/, "");
      }
      if (ctaLabel && ctaHref) {
        return '<p style="margin:18px 0 14px;"><a href="' + esc(ctaHref) + '" style="' + btnStyle + '">' + esc(ctaLabel) + "</a></p>";
      }
      var html = esc(line).replace(/\n/g, "<br>");
      html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
      html = html.replace(/https?:\/\/[^\s<]+/g, function (url) {
        var clean = url.replace(/[),.;]+$/, "");
        var tail = url.slice(clean.length);
        return '<a href="' + esc(clean) + '" style="color:#8a5a2b;">' + esc(clean) + "</a>" + esc(tail);
      });
      return '<p style="margin:0 0 14px;font:18px/1.55 Georgia,serif;color:#2b2622;">' + html + "</p>";
    }).join("");
  }

  function emailHtml(row) {
    var date = "";
    try {
      var d = new Date(row.created_at || row.updated_at || Date.now());
      if (!isNaN(d.getTime())) date = d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    } catch (e) { date = ""; }
    var image = /^https:\/\//.test(String(row.image_url || ""))
      ? '<img src="' + esc(row.image_url) + '" alt="" width="560" style="display:block;width:100%;max-width:560px;height:auto;border-radius:12px;margin:0 0 18px;">'
      : "";
    var promo = "";
    var promoUrl = String(row.promo_url || (row.book_promo && row.book_promo.url) || "");
    var promoTitle = String(row.promo_title || (row.book_promo && row.book_promo.title) || "");
    if (/^https?:\/\//.test(promoUrl)) {
      promo = '<p style="margin:22px 0 0;"><a href="' + esc(promoUrl) + '" style="display:inline-block;background:#5b3f2a;color:#f6f1e6;text-decoration:none;font:800 14px Arial,sans-serif;padding:12px 16px;border-radius:999px;">' + esc(promoTitle || "Read this book") + "</a></p>";
    }
    return '<!doctype html><html><body style="margin:0;background:#f6f1e6;color:#2b2622;">'
      + '<div style="max-width:640px;margin:0 auto;padding:28px 18px 40px;">'
      + '<p style="margin:0 0 6px;font:800 12px Arial,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#8a5a2b;">ID Luminescent Publishing</p>'
      + '<h1 style="margin:0 0 8px;font:800 32px/1.15 Georgia,serif;">' + esc(row.title || "Newsletter") + "</h1>"
      + (date ? '<p style="margin:0 0 18px;font:15px Arial,sans-serif;color:#5a5148;">' + esc(date) + "</p>" : "")
      + image
      + formatBody(row.content || row.excerpt || "")
      + promo
      + '<p style="margin:28px 0 0;"><a href="' + esc(letterUrl(row)) + '" style="color:#8a5a2b;font:800 16px Arial,sans-serif;">Read this letter on the website</a></p>'
      + '<p style="margin:28px 0 0;font:13px/1.45 Arial,sans-serif;color:#5a5148;">You are receiving this because you joined the ID Luminescent list. Unsubscribe with the link Sender places at the bottom of this email.</p>'
      + "</div></body></html>";
  }

  async function sender(env, method, path, body) {
    var token = String(env.SENDER_API_KEY || "").trim();
    if (!token) throw new Error("SENDER_API_KEY is not set on the Worker.");
    var response = await fetch("https://api.sender.net/v2" + path, {
      method: method,
      headers: {
        Authorization: "Bearer " + token,
        Accept: "application/json",
        "Content-Type": "application/json"
      },
      body: body ? JSON.stringify(body) : undefined
    });
    var data = await response.json().catch(function () { return {}; });
    if (!response.ok || data.success === false) {
      var detail = data.message || data.error || ("Sender returned " + response.status);
      throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
    }
    return data;
  }

  async function groupId(env) {
    var set = String(env.SENDER_GROUP_ID || "").trim();
    if (set) return set;
    var data = await sender(env, "GET", "/groups");
    var groups = data.data || data.groups || [];
    var found = null;
    groups.forEach(function (group) {
      if (found) return;
      if (String(group.title || group.name || "").trim().toLowerCase() === GROUP_NAME.toLowerCase()) found = group;
    });
    if (!found || !found.id) throw new Error('Sender group "ID Luminescent" was not found. Set SENDER_GROUP_ID.');
    return String(found.id);
  }

  function campaignIsOut(data) {
    var row = (data && data.data) || data || {};
    var status = String(row.status || "").toUpperCase();
    if (row.sent_time) return true;
    return status === "SENT" || status === "SENDING" || status === "QUEUED" || status === "SCHEDULED";
  }

  async function record(env, id, fields) {
    await env.DB.prepare(
      "INSERT INTO newsletter_delivery (reflection_id, status, campaign_id, sent_at, attempted_at, error) VALUES (?1, ?2, ?3, ?4, ?5, ?6) "
      + "ON CONFLICT(reflection_id) DO UPDATE SET status=excluded.status, campaign_id=COALESCE(excluded.campaign_id, newsletter_delivery.campaign_id), sent_at=excluded.sent_at, attempted_at=excluded.attempted_at, error=excluded.error"
    ).bind(id, fields.status, fields.campaign_id || null, fields.sent_at || null, fields.attempted_at || now(), fields.error || "").run();
  }

  async function deliveryOf(env, id) {
    return env.DB.prepare("SELECT * FROM newsletter_delivery WHERE reflection_id = ?").bind(id).first();
  }

  async function deliver(env, row) {
    var id = Number(row.id);
    var existing = await deliveryOf(env, id);
    if (existing && existing.status === "sent") {
      return Object.assign({}, row, { mail_status: "sent", mail_campaign_id: existing.campaign_id, mail_error: "" });
    }
    if (existing && existing.status === "sending") {
      var age = Date.now() - Date.parse(existing.attempted_at || 0);
      if (!(age > 15 * 60 * 1000)) {
        return Object.assign({}, row, { mail_status: "sending", mail_campaign_id: existing.campaign_id, mail_error: existing.error || "" });
      }
    }
    var claim = await env.DB.prepare(
      "INSERT INTO newsletter_delivery (reflection_id, status, attempted_at, error) VALUES (?1, 'sending', ?2, '') "
      + "ON CONFLICT(reflection_id) DO UPDATE SET status='sending', attempted_at=excluded.attempted_at, error='' "
      + "WHERE newsletter_delivery.status IS NULL OR newsletter_delivery.status IN ('pending', 'failed') "
      + "OR (newsletter_delivery.status = 'sending' AND newsletter_delivery.attempted_at < ?3)"
    ).bind(id, now(), new Date(Date.now() - 15 * 60 * 1000).toISOString()).run();
    if (!claim.meta || !claim.meta.changes) {
      var held = await deliveryOf(env, id);
      return Object.assign({}, row, { mail_status: held ? held.status : "sending", mail_campaign_id: held && held.campaign_id, mail_error: held && held.error || "" });
    }
    var campaignId = existing && existing.campaign_id;
    try {
      if (campaignId) {
        var prior = await sender(env, "GET", "/campaigns/" + encodeURIComponent(campaignId));
        if (campaignIsOut(prior)) {
          await record(env, id, { status: "sent", campaign_id: campaignId, sent_at: now(), error: "" });
          return Object.assign({}, row, { mail_status: "sent", mail_campaign_id: campaignId, mail_error: "" });
        }
      } else {
        var created = await sender(env, "POST", "/campaigns", {
          title: String(row.title || "Newsletter").slice(0, 180),
          subject: String(row.title || "A letter from ID Luminescent Publishing").slice(0, 180),
          from: String(env.SENDER_FROM_NAME || "ID Luminescent Publishing"),
          reply_to: String(env.SENDER_REPLY_TO || "info@idluminescent.co.za"),
          preheader: String(row.excerpt || "").replace(/\s+/g, " ").trim().slice(0, 140),
          content_type: "html",
          google_analytics: 0,
          auto_followup_active: false,
          groups: [await groupId(env)],
          content: emailHtml(row)
        });
        campaignId = created && created.data && created.data.id;
        if (!campaignId) throw new Error("Sender did not return a campaign id.");
        await record(env, id, { status: "sending", campaign_id: campaignId, error: "" });
      }
      await sender(env, "POST", "/campaigns/" + encodeURIComponent(campaignId) + "/send");
      var check = await sender(env, "GET", "/campaigns/" + encodeURIComponent(campaignId));
      if (!campaignIsOut(check)) {
        var rawStatus = (check.data && check.data.status) || "DRAFT";
        throw new Error("Sender accepted the request but the campaign is still " + rawStatus + ". It was not marked as sent.");
      }
      await record(env, id, { status: "sent", campaign_id: campaignId, sent_at: now(), error: "" });
      return Object.assign({}, row, { mail_status: "sent", mail_campaign_id: campaignId, mail_error: "" });
    } catch (error) {
      var message = error && error.message ? error.message : String(error);
      await record(env, id, { status: "failed", campaign_id: campaignId || null, error: message.slice(0, 500) });
      return Object.assign({}, row, { mail_status: "failed", mail_campaign_id: campaignId || null, mail_error: message });
    }
  }

  async function afterSave(env, previous, saved) {
    if (!saved || String(saved.status) !== "published") return saved;
    var wasPublished = previous && String(previous.status) === "published";
    if (wasPublished) {
      var existing = await deliveryOf(env, saved.id);
      return Object.assign({}, saved, {
        mail_status: existing ? existing.status : "pending",
        mail_campaign_id: existing && existing.campaign_id,
        mail_error: existing && existing.error || ""
      });
    }
    try {
      return await deliver(env, saved);
    } catch (error) {
      return Object.assign({}, saved, { mail_status: "failed", mail_error: error.message || String(error) });
    }
  }

  async function retry(env, id) {
    var row = await env.DB.prepare("SELECT * FROM reflections WHERE id = ?").bind(id).first();
    if (!row) return { error: "Letter not found." };
    if (String(row.status) !== "published") return { error: "Publish the letter before sending email." };
    var existing = await deliveryOf(env, id);
    if (existing && existing.status === "sent") return { error: "This letter was already emailed. It will not be sent again." };
    if (existing && existing.status === "sending") {
      var age = Date.now() - Date.parse(existing.attempted_at || 0);
      if (!(age > 15 * 60 * 1000)) return { error: "A send is already in progress for this letter." };
    }
    var result = await deliver(env, row);
    return { item: result, mail_status: result.mail_status, mail_error: result.mail_error || "" };
  }

  async function attach(env, items) {
    if (!items || !items.length) return items || [];
    var rows = await env.DB.prepare("SELECT reflection_id, status, campaign_id, error, sent_at FROM newsletter_delivery").all();
    var map = {};
    (rows.results || []).forEach(function (row) { map[String(row.reflection_id)] = row; });
    return items.map(function (item) {
      var row = map[String(item.id)];
      var status = row ? row.status : (String(item.status) === "published" ? "pending" : "");
      return Object.assign({}, item, {
        mail_status: status,
        mail_campaign_id: row ? row.campaign_id : null,
        mail_error: row ? row.error || "" : "",
        mail_sent_at: row ? row.sent_at : null
      });
    });
  }

  return { afterSave: afterSave, retry: retry, attach: attach };
})();
