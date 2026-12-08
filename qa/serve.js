// Serve the repo from disk through Playwright routing (no local server needed).
const fs=require('fs'), path=require('path'); const ROOT=require('path').resolve(__dirname, '..');
const TYPES={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'};
module.exports = async (ctx) => {
  await ctx.route('http://app.local/**', (r) => { const u=new URL(r.request().url()); let f=decodeURIComponent(u.pathname); if (f.endsWith('/')) f+='index.html';
    if (f==='/app/config.js') return r.fulfill({contentType:'text/javascript', body:"window.HHOS_CONFIG={supabaseUrl:'',supabaseAnonKey:'',storyPoints:false,sprints:false};"});
    const fp=path.join(ROOT,f); if(!fs.existsSync(fp)) return r.fulfill({status:404,body:''});
    r.fulfill({contentType:TYPES[path.extname(fp)]||'application/octet-stream', body:fs.readFileSync(fp)}); });
};
