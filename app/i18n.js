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
    // restructure (8 Dec 2026): Business group, project members and dashboards, company goals, editable roles
    'Business': '사업', 'Dashboard': '대시보드', 'Members': '멤버', 'Feeds company goal': '기여하는 회사 목표', 'Part of': '상위 프로젝트',
    'Nothing: a top-level project': '없음: 최상위 프로젝트', 'part of, company, status, dates, colour': '상위 프로젝트, 회사, 상태, 날짜, 색상',
    'Show projects': '프로젝트 펼치기', 'Hide projects': '프로젝트 접기', 'Expand': '펼치기', 'Collapse': '접기', 'Company goals': '회사 목표',
    'Edit duties': '책임 편집', 'New activity': '새 업무',
    'Lead (info received)': '리드 (정보 입수)', 'Opening prep': '개원 준비', 'Supply proposal': '공급 제안', 'Opened & trading': '개원 및 거래 중',
    'Prospect': '잠재 파트너', 'In talks': '협의 중', 'Contract & rates': '계약 및 수수료', 'Signed': '계약 완료', 'Settling monthly': '월 정산 중', 'Ended': '종료',
    'Digital check-up': '디지털 진단', 'Proposal': '제안', 'Contracted': '계약', 'In delivery': '진행 중',
    // teams
    'Teams': '팀', 'All teams': '전체 팀', 'No team': '팀 없음', 'New team': '새 팀', 'Create team': '팀 만들기', 'Same as its project': '프로젝트와 같은 팀', 'Whole company': '회사 전체',
    'Team projects': '팀 프로젝트', 'Team objectives': '팀 목표', 'Lead': '리더', 'People on this team': '이 팀의 사람', 'Nobody yet': '아직 없음', 'Team created': '팀을 만들었습니다', 'Team saved': '팀을 저장했습니다',
    'My team': '내 팀', 'Open work': '진행 중인 작업', 'Edit team': '팀 편집', 'Team objectives, average': '팀 목표 평균', 'Due in the next 7 days': '7일 안에 마감', 'Recent activity': '최근 활동',
    'Executive': '경영', 'Sales': '영업', 'Operations': '운영', 'Marketing': '마케팅',
    // shell and navigation
    'You': '나', 'Work': '업무', 'Team': '팀', 'Sales & finance': '영업·재무', 'Admin': '관리', 'Resources': '자료실',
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
    // shared messages
    'Waiting for': '응답 대기:', 'Nothing yet. Task changes across the company show up here as they happen.': '아직 없습니다. 회사 전체의 작업 변경이 생기는 대로 여기에 표시됩니다.',
    'No modules loaded.': '불러온 모듈이 없습니다.', 'We sent an email to': '이메일을 보냈습니다:', 'You are signed in as': '로그인 계정:',
    'This browser is out of storage. Remove large files or connect Supabase.': '이 브라우저의 저장 공간이 가득 찼습니다. 큰 파일을 지우거나 Supabase를 연결하세요.',
    'Not saved:': '저장되지 않음:', 'Sent to': '보냄:', 'That task was deleted': '삭제된 작업입니다', 'This request was already answered or withdrawn': '이미 응답했거나 철회된 요청입니다',
    'Copy is not available here': '여기서는 복사할 수 없습니다', 'Sample data loaded': '샘플 데이터를 불러왔습니다', 'All data cleared': '모든 데이터를 지웠습니다',
    'View': '보기', 'Roles': '역할', 'Link': '링크', 'Upload': '업로드', 'Page': '페이지', 'Folder': '폴더', 'Updated': '수정일', 'Send': '보내기', 'Channel': '채널',
    'Message': '메시지', 'Message. Type @ to mention someone.': '메시지 입력. @로 사람을 언급할 수 있습니다.', 'Make a task from this message': '이 메시지로 작업 만들기',
    'Task due dates': '작업 마감일', 'assignee is away': '담당자 부재', 'Switch to English': 'Switch to English', 'Saved just now': '방금 저장됨', 'Saved': '저장됨',
    'urgent priority': '긴급 우선순위', 'high priority': '높은 우선순위', 'med priority': '보통 우선순위', 'low priority': '낮은 우선순위', 'Id': 'ID', 'Shared': '공유',
    'Light': '밝게', 'Dark': '어둡게', 'Match system': '시스템 설정 따르기', 'Modules': '모듈', 'Demo mode': '데모 모드', 'Off': '끔',
    // home
    'Key results you own on other objectives': '다른 목표에서 내가 맡은 핵심 결과', 'You own no objectives or key results this quarter.': '이번 분기에 맡은 목표나 핵심 결과가 없습니다.',
    'Create one in Projects': '프로젝트에서 만드세요', 'Everything in this sprint is done.': '이번 스프린트의 모든 작업이 끝났습니다.', 'No objectives this quarter': '이번 분기 목표 없음',
    'No objectives this quarter.': '이번 분기 목표가 없습니다.', 'Set them in Goals': '목표에서 설정하세요', 'Objectives owned, Q4 2026': '맡은 목표, 2026년 4분기',
    'no work linked': '연결된 작업 없음', 'never checked in': '체크인 기록 없음', 'no check-in yet': '아직 체크인 없음', 'check-in due': '체크인 필요', 'Company objective': '회사 목표',
    'Team objective': '팀 목표', 'Personal objective': '개인 목표', 'Projects:': '프로젝트:', 'Clinics trading + in pipeline': '거래 의원 + 영업 중',
    // goals
    'No key results yet. Add them with Edit.': '아직 핵심 결과가 없습니다. 편집에서 추가하세요.', 'No key results yet.': '아직 핵심 결과가 없습니다.',
    'Add two to four numbers': '숫자 2~4개를 넣으세요', 'Write one to three': '1~3개를 쓰세요', 'Give each two to four': '각각 2~4개를 정하세요', 'Point': '기준',
    'Check in every week': '매주 체크인하세요', 'Start from the strategy-brief draft': '전략 보고서 초안으로 시작', 'This objective was deleted or never existed.': '삭제되었거나 없는 목표입니다.',
    'The black tick shows where each should be today': '검은 눈금은 오늘 기준 있어야 할 위치입니다', 'No key results yet. Use Edit objective to add two to four numbers.': '아직 핵심 결과가 없습니다. 목표 편집에서 숫자 2~4개를 추가하세요.',
    'The number that proves it, e.g. Clinics trading with us': '달성을 증명하는 숫자 (예: 거래 중인 의원)', 'Remove key result': '핵심 결과 삭제', 'Direction': '방향',
    'Filled in automatically': '자동으로 채워짐', 'What you count, e.g. Invoices a month': '세는 대상 (예: 월 계산서 수)', 'Step name': '단계 이름', 'How it converts': '전환 방식',
    'Amount': '금액', 'Remove step': '단계 삭제', 'What changes for the company if we hit this': '달성하면 회사에 무엇이 달라지나요', 'Target, e.g. Monthly sales': '목표 (예: 월 매출)',
    'Target name': '목표 이름', 'Target amount': '목표 금액', 'What changed this week, what is blocking, what help you need': '이번 주에 달라진 점, 막힌 점, 필요한 도움',
    'Previous quarter': '이전 분기', 'Next quarter': '다음 분기', 'Supply proposals accepted': '수락된 공급 제안', 'Orders delivered complete and on time': '빠짐없이 제때 배송된 주문',
    'Share of receivables overdue': '연체 채권 비율', 'Brand sheet approved by the CEO': '대표 승인 브랜드 시트', 'Add the target amount, or choose Set key results': '목표 금액을 넣거나 핵심 결과 정하기를 고르세요',
    'Nothing to check in on': '체크인할 항목이 없습니다', 'Draft objectives added. Check the numbers with the owners.': '목표 초안을 추가했습니다. 담당자와 숫자를 확인하세요.',
    'Every gap already has an open task, or the driver has reached its number': '모든 부족분에 이미 작업이 있거나 목표치에 도달했습니다',
    "Owner’s call at the last check-in": '지난 체크인 때 담당자 판단', 'Worked out from progress against time': '기간 대비 진행률로 계산', 'Only Gwangsu Cho': '조광수만', 'Only Jungwoo Song': '송정우만', 'Only Jack': 'Jack만',
    'Only Sunkyung Lee': '이선경만', 'Only Changsoo Park': '박창수만',
    // projects
    'Project name': '프로젝트 이름', 'Short key': '약어', 'None yet': '아직 없음', 'Sprint length (days)': '스프린트 기간 (일)', 'Description and definition of done': '설명과 완료 기준',
    'No projects yet. Create one to start a board.': '아직 프로젝트가 없습니다. 하나 만들어 보드를 시작하세요.', 'Project not found.': '프로젝트를 찾을 수 없습니다.', 'Back to projects': '프로젝트로 돌아가기',
    'No tasks. Move some in from the backlog.': '작업이 없습니다. 백로그에서 옮겨 오세요.', 'Backlog is empty.': '백로그가 비어 있습니다.', 'Points': '포인트',
    'No tasks in this project yet.': '이 프로젝트에는 아직 작업이 없습니다.', 'Open work by person': '사람별 진행 중인 작업', 'What will be true at the end of this sprint?': '이번 스프린트가 끝나면 무엇이 이루어져 있나요?',
    'Where this sits': '위치', 'The objective this project drives': '이 프로젝트가 움직이는 목표', 'Move to sprint': '스프린트로 이동', 'Complete the active sprint first': '진행 중인 스프린트를 먼저 완료하세요',
    'Sprint started': '스프린트를 시작했습니다', 'Sprint completed.': '스프린트를 완료했습니다.', 'Sprint 1': '스프린트 1', 'Sprint 2': '스프린트 2', 'Sprint 3': '스프린트 3',
    // calendar
    'Who': '누가', 'Reason': '사유', 'Working days': '근무일', 'Note for the team (optional)': '팀에 남길 메모 (선택)', 'Only the person or an admin can change this.': '본인이나 관리자만 바꿀 수 있습니다.',
    'Company event (everyone working)': '회사 행사 (모두 근무)', 'Company closed (day off for everyone)': '회사 휴무 (전원 휴무)', 'Note (optional)': '메모 (선택)', 'Company closed': '회사 휴무',
    'Nothing scheduled': '일정 없음', 'Nothing this month.': '이번 달 일정이 없습니다.', 'Company closures and events you add appear here.': '추가한 회사 휴무와 행사가 여기에 표시됩니다.',
    'Nothing on this day.': '이날은 일정이 없습니다.', 'No due dates': '마감일 없음', 'Reachable by phone, cover arranged with…': '전화 연락 가능, 업무 대행자…', 'Company founding day, team workshop…': '창립기념일, 팀 워크숍…',
    'Time off removed': '부재를 삭제했습니다', 'Removed': '삭제됨', "Christmas Day": '성탄절', "New Year's Day": '신정', 'Seollal holiday': '설날 연휴', 'Seollal': '설날', 'Substitute holiday (Seollal)': '대체공휴일 (설날)',
    'PM off': '오후 반차', 'AM off': '오전 반차', 'half day': '반차', 'business trip': '출장', 'vacation': '휴가', 'sick leave': '병가', 'training': '교육',
    // meetings
    'No meetings yet.': '아직 회의가 없습니다.', 'Pick a meeting, or start one from a template.': '회의를 고르거나 템플릿으로 새로 시작하세요.', 'Related account (CRM)': '관련 거래처 (CRM)',
    'What was discussed. Markdown works: **bold**, - lists, # headings': '논의 내용. 마크다운 사용 가능: **굵게**, - 목록, # 제목', 'One decision per line': '한 줄에 결정 하나', 'Action': '실행 항목', 'Action item': '실행 항목',
    'Client / clinic': '고객 / 의원', 'Operations check': '운영 점검', 'Clinic meeting': '의원 미팅', 'New from template…': '템플릿으로 새로 만들기…',
    // chat
    'Company-wide news and questions': '회사 전체 소식과 질문',
    // roles
    'By area': '분야별', 'By person': '사람별', 'Signs off': '승인', 'Does the work': '실무', 'Consulted': '사전 협의', 'Kept informed': '사후 공유', 'Dashed': '점선',
    ': Approves the result. One per activity.': ': 결과를 승인합니다. 활동마다 한 명.', ': Gets it done day to day.': ': 매일 일을 해냅니다.', ': Asked before it is decided.': ': 결정 전에 의견을 듣습니다.',
    ': Told after it happens.': ': 일이 끝난 뒤 공유받습니다.', ': outside partner': ': 외부 파트너', 'Approves the result. One per activity.': '결과를 승인합니다. 활동마다 한 명.',
    'Gets it done day to day.': '매일 일을 해냅니다.', 'Asked before it is decided.': '결정 전에 의견을 듣습니다.', 'Told after it happens.': '일이 끝난 뒤 공유받습니다.', 'Not confirmed yet': '아직 미확정',
    'All areas': '모든 분야', 'Sales & customers': '영업·고객', 'Procurement': '구매', 'Warehouse & delivery': '창고·배송', 'Finance': '재무', 'Compliance': '규제 대응',
    'Marketing (Equity Partners)': '마케팅 (에쿼티 파트너스)', 'Company & systems': '회사·시스템', 'Guess': '추정', 'Decided': '확정', 'Future role': '향후 역할',
    'Who handles… try invoices, NIMS, delivery': '누가 맡나요… 계산서, NIMS, 배송 등', 'Search activities': '활동 검색', 'Creative Director': '크리에이티브 디렉터', 'Creative Director (external)': '크리에이티브 디렉터 (외부)',
    'Sales & Management': '영업·경영', 'Business Development & Strategy': '사업개발·전략', 'Distribution Operations': '유통 운영', 'Logistics & Marketing Operations': '물류·마케팅 운영',
    // docs
    'SOP library': 'SOP 모음', 'Templates': '템플릿', 'Brand': '브랜드', 'Contracts & price agreements': '계약·단가 합의', 'Compliance (KPIS, NIMS)': '규제 대응 (KPIS, NIMS)',
    'Finance & month-end': '재무·월마감', 'People & onboarding': '인사·온보딩', 'Equity Partners': '에쿼티 파트너스', 'Search titles and page text': '제목과 본문 검색',
    // crm
    'Contact': '담당자', 'Account': '거래처', 'Pipeline': '파이프라인', 'Accounts': '거래처', 'Contacts': '담당자', 'Existing clinics': '기존 의원', 'New clinic openings': '신규 개원 의원',
    'Open opportunities': '진행 중인 기회', 'Expected monthly (open)': '예상 월 매출 (진행 중)', 'Trading accounts': '거래 중인 거래처', 'Actual monthly (trading)': '실제 월 매출 (거래 중)',
    'Overdue next actions': '기한 지난 다음 할 일', 'Search accounts, contacts…': '거래처, 담당자 검색…', 'Import CSV': 'CSV 가져오기', 'Target': '목표', 'Contacted': '접촉함',
    'Negotiating terms': '조건 협상', 'Trading': '거래 중', 'Growing': '확대', 'Lost': '실패',
    // invoices
    '+ Invoice': '+ 계산서', 'All invoices': '모든 계산서', 'Aging': '연령 분석', 'Contract prices': '계약 단가', 'Import': '가져오기', 'Receivables overdue': '연체 채권',
    'Payables open': '미지급금', 'Payables due in 7 days': '7일 내 지급 예정', 'Problems / checks': '문제 / 점검', 'Needs a look': '확인 필요', 'Show dismissed': '넘긴 항목 보기',
    'Problem': '문제', 'Dismiss': '넘기기', 'Check': '점검', 'Search party, number, product…': '거래처, 번호, 품목 검색…',
    // settings
    'Sample data only fills collections that are empty. Restore merges records by id.': '샘플 데이터는 비어 있는 항목만 채웁니다. 복원은 ID 기준으로 합칩니다.',
    'Each module is one file in': '각 모듈은 다음 폴더의 파일 하나입니다:', ', listed in index.html.': ', index.html에 등록됩니다.', 'Korean name': '한국어 이름',
    'Work email they sign in with': '로그인에 쓸 업무용 이메일', 'Demo mode: sign-in access is set up once Supabase is connected.': '데모 모드: 로그인 권한은 Supabase 연결 후 설정합니다.',
    'Nobody listed.': '등록된 사람이 없습니다.', 'Email they sign in with': '로그인 이메일', 'Who they are': '소개', 'Leave empty to add them without sign-in for now': '비워 두면 로그인 없이 우선 추가됩니다',
    'Viewer: read-only': '열람자: 읽기 전용', 'Viewer': '열람자', 'Only admins edit the team list': '팀 목록은 관리자만 편집합니다', 'Could not read backup:': '백업을 읽을 수 없습니다:',
    'Add a member': '팀원 추가', 'That email does not look right': '이메일 형식이 맞지 않습니다', 'Person added, but access failed:': '추가했지만 권한 설정 실패:', 'Access saved': '권한을 저장했습니다',
    'Access removed': '권한을 삭제했습니다', 'That id is taken': '이미 쓰는 ID입니다', 'me': '나', 'open': '진행 중', 'late': '지연', 'open tasks': '진행 중인 작업', 'done': '완료',
    // goals form and detail
    'One sentence about where the company should be by the end of the quarter. Write it so anyone on the team understands it.': '분기 말에 회사가 어디에 있어야 하는지 한 문장으로 쓰세요. 팀의 누구나 이해할 수 있게요.',
    '(optional)': '(선택)', 'Start from one number, such as ₩30,000,000 a month, and work out how many invoices, clinics and proposals it takes.': '월 ₩30,000,000 같은 숫자 하나에서 시작해 계산서, 의원, 제안이 몇 개 필요한지 거꾸로 계산합니다.',
    'Owner: same as objective': '담당자: 목표와 동일', '₩ each, on average': '₩ (건당 평균)', 'invoices each': '건 (의원당 계산서)', '% of these become clinics': '% 가 의원이 됩니다',
    'Each step divides the one above it. Each target becomes a key result that updates by itself where a source is set, so the objective shows how far along each driver is.': '각 단계는 위 단계를 나눈 값입니다. 각 목표치는 핵심 결과가 되고, 출처를 정하면 자동으로 갱신되어 각 동력이 어디까지 왔는지 목표에 보입니다.',
    'A key result is a number that proves the objective happened, with where it starts and where it should be at the end of the quarter.': '핵심 결과는 목표가 이루어졌음을 증명하는 숫자로, 시작값과 분기 말 목표값을 가집니다.',
    'A task is not a key result. “Send proposals” is a task. “Proposals accepted: 0 to 10” is a key result.': '작업은 핵심 결과가 아닙니다. “제안서 보내기”는 작업이고, “수락된 제안: 0에서 10”은 핵심 결과입니다.',
    'Add a target to finish this key result.': '목표값을 넣어 이 핵심 결과를 완성하세요.', 'e.g. Become a trusted supplier to psychiatric clinics in Seoul': '예: 서울 정신건강의학과 의원이 신뢰하는 공급사 되기',
    'unit': '단위', '₩, %, clinics': '₩, %, 의원', 'Extra key results': '추가 핵심 결과', 'Task for this objective': '이 목표의 작업', 'Supporting objective': '하위 목표',
    'Sprint 2 (active)': '스프린트 2 (진행 중)', 'Sprint 1 (active)': '스프린트 1 (진행 중)', 'Sprint 3 (active)': '스프린트 3 (진행 중)', '+ Add a task': '+ 작업 추가',
    'Nothing here yet. When someone assigns you work, asks you to take a task, comments on your work or changes it, you will see it here.': '아직 없습니다. 누군가 일을 맡기거나, 작업을 요청하거나, 내 작업에 댓글을 달거나 바꾸면 여기에 표시됩니다.',
    // settings (profile and preferences)
    'Your profile': '내 프로필', 'Edit profile': '프로필 편집', 'Preferences': '환경 설정', 'Language': '언어', 'Theme': '테마', 'No job title yet': '아직 직함 없음',
    'Access for': '권한:', 'Add person': '사람 추가', 'Admin (demo)': '관리자 (데모)', 'Member (demo)': '멤버 (데모)', 'Admin: changes anything and manages access': '관리자: 모든 항목을 바꾸고 권한을 관리',
    'Ask an admin to add someone.': '사람을 추가하려면 관리자에게 요청하세요.', 'Click again to delete everything': '한 번 더 누르면 모두 삭제됩니다', 'Could not load:': '불러올 수 없음:',
    'Give someone access': '권한 주기', 'Viewer (read-only)': '열람자 (읽기 전용)', 'Loading…': '불러오는 중…',     'e.g. Minji Kim': '예: Minji Kim',
    'As an admin you can change anything in the OS and manage the team.': '관리자는 OS의 모든 항목을 바꾸고 팀을 관리할 수 있습니다.',
    'As a member you can edit your own work and propose changes to others.': '멤버는 자기 일을 편집하고 다른 사람에게 변경을 제안할 수 있습니다.',
    'Everyone who can be assigned work. Add member creates the person and, with an email, lets them sign in.': '일을 맡을 수 있는 모든 사람입니다. 팀원 추가로 사람을 만들고, 이메일을 넣으면 로그인할 수 있습니다.',
    'Data is saved in this browser only. Nobody else sees it, and clearing the browser deletes it. Connect Supabase to share it with the team (see README in the repo).': '데이터는 이 브라우저에만 저장됩니다. 다른 사람은 볼 수 없고 브라우저를 지우면 사라집니다. 팀과 공유하려면 Supabase를 연결하세요 (저장소의 README 참고).',
    'you': '나',
    // people's first names as stored in notifications and the activity log
    'Gwangsu': '조광수', 'Jungwoo': '송정우', 'Sunkyung': '이선경', 'Changsoo': '박창수',
    'created': '만듦:', 'accepted': '수락:', 'declined': '거절:', 'completed': '완료:', 'deleted': '삭제:',
    // UX simplification (Dec 2026): folded form options, one New meeting menu, invoice notes toggle
    'More options': '추가 옵션', 'status, priority, sprint, team, goal': '상태, 우선순위, 스프린트, 팀, 목표', 'team, company, status, dates, colour': '팀, 회사, 상태, 날짜, 색상',
    'team, level, what it supports': '팀, 수준, 상위 목표', 'Notes, links, what done looks like': '메모, 링크, 완료 기준', 'What done looks like': '완료 기준', 'Made from the name': '이름으로 자동 생성',
    'Agenda filled in': '안건 자동 작성', 'Create tasks from action items': '실행 항목으로 작업 만들기', 'Pick a meeting on the left, or press New meeting.': '왼쪽에서 회의를 고르거나 새 회의를 누르세요.',
    'Delete one section': '섹션 하나 삭제', 'Hide notes': '메모 숨기기', 'status, priority, team, goal': '상태, 우선순위, 팀, 목표', 'Open tasks': '진행 중인 작업',
  };

  // Text with numbers or names in it. {n}, {m}, {q}, {y} match a number; {x} matches an amount that starts
  // with a digit or ₩; any other letter ({p}, {a}, {b}) matches any text. Both are carried over as is, so a pattern never rewrites someone's own words.
  const PATTERNS = [
    ['{p} will be asked to accept. Until they do, it has no assignee.', '{p}님에게 수락 요청이 갑니다. 수락 전까지는 담당자가 없습니다.'], ['{p} will be asked to accept. Until then it stays with {w}.', '{p}님에게 수락 요청이 갑니다. 그때까지는 {w}님 담당입니다.'],
    ['{n} records saved.', '기록 {n}개 저장됨.'], ['Show {n} notes', '메모 {n}개 보기'], ['Show {n} note', '메모 {n}개 보기'],
    ['{n} open', '진행 중 {n}'], ['{n} late', '지연 {n}'], ['{n} open tasks', '진행 중인 작업 {n}개'], ['{n} open, {m} done', '진행 중 {n}, 완료 {m}'],
    ['{n} days left', '{n}일 남음'], ['{n} days left in {q}', '{q} {n}일 남음'], ['Tomorrow', '내일'], ['Yesterday', '어제'],
    ['{n}d overdue', '{n}일 지남'], ['just now', '방금'], ['{n}m ago', '{n}분 전'], ['{n}h ago', '{n}시간 전'], ['{n}d ago', '{n}일 전'],
    ['Check in on my {n} objectives', '내 목표 {n}개 체크인'], ['Check in on my {n} objective', '내 목표 {n}개 체크인'], ['on {n} objective', '목표 {n}개'], ['on {n} objectives', '목표 {n}개'],
    ['Working backwards from {x}', '{x}에서 거꾸로 계산'], ['{x} to go', '{x} 남음'], ['of {x}', '/ {x}'], ['{n} tasks added', '작업 {n}개 추가됨'], ['{n} task added', '작업 {n}개 추가됨'],
    ['Q{q} {y}', '{y}년 {q}분기'], ['Add a task for {p}… (press Enter)', '{p} 작업 추가… (Enter)'], ['in #{p}', '#{p}'],
    // notifications are stored as English sentences; these read them in Korean
    ['{a} asks you to take “{b}”', '{a} 님이 “{b}” 작업을 맡아 달라고 요청했습니다'], ['{a} assigned you “{b}”', '{a} 님이 “{b}” 작업을 배정했습니다'],
    ['{a} accepted “{b}”', '{a} 님이 “{b}” 작업을 수락했습니다'], ['{a} declined “{b}”', '{a} 님이 “{b}” 작업을 거절했습니다'],
    ['{a} gave “{b}” to {c}', '{a} 님이 “{b}” 작업을 {c} 님에게 넘겼습니다'], ['{a} completed “{b}”', '{a} 님이 “{b}” 작업을 완료했습니다'],
    ['{a} moved “{b}” to {c}', '{a} 님이 “{b}” 작업을 {c}(으)로 옮겼습니다'], ['{a} edited “{b}”', '{a} 님이 “{b}”을(를) 수정했습니다'],
    ['{a} changed the due date of “{b}”', '{a} 님이 “{b}”의 마감일을 바꿨습니다'], ['{a} deleted “{b}”', '{a} 님이 “{b}”을(를) 삭제했습니다'],
    ['{a} mentioned you on “{b}”: {c}', '{a} 님이 “{b}”에서 나를 언급했습니다: {c}'], ['{a} commented on “{b}”: {c}', '{a} 님이 “{b}”에 댓글을 달았습니다: {c}'],
    ['{a} mentioned you in #{b}: {c}', '{a} 님이 #{b}에서 나를 언급했습니다: {c}'],
    ['assigned {a} to', '{a} 님에게 배정:'], ['asked {a} to take', '{a} 님에게 요청:'], ['moved to {a}:', '{a}(으)로 이동:'], ['{n} records in {m} collections: {p}', '기록 {n}개, 컬렉션 {m}개: {p}'], ['Company objective owned by {p}', '회사 목표 · 담당 {p}'], ['Team objective owned by {p}', '팀 목표 · 담당 {p}'], ['Personal objective owned by {p}', '개인 목표 · 담당 {p}'],
    ['Current value for {p}', '{p} 현재값'], ['{n} of 2 to 4', '{n}개 / 2~4개'], ['target · now {x}', '목표 · 현재 {x}'], ['needed · now {x}', '필요 · 현재 {x}'], ['{n} due this week', '이번 주 마감 {n}'], ['{n} due', '마감 {n}'], ['target {x}', '목표 {x}'],
    ['Signs off {n} things', '승인 {n}건'], ['Signs off {n}', '승인 {n}'], ['Does {n}', '실무 {n}'], ['You sign off on {n} activities.', '내가 승인하는 활동 {n}개.'],
    ['{n}% done', '{n}% 완료'], ['{n}% done, {m}% expected by today', '{n}% 완료, 오늘 기준 {m}% 예상'], ['Where it should be today: {n}%', '오늘 있어야 할 위치: {n}%'],
    ['{n}% of the quarter gone', '분기 {n}% 경과'], ['{n} open tasks, {m} late', '진행 중 {n}, 지연 {m}'], ['{n} open · {m} done', '진행 {n} · 완료 {m}'], ['{n} done', '완료 {n}'],
    ['checked in {n}d ago', '{n}일 전 체크인'], ['checked in {n}h ago', '{n}시간 전 체크인'], ['checked in today', '오늘 체크인'], ['{n} people', '{n}명'], ['{n} invoices', '계산서 {n}건'],
    ['To confirm ({n})', '확인 필요 ({n})'], ['Check-in due on {n}', '체크인 필요 {n}'], ['{n} company objectives', '회사 목표 {n}개'], ['{n} company objective', '회사 목표 {n}개'],
    ['Target · {n}', '목표 · {n}'], ['Contacted · {n}', '접촉함 · {n}'], ['Negotiating terms · {n}', '조건 협상 · {n}'], ['Trading · {n}', '거래 중 · {n}'], ['Growing · {n}', '확대 · {n}'], ['Lost · {n}', '실패 · {n}'],
    ['{a} started {b}: {n} steps are yours', '{a}님이 {b} 체크리스트를 시작했습니다. 내 단계 {n}개'], ['{a} started {b}: 1 step is yours', '{a}님이 {b} 체크리스트를 시작했습니다. 내 단계 1개'],
    ['{b} is complete: all {n} steps done', '{b} 완료: {n}단계 모두 끝났습니다'], ['Set-up · {b}', '등록 · {b}'],
    ['{n} days left in Q{q} {y}', '{y}년 {q}분기 {n}일 남음'], ['December {y}', '{y}년 12월'], ['January {y}', '{y}년 1월'], ['February {y}', '{y}년 2월'], ['March {y}', '{y}년 3월'],
    ['April {y}', '{y}년 4월'], ['May {y}', '{y}년 5월'], ['June {y}', '{y}년 6월'], ['July {y}', '{y}년 7월'], ['August {y}', '{y}년 8월'], ['September {y}', '{y}년 9월'],
    ['October {y}', '{y}년 10월'], ['November {y}', '{y}년 11월'], ['Joins {n} Dec {y}', '{y}년 12월 {n}일 합류'], ['Sun · {x}', '일 · {x}'], ['Mon · {x}', '월 · {x}'],
    ['Tue · {x}', '화 · {x}'], ['Wed · {x}', '수 · {x}'], ['Thu · {x}', '목 · {x}'], ['Fri · {x}', '금 · {x}'], ['Sat · {x}', '토 · {x}'], ['{n} active · {m} planned', '진행 {n} · 계획 {m}'], ['{n} open tasks', '진행 중인 작업 {n}개'],
  ];
  const RX = PATTERNS.map(([en, ko]) => {
    const names = []; const src = en.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w+)\}/g, (m, k) => { names.push(k); return /^[nmqy]$/.test(k) ? '(\\d[\\d.,]*)' : k === 'x' ? '([₩$\\d].*?)' : '(.+?)'; });
    return [new RegExp('^' + src + '$'), names, ko];
  });

  function one(k) {
    if (!k) return k; if (KO[k] != null) return KO[k];
    for (const [rx, names, ko] of RX) { const m = rx.exec(k); if (m) return ko.replace(/\{(\w+)\}/g, (x, n) => { const v = m[names.indexOf(n) + 1]; return KO[v] || v; }); }
    return k;
  }
  function t(s) {
    if (lang !== 'ko' || s == null) return s;
    const raw = String(s); const k = raw.trim(); if (!k) return raw;
    let out = KO[k];
    if (out == null) for (const [rx, names, ko] of RX) { const m = rx.exec(k); if (m) { out = ko.replace(/\{(\w+)\}/g, (x, n) => { const v = m[names.indexOf(n) + 1]; return KO[v] || v; }); break; } }
    if (out == null) {
      // "Jungwoo · 54% done", "· vacation": translate each part between separators, keep the rest
      const m = /^([·,:(\s]*)(.*?)([·,:)\s]*)$/.exec(k);
      if (m && m[2]) { const inner = m[2].split(' · '); const tr = inner.map(one); if (tr.some((x, i) => x !== inner[i])) out = m[1] + tr.join(' · ') + m[3]; }
    }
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
