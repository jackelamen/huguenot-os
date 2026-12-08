/* Huguenot OS · OS Insights and the morning briefing (v2.1).
   Rules detect, AI explains. The rules live in supabase/functions/_shared/insights.js and run on the
   server every 15 minutes (edge function ai-insights). At 07:50 KST on working days the same function writes each
   member a short briefing. This module only shows them and records each person's answer.

   Collections (read rules in supabase/schema.sql, write rules in blockedReason() in app/core.js):
     insights      { rule, level: critical|warning|brief|weekly, to[], record:{coll,id,href}, title(Ko), detail(Ko),
                     status: open|resolved, snoozed{person: day}, dismissed{person: iso}, notUseful{person: iso},
                     firstSeen, lastSeen, resolvedAt }                   seen by `to` and admins
     ai_briefings  { to, date, headline(En), items[{ref, section, text, textEn, coll, id, href, level}], company[], moved,
                     ai, model, rating{person: up|down} }                seen by `to` and admins
     ai_settings   'insights': { financeLead, cosigner, rules: { id: { on, ...thresholds } } }   admins edit

   Demo mode has no server, so the same rules module is loaded here with import() and run in the
   browser, and the briefing is the plain version (no AI).
   Shown on: Home > Me (briefing + Needs attention), Inbox > Needs attention, Settings > AI (rules). */
