/* Huguenot OS · Ask the OS (v2.2). A panel opened from the "Ask" button in the top bar.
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
    ['Which receivables are overdue, and how much in total?', '연체된 미수금은 어디이고 총액은 얼마인가요?'],
    ['Who is away next week?', '다음 주에 부재인 사람은?'],
    ['What did we decide in the last management meeting?', '지난 경영 회의에서 무엇을 결정했나요?'],
  ];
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
.ask-top h2{margin:0;font-size:16px;display:flex;align-items:center;gap:8px;margin-right:auto}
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
    return `<div class="ask-a${a.found === false || a.error ? ' miss' : ''}">${a.text ? `<div class="ask-txt">${refs}</div>` : ''}${src}${note}</div>`;
  }
  function draw() {
    const pane = document.querySelector('.ask-pane'); if (!pane) return;
    const body = pane.querySelector('.ask-body'); const t = thread();
    body.innerHTML = (t.length ? '' : `<p class="ask-lead">${e(tr('Ask about tasks, projects, meetings, customers, invoices, time off or roles. Answers come only from records you can open, and every answer links to them.', '할 일, 프로젝트, 회의, 거래처, 계산서, 휴가, 역할에 대해 물어보세요. 답은 내가 열어볼 수 있는 기록에서만 나오고, 모든 답에 근거 기록이 연결됩니다.'))}</p><div class="ask-ex">${EXAMPLES.map(([en, k]) => `<button data-ex="${e(ko() ? k : en)}">${e(ko() ? k : en)}</button>`).join('')}</div>`) +
      t.map((x, i) => `<div class="ask-q">${e(x.q)}</div>${x.pending ? `<div class="ask-wait"><i></i>${e(tr('Looking through the records…', '기록을 살펴보는 중…'))}</div>` : answerHtml(x, i)}`).join('');
    body.querySelectorAll('[data-ex]').forEach((b) => (b.onclick = () => send(b.dataset.ex)));
    body.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => { const s = (t[+b.dataset.a].sources || [])[+b.dataset.s]; if (s) { if (s.href || s.coll === 'tasks') close(); U().openLink(s); } }));
    pane.querySelector('[data-clear]').hidden = !t.length;
    body.scrollTop = body.scrollHeight;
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
        } else res = { text: data.text, sources: data.sources || [], found: data.found };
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
      const pane = document.createElement('aside'); pane.className = 'ask-pane'; pane.setAttribute('role', 'dialog'); pane.setAttribute('aria-modal', 'true'); pane.setAttribute('aria-label', tr('Ask the OS', 'OS에 질문'));
      pane.innerHTML = `<div class="ask-top"><h2><span class="ask-mark">${U().icon('spark', 15)}</span>${e(tr('Ask the OS', 'OS에 질문'))}</h2><button class="btn ghost sm" data-clear hidden>${e(tr('Clear', '지우기'))}</button><button class="btn ghost icon" data-close aria-label="${e(tr('Close', '닫기'))}">${U().icon('x', 18)}</button></div><div class="ask-body" aria-live="polite"></div><form class="ask-foot"><textarea rows="1" maxlength="1000" placeholder="${e(tr('Ask a question…', '질문을 입력하세요…'))}" aria-label="${e(tr('Your question', '질문'))}"></textarea><button class="btn primary" type="submit">${e(tr('Ask', '질문'))}</button></form>`;
      document.body.append(scrim, pane);
      pane.querySelector('[data-close]').onclick = close;
      pane.querySelector('[data-clear]').onclick = () => { save([]); draw(); pane.querySelector('textarea').focus(); };
      const ta = pane.querySelector('textarea'); const form = pane.querySelector('form');
      const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; };
      ta.addEventListener('input', grow);
      ta.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); form.requestSubmit(); } });
      form.onsubmit = (ev) => { ev.preventDefault(); const v = ta.value; ta.value = ''; grow(); send(v); };
      document.addEventListener('keydown', onKey);
      draw();
      setTimeout(() => ta.focus(), 30);
    }
    if (q) send(q);
  }
  function close() {
    document.querySelectorAll('.ask-pane,.ask-scrim').forEach((x) => x.remove());
    document.removeEventListener('keydown', onKey);
    if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch {}
  }
  window.HHOS_ASK = { open, close };
  css();
})();
