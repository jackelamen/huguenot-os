/* Huguenot OS · Google Calendar card in Settings.
   The sync itself runs in the company Google account (tools/apps-script/calendar-sync.gs) and asks the
   calendar-sync function what to show (supabase/functions/_shared/gcal.js). This card holds the switches:
     gcal_prefs/<person>    each person's own: invites (meetings I attend), reminders (my reminders), tasks (my tasks with a start time), share (company calendar)
     ai_settings/calendar   admins: on/off, what goes on the company calendar, language
     ai_settings/calsync    written by the server after each run: when, counts, errors, calendar ids
   One way: the OS is the source. Setup steps: docs/calendar-setup.md. */
(function () {
  'use strict';
  const H = () => window.HHOS;
  const tr = (en, ko) => H().ui.tr(en, ko);
  const e = (s) => H().ui.esc(s);
  const DEF = { enabled: false, meetings: true, events: true, away: true, reminders: true, tasks: true, lang: 'ko' };

  function css() {
    if (document.getElementById('gc-css')) return;
    const s = document.createElement('style'); s.id = 'gc-css';
    s.textContent = `
.gc-sec{margin-top:14px;padding-top:14px;border-top:1px solid var(--line)}
.gc-sec h3{margin:0 0 4px;font-size:14px}
.gc-sw{display:flex;align-items:flex-start;gap:12px;padding:9px 0;cursor:pointer}
.gc-sw input[type=checkbox]{width:18px;height:18px;margin-top:2px;flex:none}
.gc-sw b{display:block;font-size:14px;font-weight:600;color:var(--ink)}
.gc-sw span{font-size:12.5px;color:var(--muted)}
.gc-sw.off{opacity:.55;cursor:default}
.gc-state{display:flex;align-items:baseline;gap:8px;font-size:13px}
.gc-state .dot{position:relative;top:-1px}
.gc-state>span:last-child{min-width:0}
.gc-state .dot{width:8px;height:8px;border-radius:50%;background:var(--muted);flex:none}
.gc-state .dot.ok{background:var(--ok)}.gc-state .dot.bad{background:var(--bad)}
.gc-err{margin:8px 0 0;padding:8px 10px;border-radius:8px;background:var(--warn-soft);font-size:12.5px;overflow-wrap:anywhere}
.gc-addr{max-width:340px}
`;
    document.head.appendChild(s);
  }

  const settings = () => Object.assign({}, DEF, H().store.get('ai_settings', 'calendar') || {});
  const status = () => H().store.get('ai_settings', 'calsync') || null;
  const prefs = (me) => H().store.get('gcal_prefs', me) || { id: me, person: me, invites: false, reminders: false, tasks: false, share: false, email: '' };

  function stateLine(st, sy) {
    const ui = H().ui;
    if (H().store.mode !== 'supabase') return `<span class="dot"></span><span>${e(tr('Works on the shared site only. Switches here are a preview.', '공유 사이트에서만 동작합니다. 여기의 설정은 미리보기입니다.'))}</span>`;
    if (!sy) return `<span class="dot"></span><span>${e(tr('Not connected yet. An admin runs the one-time Google setup.', '아직 연결되지 않았습니다. 관리자가 한 번만 Google 설정을 하면 됩니다.'))}</span>`;
    const stale = Date.now() - Date.parse(sy.at || 0) > 20 * 60e3;
    if (!st.enabled) return `<span class="dot"></span><span>${e(tr('Connected, switched off.', '연결됨, 꺼져 있음.'))} <span class="muted">${e(tr('Last check', '마지막 확인'))} ${e(ui.timeAgo(sy.at))}</span></span>`;
    const n = (sy.created || 0) + (sy.updated || 0) + (sy.unchanged || 0);
    return `<span class="dot ${stale || (sy.errors || []).length ? 'bad' : 'ok'}"></span><span><b>${e(stale ? tr('Sync stopped', '동기화 멈춤') : tr('Syncing every 5 minutes', '5분마다 동기화 중'))}</b> <span class="muted">${e(tr('Last run', '마지막 실행'))} ${e(ui.timeAgo(sy.at))} · ${e(tr(n + ' events on Google Calendar', 'Google 캘린더 일정 ' + n + '개'))}</span></span>`;
  }

  /** opts.part: 'me' (Personal: my switches), 'company' (Company admin: sync switches), or both when left out. */
  function mountSettings(el, opts) {
    if (!el) return; css();
    const part = (opts && opts.part) || 'both';
    const { ui, store } = H();
    const me = H().me();
    const admin = H().isAdmin();
    const viewer = H().account && H().account.role === 'viewer';
    const draw = () => {
      const st = settings(); const sy = status(); const p = prefs(me);
      const calId = sy && sy.calendars && sy.calendars.company;
      const sw = (k, on, en, ko, den, dko, can) => `<label class="gc-sw${can ? '' : ' off'}" data-no-i18n><input type="checkbox" ${k} ${on ? 'checked' : ''} ${can ? '' : 'disabled'}><span><b>${e(tr(en, ko))}</b><span>${e(tr(den, dko))}</span></span></label>`;
      const mine = !viewer && st.enabled;
      const showMe = part !== 'company'; const showCo = part !== 'me';
      el.innerHTML = `<div class="card" id="gcal"><div class="card-head"><h2 data-no-i18n>${e(showCo && !showMe ? tr('Company Google Calendar', '회사 Google 캘린더') : tr('Google Calendar', 'Google 캘린더'))}</h2>${calId ? `<a class="btn sm" target="_blank" rel="noopener" href="https://calendar.google.com/calendar/u/0/r?cid=${encodeURIComponent(calId)}">${e(tr('Open in Google', 'Google에서 열기'))}</a>` : ''}</div>
        <div class="gc-state">${stateLine(st, sy)}</div>
        ${showCo && sy && (sy.errors || []).length ? `<div class="gc-err" data-no-i18n>${sy.errors.slice(0, 3).map(e).join('<br>')}</div>` : ''}
        ${showMe ? `        <div class="gc-sec"><h3>${e(tr('For me', '나에게'))}</h3>
          ${st.enabled ? '' : `<p class="small muted" style="margin:0 0 4px">${e(admin ? tr('Turn the sync on first in Company admin, Calendar sync.', '먼저 회사 관리 > 캘린더 동기화에서 동기화를 켜세요.') : tr('An admin turns the sync on first.', '먼저 관리자가 동기화를 켜야 합니다.'))}${admin && part === 'me' ? ` <a href="#settings/sync">${e(tr('Open Calendar sync', '캘린더 동기화 열기'))}</a>` : ''}</p>`}
          ${sw('data-gp="invites"', p.invites, 'Invite me to my meetings', '내 회의에 초대받기', 'Meetings you attend arrive as Google invites, with a pop-up 10 minutes before on your phone and computer.', '참석하는 회의가 Google 초대로 와서, 휴대폰과 컴퓨터에서 10분 전에 알림이 뜹니다.', mine)}
          ${sw('data-gp="reminders"', p.reminders, 'Send my reminders', '내 알림 보내기', 'Reminders you set (also through your assistant) appear in your Google Calendar at their time. Only you see them.', '설정한 알림(비서로 만든 것 포함)이 그 시각에 내 Google 캘린더에 나타납니다. 나만 볼 수 있습니다.', mine)}
          ${sw('data-gp="tasks"', p.tasks, 'Send my scheduled tasks', '내 시간 지정 작업 보내기', 'Your tasks that have a start time appear in your Google Calendar at that time, with a pop-up 10 minutes before. Only you see them.', '시작 시간이 있는 내 작업이 그 시각에 내 Google 캘린더에 나타나고 10분 전에 알림이 뜹니다. 나만 볼 수 있습니다.', mine)}
          ${sw('data-gp="share"', p.share, 'Show the company calendar', '회사 캘린더 보기', 'Adds the Huguenot OS calendar to your Google Calendar: all meetings, company days and who is away.', 'Huguenot OS 캘린더를 내 Google 캘린더에 추가합니다: 모든 회의, 회사 일정, 부재자.', mine)}
          ${mine && p.invites && p.share ? `<div class="gc-err" data-no-i18n>${e(tr('Both are on, so meetings you attend show twice in Google Calendar. Keep "Invite me to my meetings" (with alerts) and turn off "Show the company calendar", or the other way round.', '둘 다 켜져 있어 내가 참석하는 회의가 Google 캘린더에 두 번 보입니다. "내 회의에 초대받기"(알림 포함)만 켜고 "회사 캘린더 보기"를 끄거나, 반대로 하세요.'))}</div>` : ''}
          ${H().account ? `<div class="small muted" style="margin-top:4px">${e(tr('Sent to', '받는 주소'))} <b data-no-i18n style="color:var(--ink)">${e(p.email || H().account.email)}</b><span id="gc-other"></span></div>` : ''}
        </div>` : ''}
        ${showCo ? `<div class="gc-sec"><h3>${e(tr('For the company', '회사 전체'))}</h3>${admin ? '' : `<p class="small muted" style="margin:0 0 4px">${e(tr('Admins change these.', '관리자가 변경합니다.'))}</p>`}
          ${sw('data-gs="enabled"', st.enabled, 'Sync with Google Calendar', 'Google 캘린더와 동기화', 'Copies OS dates to the company Google account every 5 minutes. Change things in the OS; Google only shows them.', 'OS의 일정을 5분마다 회사 Google 계정으로 복사합니다. 변경은 OS에서 하고, Google은 보여주기만 합니다.', admin)}
          ${sw('data-gs="meetings"', st.meetings, 'Meetings', '회의', 'With time, place, agenda and a link back to the meeting.', '시간, 장소, 안건, 회의로 돌아가는 링크 포함.', admin && st.enabled)}
          ${sw('data-gs="events"', st.events, 'Company days', '회사 일정', 'Company events and closed days.', '회사 행사와 휴무일.', admin && st.enabled)}
          ${sw('data-gs="away"', st.away, 'Time off', '부재', 'Who is away, as all-day entries. The note is included; nothing else.', '누가 부재인지 종일 일정으로. 메모만 포함합니다.', admin && st.enabled)}
          ${sw('data-gs="reminders"', st.reminders, 'Personal reminders', '개인 알림', 'Only for people who turn on Send my reminders, on a private calendar.', '내 알림 보내기를 켠 사람만, 비공개 캘린더로.', admin && st.enabled)}
          ${sw('data-gs="tasks"', st.tasks, 'Scheduled tasks', '시간 지정 작업', 'Tasks with a start time, only for people who turn on Send my scheduled tasks, on the same private calendar.', '시작 시간이 있는 작업. 내 시간 지정 작업 보내기를 켠 사람만, 같은 비공개 캘린더로.', admin && st.enabled)}
          <div class="row" style="margin-top:6px"><label class="small muted" for="gc-lang">${e(tr('Event titles in', '일정 제목 언어'))}</label><select id="gc-lang" data-no-i18n style="width:auto" ${admin && st.enabled ? '' : 'disabled'}><option value="ko"${st.lang !== 'en' ? ' selected' : ''}>한국어</option><option value="en"${st.lang === 'en' ? ' selected' : ''}>English</option></select></div>
        </div>` : ''}</div>`;
      el.querySelectorAll('[data-gp]').forEach((i) => (i.onchange = () => {
        const row = Object.assign({}, prefs(me), { id: me, person: me, email: p.email || (H().account || {}).email || '' });
        row[i.dataset.gp] = i.checked;
        store.put('gcal_prefs', row);
        ui.toast(i.checked ? tr('On. Google Calendar updates within 5 minutes.', '켰습니다. 5분 안에 Google 캘린더에 반영됩니다.') : tr('Off. It leaves Google Calendar within 5 minutes.', '껐습니다. 5분 안에 Google 캘린더에서 빠집니다.'));
      }));
      el.querySelectorAll('[data-gs]').forEach((i) => (i.onchange = () => {
        const row = Object.assign({}, settings(), { id: 'calendar' }); row[i.dataset.gs] = i.checked;
        store.put('ai_settings', row); draw();
      }));
      const lang = el.querySelector('#gc-lang'); if (lang) lang.onchange = () => { store.put('ai_settings', Object.assign({}, settings(), { id: 'calendar', lang: lang.value })); };
      drawAddress(p);
    };
    // A person with more than one sign-in address picks where Google invites go. The server accepts only their own addresses.
    async function drawAddress(p) {
      const box = el.querySelector('#gc-other'); const acct = H().account; if (!box || !acct || !H().members) return;
      let list; try { list = await H().members.list(); } catch { return; }
      const mineAll = list.filter((m) => m.person_id === acct.person_id && m.active).map((m) => m.email);
      if (mineAll.length < 2) return;
      const cur = mineAll.includes(p.email) ? p.email : acct.email;
      const host = box.parentElement;
      host.innerHTML = `<label for="gc-addr">${e(tr('Sent to', '받는 주소'))}</label> <select id="gc-addr" class="gc-addr" data-no-i18n>${mineAll.map((m) => `<option${m === cur ? ' selected' : ''}>${e(m)}</option>`).join('')}</select>`;
      host.querySelector('#gc-addr').onchange = (ev) => { store.put('gcal_prefs', Object.assign({}, prefs(acct.person_id), { id: acct.person_id, person: acct.person_id, email: ev.target.value })); ui.toast(tr('Saved', '저장했습니다')); };
    }
    draw();
    const offs = [];
    const redraw = () => { if (!document.body.contains(el) || !el.querySelector('#gcal')) { offs.forEach((f) => f()); return; } if (!el.contains(document.activeElement) || document.activeElement.type === 'checkbox') draw(); };
    ['ai_settings', 'gcal_prefs'].forEach((c) => offs.push(store.on(c, redraw)));
  }

  window.HHOS_GCAL = { mountSettings, settings, status };
})();
