// Everything you click and read: bubbles, chat, menus, permission cards, bones, reactions, easter eggs.
/* global World, REACTIONS, PetConfig, line, spawn, confetti, throwBall, dropTreat, GROUND, pick, rand, clamp, setPack, startLoop, openCreator */
const $ = (sel, el = document) => el.querySelector(sel);
const layer = $('#ui');
let state = null;
let settings = {};
// ---------- who is on screen ----------
const allPets = () => Object.values(World.pets);
const nameOf = id => World.pets[id]?.cfg.name || '';
const guard = () => allPets().find(p => p.cfg.personality === 'calm') || World.pets.one;  // warns, reports problems
const helper = () => allPets().find(p => p.cfg.personality !== 'calm') || World.pets.one; // greets, reminds, celebrates
/** Say a line of this kind in the pet's own voice. */
const sayLine = (p, kind, opts = {}, extra = {}) => p && say(p.id, line(p.cfg, kind, { other: p.other?.cfg.name, ...extra }), opts);
/** The first pet reacts, and the other one (if there is one) adds its own line a moment later. */
const sayBoth = (first, kind, opts = { kind: 'react' }) => { sayLine(first, kind, opts); if (first?.other) setTimeout(() => sayLine(first.other, kind, opts), 1500); };
const cooldown = {};
const can = (key, ms) => { const now = Date.now(); if (cooldown[key] && now - cooldown[key] < ms) return false; cooldown[key] = now; return true; };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- tiny markdown for details panels ----------
function md(text) {
  const lines = esc(text).split('\n');
  let html = '', inCode = false, inList = false;
  for (let l of lines) {
    if (/^```/.test(l)) { html += inCode ? '</pre>' : '<pre>'; inCode = !inCode; continue; }
    if (inCode) { html += l + '\n'; continue; }
    l = l.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/(https?:\/\/[^\s)<]+)/g, '<a href="#" data-url="$1">$1</a>');
    if (/^\s*([-*•]|\d+\.)\s+/.test(l)) { if (!inList) { html += '<ul>'; inList = true; } html += '<li>' + l.replace(/^\s*([-*•]|\d+\.)\s+/, '') + '</li>'; continue; }
    if (inList) { html += '</ul>'; inList = false; }
    if (/^#{1,4}\s/.test(l)) html += '<h4>' + l.replace(/^#+\s/, '') + '</h4>';
    else if (l.trim()) html += '<p>' + l + '</p>';
  }
  if (inList) html += '</ul>';
  if (inCode) html += '</pre>';
  return html;
}

// ---------- speech bubbles ----------
const bubbles = { one: null, two: null };
const queues = { one: [], two: [] };
const statusEls = {};

// Three kinds of speech:
//  'ai'      real answers / alerts from the brain: queued, never dropped.
//  'react'   a reply to something you just did (treat, pet, throw): shown only if that petId is free, never queued.
//  'chatter' things they say on their own: rate-limited, deduped, muted in focus/silent mode and meetings.
// Small talk never waits in a queue, so it can't pile up and loop for minutes.
const recentLines = [];
const lastChatter = { one: 0, two: 0 };
let userCmdAt = 0;           // you just typed a command / clicked a menu item: its replies count as direct
let inMeeting = false;       // Zoom / Teams / Meet in front: stay quiet
const userAsked = () => { userCmdAt = Date.now(); };
function chatterGap() {
  if (settings.focus || settings.chatty === 'silent') return Infinity;
  return settings.chatty === 'quiet' ? 3 * 60000 : 25000;
}
function say(petId, text, opts = {}) {
  if (!text || !World.pets[petId]) return;
  const kind = opts.kind || 'chatter';
  const now = Date.now();
  if (kind !== 'ai') {
    const direct = now - userCmdAt < 5000;
    if (!direct) {
      if (kind === 'chatter' && (inMeeting || now - lastChatter[petId] < chatterGap())) return;
      if (recentLines.some(r => r.petId === petId && r.text === text && now - r.at < 10 * 60000)) return;
    }
    if (queues[petId].length) return;
    const cur = bubbles[petId];
    if (cur) {
      if (!direct || cur._kind === 'ai') return;   // don't talk over a real answer
      queues[petId].push({ text, ...opts, kind });     // replace the small talk that's showing
      cur._close();
      return;
    }
    lastChatter[petId] = now;
    recentLines.push({ petId, text, at: now }); if (recentLines.length > 30) recentLines.shift();
  } else if (queues[petId].length > 6) queues[petId].shift(); // a flood of answers: drop the oldest waiting one
  queues[petId].push({ text, ...opts, kind });
  if (!bubbles[petId]) nextBubble(petId);
}

function nextBubble(petId) {
  const item = queues[petId].shift();
  if (!item) { bubbles[petId] = null; return; }
  if (!World.pets[petId]) { queues[petId].length = 0; bubbles[petId] = null; return; }
  const el = document.createElement('div');
  el.className = `bubble ui ${petId}`;
  el.innerHTML = `<div class="who">${esc(nameOf(petId))}</div><div class="txt" dir="auto">${esc(item.text)}</div>`;
  if (item.details) {
    const more = document.createElement('div');
    more.className = 'details';
    more.innerHTML = md(item.details);
    const bar = document.createElement('div');
    bar.className = 'row';
    bar.innerHTML = '<button class="mini" data-a="toggle">More ▾</button><button class="mini" data-a="copy">Copy</button>';
    el.append(bar, more);
    bar.addEventListener('click', e => {
      const a = e.target.dataset.a;
      if (a === 'toggle') { el.classList.toggle('open'); e.target.textContent = el.classList.contains('open') ? 'Less ▴' : 'More ▾'; }
      if (a === 'copy') { navigator.clipboard.writeText(item.details); e.target.textContent = 'Copied ✓'; }
    });
    more.addEventListener('click', e => { const u = e.target.dataset?.url; if (u) window.pets.action('open', u); });
    if (item.details.length < 220) el.classList.add('open'), bar.firstChild.textContent = 'Less ▴';
  }
  if (item.offer) {
    const b = document.createElement('button');
    b.className = 'offer'; b.textContent = item.offerLabel || 'Help me';
    b.onclick = () => { close(); if (item.offer === '__briefing__') window.pets.action('briefing'); else window.pets.chat(item.offer, petId, !!item.offerScreen); };
    el.append(b);
  }
  const x = document.createElement('button');
  x.className = 'x'; x.textContent = '×'; x.title = 'Close';
  x.onclick = () => close();
  el.append(x);
  layer.append(el);
  bubbles[petId] = el;
  const sticky = item.details || item.offer || item.sticky;
  const small = item.kind !== 'ai';
  if (small) el.classList.add('small');
  el._kind = item.kind;
  el._close = () => close();
  // answers stay long enough to read (6s + reading time, cap 40s; with details/buttons 2 min);
  // small talk is short. Hovering pauses the timer; × closes.
  const ms = small ? Math.min(7000, 3000 + item.text.length * 50) : sticky ? 120000 : Math.min(40000, 6000 + item.text.length * 90);
  let timer = setTimeout(close, ms);
  el.addEventListener('mouseenter', () => clearTimeout(timer));
  el.addEventListener('mouseleave', () => { clearTimeout(timer); timer = setTimeout(close, small ? 2500 : sticky ? 60000 : 8000); });
  function close() {
    clearTimeout(timer);
    if (!el.isConnected) return;
    el.classList.add('bye');
    setTimeout(() => { el.remove(); if (bubbles[petId] === el) nextBubble(petId); }, 180);
  }
  const pet = World.pets[petId];
  if (pet && pet.mode !== 'sleep' && pet.mode !== 'held' && !item.quiet) pet.pose.mouth = 1;
}
World.onSay = (petId, text, kind) => say(petId, text, { kind: kind || 'chatter' });

function setStatus(petId, text) {
  let el = statusEls[petId];
  if (!text) { el?.remove(); delete statusEls[petId]; return; }
  if (!el) { el = statusEls[petId] = document.createElement('div'); el.className = `status ui ${petId}`; layer.append(el); }
  el.innerHTML = `<span class="dots"><i></i><i></i><i></i></span> ${esc(text)}`;
}

// keep bubbles / status / chat glued above heads
World.afterFrame = () => {
  const placed = [];
  // the pet further left stacks first; the other one moves up if their bubbles would overlap
  const order = ['one', 'two'].filter(d => World.pets[d]).sort((a, b) => World.pets[a].x - World.pets[b].x);
  for (const petId of order) {
    const p = World.pets[petId];
    const hx = p.box.headX;
    let top = p.box.headY - 14;
    const els = [statusEls[petId], bubbles[petId], permEls[petId]].filter(Boolean);
    for (let tries = 0; tries < 2; tries++) {
      let t = top;
      const rects = els.map(el => { const r = place(el, hx, t); t = r.top - 6; return r; });
      const hit = rects.find(r => placed.some(q => r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top));
      if (!hit || tries) { placed.push(...rects); break; }
      top = Math.min(...placed.map(q => q.top)) - 8; // go above the other pet's stack
    }
  }
  if (chat.el && chat.petId) { const p = World.pets[chat.petId]; place(chat.el, p.box.headX, p.box.headY - 20 - (bubbles[chat.petId]?.offsetHeight || 0) - 8, true); }
  if (eye.el) { const r = guard(); eye.el.style.transform = `translate(${r.x - r.dir * 36 - 8}px, ${GROUND() - r.y - 18}px)`; }
};

function place(el, x, bottomY, wide) {
  const w = el.offsetWidth, h = el.offsetHeight;
  const left = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2));
  const top = Math.max(8, bottomY - h);
  el.style.transform = `translate(${left}px, ${top}px)`;
  return { left, top, right: left + w, bottom: top + h };
}

// ---------- permission cards ----------
// One card per petId on screen; extra requests wait their turn (before, a second request replaced the
// first card and the first one could never be answered, stalling the task for 5 minutes).
const permEls = {};
const permWaiting = { one: [], two: [] };
function askPerm(req) {
  if (permEls[req.petId]) { permWaiting[req.petId].push(req); return; }
  showPerm(req);
}
function showPerm({ id, petId, summary, reason, risk }) {
  const el = document.createElement('div');
  el.className = `perm ui ${petId} risk-${risk}`;
  el.innerHTML = `<div class="who">${esc(nameOf(petId))} ${risk === 'high' ? '⚠️' : '🐾'}</div>
    <div class="txt">Can I <b dir="auto">${esc(summary)}</b>?</div>
    <div class="why">${esc(reason)}</div>
    <div class="row"><button data-a="once" class="yes">Allow</button><button data-a="task">Allow for this task</button><button data-a="deny" class="no">No</button></div>`;
  el.addEventListener('click', e => {
    const a = e.target.dataset.a;
    if (!a) return;
    window.pets.answer(id, a);
    if (a === 'deny') { userAsked(); sayLine(World.pets[petId], 'deny', { quiet: true, kind: 'react' }); }
  });
  el.dataset.id = id;
  permEls[petId] = el;
  layer.append(el);
  World.pets[petId].setMode('beg', 999);
}
function closePerm(id) {
  for (const petId of Object.keys(permWaiting)) permWaiting[petId] = permWaiting[petId].filter(r => r.id != id);
  for (const petId of Object.keys(permEls)) {
    if (permEls[petId]?.dataset.id == id) {
      permEls[petId].remove(); delete permEls[petId];
      const next = permWaiting[petId].shift();
      if (next) showPerm(next); else World.pets[petId].setMode('sit', 2);
    }
  }
}

// ---------- chat ----------
const chat = { el: null, petId: null, withScreen: false };
function openChat(petId = 'one', withScreen = false) {
  if (!World.pets[petId]) petId = 'one';
  if (!World.pets[petId]) return;
  closeMenu();
  if (chat.el) chat.el.remove();
  chat.petId = petId; chat.withScreen = withScreen;
  const el = document.createElement('div');
  el.className = `chat ui ${petId}`;
  el.innerHTML = `
    <div class="chat-head"><b>${esc(nameOf(petId))}</b>
      <span class="hint">Tasks, files, writing, errors</span>
      <span style="flex:1"></span><button class="more" title="Shortcuts">⋯</button>${World.pets[petId].other ? '<button class="swap" title="Talk to the other one">⇄</button>' : ''}<button class="x">×</button></div>
    <div class="chips">
      <button data-q="briefing">☀️ Briefing</button>
      <button data-q="screen">🖥️ What's on my screen?</button>
      <button data-q="memory">🧠 Search memory</button>
      <button data-q="projects">📁 Projects</button>
      <button data-q="handoff">🤝 Handoff</button>
      <button data-q="today">🗓️ Today</button>
    </div>
    <div class="inrow">
      <button class="cam ${withScreen ? 'on' : ''}" title="Include a screenshot of your screen">📷</button>
      <textarea rows="1" dir="auto" placeholder="Ask ${esc(nameOf(petId))} anything"></textarea>
      <button class="send" title="Send (Enter)">➤</button>
    </div>
    <div class="kbd">Enter to send · Shift+Enter new line · 📷 adds your screen · Esc closes</div>
    <div class="foot"><span class="busy"></span><button class="stop">■ Stop</button></div>`;
  layer.append(el);
  chat.el = el;
  const ta = $('textarea', el);
  const cam = $('.cam', el);
  const updateBusy = () => { el.classList.toggle('is-busy', World.busy); };
  updateBusy();
  cam.onclick = () => { chat.withScreen = !chat.withScreen; cam.classList.toggle('on', chat.withScreen); ta.focus(); };
  $('.x', el).onclick = closeChat;
  $('.more', el).onclick = () => el.classList.toggle('show-chips');
  if ($('.swap', el)) $('.swap', el).onclick = () => openChat(World.pets[petId].other.id, chat.withScreen);
  $('.stop', el).onclick = () => window.pets.action('stop');
  $('.send', el).onclick = send;
  ta.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
    if (e.key === 'Escape') closeChat();
  });
  ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; });
  $('.chips', el).addEventListener('click', e => {
    const q = e.target.dataset.q;
    if (!q) return;
    if (q === 'briefing') { closeChat(); window.pets.action('briefing'); }
    if (q === 'screen') { closeChat(); window.pets.chat('What\'s on my screen? Help me with whatever I\'m doing — explain errors, suggest next step. Keep it short.', petId, true); }
    if (q === 'memory') openMemory();
    if (q === 'projects') openProjects(petId);
    if (q === 'handoff') { closeChat(); window.pets.action('handoff'); }
    if (q === 'today') openToday();
  });
  window.pets.focus();
  setTimeout(() => ta.focus(), 30);
  const p = World.pets[petId];
  if (p.mode === 'sleep') { p.setMode('sit', 3); sayLine(p, 'wake'); }
  else p.setMode('sit', 999);
  function send() {
    const text = ta.value.trim();
    if (!text) return;
    ta.value = '';
    if (localCommand(text, petId)) { closeChat(); return; }
    window.pets.chat(text, petId, chat.withScreen);
    closeChat();
  }
}
function closeChat() {
  if (!chat.el) return;
  chat.el.remove(); chat.el = null;
  const p = World.pets[chat.petId];
  if (p && p.mode === 'sit' && p.modeDur === 999) p.setMode('sit', 2);
  chat.petId = null;
  window.pets.blur();
}

// ---------- pet action menu ----------
let menuEl = null;
function openMenu(petId, x, y) {
  closeMenu();
  const items = [
    ['💬', 'Talk', () => openChat(petId)],
    ['🖥️', 'Screen', () => openChat(petId, true)],
    ['🗓️', 'Today', () => openToday()],
    ['📁', 'Projects', () => openProjects(petId)],
    [World.pets[petId].look.treat, 'Treat', () => giveTreat(petId)],
    ['🎾', 'Ball', () => { throwBall(x, y - 30, rand(-500, 500), -rand(350, 600)); sayLine(World.pets[petId], 'ball', { kind: 'react' }); }],
    ['✨', 'Tricks', () => openTricks(petId, x, y)],
    ['⚙️', 'Settings', () => openSettings()],
  ];
  menuEl = document.createElement('div');
  menuEl.className = `menu ui ${petId}`;
  menuEl.innerHTML = `<div class="menu-title"><span>${esc(nameOf(petId))}${settings.focus ? ' <em class="tag">focus</em>' : ''}</span>${statsLine(petId)}</div>` + items.map((it, i) => `<button data-i="${i}" title="${it[1]}"><span>${it[0]}</span>${it[1]}</button>`).join('') + '<div class="keyhint">arrows · Enter · Esc</div>';
  menuEl.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const it = items[b.dataset.i]; closeMenu(); userAsked(); it[2](); });
  layer.append(menuEl);
  keyNav(menuEl);
  // sit above anything this pet is already saying, not on top of it
  const stackTop = Math.min(y, ...[bubbles[petId], statusEls[petId], permEls[petId]].filter(Boolean).map(el => el.getBoundingClientRect().top + 14));
  const w = menuEl.offsetWidth, h = menuEl.offsetHeight;
  menuEl.style.transform = `translate(${Math.max(8, Math.min(innerWidth - w - 8, x - w / 2))}px, ${Math.max(8, stackTop - h - 20)}px)`;
}
function statsLine(petId) {
  const s = World.pets[petId].stats;
  const bar = (v, c, label) => `<i title="${label} ${Math.round(v)}%"><b style="width:${Math.max(6, Math.min(100, v))}%;background:${c}"></b></i>`;
  return `<span class="stats">${bar(s.happiness, '#f15bb5', 'Happy')}${bar(s.energy, '#00bbf9', 'Energy')}${bar(100 - s.hunger, '#f9a03f', 'Full')}</span>`;
}
function closeMenu() {
  if (!menuEl) return;
  const hadFocus = menuEl.contains(document.activeElement);
  menuEl.remove(); menuEl = null;
  if (hadFocus && !document.querySelector('.panel, .chat')) window.pets.blur();
}

/** Keyboard control for menus/panels: arrows move between buttons, Enter/Space picks, Esc closes. */
function keyNav(el, { focusFirst = true } = {}) {
  window.pets.focus();
  const btns = () => [...el.querySelectorAll('button:not(.x):not([disabled])')].filter(b => b.offsetParent);
  el.addEventListener('keydown', e => {
    const list = btns();
    const i = list.indexOf(document.activeElement);
    const box = document.activeElement?.parentElement;
    const gs = box && getComputedStyle(box);
    const cols = gs && gs.display === 'grid' ? gs.gridTemplateColumns.split(' ').length : 1; // up/down jump a whole row in grids
    let n = null;
    if (e.key === 'ArrowDown') n = i < 0 ? 0 : Math.min(list.length - 1, i + cols);
    else if (e.key === 'ArrowUp') n = i < 0 ? 0 : Math.max(0, i - cols);
    else if (e.key === 'ArrowRight') n = i < 0 ? 0 : (i + 1) % list.length;
    else if (e.key === 'ArrowLeft') n = i < 0 ? 0 : (i - 1 + list.length) % list.length;
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = list.length - 1;
    else if (e.key === 'Escape') { e.preventDefault(); if (el === menuEl) closeMenu(); else { el.remove(); window.pets.blur(); } return; }
    if (n != null && !['INPUT', 'TEXTAREA'].includes(e.target.tagName)) { e.preventDefault(); e.stopPropagation(); list[n]?.focus(); }
  });
  if (focusFirst) setTimeout(() => btns()[0]?.focus({ preventScroll: true }), 30);
}

function openTricks(petId, x, y) {
  const tricks = ['attack', 'sit', 'bark', 'spin', 'jump', 'dance', 'beg', 'play_dead', 'zoomies', 'sprint', 'stalk', 'howl', 'highfive', 'sneeze', 'sleep'];
  const icon = { attack: '⚔️ ', sprint: '💨 ', stalk: '🐾 ', sneeze: '🤧 ' };
  menuEl = document.createElement('div');
  menuEl.className = `menu ui ${petId}`;
  menuEl.innerHTML = `<div class="menu-title">Tricks</div>` + tricks.map(t => `<button data-t="${t}">${icon[t] || ''}${t.replace('_', ' ')}</button>`).join('');
  menuEl.addEventListener('click', e => { const t = e.target.closest('button')?.dataset.t; if (!t) return; closeMenu(); userAsked(); doTrick(petId, t); });
  layer.append(menuEl);
  keyNav(menuEl);
  const w = menuEl.offsetWidth, h = menuEl.offsetHeight;
  menuEl.style.transform = `translate(${Math.max(8, Math.min(innerWidth - w - 8, x - w / 2))}px, ${Math.max(8, y - h - 20)}px)`;
}

function doTrick(petId, t) {
  const p = World.pets[petId];
  if (p.calm && ['play_dead', 'dance', 'zoomies'].includes(t) && Math.random() < 0.3) {
    sayLine(p, 'refuse');
    return setTimeout(() => p.trick(t), 1500);
  }
  if (t === 'attack' && can('attack-say-' + petId, 20000)) sayLine(p, 'attack', { kind: 'react' });
  p.trick(t);
  if (t === 'highfive') setTimeout(() => { spawn('star', p.box.headX, p.box.headY); sayLine(p, 'highfive'); }, 700);
  if (t === 'play_dead') sayLine(p, 'dead');
}

// ---------- projects / memory / bones panels ----------
function panel(title, html, cls = '') {
  document.querySelector('.panel')?.remove();
  closeMenu();
  const el = document.createElement('div');
  el.className = 'panel ui ' + cls;
  el.innerHTML = `<div class="panel-head"><b>${title}</b><button class="x">×</button></div><div class="panel-body">${html}</div>`;
  $('.x', el).onclick = () => { el.remove(); window.pets.blur(); };
  layer.append(el);
  keyNav(el, { focusFirst: !el.querySelector('input, textarea') });
  return el;
}

function openProjects(petId) {
  closeChat();
  const el = panel('📁 Projects', `<div class="grid">${(state.projects || []).map(n => `<button data-p="${esc(n)}">${esc(n)}</button>`).join('')}</div>
    <p class="muted">Opens the folder in VS Code, the live site, and reports its git status. Edit the list from the tray menu.</p>`);
  el.addEventListener('click', e => { const n = e.target.dataset.p; if (n) { el.remove(); window.pets.blur(); window.pets.chat('open ' + n, guard().id); } });
}

function openMemory() {
  closeChat();
  const el = panel('🧠 Search past AI work (grok-hq)', `<div class="inrow"><input dir="auto" placeholder="Search past work from Claude, Codex, Cursor, Grok…"><button class="send">Search</button></div><pre class="results muted">Type and press Enter.</pre>
    <p class="muted">Needs grok-hq, a free tool that searches your work across AI apps. You can also just ask in chat.</p>`, 'wide');
  const inp = $('input', el), out = $('.results', el);
  const go = async () => {
    if (!inp.value.trim()) return;
    out.textContent = 'Searching…';
    World.pets.one.setMode('sniff', 4);
    out.textContent = await window.pets.grokSearch(inp.value.trim());
  };
  $('.send', el).onclick = go;
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  setTimeout(() => inp.focus(), 30);
}

// ---------- Today: what your pet saw you do (from screen glances), plus briefing / recap ----------
async function openToday() {
  closeChat();
  const all = await window.pets.getActivity();
  const today = new Date().toDateString();
  const items = all.filter(a => new Date(a.at).toDateString() === today);
  const t = ms => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const list = items.length
    ? `<ol class="timeline">${items.slice(0, 80).map(a => `<li><time>${t(a.at)}</time><span dir="auto">${esc(a.seen)}</span></li>`).join('')}</ol>`
    : `<p class="muted">Nothing yet today. Your pet notes what you're doing each time it glances at your screen${settings.watch ? '' : ' (watching is off: turn it on in ⚙️ Settings)'}.</p>`;
  const el = panel('🗓️ Today', `<div class="actions">
      <button data-a="brief">☀️ Briefing</button><button data-a="recap">📝 Recap my day</button><button data-a="next">🎯 What next?</button></div>
    ${list}`);
  el.addEventListener('click', e => {
    const a = e.target.closest('button')?.dataset.a;
    if (!a) return;
    el.remove(); window.pets.blur();
    if (a === 'brief') window.pets.action('briefing');
    if (a === 'recap') window.pets.chat(`Recap my day so far from this timeline of what you saw me doing (times are local). Group by project, say what got done and what looks unfinished. Bubble: one line. Details after ---.\n\n${items.slice().reverse().map(x => `${t(x.at)} ${x.seen}`).join('\n')}`, helper().id);
    if (a === 'next') window.pets.chat('Based on what I worked on today, my projects, and anything pending (git status of my project folders, grok-hq inbox), what are the 3 most useful things to do next? Be brief.', guard().id);
  });
}

// ---------- Settings: size, chattiness, focus, watching ----------
function openSettings() {
  closeChat();
  const seg = (key, opts) => `<div class="seg" data-k="${key}">${opts.map(([v, label]) => `<button data-v="${v}" class="${settings[key] === v ? 'on' : ''}">${label}</button>`).join('')}</div>`;
  const tog = (key, label, hint) => `<label class="tog"><input type="checkbox" data-k="${key}" ${settings[key] !== false && settings[key] ? 'checked' : ''}><span>${label}<small>${hint}</small></span></label>`;
  const el = panel('⚙️ Settings', `
    <div class="field"><b>Size</b>${seg('size', [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']])}</div>
    <div class="field"><b>Chattiness</b>${seg('chatty', [['silent', 'Silent'], ['quiet', 'Quiet'], ['normal', 'Normal']])}</div>
    ${tog('focus', 'Focus mode', 'No small talk. Only errors, risks and answers.')}
    ${tog('watch', 'Watch my screen', 'Look only. Skips private windows.')}
    ${tog('ccAlerts', 'Claude Code alerts', 'Tell me when a session finishes or asks me something.')}
    ${tog('onTop', 'Always on top', 'Stay above other windows.')}
    <div class="actions"><button data-a="create">🎨 Change my pet</button><button data-a="bones">🦴 Bones</button><button data-a="memory">🧠 Memory</button><button data-a="new">🧹 New chat</button><button data-a="hide">🙈 Hide 1 h</button></div>`);
  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const k = b.parentElement?.dataset.k;
    if (k) { window.pets.setSetting(k, b.dataset.v); b.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); return; }
    const a = b.dataset.a;
    if (a === 'create') { el.remove(); openCreator(); }
    if (a === 'bones') openBones();
    if (a === 'memory') openMemory();
    if (a === 'new') { el.remove(); window.pets.action('new-chat'); }
    if (a === 'hide') { el.remove(); window.pets.action('hide', 60); }
  });
  el.addEventListener('change', e => { const k = e.target.dataset.k; if (k) window.pets.setSetting(k, e.target.checked); });
}

