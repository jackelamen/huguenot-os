/* Huguenot OS · Company goals.
   A few big-picture goals, set by admins and read by everyone. Nothing is typed into a goal
   week to week: its progress comes from the work that feeds it.
     goals { title, description (why), owner, period ('2027' or '2026-Q4'), krs[] (measures, up to 3),
             pipelines[] (CRM pipeline ids), playbooks[] (checklist template ids) }
     krs   { id, title, start, target, current, unit, kind increase|decrease|milestone, source }
   Feeders: projects with goalId, CRM pipelines, checklists (Month-end, New account set-up) and tasks with goalId.
   Older fields (level, parentId, checkins, confidence, plan, teamId) are kept and ignored, except that a goal
   with parentId is shown as a supporting goal under its parent.
   Shared maths for other modules: window.HHOS_GOALS. */
(function () {
  'use strict';
  const CONF = [['on', 'On track', 'ok'], ['risk', 'At risk', 'warn'], ['off', 'Off track', 'bad']];

  // ------------------------------------------------------------------ maths
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  function qOf(d) { return d.getFullYear() + '-Q' + (Math.floor(d.getMonth() / 3) + 1); }
  const ko = () => !!(window.HHOS_I18N && window.HHOS_I18N.lang === 'ko');
  const tr = (en, k) => (ko() && k != null ? k : en);
  /** Dates and elapsed share of a period: a year ('2027') or a quarter ('2026-Q4'). */
  function quarter(p) {
    let s, e, label;
    const y1 = /^(\d{4})$/.exec(p || ''); const m = /^(\d{4})-Q([1-4])$/.exec(p || '');
    if (y1) { s = new Date(+y1[1], 0, 1); e = new Date(+y1[1], 11, 31); label = ko() ? y1[1] + '년' : y1[1]; }
    else if (m) { const y = +m[1], q = +m[2]; s = new Date(y, (q - 1) * 3, 1); e = new Date(y, q * 3, 0); label = ko() ? y + '년 ' + q + '분기' : 'Q' + q + ' ' + y; }
    else return { label: p || '', start: '', end: '', elapsed: 0, daysLeft: 0, days: 0, current: true, past: false };
    const now = new Date(); now.setHours(12, 0, 0, 0);
    const days = Math.round((e - s) / 864e5) + 1; const gone = Math.round((now - s) / 864e5) + 1;
    return { label, start: ymd(s), end: ymd(e), days, elapsed: Math.max(0, Math.min(1, gone / days)), daysLeft: Math.max(0, Math.round((e - now) / 864e5) + 1), current: gone >= 1 && gone <= days, past: gone > days, future: gone < 1 };
  }
  const isPast = (g) => quarter(g.period).past;
  const num = (v) => (v == null || v === '' || isNaN(v) ? 0 : Number(v));

  // Live numbers a measure can follow. Each says where it comes from.
  const monthKey = () => ymd(new Date()).slice(0, 7);
  const L = (c) => (window.HHOS ? HHOS.store.list(c) : []);
  const arThisMonth = () => L('inv_invoices').filter((i) => i.dir === 'ar' && String(i.issueDate || '').slice(0, 7) === monthKey());
  const crmStage = (a) => String(a.stage || '');
  const lane = (a, pid) => (a.lanes && a.lanes[pid] ? String(a.lanes[pid].stage || '') : '');
  const SOURCES = {
    sales_month: { label: 'Sales invoiced this month (Invoice checker)', ko: '이번 달 매출 계산서 합계 (계산서 점검)', unit: '₩', get: () => arThisMonth().reduce((a, i) => a + num(i.total), 0) },
    invoices_month: { label: 'Invoices issued this month (Invoice checker)', ko: '이번 달 발행 계산서 수 (계산서 점검)', unit: 'invoices', get: () => arThisMonth().length },
    trading: { label: 'Clinics trading with us (CRM)', ko: '거래 중인 의원 수 (CRM)', unit: 'clinics', get: () => L('crm_accounts').filter((a) => ['trading', 'growing'].includes(crmStage(a))).length },
    proposals: { label: 'Clinics in negotiation or proposal (CRM)', ko: '협상·제안 단계 의원 수 (CRM)', unit: 'clinics', get: () => L('crm_accounts').filter((a) => ['negotiating', 'proposal'].includes(crmStage(a))).length },
    pipeline: { label: 'Open opportunities, any stage (CRM)', ko: '진행 중인 영업 기회 (CRM)', unit: 'clinics', get: () => L('crm_accounts').filter((a) => !['trading', 'growing', 'lost'].includes(crmStage(a)) && a.pipeline).length },
    openings: { label: 'New-clinic openings in the pipeline (CRM)', ko: '신규 개원 파이프라인 의원 수 (CRM)', unit: 'clinics', get: () => L('crm_accounts').filter((a) => a.pipeline === 'opening' && !['trading', 'lost'].includes(crmStage(a))).length },
    cso_signed: { label: 'CSO partners signed (CRM)', ko: '계약한 CSO 파트너 (CRM)', unit: 'partners', get: () => L('crm_accounts').filter((a) => ['signed', 'active'].includes(lane(a, 'cso'))).length },
    mkt_clients: { label: 'Marketing clients under contract (CRM)', ko: '계약 중인 마케팅 고객 (CRM)', unit: 'clients', get: () => L('crm_accounts').filter((a) => ['contracted', 'delivery'].includes(lane(a, 'marketing'))).length },
  };
  const srcLabel = (k) => (SOURCES[k] ? tr(SOURCES[k].label, SOURCES[k].ko) : '');
  function krCurrent(k) { const src = k.source && SOURCES[k.source]; if (src) { try { return src.get(); } catch (e) { return num(k.current); } } return num(k.current); }
  function fmtV(v, unit) {
    const n = num(v); const u = String(unit || '').trim();
    if (u === '₩' || /^krw$/i.test(u)) return '₩' + Math.round(n).toLocaleString('en-US');
    if (u === '%') return (Math.round(n * 10) / 10) + '%';
    if (u === 'done') return n >= 1 ? tr('Done', '완료') : tr('Not done', '미완료');
    return n.toLocaleString('en-US') + (u ? ' ' + u : '');
  }
  const kindOf = (k) => k.kind || (k.unit === 'done' ? 'milestone' : num(k.start) > num(k.target) ? 'decrease' : 'increase');
  function krPct(k) { const s = num(k.start), t = num(k.target), c = krCurrent(k); if (t === s) return c >= t ? 100 : 0; return Math.max(0, Math.min(100, Math.round(((c - s) / (t - s)) * 100))); }

  // ------------------------------------------------------------------ what feeds a goal
  const PB_ = () => window.HHOS_PLAYBOOKS;
  function pipelines() { const m = window.HHOS && HHOS.modules.find((x) => x.id === 'crm'); return (m && m.PIPELINES) || {}; }
  function pipeStats(pid) {
    const P = pipelines()[pid]; if (!P) return null;
    const st = (a) => (P.lane ? lane(a, pid) : a.pipeline === pid ? crmStage(a) : '');
    let open = 0, won = 0;
    L('crm_accounts').forEach((a) => { const s = st(a); if (!s) return; const d = P.stages.find((x) => x.id === s); if (!d || d.lost) return; if (d.won) won++; else open++; });
    return { id: pid, label: tr(P.label, P.ko), open, won, pct: open + won ? Math.round((won / (open + won)) * 100) : 0 };
  }
  function playbookStats(tid) {
    const PB = PB_(); if (!PB) return null;
    const tpl = PB.templates().find((t) => t.id === tid); if (!tpl) return null;
    const runs = L('pb_runs').filter((r) => r.templateId === tid && r.status !== 'cancelled').sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));
    const open = runs.filter((r) => r.status === 'open');
    const cur = open[0] || runs[0];
    const pr = cur ? PB.progress(cur) : { done: 0, total: 0, pct: 0 };
    return { id: tid, label: tr(tpl.title, tpl.ko), open: open.length, done: runs.filter((r) => r.status === 'done').length, pct: pr.pct, cur, href: tid === 'month_end' ? 'close' : 'playbooks' };
  }
  function projTasks(pids) { return L('tasks').filter((t) => t.projectId && pids.has(t.projectId)); }
  function feeders(g) {
    const subGoals = L('goals').filter((x) => x.parentId === g.id);
    const gids = new Set([g.id].concat(subGoals.map((x) => x.id)));
    const projects = L('projects').filter((p) => p.goalId && gids.has(p.goalId) && p.status !== 'done');
    const pids = new Set(projects.map((p) => p.id));
    const tasks = L('tasks').filter((t) => (t.goalId && gids.has(t.goalId)) || (t.projectId && pids.has(t.projectId)));
    return {
      subGoals, projects, tasks, open: tasks.filter((t) => t.status !== 'done'),
      pipes: (g.pipelines || []).map(pipeStats).filter(Boolean),
      books: (g.playbooks || []).map(playbookStats).filter(Boolean),
      projPct: (p) => { const ts = projTasks(new Set([p.id])); return ts.length ? Math.round((ts.filter((t) => t.status === 'done').length / ts.length) * 100) : 0; },
    };
  }
  /** Progress: the measures when it has them, else the work that feeds it (projects and checklists). */
  function goalPct(g) {
    if (g.krs && g.krs.length) return Math.round(g.krs.reduce((a, k) => a + krPct(k), 0) / g.krs.length);
    const f = feeders(g); const parts = f.projects.map(f.projPct).concat(f.pipes.map((p) => p.pct)).concat(f.books.map((b) => b.pct));
    return parts.length ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) : 0;
  }
  /** Health from pace: progress against how much of the period has gone. */
  function health(g) {
    const q = quarter(g.period); const pct = goalPct(g); const expected = Math.round(q.elapsed * 100);
    if (q.future || (!g.krs?.length && !feeders(g).projects.length)) return { key: 'none', label: q.future ? tr('Starts ' + q.label, q.label + ' 시작') : tr('No measures yet', '측정 지표 없음'), tone: '', by: 'pace', expected };
    const gap = pct - expected;
    const c = gap >= -10 ? CONF[0] : gap >= -25 ? CONF[1] : CONF[2];
    return { key: c[0], label: tr(c[1], { on: '순조로움', risk: '주의', off: '뒤처짐' }[c[0]]), tone: c[2], by: 'pace', expected };
  }
  const active = (g) => !isPast(g) && !g.parentId;
  window.HHOS_GOALS = { krPct, krCurrent, fmtV, SOURCES, goalPct, quarter, health, feeders, isPast, active, checkinDue: () => false, planChain: () => [], currentPeriod: () => qOf(new Date()) };

  // ------------------------------------------------------------------ look
  function css() {
    if (document.getElementById('goals-css')) return;
    const s = document.createElement('style'); s.id = 'goals-css';
    s.textContent = `
.gl-note{display:flex;gap:10px;align-items:center;font-size:13px;color:var(--muted);margin:-12px 0 24px}
.gl-note svg{flex:none}
.gl-list{display:flex;flex-direction:column;gap:20px}
.gl{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--lift);overflow:hidden}
.gl-top{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:20px;padding:24px 28px 18px;align-items:start}
.gl-k{display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:12.5px;color:var(--muted);margin-bottom:8px}
.gl-k .avatar{width:20px;height:20px;font-size:10px}
.gl h2{font-size:21px;font-weight:700;letter-spacing:-.015em;line-height:1.25}
.gl h2 a{text-decoration:none}
.gl h2 a:hover{color:var(--sky)}
.gl-why{color:var(--muted);margin-top:6px;max-width:72ch}
.gl-pct{text-align:right}
.gl-pct b{display:block;font-size:40px;line-height:1;font-weight:700;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.gl-pct b small{font-size:18px;font-weight:600;color:var(--muted);margin-left:1px}
.gl-pct .hd{margin-top:8px}
.gl-ms{padding:0 28px 6px}
.gl-m{display:grid;grid-template-columns:minmax(0,1fr) minmax(120px,260px) 150px;gap:18px;align-items:center;padding:11px 0;border-top:1px solid var(--line)}
.gl-m .t{font-weight:550}
.gl-m .src{display:block;font-size:12px;color:var(--muted);font-weight:400}
.gl-m .v{text-align:right;font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums}
.gl-m .v b{color:var(--ink);font-size:14.5px}
.gl-pace{position:relative;height:8px;border-radius:99px;background:color-mix(in srgb,var(--ink) 7%,transparent)}
.gl-pace i{position:absolute;left:0;top:0;bottom:0;border-radius:99px;background:var(--sky)}
.gl-pace.bad i{background:var(--bad)}
.gl-pace s{position:absolute;top:-4px;bottom:-4px;width:2px;background:var(--ink);opacity:.55;border-radius:2px}
.gl-feed{background:var(--panel2);border-top:1px solid var(--line);padding:16px 28px 20px}
.gl-fh{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}.gl-fh h3{margin:0!important}.gl-fh .btn{min-height:26px;padding:2px 8px}
.gl-feed h3{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:650;margin-bottom:10px}
.gl-chips{display:flex;flex-wrap:wrap;gap:8px}
.gl-chip{display:inline-flex;align-items:center;gap:9px;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:7px 12px;text-decoration:none;font-size:13px;box-shadow:0 1px 1px rgba(16,32,42,.03);max-width:100%}
.gl-chip:hover{border-color:var(--line-2)}
.gl-chip .ty{font-size:10.5px;letter-spacing:.07em;text-transform:uppercase;color:var(--muted);font-weight:650}
.gl-chip b{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gl-chip em{font-style:normal;color:var(--muted);font-variant-numeric:tabular-nums;white-space:nowrap}
.gl-chip i{width:8px;height:8px;border-radius:50%;flex:none}
.gl-chip .mini{width:46px;height:5px;border-radius:99px;background:color-mix(in srgb,var(--ink) 8%,transparent);overflow:hidden;flex:none}
.gl-chip .mini u{display:block;height:100%;background:var(--ok);text-decoration:none}
.gl-empty{font-size:13px;color:var(--muted)}
.gl-loose{margin-top:28px}
.gl-loose .gl-chip{border-style:dashed}
.gl-acts{display:flex;gap:8px;align-items:center}
.gm-ms{display:flex;flex-direction:column;gap:12px}
.gm-m{border:1px solid var(--line);border-radius:12px;padding:12px 14px;display:grid;grid-template-columns:minmax(0,1fr) 110px 110px 90px auto;gap:10px;align-items:end;background:var(--panel2)}
.gm-m .full{grid-column:1/-1}
.gm-m label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--muted);font-weight:600}
.gm-checks{display:flex;flex-wrap:wrap;gap:8px}
.gm-checks label{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--line-2);border-radius:999px;padding:5px 12px;cursor:pointer;font-size:13.5px;font-weight:500}
.gm-checks label:has(input:checked){border-color:var(--accent);background:var(--accent-soft)}
.gm-checks input{position:absolute;opacity:0;pointer-events:none}
.gm-checks i{width:8px;height:8px;border-radius:50%}
@media(max-width:900px){.gl-top{grid-template-columns:minmax(0,1fr)}.gl-pct{text-align:left;display:flex;gap:12px;align-items:baseline}.gl-m{grid-template-columns:minmax(0,1fr) 120px}.gl-m .gl-pace{grid-column:1/-1;grid-row:2}.gm-m{grid-template-columns:1fr 1fr}.gl-top,.gl-ms,.gl-feed{padding-left:20px;padding-right:20px}}
`;
    document.head.appendChild(s);
  }
  function pace(pct, expected, tone, tick) {
    return `<div class="gl-pace ${tone || ''}" role="img" aria-label="${pct}%"><i style="width:${pct}%"></i>${tick ? `<s style="left:calc(${expected}% - 1px)" title="${tr('Where it should be today', '오늘 기준 예상 위치')}: ${expected}%"></s>` : ''}</div>`;
  }
  const hTag = (h) => `<span class="hd tone-${h.tone}">${h.label}</span>`;

  function goalCard(ctx, g, deep) {
    const { ui } = ctx; const e = ui.esc;
    const q = quarter(g.period); const h = health(g); const pct = goalPct(g); const ex = Math.round(q.elapsed * 100);
    const f = feeders(g);
    const ms = (g.krs || []).map((k) => {
      const p = krPct(k); const tone = q.current && p < ex - 25 ? 'bad' : '';
      return `<div class="gl-m"><div><span class="t">${e(k.title)}</span>${k.source ? `<span class="src">${e(tr('Live from ', '자동 반영: '))}${e(srcLabel(k.source).replace(/^.*\((.*)\)$/, '$1'))}</span>` : ''}</div>${pace(p, ex, tone, q.current)}<div class="v"><b>${e(fmtV(krCurrent(k), k.unit))}</b> / ${e(fmtV(k.target, k.unit))}</div></div>`;
    }).join('');
    const chip = (href, ty, dot, label, meta, pctv) => `<a class="gl-chip" href="#${e(href)}"><span class="ty">${e(ty)}</span>${dot ? `<i style="background:${e(dot)}"></i>` : ''}<b>${e(label)}</b>${pctv != null ? `<span class="mini"><u style="width:${pctv}%"></u></span>` : ''}${meta ? `<em>${meta}</em>` : ''}</a>`;
    const chips = [];
    f.projects.forEach((p) => { const open = f.tasks.filter((t) => t.projectId === p.id && t.status !== 'done').length; chips.push(chip('projects/' + p.id, tr('Project', '프로젝트'), p.color || '#2f7fc1', p.name, f.projPct(p) + '%' + (open ? ' · ' + open + ' ' + tr('open', '진행') : ''), f.projPct(p))); });
    f.pipes.forEach((p) => chips.push(chip('crm', tr('Pipeline', '파이프라인'), '', p.label, `${p.open} ${e(tr('open', '진행'))} · ${p.won} ${e(tr('won', '성사'))}`, null)));
    f.books.forEach((b) => chips.push(chip(b.href, tr('Checklist', '체크리스트'), '', b.label, b.cur ? `${b.pct}%` : e(tr('not started', '시작 전')), b.cur ? b.pct : null)));
    f.subGoals.forEach((x) => chips.push(chip('goals/' + x.id, tr('Supporting goal', '하위 목표'), '', x.title, goalPct(x) + '%', goalPct(x))));
    const direct = f.tasks.filter((t) => t.goalId && !t.projectId && t.status !== 'done').length;
    if (direct) chips.push(`<span class="gl-chip"><span class="ty">${e(tr('Tasks', '작업'))}</span><b>${direct} ${e(tr('open tasks linked directly', '개 직접 연결된 작업'))}</b></span>`);
    const admin = HHOS.isAdmin();
    return `<article class="gl" data-g="${e(g.id)}">
      <div class="gl-top"><div><div class="gl-k">${ui.avatar(g.owner)}<span>${e(ui.personName(g.owner, true))}</span><span>·</span><span>${e(q.label)}</span>${q.current && q.daysLeft < 120 ? `<span>·</span><span>${e(tr(q.daysLeft + ' days left', q.daysLeft + '일 남음'))}</span>` : ''}</div>
        <h2>${deep ? e(g.title) : `<a href="#goals/${e(g.id)}">${e(g.title)}</a>`}</h2>${g.description ? `<div class="gl-why">${e(g.description)}</div>` : ''}</div>
        <div class="gl-pct"><b>${pct}<small>%</small></b>${hTag(h)}</div></div>
      ${ms ? `<div class="gl-ms">${ms}</div>` : ''}
      <div class="gl-feed"><div class="gl-fh"><h3>${e(tr('Fed by', '이 목표를 움직이는 일'))}</h3>${admin ? `<button class="btn sm ghost" data-edit="${e(g.id)}">${ui.icon('edit', 14)} ${e(tr('Edit goal', '목표 편집'))}</button>` : ''}</div>${chips.length ? `<div class="gl-chips">${chips.join('')}</div>` : `<div class="gl-empty">${e(tr('Nothing feeds this goal yet. Link a project to it, or pick the pipelines and checklists that move it.', '아직 이 목표에 연결된 일이 없습니다. 프로젝트를 연결하거나, 목표를 움직이는 파이프라인과 체크리스트를 고르세요.'))}</div>`}
        ${deep && f.open.length ? `<h3 style="margin-top:18px">${e(tr('Open work feeding it', '진행 중인 관련 작업'))} · ${f.open.length}</h3><div class="card" style="padding:6px 12px"><div class="tasklist">${f.open.slice().sort((a, b) => (a.due || '9').localeCompare(b.due || '9')).slice(0, 15).map((t) => ui.taskRow(t)).join('')}</div></div>` : ''}</div>
    </article>`;
  }

  // ------------------------------------------------------------------ edit (admins)
  function periodOptions(sel) {
    const y = new Date().getFullYear(); const qNow = qOf(new Date());
    const list = [String(y), String(y + 1), qNow];
    let [yy, qq] = qNow.split('-Q').map(Number); for (let i = 0; i < 3; i++) { qq++; if (qq > 4) { qq = 1; yy++; } list.push(yy + '-Q' + qq); }
    if (sel && !list.includes(sel)) list.push(sel);
    return list.map((p) => `<option value="${p}"${p === sel ? ' selected' : ''}>${quarter(p).label}</option>`).join('');
  }
  function goalModal(ctx, g) {
    const { ui, store } = ctx; const e = ui.esc;
    const y = new Date().getFullYear();
    g = g || { period: String(new Date().getMonth() >= 9 ? y + 1 : y), owner: ctx.me, krs: [], pipelines: [], playbooks: [] };
    const isNew = !g.id;
    const P = pipelines(); const PB = PB_();
    const books = PB ? PB.templates() : [];
    const projs = store.list('projects').filter((p) => p.status !== 'done');
    const srcOpts = (sel) => `<option value="">${e(tr('Typed in by an admin', '관리자가 직접 입력'))}</option>` + Object.keys(SOURCES).map((k) => `<option value="${k}"${k === sel ? ' selected' : ''}>${e(srcLabel(k))}</option>`).join('');
    const mRow = (k) => `<div class="gm-m" data-m="${e(k.id || ui.uid())}">
      <label class="full">${e(tr('Measure', '측정 지표'))}<input data-f="title" value="${e(k.title || '')}" placeholder="${e(tr('The number that proves it, e.g. Clinics trading with us', '증명할 숫자, 예: 거래 중인 의원 수'))}"></label>
      <label>${e(tr('Comes from', '데이터 출처'))}<select data-f="source">${srcOpts(k.source)}</select></label>
      <label>${e(tr('From', '시작'))}<input type="number" step="any" data-f="start" value="${e(k.start ?? 0)}"></label>
      <label>${e(tr('Target', '목표'))}<input type="number" step="any" data-f="target" value="${e(k.target ?? '')}"></label>
      <label>${e(tr('Now', '현재'))}<input type="number" step="any" data-f="current" value="${e(num(k.current ?? k.start))}"${k.source ? ' disabled' : ''}></label>
      <label>${e(tr('Unit', '단위'))}<input data-f="unit" value="${e(k.unit || '')}" placeholder="₩, %, clinics" style="width:90px"></label>
      <button type="button" class="btn ghost icon" data-rm aria-label="${e(tr('Remove measure', '지표 삭제'))}">${ui.icon('x', 14)}</button></div>`;
    ui.modal({
      title: isNew ? tr('New company goal', '새 회사 목표') : tr('Edit company goal', '회사 목표 편집'), wide: true,
      body: `<div class="form">
        <div class="field full"><label>${e(tr('Goal', '목표'))}</label><input name="title" required value="${e(g.title || '')}" placeholder="${e(tr('Big picture, in one sentence. e.g. Become the trusted supplier to psychiatric clinics in Seoul', '큰 그림을 한 문장으로. 예: 서울 정신건강의학과 의원이 믿는 공급사 되기'))}"></div>
        <div class="field full"><label>${e(tr('Why it matters', '왜 중요한가'))}</label><textarea name="description" style="min-height:60px">${e(g.description || '')}</textarea></div>
        <div class="field"><label>${e(tr('Accountable', '책임자'))}</label><select name="owner">${ui.personOptions(g.owner)}</select></div>
        <div class="field"><label>${e(tr('For', '기간'))}</label><select name="period">${periodOptions(g.period)}</select></div>
        <div class="field full"><label>${e(tr('Measures (up to 3)', '측정 지표 (최대 3개)'))}</label><div class="gm-ms" id="gm-ms">${(g.krs || []).map(mRow).join('')}</div><button type="button" class="btn sm" id="gm-add" style="margin-top:8px;align-self:flex-start">${ui.icon('plus', 14)} ${e(tr('Add a measure', '지표 추가'))}</button></div>
        <div class="field full"><label>${e(tr('Projects that feed it', '이 목표에 기여하는 프로젝트'))}</label><div class="gm-checks">${projs.map((p) => `<label><input type="checkbox" data-proj value="${e(p.id)}"${p.goalId === g.id && g.id ? ' checked' : ''}><i style="background:${e(p.color || '#2f7fc1')}"></i>${e(p.name)}</label>`).join('') || `<span class="muted small">${e(tr('No open projects.', '진행 중인 프로젝트가 없습니다.'))}</span>`}</div></div>
        <div class="field full"><label>${e(tr('CRM pipelines that feed it', '이 목표에 기여하는 CRM 파이프라인'))}</label><div class="gm-checks">${Object.keys(P).map((k) => `<label><input type="checkbox" data-pipe value="${e(k)}"${(g.pipelines || []).includes(k) ? ' checked' : ''}>${e(tr(P[k].label, P[k].ko))}</label>`).join('')}</div></div>
        ${books.length ? `<div class="field full"><label>${e(tr('Checklists that feed it', '이 목표에 기여하는 체크리스트'))}</label><div class="gm-checks">${books.map((b) => `<label><input type="checkbox" data-book value="${e(b.id)}"${(g.playbooks || []).includes(b.id) ? ' checked' : ''}>${e(tr(b.title, b.ko))}</label>`).join('')}</div></div>` : ''}
      </div>`,
      onOpen(m) {
        const box = m.querySelector('#gm-ms');
        const bind = () => box.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => { b.closest('.gm-m').remove(); }));
        box.addEventListener('change', (ev) => { if (ev.target.dataset.f === 'source') { const row = ev.target.closest('.gm-m'); const cur = row.querySelector('[data-f=current]'); cur.disabled = !!ev.target.value; const u = row.querySelector('[data-f=unit]'); if (ev.target.value && !u.value) u.value = SOURCES[ev.target.value].unit; } });
        m.querySelector('#gm-add').onclick = () => { if (box.children.length >= 3) return ui.toast(tr('Three measures at most. Big picture means few numbers.', '지표는 최대 3개입니다. 큰 그림은 숫자가 적을수록 좋습니다.'), 'bad'); box.insertAdjacentHTML('beforeend', mRow({})); bind(); };
        bind();
      },
      onSave(f) {
        const d = ui.formData(f); if (!d.title) return false;
        const krs = Array.from(f.querySelectorAll('.gm-m')).map((r) => { const v = (k) => r.querySelector(`[data-f=${k}]`).value; const old = (g.krs || []).find((x) => x.id === r.dataset.m) || {}; return Object.assign({}, old, { id: r.dataset.m, title: v('title').trim(), source: v('source'), start: num(v('start')), target: num(v('target')), current: num(v('current')), unit: v('unit').trim() }); }).filter((k) => k.title);
        krs.forEach((k) => { k.kind = k.unit === 'done' ? 'milestone' : k.start > k.target ? 'decrease' : 'increase'; });
        const pick = (sel) => Array.from(f.querySelectorAll(sel + ':checked')).map((i) => i.value);
        const saved = store.put('goals', Object.assign({}, g, { title: d.title, description: d.description, owner: d.owner, period: d.period, level: 'company', krs, pipelines: pick('[data-pipe]'), playbooks: pick('[data-book]') }));
        const want = new Set(pick('[data-proj]'));
        projs.forEach((p) => { if (want.has(p.id) && p.goalId !== saved.id) store.put('projects', { id: p.id, goalId: saved.id }); else if (!want.has(p.id) && p.goalId === saved.id && g.id) store.put('projects', { id: p.id, goalId: '' }); });
        ui.toast(tr('Goal saved', '목표를 저장했습니다'));
      },
      onDelete: isNew ? null : () => { store.list('projects').filter((p) => p.goalId === g.id).forEach((p) => store.put('projects', { id: p.id, goalId: '' })); store.remove('goals', g.id); ui.go('goals'); },
    });
  }

  // ------------------------------------------------------------------ pages
  function viewList(el, ctx) {
    const { ui, store } = ctx; const e = ui.esc;
    const draw = () => {
      const all = store.list('goals');
      const live = all.filter(active).sort((a, b) => String(a.period).length - String(b.period).length || String(a.period).localeCompare(String(b.period)) || String(a.title).localeCompare(String(b.title)));
      const past = all.filter((g) => isPast(g) && !g.parentId);
      const admin = HHOS.isAdmin();
      const projects = store.list('projects').filter((p) => p.status !== 'done');
      const ids = new Set(all.filter((g) => !isPast(g)).map((g) => g.id));
      const loose = projects.filter((p) => !p.goalId || !ids.has(p.goalId));
      const feeding = projects.length - loose.length;
      const openFeeding = live.reduce((a, g) => a + feeders(g).open.length, 0);
      const avg = live.length ? Math.round(live.reduce((a, g) => a + goalPct(g), 0) / live.length) : 0;
      const behind = live.filter((g) => ['risk', 'off'].includes(health(g).key)).length;
      el.innerHTML = `<div class="page-head"><div><h1>${e(tr('Company goals', '회사 목표'))}</h1><p>${e(tr('The few things Huguenot is working toward. Projects, CRM pipelines and checklists feed them, so progress moves as the work gets done.', '위그노가 향하는 몇 가지 목표입니다. 프로젝트, CRM 파이프라인, 체크리스트가 목표를 움직이므로 일이 끝나는 만큼 진행률이 올라갑니다.'))}</p></div>
          ${admin ? `<button class="btn primary" id="ng">${ui.icon('plus', 16)} ${e(tr('New goal', '새 목표'))}</button>` : ''}</div>
        ${admin ? '' : `<div class="gl-note">${ui.icon('flag', 15)}<span>${e(tr('Admins set and change company goals. Everyone can see them and the work that feeds them.', '회사 목표는 관리자가 정하고 바꿉니다. 목표와 관련된 일은 누구나 볼 수 있습니다.'))}</span></div>`}
        ${live.length ? `<div class="figs"><div><span class="fig-n">${live.length}</span><span class="fig-l">${e(tr('Goals', '목표'))}</span></div><div><span class="fig-n">${avg}%</span><span class="fig-l">${e(tr('Average progress', '평균 진행률'))}</span></div><div><span class="fig-n"${behind ? ' style="color:var(--warn)"' : ''}>${behind}</span><span class="fig-l">${e(tr('Behind pace', '속도가 뒤처진 목표'))}</span></div><a href="#projects"><span class="fig-n">${feeding}<small style="font-size:16px;color:var(--muted);font-weight:600"> / ${projects.length}</small></span><span class="fig-l">${e(tr('Open projects feeding a goal', '목표에 기여하는 프로젝트'))}</span></a><div><span class="fig-n">${openFeeding}</span><span class="fig-l">${e(tr('Open tasks behind them', '관련된 진행 중인 작업'))}</span></div></div>` : ''}
        <div class="gl-list">${live.length ? live.map((g) => goalCard(ctx, g)).join('') : `<div class="empty">${e(admin ? tr('No company goals yet. Add three or four big-picture goals; everything else in the OS will link to them.', '아직 회사 목표가 없습니다. 큰 그림의 목표를 서너 개 추가하세요. OS의 다른 모든 일이 여기에 연결됩니다.') : tr('No company goals yet. An admin sets them.', '아직 회사 목표가 없습니다. 관리자가 정합니다.'))}</div>`}</div>
        ${loose.length && live.length ? `<div class="gl-loose"><h2 style="margin-bottom:10px">${e(tr('Not feeding a goal', '목표와 연결되지 않은 프로젝트'))} <span class="muted" style="font-weight:500">${loose.length}</span></h2><p class="small muted" style="margin:0 0 12px">${e(tr('Work that does not move a company goal. Link it, or ask whether it should happen now.', '회사 목표를 움직이지 않는 일입니다. 목표에 연결하거나, 지금 해야 하는 일인지 따져 보세요.'))}</p><div class="gl-chips">${loose.map((p) => `<a class="gl-chip" href="#projects/${e(p.id)}"><i style="background:${e(p.color || '#2f7fc1')}"></i><b>${e(p.name)}</b><em>${e(ui.personName(p.owner, true))}</em></a>`).join('')}</div></div>` : ''}
        ${past.length ? `<details style="margin-top:28px"><summary class="muted" style="cursor:pointer;font-weight:600">${e(tr('Past goals', '지난 목표'))} (${past.length})</summary><div class="gl-list" style="margin-top:14px">${past.map((g) => goalCard(ctx, g)).join('')}</div></details>` : ''}`;
      const ng = el.querySelector('#ng'); if (ng) ng.onclick = () => goalModal(ctx, null);
      el.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => goalModal(ctx, store.get('goals', b.dataset.edit))));
      ui.bindTaskRows(el);
    };
    return ui.live(el, ['goals', 'projects', 'tasks', 'crm_accounts', 'pb_runs', 'inv_invoices', 'people'], draw);
  }
  function viewOne(el, ctx, id) {
    const { ui, store } = ctx; const e = ui.esc;
    const draw = () => {
      const g = store.get('goals', id);
      if (!g) { el.innerHTML = `<div class="empty">${e(tr('Goal not found.', '목표를 찾을 수 없습니다.'))} <a href="#goals">${e(tr('Back to goals', '목표로 돌아가기'))}</a></div>`; return; }
      const parent = g.parentId ? store.get('goals', g.parentId) : null;
      el.innerHTML = `<nav class="crumbs"><a href="#goals">${e(tr('Company goals', '회사 목표'))}</a><span>/</span>${parent ? `<a href="#goals/${e(parent.id)}">${e(parent.title)}</a><span>/</span>` : ''}</nav><div style="margin-top:8px">${goalCard(ctx, g, true)}</div>`;
      el.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => goalModal(ctx, store.get('goals', b.dataset.edit))));
      ui.bindTaskRows(el);
    };
    return ui.live(el, ['goals', 'projects', 'tasks', 'crm_accounts', 'pb_runs', 'inv_invoices', 'people'], draw);
  }

  function sampleGoals() {
    const y = String(new Date().getMonth() >= 9 ? new Date().getFullYear() + 1 : new Date().getFullYear());
    return [
      { id: 'g1', title: 'Become the trusted supplier to psychiatric clinics in Seoul', owner: 'gscho', period: y, level: 'company', description: 'Grow from 3 trading clinics toward 12 without stretching operations. Existing clinics and new openings both count.', pipelines: ['sales', 'opening', 'cso'], krs: [
        { id: 'k1', title: 'Clinics trading with us', start: 3, target: 12, current: 4, unit: 'clinics', source: 'trading', kind: 'increase' },
        { id: 'k2', title: 'Monthly supply revenue', start: 0, target: 150000000, current: 0, unit: '₩', source: 'sales_month', kind: 'increase' }] },
      { id: 'g2', title: 'Run wholesale operations that clinics never have to chase', owner: 'jwsong', period: y, level: 'company', description: 'Order to delivery to settlement, documented and closed on time every month, before Sunkyung Lee joins.', playbooks: ['month_end', 'new_account'], krs: [
        { id: 'k4', title: 'Core SOPs written and tested', start: 0, target: 6, current: 2, unit: 'SOPs', kind: 'increase' },
        { id: 'k5', title: 'Orders shipped complete and on time', start: 80, target: 98, current: 91, unit: '%', kind: 'increase' }] },
      { id: 'g3', title: 'Turn clinic marketing into a second line of income', owner: 'jwsong', period: y, level: 'company', description: 'Huguenot Equity Partners sells marketing to clinics. Never offered in exchange for supply deals.', pipelines: ['marketing'], krs: [
        { id: 'k7', title: 'Marketing clients under contract', start: 0, target: 5, current: 0, unit: 'clients', source: 'mkt_clients', kind: 'increase' }] },
      { id: 'g4', title: 'A brand that looks as expert as the team is', owner: 'jack', period: y, level: 'company', description: 'Cards first, then huguenot.co.kr, then the templates everyone uses.', krs: [
        { id: 'k9', title: 'Business cards delivered', start: 0, target: 4, current: 0, unit: 'people', kind: 'increase' },
        { id: 'k10', title: 'huguenot.co.kr live', start: 0, target: 1, current: 0, unit: 'done', kind: 'milestone' }] },
    ];
  }

  HHOS.register({
    id: 'goals', label: 'Goals', group: 'Work', order: 10, icon: 'target',
    mount(el, ctx) {
      css();
      if (ctx.params.id) return viewOne(el, ctx, ctx.params.id);
      return viewList(el, ctx);
    },
    sample() { return { goals: sampleGoals() }; },
  });
})();
