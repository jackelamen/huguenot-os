/* Huguenot OS · Projects: project list, kanban board, sprints (agile), list and overview.
   Collections: projects, sprints, tasks (shared with every module). */
(function () {
  'use strict';
  const COMPANIES = [['healthcare', 'Huguenot Healthcare'], ['equity', 'Huguenot Equity Partners'], ['both', 'Both companies']];
  const PSTATUS = [['active', 'Active', 'ok'], ['planned', 'Planned', 'info'], ['paused', 'Paused', 'warn'], ['done', 'Done', '']];
  const COLS = [['todo', 'To do'], ['doing', 'In progress'], ['review', 'Review'], ['done', 'Done']];

  function css() {
    if (document.getElementById('prj-css')) return;
    const s = document.createElement('style'); s.id = 'prj-css';
    s.textContent = `
.prj-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:18px}
.prj-card{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:20px 22px;cursor:pointer;display:flex;flex-direction:column;gap:12px;text-decoration:none;color:inherit;box-shadow:var(--lift);position:relative;overflow:hidden}
.prj-card .pdot{width:10px;height:10px;border-radius:3px;background:var(--pc,var(--line));flex:none;margin-top:5px}
.prj-card:hover{border-color:var(--line-2);box-shadow:var(--shadow)}
.prj-card h3{font-size:16px}
.prj-card .big{font-size:28px;font-weight:700;line-height:1;font-variant-numeric:tabular-nums}
.prj-card .k{font-size:12px;color:var(--muted)}
.prj-sw{width:10px;height:10px;border-radius:3px;display:inline-block;flex:none}
.board{display:grid;grid-template-columns:repeat(var(--cols),minmax(200px,1fr));gap:14px;overflow-x:auto;padding-bottom:8px;align-items:start}
.col{background:color-mix(in srgb,var(--ink) 4%,transparent);border-radius:var(--radius);padding:10px;min-height:200px;display:flex;flex-direction:column;gap:8px}
.col.over{outline:2px dashed var(--accent);outline-offset:-4px}
.col-h{display:flex;align-items:center;gap:6px;font-weight:650;font-size:12px;padding:4px 6px 6px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.col-h .n{color:var(--muted);font-weight:500;margin-left:auto;font-size:12px}
.kc{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:12px;cursor:grab;display:flex;flex-direction:column;gap:10px;box-shadow:var(--lift)}
.kc:hover{border-color:var(--line-2);box-shadow:var(--shadow)}
.kc.dragging{opacity:.45}
.kc .ft{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.kc .ft .avatar{margin-left:auto}
.pts{font-size:11px;background:var(--panel2);border:1px solid var(--line);border-radius:4px;padding:0 5px;color:var(--muted)}
.qa{display:flex;gap:6px}.qa input{min-height:34px;font-size:14px;padding:6px 8px}
.sprint{border:1px solid var(--line);border-radius:var(--radius);background:var(--panel);margin-bottom:14px}
.sprint>.h{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:12px 14px;border-bottom:1px solid var(--line)}
.sprint>.h h3{margin-right:auto}
.sprint .tasklist{padding:0 8px 6px}
.sprint .goal{padding:8px 14px 0;color:var(--muted);font-size:14px}
.prj-mem{display:flex;flex-wrap:wrap;gap:8px}
.prj-chip{display:inline-flex;align-items:center;gap:7px;padding:5px 12px 5px 6px;border:1px solid var(--line-2);border-radius:999px;cursor:pointer;font-size:13.5px;font-weight:500;user-select:none}
.prj-chip input{position:absolute;opacity:0;pointer-events:none}
.prj-chip:has(input:checked){border-color:var(--accent);background:var(--accent-soft)}
.prj-chip:has(input:focus-visible){outline:2px solid var(--sky)}
.pd-grid{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:20px;align-items:start}
.pd-goal{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:14px;align-items:center;text-decoration:none;padding:14px 16px;border-radius:var(--r-sm);background:linear-gradient(0deg,var(--panel2),var(--panel2));border:1px solid var(--line)}
.pd-goal:hover{border-color:var(--line-2)}
.pd-goal .gi{width:36px;height:36px;border-radius:10px;display:grid;place-items:center;background:var(--accent);color:#fff}
.pd-goal b.n{font-size:22px;font-weight:700;font-variant-numeric:tabular-nums}
.pd-mem{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid var(--line)}
.pd-mem:last-child{border-bottom:0}
.pd-mem small{display:block;color:var(--muted);font-size:12px}
.pd-sub{display:grid;grid-template-columns:minmax(0,1fr) 110px 40px;gap:12px;align-items:center;padding:9px 0;border-bottom:1px solid var(--line);text-decoration:none}
.pd-sub:last-child{border-bottom:0}
.pd-h{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:10px}
.prj-card .parent{font-size:12px;color:var(--muted);display:flex;gap:6px;align-items:center}
@media(max-width:1000px){.pd-grid{grid-template-columns:minmax(0,1fr)}}
.statbar{display:flex;height:10px;border-radius:5px;overflow:hidden;background:var(--panel2);border:1px solid var(--line)}
.statbar i{display:block;height:100%}
`;
    document.head.appendChild(s);
  }

  /** Every project below this one (sub-projects, their sub-projects...). */
  function descendants(store, id) {
    const out = new Set(); if (!id) return out; const all = store.list('projects'); let grew = true;
    while (grew) { grew = false; all.forEach((x) => { if (x.parentId && (x.parentId === id || out.has(x.parentId)) && !out.has(x.id)) { out.add(x.id); grew = true; } }); }
    return out;
  }
  const team = (p) => [p.owner].concat((p.members || []).filter((m) => m !== p.owner)).filter(Boolean);
  window.HHOS_PROJECTS = { descendants: (id) => descendants(HHOS.store, id), team };

  // Sprints are optional (config.sprints). Off: every view sees no sprints and boards show all tasks.
  const sprintList = (store) => (HHOS.ui.sprints ? store.list('sprints') : []);

  function projectModal(ctx, p) {
    const { ui, store } = ctx; const e = ui.esc;
    p = p || { status: 'active', company: 'healthcare', owner: ctx.me, start: ui.today(), color: ['#2f6fb0', '#2f8a5f', '#a8781c', '#b5473a', '#6f4fa0', '#12808a', '#b0476f'][store.list('projects').length % 7] };
    ui.modal({
      title: p.id ? 'Edit project' : 'New project', wide: true,
      body: `<div class="form">
        <div class="field full"><label>Project name</label><input name="name" required value="${e(p.name || '')}"></div>
        <div class="field"><label>Owner</label><select name="owner">${ui.personOptions(p.owner)}</select></div>
        <div class="field"><label>Target date</label><input type="date" name="due" value="${e(p.due || '')}"></div>
        <div class="field full"><label>Members</label><div class="prj-mem">${ctx.people.map((x) => `<label class="prj-chip"><input type="checkbox" data-mem value="${e(x.id)}"${(p.members || []).includes(x.id) ? ' checked' : ''}>${ui.avatar(x.id)}<span>${e(ui.personName(x.id, true))}</span></label>`).join('')}</div></div>
        <div class="field full"><label>Feeds company goal</label><select name="goalId"><option value="">None yet</option>${store.list('goals').filter((g) => g.id === p.goalId || !window.HHOS_GOALS || !window.HHOS_GOALS.isPast(g)).map((g) => `<option value="${e(g.id)}"${g.id === p.goalId ? ' selected' : ''}>${e(g.title)}</option>`).join('')}</select></div>
        <div class="field full"><label>What done looks like <span class="muted" style="font-weight:400">(optional)</span></label><textarea name="description" style="min-height:64px">${e(p.description || '')}</textarea></div>
        <details class="more"${p.id ? ' open' : ''}><summary>More options <span class="muted">part of, company, status, dates, color</span></summary><div class="form">
        <div class="field"><label>Part of</label><select name="parentId"><option value="">Nothing: a top-level project</option>${store.list('projects').filter((x) => x.id !== p.id && !descendants(store, p.id).has(x.id) && x.status !== 'done').map((x) => `<option value="${e(x.id)}"${x.id === p.parentId ? ' selected' : ''}>${e(x.name)}</option>`).join('')}</select></div>
        ${HHOS.teams.list().length ? `<div class="field"><label>Team</label><select name="teamId">${HHOS.teams.options(p.teamId)}</select></div>` : ''}
        <div class="field"><label>Company</label><select name="company">${COMPANIES.map(([v, l]) => `<option value="${v}"${p.company === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><label>Status</label><select name="status">${PSTATUS.map(([v, l]) => `<option value="${v}"${p.status === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><label>Start</label><input type="date" name="start" value="${e(p.start || '')}"></div>
        <div class="field"><label>Color</label><input type="color" name="color" value="${e(p.color || '#2445d4')}" style="min-height:40px;padding:2px"></div>
        ${ui.sprints ? `<div class="field"><label>Sprint length (days)</label><input type="number" name="sprintDays" min="5" max="30" value="${e(p.sprintDays || 14)}"></div>` : ''}
        </div></details>
      </div>`,
      onSave(f) {
        const d = ui.formData(f); if (!d.name) return false;
        delete d.mem;

        d.members = Array.from(f.querySelectorAll('[data-mem]:checked')).map((i) => i.value).filter((v) => v !== d.owner);
        const before = new Set(p.members || []);
        const saved = store.put('projects', Object.assign({}, p, d));
        d.members.filter((m) => !before.has(m)).forEach((m) => ui.notify(m, { type: 'edit', text: ui.tr('added you to the project “' + saved.name + '”', '“' + saved.name + '” 프로젝트 멤버로 추가했습니다'), link: { coll: 'projects', id: saved.id, href: 'projects/' + saved.id } }));
        ui.toast('Project saved'); if (!p.id) ui.go('projects/' + saved.id);
      },
      onDelete: p.id ? () => { store.list('projects').filter((x) => x.parentId === p.id).forEach((x) => store.put('projects', { id: x.id, parentId: p.parentId || '' })); store.list('tasks').filter((t) => t.projectId === p.id).forEach((t) => store.put('tasks', { id: t.id, projectId: '', sprintId: '' })); sprintList(store).filter((s) => s.projectId === p.id).forEach((s) => store.remove('sprints', s.id)); store.remove('projects', p.id); ui.go('projects'); } : null,
    });
  }

  function sprintModal(ctx, project, s) {
    const { ui, store } = ctx; const e = ui.esc;
    const n = sprintList(store).filter((x) => x.projectId === project.id).length + 1;
    const last = sprintList(store).filter((x) => x.projectId === project.id).sort((a, b) => (b.end || '').localeCompare(a.end || ''))[0];
    const start = last && last.end ? ui.addDays(last.end, 1) : ui.today();
    s = s || { projectId: project.id, name: 'Sprint ' + n, start, end: ui.addDays(start, (project.sprintDays || 14) - 1), status: 'planned' };
    ui.modal({
      title: s.id ? 'Edit sprint' : 'New sprint',
      body: `<div class="form">
        <div class="field"><label>Name</label><input name="name" required value="${e(s.name)}"></div>
        <div class="field"><label>Status</label><select name="status">${[['planned', 'Planned'], ['active', 'Active'], ['done', 'Completed']].map(([v, l]) => `<option value="${v}"${s.status === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><label>Start</label><input type="date" name="start" value="${e(s.start || '')}"></div>
        <div class="field"><label>End</label><input type="date" name="end" value="${e(s.end || '')}"></div>
        <div class="field full"><label>Sprint goal</label><input name="goal" value="${e(s.goal || '')}" placeholder="What will be true at the end of this sprint?"></div>
      </div>`,
      onSave(f) { store.put('sprints', Object.assign({}, s, ui.formData(f))); },
      onDelete: s.id ? () => { store.list('tasks').filter((t) => t.sprintId === s.id).forEach((t) => store.put('tasks', { id: t.id, sprintId: '' })); store.remove('sprints', s.id); } : null,
    });
  }

  function progress(tasks) {
    const pts = (t) => HHOS.ui.taskWeight(t);
    const total = tasks.reduce((a, t) => a + pts(t), 0); const done = tasks.filter((t) => t.status === 'done').reduce((a, t) => a + pts(t), 0);
    return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
  }

  // ------------------------------------------------------------- list of projects
  function viewList(el, ctx) {
    const { ui, store } = ctx; const e = ui.esc;
    const state = { filter: 'open', company: '' };
    const draw = () => {
      let ps = store.list('projects').slice();
      if (state.filter === 'open') ps = ps.filter((p) => p.status !== 'done');
      if (state.company) ps = ps.filter((p) => p.company === state.company || p.company === 'both');
      ps.sort((a, b) => (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1) || (a.due || '9').localeCompare(b.due || '9'));
      el.innerHTML = `<div class="page-head"><div><h1>Projects</h1><p>${ps.filter((p) => p.status === 'active').length} active · ${ps.filter((p) => p.status === 'planned').length} planned</p></div>
        <div class="seg" role="group">${[['open', ui.tr('Open', '진행 중')], ['all', ui.tr('All', '전체')]].map(([v, l]) => `<button data-pf="${v}" class="${(state.filter || 'open') === v ? 'on' : ''}">${e(l)}</button>`).join('')}</div>
        <div class="seg" role="group">${[['', ui.tr('Both companies', '두 회사')], ['healthcare', ui.tr('Healthcare', '헬스케어')], ['equity', ui.tr('Equity Partners', '에퀴티 파트너스')]].map(([v, l]) => `<button data-pc="${v}" class="${(state.company || '') === v ? 'on' : ''}">${e(l)}</button>`).join('')}</div>
        <button class="btn primary" id="np">${ui.icon('plus', 16)} New project</button></div>
        ${ps.length ? '<div class="prj-cards">' + ps.map((p) => {
          const ts = store.list('tasks').filter((t) => t.projectId === p.id);
          const pr = progress(ts); const sp = sprintList(store).find((s) => s.projectId === p.id && s.status === 'active');
          const st = PSTATUS.find((x) => x[0] === p.status) || PSTATUS[0];
          const open = ts.filter((t) => t.status !== 'done').length;
          const late = ts.filter((t) => t.status !== 'done' && t.due && t.due < ui.today()).length;
          const par = p.parentId ? store.get('projects', p.parentId) : null;
          const gl = p.goalId ? store.get('goals', p.goalId) : null;
          return `<a class="prj-card" href="#projects/${e(p.id)}" style="--pc:${e(p.color || '#2445d4')}">
            ${par ? `<div class="parent">${ui.icon('chev', 12)}${e(par.name)}</div>` : ''}
            <div class="row" style="flex-wrap:nowrap;align-items:flex-start;gap:10px"><span class="pdot"></span><h3 style="flex:1">${e(p.name)}</h3>${p.status === 'active' ? '' : `<span class="pill ${st[2]}">${st[1]}</span>`}</div>
            ${gl ? `<div class="small muted" style="display:flex;gap:6px;align-items:flex-start">${ui.icon('target', 14)}<span>${e(gl.title)}</span></div>` : ''}
            <div class="row" style="justify-content:space-between;align-items:flex-end;margin-top:auto"><div><span class="big">${open}</span> <span class="small muted">${e(ui.tr('open', '진행'))}${late ? ` · <b style="color:var(--bad)">${late} ${e(ui.tr('late', '지연'))}</b>` : ''}</span></div><span class="avs">${team(p).map((x) => ui.avatar(x)).join('')}</span></div>
            <div><div class="bar ok"><i style="width:${pr.pct}%"></i></div><div class="row small muted" style="justify-content:space-between;margin-top:6px"><span>${pr.pct}% ${e(ui.tr('done', '완료'))}</span><span>${sp ? 'Sprint: ' + e(sp.name) + ' · ' : ''}${p.due ? e(ui.tr('target ', '목표일 ')) + e(ui.fmtDate(p.due)) : ''}</span></div></div></a>`;
        }).join('') + '</div>' : '<div class="empty">No projects yet. Create one to start a board.</div>'}`;
      el.querySelector('#np').onclick = () => projectModal(ctx, null);
      el.querySelectorAll('[data-pf]').forEach((b) => (b.onclick = () => { state.filter = b.dataset.pf; draw(); }));
      el.querySelectorAll('[data-pc]').forEach((b) => (b.onclick = () => { state.company = b.dataset.pc; draw(); }));
    };
    return ui.live(el, ['projects', 'tasks', 'sprints', 'goals', 'people'], draw);
  }

  // ------------------------------------------------------------- one project
  function viewProject(el, ctx, id) {
    const { ui, store } = ctx; const e = ui.esc;
    const state = { tab: ctx.params.sub === 'sprints' && !ui.sprints ? 'board' : ctx.params.sub || 'overview', sprint: null, assignee: '' };
    let dragId = null;

    function draw() {
      const p = store.get('projects', id);
      if (!p) { el.innerHTML = '<div class="empty">Project not found. <a href="#projects">Back to projects</a></div>'; return; }
      const sprints = sprintList(store).filter((s) => s.projectId === id).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
      const active = sprints.find((s) => s.status === 'active');
      if (state.sprint === null) state.sprint = active ? active.id : 'all';
      const all = store.list('tasks').filter((t) => t.projectId === id);
      const st = PSTATUS.find((x) => x[0] === p.status) || PSTATUS[0];
      el.innerHTML = `<div class="page-head"><div>${(() => { const gl = p.goalId ? store.get('goals', p.goalId) : null; return `<nav class="crumbs" aria-label="Where this sits">${gl ? `<a href="#goals">Goals</a><span>/</span><a href="#goals/${e(gl.id)}" title="The objective this project drives">${e(gl.title)}</a><span>/</span>` : ''}<a href="#projects">Projects</a><span>/</span>${(() => { const chain = []; let up = p.parentId ? store.get('projects', p.parentId) : null; while (up && chain.length < 4) { chain.unshift(up); up = up.parentId ? store.get('projects', up.parentId) : null; } return chain.map((x) => `<a href="#projects/${e(x.id)}">${e(x.name)}</a><span>/</span>`).join(''); })()}</nav>`; })()}<h1 class="row"><span class="prj-sw" style="background:${e(p.color || '#2445d4')};width:14px;height:14px"></span>${e(p.name)}</h1>
        <p class="pd-h small"><span class="pill ${st[2]}">${st[1]}</span><span class="avs" title="${e(team(p).map((x) => ui.personName(x, true)).join(', '))}">${team(p).map((x) => ui.avatar(x)).join('')}</span><span class="muted">${e(ui.personName(p.owner, true))}${(p.members || []).length ? e(ui.tr(' + ' + (p.members || []).length + ' member' + ((p.members || []).length === 1 ? '' : 's'), ' 외 ' + (p.members || []).length + '명')) : ''}${p.due ? ' · ' + e(ui.tr('target ', '목표일 ')) + e(ui.fmtDate(p.due)) : ''}</span></p></div>
        <button class="btn" id="ep">Edit project</button><button class="btn primary" id="nt">${ui.icon('plus', 16)} Add task</button></div>
        <div class="tabs">${[['overview', 'Dashboard'], ['board', 'Board'], ['sprints', 'Sprints & backlog'], ['list', 'List']].filter(([v]) => v !== 'sprints' || ui.sprints).map(([v, l]) => `<button data-tab="${v}" class="${state.tab === v ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div id="pb"></div>`;
      el.querySelector('#ep').onclick = () => projectModal(ctx, p);
      el.querySelector('#nt').onclick = () => ui.taskModal(null, { projectId: id, sprintId: state.sprint && state.sprint !== 'all' ? state.sprint : '' });
      el.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { state.tab = b.dataset.tab; history.replaceState(null, '', '#projects/' + id + '/' + state.tab); draw(); }));
      const pb = el.querySelector('#pb');
      if (state.tab === 'board') board(pb, p, sprints, all);
      else if (state.tab === 'sprints') sprintsView(pb, p, sprints, all);
      else if (state.tab === 'list') listView(pb, all);
      else overview(pb, p, all, sprints);
    }

    function board(pb, p, sprints, all) {
      let tasks = state.sprint === 'all' ? all : all.filter((t) => t.sprintId === state.sprint);
      if (state.assignee) tasks = tasks.filter((t) => t.assignee === state.assignee);
      const cols = state.sprint === 'all' ? [['backlog', 'Backlog']].concat(COLS) : COLS;
      const sp = sprints.find((s) => s.id === state.sprint);
      const pr = progress(tasks);
      pb.innerHTML = `<div class="row" style="margin-bottom:12px">
        ${ui.sprints ? '' : '<!--'}<select id="ss" style="width:auto">${sprints.filter((s) => s.status !== 'done').map((s) => `<option value="${e(s.id)}"${s.id === state.sprint ? ' selected' : ''}>${e(s.name)}${s.status === 'active' ? ' (active)' : ''}</option>`).join('')}<option value="all"${state.sprint === 'all' ? ' selected' : ''}>All tasks</option></select>${ui.sprints ? '' : '-->'}
        <div class="avf" role="group" aria-label="${e(ui.tr('Assignee', '담당자'))}"><button data-sa="" class="txt ${state.assignee ? '' : 'on'}">${e(ui.tr('Everyone', '전체'))}</button>${ctx.people.filter((x) => all.some((t) => t.assignee === x.id)).map((x) => `<button data-sa="${e(x.id)}" class="${state.assignee === x.id ? 'on' : ''}" title="${e(x.name)}" aria-label="${e(x.name)}">${ui.avatar(x.id)}</button>`).join('')}</div>
        ${sp ? `<span class="small muted">${e(ui.fmtDate(sp.start))} to ${e(ui.fmtDate(sp.end))} · ${Math.max(0, ui.daysBetween(ui.today(), sp.end))} days left · ${pr.done}/${pr.total} ${ui.points ? 'pts' : 'tasks done'}</span><div class="bar ok" style="width:140px"><i style="width:${pr.pct}%"></i></div>` : ''}
        ${sp && sp.goal ? `<span class="small" style="flex-basis:100%"><b>Sprint goal:</b> ${e(sp.goal)}</span>` : ''}</div>
        <div class="board" style="--cols:${cols.length}">${cols.map(([s, l]) => {
          const ts = tasks.filter((t) => (t.status || 'todo') === s).sort((a, b) => (a.order || 0) - (b.order || 0));
          return `<div class="col" data-col="${s}"><div class="col-h"><span>${e(l)}</span><span class="n">${ts.length}</span></div>
            ${ts.map((t) => `<div class="kc" draggable="true" data-id="${e(t.id)}"><div>${e(t.title)}</div><div class="ft"><span class="prio ${e(t.priority || 'low')}"></span>${ui.points && t.points != null && t.points !== '' ? `<span class="pts">${e(t.points)} pt</span>` : ''}${ui.dueHtml(t)}${(t.comments || []).length ? `<span class="due">💬 ${(t.comments || []).length}</span>` : ''}${window.HHOS_FILES ? window.HHOS_FILES.badge(t.id) : ''}${ui.avatar(t.assignee)}</div></div>`).join('')}
            ${s === 'todo' || s === 'backlog' ? `<form class="qa" data-qa="${s}"><input placeholder="+ Add a task" aria-label="Quick add task"></form>` : ''}</div>`;
        }).join('')}</div>`;
      const ssel = pb.querySelector('#ss'); if (ssel) ssel.onchange = (ev) => { state.sprint = ev.target.value; draw(); };
      pb.querySelectorAll('[data-sa]').forEach((b) => (b.onclick = () => { state.assignee = b.dataset.sa; draw(); }));
      pb.querySelectorAll('.kc').forEach((c) => {
        c.onclick = () => ui.taskModal(store.get('tasks', c.dataset.id));
        c.ondragstart = (ev) => { dragId = c.dataset.id; c.classList.add('dragging'); ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', dragId); };
        c.ondragend = () => c.classList.remove('dragging');
      });
      pb.querySelectorAll('.col').forEach((col) => {
        col.ondragover = (ev) => { ev.preventDefault(); col.classList.add('over'); };
        col.ondragleave = () => col.classList.remove('over');
        col.ondrop = (ev) => {
          ev.preventDefault(); col.classList.remove('over');
          const tid = ev.dataTransfer.getData('text/plain') || dragId; const t = store.get('tasks', tid); if (!t) return;
          const s = col.dataset.col; const cards = Array.from(col.querySelectorAll('.kc')).filter((k) => k.dataset.id !== tid);
          const after = cards.find((k) => ev.clientY < k.getBoundingClientRect().top + k.offsetHeight / 2);
          const orderOf = (k) => (store.get('tasks', k.dataset.id) || {}).order || 0;
          let order;
          if (after) { const i = cards.indexOf(after); const prev = cards[i - 1]; order = prev ? (orderOf(prev) + orderOf(after)) / 2 : orderOf(after) - 1; } else order = cards.length ? orderOf(cards[cards.length - 1]) + 1 : 0;
          const patch = { id: tid, status: s, order };
          if (s === 'done' && t.status !== 'done') patch.doneAt = new Date().toISOString();
          store.put('tasks', patch);
        };
      });
      pb.querySelectorAll('[data-qa]').forEach((f) => (f.onsubmit = (ev) => {
        ev.preventDefault(); const v = f.querySelector('input').value.trim(); if (!v) return;
        ui.addTask({ title: v, projectId: id, status: f.dataset.qa, sprintId: state.sprint !== 'all' ? state.sprint : '', assignee: '' });
        setTimeout(() => { const i = el.querySelector(`[data-qa="${f.dataset.qa}"] input`); if (i) i.focus(); }, 30);
      }));
    }

    function sprintsView(pb, p, sprints, all) {
      const backlog = all.filter((t) => !t.sprintId && t.status !== 'done');
      const opts = (cur) => `<option value="">Backlog</option>` + sprints.filter((s) => s.status !== 'done').map((s) => `<option value="${e(s.id)}"${s.id === cur ? ' selected' : ''}>${e(s.name)}</option>`).join('');
      const block = (s) => {
        const ts = all.filter((t) => t.sprintId === s.id); const pr = progress(ts);
        const label = s.status === 'active' ? '<span class="pill warn">Active</span>' : s.status === 'done' ? '<span class="pill ok">Completed</span>' : '<span class="pill info">Planned</span>';
        return `<div class="sprint"><div class="h"><h3>${e(s.name)}</h3>${label}<span class="small muted">${e(ui.fmtDate(s.start))} to ${e(ui.fmtDate(s.end))} · ${pr.done}/${pr.total} ${ui.points ? 'pts' : 'tasks done'}</span>
          ${s.status === 'planned' ? `<button class="btn sm" data-start="${e(s.id)}">Start sprint</button>` : ''}${s.status === 'active' ? `<button class="btn sm primary" data-complete="${e(s.id)}">Complete sprint</button>` : ''}<button class="btn sm ghost" data-edit="${e(s.id)}">Edit</button></div>
          ${s.goal ? `<div class="goal">Goal: ${e(s.goal)}</div>` : ''}
          <div class="tasklist">${ts.length ? ts.map((t) => moveRow(t)).join('') : '<div class="muted small" style="padding:12px 6px">No tasks. Move some in from the backlog.</div>'}</div></div>`;
      };
      const moveRow = (t) => `<div class="row" style="border-bottom:1px solid var(--line)"><div style="flex:1">${ui.taskRow(t, { noProject: true, status: true })}</div><select data-move="${e(t.id)}" style="width:auto;min-height:32px;font-size:13px" aria-label="Move to sprint">${opts(t.sprintId)}</select></div>`;
      const shown = sprints.filter((s) => s.status !== 'done');
      const done = sprints.filter((s) => s.status === 'done');
      pb.innerHTML = `<div class="row" style="margin-bottom:12px"><span class="muted small" style="margin-right:auto">Plan sprints of ${e(p.sprintDays || 14)} days. Only one sprint runs at a time; unfinished work returns to the backlog when you complete it.</span><button class="btn" id="nsp">${ui.icon('plus', 16)} New sprint</button></div>
        ${shown.map(block).join('')}
        <div class="sprint"><div class="h"><h3>Backlog</h3><span class="small muted">${backlog.length} tasks</span></div><div class="tasklist">${backlog.length ? backlog.map(moveRow).join('') : '<div class="muted small" style="padding:12px 6px">Backlog is empty.</div>'}</div>
          <form class="qa" id="bqa" style="padding:8px 14px 12px"><input placeholder="+ Add to backlog"></form></div>
        ${done.length ? `<details><summary class="muted" style="cursor:pointer;margin:8px 0">Completed sprints (${done.length})</summary>${done.slice().reverse().map(block).join('')}</details>` : ''}`;
      ui.bindTaskRows(pb);
      pb.querySelector('#nsp').onclick = () => sprintModal(ctx, p, null);
      pb.querySelector('#bqa').onsubmit = (ev) => { ev.preventDefault(); const v = ev.target.querySelector('input').value.trim(); if (v) ui.addTask({ title: v, projectId: id, status: 'backlog', sprintId: '', assignee: '' }); };
      pb.querySelectorAll('[data-move]').forEach((s) => (s.onchange = () => { const t = store.get('tasks', s.dataset.move); store.put('tasks', { id: t.id, sprintId: s.value, status: s.value && t.status === 'backlog' ? 'todo' : !s.value && t.status === 'todo' ? 'backlog' : t.status }); }));
      pb.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => sprintModal(ctx, p, store.get('sprints', b.dataset.edit))));
      pb.querySelectorAll('[data-start]').forEach((b) => (b.onclick = () => {
        if (sprints.some((s) => s.status === 'active')) return ui.toast('Complete the active sprint first', 'bad');
        store.put('sprints', { id: b.dataset.start, status: 'active', start: ui.today(), end: ui.addDays(ui.today(), (p.sprintDays || 14) - 1) });
        state.sprint = b.dataset.start; ui.toast('Sprint started');
      }));
      pb.querySelectorAll('[data-complete]').forEach((b) => ui.confirmBtn(b, () => {
        const sid = b.dataset.complete; const next = sprints.find((s) => s.status === 'planned');
        const open = all.filter((t) => t.sprintId === sid && t.status !== 'done');
        open.forEach((t) => store.put('tasks', { id: t.id, sprintId: next ? next.id : '', status: next ? t.status : 'backlog' }));
        const ts = all.filter((t) => t.sprintId === sid); const pr = progress(ts.filter((t) => t.status === 'done'));
        store.put('sprints', { id: sid, status: 'done', completedAt: ui.today(), velocity: pr.done });
        state.sprint = null;
        ui.toast('Sprint completed. ' + open.length + ' unfinished task' + (open.length === 1 ? '' : 's') + ' moved to ' + (next ? next.name : 'the backlog') + '.');
      }, 'Click again: complete sprint'));
    }

    function listView(pb, all) {
      const rows = all.slice().sort((a, b) => (a.status === 'done') - (b.status === 'done') || (a.due || '9').localeCompare(b.due || '9'));
      pb.innerHTML = rows.length ? `<div class="card scroll" style="padding:0"><table class="tbl"><thead><tr><th>Task</th><th>Status</th><th>Assignee</th><th>Due</th><th>Sprint</th>${ui.points ? '<th class="num">Points</th>' : ''}</tr></thead><tbody>${rows.map((t) => { const s = store.get('sprints', t.sprintId); return `<tr class="click" data-open="${e(t.id)}"><td><span class="prio ${e(t.priority || 'low')}" style="display:inline-block;margin-right:6px"></span>${e(t.title)}</td><td>${ui.statusPill(t.status)}</td><td><span class="row" style="flex-wrap:nowrap">${ui.avatar(t.assignee)} ${e(ui.personName(t.assignee, true))}</span></td><td>${ui.dueHtml(t)}</td><td class="small muted">${e(s ? s.name : 'Backlog')}</td>${ui.points ? `<td class="num">${e(t.points == null ? '' : t.points)}</td>` : ''}</tr>`; }).join('')}</tbody></table></div>` : '<div class="empty">No tasks in this project yet.</div>';
      pb.querySelectorAll('[data-open]').forEach((r) => (r.onclick = () => ui.taskModal(store.get('tasks', r.dataset.open))));
    }

    // Dashboard: is this project on course, who is on it, and which company goal it feeds. Sub-project work rolls up.
    let feedOff = null;
    function overview(pb, p, own, sprints) {
      const T = ui.today(); const G = window.HHOS_GOALS;
      const sub = Array.from(descendants(store, p.id)).map((x) => store.get('projects', x)).filter(Boolean);
      const ids = new Set([p.id].concat(sub.map((x) => x.id)));
      const all = store.list('tasks').filter((t) => ids.has(t.projectId));
      const open = all.filter((t) => t.status !== 'done');
      const late = open.filter((t) => t.due && t.due < T).sort((a, b) => a.due.localeCompare(b.due));
      const week = open.filter((t) => t.due && t.due >= T && t.due <= ui.addDays(T, 7)).sort((a, b) => a.due.localeCompare(b.due));
      const pr = progress(all);
      const left = p.due ? ui.daysBetween(T, p.due) : null;
      const g = p.goalId ? store.get('goals', p.goalId) : null;
      const gp = g && G ? G.goalPct(g) : 0;
      const ppl = team(p);
      const by = ui.STATUSES.map(([st, l]) => [l, all.filter((t) => t.status === st).length, st]);
      const colors = { backlog: 'var(--line-2)', todo: 'var(--sky)', doing: 'var(--warn)', review: 'var(--violet)', done: 'var(--ok)' };
      const fig = (n, l, cls) => `<div><span class="fig-n"${cls ? ` style="color:var(--${cls})"` : ''}>${n}</span><span class="fig-l">${l}</span></div>`;
      const subOf = (x) => { const ts = store.list('tasks').filter((t) => t.projectId === x.id); return progress(ts).pct; };
      pb.innerHTML = `<div class="figs">${fig(pr.pct + '%', ui.tr('Done', '완료율'))}${fig(open.length, ui.tr('Open tasks', '진행 중인 작업'))}${fig(late.length, ui.tr('Late', '지연'), late.length ? 'bad' : '')}${fig(week.length, ui.tr('Due in 7 days', '7일 안에 마감'))}${fig(left == null ? '–' : left < 0 ? Math.abs(left) : left, left == null ? ui.tr('No target date', '목표일 없음') : left < 0 ? ui.tr('Days past target', '목표일 지남(일)') : ui.tr('Days to target', '목표일까지(일)'), left != null && left < 0 ? 'bad' : '')}</div>
        <div class="pd-grid"><div class="stack">
          <div class="card"><div class="card-head"><h2>${ui.tr('Feeds company goal', '이 프로젝트가 기여하는 회사 목표')}</h2></div>
            ${g ? `<a class="pd-goal" href="#goals/${e(g.id)}"><span class="gi">${ui.icon('target', 18)}</span><span><b style="display:block">${e(g.title)}</b><span class="small muted">${e(ui.tr('Every task finished here counts toward it.', '여기서 끝낸 작업은 모두 이 목표에 반영됩니다.'))}</span></span><b class="n">${gp}%</b></a>`
              : `<div class="empty">${e(ui.tr('Not linked to a company goal yet.', '아직 회사 목표와 연결되지 않았습니다.'))} ${ui.canEdit(p, 'projects') ? `<a href="#" data-edit-goal>${e(ui.tr('Choose the goal it feeds', '목표 선택하기'))}</a>` : ''}</div>`}</div>
          <div class="card"><div class="card-head"><h2>${late.length ? ui.tr('Late and due this week', '지연 및 이번 주 마감') : ui.tr('Due this week', '이번 주 마감')}</h2><span class="small muted">${all.length} ${e(ui.tr('tasks in total', '개 작업'))}</span></div>
            ${late.length + week.length ? `<div class="tasklist">${late.concat(week).slice(0, 10).map((t) => ui.taskRow(t, { noProject: !sub.length })).join('')}</div>` : `<div class="empty">${e(ui.tr('Nothing late and nothing due in the next 7 days.', '지연된 작업도, 7일 안에 마감인 작업도 없습니다.'))}</div>`}
            ${all.length ? `<div class="statbar" style="margin-top:16px">${by.map(([l, n, st]) => (n ? `<i title="${e(l)}: ${n}" style="width:${(n / all.length) * 100}%;background:${colors[st]}"></i>` : '')).join('')}</div>
              <div class="row small" style="margin-top:8px;gap:14px">${by.filter(([, n]) => n).map(([l, n, st]) => `<span class="row" style="gap:5px"><span class="prj-sw" style="background:${colors[st]}"></span>${e(l)} <b>${n}</b></span>`).join('')}</div>` : ''}</div>
          <div class="card"><div class="card-head"><h2>${ui.tr('Recent activity', '최근 활동')}</h2></div><div data-pfeed></div></div>
        </div><div class="stack">
          <div class="card"><div class="card-head"><h2>${ui.tr('People', '사람')}</h2>${ui.canEdit(p, 'projects') ? `<button class="btn sm ghost" data-edit-mem>${ui.tr('Edit members', '멤버 편집')}</button>` : ''}</div>
            ${ppl.map((id) => { const n = open.filter((t) => t.assignee === id).length; const l = late.filter((t) => t.assignee === id).length; return `<div class="pd-mem">${ui.avatar(id, 'lg')}<span><b>${e(ui.personName(id))}</b><small>${id === p.owner ? e(ui.tr('Owner', '담당자')) : e(ui.tr('Member', '멤버'))}</small></span><span class="small">${n} ${e(ui.tr('open', '진행'))}${l ? ` · <b style="color:var(--bad)">${l} ${e(ui.tr('late', '지연'))}</b>` : ''}</span></div>`; }).join('')}
            ${(() => { const others = Array.from(new Set(open.map((t) => t.assignee).filter((a) => a && !ppl.includes(a)))); return others.length ? `<div class="small muted" style="margin-top:10px">${e(ui.tr('Also has tasks here:', '이 프로젝트에 작업이 있는 다른 사람:'))} ${others.map((x) => e(ui.personName(x, true))).join(', ')}</div>` : ''; })()}</div>
          ${sub.length ? `<div class="card"><div class="card-head"><h2>${ui.tr('Sub-projects', '하위 프로젝트')}</h2></div>${sub.map((x) => `<a class="pd-sub" href="#projects/${e(x.id)}"><span class="row" style="flex-wrap:nowrap"><span class="prj-sw" style="background:${e(x.color || '#2445d4')}"></span><b style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${e(x.name)}</b></span><div class="bar ok"><i style="width:${subOf(x)}%"></i></div><b class="small" style="text-align:right">${subOf(x)}%</b></a>`).join('')}</div>` : ''}
          <div class="card"><div class="card-head"><h2>${ui.tr('About', '소개')}</h2></div><div>${p.description ? ui.md(p.description) : `<span class="muted">${e(ui.tr('No description yet.', '아직 설명이 없습니다.'))}</span>`}</div>
            <div class="small muted" style="margin-top:12px">${e((COMPANIES.find((c) => c[0] === p.company) || ['', ''])[1])}${p.start ? ' · ' + e(ui.tr('started ', '시작 ')) + e(ui.fmtDate(p.start)) : ''}</div></div>
        </div></div>`;
      ui.bindTaskRows(pb);
      const eg = pb.querySelector('[data-edit-goal]'); if (eg) eg.onclick = (ev) => { ev.preventDefault(); projectModal(ctx, p); };
      const em = pb.querySelector('[data-edit-mem]'); if (em) em.onclick = () => projectModal(ctx, p);
      if (feedOff) { feedOff(); feedOff = null; }
      const fe = pb.querySelector('[data-pfeed]'); if (fe) feedOff = ui.activityFeed(fe, { project: p.id, limit: 8 });
    }

    return ctx.ui.live(el, ['projects', 'sprints', 'tasks', 'people'], draw);
  }

  HHOS.register({
    id: 'projects', label: 'Projects', group: 'Work', order: 20, icon: 'board',
    mount(el, ctx) {
      css();
      if (ctx.params.id) return viewProject(el, ctx, ctx.params.id);
      return viewList(el, ctx);
    },
    sample({ today, addDays }) {
      const T = today(); const d = (n) => addDays(T, n);
      const projects = [
        { id: 'prj_brand', teamId: 'team_mkt', goalId: 'g4', members: ['gscho', 'cspark'], name: 'Brand identity & business cards', key: 'BRD', owner: 'jack', company: 'both', status: 'active', color: '#2f6fb0', start: d(-14), due: d(10), sprintDays: 14, description: 'Business cards are priority 1 (strategy brief, section 15).\n\n- Logo, colours and type for Huguenot Healthcare and Equity Partners\n- Business cards for all four members\n- Shared document templates\n\n**Done when** cards are printed and the brand sheet is approved by the CEO.' },
        { id: 'prj_web', teamId: 'team_mkt', goalId: 'g4', parentId: 'prj_brand', members: ['jwsong'], name: 'huguenot.co.kr website', key: 'WEB', owner: 'jack', company: 'healthcare', status: 'active', color: '#12808a', start: d(-3), due: d(45), sprintDays: 14, description: 'Official site on the purchased domain huguenot.co.kr (bought through viaweb.co.kr). Show licensed business and verified capabilities only; no client names, supply terms or competitor information.' },
        { id: 'prj_ops', teamId: 'team_ops', goalId: 'g2', members: ['gscho', 'cspark'], name: 'Wholesale operations setup', key: 'OPS', owner: 'jwsong', company: 'healthcare', status: 'active', color: '#2f8a5f', start: d(-20), due: d(60), sprintDays: 14, description: 'Order → purchase → inbound → outbound → delivery → collection → settlement workflow, ready before Sunkyung Lee joins (late Jan or Feb 2027). SIMS stays the system of record; no double entry.' },
        { id: 'prj_onb', teamId: 'team_exec', goalId: 'g2', members: ['jwsong', 'jack'], name: 'Onboard Changsoo Park & Sunkyung Lee', key: 'ONB', owner: 'gscho', company: 'healthcare', status: 'active', color: '#a8781c', start: d(-5), due: d(70), sprintDays: 14, description: 'Changsoo Park joins 9 Dec 2026. Sunkyung Lee joins late Jan or Feb 2027. Accounts, keys, SOPs, handover.' },
        { id: 'prj_miso', teamId: 'team_sales', goalId: 'g1', name: 'Misomall listing (Q2 2027)', key: 'MIS', owner: 'gscho', company: 'healthcare', status: 'planned', color: '#6f4fa0', start: d(60), due: d(170), sprintDays: 14, description: 'Not yet listed. Review listing terms, product range, profitability and order/delivery/returns flow before committing.' },
        { id: 'prj_dx', teamId: 'team_sales', goalId: 'g3', members: ['cspark'], name: 'Clinic digital check-up kit', key: 'DX', owner: 'jwsong', company: 'equity', status: 'planned', color: '#b0476f', start: d(20), due: d(90), sprintDays: 14, description: '100-point digital check-up (Naver Place 30, website 25, search 15, brand 10, booking 10, content 10) as an Equity Partners service. Never offered in exchange for supply deals.' },
      ];
      const sprints = [
        { id: 'sp_brd1', projectId: 'prj_brand', name: 'Sprint 1', start: d(-14), end: d(-1), status: 'done', goal: 'Logo direction approved', velocity: 8 },
        { id: 'sp_brd2', projectId: 'prj_brand', name: 'Sprint 2', start: d(0), end: d(13), status: 'active', goal: 'Business cards sent to print' },
        { id: 'sp_web1', projectId: 'prj_web', name: 'Sprint 1', start: d(-3), end: d(10), status: 'active', goal: 'Sitemap and homepage design approved' },
        { id: 'sp_web2', projectId: 'prj_web', name: 'Sprint 2', start: d(11), end: d(24), status: 'planned', goal: 'Build and publish v1' },
        { id: 'sp_ops1', projectId: 'prj_ops', name: 'Sprint 3', start: d(-6), end: d(7), status: 'active', goal: 'Order-to-delivery SOP drafted and tested with Wonjin warehouse' },
        { id: 'sp_onb1', projectId: 'prj_onb', name: 'Sprint 1', start: d(-5), end: d(8), status: 'active', goal: 'Changsoo Park productive in week one' },
      ];
      const t = (id, title, projectId, sprintId, status, assignee, due, priority, points, extra) => Object.assign({ id, title, projectId, sprintId, status, assignee, due: due == null ? '' : d(due), priority, points }, extra || {});
      const tasks = [
        t('t1', 'Final logo files (KR/EN lockups)', 'prj_brand', 'sp_brd1', 'done', 'jack', -3, 'high', 3),
        t('t2', 'Collect name, title and phone for each card', 'prj_brand', 'sp_brd2', 'doing', 'jack', 1, 'urgent', 1),
        t('t3', 'Business card layout, front and back', 'prj_brand', 'sp_brd2', 'review', 'jack', 2, 'urgent', 3, { goalId: 'g4' }),
        t('t4', 'CEO approval of card design', 'prj_brand', 'sp_brd2', 'todo', 'gscho', 4, 'high', 1),
        t('t5', 'Get quotes from two print shops', 'prj_brand', 'sp_brd2', 'todo', 'cspark', 6, 'med', 1),
        t('t6', 'Confirm official English company name', 'prj_brand', 'sp_brd2', 'todo', 'gscho', 3, 'high', 1),
        t('t7', 'Word and PowerPoint templates', 'prj_brand', '', 'backlog', 'jack', null, 'low', 3),
        t('t8', 'Sitemap and page list', 'prj_web', 'sp_web1', 'doing', 'jack', 3, 'high', 2),
        t('t9', 'Decide what the site may say publicly', 'prj_web', 'sp_web1', 'todo', 'jwsong', 5, 'high', 1, { description: 'Licensed scope and verified capabilities only. No client list, supply terms or competitor data.' }),
        t('t10', 'Point huguenot.co.kr DNS to Vercel', 'prj_web', 'sp_web2', 'todo', 'jack', 12, 'med', 1),
        t('t11', 'Homepage copy in Korean and English', 'prj_web', 'sp_web1', 'todo', 'jack', 8, 'med', 3),
        t('t12', 'Order intake SOP (phone, fax, KakaoTalk)', 'prj_ops', 'sp_ops1', 'doing', 'jwsong', 2, 'high', 3, { goalId: 'g2' }),
        t('t13', 'Agree dispatch cut-off times with Wonjin warehouse', 'prj_ops', 'sp_ops1', 'todo', 'jwsong', 4, 'high', 2),
        t('t14', 'Cold-chain and psychotropic dispatch rules (no Friday cold-chain)', 'prj_ops', 'sp_ops1', 'review', 'jwsong', 1, 'urgent', 2),
        t('t15', 'Month-end close checklist', 'prj_ops', '', 'backlog', 'jwsong', null, 'med', 3),
        t('t16', 'RACI sign-off for payments and price approvals', 'prj_ops', 'sp_ops1', 'todo', 'gscho', 6, 'high', 2),
        t('t17', 'KPIS / NIMS reporting owner and backup', 'prj_ops', '', 'backlog', 'gscho', null, 'high', 1),
        t('t18', 'Laptop, email and SIMS account for Changsoo', 'prj_onb', 'sp_onb1', 'todo', 'gscho', 2, 'urgent', 1),
        t('t19', 'Week-one plan: warehouse visit, slips scanning', 'prj_onb', 'sp_onb1', 'doing', 'jwsong', 2, 'high', 2),
        t('t20', 'Handover doc for Sunkyung Lee (14 functions)', 'prj_onb', '', 'backlog', 'jack', null, 'med', 5),
        t('t21', 'Misomall listing terms review', 'prj_miso', '', 'backlog', 'gscho', null, 'low', 2),
        t('t22', 'Digital check-up scorecard template', 'prj_dx', '', 'backlog', 'jack', null, 'low', 3),
      ];
      return { projects, sprints, tasks };
    },
  });
})();
