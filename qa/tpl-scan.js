// Template literals: text pieces between ${} and tags that are English and untranslated.
const fs = require('fs'); const vm = require('vm'); const ROOT = require('path').resolve(__dirname, '..');
const ctx = { document: { readyState: 'complete', addEventListener() {}, body: null, title: '', documentElement: {} }, localStorage: { getItem: () => 'ko', setItem() {} }, navigator: { language: 'ko' }, MutationObserver: function () { this.observe = () => {}; } }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(ROOT + '/app/i18n.js', 'utf8'), ctx); const t = ctx.HHOS_I18N.t;
const files = ['app/core.js', 'app/attachments.js', ...fs.readdirSync(ROOT + '/modules').filter((f) => f.endsWith('.js') && f !== 'tour.js').map((f) => 'modules/' + f)];
let total = 0;
for (const f of files) {
  const src = fs.readFileSync(ROOT + '/' + f, 'utf8'); const res = new Set();
  // crude: find backtick strings
  const rx = /`((?:\\.|[^`\\])*)`/g; let m;
  while ((m = rx.exec(src))) {
    let body = m[1];
    // drop nested ${...} with balanced braces
    let out = '', depth = 0;
    for (let i = 0; i < body.length; i++) { if (body[i] === '$' && body[i + 1] === '{') { depth++; i++; out += '\u0001'; continue; } if (depth) { if (body[i] === '{') depth++; else if (body[i] === '}') depth--; continue; } out += body[i]; }
    out.replace(/<[^>]*>/g, '\u0002').split(/[\u0001\u0002]/).forEach((seg) => { const s = seg.trim(); if (s.length < 4 || !/[A-Za-z]{3,}\s+[A-Za-z]{2,}/.test(s) || /[가-힣]/.test(s) || /[{};=]|=>|\(\)/.test(s)) return; if (t(s) !== s) return; res.add(s); });
  }
  if (res.size) { console.log('\n## ' + f + ' (' + res.size + ')'); res.forEach((s) => console.log('  ' + s)); total += res.size; }
}
console.error('TOTAL', total);
