// Tests for OS Insights and the morning briefing (supabase/functions/_shared/insights.js and insights_run.ts).
// Run: node qa/insights.test.mjs   No model or database is called (both are fakes).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import * as I from '../supabase/functions/_shared/insights.js';
import { runBriefs, runScan } from '../supabase/functions/_shared/insights_run.ts';

const NOW = new Date('2026-12-09T01:00:00Z'); // Wednesday 10:00 KST
const T = '2026-12-09';
const people = [{ id: 'gscho', name: 'Gwangsu Cho', ko: '조광수' }, { id: 'jwsong', name: 'Jungwoo Song', ko: '송정우' }, { id: 'jack', name: 'Jack' }, { id: 'cspark', name: 'Changsoo Park', ko: '박창수' }];
function data() {
  return {
    people,
    tasks: [
      { id: 't1', title: 'Late task', assignee: 'jack', status: 'todo', due: '2026-12-01', priority: 'high' },
      { id: 't2', title: 'Due today', assignee: 'jack', status: 'todo', due: T },
      { id: 't3', title: 'Done long ago', assignee: 'jack', status: 'done', due: '2026-11-01' },
      { id: 't4', title: 'Please take this', assignee: '', proposedAssignee: 'gscho', proposedBy: 'jack', proposedAt: '2026-12-03T01:00:00Z', status: 'todo' },
      { id: 't5', title: 'Fresh request', assignee: '', proposedAssignee: 'gscho', proposedBy: 'jack', proposedAt: '2026-12-08T01:00:00Z', status: 'todo' },
      ...Array.from({ length: 12 }, (_, i) => ({ id: 'w' + i, title: 'Work ' + i, assignee: 'cspark', status: 'todo', projectId: 'p1', updatedAt: '2026-11-01T00:00:00Z' })),
      { id: 'j1', title: 'Jw thing', assignee: 'jwsong', status: 'todo', due: T },
    ],
    meetings: [
      { id: 'm1', title: 'Old meeting no notes', date: '2026-12-07', time: '10:00', owner: 'jack', notes: '' },
      { id: 'm2', title: 'Meeting with notes', date: '2026-12-07', owner: 'jack', notes: 'A long enough set of notes to count as real notes here.' },
      { id: 'm3', title: 'Clinic visit', date: T, time: '14:00', owner: 'jack', accountId: 'a1', attendees: ['jack'] },
      { id: 'm0', title: 'Last visit', date: '2026-11-20', owner: 'jack', accountId: 'a1', notes: 'Visited the director and talked about the price list.', actions: [{ text: 'Send price list', done: false }, { text: 'Done thing', done: true }] },
      { id: 'm4', title: 'Jw meeting', date: T, owner: 'jwsong', attendees: ['jwsong'] },
    ],
    crm_accounts: [
      { id: 'a1', name: '여의도 의원', pipeline: 'sales', stage: 'negotiating', owner: 'gscho', nextAction: 'Send terms', nextDue: '2026-12-05', createdAt: '2026-12-01T00:00:00Z' },
      { id: 'a2', name: '선릉 의원', pipeline: 'sales', stage: 'contacted', owner: 'gscho', createdAt: '2026-09-01T00:00:00Z' },
      { id: 'a3', name: '거래 의원', pipeline: 'sales', stage: 'trading', owner: 'gscho', createdAt: '2026-08-01T00:00:00Z' },
      { id: 'a4', name: 'Lost one', pipeline: 'sales', stage: 'lost', owner: 'gscho', createdAt: '2026-01-01T00:00:00Z' },
    ],
    crm_activities: [{ id: 'c1', accountId: 'a3', date: '2026-10-01', type: 'visit', text: 'Visited' }, { id: 'c2', accountId: 'a1', date: '2026-12-02', type: 'call', text: 'Called the director about delivery' }],
    inv_invoices: [
      { id: 'i1', dir: 'ar', accountId: 'a3', number: 'S-1', issueDate: '2026-10-01', dueDate: '2026-11-30', total: 1100000, paid: 0, createdBy: 'gscho' },
      { id: 'i2', dir: 'ap', party: 'Pharma', number: 'P-1', issueDate: '2026-12-01', dueDate: '2026-12-10', total: 500000, paid: 0, createdBy: 'gscho' },
      { id: 'i3', dir: 'ap', party: 'Pharma', number: 'P-1', issueDate: '2026-12-01', dueDate: '2026-12-10', total: 500000, paid: 0, createdBy: 'jack', createdAt: '2026-12-02T00:00:00Z' },
      { id: 'i4', dir: 'ar', accountId: 'a1', number: 'S-2', issueDate: '2026-12-01', dueDate: '2026-12-30', total: 300000, paid: 300000 },
    ],
    inv_settings: [], goals: [{ id: 'g1', title: 'Behind goal', period: '2026-Q4', krs: [{ start: 0, target: 10, current: 1 }] }],
    projects: [{ id: 'p1', name: 'Quiet project', status: 'active', owner: 'jack', updatedAt: '2026-11-01T00:00:00Z' }],
    activity: [], cal_away: [{ id: 'aw', person: 'jwsong', start: T, end: T, kind: 'vacation', half: '' }], cal_events: [], ai_suggestions: [{ id: 's1', to: 'jack', status: 'pending' }],
  };
}
const rules = (found) => found.map((f) => f.rule + ':' + f.record.id).sort();

