// Small helpers shared by every view: building elements, icons, talking to the main process, dialogs, dates, Markdown.
// The window puts its glass lens here. The phone page uses these helpers too, without the glass.
export const effects = { lens() {} };
export const $ = (sel, root = document) => root.querySelector(sel);

const kidsOf = list => list.flat(3).filter(x => x !== null && x !== undefined && x !== false).map(x => x instanceof Node ? x : String(x));
// Replaces what is inside an element; empty values are skipped, as in h().
export const fill = (el, ...kids) => { el.replaceChildren(...kidsOf(kids)); return el; };
// h('button.primary', { onclick }, 'Save', child, [children])
export function h(spec, ...args) {
  const [tag, ...classes] = spec.split('.'), el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (args[0] && typeof args[0] === 'object' && !(args[0] instanceof Node) && !Array.isArray(args[0])) {
    for (const [k, v] of Object.entries(args.shift())) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className += (el.className ? ' ' : '') + v;
      else if (k === 'style') Object.assign(el.style, v);
      else if (k === 'data') Object.assign(el.dataset, v);
      else if (k in el && !['list', 'form', 'role'].includes(k)) el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  el.append(...kidsOf(args));
  if (tag === 'button' && !el.getAttribute('type')) el.type = 'button';
  return el;
}

const ICONS = {
  classroom: 'M4 4h16v11H4zM8 8h5M8 11h8M9 15l-2 6M15 15l2 6',
  creations: 'M4 4h7v7H4zM17 3.500l3.800 6.500h-7.600zM16.500 13.500a3.500 3.500 0 100 7 3.500 3.500 0 000-7zM4 17h7M7.500 13.500v7',
  reply: 'M10 6l-6 6 6 6M4 12h9c4 0 7 2 7 7', onward: 'M14 6l6 6-6 6M20 12h-9c-4 0-7 2-7 7',
  up: 'M6 15l6-6 6 6',
  chats: 'M4 5h16v11H9l-5 4zM8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01', modules: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z', team: 'M9 5a3.2 3.2 0 100 6.4A3.2 3.2 0 009 5zM3 19c.5-3.4 3-5 6-5s5.500 1.600 6 5M16 5.500a3 3 0 010 5.600M17.500 14.300c2 .6 3.200 2.200 3.500 4.700', star: 'M12 4l2.400 5.100 5.600.7-4.100 3.900 1.100 5.500-5-2.800-5 2.800 1.100-5.500L4 9.800l5.600-.7z', archive: 'M4 5h16v4H4zM5.500 9v10h13V9M10 12.500h4', sent: 'M4 12l16-8-6 16-3-6.500z', usage: 'M4 18a8 8 0 1116 0M12 18l4-6', key: 'M8 11a4 4 0 100 8 4 4 0 000-8zM11 12.500L20 4M16.500 7.500l2.500 2.500',
  phone: 'M7 3h10v18H7zM11 18h2',
  plugin: 'M9 3v5M15 3v5M6 8h12v3a6 6 0 01-12 0zM12 17v4',
  loop: 'M5 11a7 7 0 0112-4l2 2M19 5v4h-4M19 13a7 7 0 01-12 4l-2-2M5 19v-4h4',
  branch: 'M6 4v5a4 4 0 004 4h4a4 4 0 014 4v3M6 9v11M15.5 17.5L18 20l2.5-2.5',
  menu: 'M4 6h16M4 12h16M4 18h16', sidebar: 'M4 5h16v14H4zM9.5 5v14', back: 'M15 5l-7 7 7 7', forward: 'M9 5l7 7-7 7', plus: 'M12 5v14M5 12h14', search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16.2 16.2L21 21',
  command: 'M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z', computer: 'M3 5h18v11H3zM9 20h6M12 16v4', research: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', knowledge: 'M5 4h5a2 2 0 012 2v14a2 2 0 00-2-2H5zM19 4h-5a2 2 0 00-2 2v14a2 2 0 012-2h5z',
  automations: 'M13 3L5 13.5h6L10 21l9-11.5h-6.5z', inbox: 'M4 13l3-8h10l3 8v6H4zM4 13h5l1.2 2.5h3.6L15 13h5', recruiting: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.9-5.2 2.9 1-5.9L3.5 9.7l5.9-.8z', orb: 'M12 5.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM3 15.5c3 2.5 15-3 18-7',
  lacrosse: 'M4.5 19.5L13 11M12 7c0-2.5 2.5-4 5-3.5s3 3.5 1.5 6-5 3.5-6.5 2-0-2.5 0-4.5zM15 6l3 3', basketball: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3v18M6 5.5c3 3.5 3 9.5 0 13M18 5.5c-3 3.5-3 9.5 0 13', school: 'M3 9l9-4 9 4-9 4zM7 11v5c3 2 7 2 10 0v-5M21 9v6', grades: 'M5 20V11M10 20V5M15 20v-7M20 20V8',
  planner: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', invest: 'M4 17l5-6 4 3 7-8M15 6h5v5', food: 'M7 3v7M4.5 3v4a2.5 2.5 0 005 0V3M7 10v11M17 3c-2 1-3 4-3 7h3zM17 10v11', cars: 'M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2M17 16v2M7.5 14h.01M16.5 14h.01', krillion: 'M3 8c3-3 6 3 9 0s6 3 9 0M3 13c3-3 6 3 9 0s6 3 9 0M3 18c3-3 6 3 9 0s6 3 9 0', projects: 'M3 7h6l2 2h10v10H3z', medal: 'M12 9a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM9 9L6 3M15 9l3-6M10 3h4',
  settings: 'M12 9a3 3 0 100 6 3 3 0 000-6zM19 12a7 7 0 00-.1-1.3l2-1.5-2-3.4-2.3 1a7 7 0 00-2.2-1.3L14 3h-4l-.4 2.5A7 7 0 007.4 6.8l-2.3-1-2 3.4 2 1.5a7 7 0 000 2.6l-2 1.5 2 3.4 2.3-1a7 7 0 002.2 1.3L10 21h4l.4-2.5a7 7 0 002.2-1.3l2.3 1 2-3.4-2-1.5c.1-.4.1-.9.1-1.3z',
  more: 'M5 12h.01M12 12h.01M19 12h.01', pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', edit: 'M4 20l1-4L16 5l3 3L8 19z', send: 'M12 19V6M6 11.5L12 5.5l6 6', stop: 'M7 7h10v10H7z', mic: 'M12 4a3 3 0 00-3 3v5a3 3 0 006 0V7a3 3 0 00-3-3zM6 12a6 6 0 0012 0M12 18v3', image: 'M4 5h16v14H4zM8 10h.01M4 17l5-5 4 4 3-3 4 4', close: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5', chevron: 'M9 6l6 6-6 6', down: 'M6 9l6 6 6-6',
  thumb: 'M7 11v9H4v-9zM7 11l4-7c1.500 0 2.500 1 2.300 2.500L12.800 10H18c1.300 0 2.200 1.100 2 2.300l-1.100 6c-.2 1-1 1.700-2 1.700H7', mute: 'M6 16v-5a6 6 0 019-5.200M18 11v5l1.500 2H9M10 21h4M4 4l16 16', shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z', lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3', bell: 'M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 21h4', panel: 'M4 5h16v14H4zM14.5 5v14', copy: 'M9 9h11v11H9zM15 9V4H4v11h5', retry: 'M5 12a7 7 0 107-7H7M10 2L7 5l3 3', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3', warning: 'M12 4l9 16H3zM12 10v4M12 17h.01', memory: 'M12 4a4 4 0 00-4 4 4 4 0 00-2 7 4 4 0 006 4 4 4 0 006-4 4 4 0 00-2-7 4 4 0 00-4-4zM12 4v15', eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z', ghost: 'M6 20V10a6 6 0 0112 0v10l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5zM10 11h.01M14 11h.01', external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', play: 'M7 5l12 7-12 7z', pause: 'M8 5v14M16 5v14', phone: 'M7 3h10v18H7zM11 18h2', file: 'M6 3h8l4 4v14H6zM14 3v4h4', download: 'M12 4v11M7 11l5 5 5-5M5 20h14', mail: 'M3 6h18v12H3zM3 7l9 7 9-7', clock: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2', speaker: 'M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11', user: 'M12 4a4 4 0 100 8 4 4 0 000-8zM4 20c1-4 4-6 8-6s7 2 8 6', link: 'M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1', filter: 'M4 5h16l-6 8v6l-4-2v-4z', drag: 'M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01'
};
export function icon(name, size = 18) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(svg.namespaceURI, 'path');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': ['more', 'drag'].includes(name) ? 2.6 : 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  p.setAttribute('d', ICONS[name] || ICONS.more); svg.append(p); return svg;
}
export const iconBtn = (name, label, onclick, cls = '') => h('button.icon', { class: cls, title: label, 'aria-label': label, onclick }, icon(name));

