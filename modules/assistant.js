/* Huguenot OS · My assistant (AI v2.3). Every person has their own assistant in the Ask panel
   (modules/ask.js). This module keeps its soul (name, voice, how it works) and memory (facts the person
   chose to save), runs the actions it proposes once the person confirms them, and draws the
   Settings > My assistant page (#assistant).

   Privacy: soul and memory live in public.assistant_notes, readable and writable only by their owner
   (admins included: they cannot open anyone else's). Demo mode keeps them in this browser.
   Writes from a confirmed proposal go through store.put, so the normal rules apply (blockedReason here,
   records_guard in the database) and the people affected are notified as usual.
   Shared rules (defaults, checks) are in supabase/functions/_shared/assistant.js.
   Exposes window.HHOS_ASSISTANT. */
(function () {
  'use strict';
  const H = () => window.HHOS;
  const U = () => H().ui;
  const S = () => H().store;
  const e = (s) => U().esc(s);
  const tr = (en, ko) => U().tr(en, ko);
  const ko = () => !!(window.HHOS_I18N && window.HHOS_I18N.lang === 'ko');
  const shared = () => S().mode === 'supabase' && !!H().supabase;
  const LS = () => 'hhos_asst_' + (H().me() || 'anon');
  const RULES_URL = 'supabase/functions/_shared/assistant.js';

  let P = null; let loading = null;
  function rules() {
    if (P) return Promise.resolve(P);
    if (!loading) loading = import(new URL(RULES_URL, document.baseURI).href).then((m) => (P = m)).catch((err) => { console.error('assistant rules', err); loading = null; return null; });
    return loading;
  }

  // ---------------------------------------------------------------- data (private to the person)
  // state.saved: the soul as saved (blank fields use defaults). state.memories: [{ id, text, at, source }].
  const state = { who: '', saved: null, soulId: '', memories: [], loaded: false, missing: false, error: '' };
  const subs = new Set();
  const emit = () => subs.forEach((fn) => { try { fn(); } catch (err) { console.error(err); } });
  function lsRead() { try { return JSON.parse(localStorage.getItem(LS()) || '{}'); } catch { return {}; } }
  function lsWrite() { try { localStorage.setItem(LS(), JSON.stringify({ soul: state.saved, memories: state.memories })); } catch {} }

  async function load(force) {
    await rules();
    const who = H().me() || '';
    if (state.loaded && !force && state.who === who) return state;
    Object.assign(state, { who, saved: null, soulId: '', memories: [], missing: false, error: '' });
    if (!shared()) { const d = lsRead(); state.saved = d.soul || null; state.memories = Array.isArray(d.memories) ? d.memories : []; }
    else {
      const { data, error } = await H().supabase.from('assistant_notes').select('id,kind,data,created_at').eq('person_id', who);
      if (error) { state.missing = /assistant_notes|does not exist|schema cache/i.test(error.message || ''); state.error = error.message || 'error'; }
      else {
        (data || []).forEach((r) => {
          if (r.kind === 'soul') { state.saved = r.data || {}; state.soulId = r.id; }
          else if (r.kind === 'memory') state.memories.push({ id: r.id, text: (r.data && r.data.text) || '', source: (r.data && r.data.source) || 'manual', at: r.created_at });
        });
      }
    }
    state.memories.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
    state.loaded = true; emit();
    return state;
  }
  function lang() { return ko() ? 'ko' : 'en'; }
  /** The soul as it is used now: saved fields, defaults for the rest. */
  function soul() { const me = H().person(H().me()) || { id: H().me() }; if (!P) return { name: tr('Ari', '아리'), tone: 'warm' }; return P.soulFor(state.saved, me, P.answerLang(state.saved, lang())); }
  function notReady() { return state.missing ? tr('Your assistant is not set up on the server yet. An admin needs to run the setup SQL (ai-v2.3-assistant.sql).', '서버에 비서 설정이 아직 없습니다. 관리자가 설정 SQL(ai-v2.3-assistant.sql)을 실행해야 합니다.') : state.error; }

  async function saveSoul(patch, replace) {
    await load();
    const next = P.cleanSoul(Object.assign({}, replace ? {} : state.saved || {}, patch || {}));
    if (!shared()) { state.saved = next; lsWrite(); emit(); return true; }
    const q = state.soulId
      ? H().supabase.from('assistant_notes').update({ data: next }).eq('id', state.soulId).select('id').single()
      : H().supabase.from('assistant_notes').insert({ kind: 'soul', person_id: state.who, data: next }).select('id').single();
    const { data, error } = await q;
    if (error) { U().toast(notReady() || error.message, 'bad'); return false; }
    state.saved = next; state.soulId = data.id; emit(); return true;
  }
  async function addMemory(text, source) {
    await load();
    const t = P.cleanMemory(text); if (!t) return false;
    if (state.memories.some((m) => m.text.toLowerCase() === t.toLowerCase())) return true;
    if (state.memories.length >= P.MEMORY_MAX) { U().toast(tr('Your assistant can keep 200 memories. Delete some first.', '비서는 기억을 200개까지 저장합니다. 먼저 몇 개를 지우세요.'), 'bad'); return false; }
    const row = { id: U().uid(), text: t, source: source || 'manual', at: new Date().toISOString() };
    if (shared()) {
      const { data, error } = await H().supabase.from('assistant_notes').insert({ kind: 'memory', person_id: state.who, data: { text: t, source: row.source } }).select('id,created_at').single();
      if (error) { U().toast(notReady() || error.message, 'bad'); return false; }
      row.id = data.id; row.at = data.created_at;
    }
    state.memories.unshift(row); if (!shared()) lsWrite(); emit(); return true;
  }
  async function editMemory(id, text) {
    const m = state.memories.find((x) => x.id === id); const t = P.cleanMemory(text); if (!m || !t) return false;
    if (shared()) { const { error } = await H().supabase.from('assistant_notes').update({ data: { text: t, source: m.source } }).eq('id', id); if (error) { U().toast(error.message, 'bad'); return false; } }
    m.text = t; if (!shared()) lsWrite(); emit(); return true;
  }
  async function removeMemory(id) {
    if (shared()) { const { error } = await H().supabase.from('assistant_notes').delete().eq('id', id); if (error) { U().toast(error.message, 'bad'); return false; } }
    state.memories = state.memories.filter((x) => x.id !== id); if (!shared()) lsWrite(); emit(); return true;
  }
  async function forgetAll() {
    if (shared()) { const { error } = await H().supabase.from('assistant_notes').delete().eq('person_id', state.who).eq('kind', 'memory'); if (error) { U().toast(error.message, 'bad'); return false; } }
    state.memories = []; if (!shared()) lsWrite(); emit(); return true;
  }

  // ---------------------------------------------------------------- confirmed proposals
  const STATUS = { backlog: ['Backlog', '백로그'], todo: ['To do', '할 일'], doing: ['In progress', '진행 중'], review: ['Review', '검토'], done: ['Done', '완료'] };
  const PRIO = { low: ['Low', '낮음'], med: ['Medium', '보통'], high: ['High', '높음'] };
  const ACT = { call: ['Call', '전화'], visit: ['Visit', '방문'], meeting: ['Meeting', '미팅'], email: ['Email', '이메일'], note: ['Note', '메모'], order: ['Order', '주문'] };
  const FIELD = { name: ['Name', '이름'], addressAs: ['Calls you', '부르는 호칭'], tone: ['Tone', '말투'], language: ['Language', '언어'], personality: ['Personality', '성격'], workingStyle: ['How it works', '일하는 방식'], values: ['Values', '가치'] };
  const L = (pair) => (pair ? tr(pair[0], pair[1]) : '');
  const dayText = (d) => (d ? U().fmtDate(d) : '');

  /** Label, icon, detail lines and button text for a proposal card. */
  function describe(p) {
    const K = { task: ['New task', '새 할 일', 'check', 'Add task', '할 일 추가'], reminder: ['Reminder', '알림', 'bell', 'Set reminder', '알림 설정'], task_update: ['Change task', '할 일 변경', 'edit', 'Change it', '변경하기'], crm_log: ['CRM note', 'CRM 기록', 'crm', 'Log it', '기록하기'], memory: ['Remember this?', '기억할까요?', 'spark', 'Remember', '기억하기'], soul: ['Assistant setting', '비서 설정', 'settings', 'Change it', '변경하기'], request: ['Ask a teammate', '동료에게 요청', 'users', 'Send request', '요청 보내기'] }[p.kind] || [p.kind, p.kind, 'dot', 'OK', '확인'];
    const lines = [];
    const proj = p.projectId && S().get('projects', p.projectId); const acct = p.accountId && S().get('crm_accounts', p.accountId);
    let title = p.title || p.text || '';
    if (p.kind === 'task') {
      if (p.to) lines.push(tr('For ', '담당: ') + U().personName(p.to, true) + (H().isAdmin() ? tr(' (they are notified)', ' (상대에게 알림)') : tr(' (they accept first)', ' (상대가 수락해야 함)')));
      if (p.due) lines.push(tr('Due ', '기한 ') + dayText(p.due));
      if (proj) lines.push(proj.name);
      if (acct) lines.push(acct.name);
      if (p.priority && p.priority !== 'med') lines.push(L(PRIO[p.priority]));
      if (p.description) lines.push(p.description);
    } else if (p.kind === 'reminder') lines.push(window.HHOS_REMIND ? window.HHOS_REMIND.label(p.due, p.time || '09:00') : dayText(p.due) + ' ' + (p.time || '09:00'));
    else if (p.kind === 'task_update') {
      const b = p.before || {};
      if (p.patch.status) lines.push(L(STATUS[b.status]) + ' → ' + L(STATUS[p.patch.status]));
      if (p.patch.due) lines.push(tr('Due ', '기한 ') + (b.due ? dayText(b.due) + ' → ' : '') + dayText(p.patch.due));
      if (p.patch.priority) lines.push(L(PRIO[b.priority]) + ' → ' + L(PRIO[p.patch.priority]));
    } else if (p.kind === 'crm_log') {
      title = (acct && acct.name) || p.account || '';
      lines.push(L(ACT[p.type]) + ' · ' + dayText(p.date) + ': ' + p.text);
      if (p.nextAction) lines.push(tr('Next: ', '다음 할 일: ') + p.nextAction + (p.nextDue ? ' (' + dayText(p.nextDue) + ')' : ''));
    } else if (p.kind === 'soul') {
      title = L(FIELD[p.field]);
      const v = p.field === 'tone' && P && P.TONES[p.value] ? tr(P.TONES[p.value].en, P.TONES[p.value].ko) : p.field === 'language' && P && P.LANGS[p.value] ? L(P.LANGS[p.value]) : p.value;
      lines.push(v);
    } else if (p.kind === 'request') { title = U().personName(p.to, true); lines.push(p.text); }
    return { label: tr(K[0], K[1]), icon: K[2], go: tr(K[3], K[4]), title, lines };
  }

  /** Runs a confirmed proposal as the signed-in person. Returns { ok, msg, link }. */
  async function apply(p) {
    const st = S(); const me = H().me(); const ui = U();
    const saved = (coll, row) => { const r = st.put(coll, row); return r && r.id && st.get(coll, r.id) ? r : null; };
    if (p.kind === 'reminder' && window.HHOS_REMIND) {
      const R = window.HHOS_REMIND; const taskId = p.taskId && st.get('tasks', p.taskId) ? p.taskId : '';
      const r = R.add({ text: p.title, date: p.due, time: p.time || '09:00', taskId, source: 'assistant' }); if (!r) return { ok: false };
      return { ok: true, msg: (ko() ? '알려 드릴게요: ' + R.label(r.date, r.time) : 'I will remind you ' + R.label(r.date, r.time).replace(/^(Today|Tomorrow)/, (m) => m.toLowerCase())), reminderId: r.id, link: { tab: 'reminders' } };
    }
    if (p.kind === 'task' || p.kind === 'reminder') {
      const row = { title: p.title, status: 'todo', priority: p.priority || 'med', due: p.due || '', assignee: p.kind === 'task' && p.to ? p.to : me, createdBy: me, viaAssistant: true };
      if (p.description) row.description = p.description;
      if (p.projectId && st.get('projects', p.projectId)) row.projectId = p.projectId;
      if (p.accountId && st.get('crm_accounts', p.accountId)) row.accountId = p.accountId;
      if (p.kind === 'reminder') row.reminder = true;
      const r = saved('tasks', row); if (!r) return { ok: false };
      const given = r.assignee && r.assignee !== me ? ui.personName(r.assignee, true) : '';
      return { ok: true, msg: given ? tr('Given to ' + given + '. They were notified.', given + '님에게 맡기고 알렸습니다') : r.proposedAssignee ? tr('Sent to ' + ui.personName(r.proposedAssignee, true) + ' to accept', ui.personName(r.proposedAssignee, true) + '님에게 수락 요청을 보냈습니다') : p.kind === 'reminder' ? tr('Reminder set', '알림을 설정했습니다') : tr('Task added', '할 일을 추가했습니다'), link: { coll: 'tasks', id: r.id } };
    }
    if (p.kind === 'task_update') {
      const t = st.get('tasks', p.taskId); if (!t) return { ok: false, msg: tr('That task no longer exists', '그 할 일이 없습니다') };
      if (!ui.canEdit(t, 'tasks')) return { ok: false, msg: tr('Only ' + ui.ownerText(t) + ' or an admin can change this task', ui.ownerText(t) + ' 또는 관리자만 변경할 수 있습니다') };
      const patch = Object.assign({ id: t.id }, p.patch);
      if (p.patch.status === 'done' && t.status !== 'done') Object.assign(patch, { doneAt: new Date().toISOString(), prevStatus: t.status });
      if (!saved('tasks', patch)) return { ok: false };
      return { ok: true, msg: tr('Task changed', '할 일을 변경했습니다'), link: { coll: 'tasks', id: t.id } };
    }
    if (p.kind === 'crm_log') {
      const a = st.get('crm_accounts', p.accountId); if (!a) return { ok: false, msg: tr('That account no longer exists', '그 거래처가 없습니다') };
      if (!saved('crm_activities', { accountId: a.id, type: p.type || 'note', text: p.text, date: p.date || ui.today(), by: me })) return { ok: false };
      let msg = tr('Logged on ' + a.name, a.name + '에 기록했습니다');
      if (p.nextAction) {
        if (ui.canEdit(a, 'crm_accounts')) st.put('crm_accounts', { id: a.id, nextAction: p.nextAction, nextDue: p.nextDue || a.nextDue || '' });
        else msg += tr('. Next action not changed: the account belongs to ' + ui.ownerText(a) + '.', '. 다음 할 일은 담당자(' + ui.ownerText(a) + ')만 바꿀 수 있어 변경하지 않았습니다.');
      }
      return { ok: true, msg, link: { coll: 'crm_accounts', id: a.id, href: 'crm/' + a.id } };
    }
    if (p.kind === 'memory') return (await addMemory(p.text, 'chat')) ? { ok: true, msg: tr('Saved to memory', '기억에 저장했습니다'), link: { href: 'assistant' } } : { ok: false };
    if (p.kind === 'soul') return (await saveSoul({ [p.field]: p.value })) ? { ok: true, msg: tr('Assistant updated', '비서 설정을 바꿨습니다'), link: { href: 'assistant' } } : { ok: false };
    if (p.kind === 'request' && window.HHOS_ASSIST_REQ) return window.HHOS_ASSIST_REQ.send(p);
    return { ok: false };
  }

  // ---------------------------------------------------------------- look
  function css() {
    if (document.getElementById('asst-css')) return;
    const s = document.createElement('style'); s.id = 'asst-css';
    s.textContent = `
.ask-badge{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--bad);color:#fff;font-size:11px;font-weight:700;margin-left:2px}
.asst-mono{display:inline-block;flex:none;line-height:0;border-radius:32%}
.asst-mono svg{display:block}
.asst-eyes{transform-origin:20px 19px;transform-box:view-box;animation:asstblink 6s infinite}
@keyframes asstblink{0%,93%,100%{transform:scaleY(1)}95%{transform:scaleY(.12)}}
@media (prefers-reduced-motion:reduce){.asst-eyes{animation:none}}
.asst-page{max-width:1120px}
.asst-grid{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:20px;align-items:start}
@media (max-width:960px){.asst-grid{grid-template-columns:1fr}}
.asst-id{display:flex;align-items:center;gap:14px;margin-bottom:18px}
.asst-id b{font-size:20px;display:block;line-height:1.2}
.asst-id div span{color:var(--muted);font-size:13px}
.asst-form{display:grid;grid-template-columns:1fr 1fr;gap:14px 16px}
.asst-form .wide{grid-column:1/-1}
@media (max-width:600px){.asst-form{grid-template-columns:1fr}}
.asst-form textarea{min-height:76px;resize:vertical}
.asst-form .seg{display:flex}
.asst-form .seg>button{flex:1;justify-content:center}
.asst-private{display:flex;gap:8px;align-items:flex-start;font-size:13px;color:var(--muted);background:var(--violet-soft);border-radius:10px;padding:10px 12px;margin:0 0 18px}
.asst-private svg{color:var(--violet);flex:none;margin-top:1px}
.asst-add{display:flex;gap:8px;margin-bottom:12px}
.asst-add input{flex:1;min-width:0}
.asst-mem{list-style:none;margin:0;padding:0}
.asst-mem li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 10px;padding:10px 0;border-top:1px solid var(--line);align-items:start}
.asst-mem li:first-child{border-top:0}
.asst-mem .t{font-size:14px;line-height:1.45;overflow-wrap:anywhere}
.asst-mem .m{grid-column:1;font-size:12px;color:var(--muted)}
.asst-mem .a{grid-row:1/3;grid-column:2;display:flex;gap:2px}
.asst-mem input{width:100%}
.asst-empty{color:var(--muted);font-size:13.5px;line-height:1.5;margin:4px 0 0}
.asst-foot{display:flex;gap:8px;align-items:center;margin-top:18px;flex-wrap:wrap}
.asst-foot .sp{flex:1}
.asst-set{display:flex;align-items:center;gap:12px}
.asst-set p{margin:0;font-size:13.5px;color:var(--muted)}
.asst-set b{color:var(--ink)}
`;
    document.head.appendChild(s);
  }
  /** The assistant's face: a small rounded character on violet, used on the launcher, in the chat and in Settings.
      Eyes blink now and then (not with reduced motion). The name stays in text next to it. */
  function mono(size) {
    const sz = size || 26;
    return `<span class="asst-mono" style="width:${sz}px;height:${sz}px" aria-hidden="true"><svg viewBox="0 0 40 40" width="${sz}" height="${sz}"><rect width="40" height="40" rx="13" fill="var(--violet)"/><path d="M8 13c3-5 8-7 12-7s9 2 12 7" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="2" stroke-linecap="round"/><g class="asst-eyes"><rect x="12.4" y="15.5" width="4.4" height="7.4" rx="2.2" fill="#fff"/><rect x="23.2" y="15.5" width="4.4" height="7.4" rx="2.2" fill="#fff"/></g><path d="M15.2 27c2.9 2.3 6.7 2.3 9.6 0" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round"/></svg></span>`;
  }

  // ---------------------------------------------------------------- Settings card
  /** opts.alerts === false leaves out the reminder and meeting alert switches (Settings shows them under Notifications). */
  function mountSettings(el, opts) {
    if (!el) return; css();
    const alerts = !(opts && opts.alerts === false);
    const draw = () => {
      if (!el.isConnected && state.loaded) { subs.delete(draw); return; }
      const s = soul(); const n = state.memories.length;
      el.innerHTML = `<div class="card"><div class="card-head"><h2>${e(tr('My assistant', '내 비서'))}</h2><a class="btn sm" href="#assistant">${e(tr('Open', '열기'))}</a></div>
        <div class="asst-set">${mono(36)}<p><b>${e(s.name)}</b> · ${e(n ? tr(n + (n === 1 ? ' memory' : ' memories'), '기억 ' + n + '개') : tr('No memories yet', '아직 기억 없음'))}<br>${e(tr('Its name, voice and memory are private to you.', '이름, 말투, 기억은 나만 볼 수 있습니다.'))}</p></div>${alerts ? '<div data-alerts></div>' : ''}</div>`;
      if (alerts && window.HHOS_REMIND) window.HHOS_REMIND.mountSettings(el.querySelector('[data-alerts]'));
    };
    subs.add(draw); load().then(draw); draw();
  }

  // ---------------------------------------------------------------- #assistant page
  function page(el, ctx) {
    css();
    let draft = null; let editing = '';
    const draw = () => {
      if (!state.loaded) { el.innerHTML = `<div class="muted">${e(tr('Loading…', '불러오는 중…'))}</div>`; return; }
      const s = soul(); const d = draft || s; const viewer = H().account && H().account.role === 'viewer';
      const tones = P ? Object.entries(P.TONES) : []; const langs = P ? Object.entries(P.LANGS) : [];
      const ta = (name, label, hint) => `<div class="field wide"><label for="as-${name}">${e(label)}</label><textarea id="as-${name}" name="${name}" maxlength="600">${e(d[name] || '')}</textarea>${hint ? `<small class="muted">${e(hint)}</small>` : ''}</div>`;
      const mems = state.memories.map((m) => `<li data-id="${e(m.id)}">${editing === m.id ? `<input type="text" maxlength="300" value="${e(m.text)}" data-edit aria-label="${e(tr('Memory', '기억'))}">` : `<span class="t">${e(m.text)}</span>`}<span class="m">${e(m.source === 'chat' ? tr('From a conversation', '대화에서 저장') : tr('Added by you', '직접 추가'))} · ${e(U().timeAgo(m.at))}</span><span class="a">${editing === m.id ? `<button class="btn sm primary" data-save>${e(tr('Save', '저장'))}</button><button class="btn sm ghost" data-cancel>${e(tr('Cancel', '취소'))}</button>` : `<button class="btn ghost icon" data-ed aria-label="${e(tr('Edit', '수정'))}">${U().icon('edit', 15)}</button><button class="btn ghost icon" data-rm aria-label="${e(tr('Delete', '삭제'))}">${U().icon('trash', 15)}</button>`}</span></li>`).join('');
      el.innerHTML = `<div class="asst-page"><div class="page-head"><div><a href="#settings/assistant" class="small muted" style="text-decoration:none">${e(tr('Settings', '설정'))}</a><h1>${e(tr('My assistant', '내 비서'))}</h1><p>${e(tr('Your own assistant in the Ask panel. Shape who it is here, and see everything it remembers about you.', '질문 창에 있는 나만의 비서입니다. 어떤 비서인지 정하고, 나에 대해 기억하는 모든 것을 여기서 확인하세요.'))}</p></div><button class="btn primary" data-ask>${U().icon('spark', 15)}<span>${e(tr('Talk to ' + s.name, s.name + '에게 말하기'))}</span></button></div>
        ${state.error ? `<div class="asst-private" style="background:var(--warn-soft)">${U().icon('flag', 15)}<span>${e(notReady())}</span></div>` : ''}
        <div class="asst-grid">
          <form class="card" data-soul><div class="card-head"><h2>${e(tr('Soul', '성격과 말투'))}</h2></div>
            <div class="asst-id">${mono(48)}<div><b>${e(d.name)}</b><span>${e(tr('Calls you ', '나를 부르는 호칭: ') + (d.addressAs || '–'))}</span></div></div>
            <p class="asst-private">${U().icon('roles', 15)}<span>${e(tr('Private to you. Admins cannot see your assistant\'s soul or memory. It reads only what you can open, and writes nothing until you confirm.', '나만 볼 수 있습니다. 관리자도 내 비서의 성격과 기억을 볼 수 없습니다. 비서는 내가 열 수 있는 기록만 읽고, 내가 확인하기 전에는 아무것도 저장하지 않습니다.'))}</span></p>
            <div class="asst-form">
              <div class="field"><label for="as-name">${e(tr('Name', '이름'))}</label><input id="as-name" name="name" maxlength="24" value="${e(d.name)}"></div>
              <div class="field"><label for="as-addressAs">${e(tr('What it calls you', '나를 부르는 호칭'))}</label><input id="as-addressAs" name="addressAs" maxlength="40" value="${e(d.addressAs)}"></div>
              <div class="field wide"><label>${e(tr('Tone', '말투'))}</label><div class="seg" role="radiogroup">${tones.map(([k, t]) => `<button type="button" role="radio" aria-checked="${d.tone === k}" class="${d.tone === k ? 'on' : ''}" data-tone="${k}">${e(tr(t.en, t.ko))}</button>`).join('')}</div></div>
              <div class="field wide"><label>${e(tr('Answers in', '답변 언어'))}</label><div class="seg" role="radiogroup">${langs.map(([k, l]) => `<button type="button" role="radio" aria-checked="${d.language === k}" class="${d.language === k ? 'on' : ''}" data-lang="${k}">${e(L(l))}</button>`).join('')}</div></div>
              ${ta('personality', tr('Personality', '성격'), tr('Who it is, in a sentence or two.', '어떤 비서인지 한두 문장으로.'))}
              ${ta('workingStyle', tr('How it works for you', '일하는 방식'), tr('What it does first, how much detail, when to suggest next steps.', '무엇을 먼저 알려 줄지, 얼마나 자세히, 언제 다음 할 일을 제안할지.'))}
              ${ta('values', tr('Values', '가치'), '')}
            </div>
            <div class="asst-foot"><button class="btn primary" type="submit"${viewer ? ' disabled' : ''}>${e(tr('Save', '저장'))}</button>${draft ? `<span class="small muted">${e(tr('Unsaved changes', '저장하지 않은 변경'))}</span>` : ''}<span class="sp"></span><button class="btn ghost" type="button" data-reset>${e(tr('Reset to default', '기본값으로'))}</button></div>
          </form>
          <div class="card"><div class="card-head"><h2>${e(tr('Memory', '기억'))}</h2><span class="small muted">${e(state.memories.length ? tr(state.memories.length + ' saved', state.memories.length + '개 저장됨') : '')}</span></div>
            <form class="asst-add" data-add><input type="text" maxlength="300" placeholder="${e(tr('Add something it should know, e.g. I cover the Gangnam clinics', '알아야 할 것을 추가하세요. 예: 강남 지역 의원을 담당합니다'))}" aria-label="${e(tr('New memory', '새 기억'))}"><button class="btn" type="submit">${e(tr('Add', '추가'))}</button></form>
            ${state.memories.length ? `<ul class="asst-mem">${mems}</ul>` : `<p class="asst-empty">${e(tr('Nothing saved yet. When you tell your assistant something lasting, like how you like reports or which clinics you cover, it asks before remembering it.', '아직 저장된 것이 없습니다. 보고서 형식이나 담당 의원처럼 오래 쓸 내용을 말하면, 비서가 기억해도 되는지 먼저 묻습니다.'))}</p>`}
            ${state.memories.length ? `<div class="asst-foot"><span class="sp"></span><button class="btn ghost danger" data-forget>${e(tr('Forget everything', '모두 잊기'))}</button></div>` : ''}
          </div>
        </div></div>`;
      const f = el.querySelector('[data-soul]');
      const read = () => { const o = Object.assign({}, d); f.querySelectorAll('input[name],textarea[name]').forEach((x) => (o[x.name] = x.value)); return o; };
      f.addEventListener('input', () => { draft = read(); const sp = f.querySelector('.asst-foot .small'); if (!sp) { const x = document.createElement('span'); x.className = 'small muted'; x.textContent = tr('Unsaved changes', '저장하지 않은 변경'); f.querySelector('.asst-foot .btn.primary').after(x); } });
      f.querySelectorAll('[data-tone]').forEach((b) => (b.onclick = () => { draft = Object.assign(read(), { tone: b.dataset.tone }); draw(); }));
      f.querySelectorAll('[data-lang]').forEach((b) => (b.onclick = () => { draft = Object.assign(read(), { language: b.dataset.lang }); draw(); }));
      f.onsubmit = async (ev) => { ev.preventDefault(); if (await saveSoul(read(), true)) { draft = null; U().toast(tr('Saved', '저장했습니다')); draw(); } };
      U().confirmBtn(f.querySelector('[data-reset]'), async () => { if (await saveSoul({}, true)) { draft = null; U().toast(tr('Back to the default', '기본값으로 돌렸습니다')); draw(); } }, tr('Click again to reset', '한 번 더 누르면 초기화'));
      el.querySelector('[data-ask]').onclick = () => window.HHOS_ASK && window.HHOS_ASK.open();
      const add = el.querySelector('[data-add]');
      add.onsubmit = async (ev) => { ev.preventDefault(); const i = add.querySelector('input'); if (await addMemory(i.value, 'manual')) { i.value = ''; draw(); el.querySelector('[data-add] input').focus(); } };
      el.querySelectorAll('.asst-mem li').forEach((li) => {
        const id = li.dataset.id; const q = (s2) => li.querySelector(s2);
        if (q('[data-ed]')) q('[data-ed]').onclick = () => { editing = id; draw(); const i = el.querySelector('[data-edit]'); if (i) { i.focus(); i.select(); } };
        if (q('[data-rm]')) q('[data-rm]').onclick = () => removeMemory(id).then(draw);
        if (q('[data-cancel]')) q('[data-cancel]').onclick = () => { editing = ''; draw(); };
        if (q('[data-save]')) { const save = () => editMemory(id, q('[data-edit]').value).then(() => { editing = ''; draw(); }); q('[data-save]').onclick = save; q('[data-edit]').onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); save(); } if (ev.key === 'Escape') { editing = ''; draw(); } }; }
      });
      const fg = el.querySelector('[data-forget]'); if (fg) U().confirmBtn(fg, () => forgetAll().then(draw), tr('Click again to forget all', '한 번 더 누르면 모두 삭제'));
    };
    subs.add(draw);
    load().then(draw); draw();
    return () => subs.delete(draw);
  }

  // ---------------------------------------------------------------- step 2: assistant to assistant
  // asst_requests { from, to, text, status: open | answered | accepted | declined | withdrawn, at, answer, answeredAt, taskId, seenByFrom }
  // Seen only by the two people (database read rule). The sender's assistant drafts the request and the sender
  // sends it; the person asked is notified, their own assistant can draft the reply from what they can see, and
  // they review it before it goes back. Taking it on as a task makes it their own task (no proposal needed).
  const RQ = 'asst_requests';
  const nameOf = (id) => U().personName(id, true);
  const rqLink = (id) => ({ coll: RQ, id, ask: true, href: '' });
  const short = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
  const REQ = {
    incoming() { const me = H().me(); return S().list(RQ).filter((r) => r.to === me && r.status === 'open').sort((a, b) => String(a.at || '').localeCompare(String(b.at || ''))); },
    replies() { const me = H().me(); return S().list(RQ).filter((r) => r.from === me && ['answered', 'accepted', 'declined'].includes(r.status) && !r.seenByFrom).sort((a, b) => String(b.answeredAt || '').localeCompare(String(a.answeredAt || ''))); },
    waiting() { const me = H().me(); return S().list(RQ).filter((r) => r.from === me && r.status === 'open'); },
    count() { return REQ.incoming().length + REQ.replies().length; },
    send(p) {
      const me = H().me(); if (!p.to || p.to === me) return { ok: false };
      const r = S().put(RQ, { from: me, to: p.to, text: String(p.text || '').slice(0, 800), status: 'open', at: new Date().toISOString() });
      if (!r || !r.id || !S().get(RQ, r.id)) return { ok: false };
      U().notify(p.to, { type: 'request', text: nameOf(me) + '\'s assistant asks: ' + short(p.text, 140), textKo: nameOf(me) + '님의 비서가 묻습니다: ' + short(p.text, 140), link: rqLink(r.id) });
      return { ok: true, msg: tr('Sent to ' + nameOf(p.to) + '. Their reply will show here.', nameOf(p.to) + '님에게 보냈습니다. 답이 오면 여기에 보입니다.') };
    },
    answer(id, text) {
      const r = S().get(RQ, id); const t = String(text || '').trim().slice(0, 2000); if (!r || !t) return false;
      const s2 = S().put(RQ, { id, status: 'answered', answer: t, answeredAt: new Date().toISOString(), seenByFrom: false });
      if (!s2 || s2.status !== 'answered') return false;
      U().notify(r.from, { type: 'request', text: nameOf(H().me()) + ' answered your request: ' + short(t, 140), textKo: nameOf(H().me()) + '님이 요청에 답했습니다: ' + short(t, 140), link: rqLink(id) });
      return true;
    },
    take(id) {
      const r = S().get(RQ, id); if (!r) return null; const me = H().me();
      const t = S().put('tasks', { title: short(r.text, 120), description: tr('Asked by ' + nameOf(r.from) + ' through their assistant:\n', nameOf(r.from) + '님이 비서를 통해 요청:\n') + r.text, status: 'todo', priority: 'med', assignee: me, createdBy: me, viaAssistant: true });
      if (!t || !t.id) return null;
      S().put(RQ, { id, status: 'accepted', taskId: t.id, answeredAt: new Date().toISOString(), seenByFrom: false });
      U().notify(r.from, { type: 'request', text: nameOf(me) + ' took on your request as a task: ' + short(r.text, 120), textKo: nameOf(me) + '님이 요청을 할 일로 맡았습니다: ' + short(r.text, 120), link: rqLink(id) });
      return t;
    },
    decline(id) {
      const r = S().get(RQ, id); if (!r) return;
      S().put(RQ, { id, status: 'declined', answeredAt: new Date().toISOString(), seenByFrom: false });
      U().notify(r.from, { type: 'request', text: nameOf(H().me()) + ' could not help with: ' + short(r.text, 120), textKo: nameOf(H().me()) + '님이 이 요청은 어렵다고 했습니다: ' + short(r.text, 120), link: rqLink(id) });
    },
    seen(id) { S().put(RQ, { id, seenByFrom: true }); },
    withdraw(id) { S().put(RQ, { id, status: 'withdrawn' }); },
    /** The person's own assistant drafts a reply from the records they can see. Returns { text, sources } or { error }. */
    async draft(id) {
      if (!shared()) return { error: tr('Demo mode has no AI. Write the reply yourself.', '데모 모드에는 AI가 없습니다. 답을 직접 쓰세요.') };
      const { data, error } = await H().supabase.functions.invoke('ai-ask', { body: { requestId: id, question: tr('Draft my reply to this request.', '이 요청에 대한 내 답을 초안으로 써 줘.'), lang: ko() ? 'ko' : 'en' } });
      if (error) { let b = null; try { b = error.context && await error.context.json(); } catch {} return { error: (b && b.error) || tr('Could not draft a reply. Write it yourself or try again.', '초안을 만들지 못했습니다. 직접 쓰거나 다시 시도하세요.') }; }
      return { text: data.text || '', sources: data.sources || [] };
    },
  };
  window.HHOS_ASSIST_REQ = REQ;
  H().register({ id: 'assistant', label: 'My assistant', group: 'You', order: 96, icon: 'spark', hidden: true, mount: page });
  window.HHOS_ASSISTANT = { load, soul, mono, describe, apply, saveSoul, addMemory, removeMemory, mountSettings, get memories() { return state.memories.slice(); }, get ready() { return !!P; }, rules, subscribe: (fn) => { subs.add(fn); return () => subs.delete(fn); } };
  css();
})();