(function () {
  'use strict';
  const H = () => window.HHOS;
  const U = () => H().ui;
  const S = () => H().store;
  const e = (s) => U().esc(s);
  const tr = (en, ko) => U().tr(en, ko);
  const isKo = () => !!(window.HHOS_I18N && window.HHOS_I18N.lang === 'ko');
  const shared = () => S().mode === 'supabase';
  const RULES_URL = 'supabase/functions/_shared/insights.js';

  const LEVEL = {
    critical: ['Critical', '긴급'], warning: ['Warning', '주의'], brief: ['For the briefing', '브리핑'], weekly: ['Weekly', '주간'],
  };
  const SECTION = { today: ['Today', '오늘'], waiting: ['Waiting on you', '나를 기다리는 일'], watch: ['Watch out', '주의할 일'], company: ['Company', '회사'] };
  const AREA_ICON = { tasks: 'check', requests: 'inbox', meetings: 'notes', crm: 'crm', invoices: 'invoice', projects: 'board', goals: 'target', people: 'users', today: 'calendar' };
  const PARAM = { days: ['Days', '일수'], late: ['Late tasks', '지연 작업 수'], points: ['Points', '포인트'], min: ['Minimum tasks', '최소 작업 수'] };
  const KIND_ICON = { meeting: 'calendar', task: 'check', request: 'inbox', suggestions: 'spark', insight: 'flag', cash: 'invoice', critical: 'flag', away: 'calendar' };

  // ---------------------------------------------------------------- rules module (shared with the server)
  let R = null; let loading = null;
  function rules() {
    if (R) return Promise.resolve(R);
    if (!loading) loading = import(new URL(RULES_URL, document.baseURI).href).then((m) => { R = m; return m; }).catch((err) => { console.error('insights rules', err); loading = null; return null; });
    return loading;
  }
  rules();

  // ---------------------------------------------------------------- reading
  const me = () => H().me();
  const today = () => U().today();
  function visible(row, pid) {
    pid = pid || me();
    if (!row || row.status !== 'open' || !(row.to || []).includes(pid)) return false;
    if (row.dismissed && row.dismissed[pid]) return false;
    const until = row.snoozed && row.snoozed[pid];
    return !(until && until > today());
  }
  const rank = (a, b) => (Number(b.score) || 0) - (Number(a.score) || 0);
  function mine() { return S().list('insights').filter((r) => visible(r)).sort(rank); }
  function everyone() { return S().list('insights').filter((r) => r.status === 'open').sort(rank); }
  function hidden() { const p = me(); return S().list('insights').filter((r) => r.status === 'open' && (r.to || []).includes(p) && !visible(r)).sort(rank); }
  function briefing(pid, day) { return S().get('ai_briefings', `brief_${day || today()}_${pid || me()}`); }
  function count() { return mine().filter((r) => r.level !== 'weekly').length; }
  const title = (r) => (isKo() ? r.titleKo || r.title : r.title);
  const detail = (r) => (isKo() ? r.detailKo || r.detail : r.detail);
  function ruleOf(id) { return R && R.RULE ? R.RULE[id] : null; }

  // ---------------------------------------------------------------- answering
  function patchMap(row, key, val) { const m = Object.assign({}, row[key] || {}); if (val == null) delete m[me()]; else m[me()] = val; return m; }
  function snooze(row, days) {
    const until = U().addDays(today(), days);
    S().put('insights', { id: row.id, snoozed: patchMap(row, 'snoozed', until) });
    U().toast(days === 1 ? tr('Snoozed until tomorrow', '내일까지 미뤘습니다') : tr('Snoozed for a week', '일주일 미뤘습니다'));
  }
  function notUseful(row) {
    const at = new Date().toISOString();
    S().put('insights', { id: row.id, notUseful: patchMap(row, 'notUseful', at), dismissed: patchMap(row, 'dismissed', at) });
    U().toast(tr('Hidden. Admins see which alerts people find not useful.', '숨겼습니다. 관리자는 쓸모없다고 표시된 알림을 확인합니다.'));
  }
  function restore(row) { S().put('insights', { id: row.id, snoozed: patchMap(row, 'snoozed', null), dismissed: patchMap(row, 'dismissed', null), notUseful: patchMap(row, 'notUseful', null) }); }
  function rate(b, v) { const r = Object.assign({}, b.rating || {}); if (r[me()] === v) delete r[me()]; else r[me()] = v; S().put('ai_briefings', { id: b.id, rating: r }); }
  function open(link) { if (link && (link.coll || link.href)) U().openLink(link); }

  // ---------------------------------------------------------------- server calls (shared mode) or local run (demo)
  let lastErr = '';
  async function invoke(action) {
    const { data, error } = await H().supabase.functions.invoke('ai-insights', { body: { action } });
    if (error) { let msg = error.message || 'error'; try { const b = await error.context.json(); if (b && b.error) msg = b.error; } catch (x) { /* keep */ } throw new Error(msg); }
    return data;
  }
  async function checkNow(btn) {
    if (btn) btn.disabled = true;
    try {
      if (shared()) { const d = await invoke('scan'); U().toast(d && d.skipped ? tr('Insights are switched off in Settings > AI.', '인사이트가 설정 > AI에서 꺼져 있습니다.') : tr(`Checked. ${d.open} open`, `확인했습니다. 열린 항목 ${d.open}건`)); }
      else { await localScan(true); U().toast(tr('Checked', '확인했습니다')); }
    } catch (err) { U().toast(tr('Could not check: ', '확인하지 못했습니다: ') + err.message, 'bad'); }
    if (btn) btn.disabled = false;
  }
  async function makeBrief(btn) {
    if (btn) { btn.disabled = true; btn.dataset.label = btn.textContent; btn.textContent = tr('Writing…', '작성 중…'); }
    try {
      if (shared()) { await invoke('brief'); U().toast(tr('Your briefing is ready', '브리핑이 준비되었습니다')); }
      else { await localScan(true); await localBrief(true); }
    } catch (err) { U().toast(tr('Could not write the briefing: ', '브리핑을 작성하지 못했습니다: ') + err.message, 'bad'); }
    if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = btn.dataset.label; }
  }

  // Demo mode: run the same rules in this browser so the screens show real findings from the sample data.
  const SCAN_COLLS = ['tasks', 'meetings', 'crm_accounts', 'crm_activities', 'inv_invoices', 'inv_settings', 'goals', 'projects', 'activity', 'cal_away', 'cal_events', 'people', 'ai_suggestions'];
  function demoData() { const d = {}; SCAN_COLLS.forEach((c) => (d[c] = S().list(c))); d.people = H().people(); return d; }
  function demoAdmins() { const p = H().people().map((x) => x.id); return p.includes('jack') ? ['jack'] : p.slice(0, 1); }
  async function localScan(force) {
    if (shared() || S().practice.on) return;
    const M = await rules(); if (!M) return;
    const s = window.HHOS_AI ? window.HHOS_AI.settings() : {};
    if (s.enabled === false || s.insights === false) return;
    const put = M.reconcile(S().list('insights'), M.scan(demoData(), { now: new Date(), admins: demoAdmins(), config: M.configOf(S().get('ai_settings', 'insights')) }), new Date());
    if (!put.length && !force) return;
    put.forEach((r) => S().put('insights', r, { raw: true }));
  }
  async function localBrief(force) {
    if (shared() || S().practice.on) return;
    const M = await rules(); if (!M) return;
    const pid = me(); const id = `brief_${today()}_${pid}`;
    if (!force && S().get('ai_briefings', id)) return;
    const f = M.briefFacts(pid, demoData(), { now: new Date(), isAdmin: H().isAdmin(), insights: S().list('insights') });
    const b = M.plainBrief(f); const old = S().get('ai_briefings', id);
    S().put('ai_briefings', { id, to: pid, date: f.date, monday: f.monday, headline: b.headline, headlineEn: b.headlineEn, items: b.items, rest: b.rest, company: f.company, moved: f.moved, ai: false, at: new Date().toISOString(), trigger: 'demo', createdBy: 'ai', rating: old && old.rating || {} }, { raw: true });
  }
  let demoTimer = 0;
  function demoWatch() {
    if (shared()) return;
    const run = () => { clearTimeout(demoTimer); demoTimer = setTimeout(() => { localScan(false).then(() => localBrief(false)); }, 600); };
    SCAN_COLLS.concat(['ai_settings']).forEach((c) => S().on(c, run));
    run();
  }
  document.addEventListener('hhos:ready', demoWatch, { once: true });

  // ---------------------------------------------------------------- styles
  function css() {
    if (document.getElementById('ins-css')) return;
    const s = document.createElement('style'); s.id = 'ins-css';
    s.textContent = `
.ins-stack{display:flex;flex-direction:column;gap:16px;margin-bottom:16px}
.ins-hero{position:relative;display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1.6fr);gap:28px;padding:26px 28px;border-radius:18px;overflow:hidden;
  background:linear-gradient(135deg,#fff6ef 0%,#fffaf6 38%,#f2f5ff 100%);border:1px solid color-mix(in srgb,var(--brass) 18%,var(--line));box-shadow:var(--lift)}
.ins-hero::after{content:"";position:absolute;right:-90px;top:-120px;width:300px;height:300px;border-radius:50%;background:radial-gradient(circle,color-mix(in srgb,var(--brass) 16%,transparent) 0%,transparent 70%);pointer-events:none}
.ins-hero.empty{grid-template-columns:1fr}
.ins-hero > .ins-lead{grid-column:1;grid-row:1}
.ins-hero > .ins-body{grid-column:2;grid-row:1 / span 2}
.ins-hero > .ins-foot{grid-column:1;grid-row:2;align-self:end;position:relative;z-index:1}
.ins-lead{display:flex;flex-direction:column;min-width:0;position:relative;z-index:1}
.ins-kick{display:flex;align-items:center;flex-wrap:wrap;gap:8px 10px;font-size:13px;font-weight:650;color:var(--brass);letter-spacing:.01em}
.ins-kick .sun{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:var(--brass);color:#fff;box-shadow:0 6px 16px color-mix(in srgb,var(--brass) 35%,transparent)}
.ins-src{font-size:12px;font-weight:500;color:var(--muted);display:inline-flex;align-items:center;gap:5px}
.ins-hl{font:700 23px/1.35 var(--display);letter-spacing:-.015em;margin:14px 0 0;color:var(--ink);text-wrap:balance}
.ins-sub{margin:10px 0 0;font-size:13.5px;line-height:1.5;color:var(--muted)}
.ins-foot{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding-top:20px}
.ins-lead .ins-foot{margin-top:auto}
.ins-body{min-width:0;position:relative;z-index:1;display:flex;flex-direction:column;gap:14px}
.ins-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}
.ins-col h3{display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:650;color:var(--muted);margin:0 0 8px;letter-spacing:.01em}
.ins-col h3 em{font-style:normal;font-size:11.5px;min-width:20px;height:20px;padding:0 6px;border-radius:10px;display:inline-grid;place-items:center;background:var(--panel);color:var(--ink);box-shadow:inset 0 0 0 1px var(--line)}
.ins-col.watch h3 em{background:var(--brass);color:#fff;box-shadow:none}
.ins-it{display:grid;grid-template-columns:28px minmax(0,1fr) 14px;gap:10px;align-items:start;padding:11px 12px;margin:0 0 8px;border-radius:12px;color:var(--ink);cursor:pointer;font-size:13.5px;line-height:1.45;border:1px solid color-mix(in srgb,var(--line) 70%,transparent);background:var(--panel);width:100%;text-align:left;font-family:inherit;box-shadow:0 1px 2px rgba(18,24,40,.05);transition:transform .12s ease,box-shadow .12s ease,border-color .12s ease}
.ins-it:hover{transform:translateY(-1px);box-shadow:0 6px 16px rgba(18,24,40,.09);border-color:color-mix(in srgb,var(--accent) 30%,var(--line))}
.ins-it:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.ins-it .ic{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;background:var(--accent-soft);color:var(--accent)}
.ins-col.waiting .ins-it .ic{background:var(--sky-soft);color:var(--sky)}
.ins-col.watch .ins-it .ic{background:var(--brass-soft);color:var(--brass)}
.ins-it.critical .ic{background:var(--bad-soft)!important;color:var(--bad)!important}
.ins-it.warning .ic{background:var(--warn-soft)!important;color:var(--warn)!important}
.ins-it .tx{padding-top:4px}
.ins-it .go{color:var(--muted);align-self:center;opacity:.6}
.ins-it:hover .go{opacity:1;color:var(--accent)}
.ins-clear{margin:auto 0;font:600 16px/1.4 var(--display);color:var(--ok)}
.ins-co{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding-top:12px;border-top:1px dashed color-mix(in srgb,var(--ink) 14%,transparent)}
.ins-co .lb{font-size:12.5px;font-weight:650;color:var(--muted);margin-right:2px}
.ins-chip{display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:999px;border:1px solid var(--line);background:color-mix(in srgb,var(--panel) 80%,transparent);font:500 12.5px/1.3 var(--font);color:var(--ink);cursor:pointer;text-align:left}
.ins-chip:hover{border-color:color-mix(in srgb,var(--accent) 35%,var(--line));color:var(--accent)}
.ins-more{margin-left:auto;font-size:12.5px;font-weight:600}
:root[data-theme="dark"] .ins-hero{background:linear-gradient(135deg,#231a16 0%,#171a22 45%,#161b2e 100%)}
@media (max-width:1100px){.ins-hero{grid-template-columns:1fr;gap:18px}.ins-hero > .ins-lead,.ins-hero > .ins-body,.ins-hero > .ins-foot{grid-column:1;grid-row:auto}.ins-hero > .ins-foot{padding-top:4px}}
@media (max-width:600px){.ins-hero{padding:20px 18px;border-radius:16px}.ins-hl{font-size:20px}.ins-cols{grid-template-columns:1fr}}
.ins-rate{display:inline-flex;gap:4px}
.ins-rate .btn.on{background:var(--accent-soft);border-color:color-mix(in srgb,var(--accent) 35%,var(--line));color:var(--accent)}
.ins-list{display:flex;flex-direction:column}
.ins-a{display:grid;grid-template-columns:10px minmax(0,1fr);gap:12px;padding:12px 0;border-top:1px solid var(--line)}
.ins-a:first-child{border-top:0;padding-top:4px}
.ins-a .lv{width:10px;height:10px;border-radius:3px;margin-top:6px;background:var(--line-2)}
.ins-a.critical .lv{background:var(--bad)}
.ins-a.warning .lv{background:var(--warn)}
.ins-a.weekly .lv{background:var(--sky)}
.ins-a b{font-size:14.5px;font-weight:650;line-height:1.35;display:block}
.ins-a b a{color:inherit;text-decoration:none}
.ins-a b a:hover{text-decoration:underline}
.ins-a p{margin:2px 0 0;font-size:13px;color:var(--muted)}
.ins-a .meta{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;margin-top:4px;font-size:12.5px;color:var(--muted)}
.ins-a .meta .crit{color:var(--bad);font-weight:650}
.ins-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.ins-grp{margin-bottom:18px}
.ins-grp > h3{font-size:13px;font-weight:650;margin:0 0 6px;display:flex;gap:8px;align-items:baseline}
.ins-grp > h3 em{font-style:normal;color:var(--muted);font-weight:500}
.ins-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:16px}
.ins-bar .seg{margin-right:auto}
.ins-bar small{color:var(--muted);font-size:12.5px}
.ins-empty{padding:18px 4px;color:var(--muted);font-size:14px}
.ins-rules{display:flex;flex-direction:column}
.ins-rule{display:grid;grid-template-columns:22px minmax(0,1fr) auto;gap:12px;align-items:start;padding:12px 0;border-top:1px solid var(--line)}
.ins-rule:first-child{border-top:0;padding-top:0}
.ins-rule input[type=checkbox]{width:18px;height:18px;margin-top:2px}
.ins-rule b{font-size:14px;display:block}
.ins-rule .d{font-size:12.5px;color:var(--muted);margin-top:2px;line-height:1.55}
.ins-rule .d input{width:64px;min-height:28px;padding:2px 6px;font-size:13px;display:inline-block;margin:0 2px}
.ins-rule .st{font-size:12.5px;color:var(--muted);text-align:right;white-space:nowrap;line-height:1.5}
.ins-rule .st .warn{color:var(--warn);font-weight:600}
.ins-who{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.ins-who button{display:inline-flex;align-items:center;gap:6px;padding:4px 10px 4px 4px;border:1px solid var(--line);border-radius:999px;background:var(--panel);font:inherit;font-size:13px;cursor:pointer}
.ins-who button.on{border-color:var(--accent);background:var(--accent-soft);font-weight:600}
.ins-who button:disabled{cursor:default}
.ins-pair{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-bottom:6px}
@media(max-width:600px){.ins-rule{grid-template-columns:22px minmax(0,1fr)}.ins-rule .st{grid-column:2;text-align:left}.ins-pair{grid-template-columns:1fr}}
`;
    document.head.appendChild(s);
  }

  // ---------------------------------------------------------------- pieces
  function actions(r, opts) {
    const o = opts || {};
    return `<div class="ins-acts">
      ${r.record && (r.record.href || r.record.coll === 'tasks') ? `<button class="btn sm" data-ins-open="${e(r.id)}">${e(tr('Open', '열기'))}</button>` : ''}
      ${o.restore ? `<button class="btn sm ghost" data-ins-restore="${e(r.id)}">${e(tr('Show again', '다시 보기'))}</button>` : `
      <button class="btn sm ghost" data-ins-snooze="1" data-id="${e(r.id)}">${e(tr('Tomorrow', '내일 다시'))}</button>
      <button class="btn sm ghost" data-ins-snooze="7" data-id="${e(r.id)}">${e(tr('Next week', '다음 주에'))}</button>
      <button class="btn sm ghost" data-ins-nu="${e(r.id)}">${e(tr('Not useful', '쓸모없음'))}</button>`}
    </div>`;
  }
  function alertRow(r, opts) {
    const o = opts || {}; const lv = LEVEL[r.level] || LEVEL.brief;
    const rl = ruleOf(r.rule);
    const who = o.everyone ? (r.to || []).map((p) => U().personName(p, true)).join(', ') : '';
    const until = r.snoozed && r.snoozed[me()];
    return `<div class="ins-a ${e(r.level)}"><span class="lv" aria-hidden="true"></span><div>
      <b><a href="#" data-ins-open="${e(r.id)}">${e(title(r))}</a></b>${detail(r) ? `<p>${e(detail(r))}</p>` : ''}
      <div class="meta">${r.level === 'critical' ? `<span class="crit">${e(tr(lv[0], lv[1]))}</span>` : ''}${rl ? `<span>${e(tr(rl.en, rl.ko))}</span>` : ''}${who ? `<span>${e(tr('For', '대상'))} ${e(who)}</span>` : ''}<span>${e(tr('First seen', '처음 발견'))} <time>${e(U().timeAgo(r.firstSeen))}</time></span>${until && until > today() ? `<span>${e(tr('snoozed until', '미룸:'))} ${e(U().fmtDate(until))}</span>` : ''}</div>
      ${o.noActions ? '' : actions(r, o)}</div></div>`;
  }
  function bind(el) {
    const get = (id) => S().get('insights', id);
    el.querySelectorAll('[data-ins-open]').forEach((b) => (b.onclick = (ev) => { ev.preventDefault(); const r = get(b.dataset.insOpen); if (r) open(r.record); }));
    el.querySelectorAll('[data-ins-snooze]').forEach((b) => (b.onclick = () => { const r = get(b.dataset.id); if (r) snooze(r, Number(b.dataset.insSnooze)); }));
    el.querySelectorAll('[data-ins-nu]').forEach((b) => (b.onclick = () => { const r = get(b.dataset.insNu); if (r) notUseful(r); }));
    el.querySelectorAll('[data-ins-restore]').forEach((b) => (b.onclick = () => { const r = get(b.dataset.insRestore); if (r) restore(r); }));
    el.querySelectorAll('[data-brief-item]').forEach((b) => (b.onclick = () => { try { open(JSON.parse(b.dataset.briefItem)); } catch (x) { /* ignore */ } }));
    el.querySelectorAll('[data-brief-rate]').forEach((b) => (b.onclick = () => { const br = S().get('ai_briefings', b.dataset.id); if (br) rate(br, b.dataset.briefRate); }));
    el.querySelectorAll('[data-brief-make]').forEach((b) => (b.onclick = () => makeBrief(b)));
    el.querySelectorAll('[data-ins-check]').forEach((b) => (b.onclick = () => checkNow(b)));
  }

  /** The briefing card (Home > Me): a full-width hero above the rest of the page. */
  const SUN = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2.1M12 19.1v2.1M4.9 4.9l1.5 1.5M17.6 17.6l1.5 1.5M2.8 12h2.1M19.1 12h2.1M4.9 19.1l1.5-1.5M17.6 6.4l1.5-1.5"/></svg>';
  function briefCard() {
    const b = briefing(); const ko = isKo();
    const s = window.HHOS_AI ? window.HHOS_AI.settings() : {};
    const kicker = (extra) => `<div class="ins-kick"><span class="sun">${SUN}</span><span>${e(tr('Morning briefing', '아침 브리핑'))}</span>${extra || ''}</div>`;
    if (!b) {
      const off = s.enabled === false || s.briefing === false;
      return `<section class="ins-hero empty" aria-label="${e(tr('Morning briefing', '아침 브리핑'))}"><div class="ins-lead">${kicker()}
        <p class="ins-hl">${e(off ? tr('The morning briefing is switched off.', '아침 브리핑이 꺼져 있습니다.') : tr('Your day, in one look, every working morning at 07:50.', '영업일 아침 07:50, 오늘 하루를 한눈에.'))}</p>
        <p class="ins-sub">${e(off ? tr('An admin can turn it on in Settings > AI.', '관리자가 설정 > AI에서 켤 수 있습니다.') : tr('Today\'s meetings and deadlines, what waits on you, and the alerts that matter most.', '오늘의 회의와 마감, 나를 기다리는 일, 가장 중요한 알림을 정리합니다.'))}</p>
        ${off ? '' : `<div class="ins-foot"><button class="btn primary" data-brief-make>${e(tr('Make my briefing now', '지금 브리핑 만들기'))}</button></div>`}</div></section>`;
    }
    const item = (it) => {
      const link = { coll: it.coll, id: it.id, href: it.href };
      const lv = it.level === 'critical' || it.level === 'warning' ? it.level : '';
      return `<button type="button" class="ins-it ${lv}" data-brief-item="${e(JSON.stringify(link))}"><span class="ic">${U().icon(KIND_ICON[it.kind] || 'dot', 14)}</span><span class="tx">${e(ko ? it.text : it.textEn || it.text)}</span><span class="go">${U().icon('chev', 14)}</span></button>`;
    };
    const cols = ['today', 'waiting', 'watch'].map((k) => { const list = (b.items || []).filter((i) => i.section === k); return list.length ? `<div class="ins-col ${k}"><h3>${e(tr(SECTION[k][0], SECTION[k][1]))}<em>${list.length}</em></h3>${list.map(item).join('')}</div>` : ''; }).join('');
    const moved = b.moved && (ko ? b.moved.ko : b.moved.en);
    const r = (b.rating || {})[me()];
    const at = b.at ? new Date(b.at).toLocaleTimeString(ko ? 'ko-KR' : 'en-US', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' }) : '';
    const co = (b.company || []).map((c) => `<button type="button" class="ins-chip" data-brief-item="${e(JSON.stringify({ href: c.href }))}">${U().icon(KIND_ICON[c.kind] || 'dot', 13)}<span>${e(ko ? c.ko : c.en)}</span></button>`).join('');
    return `<section class="ins-hero" aria-label="${e(tr('Morning briefing', '아침 브리핑'))}">
      <div class="ins-lead">${kicker(`<span class="ins-src">${b.ai ? U().icon('spark', 12) : ''}${e(b.ai ? tr('Written by AI', 'AI 작성') : tr('From the OS rules', 'OS 규칙'))}${at ? ' · ' + e(at) : ''}</span>`)}
        <p class="ins-hl">${e(ko ? b.headline : b.headlineEn || b.headline)}</p>
        ${moved ? `<p class="ins-sub">${e(moved)}</p>` : ''}
</div>
      <div class="ins-body">${cols ? `<div class="ins-cols">${cols}</div>` : `<p class="ins-clear">${e(tr('Nothing needs you this morning.', '오늘 아침 챙길 일이 없습니다.'))}</p>`}
        ${co || b.rest ? `<div class="ins-co">${co ? `<span class="lb">${e(tr(SECTION.company[0], SECTION.company[1]))}</span>${co}` : ''}${b.rest ? `<a class="ins-more" href="#inbox/attention">${e(tr(`${b.rest} more in Needs attention`, `주의 필요에 ${b.rest}건 더`))}</a>` : ''}</div>` : ''}
      </div>
      <div class="ins-foot">
          <span class="ins-rate" role="group" aria-label="${e(tr('Rate this briefing', '브리핑 평가'))}"><button class="btn sm ${r === 'up' ? 'on' : ''}" data-brief-rate="up" data-id="${e(b.id)}" aria-pressed="${r === 'up'}">${e(tr('Useful', '도움 됨'))}</button><button class="btn sm ${r === 'down' ? 'on' : ''}" data-brief-rate="down" data-id="${e(b.id)}" aria-pressed="${r === 'down'}">${e(tr('Not useful', '도움 안 됨'))}</button></span>
          <button class="btn sm ghost" data-brief-make>${e(tr('Refresh', '다시 만들기'))}</button>
        </div></section>`;
  }

  /** The Needs attention card (Home > Me): the top five for this person. */
  function attentionCard() {
    const list = mine().filter((r) => r.level !== 'weekly' || new Date().getDay() === 1);
    const top = list.slice(0, 5);
    return `<div class="card"><div class="card-head"><h2>${e(tr('Needs attention', '주의 필요'))}${list.length ? ` <span class="muted" style="font-weight:500">${list.length}</span>` : ''}</h2><a class="btn sm ghost" href="#inbox/attention">${e(tr('All', '전체'))}</a></div>
      ${top.length ? `<div class="ins-list">${top.map((r) => alertRow(r)).join('')}</div>` : `<div class="ins-empty">${e(tr('Nothing needs your attention. The OS checks every 15 minutes.', '주의가 필요한 일이 없습니다. OS가 15분마다 확인합니다.'))}</div>`}</div>`;
  }
  /** Home > Me: briefing and Needs attention side by side. */
  function homeHtml() { css(); const n = mine().length; return `<div class="ins-stack" data-ins-home>${briefCard()}${n ? attentionCard() : ''}</div>`; }

  // ---------------------------------------------------------------- Inbox > Needs attention
  let scope = '';
  function inboxTab(el) {
    css();
    const admin = H().isAdmin();
    if (!admin) scope = 'me';
    else if (!scope) scope = mine().length || !everyone().length ? 'me' : 'all'; // an admin with nothing of their own starts on the team view
    const list = scope === 'all' ? everyone() : mine();
    const groups = ['critical', 'warning', 'brief', 'weekly'].map((lv) => [lv, list.filter((r) => r.level === lv)]).filter(([, l]) => l.length);
    const hid = scope === 'me' ? hidden() : [];
    const pk = S().get('ai_settings', 'pickup') || {};
    const scanned = shared() ? (pk.scan ? `${e(tr('Last checked', '마지막 확인'))} <time>${e(U().timeAgo(pk.scan))}</time>` : e(tr('Not checked yet', '아직 확인 전'))) : e(tr('Demo: checked in this browser', '데모: 이 브라우저에서 확인'));
    el.innerHTML = `<div style="padding:16px 18px">
      <div class="ins-bar">${admin ? `<div class="seg" role="group" aria-label="${e(tr('Whose alerts', '누구의 알림'))}"><button data-scope="me" class="${scope === 'me' ? 'on' : ''}" aria-pressed="${scope === 'me'}">${e(tr('For me', '나에게 온 것'))} <em>${mine().length}</em></button><button data-scope="all" class="${scope === 'all' ? 'on' : ''}" aria-pressed="${scope === 'all'}">${e(tr('Everyone', '전체'))} <em>${everyone().length}</em></button></div>` : '<span style="margin-right:auto"></span>'}
        <small>${scanned}</small><button class="btn sm" data-ins-check>${e(tr('Check now', '지금 확인'))}</button></div>
      ${groups.length ? groups.map(([lv, l]) => `<div class="ins-grp"><h3>${e(tr(LEVEL[lv][0], LEVEL[lv][1]))} <em>${l.length}</em></h3><div class="ins-list">${l.map((r) => alertRow(r, { everyone: scope === 'all', noActions: scope === 'all' && !(r.to || []).includes(me()) })).join('')}</div></div>`).join('')
        : `<div class="ins-empty">${e(scope === 'all' ? tr('Nothing open across the team.', '팀 전체에 열린 알림이 없습니다.') : tr('Nothing needs your attention. Alerts close themselves when the problem is fixed.', '주의가 필요한 일이 없습니다. 문제가 해결되면 알림은 스스로 닫힙니다.'))}</div>`}
      ${hid.length ? `<details class="ai-done" style="margin-top:6px"><summary>${e(tr(`Snoozed or hidden by you (${hid.length})`, `내가 미루거나 숨긴 항목 (${hid.length})`))}</summary><div class="ins-list" style="margin-top:8px">${hid.map((r) => alertRow(r, { restore: true })).join('')}</div></details>` : ''}
    </div>`;
    el.querySelectorAll('[data-scope]').forEach((b) => (b.onclick = () => { scope = b.dataset.scope; inboxTab(el); }));
    bind(el);
  }

  // ---------------------------------------------------------------- Settings > AI: rules and briefing
  function settingsCards(el) {
    css();
    const admin = H().isAdmin();
    const M = R; if (!M) { el.innerHTML = ''; rules().then((m) => { if (m && el.isConnected) settingsCards(el); }); return; }
    const cfg = M.configOf(S().get('ai_settings', 'insights'));
    const rows = S().list('insights');
    const stats = (id) => { const rs = rows.filter((r) => r.rule === id); const open = rs.filter((r) => r.status === 'open').length; const nu = rs.filter((r) => r.notUseful && Object.keys(r.notUseful).length).length; return { open, total: rs.length, nu }; };
    const people = H().people();
    const whoPick = (key) => `<div class="ins-who" role="group">${people.map((p) => `<button type="button" data-who="${key}" data-p="${e(p.id)}" class="${cfg[key] === p.id ? 'on' : ''}" aria-pressed="${cfg[key] === p.id}" ${admin ? '' : 'disabled'}>${U().avatar(p.id)}<span>${e(U().personName(p.id, true))}</span></button>`).join('')}</div>`;
    const ko = isKo();
    const descHtml = (r, c) => {
      const txt = ko ? r.descKo : r.desc;
      return e(txt).replace(/\{(\w+)\}/g, (_, k) => admin ? `<input type="number" min="1" max="365" data-rule="${e(r.id)}" data-param="${e(k)}" value="${e(c[k])}"  aria-label="${e(tr(PARAM[k] ? PARAM[k][0] : k, PARAM[k] ? PARAM[k][1] : k))}">` : `<b style="display:inline;font-size:inherit">${e(c[k])}</b>`);
    };
    const month = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 7);
    const briefs = S().list('ai_briefings').filter((b) => String(b.date || '').slice(0, 7) === month);
    let up = 0, down = 0; briefs.forEach((b) => Object.values(b.rating || {}).forEach((v) => { if (v === 'up') up++; else if (v === 'down') down++; }));
    el.innerHTML = `<div class="card"><div class="card-head"><h2>${e(tr('Morning briefing', '아침 브리핑'))}</h2><button class="btn sm" data-brief-make>${e(tr('Make my briefing now', '지금 브리핑 만들기'))}</button></div>
        <p class="small muted" style="margin:0">${e(tr('07:50 KST, Monday to Friday, for every member with a sign-in. Skips public holidays, company closed days and anyone away all day. AI picks the 7 most useful items and writes them in Korean and English; when AI is off or over budget, the OS writes a plain version from the same facts.', '월~금 07:50(한국 시간), 로그인 계정이 있는 모든 구성원에게 보냅니다. 공휴일, 회사 휴무일, 종일 부재인 사람은 건너뜁니다. AI가 가장 유용한 7개를 골라 한국어와 영어로 씁니다. AI가 꺼져 있거나 예산을 넘으면 같은 정보로 OS가 기본 브리핑을 씁니다.'))}</p>
        <p class="small" style="margin:10px 0 0">${e(tr(`This month: ${briefs.length} briefings, rated useful ${up}, not useful ${down}.`, `이번 달: 브리핑 ${briefs.length}건, 도움 됨 ${up}, 도움 안 됨 ${down}.`))}</p></div>
      <div class="card"><div class="card-head"><h2>${e(tr('Insight rules', '인사이트 규칙'))}</h2>${admin ? '' : `<span class="small muted">${e(tr('Admins change these', '관리자가 변경합니다'))}</span>`}</div>
        <p class="small muted" style="margin:0 0 14px">${e(tr('Plain checks that run every 15 minutes. No AI and no cost. Each alert closes itself when the problem is fixed. Starting values are guesses: tune them, or switch off a rule people mark not useful.', '15분마다 실행되는 단순 확인 규칙입니다. AI와 비용이 없습니다. 문제가 해결되면 알림은 스스로 닫힙니다. 처음 값은 추정값이니 조정하거나, 쓸모없다는 표시가 많은 규칙은 끄세요.'))}</p>
        <div class="ins-pair"><div><b class="small">${e(tr('Finance lead (invoices go to them)', '재무 담당 (계산서 알림 수신)'))}</b>${whoPick('financeLead')}</div><div><b class="small">${e(tr('Co-signer for large payments', '고액 지급 공동 결재자'))}</b>${whoPick('cosigner')}</div></div>
        <div class="ins-rules" style="margin-top:12px">${M.RULES.map((r) => {
          const c = cfg.rules[r.id]; const st = stats(r.id); const lv = LEVEL[r.level];
          const nuPct = st.total ? Math.round((st.nu / st.total) * 100) : 0;
          return `<div class="ins-rule"><input type="checkbox" data-rule-on="${e(r.id)}" ${c.on !== false ? 'checked' : ''} ${admin ? '' : 'disabled'} aria-label="${e(tr(r.en, r.ko))}">
            <div><b>${e(tr(r.en, r.ko))}</b><div class="d">${descHtml(r, c)}<br>${e(tr('Goes to', '받는 사람'))}: ${e(tr(r.who, r.whoKo))} · ${e(tr(lv[0], lv[1]))}</div></div>
            <div class="st">${e(tr(`${st.open} open`, `열림 ${st.open}`))}${st.nu ? `<br><span class="${nuPct >= 50 ? 'warn' : ''}">${e(tr(`${nuPct}% not useful`, `쓸모없음 ${nuPct}%`))}</span>` : ''}</div></div>`;
        }).join('')}</div></div>`;
    bind(el);
    if (!admin) return;
    const save = (patch) => { const cur = S().get('ai_settings', 'insights') || { id: 'insights', rules: {} }; S().put('ai_settings', Object.assign({ id: 'insights', rules: {} }, cur, patch)); };
    const saveRule = (id, patch) => { const cur = (S().get('ai_settings', 'insights') || {}).rules || {}; save({ rules: Object.assign({}, cur, { [id]: Object.assign({}, cur[id] || {}, patch) }) }); };
    el.querySelectorAll('[data-rule-on]').forEach((c) => (c.onchange = () => saveRule(c.dataset.ruleOn, { on: c.checked })));
    el.querySelectorAll('[data-param]').forEach((i) => (i.onchange = () => { const v = Math.max(1, Math.min(365, Math.round(Number(i.value) || 1))); saveRule(i.dataset.rule, { [i.dataset.param]: v }); }));
    el.querySelectorAll('[data-who]').forEach((b) => (b.onclick = () => save({ [b.dataset.who]: b.dataset.p })));
  }

  window.HHOS_INSIGHTS = { visible, mine, everyone, count, briefing, homeHtml, bind, inboxTab, settingsCards, checkNow, makeBrief, rules };
})();
