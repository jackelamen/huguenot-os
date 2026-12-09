// Tests for personal assistants (supabase/functions/_shared/assistant.js and the soul/memory/proposal path in ask_run.ts).
// Run: node --experimental-strip-types qa/assistant.test.mjs   No model or database is called.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as P from '../supabase/functions/_shared/assistant.js';
import * as A from '../supabase/functions/_shared/ask.js';
import { ask } from '../supabase/functions/_shared/ask_run.ts';

const NOW = new Date('2026-12-09T01:00:00Z');
const people = [{ id: 'gscho', name: 'Gwangsu Cho', ko: '조광수' }, { id: 'jack', name: 'Jack' }];
const rows = {
  people,
  tasks: [{ id: 't2', title: 'Business card layout', assignee: 'jack', due: '2026-12-12', status: 'doing', projectId: 'p1' }],
  projects: [{ id: 'p1', name: 'Brand identity', owner: 'jack', status: 'active' }],
  crm_accounts: [{ id: 'acc1', name: '연세아우어정신건강의학과', stage: 'trading', owner: 'gscho' }],
};
const load = async (c) => rows[c] || [];
const usage = { input_tokens: 1000, output_tokens: 100 };
const use = (id, name, input) => ({ type: 'tool_use', id, name, input });
function fakeDb() {
  const store = { ai_settings: [{ id: 'main', enabled: true, monthlyBudgetUsd: 10 }], ai_runs: [] };
  return { store, async get(c, id) { return (store[c] || []).find((r) => r.id === id) || null; }, async list(c) { return store[c] || []; }, async put(c, r) { store[c] = (store[c] || []).filter((x) => x.id !== r.id).concat([r]); }, async admins() { return ['jack']; } };
}

test('default soul is per person and per language; saved fields win, bad ones fall back', () => {
  const ko = P.soulFor(null, people[0], 'ko');
  assert.equal(ko.name, '아리'); assert.equal(ko.addressAs, '광수님'); assert.equal(ko.tone, 'warm');
  const en = P.soulFor(null, people[0], 'en');
  assert.equal(en.addressAs, 'Gwangsu'); assert.match(en.personality, /calm/);
  const mine = P.soulFor({ name: 'Mira', tone: 'loud', language: 'en', personality: 'a—b' }, people[1], 'ko');
  assert.equal(mine.name, 'Mira'); assert.equal(mine.tone, 'warm'); assert.equal(mine.language, 'en'); assert.equal(mine.personality, 'a, b');
  assert.equal(P.answerLang(mine, 'ko'), 'en'); assert.equal(P.answerLang({ language: 'auto' }, 'ko'), 'ko');
  assert.deepEqual(P.cleanSoul({ name: 'x'.repeat(99), evil: 1, tone: 'brief' }), { name: 'x'.repeat(24), tone: 'brief' });
});

test('proposals are checked: unknown ids dropped, tasks must have been read, at most 3', () => {
  const names = A.makeNames(rows); const seen = new Map([['tasks/t2', { coll: 'tasks', row: rows.tasks[0] }]]);
  const out = P.cleanProposals([
    { kind: 'task', title: 'Call Dr. Kim', due: '2026-12-11', project_id: 'p1', to: 'gscho' },
    { kind: 'task', title: 'Bad project', project_id: 'nope' },
    { kind: 'task_update', task_id: 'ghost', status: 'done' },
    { kind: 'task_update', task_id: 't2', status: 'done' },
    { kind: 'crm_log', account_id: 'nope', text: 'x' },
    { kind: 'memory', text: 'Prefers lists' },
  ], { names, seen, asker: 'jack', today: '2026-12-09', memories: [] });
  assert.equal(out.length, 3);
  assert.deepEqual(out.map((p) => p.kind), ['task', 'task', 'task_update']);
  assert.equal(out[0].to, 'gscho'); assert.equal(out[0].toName, 'Gwangsu Cho (조광수)'); assert.equal(out[0].projectId, 'p1');
  assert.equal(out[1].projectId, '', 'unknown project id is dropped, the task stays');
  assert.deepEqual(out[2].patch, { status: 'done' }); assert.equal(out[2].before.status, 'doing');
  const more = P.cleanProposals([{ kind: 'reminder', title: 'Call', due: 'Friday' }, { kind: 'memory', text: 'prefers LISTS' }, { kind: 'soul', field: 'tone', value: 'brief' }, { kind: 'crm_log', account_id: 'acc1', text: 'Visited', type: 'visit' }],
    { names, seen, asker: 'jack', today: '2026-12-09', memories: [{ text: 'Prefers lists' }] });
  assert.deepEqual(more.map((p) => p.kind), ['soul', 'crm_log'], 'reminder without a real date and a duplicate memory are dropped');
  assert.equal(more[1].date, '2026-12-09');
});

