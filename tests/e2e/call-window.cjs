'use strict';
// A plain browser window for the test of the call page, with a pretend camera and microphone. It is not a part of Golem.
const { app, BrowserWindow, session } = require('electron');
app.setPath('userData', process.env.CALL_DIR);
app.whenReady().then(() => { session.defaultSession.setPermissionRequestHandler((_c, _k, cb) => cb(true)); session.defaultSession.setPermissionCheckHandler(() => true); new BrowserWindow({ width: Number(process.env.CALL_WIDTH) || 390, height: 800, useContentSize: true, webPreferences: { sandbox: true, contextIsolation: true, autoplayPolicy: 'no-user-gesture-required' } }).loadURL(process.env.CALL_URL); });
app.on('window-all-closed', () => app.quit());
