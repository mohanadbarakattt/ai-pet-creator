// Watches Claude Code session logs (~/.claude/projects/*/*.jsonl) and tells the user when a session
// you aren't looking at finishes its turn or is waiting on a question/plan answer.
// Read-only: it only reads the tail of recently written log files.
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(os.homedir(), '.claude', 'projects');
const NEEDS_YOU = new Set(['AskUserQuestion', 'ExitPlanMode']);

function readTail(file, bytes = 64 * 1024) {
  const size = fs.statSync(file).size;
  const fd = fs.openSync(file, 'r');
  try {
    const len = Math.min(bytes, size);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, size - len);
    return buf.toString('utf8');
  } finally { fs.closeSync(fd); }
}

/** Last user/assistant turn of a session log → { state: 'done'|'needs-you'|'working', cwd, sessionId, sidechain } */
function lastTurn(file) {
  const lines = readTail(file).split('\n').filter(Boolean).reverse();
  for (const line of lines) {
    let j;
    try { j = JSON.parse(line); } catch { continue; } // first line of the tail may be cut
    if (j.type !== 'assistant' && j.type !== 'user') continue;
    const base = { cwd: j.cwd, sessionId: j.sessionId, sidechain: !!j.isSidechain };
    if (j.type === 'user') return { ...base, state: 'working' };
    const blocks = Array.isArray(j.message?.content) ? j.message.content : [];
    const asks = blocks.find(b => b.type === 'tool_use' && NEEDS_YOU.has(b.name));
    if (asks) return { ...base, state: 'needs-you', tool: asks.name };
    if (j.message?.stop_reason === 'end_turn') {
      const text = blocks.filter(b => b.type === 'text').map(b => b.text).join(' ').trim();
      return { ...base, state: 'done', text };
    }
    return { ...base, state: 'working' };
  }
  return null;
}

class ClaudeCodeWatcher {
  /** onEvent({ kind: 'done'|'needs-you', project, cwd, summary }) ; ignore(sessionId) → bool ; isLooking() → bool */
  constructor({ onEvent, ignore, isLooking }) {
    Object.assign(this, { onEvent, ignore, isLooking });
    this.files = new Map(); // file → { mtime, notified }
    this.started = Date.now();
  }

  start(ms = 5000) { this.timer = setInterval(() => this.scan().catch(e => console.error('[ccwatch]', e.message)), ms); }
  stop() { clearInterval(this.timer); }

  async scan() {
    if (!fs.existsSync(ROOT)) return;
    const now = Date.now();
    for (const dir of fs.readdirSync(ROOT)) {
      const full = path.join(ROOT, dir);
      let names;
      try { names = fs.readdirSync(full).filter(n => n.endsWith('.jsonl')); } catch { continue; }
      for (const n of names) {
        const file = path.join(full, n);
        let st;
        try { st = fs.statSync(file); } catch { continue; }
        const mtime = st.mtimeMs;
        if (now - mtime > 30 * 60000) { this.files.delete(file); continue; } // only sessions active in the last 30 min
        const rec = this.files.get(file);
        if (!rec) { this.files.set(file, { mtime, notified: mtime < this.started ? mtime : 0 }); continue; }
        if (mtime !== rec.mtime) { rec.mtime = mtime; continue; } // still being written: wait until it settles
        if (rec.notified === mtime || now - mtime < 6000) continue; // settled for 6 s, once per change
        rec.notified = mtime;
        let t;
        try { t = lastTurn(file); } catch { continue; }
        if (!t || t.sidechain || t.state === 'working' || this.ignore?.(t.sessionId)) continue;
        if (this.isLooking?.()) continue; // you're already looking at Claude
        const project = t.cwd ? path.basename(t.cwd) : dir;
        const summary = t.state === 'done' ? (t.text || '').replace(/\s+/g, ' ').slice(0, 160) : t.tool;
        this.onEvent({ kind: t.state, project, cwd: t.cwd, summary });
      }
    }
  }
}

module.exports = { ClaudeCodeWatcher, lastTurn };
