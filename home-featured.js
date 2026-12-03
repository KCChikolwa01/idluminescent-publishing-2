/* Replaces the homepage feature panel with the book marked featured in the dashboard. */
(function () {
  var panel = document.querySelector("main.feed .feature");
  if (!panel) return;

  function slug(title) {
    return String(title || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  function clip(text, max) {
    var value = String(text || "").replace(/\s+/g, " ").trim();
    if (value.length <= max) return value;
    return value.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
  }

  fetch("https://api.idluminescent.co.za/api/public/books", { headers: { Accept: "application/json" } })
    .then(function (response) { if (!response.ok) throw new Error("no"); return response.json(); })
    .then(function (data) {
      var book = ((data && data.items) || []).filter(function (item) { return Number(item.is_featured) === 1; })[0];
      if (!book || !book.title) return;
      var page = "/books/" + slug(book.title) + "/";
      var cover = panel.querySelector("a.cover");
      var image = panel.querySelector("img.real");
      var kicker = panel.querySelector(".kicker");
      var heading = panel.querySelector("h2");
      var subtitle = panel.querySelector(".sub");
      var blurb = panel.querySelector(".blurb");
      var details = panel.querySelector(".btn-line");
      var listen = panel.querySelector(".btn-sun");
      var label = panel.previousElementSibling;
      if (cover) {
        cover.href = page;
        cover.setAttribute("aria-label", book.title);
      }
      if (image && book.cover_image) {
        image.src = book.cover_image;
        image.alt = "Cover of " + book.title;
      }
      if (heading) heading.textContent = book.title;
      if (subtitle) subtitle.textContent = book.subtitle || "";
      if (blurb) blurb.textContent = clip(book.description, 280);
      if (kicker) {
        var hasAudio = (book.links || []).some(function (link) { return String(link.format || "").toLowerCase() === "audiobook"; });
        kicker.textContent = hasAudio ? "Featured · Audiobook available" : "Featured book";
      }
      if (label && label.classList.contains("label")) label.textContent = "Featured";
      if (details) details.href = page;
      var audio = (book.links || []).filter(function (link) {
        return String(link.format || "").toLowerCase() === "audiobook" && /^https?:\/\//i.test(link.url || "");
      })[0];
      if (listen && audio) {
        listen.href = audio.url;
        listen.textContent = "Listen on " + (audio.retailer || "audiobook");
      }
    })
    .catch(function () {});
})();
