/* Huguenot OS · Inbox (my notifications and requests) and Activity (the company log).
   Collections: notifications, activity. Both are written by app/core.js; see "notifications + activity" there. */
(function () {
  'use strict';
  HHOS.register({
    id: 'inbox', label: 'Inbox', group: 'Workspace', order: 5, icon: 'inbox',
    badge() { return HHOS.notifs.unread() || null; },
    mount(el, ctx) {
      const { ui, store } = ctx; const N = HHOS.notifs;
      let tab = ctx.params.id === 'requests' ? 'requests' : ctx.params.id === 'unread' ? 'unread' : 'all';
      const draw = () => {
        const all = N.mine();
        const requests = all.filter((n) => N.pending(n));
        const unread = all.filter((n) => !n.read);
        const list = tab === 'requests' ? requests : tab === 'unread' ? unread : all;
        const tabs = [['all', 'All', all.length], ['unread', 'Unread', unread.length], ['requests', 'Waiting on you', requests.length]];
        el.innerHTML = `<div class="page-head"><div><h1>Inbox</h1></div>${unread.length ? '<button class="btn" id="readall">Mark all read</button>' : ''}</div>
          <div class="tabs" role="tablist" style="margin-bottom:16px">${tabs.map(([v, l, n]) => `<button class="tab ${tab === v ? 'on' : ''}" role="tab" aria-selected="${tab === v}" data-tab="${v}">${l}${n ? ` <span class="muted">${n}</span>` : ''}</button>`).join('')}</div>
          <div class="card" style="padding:0">${list.length ? list.slice(0, 200).map(N.item).join('') : `<div class="empty" style="border:0">${tab === 'requests' ? 'No one is waiting on you.' : tab === 'unread' ? 'You are all caught up.' : 'Nothing here yet. When someone assigns you work, asks you to take a task, comments on your work or changes it, you will see it here.'}</div>`}</div>`;
        el.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; history.replaceState(null, '', '#inbox' + (tab === 'all' ? '' : '/' + tab)); draw(); }));
        const ra = el.querySelector('#readall'); if (ra) ra.onclick = () => N.readAll();
        N.bind(el);
      };
      return ui.live(el, ['notifications', 'tasks', 'people'], draw);
    },
  });

  HHOS.register({
    id: 'activity', label: 'Activity', group: 'Workspace', order: 45, icon: 'activity',
    mount(el, ctx) {
      el.innerHTML = '<div class="page-head"><div><h1>Activity</h1></div></div><div class="card" id="afeed"></div>';
      return ctx.ui.activityFeed(el.querySelector('#afeed'), { filters: true, limit: 60, person: ctx.params.id && ctx.params.id !== 'project' ? ctx.params.id : '', project: ctx.params.id === 'project' ? ctx.params.sub : '' });
    },
  });
})();
