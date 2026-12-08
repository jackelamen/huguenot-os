/* Huguenot OS · Invoice checker module
   Checks receivable (매출) and payable (매입) invoices for duplicates, wrong amounts
   (line math, subtotal, VAT, total, contract price) and overdue or mismatched payments.
   Classic script. Registers with HHOS.register. Collections: inv_invoices, inv_prices, inv_settings.
   Items marked GUESS are first-version assumptions to confirm with Jack. */
(function () {
  'use strict';

  // GUESS defaults: confirm real payment terms and tolerances with the team.
  const DEFAULTS = {
    id: 'settings',
    tolerance: 10,          // ₩ rounding tolerance for VAT/total comparisons
    vatRate: 0.1,           // Korean VAT 10%
    dupWindowDays: 7,       // same party + same total within N days = possible duplicate
    arTerms: 'eonm',        // receivables due: 'eonm' = end of next month, or a number of days
    apTerms: 'eonm',        // payables due
    dueSoonDays: 7,
    coSignAbove: null,      // ₩ payable total that needs 송정우 co-sign (decided 7 Dec 2026; amount TBD)
  };
  const SEV = { bad: 'Problem', warn: 'Check', info: 'Note' };

  let ui, store, people;
  const esc = (s) => (ui && ui.esc ? ui.esc(s) : String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const krw = (n) => (n == null || n === '' || isNaN(n) ? '–' : '₩' + Math.round(Number(n)).toLocaleString('ko-KR'));
  const today = () => new Date().toISOString().slice(0, 10);
  const num = (v) => { if (v == null || v === '') return null; const n = Number(String(v).replace(/[₩,\s원]/g, '')); return isNaN(n) ? null : n; };
  const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const days = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
  const eonm = (d) => { const x = new Date(d + 'T00:00:00Z'); const e = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 2, 0)); return e.toISOString().slice(0, 10); };
  const norm = (s) => String(s ?? '').toLowerCase().replace(/[\s\-_/.#]/g, '');
  const trR = (en, ko) => (window.HHOS_I18N && window.HHOS_I18N.lang === 'ko' ? ko : en);
  const dirLabel = (d) => (d === 'ap' ? trR('Payable', '매입') : trR('Receivable', '매출'));


  const INV_QUESTIONS = [
    { id: 'arTerms', ko: '병·의원(매출처)의 결제 조건은 어떻게 되나요? 거래처마다 다른가요? (현재 기본값: 익월 말일)', en: 'What payment terms do clinics have? Do they differ by clinic? (Current default: end of next month)' },
    { id: 'apTerms', ko: '제약사·매입처, 원진메디팜, 용마에 대한 지급 조건은 어떻게 되나요? (현재 기본값: 익월 말일)', en: 'What payment terms do suppliers, Wonjin Medipharm and Yongma give us? (Current default: end of next month)' },
    { id: 'files', ko: 'SIMS 매출·매입 내보내기 파일과 국민은행 입금내역 파일 샘플을 공유해 주실 수 있나요? 열 이름을 맞춰 자동으로 불러오겠습니다.', en: 'Can you share a sample SIMS sales/purchase export and a Kookmin Bank deposit export? We will map the columns so they import automatically.' },
    { id: 'cosign', ko: '송정우 이사의 공동 결재가 필요한 지급 기준 금액은 얼마인가요?', en: 'Above what amount does a supplier payment need Jungwoo Song to co-sign? The checker will flag those payables.' },
  ];

  // ---------- review questions for 광수 / 정우 (answers saved in the OS) ----------
  function reviewCard(coll, title, qs) {
    const doc = store.get(coll, 'review') || { id: 'review', answers: {} };
    const open = qs.filter((q) => !String((doc.answers || {})[q.id] || '').trim()).length;
    const el = document.createElement('details'); el.className = 'card'; el.open = false; el.style.marginBottom = '14px';
    el.innerHTML = `<summary style="cursor:pointer;font-weight:600">${esc(title)} ${open ? `<span class="pill warn">${esc(trR(open + ' unanswered', open + '개 미답변'))}</span>` : `<span class="pill ok">${esc(trR('Answered', '답변 완료'))}</span>`}</summary>
      <p style="font-size:12px;color:var(--muted);margin:8px 0 0">${esc(trR('The first version uses guesses. Answer below and we will update it.', '첫 버전은 추정값으로 설정되어 있습니다. 아래에 답을 남겨 주시면 반영하겠습니다.'))}</p>
      ${qs.map((q) => `<div style="margin-top:12px;display:flex;flex-direction:column;gap:4px"><div style="font-size:14px"><b>${esc(trR(q.en, q.ko))}</b></div>
        <textarea data-q="${esc(q.id)}" style="font:inherit;padding:7px 9px;border:1px solid var(--line);border-radius:6px;background:var(--panel);color:var(--ink);min-height:54px;resize:vertical">${esc((doc.answers || {})[q.id] || '')}</textarea></div>`).join('')}
      <div class="row" style="margin-top:10px;align-items:center"><select data-by style="font:inherit;padding:6px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink);width:auto"><option value="">${esc(trR('Answered by', '답변자'))}</option>${people.map((p) => `<option value="${esc(p.id)}"${p.id === doc.by ? ' selected' : ''}>${esc(p.ko || p.name)}</option>`).join('')}</select>
        <button class="btn" data-save>${esc(trR('Save answers', '답변 저장'))}</button>${doc.updatedAt ? `<span style="font-size:12px;color:var(--muted)">${esc(trR('Last saved', '마지막 저장'))} ${esc(String(doc.updatedAt).slice(0, 10))}</span>` : ''}</div>`;
    el.querySelector('[data-save]').onclick = () => {
      doc.answers = Object.assign({}, doc.answers); el.querySelectorAll('[data-q]').forEach((t) => (doc.answers[t.dataset.q] = t.value.trim()));
      doc.by = el.querySelector('[data-by]').value; store.put(coll, doc); ui.toast && ui.toast(trR('Answers saved', '답변을 저장했습니다'));
    };
    return el;
  }

  function settings() { return Object.assign({}, DEFAULTS, store.get('inv_settings', 'settings') || {}); }
  function partyName(inv) {
    const a = inv.accountId && store.get('crm_accounts', inv.accountId);
    return a ? a.name : inv.party || '';
  }
  const partyKey = (inv) => inv.accountId || norm(inv.party);
  function dueOf(inv, s) {
    if (inv.dueDate) return inv.dueDate;
    if (!inv.issueDate) return '';
    const t = inv.dir === 'ap' ? s.apTerms : s.arTerms;
    return t === 'eonm' ? eonm(inv.issueDate) : addDays(inv.issueDate, Number(t) || 30);
  }
  const balance = (inv) => (num(inv.total) || 0) - (num(inv.paid) || 0);

  // ---------- the checker ----------
  function priceFor(prices, inv, product) {
    const p = norm(product); if (!p) return null;
    const cands = prices.filter((r) => norm(r.product) === p && (r.dir || 'ap') === inv.dir && (!r.effectiveFrom || !inv.issueDate || r.effectiveFrom <= inv.issueDate)
      && (!r.accountId && !r.party || (r.accountId && r.accountId === inv.accountId) || (r.party && norm(r.party) === norm(partyName(inv)))));
    cands.sort((a, b) => ((b.accountId || b.party) ? 1 : 0) - ((a.accountId || a.party) ? 1 : 0) || String(b.effectiveFrom || '').localeCompare(String(a.effectiveFrom || '')));
    return cands[0] || null;
  }

  function checkAll(invoices, prices, s, t) {
    const out = new Map();
    const tol = Number(s.tolerance) || 0;
    const byNum = new Map(); const byParty = new Map();
    invoices.forEach((inv) => {
      if (inv.void) return;
      if (inv.number) { const k = inv.dir + '|' + partyKey(inv) + '|' + norm(inv.number); (byNum.get(k) || byNum.set(k, []).get(k)).push(inv); }
      const pk = inv.dir + '|' + partyKey(inv); (byParty.get(pk) || byParty.set(pk, []).get(pk)).push(inv);
    });
    invoices.forEach((inv) => {
      const f = []; const add = (code, sev, msg) => f.push({ code, sev, msg });
      if (inv.void) { out.set(inv.id, f); return; }
      // missing basics
      if (!inv.number) add('MISSING_NO', 'warn', 'No invoice number. Duplicates are harder to catch.');
      if (num(inv.total) == null) add('MISSING_TOTAL', 'warn', 'No total amount entered.');
      // duplicates
      if (inv.number) {
        const same = byNum.get(inv.dir + '|' + partyKey(inv) + '|' + norm(inv.number)).filter((x) => x.id !== inv.id);
        if (same.length) add('DUP_NUMBER', 'bad', `Same invoice number ${inv.number} from ${partyName(inv)} appears ${same.length + 1} times.`);
      }
      if (num(inv.total) && inv.issueDate) {
        const near = byParty.get(inv.dir + '|' + partyKey(inv)).filter((x) => x.id !== inv.id && num(x.total) === num(inv.total) && x.issueDate
          && Math.abs(days(x.issueDate, inv.issueDate)) <= s.dupWindowDays && !(x.number && inv.number && norm(x.number) === norm(inv.number)));
        if (near.length) add('DUP_LIKELY', 'warn', `Same amount ${krw(inv.total)} from ${partyName(inv)} within ${s.dupWindowDays} days (${near.map((x) => x.number || x.issueDate).join(', ')}). Possible double billing.`);
      }
      // amounts
      const lines = Array.isArray(inv.lines) ? inv.lines.filter((l) => l && (l.product || l.qty || l.unit || l.amount)) : [];
      let lineSum = 0;
      lines.forEach((l, i) => {
        const q = num(l.qty), u = num(l.unit), a = num(l.amount);
        const amt = a != null ? a : q != null && u != null ? q * u : 0; lineSum += amt;
        if (q != null && u != null && a != null && Math.abs(q * u - a) > tol) add('LINE_MATH', 'bad', `Line ${i + 1} (${l.product || 'item'}): ${q} × ${krw(u)} = ${krw(q * u)}, but the line says ${krw(a)}.`);
        const p = u != null && priceFor(prices, inv, l.product);
        if (p && num(p.unit) != null && Math.abs(num(p.unit) - u) > 0.5) {
          const diff = q != null ? (u - num(p.unit)) * q : null;
          add('PRICE', inv.dir === 'ap' && u > num(p.unit) ? 'bad' : 'warn', `Line ${i + 1} (${l.product}): unit price ${krw(u)} vs contract ${krw(p.unit)}${p.effectiveFrom ? ' from ' + p.effectiveFrom : ''}${diff != null ? ` (difference ${krw(diff)})` : ''}.`);
        }
      });
      const supply = num(inv.supply), vat = num(inv.vat), total = num(inv.total);
      if (lines.length && supply != null && Math.abs(lineSum - supply) > tol) add('SUBTOTAL', 'bad', `Lines add up to ${krw(lineSum)} but the supply amount (공급가액) is ${krw(supply)}.`);
      const base = supply != null ? supply : lines.length ? lineSum : null;
      if (base != null && vat != null && Math.abs(base * s.vatRate - vat) > tol) add('VAT', 'warn', `VAT (세액) is ${krw(vat)}; ${Math.round(s.vatRate * 100)}% of ${krw(base)} is ${krw(Math.floor(base * s.vatRate))}.`);
      if (base != null && vat != null && total != null && Math.abs(base + vat - total) > tol) add('TOTAL', 'bad', `Supply ${krw(base)} + VAT ${krw(vat)} = ${krw(base + vat)}, but the total says ${krw(total)}.`);
      // payment / due
      const due = dueOf(inv, s); const bal = balance(inv); const paid = num(inv.paid) || 0;
      if (!inv.dueDate && due && total != null && bal > tol) add('NO_DUE', 'info', `No due date on file. Assuming ${due} (default terms).`);
      if (total != null && paid > total + tol) add('OVERPAID', 'warn', `Paid ${krw(paid)} is more than the total ${krw(total)} by ${krw(paid - total)}.`);
      if (total != null && bal > tol) {
        if (due && due < t) { const late = days(due, t); add('OVERDUE', late > 30 ? 'bad' : 'warn', `${inv.dir === 'ap' ? 'We owe' : 'They owe'} ${krw(bal)}, ${late} days past due (${due}).`); }
        else if (inv.dir === 'ap' && due && days(t, due) <= s.dueSoonDays) add('DUE_SOON', 'info', `Payment of ${krw(bal)} due ${due}.`);
        if (inv.dir === 'ap' && s.coSignAbove && total > s.coSignAbove) add('COSIGN', 'info', `Over ${krw(s.coSignAbove)}: needs 조광수 approval and 송정우 co-sign before payment.`);
        if (paid > 0) add('PARTIAL', 'info', `Partly paid: ${krw(paid)} received, ${krw(bal)} still open.`);
      }
      const dis = inv.dismissed || {};
      out.set(inv.id, f.map((x) => Object.assign(x, { dismissed: !!dis[x.code] })));
    });
    return out;
  }

  function status(inv, s, t) {
    if (inv.void) return ['Void', ''];
    const total = num(inv.total); const bal = balance(inv);
    if (total != null && bal <= (Number(s.tolerance) || 0)) return ['Paid', 'ok'];
    const due = dueOf(inv, s);
    if (due && due < t) return ['Overdue', 'bad'];
    if ((num(inv.paid) || 0) > 0) return ['Part paid', 'warn'];
    return ['Open', ''];
  }

  // ---------- CSS ----------
  function injectCSS() {
    if (document.getElementById('inv-css')) return;
    const s = document.createElement('style'); s.id = 'inv-css';
    s.textContent = `
.inv{display:flex;flex-direction:column;gap:16px}
.inv-top{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.inv-top h2{margin:0;font:600 30px/1.1 var(--display);margin-right:auto}
.inv-tabs{display:flex;gap:4px;border-bottom:1px solid var(--line);flex-wrap:wrap}
.inv-tabs button{background:none;border:0;padding:8px 12px;cursor:pointer;color:var(--muted);font:inherit;border-bottom:2px solid transparent;margin-bottom:-1px}
.inv-tabs button.on{color:var(--ink);border-bottom-color:var(--accent);font-weight:600}
.inv-kpis{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);background:var(--panel);border:1px solid var(--line);border-radius:var(--radius)}
.inv-kpi{padding:12px 16px;border-left:1px solid var(--line);display:flex;flex-direction:column;gap:2px}
.inv-kpi:first-child{border-left:0}
.inv-kpi b{display:block;font:600 24px/1.15 var(--display);font-variant-numeric:tabular-nums}
.inv-kpi span{color:var(--muted);font-size:12px}.inv-kpi b span{font-size:inherit}
@media(max-width:1200px){.inv-kpi b{font-size:20px}}
@media(max-width:900px){.inv-kpis{grid-auto-flow:row;grid-template-columns:1fr 1fr}.inv-kpi{border-left:0;border-top:1px solid var(--line)}}
.inv-flag{display:grid;grid-template-columns:auto 1fr auto;gap:12px;align-items:center;padding:12px 16px;border-top:1px solid var(--line);background:var(--panel)}
.inv-flag.bad,.inv-flag.warn,.inv-flag.info{border-left:0}
.inv-list[data-l]{gap:0;background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);overflow:hidden;box-shadow:var(--lift)}
.inv-group{padding:10px 16px 6px;font-size:12px;font-weight:600;border-top:1px solid var(--line);background:var(--bg)}.inv-group:first-child{border-top:0}
.inv-group.bad{color:var(--bad)}.inv-group.warn{color:var(--warn)}.inv-group.info{color:var(--muted)}
.inv-group+.inv-flag{border-top:0}
.inv-list:not([data-l]) .inv-flag{border:1px solid var(--line);border-radius:10px}
.inv-list[data-l]>.btn{margin:8px 16px 12px;align-self:flex-start}
.inv-list[data-l]>.empty{border:0}
.inv-dot{width:8px;height:8px;border-radius:50%;background:var(--line)}.inv-flag.bad .inv-dot{background:var(--bad)}.inv-flag.warn .inv-dot{background:var(--warn)}
.inv-row-main{all:unset;cursor:pointer;display:flex;flex-direction:column;gap:3px;min-width:0}.inv-row-main:hover .t{text-decoration:underline;text-underline-offset:3px}.inv-row-main:focus-visible{outline:2px solid var(--sky);outline-offset:4px;border-radius:4px}
.inv-flag .t{font-size:14px;color:var(--ink)}
.inv-sum{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:4px}
.inv-fig{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:18px 22px;display:flex;flex-direction:column;gap:4px;box-shadow:var(--lift)}
.inv-fig .l{font-size:13px;color:var(--muted)}.inv-fig b{font:650 30px/1.1 var(--display);font-variant-numeric:tabular-nums;letter-spacing:-.01em}
.inv-fig .s{font-size:13px;color:var(--muted)}.inv-fig .s.bad{color:var(--bad);font-weight:600}
.inv-lh{margin:22px 0 10px;align-items:baseline;gap:10px}.inv-lh h3{margin:0;font-size:16px}
.inv-c{font-size:13px;font-weight:600}.inv-c.bad{color:var(--bad)}.inv-c.warn{color:var(--warn)}
@media(max-width:700px){.inv-sum{grid-template-columns:1fr}}
.inv-bar{gap:10px;align-items:center;margin-bottom:14px;flex-wrap:wrap}
.inv-chips{display:flex;gap:6px;flex-wrap:wrap}.inv-chips button{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);background:var(--panel);border-radius:999px;padding:4px 11px;font:inherit;font-size:13px;color:var(--ink);cursor:pointer}
.inv-chips button em,.seg button em{font-style:normal;color:var(--muted);font-size:12px}.inv-chips button.on{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
.inv-sd{width:8px;height:8px;border-radius:50%;background:var(--line-2);display:inline-block;flex:none}.inv-sd.bad{background:var(--bad)}.inv-sd.warn{background:var(--warn)}.inv-sd.ok{background:var(--ok)}
.inv-grp{margin-bottom:22px}.inv-gh{display:flex;align-items:center;gap:8px;margin:0 4px 8px;font-size:14px}.inv-gh span{color:var(--muted);font-size:13px}.inv-gh .inv-gh-sum{margin-left:auto;color:var(--ink);font-weight:600;font-variant-numeric:tabular-nums}
.inv-rows{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--lift);overflow:hidden}
.inv-r,.inv-pr{all:unset;box-sizing:border-box;display:grid;grid-template-columns:76px minmax(0,1.6fr) minmax(0,1fr) 110px 150px;gap:14px;align-items:center;width:100%;padding:13px 18px;border-top:1px solid var(--line);cursor:pointer}
.inv-pr{grid-template-columns:76px minmax(0,1.6fr) minmax(0,1fr) 150px}
.inv-r:first-child,.inv-pr:first-child{border-top:0}.inv-r:hover,.inv-pr:hover{background:var(--panel2)}.inv-r:focus-visible,.inv-pr:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.inv-tag{justify-self:start;font-size:12px;font-weight:600;padding:2px 8px;border-radius:6px}.inv-tag.ar{background:var(--sky-soft);color:var(--sky)}.inv-tag.ap{background:var(--accent-soft);color:var(--accent)}
.inv-r-m{display:flex;flex-direction:column;gap:2px;min-width:0}.inv-r-m b{font-weight:600;font-size:14.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.inv-r-m small,.inv-r-d small,.inv-r-a small,.inv-pr-h small{color:var(--muted);font-size:12.5px}
.inv-r-d{display:flex;flex-direction:column;gap:2px}.inv-r-d b{font-weight:500;font-size:13.5px}.inv-r-d b.bad{color:var(--bad);font-weight:650}.inv-r-d b.warn{color:var(--warn);font-weight:600}
.inv-r-f{display:flex;align-items:center;gap:6px;font-size:13px;color:var(--muted)}
.inv-r-a{display:flex;flex-direction:column;align-items:flex-end;gap:2px}.inv-r-a b{font:650 16px/1.2 var(--display);font-variant-numeric:tabular-nums}
.inv-pr-h{display:flex;flex-direction:column;gap:2px}.inv-pr-h small.nx{color:var(--accent);font-weight:600}
.inv-hint{margin:0;color:var(--muted);font-size:13.5px;max-width:720px}
.inv-age-grid{display:grid;grid-template-columns:1fr 1fr;gap:18px}
.inv-age{display:flex;flex-direction:column;gap:14px}.inv-age-h{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}.inv-age-h h3{margin:0 0 2px;font-size:16px}.inv-age-h>b{font:650 26px/1.1 var(--display);font-variant-numeric:tabular-nums}
.inv-age-k{font-size:13px;color:var(--muted)}.inv-age-k.bad{color:var(--bad);font-weight:600}
.inv-stack{display:flex;height:10px;border-radius:6px;overflow:hidden;background:var(--panel2);gap:2px}.inv-stack i{display:block;height:100%;min-width:3px}
.b0{background:var(--sky)}.b1{background:#e0a21b}.b2{background:#e46f2c}.b3{background:var(--bad)}.b4{background:#7d1b12}
.inv-legend{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:12.5px;color:var(--muted)}.inv-legend span{display:inline-flex;align-items:center;gap:6px}.inv-legend i{width:8px;height:8px;border-radius:2px}.inv-legend b{color:var(--ink);font-weight:600;font-variant-numeric:tabular-nums}.inv-legend .z{opacity:.55}
.inv-age-rows{border-top:1px solid var(--line)}.inv-age-th,.inv-age-r{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) 120px;gap:14px;align-items:center}
.inv-age-th{font-size:12px;color:var(--muted);padding:10px 0 4px}.inv-age-th span:last-child{text-align:right}
.inv-age-r{padding:10px 0;border-top:1px solid var(--line)}.inv-age-th+.inv-age-r{border-top:0}.inv-age-r .nm{display:flex;flex-direction:column;min-width:0}.inv-age-r .nm b{font-weight:600;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.inv-age-r .nm small{font-size:12px;color:var(--muted)}.inv-age-r .nm small.bad{color:var(--bad);font-weight:600}
.inv-age-r .am{text-align:right;font-weight:650;font-variant-numeric:tabular-nums}.inv-age-r .inv-stack{height:8px}
@media(max-width:1100px){.inv-age-grid{grid-template-columns:1fr}}
@media(max-width:760px){.inv-r{grid-template-columns:auto minmax(0,1fr) auto}.inv-r .inv-r-d,.inv-r .inv-r-f{grid-column:2}.inv-r .inv-r-a{grid-row:1;grid-column:3}.inv-pr{grid-template-columns:auto minmax(0,1fr) auto}.inv-pr .inv-pr-h{grid-column:2}.inv-pr .inv-r-a{grid-row:1;grid-column:3}}
@media(max-width:600px){.inv-flag{grid-template-columns:auto minmax(0,1fr)}.inv-flag>:last-child{grid-column:2}}.inv-flag .s{font-size:12px;color:var(--muted)}
.inv-list{display:flex;flex-direction:column;gap:8px}
.inv table.tbl td.n,.inv table.tbl th.n{text-align:right;font-variant-numeric:tabular-nums}
.inv table.tbl tr.clk{cursor:pointer}.inv table.tbl tr.clk:hover td{background:color-mix(in srgb,var(--accent) 6%,transparent)}
.inv-wrap{overflow-x:auto}
.inv-note{font-size:12px;color:var(--muted)}
.inv-bg{position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:90;display:grid;place-items:center;padding:16px}
.inv-modal{background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:var(--radius);width:min(860px,100%);max-height:92vh;overflow:auto;padding:18px;display:flex;flex-direction:column;gap:12px}
.inv-modal h3{margin:0}
.inv-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}
.inv-g .field,.inv-set .field{display:flex;flex-direction:column;gap:4px}
.inv label{font-size:12px;color:var(--muted)}
.inv-modal label{font-size:12px;color:var(--muted)}
.inv input,.inv select,.inv textarea,.inv-modal input,.inv-modal select,.inv-modal textarea{font:inherit;padding:7px 9px;border:1px solid var(--line-2);border-radius:var(--r-sm);background:var(--panel);color:var(--ink);box-sizing:border-box;width:100%}
.inv-lines input{padding:5px 7px}
.inv-lines td{padding:3px}
.inv-modal .acts{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}
.inv-drop{border:2px dashed var(--line-2);border-radius:var(--radius);padding:30px 22px;text-align:center;color:var(--muted);display:flex;flex-direction:column;gap:4px;background:var(--panel2)}.inv-drop b{color:var(--ink);font-size:15px}.inv-drop.on{border-color:var(--accent);background:var(--accent-soft)}
.inv-pick{color:var(--accent);cursor:pointer;font-weight:600}
.inv-imp{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:18px;align-items:start}.inv-imp-side h3{margin:0 0 8px;font-size:15px}.inv-imp-side p{font-size:13.5px;margin:0 0 10px}
.inv-hdrs{display:flex;flex-wrap:wrap;gap:6px}.inv-hdrs span{font-size:12.5px;background:var(--panel2);border:1px solid var(--line);border-radius:6px;padding:2px 7px}
@media(max-width:900px){.inv-imp{grid-template-columns:1fr}}
.inv-drop.on{border-color:var(--accent);color:var(--ink)}
.inv-setf{display:flex;flex-direction:column;gap:16px;max-width:860px}.inv-setf h3{margin:0 0 6px;font-size:16px}
.inv-sr{display:grid;grid-template-columns:minmax(0,1fr) 220px;gap:20px;align-items:center;padding:14px 0;border-top:1px solid var(--line)}.inv-setf h3+.inv-sr{border-top:0}
.inv-sr b{display:block;font-weight:600;font-size:14px}.inv-sr small{color:var(--muted);font-size:13px}
.inv-u{display:flex;align-items:center;gap:8px}.inv-u em{font-style:normal;color:var(--muted);font-size:13px;min-width:26px}
@media(max-width:640px){.inv-sr{grid-template-columns:1fr}}
.inv textarea.csv{min-height:140px;font-family:ui-monospace,monospace;font-size:12px}
`;
    document.head.appendChild(s);
  }

  // ---------- CSV ----------
  function parseCSV(text) {
    const rows = []; let row = []; let f = ''; let q = false;
    text = String(text).replace(/^﻿/, '');
    const delim = (text.split('\n')[0].match(/\t/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? '\t' : ',';
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === delim) { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some((x) => x.trim() !== '')) rows.push(row); row = []; }
      else f += c;
    }
    row.push(f); if (row.some((x) => x.trim() !== '')) rows.push(row);
    if (rows.length < 2) return [];
    const head = rows[0].map((h) => h.trim());
    return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
  }
  // Column aliases: English template headers plus common Korean ones (GUESS: real SIMS export headers may differ)
  const COLS = {
    dir: ['direction', 'type', '구분', '매출/매입'], number: ['invoice_no', 'number', 'invoice', '번호', '명세서번호', '전표번호', '세금계산서번호'],
    party: ['counterparty', 'party', 'customer', 'supplier', '거래처', '거래처명', '상호'], issueDate: ['issue_date', 'date', '발행일', '일자', '거래일자', '작성일자'],
    dueDate: ['due_date', 'due', '만기일', '결제예정일', '지급예정일'], product: ['product', 'item', '품목', '품목명', '제품명'],
    qty: ['qty', 'quantity', '수량'], unit: ['unit_price', 'unit', 'price', '단가'], amount: ['line_amount', 'amount', '금액', '공급가'],
    supply: ['supply_amount', 'subtotal', '공급가액', '공급가액합계'], vat: ['vat', 'tax', '세액', '부가세'], total: ['total', '합계', '합계금액', '청구금액'],
    paid: ['paid_amount', 'paid', '입금액', '지급액', '수금액'], paidDate: ['paid_date', '입금일', '지급일', '수금일'], notes: ['notes', '비고', '메모'],
  };
  function pick(row, key) { for (const k of COLS[key]) { const hit = Object.keys(row).find((h) => h.toLowerCase() === k.toLowerCase()); if (hit && row[hit] !== '') return row[hit]; } return ''; }
  function normDate(s) {
    s = String(s || '').trim(); if (!s) return '';
    const m = s.match(/^(\d{4})[.\-/년\s]*(\d{1,2})[.\-/월\s]*(\d{1,2})/); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    const m2 = s.match(/^(\d{4})(\d{2})(\d{2})$/); if (m2) return `${m2[1]}-${m2[2]}-${m2[3]}`;
    return s;
  }
  function rowsToInvoices(rows, defaultDir) {
    const accounts = store.list('crm_accounts');
    const findAcc = (name) => { const n = norm(name); return n && (accounts.find((a) => norm(a.name) === n || norm(a.nameEn) === n) || {}).id; };
    const out = []; let cur = null;
    rows.forEach((r) => {
      const d0 = pick(r, 'dir').toLowerCase();
      const dir = /ap|매입|payable|purchase/.test(d0) ? 'ap' : /ar|매출|receivable|sale/.test(d0) ? 'ar' : defaultDir;
      const key = [dir, pick(r, 'number'), pick(r, 'party'), normDate(pick(r, 'issueDate'))].join('|');
      if (!cur || cur._key !== key || !pick(r, 'number')) {
        const party = pick(r, 'party');
        cur = { _key: key, dir, number: pick(r, 'number'), party, accountId: findAcc(party) || '', issueDate: normDate(pick(r, 'issueDate')), dueDate: normDate(pick(r, 'dueDate')),
          lines: [], supply: num(pick(r, 'supply')), vat: num(pick(r, 'vat')), total: num(pick(r, 'total')), paid: num(pick(r, 'paid')), paidDate: normDate(pick(r, 'paidDate')), notes: pick(r, 'notes'), source: 'csv' };
        out.push(cur);
      }
      if (pick(r, 'product') || pick(r, 'qty') || pick(r, 'amount')) cur.lines.push({ product: pick(r, 'product'), qty: num(pick(r, 'qty')), unit: num(pick(r, 'unit')), amount: num(pick(r, 'amount')) });
      ['supply', 'vat', 'total', 'paid'].forEach((k) => { if (cur[k] == null) cur[k] = num(pick(r, k)); });
    });
    out.forEach((x) => { delete x._key; if (x.supply == null && x.lines.length) x.supply = x.lines.reduce((s, l) => s + (l.amount != null ? l.amount : (l.qty || 0) * (l.unit || 0)), 0); });
    return out;
  }
  const TEMPLATE = 'direction,invoice_no,counterparty,issue_date,due_date,product,qty,unit_price,line_amount,supply_amount,vat,total,paid_amount,paid_date,notes\n'
    + 'AR,S-2026-1201,연세아우어정신건강의학과,2026-12-01,2027-01-31,에스시탈로프람정 10mg,300,520,156000,256000,25600,281600,,,\n'
    + 'AR,S-2026-1201,연세아우어정신건강의학과,2026-12-01,2027-01-31,쿠에티아핀정 25mg,500,200,100000,,,,,,\n'
    + 'AP,W-1130,원진메디팜,2026-11-30,2026-12-31,창고 보관료 11월,1,800000,800000,800000,80000,880000,,,\n';

  // ---------- module ----------
  function mount(el, ctx) {
    ui = ctx.ui || {}; store = ctx.store; people = ctx.people || [];
    injectCSS();
    const st = { tab: 'review', dir: '', status: '', q: '', showDismissed: false };
    const root = document.createElement('div'); root.className = 'inv'; el.appendChild(root);
    const toast = (m) => ui.toast && ui.toast(m);

    function data() {
      const s = settings(); const t = today();
      const invs = store.list('inv_invoices'); const prices = store.list('inv_prices');
      return { s, t, invs, prices, flags: checkAll(invs, prices, s, t) };
    }

    function render() {
      root.innerHTML = `<div class="inv-top"><h2>Invoice checker</h2>
        <input data-q placeholder="Search party, number, product…" value="${esc(st.q)}" style="max-width:260px">
        <button class="btn" data-imp>Import CSV</button><button class="btn primary" data-new>+ Invoice</button></div>
        <div class="inv-tabs">${[['review', 'Review'], ['all', 'All invoices'], ['aging', 'Aging'], ['prices', 'Contract prices'], ['import', 'Import'], ['settings', 'Settings']].map(([k, l]) => `<button data-tab="${k}" class="${st.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div data-body></div>`;
      root.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { st.tab = b.dataset.tab; render(); }));
      root.querySelector('[data-new]').onclick = () => editInvoice(null);
      root.querySelector('[data-imp]').onclick = () => { st.tab = 'import'; render(); };
      const q = root.querySelector('[data-q]'); q.oninput = () => { st.q = q.value; if (!['review', 'all'].includes(st.tab)) st.tab = 'all'; renderBody(); };
      renderBody();
    }
    function renderBody() {
      const b = root.querySelector('[data-body]'); if (!b) return; b.innerHTML = '';
      root.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('on', x.dataset.tab === st.tab));
      const D = data();
      ({ review: vReview, all: vAll, aging: vAging, prices: vPrices, import: vImport, settings: vSettings })[st.tab](b, D);
    }
    const matchQ = (inv) => { const q = norm(st.q); if (!q) return true; return norm([partyName(inv), inv.number, inv.notes, ...(inv.lines || []).map((l) => l.product)].join(' ')).includes(q); };

    // ----- Review -----
    function vReview(b, D) {
      const { invs, flags, s, t } = D;
      const rq = reviewCard('inv_review', trR('Questions for Gwangsu and Jungwoo', '검토 질문: 광수, 정우 대표님께'), INV_QUESTIONS);
      const live = invs.filter((i) => !i.void);
      const ar = live.filter((i) => i.dir !== 'ap'), ap = live.filter((i) => i.dir === 'ap');
      const sumBal = (arr) => arr.reduce((x, i) => x + Math.max(0, balance(i)), 0);
      const overdue = (arr) => arr.filter((i) => balance(i) > s.tolerance && dueOf(i, s) && dueOf(i, s) < t);
      const apSoon = ap.filter((i) => balance(i) > s.tolerance && dueOf(i, s) >= t && days(t, dueOf(i, s)) <= s.dueSoonDays);
      let all = []; invs.filter(matchQ).forEach((i) => (flags.get(i.id) || []).forEach((f) => all.push({ inv: i, f })));
      // One row per duplicate pair, not one per copy.
      const seenDup = new Set(); all = all.filter((x) => { if (x.f.code !== 'DUP_NUMBER') return true; const k = x.f.msg; if (seenDup.has(k)) return false; seenDup.add(k); return true; });
      const counts = { bad: 0, warn: 0, info: 0 }; all.forEach((x) => { if (!x.f.dismissed) counts[x.f.sev]++; });
      const nInv = (n) => trR(n + (n === 1 ? ' invoice' : ' invoices'), n + '건');
      const ovA = overdue(ar);
      b.innerHTML = `<div class="inv-sum">
        <div class="inv-fig"><span class="l">${trR('We are owed', '받을 돈')}</span><b>${krw(sumBal(ar))}</b>
          <span class="s ${ovA.length ? 'bad' : ''}">${ovA.length ? trR(`${krw(sumBal(ovA))} overdue · ${nInv(ovA.length)}`, `${krw(sumBal(ovA))} 연체 · ${nInv(ovA.length)}`) : trR('Nothing overdue', '연체 없음')}</span></div>
        <div class="inv-fig"><span class="l">${trR('We owe', '줄 돈')}</span><b>${krw(sumBal(ap))}</b>
          <span class="s">${apSoon.length ? trR(`${krw(sumBal(apSoon))} due in ${s.dueSoonDays} days · ${nInv(apSoon.length)}`, `${s.dueSoonDays}일 안에 ${krw(sumBal(apSoon))} 지급 · ${nInv(apSoon.length)}`) : trR(`Nothing due in ${s.dueSoonDays} days`, `${s.dueSoonDays}일 안에 지급할 것 없음`)}</span></div></div>
        <div class="row inv-lh"><h3>${trR('Needs a look', '확인 필요')}</h3><span style="margin-left:auto"></span>
          <label class="inv-note"><input type="checkbox" data-sd ${st.showDismissed ? 'checked' : ''} style="width:auto"> ${trR('Show dismissed', '넘긴 항목 보기')}</label></div>
        <div class="inv-list" data-l></div>`;
      b.insertBefore(rq, b.firstChild);
      b.querySelector('[data-sd]').onchange = (e) => { st.showDismissed = e.target.checked; renderBody(); };
      const order = { bad: 0, warn: 1, info: 2 };
      // Plain notes stay folded so problems lead.
      const notes = all.filter((x) => x.f.sev === 'info').length;
      if (!st.showNotes) all = all.filter((x) => x.f.sev !== 'info');
      all = all.filter((x) => st.showDismissed || !x.f.dismissed).sort((x, y) => order[x.f.sev] - order[y.f.sev] || String(y.inv.issueDate).localeCompare(String(x.inv.issueDate)));
      const L = b.querySelector('[data-l]');
      if (!invs.length) { L.innerHTML = '<div class="empty">No invoices yet. Import a CSV from SIMS or your bank, add one by hand, or load sample data.</div>'; return; }
      if (!all.length) L.innerHTML = '<div class="empty">Nothing to check. All invoices pass.</div>';
      let lastSev = null;
      all.forEach(({ inv, f }) => {
        if (f.sev !== lastSev) { lastSev = f.sev; const g = document.createElement('div'); g.className = 'inv-group ' + f.sev; g.textContent = trR(({ bad: 'Problems', warn: 'Worth checking', info: 'Notes' })[f.sev], ({ bad: '문제', warn: '점검하면 좋은 것', info: '메모' })[f.sev]) + ' ' + all.filter((x) => x.f.sev === f.sev).length; L.appendChild(g); }
        const r = document.createElement('div'); r.className = `inv-flag ${f.sev}`; if (f.dismissed) r.style.opacity = '.55';
        r.innerHTML = `<span class="inv-dot" title="${esc(trR(SEV[f.sev], ({ Problem: '문제', Check: '점검', Note: '메모' })[SEV[f.sev]]))}"></span>
          <button class="inv-row-main" data-o><span class="t">${esc(f.msg)}</span><span class="s">${esc(dirLabel(inv.dir))} · ${esc(partyName(inv))} · ${esc(inv.number || trR('no number', '번호 없음'))} · ${esc(inv.issueDate || '')} · ${krw(inv.total)}</span></button>
          ${f.sev !== 'info' ? `<button class="btn ghost sm" data-d>${f.dismissed ? trR('Undo', '되돌리기') : trR('Dismiss', '넘기기')}</button>` : '<span></span>'}`;
        r.querySelector('[data-o]').onclick = () => editInvoice(inv.id);
        const d = r.querySelector('[data-d]'); if (d) d.onclick = () => { const x = store.get('inv_invoices', inv.id); x.dismissed = Object.assign({}, x.dismissed); if (f.dismissed) delete x.dismissed[f.code]; else x.dismissed[f.code] = today(); store.put('inv_invoices', x); };
        L.appendChild(r);
      });
      if (notes) { const nb = document.createElement('button'); nb.className = 'btn ghost sm'; nb.style.marginTop = '8px'; nb.textContent = st.showNotes ? 'Hide notes' : 'Show ' + notes + ' note' + (notes === 1 ? '' : 's'); nb.onclick = () => { st.showNotes = !st.showNotes; renderBody(); }; L.appendChild(nb); }
    }

    // ----- All invoices -----
    function vAll(b, D) {
      const { invs, flags, s, t } = D;
      const fd = (d) => (ui.fmtDate ? ui.fmtDate(d) : d);
      const KO = { Overdue: '연체', 'Part paid': '일부 지급', Open: '미결', Paid: '지급 완료', Void: '무효' };
      const ORDER = ['Overdue', 'Part paid', 'Open', 'Paid', 'Void'];
      const base = invs.filter((i) => (!st.dir || i.dir === st.dir) && matchQ(i));
      const groups = ORDER.map((k) => [k, base.filter((i) => status(i, s, t)[0] === k).sort((x, y) => String(y.issueDate).localeCompare(String(x.issueDate)))]).filter(([, r]) => r.length);
      const dirN = (d) => invs.filter((i) => (!d || i.dir === d) && matchQ(i)).length;
      b.innerHTML = `<div class="row inv-bar"><div class="seg" role="tablist">${[['', trR('All', '전체')], ['ar', dirLabel('ar')], ['ap', dirLabel('ap')]].map(([v, l]) => `<button data-dir="${v}" class="${st.dir === v ? 'on' : ''}">${l} <em>${dirN(v)}</em></button>`).join('')}</div>
        <div class="inv-chips">${groups.map(([k, r]) => `<button data-st="${k}" class="${st.status === k ? 'on' : ''}"><i class="inv-sd ${status(r[0], s, t)[1]}"></i>${trR(k, KO[k])} <em>${r.length}</em></button>`).join('')}</div>
        <button class="btn ghost sm" data-exp style="margin-left:auto">${trR('Export flags CSV', '경고 CSV 내보내기')}</button></div><div data-t></div>`;
      b.querySelectorAll('[data-dir]').forEach((x) => (x.onclick = () => { st.dir = x.dataset.dir; renderBody(); }));
      b.querySelectorAll('[data-st]').forEach((x) => (x.onclick = () => { st.status = st.status === x.dataset.st ? '' : x.dataset.st; renderBody(); }));
      b.querySelector('[data-exp]').onclick = () => exportFlags(D);
      const shown = groups.filter(([k]) => !st.status || st.status === k);
      const T = b.querySelector('[data-t]');
      if (!shown.length) { T.innerHTML = `<div class="empty">${trR('No invoices match.', '맞는 계산서가 없습니다.')}</div>`; return; }
      const row = (i) => {
        const [sl] = status(i, s, t); const bal = balance(i); const due = dueOf(i, s);
        const fl = (flags.get(i.id) || []).filter((f) => !f.dismissed && f.sev !== 'info'); const bad = fl.some((f) => f.sev === 'bad');
        const late = due ? days(due, t) : null;
        let dueTxt = '', dueCls = '';
        if (sl === 'Paid') dueTxt = trR('Paid in full', '지급 완료');
        else if (sl === 'Void') dueTxt = trR('Void', '무효');
        else if (late == null) dueTxt = trR('No due date', '만기일 없음');
        else if (late > 0) { dueTxt = trR(`${late} days overdue`, `${late}일 연체`); dueCls = 'bad'; }
        else if (late === 0) { dueTxt = trR('Due today', '오늘 만기'); dueCls = 'warn'; }
        else { dueTxt = trR(`Due in ${-late} days`, `${-late}일 후 만기`); if (-late <= s.dueSoonDays) dueCls = 'warn'; }
        return `<button class="inv-r" data-id="${esc(i.id)}">
          <span class="inv-tag ${i.dir === 'ap' ? 'ap' : 'ar'}">${esc(dirLabel(i.dir))}</span>
          <span class="inv-r-m"><b>${esc(partyName(i) || trR('(no party)', '(거래처 없음)'))}</b><small>${esc(i.number || trR('no number', '번호 없음'))} · ${trR('issued', '발행')} ${esc(fd(i.issueDate))}</small></span>
          <span class="inv-r-d"><b class="${dueCls}">${dueTxt}</b>${due && sl !== 'Paid' && sl !== 'Void' ? `<small>${esc(fd(due))}${i.dueDate ? '' : ' ' + trR('(est.)', '(추정)')}</small>` : ''}</span>
          <span class="inv-r-f">${fl.length ? `<i class="inv-sd ${bad ? 'bad' : 'warn'}"></i>${trR(fl.length + (fl.length === 1 ? ' issue' : ' issues'), '경고 ' + fl.length + '건')}` : ''}</span>
          <span class="inv-r-a"><b>${krw(sl === 'Paid' || sl === 'Void' ? i.total : bal)}</b>${sl === 'Part paid' ? `<small>${trR('of', '전체')} ${krw(i.total)}</small>` : ''}</span></button>`;
      };
      T.innerHTML = shown.map(([k, r]) => `<div class="inv-grp"><div class="inv-gh"><i class="inv-sd ${status(r[0], s, t)[1]}"></i><b>${trR(k, KO[k])}</b><span>${r.length}</span><span class="inv-gh-sum">${krw(r.reduce((a, i) => a + (k === 'Paid' || k === 'Void' ? (num(i.total) || 0) : Math.max(0, balance(i))), 0))}</span></div>
        <div class="inv-rows">${r.map(row).join('')}</div></div>`).join('');
      T.querySelectorAll('[data-id]').forEach((x) => (x.onclick = () => editInvoice(x.dataset.id)));
    }
    function exportFlags(D) {
      const q = (v) => { const x = String(v ?? ''); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
      const lines = ['severity,code,type,party,invoice_no,issue_date,total,message'];
      D.invs.forEach((i) => (D.flags.get(i.id) || []).filter((f) => !f.dismissed).forEach((f) => lines.push([SEV[f.sev], f.code, i.dir, partyName(i), i.number, i.issueDate, i.total, f.msg].map(q).join(','))));
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' })); a.download = `invoice-flags-${today()}.csv`; a.click();
    }

    // ----- Aging -----
    function vAging(b, D) {
      const { invs, s, t } = D;
      const buckets = [[trR('Not yet due', '만기 전'), -Infinity, 0, 'b0'], [trR('1–30 days late', '1–30일 연체'), 1, 30, 'b1'], [trR('31–60 days', '31–60일'), 31, 60, 'b2'], [trR('61–90 days', '61–90일'), 61, 90, 'b3'], [trR('Over 90 days', '90일 초과'), 91, Infinity, 'b4']];
      const sum = (a) => a.reduce((x, c) => x + c, 0);
      const stack = (v, tot) => `<span class="inv-stack">${v.map((x, j) => (x ? `<i class="${buckets[j][3]}" style="width:${(x / tot) * 100}%" title="${esc(buckets[j][0])}: ${krw(x)}"></i>` : '')).join('')}</span>`;
      const section = (dir, title, who) => {
        const m = new Map();
        invs.filter((i) => !i.void && i.dir === dir && balance(i) > s.tolerance).forEach((i) => {
          const k = partyName(i) || trR('(no party)', '(거래처 없음)'); const late = dueOf(i, s) ? days(dueOf(i, s), t) : 0;
          const row = m.get(k) || m.set(k, buckets.map(() => 0)).get(k);
          const bi = buckets.findIndex(([, lo, hi]) => late >= lo && late <= hi); row[bi < 0 ? 0 : bi] += balance(i);
        });
        const rows = [...m.entries()].sort((x, y) => sum(y[1].slice(1)) - sum(x[1].slice(1)) || sum(y[1]) - sum(x[1]));
        const tot = buckets.map((_, j) => rows.reduce((a, r) => a + r[1][j], 0)); const T = sum(tot); const lateT = T - tot[0];
        if (!rows.length) return `<div class="card inv-age"><div class="inv-age-h"><h3>${title}</h3></div><div class="inv-note">${trR('Nothing open.', '미결 없음.')}</div></div>`;
        return `<div class="card inv-age"><div class="inv-age-h"><div><h3>${title}</h3><span class="inv-age-k ${lateT ? 'bad' : ''}">${lateT ? trR(`${krw(lateT)} is late`, `${krw(lateT)} 연체`) : trR('Nothing late', '연체 없음')}</span></div><b>${krw(T)}</b></div>
          ${stack(tot, T)}
          <div class="inv-legend">${buckets.map((bk, j) => `<span class="${tot[j] ? '' : 'z'}"><i class="${bk[3]}"></i>${esc(bk[0])} <b>${tot[j] ? krw(tot[j]) : '–'}</b></span>`).join('')}</div>
          <div class="inv-age-rows"><div class="inv-age-th"><span>${who}</span><span></span><span>${trR('Open', '미결')}</span></div>${rows.map(([k, v]) => { const worst = v.reduce((w, x, j) => (x ? j : w), 0); const tv = sum(v);
            return `<div class="inv-age-r"><span class="nm"><b>${esc(k)}</b><small class="${worst ? 'bad' : ''}">${worst ? esc(buckets[worst][0]) : esc(buckets[0][0])}</small></span>${stack(v, tv)}<span class="am">${krw(tv)}</span></div>`; }).join('')}</div></div>`;
      };
      b.innerHTML = `<div class="inv-age-grid">${section('ar', trR('Owed to us', '받을 돈'), trR('Customer', '거래처'))}${section('ap', trR('We owe', '줄 돈'), trR('Supplier', '공급처'))}</div>
        <p class="inv-note">${trR(`Late days count from the due date, or from default terms (${s.arTerms === 'eonm' ? 'end of next month' : s.arTerms + ' days'}) when there is none.`, `연체일은 만기일부터 셉니다. 만기일이 없으면 기본 결제 조건(${s.arTerms === 'eonm' ? '익월 말' : s.arTerms + '일'})을 기준으로 합니다.`)}</p>`;
    }

    // ----- Contract prices -----
    function vPrices(b, D) {
      const fd = (d) => (ui.fmtDate ? ui.fmtDate(d) : d);
      const t = today();
      const pName = (p) => (p.accountId ? (store.get('crm_accounts', p.accountId) || {}).name : p.party) || trR('Everyone', '모든 거래처');
      const m = new Map();
      D.prices.filter((p) => !st.q || [p.product, pName(p), p.note].join(' ').toLowerCase().includes(st.q.toLowerCase())).forEach((p) => { const k = [p.product, p.dir, pName(p)].join('|'); (m.get(k) || m.set(k, []).get(k)).push(p); });
      const groups = [...m.values()].map((arr) => arr.sort((x, y) => String(y.effectiveFrom || '').localeCompare(String(x.effectiveFrom || ''))))
        .sort((x, y) => String(x[0].product).localeCompare(String(y[0].product), 'ko'));
      b.innerHTML = `<div class="row inv-bar"><p class="inv-hint">${trR('Each invoice line is checked against the price in effect on its date. When a 약가변경 takes effect, add a new price; keep the old one.', '계산서의 각 품목은 발행일에 유효한 단가와 비교합니다. 약가변경이 있으면 기존 단가는 두고 새 단가를 추가하세요.')}</p>
        <button class="btn primary" data-add style="margin-left:auto">${ui.icon ? ui.icon('plus', 16) : '+'} ${trR('Price', '단가')}</button></div><div data-t></div>`;
      b.querySelector('[data-add]').onclick = () => editPrice(null);
      const T = b.querySelector('[data-t]');
      if (!groups.length) { T.innerHTML = `<div class="empty">${trR('No contract prices yet. Add the unit prices from your 단가계약 so every invoice line gets checked.', '아직 계약 단가가 없습니다. 단가계약의 단가를 추가하면 계산서 품목마다 점검합니다.')}</div>`; return; }
      T.innerHTML = `<div class="inv-rows">${groups.map((g) => { const cur = g.find((p) => !p.effectiveFrom || p.effectiveFrom <= t) || g[g.length - 1]; const next = g.filter((p) => p.effectiveFrom && p.effectiveFrom > t); const old = g.filter((p) => p !== cur && !next.includes(p));
        return `<button class="inv-pr" data-id="${esc(cur.id)}">
          <span class="inv-tag ${cur.dir === 'ar' ? 'ar' : 'ap'}">${cur.dir === 'ar' ? trR('Sale', '매출') : trR('Purchase', '매입')}</span>
          <span class="inv-r-m"><b>${esc(cur.product)}</b><small>${esc(pName(cur))}${cur.note ? ' · ' + esc(cur.note) : ''}</small></span>
          <span class="inv-pr-h">${next.map((p) => `<small class="nx">${trR('From', '')} ${esc(fd(p.effectiveFrom))}${trR('', '부터')} ${krw(p.unit)}</small>`).join('')}${old.slice(0, 2).map((p) => `<small>${trR('Was', '이전')} ${krw(p.unit)}${p.effectiveFrom ? ` · ${esc(fd(p.effectiveFrom))}` : ''}</small>`).join('')}</span>
          <span class="inv-r-a"><b>${krw(cur.unit)}</b><small>${cur.effectiveFrom ? trR('since ', '') + esc(fd(cur.effectiveFrom)) + trR('', '부터') : trR('no start date', '시작일 없음')}</small></span></button>`; }).join('')}</div>`;
      T.querySelectorAll('[data-id]').forEach((x) => (x.onclick = () => editPrice(x.dataset.id)));
    }
    function editPrice(id) {
      const p = id ? store.get('inv_prices', id) : { dir: 'ap' };
      const accs = store.list('crm_accounts').sort((x, y) => x.name.localeCompare(y.name, 'ko'));
      const m = modalShell(id ? 'Edit contract price' : 'New contract price', `<div class="inv-g">
        <div class="field"><label>Product</label><input name="product" value="${esc(p.product || '')}"></div>
        <div class="field"><label>Type</label><select name="dir"><option value="ap"${p.dir !== 'ar' ? ' selected' : ''}>Purchase price 매입</option><option value="ar"${p.dir === 'ar' ? ' selected' : ''}>Sale price 매출</option></select></div>
        <div class="field"><label>Party (CRM account)</label><select name="accountId"><option value="">All / not in CRM</option>${accs.map((a) => `<option value="${esc(a.id)}"${a.id === p.accountId ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Or party name</label><input name="party" value="${esc(p.party || '')}"></div>
        <div class="field"><label>Unit price (₩)</label><input name="unit" value="${esc(p.unit ?? '')}"></div>
        <div class="field"><label>Effective from</label><input type="date" name="effectiveFrom" value="${esc(p.effectiveFrom || '')}"></div>
        <div class="field" style="grid-column:1/-1"><label>Note</label><input name="note" value="${esc(p.note || '')}"></div></div>`,
      (f) => { const fd = new FormData(f); if (!String(fd.get('product')).trim() || num(fd.get('unit')) == null) { toast('Product and unit price are required'); return false; }
        Object.assign(p, { product: String(fd.get('product')).trim(), dir: fd.get('dir'), accountId: fd.get('accountId'), party: String(fd.get('party')).trim(), unit: num(fd.get('unit')), effectiveFrom: fd.get('effectiveFrom'), note: String(fd.get('note')).trim() });
        store.put('inv_prices', p); }, id ? { label: 'Delete', fn: () => { store.remove('inv_prices', id); } } : null);
      return m;
    }

    // ----- Import -----
    function vImport(b) {
      b.innerHTML = `<div class="inv-imp"><div class="card inv-imp-main">
        <div class="inv-drop" data-drop><b>${trR('Drop a CSV file here', 'CSV 파일을 여기에 놓으세요')}</b><span>${trR('or', '또는')} <label class="inv-pick">${trR('choose a file', '파일 선택')}<input type="file" accept=".csv,.txt,.tsv" hidden data-file></label></span></div>
        <label class="inv-note" style="display:block;margin:14px 0 6px">${trR('Or paste rows copied from Excel or Google Sheets', '또는 엑셀이나 구글 시트에서 복사한 행을 붙여 넣으세요')}</label><textarea class="csv" data-paste placeholder="direction,invoice_no,counterparty,issue_date,..."></textarea>
        <div class="row" style="margin-top:12px"><button class="btn primary" data-go>${trR('Preview import', '가져오기 미리 보기')}</button></div><div data-prev style="margin-top:14px"></div></div>
        <aside class="card inv-imp-side"><h3>${trR('What the file needs', '파일 형식')}</h3>
          <p>${trR('One row per line item. Rows with the same number, party and date become one invoice.', '품목마다 한 행입니다. 번호, 거래처, 날짜가 같은 행은 계산서 하나로 묶습니다.')}</p>
          <p class="inv-note" style="margin-bottom:6px">${trR('Korean headers are read too:', '한국어 머리글도 읽습니다:')}</p><div class="inv-hdrs">${['거래처', '품목', '수량', '단가', '공급가액', '세액', '합계'].map((h) => `<span>${h}</span>`).join('')}</div>
          <div class="field" style="margin-top:14px"><label>${trR('When a row does not say', '행에 구분이 없을 때')}</label><select data-dd><option value="ap">${dirLabel('ap')}</option><option value="ar">${dirLabel('ar')}</option></select></div>
          <button class="btn" data-tpl style="margin-top:12px;width:100%">${trR('Download template', '양식 내려받기')}</button></aside></div>`;
      b.querySelector('[data-tpl]').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + TEMPLATE], { type: 'text/csv;charset=utf-8' })); a.download = 'huguenot-invoice-template.csv'; a.click(); };
      const drop = b.querySelector('[data-drop]'); const ta = b.querySelector('[data-paste]');
      const load = (file) => { const r = new FileReader(); r.onload = () => { ta.value = r.result; preview(); }; r.readAsText(file, 'utf-8'); };
      drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('on'); }; drop.ondragleave = () => drop.classList.remove('on');
      drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('on'); if (e.dataTransfer.files[0]) load(e.dataTransfer.files[0]); };
      b.querySelector('[data-file]').onchange = (e) => e.target.files[0] && load(e.target.files[0]);
      b.querySelector('[data-go]').onclick = preview;
      function preview() {
        const rows = parseCSV(ta.value); const P = b.querySelector('[data-prev]');
        if (!rows.length) { P.innerHTML = '<div class="empty">No rows found. Check the first line has column headers.</div>'; return; }
        const invs = rowsToInvoices(rows, b.querySelector('[data-dd]').value);
        const existing = store.list('inv_invoices');
        const tmp = existing.concat(invs.map((x, i) => Object.assign({ id: '_new' + i }, x)));
        const fl = checkAll(tmp, store.list('inv_prices'), settings(), today());
        P.innerHTML = `<p>${trR(`<b>${invs.length}</b> invoices from ${rows.length} rows. Flags shown are what the checker will raise after import.`, `${rows.length}행에서 계산서 <b>${invs.length}</b>건. 표시된 경고는 가져온 뒤 점검에서 나올 항목입니다.`)}</p>
          <div class="inv-wrap"><table class="tbl"><thead><tr><th>Type</th><th>Party</th><th>No.</th><th>Issued</th><th class="n">Lines</th><th class="n">Total</th><th>Flags</th></tr></thead><tbody>
          ${invs.map((x, i) => { const f = (fl.get('_new' + i) || []).filter((y) => y.sev !== 'info'); return `<tr><td>${x.dir === 'ap' ? '매입' : '매출'}</td><td>${esc(x.party)}${x.accountId ? ' <span class="pill ok">CRM</span>' : ''}</td><td>${esc(x.number)}</td><td>${esc(x.issueDate)}</td><td class="n">${x.lines.length}</td><td class="n">${krw(x.total)}</td><td>${f.map((y) => `<span class="pill ${y.sev}" title="${esc(y.msg)}">${esc(y.code)}</span>`).join(' ')}</td></tr>`; }).join('')}</tbody></table></div>
          <div class="row" style="margin-top:10px"><button class="btn primary" data-commit>Import ${invs.length} invoices</button></div>`;
        P.querySelector('[data-commit]').onclick = () => { invs.forEach((x) => store.put('inv_invoices', x)); toast(`Imported ${invs.length} invoices`); st.tab = 'review'; render(); };
      }
    }

    // ----- Settings -----
    function vSettings(b) {
      const s = settings();
      const terms = (v) => `<option value="eonm"${v === 'eonm' ? ' selected' : ''}>End of next month</option>${[30, 45, 60, 90].map((d) => `<option value="${d}"${String(v) === String(d) ? ' selected' : ''}>${d} days</option>`).join('')}`;
      b.innerHTML = `<form class="inv-setf">
        <section class="card"><h3>${trR('Payment terms', '결제 조건')}</h3>
          <div class="inv-sr"><div><b>${trR('Receivables, when no due date', '매출, 만기일이 없을 때')}</b><small>${trR('Used to work out when a customer is late.', '거래처 연체 여부를 계산할 때 씁니다.')}</small></div><select name="arTerms">${terms(s.arTerms)}</select></div>
          <div class="inv-sr"><div><b>${trR('Payables, when no due date', '매입, 만기일이 없을 때')}</b><small>${trR('Used to plan what we must pay and when.', '언제 얼마를 지급할지 계획할 때 씁니다.')}</small></div><select name="apTerms">${terms(s.apTerms)}</select></div>
          <div class="inv-sr"><div><b>${trR('"Due soon" window', '"곧 만기" 기간')}</b><small>${trR('Payables due within this many days show on Review.', '이 기간 안에 만기인 매입은 검토 탭에 나옵니다.')}</small></div><span class="inv-u"><input name="dueSoonDays" value="${esc(s.dueSoonDays)}"><em>${trR('days', '일')}</em></span></div>
        </section>
        <section class="card"><h3>${trR('Checks', '점검')}</h3>
          <div class="inv-sr"><div><b>${trR('VAT rate', '부가세율')}</b><small>${trR('Each invoice\'s VAT is checked against this rate.', '계산서마다 세액을 이 비율로 점검합니다.')}</small></div><span class="inv-u"><input name="vat" value="${esc(s.vatRate * 100)}"><em>%</em></span></div>
          <div class="inv-sr"><div><b>${trR('Rounding tolerance', '반올림 허용 오차')}</b><small>${trR('Differences up to this amount are not flagged.', '이 금액까지의 차이는 경고하지 않습니다.')}</small></div><span class="inv-u"><input name="tolerance" value="${esc(s.tolerance)}"><em>₩</em></span></div>
          <div class="inv-sr"><div><b>${trR('Possible-duplicate window', '중복 의심 기간')}</b><small>${trR('Same party and amount within this many days is flagged.', '이 기간 안에 거래처와 금액이 같으면 경고합니다.')}</small></div><span class="inv-u"><input name="dupWindowDays" value="${esc(s.dupWindowDays)}"><em>${trR('days', '일')}</em></span></div>
          <div class="inv-sr"><div><b>${trR('Co-sign needed above', '공동 승인 기준 금액')}</b><small>${trR('Payables above this need 송정우 to co-sign. Not set yet.', '이 금액을 넘는 매입은 송정우 대표의 공동 승인이 필요합니다. 아직 정하지 않았습니다.')}</small></div><span class="inv-u"><input name="coSignAbove" value="${esc(s.coSignAbove ?? '')}" placeholder="${trR('not set', '미정')}"><em>₩</em></span></div>
        </section>
        <div class="row" style="gap:12px;align-items:center"><button class="btn primary">${trR('Save settings', '설정 저장')}</button><span class="inv-note">${trR('These are first guesses until Gwangsu and Jungwoo confirm the real terms.', '광수, 정우 대표님이 실제 조건을 확인하기 전까지의 추정값입니다.')}</span></div></form>`;
      b.querySelector('form').onsubmit = (e) => { e.preventDefault(); const fd = new FormData(e.target);
        store.put('inv_settings', { id: 'settings', arTerms: fd.get('arTerms'), apTerms: fd.get('apTerms'), tolerance: num(fd.get('tolerance')) ?? 10, dupWindowDays: num(fd.get('dupWindowDays')) ?? 7, dueSoonDays: num(fd.get('dueSoonDays')) ?? 7, vatRate: (num(fd.get('vat')) ?? 10) / 100, coSignAbove: num(fd.get('coSignAbove')) });
        toast('Settings saved'); };
    }

    // ----- Invoice editor -----
    function modalShell(title, inner, onSave, extra) {
      const bg = document.createElement('div'); bg.className = 'inv-bg';
      bg.innerHTML = `<form class="inv-modal"><h3>${esc(title)}</h3>${inner}<div class="acts">${extra ? `<button type="button" class="btn ghost" data-x style="margin-right:auto">${esc(extra.label)}</button>` : ''}<button type="button" class="btn ghost" data-c>Cancel</button><button class="btn primary">Save</button></div></form>`;
      const close = () => { bg.remove(); document.removeEventListener('keydown', k); }; const k = (e) => { if (e.key === 'Escape') close(); };
      document.addEventListener('keydown', k); bg.querySelector('[data-c]').onclick = close;
      bg.addEventListener('mousedown', (e) => { if (e.target === bg) close(); });
      if (extra) bg.querySelector('[data-x]').onclick = () => { if (confirm(extra.label + '?')) { extra.fn(); close(); } };
      const form = bg.querySelector('form'); form.onsubmit = (e) => { e.preventDefault(); if (onSave(form) !== false) close(); };
      document.body.appendChild(bg); return form;
    }
    function editInvoice(id) {
      const inv = id ? JSON.parse(JSON.stringify(store.get('inv_invoices', id))) : { dir: 'ap', issueDate: today(), lines: [{}] };
      const D = data(); const fl = id ? (D.flags.get(id) || []) : [];
      const accs = store.list('crm_accounts').sort((x, y) => x.name.localeCompare(y.name, 'ko'));
      const lineRow = (l = {}) => `<tr><td><input name="lp" value="${esc(l.product || '')}" placeholder="품목"></td><td><input name="lq" value="${esc(l.qty ?? '')}" style="width:80px"></td><td><input name="lu" value="${esc(l.unit ?? '')}" style="width:110px"></td><td><input name="la" value="${esc(l.amount ?? '')}" style="width:130px"></td><td><button type="button" class="btn ghost" data-rm>✕</button></td></tr>`;
      const form = modalShell(id ? `Invoice ${inv.number || ''}` : 'New invoice', `
        ${fl.length ? `<div class="inv-list">${fl.map((f) => `<div class="inv-flag ${f.sev}" style="grid-template-columns:auto 1fr"><span class="pill ${f.sev === 'info' ? '' : f.sev}">${SEV[f.sev]}</span><div class="t">${esc(f.msg)}${f.dismissed ? ' <span class="inv-note">(dismissed)</span>' : ''}</div></div>`).join('')}</div>` : id ? '<div class="pill ok" style="align-self:flex-start">All checks pass</div>' : ''}
        <div class="inv-g">
          <div class="field"><label>Type</label><select name="dir"><option value="ar"${inv.dir !== 'ap' ? ' selected' : ''}>${trR('Receivable (we billed)', '매출 (우리가 발행)')}</option><option value="ap"${inv.dir === 'ap' ? ' selected' : ''}>${trR('Payable (we were billed)', '매입 (우리가 받음)')}</option></select></div>
          <div class="field"><label>Party (CRM account)</label><select name="accountId"><option value="">Not in CRM</option>${accs.map((a) => `<option value="${esc(a.id)}"${a.id === inv.accountId ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>
          <div class="field"><label>Or party name</label><input name="party" value="${esc(inv.party || '')}"></div>
          <div class="field"><label>Invoice no.</label><input name="number" value="${esc(inv.number || '')}"></div>
          <div class="field"><label>Issue date</label><input type="date" name="issueDate" value="${esc(inv.issueDate || '')}"></div>
          <div class="field"><label>Due date</label><input type="date" name="dueDate" value="${esc(inv.dueDate || '')}"></div></div>
        <div class="inv-wrap"><table class="tbl inv-lines"><thead><tr><th>Product 품목</th><th>Qty</th><th>Unit ₩</th><th>Amount ₩</th><th></th></tr></thead><tbody data-lines>${(inv.lines && inv.lines.length ? inv.lines : [{}]).map(lineRow).join('')}</tbody></table></div>
        <div class="row"><button type="button" class="btn ghost" data-addl>+ Line</button><button type="button" class="btn ghost" data-fill>Fill blank amounts from lines</button></div>
        <div class="inv-g">
          <div class="field"><label>Supply amount 공급가액</label><input name="supply" value="${esc(inv.supply ?? '')}"></div>
          <div class="field"><label>VAT 세액</label><input name="vat" value="${esc(inv.vat ?? '')}"></div>
          <div class="field"><label>Total 합계</label><input name="total" value="${esc(inv.total ?? '')}"></div>
          <div class="field"><label>Paid so far</label><input name="paid" value="${esc(inv.paid ?? '')}"></div>
          <div class="field"><label>Last payment date</label><input type="date" name="paidDate" value="${esc(inv.paidDate || '')}"></div>
          <div class="field"><label><input type="checkbox" name="void" ${inv.void ? 'checked' : ''} style="width:auto"> Void (ignore in checks)</label></div>
          <div class="field" style="grid-column:1/-1"><label>Notes</label><textarea name="notes">${esc(inv.notes || '')}</textarea></div></div>`,
      (f) => {
        const fd = new FormData(f);
        const lines = [...f.querySelectorAll('[data-lines] tr')].map((tr) => ({ product: tr.querySelector('[name=lp]').value.trim(), qty: num(tr.querySelector('[name=lq]').value), unit: num(tr.querySelector('[name=lu]').value), amount: num(tr.querySelector('[name=la]').value) })).filter((l) => l.product || l.qty != null || l.amount != null);
        Object.assign(inv, { dir: fd.get('dir'), accountId: fd.get('accountId'), party: String(fd.get('party')).trim(), number: String(fd.get('number')).trim(), issueDate: fd.get('issueDate'), dueDate: fd.get('dueDate'), lines,
          supply: num(fd.get('supply')), vat: num(fd.get('vat')), total: num(fd.get('total')), paid: num(fd.get('paid')), paidDate: fd.get('paidDate'), void: !!fd.get('void'), notes: String(fd.get('notes')).trim() });
        if (!inv.accountId && !inv.party) { toast('Pick a CRM account or type a party name'); return false; }
        store.put('inv_invoices', inv); toast('Invoice saved');
      }, id ? { label: 'Delete invoice', fn: () => store.remove('inv_invoices', id) } : null);
      const tb = form.querySelector('[data-lines]');
      const bindRm = () => tb.querySelectorAll('[data-rm]').forEach((x) => (x.onclick = () => { x.closest('tr').remove(); }));
      bindRm();
      form.querySelector('[data-addl]').onclick = () => { tb.insertAdjacentHTML('beforeend', lineRow()); bindRm(); };
      form.querySelector('[data-fill]').onclick = () => {
        let sum = 0; tb.querySelectorAll('tr').forEach((tr) => { const q = num(tr.querySelector('[name=lq]').value), u = num(tr.querySelector('[name=lu]').value); const a = tr.querySelector('[name=la]');
          if (a.value === '' && q != null && u != null) a.value = q * u; sum += num(a.value) || 0; });
        const s = settings(); const sp = form.querySelector('[name=supply]'), v = form.querySelector('[name=vat]'), t = form.querySelector('[name=total]');
        if (sp.value === '') sp.value = sum; if (v.value === '') v.value = Math.floor(num(sp.value) * s.vatRate); if (t.value === '') t.value = num(sp.value) + num(v.value);
      };
    }

    const unsubs = ['inv_invoices', 'inv_prices', 'inv_settings', 'inv_review', 'crm_accounts'].map((c) => store.on(c, () => {
      const a = document.activeElement; if (a && root.contains(a) && a.matches('input,textarea') && a.value) return;
      renderBody();
    }));
    render();
    return () => { unsubs.forEach((u) => u && u()); root.remove(); };
  }

  // ---------- sample data (fake amounts, for demonstrating each check) ----------
  const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  const L = (product, qty, unit, amount) => ({ product, qty, unit, amount: amount ?? qty * unit });
  const sample = {
    inv_invoices: [
      { id: 'inv_s1', dir: 'ar', accountId: 'acc_yonsei_our', number: 'S-1101', issueDate: d(-75), dueDate: d(-14), lines: [L('에스시탈로프람정 10mg', 600, 520), L('쿠에티아핀정 25mg', 1000, 200)], supply: 512000, vat: 51200, total: 563200, paid: 0, notes: 'SAMPLE: overdue receivable' },
      { id: 'inv_s2', dir: 'ar', accountId: 'acc_maeum', number: 'S-1102', issueDate: d(-40), dueDate: d(20), lines: [L('아리피프라졸정 5mg', 400, 610), L('졸피뎀정 10mg', 300, 180)], supply: 298000, vat: 29800, total: 327800, paid: 200000, paidDate: d(-5), notes: 'SAMPLE: partly paid' },
      { id: 'inv_s3', dir: 'ar', accountId: 'acc_malgeun', number: 'S-1103', issueDate: d(-20), dueDate: d(40), lines: [L('메틸페니데이트서방정 18mg', 200, 900, 190000)], supply: 190000, vat: 19000, total: 209000, paid: 0, notes: 'SAMPLE: line math wrong (200 × 900 = 180,000)' },
      { id: 'inv_s4', dir: 'ap', party: '한국제약(예시)', number: 'P-5521', issueDate: d(-12), dueDate: d(4), lines: [L('에스시탈로프람정 10mg', 3000, 460)], supply: 1380000, vat: 138000, total: 1518000, paid: 0, notes: 'SAMPLE: supplier' },
      { id: 'inv_s5', dir: 'ap', party: '한국제약(예시)', number: 'P-5521', issueDate: d(-12), dueDate: d(4), lines: [L('에스시탈로프람정 10mg', 3000, 460)], supply: 1380000, vat: 138000, total: 1518000, paid: 0, notes: 'SAMPLE: same invoice entered twice' },
      { id: 'inv_s6', dir: 'ap', party: '대한약품(예시)', number: 'D-0907', issueDate: d(-9), dueDate: d(21), lines: [L('쿠에티아핀정 25mg', 5000, 165), L('아리피프라졸정 5mg', 2000, 520)], supply: 1865000, vat: 168500, total: 2033500, paid: 0, notes: 'SAMPLE: price above contract and VAT wrong' },
      { id: 'inv_s7', dir: 'ap', accountId: 'acc_wonjin', number: 'W-1031', issueDate: d(-37), lines: [L('창고 보관료', 1, 800000)], supply: 800000, vat: 80000, total: 880000, paid: 880000, paidDate: d(-6), notes: 'SAMPLE: paid' },
      { id: 'inv_s8', dir: 'ap', accountId: 'acc_wonjin', number: 'W-1130', issueDate: d(-7), lines: [L('창고 보관료', 1, 800000)], supply: 800000, vat: 80000, total: 880000, paid: 0, notes: 'SAMPLE: no due date' },
      { id: 'inv_s9', dir: 'ap', accountId: 'acc_yongma', number: 'Y-1130', issueDate: d(-8), dueDate: d(22), lines: [L('배송비', 42, 6000)], supply: 252000, vat: 25200, total: 280000, paid: 0, notes: 'SAMPLE: total does not match supply + VAT' },
    ],
    inv_prices: [
      { id: 'pr_s1', dir: 'ap', product: '쿠에티아핀정 25mg', party: '대한약품(예시)', unit: 150, effectiveFrom: d(-200), note: 'SAMPLE contract' },
      { id: 'pr_s2', dir: 'ap', product: '아리피프라졸정 5mg', party: '대한약품(예시)', unit: 520, effectiveFrom: d(-200), note: 'SAMPLE contract' },
      { id: 'pr_s3', dir: 'ap', product: '에스시탈로프람정 10mg', party: '한국제약(예시)', unit: 460, effectiveFrom: d(-200), note: 'SAMPLE contract' },
    ],
  };

  window.HHOS && window.HHOS.register({ id: 'invoices', label: 'Invoice checker', group: 'Sales & finance', order: 20, mount, sample, check: checkAll });
})();
