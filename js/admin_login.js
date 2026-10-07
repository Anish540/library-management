/* Admin sign in */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };

  (function guard() {
    var u = DB.session();
    if (u && u.role === "admin") {
      sessionStorage.setItem("no_veil", "1");
      window.location.href = "admin_portal.html";
    }
  })();

  function floatingBooks() {
    var host = document.getElementById("floatBooks");
    if (!host) return;
    DB.books().slice(3, 6).forEach(function (b) {
      var d = document.createElement("div");
      d.innerHTML = FX.coverHTML(b);
      host.appendChild(d.firstChild);
    });
  }

  function err(id, msg) {
    var e = document.getElementById(id + "_err");
    if (e) e.textContent = msg;
    var input = document.getElementById(id);
    if (input) {
      input.style.borderColor = "var(--rust)";
      input.addEventListener("input", function h() {
        input.style.borderColor = "";
        e.textContent = "";
        input.removeEventListener("input", h);
      });
    }
  }

  function shake() {
    var card = $("#card");
    card.classList.remove("shake");
    void card.offsetWidth;
    card.classList.add("shake");
  }

  document.querySelectorAll(".pw-toggle").forEach(function (b) {
    b.addEventListener("click", function () {
      var input = document.getElementById(b.dataset.pw);
      var showing = input.type === "text";
      input.type = showing ? "password" : "text";
      b.textContent = showing ? "SHOW" : "HIDE";
    });
  });

  $("#demoAdmin").addEventListener("click", function () {
    $("#ad_email").value = "admin@gmail.com";
    $("#ad_pass").value = "admin@123";
    FX.toast("Staff credentials filled in.", "Demo admin");
  });

  $("#formAdmin").addEventListener("submit", function (e) {
    e.preventDefault();
    var email = $("#ad_email").value.trim();
    var pass = $("#ad_pass").value;
    if (!email) { err("ad_email", "Email is required."); shake(); return; }
    if (!pass) { err("ad_pass", "Password is required."); shake(); return; }

    var btn = $("#ad_btn");
    btn.dataset.label = btn.innerHTML;
    btn.innerHTML = '<span class="spinner"></span> Verifying…';
    btn.disabled = true;

    setTimeout(function () {
      var res = DB.login(email, pass, "admin");
      btn.innerHTML = btn.dataset.label;
      btn.disabled = false;
      if (!res.ok) {
        err("ad_pass", res.msg);
        shake();
        FX.toast(res.msg, "Access denied", "bad");
        return;
      }
      FX.toast("Credentials accepted. Opening the console…", "Access granted");
      sessionStorage.setItem("no_veil", "1");
      setTimeout(function () { window.location.href = "admin_portal.html"; }, 600);
    }, 600);
  });

  floatingBooks();
})();
