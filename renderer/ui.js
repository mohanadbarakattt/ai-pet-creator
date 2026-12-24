// Everything you click and read: bubbles, chat, menus, permission cards, bones, reactions, easter eggs.
/* global World, LINES, REACTIONS, spawn, confetti, throwBall, dropTreat, GROUND, pick, rand, startPets */
const $ = (sel, el = document) => el.querySelector(sel);
const layer = $('#ui');
const NAMES = { raad: 'Raad', spiky: 'Spiky' };
let state = null;
let settings = {};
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
const bubbles = { raad: null, spiky: null };
const queues = { raad: [], spiky: [] };
const statusEls = {};

// Three kinds of speech:
//  'ai'      real answers / alerts from the brain: queued, never dropped.
//  'react'   a reply to something you just did (treat, pet, throw): shown only if that dog is free, never queued.
//  'chatter' things they say on their own: rate-limited, deduped, muted in focus/silent mode and meetings.
// Small talk never waits in a queue, so it can't pile up and loop for minutes.
const recentLines = [];
const lastChatter = { raad: 0, spiky: 0 };
let userCmdAt = 0;           // you just typed a command / clicked a menu item: its replies count as direct
let inMeeting = false;       // Zoom / Teams / Meet in front: stay quiet
const userAsked = () => { userCmdAt = Date.now(); };
function chatterGap() {
  if (settings.focus || settings.chatty === 'silent') return Infinity;
  return settings.chatty === 'quiet' ? 3 * 60000 : 25000;
}
function say(dog, text, opts = {}) {
  if (!text || !queues[dog]) return;
  const kind = opts.kind || 'chatter';
  const now = Date.now();
  if (kind !== 'ai') {
    const direct = now - userCmdAt < 5000;
    if (!direct) {
      if (kind === 'chatter' && (inMeeting || now - lastChatter[dog] < chatterGap())) return;
      if (recentLines.some(r => r.dog === dog && r.text === text && now - r.at < 10 * 60000)) return;
    }
    if (queues[dog].length) return;
    const cur = bubbles[dog];
    if (cur) {
      if (!direct || cur._kind === 'ai') return;   // don't talk over a real answer
      queues[dog].push({ text, ...opts, kind });     // replace the small talk that's showing
      cur._close();
      return;
    }
    lastChatter[dog] = now;
    recentLines.push({ dog, text, at: now }); if (recentLines.length > 30) recentLines.shift();
  } else if (queues[dog].length > 6) queues[dog].shift(); // a flood of answers: drop the oldest waiting one
  queues[dog].push({ text, ...opts, kind });
  if (!bubbles[dog]) nextBubble(dog);
}

function nextBubble(dog) {
  const item = queues[dog].shift();
  if (!item) { bubbles[dog] = null; return; }
  const el = document.createElement('div');
  el.className = `bubble ui ${dog}`;
  el.innerHTML = `<div class="who">${NAMES[dog]}</div><div class="txt" dir="auto">${esc(item.text)}</div>`;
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
    b.onclick = () => { close(); if (item.offer === '__briefing__') window.pets.action('briefing'); else window.pets.chat(item.offer, dog, !!item.offerScreen); };
    el.append(b);
  }
  const x = document.createElement('button');
  x.className = 'x'; x.textContent = '×'; x.title = 'Close';
  x.onclick = () => close();
  el.append(x);
  layer.append(el);
  bubbles[dog] = el;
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
    setTimeout(() => { el.remove(); if (bubbles[dog] === el) nextBubble(dog); }, 180);
  }
  const pet = World.pets[dog];
  if (pet && pet.mode !== 'sleep' && pet.mode !== 'held' && !item.quiet) pet.pose.mouth = 1;
}
World.onSay = (dog, text, kind) => say(dog, text, { kind: kind || 'chatter' });

function setStatus(dog, text) {
  let el = statusEls[dog];
  if (!text) { el?.remove(); delete statusEls[dog]; return; }
  if (!el) { el = statusEls[dog] = document.createElement('div'); el.className = `status ui ${dog}`; layer.append(el); }
  el.innerHTML = `<span class="dots"><i></i><i></i><i></i></span> ${esc(text)}`;
}

// keep bubbles / status / chat glued above heads
World.afterFrame = () => {
  const placed = [];
  // the dog further left stacks first; the other one moves up if their bubbles would overlap
  const order = ['raad', 'spiky'].filter(d => World.pets[d]).sort((a, b) => World.pets[a].x - World.pets[b].x);
  for (const dog of order) {
    const p = World.pets[dog];
    const hx = p.box.headX;
    let top = p.box.headY - 14;
    const els = [statusEls[dog], bubbles[dog], permEls[dog]].filter(Boolean);
    for (let tries = 0; tries < 2; tries++) {
      let t = top;
      const rects = els.map(el => { const r = place(el, hx, t); t = r.top - 6; return r; });
      const hit = rects.find(r => placed.some(q => r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top));
      if (!hit || tries) { placed.push(...rects); break; }
      top = Math.min(...placed.map(q => q.top)) - 8; // go above the other dog's stack
    }
  }
  if (chat.el && chat.dog) { const p = World.pets[chat.dog]; place(chat.el, p.box.headX, p.box.headY - 20 - (bubbles[chat.dog]?.offsetHeight || 0) - 8, true); }
  if (eye.el) { const r = World.pets.raad; eye.el.style.transform = `translate(${r.x - r.dir * 36 - 8}px, ${GROUND() - r.y - 18}px)`; }
};

function place(el, x, bottomY, wide) {
  const w = el.offsetWidth, h = el.offsetHeight;
  const left = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2));
  const top = Math.max(8, bottomY - h);
  el.style.transform = `translate(${left}px, ${top}px)`;
  return { left, top, right: left + w, bottom: top + h };
}

// ---------- permission cards ----------
// One card per dog on screen; extra requests wait their turn (before, a second request replaced the
// first card and the first one could never be answered, stalling the task for 5 minutes).
const permEls = {};
const permWaiting = { raad: [], spiky: [] };
function askPerm(req) {
  if (permEls[req.dog]) { permWaiting[req.dog].push(req); return; }
  showPerm(req);
}
function showPerm({ id, dog, summary, reason, risk }) {
  const el = document.createElement('div');
  el.className = `perm ui ${dog} risk-${risk}`;
  el.innerHTML = `<div class="who">${NAMES[dog]} ${risk === 'high' ? '⚠️' : '🐾'}</div>
    <div class="txt">${dog === 'raad' ? 'Boss, permission to' : 'Can I'} <b dir="auto">${esc(summary)}</b>?</div>
    <div class="why">${esc(reason)}</div>
    <div class="row"><button data-a="once" class="yes">Allow</button><button data-a="task">Allow for this task</button><button data-a="deny" class="no">No</button></div>`;
  el.addEventListener('click', e => {
    const a = e.target.dataset.a;
    if (!a) return;
    window.pets.answer(id, a);
    if (a === 'deny') { userAsked(); say(dog, dog === 'raad' ? 'Understood. Standing down.' : 'Okay okay, I won\'t! 🙈', { quiet: true, kind: 'react' }); }
  });
  el.dataset.id = id;
  permEls[dog] = el;
  layer.append(el);
  World.pets[dog].setMode('beg', 999);
}
function closePerm(id) {
  for (const dog of Object.keys(permWaiting)) permWaiting[dog] = permWaiting[dog].filter(r => r.id != id);
  for (const dog of Object.keys(permEls)) {
    if (permEls[dog]?.dataset.id == id) {
      permEls[dog].remove(); delete permEls[dog];
      const next = permWaiting[dog].shift();
      if (next) showPerm(next); else World.pets[dog].setMode('sit', 2);
    }
  }
}

