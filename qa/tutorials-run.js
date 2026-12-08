// Drive each tutorial end to end in demo mode and check nothing is left in the store.
// W=1440 H=900 node qa/tutorials-run.js [admin|member] [en|ko] [screenshot-dir]
const { chromium } = require('playwright'); const serve = require('./serve.js');
const role = process.argv[2] || 'admin', lang = process.argv[3] || 'en', shots = process.argv[4] || '';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: +(process.env.W||1440), height: +(process.env.H||900) } }); await serve(ctx);
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', (e) => errs.push(String(e))); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.addInitScript(([role, lang]) => { if (!localStorage.getItem('x_init')) { localStorage.setItem('x_init', '1'); localStorage.setItem('hhos._tour.jack', JSON.stringify({ closed: true, at: '2099' })); localStorage.setItem('hhos._demorole', role); localStorage.setItem('hhos._lang', lang); } }, [role, lang]);
  await pg.goto('http://app.local/#learn'); await pg.waitForSelector('.mod-learn [data-tut]');
  const snap = () => pg.evaluate(() => ['crm_accounts', 'crm_activities', 'tasks', 'projects', 'goals', 'notifications', 'activity', 'pb_runs'].map((c) => c + ':' + HHOS.store.list(c).length + '/' + JSON.parse(localStorage.getItem('hhos.' + c) || '[]').length).join(' '));
  const before = await snap();
  let n = 0;
  const title = () => pg.$eval('#tut-h', (e) => e.textContent).catch(() => '');
  const shot = async (name) => { if (shots) await pg.screenshot({ path: shots + '/' + name + '.png' }); };
  const step = async (want) => { const t0 = Date.now(); for (;;) { const id = await pg.evaluate(() => { const r = window.HHOS_TUTORIALS; return r && r.running ? document.querySelector('#tut-h').textContent : '(none)'; }); if (id.includes(want)) { n++; return; } if (Date.now() - t0 > 6000) throw new Error('wanted step "' + want + '", got "' + id + '"'); await pg.waitForTimeout(100); } };
  const next = () => pg.click('.tour-card [data-next]');
  const T = (en, ko) => (lang === 'ko' ? ko : en);
  async function finishOne() {
    const w = await pg.evaluate(() => innerWidth);
    if (w >= 1300) return pg.dragAndDrop('.col[data-col=todo] .kc >> nth=0', '.col[data-col=done]');
    await pg.evaluate(() => { const src = document.querySelector('.col[data-col=todo] .kc'); const dst = document.querySelector('.col[data-col=done]'); const dt = new DataTransfer();
      src.dispatchEvent(new DragEvent('dragstart', { dataTransfer: dt, bubbles: true })); dst.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true })); dst.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); src.dispatchEvent(new DragEvent('dragend', { dataTransfer: dt, bubbles: true })); });
  }
  async function run(id, fn) { await pg.goto('http://app.local/#learn'); await pg.waitForSelector('.mod-learn [data-tut]'); await pg.click(`[data-tut=${id}]`); await fn(); await pg.waitForFunction(() => !HHOS_TUTORIALS.running); await pg.waitForTimeout(400); console.log(id, 'done; steps', n, 'store', await snap()); n = 0; }

  await run('crm', async () => {
    await step(T('Practice the CRM', 'CRM 연습')); await shot('crm-01-intro'); await next();
    await step(T('Four pipelines', '네 개의')); await shot('crm-02-bar'); await next();
    await step(T('Add an account', '거래처 추가')); await shot('crm-03-add'); await pg.click('.mod-crm [data-a=account]');
    await step(T('Name it', '이름을')); await pg.fill('.crm-modal [name=name]', '연습 의원'); await shot('crm-04-form'); await pg.click('.crm-modal button.primary');
    await step(T('Move it one stage', '한 단계')); await shot('crm-05-stage'); await pg.click('.crm-steps-wrap [data-step=contacted]');
    await step(T('Log what', '있었던')); await pg.fill('.crm-act textarea', 'Called the clinic'); await shot('crm-06-log'); await pg.click('.crm-act form button.primary');
    await step(T('Set the next', '다음 할 일')); await pg.fill('.crm-next [data-na]', 'Visit on Thursday'); await pg.fill('.crm-next [data-nd]', '2026-12-10'); await shot('crm-07-next'); await pg.click('.crm-next [data-savena]');
    await step(T('Start trading', '거래 시작')); await pg.click('.crm-steps-wrap [data-step=trading]');
    await step(T('set-up checklist', '등록 체크리스트')); await shot('crm-08-check'); await next();
    await step(T('Back to the pipeline', '파이프라인으로')); await pg.click('.mod-crm .crm-tabs button >> nth=0');
    await step(T('Your clinic on the board', '보드 위의')); await shot('crm-09-card'); await next();
    await step(T('CRM loop', '기본 흐름')); await next();
  });
  await run('projects', async () => {
    await step(T('Practice projects', '프로젝트와 작업 연습')); await next();
    await step(T('Start a project', '프로젝트 시작')); await pg.click('.mod-projects #np');
    await step(T('Name, people', '이름, 사람')); await pg.fill('.overlay [name=name]', '연습 프로젝트'); await shot('prj-01-form'); await pg.click('.overlay button[type=submit]');
    await step(T('Add a task', '작업 추가')); await shot('prj-02-add'); await pg.click('.mod-projects #nt');
    await step(T('Title, owner', '제목, 담당자')); await pg.fill('.overlay [name=title]', 'Write the brief'); await pg.click('.overlay button[type=submit]');
    await step(T('Open the board', '보드 열기')); await pg.click('.mod-projects [data-tab=board]');
    await step(T('Quick add', '빠른 추가')); await shot('prj-03-quick'); await pg.fill('.col[data-col=todo] .qa input', 'Second task'); await pg.press('.col[data-col=todo] .qa input', 'Enter');
    await step(T('Finish one', '하나 끝내기')); await pg.waitForTimeout(600); await shot('prj-04-drag'); await finishOne(); await shot('after-drag');
    await step(T('Back to the dashboard', '대시보드로')); await pg.click('.mod-projects [data-tab=overview]');
    await step(T('Progress, late', '진행률')); await shot('prj-05-dash'); await next();
    await step(T('Your tasks, everywhere', '어디서나')); await next();
    await step(T('That is a project', '프로젝트의 기본')); await next();
  });
  await run('goals', async () => {
    if (role === 'admin') {
      await step(T('Practice company goals', '회사 목표 연습')); await next();
      await step(T('Company goals', '회사 목표')); await next();
      await step(T('Set a goal', '목표 정하기')); await pg.click('.mod-goals #ng');
      await step(T('One sentence', '한 문장')); await pg.fill('.overlay [name=title]', '10 new clinics trading'); await pg.click('.overlay label:has([data-proj][value=tut_prj])'); await shot('goal-01-form'); await pg.click('.overlay button[type=submit]');
    } else {
      await step(T('Practice company goals', '회사 목표 연습')); await shot('goal-m-01'); await next();
      await step(T('Company goals', '회사 목표')); await next();
      await step(T('Work that feeds nothing', '목표와 연결되지')); await shot('goal-m-02-loose'); await next();
      await step(T('Open your project', '내 프로젝트')); await pg.click('.mod-projects #ep');
      await step(T('Pick the goal', '기여하는 목표')); await pg.selectOption('.overlay [name=goalId]', 'tut_goal'); await shot('goal-m-03-pick'); await pg.click('.overlay button[type=submit]');
    }
    await step(T('The goal and what feeds it', '목표와 그것을')); await shot('goal-02-card'); await next();
    await step(T('Finish a task', '작업 하나')); await finishOne(); await shot('after-drag');
    await step(T('The goal moved', '목표가 움직')); await shot('goal-03-moved'); console.log('  goal text:', await pg.$eval('.tour-spot', () => document.querySelector('.mod-goals .gl[data-g] .gl-pct') ? Array.from(document.querySelectorAll('.mod-goals .gl')).map(g=>g.querySelector('h2').textContent+' '+g.querySelector('.gl-pct b').textContent).join(' | ') : '?')); await next();
    if (role === 'admin') { await step(T('Measures', '측정 지표')); await next(); }
    await step(T('Every piece of work', '모든 일은')); await next();
  });
  const after = await snap();
  console.log(before === after ? 'STORE UNCHANGED' : 'STORE CHANGED\n' + before + '\n' + after);
  const missing = await pg.evaluate(() => (window.HHOS_I18N && HHOS_I18N.missing ? HHOS_I18N.missing() : null));
  if (lang === 'ko') console.log('missing ko:', JSON.stringify(missing).slice(0, 800));
  console.log('errors:', errs.slice(0, 10));
  await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
