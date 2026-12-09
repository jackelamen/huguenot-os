/* Huguenot OS · personal assistants (AI v2.3). Each person's assistant has a soul (name, voice, how it
   works) and a memory (facts and preferences the person chose to save), both private to that person
   (table public.assistant_notes, see supabase/migrations/2026-12-09-assistant.sql). It can propose
   actions; the person confirms each one in the panel and the browser writes it through the normal
   permission rules (blockedReason in app/core.js, records_guard in the database).

   Shared by the edge function ai-ask (Deno), the browser (modules/assistant.js loads it with import())
   and qa/assistant.test.mjs (Node), so it is plain JavaScript with no dependencies. No AI, no network. */

// ---------------------------------------------------------------- soul
export const TONES = {
  warm: { en: 'Warm', ko: '따뜻하게', say: 'warm and encouraging, but never gushing' },
  brief: { en: 'Brief', ko: '간결하게', say: 'brief and to the point, as few words as the answer allows' },
  formal: { en: 'Formal', ko: '격식 있게', say: 'formal and precise, like a senior executive assistant' },
  cheerful: { en: 'Cheerful', ko: '밝게', say: 'upbeat and light, with energy, still professional' },
};
export const LANGS = { auto: ['Same as the app', '화면 언어와 같게'], ko: ['Always Korean', '항상 한국어'], en: ['Always English', '항상 영어'] };
export const SOUL_FIELDS = ['name', 'addressAs', 'tone', 'language', 'personality', 'workingStyle', 'values'];
const MAX = { name: 24, addressAs: 40, personality: 600, workingStyle: 600, values: 400 };

/** First (given) name for addressing: 조광수 -> 광수, "Gwangsu Cho" -> Gwangsu. */
export function givenName(person, lang) {
  if (!person) return '';
  if (lang === 'ko' && person.ko) { const k = String(person.ko).trim(); return k.length === 3 ? k.slice(1) : k; }
  return String(person.name || person.id || '').trim().split(/\s+/)[0];
}

/** What a person gets before they change anything. Korean text and English text both exist; the
    language the assistant answers in picks one when a field is still blank. */
export function defaultSoul(person, lang) {
  const k = lang === 'ko';
  return {
    name: k ? '아리' : 'Ari',
    addressAs: givenName(person, lang) ? givenName(person, lang) + (k ? '님' : '') : '',
    tone: 'warm',
    language: 'auto',
    personality: k
      ? '차분하고 꼼꼼한 비서입니다. 결론부터 말하고, 근거 기록을 붙입니다. 모르는 것은 모른다고 말합니다.'
      : 'A calm, careful assistant. Gives the answer first and links the records behind it. Says so when it does not know.',
    workingStyle: k
      ? '오늘 가장 중요한 일을 먼저 알려 줍니다. 도움이 되면 다음 할 일 하나를 제안하고, 확인을 받은 뒤에만 기록합니다.'
      : 'Points out what matters most today first. When it helps, suggests one next step, and records nothing until I confirm.',
    values: k
      ? '환자와 거래처 의원이 먼저입니다. 속도보다 정확성. 다른 사람의 정보와 개인 정보는 조심스럽게 다룹니다.'
      : 'Patients and our clinics come first. Accuracy over speed. Handle other people\'s information and anything private with care.',
  };
}

const str = (v, n) => String(v == null ? '' : v).replace(/—/g, ', ').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, n);

/** A saved soul with blanks filled from the defaults and every field checked. */
export function soulFor(saved, person, lang) {
  const d = defaultSoul(person, lang); const s = saved && typeof saved === 'object' ? saved : {};
  const out = {};
  for (const f of SOUL_FIELDS) {
    if (f === 'tone') out.tone = TONES[s.tone] ? s.tone : d.tone;
    else if (f === 'language') out.language = LANGS[s.language] ? s.language : d.language;
    else out[f] = str(s[f], MAX[f]) || d[f];
  }
  return out;
}
/** Only the fields a person may save, trimmed. Used before every write. */
export function cleanSoul(s) {
  const out = {}; const i = s && typeof s === 'object' ? s : {};
  for (const f of SOUL_FIELDS) {
    if (!(f in i)) continue;
    if (f === 'tone') { if (TONES[i.tone]) out.tone = i.tone; }
    else if (f === 'language') { if (LANGS[i.language]) out.language = i.language; }
    else out[f] = str(i[f], MAX[f]);
  }
  return out;
}
/** The answer language: the soul's choice, or the OS language. */
export function answerLang(soul, osLang) { return soul && (soul.language === 'ko' || soul.language === 'en') ? soul.language : osLang === 'en' ? 'en' : 'ko'; }

