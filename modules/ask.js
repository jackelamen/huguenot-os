/* Huguenot OS · Ask the OS (v2.2), now each person's own assistant (v2.3, modules/assistant.js).
   A panel opened from the "Ask" button in the top bar. The assistant has the name and voice the person
   gave it and can propose actions (task, reminder, task change, CRM note, memory, its own settings),
   shown as cards here; nothing is saved until the person confirms a card.
   The question goes to the edge function ai-ask, which reads records with the asker's own sign-in
   (row-level security decides what it can see) and answers with numbered links to those records.
   Nothing is written except the usage row (ai_runs). Questions and answers stay in this browser tab
   only (sessionStorage), so a shared computer does not keep them.
   Demo mode, AI switched off or the budget used up: the same search runs here without AI
   (supabase/functions/_shared/ask.js, plainSearch) and shows matching records instead of an answer.
   Exposes window.HHOS_ASK { open(question?), close() }. */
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
    ['Remind me on Friday to follow up on open receivables', '금요일에 미수금 확인하라고 알려 줘'],
    ['Who is away next week?', '다음 주에 부재인 사람은?'],
    ['Remember that I prefer short bullet lists', '나는 짧은 목록 형식을 좋아한다고 기억해 줘'],
  ];
  const A = () => window.HHOS_ASSISTANT;
  const aName = () => (A() ? A().soul().name : tr('Ask the OS', 'OS에 질문'));
  let M = null; let loading = null;
  function tools() {
    if (M) return Promise.resolve(M);
    if (!loading) loading = import(new URL(TOOLS_URL, document.baseURI).href).then((m) => (M = m)).catch((err) => { console.error('ask tools', err); loading = null; return null; });
    return loading;
  }

  // ---------------------------------------------------------------- state (this tab only)
  function thread() { try { return JSON.parse(sessionStorage.getItem(KEY()) || '[]'); } catch { return []; } }
  function save(t) { try { sessionStorage.setItem(KEY(), JSON.stringify(t.slice(-12))); } catch {} }

  // ---------------------------------------------------------------- styles
  function css() {
    if (document.getElementById('ask-css')) return;
    const s = document.createElement('style'); s.id = 'ask-css';
    s.textContent = `
.ask-scrim{position:fixed;inset:0;background:rgba(12,14,19,.28);z-index:60}
.ask-pane{position:fixed;top:0;right:0;bottom:0;width:min(460px,100vw);background:var(--bg);z-index:61;display:flex;flex-direction:column;box-shadow:var(--shadow);border-left:1px solid var(--line)}
.ask-top{display:flex;align-items:center;gap:10px;padding:14px 16px 12px;border-bottom:1px solid var(--line);background:var(--panel)}
.ask-top h2{margin:0;font-size:16px;display:flex;align-items:center;gap:10px;margin-right:auto;min-width:0}
.ask-top h2 small{display:block;font-size:12px;font-weight:500;color:var(--muted);margin-top:1px}
.ask-top h2 .nm{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ask-props{display:flex;flex-direction:column;gap:8px;margin-top:12px}
.ask-prop{border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:var(--bg)}
.ask-prop .h{display:flex;align-items:center;gap:6px;font-size:11.5px;font-weight:650;color:var(--violet);text-transform:none;letter-spacing:.01em}
.ask-prop .h svg{flex:none}
.ask-prop .ti{font-weight:650;font-size:14px;margin-top:3px;overflow-wrap:anywhere}
.ask-prop .li{font-size:13px;color:var(--muted);margin-top:2px;overflow-wrap:anywhere;white-space:pre-wrap}
.ask-prop .why{font-size:12.5px;color:var(--muted);font-style:italic;margin-top:4px}
.ask-prop .bt{display:flex;gap:6px;margin-top:9px;flex-wrap:wrap}
.ask-prop.done{background:var(--panel);border-style:dashed}
.ask-prop .res{display:flex;align-items:center;gap:6px;margin-top:8px;font-size:13px;font-weight:600}
.ask-prop .res.ok{color:var(--ok)}
.ask-prop .res.no{color:var(--muted);font-weight:500}
.ask-prop .res.bad{color:var(--bad)}
.ask-prop .res button{all:unset;cursor:pointer;color:var(--sky);font-weight:600;margin-left:4px}
.ask-rq{display:flex;flex-direction:column;gap:10px}
.ask-rq h3{margin:0;font-size:12px;font-weight:650;color:var(--muted);display:flex;align-items:center;gap:6px}
.ask-rq h3 b{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--persimmon, var(--bad));color:#fff;font-size:11px}
.ask-rc{background:var(--panel);border:1px solid var(--line);border-left:3px solid var(--violet);border-radius:10px;padding:12px 14px;box-shadow:var(--lift)}
.ask-rc .rw{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--muted)}
.ask-rc .rw b{color:var(--ink);font-weight:650}
.ask-rc .rw .at{margin-left:auto;font-size:12px;white-space:nowrap}
.ask-rc .msg{font-size:14px;line-height:1.5;margin-top:8px;white-space:pre-wrap;overflow-wrap:anywhere}
.ask-rc .q{font-size:13px;color:var(--muted);margin-top:6px;white-space:pre-wrap;overflow-wrap:anywhere}
.ask-rc .bt{display:flex;gap:6px;margin-top:10px;flex-wrap:wrap}
.ask-rc textarea{width:100%;min-height:96px;margin-top:10px;padding:9px 11px;border:1px solid var(--line-2);border-radius:8px;font:inherit;font-size:14px;line-height:1.5;background:var(--bg);color:var(--ink);resize:vertical}
.ask-rc textarea:focus{outline:none;border-color:var(--violet)}
.ask-rc .note{font-size:12.5px;color:var(--muted);margin-top:6px}
.ask-rc .note.bad{color:var(--bad)}
.ask-rc.reply{border-left-color:var(--ok)}
.ask-rc.reply.declined{border-left-color:var(--muted)}
.ask-div{height:1px;background:var(--line);margin:2px 0}
.ask-mark{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:8px;background:var(--violet);color:#fff;flex:none}
.ask-body{flex:1;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:14px}
.ask-lead{margin:0;color:var(--muted);font-size:13.5px;line-height:1.5}
.ask-ex{display:flex;flex-direction:column;gap:8px}
.ask-ex button{all:unset;cursor:pointer;background:var(--panel);border:1px solid var(--line);border-radius:var(--r-sm);padding:10px 12px;font-size:14px;line-height:1.35;box-shadow:var(--lift)}
.ask-ex button:hover,.ask-ex button:focus-visible{border-color:var(--violet);outline:none}
.ask-q{align-self:flex-end;max-width:88%;background:var(--violet);color:#fff;border-radius:14px 14px 4px 14px;padding:9px 13px;font-size:14px;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere}
.ask-a{background:var(--panel);border:1px solid var(--line);border-radius:4px 14px 14px 14px;padding:12px 14px;box-shadow:var(--lift);font-size:14px;line-height:1.55}
.ask-a .ask-txt{white-space:pre-wrap;overflow-wrap:anywhere}
.ask-a .ask-txt+.ask-src{margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}
.ask-a .ask-src+.ask-props{margin-top:12px}
.ask-a .ask-ref{all:unset;cursor:pointer;display:inline-grid;place-items:center;min-width:17px;height:17px;padding:0 3px;margin:0 1px;border-radius:5px;background:var(--violet-soft);color:var(--violet);font-size:11px;font-weight:700;vertical-align:2px;font-variant-numeric:tabular-nums}
.ask-a .ask-ref:hover,.ask-a .ask-ref:focus-visible{background:var(--violet);color:#fff}
.ask-a.miss{border-style:dashed}
.ask-src{display:flex;flex-direction:column;gap:2px}
.ask-src h4{margin:0 0 4px;font-size:12px;font-weight:650;color:var(--muted)}
.ask-src button{all:unset;cursor:pointer;display:grid;grid-template-columns:20px minmax(0,1fr) auto;gap:8px;align-items:baseline;padding:6px 8px;margin:0 -8px;border-radius:8px;font-size:13.5px}
.ask-src button:hover,.ask-src button:focus-visible{background:var(--panel2)}
.ask-src .n{color:var(--violet);font-weight:700;font-size:12px;font-variant-numeric:tabular-nums}
.ask-src .t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
.ask-src .k{color:var(--muted);font-size:12px;white-space:nowrap}
.ask-note{font-size:12.5px;color:var(--muted);margin-top:8px}
.ask-err{color:var(--bad)}
.ask-wait{display:flex;align-items:center;gap:10px;color:var(--muted);font-size:13.5px}
.ask-wait i{width:8px;height:8px;border-radius:50%;background:var(--violet);animation:askp 1s ease-in-out infinite}
@keyframes askp{50%{opacity:.25}}
@media (prefers-reduced-motion:reduce){.ask-wait i{animation:none}}
.ask-foot{border-top:1px solid var(--line);background:var(--panel);padding:12px 16px calc(12px + env(safe-area-inset-bottom));display:flex;gap:8px;align-items:flex-end}
.ask-foot textarea{flex:1;resize:none;min-height:42px;max-height:140px;padding:10px 12px;border:1px solid var(--line-2);border-radius:10px;font:inherit;font-size:14.5px;background:var(--panel);color:var(--ink)}
.ask-foot textarea:focus{outline:none;border-color:var(--violet)}
.ask-foot .btn{min-height:42px}
.ask-foot small{display:block}
.topbar .askbtn{color:var(--violet);font-weight:650}
.topbar .askbtn svg{color:var(--violet)}
@media (max-width:600px){.topbar .askbtn span{display:none}.ask-pane{width:100vw;border-left:0}}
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
    return `<div class="ask-a${(a.found === false && !props) || a.error ? ' miss' : ''}">${a.text ? `<div class="ask-txt">${refs}</div>` : ''}${src}${props}${note}</div>`;
  }
  function propHtml(p, idx, j) {
    const d = A().describe(p); const st = p.state || '';
    const res = st === 'done' ? `<div class="res ok">${U().icon('check', 14)}<span>${e(p.msg || tr('Done', '완료'))}</span>${p.link ? `<button data-open="${idx}:${j}">${e(tr('Open', '열기'))}</button>` : ''}</div>`
      : st === 'no' ? `<div class="res no">${e(tr('Dismissed', '건너뜀'))}</div>`
      : st === 'bad' ? `<div class="res bad">${e(p.msg || tr('Could not save this.', '저장하지 못했습니다.'))}</div>` : '';
    return `<div class="ask-prop${st ? ' done' : ''}"><div class="h">${U().icon(d.icon, 13)}<span>${e(d.label)}</span></div>${d.title ? `<div class="ti">${e(d.title)}</div>` : ''}${d.lines.map((l) => `<div class="li">${e(l)}</div>`).join('')}${p.why && !st ? `<div class="why">${e(p.why)}</div>` : ''}${st ? res : `<div class="bt"><button class="btn sm primary" data-go="${idx}:${j}">${e(d.go)}</button><button class="btn sm ghost" data-no="${idx}:${j}">${e(tr('Not now', '나중에'))}</button></div>`}</div>`;
  }
  async function decide(key, yes) {
    const [i, j] = key.split(':').map(Number); const t = thread(); const p = t[i] && t[i].proposals && t[i].proposals[j];
    if (!p || p.state) return;
    if (!yes) { p.state = 'no'; save(t); draw(); return; }
    p.state = 'busy'; save(t);
    let r; try { r = await A().apply(p); } catch (err) { console.error('assistant apply', err); r = { ok: false }; }
    const now = thread(); const q = now[i] && now[i].proposals && now[i].proposals[j]; if (!q) return;
    Object.assign(q, { state: r.ok ? 'done' : 'bad', msg: r.msg || '', link: r.link || null }); save(now); draw();
  }
  // ---------------------------------------------------------------- requests from and to teammates (step 2)
  const R = () => window.HHOS_ASSIST_REQ;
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
  function draw() {
    const pane = document.querySelector('.ask-pane'); if (!pane) return;
    const body = pane.querySelector('.ask-body'); const t = thread();
    const rq = rqHtml();
    body.innerHTML = rq + (t.length ? '' : `<p class="ask-lead">${e(tr('Ask about your work, or tell me what to do. I read only what you can open and link every answer to its records. I can draft tasks, reminders and CRM notes, and remember what you ask me to; nothing is saved until you confirm.', '업무에 대해 묻거나 할 일을 맡겨 주세요. 내가 열 수 있는 기록만 읽고, 모든 답에 근거 기록을 연결합니다. 할 일, 알림, CRM 기록을 초안으로 만들고, 기억해 달라는 것을 기억합니다. 확인하기 전에는 아무것도 저장하지 않습니다.'))}</p><div class="ask-ex">${EXAMPLES.map(([en, k]) => `<button data-ex="${e(ko() ? k : en)}">${e(ko() ? k : en)}</button>`).join('')}</div>`) +
      t.map((x, i) => `<div class="ask-q">${e(x.q)}</div>${x.pending ? `<div class="ask-wait"><i></i>${e(tr('Looking through the records…', '기록을 살펴보는 중…'))}</div>` : answerHtml(x, i)}`).join('');
    bindRq(body);
    body.querySelectorAll('[data-ex]').forEach((b) => (b.onclick = () => send(b.dataset.ex)));
    body.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => decide(b.dataset.go, true)));
    body.querySelectorAll('[data-no]').forEach((b) => (b.onclick = () => decide(b.dataset.no, false)));
    body.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => { const [i, j] = b.dataset.open.split(':').map(Number); const p = t[i].proposals[j]; if (p && p.link) { if (p.link.href || p.link.coll === 'tasks') close(); if (p.link.coll === 'tasks') U().openLink(p.link); else U().go(p.link.href); } }));
    body.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => { const s = (t[+b.dataset.a].sources || [])[+b.dataset.s]; if (s) { if (s.href || s.coll === 'tasks') close(); U().openLink(s); } }));
    pane.querySelector('[data-clear]').hidden = !t.length;
    if (!rq || t.length) body.scrollTop = body.scrollHeight;
  }

  // ---------------------------------------------------------------- asking
  async function plain(q, why) {
    const m = await tools();
    if (!m) return { error: tr('Search could not load. Reload the page.', '검색을 불러오지 못했습니다. 새로고침하세요.') };
    const load = async (c) => S().list(c);
    const sources = await m.plainSearch(q, load, H().people());
    return { plain: true, plainWhy: why, sources, text: sources.length ? '' : tr('No records match those words.', '그 단어와 일치하는 기록이 없습니다.'), found: !!sources.length };
  }
  async function send(q) {
    q = String(q || '').trim(); if (!q) return;
    const t = thread();
    if (t.some((x) => x.pending)) return;
    t.push({ q, pending: true }); save(t); draw();
    let res;
    try {
      if (!shared()) res = await plain(q, tr('Demo mode has no AI, so these are plain word matches. Sign in with shared data to get answers.', '데모 모드에는 AI가 없어 단어가 일치하는 기록만 보여 줍니다. 공유 데이터로 로그인하면 답을 받을 수 있습니다.'));
      else {
        const history = t.filter((x) => !x.pending && x.text && !x.plain && !x.error).slice(-3).map((x) => ({ q: x.q, a: x.text }));
        const { data, error } = await H().supabase.functions.invoke('ai-ask', { body: { question: q, history, lang: ko() ? 'ko' : 'en' } });
        if (error) {
          let body = null; try { body = error.context && await error.context.json(); } catch {}
          const code = body && body.code;
          if (code === 'ai_off' || code === 'feature_off' || code === 'budget') res = await plain(q, body.error);
          else res = { error: (body && body.error) || tr('The question could not be answered. Try again.', '질문에 답하지 못했습니다. 다시 시도하세요.') };
        } else res = { text: data.text, sources: data.sources || [], found: data.found, proposals: data.proposals || [] };
      }
    } catch (err) {
      console.error('ask', err);
      res = { error: tr('The question could not be answered. Check the connection and try again.', '질문에 답하지 못했습니다. 연결을 확인하고 다시 시도하세요.') };
    }
    const now = thread(); const last = now[now.length - 1];
    if (last && last.pending && last.q === q) { now[now.length - 1] = Object.assign({ q }, res); save(now); }
    draw();
  }

  // ---------------------------------------------------------------- open and close
  let lastFocus = null;
  function onKey(ev) { if (ev.key === 'Escape') close(); }
  function open(q) {
    css();
    if (!document.querySelector('.ask-pane')) {
      lastFocus = document.activeElement;
      const scrim = document.createElement('div'); scrim.className = 'ask-scrim'; scrim.onclick = close;
      const pane = document.createElement('aside'); pane.className = 'ask-pane'; pane.setAttribute('role', 'dialog'); pane.setAttribute('aria-modal', 'true'); pane.setAttribute('aria-label', aName());
      pane.innerHTML = `<div class="ask-top"><h2>${A() ? A().mono(30) : `<span class="ask-mark">${U().icon('spark', 15)}</span>`}<span style="min-width:0"><span class="nm" data-name>${e(aName())}</span><small>${e(tr('Your assistant · private to you', '나의 비서 · 나만 볼 수 있음'))}</small></span></h2><button class="btn ghost sm" data-clear hidden>${e(tr('Clear', '지우기'))}</button><a class="btn ghost icon" href="#assistant" data-setup aria-label="${e(tr('Assistant settings', '비서 설정'))}" title="${e(tr('Assistant settings', '비서 설정'))}">${U().icon('settings', 17)}</a><button class="btn ghost icon" data-close aria-label="${e(tr('Close', '닫기'))}">${U().icon('x', 18)}</button></div><div class="ask-body" aria-live="polite"></div><form class="ask-foot"><textarea rows="1" maxlength="1000" placeholder="${e(tr('Ask or tell ' + aName() + '…', aName() + '에게 묻거나 맡기기…'))}" aria-label="${e(tr('Your message', '메시지'))}"></textarea><button class="btn primary" type="submit">${e(tr('Send', '보내기'))}</button></form>`;
      document.body.append(scrim, pane);
      pane.querySelector('[data-close]').onclick = close;
      pane.querySelector('[data-setup]').onclick = () => close();
      if (A()) A().load().then(() => { const n = pane.querySelector('[data-name]'); if (n) n.textContent = aName(); const m = pane.querySelector('.asst-mono'); if (m) m.outerHTML = A().mono(30); pane.setAttribute('aria-label', aName()); });
      pane.querySelector('[data-clear]').onclick = () => { save([]); draw(); pane.querySelector('textarea').focus(); };
      const ta = pane.querySelector('textarea'); const form = pane.querySelector('form');
      const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; };
      ta.addEventListener('input', grow);
      ta.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); form.requestSubmit(); } });
      form.onsubmit = (ev) => { ev.preventDefault(); const v = ta.value; ta.value = ''; grow(); send(v); };
      document.addEventListener('keydown', onKey);
      offRq = S().on('asst_requests', () => { if (!document.querySelector('.ask-pane [data-rt]:focus')) draw(); });
      draw();
      setTimeout(() => ta.focus(), 30);
    }
    if (q) send(q);
  }
  let offRq = null;
  function close() {
    if (offRq) { offRq(); offRq = null; }
    document.querySelectorAll('.ask-pane,.ask-scrim').forEach((x) => x.remove());
    document.removeEventListener('keydown', onKey);
    if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch {}
  }
  window.HHOS_ASK = { open, close };
  css();
})();