const SIZES = { small: 0.6, medium: 0.8, large: 1 };
function applySettings(s) {
  settings = s || settings;
  World.scale = SIZES[settings.size] || 0.6;
}

const BONES = [
  ['first-pet', 'First pet', 'Pet your pet'], ['treat', 'Snack time', 'Give a treat'], ['treat-10', 'Food coma', 'Give 10 treats'], ['fetch', 'Good throw', 'Play fetch'],
  ['pet-100', 'Best friends', 'Pet 100 times'], ['dnd', 'Do not disturb', 'Pet a sleeping pet'], ['shake', 'Dizzy', 'Shake it while holding it'], ['click-spam', 'Too many clicks', 'Click a lot, quickly'],
  ['good', 'Who\'s good?', 'Ask the big question'], ['walkies', 'Walkies!', 'Say the magic word'], ['squirrel', 'SQUIRREL!', '…'], ['bath', 'Bath time', 'Say the forbidden word'],
  ['vet', 'The V-word', 'Another forbidden word'], ['rm-rf', 'Guard duty', 'Type something dangerous'], ['konami', 'Super pet', '↑↑↓↓←→←→BA'], ['42', 'The answer', 'Ask about life, the universe…'],
  ['love', 'Love', 'Tell it how you feel'], ['hack', 'Hacker', 'Say 1337 or hack'], ['coffee', 'Barista', 'Ask for coffee'], ['birthday', 'Happy birthday', 'Tell it it\'s your special day'],
  ['goodnight', 'Tucked in', 'Wish it good night'], ['moonwalk', 'Smooth criminal', 'Ask for a famous dance'], ['cheese', 'Family photo', 'Say cheese'], ['rain', 'Rainy day', 'Talk about the weather'],
  ['attack', 'Sic \'em', 'Teach it a brave trick'], ['summon', 'Come here!', 'Call it with a hotkey'], ['sit-ar', 'بيفهم عربي', 'Give a command in Arabic'], ['night-owl', 'Night owl', 'Visit after midnight'],
  ['wish', 'Make a wish', 'Be here at 11:11'], ['butterfly', 'Butterfly', 'Wait for a rare visitor'], ['victory', 'Victory dance', 'Successful deploy'], ['makeover', 'Makeover', 'Change your pet in the creator'], ['bones', 'Collector', 'Open this panel'],
];
function findBone(id) {
  if (!state || state.bones.some(b => b.id === id)) return;
  const b = BONES.find(x => x[0] === id);
  if (!b) return;
  state.bones.push({ id, name: b[1] });
  window.pets.saveState({ bone: { id, name: b[1] } });
  toast(`🦴 Bone found: <b>${esc(b[1])}</b> (${state.bones.length}/${BONES.length})`);
}
function openBones() {
  findBone('bones');
  closeChat();
  const found = new Set(state.bones.map(b => b.id));
  const days = Math.max(1, Math.round((Date.now() - new Date(state.firstMet)) / 86400000));
  panel(`🦴 Bones collected: ${found.size}/${BONES.length}`, `<div class="bones">${BONES.map(([id, name, hint]) =>
    `<div class="bone ${found.has(id) ? 'got' : ''}"><span>${found.has(id) ? '🦴' : '❔'}</span><b>${found.has(id) ? esc(name) : '???'}</b><small>${esc(hint)}</small></div>`).join('')}</div>
    <p class="muted">Together for ${days} day${days > 1 ? 's' : ''} · ${allPets().map(p => `${esc(p.cfg.name)}: ${p.stats.treats} treats, ${p.stats.pets} pets`).join(' · ')}</p>`, 'wide');
}

