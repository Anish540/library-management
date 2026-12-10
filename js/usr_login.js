/* Reader sign in / create card */
(function () {
  "use strict";

  var $ = function (s) { return document.querySelector(s); };

  /* already signed in? */
  (function guard() {
    var u = DB.session();
    if (u && u.role === "user") {
      sessionStorage.setItem("no_veil", "1");
      window.location.href = "user_portal.html";
    }
  })();

  /* floating demo covers */
  function floatingBooks() {
    var host = document.getElementById("floatBooks");
    if (!host) return;
    DB.books().slice(0, 3).forEach(function (b) {
      var d = document.createElement("div");
      d.innerHTML = FX.coverHTML(b);
      host.appendChild(d.firstChild);
    });
  }

  /* tabs */
  var tabs = $("#tabs");
  function showTab(side) {
    tabs.setAttribute("data-side", side);
    tabs.querySelectorAll("button").forEach(function (b) {
      b.classList.toggle("is-on", b.dataset.tab === side);
    });
    $("#formSignin").classList.toggle("is-on", side === "signin");
    $("#formSignup").classList.toggle("is-on", side === "signup");
    $("#cardTitle").textContent = side === "signin" ? "Reader access" : "Create your card";
    $("#cardSub").textContent = side === "signin"
      ? "Use your registered email, or create a card in seconds."
      : "One card, every aisle. It takes less than a minute.";
    clearErrors();
  }
  tabs.querySelectorAll("button").forEach(function (b) {
    b.addEventListener("click", function () { showTab(b.dataset.tab); });
  });
  document.querySelectorAll("[data-goto]").forEach(function (a) {
    a.addEventListener("click", function (e) { e.preventDefault(); showTab(a.dataset.goto); });
  });

  /* password visibility */
  document.querySelectorAll(".pw-toggle").forEach(function (b) {
    b.addEventListener("click", function () {
      var input = document.getElementById(b.dataset.pw);
      var showing = input.type === "text";
      input.type = showing ? "password" : "text";
      b.textContent = showing ? "SHOW" : "HIDE";
    });
  });

  /* password strength */
  var suPass = $("#su_pass");
  if (suPass) {
    suPass.addEventListener("input", function () {
      var v = suPass.value, score = 0;
      if (v.length >= 6) score++;
      if (v.length >= 10) score++;
      if (/[0-9]/.test(v) && /[a-z]/i.test(v)) score++;
      if (/[^A-Za-z0-9]/.test(v)) score++;
      var bar = $("#pwBar"), label = $("#pwLabel");
      var levels = [
        ["0%", "Use 8+ characters, a number and a symbol"],
        ["25%", "Weak — keep going"],
        ["50%", "Fair — add a number"],
        ["75%", "Good — add a symbol"],
        ["100%", "Strong password"]
      ];
      bar.style.width = levels[score][0];
      bar.style.background = ["var(--rust)", "var(--rust)", "var(--brass)", "var(--brass)", "var(--forest-500)"][score];
      label.textContent = levels[score][1];
    });
  }

  function clearErrors() {
    document.querySelectorAll(".err").forEach(function (e) { e.textContent = ""; });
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
    return false;
  }
  function shake() {
    var card = $("#card");
    card.classList.remove("shake");
    void card.offsetWidth;
    card.classList.add("shake");
  }

  function busy(btn, on, text) {
    if (on) {
      btn.dataset.label = btn.innerHTML;
      btn.innerHTML = '<span class="spinner"></span> ' + (text || "Working…");
      btn.disabled = true;
    } else {
      btn.innerHTML = btn.dataset.label || btn.innerHTML;
      btn.disabled = false;
    }
  }

  /* demo autofill */
  $("#demoUser").addEventListener("click", function () {
    $("#si_email").value = "student@demo.dev";
    $("#si_pass").value = "demo1234";
    $("#si_email").style.borderColor = "";
    $("#si_pass").style.borderColor = "";
    FX.toast("Demo credentials filled in — just hit Sign in.", "Demo reader");
  });

  /* sign in */
  $("#formSignin").addEventListener("submit", function (e) {
    e.preventDefault();
    clearErrors();
    var email = $("#si_email").value.trim();
    var pass = $("#si_pass").value;
    if (!email) { err("si_email", "Email is required."); shake(); return; }
    if (!pass) { err("si_pass", "Password is required."); shake(); return; }

    var btn = $("#si_btn");
    busy(btn, true, "Checking the register…");
    setTimeout(function () {
      var res = DB.login(email, pass, "user");
      busy(btn, false);
      if (!res.ok) {
        err(email === "" ? "si_email" : "si_pass", res.msg);
        shake();
        FX.toast(res.msg, "Sign in failed", "bad");
        return;
      }
      FX.toast("Welcome back, " + res.user.name.split(" ")[0] + ".", "Signed in");
      sessionStorage.setItem("no_veil", "1");
      setTimeout(function () { window.location.href = "user_portal.html"; }, 550);
    }, 550);
  });

  /* sign up */
  $("#formSignup").addEventListener("submit", function (e) {
    e.preventDefault();
    clearErrors();
    var name = $("#su_name").value.trim();
    var roll = $("#su_roll").value.trim();
    var dob = $("#su_dob").value;
    var email = $("#su_email").value.trim();
    var pass = $("#su_pass").value;
    var ok = true;
    if (!name) ok = err("su_name", "Tell us your name.") && ok;
    if (!roll) ok = err("su_roll", "Roll number is required.") && ok;
    if (!dob) ok = err("su_dob", "Pick your date of birth.") && ok;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ok = err("su_email", "Enter a valid email.") && ok;
    if (pass.length < 6) ok = err("su_pass", "At least 6 characters.") && ok;
    if (!$("#su_terms").checked) {
      FX.toast("Please accept the library rules first.", "Almost there", "bad");
      ok = false;
    }
    if (!ok) { shake(); return; }

    var btn = $("#su_btn");
    busy(btn, true, "Issuing card…");
    setTimeout(function () {
      var res = DB.register({ name: name, roll: roll, dob: dob, email: email, password: pass });
      busy(btn, false);
      if (!res.ok) {
        shake();
        FX.toast(res.msg, "Could not register", "bad");
        return;
      }
      FX.toast("Card issued — happy reading, " + name.split(" ")[0] + "!", "Welcome");
      sessionStorage.setItem("no_veil", "1");
      setTimeout(function () { window.location.href = "user_portal.html"; }, 700);
    }, 650);
  });

  floatingBooks();
})();
