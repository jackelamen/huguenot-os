/* Huguenot OS · each person's own assistant, as a chat (v2.3 assistant, chat look 9 Dec 2026).
   A round launcher with the assistant's face sits at the bottom right of every page; it opens a chat
   window with two tabs: Chat (questions, actions, requests from teammates) and Reminders (modules/reminders.js).
   The assistant has the name and voice the person gave it (modules/assistant.js) and can propose actions
   (task, task change, CRM note, memory, its own settings, a request to a teammate), shown as cards here;
   nothing is saved until the person confirms a card. Reminders are the exception: they are private to the
   person and touch nobody else, so "remind me at 3 PM" is set at once, with Undo.
   The message goes to the edge function ai-ask, which reads records with the asker's own sign-in
   (row-level security decides what it can see) and answers with numbered links to those records.
   Nothing is written except the usage row (ai_runs). Messages stay in this browser tab only
   (sessionStorage), so a shared computer does not keep them.
   Demo mode, AI switched off or the budget used up: reminders are read here without AI
   (supabase/functions/_shared/when.js) and the same search runs here (plainSearch in _shared/ask.js).
   Exposes window.HHOS_ASK { open(question | { tab, text, taskId }), close(), badge(), isOpen, tab, thread(), restore(t) }. */
(function () {
  'use strict';
  const H = () => window.HHOS;
  const U = () => H().ui;
  const S = () => H().store;
  const e = (s) => U().esc(s);
  const tr = (en, ko) => U().tr(en, ko);
  const ko = () => !!(window.HHOS_I18N && window.HHOS_I18N.lang === 'ko');
  const shared = () => S().mode === 'supabase';
  const TOOLS_URL = 'supabase/functions/_shared/ask.js';
  const KEY = () => 'hhos_ask_' + (H().me() || 'anon');
  const EXAMPLES = [
    ['What is overdue for me?', '나에게 기한이 지난 일은?'],
    ['Remind me at 3 PM to call the clinic', '오후 3시에 의원에 전화하라고 알려 줘'],
    ['Who is away next week?', '다음 주에 부재인 사람은?'],
    ['Remember that I prefer short bullet lists', '나는 짧은 목록 형식을 좋아한다고 기억해 줘'],
  ];
  const A = () => window.HHOS_ASSISTANT;
  const R = () => window.HHOS_ASSIST_REQ;
  const RM = () => window.HHOS_REMIND;
  const aName = () => (A() ? A().soul().name : tr('Ari', '아리'));
  const face = (n) => (A() ? A().mono(n) : '');
  const REMIND_RE = /\b(remind|reminder)\b|알려\s?줘|알려\s?주세요|알림|리마인드|상기시켜/i;
  let M = null; let loading = null;
  function tools() {
    if (M) return Promise.resolve(M);
    if (!loading) loading = import(new URL(TOOLS_URL, document.baseURI).href).then((m) => (M = m)).catch((err) => { console.error('ask tools', err); loading = null; return null; });
    return loading;
  }
  const stamp = (at) => { if (!at) return ''; const d = new Date(at); if (isNaN(d)) return ''; const k = new Date(d.getTime() + 9 * 3600e3); const h = k.getUTCHours(); const m = String(k.getUTCMinutes()).padStart(2, '0'); return `<time class="ask-at">${e(ko() ? `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${m}` : `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`)}</time>`; };

  // ---------------------------------------------------------------- state (this tab only)
  function thread() { try { return JSON.parse(sessionStorage.getItem(KEY()) || '[]'); } catch { return []; } }
  function save(t) { try { sessionStorage.setItem(KEY(), JSON.stringify(t.slice(-12))); } catch {} }
  let tab = 'chat';

  // ---------------------------------------------------------------- styles
  function css() {
    if (document.getElementById('ask-css')) return;
    const s = document.createElement('style'); s.id = 'ask-css';
    s.textContent = `
.ask-pane [hidden]{display:none!important}
.ask-fab{position:fixed;right:22px;bottom:22px;z-index:58;display:flex;align-items:center;gap:10px;flex-direction:row-reverse}
.ask-fab>button{all:unset;cursor:pointer;position:relative;width:58px;height:58px;border-radius:20px;display:grid;place-items:center;background:var(--panel);box-shadow:0 10px 28px rgba(20,24,40,.22),0 2px 6px rgba(20,24,40,.12);transition:transform .18s ease,box-shadow .18s ease}
.ask-fab>button:hover{transform:translateY(-2px);box-shadow:0 14px 32px rgba(20,24,40,.26),0 2px 6px rgba(20,24,40,.12)}
.ask-fab>button:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
.ask-fab .tip{background:var(--ink);color:var(--panel);font-size:13px;font-weight:600;padding:7px 12px;border-radius:10px;white-space:nowrap;opacity:0;transform:translateX(6px);transition:opacity .15s,transform .15s;pointer-events:none}
.ask-fab:hover .tip,.ask-fab>button:focus-visible+.tip{opacity:1;transform:none}
.ask-fab .ask-badge{position:absolute;top:-5px;right:-5px;min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:var(--brass);color:#fff;font-size:11.5px;font-weight:700;display:grid;place-items:center;box-shadow:0 0 0 2px var(--bg)}
.ask-fab.open .tip{display:none}
body.has-ask-fab .toasts{bottom:96px}
body.ask-open .toasts{right:440px}
@media (prefers-reduced-motion:reduce){.ask-fab>button{transition:none}}
.ask-pane{position:fixed;right:22px;bottom:92px;width:400px;height:min(660px,calc(100vh - 120px));background:var(--bg);z-index:61;display:flex;flex-direction:column;border-radius:20px;overflow:hidden;box-shadow:0 24px 60px rgba(20,24,40,.28),0 0 0 1px rgba(20,24,40,.06);transform-origin:bottom right;animation:askin .22s cubic-bezier(.2,.8,.2,1)}
@keyframes askin{from{opacity:0;transform:translateY(10px) scale(.97)}}
@media (prefers-reduced-motion:reduce){.ask-pane{animation:none}}
.ask-top{background:var(--panel);padding:14px 14px 0;border-bottom:1px solid var(--line)}
.ask-id{display:flex;align-items:center;gap:11px}
.ask-id .who2{min-width:0;margin-right:auto}
.ask-id .nm{display:block;font-size:16px;font-weight:700;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ask-id small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;align-items:center;gap:6px;font-size:12px;color:var(--muted);margin-top:2px}
.ask-id small i{width:7px;height:7px;border-radius:50%;background:var(--ok);flex:none}
.ask-av{position:relative;flex:none}
.ask-tabs{display:flex;gap:4px;margin-top:12px}
.ask-tabs button{all:unset;cursor:pointer;padding:9px 12px;font-size:13.5px;font-weight:600;color:var(--muted);border-bottom:2px solid transparent;display:flex;gap:6px;align-items:center}
.ask-tabs button[aria-selected=true]{color:var(--ink);border-bottom-color:var(--accent)}
.ask-tabs button:focus-visible{outline:2px solid var(--accent);outline-offset:-2px;border-radius:6px}
.ask-tabs b{min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--brass);color:#fff;font-size:11px;display:inline-grid;place-items:center}
.ask-tabs b.soft{background:var(--panel2);color:var(--muted);border:1px solid var(--line)}
.ask-body{flex:1;overflow:auto;padding:16px 14px;display:flex;flex-direction:column;gap:12px;scroll-behavior:smooth}
.ask-msg{display:flex;gap:8px;align-items:flex-end}
.ask-msg.me{justify-content:flex-end}
.ask-msg.bot .asst-mono{margin-bottom:18px}
.ask-col{display:flex;flex-direction:column;gap:3px;min-width:0;max-width:86%}
.ask-msg.me .ask-col{align-items:flex-end}
.ask-at{font-size:11px;color:var(--muted);padding:0 6px;font-variant-numeric:tabular-nums}
.ask-q{background:var(--accent);color:#fff;border-radius:18px 18px 6px 18px;padding:9px 14px;font-size:14px;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere}
.ask-a{background:var(--panel);border-radius:18px 18px 18px 6px;padding:11px 14px;box-shadow:var(--lift);font-size:14px;line-height:1.55;min-width:0}
.ask-a .ask-txt{white-space:pre-wrap;overflow-wrap:anywhere;word-break:keep-all}
.ask-a .ask-txt+.ask-src{margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}
.ask-a .ask-src+.ask-props,.ask-a .ask-txt+.ask-props{margin-top:10px}
.ask-a .ask-ref{all:unset;cursor:pointer;display:inline-grid;place-items:center;min-width:17px;height:17px;padding:0 3px;margin:0 1px;border-radius:5px;background:var(--violet-soft);color:var(--violet);font-size:11px;font-weight:700;vertical-align:2px;font-variant-numeric:tabular-nums}
.ask-a .ask-ref:hover,.ask-a .ask-ref:focus-visible{background:var(--violet);color:#fff}
.ask-a.miss{background:var(--panel2);box-shadow:none;border:1px dashed var(--line-2)}
.ask-src{display:flex;flex-direction:column;gap:2px}
.ask-src h4{margin:0 0 4px;font-size:12px;font-weight:650;color:var(--muted)}
.ask-src button{all:unset;cursor:pointer;display:grid;grid-template-columns:20px minmax(0,1fr) auto;gap:8px;align-items:baseline;padding:6px 8px;margin:0 -8px;border-radius:8px;font-size:13.5px}
.ask-src button:hover,.ask-src button:focus-visible{background:var(--panel2)}
.ask-src .n{color:var(--violet);font-weight:700;font-size:12px;font-variant-numeric:tabular-nums}
.ask-src .t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
.ask-src .k{color:var(--muted);font-size:12px;white-space:nowrap}
.ask-props{display:flex;flex-direction:column;gap:8px}
.ask-prop{border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--panel2)}
.ask-prop .h{display:flex;align-items:center;gap:6px;font-size:11.5px;font-weight:650;color:var(--violet)}
.ask-prop .h svg{flex:none}
.ask-prop .ti{font-weight:650;font-size:14px;margin-top:3px;overflow-wrap:anywhere}
.ask-prop .li{font-size:13px;color:var(--muted);margin-top:2px;overflow-wrap:anywhere;white-space:pre-wrap}
.ask-prop .why{font-size:12.5px;color:var(--muted);font-style:italic;margin-top:4px}
.ask-prop .bt{display:flex;gap:6px;margin-top:9px;flex-wrap:wrap}
.ask-prop.done{background:var(--panel)}
.ask-prop .res{display:flex;align-items:center;gap:6px;margin-top:8px;font-size:13px;font-weight:600;flex-wrap:wrap}
.ask-prop .res.ok{color:var(--ok)}
.ask-prop .res.no{color:var(--muted);font-weight:500}
.ask-prop .res.bad{color:var(--bad)}
.ask-prop .res button{all:unset;cursor:pointer;color:var(--accent);font-weight:600;margin-left:4px}
.ask-note{font-size:12.5px;color:var(--muted);margin-top:8px}
.ask-err{color:var(--bad)}
.ask-typing{display:inline-flex;gap:4px;align-items:center;background:var(--panel);border-radius:18px 18px 18px 6px;padding:13px 14px;box-shadow:var(--lift)}
.ask-typing i{width:7px;height:7px;border-radius:50%;background:var(--muted);opacity:.5;animation:askdot 1.2s ease-in-out infinite}
.ask-typing i:nth-child(2){animation-delay:.15s}.ask-typing i:nth-child(3){animation-delay:.3s}
@keyframes askdot{30%{opacity:1;transform:translateY(-3px)}}
@media (prefers-reduced-motion:reduce){.ask-typing i{animation:none}}
.ask-hello{display:flex;flex-direction:column;gap:10px;margin-top:auto}
.ask-chips{display:flex;flex-direction:column;align-items:flex-end;gap:6px;margin-top:6px}
.ask-chips button{all:unset;cursor:pointer;background:var(--panel);border:1px solid var(--line);border-radius:16px 16px 6px 16px;padding:8px 12px;font-size:13.5px;line-height:1.35;color:var(--accent);font-weight:550;max-width:86%}
.ask-chips button:hover,.ask-chips button:focus-visible{border-color:var(--accent);background:var(--accent-soft)}
.ask-rq{display:flex;flex-direction:column;gap:10px}
.ask-rq h3{margin:0;font-size:12px;font-weight:650;color:var(--muted);display:flex;align-items:center;gap:6px}
.ask-rq h3 b{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--brass);color:#fff;font-size:11px}
.ask-rc{background:var(--panel);border-radius:14px;padding:12px 14px;box-shadow:var(--lift)}
.ask-rc .rw{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--muted)}
.ask-rc .rw b{color:var(--ink);font-weight:650}
.ask-rc .rw .at{margin-left:auto;font-size:12px;white-space:nowrap}
.ask-rc .msg{font-size:14px;line-height:1.5;margin-top:8px;white-space:pre-wrap;overflow-wrap:anywhere}
.ask-rc .q{font-size:13px;color:var(--muted);margin-top:6px;white-space:pre-wrap;overflow-wrap:anywhere}
.ask-rc .bt{display:flex;gap:6px;margin-top:10px;flex-wrap:wrap}
.ask-rc textarea{width:100%;min-height:96px;margin-top:10px;padding:9px 11px;border:1px solid var(--line-2);border-radius:10px;font:inherit;font-size:14px;line-height:1.5;background:var(--bg);color:var(--ink);resize:vertical}
.ask-rc textarea:focus{outline:none;border-color:var(--violet)}
.ask-rc .note{font-size:12.5px;color:var(--muted);margin-top:6px}
.ask-rc .note.bad{color:var(--bad)}
.ask-div{height:1px;background:var(--line);margin:2px 0}
.ask-foot{background:var(--panel);padding:10px 12px calc(10px + env(safe-area-inset-bottom));display:flex;gap:8px;align-items:flex-end;border-top:1px solid var(--line)}
.ask-foot textarea{flex:1;resize:none;min-height:42px;max-height:140px;padding:10px 14px;border:1px solid var(--line-2);border-radius:21px;font:inherit;font-size:14.5px;background:var(--panel2);color:var(--ink)}
.ask-foot textarea:focus{outline:none;border-color:var(--accent);background:var(--panel)}
.ask-send{all:unset;cursor:pointer;width:42px;height:42px;border-radius:50%;background:var(--accent);color:#fff;display:grid;place-items:center;flex:none}
.ask-send:hover{filter:brightness(1.08)}
.ask-send:focus-visible{outline:3px solid var(--accent-soft);outline-offset:2px}
.ask-send[disabled]{opacity:.45;cursor:default}
.ask-rmd{flex:1;overflow:auto;padding:14px}
@media (max-width:600px){
  .ask-fab{right:14px;bottom:calc(14px + env(safe-area-inset-bottom))}
  .ask-fab>button{width:54px;height:54px;border-radius:18px}
  .ask-fab .tip{display:none}
  .ask-pane{inset:0;width:auto;height:auto;border-radius:0;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);box-sizing:border-box}
  .ask-fab.open{display:none}
  body.has-ask-fab .toasts{bottom:84px}
  body.ask-open .toasts{right:18px}
}
`;
    document.head.appendChild(s);
  }

  // ---------------------------------------------------------------- rendering
  function answerHtml(a, idx) {
    const refs = (a.text || '').split(/(\[\d+\])/g).map((part) => {
      const m = part.match(/^\[(\d+)\]$/);
      if (m && a.sources && a.sources[+m[1] - 1]) { const s = a.sources[+m[1] - 1]; return `<button class="ask-ref" data-a="${idx}" data-s="${+m[1] - 1}" title="${e(s.title)}" aria-label="${e(tr('Source', '근거') + ' ' + m[1] + ': ' + s.title)}">${m[1]}</button>`; }
      return e(part);
    }).join('');
    const src = (a.sources || []).length ? `<div class="ask-src"><h4>${e(a.plain ? tr('Matching records', '일치하는 기록') : tr('Based on', '근거 기록'))}</h4>${a.sources.map((s, i) => `<button data-a="${idx}" data-s="${i}"><span class="n">${i + 1}</span><span class="t">${e(s.title || s.id)}</span><span class="k">${e(ko() ? s.kindKo : s.kind)}</span></button>`).join('')}</div>` : '';
    const note = a.error ? `<div class="ask-note ask-err">${e(a.error)}</div>` : a.plain ? `<div class="ask-note">${e(a.plainWhy)}</div>` : '';
    const props = (a.proposals || []).length && A() ? `<div class="ask-props">${a.proposals.map((p, j) => propHtml(p, idx, j)).join('')}</div>` : '';
    return `<div class="ask-msg bot">${face(26)}<div class="ask-col"><div class="ask-a${(a.found === false && !props) || a.error ? ' miss' : ''}">${a.text ? `<div class="ask-txt">${refs}</div>` : ''}${src}${props}${note}</div>${stamp(a.at)}</div></div>`;
  }
  function propHtml(p, idx, j) {
    const d = A().describe(p); const st = p.state || '';
    const res = st === 'done' ? `<div class="res ok">${U().icon('check', 14)}<span>${e(p.msg || tr('Done', '완료'))}</span>${p.reminderId ? `<button data-undo="${idx}:${j}">${e(tr('Undo', '실행 취소'))}</button>` : ''}${p.link ? `<button data-open="${idx}:${j}">${e(p.link.tab ? tr('See reminders', '알림 보기') : tr('Open', '열기'))}</button>` : ''}</div>`
      : st === 'no' ? `<div class="res no">${e(p.kind === 'reminder' && p.undone ? tr('Reminder removed', '알림을 지웠습니다') : tr('Dismissed', '건너뜀'))}</div>`
      : st === 'bad' ? `<div class="res bad">${e(p.msg || tr('Could not save this.', '저장하지 못했습니다.'))}</div>` : '';
    return `<div class="ask-prop${st ? ' done' : ''}"><div class="h">${U().icon(d.icon, 13)}<span>${e(d.label)}</span></div>${d.title ? `<div class="ti">${e(d.title)}</div>` : ''}${p.kind === 'reminder' && st === 'done' ? '' : d.lines.map((l) => `<div class="li">${e(l)}</div>`).join('')}${p.why && !st ? `<div class="why">${e(p.why)}</div>` : ''}${st ? res : `<div class="bt"><button class="btn sm primary" data-go="${idx}:${j}">${e(d.go)}</button><button class="btn sm ghost" data-no="${idx}:${j}">${e(tr('Not now', '나중에'))}</button></div>`}</div>`;
  }
  async function decide(key, yes) {
    const [i, j] = key.split(':').map(Number); const t = thread(); const p = t[i] && t[i].proposals && t[i].proposals[j];
    if (!p || p.state) return;
    if (!yes) { p.state = 'no'; save(t); draw(); return; }
    p.state = 'busy'; save(t);
    let r; try { r = await A().apply(p); } catch (err) { console.error('assistant apply', err); r = { ok: false }; }
    const now = thread(); const q = now[i] && now[i].proposals && now[i].proposals[j]; if (!q) return;
    Object.assign(q, { state: r.ok ? 'done' : 'bad', msg: r.msg || '', link: r.link || null, reminderId: r.reminderId || '' }); save(now); draw(); badge();
  }
  function undo(key) {
    const [i, j] = key.split(':').map(Number); const t = thread(); const p = t[i] && t[i].proposals && t[i].proposals[j];
    if (!p || !p.reminderId || !window.HHOS_REMIND) return;
    window.HHOS_REMIND.remove(p.reminderId); Object.assign(p, { state: 'no', undone: true, reminderId: '', link: null }); save(t); draw();
  }
  // ---------------------------------------------------------------- requests from and to teammates (step 2)
  const rqUi = {}; // id -> { open, text, busy, err, note }
  function rqHtml() {
    if (!R()) return '';
    const inc = R().incoming(); const rep = R().replies();
    if (!inc.length && !rep.length) return '';
    const P = U().personName; const av = (id) => U().avatar(id);
    const incHtml = inc.map((r) => {
      const st = rqUi[r.id] || {};
      return `<div class="ask-rc" data-rq="${e(r.id)}"><div class="rw">${av(r.from)}<span><b>${e(P(r.from, true))}</b>${e(tr("'s assistant asks", '님의 비서가 묻습니다'))}</span><span class="at">${e(U().timeAgo(r.at))}</span></div><div class="msg">${e(r.text)}</div>
        ${st.open ? `<textarea data-rt aria-label="${e(tr('Your reply', '내 답'))}" placeholder="${e(st.busy ? tr('Drafting from your records…', '내 기록에서 초안을 쓰는 중…') : tr('Write your reply…', '답을 쓰세요…'))}"${st.busy ? ' disabled' : ''}>${e(st.text || '')}</textarea>${st.err ? `<div class="note bad">${e(st.err)}</div>` : st.note ? `<div class="note">${e(st.note)}</div>` : ''}
          <div class="bt"><button class="btn sm primary" data-rsend${st.busy ? ' disabled' : ''}>${e(tr('Send reply', '답 보내기'))}</button>${shared() ? `<button class="btn sm" data-rdraft${st.busy ? ' disabled' : ''}>${e(st.text ? tr('Draft again', '다시 초안') : tr('Draft with ', '') + aName() + tr('', '에게 초안 부탁'))}</button>` : ''}<button class="btn sm ghost" data-rclose>${e(tr('Cancel', '취소'))}</button></div>`
        : `<div class="bt">${shared() ? `<button class="btn sm primary" data-rdraft>${U().icon('spark', 14)}<span>${e(tr('Draft a reply', '답 초안 쓰기'))}</span></button><button class="btn sm" data-rwrite>${e(tr('Write it myself', '직접 쓰기'))}</button>` : `<button class="btn sm primary" data-rwrite>${e(tr('Reply', '답하기'))}</button>`}<button class="btn sm" data-rtake>${e(tr('Make it my task', '내 할 일로'))}</button><button class="btn sm ghost" data-rno>${e(tr('Can\'t help', '어려움'))}</button></div>`}</div>`;
    }).join('');
    const repHtml = rep.map((r) => {
      const verb = r.status === 'answered' ? tr(' answered', '님의 답') : r.status === 'accepted' ? tr(' took it on as a task', '님이 할 일로 맡음') : tr(' could not help', '님이 어렵다고 함');
      return `<div class="ask-rc reply ${e(r.status)}" data-rq="${e(r.id)}"><div class="rw">${av(r.to)}<span><b>${e(P(r.to, true))}</b>${e(verb)}</span><span class="at">${e(U().timeAgo(r.answeredAt || r.at))}</span></div><div class="q">${e(tr('You asked: ', '내 요청: ') + r.text)}</div>${r.answer ? `<div class="msg">${e(r.answer)}</div>` : ''}<div class="bt"><button class="btn sm" data-rseen>${e(tr('Got it', '확인'))}</button></div></div>`;
    }).join('');
    return `<div class="ask-rq">${inc.length ? `<h3>${e(tr('Requests for you', '나에게 온 요청'))} <b>${inc.length}</b></h3>${incHtml}` : ''}${rep.length ? `<h3>${e(tr('Replies to your requests', '내 요청에 온 답'))}</h3>${repHtml}` : ''}</div><div class="ask-div"></div>`;
  }
  function bindRq(body) {
    body.querySelectorAll('[data-rq]').forEach((card) => {
      const id = card.dataset.rq; const st = (rqUi[id] = rqUi[id] || {}); const q = (x) => card.querySelector(x);
      const keep = () => { const t = q('[data-rt]'); if (t) st.text = t.value; };
      if (q('[data-rwrite]')) q('[data-rwrite]').onclick = () => { st.open = true; draw(); const t = card.isConnected && document.querySelector(`[data-rq="${id}"] [data-rt]`); if (t) t.focus(); };
      if (q('[data-rdraft]')) q('[data-rdraft]').onclick = async () => {
        keep(); Object.assign(st, { open: true, busy: true, err: '', note: '' }); draw();
        const r = await R().draft(id);
        Object.assign(st, { busy: false }); if (r.error) st.err = r.error; else { st.text = r.text; st.note = tr('Drafted by ', '') + aName() + tr(' from records you can see. Check it before sending.', '가 내가 볼 수 있는 기록으로 쓴 초안입니다. 보내기 전에 확인하세요.'); }
        draw();
      };
      if (q('[data-rt]')) q('[data-rt]').oninput = keep;
      if (q('[data-rclose]')) q('[data-rclose]').onclick = () => { delete rqUi[id]; draw(); };
      if (q('[data-rsend]')) q('[data-rsend]').onclick = () => { keep(); if (!String(st.text || '').trim()) { st.err = tr('Write a reply first.', '먼저 답을 쓰세요.'); draw(); return; } if (R().answer(id, st.text)) { delete rqUi[id]; U().toast(tr('Reply sent', '답을 보냈습니다')); } draw(); };
      if (q('[data-rtake]')) q('[data-rtake]').onclick = () => { const t = R().take(id); if (t) U().toast(tr('Added to your tasks', '내 할 일에 추가했습니다')); draw(); };
      if (q('[data-rno]')) q('[data-rno]').onclick = () => { R().decline(id); draw(); };
      if (q('[data-rseen]')) q('[data-rseen]').onclick = () => { R().seen(id); draw(); };
    });
  }
  function hello() {
    const s = A() ? A().soul() : {}; const who = s.addressAs || '';
    const line = who ? tr('What can I do for you, ' + who + '?', who + ', 무엇을 도와드릴까요?') : tr('What can I do for you?', '무엇을 도와드릴까요?');
    const sub = tr('Ask about your work, or tell me what to do. I can set reminders, draft tasks and CRM notes, and ask teammates for you. I only read what you can open.', '업무를 묻거나 할 일을 맡겨 주세요. 알림 설정, 할 일과 CRM 기록 초안, 동료에게 요청하기를 할 수 있습니다. 내가 열 수 있는 기록만 읽습니다.');
    return `<div class="ask-hello"><div class="ask-msg bot">${face(26)}<div class="ask-col"><div class="ask-a"><div class="ask-txt"><b>${e(line)}</b>\n${e(sub)}</div></div></div></div><div class="ask-chips">${EXAMPLES.map(([en, k]) => `<button data-ex="${e(ko() ? k : en)}">${e(ko() ? k : en)}</button>`).join('')}</div></div>`;
  }
  function draw() {
    const pane = document.querySelector('.ask-pane'); if (!pane) return;
    drawTabs();
    const body = pane.querySelector('.ask-body'); const rmd = pane.querySelector('.ask-rmd'); const foot = pane.querySelector('.ask-foot');
    body.hidden = tab !== 'chat'; foot.hidden = tab !== 'chat'; rmd.hidden = tab !== 'reminders';
    if (tab !== 'chat') { pane.querySelector('[data-clear]').hidden = true; return; }
    const t = thread(); const rq = rqHtml();
    body.innerHTML = rq + (t.length ? '' : hello()) +
      t.map((x, i) => `<div class="ask-msg me"><div class="ask-col"><div class="ask-q">${e(x.q)}</div>${stamp(x.qAt)}</div></div>${x.pending ? `<div class="ask-msg bot">${face(26)}<div class="ask-typing" role="status" aria-label="${e(tr(aName() + ' is looking through the records', aName() + '가 기록을 살펴보는 중'))}"><i></i><i></i><i></i></div></div>` : answerHtml(x, i)}`).join('');
    bindRq(body);
    body.querySelectorAll('[data-ex]').forEach((b) => (b.onclick = () => send(b.dataset.ex)));
    body.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => decide(b.dataset.go, true)));
    body.querySelectorAll('[data-no]').forEach((b) => (b.onclick = () => decide(b.dataset.no, false)));
    body.querySelectorAll('[data-undo]').forEach((b) => (b.onclick = () => undo(b.dataset.undo)));
    body.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => { const [i, j] = b.dataset.open.split(':').map(Number); const p = t[i].proposals[j]; if (!p || !p.link) return; if (p.link.tab) { setTab(p.link.tab); return; } if (p.link.href || p.link.coll === 'tasks') close(); if (p.link.coll === 'tasks') U().openLink(p.link); else U().go(p.link.href); }));
    body.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => { const s = (t[+b.dataset.a].sources || [])[+b.dataset.s]; if (s) { if (s.href || s.coll === 'tasks') close(); U().openLink(s); } }));
    pane.querySelector('[data-clear]').hidden = !t.length || tab !== 'chat';
    if (!rq || t.length) body.scrollTop = body.scrollHeight;
  }
  function drawTabs() {
    const pane = document.querySelector('.ask-pane'); if (!pane) return;
    const nRq = R() ? R().count() : 0; const nDue = RM() ? RM().count() : 0; const nUp = RM() ? RM().upcoming() : 0;
    pane.querySelector('.ask-tabs').innerHTML = `<button role="tab" data-tab="chat" aria-selected="${tab === 'chat'}">${e(tr('Chat', '대화'))}${nRq ? `<b>${nRq}</b>` : ''}</button><button role="tab" data-tab="reminders" aria-selected="${tab === 'reminders'}">${e(tr('Reminders', '알림'))}${nDue ? `<b>${nDue}</b>` : nUp ? `<b class="soft">${nUp}</b>` : ''}</button>`;
    pane.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));
  }
  let offList = null;
  function setTab(next, opts) {
    tab = next === 'reminders' ? 'reminders' : 'chat';
    const pane = document.querySelector('.ask-pane'); if (!pane) return;
    if (offList) { offList(); offList = null; }
    if (tab === 'reminders' && RM()) offList = RM().mountList(pane.querySelector('.ask-rmd'), Object.assign({ onLeave: close }, opts || {}));
    draw();
    const f = tab === 'chat' ? pane.querySelector('.ask-foot textarea') : pane.querySelector('.ask-rmd [name=what]');
    if (f) setTimeout(() => f.focus(), 30);
  }

  // ---------------------------------------------------------------- asking
  async function plain(q, why) {
    const m = await tools();
    if (!m) return { error: tr('Search could not load. Reload the page.', '검색을 불러오지 못했습니다. 새로고침하세요.') };
    const load = async (c) => S().list(c);
    const sources = await m.plainSearch(q, load, H().people());
    return { plain: true, plainWhy: why, sources, text: sources.length ? '' : tr('No records match those words.', '그 단어와 일치하는 기록이 없습니다.'), found: !!sources.length };
  }
  /** "Remind me at 3 PM to …" is read here by when.js: always when the time is clear, and for any reminder when AI is off. */
  async function localReminder(q, strict) {
    if (!REMIND_RE.test(q) || !RM()) return null;
    const W = await RM().when(); const p = W && W.parseWhen(q);
    if (!p || !p.title || (strict && (!p.explicitTime || p.title.length < 2))) return null;
    return { text: tr('Got it.', '알겠습니다.'), found: true, sources: [], proposals: [{ kind: 'reminder', title: p.title, due: p.date, time: p.time, id: 'p1' }] };
  }
  async function send(q) {
    q = String(q || '').trim(); if (!q) return;
    const t = thread();
    if (t.some((x) => x.pending)) return;
    t.push({ q, qAt: new Date().toISOString(), pending: true }); save(t); draw();
    let res;
    try {
      const noAi = tr('Demo mode has no AI, so these are plain word matches. Sign in with shared data to get answers.', '데모 모드에는 AI가 없어 단어가 일치하는 기록만 보여 줍니다. 공유 데이터로 로그인하면 답을 받을 수 있습니다.');
      if (!shared()) res = (await localReminder(q)) || await plain(q, noAi);
      else if ((res = await localReminder(q, true))) { /* a clear "remind me at 3 PM to ..." is read here: instant and free */ }
      else {
        const history = t.filter((x) => !x.pending && x.text && !x.plain && !x.error).slice(-3).map((x) => ({ q: x.q, a: x.text }));
        const { data, error } = await H().supabase.functions.invoke('ai-ask', { body: { question: q, history, lang: ko() ? 'ko' : 'en' } });
        if (error) {
          let body = null; try { body = error.context && await error.context.json(); } catch {}
          const code = body && body.code;
          if (code === 'ai_off' || code === 'feature_off' || code === 'budget') res = (await localReminder(q)) || await plain(q, body.error);
          else res = (await localReminder(q)) || { error: (body && body.error) || tr('The question could not be answered. Try again.', '질문에 답하지 못했습니다. 다시 시도하세요.') };
        } else res = { text: data.text, sources: data.sources || [], found: data.found, proposals: data.proposals || [] };
      }
    } catch (err) {
      console.error('ask', err);
      res = (await localReminder(q).catch(() => null)) || { error: tr('The question could not be answered. Check the connection and try again.', '질문에 답하지 못했습니다. 연결을 확인하고 다시 시도하세요.') };
    }
    res.at = new Date().toISOString();
    const now = thread(); const i = now.length - 1; const last = now[i];
    if (last && last.pending && last.q === q) { now[i] = Object.assign({ q, qAt: last.qAt }, res); save(now); }
    draw();
    // Reminders are private and touch nobody else: set them straight away (Undo is on the card).
    (res.proposals || []).forEach((p, j) => { if (p.kind === 'reminder' && i >= 0) decide(i + ':' + j, true); });
  }

  // ---------------------------------------------------------------- launcher, badge, open and close
  function fab() {
    let f = document.querySelector('.ask-fab');
    if (f) return f;
    css();
    f = document.createElement('div'); f.className = 'ask-fab';
    f.innerHTML = `<button type="button" aria-haspopup="dialog" aria-expanded="false">${face(46)}</button><span class="tip"></span>`;
    document.body.appendChild(f); document.body.classList.add('has-ask-fab');
    f.querySelector('button').onclick = () => (document.querySelector('.ask-pane') ? close() : open());
    label();
    return f;
  }
  function label() {
    const f = document.querySelector('.ask-fab'); if (!f) return;
    const n = (R() ? R().count() : 0) + (RM() ? RM().count() : 0);
    const txt = tr('Ask ' + aName(), aName() + '에게 묻기');
    f.querySelector('.tip').textContent = txt;
    const b = f.querySelector('button'); b.setAttribute('aria-label', n ? txt + tr(', ' + n + ' waiting', ', ' + n + '건 대기 중') : txt);
    const m = b.querySelector('.asst-mono'); if (m && A()) { const fresh = A().mono(46); if (m.outerHTML !== fresh) m.outerHTML = fresh; }
    let bd = b.querySelector('.ask-badge');
    if (!n) { if (bd) bd.remove(); } else { if (!bd) { bd = document.createElement('span'); bd.className = 'ask-badge'; b.appendChild(bd); } bd.textContent = n > 9 ? '9+' : n; }
  }
  function badge() { label(); if (document.querySelector('.ask-pane')) drawTabs(); }

  let lastFocus = null; let offRq = null;
  function onKey(ev) { if (ev.key === 'Escape' && !document.querySelector('.overlay')) close(); }
  function open(arg) {
    css(); fab();
    const opts = arg && typeof arg === 'object' ? arg : {};
    const q = typeof arg === 'string' ? arg : '';
    if (!document.querySelector('.ask-pane')) {
      lastFocus = document.activeElement;
      const pane = document.createElement('section'); pane.className = 'ask-pane'; pane.setAttribute('role', 'dialog'); pane.setAttribute('aria-label', aName());
      pane.innerHTML = `<div class="ask-top"><div class="ask-id"><span class="ask-av">${face(38)}</span><span class="who2"><span class="nm" data-name>${e(aName())}</span><small><i></i>${e(tr('Private to you', '나만 볼 수 있음'))}</small></span><button class="btn ghost sm" data-clear hidden>${e(tr('Clear', '지우기'))}</button><a class="btn ghost icon" href="#assistant" data-setup aria-label="${e(tr('Assistant settings', '비서 설정'))}" title="${e(tr('Assistant settings', '비서 설정'))}">${U().icon('settings', 17)}</a><button class="btn ghost icon" data-close aria-label="${e(tr('Close', '닫기'))}">${U().icon('x', 18)}</button></div><div class="ask-tabs" role="tablist"></div></div><div class="ask-body" aria-live="polite"></div><div class="ask-rmd" hidden></div><form class="ask-foot"><textarea rows="1" maxlength="1000" placeholder="${e(tr('Message ' + aName() + '…', aName() + '에게 메시지…'))}" aria-label="${e(tr('Your message', '메시지'))}"></textarea><button class="ask-send" type="submit" aria-label="${e(tr('Send', '보내기'))}" title="${e(tr('Send', '보내기'))}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button></form>`;
      document.body.append(pane); document.body.classList.add('ask-open');
      document.querySelector('.ask-fab').classList.add('open'); document.querySelector('.ask-fab button').setAttribute('aria-expanded', 'true');
      pane.querySelector('[data-close]').onclick = close;
      pane.querySelector('[data-setup]').onclick = () => close();
      if (A()) A().load().then(() => { const n = pane.querySelector('[data-name]'); if (n) n.textContent = aName(); const m = pane.querySelector('.ask-av .asst-mono'); if (m) m.outerHTML = A().mono(38); pane.setAttribute('aria-label', aName()); label(); if (tab === 'chat' && !thread().length) draw(); });
      pane.querySelector('[data-clear]').onclick = () => { save([]); draw(); pane.querySelector('textarea').focus(); };
      const ta = pane.querySelector('textarea'); const form = pane.querySelector('form');
      const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; };
      ta.addEventListener('input', grow);
      ta.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); form.requestSubmit(); } });
      form.onsubmit = (ev) => { ev.preventDefault(); const v = ta.value; ta.value = ''; grow(); send(v); };
      document.addEventListener('keydown', onKey);
      offRq = S().on('asst_requests', () => { if (!document.querySelector('.ask-pane [data-rt]:focus')) draw(); });
      setTab(opts.tab || tab, opts);
    } else if (opts.tab) setTab(opts.tab, opts);
    if (q) { if (tab !== 'chat') setTab('chat'); send(q); }
  }
  function close() {
    if (offRq) { offRq(); offRq = null; }
    if (offList) { offList(); offList = null; }
    document.querySelectorAll('.ask-pane').forEach((x) => x.remove()); document.body.classList.remove('ask-open');
    const f = document.querySelector('.ask-fab'); if (f) { f.classList.remove('open'); f.querySelector('button').setAttribute('aria-expanded', 'false'); }
    document.removeEventListener('keydown', onKey);
    if (lastFocus && lastFocus.focus && lastFocus.isConnected) try { lastFocus.focus(); } catch {}
  }
  window.HHOS_ASK = {
    open, close, badge,
    get isOpen() { return !!document.querySelector('.ask-pane'); },
    get tab() { return tab; },
    /** The chat so far (this tab), and a way to put one back: the tutorial clears it and restores it after. */
    thread, restore(t) { save(Array.isArray(t) ? t : []); draw(); },
  };
  css();
  // The launcher appears once someone is signed in (or in demo mode) and the app shell is drawn.
  (function wire() {
    if (!H() || !H().store || !document.querySelector('.main')) return setTimeout(wire, 400);
    fab();
    S().on('asst_requests', badge);
    if (RM()) RM().subscribe(badge);
    if (A()) { A().load().then(label); A().subscribe(label); }
    setInterval(() => { if (!document.querySelector('.ask-fab') && document.querySelector('.main')) fab(); }, 2000);
  })();
})();
