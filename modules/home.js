/* Huguenot OS · Home: the same company data seen through four lenses.
   Me       what I do today: my tasks, my objectives and check-ins, my meetings, my duties
   Project  one project: the objective it drives, its sprint, what is late, who is on it
   Team     who is doing what: workload, objectives owned, what each person signs off
   Company  are we winning: quarter objectives, pipeline, projects, check-in discipline
   Routes: #home (last lens used), #home/me, #home/project/<projectId>, #home/team, #home/company */
(function () {
  'use strict';
  // The Team lens only shows while teams are on (config.teams); projects and Company cover a small team.
  const ALL_LENSES = [['me', 'Me'], ['project', 'Project'], ['team', 'Team'], ['company', 'Company']];
  const LENSES = ALL_LENSES.filter((l) => l[0] !== 'team' || (window.HHOS && HHOS.teams && HHOS.teams.enabled));
  const KEY = 'hhos._lens';

  function css() {
    if (document.getElementById('home-css')) return;
    const s = document.createElement('style'); s.id = 'home-css';
    s.textContent = `
.hello{display:flex;align-items:flex-end;gap:16px;flex-wrap:wrap;margin-bottom:18px}
.hello h1{margin-right:auto}
.hello .d{color:var(--muted)}
.lens{display:inline-flex;background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:3px;gap:2px}
.lens a{padding:5px 14px;border-radius:5px;text-decoration:none;font-size:14px;font-weight:500;color:var(--muted)}
.lens a:hover{color:var(--ink)}
.lens a.on{background:var(--accent);color:var(--accent-ink)}
.lens-q{color:var(--muted);font-size:14px;margin:-10px 0 20px}
.lens-q b{color:var(--ink);font-weight:600}
.lens-q .bad{color:var(--bad)}
.kpi .v{font:600 28px/1.1 var(--display);font-variant-numeric:tabular-nums}
.kpi .l{color:var(--muted);font-size:12px;margin-top:2px}
.kpi.bad .v{color:var(--bad)}
.home-grid{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:16px;align-items:start}
.sp-row{display:grid;grid-template-columns:minmax(0,1fr) 120px 44px;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line);text-decoration:none}
.sp-row:last-child{border-bottom:0}
.feed a{display:flex;gap:10px;padding:8px 0;border-bottom:1px solid var(--line);text-decoration:none}
.feed a:last-child{border-bottom:0}
.due-ci{display:flex;gap:8px;align-items:baseline;padding:8px 10px;margin-bottom:6px;border-radius:6px;background:var(--warn-soft);text-decoration:none;font-size:13px}
.tm{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) minmax(0,1.4fr) minmax(0,1fr);gap:16px;padding:14px 16px;border-top:1px solid var(--line);align-items:start}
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
.cobj{display:grid;grid-template-columns:minmax(0,1fr) minmax(140px,240px) 70px 100px;gap:14px;align-items:center;padding:12px 0;border-top:1px solid var(--line);text-decoration:none}
.cobj:first-child{border-top:0}
.cobj .bar>i{background:var(--ink);opacity:.62}
.cobj .n{font-size:20px;font-weight:700;text-align:right;font-variant-numeric:tabular-nums}
.prow{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line);text-decoration:none}
.prow:last-child{border-bottom:0}
@media(max-width:1180px){.tm{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.tm-h{display:none}}
@media(max-width:1000px){.home-grid{grid-template-columns:minmax(0,1fr)}.tm{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.tm-h{display:none}.cobj{grid-template-columns:minmax(0,1fr) 60px 90px}.cobj .bar{display:none}}
@media(max-width:600px){.sp-row{grid-template-columns:minmax(0,1fr) 64px 40px}.tm{grid-template-columns:minmax(0,1fr)}.lens a{padding:5px 9px}}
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
    id: 'home', label: 'Home', group: 'You', order: 10, icon: 'home',
    mount(el, ctx) {
      css();
      const { ui, store } = ctx; const e = ui.esc;
      const lens = lensFrom(ctx);
      const G = window.HHOS_GOALS;
      let feedOff = null; const feedState = {};
      const draw = () => {
        const T = ui.today(); const me = ctx.me;
        const qNow = G ? G.currentPeriod() : '';
        const qi = G ? G.quarter(qNow) : null;
        const tasks = store.list('tasks');
        const goals = store.list('goals').filter((g) => (G && G.isPast ? !G.isPast(g) : g.period === qNow));
        const tops = goals.filter((g) => !g.parentId || !goals.some((x) => x.id === g.parentId));
        const gp = (g) => (G ? G.goalPct(g) : 0);
        const hTag = (g) => { if (!G) return ''; const h = G.health(g); return `<span class="hd tone-${h.tone}">${e(h.label)}</span>`; };
        const hBar = (g) => { const t = G ? G.health(g).tone : ''; return t ? 'bar ' + t : 'bar'; };
        const goalRow = (g) => `<a class="sp-row" href="#goals/${e(g.id)}"><div><b>${e(g.title)}</b><div class="small muted">${e(ui.personName(g.owner))} · ${hTag(g)}</div></div><div class="${hBar(g)}"><i style="width:${gp(g)}%"></i></div><b class="small" style="text-align:right">${gp(g)}%</b></a>`;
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
        const ins = el.querySelector('[data-ins-home]'); if (ins && window.HHOS_INSIGHTS) HHOS_INSIGHTS.bind(ins);
        const qa = el.querySelector('#qa'); if (qa) qa.onsubmit = (ev) => { ev.preventDefault(); const v = ev.target.title.value.trim(); if (v) ui.addTask({ title: v, assignee: me, due: T }); };
        // Activity feed: mounted after each redraw; keeps its own filters across redraws.
        if (feedOff) { feedOff(); feedOff = null; }
        const fe = el.querySelector('[data-feed]');
        if (fe) feedOff = fe.dataset.feed ? ui.activityFeed(fe, { project: fe.dataset.feed, limit: 8 }) : ui.activityFeed(fe, { filters: true, limit: 12, state: feedState });

        // ------------------------------------------------ Me
        function meLens() {
          const p = ctx.person(me) || { name: 'there' };
                    const mine = tasks.filter((t) => t.assignee === me && open(t));
          const over = mine.filter(late);
          const soon = mine.filter((t) => t.due && t.due <= ui.addDays(T, 2)).sort((a, b) => a.due.localeCompare(b.due));
          const next = soon.length ? soon : mine.slice().sort((a, b) => (a.due || '9').localeCompare(b.due || '9')).slice(0, 6);
          const myProjects = store.list('projects').filter((x) => x.status !== 'done' && (x.owner === me || (x.members || []).includes(me) || tasks.some((t) => t.projectId === x.id && t.assignee === me && open(t))));
          const myGoalIds = new Set(myProjects.map((x) => x.goalId).filter(Boolean));
          goals.forEach((g) => { if (g.owner === me || (g.krs || []).some((k) => k.owner === me)) myGoalIds.add(g.id); });
          const myTops = tops.filter((g) => myGoalIds.has(g.id));
          const myGoals = goals.filter((g) => g.owner === me);
          const myKrs = []; goals.forEach((g) => (g.krs || []).forEach((k) => { if (k.owner === me && g.owner !== me) myKrs.push([g, k]); }));
          const due = G ? myGoals.filter(G.checkinDue).length : 0;
          const meetings = store.list('meetings').filter((m) => m.date >= T && ((m.attendees || []).includes(me) || m.owner === me || m.createdBy === me)).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))).slice(0, 4);
          const allMsgs = store.list('chat_messages').filter((m) => !m.deleted && (!window.HHOS_CHAT || window.HHOS_CHAT.visible(store.get('chat_channels', m.channelId), me)));
          const myChans = new Set(allMsgs.filter((m) => m.author === me).map((m) => m.channelId));
          const atMe = '@' + String(ui.personName(me, true) || '').toLowerCase();
          const msgs = allMsgs.filter((m) => m.author !== me && (myChans.has(m.channelId) || String(m.text || '').toLowerCase().includes(atMe))).sort((a, b) => (b.at || '').localeCompare(a.at || '')).slice(0, 4);
          const KOL = window.HHOS_I18N && window.HHOS_I18N.lang === 'ko';
          const dayStr = new Date().toLocaleDateString(KOL ? 'ko-KR' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
          const bits = [];
          const nextMtg = meetings[0] ? e(ui.relDay(meetings[0].date)) + (meetings[0].time ? ' ' + e(meetings[0].time) : '') : '';
          if (KOL) {
            if (soon.length) bits.push(`${e(ui.relDay(ui.addDays(T, 2)))}까지 마감 <b>${soon.length}</b>`);
            if (over.length) bits.push(`<span class="bad">지난 마감 ${over.length}</span>`);
            if (due) bits.push(`체크인할 목표 <b>${due}</b>`);
            if (meetings[0]) bits.push(`다음 회의 ${nextMtg}`);
          } else {
            if (soon.length) bits.push(`<b>${soon.length}</b> due by ${e(ui.relDay(ui.addDays(T, 2)))}`);
            if (over.length) bits.push(`<span class="bad">${over.length} overdue</span>`);
            if (due) bits.push(`check-in due on <b>${due}</b> objective${due === 1 ? '' : 's'}`);
            if (meetings[0]) bits.push(`next meeting ${nextMtg}`);
          }
          const empty = KOL ? '앞으로 이틀간 마감 없음' : 'nothing due in the next two days';
          return head(`${e(dayStr)}`, `<span data-no-i18n>${e(p.name.split(' ')[0])}: ${bits.length ? bits.join(' · ') : empty}${KOL ? '' : '.'}</span>`) + (window.HHOS_INSIGHTS ? HHOS_INSIGHTS.homeHtml() : '') + `
            <div class="home-grid"><div class="stack">
              <div class="card"><div class="card-head"><h2>${soon.length ? 'Due in the next few days' : 'Up next for you'}</h2><a class="btn sm ghost" href="#tasks">All tasks</a></div>
                ${next.length ? `<div class="tasklist">${next.map((t) => ui.taskRow(t, { noAvatar: true })).join('')}</div>` : '<div class="empty">Nothing assigned to you.</div>'}
                <form id="qa" class="row" style="margin-top:10px"><input name="title" type="text" placeholder="Quick add a task for yourself" style="flex:1"><button class="btn sm">Add</button></form></div>
              <div class="card"><div class="card-head"><h2>${e(ui.tr('Goals your work feeds', '내 일이 기여하는 목표'))}</h2><a class="btn sm ghost" href="#goals">${e(ui.tr('All goals', '전체 목표'))}</a></div>
                ${myTops.length ? myTops.map(goalRow).join('') : `<div class="empty">${e(ui.tr('None of your projects feeds a company goal yet.', '아직 내 프로젝트 중 회사 목표에 기여하는 것이 없습니다.'))}</div>`}
                ${(() => { const mineP = myProjects; return mineP.length ? `<div class="small muted" style="margin:16px 0 2px">${e(ui.tr('Your projects and the goal each one feeds', '내 프로젝트와 각각이 기여하는 목표'))}</div>${mineP.map((x) => { const gg = x.goalId ? store.get('goals', x.goalId) : null; return `<a class="sp-row" href="#projects/${e(x.id)}" style="grid-template-columns:minmax(0,1fr)"><div><b><i class="pdot" style="background:${e(x.color || '#2f7fc1')};border-radius:50%;margin-right:8px"></i>${e(x.name)}</b><div class="small muted" style="padding-left:16px">${gg ? '→ ' + e(gg.title) : e(ui.tr('Not feeding a goal', '목표와 연결 안 됨'))}</div></div></a>`; }).join('')}` : ''; })()}</div>
            </div><div class="stack">
              <div class="card"><div class="card-head"><h2>Coming up</h2><a class="btn sm ghost" href="#meetings">Meetings</a></div>
                <div class="feed">${meetings.length ? meetings.map((m) => `<a href="#meetings/${e(m.id)}">${ui.icon('calendar', 18)}<div style="flex:1"><b>${e(m.title)}</b><div class="small muted">${e(ui.relDay(m.date))}${m.time ? ' · ' + e(m.time) : ''}</div></div></a>`).join('') : '<div class="empty">No meetings scheduled.</div>'}</div></div>
              <div class="card"><div class="card-head"><h2>${e(ui.tr('Your channels', '내 채널'))}</h2><a class="btn sm ghost" href="#chat">Channels</a></div>
                <div class="feed">${msgs.length ? msgs.map((m) => { const c = store.get('chat_channels', m.channelId) || { name: '?' }; return `<a href="#chat/${e(m.channelId)}">${ui.avatar(m.author)}<div style="flex:1"><div class="small"><b>${e(ui.personName(m.author, true))}</b> <span class="muted">in #${e(c.name)} · ${e(ui.timeAgo(m.at))}</span></div><div style="overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical">${e(window.HHOS_CHAT ? window.HHOS_CHAT.plain(m.text) : m.text)}</div></div></a>`; }).join('') : `<div class="empty">${e(ui.tr('Nothing new in channels you take part in.', '내가 참여한 채널에 새 글이 없습니다.'))}</div>`}</div></div>
              ${window.HHOS_ROLES ? (() => { const rp = window.HHOS_ROLES.people().find((x) => x.id === me); const so = window.HHOS_ROLES.signsOff(me); return `<div class="card"><div class="card-head"><h2>My duties</h2><a class="btn sm ghost" href="#roles/${e(me)}">Roles & duties</a></div>${rp && (rp.duties || []).length ? `<ol style="margin:0 0 8px;padding-left:20px;line-height:1.6">${rp.duties.map((d) => `<li>${e(d)}</li>`).join('')}</ol>` : ''}<div class="small muted">You sign off on ${so.length} activit${so.length === 1 ? 'y' : 'ies'}.</div></div>`; })() : ''}
            </div></div>`;
        }

        // ------------------------------------------------ Project
        function projectLens() {
          const projects = store.list('projects').filter((p) => p.status !== 'done' && (p.owner === me || (p.members || []).includes(me) || tasks.some((t) => t.projectId === p.id && t.assignee === me && t.status !== 'done')));
          const id = ctx.params.sub && projects.some((p) => p.id === ctx.params.sub) ? ctx.params.sub : (projects.find((p) => p.status === 'active') || projects[0] || {}).id;
          const p = id ? store.get('projects', id) : null;
          const picker = projects.length ? `<nav class="hm-pp" aria-label="${e(ui.tr('Pick a project', '프로젝트 선택'))}">${projects.map((x) => { const open = tasks.filter((t) => t.projectId === x.id && t.status !== 'done').length; return `<a href="#home/project/${e(x.id)}" class="${x.id === id ? 'on' : ''}"${x.id === id ? ' aria-current="page"' : ''}><i style="background:${e(x.color || '#2445d4')}"></i><span>${e(x.name)}</span><em>${open}</em></a>`; }).join('')}</nav>` : '';
          if (!p) return head(ui.tr('Project', '프로젝트'), '') + `<div class="empty">${e(ui.tr('You are not on any open project.', '참여 중인 진행 프로젝트가 없습니다.'))} <a href="#projects">${e(ui.tr('See all projects', '모든 프로젝트 보기'))}</a></div>`;
          const ts = tasks.filter((t) => t.projectId === p.id);
          const sp = (ui.sprints ? store.list('sprints') : []).find((s) => s.projectId === p.id && s.status === 'active');
          const spT = sp ? ts.filter((t) => t.sprintId === sp.id) : [];
          const pts = (t) => ui.taskWeight(t);
          const spPct = spT.length ? Math.round((spT.filter((t) => t.status === 'done').reduce((a, t) => a + pts(t), 0) / spT.reduce((a, t) => a + pts(t), 0)) * 100) : 0;
          const lateT = ts.filter(late).sort((a, b) => a.due.localeCompare(b.due));
          const g = p.goalId ? store.get('goals', p.goalId) : null;
          const people = Array.from(new Set(ts.filter(open).map((t) => t.assignee).filter(Boolean)));
          const done = ts.filter((t) => t.status === 'done').length;
          return head(e(p.name), `${e(ui.tr(`Owned by ${ui.personName(p.owner)}${p.due ? ', target ' + ui.fmtDate(p.due) : ''}.`, `담당 ${ui.personName(p.owner)}${p.due ? ' · 목표일 ' + ui.fmtDate(p.due) : ''}.`))} <a href="#projects/${e(p.id)}">${e(ui.tr('Open the board', '보드 열기'))}</a>`) + picker + `
            <div class="kpis figs">
              <div class="kpi"><div class="v">${ts.length ? Math.round((done / ts.length) * 100) : 0}%</div><div class="l">${e(ui.tr(`Tasks done (${done} of ${ts.length})`, `완료한 작업 (${ts.length}개 중 ${done}개)`))}</div></div>
              <div class="kpi ${lateT.length ? 'bad' : ''}"><div class="v">${lateT.length}</div><div class="l">Late tasks</div></div>
              ${ui.sprints ? `<div class="kpi"><div class="v">${sp ? spPct + '%' : '–'}</div><div class="l">${sp ? e(sp.name) + ', ' + Math.max(0, ui.daysBetween(T, sp.end)) + ' days left' : 'No sprint running'}</div></div>` : `<div class="kpi"><div class="v">${ts.filter(open).length}</div><div class="l">Open tasks</div></div>`}
              <div class="kpi"><div class="v">${people.length}</div><div class="l">People with open work</div></div>
            </div>
            <div class="home-grid"><div class="stack">
              <div class="card"><div class="card-head"><h2>${e(ui.tr('Company goal it feeds', '기여하는 회사 목표'))}</h2></div>${g ? goalRow(g) + `<div class="small muted" style="margin-top:6px">${(g.krs || []).map((k) => e(k.title) + ' ' + (G ? G.krPct(k) : 0) + '%').join(' · ')}</div>` : `<div class="empty">${e(ui.tr('Not feeding a company goal yet.', '아직 회사 목표와 연결되지 않았습니다.'))} <a href="#projects/${e(p.id)}">${e(ui.tr('Open the project', '프로젝트 열기'))}</a></div>`}</div>
              ${lateT.length ? `<div class="card"><div class="card-head"><h2>Late</h2></div><div class="tasklist">${lateT.map((t) => ui.taskRow(t, { noProject: true })).join('')}</div></div>` : ''}
              ${sp ? `<div class="card"><div class="card-head"><h2>${e(sp.name)}</h2><span class="small muted">${e(sp.goal || '')}</span></div><div class="tasklist">${spT.filter(open).map((t) => ui.taskRow(t, { noProject: true, status: true })).join('') || '<div class="empty">Everything in this sprint is done.</div>'}</div></div>` : ''}
            </div><div class="stack">
              <div class="card"><div class="card-head"><h2>Who is on it</h2></div>${people.length ? people.map((pid) => { const n = ts.filter((t) => open(t) && t.assignee === pid).length; return `<a class="prow" href="#tasks/${e(pid)}"><span class="row" style="flex-wrap:nowrap">${ui.avatar(pid)}<b>${e(ui.personName(pid, true))}</b></span><span class="small muted">${n} open</span><span class="small ${ts.some((t) => late(t) && t.assignee === pid) ? 'tone-bad' : 'muted'}" style="text-align:right">${ts.filter((t) => late(t) && t.assignee === pid).length} late</span></a>`; }).join('') : '<div class="empty">Nobody has open work here.</div>'}</div>
              ${p.description ? `<div class="card"><div class="card-head"><h2>Definition of done</h2></div><div class="small">${ui.md(p.description)}</div></div>` : ''}
              <div class="card"><div class="card-head"><h2>Recent activity</h2><a class="btn sm ghost" href="#activity/project/${e(p.id)}">All</a></div><div data-feed="${e(p.id)}"></div></div>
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
          return head('Team', `${ctx.people.length} people · <b>${tasks.filter(open).length}</b> open tasks${tasks.filter(late).length ? ` · <span class="bad">${tasks.filter(late).length} late</span>` : ''}`) + `
            <div class="card" style="padding:0;overflow:hidden"><div class="tm tm-h"><span>Person</span><span>Workload</span><span>Objectives owned, ${e(qi ? qi.label : '')}</span><span>Roles</span></div>${rows.join('')}</div>`;
        }

        // ------------------------------------------------ Company
        function companyLens() {
          const accounts = store.list('crm_accounts');
          const trading = accounts.filter((a) => a.stage === 'trading' || a.stage === 'growing').length;
          const pipeline = accounts.filter((a) => a.pipeline && !['trading', 'growing', 'lost'].includes(a.stage)).length;
          const avg = tops.length ? Math.round(tops.reduce((a, g) => a + gp(g), 0) / tops.length) : 0;
          const behind = G ? goals.filter((g) => ['risk', 'off'].includes(G.health(g).key)).length : 0;
          const actP = store.list('projects').filter((p) => p.status !== 'done'); const fed = actP.filter((p) => p.goalId && goals.some((g) => g.id === p.goalId)).length;
          const projects = store.list('projects').filter((p) => p.status === 'active');
          const lateAll = tasks.filter(late).length;
          const kidsOf = (g) => goals.filter((x) => x.parentId === g.id);
          return head('Company', ui.tr(`${tops.length} company goal${tops.length === 1 ? '' : 's'} · ${lateAll} late task${lateAll === 1 ? '' : 's'} company-wide`, `회사 목표 ${tops.length}개 · 전사 지연 작업 ${lateAll}개`)) + `
            <div class="kpis figs">
              <a class="kpi" href="#goals"><div class="v">${avg}%</div><div class="l">${e(ui.tr('Company goals, average', '회사 목표 평균'))}</div></a>
              <a class="kpi ${behind ? 'bad' : ''}" href="#goals"><div class="v">${behind}</div><div class="l">${e(ui.tr('Goals behind pace', '속도가 뒤처진 목표'))}</div></a>
              <a class="kpi" href="#goals"><div class="v">${fed}<span class="muted" style="font-size:18px;font-weight:500"> / ${actP.length}</span></div><div class="l">${e(ui.tr('Projects feeding a goal', '목표에 기여하는 프로젝트'))}</div></a>
              ${accounts.length ? `<a class="kpi" href="#crm"><div class="v">${trading}<span class="muted" style="font-size:18px;font-weight:500"> + ${pipeline}</span></div><div class="l">Clinics trading + in pipeline</div></a>` : `<a class="kpi ${lateAll ? 'bad' : ''}" href="#tasks"><div class="v">${lateAll}</div><div class="l">Late tasks, company-wide</div></a>`}
            </div>
            <div class="card" style="margin-bottom:16px"><div class="card-head"><h2>${e(ui.tr('Company goals', '회사 목표'))}</h2><a class="btn sm ghost" href="#goals">Goals</a></div>
              ${tops.length ? tops.map((g) => `<a class="cobj" href="#goals/${e(g.id)}"><div><b>${e(g.title)}</b><div class="small muted">${e(ui.personName(g.owner))}${kidsOf(g).length ? ' · ' + kidsOf(g).length + ' supporting' : ''}</div></div><div class="${hBar(g)}"><i style="width:${gp(g)}%"></i></div><div class="n">${gp(g)}%</div><div style="text-align:right">${hTag(g)}</div></a>`).join('') : `<div class="empty">${e(ui.tr('No company goals yet.', '아직 회사 목표가 없습니다.'))} <a href="#goals">Goals</a></div>`}</div>
            <div class="card" style="margin-bottom:16px"><div class="card-head"><h2>What’s happening</h2><a class="btn sm ghost" href="#activity">All activity</a></div><div data-feed=""></div></div>
            <div class="home-grid"><div class="card"><div class="card-head"><h2>Active projects</h2><a class="btn sm ghost" href="#projects">Projects</a></div>
              ${projects.length ? projects.map((p) => { const ts = tasks.filter((t) => t.projectId === p.id); const pct = ts.length ? Math.round((ts.filter((t) => t.status === 'done').length / ts.length) * 100) : 0; const lt = ts.filter(late).length; const g = p.goalId ? store.get('goals', p.goalId) : null; return `<a class="sp-row" href="#home/project/${e(p.id)}"><div><b>${e(p.name)}</b><div class="small ${g ? 'muted' : 'tone-warn'}">${g ? e(g.title) : e(ui.tr('Not feeding a goal', '목표와 연결 안 됨'))}${lt ? ` · <span class="tone-bad">${lt} late</span>` : ''}</div></div><div class="bar"><i style="width:${pct}%"></i></div><b class="small" style="text-align:right">${pct}%</b></a>`; }).join('') : '<div class="empty">No active projects.</div>'}</div>
              <div class="card"><div class="card-head"><h2>Needs a decision</h2><a class="btn sm ghost" href="#goals">Goals</a></div>
                ${(() => { const list = G ? goals.map((g) => [g, G.health(g)]).filter(([g, h]) => h.key === 'off' || h.key === 'risk' || G.checkinDue(g)) : []; return list.length ? list.map(([g, h]) => `<a class="prow" href="#goals/${e(g.id)}" style="grid-template-columns:minmax(0,1fr) auto"><span><b>${e(g.title)}</b><span class="small muted" style="display:block">${e(ui.personName(g.owner, true))}${G.checkinDue(g) ? ' · check-in due' : ''}</span></span>${h.key === 'off' || h.key === 'risk' ? hTag(g) : '<span></span>'}</a>`).join('') : '<div class="empty">Every objective is on track and checked in.</div>'; })()}</div></div></div>`;
        }
      };
      const off = ui.live(el, ['tasks', 'sprints', 'projects', 'goals', 'meetings', 'chat_messages', 'chat_channels', 'crm_accounts', 'people', 'roles_raci', 'roles_people', 'insights', 'ai_briefings', 'ai_settings', 'ai_suggestions'], draw);
      return () => { off(); if (feedOff) feedOff(); };
    },
  });
})();