export async function call(channel, input) {
  const r = await window.golem.call(channel, input);
  if (r.ok) return r.value;
  throw Object.assign(new Error(r.error), { code: r.code });
}
// Runs something from a button and shows the problem if it fails.
export const run = fn => async (...a) => { try { return await fn(...a); } catch (e) { toast(e.message, { bad: true }); return undefined; } };

export function toast(text, { bad = false, action, onaction, ms = bad ? 7000 : 3500 } = {}) {
  const el = h('div.toast', { class: bad ? 'bad' : '' }, h('span', text), action && h('button.link', { onclick: () => { el.remove(); onaction(); } }, action), iconBtn('close', 'Dismiss', () => el.remove()));
  $('#toasts').append(el); effects.lens(el); setTimeout(() => el.remove(), ms); while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
}

// dialog({ title, body, actions: [{ label, value, primary, danger }] }) resolves with the chosen value, or null
export function dialog({ title, body, actions = [{ label: 'Close', value: null }], wide = false, onopen }) {
  return new Promise(resolve => {
    let answer = null; const d = h('dialog.modal', { class: wide ? 'wide' : '' });
    const close = v => { answer = v; d.close(); };
    d.append(h('h2', title), h('div.modal-body', typeof body === 'function' ? body(close) : body), h('div.modal-actions', actions.map(a => h('button.btn', { class: a.primary ? 'primary' : a.danger ? 'danger' : '', onclick: async () => { const v = typeof a.value === 'function' ? await a.value() : a.value; if (v !== undefined) close(v); } }, a.label))));
    d.addEventListener('close', () => { d.remove(); resolve(answer); }); d.addEventListener('click', e => { if (e.target === d) d.close(); });
    document.body.append(d); d.showModal(); effects.lens(d, { blur: 14 }); onopen?.(d);
  });
}
export const confirmBox = (title, text, label = 'OK', danger = false) => dialog({ title, body: h('p', text), actions: [{ label: 'Cancel', value: false }, { label, value: true, primary: !danger, danger }] });
export async function promptBox(title, { value = '', placeholder = '', label = 'Save', type = 'text', note = '', long = false } = {}) {
  const input = long ? h('textarea.input', { value, placeholder, rows: 5 }) : h('input.input', { value, placeholder, type, autocomplete: 'off', onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('.modal-actions .primary', input.closest('dialog')).click(); } } });
  return dialog({ title, body: [note && h('p.muted', note), input], actions: [{ label: 'Cancel', value: null }, { label, value: () => input.value, primary: true }], onopen: () => { input.focus(); if (!long) input.select?.(); } });
}
// A small menu next to a button. items: [{ label, icon, run, danger, on }] or '-' for a line
export function menu(anchor, items) {
  $('.popmenu')?.remove();
  const m = h('div.popmenu', { role: 'menu' }, items.filter(Boolean).map(i => i === '-' ? h('hr') : h('button', { role: 'menuitem', class: i.danger ? 'danger' : '', onclick: () => { m.remove(); i.run(); } }, i.icon ? icon(i.icon, 16) : h('span.noicon'), h('span', i.label), i.on && icon('check', 15))));
  document.body.append(m); const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, bottom: anchor.y, top: anchor.y };
  const b = m.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(r.left, innerWidth - b.width - 8)) + 'px'; m.style.top = (r.bottom + b.height + 8 > innerHeight ? Math.max(8, r.top - b.height - 4) : r.bottom + 4) + 'px'; effects.lens(m);
  const off = e => { if (!m.contains(e.target)) close(); }, key = e => { const all = [...m.querySelectorAll('button')], i = all.indexOf(document.activeElement); if (e.key === 'Escape') { close(); anchor.focus?.(); } else if (e.key === 'ArrowDown') { e.preventDefault(); all[(i + 1) % all.length].focus(); } else if (e.key === 'ArrowUp') { e.preventDefault(); all[(i - 1 + all.length) % all.length].focus(); } };
  const close = () => { m.remove(); removeEventListener('pointerdown', off, true); removeEventListener('keydown', key, true); removeEventListener('blur', close); };
  addEventListener('pointerdown', off, true); addEventListener('keydown', key, true); addEventListener('blur', close); $('button', m)?.focus();
}

