/* Huguenot OS · Settings at #settings/<section>. Personal sections (profile, language, notifications, assistant,
   Google Calendar, walkthrough) for everyone; Company admin sections (people and access, checklists, AI, calendar sync, data) for admins only. */
(function () {
  'use strict';
  HHOS.register({
    sample: {
      teams: [
        { id: 'team_exec', name: 'Executive', color: '#173849', lead: 'gscho', members: ['gscho', 'jwsong', 'jack'], order: 0 },
        { id: 'team_sales', name: 'Sales', color: '#2f6fb0', lead: 'gscho', members: ['gscho', 'jwsong'], order: 1 },
        { id: 'team_ops', name: 'Operations', color: '#2f8a5f', lead: 'jwsong', members: ['jwsong', 'sklee', 'cspark'], order: 2 },
        { id: 'team_mkt', name: 'Marketing', color: '#b0476f', lead: 'jack', members: ['jack', 'cspark'], order: 3 },
      ],
    },
    id: 'settings', label: 'Settings', group: 'You', order: 90, icon: 'settings',
    mount(el, ctx) {
      const { ui, store } = ctx; const e = ui.esc;
      // Two groups. Personal changes only the person; Company admin changes it for everyone and only admins see it.
      const SECTIONS = [
        { k: 'me', g: 'me', icon: 'users', en: 'Profile and sign-in', ko: '프로필과 로그인' },
        { k: 'display', g: 'me', icon: 'settings', en: 'Language and display', ko: '언어와 화면' },
        { k: 'alerts', g: 'me', icon: 'bell', en: 'Notifications', ko: '알림' },
        { k: 'assistant', g: 'me', icon: 'spark', en: 'My assistant', ko: '내 비서' },
        { k: 'calendar', g: 'me', icon: 'calendar', en: 'Google Calendar', ko: 'Google 캘린더' },
        { k: 'learn', g: 'me', icon: 'learn', en: 'Walkthrough and tutorials', ko: '안내와 튜토리얼' },
        { k: 'people', g: 'admin', icon: 'roles', en: 'People and access', ko: '사람과 권한' },
        { k: 'checklists', g: 'admin', icon: 'check', en: 'Checklists', ko: '체크리스트' },
        { k: 'ai', g: 'admin', icon: 'pulse', en: 'AI and meeting notes', ko: 'AI와 회의록' },
        { k: 'sync', g: 'admin', icon: 'calendar', en: 'Calendar sync', ko: '캘린더 동기화' },
        { k: 'data', g: 'admin', icon: 'folder', en: 'Data and backup', ko: '데이터와 백업' },
      ];
      // Sections that are one card with its own title: no second heading above it.
      const ONE_CARD = ['assistant', 'calendar', 'checklists', 'ai', 'sync'];
      const draw = () => {
        const ppl = HHOS.people();
        const colls = store.collections().filter((c) => store.list(c).length);
        const total = colls.reduce((a, c) => a + store.list(c).length, 0);
        let theme = ''; try { theme = localStorage.getItem('hhos._theme') || ''; } catch {}
        const admin = HHOS.isAdmin(); const meId = ctx.me; const tms = HHOS.teams.list(); const mine = HHOS.person(meId) || { id: meId, name: meId };
        const acct = HHOS.account; const I = window.HHOS_I18N; const T = ui.tr;
        const roleLabel = acct ? ({ admin: 'Admin', member: 'Member', viewer: 'Viewer (read-only)' }[acct.role] || acct.role) : admin ? 'Admin (demo)' : 'Member (demo)';
        const unread = HHOS.notifs ? HHOS.notifs.unread() : 0;
        const avail = SECTIONS.filter((s) => s.g === 'me' || admin);
        const cur = avail.find((s) => s.k === (ctx.params && ctx.params.id)) || avail[0];
        const link = (s) => `<a href="#settings/${s.k}" class="${s === cur ? 'on' : ''}"${s === cur ? ' aria-current="page"' : ''}>${s.k === 'me' ? ui.avatar(meId) : ui.icon(s.icon, 16)}<span>${e(T(s.en, s.ko))}</span></a>`;
        const rail = `<nav class="set-rail" aria-label="${e(T('Settings sections', '설정 항목'))}" data-no-i18n>
          <div class="set-grp"><div class="set-gl">${e(T('Personal', '개인'))}<small>${e(T('Only for you', '나에게만 적용'))}</small></div>${avail.filter((s) => s.g === 'me').map(link).join('')}</div>
          ${admin ? `<div class="set-grp adm"><div class="set-gl">${ui.icon('roles', 14)}${e(T('Company admin', '회사 관리'))}<small>${e(T('Only admins see this. Changes apply to everyone.', '관리자만 봅니다. 모두에게 적용됩니다.'))}</small></div>${avail.filter((s) => s.g === 'admin').map(link).join('')}</div>` : ''}
        </nav>`;
        const SEC = {
          me: () => `<div class="card"><div class="card-head"><h2>Your profile</h2><button class="btn sm" id="editme">Edit profile</button></div>
            <div class="row" style="flex-wrap:nowrap;gap:12px">${ui.avatar(meId, 'lg')}<div><b>${e(mine.name)}${mine.ko ? ' ' + e(mine.ko) : ''}</b><div class="small muted">${e(mine.role || 'No job title yet')}</div><div class="small muted">${acct ? e(acct.email) + ' · ' : ''}${e(roleLabel)}</div></div></div>
            <p class="small muted" style="margin-bottom:0">${admin ? 'As an admin you can change anything in the OS and manage the team.' : 'You can change your own work. To give a task to someone else, assign it and they will be asked to accept. Admins can change anything.'}</p></div>
          ${acct ? `<div class="card" id="signin-card"><div class="card-head"><h2>Your sign-in</h2></div>
            <div class="set-sign"><div><span class="small muted">${e(T('Signed in as', '로그인 계정'))}</span><b data-no-i18n>${e(acct.email)}</b></div>
              <div class="row"><button class="btn" id="chem">${ui.icon('mail', 15)}<span>Change sign-in email</span></button><button class="btn" data-signout>${ui.icon('logout', 15)}<span>Sign out</span></button></div></div>
            <div id="otherem"></div></div>` : ''}`,
          display: () => `<div class="card"><div class="form" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">
              <div class="field"><label>Language</label><select id="lang" data-no-i18n><option value="en">English</option><option value="ko"${I && I.lang === 'ko' ? ' selected' : ''}>한국어</option></select></div>
              <div class="field"><label>Theme</label><select id="theme">${[['', 'Match system'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => `<option value="${v}"${theme === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
            </div><p class="small muted" style="margin-bottom:0">${e(T('The 한/EN button in the top bar switches language too. Both are saved in this browser.', '위쪽의 한/EN 버튼으로도 언어를 바꿀 수 있습니다. 둘 다 이 브라우저에 저장됩니다.'))}</p></div>
            <div id="pwa-card"></div>`,
          alerts: () => `<div id="push-card"></div><div class="card" data-no-i18n><div class="card-head"><h2>${e(T('In the OS', 'OS 안에서'))}</h2><a class="btn sm" href="#inbox">${e(T('Open Inbox', '받은 알림 열기'))}${unread ? ` <span class="pill">${unread}</span>` : ''}</a></div>
            <p class="small muted" style="margin:0" data-no-i18n>${e(T('The bell and your Inbox show when someone assigns you work, asks you to take a task, mentions you, or comments on or changes your work. These are always on.', '누군가 일을 맡기거나, 작업을 요청하거나, 나를 언급하거나, 내 작업에 댓글을 달거나 바꾸면 종 아이콘과 받은 알림에 표시됩니다. 항상 켜져 있습니다.'))}</p></div>
            <div class="card" id="alerts-card" data-alerts></div>`,
          assistant: () => '<div id="asst-card"></div>',
          calendar: () => '<div id="gcal-card"></div>',
          learn: () => `<div id="tour-card"></div>
            <div class="card"><div class="card-head"><h2>${e(T('Tutorials', '튜토리얼'))}</h2><a class="btn sm" href="#learn">${e(T('Open tutorials', '튜토리얼 열기'))}</a></div>
            <p class="small muted" style="margin:0">${e(T('Hands-on practice in the real screens: CRM, goals, projects and your assistant. Nothing you do there is saved.', '실제 화면에서 직접 해 보는 연습입니다: CRM, 목표, 프로젝트, 내 비서. 연습한 내용은 저장되지 않습니다.'))}</p></div>`,
          people: () => `<div class="card"><div class="card-head"><h2>Team</h2><button class="btn sm primary" id="addm">${ui.icon('plus', 14)} Add member</button></div>
            <p class="small muted" style="margin-top:0">Everyone who can be assigned work. Add member creates the person and, with an email, lets them sign in.</p>
            <div class="set-ppl">${ppl.map((p) => `<div class="set-p click" data-p="${e(p.id)}" role="button" tabindex="0">${ui.avatar(p.id)}<div><b>${e(p.name)}${p.ko ? ` <span class="muted" style="font-weight:500">${e(p.ko)}</span>` : ''}${p.id === meId ? ` <span class="pill">${e(T('you', '나'))}</span>` : ''}</b><span>${e(p.role || '')}</span>${p.note ? `<small>${e(p.note)}</small>` : ''}</div></div>`).join('')}</div></div>
          ${store.mode === 'supabase' ? `<div class="card" id="access"><div class="card-head"><h2>Sign-in access</h2><button class="btn sm" id="adda">${ui.icon('plus', 14)} Give access</button></div><p class="small muted" style="margin-top:0">People sign in with Google or a code sent to their email. Only addresses listed here get in. Members change their own work and ask before giving work to others; admins can change anything; viewers only read.</p><div id="mlist" class="muted small">Loading…</div></div>` : `<div class="card" id="access"><h2>Sign-in access</h2><p class="small muted" style="margin:0">${e(T('Demo mode: sign-in access is set up once Supabase is connected.', '데모 모드: Supabase를 연결하면 로그인 권한을 설정할 수 있습니다.'))}</p></div>`}
          ${HHOS.teams.enabled ? `<div class="card"><div class="card-head"><h2>Teams</h2><button class="btn sm" id="addt">${ui.icon('plus', 14)} New team</button></div>
            <p class="small muted" style="margin-top:0">A team groups people with their projects, goals and tasks. Home's Team view shows only your team's work. Someone can be on more than one team.</p>
            ${tms.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Team</th><th>People</th><th>Lead</th><th>Projects</th><th>Objectives</th></tr></thead><tbody>${tms.map((t) => `<tr class="click" data-t="${e(t.id)}"><td>${HHOS.teams.pill(t.id)}${(t.members || []).includes(meId) ? ' <span class="pill">you</span>' : ''}</td><td><span class="row" style="gap:2px;flex-wrap:wrap">${(t.members || []).map((m) => ui.avatar(m)).join('') || '<span class="muted small">Nobody yet</span>'}</span></td><td class="small">${t.lead ? e(ui.personName(t.lead, true)) : '–'}</td><td class="small">${store.list('projects').filter((x) => x.teamId === t.id).length}</td><td class="small">${store.list('goals').filter((x) => x.teamId === t.id).length}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No teams yet. Create one, for example Executive, Sales, Operations or Marketing.</div>'}</div>` : ''}
          <div class="card"><div class="card-head"><h2>${e(T('Roles and duties', '역할과 책임'))}</h2><a class="btn sm" href="#roles">${e(T('Edit roles', '역할 편집'))}</a></div>
            <p class="small muted" style="margin:0">${e(T('Who signs off, does, is asked and is told for each piece of work. Changed people are notified.', '업무마다 누가 승인하고, 하고, 먼저 묻고, 나중에 알리는지 정합니다. 바뀐 사람에게 알림이 갑니다.'))}</p></div>`,
          checklists: () => `<div class="card"><div class="card-head"><h2>Checklists</h2><a class="btn sm" href="#playbooks">Edit checklists</a></div>
            <p class="small muted" style="margin:0">New account set-up and Month-end close start by themselves and give each step to its owner. Change the steps, owners, days and stand-ins here.</p></div>`,
          ai: () => '<div id="ai-card"></div>',
          sync: () => '<div id="gcal-card"></div>',
          data: () => `<div class="card"><h2>Data</h2>
            <p>${store.mode === 'supabase' ? '<span class="pill ok">Shared</span> Connected to Supabase. Everyone signed in sees the same data, live.' : '<span class="pill warn">Demo mode</span> Data is saved in this browser only. Nobody else sees it, and clearing the browser deletes it. Connect Supabase to share it with the team (see README in the repo).'}</p>
            <p class="small muted">${total} records saved.</p>
            <div class="row"><button class="btn" id="sample">Load sample data</button><button class="btn" id="export">Download backup (JSON)</button><label class="btn" style="cursor:pointer">Restore from backup<input type="file" id="import" accept="application/json" hidden></label></div>
            <p class="small muted" style="margin-bottom:0">Sample data only fills sections that are empty. Restore merges records by id. Download a backup before deleting anything.</p></div>
            <div class="card set-danger"><h2>${e(T('Delete and reset', '삭제와 초기화'))}</h2>
            <details class="more" style="margin-top:0"><summary>Delete one section</summary>
            <p class="small muted">People and sign-in access are never deleted here. Deleting cannot be undone.</p>
            <div class="scroll"><table class="tbl"><tbody>${groups().map((g, i) => `<tr><td><b>${e(g.label)}</b><div class="small muted">${e(g.note)}</div></td><td class="small muted" style="text-align:right;white-space:nowrap">${g.count} record${g.count === 1 ? '' : 's'}</td><td style="text-align:right"><button class="btn sm danger" data-del="${i}" ${g.count ? '' : 'disabled'}>Delete</button></td></tr>`).join('')}</tbody></table></div></details>
            <div class="row" style="margin-top:16px;padding:12px;border-radius:var(--radius);background:var(--warn-soft)"><span style="flex:1;min-width:220px"><b>Reset and load sample data</b><br><span class="small">Clears all work in every section above, keeps people and sign-in access, then loads the sample company so you can demo or onboard someone.</span></span><button class="btn danger" id="reset">Reset and load sample</button></div></div>`,
        };
        el.innerHTML = `<div class="page-head"><div><h1>Settings</h1></div></div>
          <div class="set-shell">${rail}
            <section class="set-body" data-sec="${cur.k}" aria-label="${e(T(cur.en, cur.ko))}">
              <div class="set-h">${ONE_CARD.includes(cur.k) ? '' : `<h2 id="set-h" data-no-i18n>${e(T(cur.en, cur.ko))}</h2>`}${cur.g === 'admin' ? `<span class="set-scope admin" data-no-i18n>${ui.icon('users', 13)}${e(T('Applies to everyone', '모두에게 적용'))}</span>` : ''}</div>
              <div class="stack">${SEC[cur.k]()}</div>
            </section></div>`;
        const on = (sel, ev, fn) => { const x = el.querySelector(sel); if (x) x[ev] = fn; };
        if (window.HHOS_TOUR) window.HHOS_TOUR.mountSettings(el.querySelector('#tour-card'));
        if (window.HHOS_ASSISTANT) window.HHOS_ASSISTANT.mountSettings(el.querySelector('#asst-card'), { alerts: false });
        if (window.HHOS_REMIND) window.HHOS_REMIND.mountSettings(el.querySelector('#alerts-card'));
        if (window.HHOS_GCAL) window.HHOS_GCAL.mountSettings(el.querySelector('#gcal-card'), { part: cur.k === 'sync' ? 'company' : 'me' });
        if (window.HHOS_AI) window.HHOS_AI.mountSettings(el.querySelector('#ai-card'));
        if (window.HHOS_PWA) window.HHOS_PWA.mountSettings(el.querySelector('#pwa-card'));
        if (window.HHOS_PUSH) window.HHOS_PUSH.mountSettings(el.querySelector('#push-card'));
        if (store.mode === 'supabase' && admin) drawMembers();
        el.querySelectorAll('[data-p]').forEach((r) => { r.onclick = () => { const p = ppl.find((x) => x.id === r.dataset.p); if (admin || p.id === meId) personModal(p); }; r.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); r.onclick(); } }; });
        on('#editme', 'onclick', () => personModal(HHOS.person(meId) || mine));
        on('#chem', 'onclick', () => HHOS.changeEmail());
        el.querySelectorAll('#signin-card [data-signout]').forEach((b) => (b.onclick = () => HHOS.signOut()));
        if (acct) drawOtherEmails();
        on('#addm', 'onclick', () => addMember());
        on('#addt', 'onclick', () => teamModal(null));
        if (admin) el.querySelectorAll('[data-t]').forEach((r) => (r.onclick = () => teamModal(HHOS.teams.get(r.dataset.t))));
        on('#lang', 'onchange', (ev) => { if (I) I.setLang(ev.target.value); });
        on('#theme', 'onchange', (ev) => { const v = ev.target.value; try { localStorage.setItem('hhos._theme', v); } catch {} if (v) document.documentElement.dataset.theme = v; else delete document.documentElement.dataset.theme; });
        on('#sample', 'onclick', () => { HHOS.loadSample(); HHOS.refreshBanner(); });
        on('#export', 'onclick', () => ui.download('huguenot-os-backup-' + ui.today() + '.json', JSON.stringify(store.exportAll(), null, 1)));
        on('#import', 'onchange', (ev) => {
          const f = ev.target.files[0]; if (!f) return;
          f.text().then((t) => { const data = JSON.parse(t); let n = 0; Object.keys(data).forEach((c) => (data[c] || []).forEach((r) => { if (r && r.id) { store.put(c, r, { raw: true }); n++; } })); ui.toast(n + ' records restored'); }).catch((err) => ui.toast('Could not read backup: ' + err.message, 'bad'));
        });
        el.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { const g = groups()[+b.dataset.del]; confirmTyped('Delete ' + g.label.toLowerCase() + '?', 'This deletes ' + g.count + ' record' + (g.count === 1 ? '' : 's') + ' (' + g.note.toLowerCase() + ') for everyone.', 'DELETE', async () => { const n = await HHOS.clearCollections(g.colls); ui.toast(n + ' records deleted'); }); }));
        on('#reset', 'onclick', () => confirmTyped('Reset the OS and load sample data?', 'Every task, project, goal, meeting, doc, message, CRM record, invoice, calendar entry, notification and activity entry is deleted for everyone. People and sign-in access stay. Then the sample company is loaded.', 'RESET', async () => {
          const all = groups().reduce((a, g) => a.concat(g.colls), []);
          const n = await HHOS.clearCollections(all);
          HHOS.loadSample(); HHOS.refreshBanner(); ui.toast(n + ' records deleted, sample data loaded');
        }));
      };
      // Sections an admin can clear. Never 'people' (and sign-in access lives in its own table).
      const GROUPS = [
        ['Tasks', 'All tasks, with their comments', (c) => c === 'tasks'],
        ['Projects and sprints', 'Projects, sprints and boards (tasks stay)', (c) => c === 'projects' || c === 'sprints'],
        ['Goals', 'Objectives, key results and check-ins', (c) => c === 'goals'],
        ['Meetings', 'Meeting notes and agendas', (c) => c === 'meetings'],
        ['Docs and files', 'Docs and file records', (c) => c === 'docs'],
        ['Channel messages', 'Every message in Channels (channels stay)', (c) => c === 'chat_messages'],
        ['Channels', 'The channels themselves', (c) => c === 'chat_channels'],
        ['CRM', 'Accounts, contacts and activities', (c) => /^crm_/.test(c)],
        ['Invoices', 'Invoices, price list and checker settings', (c) => /^inv_/.test(c)],
        ['Calendar', 'Time off and company days', (c) => /^cal_/.test(c)],
        ['Checklists', 'Running checklists and edits to checklist templates (their tasks stay)', (c) => /^pb_/.test(c)],
        ['Teams', 'Team names and who is on them (people stay)', (c) => c === 'teams'],
        ['Roles and duties', 'Roles, duties and sign-off table', (c) => /^roles_/.test(c)],
        ['Notifications and activity', 'Everyone’s inbox and the company activity log', (c) => c === 'notifications' || c === 'activity'],
        ['AI', 'AI suggestions, usage log, received notes and AI settings (meetings and tasks stay)', (c) => /^ai_/.test(c)],
      ];
      function groups() {
        const known = Array.from(new Set(store.collections().concat(Object.keys(HHOS.sampleCollections())).concat(['notifications', 'activity']))).filter((c) => c !== 'people');
        const out = GROUPS.map(([label, note, test]) => { const colls = known.filter(test); return { label, note, colls, count: colls.reduce((a, c) => a + store.list(c).length, 0) }; });
        const other = known.filter((c) => !GROUPS.some((g) => g[2](c)));
        if (other.length) out.push({ label: 'Other', note: other.join(', '), colls: other, count: other.reduce((a, c) => a + store.list(c).length, 0) });
        return out;
      }
      /** Destructive action guarded by typing a word. */
      function confirmTyped(title, text, word, fn) {
        ui.modal({
          title, saveLabel: title.startsWith('Reset') ? 'Reset' : 'Delete',
          body: `<p style="margin-top:0">${e(text)}</p><div class="field"><label>Type <b>${word}</b> to confirm</label><input name="w" autocomplete="off" data-no-i18n></div>`,
          onOpen(f) { const btn = f.querySelector('button[type=submit]'); btn.className = 'btn danger'; btn.disabled = true; f.querySelector('[name=w]').addEventListener('input', (ev) => { btn.disabled = ev.target.value.trim() !== word; }); },
          onSave(f) {
            if (f.querySelector('[name=w]').value.trim() !== word) return false;
            Promise.resolve(fn()).catch((err) => ui.toast('Not deleted: ' + err.message, 'bad'));
          },
        });
      }
      const TEAM_COLORS = [['#173849', 'Navy'], ['#2f6fb0', 'Blue'], ['#2f8a5f', 'Green'], ['#a8781c', 'Ochre'], ['#b5473a', 'Brick'], ['#6f4fa0', 'Violet'], ['#12808a', 'Teal'], ['#b0476f', 'Rose']];
      function teamModal(t) {
        const isNew = !t; t = t || { members: [], color: TEAM_COLORS[HHOS.teams.list().length % TEAM_COLORS.length][0] };
        ui.modal({
          title: isNew ? 'New team' : 'Edit ' + t.name, saveLabel: isNew ? 'Create team' : 'Save',
          body: `<div class="form"><div class="field"><label>Name</label><input name="name" required value="${e(t.name || '')}" placeholder="e.g. Sales"></div>
            <div class="field"><label>Color</label><select name="color">${TEAM_COLORS.map(([v, l]) => `<option value="${v}"${t.color === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
            <div class="field"><label>Lead</label><select name="lead">${ui.personOptions(t.lead, true)}</select></div>
            <div class="field full"><label>People on this team</label><div class="row" style="gap:6px 16px">${HHOS.people().map((p) => `<label class="row" style="gap:6px;color:var(--ink);font-weight:400"><input type="checkbox" data-m="${e(p.id)}" ${(t.members || []).includes(p.id) ? 'checked' : ''}> ${ui.avatar(p.id)} ${e(ui.personName(p.id))}</label>`).join('')}</div></div>
            <p class="small muted field full" style="margin:0">Give projects and objectives this team in their own forms. Tasks follow their project's team.</p></div>`,
          onSave(f) {
            const d = ui.formData(f); if (!d.name) return false;
            const members = Array.from(f.querySelectorAll('[data-m]')).filter((c) => c.checked).map((c) => c.dataset.m);
            if (d.lead && !members.includes(d.lead)) members.push(d.lead);
            store.put('teams', Object.assign({}, t, { name: d.name, color: d.color, lead: d.lead, members, order: t.order != null ? t.order : HHOS.teams.list().length }));
            ui.toast(isNew ? 'Team created' : 'Team saved');
          },
          onDelete: isNew ? null : () => { store.remove('teams', t.id); ui.toast('Team deleted. Its projects and objectives now have no team.'); },
        });
      }
      const ROLES = [['member', 'Member: changes their own work, asks before giving work to others'], ['admin', 'Admin: changes anything and manages access'], ['viewer', 'Viewer: read-only']];
      const seedPeople = () => { if (!store.list('people').length) HHOS.people().forEach((x, i) => store.put('people', Object.assign({ order: i }, x), { raw: true })); };
      /** One step: the person (so they can be assigned work) and, with an email, their sign-in access. */
      function addMember() {
        const shared = store.mode === 'supabase';
        ui.modal({
          title: 'Add a member',
          body: `<div class="form"><div class="field"><label>Name</label><input name="name" required placeholder="e.g. Minji Kim"></div><div class="field"><label>Korean name</label><input name="ko" placeholder="e.g. 김민지"></div>
            <div class="field full"><label>Job title</label><input name="role" placeholder="e.g. Sales Associate"></div>
            ${shared ? `<div class="field full"><label>Work email they sign in with</label><input type="email" name="email" placeholder="Leave empty to add them without sign-in for now"></div>
            <div class="field full"><label>Access</label><select name="access">${ROLES.map(([v, l]) => `<option value="${v}">${e(l)}</option>`).join('')}</select></div>` : '<p class="small muted field full" style="margin:0">Demo mode: sign-in access is set up once Supabase is connected.</p>'}
            <div class="field full"><label>Note</label><input name="note" placeholder="e.g. Joins 2 Feb 2027"></div></div>`,
          saveLabel: 'Add member',
          onSave(f) {
            const d = ui.formData(f); if (!d.name) return false;
            let id = d.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '').slice(0, 16) || 'p' + ui.uid().slice(0, 6);
            seedPeople();
            let n = 2; const base = id; while (store.get('people', id)) id = base + n++;
            const email = (d.email || '').trim().toLowerCase();
            if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { ui.toast('That email does not look right', 'bad'); return false; }
            store.put('people', { id, name: d.name, ko: d.ko, role: d.role, note: d.note, company: 'Huguenot Healthcare', order: store.list('people').length });
            if (shared && email) HHOS.members.save({ email, person_id: id, role: d.access || 'member', active: true }).then(() => { ui.toast(d.name + ' added. They can sign in now with ' + email); drawMembers(); }).catch((err) => ui.toast('Person added, but access failed: ' + err.message, 'bad'));
            else ui.toast(d.name + ' added');
          },
        });
      }
      // Other addresses that sign in as this same person (left over after changing email).
      async function drawOtherEmails() {
        const box = el.querySelector('#otherem'); const acct = HHOS.account; if (!box || !acct) return;
        let list; try { list = await HHOS.members.list(); } catch { return; }
        const others = list.filter((m) => m.person_id === acct.person_id && m.email !== acct.email && m.active);
        if (!others.length) { box.innerHTML = ''; return; }
        const admin = HHOS.isAdmin();
        box.innerHTML = `<div class="set-other"><span class="small muted">${e(ui.tr('Also signs in as you', '나로 로그인할 수 있는 다른 주소'))}</span>${others.map((m) => `<div class="row" style="justify-content:space-between;flex-wrap:nowrap"><span data-no-i18n style="overflow-wrap:anywhere">${e(m.email)}</span>${admin ? `<button class="btn sm" data-rmem="${e(m.email)}">${e(ui.tr('Remove', '삭제'))}</button>` : ''}</div>`).join('')}${admin ? '' : `<p class="small muted" style="margin:0">${e(ui.tr('Ask an admin to remove addresses you no longer use.', '더 이상 쓰지 않는 주소는 관리자에게 삭제를 요청하세요.'))}</p>`}</div>`;
        box.querySelectorAll('[data-rmem]').forEach((btn) => (btn.onclick = () => {
          if (btn.dataset.armed !== '1') { btn.dataset.armed = '1'; btn.textContent = ui.tr('Click again to remove', '한 번 더 누르면 삭제'); return; }
          btn.disabled = true;
          HHOS.members.remove(btn.dataset.rmem).then(() => { ui.toast(ui.tr('Access removed', '권한을 삭제했습니다')); drawOtherEmails(); drawMembers(); }).catch((err) => { btn.disabled = false; ui.toast(err.message, 'bad'); });
        }));
      }
      async function drawMembers() {
        const box = el.querySelector('#mlist'); if (!box) return;
        let list;
        try { list = await HHOS.members.list(); } catch (err) { box.textContent = 'Could not load: ' + err.message; return; }
        const admin = HHOS.isAdmin(); const mine = (HHOS.account || {}).email;
        box.className = 'scroll';
        box.innerHTML = list.length ? `<table class="tbl"><thead><tr><th>Email</th><th>Person</th><th>Role</th><th>Status</th></tr></thead><tbody>${list.map((m) => `<tr class="${admin ? 'click' : ''}" data-m="${e(m.email)}"><td>${e(m.email)}${m.email === mine ? ' <span class="pill">you</span>' : ''}</td><td><span class="row" style="flex-wrap:nowrap">${ui.avatar(m.person_id)} ${e(ui.personName(m.person_id))}</span></td><td>${e((ROLES.find((r) => r[0] === m.role) || [m.role, m.role])[1].split(':')[0])}</td><td>${m.active ? '<span class="pill ok">Active</span>' : '<span class="pill">Off</span>'}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Nobody listed.</div>';
        if (admin) box.querySelectorAll('[data-m]').forEach((r) => (r.onclick = () => memberModal(list.find((m) => m.email === r.dataset.m))));
        const add = el.querySelector('#adda'); if (add) add.onclick = () => memberModal(null);
      }
      function memberModal(m) {
        const isNew = !m; m = m || { role: 'member', active: true };
        const self = !isNew && m.email === (HHOS.account || {}).email;
        ui.modal({
          title: isNew ? 'Give someone access' : 'Access for ' + m.email,
          body: `<div class="form"><div class="field full"><label>Email they sign in with</label><input type="email" name="email" required value="${e(m.email || '')}" ${isNew ? '' : 'readonly'}></div>
            <div class="field"><label>Who they are</label><select name="person_id">${ui.personOptions(m.person_id)}</select></div>
            <div class="field"><label>Role</label><select name="role" ${self ? 'disabled' : ''}>${ROLES.map(([v, l]) => `<option value="${v}"${m.role === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
            <div class="field full"><label class="row" style="color:var(--ink)"><input type="checkbox" name="active" ${m.active !== false ? 'checked' : ''} ${self ? 'disabled' : ''}> Access on</label></div>
            <p class="small muted field full" style="margin:0">Someone new? Use Add member under Team instead: it creates the person and their access together.</p></div>`,
          onSave(f) {
            const d = ui.formData(f); if (self) { d.role = m.role; d.active = true; }
            HHOS.members.save(Object.assign({}, m, d)).then(() => { ui.toast('Access saved'); drawMembers(); }).catch((err) => ui.toast(err.message, 'bad'));
          },
          onDelete: isNew || self ? null : () => HHOS.members.remove(m.email).then(() => { ui.toast('Access removed'); drawMembers(); }).catch((err) => ui.toast(err.message, 'bad')),
        });
      }
      function personModal(p) {
        const isNew = !p; p = p || { color: '#4f5b66' };
        ui.modal({
          title: isNew ? 'Add person' : 'Edit ' + p.name,
          body: `<div class="form"><div class="field"><label>Name</label><input name="name" required value="${e(p.name || '')}"></div><div class="field"><label>Korean name</label><input name="ko" value="${e(p.ko || '')}"></div>
            <div class="field"><label>Job title</label><input name="role" value="${e(p.role || '')}"></div>
            ${HHOS.isAdmin() ? `<div class="field"><label>Id</label><input name="id" value="${e(p.id || '')}" ${isNew ? '' : 'readonly'} placeholder="short, lowercase"></div>` : `<input type="hidden" name="id" value="${e(p.id || '')}">`}<div class="field"><label>Color</label><input type="color" name="color" value="${e(p.color || '#4f5b66')}" style="padding:2px"></div>
            <div class="field full"><label>Note</label><input name="note" value="${e(p.note || '')}" placeholder="e.g. Joins Feb 2027"></div></div>`,
          onSave(f) {
            const d = ui.formData(f); if (!d.name) return false;
            d.id = (d.id || d.name).toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 16) || ui.uid();
            // First edit copies the default team into the store so it becomes editable.
            seedPeople();
            if (isNew && store.get('people', d.id)) { ui.toast('That id is taken', 'bad'); return false; }
            store.put('people', Object.assign({ order: store.list('people').length }, store.get('people', d.id) || {}, d));
          },
          onDelete: isNew || !HHOS.isAdmin() ? null : () => { seedPeople(); store.remove('people', p.id); },
        });
      }
      return ui.live(el, ['people', 'teams'].concat(groups().reduce((a, g) => a.concat(g.colls), [])), draw);
    },
  });
})();
