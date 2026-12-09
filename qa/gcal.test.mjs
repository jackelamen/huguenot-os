// Tests for the Google Calendar plan (supabase/functions/_shared/gcal.js). Run: node qa/gcal.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as G from '../supabase/functions/_shared/gcal.js';

const members = [
  { email: 'jack@x.com', person_id: 'jack', active: true },
  { email: 'gs@x.com', person_id: 'gscho', active: true },
  { email: 'gs2@x.com', person_id: 'gscho', active: true },
  { email: 'old@x.com', person_id: 'sklee', active: false },
];
const prefs = [
  { id: 'jack', person: 'jack', invites: true, reminders: true, share: true },
  { id: 'gscho', person: 'gscho', invites: true, share: false, email: 'gs2@x.com' },
  { id: 'sklee', person: 'sklee', invites: true },                      // inactive member: nothing
  { id: 'jwsong', person: 'gscho', invites: true, email: 'evil@x.com' }, // forged: id and person differ
];
const rows = {
  people: [{ id: 'jack', name: 'Jack' }, { id: 'gscho', name: 'Gwangsu Cho', ko: '조광수' }],
  gcal_prefs: prefs,
  meetings: [
    { id: 'm1', title: 'Weekly', date: '2026-12-10', time: '10:00', attendees: ['jack', 'gscho', 'jwsong'], agenda: 'Sales' },
    { id: 'm2', title: 'All day', date: '2026-12-11', attendees: ['jack'] },
    { id: 'm3', title: 'Old', date: '2025-01-01', time: '10:00' },
    { id: 'm4', title: 'Late', date: '2026-12-10', time: '23:30', endTime: '23:00' },
  ],
  cal_events: [{ id: 'e1', title: 'Workshop', start: '2026-12-24', end: '2026-12-25', kind: 'closed' }],
  cal_away: [{ id: 'a1', person: 'gscho', kind: 'vacation', half: 'am', start: '2026-12-15', end: '2026-12-16' }],
  reminders: [
    { id: 'r1', person: 'jack', text: 'Call clinic', date: '2026-12-09', time: '15:00', status: 'open' },
    { id: 'r2', person: 'jack', text: 'Done', date: '2026-12-09', time: '15:00', status: 'done' },
    { id: 'r3', person: 'gscho', text: 'Not opted in', date: '2026-12-09', time: '15:00', status: 'open' },
  ],
  tasks: [{ id: 't1', title: 'Pay rent', assignee: 'jack', due: '2026-12-12', reminder: true, status: 'todo' }],
};
const run = (settings) => G.plan({ rows, members, settings, today: '2026-12-09' });
const by = (p, k) => p.items.find((i) => i.key === k);

test('off by default: nothing to sync', () => {
  const p = run(null);
  assert.equal(p.on, false); assert.equal(p.items.length, 0);
});

test('meetings: timed, all-day, past window skipped, bad end time falls back to an hour', () => {
  const p = run({ enabled: true });
  const m1 = by(p, 'm_m1');
  assert.equal(m1.start, '2026-12-10T10:00:00'); assert.equal(m1.end, '2026-12-10T11:00:00');
  assert.deepEqual(m1.guests, ['gs2@x.com', 'jack@x.com']); // jwsong has no prefs, gscho picked their second address
  assert.match(m1.description, /meetings\/m1/); assert.equal(m1.popup, 10);
  const m2 = by(p, 'm_m2'); assert.equal(m2.startDate, '2026-12-11'); assert.equal(m2.endDate, '2026-12-12');
  assert.equal(by(p, 'm_m3'), undefined);
  assert.equal(by(p, 'm_m4').end, '2026-12-11T00:30:00');
});

test('company days, time off and Korean titles', () => {
  const p = run({ enabled: true });
  const e1 = by(p, 'e_e1'); assert.equal(e1.endDate, '2026-12-26'); assert.match(e1.summary, /^휴무: /); assert.equal(e1.busy, true);
  const a1 = by(p, 'a_a1'); assert.equal(a1.summary, '조광수 · 반차 (오전)'); assert.equal(a1.endDate, '2026-12-16');
  assert.equal(run({ enabled: true, lang: 'en' }).items.find((i) => i.key === 'a_a1').summary, 'Gwangsu Cho · Half day (morning)');
});

