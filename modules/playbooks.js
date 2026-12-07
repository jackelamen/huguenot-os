/* Huguenot OS · Playbooks: checklists that start themselves.
   A playbook is a checklist template. Each step has an owner (a person, or "the account's owner"),
   a due date counted from an anchor day, and an optional sign-off flag. A real business event starts
   a run of it: a clinic moving to Trading starts New account set-up; the end of each month starts
   Month-end close. Every step becomes an ordinary task (tasks.run = run id), so Home, Tasks,
   Calendar, Inbox and notifications all work unchanged. When every step is done the run closes itself.

   Collections
     pb_templates  admin edits of the built-in templates, by id (built-ins live in DEFAULTS below)
     pb_runs       { templateId, title, subject:{kind,id,label,href}, anchor, status open|done|cancelled, startedAt, startedBy, doneAt }
                   Runs carry no owner field on purpose: any member may tick them closed.
     pb_settings   'settings' { standIns: [{ from, to, until }] }  e.g. Sunkyung's steps go to Jungwoo until she starts
   Routes
     #close, #close/<YYYY-MM>   Month-end close page (Sales & finance)
     #playbooks, #playbooks/<templateId>   all checklists and the template editor (reached from Month-end, CRM and Settings)
   Other modules use window.HHOS_PLAYBOOKS: onCrmStage(account), runsFor(kind, id), renderRunCard(el, run), startCrm(tplId, account).

   GUESS: step lists, owners and day offsets are first drafts from the strategy brief (Sections 12 and 14) and the
   Roles chart v1. Gwangsu and Jungwoo confirm them; admins change them in #playbooks without code. */
