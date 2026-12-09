# Huguenot OS

The company operating system for Huguenot Healthcare and Huguenot Equity Partners: projects with agile boards and sprints, task assignment, goals (OKRs), meeting notes, docs and files, team channels, CRM, invoice checker, and roles and duties, in one web app.

Plain HTML, CSS and JavaScript. No build step: Vercel serves the files as they are.

## Run it

- **Locally:** `python3 -m http.server 8000` in this folder, then open http://localhost:8000.
- **On Vercel:** import this repo in Vercel (Framework preset: Other, no build command, output directory `.`). Every push to `main` deploys.

## Demo mode and shared mode

With `app/config.js` left empty, the app runs in **demo mode**: it loads sample data and saves everything in the current browser only. Nobody else sees it.

To share data across the team and turn on accounts:

1. Create a Supabase project (the free tier is enough for a small team).
2. In the SQL editor, run `supabase/schema.sql`. Then add yourself as the first admin:
   `insert into public.members (email, person_id, role) values ('you@example.com', 'jack', 'admin');`
3. Under Authentication > URL configuration, set the Site URL to the Vercel address (and huguenot.co.kr later) and add it to Redirect URLs.
4. Under Authentication > Email templates > Magic link, add the code to the email body, for example `<p>Your code: {{ .Token }}</p>`, so people can type it instead of clicking the link.
5. Paste the project URL and the anon (public) key into `app/config.js` and push.

### Accounts and access

- People sign in with Google, or with a 6-digit code emailed to them. No passwords. (Google needs the Google provider enabled in Supabase > Authentication > Providers.)
- Anyone can request a code, but only emails on the **members** list can read or write anything. Row-level security in the database enforces this, not just the app.
- Roles: **Admin** (everything, and manages who has access), **Member** (reads and edits all work), **Viewer** (read-only).
- Admins add, change or switch off access in Settings > Sign-in access. Each email is linked to a person in Team, so tasks and records show the right name.
- Every record stores who last changed it (`updated_by`).

## Who can change what

- **Admins** change anything and manage the team in Settings (Add member creates the person and their sign-in access in one step).
- **Members** change their own items: anything where they are the owner, assignee, creator, author or an attendee, plus items nobody owns. Anyone can comment.
- Giving a task to someone else is a **request**: it stays with you until they accept it in their Inbox or the bell. Admins assign directly.
- Whoever is affected gets a notification (bell and `#inbox`): assignments, requests and answers, comments, changes and deletions by others, and @mentions in Channels.
- Every task event also goes to the company log (`activity`), shown on Home (Company and Project views) and at `#activity`.
- The rules live twice and must match: `blockedReason()` in `app/core.js` and `records_guard()` in `supabase/schema.sql`. In demo mode the sidebar has an Access picker to try the member view.

## AI (v2.0)

AI reads meeting notes and suggests tasks, decisions and CRM updates; a person accepts each one. The browser part is `modules/ai.js` (panel on each meeting, Inbox > AI suggestions, Settings > AI at `#ai`). The server part is two Supabase Edge Functions in `supabase/functions` (Claude Haiku 5.5 through the `llm()` helper, budget guard, quote check), and notes arrive by email or a Drive folder through `tools/apps-script/notes-intake.gs`, which runs in the company Google account. Setup and deploy steps: `docs/ai-setup.md`. Server tests: `node --experimental-strip-types qa/ai.test.mjs`.

Google Calendar sync (one way, OS to Google): `modules/gcal.js` (Settings > Google Calendar card), the `calendar-sync` Edge Function with its rules in `supabase/functions/_shared/gcal.js`, and `tools/apps-script/calendar-sync.gs` in the company Google account. Setup: `docs/calendar-setup.md`. Tests: `node qa/gcal.test.mjs`.

## Files on tasks

`app/attachments.js` adds a Files area to every task (picker, drag and drop, paste, photo viewer). Rows are in `task_files` (`taskId`, `name`, `size`, `type`, `path`, `by`); the files are in the private Storage bucket `files` under `tasks/<taskId>/`, opened through one-hour signed links. The uploader or an admin removes a file; a deleted task takes its files with it (rules in `records_guard()` and the bucket policies in `supabase/schema.sql`). Practice mode never uploads. Plain-language notes: `docs/task-files.md`.

## Walkthrough for new members

`modules/tour.js` runs a step-by-step tour of the real screens on each person's first visit. Progress is saved per person in `tour_progress` (row id = person id). Settings > Walkthrough replays the whole tour, one chapter or one step. Admin-only steps are shown to admins only. Steps anchor on existing selectors (sidebar `a[href="#id"]`, `.lens`, `#bell`, `#langsw`, `#newtask`, `.page-head`); if you rename one, update `STEPS` in tour.js. Tour text is English with Korean added to the shared i18n table.

## Layout

```
index.html          shell page; lists every module script
app/config.js       Supabase URL and anon key (empty = demo mode)
app/core.js         data store, people, UI helpers, router, search, sign-in
app/vendor/         supabase-js 2.88.0 (UMD), served locally
app/core.css        theme and shared components
modules/*.js        one file per module
supabase/schema.sql database table, security rules and file bucket
supabase/functions  AI edge functions (ai-meeting-extract, notes-intake) and their shared code
tools/apps-script/  notes pickup from the notes inbox and the Drive folder (runs in Google Apps Script)
```

