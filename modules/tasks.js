/* Huguenot OS · Tasks: every task assigned in the company, grouped by due date.
   Collection: tasks (shared). Other modules create tasks with ctx.ui.addTask(). */
(function () {
  'use strict';
  HHOS.register({
    id: 'tasks', label: 'Tasks', group: 'You', order: 30, icon: 'check',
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
        el.innerHTML = `<div class="page-head"><div><h1>${state.who === ctx.me ? 'My tasks' : e(whoName)}</h1><p>${open.length} open task${open.length === 1 ? '' : 's'}${groups[0][1].length ? ' · <b style="color:var(--bad)">' + groups[0][1].length + ' overdue</b>' : ''}</p></div></div>
          <div class="row" style="margin-bottom:14px">
            <div class="avf" role="group" aria-label="${e(ui.tr('Whose tasks', '누구의 작업'))}"><button data-who="${e(ctx.me)}" class="txt ${state.who === ctx.me ? 'on' : ''}">${e(ui.tr('Me', '나'))}</button>${ctx.people.filter((p) => p.id !== ctx.me).map((p) => `<button data-who="${e(p.id)}" class="${state.who === p.id ? 'on' : ''}" title="${e(p.name)}" aria-label="${e(p.name)}">${ui.avatar(p.id)}</button>`).join('')}<button data-who="all" class="txt ${state.who === 'all' ? 'on' : ''}">${e(ui.tr('Everyone', '전체'))}</button><button data-who="unassigned" class="txt ${state.who === 'unassigned' ? 'on' : ''}">${e(ui.tr('Unassigned', '미배정'))}</button></div>
            <input id="tq" type="text" placeholder="Filter" value="${e(state.q)}" style="width:180px">
            <span style="flex:1"></span>
            <div class="tabs" style="margin:0;border:0">${[['open', 'Open'], ['done', 'Completed']].map(([v, l]) => `<button data-show="${v}" class="${state.show === v ? 'on' : ''}">${l}</button>`).join('')}</div>
          </div>
          <div class="chips" role="group" aria-label="${e(ui.tr('Project', '프로젝트'))}"><button data-prj="" class="${state.project ? '' : 'on'}"><span>${e(ui.tr('All projects', '모든 프로젝트'))}</span></button>${store.list('projects').filter((p) => p.status !== 'done' || state.project === p.id).map((p) => `<button data-prj="${e(p.id)}" class="${state.project === p.id ? 'on' : ''}"><i style="background:${e(p.color || '#2445d4')}"></i><span>${e(p.name)}</span></button>`).join('')}<button data-prj="none" class="${state.project === 'none' ? 'on' : ''}"><span>${e(ui.tr('No project', '프로젝트 없음'))}</span></button></div>
          <form id="qa" class="card row" style="padding:8px 10px;margin-bottom:16px"><input name="title" type="text" placeholder="Add a task for ${e(whoName === 'Everyone' || whoName === 'Unassigned' ? 'me' : ui.personName(state.who, true))}… (press Enter)" style="flex:1;border:0;min-height:36px"><input name="due" type="date" style="width:auto" aria-label="Due date"><button class="btn sm">Add</button></form>
          <div id="lists"></div>`;
        const lists = el.querySelector('#lists');
        const showAv = state.who === 'all' || state.who === 'unassigned';
        if (state.show === 'done') lists.innerHTML = done.length ? '<div class="card" style="padding:6px 10px"><div class="tasklist">' + done.slice(0, 100).map((t) => ui.taskRow(t, { noAvatar: !showAv })).join('') + '</div></div>' : '<div class="empty">Nothing completed yet.</div>';
        else lists.innerHTML = open.length ? groups.filter((g) => g[1].length).map(([l, arr]) => `<div class="card" style="padding:12px 10px 6px;margin-bottom:14px"><h3 style="padding:0 6px 6px;${l === 'Overdue' ? 'color:var(--bad)' : ''}">${l} <span class="muted small">${arr.length}</span></h3><div class="tasklist">${arr.sort(sort).map((t) => ui.taskRow(t, { noAvatar: !showAv, status: true })).join('')}</div></div>`).join('') : '<div class="empty">Nothing open.</div>';
        ui.bindTaskRows(lists);
        el.querySelectorAll('[data-who]').forEach((b) => (b.onclick = () => { state.who = b.dataset.who; draw(); }));
        el.querySelectorAll('[data-prj]').forEach((b) => (b.onclick = () => { state.project = b.dataset.prj; draw(); }));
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
          { id: 'tp1', title: 'Call Yonsei Our clinic about January order volume', assignee: 'gscho', due: d(0), startTime: '10:00', endTime: '10:30', duration: 30, status: 'todo', priority: 'high' },
          { id: 'tp2', title: 'Visit Seolleung Forest clinic opening site', assignee: 'jwsong', due: d(2), status: 'todo', priority: 'med' },
          { id: 'tp3', title: 'Send weekly report (sales, cash, ops issues, marketing, next week)', assignee: 'jack', due: d(4), startTime: '14:00', endTime: '15:30', duration: 90, status: 'todo', priority: 'med' },
          { id: 'tp4', title: 'Scan this month’s transaction slips', assignee: 'cspark', due: d(9), status: 'todo', priority: 'low' },
          { id: 'tp5', title: 'Follow up referral from Dr. Song Jeong-eun', assignee: 'jwsong', due: d(-1), status: 'todo', priority: 'high' },
        ],
      };
    },
  });
})();
