/* Huguenot OS · Walkthrough: a step-by-step tour of the real screens for new members.
   Starts by itself on a person's first visit. Progress is saved per person in the
   `tour_progress` collection (row id = person id) with a copy in localStorage.
   Settings > Walkthrough replays the whole tour, one chapter or one step.
   Text: English is the key, Korean goes into the shared i18n table (HHOS_I18N.KO).
   Anchors: sidebar a[href="#id"], .lens, #bell, #langsw, #newtask, .page-head and a few
   module ids. If a target is missing the step is skipped (optional) or shown centered. */
(function () {
  'use strict';
  const VERSION = 1;
  const COLL = 'tour_progress';
  const I = () => window.HHOS_I18N;
  const ko = () => !!(I() && I().lang === 'ko');
  const t = (s) => (I() ? I().t(s) : s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const demo = () => HHOS.store.mode === 'local';
  const admin = () => HHOS.isAdmin();

  // ------------------------------------------------------------------ chapters and steps
  const CHAPTERS = [
    ['start', 'Getting around', '둘러보기'],
    ['home', 'Home', '홈'],
    ['crm', 'CRM: clinics and partners', 'CRM: 의원과 파트너'],
    ['goals', 'Company goals', '회사 목표'],
    ['money', 'Invoice checker', '계산서 점검'],
    ['work', 'Projects and tasks', '프로젝트와 작업'],
    ['requests', 'Assignment requests', '작업 요청'],
    ['notify', 'Notifications and @mentions', '알림과 @언급'],
    ['chat', 'Channels', '채널'],
    ['checklists', 'Checklists that start themselves', '자동으로 시작되는 체크리스트'],
    ['roles', 'Roles and duties', '역할과 책임'],
    ['calendar', 'Calendar and time off', '캘린더와 휴가'],
    ['settings', 'Settings and language', '설정과 언어'],
    ['admin', 'For admins', '관리자용'],
    ['end', 'Finish', '마무리'],
  ];
  const navGroup = (ids) => () => {
    const links = ids.map((id) => document.querySelector('.side .nav a[href="#' + id + '"]')).filter(Boolean);
    if (!links.length) return null;
    let g = links[0].previousElementSibling; while (g && !g.classList.contains('grp')) g = g.previousElementSibling;
    return (g ? [g] : []).concat(links);
  };
  const first = (...sels) => () => { for (const s of sels) { const x = document.querySelector(s); if (x) return x; } return null; };
  const cardOf = (sel) => () => { const x = document.querySelector(sel); return x ? x.closest('.card') || x : null; };
  const firstAccount = () => { const a = HHOS.store.list('crm_accounts').find((x) => x.stage === 'negotiating') || HHOS.store.list('crm_accounts')[0]; return a ? 'crm/' + a.id : 'crm'; };
  const firstProject = () => { const ps = HHOS.store.list('projects'); const p = ps.find((x) => x.id === 'prj_brand') || ps.find((x) => x.status === 'active') || ps[0]; return p ? 'projects/' + p.id : 'projects'; };

  // Each step: id, ch (chapter), route (hash or fn), target (selector, list or fn), en/ko {title, body},
  // optional: admin (admins only), when (fn), optional (skip when the target is missing), side (true = in the sidebar), extra [{when, en, ko}].
  const STEPS = [
    { id: 'welcome', ch: 'start', route: 'home/me', lang: true,
      en: { title: 'Welcome to Huguenot OS', body: 'This is where the whole team plans, assigns and tracks work toward the company’s goals. The tour shows you the real screens and takes about eight minutes. Pick your language below. You can stop at any time and pick up again in Settings, Walkthrough.' },
      ko: { title: '위그노 OS에 오신 것을 환영합니다', body: '팀 전체가 회사 목표를 향해 일을 계획하고, 맡기고, 추적하는 곳입니다. 실제 화면을 보면서 약 8분 동안 안내합니다. 아래에서 언어를 고르세요. 언제든 멈출 수 있고, 설정 > 사용 안내에서 이어서 볼 수 있습니다.' } },
    { id: 'sidebar', ch: 'start', side: true, target: '.side .nav',
      en: { title: 'The sidebar', body: 'Every part of the OS is here: your own day at the top, then Business, Work and Resources. The next steps take them one at a time.' },
      ko: { title: '사이드바', body: 'OS의 모든 기능이 여기 있습니다. 맨 위는 나의 하루, 그 아래로 사업, 업무, 자료실이 이어집니다. 다음 단계에서 하나씩 살펴봅니다.' } },
    { id: 'nav-you', ch: 'start', side: true, target: navGroup(['home', 'inbox', 'tasks', 'calendar']),
      en: { title: 'Your own day', body: 'Home is your daily summary. Inbox holds what needs you. Tasks lists your work. Calendar shows holidays and who is away.' },
      ko: { title: '나의 하루', body: '홈은 하루 요약입니다. 받은 알림에는 내가 처리할 일이 모입니다. 작업은 내 업무 목록, 캘린더는 공휴일과 부재 일정입니다.' } },
    { id: 'nav-sales', ch: 'start', side: true, target: navGroup(['crm', 'goals', 'invoices', 'close']), optional: true,
      en: { title: 'Business: what the company runs on', body: 'CRM is the center: every clinic, partner and client, each with one next action. Goals are the few company goals everything feeds. Invoice checker compares every invoice with contract prices before anyone pays. Month-end is the monthly close, step by step.' },
      ko: { title: '사업: 회사가 움직이는 기반', body: 'CRM이 중심입니다. 모든 의원, 파트너, 고객이 있고 각각 다음 할 일이 하나씩 있습니다. 목표는 모든 일이 기여하는 몇 가지 회사 목표입니다. 계산서 점검은 지급 전에 모든 계산서를 계약 단가와 대조합니다. 월마감은 매달 마감을 단계별로 보여줍니다.' } },
    { id: 'nav-work', ch: 'start', side: true, target: navGroup(['projects', 'meetings', 'chat']),
      en: { title: 'Work: projects and conversation', body: 'Open projects sit under Projects with their open tasks; a sub-project folds under its parent. Meetings turn notes into action items. Channels are for conversation.' },
      ko: { title: '업무: 프로젝트와 대화', body: '진행 중인 프로젝트가 진행 중인 작업 수와 함께 프로젝트 아래에 보이고, 하위 프로젝트는 상위 프로젝트 아래에 접혀 있습니다. 회의 메모의 실행 항목은 작업이 됩니다. 채널은 대화를 위한 곳입니다.' } },
    { id: 'nav-resources', ch: 'start', side: true, target: navGroup(['roles', 'docs', 'learn']),
      en: { title: 'Resources', body: 'Roles & duties says who does each piece of work and who signs it off. Docs & files keeps SOPs, templates and contracts in one place. Tutorials let you practice the CRM, goals and projects on the real screens without saving anything. Settings, the cog at the top right, has your profile and language.' },
      ko: { title: '자료실', body: '역할과 책임은 각 업무를 누가 하고 누가 승인하는지 보여줍니다. 문서·파일에는 SOP, 서식, 계약서가 한곳에 있습니다. 튜토리얼에서는 실제 화면에서 CRM, 목표, 프로젝트를 저장 없이 연습할 수 있습니다. 오른쪽 위 톱니바퀴(설정)에는 프로필과 언어가 있습니다.' },
      extra: [{ when: () => !!document.querySelector('#acctbtn'), en: 'Click your picture next to it for your sign-in email, your access and Sign out.', ko: '그 옆의 내 사진을 누르면 로그인 이메일, 권한, 로그아웃이 있습니다.' }] },
    { id: 'nav-admin-demo', ch: 'start', side: true, admin: true, when: () => !!document.querySelector('.side-foot .demo'), target: '.side-foot .demo',
      en: { title: 'Admin', body: 'You are an admin. You set the company goals and the roles chart, manage people and sign-in access in Settings, and you can change anything. Members change their own work and ask before giving work to someone else.' },
      ko: { title: '관리자', body: '나는 관리자입니다. 회사 목표와 역할표를 정하고, 설정에서 사람과 로그인 권한을 관리하며, 무엇이든 바꿀 수 있습니다. 멤버는 자기 업무만 바꾸고, 다른 사람에게 일을 줄 때는 먼저 요청합니다.' },
      extra: [{ when: demo, en: 'In this demo, Viewing as and Access let you see the OS as any person, as a member or an admin.', ko: '데모에서는 아래의 보는 사람과 권한으로 누구의 화면이든, 멤버나 관리자로 볼 수 있습니다.' }] },
    { id: 'nav-admin', ch: 'start', admin: true, when: () => !document.querySelector('.side-foot .demo'), target: '#setbtn',
      en: { title: 'Admin', body: 'You are an admin. You set the company goals and the roles chart, manage people and sign-in access in Settings (this cog), and you can change anything. Members change their own work and ask before giving work to someone else.' },
      ko: { title: '관리자', body: '나는 관리자입니다. 회사 목표와 역할표를 정하고, 설정(이 톱니바퀴)에서 사람과 로그인 권한을 관리하며, 무엇이든 바꿀 수 있습니다. 멤버는 자기 업무만 바꾸고, 다른 사람에게 일을 줄 때는 먼저 요청합니다.' } },

    { id: 'home-me', ch: 'home', route: 'home/me', target: ['.mod-home .hello', '.mod-home .lens-q'],
      en: { title: 'Home: your day', body: 'Only what involves you: what is due in the next few days, your projects and the goals they feed, your meetings and new messages in your channels. Start every morning here. Company shows everything.' },
      ko: { title: '홈: 나의 하루', body: '나와 관련된 것만 보여줍니다: 며칠 안에 마감되는 일, 내 프로젝트와 그것이 기여하는 목표, 내 회의, 내가 참여한 채널의 새 글. 매일 아침 여기서 시작하세요. 회사 보기에는 전체가 나옵니다.' } },
    { id: 'home-lens', ch: 'home', route: 'home/me', target: '.mod-home .lens',
      en: { title: 'Three views of the same work', body: 'Me, Project and Company show the same data at three levels. In Project, every open project is a button at the top: click one to see it.' },
      ko: { title: '같은 일을 세 가지로 보기', body: '나, 프로젝트, 회사는 같은 데이터를 세 단계로 보여줍니다. 프로젝트 보기에서는 진행 중인 프로젝트가 위쪽에 버튼으로 나열되어 있어 눌러서 볼 수 있습니다.' } },
    { id: 'home-company', ch: 'home', route: 'home/company', target: '.mod-home .lens a[href="#home/company"]',
      en: { title: 'Company view', body: 'Every company goal, every active project and the activity log for the whole company. Leaders use it for the weekly management meeting.' },
      ko: { title: '회사 보기', body: '회사 전체의 모든 목표, 진행 중인 프로젝트, 활동 기록을 보여줍니다. 주간 경영 회의에서 사용합니다.' } },
    { id: 'home-quickadd', ch: 'home', route: 'home/me', target: '.mod-home #qa', optional: true,
      en: { title: 'Quick add', body: 'Type a task and press Enter. It goes on your list, due today. For an owner, due date or project, use New task at the top.' },
      ko: { title: '빠른 추가', body: '작업을 입력하고 Enter를 누르면 오늘 마감으로 내 목록에 들어갑니다. 담당자, 마감일, 프로젝트를 정하려면 위쪽의 새 작업을 쓰세요.' } },

    { id: 'crm-pipeline', ch: 'crm', route: 'crm', target: ['.mod-crm .crm-bar', '.mod-crm .crm-figs'],
      en: { title: 'CRM is the center', body: 'Every clinic, partner and client lives here. Pick a pipeline (Existing clinics, New clinic openings, CSO partners, Marketing clients) and, with the faces on the right, whose accounts. The figures show what is open, what is trading and which company goal it feeds.' },
      ko: { title: 'CRM이 중심입니다', body: '모든 의원, 파트너, 고객이 여기 있습니다. 파이프라인(기존 의원, 신규 개원, CSO 파트너, 마케팅 고객)을 고르고, 오른쪽 얼굴로 담당자를 고르세요. 숫자는 진행 중인 기회, 거래 중인 거래처, 기여하는 회사 목표를 보여줍니다.' } },
    { id: 'crm-next', ch: 'crm', route: 'crm', target: first('.mod-crm .crm-due', '.mod-crm .crm-board'), optional: true,
      en: { title: 'One next action per account', body: 'Every account carries one next action, and it is a real task on someone’s list. Overdue and due-soon actions line up here so nothing goes quiet.' },
      ko: { title: '거래처마다 다음 할 일 하나', body: '거래처마다 다음 할 일이 하나 있고, 그 일은 담당자의 작업 목록에 들어갑니다. 기한이 지났거나 곧 다가오는 일이 여기 모여 있어 연락이 끊기지 않습니다.' } },
    { id: 'crm-board', ch: 'crm', route: 'crm', target: '.mod-crm .crm-board', optional: true,
      en: { title: 'Move a deal', body: 'Drag a card to the next stage. Each move is logged on the account and can be undone for 10 seconds. Moving a clinic to Trading starts the New account set-up checklist.' },
      ko: { title: '거래 단계 옮기기', body: '카드를 다음 단계로 끌어 옮기세요. 옮길 때마다 거래처 기록에 남고, 10초 안에는 되돌릴 수 있습니다. 의원을 거래 중으로 옮기면 신규 거래처 등록 체크리스트가 시작됩니다.' } },
    { id: 'crm-record', ch: 'crm', route: firstAccount, target: first('.mod-crm .crm-hero', '.mod-crm .crm-rec'), optional: true,
      en: { title: 'An account', body: 'Click a stage in the bar to move it. Log a call, visit or email so the next person knows what happened, set the next action, and keep the people and details on the right.' },
      ko: { title: '거래처 하나', body: '단계 막대를 눌러 단계를 바꿉니다. 전화, 방문, 이메일을 기록해 다음 사람이 상황을 알 수 있게 하고, 다음 할 일을 정하세요. 오른쪽에는 담당자와 상세 정보가 있습니다.' } },
    { id: 'crm-tabs', ch: 'crm', route: 'crm', target: '.mod-crm .crm-tabs', optional: true,
      en: { title: 'Accounts, contacts and activity', body: 'Accounts lists everyone with their stage and next action. Contacts are the people at each account. Activity is the log of every call, visit and stage change, by day.' },
      ko: { title: '거래처, 담당자, 활동', body: '거래처에는 모든 거래처가 단계와 다음 할 일과 함께 있습니다. 담당자는 각 거래처의 사람들입니다. 활동은 모든 전화, 방문, 단계 변경을 날짜별로 기록합니다.' } },

    { id: 'goals-page', ch: 'goals', route: 'goals', target: ['.mod-goals .page-head', '.mod-goals .figs'],
      en: { title: 'Company goals', body: 'The few big-picture goals Huguenot is working toward. Only admins set or change them; everyone sees them. Nobody types progress in: it comes from the work that feeds each goal.' },
      ko: { title: '회사 목표', body: '위그노가 향하는 몇 가지 큰 목표입니다. 관리자만 정하거나 바꿀 수 있고, 모두가 봅니다. 진행률은 누가 입력하지 않습니다. 목표에 기여하는 일에서 자동으로 계산됩니다.' } },
    { id: 'goals-objective', ch: 'goals', route: 'goals', target: first('.mod-goals .gl .gl-top', '.mod-goals .page-head'),
      en: { title: 'One goal', body: 'Who is accountable, the period and the progress. On track, At risk and Off track compare progress with how much of the period has gone.' },
      ko: { title: '목표 하나', body: '책임자, 기간, 진행률을 보여줍니다. 순조로움, 주의, 뒤처짐은 진행률을 기간이 지난 정도와 비교한 결과입니다.' } },
    { id: 'goals-kr', ch: 'goals', route: 'goals', target: '.mod-goals .gl .gl-ms', optional: true,
      en: { title: 'Measures', body: 'Up to three numbers that prove the goal. Most come live from the CRM or the Invoice checker. The marker on each bar shows where it should be today.' },
      ko: { title: '측정 지표', body: '목표를 증명하는 숫자는 최대 3개입니다. 대부분 CRM이나 계산서 점검에서 자동으로 들어옵니다. 막대 위의 표시는 오늘 있어야 할 위치입니다.' } },
    { id: 'goals-sub', ch: 'goals', route: 'goals', target: '.mod-goals .gl .gl-feed', optional: true,
      en: { title: 'What feeds it', body: 'The projects, CRM pipelines and checklists that move this goal. Finish a task in a linked project, win a clinic or close the month, and the goal moves.' },
      ko: { title: '목표를 움직이는 일', body: '이 목표를 움직이는 프로젝트, CRM 파이프라인, 체크리스트입니다. 연결된 프로젝트의 작업을 끝내거나, 의원과 거래를 시작하거나, 월마감을 하면 목표가 움직입니다.' } },
    { id: 'goals-checkin', ch: 'goals', route: 'goals', target: '.mod-goals .gl-loose', optional: true,
      en: { title: 'Work that feeds nothing', body: 'Projects not linked to a goal are listed at the bottom. Link them, or ask whether they should happen now.' },
      ko: { title: '목표와 연결되지 않은 일', body: '목표와 연결되지 않은 프로젝트는 아래쪽에 모입니다. 목표에 연결하거나, 지금 해야 하는 일인지 따져 보세요.' } },

    { id: 'inv-review', ch: 'money', route: 'invoices', target: first('.mod-invoices .inv-sum', '.mod-invoices .inv-tabs'),
      en: { title: 'Invoice checker', body: 'What we are owed and what we owe, with what is overdue or due soon. Every invoice is checked against contract prices, VAT and totals before anyone pays or chases.' },
      ko: { title: '계산서 점검', body: '받을 돈과 줄 돈, 그중 연체되었거나 곧 만기인 금액을 보여줍니다. 지급하거나 독촉하기 전에 모든 계산서를 계약 단가, 세액, 합계와 대조합니다.' } },
    { id: 'inv-checks', ch: 'money', route: 'invoices', target: '.mod-invoices .inv-list[data-l]', optional: true,
      en: { title: 'Needs a look', body: 'Problems come first, then things worth checking. Click one to open the invoice and fix it, or Dismiss it once you have confirmed it is fine.' },
      ko: { title: '확인 필요', body: '문제가 먼저, 그다음 점검하면 좋은 것이 나옵니다. 눌러서 계산서를 열고 고치거나, 괜찮다고 확인했으면 넘기기를 누르세요.' } },
    { id: 'inv-tabs', ch: 'money', route: 'invoices', target: '.mod-invoices .inv-tabs',
      en: { title: 'The other tabs', body: 'All invoices are grouped by Overdue, Part paid, Open and Paid. Aging shows how late money is, by customer and supplier. Contract prices hold the 단가계약 prices the checks use. Import reads CSV files from SIMS, the bank or a sheet.' },
      ko: { title: '다른 탭', body: '모든 계산서는 연체, 일부 지급, 미결, 지급 완료로 묶여 있습니다. 연령 분석은 거래처와 공급처별로 얼마나 늦었는지 보여줍니다. 계약 단가에는 점검에 쓰는 단가계약 단가가 있습니다. 가져오기는 SIMS, 은행, 시트의 CSV를 읽습니다.' } },

    { id: 'projects', ch: 'work', route: 'projects', target: '.mod-projects .page-head',
      en: { title: 'Projects', body: 'Each project has an owner, members and a target date, and feeds one company goal. A project can sit inside another as a sub-project. Open one to see its dashboard.' },
      ko: { title: '프로젝트', body: '프로젝트마다 담당자, 멤버, 목표일이 있고 회사 목표 하나에 기여합니다. 프로젝트 안에 하위 프로젝트를 둘 수 있습니다. 하나를 열어 대시보드를 보세요.' } },
    { id: 'project-board', ch: 'work', route: firstProject, target: ['.mod-projects .page-head', '.mod-projects .tabs'],
      en: { title: 'Inside a project', body: 'Dashboard shows progress, what is late, who is on the project and the goal it feeds. Board shows every task from Backlog to Done; drag a card to move it, and click a face to see one person’s tasks. List shows every task in one list.' },
      ko: { title: '프로젝트 안', body: '대시보드는 진행률, 지연된 일, 참여한 사람, 기여하는 목표를 보여줍니다. 보드에는 백로그부터 완료까지 모든 작업이 보이며, 카드를 끌어 옮기고 얼굴을 눌러 한 사람의 작업만 볼 수 있습니다. 목록은 모든 작업을 한 목록으로 보여줍니다.' } },
    { id: 'tasks', ch: 'work', route: 'tasks', target: '.mod-tasks .page-head',
      en: { title: 'Tasks', body: 'Everything assigned to you, grouped by when it is due. Click a face or Everyone to see someone else’s list, and a project button to narrow it down. Completed shows what is finished.' },
      ko: { title: '작업', body: '나에게 맡겨진 모든 일을 마감 순으로 묶어 보여줍니다. 얼굴이나 전체를 눌러 다른 사람의 목록을 보고, 프로젝트 버튼으로 좁힐 수 있습니다. 완료에서 끝난 일을 볼 수 있습니다.' } },
    { id: 'new-task', ch: 'work', target: '#newtask',
      en: { title: 'New task', body: 'Works from any page. Give it a title, an owner, a due date and a project. In a task’s comments, type @ and a name to bring someone in.' },
      ko: { title: '새 작업', body: '어느 화면에서나 쓸 수 있습니다. 제목, 담당자, 마감일, 프로젝트를 정하세요. 작업 댓글에 @와 이름을 쓰면 그 사람을 부를 수 있습니다.' } },

    { id: 'requests', ch: 'requests', route: 'inbox/requests', target: ['.mod-inbox .tabs', '.mod-inbox .card'],
      en: { title: 'Asking someone to take a task', body: 'Giving a task to someone else sends them a request. The task stays with you until they accept it. They accept or decline right here, under Waiting on you, and you are told either way.' },
      ko: { title: '다른 사람에게 작업 요청하기', body: '다른 사람에게 작업을 주면 요청이 갑니다. 상대가 수락할 때까지 작업은 나에게 남아 있습니다. 상대는 여기서 수락하거나 거절하고, 어느 쪽이든 나에게 알림이 옵니다.' },
      extra: [{ when: admin, en: 'As an admin you assign directly. The person is still notified.', ko: '관리자는 바로 배정할 수 있고, 이때도 상대에게 알림이 갑니다.' }] },

    { id: 'bell', ch: 'notify', route: 'inbox', target: '#bell',
      en: { title: 'The bell', body: 'A number here means something new: an assignment, a request, a comment, a change to your work or an @mention. Click it for the latest, or open Inbox for everything.' },
      ko: { title: '종 아이콘', body: '숫자가 보이면 새 소식이 있다는 뜻입니다. 배정, 요청, 댓글, 내 일의 변경, @언급이 여기에 옵니다. 누르면 최근 알림이, 받은 알림에는 전체가 있습니다.' } },
    { id: 'inbox', ch: 'notify', route: 'inbox', target: ['.mod-inbox .page-head', '.mod-inbox .tabs'],
      en: { title: 'Inbox', body: 'All your notifications in one list. Unread shows what you have not opened yet. Click a notification to go straight to the task, goal or message.' },
      ko: { title: '받은 알림', body: '모든 알림이 한 목록에 있습니다. 안 읽음에는 아직 열지 않은 알림이 있습니다. 알림을 누르면 해당 작업, 목표, 메시지로 바로 갑니다.' } },

    { id: 'channels', ch: 'chat', route: 'chat', target: '.mod-chat .chans',
      en: { title: 'Channels', body: 'Team conversations by topic, such as #sales and #operations. Keep decisions here rather than in private chats, so the team can find them later.' },
      ko: { title: '채널', body: '#sales, #operations처럼 주제별 팀 대화방입니다. 결정은 개인 메신저가 아니라 여기에 남겨야 나중에 팀이 찾을 수 있습니다.' } },
    { id: 'mentions', ch: 'chat', route: 'chat', target: '.mod-chat .composer',
      en: { title: '@mentions', body: 'Type @ and pick a name, here or in a task comment. That person gets a notification straight away.' },
      ko: { title: '@언급', body: '여기나 작업 댓글에 @를 쓰고 이름을 고르세요. 그 사람에게 바로 알림이 갑니다.' } },

    { id: 'checklists', ch: 'checklists', route: 'playbooks', target: '.mod-playbooks .page-head',
      en: { title: 'Checklists start themselves', body: 'Recurring work runs from checklists. When a clinic moves to Trading in CRM, New account set-up starts: documents, prices, approval, SIMS, first order. Each step lands in its owner’s Tasks with a due date. Tick it there and the checklist moves on.' },
      ko: { title: '체크리스트는 자동으로 시작됩니다', body: '반복 업무는 체크리스트로 진행됩니다. CRM에서 거래처를 거래 중으로 옮기면 신규 거래처 등록이 시작됩니다: 서류, 단가, 승인, SIMS 등록, 첫 주문. 각 단계는 마감일과 함께 담당자의 작업에 들어갑니다. 거기서 완료하면 체크리스트가 다음으로 넘어갑니다.' } },
    { id: 'month-end', ch: 'checklists', route: 'close', target: '.mod-close .page-head',
      en: { title: 'Month-end close', body: 'A week before each month ends, the close checklist starts by itself: collections plan, supplier payments, reconciliation, tax invoices, KPIS and NIMS checks, the accountant pack and Gwangsu’s sign-off. Everyone sees what is left and what is late.' },
      ko: { title: '월마감', body: '매달 말일 일주일 전에 마감 체크리스트가 자동으로 시작됩니다: 수금계획, 매입대금 지급, 매출·매입 대조, 세금계산서, KPIS·NIMS 확인, 세무사 자료, 조광수 님의 최종 승인. 남은 일과 늦은 일을 모두가 볼 수 있습니다.' } },
    { id: 'roles', ch: 'roles', route: 'roles', target: first('.mod-roles .page-head', '.mod-roles h1'),
      en: { title: 'Roles and duties', body: 'For every piece of work: who signs it off, who does it, who is asked first and who is told after. Rows marked Guess wait for Gwangsu and Jungwoo to confirm.' },
      ko: { title: '역할과 책임', body: '업무마다 누가 승인하고, 누가 하고, 누구에게 먼저 묻고, 누구에게 나중에 알리는지 보여줍니다. 추정 표시가 있는 행은 광수 님과 정우 님의 확인을 기다립니다.' },
      extra: [{ when: admin, en: 'As an admin, click any row to change it. The people affected are notified.', ko: '관리자는 행을 눌러 바꿀 수 있고, 바뀐 사람에게 알림이 갑니다.' }] },

    { id: 'calendar', ch: 'calendar', route: 'calendar', target: '.mod-calendar .cal-bar',
      en: { title: 'Calendar', body: 'Korean public holidays, who is away, meetings and your due dates in one place. These buttons show or hide each layer, and Month or List changes the view.' },
      ko: { title: '캘린더', body: '한국 공휴일, 부재 중인 사람, 회의, 내 마감일을 한곳에 보여줍니다. 이 버튼들로 각 항목을 켜고 끌 수 있고, 월간과 목록으로 보기를 바꿀 수 있습니다.' } },
    { id: 'time-off', ch: 'calendar', route: 'calendar', target: '#cal-mark',
      en: { title: 'Time off', body: 'Add vacation, a half day or a business trip here. Everyone sees it, so work can be planned around it. Only you or an admin can change your entries.' },
      ko: { title: '휴가 등록', body: '휴가, 반차, 출장을 여기서 등록합니다. 모두가 볼 수 있어 일정을 맞춰 계획할 수 있습니다. 내 일정은 나와 관리자만 바꿀 수 있습니다.' } },

    { id: 'language', ch: 'settings', target: '#langsw',
      en: { title: 'Language', body: 'Switch between 한국어 and English at any time. Your choice is saved in this browser.' },
      ko: { title: '언어', body: '언제든 한국어와 English를 바꿀 수 있습니다. 선택은 이 브라우저에 저장됩니다.' } },
    { id: 'settings', ch: 'settings', route: 'settings/me', target: first('.mod-settings .set-rail'),
      en: { title: 'Settings', body: 'The cog at the top right opens Settings. Personal sections change things only for you: your profile and sign-in, language, notifications, your assistant, Google Calendar and this walkthrough.' },
      ko: { title: '설정', body: '오른쪽 위 톱니바퀴가 설정을 엽니다. 개인 항목은 나에게만 적용됩니다: 프로필과 로그인, 언어, 알림, 내 비서, Google 캘린더, 이 안내.' },
      extra: [{ when: admin, en: 'As an admin you also see Company admin below it. Those sections change the OS for everyone.', ko: '관리자는 아래에 회사 관리도 봅니다. 그 항목은 모두에게 적용됩니다.' }] },
    { id: 'walkthrough', ch: 'settings', route: 'settings/learn', target: ['.mod-settings #tour-card .card-head', '.mod-settings #tour-card .tour-top'],
      en: { title: 'Replay any step', body: 'Start the whole tour again from here, or open Replay one chapter or step to pick just the part you need.' },
      ko: { title: '다시 보기', body: '여기서 전체 안내를 다시 시작하거나, 한 장이나 한 단계만 다시 보기를 눌러 필요한 부분만 볼 수 있습니다.' } },

    { id: 'admin-team', ch: 'admin', admin: true, route: 'settings/people', target: cardOf('.mod-settings #addm'),
      en: { title: 'Add a member', body: 'Add member creates the person and, with an email, lets them sign in. This tour starts for them on their first visit.' },
      ko: { title: '멤버 추가', body: '멤버 추가로 사람을 만들고, 이메일을 넣으면 로그인할 수 있습니다. 처음 접속하면 이 안내가 자동으로 시작됩니다.' } },
    { id: 'admin-teams', ch: 'admin', admin: true, when: () => HHOS.teams.enabled, route: 'settings/people', target: cardOf('.mod-settings #addt'),
      en: { title: 'Teams', body: 'Create teams and choose who is on them. Projects, objectives and tasks can belong to a team, and My team is built from this.' },
      ko: { title: '팀', body: '팀을 만들고 구성원을 정합니다. 프로젝트, 목표, 작업이 팀에 속할 수 있고, 내 팀 화면이 여기서 만들어집니다.' } },
    { id: 'admin-access', ch: 'admin', admin: true, when: () => !demo(), route: 'settings/people', target: '.mod-settings #access', optional: true,
      en: { title: 'Sign-in access', body: 'Only emails listed here can get in. Make each person an admin, a member or a viewer, and switch access off when someone leaves.' },
      ko: { title: '로그인 권한', body: '여기 등록된 이메일만 들어올 수 있습니다. 각 사람을 관리자, 멤버, 보기 전용으로 정하고, 퇴사하면 권한을 끄세요.' } },
    { id: 'admin-data', ch: 'admin', admin: true, route: 'settings/data', target: first('.mod-settings #reset'),
      en: { title: 'Data and reset', body: 'Download a backup, restore one, delete a section, or reset the OS with sample data for a demo. Deleting cannot be undone, so download a backup first.' },
      ko: { title: '데이터와 초기화', body: '백업을 내려받거나 복원하고, 구역별로 삭제하거나, 데모용 샘플 데이터로 초기화할 수 있습니다. 삭제는 되돌릴 수 없으니 먼저 백업하세요.' } },

    { id: 'done', ch: 'end', route: 'home/me',
      en: { title: 'You are ready', body: 'Start each morning on Home, keep each CRM account’s next action current, and answer requests in your Inbox. You can replay any step from Settings, Walkthrough.' },
      ko: { title: '준비가 끝났습니다', body: '매일 아침 홈에서 시작하고, CRM 거래처마다 다음 할 일을 최신으로 유지하고, 받은 알림의 요청에 답하세요. 설정 > 사용 안내에서 언제든 어느 단계든 다시 볼 수 있습니다.' },
      extra: [{ en: 'To practice the CRM, goals and projects hands-on, open Tutorials in the sidebar.', ko: '직접 해 보며 CRM, 목표, 프로젝트를 연습하려면 사이드바의 튜토리얼을 여세요.' }] },
  ];

  // UI strings for the tour card and the Settings section.
  const UI_KO = {
    'Walkthrough': '사용 안내', 'Next': '다음', 'Back': '이전', 'Finish': '마침', 'Skip tour': '안내 건너뛰기', 'Close': '닫기', 'Done': '완료',
    'Continue the tour from here': '여기서부터 계속 보기', 'Start the tour': '안내 시작', 'Start again': '처음부터 다시', 'Continue where you left off': '이어서 보기',
    'Replay': '다시 보기', 'Play chapter': '이 장 보기', 'Reset progress': '진행 기록 지우기', 'Seen': '봄', 'Not seen yet': '아직 안 봄', 'Admins only': '관리자 전용',
    'A guided tour of the real screens. It starts by itself on your first visit.': '실제 화면을 따라가는 안내입니다. 처음 접속하면 자동으로 시작됩니다.', 'Replay one chapter or step': '한 장이나 한 단계만 다시 보기', 'Hide chapters': '장 목록 접기',
    'Tour finished': '안내를 마쳤습니다', 'Progress cleared. The tour starts again on your next visit.': '진행 기록을 지웠습니다. 다음 접속 때 안내가 다시 시작됩니다.',
    'You can pick up the tour any time in Settings, Walkthrough.': '설정 > 사용 안내에서 언제든 이어서 볼 수 있습니다.',
    'Close the tour': '안내 닫기', 'Tour step': '안내 단계', 'Admins see this step too: ': '관리자에게만 보이는 단계: ',
  };
  const UI_PATTERNS = [
    ['{n} of {m} steps seen', '{m}단계 중 {n}단계 봄'], ['{n} of {m}', '{n} / {m}'], ['Step {n} of {m}', '{m}단계 중 {n}단계'], ['{n}/{m} seen', '{n}/{m} 봄'],
  ];
  (function registerStrings() {
    const L = I(); if (!L) return;
    STEPS.forEach((s) => {
      L.KO[s.en.title] = s.ko.title; L.KO[s.en.body] = s.ko.body;
      (s.extra || []).forEach((x) => { L.KO[x.en] = x.ko; });
    });
    CHAPTERS.forEach(([, en, k]) => { L.KO[en] = k; });
    Object.assign(L.KO, UI_KO);
    // t() reads PATTERNS through a compiled list, so patterns are applied locally below.
  })();
  function tp(en, vars) {
    let s = en;
    if (ko()) { const p = UI_PATTERNS.find(([e]) => e === en); if (p) s = p[1]; }
    return s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
  }

  // ------------------------------------------------------------------ language choice on the welcome step
  // Preselect: the language this browser already chose, else Korean when the browser is Korean.
  let pickedLang = null;
  function langPick() {
    if (pickedLang) return pickedLang;
    let saved = null; try { saved = localStorage.getItem('hhos._lang'); } catch (e) {}
    if (saved) return saved === 'ko' ? 'ko' : 'en';
    const nav = String((navigator.languages && navigator.languages[0]) || navigator.language || '').toLowerCase();
    return nav.startsWith('ko') ? 'ko' : 'en';
  }
  /** Save the chosen language. Switching reloads the page, so remember where the tour goes next. */
  function applyLang(nextIdx) {
    const want = langPick(); const now = ko() ? 'ko' : 'en';
    let saved = null; try { saved = localStorage.getItem('hhos._lang'); } catch (e) {}
    if (want === now) { if (!saved) try { localStorage.setItem('hhos._lang', want); } catch (e) {} return false; }
    const nextStep = nextIdx != null && run.list[nextIdx] ? run.list[nextIdx].id : null;
    try { localStorage.setItem('hhos._tourResume', JSON.stringify({ step: nextStep, mode: run.mode, chapter: run.chapter || null, returnTo: run.returnTo })); } catch (e) {}
    run = null; teardown();
    I().setLang(want);
    return true;
  }

  // ------------------------------------------------------------------ progress (per person)
  const lsKey = () => 'hhos._tour.' + HHOS.me();
  const progress = {
    get() {
      let local = null; try { local = JSON.parse(localStorage.getItem(lsKey()) || 'null'); } catch (e) {}
      const row = HHOS.store.get(COLL, HHOS.me());
      if (row && local) return String(local.at || '') > String(row.at || '') ? local : row;
      return row || local;
    },
    save(patch) {
      const me = HHOS.me();
      const cur = progress.get() || { seen: [] };
      const next = Object.assign({}, cur, patch, { id: me, personId: me, v: VERSION, at: new Date().toISOString() });
      delete next.createdAt; delete next.updatedAt; delete next.createdBy;
      try { localStorage.setItem(lsKey(), JSON.stringify(next)); } catch (e) {}
      clearTimeout(progress._t);
      progress._t = setTimeout(() => {
        const acct = HHOS.account; if (acct && acct.role === 'viewer') return;
        const row = HHOS.store.get(COLL, me);
        const data = Object.assign({}, next); if (row) data.createdBy = row.createdBy;
        HHOS.store.put(COLL, data, { quiet: true });
      }, 600);
      return next;
    },
    seen() { return new Set((progress.get() || {}).seen || []); },
    markSeen(id) { const s = progress.seen(); if (s.has(id)) return; s.add(id); progress.save({ seen: Array.from(s), last: id }); },
    reset() {
      try { localStorage.removeItem(lsKey()); } catch (e) {}
      const row = HHOS.store.get(COLL, HHOS.me());
      if (row) HHOS.store.remove(COLL, row.id, { raw: true });
    },
  };

  // ------------------------------------------------------------------ visible steps for this viewer
  function stepsFor() { return STEPS.filter((s) => (!s.admin || admin()) && (!s.when || s.when())); }
  function chapterSteps(ch) { return stepsFor().filter((s) => s.ch === ch); }

  // ------------------------------------------------------------------ engine
  let run = null; // { list, i, mode, returnTo }
  let els = null;
  let raf = 0;
  const CSS = `
  .tour-block{position:fixed;inset:0;z-index:150;background:transparent}
  .tour-block.dim{background:rgba(14,23,28,.55)}
  .tour-nav{position:fixed;z-index:151;pointer-events:none;background:var(--side);border-radius:10px;box-shadow:0 0 0 2px var(--side-mark),0 0 18px 2px rgba(111,140,255,.45)}
  .tour-nav .nav{padding:0;overflow:visible}.tour-nav .nav a{background:var(--side-2);color:var(--side-on)}.tour-nav .nav a svg{color:var(--side-on)}
  .tour-spot{position:fixed;z-index:151;border-radius:10px;pointer-events:none;box-shadow:0 0 0 2px var(--sky),0 0 0 9999px rgba(14,23,28,.55);transition:top .2s,left .2s,width .2s,height .2s}
  .tour-card{position:fixed;z-index:152;word-break:keep-all;overflow-wrap:anywhere;width:min(380px,calc(100vw - 24px));background:var(--panel);color:var(--ink);border-radius:var(--radius);box-shadow:var(--shadow),0 0 0 1px var(--line);padding:18px 20px 16px;font-size:14px;line-height:1.55}
  .tour-card .tour-ch{padding-right:26px;display:flex;justify-content:space-between;gap:12px;align-items:baseline;font-size:12px;color:var(--muted);margin-bottom:6px}
  .tour-card .tour-ch b{color:var(--sky);font-weight:600;text-transform:uppercase;letter-spacing:.04em}
  .tour-card h2{font-family:var(--display);font-size:20px;line-height:1.25;margin:0 0 6px;font-weight:600}
  .tour-card p{margin:0 0 8px}
  .tour-card .tour-lang{display:flex;gap:8px;margin:12px 0 4px}
  .tour-card .tour-lang button{flex:1;min-height:44px;font-size:15px}
  .tour-card .tour-lang button[aria-pressed="true"]{border-color:var(--sky);background:var(--sky-soft);color:var(--ink);box-shadow:inset 0 0 0 1px var(--sky)}
  .tour-card .tour-lang-q{font-size:13px;color:var(--muted);margin:10px 0 0}
  .tour-card .tour-extra{color:var(--muted);font-size:13px}
  .tour-card .tour-bar{height:3px;background:var(--panel2);border-radius:2px;margin:12px 0 12px;overflow:hidden}
  .tour-card .tour-bar i{display:block;height:100%;background:var(--sky)}
  .tour-card .tour-foot{display:flex;gap:8px;align-items:center}
  .tour-card .tour-foot .sp{flex:1}
  .tour-card .tour-x{position:absolute;top:8px;right:8px}
  .tour-card .btn.link{border:0;background:none;color:var(--muted);padding:6px 0;min-height:0}
  .tour-card .btn.link:hover{color:var(--ink);text-decoration:underline}
  @media (max-width:600px){.tour-card{left:12px!important;right:12px;bottom:12px;width:auto}}
  .tour-set .tour-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:4px 0 16px}
  .tour-set .tour-meter{flex:1;min-width:160px;display:flex;gap:10px;align-items:center;font-size:13px;color:var(--muted)}
  .tour-set .tour-meter .track{flex:1;max-width:220px;height:6px;border-radius:3px;background:var(--panel2);overflow:hidden}
  .tour-set .tour-meter .track i{display:block;height:100%;background:var(--sky)}
  .tour-set details{border-top:1px solid var(--line)}
  .tour-set details:last-child{border-bottom:1px solid var(--line)}
  .tour-set summary{display:flex;gap:12px;align-items:center;padding:10px 2px;cursor:pointer;list-style:none}
  .tour-set summary::-webkit-details-marker{display:none}
  .tour-set summary .n{flex:1;font-weight:500}
  .tour-set summary .c{font-size:12px;color:var(--muted);white-space:nowrap}
  .tour-set summary .chev{transition:transform .15s;color:var(--muted)}
  .tour-set details[open] summary .chev{transform:rotate(90deg)}
  .tour-set ol{list-style:none;margin:0 0 10px;padding:0 0 0 22px}
  .tour-set li{display:flex;gap:10px;align-items:center;padding:6px 0;border-top:1px dashed var(--line);font-size:13px}
  .tour-set li:first-child{border-top:0}
  .tour-set li .s{flex:1;min-width:0}
  .tour-set li .ok{width:16px;height:16px;flex:none;border-radius:50%;display:grid;place-items:center;font-size:11px;color:#fff;background:var(--ok)}
  .tour-set li .no{width:16px;height:16px;flex:none;border-radius:50%;box-shadow:inset 0 0 0 1.5px var(--line)}
  .tour-set .pill.adm{font-size:11px}
  `;
  function ensureCss() { if (document.getElementById('tour-css')) return; const s = document.createElement('style'); s.id = 'tour-css'; s.textContent = CSS; document.head.appendChild(s); }

  function resolveTarget(step) {
    const tg = step.target; if (!tg) return [];
    let out = typeof tg === 'function' ? tg() : Array.isArray(tg) ? tg.map((s) => document.querySelector(s)) : document.querySelector(tg);
    out = (Array.isArray(out) ? out : [out]).filter((x) => x && x.getClientRects().length);
    return out;
  }
  function unionRect(list) {
    const rs = list.map((x) => x.getBoundingClientRect());
    const top = Math.min(...rs.map((r) => r.top)), left = Math.min(...rs.map((r) => r.left));
    const bottom = Math.max(...rs.map((r) => r.bottom)), right = Math.max(...rs.map((r) => r.right));
    return { top, left, bottom, right, width: right - left, height: bottom - top };
  }
  const narrow = () => window.innerWidth <= 900;
  function openSide(on) { const s = document.querySelector('.side'); if (s && narrow()) s.classList.toggle('open', !!on); }

  function waitFor(step, ms) {
    return new Promise((res) => {
      const t0 = Date.now();
      const tick = () => {
        if (!run) return res(null);
        const got = resolveTarget(step);
        if (got.length || !step.target || Date.now() - t0 > ms) return res(got);
        setTimeout(tick, 80);
      };
      tick();
    });
  }
  const curHash = () => location.hash.replace(/^#\/?/, '');
  function routeOf(step) { return typeof step.route === 'function' ? step.route() : step.route; }

  async function show(i, dir) {
    if (!run) return;
    const list = run.list;
    if (i < 0) i = 0;
    if (i >= list.length) return finish();
    run.i = i;
    const step = list[i];
    const r = routeOf(step);
    if (r && curHash() !== r && !(r === 'home/me' && curHash() === '')) {
      location.hash = '#' + r;
      await new Promise((res) => setTimeout(res, 60));
    }
    if (step.side) openSide(true); else { openSide(false); const sd = document.querySelector('.side'); if (sd) sd.scrollTop = 0; }
    if (step.side && narrow()) await new Promise((res) => setTimeout(res, 220));
    const got = step.target ? await waitFor(step, 2000) : [];
    if (!run || run.i !== i) return;
    if (step.target && !got.length && step.optional && run.list.length > 1) {
      // nothing to point at for this viewer: move on in the same direction
      const nx = i + (dir < 0 ? -1 : 1);
      return nx < 0 ? show(i + 1, 1) : show(nx, dir);
    }
    if (got && got.length) {
      const r0 = unionRect(got);
      const vh = window.innerHeight;
      const phone = window.innerWidth <= 600;
      if (phone && !step.side && (r0.top < 70 || r0.top > vh * 0.4)) {
        // the card sits at the bottom on a phone: bring the target to the top
        got[0].scrollIntoView({ block: 'start', behavior: 'instant' }); window.scrollBy(0, -76);
      } else if (r0.top < 70 || r0.bottom > vh - 20) {
        got[0].scrollIntoView({ block: r0.height > vh * 0.6 ? 'start' : 'center', behavior: 'instant' });
        if (narrow() && step.side) { /* the sidebar scrolls itself */ } else window.scrollBy(0, r0.height > vh * 0.6 ? -80 : 0);
      }
    }
    drawCard(step, got);
    progress.markSeen(step.id);
  }

  function drawCard(step, got) {
    ensureCss();
    if (!els) {
      const block = document.createElement('div'); block.className = 'tour-block';
      const spot = document.createElement('div'); spot.className = 'tour-spot';
      const card = document.createElement('div'); card.className = 'tour-card'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-labelledby', 'tour-h'); card.dataset.noI18n = '';
      block.addEventListener('click', (e) => e.stopPropagation());
      const glow = document.createElement('div'); glow.className = 'tour-nav'; glow.hidden = true; glow.setAttribute('aria-hidden', 'true');
      document.body.append(block, spot, glow, card);
      els = { block, spot, glow, card };
      window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
      document.addEventListener('keydown', onKey, true);
    }
    els.target = got && got.length ? got : null; els.step = step;
    const list = run.list; const i = run.i; const single = run.mode === 'single';
    const chName = (CHAPTERS.find((c) => c[0] === step.ch) || ['', ''])[1];
    const extras = (step.extra || []).filter((x) => !x.when || x.when());
    const last = i === list.length - 1;
    const pct = Math.round(((i + 1) / list.length) * 100);
    const allFull = stepsFor();
    const continueIdx = allFull.findIndex((s) => s.id === step.id);
    // On the language step the card follows the language being picked, before the page switches.
    const tt = step.lang ? (x) => (langPick() === 'ko' ? (I() && I().KO[x]) || x : x) : t;
    const tpp = (en, v) => (step.lang && langPick() === 'ko' ? ((UI_PATTERNS.find(([e]) => e === en) || [0, en])[1]) : step.lang ? en : tp(en, v)).replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : m));
    els.card.innerHTML =
      `<button class="btn ghost icon sm tour-x" data-x aria-label="${esc(tt('Close the tour'))}">×</button>` +
      `<div class="tour-ch"><b>${esc(tt(chName))}</b><span>${single ? esc(tt('Replay')) : esc(tpp('{n} of {m}', { n: i + 1, m: list.length }))}</span></div>` +
      `<h2 id="tour-h">${esc(tt(step.en.title))}</h2><p>${esc(tt(step.en.body))}</p>` +
      extras.map((x) => `<p class="tour-extra">${esc(tt(x.en))}</p>`).join('') +
      (step.lang ? `<p class="tour-lang-q">언어를 선택하세요 · Choose your language</p><div class="tour-lang" role="group" aria-label="Language">${[['ko', '한국어'], ['en', 'English']].map(([v, l]) => `<button type="button" class="btn" data-lang="${v}" aria-pressed="${langPick() === v}">${l}</button>`).join('')}</div>` : '') +
      (single ? '' : `<div class="tour-bar" aria-hidden="true"><i style="width:${pct}%"></i></div>`) +
      `<div class="tour-foot">` +
      (single
        ? `${continueIdx >= 0 && continueIdx < allFull.length - 1 ? `<button class="btn link" data-cont>${esc(tt('Continue the tour from here'))}</button>` : ''}<span class="sp"></span><button class="btn primary" data-done>${esc(tt('Done'))}</button>`
        : `${run.mode === 'full' && !last ? `<button class="btn link" data-skip>${esc(tt('Skip tour'))}</button>` : ''}<span class="sp"></span>${i > 0 ? `<button class="btn" data-back>${esc(tt('Back'))}</button>` : ''}<button class="btn primary" data-next>${esc(tt(last ? (run.mode === 'full' ? 'Finish' : 'Done') : 'Next'))}</button>`) +
      `</div>`;
    const c = els.card;
    const on = (sel, fn) => { const b = c.querySelector(sel); if (b) b.onclick = fn; };
    c.querySelectorAll('[data-lang]').forEach((b) => (b.onclick = () => { pickedLang = b.dataset.lang; c.querySelectorAll('[data-lang]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); drawCard(step, els.target); const f = els.card.querySelector('[data-lang="' + pickedLang + '"]'); if (f) f.focus(); }));
    const quit = () => { if (step.lang) { progress.save({ closed: true, toldWhere: true }); if (applyLang(null)) return; } stop(true); };
    on('[data-x]', quit);
    on('[data-skip]', quit);
    on('[data-back]', () => show(run.i - 1, -1));
    on('[data-next]', () => { if (step.lang && applyLang(run.i + 1)) return; show(run.i + 1, 1); });
    on('[data-done]', () => { if (step.lang && applyLang(null)) return; finish(); });
    on('[data-cont]', () => { const ret = run.returnTo; run = { list: allFull, i: 0, mode: 'full', returnTo: ret }; show(continueIdx + 1, 1); });
    els.block.classList.toggle('dim', !els.target);
    els.spot.hidden = !els.target;
    place();
    const focus = c.querySelector('[data-next],[data-done]'); if (focus) focus.focus({ preventScroll: true });
  }

  // The sidebar item for the page a step is on, so people see where to find it again.
  function navLinkFor(step) {
    if (!step || step.side || narrow()) return null;
    const r = routeOf(step) || curHash(); if (!r) return null;
    const vis = (a) => a && a.offsetParent !== null && a.getBoundingClientRect().height > 0;
    const exact = document.querySelector('.side .nav a[href="#' + r + '"]');
    if (vis(exact)) return exact;
    const top = document.querySelector('.side .nav a[href="#' + r.split('/')[0] + '"]');
    return vis(top) ? top : null;
  }
  function placeGlow() {
    const g = els && els.glow; if (!g) return;
    const a = navLinkFor(els.step);
    if (!a) { g.hidden = true; return; }
    const nav = a.closest('.nav'); const r0 = a.getBoundingClientRect(), n0 = nav ? nav.getBoundingClientRect() : r0;
    if (r0.top < n0.top || r0.bottom > n0.bottom) { a.scrollIntoView({ block: 'nearest' }); }
    const r = a.getBoundingClientRect();
    g.innerHTML = '<div class="nav"></div>'; const c = a.cloneNode(true); c.removeAttribute('href'); c.classList.remove('on'); g.firstChild.appendChild(c);
    Object.assign(g.style, { top: r.top + 'px', left: r.left + 'px', width: r.width + 'px', height: r.height + 'px' });
    g.hidden = false;
  }
  function place() {
    if (!els) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      placeGlow();
      const card = els.card; const vw = window.innerWidth, vh = window.innerHeight; const pad = 6, gap = 14, m = 12;
      const cw = card.offsetWidth, ch = card.offsetHeight;
      if (!els.target) { card.style.left = Math.max(m, (vw - cw) / 2) + 'px'; card.style.top = Math.max(m, (vh - ch) / 2) + 'px'; return; }
      let live = els.target.filter((x) => x.isConnected);
      if (!live.length && els.step) { live = resolveTarget(els.step); if (live.length) els.target = live; }
      if (!live.length) return;
      const r = unionRect(live);
      const s = { top: r.top - pad, left: r.left - pad, width: r.width + pad * 2, height: r.height + pad * 2 };
      Object.assign(els.spot.style, { top: s.top + 'px', left: s.left + 'px', width: s.width + 'px', height: s.height + 'px' });
      if (vw <= 600) { const low = s.top + s.height / 2 > vh * 0.55; card.style.top = low ? m + 'px' : ''; card.style.bottom = low ? 'auto' : ''; return; }
      const fits = { right: vw - (s.left + s.width) - gap - m >= cw, left: s.left - gap - m >= cw, below: vh - (s.top + s.height) - gap - m >= ch, above: s.top - gap - m >= ch };
      let x, y;
      const clampY = (v) => Math.min(Math.max(m, v), vh - ch - m), clampX = (v) => Math.min(Math.max(m, v), vw - cw - m);
      if (fits.right) { x = s.left + s.width + gap; y = clampY(s.top); }
      else if (fits.below) { y = s.top + s.height + gap; x = clampX(s.left); }
      else if (fits.left) { x = s.left - gap - cw; y = clampY(s.top); }
      else if (fits.above) { y = s.top - gap - ch; x = clampX(s.left); }
      else { x = vw - cw - m - 8; y = vh - ch - m - 8; }
      card.style.left = x + 'px'; card.style.top = y + 'px';
    });
  }

  function onKey(e) {
    if (!run) return;
    if (e.target.closest && e.target.closest('input,textarea,select')) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); stop(true); }
    else if (e.key === 'ArrowRight' && run.mode !== 'single') { e.preventDefault(); show(run.i + 1, 1); }
    else if (e.key === 'ArrowLeft' && run.mode !== 'single' && run.i > 0) { e.preventDefault(); show(run.i - 1, -1); }
    else if (e.key === 'Tab' && els) { // keep focus inside the card
      const f = Array.from(els.card.querySelectorAll('button')); if (!f.length) return;
      const a = f.indexOf(document.activeElement);
      if (e.shiftKey && a <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && a === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  }

  function teardown() {
    if (els) { els.block.remove(); els.spot.remove(); els.glow.remove(); els.card.remove(); window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); document.removeEventListener('keydown', onKey, true); }
    els = null; openSide(false);
  }
  /** Closed early. The first time, say where to find the tour again. */
  function stop(early) {
    if (!run) return;
    const r = run; run = null; teardown();
    if (r.mode === 'full') {
      const p = progress.get() || {};
      progress.save({ closed: true });
      if (early && !p.toldWhere) { progress.save({ toldWhere: true }); HHOS.ui.toast(t('You can pick up the tour any time in Settings, Walkthrough.')); }
    }
    if (r.returnTo != null) location.hash = '#' + r.returnTo;
  }
  function finish() {
    if (!run) return;
    const r = run; run = null; teardown();
    if (r.mode === 'full') { progress.save({ done: true, closed: true }); HHOS.ui.toast(t('Tour finished')); }
    if (r.returnTo != null) location.hash = '#' + r.returnTo;
  }

  function start(opts) {
    opts = opts || {};
    if (run) { run = null; teardown(); }
    let list = stepsFor(); let mode = 'full';
    if (opts.chapter) { list = chapterSteps(opts.chapter); mode = 'chapter'; }
    if (opts.step) { list = stepsFor().filter((s) => s.id === opts.step); mode = 'single'; }
    if (!list.length) return;
    let from = 0;
    if (opts.fromId) { const k = list.findIndex((s) => s.id === opts.fromId); from = k < 0 ? 0 : k; }
    if (opts.resume) { const seen = progress.seen(); const k = list.findIndex((s) => !seen.has(s.id)); from = k < 0 ? 0 : k; }
    run = { list, i: from, mode, chapter: opts.chapter || null, returnTo: opts.returnTo != null ? opts.returnTo : null };
    pickedLang = null;
    if (mode === 'full') progress.save({ started: true, closed: false });
    document.querySelector('.overlay') && document.querySelectorAll('.overlay').forEach((o) => o.remove());
    show(from, 1);
  }

  /** First sign-in: start once, unless this person already saw or closed it. */
  function autoStart() {
    if (run || !document.querySelector('.shell')) return;
    let resume = null; try { resume = JSON.parse(localStorage.getItem('hhos._tourResume') || 'null'); localStorage.removeItem('hhos._tourResume'); } catch (e) {}
    if (resume) {
      if (!resume.step) { if (resume.returnTo != null) location.hash = '#' + resume.returnTo; return; }
      setTimeout(() => start(resume.mode === 'chapter' ? { chapter: resume.chapter, fromId: resume.step, returnTo: resume.returnTo } : resume.mode === 'single' ? { step: resume.step, returnTo: resume.returnTo } : { fromId: resume.step, returnTo: resume.returnTo }), 400);
      return;
    }
    if (progress.get()) return;
    setTimeout(() => { if (!run && !progress.get() && !document.querySelector('.overlay')) start({}); }, 500);
  }

  // ------------------------------------------------------------------ Settings > Walkthrough
  const openChs = new Set();
  let chsOpen = false; // the chapter list in Settings stays folded until asked for, and remembers across redraws
  function mountSettings(box) {
    if (!box) return;
    ensureCss();
    const all = stepsFor(); const seen = progress.seen();
    const n = all.filter((s) => seen.has(s.id)).length;
    const p = progress.get() || {};
    const partial = n > 0 && n < all.length && !p.done;
    const chs = CHAPTERS.filter(([id]) => all.some((s) => s.ch === id));
    box.className = 'card tour-set'; box.dataset.noI18n = '';
    box.innerHTML = `<div class="card-head"><h2>${esc(t('Walkthrough'))}</h2></div>
      <p class="small muted" style="margin-top:0">${esc(t('A guided tour of the real screens. It starts by itself on your first visit.'))}</p>
      <div class="tour-top">
        <span class="tour-meter"><span class="track"><i style="width:${Math.round((n / all.length) * 100)}%"></i></span>${esc(tp('{n} of {m} steps seen', { n, m: all.length }))}</span>
        ${partial ? `<button class="btn primary" data-resume>${esc(t('Continue where you left off'))}</button><button class="btn" data-start>${esc(t('Start again'))}</button>` : `<button class="btn primary" data-start>${esc(t(n ? 'Start again' : 'Start the tour'))}</button>`}
        ${n ? `<button class="btn ghost" data-reset>${esc(t('Reset progress'))}</button>` : ''}
        <button class="btn ghost" data-chs-toggle aria-expanded="${chsOpen}">${esc(t(chsOpen ? 'Hide chapters' : 'Replay one chapter or step'))}</button>
      </div>
      <div data-chs${chsOpen ? '' : ' hidden'}>${chs.map(([id, en]) => { const st = all.filter((s) => s.ch === id); const k = st.filter((s) => seen.has(s.id)).length; return `<details data-chd="${esc(id)}"${openChs.has(id) ? ' open' : ''}>
        <summary><span class="chev" aria-hidden="true">›</span><span class="n">${esc(t(en))}</span><span class="c">${esc(tp('{n}/{m} seen', { n: k, m: st.length }))}</span>${st.length > 1 ? `<button class="btn sm" data-ch="${esc(id)}">${esc(t('Play chapter'))}</button>` : ''}</summary>
        <ol>${st.map((s) => `<li>${seen.has(s.id) ? `<span class="ok" title="${esc(t('Seen'))}">✓</span>` : `<span class="no" title="${esc(t('Not seen yet'))}"></span>`}<span class="s">${esc(t(s.en.title))}${s.admin ? ` <span class="pill adm">${esc(t('Admins only'))}</span>` : ''}</span><button class="btn sm ghost" data-step="${esc(s.id)}">${esc(t('Replay'))}</button></li>`).join('')}</ol>
      </details>`; }).join('')}</div>`;
    const tg = box.querySelector('[data-chs-toggle]'); tg.onclick = () => { chsOpen = !chsOpen; mountSettings(box); };
    box.querySelectorAll('details[data-chd]').forEach((d) => d.addEventListener('toggle', () => { if (d.open) openChs.add(d.dataset.chd); else openChs.delete(d.dataset.chd); }));
    const here = () => curHash() || 'settings';
    box.querySelectorAll('[data-start]').forEach((b) => (b.onclick = () => start({ returnTo: null })));
    const rs = box.querySelector('[data-resume]'); if (rs) rs.onclick = () => start({ resume: true });
    const rr = box.querySelector('[data-reset]'); if (rr) rr.onclick = () => { progress.reset(); HHOS.ui.toast(t('Progress cleared. The tour starts again on your next visit.')); mountSettings(box); };
    box.querySelectorAll('[data-ch]').forEach((b) => (b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); start({ chapter: b.dataset.ch, returnTo: here() }); }));
    box.querySelectorAll('[data-step]').forEach((b) => (b.onclick = () => start({ step: b.dataset.step, returnTo: here() })));
    if (box._tourOff) box._tourOff();
    const off = box._tourOff = HHOS.store.on(COLL, () => { if (!box.isConnected) { off(); return; } if (!run) mountSettings(box); });
  }

  window.HHOS_TOUR = { css: ensureCss, start, autoStart, mountSettings, steps: stepsFor, chapters: CHAPTERS, progress, get running() { return !!run; } };
  document.addEventListener('hhos:ready', autoStart);

  // ------------------------------------------------------------------ sample requests and mentions for the demo
  // So Inbox, the bell and "Waiting on you" have something real to show after "Reset and load sample data".
  HHOS.register({
    id: 'tour', label: 'Walkthrough', hidden: true, mount(el) { el.innerHTML = ''; start({}); },
    sample({ today, addDays }) {
      const T = today(); const at = (h) => new Date(Date.now() - h * 3600e3).toISOString();
      const ask = [
        ['tr_jack', 'gscho', 'jack', 'Design the clinic welcome pack insert', 'prj_brand', 3],
        ['tr_jwsong', 'gscho', 'jwsong', 'Review the January price list for Gangnam clinics', '', 5],
        ['tr_gscho', 'jwsong', 'gscho', 'Sign off the Seolleung Forest supply terms', '', 2],
        ['tr_cspark', 'jwsong', 'cspark', 'Shadow the Wonjin warehouse dispatch on Thursday', 'prj_onb', 7],
        ['tr_sklee', 'gscho', 'sklee', 'Read the SIMS order SOP before your first week', 'prj_onb', 20],
      ];
      const tasks = ask.map(([id, from, to, title, projectId, d]) => ({ id, title, projectId, assignee: from, proposedAssignee: to, proposedBy: from, proposedAt: at(3), due: addDays(T, d), status: 'todo', priority: 'med', createdBy: from }));
      const notifications = ask.map(([id, from, to, title], k) => ({ id: 'trn_' + id, to, from, type: 'proposal', text: HHOS.ui.personName(from, true) + ' asks you to take “' + title + '”', link: { coll: 'tasks', id, href: '' }, at: at(3 + k), read: false }));
      const mention = [
        ['jack', 'jwsong', 'Jungwoo mentioned you in #brand-and-website: @Jack can the Korean titles go on the back of the card?', 'chat'],
        ['jwsong', 'gscho', 'Gwangsu mentioned you in #sales: @Jungwoo the Seolleung Forest visit moved to Wednesday.', 'chat'],
        ['gscho', 'jwsong', 'Jungwoo mentioned you in #operations: @Gwangsu can you review the dispatch rules before Thursday?', 'chat'],
        ['cspark', 'gscho', 'Gwangsu mentioned you in #operations: @Changsoo welcome aboard. Your laptop and SIMS account are on the way.', 'chat'],
      ].map(([to, from, text, href], k) => ({ id: 'trm_' + to, to, from, type: 'mention', text, link: { coll: 'chat_messages', id: '', href }, at: at(1 + k), read: false }));
      return { tasks, notifications: notifications.concat(mention) };
    },
  });
})();
