/**
 * Huguenot OS · Google Calendar sync. Runs inside the company Google account (huguenothealthcare@gmail.com),
 * in the same Apps Script project as notes-intake.gs, and uses its Script properties (INTAKE_URL, INTAKE_SECRET).
 *
 * Every 5 minutes it asks the OS what should be on Google Calendar and makes two calendars match:
 *   "Huguenot OS"               meetings, company days, time off. Shared (view only) with members who ask for it.
 *   "Huguenot OS · 개인 알림"    private reminders; each one invites only its owner.
 * Meetings invite each attendee who turned on "Invite me to my meetings" in the OS, so they get Google's own
 * pop-up and phone notification. The OS is the source: edit a meeting in the OS, not in Google, or the next
 * run puts it back. Only events this script made are ever changed or removed.
 *
 * Setup (docs/calendar-setup.md): add this file and the new appsscript.json, deploy the calendar-sync function,
 * then run setupCalendar() once and allow access. Optional Script property CALENDAR_URL overrides the address
 * (default: INTAKE_URL with notes-intake replaced by calendar-sync).
 */
var CAL_TAG = 'hhos';

function calUrl_() {
  return prop_('CALENDAR_URL') || prop_('INTAKE_URL').replace(/notes-intake\/?$/, 'calendar-sync');
}
function calCall_(body) {
  var res = UrlFetchApp.fetch(calUrl_(), {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-intake-secret': prop_('INTAKE_SECRET') }, payload: JSON.stringify(body),
  });
  var code = res.getResponseCode();
  if (code >= 300) throw new Error('OS answered ' + code + ': ' + res.getContentText().slice(0, 200));
  return JSON.parse(res.getContentText() || '{}');
}

/** Run once by hand: makes the two calendars, starts the 5-minute trigger and syncs. */
function setupCalendar() {
  if (!prop_('INTAKE_URL') || !prop_('INTAKE_SECRET')) throw new Error('Set INTAKE_URL and INTAKE_SECRET in Project Settings > Script properties first.');
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'syncCalendar') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('syncCalendar').timeBased().everyMinutes(5).create();
  syncCalendar();
  Logger.log('Ready. Google Calendar syncs every 5 minutes. Turn it on in the OS: Settings > Google Calendar.');
}

/** Stops the sync. Events already on Google Calendar stay; delete the two calendars in Google to remove them. */
function stopCalendar() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'syncCalendar') ScriptApp.deleteTrigger(t); });
  Logger.log('Calendar sync stopped.');
}

function calendarId_(prop, name, tz) {
  var id = prop_(prop);
  if (id) { try { Calendar.Calendars.get(id); return id; } catch (e) { /* deleted in Google: make it again */ } }
  var made = Calendar.Calendars.insert({ summary: name, timeZone: tz, description: 'Kept up to date by the Huguenot OS. Change things in the OS, not here.' });
  PropertiesService.getScriptProperties().setProperty(prop, made.id);
  return made.id;
}

function syncCalendar() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return; // the last run is still going
  var rep = { created: 0, updated: 0, removed: 0, unchanged: 0, shared: [], calendars: {}, errors: [] };
  try {
    var plan = calCall_({ type: 'pull' });
    if (!plan.on) { calCall_({ type: 'report', report: rep }); return; }
    var ids = { company: calendarId_('COMPANY_CAL_ID', plan.names.company, plan.tz), personal: calendarId_('PERSONAL_CAL_ID', plan.names.personal, plan.tz) };
    rep.calendars = ids;
    var timeMin = new Date(plan.from + 'T00:00:00+09:00').toISOString(), timeMax = new Date(plan.to + 'T23:59:59+09:00').toISOString();
    Object.keys(ids).forEach(function (cal) {
      var have = existing_(ids[cal], timeMin, timeMax);
      plan.items.filter(function (it) { return it.cal === cal; }).forEach(function (it) {
        try { apply_(ids[cal], it, have[it.key], plan.tz, rep); } catch (e) { rep.errors.push(it.key + ': ' + (e && e.message || e)); }
        delete have[it.key];
      });
      Object.keys(have).forEach(function (k) {
        var ev = have[k];
        try { Calendar.Events.remove(ids[cal], ev.id, { sendUpdates: (ev.attendees || []).length ? 'all' : 'none' }); rep.removed++; }
        catch (e) { rep.errors.push('remove ' + k + ': ' + (e && e.message || e)); }
      });
    });
    share_(ids.company, plan.share || [], rep);
  } catch (e) {
    rep.errors.push(String(e && e.message || e));
    console.error(e);
  } finally {
    try { calCall_({ type: 'report', report: rep }); } catch (e) { console.error(e); }
    lock.releaseLock();
  }
  Logger.log(JSON.stringify(rep));
}

