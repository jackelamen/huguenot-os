/* Huguenot OS · Channels: team chat by topic, with @mentions and "make a task" on any message.
   Collections: chat_channels { name, topic, order }, chat_messages { channelId, author, text, at, edited } */
(function () {
  'use strict';
  const LAST = 'hhos._chatseen';
  const seen = () => { try { return JSON.parse(localStorage.getItem(LAST) || '{}'); } catch { return {}; } };
  const markSeen = (id) => { try { const s = seen(); s[id] = new Date().toISOString(); localStorage.setItem(LAST, JSON.stringify(s)); } catch {} };
  function css() {
    if (document.getElementById('chat-css')) return;
    const s = document.createElement('style'); s.id = 'chat-css';
    s.textContent = `
.chat{display:grid;grid-template-columns:220px minmax(0,1fr);height:calc(100vh - 150px);min-height:460px;background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);overflow:hidden}
.chans{border-right:1px solid var(--line);background:var(--panel2);overflow-y:auto;padding:8px}
.chans a{display:flex;gap:6px;align-items:center;padding:7px 10px;border-radius:6px;text-decoration:none;min-height:36px}
.chans a:hover{background:var(--panel)}
.chans a.on{background:var(--panel);font-weight:600;box-shadow:inset 3px 0 0 var(--accent)}
.chans a.unread{font-weight:700}
.chans a .n{margin-left:auto;background:var(--accent);color:#fff;border-radius:9px;font-size:11px;padding:0 6px}
.room{display:flex;flex-direction:column;min-height:0}
.room-h{padding:12px 16px;border-bottom:1px solid var(--line);display:flex;gap:10px;align-items:center}
.room-h h2{font-size:17px}
.msgs{flex:1;overflow-y:auto;padding:12px 16px}
.msg{display:flex;gap:10px;padding:6px 6px;border-radius:6px;position:relative}
.msg:hover{background:var(--panel2)}
.msg .who{font-weight:600;font-size:14px}
.msg .when{color:var(--muted);font-size:12px;margin-left:6px;font-weight:400}
.msg .tx{white-space:pre-wrap;overflow-wrap:anywhere}
.msg .tools{position:absolute;right:8px;top:4px;display:none;gap:4px}
.msg:hover .tools{display:flex}
.msg.cont{padding-top:0}.msg.cont .avatar{visibility:hidden;height:0}
.mention{background:var(--accent-soft);color:var(--accent);border-radius:4px;padding:0 3px;font-weight:600}
.day{text-align:center;color:var(--muted);font-size:12px;margin:12px 0 6px}
.composer{border-top:1px solid var(--line);padding:10px 12px;display:flex;gap:8px;align-items:flex-end}
.composer textarea{min-height:44px;max-height:160px;resize:none}
@media(max-width:800px){.chat{grid-template-columns:minmax(0,1fr);height:calc(100vh - 130px)}.chans{display:flex;overflow-x:auto;border-right:0;border-bottom:1px solid var(--line);padding:6px}.chans a{white-space:nowrap;flex:none}.chans .grp{display:none}}
`;
    document.head.appendChild(s);
  }
  HHOS.register({
    id: 'chat', label: 'Channels', group: 'Workspace', order: 40, icon: 'chat',
    badge(ctx) {
      const s = seen(); const me = ctx.me;
      const n = ctx.store.list('chat_messages').filter((m) => m.author !== me && m.at > (s[m.channelId] || '') && s[m.channelId]).length;
      return n || null;
    },
    mount(el, ctx) {
      css();
      const { ui, store } = ctx; const e = ui.esc;
      const chans = () => store.list('chat_channels').slice().sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name));
      let cur = ctx.params.id || (chans()[0] || {}).id;
      const people = ctx.people;
      const fmt = (t) => {
        let h = e(t);
        h = h.replace(/(https:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
        people.forEach((p) => { const first = e(p.name.split(' ')[0]); h = h.replace(new RegExp('@(' + first + (p.ko ? '|' + e(p.ko) : '') + ')\\b', 'g'), '<span class="mention">@$1</span>'); });
        return h;
      };
      el.innerHTML = `<div class="page-head" style="margin-bottom:12px"><div><h1>Channels</h1></div><button class="btn" id="nc">${ui.icon('plus', 16)} Channel</button></div>
        <div class="chat"><nav class="chans" aria-label="Channels"></nav><section class="room"><div class="room-h"></div><div class="msgs" aria-live="polite"></div>
        <form class="composer"><textarea id="tx" rows="1" placeholder="Message" aria-label="Message"></textarea><button class="btn primary">Send</button></form></section></div>`;
      const nav = el.querySelector('.chans'), head = el.querySelector('.room-h'), box = el.querySelector('.msgs'), tx = el.querySelector('#tx');

      function drawChans() {
        const s = seen(); const all = store.list('chat_messages');
        nav.innerHTML = chans().map((c) => { const n = all.filter((m) => m.channelId === c.id && m.author !== ctx.me && s[c.id] && m.at > s[c.id]).length; return `<a href="#chat/${e(c.id)}" data-c="${e(c.id)}" class="${c.id === cur ? 'on' : ''} ${n ? 'unread' : ''}">${ui.icon('hash', 15)}<span>${e(c.name)}</span>${n && c.id !== cur ? `<span class="n">${n}</span>` : ''}</a>`; }).join('') || '<div class="muted small" style="padding:8px">No channels yet.</div>';
        nav.querySelectorAll('[data-c]').forEach((a) => (a.onclick = (ev) => { ev.preventDefault(); cur = a.dataset.c; history.replaceState(null, '', '#chat/' + cur); drawAll(); tx.focus(); }));
      }
      function drawRoom(stick) {
        const c = store.get('chat_channels', cur);
        if (!c) { head.innerHTML = '<h2>No channel</h2>'; box.innerHTML = '<div class="empty">Create a channel to start talking.</div>'; return; }
        head.innerHTML = `<h2># ${e(c.name)}</h2><span class="muted small" style="flex:1">${e(c.topic || '')}</span><button class="btn sm ghost" id="ec">Edit</button>`;
        head.querySelector('#ec').onclick = () => chanModal(c);
        const atBottom = stick || box.scrollHeight - box.scrollTop - box.clientHeight < 80;
        const ms = store.list('chat_messages').filter((m) => m.channelId === cur).sort((a, b) => (a.at || '').localeCompare(b.at || ''));
        let lastDay = '', lastWho = '', lastAt = 0;
        box.innerHTML = ms.length ? ms.map((m) => {
          const day = ui.ymd(new Date(m.at)); let h = '';
          if (day !== lastDay) { h += `<div class="day">${day === ui.today() ? 'Today' : e(ui.fmtDate(day))}</div>`; lastWho = ''; }
          const t = new Date(m.at).getTime(); const cont = m.author === lastWho && t - lastAt < 5 * 60e3;
          lastDay = day; lastWho = m.author; lastAt = t;
          const time = new Date(m.at); const hm = String(time.getHours()).padStart(2, '0') + ':' + String(time.getMinutes()).padStart(2, '0');
          return h + `<div class="msg ${cont ? 'cont' : ''}" data-id="${e(m.id)}">${ui.avatar(m.author)}<div style="flex:1">${cont ? '' : `<div class="who">${e(ui.personName(m.author))}<span class="when">${hm}</span></div>`}<div class="tx">${fmt(m.text)}${m.edited ? ' <span class="muted small">(edited)</span>' : ''}</div></div>
            <div class="tools"><button class="btn sm" data-task="${e(m.id)}" title="Make a task from this message">Task</button>${m.author === ctx.me ? `<button class="btn sm" data-edit="${e(m.id)}">Edit</button><button class="btn sm danger" data-del="${e(m.id)}">Delete</button>` : ''}</div></div>`;
        }).join('') : `<div class="empty" style="margin-top:20px">This is the start of #${e(c.name)}.</div>`;
        if (atBottom) box.scrollTop = box.scrollHeight;
        box.querySelectorAll('[data-task]').forEach((b) => (b.onclick = () => { const m = store.get('chat_messages', b.dataset.task); ui.taskModal(null, { title: m.text.slice(0, 120), description: 'From #' + c.name + ', ' + ui.personName(m.author) + ':\n' + m.text, link: { module: 'chat', id: cur, label: '#' + c.name } }); }));
        box.querySelectorAll('[data-del]').forEach((b) => ui.confirmBtn(b, () => store.remove('chat_messages', b.dataset.del), 'Sure?'));
        box.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => { const m = store.get('chat_messages', b.dataset.edit); ui.modal({ title: 'Edit message', body: `<textarea name="text">${e(m.text)}</textarea>`, onSave(f) { const v = ui.formData(f).text; if (v) store.put('chat_messages', { id: m.id, text: v, edited: true }); } }); }));
        markSeen(cur);
      }
      function chanModal(c) {
        c = c || { order: chans().length };
        ui.modal({
          title: c.id ? 'Edit channel' : 'New channel',
          body: `<div class="form"><div class="field full"><label>Name</label><input name="name" required value="${e(c.name || '')}" placeholder="e.g. misomall"></div><div class="field full"><label>Topic</label><input name="topic" value="${e(c.topic || '')}"></div></div>`,
          onSave(f) { const d = ui.formData(f); d.name = d.name.toLowerCase().replace(/^#/, '').replace(/\s+/g, '-'); if (!d.name) return false; const s = store.put('chat_channels', Object.assign({}, c, d)); cur = s.id; drawAll(); },
          onDelete: c.id ? () => { store.list('chat_messages').filter((m) => m.channelId === c.id).forEach((m) => store.remove('chat_messages', m.id)); store.remove('chat_channels', c.id); cur = (chans()[0] || {}).id; drawAll(); } : null,
        });
      }
      function drawAll() { drawChans(); drawRoom(true); }
      el.querySelector('#nc').onclick = () => chanModal(null);
      const send = () => {
        const v = tx.value.trim(); if (!v || !cur) return;
        const saved = store.put('chat_messages', { channelId: cur, author: ctx.me, text: v, at: new Date().toISOString() });
        const ch = store.get('chat_channels', cur);
        people.forEach((p) => {
          const names = [p.name.split(' ')[0]].concat(p.ko ? [p.ko] : []).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
          if (new RegExp('@(' + names.join('|') + ')(?![\\w])', 'i').test(v)) ui.notify(p.id, { type: 'mention', text: ui.personName(ctx.me, true) + ' mentioned you in #' + (ch ? ch.name : 'chat') + ': ' + v.slice(0, 120), link: { coll: 'chat_messages', id: saved.id, href: 'chat/' + cur } });
        });
        tx.value = ''; tx.style.height = ''; drawRoom(true);
      };
      el.querySelector('.composer').onsubmit = (ev) => { ev.preventDefault(); send(); };
      tx.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); send(); } });
      tx.addEventListener('input', () => { tx.style.height = 'auto'; tx.style.height = Math.min(160, tx.scrollHeight) + 'px'; });
      drawAll();
      const offs = [store.on('chat_messages', () => { drawRoom(false); drawChans(); }), store.on('chat_channels', drawAll)];
      return () => offs.forEach((o) => o());
    },
    sample() {
      const now = Date.now(); const at = (min) => new Date(now - min * 60e3).toISOString();
      return {
        chat_channels: [
          { id: 'ch_general', name: 'general', topic: 'Company-wide news and questions', order: 0 },
          { id: 'ch_sales', name: 'sales', topic: 'Clinic accounts, openings and referrals', order: 1 },
          { id: 'ch_ops', name: 'operations', topic: 'Orders, warehouse, delivery, returns, month-end', order: 2 },
          { id: 'ch_mkt', name: 'marketing', topic: 'Equity Partners clinic marketing work', order: 3 },
          { id: 'ch_brand', name: 'brand-and-website', topic: 'Business cards, huguenot.co.kr, templates', order: 4 },
        ],
        chat_messages: [
          { id: 'cm1', channelId: 'ch_general', author: 'gscho', text: 'Welcome to Huguenot OS. Changsoo Park joins us on 9 Dec, please say hello.', at: at(60 * 26) },
          { id: 'cm2', channelId: 'ch_general', author: 'jack', text: 'Tasks, projects, goals, meeting notes, docs and these channels all live here now. Shout if anything is missing.', at: at(60 * 25) },
          { id: 'cm3', channelId: 'ch_ops', author: 'jwsong', text: 'Draft dispatch rules are in Docs > SOP library. @Gwangsu can you review before Thursday?', at: at(180) },
          { id: 'cm4', channelId: 'ch_ops', author: 'gscho', text: 'Will do today.', at: at(170) },
          { id: 'cm5', channelId: 'ch_brand', author: 'jack', text: 'Card layout v2 is ready for review. Need everyone’s title in English and Korean.', at: at(95) },
          { id: 'cm6', channelId: 'ch_sales', author: 'jwsong', text: 'Seolleung Forest clinic opening may slip to March. Keeping in touch.', at: at(40) },
        ],
      };
    },
  });
})();