function toast(html) {
  const el = document.createElement('div');
  el.className = 'toast ui'; el.innerHTML = html;
  const n = document.querySelectorAll('.toast:not(.bye)').length; // stack, don't overlap
  if (n) el.style.marginTop = `${n * 52}px`;
  layer.append(el);
  setTimeout(() => el.classList.add('bye'), 4200);
  setTimeout(() => el.remove(), 4600);
}

// ---------- treats / petting ----------
function giveTreat(id) { dropTreat(id); }
World.onTreat = p => {
  // one thank-you a minute; extra treats just get crumbs and hearts
  if (can('treat-say-' + p.id, 60000)) sayLine(p, 'treat', { kind: 'react' });
  else spawn('heart', p.box.headX, p.box.headY);
  findBone('treat');
  if (allPets().reduce((n, q) => n + q.stats.treats, 0) >= 10) findBone('treat-10');
  saveStats();
};
World.onFull = p => { if (can('full-' + p.id, 5 * 60000)) sayLine(p, 'full', { kind: 'react' }); };
World.onFetch = p => {
  findBone('fetch');
  // ball chatter never interrupts a conversation or a task
  if (!chat.el && !World.busy && !allPets().some(q => bubbles[q.id]) && can('fetchsay', 2 * 60000)) sayLine(p, 'fetch');
};

