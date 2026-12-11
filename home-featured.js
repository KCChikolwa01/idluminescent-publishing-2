/* Homepage featured book follows the dashboard is_featured flag.
   Keeps the Kobo promo layout and the cover glow wrapper intact. */
(function () {
  var panel = document.querySelector("#featured-book") ||
    document.querySelector(".feature.kobo-feature") ||
    document.querySelector("main .feature");
  if (!panel) return;

  var SERIES = {
    12: "Inner Landscape",
    13: "Novel"
  };
  var SELF_AWARE = {
    1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1, 9: 1, 10: 1, 11: 1
  };

  function slug(title) {
    return String(title || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  function clip(text, max) {
    var value = String(text || "").replace(/\s+/g, " ").trim();
    if (value.length <= max) return value;
    return value.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
  }

  function seriesOf(book) {
    if (SERIES[book.id]) return SERIES[book.id];
    if (SELF_AWARE[book.id]) return "Self-Aware Soul";
    return "Featured book";
  }

  fetch("https://api.idluminescent.co.za/api/public/books", {
    headers: { Accept: "application/json" }
  })
    .then(function (response) {
      if (!response.ok) throw new Error("no");
      return response.json();
    })
    .then(function (data) {
      var book = ((data && data.items) || []).filter(function (item) {
        return Number(item.is_featured) === 1;
      })[0];
      if (!book || !book.title) return;

      var page = "/books/" + slug(book.title) + "/";
      var cover = panel.querySelector("a.cover");
      var image = panel.querySelector("img.real");
      var kicker = panel.querySelector(".kicker");
      var heading = panel.querySelector("h2");
      var meta = panel.querySelector(".feature-kobo-meta");
      var subtitle = panel.querySelector(".sub");
      var blurb = panel.querySelector(".blurb");
      var openBtn = panel.querySelector(".btn-kobo") ||
        panel.querySelector(".cta-row a") ||
        panel.querySelector("a.btn-line");
      var titleSpot = panel.querySelector(".cover .ct");
      var authorSpot = panel.querySelector(".cover .cb");

      if (cover) {
        cover.href = page;
        cover.setAttribute("aria-label", book.title);
      }
      if (image && book.cover_image) {
        image.src = book.cover_image;
        image.alt = "Cover of " + book.title;
      }
      if (titleSpot) titleSpot.textContent = book.title;
      if (authorSpot) authorSpot.textContent = "KC Chikolwa";
      if (heading) heading.textContent = book.title;
      if (meta) meta.textContent = "By KC Chikolwa";
      if (subtitle) {
        subtitle.textContent = book.subtitle || "";
        subtitle.style.display = book.subtitle ? "" : "none";
      }
      if (blurb) {
        var about = book.subtitle
          ? book.subtitle + (book.description ? " — " + clip(book.description, 220) : "")
          : clip(book.description, 280);
        blurb.textContent = about || "A title from ID Luminescent Publishing.";
      }
      if (kicker) kicker.textContent = seriesOf(book);
      if (openBtn) {
        openBtn.href = page;
        openBtn.textContent = "Open the book";
      }
    })
    .catch(function () {});
})();
