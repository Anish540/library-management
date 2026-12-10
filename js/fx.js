/* ============================================================
   ATHENAEUM — front-end effects & shared UI behaviour
   preloader · veil transitions · reveal · tilt · counters
   dust particles · toasts · theme · nav · keyboard
   ============================================================ */
(function () {
  "use strict";

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------------- theme ---------------- */
  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem("athenaeum_theme"); } catch (e) {}
    var theme = saved || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    document.documentElement.setAttribute("data-theme", theme);
    syncThemeBtn(theme);
  }

  function syncThemeBtn(theme) {
    document.querySelectorAll("[data-theme-toggle]").forEach(function (b) {
      b.setAttribute("aria-label", "Switch theme");
      b.innerHTML = theme === "dark"
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5 5l1.6 1.6M17.4 17.4L19 19M19 5l-1.6 1.6M6.6 17.4L5 19"/></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.4A8.6 8.6 0 0 1 9.6 3.5a8.6 8.6 0 1 0 10.9 10.9z"/></svg>';
    });
  }

  function toggleTheme() {
    var cur = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", cur);
    try { localStorage.setItem("athenaeum_theme", cur); } catch (e) {}
    syncThemeBtn(cur);
    toast(cur === "dark" ? "Night reading mode on." : "Daylight mode on.", "Theme");
  }

  /* ---------------- toasts ---------------- */
  function toast(msg, title, kind) {
    var host = document.querySelector(".toaster") || (function () {
      var d = document.createElement("div");
      d.className = "toaster";
      document.body.appendChild(d);
      return d;
    })();
    var el = document.createElement("div");
    el.className = "toast " + (kind ? "toast--" + kind : "toast--ok");
    el.innerHTML = "<div><b></b><span></span></div>";
    el.querySelector("b").textContent = title || "Done";
    el.querySelector("span").textContent = msg;
    host.appendChild(el);
    setTimeout(function () {
      el.classList.add("is-out");
      setTimeout(function () { el.remove(); }, 450);
    }, 3600);
  }

  /* ---------------- reveal on scroll ---------------- */
  function initReveal() {
    var els = document.querySelectorAll("[data-reveal]");
    if (!els.length) return;
    if (reduced || !("IntersectionObserver" in window)) {
      els.forEach(function (e) { e.classList.add("is-in"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    els.forEach(function (e) { io.observe(e); });
  }

  /* ---------------- 3D tilt ---------------- */
  function initTilt() {
    if (reduced) return;
    document.querySelectorAll("[data-tilt]").forEach(function (card) {
      var max = parseFloat(card.getAttribute("data-tilt")) || 9;
      var rect = null;
      card.addEventListener("pointerenter", function () { rect = card.getBoundingClientRect(); });
      card.addEventListener("pointermove", function (e) {
        if (!rect) rect = card.getBoundingClientRect();
        var px = (e.clientX - rect.left) / rect.width;
        var py = (e.clientY - rect.top) / rect.height;
        card.style.setProperty("--mx", (px * 100).toFixed(1) + "%");
        card.style.setProperty("--my", (py * 100).toFixed(1) + "%");
        var rx = (0.5 - py) * max * 2;
        var ry = (px - 0.5) * max * 2;
        card.style.transform = "perspective(950px) rotateX(" + rx.toFixed(2) + "deg) rotateY(" + ry.toFixed(2) + "deg) translateY(-6px) scale(1.02)";
      });
      card.addEventListener("pointerleave", function () {
        rect = null;
        card.style.transform = "";
      });
    });
  }

  /* ---------------- animated counters ---------------- */
  function initCounters() {
    var els = document.querySelectorAll("[data-count]");
    if (!els.length) return;
    var run = function (el) {
      var target = parseFloat(el.getAttribute("data-count")) || 0;
      var suffix = el.getAttribute("data-suffix") || "";
      var dur = 1500, t0 = performance.now();
      if (reduced) { el.textContent = target.toLocaleString() + suffix; return; }
      function step(t) {
        var p = Math.min(1, (t - t0) / dur);
        var eased = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(target * eased).toLocaleString() + suffix;
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    };
    if (!("IntersectionObserver" in window)) { els.forEach(run); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { run(en.target); io.unobserve(en.target); }
      });
    }, { threshold: 0.4 });
    els.forEach(function (e) { io.observe(e); });
  }

  /* ---------------- dust motes canvas ---------------- */
  function initDust() {
    var canvas = document.getElementById("dust");
    if (!canvas || reduced) return;
    var ctx = canvas.getContext && canvas.getContext("2d");
    if (!ctx) return;
    var w, h, motes = [], raf;
    function size() {
      w = canvas.width = canvas.offsetWidth * devicePixelRatio;
      h = canvas.height = canvas.offsetHeight * devicePixelRatio;
    }
    function make() {
      motes = [];
      var n = Math.min(90, Math.round((canvas.offsetWidth * canvas.offsetHeight) / 14000));
      for (var i = 0; i < n; i++) {
        motes.push({
          x: Math.random() * w, y: Math.random() * h,
          r: (Math.random() * 1.9 + 0.5) * devicePixelRatio,
          vx: (Math.random() - 0.5) * 0.22 * devicePixelRatio,
          vy: (-Math.random() * 0.28 - 0.05) * devicePixelRatio,
          a: Math.random() * 0.5 + 0.15,
          tw: Math.random() * Math.PI * 2
        });
      }
    }
    function frame() {
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < motes.length; i++) {
        var m = motes[i];
        m.x += m.vx; m.y += m.vy; m.tw += 0.02;
        if (m.y < -10) { m.y = h + 10; m.x = Math.random() * w; }
        if (m.x < -10) m.x = w + 10;
        if (m.x > w + 10) m.x = -10;
        var alpha = m.a * (0.6 + 0.4 * Math.sin(m.tw));
        ctx.beginPath();
        ctx.fillStyle = "rgba(224,178,86," + alpha.toFixed(3) + ")";
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(frame);
    }
    size(); make(); frame();
    window.addEventListener("resize", function () { size(); make(); });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) cancelAnimationFrame(raf); else frame();
    });
  }

  /* ---------------- preloader ---------------- */
  function initPreloader() {
    var el = document.getElementById("preloader");
    if (!el) return;
    var pct = el.querySelector(".preloader__pct");
    var n = 0;
    var tick = setInterval(function () {
      n = Math.min(100, n + Math.ceil(Math.random() * 16));
      if (pct) pct.textContent = n + "%";
      if (n >= 100) clearInterval(tick);
    }, 90);
    var done = function () {
      if (pct) pct.textContent = "100%";
      setTimeout(function () { el.classList.add("is-done"); }, 260);
    };
    if (document.readyState === "complete") setTimeout(done, 500);
    else window.addEventListener("load", function () { setTimeout(done, 450); });
    setTimeout(done, 3200); // hard fallback
  }

  /* ---------------- page veil transitions ---------------- */
  function initVeil() {
    var veil = document.getElementById("veil");
    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a[href]");
      if (!a) return;
      var href = a.getAttribute("href");
      if (!href || href.charAt(0) === "#" || a.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (/^(https?:|mailto:|tel:)/i.test(href)) return;
      if (!veil || reduced) return;
      e.preventDefault();
      veil.classList.remove("is-reveal");
      veil.classList.add("is-cover");
      setTimeout(function () { window.location.href = href; }, 640);
    });
    // entrance sweep on load
    if (veil && !reduced && !sessionStorage.getItem("no_veil")) {
      veil.classList.add("is-reveal");
      setTimeout(function () { veil.classList.remove("is-reveal"); }, 1000);
    } else if (veil) {
      sessionStorage.removeItem("no_veil");
    }
  }

  /* ---------------- nav ---------------- */
  function initNav() {
    var nav = document.getElementById("nav");
    if (!nav) return;
    var last = 0;
    window.addEventListener("scroll", function () {
      var y = window.scrollY;
      nav.classList.toggle("is-stuck", y > 14);
      nav.classList.toggle("is-hidden", y > 420 && y > last && !nav.classList.contains("is-open"));
      last = y;
    }, { passive: true });

    var burger = nav.querySelector(".nav__burger");
    if (burger) burger.addEventListener("click", function () { nav.classList.toggle("is-open"); });
    nav.querySelectorAll(".nav__link").forEach(function (l) {
      l.addEventListener("click", function () { nav.classList.remove("is-open"); });
    });

    var path = location.pathname.split("/").pop() || "index.html";
    nav.querySelectorAll(".nav__link").forEach(function (l) {
      var href = l.getAttribute("href");
      if (href === path) l.classList.add("is-active");
    });
  }

  /* ---------------- hero spotlight follows pointer ---------------- */
  function initSpotlight() {
    var host = document.querySelector("[data-spotlight]");
    if (!host || reduced) return;
    host.addEventListener("pointermove", function (e) {
      var r = host.getBoundingClientRect();
      host.style.setProperty("--sx", ((e.clientX - r.left) / r.width * 100).toFixed(1) + "%");
      host.style.setProperty("--sy", ((e.clientY - r.top) / r.height * 100).toFixed(1) + "%");
    });
  }

  /* ---------------- keyboard: "/" focuses search ---------------- */
  function initKeys() {
    document.addEventListener("keydown", function (e) {
      if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
        var s = document.querySelector("[data-search]");
        if (s) { e.preventDefault(); s.focus(); s.select(); }
      }
      if (e.key === "Escape") {
        var nav = document.getElementById("nav");
        if (nav) nav.classList.remove("is-open");
      }
    });
  }

  /* ---------------- helpers ---------------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function relTime(dateStr) {
    var d = new Date(dateStr + (dateStr.length === 10 ? "T00:00:00" : ""));
    var diff = Date.now() - d.getTime();
    var days = Math.floor(diff / 86400000);
    if (days <= 0) return "today";
    if (days === 1) return "yesterday";
    if (days < 30) return days + " days ago";
    if (days < 365) return Math.floor(days / 30) + " mo ago";
    return Math.floor(days / 365) + " yr ago";
  }

  function dueMeta(dueStr) {
    var due = new Date(dueStr + "T23:59:59").getTime();
    var days = Math.ceil((due - Date.now()) / 86400000);
    if (days < 0) return { cls: "bad", text: Math.abs(days) + " day" + (Math.abs(days) === 1 ? "" : "s") + " overdue", days: days };
    if (days === 0) return { cls: "warn", text: "Due today", days: 0 };
    if (days <= 3) return { cls: "warn", text: "Due in " + days + " day" + (days === 1 ? "" : "s"), days: days };
    return { cls: "ok", text: "Due in " + days + " days", days: days };
  }

  function coverHTML(book, extraClass) {
    var colors = DB.coverColors(book.title + book.code);
    return '<div class="cover ' + (extraClass || "") + '" style="background:' + DB.coverGradient(book.title + book.code) + '">' +
      '<div class="cover__title">' + esc(book.title) + "</div>" +
      '<div class="cover__author">' + esc(book.author1 || "Unknown") + "</div>" +
      '<span class="cover__code">' + esc(book.code) + "</span>" +
      '<span class="cover__sheen" style="--c1:' + colors[0] + '"></span>' +
      "</div>";
  }

  function requireRole(role) {
    var u = DB.session();
    if (!u) {
      sessionStorage.setItem("no_veil", "1");
      window.location.href = role === "admin" ? "admin_login.html" : "usr_login.html";
      return null;
    }
    if (role && u.role !== role) {
      sessionStorage.setItem("no_veil", "1");
      window.location.href = u.role === "admin" ? "admin_portal.html" : "user_portal.html";
      return null;
    }
    return u;
  }

  function bindLogout(btn, msg) {
    if (!btn) return;
    btn.addEventListener("click", function () {
      DB.logout();
      sessionStorage.setItem("no_veil", "1");
      toast(msg || "Signed out. See you soon.", "Goodbye");
      setTimeout(function () { window.location.href = "index.html"; }, 700);
    });
  }

  initTheme();
  document.addEventListener("DOMContentLoaded", function () {
    syncThemeBtn(document.documentElement.getAttribute("data-theme") || "light");
    initPreloader();
    initVeil();
    initNav();
    initReveal();
    initTilt();
    initCounters();
    initDust();
    initSpotlight();
    initKeys();
    document.querySelectorAll("[data-theme-toggle]").forEach(function (b) {
      b.addEventListener("click", toggleTheme);
    });
  });

  window.FX = {
    toast: toast, esc: esc, relTime: relTime, dueMeta: dueMeta,
    coverHTML: coverHTML, requireRole: requireRole, bindLogout: bindLogout,
    initTilt: initTilt, initReveal: initReveal, initCounters: initCounters,
    reduced: reduced
  };
})();
