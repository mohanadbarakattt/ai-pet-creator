// AI Pet Creator: make a desktop pet with Claude as its brain.
const electron = require('electron');
const { app, BrowserWindow, Tray, Menu, nativeImage, globalShortcut, ipcMain, screen, shell } = electron;
const path = require('path');
const fs = require('fs');
const { Store } = require('./state');
const { WinHelper, captureScreen } = require('./system');
const { PetBrain, grokSearch } = require('./agent');
const { Projects } = require('./projects');
const { startBridge } = require('./bridge');
const { ClaudeCodeWatcher } = require('./ccwatch');
const { cleanPack } = require('../renderer/config');

if (process.env.PETS_DATA) app.setPath('userData', path.resolve(process.env.PETS_DATA)); // dev: a separate, throwaway home
const TESTING = !!process.env.PETS_DATA;
app.setAppUserModelId('com.mbai.ai-pet-creator');
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

const ROOT = path.join(__dirname, '..');
let win, tray, store, helper, brain, projects;
const pendingPerms = new Map();
let permSeq = 1;
const SENSITIVE = /password|passwort|sign[ -]?in|log[ -]?in|bank|wallet|instapay|vodafone cash|paypal|stripe|1password|bitwarden|lastpass|keepass|authenticator|otp|inprivate|incognito|private browsing|\.env\b|credentials/i;

function send(channel, payload) { if (win && !win.isDestroyed()) win.webContents.send(channel, payload); }

const ui = {
  speak: (pet, text, details, extra) => { console.log(`[${pet}] ${text}${details ? ' ---' + details.slice(0, 300) : ''}`); send('speak', { pet, text, details, ...extra }); },
  emote: (pet, action) => send('emote', { pet, action }),
  status: (pet, text) => send('status', { pet, text }),
  pointAt: (x, y) => send('point', { x, y }),
  hideForCapture: async hidden => { if (!win) return; win.setOpacity(hidden ? 0 : 1); await new Promise(r => setTimeout(r, hidden ? 120 : 0)); },
  askPermission: req => new Promise(resolve => {
    const id = permSeq++;
    const finish = answer => { if (pendingPerms.delete(id)) { send('perm-close', { id }); resolve(answer); } };
    pendingPerms.set(id, finish);
    console.log(`[permission ${id}] ${req.summary} (${req.reason})`);
    send('perm-ask', { id, pet: req.pet, summary: req.summary, reason: req.reason, risk: req.risk });
    win?.showInactive();
    req.signal?.addEventListener('abort', () => finish('deny'));
    setTimeout(() => finish('deny'), 5 * 60 * 1000);
  }),
};

