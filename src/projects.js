// the user's projects, from projects.json (editable), plus quick local status without using AI.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

class Projects {
  constructor(file) { this.file = file; this.load(); }

  load() {
    try { this.list = JSON.parse(fs.readFileSync(this.file, 'utf8')).projects || []; }
    catch { this.list = []; }
  }

  find(text) {
    const t = String(text || '').toLowerCase().replace(/^(open|switch to|go to|افتح)\s+/, '').trim();
    if (!t) return null;
    return this.list.find(p => p.name.toLowerCase() === t || (p.aliases || []).some(a => a.toLowerCase() === t)) || null;
  }

  summary() {
    return this.list.map(p => `- ${p.name}${p.folder ? ' | folder ' + p.folder : ''}${p.repo ? ' | ' + p.repo : ''}${p.site ? ' | ' + p.site : ''}`).join('\n');
  }

  /** git branch + uncommitted changes + last commit, fast and local. */
  status(p) {
    return new Promise(resolve => {
      if (!p.folder || !fs.existsSync(path.join(p.folder, '.git'))) return resolve(null);
      execFile('git', ['-C', p.folder, 'status', '--short', '--branch'], { windowsHide: true, timeout: 8000 }, (e, out) => {
        if (e) return resolve(null);
        const lines = out.trim().split('\n');
        const branch = (lines[0] || '').replace(/^## /, '');
        execFile('git', ['-C', p.folder, 'log', '-1', '--format=%s (%cr)'], { windowsHide: true, timeout: 8000 }, (e2, last) => {
          resolve({ branch, changes: lines.length - 1, last: (last || '').trim() });
        });
      });
    });
  }
}

module.exports = { Projects };
