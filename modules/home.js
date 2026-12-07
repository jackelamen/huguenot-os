/* Huguenot OS · Home: today's work, sprints, goals, meetings and channel activity at a glance. */
(function () {
  'use strict';
  function css() {
    if (document.getElementById('home-css')) return;
    const s = document.createElement('style'); s.id = 'home-css';
    s.textContent = `
.hello{display:flex;align-items:flex-end;gap:16px;flex-wrap:wrap;margin-bottom:20px}
.hello h1{font-size:clamp(26px,3.4vw,38px);margin-right:auto}
.hello .d{color:var(--muted)}
.kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:18px}
.kpi{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:14px 16px;text-decoration:none;display:block}
.kpi:hover{border-color:var(--muted)}
.kpi .v{font-size:30px;font-weight:700;line-height:1.1;font-variant-numeric:tabular-nums}
.kpi .l{color:var(--muted);font-size:13px}
.kpi.bad .v{color:var(--bad)}
.home-grid{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:16px;align-items:start}
.sp-row{display:grid;grid-template-columns:minmax(0,1fr) 120px 44px;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line);text-decoration:none}
.sp-row:last-child{border-bottom:0}
.feed a{display:flex;gap:10px;padding:8px 0;border-bottom:1px solid var(--line);text-decoration:none}
.feed a:last-child{border-bottom:0}
.team{display:flex;flex-direction:column}
.team a{display:flex;gap:10px;align-items:center;padding:7px 0;text-decoration:none;border-bottom:1px solid var(--line)}
.team a:last-child{border-bottom:0}
@media(max-width:1000px){.home-grid{grid-template-columns:minmax(0,1fr)}.kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;
    document.head.appendChild(s);
  }
  HHOS.register({
    id: 'home', label: 'Home', group: 'Workspace', order: 10, icon: 'home',
    mount(el, ctx) {
      css();
      const { ui, store } = ctx; const e = ui.esc;
      const draw = () => {
        const T = ui.today(); const me = ctx.me; const p = ctx.person(me) || { name: 'there' };
        const hr = new Date().getHours(); const greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
        const tasks = store.list('tasks');
        const mine = tasks.filter((t) => t.assignee === me && t.status !== 'done');
        const over = mine.filter((t) => t.due && t.due < T);
        const todayT = mine.filter((t) => t.due && t.due <= ui.addDays(T, 2)).sort((a, b) => a.due.localeCompare(b.due));
        const next = todayT.length ? todayT : mine.slice().sort((a, b) => (a.due || '9').localeCompare(b.due || '9')).slice(0, 6);
        const sprints = store.list('sprints').filter((s) => s.status === 'active');
        const goals = store.list('goals');
        const qNow = (() => { const d = new Date(); return d.getFullYear() + '-Q' + (Math.floor(d.getMonth() / 3) + 1); })();
        const curGoals = goals.filter((g) => g.period === qNow);
        const gp = (g) => (g.krs && g.krs.length ? Math.round(g.krs.reduce((a, k) => { const s = +k.start || 0, t = +k.target || 0, c = +k.current || 0; return a + (t === s ? (c >= t ? 100 : 0) : Math.max(0, Math.min(100, ((c - s) / (t - s)) * 100))); }, 0) / g.krs.length) : 0);
        const meetings = store.list('meetings').filter((m) => m.date >= T).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))).slice(0, 4);
        const msgs = store.list('chat_messages').slice().sort((a, b) => (b.at || '').localeCompare(a.at || '')).slice(0, 5);
        const accounts = store.list('crm_accounts');
        const trading = accounts.filter((a) => a.stage === 'trading' || a.stage === 'growing').length;
        const pipeline = accounts.filter((a) => a.pipeline && !['trading', 'growing', 'lost'].includes(a.stage)).length;
        const dayStr = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        el.innerHTML = `<div class="hello"><h1>${greet}, ${e(p.name.split(' ')[0])}</h1><div class="d">${e(dayStr)}</div></div>
          <div class="kpis">
            <a class="kpi" href="#tasks"><div class="v">${mine.length}</div><div class="l">My open tasks</div></a>
            <a class="kpi ${over.length ? 'bad' : ''}" href="#tasks"><div class="v">${over.length}</div><div class="l">Overdue</div></a>
            ${accounts.length ? `<a class="kpi" href="#crm"><div class="v">${trading}<span class="muted" style="font-size:18px;font-weight:500"> + ${pipeline}</span></div><div class="l">Clinics trading + in pipeline</div></a>` : `<a class="kpi" href="#projects"><div class="v">${store.list('projects').filter((x) => x.status === 'active').length}</div><div class="l">Active projects</div></a>`}
            <a class="kpi" href="#goals"><div class="v">${curGoals.length ? Math.round(curGoals.reduce((a, g) => a + gp(g), 0) / curGoals.length) : 0}%</div><div class="l">${e(qNow)} goal progress</div></a>
          </div>
          <div class="home-grid"><div class="stack">
            <div class="card"><div class="card-head"><h2>${todayT.length ? 'Due in the next few days' : 'Up next for you'}</h2><a class="btn sm ghost" href="#tasks">All my work</a></div>
              ${next.length ? `<div class="tasklist">${next.map((t) => ui.taskRow(t, { noAvatar: true })).join('')}</div>` : '<div class="empty">Nothing assigned to you. Enjoy it.</div>'}
              <form id="qa" class="row" style="margin-top:10px"><input name="title" type="text" placeholder="Quick add a task for yourself" style="flex:1"><button class="btn sm">Add</button></form></div>
            <div class="card"><div class="card-head"><h2>Active sprints</h2><a class="btn sm ghost" href="#projects">Projects</a></div>
              ${sprints.length ? sprints.map((s) => { const pr = store.get('projects', s.projectId) || { name: '?' }; const ts = tasks.filter((t) => t.sprintId === s.id); const pts = (t) => (t.points == null || t.points === '' ? 1 : +t.points); const tot = ts.reduce((a, t) => a + pts(t), 0); const dn = ts.filter((t) => t.status === 'done').reduce((a, t) => a + pts(t), 0); const pct = tot ? Math.round((dn / tot) * 100) : 0; const left = ui.daysBetween(T, s.end); return `<a class="sp-row" href="#projects/${e(s.projectId)}/board"><div><b>${e(pr.name)}</b><div class="small muted">${e(s.name)} · ${left >= 0 ? left + ' days left' : 'ended ' + Math.abs(left) + 'd ago'}${s.goal ? ' · ' + e(s.goal) : ''}</div></div><div class="bar ok"><i style="width:${pct}%"></i></div><b class="small" style="text-align:right">${pct}%</b></a>`; }).join('') : '<div class="empty">No sprint running. Start one from a project’s Sprints tab.</div>'}</div>
            <div class="card"><div class="card-head"><h2>${e(qNow)} goals</h2><a class="btn sm ghost" href="#goals">Goals</a></div>
              ${curGoals.length ? curGoals.map((g) => `<a class="sp-row" href="#goals/${e(g.id)}"><div><b>${e(g.title)}</b><div class="small muted">${e(ui.personName(g.owner))}</div></div><div class="bar ${gp(g) >= 70 ? 'ok' : ''}"><i style="width:${gp(g)}%"></i></div><b class="small" style="text-align:right">${gp(g)}%</b></a>`).join('') : '<div class="empty">No goals for this quarter yet.</div>'}</div>
          </div><div class="stack">
            <div class="card"><div class="card-head"><h2>Coming up</h2><a class="btn sm ghost" href="#meetings">Meetings</a></div>
              <div class="feed">${meetings.length ? meetings.map((m) => `<a href="#meetings/${e(m.id)}">${ui.icon('calendar', 18)}<div style="flex:1"><b>${e(m.title)}</b><div class="small muted">${e(ui.relDay(m.date))}${m.time ? ' · ' + e(m.time) : ''} · ${(m.attendees || []).map((a) => e(ui.personName(a, true))).join(', ')}</div></div></a>`).join('') : '<div class="empty">No meetings scheduled.</div>'}</div></div>
            <div class="card"><div class="card-head"><h2>Latest in channels</h2><a class="btn sm ghost" href="#chat">Channels</a></div>
              <div class="feed">${msgs.length ? msgs.map((m) => { const c = store.get('chat_channels', m.channelId) || { name: '?' }; return `<a href="#chat/${e(m.channelId)}">${ui.avatar(m.author)}<div style="flex:1"><div class="small"><b>${e(ui.personName(m.author, true))}</b> <span class="muted">in #${e(c.name)} · ${e(ui.timeAgo(m.at))}</span></div><div style="overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical">${e(m.text)}</div></div></a>`; }).join('') : '<div class="empty">No messages yet.</div>'}</div></div>
            <div class="card"><div class="card-head"><h2>Team</h2>${ctx.modules.some((m) => m.id === 'roles') ? '<a class="btn sm ghost" href="#roles">Roles & duties</a>' : ''}</div>
              <div class="team">${ctx.people.map((x) => { const n = tasks.filter((t) => t.assignee === x.id && t.status !== 'done').length; return `<a href="#tasks/${e(x.id)}">${ui.avatar(x.id, 'lg')}<div style="flex:1"><b>${e(x.name)}</b> <span class="muted">${e(x.ko || '')}</span><div class="small muted">${e(x.role || '')}${x.note ? ' · ' + e(x.note) : ''}</div></div><span class="small muted">${n} open</span></a>`; }).join('')}</div></div>
          </div></div>`;
        ui.bindTaskRows(el);
        el.querySelector('#qa').onsubmit = (ev) => { ev.preventDefault(); const v = ev.target.title.value.trim(); if (v) { ui.addTask({ title: v, assignee: me, due: T }); } };
      };
      return ui.live(el, ['tasks', 'sprints', 'projects', 'goals', 'meetings', 'chat_messages', 'chat_channels', 'crm_accounts', 'people'], draw);
    },
  });
})();
