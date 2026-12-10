# Athenaeum · Library Management System

A grand, fully animated library portal built with **plain HTML, CSS and JavaScript** —
no frameworks, no build step, no backend. Data lives in `localStorage`, so the whole
system works offline and instantly.

![stack](https://img.shields.io/badge/stack-HTML%20·%20CSS%20·%20JS-14532d) ![style](https://img.shields.io/badge/design-3D%20·%20transitions-a97c1e)

---

## ✨ What's new in this rebuild

**Grand 3D & motion design** (no purple, parchment / forest-green / brass palette)

- Preloader with a flipping book and live percentage
- Curtain "veil" page transitions between every page
- Perspective hero with a rotating 3D cover ring, gold dust-mote canvas and pointer spotlight
- Scroll-reveal entrances with rotateX/translateZ, staggered per card
- Pointer-driven 3D tilt cards with a moving sheen highlight
- Animated counters, marquee ticker, animated KPI donut & bar charts
- Dark / light theme with a persistent toggle
- Full mobile responsive layout, `prefers-reduced-motion` respected

**Extra features**

- Live catalogue search (`/` shortcut) + subject filter chips + **source filter chips** (All / Local library / EbookFoundation / Open Library)
- Borrow / return with **14-day due dates**, colour-coded countdowns and **₹2/day fines** (capped at ₹200)
- **Rent-type books** with short loan periods (e.g. 3 days) and expiring loans — overdue fines apply
- Reading list: star any book → *want → reading → finished* progress bars
- **EbookFoundation integration** — search the free-programming-books catalogue directly from the catalogue search bar; download as **7-day temp** (self-destructs after 7 days) or **adopt forever** (promoted to local library book)
- **Open Library integration** — search Open Library's API from the catalogue search bar; view cover images and "View on Open Library" links
- Admin dashboard: KPI row, stock-health donut, copies-by-subject chart, overdue watchlist
- Catalogue manager: search, inline edit modal, guarded delete
- Student manager: issue a book to a reader, return on their behalf
- Book **request board** — readers request titles, admins approve/decline from the inbox
- Add-book form with a **live 3D spine preview** (cover colour is hashed from the title) + **category dropdown** (Fiction / Non-Fiction / Academic / Reference / Children / Young Adult / Professional / Self-Help / Biography / Poetry / Drama / Other)
- Toast notifications, form validation, password strength meter, autofilled demo logins
- Demo data reset from the footer

---

## 🚀 Run it locally

```bash
# any static server works
python -m http.server 8000
# then open http://localhost:8000
```

Or simply open `index.html` in a browser.

## 🔑 Demo credentials

| Role   | Email             | Password   |
| ------ | ----------------- | ---------- |
| Admin  | `admin@gmail.com` | `admin@123` |
| Reader | `student@demo.dev` | `demo1234` |

Readers can also register a brand-new card from the sign-in page.

## 📁 Structure

```
index.html          Grand landing (hero, stats, features, shelf, steps, CTA)
usr_login.html      Reader sign in / create card
user_portal.html    Catalogue · My shelf · Profile
admin_login.html    Admin authentication
admin_portal.html   KPIs, catalogue, students, requests, analytics
add_book.html       Intake form with live spine preview + category
buy_book.html       Title request board + the library desk
404.html            Animated "lost in the stacks"
internet_books.html EbookFoundation + Open Library search page
test_e2e.html       End-to-end test (20 sections)
css/                base (design system) · main_page · auth · app · form · requests
js/                 store (data layer) · fx (effects) · per-page controllers
```

## 🧠 Notes

- The original version used Firebase/Firestore; this rebuild is intentionally
  **offline-first**: every account, loan and request is stored in your browser.
  Use *Reset demo data* in the footer to restore the seed catalogue.
- Deployed on **Vercel** as a static site.
- Internet books data is fetched from the `EbookFoundation/free-programming-books` GitHub repo and Open Library API; requires internet for fresh data.
- **7-day temp downloads**: books downloaded as "temp" self-destruct after exactly 7 days; "adopt forever" promotes them to permanent local books.
- **Rent-type books**: admins can issue short-loan books (e.g. 3 days); overdue returns incur ₹2/day fines (capped at ₹200).

## 👥 Contributors

Rajendra Prajapat · Dheeraj Chaudhary · Priya Tiru · Rajdeep Das · Shashank N S
Supervised by Prof. Channappa B Akki · Academic Year 2018–2019
