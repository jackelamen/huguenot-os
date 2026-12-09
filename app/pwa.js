/* Huguenot OS · installable app (PWA).
   - Registers /sw.js (see that file for what is cached; Supabase is never cached).
   - When a deploy changes sw.js, shows "New version ready" with a Refresh button instead of reloading under
     someone's half-typed form. Checks for updates hourly and whenever the tab comes back to the front.
   - Install: keeps Chrome and Edge's beforeinstallprompt for a one-tap Install button. Safari on iPhone and iPad
     has no prompt, so people get the Share, Add to Home Screen steps instead. A small card offers this once
     (from the second visit, dismissible for 30 days); Settings, Language and display always has it.
   - Keeps <meta name="theme-color"> in step with the light or dark theme so the installed window's title bar
     and the phone status bar match the top bar.
   window.HHOS_PWA = { state(), install(), mountSettings(el) }. */
(function () {
  'use strict';
  const LS = 'hhos._pwa';
  const read = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } };
  const write = (o) => { try { localStorage.setItem(LS, JSON.stringify(Object.assign(read(), o))); } catch {} };
  const ko = () => !!(window.HHOS_I18N && window.HHOS_I18N.lang === 'ko');
  const tr = (en, k) => (ko() ? k : en);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const ua = navigator.userAgent || '';
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const macSafari = !ios && /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua);
  const standalone = () => (window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches)) || navigator.standalone === true;
  if (standalone()) document.documentElement.classList.add('pwa-app');

  let deferred = null; // beforeinstallprompt event
  let installed = standalone();
  const listeners = new Set();
  const changed = () => listeners.forEach((fn) => { try { fn(); } catch {} });

  // ------------------------------------------------------------ theme-color
  function syncThemeColor() {
    let m = document.querySelector('meta[name="theme-color"]:not([media])');
    if (!m) { m = document.createElement('meta'); m.name = 'theme-color'; document.head.appendChild(m); }
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    if (bg) m.content = bg;
  }
  new MutationObserver(syncThemeColor).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncThemeColor); else syncThemeColor();

  // ------------------------------------------------------------ install
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; changed(); schedulePrompt(); });
  window.addEventListener('appinstalled', () => {
    deferred = null; installed = true; hideCard(); changed();
    if (window.HHOS && HHOS.ui && HHOS.ui.toast) HHOS.ui.toast(tr('Huguenot OS is installed. Open it from your apps.', 'Huguenot OS를 설치했습니다. 앱 목록에서 여세요.'));
  });

  function state() {
    if (installed || standalone()) return 'installed';
    if (deferred) return 'prompt';
    if (ios) return 'ios';
    if (macSafari) return 'mac-safari';
    return 'manual';
  }
  async function install() {
    if (!deferred) return false;
    const e = deferred; deferred = null;
    e.prompt();
    let ok = false; try { ok = (await e.userChoice).outcome === 'accepted'; } catch {}
    if (!ok) write({ dismissed: Date.now() });
    hideCard(); changed();
    return ok;
  }

  const ICON_SHARE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px"><path d="M12 3v12"/><path d="m8 7 4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>';
  const ICON_PLUS = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  const steps = (s) => {
    if (s === 'ios') return tr('Tap Share ' + ICON_SHARE + ', then Add to Home Screen ' + ICON_PLUS + '. Open Huguenot OS from your home screen after that.',
      '공유 ' + ICON_SHARE + ' 를 누르고 홈 화면에 추가 ' + ICON_PLUS + ' 를 고르세요. 그다음 홈 화면에서 Huguenot OS를 여세요.');
    if (s === 'mac-safari') return tr('In Safari, choose File, then Add to Dock.', 'Safari에서 파일 메뉴의 Dock에 추가를 고르세요.');
    return tr('Use Chrome or Edge: open the browser menu and choose Install Huguenot OS (or Add to Home screen on Android).',
      'Chrome 또는 Edge에서 브라우저 메뉴를 열고 Huguenot OS 설치를 고르세요 (Android에서는 홈 화면에 추가).');
  };

  // Small card, bottom left, once. Never on the sign-in screen, never while the walkthrough or a tutorial runs.
  let cardTimer = null;
  function schedulePrompt() {
    if (cardTimer || document.querySelector('.pwa-card')) return;
    cardTimer = setTimeout(() => { cardTimer = null; maybeShowCard(); }, 6000);
  }
  function maybeShowCard() {
    const s = state();
    if (s !== 'prompt' && s !== 'ios') return;
    const st = read();
    if ((st.visits || 0) < 2) return;
    if (st.dismissed && Date.now() - st.dismissed < 30 * 864e5) return;
    if (document.querySelector('#pwa-card')) return; // Settings already shows the same thing.
    if (!document.querySelector('.shell') || document.querySelector('.tour-card, .tut-bar, .overlay')) { schedulePrompt(); return; }
    const c = document.createElement('div');
    c.className = 'pwa-card'; c.setAttribute('role', 'dialog'); c.setAttribute('aria-label', tr('Install Huguenot OS', 'Huguenot OS 설치')); c.setAttribute('data-no-i18n', '');
    c.innerHTML = '<img src="/icons/icon-192.png" alt="" width="40" height="40"><div class="pwa-txt"><b>' + esc(tr('Install Huguenot OS', 'Huguenot OS 설치')) + '</b><span>' +
      (s === 'prompt' ? esc(tr('Open it like an app, in its own window, from your dock or home screen.', '독이나 홈 화면에서 앱처럼 자체 창으로 엽니다.')) : steps(s)) + '</span>' +
      '<div class="pwa-act">' + (s === 'prompt' ? '<button type="button" class="btn sm primary" data-pwa-install>' + esc(tr('Install', '설치')) + '</button>' : '') +
      '<button type="button" class="btn sm ghost" data-pwa-later>' + esc(s === 'prompt' ? tr('Not now', '나중에') : tr('Got it', '알겠습니다')) + '</button></div></div>';
    document.body.appendChild(c);
    const i = c.querySelector('[data-pwa-install]'); if (i) i.onclick = () => install();
    c.querySelector('[data-pwa-later]').onclick = () => { write({ dismissed: Date.now() }); hideCard(); };
  }
  function hideCard() { document.querySelectorAll('.pwa-card').forEach((x) => x.remove()); }

  // ------------------------------------------------------------ service worker + updates
  let waiting = null; let reloading = false;
  function showUpdate(sw) {
    waiting = sw; changed();
    if (document.querySelector('.pwa-update')) return;
    const b = document.createElement('div');
    b.className = 'pwa-update'; b.setAttribute('role', 'status'); b.setAttribute('data-no-i18n', '');
    b.innerHTML = '<span>' + esc(tr('A new version of Huguenot OS is ready.', 'Huguenot OS 새 버전이 준비됐습니다.')) + '</span><button type="button" class="btn sm primary">' + esc(tr('Refresh', '새로 고침')) + '</button>';
    b.querySelector('button').onclick = applyUpdate;
    document.body.appendChild(b);
  }
  function applyUpdate() {
    if (!waiting) { location.reload(); return; }
    reloading = true; waiting.postMessage('skipWaiting');
  }
  function track(reg) {
    if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing; if (!nw) return;
      nw.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) showUpdate(nw); });
    });
  }
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) location.reload(); });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).then((reg) => {
        track(reg);
        const check = () => reg.update().catch(() => {});
        setInterval(check, 60 * 60 * 1000);
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
      }).catch(() => {});
    });
  }

  // Count visits (one per browser session) so the card waits for the second one.
  try { if (!sessionStorage.getItem(LS)) { sessionStorage.setItem(LS, '1'); write({ visits: (read().visits || 0) + 1 }); } } catch {}
  if (ios && !installed) window.addEventListener('load', schedulePrompt);

  // ------------------------------------------------------------ Settings card
  function mountSettings(el) {
    if (!el) return;
    const draw = () => {
      if (!el.isConnected) { listeners.delete(draw); return; }
      const s = state();
      const body = s === 'installed' ? '<p class="small muted" style="margin:0">' + esc(tr('You are using the installed app. Updates arrive by themselves; when one is ready you will see a Refresh button.', '설치한 앱을 쓰고 있습니다. 업데이트는 저절로 받습니다. 준비되면 새로 고침 버튼이 나타납니다.')) + '</p>'
        : s === 'prompt' ? '<p class="small muted" style="margin-top:0">' + esc(tr('Open Huguenot OS in its own window from your dock, taskbar or home screen, like any other app. Your work stays in sync: it is the same OS.', '독, 작업 표시줄, 홈 화면에서 다른 앱처럼 자체 창으로 엽니다. 같은 OS라서 작업은 그대로 연결됩니다.')) + '</p><button type="button" class="btn primary" data-pwa-install>' + esc(tr('Install app', '앱 설치')) + '</button>'
        : '<p class="small" style="margin-top:0">' + steps(s) + '</p><p class="small muted" style="margin:0">' + esc(tr('It opens in its own window and stays signed in. Your work stays in sync: it is the same OS.', '자체 창으로 열리고 로그인이 유지됩니다. 같은 OS라서 작업은 그대로 연결됩니다.')) + '</p>';
      el.innerHTML = '<div class="card" data-no-i18n><div class="card-head"><h2>' + esc(tr('Install the app', '앱으로 설치')) + '</h2>' + (s === 'installed' ? '<span class="pill ok">' + esc(tr('Installed', '설치됨')) + '</span>' : '') + '</div>' + body +
        (waiting ? '<div class="row" style="margin-top:12px"><button type="button" class="btn" data-pwa-refresh>' + esc(tr('Refresh to the new version', '새 버전으로 새로 고침')) + '</button></div>' : '') + '</div>';
      const i = el.querySelector('[data-pwa-install]'); if (i) i.onclick = () => install();
      const r = el.querySelector('[data-pwa-refresh]'); if (r) r.onclick = applyUpdate;
    };
    listeners.add(draw); draw();
  }

  window.HHOS_PWA = { state, install, mountSettings, ios, standalone };
})();
