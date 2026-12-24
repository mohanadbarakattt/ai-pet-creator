// Usage: electron tools/snap.js <html> <out.png> [w] [h] [delayMs]
const { app, BrowserWindow } = require('electron');
const fs = require('fs'); const path = require('path');
const [html, out, w = 1200, h = 560, delay = 700] = process.argv.slice(2);
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: +w, height: +h, show: false, webPreferences: { offscreen: true } });
  await win.loadFile(path.resolve(html));
  await new Promise(r => setTimeout(r, +delay));
  const img = await win.webContents.capturePage();
  fs.writeFileSync(out, img.toPNG()); app.quit();
});
