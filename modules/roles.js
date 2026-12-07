/* Huguenot OS · Roles & duties: who does each piece of work, who signs off, who is consulted and kept informed.
   Collections: roles_people { id, name, korean, title_guess, status, duties[] }
                roles_raci   { id, area, activity, codes:{personId:'A'|'R'|'A/R'|'C'|'I'}, external, basis:'Doc'|'Decided'|'Guess', note }
   When the collections are empty (new Supabase project) the module shows the v1 draft below.
   Draft v1, 7 Dec 2026. Rows with basis Guess need Gwangsu and Jungwoo to confirm. */
(function () {
  'use strict';
  const PEOPLE = [{"id": "gscho", "name": "Gwangsu Cho", "korean": "조광수", "title_guess": "Co-representative, Sales & Management", "status": "Active", "basis": "Doc", "duties": ["Find and win existing psychiatric clinics", "Manage existing accounts and grow purchases", "Approves payments, pricing and contracts; JS co-signs above a set amount"]}, {"id": "jwsong", "name": "Jungwoo Song", "korean": "송정우", "title_guess": "Co-representative, Business Development & Strategy", "status": "Active", "basis": "Doc", "duties": ["New-clinic opening pipeline and referrals", "Location, real estate and launch prep", "Lead on Equity Partners clinic marketing", "Legal responsible person for KPIS and NIMS; covers ops until SL joins"]}, {"id": "sklee", "name": "Sunkyung Lee", "korean": "이선경", "title_guess": "Distribution Operations Manager", "status": "Joins late Jan or Feb 2027", "basis": "Doc", "duties": ["Orders, purchasing, inbound and outbound", "SIMS ERP, stock, returns and recalls", "Month-end, collections, CSO settlement", "KPIS and NIMS reporting (under the legal responsible person)"]}, {"id": "cspark", "name": "Changsoo Park", "korean": "박창수", "title_guess": "Logistics & Marketing Operations", "status": "Joins 9 Dec 2026", "basis": "Doc", "duties": ["Direct receipt, urgent picking and delivery", "Quarterly stock count, scan transaction slips", "Naver Place, client websites, ads, client reports"]}, {"id": "jack", "name": "Jack", "korean": "", "title_guess": "Creative Director (external)", "status": "Active", "basis": "Doc", "duties": ["Business cards, then huguenot.co.kr", "Brand, templates, org and the company OS", "Marketing design direction and report templates"]}];
  const RACI = [{"id": "raci_00", "area": "Sales & customers", "activity": "Existing-clinic targeting and conversion", "codes": {"gscho": "A/R", "jwsong": "C", "sklee": "I", "cspark": "", "jack": ""}, "external": "", "basis": "Doc", "note": ""}, {"id": "raci_01", "area": "Sales & customers", "activity": "New-clinic opening pipeline and referrals", "codes": {"gscho": "C", "jwsong": "A/R", "sklee": "I", "cspark": "I", "jack": ""}, "external": "", "basis": "Doc", "note": ""}, {"id": "raci_02", "area": "Sales & customers", "activity": "Approve a new customer account", "codes": {"gscho": "A", "jwsong": "C", "sklee": "R", "cspark": "", "jack": ""}, "external": "", "basis": "Guess", "note": "SL checks licence, business registration, care-institution number"}, {"id": "raci_03", "area": "Sales & customers", "activity": "Set customer supply prices and terms", "codes": {"gscho": "A/R", "jwsong": "C", "sklee": "C", "cspark": "", "jack": ""}, "external": "", "basis": "Guess", "note": ""}, {"id": "raci_04", "area": "Sales & customers", "activity": "Order intake and customer inquiries", "codes": {"gscho": "I", "jwsong": "I", "sklee": "A/R", "cspark": "", "jack": ""}, "external": "", "basis": "Doc", "note": "JS covers until SL joins (decided 7 Dec)"}, {"id": "raci_05", "area": "Sales & customers", "activity": "Key account relationship and retention", "codes": {"gscho": "A/R", "jwsong": "R", "sklee": "C", "cspark": "", "jack": ""}, "external": "", "basis": "Doc", "note": "GC existing clinics, JS opened clinics"}, {"id": "raci_06", "area": "Sales & customers", "activity": "Customer claims and complaints", "codes": {"gscho": "C", "jwsong": "I", "sklee": "A/R", "cspark": "C", "jack": ""}, "external": "Warehouse C", "basis": "Doc", "note": ""}, {"id": "raci_07", "area": "Procurement", "activity": "Negotiate supplier purchase prices and terms", "codes": {"gscho": "A", "jwsong": "C", "sklee": "R", "cspark": "", "jack": ""}, "external": "Suppliers C", "basis": "Decided", "note": "Decided 7 Dec: GC approves, JS co-signs above a set amount"}, {"id": "raci_08", "area": "Procurement", "activity": "Sign unit-price supply contracts", "codes": {"gscho": "A", "jwsong": "C", "sklee": "R", "cspark": "", "jack": ""}, "external": "", "basis": "Guess", "note": ""}, {"id": "raci_09", "area": "Procurement", "activity": "Daily purchase orders to suppliers", "codes": {"gscho": "I", "jwsong": "", "sklee": "A/R", "cspark": "", "jack": ""}, "external": "", "basis": "Guess", "note": "JS covers until SL joins; within an approved limit, above it GC approves and JS co-signs"}, {"id": "raci_10", "area": "Procurement", "activity": "Stockouts, shortages and substitutes", "codes": {"gscho": "C", "jwsong": "C", "sklee": "A/R", "cspark": "", "jack": ""}, "external": "Suppliers C", "basis": "Doc", "note": ""}, {"id": "raci_11", "area": "Warehouse & delivery", "activity": "Inbound receipt check (system vs. invoice)", "codes": {"gscho": "", "jwsong": "", "sklee": "A/R", "cspark": "C", "jack": ""}, "external": "Warehouse R", "basis": "Doc", "note": ""}, {"id": "raci_12", "area": "Warehouse & delivery", "activity": "Direct receipt of goods the warehouse cannot take", "codes": {"gscho": "", "jwsong": "", "sklee": "A", "cspark": "R", "jack": ""}, "external": "", "basis": "Doc", "note": ""}, {"id": "raci_13", "area": "Warehouse & delivery", "activity": "Dispatch requests and delivery scheduling", "codes": {"gscho": "", "jwsong": "", "sklee": "A/R", "cspark": "C", "jack": ""}, "external": "Warehouse R, Yongma R", "basis": "Doc", "note": ""}, {"id": "raci_14", "area": "Warehouse & delivery", "activity": "Urgent picking, packing and direct delivery", "codes": {"gscho": "", "jwsong": "", "sklee": "A", "cspark": "R", "jack": ""}, "external": "", "basis": "Doc", "note": ""}, {"id": "raci_15", "area": "Warehouse & delivery", "activity": "Cold-chain and psychotropic dispatch rules", "codes": {"gscho": "I", "jwsong": "", "sklee": "A/R", "cspark": "C", "jack": ""}, "external": "Warehouse C", "basis": "Doc", "note": "No Friday cold-chain dispatch"}, {"id": "raci_16", "area": "Warehouse & delivery", "activity": "SIMS ERP data and system inventory", "codes": {"gscho": "I", "jwsong": "", "sklee": "A/R", "cspark": "C", "jack": ""}, "external": "", "basis": "Doc", "note": ""}, {"id": "raci_17", "area": "Warehouse & delivery", "activity": "Quarterly physical stock count", "codes": {"gscho": "I", "jwsong": "", "sklee": "A", "cspark": "R", "jack": ""}, "external": "Warehouse C", "basis": "Doc", "note": ""}, {"id": "raci_18", "area": "Warehouse & delivery", "activity": "Returns, recalls and exchanges", "codes": {"gscho": "I", "jwsong": "I", "sklee": "A/R", "cspark": "R", "jack": ""}, "external": "Suppliers C, Yongma R", "basis": "Doc", "note": ""}, {"id": "raci_19", "area": "Warehouse & delivery", "activity": "Warehouse and courier contracts (Wonjin, Yongma)", "codes": {"gscho": "A", "jwsong": "C", "sklee": "R", "cspark": "C", "jack": ""}, "external": "", "basis": "Guess", "note": ""}, {"id": "raci_20", "area": "Finance", "activity": "Collections and accounts receivable tracking", "codes": {"gscho": "I", "jwsong": "I", "sklee": "A/R", "cspark": "", "jack": ""}, "external": "", "basis": "Doc", "note": ""}, {"id": "raci_21", "area": "Finance", "activity": "Overdue account escalation", "codes": {"gscho": "A/R", "jwsong": "C", "sklee": "R", "cspark": "", "jack": ""}, "external": "", "basis": "Guess", "note": "SL flags, GC calls the clinic"}, {"id": "raci_22", "area": "Finance", "activity": "Supplier payments and expense requests", "codes": {"gscho": "A", "jwsong": "C", "sklee": "R", "cspark": "", "jack": ""}, "external": "Accountant C", "basis": "Decided", "note": "Decided 7 Dec: GC approves, JS co-signs above a set amount"}, {"id": "raci_23", "area": "Finance", "activity": "Month-end close and tax invoices", "codes": {"gscho": "A", "jwsong": "I", "sklee": "R", "cspark": "C", "jack": ""}, "external": "Accountant C", "basis": "Guess", "note": "CP supplies scanned transaction slips"}, {"id": "raci_24", "area": "Finance", "activity": "CSO performance and settlement", "codes": {"gscho": "A", "jwsong": "C", "sklee": "R", "cspark": "", "jack": ""}, "external": "CSO firms C", "basis": "Guess", "note": ""}, {"id": "raci_25", "area": "Finance", "activity": "Drug price changes and difference compensation", "codes": {"gscho": "A", "jwsong": "I", "sklee": "R", "cspark": "", "jack": ""}, "external": "", "basis": "Guess", "note": ""}, {"id": "raci_26", "area": "Compliance", "activity": "KPIS supply reporting", "codes": {"gscho": "A", "jwsong": "I", "sklee": "R", "cspark": "", "jack": ""}, "external": "", "basis": "Decided", "note": "GC is the designated legal responsible person (decided 7 Dec)"}, {"id": "raci_27", "area": "Compliance", "activity": "NIMS narcotics reporting", "codes": {"gscho": "A", "jwsong": "I", "sklee": "R", "cspark": "C", "jack": ""}, "external": "", "basis": "Decided", "note": "GC is the designated legal responsible person (decided 7 Dec)"}, {"id": "raci_28", "area": "Compliance", "activity": "Check that marketing or launch help is never tied to supply deals", "codes": {"gscho": "A", "jwsong": "R", "sklee": "I", "cspark": "I", "jack": "C"}, "external": "Legal counsel C", "basis": "Guess", "note": ""}, {"id": "raci_29", "area": "Compliance", "activity": "Records and evidence archive", "codes": {"gscho": "I", "jwsong": "", "sklee": "A/R", "cspark": "R", "jack": ""}, "external": "", "basis": "Doc", "note": ""}, {"id": "raci_30", "area": "Marketing (Equity Partners)", "activity": "Find and consult clinic clients", "codes": {"gscho": "C", "jwsong": "A/R", "sklee": "", "cspark": "C", "jack": "C"}, "external": "", "basis": "Doc", "note": ""}, {"id": "raci_31", "area": "Marketing (Equity Partners)", "activity": "Marketing strategy and budget", "codes": {"gscho": "C", "jwsong": "A/R", "sklee": "", "cspark": "R", "jack": "C"}, "external": "", "basis": "Doc", "note": ""}, {"id": "raci_32", "area": "Marketing (Equity Partners)", "activity": "Design and branding for clients", "codes": {"gscho": "", "jwsong": "A", "sklee": "", "cspark": "R", "jack": "R"}, "external": "", "basis": "Doc", "note": ""}, {"id": "raci_33", "area": "Marketing (Equity Partners)", "activity": "Client websites", "codes": {"gscho": "", "jwsong": "A", "sklee": "", "cspark": "R", "jack": "R"}, "external": "", "basis": "Doc", "note": "Jack builds, CP runs"}, {"id": "raci_34", "area": "Marketing (Equity Partners)", "activity": "Naver Place management", "codes": {"gscho": "", "jwsong": "A", "sklee": "", "cspark": "R", "jack": "C"}, "external": "", "basis": "Doc", "note": ""}, {"id": "raci_35", "area": "Marketing (Equity Partners)", "activity": "Ads and content", "codes": {"gscho": "", "jwsong": "A", "sklee": "", "cspark": "R", "jack": "C"}, "external": "", "basis": "Doc", "note": ""}, {"id": "raci_36", "area": "Marketing (Equity Partners)", "activity": "Day-to-day client communication", "codes": {"gscho": "", "jwsong": "A", "sklee": "", "cspark": "R", "jack": "C"}, "external": "", "basis": "Doc", "note": ""}, {"id": "raci_37", "area": "Marketing (Equity Partners)", "activity": "Client performance reports", "codes": {"gscho": "", "jwsong": "A", "sklee": "", "cspark": "R", "jack": "C"}, "external": "", "basis": "Doc", "note": "Jack owns the report template"}, {"id": "raci_38", "area": "Company & systems", "activity": "Brand identity, business cards, huguenot.co.kr", "codes": {"gscho": "A", "jwsong": "C", "sklee": "I", "cspark": "I", "jack": "R"}, "external": "", "basis": "Doc", "note": ""}, {"id": "raci_39", "area": "Company & systems", "activity": "Company OS, SOPs and checklists", "codes": {"gscho": "A", "jwsong": "C", "sklee": "C", "cspark": "C", "jack": "R"}, "external": "", "basis": "Guess", "note": ""}, {"id": "raci_40", "area": "Company & systems", "activity": "Weekly management report", "codes": {"gscho": "A", "jwsong": "R", "sklee": "R", "cspark": "R", "jack": "R"}, "external": "", "basis": "Guess", "note": "Jack compiles; each owner fills their part"}, {"id": "raci_41", "area": "Company & systems", "activity": "Hiring, role changes and backups", "codes": {"gscho": "A", "jwsong": "R", "sklee": "C", "cspark": "C", "jack": "C"}, "external": "", "basis": "Guess", "note": ""}, {"id": "raci_42", "area": "Company & systems", "activity": "Misomall onboarding (target Q2 2027)", "codes": {"gscho": "A", "jwsong": "C", "sklee": "R", "cspark": "R", "jack": "C"}, "external": "", "basis": "Doc", "note": "Future role"}];
  const COLS = [['A', 'Signs off', 'Approves the result. One per activity.'], ['R', 'Does the work', 'Gets it done day to day.'], ['C', 'Consulted', 'Asked before it is decided.'], ['I', 'Kept informed', 'Told after it happens.']];

  function css() {
    if (document.getElementById('roles-css')) return;
    const s = document.createElement('style'); s.id = 'roles-css';
    s.textContent = `
.rl-team{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px;margin-bottom:22px}
.rl-p{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:12px 14px;text-align:left;cursor:pointer;display:flex;flex-direction:column;gap:6px;color:inherit}
.rl-p:hover{border-color:var(--muted)}
.rl-p.on{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
.rl-p .nm{display:flex;gap:10px;align-items:center}
.rl-p .nm b{display:block;line-height:1.2}
.rl-p .nm small{color:var(--muted);font-size:12px;display:block;line-height:1.3}
.rl-p .ct{font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums}
.rl-bar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:14px}
.rl-bar .tabs{margin:0;border:0}
.rl-bar input{max-width:340px}
.rl-areas{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px}
.rl-areas button{border:1px solid var(--line);background:var(--panel);border-radius:999px;padding:3px 12px;font-size:13px;cursor:pointer;color:var(--muted)}
.rl-areas button{display:inline-flex;align-items:center;gap:6px}
.rl-areas button i{width:8px;height:8px;border-radius:50%;background:var(--ac)}
.rl-areas button.on{border-color:var(--ac,var(--ink));color:var(--ink);background:color-mix(in srgb,var(--ac,var(--panel2)) 12%,var(--panel));font-weight:600}
.rl-sec{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);margin-bottom:16px;overflow:hidden}
.rl-sec{border-top:3px solid var(--ac,var(--line))}
.rl-sec>h2{font-size:15px;padding:12px 16px;border-bottom:1px solid var(--line);display:flex;gap:8px;align-items:baseline;background:color-mix(in srgb,var(--ac,var(--panel2)) 9%,var(--panel));color:color-mix(in srgb,var(--ac,var(--ink)) 70%,var(--ink))}
.rl-sec>h2 span{color:var(--muted);font-weight:500;font-size:13px}
.rl-head,.rl-row{display:grid;grid-template-columns:minmax(220px,1.6fr) minmax(110px,.8fr) minmax(130px,1fr) minmax(130px,1fr) minmax(110px,.9fr);gap:14px;padding:10px 16px}
.rl-head{font-size:12px;color:var(--muted);font-weight:600;background:var(--panel2);border-bottom:1px solid var(--line);padding-top:7px;padding-bottom:7px}
.rl-row{border-top:1px solid var(--line);align-items:start}
.rl-row:first-of-type{border-top:0}
.rl-row .act{font-size:14px;font-weight:500}
.rl-row .nt{font-size:13px;color:var(--muted);margin-top:2px;font-weight:400}
.rl-row .cell{display:flex;flex-wrap:wrap;gap:4px 10px;font-size:13px}
.rl-row .cell .lb{display:none}
.rl-who{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.rl-who .avatar{width:20px;height:20px;font-size:10px}
.rl-who.ext{color:var(--muted)}
.rl-who.ext::before{content:'';width:20px;height:20px;border-radius:50%;border:1px dashed var(--muted);box-sizing:border-box}
.rl-who.dim{color:var(--muted)}
.rl-who.dim .avatar{opacity:.55}
.tag-guess{display:inline-block;white-space:nowrap;font-size:11px;line-height:16px;font-weight:600;color:var(--warn);background:var(--warn-soft);border-radius:4px;padding:0 6px;margin-left:6px;vertical-align:1px}
.tag-dec{display:inline-block;white-space:nowrap;font-size:11px;line-height:16px;font-weight:600;color:var(--ok);background:var(--ok-soft);border-radius:4px;padding:0 6px;margin-left:6px;vertical-align:1px}
.rl-me{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start}
.rl-card{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:16px 18px}
.rl-card h2{font-size:16px;margin-bottom:2px;display:flex;gap:8px;align-items:baseline}
.rl-card h2 span{color:var(--muted);font-weight:500;font-size:13px}
.rl-card .sub{font-size:13px;color:var(--muted);margin-bottom:10px}
.rl-card ul{margin:0;padding:0;list-style:none}
.rl-card li{padding:7px 0;border-top:1px solid var(--line);font-size:14px;display:flex;flex-wrap:wrap;gap:2px 10px;align-items:baseline}
.rl-card li:first-child{border-top:0}
.rl-card li>span{flex:1 1 220px}
.rl-card li small{margin-left:auto;color:var(--muted);font-size:12px;text-align:right}
.rl-hero{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:16px;align-items:start;margin-bottom:16px}
.rl-hero .avatar{width:52px;height:52px;font-size:20px}
.rl-hero h2{font-size:22px}
.rl-hero ol{margin:10px 0 0;padding-left:20px;line-height:1.6;list-style:decimal}
.rl-card.rl-hero li{display:list-item;border:0;padding:1px 0}
.rl-legend{display:flex;gap:6px 18px;flex-wrap:wrap;font-size:13px;color:var(--muted);margin:-6px 0 18px}
.rl-legend b{color:var(--ink);font-weight:600}
@media(max-width:1180px){.rl-head{display:none}.rl-row{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.rl-row>div:first-child{grid-column:1/-1}.rl-row .cell .lb{display:block;width:100%;font-size:11px;color:var(--muted)}.rl-me{grid-template-columns:minmax(0,1fr)}}
@media(max-width:600px){.rl-team{grid-template-columns:minmax(0,1fr)}.rl-hero{grid-template-columns:auto minmax(0,1fr)}.rl-hero>div:last-child{grid-column:1/-1}}
`;
    document.head.appendChild(s);
  }

  const has = (code, letter) => (code || '').split('/').includes(letter);
  function externals(r) {
    const out = { A: [], R: [], C: [], I: [] };
    String(r.external || '').split(',').map((x) => x.trim()).filter(Boolean).forEach((x) => {
      const m = /^(.*)\s+([ARCI])$/.exec(x); if (m) out[m[2]].push(m[1]); else out.C.push(x);
    });
    return out;
  }

  /** Roles data for other modules (falls back to the v1 draft when the collections are empty). */
  window.HHOS_ROLES = {
    people() { const l = HHOS.store.list('roles_people'); return l.length ? l : PEOPLE; },
    raci() { const l = HHOS.store.list('roles_raci'); return l.length ? l : RACI; },
    signsOff(id) { return this.raci().filter((r) => has((r.codes || {})[id], 'A')); },
  };

  HHOS.register({
    id: 'roles', label: 'Roles & duties', group: 'Resources', order: 10, icon: 'roles',
    sample: { roles_people: PEOPLE, roles_raci: RACI },
    mount(el, ctx) {
      css();
      // One-time fix (Jack, 7 Dec): Gwangsu, not Jungwoo, is the legal responsible person for KPIS and NIMS.
      if (window.HHOS.isAdmin()) ['raci_26', 'raci_27'].forEach((rid) => { const r = ctx.store.get('roles_raci', rid); if (r && r.codes && r.codes.jwsong === 'A' && !r.kpisFix) ctx.store.put('roles_raci', Object.assign({}, r, { codes: Object.assign({}, r.codes, { gscho: 'A', jwsong: 'I' }), note: 'GC is the designated legal responsible person (decided 7 Dec)', basis: 'Decided', kpisFix: true }), { quiet: true }); });
      const { ui, store } = ctx; const e = ui.esc;
      const state = ctx.params.id ? { view: 'person', who: ctx.params.id, q: '', area: '' } : { view: 'area', who: '', q: '', area: '' };
      const draw = () => {
        const sp = store.list('roles_people'); const sr = store.list('roles_raci');
        const ppl = sp.length ? sp : PEOPLE; const rows = sr.length ? sr : RACI;
        const pById = (id) => ppl.find((p) => p.id === id) || { id, name: id };
        const first = (id) => (pById(id).name || id).split(' ')[0];
        const areas = Array.from(new Set(rows.map((r) => r.area)));
        const ac = (a) => `--ac:var(--cat-${(areas.indexOf(a) % 7) + 1})`;
        const guesses = rows.filter((r) => r.basis === 'Guess');
        const count = (id, L) => rows.filter((r) => has((r.codes || {})[id], L)).length;
        const q = state.q.toLowerCase();
        const match = (r) => (!q || [r.area, r.activity, r.note, r.external].concat(ppl.filter((p) => (r.codes || {})[p.id]).map((p) => p.name + ' ' + (p.korean || ''))).join(' ').toLowerCase().includes(q)) && (!state.area || r.area === state.area);

        const who = (id, dim) => `<span class="rl-who${dim ? ' dim' : ''}">${ui.avatar(id)}${e(first(id))}</span>`;
        const cell = (r, L, label) => {
          const ids = ppl.filter((p) => has((r.codes || {})[p.id], L)).map((p) => p.id);
          const ex = externals(r)[L];
          const html = ids.map((id) => who(id, L === 'I')).join('') + ex.map((x) => `<span class="rl-who ext">${e(x)}</span>`).join('');
          return `<div class="cell"><span class="lb">${label}</span>${html}</div>`;
        };
        const basisTag = (r) => (r.basis === 'Guess' ? '<span class="tag-guess" title="Not confirmed yet">Guess</span>' : r.basis === 'Decided' ? '<span class="tag-dec">Decided</span>' : '');
        const row = (r) => `<div class="rl-row"><div><div class="act">${e(r.activity)}${basisTag(r)}</div>${r.note ? `<div class="nt">${e(r.note)}</div>` : ''}</div>${COLS.map(([L, label]) => cell(r, L, label)).join('')}</div>`;
        const head = `<div class="rl-head"><span>Activity</span>${COLS.map(([, l, t]) => `<span title="${e(t)}">${l}</span>`).join('')}</div>`;
        const sections = (list) => {
          const by = areas.map((a) => [a, list.filter((r) => r.area === a)]).filter(([, l]) => l.length);
          return by.length ? by.map(([a, l]) => `<section class="rl-sec" style="${ac(a)}"><h2>${e(a)} <span>${l.length}</span></h2>${head}${l.map(row).join('')}</section>`).join('') : `<div class="empty">Nothing matches “${e(state.q)}”.</div>`;
        };

        const personView = (id) => {
          const p = pById(id);
          const listFor = (L) => rows.filter((r) => has((r.codes || {})[id], L));
          const block = (L, title, sub) => {
            const l = listFor(L);
            return `<div class="rl-card"><h2>${title} <span>${l.length}</span></h2><div class="sub">${sub}</div>${l.length ? `<ul>${l.map((r) => `<li><span>${e(r.activity)}${basisTag(r)}</span><small>${e(r.area)}</small></li>`).join('')}</ul>` : '<div class="muted small">None.</div>'}</div>`;
          };
          return `<div class="rl-card rl-hero">${ui.avatar(id, 'lg')}<div><h2>${e(p.name)} <span class="muted" style="font-weight:500">${e(p.korean || '')}</span></h2><div class="muted">${e(p.title_guess || '')}</div>
              ${(p.duties || []).length ? `<ol>${p.duties.map((d) => `<li>${e(d)}</li>`).join('')}</ol>` : ''}</div>
              <div>${/^active$/i.test(p.status || '') ? '<span class="pill ok">Active</span>' : `<span class="pill info">${e(p.status || '')}</span>`}</div></div>
            <div class="rl-me">${block('A', 'Signs off', 'The final yes. If it goes wrong, ' + e(first(id)) + ' answers for it.')}${block('R', 'Does the work', 'Day-to-day owner of getting it done.')}${block('C', 'Consulted', 'Ask ' + e(first(id)) + ' before deciding.')}${block('I', 'Kept informed', 'Tell ' + e(first(id)) + ' after it happens.')}</div>`;
        };

        const tab = (v, l) => `<button class="${state.view === v ? 'on' : ''}" data-view="${v}">${l}</button>`;
        el.innerHTML = `<div class="page-head"><div><h1>Roles & duties</h1><p>Who does each piece of work and who signs it off. Draft v1 from 7 Dec 2026${guesses.length ? `, with ${guesses.length} guesses for Gwangsu and Jungwoo to confirm` : ''}.</p></div></div>
          <div class="rl-team">${ppl.map((p) => `<button class="rl-p${state.view === 'person' && state.who === p.id ? ' on' : ''}" data-who="${e(p.id)}"><span class="nm">${ui.avatar(p.id, 'lg')}<span><b>${e(p.name)}</b><small>${e(p.korean ? p.korean + ' · ' : '')}${e(p.title_guess || '')}</small></span></span>
            <span class="ct">Signs off ${count(p.id, 'A')} · Does ${count(p.id, 'R')}${/^active$/i.test(p.status || '') ? '' : ' · <span style="color:var(--info)">' + e(p.status) + '</span>'}</span></button>`).join('')}</div>
          <div class="rl-bar"><div class="tabs">${tab('area', 'By area')}${tab('person', 'By person')}${tab('confirm', 'To confirm (' + guesses.length + ')')}</div>
            ${state.view !== 'person' ? `<input type="text" id="rq" placeholder="Who handles… try invoices, NIMS, delivery" value="${e(state.q)}" aria-label="Search activities">` : ''}
            ${state.view === 'confirm' && guesses.length ? '<button class="btn sm" id="copy">Copy list for review</button>' : ''}</div>
          ${state.view === 'area' ? `<div class="rl-legend">${COLS.map(([, l, t]) => `<span><b>${l}</b>: ${t}</span>`).join('')}<span><b>Dashed</b>: outside partner</span></div>
            <div class="rl-areas"><button class="${state.area ? '' : 'on'}" data-area="">All areas</button>${areas.map((a) => `<button class="${state.area === a ? 'on' : ''}" data-area="${e(a)}" style="${ac(a)}"><i></i>${e(a)}</button>`).join('')}</div>${sections(rows.filter(match))}` : ''}
          ${state.view === 'person' ? personView(state.who || (ppl.some((p) => p.id === ctx.me) ? ctx.me : ppl[0].id)) : ''}
          ${state.view === 'confirm' ? (guesses.length ? `<p class="muted small" style="margin:-4px 0 14px">These rows are best guesses from the strategy brief. Confirm or correct who signs off and who does the work, then mark them decided.</p>${sections(guesses.filter(match))}` : '<div class="empty">Every row is confirmed.</div>') : ''}`;

        el.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => { state.view = b.dataset.view; draw(); }));
        el.querySelectorAll('[data-who]').forEach((b) => (b.onclick = () => { state.view = 'person'; state.who = b.dataset.who; draw(); }));
        el.querySelectorAll('[data-area]').forEach((b) => (b.onclick = () => { state.area = b.dataset.area; draw(); }));
        const rq = el.querySelector('#rq');
        if (rq) rq.oninput = () => { state.q = rq.value; const pos = rq.selectionStart; draw(); const n = el.querySelector('#rq'); n.focus(); n.setSelectionRange(pos, pos); };
        const cp = el.querySelector('#copy');
        if (cp) cp.onclick = () => ui.copyText('Roles & duties: rows to confirm\n\n' + guesses.map((r) => {
          const names = (L) => ppl.filter((p) => has((r.codes || {})[p.id], L)).map((p) => first(p.id)).concat(externals(r)[L]).join(', ') || 'nobody';
          return `- ${r.area}: ${r.activity}\n  Signs off: ${names('A')}. Does the work: ${names('R')}. Consulted: ${names('C')}.${r.note ? '\n  Note: ' + r.note : ''}`;
        }).join('\n'));
      };
      return ui.live(el, ['roles_people', 'roles_raci', 'people'], draw);
    },
  });
})();
