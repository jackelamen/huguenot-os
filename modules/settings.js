/* Huguenot OS · Settings: team members, data mode, sample data, backup and restore, theme. */
(function () {
  'use strict';
  HHOS.register({
    id: 'settings', label: 'Settings', group: 'Other', order: 90, icon: 'settings',
    mount(el, ctx) {
      const { ui, store } = ctx; const e = ui.esc;
      const draw = () => {
        const ppl = HHOS.people();
        const colls = store.collections().filter((c) => store.list(c).length);
        const total = colls.reduce((a, c) => a + store.list(c).length, 0);
        let theme = ''; try { theme = localStorage.getItem('hhos._theme') || ''; } catch {}
        el.innerHTML = `<div class="page-head"><div><h1>Settings</h1><p>Team, data and appearance.</p></div></div>
          <div class="stack">
          <div class="card"><div class="card-head"><h2>Team</h2><button class="btn sm" id="addp">${ui.icon('plus', 14)} Person</button></div>
            <p class="small muted" style="margin-top:0">Emails link each person to their Supabase sign-in. Ids are used in every task and record, so keep them stable.</p>
            <div class="scroll"><table class="tbl"><thead><tr><th></th><th>Name</th><th>Korean</th><th>Role</th><th>Email</th><th>Id</th></tr></thead><tbody>${ppl.map((p) => `<tr class="click" data-p="${e(p.id)}"><td>${ui.avatar(p.id)}</td><td>${e(p.name)}</td><td>${e(p.ko || '')}</td><td class="small">${e(p.role || '')}${p.note ? '<br><span class="muted">' + e(p.note) + '</span>' : ''}</td><td class="small">${e(p.email || '')}</td><td class="small muted">${e(p.id)}</td></tr>`).join('')}</tbody></table></div></div>
          <div class="card"><h2>Data</h2>
            <p>${store.mode === 'supabase' ? '<span class="pill ok">Shared</span> Connected to Supabase. Everyone signed in sees the same data, live.' : '<span class="pill warn">Demo mode</span> Data is saved in this browser only. Nobody else sees it, and clearing the browser deletes it. Connect Supabase to share it with the team (see README in the repo).'}</p>
            <p class="small muted">${total} records in ${colls.length} collections${colls.length ? ': ' + colls.map((c) => e(c) + ' ' + store.list(c).length).join(', ') : ''}.</p>
            <div class="row"><button class="btn" id="sample">Load sample data</button><button class="btn" id="export">Download backup (JSON)</button><label class="btn" style="cursor:pointer">Restore from backup<input type="file" id="import" accept="application/json" hidden></label><button class="btn danger" id="clear">Delete all data</button></div>
            <p class="small muted" style="margin-bottom:0">Sample data only fills collections that are empty. Restore merges records by id.</p></div>
          <div class="card"><h2>Appearance</h2><div class="row">${[['', 'Match system'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => `<label class="pill" style="padding:6px 12px;cursor:pointer"><input type="radio" name="th" value="${v}" ${theme === v ? 'checked' : ''}> ${l}</label>`).join('')}</div></div>
          <div class="card"><h2>Modules</h2><p class="small muted" style="margin-top:0">Each module is one file in <code>/modules</code>, listed in index.html.</p><div class="row">${ctx.modules.map((m) => `<span class="pill">${e(m.label)}</span>`).join('')}</div></div>
          </div>`;
        el.querySelectorAll('[data-p]').forEach((r) => (r.onclick = () => personModal(ppl.find((p) => p.id === r.dataset.p))));
        el.querySelector('#addp').onclick = () => personModal(null);
        el.querySelector('#sample').onclick = () => { HHOS.loadSample(); HHOS.refreshBanner(); };
        el.querySelector('#export').onclick = () => ui.download('huguenot-os-backup-' + ui.today() + '.json', JSON.stringify(store.exportAll(), null, 1));
        el.querySelector('#import').onchange = (ev) => {
          const f = ev.target.files[0]; if (!f) return;
          f.text().then((t) => { const data = JSON.parse(t); let n = 0; Object.keys(data).forEach((c) => (data[c] || []).forEach((r) => { if (r && r.id) { store.put(c, r); n++; } })); ui.toast(n + ' records restored'); }).catch((err) => ui.toast('Could not read backup: ' + err.message, 'bad'));
        };
        ui.confirmBtn(el.querySelector('#clear'), () => { HHOS.clearAll(); HHOS.refreshBanner(); }, 'Click again to delete everything');
        el.querySelectorAll('[name=th]').forEach((r) => (r.onchange = () => { try { localStorage.setItem('hhos._theme', r.value); } catch {} if (r.value) document.documentElement.dataset.theme = r.value; else delete document.documentElement.dataset.theme; }));
      };
      function personModal(p) {
        const isNew = !p; p = p || { color: '#4f5b66' };
        ui.modal({
          title: isNew ? 'Add person' : 'Edit ' + p.name,
          body: `<div class="form"><div class="field"><label>Name</label><input name="name" required value="${e(p.name || '')}"></div><div class="field"><label>Korean name</label><input name="ko" value="${e(p.ko || '')}"></div>
            <div class="field"><label>Role</label><input name="role" value="${e(p.role || '')}"></div><div class="field"><label>Email (for sign-in)</label><input type="email" name="email" value="${e(p.email || '')}"></div>
            <div class="field"><label>Id</label><input name="id" value="${e(p.id || '')}" ${isNew ? '' : 'readonly'} placeholder="short, lowercase"></div><div class="field"><label>Colour</label><input type="color" name="color" value="${e(p.color || '#4f5b66')}" style="padding:2px"></div>
            <div class="field full"><label>Note</label><input name="note" value="${e(p.note || '')}" placeholder="e.g. Joins Feb 2027"></div></div>`,
          onSave(f) {
            const d = ui.formData(f); if (!d.name) return false;
            d.id = (d.id || d.name).toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 16) || ui.uid();
            // First edit copies the default team into the store so it becomes editable.
            if (!store.list('people').length) HHOS.people().forEach((x, i) => store.put('people', Object.assign({ order: i }, x)));
            if (isNew && store.get('people', d.id)) { ui.toast('That id is taken', 'bad'); return false; }
            store.put('people', Object.assign({ order: store.list('people').length }, store.get('people', d.id) || {}, d));
          },
          onDelete: isNew ? null : () => { if (!store.list('people').length) HHOS.people().forEach((x, i) => store.put('people', Object.assign({ order: i }, x))); store.remove('people', p.id); },
        });
      }
      return ui.live(el, ['people'], draw);
    },
  });
})();
