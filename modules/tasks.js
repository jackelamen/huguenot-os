/* Huguenot OS · My work: every task assigned in the company, grouped by due date.
   Collection: tasks (shared). Other modules create tasks with ctx.ui.addTask(). */
(function () {
  'use strict';
  HHOS.register({
    id: 'tasks', label: 'My work', group: 'Workspace', order: 20, icon: 'check',
    badge(ctx) {
      const n = ctx.store.list('tasks').filter((t) => t.assignee === ctx.me && t.status !== 'done' && t.due && t.due <= ctx.ui.today()).length;
      return n || null;
    },
    mount(el, ctx) {
      const { ui, store } = ctx; const e = ui.esc;
      const state = { who: ctx.params.id || ctx.me, show: 'open', project: '', q: '' };
      const draw = () => {
        const T = ui.today(); const wk = ui.addDays(T, 7);
        let ts = store.list('tasks').slice();
        if (state.who === 'unassigned') ts = ts.filter((t) => !t.assignee);
        else if (state.who !== 'all') ts = ts.filter((t) => t.assignee === state.who);
        if (state.project) ts = ts.filter((t) => (state.project === 'none' ? !t.projectId : t.projectId === state.project));
        if (state.q) ts = ts.filter((t) => (t.title + ' ' + (t.description || '')).toLowerCase().includes(state.q.toLowerCase()));
        const done = ts.filter((t) => t.status === 'done').sort((a, b) => (b.doneAt || b.updatedAt || '').localeCompare(a.doneAt || a.updatedAt || ''));
        const open = ts.filter((t) => t.status !== 'done');
        const prio = { urgent: 0, high: 1, med: 2, low: 3 };
        const sort = (a, b) => (a.due || '9').localeCompare(b.due || '9') || (prio[a.priority] ?? 9) - (prio[b.priority] ?? 9);
        const groups = [
          ['Overdue', open.filter((t) => t.due && t.due < T)],
          ['Today', open.filter((t) => t.due === T)],
          ['Next 7 days', open.filter((t) => t.due > T && t.due <= wk)],
          ['Later', open.filter((t) => t.due > wk)],
          ['No date', open.filter((t) => !t.due)],
        ];
        const whoName = state.who === 'all' ? 'Everyone' : state.who === 'unassigned' ? 'Unassigned' : ui.personName(state.who);
        el.innerHTML = `<div class="page-head"><div><h1>${state.who === ctx.me ? 'My work' : e(whoName)}</h1><p>${open.length} open task${open.length === 1 ? '' : 's'}${groups[0][1].length ? ' · <b style="color:var(--bad)">' + groups[0][1].length + ' overdue</b>' : ''}</p></div></div>
          <div class="row" style="margin-bottom:14px">
            <select id="who" style="width:auto"><option value="${e(ctx.me)}">Me</option>${ctx.people.filter((p) => p.id !== ctx.me).map((p) => `<option value="${e(p.id)}"${state.who === p.id ? ' selected' : ''}>${e(p.name)}</option>`).join('')}<option value="unassigned"${state.who === 'unassigned' ? ' selected' : ''}>Unassigned</option><option value="all"${state.who === 'all' ? ' selected' : ''}>Everyone</option></select>
            <select id="prj" style="width:auto"><option value="">All projects</option><option value="none"${state.project === 'none' ? ' selected' : ''}>No project</option>${store.list('projects').map((p) => `<option value="${e(p.id)}"${state.project === p.id ? ' selected' : ''}>${e(p.name)}</option>`).join('')}</select>
            <input id="tq" type="text" placeholder="Filter" value="${e(state.q)}" style="width:180px">
            <span style="flex:1"></span>
            <div class="tabs" style="margin:0;border:0">${[['open', 'Open'], ['done', 'Completed']].map(([v, l]) => `<button data-show="${v}" class="${state.show === v ? 'on' : ''}">${l}</button>`).join('')}</div>
          </div>
          <form id="qa" class="card row" style="padding:8px 10px;margin-bottom:16px"><input name="title" type="text" placeholder="Add a task for ${e(whoName === 'Everyone' || whoName === 'Unassigned' ? 'me' : ui.personName(state.who, true))}… (press Enter)" style="flex:1;border:0;min-height:36px"><input name="due" type="date" style="width:auto" aria-label="Due date"><button class="btn primary sm">Add</button></form>
          <div id="lists"></div>`;
        const lists = el.querySelector('#lists');
        const showAv = state.who === 'all' || state.who === 'unassigned';
        if (state.show === 'done') lists.innerHTML = done.length ? '<div class="card" style="padding:6px 10px"><div class="tasklist">' + done.slice(0, 100).map((t) => ui.taskRow(t, { noAvatar: !showAv })).join('') + '</div></div>' : '<div class="empty">Nothing completed yet.</div>';
        else lists.innerHTML = open.length ? groups.filter((g) => g[1].length).map(([l, arr]) => `<div class="card" style="padding:12px 10px 6px;margin-bottom:14px"><h3 style="padding:0 6px 6px;${l === 'Overdue' ? 'color:var(--bad)' : ''}">${l} <span class="muted small">${arr.length}</span></h3><div class="tasklist">${arr.sort(sort).map((t) => ui.taskRow(t, { noAvatar: !showAv, status: true })).join('')}</div></div>`).join('') : '<div class="empty">All clear. Nothing open here.</div>';
        ui.bindTaskRows(lists);
        el.querySelector('#who').onchange = (ev) => { state.who = ev.target.value; draw(); };
        el.querySelector('#prj').onchange = (ev) => { state.project = ev.target.value; draw(); };
        const tq = el.querySelector('#tq'); tq.oninput = () => { state.q = tq.value; clearTimeout(tq._t); tq._t = setTimeout(() => { draw(); const n = el.querySelector('#tq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
        el.querySelectorAll('[data-show]').forEach((b) => (b.onclick = () => { state.show = b.dataset.show; draw(); }));
        el.querySelector('#qa').onsubmit = (ev) => {
          ev.preventDefault(); const d = ui.formData(ev.target); if (!d.title) return;
          ui.addTask({ title: d.title, due: d.due, assignee: state.who === 'all' || state.who === 'unassigned' ? ctx.me : state.who, projectId: state.project && state.project !== 'none' ? state.project : '' });
          setTimeout(() => el.querySelector('#qa [name=title]')?.focus(), 30);
        };
      };
      return ui.live(el, ['tasks', 'projects', 'people'], draw);
    },
    sample({ today, addDays }) {
      const d = (n) => addDays(today(), n);
      return {
        tasks: [
          { id: 'tp1', title: 'Call Yonsei Our clinic about January order volume', assignee: 'gscho', due: d(0), status: 'todo', priority: 'high' },
          { id: 'tp2', title: 'Visit Seolleung Forest clinic opening site', assignee: 'jwsong', due: d(2), status: 'todo', priority: 'med' },
          { id: 'tp3', title: 'Send weekly report (sales, cash, ops issues, marketing, next week)', assignee: 'jack', due: d(4), status: 'todo', priority: 'med' },
          { id: 'tp4', title: 'Scan this month’s transaction slips', assignee: 'cspark', due: d(9), status: 'todo', priority: 'low' },
          { id: 'tp5', title: 'Follow up referral from Dr. Song Jeong-eun', assignee: 'jwsong', due: d(-1), status: 'todo', priority: 'high' },
        ],
      };
    },
  });
})();
