// Local bridge so Claude Code (or any script on this laptop) can use the dogs' eyes and hands.
// Listens on 127.0.0.1 only and needs a random token stored in %APPDATA%\raad-and-spiky\bridge.json.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const PORT = 47821;
const SHOTS = path.join(os.tmpdir(), 'raad-spiky');

function startBridge({ app, electron, brain, helper, ui, captureScreen, getSeen }) {
  const token = crypto.randomBytes(18).toString('hex');
  const infoFile = path.join(app.getPath('userData'), 'bridge.json');
  fs.mkdirSync(SHOTS, { recursive: true });

  const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
  const body = req => new Promise(r => { let b = ''; req.on('data', c => { b += c; if (b.length > 1e5) req.destroy(); }); req.on('end', () => { try { r(JSON.parse(b || '{}')); } catch { r({}); } }); });

  async function look() {
    const shot = await captureScreen(electron, { maxWidth: 1600, hide: ui.hideForCapture });
    const file = path.join(SHOTS, `screen-${Date.now()}.jpg`);
    fs.writeFileSync(file, Buffer.from(shot.base64, 'base64'));
    // keep only the last 6 screenshots
    fs.readdirSync(SHOTS).filter(f => f.startsWith('screen-')).sort().slice(0, -6).forEach(f => fs.rmSync(path.join(SHOTS, f), { force: true }));
    let win = null;
    try { win = await helper.send({ op: 'window' }); } catch {}
    return { path: file, width: shot.width, height: shot.height, window: win ? `${win.process}: ${win.title}` : null };
  }

  const server = http.createServer(async (req, res) => {
    if (req.socket.remoteAddress !== '127.0.0.1' && req.socket.remoteAddress !== '::ffff:127.0.0.1') return json(res, 403, { error: 'local only' });
    if (req.headers['x-pets-token'] !== token) return json(res, 401, { error: 'bad token' });
    const url = new URL(req.url, 'http://x');
    try {
      if (url.pathname === '/health') return json(res, 200, { ok: true, busy: brain.busy });
      if (url.pathname === '/look') { ui.emote('spiky', 'sniff'); return json(res, 200, await look()); }
      if (url.pathname === '/window') return json(res, 200, await helper.send({ op: 'window' }));
      if (url.pathname === '/seen') return json(res, 200, getSeen());
      if (url.pathname === '/say' && req.method === 'POST') {
        const b = await body(req);
        ui.speak(b.dog === 'raad' ? 'raad' : 'spiky', String(b.text || '').slice(0, 300));
        return json(res, 200, { ok: true });
      }
      if (url.pathname === '/do' && req.method === 'POST') {
        const b = await body(req);
        const task = String(b.task || '').trim();
        if (!task) return json(res, 400, { error: 'task is required' });
        const dog = b.dog === 'spiky' ? 'spiky' : 'raad';
        console.log(`[bridge] Claude Code asks ${dog}: ${task.slice(0, 120)}`);
        ui.speak(dog, dog === 'raad' ? 'Claude Code needs paws. On it.' : 'Claude Code asked for help! Yalla 🐾', '', { quiet: true });
        const r = await brain.chat(task, { dog, withScreen: b.screen !== false, source: 'claude-code' });
        return json(res, r?.ok ? 200 : 409, r || { ok: false, error: 'no result' });
      }
      json(res, 404, { error: 'unknown endpoint' });
    } catch (e) {
      json(res, 500, { error: String(e.message || e) });
    }
  });
  server.requestTimeout = 0;
  server.headersTimeout = 0;
  server.on('error', e => console.error('[bridge]', e.message));
  server.listen(PORT, '127.0.0.1', () => {
    fs.writeFileSync(infoFile, JSON.stringify({ port: PORT, token, pid: process.pid }));
    console.log(`[bridge] listening on 127.0.0.1:${PORT}`);
  });
  return server;
}

module.exports = { startBridge, PORT };
