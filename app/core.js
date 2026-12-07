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
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtDate(s, opts) {
    if (!s) return '';
    if (String(s).length > 10) { const d = new Date(s); return MON[d.getMonth()] + ' ' + d.getDate() + (opts && opts.time ? ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) : ''); }
    const d = parseDay(s); const y = d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : '';
    return MON[d.getMonth()] + ' ' + d.getDate() + y;
  }
  function relDay(s) {
    if (!s) return '';
    const n = daysBetween(today(), s);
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
  const emit = (coll) => { (listeners.get(coll) || []).forEach((f) => { try { f(); } catch (e) { console.error(e); } }); (listeners.get('*') || []).forEach((f) => f(coll)); };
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
    put(coll, row) {
      if (account && account.role === 'viewer') { toast('Your account is read-only', 'bad'); return Object.assign({}, row); }
      const rows = store.list(coll);
      const now = new Date().toISOString();
      const existing = row.id ? rows.find((r) => r.id === row.id) : null;
      const saved = Object.assign({}, existing || { createdAt: now }, row, { id: row.id || uid(), updatedAt: now });
      cache.set(coll, existing ? rows.map((r) => (r.id === saved.id ? saved : r)) : rows.concat([saved]));
      emit(coll);
      if (sb) {
        const { id, ...data } = saved;
        sb.from('records').upsert({ coll, id, data, updated_at: now }).then(({ error }) => error && fail(error.message));
      } else lsWrite(coll);
      return saved;
    },
    remove(coll, id) {
      if (account && account.role === 'viewer') { toast('Your account is read-only', 'bad'); return; }
      cache.set(coll, store.list(coll).filter((r) => r.id !== id));
      emit(coll);
      if (sb) sb.from('records').delete().eq('coll', coll).eq('id', id).then(({ error }) => error && fail(error.message));
      else lsWrite(coll);
    },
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
  };

  window.addEventListener('storage', (e) => {
    if (sb || !e.key || !e.key.startsWith(LS)) return;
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
  function personName(id, short) { const p = person(id); if (!p) return id ? String(id) : 'Unassigned'; return short ? p.name.split(' ')[0] : p.name + (p.ko ? ' ' + p.ko : ''); }
  function avatar(id, cls) {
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
  function setMe(id) { try { localStorage.setItem(LS + 'me', id); } catch {} render(); }
  function personOptions(sel, allowNone) {
    return (allowNone ? '<option value="">Unassigned</option>' : '') + people().map((p) => '<option value="' + esc(p.id) + '"' + (p.id === sel ? ' selected' : '') + '>' + esc(p.name + (p.ko ? ' ' + p.ko : '')) + '</option>').join('');
  }

  // ---------------------------------------------------------------- icons (lucide, MIT)
  const ICONS = {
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
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    file: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5z"/><path d="M14 2v6h6"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    hash: '<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>',
    roles: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    pulse: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    dot: '<circle cx="12" cy="12" r="4"/>',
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
  function dueHtml(t) {
    if (!t.due) return '';
    const n = daysBetween(today(), t.due); const cls = t.status !== 'done' && n < 0 ? 'over' : n === 0 && t.status !== 'done' ? 'today' : '';
    return '<span class="due ' + cls + '">' + esc(relDay(t.due)) + '</span>';
  }
  function taskRow(t, opts) {
    opts = opts || {};
    const proj = t.projectId ? store.get('projects', t.projectId) : null;
    return '<div class="trow' + (t.status === 'done' ? ' done' : '') + '" data-task="' + esc(t.id) + '"><input type="checkbox" data-done ' + (t.status === 'done' ? 'checked' : '') + ' aria-label="Mark done"><span class="prio ' + esc(t.priority || 'low') + '" title="' + esc(t.priority || '') + ' priority"></span><span class="t">' + esc(t.title) + '</span><span class="meta">' +
      (proj && !opts.noProject ? '<span class="pill">' + (proj.color ? '<i class="pdot" style="background:' + esc(proj.color) + '"></i>' : '') + esc(proj.name) + '</span>' : '') + (t.link && t.link.module ? '<span class="pill info">' + esc(t.link.label || t.link.module) + '</span>' : '') + (opts.status ? statusPill(t.status) : '') + dueHtml(t) + (opts.noAvatar ? '' : avatar(t.assignee)) + '</span></div>';
  }
  /** Wire clicks on task rows inside el. */
  function bindTaskRows(el) {
    el.querySelectorAll('[data-task]').forEach((row) => {
      const id = row.getAttribute('data-task');
      const cb = row.querySelector('[data-done]');
      if (cb) { cb.onclick = (e) => { e.stopPropagation(); const t = store.get('tasks', id); if (t) store.put('tasks', { id, status: cb.checked ? 'done' : (t.prevStatus || 'todo'), prevStatus: t.status, doneAt: cb.checked ? new Date().toISOString() : null }); }; }
      row.addEventListener('click', (e) => { if (e.target.closest('[data-done]')) return; taskModal(store.get('tasks', id)); });
    });
  }
  function taskModal(t, defaults) {
    t = t || Object.assign({ status: 'todo', priority: 'med', assignee: me() }, defaults || {});
    const projects = store.list('projects');
    const sprints = store.list('sprints').filter((s) => !t.projectId || s.projectId === t.projectId);
    const goals = store.list('goals');
    const comments = (t.comments || []).map((c) => '<div style="padding:8px 0;border-top:1px solid var(--line)"><div class="row small">' + avatar(c.by) + '<b>' + esc(personName(c.by, true)) + '</b><span class="muted">' + esc(timeAgo(c.at)) + '</span></div><div style="white-space:pre-wrap;margin-top:4px">' + esc(c.text) + '</div></div>').join('');
    const body = '<div class="form">' +
      '<div class="field full"><label>Task</label><input name="title" required value="' + esc(t.title || '') + '" placeholder="What needs to be done?"></div>' +
      '<div class="field"><label>Assignee</label><select name="assignee">' + personOptions(t.assignee, true) + '</select></div>' +
      '<div class="field"><label>Due date</label><input type="date" name="due" value="' + esc(t.due || '') + '"></div>' +
      '<div class="field"><label>Status</label><select name="status">' + STATUSES.map(([v, l]) => '<option value="' + v + '"' + (t.status === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div>' +
      '<div class="field"><label>Priority</label><select name="priority">' + PRIOS.map(([v, l]) => '<option value="' + v + '"' + (t.priority === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div>' +
      '<div class="field"><label>Project</label><select name="projectId"><option value="">No project</option>' + projects.map((p) => '<option value="' + esc(p.id) + '"' + (p.id === t.projectId ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></div>' +
      '<div class="field"><label>Sprint</label><select name="sprintId"><option value="">Backlog (no sprint)</option>' + sprints.filter((s) => s.status !== 'done' || s.id === t.sprintId).map((s) => '<option value="' + esc(s.id) + '"' + (s.id === t.sprintId ? ' selected' : '') + '>' + esc(s.name) + '</option>').join('') + '</select></div>' +
      (POINTS ? '<div class="field"><label>Story points</label><input type="number" min="0" step="1" name="points" value="' + esc(t.points == null ? '' : t.points) + '"></div>' : '') +
      '<div class="field"><label>Supports goal</label><select name="goalId"><option value="">None</option>' + goals.map((g) => '<option value="' + esc(g.id) + '"' + (g.id === t.goalId ? ' selected' : '') + '>' + esc(g.title) + '</option>').join('') + '</select></div>' +
      '<div class="field full"><label>Details</label><textarea name="description" placeholder="Notes, links, acceptance criteria">' + esc(t.description || '') + '</textarea></div>' +
      (t.id ? '<div class="field full"><label>Comments</label>' + (comments || '<div class="muted small">No comments yet.</div>') + '<textarea name="_comment" placeholder="Add a comment" style="min-height:60px;margin-top:6px"></textarea></div>' : '') +
      (t.link && t.link.module ? '<div class="field full"><span>Linked to</span><a href="#' + esc(t.link.module) + '/' + esc(t.link.id || '') + '" class="btn sm" data-x style="align-self:flex-start">' + esc(t.link.label || t.link.module) + '</a></div>' : '') +
      '</div>';
    modal({
      title: t.id ? 'Edit task' : 'New task', body, wide: true,
      onSave(form) {
        const d = formData(form); const c = d._comment; delete d._comment;
        if (!d.title) return false;
        const row = Object.assign({}, t, d);
        if (c) row.comments = (t.comments || []).concat([{ by: me(), at: new Date().toISOString(), text: c }]);
        if (d.status === 'done' && t.status !== 'done') row.doneAt = new Date().toISOString();
        if (!t.id) row.createdBy = me();
        store.put('tasks', row);
        toast(t.id ? 'Task saved' : 'Task added');
      },
      onDelete: t.id ? () => { store.remove('tasks', t.id); toast('Task deleted'); } : null,
      onOpen(form) {
        const ps = form.querySelector('[name=projectId]'), ss = form.querySelector('[name=sprintId]');
        ps.onchange = () => { const list = store.list('sprints').filter((s) => s.projectId === ps.value && s.status !== 'done'); ss.innerHTML = '<option value="">Backlog (no sprint)</option>' + list.map((s) => '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>').join(''); };
        form.querySelectorAll('a[data-x]').forEach((a) => a.addEventListener('click', () => setTimeout(() => document.querySelector('.overlay')?.remove(), 0)));
      },
    });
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

  const ui = { points: POINTS, taskWeight, personColor, esc, uid, today, ymd, parseDay, addDays, daysBetween, fmtDate, relDay, timeAgo, krw, safeUrl, icon, toast, modal, formData, confirmBtn, addTask, taskModal, taskRow, bindTaskRows, statusPill, dueHtml, avatar, personName, personOptions, live, md, copyText, download, STATUSES, PRIOS, go };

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
  const GROUP_ORDER = ['Workspace', 'Plan', 'Sales', 'Finance', 'Company', 'Other'];
  function sortedModules() {
    return modules.filter((m) => !m.hidden).slice().sort((a, b) => {
      const ga = GROUP_ORDER.indexOf(a.group || 'Other'), gb = GROUP_ORDER.indexOf(b.group || 'Other');
      return (ga < 0 ? 99 : ga) - (gb < 0 ? 99 : gb) || (a.order || 50) - (b.order || 50);
    });
  }
  const ICON_FALLBACK = { crm: 'crm', invoices: 'invoice', roles: 'roles' };

  function renderNav() {
    const nav = document.querySelector('.nav'); if (!nav) return;
    let html = ''; let grp = null;
    const r = route();
    sortedModules().forEach((m) => {
      const g = m.group || 'Other';
      if (g !== grp) { html += '<div class="grp">' + esc(g) + '</div>'; grp = g; }
      const badge = typeof m.badge === 'function' ? m.badge(ctxFor(m, {})) : null;
      html += '<a href="#' + esc(m.id) + '" class="' + (r.id === m.id ? 'on' : '') + '">' + icon(m.icon || ICON_FALLBACK[m.id] || 'dot') + '<span>' + esc(m.label) + '</span>' + (badge ? '<span class="count">' + esc(badge) + '</span>' : '') + '</a>';
    });
    nav.innerHTML = html;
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
    Object.keys(all).forEach((c) => { if (!store.list(c).length) all[c].forEach((r) => store.put(c, r)); });
    try { localStorage.setItem(LS + '_sample', '1'); } catch {}
    toast('Sample data loaded');
  }
  function clearAll() {
    store.collections().forEach((c) => store.list(c).slice().forEach((r) => store.remove(c, r.id)));
    try { localStorage.removeItem(LS + '_sample'); } catch {}
    toast('All data cleared');
  }

  // ---------------------------------------------------------------- boot
  let booted = false;
  function shell() {
    document.body.innerHTML =
      '<div class="shell"><aside class="side"><div class="brand"><span class="mark">' + '<svg width="18" height="18" viewBox="0 0 32 32"><path d="M9 7v18M23 7v18M9 16h14" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>' + '</span><div><b>Huguenot OS</b><small>위그노 헬스케어</small></div></div><nav class="nav"></nav>' +
      '<div class="side-foot">' + (account
        ? '<div class="acct"><div class="row" style="flex-wrap:nowrap;gap:8px">' + avatar(account.person_id) + '<div style="min-width:0"><b style="display:block;font-size:13px">' + esc(personName(account.person_id)) + '</b><span style="color:var(--side-muted);font-size:12px;overflow-wrap:anywhere">' + esc(account.email) + '</span></div></div><div class="mode"><span class="dot ok"></span>' + esc(ROLE_LABEL[account.role] || account.role) + ' · shared team data</div><button class="btn sm ghost" id="signout" style="color:var(--side-muted);margin-top:6px;padding-left:0">Sign out</button></div>'
        : '<label for="me">Viewing as</label><select id="me"></select><div class="mode"><span class="dot"></span>Demo mode: this browser only</div>') + '</div></aside>' +
      '<div class="main"><div class="topbar"><button class="btn ghost icon menu" aria-label="Menu">' + icon('menu') + '</button><div class="search">' + icon('search', 16) + '<input id="q" type="text" placeholder="Search tasks, projects, docs, accounts…  ( / )" autocomplete="off"><div class="results" hidden></div></div><button class="btn" id="newtask">' + icon('plus', 16) + '<span>New task</span></button></div>' +
      '<div id="banner"></div><main class="view"></main></div></div>';
    document.querySelector('.menu').onclick = () => document.querySelector('.side').classList.toggle('open');
    document.querySelector('#newtask').onclick = () => taskModal(null);
    const meSel = document.querySelector('#me'); if (meSel) meSel.onchange = (e) => setMe(e.target.value);
    const so = document.querySelector('#signout'); if (so) so.onclick = signOut;
    bindSearch();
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
  const MARK = '<span class="mark"><svg width="18" height="18" viewBox="0 0 32 32"><path d="M9 7v18M23 7v18M9 16h14" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg></span>';
  async function signOut() { try { await sb.auth.signOut(); } catch {} location.hash = ''; location.reload(); }
  function authCard(inner) {
    document.body.innerHTML = '<div style="min-height:100vh;display:grid;place-items:center;padding:16px;background:var(--bg)"><div class="card" style="width:min(420px,100%);padding:28px"><div class="brand" style="padding:0 0 18px">' + MARK + '<div><b>Huguenot OS</b><small class="muted">위그노 헬스케어 · Team sign in</small></div></div>' + inner + '</div></div>';
  }
  function signInScreen(note) {
    let email = '';
    try { email = localStorage.getItem(LS + '_email') || ''; } catch {}
    const step1 = () => {
      authCard('<button type="button" class="btn" id="google" style="width:100%;min-height:44px;gap:10px"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>Continue with Google</button><div class="row muted small" style="margin:16px 0;flex-wrap:nowrap"><span style="flex:1;border-top:1px solid var(--line)"></span>or use an email code<span style="flex:1;border-top:1px solid var(--line)"></span></div><form id="f1"><div class="field"><label for="em">Work email</label><input type="email" id="em" required autocomplete="email" value="' + esc(email) + '"></div><button class="btn primary" style="width:100%;margin-top:14px">Send me a sign-in code</button><p class="muted small" id="msg" style="margin:12px 0 0">' + esc(note || 'Only team members added by an admin can get in.') + '</p></form>');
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
    authCard('<h2 style="margin-bottom:8px">No access yet</h2><p>You are signed in as <b>' + esc(email) + '</b>, but this address is not on the Huguenot OS team list.</p><p class="muted small">Ask an admin to add it under Settings, Sign-in access. Then reload this page. If you used the wrong Google account, sign out and choose another.</p><div class="row" style="margin-top:14px"><button class="btn primary" id="rl">Reload</button><button class="btn" id="so">Sign out</button></div>');
    document.querySelector('#rl').onclick = () => location.reload();
    document.querySelector('#so').onclick = signOut;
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
        sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') location.reload(); });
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
    store.on('*', (c) => { if (c === 'people') renderNav(); });
    window.addEventListener('hashchange', render);
    render();
  }

  window.HHOS = { register, store, ui, people, person, me, modules, members, get account() { return account; }, isAdmin: () => !account || account.role === 'admin', signOut, loadSample, clearAll, sampleCollections, refresh: render, refreshBanner: banner, get supabase() { return sb; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else setTimeout(boot, 0);
})();