function createWindow() {
  const d = screen.getPrimaryDisplay();
  const wa = d.workArea;
  win = new BrowserWindow({
    x: wa.x, y: wa.y, width: wa.width, height: wa.height,
    transparent: true, frame: false, resizable: false, movable: false, hasShadow: false,
    skipTaskbar: true, alwaysOnTop: store.get().settings.onTop, focusable: true, show: false,
    backgroundColor: '#00000000', title: 'AI Pet',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  if (store.get().settings.onTop) win.setAlwaysOnTop(true, 'floating');
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(ROOT, 'renderer', 'index.html'));
  // renderer warnings/errors go to the app log (they were invisible before)
  win.webContents.on('console-message', (e) => { const lvl = e.level ?? e; if (lvl === 'error' || lvl === 'warning' || lvl >= 2) console.error('[renderer]', e.message, e.sourceId ? `${path.basename(e.sourceId)}:${e.lineNumber}` : ''); });
  win.webContents.on('render-process-gone', (_e, d) => console.error('[renderer gone]', d.reason));
  win.once('ready-to-show', () => { applyHidden(); });
  screen.on('display-metrics-changed', () => { const w = screen.getPrimaryDisplay().workArea; win.setBounds(w); });
}

function applyHidden() {
  const s = store.get().settings;
  if (s.hiddenUntil > Date.now()) win.hide(); else win.showInactive();
}

function toggleSetting(key) {
  store.update(s => { s.settings[key] = !s.settings[key]; });
  const s = store.get().settings;
  if (key === 'onTop') win.setAlwaysOnTop(s.onTop, 'floating');
  if (key === 'autostart') setAutostart(s.autostart);
  send('settings', s);
  buildTray();
}

function setAutostart(on) {
  if (TESTING) return;
  const args = app.isPackaged ? [] : [ROOT];
  app.setLoginItemSettings({ openAtLogin: on, path: process.execPath, args });
}

function ensureDesktopShortcut() {
  if (TESTING) return;
  const lnk = path.join(app.getPath('desktop'), 'AI Pet.lnk');
  if (fs.existsSync(lnk)) return;
  const icon = path.join(ROOT, 'assets', 'paw.ico');
  try {
    shell.writeShortcutLink(lnk, {
      target: process.execPath, args: app.isPackaged ? '' : `"${ROOT}"`, cwd: ROOT,
      description: 'Your desktop pet', ...(fs.existsSync(icon) ? { icon, iconIndex: 0 } : {}),
    });
  } catch (e) { console.error('shortcut', e); }
}

let hideTimer = null;
function hideFor(minutes) {
  clearTimeout(hideTimer); // hiding twice / showing early must not leave an old "we're back" timer running
  store.update(s => { s.settings.hiddenUntil = Date.now() + minutes * 60000; });
  win.hide();
  hideTimer = setTimeout(() => { hideTimer = null; store.update(s => { s.settings.hiddenUntil = 0; }); win.showInactive(); buildTray(); ui.speak('one', "I'm back! 🐾"); }, minutes * 60000);
  buildTray();
}

function showPets() { clearTimeout(hideTimer); hideTimer = null; store.update(s => { s.settings.hiddenUntil = 0; }); win.showInactive(); buildTray(); }

const pack = () => store.get().pack || [];
/** Who speaks for a job: 'guard' = calm one if there is one, 'helper' = the other. */
const who = role => { const calm = pack().find(p => p.personality === 'calm'); return ((role === 'guard' ? calm : pack().find(p => p !== calm)) || pack()[0])?.id || 'one'; };

const SETTABLE = { focus: 'boolean', chatty: ['silent', 'quiet', 'normal'], size: ['small', 'medium', 'large'], ccAlerts: 'boolean', watch: 'boolean', onTop: 'boolean', autostart: 'boolean' };
function setSetting(key, value) {
  const rule = SETTABLE[key];
  if (!rule) return;
  if (rule === 'boolean') value = !!value; else if (!rule.includes(value)) return;
  store.update(s => { s.settings[key] = value; });
  if (key === 'onTop') win.setAlwaysOnTop(value, 'floating');
  if (key === 'autostart') setAutostart(value);
  send('settings', store.get().settings);
  buildTray();
}

function talk(withScreen = false, pet = 'one') { showPets(); if (pack().length) send('open-chat', { withScreen, pet }); else send('create'); }

const BRIEFING = () => `Morning briefing please. Do this quickly and read-only:
1) Google Calendar: my events today and tomorrow morning (${Intl.DateTimeFormat().resolvedOptions().timeZone} time).
2) Gmail: important unread emails from the last 24 hours (skip newsletters/promotions). For any that clearly need a reply, offer to make a draft — do not create drafts yet.
3) Pending work: git status of my project folders for uncommitted work or unpushed branches, and recent grok-hq activity if it is installed.
One short line in character in the bubble, then "---" and a tidy list grouped by Today / Emails / Pending, most urgent first. If Gmail or Calendar aren't connected, say so in one line and continue.`;

function runAction(action, arg) {
  switch (action) {
    case 'briefing':
      store.update(s => { s.stats.lastBriefing = new Date().toISOString(); });
      return brain.chat(BRIEFING(), { pet: who('helper') });
    case 'screen-help': return talk(true, who('helper'));
    case 'project': return openProject(arg);
    case 'handoff':
      return brain.chat(`Make a handoff note for another AI tool (Codex, Cursor or Grok) about what I'm working on right now. Look at my screen and recent grok-hq activity. Format after "---": Goal, Current state, Files/links, Next steps, Gotchas. Keep it under 200 words. Then copy it to my clipboard using a shell command (Set-Clipboard).`, { pet: who('guard'), withScreen: true });
    case 'stop': brain.stop(); for (const f of pendingPerms.values()) f('deny'); return;
    case 'new-chat': brain.newConversation(); return ui.speak('one', 'Fresh start. I forgot that conversation.');
    case 'hide': return hideFor(arg || 60);
    case 'toggle-watch':
      toggleSetting('watch');
      return ui.speak(who('guard'), store.get().settings.watch ? 'Eyes on. I glance at the screen when it changes. I can look, not touch.' : 'Eyes off. Not watching.');
    case 'create': showPets(); return send('create');
    case 'open': return brain.openTarget(String(arg || ''));
    case 'quit': return app.quit();
  }
}

async function openProject(name) {
  const p = projects.find(name);
  if (!p) return ui.speak(who('guard'), `No project called "${name}". Edit projects.json to add it.`);
  ui.emote(who('guard'), 'zoomies');
  const msg = await brain.openTarget(p.name);
  const st = await projects.status(p);
  let text = `${p.name}: opened.`;
  if (st) text += ` Branch ${st.branch.split('...')[0]}${st.changes ? `, ${st.changes} uncommitted change${st.changes > 1 ? 's' : ''}` : ', clean'}. Last commit: ${st.last}.`;
  ui.speak(who('guard'), text, msg, { offer: p.site ? `Check if ${p.name} is healthy: is ${p.site} up, and what is the latest Vercel deployment status? Keep it short.` : null, offerLabel: 'Check deploy' });
}

function summon(pet) {
  if (!win || !pack().some(p => p.id === pet)) return;
  if (!win.isVisible()) showPets();
  const c = screen.getCursorScreenPoint();
  const b = win.getBounds();
  win.focus();
  win.webContents.send('summon', { pet, x: c.x - b.x, y: c.y - b.y });
}

function buildTray() {
  const s = store.get().settings;
  const projectItems = projects.list.map(p => ({ label: p.name, click: () => openProject(p.name) }));
  const menu = Menu.buildFromTemplate([
    { label: 'Talk                              Ctrl+Alt+Space', click: () => talk(false) },
    { label: 'Help with my screen     Ctrl+Alt+D', click: () => talk(true, who('helper')) },
    ...pack().map((p, i) => ({ label: `${p.name}, come here        Ctrl+Alt+${i + 1}`, click: () => summon(p.id) })),
    { label: 'Pet creator…', click: () => runAction('create') },
    { label: 'Morning briefing', click: () => runAction('briefing') },
    { label: 'Projects', submenu: [...projectItems, { type: 'separator' }, { label: 'Edit project list…', click: () => shell.openPath(path.join(ROOT, 'projects.json')) }] },
    { label: 'Handoff note for another AI', click: () => runAction('handoff') },
    { type: 'separator' },
    { label: 'Focus mode (quiet)', type: 'checkbox', checked: !!s.focus, click: () => setSetting('focus', !s.focus) },
    { label: 'Watch my screen (look only)', type: 'checkbox', checked: s.watch, click: () => runAction('toggle-watch') },
    { label: 'Tell me when Claude Code finishes', type: 'checkbox', checked: s.ccAlerts !== false, click: () => setSetting('ccAlerts', s.ccAlerts === false) },
    { label: 'Always on top', type: 'checkbox', checked: s.onTop, click: () => toggleSetting('onTop') },
    { label: 'Start with Windows', type: 'checkbox', checked: s.autostart, click: () => toggleSetting('autostart') },
    { label: s.hiddenUntil > Date.now() ? 'Show' : 'Hide for 1 hour        Ctrl+Alt+H', click: () => (s.hiddenUntil > Date.now() ? showPets() : hideFor(60)) },
    { type: 'separator' },
    { label: 'Stop current task', click: () => runAction('stop') },
    { label: 'New conversation', click: () => runAction('new-chat') },
    { label: 'Quit', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
}

// ---------- always-on watching + active window tracking ----------
const watch = { lastGlance: 0, lastThumb: null, lastTitle: '', recent: [], log: [], ai: {}, lastSpoke: 0, glancing: false, wasIdle: false };

// Which AI tool (if any) a window belongs to, so the pets know when you're working with other AIs.
const AI_TOOLS = [
  ['Claude', /\bclaude\b/i], ['ChatGPT', /chatgpt|chat\.openai/i], ['Codex', /\bcodex\b/i], ['Cursor', /\bcursor\b/i],
  ['Grok', /\bgrok\b/i], ['Gemini', /\bgemini\b/i], ['Copilot', /copilot/i], ['Perplexity', /perplexity/i],
  ['Lovable', /lovable/i], ['v0', /\bv0\b/i], ['Bolt', /bolt\.new/i], ['OpenBot', /openbot/i], ['Windsurf', /windsurf/i],
];
function aiToolOf(w) { const s = `${w.process} ${w.title}`; return (AI_TOOLS.find(([, re]) => re.test(s)) || [])[0] || null; }
const hhmm = d => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

// A short plain-text picture of what you've been doing, given to the chat brain with every message.
function screenContext() {
  const lines = [];
  if (watch.lastTitle) lines.push(`Active window now: ${watch.recent[0] || watch.lastTitle}`);
  if (watch.log.length) lines.push('Recent window switches (newest first):\n' + watch.log.slice(0, 12).map(l => `  ${hhmm(l.at)} ${l.window}${l.ai ? ` [AI tool: ${l.ai}]` : ''}`).join('\n'));
  const ai = Object.entries(watch.ai).sort((a, b) => b[1].at - a[1].at).slice(0, 6);
  if (ai.length) lines.push('AI tools used today: ' + ai.map(([n, v]) => `${n} (last ${hhmm(v.at)}: ${v.title.slice(0, 60)})`).join('; '));
  if (watch.lastSeen?.note) lines.push(`Last screen glance ${hhmm(watch.lastSeen.at)}: ${watch.lastSeen.note}`);
  return lines.join('\n');
}

function thumbDiff(a, b) {
  if (!a || !b) return 1;
  const x = a.toBitmap(), y = b.toBitmap();
  if (x.length !== y.length) return 1;
  let diff = 0;
  for (let i = 0; i < x.length; i += 4) diff += Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]);
  return diff / (x.length / 4) / 765;
}

async function tick() {
  if (!win || win.isDestroyed()) return;
  let w;
  try { w = await helper.send({ op: 'window' }); } catch { return; }
  const s = store.get().settings;
  const idle = w.idleMs > 4 * 60 * 1000 && !process.env.PETS_WATCH_ANYWAY;
  if (idle !== watch.wasIdle) { watch.wasIdle = idle; send('idle', { idle, idleMs: w.idleMs }); }
  if (w.process && w.process !== 'electron') watch.lastProcess = w.process;
  if (w.title && w.title !== watch.lastTitle && w.process !== 'electron') {
    watch.lastTitle = w.title;
    watch.recent = [`${w.process}: ${w.title}`.slice(0, 90), ...watch.recent.filter(r => !r.endsWith(w.title.slice(0, 60)))].slice(0, 6);
    if (!SENSITIVE.test(w.title)) {
      const ai = aiToolOf(w);
      watch.log = [{ at: Date.now(), window: `${w.process}: ${w.title}`.slice(0, 110), ai }, ...watch.log].slice(0, 40);
      if (ai) watch.ai[ai] = { at: Date.now(), title: w.title };
    }
    send('window', { title: w.title, process: w.process });
  }
  // when watching is on: idle or hidden doesn't stop the eyes (unchanged screens are skipped below, so it costs nothing)
  if (!s.watch || !pack().length || brain.busy || watch.glancing) return;
  if (SENSITIVE.test(w.title)) { send('watching', { state: 'private' }); return; }
  const since = Date.now() - watch.lastGlance;
  if (since < s.watchSeconds * 1000) return;
  watch.glancing = true;
  try {
    const shot = await captureScreen(electron, { maxWidth: 1024 });
    const changed = thumbDiff(shot.small, watch.lastThumb);
    if (changed < 0.02 && since < 10 * 60 * 1000) return; // nothing new on screen
    watch.lastThumb = shot.small;
    watch.lastGlance = Date.now();
    send('watching', { state: 'glance' });
    const t0 = Date.now();
    const r = await brain.glance(shot, w, watch.recent.join(' | '));
    console.log(`[glance ${Date.now() - t0}ms] ${w.process}: ${String(w.title).slice(0, 50)} → ${JSON.stringify(r)}`);
    const seen = String(r?.seen || '').slice(0, 120);
    watch.lastSeen = { at: new Date().toISOString(), window: `${w.process}: ${w.title}`, note: seen || r?.text || '' };
    if (seen) store.update(st => {
      const a = st.activity || (st.activity = []);
      if (a[0]?.seen !== seen) a.unshift({ at: Date.now(), seen, app: w.process });
      const cutoff = Date.now() - 3 * 86400000;
      st.activity = a.filter(x => x.at > cutoff).slice(0, 400);
    });
    // how chatty may the watcher be? focus/silent: only errors and risks; quiet: no nudges, 10 min apart
    const urgent = ['error', 'risk'].includes(r?.why);
    const quietish = s.focus || s.chatty === 'silent';
    const allowed = urgent || (!quietish && !(s.chatty === 'quiet' && r?.why === 'distraction'));
    const gap = urgent ? 90 * 1000 : s.chatty === 'quiet' ? 10 * 60 * 1000 : 3 * 60 * 1000;
    if (r && r.speak && r.text && allowed && !idle && s.hiddenUntil < Date.now() && Date.now() - watch.lastSpoke > gap) {
      watch.lastSpoke = Date.now();
      const pet = brain.petId(r.pet);
      if (r.emote) ui.emote(pet, r.emote);
      ui.speak(pet, String(r.text).slice(0, 200), '', { offer: r.offer || null, offerLabel: 'Help me', offerScreen: true });
    }
  } catch (e) {
    console.error('watch', e.message);
  } finally {
    watch.glancing = false;
    send('watching', { state: store.get().settings.watch ? 'on' : 'off' });
  }
}

// ---------- IPC ----------
function wireIpc() {
  ipcMain.on('capture-mouse', (_e, on) => { if (win) win.setIgnoreMouseEvents(!on, { forward: true }); });
  ipcMain.on('focus', () => { win?.focus(); });
  ipcMain.on('blur', () => { win?.blur(); });
  ipcMain.on('chat', (_e, { text, pet, withScreen }) => {
    const t = String(text || '').trim();
    if (!t) return;
    const p = projects.find(t);
    if (p) return openProject(p.name);
    brain.chat(t, { pet, withScreen });
  });
  ipcMain.on('perm-answer', (_e, { id, answer }) => { pendingPerms.get(id)?.(answer); });
  ipcMain.on('action', (_e, { action, arg }) => runAction(action, arg));
  ipcMain.on('tray-icon', (_e, dataUrl) => { tray?.setImage(nativeImage.createFromDataURL(dataUrl)); });
  ipcMain.on('state-update', (_e, patch) => {
    store.update(s => {
      if (patch.pets) for (const d of ['one', 'two']) if (patch.pets[d]) Object.assign(s.pets[d], patch.pets[d]);
      if (patch.bone && !s.bones.some(b => b.id === patch.bone.id)) s.bones.push({ ...patch.bone, at: new Date().toISOString() });
      if (patch.lastSeen) s.stats.lastSeen = patch.lastSeen;
    });
  });
  ipcMain.handle('get-state', () => ({ ...store.get(), projects: projects.list.map(p => p.name), today: new Date().toISOString() }));
  ipcMain.handle('save-pack', (_e, raw) => {
    const next = cleanPack(raw);
    if (!next.length) return null;
    const first = !pack().length;
    store.update(s => { s.pack = next; s.sessionId = null; }); // new character = new conversation
    store.flush();
    registerSummons(); buildTray();
    tray.setToolTip(next.map(p => p.name).join(' & '));
    if (first) ensureDesktopShortcut();
    return next;
  });
  ipcMain.handle('grok-search', (_e, terms) => grokSearch(terms));
  ipcMain.handle('get-activity', () => store.get().activity || []);
  ipcMain.on('set-setting', (_e, { key, value }) => setSetting(key, value));
}

// "come here": the pet runs to your mouse and opens its menu (arrow keys + Enter to pick)
function registerSummons() {
  ['one', 'two'].forEach((id, i) => {
    const key = `Control+Alt+${i + 1}`;
    globalShortcut.unregister(key);
    if (pack().some(p => p.id === id) && !globalShortcut.register(key, () => summon(id))) console.error('[shortcut] taken:', key);
  });
}

app.whenReady().then(() => {
  store = new Store(app.getPath('userData'));
  helper = new WinHelper();
  projects = new Projects(path.join(ROOT, 'projects.json'));
  brain = new PetBrain({ electron, store, helper, ui, projects });
  createWindow();
  tray = new Tray(nativeImage.createEmpty());
  tray.setToolTip(pack().map(p => p.name).join(' & ') || 'AI Pet Creator');
  tray.on('click', () => talk(false));
  buildTray();
  wireIpc();
  globalShortcut.register('Control+Alt+Space', () => talk(false));
  globalShortcut.register('Control+Alt+D', () => talk(true, who('helper')));
  globalShortcut.register('Control+Alt+H', () => (win.isVisible() ? hideFor(60) : showPets()));
  registerSummons();
  if (store.get().settings.autostart) setAutostart(true);
  if (pack().length) ensureDesktopShortcut();
  brain.getScreenContext = screenContext;
  startBridge({ app, electron, brain, helper, ui, captureScreen, getSeen: () => ({ last: watch.lastSeen || null, recentWindows: watch.recent }) });
  setInterval(tick, 4000);
  // Claude Code sessions: say when one finishes or needs you (unless you're already looking at Claude)
  new ClaudeCodeWatcher({
    ignore: id => brain.ownSessions.has(id) || id === store.get().sessionId,
    isLooking: () => /^claude$/i.test(watch.lastProcess || ''),
    onEvent: ev => {
      const s = store.get().settings;
      if (!pack().length || s.ccAlerts === false || s.hiddenUntil > Date.now()) return;
      console.log(`[ccwatch] ${ev.kind} ${ev.project}`);
      if (ev.kind === 'done') ui.speak(who('helper'), `Claude Code finished in ${ev.project} ✅`, ev.summary ? `**Last message:** ${ev.summary}${ev.summary.length >= 160 ? '…' : ''}` : '', { cc: true });
      else ui.speak(who('guard'), `Claude Code in ${ev.project} is waiting for your answer.`, '', { cc: true });
      ui.emote(who(ev.kind === 'done' ? 'helper' : 'guard'), ev.kind === 'done' ? 'wag' : 'bark');
    },
  }).start();
  // dev: PETS_UI_TEST=dir walks through the creator, menu, settings and games, and saves screenshots there
  if (process.env.PETS_UI_TEST) setTimeout(() => require('../tools/ui-test')({ win, out: process.env.PETS_UI_TEST, app }).catch(e => { console.error('[ui-test]', e); app.exit(1); }), 2500);
  // dev: PETS_TEST="message" sends a chat on startup (used to test the brain end to end)
  if (process.env.PETS_TEST) setTimeout(() => brain.chat(process.env.PETS_TEST, { withScreen: !!process.env.PETS_TEST_SCREEN }), 6000);
});

app.on('second-instance', () => talk(false));
app.on('will-quit', () => { globalShortcut.unregisterAll(); store?.flush(); helper?.stop(); });
app.on('window-all-closed', () => app.quit());
