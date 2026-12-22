'use strict';
// What the owner sees on top of other apps while Golem works: a border, a marker on the next step, and a small bar with
// Stop. All of it is left out of the pictures Golem takes.
const path = require('node:path');
class Overlay {
  constructor({ electron, session, permissions, getWindow, answer, locked }) {
    Object.assign(this, { e: electron, permissions, getWindow }); this.frame = null; this.bar = null; this.session = session; this.low = true; this.min = false;
    electron.ipcMain.on('golem:bar', (event, act, value) => {
      if (!this.bar || event.sender !== this.bar.webContents || locked()) return; const x = session.s;
      if (act === 'stop') session.stopTask(); else if (act === 'end') session.end(); else if (act === 'pause') session.pause('You paused it.'); else if (act === 'resume') session.resume();
      else if (act === 'show') this.showMain(); else if (act === 'type') { this.bar.setFocusable(true); this.bar.focus(); } else if (act === 'typed') { this.bar.setFocusable(false); if (typeof value === 'string' && value.trim()) session.tell(value.slice(0, 2000)).catch(() => {}); }
      else if ((act === 'yes' || act === 'no') && typeof value === 'string' && permissions.pending().some(a => a.id === value && a.ref?.computer === x?.id)) answer(value, act === 'yes').catch(() => {});
      else if (act === 'size' && Number.isInteger(value)) this.place(Math.min(Math.max(value, 48), 320));
    });
    permissions.listeners.add(() => this.push());
  }
  window(extra) {
    const w = new this.e.BrowserWindow({ frame: false, transparent: true, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, focusable: false, hasShadow: false, show: false, alwaysOnTop: true, title: 'Golem', ...extra, webPreferences: { preload: path.join(__dirname, 'bar-preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false } });
    w.setAlwaysOnTop(true, 'screen-saver'); w.setContentProtection(true); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', e => e.preventDefault()); return w;
  }
  dip(r) { const box = { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.w), height: Math.round(r.h) }; return process.platform === 'win32' ? this.e.screen.screenToDipRect(null, box) : box; }
  open() {
    const area = this.dip(this.session.s.screen); this.area = area;
    this.frame = this.window({ ...area, enableLargerThanScreen: true }); this.frame.setIgnoreMouseEvents(true); this.frame.loadURL('golem://app/shell/overlay.html'); this.frame.once('ready-to-show', () => this.frame?.showInactive());
    this.bar = this.window({ width: 520, height: 56 }); this.place(56); this.bar.loadURL('golem://app/shell/bar.html'); this.bar.webContents.on('did-finish-load', () => this.push()); this.bar.once('ready-to-show', () => this.bar?.showInactive());
    this.getWindow()?.setContentProtection(true);
  }
  place(height) { if (!this.bar) return; this.height = height; const d = this.e.screen.getDisplayMatching(this.area).workArea, w = Math.min(520, d.width - 20); this.bar.setBounds({ x: Math.round(d.x + (d.width - w) / 2), y: this.low ? d.y + d.height - height - 10 : d.y + 10, width: w, height }); }
  dodge() { this.low = !this.low; this.place(this.height || 56); } // out of the way when it covers what Golem needs
  close() { for (const w of [this.frame, this.bar]) if (w && !w.isDestroyed()) w.destroy(); this.frame = this.bar = null; const m = this.getWindow(); if (m && !m.isDestroyed()) m.setContentProtection(false); if (this.min) this.showMain(); }
  working(on) { const w = this.getWindow(); if (!w || w.isDestroyed()) return; if (on) { this.min = true; w.minimize(); } else if (this.min) this.showMain(); }
  showMain() { this.min = false; const w = this.getWindow(); if (!w || w.isDestroyed()) return; if (w.isMinimized()) w.restore(); w.show(); }
  update(v) { const live = v.session && v.session.state !== 'ended'; if (live && !this.bar) this.open(); if (!live && this.bar) this.close(); this.push(v); }
  push(v = this.session.view()) {
    const s = v.session; if (!s || !this.bar || this.bar.isDestroyed()) return; const ap = this.permissions.pending().find(a => a.ref?.computer === s.id);
    this.bar.webContents.send('golem:bar', { state: s.state, note: s.note, asking: s.asking, approval: ap ? { id: ap.id, text: ap.summary, why: ap.reason } : null }); this.frame.webContents.send('golem:bar', { state: s.state });
  }
  mark(box, screen, ms) { if (!this.frame || this.frame.isDestroyed()) return; const b = this.dip({ x: box.x, y: box.y, w: Math.max(box.w, 8), h: Math.max(box.h, 8) }); void screen; this.frame.webContents.send('golem:bar', { mark: { x: b.x - this.area.x, y: b.y - this.area.y, w: b.width, h: b.height, label: box.label, ms } }); }
}
module.exports = { Overlay };
