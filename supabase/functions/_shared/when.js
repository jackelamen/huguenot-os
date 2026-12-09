/* Huguenot OS · reminder times. Korea time (KST, UTC+9, no daylight saving) is the only clock the team uses,
   so every reminder is stored as a KST day and a 24-hour time ({ date: 'YYYY-MM-DD', time: 'HH:MM' }) and
   turned into an instant with atMs(). That shape maps straight onto a Google Calendar event later.

   parseWhen() reads "remind me to call Dr. Kim at 3 this afternoon" or "내일 오후 3시에 김 원장님께 전화하라고
   알려 줘" without AI. The browser uses it for the quick-add box and for the assistant when AI is off; the AI
   path sends the same shape through proposals (supabase/functions/_shared/assistant.js).
   Plain JavaScript, no dependencies: loaded by the browser with import() and by qa/when.test.mjs. */

const H = 3600e3;
const pad = (n) => String(n).padStart(2, '0');

/** Now (or d) as a KST day, time and weekday. */
export function kstParts(d = new Date()) {
  const k = new Date(d.getTime() + 9 * H);
  return { date: k.toISOString().slice(0, 10), time: pad(k.getUTCHours()) + ':' + pad(k.getUTCMinutes()), dow: k.getUTCDay(), h: k.getUTCHours(), m: k.getUTCMinutes() };
}
/** The instant of a KST day + time, in ms. NaN when either is malformed. */
export function atMs(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !/^\d{2}:\d{2}$/.test(time || '')) return NaN;
  return Date.parse(date + 'T' + time + ':00+09:00');
}
export function addDays(date, n) { const t = new Date(date + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
/** KST day + time n minutes from d. */
export function plusMinutes(d, n) { const p = kstParts(new Date(d.getTime() + n * 60e3)); return { date: p.date, time: p.time }; }
export const validTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v.trim());
export const validDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) && !isNaN(Date.parse(v.trim()));

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, a: 1, an: 1, half: 0.5, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, fortyfive: 45 };
const KNUM = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10, 열한: 11, 열두: 12 };
const num = (s) => { if (s == null) return NaN; const t = String(s).toLowerCase(); return WORDS[t] != null ? WORDS[t] : KNUM[t] != null ? KNUM[t] : parseFloat(t); };
const DOW_EN = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DOW_KO = ['일', '월', '화', '수', '목', '금', '토'];
const MON_EN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const NUMW = '(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)';

/** Hour 1 to 12 with no am/pm: business-hours guess (1 to 7 means afternoon, 8 to 11 morning). */
function guess24(h, hint) {
  if (h >= 13) return h;
  if (hint === 'pm') return h === 12 ? 12 : h + 12;
  if (hint === 'am') return h === 12 ? 0 : h;
  return h >= 1 && h <= 7 ? h + 12 : h;
}

/**
 * Finds a day and time in free text. Returns { date, time, title, matched, explicitTime } or null when the
 * text names no time or day. `title` is the text with the reminder wording and the time words removed.
 * A time with no day that has already passed today moves to tomorrow; a day with no time is 09:00.
 */
