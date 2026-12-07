/* Huguenot OS · Home: the same company data seen through four lenses.
   Me       what I do today: my tasks, my objectives and check-ins, my meetings, my duties
   Project  one project: the objective it drives, its sprint, what is late, who is on it
   Team     who is doing what: workload, objectives owned, what each person signs off
   Company  are we winning: quarter objectives, pipeline, projects, check-in discipline
   Routes: #home (last lens used), #home/me, #home/project/<projectId>, #home/team, #home/company */
(function () {
  'use strict';
  const LENSES = [['me', 'Me'], ['project', 'Project'], ['team', 'Team'], ['company', 'Company']];
  const KEY = 'hhos._lens';

  function css() {
    if (document.getElementById('home-css')) return;
    const s = document.createElement('style'); s.id = 'home-css';
    s.textContent = `
.hello{display:flex;align-items:flex-end;gap:16px;flex-wrap:wrap;margin-bottom:18px}
.hello h1{font-size:clamp(26px,3.4vw,38px);margin-right:auto}
.hello .d{color:var(--muted)}
.lens{display:inline-flex;background:var(--panel);border:1px solid var(--line);border-radius:999px;padding:3px;gap:2px}
.lens a{padding:6px 16px;border-radius:999px;text-decoration:none;font-size:14px;font-weight:500;color:var(--muted)}
.lens a:hover{color:var(--ink)}
.lens a.on{background:var(--ink);color:var(--bg)}
.lens-q{color:var(--muted);font-size:14px;margin:-8px 0 18px}
.kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:18px}
.kpi{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:14px 16px;text-decoration:none;display:block}
.kpi:hover{border-color:var(--muted)}
.kpi .v{font-size:30px;font-weight:700;line-height:1.1;font-variant-numeric:tabular-nums}
.kpi .l{color:var(--muted);font-size:13px}
.kpi.bad .v{color:var(--bad)}
.home-grid{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:16px;align-items:start}
.sp-row{display:grid;grid-template-columns:minmax(0,1fr) 120px 44px;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line);text-decoration:none}
.sp-row:last-child{border-bottom:0}
.sp-row .bar>i{background:var(--ink);opacity:.62}
.feed a{display:flex;gap:10px;padding:8px 0;border-bottom:1px solid var(--line);text-decoration:none}
.feed a:last-child{border-bottom:0}
.due-ci{display:flex;gap:8px;align-items:baseline;padding:8px 10px;margin-bottom:6px;border-radius:6px;background:var(--warn-soft);text-decoration:none;font-size:13px}
.tm{display:grid;grid-template-columns:minmax(200px,1.3fr) minmax(150px,1fr) minmax(200px,1.4fr) minmax(140px,1fr);gap:16px;padding:14px 16px;border-top:1px solid var(--line);align-items:start}
.tm:first-of-type{border-top:0}
.tm-h{font-size:12px;color:var(--muted);font-weight:600;background:var(--panel2);border-bottom:1px solid var(--line);padding-top:8px;padding-bottom:8px}
.tm .who{display:flex;gap:10px;align-items:center;text-decoration:none}
.tm .who b{display:block;line-height:1.2}
.tm .who small{color:var(--muted);font-size:12px}
.load{display:flex;height:8px;border-radius:4px;overflow:hidden;background:var(--panel2);border:1px solid var(--line);margin:6px 0 4px}
.load i{display:block;height:100%}
.tm ul{list-style:none;margin:0;padding:0;font-size:13px}
.tm li{padding:2px 0;display:flex;gap:8px;align-items:baseline}
.tm li span:first-child{flex:1}
.hd{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:600;white-space:nowrap}
.hd::before{content:'';width:7px;height:7px;border-radius:50%;background:currentColor}
.tone-ok{color:var(--ok)}.tone-warn{color:var(--warn)}.tone-bad{color:var(--bad)}.tone-{color:var(--muted)}
.cobj{display:grid;grid-template-columns:minmax(0,1fr) minmax(140px,240px) 70px 100px;gap:14px;align-items:center;padding:12px 0;border-top:1px solid var(--line);text-decoration:none}
.cobj:first-child{border-top:0}
.cobj .bar>i{background:var(--ink);opacity:.62}
.cobj .n{font-size:20px;font-weight:700;text-align:right;font-variant-numeric:tabular-nums}
.prow{display:grid;grid-template-columns:minmax(0,1fr) 110px 60px;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line);text-decoration:none}
.prow:last-child{border-bottom:0}
@media(max-width:1000px){.home-grid{grid-template-columns:minmax(0,1fr)}.kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.tm{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.tm-h{display:none}.cobj{grid-template-columns:minmax(0,1fr) 60px 90px}.cobj .bar{display:none}}
@media(max-width:600px){.tm{grid-template-columns:minmax(0,1fr)}.lens a{padding:6px 11px}}
`;
    document.head.appendChild(s);
  }

  function lensFrom(ctx) {
    const id = ctx.params.id;
    if (LENSES.some((l) => l[0] === id)) { try { localStorage.setItem(KEY, id); } catch {} return id; }
    try { const v = localStorage.getItem(KEY); if (LENSES.some((l) => l[0] === v)) return v; } catch {}
    return 'me';
  }

  HHOS.register({
    id: 'home', label: 'Home', group: 'Workspace', order: 10, icon: 'home',
    mount(el, ctx) {
      css();
      const { ui, store } = ctx; const e = ui.esc;
      const lens = lensFrom(ctx);
      const G = window.HHOS_GOALS;
      const draw = () => {
        const T = ui.today(); const me = ctx.me;
        const qNow = G ? G.currentPeriod() : '';
        const qi = G ? G.quarter(qNow) : null;
        const tasks = store.list('tasks');
        const goals = store.list('goals').filter((g) => g.period === qNow);
        const tops = goals.filter((g) => !g.parentId || !goals.some((x) => x.id === g.parentId));
        const gp = (g) => (G ? G.goalPct(g) : 0);
        const hTag = (g) => { if (!G) return ''; const h = G.health(g); return `<span class="hd tone-${h.tone}">${e(h.label)}</span>`; };
        const goalRow = (g) => `<a class="sp-row" href="#goals/${e(g.id)}"><div><b>${e(g.title)}</b><div class="small muted">${e(ui.personName(g.owner))} · ${hTag(g)}</div></div><div class="bar"><i style="width:${gp(g)}%"></i></div><b class="small" style="text-align:right">${gp(g)}%</b></a>`;
        const open = (t) => t.status !== 'done';
        const late = (t) => open(t) && t.due && t.due < T;

        const head = (title, q) => `<div class="hello"><h1>${title}</h1><nav class="lens" aria-label="View">${LENSES.map(([v, l]) => `<a href="#home/${v}" class="${lens === v ? 'on' : ''}"${lens === v ? ' aria-current="page"' : ''}>${l}</a>`).join('')}</nav></div><p class="lens-q">${q}</p>`;

        let html = '';
        if (lens === 'me') html = meLens();
        else if (lens === 'project') html = projectLens();
        else if (lens === 'team') html = teamLens();
        else html = companyLens();
        el.innerHTML = html;
        ui.bindTaskRows(el);
        const qa = el.querySelector('#qa'); if (qa) qa.onsubmit = (ev) => { ev.preventDefault(); const v = ev.target.title.value.trim(); if (v) ui.addTask({ title: v, assignee: me, due: T }); };
        const ps = el.querySelector('#pick'); if (ps) ps.onchange = () => ui.go('home/project/' + ps.value);

        // ------------------------------------------------ Me
        function meLens() {
          const p = ctx.person(me) || { name: 'there' };
          const hr = new Date().getHours(); const greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
          const mine = tasks.filter((t) => t.assignee === me && open(t));
          const over = mine.filter(late);
          const soon = mine.filter((t) => t.due && t.due <= ui.addDays(T, 2)).sort((a, b) => a.due.localeCompare(b.due));
          const next = soon.length ? soon : mine.slice().sort((a, b) => (a.due || '9').localeCompare(b.due || '9')).slice(0, 6);
          const myGoals = goals.filter((g) => g.owner === me);
          const myKrs = []; goals.forEach((g) => (g.krs || []).forEach((k) => { if (k.owner === me && g.owner !== me) myKrs.push([g, k]); }));
          const due = G ? myGoals.filter(G.checkinDue).length : 0;
          const meetings = store.list('meetings').filter((m) => m.date >= T && (!(m.attendees || []).length || m.attendees.includes(me))).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))).slice(0, 4);
          const msgs = store.list('chat_messages').slice().sort((a, b) => (b.at || '').localeCompare(a.at || '')).slice(0, 4);
          const dayStr = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
          return head(`${greet}, ${e(p.name.split(' ')[0])}`, `${e(dayStr)}. Your work, your objectives and what is coming up.`) + `
            <div class="kpis">
              <a class="kpi" href="#tasks"><div class="v">${mine.length}</div><div class="l">My open tasks</div></a>
              <a class="kpi ${over.length ? 'bad' : ''}" href="#tasks"><div class="v">${over.length}</div><div class="l">Overdue</div></a>
              <a class="kpi" href="#goals"><div class="v">${myGoals.length}${myKrs.length ? `<span class="muted" style="font-size:18px;font-weight:500"> + ${myKrs.length} KR</span>` : ''}</div><div class="l">Objectives I own</div></a>
              <a class="kpi ${due ? 'bad' : ''}" href="#goals"><div class="v">${due}</div><div class="l">Check-ins due</div></a>
            </div>
            <div class="home-grid"><div class="stack">
              <div class="card"><div class="card-head"><h2>${soon.length ? 'Due in the next few days' : 'Up next for you'}</h2><a class="btn sm ghost" href="#tasks">All my work</a></div>
                ${next.length ? `<div class="tasklist">${next.map((t) => ui.taskRow(t, { noAvatar: true })).join('')}</div>` : '<div class="empty">Nothing assigned to you.</div>'}
                <form id="qa" class="row" style="margin-top:10px"><input name="title" type="text" placeholder="Quick add a task for yourself" style="flex:1"><button class="btn sm">Add</button></form></div>
              <div class="card"><div class="card-head"><h2>My objectives</h2>${qi ? `<span class="small muted">${qi.daysLeft} days left in ${e(qi.label)}</span>` : ''}<a class="btn sm ghost" href="#goals">Goals</a></div>
                ${due ? `<a href="#goals" class="due-ci"><b>Your weekly check-in is due</b><span class="muted">on ${due} objective${due === 1 ? '' : 's'}</span></a>` : ''}
                ${myGoals.length ? myGoals.map(goalRow).join('') : ''}
                ${myKrs.length ? `<div class="small muted" style="margin-top:8px">Key results you own on other objectives</div>${myKrs.map(([g, k]) => `<a class="sp-row" href="#goals/${e(g.id)}"><div><b>${e(k.title)}</b><div class="small muted">${e(g.title)}</div></div><div class="bar"><i style="width:${G.krPct(k)}%"></i></div><b class="small" style="text-align:right">${G.krPct(k)}%</b></a>`).join('')}` : ''}
                ${!myGoals.length && !myKrs.length ? '<div class="empty">You own no objectives or key results this quarter.</div>' : ''}</div>
            </div><div class="stack">
              <div class="card"><div class="card-head"><h2>Coming up</h2><a class="btn sm ghost" href="#meetings">Meetings</a></div>
                <div class="feed">${meetings.length ? meetings.map((m) => `<a href="#meetings/${e(m.id)}">${ui.icon('calendar', 18)}<div style="flex:1"><b>${e(m.title)}</b><div class="small muted">${e(ui.relDay(m.date))}${m.time ? ' · ' + e(m.time) : ''}</div></div></a>`).join('') : '<div class="empty">No meetings scheduled.</div>'}</div></div>
              <div class="card"><div class="card-head"><h2>Latest in channels</h2><a class="btn sm ghost" href="#chat">Channels</a></div>
                <div class="feed">${msgs.length ? msgs.map((m) => { const c = store.get('chat_channels', m.channelId) || { name: '?' }; return `<a href="#chat/${e(m.channelId)}">${ui.avatar(m.author)}<div style="flex:1"><div class="small"><b>${e(ui.personName(m.author, true))}</b> <span class="muted">in #${e(c.name)} · ${e(ui.timeAgo(m.at))}</span></div><div style="overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical">${e(m.text)}</div></div></a>`; }).join('') : '<div class="empty">No messages yet.</div>'}</div></div>
              ${window.HHOS_ROLES ? (() => { const rp = window.HHOS_ROLES.people().find((x) => x.id === me); const so = window.HHOS_ROLES.signsOff(me); return `<div class="card"><div class="card-head"><h2>My duties</h2><a class="btn sm ghost" href="#roles/${e(me)}">Roles & duties</a></div>${rp && (rp.duties || []).length ? `<ol style="margin:0 0 8px;padding-left:20px;line-height:1.6">${rp.duties.map((d) => `<li>${e(d)}</li>`).join('')}</ol>` : ''}<div class="small muted">You sign off on ${so.length} activit${so.length === 1 ? 'y' : 'ies'}.</div></div>`; })() : ''}
            </div></div>`;
        }

        // ------------------------------------------------ Project
        function projectLens() {
          const projects = store.list('projects').filter((p) => p.status !== 'done');
          const id = ctx.params.sub && projects.some((p) => p.id === ctx.params.sub) ? ctx.params.sub : (projects.find((p) => p.status === 'active') || projects[0] || {}).id;
          const p = id ? store.get('projects', id) : null;
          const picker = projects.length ? `<select id="pick" style="width:auto;margin-bottom:16px" aria-label="Project">${projects.map((x) => `<option value="${e(x.id)}"${x.id === id ? ' selected' : ''}>${e(x.name)}</option>`).join('')}</select>` : '';
          if (!p) return head('Project', 'One project at a time: what it is for, where it stands, what is late.') + '<div class="empty">No open projects. <a href="#projects">Create one in Projects</a>.</div>';
          const ts = tasks.filter((t) => t.projectId === p.id);
          const sp = store.list('sprints').find((s) => s.projectId === p.id && s.status === 'active');
          const spT = sp ? ts.filter((t) => t.sprintId === sp.id) : [];
          const pts = (t) => (t.points == null || t.points === '' ? 1 : +t.points);
          const spPct = spT.length ? Math.round((spT.filter((t) => t.status === 'done').reduce((a, t) => a + pts(t), 0) / spT.reduce((a, t) => a + pts(t), 0)) * 100) : 0;
          const lateT = ts.filter(late).sort((a, b) => a.due.localeCompare(b.due));
          const g = p.goalId ? store.get('goals', p.goalId) : null;
          const people = Array.from(new Set(ts.filter(open).map((t) => t.assignee).filter(Boolean)));
          const done = ts.filter((t) => t.status === 'done').length;
          return head(e(p.name), `Owned by ${e(ui.personName(p.owner))}${p.due ? ', target ' + e(ui.fmtDate(p.due)) : ''}. <a href="#projects/${e(p.id)}">Open the board</a>.`) + picker + `
            <div class="kpis">
              <div class="kpi"><div class="v">${ts.length ? Math.round((done / ts.length) * 100) : 0}%</div><div class="l">Tasks done (${done} of ${ts.length})</div></div>
              <div class="kpi ${lateT.length ? 'bad' : ''}"><div class="v">${lateT.length}</div><div class="l">Late tasks</div></div>
              <div class="kpi"><div class="v">${sp ? spPct + '%' : '–'}</div><div class="l">${sp ? e(sp.name) + ', ' + Math.max(0, ui.daysBetween(T, sp.end)) + ' days left' : 'No sprint running'}</div></div>
              <div class="kpi"><div class="v">${people.length}</div><div class="l">People with open work</div></div>
            </div>
            <div class="home-grid"><div class="stack">
              <div class="card"><div class="card-head"><h2>Objective it drives</h2></div>${g ? goalRow(g) + `<div class="small muted" style="margin-top:6px">${(g.krs || []).map((k) => e(k.title) + ' ' + (G ? G.krPct(k) : 0) + '%').join(' · ')}</div>` : `<div class="empty">Not linked to an objective. Set “Drives objective” in <a href="#projects/${e(p.id)}">the project</a> so its work counts toward a goal.</div>`}</div>
              ${lateT.length ? `<div class="card"><div class="card-head"><h2>Late</h2></div><div class="tasklist">${lateT.map((t) => ui.taskRow(t, { noProject: true })).join('')}</div></div>` : ''}
              ${sp ? `<div class="card"><div class="card-head"><h2>${e(sp.name)}</h2><span class="small muted">${e(sp.goal || '')}</span></div><div class="tasklist">${spT.filter(open).map((t) => ui.taskRow(t, { noProject: true, status: true })).join('') || '<div class="empty">Everything in this sprint is done.</div>'}</div></div>` : ''}
            </div><div class="stack">
              <div class="card"><div class="card-head"><h2>Who is on it</h2></div>${people.length ? people.map((pid) => { const n = ts.filter((t) => open(t) && t.assignee === pid).length; return `<a class="prow" href="#tasks/${e(pid)}"><span class="row" style="flex-wrap:nowrap">${ui.avatar(pid)}<b>${e(ui.personName(pid))}</b></span><span class="small muted">${n} open</span><span class="small ${ts.some((t) => late(t) && t.assignee === pid) ? 'tone-bad' : 'muted'}" style="text-align:right">${ts.filter((t) => late(t) && t.assignee === pid).length} late</span></a>`; }).join('') : '<div class="empty">Nobody has open work here.</div>'}</div>
              ${p.description ? `<div class="card"><div class="card-head"><h2>Definition of done</h2></div><div class="small">${ui.md(p.description)}</div></div>` : ''}
            </div></div>`;
        }

        // ------------------------------------------------ Team
        function teamLens() {
          const R = window.HHOS_ROLES;
          const raci = R ? R.raci() : [];
          const rp = R ? R.people() : [];
          const signs = (id) => (R ? R.signsOff(id).length : 0);
          const rows = ctx.people.map((x) => {
            const mine = tasks.filter((t) => t.assignee === x.id && open(t));
            const lt = mine.filter(late).length; const wk = mine.filter((t) => t.due && t.due >= T && t.due <= ui.addDays(T, 7)).length;
            const own = goals.filter((g) => g.owner === x.id);
            const due = G ? own.filter(G.checkinDue).length : 0;
            const status = (rp.find((r) => r.id === x.id) || {}).status || x.note || '';
            const max = Math.max(8, ...ctx.people.map((y) => tasks.filter((t) => t.assignee === y.id && open(t)).length));
            const w = (n) => (n / max) * 100;
            return `<div class="tm"><a class="who" href="#tasks/${e(x.id)}">${ui.avatar(x.id, 'lg')}<span><b>${e(x.name)}</b><small>${e(x.role || '')}${status && !/^active$/i.test(status) ? ' · ' + e(status) : ''}</small></span></a>
              <div><div class="small"><b>${mine.length}</b> open · <span class="${lt ? 'tone-bad' : 'muted'}">${lt} late</span> · <span class="muted">${wk} due this week</span></div><div class="load" role="img" aria-label="${mine.length} open tasks, ${lt} late"><i style="width:${w(lt)}%;background:var(--bad)"></i><i style="width:${w(mine.length - lt)}%;background:var(--ink);opacity:.55"></i></div></div>
              <div>${own.length ? `<ul>${own.map((g) => `<li><span><a href="#goals/${e(g.id)}">${e(g.title)}</a></span>${hTag(g)}</li>`).join('')}</ul>` : '<span class="small muted">No objectives this quarter</span>'}${due ? `<div class="small tone-warn" style="margin-top:4px">Check-in due on ${due}</div>` : ''}</div>
              <div class="small">${raci.length ? `<a href="#roles/${e(x.id)}">Signs off ${signs(x.id)} things</a>` : '<a href="#roles">Roles & duties</a>'}</div></div>`;
          });
          return head('Team', 'Who is doing what, who is overloaded, and who answers for which objective.') + `
            <div class="card" style="padding:0;overflow:hidden"><div class="tm tm-h"><span>Person</span><span>Workload</span><span>Objectives owned, ${e(qi ? qi.label : '')}</span><span>Roles</span></div>${rows.join('')}</div>`;
        }

        // ------------------------------------------------ Company
        function companyLens() {
          const accounts = store.list('crm_accounts');
          const trading = accounts.filter((a) => a.stage === 'trading' || a.stage === 'growing').length;
          const pipeline = accounts.filter((a) => a.pipeline && !['trading', 'growing', 'lost'].includes(a.stage)).length;
          const avg = tops.length ? Math.round(tops.reduce((a, g) => a + gp(g), 0) / tops.length) : 0;
          const behind = G ? goals.filter((g) => ['risk', 'off'].includes(G.health(g).key)).length : 0;
          const fresh = G ? goals.filter((g) => !G.checkinDue(g)).length : 0;
          const projects = store.list('projects').filter((p) => p.status === 'active');
          const lateAll = tasks.filter(late).length;
          const kidsOf = (g) => goals.filter((x) => x.parentId === g.id);
          return head('Company', `Are we winning ${e(qi ? qi.label : 'this quarter')}?${qi && qi.current ? ' ' + qi.daysLeft + ' days left.' : ''}`) + `
            <div class="kpis">
              <a class="kpi" href="#goals"><div class="v">${avg}%</div><div class="l">Top objectives, average</div></a>
              <a class="kpi ${behind ? 'bad' : ''}" href="#goals"><div class="v">${behind}</div><div class="l">Objectives at risk or off track</div></a>
              <a class="kpi" href="#goals"><div class="v">${goals.length ? Math.round((fresh / goals.length) * 100) : 0}%</div><div class="l">Checked in this week</div></a>
              ${accounts.length ? `<a class="kpi" href="#crm"><div class="v">${trading}<span class="muted" style="font-size:18px;font-weight:500"> + ${pipeline}</span></div><div class="l">Clinics trading + in pipeline</div></a>` : `<a class="kpi ${lateAll ? 'bad' : ''}" href="#tasks"><div class="v">${lateAll}</div><div class="l">Late tasks, company-wide</div></a>`}
            </div>
            <div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Objectives</h2><a class="btn sm ghost" href="#goals">Goals</a></div>
              ${tops.length ? tops.map((g) => `<a class="cobj" href="#goals/${e(g.id)}"><div><b>${e(g.title)}</b><div class="small muted">${e(ui.personName(g.owner))}${kidsOf(g).length ? ' · ' + kidsOf(g).length + ' supporting' : ''}</div></div><div class="bar"><i style="width:${gp(g)}%"></i></div><div class="n">${gp(g)}%</div><div style="text-align:right">${hTag(g)}</div></a>`).join('') : '<div class="empty">No objectives this quarter. <a href="#goals">Set them in Goals</a>.</div>'}</div>
            <div class="home-grid"><div class="card"><div class="card-head"><h2>Active projects</h2><a class="btn sm ghost" href="#projects">Projects</a></div>
              ${projects.length ? projects.map((p) => { const ts = tasks.filter((t) => t.projectId === p.id); const pct = ts.length ? Math.round((ts.filter((t) => t.status === 'done').length / ts.length) * 100) : 0; const lt = ts.filter(late).length; const g = p.goalId ? store.get('goals', p.goalId) : null; return `<a class="sp-row" href="#home/project/${e(p.id)}"><div><b>${e(p.name)}</b><div class="small ${g ? 'muted' : 'tone-warn'}">${g ? e(g.title) : 'Not linked to an objective'}${lt ? ` · <span class="tone-bad">${lt} late</span>` : ''}</div></div><div class="bar"><i style="width:${pct}%"></i></div><b class="small" style="text-align:right">${pct}%</b></a>`; }).join('') : '<div class="empty">No active projects.</div>'}</div>
              <div class="card"><div class="card-head"><h2>Team load</h2><a class="btn sm ghost" href="#home/team">Team</a></div>
                ${ctx.people.map((x) => { const n = tasks.filter((t) => t.assignee === x.id && open(t)).length; const l = tasks.filter((t) => t.assignee === x.id && late(t)).length; return `<a class="prow" href="#tasks/${e(x.id)}"><span class="row" style="flex-wrap:nowrap">${ui.avatar(x.id)}<b>${e(x.name)}</b></span><span class="small muted">${n} open</span><span class="small ${l ? 'tone-bad' : 'muted'}" style="text-align:right">${l} late</span></a>`; }).join('')}</div></div>`;
        }
      };
      return ui.live(el, ['tasks', 'sprints', 'projects', 'goals', 'meetings', 'chat_messages', 'chat_channels', 'crm_accounts', 'people', 'roles_raci', 'roles_people'], draw);
    },
  });
})();
