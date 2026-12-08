// Static check: English UI strings in modules that have no Korean in app/i18n.js and are not wrapped in tr(en, ko).
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const ROOT = require('path').resolve(__dirname, '..');
const ctx = { window: {}, document: { readyState: 'complete', addEventListener() {}, body: null, title: '', documentElement: {} }, localStorage: { getItem: () => 'ko', setItem() {} }, navigator: { language: 'ko' }, MutationObserver: function () { this.observe = () => {}; } };
ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(ROOT + '/app/i18n.js', 'utf8'), ctx);
const I = ctx.HHOS_I18N; const t = (s) => I.t(s);
// tour.js registers its own KO at runtime: load it into the table too.
const files = ['app/core.js', 'app/attachments.js', ...fs.readdirSync(ROOT + '/modules').map((f) => 'modules/' + f)].filter((f) => f.endsWith('.js'));
const out = {};
for (const f of files) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  const rx = /(['"`])((?:\\.|(?!\1)[^\\\n])*?)\1/g; let m;
  while ((m = rx.exec(src))) {
    let s = m[2]; if (m[1] === '`') { if (s.includes('${') || s.includes('<')) continue; }
    if (s.includes('<') || s.includes('{') || /\\u|\\n/.test(s)) continue;
    s = s.replace(/\\'/g, "'").trim();
    if (s.length < 3 || s.length > 160) continue;
    if (!/^[A-Z“+]/.test(s) || !/[a-z]{2,}/.test(s)) continue;
    if (/[가-힣]/.test(s)) continue;
    if (/^[A-Z][a-z]+[A-Z]|^[A-Z_]+$|\.(js|css|html|md)$|^https?:|^(GET|POST|Content-|Bearer|Authorization|SELECT|Infinity|Error|TypeError)/.test(s)) continue;
    // already Korean via the table or a pattern
    if (t(s) !== s) continue;
    // wrapped in tr('en', 'ko') / ui.tr(...): next arg is a Korean literal
    const after = src.slice(m.index + m[0].length, m.index + m[0].length + 6);
    if (/^\s*,\s*['"`]/.test(after) && /[가-힣]/.test(src.slice(m.index + m[0].length, m.index + m[0].length + 200).split(/['"`]/)[1] || '')) continue;
    // a ko: '...' sibling within the same object literal
    const near = src.slice(m.index + m[0].length, m.index + m[0].length + 30);
    if (/^\s*,\s*ko\s*:/.test(near)) continue;
    (out[f] = out[f] || new Set()).add(s);
  }
}
let n = 0; for (const [f, set] of Object.entries(out)) { console.log('\n## ' + f + ' (' + set.size + ')'); for (const s of set) { console.log('  ' + s); n++; } }
console.error('TOTAL', n);