// ---------------------------------------------------------------- memory
export const MEMORY_MAX = 200;
export const MEMORY_LEN = 300;
export function cleanMemory(text) { return str(text, MEMORY_LEN).replace(/\s+/g, ' '); }
/** Memories for the prompt: newest first, at most ~4,000 characters in all. */
export function memoryForPrompt(list) {
  const rows = (Array.isArray(list) ? list : []).filter((m) => m && m.text).slice().sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
  const out = []; let len = 0;
  for (const m of rows) { const t = cleanMemory(m.text); if (len + t.length > 4000) break; out.push(t); len += t.length; }
  return out;
}

/** The private part of the prompt: who the assistant is and what the person asked it to remember. */
export function personaBlock(o) {
  const soul = o.soul; const tone = TONES[soul.tone] || TONES.warm;
  const mem = memoryForPrompt(o.memories);
  return `<assistant_soul>
Name: ${soul.name}
Address the person as: ${soul.addressAs || '(their name)'}
Tone: ${tone.say}
Personality: ${soul.personality}
How to work: ${soul.workingStyle}
Values: ${soul.values}
</assistant_soul>
<memory>
${mem.length ? mem.map((m) => '- ' + m).join('\n') : '(nothing saved yet)'}
</memory>`;
}

// ---------------------------------------------------------------- proposals (actions the person confirms)
/** Kinds the assistant may propose. `to` on task and request is the step 2 slot: work or a question for
    someone else always goes through propose-and-accept, and that person is notified. */
export const KINDS = {
  task: { en: 'New task', ko: '새 할 일' },
  reminder: { en: 'Reminder', ko: '알림' },
  task_update: { en: 'Change task', ko: '할 일 변경' },
  crm_log: { en: 'CRM note', ko: 'CRM 기록' },
  memory: { en: 'Remember', ko: '기억하기' },
  soul: { en: 'Assistant setting', ko: '비서 설정' },
  request: { en: 'Ask a teammate', ko: '동료에게 요청' },
};
const STATUSES = ['backlog', 'todo', 'doing', 'review', 'done'];
const PRIORITIES = ['low', 'med', 'high'];
const ACT_TYPES = ['call', 'visit', 'meeting', 'email', 'note', 'order'];
const day = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) && !isNaN(Date.parse(v.trim())) ? v.trim() : '');

export const PROPOSAL_SCHEMA = {
  type: 'array',
  description: 'Actions to offer the person, each shown as a card they confirm or dismiss. Nothing happens until they confirm. At most 3. Leave out when nothing needs doing.',
  items: {
    type: 'object', additionalProperties: false, required: ['kind'],
    properties: {
      kind: { type: 'string', enum: Object.keys(KINDS), description: 'task: new task. reminder: a timed reminder for the asker only; it pops up on their screen at due + time ("remind me at 3 PM to ...", "30분 뒤에 알려 줘"). Use it, not task, whenever they say remind / 알려 줘 / 알림. task_update: change status, due date or priority of a task you read. crm_log: log a call, visit, email or note on a CRM account (optionally set its next action). memory: save a lasting fact or preference about the asker or their work. soul: change one of your own settings because the asker asked. request: ask a teammate (to) for information or help; their own assistant helps them reply, and they review the reply before it comes back.' },
      title: { type: 'string', description: 'task / reminder: short imperative title.' },
      text: { type: 'string', description: 'crm_log: what happened. memory: the fact, one sentence, written about the asker ("Prefers ..."). request: the question or ask, written to the teammate, polite and self-contained.' },
      description: { type: 'string', description: 'task: optional details.' },
      due: { type: 'string', description: 'YYYY-MM-DD in Korea time. task, reminder (required), task_update.' },
      time: { type: 'string', description: 'reminder: HH:MM, 24-hour Korea time (3 PM = 15:00). Work it out from <now>: "in 30 minutes" = now + 30 min, "this afternoon at 3" = 15:00. Leave out only when no time was given (then 09:00).' },
      priority: { type: 'string', enum: PRIORITIES },
      status: { type: 'string', enum: STATUSES, description: 'task_update only.' },
      task_id: { type: 'string', description: 'task_update: id of a task returned by search, list or get. reminder: optional task the reminder is about.' },
      project_id: { type: 'string', description: 'task: project id, when the asker named one.' },
      account_id: { type: 'string', description: 'crm_log: account id returned by a tool. task: optional link to the account.' },
      to: { type: 'string', description: 'Person id from the team list. task: give it to them (they must accept and are notified). request: who to ask (required).' },
      type: { type: 'string', enum: ACT_TYPES, description: 'crm_log: what kind of contact.' },
      date: { type: 'string', description: 'crm_log: YYYY-MM-DD it happened (default today).' },
      next_action: { type: 'string', description: 'crm_log: optional new next action for the account.' },
      next_due: { type: 'string', description: 'crm_log: YYYY-MM-DD for the next action.' },
      field: { type: 'string', enum: ['name', 'addressAs', 'tone', 'language', 'personality', 'workingStyle', 'values'], description: 'soul: which setting.' },
      value: { type: 'string', description: 'soul: the new value. tone: warm, brief, formal or cheerful. language: auto, ko or en.' },
      why: { type: 'string', description: 'Half a sentence on why, in the answer language. Optional.' },
    },
  },
};

