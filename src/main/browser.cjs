'use strict';
// The browser inside Golem's own window: tabs, and a separate sign-in for each account. A web page is drawn by a view of its own on top of
// the window. It has no bridge to Golem, no permissions, and only opens http and https.
const { newId, nowIso, clip } = require('./core/util.cjs');

const HOME = 'https://www.google.com/', SIGN_IN = 'https://accounts.google.com/', MOST_TABS = 40, MOST_ACCOUNTS = 10, MAIN = 'main';
const safeURL = value => {
  let url;
  try { url = new URL(String(value || '').trim()); } catch { throw new Error('Enter a complete website address.'); }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error('The Golem browser only opens http and https pages.');
  return url.href;
};
const hostOf = url => { try { return new URL(url).hostname; } catch { return ''; } };
const emailIn = text => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? text.toLowerCase() : '';
const signInPage = (email, at = SIGN_IN, home = HOME) => email ? `${at}AccountChooser?${new URLSearchParams({ Email: email, continue: home })}` : `${at}ServiceLogin?${new URLSearchParams({ continue: home })}`;
// Google can refuse a sign-in in a browser that is part of another app. These are the pages it then shows.
const refusedPage = url => { try { const u = new URL(url); return u.hostname === 'accounts.google.com' && (/\/signin\/rejected/.test(u.pathname) || (/\/oauth\/error/.test(u.pathname) && /disallowed_useragent/.test(u.search + Buffer.from(u.searchParams.get('authError') || '', 'base64url').toString('latin1')))); } catch { return false; } };
// The first account keeps the storage of earlier versions, so sign-ins made there still count.
const partition = id => 'persist:golem-browser' + (id === MAIN ? '' : '-' + id);
// Reads the page the way it looks: the text in its main part, what is selected, and how far down the owner is. It runs in a world of its own,
// so the page's scripts can neither see nor change it. What is typed into a field is never taken. `closed`: a password or card field shows.
const WORLD = 7301, READ = `(() => {
  const shows = e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden'; }, docs = [document];
  for (const f of document.querySelectorAll('iframe')) try { if (f.contentDocument?.body && shows(f)) docs.push(f.contentDocument); } catch { /* another website */ }
  const words = d => { const all = d.body?.innerText || '', main = [...d.querySelectorAll('main,[role=main],article')].map(e => e.innerText || '').sort((a, b) => b.length - a.length)[0] || ''; return main.length > 400 && main.length > all.length * 0.3 ? main : all; };
  const text = docs.map(words).join('\\n\\n').replace(/[ \\t\\u00a0]+/g, ' ').replace(/ ?\\n ?/g, '\\n').replace(/\\n{3,}/g, '\\n\\n').trim(), high = Math.max(1, document.documentElement.scrollHeight);
  return { text: text.slice(0, 400000), picked: docs.map(d => String(d.getSelection?.() || '')).join('\\n').trim().slice(0, 20000), at: Math.min(1, scrollY / high), closed: docs.some(d => [...d.querySelectorAll('input[type=password],input[autocomplete^=cc-]')].some(shows)) };
})()`;
// The owner's own work on the page, for GradeBot: what is selected, or else the longest text in an editor, such as the answer box in Canvas.
// Small fields are left out, and so is every page part from another website.
const WORK = `(() => {
  const docs = [document]; for (const f of document.querySelectorAll('iframe')) try { if (f.contentDocument?.body) docs.push(f.contentDocument); } catch { /* another website */ }
  const picked = docs.map(d => String(d.getSelection?.() || '')).join('\\n').trim(), boxes = docs.flatMap(d => [...(d.body?.isContentEditable || d.designMode === 'on' ? [d.body] : []), ...d.querySelectorAll('textarea,[contenteditable=""],[contenteditable=true],[role=textbox]')]).filter(e => e.tagName !== 'INPUT');
  const text = boxes.map(e => (e.value ?? e.innerText ?? '').trim()).sort((a, b) => b.length - a.length)[0] || ''; return { picked: picked.slice(0, 200000), text: text.slice(0, 200000) };
})()`, FEW = 40, DOCUMENT = /^https:\/\/docs\.google\.com\/document\/(?:u\/\d+\/)?d\/([\w-]{20,120})(?:[/?#]|$)/;
const MOST_TEXT = 12000, THIN = 250;
// A long page is cut to the part around what the owner sees, because every word of it counts at the AI.
const around = (text, at) => { if (text.length <= MOST_TEXT) return text; const from = Math.max(0, Math.min(text.length - MOST_TEXT, Math.round(text.length * at) - 2000)); return (from ? '[…] ' : '') + text.slice(from, from + MOST_TEXT) + (from + MOST_TEXT < text.length ? ' […]' : ''); };

class GolemBrowser {
  constructor({ WebContentsView, session, store, getWindow, send = () => {}, show = () => {}, openOutside = () => {}, isLocked = () => false, hasPin = () => false, home = HOME, signInAt = SIGN_IN }) {
    Object.assign(this, { WebContentsView, session, store, getWindow, send, show, openOutside, isLocked, hasPin, home, signInAt });
    this.tabs = [];
    this.active = '';
    this.sessionRow = null;
    this.shown = false; // only while the Browser page of the window is open and nothing of Golem lies over it
    this.bounds = { x: 0, y: 0, width: 0, height: 0 };
  }

  // ---- accounts ----
  book() { const b = this.store.get('browser-accounts', {}), list = b.list?.length ? b.list : [{ id: MAIN, name: 'Main account', email: '' }]; return { list, current: list.some(a => a.id === b.current) ? b.current : list[0].id }; }
  account(id) { const a = this.book().list.find(x => x.id === id); if (!a) throw new Error('That browser account is not in the list any more.'); return a; }
  ses(id) {
    const ses = this.session.fromPartition(partition(id));
    ses.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    ses.setPermissionCheckHandler(() => false);
    return ses;
  }
  // Only looks whether Google's sign-in cookie is there. Its value is never read into Golem's data.
  async signedIn(id) { try { return (await this.ses(id).cookies.get({ url: this.signInAt, name: 'SID' })).length > 0; } catch { return false; } }
  async accounts() { const { list, current } = this.book(); return { current, list: await Promise.all(list.map(async a => ({ ...a, signedIn: await this.signedIn(a.id) }))) }; }
  save(book) { this.store.set('browser-accounts', book); this.emit(); }
  label(text, not) {
    const name = String(text || '').trim().replace(/\s+/g, ' '), email = emailIn(name);
    if (!name) throw new Error('Type the email address of the account, or a name for it.');
    if (this.book().list.some(a => a.id !== not && a.name.toLowerCase() === name.toLowerCase())) throw new Error('That account is in the list already.');
    return { name: clip(email || name, 80), email };
  }
  addAccount(text) {
    const book = this.book(), row = { id: newId('ba'), ...this.label(text) };
    if (book.list.length >= MOST_ACCOUNTS) throw new Error(`The browser keeps up to ${MOST_ACCOUNTS} accounts. Remove one first.`);
    this.save({ list: [...book.list, row], current: row.id });
    return this.accounts();
  }
  renameAccount(id, text) { this.account(id); const book = this.book(), to = this.label(text, id); this.save({ ...book, list: book.list.map(a => a.id === id ? { ...a, ...to } : a) }); return this.accounts(); }
  // New tabs open with this account. A tab that is open keeps its own, because a page cannot change accounts without losing what is in it.
  useAccount(id) { this.account(id); this.save({ ...this.book(), current: id }); return this.accounts(); }
  async clear(id) { const ses = this.ses(id); await ses.clearStorageData(); await ses.clearCache(); await ses.clearAuthCache?.(); }
  async signOut(id) { this.account(id); await this.clear(id); for (const t of this.tabs) if (t.account === id) t.view.webContents.reload(); this.emit(); return this.accounts(); }
  async removeAccount(id) {
    this.account(id); if (id === MAIN) throw new Error('The first account stays. You can sign it out or rename it.');
    for (const t of this.tabs.filter(x => x.account === id)) this.drop(t);
    await this.clear(id); const book = this.book(), list = book.list.filter(a => a.id !== id);
    this.save({ list, current: book.current === id ? MAIN : book.current });
    if (!this.tabs.length) this.end(); else this.select(this.active);
    return this.accounts();
  }
  // Google's own sign-in page, with the address filled in. Golem never sees the password.
  signIn(id) { this.useAccount(id); this.reveal(); this.addTab(signInPage(this.account(id).email, this.signInAt, this.home)); return this.state(); }

  // ---- sessions ----
  list() { return this.store.get('browser-sessions', []); }
  logs() {
    const active = this.sessionRow ? [{ ...this.sessionRow, active: true }] : [];
    return [...active, ...this.list()].map(row => ({
      id: row.id, startedAt: row.startedAt, endedAt: row.endedAt || '',
      lengthMs: Math.max(0, Date.parse(row.endedAt || nowIso()) - Date.parse(row.startedAt)),
      chatId: row.chatId || '', active: !!row.active
    }));
  }
  begin() { if (!this.sessionRow) this.sessionRow = { id: newId('bs'), startedAt: nowIso(), chatId: '' }; }
  state() {
    const { list, current } = this.book(), now = this.tabs.find(t => t.id === this.active), nav = now?.view.webContents.navigationHistory;
    return {
      sessionId: this.sessionRow?.id || '', chatId: this.sessionRow?.chatId || '', active: this.active, accounts: list, account: current, canBack: !!nav?.canGoBack(), canForward: !!nav?.canGoForward(),
      tabs: this.tabs.map(({ id, url, title, icon, loading, account, refused, error }) => ({ id, url, title, icon, loading, account, refused, error }))
    };
  }
  emit() { this.send('browser-state', this.state()); }
  reveal() { if (!this.shown) this.show('browser'); }
  // Opens the browser, or a new tab in it. Links from other parts of Golem come here too.
  start(url = '', { reveal = false } = {}) {
    const target = url && safeURL(url);
    this.begin();
    if (reveal) this.reveal(); // first, so that there is a window to put the tab in
    if (target) this.addTab(target); else if (!this.tabs.length) this.addTab();
    this.emit();
    return this.state();
  }

  // ---- tabs ----
  addTab(value, { account = this.book().current, behind = false } = {}) {
    if (this.tabs.length >= MOST_TABS) throw new Error('That is a lot of tabs. Close one first.');
    this.begin();
    const url = safeURL(value || this.home), id = newId('bt'), view = new this.WebContentsView({ webPreferences: { session: this.ses(account), contextIsolation: true, nodeIntegration: false, sandbox: true } }), page = view.webContents;
    const tab = { id, url, title: hostOf(url), icon: '', loading: true, account, refused: false, error: '', from: '', view };
    view.setBackgroundColor?.('#ffffff'); view.setBorderRadius?.(10);
    page.setWindowOpenHandler(({ url: target, disposition }) => {
      try { this.addTab(target, { account, behind: disposition === 'background-tab' }); } catch { /* The blocked target is not opened. */ }
      return { action: 'deny' };
    });
    page.on('will-navigate', (event, target) => { try { safeURL(target); } catch { event.preventDefault(); } });
    const change = patch => { Object.assign(tab, patch); if (this.tabs.includes(tab)) { this.layout(); this.emit(); } };
    page.on('did-start-loading', () => change({ loading: true })); page.on('did-stop-loading', () => change({ loading: false }));
    page.on('did-start-navigation', d => { if (!d.isMainFrame || d.isSameDocument) return; tab.error = ''; if (hostOf(d.url) !== 'accounts.google.com') tab.from = ''; else if (!tab.from) tab.from = d.url; });
    const arrived = target => change({ url: target, refused: refusedPage(target), ...(hostOf(target) === hostOf(tab.url) ? {} : { icon: '' }) });
    page.on('did-navigate', (_event, target) => arrived(target)); page.on('did-navigate-in-page', (_event, target, main) => { if (main) arrived(target); });
    page.on('page-title-updated', (_event, title) => change({ title: String(title || hostOf(tab.url)).slice(0, 100) }));
    page.on('page-favicon-updated', (_event, list) => { void this.icon(tab, list?.[0]).then(icon => change({ icon })); });
    page.on('did-fail-load', (_event, code, _why, target, main) => { if (main && code !== -3) change({ url: target || tab.url, title: hostOf(target || tab.url), loading: false, error: code === -106 ? 'There is no internet connection.' : code === -105 ? 'No website was found at this address.' : 'This page could not be opened.' }); });
    page.on('render-process-gone', (_event, d) => { if (d.reason !== 'clean-exit') change({ loading: false, error: 'This page stopped working.' }); });
    page.on('before-input-event', (event, input) => { if (this.key(input)) event.preventDefault(); });
    this.tabs.push(tab);
    this.getWindow()?.contentView.addChildView(view);
    if (!behind || !this.active) this.active = id;
    page.loadURL(url).catch(() => {});
    this.layout(); this.emit();
    return id;
  }
  // The little picture of a website, fetched the way the page itself would and handed over as data, because Golem's own page has no internet.
  async icon(tab, url) {
    try {
      if (/^data:image\/[\w.+-]+[;,]/.test(url || '')) return url.length < 100000 ? url : '';
      const r = await this.ses(tab.account).fetch(safeURL(url), { credentials: 'omit' }), type = (r.headers.get('content-type') || '').split(';')[0].trim();
      if (!r.ok || !/^image\/[\w.+-]+$/.test(type)) return '';
      const data = Buffer.from(await r.arrayBuffer()); return data.length && data.length < 75000 ? `data:${type};base64,${data.toString('base64')}` : '';
    } catch { return ''; }
  }
  tab(id = this.active) {
    const row = this.tabs.find(x => x.id === id);
    if (!row) throw new Error('That browser tab is no longer open.');
    return row;
  }
  navigate(url, id = this.active) {
    const row = this.tab(id), target = safeURL(url);
    Object.assign(row, { url: target, error: '', refused: false });
    row.view.webContents.loadURL(target).catch(() => {});
    this.layout(); if (this.shown) row.view.webContents.focus();
    this.emit();
    return this.state();
  }
  select(id) { this.tab(id); this.active = id; this.layout(); this.emit(); return this.state(); }
  drop(row) {
    const i = this.tabs.indexOf(row); if (i < 0) return;
    this.tabs.splice(i, 1); if (this.active === row.id) this.active = (this.tabs[i] || this.tabs[i - 1])?.id || '';
    try { this.getWindow()?.contentView.removeChildView(row.view); row.view.webContents.close(); } catch { /* The window may already be closing. */ }
  }
  closeTab(id = this.active) {
    const row = this.tabs.find(x => x.id === id);
    if (!row) return this.state();
    this.drop(row);
    if (!this.tabs.length) this.addTab(); else this.select(this.active);
    return this.state();
  }
  back() { const n = this.tab().view.webContents.navigationHistory; if (n.canGoBack()) n.goBack(); }
  forward() { const n = this.tab().view.webContents.navigationHistory; if (n.canGoForward()) n.goForward(); }
  reload() { const t = this.tab(); if (t.error) this.navigate(t.url); else t.view.webContents.reload(); }
  stop() { this.tab().view.webContents.stop(); }
  // The same page in the owner's usual browser, for example when Google refuses a sign-in here.
  outside() { const t = this.tab(), url = safeURL(t.refused && t.from ? t.from : t.url); this.openOutside(url); }
  // The keys people know from Chrome, while a web page has the keyboard. Everything else belongs to the page.
  key(input) {
    if (input.type !== 'keyDown') return false; const k = input.key.toLowerCase(), c = input.control || input.meta, ask = what => { this.getWindow()?.webContents.focus(); this.send('browser-key', what); };
    if (c && input.shift && k === 'l' && this.hasPin()) { ask('lock'); return true; }
    if (c && !input.alt && k === 'tab') { this.next(input.shift ? -1 : 1); return true; }
    if (c && !input.shift && !input.alt && ['t', 'w', 'l', 'r'].includes(k)) { if (k === 'w') this.closeTab(); else if (k === 'r') this.reload(); else ask(k === 't' ? 'new' : 'address'); return true; }
    if (k === 'f5') { this.reload(); return true; }
    if (input.alt && !c && (k === 'arrowleft' || k === 'arrowright')) { if (k === 'arrowleft') this.back(); else this.forward(); return true; }
    return false;
  }
  next(step) { const i = this.tabs.findIndex(t => t.id === this.active); if (i >= 0) this.select(this.tabs[(i + step + this.tabs.length) % this.tabs.length].id); }

  // ---- where the page is drawn ----
  // The Browser page says where the free space is, in its own pixels, and whether a web page may be drawn there now.
  place({ visible = true, ...b }) {
    const win = this.getWindow(); if (!win || win.isDestroyed()) return;
    const { width: maxWidth, height: maxHeight } = win.getContentBounds(), zoom = win.webContents.getZoomFactor?.() || 1, fit = (v, max) => Math.max(0, Math.min(max, Math.round(v * zoom)));
    const x = fit(b.x, maxWidth), y = fit(b.y, maxHeight);
    this.bounds = { x, y, width: Math.min(maxWidth - x, fit(b.width, maxWidth)), height: Math.min(maxHeight - y, fit(b.height, maxHeight)) };
    this.shown = visible; this.layout();
  }
  hide() { this.shown = false; this.layout(); }
  layout() {
    const locked = this.isLocked();
    for (const t of this.tabs) try {
      const on = this.shown && !locked && t.id === this.active && !t.error && this.bounds.width > 0 && this.bounds.height > 0;
      if (on) t.view.setBounds(this.bounds);
      t.view.setVisible(on); t.view.webContents.setAudioMuted(locked);
    } catch { /* The window may already be closing. */ }
  }
  // A still picture of the page, shown while a menu or question of Golem lies over it.
  async picture() { const t = this.tabs.find(x => x.id === this.active); if (!t || !this.shown || t.error) return ''; const img = await t.view.webContents.capturePage(); return img.isEmpty() ? '' : 'data:image/jpeg;base64,' + img.toJPEG(80).toString('base64'); }

  // The page in the open tab, for an agent the owner asks something. Only that tab, and only at that moment. A page that shows no text of
  // its own, such as a Google Doc or a PDF, comes as a picture, unless it has a field for a password or a card.
  async read() {
    const t = this.tabs.find(x => x.id === this.active); if (!t || t.error || this.isLocked()) return null; const page = t.view.webContents, host = hostOf(t.url), base = { url: t.url, host, title: t.title };
    if (host === hostOf(SIGN_IN)) return { ...base, private: true, text: '' };
    let got = null; try { got = await Promise.race([page.executeJavaScriptInIsolatedWorld(WORLD, [{ code: READ }]), new Promise(r => { setTimeout(r, 4000, null).unref?.(); })]); } catch { /* the page does not answer */ }
    const text = String(got?.text || ''), picked = clip(String(got?.picked || ''), MOST_TEXT), out = { ...base, text: picked || around(text, Number(got?.at) || 0), picked: !!picked, part: !picked && text.length > MOST_TEXT };
    if (out.text.length < THIN && !picked && !got?.closed) try { let img = await page.capturePage(); if (!img.isEmpty()) { if (img.getSize().width > 1280) img = img.resize({ width: 1280 }); out.picture = 'data:image/jpeg;base64,' + img.toJPEG(75).toString('base64'); } } catch { /* then there is only the text */ }
    return out;
  }

  page() { const t = this.tabs.find(x => x.id === this.active); return t && !t.error ? { tab: t.id, url: t.url, title: t.title } : null; }
  // The owner's work in the open tab, when they press Grade this. Google Docs draws its text as a picture, so the document comes as plain text
  // the way File, Download gives it, with the sign-in of that tab. When that is not allowed, GradeBot gets a picture of what shows.
  async work() {
    const t = this.tabs.find(x => x.id === this.active); if (!t || t.error || this.isLocked()) return null; const base = { tab: t.id, url: t.url, title: t.title }, page = t.view.webContents; if (hostOf(t.url) === hostOf(SIGN_IN)) return { ...base, private: true };
    let got = null; try { got = await Promise.race([page.executeJavaScriptInIsolatedWorld(WORLD, [{ code: WORK }]), new Promise(r => { setTimeout(r, 4000, null).unref?.(); })]); } catch { /* the page does not answer */ }
    if (got?.picked?.length >= FEW) return { ...base, text: got.picked, how: 'selected' }; const doc = DOCUMENT.exec(t.url)?.[1];
    if (doc) try { const r = await page.session.fetch(`https://docs.google.com/document/d/${doc}/export?format=txt`, { signal: AbortSignal.timeout(15000) }); if (r.ok && /^text\/plain/.test(r.headers.get('content-type') || '')) { const text = (await r.text()).replace(/^\uFEFF/, '').trim().slice(0, 200000); if (text) return { ...base, text, how: 'document' }; } } catch { /* then a picture */ }
    if (!doc && got?.text?.length >= FEW) return { ...base, text: got.text, how: 'editor' }; const seen = await this.read(); if (!seen) return null; if (!doc && seen.text.length >= THIN) return { ...base, text: seen.text, how: 'page' };
    return { ...base, text: '', picture: seen.picture || (doc && !seen.private ? await this.picture() : ''), closed: !seen.picture, how: 'picture' };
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
    for (const tab of [...this.tabs]) this.drop(tab);
    this.active = '';
    this.emit();
  }
  dispose() { this.end(); }
}

module.exports = { GolemBrowser, around, READ, WORK, safeURL, signInPage, refusedPage, partition };
