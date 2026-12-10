/* Reader portal: catalogue, borrowing, shelf, profile */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  var user = FX.requireRole("user");
  if (!user) return;

  var state = { q: "", subject: "All", source: "all" };
  var ibooksCache = null;     // cached EF books
  var olResults = null;       // cached OL results for current query
  var olQuery = "";           // last OL query

  /* ---------------- internet books helpers ---------------- */
  function loadIBooks() {
    if (ibooksCache) return ibooksCache;
    try { var c = JSON.parse(localStorage.getItem(DB.INTERNET_BOOKS_CACHE_KEY)); if (c && c.books) ibooksCache = c.books; } catch (e) {}
    return ibooksCache;
  }
  function clearIBooksCache() { ibooksCache = null; }

  function fetchOLBooks(query, cb) {
    if (olQuery === query && olResults) { cb(olResults); return; }
    olQuery = query;
    // Use XHR to hit Open Library (same pattern as store.js searchOpenLibrary)
    var q = encodeURIComponent(String(query || "").trim());
    if (!q) { olResults = []; cb([]); return; }
    var url = "https://openlibrary.org/search.json?q=" + q + "&limit=10&fields=title,author_name,author_key,first_publish_year,subject,cover_i,key";
    var xhr = new XMLHttpRequest();
    xhr.open("GET", url, true);
    xhr.timeout = 8000;
    xhr.onload = function () {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var data = JSON.parse(xhr.responseText);
          olResults = (data.docs || []).map(function (doc) {
            var coverId = doc.cover_i || 0;
            var coverUrl = coverId ? "https://covers.openlibrary.org/b/id/" + coverId + "-M.jpg" : "";
            var authors = (doc.author_name || []).join(", ");
            var year = doc.first_publish_year || "";
            var subjects = (doc.subject || []).slice(0, 3).join(", ");
            var key = doc.key || "";
            var id = "ol_" + DB.hash(doc.title + authors + year + Date.now()).toString(36);
            return {
              id: id, type: "openlibrary", title: doc.title || "Untitled",
              author1: authors || "Unknown", url: key ? "https://openlibrary.org" + key.replace("/works/", "") : "",
              format: "Online" + (year ? " · " + year : ""), sourceFile: "Open Library",
              subject: subjects || "General", tags: subjects, copies: 1, issued: [],
              addedOn: DB.nowIso(), isRealBook: false, coverUrl: coverUrl, coverId: coverId || null,
              openLibraryKey: key, previewUrl: doc.preview_url || ""
            };
          });
          cb(olResults);
        } catch (e) { cb([]); }
      } else { cb([]); }
    };
    xhr.onerror = function () { cb([]); };
    xhr.ontimeout = function () { cb([]); };
    xhr.send();
  }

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
    // Source chips FIRST
    var sources = [
      { key: "all", label: "All sources" },
      { key: "local", label: "Local library" },
      { key: "internet", label: "EbookFoundation" },
      { key: "openlibrary", label: "Open Library" }
    ];
    sources.forEach(function (s) {
      var b = document.createElement("button");
      b.className = "chip" + (state.source === s.key ? " is-on" : "");
      b.textContent = s.label;
      b.addEventListener("click", function () {
        state.source = s.key;
        renderChips();
        renderGrid();
      });
      host.appendChild(b);
    });
    // Subject chips after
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
    // Source filter
    var source = state.source;
    if (source === "local" && b.type !== "local") return false;
    if (source === "internet" && b.type !== "internet") return false;
    if (source === "openlibrary" && b.type !== "openlibrary") return false;
    // Subject filter
    if (state.subject !== "All" && (b.subject || "General") !== state.subject) return false;
    // Text query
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
    var hasFile = !!b.file;
    card.innerHTML =
      FX.coverHTML(b) +
      '<button class="fav' + (fav ? " is-on" : "") + '" title="Star this book" aria-label="Star this book">' +
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 3l2.6 5.6 6.1.8-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.4l6.1-.8z"/></svg></button>' +
      "<div>" +
      "<h3>" + FX.esc(b.title) + "</h3>" +
      '<p class="by">' + FX.esc([b.author1, b.author2].filter(Boolean).join(" & ")) + "</p>" +
      '<p class="tags">' + FX.esc(b.subject) + (b.tags ? " · " + FX.esc(b.tags) : "") + "</p>" +
      (hasFile ? '<span class="file-badge" style="display:inline-block;margin-top:.3rem;padding:.12rem .5rem;border-radius:999px;font-size:.65rem;font-weight:700;background:rgba(168,50,50,.12);color:var(--rust);border:1px solid rgba(168,50,50,.2)">📄 Attached file</span>' : '') +
      "</div>" +
      '<div class="book-card__row">' +
      '<span class="avail"><b>' + avail + "</b>/" + b.copies + " free</span>" +
      '<div class="btn-group" style="display:flex;gap:.45rem;flex-wrap:wrap">' +
      (hasFile
        ? '<button class="btn btn--sm" data-fileid="' + FX.escAttr(b.id) + '">View file</button>'
        : '') +
      '<button class="btn btn--sm ' + (mine ? "btn--ghost" : avail ? "" : "btn--ghost") + '">' +
      (mine ? "On your shelf" : avail ? "Borrow" : "Waitlisted") + "</button>" +
      "</div>" +
      "</div>";

    card.querySelector(".fav").addEventListener("click", function () {
      var res = DB.toggleFavorite(user, b.id);
      user = DB.session() || user;
      this.classList.toggle("is-on", res.on);
      FX.toast(res.on ? b.title + " added to your reading list." : b.title + " removed from your list.", res.on ? "Starred" : "Unstarred");
      renderShelfCounts();
    });

    // File download button
    var fileBtn = card.querySelector('[data-fileid]');
    if (fileBtn) {
      fileBtn.addEventListener("click", function () {
        if (!b.file) { FX.toast("No file attached.", "File unavailable", "bad"); return; }
        var a = document.createElement("a");
        a.href = b.file;
        a.download = b.title.replace(/[^a-zA-Z0-9]/g, '_') + '.' + (b.file.match(/data:.*?;(.*?)$/)?.[1]?.split('/')[1] || 'pdf');
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        FX.toast(b.title + " — file downloaded.", "Downloaded");
      });
    }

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

  function internetCard(b, i) {
    var fav = DB.isFav(user, b.id);
    var hasDownload = !!(DB.getDownloads() || []).some(function (d) { return d.bookId === b.id; });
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
      '<p class="muted" style="font-size:.75rem;margin-top:.25rem">' +
      (b.type === "openlibrary"
        ? '<span class="ol-badge" style="display:inline-block;padding:.12rem .45rem;border-radius:999px;font-size:.65rem;font-weight:700;letter-spacing:.04em">Open Library</span>'
        : '<span class="ef-badge" style="display:inline-block;padding:.12rem .45rem;border-radius:999px;font-size:.65rem;font-weight:700;letter-spacing:.04em">EbookFoundation</span>') +
      (b.coverUrl
        ? '<br><a href="' + b.coverUrl + '" target="_blank" class="cover-link">View cover →</a>'
        : '') +
      (b.url ? '<br><a href="' + b.url + '" target="_blank" class="cover-link">View source →</a>' : '') +
      "</p>" +
      "</div>" +
      '<div class="book-card__row">' +
      '<span class="avail"><b>' + (hasDownload ? 1 : 0) + "</b>/" + b.copies + " owned</span>" +
      '<div class="btn-group" style="display:flex;gap:.45rem;flex-wrap:wrap">' +
      (b.type === "internet"
        ? '<button class="btn btn--sm" data-iaction="temp" data-bookid="' + FX.escAttr(b.id) + '">Download 7-day</button>' +
          '<button class="btn btn--sm" data-iaction="permanent" data-bookid="' + FX.escAttr(b.id) + '">Adopt forever</button>'
        : '<button class="btn btn--sm" data-iaction="view" data-bookid="' + FX.escAttr(b.id) + '">View on Open Library</button>' +
          '<span class="muted" style="font-size:.75rem;display:flex;align-items:center">Not in EF catalogue — cannot adopt</span>') +
      "</div>" +
      "</div>";

    card.querySelector(".fav").addEventListener("click", function () {
      var res = DB.toggleFavorite(user, b.id);
      user = DB.session() || user;
      this.classList.toggle("is-on", res.on);
      FX.toast(res.on ? b.title + " added to your reading list." : b.title + " removed from your list.", res.on ? "Starred" : "Unstarred");
      renderShelfCounts();
    });

    card.querySelectorAll("[data-iaction]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var action = this.dataset.iaction;
        var bookId = this.dataset.bookid;
        var book = loadIBooks().find(function (x) { return x.id === bookId; }) || olResults.find(function (x) { return x.id === bookId; });
        if (!book) return;
        if (action === "temp") {
          var res = DB.addDownload(book, "temp");
          if (!res.ok) { FX.toast(res.msg, "Download failed", "bad"); return; }
          FX.toast(book.title + " → 7-day temp download. It self-destructs after 7 days.", "Downloaded");
          renderGrid();
        } else if (action === "permanent") {
          var res = DB.adoptInternetBook(bookId);
          if (!res.ok) { FX.toast(res.msg, "Adopt failed", "bad"); return; }
          FX.toast(book.title + " adopted to your library. You can now borrow it.", "Adopted");
          clearIBooksCache();
          renderGrid();
          renderShelfCounts();
        } else if (action === "view") {
          if (book.url) window.open(book.url, "_blank");
          else FX.toast("No link available", "Open Library book", "info");
        }
      });
    });
    return card;
  }

  function renderGrid() {
    var grid = $("#grid");
    grid.innerHTML = "";
    var idx = 0;

    // Local books (always load synchronously)
    var localBooks = DB.books();
    var localInView = localBooks.filter(matches);
    localInView.forEach(function (b) {
      var c = bookCard(b);
      c.setAttribute("data-reveal", "");
      c.style.setProperty("--i", idx % 6);
      grid.appendChild(c);
      idx++;
    });

    // Internet books (EF + OL) — load if needed
    var source = state.source;
    var needInternet = source === "all" || source === "internet" || source === "openlibrary";
    if (needInternet || state.q.trim()) {
      var ibooks = loadIBooks();
      var q = state.q.trim();

      // EF books
      if (source === "all" || source === "internet") {
        var efFiltered = ibooks.filter(matches);
        efFiltered.forEach(function (b) {
          var c = internetCard(b, idx);
          c.setAttribute("data-reveal", "");
          c.style.setProperty("--i", idx % 6);
          grid.appendChild(c);
          idx++;
        });
      }

      // OL books — async fetch if query present
      if ((source === "all" || source === "openlibrary") && q) {
        var calling = true;
        fetchOLBooks(q, function (results) {
          olResults = results;
          var olFiltered = results.filter(matches);
          olFiltered.forEach(function (b) {
            var c = internetCard(b, idx);
            c.setAttribute("data-reveal", "");
            c.style.setProperty("--i", idx % 6);
            grid.appendChild(c);
            idx++;
          });
          FX.initReveal();
          FX.initTilt();
          updateCount(idx, localBooks.length, ibooks.length, results.length);
        });
        calling = false;
        // Update count optimistically while OL is loading
        updateCount(idx, localBooks.length, ibooks.length, 0);
        return;
      }
    }

    FX.initReveal();
    FX.initTilt();
    updateCount(idx, localBooks.length, loadIBooks().length, 0);
  }

  function updateCount(found, localTotal, internetTotal, olTotal) {
    var s = state.source, q = state.q.trim();
    var parts = [];
    if (s === "all") {
      parts.push(found + " titles");
    } else if (s === "local") {
      parts.push(found + " of " + localTotal + " local titles");
    } else if (s === "internet") {
      parts.push(found + " of " + internetTotal + " EF titles");
    } else {
      parts.push(found + " titles");
    }
    $("#resultCount").textContent = parts.join(", ");
    $("#gridEmpty").style.display = found > 0 ? "none" : "block";
  }

  $("#search").addEventListener("input", function () {
    state.q = this.value;
    state.source = "all";
    renderChips();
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
