# Huguenot OS

The company operating system for Huguenot Healthcare and Huguenot Equity Partners: projects with agile boards and sprints, task assignment, goals (OKRs), meeting notes, docs and files, team channels, CRM, invoice checker, and roles and duties, in one web app.

Plain HTML, CSS and JavaScript. No build step: Vercel serves the files as they are.

## Run it

- **Locally:** `python3 -m http.server 8000` in this folder, then open http://localhost:8000.
- **On Vercel:** import this repo in Vercel (Framework preset: Other, no build command, output directory `.`). Every push to `main` deploys.

## Demo mode and shared mode

With `app/config.js` left empty, the app runs in **demo mode**: it loads sample data and saves everything in the current browser only. Nobody else sees it.

To share data across the team:

1. Create a Supabase project (the free tier is enough for a small team).
2. In the SQL editor, run `supabase/schema.sql`.
3. Under Authentication > Providers, keep Email on and turn **off** "Allow new users to sign up". Add each team member under Authentication > Users > Invite.
4. Under Authentication > URL configuration, set the Site URL to the Vercel address (and huguenot.co.kr later).
5. Paste the project URL and the anon (public) key into `app/config.js` and push.
6. In Settings inside the app, put each person's email on their row so sign-ins map to the right person.

People sign in with a one-time email link. Row-level security only lets signed-in members read or write.

## Layout

```
index.html          shell page; lists every module script
app/config.js       Supabase URL and anon key (empty = demo mode)
app/core.js         data store, people, UI helpers, router, search, sign-in
app/core.css        theme and shared components
modules/*.js        one file per module
supabase/schema.sql database table, security rules and file bucket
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
