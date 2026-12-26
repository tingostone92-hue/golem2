// The Browser section: tabs, address bar and web pages inside Golem's own window, laid out like Chrome. The web page itself is drawn by the
// main process on top of the free space here, so it steps aside whenever a menu or question of Golem lies over it.
import { h, fill, icon, iconBtn, call, run, page, toast, menu, dialog, confirmBox, promptBox, badge, row, $ } from './lib.js';
import { state, nav, scope } from './state.js';
import { addSection } from './settings.js';

const HELPERS = ['assignment-bot', 'calendar-bot', 'gradebot', 'rubric-chaser', 'progress-report-bot'];
const duration = ms => { const s = Math.floor(Math.max(0, ms) / 1000), hours = Math.floor(s / 3600), mins = Math.floor(s % 3600 / 60); return hours ? `${hours}h ${mins}m` : mins ? `${mins}m ${s % 60}s` : `${s}s`; };
// What was typed: an address, or words to search for.
export const urlFor = text => {
  const value = text.trim(); if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  if (!/\s/.test(value) && (/^localhost(:\d+)?(\/|$)/i.test(value) || /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(:\d+)?([/?#]|$)/i.test(value))) return (/^localhost/i.test(value) ? 'http://' : 'https://') + value;
  return 'https://www.google.com/search?q=' + encodeURIComponent(value);
};
const face = (account, list) => h('span.bx-face', { class: 'c' + Math.max(0, list.findIndex(a => a.id === account.id)) % 6, title: account.name }, (account.name[0] || '?').toUpperCase());
const pretty = url => url.replace(/^https:\/\//, '').replace(/\/$/, '');
let apollo = false; // the Apollo side stays open or closed while Golem runs

function browserPage(root, part) { return part === 'history' ? historyPage(root) : tabsPage(root); }

function tabsPage(root) {
  const sc = scope(), app = $('#app'), hidMenu = !app.classList.contains('side-off'), made = new Map();
  let now = { tabs: [], active: '', accounts: [], account: '' }, gone = false, covered = false, turn = 0, last = '';
  const strip = h('div.bx-tabs', { role: 'tablist', 'aria-label': 'Browser tabs' }), plus = iconBtn('plus', 'New tab (Ctrl+T)', () => newTab()), area = h('div.bx-area'), note = h('div.bx-note', { hidden: true }), side = h('aside.bx-side', { 'aria-label': 'Apollo', hidden: !apollo });
  const back = iconBtn('back', 'Back in this tab', run(() => call('browser:back'))), ahead = iconBtn('forward', 'Forward in this tab', run(() => call('browser:forward'))), again = iconBtn('retry', 'Reload (Ctrl+R)', run(() => call(active()?.loading ? 'browser:stop' : 'browser:reload')));
  const lock = h('span.bx-lock'), address = h('input.bx-address', { type: 'text', spellcheck: false, autocomplete: 'off', 'aria-label': 'Website address', placeholder: 'Search or type an address', onfocus: () => { address.value = active()?.url || address.value; address.select(); }, onblur: () => showAddress(), onkeydown: e => { if (e.key === 'Escape') { address.value = active()?.url || ''; address.blur(); } } });
  const who = h('button.bx-who', { 'aria-label': 'Account', onclick: () => accountMenu() }), ask = h('button.bx-apollo', { 'aria-pressed': String(apollo), onclick: () => { apollo = !apollo; side.hidden = !apollo; ask.setAttribute('aria-pressed', String(apollo)); if (apollo) $('textarea', side)?.focus(); } }, icon('orb', 17), 'Apollo');
  const more = iconBtn('more', 'More of the browser', () => menu(more, [{ label: 'New tab', icon: 'plus', run: () => newTab() }, { label: 'Open in my usual browser', icon: 'external', run: run(() => call('browser:outside')) }, '-', { label: 'Session history', icon: 'clock', run: () => nav.go('browser/history') }, { label: 'Browser settings', icon: 'settings', run: () => nav.go('settings/browser') }, '-', { label: 'End session and close all tabs', icon: 'close', run: endSession }]));
  const active = () => now.tabs.find(t => t.id === now.active), endSession = run(async () => { await call('browser:end'); nav.go('browser/history'); });
  const newTab = run(async ({ quiet } = {}) => { take(await call('browser:tab-new', {})); if (!quiet) address.focus(); });
  const go = run(async () => { const url = urlFor(address.value); if (!url) return; address.blur(); take(await call('browser:navigate', { url })); });
  root.append(h('div.bx', h('div.bx-strip', strip, plus), h('div.bx-bar', back, ahead, again, h('form.bx-pill', { onsubmit: e => { e.preventDefault(); void go(); } }, lock, address), ask, who, more), note, h('div.bx-body', area, side)));
  apolloSide(side, sc, () => now);

  function showAddress() { if (document.activeElement !== address) address.value = pretty(active()?.url || ''); }
  function tabEl(t) {
    const el = h('div.bx-tab', { role: 'tab', tabindex: '0', onclick: run(async () => take(await call('browser:tab-select', { id: t.id }))), onauxclick: run(async e => { if (e.button === 1) take(await call('browser:tab-close', { id: t.id })); }), onkeydown: e => { if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); el.click(); } } },
      h('span.bx-icon'), h('span.bx-title'), h('span.bx-of'), h('button.bx-close', { title: 'Close tab (Ctrl+W)', onclick: run(async e => { e.stopPropagation(); take(await call('browser:tab-close', { id: t.id })); }) }, icon('close', 12)));
    return el;
  }
  // The tabs stay the same elements while a page loads, so a click on one is never lost.
  function draw() {
    const many = new Set(now.tabs.map(t => t.account)).size > 1 || now.tabs.some(t => t.account !== now.account);
    for (const [id, el] of made) if (!now.tabs.some(t => t.id === id)) { el.remove(); made.delete(id); }
    now.tabs.forEach((t, i) => {
      let el = made.get(t.id); if (!el) made.set(t.id, el = tabEl(t)); if (strip.children[i] !== el) strip.insertBefore(el, strip.children[i] || null);
      const on = t.id === now.active, title = t.title || 'New tab', pic = t.loading ? 'load' : t.icon || 'none', of = now.accounts.find(a => a.id === t.account);
      el.classList.toggle('on', on); el.setAttribute('aria-selected', String(on)); el.title = `${title}\n${t.url}${of ? '\n' + of.name : ''}`; $('.bx-title', el).textContent = title; $('.bx-close', el).setAttribute('aria-label', 'Close ' + title);
      if (el.dataset.pic !== pic) { el.dataset.pic = pic; fill($('.bx-icon', el), t.loading ? h('span.spin') : t.icon ? h('img', { src: t.icon, alt: '', width: 16, height: 16 }) : icon('research', 15)); }
      fill($('.bx-of', el), many && of && face(of, now.accounts)); if (on && last !== t.id) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    const t = active(), mine = now.accounts.find(a => a.id === now.account); last = now.active;
    back.disabled = !now.canBack; ahead.disabled = !now.canForward; const label = t?.loading ? 'Stop loading' : 'Reload (Ctrl+R)'; if (again.title !== label) { again.title = label; again.setAttribute('aria-label', label); fill(again, icon(t?.loading ? 'close' : 'retry')); }
    fill(lock, icon(t?.url.startsWith('https:') ? 'lock' : 'warning', 14)); lock.title = t?.url.startsWith('https:') ? 'The connection is encrypted' : 'This connection is not encrypted'; showAddress();
    if (mine) { fill(who, face(mine, now.accounts)); who.title = 'New tabs use: ' + mine.name; }
    note.hidden = !t?.refused; if (t?.refused && !note.childNodes.length) fill(note, icon('warning', 16), h('span.grow', 'Google does not allow this sign-in inside another app. It works in your usual browser.'), h('button.btn.sm', { onclick: run(() => call('browser:outside')) }, 'Open it there'));
    if (area.dataset.error !== (t?.error || '')) { area.dataset.error = t?.error || ''; fill(area, t?.error ? h('div.bx-error', icon('warning', 28), h('h2', t.error), h('p.muted', pretty(t.url)), h('button.btn', { onclick: run(() => call('browser:reload')) }, 'Try again')) : []); }
    place();
  }
  const take = s => { if (gone || !s) return; now = s; draw(); };

  const accountMenu = () => menu(who, [...now.accounts.map(a => ({ label: a.name, icon: 'user', on: a.id === now.account, run: run(async () => { if (a.id === now.account) return; const { list } = await call('browser:account-use', { id: a.id }), signed = list.find(x => x.id === a.id)?.signedIn; if (signed || !a.email) await newTab({ quiet: true }); else take(await call('browser:account-sign-in', { id: a.id })); toast('New tabs now use ' + a.name + '.'); }) })), '-', { label: 'Add an account', icon: 'plus', run: addAccount }, { label: 'Manage accounts', icon: 'settings', run: () => nav.go('settings/browser') }]);

  // ---- where the web page goes ----
  // Anything of Golem that lies over the page. Messages are moved to the top bar instead (see browser.css).
  const over = () => [...document.body.children].some(el => { if (el.matches('dialog[open]')) return true; if (el.matches('#sky, #frost, #app, #toasts, #voice, .lenses, script, [hidden]')) return false; const a = el.getBoundingClientRect(), b = area.getBoundingClientRect(); return a.width > 0 && a.height > 0 && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; });
  const place = () => {
    if (gone) return; const r = area.getBoundingClientRect(), p = $('#panel'), right = !p.hidden && getComputedStyle(p).position === 'fixed' ? Math.max(r.left, Math.min(r.right, p.getBoundingClientRect().left - 6)) : r.right;
    call('browser:bounds', { x: Math.max(0, r.left), y: Math.max(0, r.top), width: Math.max(0, right - r.left), height: Math.max(0, r.height), visible: !covered }).catch(() => {});
  };
  const cover = async () => {
    const is = over(), me = ++turn; if (is === covered) return;
    if (is) { const pic = await Promise.race([call('browser:picture').catch(() => ''), new Promise(r => setTimeout(r, 300, ''))]); if (gone || me !== turn) return; area.style.backgroundImage = pic ? `url("${pic}")` : ''; }
    covered = is; place(); if (!is) setTimeout(() => { if (!covered) area.style.backgroundImage = ''; }, 200);
  };
  const seen = new MutationObserver(() => { void cover(); }), sized = new ResizeObserver(place); seen.observe(document.body, { childList: true }); sized.observe(area); addEventListener('resize', place); sc.on('panel', place);
  const keys = e => {
    if ($('dialog[open]')) return; const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey; let hit = true;
    if (c && !e.shiftKey && !e.altKey && k === 't') void newTab(); else if (c && !e.shiftKey && !e.altKey && k === 'w') run(async () => take(await call('browser:tab-close', {})))(); else if (c && !e.shiftKey && !e.altKey && k === 'l') address.focus();
    else if ((c && !e.shiftKey && !e.altKey && k === 'r') || k === 'f5') run(() => call('browser:reload'))(); else if (c && k === 'tab') run(() => call('browser:next', { back: e.shiftKey }))(); else hit = false; if (hit) { e.preventDefault(); e.stopPropagation(); }
  };
  addEventListener('keydown', keys, true); sc.on('browser-state', take); sc.on('browser-key', what => { if (what === 'new') void newTab(); else if (what === 'address') address.focus(); });

  document.body.classList.add('browsing'); if (hidMenu) app.classList.add('side-off');
  void run(async () => { take(await call('browser:open', {})); void cover(); })();
  return () => {
    gone = true; seen.disconnect(); sized.disconnect(); removeEventListener('resize', place); removeEventListener('keydown', keys, true); sc.end(); document.body.classList.remove('browsing');
    if (hidMenu && innerWidth > 820) app.classList.remove('side-off'); call('browser:bounds', { x: 0, y: 0, width: 0, height: 0, visible: false }).catch(() => {});
  };
}

// Apollo next to the page: questions about this session, and missions for its team.
function apolloSide(side, sc, now) {
  const text = h('textarea.input', { rows: 3, placeholder: 'Ask Apollo about this browser session', 'aria-label': 'Ask Apollo', onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); void ask(); } } }), out = h('div.bx-talk', { role: 'log', 'aria-live': 'polite' }), agent = h('select.input', { 'aria-label': 'Agent for the mission' }, state.team.agents.filter(a => HELPERS.includes(a.id)).map(a => h('option', { value: a.id, title: a.role }, a.name)));
  let chatId = '', busy = false, over = false, timer = null; sc.add(() => { over = true; clearTimeout(timer); });
  const send = h('button.btn.primary.sm', { onclick: () => ask() }, 'Ask Apollo'), deploy = h('button.btn.sm', { onclick: () => mission() }, 'Start mission'), wait = v => { busy = v; send.disabled = deploy.disabled = v; };
  const refresh = run(async () => {
    const id = chatId || now().chatId; if (over || !id) return; chatId = id; const chat = await call('chats:get', { id }); if (over) return;
    const rows = chat.messages.slice(-12).map(m => [m.role === 'user' ? 'You' : m.agent === 'orchestrator' ? 'Apollo' : 'Agent', m.text || (m.running ? 'Working…' : '')]); if (chat.partial?.text) rows.push(['Apollo', chat.partial.text]);
    fill(out, rows.map(([who, what]) => h('p', h('b', who), what)), h('button.link.small', { onclick: () => nav.go('chat/' + id) }, 'Open the whole chat')); out.scrollTop = out.scrollHeight; wait(!!chat.running); if (chat.running) timer = setTimeout(refresh, 750);
  });
  const hand = async (channel, input) => { const words = text.value.trim(); if (!words || busy) return; text.value = ''; wait(true); try { const r = await call(channel, { text: words, ...input }); chatId = r.chatId; if (r.agentName) toast(`Mission started for ${r.agentName}.`); wait(false); await refresh(); } catch (e) { text.value = words; wait(false); toast(e.message, { bad: true }); } };
  const ask = () => hand('browser:ask', chatId ? { chatId } : {}), mission = () => hand('browser:deploy', { agent: agent.value });
  side.append(h('div.bx-side-head', icon('orb', 17), h('b', 'Apollo')), out, text, h('div.row', send), h('label.field', h('span.muted.small', 'Or hand it to one of the team'), h('div.row', agent, deploy)));
  sc.on('browser-state', s => { if (s.chatId && !chatId) void refresh(); }); setTimeout(refresh, 0);
}

function historyPage(root) {
  const out = h('div.cards'), draw = run(async () => { const rows = await call('browser:logs'); fill(out, rows.length ? rows.map(r => h('section.card', h('div.row', h('b.grow', new Date(r.startedAt).toLocaleString()), badge(r.active ? 'Active' : 'Ended', r.active ? 'ok' : '')), h('p.muted.small', `${r.active ? 'Time elapsed' : 'Session length'}: ${duration(r.lengthMs)}`), r.chatId && h('button.btn.sm', { onclick: () => nav.go('chat/' + r.chatId) }, 'Open Apollo chat'))) : h('p.none', 'Browser sessions will be recorded here.')); });
  root.append(page('Session history', 'When you used the browser, and the chats with Apollo from there. Golem does not note which pages you opened.', h('div.row', h('button.btn.primary', { onclick: () => nav.go('browser') }, icon('plus', 16), 'Open the browser')), out));
  void draw(); const timer = setInterval(draw, 1000); return () => clearInterval(timer);
}

// ---- accounts ----
const addAccount = run(async () => {
  const have = new Set((await call('browser:accounts')).list.map(a => a.name.toLowerCase())), known = state.accounts.filter(a => a.email && a.kind !== 'agentmail' && !have.has(a.email.toLowerCase())); let name = '';
  const field = h('input.input', { type: 'text', autocomplete: 'off', placeholder: 'you@gmail.com', 'aria-label': 'Email address or name', onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); $('.modal-actions .primary', field.closest('dialog')).click(); } } });
  name = await dialog({ title: 'Add an account to the browser', body: close => [h('p.muted', 'It gets its own sign-ins, apart from the other accounts. You sign in on the website itself. Golem never sees your password.'), known.length > 0 && h('div.people', known.map(a => h('button.person', { onclick: () => close(a.email) }, icon('user', 15), a.email))), field], actions: [{ label: 'Cancel', value: null }, { label: 'Add', primary: true, value: () => field.value.trim() || undefined }], onopen: () => field.focus() });
  if (!name) return false; const { current } = await call('browser:account-add', { name }); await call('browser:account-sign-in', { id: current }); return true;
});
function settings(root, sc) {
  const list = h('div.bx-accounts');
  const draw = run(async () => {
    const { list: rows, current } = await call('browser:accounts');
    fill(list, rows.map(a => { const on = a.id === current; return h('div.card.bx-account', { class: on ? 'on' : '', data: { id: a.id } },
      h('button.bx-pick', { 'aria-pressed': String(on), 'aria-label': 'Use ' + a.name, onclick: run(async () => { await call('browser:account-use', { id: a.id }); toast('New tabs now use ' + a.name + '.'); await draw(); }) }, face(a, rows), h('span.grow', h('b', a.name), h('span.muted.small', a.signedIn ? 'Signed in to Google' : 'Not signed in to Google')), on && badge('In use', 'ok')),
      h('div.row', a.signedIn ? h('button.btn.sm', { onclick: run(async () => { if (await confirmBox('Sign out ' + a.name + '?', 'This signs the account out of every website in this browser and clears its cookies here. Your accounts themselves stay as they are.', 'Sign out', true)) { await call('browser:account-sign-out', { id: a.id }); await draw(); } }) }, 'Sign out') : h('button.btn.sm', { onclick: run(() => call('browser:account-sign-in', { id: a.id })) }, 'Sign in'),
        h('button.btn.sm', { onclick: run(async () => { const name = await promptBox('Name of this account', { value: a.name, note: 'With an email address, Google\'s sign-in page fills it in for you.' }); if (name) { await call('browser:account-rename', { id: a.id, name }); await draw(); } }) }, 'Rename'),
        a.id !== 'main' && h('button.btn.sm', { onclick: run(async () => { if (await confirmBox('Remove ' + a.name + '?', 'Its tabs close, and its sign-ins and cookies are deleted from Golem\'s browser. The account itself stays as it is.', 'Remove', true)) { await call('browser:account-remove', { id: a.id }); await draw(); } }) }, 'Remove'))); }));
  });
  root.append(h('section.group', h('h2', 'Account to sign in with'), h('p.muted', 'Pick the account that new tabs use. Each one has its own sign-ins, so you can stay signed in to several. Tabs that are open keep the account they started with.'), list, row('Add an account', 'For example your school account next to your own', h('button.btn', { onclick: () => addAccount() }, icon('plus', 16), 'Add'))),
    h('section.group', h('h2', 'More'), row('Session history', 'When you used the browser, and its Apollo chats', h('button.btn.sm', { onclick: () => nav.go('browser/history') }, 'Open')), h('p.muted.small', 'Google may refuse to sign you in inside another app. Golem then offers to open the page in your usual browser.')));
  void draw(); let soon = 0; sc.on('browser-state', () => { clearTimeout(soon); soon = setTimeout(draw, 400); }); sc.add(() => clearTimeout(soon));
}
export function installBrowserPage(addView) { addView('browser', browserPage); addSection('browser', 'Browser', 'research', settings); }
