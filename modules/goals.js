/* Huguenot OS · Goals: objectives and key results (OKRs) by quarter, with check-ins.
   Collection: goals { title, owner, period, level, parentId, description, krs:[{id,title,start,target,current,unit}], checkins:[{date,by,note,confidence}] }
   Tasks can point at a goal with task.goalId. */
(function () {
  'use strict';
  const LEVELS = [['company', 'Company'], ['team', 'Team'], ['personal', 'Personal']];
  function quarters() {
    const d = new Date(); let y = d.getFullYear(), q = Math.floor(d.getMonth() / 3) + 1; const out = [];
    for (let i = -1; i < 5; i++) { let qq = q + i, yy = y; while (qq > 4) { qq -= 4; yy++; } while (qq < 1) { qq += 4; yy--; } out.push(yy + '-Q' + qq); }
    return out;
  }
  const krPct = (k) => { const s = Number(k.start || 0), t = Number(k.target || 0), c = Number(k.current || 0); if (t === s) return c >= t ? 100 : 0; return Math.max(0, Math.min(100, Math.round(((c - s) / (t - s)) * 100))); };
  const goalPct = (g) => (g.krs && g.krs.length ? Math.round(g.krs.reduce((a, k) => a + krPct(k), 0) / g.krs.length) : 0);
  const CONF = [['on', 'On track', 'ok'], ['risk', 'At risk', 'warn'], ['off', 'Off track', 'bad']];

  function css() {
    if (document.getElementById('goal-css')) return;
    const s = document.createElement('style'); s.id = 'goal-css';
    s.textContent = `
.okr{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);margin-bottom:14px}
.okr>.h{display:flex;gap:12px;align-items:flex-start;padding:14px 16px;cursor:pointer}
.okr>.h h3{font-size:16px}
.okr .ring{width:48px;height:48px;flex:none}
.okr .krs{border-top:1px solid var(--line);padding:6px 16px 12px}
.kr{display:grid;grid-template-columns:minmax(0,1fr) 150px 120px;gap:12px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)}
.kr:last-child{border-bottom:0}
.kr input{min-height:32px;font-size:14px;padding:4px 8px;width:90px}
.okr .child{margin:0 16px 12px 40px}
.krrow{display:grid;grid-template-columns:minmax(0,1fr) 90px 90px 90px 80px 40px;gap:6px;margin-bottom:6px;align-items:center}
@media(max-width:700px){.kr{grid-template-columns:minmax(0,1fr)}.krrow{grid-template-columns:1fr 1fr 1fr}.krrow input:first-child{grid-column:1/-1}}
`;
    document.head.appendChild(s);
  }
  function ring(pct, color) {
    const r = 20, c = 2 * Math.PI * r;
    return `<svg class="ring" viewBox="0 0 48 48" role="img" aria-label="${pct}% complete"><circle cx="24" cy="24" r="${r}" fill="none" stroke="var(--panel2)" stroke-width="6"/><circle cx="24" cy="24" r="${r}" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${(pct / 100) * c} ${c}" transform="rotate(-90 24 24)"/><text x="24" y="28" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor">${pct}%</text></svg>`;
  }

  function goalModal(ctx, g) {
    const { ui, store } = ctx; const e = ui.esc;
    g = g || { period: quarters()[1], level: 'company', owner: ctx.me, krs: [] };
    const goals = store.list('goals').filter((x) => x.id !== g.id);
    const krRow = (k) => `<div class="krrow" data-kr="${e(k.id || ui.uid())}"><input placeholder="Key result" data-f="title" value="${e(k.title || '')}"><input type="number" step="any" placeholder="Start" data-f="start" value="${e(k.start ?? 0)}"><input type="number" step="any" placeholder="Target" data-f="target" value="${e(k.target ?? '')}"><input type="number" step="any" placeholder="Now" data-f="current" value="${e(k.current ?? 0)}"><input placeholder="Unit" data-f="unit" value="${e(k.unit || '')}"><button type="button" class="btn ghost icon" data-rm aria-label="Remove">${ui.icon('x', 14)}</button></div>`;
    ui.modal({
      title: g.id ? 'Edit objective' : 'New objective', wide: true,
      body: `<div class="form">
        <div class="field full"><label>Objective</label><input name="title" required value="${e(g.title || '')}" placeholder="Qualitative, ambitious, one sentence"></div>
        <div class="field"><label>Owner</label><select name="owner">${ui.personOptions(g.owner)}</select></div>
        <div class="field"><label>Quarter</label><select name="period">${Array.from(new Set(quarters().concat(g.period ? [g.period] : []))).sort().map((q) => `<option${q === g.period ? ' selected' : ''}>${q}</option>`).join('')}</select></div>
        <div class="field"><label>Level</label><select name="level">${LEVELS.map(([v, l]) => `<option value="${v}"${g.level === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><label>Supports</label><select name="parentId"><option value="">Nothing above</option>${goals.map((x) => `<option value="${e(x.id)}"${x.id === g.parentId ? ' selected' : ''}>${e(x.title)}</option>`).join('')}</select></div>
        <div class="field full"><label>Why it matters</label><textarea name="description" style="min-height:60px">${e(g.description || '')}</textarea></div>
        <div class="field full"><label>Key results: measurable, start → target</label><div id="krs">${(g.krs || []).map(krRow).join('')}</div><button type="button" class="btn sm" id="addkr" style="align-self:flex-start">${ui.icon('plus', 14)} Key result</button></div>
      </div>`,
      onOpen(f) {
        const box = f.querySelector('#krs');
        const bind = () => box.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => b.closest('.krrow').remove()));
        f.querySelector('#addkr').onclick = () => { box.insertAdjacentHTML('beforeend', krRow({})); bind(); box.lastElementChild.querySelector('input').focus(); };
        if (!(g.krs || []).length) f.querySelector('#addkr').click();
        bind();
      },
      onSave(f) {
        const d = ui.formData(f); if (!d.title) return false;
        Object.keys(d).forEach((k) => { if (!['title', 'owner', 'period', 'level', 'parentId', 'description'].includes(k)) delete d[k]; });
        d.krs = Array.from(f.querySelectorAll('.krrow')).map((r) => {
          const k = { id: r.dataset.kr }; r.querySelectorAll('[data-f]').forEach((i) => (k[i.dataset.f] = i.type === 'number' ? (i.value === '' ? null : Number(i.value)) : i.value.trim())); return k;
        }).filter((k) => k.title);
        store.put('goals', Object.assign({}, g, d)); ui.toast('Objective saved');
      },
      onDelete: g.id ? () => store.remove('goals', g.id) : null,
    });
  }

  function checkinModal(ctx, g) {
    const { ui, store } = ctx; const e = ui.esc;
    ui.modal({
      title: 'Check in: ' + g.title,
      body: `<div class="form"><div class="field full"><label>How confident are we?</label><select name="confidence">${CONF.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></div>
        ${(g.krs || []).map((k) => `<div class="field"><label>${e(k.title)} (target ${e(k.target)} ${e(k.unit || '')})</label><input type="number" step="any" name="kr_${e(k.id)}" value="${e(k.current ?? 0)}"></div>`).join('')}
        <div class="field full"><label>What changed, what is blocking</label><textarea name="note"></textarea></div></div>`,
      onSave(f) {
        const d = ui.formData(f);
        const krs = (g.krs || []).map((k) => Object.assign({}, k, { current: d['kr_' + k.id] == null ? k.current : d['kr_' + k.id] }));
        store.put('goals', { id: g.id, krs, confidence: d.confidence, checkins: (g.checkins || []).concat([{ date: ui.today(), at: new Date().toISOString(), by: ctx.me, note: d.note, confidence: d.confidence, pct: goalPct({ krs }) }]) });
        ui.toast('Check-in saved');
      },
    });
  }

  HHOS.register({
    id: 'goals', label: 'Goals', group: 'Plan', order: 10, icon: 'target',
    mount(el, ctx) {
      css();
      const { ui, store } = ctx; const e = ui.esc;
      const qs = quarters();
      const state = { period: qs[1], open: new Set(ctx.params.id ? [ctx.params.id] : []), who: '' };
      const draw = () => {
        const all = store.list('goals');
        const periods = Array.from(new Set(qs.concat(all.map((g) => g.period).filter(Boolean)))).sort();
        let gs = all.filter((g) => g.period === state.period);
        if (state.who) gs = gs.filter((g) => g.owner === state.who);
        const tops = gs.filter((g) => !g.parentId || !gs.some((x) => x.id === g.parentId));
        const avg = gs.length ? Math.round(gs.reduce((a, g) => a + goalPct(g), 0) / gs.length) : 0;
        const tasks = store.list('tasks');
        const block = (g, child) => {
          const pct = goalPct(g); const cf = CONF.find((c) => c[0] === g.confidence);
          const col = cf ? (cf[2] === 'ok' ? 'var(--ok)' : cf[2] === 'warn' ? 'var(--warn)' : 'var(--bad)') : 'var(--accent)';
          const kids = gs.filter((x) => x.parentId === g.id);
          const linked = tasks.filter((t) => t.goalId === g.id);
          const isOpen = state.open.has(g.id);
          const last = (g.checkins || []).slice(-1)[0];
          return `<div class="okr ${child ? 'child' : ''}" id="g-${e(g.id)}"><div class="h" data-tog="${e(g.id)}">${ring(pct, col)}<div style="flex:1"><div class="row small muted" style="margin-bottom:2px"><span class="pill">${e((LEVELS.find((l) => l[0] === g.level) || ['', ''])[1])}</span>${cf ? `<span class="pill ${cf[2]}">${cf[1]}</span>` : ''}${last ? `<span>checked in ${e(ui.timeAgo(last.at || last.date))}</span>` : '<span>no check-in yet</span>'}</div><h3>${e(g.title)}</h3>${g.description ? `<div class="small muted" style="margin-top:2px">${e(g.description)}</div>` : ''}</div>${ui.avatar(g.owner)}</div>
            ${isOpen ? `<div class="krs">${(g.krs || []).map((k) => `<div class="kr"><div>${e(k.title)}<div class="small muted">${e(k.start ?? 0)} → ${e(k.target)} ${e(k.unit || '')}</div></div><div class="bar ${krPct(k) >= 70 ? 'ok' : ''}"><i style="width:${krPct(k)}%"></i></div><div class="row" style="flex-wrap:nowrap"><input type="number" step="any" data-kr="${e(g.id)}|${e(k.id)}" value="${e(k.current ?? 0)}" aria-label="Current value"><span class="small muted">${krPct(k)}%</span></div></div>`).join('') || '<div class="muted small" style="padding:8px 0">No key results yet.</div>'}
              ${linked.length ? `<h3 style="margin:12px 0 4px">Tasks moving this goal</h3><div class="tasklist">${linked.map((t) => ui.taskRow(t)).join('')}</div>` : ''}
              ${(g.checkins || []).length ? `<details style="margin-top:10px"><summary class="small muted" style="cursor:pointer">Check-in history (${g.checkins.length})</summary>${g.checkins.slice().reverse().map((c) => `<div class="small" style="padding:6px 0;border-bottom:1px solid var(--line)"><b>${e(ui.fmtDate(c.date))}</b> · ${e(ui.personName(c.by, true))} · ${e(c.pct)}% · ${e((CONF.find((x) => x[0] === c.confidence) || ['', ''])[1])}${c.note ? '<div>' + e(c.note) + '</div>' : ''}</div>`).join('')}</details>` : ''}
              <div class="row" style="margin-top:12px"><button class="btn sm primary" data-ci="${e(g.id)}">Check in</button><button class="btn sm" data-edit="${e(g.id)}">Edit</button><button class="btn sm ghost" data-task="${e(g.id)}">${ui.icon('plus', 14)} Task for this goal</button></div></div>` : ''}
            ${kids.map((k) => block(k, true)).join('')}</div>`;
        };
        el.innerHTML = `<div class="page-head"><div><h1>Goals</h1><p>Objectives and key results. Check in weekly; 70% on a stretch goal is a good quarter.</p></div>
          <select id="per" style="width:auto">${periods.map((p) => `<option${p === state.period ? ' selected' : ''}>${p}</option>`).join('')}</select>
          <select id="who" style="width:auto"><option value="">Everyone</option>${ctx.people.map((p) => `<option value="${e(p.id)}"${state.who === p.id ? ' selected' : ''}>${e(p.name)}</option>`).join('')}</select>
          <button class="btn primary" id="ng">${ui.icon('plus', 16)} Objective</button></div>
          ${gs.length ? `<div class="grid3" style="margin-bottom:18px"><div class="card"><div class="muted small">Objectives in ${e(state.period)}</div><div style="font-size:28px;font-weight:700">${gs.length}</div></div><div class="card"><div class="muted small">Average progress</div><div style="font-size:28px;font-weight:700">${avg}%</div></div><div class="card"><div class="muted small">At risk or off track</div><div style="font-size:28px;font-weight:700;color:${gs.some((g) => g.confidence === 'off' || g.confidence === 'risk') ? 'var(--bad)' : 'inherit'}">${gs.filter((g) => g.confidence === 'off' || g.confidence === 'risk').length}</div></div></div>` : ''}
          ${tops.length ? tops.map((g) => block(g)).join('') : `<div class="empty">No objectives for ${e(state.period)} yet.</div>`}`;
        el.querySelector('#per').onchange = (ev) => { state.period = ev.target.value; draw(); };
        el.querySelector('#who').onchange = (ev) => { state.who = ev.target.value; draw(); };
        el.querySelector('#ng').onclick = () => goalModal(ctx, { period: state.period, level: 'company', owner: ctx.me, krs: [] });
        el.querySelectorAll('[data-tog]').forEach((h) => (h.onclick = () => { const id = h.dataset.tog; state.open.has(id) ? state.open.delete(id) : state.open.add(id); draw(); }));
        el.querySelectorAll('[data-ci]').forEach((b) => (b.onclick = () => checkinModal(ctx, store.get('goals', b.dataset.ci))));
        el.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => goalModal(ctx, store.get('goals', b.dataset.edit))));
        el.querySelectorAll('[data-task]').forEach((b) => (b.onclick = () => ui.taskModal(null, { goalId: b.dataset.task })));
        el.querySelectorAll('[data-kr]').forEach((i) => (i.onchange = () => {
          const [gid, kid] = i.dataset.kr.split('|'); const g = store.get('goals', gid);
          store.put('goals', { id: gid, krs: g.krs.map((k) => (k.id === kid ? Object.assign({}, k, { current: Number(i.value) }) : k)) });
        }));
        ui.bindTaskRows(el);
      };
      return ui.live(el, ['goals', 'tasks', 'people'], draw);
    },
    sample() {
      const q = quarters()[1];
      return {
        goals: [
          { id: 'g1', title: 'Become a trusted supplier to psychiatric clinics in Seoul', owner: 'gscho', period: q, level: 'company', confidence: 'on', description: 'Grow from 3 trading clinics toward 8 without stretching operations.', krs: [
            { id: 'k1', title: 'Clinics trading with us', start: 3, target: 8, current: 3, unit: 'clinics' },
            { id: 'k2', title: 'Monthly supply revenue', start: 0, target: 150, current: 40, unit: '₩M (guess)' },
            { id: 'k3', title: 'Overdue receivables share', start: 10, target: 2, current: 6, unit: '%' } ] },
          { id: 'g2', title: 'Run wholesale operations that clinics never have to chase', owner: 'jwsong', period: q, level: 'team', parentId: 'g1', confidence: 'risk', description: 'Order to delivery to settlement, documented before Sunkyung Lee joins.', krs: [
            { id: 'k4', title: 'Core SOPs written and tested', start: 0, target: 6, current: 2, unit: 'SOPs' },
            { id: 'k5', title: 'Orders shipped complete and on time', start: 0, target: 98, current: 91, unit: '%' },
            { id: 'k6', title: 'KPIS / NIMS reporting errors', start: 3, target: 0, current: 1, unit: 'errors' } ] },
          { id: 'g3', title: 'Win new clinics before they open', owner: 'jwsong', period: q, level: 'team', parentId: 'g1', confidence: 'on', krs: [
            { id: 'k7', title: 'Opening leads in pipeline', start: 0, target: 10, current: 4, unit: 'leads' },
            { id: 'k8', title: 'Referrals received', start: 0, target: 4, current: 2, unit: 'referrals' } ] },
          { id: 'g4', title: 'Launch a brand that looks as expert as the team is', owner: 'jack', period: q, level: 'team', confidence: 'on', krs: [
            { id: 'k9', title: 'Business cards delivered', start: 0, target: 4, current: 0, unit: 'people' },
            { id: 'k10', title: 'huguenot.co.kr live', start: 0, target: 1, current: 0, unit: 'site' },
            { id: 'k11', title: 'Document templates in the Docs library', start: 0, target: 5, current: 1, unit: 'templates' } ] },
        ],
      };
    },
  });
})();