function petIt(p) {
  p.stats.pets++; p.stats.happiness = Math.min(100, p.stats.happiness + 3);
  spawn('heart', p.box.headX + rand(-10, 10), p.box.headY);
  findBone('first-pet');
  if (p.stats.pets >= 100) findBone('pet-100');
  if (p.mode === 'sleep') { findBone('dnd'); if (can('dnd-' + p.id, 5 * 60000)) sayLine(p, 'asleep', { kind: 'react' }); saveStats(); return; }
  // petting is mostly hearts and a happy face; a line at most every 45 s
  if (Date.now() - p.lastPetSay > 45000) { p.lastPetSay = Date.now(); sayLine(p, p.stats.pets % 10 === 0 ? 'petLots' : 'pet', { kind: 'react' }); }
  if (!p.calm && Math.random() < 0.2) p.setMode('wag', 2);
  saveStats();
}

let saveT = 0;
function saveStats() {
  clearTimeout(saveT);
  saveT = setTimeout(() => window.pets.saveState({ pets: Object.fromEntries(allPets().map(p => [p.id, p.stats])) }), 1500);
}
setInterval(saveStats, 60000);

// ---------- mouse: hover capture, click, pet, drag, throw ----------
let captured = false;
const drag = { pet: null, ball: false, startX: 0, startY: 0, moved: false, lastX: 0, lastY: 0, vx: 0, vy: 0, flips: 0, lastSign: 0, t0: 0 };
const clicks = [];

