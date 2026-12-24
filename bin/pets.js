#!/usr/bin/env node
// CLI for Claude Code (or you) to use your pets' eyes and hands.
//   node pets.js look                      -> saves a screenshot, prints its path + active window
//   node pets.js window                    -> active window
//   node pets.js seen                      -> what the always-on watcher saw last + recent windows
//   node pets.js do "task" [--pet two] [--no-screen]  -> a pet does a GUI task (asks the user before risky steps), prints report
//   node pets.js say "text" [--pet two]   -> a pet says something on screen (e.g. "done, come check")
const fs = require('fs');
const path = require('path');
const http = require('http');

const info = path.join(process.env.APPDATA || '', 'ai-pet-creator', 'bridge.json');
const args = process.argv.slice(2);
const cmd = args[0];
const flag = n => args.includes(n);
const opt = n => { const i = args.indexOf(n); return i > -1 ? args[i + 1] : undefined; };
const text = args.slice(1).filter((a, i, all) => !a.startsWith('--') && !(i > 0 && all[i - 1] === '--pet')).join(' ');

if (!cmd || !['look', 'window', 'seen', 'do', 'say', 'health'].includes(cmd)) {
  console.log('usage: pets look | window | seen | do "task" [--pet two] [--no-screen] | say "text" [--pet two]');
  process.exit(1);
}
if (!fs.existsSync(info)) { console.error('Your pet is not running. Start it from the Desktop shortcut "AI Pet", or with npm start.'); process.exit(2); }
const { port, token } = JSON.parse(fs.readFileSync(info, 'utf8'));

function call(method, p, payload) {
  return new Promise((resolve, reject) => {
    const data = payload ? JSON.stringify(payload) : null;
    const req = http.request({ host: '127.0.0.1', port, path: p, method, headers: { 'x-pets-token': token, 'content-type': 'application/json' } }, res => {
      let b = ''; res.on('data', c => (b += c)); res.on('end', () => { try { resolve({ code: res.statusCode, body: JSON.parse(b) }); } catch { resolve({ code: res.statusCode, body: b }); } });
    });
    req.on('error', e => reject(e));
    if (data) req.write(data);
    req.end();
  });
}

(async () => {
  try {
    let r;
    if (cmd === 'do') {
      if (!text) throw new Error('give the task in quotes');
      r = await call('POST', '/do', { task: text, pet: opt('--pet') || 'one', screen: !flag('--no-screen') });
    } else if (cmd === 'say') r = await call('POST', '/say', { text, pet: opt('--pet') || 'one' });
    else r = await call('GET', '/' + cmd);
    const b = r.body;
    if (cmd === 'look' && b.path) console.log(`Screenshot: ${b.path}\nSize: ${b.width}x${b.height}\nActive window: ${b.window}\n(Read the image file to see the screen.)`);
    else if (cmd === 'do' && b.reply !== undefined) console.log((b.ok ? '' : `NOT FINISHED: ${b.error}\n`) + b.reply);
    else console.log(typeof b === 'string' ? b : JSON.stringify(b, null, 2));
    process.exit(r.code < 300 ? 0 : 3);
  } catch (e) {
    console.error(/ECONNREFUSED/.test(e.message) ? 'Your pet is not running. Start it from the Desktop shortcut "AI Pet", or with npm start.' : e.message);
    process.exit(2);
  }
})();
