/* Huguenot OS · language layer.
   The OS is Korean by default for the team, with a per-user switch to English.
   How it works: English UI text is the key. After each render, the visible text,
   placeholders, titles and aria-labels that exactly match a key below are swapped
   for Korean. Text that is not in the table stays as it is, so names, task titles
   and anything a person typed are never touched.
   To translate a new screen: add its English strings to KO (exact text) or to
   PATTERNS (text with numbers or names in it). Nothing in the module changes.
   DEFAULT_LANG stays 'en' until every page is covered (Jack, 7 Dec 2026). */
(function () {
  'use strict';
  const DEFAULT_LANG = 'en';
  const KEY = 'hhos._lang';
  let lang = DEFAULT_LANG;
  try { lang = localStorage.getItem(KEY) || (window.HHOS_CONFIG && window.HHOS_CONFIG.defaultLang) || DEFAULT_LANG; } catch (e) {}
  document.documentElement.lang = lang === 'ko' ? 'ko' : 'en';

  const KO = {
    // shell and navigation
    'You': '나', 'Work': '업무', 'Team': '팀', 'Sales & finance': '영업·재무', 'Admin': '관리',
    'Home': '홈', 'Inbox': '받은 알림', 'Tasks': '작업', 'Calendar': '캘린더', 'Goals': '목표', 'Projects': '프로젝트', 'Meetings': '회의',
    'Channels': '채널', 'Activity': '활동', 'Roles & duties': '역할과 책임', 'Docs & files': '문서·파일', 'CRM': 'CRM', 'Invoice checker': '계산서 점검', 'Settings': '설정',
    'New task': '새 작업', 'Notifications': '알림', 'Mark all read': '모두 읽음', 'Open inbox': '알림함 열기', 'Menu': '메뉴',
    'Search tasks, projects, docs, accounts…  ( / )': '작업, 프로젝트, 문서, 거래처 검색…  ( / )', 'Nothing found': '결과 없음',
    'Viewing as': '보는 사람', 'Access': '권한', 'Member': '멤버', 'Demo mode: this browser only': '데모 모드: 이 브라우저에만 저장', 'Sign out': '로그아웃',
    'Sample data': '샘플 데이터', 'Clear or connect': '지우기 또는 연결',
    'Names come from the December 2026 strategy brief; numbers and dates are invented. Everything stays in this browser.': '이름은 2026년 12월 전략 보고서 기준이며 숫자와 날짜는 예시입니다. 모든 데이터는 이 브라우저에만 저장됩니다.',
    // sign-in
    'Continue with Google': 'Google로 계속하기', 'or use an email code': '또는 이메일 코드 사용', 'Work email': '업무용 이메일', 'Send me a sign-in code': '로그인 코드 받기',
    'Only team members added by an admin can get in.': '관리자가 추가한 팀원만 들어올 수 있습니다.', 'Sign-in code': '로그인 코드', 'Sign in': '로그인',
    'The code expires in one hour.': '코드는 1시간 후 만료됩니다.', 'Use a different email': '다른 이메일 사용', 'No access yet': '아직 접근 권한이 없습니다',
    'Reload': '새로고침', 'Could not reach the team database': '팀 데이터베이스에 연결할 수 없습니다', 'Try again': '다시 시도', 'Team sign in': '팀 로그인',
    // common
    'Save': '저장', 'Cancel': '취소', 'Close': '닫기', 'Delete': '삭제', 'Edit': '편집', 'Add': '추가', 'Remove': '삭제', 'Open': '열기', 'Done': '완료',
    'Accept': '수락', 'Decline': '거절', 'Everyone': '전체', 'All': '전체', 'None': '없음', 'Unassigned': '담당자 없음', 'Owner': '담당자', 'Today': '오늘',
    'Filter': '필터', 'Completed': '완료됨', 'Show more': '더 보기', 'Copied': '복사됨', 'Copy failed': '복사 실패', 'Me': '나', 'Company': '회사', 'Project': '프로젝트',
    'Upcoming': '예정', 'Past': '지난', 'Title': '제목', 'Date': '날짜', 'Time': '시간', 'Notes': '메모', 'Name': '이름', 'Email': '이메일', 'Role': '역할', 'Type': '유형', 'Note': '메모',
    'Status': '상태', 'Priority': '우선순위', 'Due date': '마감일', 'Due': '마감', 'Start': '시작', 'End': '종료', 'Active': '진행 중', 'Planned': '계획됨', 'Paused': '보류',
    'Click again to delete': '한 번 더 누르면 삭제됩니다', 'Click again to confirm': '한 번 더 누르면 확정됩니다',
    // task statuses and form
    'Backlog': '백로그', 'To do': '할 일', 'In progress': '진행 중', 'Review': '검토', 'Urgent': '긴급', 'High': '높음', 'Medium': '보통', 'Low': '낮음',
    'Task': '작업', 'Edit task': '작업 편집', 'Assignee': '담당자', 'No project': '프로젝트 없음', 'Sprint': '스프린트', 'Backlog (no sprint)': '백로그 (스프린트 없음)',
    'Story points': '스토리 포인트', 'Supports goal': '관련 목표', 'Details': '세부 내용', 'Comments': '댓글', 'No comments yet.': '아직 댓글이 없습니다.', 'Linked to': '연결된 항목',
    'What needs to be done?': '무엇을 해야 하나요?', 'Notes, links, acceptance criteria': '메모, 링크, 완료 기준', 'Add a comment': '댓글 달기', 'Mark done': '완료 표시',
    'Task added': '작업이 추가되었습니다', 'Task saved': '작업이 저장되었습니다', 'Task deleted': '작업이 삭제되었습니다', 'Comment added': '댓글이 추가되었습니다',
    'This task': '이 작업', 'Waiting for them to accept': '상대의 수락을 기다리는 중', 'Your account is read-only': '읽기 전용 계정입니다',
    // home
    'All tasks': '모든 작업', 'Due in the next few days': '며칠 안에 마감', 'Nothing assigned to you.': '배정된 작업이 없습니다.', 'Quick add a task for yourself': '내 작업 빠르게 추가',
    'My objectives': '내 목표', 'Your weekly check-in is due': '주간 체크인 할 때입니다', 'Coming up': '다가오는 일정', 'No meetings scheduled.': '예정된 회의가 없습니다.',
    'Latest in channels': '채널 최신 글', 'No messages yet.': '아직 메시지가 없습니다.', 'My duties': '내 업무', 'Who is on it': '참여 인원', 'Definition of done': '완료 기준',
    'Recent activity': '최근 활동', 'Objective it drives': '연결된 목표', 'Late tasks': '지연된 작업', 'People with open work': '진행 중인 작업이 있는 사람',
    'Open the board': '보드 열기', 'No open projects.': '진행 중인 프로젝트가 없습니다.', 'Objectives': '목표', 'Active projects': '진행 중인 프로젝트', 'Needs a decision': '결정이 필요한 항목',
    'Every objective is on track and checked in.': '모든 목표가 순조롭고 체크인도 완료되었습니다.', 'What’s happening': '지금 회사에서', 'All activity': '전체 활동', 'Workload': '업무량',
    'Top objectives, average': '상위 목표 평균', 'Objectives at risk or off track': '위험·지연 목표', 'Checked in this week': '이번 주 체크인', 'Late tasks, company-wide': '전사 지연 작업',
    'No active projects.': '진행 중인 프로젝트가 없습니다.', 'Nobody has open work here.': '진행 중인 작업이 없습니다.', 'Late': '지연',
    // tasks page
    'My tasks': '내 작업', 'Nothing open.': '진행 중인 작업이 없습니다.', 'Nothing completed yet.': '아직 완료한 작업이 없습니다.', 'All projects': '모든 프로젝트',
    'Next 7 days': '다음 7일', 'Later': '나중에', 'No date': '날짜 없음', 'Overdue': '지남',
    // goals
    'Objective': '목표', 'Key results': '핵심 결과', 'Key result': '핵심 결과', 'Check in': '체크인', 'Edit objective': '목표 편집', 'New objective': '새 목표',
    'Create objective': '목표 만들기', 'Quarter': '분기', 'Level': '단계', 'Supports': '상위 목표', 'Nothing, this is a top objective': '없음 (최상위 목표)', 'Why it matters': '왜 중요한가요',
    'What do you want to achieve?': '무엇을 이루고 싶나요?', 'How will we know we got there?': '달성했는지 어떻게 알 수 있나요?', 'Pick one way. You can switch later.': '한 가지 방식을 고르세요. 나중에 바꿀 수 있습니다.',
    'Set key results': '핵심 결과 정하기', 'Two to four numbers that prove it happened. Best for most objectives.': '달성을 증명하는 숫자 2~4개. 대부분의 목표에 적합합니다.',
    'Work backwards from a target': '목표 수치에서 거꾸로 계산', 'What is a key result?': '핵심 결과란?', 'Start from:': '템플릿:', 'Blank key result': '빈 핵심 결과',
    'Increase': '늘리기', 'Decrease': '줄이기', 'Milestone': '마일스톤', 'From': '시작값', 'To': '목표값', 'Unit': '단위', 'Now': '현재', 'Progress comes from': '진행률 출처',
    'I will update it at check-ins': '체크인할 때 직접 입력', 'Same as the objective': '목표 담당자와 동일', 'Not done yet': '아직 안 됨', 'Not done': '미완료',
    'Each one brings': '하나당', 'Win rate (%)': '성사율 (%)', 'Add a step': '단계 추가', 'Reach': '달성', 'Target': '목표', 'Turn the gaps into tasks': '부족분을 작업으로 만들기',
    'Reached': '달성', 'On track': '순조로움', 'At risk': '위험', 'Off track': '지연', 'No key results': '핵심 결과 없음', 'Personal': '개인',
    'Work driving this': '이 목표를 움직이는 일', 'Supporting objectives': '하위 목표', 'Check-ins': '체크인 기록', 'Due now': '지금 해야 함',
    'No check-ins yet. The owner checks in once a week.': '아직 체크인이 없습니다. 담당자가 매주 한 번 체크인합니다.', 'Needs attention this week': '이번 주 확인 필요',
    'Confidence': '확신도', 'Objective saved': '목표가 저장되었습니다', 'Objective created': '목표가 만들어졌습니다', 'Back to goals': '목표로 돌아가기',
    'Monthly sales': '월 매출', 'Clinics trading': '거래 의원', 'Clinics trading with us': '거래 중인 의원', 'Proposals accepted': '수락된 제안', 'On-time delivery': '정시 배송',
    'Overdue share (lower is better)': '연체 비율 (낮을수록 좋음)', 'Invoices a month': '월 계산서 수', 'Supply proposals out': '발송한 공급 제안',
    'Sales invoiced this month (Invoice checker)': '이번 달 매출 (계산서 점검)', 'Invoices issued this month (Invoice checker)': '이번 달 발행 계산서 (계산서 점검)',
    'Clinics trading with us (CRM)': '거래 중인 의원 (CRM)', 'Clinics in negotiation or proposal (CRM)': '협상·제안 중인 의원 (CRM)', 'Open opportunities, any stage (CRM)': '진행 중인 영업 기회 (CRM)',
    // projects
    'New project': '새 프로젝트', 'Edit project': '프로젝트 편집', 'Add task': '작업 추가', 'Board': '보드', 'Sprints & backlog': '스프린트·백로그', 'List': '목록', 'Overview': '개요',
    'Open projects': '진행 중인 프로젝트', 'Both companies': '두 회사 모두', 'Huguenot Healthcare': '위그노 헬스케어', 'Huguenot Equity Partners': '위그노 에쿼티 파트너스',
    'Start sprint': '스프린트 시작', 'Complete sprint': '스프린트 완료', 'Sprint goal': '스프린트 목표', 'Sprint goal:': '스프린트 목표:', 'Quick add task': '작업 빠르게 추가',
    'Drives objective': '연결된 목표', 'Target date': '목표일', 'Colour': '색상', 'About': '소개', 'No description yet.': '아직 설명이 없습니다.', 'Velocity': '속도', 'Project saved': '프로젝트가 저장되었습니다',
    // calendar
    'Month': '월', 'Mark time off': '휴가·부재 등록', 'Add company day': '회사 일정 추가', 'Away today': '오늘 부재', 'Everyone is in.': '모두 근무 중입니다.', 'Public holidays': '공휴일',
    'Company days': '회사 일정', 'Holidays': '공휴일', 'Time off': '부재', 'Vacation': '휴가', 'Sick leave': '병가', 'Business trip': '출장', 'Training': '교육', 'Other': '기타',
    'Half day': '반차', 'Full day': '종일', 'My due dates': '내 마감일', "Everyone's due dates": '전체 마감일', 'Previous month': '이전 달', 'Next month': '다음 달',
    // meetings
    'New meeting': '새 회의', 'Search notes': '회의록 검색', 'Agenda': '안건', 'Decisions': '결정 사항', 'Action items': '실행 항목', 'Attendees': '참석자',
    'Send action items to tasks': '실행 항목을 작업으로 보내기', 'Copy as text': '텍스트로 복사', 'Action items you write here become tasks for their owner.': '여기에 적은 실행 항목은 담당자의 작업이 됩니다.',
    'Weekly management meeting': '주간 경영 회의', 'Weekly management': '주간 경영', 'Sales review': '영업 점검', 'Operations': '운영', 'Supplier': '공급사', 'Marketing': '마케팅',
    'Sun': '일', 'Mon': '월', 'Tue': '화', 'Wed': '수', 'Thu': '목', 'Fri': '금', 'Sat': '토', 'Switch to English': 'Switch to English',
    // inbox / activity
    'Unread': '안 읽음', 'Waiting on you': '내 응답 대기', 'Person': '사람',
    // settings
    'Add member': '팀원 추가', 'Korean': '한국어 이름', 'Data': '데이터', 'Appearance': '화면', 'Load sample data': '샘플 데이터 불러오기', 'Download backup (JSON)': '백업 다운로드 (JSON)',
    'Restore from backup': '백업에서 복원', 'Delete all data': '모든 데이터 삭제', 'Sign-in access': '로그인 권한', 'Job title': '직함',
  };

  // Text with numbers in it. {n}, {m}, {q}, {y} match a number; {x} matches an amount that starts
  // with a digit or ₩. Both are carried over as is, so a pattern never rewrites someone's own words.
  const PATTERNS = [
    ['{n} open', '진행 중 {n}'], ['{n} late', '지연 {n}'], ['{n} open tasks', '진행 중인 작업 {n}개'], ['{n} open, {m} done', '진행 중 {n}, 완료 {m}'],
    ['{n} days left', '{n}일 남음'], ['{n} days left in {q}', '{q} {n}일 남음'], ['Tomorrow', '내일'], ['Yesterday', '어제'],
    ['{n}d overdue', '{n}일 지남'], ['just now', '방금'], ['{n}m ago', '{n}분 전'], ['{n}h ago', '{n}시간 전'], ['{n}d ago', '{n}일 전'],
    ['Check in on my {n} objectives', '내 목표 {n}개 체크인'], ['Check in on my {n} objective', '내 목표 {n}개 체크인'], ['on {n} objective', '목표 {n}개'], ['on {n} objectives', '목표 {n}개'],
    ['Working backwards from {x}', '{x}에서 거꾸로 계산'], ['{x} to go', '{x} 남음'], ['of {x}', '/ {x}'], ['{n} tasks added', '작업 {n}개 추가됨'], ['{n} task added', '작업 {n}개 추가됨'],
    ['Q{q} {y}', '{y}년 {q}분기'], ['{n} active · {m} planned', '진행 {n} · 계획 {m}'], ['{n} open tasks', '진행 중인 작업 {n}개'],
  ];
  const RX = PATTERNS.map(([en, ko]) => {
    const names = []; const src = en.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w+)\}/g, (m, k) => { names.push(k); return k === 'x' ? '([₩$\\d].*?)' : '(\\d[\\d.,]*)'; });
    return [new RegExp('^' + src + '$'), names, ko];
  });

  function t(s) {
    if (lang !== 'ko' || s == null) return s;
    const raw = String(s); const k = raw.trim(); if (!k) return raw;
    let out = KO[k];
    if (out == null) for (const [rx, names, ko] of RX) { const m = rx.exec(k); if (m) { out = ko.replace(/\{(\w+)\}/g, (x, n) => { const v = m[names.indexOf(n) + 1]; return KO[v] || v; }); break; } }
    if (out == null) return raw;
    return raw.replace(k, out);
  }

  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE']);
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  function translateTree(root) {
    if (lang !== 'ko' || !root) return;
    if (root.nodeType === 3) { const p = root.parentElement; if (p && !skip(p)) { const v = t(root.nodeValue); if (v !== root.nodeValue) root.nodeValue = v; } return; }
    if (root.nodeType !== 1 || skip(root)) return;
    const els = [root].concat(Array.from(root.querySelectorAll('[placeholder],[title],[aria-label]')));
    els.forEach((el) => ATTRS.forEach((a) => { if (el.hasAttribute && el.hasAttribute(a)) { const v = el.getAttribute(a); const n = t(v); if (n !== v) el.setAttribute(a, n); } }));
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement && !skip(n.parentElement) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
    let n; while ((n = w.nextNode())) { const v = t(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; }
  }
  function skip(el) { return SKIP.has(el.tagName) || el.isContentEditable || !!el.closest('[data-no-i18n]'); }

  let obs = null;
  function start() {
    if (lang !== 'ko' || obs) return;
    translateTree(document.body);
    obs = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'childList') m.addedNodes.forEach(translateTree);
        else if (m.type === 'characterData') translateTree(m.target);
        else if (m.type === 'attributes') translateTree(m.target);
      }
      const dt = t(document.title.split(' · ')[0]); if (dt && !document.title.startsWith(dt)) document.title = dt + ' · Huguenot OS';
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  function setLang(l) { try { localStorage.setItem(KEY, l); } catch (e) {} location.reload(); }

  // Dates in the reader's language (core.js uses these).
  const WD_KO = ['일', '월', '화', '수', '목', '금', '토'];
  const fmt = {
    monthDay: (d) => (lang === 'ko' ? (d.getMonth() + 1) + '월 ' + d.getDate() + '일' : null),
    year: (y) => (lang === 'ko' ? y + '년 ' : null),
    weekday: (i) => (lang === 'ko' ? WD_KO[i] + '요일' : null),
  };

  window.HHOS_I18N = { get lang() { return lang; }, t, setLang, translateTree, KO, PATTERNS, fmt };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
