/* Landing page wiring: rotating 3D ring, ticker, shelf, hero counters */
(function () {
  "use strict";

  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }

  function boot() {
    var books = DB.books();

    /* --- hero meta counts --- */
    var titles = document.getElementById("m-titles");
    var copies = document.getElementById("m-copies");
    if (titles) titles.textContent = books.length + "+";
    if (copies) copies.textContent = books.reduce(function (n, b) { return n + b.copies; }, 0);

    /* --- rotating 3D ring (8 covers) --- */
    var ring = document.getElementById("ring");
    if (ring) {
      var picks = books.slice(0, 8);
      picks.forEach(function (b, i) {
        var item = el("div", "ring__item");
        item.style.setProperty("--i", i);
        item.innerHTML = FX.coverHTML(b);
        ring.appendChild(item);
      });
    }

    /* --- ticker --- */
    var ticker = document.getElementById("ticker");
    if (ticker) {
      var words = books.map(function (b) { return b.title; });
      words.push("Borrow · Return · Repeat", "14-day loans", "Fine: ₹2 per late day");
      var html = words.map(function (w) { return "<span>" + FX.esc(w) + "</span>"; }).join("");
      ticker.innerHTML = html + html; // duplicated for seamless loop
    }

    /* --- shelf preview --- */
    var shelf = document.getElementById("shelf");
    if (shelf) {
      books.slice(0, 10).forEach(function (b, i) {
        var card = el("div", "shelf__book");
        card.setAttribute("data-tilt", "10");
        card.style.setProperty("--i", i % 4);
        card.innerHTML = FX.coverHTML(b) +
          "<h4>" + FX.esc(b.title) + "</h4>" +
          "<p>" + FX.esc(b.author1) + " · " + DB.available(b) + "/" + b.copies + " free</p>";
        card.addEventListener("click", function () {
          sessionStorage.setItem("no_veil", "1");
          window.location.href = "usr_login.html";
        });
        shelf.appendChild(card);
      });
      if (window.FX) FX.initTilt && FX.initTilt();
    }

    /* --- reset demo data --- */
    var reset = document.getElementById("reset-data");
    if (reset) {
      reset.addEventListener("click", function (e) {
        e.preventDefault();
        DB.reset();
        FX.toast("Catalogue, accounts and loans restored to defaults.", "Demo data reset", "ok");
        setTimeout(function () { location.reload(); }, 900);
      });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
