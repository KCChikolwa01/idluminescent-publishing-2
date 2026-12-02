/* Render active sponsor placements promised by the sponsorship tiers. */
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
    var node = document.createElement(item.website_url ? "a" : "div");
    node.className = className || "sponsor-placement-card";
    if (item.website_url) {
      node.href = item.website_url;
      node.target = "_blank";
      node.rel = "noopener noreferrer sponsored";
    }
    if (item.logo_url) {
      var image = document.createElement("img");
      image.src = item.logo_url;
      image.alt = item.company_name || "Sponsor";
      image.loading = "lazy";
      node.appendChild(image);
    }
    if (!item.logo_url || !item.company_name) {
      var name = document.createElement("span");
      name.className = "sponsor-placement-name";
      name.textContent = item.company_name || "Sponsor";
      node.appendChild(name);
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
      + ".sponsor-placement-name{font-size:13px}"
      + ".sponsor-principal{display:flex;align-items:center;gap:8px;margin-left:auto;padding:5px 10px;border-left:1px solid var(--line,#c4b39a);font:700 11px/1.3 Inter,Arial,sans-serif;text-decoration:none;color:inherit}"
      + ".sponsor-principal img{display:block;max-width:110px;max-height:36px;width:auto;object-fit:contain}"
      + ".sponsor-strip{padding:18px 21px;text-align:center;border-bottom:1px solid var(--line,#c4b39a);background:var(--wash,#f6f1e6)}"
      + ".sponsor-strip .sponsor-placement-card{margin:0 10px}"
      + ".sponsor-footer{display:flex;flex-direction:column;gap:14px;padding-top:16px}"
      + ".sponsor-footer-group{display:flex;align-items:center;flex-wrap:wrap;gap:10px 18px}"
      + ".sponsor-footer-group .sponsor-placement-title{width:100%;margin-bottom:0}"
      + "@media(max-width:700px){"
      + ".bar .wrap{flex-wrap:wrap;justify-content:space-between}"
      + ".bar .wrap>.brand{order:1}"
      + ".bar .wrap>.menu-btn{order:2}"
      + ".bar .wrap>.nav{order:3}"
      + ".bar .wrap>.sponsor-principal{order:4;flex:0 0 100%;min-width:0;justify-content:center;margin:0;padding:8px 0 0;border-left:0;border-top:1px solid var(--line,#d9ccb4)}"
      + ".sponsor-principal img{max-width:90px;max-height:28px}"
      + ".sponsor-footer-group{justify-content:center}"
      + ".sponsor-strip{padding:14px 12px}"
      + "}";
    document.head.appendChild(style);
  }

  function addPrincipalToHeader(sponsors) {
    var principal = sponsors.filter(function (item) { return belongsTo(item, "principal"); })[0];
    var headerWrap = document.querySelector("header .wrap");
    if (!principal || !headerWrap || headerWrap.querySelector(".sponsor-principal")) return;
    var placement = makeSponsor(principal, "sponsor-principal");
    var label = document.createElement("span");
    label.textContent = "Principal sponsor";
    placement.appendChild(label);
    var brand = headerWrap.querySelector(".brand");
    if (brand && brand.nextSibling) headerWrap.insertBefore(placement, brand.nextSibling);
    else headerWrap.appendChild(placement);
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
    .catch(function () {
      // Sponsor placements are optional; leave the page intact if the feed is unavailable.
    });
})();
