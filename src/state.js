// Everything the pets remember between restarts. Plain JSON in the app's data folder.
const fs = require('fs');
const path = require('path');

const DEFAULTS = () => ({
  firstMet: new Date().toISOString(),
  sessionId: null,
  pack: null,          // the pets this person made (see renderer/config.js); null = show the creator
  pets: {              // needs and counters, per pet slot
    one: { happiness: 90, energy: 95, hunger: 25, treats: 0, pets: 0 },
    two: { happiness: 80, energy: 90, hunger: 20, treats: 0, pets: 0 },
  },
  bones: [],           // easter eggs found: [{ id, name, at }]
  memories: [],        // things the user told them to remember: [{ text, at }]
  settings: {
    watch: false,      // screen watching (opt-in)
    watchSeconds: 90,  // how often they glance at the screen when it changes
    onTop: true,
    muted: false,
    autostart: false,  // start with Windows (opt-in)
    hiddenUntil: 0,
    focus: false,      // focus mode: no chatter, watcher only speaks for errors / risks
    chatty: 'normal',  // 'silent' | 'quiet' | 'normal' — how often they talk on their own
    size: 'small',     // 'small' | 'medium' | 'large'
    ccAlerts: true,    // say when a Claude Code session finishes or needs you
  },
  activity: [],        // [{ at, seen, app }] from screen glances, newest first (the "Today" timeline)
  stats: { chats: 0, tasks: 0, lastBriefing: null, lastSeen: null },
});

function merge(base, extra) {
  if (!extra || typeof extra !== 'object' || Array.isArray(base)) return extra ?? base;
  const out = { ...base };
  for (const k of Object.keys(extra)) {
    out[k] = base && typeof base[k] === 'object' && !Array.isArray(base[k]) && base[k] !== null
      ? merge(base[k], extra[k]) : extra[k];
  }
  return out;
}

class Store {
  constructor(dir) {
    this.file = path.join(dir, 'state.json');
    let saved = null;
    try { saved = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch {}
    this.data = merge(DEFAULTS(), saved);
    this.timer = null;
  }
  get() { return this.data; }
  update(fn) {
    fn(this.data);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 400);
    return this.data;
  }
  flush() {
    clearTimeout(this.timer);
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }
}

module.exports = { Store };