export function parseWhen(text, now = new Date()) {
  const src = String(text || '').trim(); if (!src) return null;
  const n = kstParts(now);
  let s = ' ' + src.replace(/\s+/g, ' ') + ' ';
  const cut = (re) => { const m = s.match(re); if (m) s = s.replace(m[0], ' '); return m; };
  let date = ''; let hh = null; let mm = 0; let hint = ''; let rel = false; let dayExplicit = false;

  // ---- relative: "in 30 minutes", "in an hour", "30분 뒤", "2시간 후", "한 시간 반 뒤"
  let m = cut(/\s(?:in|after)\s+(\d+|an?|one|two|three|four|five|six|ten|fifteen|twenty|thirty|forty|forty-five|half)\s*(?:an?\s+)?(minutes?|mins?|m|hours?|hrs?|h)\b(?:\s+and\s+a\s+half)?/i);
  if (m) {
    let v = num(m[1]); const unit = /^h/i.test(m[2]) ? 60 : 1;
    if (m[1].toLowerCase() === 'half') v = 0.5;
    if (/and a half/i.test(m[0])) v += 0.5;
    const p = plusMinutes(now, Math.round(v * unit)); date = p.date; [hh, mm] = p.time.split(':').map(Number); rel = true;
  }
  if (!rel) {
    m = cut(/\s(\d+|한|두|세|네|다섯|열)\s?시간(?:\s?(반|\d+\s?분))?\s?(?:뒤|후|있다가)에?/);
    if (m) { let v = num(m[1]) * 60; if (m[2] === '반') v += 30; else if (m[2]) v += parseInt(m[2], 10); const p = plusMinutes(now, v); date = p.date; [hh, mm] = p.time.split(':').map(Number); rel = true; }
  }
  if (!rel) {
    m = cut(/\s(\d+)\s?분\s?(?:뒤|후|있다가)에?/);
    if (m) { const p = plusMinutes(now, parseInt(m[1], 10)); date = p.date; [hh, mm] = p.time.split(':').map(Number); rel = true; }
  }

  // ---- day
  const dayWords = [
    [/\s(?:the\s+)?day after tomorrow\b/i, 2], [/\s모레/, 2], [/\s(?:tomorrow|tmrw|tmr)\b/i, 1], [/\s내일/, 1],
    [/\s(?:today|tonight)\b/i, 0], [/\s오늘/, 0],
  ];
  if (!rel) {
    for (const [re, k] of dayWords) { const x = cut(re); if (x) { date = addDays(n.date, k); dayExplicit = true; if (/tonight/i.test(x[0])) hint = 'pm'; break; } }
  }
  if (!rel && !date) {
    // ISO date, 12/15, Dec 15, 15 Dec, 12월 15일, 15일
    let x = cut(/\s(?:on\s+)?(\d{4})-(\d{2})-(\d{2})\b/);
    if (x) date = `${x[1]}-${x[2]}-${x[3]}`;
    if (!x && (x = cut(/\s(?:on\s+)?(\d{1,2})\/(\d{1,2})\b/))) date = ymd(n, +x[1], +x[2]);
    if (!x && (x = cut(new RegExp(`\\s(?:on\\s+)?(${MON_EN.join('|')})[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'i')))) date = ymd(n, MON_EN.indexOf(x[1].slice(0, 3).toLowerCase()) + 1, +x[2]);
    if (!x && (x = cut(new RegExp(`\\s(?:on\\s+)?(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MON_EN.join('|')})[a-z]*\\b`, 'i')))) date = ymd(n, MON_EN.indexOf(x[2].slice(0, 3).toLowerCase()) + 1, +x[1]);
    if (!x && (x = cut(/\s(\d{1,2})\s?월\s?(\d{1,2})\s?일에?/))) date = ymd(n, +x[1], +x[2]);
    if (!x && (x = cut(/\s(\d{1,2})\s?일에?(?=\s)/))) { let mo = +n.date.slice(5, 7); if (+x[1] < +n.date.slice(8, 10)) mo += 1; date = ymd(n, mo > 12 ? 1 : mo, +x[1], mo > 12); }
    // weekdays: "next friday", "on friday", "다음 주 금요일", "이번 주 금요일", "금요일"
    if (!x) {
      x = cut(new RegExp(`\\s(?:(next|this|on)\\s+)?(${DOW_EN.join('|')}|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\\b`, 'i'));
      if (x) { const w = DOW_EN.findIndex((d) => d.startsWith(x[2].toLowerCase().slice(0, 3))); date = nextDow(n, w, (x[1] || '').toLowerCase() === 'next'); }
    }
    if (!x) {
      x = cut(/\s(?:(다음\s?주|담주|이번\s?주|이번)\s?)?([월화수목금토일])요일에?/);
      if (x) date = nextDow(n, DOW_KO.indexOf(x[2]), !!(x[1] && /다음|담/.test(x[1])));
    }
    if (x) dayExplicit = true;
  }

  // ---- time of day
  if (!rel) {
    if (cut(/\s(?:this\s+)?(?:afternoon|evening)\b/i) || cut(/\s(?:오후|저녁|밤)(?=\s?\d|\s?[한두세네다여일아열]|\s)/)) hint = 'pm';
    else if (cut(/\s(?:this\s+)?morning\b/i) || cut(/\s(?:오전|아침|새벽)(?=\s?\d|\s?[한두세네다여일아열]|\s)/)) hint = 'am';
    let x;
    if ((x = cut(/\s(?:at\s+)?(noon|midday)\b/i)) || (x = cut(/\s정오에?/))) { hh = 12; mm = 0; }
    else if ((x = cut(/\s(?:at\s+)?midnight\b/i)) || (x = cut(/\s자정에?/))) { hh = 0; mm = 0; if (!date) date = addDays(n.date, 1); }
    else if ((x = cut(/\s(?:at\s+)?half past\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i))) { hh = num(x[1]); mm = 30; }
    else if ((x = cut(/\s(?:at\s+)?(?:a\s+)?quarter (past|to)\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i))) { hh = num(x[2]); mm = 15; if (x[1].toLowerCase() === 'to') { hh -= 1; mm = 45; } }
    else if ((x = cut(/\s(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\s*(a\.?m\.?|p\.?m\.?)?(?=[\s,.!?])/i))) { hh = +x[1]; mm = +x[2]; if (x[3]) hint = /^p/i.test(x[3]) ? 'pm' : 'am'; }
    else if ((x = cut(new RegExp(`\\s(?:at\\s+)?${NUMW}\\s*(a\\.?m\\.?|p\\.?m\\.?)(?=[\\s,.!?])`, 'i')))) { hh = num(x[1]); hint = /^p/i.test(x[2]) ? 'pm' : 'am'; }
    else if ((x = cut(new RegExp(`\\s(?:at\\s+)?${NUMW}\\s*o'?\\s?clock\\b`, 'i')))) hh = num(x[1]);
    else if ((x = cut(/\s(\d{1,2}|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|열한|열두)\s?시(?:\s?(반|\d{1,2}\s?분))?에?/))) { hh = num(x[1]); if (x[2] === '반') mm = 30; else if (x[2]) mm = parseInt(x[2], 10); }
    else if ((x = cut(/\s(?:at|by)\s+(\d{1,2})(?=[\s,.!?])/i))) hh = +x[1];
    if (hh != null && !isNaN(hh)) hh = hh > 12 ? hh : guess24(hh, hint);
    else if (hint && !hh) { hh = hint === 'pm' ? 15 : 9; mm = 0; }
  }

  if (hh == null && !date) return null;
  const explicitTime = rel || (hh != null && !isNaN(hh));
  if (!explicitTime) { hh = 9; mm = 0; }
  let time = pad(hh) + ':' + pad(mm);
  if (!date) { date = n.date; if (atMs(date, time) <= now.getTime()) date = addDays(date, 1); }
  else if (!dayExplicit && !rel && atMs(date, time) <= now.getTime()) date = addDays(date, 1);
  return { date, time, title: cleanTitle(s), matched: true, explicitTime };
}

function ymd(n, mo, d, nextYear) {
  let y = +n.date.slice(0, 4) + (nextYear ? 1 : 0);
  let out = `${y}-${pad(mo)}-${pad(d)}`;
  if (!nextYear && out < n.date) out = `${y + 1}-${pad(mo)}-${pad(d)}`;
  return out;
}
function nextDow(n, w, next) {
  let k = (w - n.dow + 7) % 7;
  if (next) { if (k === 0) k = 7; else if (k > 0 && w > n.dow && w !== 0) k += 7; if (k > 13) k -= 7; }
  return addDays(n.date, k);
}

/** What is left once the reminder wording and time words are gone: "call Dr. Kim", "김 원장님께 전화하기". */
export function cleanTitle(s) {
  let t = ' ' + String(s || '') + ' ';
  t = t.replace(/^\s*(?:hey|hi|ok|okay)\b[\s,]*/i, ' ');
  t = t.replace(/^\s*(?:ari|아리)\b[\s,]*/i, ' ');
  t = t.replace(/\b(?:please|pls)\b/gi, ' ');
  t = t.replace(/^\s*(?:can|could|would|will) you\s+/i, ' ');
  t = t.replace(/^\s*(?:set|add|create|make)\s+(?:a|me a|an)?\s*reminder\s*(?:for me)?\s*(?:to|about|that|for)?\s*/i, ' ');
  t = t.replace(/^\s*remind me\s*(?:to|about|that|of)?\s*/i, ' ');
  t = t.replace(/^\s*reminder\s*[:,-]?\s*(?:to)?\s*/i, ' ');
  // Korean endings: "...하라고 알려 줘", "... 알림 설정해 줘", "...리마인드 해줘"
  const END = '(?:꼭\\s*)?(?:알려\\s?줘요?|알려\\s?주세요|알려\\s?줄래\\??|알림\\s?(?:설정|맞춰|등록)?\\s?(?:해\\s?줘|해\\s?주세요|줘)|리마인드\\s?(?:해\\s?줘|해\\s?주세요)|상기시켜\\s?(?:줘|주세요)|리마인더\\s?(?:설정|등록)?\\s?(?:해\\s?줘|해\\s?주세요)?)\\s*[.!?]*\\s*$';
  t = t.replace(new RegExp('(\\S)하(?:라고|도록|게)\\s*' + END), '$1하기');
  t = t.replace(new RegExp('\\s*(?:라고|할 수 있게)?\\s*' + END), ' ');
  t = t.replace(/(\S)하라(?:고)?\s*$/, '$1하기');
  t = t.replace(/(\S)(?:하는 거|할 것|할 거)\s*$/, '$1하기');
  t = t.replace(/^\s*(?:에|에는|,)\s*/, ' ');
  t = t.replace(/\s(?:at|on|by|in)\s*$/i, ' ');
  t = t.replace(/\s+/g, ' ').trim().replace(/^[,.:;\-]+|[,.:;\-!?]+$/g, '').trim();
  t = t.replace(/^to\s+/i, '');
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}

/** "Today 3:00 PM", "Tomorrow 9:00", "Fri, Dec 12 9:00" style label. lang 'ko' gives "오늘 오후 3:00". */
export function whenLabel(date, time, lang, now = new Date()) {
  const n = kstParts(now); const ko = lang === 'ko';
  const [h, mi] = String(time || '09:00').split(':').map(Number);
  const t = ko ? `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${pad(mi)}` : `${h % 12 || 12}:${pad(mi)} ${h < 12 ? 'AM' : 'PM'}`;
  const diff = Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse(n.date + 'T00:00:00Z')) / 864e5);
  let d;
  if (diff === 0) d = ko ? '오늘' : 'Today';
  else if (diff === 1) d = ko ? '내일' : 'Tomorrow';
  else if (diff === -1) d = ko ? '어제' : 'Yesterday';
  else {
    const dt = new Date(date + 'T00:00:00Z'); const w = dt.getUTCDay();
    d = ko ? `${dt.getUTCMonth() + 1}월 ${dt.getUTCDate()}일 (${DOW_KO[w]})` : `${DOW_EN[w].slice(0, 3).replace(/^./, (c) => c.toUpperCase())}, ${MON_EN[dt.getUTCMonth()].replace(/^./, (c) => c.toUpperCase())} ${dt.getUTCDate()}`;
  }
  return `${d} ${t}`;
}
