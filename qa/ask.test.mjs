// Tests for Ask the OS (supabase/functions/_shared/ask.js and ask_run.ts).
// Run: node --experimental-strip-types qa/ask.test.mjs   No model or database is called (both are fakes).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as A from '../supabase/functions/_shared/ask.js';
import { ask, MAX_ROUNDS, DAILY_LIMIT } from '../supabase/functions/_shared/ask_run.ts';

const NOW = new Date('2026-12-09T01:00:00Z'); // Wednesday 10:00 KST
const people = [{ id: 'gscho', name: 'Gwangsu Cho', ko: '조광수' }, { id: 'jack', name: 'Jack' }];
const rows = {
  people,
  tasks: [
    { id: 't1', title: 'Call Yonsei Our clinic about January volume', assignee: 'gscho', due: '2026-12-01', status: 'todo', accountId: 'acc1' },
    { id: 't2', title: 'Business card layout', assignee: 'jack', due: '2026-12-12', status: 'doing', projectId: 'p1' },
    { id: 't3', title: 'Old done task', assignee: 'jack', due: '2026-11-01', status: 'done' },
  ],
  projects: [{ id: 'p1', name: 'Brand identity', owner: 'jack', status: 'active' }],
  crm_accounts: [{ id: 'acc1', name: '연세아우어정신건강의학과', nameEn: 'Yonsei Our Psychiatry', stage: 'trading', owner: 'gscho' }],
  inv_invoices: [
    { id: 'i1', dir: 'ar', accountId: 'acc1', number: 'S-1101', dueDate: '2026-11-24', total: 563200, paid: 0 },
    { id: 'i2', dir: 'ar', accountId: 'acc1', number: 'S-1102', dueDate: '2026-12-24', total: 100000, paid: 100000 },
  ],
  cal_away: [{ id: 'aw1', person: 'gscho', kind: 'vacation', start: '2026-12-17', end: '2026-12-21' }],
  meetings: [{ id: 'm1', title: 'Weekly management meeting', date: '2026-12-04', attendees: ['gscho', 'jack'], notes: 'Seolleung Forest opening moved to January.', decisions: 'Hold prices until Q1.' }],
  notifications: [{ id: 'n1', to: 'jack', text: 'secret' }],
};
const load = async (c) => rows[c] || [];
function ctx() { return { load, names: A.makeNames(rows), seen: new Map(), today: '2026-12-09' }; }

function fakeDb(extra = {}) {
  const store = { ai_settings: [{ id: 'main', enabled: true, monthlyBudgetUsd: 10, ...(extra.settings || {}) }], ai_runs: extra.runs || [], notifications: [] };
  return {
    store,
    async get(c, id) { return (store[c] || []).find((r) => r.id === id) || null; },
    async list(c) { return store[c] || []; },
    async put(c, r) { store[c] = (store[c] || []).filter((x) => x.id !== r.id).concat([r]); },
    async admins() { return ['jack']; },
  };
}
const usage = { input_tokens: 1000, output_tokens: 100 };
const use = (id, name, input) => ({ type: 'tool_use', id, name, input });

test('search finds by account name in Korean and English, and by person name', async () => {
  const c = ctx();
  let r = await A.runTool('search', { query: 'Yonsei' }, c);
  assert.ok(r.results.some((x) => x.id === 'acc1'));
  assert.ok(r.results.some((x) => x.id === 't1'), 'task linked to the account matches through its name');
  r = await A.runTool('search', { query: '연세아우어' }, c);
  assert.equal(r.results[0].id, 'acc1');
  r = await A.runTool('search', { query: 'Gwangsu vacation' }, c);
  assert.equal(r.results[0].id, 'aw1');
  assert.ok(c.seen.has('cal_away/aw1'));
});

test('list filters open, person and dates; invoices report what is outstanding', async () => {
  const c = ctx();
  let r = await A.runTool('list', { collection: 'tasks', person: 'jack', open_only: true }, c);
  assert.deepEqual(r.rows.map((x) => x.id), ['t2']);
  assert.equal(r.rows[0].project, 'Brand identity');
  r = await A.runTool('list', { collection: 'tasks', open_only: true, date_to: '2026-12-08' }, c);
  assert.deepEqual(r.rows.map((x) => x.id), ['t1']);
  r = await A.runTool('list', { collection: 'inv_invoices', status: 'ar', open_only: true }, c);
  assert.equal(r.total, 1); assert.equal(r.outstandingTotal, 563200);
  r = await A.runTool('list', { collection: 'cal_away', date_from: '2026-12-14', date_to: '2026-12-18' }, c);
  assert.equal(r.total, 1, 'time off overlapping the range counts');
});

test('get returns long text; unknown and hidden collections are refused', async () => {
  const c = ctx();
  const r = await A.runTool('get', { collection: 'meetings', id: 'm1' }, c);
  assert.match(r.notes, /Seolleung/); assert.match(r.decisions, /Hold prices/);
  assert.ok((await A.runTool('get', { collection: 'notifications', id: 'n1' }, c)).error);
  assert.ok((await A.runTool('list', { collection: 'ai_runs' }, c)).error);
  assert.ok((await A.runTool('get', { collection: 'tasks', id: 'nope' }, c)).error);
});

