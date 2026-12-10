/* Admin dashboard: KPIs, catalogue mgmt, students, requests, analytics */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  var admin = FX.requireRole("admin");
  if (!admin) return;

  var editingId = null;

  /* ---------------- INTERNET / DOWNLOADS PANEL ---------------- */
  function renderDownloads() {
    var host = $("#downloadList");
    if (!host) return;
    var dls = DB.getDownloads();
    var expired = DB.checkExpiredDownloads();
    $("#dlCount").textContent = dls.filter(function (d) { return d.status === "active"; }).length;
    $("#dlExpiredCount").textContent = expired.length;

    host.innerHTML = "";
    if (!dls.length) {
      host.innerHTML = '<div class="empty" style="padding:1.4rem"><span class="muted">No downloads yet. Readers download books from the Internet search page.</span></div>';
      return;
    }

    dls.forEach(function (d, i) {
      var expired = DB.isDownloadExpired(d);
      var row = document.createElement("div");
      row.className = "student";
      row.style.setProperty("--i", i % 4);
      row.innerHTML =
        '<div class="ini" style="background:' + (expired ? 'linear-gradient(150deg,var(--rust),#5f2110)' : 'linear-gradient(150deg,var(--forest),#0d3b21)') + '">' +
          (d.type === "temp" ? "TEMP" : "PERM") +
        "</div>" +
        "<div><h4>" + FX.esc(d.title) + "</h4>" +
        "<p>" + FX.esc(d.author) + " · " + FX.esc(d.subject) + "</p>" +
        '<div class="stack-mini">' +
          '<span class="badge badge--' + (expired ? "bad" : (d.type === "temp" ? "warn" : "ok")) + '">' +
            (expired ? "EXPIRED · self-destructed" : (d.type === "temp" ? "Temporary · 7 days" : "Permanent")) + "</span>" +
          '<span class="badge badge--info">downloaded ' + FX.esc(d.downloadedAt) + "</span>" +
          (d.type === "temp" && !expired ? '<span class="badge badge--info">expires ' + new Date(new Date(d.downloadedAt).getTime() + DB.TEMP_DOWNLOAD_DAYS * 86400000).toISOString().slice(0, 10) + "</span>" : "") +
        "</div></div>" +
        '<div class="stu-act" style="display:flex;gap:.4rem;flex-wrap:wrap;justify-content:flex-end">' +
          (expired ? '<button class="chip" data-a="purge" style="color:var(--rust)">Purge</button>' :
            '<button class="chip" data-a="remove" style="color:var(--rust)">Remove</button>') +
        "</div>";

      var act = row.querySelector(".stu-act");
      row.querySelector('[data-a="remove"]').addEventListener("click", function () {
        DB.removeDownload(d.id);
        FX.toast("Download removed.", "Removed");
        renderDownloads();
      });
      row.querySelector('[data-a="purge"]').addEventListener("click", function () {
        DB.removeDownload(d.id);
        FX.toast("Expired download purged.", "Purged");
        renderDownloads();
      });
      host.appendChild(row);
    });
  }

  function fetchInternetBooksNow() {
    $("#dlLoading").style.display = "flex";
    $("#dlError").style.display = "none";
    DB.fetchInternetBooks(
      function (books) {
        $("#dlLoading").style.display = "none";
        FX.toast("Internet catalogue refreshed — " + books.length + " books.", "Updated", "ok");
        renderDownloads();
      },
      function (err) {
        $("#dlLoading").style.display = "none";
        $("#dlError").style.display = "block";
        $("#dlErrorMsg").textContent = err || "Could not fetch the internet catalogue.";
      }
    );
  }

  /* ---------------- tabs ---------------- */
  function movePill(btn) {
    var tabs = $("#tabs"), pill = $("#tabPill");
    if (!btn || !tabs) return;
    var pad = parseFloat(getComputedStyle(tabs).paddingLeft) || 0;
    pill.style.width = btn.offsetWidth + "px";
    pill.style.transform = "translateX(" + (btn.offsetLeft - pad) + "px)";
  }

  function showTab(name, push) {
    var btn = $$("#tabs button").filter(function (b) { return b.dataset.tab === name; })[0];
    if (!btn) { name = "books"; btn = $("#tabs button"); }
    $$("#tabs button").forEach(function (b) { b.classList.toggle("is-on", b === btn); });
    $$(".tab-panel").forEach(function (p) { p.classList.toggle("is-on", p.id === "panel-" + name); });
    movePill(btn);
    if (push !== false) history.replaceState(null, "", "#" + name);
    if (name === "downloads") renderDownloads();
  }
  $$("#tabs button").forEach(function (b) {
    b.addEventListener("click", function () { showTab(b.dataset.tab); });
  });
  document.addEventListener("click", function (e) {
    var link = e.target.closest && e.target.closest("[data-tab-link]");
    if (link) { e.preventDefault(); showTab(link.dataset.tabLink); }
  });
  // internet books refresh button in downloads panel
  var refreshDl = $("#dlRefresh");
  if (refreshDl) refreshDl.addEventListener("click", function () { fetchInternetBooksNow(); });
  var purgeAllExpired = $("#dlPurgeAll");
  if (purgeAllExpired) purgeAllExpired.addEventListener("click", function () {
    var expired = DB.checkExpiredDownloads();
    expired.forEach(function (d) { DB.removeDownload(d.id); });
    FX.toast(expired.length + " expired downloads purged.", "Cleaned up");
    renderDownloads();
  });

  /* ---------------- KPIs ---------------- */
  function renderKpis() {
    var s = DB.stats();
    var items = [
      ["Titles", s.titles, ""],
      ["Copies", s.copies, ""],
      ["Readers", s.members, ""],
      ["On loan", s.issued, ""],
      ["Overdue", s.overdue, s.overdue ? "dash-stat--alert" : "dash-stat--ok"],
      ["Fines due", "₹" + s.fines, s.fines ? "dash-stat--alert" : "dash-stat--ok"]
    ];
    $("#kpis").innerHTML = items.map(function (it) {
      return '<div class="dash-stat ' + it[2] + '" data-reveal><b>' + it[1] + "</b><span>" + it[0] + "</span></div>";
    }).join("");
    FX.initReveal();
  }

  /* ---------------- books table ---------------- */
  var query = "";
  function renderBooks() {
    var rows = $("#bookRows");
    var list = DB.books().filter(function (b) {
      var q = query.toLowerCase().trim();
      if (!q) return true;
      return [b.code, b.title, b.author1, b.author2, b.subject].join(" ").toLowerCase().indexOf(q) >= 0;
    });
    rows.innerHTML = "";
    list.forEach(function (b) {
      var out = DB.issuedCount(b);
      var free = DB.available(b);
      var tr = document.createElement("tr");
      tr.innerHTML =
        '<td class="num">' + FX.esc(b.code) + "</td>" +
        "<td><b>" + FX.esc(b.title) + "</b><br><span class='muted' style='font-size:.78rem'>" + FX.esc(b.author1) + "</span></td>" +
        "<td>" + FX.esc(b.subject) + "</td>" +
        '<td class="num">' + b.copies + "</td>" +
        '<td class="num">' + out + "</td>" +
        "<td>" + (free > 0
          ? '<span class="badge badge--ok">' + free + " free</span>"
          : '<span class="badge badge--bad">all out</span>') + "</td>" +
        '<td style="white-space:nowrap;text-align:right">' +
        '<button class="chip" data-act="edit">Edit</button> ' +
        '<button class="chip" data-act="del" style="color:var(--rust)">Delete</button></td>';

      tr.querySelector('[data-act="edit"]').addEventListener("click", function () { openModal(b); });
      tr.querySelector('[data-act="del"]').addEventListener("click", function () {
        if (!confirm('Delete "' + b.title + '" from the catalogue?')) return;
        var res = DB.deleteBook(b.id);
        FX.toast(res.ok ? "Removed “" + b.title + "”." : res.msg, res.ok ? "Deleted" : "Cannot delete", res.ok ? "ok" : "bad");
        renderAll();
      });
      rows.appendChild(tr);
    });
    $("#bookEmpty").style.display = list.length ? "none" : "block";
  }

  $("#bookSearch").addEventListener("input", function () { query = this.value; renderBooks(); });

  /* edit modal */
  function openModal(b) {
    editingId = b.id;
    $("#ed_title").value = b.title;
    $("#ed_author1").value = b.author1;
    $("#ed_subject").value = b.subject;
    $("#ed_tags").value = b.tags;
    $("#ed_copies").value = b.copies;
    $$(".modal .field").forEach(function (f) { f.classList.add("field--filled"); });
    $("#editModal").classList.add("is-open");
    $("#ed_title").focus();
  }
  function closeModal() { $("#editModal").classList.remove("is-open"); editingId = null; }
  $("#edCancel").addEventListener("click", closeModal);
  $("#editModal").addEventListener("click", function (e) { if (e.target === this) closeModal(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeModal(); });
  $("#edSave").addEventListener("click", function () {
    if (!editingId) return;
    var res = DB.updateBook(editingId, {
      title: $("#ed_title").value.trim(),
      author1: $("#ed_author1").value.trim(),
      subject: $("#ed_subject").value.trim(),
      tags: $("#ed_tags").value.trim(),
      copies: $("#ed_copies").value
    });
    closeModal();
    FX.toast(res.ok ? "Catalogue updated." : res.msg, res.ok ? "Saved" : "Error", res.ok ? "ok" : "bad");
    renderAll();
  });

  /* ---------------- students ---------------- */
  function initials(name) {
    return name.split(/\s+/).map(function (w) { return w[0]; }).join("").slice(0, 2).toUpperCase();
  }

  function renderStudents() {
    var host = $("#studentList");
    var students = DB.users().filter(function (u) { return u.role === "user"; });
    $("#stuCount").textContent = students.length;

    var books = DB.books();
    var issueForm =
      '<div class="panel__body" style="border-bottom:1px solid var(--line);background:var(--bg-alt)">' +
      '<div style="display:grid;grid-template-columns:1fr 1fr auto;gap:.7rem;align-items:end">' +
      '<div class="field" style="margin:0"><select id="isBook">' +
      books.map(function (b) {
        return '<option value="' + b.id + '">' + FX.esc(b.code + " · " + b.title) + " (" + DB.available(b) + " free)</option>";
      }).join("") +
      "</select><label for='isBook'>Book</label></div>" +
      '<div class="field" style="margin:0"><select id="isUser">' +
      students.map(function (u) {
        return '<option value="' + FX.esc(u.roll) + '">' + FX.esc(u.roll + " · " + u.name) + "</option>";
      }).join("") +
      "</select><label for='isUser'>Reader</label></div>" +
      '<button class="btn btn--sm" id="issueBtn">Issue</button>' +
      "</div></div>";

    host.innerHTML = issueForm + (students.length ? "" :
      '<div class="empty" style="margin:1.2rem">No readers registered yet.</div>');

    students.forEach(function (u) {
      var loans = DB.loansOf(u.email);
      var row = document.createElement("div");
      row.className = "student";
      row.innerHTML =
        '<div class="ini">' + FX.esc(initials(u.name)) + "</div>" +
        "<div><h4>" + FX.esc(u.name) + "</h4>" +
        "<p>" + FX.esc(u.roll) + " · " + FX.esc(u.email) + " · joined " + u.createdAt + "</p>" +
        '<div class="stack-mini">' + (loans.length
          ? loans.map(function (l) {
              var m = FX.dueMeta(l.loan.due);
              return '<span class="badge badge--' + m.cls + '">' + FX.esc(l.book.title.slice(0, 22)) + " · " + m.text + "</span>";
            }).join("")
          : '<span class="badge badge--info">no active loans</span>') +
        "</div></div>" +
        '<div class="stu-act" style="display:flex;gap:.4rem;flex-wrap:wrap;justify-content:flex-end"></div>';

      var act = row.querySelector(".stu-act");
      loans.forEach(function (l) {
        var b = document.createElement("button");
        b.className = "chip";
        b.textContent = "Return " + l.book.code;
        b.addEventListener("click", function () {
          var res = DB.returnByAdmin(l.book.id, u.email);
          FX.toast(res.ok ? l.book.title + " returned by " + u.name + (res.fine ? " (fine ₹" + res.fine + ")" : "") : res.msg,
            res.ok ? "Returned" : "Error", res.ok ? "ok" : "bad");
          renderAll();
        });
        act.appendChild(b);
      });
      host.appendChild(row);
    });

    var issueBtn = $("#issueBtn");
    if (issueBtn) issueBtn.addEventListener("click", function () {
      var roll = $("#isUser").value;
      if (!roll) { FX.toast("No reader selected.", "Cannot issue", "bad"); return; }
      var res = DB.issueTo($("#isBook").value, roll);
      FX.toast(res.ok ? "Issued until " + res.due + "." : res.msg, res.ok ? "Issued" : "Cannot issue", res.ok ? "ok" : "bad");
      if (res.ok) renderAll();
    });
  }

  /* ---------------- requests ---------------- */
  function renderRequests() {
    var host = $("#requestList");
    var reqs = DB.requests();
    $("#reqCount").textContent = reqs.filter(function (r) { return r.status === "pending"; }).length;
    host.innerHTML = "";
    reqs.forEach(function (r) {
      var el = document.createElement("article");
      el.className = "req req--" + r.priority + (r.status !== "pending" ? " is-done" : "");
      el.innerHTML =
        "<div><h4>" + FX.esc(r.title) + "</h4>" +
        "<p>Requested by " + FX.esc(r.email || "anonymous") + " · " + FX.relTime(r.at) +
        (r.author ? " · author: " + FX.esc(r.author) : "") + "</p>" +
        (r.reason ? "<p style='margin-top:.3rem;color:var(--text-soft)'>“" + FX.esc(r.reason) + "”</p>" : "") +
        '<div class="row">' +
        '<span class="badge badge--' + (r.status === "pending" ? "warn" : r.status === "approved" ? "ok" : "info") + '">' + r.status + "</span>" +
        '<span class="badge badge--info">' + r.priority + "</span></div></div>" +
        '<div style="display:flex;gap:.4rem;flex-wrap:wrap;justify-content:flex-end">' +
        (r.status === "pending"
          ? '<button class="chip" data-a="approve" style="color:var(--forest-500)">Approve</button>' +
            '<button class="chip" data-a="decline">Decline</button>'
          : "") +
        '<button class="chip" data-a="remove" style="color:var(--rust)">Remove</button></div>';

      var ap = el.querySelector('[data-a="approve"]');
      if (ap) ap.addEventListener("click", function () {
        DB.setRequestStatus(r.id, "approved");
        FX.toast("Marked “" + r.title + "” as approved — add it to the catalogue when it arrives.", "Request approved");
        renderAll();
      });
      var dc = el.querySelector('[data-a="decline"]');
      if (dc) dc.addEventListener("click", function () {
        DB.setRequestStatus(r.id, "declined");
        FX.toast("Request declined.", "Updated");
        renderAll();
      });
      el.querySelector('[data-a="remove"]').addEventListener("click", function () {
        DB.removeRequest(r.id);
        FX.toast("Request removed.", "Removed");
        renderAll();
      });
      host.appendChild(el);
    });
    $("#reqEmpty").style.display = reqs.length ? "none" : "block";
  }

  /* ---------------- analytics ---------------- */
  function renderAnalytics() {
    var s = DB.stats();
    var pct = s.copies ? Math.round(s.available / s.copies * 100) : 0;
    $("#donut").style.setProperty("--pct", pct + "%");
    $("#donutPct").textContent = pct + "%";
    $("#donutNote").textContent = s.available + " of " + s.copies + " copies on shelf";

    var spread = DB.subjectSpread();
    var max = Math.max.apply(null, spread.map(function (x) { return x.count; }).concat([1]));
    var host = $("#subjectBars");
    host.innerHTML = "";
    spread.slice(0, 8).forEach(function (x) {
      var d = document.createElement("div");
      d.className = "bar-row";
      d.innerHTML = '<span class="lbl" title="' + FX.esc(x.subject) + '">' + FX.esc(x.subject) + "</span>" +
        '<span class="track"><span class="fill"></span></span><span class="val">' + x.count + "</span>";
      host.appendChild(d);
      requestAnimationFrame(function () {
        d.querySelector(".fill").style.width = Math.round(x.count / max * 100) + "%";
      });
    });

    /* overdue watchlist */
    var od = [];
    DB.books().forEach(function (b) {
      (b.issued || []).forEach(function (l) {
        var f = DB.fineFor(l);
        if (f > 0) od.push({ book: b, loan: l, fine: f });
      });
    });
    var ohost = $("#overdueList");
    ohost.innerHTML = "";
    if (!od.length) {
      ohost.innerHTML = '<div style="padding:1.3rem" class="muted">Nothing overdue — the shelves are calm.</div>';
    } else {
      od.forEach(function (x) {
        var m = FX.dueMeta(x.loan.due);
        var row = document.createElement("div");
        row.className = "student";
        row.innerHTML =
          '<div class="ini" style="background:linear-gradient(150deg,var(--rust),#5f2110)">₹</div>' +
          "<div><h4>" + FX.esc(x.book.title) + "</h4>" +
          "<p>" + FX.esc(x.loan.name) + " · " + FX.esc(x.loan.user) + " · due " + x.loan.due + "</p>" +
          '<div class="stack-mini"><span class="badge badge--bad">' + m.text + "</span>" +
          '<span class="badge badge--warn">₹' + x.fine + " fine</span></div></div>";
        var btn = document.createElement("button");
        btn.className = "chip";
        btn.textContent = "Mark returned";
        btn.addEventListener("click", function () {
          var res = DB.returnByAdmin(x.book.id, x.loan.email);
          FX.toast(res.ok ? x.book.title + " returned (fine ₹" + res.fine + ")." : res.msg, "Returned");
          renderAll();
        });
        var wrap = document.createElement("div");
        wrap.className = "stu-act";
        wrap.appendChild(btn);
        row.appendChild(wrap);
        ohost.appendChild(row);
      });
    }
  }

  /* ---------------- boot ---------------- */
  function renderAll() {
    renderKpis();
    renderBooks();
    renderStudents();
    renderRequests();
    renderAnalytics();
    renderDownloads();
    FX.initTilt();
  }

  function paintAvatar() {
    var av = admin.name.split(/\s+/).map(function (w) { return w[0]; }).join("").slice(0, 2).toUpperCase();
    $("#avatar").innerHTML = av + "<small>Staff</small>";
  }

  FX.bindLogout($("#logoutBtn"), "Console locked. See you next shift.");
  paintAvatar();
  renderAll();
  var hash = (location.hash || "").replace("#", "");
  showTab(["books", "students", "requests"].indexOf(hash) >= 0 ? hash : "books", false);
  requestAnimationFrame(function () { movePill($("#tabs button.is-on")); });
})();