/** Checks what the model proposed. Ids must be ones it was shown in this run (tasks) or that exist in the
    name lists (people, projects, accounts); anything else is dropped. Returns cards for the browser. */
export function cleanProposals(raw, ctx) {
  const list = Array.isArray(raw) ? raw : [];
  const N = ctx.names || { people: {}, projects: {}, accounts: {} };
  const seen = ctx.seen || new Map(); const me = ctx.asker; const today = ctx.today || '';
  const out = [];
  for (const p of list) {
    if (out.length >= 3) break;
    if (!p || typeof p !== 'object' || !KINDS[p.kind]) continue;
    const why = str(p.why, 160);
    const to = p.to && N.people[p.to] && p.to !== me ? p.to : '';
    let c = null;
    if (p.kind === 'task') {
      const title = str(p.title, 140); if (!title) continue;
      c = { kind: 'task', title, description: str(p.description, 1000), due: day(p.due), priority: PRIORITIES.includes(p.priority) ? p.priority : 'med',
        projectId: N.projects[p.project_id] ? p.project_id : '', accountId: N.accounts[p.account_id] ? p.account_id : '', to };
    } else if (p.kind === 'reminder') {
      const title = str(p.title || p.text, 140); const due = day(p.due); if (!title || !due) continue;
      const time = typeof p.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(p.time.trim()) ? p.time.trim() : '09:00';
      c = { kind: 'reminder', title, due, time };
      const hit = p.task_id && seen.get('tasks/' + p.task_id); if (hit) c.taskId = hit.row.id;
    } else if (p.kind === 'task_update') {
      const hit = seen.get('tasks/' + p.task_id); if (!hit) continue;
      const patch = {};
      if (STATUSES.includes(p.status) && p.status !== hit.row.status) patch.status = p.status;
      if (day(p.due) && day(p.due) !== hit.row.due) patch.due = day(p.due);
      if (PRIORITIES.includes(p.priority) && p.priority !== hit.row.priority) patch.priority = p.priority;
      if (!Object.keys(patch).length) continue;
      c = { kind: 'task_update', taskId: hit.row.id, title: str(hit.row.title, 140), patch, before: { status: hit.row.status || '', due: hit.row.due || '', priority: hit.row.priority || '' } };
    } else if (p.kind === 'crm_log') {
      const text = str(p.text, 1000); if (!text || !N.accounts[p.account_id]) continue;
      c = { kind: 'crm_log', accountId: p.account_id, account: N.accounts[p.account_id], type: ACT_TYPES.includes(p.type) ? p.type : 'note', text, date: day(p.date) || today,
        nextAction: str(p.next_action, 200), nextDue: day(p.next_due) };
    } else if (p.kind === 'memory') {
      const text = cleanMemory(p.text); if (!text) continue;
      if ((ctx.memories || []).some((m) => cleanMemory(m.text).toLowerCase() === text.toLowerCase())) continue;
      c = { kind: 'memory', text };
    } else if (p.kind === 'soul') {
      const patch = cleanSoul({ [p.field]: p.value }); if (!Object.keys(patch).length || !patch[p.field]) continue;
      c = { kind: 'soul', field: p.field, value: patch[p.field] };
    } else if (p.kind === 'request') {
      const text = str(p.text, 800); if (!text || !to) continue;
      c = { kind: 'request', to, toName: N.people[to], text };
    }
    if (c) { if (c.to) c.toName = N.people[c.to]; if (why) c.why = why; c.id = 'p' + (out.length + 1); out.push(c); }
  }
  return out;
}
