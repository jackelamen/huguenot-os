/* Huguenot OS · Goals: quarterly objectives and key results (OKRs) that the rest of the OS points at.
   Collection: goals { title, owner, period ('2026-Q4'), level, parentId, description, confidence,
     krs:[{id,title,start,target,current,unit,owner}], checkins:[{date,at,by,note,confidence,pct}] }
   Work links to a goal with task.goalId and project.goalId.
   Shared maths for other modules: window.HHOS_GOALS (krPct, goalPct, quarter, health, checkinDue). */
(function () {
  'use strict';
  const LEVELS = [['company', 'Company'], ['team', 'Team'], ['personal', 'Personal']];
  const CONF = [['on', 'On track', 'ok'], ['risk', 'At risk', 'warn'], ['off', 'Off track', 'bad']];
  const CHECKIN_EVERY = 7; // days

  // ------------------------------------------------------------------ maths
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  function qOf(d) { return d.getFullYear() + '-Q' + (Math.floor(d.getMonth() / 3) + 1); }
  function shiftQ(p, n) { const [y, q] = p.split('-Q').map(Number); const i = y * 4 + (q - 1) + n; return Math.floor(i / 4) + '-Q' + ((i % 4) + 1); }
  /** Dates and elapsed share of a period like 2026-Q4. */
  function quarter(p) {
    const m = /^(\d{4})-Q([1-4])$/.exec(p || '');
    if (!m) return { label: p || '', start: '', end: '', elapsed: 0, daysLeft: 0, days: 0 };
    const y = +m[1], q = +m[2];
    const s = new Date(y, (q - 1) * 3, 1), e = new Date(y, q * 3, 0);
    const now = new Date(); now.setHours(12, 0, 0, 0);
    const days = Math.round((e - s) / 864e5) + 1;
    const gone = Math.round((now - s) / 864e5) + 1;
    return { label: 'Q' + q + ' ' + y, start: ymd(s), end: ymd(e), days, elapsed: Math.max(0, Math.min(1, gone / days)), daysLeft: Math.max(0, Math.round((e - now) / 864e5) + 1), current: gone >= 1 && gone <= days, past: gone > days };
  }
  const num = (v) => (v == null || v === '' || isNaN(v) ? 0 : Number(v));
  // Live numbers a key result can follow instead of being typed in at each check-in.
  const monthKey = () => ymd(new Date()).slice(0, 7);
  const L = (c) => (window.HHOS ? HHOS.store.list(c) : []);
  const arThisMonth = () => L('inv_invoices').filter((i) => i.dir === 'ar' && String(i.issueDate || '').slice(0, 7) === monthKey());
  const crmStage = (a) => String(a.stage || '');
  const SOURCES = {
    sales_month: { label: 'Sales invoiced this month (Invoice checker)', unit: '₩', get: () => arThisMonth().reduce((a, i) => a + num(i.total), 0) },
    invoices_month: { label: 'Invoices issued this month (Invoice checker)', unit: 'invoices', get: () => arThisMonth().length },
    trading: { label: 'Clinics trading with us (CRM)', unit: 'clinics', get: () => L('crm_accounts').filter((a) => ['trading', 'growing'].includes(crmStage(a))).length },
    proposals: { label: 'Clinics in negotiation or proposal (CRM)', unit: 'clinics', get: () => L('crm_accounts').filter((a) => ['negotiating', 'proposal'].includes(crmStage(a))).length },
    pipeline: { label: 'Open opportunities, any stage (CRM)', unit: 'clinics', get: () => L('crm_accounts').filter((a) => !['trading', 'growing', 'lost'].includes(crmStage(a)) && a.pipeline).length },
  };
  function krCurrent(k) { const src = k.source && SOURCES[k.source]; if (src) { try { return src.get(); } catch (e) { return num(k.current); } } return num(k.current); }
  function fmtV(v, unit) {
    const n = num(v); const u = String(unit || '').trim();
    if (u === '₩' || /^krw$/i.test(u)) return '₩' + Math.round(n).toLocaleString('en-US');
    if (u === '%') return (Math.round(n * 10) / 10) + '%';
    if (u === 'done') return n >= 1 ? 'Done' : 'Not done';
    return n.toLocaleString('en-US') + (u ? ' ' + u : '');
  }
  /** Work backwards: each step divides what the step above needs. Returns [{label, need, have, gap}] starting with the target. */
  function planChain(plan) {
    if (!plan || !num(plan.target)) return [];
    const out = []; let need = num(plan.target);
    const have0 = plan.source && SOURCES[plan.source] ? krCurrent({ source: plan.source }) : num(plan.current);
    out.push({ id: 'target', label: plan.label || 'Target', unit: plan.unit || '₩', need, have: have0, owner: plan.owner || '', source: plan.source || '' });
    (plan.steps || []).forEach((st) => {
      const f = st.kind === 'rate' ? num(st.factor) / 100 : num(st.factor);
      need = f > 0 ? Math.ceil(need / f) : 0;
      const have = st.source && SOURCES[st.source] ? krCurrent({ source: st.source }) : num(st.current);
      out.push({ id: st.id, label: st.label, unit: st.unit || '', need, have, factor: st.factor, kind: st.kind, owner: st.owner || '', source: st.source || '' });
    });
    out.forEach((r) => (r.gap = Math.max(0, r.need - r.have)));
    return out;
  }
  function krPct(k) { const s = num(k.start), t = num(k.target), c = krCurrent(k); if (t === s) return c >= t ? 100 : 0; return Math.max(0, Math.min(100, Math.round(((c - s) / (t - s)) * 100))); }
  function goalPct(g) { return g.krs && g.krs.length ? Math.round(g.krs.reduce((a, k) => a + krPct(k), 0) / g.krs.length) : 0; }
  const lastCheckin = (g) => (g.checkins || []).slice(-1)[0] || null;
  function daysSince(c) { if (!c) return Infinity; return Math.floor((Date.now() - new Date(c.at || c.date).getTime()) / 864e5); }
  /** Health: the owner's call from a recent check-in, otherwise worked out from pace. */
  function health(g) {
    const q = quarter(g.period); const pct = goalPct(g); const expected = Math.round(q.elapsed * 100);
    const lc = lastCheckin(g);
    if (g.confidence && daysSince(lc) <= 14) { const c = CONF.find((x) => x[0] === g.confidence); if (c) return { key: c[0], label: c[1], tone: c[2], by: 'owner', expected }; }
    if (!g.krs || !g.krs.length) return { key: 'none', label: 'No key results', tone: '', by: 'pace', expected };
    const gap = pct - expected;
    const c = gap >= -10 ? CONF[0] : gap >= -25 ? CONF[1] : CONF[2];
    return { key: c[0], label: c[1], tone: c[2], by: 'pace', expected };
  }
  function checkinDue(g) { const q = quarter(g.period); return q.current && daysSince(lastCheckin(g)) >= CHECKIN_EVERY; }
  window.HHOS_GOALS = { krPct, krCurrent, fmtV, planChain, SOURCES, goalPct, quarter, health, checkinDue, currentPeriod: () => qOf(new Date()) };

  // ------------------------------------------------------------------ styles
  function css() {
    if (document.getElementById('goal-css')) return;
    const s = document.createElement('style'); s.id = 'goal-css';
    s.textContent = `
.gq{display:flex;align-items:center;gap:4px}
.gq b{font-size:15px;min-width:76px;text-align:center;font-variant-numeric:tabular-nums}
.gtime{display:flex;align-items:center;gap:12px;margin:-8px 0 22px;color:var(--muted);font-size:13px}
.gtime .track{flex:0 1 240px;height:4px;background:var(--line);border-radius:2px;overflow:hidden}
.gtime .track i{display:block;height:100%;background:var(--ink)}
.gwho{display:flex;gap:4px;align-items:center;flex-wrap:wrap}
.gwho button{border:1px solid transparent;background:none;border-radius:999px;padding:2px;cursor:pointer;display:inline-flex}
.gwho button.on{border-color:var(--ink)}
.gwho button.all{padding:3px 10px;font-size:13px;color:var(--muted)}
.gwho button.all.on{color:var(--ink)}
.gnote{display:flex;flex-direction:column;background:var(--panel);border:1px solid var(--line);border-left:3px solid var(--warn);border-radius:var(--radius);margin-bottom:22px}
.gnote h2{font-size:14px;padding:12px 16px 4px}
.gnote a,.gnote div.r{display:flex;gap:10px;align-items:center;padding:8px 16px;text-decoration:none;border-top:1px solid var(--line);font-size:14px}
.gnote a:first-of-type{border-top:0}
.gnote .why{color:var(--muted);margin-left:auto;font-size:13px;white-space:nowrap}
.gobj{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);margin-bottom:18px}
.gobj>.top{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:16px;padding:18px 20px 14px;align-items:start}
.gobj .lv{font-size:12px;color:var(--muted);display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:4px}
.gobj h2 a,.gsub h3 a{text-decoration:none}
.gobj h2 a:hover,.gsub h3 a:hover{text-decoration:underline;text-underline-offset:3px}
.gobj .why{color:var(--muted);font-size:14px;margin-top:4px;max-width:70ch}
.gbig{text-align:right}
.gbig .n{font-size:34px;font-weight:700;line-height:1;font-variant-numeric:tabular-nums;letter-spacing:-.02em}
.gbig .n small{font-size:16px;font-weight:600;color:var(--muted)}
.gbig .h{margin-top:6px}

.mod-goals .hd{font-size:13px;gap:6px}
.mod-goals .hd::before{width:8px;height:8px}

.krs{padding:0 20px 6px}
.krl{display:grid;grid-template-columns:minmax(0,1fr) minmax(120px,200px) 128px 22px;gap:14px;align-items:center;padding:9px 0;border-top:1px solid var(--line)}
.krl .t{font-size:14px}
.krl .v{font-size:13px;color:var(--muted);text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.krl .v b{color:var(--ink);font-weight:600}
.pace{position:relative;height:8px;background:var(--panel2);border-radius:4px;border:1px solid var(--line)}
.pace>i{position:absolute;left:0;top:0;bottom:0;border-radius:3px;background:var(--muted)}
.pace>i{background:var(--ink);opacity:.62}.pace.bad>i{background:var(--bad);opacity:1}
.pace>s{position:absolute;top:-4px;bottom:-4px;width:2px;background:var(--ink);border-radius:1px;text-decoration:none}
.gsubs{margin:4px 20px 0 20px;border-top:1px solid var(--line)}
.gsub{border-left:2px solid var(--line);margin:14px 0 14px 8px;padding-left:18px}
.gsub .top{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:start}
.gsub h3{font-size:16px}
.gsub .gbig .n{font-size:24px}
.gsub .krs{padding:6px 0 0}
.gwork{display:flex;gap:8px 16px;align-items:center;flex-wrap:wrap;padding:12px 20px;border-top:1px solid var(--line);background:var(--panel2);border-radius:0 0 var(--radius) var(--radius);font-size:13px;color:var(--muted)}
.gwork a{color:var(--ink)}
.gwork .sp{margin-left:auto;display:flex;gap:6px}
.gwork.none{color:var(--warn)}
.gintro{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:28px;max-width:760px}
.gintro h2{font-size:22px;margin-bottom:8px}
.gintro ol{margin:14px 0 20px;padding-left:20px;line-height:1.7}
.gd-head{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:20px;align-items:end;margin-bottom:22px}
.gd-head h1{font-size:clamp(24px,3vw,32px);max-width:28ch}
.gd-grid{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:16px;align-items:start}
.gkr-edit{display:grid;grid-template-columns:minmax(0,1fr) 110px;gap:14px;align-items:center;padding:12px 0;border-top:1px solid var(--line)}
.gkr-edit:first-child{border-top:0}
.gkr-edit input{min-height:34px;font-size:15px;text-align:right}
.gkr-edit .meta{font-size:13px;color:var(--muted);margin-top:6px;display:flex;gap:10px;align-items:center}
.gkr-edit .pace{margin-top:8px}
.tl{display:flex;flex-direction:column}
.tl .c{display:grid;grid-template-columns:14px minmax(0,1fr);gap:10px;padding:10px 0;border-top:1px solid var(--line)}
.tl .c:first-child{border-top:0}
.tl .c i{width:10px;height:10px;border-radius:50%;margin-top:5px;background:var(--muted)}
.tl .c i.ok{background:var(--ok)}.tl .c i.warn{background:var(--warn)}.tl .c i.bad{background:var(--bad)}
.ci-obj{border-top:1px solid var(--line);padding:14px 0}
.ci-obj:first-child{border-top:0;padding-top:0}
.ci-obj h3{margin-bottom:8px}
.ci-kr{display:grid;grid-template-columns:minmax(0,1fr) 110px;gap:10px;align-items:center;padding:4px 0;font-size:14px}
.ci-kr input{min-height:34px;text-align:right}
.conf{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}
.conf label{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:999px;padding:4px 12px;cursor:pointer;font-size:13px}
.conf input{width:14px;height:14px}
.conf label:has(input:checked){border-color:var(--ink);background:var(--panel2)}
@media(max-width:900px){.gd-grid{grid-template-columns:minmax(0,1fr)}}
@media(max-width:700px){.gnote a{flex-wrap:wrap}.gnote .why{margin-left:0;white-space:normal}.gobj>.top .gbig,.gsub .top .gbig{display:flex;gap:12px;align-items:baseline}.krl{grid-template-columns:minmax(0,1fr) 110px}.krl .pace{grid-column:1/-1;grid-row:2}.krl>span:last-child{display:none}.gobj>.top,.gsub .top,.gd-head{grid-template-columns:minmax(0,1fr)}.gbig{text-align:left}.gtime{flex-wrap:wrap}}

.gform{display:flex;flex-direction:column;gap:26px}
.gf-h{display:flex;gap:12px;align-items:flex-start;margin-bottom:14px}
.gf-h h3{font-size:16px;margin:2px 0 2px}
.gf-h p{margin:0;color:var(--muted);font-size:13px}
.gf-n{width:26px;height:26px;border-radius:50%;background:var(--accent);color:var(--accent-ink);display:grid;place-items:center;font-weight:600;font-size:13px;flex:none}
.gf-modes{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px}
.gf-modes button{text-align:left;border:1px solid var(--line);background:var(--panel);border-radius:var(--radius);padding:12px 14px;cursor:pointer;display:flex;flex-direction:column;gap:3px}
.gf-modes button span{font-size:13px;color:var(--muted)}
.gf-modes button:hover{border-color:var(--muted)}
.gf-modes button.on{border-color:var(--sky);box-shadow:inset 0 0 0 1px var(--sky);background:var(--sky-soft)}
.gf-explain{border:1px solid var(--line);border-radius:var(--radius);padding:10px 14px;margin-bottom:14px;background:var(--panel2)}
.gf-explain summary{cursor:pointer;font-weight:600;color:var(--sky)}
.gf-explain p{margin:8px 0}
.gf-ex{display:grid;grid-template-columns:1fr 1fr;gap:14px;background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:10px 12px}
.gf-ex>div{display:flex;flex-direction:column;gap:3px;font-size:13px}
.gf-krhead{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;margin-bottom:10px}
.gf-krhead>span{font-weight:600;margin-right:auto}
.gf-tpl{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.gchip{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--line);background:var(--panel);border-radius:999px;padding:2px 10px;font-size:12px;cursor:pointer;color:var(--ink)}
.gchip:hover{border-color:var(--sky);color:var(--sky)}
.krc{border:1px solid var(--line);border-left:3px solid var(--sky);border-radius:var(--radius);padding:12px 14px;margin-bottom:10px;background:var(--panel)}
.krc-top{display:flex;gap:6px;align-items:center;margin-bottom:10px}
.krc-top input{font-weight:500}
.krc-grid{display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap}
.krc-grid2{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:10px;margin-top:10px}
.krc-f{display:flex;flex-direction:column;gap:3px}
.krc-f>span{font-size:12px;color:var(--muted);font-weight:600}
.krc-f input,.krc-f select{min-height:36px;font-size:14px;padding:4px 8px}
.krc-num{width:130px}.krc-unit{width:120px}
.krc-done{display:none;width:160px}
.krc[data-kindv=milestone] .krc-num,.krc[data-kindv=milestone] .krc-unit{display:none}
.krc[data-kindv=milestone] .krc-done{display:flex}
.krc-say{margin-top:10px;min-height:18px}
.gseg{display:inline-flex;border:1px solid var(--line);border-radius:6px;overflow:hidden;align-self:flex-end}
.gseg button{border:0;background:var(--panel);padding:0 12px;min-height:36px;font-size:13px;cursor:pointer;color:var(--muted);border-left:1px solid var(--line)}
.gseg button:first-child{border-left:0}
.gseg button.on{background:var(--sky-soft);color:var(--sky);font-weight:600}
.gplan{display:flex;flex-direction:column;gap:8px}
.pstep{display:grid;grid-template-columns:28px minmax(0,1fr) 150px 36px;gap:12px;align-items:start;border:1px solid var(--line);border-radius:var(--radius);padding:12px;background:var(--panel)}
.pstep-target{border-color:var(--sky);background:var(--sky-soft)}
.pstep-n{width:26px;height:26px;border-radius:50%;background:var(--panel2);border:1px solid var(--line);display:grid;place-items:center;font-size:12px;font-weight:600}
.pstep-target .pstep-n{background:var(--sky);border-color:var(--sky);color:#fff}
.pstep-body{display:flex;flex-direction:column;gap:6px}
.pstep-line{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.pstep-line input,.pstep-line select{min-height:34px;font-size:14px;padding:4px 8px}
.pstep-line>input:first-child{flex:1 1 200px;font-weight:500}
.pstep-line select{flex:1 1 180px;width:auto}
.pstep-line .pu{width:110px;flex:none}
.pstep-line .pf{width:130px;flex:none}
.pstep-line .pf-wide{width:170px}
.pstep-line select[data-p=kind]{flex:0 0 150px}
.pstep-need{text-align:right;display:flex;flex-direction:column;gap:2px;padding-top:4px}
.pstep-need b{font:600 22px/1.1 var(--display);font-variant-numeric:tabular-nums}
.gf-note{margin:10px 0 0}
.ci-auto{font:600 18px/1.2 var(--display);font-variant-numeric:tabular-nums;text-align:right;white-space:nowrap}
.pchain{display:flex;flex-direction:column}
.pc-row{display:grid;grid-template-columns:26px minmax(0,1fr) 150px;gap:12px;align-items:center;padding:10px 0;border-top:1px solid var(--line)}
.pc-row:first-child{border-top:0}
.pc-n{width:24px;height:24px;border-radius:50%;background:var(--panel2);border:1px solid var(--line);display:grid;place-items:center;font-size:12px;font-weight:600}
.pc-row:first-child .pc-n{background:var(--sky);border-color:var(--sky);color:#fff}
.pc-t{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap;margin-bottom:6px}
.pc-v{display:flex;flex-direction:column;align-items:flex-end;gap:1px;text-align:right}
.pc-v b{font:600 18px/1.15 var(--display);font-variant-numeric:tabular-nums}
@media(max-width:700px){.gf-modes,.gf-ex,.krc-grid2{grid-template-columns:minmax(0,1fr)}.pstep{grid-template-columns:28px minmax(0,1fr) 36px}.pstep-need{grid-column:2;text-align:left;flex-direction:row;gap:8px;align-items:baseline}.krc-num,.krc-unit{width:calc(50% - 5px)}.pc-row{grid-template-columns:26px minmax(0,1fr) 110px}}
`;
    document.head.appendChild(s);
  }

  // ------------------------------------------------------------------ pieces
  function paceBar(pct, expected, tone, showTick) {
    return `<div class="pace ${tone || ''}" role="img" aria-label="${pct}% done${showTick ? ', ' + expected + '% expected by today' : ''}"><i style="width:${pct}%"></i>${showTick ? `<s style="left:calc(${expected}% - 1px)" title="Where it should be today: ${expected}%"></s>` : ''}</div>`;
  }
  function krTone(k, expected) { return krPct(k) < expected - 25 ? 'bad' : ''; }
  function krLine(ctx, k, q) {
    const e = ctx.ui.esc; const p = krPct(k); const ex = Math.round(q.elapsed * 100);
    const live = q.current || q.past;
    return `<div class="krl"><div class="t">${e(k.title)}</div>${paceBar(p, ex, live ? krTone(k, ex) : '', q.current)}<div class="v"><b>${e(fmtV(krCurrent(k), k.unit))}</b><br>target ${e(fmtV(k.target, k.unit))}</div><span>${k.owner ? ctx.ui.avatar(k.owner) : ''}</span></div>`;
  }
  function healthTag(h) { return `<span class="hd tone-${h.tone}" title="${h.by === 'owner' ? 'Owner’s call at the last check-in' : 'Worked out from progress against time'}">${h.label}</span>`; }
  function linkedWork(ctx, g, deep) {
    const ids = new Set([g.id]);
    if (deep) { const all = ctx.store.list('goals'); let grew = true; while (grew) { grew = false; all.forEach((x) => { if (x.parentId && ids.has(x.parentId) && !ids.has(x.id)) { ids.add(x.id); grew = true; } }); } }
    const projects = ctx.store.list('projects').filter((p) => p.goalId && ids.has(p.goalId));
    const tasks = ctx.store.list('tasks').filter((t) => (t.goalId && ids.has(t.goalId)) || (t.projectId && projects.some((p) => p.id === t.projectId)));
    return { projects, tasks, open: tasks.filter((t) => t.status !== 'done'), done: tasks.filter((t) => t.status === 'done') };
  }

  // ------------------------------------------------------------------ modals
  const UNITS = ['₩', '%', 'clinics', 'invoices', 'proposals', 'orders', 'SOPs', 'people', 'days'];
  const KR_TEMPLATES = [
    ['Monthly sales', { title: 'Monthly sales', unit: '₩', start: 0, target: 30000000, kind: 'increase', source: 'sales_month' }],
    ['Clinics trading', { title: 'Clinics trading with us', unit: 'clinics', start: 0, target: 8, kind: 'increase', source: 'trading' }],
    ['Proposals accepted', { title: 'Supply proposals accepted', unit: 'proposals', start: 0, target: 10, kind: 'increase' }],
    ['On-time delivery', { title: 'Orders delivered complete and on time', unit: '%', start: 80, target: 98, kind: 'increase' }],
    ['Overdue share (lower is better)', { title: 'Share of receivables overdue', unit: '%', start: 15, target: 5, kind: 'decrease' }],
    ['Milestone', { title: 'Brand sheet approved by the CEO', unit: 'done', start: 0, target: 1, kind: 'milestone' }],
  ];
  const PLAN_PRESET = {
    label: 'Monthly sales', unit: '₩', target: 30000000, source: 'sales_month',
    steps: [
      { label: 'Invoices a month', unit: 'invoices', kind: 'each', factor: 1500000, source: 'invoices_month' },
      { label: 'Clinics trading with us', unit: 'clinics', kind: 'each', factor: 2, source: 'trading' },
      { label: 'Supply proposals out', unit: 'proposals', kind: 'rate', factor: 40, source: 'proposals' },
    ],
  };
  const kindOf = (k) => k.kind || (k.unit === 'done' ? 'milestone' : num(k.start) > num(k.target) ? 'decrease' : 'increase');
  function srcOptions(e, sel) { return '<option value="">I will update it at check-ins</option>' + Object.keys(SOURCES).map((key) => `<option value="${key}"${key === sel ? ' selected' : ''}>${e(SOURCES[key].label)}</option>`).join(''); }

  function goalModal(ctx, g, opts) {
    const { ui, store } = ctx; const e = ui.esc;
    g = g || { period: qOf(new Date()), level: 'company', owner: ctx.me, krs: [] };
    const isNew = !g.id;
    const goals = store.list('goals').filter((x) => x.id !== g.id && x.period === g.period);
    const periods = [-1, 0, 1, 2, 3].map((n) => shiftQ(qOf(new Date()), n)); if (g.period && !periods.includes(g.period)) periods.push(g.period);
    let mode = (opts && opts.mode) || (g.plan ? 'plan' : 'krs');
    const ownerOpts = (sel, blank) => `<option value="">${blank}</option>` + ctx.people.map((p) => `<option value="${e(p.id)}"${p.id === sel ? ' selected' : ''}>${e(p.name.split(' ')[0])}</option>`).join('');
    const unitList = `<datalist id="kr-units">${UNITS.map((u) => `<option value="${e(u)}">`).join('')}</datalist>`;

    const krCard = (k) => {
      const kind = kindOf(k); const auto = !!k.source;
      return `<div class="krc" data-kr="${e(k.id || ui.uid())}" data-plan="${k.fromPlan ? '1' : ''}">
        <div class="krc-top"><input data-f="title" placeholder="The number that proves it, e.g. Clinics trading with us" value="${e(k.title || '')}" aria-label="Key result">
          <button type="button" class="btn ghost icon" data-rm aria-label="Remove key result">${ui.icon('x', 14)}</button></div>
        <div class="krc-grid">
          <div class="gseg" role="radiogroup" aria-label="Direction">${[['increase', 'Increase'], ['decrease', 'Decrease'], ['milestone', 'Milestone']].map(([v, l]) => `<button type="button" data-kind="${v}" class="${kind === v ? 'on' : ''}" aria-pressed="${kind === v}">${l}</button>`).join('')}</div>
          <label class="krc-f krc-num"><span>From</span><input type="number" step="any" data-f="start" value="${e(k.start ?? 0)}"></label>
          <label class="krc-f krc-num"><span>To</span><input type="number" step="any" data-f="target" value="${e(k.target ?? '')}" placeholder="Target"></label>
          <label class="krc-f krc-unit"><span>Unit</span><input data-f="unit" list="kr-units" value="${e(k.unit === 'done' ? '' : k.unit || '')}" placeholder="₩, %, clinics"></label>
          ${isNew ? '' : `<label class="krc-f krc-num krc-now"><span>Now</span><input type="number" step="any" data-f="current" value="${e(num(k.current ?? k.start))}"${auto ? ' disabled title="Filled in automatically"' : ''}></label>`}
          <label class="krc-f krc-done"><span>Status</span><select data-f="doneflag"><option value="0">Not done yet</option><option value="1"${num(k.current) >= 1 && kind === 'milestone' ? ' selected' : ''}>Done</option></select></label>
        </div>
        <div class="krc-grid2">
          <label class="krc-f"><span>Progress comes from</span><select data-f="source">${srcOptions(e, k.source)}</select></label>
          <label class="krc-f"><span>Owner</span><select data-f="owner">${ownerOpts(k.owner, 'Same as the objective')}</select></label>
        </div>
        <div class="krc-say small muted" aria-live="polite"></div>
      </div>`;
    };
    const stepRow = (st, i) => `<div class="pstep" data-st="${e(st.id || ui.uid())}">
        <div class="pstep-n">${i + 2}</div>
        <div class="pstep-body">
          <div class="pstep-line"><input data-p="label" value="${e(st.label || '')}" placeholder="What you count, e.g. Invoices a month" aria-label="Step name"><input data-p="unit" list="kr-units" value="${e(st.unit || '')}" placeholder="unit" aria-label="Unit" class="pu"></div>
          <div class="pstep-line small"><select data-p="kind" aria-label="How it converts"><option value="each"${st.kind !== 'rate' ? ' selected' : ''}>Each one brings</option><option value="rate"${st.kind === 'rate' ? ' selected' : ''}>Win rate (%)</option></select><input type="number" step="any" data-p="factor" value="${e(st.factor ?? '')}" aria-label="Amount" class="pf"><span class="pstep-of muted"></span></div>
          <div class="pstep-line small"><select data-p="source" aria-label="Progress comes from">${srcOptions(e, st.source)}</select><select data-p="owner" aria-label="Owner">${ownerOpts(st.owner, 'Owner: same as objective')}</select></div>
        </div>
        <div class="pstep-need"><b data-need></b><span class="small muted" data-have></span></div>
        <button type="button" class="btn ghost icon" data-rmst aria-label="Remove step">${ui.icon('x', 14)}</button></div>`;
    const plan = g.plan || JSON.parse(JSON.stringify(PLAN_PRESET));

    ui.modal({
      title: isNew ? 'New objective' : 'Edit objective', wide: true, saveLabel: isNew ? 'Create objective' : 'Save',
      body: `${unitList}<div class="gform">
        <section class="gf-sec"><div class="gf-h"><span class="gf-n">1</span><div><h3>What do you want to achieve?</h3><p>One sentence about where the company should be by the end of the quarter. Write it so anyone on the team understands it.</p></div></div>
          <div class="form">
            <div class="field full"><label for="g-title">Objective</label><input id="g-title" name="title" required value="${e(g.title || '')}" placeholder="e.g. Become a trusted supplier to psychiatric clinics in Seoul"></div>
            <div class="field"><label>Owner</label><select name="owner">${ui.personOptions(g.owner)}</select></div>
            <div class="field"><label>Quarter</label><select name="period">${periods.sort().map((q) => `<option value="${q}"${q === g.period ? ' selected' : ''}>${quarter(q).label}</option>`).join('')}</select></div>
            <div class="field full"><label>Why it matters <span class="muted" style="font-weight:400">(optional)</span></label><textarea name="description" style="min-height:56px" placeholder="What changes for the company if we hit this">${e(g.description || '')}</textarea></div>
            <details class="more"${!isNew && (g.teamId || g.parentId || (g.level && g.level !== 'company')) ? ' open' : ''}><summary>More options <span class="muted">team, level, what it supports</span></summary><div class="form">
            ${HHOS.teams.list().length ? `<div class="field"><label>Team</label><select name="teamId">${HHOS.teams.options(g.teamId, 'Whole company')}</select></div>` : ''}
            <div class="field"><label>Level</label><select name="level">${LEVELS.map(([v, l]) => `<option value="${v}"${g.level === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
            <div class="field"><label>Supports</label><select name="parentId"><option value="">Nothing, this is a top objective</option>${goals.map((x) => `<option value="${e(x.id)}"${x.id === g.parentId ? ' selected' : ''}>${e(x.title)}</option>`).join('')}</select></div>
            </div></details>
          </div></section>

        <section class="gf-sec"><div class="gf-h"><span class="gf-n">2</span><div><h3>How will we know we got there?</h3><p>Pick one way. You can switch later.</p></div></div>
          <div class="gf-modes" role="radiogroup">
            <button type="button" data-mode="krs" class="${mode === 'krs' ? 'on' : ''}"><b>Set key results</b><span>Two to four numbers that prove it happened. Best for most objectives.</span></button>
            <button type="button" data-mode="plan" class="${mode === 'plan' ? 'on' : ''}"><b>Work backwards from a target</b><span>Start from one number, such as ₩30,000,000 a month, and work out how many invoices, clinics and proposals it takes.</span></button>
          </div>

          <div data-pane="plan" ${mode === 'plan' ? '' : 'hidden'}>
            <div class="gplan">
              <div class="pstep pstep-target"><div class="pstep-n">1</div><div class="pstep-body">
                <div class="pstep-line"><input data-pt="label" value="${e(plan.label || '')}" placeholder="Target, e.g. Monthly sales" aria-label="Target name"><input data-pt="unit" list="kr-units" value="${e(plan.unit || '₩')}" class="pu" aria-label="Unit"></div>
                <div class="pstep-line small"><span class="muted">Reach</span><input type="number" step="any" data-pt="target" value="${e(plan.target ?? '')}" class="pf pf-wide" aria-label="Target amount"><span class="muted" data-pt-fmt></span></div>
                <div class="pstep-line small"><select data-pt="source" aria-label="Progress comes from">${srcOptions(e, plan.source)}</select><select data-pt="owner" aria-label="Owner">${ownerOpts(plan.owner, 'Owner: same as objective')}</select></div>
              </div><div class="pstep-need"><b data-need></b><span class="small muted" data-have></span></div><span></span></div>
              <div id="psteps">${(plan.steps || []).map(stepRow).join('')}</div>
              <button type="button" class="btn sm" id="addst">${ui.icon('plus', 14)} Add a step</button>
            </div>
            <p class="small muted gf-note">Each step divides the one above it. Each target becomes a key result that updates by itself where a source is set, so the objective shows how far along each driver is.</p>
          </div>

          <div data-pane="krs">
            <details class="gf-explain"${isNew ? ' open' : ''}><summary>What is a key result?</summary>
              <p>A key result is a number that proves the objective happened, with where it starts and where it should be at the end of the quarter.</p>
              <div class="gf-ex"><div><span class="muted small">Objective</span><b>Become a trusted supplier to psychiatric clinics in Seoul</b></div><div><span class="muted small">Key results</span><span>Clinics trading with us: 3 to 8</span><span>Monthly sales: ₩12,000,000 to ₩30,000,000</span><span>Orders on time: 80% to 98%</span></div></div>
              <p class="small muted">A task is not a key result. “Send proposals” is a task. “Proposals accepted: 0 to 10” is a key result.</p></details>
            <div class="gf-krhead"><span data-krlabel>Key results</span><div class="gf-tpl"><span class="small muted">Start from:</span>${KR_TEMPLATES.map(([l], i) => `<button type="button" class="gchip" data-tpl="${i}">${ui.icon('plus', 12)}${e(l)}</button>`).join('')}</div></div>
            <div id="krs">${(g.krs || []).filter((k) => !k.fromPlan).map(krCard).join('')}</div>
            <button type="button" class="btn sm" id="addkr">${ui.icon('plus', 14)} Blank key result</button>
          </div>
        </section>
      </div>`,
      onOpen(f) {
        const box = f.querySelector('#krs'); const sbox = f.querySelector('#psteps');
        const say = (c) => {
          const v = (n) => c.querySelector(`[data-f="${n}"]`); const kind = (c.querySelector('[data-kind].on') || {}).dataset?.kind || 'increase';
          c.dataset.kindv = kind;
          const t = v('title').value.trim() || 'This key result'; const u = v('unit').value.trim();
          const s0 = v('start').value, t0 = v('target').value;
          let msg = '';
          if (kind === 'milestone') msg = `${t}: done or not done by the end of the quarter.`;
          else if (t0 === '') msg = 'Add a target to finish this key result.';
          else {
            const a = num(s0), b = num(t0);
            if (kind === 'increase' && b <= a) msg = `<span class="tone-warn">The target should be higher than the start. Choose Decrease if the number should fall.</span>`;
            else if (kind === 'decrease' && b >= a) msg = `<span class="tone-warn">The target should be lower than the start. Choose Increase if the number should grow.</span>`;
            else msg = `${e(kind === 'decrease' ? 'Bring' : 'Grow')} <b>${e(t)}</b> from ${e(fmtV(a, u))} to <b>${e(fmtV(b, u))}</b>${v('source').value ? ', tracked from ' + e(SOURCES[v('source').value].label.replace(/ \(.*\)$/, '').toLowerCase()) : ''}.`;
          }
          c.querySelector('.krc-say').innerHTML = msg;
        };
        const wire = (c) => {
          c.querySelectorAll('[data-kind]').forEach((b) => (b.onclick = () => { c.querySelectorAll('[data-kind]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); if (b.dataset.kind === 'milestone') { c.querySelector('[data-f=start]').value = 0; c.querySelector('[data-f=target]').value = 1; } say(c); }));
          c.querySelectorAll('input,select').forEach((i) => i.addEventListener('input', () => { if (i.dataset.f === 'source' && i.value && SOURCES[i.value]) { const uu = c.querySelector('[data-f=unit]'); if (!uu.value) uu.value = SOURCES[i.value].unit; } say(c); }));
          c.querySelector('[data-rm]').onclick = () => { c.remove(); count(); };
          say(c);
        };
        const count = () => { const n = box.children.length; f.querySelector('[data-krlabel]').innerHTML = mode === 'plan' ? 'Extra key results <span class="muted" style="font-weight:400">(optional)</span>' : `Key results <span class="muted" style="font-weight:400">${n ? n + ' of 2 to 4' : ''}</span>`; };
        const addKr = (k) => { box.insertAdjacentHTML('beforeend', krCard(k)); const c = box.lastElementChild; wire(c); count(); return c; };
        box.querySelectorAll('.krc').forEach(wire);
        f.querySelector('#addkr').onclick = () => addKr({}).querySelector('input').focus();
        f.querySelectorAll('[data-tpl]').forEach((b) => (b.onclick = () => { const t = KR_TEMPLATES[+b.dataset.tpl][1]; const c = addKr(Object.assign({}, t, { id: ui.uid() })); c.querySelector('[data-f=title]').select(); }));
        if (isNew && !box.children.length && mode === 'krs') addKr({});
        // plan
        const calc = () => {
          const p = readPlan(f); const chain = planChain(p);
          const fmtT = f.querySelector('[data-pt-fmt]'); fmtT.textContent = p.target ? fmtV(p.target, p.unit) : '';
          const rows = [f.querySelector('.pstep-target')].concat(Array.from(sbox.children));
          rows.forEach((r, i) => {
            const c = chain[i]; const nb = r.querySelector('[data-need]'); const hv = r.querySelector('[data-have]');
            nb.textContent = c ? (i === 0 ? fmtV(c.need, c.unit) : fmtV(c.need, c.unit || '')) : '';
            hv.textContent = c ? (i === 0 ? 'target' : 'needed') + (c.source ? ' · now ' + fmtV(c.have, c.unit) : '') : '';
            if (i > 0) { const prev = chain[i - 1]; const of = r.querySelector('.pstep-of'); const st = (p.steps || [])[i - 1] || {}; of.textContent = prev ? (st.kind === 'rate' ? '% of these become ' + (prev.unit || 'the step above') : (prev.unit === '₩' ? '₩ each, on average' : (prev.unit || 'units') + ' each')) : ''; }
          });
        };
        const wireStep = (r) => { r.querySelectorAll('input,select').forEach((i) => i.addEventListener('input', calc)); r.querySelector('[data-rmst]').onclick = () => { r.remove(); renum(); calc(); }; };
        const renum = () => Array.from(sbox.children).forEach((r, i) => (r.querySelector('.pstep-n').textContent = i + 2));
        sbox.querySelectorAll('.pstep').forEach(wireStep);
        f.querySelector('.pstep-target').querySelectorAll('input,select').forEach((i) => i.addEventListener('input', calc));
        f.querySelector('#addst').onclick = () => { sbox.insertAdjacentHTML('beforeend', stepRow({ kind: 'each' }, sbox.children.length)); wireStep(sbox.lastElementChild); calc(); sbox.lastElementChild.querySelector('input').focus(); };
        calc();
        f.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => {
          mode = b.dataset.mode; f.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('on', x === b));
          f.querySelector('[data-pane=plan]').hidden = mode !== 'plan';
          const ex = f.querySelector('.gf-explain'); if (ex) ex.open = mode === 'krs' && isNew;
          if (mode === 'plan') Array.from(box.children).forEach((c) => { if (!c.querySelector('[data-f=title]').value.trim()) c.remove(); });
          else if (!box.children.length) addKr({});
          count();
        }));
        count();
      },
      onSave(f) {
        const d = ui.formData(f); if (!d.title) return false;
        const keep = {}; ['title', 'owner', 'period', 'level', 'parentId', 'description', 'teamId'].forEach((k) => { if (k in d) keep[k] = d[k]; });
        const manual = Array.from(f.querySelectorAll('.krc')).map((r) => {
          const k = { id: r.dataset.kr }; const v = (n) => r.querySelector(`[data-f="${n}"]`);
          k.title = v('title').value.trim(); k.kind = r.dataset.kindv || 'increase';
          k.unit = k.kind === 'milestone' ? 'done' : v('unit').value.trim();
          k.start = k.kind === 'milestone' ? 0 : (v('start').value === '' ? 0 : Number(v('start').value));
          k.target = k.kind === 'milestone' ? 1 : (v('target').value === '' ? null : Number(v('target').value));
          const old = (g.krs || []).find((x) => x.id === k.id) || {};
          k.current = k.kind === 'milestone' ? Number(v('doneflag').value) : v('current') && !v('current').disabled ? (v('current').value === '' ? k.start : Number(v('current').value)) : old.current ?? k.start;
          k.source = v('source').value; k.owner = v('owner').value;
          return Object.assign({}, old, k);
        }).filter((k) => k.title);
        let planKrs = [];
        if (mode === 'plan') {
          const p = readPlan(f);
          if (!num(p.target)) { ui.toast('Add the target amount, or choose Set key results', 'bad'); return false; }
          keep.plan = p;
          planKrs = planChain(p).map((c) => {
            const old = (g.krs || []).find((x) => x.planStep === c.id) || {};
            return Object.assign({}, old, { id: old.id || ui.uid(), title: c.label, unit: c.unit, start: old.start ?? 0, target: c.need, current: c.source ? old.current ?? 0 : old.current ?? 0, kind: 'increase', source: c.source, owner: c.owner, fromPlan: true, planStep: c.id });
          });
        } else keep.plan = null;
        keep.krs = planKrs.concat(manual);
        if (mode === 'krs' && !manual.length && !confirmNoKr(f)) return false;
        const saved = store.put('goals', Object.assign({}, g, keep)); ui.toast(isNew ? 'Objective created' : 'Objective saved');
        if (isNew && saved && saved.id) ui.go('goals/' + saved.id);
      },
      onDelete: g.id ? () => { store.list('goals').filter((x) => x.parentId === g.id).forEach((x) => store.put('goals', { id: x.id, parentId: g.parentId || '' })); store.remove('goals', g.id); ui.go('goals'); } : null,
    });
    function confirmNoKr(f) { if (f.dataset.nokr) return true; f.dataset.nokr = '1'; ui.toast('No key results yet. Save again to create it anyway, or add one so progress can be measured.'); return false; }
  }
  function readPlan(f) {
    const pt = (n) => f.querySelector(`[data-pt="${n}"]`).value;
    return {
      label: pt('label').trim() || 'Target', unit: pt('unit').trim() || '₩', target: pt('target') === '' ? null : Number(pt('target')), source: pt('source'), owner: pt('owner'),
      steps: Array.from(f.querySelectorAll('#psteps .pstep')).map((r) => { const v = (n) => r.querySelector(`[data-p="${n}"]`).value; return { id: r.dataset.st, label: v('label').trim(), unit: v('unit').trim(), kind: v('kind'), factor: v('factor') === '' ? null : Number(v('factor')), source: v('source'), owner: v('owner') }; }).filter((x) => x.label),
    };
  }

  /** One check-in for one or many objectives: update numbers, call the confidence, say what changed. */
  function checkinModal(ctx, list, title) {
    const { ui, store } = ctx; const e = ui.esc;
    if (!list.length) { ui.toast('Nothing to check in on'); return; }
    ui.modal({
      title: title || 'Check in', wide: list.length > 1, saveLabel: list.length > 1 ? 'Save ' + list.length + ' check-ins' : 'Save check-in',
      body: `<p class="small muted" style="margin:0 0 14px">Update the numbers, pick how confident you are, and note what changed or what is blocking you.</p>` + list.map((g) => {
        const h = health(g); const cur = g.confidence || (h.key !== 'none' ? h.key : 'on');
        return `<div class="ci-obj" data-g="${e(g.id)}"><h3>${e(g.title)}</h3>
          ${(g.krs || []).map((k) => `<div class="ci-kr"><label for="ci_${e(g.id)}_${e(k.id)}">${e(k.title)} <span class="muted">(target ${e(fmtV(k.target, k.unit))}${k.source ? ', updates by itself' : ''})</span></label>${k.source ? `<b class="ci-auto">${e(fmtV(krCurrent(k), k.unit))}</b>` : kindOf(k) === 'milestone' ? `<select id="ci_${e(g.id)}_${e(k.id)}" data-k="${e(k.id)}"><option value="0">Not done</option><option value="1"${num(k.current) >= 1 ? ' selected' : ''}>Done</option></select>` : `<input id="ci_${e(g.id)}_${e(k.id)}" type="number" step="any" data-k="${e(k.id)}" value="${e(num(k.current))}">`}</div>`).join('') || '<div class="small muted">No key results yet. Add them with Edit.</div>'}
          <div class="conf" role="radiogroup" aria-label="Confidence">${CONF.map(([v, l]) => `<label><input type="radio" name="conf_${e(g.id)}" value="${v}"${cur === v ? ' checked' : ''}><span class="hd tone-${CONF.find((c) => c[0] === v)[2]}">${l}</span></label>`).join('')}</div>
          <textarea data-note placeholder="What changed this week, what is blocking, what help you need" style="min-height:60px"></textarea></div>`;
      }).join(''),
      onSave(f) {
        f.querySelectorAll('.ci-obj').forEach((box) => {
          const g = store.get('goals', box.dataset.g); if (!g) return;
          const vals = {}; box.querySelectorAll('[data-k]').forEach((i) => (vals[i.dataset.k] = i.value === '' ? null : Number(i.value)));
          const full = !ui.canEdit || ui.canEdit(g, 'goals');
          const krs = (g.krs || []).map((k) => { if (!full && k.owner !== ctx.me) return k; if (k.source) return full ? Object.assign({}, k, { current: krCurrent(k) }) : k; return vals[k.id] == null || vals[k.id] === k.current ? k : Object.assign({}, k, { current: vals[k.id] }); });
          const conf = (box.querySelector('input[type=radio]:checked') || {}).value || '';
          const note = box.querySelector('[data-note]').value.trim();
          const entry = { date: ui.today(), at: new Date().toISOString(), by: ctx.me, note, confidence: conf, pct: goalPct({ krs }) };
          store.put('goals', full ? { id: g.id, krs, confidence: conf, checkins: (g.checkins || []).concat([entry]) } : { id: g.id, krs, checkins: (g.checkins || []).concat([entry]) });
        });
        ui.toast(list.length > 1 ? 'Check-ins saved' : 'Check-in saved');
      },
    });
  }

  function seedDraft(ctx, period) {
    const map = {}; const rows = sampleGoals(period);
    rows.forEach((g) => (map[g.id] = ctx.ui.uid()));
    rows.forEach((g) => ctx.store.put('goals', Object.assign({}, g, { id: map[g.id], parentId: g.parentId ? map[g.parentId] : '', confidence: '', checkins: [], krs: g.krs.map((k) => Object.assign({}, k, { id: ctx.ui.uid(), current: k.start })) })));
    ctx.ui.toast('Draft objectives added. Check the numbers with the owners.');
  }

  // ------------------------------------------------------------------ list view
  function viewList(el, ctx) {
    const { ui, store } = ctx; const e = ui.esc;
    const state = { period: qOf(new Date()), who: '' };
    const draw = () => {
      const q = quarter(state.period);
      const all = store.list('goals');
      const inQ = all.filter((g) => g.period === state.period);
      const mine = (g) => !state.who || g.owner === state.who || (g.krs || []).some((k) => k.owner === state.who);
      const gs = inQ.filter(mine);
      const ids = new Set(gs.map((g) => g.id));
      const tops = gs.filter((g) => !g.parentId || !ids.has(g.parentId))
        .sort((a, b) => (a.level === 'company' ? 0 : 1) - (b.level === 'company' ? 0 : 1));
      const myDue = inQ.filter((g) => checkinDue(g) && g.owner === ctx.me);

      // Things that need someone this week: one row per objective, worst first
      const notes = [];
      gs.forEach((g) => {
        const h = health(g); const w = linkedWork(ctx, g, true); const lc = lastCheckin(g);
        const why = []; let rank = 9;
        if (h.key === 'off' || h.key === 'risk') { why.push(`<span class="hd tone-${h.tone}">${h.label}</span>`); rank = h.key === 'off' ? 0 : 1; }
        if (checkinDue(g)) { why.push(lc ? 'check-in ' + e(ui.timeAgo(lc.at || lc.date)) : 'never checked in'); rank = Math.min(rank, 2); }
        if (!w.projects.length && !w.tasks.length) { why.push('no work linked'); rank = Math.min(rank, 3); }
        if (why.length) notes.push({ g, rank, why: why.join(' · '), text: e(g.title) + ` <span class="muted">· ${e(ui.personName(g.owner, true))} · ${goalPct(g)}% done</span>` });
      });
      notes.sort((a, b) => a.rank - b.rank);

      const kids = (g) => gs.filter((x) => x.parentId === g.id);
      const objBlock = (g) => {
        const h = health(g); const pct = goalPct(g); const w = linkedWork(ctx, g, true);
        const lc = lastCheckin(g); const lv = (LEVELS.find((l) => l[0] === g.level) || ['', 'Objective'])[1];
        const sub = kids(g);
        return `<article class="gobj" id="g-${e(g.id)}">
          <div class="top"><div><div class="lv">${ui.avatar(g.owner)}<span>${e(lv)} objective · ${e(ui.personName(g.owner))}</span><span>·</span><span>${lc ? 'checked in ' + e(ui.timeAgo(lc.at || lc.date)) : 'no check-in yet'}</span></div>
            <h2><a href="#goals/${e(g.id)}">${e(g.title)}</a></h2>${g.description ? `<div class="why">${e(g.description)}</div>` : ''}</div>
            <div class="gbig"><div class="n">${pct}<small>%</small></div><div class="h">${healthTag(h)}</div></div></div>
          <div class="krs">${(g.krs || []).map((k) => krLine(ctx, k, q)).join('') || `<div class="krl"><div class="t muted">No key results yet. <a href="#goals/${e(g.id)}">Add two to four numbers</a>.</div></div>`}</div>
          ${sub.length ? `<div class="gsubs">${sub.map((c) => subBlock(c)).join('')}</div>` : ''}
          ${workStrip(g, w)}</article>`;
      };
      const subBlock = (g) => {
        const h = health(g); const pct = goalPct(g); const w = linkedWork(ctx, g);
        return `<section class="gsub"><div class="top"><div><div class="lv" style="font-size:12px;color:var(--muted);display:flex;gap:8px;align-items:center;margin-bottom:2px">${ui.avatar(g.owner)}<span>${e(ui.personName(g.owner))}</span><span>·</span><span>${w.open.length} open task${w.open.length === 1 ? '' : 's'}${w.projects.length ? ' · ' + w.projects.map((p) => e(p.name)).join(', ') : ''}</span></div>
          <h3><a href="#goals/${e(g.id)}">${e(g.title)}</a></h3></div><div class="gbig"><div class="n">${pct}<small>%</small></div><div class="h">${healthTag(h)}</div></div></div>
          <div class="krs">${(g.krs || []).map((k) => krLine(ctx, k, q)).join('')}</div>${kids(g).map(subBlock).join('')}</section>`;
      };
      const workStrip = (g, w) => {
        const none = !w.projects.length && !w.tasks.length;
        return `<div class="gwork${none ? ' none' : ''}">${none ? 'No project or task drives this objective yet.' : `<span>${w.projects.length ? 'Projects: ' + w.projects.map((p) => `<a href="#projects/${e(p.id)}">${e(p.name)}</a>`).join(', ') + ' · ' : ''}<a href="#goals/${e(g.id)}">${w.open.length} open task${w.open.length === 1 ? '' : 's'}</a>, ${w.done.length} done</span>`}
          <span class="sp"><button class="btn sm" data-ci="${e(g.id)}">Check in</button><button class="btn sm ghost" data-task="${e(g.id)}">${ui.icon('plus', 14)} Task</button></span></div>`;
      };

      const peopleWithGoals = ctx.people.filter((p) => inQ.some((g) => g.owner === p.id || (g.krs || []).some((k) => k.owner === p.id)));
      el.innerHTML = `<div class="page-head"><div><h1>Goals</h1></div>
          <div class="gq"><button class="btn icon ghost" id="qprev" aria-label="Previous quarter">‹</button><b>${e(q.label)}</b><button class="btn icon ghost" id="qnext" aria-label="Next quarter">›</button></div>
          ${myDue.length ? `<button class="btn" id="myci">Check in on my ${myDue.length} objective${myDue.length === 1 ? '' : 's'}</button>` : ''}
          <button class="btn primary" id="ng">${ui.icon('plus', 16)} Objective</button></div>
        <div class="gtime">${q.current ? `<span>${e(ui.fmtDate(q.start))} to ${e(ui.fmtDate(q.end))}</span><span class="track"><i style="width:${Math.round(q.elapsed * 100)}%"></i></span><span><b style="color:var(--ink)">${q.daysLeft} days left</b> · ${Math.round(q.elapsed * 100)}% of the quarter gone</span>` : `<span>${e(ui.fmtDate(q.start))} to ${e(ui.fmtDate(q.end))} · ${q.past ? 'finished' : 'not started'}</span>`}
          ${peopleWithGoals.length > 1 ? `<span class="gwho" style="margin-left:auto"><button class="all ${state.who ? '' : 'on'}" data-who="">Everyone</button>${peopleWithGoals.map((p) => `<button class="${state.who === p.id ? 'on' : ''}" data-who="${e(p.id)}" title="${e(p.name)}" aria-label="Only ${e(p.name)}">${ui.avatar(p.id)}</button>`).join('')}</span>` : ''}</div>
        ${!inQ.length ? emptyState(q) : `
          ${notes.length && (q.current) ? `<section class="gnote"><h2>Needs attention this week</h2>${notes.slice(0, 6).map((n) => `<a href="#goals/${e(n.g.id)}"><span>${n.text}</span><span class="why">${n.why}</span></a>`).join('')}</section>` : ''}
          ${tops.length ? tops.map(objBlock).join('') : `<div class="empty">${e(ui.personName(state.who))} owns no objectives in ${e(q.label)}.</div>`}`}`;

      el.querySelector('#qprev').onclick = () => { state.period = shiftQ(state.period, -1); draw(); };
      el.querySelector('#qnext').onclick = () => { state.period = shiftQ(state.period, 1); draw(); };
      el.querySelector('#ng').onclick = () => goalModal(ctx, { period: state.period, level: inQ.some((g) => g.level === 'company') ? 'team' : 'company', owner: ctx.me, krs: [] });
      const my = el.querySelector('#myci'); if (my) my.onclick = () => checkinModal(ctx, myDue, 'Weekly check-in');
      const seed = el.querySelector('#seed'); if (seed) seed.onclick = () => seedDraft(ctx, state.period);
      const first = el.querySelector('#first'); if (first) first.onclick = () => goalModal(ctx, { period: state.period, level: 'company', owner: ctx.me, krs: [] });
      el.querySelectorAll('[data-who]').forEach((b) => (b.onclick = () => { state.who = b.dataset.who; draw(); }));
      el.querySelectorAll('[data-ci]').forEach((b) => (b.onclick = () => checkinModal(ctx, [store.get('goals', b.dataset.ci)])));
      el.querySelectorAll('[data-task]').forEach((b) => (b.onclick = () => ui.taskModal(null, { goalId: b.dataset.task })));
    };
    const emptyState = (q) => `<div class="gintro"><h2>No objectives for ${e(q.label)} yet</h2>
      <p class="muted" style="margin:0">Goals are how the team agrees what matters this quarter, then check every week that the work is moving it.</p>
      <ol><li>Write one to three <b>company objectives</b>: where Huguenot should be by ${e(ui.fmtDate(q.end))}.</li>
      <li>Give each two to four <b>key results</b>: numbers with a start and a target, each with an owner.</li>
      <li>Point <b>projects and tasks</b> at the objective they move. Anything unlinked shows up here.</li>
      <li><b>Check in every week</b>: update the numbers and say on track, at risk or off track.</li></ol>
      <div class="row"><button class="btn primary" id="first">${ctx.ui.icon('plus', 16)} Write the first objective</button><button class="btn" id="seed">Start from the strategy-brief draft</button></div>
      <p class="small muted" style="margin:12px 0 0">The draft adds four objectives from the December 2026 strategy brief, with every key result starting at zero progress. The targets are guesses for Gwangsu and Jungwoo to correct.</p></div>`;
    return ui.live(el, ['goals', 'tasks', 'projects', 'people'], draw);
  }

  // ------------------------------------------------------------------ one objective
  function planCard(ctx, g) {
    const { ui } = ctx; const e = ui.esc; const chain = planChain(g.plan);
    if (!chain.length) return '';
    const t = chain[0]; const pct = t.need ? Math.min(100, Math.round((t.have / t.need) * 100)) : 0;
    return `<div class="card plan-card"><div class="card-head"><h2>Working backwards from ${e(fmtV(t.need, t.unit))}</h2><button class="btn sm" id="plantasks">Turn the gaps into tasks</button></div>
      <p class="small muted" style="margin:-4px 0 12px">${e(t.label)}: ${e(fmtV(t.have, t.unit))} so far (${pct}%). Read it from the top: to hit the target, each line below has to reach its number.</p>
      <div class="pchain">${chain.map((c, i) => { const p = c.need ? Math.min(100, Math.round((c.have / c.need) * 100)) : 0; const tone = p >= 100 ? 'ok' : p >= 60 ? '' : 'warn';
        const how = i === 0 ? 'Target' : (g.plan.steps[i - 1] || {}).kind === 'rate' ? `${e(c.factor)}% win rate` : `${e(fmtV(c.factor, chain[i - 1].unit === '₩' ? '₩' : ''))}${chain[i - 1].unit === '₩' ? '' : ' ' + e(chain[i - 1].unit || '')} each`;
        return `<div class="pc-row"><div class="pc-n">${i + 1}</div><div class="pc-main"><div class="pc-t"><b>${e(c.label)}</b><span class="small muted">${how}${c.owner ? ' · ' + e(ui.personName(c.owner, true)) : ''}</span></div><div class="bar ${tone}"><i style="width:${p}%"></i></div></div>
          <div class="pc-v"><b>${e(fmtV(c.have, c.unit))}</b><span class="small muted">of ${e(fmtV(c.need, c.unit))}</span>${c.gap > 0 ? `<span class="small tone-warn">${e(fmtV(c.gap, c.unit))} to go</span>` : '<span class="small tone-ok">Reached</span>'}</div></div>`; }).join('')}</div>
      <div class="small muted" style="margin-top:10px">${chain.every((c) => c.source) ? 'All numbers update by themselves from the Invoice checker and CRM.' : 'Numbers without a source are updated at check-ins.'} Change the steps with Edit objective.</div></div>`;
  }

  function viewOne(el, ctx, id) {
    const { ui, store } = ctx; const e = ui.esc;
    const draw = () => {
      const g = store.get('goals', id);
      if (!g) { el.innerHTML = `<div class="empty">This objective was deleted or never existed. <a href="#goals">Back to goals</a></div>`; return; }
      const q = quarter(g.period); const h = health(g); const pct = goalPct(g); const w = linkedWork(ctx, g, true);
      const parent = g.parentId ? store.get('goals', g.parentId) : null;
      const kids = store.list('goals').filter((x) => x.parentId === g.id);
      const ex = Math.round(q.elapsed * 100);
      const cks = (g.checkins || []).slice().reverse();
      el.innerHTML = `<div class="small" style="margin-bottom:10px"><a href="#goals" class="muted">Goals</a> <span class="muted">/ ${e(q.label)}${parent ? ` / <a href="#goals/${e(parent.id)}" class="muted">${e(parent.title)}</a>` : ''}</span></div>
        <div class="gd-head"><div><div class="lv small muted row" style="margin-bottom:6px">${ui.avatar(g.owner)}<span>${e((LEVELS.find((l) => l[0] === g.level) || ['', 'Objective'])[1])} objective owned by ${e(ui.personName(g.owner))}</span></div><h1>${e(g.title)}</h1>${g.description ? `<p class="muted" style="margin:8px 0 0;max-width:70ch">${e(g.description)}</p>` : ''}</div>
          <div class="gbig"><div class="n">${pct}<small>%</small></div><div class="h">${healthTag(h)}</div><div class="small muted" style="margin-top:4px">${q.current ? ex + '% of the quarter gone' : q.past ? 'Quarter finished' : 'Quarter not started'}</div></div></div>
        <div class="row" style="margin-bottom:18px"><button class="btn primary" id="ci">Check in</button><button class="btn" id="ed">Edit objective</button><button class="btn ghost" id="nt">${ui.icon('plus', 14)} Task for this objective</button><button class="btn ghost" id="nc">${ui.icon('plus', 14)} Supporting objective</button></div>
        <div class="gd-grid"><div class="stack">
          ${g.plan ? planCard(ctx, g) : ''}
          <div class="card"${g.plan && !(g.krs || []).some((k) => !k.fromPlan) ? ' hidden' : ''}><div class="card-head"><h2>${g.plan ? 'Other key results' : 'Key results'}</h2><span class="small muted">The black tick shows where each should be today</span></div>
            ${(g.krs || []).filter((k) => !k.fromPlan).map((k) => `<div class="gkr-edit"><div><div>${e(k.title)}</div>${paceBar(krPct(k), ex, q.current || q.past ? krTone(k, ex) : '', q.current)}<div class="meta"><span>${krPct(k)}%</span><span>${kindOf(k) === 'milestone' ? 'milestone' : `${kindOf(k) === 'decrease' ? 'bring down from' : 'from'} ${e(fmtV(k.start, k.unit))} to ${e(fmtV(k.target, k.unit))}`}</span>${k.source ? '<span>updates by itself</span>' : ''}${k.owner ? `<span class="row" style="gap:4px">${ui.avatar(k.owner)}${e(ui.personName(k.owner, true))}</span>` : ''}</div></div>${k.source ? `<b class="ci-auto" title="${e(SOURCES[k.source] ? SOURCES[k.source].label : '')}">${e(fmtV(krCurrent(k), k.unit))}</b>` : kindOf(k) === 'milestone' ? `<select data-kr="${e(k.id)}" aria-label="Status of ${e(k.title)}"><option value="0">Not done</option><option value="1"${num(k.current) >= 1 ? ' selected' : ''}>Done</option></select>` : `<input type="number" step="any" data-kr="${e(k.id)}" value="${e(num(k.current))}" aria-label="Current value for ${e(k.title)}">`}</div>`).join('') || '<div class="empty">No key results yet. Use Edit objective to add two to four numbers.</div>'}</div>
          <div class="card"><div class="card-head"><h2>Work driving this</h2><span class="small muted">${w.open.length} open, ${w.done.length} done</span></div>
            ${w.projects.length ? `<div class="row" style="margin-bottom:8px">${w.projects.map((p) => `<a class="pill" href="#projects/${e(p.id)}" style="text-decoration:none"><span style="width:8px;height:8px;border-radius:2px;background:${e(p.color || 'var(--muted)')}"></span>${e(p.name)}</a>`).join('')}</div>` : ''}
            ${w.tasks.length ? `<div class="tasklist">${w.open.concat(w.done).map((t) => ui.taskRow(t)).join('')}</div>` : '<div class="empty">Nothing points at this objective yet. Add a task here, or set “Drives objective” on a project.</div>'}</div>
          ${kids.length ? `<div class="card"><div class="card-head"><h2>Supporting objectives</h2></div>${kids.map((c) => { const ch = health(c); return `<a class="krl" href="#goals/${e(c.id)}" style="text-decoration:none;grid-template-columns:minmax(0,1fr) minmax(100px,160px) 90px"><div class="t">${e(c.title)}<div class="small muted">${e(ui.personName(c.owner))}</div></div>${paceBar(goalPct(c), ex, ch.tone, q.current)}<div class="v"><b>${goalPct(c)}%</b> ${healthTag(ch)}</div></a>`; }).join('')}</div>` : ''}
        </div><div class="stack">
          <div class="card"><div class="card-head"><h2>Check-ins</h2><span class="small muted">${checkinDue(g) ? '<span class="tone-warn">Due now</span>' : cks.length ? 'Next due ' + e(ui.fmtDate(ui.addDays((cks[0].date || '').slice(0, 10) || ui.today(), CHECKIN_EVERY))) : ''}</span></div>
            ${cks.length ? `<div class="tl">${cks.map((c) => { const cf = CONF.find((x) => x[0] === c.confidence); return `<div class="c"><i class="${cf ? cf[2] : ''}"></i><div><div class="small"><b>${e(ui.fmtDate(c.date))}</b> · ${e(ui.personName(c.by, true))} · ${e(c.pct)}%${cf ? ' · ' + cf[1] : ''}</div>${c.note ? `<div style="margin-top:2px;white-space:pre-wrap">${e(c.note)}</div>` : ''}</div></div>`; }).join('')}</div>` : '<div class="empty">No check-ins yet. The owner checks in once a week.</div>'}</div>
        </div></div>`;
      el.querySelector('#ci').onclick = () => checkinModal(ctx, [g]);
      const mayEdit = !ui.canEdit || ui.canEdit(g, 'goals');
      if (!mayEdit) { el.querySelector('#ed').hidden = true; const pt = el.querySelector('#plantasks'); if (pt) pt.hidden = true; }
      el.querySelector('#ed').onclick = () => goalModal(ctx, g);
      el.querySelector('#nt').onclick = () => ui.taskModal(null, { goalId: g.id });
      el.querySelector('#nc').onclick = () => goalModal(ctx, { period: g.period, level: 'team', parentId: g.id, owner: ctx.me, krs: [] });
      el.querySelectorAll('input[data-kr],select[data-kr]').forEach((i) => (i.onchange = () => {
        const cur = store.get('goals', id);
        store.put('goals', { id, krs: cur.krs.map((k) => (k.id === i.dataset.kr ? Object.assign({}, k, { current: i.value === '' ? null : Number(i.value) }) : k)) });
      }));
      const mk = el.querySelector('#plantasks'); if (mk) mk.onclick = () => {
        const openSteps = new Set(store.list('tasks').filter((t) => t.goalId === g.id && t.planStep && t.status !== 'done').map((t) => t.planStep));
        const chain = planChain(g.plan).slice(1).filter((c) => c.gap > 0 && !openSteps.has(c.id));
        if (!chain.length) { ui.toast('Every gap already has an open task, or the driver has reached its number'); return; }
        const end = quarter(g.period).end;
        chain.forEach((c) => ui.addTask({ title: `Get ${c.gap.toLocaleString('en-US')} more ${c.unit || c.label.toLowerCase()} (${c.label}: ${c.have.toLocaleString('en-US')} of ${c.need.toLocaleString('en-US')})`, goalId: g.id, planStep: c.id, assignee: c.owner || g.owner, due: end, priority: 'high' }));
        ui.toast(chain.length + (chain.length === 1 ? ' task' : ' tasks') + ' added');
      };
      ui.bindTaskRows(el);
    };
    return ui.live(el, ['goals', 'tasks', 'projects', 'people', 'inv_invoices', 'crm_accounts'], draw);
  }

  // ------------------------------------------------------------------ draft content
  function sampleGoals(q) {
    return [
      { id: 'g1', teamId: 'team_exec', title: 'Become a trusted supplier to psychiatric clinics in Seoul', owner: 'gscho', period: q, level: 'company', confidence: 'on', description: 'Grow from 3 trading clinics toward 8 without stretching operations.', krs: [
        { id: 'k1', title: 'Clinics trading with us', start: 3, target: 8, current: 4, unit: 'clinics', owner: 'gscho' },
        { id: 'k2', title: 'Monthly supply revenue (guess)', start: 0, target: 150, current: 40, unit: '₩M', owner: 'gscho' },
        { id: 'k3', title: 'Overdue receivables share', start: 10, target: 2, current: 6, unit: '%', owner: 'jwsong' }] },
      { id: 'g2', teamId: 'team_ops', title: 'Run wholesale operations that clinics never have to chase', owner: 'jwsong', period: q, level: 'team', parentId: 'g1', confidence: 'risk', description: 'Order to delivery to settlement, documented before Sunkyung Lee joins.', krs: [
        { id: 'k4', title: 'Core SOPs written and tested', start: 0, target: 6, current: 2, unit: 'SOPs' },
        { id: 'k5', title: 'Orders shipped complete and on time', start: 80, target: 98, current: 91, unit: '%' },
        { id: 'k6', title: 'KPIS / NIMS reporting errors', start: 3, target: 0, current: 1, unit: 'errors' }] },
      { id: 'g3', teamId: 'team_sales', title: 'Win new clinics before they open', owner: 'jwsong', period: q, level: 'team', parentId: 'g1', confidence: 'on', krs: [
        { id: 'k7', title: 'Opening leads in pipeline', start: 0, target: 10, current: 6, unit: 'leads' },
        { id: 'k8', title: 'Referrals received', start: 0, target: 4, current: 3, unit: 'referrals' }] },
      { id: 'g4', teamId: 'team_mkt', title: 'Launch a brand that looks as expert as the team is', owner: 'jack', period: q, level: 'company', description: 'Cards first, then huguenot.co.kr, then the templates everyone uses.', krs: [
        { id: 'k9', title: 'Business cards delivered', start: 0, target: 4, current: 0, unit: 'people', owner: 'jack' },
        { id: 'k10', title: 'huguenot.co.kr live', start: 0, target: 1, current: 0, unit: 'site', owner: 'jack' },
        { id: 'k11', title: 'Document templates in Docs', start: 0, target: 5, current: 1, unit: 'templates', owner: 'jack' }] },
    ];
  }

  HHOS.register({
    id: 'goals', label: 'Goals', group: 'Work', order: 10, icon: 'target',
    badge(ctx) { const n = ctx.store.list('goals').filter((g) => g.owner === ctx.me && checkinDue(g)).length; return n || 0; },
    mount(el, ctx) {
      css();
      if (ctx.params.id) return viewOne(el, ctx, ctx.params.id);
      return viewList(el, ctx);
    },
    sample() {
      const q = qOf(new Date());
      const rows = sampleGoals(q);
      const ago = (n) => { const d = new Date(Date.now() - n * 864e5); return { date: ymd(d), at: d.toISOString() }; };
      rows[0].checkins = [Object.assign(ago(3), { by: 'gscho', confidence: 'on', pct: 30, note: 'Clinic 4 placed its first order. Two more opening in January.' })];
      rows[1].checkins = [Object.assign(ago(10), { by: 'jwsong', confidence: 'risk', pct: 45, note: 'SOP drafting slower than planned while I cover order intake.' })];
      rows[2].checkins = [Object.assign(ago(2), { by: 'jwsong', confidence: 'on', pct: 66, note: 'Two referrals from Dr. Kim this week.' })];
      return { goals: rows };
    },
  });
})();
