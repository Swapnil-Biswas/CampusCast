<div align="center">

<img src="docs/images/icon.png" alt="CampusCast logo" width="100" height="100">

# CampusCast

**Publish a notice once. Reach the right students. Never miss what matters.**

[Live site](https://www.campuscast.space) · [How it works](#how-it-works) · [Features](#features) · [API](#api-reference) · [Run it locally](#getting-started) · [License](#license)

<p>
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs&logoColor=white&labelColor=555555">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-087ea4?style=flat-square&logo=react&logoColor=white&labelColor=555555">
  <img alt="Supabase: Postgres with row-level security" src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-2f8f66?style=flat-square&logo=supabase&logoColor=white&labelColor=555555">
  <img alt="Hosted on Vercel" src="https://img.shields.io/badge/Vercel-deployed-000000?style=flat-square&logo=vercel&logoColor=white&labelColor=555555">
  <img alt="AI: optional document reading" src="https://img.shields.io/badge/AI-document%20reading-b7791f?style=flat-square&labelColor=555555">
  <img alt="License: proprietary" src="https://img.shields.io/badge/license-proprietary-d9483b?style=flat-square&labelColor=555555">
</p>

<img src="docs/images/landing-hero.jpg" alt="CampusCast landing page" width="100%">

</div>

Students miss updates because they are scattered across WhatsApp groups, notice boards and email. CampusCast puts every announcement in one place, filtered by **department, year, club and urgency**, together with the student tools that usually live in separate chats. Built for BMS Institute of Technology and Management.

## Contents

- [Screenshots](#screenshots)
- [Features](#features)
- [Architecture](#architecture)
- [How it works](#how-it-works)
- [Data model](#data-model)
- [API reference](#api-reference)
- [Pages](#pages)
- [Server actions](#server-actions)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Testing](#testing)
- [Project structure](#project-structure)
- [License](#license)

Detailed behaviour of each section, with its rules, setup and limits, is in the **[feature guide](docs/features.md)**.

## Screenshots

The dashboard pictures use made-up sample data.

### Home feed

The first thing a student sees after signing in: only the notices meant for their department, year and clubs, with the most urgent on top.

- Each card shows its urgency, category, audience and deadline.
- **I have seen this** acknowledges a Now notice; **Save**, **Remind me** and **Mark read** work on the card itself.
- The right side shows today's classes and what is coming up.
- **Edit layout** lets each student arrange the board their own way.

<p align="center"><img src="docs/images/dashboard-home.jpg" alt="Dashboard home feed" width="850"></p>

<br>

### CampusXchange

A buy and sell board for students on campus: textbooks, cycles, lamps, calculators and more.

- Every listing shows its price, category and condition.
- Opening an item starts a chat with the seller, so no phone numbers are shared in public groups.

<p align="center"><img src="docs/images/campusxchange.jpg" alt="CampusXchange listings" width="850"></p>

<br>

### On a phone

The same dashboard fits a phone screen. A bar at the bottom reaches Home, Calendar, Connect, Notes and Saved with one thumb, and the menu holds everything else.

<p align="center"><img src="docs/images/dashboard-phone.jpg" alt="Dashboard on a phone" width="320"></p>

<br>

### Sections at a glance

The website introduces each part of campus life that CampusCast brings together, from hackathons and department circulars to examinations, workshops and teammates, all with one login and one notification system.

<p align="center"><img src="docs/images/landing-features.jpg" alt="Landing page features" width="850"></p>

<br>

### Urgency system

Urgency decides how loudly CampusCast notifies. **Now** and **Today** notices are sent at once; **Soon** and **FYI** wait in the feed and the daily digest. A phone that only buzzes for important things can be trusted.

<p align="center"><img src="docs/images/landing-urgency.jpg" alt="Urgency levels" width="850"></p>

<br>

### Sign in

Accounts need a college email address, and a student ID is checked before campus content opens. A forgotten password is reset with a code sent by email.

<p align="center"><img src="docs/images/sign-in.jpg" alt="Sign in page" width="850"></p>

<br>

### Footer

The website ends on a campus skyline, with a quick sign-up box, links to each section, and **Contact us** to email the team.

<p align="center"><img src="docs/images/landing-footer.jpg" alt="Campus skyline footer" width="850"></p>

## Features

| Area | What it does |
| --- | --- |
| **Home feed** | Notices ranked Now, Today, Soon, FYI; filters, search, read receipts, acknowledgement of Now notices, bookmarks, reminders; a widget board each student can rearrange |
| **Calendar** | Exams, events and the class routine, with `.ics` download |
| **Department** | Circulars posted by teachers, filled in by AI from a PDF or photo |
| **Examinations** | Upload, AI draft, approval by the head of department, publish, automatic reminders |
| **Workshops** | Seat limit, waitlist, reminders, attendee CSV |
| **Hackathons** | Posters read by AI (QR codes included), countdown, programme, distance from campus |
| **Cultural events** | Club posters read by AI, Interested / Going |
| **Research and internships** | Posted by faculty, admins and club organisers; can be filled from a file or link |
| **Connect** | Teammate board, student and faculty profiles, resume auto-fill |
| **Notes and papers** | Previous question papers and class notes, checked before going live |
| **CampusXchange** | Buy and sell between students, with chat |
| **Mentorship and messages** | Fourth years mentor juniors; live text chat |
| **Lost and found** | Photo and short note, report and moderation |
| **Admin** | Publish notices, ID verification, moderation, people and roles, clubs, audit log |
| **Alerts** | In-app bell, email, browser push, daily digest, quiet hours |

### Urgency

| Level | Meaning | Delivery |
| --- | --- | --- |
| **Now** | Act immediately | Sent at once, acknowledgement asked |
| **Today** | Closes today | Sent at once |
| **Soon** | This week | Bell and daily digest |
| **FYI** | Good to know | Bell and daily digest |

## Architecture

One Next.js app on Vercel. Supabase holds accounts, data and files. Access rules are enforced **inside the database** with row-level security, so a page or API route can only read what the signed-in user is allowed to.

```mermaid
flowchart LR
  B["Browser<br/>React 19"]
  subgraph V["Vercel: Next.js 16"]
    P["proxy.js<br/>session refresh"]
    R["Server components<br/>and server actions"]
    A["API route handlers"]
  end
  subgraph S["Supabase"]
    AU["Auth"]
    DB[("Postgres<br/>row-level security")]
    ST[("Private storage")]
    RT["Realtime"]
    CR["pg_cron + pg_net"]
  end
  AI["AI providers<br/>Claude, Gemini,<br/>OpenRouter, Groq"]
  M["SMTP email"]
  WP["Web push"]

  B --> P --> R
  B --> A
  B -- direct upload --> ST
  RT -- live bell and chat --> B
  R --> AU
  R --> DB
  A --> DB
  A --> ST
  A --> AI
  CR -- every minute --> A
  A --> M
  A --> WP
  DB --> RT
  DB --- CR
```

**Stack:** Next.js (App Router), React, Supabase (Auth, Postgres, Storage, Realtime), plain CSS, GSAP for the landing page, lucide-react icons, `nodemailer`, `web-push`, `sharp` and `jsqr` for posters, `unpdf` for PDF text. Fonts (Bricolage Grotesque, Instrument Sans, Instrument Serif, DM Mono) load through `next/font`.

## How it works

### Sign-up and verification

Only college email addresses can register, and only ID-verified accounts see campus content.

```mermaid
sequenceDiagram
  actor S as Student
  participant W as CampusCast
  participant DB as Supabase
  actor Ad as Admin
  S->>W: Sign up with college email
  W->>DB: Create account (domain checked in the database)
  DB-->>S: Confirmation email
  S->>W: /auth/callback
  S->>W: /verify: details and ID card photo
  W->>DB: Profile set to "pending", card stored privately
  Ad->>W: Review under Admin, Verification
  alt Approved
    W->>DB: status = verified
    DB-->>S: Dashboard opens
  else Sent back
    W->>DB: status = rejected, with a note
    DB-->>S: Submit again
  end
```

### From notice to phone

```mermaid
flowchart TD
  P["Admin or club lead publishes"] --> Q{"Scheduled?"}
  Q -- yes --> C["pg_cron: publish_due()"] --> L
  Q -- no --> L["announcements.status = live"]
  L --> F["Trigger fans out one notification<br/>per student in the audience"]
  F --> BELL["In-app bell (Realtime)"]
  F --> U{"Now, Today<br/>or a reminder?"}
  U -- yes --> O["outbox row<br/>(respects quiet hours)"]
  U -- no --> D["Daily digest, 7 am IST"]
  D --> O
  O --> J["pg_cron calls /api/jobs/dispatch"]
  J --> E["Email"]
  J --> W["Browser push"]
```

### AI document reading

The AI only fills a draft. It cannot publish, approve or send anything.

```mermaid
sequenceDiagram
  actor O as Organiser
  participant B as Browser
  participant ST as Storage
  participant API as /api/*/extract
  participant AI as AI provider
  participant DB as Postgres
  O->>B: Choose a PDF or photo
  B->>ST: Upload to a private bucket
  B->>DB: Queue an extraction row
  B->>API: POST { extractionId }
  API-->>B: 202 Accepted
  API->>AI: Read the document
  AI-->>API: Structured answer
  API->>API: Validate dates, links, departments
  API->>DB: Save the draft
  B->>DB: Watch the row for progress
  O->>B: Check, edit, publish
```

Providers are tried in the order **Claude, Gemini, OpenRouter, Groq**, skipping any without a key and moving on when one is unavailable. With no key, forms are filled in by hand.

### Exam notice approval

```mermaid
stateDiagram-v2
  [*] --> Draft: upload, AI fills it
  Draft --> Submitted: department staff
  Submitted --> ChangesRequested: approver
  ChangesRequested --> Submitted: fixed
  Submitted --> Rejected: approver
  Submitted --> Approved: approver
  Approved --> Published: students notified
  Published --> Archived
```

The person who submits a notice cannot approve it, except for a central admin.

### Roles

| Role | Can |
| --- | --- |
| Student (verified) | Read what their department, year and clubs allow; use the community tools |
| Faculty | Student access plus a faculty profile and research posts |
| Teacher with a department | Post circulars for that department |
| Club admin | Post for their own club |
| Admin | Publish notices, verify IDs, moderate; upload or approve exams for assigned departments |
| Super admin | Everything, including roles and access |

## Data model

The core tables. Every table has row-level security.

```mermaid
erDiagram
  profiles ||--o{ announcements : writes
  profiles ||--o{ notifications : receives
  profiles ||--o{ bookmarks : saves
  profiles ||--o{ reminders : sets
  profiles ||--o{ club_follows : follows
  clubs ||--o{ club_follows : has
  clubs ||--o{ club_admins : "managed by"
  clubs ||--o{ announcements : targets
  announcements ||--o{ announcement_reads : "read by"
  announcements ||--o{ bookmarks : "saved as"
  notifications ||--o{ outbox : "queued as"
  profiles ||--o{ push_subscriptions : registers
  profiles ||--|| notification_prefs : configures
  profiles ||--o{ audit_log : "acts in"
```

| Group | Tables |
| --- | --- |
| Accounts | `profiles`, `allowed_college_domains`, `student_details`, `people_profiles`, `home_layouts` |
| Feed and alerts | `announcements`, `announcement_reads`, `bookmarks`, `reminders`, `notifications`, `notification_prefs`, `push_subscriptions`, `outbox` |
| Exams | `departments`, `exam_categories`, `exam_notices`, `exam_documents`, `exam_extractions`, `exam_timetable_entries`, `exam_approvals`, `class_routine` |
| Official | `circulars`, `workshops`, `workshop_registrations`, `hackathons`, `hackathon_interest`, `events`, `event_rsvps` (plus `*_documents` and `*_extractions`) |
| Community | `connect_posts`, `connect_requests`, `notes`, `note_votes`, `listings`, `listing_requests`, `direct_threads`, `direct_messages`, `mentor_profiles`, `mentor_requests`, `mentor_sessions`, `found_items`, `research_posts`, `internships` |
| Safety | `clubs`, `club_admins`, `blocks`, `reports`, `mentor_suspensions`, `audit_log` |

Files live in private storage buckets and are opened through short-lived signed links.

## API reference

All routes use the Supabase session cookie, except the job dispatcher. Errors are JSON: `{ "error": "..." }`.

### Start reading an uploaded document

Body `{ "extractionId": "<uuid>" }`. Answers `202 { "status": "queued" }` at once and keeps working; the browser follows the matching `*_extractions` row.

| Method | Route | Who |
| --- | --- | --- |
| `POST` | `/api/exams/extract` | Admins |
| `POST` | `/api/circulars/extract` | Circular posters |
| `POST` | `/api/events/extract` | Event organisers |
| `POST` | `/api/hackathons/extract` | Hackathon organisers |
| `POST` | `/api/workshops/extract` | Workshop organisers |

Status codes: `200` already started, `400` bad id, `401` signed out, `403` not allowed, `404` not found, `503` AI not configured.

### Read and fill a form

| Method | Route | Body | Returns |
| --- | --- | --- | --- |
| `POST` | `/api/notices/read` | multipart `file` (up to 20 MB) | `{ values, provider }` to prefill the notice form; saves nothing. Admins and club leads |
| `POST` | `/api/opportunities/read` | multipart `file` (up to 10 MB) or `{ "url": "https://..." }` | Saves research or internship **drafts**. Faculty, admins, club organisers |
| `POST` | `/api/papers/read` | `{ "path", "filename" }` of the caller's own upload | Course details for the paper. Verified students, daily limit (`429`) |

### Open a file

`GET`, verified users. Row-level security decides who may see it; success is a `302` to a short-lived signed link. Add `?download=1` to download.

| Route | File |
| --- | --- |
| `/api/circulars/file/[id]` | Department circular |
| `/api/exams/pdf/[id]` | Exam notice (`410` once removed after retention) |
| `/api/events/file/[id]` | Event poster |
| `/api/hackathons/file/[id]` | Hackathon poster |
| `/api/workshops/file/[id]` | Workshop poster |
| `/api/papers/file/[id]` | Note or question paper |
| `/api/opportunities/file/[id]` | Research or internship document |

### Jobs, auth and downloads

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/api/jobs/dispatch` | Sends due email and push. Header `x-job-secret` must equal `JOB_SECRET`. Returns `{ sent, failed, skipped }` |
| `GET` | `/auth/callback` | Exchanges an email link for a session, then `/verify` or `/reset-password` |
| `GET` | `/dashboard/calendar/ics` | Calendar file (`?all=1` for everything) |
| `GET` | `/dashboard/hackathons/[id]/ics` | One hackathon with its programme |
| `GET` | `/dashboard/workshops/[id]/attendees` | Attendee CSV for organisers |

Example:

```bash
curl -X POST http://localhost:3000/api/jobs/dispatch -H "x-job-secret: $JOB_SECRET"
```

## Pages

| Area | Routes |
| --- | --- |
| Public | `/`, `/signin`, `/signup`, `/forgot-password`, `/reset-password`, `/verify`, `/privacy`, `/terms` |
| Overview | `/dashboard`, `/dashboard/calendar`, `/saved`, `/notifications`, `/profile`, `/messages` |
| Official | `/dashboard/department`, `/exams`, `/workshops`, `/hackathons`, `/events`, `/research`, `/internships` (most with `/[id]` and `/manage`) |
| Community | `/dashboard/connect`, `/connect/me`, `/connect/people/[id]`, `/mentors`, `/notes`, `/notes/upload`, `/xchange/[id]`, `/found`, `/found/new` |
| Admin | `/dashboard/admin/` + `compose`, `notices`, `verification`, `moderation`, `people`, `clubs`, `audit`, `routine`, `exams`, `exams/approvals` |

Shorter routes in a row sit under `/dashboard`. A signed-in visitor who opens `/` is sent to the dashboard; the globe button in the dashboard header shows the website.

## Server actions

Forms use Next.js server actions instead of a REST API. They run on the server with the caller's own session.

| File | Covers |
| --- | --- |
| `app/auth/actions.js` | Sign up, sign in, resend confirmation, password reset, sign out |
| `app/verify/actions.js` | Submit student ID |
| `app/dashboard/actions.js` | Reading, saving and reminders on the feed |
| `app/dashboard/account-actions.js` | Profile and settings |
| `app/dashboard/official-actions.js`, `community-actions.js` | Registrations, interest, community posts |
| `app/dashboard/<section>/actions.js` | Create, edit and publish within each section |

## Getting started

Needs Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. The site runs without keys; sign-in needs Supabase.

### Set up Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Copy `.env.example` to `.env.local` and add the Project URL and the anon (or publishable) key.
3. Under **Authentication > URL Configuration**, set the Site URL and add `http://localhost:3000/auth/callback` and your production `/auth/callback` to the Redirect URLs.
4. Paste [`supabase/email-templates/reset-password.html`](supabase/email-templates/reset-password.html) into **Authentication > Emails > Reset Password**, so the reset email shows a code.
5. Apply the database files, in this order: `setup.sql`, then the `dashboard-N-*.sql` files by number. Use the SQL Editor, or:

   ```bash
   node scripts/db.mjs -f supabase/setup.sql
   ```

   The database password is read from the `PGPASSWORD` environment variable and is never stored.
6. Run `node scripts/setup-alerts.mjs`. It applies the alerts file, stores the job secret and schedules the cron jobs.
7. Optional: `supabase/seed.sql` adds clearly labelled demo rows.

Some files say in their first lines that they must be run again if an earlier one is re-run.

### Deploy

The project deploys on Vercel (region `sin1`, see `vercel.json`). Add the same environment variables there.

## Environment variables

| Variable | Needed for |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Everything signed in |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Everything signed in |
| `NEXT_PUBLIC_SITE_URL` | Links in emails |
| `JOB_SECRET` | Dispatcher; must match the database |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Email |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Browser push |
| `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `GROQ_API_KEY` | AI reading (any one is enough) |
| `EXAM_AI_PROVIDER`, `EXAM_AI_MODEL`, `GEMINI_MODEL`, `OPENROUTER_MODEL`, `GROQ_MODEL` | Optional AI choices |
| `EXAM_PDF_RETENTION_DAYS` | Optional, default 20 |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional: lets a clearly read question paper go live without review |

Only variables starting with `NEXT_PUBLIC_` reach the browser. Never give a secret that prefix, and never commit `.env.local`.

## Testing

Unit tests need no network or keys:

```bash
npm run test:exams
```

Also: `test:auth`, `test:college`, `test:notices`, `test:circulars`, `test:events`, `test:hackathons`, `test:workshops`, `test:opportunities`, `test:research`, `test:internships`, `test:connect`, `test:papers`, `test:found`.

Database access rules are tested on an in-memory Postgres (PGlite), so the live project is never touched:

```bash
npm run test:chat-db
```

Also: `test:chat-fixes-db`, `test:message-alerts-db`, `test:mentorship-db`, `test:mentor-listing-db`, `test:found-db`, `test:research-db`. Any other stage test runs with:

```bash
node supabase/tests/runtest.mjs supabase/tests/stage31.mjs dashboard-31-file-and-review-access.sql
```

## Project structure

```
app/
  page.js, signin/, signup/, verify/ ...   public pages
  auth/                                    auth actions and email callback
  api/                                     route handlers
  dashboard/                               signed-in pages, actions and styles
components/
  landing/                                 landing page sections and footer
  dashboard/                               feed, cards, forms, board
lib/                                       rules, validation, AI reading, mail
supabase/                                  SQL files, email templates, database tests
scripts/                                   database runner, alert setup, test harness
tests/                                     unit tests
public/                                    logo, video, service worker assets
docs/                                      feature guide and screenshots
proxy.js                                   session refresh and home redirect
```

## License

**Proprietary. All rights reserved.** Copyright © 2026 Swapnil Biswas and the CampusCast contributors. The code is public so it can be read; copying, changing, redistributing or hosting it needs written permission. See [LICENSE](LICENSE).

Libraries and fonts keep their own licenses, listed in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
