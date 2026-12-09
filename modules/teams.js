/* Huguenot OS · My team: one dashboard per team (objectives, projects, open work, people, activity).
   Teams are managed by admins in Settings > Teams. Nothing else in the OS is limited by team:
   this page is a focused view, and anyone can look at any team. Route: #team/<teamId>. */
(function () {
  'use strict';
  const KEY = 'hhos._myteam';
  function css() {
    if (document.getElementById('myteam-css')) return;
    const s = document.createElement('style'); s.id = 'myteam-css';
    s.textContent = `
.mt-sw{display:inline-flex;flex-wrap:wrap;background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:3px;gap:2px}
.mt-sw a{display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:5px;text-decoration:none;font-size:14px;font-weight:500;color:var(--muted)}
.mt-sw a:hover{color:var(--ink)}
.mt-sw a.on{background:var(--accent);color:var(--accent-ink)}
.mt-sw i{width:8px;height:8px;border-radius:50%;display:inline-block}
.mt-sub{color:var(--muted);font-size:14px;margin:-10px 0 16px}
.mt-sub b{color:var(--ink)}
.mt-grid{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:16px;align-items:start}
.mt-row{display:grid;grid-template-columns:minmax(0,1fr) 120px 44px;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line);text-decoration:none;color:inherit}
.mt-row:last-child{border-bottom:0}
.mt-p{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line);text-decoration:none;color:inherit}
.mt-p:last-child{border-bottom:0}
.mt-qa{display:flex;gap:8px;margin-top:10px}.mt-qa input{flex:1}
.mod-team .kpi{text-decoration:none;color:inherit}
.mod-team .kpi .v{font:600 28px/1.1 var(--display);font-variant-numeric:tabular-nums}
.mod-team .kpi .l{color:var(--muted);font-size:12px;margin-top:2px}
.mod-team .kpi.bad .v{color:var(--bad)}
.mod-team .figs{margin-bottom:16px}
@media(max-width:900px){.mt-grid{grid-template-columns:minmax(0,1fr)}.mt-row{grid-template-columns:minmax(0,1fr) 80px 40px}}
`;
    document.head.appendChild(s);
  }

  HHOS.register({
    id: 'team', label: 'My team', group: 'Work', order: 15, icon: 'users',
    mount(el, ctx) {
      css();
      const { ui, store } = ctx; const e = ui.esc; const TM = HHOS.teams; const G = window.HHOS_GOALS;
      let feedOff = null; const feedState = {};
      const draw = () => {
        const all = TM.list(); const mine = TM.mine(ctx.me);
        if (!all.length) {
          el.innerHTML = `<div class="page-head"><div><h1>My team</h1></div></div><div class="empty">No teams yet. ${HHOS.isAdmin() ? '<a href="#settings/people">Create teams in Settings</a> (for example Executive, Sales, Operations, Marketing) and choose who is on each.' : 'An admin can create teams in Settings.'}</div>`;
          return;
        }
        let id = ctx.params.id; try { if (!id || !TM.get(id)) id = localStorage.getItem(KEY); } catch {}
        if (!id || !TM.get(id)) id = (mine[0] || all[0]).id;
        try { localStorage.setItem(KEY, id); } catch {}
        const team = TM.get(id); const onIt = (team.members || []).includes(ctx.me);
        const T = ui.today(); const qNow = G ? G.currentPeriod() : '';
        const open = (t) => t.status !== 'done'; const late = (t) => open(t) && t.due && t.due < T;
        const tasks = store.list('tasks').filter((t) => TM.of('tasks', t) === id);
        const openT = tasks.filter(open);
        const goals = store.list('goals').filter((g) => g.teamId === id && (!qNow || g.period === qNow));
        const projects = store.list('projects').filter((p) => p.teamId === id && p.status !== 'done');
        const people = (team.members || []).map((pid) => ctx.person(pid)).filter(Boolean);
        const gp = (g) => (G ? G.goalPct(g) : 0);
        const avg = goals.length ? Math.round(goals.reduce((a, g) => a + gp(g), 0) / goals.length) : 0;
        const week = openT.filter((t) => t.due && t.due >= T && t.due <= ui.addDays(T, 7)).length;
        // Mine first, then the rest: anyone can look at any team.
        const order = mine.concat(all.filter((t) => !mine.includes(t)));
        const sw = order.map((t) => `<a href="#team/${e(t.id)}" class="${t.id === id ? 'on' : ''}"${t.id === id ? ' aria-current="page"' : ''}><i style="background:${e(t.color || 'var(--muted)')}"></i>${e(t.name)}</a>`).join('');
        const hTag = (g) => { if (!G) return ''; const h = G.health(g); return `<span class="hd tone-${h.tone}">${e(h.label)}</span>`; };
        const goalRows = goals.map((g) => `<a class="mt-row" href="#goals/${e(g.id)}"><div><b>${e(g.title)}</b><div class="small muted">${e(ui.personName(g.owner, true))} · ${hTag(g)}</div></div><div class="bar${G ? ' ' + G.health(g).tone : ''}"><i style="width:${gp(g)}%"></i></div><b class="small" style="text-align:right">${gp(g)}%</b></a>`).join('');
        const projRows = projects.map((p) => { const ts = tasks.filter((t) => t.projectId === p.id); const pct = ts.length ? Math.round((ts.filter((t) => t.status === 'done').length / ts.length) * 100) : 0; const lt = ts.filter(late).length; return `<a class="mt-row" href="#projects/${e(p.id)}"><div><b>${e(p.name)}</b><div class="small muted">${e(ui.personName(p.owner, true))}${lt ? ` · <span class="tone-bad">${lt} late</span>` : ''}${p.status === 'planned' ? ' · planned' : ''}</div></div><div class="bar"><i style="width:${pct}%"></i></div><b class="small" style="text-align:right">${pct}%</b></a>`; }).join('');
        const next = openT.slice().sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999')).slice(0, 10);
        const peopleRows = people.map((p) => { const n = openT.filter((t) => t.assignee === p.id).length; const l = openT.filter((t) => t.assignee === p.id && late(t)).length; return `<a class="mt-p" href="#tasks/${e(p.id)}"><span class="row" style="flex-wrap:nowrap">${ui.avatar(p.id)}<span><b>${e(ui.personName(p.id, true))}</b>${team.lead === p.id ? ' <span class="pill">Lead</span>' : ''}<span class="small muted" style="display:block">${e(p.role || '')}</span></span></span><span class="small">${n} open</span><span class="small ${l ? 'tone-bad' : 'muted'}">${l} late</span></a>`; }).join('');
        el.innerHTML = `<div class="page-head"><div><h1>${e(team.name)}</h1></div><nav class="mt-sw" aria-label="Teams">${sw}</nav></div>
          <p class="mt-sub">${people.length} ${people.length === 1 ? 'person' : 'people'}${team.lead ? ', led by <b>' + e(ui.personName(team.lead, true)) + '</b>' : ''}${onIt ? '' : ' · you are not on this team'}</p>
          <div class="kpis figs">
            <a class="kpi" href="#goals"><div class="v">${goals.length ? avg + '%' : '–'}</div><div class="l">Team objectives, average</div></a>
            <div class="kpi"><div class="v">${openT.length}</div><div class="l">Open tasks</div></div>
            <div class="kpi ${tasks.filter(late).length ? 'bad' : ''}"><div class="v">${tasks.filter(late).length}</div><div class="l">Late</div></div>
            <div class="kpi"><div class="v">${week}</div><div class="l">Due in the next 7 days</div></div>
          </div>
          <div class="mt-grid"><div class="stack">
            <div class="card"><div class="card-head"><h2>Objectives</h2><a class="btn sm ghost" href="#goals">Goals</a></div>${goalRows || '<div class="empty">No objectives for this team this quarter. Choose this team in an objective’s form.</div>'}</div>
            <div class="card"><div class="card-head"><h2>Projects</h2><a class="btn sm ghost" href="#projects">Projects</a></div>${projRows || '<div class="empty">No open projects for this team. Choose this team in a project’s settings.</div>'}</div>
            <div class="card"><div class="card-head"><h2>Open work</h2><span class="small muted">${openT.length} open</span></div>${next.length ? `<div class="tasklist">${next.map((t) => ui.taskRow(t, { status: true })).join('')}</div>` : '<div class="empty">No open tasks for this team.</div>'}
              <form class="mt-qa" id="mtqa"><input name="title" type="text" placeholder="Add a task for ${e(team.name)}" aria-label="New team task"><button class="btn sm">Add</button></form></div>
          </div><div class="stack">
            <div class="card"><div class="card-head"><h2>People</h2>${HHOS.isAdmin() ? '<a class="btn sm ghost" href="#settings/people">Edit team</a>' : ''}</div>${peopleRows || '<div class="empty">Nobody on this team yet.</div>'}</div>
            <div class="card"><div class="card-head"><h2>Recent activity</h2><a class="btn sm ghost" href="#activity">All activity</a></div><div data-feed></div></div>
          </div></div>`;
        ui.bindTaskRows(el);
        el.querySelector('#mtqa').onsubmit = (ev) => { ev.preventDefault(); const v = ev.target.title.value.trim(); if (v) { ui.addTask({ title: v, teamId: id }); ev.target.title.value = ''; } };
        if (feedOff) feedOff();
        feedState.team = id; feedState.limit = feedState.limit || 10;
        feedOff = ui.activityFeed(el.querySelector('[data-feed]'), { state: feedState });
      };
      const off = ui.live(el, ['teams', 'tasks', 'goals', 'projects', 'people'], draw);
      return () => { off(); if (feedOff) feedOff(); };
    },
  });
})();
