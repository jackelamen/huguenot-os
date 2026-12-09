/* Huguenot OS · Task files: attach photos, screenshots and documents to a task.
   Collection: task_files { taskId, name, size, type, path (Storage key) | dataUrl (demo), w, h, by, at }
   Files live in the private Supabase Storage bucket "files" under tasks/<taskId>/. Only signed-in members can
   read them, through links signed for one hour. Rules (both here and in supabase/schema.sql):
   - anyone who can edit (not viewers) may attach to any task they can see, like a comment;
   - the uploader (by) or an admin removes a file; when a task is deleted, its files go with it;
   - practice mode (tutorials) never uploads: the file is shown from memory and dropped when practice ends.
   window.HHOS_FILES: bind(form, task), flush(form, savedTask), count(taskId), dropTask(taskId), badge(taskId). */
(function () {
  'use strict';
  const H = window.HHOS;
  const { store, ui } = H;
  const { esc, tr } = ui;
  const COLL = 'task_files';
  const MAX = 25 * 1048576;      // matches the bucket limit in supabase/schema.sql
  const DEMO_MAX = 2 * 1048576;  // demo mode keeps files inside this browser
  const MAX_BATCH = 10;
  const signed = new Map();      // path -> { url, exp }
  const local = new Map();       // practice rows: id -> object URL

  const fmtSize = (n) => (!n ? '' : n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(n < 10 * 1048576 ? 1 : 0) + ' MB');
  const isImg = (f) => /^image\/(png|jpe?g|gif|webp|avif|bmp|svg\+xml)$/i.test(f.type || '');
  const ext = (name) => { const m = /\.([a-z0-9]{1,5})$/i.exec(name || ''); return m ? m[1].toLowerCase() : ''; };
  const me = () => H.me();
  const viewer = () => !!(H.account && H.account.role === 'viewer');
  const canRemove = (f) => !viewer() && (H.isAdmin() || f.by === me());
  const filesOf = (taskId) => store.list(COLL).filter((f) => f.taskId === taskId).sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
  const touch = () => window.matchMedia && window.matchMedia('(hover: none)').matches;

  function css() {
    if (document.getElementById('tf-css')) return;
    const s = document.createElement('style'); s.id = 'tf-css';
    s.textContent = `
.tf{gap:8px}
.tf .tf-h{display:flex;align-items:baseline;gap:8px}
.tf .tf-h .n{color:var(--muted);font-size:12px;font-variant-numeric:tabular-nums}
.tf-imgs{display:grid;grid-template-columns:repeat(auto-fill,minmax(124px,1fr));gap:10px}
.tf-tile{position:relative;display:flex;flex-direction:column;gap:6px;min-width:0}
.tf-tile .ph{display:block;width:100%;aspect-ratio:4/3;border-radius:10px;overflow:hidden;background:var(--panel2);border:1px solid var(--line);cursor:zoom-in;padding:0}
.tf-tile .ph img{display:block;width:100%;height:100%;object-fit:cover}
.tf-tile .cap{font-size:12px;line-height:1.3;min-width:0}
.tf-tile .cap b{display:block;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tf-tile .cap span{color:var(--muted)}
.tf-list{display:flex;flex-direction:column;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.tf-list:empty{display:none}
.tf-row{display:grid;grid-template-columns:38px minmax(0,1fr) auto;gap:10px;align-items:center;padding:8px 10px;min-height:52px;background:var(--panel)}
.tf-row+.tf-row{border-top:1px solid var(--line)}
.tf-row .bx{width:38px;height:38px;border-radius:8px;background:var(--panel2);border:1px solid var(--line);display:grid;place-items:center;font-size:10px;font-weight:600;letter-spacing:.04em;color:var(--muted);text-transform:uppercase}
.tf-row a.nm,.tf-row .nm{display:block;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:inherit}
.tf-row a.nm:hover{color:var(--accent);text-decoration:underline}
.tf-row small{display:block;color:var(--muted);font-size:12px}
.tf-x{border:0;background:none;color:var(--muted);border-radius:8px;min-width:36px;height:36px;display:inline-grid;place-items:center;cursor:pointer;font:inherit;font-size:12px;padding:0 8px}
.tf-x:hover{background:var(--panel2);color:var(--ink)}
.tf-x.armed{color:#b42318;background:#fdecea;font-weight:600}
.tf-tile .tf-x{position:absolute;top:6px;right:6px;background:rgba(15,18,24,.62);color:#fff;height:28px;min-width:28px;opacity:0;transition:opacity .12s}
.tf-tile:hover .tf-x,.tf-tile .tf-x:focus-visible,.tf-tile .tf-x.armed{opacity:1}
.tf-tile .tf-x.armed{background:#b42318;color:#fff}
@media (hover:none){.tf-tile .tf-x{opacity:1}}
.tf-drop{display:flex;align-items:center;gap:12px;flex-wrap:wrap;border:1px dashed var(--line);border-radius:10px;padding:10px 12px;color:var(--muted);font-size:13px;transition:background .12s,border-color .12s}
.tf-drop .btn{flex:none}
.tf-over .tf-drop{border-color:var(--accent);border-style:solid;background:var(--accent-soft);color:var(--accent)}
.tf-busy{display:inline-block;width:14px;height:14px;border-radius:50%;border:2px solid var(--line);border-top-color:var(--accent);animation:tfspin .8s linear infinite;vertical-align:-2px}
@keyframes tfspin{to{transform:rotate(360deg)}}
.tf-pend{font-size:12px;color:var(--muted)}
.tf-lb{position:fixed;inset:0;z-index:200;background:rgba(10,12,16,.86);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px}
.tf-lb img{max-width:min(1200px,100%);max-height:calc(100vh - 140px);object-fit:contain;border-radius:8px;background:#fff}
.tf-lb>*{flex:none}
.tf-lb .tf-bar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:center;color:#fff;font-size:13px;max-width:100%}
.tf-lb .tf-bar span{color:rgba(255,255,255,.7)}
.tf-lb .tf-bar .btn{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.28);color:#fff;box-shadow:none}
.tf-lb .tf-bar .btn:hover{background:rgba(255,255,255,.22)}
.tf-lb .tf-bar b{font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:50vw}
.kc .clip,.trow .clip{display:inline-flex;align-items:center;gap:2px;color:var(--muted);font-size:12px;font-variant-numeric:tabular-nums}
@media(max-width:600px){.tf-imgs{grid-template-columns:repeat(2,minmax(0,1fr))}.tf-drop .hint-desk{display:none}}
`;
    document.head.appendChild(s);
  }

  // ------------------------------------------------------------ links
  async function sign(rows) {
    const sb = H.supabase; const now = Date.now();
    const need = rows.filter((f) => f.path && !(signed.get(f.path) && signed.get(f.path).exp > now + 60e3)).map((f) => f.path);
    if (sb && need.length) {
      const { data, error } = await sb.storage.from('files').createSignedUrls(need, 3600);
      if (!error && data) data.forEach((d) => { if (d.signedUrl && d.path) signed.set(d.path, { url: d.signedUrl, exp: now + 3600e3 }); });
    }
  }
  function urlOf(f) {
    if (local.has(f.id)) return local.get(f.id);
    if (f.driveId && !f.path) return f.link || '';
    if (f.dataUrl) return f.dataUrl;
    const s = f.path && signed.get(f.path);
    return s ? s.url : '';
  }

  // ------------------------------------------------------------ images
  /** Phone photos are often 4 to 8 MB. Large photos are scaled to 2560 px on the long side so they load fast. */
  async function shrink(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 1.5 * 1048576 || !window.createImageBitmap) return file;
    let bmp; try { bmp = await createImageBitmap(file); } catch { return file; }
    const long = Math.max(bmp.width, bmp.height), scale = Math.min(1, 2560 / long);
    if (scale === 1 && file.size < 4 * 1048576) { bmp.close && bmp.close(); return file; }
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close && bmp.close();
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.86));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[a-z0-9]+$/i, '') + '.jpg', { type: 'image/jpeg' });
  }
  function dims(file) {
    if (!isImg(file) || !window.createImageBitmap) return Promise.resolve(null);
    return createImageBitmap(file).then((b) => { const d = { w: b.width, h: b.height }; b.close && b.close(); return d; }, () => null);
  }
  function pastedName(file) {
    if (file.name && !/^image\.(png|jpe?g|gif|webp)$/i.test(file.name)) return file;
    const d = new Date(); const p = (n) => String(n).padStart(2, '0');
    const nm = tr('Screenshot ', '스크린샷 ') + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + '.' + p(d.getMinutes()) + '.' + p(d.getSeconds()) + '.' + (ext(file.name) || (file.type.split('/')[1] || 'png'));
    return new File([file], nm, { type: file.type });
  }


  // ------------------------------------------------------------ company Drive
  // When the company Drive is connected (Supabase secret DRIVE_SCRIPT_URL, docs/drive-setup.md) new files go to the
  // company Shared Drive, which every member can open in Google Drive. A small preview stays in Supabase Storage so
  // photos show on task cards. If Drive is not connected or fails, files go to Supabase Storage as before.
  const CHUNK = 12 * 262144;
  let driveOn = null;
  async function drivePost(path, init) {
    const { data } = await H.supabase.auth.getSession();
    const tok = data && data.session && data.session.access_token;
    const res = await fetch(window.HHOS_CONFIG.supabaseUrl + '/functions/v1/drive-files' + path, Object.assign({ method: 'POST' }, init, {
      headers: Object.assign({ Authorization: 'Bearer ' + tok, apikey: window.HHOS_CONFIG.supabaseAnonKey }, (init && init.headers) || {}),
    }));
    const out = await res.json().catch(() => ({}));
    if (!res.ok || out.error) { const e = new Error(out.error || 'Drive error ' + res.status); e.code = out.code; throw e; }
    return out;
  }
  function driveEnabled() {
    if (!H.supabase || store.practice.on) return Promise.resolve(false);
    if (!driveOn) driveOn = drivePost('', { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'status' }) }).then((r) => !!r.enabled, () => false);
    return driveOn;
  }
  /** Send a file to the company Drive in 3 MB pieces. Returns { id, link }. */
  async function driveSend(taskId, file) {
    const t = store.get('tasks', taskId);
    const { session } = await drivePost('', { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'begin', taskId, title: t && t.title, name: file.name, type: file.type, size: file.size }) });
    for (let start = 0; start < file.size; start += CHUNK) {
      const piece = file.slice(start, Math.min(file.size, start + CHUNK));
      const r = await drivePost('?action=chunk&start=' + start + '&total=' + file.size, { headers: { 'content-type': 'application/octet-stream', 'x-session': session }, body: piece });
      if (start + piece.size >= file.size) { if (!r.done) throw new Error('Drive did not finish the file'); return { id: r.id, link: r.link }; }
    }
    throw new Error('Empty file');
  }
  /** A small JPEG (about 60 KB) kept in Supabase Storage so photos show as thumbnails without opening Drive. */
  async function preview(file) {
    if (!isImg(file) || !window.createImageBitmap || /svg/.test(file.type)) return null;
    let bmp; try { bmp = await createImageBitmap(file); } catch { return null; }
    const scale = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close && bmp.close();
    return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.78));
  }
  function driveRemove(rowId) { return drivePost('', { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'remove', rowId }) }); }

  // ------------------------------------------------------------ upload
  function check(files) {
    const max = H.supabase || store.practice.on ? MAX : DEMO_MAX;
    const ok = [];
    files.slice(0, MAX_BATCH).forEach((f) => {
      if (!f.size) { ui.toast(tr(f.name + ' is empty.', f.name + ' 파일이 비어 있습니다.'), 'bad'); return; }
      if (f.size > max) {
        ui.toast(max === MAX ? tr(f.name + ' is over 25 MB. Put it in Google Drive and paste the link in Details.', f.name + ' 파일이 25MB를 넘습니다. Google Drive에 올리고 세부 내용에 링크를 붙여 넣으세요.')
          : tr('Demo mode keeps files in this browser and allows 2 MB each.', '데모 모드에서는 파일을 이 브라우저에 보관하며 파일당 2MB까지 가능합니다.'), 'bad');
        return;
      }
      ok.push(f);
    });
    if (files.length > MAX_BATCH) ui.toast(tr('Up to ' + MAX_BATCH + ' files at a time. The first ' + MAX_BATCH + ' were added.', '한 번에 ' + MAX_BATCH + '개까지 올릴 수 있어 처음 ' + MAX_BATCH + '개만 추가했습니다.'), 'bad');
    return ok;
  }
  /** Upload one file for a task and save its row. Returns the row, or null on failure. */
  async function uploadOne(taskId, file) {
    file = await shrink(file);
    const d = await dims(file);
    const row = { taskId, name: file.name, size: file.size, type: file.type || 'application/octet-stream', by: me(), at: new Date().toISOString() };
    if (d) Object.assign(row, d);
    if (store.practice.on) {
      const saved = store.put(COLL, Object.assign(row, { practice: true }));
      local.set(saved.id, URL.createObjectURL(file));
      return saved;
    }
    const sb = H.supabase;
    if (sb && await driveEnabled()) {
      try {
        const sent = await driveSend(taskId, file);
        row.driveId = sent.id; row.link = sent.link; row.where = 'company';
        const thumb = await preview(file);
        if (thumb) {
          const tkey = 'tasks/' + taskId.replace(/[^\w-]/g, '_') + '/' + ui.uid() + '.jpg';
          const { error } = await sb.storage.from('files').upload(tkey, thumb, { contentType: 'image/jpeg', cacheControl: '3600', upsert: false });
          if (!error) row.path = tkey;
        }
        const saved = store.put(COLL, row);
        if (!store.get(COLL, saved.id)) { driveRemove(saved.id).catch(() => {}); if (row.path) sb.storage.from('files').remove([row.path]); return null; }
        return saved;
      } catch (e) {
        if (e && (e.code === 'off' || e.code === 'drive')) { driveOn = Promise.resolve(false); } // fall back to Supabase Storage below
        else { ui.toast(tr('Could not upload ' + file.name + ': ' + e.message, file.name + ' 업로드 실패: ' + e.message), 'bad'); return null; }
      }
    }
    if (sb) {
      const key = 'tasks/' + taskId.replace(/[^\w-]/g, '_') + '/' + ui.uid() + (ext(file.name) ? '.' + ext(file.name) : '');
      const { error } = await sb.storage.from('files').upload(key, file, { contentType: row.type, cacheControl: '3600', upsert: false });
      if (error) { ui.toast(tr('Could not upload ' + file.name + ': ' + error.message, file.name + ' 업로드 실패: ' + error.message), 'bad'); return null; }
      row.path = key;
      const saved = store.put(COLL, row);
      if (!store.get(COLL, saved.id)) { sb.storage.from('files').remove([key]); return null; } // the row was refused
      return saved;
    }
    row.dataUrl = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
    return store.put(COLL, row);
  }
  async function uploadAll(task, files, onStep) {
    const done = [];
    for (const f of files) { const r = await uploadOne(task.id, f); if (r) done.push(r); if (onStep) onStep(); }
    if (done.length) {
      if (store.practice.on) ui.toast(tr('Practice: the file is shown here only and is not uploaded.', '연습 모드: 파일은 여기에만 보이고 올라가지 않습니다.'));
      else ui.toast(done.length === 1 ? tr('File attached', '파일을 첨부했습니다') : tr(done.length + ' files attached', '파일 ' + done.length + '개를 첨부했습니다'));
      tell(task, done);
    }
    return done;
  }
  /** Tell the task's people (owner, assignee, creator) that files were added, in one note per batch. */
  function tell(task, rows) {
    const t = store.get('tasks', task.id) || task;
    const who = ui.personName(me(), true);
    const label = String(t.title || '').slice(0, 80);
    const one = rows.length === 1;
    const text = who + ' attached ' + (one ? '“' + rows[0].name + '”' : rows.length + ' files') + ' to “' + label + '”';
    const textKo = who + '님이 “' + label + '”에 ' + (one ? '“' + rows[0].name + '” 파일을' : '파일 ' + rows.length + '개를') + ' 첨부했습니다';
    const to = new Set(ui.ownersOf(t)); if (t.proposedAssignee) to.add(t.proposedAssignee);
    to.forEach((p) => { if (p !== me()) ui.notify(p, { type: 'comment', text, textKo, link: { coll: 'tasks', id: t.id, href: '' } }); });
  }
  async function removeFile(f) {
    if (!canRemove(f)) { ui.toast(tr('Only the person who added this file or an admin can remove it.', '파일을 올린 사람이나 관리자만 삭제할 수 있습니다.'), 'bad'); return; }
    if (f.driveId && H.supabase && !store.practice.on) { try { await driveRemove(f.id); } catch (e) { ui.toast(tr('Could not remove the file from Google Drive: ' + e.message, 'Google Drive에서 파일을 지우지 못했습니다: ' + e.message), 'bad'); return; } }
    store.remove(COLL, f.id);
    if (store.get(COLL, f.id)) return;
    if (local.has(f.id)) { URL.revokeObjectURL(local.get(f.id)); local.delete(f.id); }
    if (f.path && H.supabase && !store.practice.on) H.supabase.storage.from('files').remove([f.path]);
  }
  /** After a task is deleted, delete its files too. The server allows this once the task row is gone. */
  function dropTask(taskId) {
    const rows = filesOf(taskId); if (!rows.length) return;
    setTimeout(() => {
      if (store.get('tasks', taskId)) return; // the delete was refused
      rows.forEach((f) => { if (f.driveId && H.supabase && !store.practice.on) driveRemove(f.id).catch(() => {}); });
      setTimeout(() => rows.forEach((f) => store.remove(COLL, f.id, { raw: true })), 1500);
      const paths = rows.map((f) => f.path).filter(Boolean);
      if (paths.length && H.supabase && !store.practice.on) H.supabase.storage.from('files').remove(paths);
    }, 2500);
  }

  // ------------------------------------------------------------ view
  function lightbox(f) {
    const url = urlOf(f); if (!url) return;
    const lb = document.createElement('div'); lb.className = 'tf-lb'; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-label', f.name);
    lb.innerHTML = '<img alt="' + esc(f.name) + '" src="' + esc(url) + '"><div class="tf-bar"><b>' + esc(f.name) + '</b><span>' + esc(fmtSize(f.size)) + '</span><a class="btn sm" target="_blank" rel="noopener" href="' + esc(f.link || url) + '">' + esc(f.driveId ? tr('Open in Google Drive', 'Google Drive에서 열기') : tr('Open original', '원본 열기')) + '</a><button type="button" class="btn sm" data-c>' + esc(tr('Close', '닫기')) + '</button></div>';
    const close = () => { lb.remove(); window.removeEventListener('keydown', onKey, true); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } };
    window.addEventListener('keydown', onKey, true);
    lb.addEventListener('click', (e) => { if (e.target === lb || e.target.closest('[data-c]')) close(); });
    document.body.appendChild(lb);
    lb.querySelector('[data-c]').focus();
  }
  function meta(f) { return [fmtSize(f.size), ui.personName(f.by, true), ui.timeAgo(f.at), f.driveId ? tr('Company Drive', '회사 드라이브') : ''].filter(Boolean).join(' · '); }
  function xBtn(id, onImg) { return '<button type="button" class="tf-x" data-rm="' + esc(id) + '" aria-label="' + esc(tr('Remove', '삭제')) + '" title="' + esc(tr('Remove', '삭제')) + '">' + ui.icon('x', onImg ? 14 : 16) + '</button>'; }

  /** Wire the Files area of the task modal. Existing tasks upload at once; a new task queues files until it is saved. */
  function bind(form, task) {
    css();
    const box = form.querySelector('[data-tf]'); if (!box) return;
    const modalEl = form.closest('.overlay') || form;
    const pending = []; // new task: File objects waiting for the first save
    const st = { busy: 0 };
    form._tfPending = pending;
    const canAdd = !viewer();
    let off = null;

    const draw = async () => {
      if (!box.isConnected) { if (off) off(); return; }
      const rows = task.id ? filesOf(task.id) : [];
      await sign(rows);
      const imgs = rows.filter((f) => isImg(f) && urlOf(f) && !(f.driveId && !f.path)), docs = rows.filter((f) => !imgs.includes(f));
      const total = rows.length + pending.length;
      box.innerHTML =
        '<div class="tf-h"><label>' + esc(tr('Files', '파일')) + '</label>' + (total ? '<span class="n">' + total + '</span>' : '') + '</div>' +
        (imgs.length ? '<div class="tf-imgs">' + imgs.map((f) => '<div class="tf-tile"><button type="button" class="ph" data-view="' + esc(f.id) + '" aria-label="' + esc(tr('View ', '보기: ') + f.name) + '"><img loading="lazy" alt="" src="' + esc(urlOf(f)) + '"></button><div class="cap"><b title="' + esc(f.name) + '">' + esc(f.name) + '</b><span>' + esc(meta(f)) + '</span></div>' + (canRemove(f) ? xBtn(f.id, true) : '') + '</div>').join('') + '</div>' : '') +
        '<div class="tf-list">' +
          docs.map((f) => { const u = urlOf(f); return '<div class="tf-row"><span class="bx">' + esc(ext(f.name).slice(0, 4) || ui.icon('file', 16)) + '</span><div style="min-width:0">' + (u ? '<a class="nm" target="_blank" rel="noopener" href="' + esc(u) + '"' + (f.dataUrl ? ' download="' + esc(f.name) + '"' : '') + ' title="' + esc(f.name) + '">' + esc(f.name) + '</a>' : '<span class="nm">' + esc(f.name) + '</span>') + '<small>' + esc(meta(f)) + '</small></div>' + (canRemove(f) ? xBtn(f.id) : '<span></span>') + '</div>'; }).join('') +
          pending.map((f, i) => '<div class="tf-row"><span class="bx">' + esc(ext(f.name).slice(0, 4) || '') + '</span><div style="min-width:0"><span class="nm">' + esc(f.name) + '</span><small>' + esc(fmtSize(f.size) + ' · ' + tr('uploads when you add the task', '작업을 추가하면 올라갑니다')) + '</small></div><button type="button" class="tf-x" data-unq="' + i + '" aria-label="' + esc(tr('Remove', '삭제')) + '">' + ui.icon('x', 16) + '</button></div>').join('') +
        '</div>' +
        (canAdd ? '<div class="tf-drop"><button type="button" class="btn sm" data-pick>' + ui.icon('clip', 15) + ' ' + esc(tr('Attach files', '파일 첨부')) + '</button>' +
          (st.busy ? '<span><span class="tf-busy"></span> ' + esc(tr('Uploading ' + st.busy + '…', st.busy + '개 올리는 중…')) + '</span>'
            : '<span>' + (touch() ? esc(tr('Photos, PDFs and documents, up to 25 MB each', '사진, PDF, 문서 파일당 최대 25MB'))
              : '<span class="hint-desk">' + esc(tr('or drop files here, or paste a screenshot with ' + (isMac ? '⌘V' : 'Ctrl+V') + '. Up to 25 MB each.', '또는 파일을 여기로 끌어다 놓거나 ' + (isMac ? '⌘V' : 'Ctrl+V') + '로 캡처 화면을 붙여 넣으세요. 파일당 최대 25MB.')) + '</span>') + '</span>') +
          '<input type="file" multiple hidden data-input></div>' : '');
      wire();
    };
    const wire = () => {
      box.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => { const f = store.get(COLL, b.dataset.view); if (f) lightbox(f); }));
      box.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => {
        if (!b.classList.contains('armed')) { b.classList.add('armed'); b.innerHTML = esc(tr('Remove?', '삭제?')); setTimeout(() => { if (b.isConnected) { b.classList.remove('armed'); b.innerHTML = ui.icon('x', 14); } }, 3500); return; }
        const f = store.get(COLL, b.dataset.rm); if (f) removeFile(f);
      }));
      box.querySelectorAll('[data-unq]').forEach((b) => (b.onclick = () => { pending.splice(Number(b.dataset.unq), 1); draw(); }));
      const pick = box.querySelector('[data-pick]'), input = box.querySelector('[data-input]');
      if (pick && input) { pick.onclick = () => input.click(); input.onchange = () => { add(Array.from(input.files || [])); input.value = ''; }; }
    };
    const add = async (files) => {
      if (!canAdd || !files.length) return;
      files = check(files.map(pastedName));
      if (!files.length) return;
      if (!task.id) { pending.push(...files.slice(0, Math.max(0, MAX_BATCH - pending.length))); draw(); return; }
      st.busy += files.length; draw();
      await uploadAll(task, files, () => { st.busy = Math.max(0, st.busy - 1); });
      st.busy = 0; draw();
    };

    // Drag and drop anywhere on the task window; paste images (screenshots) unless text is being pasted into a field.
    if (canAdd) {
      let depth = 0;
      const hasFiles = (e) => Array.from((e.dataTransfer && e.dataTransfer.types) || []).includes('Files');
      modalEl.addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; modalEl.classList.add('tf-over'); });
      modalEl.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
      modalEl.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) modalEl.classList.remove('tf-over'); });
      modalEl.addEventListener('drop', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; modalEl.classList.remove('tf-over'); add(Array.from(e.dataTransfer.files || [])); });
      form.addEventListener('paste', (e) => {
        const cd = e.clipboardData; if (!cd) return;
        const files = Array.from(cd.files || []);
        if (!files.length) return;
        const inField = e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName);
        if (inField && (cd.getData('text/plain') || '').trim()) return; // text wins inside a field
        e.preventDefault(); add(files);
      });
    }
    if (task.id) off = store.on(COLL, draw);
    draw();
  }
  /** New task: upload the queued files once the task has an id. */
  function flush(form, saved) {
    const pending = (form && form._tfPending) || [];
    if (!pending.length || !saved || !saved.id || !store.get('tasks', saved.id)) return;
    uploadAll(saved, pending.splice(0));
  }
  function count(taskId) { return filesOf(taskId).length; }
  function badge(taskId) { const n = count(taskId); return n ? '<span class="clip" title="' + esc(tr(n + ' files', '파일 ' + n + '개')) + '">' + ui.icon('clip', 13) + n + '</span>' : ''; }

  css();
  /** Store one file outside tasks (Channels uses chat/<channelId>/). Returns the file's details, or null.
      Supabase Storage when signed in; inside the record as a data URL in demo and practice mode. */
  async function putFile(prefix, file) {
    file = pastedName(file);
    if (!check([file]).length) return null;
    file = await shrink(file);
    const d = await dims(file);
    const row = { name: file.name, size: file.size, type: file.type || 'application/octet-stream' };
    if (d) Object.assign(row, d);
    const sb = H.supabase;
    if (sb && !store.practice.on) {
      const key = String(prefix).replace(/[^\w/-]/g, '_').replace(/\/?$/, '/') + ui.uid() + (ext(file.name) ? '.' + ext(file.name) : '');
      const { error } = await sb.storage.from('files').upload(key, file, { contentType: row.type, cacheControl: '3600', upsert: false });
      if (error) { ui.toast(tr('Could not upload ' + file.name + ': ' + error.message, file.name + ' 업로드 실패: ' + error.message), 'bad'); return null; }
      row.path = key;
      return row;
    }
    row.dataUrl = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
    return row;
  }
  function removePaths(paths) { paths = (paths || []).filter(Boolean); if (paths.length && H.supabase && !store.practice.on) H.supabase.storage.from('files').remove(paths); }

  window.HHOS_FILES = { bind, flush, count, badge, dropTask, fmtSize, putFile, removePaths, sign, urlOf, lightbox, isImg, ext };
})();
