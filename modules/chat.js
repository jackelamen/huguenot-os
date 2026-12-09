/* Huguenot OS · Channels: team chat by topic.
   Collections:
     chat_channels  { name, topic, order, private, members[] (private only), createdBy }
     chat_messages  { channelId, author, text (markdown), at, edited, parentId (thread reply), files[], deleted }
     chat_reactions { msgId, channelId, by, emoji, at }
   Message text is stored as plain markdown so search, Ask the OS and notifications read it as text:
     **bold**  _italic_  ++underline++  ~~strike~~  `code`  ```code block```  > quote  - list  1. list  ### heading  [text](https://…)
   It is shown through render(), which escapes everything first and only adds known tags (no raw HTML ever).
   Private channels are invite only: the database hides them and their messages from non-members
   (supabase/migrations/2026-12-09-private-channels.sql). Files go to Supabase Storage under chat/<channelId>/.
   window.HHOS_CHAT: render, plain, toMd, visible. */
(function () {
  'use strict';
  const H = window.HHOS;
  const tr = (en, ko) => H.ui.tr(en, ko);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LAST = 'hhos._chatseen';
  const FMT_KEY = 'hhos._chatfmt';
  const RECENT_KEY = 'hhos._emoji';
  const seen = () => { try { return JSON.parse(localStorage.getItem(LAST) || '{}'); } catch { return {}; } };
  const markSeen = (id) => { try { const s = seen(); s[id] = new Date().toISOString(); localStorage.setItem(LAST, JSON.stringify(s)); } catch {} };

  // ================================================================ markdown
  function inline(src, o) {
    const keep = [];
    const hold = (h) => '\u0000' + (keep.push(h) - 1) + '\u0000';
    let h = esc(src);
    h = h.replace(/`([^`\n]+)`/g, (_, c) => hold('<code>' + c + '</code>'));
    h = h.replace(/\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/g, (_, t, u) => hold('<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + t + '</a>'));
    h = h.replace(/(^|[\s(>])(https?:\/\/[^\s<]*[^\s<.,;:!?)'"&])/g, (_, a, u) => a + hold('<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + u + '</a>'));
    h = h.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<b>$1</b>')
      .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<s>$1</s>')
      .replace(/\+\+(?=\S)([\s\S]*?\S)\+\+/g, '<u>$1</u>')
      .replace(/(^|[^\w*])\*(?=[^\s*])([^*\n]*?[^\s*])?\*(?![\w*])/g, (m, a, b) => (b === undefined ? m : a + '<i>' + b + '</i>'))
      .replace(/(^|[^\w])_(?=\S)([^_\n]*?\S)?_(?!\w)/g, (m, a, b) => (b === undefined ? m : a + '<i>' + b + '</i>'));
    if (o && o.mentions) h = H.ui.mentionHtml(h);
    return h.replace(/\u0000(\d+)\u0000/g, (_, i) => keep[+i]);
  }
  const LI_UL = /^\s*[-*•]\s+/, LI_OL = /^\s*(\d+)[.)]\s+/;
  /** Markdown to safe HTML. o.mentions highlights @names; o.editor makes empty blocks editable. */
  function render(src, o) {
    o = o || {};
    const L = String(src || '').replace(/\r/g, '').split('\n');
    const empty = o.editor ? '<br>' : '';
    let out = '', i = 0, m;
    while (i < L.length) {
      const l = L[i];
      if (/^```/.test(l)) {
        const first = l.slice(3); const buf = [];
        if (/```\s*$/.test(first) && first.replace(/```\s*$/, '').trim()) { buf.push(first.replace(/```\s*$/, '')); i++; }
        else { if (first.trim()) buf.push(first); i++; while (i < L.length && !/^```/.test(L[i])) buf.push(L[i++]); i++; }
        out += '<pre>' + esc(buf.join('\n')) + (buf.join('') ? '' : empty) + '</pre>'; continue;
      }
      if (/^>\s?/.test(l)) { const buf = []; while (i < L.length && /^>\s?/.test(L[i])) buf.push(L[i++].replace(/^>\s?/, '')); out += '<blockquote>' + render(buf.join('\n'), o) + '</blockquote>'; continue; }
      if (LI_UL.test(l)) { let li = ''; while (i < L.length && LI_UL.test(L[i])) li += '<li>' + (inline(L[i++].replace(LI_UL, ''), o) || empty) + '</li>'; out += '<ul>' + li + '</ul>'; continue; }
      if ((m = l.match(LI_OL))) { const st = +m[1]; let li = ''; while (i < L.length && LI_OL.test(L[i])) li += '<li>' + (inline(L[i++].replace(LI_OL, ''), o) || empty) + '</li>'; out += '<ol' + (st > 1 ? ' start="' + st + '"' : '') + '>' + li + '</ol>'; continue; }
      if ((m = l.match(/^#{1,3}\s+(.*)/))) { out += '<h4>' + inline(m[1], o) + '</h4>'; i++; continue; }
      out += '<div>' + (l.trim() ? inline(l, o) : '<br>') + '</div>'; i++;
    }
    return out;
  }
  /** Markdown to plain text, for notifications, task titles and previews. */
  function plain(src) {
    return String(src || '').replace(/```/g, '').replace(/^>\s?/gm, '').replace(/^#{1,3}\s+/gm, '')
      .replace(/\[([^\]\n]+)\]\((?:https?:\/\/|mailto:)[^\s)]+\)/g, '$1')
      .replace(/\*\*|~~|\+\+|`/g, '').replace(/(^|[^\w])[*_](\S(?:[^*_\n]*?\S)?)[*_](?!\w)/g, '$1$2').trim();
  }

  // The editor is a contenteditable box; toMd() turns what the browser made into the markdown above.
  const BLOCK = /^(DIV|P|UL|OL|LI|BLOCKQUOTE|PRE|H1|H2|H3|H4|H5|H6)$/;
  function wrapM(mk, s) {
    return s.split('\n').map((x) => { const core = x.trim(); if (!core) return x; return x.match(/^\s*/)[0] + mk + core + mk + x.match(/\s*$/)[0]; }).join('\n');
  }
  function inl(n) {
    if (n.nodeType === 3) return n.nodeValue.replace(/ /g, ' ').replace(/​/g, '');
    if (n.nodeType !== 1) return '';
    const t = n.tagName;
    const kids = () => Array.from(n.childNodes).map(inl).join('');
    if (t === 'BR') return '\n';
    if (BLOCK.test(t)) { const sub = []; walk(n, sub); return '\n' + sub.join('\n') + '\n'; }
    if (t === 'CODE') return '`' + n.textContent.replace(/`/g, "'").replace(/ /g, ' ') + '`';
    if (t === 'A') {
      const href = n.getAttribute('href') || ''; const tx = kids().trim();
      return /^(https?:|mailto:)/i.test(href) && tx && tx !== href ? '[' + tx.replace(/[[\]]/g, '') + '](' + href + ')' : tx || href;
    }
    if (t === 'IMG') return '';
    let s = kids();
    const st = n.style || {}; const deco = (st.textDecorationLine || st.textDecoration || '');
    if (t === 'B' || t === 'STRONG' || /^(bold|[6-9]00)$/.test(st.fontWeight || '')) s = wrapM('**', s);
    if (t === 'I' || t === 'EM' || st.fontStyle === 'italic') s = wrapM('_', s);
    if (t === 'U' || t === 'INS' || /underline/.test(deco)) s = wrapM('++', s);
    if (t === 'S' || t === 'STRIKE' || t === 'DEL' || /line-through/.test(deco)) s = wrapM('~~', s);
    return s;
  }
  function walk(n, lines) {
    let buf = null;
    const flush = () => { if (buf === null) return; buf.replace(/\n$/, '').split('\n').forEach((x) => lines.push(x)); buf = null; };
    Array.from(n.childNodes).forEach((c) => {
      if (!(c.nodeType === 1 && BLOCK.test(c.tagName))) { buf = (buf || '') + inl(c); return; }
      flush();
      const t = c.tagName;
      if (t === 'UL' || t === 'OL') {
        let k = +(c.getAttribute('start') || 1);
        Array.from(c.children).forEach((li) => {
          const sub = []; if (li.tagName === 'LI') walk(li, sub); else walk({ childNodes: [li] }, sub);
          if (li.tagName !== 'LI') { sub.forEach((x) => lines.push(x)); return; }
          lines.push((t === 'OL' ? (k++) + '. ' : '- ') + (sub.shift() || ''));
          sub.forEach((x) => lines.push(x));
        });
      } else if (t === 'BLOCKQUOTE') { const sub = []; walk(c, sub); sub.forEach((x) => lines.push('> ' + x)); }
      else if (t === 'PRE') { lines.push('```'); String(c.innerText || c.textContent || '').replace(/ /g, ' ').replace(/\n$/, '').split('\n').forEach((x) => lines.push(x)); lines.push('```'); }
      else if (/^H\d$/.test(t)) lines.push('### ' + Array.from(c.childNodes).map(inl).join('').replace(/\n/g, ' ').trim());
      else if (c.childNodes.length === 1 && c.firstChild.nodeName === 'BR') lines.push('');
      else walk(c, lines);
    });
    flush();
  }
  function toMd(root) {
    const lines = []; walk(root, lines);
    while (lines.length && !lines[0].trim()) lines.shift();
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    return lines.map((l) => l.replace(/\s+$/, '')).join('\n');
  }

  // ================================================================ emoji
  // emoji, English words, Korean words (for search)
  const EMOJI = [
    ['👍', 'thumbs up yes ok like', '좋아요 최고'], ['👏', 'clap applause well done', '박수 수고'], ['🙏', 'thanks please pray', '감사 부탁'], ['✅', 'done check yes', '완료 확인'],
    ['👀', 'eyes looking seen', '확인중 봄'], ['🎉', 'party celebrate tada', '축하'], ['🔥', 'fire hot great', '불 대박'], ['❤️', 'heart love', '하트 사랑'],
    ['😀', 'smile happy grin', '웃음 행복'], ['😂', 'laugh tears joy', '웃김 폭소'], ['😊', 'blush smile', '미소'], ['🙂', 'slight smile', '미소'],
    ['😉', 'wink', '윙크'], ['😍', 'love eyes', '반함'], ['🤔', 'thinking hmm', '생각 고민'], ['😅', 'sweat relief', '안도 땀'],
    ['😮', 'wow surprised', '놀람'], ['😢', 'sad cry', '슬픔'], ['😭', 'sob crying', '울음'], ['😡', 'angry', '화남'],
    ['😴', 'sleep tired', '졸림 피곤'], ['🤯', 'mind blown', '충격'], ['🥳', 'party celebrate', '축하 파티'], ['😎', 'cool sunglasses', '멋짐'],
    ['🙌', 'hooray raise hands', '만세'], ['💪', 'strong muscle', '힘 화이팅'], ['🤝', 'handshake deal', '악수 계약'], ['👌', 'ok perfect', '오케이'],
    ['👎', 'thumbs down no', '싫어요 반대'], ['✋', 'hand stop wait', '잠깐 손'], ['👋', 'wave hello bye', '안녕 인사'], ['🤞', 'fingers crossed luck', '행운'],
    ['❌', 'no cross wrong', '아니오 틀림'], ['⚠️', 'warning caution', '주의 경고'], ['❓', 'question', '질문'], ['❗', 'important exclamation', '중요'],
    ['💯', 'hundred perfect', '백점 완벽'], ['⭐', 'star', '별'], ['✨', 'sparkles new', '반짝 새로운'], ['💡', 'idea bulb', '아이디어'],
    ['📌', 'pin important', '고정 핀'], ['📎', 'paperclip attach', '첨부 클립'], ['📅', 'calendar date', '달력 일정'], ['⏰', 'alarm time deadline', '알람 마감'],
    ['📈', 'chart up growth', '성장 상승'], ['📉', 'chart down', '하락'], ['💰', 'money', '돈'], ['🧾', 'receipt invoice', '영수증 송장'],
    ['📦', 'package box delivery', '택배 상자 배송'], ['🚚', 'truck delivery', '배송 트럭'], ['🏥', 'hospital clinic', '병원 클리닉'], ['💊', 'pill medicine', '약'],
    ['🩺', 'stethoscope doctor', '청진기 의사'], ['🦷', 'tooth dental', '치아 치과'], ['📞', 'phone call', '전화'], ['✉️', 'email mail', '메일'],
    ['📝', 'memo notes write', '메모 노트'], ['📄', 'document page', '문서'], ['🔗', 'link', '링크'], ['🔒', 'lock private', '자물쇠 비공개'],
    ['🚀', 'rocket launch ship', '출시 로켓'], ['🎯', 'target goal', '목표'], ['🏆', 'trophy win', '우승 트로피'], ['☕', 'coffee break', '커피 휴식'],
    ['🍀', 'luck clover', '행운'], ['☀️', 'sun morning', '해 아침'], ['🌙', 'moon night', '달 밤'], ['🇰🇷', 'korea flag', '한국'],
    ['➕', 'plus add', '추가'], ['🔄', 'repeat update refresh', '반복 업데이트'], ['⏳', 'waiting hourglass', '대기 진행중'], ['🛑', 'stop', '정지'],
  ];
  const recent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch { return []; } };
  const pushRecent = (e) => { try { localStorage.setItem(RECENT_KEY, JSON.stringify([e].concat(recent().filter((x) => x !== e)).slice(0, 8))); } catch {} };

  let pop = null;
  function closePop() { if (pop) { pop.remove(); document.removeEventListener('mousedown', popOutside, true); document.removeEventListener('keydown', popKey, true); pop = null; } }
  function popOutside(ev) { if (pop && !pop.contains(ev.target) && !(pop._anchor && pop._anchor.contains(ev.target))) closePop(); }
  function popKey(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); ev.preventDefault(); const a = pop && pop._anchor; closePop(); if (a && a.focus) a.focus(); } }
  function openPop(anchor, cls, html) {
    const again = pop && pop._anchor === anchor; closePop(); if (again) return null;
    pop = document.createElement('div'); pop.className = 'ch-pop ' + cls; pop._anchor = anchor; pop.innerHTML = html;
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect(); const w = pop.offsetWidth, h = pop.offsetHeight;
    pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + 'px';
    pop.style.top = (r.top - h - 8 > 8 ? r.top - h - 8 : Math.min(window.innerHeight - h - 8, r.bottom + 8)) + 'px';
    setTimeout(() => { document.addEventListener('mousedown', popOutside, true); document.addEventListener('keydown', popKey, true); });
    return pop;
  }
  /** Emoji picker next to anchor; onPick(emoji). */
  function emojiPicker(anchor, onPick) {
    const p = openPop(anchor, 'ch-emo', `<input type="search" placeholder="${esc(tr('Search emoji', '이모지 검색'))}" aria-label="${esc(tr('Search emoji', '이모지 검색'))}"><div class="eg" role="listbox"></div>`);
    if (!p) return;
    const grid = p.querySelector('.eg'), q = p.querySelector('input');
    const draw = () => {
      const s = q.value.trim().toLowerCase();
      const list = s ? EMOJI.filter((x) => (x[1] + ' ' + x[2]).toLowerCase().includes(s)) : EMOJI;
      const rec = s ? [] : recent();
      grid.innerHTML = (rec.length ? `<div class="el">${esc(tr('Recent', '최근'))}</div>` + rec.map((e) => `<button type="button" data-e="${e}">${e}</button>`).join('') + `<div class="el">${esc(tr('All', '전체'))}</div>` : '')
        + (list.map((x) => `<button type="button" data-e="${x[0]}" title="${esc(x[1].split(' ')[0])}">${x[0]}</button>`).join('') || `<div class="el">${esc(tr('No match', '결과 없음'))}</div>`);
    };
    draw();
    q.addEventListener('input', draw);
    q.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); const b = grid.querySelector('[data-e]'); if (b) b.click(); } });
    grid.addEventListener('click', (ev) => { const b = ev.target.closest('[data-e]'); if (!b) return; pushRecent(b.dataset.e); closePop(); onPick(b.dataset.e); });
    if (!matchMedia('(hover: none)').matches) q.focus();
  }

  // ================================================================ icons (24px grid, stroke)
  const SVG = {
    bold: '<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>',
    italic: '<path d="M14 5h-4M14 19h-4M14 5l-4 14"/>',
    underline: '<path d="M7 4v7a5 5 0 0 0 10 0V4M6 20h12"/>',
    strike: '<path d="M5 12h14M16 6.5A4 4 0 0 0 12 5c-2.5 0-4 1.3-4 3 0 1.4 1 2.3 3 3M8 17.5a4.5 4.5 0 0 0 4 1.5c2.5 0 4.2-1.3 4.2-3.2 0-.7-.2-1.3-.6-1.8"/>',
    heading: '<path d="M6 5v14M18 5v14M6 12h12"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    ol: '<path d="M10 6h10M10 12h10M10 18h10M4 5l1.5-1V9M3.5 15.5a1.3 1.3 0 0 1 2.4.6c0 .9-2.4 1.9-2.4 2.9h2.6"/>',
    ul: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
    quote: '<path d="M5 5v14M10 7h9M10 12h9M10 17h6"/>',
    code: '<path d="M9 8l-4 4 4 4M15 8l4 4-4 4"/>',
    codeblock: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M10 10l-2 2 2 2M14 10l2 2-2 2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14a4 4 0 0 0 7 0"/><circle cx="9.2" cy="10" r=".6" fill="currentColor"/><circle cx="14.8" cy="10" r=".6" fill="currentColor"/>',
    at: '<circle cx="12" cy="12" r="3.5"/><path d="M15.5 12v1.5a2.5 2.5 0 0 0 5 0V12a8.5 8.5 0 1 0-3.3 6.7"/>',
    aa: '<path d="M3 18l4.5-12L12 18M4.6 14h5.8M15 12.5c.6-1 1.6-1.5 2.8-1.5 1.7 0 2.7 1 2.7 2.7V18M20.5 15.2c-3.6-.4-5.8.3-5.8 1.6 0 .9.8 1.4 1.9 1.4 2.1 0 3.9-1.5 3.9-3"/>',
    send: '<path d="M12 19V6M6 11.5L12 5.5l6 6"/>',
    reply: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4h0A2.5 2.5 0 0 1 4 13.5z"/>',
    task: '<path d="M9 11l2.5 2.5L16 9"/><rect x="4" y="4" width="16" height="16" rx="3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    trash: '<path d="M5 7h14M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    hash: '<path d="M5 9h15M4 15h15M10 3 8 21M16 3l-2 18"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>',
    back: '<path d="M15 6l-6 6 6 6"/>',
  };
  const ico = (n, s) => `<svg width="${s || 18}" height="${s || 18}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG[n]}</svg>`;

  // ================================================================ styles
  function css() {
    if (document.getElementById('chat-css')) return;
    const s = document.createElement('style'); s.id = 'chat-css';
    s.textContent = `
.chat{position:relative;display:grid;grid-template-columns:232px minmax(0,1fr);height:calc(100vh - 150px);min-height:480px;background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);overflow:hidden;box-shadow:var(--lift,none)}
.chat.th-on{grid-template-columns:232px minmax(0,1fr) minmax(320px,380px)}
.chans{border-right:1px solid var(--line);background:var(--panel2);overflow-y:auto;padding:10px 8px}
.chans .grp{display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:600;color:var(--muted);padding:10px 10px 4px}
.chans .grp:first-child{padding-top:2px}
.chans a{display:flex;gap:8px;align-items:center;padding:6px 10px;border-radius:8px;text-decoration:none;color:var(--ink);min-height:34px}
.chans a svg{flex:none;color:var(--muted)}
.chans a span.nm{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.chans a:hover{background:var(--panel)}
.chans a.on{background:var(--accent-soft);color:var(--accent);font-weight:600}
.chans a.on svg{color:var(--accent)}
.chans a.unread{font-weight:700}
.chans a .n{margin-left:auto;background:var(--brass);color:#fff;border-radius:9px;font-size:11px;font-weight:700;padding:0 6px;line-height:18px}
.room{display:flex;flex-direction:column;min-height:0;min-width:0;position:relative}
.room-h{padding:12px 18px;border-bottom:1px solid var(--line);display:flex;gap:10px;align-items:center;min-height:56px}
.room-h h2{font-size:16.5px;display:flex;align-items:center;gap:6px;white-space:nowrap;margin:0}
.room-h h2 svg{color:var(--muted)}
.room-h .tp{flex:1;min-width:0;color:var(--muted);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.room-h .mem{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);background:var(--panel);border-radius:999px;padding:3px 10px 3px 4px;font:inherit;font-size:12.5px;color:var(--ink);cursor:pointer}
.room-h .mem:hover{border-color:var(--line-2)}
.msgs{flex:1;overflow-y:auto;padding:10px 12px 14px}
.msg{display:grid;grid-template-columns:36px minmax(0,1fr);gap:10px;padding:6px 8px;border-radius:10px;position:relative}
.msg:hover,.msg.tools-on{background:var(--panel2)}
.msg>.avatar{width:36px;height:36px;font-size:14px;border-radius:10px;margin-top:2px}
.msg .gut{width:36px;text-align:right;font-size:10.5px;color:var(--muted);padding-top:3px;opacity:0;font-variant-numeric:tabular-nums}
.msg.cont:hover .gut{opacity:1}
.msg.cont{padding-top:1px;padding-bottom:1px}
.msg .who{font-weight:650;font-size:14px;line-height:1.3}
.msg .when{color:var(--muted);font-size:12px;margin-left:6px;font-weight:400}
.msg .del{color:var(--muted);font-style:italic}
.msg.flash{background:var(--sky-soft);transition:background 1s}
.md{overflow-wrap:anywhere;line-height:1.55}
.md>div{min-height:1.55em}
.md p{margin:0}
.md ul,.md ol{margin:2px 0;padding-left:22px}
.md li{margin:1px 0}
.md blockquote{margin:4px 0;padding:0 0 0 12px;border-left:3px solid var(--line-2);color:var(--muted)}
.md code{font:12.5px/1.4 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;background:var(--panel2);border:1px solid var(--line);border-radius:5px;padding:1px 4px;color:#b4361f}
.md pre{font:12.5px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:8px 10px;margin:4px 0;white-space:pre-wrap;overflow-wrap:anywhere}
.md h4{font-size:15px;font-weight:700;margin:4px 0 2px}
.md a{color:var(--accent);text-decoration:underline;text-underline-offset:2px}
.md .edtag{color:var(--muted);font-size:11.5px}
.mtools{position:absolute;right:10px;top:-14px;display:none;background:var(--panel);border:1px solid var(--line);border-radius:10px;box-shadow:0 4px 14px rgba(20,24,40,.12);padding:2px;z-index:3}
.msg:hover .mtools,.msg.tools-on .mtools,.mtools:focus-within{display:flex}
.mtools button{all:unset;cursor:pointer;width:32px;height:30px;display:grid;place-items:center;border-radius:8px;color:var(--muted)}
.mtools button:hover,.mtools button:focus-visible{background:var(--panel2);color:var(--ink)}
.mtools button:focus-visible{outline:2px solid var(--accent)}
.mtools button.danger:hover{color:#b42318}
.mtools button.armed{background:#fdecea;color:#b42318;width:auto;padding:0 8px;font-size:12px;font-weight:600}
.rxs{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}
.rx{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 8px;border-radius:12px;border:1px solid var(--line);background:var(--panel);font-size:13px}
.rx b{font-size:12px;font-weight:600;color:var(--muted);font-variant-numeric:tabular-nums}
.rx:hover{border-color:var(--line-2)}
.rx.mine{background:var(--accent-soft);border-color:color-mix(in srgb,var(--accent) 45%,transparent)}
.rx.mine b{color:var(--accent)}
.rx.add{color:var(--muted);padding:0 6px;opacity:0}
.msg:hover .rx.add,.rx.add:focus-visible{opacity:1}
.rx:focus-visible{outline:2px solid var(--accent)}
.th-sum{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:8px;margin-top:4px;padding:3px 8px 3px 4px;border-radius:8px;font-size:12.5px;border:1px solid transparent}
.th-sum:hover,.th-sum:focus-visible{background:var(--panel);border-color:var(--line)}
.th-sum b{color:var(--accent);font-weight:650}
.th-sum span{color:var(--muted)}
.th-sum .avs{display:inline-flex}.th-sum .avatar{width:22px;height:22px;font-size:10px}.th-sum .avatar+.avatar{margin-left:-5px}
.thread .cmp-fmt{flex-wrap:wrap}
.mfiles{display:flex;flex-wrap:wrap;align-items:flex-start;gap:8px;margin-top:6px}
.mimg{all:unset;cursor:zoom-in;display:block;border-radius:10px;overflow:hidden;border:1px solid var(--line);background:var(--panel2);max-width:min(360px,100%)}
.mimg img{display:block;max-width:100%;max-height:260px;width:auto;height:auto;object-fit:cover}
.mfile{display:grid;grid-template-columns:36px minmax(0,1fr);gap:10px;align-items:center;padding:8px 12px 8px 8px;border:1px solid var(--line);border-radius:10px;min-width:220px;max-width:340px;background:var(--panel);text-decoration:none;color:var(--ink)}
.mfile:hover{border-color:var(--line-2)}
.mfile .bx{width:36px;height:36px;border-radius:8px;background:var(--accent-soft);color:var(--accent);display:grid;place-items:center;font-size:10px;font-weight:700;letter-spacing:.04em;text-transform:uppercase}
.mfile b{display:block;font-weight:550;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mfile small{color:var(--muted);font-size:12px}
.day{display:flex;align-items:center;gap:12px;color:var(--muted);font-size:12px;font-weight:600;margin:14px 8px 6px}
.day:before,.day:after{content:"";flex:1;height:1px;background:var(--line)}
.room-cmp{padding:4px 14px 14px}
body.has-ask-fab .room>.room-cmp,body.has-ask-fab .thread>.room-cmp{padding-right:80px}
body.has-ask-fab .chat.th-on .room>.room-cmp{padding-right:14px}
.cmp{border:1px solid var(--line-2);border-radius:12px;background:var(--panel);transition:border-color .12s,box-shadow .12s}
.cmp:focus-within{border-color:color-mix(in srgb,var(--accent) 55%,var(--line-2));box-shadow:0 0 0 3px var(--accent-soft)}
.cmp.over{border-color:var(--accent);border-style:dashed;background:var(--accent-soft)}
.cmp-fmt{display:flex;align-items:center;gap:2px;padding:4px 6px;border-bottom:1px solid var(--line);overflow-x:auto;scrollbar-width:none}
.cmp-fmt[hidden],.cmp-files[hidden]{display:none}
.cmp-fmt .sep,.cmp-bar .sep{width:1px;height:18px;background:var(--line);margin:0 4px;flex:none}
.cb{all:unset;cursor:pointer;flex:none;width:32px;height:32px;display:grid;place-items:center;border-radius:8px;color:var(--muted)}
.cb:hover{background:var(--panel2);color:var(--ink)}
.cb:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.cb.on,.cb[aria-pressed=true]{background:var(--accent-soft);color:var(--accent)}
.cb.round{border-radius:50%;background:var(--panel2);color:var(--ink)}
.cb.round:hover{background:var(--line)}
.cmp-ed{padding:10px 14px 4px;min-height:24px;max-height:min(40vh,320px);overflow-y:auto;outline:none;overflow-wrap:anywhere;line-height:1.55}
.cmp-ed[data-empty]:before{content:attr(data-ph);color:var(--muted);position:absolute;pointer-events:none}
.cmp-ed>div{min-height:1.55em}
.cmp-bar{display:flex;align-items:center;gap:2px;padding:4px 6px 6px}
.cmp-bar .sp{flex:1}
.cmp-hint{font-size:11.5px;color:var(--muted);margin-right:8px;white-space:nowrap}
.cmp-send{all:unset;cursor:pointer;flex:none;width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:var(--accent);color:#fff;transition:background .12s,opacity .12s}
.cmp-send:hover{filter:brightness(1.08)}
.cmp-send:focus-visible{outline:3px solid var(--accent-soft)}
.cmp-send[disabled]{background:var(--panel2);color:var(--muted);cursor:default;filter:none}
.cmp-send .tf-busy{border-color:rgba(255,255,255,.4);border-top-color:#fff}
.cmp-save{display:flex;gap:6px}
.cmp-files{display:flex;flex-wrap:wrap;gap:8px;padding:10px 12px 0}
.pf{position:relative;display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:10px;padding:4px 30px 4px 4px;max-width:240px;background:var(--panel)}
.pf img,.pf .bx{width:40px;height:40px;border-radius:7px;object-fit:cover;flex:none}
.pf .bx{background:var(--accent-soft);color:var(--accent);display:grid;place-items:center;font-size:10px;font-weight:700;text-transform:uppercase}
.pf span{font-size:12.5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pf span small{display:block;color:var(--muted);font-size:11.5px}
.pf .x{all:unset;cursor:pointer;position:absolute;top:4px;right:4px;width:22px;height:22px;border-radius:6px;display:grid;place-items:center;color:var(--muted)}
.pf .x:hover{background:var(--panel2);color:var(--ink)}
.cmp.compact .cmp-ed{max-height:200px}
.thread .cmp-hint{display:none}
.ch-pop{position:fixed;z-index:210;background:var(--panel);border:1px solid var(--line);border-radius:12px;box-shadow:0 14px 40px rgba(20,24,40,.2);padding:8px}
.ch-emo{width:296px}
.ch-emo input{width:100%;margin-bottom:6px}
.ch-emo .eg{display:grid;grid-template-columns:repeat(8,1fr);gap:2px;max-height:228px;overflow-y:auto}
.ch-emo .eg button{all:unset;cursor:pointer;height:32px;display:grid;place-items:center;font-size:19px;border-radius:7px}
.ch-emo .eg button:hover,.ch-emo .eg button:focus-visible{background:var(--panel2)}
.ch-emo .el{grid-column:1/-1;font-size:11.5px;color:var(--muted);font-weight:600;padding:4px 2px 2px}
.ch-link{width:300px;display:flex;flex-direction:column;gap:8px}
.ch-link label{font-size:12px;color:var(--muted);font-weight:600}
.ch-link .r{display:flex;justify-content:flex-end;gap:6px}
.thread{display:flex;flex-direction:column;min-height:0;border-left:1px solid var(--line);background:var(--panel)}
.thread[hidden]{display:none}
.thread .th-h{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--line);min-height:56px}
.thread .th-h b{font-size:15px}
.thread .th-h span{color:var(--muted);font-size:13px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.thread .msgs{padding-top:12px}
.thread .th-n{display:flex;align-items:center;gap:10px;color:var(--muted);font-size:12px;margin:8px 8px}
.thread .th-n:after{content:"";flex:1;height:1px;background:var(--line)}
.vis{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.vis label{display:flex;gap:10px;align-items:flex-start;border:1px solid var(--line);border-radius:10px;padding:10px 12px;cursor:pointer;font-weight:400}
.vis label:has(input:checked){border-color:var(--accent);background:var(--accent-soft)}
.vis input{margin-top:3px}
.vis b{display:flex;align-items:center;gap:6px;font-weight:600}
.vis small{display:block;color:var(--muted);font-size:12.5px;line-height:1.4;margin-top:2px}
.pp{display:flex;flex-wrap:wrap;gap:6px}
.pp label{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:999px;padding:4px 12px 4px 4px;cursor:pointer;font-weight:500;font-size:13px}
.pp label:has(input:checked){border-color:var(--accent);background:var(--accent-soft)}
.pp input{position:absolute;opacity:0;pointer-events:none}
.pp label:has(input:focus-visible){outline:2px solid var(--accent)}
.pp label:has(input:disabled){opacity:.75;cursor:default}
.memlist{display:flex;flex-direction:column;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.memlist>div{display:flex;align-items:center;gap:10px;padding:8px 10px;min-height:48px}
.memlist>div+div{border-top:1px solid var(--line)}
.memlist .nm{flex:1;min-width:0}
.memlist .nm small{color:var(--muted);display:block;font-size:12px}
@media(max-width:1180px){.chat.th-on{grid-template-columns:232px minmax(0,1fr)}.thread{position:absolute;top:0;right:0;bottom:0;width:min(420px,100%);z-index:5;box-shadow:-12px 0 32px rgba(20,24,40,.14)}
  body.has-ask-fab .chat.th-on .room>.room-cmp{padding-right:80px}}
@media(max-width:800px){.chat,.chat.th-on{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);height:calc(100vh - 128px);height:calc(100dvh - 128px)}
  .chans{display:flex;overflow-x:auto;border-right:0;border-bottom:1px solid var(--line);padding:6px;gap:2px;scrollbar-width:none}.chans a{white-space:nowrap;flex:none}.chans .grp{display:none}
  .room-h{padding:10px 12px}.room-h .tp{display:none}.msgs{padding:8px 4px 10px}.room-cmp{padding:4px 8px 8px}
  body.has-ask-fab .room>.room-cmp,body.has-ask-fab .chat.th-on .room>.room-cmp,body.has-ask-fab .thread>.room-cmp{padding-right:72px}
  .thread{width:100%}.cmp-hint{display:none}.vis{grid-template-columns:1fr}
  .mtools{top:-12px;right:4px}.msg>.avatar{width:32px;height:32px}.msg{grid-template-columns:32px minmax(0,1fr)}.msg .gut{width:32px}}
@media(hover:none){.rx.add{opacity:1}}
`;
    document.head.appendChild(s);
  }

  // ================================================================ composer
  /** A rich message box. o: { placeholder, initial (markdown), files (bool), onSend(md, files) (may return a promise),
      onCancel, saveLabel, label }. Returns { el, focus, clear, addFiles }. */
  function Composer(o) {
    const ui = H.ui;
    const el = document.createElement('div'); el.className = 'cmp' + (o.compact ? ' compact' : '');
    // The formatting bar starts open on computers and closed on phones; Aa remembers the choice.
    const fmtOn = () => { const v = localStorage.getItem(FMT_KEY); return v ? v === '1' : !matchMedia('(max-width: 800px)').matches; };
    const B = (act, icon, label, extra) => `<button type="button" class="cb" data-act="${act}" title="${esc(label)}" aria-label="${esc(label)}"${extra || ''}>${ico(icon)}</button>`;
    const mac = /Mac|iPhone|iPad/.test(navigator.platform || '');
    const k = (x) => (mac ? '⌘' : 'Ctrl+') + x;
    el.innerHTML = `
      <div class="cmp-fmt" role="toolbar" aria-label="${esc(tr('Formatting', '서식'))}"${fmtOn() ? '' : ' hidden'}>
        ${B('bold', 'bold', tr('Bold', '굵게') + ' (' + k('B') + ')', ' aria-pressed="false"')}${B('italic', 'italic', tr('Italic', '기울임') + ' (' + k('I') + ')', ' aria-pressed="false"')}${B('underline', 'underline', tr('Underline', '밑줄') + ' (' + k('U') + ')', ' aria-pressed="false"')}${B('strike', 'strike', tr('Strikethrough', '취소선'), ' aria-pressed="false"')}
        <span class="sep"></span>${B('heading', 'heading', tr('Heading', '제목'), ' aria-pressed="false"')}${B('link', 'link', tr('Link', '링크') + ' (' + k('K') + ')')}
        <span class="sep"></span>${B('ol', 'ol', tr('Numbered list', '번호 목록'), ' aria-pressed="false"')}${B('ul', 'ul', tr('Bulleted list', '글머리 기호 목록'), ' aria-pressed="false"')}
        <span class="sep"></span>${B('quote', 'quote', tr('Quote', '인용'), ' aria-pressed="false"')}${B('code', 'code', tr('Code', '코드'), ' aria-pressed="false"')}${B('pre', 'codeblock', tr('Code block', '코드 블록'), ' aria-pressed="false"')}
      </div>
      <div class="cmp-files" hidden></div>
      <div class="cmp-ed" contenteditable="true" role="textbox" aria-multiline="true" spellcheck="true" aria-label="${esc(o.label || o.placeholder || tr('Message', '메시지'))}" data-ph="${esc(o.placeholder || '')}" data-empty></div>
      <div class="cmp-bar">
        ${o.files ? `<button type="button" class="cb round" data-act="file" title="${esc(tr('Attach files', '파일 첨부'))}" aria-label="${esc(tr('Attach files', '파일 첨부'))}">${ico('plus')}</button>` : ''}
        ${B('emoji', 'smile', tr('Emoji', '이모지'))}${B('at', 'at', tr('Mention someone', '멘션'))}
        <span class="sep"></span>${B('aa', 'aa', tr('Show formatting', '서식 표시'), ' aria-pressed="' + fmtOn() + '"')}
        <span class="sp"></span>
        ${o.onCancel ? `<span class="cmp-hint">${esc(tr('Esc to cancel', 'Esc 취소'))}</span><span class="cmp-save"><button type="button" class="btn sm" data-act="cancel">${esc(tr('Cancel', '취소'))}</button><button type="button" class="btn sm primary" data-act="send">${esc(o.saveLabel || tr('Save', '저장'))}</button></span>`
          : `<span class="cmp-hint">${esc(tr('Shift + Enter for a new line', 'Shift + Enter 줄바꿈'))}</span><button type="button" class="cmp-send" data-act="send" aria-label="${esc(tr('Send', '보내기'))}" title="${esc(tr('Send', '보내기'))}" disabled>${ico('send', 18)}</button>`}
      </div>
      ${o.files ? '<input type="file" multiple hidden>' : ''}`;
    const ed = el.querySelector('.cmp-ed'), fmt = el.querySelector('.cmp-fmt'), fbox = el.querySelector('.cmp-files');
    const sendBtn = el.querySelector('[data-act=send]'), input = el.querySelector('input[type=file]');
    let pending = [], busy = false, saved = null;
    if (o.initial) ed.innerHTML = render(o.initial, { editor: true });

    const isEmpty = () => !ed.textContent.replace(/[\s ​]/g, '');
    function refresh() {
      if (isEmpty() && !ed.querySelector('li,pre,blockquote')) ed.setAttribute('data-empty', ''); else ed.removeAttribute('data-empty');
      if (sendBtn && sendBtn.classList.contains('cmp-send')) sendBtn.disabled = busy || (isEmpty() && !pending.length);
    }
    const within = (node) => node && ed.contains(node.nodeType === 1 ? node : node.parentNode);
    const sel = () => window.getSelection();
    function saveSel() { const s = sel(); if (s.rangeCount && within(s.anchorNode)) saved = s.getRangeAt(0).cloneRange(); }
    function restore() {
      const cs = sel();
      if (document.activeElement === ed && cs.rangeCount && within(cs.anchorNode)) return; // already where the person is typing
      ed.focus();
      if (saved) { const s = sel(); s.removeAllRanges(); s.addRange(saved); }
      else { const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); const s = sel(); s.removeAllRanges(); s.addRange(r); }
    }
    const closest = (tag) => { const s = sel(); if (!s.rangeCount || !within(s.anchorNode)) return null; let n = s.anchorNode; n = n.nodeType === 1 ? n : n.parentNode; const c = n.closest(tag); return c && ed.contains(c) ? c : null; };
    const cmd = (c, v) => { document.execCommand(c, false, v == null ? null : v); };

    // ---- formatting
    function toggleBlock(tag) {
      const cur = closest(tag);
      cmd('formatBlock', cur ? 'div' : tag);
    }
    function inlineCode() {
      const s = sel(); if (!s.rangeCount) return;
      const c = closest('code');
      if (c) { const t = document.createTextNode(c.textContent); c.replaceWith(t); const r = document.createRange(); r.setStartAfter(t); r.collapse(true); s.removeAllRanges(); s.addRange(r); return; }
      const r = s.getRangeAt(0); const txt = r.toString();
      const code = document.createElement('code'); code.textContent = txt || '​';
      r.deleteContents(); r.insertNode(code);
      const nr = document.createRange();
      if (txt) { nr.setStartAfter(code); const sp = document.createTextNode(' '); nr.insertNode(sp); nr.setStartAfter(sp); }
      else { nr.setStart(code.firstChild, 1); }
      nr.collapse(true); s.removeAllRanges(); s.addRange(nr);
    }
    function linkPop(anchor) {
      saveSel();
      const s = sel(); const hasText = saved && !saved.collapsed;
      const cur = closest('a');
      const p = openPop(anchor, 'ch-link', `${hasText || cur ? '' : `<label for="chl-t">${esc(tr('Text', '텍스트'))}</label><input id="chl-t" placeholder="${esc(tr('Optional', '선택'))}">`}
        <label for="chl-u">${esc(tr('Link', '링크'))}</label><input id="chl-u" type="url" placeholder="https://" value="${esc(cur ? cur.getAttribute('href') : '')}">
        <div class="r">${cur ? `<button type="button" class="btn sm" data-un>${esc(tr('Remove link', '링크 제거'))}</button>` : ''}<button type="button" class="btn sm primary" data-ok>${esc(tr('Save', '저장'))}</button></div>`);
      if (!p) return;
      const u = p.querySelector('#chl-u'), t = p.querySelector('#chl-t');
      const ok = () => {
        let url = u.value.trim(); if (!url) return;
        if (!/^(https?:|mailto:)/i.test(url)) url = (/^[^\s@]+@[^\s@]+$/.test(url) ? 'mailto:' : 'https://') + url;
        closePop(); restore();
        if (cur) { cur.setAttribute('href', url); }
        else if (hasText) cmd('createLink', url);
        else { const a = document.createElement('a'); a.href = url; a.textContent = (t && t.value.trim()) || url; const r = sel().getRangeAt(0); r.insertNode(a); const nr = document.createRange(); nr.setStartAfter(a); nr.collapse(true); sel().removeAllRanges(); sel().addRange(nr); cmd('insertText', ' '); }
        ed.querySelectorAll('a').forEach((a) => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
        refresh();
      };
      p.querySelector('[data-ok]').onclick = ok;
      [u, t].forEach((x) => x && x.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); ok(); } }));
      const un = p.querySelector('[data-un]'); if (un) un.onclick = () => { closePop(); restore(); const tn = document.createTextNode(cur.textContent); cur.replaceWith(tn); refresh(); };
      (t || u).focus();
    }
    function act(a, btn) {
      if (a === 'aa') { const on = fmt.hidden; fmt.hidden = !on; btn.setAttribute('aria-pressed', String(on)); try { localStorage.setItem(FMT_KEY, on ? '1' : '0'); } catch {} ed.focus(); return; }
      if (a === 'file') { input.click(); return; }
      if (a === 'send') { send(); return; }
      if (a === 'cancel') { o.onCancel(); return; }
      if (a === 'emoji') { saveSel(); emojiPicker(btn, (e) => { restore(); cmd('insertText', e); refresh(); }); return; }
      if (a === 'link') { linkPop(btn); return; }
      restore();
      if (a === 'at') { const s = sel(); const r = s.getRangeAt(0); const before = r.startContainer.nodeType === 3 ? r.startContainer.data.slice(0, r.startOffset) : ''; cmd('insertText', (before && !/\s$/.test(before) ? ' ' : '') + '@'); mentionCheck(); return; }
      if (a === 'bold' || a === 'italic' || a === 'underline') cmd(a);
      else if (a === 'strike') cmd('strikeThrough');
      else if (a === 'ol') cmd('insertOrderedList');
      else if (a === 'ul') cmd('insertUnorderedList');
      else if (a === 'quote') toggleBlock('blockquote');
      else if (a === 'pre') toggleBlock('pre');
      else if (a === 'heading') toggleBlock('h4');
      else if (a === 'code') inlineCode();
      saveSel(); state(); refresh();
    }
    el.addEventListener('mousedown', (ev) => { if (ev.target.closest('.cb') && ev.target.closest('.cb').dataset.act !== 'file') ev.preventDefault(); });
    el.addEventListener('click', (ev) => { const b = ev.target.closest('[data-act]'); if (b && el.contains(b)) act(b.dataset.act, b); });

    function state() {
      const s = sel(); if (!s.rangeCount || !within(s.anchorNode)) return;
      const q = (c) => { try { return document.queryCommandState(c); } catch { return false; } };
      const on = { bold: q('bold'), italic: q('italic'), underline: q('underline'), strike: q('strikeThrough'), ol: !!closest('ol'), ul: !!closest('ul'), quote: !!closest('blockquote'), pre: !!closest('pre'), code: !!closest('code'), heading: !!closest('h4') };
      Object.keys(on).forEach((a) => { const b = fmt.querySelector('[data-act="' + a + '"]'); if (b) b.setAttribute('aria-pressed', String(on[a])); });
    }
    const onSel = () => { if (!el.isConnected) { document.removeEventListener('selectionchange', onSel); return; } if (document.activeElement === ed) { saveSel(); state(); } };
    document.addEventListener('selectionchange', onSel);

    // ---- typing shortcuts: "- ", "1. ", "> " and ``` start a list, quote or code block
    function shortcuts() {
      const s = sel(); if (!s.rangeCount || !s.isCollapsed) return;
      const node = s.anchorNode; if (!node || node.nodeType !== 3) return;
      const blk = node.parentNode.closest('div,p,li,pre,blockquote,h4') || ed;
      if (blk.closest('pre,li')) return;
      const text = node.data.slice(0, s.anchorOffset).replace(/ /g, ' ');
      const prev = node.previousSibling;
      if (node.parentNode !== blk || (prev && !(prev.nodeType === 1 && /^(UL|OL|DIV|P|BR|PRE|BLOCKQUOTE|H4)$/.test(prev.tagName)))) return;
      const rule = /^[-*] $/.test(text) ? 'insertUnorderedList' : /^1[.)] $/.test(text) ? 'insertOrderedList' : /^> $/.test(text) ? 'blockquote' : /^```$/.test(text) ? 'pre' : '';
      if (!rule) return;
      const r = document.createRange(); r.setStart(node, 0); r.setEnd(node, s.anchorOffset); s.removeAllRanges(); s.addRange(r); cmd('delete');
      if (rule === 'blockquote' || rule === 'pre') cmd('formatBlock', rule); else cmd(rule);
      state();
    }

    // ---- @mentions
    let mbox = null, mitems = [], msel = 0, mnode = null, mstart = 0;
    const mclose = () => { if (mbox) mbox.remove(); mbox = null; mitems = []; };
    function mentionCheck() {
      const s = sel(); if (!s.rangeCount || !s.isCollapsed) return mclose();
      const node = s.anchorNode; if (!node || node.nodeType !== 3 || node.parentNode.closest('code,pre')) return mclose();
      const upto = node.data.slice(0, s.anchorOffset).replace(/ /g, ' ');
      const m = upto.match(/(^|\s)@([^\s@]{0,20})$/); if (!m) return mclose();
      mnode = node; mstart = upto.length - m[2].length - 1;
      const q = m[2].toLowerCase();
      mitems = H.people().filter((p) => p.id !== H.me() && (!q || p.name.toLowerCase().split(' ').some((w) => w.startsWith(q)) || (p.ko || '').startsWith(m[2]))).slice(0, 6);
      msel = 0; if (!mitems.length) return mclose();
      mdraw(s.getRangeAt(0));
    }
    function mdraw(range) {
      if (!mbox) { mbox = document.createElement('div'); mbox.className = 'mpick'; mbox.setAttribute('role', 'listbox'); document.body.appendChild(mbox); }
      mbox.innerHTML = mitems.map((p, i) => '<div role="option" class="' + (i === msel ? 'on' : '') + '" data-i="' + i + '" aria-selected="' + (i === msel) + '">' + H.ui.avatar(p.id) + '<span><b>' + esc(p.name) + '</b>' + (p.ko ? ' <span class="muted">' + esc(p.ko) + '</span>' : '') + '</span></div>').join('');
      mbox.querySelectorAll('[data-i]').forEach((d) => d.addEventListener('mousedown', (ev) => { ev.preventDefault(); mchoose(mitems[+d.dataset.i]); }));
      let r = range ? range.getBoundingClientRect() : null;
      if (!r || (!r.width && !r.height && !r.left)) r = ed.getBoundingClientRect();
      const h = mbox.offsetHeight;
      mbox.style.left = Math.max(8, Math.min(r.left, window.innerWidth - mbox.offsetWidth - 8)) + 'px';
      mbox.style.top = (r.top - h - 6 > 8 ? r.top - h - 6 : r.bottom + 6) + 'px';
    }
    function mchoose(p) {
      const s = sel(); const end = s.anchorNode === mnode ? s.anchorOffset : mnode.data.length;
      const r = document.createRange(); r.setStart(mnode, mstart); r.setEnd(mnode, end); s.removeAllRanges(); s.addRange(r);
      cmd('insertText', '@' + p.name.split(' ')[0] + ' ');
      mclose(); refresh();
    }

    // ---- keys, input, paste, drop
    ed.addEventListener('keydown', (ev) => {
      if (mbox) {
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { msel = (msel + (ev.key === 'ArrowDown' ? 1 : mitems.length - 1)) % mitems.length; mdraw(sel().getRangeAt(0)); ev.preventDefault(); return; }
        if ((ev.key === 'Enter' || ev.key === 'Tab') && !ev.isComposing) { ev.preventDefault(); mchoose(mitems[msel]); return; }
        if (ev.key === 'Escape') { ev.preventDefault(); mclose(); return; }
      }
      if (ev.isComposing || ev.keyCode === 229) return;
      const mod = ev.metaKey || ev.ctrlKey;
      if (mod && !ev.altKey) {
        const key = ev.key.toLowerCase();
        if (key === 'b' || key === 'i' || key === 'u') { ev.preventDefault(); act({ b: 'bold', i: 'italic', u: 'underline' }[key]); return; }
        if (key === 'k') { ev.preventDefault(); linkPop(fmt.hidden ? el.querySelector('[data-act=aa]') : fmt.querySelector('[data-act=link]')); return; }
        if (ev.shiftKey && key === 'x') { ev.preventDefault(); act('strike'); return; }
      }
      if (ev.key === 'Escape' && o.onCancel) { ev.preventDefault(); o.onCancel(); return; }
      if (ev.key === 'Enter') {
        // In a code block Enter adds a line (Slack does the same); Ctrl/Cmd+Enter sends.
        if (closest('pre') && !mod) { ev.preventDefault(); cmd('insertLineBreak'); return; }
        if (!ev.shiftKey) { ev.preventDefault(); send(); return; }
        // Shift+Enter: a new line; in a list a new item, and on an empty item it leaves the list
        ev.preventDefault();
        const li = closest('li');
        if (li && !li.textContent.replace(/[\s\u00a0\u200b]/g, '')) cmd(closest('ol') ? 'insertOrderedList' : 'insertUnorderedList');
        else cmd('insertParagraph');
        refresh();
      }
      if (ev.key === 'Backspace') {
        const s = sel(); const blk = closest('blockquote,pre,h4');
        if (blk && s.isCollapsed && !blk.textContent.replace(/[​ \s]/g, '')) { ev.preventDefault(); cmd('formatBlock', 'div'); }
      }
    });
    ed.addEventListener('input', () => { shortcuts(); mentionCheck(); refresh(); });
    ed.addEventListener('blur', () => setTimeout(mclose, 150));
    ed.addEventListener('paste', (ev) => {
      const cd = ev.clipboardData; if (!cd) return;
      const files = Array.from(cd.files || []);
      if (files.length && o.files) { ev.preventDefault(); addFiles(files); return; }
      ev.preventDefault();
      const t = cd.getData('text/plain'); if (!t) return;
      if (/^https?:\/\/\S+$/.test(t.trim()) && !sel().isCollapsed) { cmd('createLink', t.trim()); refresh(); return; }
      cmd('insertText', t); refresh();
    });
    ed.addEventListener('drop', (ev) => { if (ev.dataTransfer && ev.dataTransfer.files.length) { ev.preventDefault(); if (o.files) addFiles(Array.from(ev.dataTransfer.files)); } });
    ed.addEventListener('click', (ev) => { if (ev.target.closest('a')) ev.preventDefault(); });
    if (input) input.addEventListener('change', () => { addFiles(Array.from(input.files || [])); input.value = ''; });

    // ---- files
    function addFiles(list) {
      if (!o.files) return;
      const room = 10 - pending.length;
      if (list.length > room) ui.toast(tr('Up to 10 files per message.', '메시지당 파일은 10개까지입니다.'), 'bad');
      list.slice(0, Math.max(0, room)).forEach((f) => pending.push({ f, id: ui.uid(), url: /^image\//.test(f.type) ? URL.createObjectURL(f) : '' }));
      drawFiles(); refresh(); ed.focus();
    }
    function drawFiles() {
      fbox.hidden = !pending.length;
      const F = window.HHOS_FILES;
      fbox.innerHTML = pending.map((p) => `<div class="pf">${p.url ? `<img src="${esc(p.url)}" alt="">` : `<span class="bx">${esc((F && F.ext(p.f.name)) || 'file')}</span>`}<span>${esc(p.f.name || tr('Pasted image', '붙여 넣은 이미지'))}<small>${esc(F ? F.fmtSize(p.f.size) : '')}</small></span><button type="button" class="x" data-rmf="${p.id}" aria-label="${esc(tr('Remove', '삭제'))}">${ico('x', 14)}</button></div>`).join('');
      fbox.querySelectorAll('[data-rmf]').forEach((b) => (b.onclick = () => { const p = pending.find((x) => x.id === b.dataset.rmf); if (p && p.url) URL.revokeObjectURL(p.url); pending = pending.filter((x) => x !== p); drawFiles(); refresh(); }));
    }

    // ---- send
    async function send() {
      if (busy) return;
      const md = toMd(ed);
      if (!md.trim() && !pending.length) { if (o.onCancel) o.onCancel(); return; }
      busy = true; refresh();
      if (sendBtn && sendBtn.classList.contains('cmp-send') && pending.length) sendBtn.innerHTML = '<span class="tf-busy"></span>';
      let ok;
      try { ok = await o.onSend(md, pending.map((p) => p.f)); } catch (e) { console.error(e); ok = false; }
      busy = false;
      if (sendBtn && sendBtn.classList.contains('cmp-send')) sendBtn.innerHTML = ico('send', 18);
      if (ok !== false) clear();
      refresh();
    }
    function clear() {
      ed.innerHTML = ''; pending.forEach((p) => p.url && URL.revokeObjectURL(p.url)); pending = []; drawFiles(); saved = null; refresh(); state();
    }
    function focus(end) {
      ed.focus();
      if (end) { const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); const s = sel(); s.removeAllRanges(); s.addRange(r); }
    }
    refresh();
    return { el, ed, focus, clear, addFiles };
  }

  // ================================================================ module
  const visible = (c, me) => !!c && (!c.private || (c.members || []).includes(me));

  HHOS.register({
    id: 'chat', label: 'Channels', group: 'Work', order: 40, icon: 'chat',
    badge(ctx) {
      const s = seen(); const me = ctx.me;
      const ok = new Set(ctx.store.list('chat_channels').filter((c) => visible(c, me)).map((c) => c.id));
      const n = ctx.store.list('chat_messages').filter((m) => ok.has(m.channelId) && m.author !== me && s[m.channelId] && m.at > s[m.channelId]).length;
      return n || null;
    },
    mount(el, ctx) {
      css();
      const { ui, store } = ctx; const e = esc;
      const me = () => ctx.me;
      const F = window.HHOS_FILES;
      const isAdmin = () => H.isAdmin && H.isAdmin();
      const chans = () => store.list('chat_channels').filter((c) => visible(c, me())).sort((a, b) => (a.order || 0) - (b.order || 0) || String(a.name).localeCompare(String(b.name)));
      const msgsOf = (cid) => store.list('chat_messages').filter((m) => m.channelId === cid);
      const repliesOf = (id) => store.list('chat_messages').filter((m) => m.parentId === id).sort((a, b) => String(a.at).localeCompare(String(b.at)));
      let cur = ctx.params.id; if (!chans().some((c) => c.id === cur)) cur = (chans()[0] || {}).id;
      let thread = null; // parent message id of the open thread
      let focusMsg = ctx.params.sub || null;

      el.innerHTML = `<div class="page-head" style="margin-bottom:12px"><div><h1>${e(tr('Channels', '채널'))}</h1></div><button class="btn" id="nc">${ui.icon('plus', 16)} ${e(tr('Channel', '채널'))}</button></div>
        <div class="chat"><nav class="chans" aria-label="${e(tr('Channels', '채널'))}"></nav>
          <section class="room"><div class="room-h"></div><div class="msgs" aria-live="polite"></div><div class="room-cmp"></div></section>
          <aside class="thread" hidden aria-label="${e(tr('Thread', '스레드'))}"><div class="th-h"></div><div class="msgs th-msgs"></div><div class="room-cmp th-cmp"></div></aside></div>`;
      const wrap = el.querySelector('.chat'), nav = el.querySelector('.chans'), head = el.querySelector('.room-h'), box = el.querySelector('.room .msgs');
      const tpane = el.querySelector('.thread'), thead = tpane.querySelector('.th-h'), tbox = tpane.querySelector('.th-msgs');

      // ---------------- sending
      async function upload(cid, files) {
        const out = [];
        for (const f of files) { const r = F ? await F.putFile('chat/' + cid, f) : null; if (r) out.push(r); }
        return out;
      }
      async function post(cid, md, files, parentId) {
        const c = store.get('chat_channels', cid); if (!c) return false;
        if (H.account && H.account.role === 'viewer') { ui.toast(tr('Your account is read-only', '읽기 전용 계정입니다'), 'bad'); return false; }
        const up = files.length ? await upload(cid, files) : [];
        if (files.length && !up.length && !md.trim()) return false;
        const row = { channelId: cid, author: me(), text: md, at: new Date().toISOString() };
        if (up.length) row.files = up;
        if (parentId) row.parentId = parentId;
        const saved = store.put('chat_messages', row);
        if (!store.get('chat_messages', saved.id)) { if (F) F.removePaths(up.map((f) => f.path)); return false; }
        // Notifications: people @mentioned, and for a reply the thread's people. In a private channel, members only.
        const may = (pid) => !c.private || (c.members || []).includes(pid);
        const short = plain(md).replace(/\s+/g, ' ').slice(0, 120) || (up.length ? up.map((f) => f.name).join(', ') : '');
        const where = '#' + c.name;
        const href = 'chat/' + cid + '/' + saved.id;
        const named = ui.mentions(md).filter(may);
        named.forEach((pid) => ui.notify(pid, { type: 'mention', text: ui.personName(me(), true) + ' mentioned you in ' + where + ': ' + short, textKo: ui.personName(me(), true) + '님이 ' + where + '에서 회원님을 언급했습니다: ' + short, link: { coll: 'chat_messages', id: saved.id, href } }));
        if (parentId) {
          const p = store.get('chat_messages', parentId);
          const people = new Set([p && p.author].concat(repliesOf(parentId).map((r) => r.author)));
          people.forEach((pid) => { if (pid && pid !== me() && !named.includes(pid) && may(pid)) ui.notify(pid, { type: 'comment', text: ui.personName(me(), true) + ' replied in a thread in ' + where + ': ' + short, textKo: ui.personName(me(), true) + '님이 ' + where + ' 스레드에 답글을 남겼습니다: ' + short, link: { coll: 'chat_messages', id: saved.id, href } }); });
        }
        return true;
      }
      const main = Composer({ files: true, placeholder: '', onSend: (md, files) => post(cur, md, files, null) });
      el.querySelector('.room > .room-cmp').appendChild(main.el);
      let tcmp = null;

      // drop files anywhere on the room
      const room = el.querySelector('.room');
      room.addEventListener('dragover', (ev) => { if (ev.dataTransfer && Array.from(ev.dataTransfer.types || []).includes('Files')) { ev.preventDefault(); main.el.classList.add('over'); } });
      room.addEventListener('dragleave', (ev) => { if (!room.contains(ev.relatedTarget)) main.el.classList.remove('over'); });
      room.addEventListener('drop', (ev) => { main.el.classList.remove('over'); if (ev.dataTransfer && ev.dataTransfer.files.length) { ev.preventDefault(); main.addFiles(Array.from(ev.dataTransfer.files)); } });

      // ---------------- channel list
      function drawChans() {
        const s = seen(); const all = store.list('chat_messages');
        const item = (c) => { const n = all.filter((m) => m.channelId === c.id && m.author !== me() && s[c.id] && m.at > s[c.id]).length; return `<a href="#chat/${e(c.id)}" data-c="${e(c.id)}" class="${c.id === cur ? 'on' : ''} ${n && c.id !== cur ? 'unread' : ''}" ${c.id === cur ? 'aria-current="page"' : ''}>${ico(c.private ? 'lock' : 'hash', 15)}<span class="nm">${e(c.name)}</span>${n && c.id !== cur ? `<span class="n">${n}</span>` : ''}</a>`; };
        const pub = chans().filter((c) => !c.private), priv = chans().filter((c) => c.private);
        nav.innerHTML = (pub.length ? `<div class="grp">${e(tr('Channels', '채널'))}</div>` + pub.map(item).join('') : '')
          + (priv.length ? `<div class="grp">${e(tr('Private', '비공개'))}</div>` + priv.map(item).join('') : '')
          || `<div class="muted small" style="padding:8px">${e(tr('No channels yet.', '아직 채널이 없습니다.'))}</div>`;
        nav.querySelectorAll('[data-c]').forEach((a) => (a.onclick = (ev) => { ev.preventDefault(); cur = a.dataset.c; thread = null; history.replaceState(null, '', '#chat/' + cur); drawAll(); main.focus(); }));
      }

      // ---------------- messages
      const ago = (iso) => {
        const s = (Date.now() - new Date(iso).getTime()) / 1000;
        if (s < 60) return tr('Last reply just now', '방금 답글');
        if (s < 3600) return tr('Last reply ' + Math.floor(s / 60) + ' min ago', Math.floor(s / 60) + '분 전 마지막 답글');
        if (s < 86400) return tr('Last reply ' + Math.floor(s / 3600) + ' h ago', Math.floor(s / 3600) + '시간 전 마지막 답글');
        return tr('Last reply ', '마지막 답글 ') + ui.fmtDate(ui.ymd(new Date(iso)));
      };
      const hm = (iso) => { const t = new Date(iso); return String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0'); };
      function filesHtml(m) {
        if (!m.files || !m.files.length) return '';
        return '<div class="mfiles">' + m.files.map((f, i) => {
          const img = F && F.isImg(f);
          if (img) return `<button type="button" class="mimg" data-fv="${e(m.id)}" data-fi="${i}" aria-label="${e(f.name)}"><img alt="${e(f.name)}" data-fp="${e(f.path || '')}" ${f.dataUrl ? `src="${e(f.dataUrl)}"` : ''} ${f.w && f.h ? `width="${Math.min(360, f.w)}" style="aspect-ratio:${f.w}/${f.h}"` : ''}></button>`;
          return `<a class="mfile" data-fa="${e(f.path || '')}" ${f.dataUrl ? `href="${e(f.dataUrl)}" download="${e(f.name)}"` : 'href="#"'} target="_blank" rel="noopener"><span class="bx">${e((F && F.ext(f.name)) || 'file')}</span><span><b>${e(f.name)}</b><small>${e(F ? F.fmtSize(f.size) : '')}</small></span></a>`;
        }).join('') + '</div>';
      }
      function rxHtml(m) {
        const rows = store.list('chat_reactions').filter((r) => r.msgId === m.id);
        if (!rows.length) return '';
        const by = new Map(); rows.forEach((r) => { if (!by.has(r.emoji)) by.set(r.emoji, []); by.get(r.emoji).push(r.by); });
        return '<div class="rxs">' + Array.from(by.entries()).map(([em, who]) => `<button type="button" class="rx ${who.includes(me()) ? 'mine' : ''}" data-rx="${e(em)}" data-m="${e(m.id)}" aria-pressed="${who.includes(me())}" title="${e(who.map((p) => ui.personName(p, true)).join(', '))}">${e(em)}<b>${who.length}</b></button>`).join('')
          + `<button type="button" class="rx add" data-react="${e(m.id)}" aria-label="${e(tr('Add reaction', '반응 추가'))}">${ico('smile', 15)}</button></div>`;
      }
      function threadSum(m) {
        const rs = repliesOf(m.id); if (!rs.length) return '';
        const who = Array.from(new Set(rs.map((r) => r.author))).slice(0, 3);
        const last = rs[rs.length - 1];
        return `<button type="button" class="th-sum" data-th="${e(m.id)}"><span class="avs">${who.map((p) => ui.avatar(p)).join('')}</span><b>${e(tr(rs.length === 1 ? '1 reply' : rs.length + ' replies', '답글 ' + rs.length + '개'))}</b><span>${e(ago(last.at))}</span></button>`;
      }
      function msgHtml(m, o) {
        const cont = o.cont;
        const mine = m.author === me();
        const body = m.deleted ? `<div class="md del">${e(tr('This message was deleted.', '삭제된 메시지입니다.'))}</div>`
          : `<div class="md" data-no-i18n>${render(m.text, { mentions: true })}${m.edited ? `<span class="edtag">${e(tr('(edited)', '(수정됨)'))}</span>` : ''}</div>${filesHtml(m)}`;
        const tools = m.deleted ? '' : `<div class="mtools" role="toolbar" aria-label="${e(tr('Message actions', '메시지 작업'))}">
            <button type="button" data-react="${e(m.id)}" title="${e(tr('Add reaction', '반응 추가'))}" aria-label="${e(tr('Add reaction', '반응 추가'))}">${ico('smile', 17)}</button>
            ${o.inThread ? '' : `<button type="button" data-th="${e(m.id)}" title="${e(tr('Reply in thread', '스레드에 답글'))}" aria-label="${e(tr('Reply in thread', '스레드에 답글'))}">${ico('reply', 17)}</button>`}
            <button type="button" data-task="${e(m.id)}" title="${e(tr('Make a task from this message', '이 메시지로 할 일 만들기'))}" aria-label="${e(tr('Make a task', '할 일 만들기'))}">${ico('task', 17)}</button>
            ${mine ? `<button type="button" data-edit="${e(m.id)}" title="${e(tr('Edit', '수정'))}" aria-label="${e(tr('Edit', '수정'))}">${ico('edit', 17)}</button>` : ''}
            ${mine || ui.canEdit(m, 'chat_messages') ? `<button type="button" class="danger" data-del="${e(m.id)}" title="${e(tr('Delete', '삭제'))}" aria-label="${e(tr('Delete', '삭제'))}">${ico('trash', 17)}</button>` : ''}
          </div>`;
        return `<div class="msg ${cont ? 'cont' : ''}" data-id="${e(m.id)}">${cont ? `<span class="gut">${hm(m.at)}</span>` : ui.avatar(m.author)}<div class="mb">${cont ? '' : `<div class="who">${e(ui.personName(m.author))}<span class="when" title="${e(new Date(m.at).toLocaleString())}">${hm(m.at)}</span></div>`}${body}${m.deleted ? '' : rxHtml(m)}${o.inThread ? '' : threadSum(m)}</div>${tools}</div>`;
      }
      function listHtml(ms, o) {
        let lastDay = '', lastWho = '', lastAt = 0, lastThread = false;
        return ms.map((m) => {
          const day = ui.ymd(new Date(m.at)); let h = '';
          if (day !== lastDay && !o.inThread) { h += `<div class="day">${day === ui.today() ? e(tr('Today', '오늘')) : e(ui.fmtDate(day))}</div>`; lastWho = ''; }
          const t = new Date(m.at).getTime();
          const cont = m.author === lastWho && t - lastAt < 5 * 60e3 && !lastThread && !m.deleted;
          lastDay = day; lastWho = m.author; lastAt = t; lastThread = !o.inThread && repliesOf(m.id).length > 0;
          return h + msgHtml(m, { cont, inThread: o.inThread });
        }).join('');
      }
      // Signed links for files in Supabase Storage (one hour), filled in after drawing.
      async function fillFiles(root) {
        if (!F) return;
        const imgs = Array.from(root.querySelectorAll('img[data-fp]:not([src])')).filter((i) => i.dataset.fp);
        const as = Array.from(root.querySelectorAll('a[data-fa]')).filter((a) => a.dataset.fa);
        if (!imgs.length && !as.length) return;
        const paths = Array.from(new Set(imgs.map((i) => i.dataset.fp).concat(as.map((a) => a.dataset.fa))));
        await F.sign(paths.map((p) => ({ path: p })));
        imgs.forEach((i) => { const u = F.urlOf({ path: i.dataset.fp }); if (u) i.src = u; });
        as.forEach((a) => { const u = F.urlOf({ path: a.dataset.fa }); if (u) a.href = u; });
      }
      function wire(root, cid) {
        root.querySelectorAll('[data-react]').forEach((b) => (b.onclick = () => { const msg = b.closest('.msg'); if (msg) msg.classList.add('tools-on'); emojiPicker(b, (em) => react(b.dataset.react, em)); const off = setInterval(() => { if (!pop && msg) { msg.classList.remove('tools-on'); clearInterval(off); } }, 300); }));
        root.querySelectorAll('[data-rx]').forEach((b) => (b.onclick = () => react(b.dataset.m, b.dataset.rx)));
        root.querySelectorAll('[data-th]').forEach((b) => (b.onclick = () => openThread(b.dataset.th, true)));
        root.querySelectorAll('[data-task]').forEach((b) => (b.onclick = () => {
          const m = store.get('chat_messages', b.dataset.task); const c = store.get('chat_channels', cid); const tx = plain(m.text);
          ui.taskModal(null, { title: tx.replace(/\s+/g, ' ').slice(0, 120), description: tr('From #', '#') + (c ? c.name : '') + tr(', ', ' · ') + ui.personName(m.author) + ':\n' + tx, link: { module: 'chat', id: cid, label: '#' + (c ? c.name : '') } });
        }));
        root.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => editInline(b.dataset.edit, root)));
        root.querySelectorAll('[data-del]').forEach((b) => {
          let armed = false;
          b.onclick = () => {
            if (!armed) { armed = true; b.classList.add('armed'); b.textContent = tr('Delete?', '삭제할까요?'); b.closest('.msg').classList.add('tools-on'); setTimeout(() => { if (!b.isConnected) return; armed = false; b.classList.remove('armed'); b.innerHTML = ico('trash', 17); b.closest('.msg').classList.remove('tools-on'); }, 3000); return; }
            removeMsg(b.dataset.del);
          };
        });
        // Phones have no hover: a tap on a message shows its actions.
        if (matchMedia('(hover: none)').matches) root.querySelectorAll('.msg').forEach((n) => n.addEventListener('click', (ev) => {
          if (ev.target.closest('button,a,.cmp')) return;
          const on = !n.classList.contains('tools-on'); el.querySelectorAll('.msg.tools-on').forEach((x) => x.classList.remove('tools-on')); n.classList.toggle('tools-on', on);
        }));
        root.querySelectorAll('[data-fv]').forEach((b) => (b.onclick = () => { const m = store.get('chat_messages', b.dataset.fv); const f = m && m.files && m.files[+b.dataset.fi]; if (f && F) F.lightbox(f); }));
        fillFiles(root);
      }
      function react(msgId, emoji) {
        const m = store.get('chat_messages', msgId); if (!m) return;
        const mine = store.list('chat_reactions').find((r) => r.msgId === msgId && r.by === me() && r.emoji === emoji);
        if (mine) store.remove('chat_reactions', mine.id);
        else store.put('chat_reactions', { msgId, channelId: m.channelId, by: me(), emoji, at: new Date().toISOString() });
      }
      function removeMsg(id) {
        const m = store.get('chat_messages', id); if (!m) return;
        const paths = (m.files || []).map((f) => f.path).filter(Boolean);
        if (repliesOf(id).length) store.put('chat_messages', { id, text: '', files: [], deleted: true });
        else { store.remove('chat_messages', id); store.list('chat_reactions').filter((r) => r.msgId === id && r.by === me()).forEach((r) => store.remove('chat_reactions', r.id)); }
        const after = store.get('chat_messages', id);
        if (F && (!after || after.deleted)) F.removePaths(paths);
        if (thread === id && !after) closeThread();
      }
      let editing = null;
      function editInline(id, root) {
        const m = store.get('chat_messages', id); if (!m) return;
        const row = root.querySelector('.msg[data-id="' + CSS.escape(id) + '"]'); if (!row) return;
        const md = row.querySelector('.md'); if (!md) return;
        editing = id;
        const done = () => { editing = null; redraw(); };
        const c = Composer({ initial: m.text, compact: true, label: tr('Edit message', '메시지 수정'), saveLabel: tr('Save', '저장'), onCancel: done,
          onSend: (text) => { if (!text.trim() && !(m.files || []).length) return false; if (text !== m.text) store.put('chat_messages', { id, text, edited: true }); done(); return true; } });
        md.replaceWith(c.el); row.classList.add('tools-on'); const t = row.querySelector('.mtools'); if (t) t.remove();
        c.focus(true);
        c.el.scrollIntoView({ block: 'nearest' });
      }

      function drawRoom(stick) {
        const c = store.get('chat_channels', cur);
        if (!c || !visible(c, me())) {
          head.innerHTML = `<h2>${e(tr('No channel', '채널 없음'))}</h2>`; box.innerHTML = `<div class="empty">${e(tr('Create a channel to start talking.', '채널을 만들어 대화를 시작하세요.'))}</div>`;
          main.el.hidden = true; return;
        }
        main.el.hidden = false;
        main.ed.dataset.ph = tr('Message ', '메시지 보내기: ') + (c.private ? '' : '#') + c.name;
        const mem = c.private ? (c.members || []) : [];
        head.innerHTML = `<h2>${ico(c.private ? 'lock' : 'hash', 17)}${e(c.name)}</h2><span class="tp">${e(c.topic || '')}</span>
          ${c.private ? `<button type="button" class="mem" id="cm" title="${e(tr('Members', '멤버'))}"><span class="avs">${mem.slice(0, 3).map((p) => ui.avatar(p)).join('')}</span>${e(tr(mem.length + (mem.length === 1 ? ' member' : ' members'), '멤버 ' + mem.length + '명'))}</button>` : ''}
          <button class="btn sm ghost" id="ec">${e(tr('Edit', '수정'))}</button>`;
        head.querySelector('#ec').onclick = () => chanModal(c);
        const cm = head.querySelector('#cm'); if (cm) cm.onclick = () => membersModal(c);
        if (editing && box.querySelector('.msg[data-id="' + CSS.escape(editing) + '"] .cmp')) return; // keep an open edit
        const atBottom = stick || box.scrollHeight - box.scrollTop - box.clientHeight < 80;
        const ms = msgsOf(cur).filter((m) => !m.parentId).sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
        box.innerHTML = ms.length ? listHtml(ms, {}) : `<div class="empty" style="margin-top:20px">${e(tr('This is the start of ', '여기가 ')) + (c.private ? '' : '#') + e(c.name) + e(tr('.', ' 채널의 시작입니다.'))}</div>`;
        wire(box, cur);
        if (atBottom) stickBottom(box);
        if (focusMsg) {
          const f = store.get('chat_messages', focusMsg); const target = focusMsg; focusMsg = null;
          if (f && f.parentId) { openThread(f.parentId, false, target); }
          else { const n = box.querySelector('[data-id="' + CSS.escape(target) + '"]'); if (n) flash(n); }
        }
        markSeen(cur);
      }
      // Pictures load after the list is drawn; keep the newest message in view while they do.
      function stickBottom(b) {
        b.scrollTop = b.scrollHeight;
        const until = Date.now() + 4000;
        b.querySelectorAll('img').forEach((i) => { if (!i.complete) i.addEventListener('load', () => { if (Date.now() < until && b.scrollHeight - b.scrollTop - b.clientHeight < 400) b.scrollTop = b.scrollHeight; }, { once: true }); });
      }
      function flash(n) { n.scrollIntoView({ block: 'center' }); n.classList.add('flash'); setTimeout(() => n.classList.remove('flash'), 2400); }

      // ---------------- thread
      function openThread(id, focus, flashId) {
        const p = store.get('chat_messages', id); if (!p) return;
        if (thread !== id) { thread = id; if (tcmp) tcmp.el.remove(); tcmp = Composer({ files: true, compact: true, placeholder: tr('Reply…', '답글…'), label: tr('Reply in thread', '스레드에 답글'), onSend: (md, files) => post(p.channelId, md, files, id) }); tpane.querySelector('.th-cmp').appendChild(tcmp.el); }
        tpane.hidden = false; wrap.classList.add('th-on');
        drawThread(true);
        if (flashId) { const n = tbox.querySelector('[data-id="' + CSS.escape(flashId) + '"]'); if (n) flash(n); }
        if (focus) tcmp.focus();
      }
      function closeThread() { thread = null; tpane.hidden = true; wrap.classList.remove('th-on'); if (tcmp) { tcmp.el.remove(); tcmp = null; } }
      function drawThread(stick) {
        if (!thread) return;
        const p = store.get('chat_messages', thread);
        if (!p || p.channelId !== cur) { closeThread(); return; }
        const c = store.get('chat_channels', p.channelId);
        thead.innerHTML = `<b>${e(tr('Thread', '스레드'))}</b><span>${c ? (c.private ? '' : '#') + e(c.name) : ''}</span><button type="button" class="cb" id="thx" aria-label="${e(tr('Close thread', '스레드 닫기'))}" title="${e(tr('Close', '닫기'))}">${ico('x')}</button>`;
        thead.querySelector('#thx').onclick = closeThread;
        if (editing && tbox.querySelector('.msg[data-id="' + CSS.escape(editing) + '"] .cmp')) return;
        const atBottom = stick || tbox.scrollHeight - tbox.scrollTop - tbox.clientHeight < 80;
        const rs = repliesOf(thread);
        tbox.innerHTML = msgHtml(p, { inThread: true }) + `<div class="th-n">${e(rs.length ? tr(rs.length === 1 ? '1 reply' : rs.length + ' replies', '답글 ' + rs.length + '개') : tr('No replies yet', '아직 답글이 없습니다'))}</div>` + listHtml(rs, { inThread: true });
        wire(tbox, p.channelId);
        if (atBottom) stickBottom(tbox);
      }
      function redraw() { drawRoom(false); drawThread(false); }

      // ---------------- channels: create, edit, members
      function peoplePicker(name, chosen, locked) {
        return `<div class="pp">${H.people().map((p) => `<label>${'<input type="checkbox" name="' + name + '" value="' + e(p.id) + '"' + (chosen.includes(p.id) ? ' checked' : '') + (p.id === locked ? ' disabled' : '') + '>'}${ui.avatar(p.id)}${e(ui.personName(p.id))}</label>`).join('')}</div>`;
      }
      function chanModal(c) {
        const isNew = !c; c = c || { order: chans().length };
        const priv = !!c.private;
        ui.modal({
          title: isNew ? tr('New channel', '새 채널') : tr('Edit channel', '채널 수정'),
          body: `<div class="form"><div class="field full"><label>${e(tr('Name', '이름'))}</label><input name="name" required value="${e(c.name || '')}" placeholder="${e(tr('e.g. misomall', '예: misomall'))}"></div>
            <div class="field full"><label>${e(tr('Topic', '주제'))}</label><input name="topic" value="${e(c.topic || '')}"></div>
            ${isNew ? `<div class="field full"><label>${e(tr('Who can see it', '공개 범위'))}</label><div class="vis">
              <label><input type="radio" name="vis" value="public" checked><span><b>${ico('hash', 15)}${e(tr('Public', '공개'))}</b><small>${e(tr('Everyone in the company can see and join.', '회사 전원이 보고 참여할 수 있습니다.'))}</small></span></label>
              <label><input type="radio" name="vis" value="private"><span><b>${ico('lock', 15)}${e(tr('Private', '비공개'))}</b><small>${e(tr('Invite only. Only members see it, admins included.', '초대한 사람만 봅니다. 관리자도 초대받아야 볼 수 있습니다.'))}</small></span></label></div></div>
            <div class="field full" id="pmem" hidden><label>${e(tr('Members', '멤버'))}</label>${peoplePicker('members', [me()], me())}</div>`
            : `<div class="field full"><span class="muted small">${priv ? ico('lock', 13) + ' ' + e(tr('Private channel. Manage people from Members in the channel header.', '비공개 채널입니다. 채널 상단의 멤버에서 사람을 관리하세요.')) : ico('hash', 13) + ' ' + e(tr('Public channel. Everyone in the company can see it.', '공개 채널입니다. 회사 전원이 볼 수 있습니다.'))}</span></div>`}</div>`,
          onSave(f) {
            const d = { name: String(f.querySelector('[name=name]').value).trim().toLowerCase().replace(/^#/, '').replace(/\s+/g, '-'), topic: f.querySelector('[name=topic]').value.trim() };
            if (!d.name) return false;
            if (isNew && f.querySelector('[name=vis]:checked').value === 'private') {
              d.private = true; d.members = [me()].concat(Array.from(f.querySelectorAll('[name=members]:checked')).map((x) => x.value).filter((p) => p !== me()));
            }
            const s = store.put('chat_channels', Object.assign({}, c, d));
            if (!store.get('chat_channels', s.id)) return false;
            if (isNew && d.private) d.members.forEach((pid) => invited(s, pid));
            cur = s.id; thread = null; history.replaceState(null, '', '#chat/' + cur); drawAll();
          },
          onDelete: !isNew && ui.canEdit(c, 'chat_channels') ? () => {
            store.list('chat_reactions').filter((r) => r.channelId === c.id).forEach((r) => store.remove('chat_reactions', r.id, { quiet: true }));
            const paths = [];
            msgsOf(c.id).forEach((m) => { (m.files || []).forEach((x) => x.path && paths.push(x.path)); store.remove('chat_messages', m.id); });
            if (F) F.removePaths(paths);
            store.remove('chat_channels', c.id); cur = (chans()[0] || {}).id; thread = null; drawAll();
          } : null,
        });
        const ov = document.querySelector('.overlay:last-of-type');
        if (isNew && ov) ov.querySelectorAll('[name=vis]').forEach((r) => (r.onchange = () => { ov.querySelector('#pmem').hidden = ov.querySelector('[name=vis]:checked').value !== 'private'; }));
      }
      function invited(c, pid) {
        ui.notify(pid, { type: 'mention', text: ui.personName(me(), true) + ' added you to the private channel ' + c.name, textKo: ui.personName(me(), true) + '님이 비공개 채널 ' + c.name + '에 회원님을 추가했습니다', link: { coll: 'chat_channels', id: c.id, href: 'chat/' + c.id } });
      }
      /** Leave a private channel. Shared mode goes through chat_leave() in the database: after leaving, the
          channel is hidden from you, so a normal save cannot be read back. */
      async function leave(cid) {
        const cc = store.get('chat_channels', cid); if (!cc) return;
        if (H.supabase && !store.practice.on) {
          const { error } = await H.supabase.rpc('chat_leave', { cid });
          if (error) { ui.toast(tr('Could not leave the channel: ', '채널에서 나가지 못했습니다: ') + error.message, 'bad'); return; }
          store.forget('chat_reactions', store.list('chat_reactions').filter((r) => r.channelId === cid).map((r) => r.id));
          store.forget('chat_messages', msgsOf(cid).map((m) => m.id));
          store.forget('chat_channels', cid);
        } else store.put('chat_channels', { id: cid, members: (cc.members || []).filter((x) => x !== me()) });
        ui.toast(tr('You left ', '나갔습니다: ') + cc.name);
        cur = (chans()[0] || {}).id; thread = null; history.replaceState(null, '', '#chat/' + (cur || '')); drawAll();
      }
      function membersModal(c) {
        const mine = c.createdBy === me() || isAdmin();
        const draw = () => {
          const cc = store.get('chat_channels', c.id) || c; const mem = cc.members || [];
          return `<div class="memlist">${mem.map((p) => `<div>${ui.avatar(p, 'lg')}<span class="nm"><b>${e(ui.personName(p))}</b>${p === cc.createdBy ? `<small>${e(tr('Made this channel', '채널을 만든 사람'))}</small>` : ''}</span>${p === me() ? (mem.length > 1 ? `<button type="button" class="btn sm" data-out="${e(p)}">${e(tr('Leave', '나가기'))}</button>` : '') : mine ? `<button type="button" class="btn sm" data-out="${e(p)}">${e(tr('Remove', '내보내기'))}</button>` : ''}</div>`).join('')}</div>
            ${H.people().some((p) => !mem.includes(p.id)) ? `<h3 style="font-size:14px;margin:16px 0 8px">${e(tr('Add people', '사람 추가'))}</h3><div class="pp">${H.people().filter((p) => !mem.includes(p.id)).map((p) => `<label><input type="checkbox" name="add" value="${e(p.id)}">${ui.avatar(p.id)}${e(ui.personName(p.id))}</label>`).join('')}</div>` : ''}`;
        };
        ui.modal({
          title: tr('Members of ', '멤버: ') + c.name, body: `<div id="mm">${draw()}</div>`, saveLabel: tr('Add', '추가'),
          onSave(f) {
            const add = Array.from(f.querySelectorAll('[name=add]:checked')).map((x) => x.value);
            if (!add.length) return;
            const cc = store.get('chat_channels', c.id);
            const s = store.put('chat_channels', { id: c.id, members: (cc.members || []).concat(add) });
            if ((s.members || []).length === (cc.members || []).length + add.length) add.forEach((pid) => invited(cc, pid));
          },
        });
        const ov = document.querySelector('.overlay:last-of-type'); if (!ov) return;
        const bind = () => ov.querySelectorAll('[data-out]').forEach((b) => (b.onclick = () => {
          const cc = store.get('chat_channels', c.id); const pid = b.dataset.out;
          if (pid === me()) { ov.remove(); leave(c.id); return; }
          store.put('chat_channels', { id: c.id, members: (cc.members || []).filter((x) => x !== pid) });
          ov.querySelector('#mm').innerHTML = draw(); bind(); drawRoom(false);
        }));
        bind();
      }

      function drawAll() { drawChans(); drawRoom(true); if (thread) drawThread(true); else closeThread(); }
      el.querySelector('#nc').onclick = () => chanModal(null);
      // Invited to a private channel while the OS is open: its earlier messages were never loaded, so read them now.
      const fetched = new Set(chans().map((c) => c.id));
      async function catchUp() {
        const sbc = H.supabase; if (!sbc || store.practice.on) return;
        const fresh = chans().filter((c) => c.private && !fetched.has(c.id)); if (!fresh.length) return;
        fresh.forEach((c) => fetched.add(c.id));
        for (const c of fresh) {
          const { data, error } = await sbc.from('records').select('coll,id,data').in('coll', ['chat_messages', 'chat_reactions']).eq('data->>channelId', c.id).limit(5000);
          if (error || !data) continue;
          ['chat_messages', 'chat_reactions'].forEach((k) => { const rows = data.filter((r) => r.coll === k).map((r) => Object.assign({}, r.data, { id: r.id })); if (rows.length) store.learn(k, rows); });
        }
      }

      // Fill the window below the page title, whatever sits above it (banners, page head).
      const fit = () => { if (!wrap.isConnected) return; const top = wrap.getBoundingClientRect().top + window.scrollY; wrap.style.height = Math.max(420, window.innerHeight - top - (innerWidth <= 800 ? 10 : 22)) + 'px'; };
      fit(); window.addEventListener('resize', fit); setTimeout(fit, 300);
      drawAll();
      const offs = [
        store.on('chat_messages', () => { redraw(); drawChans(); }),
        store.on('chat_reactions', redraw),
        store.on('chat_channels', () => { catchUp(); if (!chans().some((c) => c.id === cur)) { cur = (chans()[0] || {}).id; thread = null; } drawChans(); drawRoom(false); }),
      ];
      return () => { offs.forEach((o) => o()); closePop(); window.removeEventListener('resize', fit); };
    },
    sample() {
      const now = Date.now(); const at = (min) => new Date(now - min * 60e3).toISOString();
      return {
        chat_channels: [
          { id: 'ch_general', name: 'general', topic: 'Company-wide news and questions', order: 0 },
          { id: 'ch_sales', name: 'sales', topic: 'Clinic accounts, openings and referrals', order: 1 },
          { id: 'ch_ops', name: 'operations', topic: 'Orders, warehouse, delivery, returns, month-end', order: 2 },
          { id: 'ch_mkt', name: 'marketing', topic: 'Equity Partners clinic marketing work', order: 3 },
          { id: 'ch_brand', name: 'brand-and-website', topic: 'Business cards, huguenot.co.kr, templates', order: 4 },
          { id: 'ch_lead', name: 'leadership', topic: 'Pricing, hiring and partner talks', order: 5, private: true, members: ['jack', 'gscho', 'jwsong'], createdBy: 'jack' },
        ],
        chat_messages: [
          { id: 'cm1', channelId: 'ch_general', author: 'gscho', text: 'Welcome to Huguenot OS. **Changsoo Park** joins us on 9 Dec, please say hello.', at: at(60 * 26) },
          { id: 'cm2', channelId: 'ch_general', author: 'jack', text: 'Tasks, projects, goals, meeting notes, docs and these channels all live here now. Shout if anything is missing.', at: at(60 * 25) },
          { id: 'cm2r', channelId: 'ch_general', author: 'cspark', parentId: 'cm2', text: 'Thanks! Where do I find the SOP library?', at: at(60 * 24) },
          { id: 'cm2s', channelId: 'ch_general', author: 'jwsong', parentId: 'cm2', text: 'Docs > _SOP library_. Start with **Order intake**.', at: at(60 * 23) },
          { id: 'cm3', channelId: 'ch_ops', author: 'jwsong', text: 'Draft dispatch rules are in Docs > SOP library. @Gwangsu can you review before Thursday?\n- Same-day cut-off 14:00\n- Cold chain items ship Mon to Wed only', at: at(180) },
          { id: 'cm4', channelId: 'ch_ops', author: 'gscho', text: 'Will do today.', at: at(170) },
          { id: 'cm5', channelId: 'ch_brand', author: 'jack', text: 'Card layout v2 is ready for review. Need everyone’s title in English and Korean.', at: at(95) },
          { id: 'cm6', channelId: 'ch_sales', author: 'jwsong', text: 'Seolleung Forest clinic opening may slip to March. Keeping in touch.', at: at(40) },
          { id: 'cm7', channelId: 'ch_lead', author: 'jack', text: '2027 price list draft:\n> Keep core consumables flat, +3% on equipment.\nThoughts before Friday?', at: at(55) },
        ],
        chat_reactions: [
          { id: 'cr1', msgId: 'cm1', channelId: 'ch_general', by: 'jack', emoji: '👋', at: at(60 * 25) },
          { id: 'cr2', msgId: 'cm1', channelId: 'ch_general', by: 'jwsong', emoji: '👋', at: at(60 * 25) },
          { id: 'cr3', msgId: 'cm1', channelId: 'ch_general', by: 'sklee', emoji: '🎉', at: at(60 * 25) },
          { id: 'cr4', msgId: 'cm4', channelId: 'ch_ops', by: 'jwsong', emoji: '🙏', at: at(160) },
        ],
      };
    },
  });

  window.HHOS_CHAT = { render, plain, toMd, visible };
})();