/** Events this script made in the window, by OS key. A duplicate key (two runs racing) is removed. */
function existing_(calId, timeMin, timeMax) {
  var out = {}, token;
  do {
    var page = Calendar.Events.list(calId, { privateExtendedProperty: CAL_TAG + '=1', timeMin: timeMin, timeMax: timeMax, maxResults: 2500, pageToken: token, showDeleted: false });
    (page.items || []).forEach(function (ev) {
      var p = (ev.extendedProperties && ev.extendedProperties.private) || {};
      if (!p.key) return;
      if (out[p.key]) { try { Calendar.Events.remove(calId, ev.id, { sendUpdates: 'none' }); } catch (e) {} return; }
      out[p.key] = ev;
    });
    token = page.nextPageToken;
  } while (token);
  return out;
}

function resource_(it, tz) {
  var r = {
    summary: it.summary, description: it.description || '', location: it.location || '',
    start: it.start ? { dateTime: it.start, timeZone: tz } : { date: it.startDate },
    end: it.end ? { dateTime: it.end, timeZone: tz } : { date: it.endDate },
    attendees: (it.guests || []).map(function (g) { return { email: g }; }),
    transparency: it.start || it.busy ? 'opaque' : 'transparent',
    visibility: it.private ? 'private' : 'default',
    guestsCanModify: false, guestsCanInviteOthers: false,
    reminders: it.popup === undefined || it.popup === null ? { useDefault: false, overrides: [] } : { useDefault: false, overrides: [{ method: 'popup', minutes: it.popup }] },
    extendedProperties: { private: {} },
  };
  r.extendedProperties.private[CAL_TAG] = '1';
  r.extendedProperties.private.key = it.key;
  r.extendedProperties.private.hash = it.hash;
  // Guests get an email only when the time or the guest list changes, not for every small edit.
  r.extendedProperties.private.when = [it.start || it.startDate, it.end || it.endDate, (it.guests || []).join(',')].join('|');
  return r;
}

function apply_(calId, it, ev, tz, rep) {
  var r = resource_(it, tz);
  var guests = (it.guests || []).length > 0;
  if (!ev) {
    Calendar.Events.insert(r, calId, { sendUpdates: guests ? 'all' : 'none' });
    rep.created++; return;
  }
  var p = (ev.extendedProperties && ev.extendedProperties.private) || {};
  if (p.hash === it.hash && ev.status !== 'cancelled') { rep.unchanged++; return; }
  var timeOrGuests = p.when !== r.extendedProperties.private.when;
  var hadGuests = (ev.attendees || []).length > 0;
  // Keep each guest's yes/no answer when the guest list is unchanged.
  if (ev.attendees) r.attendees = r.attendees.map(function (a) {
    var old = ev.attendees.filter(function (x) { return String(x.email).toLowerCase() === a.email; })[0];
    return old ? { email: a.email, responseStatus: old.responseStatus } : a;
  });
  Calendar.Events.update(r, calId, ev.id, { sendUpdates: timeOrGuests && (guests || hadGuests) ? 'all' : 'none' });
  rep.updated++;
}

/** The company calendar is shared read-only with the members who asked for it. Only shares this script made are
    ever taken back, so a share Jack added by hand in Google stays. */
function share_(calId, want, rep) {
  var mine = []; try { mine = JSON.parse(prop_('SHARED_BY_OS', '[]')); } catch (e) {}
  var acl = Calendar.Acl.list(calId).items || [];
  var have = {};
  acl.forEach(function (a) { if (a.scope && a.scope.type === 'user') have[String(a.scope.value).toLowerCase()] = a; });
  var now = [];
  want.forEach(function (em) {
    em = String(em).toLowerCase();
    if (have[em]) { rep.shared.push(em); if (mine.indexOf(em) >= 0) now.push(em); return; }
    try { Calendar.Acl.insert({ role: 'reader', scope: { type: 'user', value: em } }, calId, { sendNotifications: true }); rep.shared.push(em); now.push(em); }
    catch (e) { rep.errors.push('share ' + em + ': ' + (e && e.message || e)); }
  });
  mine.forEach(function (em) {
    if (want.indexOf(em) >= 0 || !have[em] || have[em].role !== 'reader') return;
    try { Calendar.Acl.remove(calId, have[em].id); } catch (e) { rep.errors.push('unshare ' + em + ': ' + (e && e.message || e)); now.push(em); }
  });
  PropertiesService.getScriptProperties().setProperty('SHARED_BY_OS', JSON.stringify(now));
}
