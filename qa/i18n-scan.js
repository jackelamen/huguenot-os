// Korean-mode scan: visit every route, open the create/edit forms, and list English UI text that was not translated.
// Text that comes from stored data (sample names, notes, titles) or people's names is ignored.
const { chromium } = require('playwright'); const fs = require('fs'); const serve = require('./serve');
const ROUTES = (process.argv[3] || 'home/me,home/project,home/company,inbox,tasks,calendar,crm,goals,invoices,close,playbooks,projects,projects/prj_brand,projects/prj_brand/board,projects/prj_brand/list,meetings,chat,roles,roles/jwsong,docs,settings,activity,profile').split(',');
const OPEN = /^(\+|＋)|새 |추가|편집|만들기|열기|등록|^새|변경|가져오기|기록|일정|휴가|회의|자세히|더 보기|옵션|체크인/;
const AVOID = /안내 시작|투어|둘러보기|삭제|지우|초기화|Reset|Delete|로그아웃|Sign out|샘플|불러오기|내보내기|Export|백업|복원|완료|Done|수락|거절|실패 처리|빼기|취소|보관/;
(async () => {
  const out = process.argv[2] || 'i18n.json';
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } }); await serve(ctx);
  await ctx.addInitScript(() => { localStorage.setItem('hhos._lang', 'ko'); for (const p of ['gscho', 'jwsong', 'sklee', 'cspark', 'jack']) localStorage.setItem('hhos._tour.' + p, JSON.stringify({ done: true, seen: [], dismissed: true })); });
  const p = await ctx.newPage(); p.on('dialog', (d) => d.dismiss().catch(() => {}));
  const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await p.goto('http://app.local/'); await p.waitForTimeout(1500);
  const found = new Map();
  const scan = async (where, scope) => {
    const items = await p.evaluate((scope) => {
      const data = new Set(); const S = window.HHOS && HHOS.store;
      const walk = (v) => { if (typeof v === 'string') { if (v.length > 1) data.add(v.trim()); } else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
      try { Object.keys(localStorage).filter((k) => k.startsWith('hhos.')).forEach((k) => { try { walk(JSON.parse(localStorage.getItem(k))); } catch (e) {} }); } catch (e) {}
      (HHOS.people ? HHOS.people() : []).forEach((x) => { walk(x); });
      const big = Array.from(data);
      const isData = (s) => data.has(s) || big.some((d) => d.length > 5 && s.includes(d));
      const root = scope ? document.querySelector(scope) : document.querySelector('main') || document.body;
      if (!root) return [];
      const res = []; const latin = /[A-Za-z]{2,}/; const hangul = /[가-힣]/;
      const ok = (s) => { s = s.trim(); if (!s || !latin.test(s)) return false; if (/^(CRM|SIMS|KPIS|NIMS|CSV|OS|CSO|PDF|ERP|VAT|KST|ID|URL|HIRA|AI|Huguenot OS|Huguenot|EN|KO|Q\d.*|[A-Z]{2,5}|#[\w-]+|https?:.*|\S+@\S+)$/.test(s)) return false; if (hangul.test(s) && !/[A-Za-z]{4,}/.test(s.replace(/\([^)]*\)/g, ''))) return false; return !isData(s); };
      const vis = (el) => { const r = el.getBoundingClientRect(); return (r.width || r.height) && getComputedStyle(el).visibility !== 'hidden'; };
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let n; while ((n = w.nextNode())) { const el = n.parentElement; if (!el || el.closest('script,style,textarea,[data-no-i18n],.toast-x')) continue; if (el.tagName !== 'OPTION' && !vis(el)) continue; const s = n.nodeValue.trim(); if (ok(s)) res.push(s); }
      root.querySelectorAll('[placeholder],[title],[aria-label]').forEach((el) => ['placeholder', 'title', 'aria-label'].forEach((a) => { const v = el.getAttribute(a); if (v && ok(v)) res.push(v); }));
      document.querySelectorAll('.toast, .toasts *').forEach((el) => { const s = el.textContent.trim(); if (ok(s)) res.push(s); });
      return Array.from(new Set(res));
    }, scope);
    items.forEach((s) => { if (!found.has(s)) found.set(s, new Set()); found.get(s).add(where); });
  };
  for (const r of ROUTES) {
    await p.evaluate((h) => (location.hash = h), r); await p.waitForTimeout(500);
    if (process.env.DBG) console.log('scan0', r); await scan(r); if (process.env.DBG) console.log('scanned', r);
    // tabs inside the page (CRM, invoices, roles...)
    const tabSel = '.crm-tabs > button, .tabs button, .tabs a, [role=tab], .seg button, .lens a';
    const nt = await p.locator(`main ${tabSel}`).count();
    for (let i = 0; i < Math.min(nt, 10); i++) { try { await p.evaluate(([sel, i]) => { const el = document.querySelectorAll(sel)[i]; el && el.click(); }, [`main ${tabSel}`, i]); await p.waitForTimeout(250); await scan(r + ' (tab ' + i + ')'); } catch (e) {} }
    await p.evaluate((h) => { location.hash = ''; location.hash = h; }, r); await p.waitForTimeout(400);
    // open forms
    const SEL = 'main button, main a.btn, main summary';
    const btns = await p.locator(SEL).evaluateAll((els) => els.map((e, i) => [i, ((e.classList.contains('primary') || /^\s*$/.test((e.firstChild && e.firstChild.nodeType === 3 ? e.firstChild.nodeValue : '')) && e.querySelector('svg') ? '+ ' : '') + (e.innerText || e.getAttribute('aria-label') || '')).trim()]));
    let clicks = 0;
    for (const [i, t] of btns) {
      if (!OPEN.test(t) || AVOID.test(t)) continue;
      if (++clicks > 14) break; if (process.env.DBG) console.log('click', t);
      try {
        const okc = await p.evaluate(([sel, i]) => { const el = document.querySelectorAll(sel)[i]; if (!el) return false; el.click(); return true; }, [SEL, i]); if (!okc) continue; await p.waitForTimeout(300);
        const scope = await p.evaluate(() => { document.querySelectorAll('[data-scan]').forEach((x) => x.removeAttribute('data-scan')); const c = Array.from(document.querySelectorAll('.modal, .crm-modal, dialog[open], .menu, .pop, .mmenu, details[open], [role=dialog], [role=menu]')).filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height; }); const m = c[c.length - 1]; if (!m) return null; m.setAttribute('data-scan', '1'); return '[data-scan]'; });
        await scan(r + ' [' + t + ']', scope);
        await p.keyboard.press('Escape'); await p.waitForTimeout(150);
        if (await p.$('.modal, .crm-modal')) await p.evaluate(() => document.querySelectorAll('.modal-bg, .crm-modal-bg, .modal-back, .overlay').forEach((x) => x.remove()));
        await p.evaluate((h) => { if (location.hash.slice(1) !== h) location.hash = h; }, r); await p.waitForTimeout(150);
      } catch (e) {}
    }
    fs.writeFileSync(out, JSON.stringify(Array.from(found.entries()).map(([s, w]) => ({ s, where: Array.from(w).slice(0, 3) })), null, 1));
    console.log('done', r, found.size);
  }
  // global New task form
  try { await p.evaluate(() => (location.hash = 'tasks')); await p.waitForTimeout(400); await p.evaluate(() => document.getElementById('newtask').click()); await p.waitForTimeout(400);
    const sc = await p.evaluate(() => { const m = Array.from(document.querySelectorAll('.modal, [role=dialog]')).pop(); if (!m) return null; m.setAttribute('data-scan', '1'); return '[data-scan]'; }); await scan('new task form', sc); await p.keyboard.press('Escape'); } catch (e) {}
  // sidebar + topbar
  await scan('shell', 'body');
  const list = Array.from(found.entries()).map(([s, w]) => ({ s, where: Array.from(w).slice(0, 3) })).sort((a, b) => a.s.localeCompare(b.s));
  fs.writeFileSync(out, JSON.stringify(list, null, 1));
  console.log('untranslated:', list.length, 'errors:', errs.length, errs.slice(0, 3)); await b.close();
})();
