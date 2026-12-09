/* Huguenot OS · Meetings: agenda, notes, decisions and action items that become tasks.
   Collection: meetings { title, date, time, endTime, place, type, attendees[], agenda, notes, decisions, actions:[{id,text,assignee,due,taskId}], links } */
(function () {
  'use strict';
  const TYPES = [['weekly', 'Weekly management'], ['sales', 'Sales review'], ['ops', 'Operations'], ['client', 'Client / clinic'], ['supplier', 'Supplier'], ['marketing', 'Marketing'], ['1on1', '1:1'], ['other', 'Other']];
  const TEMPLATES = {
    weekly: { agenda: '1. Sales results and expected revenue\n2. Cash flow and receivables\n3. Operations issues and approvals needed\n4. Marketing status\n5. Next week priorities', title: 'Weekly management meeting' },
    sales: { agenda: '1. Pipeline changes (existing clinics)\n2. Opening pipeline (new clinics)\n3. Referrals\n4. Next actions per account', title: 'Sales review' },
    ops: { agenda: '1. Stockouts and delayed supply\n2. Returns, recalls, claims\n3. Warehouse and delivery issues\n4. Month-end and collections\n5. KPIS / NIMS reporting', title: 'Operations check' },
    client: { agenda: '1. Their current situation\n2. Supply needs and issues\n3. Next steps', title: 'Clinic meeting' },
  };
  function css() {
    if (document.getElementById('mtg-css')) return;
    const s = document.createElement('style'); s.id = 'mtg-css';
    s.textContent = `
.mtg{display:grid;grid-template-columns:320px minmax(0,1fr);gap:16px;align-items:start}
.mtg-list{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);overflow:hidden}
.mtg-list a{display:block;padding:10px 14px;border-bottom:1px solid var(--line);text-decoration:none}
.mtg-list a:hover{background:var(--panel2)}
.mtg-list a.on{background:var(--accent-soft)}
.mtg-list .d{font-size:12px;color:var(--muted)}
.mtg-list .sec{padding:8px 14px;font-size:12px;color:var(--muted);background:var(--panel2);border-bottom:1px solid var(--line)}
.mtg-doc textarea{min-height:120px}
.mtg-act{display:grid;grid-template-columns:minmax(0,1fr) 170px 150px 34px;gap:6px;margin-bottom:6px;align-items:center}
.mtg-act input,.mtg-act select{min-height:34px;font-size:14px;padding:5px 8px}
@media(max-width:900px){.mtg{grid-template-columns:minmax(0,1fr)}.mtg-act{grid-template-columns:1fr 1fr}.mtg-act input:first-child{grid-column:1/-1}}
`;
    document.head.appendChild(s);
  }
  HHOS.register({
    id: 'meetings', label: 'Meetings', group: 'Work', order: 30, icon: 'notes',
    mount(el, ctx) {
      css();
      const { ui, store } = ctx; const e = ui.esc;
      let sel = ctx.params.id || null; let q = '';
      if (!sel && window.innerWidth > 900) { const T = ui.today(); const ms = store.list('meetings').slice().sort((x, y) => ((x.date || '') + (x.time || '')).localeCompare((y.date || '') + (y.time || ''))); const nx = ms.find((m) => (m.date || '') >= T) || ms[ms.length - 1]; if (nx) sel = nx.id; }
      let dirty = false; let saveT = 0; let offAi = null;
      const AI = () => window.HHOS_AI;

      function newMeeting(type) {
        const tpl = TEMPLATES[type] || {};
        const m = store.put('meetings', { title: tpl.title || 'New meeting', type: type || 'other', date: ui.today(), time: '10:00', attendees: [ctx.me], agenda: tpl.agenda || '', notes: '', decisions: '', actions: [], owner: ctx.me });
        sel = m.id; history.replaceState(null, '', '#meetings/' + m.id); drawAll();
      }
      function list() {
        let ms = store.list('meetings').slice().sort((a, b) => ((b.date || '') + (b.time || '')).localeCompare((a.date || '') + (a.time || '')));
        if (q) ms = ms.filter((m) => [m.title, m.notes, m.agenda, m.decisions].join(' ').toLowerCase().includes(q.toLowerCase()));
        const T = ui.today();
        const up = ms.filter((m) => m.date >= T).reverse(); const past = ms.filter((m) => m.date < T);
        const item = (m) => `<a href="#meetings/${e(m.id)}" data-m="${e(m.id)}" class="${m.id === sel ? 'on' : ''}"><div><b>${e(m.title)}</b></div><div class="d">${e(ui.fmtDate(m.date))}${m.time ? ' · ' + e(m.time) + (m.endTime ? '–' + e(m.endTime) : '') : ''} · ${e((TYPES.find((t) => t[0] === m.type) || ['', ''])[1])} · ${(m.attendees || []).length} people</div></a>`;
        return (up.length ? '<div class="sec">Upcoming</div>' + up.map(item).join('') : '') + (past.length ? '<div class="sec">Past</div>' + past.map(item).join('') : '') || '<div class="empty" style="border:0">No meetings yet.</div>';
      }
      function doc(m) {
        if (!m) return '<div class="empty">Pick a meeting on the left, or press New meeting.</div>';
        const acts = m.actions || [];
        return `<div class="card mtg-doc"><div class="form">
          <div class="field full"><label>Title</label><input data-f="title" value="${e(m.title)}" style="font-size:20px;font-weight:700">${AI() ? AI().sourceLine(m) : ''}</div>
          <div class="field"><label>Date</label><input type="date" data-f="date" value="${e(m.date || '')}"></div>
          <div class="field"><label>Time</label><input type="time" data-f="time" value="${e(m.time || '')}"></div>
          <div class="field"><label>Ends</label><input type="time" data-f="endTime" value="${e(m.endTime || '')}"></div>
          <div class="field"><label>Place</label><input data-f="place" value="${e(m.place || '')}" placeholder="${e(ui.tr('Office, clinic name or video link', '사무실, 병원 이름 또는 화상 회의 링크'))}"></div>
          <div class="field"><label>Type</label><select data-f="type">${TYPES.map(([v, l]) => `<option value="${v}"${m.type === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
          <div class="field"><label>Related account (CRM)</label><select data-f="accountId"><option value="">None</option>${store.list('crm_accounts').map((a) => `<option value="${e(a.id)}"${a.id === m.accountId ? ' selected' : ''}>${e(a.name)}</option>`).join('')}</select></div>
          <div class="field full"><label>Attendees</label><div class="row">${ctx.people.map((p) => `<label class="pill" style="cursor:pointer;padding:4px 10px"><input type="checkbox" data-att="${e(p.id)}" ${(m.attendees || []).includes(p.id) ? 'checked' : ''} style="width:14px;height:14px"> ${e(p.name)}</label>`).join('')}</div></div>
          <div class="field full"><label>Agenda</label><textarea data-f="agenda">${e(m.agenda || '')}</textarea></div>
          <div class="field full"><label>Notes</label><textarea data-f="notes" style="min-height:200px" placeholder="What was discussed. Markdown works: **bold**, - lists, # headings">${e(m.notes || '')}</textarea></div>
          <div class="field full"><label>Decisions</label><textarea data-f="decisions" style="min-height:70px" placeholder="One decision per line">${e(m.decisions || '')}</textarea></div>
          ${AI() ? '<div class="field full" id="mtg-ai"></div>' : ''}
          <div class="field full"><label>Action items</label><div id="acts">${acts.map((a) => `<div class="mtg-act" data-a="${e(a.id)}"><input data-af="text" value="${e(a.text || '')}" placeholder="Action"><select data-af="assignee">${ui.personOptions(a.assignee, true)}</select><input type="date" data-af="due" value="${e(a.due || '')}"><button type="button" class="btn ghost icon" data-rm aria-label="Remove">${ui.icon('x', 14)}</button>${a.taskId ? `<span class="small" style="grid-column:1/-1;margin-top:-2px">${(() => { const t = store.get('tasks', a.taskId); return t ? ui.statusPill(t.status) + ' task created' : '<span class="muted">task deleted</span>'; })()}</span>` : ''}</div>`).join('')}</div>
            <div class="row"><button type="button" class="btn sm" id="addact">${ui.icon('plus', 14)} Action item</button><button type="button" class="btn sm primary" id="mktasks">Create tasks from action items</button></div></div>
        </div><div class="row" style="margin-top:16px;border-top:1px solid var(--line);padding-top:12px"><span class="small muted" id="saved">Saved ${e(ui.timeAgo(m.updatedAt))}</span><span style="flex:1"></span><button class="btn sm" id="copy">Copy as text</button><button class="btn sm danger" id="del">Delete</button></div></div>`;
      }
      function collect() {
        const box = el.querySelector('.mtg-doc'); if (!box) return null;
        const m = { id: sel };
        box.querySelectorAll('[data-f]').forEach((i) => (m[i.dataset.f] = i.value));
        m.attendees = Array.from(box.querySelectorAll('[data-att]:checked')).map((i) => i.dataset.att);
        const old = store.get('meetings', sel) || {};
        m.actions = Array.from(box.querySelectorAll('[data-a]')).map((r) => { const a = { id: r.dataset.a }; r.querySelectorAll('[data-af]').forEach((i) => (a[i.dataset.af] = i.value)); const prev = (old.actions || []).find((x) => x.id === a.id); if (prev && prev.taskId) a.taskId = prev.taskId; return a; });
        return m;
      }
      function save() { const m = collect(); if (!m) return; dirty = false; store.put('meetings', m); const s = el.querySelector('#saved'); if (s) s.textContent = 'Saved just now'; }
      function bindDoc() {
        const box = el.querySelector('.mtg-doc'); if (!box) return;
        box.addEventListener('input', () => { dirty = true; const s = el.querySelector('#saved'); if (s) s.textContent = 'Saving…'; clearTimeout(saveT); saveT = setTimeout(save, 800); });
        box.addEventListener('change', () => { clearTimeout(saveT); save(); });
        const bindRm = () => box.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => { b.closest('.mtg-act').remove(); save(); }));
        bindRm();
        box.querySelector('#addact').onclick = () => { box.querySelector('#acts').insertAdjacentHTML('beforeend', `<div class="mtg-act" data-a="${ui.uid()}"><input data-af="text" placeholder="Action"><select data-af="assignee">${ui.personOptions('', true)}</select><input type="date" data-af="due"><button type="button" class="btn ghost icon" data-rm aria-label="Remove">${ui.icon('x', 14)}</button></div>`); bindRm(); box.querySelector('#acts').lastElementChild.querySelector('input').focus(); };
        box.querySelector('#mktasks').onclick = () => {
          save(); const m = store.get('meetings', sel); let n = 0;
          const actions = (m.actions || []).map((a) => {
            if (a.taskId || !a.text) return a; n++;
            const t = ui.addTask({ title: a.text, assignee: a.assignee || '', due: a.due || '', meetingId: m.id, link: { module: 'meetings', id: m.id, label: m.title } });
            return Object.assign({}, a, { taskId: t.id });
          });
          store.put('meetings', { id: m.id, actions }); ui.toast(n ? n + ' task' + (n === 1 ? '' : 's') + ' created' : 'Every action item already has a task'); drawAll();
        };
        box.querySelector('#copy').onclick = () => { const m = store.get('meetings', sel); ui.copyText(`${m.title}\n${m.date} ${m.time || ''}\nAttendees: ${(m.attendees || []).map((a) => ui.personName(a)).join(', ')}\n\nAgenda\n${m.agenda || ''}\n\nNotes\n${m.notes || ''}\n\nDecisions\n${m.decisions || ''}\n\nAction items\n${(m.actions || []).map((a) => '- ' + a.text + (a.assignee ? ' (' + ui.personName(a.assignee, true) + ')' : '') + (a.due ? ' by ' + a.due : '')).join('\n')}`); };
        ui.confirmBtn(box.querySelector('#del'), () => { store.remove('meetings', sel); sel = null; history.replaceState(null, '', '#meetings'); drawAll(); });
      }
      function drawAll() {
        const m = sel ? store.get('meetings', sel) : null;
        el.innerHTML = `<div class="page-head"><div><h1>Meetings</h1></div>
          <div class="row" style="flex-wrap:nowrap">${AI() ? `<button class="btn" id="imp">${ui.icon('notes', 16)} ${e(ui.tr('Import notes', '회의록 가져오기'))}</button>` : ''}<div style="position:relative"><button class="btn primary" id="nm" aria-haspopup="true" aria-expanded="false">${ui.icon('plus', 16)} New meeting</button><div class="menu-pop" id="nmenu" hidden>${TYPES.map(([v, l]) => `<button type="button" data-new="${v}">${l}${TEMPLATES[v] ? '<span class="muted">Agenda filled in</span>' : ''}</button>`).join('')}</div></div></div></div>
          <div class="mtg"><div class="stack" style="gap:8px"><input type="text" id="mq" placeholder="Search notes" value="${e(q)}"><div class="mtg-list">${list()}</div></div><div>${doc(m)}</div></div>`;
        const nm = el.querySelector('#nm'), menu = el.querySelector('#nmenu');
        const shut = (ev) => { if (!ev || !nm.parentNode.contains(ev.target)) { menu.hidden = true; nm.setAttribute('aria-expanded', 'false'); document.removeEventListener('mousedown', shut); } };
        nm.onclick = () => { const open = menu.hidden; menu.hidden = !open; nm.setAttribute('aria-expanded', String(open)); if (open) { document.addEventListener('mousedown', shut); menu.querySelector('button').focus(); } else shut(); };
        menu.onkeydown = (ev) => { if (ev.key === 'Escape') { shut(); nm.focus(); } };
        menu.querySelectorAll('[data-new]').forEach((b) => (b.onclick = () => { shut(); newMeeting(b.dataset.new); }));
        const mq = el.querySelector('#mq'); mq.oninput = () => { q = mq.value; el.querySelector('.mtg-list').innerHTML = list(); bindList(); };
        const imp = el.querySelector('#imp');
        if (imp) imp.onclick = () => { if (dirty) save(); AI().importModal(sel ? store.get('meetings', sel) : null, (id) => { sel = id; history.replaceState(null, '', '#meetings/' + id); drawAll(); }); };
        if (offAi) offAi(); offAi = null;
        const slot = el.querySelector('#mtg-ai'); if (slot && sel) offAi = AI().panel(slot, sel);
        bindList(); bindDoc();
      }
      function bindList() { el.querySelectorAll('[data-m]').forEach((a) => (a.onclick = (ev) => { ev.preventDefault(); if (dirty) save(); sel = a.dataset.m; history.replaceState(null, '', '#meetings/' + sel); drawAll(); })); }
      drawAll();
      // Live updates from teammates: refresh the list; refresh the open doc only if not typing.
      const off = store.on('meetings', () => { const l = el.querySelector('.mtg-list'); if (l) { l.innerHTML = list(); bindList(); } if (!dirty && !el.contains(document.activeElement)) drawAll(); });
      return () => { if (dirty) save(); off(); if (offAi) offAi(); };
    },
    sample({ today, addDays }) {
      const d = (n) => addDays(today(), n);
      return {
        meetings: [
          { id: 'm1', title: 'Weekly management meeting', type: 'weekly', date: d(-4), time: '09:30', attendees: ['gscho', 'jwsong', 'jack'], agenda: TEMPLATES.weekly.agenda,
            notes: '**Sales**\n- 3 clinics trading, 5 in the pipeline\n- Seolleung Forest clinic opening date still unconfirmed\n\n**Operations**\n- Need written dispatch rules before Changsoo Park starts\n\n**Brand**\n- Business cards are the top priority, then the website',
            decisions: 'Jungwoo Song is the legal responsible person for KPIS and NIMS\nPayments: Gwangsu Cho approves, Jungwoo Song co-signs above a set amount', owner: 'jack',
            actions: [{ id: 'a1', text: 'Draft cold-chain and psychotropic dispatch rules', assignee: 'jwsong', due: d(1), taskId: 't14' }, { id: 'a2', text: 'Send business card details to Jack', assignee: 'gscho', due: d(1) }] },
          { id: 'm2', title: 'Wonjin warehouse: dispatch cut-off times', type: 'supplier', date: d(3), time: '14:00', attendees: ['jwsong', 'cspark'], agenda: '1. Daily cut-off for same-day dispatch\n2. Cold-chain handling\n3. Monthly storage fee invoice', notes: '', decisions: '', actions: [], owner: 'jwsong' },
          { id: 'm3', title: 'Weekly management meeting', type: 'weekly', date: d(3), time: '09:30', attendees: ['gscho', 'jwsong', 'cspark', 'jack'], agenda: TEMPLATES.weekly.agenda, notes: '', decisions: '', actions: [], owner: 'jack' },
        ],
      };
    },
  });
})();
