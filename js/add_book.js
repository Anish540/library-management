/* Add book — live preview + validation */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };

  var admin = FX.requireRole("admin");
  if (!admin) return;

  var fields = {
    code: $("#bk_code"), title: $("#bk_title"), author1: $("#bk_author1"),
    author2: $("#bk_author2"), subject: $("#bk_subject"), category: $("#bk_category"),
    tags: $("#bk_tags"), copies: $("#bk_copies"), file: $("#bk_file")
  };

  function paintAvatar() {
    var av = admin.name.split(/\s+/).map(function (w) { return w[0]; }).join("").slice(0, 2).toUpperCase();
    $("#avatar").innerHTML = av + "<small>Staff</small>";
  }

  function values() {
    return {
      code: fields.code.value.trim(),
      title: fields.title.value.trim(),
      author1: fields.author1.value.trim(),
      author2: fields.author2.value.trim(),
      subject: fields.subject.value,
      category: fields.category.value,
      tags: fields.tags.value.trim(),
      copies: fields.copies.value,
      file: null
    };
  }

  function refreshPreview() {
    var v = values();
    var seed = (v.title || "Untitled") + (v.code || "0000");
    var colors = DB.coverColors(seed);
    $("#previewCover").innerHTML = FX.coverHTML({
      title: v.title || "Untitled",
      author1: v.author1 || "Unknown author",
      code: v.code || "0000"
    });
    $("#pvCode").textContent = v.code || "—";
    $("#pvTitle").textContent = v.title || "Untitled";
    $("#pvAuthor").textContent = [v.author1, v.author2].filter(Boolean).join(" & ") || "Unknown";
    $("#pvSubject").textContent = v.subject;
    $("#pvCategory").textContent = v.category;
    $("#pvCopies").textContent = v.copies || "1";
    $("#pvColor").textContent = colors[0];
    var n = v.tags ? v.tags.split(",").filter(function (t) { return t.trim(); }).length : 0;
    $("#tagHint").textContent = n + " tag" + (n === 1 ? "" : "s");
    var fileInput = fields.file;
    var hint = $("#fileHint");
    if (fileInput.files && fileInput.files[0]) {
      hint.textContent = fileInput.files[0].name;
      hint.style.color = "var(--green)";
    } else {
      hint.textContent = "No file chosen";
      hint.style.color = "";
    }
  }

  Object.keys(fields).forEach(function (k) {
    fields[k].addEventListener("input", refreshPreview);
    fields[k].addEventListener("change", refreshPreview);
  });

  function err(id, msg) {
    $("#" + id + "_err").textContent = msg;
    fields[id.indexOf("bk_") === 0 ? id.slice(3) : id].style.borderColor = "var(--rust)";
    return false;
  }
  function clearErrs() {
    document.querySelectorAll(".err").forEach(function (e) { e.textContent = ""; });
    Object.keys(fields).forEach(function (k) { fields[k].style.borderColor = ""; });
  }

  $("#clearBtn").addEventListener("click", function () {
    fields.code.value = "";
    fields.title.value = "";
    fields.author1.value = "";
    fields.author2.value = "";
    fields.tags.value = "";
    fields.copies.value = "1";
    fields.file.value = "";
    clearErrs();
    refreshPreview();
    FX.toast("Form cleared.", "Ready for the next title");
  });

  // File reading state
  var fileReader = null;
  function readFileFromFileInput(cb) {
    var f = fields.file.files && fields.file.files[0];
    if (!f) { cb(null); return; }
    var ext = f.name.split('.').pop().toLowerCase();
    if (ext !== 'pdf' && ext !== 'doc' && ext !== 'docx') {
      err('bk_file', 'Only PDF, DOC, DOCX allowed.');
      cb(null);
      return;
    }
    fields.file.style.borderColor = '';
    fileReader = new FileReader();
    fileReader.onload = function (e) { cb(e.target.result); };
    fileReader.onerror = function () { cb(null); };
    fileReader.readAsDataURL(f);
  }

  function clearFileErr() { fields.file.style.borderColor = ''; $("#bk_file_err").textContent = ''; }

  $("#bookForm").addEventListener("submit", function (e) {
    e.preventDefault();
    clearErrs(); clearFileErr();

    // First validate fields that don't depend on file
    var v = {
      code: fields.code.value.trim(),
      title: fields.title.value.trim(),
      author1: fields.author1.value.trim(),
      author2: fields.author2.value.trim(),
      subject: fields.subject.value,
      category: fields.category.value,
      tags: fields.tags.value.trim(),
      copies: fields.copies.value,
      file: null
    };
    var ok = true;
    if (!v.code) ok = err("bk_code", "Give it a code.") && ok;
    else if (DB.findBook(v.code)) ok = err("bk_code", "That code already exists.") && ok;
    if (!v.title) ok = err("bk_title", "Title is required.") && ok;
    if (!v.author1) ok = err("bk_author1", "At least one author is required.") && ok;
    if (!ok) {
      var card = $("#bookForm");
      card.classList.remove("shake");
      void card.offsetWidth;
      card.classList.add("shake");
      FX.toast("Check the highlighted fields.", "Incomplete", "bad");
      return;
    }

    // Read file if present
    var hasFile = !!(fields.file.files && fields.file.files[0]);
    if (hasFile) {
      btn.dataset.label = btn.innerHTML;
      btn.innerHTML = '<span class="spinner"></span> Reading file…';
      btn.disabled = true;
      readFileFromFileInput(function (dataUrl) {
        if (dataUrl) v.file = dataUrl;
        finishAdd(v);
      });
    } else {
      finishAdd(v);
    }
  });

  function finishAdd(v) {
    var btn = $("#saveBtn");
    btn.innerHTML = '<span class="spinner"></span> Shelving…';
    btn.disabled = true;

    setTimeout(function () {
      var res = DB.addBook(v);
      btn.innerHTML = btn.dataset.label;
      btn.disabled = false;
      if (!res.ok) { FX.toast(res.msg, "Could not add", "bad"); return; }
      var msg = "“" + res.book.title + "” is now on the shelf (" + res.book.copies + " copies).";
      if (v.file) msg += " File attached.";
      FX.toast(msg, "Book added");
      sessionStorage.removeItem("no_veil");
      setTimeout(function () { window.location.href = "admin_portal.html"; }, 900);
    }, 650);
  }

  paintAvatar();
  refreshPreview();
})();
