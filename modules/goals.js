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
  function krPct(k) { const s = num(k.start), t = num(k.target), c = num(k.current); if (t === s) return c >= t ? 100 : 0; return Math.max(0, Math.min(100, Math.round(((c - s) / (t - s)) * 100))); }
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
  window.HHOS_GOALS = { krPct, goalPct, quarter, health, checkinDue, currentPeriod: () => qOf(new Date()) };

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
.tone-ok{color:var(--ok)}.tone-warn{color:var(--warn)}.tone-bad{color:var(--bad)}
.hd{display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:600;white-space:nowrap}
.hd::before{content:'';width:8px;height:8px;border-radius:50%;background:currentColor}
.hd.tone-{color:var(--muted)}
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
.krrow{display:grid;grid-template-columns:minmax(0,1fr) 80px 80px 80px 90px 120px 38px;gap:6px;margin-bottom:6px;align-items:center}
.krrow input,.krrow select{min-height:36px;font-size:14px;padding:4px 8px}
.krhead{display:grid;grid-template-columns:minmax(0,1fr) 80px 80px 80px 90px 120px 38px;gap:6px;font-size:12px;color:var(--muted);margin-bottom:4px}
.ci-obj{border-top:1px solid var(--line);padding:14px 0}
.ci-obj:first-child{border-top:0;padding-top:0}
.ci-obj h3{margin-bottom:8px}
.ci-kr{display:grid;grid-template-columns:minmax(0,1fr) 110px;gap:10px;align-items:center;padding:4px 0;font-size:14px}
.ci-kr input{min-height:34px;text-align:right}
.conf{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}
.conf label{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:999px;padding:4px 12px;cursor:pointer;font-size:13px}
.conf input{width:14px;height:14px}
.conf label:has(input:checked){border-color:var(--ink);background:var(--panel2)}
@media(max-width:900px){.gd-grid{grid-template-columns:minmax(0,1fr)}.krrow,.krhead{grid-template-columns:1fr 1fr 1fr}.krhead{display:none}.krrow>input:first-child{grid-column:1/-1}}
@media(max-width:700px){.gnote a{flex-wrap:wrap}.gnote .why{margin-left:0;white-space:normal}.gobj>.top .gbig,.gsub .top .gbig{display:flex;gap:12px;align-items:baseline}.krl{grid-template-columns:minmax(0,1fr) 110px}.krl .pace{grid-column:1/-1;grid-row:2}.krl>span:last-child{display:none}.gobj>.top,.gsub .top,.gd-head{grid-template-columns:minmax(0,1fr)}.gbig{text-align:left}.gtime{flex-wrap:wrap}}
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
    return `<div class="krl"><div class="t">${e(k.title)}</div>${paceBar(p, ex, live ? krTone(k, ex) : '', q.current)}<div class="v"><b>${e(num(k.current))}</b> ${e(k.unit || '')}<br>target ${e(num(k.target))}</div><span>${k.owner ? ctx.ui.avatar(k.owner) : ''}</span></div>`;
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
  function goalModal(ctx, g) {
    const { ui, store } = ctx; const e = ui.esc;
    g = g || { period: qOf(new Date()), level: 'company', owner: ctx.me, krs: [] };
    const goals = store.list('goals').filter((x) => x.id !== g.id && x.period === g.period);
    const periods = [-1, 0, 1, 2, 3].map((n) => shiftQ(qOf(new Date()), n)); if (g.period && !periods.includes(g.period)) periods.push(g.period);
    const krRow = (k) => `<div class="krrow" data-kr="${e(k.id || ui.uid())}"><input placeholder="Key result, e.g. Clinics trading with us" data-f="title" value="${e(k.title || '')}" aria-label="Key result"><input type="number" step="any" placeholder="Start" data-f="start" value="${e(k.start ?? 0)}" aria-label="Start"><input type="number" step="any" placeholder="Target" data-f="target" value="${e(k.target ?? '')}" aria-label="Target"><input type="number" step="any" placeholder="Now" data-f="current" value="${e(k.current ?? k.start ?? 0)}" aria-label="Now"><input placeholder="Unit" data-f="unit" value="${e(k.unit || '')}" aria-label="Unit"><select data-f="owner" aria-label="Owner"><option value="">Same owner</option>${ctx.people.map((p) => `<option value="${e(p.id)}"${p.id === k.owner ? ' selected' : ''}>${e(p.name.split(' ')[0])}</option>`).join('')}</select><button type="button" class="btn ghost icon" data-rm aria-label="Remove key result">${ui.icon('x', 14)}</button></div>`;
    ui.modal({
      title: g.id ? 'Edit objective' : 'New objective', wide: true,
      body: `<div class="form">
        <div class="field full"><label>Objective</label><input name="title" required value="${e(g.title || '')}" placeholder="Where we want to be by the end of the quarter, in one sentence"></div>
        <div class="field"><label>Owner</label><select name="owner">${ui.personOptions(g.owner)}</select></div>
        <div class="field"><label>Quarter</label><select name="period">${periods.sort().map((q) => `<option value="${q}"${q === g.period ? ' selected' : ''}>${quarter(q).label}</option>`).join('')}</select></div>
        <div class="field"><label>Level</label><select name="level">${LEVELS.map(([v, l]) => `<option value="${v}"${g.level === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><label>Rolls up to</label><select name="parentId"><option value="">Nothing, this is a top objective</option>${goals.map((x) => `<option value="${e(x.id)}"${x.id === g.parentId ? ' selected' : ''}>${e(x.title)}</option>`).join('')}</select></div>
        <div class="field full"><label>Why it matters</label><textarea name="description" style="min-height:60px" placeholder="What changes for the company if we hit this">${e(g.description || '')}</textarea></div>
        <div class="field full"><label>Key results</label><div class="small muted" style="margin-bottom:6px">Two to four numbers that prove the objective happened. Progress runs from start to target, so a number that should fall (errors, overdue share) works too.</div>
          <div class="krhead"><span>Key result</span><span>Start</span><span>Target</span><span>Now</span><span>Unit</span><span>Owner</span><span></span></div>
          <div id="krs">${(g.krs || []).map(krRow).join('')}</div><button type="button" class="btn sm" id="addkr" style="align-self:flex-start">${ui.icon('plus', 14)} Key result</button></div>
      </div>`,
      onOpen(f) {
        const box = f.querySelector('#krs');
        const bind = () => box.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => b.closest('.krrow').remove()));
        f.querySelector('#addkr').onclick = () => { box.insertAdjacentHTML('beforeend', krRow({})); bind(); box.lastElementChild.querySelector('input').focus(); };
        if (!(g.krs || []).length) { box.insertAdjacentHTML('beforeend', krRow({})); bind(); }
        bind();
      },
      onSave(f) {
        const d = ui.formData(f); if (!d.title) return false;
        const keep = {}; ['title', 'owner', 'period', 'level', 'parentId', 'description'].forEach((k) => (keep[k] = d[k]));
        keep.krs = Array.from(f.querySelectorAll('.krrow')).map((r) => {
          const k = { id: r.dataset.kr }; r.querySelectorAll('[data-f]').forEach((i) => (k[i.dataset.f] = i.type === 'number' ? (i.value === '' ? null : Number(i.value)) : i.value.trim())); return k;
        }).filter((k) => k.title);
        const saved = store.put('goals', Object.assign({}, g, keep)); ui.toast('Objective saved');
        if (!g.id && saved && saved.id) ui.go('goals/' + saved.id);
      },
      onDelete: g.id ? () => { store.list('goals').filter((x) => x.parentId === g.id).forEach((x) => store.put('goals', { id: x.id, parentId: g.parentId || '' })); store.remove('goals', g.id); ui.go('goals'); } : null,
    });
  }

  /** One check-in for one or many objectives: update numbers, call the confidence, say what changed. */
  function checkinModal(ctx, list, title) {
    const { ui, store } = ctx; const e = ui.esc;
    if (!list.length) { ui.toast('Nothing to check in on'); return; }
    ui.modal({
      title: title || 'Check in', wide: list.length > 1, saveLabel: list.length > 1 ? 'Save ' + list.length + ' check-ins' : 'Save check-in',
      body: `<p class="small muted" style="margin:0 0 14px">Update the numbers, say how confident you are, and note what changed or what is blocking. Takes two minutes; the team reads these on Monday.</p>` + list.map((g) => {
        const h = health(g); const cur = g.confidence || (h.key !== 'none' ? h.key : 'on');
        return `<div class="ci-obj" data-g="${e(g.id)}"><h3>${e(g.title)}</h3>
          ${(g.krs || []).map((k) => `<div class="ci-kr"><label for="ci_${e(g.id)}_${e(k.id)}">${e(k.title)} <span class="muted">(target ${e(num(k.target))} ${e(k.unit || '')})</span></label><input id="ci_${e(g.id)}_${e(k.id)}" type="number" step="any" data-k="${e(k.id)}" value="${e(num(k.current))}"></div>`).join('') || '<div class="small muted">No key results yet. Add them with Edit.</div>'}
          <div class="conf" role="radiogroup" aria-label="Confidence">${CONF.map(([v, l]) => `<label><input type="radio" name="conf_${e(g.id)}" value="${v}"${cur === v ? ' checked' : ''}><span class="hd tone-${CONF.find((c) => c[0] === v)[2]}">${l}</span></label>`).join('')}</div>
          <textarea data-note placeholder="What changed this week, what is blocking, what help you need" style="min-height:60px"></textarea></div>`;
      }).join(''),
      onSave(f) {
        f.querySelectorAll('.ci-obj').forEach((box) => {
          const g = store.get('goals', box.dataset.g); if (!g) return;
          const vals = {}; box.querySelectorAll('[data-k]').forEach((i) => (vals[i.dataset.k] = i.value === '' ? null : Number(i.value)));
          const krs = (g.krs || []).map((k) => Object.assign({}, k, { current: vals[k.id] == null ? k.current : vals[k.id] }));
          const conf = (box.querySelector('input[type=radio]:checked') || {}).value || '';
          const note = box.querySelector('[data-note]').value.trim();
          store.put('goals', { id: g.id, krs, confidence: conf, checkins: (g.checkins || []).concat([{ date: ui.today(), at: new Date().toISOString(), by: ctx.me, note, confidence: conf, pct: goalPct({ krs }) }]) });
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
      el.innerHTML = `<div class="page-head"><div><h1>Goals</h1><p>What the company has to get done this quarter, and whether the work is moving it.</p></div>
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
          <div class="card"><div class="card-head"><h2>Key results</h2><span class="small muted">The black tick shows where each should be today</span></div>
            ${(g.krs || []).map((k) => `<div class="gkr-edit"><div><div>${e(k.title)}</div>${paceBar(krPct(k), ex, q.current || q.past ? krTone(k, ex) : '', q.current)}<div class="meta"><span>${krPct(k)}%</span><span>start ${e(num(k.start))}, target ${e(num(k.target))} ${e(k.unit || '')}</span>${k.owner ? `<span class="row" style="gap:4px">${ui.avatar(k.owner)}${e(ui.personName(k.owner, true))}</span>` : ''}</div></div><input type="number" step="any" data-kr="${e(k.id)}" value="${e(num(k.current))}" aria-label="Current value for ${e(k.title)}"></div>`).join('') || '<div class="empty">No key results yet. Use Edit objective to add two to four numbers.</div>'}</div>
          <div class="card"><div class="card-head"><h2>Work driving this</h2><span class="small muted">${w.open.length} open, ${w.done.length} done</span></div>
            ${w.projects.length ? `<div class="row" style="margin-bottom:8px">${w.projects.map((p) => `<a class="pill" href="#projects/${e(p.id)}" style="text-decoration:none"><span style="width:8px;height:8px;border-radius:2px;background:${e(p.color || 'var(--muted)')}"></span>${e(p.name)}</a>`).join('')}</div>` : ''}
            ${w.tasks.length ? `<div class="tasklist">${w.open.concat(w.done).map((t) => ui.taskRow(t)).join('')}</div>` : '<div class="empty">Nothing points at this objective yet. Add a task here, or set “Drives objective” on a project.</div>'}</div>
          ${kids.length ? `<div class="card"><div class="card-head"><h2>Supporting objectives</h2></div>${kids.map((c) => { const ch = health(c); return `<a class="krl" href="#goals/${e(c.id)}" style="text-decoration:none;grid-template-columns:minmax(0,1fr) minmax(100px,160px) 90px"><div class="t">${e(c.title)}<div class="small muted">${e(ui.personName(c.owner))}</div></div>${paceBar(goalPct(c), ex, ch.tone, q.current)}<div class="v"><b>${goalPct(c)}%</b> ${healthTag(ch)}</div></a>`; }).join('')}</div>` : ''}
        </div><div class="stack">
          <div class="card"><div class="card-head"><h2>Check-ins</h2><span class="small muted">${checkinDue(g) ? '<span class="tone-warn">Due now</span>' : cks.length ? 'Next due ' + e(ui.fmtDate(ui.addDays((cks[0].date || '').slice(0, 10) || ui.today(), CHECKIN_EVERY))) : ''}</span></div>
            ${cks.length ? `<div class="tl">${cks.map((c) => { const cf = CONF.find((x) => x[0] === c.confidence); return `<div class="c"><i class="${cf ? cf[2] : ''}"></i><div><div class="small"><b>${e(ui.fmtDate(c.date))}</b> · ${e(ui.personName(c.by, true))} · ${e(c.pct)}%${cf ? ' · ' + cf[1] : ''}</div>${c.note ? `<div style="margin-top:2px;white-space:pre-wrap">${e(c.note)}</div>` : ''}</div></div>`; }).join('')}</div>` : '<div class="empty">No check-ins yet. The owner checks in once a week.</div>'}</div>
        </div></div>`;
      el.querySelector('#ci').onclick = () => checkinModal(ctx, [g]);
      el.querySelector('#ed').onclick = () => goalModal(ctx, g);
      el.querySelector('#nt').onclick = () => ui.taskModal(null, { goalId: g.id });
      el.querySelector('#nc').onclick = () => goalModal(ctx, { period: g.period, level: 'team', parentId: g.id, owner: ctx.me, krs: [] });
      el.querySelectorAll('[data-kr]').forEach((i) => (i.onchange = () => {
        const cur = store.get('goals', id);
        store.put('goals', { id, krs: cur.krs.map((k) => (k.id === i.dataset.kr ? Object.assign({}, k, { current: i.value === '' ? null : Number(i.value) }) : k)) });
      }));
      ui.bindTaskRows(el);
    };
    return ui.live(el, ['goals', 'tasks', 'projects', 'people'], draw);
  }

  // ------------------------------------------------------------------ draft content
  function sampleGoals(q) {
    return [
      { id: 'g1', title: 'Become a trusted supplier to psychiatric clinics in Seoul', owner: 'gscho', period: q, level: 'company', confidence: 'on', description: 'Grow from 3 trading clinics toward 8 without stretching operations.', krs: [
        { id: 'k1', title: 'Clinics trading with us', start: 3, target: 8, current: 4, unit: 'clinics', owner: 'gscho' },
        { id: 'k2', title: 'Monthly supply revenue (guess)', start: 0, target: 150, current: 40, unit: '₩M', owner: 'gscho' },
        { id: 'k3', title: 'Overdue receivables share', start: 10, target: 2, current: 6, unit: '%', owner: 'jwsong' }] },
      { id: 'g2', title: 'Run wholesale operations that clinics never have to chase', owner: 'jwsong', period: q, level: 'team', parentId: 'g1', confidence: 'risk', description: 'Order to delivery to settlement, documented before Sunkyung Lee joins.', krs: [
        { id: 'k4', title: 'Core SOPs written and tested', start: 0, target: 6, current: 2, unit: 'SOPs' },
        { id: 'k5', title: 'Orders shipped complete and on time', start: 80, target: 98, current: 91, unit: '%' },
        { id: 'k6', title: 'KPIS / NIMS reporting errors', start: 3, target: 0, current: 1, unit: 'errors' }] },
      { id: 'g3', title: 'Win new clinics before they open', owner: 'jwsong', period: q, level: 'team', parentId: 'g1', confidence: 'on', krs: [
        { id: 'k7', title: 'Opening leads in pipeline', start: 0, target: 10, current: 6, unit: 'leads' },
        { id: 'k8', title: 'Referrals received', start: 0, target: 4, current: 3, unit: 'referrals' }] },
      { id: 'g4', title: 'Launch a brand that looks as expert as the team is', owner: 'jack', period: q, level: 'company', description: 'Cards first, then huguenot.co.kr, then the templates everyone uses.', krs: [
        { id: 'k9', title: 'Business cards delivered', start: 0, target: 4, current: 0, unit: 'people', owner: 'jack' },
        { id: 'k10', title: 'huguenot.co.kr live', start: 0, target: 1, current: 0, unit: 'site', owner: 'jack' },
        { id: 'k11', title: 'Document templates in Docs', start: 0, target: 5, current: 1, unit: 'templates', owner: 'jack' }] },
    ];
  }

  HHOS.register({
    id: 'goals', label: 'Goals', group: 'Plan', order: 10, icon: 'target',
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
