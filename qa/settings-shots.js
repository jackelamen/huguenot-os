const { chromium } = require('playwright');
const serve = require('./serve.js');
const OUT = process.argv[2] || '/tmp/shots';
(async () => {
  require('fs').mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const errs = [];
  for (const [role, lang] of [['admin', 'en'], ['admin', 'ko'], ['member', 'en'], ['member', 'ko']]) {
    for (const w of [1440, 1024, 390]) {
      const ctx = await b.newContext({ viewport: { width: w, height: w === 390 ? 844 : 900 } });
      await serve(ctx);
      const pg = await ctx.newPage();
      pg.on('pageerror', (e) => errs.push(role + ' ' + w + ' ' + e.message));
      await pg.addInitScript(([role, lang]) => { if (!localStorage.getItem('x_init')) { localStorage.setItem('x_init', '1'); localStorage.setItem('hhos._tour.jack', JSON.stringify({ closed: true, at: '2099' })); localStorage.setItem('hhos._demorole', role); localStorage.setItem('hhos._lang', lang); } }, [role, lang]);
      await pg.goto('http://app.local/#settings'); await pg.waitForTimeout(900);
      const secs = await pg.$$eval('.set-rail a', (as) => as.map((a) => a.getAttribute('href').split('/')[1]));
      if (w === 1440) console.log(role, lang, secs.join(','));
      const only = process.env.ALL || w === 1440 || (lang === 'en' && role === 'admin');
      if (!only) { await ctx.close(); continue; }
      for (const s of secs) {
        await pg.goto('http://app.local/#settings/' + s); await pg.waitForTimeout(400);
        const ov = await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
        if (ov) errs.push('overflow ' + role + lang + w + ' ' + s);
        await pg.screenshot({ path: `${OUT}/${role}-${lang}-${w}-${s}.png`, fullPage: true });
      }
      await ctx.close();
    }
  }
  console.log('errors', errs);
  await b.close();
})();
