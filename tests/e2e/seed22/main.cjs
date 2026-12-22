'use strict';
// Leaves a data folder behind exactly the way Golem 2.2 did: browser storage of a file:// page plus two text files.
const { app, BrowserWindow, session } = require('electron'), fs = require('node:fs'), path = require('node:path');
app.whenReady().then(async () => {
  const seed = JSON.parse(fs.readFileSync(process.env.GOLEM_SEED, 'utf8')), win = new BrowserWindow({ show: false });
  await win.loadFile(path.join(__dirname, 'page.html'));
  await win.webContents.executeJavaScript(`for (const [k, v] of Object.entries(${JSON.stringify(seed.storage)})) localStorage.setItem(k, v)`);
  session.defaultSession.flushStorageData();
  for (const [f, t] of Object.entries(seed.files)) fs.writeFileSync(path.join(app.getPath('userData'), f), t);
  setTimeout(() => app.quit(), 700);
});
