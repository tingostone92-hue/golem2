'use strict';
const { newId, nowIso } = require('./core/util.cjs');

const safeURL = value => {
  let url;
  try { url = new URL(String(value || '').trim()); } catch { throw new Error('Enter a complete website address.'); }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error('The Golem browser only opens http and https pages.');
  return url.href;
};

class GolemBrowser {
  constructor({ BrowserWindow, WebContentsView, session, store, preload, home }) {
    Object.assign(this, { BrowserWindow, WebContentsView, session, store, preload, home });
    this.window = null;
    this.tabs = [];
    this.active = '';
    this.sessionRow = null;
    this.bounds = { x: 0, y: 112, width: 900, height: 600 };
  }
  list() { return this.store.get('browser-sessions', []); }
  logs() {
    const active = this.sessionRow ? [{ ...this.sessionRow, active: true }] : [];
    return [...active, ...this.list()].map(row => ({
      id: row.id, startedAt: row.startedAt, endedAt: row.endedAt || '',
      lengthMs: Math.max(0, Date.parse(row.endedAt || nowIso()) - Date.parse(row.startedAt)),
      chatId: row.chatId || '', active: !!row.active
    }));
  }
  state() {
    return { sessionId: this.sessionRow?.id || '', tabs: this.tabs.map(({ id, url, title }) => ({ id, url, title })), active: this.active };
  }
  emit() { if (this.window && !this.window.isDestroyed()) this.window.webContents.send('golem:event', 'browser-state', this.state()); }
  start(url = '') {
    if (!this.sessionRow) this.sessionRow = { id: newId('bs'), startedAt: nowIso(), chatId: '' };
    if (!this.window || this.window.isDestroyed()) {
      this.window = new this.BrowserWindow({
        width: 1440, height: 900, minWidth: 800, minHeight: 600, show: false, title: 'Golem Browser',
        autoHideMenuBar: true,
        webPreferences: { preload: this.preload, contextIsolation: true, nodeIntegration: false, sandbox: true }
      });
      this.window.on('resize', () => this.resize());
      this.window.on('closed', () => { this.window = null; this.end(); });
      this.window.once('ready-to-show', () => { this.window?.maximize(); this.window?.show(); this.emit(); });
      this.window.loadURL(this.home);
    } else {
      this.window.show();
      this.window.focus();
    }
    if (url) this.addTab(url);
    else if (!this.tabs.length) this.addTab('https://www.google.com/');
    return this.state();
  }
  addTab(value) {
    const url = safeURL(value || 'https://www.google.com/'), id = newId('bt'), ses = this.session.fromPartition('persist:golem-browser');
    ses.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    ses.setPermissionCheckHandler(() => false);
    const view = new this.WebContentsView({ webPreferences: { session: ses, contextIsolation: true, nodeIntegration: false, sandbox: true } });
    const tab = { id, url, title: new URL(url).hostname, view };
    view.webContents.setWindowOpenHandler(({ url: target }) => {
      try { this.addTab(target); } catch { /* The blocked target is not opened. */ }
      return { action: 'deny' };
    });
    view.webContents.on('will-navigate', (event, target) => {
      try { safeURL(target); } catch { event.preventDefault(); }
    });
    view.webContents.on('did-navigate', (_event, target) => { tab.url = target; this.emit(); });
    view.webContents.on('page-title-updated', (_event, title) => { tab.title = String(title || new URL(tab.url).hostname).slice(0, 100); this.emit(); });
    this.tabs.push(tab);
    this.active = id;
    if (this.window) this.window.contentView.addChildView(view);
    view.setBounds(this.bounds);
    view.webContents.loadURL(url).catch(() => {});
    for (const other of this.tabs) other.view.setVisible(other.id === id);
    this.emit();
    return id;
  }
  tab(id) {
    const row = this.tabs.find(x => x.id === id);
    if (!row) throw new Error('That browser tab is no longer open.');
    return row;
  }
  navigate(url, id = this.active) {
    const row = this.tab(id), target = safeURL(url);
    row.url = target;
    row.view.webContents.loadURL(target).catch(() => {});
    this.emit();
    return this.state();
  }
  select(id) {
    this.tab(id);
    this.active = id;
    for (const row of this.tabs) row.view.setVisible(row.id === id);
    this.emit();
    return this.state();
  }
  closeTab(id = this.active) {
    const i = this.tabs.findIndex(x => x.id === id);
    if (i < 0) return this.state();
    const [row] = this.tabs.splice(i, 1);
    this.window?.contentView.removeChildView(row.view);
    row.view.webContents.close();
    if (this.active === id) this.active = this.tabs[Math.max(0, i - 1)]?.id || '';
    if (!this.tabs.length) this.addTab('https://www.google.com/');
    else this.select(this.active);
    return this.state();
  }
  back() { const w = this.tab(this.active).view.webContents; if (w.navigationHistory.canGoBack()) w.navigationHistory.goBack(); }
  forward() { const w = this.tab(this.active).view.webContents; if (w.navigationHistory.canGoForward()) w.navigationHistory.goForward(); }
  reload() { this.tab(this.active).view.webContents.reload(); }
  setBounds(bounds) {
    const win = this.window;
    if (!win || win.isDestroyed()) return;
    const { width: maxWidth, height: maxHeight } = win.getContentBounds();
    const x = Math.max(0, Math.min(maxWidth, Math.round(bounds.x))), y = Math.max(0, Math.min(maxHeight, Math.round(bounds.y)));
    const width = Math.max(0, Math.min(maxWidth - x, Math.round(bounds.width))), height = Math.max(0, Math.min(maxHeight - y, Math.round(bounds.height)));
    this.bounds = { x, y, width, height };
    for (const row of this.tabs) row.view.setBounds(this.bounds);
  }
  linkChat(id) {
    if (!this.sessionRow) throw new Error('There is no active browser session.');
    this.sessionRow.chatId = id;
    this.emit();
  }
  end() {
    if (!this.sessionRow) return;
    const row = { ...this.sessionRow, endedAt: nowIso() };
    this.store.update('browser-sessions', [], list => { list.unshift(row); list.splice(100); });
    this.sessionRow = null;
    for (const tab of this.tabs) {
      try { this.window?.contentView.removeChildView(tab.view); tab.view.webContents.close(); } catch { /* The window may already be closing. */ }
    }
    this.tabs = [];
    this.active = '';
  }
  dispose() {
    this.end();
    this.window?.close();
    this.window = null;
  }
}

module.exports = { GolemBrowser, safeURL };
