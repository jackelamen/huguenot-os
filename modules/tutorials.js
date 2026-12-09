/* Huguenot OS · Tutorials: learn a workflow by doing it on the real screens.
   Each tutorial runs in practice mode (HHOS.store.practice): every record made during it lives in
   memory only, nobody is notified, and the real data is read back when it ends. So nothing is left behind.
   A step is either "info" (Next) or "do": the card waits until the person has done the thing
   (step.done(S) turns true), ticks, and moves on by itself.
   Adding a tutorial: push a definition onto TUTORIALS (or call HHOS_TUTORIALS.add(def) from another
   module) with { id, en/ko {title, desc}, minutes, icon, setup(S), teardown(S)?, steps[] }. Steps:
     { id, en/ko {title, body}, route (hash or fn(S)), target (selector, list or fn(S)), do: true,
       done(S), enter(S), when(S), modal: true (needs a form open; goes back a step if it closes) }
   Text: English is the key; Korean is registered into HHOS_I18N.KO. Reuses the walkthrough's
   card, spotlight and sidebar glow styles (HHOS_TOUR.css). */
(function () {
  'use strict';
  const COLL = 'tutorial_progress';
  const I = () => window.HHOS_I18N;
  const ko = () => !!(I() && I().lang === 'ko');
  const t = (s) => (I() ? I().t(s) : s);
  const tr = (en, k) => (ko() ? k : en);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const S_ = () => HHOS.store;
  const L = (c) => HHOS.store.list(c);
  const G = (c, id) => HHOS.store.get(c, id);
  const q = (sel) => document.querySelector(sel);
  const admin = () => HHOS.isAdmin();
  const modalOpen = () => !!document.querySelector('.overlay .modal, .crm-modal-bg .crm-modal');
  const ids = (c) => new Set(L(c).map((r) => r.id));
  const newIn = (c, before, f) => L(c).find((r) => !before.has(r.id) && (!f || f(r)));
  const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const AK = () => window.HHOS_ASK;
  const REM_Q = /\b(remind|reminder)\b|알려\s?줘|알림|리마인드/i;
  const plus = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };

  // ------------------------------------------------------------------ practice records
  /** A practice project with two tasks for me, used by the Goals tutorial. */
  function seedProject(S) {
    const me = HHOS.me();
    const p = S_().put('projects', { id: 'tut_prj', name: tr('Practice: clinic welcome pack', '연습: 의원 웰컴 패키지'), owner: me, members: [], status: 'active', company: 'healthcare', color: '#12808a', start: plus(0), due: plus(21), goalId: '', createdBy: me }, { raw: true });
    S_().put('tasks', { id: 'tut_t1', title: tr('Practice: draft the welcome letter', '연습: 환영 편지 초안 쓰기'), projectId: p.id, assignee: me, status: 'todo', priority: 'med', due: plus(3), createdBy: me, order: 0 }, { raw: true });
    S_().put('tasks', { id: 'tut_t2', title: tr('Practice: order the gift boxes', '연습: 선물 상자 주문하기'), projectId: p.id, assignee: me, status: 'todo', priority: 'med', due: plus(7), createdBy: me, order: 1 }, { raw: true });
    S.project = p.id;
  }
  const projDone = (pid) => L('tasks').some((x) => x.projectId === pid && x.status === 'done');
  const goalCard = (S) => () => q('.mod-goals .gl[data-g="' + S.goal + '"]');

  // ------------------------------------------------------------------ tutorials
  const TUTORIALS = [
    {
      id: 'crm', icon: 'crm', tone: 'var(--accent)', minutes: 4,
      en: { title: 'Run an account in the CRM', desc: 'Add a clinic, move it through the pipeline, log a visit, set its next action and start trading.' },
      ko: { title: 'CRM에서 거래처 관리하기', desc: '의원을 추가하고, 파이프라인 단계를 옮기고, 방문을 기록하고, 다음 할 일을 정한 뒤 거래를 시작합니다.' },
      setup(S) { S.before = ids('crm_accounts'); },
      steps: [
        { id: 'crm-intro',
          en: { title: 'Practice the CRM', body: 'You will add a clinic and take it from first contact to trading. This is practice mode: everything you do disappears when the tutorial ends, and nobody is notified.' },
          ko: { title: 'CRM 연습', body: '의원을 하나 추가해서 첫 연락부터 거래 시작까지 진행해 봅니다. 연습 모드입니다. 여기서 한 일은 튜토리얼이 끝나면 모두 사라지고, 누구에게도 알림이 가지 않습니다.' } },
        { id: 'crm-bar', route: 'crm', target: ['.mod-crm .crm-bar'],
          en: { title: 'Four pipelines', body: 'Existing clinics, New clinic openings, CSO partners and Marketing clients. Each button shows how many are open. The faces on the right filter by owner.' },
          ko: { title: '네 개의 파이프라인', body: '기존 의원 전환, 신규 개원, CSO 계약, 병원 마케팅입니다. 버튼마다 진행 중인 수가 보입니다. 오른쪽 얼굴로 담당자별로 볼 수 있습니다.' } },
        { id: 'crm-new', do: true, route: 'crm', target: '.mod-crm [data-a=account]', done: () => !!q('.crm-modal'),
          en: { title: 'Add an account', body: 'Click Account.' },
          ko: { title: '거래처 추가', body: '거래처 버튼을 누르세요.' } },
        { id: 'crm-form', do: true, modal: true, target: '.crm-modal',
          done: (S) => { const a = newIn('crm_accounts', S.before); if (a) { S.acc = a.id; return true; } return false; },
          en: { title: 'Name it and save', body: 'Type a clinic name, for example 연습 의원. Leave the pipeline as Existing clinics and the stage as Target, then press Save. Every other field can wait.' },
          ko: { title: '이름을 쓰고 저장', body: '의원 이름을 쓰세요. 예: 연습 의원. 파이프라인은 기존 의원, 단계는 목표 그대로 두고 저장을 누르세요. 다른 칸은 나중에 채워도 됩니다.' } },
        { id: 'crm-stage', do: true, target: '.mod-crm .crm-steps-wrap',
          enter: (S) => { const a = G('crm_accounts', S.acc); S.stage0 = a ? a.stage : ''; },
          done: (S) => { const a = G('crm_accounts', S.acc); return !!a && a.stage !== S.stage0; },
          en: { title: 'Move it one stage', body: 'This is the account page. Click Contacted in the stage bar, as if you had just called the clinic.' },
          ko: { title: '한 단계 옮기기', body: '거래처 화면입니다. 방금 의원에 전화했다고 생각하고 단계 막대에서 접촉함을 누르세요.' } },
        { id: 'crm-log', do: true, target: '.mod-crm .crm-act form',
          done: (S) => L('crm_activities').some((x) => x.accountId === S.acc && x.type !== 'stage' && x.text !== 'Account created' && !/^Next action set/.test(x.text || '')),
          en: { title: 'Log what happened', body: 'Pick Call or Visit, write one line about it, and press Log. The next person to open this account will know where things stand.' },
          ko: { title: '있었던 일 기록', body: '전화나 방문을 고르고 한 줄로 적은 뒤 기록을 누르세요. 다음에 이 거래처를 여는 사람이 상황을 바로 알 수 있습니다.' } },
        { id: 'crm-next', do: true, target: '.mod-crm .crm-next',
          done: (S) => { const a = G('crm_accounts', S.acc); return !!(a && a.nextAction); },
          en: { title: 'Set the next action', body: 'Write the next step, for example Visit 원장 on Thursday, pick a date and press Save. It becomes a dated task on the owner’s list, so it cannot be forgotten.' },
          ko: { title: '다음 할 일 정하기', body: '다음 단계를 쓰세요. 예: 목요일 원장님 방문. 날짜를 고르고 저장을 누르세요. 담당자의 작업 목록에 마감일과 함께 들어가므로 잊히지 않습니다.' } },
        { id: 'crm-trade', do: true, target: '.mod-crm .crm-steps-wrap',
          done: (S) => { const a = G('crm_accounts', S.acc); return !!a && ['trading', 'growing'].includes(a.stage); },
          en: { title: 'Start trading', body: 'Terms agreed. Click Trading in the stage bar.' },
          ko: { title: '거래 시작', body: '조건이 합의되었습니다. 단계 막대에서 거래 중을 누르세요.' } },
        { id: 'crm-check', optional: true, target: (S) => () => { const s = document.querySelectorAll('.mod-crm .crm-sect'); return s.length ? s[0] : null; },
          en: { title: 'The set-up checklist started', body: 'Moving a clinic to Trading starts New account set-up: documents, prices, approval, SIMS and the first order. Each step is a task with an owner and a due date. Every stage move can also be undone for 10 seconds from the message at the bottom.' },
          ko: { title: '등록 체크리스트가 시작되었습니다', body: '의원을 거래 중으로 옮기면 신규 거래처 등록이 시작됩니다: 서류, 단가, 승인, SIMS, 첫 주문. 각 단계는 담당자와 마감일이 있는 작업입니다. 단계를 옮긴 직후 10초 동안은 아래 메시지에서 되돌릴 수도 있습니다.' } },
        { id: 'crm-board', do: true, target: '.mod-crm .crm-tabs',
          done: (S) => !!q('.mod-crm .crm-board .crm-card[data-id="' + S.acc + '"]'),
          en: { title: 'Back to the pipeline', body: 'Click Pipeline to see your clinic on the board.' },
          ko: { title: '파이프라인으로', body: '파이프라인을 눌러 보드에서 내 의원을 확인하세요.' } },
        { id: 'crm-card', target: (S) => () => q('.mod-crm .crm-board .crm-card[data-id="' + S.acc + '"]'),
          en: { title: 'Your clinic on the board', body: 'It sits in Trading with its next action and checklist. On the board you can also drag a card to another stage. Keep one next action on every account and the pipeline never goes quiet.' },
          ko: { title: '보드 위의 내 의원', body: '다음 할 일, 체크리스트와 함께 거래 중 열에 있습니다. 보드에서는 카드를 끌어 단계를 옮길 수도 있습니다. 거래처마다 다음 할 일을 하나씩 유지하면 파이프라인이 멈추지 않습니다.' } },
        { id: 'crm-end',
          en: { title: 'That is the CRM loop', body: 'Add, move, log, set the next action. Close this and the practice clinic is gone. Real accounts work exactly the same way.' },
          ko: { title: 'CRM의 기본 흐름입니다', body: '추가하고, 옮기고, 기록하고, 다음 할 일을 정합니다. 이 창을 닫으면 연습 의원은 사라집니다. 실제 거래처도 똑같이 하면 됩니다.' } },
      ],
    },
    {
      id: 'goals', icon: 'target', tone: 'var(--sky)', minutes: 3,
      en: { title: 'Connect work to company goals', desc: 'See how goals are set, link a project to a goal, finish a task and watch the goal move.' },
      ko: { title: '일을 회사 목표에 연결하기', desc: '목표가 어떻게 정해지는지 보고, 프로젝트를 목표에 연결하고, 작업을 끝내 목표가 움직이는 것을 확인합니다.' },
      setup(S) {
        S.before = ids('goals');
        seedProject(S);
        if (!admin()) {
          const g = S_().put('goals', { id: 'tut_goal', title: tr('Practice goal: 10 new clinics trading by the end of the year', '연습 목표: 연말까지 신규 거래 의원 10곳'), owner: HHOS.me(), period: String(new Date().getFullYear()), level: 'company', krs: [], pipelines: [], playbooks: [] }, { raw: true });
          S.goal = g.id;
        }
      },
      steps: [
        { id: 'goals-intro', when: admin,
          en: { title: 'Practice company goals', body: 'You will set a goal, link a project to it, finish a task and watch the goal move. Practice mode: nothing is saved and nobody is notified.' },
          ko: { title: '회사 목표 연습', body: '목표를 정하고, 프로젝트를 연결하고, 작업을 끝내 목표가 움직이는 것을 봅니다. 연습 모드라 아무것도 저장되지 않고 알림도 가지 않습니다.' } },
        { id: 'goals-intro-m', when: () => !admin(),
          en: { title: 'Practice company goals', body: 'Admins set the company goals. Your part is to make sure your work feeds one, and to finish it. You will link a project to a goal and watch the goal move. Practice mode: nothing is saved and nobody is notified.' },
          ko: { title: '회사 목표 연습', body: '회사 목표는 관리자가 정합니다. 내 몫은 내 일이 목표에 기여하게 하고, 그 일을 끝내는 것입니다. 프로젝트를 목표에 연결하고 목표가 움직이는 것을 봅니다. 연습 모드라 아무것도 저장되지 않고 알림도 가지 않습니다.' } },
        { id: 'goals-page', route: 'goals', target: ['.mod-goals .page-head'],
          en: { title: 'Company goals', body: 'A few big-picture goals for the year or the quarter. Nobody types progress in: it comes from the projects, CRM pipelines and checklists that feed each goal.' },
          ko: { title: '회사 목표', body: '한 해나 분기의 큰 목표 몇 가지입니다. 진행률은 누가 입력하지 않습니다. 각 목표에 기여하는 프로젝트, CRM 파이프라인, 체크리스트에서 계산됩니다.' } },
        // admins: create the goal
        { id: 'goals-new', when: admin, do: true, route: 'goals', target: '.mod-goals #ng', done: () => modalOpen(),
          en: { title: 'Set a goal', body: 'Click New goal.' },
          ko: { title: '목표 정하기', body: '새 목표를 누르세요.' } },
        { id: 'goals-form', when: admin, do: true, modal: true, target: '.overlay .modal',
          done: (S) => { const g = newIn('goals', S.before); if (g) { S.goal = g.id; return true; } return false; },
          en: { title: 'One sentence, one project', body: 'Write the goal in one sentence, for example 10 new clinics trading by the end of the year. Under Projects that feed it, tick Practice: clinic welcome pack. Then Save. Measures can wait.' },
          ko: { title: '한 문장, 한 프로젝트', body: '목표를 한 문장으로 쓰세요. 예: 연말까지 신규 거래 의원 10곳. 이 목표에 기여하는 프로젝트에서 연습: 의원 웰컴 패키지를 체크하고 저장하세요. 측정 지표는 나중에 넣어도 됩니다.' } },
        { id: 'goals-link-a', extra: true, when: (S) => admin() && !(G('projects', S.project) || {}).goalId, do: true, route: 'goals', target: (S) => () => q('.mod-goals .gl[data-g="' + S.goal + '"] [data-edit]') || (modalOpen() ? q('.overlay .modal') : null),
          done: (S) => (G('projects', S.project) || {}).goalId === S.goal,
          en: { title: 'Link the project', body: 'The practice project is not linked yet. Click Edit goal, tick Practice: clinic welcome pack under Projects that feed it, and Save.' },
          ko: { title: '프로젝트 연결', body: '연습 프로젝트가 아직 연결되지 않았습니다. 목표 편집을 누르고, 이 목표에 기여하는 프로젝트에서 연습: 의원 웰컴 패키지를 체크한 뒤 저장하세요.' } },
        // members: the goal exists; link their project from the project side
        { id: 'goals-loose', when: () => !admin(), route: 'goals', target: '.mod-goals .gl-loose', optional: true,
          en: { title: 'Work that feeds nothing', body: 'Your practice project is listed here, under Not feeding a goal. Work that moves no goal is the first thing to question.' },
          ko: { title: '목표와 연결되지 않은 일', body: '연습 프로젝트가 여기, 목표와 연결되지 않은 프로젝트에 있습니다. 어떤 목표도 움직이지 않는 일은 가장 먼저 따져 볼 대상입니다.' } },
        { id: 'goals-ep', when: () => !admin(), do: true, route: (S) => 'projects/' + S.project, target: '.mod-projects #ep', done: () => modalOpen(),
          en: { title: 'Open your project', body: 'This is the practice project, and it is yours. Click Edit project.' },
          ko: { title: '내 프로젝트 열기', body: '내 연습 프로젝트입니다. 프로젝트 편집을 누르세요.' } },
        { id: 'goals-pick', when: () => !admin(), do: true, modal: true, target: '.overlay .modal',
          done: (S) => (G('projects', S.project) || {}).goalId === S.goal,
          en: { title: 'Pick the goal it feeds', body: 'Under Feeds company goal, choose Practice goal: 10 new clinics trading, then Save. Every project should feed one company goal.' },
          ko: { title: '기여하는 목표 고르기', body: '기여하는 회사 목표에서 연습 목표: 신규 거래 의원 10곳을 고르고 저장하세요. 모든 프로젝트는 회사 목표 하나에 기여해야 합니다.' } },
        { id: 'goals-card', route: 'goals', target: goalCardT,
          en: { title: 'The goal and what feeds it', body: 'The project now shows under Fed by. The goal is at 0% because no task in it is done yet.' },
          ko: { title: '목표와 그것을 움직이는 일', body: '이제 프로젝트가 이 목표를 움직이는 일에 보입니다. 아직 끝난 작업이 없어서 목표는 0%입니다.' } },
        { id: 'goals-do', do: true, route: (S) => 'projects/' + S.project + '/board', target: '.mod-projects .board',
          done: (S) => projDone(S.project),
          en: { title: 'Finish a task', body: 'Drag one practice task into Done. If Done is off screen, scroll the board sideways first.' },
          ko: { title: '작업 하나 끝내기', body: '연습 작업 하나를 완료 열로 끌어 놓으세요. 완료 열이 보이지 않으면 보드를 옆으로 밀어 보세요.' } },
        { id: 'goals-moved', route: 'goals', target: goalCardT,
          en: { title: 'The goal moved', body: 'Half the project is done, so the goal is at 50%. Nobody typed that in. Win a clinic, finish a task or close the month, and the goals that work feeds move on their own.' },
          ko: { title: '목표가 움직였습니다', body: '프로젝트의 절반을 끝내서 목표가 50%가 되었습니다. 아무도 입력하지 않았습니다. 의원과 거래를 시작하거나, 작업을 끝내거나, 월마감을 하면 그 일이 기여하는 목표가 저절로 움직입니다.' } },
        { id: 'goals-measures', when: admin, route: 'goals', target: (S) => () => q('.mod-goals .gl[data-g="' + S.goal + '"] [data-edit]'),
          en: { title: 'Measures', body: 'In Edit goal you can add up to three numbers that prove the goal. Pick Comes from and they follow the CRM or the Invoice checker live, for example Clinics trading with us. With measures, progress follows the numbers instead of the projects.' },
          ko: { title: '측정 지표', body: '목표 편집에서 목표를 증명하는 숫자를 최대 3개까지 넣을 수 있습니다. 데이터 출처를 고르면 CRM이나 계산서 점검의 값을 자동으로 따라갑니다. 예: 거래 중인 의원 수. 지표가 있으면 진행률은 프로젝트 대신 숫자를 따릅니다.' } },
        { id: 'goals-end',
          en: { title: 'Every piece of work feeds a goal', body: 'Link each project to the goal it moves, then finish the work. Close this and the practice goal and project are gone.' },
          ko: { title: '모든 일은 목표에 기여합니다', body: '프로젝트마다 움직이는 목표를 연결하고, 일을 끝내세요. 이 창을 닫으면 연습 목표와 프로젝트는 사라집니다.' } },
      ],
    },
    {
      id: 'projects', icon: 'board', tone: 'var(--brass)', minutes: 4,
      en: { title: 'Run a project and its tasks', desc: 'Create a project, add tasks, move them across the board and see progress on the dashboard and in Tasks.' },
      ko: { title: '프로젝트와 작업 운영하기', desc: '프로젝트를 만들고, 작업을 추가하고, 보드에서 옮기고, 대시보드와 작업 화면에서 진행 상황을 확인합니다.' },
      setup(S) { S.before = ids('projects'); },
      steps: [
        { id: 'prj-intro',
          en: { title: 'Practice projects and tasks', body: 'You will create a project, add two tasks and finish one. Practice mode: nothing is saved and nobody is notified.' },
          ko: { title: '프로젝트와 작업 연습', body: '프로젝트를 만들고, 작업 두 개를 추가하고, 하나를 끝내 봅니다. 연습 모드라 아무것도 저장되지 않고 알림도 가지 않습니다.' } },
        { id: 'prj-new', do: true, route: 'projects', target: '.mod-projects #np', done: () => modalOpen(),
          en: { title: 'Start a project', body: 'Click New project.' },
          ko: { title: '프로젝트 시작', body: '새 프로젝트를 누르세요.' } },
        { id: 'prj-form', do: true, modal: true, target: '.overlay .modal',
          done: (S) => { const p = newIn('projects', S.before); if (p) { S.p = p.id; return true; } return false; },
          en: { title: 'Name, people, goal', body: 'Name it, for example 연습 프로젝트. You are the owner; tick the members who will work on it and pick the company goal it feeds. Then Save.' },
          ko: { title: '이름, 사람, 목표', body: '이름을 쓰세요. 예: 연습 프로젝트. 담당자는 나입니다. 함께 일할 멤버를 체크하고 기여하는 회사 목표를 고른 뒤 저장하세요.' } },
        { id: 'prj-add', do: true, route: (S) => 'projects/' + S.p, target: '.mod-projects #nt', done: () => modalOpen(),
          en: { title: 'Add a task', body: 'This is the project’s dashboard. Click Add task.' },
          ko: { title: '작업 추가', body: '프로젝트 대시보드입니다. 작업 추가를 누르세요.' } },
        { id: 'prj-task', do: true, modal: true, target: '.overlay .modal',
          done: (S) => L('tasks').some((x) => x.projectId === S.p),
          en: { title: 'Title, owner, due date', body: 'Write what needs doing and pick a due date. Leave yourself as the owner. If you give a task to someone else, they get a request and it stays yours until they accept. Save.' },
          ko: { title: '제목, 담당자, 마감일', body: '할 일을 쓰고 마감일을 고르세요. 담당자는 나로 두세요. 다른 사람에게 주면 요청이 가고, 상대가 수락할 때까지 내 작업으로 남습니다. 저장하세요.' } },
        { id: 'prj-boardtab', do: true, target: '.mod-projects .tabs', done: () => !!q('.mod-projects .board'),
          en: { title: 'Open the board', body: 'Click Board.' },
          ko: { title: '보드 열기', body: '보드를 누르세요.' } },
        { id: 'prj-quick', do: true, route: (S) => 'projects/' + S.p + '/board', target: '.mod-projects .col[data-col="todo"] .qa',
          done: (S) => L('tasks').filter((x) => x.projectId === S.p).length >= 2,
          en: { title: 'Quick add', body: 'Type a second task here and press Enter. Quick add is the fastest way to fill a board.' },
          ko: { title: '빠른 추가', body: '여기에 두 번째 작업을 쓰고 Enter를 누르세요. 보드를 채우는 가장 빠른 방법입니다.' } },
        { id: 'prj-drag', do: true, route: (S) => 'projects/' + S.p + '/board', target: '.mod-projects .board',
          done: (S) => projDone(S.p),
          en: { title: 'Finish one', body: 'Drag a task to Done. If Done is off screen, scroll the board sideways first. On the way, cards can sit in In progress or Review.' },
          ko: { title: '하나 끝내기', body: '작업 하나를 완료로 끌어 놓으세요. 완료 열이 보이지 않으면 보드를 옆으로 밀어 보세요. 중간에 진행 중이나 검토에 둘 수도 있습니다.' } },
        { id: 'prj-dash', do: true, target: '.mod-projects .tabs', done: () => !!q('.mod-projects .tabs [data-tab="overview"].on'),
          en: { title: 'Back to the dashboard', body: 'Click Dashboard.' },
          ko: { title: '대시보드로', body: '대시보드를 누르세요.' } },
        { id: 'prj-progress', target: '.mod-projects #pb',
          en: { title: 'Progress, late work, people', body: 'The dashboard shows how far the project is, what is late or due this week, who is on it and the goal it feeds. Check it before the weekly meeting.' },
          ko: { title: '진행률, 지연, 사람', body: '대시보드는 프로젝트가 얼마나 진행되었는지, 늦었거나 이번 주 마감인 일, 참여한 사람, 기여하는 목표를 보여줍니다. 주간 회의 전에 확인하세요.' } },
        { id: 'prj-tasks', route: 'tasks', target: ['.mod-tasks .page-head'],
          en: { title: 'Your tasks, everywhere', body: 'Every task assigned to you also lands in Tasks, grouped by due date, and on Home. Tick it in either place and the project board updates.' },
          ko: { title: '어디서나 보이는 내 작업', body: '나에게 맡겨진 작업은 작업 화면에도 마감일별로, 홈에도 나옵니다. 어느 쪽에서 체크해도 프로젝트 보드가 함께 바뀝니다.' } },
        { id: 'prj-end',
          en: { title: 'That is a project', body: 'Create it, link it to a goal, add tasks, move them to Done. Close this and the practice project and its tasks are gone.' },
          ko: { title: '프로젝트의 기본입니다', body: '만들고, 목표에 연결하고, 작업을 추가하고, 완료로 옮깁니다. 이 창을 닫으면 연습 프로젝트와 작업은 사라집니다.' } },
      ],
    },
    {
      id: 'assistant', icon: 'spark', tone: 'var(--violet)', minutes: 4,
      en: { title: 'Work with your assistant', desc: 'Open your assistant, ask it about your work, have it set a reminder, get the reminder, and add one yourself.' },
      ko: { title: '내 비서와 일하기', desc: '비서를 열고, 업무를 물어보고, 알림을 맡기고, 알림을 받아 보고, 직접 알림도 추가합니다.' },
      setup(S) {
        S.chat = AK() ? AK().thread() : []; if (AK()) { AK().close(); AK().restore([]); }
        S.rem = ids('reminders'); S.tasks = ids('tasks');
      },
      teardown(S) { if (AK()) { AK().close(); AK().restore(S.chat || []); } },
      steps: [
        { id: 'as-intro',
          en: { title: 'Meet your assistant', body: 'Everyone has their own assistant. It answers questions from the records you can open, sets reminders, drafts tasks and asks teammates for you. This is practice mode: reminders and tasks made here disappear when the tutorial ends.' },
          ko: { title: '나만의 비서', body: '모든 사람에게 자기 비서가 있습니다. 내가 열 수 있는 기록으로 질문에 답하고, 알림을 설정하고, 할 일을 초안으로 만들고, 동료에게 대신 물어봅니다. 연습 모드라 여기서 만든 알림과 할 일은 튜토리얼이 끝나면 사라집니다.' } },
        { id: 'as-open', do: true, target: '.ask-fab button', done: () => !!(AK() && AK().isOpen),
          en: { title: 'Open the chat', body: 'Your assistant lives in this round button at the bottom right of every page. Click it.' },
          ko: { title: '대화 열기', body: '비서는 모든 화면 오른쪽 아래의 이 동그란 버튼에 있습니다. 눌러 보세요.' } },
        { id: 'as-ask', do: true, target: '.ask-pane', enter: () => { if (AK() && !AK().isOpen) AK().open(); },
          done: () => !!(AK() && AK().thread().some((x) => x.q && !x.pending && !REM_Q.test(x.q))),
          en: { title: 'Ask a question', body: 'Type a question about your work and press Enter, for example: What is due for me this week? Or click one of the suggestions.' },
          ko: { title: '질문하기', body: '업무에 대해 질문을 쓰고 Enter를 누르세요. 예: 이번 주에 내 마감은 뭐야? 아래 제안을 눌러도 됩니다.' } },
        { id: 'as-answer', target: '.ask-pane .ask-body',
          en: { title: 'Answers come with their records', body: 'Small numbers in the answer link to the records it used; click one to open it. The assistant reads only what you are allowed to open. Your chat stays in this browser tab.' },
          ko: { title: '답에는 근거 기록이 붙습니다', body: '답 안의 작은 숫자는 근거가 된 기록으로 연결됩니다. 눌러서 열어 보세요. 비서는 내가 열 수 있는 것만 읽습니다. 대화는 이 브라우저 탭에만 남습니다.' } },
        { id: 'as-remind', do: true, target: '.ask-pane', enter: () => { if (AK() && !AK().isOpen) AK().open({ tab: 'chat' }); },
          done: (S) => { const r = newIn('reminders', S.rem); if (r) { S.r1 = r.id; return true; } return false; },
          en: { title: 'Ask for a reminder', body: 'Type: Remind me in 1 minute to stretch. Any wording works, like "at 3 PM" or "tomorrow at 9". The reminder is set at once; Undo on the card takes it back.' },
          ko: { title: '알림 맡기기', body: '이렇게 써 보세요: 1분 뒤에 스트레칭하라고 알려 줘. "오후 3시에", "내일 9시에"처럼 편하게 말해도 됩니다. 알림은 바로 설정되고, 카드의 실행 취소로 되돌릴 수 있습니다.' } },
        { id: 'as-tab', do: true, target: '.ask-pane .ask-tabs', enter: () => { if (AK() && !AK().isOpen) AK().open(); },
          done: () => !!(AK() && AK().isOpen && AK().tab === 'reminders'),
          en: { title: 'Your reminders', body: 'Click Reminders to see everything you asked to be reminded of.' },
          ko: { title: '내 알림', body: '알림 탭을 눌러 맡겨 둔 알림을 모두 보세요.' } },
        { id: 'as-add', do: true, target: '.ask-pane .rmd-quick', enter: () => { if (AK()) AK().open({ tab: 'reminders' }); },
          done: (S) => !!newIn('reminders', S.rem, (r) => r.id !== S.r1),
          en: { title: 'Add one yourself', body: 'Type what to remind you about, pick a time with a quick button such as Tomorrow 9 AM (or type "at 4 PM" in the text), then Add reminder.' },
          ko: { title: '직접 추가하기', body: '알릴 내용을 쓰고 내일 오전 9시 같은 빠른 버튼으로 시간을 고르세요. 글에 "오후 4시"라고 써도 됩니다. 그런 다음 알림 추가를 누르세요.' } },
        { id: 'as-pop', do: true, target: '.rmd-stack .rmd-card[data-r]',
          enter: (S) => { if (AK()) AK().close(); if (window.HHOS_REMIND) window.HHOS_REMIND.tick(); },
          done: (S) => { const r = S.r1 && G('reminders', S.r1); return !!(r && (r.status === 'done' || r.snoozedUntil)); },
          en: { title: 'The reminder pops up', body: 'When the time comes, a card pops up here with a soft chime, on any page of the OS. It can take up to a minute. Press Done, or 10 min later to push it back.' },
          ko: { title: '알림이 뜹니다', body: '시간이 되면 OS의 어느 화면에서든 부드러운 소리와 함께 여기에 카드가 뜹니다. 1분쯤 걸릴 수 있습니다. 완료를 누르거나 10분 뒤로 미뤄 보세요.' } },
        { id: 'as-task', do: true, when: () => HHOS.store.mode === 'supabase', target: '.ask-pane', enter: () => { if (AK()) AK().open({ tab: 'chat' }); },
          done: (S) => !!newIn('tasks', S.tasks, (x) => x.viaAssistant),
          en: { title: 'Hand it a task', body: 'Type: Add a task for me to call the bank on Friday. Tasks and CRM notes come back as a card; nothing is saved until you press Add task.' },
          ko: { title: '할 일 맡기기', body: '이렇게 써 보세요: 금요일에 은행에 전화하는 할 일 추가해 줘. 할 일과 CRM 기록은 카드로 돌아오고, 할 일 추가를 눌러야 저장됩니다.' } },
        { id: 'as-meet', target: '.ask-fab button', enter: () => { if (AK()) AK().close(); },
          en: { title: 'Meetings remind you too', body: 'If you are an attendee of a meeting in the OS, a card pops up 10 minutes before it starts, with a button to open the meeting. A count on this button means requests from teammates or reminders are waiting.' },
          ko: { title: '회의도 알려 줍니다', body: 'OS 회의에 참석자로 들어가 있으면 시작 10분 전에 회의 열기 버튼이 있는 카드가 뜹니다. 이 버튼의 숫자는 동료의 요청이나 알림이 기다린다는 뜻입니다.' } },
        { id: 'as-set', route: 'settings/alerts', target: '#alerts-card',
          en: { title: 'Make it yours', body: 'In Settings, Notifications: how early meeting alerts come, the chime, and browser notifications so alerts reach you in other tabs. Settings, My assistant changes its name, voice and what it remembers.' },
          ko: { title: '내게 맞추기', body: '설정 > 알림에서 회의 알림 시점과 알림음을 바꾸고, 다른 탭을 볼 때도 알림을 받도록 브라우저 알림을 켤 수 있습니다. 설정 > 내 비서에서는 이름, 말투, 기억을 바꿉니다.' } },
        { id: 'as-end',
          en: { title: 'That is your assistant', body: 'Ask it, tell it, or say "remind me". Close this and the practice reminders and tasks are gone; your own chat comes back.' },
          ko: { title: '이것이 내 비서입니다', body: '묻거나, 맡기거나, "알려 줘"라고 말하세요. 이 창을 닫으면 연습한 알림과 할 일은 사라지고 원래 대화가 돌아옵니다.' } },
      ],
    },
  ];
  function goalCardT(S) { return goalCard(S); }

  // ------------------------------------------------------------------ strings
  const UI_KO = {
    'Tutorials': '튜토리얼', 'Practice mode': '연습 모드', 'Nothing you do here is saved': '여기서 한 일은 저장되지 않습니다', 'Exit': '나가기',
    'Your turn': '직접 해 보세요', 'Done': '완료', 'Next': '다음', 'Back': '이전', 'Finish': '마침', 'Skip this step': '이 단계 건너뛰기',
    'Show me where': '위치 보기', 'Close the tutorial': '튜토리얼 닫기', 'Start': '시작', 'Practice again': '다시 연습',
    'Finished': '완료함', 'Not started': '시작 전', 'Started': '진행함',
    'Learn the main workflows by doing them on the real screens. Tutorials run in practice mode: nothing you do is saved and nobody is notified.': '실제 화면에서 직접 해 보며 주요 업무 흐름을 익힙니다. 튜토리얼은 연습 모드로 진행되어 여기서 한 일은 저장되지 않고 누구에게도 알림이 가지 않습니다.',
    'Tutorial finished. Practice changes were thrown away.': '튜토리얼을 마쳤습니다. 연습한 내용은 지웠습니다.',
    'Tutorial closed. Practice changes were thrown away.': '튜토리얼을 닫았습니다. 연습한 내용은 지웠습니다.',
    'For a tour of every page, use Settings, Walkthrough.': '모든 화면을 둘러보려면 설정 > 사용 안내를 이용하세요.',
    'Admins see extra steps for setting goals.': '관리자에게는 목표를 정하는 단계가 더 있습니다.',
  };
  const UI_PATTERNS = [['Step {n} of {m}', '{m}단계 중 {n}단계'], ['{n} min', '{n}분'], ['{n} steps', '{n}단계']];
  function tp(en, v) { let s = en; if (ko()) { const p = UI_PATTERNS.find(([e]) => e === en); if (p) s = p[1]; } return s.replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : m)); }
  function registerStrings() {
    const Lx = I(); if (!Lx) return;
    TUTORIALS.forEach((tu) => {
      Lx.KO[tu.en.title] = tu.ko.title; Lx.KO[tu.en.desc] = tu.ko.desc;
      tu.steps.forEach((s) => { Lx.KO[s.en.title] = s.ko.title; Lx.KO[s.en.body] = s.ko.body; });
    });
    Object.assign(Lx.KO, UI_KO);
  }
  registerStrings();

  // ------------------------------------------------------------------ progress (per person)
  const lsKey = () => 'hhos._tut.' + HHOS.me();
  const progress = {
    get() {
      let local = null; try { local = JSON.parse(localStorage.getItem(lsKey()) || 'null'); } catch (e) {}
      const row = G(COLL, HHOS.me());
      const a = (row && row.done) || {}, b = (local && local.done) || {};
      return { done: Object.assign({}, a, b), started: Object.assign({}, (row && row.started) || {}, (local && local.started) || {}) };
    },
    /** Saved only outside practice mode, so it survives the reload of real data. */
    mark(kind, id) {
      const cur = progress.get(); cur[kind][id] = new Date().toISOString();
      try { localStorage.setItem(lsKey(), JSON.stringify(cur)); } catch (e) {}
      if (S_().practice && S_().practice.on) return;
      const acct = HHOS.account; if (acct && acct.role === 'viewer') return;
      const me = HHOS.me(); const row = G(COLL, me);
      S_().put(COLL, Object.assign({ id: me, personId: me }, cur, row ? { createdBy: row.createdBy } : {}), { quiet: true });
    },
  };

  // ------------------------------------------------------------------ engine
  let run = null; // { tu, list, i, S, returnTo, timer, ok }
  let els = null; let raf = 0;
  const CSS = `
  .tut-bar{position:fixed;z-index:153;bottom:14px;left:50%;transform:translateX(-50%);display:flex;gap:10px;align-items:center;background:var(--ink);color:var(--panel);border-radius:999px;padding:6px 8px 6px 14px;font-size:13px;box-shadow:var(--shadow);white-space:nowrap}
  .tut-bar b{font-weight:600;color:#ffd7c9}
  .tut-bar .btn{min-height:28px;padding:2px 12px;font-size:12px;border-radius:999px;background:transparent;color:inherit;border-color:rgba(255,255,255,.35)}
  .tut-bar .btn:hover{background:rgba(255,255,255,.12)}
  @media (max-width:600px){.tut-bar span.tut-sub{display:none}}
  .tour-card .tut-do{display:flex;gap:8px;align-items:center;margin:10px 0 0;padding:8px 10px;border-radius:8px;background:var(--sky-soft);color:var(--ink);font-size:13px;font-weight:500}
  .tour-card .tut-do i{width:8px;height:8px;border-radius:50%;background:var(--sky);flex:none;animation:tutp 1.2s ease-in-out infinite}
  .tour-card .tut-do.ok{background:color-mix(in srgb,var(--ok) 16%,var(--panel))}
  .tour-card .tut-do.ok i{background:var(--ok);animation:none}
  @keyframes tutp{50%{opacity:.25}}
  @media (prefers-reduced-motion:reduce){.tour-card .tut-do i{animation:none}}
  .tour-card.tut-compact{width:min(640px,calc(100vw - 24px));padding:12px 44px 12px 16px}
  .tour-card.tut-compact h2{font-size:16px;margin-bottom:2px}.tour-card.tut-compact p{margin:0;font-size:13.5px}
  .tour-card.tut-compact .tour-bar,.tour-card.tut-compact .tour-ch{display:none}.tour-card.tut-compact .tut-do{margin:0;padding:5px 10px}.tour-card.tut-compact .tour-foot{margin-top:8px}.tour-card.tut-compact .btn{min-height:32px}
  html.tut-on .tour-card{z-index:154}
  @media (max-width:600px){html.tut-on .ask-pane{top:auto;height:60vh;border-radius:18px 18px 0 0}body.ask-open .tut-bar{bottom:76px}}
  html.tut-on .overlay,html.tut-on .crm-modal-bg{padding-top:158px}
  html.tut-on .overlay .modal,html.tut-on .crm-modal{max-height:calc(100vh - 176px)}
  @media (max-width:600px){html.tut-on .overlay,html.tut-on .crm-modal-bg{padding-top:180px}html.tut-on .overlay .modal,html.tut-on .crm-modal{max-height:calc(100vh - 196px)}}
  .tour-spot.tut-live{box-shadow:0 0 0 2px var(--sky),0 0 0 9999px rgba(14,23,28,.38)}
  .mod-learn .tut-list{display:grid;gap:12px;max-width:820px}
  .mod-learn .tut-row{display:grid;grid-template-columns:44px 1fr auto;gap:16px;align-items:center;padding:18px 20px}
  .mod-learn .tut-ic{width:44px;height:44px;border-radius:12px;display:grid;place-items:center;background:color-mix(in srgb,var(--tc) 13%,var(--panel));color:var(--tc)}
  .mod-learn .tut-row h2{font-size:17px;margin:0 0 4px}
  .mod-learn .tut-row p{margin:0;color:var(--muted);font-size:14px;line-height:1.5}
  .mod-learn .tut-meta{display:flex;gap:10px;align-items:center;margin-top:8px;font-size:12px;color:var(--muted)}
  .mod-learn .tut-meta .okc{color:var(--ok);font-weight:600}
  .mod-learn .tut-foot{margin-top:18px;font-size:13px;color:var(--muted)}
  @media (max-width:600px){.mod-learn .tut-row{grid-template-columns:36px 1fr}.mod-learn .tut-row .btn{grid-column:1/-1}.mod-learn .tut-ic{width:36px;height:36px}}
  `;
  function ensureCss() {
    if (window.HHOS_TOUR && window.HHOS_TOUR.css) window.HHOS_TOUR.css();
    if (document.getElementById('tut-css')) return;
    const s = document.createElement('style'); s.id = 'tut-css'; s.textContent = CSS; document.head.appendChild(s);
  }

  const curHash = () => location.hash.replace(/^#\/?/, '');
  const val = (x, S) => (typeof x === 'function' ? x(S) : x);
  function resolveTarget(step) {
    let tg = step.target; if (!tg) return [];
    tg = typeof tg === 'function' ? tg(run.S) : tg; // a step target may be fn(S) returning a selector, list or fn
    let out = typeof tg === 'function' ? tg() : Array.isArray(tg) ? tg.map((s) => q(s)) : q(tg);
    out = (Array.isArray(out) ? out : [out]).filter((x) => x && x.getClientRects().length);
    return out;
  }
  function unionRect(list) {
    const rs = list.map((x) => x.getBoundingClientRect());
    const top = Math.min(...rs.map((r) => r.top)), left = Math.min(...rs.map((r) => r.left));
    const bottom = Math.max(...rs.map((r) => r.bottom)), right = Math.max(...rs.map((r) => r.right));
    return { top, left, bottom, right, width: right - left, height: bottom - top };
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function waitFor(step, ms) {
    const t0 = Date.now();
    for (;;) {
      if (!run) return [];
      const got = resolveTarget(step);
      if (got.length || !step.target || Date.now() - t0 > ms) return got;
      await sleep(80);
    }
  }
  const shown = (s) => !s.when || s.when(run.S);
  /** Walk the full step list; hidden steps (when() false right now) are skipped in the direction of travel. */
  async function show(i, dir) {
    if (!run) return;
    clearInterval(run.timer);
    const all = run.tu.steps; dir = dir < 0 ? -1 : 1;
    while (i >= 0 && i < all.length && !shown(all[i])) i += dir;
    if (i < 0) { i = 0; while (i < all.length && !shown(all[i])) i++; }
    if (i >= all.length) return finish();
    run.i = i; run.ok = false;
    const step = all[i]; const S = run.S;
    // A form step needs its form: if it is not open, go back to the step that opens it.
    if (step.modal && !modalOpen()) { if (dir > 0) await sleep(250); if (!run || run.i !== i) return; if (!modalOpen() && !(step.done && step.done(S))) return show(i - 1, -1); }
    if (!step.modal && dir < 0 && modalOpen()) closeModals();
    if (step.enter) step.enter(S);
    const r = val(step.route, S);
    if (r && curHash() !== r && !resolveTarget(step).length) { if (!step.modal) closeModals(); location.hash = '#' + r; await sleep(80); }
    const got = step.target ? await waitFor(step, 2500) : [];
    if (!run || run.i !== i) return;
    if (step.target && !got.length && step.optional) return show(i + dir, dir);
    if (got.length) {
      const r0 = unionRect(got); const vh = window.innerHeight;
      if (r0.top < 60 || r0.bottom > vh - 20) { got[0].scrollIntoView({ block: r0.height > vh * 0.6 ? 'start' : 'center', behavior: 'instant' }); }
    }
    draw(step, got);
    if (step.do) {
      if (step.done && step.done(S)) return complete(i);
      run.timer = setInterval(() => {
        if (!run || run.i !== i) return;
        if (step.done && step.done(S)) return complete(i);
        if (step.modal && !modalOpen()) { clearInterval(run.timer); setTimeout(() => { if (run && run.i === i && !(step.done && step.done(S))) show(i - 1, -1); }, 300); }
      }, 250);
    }
  }
  function complete(i) {
    if (!run || run.i !== i || run.ok) return;
    clearInterval(run.timer); run.ok = true;
    const d = els && els.card.querySelector('.tut-do'); if (d) { d.classList.add('ok'); d.querySelector('span').textContent = t('Done'); }
    setTimeout(() => { if (run && run.i === i) show(i + 1, 1); }, 700);
  }
  function closeModals() {
    document.querySelectorAll('.overlay, .crm-modal-bg').forEach((o) => o.remove());
  }

  function draw(step, got) {
    ensureCss();
    if (!els) {
      const block = document.createElement('div'); block.className = 'tour-block dim';
      const spot = document.createElement('div'); spot.className = 'tour-spot tut-live';
      const glow = document.createElement('div'); glow.className = 'tour-nav'; glow.hidden = true; glow.setAttribute('aria-hidden', 'true');
      const card = document.createElement('div'); card.className = 'tour-card'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-labelledby', 'tut-h'); card.dataset.noI18n = '';
      const bar = document.createElement('div'); bar.className = 'tut-bar'; bar.dataset.noI18n = '';
      block.addEventListener('click', (e) => e.stopPropagation());
      document.body.append(block, spot, glow, card, bar);
      els = { block, spot, glow, card, bar };
      window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
      document.addEventListener('keydown', onKey, true);
    }
    els.bar.innerHTML = `<b>${esc(t('Practice mode'))}</b><span class="tut-sub">${esc(t('Nothing you do here is saved'))}</span><button class="btn" data-exit>${esc(t('Exit'))}</button>`;
    els.bar.querySelector('[data-exit]').onclick = () => stop();
    els.target = got && got.length ? got : null; els.step = step;
    const vis = run.tu.steps.filter(shown); const pos = Math.max(0, vis.indexOf(step));
    const last = run.tu.steps.slice(run.i + 1).every((x) => !shown(x));
    const pct = Math.round(((pos + 1) / vis.length) * 100); const i = run.i;
    els.card.classList.toggle('tut-compact', !!step.modal);
    els.card.innerHTML =
      `<button class="btn ghost icon sm tour-x" data-x aria-label="${esc(t('Close the tutorial'))}">×</button>` +
      `<div class="tour-ch"><b>${esc(t(run.tu.en.title))}</b><span>${esc(tp('Step {n} of {m}', { n: pos + 1, m: vis.length }))}</span></div>` +
      `<h2 id="tut-h">${esc(t(step.en.title))}</h2><p>${esc(t(step.en.body))}</p>` +
      (step.do && !step.modal ? `<div class="tut-do" aria-live="polite"><i></i><span>${esc(t('Your turn'))}</span></div>` : '') +
      `<div class="tour-bar" aria-hidden="true"><i style="width:${pct}%"></i></div>` +
      `<div class="tour-foot">` + (step.modal ? `<div class="tut-do" aria-live="polite"><i></i><span>${esc(t('Your turn'))}</span></div>` : '') +
      (step.do ? `<button class="btn link" data-skip>${esc(t('Skip this step'))}</button>` : '') +
      (step.target && !els.target ? `<button class="btn link" data-where>${esc(t('Show me where'))}</button>` : '') +
      `<span class="sp"></span>${pos > 0 ? `<button class="btn" data-back>${esc(t('Back'))}</button>` : ''}` +
      (step.do ? '' : `<button class="btn primary" data-next>${esc(t(last ? 'Finish' : 'Next'))}</button>`) +
      `</div>`;
    const c = els.card; const on = (sel, fn) => { const b = c.querySelector(sel); if (b) b.onclick = fn; };
    on('[data-x]', () => stop());
    on('[data-back]', () => show(run.i - 1, -1));
    on('[data-next]', () => show(run.i + 1, 1));
    on('[data-skip]', () => { if (step.modal) closeModals(); show(run.i + 1, 1); });
    on('[data-where]', () => { const r = val(step.route, run.S); if (r) location.hash = '#' + r; setTimeout(() => show(run.i, 1), 150); });
    // Info steps keep the page still; "do" steps leave it free to click.
    els.block.hidden = !!step.do;
    els.block.classList.toggle('dim', !els.target);
    els.spot.hidden = !els.target;
    place();
    const f = c.querySelector('[data-next]'); if (f) f.focus({ preventScroll: true });
  }

  const narrow = () => window.innerWidth <= 900;
  function navLinkFor(step) {
    if (!step || narrow()) return null;
    const r = val(step.route, run && run.S) || curHash(); if (!r) return null;
    const vis = (a) => a && a.offsetParent !== null && a.getBoundingClientRect().height > 0;
    const exact = q('.side .nav a[href="#' + r + '"]'); if (vis(exact)) return exact;
    const top = q('.side .nav a[href="#' + r.split('/')[0] + '"]'); return vis(top) ? top : null;
  }
  function placeGlow() {
    const g = els && els.glow; if (!g) return;
    const a = els.target ? navLinkFor(els.step) : null;
    if (!a || modalOpen()) { g.hidden = true; return; }
    const r = a.getBoundingClientRect();
    g.innerHTML = '<div class="nav"></div>'; const cl = a.cloneNode(true); cl.removeAttribute('href'); cl.classList.remove('on'); g.firstChild.appendChild(cl);
    Object.assign(g.style, { top: r.top + 'px', left: r.left + 'px', width: r.width + 'px', height: r.height + 'px' });
    g.hidden = false;
  }
  function place() {
    if (!els) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      if (!els) return;
      placeGlow();
      const card = els.card; const vw = window.innerWidth, vh = window.innerHeight; const pad = 6, gap = 14, m = 12;
      card.style.bottom = ''; card.style.width = ''; // natural width first: measuring the width set by the last pass made the card flip between two places
      const cw = card.offsetWidth, ch = card.offsetHeight;
      if (!els.target) {
        if (els.step && els.step.do && vw <= 600) { card.style.left = ''; card.style.top = m + 'px'; card.style.bottom = 'auto'; }
        else if (els.step && els.step.do) { card.style.left = Math.max(m, vw - cw - m - 8) + 'px'; card.style.top = Math.max(m, vh - ch - m - 8) + 'px'; }
        else { card.style.left = Math.max(m, (vw - cw) / 2) + 'px'; card.style.top = Math.max(m, (vh - ch) / 2) + 'px'; }
        return;
      }
      let live = els.target.filter((x) => x.isConnected);
      if (!live.length && els.step) { live = resolveTarget(els.step); if (live.length) els.target = live; }
      if (!live.length) { els.spot.hidden = true; return; }
      els.spot.hidden = false;
      const r = unionRect(live);
      const s = { top: r.top - pad, left: r.left - pad, width: r.width + pad * 2, height: r.height + pad * 2 };
      Object.assign(els.spot.style, { top: s.top + 'px', left: s.left + 'px', width: s.width + 'px', height: s.height + 'px' });
      // Forms fill the middle of the screen: a slim card sits above them instead of on top of their buttons.
      if (els.step && els.step.modal) { card.style.left = Math.max(m, (vw - cw) / 2) + 'px'; card.style.top = m + 'px'; card.style.bottom = 'auto'; return; }
      if (vw <= 600) { const low = s.top + s.height / 2 > vh * 0.55; card.style.left = ''; card.style.top = low ? m + 'px' : ''; card.style.bottom = low ? 'auto' : ''; return; }
      // Beside the target if there is room; a slimmer card if the gap is a bit narrow (forms in the middle).
      card.style.width = '';
      const roomR = vw - (s.left + s.width) - gap - m, roomL = s.left - gap - m;
      const roomV = Math.max(vh - (s.top + s.height) - gap - m, s.top - gap - m);
      if (roomR < cw && roomL < cw && roomV < ch && Math.max(roomR, roomL) >= 280 && vw > 600) { card.style.width = Math.floor(Math.max(roomR, roomL)) + 'px'; }
      const cw2 = card.offsetWidth, ch2 = card.offsetHeight;
      return position(s, cw2, ch2, vw, vh, gap, m);
    });
  }
  function position(s, cw, ch, vw, vh, gap, m) {
      const card = els.card;
      const fits = { right: vw - (s.left + s.width) - gap - m >= cw, left: s.left - gap - m >= cw, below: vh - (s.top + s.height) - gap - m >= ch, above: s.top - gap - m >= ch };
      const clampY = (v) => Math.min(Math.max(m, v), vh - ch - m), clampX = (v) => Math.min(Math.max(m, v), vw - cw - m);
      let x, y;
      if (fits.right) { x = s.left + s.width + gap; y = clampY(s.top); }
      else if (fits.left) { x = s.left - gap - cw; y = clampY(s.top); }
      else if (fits.below) { y = s.top + s.height + gap; x = clampX(s.left); }
      else if (fits.above) { y = s.top - gap - ch; x = clampX(s.left); }
      else { x = vw - cw - m - 8; y = vh - ch - m - 8; }
      card.style.left = x + 'px'; card.style.top = y + 'px';
  }
  // Keep the spotlight on moving targets (forms that grow, boards that redraw).
  setInterval(() => { if (run && els) place(); }, 400);

  function onKey(e) {
    if (!run) return;
    if (e.key === 'Escape' && !modalOpen()) { e.preventDefault(); e.stopPropagation(); stop(); }
  }
  function teardown() {
    if (els) { ['block', 'spot', 'glow', 'card', 'bar'].forEach((k) => els[k].remove()); window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); document.removeEventListener('keydown', onKey, true); }
    els = null;
  }
  async function end(msg, finished) {
    if (!run) return;
    const r = run; run = null; clearInterval(r.timer); teardown(); closeModals(); document.documentElement.classList.remove('tut-on');
    try { if (r.tu.teardown) r.tu.teardown(r.S); } catch (e) { console.error(e); }
    if (S_().practice) await S_().practice.end();
    if (finished) progress.mark('done', r.tu.id);
    HHOS.ui.toast(t(msg));
    location.hash = '#' + (r.returnTo || 'learn');
    if (HHOS.refresh) HHOS.refresh();
  }
  const stop = () => end('Tutorial closed. Practice changes were thrown away.', false);
  const finish = () => end('Tutorial finished. Practice changes were thrown away.', true);

  function start(id, opts) {
    opts = opts || {};
    const tu = TUTORIALS.find((x) => x.id === id); if (!tu || run) return;
    if (window.HHOS_TOUR && window.HHOS_TOUR.running) return;
    const acct = HHOS.account; if (acct && acct.role === 'viewer') { HHOS.ui.toast(t('Your account is read-only'), 'bad'); return; }
    progress.mark('started', tu.id);
    closeModals();
    S_().practice.start(); ensureCss(); document.documentElement.classList.add('tut-on');
    run = { tu, i: 0, S: {}, returnTo: opts.returnTo || curHash() || 'learn', timer: 0 };
    try { tu.setup && tu.setup(run.S); } catch (e) { console.error(e); }
    show(0, 1);
  }
  function add(def) { if (!def || !def.id || TUTORIALS.some((x) => x.id === def.id)) return; TUTORIALS.push(def); registerStrings(); }

  // ------------------------------------------------------------------ the Tutorials page
  function mount(el, ctx) {
    ensureCss();
    el.classList.add('mod-learn');
    const draw = () => {
      const p = progress.get();
      el.innerHTML = `<div class="page-head"><div><h1>${esc(t('Tutorials'))}</h1></div></div>
        <p class="muted" style="max-width:720px;margin:-6px 0 20px">${esc(t('Learn the main workflows by doing them on the real screens. Tutorials run in practice mode: nothing you do is saved and nobody is notified.'))}</p>
        <div class="tut-list">${TUTORIALS.map((tu) => {
          const n = tu.steps.filter((s) => !s.extra && (!s.when || s.when({}))).length; const done = p.done[tu.id]; const st = p.started[tu.id];
          return `<div class="card tut-row"><span class="tut-ic" style="--tc:${tu.tone || 'var(--accent)'}">${ctx.ui.icon(tu.icon || 'learn', 22)}</span>
            <div><h2>${esc(t(tu.en.title))}</h2><p>${esc(t(tu.en.desc))}</p>
              <div class="tut-meta"><span>${esc(tp('{n} min', { n: tu.minutes }))}</span><span>·</span><span>${esc(tp('{n} steps', { n }))}</span><span>·</span>${done ? `<span class="okc">✓ ${esc(t('Finished'))}</span>` : `<span>${esc(t(st ? 'Started' : 'Not started'))}</span>`}</div></div>
            <button class="btn ${done ? '' : 'primary'}" data-tut="${esc(tu.id)}">${esc(t(done ? 'Practice again' : 'Start'))}</button></div>`;
        }).join('')}</div>
        <p class="tut-foot">${esc(t('For a tour of every page, use Settings, Walkthrough.'))}${admin() ? '' : ' ' + esc(t('Admins see extra steps for setting goals.'))}</p>`;
      el.querySelectorAll('[data-tut]').forEach((b) => (b.onclick = () => start(b.dataset.tut, { returnTo: 'learn' })));
    };
    return ctx.ui.live(el, [COLL, 'people'], draw);
  }

  HHOS.register({ id: 'learn', label: 'Tutorials', group: 'Resources', order: 30, icon: 'learn', mount });
  window.HHOS_TUTORIALS = { start, add, list: () => TUTORIALS.slice(), progress, get running() { return !!run; } };
})();