## Writing a module

Each module is a classic script that calls `HHOS.register` and is listed in `index.html`.

```js
HHOS.register({
  id: 'crm',              // route: #crm, #crm/<id>
  label: 'CRM',
  group: 'Sales',         // Workspace, Plan, Sales, Finance, Company, Other
  order: 10,
  icon: 'crm',            // name from ICONS in core.js
  mount(el, ctx) {        // draw into el; return a cleanup function
    return ctx.ui.live(el, ['crm_accounts'], () => { el.innerHTML = '...'; });
  },
  sample: { crm_accounts: [ /* demo rows */ ] },   // or sample({ today, addDays })
  badge(ctx) { return 3; },                        // optional nav count
});
```

`ctx` gives you:

- `ctx.store`: `list(coll)`, `get(coll, id)` (null when missing), `put(coll, row)` (upsert, adds id and timestamps), `remove(coll, id)`, `on(coll, fn)` (returns unsubscribe).
- `ctx.people`, `ctx.person(id)`, `ctx.me` (person id of the viewer).
- `ctx.params`: `{ id, sub, parts }` from `#module/id/sub`.
- `ctx.ui`: `esc`, `krw`, `fmtDate`, `relDay`, `timeAgo`, `today`, `addDays`, `modal`, `formData`, `toast`, `confirmBtn`, `addTask`, `taskModal`, `taskRow`, `bindTaskRows`, `avatar`, `personName`, `personOptions`, `live`, `md`, `copyText`, `download`, `go`.

Rules: prefix collection names with the module (`crm_`, `inv_`), escape every value with `ui.esc` before putting it in HTML, and use `ui.addTask()` so work from any module lands in everyone's task list.

Shared collections: `tasks`, `projects`, `sprints`, `goals`, `meetings`, `docs`, `chat_channels`, `chat_messages`, `people`.

The Calendar keeps time off in `cal_away` and company days in `cal_events`. Korean public holidays are a verified list at the top of `modules/calendar.js` (2026 and 2027); add each new year there. `window.HHOS_CAL` gives other modules `holidayOn(date)`, `awayOn(date, personId)` and `workingDays(from, to)`.

Checklists (`modules/playbooks.js`) turn recurring business steps into work that starts itself. A template lists steps with an owner, a day offset and an optional sign-off; a business event starts a run of it, and each step becomes a normal task (`tasks.run` = run id, `tasks.step`), so it shows up in Home, Tasks, Calendar and the bell. Built in: **New account set-up** (starts when a CRM clinic moves to Trading) and **Month-end close** (starts a week before each month ends; page `#close`). Admins edit steps, owners, days and stand-ins at `#playbooks`. Checklist steps go straight to their owner without propose-and-accept, because the Roles chart already decided who does them; this exception is in both `blockedReason()` and `records_guard()`. Runs (`pb_runs`) have no owner field, so anyone can close them; a run closes itself when its last step is done. `window.HHOS_PLAYBOOKS` has `onCrmStage(account)`, `runsFor(kind, id)` and `renderAccountCard(el, account, won)` for other modules.

Goals drive the rest: a task or a project points at the objective it moves with `goalId`. `window.HHOS_GOALS` exposes the shared maths (`goalPct`, `krPct`, `quarter`, `health`, `checkinDue`) so other modules show the same numbers as the Goals page.

## Installable app (PWA)

The OS installs as an app on desktop (Chrome, Edge, Safari's Add to Dock) and phones (Android install, iPhone and iPad Add to Home Screen).

- `manifest.webmanifest`: name, icons (`icons/icon-*`, `icons/maskable-*`), colors. Icons are the sidebar mark on the near-black sidebar color.
- `sw.js`: same-origin only. Pages always come from the network (offline: `offline.html`); fonts, icons and the vendor bundle are cache first. Supabase and every other origin are never cached. **Bump `VERSION` in `sw.js`** whenever you change that file, its precache list or an icon: open copies then show "A new version is ready" with a Refresh button.
- `app/pwa.js`: registers the worker, the update bar, the install card (from the second visit, dismissible for 30 days), the Install card in Settings > Language and display, and keeps `theme-color` in step with the theme.
- Safe areas: `viewport-fit=cover` plus `env(safe-area-inset-*)` rules at the end of `app/core.css`.

## Push notifications (phones and computers)

Each person turns notifications on per device in Settings > Notifications (the browser asks only after that click). Full setup and rules: [docs/push-setup.md](docs/push-setup.md).

- `app/push.js`: opt-in, test button, my devices, per-person settings (`records` coll `push_prefs`), opening the right screen when a notification is clicked.
- `sw.js`: `push` and `notificationclick`. When the OS is open in front, Chrome, Edge and Firefox skip the system pop-up (the bell and in-app pop-ups show it); Safari always shows it.
- `supabase/functions/push`: sends (Web Crypto VAPID and aes128gcm, no npm package). `_shared/push.js` = rules, `_shared/webpush.js` = sender, tests in `qa/push.test.mjs`.
- `supabase/migrations/2026-12-09-push.sql`: devices table, trigger on new notifications, cron every minute for reminders and meetings.