test('cleanAnswer keeps only sources the model read and renumbers markers', () => {
  const seen = new Map([['tasks/t1', { coll: 'tasks', row: rows.tasks[0] }], ['crm_accounts/acc1', { coll: 'crm_accounts', row: rows.crm_accounts[0] }]]);
  const out = A.cleanAnswer({ text: 'Call is overdue [1]. Invented thing [2]. Account [3] \u2014 trading.', sources: [{ collection: 'tasks', id: 't1' }, { collection: 'tasks', id: 'ghost' }, { collection: 'crm_accounts', id: 'acc1' }], found: true }, seen);
  assert.equal(out.text, 'Call is overdue [1]. Invented thing. Account [2], trading.');
  assert.deepEqual(out.sources.map((s) => s.id), ['t1', 'acc1']);
  assert.equal(out.sources[1].href, 'crm/acc1');
  assert.equal(out.sources[0].href, '', 'tasks open in the task window');
  assert.equal(out.dropped, 1);
});

test('ask runs tools, answers with checked links and logs usage without the question', async () => {
  const db = fakeDb(); const calls = [];
  const chat = async (o) => {
    calls.push(o);
    if (calls.length === 1) return { content: [{ type: 'thinking', thinking: '', signature: 's' }, use('a', 'list', { collection: 'tasks', person: 'jack', open_only: true })], stop_reason: 'tool_use', usage };
    return { content: [use('b', 'answer', { text: 'You have one open task [1].', sources: [{ collection: 'tasks', id: 't2' }, { collection: 'notifications', id: 'n1' }], found: true })], stop_reason: 'tool_use', usage };
  };
  const out = await ask({ db, chat, load, asker: { id: 'jack', isAdmin: false }, question: 'What is open for me?', lang: 'en', now: NOW });
  assert.equal(out.text, 'You have one open task [1].');
  assert.deepEqual(out.sources.map((s) => s.id), ['t2']);
  assert.equal(calls[1].messages[1].content[0].type, 'thinking', 'assistant turn passed back unchanged');
  assert.match(calls[0].messages[0].content, /<asker>jack: Jack<\/asker>/);
  assert.match(calls[0].messages[0].content, /2026-12-09 \(Wednesday/);
  const run = db.store.ai_runs[0];
  assert.equal(run.kind, 'ask'); assert.equal(run.ok, true); assert.equal(run.rounds, 2);
  assert.ok(run.costUsd > 0);
  assert.ok(!JSON.stringify(run).includes('open for me'), 'the question is not stored');
});

test('records the asker cannot see never reach the model', async () => {
  const db = fakeDb(); let seenText = '';
  const onlyMine = async (c) => (c === 'tasks' ? rows.tasks.filter((t) => t.assignee === 'jack') : load(c));
  const chat = async (o) => {
    if (o.messages.length === 1) return { content: [use('a', 'search', { query: 'Yonsei' })], stop_reason: 'tool_use', usage };
    seenText = JSON.stringify(o.messages);
    return { content: [use('b', 'answer', { text: 'x [1]', sources: [{ collection: 'tasks', id: 't1' }], found: true })], stop_reason: 'tool_use', usage };
  };
  const out = await ask({ db, chat, load: onlyMine, asker: { id: 'jack', isAdmin: false }, question: 'Yonsei calls', lang: 'en', now: NOW });
  assert.ok(!seenText.includes('Call Yonsei Our clinic'));
  assert.equal(out.sources.length, 0);
});

test('a model that keeps looking is made to answer after the last round', async () => {
  const db = fakeDb(); let n = 0; let lastTools = null;
  const chat = async (o) => { n++; lastTools = o.tools.map((t) => t.name);
    if (o.tools.length === 1) return { content: [use('z', 'answer', { text: 'Not found.', sources: [], found: false })], stop_reason: 'tool_use', usage };
    return { content: [use('s' + n, 'search', { query: 'nothing here' })], stop_reason: 'tool_use', usage }; };
  const out = await ask({ db, chat, load, asker: { id: 'jack', isAdmin: false }, question: 'anything?', lang: 'ko', now: NOW });
  assert.equal(n, MAX_ROUNDS + 1); assert.deepEqual(lastTools, ['answer']); assert.equal(out.found, false);
});

test('off switch, budget and daily limit stop before any model call', async () => {
  const never = async () => { throw new Error('model called'); };
  const q = { chat: never, load, asker: { id: 'jack', isAdmin: false }, question: 'hello there', lang: 'en', now: NOW };
  await assert.rejects(ask({ ...q, db: fakeDb({ settings: { ask: false } }) }), (e) => e.code === 'feature_off');
  await assert.rejects(ask({ ...q, db: fakeDb({ settings: { enabled: false } }) }), (e) => e.code === 'ai_off');
  await assert.rejects(ask({ ...q, db: fakeDb({ runs: [{ id: 'r', at: NOW.toISOString(), costUsd: 10 }] }) }), (e) => e.code === 'budget');
  const many = Array.from({ length: DAILY_LIMIT }, (_, i) => ({ id: 'r' + i, at: NOW.toISOString(), kind: 'ask', actor: 'jack', costUsd: 0 }));
  await assert.rejects(ask({ ...q, db: fakeDb({ runs: many }) }), (e) => e.code === 'daily_limit');
  await ask({ ...q, db: fakeDb({ runs: many }), asker: { id: 'gscho', isAdmin: false }, chat: async () => ({ content: [use('a', 'answer', { text: 'Hi.', sources: [], found: true })], stop_reason: 'tool_use', usage }) });
});

test('plain search (no AI) returns links', async () => {
  const links = await A.plainSearch('Brand identity', load, people);
  assert.equal(links[0].coll, 'projects'); assert.equal(links[0].href, 'projects/p1');
});

test('terms drops question words and Korean particles', () => {
  assert.deepEqual(A.terms('What did we decide about Seolleung?'), ['decide', 'seolleung']);
  assert.deepEqual(A.terms('연세아우어에서 주문'), ['연세아우어', '주문']);
});
