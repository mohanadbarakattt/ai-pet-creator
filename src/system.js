// Talks to the PowerShell helper (mouse, keyboard, active window) and takes screenshots.
const { spawn } = require('child_process');
const path = require('path');
const readline = require('readline');

class WinHelper {
  constructor() {
    this.pending = new Map();
    this.nextId = 1;
    this.start();
  }

  start() {
    // Electron packs files into app.asar; the helper must be read from disk.
    const script = path.join(__dirname, 'helper.ps1').replace('app.asar', 'app.asar.unpacked');
    this.proc = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script], {
      windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
    });
    readline.createInterface({ input: this.proc.stdout }).on('line', line => {
      let msg;
      try { msg = JSON.parse(line); } catch { return; }
      const p = this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id);
      msg.ok ? p.resolve(msg) : p.reject(new Error(msg.error || 'helper failed'));
    });
    this.proc.stderr.on('data', d => console.error('[helper]', String(d).trim()));
    this.proc.on('exit', () => {
      for (const p of this.pending.values()) p.reject(new Error('helper exited'));
      this.pending.clear();
      if (!this.stopped) setTimeout(() => this.start(), 2000);
    });
  }

  send(cmd, timeoutMs = 8000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.proc.stdin.write(JSON.stringify({ ...cmd, id }) + '\n');
      setTimeout(() => {
        if (this.pending.delete(id)) reject(new Error('helper timed out'));
      }, timeoutMs);
    });
  }

  stop() { this.stopped = true; try { this.proc.kill(); } catch {} }
}

/**
 * Screenshot of the primary display, scaled so 1 image pixel = 1 screen coordinate used by click().
 * Returns { base64, width, height } (PNG). `hide` hides the pets window during capture.
 */
async function captureScreen(electron, { maxWidth = 1280, hide } = {}) {
  const { desktopCapturer, screen } = electron;
  const d = screen.getPrimaryDisplay();
  const w = d.bounds.width;
  const h = d.bounds.height;
  const scale = Math.min(1, maxWidth / w);
  const size = { width: Math.round(w * scale), height: Math.round(h * scale) };
  if (hide) await hide(true);
  try {
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size });
    const src = sources.find(s => String(s.display_id) === String(d.id)) || sources[0];
    const img = src.thumbnail;
    const jpeg = img.toJPEG(70);
    return { base64: jpeg.toString('base64'), mediaType: 'image/jpeg', width: size.width, height: size.height, scale, small: img.resize({ width: 32 }) };
  } finally {
    if (hide) await hide(false);
  }
}

module.exports = { WinHelper, captureScreen };
