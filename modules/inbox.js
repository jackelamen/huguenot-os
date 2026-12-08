/* Huguenot OS · Inbox (my notifications and requests) and Activity (the company log).
   Collections: notifications, activity. Both are written by app/core.js; see "notifications + activity" there. */
(function () {
  'use strict';
  HHOS.register({
    id: 'inbox', label: 'Inbox', group: 'You', order: 20, icon: 'inbox',
    badge() { return HHOS.notifs.unread() || null; },
    mount(el, ctx) {
      const { ui, store } = ctx; const N = HHOS.notifs;
      const AI = window.HHOS_AI;
      const INS = window.HHOS_INSIGHTS;
      let tab = ['requests', 'unread', 'ai', 'attention'].includes(ctx.params.id) ? ctx.params.id : 'all';
      const draw = () => {
        const all = N.mine();
        const requests = all.filter((n) => N.pending(n));
        const unread = all.filter((n) => !n.read);
        const list = tab === 'requests' ? requests : tab === 'unread' ? unread : all;
        const aiN = AI ? AI.myPending().length : 0;
        const tabs = [['all', 'All', all.length], ['unread', 'Unread', unread.length], ['requests', 'Waiting on you', requests.length]].concat(INS ? [['attention', ui.tr('Needs attention', '주의 필요'), INS.mine().length]] : []).concat(AI && (aiN || tab === 'ai' || ctx.store.list('ai_suggestions').length) ? [['ai', ui.tr('AI suggestions', 'AI 제안'), aiN]] : []);
        el.innerHTML = `<div class="page-head"><div><h1>Inbox</h1></div>${unread.length ? '<button class="btn" id="readall">Mark all read</button>' : ''}</div>
          <div class="tabs" role="tablist" style="margin-bottom:16px">${tabs.map(([v, l, n]) => `<button class="tab ${tab === v ? 'on' : ''}" role="tab" aria-selected="${tab === v}" data-tab="${v}">${l}${n ? ` <span class="muted">${n}</span>` : ''}</button>`).join('')}</div>
          <div class="card" style="padding:0" id="ibody">${tab === 'ai' || tab === 'attention' ? '' : list.length ? list.slice(0, 200).map(N.item).join('') : `<div class="empty" style="border:0">${tab === 'requests' ? 'No one is waiting on you.' : tab === 'unread' ? 'You are all caught up.' : 'Nothing here yet. When someone assigns you work, asks you to take a task, comments on your work or changes it, you will see it here.'}</div>`}</div>`;
        if (tab === 'ai' && AI) AI.inboxList(el.querySelector('#ibody'));
        if (tab === 'attention' && INS) INS.inboxTab(el.querySelector('#ibody'));
        el.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; history.replaceState(null, '', '#inbox' + (tab === 'all' ? '' : '/' + tab)); draw(); }));
        const ra = el.querySelector('#readall'); if (ra) ra.onclick = () => N.readAll();
        N.bind(el);
      };
      return ui.live(el, ['notifications', 'tasks', 'people', 'ai_suggestions', 'insights', 'ai_settings'], draw);
    },
  });

  HHOS.register({
    id: 'activity', label: 'Activity', group: 'Work', order: 50, icon: 'activity', hidden: true, // reached from Home > Company and My team ("All activity"), not the sidebar
    mount(el, ctx) {
      el.innerHTML = '<div class="page-head"><div><h1>Activity</h1></div></div><div class="card" id="afeed"></div>';
      return ctx.ui.activityFeed(el.querySelector('#afeed'), { filters: true, limit: 60, person: ctx.params.id && ctx.params.id !== 'project' ? ctx.params.id : '', project: ctx.params.id === 'project' ? ctx.params.sub : '' });
    },
    // A few days of history so the feeds on Activity, Home > Company and My team aren't empty in the demo.
    sample() {
      const at = (h) => new Date(Date.now() - h * 3600e3).toISOString();
      const a = (id, h, by, verb, rid, title, projectId, extra) => Object.assign({ id: 'sa' + id, at: at(h), by, verb, coll: 'tasks', rid, title, projectId }, extra || {});
      return {
        activity: [
          a(1, 2, 'jack', 'moved', 't3', 'Business card layout, front and back', 'prj_brand', { status: 'review' }),
          a(2, 3, 'gscho', 'proposed', 'tr_jack', 'Design the clinic welcome pack insert', 'prj_brand', { target: 'jack' }),
          a(3, 5, 'jwsong', 'moved', 't14', 'Cold-chain and psychotropic dispatch rules (no Friday cold-chain)', 'prj_ops', { status: 'review' }),
          a(4, 7, 'jwsong', 'moved', 't19', 'Week-one plan: warehouse visit, slips scanning', 'prj_onb', { status: 'doing' }),
          a(5, 22, 'gscho', 'assigned', 't5', 'Get quotes from two print shops', 'prj_brand', { target: 'cspark' }),
          a(6, 26, 'jack', 'completed', 't1', 'Final logo files (KR/EN lockups)', 'prj_brand'),
          a(7, 28, 'jwsong', 'created', 't13', 'Agree dispatch cut-off times with Wonjin warehouse', 'prj_ops'),
          a(8, 50, 'gscho', 'created', 't18', 'Laptop, email and SIMS account for Changsoo', 'prj_onb'),
        ],
      };
    },
  });
})();
