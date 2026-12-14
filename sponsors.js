/* Render active sponsor placements promised by the sponsorship tiers.
   The principal sponsor name comes from the dashboard. Premium sponsors show the name with the logo. */
(function () {
  "use strict";
  if (window.__idlSponsorsLoaded) return;
  window.__idlSponsorsLoaded = true;

  var API = "https://api.idluminescent.co.za/api/public/sponsors";

  function tierOf(item) {
    return String((item && (item.package_type || item.tier)) || "").toLowerCase().trim();
  }

  function belongsTo(item, tier) {
    return tierOf(item).indexOf(tier) !== -1;
  }

  function makeSponsor(item, className) {
    var page = item && item.id != null ? "/sponsorship/partner/?id=" + encodeURIComponent(String(item.id)) : "";
    var node = document.createElement(page || item.website_url ? "a" : "div");
    node.className = className || "sponsor-placement-card";
    if (page) {
      node.href = page;
    } else if (item.website_url) {
      node.href = item.website_url;
      node.target = "_blank";
      node.rel = "noopener noreferrer sponsored";
    }
    var company = String((item && (item.company_name || item.name)) || "").trim();
    if (item && item.logo_url) {
      var image = document.createElement("img");
      image.src = item.logo_url;
      image.alt = company || "Sponsor";
      image.loading = "lazy";
      image.decoding = "async";
      node.appendChild(image);
    }
    if (company) {
      var name = document.createElement("span");
      name.className = "sponsor-placement-name";
      name.textContent = company;
      node.appendChild(name);
    } else if (!(item && item.logo_url)) {
      var fallback = document.createElement("span");
      fallback.className = "sponsor-placement-name";
      fallback.textContent = "Sponsor";
      node.appendChild(fallback);
    }
    return node;
  }

  function addStyle() {
    if (document.getElementById("idl-sponsor-styles")) return;
    var style = document.createElement("style");
    style.id = "idl-sponsor-styles";
    style.textContent = ""
      + ".sponsor-placement{font-family:Inter,Arial,sans-serif;color:var(--ink,#2b2622)}"
      + ".sponsor-placement-title{font:800 10px/1.4 Inter,Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--soft,#6b5e4e);margin:0 0 7px}"
      + ".sponsor-placement-card{display:inline-flex;align-items:center;justify-content:center;gap:8px;color:inherit;text-decoration:none;font-weight:700}"
      + ".sponsor-placement-card img{display:block;max-width:130px;max-height:42px;width:auto;object-fit:contain}"
      + ".sponsor-placement-name{font-size:13px;font-weight:700;line-height:1.25;max-width:11rem}"
      + ".sponsor-principal{display:flex;align-items:center;gap:10px;margin-left:auto;padding:6px 12px;border-left:1px solid var(--line,#c4b39a);font:700 11px/1.3 Inter,Arial,sans-serif;text-decoration:none;color:inherit;border-radius:10px;position:relative}"
      + "header.bar>.sponsor-principal{margin:0;border-left:0;border-top:1px solid var(--line,#d9ccb4);justify-content:center;padding:10px 16px}"
      + ".sponsor-principal img{display:block;max-width:110px;max-height:36px;width:auto;object-fit:contain;border-radius:4px}"
      + ".sponsor-principal-copy{display:flex;flex-direction:column;gap:1px;min-width:0}"
      + ".sponsor-principal-kicker{font:800 9px/1.2 Inter,Arial,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:var(--soft,#6b5e4e)}"
      + ".sponsor-principal-name{font:800 12px/1.2 Inter,Arial,sans-serif;letter-spacing:.04em;color:#1a4f8c}"
      + ".sponsor-principal-sub{font:600 10px/1.2 Inter,Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#3a6ea5}"
      + ".sponsor-principal{"
      + "animation:idl-sponsor-glow 4.8s ease-in-out infinite;"
      + "will-change:filter,opacity,box-shadow;"
      + "}"
      + ".sponsor-principal img{"
      + "animation:idl-sponsor-logo-pulse 3.6s ease-in-out infinite;"
      + "will-change:filter,opacity;"
      + "}"
      + "@keyframes idl-sponsor-glow{"
      + "0%,100%{opacity:0.92;box-shadow:0 0 0 0 rgba(58,110,165,0);filter:brightness(1)}"
      + "35%{opacity:1;box-shadow:0 0 14px 2px rgba(58,110,165,0.28),0 0 28px 4px rgba(120,170,220,0.12);filter:brightness(1.06)}"
      + "55%{opacity:0.97;box-shadow:0 0 8px 1px rgba(58,110,165,0.18);filter:brightness(1.02)}"
      + "75%{opacity:1;box-shadow:0 0 16px 3px rgba(58,110,165,0.32),0 0 32px 6px rgba(140,190,235,0.14);filter:brightness(1.08)}"
      + "}"
      + "@keyframes idl-sponsor-logo-pulse{"
      + "0%,100%{opacity:0.9;filter:brightness(1) drop-shadow(0 0 0 rgba(58,110,165,0))}"
      + "40%{opacity:1;filter:brightness(1.1) drop-shadow(0 0 6px rgba(58,110,165,0.45))}"
      + "70%{opacity:0.96;filter:brightness(1.04) drop-shadow(0 0 3px rgba(58,110,165,0.25))}"
      + "}"
      + "@media (prefers-reduced-motion: reduce){"
      + ".sponsor-principal,.sponsor-principal img{animation:none !important;opacity:1 !important;filter:none !important;box-shadow:none !important}"
      + "}"
      + ".sponsor-strip{padding:18px 21px;text-align:center;border-bottom:1px solid var(--line,#c4b39a);background:var(--wash,#f6f1e6)}"
      + ".sponsor-strip .sponsor-placement-card{margin:0 10px}"
      + ".sponsor-footer{display:flex;flex-direction:column;gap:14px;padding-top:16px}"
      + ".sponsor-footer-group{display:flex;align-items:center;flex-wrap:wrap;gap:10px 18px}"
      + ".sponsor-footer-group .sponsor-placement-title{width:100%;margin-bottom:0}"
      + "@media(min-width:861px){"
      + "header.bar .wrap{gap:13px}"
      + "header.bar .wrap>.brand{flex:0 0 auto;max-width:none;position:relative;z-index:2}"
      + "header.bar .wrap>.sponsor-principal{flex:0 0 auto;margin-left:13px;position:relative;z-index:1}"
      + "header.bar .wrap>.nav{margin-left:auto;gap:13px;min-width:0}"
      + "}"
      + "@media(max-width:860px){"
      + "header.bar .wrap{flex-wrap:wrap;align-items:center}"
      + "header.bar .wrap>.brand{order:1;flex:1 1 auto;max-width:calc(100% - 96px);min-width:0;position:relative;z-index:2}"
      + "header.bar .wrap>.brand span{overflow:hidden}"
      + "header.bar .wrap>.menu-btn{order:2;flex:0 0 auto;position:relative;z-index:2}"
      + "header.bar .wrap>.nav{order:3}"
      + "header.bar>.sponsor-principal img{width:auto;height:26px;max-width:42vw;max-height:26px}"
      + ".sponsor-footer-group{justify-content:center}"
      + ".sponsor-strip{padding:14px 12px}"
      + "}";
    document.head.appendChild(style);
  }

  function addPrincipalToHeader(sponsors) {
    var principal = sponsors.filter(function (item) { return belongsTo(item, "principal"); })[0];
    var headerWrap = document.querySelector("header .wrap");
    if (!principal || !headerWrap || document.querySelector(".sponsor-principal")) return;

    var company = String(principal.company_name || principal.name || "Sponsor").trim();
    var page = principal.id != null ? "/sponsorship/partner/?id=" + encodeURIComponent(String(principal.id)) : "";
    var placement = document.createElement(page || principal.website_url ? "a" : "div");
    placement.className = "sponsor-principal";
    placement.setAttribute("aria-label", "Principal sponsor: " + company);
    if (page) {
      placement.href = page;
    } else if (principal.website_url) {
      placement.href = principal.website_url;
      placement.target = "_blank";
      placement.rel = "noopener noreferrer sponsored";
    }

    if (principal.logo_url) {
      var image = document.createElement("img");
      image.src = principal.logo_url;
      image.alt = company;
      image.loading = "lazy";
      image.decoding = "async";
      placement.appendChild(image);
    }

    var copy = document.createElement("span");
    copy.className = "sponsor-principal-copy";
    var kicker = document.createElement("span");
    kicker.className = "sponsor-principal-kicker";
    kicker.textContent = "Principal Sponsor";
    var name = document.createElement("span");
    name.className = "sponsor-principal-name";
    name.textContent = company;
    copy.appendChild(kicker);
    copy.appendChild(name);
    placement.appendChild(copy);

    var header = headerWrap.closest("header") || headerWrap;
    function park() {
      var narrow = window.matchMedia("(max-width: 860px)").matches;
      if (narrow) {
        var menu = header.querySelector("#mnav");
        if (placement.parentNode !== header) header.insertBefore(placement, menu);
      } else if (placement.parentNode !== headerWrap) {
        var brand = headerWrap.querySelector(".brand");
        if (brand && brand.nextSibling) headerWrap.insertBefore(placement, brand.nextSibling);
        else headerWrap.appendChild(placement);
      }
    }
    park();
    window.addEventListener("resize", park);
  }

  function addFooterSponsors(sponsors) {
    var footerGrid = document.querySelector("footer .foot-grid");
    if (!footerGrid || footerGrid.querySelector(".sponsor-footer")) return;
    var groups = [
      { tier: "premium", label: "Premium sponsors" },
      { tier: "supporting", label: "Supporting sponsors" }
    ];
    var section = document.createElement("div");
    section.className = "sponsor-placement sponsor-footer";
    groups.forEach(function (group) {
      var items = sponsors.filter(function (item) { return belongsTo(item, group.tier); });
      if (!items.length) return;
      var row = document.createElement("div");
      row.className = "sponsor-footer-group";
      var title = document.createElement("p");
      title.className = "sponsor-placement-title";
      title.textContent = group.label;
      row.appendChild(title);
      items.forEach(function (item) { row.appendChild(makeSponsor(item)); });
      section.appendChild(row);
    });
    if (section.childNodes.length) footerGrid.appendChild(section);
  }

  function addTierStrip(container, sponsors, tier, title) {
    var items = sponsors.filter(function (item) { return belongsTo(item, tier); });
    if (!container || !items.length || container.querySelector(".sponsor-strip")) return;
    var section = document.createElement("section");
    section.className = "sponsor-placement sponsor-strip";
    section.setAttribute("aria-label", title);
    var heading = document.createElement("p");
    heading.className = "sponsor-placement-title";
    heading.textContent = title;
    section.appendChild(heading);
    items.forEach(function (item) { section.appendChild(makeSponsor(item)); });
    container.insertAdjacentElement("afterend", section);
  }

  addStyle();
  fetch(API, { headers: { Accept: "application/json" } })
    .then(function (response) {
      if (!response.ok) throw new Error("Sponsor feed unavailable");
      return response.json();
    })
    .then(function (data) {
      var sponsors = data && Array.isArray(data.items) ? data.items : [];
      if (!sponsors.length) return;
      addPrincipalToHeader(sponsors);
      addFooterSponsors(sponsors);

      var path = window.location.pathname.replace(/\/$/, "") || "/";
      if (path === "/articles") {
        addTierStrip(document.querySelector(".pagehead"), sponsors, "premium", "Articles supported by");
      } else if (path === "/books") {
        addTierStrip(document.querySelector(".pagehead"), sponsors, "principal", "Principal sponsor");
      }
    })
    .catch(function () {});
})();