(function () {
  'use strict';
  const H = () => window.HHOS;
  const isKo = () => !!(window.HHOS_I18N && window.HHOS_I18N.lang === 'ko');
  const tx = (en, ko) => (isKo() ? ko : en);
  const MON_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  // ------------------------------------------------------------ built-in templates
  // owner: person id, or 'accountOwner' (the CRM account's owner). offset: days from the anchor.
  const DEFAULTS = [
    {
      id: 'new_account', title: 'New account set-up', ko: '신규 거래처 등록',
      trigger: { kind: 'crm_stage', stage: 'trading', pipelines: ['sales', 'opening'] },
      anchorLabel: 'the day the clinic moves to Trading', anchorKo: '거래 중으로 옮긴 날',
      accountable: 'gscho', enabled: true,
      steps: [
        { id: 'docs', title: 'Collect business registration and care-institution number', ko: '사업자등록증·요양기관번호 받기', owner: 'sklee', offset: 2, note: 'Save copies in Docs > Contracts. Check the names match the CRM record.' },
        { id: 'psy', title: 'Check psychotropic handling details', ko: '향정신성의약품 취급 정보 확인', owner: 'sklee', offset: 2, note: 'Which psychotropics they order and who signs for them (NIMS).' },
        { id: 'terms', title: 'Agree supply prices and payment terms', ko: '공급단가·결제조건 합의', owner: 'accountOwner', offset: 3, note: 'Save the price agreement in Docs and add the prices to Invoice checker > Contract prices.' },
        { id: 'approve', title: 'Approve the new account', ko: '신규 거래처 승인', owner: 'gscho', offset: 4, signoff: true, note: 'Sign-off: documents complete, prices and terms agreed.' },
        { id: 'sims', title: 'Register the account and prices in SIMS', ko: 'SIMS에 거래처·단가 등록', owner: 'sklee', offset: 5 },
        { id: 'order', title: 'Confirm the first order and delivery date', ko: '첫 주문·배송일 확정', owner: 'sklee', offset: 7, note: 'No Friday dispatch for cold-chain items; avoid Friday for psychotropics.' },
        { id: 'delivered', title: 'Confirm the first delivery arrived complete', ko: '첫 배송 정상 도착 확인', owner: 'sklee', offset: 10 },
        { id: 'checkin', title: 'Check-in visit after the first month', ko: '첫 달 이후 방문 점검', owner: 'accountOwner', offset: 37, note: 'How was ordering and delivery? Anything to improve? Log the visit in CRM.' },
      ],
    },
    {
      id: 'month_end', title: 'Month-end close', ko: '월마감',
      // firstMonth: the first close that starts by itself (December 2026), so going live does not drop a month of overdue steps on anyone.
      trigger: { kind: 'monthly', before: 7, after: 15, firstMonth: '2026-12' },
      anchorLabel: 'the last day of the month', anchorKo: '그달 말일',
      accountable: 'gscho', enabled: true,
      steps: [
        { id: 'collect', title: 'Update the collections plan', ko: '수금계획서 업데이트', owner: 'sklee', offset: -5, note: 'Unpaid clinics, amounts and expected payment dates.' },
        { id: 'payreq', title: 'Drug purchase expense request', ko: '약품구매 지출결의서 상신', owner: 'sklee', offset: 0, note: 'End-of-month payment to suppliers. Run it through Invoice checker first.' },
        { id: 'payok', title: 'Approve the supplier payments', ko: '매입대금 지급 승인', owner: 'gscho', offset: 0, signoff: true, note: 'Jungwoo co-signs above the agreed amount.' },
        { id: 'bank', title: 'Match bank deposits to sales invoices', ko: '입금내역과 매출 대조', owner: 'sklee', offset: 2, note: 'KB deposits, 결제선생 and SIMS against what each clinic was billed.' },
        { id: 'recon', title: 'Reconcile sales and purchases in SIMS', ko: 'SIMS 매출·매입 마감 대조', owner: 'sklee', offset: 3, note: 'Statements (거래명세서) against SIMS vouchers; fix price and quantity differences.' },
        { id: 'fees', title: 'Warehouse and delivery fee request', ko: '창고 보관료·배송비 품의서', owner: 'sklee', offset: 5, note: 'Wonjin Medipharm storage, Yongma delivery.' },
        { id: 'tax', title: 'Issue and check tax invoices', ko: '세금계산서 발행·확인', owner: 'sklee', offset: 8, note: 'Monthly consolidated invoices are due by the 10th.' },
        { id: 'cso', title: 'CSO performance and settlement', ko: 'CSO 실적·정산', owner: 'sklee', offset: 7 },
        { id: 'kpis', title: 'Check KPIS supply report', ko: 'KPIS 공급내역 보고 확인', owner: 'sklee', offset: 7, note: 'GUESS: confirm the reporting deadline with Gwangsu.' },
        { id: 'nims', title: 'Check NIMS records match SIMS', ko: 'NIMS와 SIMS 일치 확인', owner: 'sklee', offset: 7 },
        { id: 'accountant', title: 'Send the close pack to the accountant', ko: '세무사에게 마감 자료 전달', owner: 'sklee', offset: 10 },
        { id: 'signoff', title: 'Sign off the month', ko: '월마감 최종 승인', owner: 'gscho', offset: 12, signoff: true },
      ],
    },
  ];
  // GUESS: Jungwoo covers orders and purchasing until Sunkyung starts (decided 7 Dec 2026); start date not fixed.
  const DEFAULT_STANDINS = [{ from: 'sklee', to: 'jwsong', until: '2027-02-01' }];

  // Korean for step titles everywhere they show up as tasks (exact-match table).
  function registerKo(defaultsOnly) {
    const I = window.HHOS_I18N; if (!I || !I.KO) return;
    // Before boot only the built-ins: reading the store this early would cache an empty or local copy.
    (defaultsOnly === true ? DEFAULTS : templates()).forEach((t) => { if (t.ko) I.KO[t.title] = t.ko; (t.steps || []).forEach((s) => { if (s.ko) I.KO[s.title] = s.ko; }); });
    Object.assign(I.KO, {
      'Month-end': '월마감', 'Checklists': '체크리스트', 'Set-up': '등록', 'Edit checklist': '체크리스트 편집', 'All checklists': '전체 체크리스트',
      'Start new account set-up': '신규 거래처 등록 시작', 'Sign-off': '승인', 'Account owner': '거래처 담당자', 'Save checklist': '체크리스트 저장',
      'Add step': '단계 추가', 'Stand-ins': '대행자', 'Running now': '진행 중', 'Finished': '완료됨', 'Templates': '템플릿',
      'Edit checklists': '체크리스트 편집', 'See checklists': '체크리스트 보기',
      'New account set-up and Month-end close start by themselves and give each step to its owner. Change the steps, owners, days and stand-ins here.': '신규 거래처 등록과 월마감은 자동으로 시작되고 각 단계를 담당자에게 맡깁니다. 여기서 단계, 담당자, 날짜, 대행자를 바꿉니다.',
      'New account set-up and Month-end close start by themselves and give each step to its owner. Admins change the steps and owners.': '신규 거래처 등록과 월마감은 자동으로 시작되고 각 단계를 담당자에게 맡깁니다. 단계와 담당자는 관리자가 바꿉니다.',
      'Running checklists and edits to checklist templates (their tasks stay)': '진행 중인 체크리스트와 템플릿 수정 (작업은 남음)',
    });
  }

  // ------------------------------------------------------------ data access
  const store = () => H().store;
  const ui = () => H().ui;
  const me = () => H().me();
  function templates() {
    const saved = H() ? store().list('pb_templates') : [];
    const out = DEFAULTS.map((d) => Object.assign({}, d, saved.find((s) => s.id === d.id) || {}));
    saved.filter((s) => !DEFAULTS.some((d) => d.id === s.id)).forEach((s) => out.push(s));
    return out;
  }
  const template = (id) => templates().find((t) => t.id === id) || null;
  function settings() { return Object.assign({ standIns: DEFAULT_STANDINS }, store().get('pb_settings', 'settings') || {}); }
  const runs = () => store().list('pb_runs');
  const runTasks = (runId) => store().list('tasks').filter((t) => t.run === runId).sort((a, b) => (a.order || 0) - (b.order || 0));
  function runsFor(kind, id) { return runs().filter((r) => r.subject && r.subject.kind === kind && r.subject.id === id && r.status !== 'cancelled').sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt))); }
  function progress(run) { const ts = runTasks(run.id); const done = ts.filter((t) => t.status === 'done').length; return { ts, done, total: ts.length, pct: ts.length ? Math.round((done / ts.length) * 100) : 0 }; }
  const title = (t) => (isKo() && t.ko ? t.ko : t.title);

  // ------------------------------------------------------------ dates
  const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const monthEnd = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
  const ymOf = (d) => d.slice(0, 7);
  const prevYm = (ym) => { const [y, m] = ym.split('-').map(Number); return m === 1 ? (y - 1) + '-12' : y + '-' + String(m - 1).padStart(2, '0'); };
  function monthName(ym) { const [y, m] = ym.split('-').map(Number); return isKo() ? y + '년 ' + m + '월' : MON_EN[m - 1] + ' ' + y; }
  function workday(d) {
    const wd = new Date(d + 'T00:00:00Z').getUTCDay(); if (wd === 0 || wd === 6) return false;
    const C = window.HHOS_CAL; if (C && (C.holidayOn(d) || (C.companyClosed && C.companyClosed(d)))) return false;
    return true;
  }
  /** Due date for a step: anchor + offset, moved back to the working day before if it lands on a weekend or holiday. */
  function dueFor(anchor, step) { let d = addDays(anchor, Number(step.offset) || 0); for (let i = 0; i < 10 && !workday(d); i++) d = addDays(d, -1); return d; }

  // ------------------------------------------------------------ owners
  function resolveOwner(tok, ctx, due) {
    let p = tok === 'accountOwner' ? (ctx.account && ctx.account.owner) || ctx.accountable || '' : tok || '';
    (settings().standIns || []).forEach((s) => { if (s && s.from === p && s.to && (!s.until || due < s.until)) p = s.to; });
    return p;
  }

  // ------------------------------------------------------------ starting a run
  function canWrite() { const a = H().account; return !(a && a.role === 'viewer'); }
  /**
   * Start a run of a template. subject = { kind, id, label, href }. Steps become tasks assigned straight
   * to their owner (the Roles chart decided who does them, so there is no propose-and-accept step).
   * Each person gets one notification for the whole checklist, not one per step.
   */
  function start(tplId, subject, anchor, opts) {
    opts = opts || {};
    const tpl = template(tplId); if (!tpl || !canWrite()) return null;
    const id = opts.id || 'pbr_' + tplId + '_' + subject.id + '_' + Date.now().toString(36);
    if (store().get('pb_runs', id)) return store().get('pb_runs', id);
    const ctx = { account: opts.account || null, accountable: tpl.accountable };
    const run = store().put('pb_runs', { id, templateId: tpl.id, title: tpl.title, ko: tpl.ko || '', subject, anchor, status: 'open', startedAt: new Date().toISOString(), startedBy: me(), accountable: tpl.accountable || '' }, { raw: true });
    const link = { module: subject.href.split('/')[0], id: subject.href.split('/').slice(1).join('/'), label: subject.label };
    const per = {};
    (tpl.steps || []).forEach((s, i) => {
      const due = dueFor(anchor, s); const who = resolveOwner(s.owner, ctx, due);
      store().put('tasks', {
        id: id + '__' + s.id, title: s.title, description: s.note || '', assignee: who, due, status: 'todo', priority: s.signoff ? 'high' : 'med',
        run: id, step: s.id, order: i, signoff: !!s.signoff, link, createdBy: me(),
      }, { quiet: true });
      if (who) per[who] = (per[who] || 0) + 1;
    });
    Object.keys(per).forEach((p) => notify(p, 'pbn_start_' + id + '_' + p, (H().ui.personName(me(), true)) + ' started ' + q(tpl.title + ' · ' + subject.label) + ': ' + per[p] + (per[p] === 1 ? ' step is yours' : ' steps are yours'), subject.href, id));
    return run;
  }
  const q = (s) => '“' + s + '”';
  function notify(to, nid, text, href, runId) {
    if (!to || to === me() || store().get('notifications', nid)) return;
    store().put('notifications', { id: nid, to, from: me(), type: 'playbook', text, link: { coll: 'pb_runs', id: runId, href }, at: new Date().toISOString(), read: false }, { quiet: true });
  }

  /** CRM calls this after an account's stage or pipeline changes. */
  function onCrmStage(account) {
    if (!account || !account.id) return [];
    const started = [];
    templates().forEach((t) => {
      const tr = t.trigger || {};
      if (!t.enabled || tr.kind !== 'crm_stage' || tr.stage !== account.stage) return;
      if (tr.pipelines && tr.pipelines.length && !tr.pipelines.includes(account.pipeline)) return;
      if (runsFor('account', account.id).some((r) => r.templateId === t.id)) return;
      const r = startCrm(t.id, account); if (r) started.push(r);
    });
    if (started.length) ui().toast(started.map((r) => tx(r.title, r.ko || r.title)).join(', ') + tx(' started: ', ' 시작: ') + started.reduce((n, r) => n + runTasks(r.id).length, 0) + tx(' steps', '단계'));
    return started;
  }
  function startCrm(tplId, account) {
    return start(tplId, { kind: 'account', id: account.id, label: account.name, href: 'crm/' + account.id }, ui().today(), { id: 'pbr_' + tplId + '_' + account.id + (runs().some((r) => r.id === 'pbr_' + tplId + '_' + account.id) ? '_' + Date.now().toString(36) : ''), account });
  }

  /** Monthly templates: start this month's run in the window before and after month end. Safe to call often. */
  function ensureMonthly() {
    if (!H() || !canWrite()) return;
    const today = ui().today();
    templates().forEach((t) => {
      const tr = t.trigger || {}; if (!t.enabled || tr.kind !== 'monthly') return;
      [prevYm(ymOf(today)), ymOf(today)].forEach((ym) => {
        const end = monthEnd(ym); const from = addDays(end, -(Number(tr.before) || 7)), to = addDays(end, Number(tr.after) || 15);
        const id = 'pbr_' + t.id + '_' + ym;
        if (today < from || today > to || (tr.firstMonth && ym < tr.firstMonth) || store().get('pb_runs', id)) return;
        start(t.id, { kind: 'month', id: ym, label: monthName(ym), href: 'close/' + ym }, end, { id });
      });
    });
  }

  /** A run closes itself when its last step is done, and reopens if a step is reopened. */
  function sweep() {
    runs().filter((r) => r.status === 'open' || r.status === 'done').forEach((r) => {
      const p = progress(r); if (!p.total) return;
      if (r.status === 'open' && p.done === p.total) {
        store().put('pb_runs', { id: r.id, status: 'done', doneAt: new Date().toISOString() }, { raw: true });
        notify(r.accountable, 'pbn_done_' + r.id, q(r.title + ' · ' + r.subject.label) + ' is complete: all ' + p.total + ' steps done', r.subject.href, r.id);
      } else if (r.status === 'done' && p.done < p.total) store().put('pb_runs', { id: r.id, status: 'open', doneAt: null }, { raw: true });
    });
  }

  /** Who may cancel: admins, whoever started it, or a caller that already checked rights (opts.force, e.g. the CRM undoing a stage). */
  function canCancel(run) { return H().isAdmin() || run.startedBy === me(); }
  function cancel(run, opts) {
    if (!(opts && opts.force) && !canCancel(run)) { ui().toast('Only an admin or whoever started it can cancel a checklist', 'bad'); return; }
    runTasks(run.id).filter((t) => t.status !== 'done').forEach((t) => store().remove('tasks', t.id, { raw: true }));
    store().put('pb_runs', { id: run.id, status: 'cancelled', cancelledAt: new Date().toISOString() }, { raw: true });
    ui().toast(tx('Checklist cancelled. Finished steps are kept.', '체크리스트를 취소했습니다. 끝난 단계는 남겨 둡니다.'));
  }

  /** Remove a run as if it never started: its tasks (done or not), its start notifications and the run itself. */
  function discard(run) {
    runTasks(run.id).forEach((t) => store().remove('tasks', t.id, { raw: true }));
    store().list('notifications').filter((n) => n.link && n.link.coll === 'pb_runs' && n.link.id === run.id).forEach((n) => store().remove('notifications', n.id, { raw: true }));
    store().remove('pb_runs', run.id, { raw: true });
  }
  /**
   * CRM calls this when an account moves out of a won stage (e.g. Trading back to Target by mistake).
   * Untouched checklists (no step done) are removed; ones with progress are returned so the CRM can ask.
   */
  function onCrmLeave(account) {
    const out = { removed: [], kept: [] };
    if (!account || !account.id) return out;
    runsFor('account', account.id).filter((r) => r.status === 'open').forEach((r) => {
      const t = template(r.templateId); if (!t || !t.trigger || t.trigger.kind !== 'crm_stage') return;
      if (progress(r).done === 0) { discard(r); out.removed.push(r); } else out.kept.push(r);
    });
    return out;
  }

  // ------------------------------------------------------------ shared rendering
  function css() {
    if (document.getElementById('pb-css')) return;
    const s = document.createElement('style'); s.id = 'pb-css';
    s.textContent = `
.pb-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:8px}
.pb-head h3{margin:0;margin-right:auto;font-size:16px}
.pb-prog{display:flex;align-items:center;gap:10px;font-size:13px;color:var(--muted);margin-bottom:10px}
.pb-prog .bar{flex:1;max-width:260px}
.pb-steps .trow .t small{display:block;color:var(--muted);font-size:12px;font-weight:400;margin-top:2px;white-space:normal}
.pb-sec{font-size:12px;font-weight:600;color:var(--muted);margin:18px 0 6px;text-transform:none}
.pb-sec:first-child{margin-top:0}
.pb-so{font-size:11px;font-weight:600;color:var(--accent);border:1px solid var(--line);border-radius:4px;padding:0 5px;margin-left:6px;vertical-align:1px}
.pb-months{display:inline-flex;background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:3px;gap:2px;flex-wrap:wrap}
.pb-months a{padding:5px 12px;border-radius:5px;text-decoration:none;font-size:14px;font-weight:500;color:var(--muted)}
.pb-months a.on{background:var(--accent);color:var(--accent-ink)}
.pb-months a .ok{color:var(--ok)}
.pb-tpl{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 16px;padding:14px 0;border-top:1px solid var(--line);text-decoration:none;color:inherit}
.pb-tpl:first-of-type{border-top:0}
.pb-tpl small{color:var(--muted);font-size:13px}
.pb-run{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr) 140px 60px;gap:14px;align-items:center;padding:10px 0;border-top:1px solid var(--line);text-decoration:none;color:inherit}
.pb-run:first-of-type{border-top:0}
.pb-run small{color:var(--muted);font-size:12px;display:block}
.pb-ed{width:100%;border-collapse:collapse;font-size:14px}
.pb-ed th{text-align:left;font-size:12px;color:var(--muted);font-weight:600;padding:6px 6px;border-bottom:1px solid var(--line)}
.pb-ed td{padding:6px;border-bottom:1px solid var(--line);vertical-align:top}
.pb-ed input,.pb-ed select,.pb-ed textarea{width:100%;font:inherit;font-size:14px;padding:6px 8px;border:1px solid var(--line);border-radius:6px;background:var(--panel);color:var(--ink);min-height:34px}
.pb-ed textarea{min-height:34px;resize:vertical}
.pb-ed td.n{width:84px}.pb-ed td.c{width:64px;text-align:center}.pb-ed td.mv{width:96px;white-space:nowrap}
.pb-ed .btn.sm{padding:4px 8px;min-height:30px}
.pb-chip{font-size:12px;color:var(--muted);display:inline-flex;align-items:center;gap:6px}
.pb-chip .bar{width:48px;height:5px}
@media(max-width:900px){.pb-run{grid-template-columns:minmax(0,1fr) 90px 44px}.pb-run .who{display:none}.pb-ed thead{display:none}.pb-ed tr{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:10px 0;border-bottom:1px solid var(--line)}.pb-ed td{border:0;padding:0;width:auto!important}.pb-ed td.t,.pb-ed td.k,.pb-ed td.nt{grid-column:1/-1}}
`;
    document.head.appendChild(s);
  }

  function stepRows(run, opts) {
    opts = opts || {}; const U = ui(); const tpl = template(run.templateId) || { steps: [] };
    const ts = runTasks(run.id).sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9')) || (a.order || 0) - (b.order || 0));
    const row = (t) => {
      let h = U.taskRow(t, { noProject: true });
      if (opts.noLinkPill) h = h.replace(/<span class="pill info">[^<]*<\/span>/, '');
      const s = (tpl.steps || []).find((x) => x.id === t.step);
      const extra = (t.signoff ? '<span class="pb-so">' + U.esc(tx('Sign-off', '승인')) + '</span>' : '') + (s && s.note && opts.notes ? '<small>' + U.esc(s.note) + '</small>' : '');
      return h.replace(/(<span class="t">)([^<]*)(<\/span>)/, (m, a, b, c) => a + b + extra + c);
    };
    if (!opts.split) return '<div class="pb-steps">' + ts.map(row).join('') + '</div>';
    const before = ts.filter((t) => t.due <= run.anchor), after = ts.filter((t) => t.due > run.anchor);
    return '<div class="pb-steps">' + (before.length ? '<div class="pb-sec">' + U.esc(tx('Before the month ends', '말일까지')) + '</div>' + before.map(row).join('') : '') +
      (after.length ? '<div class="pb-sec">' + U.esc(tx('After the month ends', '말일 이후')) + '</div>' + after.map(row).join('') : '') + '</div>';
  }
  function progressLine(run) {
    const p = progress(run); const U = ui();
    const late = p.ts.filter((t) => t.status !== 'done' && t.due && t.due < U.today()).length;
    return '<div class="pb-prog"><div class="bar' + (p.done === p.total ? ' ok' : late ? ' bad' : '') + '"><i style="width:' + p.pct + '%"></i></div><span>' +
      U.esc(tx(p.done + ' of ' + p.total + ' done', p.total + '단계 중 ' + p.done + '단계 완료')) + (late ? ' · <span style="color:var(--bad)">' + U.esc(tx(late + ' late', late + '건 지연')) + '</span>' : '') +
      (run.status === 'done' ? ' · ' + U.esc(tx('finished ', '완료 ') + U.fmtDate(String(run.doneAt || '').slice(0, 10))) : '') + '</span></div>';
  }
  /** Small chip for cards (CRM pipeline): "Set-up 3/8". */
  function chip(run) { const p = progress(run); return '<span class="pb-chip">' + ui().esc(tx('Set-up', '등록')) + ' ' + p.done + '/' + p.total + '<span class="bar' + (p.done === p.total ? ' ok' : '') + '"><i style="width:' + p.pct + '%"></i></span></span>'; }

  /** Card used on the CRM record page. */
  function renderAccountCard(host, account, won) {
    css(); const U = ui(); const rs = runsFor('account', account.id);
    host.className = 'card crm-sect';
    if (!rs.length) {
      host.innerHTML = '<h3><span>' + U.esc(tx('Set-up checklist', '등록 체크리스트')) + '</span></h3><div class="crm-note">' +
        U.esc(won ? tx('No set-up checklist for this clinic. Start one if its documents, prices or SIMS registration are not done yet.', '이 거래처에는 등록 체크리스트가 없습니다. 서류, 단가, SIMS 등록이 끝나지 않았다면 시작하세요.')
          : tx('Starts by itself when this clinic moves to Trading: documents, prices, approval, SIMS, first order and delivery.', '거래 중으로 옮기면 자동으로 시작됩니다: 서류, 단가, 승인, SIMS 등록, 첫 주문과 배송.')) + '</div>' +
        (won ? '<div style="margin-top:10px"><button class="btn sm" data-pbstart>' + U.esc(tx('Start new account set-up', '신규 거래처 등록 시작')) + '</button></div>' : '');
      const b = host.querySelector('[data-pbstart]'); if (b) b.onclick = () => { const r = startCrm('new_account', account); if (r) U.toast(tx('Set-up started', '등록을 시작했습니다')); };
      return;
    }
    const r = rs[0];
    host.innerHTML = '<div class="pb-head"><h3>' + U.esc(tx(r.title, r.ko || r.title)) + '</h3><span class="row" style="gap:6px">' + (r.status === 'open' && canCancel(r) ? '<button class="btn ghost sm" data-pbcancel>' + U.esc(tx('Cancel checklist', '체크리스트 취소')) + '</button>' : '') + '<a class="btn ghost sm" href="#playbooks/' + U.esc(r.templateId) + '">' + U.esc(tx('Edit checklist', '체크리스트 편집')) + '</a></span></div>' + progressLine(r) + stepRows(r, { noLinkPill: true });
    U.bindTaskRows(host);
    const cb = host.querySelector('[data-pbcancel]');
    if (cb) U.confirmBtn(cb, () => { if (progress(r).done === 0) { discard(r); U.toast(tx('Checklist removed', '체크리스트를 삭제했습니다')); } else cancel(r); }, tx('Click again to cancel', '한 번 더 누르면 취소'));
  }

  // ------------------------------------------------------------ Month-end page
  HHOS.register({
    id: 'close', label: 'Month-end', group: 'Sales & finance', order: 30, icon: 'check',
    badge() { const ym = currentYm(); const r = ym && H().store.get('pb_runs', 'pbr_month_end_' + ym); if (!r) return null; const n = runTasks(r.id).filter((t) => t.status !== 'done' && t.assignee === H().me()).length; return n || null; },
    mount(el, ctx) {
      css(); ensureMonthly();
      const { store: S, ui: U } = ctx; const e = U.esc;
      function draw() {
        const all = S.list('pb_runs').filter((r) => r.templateId === 'month_end' && r.status !== 'cancelled').sort((a, b) => String(b.subject.id).localeCompare(String(a.subject.id)));
        const sel = ctx.params.id || currentYm() || (all[0] && all[0].subject.id) || ymOf(U.today());
        const run = S.get('pb_runs', 'pbr_month_end_' + sel);
        const tpl = template('month_end');
        const shown = all.slice(0, 6); [sel, ymOf(U.today())].forEach((m) => { if (!shown.some((r) => r.subject.id === m)) shown.push({ subject: { id: m }, status: '' }); });
        shown.sort((a, b) => String(b.subject.id).localeCompare(String(a.subject.id)));
        const tabs = shown.map((r) => '<a href="#close/' + e(r.subject.id) + '" class="' + (r.subject.id === sel ? 'on' : '') + '">' + e(monthName(r.subject.id)) + (r.status === 'done' ? ' <span class="ok">✓</span>' : '') + '</a>').join('');
        let body;
        if (!run) {
          const end = monthEnd(sel); const opens = addDays(end, -((tpl.trigger || {}).before || 7));
          const auto = opens > U.today() && !((tpl.trigger || {}).firstMonth > sel);
          body = '<div class="card"><p style="margin:0 0 12px">' + e(auto ? tx('The ' + monthName(sel) + ' close checklist starts by itself on ' + U.fmtDate(opens) + ', a week before month end. Each step goes to its owner from the Roles chart.',
            monthName(sel) + ' 마감 체크리스트는 말일 일주일 전인 ' + U.fmtDate(opens) + '에 자동으로 시작됩니다. 각 단계는 역할표의 담당자에게 갑니다.')
            : tx('No close checklist for ' + monthName(sel) + '. Start one if you want to track this month too.', monthName(sel) + ' 마감 체크리스트가 없습니다. 이 달도 관리하려면 시작하세요.')) + '</p>' +
            '<button class="btn primary" data-now>' + e(tx('Start it now', '지금 시작')) + '</button></div>';
        } else {
          const p = progress(run); const T = U.today();
          const late = p.ts.filter((t) => t.status !== 'done' && t.due < T).length;
          const mine = p.ts.filter((t) => t.status !== 'done' && t.assignee === ctx.me).length;
          const so = p.ts.filter((t) => t.signoff).slice(-1)[0];
          body = '<div class="figs">' +
            '<div><span class="fig-n">' + p.done + '<span style="color:var(--muted);font-size:18px"> / ' + p.total + '</span></span><span class="fig-l">' + e(tx('Steps done', '완료한 단계')) + '</span></div>' +
            '<div><span class="fig-n" style="' + (late ? 'color:var(--bad)' : '') + '">' + late + '</span><span class="fig-l">' + e(tx('Late', '지연')) + '</span></div>' +
            '<div><span class="fig-n">' + mine + '</span><span class="fig-l">' + e(tx('Waiting on you', '내가 할 일')) + '</span></div>' +
            '<div><span class="fig-n" style="font-size:22px">' + e(so ? U.fmtDate(so.due) : '–') + '</span><span class="fig-l">' + e(tx('Sign-off due', '최종 승인 기한')) + (so ? ' · ' + e(U.personName(so.assignee, true)) : '') + '</span></div></div>' +
            '<div class="card">' + progressLine(run) + stepRows(run, { split: true, noLinkPill: true, notes: true }) + '</div>';
        }
        el.innerHTML = '<div class="page-head"><div><h1>' + e(tx('Month-end', '월마감')) + '</h1></div>' + (tabs ? '<nav class="pb-months">' + tabs + '</nav>' : '') + '</div>' + body +
          '<div class="row" style="margin-top:16px;gap:12px"><a class="btn ghost sm" href="#playbooks/month_end">' + e(tx('Edit checklist', '체크리스트 편집')) + '</a><a class="btn ghost sm" href="#playbooks">' + e(tx('All checklists', '전체 체크리스트')) + '</a>' +
          (run && H().isAdmin() && run.status === 'open' ? '<span style="flex:1"></span><button class="btn ghost sm" data-cancel>' + e(tx('Cancel this checklist', '이 체크리스트 취소')) + '</button>' : '') + '</div>';
        U.bindTaskRows(el);
        const now = el.querySelector('[data-now]'); if (now) now.onclick = () => { start('month_end', { kind: 'month', id: sel, label: monthName(sel), href: 'close/' + sel }, monthEnd(sel), { id: 'pbr_month_end_' + sel }); };
        const c = el.querySelector('[data-cancel]'); if (c) U.confirmBtn(c, () => cancel(run), tx('Click again to cancel', '한 번 더 누르면 취소'));
      }
      return U.live(el, ['pb_runs', 'tasks', 'pb_templates', 'people'], draw);
    },
    sample: sample,
  });
  function currentYm() {
    if (!H()) return null; const T = ui().today();
    const open = H().store.list('pb_runs').filter((r) => r.templateId === 'month_end' && r.status === 'open').sort((a, b) => String(a.subject.id).localeCompare(String(b.subject.id)));
    if (open.length) return open[0].subject.id;
    return ymOf(T);
  }

  // ------------------------------------------------------------ Checklists page (templates + running)
  HHOS.register({
    id: 'playbooks', label: 'Checklists', group: 'Work', order: 60, icon: 'check', hidden: true,
    mount(el, ctx) {
      css();
      const { store: S, ui: U } = ctx; const e = U.esc;
      const admin = H().isAdmin();
      const people = () => H().people();
      const trigText = (t) => { const tr = t.trigger || {};
        if (tr.kind === 'crm_stage') return tx('Starts when a clinic moves to ' + (tr.stage === 'trading' ? 'Trading' : tr.stage) + ' in CRM', 'CRM에서 거래처가 ' + (tr.stage === 'trading' ? '거래 중' : tr.stage) + '(으)로 옮겨지면 시작');
        if (tr.kind === 'monthly') return tx('Starts every month, ' + (tr.before || 7) + ' days before month end', '매월 말일 ' + (tr.before || 7) + '일 전에 시작');
        return tx('Started by hand', '직접 시작'); };

      function list() {
        const open = S.list('pb_runs').filter((r) => r.status === 'open').sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));
        const done = S.list('pb_runs').filter((r) => r.status === 'done').sort((a, b) => String(b.doneAt).localeCompare(String(a.doneAt))).slice(0, 8);
        const runRow = (r) => { const p = progress(r); const nx = p.ts.find((t) => t.status !== 'done');
          return '<a class="pb-run" href="#' + e(r.subject.href) + '"><div><b>' + e(tx(r.title, r.ko || r.title)) + ' · ' + e(r.subject.label) + '</b><small>' + e(nx ? tx('Next: ', '다음: ') + title({ title: nx.title, ko: (window.HHOS_I18N && HHOS_I18N.KO[nx.title]) || '' }) + ' · ' + U.personName(nx.assignee, true) : tx('All steps done', '모든 단계 완료')) + '</small></div>' +
            '<div class="who small muted">' + e(tx('Signs off: ', '승인: ') + U.personName(r.accountable, true)) + '</div><div class="bar' + (p.done === p.total ? ' ok' : '') + '"><i style="width:' + p.pct + '%"></i></div><div class="small muted" style="text-align:right">' + p.done + '/' + p.total + '</div></a>'; };
        el.innerHTML = '<div class="page-head"><div><h1>' + e(tx('Checklists', '체크리스트')) + '</h1><p>' + e(tx('Each checklist starts by itself when the business event happens, and hands every step to its owner as a task.', '각 체크리스트는 업무 상황이 생기면 자동으로 시작되고, 단계마다 담당자에게 작업으로 전달됩니다.')) + '</p></div></div>' +
          '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>' + e(tx('Running now', '진행 중')) + '</h2></div>' + (open.length ? open.map(runRow).join('') : '<div class="muted">' + e(tx('Nothing running.', '진행 중인 체크리스트가 없습니다.')) + '</div>') + '</div>' +
          '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>' + e(tx('Templates', '템플릿')) + '</h2></div>' + templates().map((t) => '<a class="pb-tpl" href="#playbooks/' + e(t.id) + '"><div><b>' + e(title(t)) + '</b>' + (t.enabled ? '' : ' <span class="pill">' + e(tx('Off', '꺼짐')) + '</span>') + '<br><small>' + e(trigText(t)) + '</small></div><div class="small muted">' + e(tx((t.steps || []).length + ' steps · signs off: ', (t.steps || []).length + '단계 · 승인: ') + U.personName(t.accountable, true)) + '</div></a>').join('') + '</div>' +
          (done.length ? '<div class="card"><div class="card-head"><h2>' + e(tx('Finished', '완료됨')) + '</h2></div>' + done.map(runRow).join('') + '</div>' : '');
      }

      function editor(id) {
        const t = template(id); if (!t) { el.innerHTML = '<div class="empty">' + e(tx('That checklist does not exist.', '없는 체크리스트입니다.')) + '</div>'; return; }
        let steps = JSON.parse(JSON.stringify(t.steps || []));
        const st = settings(); let standIns = JSON.parse(JSON.stringify(st.standIns || []));
        const dis = admin ? '' : ' disabled';
        const ownerOpts = (v) => (t.trigger && t.trigger.kind === 'crm_stage' ? '<option value="accountOwner"' + (v === 'accountOwner' ? ' selected' : '') + '>' + e(tx('Account owner', '거래처 담당자')) + '</option>' : '') + people().map((p) => '<option value="' + e(p.id) + '"' + (p.id === v ? ' selected' : '') + '>' + e(U.personName(p.id, true)) + '</option>').join('');
        function draw() {
          el.innerHTML = '<div class="page-head"><div><div class="small"><a href="#playbooks">' + e(tx('Checklists', '체크리스트')) + '</a> /</div><h1>' + e(title(t)) + '</h1><p>' + e(trigText(t)) + '. ' + e(tx('Days count from ' + (t.anchorLabel || 'the start') + '; a step that lands on a weekend or holiday moves to the working day before.', '날짜는 ' + (t.anchorKo || '시작일') + ' 기준이며, 주말이나 공휴일이면 그 전 근무일로 당겨집니다.')) + '</p></div></div>' +
            (admin ? '' : '<div class="tnote info" style="margin-bottom:12px"><span>' + e(tx('Only admins change checklists. Changes apply to checklists started after saving.', '체크리스트는 관리자만 바꿀 수 있습니다. 저장한 뒤 시작되는 체크리스트부터 적용됩니다.')) + '</span></div>') +
            '<div class="card" style="margin-bottom:16px"><div class="scroll"><table class="pb-ed"><thead><tr><th>' + e(tx('Step', '단계')) + '</th><th>한국어</th><th>' + e(tx('Owner', '담당')) + '</th><th>' + e(tx('Day', '일')) + '</th><th>' + e(tx('Sign-off', '승인')) + '</th><th>' + e(tx('How to (shown with the task)', '방법 (작업에 표시)')) + '</th><th></th></tr></thead><tbody>' +
            steps.map((s, i) => '<tr data-i="' + i + '"><td class="t"><input data-k="title" value="' + e(s.title) + '"' + dis + '></td><td class="k"><input data-k="ko" value="' + e(s.ko || '') + '"' + dis + '></td><td><select data-k="owner"' + dis + '>' + ownerOpts(s.owner) + '</select></td><td class="n"><input type="number" data-k="offset" value="' + e(s.offset || 0) + '"' + dis + '></td><td class="c"><input type="checkbox" data-k="signoff"' + (s.signoff ? ' checked' : '') + dis + ' style="width:auto;min-height:0"></td><td class="nt"><textarea data-k="note" rows="1"' + dis + '>' + e(s.note || '') + '</textarea></td>' +
              '<td class="mv">' + (admin ? '<button type="button" class="btn sm ghost" data-up title="Move up" aria-label="Move up">↑</button><button type="button" class="btn sm ghost" data-down title="Move down" aria-label="Move down">↓</button><button type="button" class="btn sm ghost" data-rm title="Remove step" aria-label="Remove step">×</button>' : '') + '</td></tr>').join('') +
            '</tbody></table></div>' +
            (admin ? '<div class="row" style="margin-top:12px"><button type="button" class="btn sm" data-add>' + U.icon('plus', 14) + ' ' + e(tx('Add step', '단계 추가')) + '</button><label class="row small" style="gap:6px;margin-left:12px"><input type="checkbox" data-en' + (t.enabled ? ' checked' : '') + ' style="width:auto;min-height:0"> ' + e(tx('Starts by itself', '자동 시작')) + '</label><span style="flex:1"></span><button type="button" class="btn primary" data-save>' + e(tx('Save checklist', '체크리스트 저장')) + '</button></div>' : '') + '</div>' +
            '<div class="card"><div class="card-head"><h2>' + e(tx('Stand-ins', '대행자')) + '</h2></div><p class="small muted" style="margin:0 0 10px">' + e(tx('Until the date, steps owned by the first person go to the second. Used while Sunkyung has not started.', '지정한 날짜까지 앞 사람의 단계를 뒷사람이 맡습니다. 이선경 님 합류 전까지 사용합니다.')) + '</p>' +
            '<table class="pb-ed"><tbody>' + standIns.map((s, i) => '<tr data-si="' + i + '"><td><select data-sk="from"' + dis + '>' + people().map((p) => '<option value="' + e(p.id) + '"' + (p.id === s.from ? ' selected' : '') + '>' + e(U.personName(p.id, true)) + '</option>').join('') + '</select></td><td style="width:40px;text-align:center">→</td><td><select data-sk="to"' + dis + '>' + people().map((p) => '<option value="' + e(p.id) + '"' + (p.id === s.to ? ' selected' : '') + '>' + e(U.personName(p.id, true)) + '</option>').join('') + '</select></td><td>' + e(tx('until', '까지')) + '</td><td><input type="date" data-sk="until" value="' + e(s.until || '') + '"' + dis + '></td><td class="mv">' + (admin ? '<button type="button" class="btn sm ghost" data-srm aria-label="Remove stand-in">×</button>' : '') + '</td></tr>').join('') + '</tbody></table>' +
            (admin ? '<div class="row" style="margin-top:12px"><button type="button" class="btn sm" data-sadd>' + U.icon('plus', 14) + ' ' + e(tx('Add stand-in', '대행자 추가')) + '</button><span style="flex:1"></span><button type="button" class="btn" data-ssave>' + e(tx('Save stand-ins', '대행자 저장')) + '</button></div>' : '') + '</div>';
          bind();
        }
        function collect() {
          el.querySelectorAll('tr[data-i]').forEach((tr) => { const s = steps[+tr.dataset.i]; tr.querySelectorAll('[data-k]').forEach((i) => { const k = i.dataset.k; s[k] = i.type === 'checkbox' ? i.checked : k === 'offset' ? Number(i.value) || 0 : i.value.trim(); }); });
          el.querySelectorAll('tr[data-si]').forEach((tr) => { const s = standIns[+tr.dataset.si]; tr.querySelectorAll('[data-sk]').forEach((i) => (s[i.dataset.sk] = i.value)); });
        }
        function bind() {
          if (!admin) return;
          el.querySelectorAll('tr[data-i]').forEach((tr) => {
            const i = +tr.dataset.i;
            tr.querySelector('[data-up]').onclick = () => { collect(); if (i > 0) { [steps[i - 1], steps[i]] = [steps[i], steps[i - 1]]; } draw(); };
            tr.querySelector('[data-down]').onclick = () => { collect(); if (i < steps.length - 1) { [steps[i + 1], steps[i]] = [steps[i], steps[i + 1]]; } draw(); };
            tr.querySelector('[data-rm]').onclick = () => { collect(); steps.splice(i, 1); draw(); };
          });
          el.querySelector('[data-add]').onclick = () => { collect(); steps.push({ id: 's' + Date.now().toString(36), title: '', ko: '', owner: t.accountable || 'gscho', offset: steps.length ? steps[steps.length - 1].offset || 0 : 0 }); draw(); const ins = el.querySelectorAll('tr[data-i] input[data-k="title"]'); ins[ins.length - 1].focus(); };
          el.querySelector('[data-save]').onclick = () => {
            collect(); const clean = steps.filter((s) => s.title);
            if (!clean.length) { U.toast(tx('A checklist needs at least one step', '단계가 하나 이상 있어야 합니다'), 'bad'); return; }
            S.put('pb_templates', { id: t.id, steps: clean, enabled: el.querySelector('[data-en]').checked }); registerKo();
            U.toast(tx('Checklist saved. It applies to checklists started from now on.', '저장했습니다. 지금부터 시작되는 체크리스트에 적용됩니다.'));
          };
          el.querySelectorAll('tr[data-si]').forEach((tr) => { tr.querySelector('[data-srm]').onclick = () => { collect(); standIns.splice(+tr.dataset.si, 1); draw(); }; });
          el.querySelector('[data-sadd]').onclick = () => { collect(); standIns.push({ from: 'sklee', to: 'jwsong', until: '' }); draw(); };
          el.querySelector('[data-ssave]').onclick = () => { collect(); S.put('pb_settings', { id: 'settings', standIns: standIns.filter((s) => s.from && s.to && s.from !== s.to) }); U.toast(tx('Stand-ins saved', '대행자를 저장했습니다')); };
        }
        draw();
      }

      if (ctx.params.id) { editor(ctx.params.id); return () => {}; }
      return U.live(el, ['pb_runs', 'tasks', 'pb_templates'], list);
    },
  });

  // ------------------------------------------------------------ sample data (demo mode)
  function sample({ today, addDays: add }) {
    const T = today();
    // Malgeun Maeum Psychiatry moved to Trading five days ago; three steps are done.
    const anchor = add(T, -5); const runId = 'pbr_new_account_acc_malgeun';
    const tpl = DEFAULTS[0]; const owners = { accountOwner: 'gscho' };
    const tasks = tpl.steps.map((s, i) => {
      let who = owners[s.owner] || s.owner; if (who === 'sklee') who = 'jwsong';
      return { id: runId + '__' + s.id, title: s.title, description: s.note || '', assignee: who, due: add(anchor, s.offset), status: i < 3 ? 'done' : 'todo', doneAt: i < 3 ? new Date().toISOString() : null, priority: s.signoff ? 'high' : 'med', run: runId, step: s.id, order: i, signoff: !!s.signoff, link: { module: 'crm', id: 'acc_malgeun', label: '맑은마음정신건강의학과' }, createdBy: 'gscho' };
    });
    // Last month's close, partly done.
    const ym = prevYm(T.slice(0, 7)); const end = monthEnd(ym); const mid = 'pbr_month_end_' + ym; const me2 = DEFAULTS[1];
    me2.steps.forEach((s, i) => { let who = s.owner === 'sklee' ? 'jwsong' : s.owner; const due = dueFor(end, s);
      tasks.push({ id: mid + '__' + s.id, title: s.title, description: s.note || '', assignee: who, due, status: due < add(T, -2) ? 'done' : 'todo', priority: s.signoff ? 'high' : 'med', run: mid, step: s.id, order: i, signoff: !!s.signoff, link: { module: 'close', id: ym, label: monthName(ym) }, createdBy: 'jwsong' }); });
    return {
      pb_runs: [{ id: mid, templateId: 'month_end', title: me2.title, ko: me2.ko, subject: { kind: 'month', id: ym, label: monthName(ym), href: 'close/' + ym }, anchor: end, status: 'open', startedAt: new Date(Date.now() - 12 * 864e5).toISOString(), startedBy: 'jwsong', accountable: 'gscho' }, { id: runId, templateId: 'new_account', title: tpl.title, ko: tpl.ko, subject: { kind: 'account', id: 'acc_malgeun', label: '맑은마음정신건강의학과', href: 'crm/acc_malgeun' }, anchor, status: 'open', startedAt: new Date(Date.now() - 5 * 864e5).toISOString(), startedBy: 'gscho', accountable: 'gscho' }],
      tasks,
    };
  }

  registerKo(true);

  window.HHOS_PLAYBOOKS = { templates, template, start, startCrm, onCrmStage, onCrmLeave, ensureMonthly, runsFor, progress, chip, renderAccountCard, runTasks, cancel, discard };

  // Keep runs in step with their tasks, and start monthly checklists when their window opens.
  let swept = false;
  document.addEventListener('hhos:ready', () => {
    registerKo();
    if (swept) return; swept = true;
    let t = 0; const later = () => { clearTimeout(t); t = setTimeout(sweep, 300); };
    H().store.on('tasks', later); H().store.on('pb_templates', registerKo);
    setTimeout(() => { ensureMonthly(); sweep(); }, 500);
  });
})();