test('reminders: only open ones of people who opted in, private, invite only the owner', () => {
  const p = run({ enabled: true });
  const r1 = by(p, 'r_r1');
  assert.equal(r1.cal, 'personal'); assert.equal(r1.private, true); assert.deepEqual(r1.guests, ['jack@x.com']);
  assert.equal(r1.start, '2026-12-09T15:00:00'); assert.equal(r1.end, '2026-12-09T15:15:00'); assert.equal(r1.popup, 0);
  assert.equal(by(p, 'r_r2'), undefined); assert.equal(by(p, 'r_r3'), undefined);
  assert.equal(by(p, 't_t1').startDate, '2026-12-12');
  assert.equal(run({ enabled: true, reminders: false }).items.filter((i) => i.cal === 'personal').length, 0);
});

test('forged or inactive prefs never add an address; sharing lists only opted-in members', () => {
  const p = run({ enabled: true });
  const all = p.items.flatMap((i) => i.guests);
  assert.ok(!all.includes('evil@x.com')); assert.ok(!all.includes('old@x.com'));
  assert.deepEqual(p.share, ['jack@x.com']);
  const c = G.contactsOf([{ id: 'jack', person: 'jack', invites: true, email: 'someone@else.com' }], members);
  assert.equal(c.jack.email, 'jack@x.com');
});

test('switches drop whole kinds; hashes are stable and change with content', () => {
  const p = run({ enabled: true, meetings: false, away: false, events: false });
  assert.ok(p.items.every((i) => i.cal === 'personal'));
  const a = by(run({ enabled: true }), 'm_m1').hash, b = by(run({ enabled: true }), 'm_m1').hash;
  assert.equal(a, b);
  rows.meetings[0].title = 'Weekly (moved)';
  assert.notEqual(by(run({ enabled: true }), 'm_m1').hash, a);
});

test('report is cleaned and capped', () => {
  const r = G.cleanReport({ created: '3', errors: Array(40).fill('x'.repeat(500)), calendars: { company: 'c@group' } }, 'now');
  assert.equal(r.created, 3); assert.equal(r.errors.length, 20); assert.equal(r.errors[0].length, 300); assert.equal(r.calendars.company, 'c@group');
});

test('scheduled tasks go to the assignee who opted in, timed, private', () => {
  const r = {
    people: [], meetings: [], cal_events: [], cal_away: [], reminders: [],
    gcal_prefs: [{ id: 'jack', person: 'jack', tasks: true }, { id: 'gscho', person: 'gscho', invites: true }],
    tasks: [
      { id: 'k1', title: 'Call bank', assignee: 'jack', due: '2026-12-10', startTime: '14:00', endTime: '15:30', status: 'todo' },
      { id: 'k2', title: 'Dur only', assignee: 'jack', due: '2026-12-10', startTime: '23:30', duration: 120, status: 'todo' },
      { id: 'k3', title: 'No time', assignee: 'jack', due: '2026-12-10', status: 'todo' },
      { id: 'k4', title: 'Done', assignee: 'jack', due: '2026-12-10', startTime: '09:00', status: 'done' },
      { id: 'k5', title: 'Not opted in', assignee: 'gscho', due: '2026-12-10', startTime: '09:00', status: 'todo' },
    ],
  };
  const out = G.plan({ rows: r, members, settings: { enabled: true, lang: 'en' }, today: '2026-12-09' });
  const ks = out.items.filter((i) => i.key.startsWith('k_'));
  assert.deepEqual(ks.map((i) => i.key), ['k_k1', 'k_k2']);
  assert.equal(ks[0].start, '2026-12-10T14:00:00'); assert.equal(ks[0].end, '2026-12-10T15:30:00');
  assert.equal(ks[0].cal, 'personal'); assert.deepEqual(ks[0].guests, ['jack@x.com']); assert.equal(ks[0].private, true);
  assert.equal(ks[1].end, '2026-12-11T00:00:00'); // clipped at midnight
  const off = G.plan({ rows: r, members, settings: { enabled: true, tasks: false }, today: '2026-12-09' });
  assert.equal(off.items.filter((i) => i.key.startsWith('k_')).length, 0);
});
