/* Huguenot OS · Calendar: Korean public holidays, who is away, company days, meetings and task due dates.
   Collections:
     cal_away   { person, start, end, kind, half: ''|'am'|'pm', note }   time off and out-of-office, visible to everyone
     cal_events { title, start, end, kind: 'closed'|'event', note }      company days off and company-wide events
   Reads: meetings (date, time), tasks (due, assignee, status).
   window.HHOS_CAL exposes holidayOn(date), awayOn(date), workingDays(a, b) for other modules. */
(function () {
  'use strict';

  // ------------------------------------------------------------- Korean public holidays
  // Source: Korea Astronomy and Space Science Institute special-day data (특일정보), checked 7 Dec 2026,
  // plus the 28 Apr 2026 cabinet decision that made Labour Day (5/1) and Constitution Day (7/17)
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
    ['2026-05-01', 'Labour Day', '노동절', 'h'],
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
    ['2027-05-01', 'Labour Day', '노동절', 'h'],
    ['2027-05-03', 'Substitute holiday (Labour Day)', '대체공휴일', 's'],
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
@media(max-width:1100px){.cal-page .cal-layout{grid-template-columns:minmax(0,1fr)}}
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
      if (!pref.view) pref.view = window.matchMedia('(max-width: 700px)').matches ? 'list' : 'month';
      // #calendar/2027-02 opens that month
      let cur = /^\d{4}-\d{2}$/.test(ctx.params.id || '') ? ctx.params.id + '-01' : ui.today().slice(0, 8) + '01';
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
        const t = I.tasks.filter((x) => x.due === d);
        return { m, t };
      }
      const awayLabel = (a) => ui.personName(a.person, true) + ' · ' + (a.half ? (a.half === 'am' ? 'AM off' : 'PM off') : kindLabel(a.kind));
      const itHtml = (d, I, max) => {
        const { m, t } = dayItems(d, I);
        const rows = m.map((x) => `<a class="cal-it" href="#meetings/${e(x.id)}" title="${e(x.title)}"><i class="cal-mk"></i>${x.time ? `<span class="cal-tm">${e(x.time)}</span>` : ''}<span class="cal-t">${e(x.title)}</span></a>`)
          .concat(t.map((x) => { const off = awayOn(d, x.assignee).length; return `<button type="button" class="cal-it ${d < I.T ? 'over' : ''}" data-task="${e(x.id)}" title="${e(x.title)}${pref.task === 'all' ? ' · ' + e(ui.personName(x.assignee, true)) : ''}${off ? ' · assignee is away' : ''}"><i class="cal-box"></i><span class="cal-t">${pref.task === 'all' && x.assignee ? e(ui.personName(x.assignee, true)) + ': ' : ''}${e(x.title)}</span>${off ? '<b class="cal-warn" aria-label="assignee is away">!</b>' : ''}</button>`; }));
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
        return `<div class="cal-week" style="grid-template-rows:auto ${nL ? `repeat(${nL},auto) ` : ''}1fr">${bg}${dn}${bars}${items}</div>`;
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
          out += `<div class="cal-lday ${d === I.T ? 'today' : ''}"><div class="cal-ld ${h || dow(d) === 6 ? 'hol' : ''}"><b>${+d.slice(8)} ${wd}</b>${h ? `<span class="small" style="color:var(--cal-hol)">${e(hName(h))}</span>` : ''}</div><div class="cal-lr">
            ${ev.map((x) => `<button type="button" class="cal-away ev" data-ev="${e(x.id)}">${e(x.title)}${x.kind === 'closed' ? ' · company closed' : ''}</button>`).join('')}
            ${aw.map((a) => `<button type="button" class="cal-away" style="--pc:${e(personColor(a.person))}" data-away="${e(a.id)}">${e(awayLabel(a))}${a.note ? ' · ' + e(a.note) : ''}</button>`).join('')}
            ${it || (h || aw.length || ev.length ? '' : '<span class="small muted">Nothing scheduled</span>')}</div></div>`;
        }
        return `<div class="cal-list">${out || '<div class="empty" style="border:0">Nothing this month.</div>'}</div>`;
      }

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

      function draw() {
        const y = +cur.slice(0, 4), mo = +cur.slice(5, 7) - 1;
        const noHol = !HOL_YEARS.includes(String(y));
        const chip = (k, label, on, sw) => `<button type="button" class="cal-chip" data-f="${k}" aria-pressed="${on}"><i style="background:${sw}"></i>${label}</button>`;
        el.innerHTML = `<div class="cal-page">
          <div class="page-head"><div><h1>Calendar</h1></div>
            <button class="btn primary" id="cal-mark">${ui.icon('plus', 16)} Mark time off</button></div>
          <div class="cal-bar">
            <button class="btn icon" id="cal-prev" aria-label="Previous month">‹</button>
            <button class="btn icon" id="cal-next" aria-label="Next month">›</button>
            <h2 class="cal-title">${MONTHS[mo]} ${y}</h2>
            <button class="btn sm" id="cal-today">Today</button>
            <div class="tabs" style="margin:0 0 0 8px;border:0" role="tablist"><button class="${pref.view === 'month' ? 'on' : ''}" data-view="month">Month</button><button class="${pref.view === 'list' ? 'on' : ''}" data-view="list">List</button></div>
            <div class="cal-filters">
              ${chip('hol', 'Holidays', pref.hol, 'var(--cal-hol)')}
              ${chip('away', 'Time off', pref.away, 'var(--muted)')}
              ${chip('mtg', 'Meetings', pref.mtg, 'var(--accent)')}
              <select id="cal-task" style="width:auto;min-height:30px;font-size:13px;padding:2px 8px;border-radius:999px" aria-label="Task due dates"><option value="mine"${pref.task === 'mine' ? ' selected' : ''}>My due dates</option><option value="all"${pref.task === 'all' ? ' selected' : ''}>Everyone's due dates</option><option value="off"${pref.task === 'off' ? ' selected' : ''}>No due dates</option></select>
            </div>
          </div>
          <div class="cal-layout"><div>${pref.view === 'list' ? listHtml() : monthHtml()}
            <p class="cal-note">${noHol ? `<b style="color:var(--warn)">${e(KOL() ? `${y}년 공휴일이 아직 캘린더에 없습니다.` : `Public holidays for ${y} are not in the calendar yet.`)}</b> ` : ''}${e(KOL() ? `${HOL_YEARS.join('년, ')}년 공휴일(음력 명절과 대체공휴일 포함)이 들어 있습니다. 누가 부재 중인지 모두 볼 수 있습니다. 날짜를 누르면 자세히 볼 수 있습니다.` : `Korean public holidays, including lunar dates and substitute holidays, are built in for ${HOL_YEARS.join(' and ')}. Everyone can see who is away. Click a day to see it in full.`)}</p></div>
            ${sideHtml()}</div></div>`;
        bind();
      }
      function shift(n) { const d = ui.parseDay(cur); d.setMonth(d.getMonth() + n); cur = ui.ymd(d).slice(0, 8) + '01'; history.replaceState(null, '', '#calendar/' + cur.slice(0, 7)); draw(); }
      function bind() {
        el.querySelector('#cal-prev').onclick = () => shift(-1);
        el.querySelector('#cal-next').onclick = () => shift(1);
        el.querySelector('#cal-today').onclick = () => { cur = ui.today().slice(0, 8) + '01'; history.replaceState(null, '', '#calendar'); draw(); };
        el.querySelector('#cal-mark').onclick = () => awayModal(ctx);
        const addev = el.querySelector('#cal-addev'); if (addev) addev.onclick = () => eventModal(ctx);
        el.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => { pref.view = b.dataset.view; save(); draw(); }));
        el.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { pref[b.dataset.f] = !pref[b.dataset.f]; save(); draw(); }));
        el.querySelector('#cal-task').onchange = (ev) => { pref.task = ev.target.value; save(); draw(); };
        el.querySelectorAll('.cal-bg[data-day], .cal-more[data-day]').forEach((b) => (b.onclick = () => dayModal(b.dataset.day)));
        el.querySelectorAll('[data-away]').forEach((b) => (b.onclick = () => awayModal(ctx, store.get('cal_away', b.dataset.away))));
        el.querySelectorAll('[data-ev]').forEach((b) => (b.onclick = () => eventModal(ctx, store.get('cal_events', b.dataset.ev))));
        el.querySelectorAll('[data-task]').forEach((b) => (b.onclick = () => ui.taskModal(store.get('tasks', b.dataset.task))));
        el.querySelectorAll('[data-goto]').forEach((b) => (b.onclick = () => { cur = b.dataset.goto.slice(0, 8) + '01'; history.replaceState(null, '', '#calendar/' + cur.slice(0, 7)); draw(); }));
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
