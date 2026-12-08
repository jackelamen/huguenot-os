/* Huguenot OS · CRM module
   Accounts (clinics, suppliers, partners), contacts, two sales pipelines
   (existing-clinic conversion and new-clinic opening), activity log, referrals.
   Classic script. Registers with HHOS.register. Collections: crm_accounts, crm_contacts, crm_activities.
   Items marked GUESS are first-version assumptions to confirm with Jack. */
(function () {
  'use strict';

  // ---------- configuration (GUESS: stage names drafted from strategy brief Section 07) ----------
  const PIPELINES = {
    sales: {
      label: 'Existing clinics', ko: '기존 의원 전환', defaultOwner: 'gscho',
      stages: [
        { id: 'target', label: 'Target' },
        { id: 'contacted', label: 'Contacted' },
        { id: 'negotiating', label: 'Negotiating terms' },
        { id: 'trading', label: 'Trading', won: true },
        { id: 'growing', label: 'Growing', won: true },
        { id: 'lost', label: 'Lost', lost: true },
      ],
    },
    opening: {
      label: 'New clinic openings', ko: '신규 개원', defaultOwner: 'jwsong',
      stages: [
        { id: 'lead', label: 'Lead (info received)' },
        { id: 'contacted', label: 'Contacted' },
        { id: 'prep', label: 'Opening prep' },
        { id: 'proposal', label: 'Supply proposal' },
        { id: 'trading', label: 'Opened & trading', won: true },
        { id: 'lost', label: 'Lost', lost: true },
      ],
    },
    // GUESS (7 Dec 2026): CSO and marketing pipelines drafted from strategy brief Sections 03, 10, 12-13 and the Roles chart.
    // "lane" pipelines live in account.lanes[pipelineId] so one clinic can sit in wholesale, CSO and marketing at once.
    cso: {
      label: 'CSO partners', ko: 'CSO 계약', defaultOwner: 'gscho', lane: true,
      valueLabel: 'Expected monthly settlement (₩)',
      kpi: { won: 'Active contracts', wonVal: 'Monthly settlement (active)', openVal: 'Expected monthly (open)' },
      note: 'Pharma companies and CSO firms we promote for under contract. Commission settlement is kept apart from wholesale sales. Owner 조광수 (approves), settlement run by 이선경.',
      stages: [
        { id: 'prospect', label: 'Prospect' },
        { id: 'talks', label: 'In talks' },
        { id: 'terms', label: 'Contract & rates' },
        { id: 'signed', label: 'Signed', won: true },
        { id: 'active', label: 'Settling monthly', won: true },
        { id: 'ended', label: 'Ended', lost: true },
      ],
    },
    marketing: {
      label: 'Marketing clients', ko: '병원 마케팅', defaultOwner: 'cspark', lane: true,
      valueLabel: 'Monthly fee or project value (₩)',
      packages: ['Digital Basic', 'Digital Branding', 'Clinic Growth', 'Clinic Launch'],
      kpi: { won: 'Active clients', wonVal: 'Fees (active)', openVal: 'Proposal value (open)' },
      note: 'Huguenot Equity Partners clients. Never offered in exchange for a supply deal: keep it separate from wholesale terms. Day to day 박창수, accountable 송정우.',
      stages: [
        { id: 'lead', label: 'Lead' },
        { id: 'checkup', label: 'Digital check-up' },
        { id: 'proposal', label: 'Proposal' },
        { id: 'contracted', label: 'Contracted', won: true },
        { id: 'delivery', label: 'In delivery', won: true },
        { id: 'ended', label: 'Ended', lost: true },
      ],
    },
  };
  const PRIMARY_PIPES = Object.entries(PIPELINES).filter(([, v]) => !v.lane);
  const TYPES = [
    ['clinic', 'Clinic (의원)'], ['pharmacy', 'Pharmacy (약국)'], ['supplier', 'Pharma supplier (제약사/매입처)'],
    ['wholesaler', 'Wholesaler (도매)'], ['warehouse', 'Warehouse / 3PL (창고)'], ['logistics', 'Delivery (배송)'],
    ['cso', 'CSO'], ['partner', 'Partner'], ['other', 'Other'],
  ];
  const ACT_TYPES = [['call', 'Call'], ['visit', 'Visit'], ['meeting', 'Meeting'], ['email', 'Email'], ['note', 'Note'], ['order', 'Order'], ['stage', 'Stage change']];
  const ACT_ICON = { call: '☎', visit: '⌂', meeting: '◎', email: '✉', note: '✎', order: '▣', stage: '→' };

  // ---------- local helpers ----------
  let ui, store, people;
  const esc = (s) => (ui && ui.esc ? ui.esc(s) : String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const krw = (n) => (n == null || n === '' || isNaN(n) ? '' : ui && ui.krw ? ui.krw(Number(n)) : '₩' + Math.round(n).toLocaleString('ko-KR'));
  const today = () => new Date().toISOString().slice(0, 10);
  const num = (v) => { if (v == null || v === '') return null; const n = Number(String(v).replace(/[₩,\s]/g, '')); return isNaN(n) ? null : n; };
  const personName = (id) => { const p = people.find((x) => x.id === id); return p ? (p.ko || p.name) : id || ''; };
  const tr = (en, k) => (window.HHOS_I18N && window.HHOS_I18N.lang === 'ko' && k != null ? k : en);
  const typeLabel = (t) => (TYPES.find((x) => x[0] === t) || [t, t])[1];
  const stageOf = (a) => { const p = PIPELINES[a.pipeline]; return p && p.stages.find((s) => s.id === a.stage); };
  // An account's place in one pipeline: {stage, st, owner, value, pkg} or null.
  function entry(a, pid) {
    const P = PIPELINES[pid]; if (!P || !a) return null;
    if (P.lane) {
      const l = a.lanes && a.lanes[pid]; if (!l) return null;
      return { stage: l.stage, st: P.stages.find((x) => x.id === l.stage), owner: l.owner || '', value: num(l.value), pkg: l.pkg || '' };
    }
    if (a.pipeline !== pid) return null;
    const st = stageOf(a);
    return { stage: a.stage, st, owner: a.owner || '', value: num(st && st.won ? a.actualMonthly : a.expMonthly), pkg: '' };
  }
  const memberships = (a) => Object.keys(PIPELINES).map((pid) => [pid, entry(a, pid)]).filter((x) => x[1]);
  const accName = (a) => (a ? a.name + (a.nameEn ? ` · ${a.nameEn}` : '') : '');

  function injectCSS() {
    if (document.getElementById('crm-css')) return;
    const s = document.createElement('style'); s.id = 'crm-css';
    s.textContent = `
.crm{display:flex;flex-direction:column;gap:20px;min-height:100%}
.crm-top{display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap}
.crm-title{margin-right:auto;flex:1 1 380px}
.crm-top h2{margin:0;font:700 32px/1.12 var(--display);letter-spacing:-.022em}
.crm-title p{margin:8px 0 0;color:var(--muted);font-size:14.5px}
.crm-top .crm-q{width:auto;flex:0 1 240px;min-width:170px}
@media(max-width:600px){.crm-top .crm-q{flex:1 1 100%;order:3}.figs .crm-goal{grid-column:1/-1}}
.crm-tabs{display:flex;gap:2px;border-bottom:1px solid var(--line);flex-wrap:wrap}
.crm-tabs button{background:none;border:0;padding:9px 14px;cursor:pointer;color:var(--muted);font:inherit;font-weight:600;border-bottom:2px solid transparent;margin-bottom:-1px;min-height:42px}
.crm-tabs button:hover{color:var(--ink)}
.crm-tabs button.on{color:var(--ink);border-bottom-color:var(--accent)}
.crm-tabs button em{font-style:normal;font-size:11.5px;color:var(--muted);background:var(--panel2);border-radius:999px;padding:1px 7px;margin-left:4px;font-weight:600}
.crm-bar{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:16px}
.crm-own{display:inline-flex;gap:4px;align-items:center;margin-left:auto}
.crm-own button{border:0;background:none;border-radius:999px;padding:3px;cursor:pointer;font:inherit;font-size:13px;font-weight:600;color:var(--muted);min-height:32px;display:inline-grid;place-items:center}
.crm-own button:first-child{padding:4px 12px}
.crm-own button.on{background:var(--panel);box-shadow:0 0 0 2px var(--accent)}
.crm-own button .avatar{width:26px;height:26px}
.crm-figs{margin-bottom:16px}
.crm-figs .fig-n{font-size:26px}
.crm-goal{display:flex!important;flex-direction:column;justify-content:center;text-decoration:none;background:linear-gradient(135deg,var(--accent-soft),transparent 70%)}
.crm-goal b{font-size:13.5px;line-height:1.3;font-weight:650}
.crm-gp{display:flex;gap:8px;align-items:center;font-size:12px;color:var(--muted);margin-top:6px;font-variant-numeric:tabular-nums}
.crm-gp .bar{flex:1;height:5px}
.crm-due{display:flex;gap:8px;align-items:stretch;overflow-x:auto;padding:2px 2px 10px;margin-bottom:6px}
.crm-due-h{font-size:11px;letter-spacing:.07em;text-transform:uppercase;color:var(--muted);font-weight:650;align-self:center;white-space:nowrap;padding-right:4px}
.crm-due-h em{font-style:normal;color:var(--ink)}
.crm-due button{display:flex;gap:9px;align-items:center;text-align:left;border:1px solid var(--line);background:var(--panel);border-radius:10px;padding:7px 12px 7px 8px;cursor:pointer;font:inherit;min-width:200px;max-width:280px;box-shadow:var(--lift);border-left:3px solid var(--warn)}
.crm-due button.late{border-left-color:var(--bad)}
.crm-due button:hover{border-color:var(--line-2)}
.crm-due button b{display:block;font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.crm-due button small{display:block;font-size:11.5px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.crm-due button.late small{color:var(--bad)}
.crm-kpis{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--lift)}
.crm-kpi{padding:16px 20px;border-left:1px solid var(--line);display:flex;flex-direction:column;gap:2px}
.crm-kpi:first-child{border-left:0}
.crm-kpi b{display:block;font:700 26px/1.15 var(--display);font-variant-numeric:tabular-nums}
.crm-kpi span{color:var(--muted);font-size:12px}
@media(max-width:900px){.crm-kpis{grid-auto-flow:row;grid-template-columns:1fr 1fr}.crm-kpi{border-left:0;border-top:1px solid var(--line)}.crm-own{margin-left:0}}
.crm-board{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(232px,1fr);gap:12px;overflow-x:auto;padding-bottom:10px}
.crm-col{background:color-mix(in srgb,var(--ink) 4%,transparent);border-radius:var(--radius);padding:10px;min-height:200px;display:flex;flex-direction:column;gap:8px}
.crm-col.won{background:color-mix(in srgb,var(--ok) 7%,transparent)}
.crm-col.lost{opacity:.7}
.crm-col.drop{outline:2px dashed var(--sky);outline-offset:-2px}
.crm-col h4{margin:4px 6px 4px;font-size:12px;font-weight:650;letter-spacing:.05em;text-transform:uppercase;color:var(--muted);display:flex;justify-content:space-between;gap:8px}
.crm-col h4 em{font-style:normal;color:var(--ink);margin-left:4px}
.crm-card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px;cursor:grab;display:flex;flex-direction:column;gap:8px;font-size:13px;box-shadow:var(--lift)}
.crm-card:hover{border-color:var(--line-2);box-shadow:var(--shadow)}
.crm-card.drag{opacity:.5}
.crm-card .hd2{display:flex;gap:8px;align-items:flex-start;justify-content:space-between}
.crm-card .nm{font-weight:650;font-size:14px;line-height:1.3}
.crm-card .en{font-size:12px;color:var(--muted);margin-top:1px}
.crm-card .meta{color:var(--muted);font-size:12px;display:flex;gap:4px 8px;flex-wrap:wrap;align-items:center}
.crm-card .nx{display:flex;gap:7px;align-items:baseline;font-size:12.5px;padding-top:8px;border-top:1px solid var(--line)}
.crm-card .nx i{width:7px;height:7px;border-radius:50%;background:var(--sky);flex:none;transform:translateY(-1px)}
.crm-card .nx span{flex:1;min-width:0}
.crm-card .nx time{color:var(--muted);font-size:11.5px;font-variant-numeric:tabular-nums}
.crm-card .nx.late i{background:var(--bad)}.crm-card .nx.late time{color:var(--bad);font-weight:650}
.crm-card .nx.done{color:var(--muted)}.crm-card .nx.done i{background:var(--ok)}
.crm-card .nx.none{color:var(--muted)}.crm-card .nx.none i{background:none;box-shadow:inset 0 0 0 1.5px var(--warn)}
.crm-form{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.crm-form .full{grid-column:1/-1}
.crm-form .field{display:flex;flex-direction:column;gap:4px}
.crm-form label{font-size:12px;color:var(--muted)}
.crm-form input,.crm-form select,.crm-form textarea,.crm-mini input,.crm-mini select,.crm-mini textarea{font:inherit;padding:7px 9px;border:1px solid var(--line);border-radius:6px;background:var(--panel);color:var(--ink);width:100%;box-sizing:border-box}
.crm-form textarea,.crm-mini textarea{min-height:64px;resize:vertical}
.crm-sect{display:flex;flex-direction:column;gap:8px}
.crm-sect h3{margin:0;font-size:15px;display:flex;justify-content:space-between;align-items:center}
.crm-note{font-size:12px;color:var(--muted)}
.crm-modal-bg{position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:90;display:grid;place-items:center;padding:16px}
.crm-modal{background:var(--panel);color:var(--ink);border-radius:var(--radius);border:1px solid var(--line);width:min(640px,100%);max-height:90vh;overflow:auto;padding:18px;display:flex;flex-direction:column;gap:14px}
.crm-modal h3{margin:0}
.crm-modal .acts{display:flex;justify-content:flex-end;gap:8px}
.crm-chip{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--line);background:var(--panel);border-radius:999px;padding:0 12px;min-height:34px;font:inherit;font-size:13px;font-weight:600;color:var(--muted);cursor:pointer}
.crm-chip i{width:8px;height:8px;border-radius:50%;box-shadow:inset 0 0 0 1.5px var(--warn)}
.crm-chip em{font-style:normal;color:var(--ink)}
.crm-chip.on{border-color:var(--warn);color:var(--ink);background:var(--warn-soft)}
.crm-mono{--tc:#6b7a83;width:38px;height:38px;border-radius:11px;flex:none;display:inline-grid;place-items:center;font-weight:700;font-size:16px;color:var(--tc);background:color-mix(in srgb,var(--tc) 13%,var(--panel));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--tc) 22%,transparent)}
.crm-mono.sm{width:22px;height:22px;border-radius:7px;font-size:11px}
.crm-mono.lg{width:64px;height:64px;border-radius:18px;font-size:28px}
.crm-st{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;line-height:1.25;white-space:nowrap}
.crm-st i{width:8px;height:8px;border-radius:50%;background:var(--sky);flex:none}
.crm-st.won i{background:var(--ok)}.crm-st.lost i{background:var(--muted);opacity:.5}
.crm-st .crm-st-p{color:var(--muted)}
.crm-st b{font-weight:650}
.crm-st.won b{color:var(--ok)}.crm-st.lost b{color:var(--muted);font-weight:500}
.crm-list{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--lift);overflow:hidden}
.crm-lh,.crm-lr{display:grid;grid-template-columns:minmax(220px,2.1fr) minmax(190px,1.7fr) minmax(110px,.8fr) minmax(170px,1.5fr) 44px;gap:16px;align-items:center;padding:0 20px}
.crm-lh{font-size:11px;letter-spacing:.07em;text-transform:uppercase;color:var(--muted);font-weight:650;min-height:40px;border-bottom:1px solid var(--line);background:var(--panel2)}
.crm-lh span:nth-child(3){text-align:right}
.crm-lr{width:100%;border:0;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer;min-height:68px;padding-top:10px;padding-bottom:10px;border-bottom:1px solid var(--line);transition:background .12s}
.crm-lr:last-child{border-bottom:0}
.crm-lr:hover{background:color-mix(in srgb,var(--sky) 5%,var(--panel))}
.crm-lr:focus-visible{outline:2px solid var(--sky);outline-offset:-2px}
.crm-who{display:flex;gap:12px;align-items:center;min-width:0}
.crm-who>span{min-width:0;display:flex;flex-direction:column}
.crm-who b{font-weight:650;font-size:14.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.crm-who small{font-size:12px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:2px}
.crm-sts{display:flex;flex-direction:column;gap:5px;min-width:0}
.crm-amt{text-align:right;font-weight:650;font-variant-numeric:tabular-nums;display:flex;flex-direction:column;align-items:flex-end}
.crm-amt small{font-size:11px;color:var(--muted);font-weight:500}
.crm-ow{display:flex;justify-content:flex-end}
.crm-nx{display:flex;gap:8px;align-items:baseline;font-size:13px;min-width:0}
.crm-nx i{width:7px;height:7px;border-radius:50%;background:var(--sky);flex:none;transform:translateY(-1px)}
.crm-nx .t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.crm-nx time{color:var(--muted);font-size:12px;white-space:nowrap;font-variant-numeric:tabular-nums}
.crm-nx.late i{background:var(--bad)}.crm-nx.late time{color:var(--bad);font-weight:650}
.crm-nx.none{color:var(--muted)}.crm-nx.none i{background:none;box-shadow:inset 0 0 0 1.5px var(--warn)}
.crm-foot{display:flex;gap:8px;align-items:center;margin-top:12px}
.crm-foot .crm-note{margin-right:auto}
.crm-empty{padding:36px 20px;text-align:center;color:var(--muted);font-size:14px}
.crm-empty.sm{padding:14px 0;text-align:left;font-size:13px}
@media(max-width:1100px){.crm-lh,.crm-lr{grid-template-columns:minmax(200px,2fr) minmax(170px,1.6fr) minmax(160px,1.5fr) 40px}.crm-lh span:nth-child(3),.crm-lr .crm-amt{display:none}}
@media(max-width:700px){.crm-lh{display:none}.crm-lr{grid-template-columns:1fr auto;gap:8px 12px;padding:14px 16px}.crm-lr .crm-who{grid-column:1}.crm-lr .crm-ow{grid-column:2;grid-row:1}.crm-lr .crm-sts,.crm-lr>span:nth-child(4){grid-column:1/-1;padding-left:50px}}
.crm-people{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:14px}
.crm-pc{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--lift);padding:16px;display:flex;flex-direction:column;gap:12px;cursor:pointer;transition:border-color .12s,box-shadow .12s}
.crm-pc:hover{border-color:var(--line-2);box-shadow:var(--shadow)}
.crm-pc-h{display:flex;gap:12px;align-items:center}
.crm-pc-h>span:last-child{display:flex;flex-direction:column;min-width:0}
.crm-pc-h b{font-size:15px;font-weight:650}
.crm-pc-h small{font-size:12.5px;color:var(--muted)}
.crm-face{--tc:#6b7a83;width:42px;height:42px;border-radius:50%;flex:none;display:inline-grid;place-items:center;font-weight:700;font-size:16px;color:#fff;background:var(--tc)}
.crm-face.sm{width:30px;height:30px;font-size:12.5px}
.crm-pc-acc{display:flex;gap:8px;align-items:center;font-size:13px;font-weight:600;color:var(--ink);text-decoration:none;padding:6px 8px;margin:0 -8px;border-radius:8px}
.crm-pc-acc:hover{background:var(--panel2)}
.crm-pc-acc span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.crm-pc-f{display:flex;gap:6px;align-items:center;border-top:1px solid var(--line);padding-top:10px;font-size:12.5px}
.crm-ic{display:inline-flex;gap:6px;align-items:center;min-height:30px;min-width:30px;justify-content:center;padding:0 8px;border-radius:8px;border:1px solid var(--line);color:var(--ink);text-decoration:none;font-size:12.5px;font-variant-numeric:tabular-nums}
.crm-ic:hover{border-color:var(--sky);color:var(--sky)}
.crm-pc-last{margin-left:auto;color:var(--muted);font-size:12px;white-space:nowrap}
.crm-feed{padding:6px 22px 18px}
.crm-feed.in{padding:0}
.crm-day{font-size:11px;letter-spacing:.07em;text-transform:uppercase;color:var(--muted);font-weight:650;padding:16px 0 6px}
.crm-ev{display:grid;grid-template-columns:32px 1fr;gap:12px;padding:8px 0;position:relative}
.crm-ev:not(:last-child)::before{content:'';position:absolute;left:15.5px;top:40px;bottom:-8px;width:1px;background:var(--line)}
.crm-evi{--ac:#6b7a83;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;font-size:14px;color:var(--ac);background:color-mix(in srgb,var(--ac) 13%,var(--panel));box-shadow:0 0 0 3px var(--panel)}
.crm-evb{min-width:0;padding-top:2px}
.crm-evt{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap;font-size:13px}
.crm-evt a{font-weight:650;color:var(--ink);cursor:pointer}
.crm-evt a:hover{color:var(--sky)}
.crm-evk{font-size:11.5px;font-weight:650;color:var(--muted);text-transform:uppercase;letter-spacing:.05em}
.crm-evx{font-size:14px;line-height:1.5;white-space:pre-wrap;margin-top:2px}
.crm-evm{display:flex;gap:6px;align-items:center;font-size:12px;color:var(--muted);margin-top:6px}
.crm-evm .avatar{width:20px;height:20px;font-size:9.5px}
.crm-evm a{margin-left:auto;cursor:pointer;color:var(--muted);opacity:0;transition:opacity .12s}
.crm-ev:hover .crm-evm a{opacity:1}.crm-evm a:hover{color:var(--bad)}
.crm-hero{padding:22px 26px;display:flex;flex-direction:column;gap:20px;position:relative;overflow:hidden}
.crm-hero::before{content:'';position:absolute;inset:0 0 auto 0;height:4px;background:var(--accent)}
.crm-hero-top{display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap}
.crm-hero-id{flex:1 1 300px;min-width:0}
.crm-back{display:inline-flex;align-items:center;gap:4px;font-size:12.5px;color:var(--muted);cursor:pointer;font-weight:600;margin-bottom:4px}
.crm-back:hover{color:var(--ink)}
.crm-hero h2{margin:0;font:700 28px/1.15 var(--display);letter-spacing:-.02em}
.crm-hero-sub{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:6px;color:var(--muted);font-size:13.5px}
.crm-hero-act{display:flex;gap:8px;align-items:center}
.crm-hero-own{display:flex;gap:10px;align-items:center;padding-right:14px;margin-right:6px;border-right:1px solid var(--line)}
.crm-hero-own>span{display:flex;flex-direction:column}
.crm-hero-own small{font-size:11px;color:var(--muted)}
.crm-hero-own b{font-size:14px;font-weight:650}
.crm-del{color:var(--muted)}.crm-del:hover{color:var(--bad)}
.crm-steps-h{display:flex;justify-content:space-between;align-items:center;font-size:11px;letter-spacing:.07em;text-transform:uppercase;color:var(--muted);font-weight:650;margin-bottom:8px}
.crm-steps-h a{text-transform:none;letter-spacing:0;font-size:12px;cursor:pointer;color:var(--muted);font-weight:600}
.crm-steps-h a:hover{color:var(--bad)}
.crm-steps{display:flex;gap:4px}
.crm-steps button{flex:1;min-width:0;border:0;background:var(--panel2);color:var(--muted);font:inherit;font-size:12.5px;font-weight:600;min-height:38px;padding:0 14px 0 20px;cursor:pointer;clip-path:polygon(0 0,calc(100% - 10px) 0,100% 50%,calc(100% - 10px) 100%,0 100%,10px 50%);transition:background .12s}
.crm-steps button:first-child{clip-path:polygon(0 0,calc(100% - 10px) 0,100% 50%,calc(100% - 10px) 100%,0 100%);border-radius:10px 0 0 10px;padding-left:14px}
.crm-steps button:last-child{clip-path:polygon(0 0,100% 0,100% 100%,0 100%,10px 50%);border-radius:0 10px 10px 0}
.crm-steps button span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.crm-steps button:hover:not(:disabled){background:color-mix(in srgb,var(--sky) 14%,var(--panel2));color:var(--ink)}
.crm-steps button.past{background:color-mix(in srgb,var(--sky) 18%,var(--panel));color:var(--sky)}
.crm-steps button.now{background:var(--accent);color:#fff}
.crm-steps button.now.won{background:var(--ok)}
.crm-steps button:disabled{cursor:default}
.crm-steps.is-lost button{opacity:.45}
:root[data-theme='dark'] .crm-steps button.past{color:var(--ink)}
.crm-hero-lanes{display:flex;gap:16px;flex-wrap:wrap;padding-top:14px;border-top:1px solid var(--line)}
.crm-rec{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(300px,1fr);gap:18px;align-items:start}
@media (max-width:1000px){.crm-rec{grid-template-columns:1fr}}
.crm-col2{display:flex;flex-direction:column;gap:18px;min-width:0}
.crm-card-h{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px}
.crm-card-h h3{margin:0;font-size:15.5px;font-weight:700}
.crm-card-h h3 em{font-style:normal;color:var(--muted);font-weight:600;margin-left:4px}
.crm-next{border-left:4px solid var(--sky)}
.crm-next.late{border-left-color:var(--bad)}.crm-next.none{border-left-color:var(--warn)}
.crm-next-f{display:grid;grid-template-columns:1fr 160px auto;gap:8px}
.crm-next-f input{font:inherit;padding:9px 12px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--panel);color:var(--ink);min-height:40px}
.crm-next-s{font-size:13px;color:var(--muted);margin-top:10px}
.crm-next-s a{color:var(--sky);cursor:pointer;font-weight:600}
@media(max-width:600px){.crm-next-f{grid-template-columns:1fr 1fr}.crm-next-f input[data-na]{grid-column:1/-1}}
.crm-log{display:flex;flex-direction:column;gap:8px;padding:12px;background:var(--panel2);border-radius:12px;margin-bottom:6px}
.crm-kind{flex-wrap:wrap;align-self:flex-start}
.crm-kind label{position:relative}
.crm-kind input{position:absolute;opacity:0;pointer-events:none}
.crm-kind span{display:inline-flex;align-items:center;gap:5px;padding:0 11px;min-height:30px;border-radius:8px;font-size:12.5px;font-weight:600;color:var(--muted);cursor:pointer}
.crm-kind input:checked+span{background:var(--panel);color:var(--ink);box-shadow:var(--lift)}
.crm-kind input:focus-visible+span{outline:2px solid var(--sky)}
.crm-log textarea,.crm-log select,.crm-log input[type=date]{font:inherit;padding:8px 10px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--panel);color:var(--ink);width:100%;box-sizing:border-box;min-height:38px}
.crm-log textarea{min-height:64px;resize:vertical}
.crm-log-f{display:grid;grid-template-columns:1.2fr 150px 1.2fr auto;gap:8px}
@media(max-width:600px){.crm-log-f{grid-template-columns:1fr 1fr}}
.crm-side .crm-empty.sm{padding:4px 0}
.crm-prow{display:flex;gap:10px;align-items:center;padding:8px;margin:0 -8px;border-radius:10px;cursor:pointer}
.crm-prow:hover{background:var(--panel2)}
.crm-prow-n{flex:1;min-width:0;display:flex;flex-direction:column}
.crm-prow-n b{font-size:14px;font-weight:650}
.crm-prow-n small{font-size:12px;color:var(--muted)}
.crm-dl{display:grid;grid-template-columns:1fr 1fr;gap:14px 16px;margin:0}
.crm-dl>div{min-width:0}
.crm-dl .full{grid-column:1/-1}
.crm-dl dt{font-size:11.5px;color:var(--muted);font-weight:600;margin-bottom:3px}
.crm-dl dd{margin:0;font-size:13.5px;overflow-wrap:anywhere}
.crm-dl dd a{color:var(--sky);cursor:pointer;font-weight:600}
.crm-notes{white-space:pre-wrap;line-height:1.55;background:var(--panel2);padding:10px 12px;border-radius:10px}
.crm-lanes form{border-top:1px solid var(--line);padding-top:12px;margin-top:12px}
.crm-addp{width:auto;font:inherit;font-size:13px;padding:5px 8px;border:1px solid var(--line);border-radius:8px;background:var(--panel);color:var(--ink)}
.crm-lane{display:flex;flex-direction:column;gap:12px;padding-top:14px;margin-top:4px;border-top:1px solid var(--line)}
.crm-lane:first-of-type{border-top:0;padding-top:0}
.crm-lane-h{display:flex;gap:8px;align-items:center}
.crm-lane-h b{flex:1;font-size:14px}
.crm-lane .crm-steps button{font-size:11.5px;min-height:32px;padding:0 10px 0 16px}
.crm-lane-f{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.crm-lane-f label{display:flex;flex-direction:column;gap:4px;font-size:11.5px;color:var(--muted);font-weight:600}
.crm-lane-f .full{grid-column:1/-1}
.crm-lane-f select,.crm-lane-f input{font:inherit;font-size:13.5px;font-weight:400;padding:7px 9px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--panel);color:var(--ink);min-height:36px;width:100%;box-sizing:border-box}
.crm-lane-a{display:flex;gap:12px;align-items:center}
.crm-lane-a a{font-size:12.5px;color:var(--muted);cursor:pointer}.crm-lane-a a:hover{color:var(--bad)}
.crm-tree{font-size:13px;display:flex;flex-direction:column;gap:4px}
.crm-tree a{color:var(--accent);cursor:pointer;text-decoration:underline}
`;
    document.head.appendChild(s);
  }

  function modal(title, bodyHTML, onSave, { saveLabel = 'Save', extra } = {}) {
    const bg = document.createElement('div'); bg.className = 'crm-modal-bg';
    bg.innerHTML = `<form class="crm-modal"><h3>${esc(title)}</h3><div class="crm-form">${bodyHTML}</div>
      <div class="acts">${extra ? '<button type="button" class="btn ghost" data-x style="margin-right:auto">' + esc(extra.label) + '</button>' : ''}<button type="button" class="btn ghost" data-c>Cancel</button><button class="btn primary">${esc(saveLabel)}</button></div></form>`;
    const close = () => { bg.remove(); document.removeEventListener('keydown', k); };
    const k = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', k);
    bg.querySelector('[data-c]').onclick = close;
    bg.addEventListener('mousedown', (e) => { if (e.target === bg) close(); });
    if (extra) bg.querySelector('[data-x]').onclick = () => { if (extra.onClick() !== false) close(); };
    bg.querySelector('form').onsubmit = (e) => { e.preventDefault(); if (onSave(new FormData(e.target), e.target) !== false) close(); };
    document.body.appendChild(bg);
    const f = bg.querySelector('input,select,textarea'); f && f.focus();
  }
  const opt = (pairs, val) => pairs.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(val ?? '') ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const peopleOpts = (val, blank = true) => (blank ? '<option value="">–</option>' : '') + opt(people.map((p) => [p.id, (p.ko ? p.ko + ' · ' : '') + p.name]), val);
  const fld = (label, name, val, type = 'text', cls = '') => `<div class="field ${cls}"><label>${esc(label)}</label><input name="${name}" type="${type}" value="${esc(val ?? '')}"></div>`;


  const CRM_QUESTIONS = [
    { id: 'stages', ko: '파이프라인 단계가 실제 영업 방식과 맞나요? 바꾸거나 추가할 단계가 있나요?', en: 'Do the pipeline stages match how you sell? Existing clinics: Target, Contacted, Negotiating terms, Trading, Growing, Lost. New openings: Lead, Contacted, Opening prep, Supply proposal, Opened & trading, Lost.' },
    { id: 'lanes', ko: 'CSO 계약과 병원 마케팅 파이프라인 단계가 맞나요? CSO: 잠재 → 협의 중 → 계약·수수료율 → 체결 → 월 정산 중 → 종료. 마케팅: 리드 → 디지털 진단 → 제안 → 계약 → 진행 중 → 종료. 담당자(CSO 조광수, 마케팅 박창수)도 맞나요?', en: 'Are the CSO and marketing pipeline stages and owners right? CSO: Prospect, In talks, Contract & rates, Signed, Settling monthly, Ended (owner 조광수). Marketing: Lead, Digital check-up, Proposal, Contracted, In delivery, Ended (owner 박창수, accountable 송정우).' },
    { id: 'fields', ko: '거래처마다 추가로 기록해야 할 정보가 있나요? (예: 처방 규모, 주요 품목, 경쟁 도매상, 원내조제 여부)', en: 'Is there other information to record per clinic? (e.g. volume, main products, current wholesaler, in-clinic dispensing)' },
    { id: 'revenue', ko: '각 거래처의 예상 월매출과 실제 월매출을 거래처 화면에 입력해 주실 수 있나요? 누가 업데이트하나요?', en: 'Can expected and actual monthly revenue be entered on each account, and who keeps it updated?' },
  ];

  // ---------- review questions for 광수 / 정우 (answers saved in the OS) ----------
  function reviewCard(coll, title, qs) {
    const doc = store.get(coll, 'review') || { id: 'review', answers: {} };
    const open = qs.filter((q) => !String((doc.answers || {})[q.id] || '').trim()).length;
    const el = document.createElement('details'); el.className = 'card'; el.open = false; el.style.marginBottom = '14px';
    el.innerHTML = `<summary style="cursor:pointer;font-weight:600">${esc(title)} ${open ? `<span class="pill warn">${esc(tr(open + ' unanswered', open + '개 미답변'))}</span>` : `<span class="pill ok">${esc(tr('Answered', '답변 완료'))}</span>`}</summary>
      <p style="font-size:12px;color:var(--muted);margin:8px 0 0">${esc(tr('The first version uses guesses. Answer below and we will update it.', '첫 버전은 추정값으로 설정되어 있습니다. 아래에 답을 남겨 주시면 반영하겠습니다.'))}</p>
      ${qs.map((q) => `<div style="margin-top:12px;display:flex;flex-direction:column;gap:4px"><div style="font-size:14px"><b>${esc(tr(q.en, q.ko))}</b></div>
        <textarea data-q="${esc(q.id)}" style="font:inherit;padding:7px 9px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink);min-height:54px;resize:vertical">${esc((doc.answers || {})[q.id] || '')}</textarea></div>`).join('')}
      <div class="row" style="margin-top:10px;align-items:center"><select data-by style="font:inherit;padding:6px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink);width:auto"><option value="">${esc(tr('Answered by', '답변자'))}</option>${people.map((p) => `<option value="${esc(p.id)}"${p.id === doc.by ? ' selected' : ''}>${esc(p.ko || p.name)}</option>`).join('')}</select>
        <button class="btn" data-save>${esc(tr('Save answers', '답변 저장'))}</button>${doc.updatedAt ? `<span style="font-size:12px;color:var(--muted)">${esc(tr('Last saved', '마지막 저장'))} ${esc(String(doc.updatedAt).slice(0, 10))}</span>` : ''}</div>`;
    el.querySelector('[data-save]').onclick = () => {
      doc.answers = Object.assign({}, doc.answers); el.querySelectorAll('[data-q]').forEach((t) => (doc.answers[t.dataset.q] = t.value.trim()));
      doc.by = el.querySelector('[data-by]').value; store.put(coll, doc); ui.toast && ui.toast(tr('Answers saved', '답변을 저장했습니다'));
    };
    return el;
  }

  // ---------- data ----------
  const L = {
    accounts: () => store.list('crm_accounts'),
    contacts: () => store.list('crm_contacts'),
    acts: () => store.list('crm_activities'),
  };
  function logActivity(a) {
    return store.put('crm_activities', Object.assign({ date: today(), by: '', type: 'note', text: '' }, a));
  }

  // ---------- module ----------
  function mount(el, ctx) {
    ui = ctx.ui || {}; store = ctx.store; people = ctx.people || [];
    injectCSS();
    const state = { tab: 'pipeline', pipeline: 'sales', q: '', type: '', owner: '', record: null };
    const root = document.createElement('div'); root.className = 'crm'; el.appendChild(root);

    // deep link: ctx.params?.id or hash like #crm/<id>
    const initId = (ctx.params && ctx.params.id) || (location.hash.match(/^#crm\/([\w-]+)/) || [])[1];
    if (initId && store.get('crm_accounts', initId)) { state.record = initId; state.tab = 'record'; }

    const render = () => {
      root.innerHTML = '';
      const top = document.createElement('div'); top.className = 'crm-top';
      top.innerHTML = `<div class="crm-title"><h2>CRM</h2><p>${esc(tr('Every clinic, partner and client in one place. Each account carries one next action, and that action is a task on someone’s list.', '모든 의원, 파트너, 고객을 한곳에서 관리합니다. 거래처마다 다음 할 일이 하나 있고, 그 일은 담당자의 작업 목록에 들어갑니다.'))}</p></div><input class="crm-q" type="search" placeholder="Search accounts, contacts…" value="${esc(state.q)}">
        <button class="btn" data-a="contact">${ui.icon ? ui.icon('plus', 16) : '+'} Contact</button><button class="btn primary" data-a="account">${ui.icon ? ui.icon('plus', 16) : '+'} Account</button>`;
      root.appendChild(top);
      const qi = top.querySelector('.crm-q');
      qi.oninput = () => { state.q = qi.value; if (state.tab === 'record' || state.tab === 'pipeline') state.tab = 'accounts'; renderBody(); };
      top.querySelector('[data-a=account]').onclick = () => editAccount(null);
      top.querySelector('[data-a=contact]').onclick = () => editContact(null, state.record);

      const tabs = document.createElement('div'); tabs.className = 'crm-tabs';
      [['pipeline', tr('Pipeline', '파이프라인')], ['accounts', tr('Accounts', '거래처'), L.accounts().length], ['contacts', tr('Contacts', '담당자'), L.contacts().length], ['activity', tr('Activity', '활동')]].forEach(([id, l, n]) => {
        const b = document.createElement('button'); b.innerHTML = esc(l) + (n ? ` <em>${n}</em>` : ''); if (state.tab === id || (state.tab === 'record' && id === 'accounts')) b.className = 'on';
        b.onclick = () => { state.tab = id; state.record = null; render(); }; tabs.appendChild(b);
      });
      root.appendChild(tabs);
      const body = document.createElement('div'); body.className = 'crm-body'; root.appendChild(body);
      renderBody();
    };
    const renderBody = () => {
      const body = root.querySelector('.crm-body'); if (!body) return; body.innerHTML = '';
      root.querySelectorAll('.crm-tabs button').forEach((b, i) => b.classList.toggle('on', ['pipeline', 'accounts', 'contacts', 'activity'][i] === (state.tab === 'record' ? 'accounts' : state.tab)));
      if (state.tab === 'pipeline') viewPipeline(body);
      else if (state.tab === 'accounts') viewAccounts(body);
      else if (state.tab === 'contacts') viewContacts(body);
      else if (state.tab === 'activity') viewActivity(body);
      else if (state.tab === 'record') viewRecord(body, state.record);
    };
    const openRecord = (id) => { state.tab = 'record'; state.record = id; render(); };

    // ----- Pipeline -----
    function viewPipeline(body) {
      if (!PIPELINES[state.pipeline]) state.pipeline = 'sales';
      const pid = state.pipeline; const p = PIPELINES[pid];
      const E = (a) => entry(a, pid);
      const all = L.accounts();
      const accs = all.filter((a) => E(a));
      const mineF = (a) => !state.owner || E(a).owner === state.owner;
      const open = accs.filter((a) => { const s = E(a).st; return s && !s.won && !s.lost; });
      const won = accs.filter((a) => { const s = E(a).st; return s && s.won; });
      const sum = (arr) => arr.reduce((x, a) => x + (E(a).value || 0), 0);
      const K = p.kpi || { won: 'Trading accounts', wonVal: 'Actual monthly (trading)', openVal: 'Expected monthly (open)' };
      const money = (v) => (v ? krw(v) : '–');
      const isOpen = (pp, a) => { const e2 = entry(a, pp); return e2 && e2.st && !e2.st.won && !e2.st.lost; };

      // 1 · which pipeline, and whose
      const bar = document.createElement('div'); bar.className = 'crm-bar';
      const owners = Array.from(new Set(accs.map((a) => E(a).owner).filter(Boolean)));
      bar.innerHTML = `<div class="seg" role="tablist">${Object.entries(PIPELINES).map(([id, pp]) => `<button role="tab" data-p="${id}" class="${id === pid ? 'on' : ''}" aria-selected="${id === pid}">${esc(tr(pp.label, pp.ko))} <em>${all.filter((a) => isOpen(id, a)).length}</em></button>`).join('')}</div>
        <div class="crm-own" aria-label="Owner"><button data-own="" class="${state.owner ? '' : 'on'}">${esc(tr('Everyone', '전체'))}</button>${owners.map((o) => `<button data-own="${esc(o)}" class="${state.owner === o ? 'on' : ''}" title="${esc(personName(o))}">${ui.avatar ? ui.avatar(o) : esc(personName(o))}</button>`).join('')}</div>`;
      bar.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => { state.pipeline = b.dataset.p; state.owner = ''; renderBody(); }));
      bar.querySelectorAll('[data-own]').forEach((b) => (b.onclick = () => { state.owner = b.dataset.own; renderBody(); }));
      body.appendChild(bar);

      // 2 · the goal this pipeline feeds, and what it adds up to
      const G = window.HHOS_GOALS;
      const goals = store.list('goals').filter((g) => (g.pipelines || []).includes(pid) && (!G || G.active(g)));
      const late = accs.filter((a) => mineF(a) && nextState(a).late && !(E(a).st || {}).lost);
      const k = document.createElement('div'); k.className = 'figs crm-figs';
      k.innerHTML = `<div><span class="fig-n">${open.filter(mineF).length}</span><span class="fig-l">${esc(tr('Open opportunities', '진행 중인 기회'))}</span></div>
        <div><span class="fig-n">${money(sum(open.filter(mineF)))}</span><span class="fig-l">${esc(tr(K.openVal, '예상 금액 (진행 중)'))}</span></div>
        <div><span class="fig-n">${won.filter(mineF).length}</span><span class="fig-l">${esc(tr(K.won, '성사'))}</span></div>
        <div><span class="fig-n">${money(sum(won.filter(mineF)))}</span><span class="fig-l">${esc(tr(K.wonVal, '실제 금액 (성사)'))}</span></div>
        ${goals.length ? `<a href="#goals/${esc(goals[0].id)}" class="crm-goal"><span class="fig-l" style="margin:0 0 4px">${esc(tr('Feeds company goal', '기여하는 회사 목표'))}</span><b>${esc(goals[0].title)}</b><span class="crm-gp"><span class="bar"><i style="width:${G ? G.goalPct(goals[0]) : 0}%"></i></span>${G ? G.goalPct(goals[0]) : 0}%</span></a>` : `<div><span class="fig-n"${late.length ? ' style="color:var(--bad)"' : ''}>${late.length}</span><span class="fig-l">${esc(tr('Overdue next actions', '기한 지난 다음 할 일'))}</span></div>`}`;
      body.appendChild(k);

      // 3 · next actions that need doing now: overdue and due this week
      const wk = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
      const due = accs.filter((a) => mineF(a) && a.nextAction && !nextState(a).done && a.nextDue && a.nextDue <= wk && !(E(a).st || {}).lost).sort((x, y) => x.nextDue.localeCompare(y.nextDue));
      if (due.length) {
        const nx = document.createElement('div'); nx.className = 'crm-due';
        nx.innerHTML = `<span class="crm-due-h">${esc(tr('Next actions due', '마감 임박 다음 할 일'))} <em>${due.length}</em></span>` + due.slice(0, 8).map((a) => `<button data-open="${esc(a.id)}" class="${a.nextDue < today() ? 'late' : ''}">${ui.avatar ? ui.avatar(E(a).owner || a.owner) : ''}<span><b>${esc(a.nextAction)}</b><small>${esc(a.name)} · ${esc(a.nextDue < today() ? tr('overdue', '기한 지남') + ' ' + a.nextDue.slice(5) : a.nextDue === today() ? tr('today', '오늘') : a.nextDue.slice(5))}</small></span></button>`).join('') + (due.length > 8 ? `<span class="crm-note">+${due.length - 8}</span>` : '');
        nx.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => openRecord(b.dataset.open)));
        body.appendChild(nx);
      }
      if (p.note || p.lane) {
        const nt = document.createElement('div'); nt.className = 'row'; nt.style.cssText = 'align-items:center;margin:0 0 12px';
        nt.innerHTML = `<span class="crm-note" style="flex:1">${esc(p.note || '')}</span>${p.lane ? `<button class="btn sm" data-addlane>${ui.icon ? ui.icon('plus', 14) : '+'} ${esc(tr('Add an account to this pipeline', '이 파이프라인에 거래처 추가'))}</button>` : ''}`;
        const ab = nt.querySelector('[data-addlane]'); if (ab) ab.onclick = () => addToLane(pid);
        body.appendChild(nt);
      }

      // 4 · the board
      const board = document.createElement('div'); board.className = 'crm-board';
      p.stages.forEach((s) => {
        const items = accs.filter((a) => E(a).stage === s.id && mineF(a));
        const col = document.createElement('div'); col.className = 'crm-col' + (s.won ? ' won' : s.lost ? ' lost' : ''); col.dataset.stage = s.id;
        const total = sum(items);
        col.innerHTML = `<h4><span>${esc(s.label)} <em>${items.length}</em></span><span>${total ? krw(total) : ''}</span></h4>`;
        items.sort((a, b) => (a.nextDue || '9') < (b.nextDue || '9') ? -1 : 1).forEach((a) => {
          const c = document.createElement('div'); c.className = 'crm-card'; c.draggable = true; c.dataset.id = a.id;
          const ns = nextState(a);
          const others = memberships(a).filter(([x]) => x !== pid);
          c.innerHTML = `<div class="hd2"><div><div class="nm">${esc(a.name)}</div>${a.nameEn ? `<div class="en">${esc(a.nameEn)}</div>` : ''}</div>${E(a).owner && ui.avatar ? ui.avatar(E(a).owner) : ''}</div>
            ${(a.region || E(a).value || E(a).pkg || others.length || (pid === 'opening' && a.openingDate)) ? `<div class="meta">${a.region ? `<span>${esc(a.region)}</span>` : ''}${pid === 'opening' && a.openingDate ? `<span>${esc(tr('Opens', '개원'))} ${esc(a.openingDate)}</span>` : ''}${E(a).pkg ? `<span>${esc(E(a).pkg)}</span>` : ''}${E(a).value ? `<span>${krw(E(a).value)}${p.lane ? '' : '/mo'}</span>` : ''}${others.map(([x, en]) => `<span class="pill" title="${esc(PIPELINES[x].label)}: ${esc(en.st ? en.st.label : '')}">${esc(PIPELINES[x].ko)}</span>`).join('')}</div>` : ''}
            ${a.nextAction ? `<div class="nx ${ns.done ? 'done' : ns.late ? 'late' : ''}"><i></i><span>${esc(a.nextAction)}</span>${a.nextDue && !ns.done ? `<time>${esc(a.nextDue.slice(5))}</time>` : ''}</div>` : `<div class="nx none"><i></i><span>${esc(tr('No next action', '다음 할 일 없음'))}</span></div>`}
            ${(() => { const PB = window.HHOS_PLAYBOOKS; const r = PB && PB.runsFor('account', a.id).find((x) => x.status === 'open'); return r ? `<div>${PB.chip(r)}</div>` : ''; })()}`;
          c.onclick = () => openRecord(a.id);
          c.ondragstart = (e) => { e.dataTransfer.setData('text/plain', a.id); c.classList.add('drag'); };
          c.ondragend = () => c.classList.remove('drag');
          col.appendChild(c);
        });
        col.ondragover = (e) => { e.preventDefault(); col.classList.add('drop'); };
        col.ondragleave = () => col.classList.remove('drop');
        col.ondrop = (e) => { e.preventDefault(); col.classList.remove('drop'); setStage(e.dataTransfer.getData('text/plain'), s.id, pid); };
        board.appendChild(col);
      });
      body.appendChild(board);
      const n = document.createElement('p'); n.className = 'crm-note';
      n.textContent = tr('Drag a card to change its stage. Every change can be undone for 10 seconds.', '카드를 끌어 단계를 바꿉니다. 모든 변경은 10초 안에 되돌릴 수 있습니다.');
      body.appendChild(n);
      // Open questions for Gwangsu and Jungwoo sit below the work, not in front of it.
      body.appendChild(reviewCard('crm_review', tr('Questions for Gwangsu and Jungwoo', '검토 질문: 광수, 정우 대표님께'), CRM_QUESTIONS));
    }
    // ----- Undo: every CRM change shows a 10-second "Undo" toast. Deleted accounts also go to Recently deleted for 30 days. -----
    const snap = (coll, id) => { const r = id && store.get(coll, id); return r ? JSON.parse(JSON.stringify(r)) : null; };
    function restoreRow(coll, id, old) {
      const cur = store.get(coll, id);
      if (!old) { if (cur) store.remove(coll, id, { raw: true }); return; }
      const row = Object.assign({}, old); if (cur) Object.keys(cur).forEach((k) => { if (!(k in row)) row[k] = null; });
      store.put(coll, row, { raw: true });
    }
    function undoToast(msg, fn) {
      let box = document.querySelector('.toasts');
      if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); document.body.appendChild(box); }
      const t = document.createElement('div'); t.className = 'toast'; t.style.cssText = 'display:flex;gap:12px;align-items:center';
      t.innerHTML = '<span style="flex:1"></span><button type="button" style="background:transparent;color:inherit;border:1px solid currentColor;border-radius:6px;padding:3px 10px;cursor:pointer;font:inherit;font-weight:600">Undo</button>';
      t.firstChild.textContent = msg;
      let used = false;
      t.querySelector('button').onclick = () => { if (used) return; used = true; t.remove(); try { fn(); ui.toast && ui.toast('Undone'); } catch (e) { console.error(e); ui.toast && ui.toast('Could not undo: ' + e.message, 'bad'); } renderBody(); };
      box.appendChild(t); setTimeout(() => t.remove(), 10000);
    }
    const TRASH_DAYS = 30;
    function trashRows() { const cut = new Date(Date.now() - TRASH_DAYS * 864e5).toISOString(); return store.list('crm_trash').filter((x) => (x.deletedAt || '') >= cut).sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt))); }
    function restoreFromTrash(tid) {
      const tr = store.get('crm_trash', tid); if (!tr) return;
      store.put('crm_accounts', tr.account, { raw: true });
      (tr.contacts || []).forEach((c) => store.put('crm_contacts', c, { raw: true }));
      (tr.acts || []).forEach((x) => store.put('crm_activities', x, { raw: true }));
      if (tr.task) store.put('tasks', tr.task, { raw: true });
      store.remove('crm_trash', tid, { raw: true });
      logActivity({ accountId: tr.account.id, type: 'note', by: ctx.me || '', text: 'Account restored after delete' });
    }
    function showTrash() {
      const rows = trashRows();
      const bg = document.createElement('div'); bg.className = 'crm-modal-bg';
      bg.innerHTML = `<div class="crm-modal"><h3>${esc(tr('Recently deleted accounts', '최근 삭제한 거래처'))}</h3><div class="crm-note">${esc(tr(`Kept for ${TRASH_DAYS} days, with their contacts and activity.`, `담당자, 활동과 함께 ${TRASH_DAYS}일 동안 보관합니다.`))}</div>
        ${rows.length ? rows.map((r) => `<div class="row" style="justify-content:space-between;align-items:center;border-top:1px solid var(--line);padding-top:8px"><span><b>${esc(r.account.name)}</b> <span class="crm-note">deleted ${esc(String(r.deletedAt).slice(0, 10))}${r.deletedBy ? ' by ' + esc(personName(r.deletedBy)) : ''}</span></span><button class="btn" data-restore="${esc(r.id)}">Restore</button></div>`).join('') : '<div class="empty">Nothing here.</div>'}
        <div class="acts"><button class="btn ghost" data-c>Close</button></div></div>`;
      const close = () => bg.remove();
      bg.querySelector('[data-c]').onclick = close; bg.addEventListener('mousedown', (e) => { if (e.target === bg) close(); });
      bg.querySelectorAll('[data-restore]').forEach((b) => (b.onclick = () => { const r = store.get('crm_trash', b.dataset.restore); restoreFromTrash(b.dataset.restore); close(); ui.toast && ui.toast(`Restored ${r ? r.account.name : 'account'}`); if (r) openRecord(r.account.id); }));
      document.body.appendChild(bg);
    }
    /** After a wholesale stage change: start a checklist on Trading, or remove/cancel it when moving back out. Returns a note for the toast. */
    function checklistAfterStage(saved, from, to) {
      const PB = window.HHOS_PLAYBOOKS; if (!PB) return '';
      PB.onCrmStage(saved);
      if (!(from && from.won) || (to && to.won)) return '';
      const r = PB.onCrmLeave(saved); let note = r.removed.length ? ' The set-up checklist it started was removed.' : '';
      r.kept.forEach((run) => { const pg = PB.progress(run);
        if (confirm(tr(`${saved.name} has a set-up checklist with ${pg.done} of ${pg.total} steps done.\n\nOK: cancel the remaining steps (finished steps are kept).\nCancel: keep the checklist.`, `${saved.name}의 등록 체크리스트가 ${pg.total}단계 중 ${pg.done}단계 끝났습니다.\n\n확인: 남은 단계를 취소합니다 (끝난 단계는 유지).\n취소: 체크리스트를 그대로 둡니다.`))) { PB.cancel(run, { force: true }); note += ' Remaining checklist steps were cancelled.'; } });
      return note;
    }
    // Next action <-> Tasks: one linked task per account (a.nextTaskId), kept in sync on save.
    function nextState(a) {
      const t = a.nextTaskId ? store.get('tasks', a.nextTaskId) : null;
      const done = !!(t && t.status === 'done');
      return { task: t, done, late: !!(a.nextAction && !done && a.nextDue && a.nextDue < today()) };
    }
    function nxStatus(a, nx) {
      if (!a.nextAction) return esc(tr('No next action yet. Every account should have one.', '아직 다음 할 일이 없습니다. 모든 거래처에 하나씩 있어야 합니다.'));
      if (nx.done) return `<span class="pill ok">${esc(tr('Done', '완료'))}</span> ${esc(tr(`“${a.nextAction}” was completed in Tasks. Add the next step above.`, `“${a.nextAction}” 작업이 완료되었습니다. 위에 다음 단계를 추가하세요.`))}`;
      const who = a.owner ? personName(a.owner) : 'you';
      if (nx.task && nx.task.proposedAssignee) return `✓ ${esc(tr(`Saved. Sent to ${personName(nx.task.proposedAssignee)} to accept in Tasks${a.nextDue ? `, due ${a.nextDue}` : ''}.`, `저장했습니다. ${personName(nx.task.proposedAssignee)}님에게 수락 요청을 보냈습니다${a.nextDue ? ` (마감 ${a.nextDue})` : ''}.`))} <a data-opentask style="color:var(--accent);cursor:pointer;text-decoration:underline">Open task</a>`;
      return `${nx.late ? `<span class="pill bad">${esc(tr('Overdue', '기한 지남'))}</span> ` : '✓ '}${esc(tr(`In ${who}’s Tasks${a.nextDue ? `, due ${a.nextDue}` : ''}.`, `${a.owner ? who + '님의' : '내'} 작업 목록에 있습니다${a.nextDue ? ` (마감 ${a.nextDue})` : ''}.`))} ${nx.task ? '<a data-opentask style="color:var(--accent);cursor:pointer;text-decoration:underline">Open task</a>' : ''}`;
    }
    function saveNext(a0, text, due) {
      if (ui.canEdit && !ui.canEdit(a0, 'crm_accounts')) { ui.toast && ui.toast(`Only ${ui.ownerText ? ui.ownerText(a0) : 'the owner'} or an admin can change this account's next action.`, 'bad'); return; }
      const a = Object.assign({}, a0); // never mutate the cached row
      const nx = nextState(a); const live = nx.task && !nx.done;
      const oldAcc = snap('crm_accounts', a.id), oldTask = nx.task ? snap('tasks', nx.task.id) : null;
      const prev = nx.done ? '' : a.nextAction;
      if (!text) {
        if (live) store.put('tasks', { id: nx.task.id, status: 'done', prevStatus: nx.task.status, doneAt: new Date().toISOString() });
        a.nextAction = ''; a.nextDue = ''; a.nextTaskId = '';
        store.put('crm_accounts', a); renderBody();
        undoToast('Next action cleared', () => { restoreRow('crm_accounts', a.id, oldAcc); if (oldTask) restoreRow('tasks', oldTask.id, oldTask); });
        return;
      }
      const title = `${a.name}: ${text}`;
      if (live) store.put('tasks', Object.assign({ id: nx.task.id, title, due: due || '' }, a.owner ? { assignee: a.owner } : {}));
      else if (ui.addTask) { const t = ui.addTask(Object.assign({ title, due: due || '', link: { module: 'crm', id: a.id, label: 'CRM' } }, a.owner ? { assignee: a.owner } : {})); a.nextTaskId = t && t.id || ''; }
      a.nextAction = text; a.nextDue = due || '';
      store.put('crm_accounts', a);
      const act = text !== prev ? logActivity({ accountId: a.id, type: 'note', by: a.owner || '', text: `Next action set: ${text}${due ? ' (due ' + due + ')' : ''}` }) : null;
      const t2 = a.nextTaskId && store.get('tasks', a.nextTaskId);
      const newTaskId = !live && t2 ? t2.id : '';
      undoToast(t2 && t2.proposedAssignee ? `Saved. Sent to ${personName(t2.proposedAssignee)} to accept in Tasks.` : `Saved. It is now in ${a.owner ? personName(a.owner) + '’s' : 'your'} Tasks${due ? ', due ' + due : ''}.`, () => {
        restoreRow('crm_accounts', a.id, oldAcc);
        if (newTaskId) store.remove('tasks', newTaskId, { raw: true }); else if (oldTask) restoreRow('tasks', oldTask.id, oldTask);
        if (act && act.id) store.remove('crm_activities', act.id, { raw: true });
      });
      renderBody();
    }
    function setLane(id, pid, patch, logText) {
      const a0 = store.get('crm_accounts', id); if (!a0) return null;
      const lanes = Object.assign({}, a0.lanes || {});
      if (patch === null || patch === undefined) delete lanes[pid]; else lanes[pid] = Object.assign({}, lanes[pid] || {}, patch);
      const saved = store.put('crm_accounts', { id, lanes });
      if (JSON.stringify(saved.lanes || {}) !== JSON.stringify(lanes)) return null; // not allowed: store.put explained why
      if (logText) logActivity({ accountId: id, type: 'stage', by: (lanes[pid] && lanes[pid].owner) || a0.owner || '', text: logText });
      return saved;
    }
    function setStage(id, stage, pid, opts) {
      opts = opts || {};
      const a0 = store.get('crm_accounts', id); if (!a0) return;
      const before = snap('crm_accounts', id);
      const P = PIPELINES[pid || a0.pipeline];
      if (P && P.lane) {
        const cur = entry(a0, pid); if (!cur || cur.stage === stage) return;
        const to = P.stages.find((x) => x.id === stage);
        if (setLane(id, pid, { stage }, `${P.label}: ${cur.st ? cur.st.label : '–'} → ${to ? to.label : stage}`) && !opts.noUndo) undoToast(`${a0.name} moved to ${to ? to.label : stage}`, () => setStage(id, cur.stage, pid, { noUndo: true }));
        return;
      }
      const a = Object.assign({}, a0); if (a.stage === stage) return;
      const from = stageOf(a); const p = PIPELINES[a.pipeline];
      const to = p && p.stages.find((s) => s.id === stage);
      a.stage = stage;
      if (to && to.won && !a.tradeStart) a.tradeStart = today();
      const saved = store.put('crm_accounts', a);
      if (saved.stage !== stage) return; // not allowed: store.put already explained why
      logActivity({ accountId: id, type: 'stage', by: a.owner || '', text: `Stage: ${from ? from.label : '–'} → ${to ? to.label : stage}` });
      // A stage can start its checklist (Trading starts New account set-up); moving back out removes an untouched one. See modules/playbooks.js
      const note = checklistAfterStage(saved, from, to);
      if (!opts.noUndo) undoToast(`${a.name} moved to ${to ? to.label : stage}.${note}`, () => {
        setStage(id, before.stage, undefined, { noUndo: true });
        if (!before.tradeStart) { const c = store.get('crm_accounts', id); if (c && c.tradeStart) store.put('crm_accounts', { id, tradeStart: '' }); }
      });
    }

    function filterAccounts() {
      const q = state.q.trim().toLowerCase();
      const cs = L.contacts();
      return L.accounts().filter((a) => {
        if (state.type && a.type !== state.type) return false;
        if (state.owner && a.owner !== state.owner) return false;
        if (!q) return true;
        const hay = [a.name, a.nameEn, a.region, a.notes, a.nextAction, a.tags, a.hiraNo, a.bizNo].join(' ').toLowerCase();
        if (hay.includes(q)) return true;
        return cs.some((c) => c.accountId === a.id && [c.name, c.title, c.phone, c.email].join(' ').toLowerCase().includes(q));
      });
    }
    // ----- Shared bits for list and record views -----
    const typeShort = (t) => { const l = typeLabel(t); const m = l.match(/^(.*?)\s*\((.*)\)$/); return m ? tr(m[1], m[2]) : l; };
    const HUES = ['var(--cat-1)', 'var(--cat-2)', 'var(--cat-3)', 'var(--cat-4)', 'var(--cat-5)', 'var(--cat-6)', 'var(--cat-7)'];
    const hue = (k) => { let h = 0; for (const ch of String(k || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return HUES[h % HUES.length]; }; // a stable identity colour per account or person
    const mono = (a, cls) => `<span class="crm-mono ${cls || ''}" style="--tc:${hue(a.id)}" aria-hidden="true">${esc((a.name || '?').trim().charAt(0))}</span>`;
    const stChip = (pid, e) => { const s = e.st; const tone = s && s.won ? 'won' : s && s.lost ? 'lost' : 'open';
      return `<span class="crm-st ${tone}" title="${esc(PIPELINES[pid].label)}"><i></i><span class="crm-st-p">${esc(tr(PIPELINES[pid].label, PIPELINES[pid].ko))}</span><b>${esc(s ? s.label : e.stage)}</b></span>`; };
    const lastAct = (pred) => L.acts().filter(pred).sort((x, y) => (y.date || '').localeCompare(x.date || '') || (y.createdAt || '').localeCompare(x.createdAt || ''))[0];
    const rel = (d) => { if (!d) return ''; const n = Math.round((Date.parse(today()) - Date.parse(d)) / 864e5);
      if (n === 0) return tr('today', '오늘'); if (n === 1) return tr('yesterday', '어제'); if (n > 1 && n < 14) return tr(`${n} days ago`, `${n}일 전`); if (n < 0 && n > -14) return tr(`in ${-n} days`, `${-n}일 후`); return d.slice(5).replace('-', '/'); };
    const icon = (n, s) => (ui.icon ? ui.icon(n, s || 16) : '');
    const ACT_TONE = { call: 'var(--cat-1)', visit: 'var(--cat-2)', meeting: 'var(--cat-5)', email: 'var(--cat-6)', note: '#6b7a83', order: 'var(--cat-3)', stage: 'var(--accent)' };
    const actLabel = (t) => { const l = (ACT_TYPES.find((x) => x[0] === t) || ['', t])[1]; const ko = { Call: '전화', Visit: '방문', Meeting: '미팅', Email: '이메일', Note: '메모', Order: '주문', 'Stage change': '단계 변경' }; return tr(l, ko[l]); };
    const nxLine = (a) => { const ns = nextState(a);
      if (!a.nextAction || ns.done) return `<span class="crm-nx none"><i></i>${esc(tr('No next action', '다음 할 일 없음'))}</span>`;
      return `<span class="crm-nx ${ns.late ? 'late' : ''}"><i></i><span class="t">${esc(a.nextAction)}</span>${a.nextDue ? `<time>${esc(rel(a.nextDue))}</time>` : ''}</span>`; };

    // ----- Accounts list -----
    function viewAccounts(body) {
      const all = L.accounts();
      const types = TYPES.filter(([t]) => all.some((a) => a.type === t));
      const owners = Array.from(new Set(all.map((a) => a.owner).filter(Boolean)));
      const bar = document.createElement('div'); bar.className = 'crm-bar';
      const needN = all.filter((a) => !a.nextAction || nextState(a).done).length;
      bar.innerHTML = `<div class="seg"><button data-t="" class="${state.type ? '' : 'on'}">${esc(tr('All', '전체'))} <em>${all.length}</em></button>${types.map(([t]) => `<button data-t="${t}" class="${state.type === t ? 'on' : ''}">${esc(typeShort(t))} <em>${all.filter((a) => a.type === t).length}</em></button>`).join('')}</div>
        <button class="crm-chip ${state.need ? 'on' : ''}" data-need><i></i>${esc(tr('Needs a next action', '다음 할 일 필요'))} <em>${needN}</em></button>
        <div class="crm-own"><button data-own="" class="${state.owner ? '' : 'on'}">${esc(tr('Everyone', '전체'))}</button>${owners.map((o) => `<button data-own="${esc(o)}" class="${state.owner === o ? 'on' : ''}" title="${esc(personName(o))}">${ui.avatar ? ui.avatar(o) : esc(personName(o))}</button>`).join('')}</div>`;
      bar.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { state.type = b.dataset.t; renderBody(); }));
      bar.querySelectorAll('[data-own]').forEach((b) => (b.onclick = () => { state.owner = b.dataset.own; renderBody(); }));
      bar.querySelector('[data-need]').onclick = () => { state.need = !state.need; renderBody(); };
      body.appendChild(bar);
      const rows = filterAccounts().filter((a) => !state.need || !a.nextAction || nextState(a).done).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
      const list = document.createElement('div'); list.className = 'crm-list';
      if (!rows.length) list.innerHTML = `<div class="crm-empty">${esc(all.length ? tr('No accounts match these filters.', '조건에 맞는 거래처가 없습니다.') : tr('No accounts yet. Add one with “+ Account”.', '아직 거래처가 없습니다. “+ 거래처”로 추가하세요.'))}</div>`;
      else list.innerHTML = `<div class="crm-lh"><span>${esc(tr('Account', '거래처'))}</span><span>${esc(tr('Pipeline', '파이프라인'))}</span><span>${esc(tr('Monthly', '월 금액'))}</span><span>${esc(tr('Next action', '다음 할 일'))}</span><span>${esc(tr('Owner', '담당'))}</span></div>` +
        rows.map((a) => { const ms = memberships(a); const won = ms.some(([, e]) => e.st && e.st.won); const v = num(won ? a.actualMonthly : a.expMonthly);
          return `<button class="crm-lr" data-id="${esc(a.id)}">
            <span class="crm-who">${mono(a)}<span><b>${esc(a.name)}</b><small>${esc([a.nameEn, typeShort(a.type), a.region].filter(Boolean).join(' · '))}</small></span></span>
            <span class="crm-sts">${ms.length ? ms.map(([pid, e]) => stChip(pid, e)).join('') : `<span class="crm-note">${esc(tr('Not in a pipeline', '파이프라인 없음'))}</span>`}</span>
            <span class="crm-amt">${v ? `${krw(v)}<small>${esc(won ? tr('actual', '실제') : tr('expected', '예상'))}</small>` : '<span class="crm-note">–</span>'}</span>
            <span>${nxLine(a)}</span>
            <span class="crm-ow">${a.owner && ui.avatar ? ui.avatar(a.owner) : ''}</span></button>`; }).join('');
      list.querySelectorAll('[data-id]').forEach((r) => (r.onclick = () => openRecord(r.dataset.id)));
      body.appendChild(list);
      const foot = document.createElement('div'); foot.className = 'crm-foot';
      const nTrash = trashRows().length;
      foot.innerHTML = `<span class="crm-note">${esc(tr(`${rows.length} of ${all.length} accounts`, `거래처 ${all.length}곳 중 ${rows.length}곳`))}</span>${nTrash ? `<button class="btn sm ghost" data-trash>${icon('trash', 14)} ${esc(tr('Recently deleted', '최근 삭제'))} (${nTrash})</button>` : ''}<button class="btn sm ghost" data-csv>${icon('arrow', 14)} ${esc(tr('Export CSV', 'CSV 내보내기'))}</button>`;
      foot.querySelector('[data-csv]').onclick = exportCSV;
      const tb = foot.querySelector('[data-trash]'); if (tb) tb.onclick = showTrash;
      body.appendChild(foot);
    }
    function exportCSV() {
      const cols = ['name', 'nameEn', 'type', 'pipeline', 'stage', 'owner', 'region', 'openingDate', 'expMonthly', 'actualMonthly', 'tradeStart', 'referredBy', 'referralNote', 'nextAction', 'nextDue', 'hiraNo', 'bizNo', 'tags', 'notes'];
      const q = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
      const rows = filterAccounts().map((a) => cols.map((c) => q(c === 'owner' ? personName(a.owner) : c === 'referredBy' ? (store.get('crm_accounts', a.referredBy) || {}).name : a[c])).join(','));
      const blob = new Blob(['﻿' + [cols.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
      const l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = `huguenot-crm-accounts-${today()}.csv`; l.click();
    }

    // ----- Contacts -----
    function viewContacts(body) {
      const q = state.q.trim().toLowerCase();
      const rows = L.contacts().filter((c) => { if (!q) return true; const a = store.get('crm_accounts', c.accountId);
        return [c.name, c.title, c.phone, c.email, c.notes, a && a.name].join(' ').toLowerCase().includes(q); })
        .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ko'));
      if (!rows.length) { body.innerHTML = `<div class="crm-list"><div class="crm-empty">${esc(tr('No contacts yet. Open an account and add the people you deal with there.', '아직 담당자가 없습니다. 거래처를 열고 함께 일하는 사람을 추가하세요.'))}</div></div>`; return; }
      const g = document.createElement('div'); g.className = 'crm-people';
      g.innerHTML = rows.map((c) => { const a = store.get('crm_accounts', c.accountId); const last = lastAct((x) => x.contactId === c.id);
        return `<div class="crm-pc" data-id="${esc(c.id)}" role="button" tabindex="0">
          <div class="crm-pc-h"><span class="crm-face" style="--tc:${hue(c.id)}">${esc((c.name || '?').charAt(0))}</span><span><b>${esc(c.name)}</b><small>${esc(c.title || tr('No title', '직함 없음'))}</small></span></div>
          ${a ? `<a class="crm-pc-acc" data-acc="${esc(a.id)}">${mono(a, 'sm')}<span>${esc(a.name)}</span></a>` : ''}
          <div class="crm-pc-f">${c.phone ? `<a href="tel:${esc(c.phone)}" class="crm-ic" title="${esc(c.phone)}">☎ <span>${esc(c.phone)}</span></a>` : ''}${c.email ? `<a href="mailto:${esc(c.email)}" class="crm-ic" title="${esc(c.email)}">✉</a>` : ''}<span class="crm-pc-last">${last ? esc(actLabel(last.type) + ' · ' + rel(last.date)) : esc(tr('No activity yet', '활동 없음'))}</span></div></div>`; }).join('');
      g.querySelectorAll('[data-id]').forEach((r) => { r.onclick = (ev) => { if (ev.target.closest('a')) return; editContact(r.dataset.id); }; r.onkeydown = (ev) => { if (ev.key === 'Enter') editContact(r.dataset.id); }; });
      g.querySelectorAll('[data-acc]').forEach((l) => (l.onclick = (ev) => { ev.preventDefault(); openRecord(l.dataset.acc); }));
      body.appendChild(g);
    }

    // ----- Activity feed, grouped by day -----
    function timeline(acts, withAccount, canDel) {
      let last = '';
      return acts.map((x) => { const a = store.get('crm_accounts', x.accountId); const c = x.contactId && store.get('crm_contacts', x.contactId);
        const day = x.date || ''; const h = day !== last ? `<div class="crm-day">${esc(day === today() ? tr('Today', '오늘') : rel(day) && /ago|전|yesterday|어제/.test(rel(day)) ? rel(day) + ' · ' + day.slice(5).replace('-', '/') : day)}</div>` : ''; last = day;
        return h + `<div class="crm-ev"><span class="crm-evi" style="--ac:${ACT_TONE[x.type] || ACT_TONE.note}">${ACT_ICON[x.type] || '•'}</span><div class="crm-evb">
          <div class="crm-evt">${withAccount && a ? `<a data-open="${esc(a.id)}">${esc(a.name)}</a>` : ''}<span class="crm-evk">${esc(actLabel(x.type))}</span>${c ? `<span class="crm-note">${esc(tr('with', '함께'))} ${esc(c.name)}</span>` : ''}</div>
          <div class="crm-evx">${esc(x.text)}</div>
          <div class="crm-evm">${x.by && ui.avatar ? ui.avatar(x.by) : ''}<span>${esc(personName(x.by))}</span>${canDel ? `<a data-del="${esc(x.id)}">${esc(tr('Delete', '삭제'))}</a>` : ''}</div></div></div>`; }).join('');
    }
    function viewActivity(body) {
      const q = state.q.trim().toLowerCase();
      const base = L.acts().filter((x) => !q || (x.text || '').toLowerCase().includes(q));
      const kinds = ACT_TYPES.filter(([t]) => base.some((x) => x.type === t));
      const bar = document.createElement('div'); bar.className = 'crm-bar';
      bar.innerHTML = `<div class="seg"><button data-k="" class="${state.kind ? '' : 'on'}">${esc(tr('All', '전체'))} <em>${base.length}</em></button>${kinds.map(([t]) => `<button data-k="${t}" class="${state.kind === t ? 'on' : ''}">${esc(actLabel(t))} <em>${base.filter((x) => x.type === t).length}</em></button>`).join('')}</div>`;
      bar.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => { state.kind = b.dataset.k; renderBody(); }));
      body.appendChild(bar);
      const acts = base.filter((x) => !state.kind || x.type === state.kind)
        .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 200);
      const box = document.createElement('div'); box.className = 'card crm-feed';
      box.innerHTML = acts.length ? timeline(acts, true, false) : `<div class="crm-empty">${esc(tr('No activity logged yet. Open an account to log a call, visit or note.', '아직 기록된 활동이 없습니다. 거래처를 열어 전화, 방문, 메모를 기록하세요.'))}</div>`;
      box.querySelectorAll('[data-open]').forEach((l) => (l.onclick = () => openRecord(l.dataset.open)));
      body.appendChild(box);
    }

    // ----- Record page -----
    function viewRecord(body, id) {
      const a = store.get('crm_accounts', id);
      if (!a) { body.innerHTML = `<div class="crm-list"><div class="crm-empty">${esc(tr('This account no longer exists.', '이 거래처는 더 이상 없습니다.'))}</div></div>`; return; }
      const p = PIPELINES[a.pipeline]; const s = stageOf(a); const nx = nextState(a);
      const can = !ui.canEdit || ui.canEdit(a, 'crm_accounts');
      const ms = memberships(a);
      const cs = L.contacts().filter((c) => c.accountId === a.id);
      const acts = L.acts().filter((x) => x.accountId === a.id).sort((x, y) => (y.date || '').localeCompare(x.date || '') || (y.createdAt || '').localeCompare(x.createdAt || ''));
      const lastContact = acts.find((x) => x.type !== 'stage' && !/^Next action set/.test(x.text || ''));

      // Hero: who this is, where it stands, who owns it
      const hero = document.createElement('div'); hero.className = 'card crm-hero';
      hero.innerHTML = `<div class="crm-hero-top">${mono(a, 'lg')}<div class="crm-hero-id"><a class="crm-back" data-back>← ${esc(tr('Accounts', '거래처'))}</a><h2>${esc(a.name)}</h2>
          <div class="crm-hero-sub">${a.nameEn ? `<span>${esc(a.nameEn)}</span>` : ''}<span class="pill">${esc(typeShort(a.type))}</span>${a.region ? `<span>${esc(a.region)}</span>` : ''}</div></div>
          <div class="crm-hero-act">${a.owner ? `<span class="crm-hero-own">${ui.avatar ? ui.avatar(a.owner, 'lg') : ''}<span><small>${esc(tr('Owner', '담당'))}</small><b>${esc(personName(a.owner))}</b></span></span>` : ''}
            <button class="btn" data-edit>${icon('edit', 15)} ${esc(tr('Edit', '편집'))}</button>${can ? `<button class="btn ghost crm-del" data-delacc title="${esc(tr('Delete', '삭제'))}">${icon('trash', 15)}</button>` : ''}</div></div>
        ${p ? `<div class="crm-steps-wrap"><div class="crm-steps-h"><span>${esc(tr(p.label, p.ko))}</span>${s && s.lost ? `<span class="pill bad">${esc(s.label)}</span>` : can ? `<a data-lost>${esc(tr('Mark lost', '실패 처리'))}</a>` : ''}</div>
          ${stepper(p, a.stage, can, 'data-step')}</div>` : ''}
        ${ms.filter(([pid]) => PIPELINES[pid].lane).length ? `<div class="crm-hero-lanes">${ms.filter(([pid]) => PIPELINES[pid].lane).map(([pid, e]) => stChip(pid, e)).join('')}</div>` : ''}`;
      hero.querySelector('[data-back]').onclick = () => { state.tab = 'accounts'; state.record = null; render(); };
      hero.querySelector('[data-edit]').onclick = () => editAccount(a.id);
      const da = hero.querySelector('[data-delacc]'); if (da) da.onclick = () => deleteAccount(a.id);
      hero.querySelectorAll('[data-step]').forEach((b) => (b.onclick = () => setStage(a.id, b.dataset.step)));
      const lo = hero.querySelector('[data-lost]'); if (lo && p) lo.onclick = () => { const L0 = p.stages.find((x) => x.lost); if (L0) setStage(a.id, L0.id); };
      body.appendChild(hero);

      // Numbers that matter for this account
      const won = s && s.won;
      const figs = document.createElement('div'); figs.className = 'figs crm-figs';
      figs.innerHTML = `<div><span class="fig-n">${krw(a.expMonthly) || '–'}</span><span class="fig-l">${esc(tr('Expected monthly', '예상 월매출'))}</span></div>
        <div><span class="fig-n"${won && a.actualMonthly ? ' style="color:var(--ok)"' : ''}>${krw(a.actualMonthly) || '–'}</span><span class="fig-l">${esc(tr('Actual monthly', '실제 월매출'))}</span></div>
        <div><span class="fig-n">${esc((a.pipeline === 'opening' && !won ? a.openingDate : a.tradeStart) || '–')}</span><span class="fig-l">${esc(a.pipeline === 'opening' && !won ? tr('Expected opening', '개원 예정일') : tr('Trading since', '거래 개시일'))}</span></div>
        <div><span class="fig-n">${lastContact ? esc(rel(lastContact.date).replace(/^./, (c) => c.toUpperCase())) : '–'}</span><span class="fig-l">${esc(tr('Last contact', '마지막 연락'))}${lastContact ? ' · ' + esc(actLabel(lastContact.type)) : ''}</span></div>`;
      body.appendChild(figs);

      const wrap = document.createElement('div'); wrap.className = 'crm-rec';
      const left = document.createElement('div'); left.className = 'crm-col2';
      const right = document.createElement('div'); right.className = 'crm-col2';

      // Next action: the one thing to do with this account
      const na = document.createElement('div'); na.className = 'card crm-next ' + (!a.nextAction || nx.done ? 'none' : nx.late ? 'late' : 'set');
      na.innerHTML = `<div class="crm-card-h"><h3>${esc(tr('Next action', '다음 할 일'))}</h3><span class="crm-note">${esc(tr('Becomes a dated task for the owner', '담당자의 마감일 있는 작업이 됩니다'))}</span></div>
        <div class="crm-next-f"><input data-na value="${esc(nx.done ? '' : a.nextAction || '')}" placeholder="${esc(nx.done ? tr('What is the next step?', '다음 단계는?') : tr('e.g. Visit 원장 to discuss supply terms', '예: 원장님 방문, 공급 조건 논의'))}" ${can ? '' : 'disabled'}>
          <input type="date" data-nd value="${esc(nx.done ? '' : a.nextDue || '')}" ${can ? '' : 'disabled'}>
          ${can ? `<button class="btn primary" data-savena>${esc(a.nextAction && !nx.done ? tr('Update', '수정') : tr('Save', '저장'))}</button>` : ''}</div>
        <div data-nastatus class="crm-next-s">${nxStatus(a, nx)}</div>`;
      const sv = na.querySelector('[data-savena]'); if (sv) sv.onclick = () => saveNext(a, na.querySelector('[data-na]').value.trim(), na.querySelector('[data-nd]').value);
      const ot = na.querySelector('[data-opentask]');
      if (ot) ot.onclick = () => { const t = store.get('tasks', a.nextTaskId); if (t && ui.taskModal) ui.taskModal(t); else ui.go && ui.go('tasks'); };
      left.appendChild(na);

      // Activity: log and history
      const ac = document.createElement('div'); ac.className = 'card crm-act';
      ac.innerHTML = `<div class="crm-card-h"><h3>${esc(tr('Activity', '활동'))} <em>${acts.length}</em></h3></div>
        <form class="crm-log"><div class="seg crm-kind">${ACT_TYPES.filter((t) => t[0] !== 'stage').map(([t], i) => `<label><input type="radio" name="type" value="${t}" ${i === 0 ? 'checked' : ''}><span>${ACT_ICON[t]} ${esc(actLabel(t))}</span></label>`).join('')}</div>
          <textarea name="text" placeholder="${esc(tr('What happened? e.g. 원장 visit, discussed delivery schedule', '무슨 일이 있었나요? 예: 원장님 방문, 배송 일정 논의'))}"></textarea>
          <div class="crm-log-f"><select name="contactId"><option value="">${esc(tr('No contact', '담당자 없음'))}</option>${opt(cs.map((c) => [c.id, c.name]), '')}</select>
            <input type="date" name="date" value="${today()}"><select name="by">${peopleOpts(a.owner)}</select><button class="btn primary">${esc(tr('Log', '기록'))}</button></div></form>
        <div class="crm-feed in">${acts.length ? timeline(acts, false, true) : `<div class="crm-empty sm">${esc(tr('Nothing logged yet.', '아직 기록이 없습니다.'))}</div>`}</div>`;
      ac.querySelector('form').onsubmit = (e) => {
        e.preventDefault(); const fd = new FormData(e.target); const text = String(fd.get('text') || '').trim();
        if (!text) { ui.toast && ui.toast(tr('Write a short note first', '먼저 짧은 메모를 쓰세요')); return; }
        logActivity({ accountId: a.id, contactId: fd.get('contactId') || '', type: fd.get('type'), date: fd.get('date') || today(), by: fd.get('by') || '', text });
      };
      ac.querySelectorAll('[data-del]').forEach((d) => (d.onclick = () => { const old = snap('crm_activities', d.dataset.del); store.remove('crm_activities', d.dataset.del); if (!store.get('crm_activities', d.dataset.del)) undoToast('Activity deleted', () => store.put('crm_activities', old, { raw: true })); }));
      left.appendChild(ac);

      // Right column: checklist, people, details, other pipelines, referrals
      if (window.HHOS_PLAYBOOKS && (a.type === 'clinic' || window.HHOS_PLAYBOOKS.runsFor('account', a.id).length)) {
        const pc = document.createElement('div'); window.HHOS_PLAYBOOKS.renderAccountCard(pc, a, !!(s && s.won)); right.appendChild(pc);
      }
      const cc = document.createElement('div'); cc.className = 'card crm-side';
      cc.innerHTML = `<div class="crm-card-h"><h3>${esc(tr('People', '담당자'))} <em>${cs.length}</em></h3><button class="btn sm ghost" data-addc>${icon('plus', 14)} ${esc(tr('Contact', '담당자'))}</button></div>
        ${cs.length ? cs.map((c) => `<div class="crm-prow" data-c="${esc(c.id)}" role="button" tabindex="0"><span class="crm-face sm" style="--tc:${hue(c.id)}">${esc((c.name || '?').charAt(0))}</span><span class="crm-prow-n"><b>${esc(c.name)}</b><small>${esc(c.title || '')}</small></span>${c.phone ? `<a href="tel:${esc(c.phone)}" class="crm-ic" title="${esc(c.phone)}">☎</a>` : ''}${c.email ? `<a href="mailto:${esc(c.email)}" class="crm-ic" title="${esc(c.email)}">✉</a>` : ''}</div>`).join('') : `<div class="crm-empty sm">${esc(tr('No contacts yet.', '아직 담당자가 없습니다.'))}</div>`}`;
      cc.querySelector('[data-addc]').onclick = () => editContact(null, a.id);
      cc.querySelectorAll('[data-c]').forEach((r) => (r.onclick = (ev) => { if (ev.target.closest('a')) return; editContact(r.dataset.c); }));
      right.appendChild(cc);

      const ref = a.referredBy && store.get('crm_accounts', a.referredBy);
      const kids = L.accounts().filter((x) => x.referredBy === a.id);
      const dl = (k, v) => (v ? `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>` : '');
      const dc = document.createElement('div'); dc.className = 'card crm-side';
      dc.innerHTML = `<div class="crm-card-h"><h3>${esc(tr('Details', '상세 정보'))}</h3>${can ? `<button class="btn sm ghost" data-edit2>${icon('edit', 14)} ${esc(tr('Edit', '편집'))}</button>` : ''}</div>
        <dl class="crm-dl">${dl(tr('Type', '유형'), esc(typeLabel(a.type)))}${dl(tr('Region', '지역'), esc(a.region || ''))}${dl('요양기관번호', esc(a.hiraNo || ''))}${dl('사업자번호', esc(a.bizNo || ''))}
          ${dl(tr('Referred by', '소개한 곳'), ref ? `<a data-id="${esc(ref.id)}">${esc(ref.name)}</a>` : esc(a.referralNote || ''))}
          ${dl(tr('Has referred', '소개받은 곳'), kids.map((k) => `<a data-id="${esc(k.id)}">${esc(k.name)}</a>`).join(', '))}
          ${dl(tr('Tags', '태그'), a.tags ? String(a.tags).split(/\s*,\s*/).filter(Boolean).map((t) => `<span class="pill">${esc(t)}</span>`).join(' ') : '')}
          ${a.notes ? `<div class="full"><dt>${esc(tr('Notes', '메모'))}</dt><dd class="crm-notes">${esc(a.notes)}</dd></div>` : ''}</dl>`;
      const e2 = dc.querySelector('[data-edit2]'); if (e2) e2.onclick = () => editAccount(a.id);
      dc.querySelectorAll('a[data-id]').forEach((l) => (l.onclick = () => openRecord(l.dataset.id)));
      right.appendChild(dc);
      right.appendChild(lanesCard(a));
      wrap.appendChild(left); wrap.appendChild(right); body.appendChild(wrap);
    }

    // ----- Edit forms -----
    // ----- CSO / marketing pipelines (lanes) -----
    function addToLane(pid) {
      const P = PIPELINES[pid];
      const cand = L.accounts().filter((a) => !entry(a, pid) && (!ui.canEdit || ui.canEdit(a, 'crm_accounts'))).sort((x, y) => x.name.localeCompare(y.name, 'ko'));
      modal(tr(`Add to ${P.label}`, `${P.ko}에 추가`), `
        <div class="field full"><label>Account</label><select name="acc">${opt(cand.map((a) => [a.id, a.name + (a.nameEn ? ' · ' + a.nameEn : '')]), '')}</select>
          <span class="crm-note">Not listed? Create it first with “+ Account”, then add it here.</span></div>
        <div class="field"><label>Stage</label><select name="stage">${opt(P.stages.map((x) => [x.id, x.label]), P.stages[0].id)}</select></div>
        <div class="field"><label>Owner</label><select name="owner">${peopleOpts(P.defaultOwner)}</select></div>
        ${fld(P.valueLabel || 'Value (₩)', 'value', '')}
        ${P.packages ? `<div class="field"><label>Package</label><select name="pkg"><option value="">–</option>${opt(P.packages.map((x) => [x, x]), '')}</select></div>` : ''}`,
      (fd) => {
        const id = fd.get('acc'); if (!id) { ui.toast && ui.toast('Pick an account'); return false; }
        const a = store.get('crm_accounts', id); const st = P.stages.find((x) => x.id === fd.get('stage'));
        const ok = setLane(id, pid, { stage: fd.get('stage'), owner: fd.get('owner') || '', value: num(fd.get('value')), pkg: fd.get('pkg') || '', since: today() }, `Added to ${P.label} at ${st ? st.label : ''}`);
        if (ok) undoToast(`${a.name} added to ${P.label}`, () => setLane(id, pid, null, `Removed from ${P.label}`));
      }, { saveLabel: 'Add' });
    }
    function stepper(P, stage, can, attr) {
      const steps = P.stages.filter((x) => !x.lost); const ci = steps.findIndex((x) => x.id === stage); const cur = P.stages.find((x) => x.id === stage);
      return `<div class="crm-steps ${cur && cur.lost ? 'is-lost' : ''}">${steps.map((x, i) => `<button type="button" ${attr}="${x.id}" class="${i < ci ? 'past' : i === ci ? 'now' : ''} ${x.won ? 'won' : ''}" ${can ? '' : 'disabled'} title="${esc(x.label)}"><span>${esc(x.label)}</span></button>`).join('')}</div>`;
    }
    function lanesCard(a) {
      const can = !ui.canEdit || ui.canEdit(a, 'crm_accounts');
      const lanePids = Object.keys(PIPELINES).filter((k) => PIPELINES[k].lane);
      const inn = lanePids.filter((k) => entry(a, k)); const out = lanePids.filter((k) => !entry(a, k));
      const el = document.createElement('div'); el.className = 'card crm-side crm-lanes';
      el.innerHTML = `<div class="crm-card-h"><h3>${esc(tr('Other pipelines', '다른 파이프라인'))}</h3>${can && out.length ? `<select data-addp class="crm-addp"><option value="">${esc(tr('+ Add to…', '+ 추가…'))}</option>${out.map((k) => `<option value="${k}">${esc(tr(PIPELINES[k].label, PIPELINES[k].ko))}</option>`).join('')}</select>` : ''}</div>
        ${inn.length ? inn.map((k) => { const P = PIPELINES[k]; const e = entry(a, k); const cur = e.st; return `<form class="crm-lane" data-lane="${k}">
          <div class="crm-lane-h"><b>${esc(tr(P.label, P.ko))}</b>${cur && cur.lost ? `<span class="pill">${esc(cur.label)}</span>` : ''}${e.owner && ui.avatar ? ui.avatar(e.owner) : ''}</div>
          ${stepper(P, e.stage, can, 'data-lstep')}
          <div class="crm-lane-f"><label><span>${esc(tr('Owner', '담당'))}</span><select name="owner" ${can ? '' : 'disabled'}>${peopleOpts(e.owner)}</select></label>
            <label><span>${esc(tr('Value (₩)', '금액 (₩)'))}</span><input name="value" inputmode="numeric" value="${esc(e.value ?? '')}" ${can ? '' : 'disabled'}></label>
            ${P.packages ? `<label class="full"><span>${esc(tr('Package', '패키지'))}</span><select name="pkg" ${can ? '' : 'disabled'}><option value="">–</option>${opt(P.packages.map((x) => [x, x]), e.pkg)}</select></label>` : ''}</div>
          ${can ? `<div class="crm-lane-a"><button class="btn sm">${esc(tr('Save', '저장'))}</button><a data-rmlane>${esc(tr('Remove from this pipeline', '이 파이프라인에서 빼기'))}</a></div>` : ''}</form>`; }).join('')
        : `<div class="crm-empty sm">${esc(tr('Not a CSO partner or marketing client. Use “+ Add to…” if it is.', 'CSO 파트너나 마케팅 고객이 아닙니다. 해당되면 “+ 추가…”를 쓰세요.'))}</div>`}`;
      const ap = el.querySelector('[data-addp]');
      if (ap) ap.onchange = () => { const k = ap.value; if (!k) return; const P = PIPELINES[k]; if (setLane(a.id, k, { stage: P.stages[0].id, owner: P.defaultOwner, since: today() }, `Added to ${P.label} at ${P.stages[0].label}`)) undoToast(`Added to ${P.label}`, () => setLane(a.id, k, null, `Removed from ${P.label}`)); };
      el.querySelectorAll('form[data-lane]').forEach((f) => {
        const k = f.dataset.lane; const P = PIPELINES[k];
        f.querySelectorAll('[data-lstep]').forEach((b) => (b.onclick = () => setStage(a.id, b.dataset.lstep, k)));
        f.onsubmit = (ev) => { ev.preventDefault(); const fd = new FormData(f);
          const ok = setLane(a.id, k, { owner: fd.get('owner') || '', value: num(fd.get('value')), pkg: fd.get('pkg') || '' }, '');
          const prevLane = (a.lanes || {})[k]; if (ok) undoToast('Saved', () => setLane(a.id, k, prevLane, '')); };
        const rm = f.querySelector('[data-rmlane]');
        if (rm) rm.onclick = () => { const prevLane = (a.lanes || {})[k]; if (setLane(a.id, k, null, `Removed from ${P.label}`)) undoToast(`Removed from ${P.label}`, () => setLane(a.id, k, prevLane, `Added back to ${P.label}`)); };
      });
      return el;
    }
    // Delete an account with its contacts, activity and open next-action task. Admins: any account; members: their own.
    function deleteAccount(id) {
      const a = store.get('crm_accounts', id); if (!a) return false;
      if (ui.canEdit && !ui.canEdit(a, 'crm_accounts')) { ui.toast && ui.toast(`Only ${ui.ownerText ? ui.ownerText(a) : 'the owner'} or an admin can delete this account.`, 'bad'); return false; }
      const cs = L.contacts().filter((c) => c.accountId === id);
      const acts = L.acts().filter((x) => x.accountId === id);
      const invs = store.list('inv_invoices').filter((i) => i.accountId === id);
      const t = a.nextTaskId && store.get('tasks', a.nextTaskId);
      const parts = [`${cs.length} contact${cs.length === 1 ? '' : 's'}`, `${acts.length} activity entr${acts.length === 1 ? 'y' : 'ies'}`];
      if (t && t.status !== 'done') parts.push('its open next-action task');
      const msg = tr(`Delete ${a.name}?\n\nThis also deletes ${parts.join(', ')}. You can restore it from Accounts, Recently deleted, for ${TRASH_DAYS} days.${invs.length ? `\n\n${invs.length} invoice${invs.length === 1 ? '' : 's'} in the invoice checker will keep the name but no longer link here.` : ''}`,
        `${a.name}을(를) 삭제할까요?\n\n담당자 ${cs.length}명과 활동 ${acts.length}건${t && t.status !== 'done' ? ', 진행 중인 다음 할 일 작업' : ''}도 함께 삭제됩니다. ${TRASH_DAYS}일 동안 거래처 > 최근 삭제에서 복원할 수 있습니다.${invs.length ? `\n\n계산서 점검의 계산서 ${invs.length}건은 이름은 남지만 더 이상 이 거래처와 연결되지 않습니다.` : ''}`);
      if (!confirm(msg)) return false;
      const tid = 'trash_' + id + '_' + Date.now().toString(36);
      store.put('crm_trash', { id: tid, deletedAt: new Date().toISOString(), deletedBy: ctx.me || '', account: snap('crm_accounts', id), contacts: cs.map((c) => snap('crm_contacts', c.id)), acts: acts.map((x) => snap('crm_activities', x.id)), task: t && t.status !== 'done' ? snap('tasks', t.id) : null }, { raw: true });
      invs.forEach((i) => { if (!i.party) store.put('inv_invoices', { id: i.id, party: a.name }); });
      cs.forEach((c) => store.remove('crm_contacts', c.id, { raw: true }));
      acts.forEach((x) => store.remove('crm_activities', x.id, { raw: true }));
      if (t && t.status !== 'done') store.remove('tasks', t.id);
      store.remove('crm_accounts', id);
      undoToast(`Deleted ${a.name}. You can also restore it from Accounts, Recently deleted, for ${TRASH_DAYS} days.`, () => restoreFromTrash(tid));
      if (/^#\/?crm\//.test(location.hash)) history.replaceState(null, '', '#crm');
      state.tab = 'accounts'; state.record = null; render();
    }
    function editAccount(id) {
      const a = id ? snap('crm_accounts', id) : { type: 'clinic', pipeline: 'sales', stage: 'target', owner: PIPELINES.sales.defaultOwner };
      const before = id ? snap('crm_accounts', id) : null;
      const others = L.accounts().filter((x) => x.id !== id).sort((x, y) => x.name.localeCompare(y.name, 'ko'));
      const stageOpts = (pl, val) => (PIPELINES[pl] ? opt(PIPELINES[pl].stages.map((s) => [s.id, s.label]), val) : '<option value="">–</option>');
      modal(id ? 'Edit account' : 'New account', `
        ${fld('Name (Korean)', 'name', a.name, 'text', '')}${fld('Name (English)', 'nameEn', a.nameEn)}
        <div class="field"><label>Type</label><select name="type">${opt(TYPES, a.type)}</select></div>
        <div class="field"><label>Owner</label><select name="owner">${peopleOpts(a.owner)}</select></div>
        <div class="field"><label>Wholesale pipeline</label><select name="pipeline"><option value="">Not in a wholesale pipeline</option>${opt(PRIMARY_PIPES.map(([k, v]) => [k, v.label]), a.pipeline)}</select></div>
        <div class="field"><label>Stage</label><select name="stage">${stageOpts(a.pipeline, a.stage)}</select></div>
        ${fld('Region', 'region', a.region)}${fld('Expected opening date', 'openingDate', a.openingDate, 'date')}
        ${fld('Expected monthly revenue (₩)', 'expMonthly', a.expMonthly ?? '', 'text')}${fld('Actual monthly revenue (₩)', 'actualMonthly', a.actualMonthly ?? '', 'text')}
        ${fld('Trade start date', 'tradeStart', a.tradeStart, 'date')}
        <div class="field"><label>Referred by (account)</label><select name="referredBy"><option value="">–</option>${opt(others.map((x) => [x.id, x.name]), a.referredBy)}</select></div>
        ${fld('Referral source (free text)', 'referralNote', a.referralNote, 'text', 'full')}
        ${fld('요양기관번호', 'hiraNo', a.hiraNo)}${fld('사업자등록번호', 'bizNo', a.bizNo)}
        ${fld('Tags (comma separated)', 'tags', a.tags, 'text', 'full')}
        <div class="field full"><label>Notes</label><textarea name="notes">${esc(a.notes || '')}</textarea></div>`,
      (fd) => {
        const name = String(fd.get('name') || '').trim(); if (!name) { ui.toast && ui.toast('Name is required'); return false; }
        const prevStage = a.stage, prevPipe = a.pipeline;
        ['name', 'nameEn', 'type', 'owner', 'pipeline', 'stage', 'region', 'openingDate', 'tradeStart', 'referredBy', 'referralNote', 'hiraNo', 'bizNo', 'tags', 'notes'].forEach((k) => (a[k] = String(fd.get(k) ?? '').trim()));
        a.name = name; a.expMonthly = num(fd.get('expMonthly')); a.actualMonthly = num(fd.get('actualMonthly'));
        if (a.pipeline && PIPELINES[a.pipeline] && !PIPELINES[a.pipeline].stages.some((s) => s.id === a.stage)) a.stage = PIPELINES[a.pipeline].stages[0].id;
        if (!a.pipeline) a.stage = '';
        const saved = store.put('crm_accounts', a);
        if (!id) logActivity({ accountId: saved.id, type: 'note', by: a.owner, text: 'Account created' });
        else if (prevStage !== a.stage || prevPipe !== a.pipeline) logActivity({ accountId: saved.id, type: 'stage', by: a.owner, text: `Stage: ${prevStage || '–'} → ${(stageOf(a) || {}).label || a.stage || '–'}` });
        let note = '';
        if ((!id || prevStage !== a.stage || prevPipe !== a.pipeline) && saved.stage === a.stage) {
          const pf = PIPELINES[prevPipe]; note = checklistAfterStage(saved, pf && pf.stages.find((x) => x.id === prevStage), stageOf(saved));
        }
        if (saved.name !== a.name) return; // not allowed: store.put explained why
        if (!id) { openRecord(saved.id); undoToast(`Created ${a.name}`, () => { store.remove('crm_accounts', saved.id, { raw: true }); store.list('crm_activities').filter((x) => x.accountId === saved.id).forEach((x) => store.remove('crm_activities', x.id, { raw: true })); state.tab = 'accounts'; state.record = null; history.replaceState(null, '', '#crm'); render(); }); }
        else undoToast(`Saved ${a.name}.${note}`, () => {
          const stageBack = before.stage !== saved.stage || before.pipeline !== saved.pipeline;
          restoreRow('crm_accounts', id, before);
          if (stageBack) { const pf = PIPELINES[saved.pipeline]; checklistAfterStage(store.get('crm_accounts', id), pf && pf.stages.find((x) => x.id === saved.stage), stageOf(before)); }
        });
      }, id ? { extra: { label: 'Delete account', onClick: () => deleteAccount(id) } } : {});
      // keep stage list in sync with pipeline choice
      const f = document.querySelector('.crm-modal');
      f.querySelector('[name=pipeline]').onchange = (e) => { f.querySelector('[name=stage]').innerHTML = stageOpts(e.target.value, ''); if (PIPELINES[e.target.value] && !f.querySelector('[name=owner]').value) f.querySelector('[name=owner]').value = PIPELINES[e.target.value].defaultOwner; };
    }
    function editContact(id, accountId) {
      const c = id ? snap('crm_contacts', id) : { accountId: accountId || '' }; const cBefore = id ? snap('crm_contacts', id) : null;
      const accs = L.accounts().sort((x, y) => x.name.localeCompare(y.name, 'ko'));
      modal(id ? 'Edit contact' : 'New contact', `
        ${fld('Name', 'name', c.name)}${fld('Title (e.g. 원장, 실장, 담당자)', 'title', c.title)}
        <div class="field full"><label>Account</label><select name="accountId"><option value="">–</option>${opt(accs.map((x) => [x.id, x.name]), c.accountId)}</select></div>
        ${fld('Phone', 'phone', c.phone, 'tel')}${fld('Email', 'email', c.email, 'email')}
        <div class="field full"><label>Notes</label><textarea name="notes">${esc(c.notes || '')}</textarea></div>`,
      (fd) => {
        const name = String(fd.get('name') || '').trim(); if (!name) { ui.toast && ui.toast('Name is required'); return false; }
        ['name', 'title', 'accountId', 'phone', 'email', 'notes'].forEach((k) => (c[k] = String(fd.get(k) ?? '').trim()));
        const sc = store.put('crm_contacts', c);
        if (sc.name === c.name) undoToast(id ? `Saved ${c.name}` : `Added ${c.name}`, () => (id ? restoreRow('crm_contacts', id, cBefore) : store.remove('crm_contacts', sc.id, { raw: true })));
      }, id ? { extra: { label: 'Delete contact', onClick: () => { const old = snap('crm_contacts', id); store.remove('crm_contacts', id); if (!store.get('crm_contacts', id)) undoToast(`Deleted ${c.name}`, () => store.put('crm_contacts', old, { raw: true })); } } } : {});
    }

    const unsubs = ['crm_accounts', 'crm_contacts', 'crm_activities', 'crm_review', 'crm_trash', 'pb_runs', 'tasks'].map((coll) => store.on(coll, () => {
      if (document.activeElement && root.contains(document.activeElement) && document.activeElement.matches('input,textarea') && document.activeElement.value) return; // don't clobber typing
      renderBody();
    }));
    render();
    return () => { unsubs.forEach((u) => u && u()); root.remove(); };
  }

  // ---------- sample data (GUESS: accounts from strategy brief Section 08; revenue figures intentionally blank) ----------
  const S = (id, o) => Object.assign({ id, type: 'clinic' }, o);
  const dd = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10); // sample dates move with today
  const sample = {
    crm_accounts: [
      S('acc_yonsei_our', { name: '연세아우어정신건강의학과', nameEn: 'Yonsei Our Psychiatry', pipeline: 'sales', stage: 'trading', owner: 'gscho', notes: 'Current customer (strategy brief, Dec 2026).' }),
      S('acc_maeum', { name: '연세마음똑똑정신건강의학과', nameEn: 'Yonsei Maeum Ttokttok Psychiatry', pipeline: 'sales', stage: 'trading', owner: 'gscho', lanes: { marketing: { stage: 'delivery', owner: 'cspark', pkg: 'Clinic Growth' } }, tags: 'Equity Partners marketing client', notes: 'Current customer. Huguenot Equity Partners also runs their advertising: keep supply terms independent of marketing services.' }),
      S('acc_malgeun', { name: '맑은마음정신건강의학과', nameEn: 'Malgeun Maeum Psychiatry', pipeline: 'sales', stage: 'trading', owner: 'gscho', notes: 'Current customer.' }),
      S('acc_songjung', { name: '송정스카이의원', nameEn: 'Songjung Sky Clinic', pipeline: 'opening', stage: 'proposal', owner: 'jwsong', nextAction: 'Follow up on supply proposal (sample)', nextDue: dd(4), notes: 'Planned account. GUESS: linked to 송정은 원장 opening support; confirm.' }),
      S('acc_yeouido', { name: '여의도 친근한 의원', nameEn: 'Yeouido Friendly Clinic', pipeline: 'sales', stage: 'negotiating', owner: 'gscho', region: '여의도', nextAction: 'Send revised supply terms (sample)', nextDue: dd(-1), notes: 'Planned account (not yet contracted).' }),
      S('acc_seolleung', { name: '선릉숲정신건강의학과', nameEn: 'Seolleung Forest Psychiatry', pipeline: 'sales', stage: 'negotiating', owner: 'gscho', region: '선릉', nextAction: 'Visit 원장 with price list (sample)', nextDue: dd(2), notes: 'Planned account (not yet contracted).' }),
      S('acc_chae', { name: '채정호정신건강의학과', nameEn: 'Chae Jeongho Psychiatry', pipeline: 'sales', stage: 'negotiating', owner: 'gscho', notes: 'Planned account (not yet contracted).' }),
      S('acc_oh', { name: '오강섭정신건강의학과', nameEn: 'Oh Kangseop Psychiatry', pipeline: 'sales', stage: 'negotiating', owner: 'gscho', notes: 'Planned account (not yet contracted).' }),
      S('acc_lee_open', { name: '이충헌 원장 개원 (예정)', nameEn: 'Dr. Lee Chungheon opening', pipeline: 'opening', stage: 'lead', owner: 'jwsong', nextAction: 'First call to confirm opening date (sample)', nextDue: dd(6), referredBy: 'acc_songjung', notes: 'Referred by 송정은 원장. A referral is not a confirmed deal.' }),
      S('acc_ahn_open', { name: '안재은 원장 개원 (예정)', nameEn: 'Dr. Ahn Jaeeun opening', pipeline: 'opening', stage: 'lead', owner: 'jwsong', referredBy: 'acc_songjung', notes: 'Referred by 송정은 원장. A referral is not a confirmed deal.' }),
      S('acc_regen', { name: '리젠에스신경외과의원', nameEn: 'Regen S Neurosurgery Clinic', pipeline: '', stage: '', owner: 'jwsong', lanes: { marketing: { stage: 'delivery', owner: 'cspark' } }, notes: 'Huguenot Equity Partners advertising client (strategy brief). Not a wholesale account.' }),
      S('acc_wonjin', { name: '원진메디팜', nameEn: 'Wonjin Medipharm', type: 'warehouse', pipeline: '', stage: '', owner: 'sklee', notes: 'Outsourced warehouse (3PL). Monthly storage fee invoices.' }),
      S('acc_yongma', { name: '용마', nameEn: 'Yongma Logistics', type: 'logistics', pipeline: '', stage: '', owner: 'sklee', notes: 'Delivery and return pickups.' }),
    ],
    crm_contacts: [
      { id: 'con_song', name: '송정은', title: '원장', accountId: 'acc_songjung', notes: 'Referred 이충헌, 안재은 원장.' },
      { id: 'con_lee', name: '이충헌', title: '원장 (개원 예정)', accountId: 'acc_lee_open' },
      { id: 'con_ahn', name: '안재은', title: '원장 (개원 예정)', accountId: 'acc_ahn_open' },
    ],
    crm_activities: [
      { id: 'act_s1', accountId: 'acc_lee_open', type: 'note', date: '2026-12-01', by: 'jwsong', text: 'Referral received from 송정은 원장 (sample entry).' },
      { id: 'act_s2', accountId: 'acc_ahn_open', type: 'note', date: '2026-12-01', by: 'jwsong', text: 'Referral received from 송정은 원장 (sample entry).' },
      { id: 'act_s3', accountId: 'acc_yeouido', type: 'visit', date: dd(-3), by: 'gscho', text: 'Met 원장 at the clinic. Interested, wants delivery twice a week (sample entry).' },
      { id: 'act_s4', accountId: 'acc_seolleung', type: 'call', date: dd(-1), by: 'gscho', text: 'Booked a visit for later this week (sample entry).' },
      { id: 'act_s5', accountId: 'acc_songjung', type: 'meeting', date: dd(-2), contactId: 'con_song', by: 'jwsong', text: 'Walked through the supply proposal with 송정은 원장 (sample entry).' },
      { id: 'act_s6', accountId: 'acc_maeum', type: 'order', date: dd(0), by: 'gscho', text: 'Weekly order placed through SIMS (sample entry).' },
    ],
  };

  window.HHOS && window.HHOS.register({ id: 'crm', label: 'CRM', group: 'Sales & finance', order: 10, mount, sample, PIPELINES });
})();
