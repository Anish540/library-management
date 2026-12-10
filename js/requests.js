/* Book request board */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };

  var me = DB.session();

  function render() {
    var reqs = DB.requests();
    var host = $("#reqList");
    var badge = { pending: "warn", approved: "ok", declined: "bad" };
    host.innerHTML = "";
    reqs.forEach(function (r, i) {
      var el = document.createElement("article");
      el.className = "my-req";
      el.style.animationDelay = (i * 60) + "ms";
      el.style.borderLeftColor = r.priority === "high" ? "var(--rust)" : r.priority === "low" ? "var(--sky)" : "var(--gold)";
      el.innerHTML =
        "<h4>" + FX.esc(r.title) + "</h4>" +
        "<p>" + (r.author ? "by " + FX.esc(r.author) + " · " : "") +
        "raised " + FX.relTime(r.at) + (r.email ? " · " + FX.esc(r.email) : "") + "</p>" +
        (r.reason ? "<p style='color:var(--text-soft)'>“" + FX.esc(r.reason) + "”</p>" : "") +
        '<div class="row">' +
        '<span class="badge badge--' + (badge[r.status] || "info") + '">' + r.status + "</span>" +
        '<span class="badge badge--info">' + FX.esc(r.priority) + " priority</span>" +
        (r.status === "approved" ? '<span class="badge badge--ok">coming to the shelves</span>' : "") +
        "</div>";
      host.appendChild(el);
    });
    $("#reqEmpty").style.display = reqs.length ? "none" : "block";
    $("#reqCountAvatar").innerHTML = reqs.length + "<small>Requests</small>";
  }

  function err(id, msg) {
    $("#" + id + "_err").textContent = msg;
    $("#" + id).style.borderColor = "var(--rust)";
    return false;
  }

  function clearErrs() {
    document.querySelectorAll(".err").forEach(function (e) { e.textContent = ""; });
    document.querySelectorAll(".req-form input,.req-form textarea").forEach(function (i) { i.style.borderColor = ""; });
  }

  if (me && me.email) $("#rq_email").value = me.email;

  $("#reqForm").addEventListener("submit", function (e) {
    e.preventDefault();
    clearErrs();
    var title = $("#rq_title").value.trim();
    var email = $("#rq_email").value.trim();
    var ok = true;
    if (!title) ok = err("rq_title", "Which book are we missing?") && ok;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ok = err("rq_email", "That email doesn't look right.") && ok;
    if (!ok) {
      var f = $("#reqForm");
      f.classList.remove("shake"); void f.offsetWidth; f.classList.add("shake");
      FX.toast("Check the highlighted fields.", "Incomplete", "bad");
      return;
    }

    var btn = $("#rqBtn");
    btn.dataset.label = btn.innerHTML;
    btn.innerHTML = '<span class="spinner"></span> Sending…';
    btn.disabled = true;

    setTimeout(function () {
      var res = DB.addRequest({
        title: title,
        author: $("#rq_author").value.trim(),
        email: email,
        priority: $("#rq_priority").value,
        reason: $("#rq_reason").value.trim()
      });
      btn.innerHTML = btn.dataset.label;
      btn.disabled = false;
      if (!res.ok) { FX.toast(res.msg, "Could not send", "bad"); return; }
      FX.toast("“" + title + "” is now on the request board for the librarian.", "Request sent");
      $("#rq_title").value = "";
      $("#rq_author").value = "";
      $("#rq_reason").value = "";
      render();
    }, 600);
  });

  render();
})();