function overInteractive(x, y) {
  const el = document.elementFromPoint(x, y);
  if (el && el.closest('.ui')) return true;
  if (Object.values(World.pets).some(p => p.hit(x, y))) return true;
  const b = World.ball;
  if (b && !b.owner && Math.hypot(b.x - x, b.y - y) < 18) return true;
  return false;
}
function setCapture(on) { if (on !== captured) { captured = on; window.pets.captureMouse(on); } }

addEventListener('mousemove', e => {
  const m = World.mouse;
  m.vx = e.clientX - m.x; m.x = e.clientX; m.y = e.clientY;
  if (drag.pet || drag.ball) {
    const dx = e.clientX - drag.lastX, dy = e.clientY - drag.lastY;
    drag.vx = dx * 60; drag.vy = dy * 60; drag.lastX = e.clientX; drag.lastY = e.clientY;
    if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 6) {
      drag.moved = true;
      if (drag.pet) { drag.pet.setMode('held', 999); if (can('pickup-' + drag.pet.id, 30000)) sayLine(drag.pet, 'pickup', { kind: 'react' }); closeMenu(); }
    }
    if (drag.moved && drag.pet) {
      const p = drag.pet;
      p.x = e.clientX; p.y = Math.max(0, GROUND() - e.clientY - 55); p.vy = 0;
      const sign = Math.sign(dx);
      if (sign && sign !== drag.lastSign && Math.abs(dx) > 8) { drag.flips++; drag.lastSign = sign; }
      if (drag.flips > 10 && Date.now() - drag.t0 < 3000) { p.dizzyT = 3; findBone('shake'); spawn('star', p.box.headX, p.box.headY); spawn('star', p.box.headX + 10, p.box.headY); drag.flips = 0; if (can('dizzy-' + p.id, 30000)) sayLine(p, 'dizzy', { kind: 'react' }); }
    }
    if (drag.ball && World.ball) { World.ball.x = e.clientX; World.ball.y = e.clientY; }
    return;
  }
  setCapture(overInteractive(e.clientX, e.clientY));
  // petting = rubbing the mouse over a pet
  for (const p of Object.values(World.pets)) {
    if (p.hit(e.clientX, e.clientY)) {
      p.rub += Math.abs(m.vx);
      p.rubbing = 1;
      if (p.rub > 260) { p.rub = 0; petIt(p); }
    } else { p.rub = Math.max(0, p.rub - 4); p.rubbing = 0; }
  }
});

