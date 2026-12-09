/* Huguenot OS core: store, people, UI helpers, router and shell.
   Modules are classic scripts in /modules that call HHOS.register({...}).
   See README.md for the module contract. */
(function () {
  'use strict';
  const CFG = window.HHOS_CONFIG || {};
  const modules = [];
  const LS = 'hhos.';

  // ---------------------------------------------------------------- utils
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => ymd(new Date());
  const parseDay = (s) => { if (!s) return null; const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseDay(s) || new Date(); d.setDate(d.getDate() + n); return ymd(d); };
  const daysBetween = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 864e5);
  const MARK = '<span class="mark">' + '<svg class="logo" viewBox="0 0 297 477" aria-hidden="true"><path fill="currentColor" d="M144.8,449.48c-.12.81-2.08,10.54-2.39,9.84-.38-.88-2.29-8.17-2.35-9.3l-.72-12.14-.83-49.26c-.26-15.53-.45-29.81-.47-46.21l-11.78-1.79c-16.47-2.51-31.98-7.72-44.96-17.8-16.02-12.44-24.26-31.37-22.03-51.4,4.25-38.2,38.59-58.78,75.74-55.12.51-20.67-1.57-39.99-1.12-59.91-20.97-19.75-39.75-43.91-36.73-73.36,1.83-17.84,9.14-33.91,20.01-47.81,4.53-5.78,9.26-11.58,16.97-13.09,2.86-.17,7.05,3.35,9.17,5.54,11.47,11.83,19.01,26.69,20.65,43.23,1.97,19.88-10.2,32.87-10.61,38.88l-1.09,16.25c-.62,9.22-.27,18.43-.17,27.5,14.53,10.22,28.57,19.26,41.51,30.86,6.22,5.57,11.81,11.39,17.57,17.48,6.42,6.79,11.54,14.55,16.11,22.83,17.8,32.22,10.62,73.87-18.55,96.16-17.51,13.38-38.54,19.54-60.55,20.9l-.98,9.32-.7,46.52-1.33,46.37-.39,5.53ZM144.33,77.9c7.79,1.55,9.36,13.82,8.86,24.58,10.6-18.54,3.24-43.63-11.41-59.22-3.8-4.05-8.94-8.31-14.75-8.04-13.67.63-35.05,41.72-14.69,77.42,5.56,9.74,12.47,17.68,20.51,25.69.16-9.29.4-17.48-.18-26.23l-.73-11.13c-.79-11.97,3.32-24.88,12.39-23.07ZM147.03,112.21l-1.56-8.71c-.21-1.2-3.37-3.34-3.97-2.31-.99,1.71-2.52,5.16-2.51,6.8l.11,16.19c3.33-3.44,6.31-6.74,7.92-11.97ZM143.44,129.46c1.9-4.6,2.56-6.3,3.48-10.74l-7.13,7.84,3.65,2.9ZM149.14,251.61l-.62,46.92-.54,34.63c38.32-2.45,61.29-29.04,64.67-66.67,1.93-21.51-9.72-43.8-24.17-60.05-6.73-7.57-13.61-14.95-21.35-21.44l-15.87-13.3-.74,27.85c-.18,6.8-.55,13.29-.45,20.49,17.58,7.95,30.85,23.35,32.85,42.83,1.74,16.96-6.38,34.42-22.01,41.33,13.95-13.72,17.09-31.22,9.96-48.97-4.86-8.23-12.05-14.4-20.68-18.64l-1.04,15.01ZM137.01,333.08l-.53-47.49-.67-44.54-1.03-8.08c-17.7-.93-32.03,2.39-43.57,16.38-8.01,9.72-10.37,22.54-8.77,35.07,3.63,28.34,26.23,47.03,54.56,48.65Z"/></svg>' + '</span>';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtDate(s, opts) {
    if (!s) return '';
    const ko = window.HHOS_I18N && window.HHOS_I18N.lang === 'ko';
    if (String(s).length > 10) { const d = new Date(s); return (ko ? (d.getMonth() + 1) + '월 ' + d.getDate() + '일' : MON[d.getMonth()] + ' ' + d.getDate()) + (opts && opts.time ? (ko ? ' ' : ', ') + pad(d.getHours()) + ':' + pad(d.getMinutes()) : ''); }
    const d = parseDay(s); const other = d.getFullYear() !== new Date().getFullYear();
    if (ko) return (other ? d.getFullYear() + '년 ' : '') + (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
    return MON[d.getMonth()] + ' ' + d.getDate() + (other ? ' ' + d.getFullYear() : '');
  }
  function relDay(s) {
    if (!s) return '';
    const n = daysBetween(today(), s);
    if (window.HHOS_I18N && window.HHOS_I18N.lang === 'ko') {
      if (n === 0) return '오늘'; if (n === 1) return '내일'; if (n === -1) return '어제';
      if (n < 0) return Math.abs(n) + '일 지남';
      if (n < 7) return '일월화수목금토'[parseDay(s).getDay()] + '요일';
      return fmtDate(s);
    }
    if (n === 0) return 'Today'; if (n === 1) return 'Tomorrow'; if (n === -1) return 'Yesterday';
    if (n < 0) return Math.abs(n) + 'd overdue';
    if (n < 7) return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][parseDay(s).getDay()];
    return fmtDate(s);
  }
  function timeAgo(iso) {
    if (!iso) return '';
    const s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + 'm ago';
    if (s < 86400) return Math.floor(s / 3600) + 'h ago'; if (s < 604800) return Math.floor(s / 86400) + 'd ago';
    return fmtDate(iso);
  }
  const krw = (n) => (n == null || n === '' || isNaN(n) ? '' : '₩' + Math.round(Number(n)).toLocaleString('ko-KR'));
  const safeUrl = (u) => (/^https:\/\//i.test(String(u || '')) ? String(u) : '');

  // ---------------------------------------------------------------- store
  const cache = new Map();
  const listeners = new Map();
  let sb = null; // supabase client
  // Practice mode (tutorials): writes stay in memory only and are thrown away when it ends.
  let practice = false;
  // Copies of the listener sets: a listener that subscribes again while it runs must not run again in the same emit (that looped forever).
  const emit = (coll) => { Array.from(listeners.get(coll) || []).forEach((f) => { try { f(); } catch (e) { console.error(e); } }); Array.from(listeners.get('*') || []).forEach((f) => f(coll)); };
  function lsRead(coll) { try { return JSON.parse(localStorage.getItem(LS + coll) || '[]'); } catch { return []; } }
  function lsWrite(coll) {
    try { localStorage.setItem(LS + coll, JSON.stringify(cache.get(coll) || [])); }
    catch (e) { toast('This browser is out of storage. Remove large files or connect Supabase.', 'bad'); }
  }
  function fail(msg) { toast('Not saved: ' + msg, 'bad'); }

  const store = {
    get mode() { return sb ? 'supabase' : 'local'; },
    list(coll) {
      if (!cache.has(coll)) cache.set(coll, sb ? [] : lsRead(coll));
      return cache.get(coll);
    },
    get(coll, id) { if (!id) return null; return store.list(coll).find((r) => r.id === id) || null; },
    /** Save a row. opts.raw skips permission hooks, ownership stamps and notifications (restore, sample data). */
    put(coll, row, opts) {
      opts = opts || {};
      if (account && account.role === 'viewer') { toast('Your account is read-only', 'bad'); return Object.assign({}, row); }
      const rows = store.list(coll);
      const now = new Date().toISOString();
      const existing = row.id ? rows.find((r) => r.id === row.id) : null;
      if (!opts.raw) {
        row = Object.assign({}, row);
        if (!existing && row.createdBy == null && !NO_STAMP.includes(coll)) row.createdBy = me();
        row = proposeIfNeeded(coll, existing, row);
        const why = blockedReason(coll, existing, row);
        if (why) { toastOnce(why); return existing ? Object.assign({}, existing) : Object.assign({}, row); }
      }
      const saved = Object.assign({}, existing || { createdAt: now }, row, { id: row.id || uid(), updatedAt: now });
      cache.set(coll, existing ? rows.map((r) => (r.id === saved.id ? saved : r)) : rows.concat([saved]));
      emit(coll);
      const undo = () => { const cur = store.list(coll); cache.set(coll, existing ? cur.map((r) => (r.id === saved.id ? existing : r)) : cur.filter((r) => r.id !== saved.id)); emit(coll); };
      if (practice) { /* practice: memory only */ } else if (sb) {
        const { id, ...data } = saved;
        sb.from('records').upsert({ coll, id, data, updated_at: now }).then(({ error }) => { if (error) { undo(); fail(friendlyError(error.message)); } });
      } else lsWrite(coll);
      if (!opts.raw && !opts.quiet) { try { afterSave(coll, existing, saved); } catch (e) { console.error(e); } }
      return saved;
    },
    remove(coll, id, opts) {
      if (account && account.role === 'viewer') { toast('Your account is read-only', 'bad'); return; }
      const old = store.get(coll, id);
      if (!(opts && opts.raw) && old && !canChange(coll, old)) { toastOnce('Only ' + ownerText(old) + ' or an admin can delete this.'); return; }
      cache.set(coll, store.list(coll).filter((r) => r.id !== id));
      emit(coll);
      if (practice) { /* practice: memory only */ } else if (sb) sb.from('records').delete().eq('coll', coll).eq('id', id).then(({ error }) => { if (error) { if (old) { cache.set(coll, store.list(coll).concat([old])); emit(coll); } fail(friendlyError(error.message)); } });
      else lsWrite(coll);
      if (old && !(opts && opts.raw)) { try { afterRemove(coll, old); } catch (e) { console.error(e); } }
    },
    /** Drop rows from this browser only, with no server call: for rows the server no longer lets you see,
        such as a private channel you just left. */
    /** Add or refresh rows read from the server outside the normal load, with no save: for example the
        history of a private channel someone just invited you to. */
    learn(coll, rows) {
      const cur = store.list(coll); const byId = new Map(cur.map((r) => [r.id, r]));
      rows.forEach((r) => byId.set(r.id, r));
      cache.set(coll, Array.from(byId.values())); emit(coll);
    },
    forget(coll, ids) { const set = new Set([].concat(ids)); cache.set(coll, store.list(coll).filter((r) => !set.has(r.id))); emit(coll); },
    /** Subscribe to changes in one collection ('*' = any). Returns an unsubscribe function. */
    on(coll, fn) {
      if (!listeners.has(coll)) listeners.set(coll, new Set());
      listeners.get(coll).add(fn);
      return () => listeners.get(coll).delete(fn);
    },
    collections() {
      if (sb) return Array.from(cache.keys());
      const out = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(LS) && k !== LS + 'me' && !k.startsWith(LS + '_')) out.push(k.slice(LS.length)); }
      return out;
    },
    exportAll() { const o = {}; store.collections().forEach((c) => (o[c] = store.list(c))); return o; },
    /** Practice mode for tutorials. start(): from now on nothing is saved. end(): drop every practice
        change and read the real data again (Supabase or this browser). */
    practice: {
      get on() { return practice; },
      start() { practice = true; },
      async end() {
        if (!practice) return;
        const colls = Array.from(cache.keys());
        if (sb) {
          const fresh = new Map(); let from = 0; const size = 1000;
          try {
            for (;;) {
              const { data, error } = await sb.from('records').select('coll,id,data').range(from, from + size - 1);
              if (error) throw error;
              data.forEach((r) => { if (!fresh.has(r.coll)) fresh.set(r.coll, []); fresh.get(r.coll).push(Object.assign({}, r.data, { id: r.id })); });
              if (data.length < size) break;
              from += size;
            }
          } catch (e) { practice = false; toast('Could not reload team data. Reload the page.', 'bad'); return; }
          practice = false;
          new Set(colls.concat(Array.from(fresh.keys()))).forEach((c) => { cache.set(c, fresh.get(c) || []); emit(c); });
        } else {
          practice = false;
          colls.forEach((c) => { cache.set(c, lsRead(c)); emit(c); });
        }
      },
    },
  };

  window.addEventListener('storage', (e) => {
    if (sb || practice || !e.key || !e.key.startsWith(LS)) return;
    const coll = e.key.slice(LS.length);
    if (cache.has(coll)) { cache.set(coll, lsRead(coll)); emit(coll); }
  });

  async function connectSupabase() {
    if (!CFG.supabaseUrl || !CFG.supabaseAnonKey) return false;
    await new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'app/vendor/supabase-2.88.0.js';
      s.onload = res; s.onerror = () => rej(new Error('Could not load Supabase'));
      document.head.appendChild(s);
    });
    sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
    return true;
  }
  async function loadAllFromSupabase() {
    let from = 0; const size = 1000;
    for (;;) {
      const { data, error } = await sb.from('records').select('coll,id,data').range(from, from + size - 1);
      if (error) throw error;
      data.forEach((r) => { if (!cache.has(r.coll)) cache.set(r.coll, []); cache.get(r.coll).push(Object.assign({}, r.data, { id: r.id })); });
      if (data.length < size) break;
      from += size;
    }
    sb.channel('records').on('postgres_changes', { event: '*', schema: 'public', table: 'records' }, (p) => {
      const rec = p.eventType === 'DELETE' ? p.old : p.new;
      if (!rec || !rec.coll) return;
      const rows = store.list(rec.coll);
      if (p.eventType === 'DELETE') cache.set(rec.coll, rows.filter((r) => r.id !== rec.id));
      else {
        const row = Object.assign({}, rec.data, { id: rec.id });
        const i = rows.findIndex((r) => r.id === row.id);
        if (i >= 0 && rows[i].updatedAt === row.updatedAt) return;
        cache.set(rec.coll, i >= 0 ? rows.map((r, j) => (j === i ? row : r)) : rows.concat([row]));
      }
      emit(rec.coll);
    }).subscribe();
  }

  // ---------------------------------------------------------------- people
  const COLORS = ['#2f6fb0', '#2f8a5f', '#a8781c', '#b5473a', '#6f4fa0', '#12808a', '#b0476f', '#4f5b66'];
  // One colour per person, everywhere. Fixed for the core team so it never drifts with stored data.
  const PERSON_COLOR = { gscho: '#b5473a', jwsong: '#2f6fb0', sklee: '#2f8a5f', cspark: '#a8781c', jack: '#6f4fa0' };
  function personColor(id) { const p = person(id); if (PERSON_COLOR[id]) return PERSON_COLOR[id]; if (p && /^#[0-9a-f]{6}$/i.test(p.color || '')) return p.color; const i = people().findIndex((x) => x.id === id); return COLORS[(i < 0 ? 7 : i) % COLORS.length]; }
  const DEFAULT_PEOPLE = [
    { id: 'gscho', name: 'Gwangsu Cho', ko: '조광수', role: 'Sales & Management', company: 'Huguenot Healthcare', color: '#b5473a', email: '' },
    { id: 'jwsong', name: 'Jungwoo Song', ko: '송정우', role: 'Business Development & Strategy', company: 'Huguenot Healthcare', color: '#2f6fb0', email: '' },
    { id: 'sklee', name: 'Sunkyung Lee', ko: '이선경', role: 'Distribution Operations', company: 'Huguenot Healthcare', color: '#2f8a5f', email: '', note: 'Joins late Jan or Feb 2027' },
    { id: 'cspark', name: 'Changsoo Park', ko: '박창수', role: 'Logistics & Marketing Operations', company: 'Huguenot Healthcare', color: '#a8781c', email: '', note: 'Joins 9 Dec 2026' },
    { id: 'jack', name: 'Jack', ko: '', role: 'Creative Director', company: 'External', color: '#6f4fa0', email: '' },
  ];
  function people() { const p = store.list('people'); return p.length ? p.slice().sort((a, b) => (a.order || 0) - (b.order || 0)) : DEFAULT_PEOPLE; }
  function person(id) { return people().find((p) => p.id === id); }
  // 'ai' is the system actor behind AI suggestions and imported notes (modules/ai.js, supabase/functions).
  function personName(id, short) { if (id === 'ai') return 'AI'; const p = person(id); if (!p) return id ? String(id) : 'Unassigned'; if (p.ko && window.HHOS_I18N && window.HHOS_I18N.lang === 'ko') return p.ko; return short ? p.name.split(' ')[0] : p.name + (p.ko ? ' ' + p.ko : ''); }
  function avatar(id, cls) {
    if (id === 'ai') return '<span class="avatar ai ' + (cls || '') + '" title="AI">' + icon('spark', 13) + '</span>';
    const p = person(id);
    if (!p) return '<span class="avatar ' + (cls || '') + '" style="background:none;color:var(--muted);box-shadow:inset 0 0 0 1px var(--line)" title="Unassigned">?</span>';
    const ini = p.ko ? p.ko.slice(0, 1) : p.name.split(' ').map((w) => w[0]).join('').slice(0, 2);
    return '<span class="avatar ' + (cls || '') + '" title="' + esc(p.name) + '" style="--pc:' + personColor(id) + '">' + esc(ini) + '</span>';
  }
  let authEmail = null;
  let account = null; // { email, person_id, role } from public.members when signed in
  function me() {
    if (account) return account.person_id;
    try { return localStorage.getItem(LS + 'me') || 'jack'; } catch { return 'jack'; }
  }
  function setMe(id) { try { localStorage.setItem(LS + 'me', id); } catch {} render(); bell(); }
  function personOptions(sel, allowNone) {
    return (allowNone ? '<option value="">Unassigned</option>' : '') + people().map((p) => '<option value="' + esc(p.id) + '"' + (p.id === sel ? ' selected' : '') + '>' + esc(p.ko && window.HHOS_I18N && window.HHOS_I18N.lang === 'ko' ? p.ko : p.name + (p.ko ? ' ' + p.ko : '')) + '</option>').join('');
  }

  // ---------------------------------------------------------------- icons (lucide, MIT)
  const ICONS = {
    learn: '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/>',
    home: '<path d="M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
    check: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    board: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    notes: '<path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8z"/><path d="M15 3v5h6M7 13h10M7 17h6"/>',
    folder: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z"/>',
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    crm: '<path d="M2 21a8 8 0 0 1 13.3-6"/><circle cx="10" cy="8" r="5"/><path d="M19 16v6M22 19h-6"/>',
    invoice: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8M12 17.5v-11"/>',
    settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    tick: '<path d="M20 6 9 17l-5-5"/>',
    clip: '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
    file: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5z"/><path d="M14 2v6h6"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    hash: '<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>',
    roles: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    pulse: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    dot: '<circle cx="12" cy="12" r="4"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    activity: '<path d="M12 8v4l3 3"/><circle cx="12" cy="12" r="10"/>',
    chev: '<path d="m9 18 6-6-6-6"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    arrow: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    spark: '<path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9z"/><path d="M19 3v4M17 5h4"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
  };
  const icon = (name, size) => '<svg width="' + (size || 18) + '" height="' + (size || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.dot) + '</svg>';

  // ---------------------------------------------------------------- toast + modal
  function toast(msg, kind) {
    let box = document.querySelector('.toasts');
    if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); document.body.appendChild(box); }
    const t = document.createElement('div'); t.className = 'toast ' + (kind || ''); t.textContent = msg; box.appendChild(t);
    setTimeout(() => t.remove(), kind === 'bad' ? 6000 : 3200);
  }
  /** modal({title, body: html, onSave(form) -> false keeps open, saveLabel, onDelete, wide, footer}) */
  function modal(o) {
    const ov = document.createElement('div'); ov.className = 'overlay';
    ov.innerHTML = '<form class="modal' + (o.wide ? ' wide' : '') + '" role="dialog" aria-modal="true"><header><h2></h2><button type="button" class="btn ghost icon" data-x aria-label="Close">' + icon('x') + '</button></header><div class="body">' + (o.body || '') + '</div><footer>' +
      (o.onDelete ? '<button type="button" class="btn danger" data-del>Delete</button>' : '') + (o.footer || '') + '<span class="sp"></span><button type="button" class="btn" data-x>' + (o.onSave ? 'Cancel' : 'Close') + '</button>' + (o.onSave ? '<button class="btn primary" type="submit">' + esc(o.saveLabel || 'Save') + '</button>' : '') + '</footer></form>';
    ov.querySelector('h2').textContent = o.title || '';
    const form = ov.querySelector('form');
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); if (o.onClose) o.onClose(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
    ov.querySelectorAll('[data-x]').forEach((b) => (b.onclick = close));
    form.onsubmit = (e) => { e.preventDefault(); if (o.onSave && o.onSave(form) === false) return; close(); };
    const del = ov.querySelector('[data-del]');
    if (del) {
      let armed = false;
      del.onclick = () => { if (!armed) { armed = true; del.textContent = 'Click again to delete'; return; } o.onDelete(); close(); };
    }
    document.body.appendChild(ov);
    const first = form.querySelector('.body input, .body textarea, .body select'); if (first) first.focus();
    if (o.onOpen) o.onOpen(form, close);
    return { el: ov, form, close };
  }
  function formData(form) {
    const o = {};
    form.querySelectorAll('[name]').forEach((el) => {
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else if (el.type === 'number') o[el.name] = el.value === '' ? null : Number(el.value);
      else if (el.multiple) o[el.name] = Array.from(el.selectedOptions).map((x) => x.value);
      else o[el.name] = el.value.trim();
    });
    return o;
  }
  /** One confirm button that needs two clicks; no browser dialogs. */
  function confirmBtn(btn, fn, label) {
    let armed = false; const orig = btn.textContent;
    btn.addEventListener('click', () => { if (!armed) { armed = true; btn.textContent = label || 'Click again to confirm'; setTimeout(() => { armed = false; btn.textContent = orig; }, 3000); return; } fn(); });
  }

  // ---------------------------------------------------------------- tasks (shared by every module)
  const POINTS = !!CFG.storyPoints;
  // Sprints are optional (Jack, 7 Dec 2026): off by default so boards show every task. Sprint data is kept; set sprints: true in config.js to bring them back.
  const SPRINTS = !!CFG.sprints;
  /** Weight of a task in progress bars: its story points when enabled, otherwise 1 (count tasks). */
  const taskWeight = (t) => (POINTS ? (t.points == null || t.points === '' ? 1 : Number(t.points)) : 1);
  const STATUSES = [['backlog', 'Backlog'], ['todo', 'To do'], ['doing', 'In progress'], ['review', 'Review'], ['done', 'Done']];
  const PRIOS = [['urgent', 'Urgent'], ['high', 'High'], ['med', 'Medium'], ['low', 'Low']];
  function addTask(t) {
    return store.put('tasks', Object.assign({ status: 'todo', priority: 'med', assignee: me(), createdBy: me() }, t));
  }
  function statusPill(s) {
    const map = { backlog: '', todo: '', doing: 'info', review: 'violet', done: 'ok' };
    const l = (STATUSES.find((x) => x[0] === s) || [s, s])[1];
    return '<span class="pill ' + (map[s] || '') + '">' + esc(l) + '</span>';
  }
  // Task times (9 Dec 2026): a task has a due date and may have a start time, an end time and a duration.
  //   startTime / endTime 'HH:MM' (KST, same day as due), duration in minutes. With no start time, duration is an
  //   estimate. End is kept in step with start + duration everywhere a task is saved (form, calendar drag, resize).
  const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
  const toMin = (t) => (TIME_RE.test(String(t || '')) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null);
  const fromMin = (m) => { m = Math.max(0, Math.min(1439, Math.round(m))); return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };
  /** { start, end, dur } in minutes from midnight (start/end null when the task has no time). */
  function taskTime(t) {
    const s = toMin(t && t.startTime); const e = toMin(t && t.endTime);
    let dur = t && Number(t.duration) > 0 ? Number(t.duration) : null;
    if (s == null) return { start: null, end: null, dur };
    if (e != null && e > s) dur = e - s;
    if (!dur) dur = 60;
    return { start: s, end: Math.min(1439, s + dur), dur };
  }
  function fmtDur(min) {
    min = Math.round(Number(min) || 0); if (!min) return '';
    const h = Math.floor(min / 60), m = min % 60;
    return tr((h ? h + 'h' : '') + (h && m ? ' ' : '') + (m ? m + 'm' : ''), (h ? h + '시간' : '') + (h && m ? ' ' : '') + (m ? m + '분' : ''));
  }
  /** "14:00–15:30" for a timed task, '' otherwise. */
  function timeRange(t) { const x = taskTime(t); return x.start == null ? '' : fromMin(x.start) + '–' + fromMin(x.end); }
  function dueHtml(t) {
    if (!t.due) return '';
    const n = daysBetween(today(), t.due); const cls = t.status !== 'done' && n < 0 ? 'over' : n === 0 && t.status !== 'done' ? 'today' : '';
    const tm = TIME_RE.test(t.startTime || '') ? ' ' + t.startTime : '';
    return '<span class="due ' + cls + '">' + esc((t.status === 'done' ? fmtDate(t.due) : relDay(t.due)) + tm) + '</span>';
  }
  /** Toast with an Undo button. */
  function toastUndo(msg, undo) {
    toast(msg);
    const box = document.querySelector('.toasts'); const t = box && box.lastElementChild; if (!t || !undo) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'toast-undo'; b.textContent = tr('Undo', '되돌리기');
    b.onclick = () => { t.remove(); undo(); }; t.appendChild(b);
  }
  /** Change a task's date and time (calendar and list drag). Respects ownership and tells the owner. */
  function reschedule(id, patch, opts) {
    const t = store.get('tasks', id); if (!t) return null;
    if (!canEdit(t)) { toastOnce(tr('This task belongs to ' + ownerText(t) + '. Only they or an admin can change it.', '이 작업은 ' + ownerText(t) + '의 작업입니다. 본인이나 관리자만 바꿀 수 있습니다.')); return null; }
    const before = { due: t.due || '', startTime: t.startTime || '', endTime: t.endTime || '', duration: t.duration == null ? null : t.duration };
    const row = Object.assign({ id }, patch);
    if ('due' in row && !row.due) { row.startTime = ''; row.endTime = ''; }
    if ('startTime' in row && !row.startTime) row.endTime = '';
    const same = Object.keys(row).every((k) => k === 'id' || String(row[k] == null ? '' : row[k]) === String(before[k] == null ? '' : before[k]));
    if (same) return t;
    const saved = store.put('tasks', row);
    if (!(opts && opts.silent)) {
      const n = saved.due ? daysBetween(today(), saved.due) : null;
      const when = (saved.due ? (n >= -1 && n < 7 ? relDay(saved.due) + (n > 1 ? ' ' + fmtDate(saved.due) : '') : fmtDate(saved.due)) : tr('No date', '날짜 없음')) + (saved.startTime ? ' ' + saved.startTime : '');
      toastUndo(tr('Moved to ', '옮김: ') + when, () => store.put('tasks', Object.assign({ id }, before)));
    }
    return saved;
  }
  function taskRow(t, opts) {
    opts = opts || {};
    const proj = t.projectId ? store.get('projects', t.projectId) : null;
    return '<div class="trow' + (t.status === 'done' ? ' done' : '') + '" data-task="' + esc(t.id) + '"><input type="checkbox" data-done ' + (t.status === 'done' ? 'checked' : '') + ' aria-label="Mark done"><span class="prio ' + esc(t.priority || 'low') + '" title="' + esc(t.priority || '') + ' priority"></span><span class="t">' + esc(t.title) + '</span><span class="meta">' +
      (proj && !opts.noProject ? '<span class="pill">' + (proj.color ? '<i class="pdot" style="background:' + esc(proj.color) + '"></i>' : '') + esc(proj.name) + '</span>' : '') + (t.link && t.link.module ? '<span class="pill info">' + esc(t.link.label || t.link.module) + '</span>' : '') + (t.proposedAssignee ? '<span class="pill warn" title="Waiting for them to accept">' + (t.proposedAssignee === me() ? 'Asked to you' : 'Asked: ' + esc(personName(t.proposedAssignee, true))) + '</span>' : '') + (opts.status ? statusPill(t.status) : '') + (window.HHOS_FILES ? window.HHOS_FILES.badge(t.id) : '') + dueHtml(t) + (opts.noAvatar ? '' : avatar(t.assignee)) + '</span></div>';
  }
  /** Wire clicks on task rows inside el. */
  function bindTaskRows(el) {
    el.querySelectorAll('[data-task]').forEach((row) => {
      const id = row.getAttribute('data-task');
      const cb = row.querySelector('[data-done]');
      if (cb) { cb.onclick = (e) => { e.stopPropagation(); const t = store.get('tasks', id); if (t && !canEdit(t)) { cb.checked = t.status === 'done'; toastOnce('This task belongs to ' + ownerText(t) + '. Only they or an admin can change it.'); return; } if (t) store.put('tasks', { id, status: cb.checked ? 'done' : (t.prevStatus || 'todo'), prevStatus: t.status, doneAt: cb.checked ? new Date().toISOString() : null }); }; }
      row.addEventListener('click', (e) => { if (e.target.closest('[data-done]')) return; taskModal(store.get('tasks', id)); });
    });
    if (window.HHOS_DRAG) window.HHOS_DRAG.taskRows(el);
  }
  /** Open a task: an existing one shows its read-only view first, a new one opens the form. */
  function taskModal(t, defaults) { return t && t.id && store.get('tasks', t.id) ? taskView(t) : taskEdit(t && t.id ? null : t, defaults); }
  const DURS = [15, 30, 45, 60, 90, 120, 180, 240, 360, 480];
  /** Make the time fields of formData consistent. Returns false (and says why) when they cannot be saved. */
  function normTime(d) {
    d.duration = d.duration ? Number(d.duration) : null;
    if (!d.startTime) { d.endTime = ''; return d; }
    if (!d.due) { toast(tr('Pick a due date for a task with a start time', '시작 시간이 있는 작업은 마감일을 골라 주세요'), 'bad'); return false; }
    const s = toMin(d.startTime), e = toMin(d.endTime);
    if (e != null && e <= s) { toast(tr('The end time must be after the start time', '종료 시간은 시작 시간보다 늦어야 합니다'), 'bad'); return false; }
    if (e != null) d.duration = e - s;
    else { if (!d.duration) d.duration = 60; d.endTime = fromMin(s + d.duration); d.duration = toMin(d.endTime) - s; }
    return d;
  }
  /** Keep start, end and duration in step while the form is filled in. */
  function wireTime(form) {
    const st = form.querySelector('[name=startTime]'), en = form.querySelector('[name=endTime]'), du = form.querySelector('[name=duration]'), h = form.querySelector('[data-twh]');
    if (!st) return;
    const setDur = (m) => { if (!m) return; if (!Array.from(du.options).some((o) => Number(o.value) === m)) { const o = document.createElement('option'); o.value = m; o.textContent = fmtDur(m); du.appendChild(o); } du.value = String(m); };
    const hint = () => {
      en.disabled = !st.value;
      h.textContent = !st.value ? (du.value ? tr('No start time: the duration is an estimate of the work.', '시작 시간이 없으면 소요 시간은 예상 작업 시간입니다.') : tr('Add a start time to put this task in the week and day calendar.', '시작 시간을 넣으면 주간·일간 캘린더에 표시됩니다.')) : '';
    };
    st.addEventListener('change', () => { const s = toMin(st.value); if (s == null) { hint(); return; } const d = Number(du.value) || 60; en.value = fromMin(s + d); setDur(toMin(en.value) - s); hint(); });
    en.addEventListener('change', () => { const s = toMin(st.value), e = toMin(en.value); if (s != null && e != null && e > s) setDur(e - s); });
    du.addEventListener('change', () => { const s = toMin(st.value); if (s != null && du.value) en.value = fromMin(s + Number(du.value)); });
    hint();
  }
  function taskEdit(t, defaults) {
    t = t || Object.assign({ status: 'todo', priority: 'med', assignee: me() }, defaults || {});
    const projects = store.list('projects');
    const sprints = store.list('sprints').filter((s) => !t.projectId || s.projectId === t.projectId);
    const goals = store.list('goals');
    const comments = (t.comments || []).map((c) => '<div style="padding:8px 0;border-top:1px solid var(--line)"><div class="row small">' + avatar(c.by) + '<b>' + esc(personName(c.by, true)) + '</b><span class="muted">' + esc(timeAgo(c.at)) + '</span></div><div style="white-space:pre-wrap;margin-top:4px">' + mentionHtml(esc(c.text)) + '</div></div>').join('');
    const editable = !t.id || canEdit(t);
    // New tasks show the four fields people fill in; the rest waits behind More options.
    const moreOpen = !!t.id && !!(t.sprintId || t.goalId || t.teamId || (t.priority && t.priority !== 'med') || (t.status && t.status !== 'todo'));
    const askedMe = t.id && t.proposedAssignee === me();
    const note = askedMe
      ? '<div class="tnote"><span><b>' + esc(personName(t.proposedBy, true)) + '</b> asks you to take this task.</span><button type="button" class="btn sm primary" data-acc>Accept</button><button type="button" class="btn sm" data-dec>Decline</button></div>'
      : t.proposedAssignee ? '<div class="tnote info"><span>Waiting for <b>' + esc(personName(t.proposedAssignee, true)) + '</b> to accept. It stays with ' + esc(t.assignee ? personName(t.assignee, true) : 'nobody') + ' until then.</span></div>'
      : !editable ? '<div class="tnote info"><span>This task belongs to ' + esc(ownerText(t)) + '. You can comment; only they or an admin can change it.</span></div>' : '';
    const body = note + '<div class="form"><fieldset style="display:contents"' + (editable ? '' : ' disabled') + '>' +
      '<div class="field full"><label>Task</label><input name="title" required value="' + esc(t.title || '') + '" placeholder="What needs to be done?"></div>' +
      '<div class="field"><label>Assignee</label><select name="assignee">' + personOptions(t.proposedAssignee && t.proposedBy === me() ? t.proposedAssignee : t.assignee, true) + '</select><small class="muted" data-hint></small></div>' +
      '<div class="field"><label>Project</label><select name="projectId"><option value="">No project</option>' + projects.map((p) => '<option value="' + esc(p.id) + '"' + (p.id === t.projectId ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></div>' +
      '<div class="field full twhen"><div class="twhen-g">' +
        '<div class="field"><label>Due date</label><input type="date" name="due" value="' + esc(t.due || '') + '"></div>' +
        '<div class="field"><label>' + esc(tr('Start time', '시작 시간')) + '</label><input type="time" step="900" name="startTime" value="' + esc(t.startTime || '') + '"></div>' +
        '<div class="field"><label>' + esc(tr('End time', '종료 시간')) + '</label><input type="time" step="900" name="endTime" value="' + esc(t.startTime ? t.endTime || '' : '') + '"></div>' +
        '<div class="field"><label>' + esc(tr('Duration', '소요 시간')) + '</label><select name="duration"><option value="">' + esc(tr('Not set', '없음')) + '</option>' + DURS.concat(t.duration && !DURS.includes(Number(t.duration)) ? [Number(t.duration)] : []).sort((a, b) => a - b).map((m) => '<option value="' + m + '"' + (Number(t.duration) === m ? ' selected' : '') + '>' + esc(fmtDur(m)) + '</option>').join('') + '</select></div>' +
      '</div><small class="muted" data-twh></small></div>' +
      '<div class="field full"><label>Details</label><textarea name="description" style="min-height:64px" placeholder="Notes, links, what done looks like">' + esc(t.description || '') + '</textarea></div>' +
      '<details class="more"' + (moreOpen ? ' open' : '') + '><summary>More options <span class="muted">status, priority, sprint, team, goal</span></summary><div class="form">' +
      '<div class="field"><label>Status</label><select name="status">' + STATUSES.map(([v, l]) => '<option value="' + v + '"' + (t.status === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div>' +
      '<div class="field"><label>Priority</label><select name="priority">' + PRIOS.map(([v, l]) => '<option value="' + v + '"' + (t.priority === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div>' +
      (SPRINTS ?       '<div class="field"><label>Sprint</label><select name="sprintId"><option value="">Backlog (no sprint)</option>' + sprints.filter((s) => s.status !== 'done' || s.id === t.sprintId).map((s) => '<option value="' + esc(s.id) + '"' + (s.id === t.sprintId ? ' selected' : '') + '>' + esc(s.name) + '</option>').join('') + '</select></div>' : '<input type="hidden" name="sprintId" value="' + esc(t.sprintId || '') + '">') +
      (POINTS ? '<div class="field"><label>Story points</label><input type="number" min="0" step="1" name="points" value="' + esc(t.points == null ? '' : t.points) + '"></div>' : '') +
      (teams.list().length ? '<div class="field"><label>Team</label><select name="teamId">' + teams.options(t.teamId, 'Same as its project') + '</select></div>' : '') +
      '<div class="field"><label>Supports goal</label><select name="goalId"><option value="">None</option>' + goals.map((g) => '<option value="' + esc(g.id) + '"' + (g.id === t.goalId ? ' selected' : '') + '>' + esc(g.title) + '</option>').join('') + '</select></div>' +
      '</div></details></fieldset>' +
      (window.HHOS_FILES ? '<div class="field full tf" data-tf></div>' : '') +
      (t.id ? '<div class="field full"><label>Comments</label>' + (comments || '<div class="muted small">No comments yet.</div>') + '<textarea name="_comment" placeholder="Add a comment. Type @ to mention someone." style="min-height:60px;margin-top:6px"></textarea></div>' : '') +
      (t.link && t.link.module ? '<div class="field full"><span>Linked to</span><a href="#' + esc(t.link.module) + '/' + esc(t.link.id || '') + '" class="btn sm" data-x style="align-self:flex-start">' + esc(t.link.label || t.link.module) + '</a></div>' : '') +
      '</div>';
    modal({
      title: t.id ? 'Edit task' : 'New task', body, wide: true,
      onSave(form) {
        const d = formData(form); const c = d._comment; delete d._comment;
        if (!editable) {
          if (c) { store.put('tasks', { id: t.id, comments: (t.comments || []).concat([{ by: me(), at: new Date().toISOString(), text: c }]) }); toast('Comment added'); }
          return;
        }
        if (!d.title) return false;
        const tn = normTime(d); if (tn === false) return false;
        // Re-picking the person already asked keeps the request as it is.
        if (t.proposedAssignee && d.assignee === t.proposedAssignee) d.assignee = t.assignee || '';
        const row = Object.assign({}, t, d);
        if (c) row.comments = (t.comments || []).concat([{ by: me(), at: new Date().toISOString(), text: c }]);
        if (d.status === 'done' && t.status !== 'done') row.doneAt = new Date().toISOString();
        if (!t.id) row.createdBy = me();
        const saved = store.put('tasks', row);
        if (!t.id && window.HHOS_FILES) window.HHOS_FILES.flush(form, saved);
        if (saved.proposedAssignee && saved.proposedAssignee !== t.proposedAssignee) toast('Sent to ' + personName(saved.proposedAssignee, true) + ' to accept');
        else toast(t.id ? 'Task saved' : 'Task added');
      },
      saveLabel: editable ? 'Save' : 'Add comment',
      footer: t.id && window.HHOS_REMIND ? '<button type="button" class="btn" data-remind>' + icon('bell', 15) + ' Remind me</button>' : '',
      onDelete: t.id && editable ? () => { store.remove('tasks', t.id); if (window.HHOS_FILES) window.HHOS_FILES.dropTask(t.id); toast('Task deleted'); } : null,
      onOpen(form, close) {
        const ct = form.querySelector('[name=_comment]'); if (ct) mentionPicker(ct);
        if (window.HHOS_FILES) window.HHOS_FILES.bind(form, t);
        const rb = form.querySelector('[data-remind]'); if (rb) rb.onclick = () => { close(); if (window.HHOS_ASK) window.HHOS_ASK.open({ tab: 'reminders', text: t.title, taskId: t.id }); };
        const acc = form.querySelector('[data-acc]'), dec = form.querySelector('[data-dec]');
        if (acc) acc.onclick = () => { notifs.respond(store.get('tasks', t.id), true); close(); };
        if (dec) dec.onclick = () => { notifs.respond(store.get('tasks', t.id), false); close(); };
        wireTime(form);
        const as = form.querySelector('[name=assignee]'), hint = form.querySelector('[data-hint]');
        const showHint = () => { hint.textContent = !isAdmin() && as.value && as.value !== me() && as.value !== (t.assignee || '') ? personName(as.value, true) + (t.id && t.assignee ? ' will be asked to accept. Until then it stays with ' + personName(t.assignee, true) + '.' : ' will be asked to accept. Until they do, it has no assignee.') : ''; };
        as.addEventListener('change', showHint); showHint();
        const ps = form.querySelector('[name=projectId]'), ss = form.querySelector('[name=sprintId]');
        if (SPRINTS) ps.onchange = () => { const list = store.list('sprints').filter((s) => s.projectId === ps.value && s.status !== 'done'); ss.innerHTML = '<option value="">Backlog (no sprint)</option>' + list.map((s) => '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>').join(''); };
        form.querySelectorAll('a[data-x]').forEach((a) => a.addEventListener('click', () => setTimeout(() => document.querySelector('.overlay')?.remove(), 0)));
      },
    });
  }

  /** Read-only view of a task: everything about it, with Mark done and Edit. Comments and files work here too. */
  function taskView(t0) {
    let t = store.get('tasks', t0.id) || t0;
    let off = null;
    const ov = modal({ title: tr('Task', '작업'), body: '', wide: true, onClose: () => { if (off) off(); off = null; } });
    const m = ov.el.querySelector('.modal'); m.classList.add('tv');
    const body = m.querySelector('.body'); const foot = m.querySelector('footer');
    const close = () => { if (m.isConnected) ov.close(); };
    const fact = (label, html) => html ? '<div class="tv-f"><dt>' + esc(label) + '</dt><dd>' + html + '</dd></div>' : '';
    const draw = () => {
      t = store.get('tasks', t.id); if (!t) { close(); return; }
      const editable = canEdit(t); const done = t.status === 'done';
      const proj = t.projectId ? store.get('projects', t.projectId) : null;
      const goal = t.goalId ? store.get('goals', t.goalId) : null;
      const spr = SPRINTS && t.sprintId ? store.get('sprints', t.sprintId) : null;
      const tt = taskTime(t);
      const askedMe = t.proposedAssignee === me();
      const n = t.due ? daysBetween(today(), t.due) : null;
      const late = t.due && !done && n < 0;
      const when = t.due ? '<b' + (late ? ' class="tv-late"' : '') + '>' + esc(fmtDate(t.due)) + '</b> <span class="muted">' + esc(relDay(t.due)) + '</span>' + (tt.start != null ? '<span class="tv-time">' + esc(timeRange(t)) + ' · ' + esc(fmtDur(tt.dur)) + '</span>' : tt.dur ? '<span class="tv-time muted">' + esc(tr('about ', '약 ') + fmtDur(tt.dur)) + '</span>' : '') : '<span class="muted">' + esc(tr('No due date', '마감일 없음')) + '</span>' + (tt.dur ? ' <span class="tv-time muted">' + esc(tr('about ', '약 ') + fmtDur(tt.dur)) + '</span>' : '');
      const note = askedMe
        ? '<div class="tnote"><span><b>' + esc(personName(t.proposedBy, true)) + '</b> ' + esc(tr('asks you to take this task.', '님이 이 작업을 맡아 달라고 요청했습니다.')) + '</span><button type="button" class="btn sm primary" data-acc>' + esc(tr('Accept', '수락')) + '</button><button type="button" class="btn sm" data-dec>' + esc(tr('Decline', '거절')) + '</button></div>'
        : t.proposedAssignee ? '<div class="tnote info"><span>' + esc(tr('Waiting for ' + personName(t.proposedAssignee, true) + ' to accept.', personName(t.proposedAssignee, true) + '님의 수락을 기다리는 중입니다.')) + '</span></div>' : '';
      const comments = (t.comments || []).map((c) => '<div class="tv-c">' + avatar(c.by) + '<div><div class="small"><b>' + esc(personName(c.by, true)) + '</b> <span class="muted">' + esc(timeAgo(c.at)) + '</span></div><div class="tv-ct">' + mentionHtml(esc(c.text)) + '</div></div></div>').join('');
      const prio = (PRIOS.find((x) => x[0] === t.priority) || [])[1];
      body.innerHTML = note +
        '<div class="tv-top"><button type="button" class="tv-check' + (done ? ' on' : '') + '" data-tog' + (editable ? '' : ' disabled') + ' aria-pressed="' + done + '" aria-label="' + esc(done ? tr('Mark not done', '완료 취소') : tr('Mark done', '완료 표시')) + '">' + icon('tick', 18) + '</button>' +
          '<div style="min-width:0"><h3 class="tv-title' + (done ? ' done' : '') + '">' + esc(t.title) + '</h3>' +
          '<div class="tv-pills">' + statusPill(t.status) + (prio && t.priority !== 'med' ? '<span class="tv-prio"><span class="prio ' + esc(t.priority) + '"></span>' + esc(prio) + '</span>' : '') +
            (proj ? '<a class="pill" href="#projects/' + esc(proj.id) + '" data-go>' + (proj.color ? '<i class="pdot" style="background:' + esc(proj.color) + '"></i>' : '') + esc(proj.name) + '</a>' : '') + '</div></div></div>' +
        '<dl class="tv-facts">' +
          fact(tr('When', '일정'), when) +
          fact(tr('Assignee', '담당자'), t.assignee ? '<span class="row" style="gap:6px;flex-wrap:nowrap">' + avatar(t.assignee) + esc(personName(t.assignee)) + '</span>' : '<span class="muted">' + esc(tr('Nobody yet', '아직 없음')) + '</span>') +
          fact(tr('Supports goal', '기여하는 목표'), goal ? '<a href="#goals/' + esc(goal.id) + '" data-go>' + esc(goal.title) + '</a>' : '') +
          fact(tr('Sprint', '스프린트'), spr ? esc(spr.name) : '') +
          fact(tr('Linked to', '연결'), t.link && t.link.module ? '<a href="#' + esc(t.link.module) + '/' + esc(t.link.id || '') + '" data-go>' + esc(t.link.label || t.link.module) + '</a>' : '') +
          fact(tr('Created', '만든 사람'), esc((t.createdBy ? personName(t.createdBy, true) : '') + (t.createdAt ? (t.createdBy ? ' · ' : '') + timeAgo(t.createdAt) : '')) || '') +
          (done && t.doneAt ? fact(tr('Completed', '완료'), esc(fmtDate(t.doneAt, { time: true }))) : '') +
        '</dl>' +
        '<div class="tv-sec"><h4>' + esc(tr('Details', '내용')) + '</h4>' + (t.description ? '<div class="tv-desc">' + md(t.description) + '</div>' : '<p class="muted small" style="margin:0">' + esc(tr('No details.', '내용이 없습니다.')) + '</p>') + '</div>' +
        (window.HHOS_FILES ? '<div class="tv-sec tf" data-tf></div>' : '') +
        '<div class="tv-sec"><h4>' + esc(tr('Comments', '댓글')) + ((t.comments || []).length ? ' <span class="muted">' + (t.comments || []).length + '</span>' : '') + '</h4>' + (comments || '<p class="muted small" style="margin:0 0 8px">' + esc(tr('No comments yet.', '아직 댓글이 없습니다.')) + '</p>') +
          '<div class="tv-add"><textarea data-cm placeholder="' + esc(tr('Add a comment. Type @ to mention someone.', '댓글을 남기세요. @를 입력해 사람을 부를 수 있습니다.')) + '"></textarea><button type="button" class="btn sm" data-cmsend>' + esc(tr('Comment', '댓글 달기')) + '</button></div></div>' +
        (!editable && !askedMe ? '<p class="small muted" style="margin:14px 0 0">' + esc(tr('This task belongs to ' + ownerText(t) + '. You can comment; only they or an admin can change it.', '이 작업은 ' + ownerText(t) + '의 작업입니다. 댓글은 달 수 있고, 변경은 본인이나 관리자만 할 수 있습니다.')) + '</p>' : '');
      foot.innerHTML = (window.HHOS_REMIND ? '<button type="button" class="btn" data-remind>' + icon('bell', 15) + ' ' + esc(tr('Remind me', '알림 받기')) + '</button>' : '') + '<span class="sp"></span>' +
        (editable ? '<button type="button" class="btn" data-edit>' + icon('edit', 15) + ' ' + esc(tr('Edit task', '작업 편집')) + '</button><button type="button" class="btn ' + (done ? '' : 'primary') + '" data-done>' + (done ? esc(tr('Reopen', '다시 열기')) : icon('tick', 15) + ' ' + esc(tr('Mark done', '완료 표시'))) + '</button>'
          : '<button type="button" class="btn" data-x2>' + esc(tr('Close', '닫기')) + '</button>');
      wire();
    };
    const toggle = () => {
      const cur = store.get('tasks', t.id); if (!cur || !canEdit(cur)) return;
      const toDone = cur.status !== 'done';
      const before = { status: cur.status, prevStatus: cur.prevStatus || '', doneAt: cur.doneAt || null };
      store.put('tasks', { id: cur.id, status: toDone ? 'done' : (cur.prevStatus && cur.prevStatus !== 'done' ? cur.prevStatus : 'todo'), prevStatus: cur.status, doneAt: toDone ? new Date().toISOString() : null });
      if (toDone) { close(); toastUndo(tr('Marked done', '완료했습니다'), () => store.put('tasks', Object.assign({ id: cur.id }, before))); }
    };
    const wire = () => {
      const q = (s) => m.querySelector(s);
      if (q('[data-tog]')) q('[data-tog]').onclick = toggle;
      if (q('[data-done]')) q('[data-done]').onclick = toggle;
      if (q('[data-edit]')) q('[data-edit]').onclick = () => { const cur = store.get('tasks', t.id); close(); taskEdit(cur); };
      if (q('[data-x2]')) q('[data-x2]').onclick = close;
      if (q('[data-remind]')) q('[data-remind]').onclick = () => { close(); if (window.HHOS_ASK) window.HHOS_ASK.open({ tab: 'reminders', text: t.title, taskId: t.id }); };
      if (q('[data-acc]')) q('[data-acc]').onclick = () => notifs.respond(store.get('tasks', t.id), true);
      if (q('[data-dec]')) q('[data-dec]').onclick = () => { notifs.respond(store.get('tasks', t.id), false); close(); };
      m.querySelectorAll('[data-go]').forEach((a) => a.addEventListener('click', () => setTimeout(close, 0)));
      const ta = q('[data-cm]'); if (ta) {
        mentionPicker(ta);
        const send = () => { const v = ta.value.trim(); if (!v) return; const cur = store.get('tasks', t.id); store.put('tasks', { id: t.id, comments: (cur.comments || []).concat([{ by: me(), at: new Date().toISOString(), text: v }]) }); };
        q('[data-cmsend]').onclick = send;
        ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } });
      }
      if (window.HHOS_FILES && q('[data-tf]')) window.HHOS_FILES.bind(ov.form, t);
    };
    ov.form.onsubmit = (e) => e.preventDefault();
    draw();
    // Redraw when the task changes (a comment, a teammate's edit), but not while a comment is half typed.
    off = store.on('tasks', () => { const ta = m.querySelector('[data-cm]'); if (ta && ta.value.trim() && document.activeElement === ta) return; if (m.isConnected) draw(); });
    return ov;
  }

  // ---------------------------------------------------------------- teams
  // teams { name, color, lead, members: [personId], order }  managed by admins in Settings.
  // Projects, goals and tasks carry teamId; a task without one takes its project's team.
  // Teams are off until the company is big enough to need them (config.teams). Data is kept; projects cover it for now.
  const TEAMS_ON = CFG.teams === true;
  const teams = {
    enabled: TEAMS_ON,
    list() { if (!TEAMS_ON) return []; return store.list('teams').slice().sort((a, b) => (a.order || 0) - (b.order || 0) || String(a.name).localeCompare(String(b.name))); },
    get(id) { return id ? store.get('teams', id) : null; },
    /** Teams a person is on (default: the signed-in person). */
    mine(pid) { pid = pid || me(); return teams.list().filter((t) => (t.members || []).includes(pid)); },
    /** Team id a row belongs to ('' if none). */
    of(coll, row) {
      if (!row) return '';
      if (row.teamId && teams.get(row.teamId)) return row.teamId;
      if (coll === 'tasks') {
        const p = row.projectId ? store.get('projects', row.projectId) : null; if (p && p.teamId && teams.get(p.teamId)) return p.teamId;
        const g = row.goalId ? store.get('goals', row.goalId) : null; if (g && g.teamId && teams.get(g.teamId)) return g.teamId;
      }
      return '';
    },
    options(sel, none) { return '<option value="">' + esc(none || 'No team') + '</option>' + teams.list().map((t) => '<option value="' + esc(t.id) + '"' + (t.id === sel ? ' selected' : '') + '>' + esc(t.name) + '</option>').join(''); },
    pill(id) { const t = teams.get(id); return t ? '<span class="pill"><i class="pdot" style="background:' + esc(t.color || 'var(--muted)') + '"></i>' + esc(t.name) + '</span>' : ''; },
  };

  // ---------------------------------------------------------------- permissions
  // Who may change what. Mirrors records_guard() in supabase/schema.sql: change both together.
  //   Admins change anything. Everyone else changes rows they own (their id is in one of
  //   OWNER_KEYS or in attendees) and rows nobody owns. Anyone may add a comment.
  //   Giving a task to someone else becomes a proposal they accept or decline.
  const OWNER_KEYS = ['owner', 'assignee', 'createdBy', 'author', 'by', 'person', 'personId'];
  const PRIMARY_KEYS = ['owner', 'assignee', 'author', 'by', 'person', 'personId'];
  const PROPOSAL_KEYS = ['assignee', 'proposedAssignee', 'proposedBy', 'proposedAt'];
  const NO_STAMP = ['notifications', 'activity', 'people', 'teams', 'ai_suggestions', 'ai_runs', 'ai_settings', 'ai_intake', 'insights', 'ai_briefings', 'asst_requests', 'reminders', 'push_prefs'];
  // Company goals, the roles chart and AI settings are set by admins; everyone reads them.
  const ADMIN_ONLY = /^(goals|roles_.*|ai_runs|ai_settings|ai_intake)$/;
  // AI suggestions (modules/ai.js) come only from the server; the person one is for may record their answer.
  const AI_REVIEW_KEYS = ['status', 'reviewedBy', 'reviewedAt', 'reason', 'result'];
  // OS Insights (modules/insights.js) come only from the server; a person one is for may snooze, dismiss or
  // mark it not useful, each for themselves (their own key in each map). A briefing's person may rate it.
  const INSIGHT_KEYS = ['snoozed', 'dismissed', 'notUseful'];
  const sameButMine = (a, b) => { const x = Object.assign({}, a || {}), y = Object.assign({}, b || {}); delete x[me()]; delete y[me()]; const k = (o) => JSON.stringify(Object.keys(o).sort().map((i) => [i, o[i]])); return k(x) === k(y); };
  function isAdmin() {
    if (account) return account.role === 'admin';
    try { return localStorage.getItem(LS + '_demorole') !== 'member'; } catch { return true; }
  }
  function ownersOf(row) {
    const s = new Set();
    if (!row) return [];
    OWNER_KEYS.forEach((k) => { if (typeof row[k] === 'string' && row[k]) s.add(row[k]); });
    if (Array.isArray(row.attendees)) row.attendees.forEach((v) => { if (typeof v === 'string' && v) s.add(v); });
    return Array.from(s);
  }
  /** People to tell when an item changes: its owner or assignee, else its creator. */
  function primaryOwners(row) {
    const s = new Set();
    PRIMARY_KEYS.forEach((k) => { if (typeof row[k] === 'string' && row[k]) s.add(row[k]); });
    if (!s.size && row.createdBy) s.add(row.createdBy);
    return Array.from(s);
  }
  function canEdit(row) { if (isAdmin() || !row) return true; const o = ownersOf(row); return !o.length || o.includes(me()); }
  function canChange(coll, row) {
    if (isAdmin()) return true;
    if (account && account.role === 'viewer') return false;
    if (coll === 'notifications') return row.to === me() || row.from === me();
    if (coll === 'activity') return false;
    if (coll === 'people') return row.id === me();
    if (coll === 'teams' || ADMIN_ONLY.test(coll)) return false;
    if (coll === 'ai_suggestions') return false; // answered with store.put (AI_REVIEW_KEYS), never deleted by members
    if (coll === 'insights' || coll === 'ai_briefings') return false; // written by the server, answered with store.put
    if (coll === 'asst_requests') return row.from === me(); // the asker may withdraw; the person asked answers with store.put
    // Channels: a private channel is deleted by whoever made it; that person may also clear the channel's messages.
    if (coll === 'chat_channels' && row.private) return row.createdBy === me();
    if ((coll === 'chat_messages' || coll === 'chat_reactions') && (store.get('chat_channels', row.channelId) || {}).createdBy === me()) return true;
    return canEdit(row);
  }
  function ownerText(row) {
    const o = primaryOwners(row).map((p) => personName(p, true));
    return o.length ? o.join(' or ') : 'its owner';
  }
  function changedKeys(a, b) {
    const ks = new Set(Object.keys(a || {}).concat(Object.keys(b || {})));
    return Array.from(ks).filter((k) => k !== 'updatedAt' && JSON.stringify((a || {})[k]) !== JSON.stringify((b || {})[k]));
  }
  const ASK_ANSWER_KEYS = ['status', 'answer', 'answeredAt', 'taskId', 'seenByFrom'];
  function blockedReason(coll, old, row) {
    if (isAdmin()) return '';
    const next = Object.assign({}, old || {}, row);
    if (coll === 'notifications') return (old ? old.to === me() || old.from === me() : next.from === me()) ? '' : 'That notification is not yours.';
    if (coll === 'activity') return !old && next.by === me() ? '' : 'The activity log cannot be edited.';
    if (coll === 'people') return old && old.id === me() ? '' : 'Only admins change the team list.';
    if (coll === 'teams') return 'Only admins change teams.';
    if (coll === 'goals') return 'Only admins change company goals.';
    if (/^roles_/.test(coll)) return 'Only admins change roles and duties.';
    if (coll === 'ai_suggestions') return old && old.to === me() && next.to === me() && changedKeys(old, next).every((k) => AI_REVIEW_KEYS.includes(k)) ? '' : 'Only the person an AI suggestion is for can answer it.';
    if (coll === 'insights') return old && (old.to || []).includes(me()) && JSON.stringify(next.to) === JSON.stringify(old.to) && changedKeys(old, next).every((k) => INSIGHT_KEYS.includes(k)) && INSIGHT_KEYS.every((k) => sameButMine(old[k], next[k])) ? '' : 'Only the people an insight is for can snooze or dismiss it, each for themselves.';
    if (coll === 'ai_briefings') return old && old.to === me() && next.to === me() && changedKeys(old, next).every((k) => k === 'rating') ? '' : 'Briefings are written by the OS. You can rate yours.';
    if (ADMIN_ONLY.test(coll) && /^ai_/.test(coll)) return 'Only admins change AI settings.';
    // Reminders (modules/reminders.js) are private: only their person adds, changes or deletes them.
    if (coll === 'reminders') return next.person === me() && (!old || old.person === me()) ? '' : 'Reminders are private to their person.';
    // Assistant requests (modules/assistant.js): sent in your own name to someone else; only they answer, only you withdraw.
    if (coll === 'asst_requests') {
      if (!old) return next.from === me() && next.to && next.to !== me() && next.status === 'open' ? '' : 'Requests are sent in your own name.';
      const ch = changedKeys(old, next);
      if (old.to === me() && next.to === me() && next.from === old.from && ch.every((k) => ASK_ANSWER_KEYS.includes(k))) return '';
      if (old.from === me() && next.from === me() && next.to === old.to && ch.every((k) => ['status', 'seenByFrom'].includes(k)) && ['open', 'withdrawn', old.status].includes(next.status)) return '';
      return 'Only the person asked can answer this request.';
    }
    // Channels (modules/chat.js): a private channel is invite only. Its members change it (invite, rename); only the
    // person who made it removes others. Only members post or react in it. Mirrors records_guard in supabase/schema.sql.
    if (coll === 'chat_channels' && ((old && old.private) || next.private)) {
      const mem = (x) => (x.members || []).includes(me());
      if (!old) return mem(next) ? '' : 'Add yourself to a private channel you create.';
      if (!mem(old)) return 'Only members of a private channel can change it.';
      if (!next.private || next.createdBy !== old.createdBy) return 'A private channel stays private.';
      const gone = (old.members || []).filter((p) => !(next.members || []).includes(p));
      return old.createdBy === me() || gone.every((p) => p === me()) ? '' : 'Only the person who made this channel can remove others.';
    }
    if ((coll === 'chat_messages' || coll === 'chat_reactions') && !old) {
      const c = store.get('chat_channels', next.channelId);
      if (c && c.private && !(c.members || []).includes(me())) return 'Only members can post in a private channel.';
    }
    // A checklist step (tasks.run) goes straight to its owner: the Roles chart already decided who does it (modules/playbooks.js).
    if (!old) return next.assignee && next.assignee !== me() && !(coll === 'tasks' && next.run) ? 'Giving work to someone else needs their acceptance.' : '';
    const ch = changedKeys(old, next);
    if (!ch.length) return '';
    if (canEdit(old)) {
      if (ch.includes('createdBy')) return 'Who created an item cannot be changed.';
      if (ch.includes('assignee') && next.assignee && next.assignee !== me()) return 'Giving work to someone else needs their acceptance.';
      return '';
    }
    if (ch.every((k) => k === 'comments')) return '';
    if (old.proposedAssignee === me() && ch.every((k) => PROPOSAL_KEYS.includes(k)) && [me(), old.assignee || ''].includes(next.assignee || '') && !next.proposedAssignee) return '';
    return 'This belongs to ' + ownerText(old) + '. Only they or an admin can change it.';
  }
  /** A member who gives a task to someone else makes a proposal instead. */
  function proposeIfNeeded(coll, old, row) {
    if (coll !== 'tasks' || isAdmin() || !('assignee' in row)) return row;
    const to = row.assignee || '';
    if (!to || to === me() || (old && to === (old.assignee || ''))) return row;
    if (!old && row.run) return row; // checklist steps are assigned by the Roles chart, not proposed
    if (old && (!canEdit(old) || old.proposedAssignee === me())) return row;
    return Object.assign({}, row, { assignee: old ? old.assignee || '' : '', proposedAssignee: to, proposedBy: me(), proposedAt: new Date().toISOString() });
  }
  let lastToast = { msg: '', at: 0 };
  function toastOnce(msg) { const n = Date.now(); if (lastToast.msg === msg && n - lastToast.at < 4000) return; lastToast = { msg, at: n }; toast(msg, 'bad'); }
  function friendlyError(msg) { return /row-level security/i.test(msg || '') ? 'You do not have permission to change this.' : msg; }

  // ---------------------------------------------------------------- notifications + activity
  // notifications { to, from, type, text, link:{coll,id,href}, at, read, answer }  private to `to` and `from`
  // activity      { at, by, verb, coll, rid, title, projectId, target, status }  the company log, readable by all
  const q = (s) => '“' + s + '”';
  const STATUS_LABEL = (s) => (STATUSES.find((x) => x[0] === s) || [s, s])[1];
  const ACTIVITY_COLLS = { tasks: 'task', projects: 'project', goals: 'goal', meetings: 'meeting', docs: 'doc' };
  const QUIET_KEYS = ['prevStatus', 'doneAt', 'order', 'createdAt'];
  function rowLabel(coll, s) { return String(s.title || s.name || s.number || (s.text || '').slice(0, 60) || coll); }
  function linkFor(coll, s) {
    const map = { projects: 'projects/' + s.id, sprints: 'projects/' + (s.projectId || ''), goals: 'goals/' + s.id, meetings: 'meetings/' + s.id, docs: 'docs/' + s.id, chat_messages: 'chat/' + (s.channelId || ''), inv_invoices: 'invoices/' + s.id };
    if (coll === 'task_files') return { coll: 'tasks', id: s.taskId, href: '' };
    let href = map[coll];
    if (!href) href = /^crm_/.test(coll) ? 'crm/' + (s.accountId || s.id) : /^cal_/.test(coll) ? 'calendar' : /^roles_/.test(coll) ? 'roles' : /^inv_/.test(coll) ? 'invoices' : coll === 'tasks' ? '' : coll;
    return { coll, id: s.id, href };
  }
  function openLink(link) {
    if (!link) return;
    if (link.coll === 'tasks') { const t = store.get('tasks', link.id); if (t) taskModal(t); else toast('That task was deleted'); return; }
    if (link.ask && window.HHOS_ASK) { window.HHOS_ASK.open(); return; }
    if (link.href) go(link.href);
  }
  function notify(to, n) {
    if (!to || to === me() || !person(to)) return;
    // Korean text travels with the notification, so a phone set to Korean gets a Korean push (app/push.js).
    if (!n.textKo && n.text && window.HHOS_I18N && window.HHOS_I18N.toKo) { let k = window.HHOS_I18N.toKo(n.text); const pm = person(me()); if (k && pm && pm.ko && pm.name) k = k.split(pm.name).join(pm.ko); if (k && k !== n.text) n = Object.assign({}, n, { textKo: k }); }
    store.put('notifications', Object.assign({ to, from: me(), at: new Date().toISOString(), read: false }, n), { quiet: true });
  }
  /** Edits are batched: one unread "edited" note per item per half hour. */
  function notifyEdit(to, link, text) {
    const since = new Date(Date.now() - 30 * 60e3).toISOString();
    if (store.list('notifications').some((n) => n.to === to && n.from === me() && n.type === 'edit' && !n.read && n.link && n.link.id === link.id && n.at > since)) return;
    notify(to, { type: 'edit', text, link });
  }
  function logActivity(verb, coll, s, extra) {
    store.put('activity', Object.assign({ at: new Date().toISOString(), by: me(), verb, coll, rid: s.id, title: rowLabel(coll, s), projectId: coll === 'projects' ? s.id : s.projectId || '' }, extra || {}), { quiet: true });
  }
  function afterSave(coll, old, s) {
    if (NO_STAMP.includes(coll)) return;
    const who = personName(me(), true); const label = rowLabel(coll, s); const link = linkFor(coll, s);
    if (!old) {
      if (ACTIVITY_COLLS[coll]) logActivity('created', coll, s);
      if (coll === 'tasks') {
        if (s.assignee && s.assignee !== me()) { notify(s.assignee, { type: 'assigned', text: who + ' assigned you ' + q(label), link }); logActivity('assigned', coll, s, { target: s.assignee }); }
        if (s.proposedAssignee) { notify(s.proposedAssignee, { type: 'proposal', text: who + ' asks you to take ' + q(label), link }); logActivity('proposed', coll, s, { target: s.proposedAssignee }); }
      }
      return;
    }
    const ch = changedKeys(old, s).filter((k) => !QUIET_KEYS.includes(k));
    if (!ch.length) return;
    let rest = ch;
    if (coll === 'tasks') {
      rest = ch.filter((k) => !PROPOSAL_KEYS.includes(k) && k !== 'comments' && k !== 'status');
      if (old.proposedAssignee && !s.proposedAssignee && old.proposedAssignee === me()) {
        const yes = s.assignee === me();
        notify(old.proposedBy, { type: yes ? 'accepted' : 'declined', text: who + (yes ? ' accepted ' : ' declined ') + q(label), link });
        logActivity(yes ? 'accepted' : 'declined', coll, s);
        return;
      }
      if (ch.includes('proposedAssignee') && s.proposedAssignee) { notify(s.proposedAssignee, { type: 'proposal', text: who + ' asks you to take ' + q(label), link }); logActivity('proposed', coll, s, { target: s.proposedAssignee }); }
      if (ch.includes('assignee') && s.assignee && s.assignee !== me()) {
        notify(s.assignee, { type: 'assigned', text: who + ' assigned you ' + q(label), link });
        if (old.assignee && old.assignee !== me()) notify(old.assignee, { type: 'edit', text: who + ' gave ' + q(label) + ' to ' + personName(s.assignee, true), link });
        logActivity('assigned', coll, s, { target: s.assignee });
      }
      if (ch.includes('status')) {
        logActivity(s.status === 'done' ? 'completed' : 'moved', coll, s, { status: s.status });
        primaryOwners(old).filter((p) => p !== me()).forEach((p) => notifyEdit(p, link, who + (s.status === 'done' ? ' completed ' + q(label) : ' moved ' + q(label) + ' to ' + STATUS_LABEL(s.status))));
      }
      if (ch.includes('comments')) {
        const c = (s.comments || []).slice(-1)[0];
        if (c && c.by === me()) {
          const named = mentions(c.text);
          named.forEach((p) => notify(p, { type: 'mention', text: who + ' mentioned you on ' + q(label) + ': ' + String(c.text).slice(0, 120), link }));
          ownersOf(s).filter((p) => p !== me() && !named.includes(p)).forEach((p) => notify(p, { type: 'comment', text: who + ' commented on ' + q(label) + ': ' + String(c.text).slice(0, 120), link }));
        }
      }
    }
    if (rest.length) {
      const what = rest.every((k) => ['due', 'startTime', 'endTime', 'duration'].includes(k)) ? (rest.includes('due') ? ' changed the due date of ' : ' changed the time of ') : ' edited ';
      primaryOwners(old).filter((p) => p !== me()).forEach((p) => notifyEdit(p, link, who + what + q(label)));
    }
  }
  function afterRemove(coll, old) {
    if (NO_STAMP.includes(coll)) return;
    const who = personName(me(), true);
    if (coll === 'tasks') logActivity('deleted', coll, old);
    const dl = coll === 'task_files' ? linkFor(coll, old) : { coll, id: old.id, href: '' };
    primaryOwners(old).filter((p) => p !== me()).forEach((p) => notify(p, { type: 'edit', text: who + (coll === 'task_files' ? ' removed your file ' : ' deleted ') + q(rowLabel(coll, old)), textKo: coll === 'task_files' ? personName(me(), true) + '님이 내 파일 ' + q(rowLabel(coll, old)) + '을(를) 삭제했습니다' : undefined, link: dl }));
  }

  const notifs = {
    mine() { return store.list('notifications').filter((n) => n.to === me()).sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))); },
    unread() { return notifs.mine().filter((n) => !n.read).length; },
    read(n) { if (!n.read) store.put('notifications', { id: n.id, read: true }, { quiet: true }); },
    readAll() { notifs.mine().filter((n) => !n.read).forEach(notifs.read); },
    open(n) { notifs.read(n); openLink(n.link); },
    pending(n) { if (n.type !== 'proposal' || n.answer || !n.link) return null; const t = store.get('tasks', n.link.id); return t && t.proposedAssignee === me() ? t : null; },
    /** Accept or decline a task someone proposed to me. */
    respond(t, yes) {
      if (!t || t.proposedAssignee !== me()) { toast('This request was already answered or withdrawn'); return; }
      const from = t.proposedBy;
      store.put('tasks', { id: t.id, assignee: yes ? me() : t.assignee || '', proposedAssignee: '', proposedBy: '', proposedAt: '' });
      store.list('notifications').filter((n) => n.to === me() && n.type === 'proposal' && !n.answer && n.link && n.link.id === t.id).forEach((n) => store.put('notifications', { id: n.id, read: true, answer: yes ? 'accepted' : 'declined' }, { quiet: true }));
      toast(yes ? 'The task is yours now' : 'Declined. ' + personName(from, true) + ' will be told.');
    },
    item(n) {
      const t = notifs.pending(n);
      return '<div class="nitem' + (n.read ? '' : ' unread') + '" data-n="' + esc(n.id) + '" role="button" tabindex="0">' + avatar(n.from) + '<div class="nb"><div class="nt">' + esc(n.textKo && window.HHOS_I18N && window.HHOS_I18N.lang === 'ko' ? n.textKo : n.text) + '</div><div class="nm">' + esc(timeAgo(n.at)) + (n.answer ? ' · ' + esc(n.answer === 'accepted' ? 'You accepted' : 'You declined') : '') + '</div>' +
        (t ? '<div class="row" style="margin-top:6px"><button type="button" class="btn sm primary" data-acc>Accept</button><button type="button" class="btn sm" data-dec>Decline</button></div>' : '') + '</div>' + (n.read ? '' : '<span class="ndot" aria-label="Unread"></span>') + '</div>';
    },
    bind(el, after) {
      el.querySelectorAll('[data-n]').forEach((row) => {
        const n = store.get('notifications', row.dataset.n); if (!n) return;
        const acc = row.querySelector('[data-acc]'), dec = row.querySelector('[data-dec]');
        if (acc) acc.onclick = (e) => { e.stopPropagation(); notifs.respond(notifs.pending(n), true); };
        if (dec) dec.onclick = (e) => { e.stopPropagation(); notifs.respond(notifs.pending(n), false); };
        const open = () => { notifs.open(n); if (after) after(); };
        row.onclick = open; row.onkeydown = (e) => { if (e.key === 'Enter') open(); };
      });
    },
  };

  const VERB = {
    created: (a) => 'created',
    assigned: (a) => 'assigned ' + personName(a.target, true) + ' to',
    proposed: (a) => 'asked ' + personName(a.target, true) + ' to take',
    accepted: () => 'accepted',
    declined: () => 'declined',
    completed: () => 'completed',
    moved: (a) => 'moved to ' + STATUS_LABEL(a.status) + ':',
    deleted: () => 'deleted',
  };
  /** Company activity feed. opts: { limit, filters (show person/project pickers), person, project } */
  function activityFeed(el, opts) {
    opts = opts || {};
    const state = opts.state || {};
    if (state.person == null) state.person = opts.person || '';
    if (state.project == null) state.project = opts.project || '';
    if (state.team == null) state.team = opts.team || '';
    if (state.limit == null) state.limit = opts.limit || 30;
    const draw = () => {
      const projects = store.list('projects');
      let rows = store.list('activity').slice();
      if (state.person) rows = rows.filter((a) => a.by === state.person || a.target === state.person);
      if (state.project) rows = rows.filter((a) => a.projectId === state.project);
      if (state.team) rows = rows.filter((a) => { const p = a.projectId ? store.get('projects', a.projectId) : null; if (p && p.teamId === state.team) return true; return teams.of(a.coll, store.get(a.coll, a.rid)) === state.team; });
      rows.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
      const more = rows.length > state.limit; rows = rows.slice(0, state.limit);
      let day = '';
      const list = rows.map((a) => {
        const d = a.at ? ymd(new Date(a.at)) : ''; let h = '';
        if (d !== day) { day = d; h += '<div class="aday">' + esc(d === today() ? 'Today' : d === addDays(today(), -1) ? 'Yesterday' : fmtDate(d)) + '</div>'; }
        const proj = a.projectId && a.coll !== 'projects' ? store.get('projects', a.projectId) : null;
        const kind = ACTIVITY_COLLS[a.coll] || '';
        const gone = a.verb === 'deleted' || !store.get(a.coll, a.rid);
        return h + '<div class="aitem">' + avatar(a.by) + '<div class="ab"><b>' + esc(personName(a.by, true)) + '</b> ' + esc((VERB[a.verb] || (() => a.verb))(a)) + ' ' + (kind && kind !== 'task' ? esc(kind) + ' ' : '') +
          (gone ? '<span class="at">' + esc(a.title) + '</span>' : '<a href="#" class="at" data-coll="' + esc(a.coll) + '" data-rid="' + esc(a.rid) + '">' + esc(a.title) + '</a>') +
          (proj ? ' <span class="pill">' + (proj.color ? '<i class="pdot" style="background:' + esc(proj.color) + '"></i>' : '') + esc(proj.name) + '</span>' : '') + '</div><span class="aw" title="' + esc(a.at || '') + '">' + esc(timeAgo(a.at)) + '</span></div>';
      }).join('');
      el.innerHTML = (opts.filters ? '<div class="row afilt"><select data-f="person" aria-label="Person"><option value="">Everyone</option>' + people().map((p) => '<option value="' + esc(p.id) + '"' + (p.id === state.person ? ' selected' : '') + '>' + esc(personName(p.id)) + '</option>').join('') + '</select><select data-f="project" aria-label="Project"><option value="">All projects</option>' + projects.map((p) => '<option value="' + esc(p.id) + '"' + (p.id === state.project ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></div>' : '') +
        '<div class="afeed">' + (list || '<div class="empty">Nothing yet. Task changes across the company show up here as they happen.</div>') + '</div>' +
        (more ? '<button type="button" class="btn sm ghost" data-more>Show more</button>' : '');
      el.querySelectorAll('[data-f]').forEach((s) => (s.onchange = () => { state[s.dataset.f] = s.value; draw(); }));
      el.querySelectorAll('a[data-rid]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); const r = store.get(a.dataset.coll, a.dataset.rid); if (r) openLink(linkFor(a.dataset.coll, r)); }));
      const m = el.querySelector('[data-more]'); if (m) m.onclick = () => { state.limit += 30; draw(); };
    };
    return live(el, ['activity', 'projects', 'people'], draw);
  }

  // Styles for the bell, notifications and the activity feed (kept here so core.css stays the design system's).
  (function () {
    const s = document.createElement('style'); s.id = 'notif-css';
    s.textContent = `
.bellw{position:relative}
.langsw{min-width:36px;padding:0 8px;font-weight:600;font-size:13px;color:var(--muted)}.langsw:hover{color:var(--ink)}
.bell{position:relative}
.bell .nbadge{position:absolute;top:2px;right:2px;min-width:17px;height:17px;padding:0 4px;border-radius:9px;background:var(--bad);color:#fff;font-size:11px;font-weight:700;line-height:17px;text-align:center}
.npanel{position:absolute;right:0;top:calc(100% + 6px);width:min(380px,calc(100vw - 24px));max-height:min(520px,70vh);overflow:auto;background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--shadow);z-index:60}
.npanel header{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--line);position:sticky;top:0;background:var(--panel)}
.npanel header b{flex:1}
.npanel footer{padding:8px 12px;border-top:1px solid var(--line);text-align:center}
.nitem{display:flex;gap:10px;padding:10px 12px;border-bottom:1px solid var(--line);cursor:pointer;align-items:flex-start}
.nitem:last-child{border-bottom:0}
.nitem:hover,.nitem:focus-visible{background:var(--panel2)}
.nitem .nb{flex:1;min-width:0}
.nitem .nt{overflow-wrap:anywhere}
.nitem.unread .nt{font-weight:600}
.nitem .nm{color:var(--muted);font-size:12px;margin-top:2px}
.nitem .ndot{width:8px;height:8px;border-radius:50%;background:var(--sky);margin-top:6px;flex:none}
.afilt{margin-bottom:8px}.afilt select{width:auto;min-width:140px}
.aday{color:var(--muted);font-size:12px;font-weight:600;margin:12px 0 4px;text-transform:uppercase;letter-spacing:.04em}
.aday:first-child{margin-top:0}
.aitem{display:flex;gap:10px;align-items:flex-start;padding:6px 0}
.aitem .ab{flex:1;min-width:0;overflow-wrap:anywhere}
.aitem .at{color:var(--ink);font-weight:500}
.aitem a.at{text-decoration:underline;text-decoration-color:var(--line);text-underline-offset:3px}
.aitem a.at:hover{text-decoration-color:var(--sky)}
.aitem .aw{color:var(--muted);font-size:12px;white-space:nowrap}
.tnote{display:flex;gap:10px;align-items:center;padding:10px 12px;border-radius:var(--radius);background:var(--warn-soft);margin-bottom:12px;flex-wrap:wrap}
.tnote.info{background:var(--sky-soft)}
.tnote span{flex:1;min-width:200px}
.mention{background:var(--sky-soft);color:var(--sky);border-radius:4px;padding:0 3px;font-weight:600}
.mpick{position:fixed;z-index:200;min-width:220px;max-width:320px;background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--shadow);padding:4px}
.mpick [role=option]{display:flex;gap:8px;align-items:center;padding:6px 8px;border-radius:6px;cursor:pointer}
.mpick [role=option].on,.mpick [role=option]:hover{background:var(--sky-soft)}
fieldset:disabled input,fieldset:disabled select,fieldset:disabled textarea{background:var(--panel2);color:var(--muted);cursor:not-allowed}
`;
    document.head.appendChild(s);
  })();

  // ---------------------------------------------------------------- @mentions
  // A mention is "@" + a person's first name or Korean name, e.g. @Gwangsu or @조광수.
  const reEsc = (x) => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function handles(p) { return [p.name.split(' ')[0]].concat(p.ko ? [p.ko] : []); }
  /** Person ids mentioned in text (never the writer). */
  function mentions(text) {
    const t = String(text || '');
    return people().filter((p) => p.id !== me() && new RegExp('@(' + handles(p).map(reEsc).join('|') + ')(?![\\w가-힣])', 'i').test(t)).map((p) => p.id);
  }
  /** Highlight mentions in already-escaped html. */
  function mentionHtml(h) {
    people().forEach((p) => { h = h.replace(new RegExp('@(' + handles(p).map((x) => reEsc(esc(x))).join('|') + ')(?![\\w가-힣])', 'gi'), '<span class="mention" title="' + esc(p.name) + '">@$1</span>'); });
    return h;
  }
  /** Attach an @ autocomplete to a textarea or input. */
  function mentionPicker(ta) {
    let box = null, items = [], sel = 0, start = -1;
    const close = () => { if (box) box.remove(); box = null; items = []; };
    const choose = (p) => {
      const v = ta.value, end = ta.selectionStart; const ins = '@' + p.name.split(' ')[0] + ' ';
      ta.value = v.slice(0, start) + ins + v.slice(end); const pos = start + ins.length; ta.setSelectionRange(pos, pos); close(); ta.focus();
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const draw = () => {
      if (!box) { box = document.createElement('div'); box.className = 'mpick'; box.setAttribute('role', 'listbox'); document.body.appendChild(box); }
      box.innerHTML = items.map((p, i) => '<div role="option" class="' + (i === sel ? 'on' : '') + '" data-i="' + i + '" aria-selected="' + (i === sel) + '">' + avatar(p.id) + '<span><b>' + esc(p.name) + '</b>' + (p.ko ? ' <span class="muted">' + esc(p.ko) + '</span>' : '') + '</span></div>').join('');
      box.querySelectorAll('[data-i]').forEach((d) => d.addEventListener('mousedown', (e) => { e.preventDefault(); choose(items[+d.dataset.i]); }));
      const r = ta.getBoundingClientRect(); const h = box.offsetHeight;
      box.style.left = Math.max(8, Math.min(r.left, window.innerWidth - box.offsetWidth - 8)) + 'px';
      box.style.top = (r.bottom + h + 8 < window.innerHeight ? r.bottom + 4 : Math.max(8, r.top - h - 4)) + 'px';
    };
    ta.addEventListener('input', () => {
      const upto = ta.value.slice(0, ta.selectionStart); const m = upto.match(/(^|\s)@([^\s@]{0,20})$/);
      if (!m) return close();
      start = upto.length - m[2].length - 1; const qy = m[2].toLowerCase();
      items = people().filter((p) => p.id !== me() && (!qy || p.name.toLowerCase().split(' ').some((w) => w.startsWith(qy)) || (p.ko || '').startsWith(m[2]))).slice(0, 6);
      sel = 0; if (!items.length) return close(); draw();
    });
    ta.addEventListener('keydown', (e) => {
      if (!box) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { sel = (sel + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length; draw(); }
      else if ((e.key === 'Enter' || e.key === 'Tab') && !e.isComposing) choose(items[sel]);
      else if (e.key === 'Escape') close();
      else return;
      e.preventDefault(); e.stopImmediatePropagation();
    }, true);
    ta.addEventListener('blur', () => setTimeout(close, 120));
  }

  // ---------------------------------------------------------------- helpers for modules
  /** Render fn into el now and whenever any of colls change. Returns unmount. */
  function live(el, colls, fn) {
    let raf = 0;
    const run = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (el.isConnected) fn(); }); };
    fn();
    const offs = colls.map((c) => store.on(c, run));
    return () => offs.forEach((o) => o());
  }
  /** Very small markdown: headings, bold, italic, lists, checkboxes, links (https only), paragraphs. */
  function md(src) {
    const lines = esc(src || '').split('\n'); let out = ''; let list = null;
    const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\W)\*(.+?)\*(?=\W|$)/g, '$1<i>$2</i>').replace(/\[(.+?)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>').replace(/`(.+?)`/g, '<code>$1</code>');
    const close = () => { if (list) { out += '</' + list + '>'; list = null; } };
    lines.forEach((l) => {
      let m;
      if ((m = l.match(/^(#{1,3})\s+(.*)/))) { close(); out += '<h' + (m[1].length + 1) + ' style="margin:14px 0 6px">' + inline(m[2]) + '</h' + (m[1].length + 1) + '>'; }
      else if ((m = l.match(/^\s*[-*]\s+\[( |x)\]\s+(.*)/i))) { if (list !== 'ul') { close(); out += '<ul style="list-style:none;padding-left:4px">'; list = 'ul'; } out += '<li>' + (m[1].trim() ? '☑ ' : '☐ ') + inline(m[2]) + '</li>'; }
      else if ((m = l.match(/^\s*[-*]\s+(.*)/))) { if (list !== 'ul') { close(); out += '<ul>'; list = 'ul'; } out += '<li>' + inline(m[1]) + '</li>'; }
      else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { close(); out += '<ol>'; list = 'ol'; } out += '<li>' + inline(m[1]) + '</li>'; }
      else if (!l.trim()) { close(); }
      else { close(); out += '<p style="margin:6px 0">' + inline(l) + '</p>'; }
    });
    close();
    return out;
  }
  function copyText(text) {
    if (navigator.clipboard) return navigator.clipboard.writeText(text).then(() => toast('Copied'), () => toast('Copy failed', 'bad'));
    toast('Copy is not available here', 'bad');
  }
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' }));
    a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /** Inline bilingual text for sentences built from data: tr('3 open', '진행 3'). */
  function tr(en, ko) { return window.HHOS_I18N && window.HHOS_I18N.lang === 'ko' && ko != null ? ko : en; }
  const ui = { points: POINTS, sprints: SPRINTS, taskWeight, personColor, esc, uid, today, ymd, parseDay, addDays, daysBetween, fmtDate, relDay, timeAgo, krw, safeUrl, icon, toast, modal, formData, confirmBtn, addTask, taskModal, taskEdit, taskView, taskRow, bindTaskRows, taskTime, timeRange, fmtDur, toMin, fromMin, reschedule, toastUndo, statusPill, dueHtml, avatar, personName, personOptions, live, md, copyText, download, STATUSES, PRIOS, go,
    /** canEdit(row[, coll]): may the signed-in person change this row? */
    canEdit: (row, coll) => (coll ? canChange(coll, row) : canEdit(row)), tr, ownersOf, ownerText, notify, activityFeed, openLink, mentions, mentionHtml, mentionPicker, teamOf: (coll, row) => teams.of(coll, row), teamPill: (id) => teams.pill(id) };

  // ---------------------------------------------------------------- router + shell
  function go(hash) { location.hash = '#' + String(hash).replace(/^#\/?/, ''); }
  function route() {
    const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    const parts = h.split('/').filter(Boolean);
    return { id: parts[0] || 'home', params: { id: parts[1] || null, sub: parts[2] || null, parts: parts.slice(1) } };
  }
  let unmount = null;
  let current = null;

  function register(def) {
    if (!def || !def.id || typeof def.mount !== 'function') { console.error('HHOS.register: bad module', def); return; }
    const i = modules.findIndex((m) => m.id === def.id);
    if (i >= 0) modules[i] = def; else modules.push(def);
    if (booted) renderNav();
  }
  // Sidebar: one place decides where each module sits, so modules from other threads keep their own files.
  // Top cluster (no label) is the person's own day; Business is what the company runs on, CRM first.
  const NAV = {
    home: ['', 10], inbox: ['', 20], tasks: ['', 30], calendar: ['', 40],
    crm: ['Business', 10], goals: ['Business', 20], invoices: ['Business', 30], close: ['Business', 40],
    projects: ['Work', 10], team: ['Work', 15], meetings: ['Work', 20], chat: ['Work', 30],
    roles: ['Resources', 10], docs: ['Resources', 20], learn: ['Resources', 30],
  };
  const GROUP_ORDER = ['', 'Business', 'Work', 'Resources', 'Other'];
  const navOf = (m) => NAV[m.id] || [m.group === 'You' ? '' : m.group === 'Sales & finance' ? 'Business' : m.group || 'Other', m.order || 50];
  function sortedModules() {
    return modules.filter((m) => !m.hidden && m.id !== 'settings' && !(m.id === 'team' && !TEAMS_ON)).slice().sort((a, b) => {
      const [ga, oa] = navOf(a), [gb, ob] = navOf(b);
      const ia = GROUP_ORDER.indexOf(ga), ib = GROUP_ORDER.indexOf(gb);
      return (ia < 0 ? 98 : ia) - (ib < 0 ? 98 : ib) || oa - ob;
    });
  }
  const ICON_FALLBACK = { crm: 'crm', invoices: 'invoice', roles: 'roles', close: 'check' };
  const NAVKEY = LS + '_nav';
  function navState() { try { return JSON.parse(localStorage.getItem(NAVKEY) || '{}'); } catch { return {}; } }
  function setNavState(k, v) { const st = navState(); st[k] = v; try { localStorage.setItem(NAVKEY, JSON.stringify(st)); } catch {} }

  /** Projects nested under the Projects link: open projects, sub-projects under their parent, open-task counts. */
  function projectTree(r) {
    const st = navState(); if (st.projects === false) return '';
    const all = store.list('projects').filter((p) => p.status !== 'done');
    const ids = new Set(all.map((p) => p.id));
    const open = {}; store.list('tasks').forEach((t) => { if (t.projectId && t.status !== 'done') open[t.projectId] = (open[t.projectId] || 0) + 1; });
    const kids = (pid) => all.filter((p) => (p.parentId || '') === pid || (!pid && p.parentId && !ids.has(p.parentId)))
      .sort((a, b) => (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1) || String(a.name).localeCompare(String(b.name)));
    const cur = r.id === 'projects' ? r.params.id : r.id === 'home' && r.params.id === 'project' ? r.params.sub : null;
    const item = (p, depth) => {
      const ch = kids(p.id); const isOpen = st['p_' + p.id] === true || (ch.some((c) => c.id === cur));
      return '<div class="np' + (depth ? ' d' + depth : '') + '">' +
        (ch.length ? '<button type="button" class="tw' + (isOpen ? ' open' : '') + '" data-tw="' + esc(p.id) + '" aria-label="' + (isOpen ? 'Collapse' : 'Expand') + '" aria-expanded="' + isOpen + '">' + icon('chev', 14) + '</button>' : '<span class="tw"></span>') +
        '<a href="#projects/' + esc(p.id) + '" class="sub' + (cur === p.id ? ' on' : '') + (p.status === 'planned' ? ' planned' : '') + '"><i style="background:' + esc(p.color || '#2f7fc1') + '"></i><span>' + esc(p.name) + '</span>' + (open[p.id] ? '<em>' + open[p.id] + '</em>' : '') + '</a></div>' +
        (ch.length && isOpen ? ch.map((c) => item(c, Math.min(depth + 1, 2))).join('') : '');
    };
    const top = kids('');
    return top.length ? '<div class="navsub">' + top.map((p) => item(p, 0)).join('') + '</div>' : '';
  }

  function renderNav() {
    const nav = document.querySelector('.nav'); if (!nav) return;
    let html = ''; let grp = null;
    const r = route();
    sortedModules().forEach((m) => {
      const g = navOf(m)[0];
      if (g !== grp) { html += g ? '<div class="grp">' + esc(g) + '</div>' : ''; grp = g; }
      const badge = typeof m.badge === 'function' ? m.badge(ctxFor(m, {})) : null;
      const on = r.id === m.id && !(m.id === 'projects' && r.params.id);
      const link = '<a href="#' + esc(m.id) + '" class="' + (on ? 'on' : r.id === m.id ? 'in' : '') + '">' + icon(m.icon || ICON_FALLBACK[m.id] || 'dot') + '<span>' + esc(m.label) + '</span>' + (badge ? '<span class="count">' + esc(badge) + '</span>' : '') + '</a>';
      if (m.id === 'projects') {
        const shut = navState().projects === false;
        html += '<div class="nprow">' + link + '<button type="button" class="tw big' + (shut ? '' : ' open') + '" data-tw="projects" aria-label="' + (shut ? 'Show projects' : 'Hide projects') + '" aria-expanded="' + !shut + '">' + icon('chev', 14) + '</button></div>' + projectTree(r);
      } else html += link;
    });
    nav.innerHTML = html;
    nav.querySelectorAll('[data-tw]').forEach((b) => (b.onclick = (e) => {
      e.preventDefault(); e.stopPropagation();
      const k = b.dataset.tw;
      if (k === 'projects') setNavState('projects', navState().projects === false);
      else setNavState('p_' + k, !(navState()['p_' + k] === true));
      renderNav();
    }));
    const set = document.querySelector('#setbtn');
    if (set) { const inSet = r.id === 'settings' || r.id === 'ai' || r.id === 'assistant'; set.classList.toggle('on', inSet); if (inSet) set.setAttribute('aria-current', 'page'); else set.removeAttribute('aria-current'); }
    const sel = document.querySelector('#me');
    if (sel) sel.innerHTML = personOptions(me());
  }

  function ctxFor(m, params) {
    return { store, ui, get people() { return people(); }, person, me: me(), params, module: m, modules: sortedModules().map((x) => ({ id: x.id, label: x.label })) };
  }

  function render() {
    const view = document.querySelector('.view'); if (!view) return;
    const r = route();
    const m = modules.find((x) => x.id === r.id) || modules.find((x) => x.id === 'home');
    if (unmount) { try { unmount(); } catch (e) { console.error(e); } unmount = null; }
    view.innerHTML = '';
    current = m;
    renderNav();
    document.querySelector('.side')?.classList.remove('open');
    if (!m) { view.innerHTML = '<div class="empty">No modules loaded.</div>'; return; }
    document.title = m.label + ' · Huguenot OS';
    const el = document.createElement('div'); el.className = 'mod mod-' + m.id; view.appendChild(el);
    try { const u = m.mount(el, ctxFor(m, r.params)); if (typeof u === 'function') unmount = u; }
    catch (e) { console.error(e); el.innerHTML = '<div class="empty">This module hit an error: ' + esc(e.message) + '</div>'; }
    window.scrollTo(0, 0);
  }

  // global search across known collections
  const SEARCH = [
    ['tasks', 'title', 'Task', (r) => null],
    ['projects', 'name', 'Project', (r) => 'projects/' + r.id],
    ['goals', 'title', 'Goal', (r) => 'goals/' + r.id],
    ['meetings', 'title', 'Meeting', (r) => 'meetings/' + r.id],
    ['docs', 'title', 'Doc', (r) => 'docs/' + r.id],
    ['chat_messages', 'text', 'Message', (r) => 'chat/' + r.channelId],
    ['crm_accounts', 'name', 'Account', (r) => 'crm/' + r.id],
    ['crm_contacts', 'name', 'Contact', (r) => 'crm/' + (r.accountId || '')],
    ['inv_invoices', 'number', 'Invoice', (r) => 'invoices/' + r.id],
  ];
  function bindSearch() {
    const input = document.querySelector('#q'); const box = document.querySelector('.search .results');
    let hits = [];
    const show = () => {
      const q = input.value.trim().toLowerCase();
      if (!q) { box.hidden = true; return; }
      hits = [];
      SEARCH.forEach(([coll, f, label, href]) => {
        store.list(coll).forEach((r) => {
          const hay = [r[f], r.description, r.notes, r.body, r.nameEn, r.ko, r.supplier].filter(Boolean).join(' ').toLowerCase();
          if (hay.includes(q)) hits.push({ coll, r, label, text: String(r[f] || '').slice(0, 90), href: href(r) });
        });
      });
      hits = hits.slice(0, 30);
      box.innerHTML = hits.length ? hits.map((h, i) => '<a href="' + (h.href ? '#' + esc(h.href) : '#') + '" data-i="' + i + '">' + esc(h.text || '(untitled)') + '<small>' + esc(h.label) + '</small></a>').join('') : '<div class="empty" style="border:0">Nothing found</div>';
      box.hidden = false;
      box.querySelectorAll('a').forEach((a) => a.addEventListener('click', (e) => { const h = hits[+a.dataset.i]; if (!h.href) { e.preventDefault(); taskModal(h.r); } input.value = ''; box.hidden = true; }));
    };
    input.addEventListener('input', show);
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { input.value = ''; box.hidden = true; } if (e.key === 'Enter') { const a = box.querySelector('a'); if (a) a.click(); } });
    document.addEventListener('click', (e) => { if (!e.target.closest('.search')) box.hidden = true; });
    document.addEventListener('keydown', (e) => { if (e.key === '/' && !e.target.closest('input,textarea,select,[contenteditable]')) { e.preventDefault(); input.focus(); } });
  }

  // ---------------------------------------------------------------- sample data
  function sampleCollections() {
    const out = {};
    modules.forEach((m) => {
      const s = typeof m.sample === 'function' ? m.sample({ today, addDays, uid }) : m.sample;
      if (s) Object.keys(s).forEach((c) => (out[c] = (out[c] || []).concat(s[c])));
    });
    return out;
  }
  function loadSample() {
    const all = sampleCollections();
    Object.keys(all).forEach((c) => { if (!store.list(c).length) all[c].forEach((r) => store.put(c, r, { raw: true })); });
    try { localStorage.setItem(LS + '_sample', '1'); } catch {}
    toast('Sample data loaded');
  }
  /** Delete every row in the given collections (admin only). Never touches people or sign-in access. */
  async function clearCollections(colls) {
    if (!isAdmin()) { toast('Only admins can delete data', 'bad'); return 0; }
    colls = colls.filter((c) => c !== 'people');
    let n = 0;
    if (sb) {
      const { data, error } = await sb.rpc('admin_clear', { colls });
      if (error) {
        // Older schema without admin_clear(): delete row by row (only rows this admin can see).
        if (!/admin_clear|function/i.test(error.message || '')) throw error;
        for (const c of colls) { const ids = store.list(c).map((r) => r.id); for (let i = 0; i < ids.length; i += 200) { const { error: e2 } = await sb.from('records').delete().eq('coll', c).in('id', ids.slice(i, i + 200)); if (e2) throw e2; } n += ids.length; }
      } else n = data || 0;
    } else colls.forEach((c) => { n += store.list(c).length; });
    colls.forEach((c) => { cache.set(c, []); if (!sb) lsWrite(c); emit(c); });
    return n;
  }
  function clearAll() {
    store.collections().forEach((c) => store.list(c).slice().forEach((r) => store.remove(c, r.id, { raw: true })));
    try { localStorage.removeItem(LS + '_sample'); } catch {}
    toast('All data cleared');
  }

  // ---------------------------------------------------------------- boot
  let booted = false;
  function shell() {
    document.body.innerHTML =
      '<div class="shell"><aside class="side"><div class="brand">' + MARK + '<div><b>Huguenot OS</b><small>위그노 헬스케어</small></div></div><nav class="nav"></nav>' +
      (account ? '' : '<div class="side-foot"><div class="demo"><div><label for="me">Viewing as</label><select id="me"></select></div><div><label for="drole">Access</label><select id="drole"><option value="admin">Admin</option><option value="member"' + (isAdmin() ? '' : ' selected') + '>Member</option></select></div></div><div class="mode"><span class="dot"></span>Demo mode: this browser only</div></div>') + '</aside>' +
      '<div class="main"><div class="topbar"><button class="btn ghost icon menu" aria-label="Menu">' + icon('menu') + '</button><div class="search">' + icon('search', 16) + '<input id="q" type="text" placeholder="Search tasks, projects, docs, accounts…  ( / )" autocomplete="off"><div class="results" hidden></div></div><div class="bellw"><button class="btn ghost icon bell" id="bell" aria-label="Notifications" aria-haspopup="true" aria-expanded="false">' + icon('bell') + '<span class="nbadge" hidden></span></button><div class="npanel" hidden></div></div><button class="btn ghost langsw" id="langsw" data-no-i18n title="' + (window.HHOS_I18N && window.HHOS_I18N.lang === 'ko' ? '영어로 보기' : '한국어로 보기') + '">' + (window.HHOS_I18N && window.HHOS_I18N.lang === 'ko' ? 'EN' : '한') + '</button><button class="btn" id="newtask">' + icon('plus', 16) + '<span>New task</span></button><a href="#settings" class="btn ghost icon setbtn" id="setbtn" aria-label="Settings" title="Settings">' + icon('settings') + '</a>' + (account ? '<div class="acctw"><button class="acctbtn" id="acctbtn" aria-haspopup="true" aria-expanded="false" aria-label="Account" title="' + esc(account.email) + '">' + avatar(account.person_id) + '</button><div class="amenu" hidden></div></div>' : '') + '</div>' +
      '<div id="banner"></div><main class="view"></main></div></div>';
    document.querySelector('.menu').onclick = () => document.querySelector('.side').classList.toggle('open');
    document.querySelector('#newtask').onclick = () => taskModal(null);
    const meSel = document.querySelector('#me'); if (meSel) meSel.onchange = (e) => setMe(e.target.value);
    bindSignOut(document);
    bindAcctMenu();
    const dr = document.querySelector('#drole'); if (dr) dr.onchange = () => { try { localStorage.setItem(LS + '_demorole', dr.value); } catch {} render(); bell(); };
    bindSearch();
    bindBell();
  }
  function bell() {
    const b = document.querySelector('#bell'); if (!b) return;
    const n = notifs.unread(); const badge = b.querySelector('.nbadge');
    badge.hidden = !n; badge.textContent = n > 99 ? '99+' : String(n);
    b.setAttribute('aria-label', n ? n + ' unread notifications' : 'Notifications');
    const p = document.querySelector('.npanel'); if (p && !p.hidden) drawPanel();
  }
  function drawPanel() {
    const p = document.querySelector('.npanel');
    const list = notifs.mine().slice(0, 15);
    p.innerHTML = '<header><b>Notifications</b>' + (notifs.unread() ? '<button type="button" class="btn sm ghost" data-all>Mark all read</button>' : '') + '</header>' +
      (list.length ? list.map(notifs.item).join('') : '<div class="empty" style="border:0">Nothing new. When someone assigns, asks, comments on or changes your work, it shows up here.</div>') +
      '<footer><a href="#inbox" data-inbox>Open inbox</a></footer>';
    const all = p.querySelector('[data-all]'); if (all) all.onclick = (e) => { e.stopPropagation(); notifs.readAll(); };
    p.querySelector('[data-inbox]').onclick = () => closePanel();
    notifs.bind(p, closePanel);
  }
  function closePanel() { const p = document.querySelector('.npanel'); if (p) p.hidden = true; const b = document.querySelector('#bell'); if (b) b.setAttribute('aria-expanded', 'false'); }
  function bindBell() {
    const b = document.querySelector('#bell'); const p = document.querySelector('.npanel');
    b.onclick = (e) => { e.stopPropagation(); if (p.hidden) { p.hidden = false; b.setAttribute('aria-expanded', 'true'); drawPanel(); } else closePanel(); };
    const ls = document.getElementById('langsw'); if (ls) ls.onclick = () => window.HHOS_I18N && window.HHOS_I18N.setLang(window.HHOS_I18N.lang === 'ko' ? 'en' : 'ko');
    document.addEventListener('click', (e) => { if (!e.target.closest('.bellw') && !e.target.closest('.overlay')) closePanel(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePanel(); });
    store.on('notifications', bell); store.on('tasks', () => { if (!p.hidden) drawPanel(); });
    bell();
  }
  function banner() {
    const b = document.querySelector('#banner'); if (!b) return;
    let isSample = false; try { isSample = localStorage.getItem(LS + '_sample') === '1'; } catch {}
    if (store.mode === 'local' && isSample) {
      b.innerHTML = '<div class="banner"><b>Sample data</b><span>Names come from the December 2026 strategy brief; numbers and dates are invented. Everything stays in this browser.</span><button class="btn sm ghost" id="bset">Clear or connect</button></div>';
      b.querySelector('#bset').onclick = () => go('settings');
    } else b.innerHTML = '';
  }

  const ROLE_LABEL = { admin: 'Admin', member: 'Member', viewer: 'Viewer (read-only)' };
  // Sign out of this browser only (scope 'local'): no server round trip that can fail or hang.
  // The default 'global' scope calls the server first and keeps the stored session when that call
  // errors, so the page reloaded straight back in. Stored tokens are also cleared by hand as a backstop.
  let signingOut = false;
  async function signOut() {
    if (signingOut) return; signingOut = true;
    document.querySelectorAll('[data-signout]').forEach((b) => { b.disabled = true; const s = b.querySelector('span') || b; s.textContent = tr('Signing out…', '로그아웃 중…'); });
    try { if (sb) await Promise.race([sb.auth.signOut({ scope: 'local' }), new Promise((r) => setTimeout(r, 2500))]); } catch {}
    try { [localStorage, sessionStorage].forEach((st) => Object.keys(st).filter((k) => /^sb-.+-auth-token/.test(k) || k.startsWith('supabase.auth')).forEach((k) => st.removeItem(k))); } catch {}
    location.replace(location.origin + location.pathname);
  }
  function bindSignOut(root) { root.querySelectorAll('[data-signout]').forEach((b) => (b.onclick = signOut)); }
  function closeAcct() { const m = document.querySelector('.amenu'); if (m) m.hidden = true; const b = document.querySelector('#acctbtn'); if (b) b.setAttribute('aria-expanded', 'false'); }
  function bindAcctMenu() {
    const b = document.querySelector('#acctbtn'); const m = document.querySelector('.amenu'); if (!b || !m) return;
    b.onclick = (e) => {
      e.stopPropagation();
      if (!m.hidden) return closeAcct();
      m.innerHTML = '<header>' + avatar(account.person_id) + '<div><b>' + esc(personName(account.person_id)) + '</b><span>' + esc(account.email) + '</span><small><span class="dot ok"></span>' + esc(tr(ROLE_LABEL[account.role] || account.role, ROLE_KO[account.role]) + tr(' · shared team data', ' · 팀 공유 데이터')) + '</small></div></header>' +
        '<button type="button" data-email>' + icon('mail', 16) + '<span>Change sign-in email</span></button>' +
        '<button type="button" class="out" data-signout>' + icon('logout', 16) + '<span>Sign out</span></button>';
      m.hidden = false; b.setAttribute('aria-expanded', 'true');
      m.querySelector('[data-email]').onclick = () => { closeAcct(); changeEmail(); };
      bindSignOut(m);
    };
    document.addEventListener('click', (e) => { if (!e.target.closest('.acctw')) closeAcct(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAcct(); });
  }
  const ROLE_KO = { admin: '관리자', member: '멤버', viewer: '보기 전용' };
  /** Switch the email this person signs in with. Access is the members allowlist, so the new
      address must be on it first: admins add it themselves, members ask the admins. */
  function changeEmail() {
    if (!account) return;
    const admin = isAdmin();
    const ui0 = modal({
      title: tr('Change sign-in email', '로그인 이메일 변경'),
      saveLabel: admin ? tr('Add and continue', '추가하고 계속') : tr('Send request', '요청 보내기'),
      body: '<div class="form"><div class="field full"><label>' + esc(tr('Current email', '현재 이메일')) + '</label><input value="' + esc(account.email) + '" readonly data-no-i18n></div>' +
        '<div class="field full"><label for="newem">' + esc(tr('New email', '새 이메일')) + '</label><input type="email" name="email" id="newem" required autocomplete="email" data-no-i18n></div>' +
        '<p class="small muted field full" style="margin:0">' + esc(admin
          ? tr('The new address gets the same person and role as this one. You then sign out and sign in with it. Your current address keeps working until you remove it in Settings, so a typo cannot lock you out.', '새 주소는 지금과 같은 사람과 권한으로 등록됩니다. 그다음 로그아웃하고 새 주소로 로그인하세요. 현재 주소는 설정에서 지울 때까지 계속 쓸 수 있어 오타가 있어도 잠기지 않습니다.')
          : tr('Admins decide who can sign in. This asks them to add the new address for you. When they have, sign out and sign in with it.', '로그인 권한은 관리자가 정합니다. 새 주소를 추가해 달라고 관리자에게 요청합니다. 추가되면 로그아웃하고 새 주소로 로그인하세요.')) + '</p><p class="small" id="emmsg" style="margin:0;color:var(--bad)"></p></div>',
      onSave(f) {
        const email = String(f.querySelector('#newem').value || '').trim().toLowerCase();
        const msg = f.querySelector('#emmsg');
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg.textContent = tr('Enter a full email address.', '이메일 주소를 정확히 입력하세요.'); return false; }
        if (email === account.email) { msg.textContent = tr('That is the address you use now.', '지금 쓰는 주소입니다.'); return false; }
        const btn = f.querySelector('[type=submit]'); btn.disabled = true;
        (async () => {
          try {
            if (admin) {
              await members.save({ email, person_id: account.person_id, role: account.role, active: true });
              try { localStorage.setItem(LS + '_email', email); } catch {}
              f.querySelector('.body').innerHTML = '<p style="margin-top:0">' + esc(tr(email + ' can now sign in as you.', email + ' 주소로 이제 로그인할 수 있습니다.')) + '</p><p class="small muted" style="margin:0">' + esc(tr('Sign out, then sign in with the new address. Afterwards, remove the old one in Settings, Your sign-in.', '로그아웃한 뒤 새 주소로 로그인하세요. 그다음 설정의 내 로그인에서 예전 주소를 지우세요.')) + '</p>';
              btn.remove();
              f.querySelectorAll('footer [data-x]').forEach((x) => { x.textContent = tr('Close', '닫기'); });
              const so = document.createElement('button'); so.type = 'button'; so.className = 'btn primary'; so.setAttribute('data-signout', '');
              so.innerHTML = icon('logout', 15) + '<span>' + esc(tr('Sign out now', '지금 로그아웃')) + '</span>';
              f.querySelector('footer').appendChild(so); bindSignOut(f);
            } else {
              const list = await members.list();
              const admins = [...new Set(list.filter((m) => m.role === 'admin' && m.active).map((m) => m.person_id))];
              admins.forEach((to) => notify(to, { type: 'request', text: personName(me(), true) + tr(' asks to sign in with ' + email + '. Add it under Settings, Sign-in access.', '님이 ' + email + ' 주소로 로그인하게 해 달라고 요청했습니다. 설정의 로그인 권한에서 추가하세요.'), link: { href: 'settings/people' } }));
              toast(admins.length ? tr('Request sent to your admins', '관리자에게 요청을 보냈습니다') : tr('No admin found to ask', '요청할 관리자가 없습니다'), admins.length ? '' : 'bad');
              ui0.close();
            }
          } catch (err) { btn.disabled = false; msg.textContent = err.message || String(err); }
        })();
        return false;
      },
    });
  }
  function authCard(inner) {
    document.body.innerHTML = '<div style="min-height:100vh;display:grid;place-items:center;padding:16px;background:var(--bg)"><div class="card" style="width:min(420px,100%);padding:28px"><div class="brand" style="padding:0 0 18px">' + MARK + '<div><b>Huguenot OS</b><small class="muted">위그노 헬스케어 · Team sign in</small></div></div>' + inner + '</div></div>';
  }
  function signInScreen(note) {
    let email = '';
    try { email = localStorage.getItem(LS + '_email') || ''; } catch {}
    const step1 = () => {
      authCard('<button type="button" class="btn" id="google" style="width:100%;min-height:44px;gap:10px"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>Continue with Google</button>' + (window.HHOS_PWA && HHOS_PWA.ios && HHOS_PWA.standalone() ? '<p class="small muted" style="margin:8px 0 0">' + esc(tr('In the installed app on iPhone and iPad, use the email code: Google sign-in can finish in Safari instead of the app.', '아이폰과 아이패드에 설치한 앱에서는 이메일 코드를 쓰세요. Google 로그인은 앱이 아닌 Safari에서 끝날 수 있습니다.')) + '</p>' : '') + '<div class="row muted small" style="margin:16px 0;flex-wrap:nowrap"><span style="flex:1;border-top:1px solid var(--line)"></span>or use an email code<span style="flex:1;border-top:1px solid var(--line)"></span></div><form id="f1"><div class="field"><label for="em">Work email</label><input type="email" id="em" required autocomplete="email" value="' + esc(email) + '"></div><button class="btn primary" style="width:100%;margin-top:14px">Send me a sign-in code</button><p class="muted small" id="msg" style="margin:12px 0 0">' + esc(note || 'Only team members added by an admin can get in.') + '</p></form>');
      document.querySelector('#google').onclick = async (e) => {
        e.target.disabled = true;
        const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } });
        if (error) { e.target.disabled = false; document.querySelector('#msg').textContent = 'Google sign-in failed: ' + error.message; }
      };
      document.querySelector('#f1').onsubmit = async (e) => {
        e.preventDefault();
        email = document.querySelector('#em').value.trim().toLowerCase();
        const btn = e.target.querySelector('button'); btn.disabled = true; btn.textContent = 'Sending…';
        const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true } });
        if (error) { btn.disabled = false; btn.textContent = 'Send me a sign-in code'; document.querySelector('#msg').textContent = 'Could not send: ' + error.message; return; }
        try { localStorage.setItem(LS + '_email', email); } catch {}
        step2();
      };
    };
    const step2 = () => {
      authCard('<form id="f2"><p style="margin:0 0 12px">We sent an email to <b>' + esc(email) + '</b>. Click the link in it, or type the code here.</p><div class="field"><label for="code">Sign-in code</label><input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" required style="font-size:22px;letter-spacing:.2em;text-align:center"></div><button class="btn primary" style="width:100%;margin-top:14px">Sign in</button><p class="muted small" id="msg" style="margin:12px 0 0">The code expires in one hour. <a href="#" id="back">Use a different email</a></p></form>');
      document.querySelector('#code').focus();
      document.querySelector('#back').onclick = (e) => { e.preventDefault(); step1(); };
      document.querySelector('#f2').onsubmit = async (e) => {
        e.preventDefault();
        const token = document.querySelector('#code').value.replace(/\s/g, '');
        const btn = e.target.querySelector('button'); btn.disabled = true; btn.textContent = 'Checking…';
        const { error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
        if (error) { btn.disabled = false; btn.textContent = 'Sign in'; document.querySelector('#msg').textContent = 'That code did not work: ' + error.message; return; }
        location.reload();
      };
    };
    step1();
  }
  function noAccessScreen(email) {
    authCard('<h2 style="margin-bottom:8px">No access yet</h2><p>You are signed in as <b>' + esc(email) + '</b>, but this address is not on the Huguenot OS team list.</p><p class="muted small">Ask an admin to add it under Settings, Sign-in access. Then reload this page. If you used the wrong Google account, sign out and choose another.</p><div class="row" style="margin-top:14px"><button class="btn primary" id="rl">Reload</button><button class="btn" data-signout>Sign out</button></div>');
    document.querySelector('#rl').onclick = () => location.reload();
    bindSignOut(document);
  }

  // Team list with sign-in access (admins manage it in Settings).
  const members = {
    async list() { if (!sb) return []; const { data, error } = await sb.from('members').select('*').order('created_at'); if (error) throw error; return data; },
    async save(m) { const row = { email: String(m.email).trim().toLowerCase(), person_id: m.person_id, role: m.role || 'member', active: m.active !== false, created_by: authEmail }; const { error } = await sb.from('members').upsert(row); if (error) throw error; },
    async remove(email) { const { error } = await sb.from('members').delete().eq('email', email); if (error) throw error; },
  };

  async function boot() {
    try {
      if (await connectSupabase()) {
        const { data } = await sb.auth.getSession();
        if (!data.session) return signInScreen();
        authEmail = String(data.session.user.email || '').toLowerCase();
        sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT' && !signingOut) location.replace(location.origin + location.pathname); });
        const { data: mine, error: mErr } = await sb.from('members').select('email,person_id,role,active').eq('email', authEmail).maybeSingle();
        if (mErr) throw new Error(/members|relation|schema cache/i.test(mErr.message || '') ? 'The database is not set up yet. Run supabase/schema.sql in the Supabase SQL editor, then reload. (' + mErr.message + ')' : mErr.message);
        if (!mine || !mine.active) return noAccessScreen(authEmail);
        account = mine;
        document.body.innerHTML = '<div style="padding:40px" class="muted">Loading team data…</div>';
        await loadAllFromSupabase();
      }
    } catch (e) {
      console.error(e);
      document.body.innerHTML = '<div style="padding:40px"><h2>Could not reach the team database</h2><p class="muted">' + esc(e.message || e) + '</p><button class="btn" onclick="location.reload()">Try again</button></div>';
      return;
    }
    // First visit in demo mode: load sample data so the OS opens mid-use.
    try {
      if (store.mode === 'local' && localStorage.getItem(LS + '_seeded') !== '1') {
        localStorage.setItem(LS + '_seeded', '1');
        if (!store.collections().length) loadSample();
      }
    } catch {}
    shell();
    booted = true;
    banner();
    let navT = 0;
    store.on('*', (c) => { if (['people', 'projects', 'tasks'].includes(c)) { clearTimeout(navT); navT = setTimeout(renderNav, 60); } });
    window.addEventListener('hashchange', render);
    render();
    document.dispatchEvent(new CustomEvent('hhos:ready'));
  }

  window.HHOS = { register, store, ui, people, person, me, modules, members, get account() { return account; }, isAdmin, notifs, teams, signOut, changeEmail, loadSample, clearAll, clearCollections, sampleCollections, refresh: render, refreshBanner: banner, get supabase() { return sb; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else setTimeout(boot, 0);
})();
