/* Huguenot OS · Calendar: Korean public holidays, who is away, company days, meetings and task due dates.
   Collections:
     cal_away   { person, start, end, kind, half: ''|'am'|'pm', note }   time off and out-of-office, visible to everyone
     cal_events { title, start, end, kind: 'closed'|'event', note }      company days off and company-wide events
   Reads: meetings (date, time, endTime), tasks (due, startTime, endTime, duration, assignee, status).
   Views (visible buttons): Month, Week, Day, List. Week and Day have half-hour rows; drag a task to change its day
   and time, drag its bottom edge to change how long it takes, drag it to the all-day row to take its time off.
   In Month and List, dragging a task to another day keeps its time. Saving goes through ui.reschedule, which
   checks who may change the task and tells its owner.
   window.HHOS_CAL exposes holidayOn(date), awayOn(date), workingDays(a, b) for other modules. */
(function () {
  'use strict';

  // ------------------------------------------------------------- Korean public holidays
  // Source: Korea Astronomy and Space Science Institute special-day data (특일정보), checked 7 Dec 2026,
  // plus the 28 Apr 2026 cabinet decision that made Labor Day (5/1) and Constitution Day (7/17)
  // public holidays from 2026, with substitute holidays. Lunar dates (Seollal, Chuseok, Buddha's
  // Birthday) are already converted. Extend this list each year; temporary holidays are added when declared.
  // [date, English, Korean, kind]  kind: h = holiday, s = substitute holiday, e = election day
  const HOLIDAYS = [
    ['2026-01-01', "New Year's Day", '신정', 'h'],
    ['2026-02-16', 'Seollal holiday', '설날 연휴', 'h'],
    ['2026-02-17', 'Seollal', '설날', 'h'],
    ['2026-02-18', 'Seollal holiday', '설날 연휴', 'h'],
    ['2026-03-01', 'Independence Movement Day', '삼일절', 'h'],
    ['2026-03-02', 'Substitute holiday (Independence Movement Day)', '대체공휴일', 's'],
    ['2026-05-01', 'Labor Day', '노동절', 'h'],
    ['2026-05-05', "Children's Day", '어린이날', 'h'],
    ['2026-05-24', "Buddha's Birthday", '부처님오신날', 'h'],
    ['2026-05-25', "Substitute holiday (Buddha's Birthday)", '대체공휴일', 's'],
    ['2026-06-03', 'Local elections', '전국동시지방선거', 'e'],
    ['2026-06-06', 'Memorial Day', '현충일', 'h'],
    ['2026-07-17', 'Constitution Day', '제헌절', 'h'],
    ['2026-08-15', 'Liberation Day', '광복절', 'h'],
    ['2026-08-17', 'Substitute holiday (Liberation Day)', '대체공휴일', 's'],
    ['2026-09-24', 'Chuseok holiday', '추석 연휴', 'h'],
    ['2026-09-25', 'Chuseok', '추석', 'h'],
    ['2026-09-26', 'Chuseok holiday', '추석 연휴', 'h'],
    ['2026-10-03', 'National Foundation Day', '개천절', 'h'],
    ['2026-10-05', 'Substitute holiday (National Foundation Day)', '대체공휴일', 's'],
    ['2026-10-09', 'Hangul Day', '한글날', 'h'],
    ['2026-12-25', 'Christmas Day', '기독탄신일', 'h'],
    ['2027-01-01', "New Year's Day", '신정', 'h'],
    ['2027-02-06', 'Seollal holiday', '설날 연휴', 'h'],
    ['2027-02-07', 'Seollal', '설날', 'h'],
    ['2027-02-08', 'Seollal holiday', '설날 연휴', 'h'],
    ['2027-02-09', 'Substitute holiday (Seollal)', '대체공휴일', 's'],
    ['2027-03-01', 'Independence Movement Day', '삼일절', 'h'],
    ['2027-05-01', 'Labor Day', '노동절', 'h'],
    ['2027-05-03', 'Substitute holiday (Labor Day)', '대체공휴일', 's'],
    ['2027-05-05', "Children's Day", '어린이날', 'h'],
    ['2027-05-13', "Buddha's Birthday", '부처님오신날', 'h'],
    ['2027-06-06', 'Memorial Day', '현충일', 'h'],
    ['2027-07-17', 'Constitution Day', '제헌절', 'h'],
    ['2027-07-19', 'Substitute holiday (Constitution Day)', '대체공휴일', 's'],
    ['2027-08-15', 'Liberation Day', '광복절', 'h'],
    ['2027-08-16', 'Substitute holiday (Liberation Day)', '대체공휴일', 's'],
    ['2027-09-14', 'Chuseok holiday', '추석 연휴', 'h'],
    ['2027-09-15', 'Chuseok', '추석', 'h'],
    ['2027-09-16', 'Chuseok holiday', '추석 연휴', 'h'],
    ['2027-10-03', 'National Foundation Day', '개천절', 'h'],
    ['2027-10-04', 'Substitute holiday (National Foundation Day)', '대체공휴일', 's'],
    ['2027-10-09', 'Hangul Day', '한글날', 'h'],
    ['2027-10-11', 'Substitute holiday (Hangul Day)', '대체공휴일', 's'],
    ['2027-12-25', 'Christmas Day', '기독탄신일', 'h'],
    ['2027-12-27', 'Substitute holiday (Christmas Day)', '대체공휴일', 's'],
  ];
  const HOL = new Map(HOLIDAYS.map(([d, en, ko, k]) => [d, { date: d, en, ko, kind: k }]));
  const HOL_YEARS = Array.from(new Set(HOLIDAYS.map((h) => h[0].slice(0, 4))));

  const KINDS = [
    ['vacation', 'Vacation', '연차'],
    ['half', 'Half day', '반차'],
    ['sick', 'Sick leave', '병가'],
    ['trip', 'Business trip', '출장'],
    ['training', 'Training', '교육'],
    ['personal', 'Personal', '개인 사유'],
    ['other', 'Other', '기타'],
  ];
  const kindLabel = (k) => (KINDS.find((x) => x[0] === k) || KINDS[KINDS.length - 1])[1];
  const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const PREF = 'hhos._cal';

  // ------------------------------------------------------------- shared helpers
  const U = () => HHOS.ui;
  const dow = (s) => (U().parseDay(s).getDay() + 6) % 7; // Mon = 0
  const isWeekend = (s) => dow(s) >= 5;
  const overlaps = (a, from, to) => a.start <= to && (a.end || a.start) >= from;
  function company(from, to) { return HHOS.store.list('cal_events').filter((x) => x.start && overlaps(x, from, to)); }
  function companyClosed(d) { return company(d, d).find((x) => x.kind === 'closed') || null; }
  const KOL = () => !!(window.HHOS_I18N && window.HHOS_I18N.lang === 'ko');
  const hName = (h) => (KOL() ? h.ko : h.en);
  function holidayOn(d) { return HOL.get(d) || null; }
  function awayOn(d, personId) { return HHOS.store.list('cal_away').filter((a) => a.start && overlaps(a, d, d) && (!personId || a.person === personId)); }
  /** Working days between a and b inclusive: skips weekends, public holidays and company closed days. Half days count 0.5. */
  function workingDays(a, b, half) {
    if (!a) return 0; b = b || a; let n = 0;
    for (let d = a; d <= b; d = U().addDays(d, 1)) if (!isWeekend(d) && !HOL.has(d) && !companyClosed(d)) n++;
    return half && n ? n - 0.5 * (a === b ? 1 : 0) : n;
  }
  window.HHOS_CAL = { HOLIDAYS: HOL, holidayOn, awayOn, workingDays, companyClosed, KINDS };

  function personColor(id) {
    const ui = U();
    if (ui.personColor) return ui.personColor(id);
    const p = HHOS.person(id); return (p && p.color) || 'var(--muted)';
  }

  function css() {
    if (document.getElementById('cal-css')) return;
    const s = document.createElement('style'); s.id = 'cal-css';
    s.textContent = `
.cal-page,.cal-modal{--cal-hol:var(--cat-7,#b0476f);--cal-hol-soft:color-mix(in srgb,var(--cal-hol) 9%,var(--panel))}
.cal-page .cal-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.cal-page .cal-title{font:600 22px/1.1 var(--display);margin:0 8px 0 4px;min-width:170px;font-variant-numeric:tabular-nums}
.cal-page .cal-filters{display:flex;gap:6px;flex-wrap:wrap;margin-left:auto}
.cal-page .cal-chip{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);background:var(--panel);border-radius:999px;padding:3px 10px;font-size:13px;cursor:pointer;min-height:30px;color:var(--muted)}
.cal-page .cal-chip[aria-pressed=true]{color:var(--ink);border-color:var(--muted)}
.cal-page .cal-chip i{width:8px;height:8px;border-radius:2px;display:inline-block}
.cal-page .cal-chip[aria-pressed=false] i{opacity:.35}
.cal-page .cal-layout{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:16px;align-items:start}
.cal-page .cal-month{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);overflow:hidden}
.cal-page .cal-head{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));border-bottom:1px solid var(--line);background:var(--panel2)}
.cal-page .cal-head span{padding:6px 8px;font-size:12px;font-weight:600;color:var(--muted)}
.cal-page .cal-week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));grid-auto-rows:auto;position:relative;min-height:116px;border-bottom:1px solid var(--line)}
.cal-page .cal-week:last-child{border-bottom:0}
.cal-page .cal-bg{grid-row:1/-1;border-left:1px solid var(--line);cursor:pointer}
.cal-page .cal-bg:nth-child(1){border-left:0}
.cal-page .cal-bg:hover{background:var(--panel2)}
.cal-page .cal-bg.wkend{background:color-mix(in srgb,var(--panel2) 60%,transparent)}
.cal-page .cal-bg.hol{background:var(--cal-hol-soft)}
.cal-page .cal-bg.closed{background:repeating-linear-gradient(135deg,var(--panel2) 0 6px,transparent 6px 12px)}
.cal-page .cal-bg.out{opacity:.55}
.cal-page .cal-bg.today{box-shadow:inset 0 0 0 2px var(--accent)}
.cal-page .cal-dn{grid-row:1;padding:6px 8px 2px;font-size:13px;font-variant-numeric:tabular-nums;pointer-events:none;display:flex;gap:6px;align-items:baseline;overflow:hidden;z-index:1}
.cal-page .cal-dn b{font-weight:600}
.cal-page .cal-dn.out b{color:var(--muted);font-weight:400}
.cal-page .cal-dn.today b{background:var(--accent);color:var(--accent-ink);border-radius:4px;padding:0 5px}
.cal-page .cal-dn.hol b{color:var(--cal-hol)}
.cal-page .cal-dn small{font-size:11px;color:var(--cal-hol);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:500}
.cal-page .cal-dn small.closed{color:var(--muted)}
.cal-page .cal-away{margin:1px 4px;padding:0 6px 0 8px;font-size:12px;line-height:20px;border-radius:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;z-index:1;background:color-mix(in srgb,var(--pc) 14%,var(--panel));color:var(--ink);border-left:3px solid var(--pc);text-align:left;border-top:0;border-right:0;border-bottom:0;font-family:inherit}
.cal-page .cal-away.cont-l{border-top-left-radius:0;border-bottom-left-radius:0;margin-left:0}
.cal-page .cal-away.cont-r{border-top-right-radius:0;border-bottom-right-radius:0;margin-right:0}
.cal-page .cal-away.ev{--pc:var(--accent)}
.cal-page .cal-items{padding:2px 4px 6px;display:flex;flex-direction:column;gap:1px;z-index:1;pointer-events:none}
.cal-page .cal-it{pointer-events:auto;display:flex;gap:5px;align-items:flex-start;font-size:12px;line-height:16px;padding:1px 4px;border-radius:3px;text-decoration:none;white-space:normal;overflow:hidden;cursor:pointer;background:none;border:0;text-align:left;width:100%;color:var(--ink)}
.cal-page .cal-it:hover{background:var(--panel2)}
.cal-page .cal-it .cal-t{flex:1;min-width:0;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere}
.cal-page .cal-it .cal-mk,.cal-page .cal-it .cal-box{margin-top:4px}
.cal-page .cal-it .cal-tm{display:inline;padding:0;border:0;grid-template-columns:none;color:var(--muted);font-variant-numeric:tabular-nums;flex:none}
.cal-page .cal-it .cal-box{width:9px;height:9px;border:1.5px solid var(--muted);border-radius:2px;flex:none}
.cal-page .cal-it.over .cal-box{border-color:var(--bad)}
.cal-page .cal-it .cal-mk{width:6px;height:6px;border-radius:50%;background:var(--accent);flex:none}
.cal-page .cal-it .cal-warn{color:var(--warn);font-weight:600;flex:none}
.cal-page .cal-more{pointer-events:auto;font-size:12px;color:var(--muted);padding:0 4px;background:none;border:0;text-align:left;cursor:pointer}
.cal-page .cal-side .card{padding:14px 16px}
.cal-page .cal-side h3{margin-bottom:8px}
.cal-page .cal-li{display:flex;gap:10px;align-items:flex-start;padding:7px 0;border-top:1px solid var(--line);font-size:13px;cursor:pointer;background:none;border-left:0;border-right:0;border-bottom:0;width:100%;text-align:left}
.cal-page .cal-li:first-of-type{border-top:0}
.cal-page .cal-li .cal-d{color:var(--muted);font-variant-numeric:tabular-nums;display:block}
.cal-page .cal-li .cal-sw{width:8px;height:8px;border-radius:50%;flex:none;margin-top:6px}
.cal-page .cal-list{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius)}
.cal-page .cal-lday{display:grid;grid-template-columns:96px minmax(0,1fr);gap:12px;padding:10px 14px;border-top:1px solid var(--line)}
.cal-page .cal-lday:first-child{border-top:0}
.cal-page .cal-lday.today{background:var(--accent-soft)}
.cal-page .cal-lday .cal-ld{font-variant-numeric:tabular-nums;font-size:13px}
.cal-page .cal-lday .cal-ld b{display:block;font:600 18px/1.1 var(--display)}
.cal-page .cal-lday .cal-ld.hol b{color:var(--cal-hol)}
.cal-page .cal-lday .cal-lr{display:flex;flex-direction:column;gap:3px}
.cal-page .cal-lday .cal-away{margin:0;align-self:flex-start;max-width:100%}
.cal-page .cal-note{font-size:12px;color:var(--muted);margin-top:10px}
.cal-modal .cal-day-sec{margin-bottom:14px}
.cal-modal .cal-day-sec h3{font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.05em;margin-bottom:6px}
.cal-modal .cal-who{display:flex;gap:8px;align-items:center;padding:6px 0;border-top:1px solid var(--line)}
.cal-modal .cal-who:first-of-type{border-top:0}
.cal-modal .cal-wd{font-size:13px;color:var(--muted)}
.cal-page .cal-layout.wide{grid-template-columns:minmax(0,1fr)}
.cal-page .cal-views{margin-left:4px}
.cal-page .cal-tseg{display:inline-flex;align-items:center;gap:4px;margin-left:6px}
.cal-page .cal-tseg>.small{margin-right:2px}
.cal-page .cal-dg{cursor:grab;touch-action:pan-y;-webkit-touch-callout:none}
.cal-page .cal-bg.drop,.cal-page .cal-lday.drop{background:var(--accent-soft);box-shadow:inset 0 0 0 2px var(--accent)}
.cal-page .cal-it.hdrag-src{opacity:.35}
/* week and day: half-hour rows */
.cal-page .cal-tg{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);overflow:hidden;--gut:56px}
.cal-page .cal-tg-row{display:grid;grid-template-columns:var(--gut) repeat(var(--n),minmax(0,1fr))}
.cal-page .cal-tg-gut{border-right:1px solid var(--line);font-size:11px;color:var(--muted);font-variant-numeric:tabular-nums}
.cal-page .cal-tg-hd{border-bottom:1px solid var(--line);background:var(--panel2)}
.cal-page .cal-tg-dh{display:flex;flex-direction:column;align-items:center;gap:1px;padding:6px 4px;border:0;border-left:1px solid var(--line);background:none;cursor:pointer;font:inherit;color:var(--ink);min-width:0}
.cal-page .cal-tg-dh:nth-child(2){border-left:0}
.cal-page .cal-tg-dh:hover{background:var(--panel)}
.cal-page .cal-tg-dh span{font-size:12px;color:var(--muted);font-weight:600}
.cal-page .cal-tg-dh b{font:600 18px/1.15 var(--display);font-variant-numeric:tabular-nums;padding:0 6px;border-radius:6px}
.cal-page .cal-tg-dh.today b{background:var(--accent);color:var(--accent-ink)}
.cal-page .cal-tg-dh.hol b,.cal-page .cal-tg-dh small{color:var(--cal-hol)}
.cal-page .cal-tg-dh small{font-size:11px;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cal-page .cal-tg.one .cal-tg-dh{flex-direction:row;justify-content:flex-start;gap:8px;padding-left:12px}
.cal-page .cal-tg-all{border-bottom:1px solid var(--line-2)}
.cal-page .cal-tg-all .cal-tg-gut{display:flex;align-items:flex-start;justify-content:flex-end;padding:6px 6px 0}
.cal-page .cal-tg-ad{border-left:1px solid var(--line);padding:3px 3px 6px;display:flex;flex-direction:column;gap:2px;min-height:34px;min-width:0}
.cal-page .cal-tg-ad:nth-child(2){border-left:0}
.cal-page .cal-tg-ad.today{background:color-mix(in srgb,var(--accent-soft) 50%,transparent)}
.cal-page .cal-tg-ad.drop{background:var(--accent-soft);box-shadow:inset 0 0 0 2px var(--accent)}
.cal-page .cal-tg-ad .cal-away{margin:0;max-width:100%}
.cal-page .cal-tg-sc{overflow-y:auto;max-height:max(420px,calc(100vh - 330px));overscroll-behavior:contain}
.cal-page .cal-tg-body{position:relative}
.cal-page .cal-tg-hrs{position:relative}
.cal-page .cal-tg-hrs span{position:absolute;right:8px;transform:translateY(-50%);line-height:1}
.cal-page .cal-tg-col{position:relative;border-left:1px solid var(--line);cursor:cell;background-image:linear-gradient(to bottom,var(--line) 1px,transparent 1px),linear-gradient(to bottom,color-mix(in srgb,var(--line) 45%,transparent) 1px,transparent 1px);background-size:100% calc(var(--slot)*2),100% var(--slot);background-position:0 0,0 0}
.cal-page .cal-tg-col:nth-child(2){border-left:0}
.cal-page .cal-tg-col.wkend{background-color:color-mix(in srgb,var(--panel2) 70%,transparent)}
.cal-page .cal-tg-col.hol{background-color:var(--cal-hol-soft)}
.cal-page .cal-now{position:absolute;left:0;right:0;height:2px;background:var(--brass);z-index:3;pointer-events:none}
.cal-page .cal-now::before{content:'';position:absolute;left:-5px;top:-4px;width:10px;height:10px;border-radius:50%;background:var(--brass)}
.cal-page .cal-blk{position:absolute;z-index:2;border-radius:6px;padding:3px 6px;font-size:12px;line-height:1.3;overflow:hidden;display:flex;flex-direction:column;text-decoration:none;color:var(--ink);box-sizing:border-box;min-width:0}
.cal-page .cal-blk b{font-weight:600;display:flex;gap:5px;align-items:flex-start;overflow:hidden;overflow-wrap:anywhere}
.cal-page .cal-blk span{color:var(--muted);font-variant-numeric:tabular-nums;white-space:nowrap}
.cal-page .cal-blk.one b{white-space:nowrap;text-overflow:ellipsis;display:block}
.cal-page .cal-blk.one b .cal-box{display:inline-block;vertical-align:-1px;margin-right:5px}
.cal-page .cal-tg-ad .cal-more{text-align:left;padding:2px 4px}
.cal-page .cal-blk.short{flex-direction:row;gap:6px;align-items:center;padding-top:1px;padding-bottom:1px}
.cal-page .cal-blk.short b{white-space:nowrap;text-overflow:ellipsis;flex:0 1 auto;min-width:0}
.cal-page .cal-blk.mtg{background:var(--accent-soft);border-left:3px solid var(--accent)}
.cal-page .cal-blk.task{background:color-mix(in srgb,var(--bc,var(--accent)) 13%,var(--panel));border-left:3px solid var(--bc,var(--accent));box-shadow:0 0 0 1px color-mix(in srgb,var(--bc,var(--accent)) 22%,transparent);cursor:pointer}
.cal-page .cal-blk.task.cal-dg{cursor:grab}
.cal-page .cal-blk.task:hover{box-shadow:0 0 0 1px var(--bc,var(--accent)),var(--lift)}
.cal-page .cal-blk .cal-box{width:9px;height:9px;border:1.5px solid var(--muted);border-radius:2px;flex:none;margin-top:3px}
.cal-page .cal-blk.over .cal-box{border-color:var(--bad)}
.cal-page .cal-blk .cal-rs{position:absolute;left:0;right:0;bottom:0;height:8px;cursor:ns-resize;touch-action:none}
.cal-page .cal-blk .cal-rs::after{content:'';position:absolute;left:50%;bottom:2px;width:18px;height:3px;margin-left:-9px;border-radius:2px;background:color-mix(in srgb,var(--bc,var(--accent)) 55%,transparent);opacity:0;transition:opacity .1s}
.cal-page .cal-blk:hover .cal-rs::after{opacity:1}
.cal-page .cal-blk.cal-pv{z-index:5;background:var(--accent);border-left-color:var(--accent);color:#fff;box-shadow:var(--shadow);pointer-events:none;--bc:var(--accent)}
.cal-page .cal-blk.cal-pv span{color:rgba(255,255,255,.85)}
.cal-page .cal-blk.hdrag-src{opacity:.35}
@media(max-width:1100px){.cal-page .cal-layout{grid-template-columns:minmax(0,1fr)}}
@media(max-width:700px){.cal-page .cal-tg:not(.one) .cal-tg-ad>*{display:none}.cal-page .cal-tg:not(.one) .cal-tg-ad[data-n]::after{content:attr(data-n);align-self:center;margin-top:4px;min-width:22px;height:22px;border-radius:11px;background:var(--panel2);border:1px solid var(--line);font-size:12px;font-weight:600;display:grid;place-items:center;color:var(--ink)}.cal-page .cal-tg:not(.one) .cal-tg-ad{cursor:pointer;min-height:36px}.cal-page .cal-tg{--gut:40px}.cal-page .cal-tg-hrs span{right:4px;font-size:10px}.cal-page .cal-tg:not(.one) .cal-blk{padding:2px 3px;font-size:11px}.cal-page .cal-tg:not(.one) .cal-blk span{display:none}.cal-page .cal-tg:not(.one) .cal-tg-dh small{display:none}.cal-page .cal-tseg{margin-left:0}}
@media(max-width:700px){.cal-page .cal-filters{margin-left:0}.cal-page .cal-lday{grid-template-columns:72px minmax(0,1fr)}}
`;
    document.head.appendChild(s);
  }

  function readPref() { try { return JSON.parse(localStorage.getItem(PREF) || '{}'); } catch { return {}; } }
  function writePref(p) { try { localStorage.setItem(PREF, JSON.stringify(p)); } catch {} }

  // ------------------------------------------------------------- time off form
  function awayModal(ctx, a, defaults) {
    const { ui, store } = ctx; const e = ui.esc;
    const isNew = !a;
    a = a || Object.assign({ person: ctx.me, start: ui.today(), end: ui.today(), kind: 'vacation', half: '', note: '' }, defaults || {});
    const canEdit = isNew || a.person === ctx.me || HHOS.isAdmin();
    const body = `<div class="form">
      <div class="field"><label>Who</label><select name="person"${canEdit && HHOS.isAdmin() ? '' : ' disabled'}>${ui.personOptions(a.person)}</select></div>
      <div class="field"><label>Reason</label><select name="kind"${canEdit ? '' : ' disabled'}>${KINDS.map(([v, l, ko]) => `<option value="${v}"${a.kind === v ? ' selected' : ''}>${e(l)} · ${e(ko)}</option>`).join('')}</select></div>
      <div class="field"><label>From</label><input type="date" name="start" required value="${e(a.start)}"${canEdit ? '' : ' disabled'}></div>
      <div class="field"><label>To</label><input type="date" name="end" required value="${e(a.end || a.start)}"${canEdit ? '' : ' disabled'}></div>
      <div class="field cal-half"><label>Half day</label><select name="half"${canEdit ? '' : ' disabled'}><option value="">Full day</option><option value="am"${a.half === 'am' ? ' selected' : ''}>Morning off (오전 반차)</option><option value="pm"${a.half === 'pm' ? ' selected' : ''}>Afternoon off (오후 반차)</option></select></div>
      <div class="field"><label>Working days</label><div class="cal-wd" id="cal-wd" style="padding-top:8px"></div></div>
      <div class="field full"><label>Note for the team (optional)</label><input name="note" value="${e(a.note || '')}" placeholder="Reachable by phone, cover arranged with…"${canEdit ? '' : ' disabled'}></div>
      </div>${canEdit ? '' : '<p class="small muted" style="margin:12px 0 0">Only the person or an admin can change this.</p>'}`;
    const m = ui.modal({
      title: isNew ? 'Mark time off' : (canEdit ? 'Edit time off' : ui.personName(a.person) + ' is away'),
      body,
      saveLabel: isNew ? 'Mark as away' : 'Save',
      onSave: canEdit ? (form) => {
        const d = ui.formData(form);
        if (!HHOS.isAdmin()) d.person = a.person || ctx.me;
        if (!d.start) return false;
        if (!d.end || d.end < d.start) d.end = d.start;
        if (d.kind === 'half' && !d.half) d.half = 'am';
        if (d.half) d.end = d.start;
        const row = store.put('cal_away', Object.assign({}, a, d));
        const clash = store.list('tasks').filter((t) => t.assignee === row.person && t.status !== 'done' && t.due && t.due >= row.start && t.due <= row.end);
        ui.toast((isNew ? 'Marked as away' : 'Time off saved') + (clash.length ? ' · ' + clash.length + ' task' + (clash.length === 1 ? ' is' : 's are') + ' due in that time' : ''));
      } : null,
      onDelete: !isNew && canEdit ? () => { store.remove('cal_away', a.id); ui.toast('Time off removed'); } : null,
    });
    m.el.querySelector('.modal').classList.add('cal-modal');
    const f = m.form;
    const upd = () => {
      const s = f.start.value, en = f.end.value < s ? s : f.end.value;
      const half = f.half.value; if (half) f.end.value = s;
      f.end.disabled = !canEdit || !!half;
      const n = workingDays(s, half ? s : en, !!half);
      const notes = [];
      if (s && HOL.has(s) && s === en) notes.push('public holiday');
      f.querySelector('#cal-wd').textContent = s ? (n + ' working day' + (n === 1 ? '' : 's') + (notes.length ? ' (' + notes.join(', ') + ')' : '') + (n === 0 && !notes.length ? ' (weekend or holiday)' : '')) : '';
    };
    f.kind.addEventListener('change', () => { if (f.kind.value === 'half' && !f.half.value) f.half.value = 'am'; if (f.kind.value !== 'half' && f.half.value && f.kind.value === 'vacation') f.half.value = ''; upd(); });
    ['start', 'end', 'half'].forEach((n) => f[n].addEventListener('change', upd));
    f.start.addEventListener('change', () => { if (f.end.value < f.start.value) f.end.value = f.start.value; upd(); });
    upd();
  }

  // ------------------------------------------------------------- company day form
  function eventModal(ctx, x, defaults) {
    const { ui, store } = ctx; const e = ui.esc; const isNew = !x;
    x = x || Object.assign({ title: '', start: ui.today(), end: ui.today(), kind: 'event', note: '' }, defaults || {});
    ui.modal({
      title: isNew ? 'Add company day' : 'Edit company day', saveLabel: isNew ? 'Add' : 'Save',
      body: `<div class="form">
        <div class="field full"><label>Name</label><input name="title" required value="${e(x.title)}" placeholder="Company founding day, team workshop…"></div>
        <div class="field"><label>From</label><input type="date" name="start" required value="${e(x.start)}"></div>
        <div class="field"><label>To</label><input type="date" name="end" value="${e(x.end || x.start)}"></div>
        <div class="field full"><label>Type</label><select name="kind"><option value="event"${x.kind === 'event' ? ' selected' : ''}>Company event (everyone working)</option><option value="closed"${x.kind === 'closed' ? ' selected' : ''}>Company closed (day off for everyone)</option></select></div>
        <div class="field full"><label>Note (optional)</label><input name="note" value="${e(x.note || '')}"></div></div>`,
      onSave(form) { const d = ui.formData(form); if (!d.title || !d.start) return false; if (!d.end || d.end < d.start) d.end = d.start; store.put('cal_events', Object.assign({}, x, d)); ui.toast(isNew ? 'Added to the calendar' : 'Saved'); },
      onDelete: isNew ? null : () => { store.remove('cal_events', x.id); ui.toast('Removed'); },
    }).el.querySelector('.modal').classList.add('cal-modal');
  }

  // ------------------------------------------------------------- module
  HHOS.register({
    id: 'calendar', label: 'Calendar', group: 'You', order: 40, icon: 'calendar',
    mount(el, ctx) {
      css();
      const { ui, store } = ctx; const e = ui.esc;
      const pref = Object.assign({ hol: true, away: true, mtg: true, task: 'mine', view: '' }, readPref());
      if (!['month', 'week', 'day', 'list'].includes(pref.view)) pref.view = window.matchMedia('(max-width: 700px)').matches ? 'list' : 'month';
      // #calendar/2027-02 opens that month; #calendar/2027-02-15 opens the week or day of that date
      const pid = ctx.params.id || '';
      let anchor = /^\d{4}-\d{2}-\d{2}$/.test(pid) ? pid : /^\d{4}-\d{2}$/.test(pid) ? pid + '-01' : ui.today();
      let cur = anchor.slice(0, 8) + '01';
      if (/^\d{4}-\d{2}-\d{2}$/.test(pid) && pref.view === 'month') pref.view = 'week';
      let gridScroll = null; // keeps the week/day scroll position across redraws
      const save = () => writePref(pref);
      const hol = (d) => (pref.hol ? HOL.get(d) : null);

      function itemsFor(from, to) {
        const T = ui.today();
        const away = pref.away ? store.list('cal_away').filter((a) => a.start && overlaps(a, from, to)) : [];
        const events = company(from, to);
        const mtgs = pref.mtg ? store.list('meetings').filter((m) => m.date && m.date >= from && m.date <= to) : [];
        const tasks = pref.task === 'off' ? [] : store.list('tasks').filter((t) => t.due && t.due >= from && t.due <= to && t.status !== 'done' && (pref.task === 'all' || t.assignee === ctx.me));
        return { away, events, mtgs, tasks, T };
      }
      function dayItems(d, I) {
        const m = I.mtgs.filter((x) => x.date === d).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
        const t = I.tasks.filter((x) => x.due === d).sort((a, b) => (a.startTime || '99').localeCompare(b.startTime || '99'));
        return { m, t };
      }
      const awayLabel = (a) => ui.personName(a.person, true) + ' · ' + (a.half ? (a.half === 'am' ? 'AM off' : 'PM off') : kindLabel(a.kind));
      const itHtml = (d, I, max) => {
        const { m, t } = dayItems(d, I);
        const rows = m.map((x) => `<a class="cal-it" href="#meetings/${e(x.id)}" title="${e(x.title)}"><i class="cal-mk"></i>${x.time ? `<span class="cal-tm">${e(x.time)}</span>` : ''}<span class="cal-t">${e(x.title)}</span></a>`)
          .concat(t.map((x) => { const off = awayOn(d, x.assignee).length; return `<button type="button" class="cal-it ${d < I.T ? 'over' : ''}${ui.canEdit(x) ? ' cal-dg' : ''}" data-task="${e(x.id)}" title="${e(x.title)}${pref.task === 'all' ? ' · ' + e(ui.personName(x.assignee, true)) : ''}${off ? ' · assignee is away' : ''}"><i class="cal-box"></i>${x.startTime ? `<span class="cal-tm">${e(x.startTime)}</span>` : ''}<span class="cal-t">${pref.task === 'all' && x.assignee ? e(ui.personName(x.assignee, true)) + ': ' : ''}${e(x.title)}</span>${off ? '<b class="cal-warn" aria-label="assignee is away">!</b>' : ''}</button>`; }));
        if (max && rows.length > max) return rows.slice(0, max - 1).join('') + `<button type="button" class="cal-more" data-day="${d}">${rows.length - max + 1} more</button>`;
        return rows.join('');
      };

      function weekHtml(start, monthKey, I) {
        const days = Array.from({ length: 7 }, (_, i) => ui.addDays(start, i));
        const end = days[6];
        // Bars: company days first, then time off, packed into lanes.
        const segs = I.events.filter((x) => overlaps(x, start, end)).map((x) => ({ ev: x, s: x.start, en: x.end || x.start }))
          .concat(I.away.filter((a) => overlaps(a, start, end)).sort((a, b) => a.start.localeCompare(b.start) || (b.end || '').localeCompare(a.end || '')).map((a) => ({ a, s: a.start, en: a.end || a.start })));
        const lanes = [];
        segs.forEach((g) => {
          g.c0 = g.s < start ? 0 : days.indexOf(g.s); g.c1 = g.en > end ? 6 : days.indexOf(g.en);
          let l = lanes.findIndex((ln) => ln.every((o) => o.c1 < g.c0 || o.c0 > g.c1));
          if (l < 0) { lanes.push([]); l = lanes.length - 1; } lanes[l].push(g); g.lane = l;
        });
        const nL = lanes.length;
        const bg = days.map((d, i) => {
          const h = hol(d), cl = I.events.find((x) => x.kind === 'closed' && overlaps(x, d, d));
          const cls = [i >= 5 ? 'wkend' : '', h ? 'hol' : '', cl ? 'closed' : '', d.slice(0, 7) !== monthKey ? 'out' : '', d === I.T ? 'today' : ''].join(' ');
          return `<div class="cal-bg ${cls}" style="grid-column:${i + 1}" data-day="${d}" role="button" tabindex="-1" aria-label="${e(ui.fmtDate(d))}${h ? ', ' + e(hName(h)) : ''}"></div>`;
        }).join('');
        const dn = days.map((d, i) => {
          const h = hol(d), cl = I.events.find((x) => x.kind === 'closed' && overlaps(x, d, d));
          const cls = [h || i === 6 ? 'hol' : '', d.slice(0, 7) !== monthKey ? 'out' : '', d === I.T ? 'today' : ''].join(' ');
          const lab = h ? `<small title="${e(h.en)} · ${e(h.ko)}">${e(h.kind === 's' && !KOL() ? 'Substitute holiday' : hName(h))}</small>` : cl ? `<small class="closed">Company closed</small>` : '';
          return `<div class="cal-dn ${cls}" style="grid-column:${i + 1}"><b>${+d.slice(8)}</b>${lab}</div>`;
        }).join('');
        const bars = segs.map((g) => {
          const row = 2 + g.lane; const span = g.c1 - g.c0 + 1;
          const cont = (g.s < start ? ' cont-l' : '') + (g.en > end ? ' cont-r' : '');
          if (g.ev) return `<button type="button" class="cal-away ev${cont}" style="grid-column:${g.c0 + 1}/span ${span};grid-row:${row}" data-ev="${e(g.ev.id)}" title="${e(g.ev.title)}${g.ev.kind === 'closed' ? ' (company closed)' : ''}">${e(g.ev.title)}</button>`;
          return `<button type="button" class="cal-away${cont}" style="--pc:${e(personColor(g.a.person))};grid-column:${g.c0 + 1}/span ${span};grid-row:${row}" data-away="${e(g.a.id)}" title="${e(ui.personName(g.a.person))} · ${e(kindLabel(g.a.kind))}${g.a.note ? ' · ' + e(g.a.note) : ''}">${e(awayLabel(g.a))}</button>`;
        }).join('');
        const max = Math.max(1, 4 - Math.max(0, nL - 1));
        const items = days.map((d, i) => `<div class="cal-items" style="grid-column:${i + 1};grid-row:${2 + nL}">${itHtml(d, I, max)}</div>`).join('');
        return `<div class="cal-week" data-start="${start}" style="grid-template-rows:auto ${nL ? `repeat(${nL},auto) ` : ''}1fr">${bg}${dn}${bars}${items}</div>`;
      }

      function monthHtml() {
        const first = cur; const monthKey = first.slice(0, 7);
        const gridStart = ui.addDays(first, -dow(first));
        const last = ui.addDays(ui.addDays(first.slice(0, 8) + '28', 4).slice(0, 8) + '01', -1);
        const gridEnd = ui.addDays(last, 6 - dow(last));
        const I = itemsFor(gridStart, gridEnd);
        let w = ''; for (let d = gridStart; d <= gridEnd; d = ui.addDays(d, 7)) w += weekHtml(d, monthKey, I);
        return `<div class="cal-month"><div class="cal-head">${WD.map((x) => `<span>${x}</span>`).join('')}</div>${w}</div>`;
      }

      function listHtml() {
        const from = cur; const to = ui.addDays(ui.addDays(cur.slice(0, 8) + '28', 4).slice(0, 8) + '01', -1);
        const I = itemsFor(from, to); let out = '';
        for (let d = from; d <= to; d = ui.addDays(d, 1)) {
          const h = hol(d); const aw = I.away.filter((a) => overlaps(a, d, d)); const ev = I.events.filter((x) => overlaps(x, d, d));
          const it = itHtml(d, I, 0);
          if (!h && !aw.length && !ev.length && !it && d !== I.T) continue;
          const wd = WD[dow(d)];
          out += `<div class="cal-lday ${d === I.T ? 'today' : ''}" data-lday="${d}"><div class="cal-ld ${h || dow(d) === 6 ? 'hol' : ''}"><b>${+d.slice(8)} ${wd}</b>${h ? `<span class="small" style="color:var(--cal-hol)">${e(hName(h))}</span>` : ''}</div><div class="cal-lr">
            ${ev.map((x) => `<button type="button" class="cal-away ev" data-ev="${e(x.id)}">${e(x.title)}${x.kind === 'closed' ? ' · company closed' : ''}</button>`).join('')}
            ${aw.map((a) => `<button type="button" class="cal-away" style="--pc:${e(personColor(a.person))}" data-away="${e(a.id)}">${e(awayLabel(a))}${a.note ? ' · ' + e(a.note) : ''}</button>`).join('')}
            ${it || (h || aw.length || ev.length ? '' : '<span class="small muted">Nothing scheduled</span>')}</div></div>`;
        }
        return `<div class="cal-list">${out || '<div class="empty" style="border:0">Nothing this month.</div>'}</div>`;
      }

      // ----------------------------------------------------------- week and day: half-hour rows
      const SLOT = 24; // px per 30 minutes
      const mins = (t) => ui.toMin(t);
      /** Side-by-side columns for blocks that overlap in time. */
      function lanes(list) {
        list.sort((a, b) => a.s - b.s || b.e - a.e);
        let group = [], gEnd = -1; const out = [];
        const flush = () => { const cols = []; group.forEach((b) => { let c = cols.findIndex((end) => end <= b.s); if (c < 0) { cols.push(0); c = cols.length - 1; } cols[c] = b.e; b.col = c; }); group.forEach((b) => (b.cols = cols.length)); out.push(...group); group = []; };
        list.forEach((b) => { if (b.s >= gEnd && group.length) flush(); group.push(b); gEnd = Math.max(gEnd, b.e); });
        if (group.length) flush();
        return out;
      }
      function timeGridHtml(days) {
        const I = itemsFor(days[0], days[days.length - 1]);
        const n = days.length; const now = new Date(); const nowMin = now.getHours() * 60 + now.getMinutes();
        const head = days.map((d) => {
          const h = hol(d); const i = dow(d);
          return `<button type="button" class="cal-tg-dh${d === I.T ? ' today' : ''}${h || i === 6 ? ' hol' : ''}" data-dayview="${d}" title="${e(ui.tr('Open this day', '이 날 보기'))}"><span>${WD[i]}</span><b>${+d.slice(8)}</b>${h ? `<small>${e(h.kind === 's' && !KOL() ? 'Substitute holiday' : hName(h))}</small>` : ''}</button>`;
        }).join('');
        const allDay = days.map((d) => {
          const ev = I.events.filter((x) => overlaps(x, d, d)); const aw = I.away.filter((a) => overlaps(a, d, d));
          const mt = I.mtgs.filter((x) => x.date === d && !x.time);
          let ts = I.tasks.filter((x) => x.due === d && !x.startTime);
          // Week view keeps the all-day row short so the hours stay in view; the day view lists everything.
          const cap = n > 1 ? Math.max(0, 3 - mt.length) : Infinity; const more = ts.length > cap ? ts.length - cap + 1 : 0;
          if (more) ts = ts.slice(0, cap - 1);
          const cnt = ev.length + aw.length + mt.length + I.tasks.filter((x) => x.due === d && !x.startTime).length;
          return `<div class="cal-tg-ad${d === I.T ? ' today' : ''}" data-adday="${d}"${cnt ? ` data-n="${cnt}"` : ''}>` +
            ev.map((x) => `<button type="button" class="cal-away ev" data-ev="${e(x.id)}">${e(x.title)}</button>`).join('') +
            aw.map((a) => `<button type="button" class="cal-away" style="--pc:${e(personColor(a.person))}" data-away="${e(a.id)}">${e(awayLabel(a))}</button>`).join('') +
            mt.map((x) => `<a class="cal-it" href="#meetings/${e(x.id)}"><i class="cal-mk"></i><span class="cal-t">${e(x.title)}</span></a>`).join('') +
            ts.map((x) => `<button type="button" class="cal-it${d < I.T ? ' over' : ''}${ui.canEdit(x) ? ' cal-dg' : ''}" data-task="${e(x.id)}" title="${e(x.title)}"><i class="cal-box"></i><span class="cal-t">${pref.task === 'all' && x.assignee ? e(ui.personName(x.assignee, true)) + ': ' : ''}${e(x.title)}</span></button>`).join('') +
            (more ? `<button type="button" class="cal-more" data-dayview="${d}">${e(ui.tr(more + ' more', more + '개 더'))}</button>` : '') +
            `</div>`;
        }).join('');
        const cols = days.map((d) => {
          const blocks = [];
          I.mtgs.filter((x) => x.date === d && mins(x.time) != null).forEach((x) => { const s0 = mins(x.time); let e0 = mins(x.endTime); if (e0 == null || e0 <= s0) e0 = s0 + 60; blocks.push({ s: s0, e: Math.min(1440, e0), m: x }); });
          I.tasks.filter((x) => x.due === d && x.startTime).forEach((x) => { const tt = ui.taskTime(x); if (tt.start != null) blocks.push({ s: tt.start, e: Math.max(tt.start + 15, tt.end), t: x }); });
          const h = hol(d); const i = dow(d);
          const html = lanes(blocks).map((b) => {
            const top = (b.s / 30) * SLOT, ht = Math.max(SLOT - 2, ((b.e - b.s) / 30) * SLOT - 2);
            const pos = `top:${top}px;height:${ht}px;left:calc(${(b.col / b.cols) * 100}% + 2px);width:calc(${100 / b.cols}% - 4px)`;
            const short = b.e - b.s <= 30; const one = b.e - b.s <= 60;
            if (b.m) return `<a class="cal-blk mtg${short ? ' short' : one ? ' one' : ''}" href="#meetings/${e(b.m.id)}" style="${pos}" title="${e(b.m.title)}"><b>${e(b.m.title)}</b><span>${e(ui.fromMin(b.s))}–${e(ui.fromMin(b.e))}</span></a>`;
            const x = b.t; const can = ui.canEdit(x); const p = x.projectId ? store.get('projects', x.projectId) : null;
            const col = p && p.color ? p.color : personColor(x.assignee);
            return `<div class="cal-blk task${short ? ' short' : one ? ' one' : ''}${can ? ' cal-dg' : ''}${d < I.T ? ' over' : ''}" data-task="${e(x.id)}" style="${pos};--bc:${e(col)}" role="button" tabindex="0" title="${e(x.title)} · ${e(ui.timeRange(x))}"><b><i class="cal-box"></i>${pref.task === 'all' && x.assignee ? e(ui.personName(x.assignee, true)) + ': ' : ''}${e(x.title)}</b><span>${e(ui.timeRange(x))}</span>${can ? '<i class="cal-rs" data-rs data-nodrag aria-hidden="true"></i>' : ''}</div>`;
          }).join('');
          return `<div class="cal-tg-col${d === I.T ? ' today' : ''}${i >= 5 ? ' wkend' : ''}${h ? ' hol' : ''}" data-col="${d}">${html}${d === I.T ? `<i class="cal-now" style="top:${(nowMin / 30) * SLOT}px"></i>` : ''}</div>`;
        }).join('');
        const gut = Array.from({ length: 24 }, (_, hr) => `<span style="top:${hr * 2 * SLOT}px">${hr ? String(hr).padStart(2, '0') + ':00' : ''}</span>`).join('');
        return `<div class="cal-tg${n === 1 ? ' one' : ''}" style="--n:${n};--slot:${SLOT}px">
          <div class="cal-tg-row cal-tg-hd"><div class="cal-tg-gut"></div>${head}</div>
          <div class="cal-tg-row cal-tg-all"><div class="cal-tg-gut"><small>${e(ui.tr('All day', '종일'))}</small></div>${allDay}</div>
          <div class="cal-tg-sc"><div class="cal-tg-row cal-tg-body" style="height:${48 * SLOT}px"><div class="cal-tg-gut cal-tg-hrs">${gut}</div>${cols}</div></div>
        </div>`;
      }
      function weekDays() { const s0 = ui.addDays(anchor, -dow(anchor)); return Array.from({ length: 7 }, (_, i) => ui.addDays(s0, i)); }

      function sideHtml() {
        const T = ui.today(); const until = ui.addDays(T, 45);
        const away = store.list('cal_away').filter((a) => a.start && (a.end || a.start) >= T && a.start <= until).sort((a, b) => a.start.localeCompare(b.start));
        const nowAway = away.filter((a) => a.start <= T);
        const range = (a) => a.start === (a.end || a.start) ? ui.fmtDate(a.start) : ui.fmtDate(a.start) + ' – ' + ui.fmtDate(a.end);
        const hols = HOLIDAYS.filter((h) => h[0] >= T).slice(0, 6);
        const evs = store.list('cal_events').filter((x) => (x.end || x.start) >= T).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 5);
        return `<div class="cal-side stack">
          <div class="card"><div class="card-head"><h3>Away today</h3></div>${nowAway.length ? nowAway.map((a) => `<button type="button" class="cal-li" data-away="${e(a.id)}"><i class="cal-sw" style="background:${e(personColor(a.person))}"></i><span style="flex:1"><b>${e(ui.personName(a.person, true))}</b> · ${e(a.half ? (a.half === 'am' ? 'morning off' : 'afternoon off') : kindLabel(a.kind).toLowerCase())}<br><span class="muted">back ${e(ui.relDay(nextWorkDay(a.half ? a.start : a.end || a.start, !!a.half)).toLowerCase())}</span></span></button>`).join('') : '<p class="small muted" style="margin:0">Everyone is in.</p>'}</div>
          <div class="card"><div class="card-head"><h3>Coming up</h3></div>${away.filter((a) => a.start > T).length ? away.filter((a) => a.start > T).map((a) => `<button type="button" class="cal-li" data-away="${e(a.id)}"><i class="cal-sw" style="background:${e(personColor(a.person))}"></i><span><b>${e(ui.personName(a.person, true))}</b> · ${e(a.half ? 'half day' : kindLabel(a.kind).toLowerCase())}<span class="cal-d">${e(range(a))}</span></span></button>`).join('') : '<p class="small muted" style="margin:0">No time off booked in the next 6 weeks.</p>'}</div>
          <div class="card"><div class="card-head"><h3>Public holidays</h3></div>${hols.map(([d, en, ko]) => `<button type="button" class="cal-li" data-goto="${d}"><span>${e(en)} <span class="muted">${e(ko)}</span><span class="cal-d">${WD[dow(d)]}, ${e(ui.fmtDate(d))}</span></span></button>`).join('') || '<p class="small muted" style="margin:0">Add next year\'s holidays to modules/calendar.js.</p>'}</div>
          <div class="card"><div class="card-head"><h3>Company days</h3><button class="btn ghost" id="cal-addev">Add</button></div>${evs.length ? evs.map((x) => `<button type="button" class="cal-li" data-ev="${e(x.id)}"><span>${e(x.title)}<span class="cal-d">${e(ui.fmtDate(x.start))}${(x.end || x.start) !== x.start ? ' – ' + e(ui.fmtDate(x.end)) : ''}${x.kind === 'closed' ? ' · company closed' : ''}</span></span></button>`).join('') : '<p class="small muted" style="margin:0">Company closures and events you add appear here.</p>'}</div>
        </div>`;
      }
      function nextWorkDay(d, sameDay) {
        let x = sameDay ? d : ui.addDays(d, 1);
        for (let i = 0; i < 20 && (isWeekend(x) || HOL.has(x) || companyClosed(x)); i++) x = ui.addDays(x, 1);
        return x;
      }

      function dayModal(d) {
        const I = itemsFor(d, d); const h = HOL.get(d); const { m, t } = dayItems(d, I);
        const aw = store.list('cal_away').filter((a) => a.start && overlaps(a, d, d)); const ev = company(d, d);
        const sec = (title, html) => html ? `<div class="cal-day-sec"><h3>${title}</h3>${html}</div>` : '';
        const body = (h ? `<p style="margin:0 0 14px"><span class="pill" style="color:var(--cal-hol);border-color:currentColor;background:none">${e(h.kind === 's' ? 'Substitute holiday' : 'Public holiday')}</span> <b>${e(hName(h))}</b>${KOL() ? '' : ` <span class="muted">${e(h.ko)}</span>`}</p>` : '') +
          sec('Company', ev.map((x) => `<div class="cal-who"><a href="#" data-ev="${e(x.id)}">${e(x.title)}</a>${x.kind === 'closed' ? '<span class="pill">closed</span>' : ''}</div>`).join('')) +
          sec('Away', aw.map((a) => `<div class="cal-who">${ui.avatar(a.person)}<a href="#" data-away="${e(a.id)}">${e(ui.personName(a.person))}</a><span class="muted small">${e(a.half ? (a.half === 'am' ? 'Morning off' : 'Afternoon off') : kindLabel(a.kind))}${a.note ? ' · ' + e(a.note) : ''}</span></div>`).join('')) +
          sec('Meetings', m.map((x) => `<div class="cal-who"><span class="muted small" style="width:44px">${e(x.time || '')}</span><a href="#meetings/${e(x.id)}" data-close>${e(x.title)}</a></div>`).join('')) +
          sec('Due', t.map((x) => `<div class="cal-who">${ui.avatar(x.assignee)}<a href="#" data-task="${e(x.id)}">${e(x.title)}</a>${awayOn(d, x.assignee).length ? '<span class="pill warn">assignee away</span>' : ''}</div>`).join('')) +
          (!h && !aw.length && !ev.length && !m.length && !t.length ? '<p class="muted" style="margin:0">Nothing on this day.</p>' : '');
        const md = ui.modal({
          title: WD[dow(d)] + ', ' + ui.fmtDate(d),
          body,
          footer: `<button type="button" class="btn primary" data-mark>Mark time off</button><button type="button" class="btn" data-addev>Add company day</button>`,
        });
        md.el.querySelector('.modal').classList.add('cal-modal');
        const close = () => md.close();
        md.el.querySelector('[data-mark]').onclick = () => { close(); awayModal(ctx, null, { start: d, end: d }); };
        md.el.querySelector('[data-addev]').onclick = () => { close(); eventModal(ctx, null, { start: d, end: d }); };
        md.el.querySelectorAll('[data-away]').forEach((b) => (b.onclick = (ev2) => { ev2.preventDefault(); close(); awayModal(ctx, store.get('cal_away', b.dataset.away)); }));
        md.el.querySelectorAll('[data-ev]').forEach((b) => (b.onclick = (ev2) => { ev2.preventDefault(); close(); eventModal(ctx, store.get('cal_events', b.dataset.ev)); }));
        md.el.querySelectorAll('[data-task]').forEach((b) => (b.onclick = (ev2) => { ev2.preventDefault(); close(); ui.taskModal(store.get('tasks', b.dataset.task)); }));
        md.el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
      }

      function title() {
        const y = +cur.slice(0, 4), mo = +cur.slice(5, 7) - 1;
        if (pref.view === 'week') {
          const ds = weekDays(); const a0 = ui.parseDay(ds[0]), a1 = ui.parseDay(ds[6]);
          return KOL() ? `${a0.getFullYear()}년 ${a0.getMonth() + 1}월 ${a0.getDate()}일 – ${a1.getMonth() + 1}월 ${a1.getDate()}일`
            : `${MONTHS[a0.getMonth()].slice(0, 3)} ${a0.getDate()} – ${a0.getMonth() === a1.getMonth() ? '' : MONTHS[a1.getMonth()].slice(0, 3) + ' '}${a1.getDate()}, ${a1.getFullYear()}`;
        }
        if (pref.view === 'day') { const d = ui.parseDay(anchor); return KOL() ? `${d.getMonth() + 1}월 ${d.getDate()}일 ${'월화수목금토일'[dow(anchor)]}요일` : `${WD[dow(anchor)]}, ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}, ${d.getFullYear()}`; }
        return `${MONTHS[mo]} ${y}`;
      }
      const unit = () => (pref.view === 'week' ? ui.tr('week', '주') : pref.view === 'day' ? ui.tr('day', '날') : ui.tr('month', '달'));
      function draw() {
        const keep = el.querySelector('.cal-tg-sc'); if (keep) gridScroll = keep.scrollTop;
        const y = +cur.slice(0, 4);
        const noHol = !HOL_YEARS.includes(String(y));
        const chip = (k, label, on, sw) => `<button type="button" class="cal-chip" data-f="${k}" aria-pressed="${on}"><i style="background:${sw}"></i>${label}</button>`;
        const timed = pref.view === 'week' || pref.view === 'day';
        const views = [['month', ui.tr('Month', '월')], ['week', ui.tr('Week', '주')], ['day', ui.tr('Day', '일')], ['list', ui.tr('List', '목록')]];
        const taskSeg = [['mine', ui.tr('Mine', '내 작업')], ['all', ui.tr('Everyone', '전체')], ['off', ui.tr('None', '끄기')]];
        el.innerHTML = `<div class="cal-page">
          <div class="page-head"><div><h1>Calendar</h1></div>
            <button class="btn" id="cal-mark">${ui.icon('plus', 16)} Mark time off</button><button class="btn primary" id="cal-nt">${ui.icon('plus', 16)} ${e(ui.tr('New task', '새 작업'))}</button></div>
          <div class="cal-bar">
            <button class="btn icon" id="cal-prev" aria-label="${e(ui.tr('Previous ' + unit(), '이전 ' + unit()))}">‹</button>
            <button class="btn icon" id="cal-next" aria-label="${e(ui.tr('Next ' + unit(), '다음 ' + unit()))}">›</button>
            <h2 class="cal-title">${e(title())}</h2>
            <button class="btn sm" id="cal-today">Today</button>
            <div class="seg cal-views" role="group" aria-label="${e(ui.tr('View', '보기'))}">${views.map(([v, l]) => `<button type="button" class="${pref.view === v ? 'on' : ''}" data-view="${v}" aria-pressed="${pref.view === v}">${e(l)}</button>`).join('')}</div>
            <div class="cal-filters">
              ${chip('hol', 'Holidays', pref.hol, 'var(--cal-hol)')}
              ${chip('away', 'Time off', pref.away, 'var(--muted)')}
              ${chip('mtg', 'Meetings', pref.mtg, 'var(--accent)')}
              <span class="cal-tseg" role="group" aria-label="${e(ui.tr('Tasks', '작업'))}"><span class="small muted">${e(ui.tr('Tasks', '작업'))}</span>${taskSeg.map(([v, l]) => `<button type="button" class="cal-chip" data-tk="${v}" aria-pressed="${pref.task === v}">${e(l)}</button>`).join('')}</span>
            </div>
          </div>
          <div class="cal-layout${timed ? ' wide' : ''}"><div>${pref.view === 'list' ? listHtml() : pref.view === 'week' ? timeGridHtml(weekDays()) : pref.view === 'day' ? timeGridHtml([anchor]) : monthHtml()}
            <p class="cal-note">${noHol ? `<b style="color:var(--warn)">${e(KOL() ? `${y}년 공휴일이 아직 캘린더에 없습니다.` : `Public holidays for ${y} are not in the calendar yet.`)}</b> ` : ''}${e(timed
              ? ui.tr('Drag a task to change its day and time. Drag its bottom edge to change how long it takes. Drop it on the all-day row to remove the time. Click an empty half hour to add a task there.', '작업을 끌어 날짜와 시간을 바꾸세요. 아래쪽 가장자리를 끌면 소요 시간이 바뀝니다. 종일 줄에 놓으면 시간이 지워집니다. 빈 30분 칸을 누르면 그 시간에 작업을 추가합니다.')
              : KOL() ? `작업을 다른 날로 끌어 옮기면 시간은 그대로 유지됩니다. ${HOL_YEARS.join('년, ')}년 공휴일(음력 명절과 대체공휴일 포함)이 들어 있습니다. 날짜를 누르면 자세히 볼 수 있습니다.` : `Drag a task to another day to move it; its time stays the same. Korean public holidays, including lunar dates and substitute holidays, are built in for ${HOL_YEARS.join(' and ')}. Click a day to see it in full.`)}</p></div>
            ${timed ? '' : sideHtml()}</div></div>`;
        bind();
        const sc = el.querySelector('.cal-tg-sc');
        if (sc) {
          if (gridScroll != null) sc.scrollTop = gridScroll;
          else {
            const first = Array.from(sc.querySelectorAll('.cal-blk')).reduce((m, b) => Math.min(m, b.offsetTop), Infinity);
            let top = Math.min(7 * 2 * SLOT, first);
            const nowEl = sc.querySelector('.cal-now'); if (nowEl && nowEl.offsetTop > top + sc.clientHeight - 2 * SLOT) top = nowEl.offsetTop - 4 * SLOT;
            sc.scrollTop = Math.max(0, top - 8);
          }
        }
      }
      const setHash = () => history.replaceState(null, '', '#calendar/' + (pref.view === 'month' || pref.view === 'list' ? cur.slice(0, 7) : anchor));
      function shift(n) {
        if (pref.view === 'week' || pref.view === 'day') { anchor = ui.addDays(anchor, n * (pref.view === 'week' ? 7 : 1)); cur = anchor.slice(0, 8) + '01'; }
        else { const d = ui.parseDay(cur); d.setMonth(d.getMonth() + n); cur = ui.ymd(d).slice(0, 8) + '01'; anchor = anchor.slice(0, 7) === cur.slice(0, 7) ? anchor : cur; }
        setHash(); draw();
      }
      function bind() {
        el.querySelector('#cal-prev').onclick = () => shift(-1);
        el.querySelector('#cal-next').onclick = () => shift(1);
        el.querySelector('#cal-today').onclick = () => { anchor = ui.today(); cur = anchor.slice(0, 8) + '01'; gridScroll = null; history.replaceState(null, '', '#calendar'); draw(); };
        el.querySelector('#cal-mark').onclick = () => awayModal(ctx);
        el.querySelector('#cal-nt').onclick = () => ui.taskEdit(null, { due: pref.view === 'day' ? anchor : ui.today() });
        const addev = el.querySelector('#cal-addev'); if (addev) addev.onclick = () => eventModal(ctx);
        el.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => { pref.view = b.dataset.view; gridScroll = null; save(); setHash(); draw(); }));
        el.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { pref[b.dataset.f] = !pref[b.dataset.f]; save(); draw(); }));
        el.querySelectorAll('[data-tk]').forEach((b) => (b.onclick = () => { pref.task = b.dataset.tk; save(); draw(); }));
        el.querySelectorAll('.cal-bg[data-day], .cal-more[data-day]').forEach((b) => (b.onclick = () => dayModal(b.dataset.day)));
        el.querySelectorAll('[data-dayview]').forEach((b) => (b.onclick = () => { anchor = b.dataset.dayview; cur = anchor.slice(0, 8) + '01'; pref.view = 'day'; save(); setHash(); draw(); }));
        el.querySelectorAll('[data-away]').forEach((b) => (b.onclick = () => awayModal(ctx, store.get('cal_away', b.dataset.away))));
        el.querySelectorAll('[data-ev]').forEach((b) => (b.onclick = () => eventModal(ctx, store.get('cal_events', b.dataset.ev))));
        el.querySelectorAll('[data-task]').forEach((b) => {
          b.onclick = (ev) => { if (ev.target.closest('[data-rs]')) return; ui.taskModal(store.get('tasks', b.dataset.task)); };
          b.onkeydown = (ev) => { if (ev.key === 'Enter' && b.tagName !== 'BUTTON') ui.taskModal(store.get('tasks', b.dataset.task)); };
        });
        el.querySelectorAll('[data-goto]').forEach((b) => (b.onclick = () => { cur = b.dataset.goto.slice(0, 8) + '01'; anchor = b.dataset.goto; setHash(); draw(); }));
        el.querySelectorAll('.cal-tg:not(.one) .cal-tg-ad').forEach((c) => (c.onclick = (ev) => { if (ev.target !== c || !window.matchMedia('(max-width: 700px)').matches) return; anchor = c.dataset.adday; cur = anchor.slice(0, 8) + '01'; pref.view = 'day'; save(); setHash(); draw(); }));
        el.querySelectorAll('.cal-tg-col').forEach((c) => (c.onclick = (ev) => {
          if (ev.target !== c) return;
          const r = c.getBoundingClientRect(); const m = Math.max(0, Math.min(1410, Math.floor((ev.clientY - r.top) / SLOT) * 30));
          ui.taskEdit(null, { due: c.dataset.col, startTime: ui.fromMin(m), endTime: ui.fromMin(m + 60), duration: 60 });
        }));
        if (window.HHOS_DRAG) dragBind();
      }

      // ----------------------------------------------------------- drag to reschedule
      function dragBind() {
        const D = window.HHOS_DRAG;
        const mark = (sel, cls, on) => el.querySelectorAll(sel).forEach((x) => x.classList.toggle(cls, x === on));
        const taskOf = (node) => store.get('tasks', node.dataset.task);
        // Month: drop on any day of the grid. List: drop on a listed day.
        const dayAt = (x, y) => {
          const hit = document.elementFromPoint(x, y); if (!hit) return null;
          const ld = hit.closest('[data-lday]'); if (ld) return { day: ld.dataset.lday, node: ld };
          const wk = hit.closest('.cal-week'); if (!wk) return null;
          const r = wk.getBoundingClientRect(); const i = Math.max(0, Math.min(6, Math.floor(((x - r.left) / r.width) * 7)));
          const day = ui.addDays(wk.dataset.start, i);
          return { day, node: wk.querySelector(`.cal-bg[data-day="${day}"]`) };
        };
        el.querySelectorAll('.cal-month .cal-dg, .cal-list .cal-dg').forEach((n) => D.make(n, {
          onMove(info) { const t = dayAt(info.x, info.y); info.data.t = t; mark('.cal-bg, .cal-lday', 'drop', t && t.node); },
          onDrop(info) { const t = info.data.t; if (t) ui.reschedule(n.dataset.task, { due: t.day }); },
          onEnd() { mark('.cal-bg, .cal-lday', 'drop', null); },
        }));
        const sc = el.querySelector('.cal-tg-sc'); if (!sc) return;
        // Week and day: a preview block follows the pointer, snapped to the half hour.
        let pv = null;
        const preview = (col, s0, dur, text) => {
          if (!pv) { pv = document.createElement('div'); pv.className = 'cal-blk task cal-pv'; }
          if (pv.parentNode !== col) col.appendChild(pv);
          pv.style.cssText = `top:${(s0 / 30) * SLOT}px;height:${Math.max(SLOT - 2, (dur / 30) * SLOT - 2)}px;left:2px;width:calc(100% - 4px)`;
          pv.innerHTML = `<b>${e(text)}</b><span>${e(ui.fromMin(s0))}–${e(ui.fromMin(Math.min(1439, s0 + dur)))}</span>`;
        };
        const clearPv = () => { if (pv) pv.remove(); pv = null; mark('.cal-tg-ad', 'drop', null); };
        const at = (x, y, grabY) => {
          const hit = document.elementFromPoint(x, y); if (!hit) return null;
          const ad = hit.closest('[data-adday]'); if (ad) return { allDay: true, day: ad.dataset.adday, node: ad };
          const cols = Array.from(el.querySelectorAll('.cal-tg-col')); const sr = sc.getBoundingClientRect();
          if (y < sr.top || y > sr.bottom) return null;
          const col = cols.find((c) => { const r = c.getBoundingClientRect(); return x >= r.left && x < r.right; }); if (!col) return null;
          const r = col.getBoundingClientRect();
          return { col, day: col.dataset.col, min: Math.round((y - grabY - r.top) / SLOT) * 30 };
        };
        el.querySelectorAll('.cal-tg .cal-dg').forEach((n) => D.make(n, {
          ghost: !n.classList.contains('cal-blk'),
          onStart(info) { const t = taskOf(n); if (!t) return false; const tt = ui.taskTime(t); info.data = { t, dur: tt.start != null ? tt.end - tt.start : tt.dur || 60, grab: n.classList.contains('cal-blk') ? info.grabY : SLOT / 2 }; },
          onMove(info) {
            const d = info.data; const p = at(info.x, info.y, d.grab); d.p = p;
            if (info.ghost) info.ghost.style.visibility = p && !p.allDay ? 'hidden' : '';
            if (!p) { clearPv(); return; }
            if (p.allDay) { if (pv) pv.remove(); pv = null; mark('.cal-tg-ad', 'drop', p.node); return; }
            mark('.cal-tg-ad', 'drop', null);
            p.min = Math.max(0, Math.min(1440 - Math.max(30, Math.min(d.dur, 1440)), p.min));
            preview(p.col, p.min, d.dur, d.t.title);
          },
          onDrop(info) {
            const d = info.data, p = d.p; if (!p) return;
            if (p.allDay) ui.reschedule(d.t.id, { due: p.day, startTime: '', duration: d.dur });
            else { const end = Math.min(1439, p.min + d.dur); ui.reschedule(d.t.id, { due: p.day, startTime: ui.fromMin(p.min), endTime: ui.fromMin(end), duration: end - p.min }); }
          },
          onEnd: clearPv,
        }));
        // Resize: drag the bottom edge of a task to change its end time.
        el.querySelectorAll('.cal-blk [data-rs]').forEach((h) => {
          const blk = h.closest('.cal-blk');
          D.make(h, {
            ghost: false,
            onStart(info) { const t = taskOf(blk); if (!t) return false; const tt = ui.taskTime(t); if (tt.start == null) return false; info.data = { t, s0: tt.start, col: blk.parentNode }; blk.classList.add('hdrag-src'); },
            onMove(info) {
              const d = info.data; const r = d.col.getBoundingClientRect();
              let end = Math.round((info.y - r.top) / SLOT) * 30; end = Math.max(d.s0 + 30, Math.min(1440, end)); d.end = end;
              preview(d.col, d.s0, end - d.s0, d.t.title);
            },
            onDrop(info) { const d = info.data; if (!d.end) return; const end = Math.min(1439, d.end); ui.reschedule(d.t.id, { endTime: ui.fromMin(end), duration: end - d.s0 }); },
            onEnd() { blk.classList.remove('hdrag-src'); clearPv(); },
          });
        });
      }
      return ui.live(el, ['cal_away', 'cal_events', 'meetings', 'tasks', 'people'], draw);
    },
    sample({ today, addDays }) {
      const d = (n) => addDays(today(), n);
      return {
        cal_away: [
          { id: 'aw1', person: 'gscho', kind: 'vacation', start: d(9), end: d(13), half: '', note: 'Reachable by phone for urgent approvals' },
          { id: 'aw2', person: 'jwsong', kind: 'trip', start: d(2), end: d(3), half: '', note: 'Busan clinic visits' },
          { id: 'aw3', person: 'jack', kind: 'half', start: d(1), end: d(1), half: 'pm', note: '' },
        ],
        cal_events: [
          { id: 'ce1', title: 'Year-end team dinner', kind: 'event', start: d(16), end: d(16), note: '' },
        ],
      };
    },
  });
})();