// ---------- chat ----------
const chat = { el: null, dog: null, withScreen: false };
function openChat(dog = 'spiky', withScreen = false) {
  closeMenu();
  if (chat.el) chat.el.remove();
  chat.dog = dog; chat.withScreen = withScreen;
  const el = document.createElement('div');
  el.className = `chat ui ${dog}`;
  el.innerHTML = `
    <div class="chat-head"><b>${dog === 'raad' ? '🛡️ Raad' : '🎾 Spiky'}</b>
      <span class="hint">${dog === 'raad' ? 'Tasks, projects, deploys, files' : 'Writing, translating, errors, briefing'}</span>
      <span style="flex:1"></span><button class="more" title="Shortcuts">⋯</button><button class="swap" title="Talk to the other one">⇄</button><button class="x">×</button></div>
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
      <textarea rows="1" dir="auto" placeholder="${dog === 'raad' ? 'Orders, boss?' : 'Talk to me, ya basha!'}"></textarea>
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
  $('.swap', el).onclick = () => openChat(dog === 'raad' ? 'spiky' : 'raad', chat.withScreen);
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
    if (q === 'screen') { closeChat(); window.pets.chat('What\'s on my screen? Help me with whatever I\'m doing — explain errors, suggest next step. Keep it short.', 'spiky', true); }
    if (q === 'memory') openMemory();
    if (q === 'projects') openProjects(dog);
    if (q === 'handoff') { closeChat(); window.pets.action('handoff'); }
    if (q === 'today') openToday();
  });
  window.pets.focus();
  setTimeout(() => ta.focus(), 30);
  const p = World.pets[dog];
  if (p.mode === 'sleep') { p.setMode('sit', 3); say(dog, LINES[dog].wake[0]); }
  else p.setMode('sit', 999);
  function send() {
    const text = ta.value.trim();
    if (!text) return;
    ta.value = '';
    if (localCommand(text, dog)) { closeChat(); return; }
    window.pets.chat(text, dog, chat.withScreen);
    closeChat();
  }
}
function closeChat() {
  if (!chat.el) return;
  chat.el.remove(); chat.el = null;
  const p = World.pets[chat.dog];
  if (p && p.mode === 'sit' && p.modeDur === 999) p.setMode('sit', 2);
  chat.dog = null;
  window.pets.blur();
}

// ---------- dog action menu ----------
let menuEl = null;
function openMenu(dog, x, y) {
  closeMenu();
  const items = [
    ['💬', 'Talk', () => openChat(dog)],
    ['🖥️', 'Screen', () => openChat('spiky', true)],
    ['🗓️', 'Today', () => openToday()],
    ['📁', 'Projects', () => openProjects(dog)],
    ['🦴', 'Treat', () => giveTreat(dog)],
    ['🎾', 'Ball', () => { throwBall(x, y - 30, rand(-500, 500), -rand(350, 600)); say(dog === 'raad' && can('raadball', 60000) ? 'raad' : 'spiky', pick(LINES[dog === 'raad' ? 'raad' : 'spiky'].ball), { kind: 'react' }); }],
    ['🐕', 'Tricks', () => openTricks(dog, x, y)],
    ['⚙️', 'Settings', () => openSettings()],
  ];
  menuEl = document.createElement('div');
  menuEl.className = `menu ui ${dog}`;
  menuEl.innerHTML = `<div class="menu-title"><span>${NAMES[dog]}${settings.focus ? ' <em class="tag">focus</em>' : ''}</span>${statsLine(dog)}</div>` + items.map((it, i) => `<button data-i="${i}" title="${it[1]}"><span>${it[0]}</span>${it[1]}</button>`).join('') + '<div class="keyhint">arrows · Enter · Esc</div>';
  menuEl.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const it = items[b.dataset.i]; closeMenu(); userAsked(); it[2](); });
  layer.append(menuEl);
  keyNav(menuEl);
  // sit above anything this dog is already saying, not on top of it
  const stackTop = Math.min(y, ...[bubbles[dog], statusEls[dog], permEls[dog]].filter(Boolean).map(el => el.getBoundingClientRect().top + 14));
  const w = menuEl.offsetWidth, h = menuEl.offsetHeight;
  menuEl.style.transform = `translate(${Math.max(8, Math.min(innerWidth - w - 8, x - w / 2))}px, ${Math.max(8, stackTop - h - 20)}px)`;
}
function statsLine(dog) {
  const s = World.pets[dog].stats;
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

function openTricks(dog, x, y) {
  const tricks = ['attack', 'sit', 'bark', 'spin', 'jump', 'dance', 'beg', 'play_dead', 'zoomies', 'sprint', 'stalk', 'howl', 'highfive', 'sneeze', 'sleep'];
  const icon = { attack: '⚔️ ', sprint: '💨 ', stalk: '🐾 ', sneeze: '🤧 ' };
  menuEl = document.createElement('div');
  menuEl.className = `menu ui ${dog}`;
  menuEl.innerHTML = `<div class="menu-title">Tricks</div>` + tricks.map(t => `<button data-t="${t}">${icon[t] || ''}${t.replace('_', ' ')}</button>`).join('');
  menuEl.addEventListener('click', e => { const t = e.target.closest('button')?.dataset.t; if (!t) return; closeMenu(); userAsked(); doTrick(dog, t); });
  layer.append(menuEl);
  keyNav(menuEl);
  const w = menuEl.offsetWidth, h = menuEl.offsetHeight;
  menuEl.style.transform = `translate(${Math.max(8, Math.min(innerWidth - w - 8, x - w / 2))}px, ${Math.max(8, y - h - 20)}px)`;
}

function doTrick(dog, t) {
  const p = World.pets[dog];
  if (dog === 'raad' && ['play_dead', 'dance', 'zoomies'].includes(t) && Math.random() < 0.35) {
    say('raad', pick(['No.', 'I have a reputation.', '...not in front of Spiky.']));
    return setTimeout(() => { p.trick(t); say('raad', 'Fine. Once.'); }, 1800);
  }
  if (t === 'attack' && dog === 'raad' && can('attack-say', 20000)) say('raad', pick(['On it.', 'Target acquired.', 'Say less.']), { kind: 'react' });
  if (t === 'attack' && dog === 'spiky' && can('attack-say-s', 20000)) say('spiky', pick(['ATTACK MODE!! 😤', 'I am very scary 🐺', 'rawr (scary version)']), { kind: 'react' });
  p.trick(t);
  if (t === 'highfive') { setTimeout(() => { spawn('star', p.box.headX, p.box.headY); say(dog, dog === 'raad' ? 'Respect.' : 'HIGH FIVE! ✋'); }, 700); }
  if (t === 'play_dead') say(dog, dog === 'raad' ? '*dramatically falls*' : 'Bang! I\'m ded 💀… is there a treat for this?');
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

function openProjects(dog) {
  closeChat();
  const el = panel('📁 Projects', `<div class="grid">${(state.projects || []).map(n => `<button data-p="${esc(n)}">${esc(n)}</button>`).join('')}</div>
    <p class="muted">Opens the folder in VS Code, the live site, and Raad reports git status. Edit the list from the tray menu.</p>`);
  el.addEventListener('click', e => { const n = e.target.dataset.p; if (n) { el.remove(); window.pets.blur(); window.pets.chat('open ' + n, 'raad'); } });
}

function openMemory() {
  closeChat();
  const el = panel('🧠 Shared AI memory (grok-hq)', `<div class="inrow"><input dir="auto" placeholder="Search past work from Claude, Codex, Cursor, Grok…"><button class="send">Search</button></div><pre class="results muted">Type and press Enter.</pre>
    <p class="muted">Want the dogs to dig deeper? Ask Raad: “what did we decide about Polar?”</p>`, 'wide');
  const inp = $('input', el), out = $('.results', el);
  const go = async () => {
    if (!inp.value.trim()) return;
    out.textContent = 'Spiky is sniffing… 🐽';
    World.pets.spiky.setMode('sniff', 4);
    out.textContent = await window.pets.grokSearch(inp.value.trim());
  };
  $('.send', el).onclick = go;
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  setTimeout(() => inp.focus(), 30);
}

// ---------- Today: what the dogs saw you do (from screen glances), plus briefing / recap ----------
async function openToday() {
  closeChat();
  const all = await window.pets.getActivity();
  const today = new Date().toDateString();
  const items = all.filter(a => new Date(a.at).toDateString() === today);
  const t = ms => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const list = items.length
    ? `<ol class="timeline">${items.slice(0, 80).map(a => `<li><time>${t(a.at)}</time><span dir="auto">${esc(a.seen)}</span></li>`).join('')}</ol>`
    : `<p class="muted">Nothing yet today. The dogs note what you're doing each time they glance at your screen${settings.watch ? '' : ' (watching is off: turn it on in ⚙️ Settings)'}.</p>`;
  const el = panel('🗓️ Today', `<div class="actions">
      <button data-a="brief">☀️ Briefing</button><button data-a="recap">📝 Recap my day</button><button data-a="next">🎯 What next?</button></div>
    ${list}`);
  el.addEventListener('click', e => {
    const a = e.target.closest('button')?.dataset.a;
    if (!a) return;
    el.remove(); window.pets.blur();
    if (a === 'brief') window.pets.action('briefing');
    if (a === 'recap') window.pets.chat(`Recap my day so far from this timeline of what you saw me doing (times are local). Group by project, say what got done and what looks unfinished. Bubble: one line. Details after ---.\n\n${items.slice().reverse().map(x => `${t(x.at)} ${x.seen}`).join('\n')}`, 'spiky');
    if (a === 'next') window.pets.chat('Based on what I worked on today, my projects, and anything pending (git status of my project folders, grok-hq inbox), what are the 3 most useful things to do next? Be brief.', 'raad');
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
    ${tog('focus', 'Focus mode', 'No small talk. They only speak for errors, risks and answers.')}
    ${tog('watch', 'Watch my screen', 'Look only. Skips private windows.')}
    ${tog('ccAlerts', 'Claude Code alerts', 'Tell me when a session finishes or asks me something.')}
    ${tog('onTop', 'Always on top', 'Stay above other windows.')}
    <div class="actions"><button data-a="bones">🦴 Bones</button><button data-a="memory">🧠 Memory</button><button data-a="new">🧹 New chat</button><button data-a="hide">🙈 Hide 1 h</button></div>`);
  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const k = b.parentElement?.dataset.k;
    if (k) { window.pets.setSetting(k, b.dataset.v); b.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); return; }
    const a = b.dataset.a;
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
  ['first-pet', 'First pet', 'Pet one of us'], ['treat', 'Snack time', 'Give a treat'], ['fetch', 'Good throw', 'Play fetch'],
  ['raad-ball', 'Professional thief', 'Catch Raad stealing the ball'], ['pet-100', 'Best friends', 'Pet 100 times'],
  ['treat-10', 'Food coma', 'Give 10 treats'], ['sit-ar', 'بيفهم عربي', 'Give a command in Arabic'], ['good-boy', 'Who\'s a good boy?', 'Ask the big question'],
  ['walkies', 'Walkies!', 'Say the magic word'], ['squirrel', 'SQUIRREL!', '…'], ['cat', 'Intruder alert', 'Mention a certain animal'],
  ['bath', 'Bath time', 'Say the forbidden word'], ['vet', 'The V-word', 'Another forbidden word'], ['kenobi', 'General Kenobi', 'Greet them like a Jedi'],
  ['sudo', 'Nice try', 'Try to give Raad root orders'], ['rm-rf', 'Guard dog', 'Type something dangerous'], ['konami', 'Super dogs', '↑↑↓↓←→←→BA'],
  ['shake', 'Dizzy', 'Shake a dog while holding it'], ['click-spam', 'Boss. Stop.', 'Click Raad too many times'], ['night-owl', 'Night owl', 'Visit after midnight'],
  ['bedtime', 'Bedtime', 'Still working at 2 AM'], ['friday', 'TGIF', 'Visit on a Friday'], ['santa', 'Ho ho woof', 'December!'],
  ['42', 'The answer', 'Ask about life, the universe…'], ['love', 'Love', 'Tell them how you feel'], ['pumpkit', 'Famous', 'Visit our shop'],
  ['hack', 'Hacker dog', 'Say 1337 or hack'], ['coffee', 'Barista', 'Ask for coffee'], ['dnd', 'Do not disturb', 'Pet a sleeping dog'],
  ['harmony', 'Harmony', 'Make both bark'], ['whoami', 'The boss', 'Ask who you are'], ['other-ai', 'Jealous', 'Open another AI'],
  ['victory', 'Victory dance', 'Successful deploy'], ['bones', 'Collector', 'Open this panel'],
  // season 2
  ['attack', 'Sic \'em', 'Teach Raad his favourite trick'], ['mailman', 'Arch-nemesis', 'Mention a certain uniformed visitor'], ['diary', 'Dear diary', 'Peek at Raad\'s private thoughts'],
  ['birthday', 'Happy birthday', 'Tell them it\'s your special day'], ['goodnight', 'Tucked in', 'Wish them good night'], ['moonwalk', 'Smooth criminal', 'Ask Spiky to dance like MJ'],
  ['cheese', 'Family photo', 'Say cheese'], ['wish', 'Make a wish', 'Be here at 11:11'], ['ramadan', 'فانوس', 'Ramadan or Eid greetings'],
  ['group-hug', 'Group hug', 'Pet both of them, quickly'], ['butterfly', 'Butterfly', 'Wait for a rare visitor'], ['sock', 'The sock incident', 'Catch Raad with contraband'],
  ['summon', 'Here, boy!', 'Call a dog over with a hotkey'], ['rain', 'Rainy day', 'Talk about the weather'],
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
  const tot = d => World.pets[d].stats;
  panel(`🦴 Bones collected: ${found.size}/${BONES.length}`, `<div class="bones">${BONES.map(([id, name, hint]) =>
    `<div class="bone ${found.has(id) ? 'got' : ''}"><span>${found.has(id) ? '🦴' : '❔'}</span><b>${found.has(id) ? esc(name) : '???'}</b><small>${esc(hint)}</small></div>`).join('')}</div>
    <p class="muted">Together for ${days} day${days > 1 ? 's' : ''} · Treats: Raad ${tot('raad').treats}, Spiky ${tot('spiky').treats} · Pets: Raad ${tot('raad').pets}, Spiky ${tot('spiky').pets}</p>`, 'wide');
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
function giveTreat(dog) {
  dropTreat(dog);
}
World.onTreat = p => {
  // one thank-you per dog per minute; extra treats just get crumbs and hearts
  if (can('treat-say-' + p.id, 60000)) say(p.id, pick(LINES[p.id].treat), { kind: 'react' });
  else spawn('heart', p.box.headX, p.box.headY);
  findBone('treat');
  const total = World.pets.raad.stats.treats + World.pets.spiky.stats.treats;
  if (total >= 10 && can('foodcoma-' + p.id, 10 * 60000) && Math.random() < 0.3) {
    findBone('treat-10');
    World.accessories[p.id].chubby = true;
    setTimeout(() => say(p.id, p.id === 'raad' ? 'I need to lie down.' : 'Food coma… worth it 🤤'), 2500);
    setTimeout(() => { World.accessories[p.id].chubby = false; }, 20000);
  }
  saveStats();
};
World.onFull = p => {
  if (can('full-' + p.id, 5 * 60000)) say(p.id, p.id === 'raad' ? 'Full. Save it for later, boss.' : 'I\'m sooo full… maybe later? 🥹', { kind: 'react' });
};
World.onFetch = p => {
  findBone('fetch');
  // Ball chatter must never interrupt real conversation: stay quiet while chat is open,
  // a task is running, or either dog already has something on screen / queued.
  const quiet = chat.el || World.busy || bubbles.raad || bubbles.spiky || queues.raad.length || queues.spiky.length;
  if (p.id === 'raad') { findBone('raad-ball'); if (!quiet && can('raadfetchsay', 5 * 60000)) { say('raad', '...I was just holding it for Spiky.'); setTimeout(() => say('spiky', 'HE WAS NOT 😤'), 1500); } }
  else if (!quiet && can('fetchsay', 3 * 60000)) say('spiky', pick(LINES.spiky.fetch));
};

function petDog(p) {
  p.stats.pets++; p.stats.happiness = Math.min(100, p.stats.happiness + 3);
  spawn('heart', p.box.headX + rand(-10, 10), p.box.headY);
  findBone('first-pet');
  if (p.mode === 'sleep') { findBone('dnd'); if (can('dnd-' + p.id, 5 * 60000)) say(p.id, p.id === 'raad' ? 'Zzz… perimeter… zzz' : 'Zzz… five more minutes… zzz', { kind: 'react' }); saveStats(); return; }
  if (p.stats.pets >= 100) { findBone('pet-100'); World.accessories.raad.crown = World.accessories.spiky.crown = World.pets.raad.stats.pets + World.pets.spiky.stats.pets >= 200; }
  // petting is mostly hearts and a happy face; a line at most every 45 s per dog
  if (Date.now() - p.lastPetSay > 45000) { p.lastPetSay = Date.now(); say(p.id, pick(p.stats.pets % 10 === 0 ? LINES[p.id].petLots : LINES[p.id].pet), { kind: 'react' }); }
  if (p.id === 'spiky' && Math.random() < 0.2) p.setMode('wag', 2);
  // pet both dogs within 3 s → group hug
  p.lastPetAt = Date.now();
  const o = p.other;
  if (o && Date.now() - (o.lastPetAt || 0) < 3000 && can('group-hug', 10 * 60000)) {
    findBone('group-hug');
    for (let i = 0; i < 10; i++) setTimeout(() => spawn('heart', (p.x + o.x) / 2 + rand(-40, 40), Math.min(p.box.headY, o.box.headY)), i * 90);
    o.walkTo(p.x + (o.x > p.x ? 55 : -55), 120, 'wag');
    say('spiky', 'GROUP HUG!! 🤗', { kind: 'react' }); setTimeout(() => say('raad', '...fine. Ten seconds.', { kind: 'react' }), 1300);
  }
  saveStats();
}

let saveT = 0;
function saveStats() {
  clearTimeout(saveT);
  saveT = setTimeout(() => window.pets.saveState({ pets: { raad: World.pets.raad.stats, spiky: World.pets.spiky.stats } }), 1500);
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
      if (drag.pet) { drag.pet.setMode('held', 999); if (can('pickup-' + drag.pet.id, 30000)) say(drag.pet.id, pick(LINES[drag.pet.id].pickup), { kind: 'react' }); closeMenu(); }
    }
    if (drag.moved && drag.pet) {
      const p = drag.pet;
      p.x = e.clientX; p.y = Math.max(0, GROUND() - e.clientY - 55); p.vy = 0;
      const sign = Math.sign(dx);
      if (sign && sign !== drag.lastSign && Math.abs(dx) > 8) { drag.flips++; drag.lastSign = sign; }
      if (drag.flips > 10 && Date.now() - drag.t0 < 3000) { p.dizzyT = 3; findBone('shake'); spawn('star', p.box.headX, p.box.headY); spawn('star', p.box.headX + 10, p.box.headY); drag.flips = 0; if (can('dizzy-' + p.id, 30000)) say(p.id, p.id === 'raad' ? 'Boss… the room… is spinning.' : 'WHEEEE… 😵‍💫 again?', { kind: 'react' }); }
    }
    if (drag.ball && World.ball) { World.ball.x = e.clientX; World.ball.y = e.clientY; }
    return;
  }
  setCapture(overInteractive(e.clientX, e.clientY));
  // petting = rubbing the mouse over a dog
  for (const p of Object.values(World.pets)) {
    if (p.hit(e.clientX, e.clientY)) {
      p.rub += Math.abs(m.vx);
      p.rubbing = 1;
      if (p.rub > 260) { p.rub = 0; petDog(p); }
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
  if (p.id === 'raad' && clicks.filter(c => c.id === 'raad').length >= 7) { clicks.length = 0; findBone('click-spam'); say('raad', pick(LINES.raad.clickSpam)); setTimeout(() => say('spiky', 'Hehehe he\'s so grumpy 😂'), 1400); p.setMode('bark', 1.5); return; }
  if (p.id === 'raad' && World.accessories.raad.item === '🧦') {
    findBone('sock'); World.accessories.raad.item = null;
    say('raad', pick(['This is not a sock. This is evidence.', 'I found it. Finders keepers is the law.', 'You saw nothing, boss.']), { kind: 'react' });
    setTimeout(() => say('spiky', 'HE STOLE IT FROM YOUR ROOM 😂🧦', { kind: 'react' }), 1500);
    return;
  }
  if (menuEl && menuEl.classList.contains(p.id)) { closeMenu(); return; }
  openMenu(p.id, e.clientX, GROUND() - p.y - p.box.height);
});
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('dblclick', e => {
  const p = Object.values(World.pets).find(d => d.hit(e.clientX, e.clientY));
  if (p) { closeMenu(); openChat(p.id); }
});

// ---------- local commands & word easter eggs ----------
function localCommand(raw, dog) {
  userAsked();
  const t = raw.trim().toLowerCase().replace(/[!?.،]+$/g, '');
  const both = fn => ['raad', 'spiky'].forEach(fn);
  const P = World.pets;
  const ar = {
    'اقعد': 'sit', 'اقعدي': 'sit', 'نام': 'sleep', 'ارقص': 'dance', 'هوهو': 'bark', 'اهبش': 'bark', 'اتنطط': 'jump', 'لف': 'spin', 'كفك': 'highfive', 'هات': 'beg', 'نط': 'jump',
  };
  // attack: "attack", "sic 'em", "get him", هجوم, امسك
  if (/^(attack|sic( '?em| him| it)?|get (him|it|them)|هجوم|امسك|امسكه|عضه)$/.test(t)) { findBone('attack'); doTrick(dog, 'attack'); if (dog === 'raad') setTimeout(() => { if (Math.random() < 0.5) doTrick('spiky', 'attack'); }, 900); return true; }
  if (/^(sprint|run|go|اجري)$/.test(t)) { doTrick(dog, 'sprint'); return true; }
  if (/^(sneeze|bless you)$/.test(t)) { P[dog].trick('sneeze'); return true; }
  if (/^(come|here|come here|here boy|تعالى|تعالا)$/.test(t)) { summonTo(dog, World.mouse.x > 0 ? World.mouse.x : innerWidth / 2, false); return true; }
  if (/^(the )?(mail ?man|postman|البوسطجي|الدليفري)( is here)?$/.test(t)) {
    findBone('mailman'); say('raad', 'THE MAILMAN. He returns.', { kind: 'react' });
    runAcross('📮'); setTimeout(() => P.raad.setMode('attack', 12), 300);
    setTimeout(() => say('spiky', 'he brought a package though… 📦🥺', { kind: 'react' }), 2600); return true;
  }
  if (/^(raad'?s diary|dear diary|diary|مذكرات رعد)$/.test(t)) {
    findBone('diary');
    say('raad', pick([
      'Day 412. Spiky ate a leaf. I said nothing. I am a professional.',
      'Day 88. The boss worked till 3 AM again. I stayed up too. Someone has to.',
      'Day 201. Received one (1) belly rub. Did not enjoy it. Would like another.',
      'Day 9. Chased my tail. It escaped. The hunt continues.',
      'Day 310. Spiky called me his best friend. I pretended to be asleep. I was smiling.',
    ]), { kind: 'react', sticky: true });
    setTimeout(() => say('spiky', 'RAAD HAS A DIARY?! 😱📔', { kind: 'react' }), 2500); return true;
  }
  if (/^((today )?(it'?s|its) my (birthday|bday)|النهارده عيد ميلادي|عيد ميلادي)$/.test(t)) {
    findBone('birthday'); confetti(innerWidth / 2, GROUND() - 120, 120);
    both(d => P[d].trick('dance')); for (let i = 0; i < 6; i++) setTimeout(() => spawn('emoji', rand(80, innerWidth - 80), GROUND() - rand(60, 160), pick(['🎂', '🎈', '🎁', '🥳'])), i * 300);
    say('spiky', 'HAPPY BIRTHDAY BOSS!!! 🎂🎉 كل سنة وانت طيب!!', { kind: 'react' });
    setTimeout(() => { both(d => P[d].trick('howl')); say('raad', 'Happy birthday. I howled. That\'s the gift.', { kind: 'react' }); }, 2600); return true;
  }
  if (/^(good ?night|gn|تصبح على خير|تصبحوا على خير)$/.test(t)) {
    findBone('goodnight');
    say('spiky', 'Good night boss 🌙 sweet dreams!', { kind: 'react' }); setTimeout(() => say('raad', 'I\'ll keep watch. Sleep.', { kind: 'react' }), 1200);
    P.spiky.walkTo(P.raad.x + (P.spiky.x > P.raad.x ? 60 : -60), 60, 'sleep');
    setTimeout(() => P.raad.setMode('sit', 20, { flags: { proud: true } }), 400);
    for (let i = 0; i < 8; i++) setTimeout(() => spawn('note', P.raad.box.headX, P.raad.box.headY - 10), 2000 + i * 400);
    return true;
  }
  if (/^(moonwalk|billie jean|smooth criminal|hee hee)$/.test(t)) {
    findBone('moonwalk'); P.spiky.setMode('moonwalk', 4); say('spiky', 'hee-hee! 🕺✨', { kind: 'react' });
    setTimeout(() => say('raad', 'I can\'t unsee that.', { kind: 'react' }), 2500); return true;
  }
  if (/^(say cheese|cheese|photo|selfie|صورة)$/.test(t)) {
    findBone('cheese');
    const cx = World.mouse.x > 0 ? World.mouse.x : innerWidth / 2;
    P.raad.walkTo(cx - 45, 160, 'sit'); P.spiky.walkTo(cx + 45, 160, 'sit');
    say('spiky', 'Cheeeese! 📸', { kind: 'react' });
    setTimeout(() => { const f = document.createElement('div'); f.className = 'flash'; document.body.append(f); setTimeout(() => f.remove(), 450); toast('📸 Raad & Spiky, ' + new Date().toLocaleDateString()); setTimeout(() => say('raad', 'I blinked. Again.', { kind: 'react' }), 900); }, 2200);
    return true;
  }
  if (/^(ramadan( kareem| mubarak)?|رمضان( كريم)?|eid( mubarak| saeed)?|عيد سعيد|عيد مبارك|كل سنة وانت طيب|kahk|كحك|فانوس)$/.test(t)) {
    findBone('ramadan'); World.accessories.spiky.item = '🏮'; World.accessories.raad.item = '🌙';
    say('spiky', /eid|عيد|kahk|كحك/.test(t) ? 'كل سنة وانت طيب! Where\'s my كحك?! 🍪' : 'رمضان كريم يا باشا! 🏮✨', { kind: 'react' });
    setTimeout(() => say('raad', 'الله أكرم. I\'ll guard the كنافة.', { kind: 'react' }), 1500);
    setTimeout(() => { World.accessories.spiky.item = null; World.accessories.raad.item = null; }, 60000); return true;
  }
  if (/^(rain|it'?s raining|rainy day|مطر|الدنيا بتمطر|بتمطر)$/.test(t)) {
    findBone('rain');
    for (let i = 0; i < 40; i++) setTimeout(() => World.particles.push({ kind: 'emoji', x: rand(0, innerWidth), y: GROUND() - rand(200, 420), vx: 0, vy: 260, life: 0.9, t: 0, text: '💧' }), i * 60);
    P.spiky.walkTo(P.raad.x + (P.spiky.x > P.raad.x ? 40 : -40), 260, 'lie');
    say('spiky', 'WATER FROM THE SKY?! hide me Raad 😨☔', { kind: 'react' }); setTimeout(() => say('raad', 'I got you.', { kind: 'react' }), 1500); return true;
  }
  if (ar[t]) { findBone('sit-ar'); P[dog].trick(ar[t]); say(dog, dog === 'raad' ? 'حاضر يا ريس.' : 'حاضر يا باشا! 🐾'); return true; }
  const tricks = { sit: 'sit', 'lie down': 'lie', down: 'lie', speak: 'bark', bark: 'bark', spin: 'spin', 'roll over': 'spin', 'do a barrel roll': 'spin', jump: 'jump', dance: 'dance', beg: 'beg', 'play dead': 'play_dead', bang: 'play_dead', 'high five': 'highfive', 'paw': 'highfive', sleep: 'sleep', howl: 'howl', zoomies: 'zoomies', sniff: 'sniff' };
  if (tricks[t]) {
    if (t === 'bark' || t === 'speak') { both(d => P[d].trick('bark')); findBone('harmony'); setTimeout(() => both(d => P[d].trick('howl')), 1700); return true; }
    doTrick(dog, tricks[t]);
    return true;
  }
  if (/^(treat|snack|food|biscuit|أكل|حلويات)$/.test(t)) { giveTreat(dog); return true; }
  if (/^(ball|fetch|كورة)$/.test(t)) { throwBall(World.mouse.x > 0 ? World.mouse.x : innerWidth / 2, 100, rand(-400, 400), -300); return true; }
  if (/who'?s a good (boy|dog)|مين الولد الشاطر/.test(t)) { findBone('good-boy'); say('spiky', 'ME!! ME!! I\'M THE GOOD BOY!! 🙋'); setTimeout(() => say('raad', '...it\'s me. Obviously.'), 1500); setTimeout(() => both(d => P[d].trick('wag')), 300); return true; }
  if (/^walk(ies)?$|^تمشية$/.test(t)) { findBone('walkies'); both(d => P[d].trick('walkies')); say('spiky', 'WALKIES?!?! 🏃💨'); setTimeout(() => say('raad', 'Race you.'), 900); return true; }
  if (/squirrel|سنجاب/.test(t)) { findBone('squirrel'); P.spiky.setMode('zoomies', 6); say('spiky', 'SQUIRREL?! WHERE?! 🐿️'); spawn('emoji', innerWidth - 40, GROUND() - 30, '🐿️'); setTimeout(() => say('raad', 'There is no squirrel. There is never a squirrel.'), 2500); return true; }
  if (/\bcats?\b|قطة|بسة/.test(t)) { findBone('cat'); P.raad.setMode('bark', 2.5); say('raad', 'INTRUDER. Where.'); runAcross('🐈'); setTimeout(() => say('spiky', 'Awww it\'s cute though 🥺'), 1800); return true; }
  if (/\bbath\b|حمام|استحمى/.test(t)) { findBone('bath'); hideBoth(9000); say('spiky', 'B-B-BATH?! 🛁 NOPE!'); return true; }
  if (/\bvet\b|دكتور|بيطري/.test(t)) { findBone('vet'); both(d => P[d].trick('play_dead')); say('raad', 'We are both very healthy. No need.'); return true; }
  if (/hello there/.test(t)) { findBone('kenobi'); say('raad', 'General Kenobi.'); P.raad.trick('highfive'); return true; }
  if (/^sudo\b/.test(t)) { findBone('sudo'); say('raad', 'Nice try. I only take orders from the boss. ...Wait.'); return true; }
  if (/rm\s+-rf|format c:|drop table|force push/.test(t)) { findBone('rm-rf'); P.raad.setMode('bark', 2.5); say('raad', 'GRRR. Not on my watch.'); return true; }
  if (/^42$|meaning of life/.test(t)) { findBone('42'); say('raad', '42.'); setTimeout(() => say('spiky', 'What was the question?? 🤔'), 1300); return true; }
  if (/i love (you|u)|بحبك|بحبكم/.test(t)) { findBone('love'); for (let i = 0; i < 16; i++) setTimeout(() => spawn('heart', P[pick(['raad', 'spiky'])].box.headX + rand(-30, 30), P.spiky.box.headY), i * 80); say('spiky', 'WE LOVE YOU MORE!! 🥹❤️'); setTimeout(() => say('raad', '...same.'), 1600); return true; }
  if (/^(1337|hack|hacker|matrix)$/.test(t)) { findBone('hack'); World.accessories.raad.glasses = true; say('raad', "I'm in."); setTimeout(() => { World.accessories.raad.glasses = false; }, 30000); return true; }
  if (/coffee|قهوة|شاي|tea/.test(t)) { findBone('coffee'); World.accessories.raad.item = '☕'; say('raad', 'Your coffee, boss. Don\'t tell Spiky I can carry things.'); setTimeout(() => { World.accessories.raad.item = null; }, 15000); return true; }
  if (/who am i|انا مين/.test(t)) { findBone('whoami'); say('spiky', 'You\'re THE BOSS! Founder of like 10 startups, builder, job hunter, and our human!! 🥰'); setTimeout(() => say('raad', 'And you should sleep more.'), 2500); return true; }
  if (/^(pumpkit|pump it)$/.test(t)) { findBone('pumpkit'); say('spiky', 'Lost? PUMP IT! 🐾 That\'s our shop!!'); P.spiky.trick('dance'); return true; }
  if (/^(bones|\/bones|achievements)$/.test(t)) { openBones(); return true; }
  if (/^(help|\/help|commands)$/.test(t)) { say(dog, `Ask me anything, or try: attack, sit, treat, ball, walkies, اقعد, play dead, dance… Ctrl+Alt+R / Ctrl+Alt+S calls one of us over. And find the ${BONES.length} hidden bones 🦴`, { sticky: true }); return true; }
  if (/^(hide|go away|اختفوا)$/.test(t)) { window.pets.action('hide', 60); return true; }
  return false;
}

function runAcross(emoji) {
  let x = -30;
  const y = GROUND() - 14;
  const iv = setInterval(() => {
    x += 14;
    World.particles.push({ kind: 'emoji', x, y, vx: 0, vy: 0, life: 0.06, t: 0, text: emoji });
    if (x > innerWidth + 30) clearInterval(iv);
  }, 16);
  setTimeout(() => { World.pets.raad.setMode('zoomies', 3); }, 400);
}

function hideBoth(ms) {
  for (const p of Object.values(World.pets)) p.setMode('walk', 30, { targetX: -200, speed: 300, then: 'hide' }); // run off-screen
  setTimeout(() => { for (const p of Object.values(World.pets)) { p.x = -40; p.walkTo(rand(innerWidth * 0.5, innerWidth * 0.9), 120); } say('raad', 'Is it over? ...Is the bath gone?'); }, ms);
}

// ---------- "come here" (Ctrl+Alt+R / Ctrl+Alt+S) ----------
let comeMenu = null;
function summonTo(dog, x, openMenuOnArrive = true) {
  const p = World.pets[dog];
  if (!p) return;
  findBone('summon');
  if (p.mode === 'sleep') { p.setMode('idle', 0.3); spawn('text', p.box.headX, p.box.headY - 10, '!'); }
  comeMenu = openMenuOnArrive ? dog : null;
  closeMenu();
  const tx = clamp(x, 50, innerWidth - 50);
  if (Math.abs(p.x - tx) < 30) { p.dir = World.mouse.x > p.x ? 1 : -1; p.setMode('sit', 999); World.onCome(p); return; }
  p.walkTo(tx + (p.x < tx ? -25 : 25), Math.abs(p.x - tx) > 400 ? 420 : 240, 'come');
  if (can('come-say-' + dog, 60000)) say(dog, dog === 'raad' ? pick(['On my way.', 'Coming, boss.', '🫡']) : pick(['COMING!! 🏃💨', 'Yes yes yes!!', 'you called?? 🥺']), { kind: 'react' });
}
World.onCome = p => {
  spawn('heart', p.box.headX, p.box.headY);
  if (comeMenu === p.id) { comeMenu = null; openMenu(p.id, p.x, GROUND() - p.y - p.box.height); }
  setTimeout(() => { if (p.mode === 'sit' && p.modeDur === 999) p.setMode('sit', 3); }, 12000); // don't sit there forever
};
window.pets.on('summon', ({ dog, x }) => { userAsked(); summonTo(dog, x); });

// ---------- rare world events (the "random encounters") ----------
let nextEvent = Date.now() + rand(15, 35) * 60000;
function worldEvent() {
  if (Date.now() < nextEvent || World.userIdle || World.busy || settings.focus || settings.chatty === 'silent' || inMeeting || chat.el) return;
  nextEvent = Date.now() + rand(25, 60) * 60000;
  const P = World.pets;
  const ev = pick(['butterfly', 'butterfly', 'sock', 'standoff', 'zoomies-duo']);
  if (ev === 'butterfly') { // a butterfly drifts by; Spiky chases, Raad pretends not to care... then pounces
    findBone('butterfly');
    let x = innerWidth + 20, t = 0;
    const iv = setInterval(() => {
      t += 0.016; x -= 3.2;
      const y = GROUND() - 110 - Math.sin(t * 3) * 40;
      World.particles.push({ kind: 'emoji', x, y, vx: 0, vy: 0, life: 0.05, t: 0, text: '🦋' });
      if (P.spiky.mode !== 'held' && Math.abs(P.spiky.x - x) > 30) { P.spiky.dir = x > P.spiky.x ? 1 : -1; P.spiky.x += P.spiky.dir * 3; P.spiky.stride = 1; P.spiky.phase += 0.25; }
      if (x < -30) clearInterval(iv);
    }, 16);
    setTimeout(() => P.spiky.jump(320), 1400);
    setTimeout(() => P.raad.setMode('attack', 12, { flags: { play: true } }), 2600);
    say('spiky', pick(['BUTTERFLY!! 🦋 come back!!', 'it\'s so pretty i must catch it 🦋']));
  } else if (ev === 'sock') { // Raad found a sock. He is very proud.
    World.accessories.raad.item = '🧦'; P.raad.trick('sprint');
    say('spiky', 'Raad has a sock 👀 …click him!');
    setTimeout(() => { if (World.accessories.raad.item === '🧦') World.accessories.raad.item = null; }, 90000);
  } else if (ev === 'standoff') { // western standoff over the last treat
    const mid = innerWidth / 2;
    P.raad.walkTo(mid - 140, 80, 'sit'); P.spiky.walkTo(mid + 140, 80, 'sit');
    spawn('emoji', mid, GROUND() - 20, '🦴');
    setTimeout(() => { spawn('text', mid, GROUND() - 140, 'DRAW!'); const w = pick(['raad', 'spiky']); P[w].walkTo(mid, 400, 'wag'); say(w, w === 'raad' ? 'Too slow, cowboy. 🤠' : 'YEEHAW!! 🤠🦴'); }, 4500);
  } else { // both get the zoomies at the same time
    P.raad.setMode('zoomies', 4); P.spiky.setMode('zoomies', 4);
    say('spiky', 'ZOOMIES O\'CLOCK!! 💨');
  }
}

// Konami code
const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
let kIdx = 0;
addEventListener('keydown', e => {
  if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;
  kIdx = e.key === KONAMI[kIdx] ? kIdx + 1 : (e.key === KONAMI[0] ? 1 : 0);
  if (kIdx === KONAMI.length) { kIdx = 0; superDogs(); }
});
function superDogs() {
  findBone('konami');
  for (const p of Object.values(World.pets)) { World.accessories[p.id].cape = true; p.setMode('hero', 8); }
  say('spiky', 'SUPER SPIKY TO THE RESCUE!! 🦸'); setTimeout(() => say('raad', 'Super Raad. Obviously.'), 1200);
  confetti(innerWidth / 2, GROUND() - 100, 80);
  setTimeout(() => { for (const p of Object.values(World.pets)) { p.setMode('idle', 2); p.y = 150; } }, 8000);
}

// ---------- reactions to what you're doing (local, no AI) ----------
let windowSince = { key: null, t: Date.now() };
function onWindow({ title, process }) {
  inMeeting = /zoom meeting|zoom workplace|microsoft teams|meet\.google|google meet|webex/i.test(`${title} ${process}`);
  const r = REACTIONS.find(x => x.re.test(title) || x.re.test(process));
  const key = r?.key || process;
  if (key !== windowSince.key) windowSince = { key, t: Date.now() };
  if (!r) return;
  if (r.key === 'otherai') findBone('other-ai');
  if (r.key === 'pumpkit') findBone('pumpkit');
  if (r.key === 'vercel' && /ready|success|deployed/i.test(title) && can('victory', 120000)) { victory(); return; }
  if (!can('react-' + r.key, 20 * 60 * 1000) || !can('react-any', 4 * 60 * 1000)) return;
  if (r.key !== 'error' && Math.random() > 0.4) return;
  say(r.dog, pick(r.lines), r.offer ? { offer: r.offer, offerLabel: 'Help me', offerScreen: true } : {});
  if (r.trick) World.pets[r.dog].trick(r.trick);
}
function victory() {
  findBone('victory');
  for (const p of Object.values(World.pets)) p.trick('dance');
  confetti(innerWidth / 2, GROUND() - 120, 100);
  say('spiky', 'IT\'S GREEN!! VICTORY DANCE!! 🎉🕺');
  setTimeout(() => say('raad', 'Deployed. Good work, boss.'), 1500);
}
// long distraction nudge
setInterval(() => {
  const mins = (Date.now() - windowSince.t) / 60000;
  if (['youtube', 'netflix'].includes(windowSince.key) && mins > 25 && can('nudge', 30 * 60000)) say('raad', `Boss. ${Math.round(mins)} minutes of videos. The projects miss you.`);
}, 60000);

// ---------- time-based personality ----------
function timeTick() {
  const now = new Date(), h = now.getHours(), day = now.getDay(), mon = now.getMonth();
  // No automatic hats (the user wants just collars). Bones still unlock.
  World.accessories.raad.hat = World.accessories.spiky.hat = null;
  World.accessories.raad.nightcap = World.accessories.spiky.nightcap = false;
  if (mon === 11) findBone('santa');
  if (h === 11 && now.getMinutes() === 11 && can('wish', 3600000)) { // 11:11 → make a wish
    findBone('wish');
    for (let i = 0; i < 12; i++) setTimeout(() => spawn('star', rand(60, innerWidth - 60), GROUND() - rand(120, 300)), i * 150);
    say('spiky', '11:11!! Make a wish!! ✨ (I wished for treats)');
  }
  worldEvent();
  if (day === 5) findBone('friday');
  if (h === 0) findBone('night-owl');
  if (h >= 2 && h < 5 && !World.userIdle && can('late', 45 * 60000)) {
    findBone('bedtime');
    say('raad', pick(LINES.raad.late));
    setTimeout(() => { say('spiky', pick(LINES.spiky.late)); World.pets.spiky.setMode('sleep', 40); }, 2500);
  }
  // stretch reminder every ~50 min of continuous activity
  if (!World.userIdle && activeSince && Date.now() - activeSince > 50 * 60000 && can('stretch', 50 * 60000)) {
    say('spiky', pick(['Stretch break! 🧘 And drink some water, ya basha 💧', 'You\'ve been working for ages! Quick walk? 🐾', 'Eyes off the screen for 20 seconds! I\'ll count! 1… 2… 🐶']));
  }
  // bored chatter (rare)
  if (!World.userIdle && !World.busy && Math.random() < 0.08 && can('bored', 12 * 60000)) {
    const d = pick(['raad', 'spiky']);
    const p = World.pets[d];
    say(d, p.stats.hunger > 70 ? pick(LINES[d].hungry) : pick(LINES[d].bored));
  }
}
let activeSince = Date.now();

function onIdle({ idle }) {
  World.userIdle = idle;
  if (idle) { activeSince = null; for (const p of Object.values(World.pets)) if (!['held', 'hide'].includes(p.mode)) p.goNap(); return; }
  activeSince = Date.now();
  for (const p of Object.values(World.pets)) if (p.mode === 'sleep') p.setMode('idle', 1);
  if (can('welcome-back', 15 * 60000)) {
    setTimeout(() => { World.pets.spiky.jump(320); say('spiky', pick(LINES.spiky.wake)); }, 400);
    setTimeout(() => say('raad', pick(LINES.raad.wake)), 1800);
  }
}

// ---------- watching indicator ----------
const eye = { el: null };
function setWatching({ state: st }) {
  if (!eye.el) { eye.el = document.createElement('div'); eye.el.className = 'eye ui'; eye.el.title = 'Screen watching'; eye.el.onclick = () => window.pets.action('toggle-watch'); layer.append(eye.el); }
  eye.el.dataset.state = st;
  eye.el.textContent = st === 'private' ? '🙈' : st === 'off' ? '😴' : '👁️';
  eye.el.title = { on: 'Watching your screen (look only). Click to turn off.', glance: 'Glancing at your screen…', private: 'Private window — not looking', off: 'Not watching. Click to turn on.' }[st] || '';
  if (st === 'glance') World.pets.raad.pose.ear = 1;
  if (st === 'private' && can('private', 10 * 60000)) say('spiky', '🙈 Not looking! Private stuff!', { quiet: true });
}

// ---------- IPC from main ----------
window.pets.on('speak', ({ dog, text, details, offer, offerLabel, offerScreen }) => {
  say(dog === 'raad' ? 'raad' : 'spiky', text, { details, offer, offerLabel, offerScreen, kind: 'ai' });
  if (/^(done|deployed|all green|it'?s green|success)/i.test(text)) World.pets[dog]?.trick('wag');
});
window.pets.on('emote', ({ dog, action }) => { World.pets[dog]?.trick(action); });
window.pets.on('status', ({ dog, text }) => {
  setStatus(dog, text);
  World.busy = !!(statusEls.raad || statusEls.spiky);
  chat.el?.classList.toggle('is-busy', World.busy);
  const p = World.pets[dog];
  if (text && p && !['held', 'beg'].includes(p.mode)) p.setMode(/sniff|search|files|grok/.test(text) ? 'sniff' : 'sit', 4);
});
window.pets.on('perm-ask', askPerm);
window.pets.on('perm-close', ({ id }) => closePerm(id));
window.pets.on('open-chat', ({ withScreen, dog }) => openChat(dog || 'spiky', withScreen));
window.pets.on('window', onWindow);
window.pets.on('idle', onIdle);
window.pets.on('watching', setWatching);
window.pets.on('settings', s => { applySettings(s); setWatching({ state: s.watch ? 'on' : 'off' }); });
window.pets.on('point', ({ x, y }) => { spawn('emoji', x, y, '🐾'); });

// ---------- tray icon (paw) ----------
function drawTrayIcon() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#c98a33';
  const dot = (x, y, r) => { g.beginPath(); g.ellipse(x, y, r, r * 1.15, 0, 0, Math.PI * 2); g.fill(); };
  dot(16, 21, 8); dot(7, 12, 3.6); dot(13, 7, 3.8); dot(20, 7, 3.8); dot(26, 12, 3.6);
  g.fillStyle = '#1f1c22'; dot(16, 21, 3.2);
  window.pets.trayIcon(c.toDataURL());
}

// ---------- boot ----------
(async () => {
  state = await window.pets.getState();
  applySettings(state.settings);
  startPets(state);
  drawTrayIcon();
  setWatching({ state: settings.watch ? 'on' : 'off' });
  timeTick(); setInterval(timeTick, 60000);
  // hello, with memory of how long it's been
  const last = state.stats.lastSeen ? new Date(state.stats.lastSeen) : null;
  const firstEver = !last;
  const away = last ? (Date.now() - last) / 3600000 : 0;
  const h = new Date().getHours();
  setTimeout(() => {
    if (firstEver) {
      say('spiky', 'HI!! I\'m Spiky! 🐾 I live here now! I help with writing, translating, errors and your morning briefing!', { sticky: true, kind: 'ai' });
      setTimeout(() => say('raad', 'Raad. Security and operations. Click us for a menu, double-click to talk, or press Ctrl+Alt+Space. I glance at your screen when it changes: click my 👁️ to turn that off.', { sticky: true, kind: 'ai' }), 3500);
    } else if (away > 20) {
      say('spiky', `YOU'RE BACK!! It's been ${away > 48 ? Math.round(away / 24) + ' days' : Math.round(away) + ' hours'}!! 😭🎉`);
      World.pets.spiky.trick('zoomies');
      setTimeout(() => say('raad', pick(LINES.raad.hello)), 2500);
    } else say(pick(['raad', 'spiky']), pick(LINES[pick(['raad', 'spiky'])].hello));
    const lastBrief = state.stats.lastBriefing ? new Date(state.stats.lastBriefing).toDateString() : '';
    if (h >= 6 && h < 13 && lastBrief !== new Date().toDateString()) {
      setTimeout(() => say('spiky', 'Sabah el kheir! Want your morning briefing? Calendar, emails and what\'s pending ☀️', { offer: '__briefing__', offerLabel: 'Yes please', kind: 'ai' }), firstEver ? 9000 : 4000);
    }
  }, 1200);
  window.pets.saveState({ lastSeen: new Date().toISOString() });
  setInterval(() => window.pets.saveState({ lastSeen: new Date().toISOString() }), 5 * 60000);
})();

