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

  // Bulk upload handler on admin login page
  var bulkInput = document.getElementById('bulkFiles');
  var bulkStatus = document.getElementById('bulkStatus');
  if (bulkInput && bulkStatus) {
    bulkInput.addEventListener('change', function () {
      if (!bulkInput.files || !bulkInput.files.length) return;
      var count = bulkInput.files.length;
      var valid = 0, invalid = 0;
      var names = [];
      for (var i = 0; i < count; i++) {
        var f = bulkInput.files[i];
        var ext = f.name.split('.').pop().toLowerCase();
        if (ext === 'pdf' || ext === 'doc' || ext === 'docx') {
          valid++;
          names.push(f.name);
        } else {
          invalid++;
        }
      }
      var msg = valid + ' file' + (valid === 1 ? '' : 's') + ' ready' + (invalid ? ' · ' + invalid + ' skipped (not PDF/DOC/DOCX)' : '') + '.';
      bulkStatus.textContent = msg;
      FX.toast('Found ' + valid + ' valid file' + (valid === 1 ? '' : 's') + ' to upload.', 'Bulk upload ready', 'ok');

      // Process each file: prompt for book code + title, then add book with file
      var processed = 0;
      function processNext() {
        if (processed >= valid) {
          bulkStatus.textContent = 'Done. ' + valid + ' book' + (valid === 1 ? '' : 's') + ' added with files.';
          FX.toast('All files processed.', 'Bulk upload complete', 'ok');
          return;
        }
        var f = bulkInput.files[processed];
        var ext = f.name.split('.').pop().toLowerCase();
        if (ext !== 'pdf' && ext !== 'doc' && ext !== 'docx') { processed++; processNext(); return; }

        var reader = new FileReader();
        reader.onload = function (e) {
          var dataUrl = e.target.result;
          // Prompt for book metadata
          var code = prompt('Enter book code for: ' + f.name, '');
          if (!code) { processed++; processNext(); return; }
          var title = prompt('Enter title for: ' + f.name, f.name.replace(/\.(pdf|doc|docx)$/i, ''));
          if (!title) { processed++; processNext(); return; }
          var author = prompt('Enter primary author (optional)', '') || '';

          var res = DB.addBook({
            code: code.trim(),
            title: title.trim(),
            author1: author.trim(),
            subject: 'Other',
            category: 'Other',
            tags: '',
            copies: 1,
            file: dataUrl
          });
          if (!res.ok) {
            FX.toast('Could not add "' + f.name + '": ' + res.msg, 'Upload failed', 'bad');
          } else {
            FX.toast('Added "' + res.book.title + '" with file.', 'Book added', 'ok');
          }
          processed++;
          processNext();
        };
        reader.onerror = function () {
          FX.toast('Could not read file: ' + f.name, 'Read error', 'bad');
          processed++;
          processNext();
        };
        reader.readAsDataURL(f);
      }
      processNext();
    });
  }

  // Redirect to add book page when admin clicks "Add a book"
  var gotoAdd = document.getElementById('gotoAddBook');
  if (gotoAdd) {
    gotoAdd.addEventListener('click', function (e) {
      // Let the link work normally (navigates to add_book.html)
    });
  }
})();
