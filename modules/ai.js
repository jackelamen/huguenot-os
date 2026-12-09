/* Huguenot OS · AI (v2.0): meeting notes to suggestions.
   AI only suggests. The server (supabase/functions) reads meeting notes and writes ai_suggestions;
   a person answers each one here. Accepting creates the real task, decision line or CRM entry
   through the normal store, so permissions, proposals ("asks you to take"), notifications and the
   activity log work exactly as if the person had typed it.

   Collections (read rules in supabase/schema.sql, write rules in blockedReason() in app/core.js):
     ai_suggestions { kind: task|decision|crm_activity|crm_next, status: pending|accepted|edited|dismissed,
                      to, meetingId, meetingTitle, payload, needs[], confidence, source:{quote,via}, model, promptVersion,
                      reviewedBy, reviewedAt, reason, result:{coll,id} }   seen by `to` and admins
     ai_runs        one row per model call: tokens, costUsd, ok, error          admins
     ai_settings    'main' switches and budget (admins edit), 'pickup' last mail and Drive checks
     ai_intake      every note received by mail or Drive, imported or skipped      admins
   Exposes window.HHOS_AI for Meetings, Inbox and Settings. Route #ai is Settings > AI. */
(function () {
  'use strict';
  const H = () => window.HHOS;
  const U = () => H().ui;
  const S = () => H().store;
  const e = (s) => U().esc(s);
  const tr = (en, ko) => U().tr(en, ko);
  const ko = () => !!(window.HHOS_I18N && window.HHOS_I18N.lang === 'ko');
  const DEFAULTS = { enabled: true, meetings: true, intakeEmail: true, intakeDrive: true, insights: true, briefing: true, ask: true, monthlyBudgetUsd: 10, model: 'claude-haiku-5-5', inboxAddress: 'huguenothealthcare+notes@gmail.com', driveFolder: '회의록 수신함' };
  const SETUP_DOC = 'https://github.com/jackelamen/huguenot-os/blob/main/docs/ai-setup.md';

  function settings() { return Object.assign({}, DEFAULTS, S().get('ai_settings', 'main') || {}); }
  function pickup() { return S().get('ai_settings', 'pickup') || {}; }
  const shared = () => S().mode === 'supabase';
  function mine() { const me = H().me(); return S().list('ai_suggestions').filter((s) => s.to === me); }
  function pendingFor(meetingId) { return S().list('ai_suggestions').filter((s) => s.status === 'pending' && (!meetingId || s.meetingId === meetingId) && (s.to === H().me() || H().isAdmin())); }
  function myPending() { return mine().filter((s) => s.status === 'pending'); }
  const monthStart = () => { const k = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 7); return new Date(Date.parse(k + '-01T00:00:00+09:00')).toISOString(); };
  function spend() { const since = monthStart(); return S().list('ai_runs').filter((r) => String(r.at || '') >= since).reduce((a, r) => a + (Number(r.costUsd) || 0), 0); }
  const usd = (n) => '$' + (n < 10 ? n.toFixed(2) : n.toFixed(0));

  // ---------------------------------------------------------------- styles
  function css() {
    if (document.getElementById('ai-css')) return;
    const s = document.createElement('style'); s.id = 'ai-css';
    s.textContent = `
.ai-box{border:1px solid color-mix(in srgb,var(--violet) 28%,var(--line));border-radius:var(--radius);background:color-mix(in srgb,var(--violet-soft) 45%,var(--panel));padding:14px 16px}
.ai-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.ai-head h3{margin:0;font-size:15px;display:flex;align-items:center;gap:8px;margin-right:auto}
.ai-head h3 .ai-mark{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:7px;background:var(--violet);color:#fff}
.ai-head h3 em{font-style:normal;color:var(--violet);font-variant-numeric:tabular-nums}
.ai-lead{margin:8px 0 0;color:var(--muted);font-size:13px}
.ai-list{display:flex;flex-direction:column;gap:8px;margin-top:12px}
.ai-s{background:var(--panel);border:1px solid var(--line);border-radius:var(--r-sm);padding:12px 14px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 14px;align-items:start}
.ai-s .ai-k{font-size:12.5px;font-weight:650;color:var(--violet);display:block;margin-bottom:2px}
.ai-s .ai-t{font-weight:650;font-size:14.5px;line-height:1.35}
.ai-s .ai-en{display:block;font-size:12.5px;color:var(--muted);font-weight:500;margin-top:1px}
.ai-meta{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;font-size:12.5px;color:var(--muted);margin-top:6px}
.ai-meta .who{display:inline-flex;gap:5px;align-items:center;color:var(--ink);font-weight:600}
.ai-meta .need{color:var(--warn);font-weight:600}
.ai-q{grid-column:1/-1;margin:2px 0 0;padding:7px 10px;background:var(--panel2);border-radius:8px;font-size:12.5px;color:var(--muted);white-space:pre-wrap}
.ai-q b{font-weight:600;color:var(--ink);margin-right:6px}
.ai-acts{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.ai-why{grid-column:1/-1;display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:12.5px;color:var(--muted)}
.ai-done{margin-top:10px;font-size:12.5px;color:var(--muted)}
.ai-done summary{cursor:pointer}
.ai-done li{margin:4px 0}
.ai-group{margin-bottom:22px}
.ai-group > a{display:flex;gap:8px;align-items:baseline;text-decoration:none;margin-bottom:8px}
.ai-group > a b{font-size:15px}
.ai-src{display:inline-flex;gap:6px;align-items:center;font-size:12.5px;color:var(--muted);margin:-4px 0 2px}
.ai-imp textarea{min-height:240px;font-size:14px}
.ai-hint{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border-radius:var(--r-sm);background:var(--panel2);font-size:13px;color:var(--muted)}
.ai-hint code{font-size:12.5px;color:var(--ink);background:none;padding:0}
.ai-page .card{margin-bottom:20px}
.ai-sw{display:flex;align-items:flex-start;gap:12px;padding:12px 0;border-top:1px solid var(--line)}
.ai-sw:first-of-type{border-top:0;padding-top:0}
.ai-sw input[type=checkbox]{width:18px;height:18px;margin-top:2px;flex:none}
.ai-sw b{display:block;font-size:14px}
.ai-sw span{font-size:12.5px;color:var(--muted)}
.ai-log{display:flex;flex-direction:column}
.ai-log > div{display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:10px;align-items:center;padding:10px 0;border-top:1px solid var(--line);font-size:13.5px}
.ai-log > div:first-child{border-top:0}
.ai-log .ic{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;background:var(--panel2);color:var(--muted)}
.ai-log small{display:block;color:var(--muted);font-size:12.5px}
.ai-log time{font-size:12px;color:var(--muted);white-space:nowrap;text-align:right}
.ai-bar{height:8px;border-radius:99px;background:var(--panel2);overflow:hidden;margin-top:10px}
.ai-bar i{display:block;height:100%;background:var(--sky);border-radius:99px}
.ai-bar i.warn{background:var(--warn)}.ai-bar i.bad{background:var(--bad)}
@media(max-width:700px){.ai-s{grid-template-columns:minmax(0,1fr)}.ai-acts{justify-content:flex-start}}
`;
    document.head.appendChild(s);
  }

  // ---------------------------------------------------------------- calling the server
  const ERR = {
    ai_off: () => tr('AI is switched off in Settings > AI.', 'AI가 설정 > AI에서 꺼져 있습니다.'),
    feature_off: () => tr('Meeting suggestions are switched off in Settings > AI.', '회의 제안이 설정 > AI에서 꺼져 있습니다.'),
    budget: () => tr('AI paused: this month\'s budget is used up. An admin can raise it in Settings > AI.', 'AI 일시 중지: 이번 달 예산을 모두 사용했습니다. 관리자가 설정 > AI에서 늘릴 수 있습니다.'),
    no_notes: () => tr('Add or import the meeting notes first.', '먼저 회의록을 입력하거나 가져오세요.'),
    forbidden: () => tr('Only people in this meeting or an admin can run AI on it.', '이 회의 참석자나 관리자만 AI를 실행할 수 있습니다.'),
    auth: () => tr('Sign in again to use AI.', 'AI를 쓰려면 다시 로그인하세요.'),
    not_found: () => tr('That meeting no longer exists.', '회의가 삭제되었습니다.'),
    rate_limited: () => tr('The AI service is busy. Try again in a minute.', 'AI 서비스가 바쁩니다. 잠시 후 다시 시도하세요.'),
    refused: () => tr('The model declined to read these notes.', '모델이 이 회의록 읽기를 거절했습니다.'),
    no_key: () => tr('The AI key is not set up on the server yet.', '서버에 AI 키가 아직 설정되지 않았습니다.'),
  };
  /** Asks the server to read a meeting's notes. Returns { created } or null on failure (a toast explains). */
  async function run(meetingId, trigger) {
    const ui = U();
    if (!shared() || !H().supabase) { ui.toast(tr('AI reads notes on the shared site, not in demo mode.', 'AI는 데모 모드가 아닌 공유 사이트에서 회의록을 읽습니다.'), 'bad'); return null; }
    const st = settings();
    if (!st.enabled || !st.meetings) { ui.toast(tr('AI is switched off in Settings > AI.', 'AI가 설정 > AI에서 꺼져 있습니다.'), 'bad'); return null; }
    const { data, error } = await H().supabase.functions.invoke('ai-meeting-extract', { body: { meetingId, trigger: trigger || 'button' } });
    if (error) {
      let msg = tr('AI could not read the notes. Try again.', 'AI가 회의록을 읽지 못했습니다. 다시 시도하세요.');
      try { const b = await error.context.json(); if (b && b.error) msg = ERR[b.code] ? ERR[b.code]() : b.error; } catch (x) { /* keep the generic message */ }
      ui.toast(msg, 'bad'); return null;
    }
    const n = data && data.created || 0;
    ui.toast(n ? tr(`AI made ${n} suggestion${n === 1 ? '' : 's'}`, `AI 제안 ${n}건`) : tr('AI found nothing new to suggest', 'AI가 새로 제안할 내용이 없습니다'));
    return data;
  }

  // ---------------------------------------------------------------- answering a suggestion
  /** Public holidays and company closed days move to the next working day (HHOS_CAL); the server already skips weekends. */
  function workday(d) {
    const C = window.HHOS_CAL; if (!d || !C || !C.workingDays) return d || '';
    for (let i = 0; i < 14 && !C.workingDays(d, d); i++) d = U().addDays(d, 1);
    return d;
  }
  function answer(s, status, extra) {
    S().put('ai_suggestions', Object.assign({ id: s.id, status, reviewedBy: H().me(), reviewedAt: new Date().toISOString() }, extra || {}));
  }
  const KIND = {
    task: () => tr('Task', '작업'), decision: () => tr('Decision', '결정'),
    crm_activity: () => tr('CRM log', 'CRM 기록'), crm_next: () => tr('Next step', '다음 할 일'),
  };
  const textOf = (s) => { const p = s.payload || {}; return (ko() || !p.titleEn && !p.textEn ? p.title || p.text : p.titleEn || p.textEn) || p.title || p.text || ''; };
  const otherText = (s) => { const p = s.payload || {}; const main = textOf(s); const alt = ko() ? p.titleEn || p.textEn : p.title || p.text; return alt && alt !== main ? alt : ''; };

  /** Creates the real record. Returns a result {coll,id} or null when the store refused (the store shows why). */
  function apply(s, p) {
    const { store, ui } = { store: S(), ui: U() };
    const m = store.get('meetings', s.meetingId);
    if (s.kind === 'task') {
      const t = ui.addTask({ title: p.title, assignee: p.assignee || '', due: workday(p.due || ''), projectId: p.projectId || '', meetingId: s.meetingId, aiSuggestionId: s.id,
        link: m ? { module: 'meetings', id: m.id, label: m.title } : undefined });
      if (!t || !t.id || !store.get('tasks', t.id)) return null;
      if (m) store.put('meetings', { id: m.id, actions: (m.actions || []).concat([{ id: ui.uid(), text: p.title, assignee: p.assignee || '', due: t.due || '', taskId: t.id }]) });
      return { coll: 'tasks', id: t.id };
    }
    if (s.kind === 'decision') {
      if (!m) return null;
      const before = m.decisions || '';
      const saved = store.put('meetings', { id: m.id, decisions: (before.trim() ? before.replace(/\s+$/, '') + '\n' : '') + p.text });
      return saved.decisions !== before ? { coll: 'meetings', id: m.id } : null;
    }
    if (s.kind === 'crm_activity') {
      const a = store.put('crm_activities', { accountId: p.accountId, type: 'meeting', date: (m && m.date) || ui.today(), by: H().me(), text: p.text, meetingId: s.meetingId });
      return a && store.get('crm_activities', a.id) ? { coll: 'crm_activities', id: a.id } : null;
    }
    if (s.kind === 'crm_next') {
      const acc = store.get('crm_accounts', p.accountId); if (!acc) { ui.toast(tr('That account no longer exists', '해당 거래처가 없습니다'), 'bad'); return null; }
      const saved = store.put('crm_accounts', { id: acc.id, nextAction: p.text, nextDue: workday(p.due || '') });
      return saved.nextAction === p.text ? { coll: 'crm_accounts', id: acc.id } : null;
    }
    return null;
  }
  function accept(s, edited) {
    const p = Object.assign({}, s.payload || {}, edited || {});
    if (!edited) p[s.kind === 'task' ? 'title' : 'text'] = textOf(s); // created in the language the reviewer read
    const res = apply(s, p);
    if (!res) return false;
    answer(s, edited ? 'edited' : 'accepted', { result: res });
    const ui = U();
    if (s.kind === 'task' && p.assignee && p.assignee !== H().me() && !H().isAdmin()) ui.toast(tr(`Task created. ${ui.personName(p.assignee, true)} is asked to accept it.`, `작업을 만들었습니다. ${ui.personName(p.assignee, true)}님에게 수락을 요청했습니다.`));
    else ui.toast(tr('Done', '완료'));
    return true;
  }
  const REASONS = [['owner', 'Wrong owner', '담당자 틀림'], ['not_action', 'Not an action', '할 일 아님'], ['duplicate', 'Already done or listed', '이미 있음'], ['wrong', 'Not what was said', '내용이 틀림']];

  function editModal(s) {
    const ui = U(); const p = s.payload || {}; const store = S();
    const field = (label, html, full) => `<div class="field${full ? ' full' : ''}"><label>${e(label)}</label>${html}</div>`;
    let body = `<div class="form">`;
    if (s.kind === 'task') {
      body += field(tr('Task', '작업'), `<input name="title" required value="${e(textOf(s))}">`, true) +
        field(tr('Who', '담당자'), `<select name="assignee">${ui.personOptions(p.assignee, true)}</select>`) +
        field(tr('Due', '마감일'), `<input type="date" name="due" value="${e(p.due || '')}">`) +
        field(tr('Project', '프로젝트'), `<select name="projectId"><option value="">${e(tr('None', '없음'))}</option>${store.list('projects').map((x) => `<option value="${e(x.id)}"${x.id === p.projectId ? ' selected' : ''}>${e(x.name)}</option>`).join('')}</select>`);
    } else {
      body += field(KIND[s.kind](), `<textarea name="text" required style="min-height:90px">${e(textOf(s))}</textarea>`, true);
      if (s.kind === 'crm_next') body += field(tr('Due', '마감일'), `<input type="date" name="due" value="${e(p.due || '')}">`);
    }
    body += `<div class="field full"><blockquote class="ai-q"><b>${e(tr('From the notes', '회의록 원문'))}</b>${e(s.source && s.source.quote || '')}</blockquote></div></div>`;
    ui.modal({ title: tr('Check and accept', '확인 후 수락'), body, saveLabel: tr('Accept', '수락'),
      onSave(f) { const d = ui.formData(f); const out = s.kind === 'task' ? { title: d.title, assignee: d.assignee, due: d.due, projectId: d.projectId } : { text: d.text, due: d.due || '' }; return accept(s, out) ? undefined : false; } });
  }

  // ---------------------------------------------------------------- rendering
  function row(s) {
    const ui = U(); const p = s.payload || {}; const store = S();
    const mineToAnswer = s.to === H().me();
    const meta = [];
    if (s.kind === 'task') {
      meta.push(p.assignee ? `<span class="who">${ui.avatar(p.assignee)}${e(ui.personName(p.assignee, true))}</span>` : `<span class="need">${e(tr('Needs an owner', '담당자 필요'))}</span>`);
      meta.push(p.due ? `<span>${e(tr('Due', '마감'))} ${e(ui.fmtDate(p.due))}</span>` : `<span class="need">${e(tr('No date', '날짜 없음'))}</span>`);
      const pr = p.projectId && store.get('projects', p.projectId); if (pr) meta.push(`<span>${e(pr.name)}</span>`);
    }
    if (p.accountId) { const a = store.get('crm_accounts', p.accountId); if (a) meta.push(`<span>${ui.icon('crm', 13)} ${e(a.name)}</span>`); }
    if (s.kind === 'crm_next' && p.due) meta.push(`<span>${e(tr('Due', '마감'))} ${e(ui.fmtDate(p.due))}</span>`);
    if (s.confidence === 'low') meta.push(`<span class="need">${e(tr('Unsure', '확실하지 않음'))}</span>`);
    const alt = otherText(s);
    return `<div class="ai-s" data-sug="${e(s.id)}"><div><span class="ai-k">${e(KIND[s.kind] ? KIND[s.kind]() : s.kind)}</span><span class="ai-t">${e(textOf(s))}${alt ? `<span class="ai-en">${e(alt)}</span>` : ''}</span>${meta.length ? `<div class="ai-meta">${meta.join('')}</div>` : ''}</div>
      ${mineToAnswer ? `<div class="ai-acts"><button type="button" class="btn sm primary" data-acc>${e(tr('Accept', '수락'))}</button><button type="button" class="btn sm" data-edit>${e(tr('Edit', '수정'))}</button><button type="button" class="btn sm ghost" data-dis>${e(tr('Dismiss', '무시'))}</button></div>` : `<div class="ai-acts"><span class="small muted">${e(tr('For', '검토자'))} ${e(ui.personName(s.to, true))}</span></div>`}
      ${s.source && s.source.quote ? `<blockquote class="ai-q"><b>${e(tr('From the notes', '회의록 원문'))}</b>${e(s.source.quote)}</blockquote>` : ''}</div>`;
  }
  function bindRows(el) {
    el.querySelectorAll('[data-sug]').forEach((r) => {
      const s = S().get('ai_suggestions', r.dataset.sug); if (!s) return;
      const q = (sel) => r.querySelector(sel);
      if (q('[data-acc]')) q('[data-acc]').onclick = () => { if (s.kind === 'task' && !(s.payload || {}).title) return editModal(s); accept(s); };
      if (q('[data-edit]')) q('[data-edit]').onclick = () => editModal(s);
      if (q('[data-dis]')) q('[data-dis]').onclick = () => {
        const acts = q('.ai-acts'); acts.remove();
        r.insertAdjacentHTML('beforeend', `<div class="ai-why">${e(tr('Why not?', '무시하는 이유'))} ${REASONS.map(([v, en, k]) => `<button type="button" class="btn sm" data-r="${v}">${e(tr(en, k))}</button>`).join('')}<button type="button" class="btn sm ghost" data-r="">${e(tr('Skip', '건너뛰기'))}</button></div>`);
        r.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => answer(s, 'dismissed', { reason: b.dataset.r })));
      };
    });
  }
  function doneSummary(list) {
    const ui = U(); if (!list.length) return '';
    const n = (st) => list.filter((s) => s.status === st).length;
    const parts = [[n('accepted') + n('edited'), tr('accepted', '수락')], [n('dismissed'), tr('dismissed', '무시')]].filter(([c]) => c).map(([c, l]) => c + ' ' + l).join(', ');
    return `<details class="ai-done"><summary>${e(tr('Answered', '처리 완료'))}: ${e(parts)}</summary><ul>${list.map((s) => `<li>${s.status === 'dismissed' ? '<s>' : ''}${e(textOf(s))}${s.status === 'dismissed' ? '</s>' : ''} <span class="muted">· ${e(ui.personName(s.reviewedBy, true))}</span></li>`).join('')}</ul></details>`;
  }

  /** "Suggested by AI" on a meeting. Returns an unsubscribe function. */
  function panel(el, meetingId) {
    css();
    const draw = () => {
      const ui = U(); const m = S().get('meetings', meetingId); if (!m) { el.innerHTML = ''; return; }
      const all = S().list('ai_suggestions').filter((s) => s.meetingId === meetingId);
      const open = all.filter((s) => s.status === 'pending' && (s.to === H().me() || H().isAdmin()));
      const done = all.filter((s) => s.status !== 'pending' && s.status !== 'superseded');
      const st = settings(); const on = st.enabled && st.meetings;
      const canRun = H().isAdmin() || [m.owner, m.createdBy].concat(m.attendees || []).includes(H().me());
      const ready = open.filter((s) => s.to === H().me() && !(s.needs || []).length && s.confidence !== 'low');
      el.innerHTML = `<div class="ai-box"><div class="ai-head"><h3><span class="ai-mark">${ui.icon('spark', 14)}</span>${e(tr('Suggested by AI', 'AI 제안'))}${open.length ? ` <em>${open.length}</em>` : ''}</h3>
        ${ready.length > 1 ? `<button type="button" class="btn sm" data-all>${e(tr(`Accept the ${ready.length} complete ones`, `완전한 ${ready.length}건 모두 수락`))}</button>` : ''}
        ${on && canRun ? `<button type="button" class="btn sm${open.length ? '' : ' primary'}" data-run>${ui.icon('spark', 14)} ${e(all.length ? tr('Read notes again', '회의록 다시 읽기') : tr('Find action items', '할 일 찾기'))}</button>` : ''}</div>
        ${open.length ? `<div class="ai-list">${open.map(row).join('')}</div>` : `<p class="ai-lead">${e(!on ? tr('AI is switched off in Settings > AI.', 'AI가 설정 > AI에서 꺼져 있습니다.') : all.length ? tr('Nothing waiting. Every suggestion has an answer.', '대기 중인 제안이 없습니다.') : tr('AI reads the notes and suggests tasks, decisions and CRM updates, each with the line it came from. Nothing is created until you accept it.', 'AI가 회의록을 읽고 작업, 결정, CRM 기록을 제안합니다. 각 제안에는 근거가 된 문장이 함께 표시되며, 수락하기 전에는 아무것도 만들어지지 않습니다.'))}</p>`}
        ${doneSummary(done)}</div>`;
      bindRows(el);
      const rb = el.querySelector('[data-run]');
      if (rb) rb.onclick = async () => { rb.disabled = true; rb.textContent = tr('Reading notes…', '회의록 읽는 중…'); await run(meetingId, 'button'); if (el.isConnected) draw(); };
      const ab = el.querySelector('[data-all]');
      if (ab) ab.onclick = () => { ready.forEach((s) => accept(s)); };
    };
    draw();
    const off = [S().on('ai_suggestions', draw), S().on('ai_settings', draw)];
    return () => off.forEach((f) => f());
  }

  /** Inbox > AI suggestions: everything waiting on me, grouped by meeting. */
  function inboxList(el) {
    css();
    const ui = U(); const list = myPending();
    if (!list.length) { el.innerHTML = `<div class="empty" style="border:0">${e(tr('No AI suggestions waiting for you. When notes reach a meeting you own, what AI finds shows up here.', '검토할 AI 제안이 없습니다. 내가 주관한 회의에 회의록이 들어오면 AI가 찾은 내용이 여기에 표시됩니다.'))}</div>`; return; }
    const by = new Map(); list.forEach((s) => { if (!by.has(s.meetingId)) by.set(s.meetingId, []); by.get(s.meetingId).push(s); });
    el.innerHTML = `<div style="padding:18px">${Array.from(by.entries()).map(([mid, ss]) => { const m = S().get('meetings', mid); return `<div class="ai-group"><a href="#meetings/${e(mid)}"><b>${e(m ? m.title : ss[0].meetingTitle || tr('Meeting', '회의'))}</b><span class="small muted">${m && m.date ? e(ui.fmtDate(m.date)) : ''}</span></a><div class="ai-list" style="margin:0">${ss.map(row).join('')}</div></div>`; }).join('')}</div>`;
    bindRows(el);
  }

  /** Where a meeting's notes came from, under its title. */
  function sourceLine(m) {
    if (!m || !m.source) return '';
    const ui = U(); const v = m.source.via;
    const what = v === 'email' ? tr('Notes came from the notes inbox', '회의록 메일함에서 가져온 회의록') : v === 'drive' ? tr('Notes came from the Drive folder', '드라이브 폴더에서 가져온 회의록') : tr('Notes were pasted in', '붙여넣은 회의록');
    const url = ui.safeUrl ? ui.safeUrl(m.source.url || '') : '';
    return `<div class="ai-src">${ui.icon(v === 'drive' ? 'folder' : v === 'email' ? 'mail' : 'notes', 14)} ${e(what)}${m.source.importedAt ? ' · ' + e(ui.timeAgo(m.source.importedAt)) : ''}${url ? ` · <a href="${e(url)}" target="_blank" rel="noopener">${e(tr('Open file', '파일 열기'))}</a>` : ''}</div>`;
  }

  /** Meetings > Import notes. meeting = the open meeting or null. onDone(meetingId) opens it. */
  function importModal(meeting, onDone) {
    css();
    const ui = U(); const st = settings(); let target = meeting ? 'this' : 'new';
    const seg = () => meeting ? `<div class="field full"><label>${e(tr('Put the notes in', '회의록을 넣을 곳'))}</label><div class="seg" role="radiogroup">
      <button type="button" data-tg="this" class="${target === 'this' ? 'on' : ''}" role="radio" aria-checked="${target === 'this'}">${e(tr('This meeting', '이 회의'))}: ${e(meeting.title)}</button>
      <button type="button" data-tg="new" class="${target === 'new' ? 'on' : ''}" role="radio" aria-checked="${target === 'new'}">${e(tr('A new meeting', '새 회의'))}</button></div></div>` : '';
    const body = `<div class="form ai-imp"><div id="ai-tg" class="field full" style="display:contents">${seg()}</div>
      <div class="field full" data-new ${target === 'new' ? '' : 'style="display:none"'}><label>${e(tr('Meeting title', '회의 제목'))}</label><input name="title" placeholder="${e(tr('Leave empty to use the first line of the notes', '비워 두면 회의록 첫 줄을 씁니다'))}"></div>
      <div class="field" data-new ${target === 'new' ? '' : 'style="display:none"'}><label>${e(tr('Date', '날짜'))}</label><input type="date" name="date" value="${e(ui.today())}"></div>
      <div class="field full"><label>${e(tr('Notes', '회의록'))}</label><textarea name="notes" required placeholder="${e(tr('Paste the notes here. From Granola: open the note, Copy, then paste.', '회의록을 여기에 붙여넣으세요. Granola에서는 노트를 열고 복사한 뒤 붙여넣으면 됩니다.'))}"></textarea></div>
      ${st.enabled && st.meetings ? `<label class="field full" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="read" checked style="width:16px;height:16px"> <span style="font-size:13.5px;color:var(--ink);font-weight:500">${e(tr('Let AI suggest tasks and decisions from these notes', 'AI가 이 회의록에서 작업과 결정을 제안하기'))}</span></label>` : ''}
      <div class="field full"><div class="ai-hint">${ui.icon('mail', 16)}<span>${e(tr('Faster next time: in Granola, Share > Send via email to', '다음에는 더 빠르게: Granola에서 공유 > 이메일로 보내기, 받는 사람'))} <code data-no-i18n>${e(st.inboxAddress)}</code>. ${e(tr('Or drop the file in the Drive folder', '또는 드라이브 폴더에 파일을 넣으세요'))} <b data-no-i18n>${e(st.driveFolder)}</b>.</span></div></div></div>`;
    ui.modal({ title: tr('Import notes', '회의록 가져오기'), body, saveLabel: tr('Import', '가져오기'), wide: true,
      onSave(f) {
        const d = ui.formData(f); const text = String(d.notes || '').trim();
        if (text.length < 10) { ui.toast(tr('Paste the notes first', '먼저 회의록을 붙여넣으세요'), 'bad'); return false; }
        const me = H().me(); const source = { via: 'paste', importedAt: new Date().toISOString() };
        let m;
        if (target === 'this' && meeting) {
          const cur = S().get('meetings', meeting.id) || meeting; const old = String(cur.notes || '').trim();
          m = S().put('meetings', { id: cur.id, notes: old ? `${old}\n\n---\n**${tr('Imported notes', '가져온 회의록')} · ${ui.today()}**\n\n${text}` : text, source });
          if (m.notes === cur.notes) return false; // not allowed (the store said why)
        } else {
          const first = text.split('\n').map((l) => l.replace(/^[#*\-\s]+|\*+$/g, '').trim()).find(Boolean) || tr('Imported meeting', '가져온 회의');
          m = S().put('meetings', { title: String(d.title || '').trim() || first.slice(0, 80), type: 'other', date: d.date || ui.today(), time: '', attendees: [me], owner: me, agenda: '', notes: text, decisions: '', actions: [], imported: true, source });
        }
        if (onDone) onDone(m.id);
        if (d.read) setTimeout(() => run(m.id, 'paste'), 400); // after the meeting row reaches the server
      } });
    const ovs = document.querySelectorAll('.overlay'); const ov = ovs[ovs.length - 1];
    if (ov) ov.querySelectorAll('[data-tg]').forEach((b) => (b.onclick = () => {
      target = b.dataset.tg;
      ov.querySelectorAll('[data-tg]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); });
      ov.querySelectorAll('[data-new]').forEach((x) => (x.style.display = target === 'new' ? '' : 'none'));
    }));
  }

  /** Card on the Settings page. */
  function mountSettings(el) {
    if (!el) return; css();
    const ui = U(); const st = settings(); const sp = spend();
    const state = !st.enabled ? tr('Off', '꺼짐') : sp >= st.monthlyBudgetUsd ? tr('Paused: budget used up', '일시 중지: 예산 소진') : tr('On', '켜짐');
    el.innerHTML = `<div class="card"><div class="card-head"><h2>AI</h2><a class="btn sm" href="#ai">${e(H().isAdmin() ? tr('AI settings', 'AI 설정') : tr('See AI settings', 'AI 설정 보기'))}</a></div>
      <p class="small muted" style="margin:0">${e(tr('AI reads meeting notes and suggests tasks, decisions and CRM updates. A person accepts each one.', 'AI가 회의록을 읽고 작업, 결정, CRM 기록을 제안합니다. 각 제안은 사람이 수락합니다.'))} <b style="color:var(--ink)">${e(state)}</b>${H().isAdmin() && shared() ? ` · ${e(usd(sp))} ${e(tr('of', '/'))} ${e(usd(st.monthlyBudgetUsd))} ${e(tr('this month', '이번 달'))}` : ''}</p></div>`;
  }

  // ---------------------------------------------------------------- Settings > AI page
  const REASON_LABEL = { off: ['Switched off', '꺼져 있음'], unverified: ['Sender could not be verified', '보낸 사람 확인 실패'], unknown_sender: ['Not from a team member', '팀원이 보낸 것이 아님'], empty: ['No text found', '내용 없음'], too_long: ['Too long to read', '너무 김'], budget: ['AI budget used up', 'AI 예산 소진'] };
  function page(el, ctx) {
    css();
    const { ui, store } = ctx;
    const draw = () => {
      const st = settings(); const pk = pickup(); const admin = H().isAdmin(); const sp = spend();
      const since = monthStart();
      const runs = store.list('ai_runs').slice().sort((a, b) => String(b.at).localeCompare(String(a.at)));
      const monthRuns = runs.filter((r) => String(r.at) >= since && r.kind !== 'morning_brief');
      const sugs = store.list('ai_suggestions').filter((s) => String(s.at || '') >= since);
      const answered = sugs.filter((s) => s.status !== 'pending' && s.status !== 'superseded');
      const kept = answered.filter((s) => s.status === 'accepted' || s.status === 'edited').length;
      const pct = st.monthlyBudgetUsd > 0 ? Math.min(100, Math.round((sp / st.monthlyBudgetUsd) * 100)) : 100;
      const intake = store.list('ai_intake').slice().sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 30);
      const fig = (n, l) => `<div><span class="fig-n">${n}</span><span class="fig-l">${e(l)}</span></div>`;
      const sw = (k, en, koT, den, dko) => `<label class="ai-sw"><input type="checkbox" data-sw="${k}" ${st[k] ? 'checked' : ''} ${admin ? '' : 'disabled'}><span><b>${e(tr(en, koT))}</b><span>${e(tr(den, dko))}</span></span></label>`;
      const checked = (at) => at ? tr('checked', '확인') + ' ' + ui.timeAgo(at) : tr('not connected yet', '아직 연결 안 됨');
      const reasons = {}; answered.filter((s) => s.status === 'dismissed').forEach((s) => { const k = s.reason || 'none'; reasons[k] = (reasons[k] || 0) + 1; });
      el.innerHTML = `<div class="ai-page"><div class="page-head"><div><a href="#settings/ai" class="small muted" style="text-decoration:none">${e(tr('Settings', '설정'))}</a><h1>AI</h1></div></div>
        ${!shared() ? `<div class="card"><p class="small" style="margin:0"><span class="pill warn">${e(tr('Demo mode', '데모 모드'))}</span> ${e(tr('AI runs on the shared site only. The suggestions you see in the demo are sample data.', 'AI는 공유 사이트에서만 동작합니다. 데모의 제안은 샘플 데이터입니다.'))}</p></div>` : ''}
        <div class="figs">${fig(e(usd(sp)), tr(`spent of ${usd(st.monthlyBudgetUsd)} this month`, `이번 달 사용 (예산 ${usd(st.monthlyBudgetUsd)})`))}${fig(monthRuns.length, tr('Notes read this month', '이번 달 읽은 회의록'))}${fig(sugs.length, tr('Suggestions made', '만든 제안'))}${fig(answered.length ? Math.round((kept / answered.length) * 100) + '%' : '–', tr('Accepted, of answered', '처리한 제안 중 수락'))}</div>
        <div class="card"><div class="card-head"><h2>${e(tr('Switches', '사용 설정'))}</h2>${admin ? '' : `<span class="small muted">${e(tr('Admins change these', '관리자가 변경합니다'))}</span>`}</div>
          ${sw('enabled', 'AI on', 'AI 사용', 'Turns every AI feature on or off. Data already imported stays.', '모든 AI 기능을 켜거나 끕니다. 이미 가져온 데이터는 그대로 남습니다.')}
          ${sw('meetings', 'Meeting suggestions', '회의 제안', 'Read meeting notes and suggest tasks, decisions and CRM updates, each with the line it came from.', '회의록을 읽고 근거 문장과 함께 작업, 결정, CRM 기록을 제안합니다.')}
          ${sw('intakeEmail', 'Notes inbox (email)', '회의록 메일함', 'Pick up notes emailed to the notes inbox by a team member, every 5 minutes.', '팀원이 회의록 메일함으로 보낸 회의록을 5분마다 가져옵니다.')}
          ${sw('intakeDrive', 'Shared Drive folder', '공유 드라이브 폴더', 'Pick up notes files dropped in the shared folder, every 15 minutes.', '공유 폴더에 넣은 회의록 파일을 15분마다 가져옵니다.')}
          ${sw('insights', 'Needs attention (OS Insights)', '주의 필요 (OS 인사이트)', 'Plain rules check tasks, meetings, CRM, invoices, projects and goals every 15 minutes. No AI and no cost.', '15분마다 작업, 회의, CRM, 계산서, 프로젝트, 목표를 규칙으로 확인합니다. AI와 비용이 없습니다.')}
          ${sw('briefing', "Today's focus", '오늘의 핵심', 'At 07:50 on working days AI picks what matters most for each member and writes it up. Items tick off through the day. Off: the OS builds a plain list.', '영업일 07:50에 AI가 구성원마다 가장 중요한 일을 골라 정리합니다. 처리한 항목은 하루 동안 체크됩니다. 끄면 OS가 기본 목록을 만듭니다.')}
          ${sw('ask', 'Ask the OS', 'OS에 질문', 'Anyone can ask a question from the top bar. AI reads only the records that person can open and links every answer to them. Nothing is changed and questions are not stored.', '누구나 상단 바에서 질문할 수 있습니다. AI는 질문한 사람이 열 수 있는 기록만 읽고, 모든 답에 근거 기록을 연결합니다. 아무것도 바꾸지 않으며 질문은 저장되지 않습니다.')}
          <div class="ai-sw" style="align-items:center"><span style="flex:1"><b>${e(tr('Monthly budget', '월 예산'))}</b><span>${e(tr('AI stops for the month when this is reached. Admins are told at 80%.', '이 금액에 도달하면 그 달에는 AI가 멈춥니다. 80%에 도달하면 관리자에게 알립니다.'))}</span>
            <div class="ai-bar"><i class="${pct >= 100 ? 'bad' : pct >= 80 ? 'warn' : ''}" style="width:${pct}%"></i></div></span>
            <span class="row" style="gap:6px;flex-wrap:nowrap">$<input type="number" min="1" max="500" step="1" data-budget value="${e(st.monthlyBudgetUsd)}" ${admin ? '' : 'disabled'} style="width:90px" aria-label="${e(tr('Monthly budget in US dollars', '월 예산 (달러)'))}"></span></div>
        </div>
        <div data-ins-settings></div>
        <div class="card"><div class="card-head"><h2>${e(tr('Where notes come from', '회의록이 들어오는 곳'))}</h2><a class="btn sm ghost" href="${SETUP_DOC}" target="_blank" rel="noopener">${e(tr('Setup guide', '설정 안내'))}</a></div>
          <div class="ai-log">
            <div><span class="ic">${ui.icon('mail', 15)}</span><span><b>${e(tr('Email the notes', '메일로 보내기'))}</b> <code data-no-i18n>${e(st.inboxAddress)}</code><small>${e(tr('Granola: Share > Send via email. Only team members\' addresses are read.', 'Granola: 공유 > 이메일로 보내기. 팀원 주소에서 온 메일만 읽습니다.'))}</small></span><time>${e(checked(pk.email))}</time></div>
            <div><span class="ic">${ui.icon('folder', 15)}</span><span><b>${e(tr('Drop a file in Drive', '드라이브에 파일 넣기'))}</b> <span data-no-i18n>${e(st.driveFolder)}</span><small>${e(tr('Google Docs (Meet\'s Gemini notes), .txt, .md, .vtt, .docx or PDF.', 'Google 문서(Meet의 Gemini 메모), .txt, .md, .vtt, .docx, PDF.'))}</small></span><time>${e(checked(pk.drive))}</time></div>
            <div><span class="ic">${ui.icon('notes', 15)}</span><span><b>${e(tr('Paste in the OS', 'OS에 붙여넣기'))}</b><small>${e(tr('Meetings > Import notes.', '회의 > 회의록 가져오기.'))}</small></span><time><a href="#meetings">${e(tr('Open', '열기'))}</a></time></div>
          </div></div>
        ${admin ? `<div class="card"><div class="card-head"><h2>${e(tr('Received notes', '받은 회의록'))}</h2></div>${intake.length ? `<div class="ai-log">${intake.map((x) => {
            const why = REASON_LABEL[x.reason] || null; const ok = x.status === 'imported';
            const who = x.person ? ui.personName(x.person, true) : x.sender || '';
            return `<div><span class="ic">${ui.icon(x.source === 'drive' ? 'folder' : 'mail', 15)}</span><span>${ok && x.meetingId ? `<a href="#meetings/${e(x.meetingId)}"><b>${e(x.subject || tr('Untitled', '제목 없음'))}</b></a>` : `<b>${e(x.subject || tr('Untitled', '제목 없음'))}</b>`}<small>${e(who)} · ${ok ? (x.matched ? e(tr('added to an existing meeting', '기존 회의에 추가')) : e(tr('new meeting', '새 회의'))) + (x.created != null ? ' · ' + e(tr(`${x.created} suggestions`, `제안 ${x.created}건`)) : '') : `<span style="color:var(--warn)">${e(tr('Not imported', '가져오지 않음'))}: ${e(why ? tr(why[0], why[1]) : x.reason || x.status)}</span>`}${ok && why ? ` · <span style="color:var(--warn)">${e(tr('AI did not read it', 'AI가 읽지 않음'))}: ${e(tr(why[0], why[1]))}</span>` : ''}</small></span><time>${e(ui.timeAgo(x.at))}</time></div>`;
          }).join('')}</div>` : `<div class="empty">${e(tr('Nothing received yet.', '아직 받은 회의록이 없습니다.'))}</div>`}</div>
        <div class="card"><div class="card-head"><h2>${e(tr('Recent AI calls', '최근 AI 호출'))}</h2></div>${runs.length ? `<div class="ai-log">${runs.slice(0, 20).map((r) => { const m = r.meetingId && store.get('meetings', r.meetingId); return `<div><span class="ic" style="${r.ok ? '' : 'color:var(--bad)'}">${ui.icon('spark', 15)}</span><span><b>${e(m ? m.title : r.kind === 'morning_brief' ? tr(`Morning briefing for ${ui.personName(r.person, true)}`, `${ui.personName(r.person, true)} 아침 브리핑`) : r.kind === 'ask' ? tr(`Question from ${ui.personName(r.actor, true)}`, `${ui.personName(r.actor, true)}의 질문`) : r.kind || '')}</b><small>${r.ok ? e(r.kind === 'morning_brief' ? tr(`${r.created || 0} items`, `${r.created || 0}개 항목`) : r.kind === 'ask' ? tr(`${r.sources || 0} sources, ${r.rounds || 0} steps`, `근거 ${r.sources || 0}건, ${r.rounds || 0}단계`) : tr(`${r.created || 0} suggestions`, `제안 ${r.created || 0}건`)) + (r.dropped ? ' · ' + e(tr(`${r.dropped} left out for having no quote`, `근거 없는 ${r.dropped}건 제외`)) : '') : `<span style="color:var(--bad)">${e(r.error || r.code || 'error')}</span>`} · ${e(String((r.inputTokens || 0) + (r.outputTokens || 0)))} tokens · ${e('$' + (Number(r.costUsd) || 0).toFixed(4))}</small></span><time>${e(ui.timeAgo(r.at))}</time></div>`; }).join('')}</div>` : `<div class="empty">${e(tr('No AI calls yet.', '아직 AI 호출이 없습니다.'))}</div>`}
          ${Object.keys(reasons).length ? `<p class="small muted" style="margin:14px 0 0">${e(tr('Why suggestions were dismissed this month', '이번 달 제안을 무시한 이유'))}: ${Object.entries(reasons).map(([k, n]) => { const r = REASONS.find((x) => x[0] === k); return e(r ? tr(r[1], r[2]) : tr('no reason', '이유 없음')) + ' ' + n; }).join(', ')}</p>` : ''}
          <p class="small muted" style="margin:14px 0 0">${e(tr('Model', '모델'))}: <span data-no-i18n>${e(st.model)}</span>. ${e(tr('Meeting notes are sent to Anthropic\'s paid API, which does not train on them.', '회의록은 Anthropic 유료 API로 전송되며 학습에 사용되지 않습니다.'))}</p></div>` : ''}
      </div>`;
      const insEl = el.querySelector('[data-ins-settings]'); if (insEl && window.HHOS_INSIGHTS) HHOS_INSIGHTS.settingsCards(insEl);
      if (!admin) return;
      const save = (patch) => store.put('ai_settings', Object.assign({ id: 'main' }, patch));
      el.querySelectorAll('[data-sw]').forEach((c) => (c.onchange = () => save({ [c.dataset.sw]: c.checked })));
      const b = el.querySelector('[data-budget]'); if (b) b.onchange = () => { const v = Math.max(1, Math.min(500, Math.round(Number(b.value) || 10))); save({ monthlyBudgetUsd: v }); };
    };
    return ui.live(el, ['ai_settings', 'ai_runs', 'ai_intake', 'ai_suggestions', 'meetings', 'insights', 'ai_briefings'], draw);
  }

  HHOS.register({
    id: 'ai', label: 'AI', group: 'You', order: 95, icon: 'spark', hidden: true, // Settings > AI
    mount: page,
    // A few suggestions on the sample weekly meeting so the panel and Inbox are not empty in the demo.
    sample({ today, addDays }) {
      const at = new Date(Date.now() - 3 * 3600e3).toISOString(); const T = today();
      const s = (id, kind, payload, quote, extra) => Object.assign({ id: 'sug_s' + id, kind, status: 'pending', to: 'jack', meetingId: 'm1', meetingTitle: 'Weekly management meeting', payload, needs: [], confidence: 'high', source: { type: 'meeting', id: 'm1', quote, via: 'paste' }, model: 'claude-haiku-5-5', promptVersion: 'meeting-extract.v1', at, createdBy: 'ai' }, extra || {});
      return {
        ai_suggestions: [
          s(1, 'task', { title: '선릉숲 의원 개원일 확인', titleEn: 'Confirm the Seolleung Forest clinic opening date', assignee: 'gscho', due: addDays(T, 3), projectId: '', accountId: '' }, 'Seolleung Forest clinic opening date still unconfirmed', { confidence: 'medium' }),
          s(2, 'task', { title: '홈페이지 작업 시작', titleEn: 'Start on the website', assignee: '', due: '', projectId: 'prj_brand', accountId: '' }, 'Business cards are the top priority, then the website', { needs: ['assignee', 'due'], confidence: 'low' }),
          s(3, 'decision', { text: '명함 제작을 최우선으로 진행', textEn: 'Business cards come first, then the website' }, 'Business cards are the top priority, then the website'),
        ],
        ai_settings: [{ id: 'main', ...DEFAULTS }],
      };
    },
  });

  window.HHOS_AI = { settings, run, panel, inboxList, importModal, sourceLine, mountSettings, myPending, pendingFor };
})();