test('soul and memory reach the prompt; proposals come back; nothing private is logged', async () => {
  const db = fakeDb(); let prompt = '';
  const chat = async (o) => { prompt = o.messages[0].content; return { content: [use('a', 'answer', { text: 'I drafted it.', sources: [], found: true, proposals: [{ kind: 'reminder', title: 'Call Dr. Kim', due: '2026-12-11' }, { kind: 'memory', text: 'Covers Gangnam clinics' }] })], stop_reason: 'tool_use', usage }; };
  const loadPrivate = async () => ({ soul: { name: 'Mira', tone: 'brief', addressAs: 'boss' }, memories: [{ text: 'Likes short answers', at: '2026-12-01' }] });
  const out = await ask({ db, chat, load, loadPrivate, asker: { id: 'jack', isAdmin: true }, question: 'remind me Friday to call Dr. Kim', lang: 'en', now: NOW });
  assert.match(prompt, /Name: Mira/); assert.match(prompt, /Address the person as: boss/); assert.match(prompt, /- Likes short answers/);
  assert.match(prompt, /brief and to the point/);
  assert.deepEqual(out.proposals.map((p) => p.kind), ['reminder', 'memory']);
  assert.equal(out.assistant.name, 'Mira');
  const run = JSON.stringify(db.store.ai_runs[0]);
  assert.ok(!run.includes('Likes short') && !run.includes('Mira') && !run.includes('Dr. Kim'), 'soul, memory and message stay out of the usage log');
});

test('a broken private load falls back to the default assistant', async () => {
  const db = fakeDb(); let prompt = '';
  const chat = async (o) => { prompt = o.messages[0].content; return { content: [use('a', 'answer', { text: '네.', sources: [], found: true })], stop_reason: 'tool_use', usage }; };
  const out = await ask({ db, chat, load, loadPrivate: async () => { throw new Error('no table'); }, asker: { id: 'gscho', isAdmin: false }, question: '안녕하세요', lang: 'ko', now: NOW });
  assert.match(prompt, /Name: 아리/); assert.match(prompt, /광수님/); assert.equal(out.assistant.name, '아리');
});

test('step 2: a request proposal needs a real teammate; reply mode drafts from the request with no proposals', async () => {
  const names = A.makeNames(rows);
  const out = P.cleanProposals([{ kind: 'request', to: 'gscho', text: 'Can you check January stock?' }, { kind: 'request', to: 'jack', text: 'self' }, { kind: 'request', to: 'ghost', text: 'x' }], { names, seen: new Map(), asker: 'jack', today: '2026-12-09' });
  assert.equal(out.length, 1); assert.equal(out[0].to, 'gscho'); assert.equal(out[0].toName, 'Gwangsu Cho (조광수)');
  const db = fakeDb(); let prompt = '';
  const chat = async (o) => { prompt = o.messages[0].content; return { content: [use('a', 'answer', { text: 'Jack, we have 40 boxes.', sources: [], found: true, proposals: [{ kind: 'memory', text: 'x' }] })], stop_reason: 'tool_use', usage }; };
  const r = await ask({ db, chat, load, asker: { id: 'gscho', isAdmin: false }, request: { from: 'jack', text: 'How much January stock do we have?' }, question: 'Draft my reply', history: [{ q: 'old', a: 'old answer' }], lang: 'en', now: NOW });
  assert.match(prompt, /<teammate_request from="Jack">\nHow much January stock/);
  assert.ok(!prompt.includes('old answer'), 'earlier chat is not mixed into a reply');
  assert.deepEqual(r.proposals, []); assert.equal(db.store.ai_runs[0].trigger, 'reply');
});

test('reminders carry a 24-hour Korea time; bad or missing times become 09:00; the prompt knows the time now', () => {
  const ctx = { names: { people: { jack: 'Jack' }, projects: {}, accounts: {} }, seen: new Map([['tasks/t2', { row: rows.tasks[0] }]]), asker: 'jack', today: '2026-12-09' };
  const out = P.cleanProposals([
    { kind: 'reminder', title: 'Call Dr. Kim', due: '2026-12-09', time: '15:00', task_id: 't2' },
    { kind: 'reminder', title: 'Check stock', due: '2026-12-10', time: '3pm' },
    { kind: 'reminder', title: 'No day', time: '10:00' },
  ], ctx);
  assert.equal(out.length, 2);
  assert.deepEqual([out[0].due, out[0].time, out[0].taskId], ['2026-12-09', '15:00', 't2']);
  assert.equal(out[1].time, '09:00');
  assert.match(A.askContext({ now: NOW, asker: 'jack', people, question: 'x', lang: 'en' }), /<now>10:00 Korea time/);
});