test('holiday list matches modules/calendar.js', () => {
  const cal = readFileSync(new URL('../modules/calendar.js', import.meta.url), 'utf8');
  const days = [...cal.matchAll(/\['(\d{4}-\d{2}-\d{2})'/g)].map((m) => m[1]);
  assert.deepEqual([...I.HOLIDAYS].sort(), [...new Set(days)].sort());
});

test('working days skip weekends, holidays and closed days', () => {
  assert.equal(I.isWorkingDay('2026-12-25'), false);
  assert.equal(I.isWorkingDay('2026-12-26'), false);
  assert.equal(I.isWorkingDay('2026-12-24'), true);
  assert.equal(I.isWorkingDay('2026-12-24', [{ kind: 'closed', start: '2026-12-24' }]), false);
  assert.equal(I.workingDaysAfter('2026-12-24', '2026-12-28'), 1);
});

test('scan finds each rule once and only where it applies', () => {
  const found = I.scan(data(), { now: NOW, admins: ['jack'] });
  assert.deepEqual(rules(found), [
    'ap_due:i2', 'ap_due:i3', 'ar_due:i1', 'away_cover:jwsong', 'crm_next_action:a1', 'crm_next_action:a2', 'crm_quiet:a3', 'crm_stuck:a2',
    'goal_behind:g1', 'inv_duplicate:i3', 'meeting_no_notes:m1', 'project_stale:p1', 'request_waiting:t4', 'task_overdue:t1', 'workload:cspark',
  ]);
  const dup = found.find((f) => f.rule === 'inv_duplicate');
  assert.deepEqual(dup.to.sort(), ['gscho', 'jack']);
  const ap = found.find((f) => f.id === 'ins_ap_due_i2');
  assert.equal(ap.level, 'warning');
  assert.ok(found[0].score >= found[found.length - 1].score);
  assert.match(found.find((f) => f.rule === 'workload').title, /Changsoo has 12/);
  assert.match(found.find((f) => f.rule === 'away_cover').titleKo, /송정우/);
  // no em dashes in any text
  found.forEach((f) => ['title', 'titleKo', 'detail', 'detailKo'].forEach((k) => assert.ok(!String(f[k]).includes('—'), f[k])));
});

test('payables become critical on the due date; rules can be switched off and tuned', () => {
  const d = data(); const at = new Date('2026-12-10T01:00:00Z');
  assert.equal(I.scan(d, { now: at }).find((f) => f.id === 'ins_ap_due_i2').level, 'critical');
  const cfg = I.configOf({ rules: { ap_due: { on: false }, crm_quiet: { days: 90 } } });
  const found = I.scan(d, { now: NOW, config: cfg });
  assert.ok(!found.some((f) => f.rule === 'ap_due'));
  assert.ok(!found.some((f) => f.rule === 'crm_quiet'));
});

test('reconcile opens, updates only on change, resolves and reopens', () => {
  const found = I.scan(data(), { now: NOW });
  const first = I.reconcile([], found, NOW);
  assert.equal(first.length, found.length);
  assert.ok(first.every((r) => r.status === 'open' && r.createdBy === 'system'));
  assert.equal(I.reconcile(first, found, new Date(NOW.getTime() + 15 * 60e3)).length, 0, 'nothing changed, nothing written');
  const d = data(); d.tasks[0].status = 'done';
  const later = new Date(NOW.getTime() + 30 * 60e3);
  const second = I.reconcile(first, I.scan(d, { now: later }), later);
  const gone = second.find((r) => r.id === 'ins_task_overdue_t1');
  assert.equal(gone.status, 'resolved');
  const rows = first.map((r) => (r.id === gone.id ? Object.assign({}, gone, { snoozed: { jack: '2026-12-20' } }) : r));
  const back = I.reconcile(rows, found, later).find((r) => r.id === gone.id);
  assert.equal(back.status, 'open'); assert.deepEqual(back.snoozed, {}); assert.equal(back.reopened, 1);
});

test('snoozed and dismissed insights are hidden from that person only', () => {
  const row = { status: 'open', to: ['jack', 'gscho'], snoozed: { jack: '2026-12-10' }, dismissed: { gscho: 'x' } };
  assert.equal(I.visibleTo(row, 'jack', T), false);
  assert.equal(I.visibleTo(row, 'jack', '2026-12-10'), true);
  assert.equal(I.visibleTo(row, 'gscho', T), false);
  assert.equal(I.visibleTo(row, 'cspark', T), false);
});

test('briefing facts cover today, waiting and watch, with meeting prep', () => {
  const d = data(); const ins = I.reconcile([], I.scan(d, { now: NOW, admins: ['jack'] }), NOW);
  const f = I.briefFacts('jack', d, { now: NOW, isAdmin: true, insights: ins });
  const refs = f.facts.map((x) => x.ref);
  assert.ok(refs.includes('mtg:m3') && refs.includes('task:t2') && refs.includes('sug:jack') && refs.includes('ins:ins_task_overdue_t1'));
  assert.ok(!refs.includes('ins:ins_goal_behind_g1'), 'weekly insights only on Mondays');
  const prep = f.facts.find((x) => x.ref === 'mtg:m3').prep;
  assert.match(prep, /Send terms/); assert.match(prep, /Send price list/); assert.doesNotMatch(prep, /Done thing/);
  assert.ok(f.company.some((c) => c.ref === 'co:cash'));
  assert.ok(f.company.some((c) => c.ref === 'co:away' && /Jungwoo/.test(c.en)));
  const plain = I.plainBrief(f);
  assert.ok(plain.items.length <= I.BRIEF_MAX);
  assert.ok(plain.items.filter((i) => i.section === 'watch').length <= I.WATCH_MAX);
});

test('cleanBrief keeps only known refs, the fact sections and the limits', () => {
  const d = data(); const ins = I.reconcile([], I.scan(d, { now: NOW }), NOW);
  const f = I.briefFacts('jack', d, { now: NOW, insights: ins });
  const watch = f.facts.filter((x) => x.section === 'watch').map((x) => x.ref);
  const raw = { headline_ko: '오늘은 — 회의 하나', headline_en: 'One meeting', items: [
    { ref: 'mtg:m3', section: 'watch', line_ko: '14시 방문 전 가격표 챙기기', line_en: 'Bring the price list to the 14:00 visit' },
    { ref: 'invented', section: 'today', line_ko: 'x', line_en: 'x' },
    { ref: 'mtg:m3', section: 'today', line_ko: 'dup', line_en: 'dup' },
    ...watch.map((r) => ({ ref: r, section: 'watch', line_ko: '주의', line_en: 'Watch' })),
  ] };
  const b = I.cleanBrief(raw, f);
  assert.equal(b.items[0].ref, 'mtg:m3'); assert.equal(b.items[0].section, 'today');
  assert.equal(b.items.filter((i) => i.section === 'watch').length, Math.min(3, watch.length));
  assert.ok(!b.headline.includes('—'));
  assert.ok(b.dropped >= 2);
  assert.deepEqual(I.cleanBrief({ items: [{ ref: 'nope' }] }, f).items.length > 0, true, 'falls back to the plain briefing');
});

function fakeDb(seed = {}) {
  const t = new Map(Object.entries(seed).map(([c, rows]) => [c, new Map(rows.map((r) => [r.id, r]))]));
  const coll = (c) => (t.has(c) ? t.get(c) : t.set(c, new Map()).get(c));
  return {
    t,
    async get(c, id) { return coll(c).get(id) || null; },
    async list(c, since) { const rows = [...coll(c).values()]; return since ? rows.filter((r) => String(r[since.key] || '') >= since.gte) : rows; },
    async put(c, row) { coll(c).set(row.id, structuredClone(row)); },
    async remove(c, id) { coll(c).delete(id); },
    async admins() { return ['jack']; },
  };
}

test('runScan writes insights and the scan time; off switch stops it', async () => {
  const db = fakeDb(data());
  const out = await runScan(db, { now: NOW });
  assert.ok(out.open > 5);
  assert.equal(db.t.get('insights').size, out.open);
  assert.ok(db.t.get('ai_settings').get('pickup').scan);
  const off = fakeDb(Object.assign(data(), { ai_settings: [{ id: 'main', insights: false }] }));
  assert.equal((await runScan(off, { now: NOW })).skipped, 'off');
});

test('runBriefs: AI writes, plain fallback on failure, budget and away respected', async () => {
  const calls = [];
  const llm = async (o) => { calls.push(o); return { data: { headline_ko: '오늘은 방문 하나', headline_en: 'One visit today', items: [{ ref: 'mtg:m3', section: 'today', line_ko: '14시 방문', line_en: '14:00 visit' }] }, model: 'claude-haiku-5-5', inputTokens: 3000, outputTokens: 300, costUsd: 0.00045, ms: 900 }; };
  const db = fakeDb(data());
  const out = await runBriefs({ db, llm, now: new Date('2026-12-08T22:50:00Z'), trigger: 'cron', people: [{ id: 'jack', isAdmin: true }, { id: 'jwsong', isAdmin: false }] });
  assert.equal(out.written, 1, 'jwsong is away all day');
  const b = db.t.get('ai_briefings').get('brief_2026-12-09_jack');
  assert.equal(b.ai, true); assert.equal(b.items[0].text, '14시 방문'); assert.equal(b.to, 'jack');
  assert.ok(b.company.length);
  assert.equal(calls.length, 1); assert.match(calls[0].user, /ref=mtg:m3/);
  assert.equal([...db.t.get('ai_runs').values()][0].kind, 'morning_brief');
  assert.equal([...db.t.get('notifications').values()].filter((n) => n.to === 'jack').length, 1);

  const bad = fakeDb(data());
  await runBriefs({ db: bad, llm: async () => { throw Object.assign(new Error('down'), { code: 'api' }); }, now: NOW, trigger: 'button', people: [{ id: 'jack', isAdmin: false }] });
  const pb = bad.t.get('ai_briefings').get('brief_2026-12-09_jack');
  assert.equal(pb.ai, false); assert.ok(pb.items.length);
  assert.equal(bad.t.get('notifications'), undefined, 'button runs do not notify');

  const broke = fakeDb(Object.assign(data(), { ai_settings: [{ id: 'main', monthlyBudgetUsd: 1 }], ai_runs: [{ id: 'r', at: NOW.toISOString(), costUsd: 2 }] }));
  let called = 0;
  await runBriefs({ db: broke, llm: async () => { called++; return {}; }, now: NOW, trigger: 'button', people: [{ id: 'jack', isAdmin: false }] });
  assert.equal(called, 0); assert.equal(broke.t.get('ai_briefings').get('brief_2026-12-09_jack').ai, false);

  const sat = await runBriefs({ db: fakeDb(data()), llm, now: new Date('2026-12-11T22:50:00Z'), trigger: 'cron', people: [{ id: 'jack', isAdmin: true }] });
  assert.equal(sat.skipped, 'not a working day');
});