addEventListener('mousedown', e => {
  if (e.target.closest('.ui')) return;
  const x = e.clientX, y = e.clientY;
  const b = World.ball;
  if (b && !b.owner && Math.hypot(b.x - x, b.y - y) < 18) { Object.assign(drag, { ball: true, startX: x, startY: y, lastX: x, lastY: y, moved: false }); b.held = true; return; }
  const pet = Object.values(World.pets).find(p => p.hit(x, y));
  if (pet) Object.assign(drag, { pet, startX: x, startY: y, lastX: x, lastY: y, moved: false, flips: 0, t0: Date.now(), button: e.button });
  else { closeMenu(); }
});

addEventListener('mouseup', e => {
  if (drag.ball) {
    const b = World.ball;
    if (b) { b.held = false; b.vx = Math.max(-1500, Math.min(1500, drag.vx)); b.vy = Math.max(-1500, Math.min(1500, drag.vy)); throwBall(b.x, b.y, b.vx, b.vy); }
    drag.ball = false;
    return;
  }
  const p = drag.pet;
  drag.pet = null;
  if (!p) return;
  if (drag.moved) { p.vy = Math.max(-200, -drag.vy * 0.5); p.setMode('fall', 999); if (p.y < 2) p.landed(); return; }
  // a click
  userAsked();
  clicks.push({ id: p.id, t: Date.now() });
  while (clicks.length && Date.now() - clicks[0].t > 4000) clicks.shift();
  if (clicks.filter(c => c.id === p.id).length >= 7) { clicks.length = 0; closeMenu(); findBone('click-spam'); sayLine(p, 'clickSpam'); p.setMode('bark', 1.5); return; }
  if (menuEl && menuEl.classList.contains(p.id)) { closeMenu(); return; }
  openMenu(p.id, e.clientX, GROUND() - p.y - p.box.height);
});
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('dblclick', e => {
  const p = Object.values(World.pets).find(d => d.hit(e.clientX, e.clientY));
  if (p) { closeMenu(); openChat(p.id); }
});

