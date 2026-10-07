/* Reader portal: catalogue, borrowing, shelf, profile */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  var user = FX.requireRole("user");
  if (!user) return;

  var state = { q: "", subject: "All" };

  /* ---------------- tabs ---------------- */
  function movePill(btn) {
    var tabs = $("#tabs"), pill = $("#tabPill");
    if (!btn) return;
    var pad = parseFloat(getComputedStyle(tabs).paddingLeft) || 0;
    pill.style.width = btn.offsetWidth + "px";
    pill.style.transform = "translateX(" + (btn.offsetLeft - pad) + "px)";
  }

  function showTab(name, push) {
    var btn = $$("#tabs button").filter(function (b) { return b.dataset.tab === name; })[0];
    if (!btn) name = "catalogue", btn = $("#tabs button");
    $$("#tabs button").forEach(function (b) { b.classList.toggle("is-on", b === btn); });
    $$(".tab-panel").forEach(function (p) { p.classList.toggle("is-on", p.id === "panel-" + name); });
    movePill(btn);
    if (push !== false) history.replaceState(null, "", "#" + name);
    if (name === "shelf") renderShelf();
    if (name === "profile") renderProfile();
    FX.initReveal();
  }

  $$("#tabs button").forEach(function (b) {
    b.addEventListener("click", function () { showTab(b.dataset.tab); });
  });
  document.addEventListener("click", function (e) {
    var link = e.target.closest && e.target.closest("[data-tab-link]");
    if (link) { e.preventDefault(); showTab(link.dataset.tabLink); }
  });

  /* ---------------- greeting ---------------- */
  function initials(name) {
    return name.split(/\s+/).map(function (w) { return w[0]; }).join("").slice(0, 2).toUpperCase();
  }
  function paintGreeting() {
    var first = user.name.split(" ")[0];
    var hour = new Date().getHours();
    var when = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
    $("#firstName").textContent = first;
    $("#greetingLine").textContent = when + ", " + first + ". Your shelf is waiting — search the stacks, borrow a volume and keep an eye on those due dates.";
    $("#cardNo").textContent = "ATH-" + String(DB.hash(user.email) % 100000).padStart(5, "0");
    var av = initials(user.name);
    $("#avatar").innerHTML = av + "<small>" + (user.role === "admin" ? "Staff" : "Reader") + "</small>";
  }

  /* ---------------- catalogue ---------------- */
  function subjects() {
    var set = {};
    DB.books().forEach(function (b) { set[b.subject || "General"] = 1; });
    return ["All"].concat(Object.keys(set).sort());
  }

  function renderChips() {
    var host = $("#chips");
    host.innerHTML = "";
    subjects().forEach(function (s) {
      var b = document.createElement("button");
      b.className = "chip" + (s === state.subject ? " is-on" : "");
      b.textContent = s;
      b.addEventListener("click", function () {
        state.subject = s;
        renderChips();
        renderGrid();
      });
      host.appendChild(b);
    });
  }

  function matches(b) {
    if (state.subject !== "All" && (b.subject || "General") !== state.subject) return false;
    var q = state.q.toLowerCase().trim();
    if (!q) return true;
    return [b.title, b.author1, b.author2, b.subject, b.tags, b.code]
      .join(" ").toLowerCase().indexOf(q) >= 0;
  }

  function bookCard(b) {
    var avail = DB.available(b);
    var fav = DB.isFav(user, b.id);
    var mine = (b.issued || []).some(function (l) { return l.email === user.email; });
    var card = document.createElement("article");
    card.className = "book-card tilt";
    card.setAttribute("data-tilt", "7");
    card.innerHTML =
      FX.coverHTML(b) +
      '<button class="fav' + (fav ? " is-on" : "") + '" title="Star this book" aria-label="Star this book">' +
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 3l2.6 5.6 6.1.8-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.4l6.1-.8z"/></svg></button>' +
      "<div>" +
      "<h3>" + FX.esc(b.title) + "</h3>" +
      '<p class="by">' + FX.esc([b.author1, b.author2].filter(Boolean).join(" & ")) + "</p>" +
      '<p class="tags">' + FX.esc(b.subject) + (b.tags ? " · " + FX.esc(b.tags) : "") + "</p>" +
      "</div>" +
      '<div class="book-card__row">' +
      '<span class="avail"><b>' + avail + "</b>/" + b.copies + " free</span>" +
      '<button class="btn btn--sm ' + (mine ? "btn--ghost" : avail ? "" : "btn--ghost") + '">' +
      (mine ? "On your shelf" : avail ? "Borrow" : "Waitlisted") + "</button>" +
      "</div>";

    card.querySelector(".fav").addEventListener("click", function () {
      var res = DB.toggleFavorite(user, b.id);
      user = DB.session() || user;
      this.classList.toggle("is-on", res.on);
      FX.toast(res.on ? b.title + " added to your reading list." : b.title + " removed from your list.", res.on ? "Starred" : "Unstarred");
      renderShelfCounts();
    });

    var borrowBtn = card.querySelector(".book-card__row .btn");
    borrowBtn.addEventListener("click", function () {
      if (mine) { showTab("shelf"); return; }
      var res = DB.borrow(b.id, user);
      if (!res.ok) { FX.toast(res.msg, "Cannot borrow", "bad"); return; }
      FX.toast(b.title + " is yours until " + res.due + ".", "Loaned");
      renderGrid();
      renderShelfCounts();
    });
    return card;
  }

  function renderGrid() {
    var grid = $("#grid");
    var list = DB.books().filter(matches);
    grid.innerHTML = "";
    list.forEach(function (b, i) {
      var c = bookCard(b);
      c.setAttribute("data-reveal", "");
      c.style.setProperty("--i", i % 6);
      grid.appendChild(c);
    });
    $("#gridEmpty").style.display = list.length ? "none" : "block";
    $("#resultCount").textContent = list.length + " of " + DB.books().length + " titles";
    FX.initReveal();
    FX.initTilt();
  }

  $("#search").addEventListener("input", function () {
    state.q = this.value;
    renderGrid();
  });

  /* ---------------- shelf ---------------- */
  function renderShelfCounts() {
    var loans = DB.loansOf(user.email).length;
    var favs = (user.favorites || []).length;
    $("#shelfCount").textContent = loans + favs;
  }

  function renderShelf() {
    user = DB.session() || user;
    var loans = DB.loansOf(user.email);
    var host = $("#loans");
    host.innerHTML = "";
    loans.forEach(function (entry, i) {
      var meta = FX.dueMeta(entry.loan.due);
      var row = document.createElement("article");
      row.className = "loan loan--" + meta.cls;
      row.setAttribute("data-reveal", "");
      row.style.setProperty("--i", i % 4);
      row.innerHTML =
        FX.coverHTML(entry.book) +
        '<div class="loan__info"><h3>' + FX.esc(entry.book.title) + "</h3>" +
        '<div class="meta"><span>Borrowed <b>' + FX.relTime(entry.loan.at) + "</b></span>" +
        "<span>Due <b>" + entry.loan.due + "</b></span>" +
        "<span class='badge badge--" + meta.cls + "'>" + meta.text + "</span>" +
        (entry.fine ? "<span class='badge badge--bad'>Fine ₹" + entry.fine + "</span>" : "") +
        "</div></div>" +
        '<div class="loan__actions"><button class="btn btn--sm">Return</button></div>';
      row.querySelector("button").addEventListener("click", function () {
        var res = DB.returnBook(entry.book.id, user.email);
        if (!res.ok) { FX.toast(res.msg, "Return failed", "bad"); return; }
        FX.toast(res.fine ? res.title + " returned late — fine ₹" + res.fine + "." : res.title + " returned. No fine, nice work.",
          "Returned", res.fine ? "bad" : "ok");
        renderShelf();
        renderShelfCounts();
        renderGrid();
      });
      host.appendChild(row);
    });
    $("#loansEmpty").style.display = loans.length ? "none" : "block";

    /* favourites / reading list */
    var favs = (user.favorites || []).map(function (f) {
      return { fav: f, book: DB.findBook(f.id) };
    }).filter(function (x) { return x.book; });
    var fhost = $("#favorites");
    fhost.innerHTML = "";
    var statusLabel = { want: "Want to read", reading: "Reading now", finished: "Finished" };
    favs.forEach(function (x, i) {
      var row = document.createElement("article");
      row.className = "loan";
      row.setAttribute("data-reveal", "");
      row.style.setProperty("--i", i % 4);
      row.innerHTML =
        FX.coverHTML(x.book) +
        '<div class="loan__info"><h3>' + FX.esc(x.book.title) + "</h3>" +
        '<div class="meta"><span>' + FX.esc(x.book.author1) + "</span>" +
        '<span class="badge badge--info">' + statusLabel[x.fav.status] + "</span></div></div>" +
        '<div class="loan__actions">' +
        '<select class="status-select">' +
        '<option value="want"' + (x.fav.status === "want" ? " selected" : "") + '>Want to read</option>' +
        '<option value="reading"' + (x.fav.status === "reading" ? " selected" : "") + '>Reading now</option>' +
        '<option value="finished"' + (x.fav.status === "finished" ? " selected" : "") + ">Finished</option>" +
        "</select>" +
        '<button class="btn btn--sm btn--ghost">Remove</button></div>';
      row.querySelector("select").addEventListener("change", function () {
        DB.setFavStatus(user, x.book.id, this.value);
        FX.toast(x.book.title + " → " + statusLabel[this.value], "Reading list updated");
        renderProfileStats();
      });
      row.querySelector("button").addEventListener("click", function () {
        DB.toggleFavorite(user, x.book.id);
        user = DB.session() || user;
        renderShelf();
        renderShelfCounts();
        renderGrid();
      });
      fhost.appendChild(row);
    });
    $("#favEmpty").style.display = favs.length ? "none" : "block";
    renderShelfCounts();
    FX.initReveal();
  }

  /* ---------------- profile ---------------- */
  function renderProfileStats() {
    user = DB.session() || user;
    var loans = DB.loansOf(user.email);
    var fines = loans.reduce(function (n, l) { return n + l.fine; }, 0);
    var favs = user.favorites || [];
    var finished = favs.filter(function (f) { return f.status === "finished"; }).length;
    $("#sLoans").textContent = loans.length;
    $("#sFavs").textContent = favs.length;
    $("#sFines").textContent = "₹" + fines;
    $("#sDone").textContent = finished;

    var counts = { want: 0, reading: 0, finished: 0 };
    favs.forEach(function (f) { counts[f.status] = (counts[f.status] || 0) + 1; });
    var rows = [
      ["Want to read", counts.want, "var(--sky)"],
      ["Reading now", counts.reading, "var(--gold)"],
      ["Finished", counts.finished, "var(--forest-500)"],
      ["On loan", loans.length, "var(--rust)"]
    ];
    var max = Math.max.apply(null, rows.map(function (r) { return r[1]; }).concat([1]));
    var host = $("#readingBars");
    host.innerHTML = "";
    rows.forEach(function (r) {
      var d = document.createElement("div");
      d.className = "bar-row";
      d.innerHTML = '<span class="lbl">' + r[0] + '</span><span class="track"><span class="fill" style="background:' + r[2] + '"></span></span><span class="val">' + r[1] + "</span>";
      host.appendChild(d);
      requestAnimationFrame(function () {
        d.querySelector(".fill").style.width = Math.round(r[1] / max * 100) + "%";
      });
    });
  }

  function renderProfile() {
    user = DB.session() || user;
    var av = initials(user.name);
    $("#pAvatar").innerHTML = av + "<small>Reader</small>";
    $("#pName").textContent = user.name;
    $("#pRoll").textContent = user.roll || "—";
    $("#pEmail").textContent = user.email;
    $("#pDob").textContent = user.dob || "—";
    $("#pSince").textContent = user.createdAt;
    $("#pCard").textContent = "ATH-" + String(DB.hash(user.email) % 100000).padStart(5, "0");
    renderProfileStats();
  }

  /* ---------------- misc ---------------- */
  FX.bindLogout($("#logoutBtn"), "Signed out. Your shelf is saved.");
  FX.bindLogout($("#logoutBtn2"), "Signed out. Your shelf is saved.");
  var wipe = $("#wipeBtn");
  if (wipe) wipe.addEventListener("click", function () {
    if (!confirm("Clear your starred list? Loans are unaffected.")) return;
    user.favorites = [];
    DB.save();
    renderProfile();
    renderShelfCounts();
    renderGrid();
    FX.toast("Reading list cleared.", "Done");
  });

  window.addEventListener("resize", function () {
    var active = $("#tabs button.is-on");
    movePill(active);
  });

  /* ---------------- boot ---------------- */
  paintGreeting();
  renderChips();
  renderGrid();
  renderShelfCounts();
  var hash = (location.hash || "").replace("#", "");
  showTab(["catalogue", "shelf", "profile"].indexOf(hash) >= 0 ? hash : "catalogue", false);
  requestAnimationFrame(function () { movePill($("#tabs button.is-on")); });
})();
