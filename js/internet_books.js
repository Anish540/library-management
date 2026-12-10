/* ============================================================
   ATHENAEUM — Internet Book Search (EbookFoundation catalogue)
   fetch · parse · search · download (temp/permanent) · expiry
   ============================================================ */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  var state = {
    books: [],
    olBooks: [],
    q: "",
    subject: "All",
    source: "ef", // "ef" = EbookFoundation, "ol" = Open Library
    filtered: [],
    loading: false,
    error: null
  };

  /* ---------------- boot ---------------- */
  function boot() {
    paintGreeting();
    bindNav();
    bindSearch();
    bindRefresh();
    bindRetry();
    bindSubjectChips();
    bindDownloadToggle();

    // check for expired downloads and auto-mark them
    var expired = DB.checkExpiredDownloads();
    if (expired.length) {
      FX.toast(expired.length + " temporary download(s) have expired and self-destructed.", "Downloads expired", "bad");
    }

    // load cached data immediately
    var cached = null;
    try { cached = JSON.parse(localStorage.getItem(DB.INTERNET_BOOKS_CACHE_KEY || "athenaeum_internet_books_v1")); } catch (e) {}
    if (cached && cached.books) {
      state.books = cached.books;
      renderAll();
    }

    // fetch fresh data from GitHub
    fetchBooks();

    // init reveal for already-visible elements
    FX.initReveal();
  }

  /* ---------------- greeting ---------------- */
  function paintGreeting() {
    var user = DB.session();
    if (user) {
      var first = user.name.split(" ")[0];
      var hour = new Date().getHours();
      var when = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
      $("#greetingUser").textContent = when + ", " + first + ".";
      $("#greetingLine").textContent = "The global catalogue is ready. Search, download temporarily, or adopt a book into your permanent library.";
    } else {
      $("#greetingUser").textContent = "Welcome,";
      $("#greetingLine").textContent = "Search over 8,000 free programming books from the EbookFoundation. Sign in to download or adopt any title.";
    }
  }

  /* ---------------- nav ---------------- */
  function bindNav() {
    // back to home
    $("#backHome").addEventListener("click", function () {
      sessionStorage.setItem("no_veil", "1");
      window.location.href = "index.html";
    });
    // toggle my downloads panel
    $("#ib-my-downloads-toggle").addEventListener("click", function (e) {
      e.preventDefault();
      $("#ib-downloads-section").style.display = ($("#ib-downloads-section").style.display === "none") ? "block" : "none";
      if ($("#ib-downloads-section").style.display === "block") renderDownloads();
    });
    $("#ib-browse-toggle").addEventListener("click", function (e) {
      e.preventDefault();
      $("#ib-subjects-section").style.display = ($("#ib-subjects-section").style.display === "none") ? "block" : "none";
      $("#ib-search-section").style.display = "block";
    });
  }

  /* ---------------- search ---------------- */
  function bindSearch() {
    $("#ibQuery").addEventListener("input", function () {
      state.q = this.value;
      renderFiltered();
      if (state.source === "ol") {
        // re-fetch Open Library results when query changes
        fetchOpenLibrary(true);
      }
    });
    // source toggle buttons
    $$(".ibo-source-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var src = btn.getAttribute("data-source");
        if (src === state.source) return;
        state.source = src;
        $$(".ibo-source-btn").forEach(function (b) {
          b.style.background = b.getAttribute("data-source") === src ? "var(--gold)" : "transparent";
          b.style.color = b.getAttribute("data-source") === src ? "var(--bg)" : "var(--text)";
        });
        // reset olBooks when switching to OL
        if (src === "ol") {
          state.olBooks = [];
          fetchOpenLibrary(true);
        } else {
          renderAll();
        }
      });
    });
    // keyboard: focus search with "/"
    document.addEventListener("keydown", function (e) {
      if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
        var s = $("#ibQuery");
        if (s) { e.preventDefault(); s.focus(); s.select(); }
      }
    });
  }

  function bindRefresh() {
    $("#ibRefresh").addEventListener("click", function () {
      $("#ibLoading").style.display = "flex";
      $("#ibError").style.display = "none";
      $("#ibCount").textContent = "Refreshing…";
      if (state.source === "ol") {
        fetchOpenLibrary(true);
      } else {
        fetchBooks(true);
      }
    });
  }

  function bindRetry() {
    $("#ibRetry").addEventListener("click", function () {
      $("#ibError").style.display = "none";
      fetchBooks(true);
    });
  }

  /* ---------------- subjects ---------------- */
  function bindSubjectChips() {
    // rendered dynamically
  }

  function renderSubjects() {
    var host = $("#ibSubjects");
    if (!host) return;
    // Only show subjects for EbookFoundation source
    $("#ib-subjects-section").style.display = state.source === "ef" ? "block" : "none";
    if (state.source !== "ef") return;
    var set = {};
    state.books.forEach(function (b) {
      var s = b.subject || "Internet";
      set[s] = 1;
    });
    host.innerHTML = "";
    var subjects = Object.keys(set).sort();
    subjects.forEach(function (s) {
      var b = document.createElement("button");
      b.className = "chip" + (s === state.subject ? " is-on" : "");
      b.textContent = s + " (" + state.books.filter(function (x) { return (x.subject || "Internet") === s; }).length + ")";
      b.addEventListener("click", function () {
        state.subject = s;
        renderSubjects();
        renderFiltered();
      });
      host.appendChild(b);
    });
  }

  /* ---------------- fetch books from GitHub ---------------- */
  function fetchBooks(force) {
    if (!force && state.books.length > 0) return; // already have data
    $("#ibLoading").style.display = "flex";
    $("#ibError").style.display = "none";
    $("#ibCount").textContent = "Loading catalogue from EbookFoundation…";

    DB.fetchInternetBooks(
      function (books) {
        state.books = books;
        $("#ibLoading").style.display = "none";
        $("#ibCount").textContent = books.length + " books in catalogue";
        renderAll();
        FX.toast("Global catalogue loaded — " + books.length + " titles.", "Catalogue ready", "ok");
      },
      function (err) {
        $("#ibLoading").style.display = "none";
        $("#ibError").style.display = "block";
        $("#ibErrorMsg").textContent = err || "Could not reach the book index. Check your connection.";
        $("#ibCount").textContent = "0 books (offline)";
      }
    );
  }

  /* ---------------- fetch from Open Library ---------------- */
  function fetchOpenLibrary(force) {
    if (!force && state.olBooks.length > 0) return;
    $("#ibLoading").style.display = "flex";
    $("#ibError").style.display = "none";
    $("#ibCount").textContent = "Searching Open Library…";

    DB.searchOpenLibrary(
      state.q || "programming",
      function (books) {
        state.olBooks = books;
        $("#ibLoading").style.display = "none";
        $("#ibCount").textContent = books.length + " results from Open Library";
        renderAll();
        FX.toast("Open Library search returned " + books.length + " titles.", "Open Library", "ok");
      },
      function (err) {
        $("#ibLoading").style.display = "none";
        $("#ibError").style.display = "block";
        $("#ibErrorMsg").textContent = err || "Could not reach Open Library.";
        $("#ibCount").textContent = "0 results (offline)";
      }
    );
  }

  /* ---------------- render ---------------- */
  function renderAll() {
    renderFiltered();
    renderSubjects();
    renderDownloads();
  }

  function renderFiltered() {
    var grid = $("#ibGrid");
    if (!grid) return;

    var list = state.source === "ol" ? state.olBooks : state.books;
    if (state.source === "ef" && state.subject !== "All") {
      list = list.filter(function (b) { return (b.subject || "Internet") === state.subject; });
    }
    if (state.q) {
      var q = state.q.toLowerCase().trim();
      list = list.filter(function (b) {
        var text = b.type === "openlibrary"
          ? [b.title, b.author1, b.subject, b.previewUrl].join(" ")
          : [b.title, b.author1, b.subject, b.tags, b.url].join(" ");
        return text.toLowerCase().indexOf(q) >= 0;
      });
    }

    state.filtered = list;
    grid.innerHTML = "";

    if (!list.length) {
      $("#ibEmpty").style.display = "block";
      return;
    }
    $("#ibEmpty").style.display = "none";

    list.forEach(function (b, i) {
      var card = document.createElement("article");
      card.className = "book-card tilt";
      card.setAttribute("data-tilt", "7");
      card.style.setProperty("--i", i % 6);

      var isDownloaded = isBookDownloaded(b.id);
      var isExpired = false;
      if (isDownloaded) {
        var dl = getDownloadForBook(b.id);
        if (dl && DB.isDownloadExpired(dl)) isExpired = true;
      }

      var coverUrl = b.type === "openlibrary" && b.coverUrl
        ? b.coverUrl
        : "";
      var coverHtml = "";
      if (coverUrl) {
        coverHtml = '<img class="cover__img" src="' + FX.esc(coverUrl) + '" alt="' + FX.esc(b.title) + ' cover" onerror="this.style.display=\'none\';this.parentNode.classList.add(\'no-img\')">';
      }
      card.innerHTML =
        '<div class="cover' + (coverUrl ? "" : " no-img") + '" style="background:' + DB.coverGradient(b.title + b.code) + '">' +
          coverHtml +
          '<div class="cover__title">' + FX.esc(b.title) + "</div>" +
          '<div class="cover__author">' + FX.esc(b.author1 || "Unknown") + "</div>" +
          '<span class="cover__code">' + FX.esc(b.format || (b.type === "openlibrary" ? "ONLINE" : "EBOOK")) + "</span>" +
          '<span class="cover__badge' + (b.type === "openlibrary" ? " ol-badge" : "") + '">' + (b.type === "openlibrary" ? "OL" : "EF") + '</span>' +
          '<span class="cover__sheen" style="--c1:' + DB.coverColors(b.title + b.code)[0] + '"></span>' +
        "</div>" +
        "<div>" +
          "<h3>" + FX.esc(b.title) + "</h3>" +
          '<p class="by">' + FX.esc(b.author1 || "Unknown") + (b.author2 ? " & " + FX.esc(b.author2) : "") + "</p>" +
          '<p class="tags">' + FX.esc(b.subject) + (b.tags ? " · " + FX.esc(b.tags) : "") + "</p>" +
          '<p class="tags" style="font-size:.7rem;color:var(--muted);margin-top:.2rem">' +
            '<a href="' + FX.esc(b.url) + '" target="_blank" style="color:var(--gold)">' + (b.type === "openlibrary" ? "View on Open Library" : FX.esc(b.url)) + "</a>" +
          "</p>" +
        "</div>" +
        '<div class="book-card__row">' +
          '<span class="avail"><b>' + (isDownloaded ? (isExpired ? "EXPIRED" : "OWNED") : "Not downloaded") + "</b></span>" +
          '<div style="display:flex;gap:.4rem;flex-wrap:wrap">' +
            (isDownloaded && !isExpired
              ? '<button class="btn btn--sm btn--ghost" data-act="remove">Remove</button>'
              : "") +
            (isDownloaded && isExpired
              ? '<button class="btn btn--sm" data-act="redownload" style="color:var(--rust)">Re-download</button>'
              : "") +
            (!isDownloaded
              ? '<button class="btn btn--sm btn--gold" data-act="download-temp">Download (7 days)</button>' +
                (b.type === "internet"
                  ? '<button class="btn btn--sm btn--ghost" data-act="download-perm">Adopt forever</button>'
                  : "")
              : "") +
          "</div>" +
        "</div>";

      // event listeners
      var tempBtn = card.querySelector('[data-act="download-temp"]');
      if (tempBtn) tempBtn.addEventListener("click", function () { downloadBook(b, "temp"); });

      var permBtn = card.querySelector('[data-act="download-perm"]');
      if (permBtn) permBtn.addEventListener("click", function () { downloadBook(b, "permanent"); });

      var removeBtn = card.querySelector('[data-act="remove"]');
      if (removeBtn) removeBtn.addEventListener("click", function () { removeDownloadForBook(b.id); });

      var redownloadBtn = card.querySelector('[data-act="redownload"]');
      if (redownloadBtn) redownloadBtn.addEventListener("click", function () { downloadBook(b, "temp"); });

      grid.appendChild(card);
    });

    FX.initReveal();
    FX.initTilt();
    $("#ibCount").textContent = state.books.length + " books · " + list.length + " shown";
  }

  /* ---------------- downloads ---------------- */
  function isBookDownloaded(bookId) {
    return !!getDownloadForBook(bookId);
  }

  function getDownloadForBook(bookId) {
    var dls = DB.getDownloads();
    return dls.filter(function (d) { return d.bookId === bookId && d.status === "active"; })[0] || null;
  }

  function downloadBook(book, type) {
    var user = DB.session();
    if (!user) {
      FX.toast("Sign in first to download books.", "Sign in required", "bad");
      sessionStorage.setItem("no_veil", "1");
      window.location.href = "usr_login.html";
      return;
    }

    var res = DB.addDownload(book, type);
    if (!res.ok) {
      FX.toast(res.msg, "Download failed", "bad");
      return;
    }

    if (type === "temp") {
      FX.toast('"' + book.title + '" downloaded as temporary copy. It will self-destruct in 7 days.', "Temporary download", "ok");
    } else {
      FX.toast('"' + book.title + '" adopted into your permanent library.', "Adopted permanently", "ok");
    }

    renderFiltered();
    renderDownloads();
  }

  function removeDownloadForBook(bookId) {
    var dls = DB.getDownloads();
    var dl = dls.filter(function (d) { return d.bookId === bookId && d.status === "active"; })[0];
    if (!dl) return;
    DB.removeDownload(dl.id);
    FX.toast("Download removed.", "Removed");
    renderFiltered();
    renderDownloads();
  }

  function renderDownloads() {
    var grid = $("#ibDownloadsGrid");
    var empty = $("#ibDownloadsEmpty");
    var section = $("#ib-downloads-section");
    if (!grid || !section) return;

    var dls = DB.getDownloads().filter(function (d) { return d.status === "active"; });

    if (!dls.length) {
      grid.innerHTML = "";
      empty.style.display = "block";
      return;
    }
    empty.style.display = "none";

    grid.innerHTML = "";
    dls.forEach(function (d, i) {
      var expired = DB.isDownloadExpired(d);
      var card = document.createElement("article");
      card.className = "book-card tilt";
      card.setAttribute("data-tilt", "7");
      card.style.setProperty("--i", i % 6);

      var coverSeed = d.title + d.id;
      card.innerHTML =
        '<div class="cover" style="background:' + DB.coverGradient(coverSeed) + '">' +
          '<div class="cover__title">' + FX.esc(d.title) + "</div>" +
          '<div class="cover__author">' + FX.esc(d.author) + "</div>" +
          '<span class="cover__code">' + (d.type === "temp" ? "TEMP · 7D" : "PERM") + "</span>" +
          '<span class="cover__sheen" style="--c1:' + DB.coverColors(coverSeed)[0] + '"></span>' +
        "</div>" +
        "<div>" +
          "<h3>" + FX.esc(d.title) + "</h3>" +
          '<p class="by">' + FX.esc(d.author) + "</p>" +
          '<p class="tags">' + FX.esc(d.subject) + "</p>" +
          '<p class="tags" style="font-size:.7rem;color:var(--muted);margin-top:.2rem">' +
            'Downloaded ' + FX.esc(d.downloadedAt) +
            (d.type === "temp" ? " · Expires " + (d.downloadedAt ? new Date(new Date(d.downloadedAt).getTime() + DB.TEMP_DOWNLOAD_DAYS * 86400000).toISOString().slice(0, 10) : "—") : " · Permanent") +
          "</p>" +
        "</div>" +
        '<div class="book-card__row">' +
          (expired
            ? '<span class="avail" style="color:var(--rust)"><b>EXPIRED</b> · self-destructed</span>'
            : '<span class="avail" style="color:var(--forest-500)"><b>ACTIVE</b></span>') +
          '<button class="btn btn--sm btn--ghost" data-act="remove-dl">Remove</button>' +
        "</div>";

      card.querySelector('[data-act="remove-dl"]').addEventListener("click", function () {
        DB.removeDownload(d.id);
        FX.toast("Download removed.", "Removed");
        renderDownloads();
        renderFiltered();
      });

      grid.appendChild(card);
    });

    FX.initReveal();
    FX.initTilt();
  }

  function bindDownloadToggle() {
    // nothing extra needed
  }

  /* ---------------- boot ---------------- */
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  // expose for testing
  window.IBooks = {
    state: state,
    fetchBooks: fetchBooks,
    renderFiltered: renderFiltered,
    renderDownloads: renderDownloads,
    downloadBook: downloadBook,
    removeDownloadForBook: removeDownloadForBook,
    getDownloadForBook: getDownloadForBook,
    isBookDownloaded: isBookDownloaded
  };
})();