export const pad = n => String(n).padStart(2, '0');
export const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const day = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
export const daysTo = s => Math.round((day(s) - day(ymd())) / 864e5);
export const clock = (d, opts = {}) => new Date(d).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', ...opts });
export const hhmm = t => t ? clock(`2000-01-01T${t}`) : '';
export const dayName = s => { const n = daysTo(s); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : day(s).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); };
export function ago(t) { const s = (Date.now() - Date.parse(t)) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago'; return dayName(ymd(new Date(t))); }
export const stamp = t => { const d = new Date(t); return `${dayName(ymd(d))} at ${clock(d)}`; };
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const size = n => n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
export const site = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
export const safeLink = (url, ...kids) => /^https:\/\//i.test(url || '') ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', title: url }, ...(kids.length ? kids : [site(url)])) : h('span', ...(kids.length ? kids : [url || '']));

// Markdown to elements. No HTML from the text is ever used.
function inline(text) {
  const out = [], rx = /(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)|\[([^\]\n]{1,300})\]\((https?:\/\/[^\s)]+)\)|\*\*([^\n]+?)\*\*|(?<![\w*])[*_]([^\s*_](?:[^\n*_]*[^\s*_])?)[*_](?![\w*])|(https:\/\/[^\s<>()[\]"']+[^\s<>()[\]"'.,;:!?])|~~([^\n]+?)~~/g;
  let at = 0, m;
  while ((m = rx.exec(text))) {
    if (m.index > at) out.push(text.slice(at, m.index));
    out.push(m[2] !== undefined ? h('code', m[2].trim() || m[2]) : m[4] ? safeLink(m[4], ...inline(m[3])) : m[5] !== undefined ? h('strong', inline(m[5])) : m[6] !== undefined ? h('em', inline(m[6])) : m[7] ? safeLink(m[7], site(m[7])) : h('s', inline(m[8])));
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}
const lines = t => t.split('\n').flatMap((l, i) => i ? [h('br'), ...inline(l)] : inline(l));
export function markdown(text) {
  const root = h('div.md'), src = String(text || '').replace(/\r/g, '').split('\n'); let i = 0;
  const isBreak = l => /^\s*$|^#{1,6}\s|^```|^\s*([-*+]|\d+[.)])\s+|^>|^\s*(---|\*\*\*)\s*$/.test(l);
  const list = base => {
    const first = /^(\s*)([-*+]|\d+[.)])\s+/.exec(src[i]), el = h(/\d/.test(first[2]) ? 'ol' : 'ul'); if (el.tagName === 'OL') el.start = parseInt(first[2], 10) || 1;
    while (i < src.length) {
      const m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(src[i]);
      if (!m) { if (/^\s*$/.test(src[i]) && /^\s*([-*+]|\d+[.)])\s+/.test(src[i + 1] || '')) { i++; continue; } if (/^\s{2,}\S/.test(src[i]) && el.lastChild) { el.lastChild.append(h('br'), ...inline(src[i].trim())); i++; continue; } break; }
      const depth = m[1].length; if (depth < base) break; if (depth > base + 1 && el.lastChild) { el.lastChild.append(list(depth)); continue; }
      const box = /^\[([ xX])\]\s+(.*)$/.exec(m[3]); el.append(h('li', box ? [h('span.box', { class: box[1] === ' ' ? '' : 'on' }), ...inline(box[2])] : inline(m[3]))); i++;
    }
    return el;
  };
  while (i < src.length) {
    const l = src[i];
    if (/^\s*$/.test(l)) { i++; continue; }
    if (/^```/.test(l)) { const code = []; i++; while (i < src.length && !/^```/.test(src[i])) code.push(src[i++]); i++; const pre = h('pre', h('code', code.join('\n'))); root.append(h('div.codebox', iconBtn('copy', 'Copy', () => { navigator.clipboard.writeText(code.join('\n')); toast('Copied.'); }), pre)); continue; }
    const head = /^(#{1,6})\s+(.*)$/.exec(l); if (head) { root.append(h('h' + Math.min(head[1].length + 2, 6), inline(head[2].replace(/\s#+$/, '')))); i++; continue; }
    if (/^\s*(---|\*\*\*)\s*$/.test(l)) { root.append(h('hr')); i++; continue; }
    if (/^>/.test(l)) { const q = []; while (i < src.length && /^>/.test(src[i])) q.push(src[i++].replace(/^>\s?/, '')); root.append(h('blockquote', lines(q.join('\n')))); continue; }
    if (/^\s*([-*+]|\d+[.)])\s+/.test(l)) { root.append(list(/^\s*/.exec(l)[0].length)); continue; }
    if (/\|/.test(l) && /^\s*\|?\s*:?-{2,}/.test(src[i + 1] || '')) {
      const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()), head2 = cells(l), body = []; i += 2; while (i < src.length && /\|/.test(src[i])) body.push(cells(src[i++]));
      root.append(h('div.tablewrap', h('table', h('thead', h('tr', head2.map(c => h('th', inline(c))))), h('tbody', body.map(r => h('tr', head2.map((_, n) => h('td', inline(r[n] || ''))))))))); continue;
    }
    const p = [l]; i++; while (i < src.length && !isBreak(src[i])) p.push(src[i++]); root.append(h('p', lines(p.join('\n'))));
  }
  return root;
}

