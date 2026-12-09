/* Huguenot OS · push notifications on this device (phone or computer). window.HHOS_PUSH.
   - Turning on happens only after a click (browsers block a permission prompt on page load, and people
     dislike it): ask permission, subscribe with the OS's public key (edge function `push`, action key),
     then register the device with public.push_register (supabase/migrations/2026-12-09-push.sql).
   - Per person settings (categories, quiet hours, days off, meeting lead) are one record:
     records coll `push_prefs`, id = person id. The rules that read them are in
     supabase/functions/_shared/push.js, shared with the server.
   - Opening: a click on a notification reaches this page through the service worker (sw.js) as a message,
     or as ?open=… when no OS window was open. Tasks open in their pop-up, reminders in the assistant,
     the rest by route. The notification is marked read.
   - iPhone and iPad: Web Push works only in the app added to the Home Screen (iOS 16.4 or later), so
     Safari in a tab gets the install steps instead of a button.
   Settings > Notifications draws mountSettings(el). */
(function () {
  'use strict';
  const H = () => window.HHOS;
  const ko = () => !!(window.HHOS_I18N && window.HHOS_I18N.lang === 'ko');
  const tr = (en, k) => (ko() ? k : en);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LS = 'hhos._push';
  const local = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } };
  const saveLocal = (o) => { try { localStorage.setItem(LS, JSON.stringify(Object.assign(local(), o))); } catch {} };

  const ua = navigator.userAgent || '';
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext !== false;
  const shared = () => !!(H() && H().store && H().store.mode === 'supabase' && H().supabase);

  // ---------------------------------------------------------------- shared rules (same file as the server)
  let R = null; let loading = null;
  function rules() {
    if (R) return Promise.resolve(R);
    if (!loading) loading = import(new URL('supabase/functions/_shared/push.js', document.baseURI).href).then((m) => (R = m)).catch((err) => { console.error('push rules', err); loading = null; return null; });
    return loading;
  }
  rules();

  function deviceName() {
    const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (ios && /Macintosh/.test(ua)) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : '';
    const br = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Browser';
    return (os ? os + ' · ' : '') + (standalone() ? 'app' : br);
  }
  const keyBytes = (b64) => { const s = b64.replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(s + '==='.slice((s.length + 3) % 4)); return Uint8Array.from(bin, (c) => c.charCodeAt(0)); };
  const toB64u = (buf) => btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  async function registration() {
    if (!('serviceWorker' in navigator)) return null;
    return (await navigator.serviceWorker.getRegistration('/')) || navigator.serviceWorker.ready;
  }
  async function current() {
    if (!supported()) return null;
    try { const reg = await registration(); return reg ? await reg.pushManager.getSubscription() : null; } catch { return null; }
  }
  async function invoke(action, body) {
    const { data, error } = await H().supabase.functions.invoke('push', { body: Object.assign({ action }, body || {}) });
    if (error) {
      let msg = error.message; try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch {}
      throw new Error(msg);
    }
    return data;
  }
  async function register(sub) {
    const j = sub.toJSON();
    const { error } = await H().supabase.rpc('push_register', { endpoint: j.endpoint, key_p256dh: j.keys.p256dh, key_auth: j.keys.auth, device: deviceName(), lang: ko() ? 'ko' : 'en' });
    if (error) throw new Error(error.message);
    saveLocal({ endpoint: j.endpoint, person: H().me(), lang: ko() ? 'ko' : 'en', at: Date.now() });
  }

  /** 'unsupported' | 'ios-tab' | 'denied' | 'on' | 'off' (this device). */
  let lastState = 'off';
  async function state() {
    if (ios && !standalone()) return (lastState = 'ios-tab');
    if (!supported()) return (lastState = 'unsupported');
    if (Notification.permission === 'denied') return (lastState = 'denied');
    const sub = Notification.permission === 'granted' ? await current() : null;
    const l = local();
    if (!shared()) return (lastState = Notification.permission === 'granted' && l.demo ? 'on' : 'off'); // demo mode: local test only
    return (lastState = sub && l.endpoint === sub.endpoint && l.person === H().me() ? 'on' : 'off');
  }

  /** Turn on for this device. Must run from a click. Returns the new state. */
  async function enable() {
    if (!supported()) return state();
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return state();
    const reg = await registration();
    if (!shared()) { saveLocal({ demo: true, endpoint: 'demo', person: H().me() }); return state(); }
    const { publicKey } = await invoke('key');
    let sub = await reg.pushManager.getSubscription();
    // A subscription made with another key (an old one) cannot be reused.
    if (sub && sub.options && sub.options.applicationServerKey && toB64u(sub.options.applicationServerKey) !== publicKey) { await sub.unsubscribe(); sub = null; }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
    await register(sub);
    changed();
    return state();
  }
  async function disable() {
    const sub = await current();
    if (sub) {
      if (shared()) { try { await H().supabase.rpc('push_unregister', { endpoint: sub.endpoint }); } catch {} }
      try { await sub.unsubscribe(); } catch {}
    }
    saveLocal({ endpoint: '', demo: false });
    changed();
    return state();
  }
  async function test() {
    if (!shared()) {
      const reg = await registration();
      if (reg && Notification.permission === 'granted') await reg.showNotification(tr('Test notification', '테스트 알림'), { body: tr('This device gets Huguenot OS notifications.', '이 기기에서 Huguenot OS 알림을 받을 수 있습니다.'), icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', tag: 'test', data: { href: 'settings/alerts' } });
      return { sent: [{ ok: true }] };
    }
    const sub = await current();
    return invoke('test', { endpoint: sub ? sub.endpoint : '' });
  }
  async function devices() {
    if (!shared()) return [];
    const { data, error } = await H().supabase.from('push_subscriptions').select('endpoint,device,created_at,last_ok_at').order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return data || [];
  }
  async function removeDevice(endpoint) {
    const sub = await current();
    if (sub && sub.endpoint === endpoint) return disable();
    const { error } = await H().supabase.rpc('push_unregister', { endpoint });
    if (error) throw new Error(error.message);
    changed();
  }

  // ---------------------------------------------------------------- per person settings
  function prefs() { const row = H() && H().store ? H().store.get('push_prefs', H().me()) : null; return R ? R.prefsOf(row) : Object.assign({ on: true, cats: {}, quiet: {}, away: true, lead: 10 }, row || {}); }
  function setPrefs(patch) {
    const me = H().me(); if (!me) return;
    const next = Object.assign({}, prefs(), patch, { id: me, person: me });
    H().store.put('push_prefs', next, { quiet: true });
    changed();
  }
  /** True when the server pushes this category to this device: the in-tab alert can stay quiet. */
  function covers(cat) { const p = prefs(); return lastState === 'on' && shared() && p.on && p.cats[cat] !== false; }

  // ---------------------------------------------------------------- opening what was clicked
  function openTarget(m) {
    const go = () => {
      if (!H() || !H().me() || !H().ui) return setTimeout(go, 300);
      const ui = H().ui; const link = m.link || {};
      if (m.nid && H().notifs) { const n = H().store.get('notifications', m.nid); if (n) H().notifs.read(n); }
      if (link.reminders || m.cat === 'reminders' && !link.coll) { if (window.HHOS_ASK) window.HHOS_ASK.open({ tab: 'reminders' }); return; }
      if (link.coll === 'tasks' && link.id) { if (m.href) ui.go(m.href); setTimeout(() => ui.openLink(link), 50); return; }
      if (m.href) ui.go(m.href); else if (link.href) ui.go(link.href);
    };
    go();
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (ev) => { const m = ev.data || {}; if (m.type === 'hhos-open') openTarget(m); });
  try {
    const u = new URL(location.href); const raw = u.searchParams.get('open');
    if (raw) {
      u.searchParams.delete('open'); history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
      const m = JSON.parse(raw); openTarget({ link: m.link, nid: m.nid, cat: m.cat, href: location.hash.replace(/^#\/?/, '') });
    }
  } catch {}

  // Keep this device's row fresh: a new endpoint from the browser, another person signing in, a language switch.
  async function refresh() {
    if (!H() || !H().me() || !shared()) return setTimeout(refresh, 1500);
    await rules();
    if (!supported() || Notification.permission !== 'granted') { state(); return; }
    const sub = await current(); const l = local();
    if (sub && l.endpoint) {
      const stale = l.endpoint !== sub.endpoint || l.person !== H().me() || l.lang !== (ko() ? 'ko' : 'en') || Date.now() - (l.at || 0) > 7 * 864e5;
      if (stale) { try { await register(sub); } catch (err) { console.warn('push refresh', err.message); } }
    }
    state();
  }
  setTimeout(refresh, 1200);

  const listeners = new Set();
  function changed() { listeners.forEach((fn) => { try { fn(); } catch {} }); }

  // ---------------------------------------------------------------- Settings > Notifications
  const CSS = `
.psh .psh-state{display:flex;align-items:flex-start;gap:14px;padding:14px;border:1px solid var(--line);border-radius:var(--radius);background:var(--panel2)}
.psh .psh-ic{flex:none;width:38px;height:38px;border-radius:10px;display:grid;place-items:center;background:var(--panel);color:var(--muted);border:1px solid var(--line)}
.psh .psh-state.on .psh-ic{background:var(--ok-soft);color:var(--ok);border-color:transparent}
.psh .psh-state.warn .psh-ic{background:var(--warn-soft);color:var(--warn);border-color:transparent}
.psh .psh-txt{flex:1;min-width:0}
.psh .psh-txt b{display:block;font-size:14.5px}
.psh .psh-txt p{margin:4px 0 0;font-size:13px;color:var(--muted)}
.psh .psh-txt ol{margin:6px 0 0;padding-left:18px;font-size:13px;color:var(--muted)}
.psh .psh-act{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.psh h3{margin:18px 0 8px;font-size:13px;text-transform:none;color:var(--muted);font-weight:600}
.psh .psh-cats{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:6px 18px}
.psh label.psh-c{display:flex;gap:10px;align-items:flex-start;padding:6px 0;cursor:pointer}
.psh label.psh-c input{width:16px;height:16px;margin-top:2px;flex:none}
.psh label.psh-c span{display:flex;flex-direction:column;font-size:14px}
.psh label.psh-c small{color:var(--muted);font-size:12.5px}
.psh .psh-q{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:14px}
.psh .psh-q select{width:auto;min-height:32px;padding:2px 8px;font-size:13.5px}
.psh .psh-dev{display:flex;flex-direction:column;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.psh .psh-dev>div{display:flex;align-items:center;gap:10px;padding:9px 12px;font-size:13.5px}
.psh .psh-dev>div+div{border-top:1px solid var(--line)}
.psh .psh-dev b{font-weight:600}
.psh .psh-dev span.m{color:var(--muted);font-size:12.5px;flex:1;min-width:0}
.psh .psh-off{opacity:.55;pointer-events:none}
`;
  function css() { if (document.getElementById('psh-css')) return; const s = document.createElement('style'); s.id = 'psh-css'; s.textContent = CSS; document.head.appendChild(s); }
  const BELL = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';
  const BELL_OFF = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5"/><path d="M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><path d="m2 2 20 20"/></svg>';
  const HOURS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0') + ':00');
  const hourLabel = (v) => { const h = +v.slice(0, 2); return ko() ? `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시` : `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`; };
  const when = (iso) => { if (!iso) return ''; const d = new Date(iso); return d.toLocaleDateString(ko() ? 'ko-KR' : 'en-US', { month: 'short', day: 'numeric' }); };

  function mountSettings(el) {
    if (!el) return; css();
    let busy = false; let devs = null; let mine = '';
    const draw = async () => {
      if (!el.isConnected) { listeners.delete(draw); return; }
      await rules();
      const s = await state(); const p = prefs(); const sub = await current(); mine = sub ? sub.endpoint : '';
      const head = {
        on: [BELL, 'on', tr('On for this device', '이 기기에서 켜짐'), tr('Notifications arrive here even when the OS is closed. When the OS is open in front of you, the bell and pop-ups show them instead.', 'OS를 닫아 두어도 이 기기로 알림이 옵니다. OS를 앞에 열어 두었을 때는 종 아이콘과 팝업으로 보여 줍니다.')],
        off: [BELL_OFF, '', tr('Off for this device', '이 기기에서 꺼짐'), tr('Get tasks, mentions, reminders and meetings on this phone or computer, even when the OS is closed. Turn it on for each device you use.', '할 일, 멘션, 알림, 회의를 OS를 닫아 두어도 이 휴대폰이나 컴퓨터로 받습니다. 쓰는 기기마다 켜 주세요.')],
        denied: [BELL_OFF, 'warn', tr('Blocked in this browser', '이 브라우저에서 차단됨'), tr('Notifications for this site were blocked. Allow them in the browser\'s site settings (the icon left of the address), then come back here.', '이 사이트의 알림이 차단되어 있습니다. 브라우저 사이트 설정(주소 왼쪽 아이콘)에서 허용한 뒤 다시 오세요.')],
        unsupported: [BELL_OFF, 'warn', tr('Not available in this browser', '이 브라우저에서는 사용할 수 없음'), tr('Use Chrome, Edge, Firefox or Safari 16 or later, or the installed app.', 'Chrome, Edge, Firefox, Safari 16 이상, 또는 설치한 앱을 쓰세요.')],
        'ios-tab': [BELL_OFF, 'warn', tr('Add the OS to your Home Screen first', '먼저 홈 화면에 OS를 추가하세요'), ''],
      }[s];
      const iosSteps = s === 'ios-tab' ? `<p>${esc(tr('On iPhone and iPad, notifications work only in the app on your Home Screen (iOS 16.4 or later).', 'iPhone과 iPad에서는 홈 화면에 추가한 앱에서만 알림이 옵니다(iOS 16.4 이상).'))}</p><ol><li>${esc(tr('Tap Share in Safari', 'Safari에서 공유 버튼을 누릅니다'))}</li><li>${esc(tr('Choose Add to Home Screen', '홈 화면에 추가를 고릅니다'))}</li><li>${esc(tr('Open Huguenot OS from the Home Screen and turn notifications on here', '홈 화면의 Huguenot OS를 열고 여기서 알림을 켭니다'))}</li></ol>` : '';
      const act = s === 'on'
        ? `<button type="button" class="btn" data-test>${esc(tr('Send a test', '테스트 보내기'))}</button><button type="button" class="btn ghost" data-off>${esc(tr('Turn off for this device', '이 기기에서 끄기'))}</button>`
        : s === 'off' ? `<button type="button" class="btn primary" data-on>${esc(tr('Turn on for this device', '이 기기에서 켜기'))}</button>` : '';
      const cats = (R ? R.CATS : []).map((c) => `<label class="psh-c"><input type="checkbox" data-cat="${c.k}"${p.cats[c.k] !== false ? ' checked' : ''}><span>${esc(ko() ? c.ko : c.en)}<small>${esc(ko() ? c.hintKo : c.hintEn)}</small></span></label>`).join('');
      const sel = (k, v) => `<select data-q="${k}" aria-label="${esc(k === 'from' ? tr('Quiet from', '방해 금지 시작') : tr('Quiet until', '방해 금지 끝'))}">${HOURS.map((h) => `<option value="${h}"${h === v ? ' selected' : ''}>${esc(hourLabel(h))}</option>`).join('')}</select>`;
      const devList = devs && devs.length ? `<h3>${esc(tr('My devices', '내 기기'))}</h3><div class="psh-dev">${devs.map((d) => `<div><b>${esc(d.device || tr('Device', '기기'))}</b>${d.endpoint === mine ? ` <span class="pill ok">${esc(tr('This device', '이 기기'))}</span>` : ''}<span class="m">${esc(tr('Added ', '추가 ') + when(d.created_at))}${d.last_ok_at ? esc(tr(' · last sent ', ' · 마지막 전송 ') + when(d.last_ok_at)) : ''}</span><button type="button" class="btn sm ghost" data-rm="${esc(d.endpoint)}">${esc(tr('Remove', '삭제'))}</button></div>`).join('')}</div>` : '';
      el.innerHTML = `<div class="card psh" data-no-i18n><div class="card-head"><h2>${esc(tr('Phone and computer notifications', '휴대폰과 컴퓨터 알림'))}</h2></div>
        <div class="psh-state ${head[1]}"><span class="psh-ic">${head[0]}</span><div class="psh-txt"><b>${esc(head[2])}</b>${head[3] ? `<p>${esc(head[3])}</p>` : ''}${iosSteps}${act ? `<div class="psh-act">${act}</div>` : ''}</div></div>
        <div class="${p.on ? '' : 'psh-off'}" data-prefs>
          <h3>${esc(tr('What to send me', '받을 알림'))}</h3><div class="psh-cats">${cats}</div>
          <h3>${esc(tr('Quiet time', '조용한 시간'))}</h3>
          <div class="psh-q"><label class="psh-c" style="padding:0"><input type="checkbox" data-quiet${p.quiet.on ? ' checked' : ''}><span>${esc(tr('Do not disturb from', '방해 금지'))}</span></label>${sel('from', p.quiet.from)}<span>${esc(tr('to', '부터'))}</span><span style="white-space:nowrap">${sel('to', p.quiet.to)}${ko() ? ' 까지' : ''}</span></div>
          <label class="psh-c"><input type="checkbox" data-away${p.away ? ' checked' : ''}><span>${esc(tr('Pause on my days off', '휴가일에는 쉬기'))}<small>${esc(tr('All-day time off in the calendar', '캘린더의 종일 부재'))}</small></span></label>
          <p class="small muted" style="margin:4px 0 0">${esc(tr('Your own reminders always come. Meetings still come in quiet time. Korea time.', '내가 설정한 알림은 언제나 옵니다. 회의 알림은 조용한 시간에도 옵니다. 한국 시간 기준.'))}</p>
        </div>
        <label class="psh-c" style="margin-top:10px"><input type="checkbox" data-pause${p.on ? '' : ' checked'}><span>${esc(tr('Pause all phone and computer notifications', '휴대폰과 컴퓨터 알림 모두 잠시 끄기'))}<small>${esc(tr('For every device. The bell in the OS keeps working.', '모든 기기에 적용됩니다. OS 안의 종 아이콘은 계속 작동합니다.'))}</small></span></label>
        ${devList}</div>`;
      const q = (x) => el.querySelector(x);
      const run = async (fn, ok) => {
        if (busy) return; busy = true;
        try { const r = await fn(); if (ok) ok(r); } catch (err) { H().ui.toast(tr('Could not finish: ', '완료하지 못했습니다: ') + err.message, 'bad'); }
        busy = false; loadDevices();
      };
      if (q('[data-on]')) q('[data-on]').onclick = () => run(enable, (st) => { if (st === 'on') { H().ui.toast(tr('Notifications are on for this device', '이 기기에서 알림을 켰습니다')); test().catch((err) => console.warn('push test', err.message)); } else if (st === 'denied') H().ui.toast(tr('The browser blocked notifications', '브라우저가 알림을 차단했습니다'), 'bad'); });
      if (q('[data-off]')) q('[data-off]').onclick = () => run(disable, () => H().ui.toast(tr('Notifications are off for this device', '이 기기에서 알림을 껐습니다')));
      if (q('[data-test]')) q('[data-test]').onclick = () => run(test, (r) => { const okN = ((r && r.sent) || []).filter((x) => x.ok).length; H().ui.toast(okN ? tr('Test sent. It should arrive in a few seconds.', '테스트를 보냈습니다. 몇 초 안에 도착합니다.') : tr('The push service did not accept it. Turn off and on again.', '푸시 서비스가 받지 않았습니다. 껐다가 다시 켜 보세요.'), okN ? '' : 'bad'); });
      el.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => run(() => removeDevice(b.dataset.rm))));
      el.querySelectorAll('[data-cat]').forEach((c) => (c.onchange = () => setPrefs({ cats: Object.assign({}, prefs().cats, { [c.dataset.cat]: c.checked }) })));
      q('[data-quiet]').onchange = (ev) => setPrefs({ quiet: Object.assign({}, prefs().quiet, { on: ev.target.checked }) });
      el.querySelectorAll('[data-q]').forEach((s2) => (s2.onchange = () => setPrefs({ quiet: Object.assign({}, prefs().quiet, { [s2.dataset.q]: s2.value }) })));
      q('[data-away]').onchange = (ev) => setPrefs({ away: ev.target.checked });
      q('[data-pause]').onchange = (ev) => setPrefs({ on: !ev.target.checked });
    };
    const loadDevices = async () => { try { devs = await devices(); } catch { devs = null; } draw(); };
    listeners.add(draw); draw(); loadDevices();
    if (H() && H().store) { const off = H().store.on('push_prefs', () => { if (!el.isConnected) return off && off(); draw(); }); }
  }

  window.HHOS_PUSH = { supported, state, enable, disable, test, devices, removeDevice, prefs, setPrefs, covers, mountSettings, deviceName, get on() { return lastState === 'on'; } };
})();
