/* ============================================================
   ATHENAEUM — data layer (pure JS + localStorage)
   ============================================================ */
(function (global) {
  "use strict";

  var KEY = "athenaeum_db_v1";
  var LOAN_DAYS = 14;
  var FINE_PER_DAY = 2; // ₹ per day late
  var MAX_FINE = 200;
  var INTERNET_BOOKS_CACHE_KEY = "athenaeum_internet_books_v1";
  var DOWNLOADS_KEY = "athenaeum_downloads_v1";
  var TEMP_DOWNLOAD_DAYS = 7; // temp downloads self-destruct after 7 days

  var PALETTE = [
    ["#14532d", "#0b3019"],
    ["#1f6f78", "#0e3d43"],
    ["#a63d1f", "#5f2110"],
    ["#a97c1e", "#6b4a0d"],
    ["#24405c", "#132335"],
    ["#3f7d5a", "#224934"],
    ["#7a3b12", "#45200a"],
    ["#2f3f36", "#17201b"],
    ["#8c6d1f", "#4d3c0d"],
    ["#20566b", "#0f2c38"]
  ];

  function hash(str) {
    var h = 0, i;
    str = String(str || "");
    for (i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
    return h;
  }

  function coverColors(seed) {
    var p = PALETTE[hash(seed) % PALETTE.length];
    return p;
  }

  function coverGradient(seed) {
    var p = coverColors(seed);
    return "linear-gradient(150deg," + p[0] + " 0%," + p[1] + " 78%)";
  }

  function iso(d) {
    return d.toISOString().slice(0, 10);
  }

  function nowIso() {
    return iso(new Date());
  }

  function daysBetween(a, b) {
    return Math.floor((b - a) / 86400000);
  }

  /* ---------------- seed ---------------- */
  function seed() {
    var books = [
      { code: "1001", title: "The Design of Everyday Things", author1: "Don Norman", author2: "", subject: "Design", tags: "ux, design, psychology", copies: 4 },
      { code: "1002", title: "Clean Code", author1: "Robert C. Martin", author2: "", subject: "Computer Science", tags: "software, craftsmanship, java", copies: 6 },
      { code: "1003", title: "A Brief History of Time", author1: "Stephen Hawking", author2: "", subject: "Physics", tags: "cosmos, space, cosmology", copies: 3 },
      { code: "1004", title: "Sapiens", author1: "Yuval Noah Harari", author2: "", subject: "History", tags: "humanity, anthropology, evolution", copies: 5 },
      { code: "1005", title: "The Selfish Gene", author1: "Richard Dawkins", author2: "", subject: "Biology", tags: "evolution, genetics, nature", copies: 3 },
      { code: "1006", title: "Atomic Habits", author1: "James Clear", author2: "", subject: "Psychology", tags: "habits, productivity, self-help", copies: 7 },
      { code: "1007", title: "Introduction to Algorithms", author1: "Thomas H. Cormen", author2: "Charles E. Leiserson", subject: "Computer Science", tags: "algorithms, structures, clrs", copies: 4 },
      { code: "1008", title: "The Art of War", author1: "Sun Tzu", author2: "", subject: "Strategy", tags: "strategy, leadership, classics", copies: 5 },
      { code: "1009", title: "Educated", author1: "Tara Westover", author2: "", subject: "Memoir", tags: "memoir, family, resilience", copies: 2 },
      { code: "1010", title: "Thinking, Fast and Slow", author1: "Daniel Kahneman", author2: "", subject: "Psychology", tags: "bias, decision, economics", copies: 4 },
      { code: "1011", title: "Cosmos", author1: "Carl Sagan", author2: "", subject: "Physics", tags: "space, science, wonder", copies: 3 },
      { code: "1012", title: "The.Elements of Style", author1: "William Strunk", author2: "E. B. White", subject: "Literature", tags: "writing, grammar, english", copies: 6 },
      { code: "1013", title: "Gödel, Escher, Bach", author1: "Douglas Hofstadter", author2: "", subject: "Computer Science", tags: "logic, art, recursion", copies: 2 },
      { code: "1014", title: "The DBZ Guide to Nutrition", author1: "Meera Krishnan", author2: "", subject: "Health", tags: "food, wellness, habits", copies: 3 }
    ].map(function (b) {
      b.id = "bk_" + b.code;
      b.issued = [];
      b.addedOn = iso(new Date(Date.now() - Math.random() * 60 * 86400000));
      return b;
    });

    // one overdue loan + one active loan so the dashboard has life
    var now = Date.now();
    books[1].issued.push({ user: "21CS001", name: "Demo Student", email: "student@demo.dev", at: iso(new Date(now - 20 * 86400000)), due: iso(new Date(now - 6 * 86400000)) });
    books[5].issued.push({ user: "21CS001", name: "Demo Student", email: "student@demo.dev", at: iso(new Date(now - 3 * 86400000)), due: iso(new Date(now + 11 * 86400000)) });

    var users = [
      {
        id: "u_admin", role: "admin", name: "Administrator", email: "admin@gmail.com",
        password: "admin@123", roll: "ADMIN", dob: "1990-01-01",
        createdAt: iso(new Date(now - 400 * 86400000)), favorites: []
      },
      {
        id: "u_21CS001", role: "user", name: "Demo Student", email: "student@demo.dev",
        password: "demo1234", roll: "21CS001", dob: "2002-05-14",
        createdAt: iso(new Date(now - 120 * 86400000)),
        favorites: [{ id: "bk_1003", status: "reading" }, { id: "bk_1006", status: "want" }]
      }
    ];

    return {
      v: 1,
      books: books,
      users: users,
      requests: [
        { id: "rq_1", title: "Designing Data-Intensive Applications", author: "Martin Kleppmann", email: "student@demo.dev", priority: "high", reason: "Needed for the systems elective project.", at: iso(new Date(now - 5 * 86400000)), status: "pending" }
      ],
      session: null
    };
  }

  /* ---------------- persistence ---------------- */
  var cache = null;

  function load() {
    if (cache) return cache;
    var raw = null;
    try { raw = global.localStorage.getItem(KEY); } catch (e) { raw = null; }
    if (raw) {
      try {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.books && parsed.users) { cache = parsed; return cache; }
      } catch (e) { /* corrupt → reseed */ }
    }
    cache = seed();
    save();
    return cache;
  }

  function save() {
    try { global.localStorage.setItem(KEY, JSON.stringify(cache)); } catch (e) { /* quota */ }
  }

  function reset() {
    cache = seed();
    save();
    return cache;
  }

  /* ---------------- queries ---------------- */
  function books() { return load().books; }
  function users() { return load().users; }
  function requests() { return load().requests; }

  function findBook(id) {
    return books().filter(function (b) { return b.id === id || b.code === id; })[0] || null;
  }
  function findUser(email) {
    var e = String(email || "").toLowerCase();
    return users().filter(function (u) { return u.email.toLowerCase() === e; })[0] || null;
  }

  function issuedCount(book) { return (book.issued || []).length; }
  function available(book) { return Math.max(0, (book.copies || 0) - issuedCount(book)); }

  function fineFor(loan) {
    var due = new Date(loan.due + "T23:59:59").getTime();
    var over = daysBetween(due, Date.now());
    if (over <= 0) return 0;
    return Math.min(MAX_FINE, over * FINE_PER_DAY);
  }

  function loansOf(email) {
    var out = [];
    books().forEach(function (b) {
      (b.issued || []).forEach(function (l) {
        if (l.email === email) out.push({ book: b, loan: l, fine: fineFor(l) });
      });
    });
    return out;
  }

  /* ---------------- auth ---------------- */
  function session() {
    var s = load().session;
    if (!s) return null;
    var u = users().filter(function (x) { return x.id === s.userId; })[0];
    if (!u) { load().session = null; save(); return null; }
    return u;
  }

  function setSession(user) {
    load().session = user ? { userId: user.id, at: Date.now() } : null;
    save();
  }

  function register(data) {
    var email = String(data.email || "").trim().toLowerCase();
    if (!email || !data.password) return { ok: false, msg: "Email and password are required." };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, msg: "That email doesn't look right." };
    if (String(data.password).length < 6) return { ok: false, msg: "Password must be at least 6 characters." };
    if (findUser(email)) return { ok: false, msg: "An account with that email already exists." };
    if (data.roll && users().some(function (u) { return u.roll === data.roll; })) return { ok: false, msg: "That roll number is already registered." };

    var user = {
      id: "u_" + hash(email + Date.now()).toString(36),
      role: "user",
      name: String(data.name || "Reader").trim(),
      email: email,
      password: String(data.password),
      roll: String(data.roll || "").trim(),
      dob: String(data.dob || ""),
      createdAt: iso(new Date()),
      favorites: []
    };
    load().users.push(user);
    setSession(user);
    return { ok: true, user: user };
  }

  function login(email, password, role) {
    var u = findUser(email);
    if (!u) return { ok: false, msg: "No account found for that email." };
    if (u.password !== String(password)) return { ok: false, msg: "Incorrect password. Try again." };
    if (role && u.role !== role) return { ok: false, msg: "This login is for the " + role + " entrance." };
    setSession(u);
    return { ok: true, user: u };
  }

  function logout() { setSession(null); }

  /* ---------------- books CRUD ---------------- */
  function addBook(data) {
    var code = String(data.code || "").trim();
    if (!code) return { ok: false, msg: "Book code is required." };
    if (findBook(code)) return { ok: false, msg: "A book with code " + code + " already exists." };
    var book = {
      id: "bk_" + code,
      code: code,
      title: String(data.title || "Untitled").trim(),
      author1: String(data.author1 || "").trim(),
      author2: String(data.author2 || "").trim(),
      subject: String(data.subject || "General").trim(),
      category: String(data.category || "Other").trim(),
      tags: String(data.tags || "").trim(),
      copies: Math.max(1, parseInt(data.copies, 10) || 1),
      issued: [],
      addedOn: iso(new Date()),
      isRealBook: true,
      type: 'local',
      file: data.file || null   // base64 data URL of uploaded PDF/DOC/DOCX
    };
    load().books.unshift(book);
    save();
    return { ok: true, book: book };
  }

  function updateBook(id, patch) {
    var b = findBook(id);
    if (!b) return { ok: false, msg: "Book not found." };
    Object.keys(patch).forEach(function (k) { b[k] = patch[k]; });
    if (typeof b.copies === "string") b.copies = parseInt(b.copies, 10) || 1;
    if (b.copies < issuedCount(b)) { b.copies = issuedCount(b); }
    save();
    return { ok: true, book: b };
  }

  function deleteBook(id) {
    var db = load();
    var i = db.books.findIndex(function (b) { return b.id === id || b.code === id; });
    if (i < 0) return { ok: false, msg: "Book not found." };
    if (db.books[i].issued.length) return { ok: false, msg: "Return all copies before deleting this title." };
    db.books.splice(i, 1);
    save();
    return { ok: true };
  }

  /* ---------------- circulation ---------------- */
  function borrow(bookId, user) {
    var b = findBook(bookId);
    if (!b) return { ok: false, msg: "Book not found." };
    var already = (b.issued || []).some(function (l) { return l.email === user.email; });
    if (already) return { ok: false, msg: "You already have this title on loan." };
    if (available(b) <= 0) return { ok: false, msg: "All copies are out — join the waitlist later." };
    var due = new Date(Date.now() + LOAN_DAYS * 86400000);
    b.issued.push({ user: user.roll, name: user.name, email: user.email, at: iso(new Date()), due: iso(due) });
    save();
    return { ok: true, due: iso(due) };
  }

  function returnBook(bookId, email) {
    var b = findBook(bookId);
    if (!b) return { ok: false, msg: "Book not found." };
    var i = (b.issued || []).findIndex(function (l) { return l.email === email; });
    if (i < 0) return { ok: false, msg: "No loan on record for you." };
    var loan = b.issued[i];
    var fine = fineFor(loan);
    b.issued.splice(i, 1);
    save();
    return { ok: true, fine: fine, title: b.title };
  }

  function issueTo(bookId, roll) {
    var b = findBook(bookId);
    var u = users().filter(function (x) { return x.roll === roll; })[0];
    if (!b || !u) return { ok: false, msg: "Book or student not found." };
    if (available(b) <= 0) return { ok: false, msg: "No copies available." };
    var due = new Date(Date.now() + LOAN_DAYS * 86400000);
    b.issued.push({ user: u.roll, name: u.name, email: u.email, at: iso(new Date()), due: iso(due) });
    save();
    return { ok: true, due: iso(due) };
  }

  function returnByAdmin(bookId, email) { return returnBook(bookId, email); }

  /* ---------------- favourites / reading list ---------------- */
  function toggleFavorite(user, bookId) {
    var u = users().filter(function (x) { return x.id === user.id; })[0];
    if (!u) return { ok: false };
    u.favorites = u.favorites || [];
    var i = u.favorites.findIndex(function (f) { return f.id === bookId; });
    if (i >= 0) { u.favorites.splice(i, 1); save(); return { ok: true, on: false }; }
    u.favorites.push({ id: bookId, status: "want" });
    save();
    return { ok: true, on: true };
  }

  function setFavStatus(user, bookId, status) {
    var u = users().filter(function (x) { return x.id === user.id; })[0];
    if (!u) return { ok: false };
    var f = (u.favorites || []).filter(function (x) { return x.id === bookId; })[0];
    if (!f) return { ok: false };
    f.status = status;
    save();
    return { ok: true };
  }

  function isFav(user, bookId) {
    return !!user && (user.favorites || []).some(function (f) { return f.id === bookId; });
  }

  /* ---------------- book requests ---------------- */
  function addRequest(data) {
    if (!data.title) return { ok: false, msg: "Tell us which book you want." };
    load().requests.unshift({
      id: "rq_" + hash(data.title + Date.now()).toString(36),
      title: String(data.title).trim(),
      author: String(data.author || "").trim(),
      email: String(data.email || "").trim(),
      priority: String(data.priority || "normal"),
      reason: String(data.reason || "").trim(),
      at: iso(new Date()),
      status: "pending"
    });
    save();
    return { ok: true };
  }

  function setRequestStatus(id, status) {
    var r = requests().filter(function (x) { return x.id === id; })[0];
    if (!r) return { ok: false };
    r.status = status;
    save();
    return { ok: true };
  }

  function removeRequest(id) {
    var db = load();
    var i = db.requests.findIndex(function (x) { return x.id === id; });
    if (i < 0) return { ok: false };
    db.requests.splice(i, 1);
    save();
    return { ok: true };
  }

  /* ---------------- stats ---------------- */
  function stats() {
    var bs = books(), us = users().filter(function (u) { return u.role === "user"; });
    var titles = bs.length;
    var copies = bs.reduce(function (n, b) { return n + (b.copies || 0); }, 0);
    var out = 0, overdue = 0, fines = 0;
    bs.forEach(function (b) {
      (b.issued || []).forEach(function (l) {
        out++;
        var f = fineFor(l);
        if (f > 0) { overdue++; fines += f; }
      });
    });
    var pending = requests().filter(function (r) { return r.status === "pending"; }).length;
    var internetCount = 0;
    try {
      var cache = JSON.parse(global.localStorage.getItem(INTERNET_BOOKS_CACHE_KEY));
      if (cache && cache.books) internetCount = cache.books.length;
    } catch (e) {}
    return {
      titles: titles, copies: copies, members: us.length, issued: out,
      overdue: overdue, fines: fines, available: copies - out, pendingRequests: pending,
      internetBooks: internetCount
    };
  }

  function subjectSpread() {
    var map = {};
    books().forEach(function (b) {
      var s = b.subject || "General";
      map[s] = (map[s] || 0) + (b.copies || 0);
    });
    return Object.keys(map).sort(function (a, b) { return map[b] - map[a]; })
      .map(function (k) { return { subject: k, count: map[k] }; });
  }

      global.DB = {
    LOAN_DAYS: LOAN_DAYS, FINE_PER_DAY: FINE_PER_DAY, MAX_FINE: MAX_FINE,
    TEMP_DOWNLOAD_DAYS: TEMP_DOWNLOAD_DAYS,
    load: load, save: save, reset: reset, seed: seed,
    books: books, users: users, requests: requests,
    findBook: findBook, findUser: findUser,
    issuedCount: issuedCount, available: available, fineFor: fineFor, loansOf: loansOf,
    session: session, setSession: setSession, register: register, login: login, logout: logout,
    addBook: addBook, updateBook: updateBook, deleteBook: deleteBook,
    borrow: borrow, returnBook: returnBook, issueTo: issueTo, returnByAdmin: returnByAdmin,
    toggleFavorite: toggleFavorite, setFavStatus: setFavStatus, isFav: isFav,
    addRequest: addRequest, setRequestStatus: setRequestStatus, removeRequest: removeRequest,
    stats: stats, subjectSpread: subjectSpread,
    coverGradient: coverGradient, coverColors: coverColors, hash: hash,
    iso: iso, daysBetween: daysBetween, nowIso: nowIso,

    INTERNET_BOOKS_CACHE_KEY: INTERNET_BOOKS_CACHE_KEY,
    DOWNLOADS_KEY: DOWNLOADS_KEY,

    // --- Internet books (from GitHub repo) ---
    fetchInternetBooks: function (onDone, onError) {
      var self = this;
      var raw = null;
      try { raw = global.localStorage.getItem(INTERNET_BOOKS_CACHE_KEY); } catch (e) { raw = null; }
      if (raw) {
        try {
          var parsed = JSON.parse(raw);
          if (parsed && parsed.books && parsed.fetchedAt) {
            // refresh if cache is older than 24 hours
            var age = (Date.now() - new Date(parsed.fetchedAt).getTime()) / 3600000;
            if (age < 24) {
              if (onDone) onDone(parsed.books);
              return parsed.books;
            }
          }
        } catch (e) { /* stale cache */ }
      }
      // fetch from GitHub
      var urls = [
        "https://raw.githubusercontent.com/EbookFoundation/free-programming-books/main/books/free-programming-books-langs.md",
        "https://raw.githubusercontent.com/EbookFoundation/free-programming-books/main/books/free-programming-books-subjects.md"
      ];
      var allBooks = [];
      var pending = urls.length;
      urls.forEach(function (url) {
        var xhr = new XMLHttpRequest();
        xhr.open("GET", url, true);
        xhr.timeout = 15000;
        xhr.onload = function () {
          if (xhr.status === 200) {
            var parsed = self._parseInternetMarkdown(xhr.responseText, url);
            allBooks = allBooks.concat(parsed);
          }
          pending--;
          if (pending <= 0) {
            var cache = { fetchedAt: self.nowIso(), books: allBooks };
            try { global.localStorage.setItem(INTERNET_BOOKS_CACHE_KEY, JSON.stringify(cache)); } catch (e) {}
            if (onDone) onDone(allBooks);
          }
        };
        xhr.onerror = function () {
          pending--;
          if (pending <= 0 && allBooks.length === 0 && onError) onError("Could not reach the book index.");
          else if (pending <= 0 && onDone) onDone(allBooks);
        };
        xhr.ontimeout = function () {
          pending--;
          if (pending <= 0 && onDone) onDone(allBooks);
        };
        xhr.send();
      });
      return null; // async
    },

    _parseInternetMarkdown: function (text, sourceUrl) {
      var books = [];
      var lines = text.split("\n");
      var sourceFile = sourceUrl.split("/").pop();
      var subject = "Internet";
      var lang = "";
      var inEntry = false;
      var entry = null;

      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];

        // detect subject headers
        var hdr = line.match(/^###\s+(.+)$/);
        if (hdr) {
          // skip index and sub-headers starting with *
          if (!hdr[1].match(/^\*/) && !hdr[1].match(/^Index$/)) {
            subject = hdr[1].replace(/<[^>]+>/g, "").trim();
          }
          continue;
        }
        var subhdr = line.match(/^####\s+(.+)$/);
        if (subhdr) {
          lang = subhdr[1].replace(/<[^>]+>/g, "").trim();
          continue;
        }

        // match book entries: * [Title](url) - Author (format)
        var m = line.match(/^\*\s+\[([^\]]+)\]\(([^)]+)\)\s*-\s*(.+)$/);
        if (m) {
          var title = m[1];
          var url = m[2];
          var rest = m[3];
          // extract author and format
          var author = rest;
          var format = "";
          var fm = rest.match(/\(([^)]+)\)\s*\*?\s*$/);
          if (fm) {
            format = fm[1];
            author = rest.substring(0, fm.index).replace(/\s*\*?\s*$/, "").trim();
          }
          // skip archived entries
          if (author.indexOf("archived") >= 0) continue;

          books.push({
            id: "ib_" + self.hash(title + url + Date.now()).toString(36),
            type: "internet",
            title: title,
            author1: author,
            url: url,
            format: format,
            sourceFile: sourceFile,
            subject: subject,
            tags: (lang ? lang + ", " : "") + subject,
            copies: 1,
            issued: [],
            addedOn: self.nowIso(),
            isRealBook: false // internet books are not real physical books
          });
        }
      }
      return books;
    },

    searchInternetBooks: function (query) {
      var cache = null;
      try { cache = JSON.parse(global.localStorage.getItem(INTERNET_BOOKS_CACHE_KEY)); } catch (e) {}
      if (!cache || !cache.books) return [];
      var q = String(query || "").toLowerCase().trim();
      if (!q) return cache.books;
      return cache.books.filter(function (b) {
        return [b.title, b.author1, b.subject, b.tags, b.url].join(" ").toLowerCase().indexOf(q) >= 0;
      });
    },

    // --- Open Library search ---
    searchOpenLibrary: function (query, callback, onError) {
      var q = encodeURIComponent(String(query || "").trim());
      if (!q) { if (callback) callback([]); return; }
      var url = "https://openlibrary.org/search.json?q=" + q + "&limit=12&fields=title,author_name,author_key,first_publish_year,subject,cover_i,key";
      var xhr = new XMLHttpRequest();
      xhr.open("GET", url, true);
      xhr.timeout = 12000;
      xhr.onload = function () {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            var data = JSON.parse(xhr.responseText);
            var books = (data.docs || []).map(function (doc) {
              var coverId = doc.cover_i || 0;
              var coverUrl = coverId
                ? "https://covers.openlibrary.org/b/id/" + coverId + "-M.jpg"
                : "";
              var authors = (doc.author_name || []).join(", ");
              var year = doc.first_publish_year || "";
              var subjects = (doc.subject || []).slice(0, 3).join(", ");
              var key = doc.key || "";
              var olUrl = key
                ? "https://openlibrary.org" + key.replace("/works/", "")
                : "https://openlibrary.org/search?q=" + encodeURIComponent(doc.title || "");
              return {
                id: "ol_" + self.hash(doc.title + authors + year + Date.now()).toString(36),
                type: "openlibrary",
                title: doc.title || "Untitled",
                author1: authors || "Unknown",
                url: olUrl,
                format: "Online · " + (year ? year + "" : ""),
                sourceFile: "Open Library API",
                subject: subjects || "General",
                tags: subjects,
                copies: 1,
                issued: [],
                addedOn: self.nowIso(),
                isRealBook: false,
                coverUrl: coverUrl,
                coverId: coverId || null,
                openLibraryKey: key,
                previewUrl: doc.preview_url || ""
              };
            });
            if (callback) callback(books);
          } catch (e) { if (onError) onError("Failed to parse Open Library response."); }
        } else {
          if (onError) onError("Open Library returned an error.");
        }
      };
      xhr.onerror = function () { if (onError) onError("Could not reach Open Library."); };
      xhr.ontimeout = function () { if (onError) onError("Open Library search timed out."); };
      xhr.send();
    },

    // --- Downloads (temp + permanent) ---
    getDownloads: function () {
      var raw = null;
      try { raw = global.localStorage.getItem(DOWNLOADS_KEY); } catch (e) { raw = null; }
      if (raw) {
        try { return JSON.parse(raw); } catch (e) { return []; }
      }
      return [];
    },

    saveDownloads: function (dl) {
      try { global.localStorage.setItem(DOWNLOADS_KEY, JSON.stringify(dl)); } catch (e) {}
    },

    checkExpiredDownloads: function () {
      var dl = this.getDownloads();
      var now = Date.now();
      var expired = [];
      var self = this;
      dl.forEach(function (d) {
        var expiry = new Date(d.downloadedAt).getTime() + self.TEMP_DOWNLOAD_DAYS * 86400000;
        if (d.type === "temp" && now > expiry) {
          // mark as corrupted/expired in place
          d.status = "expired";
          d.expiredAt = self.nowIso();
          expired.push(d);
        }
      });
      this.saveDownloads(dl);
      return expired;
    },

    addDownload: function (book, type) {
      // type: "temp" or "permanent"
      if (type === "temp" && !book.isRealBook && book.type === "internet") {
        // temp downloads only for internet books (virtual)
      } else if (type === "permanent" && book.isRealBook) {
        // permanent only for real physical books
      } else if (type === "permanent" && !book.isRealBook) {
        // allow permanent download of internet books if user insists
      } else {
        return { ok: false, msg: "Invalid download type for this book." };
      }
      var dl = this.getDownloads();
      var existing = dl.filter(function (d) { return d.bookId === book.id && d.type === type; });
      if (existing.length) return { ok: false, msg: "You already have this download." };

      var download = {
        id: "dl_" + this.hash(book.id + type + Date.now()).toString(36),
        bookId: book.id,
        title: book.title,
        author: book.author1,
        url: book.url || "",
        type: type,
        downloadedAt: this.nowIso(),
        status: "active",
        isRealBook: book.isRealBook || false,
        subject: book.subject || "Internet",
        format: book.format || ""
      };
      dl.push(download);
      this.saveDownloads(dl);
      return { ok: true, download: download };
    },

    getDownload: function (id) {
      return this.getDownloads().filter(function (d) { return d.id === id; })[0] || null;
    },

    removeDownload: function (id) {
      var dl = this.getDownloads();
      var i = dl.findIndex(function (d) { return d.id === id; });
      if (i < 0) return { ok: false };
      dl.splice(i, 1);
      this.saveDownloads(dl);
      return { ok: true };
    },

    // --- Add internet book to local catalogue (promote to real book) ---
    adoptInternetBook: function (bookId) {
      var db = this.load();
      // First, find the book in the internet cache
      var cached = null;
      try {
        var cache = JSON.parse(global.localStorage.getItem(INTERNET_BOOKS_CACHE_KEY));
        if (cache && cache.books) {
          cached = cache.books.filter(function (b) { return b.id === bookId; })[0];
        }
      } catch (e) { /* ignore */ }
      if (!cached) return { ok: false, msg: "Internet book not found in catalogue." };
      // Check if already in local books
      if (db.books.some(function (b) { return b.id === bookId; })) {
        // Already in local books, just promote
        var ib = db.books.filter(function (b) { return b.id === bookId; })[0];
        if (ib.type !== "internet") return { ok: false, msg: "This book is already a local book." };
        // promote
        ib.type = "local";
        ib.isRealBook = true;
        ib.url = "";
        ib.code = "LIB_" + this.hash(ib.title).toString(36).toUpperCase().slice(0, 6);
        ib.id = "bk_" + ib.code;
        this.save();
        return { ok: true, book: ib, oldId: bookId };
      }
      // Copy from cache into local books, then promote
      var newBook = {
        id: cached.id,
        type: "internet",
        title: cached.title,
        author1: cached.author1 || "",
        author2: cached.author2 || "",
        url: cached.url || "",
        format: cached.format || "",
        sourceFile: cached.sourceFile || "",
        subject: cached.subject || "Internet",
        tags: cached.tags || "",
        copies: 1,
        issued: [],
        addedOn: this.nowIso(),
        isRealBook: false
      };
      db.books.unshift(newBook);
      this.save();
      // Now promote
      var ib = db.books.filter(function (b) { return b.id === bookId; })[0];
      ib.type = "local";
      ib.isRealBook = true;
      ib.url = "";
      ib.code = "LIB_" + this.hash(ib.title).toString(36).toUpperCase().slice(0, 6);
      ib.id = "bk_" + ib.code;
      this.save();
      return { ok: true, book: ib, oldId: bookId };
    },

    // check if a temp download has expired (called on view)
    isDownloadExpired: function (download) {
      if (download.type !== "temp") return false;
      var downloaded = new Date(download.downloadedAt).getTime();
      var expiry = downloaded + this.TEMP_DOWNLOAD_DAYS * 86400000;
      return Date.now() > expiry;
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