// A page frame used by most views.
export const page = (title, sub, ...kids) => h('div.page', h('div.page-head', h('div', h('h1', title), sub && h('p.muted', sub))), ...kids);
export const empty = (text, ...kids) => h('div.empty', h('p', text), ...kids);
export const row = (label, about, control) => h('div.setrow', h('div', h('div.setlabel', label), about && h('div.muted.small', about)), h('div.setcontrol', control));
export const toggle = (on, onchange, label) => h('label.switch', h('input', { type: 'checkbox', checked: on, 'aria-label': label, onchange: e => onchange(e.target.checked) }), h('i'));
export const select = (value, options, onchange, label) => { const el = h('select.input', { 'aria-label': label, onchange: e => onchange(e.target.value) }, options.map(([v, t]) => h('option', { value: v }, t))); el.value = value; return el; };
export const badge = (text, kind = '') => h('span.badge', { class: kind }, text);
// Reads a picture and shrinks it so requests stay small.
export async function readImage(file, max = 1600) {
  if (!/^image\/(png|jpeg|webp|gif|bmp|avif)$/.test(file.type)) throw new Error('Choose a PNG, JPEG, WebP or GIF picture.');
  const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = h('canvas', { width: Math.max(1, Math.round(bmp.width * k)), height: Math.max(1, Math.round(bmp.height * k)) });
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close(); return c.toDataURL('image/jpeg', 0.86);
}