// ---------- local commands & word easter eggs (answered without AI) ----------
const AR_TRICKS = { 'اقعد': 'sit', 'اقعدي': 'sit', 'نام': 'sleep', 'ارقص': 'dance', 'لف': 'spin', 'كفك': 'highfive', 'هات': 'beg', 'نط': 'jump', 'اتنطط': 'jump' };
const TRICK_WORDS = { sit: 'sit', 'lie down': 'lie', down: 'lie', speak: 'bark', bark: 'bark', meow: 'bark', spin: 'spin', 'roll over': 'spin', jump: 'jump', dance: 'dance', beg: 'beg', 'play dead': 'play_dead', bang: 'play_dead', 'high five': 'highfive', paw: 'highfive', sleep: 'sleep', howl: 'howl', zoomies: 'zoomies', sniff: 'sniff', sprint: 'sprint', run: 'sprint', sneeze: 'sneeze' };
const EGGS = [
  [/^(attack|sic( '?em| it)?|get (it|him|them)|هجوم|امسك)$/, 'attack', p => doTrick(p.id, 'attack')],
  [/^(come|here|come here|تعالى|تعالا)$/, 'summon', p => summonTo(p.id, World.mouse.x > 0 ? World.mouse.x : innerWidth / 2, false)],
  [/^((today )?(it'?s|its) my (birthday|bday)|(النهارده )?عيد ميلادي)$/, 'birthday', p => { confetti(innerWidth / 2, GROUND() - 120, 120); allPets().forEach(q => q.trick('dance')); sayBoth(p, 'birthday'); }],
  [/^(good ?night|gn|تصبح على خير)$/, 'goodnight', p => { sayBoth(p, 'night'); allPets().forEach(q => q.goNap()); }],
  [/^(moonwalk|billie jean|smooth criminal)$/, 'moonwalk', p => p.setMode('moonwalk', 4)],
  [/^(say cheese|cheese|photo|selfie|صورة)$/, 'cheese', p => {
    const cx = World.mouse.x > 0 ? World.mouse.x : innerWidth / 2;
    allPets().forEach((q, i) => q.walkTo(cx + (i ? 45 : -45), 160, 'sit'));
    setTimeout(() => { const f = document.createElement('div'); f.className = 'flash'; document.body.append(f); setTimeout(() => f.remove(), 450); sayBoth(p, 'cheese'); }, 2200);
  }],
  [/^(rain|it'?s raining|rainy day|مطر|بتمطر|الدنيا بتمطر)$/, 'rain', p => {
    for (let i = 0; i < 40; i++) setTimeout(() => World.particles.push({ kind: 'emoji', x: rand(0, innerWidth), y: GROUND() - rand(200, 420), vx: 0, vy: 260, life: 0.9, t: 0, text: '💧' }), i * 60);
    sayBoth(p, 'rain'); allPets().forEach(q => q.setMode('lie', 4));
  }],
  [/who'?s (a )?good|مين الشاطر/, 'good', p => { sayBoth(p, 'good'); allPets().forEach(q => q.trick('wag')); }],
  [/^walk(ies)?$|^تمشية$/, 'walkies', p => { allPets().forEach(q => q.trick('walkies')); sayBoth(p, 'walk'); }],
  [/^squirrel!*$|^سنجاب$/, 'squirrel', p => { spawn('emoji', innerWidth - 40, GROUND() - 30, '🐿️'); if (!p.calm) p.setMode('zoomies', 5); sayBoth(p, 'squirrel'); }],
  [/^(bath|bath time|حمام|استحمى)$/, 'bath', p => { sayBoth(p, 'bath'); hideAll(9000); }],
  [/^(vet|the vet|بيطري)$/, 'vet', p => { allPets().forEach(q => q.trick('play_dead')); sayBoth(p, 'vet'); }],
  [/rm\s+-rf|format c:|drop table|force push/, 'rm-rf', p => { const g = guard() || p; g.setMode('bark', 2.5); sayLine(g, 'danger'); }],
  [/^42$|^meaning of life$/, '42', p => say(p.id, '42.')],
  [/^i love (you|u)$|^بحبك$/, 'love', p => { for (let i = 0; i < 16; i++) setTimeout(() => spawn('heart', p.box.headX + rand(-30, 30), p.box.headY), i * 80); sayBoth(p, 'love'); }],
  [/^(1337|hack|hacker|matrix)$/, 'hack', p => { World.accessories[p.id].glasses = true; sayLine(p, 'hack'); setTimeout(() => { World.accessories[p.id].glasses = false; }, 30000); }],
  [/^(coffee|tea|قهوة|شاي)$/, 'coffee', p => { World.accessories[p.id].item = '☕'; sayLine(p, 'coffee'); setTimeout(() => { World.accessories[p.id].item = null; }, 15000); }],
];
/** True when the message was a game or trick, so it never costs a Claude request. */
function localCommand(raw, id) {
  userAsked();
  const t = raw.trim().toLowerCase().replace(/[!?.،؟]+$/g, '');
  const p = World.pets[id];
  const egg = EGGS.find(([re]) => re.test(t));
  // the dangerous-command joke must not swallow a real question about it
  if (egg && !(egg[1] === 'rm-rf' && t.split(/\s+/).length > 4)) { findBone(egg[1]); egg[2](p); return true; }
  if (AR_TRICKS[t]) { findBone('sit-ar'); p.trick(AR_TRICKS[t]); return true; }
  if (Object.hasOwn(TRICK_WORDS, t)) { doTrick(id, TRICK_WORDS[t]); return true; }
  if (/^(treat|snack|food|أكل)$/.test(t)) { giveTreat(id); return true; }
  if (/^(ball|fetch|كورة)$/.test(t)) { throwBall(World.mouse.x > 0 ? World.mouse.x : innerWidth / 2, 100, rand(-400, 400), -300); return true; }
  if (/^(bones|achievements)$/.test(t)) { openBones(); return true; }
  if (/^(help|commands)$/.test(t)) { say(id, `Ask me anything, or try: sit, treat, ball, attack, dance, play dead, walkies. Ctrl+Alt+1 calls me over. There are ${BONES.length} hidden bones to find 🦴`, { sticky: true }); return true; }
  if (/^(hide|go away)$/.test(t)) { window.pets.action('hide', 60); return true; }
  return false;
}

function hideAll(ms) {
  for (const p of allPets()) p.setMode('walk', 30, { targetX: -200, speed: 300, then: 'hide' }); // run off-screen
  setTimeout(() => { for (const p of allPets()) { p.x = -40; p.walkTo(rand(innerWidth * 0.5, innerWidth * 0.9), 120); } }, ms);
}

// ---------- "come here" (Ctrl+Alt+1 / Ctrl+Alt+2) ----------
let comeMenu = null;
function summonTo(id, x, openMenuOnArrive = true) {
  const p = World.pets[id];
  if (!p) return;
  findBone('summon');
  if (p.mode === 'sleep') { p.setMode('idle', 0.3); spawn('text', p.box.headX, p.box.headY - 10, '!'); }
  comeMenu = openMenuOnArrive ? id : null;
  closeMenu();
  const tx = clamp(x, 50, innerWidth - 50);
  if (Math.abs(p.x - tx) < 30) { p.dir = World.mouse.x > p.x ? 1 : -1; p.setMode('sit', 999); World.onCome(p); return; }
  p.walkTo(tx + (p.x < tx ? -25 : 25), Math.abs(p.x - tx) > 400 ? 420 : 240, 'come');
  if (can('come-say-' + id, 60000)) sayLine(p, 'come', { kind: 'react' });
}
World.onCome = p => {
  spawn('heart', p.box.headX, p.box.headY);
  if (comeMenu === p.id) { comeMenu = null; openMenu(p.id, p.x, GROUND() - p.y - p.box.height); }
  setTimeout(() => { if (p.mode === 'sit' && p.modeDur === 999) p.setMode('sit', 3); }, 12000); // don't sit there forever
};
window.pets.on('summon', ({ pet, x }) => { userAsked(); summonTo(pet, x); });

// ---------- rare visitor ----------
let nextEvent = Date.now() + rand(15, 35) * 60000;
function worldEvent() {
  if (Date.now() < nextEvent || World.userIdle || World.busy || settings.focus || settings.chatty === 'silent' || inMeeting || chat.el) return;
  nextEvent = Date.now() + rand(25, 60) * 60000;
  if (Math.random() < 0.4) { allPets().forEach(p => p.setMode('zoomies', 4)); return; }
  findBone('butterfly');
  const p = pick(allPets());
  let x = innerWidth + 20, t = 0;
  const iv = setInterval(() => {
    t += 0.016; x -= 3.2;
    World.particles.push({ kind: 'emoji', x, y: GROUND() - 110 - Math.sin(t * 3) * 40, vx: 0, vy: 0, life: 0.05, t: 0, text: '🦋' });
    if (x < -30) clearInterval(iv);
  }, 16);
  setTimeout(() => p.setMode('attack', 12, { flags: { play: true } }), 2600);
  sayLine(p, 'butterfly');
}

// Konami code
const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
let kIdx = 0;
addEventListener('keydown', e => {
  if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;
  kIdx = e.key === KONAMI[kIdx] ? kIdx + 1 : (e.key === KONAMI[0] ? 1 : 0);
  if (kIdx === KONAMI.length) { kIdx = 0; superPets(); }
});
function superPets() {
  findBone('konami');
  for (const p of allPets()) { World.accessories[p.id].cape = true; p.setMode('hero', 8); }
  confetti(innerWidth / 2, GROUND() - 100, 80);
  setTimeout(() => { for (const p of allPets()) { p.setMode('idle', 2); p.y = 150; World.accessories[p.id].cape = false; } }, 8000);
}

// ---------- reactions to what you're doing (local, no AI) ----------
let windowSince = { key: null, t: Date.now() };
function onWindow({ title, process }) {
  inMeeting = /zoom meeting|zoom workplace|microsoft teams|meet\.google|google meet|webex/i.test(`${title} ${process}`);
  const r = REACTIONS.find(x => x.re.test(title) || x.re.test(process));
  const key = r?.kind || process;
  if (key !== windowSince.key) windowSince = { key, t: Date.now() };
  if (!World.pets.one) return;
  if (/vercel|netlify|github actions/i.test(title) && /ready|success|deployed/i.test(title) && can('victory', 120000)) { victory(); return; }
  if (!r || !can('react-' + r.kind, 20 * 60 * 1000) || !can('react-any', 4 * 60 * 1000)) return;
  if (r.kind !== 'error' && Math.random() > 0.4) return;
  const p = r.kind === 'error' ? guard() : pick(allPets());
  sayLine(p, r.kind, r.offer ? { offer: r.offer, offerLabel: 'Help me', offerScreen: true } : {});
  if (r.trick) p.trick(r.trick);
}
function victory() {
  findBone('victory');
  for (const p of allPets()) p.trick('dance');
  confetti(innerWidth / 2, GROUND() - 120, 100);
  sayBoth(helper(), 'win');
}
// long distraction nudge
setInterval(() => {
  const mins = Math.round((Date.now() - windowSince.t) / 60000);
  if (windowSince.key === 'video' && mins > 25 && can('nudge', 30 * 60000)) sayLine(guard(), 'videos', {}, { n: mins });
}, 60000);

// ---------- time ----------
let activeSince = Date.now();
function timeTick() {
  if (!World.pets.one) return;
  const now = new Date(), h = now.getHours();
  if (h === 11 && now.getMinutes() === 11 && can('wish', 3600000)) { // 11:11 → make a wish
    findBone('wish');
    for (let i = 0; i < 12; i++) setTimeout(() => spawn('star', rand(60, innerWidth - 60), GROUND() - rand(120, 300)), i * 150);
  }
  worldEvent();
  if (h === 0) findBone('night-owl');
  if (h >= 2 && h < 5 && !World.userIdle && can('late', 45 * 60000)) sayLine(guard(), 'late');
  // stretch reminder every ~50 min of continuous activity
  if (!World.userIdle && activeSince && Date.now() - activeSince > 50 * 60000 && can('stretch', 50 * 60000)) sayLine(helper(), 'stretch');
  // bored chatter (rare)
  if (!World.userIdle && !World.busy && Math.random() < 0.08 && can('bored', 12 * 60000)) { const p = pick(allPets()); sayLine(p, p.stats.hunger > 70 ? 'hungry' : 'bored'); }
}

function onIdle({ idle }) {
  World.userIdle = idle;
  if (idle) { activeSince = null; for (const p of allPets()) if (!['held', 'hide'].includes(p.mode)) p.goNap(); return; }
  activeSince = Date.now();
  for (const p of allPets()) if (p.mode === 'sleep') p.setMode('idle', 1);
  if (World.pets.one && can('welcome-back', 15 * 60000)) setTimeout(() => { helper().jump(320); sayLine(helper(), 'wake'); }, 400);
}

// ---------- watching indicator ----------
const eye = { el: null };
function setWatching({ state: st }) {
  if (!World.pets.one) return;
  if (!eye.el) { eye.el = document.createElement('div'); eye.el.className = 'eye ui'; eye.el.onclick = () => window.pets.action('toggle-watch'); layer.append(eye.el); }
  eye.el.dataset.state = st;
  eye.el.textContent = st === 'private' ? '🙈' : st === 'off' ? '😴' : '👁️';
  eye.el.title = { on: 'Watching your screen (look only). Click to turn off.', glance: 'Glancing at your screen…', private: 'Private window, not looking', off: 'Not watching. Click to turn on.' }[st] || '';
  if (st === 'glance') guard().pose.ear = 1;
}

// ---------- messages from the main process ----------
window.pets.on('speak', ({ pet, text, details, offer, offerLabel, offerScreen }) => {
  say(pet, text, { details, offer, offerLabel, offerScreen, kind: 'ai' });
  if (/^(done|deployed|all green|it'?s green|success)/i.test(text)) World.pets[pet]?.trick('wag');
});
window.pets.on('emote', ({ pet, action }) => { World.pets[pet]?.trick(action); });
window.pets.on('status', ({ pet, text }) => {
  if (!World.pets[pet]) return;
  setStatus(pet, text);
  World.busy = !!(statusEls.one || statusEls.two);
  chat.el?.classList.toggle('is-busy', World.busy);
  const p = World.pets[pet];
  if (text && !['held', 'beg'].includes(p.mode)) p.setMode(/sniff|search|files/.test(text) ? 'sniff' : 'sit', 4);
});
window.pets.on('perm-ask', ({ pet, ...req }) => askPerm({ ...req, petId: pet }));
window.pets.on('perm-close', ({ id }) => closePerm(id));
window.pets.on('open-chat', ({ withScreen, pet }) => openChat(pet, withScreen));
window.pets.on('create', () => openCreator());
window.pets.on('window', onWindow);
window.pets.on('idle', onIdle);
window.pets.on('watching', setWatching);
window.pets.on('settings', s => { applySettings(s); setWatching({ state: s.watch ? 'on' : 'off' }); });
window.pets.on('point', ({ x, y }) => { spawn('emoji', x, y, '🐾'); });

// ---------- tray icon (paw in your pet's colours) ----------
function drawTrayIcon() {
  const cfg = World.pets.one?.cfg;
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d');
  g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.fillStyle = cfg?.collar || '#0b6b5e';
  const dot = (x, y, r) => { g.beginPath(); g.ellipse(x, y, r, r * 1.15, 0, 0, Math.PI * 2); g.stroke(); g.fill(); };
  dot(16, 21, 8); dot(7, 12, 3.6); dot(13, 7, 3.8); dot(20, 7, 3.8); dot(26, 12, 3.6);
  window.pets.trayIcon(c.toDataURL());
}

/** Shows this pack on screen: pets, colours of their bubbles, tray icon. */
function applyPack(pack) {
  state.pack = pack;
  setPack(pack, state.pets);
  for (const p of allPets()) {
    const c = PetConfig.luma(p.cfg.collar) > 0.6 ? PetConfig.shade(p.cfg.collar, -0.45) : p.cfg.collar; // readable behind white text
    document.documentElement.style.setProperty(`--${p.id}`, c);
  }
  closeMenu();
  if (chat.el && !World.pets[chat.petId]) { chat.el.remove(); chat.el = null; chat.petId = null; }
  drawTrayIcon();
  setWatching({ state: settings.watch ? 'on' : 'off' });
}

function greet(firstEver) {
  if (firstEver) {
    allPets().forEach((p, i) => { p.trick(p.calm ? 'sit' : 'dance'); setTimeout(() => sayLine(p, i ? 'hello' : 'intro', { sticky: true, kind: 'ai' }), 600 + i * 3500); });
    confetti(innerWidth / 2, GROUND() - 120, 100);
    return;
  }
  const last = state.stats.lastSeen ? new Date(state.stats.lastSeen) : null;
  const away = last ? (Date.now() - last) / 3600000 : 0;
  if (away > 20) { sayLine(helper(), 'back', {}, { n: away > 48 ? Math.round(away / 24) + ' days' : Math.round(away) + ' hours' }); helper().trick('zoomies'); }
  else sayLine(pick(allPets()), 'hello');
  const h = new Date().getHours();
  const lastBrief = state.stats.lastBriefing ? new Date(state.stats.lastBriefing).toDateString() : '';
  if (h >= 6 && h < 13 && lastBrief !== new Date().toDateString()) {
    setTimeout(() => say(helper().id, 'Want your morning briefing? Calendar, email and what\'s pending ☀️', { offer: '__briefing__', offerLabel: 'Yes please', kind: 'ai' }), 4000);
  }
}

// ---------- boot ----------
(async () => {
  state = await window.pets.getState();
  applySettings(state.settings);
  startLoop();
  if (state.pack?.length) { applyPack(state.pack); setTimeout(() => greet(false), 1200); }
  else { drawTrayIcon(); openCreator(); }
  setInterval(timeTick, 60000); timeTick();
  window.pets.saveState({ lastSeen: new Date().toISOString() });
  setInterval(() => window.pets.saveState({ lastSeen: new Date().toISOString() }), 5 * 60000);
})();
