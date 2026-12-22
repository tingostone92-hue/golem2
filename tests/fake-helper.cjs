'use strict';
// Stands in for GolemControl.exe on machines without Windows: a small pretend desktop with a note app and a mail app.
const readline = require('node:readline');
const PIC = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';
const pc = { front: 'note', open: ['note', 'mail'], note: '', sent: 0, pass: '', gen: 0, halt: false, focus: 'text', calls: [], watch: false };
const screen = { id: 'DISPLAY1', x: 0, y: 0, w: 1280, h: 800, primary: true };
const APPS = { note: { id: '11', app: 'notepad', title: 'Untitled - Notepad' }, mail: { id: '22', app: 'outlook', title: 'New message - Mail' } };
const controls = () => pc.front === 'note' ? [['Edit', 'Text editor', pc.note], ['Button', 'Bold', ''], ['MenuItem', 'File', '']] : [['Edit', 'To', ''], ['Edit', 'Password', '', true], ['Button', 'Send', pc.sent ? 'sent' : '']];
let map = {};
const look = () => { pc.gen++; map = {}; return { image: PIC, scale: 1, screen, front: { ...APPS[pc.front], x: 0, y: 0, w: 1280, h: 800, focused: true, blocked: false, golem: false }, cursor: { x: 0, y: 0 }, elements: controls().map(([role, name, value, password], i) => { const ref = `e${pc.gen}_${i}`; map[ref] = name; return { ref, role, name, value: password ? '(password hidden)' : value, x: 100, y: 100 + i * 60, w: 200, h: 40, enabled: true, focused: false, password: !!password }; }) }; };
const at = (x, y) => { const i = Math.floor((y - 100) / 60), c = controls()[i]; return c && x >= 100 && x <= 300 ? { role: c[0], name: c[1], password: !!c[3] } : { role: '', name: '', password: false }; };
const press = name => { if (pc.halt) throw new Error('Stopped.'); pc.focus = name; if (name === 'Send') pc.sent++; };
const run = {
  hello: () => ({ version: 'fake', speech: true }), block: () => true, screens: () => [screen], watch: a => { pc.watch = a.on; return true; }, ready: () => { pc.halt = false; return true; }, halt: () => { pc.halt = true; return true; },
  windows: () => pc.open.map(k => ({ ...APPS[k], focused: k === pc.front, blocked: false, golem: false, minimized: false })), look, at: a => at(a.x, a.y),
  click: a => { press(at(a.x, a.y).name); return true; }, press: a => { if (!map[a.ref]) throw new Error('That control is from an older view of the screen. Look again first.'); press(map[a.ref]); return { how: 'mouse' }; },
  type: a => { if (pc.focus === 'Password') throw new Error('password_field'); if (pc.halt) throw new Error('Stopped.'); if (pc.front === 'note') pc.note += a.text; return true; }, keys: () => true, scroll: () => true, drag: () => true,
  focus: a => { const k = Object.keys(APPS).find(x => APPS[x].id === a.window); if (!k) throw new Error('That window is gone.'); pc.front = k; return true; }, open_app: a => { pc.front = /mail/i.test(a.name) ? 'mail' : 'note'; return true; }, open_url: () => true, apps: () => ['Notepad', 'Mail'],
  listen: a => { const say = (kind, text) => out({ event: 'speech', kind, text }); if (a.mode === 'talk') { setTimeout(() => say('partial', 'plan my'), 60); setTimeout(() => say('heard', process.env.GOLEM_SPEECH || 'plan my day'), 140); } return true; }, listen_stop: () => true,
  // only for tests
  human: () => { pc.halt = true; out({ event: 'input', kind: 'mouse', golem: false }); return true; }, peek: () => pc
};
const out = o => process.stdout.write(JSON.stringify(o) + '\n');
if (require.main === module) { readline.createInterface({ input: process.stdin }).on('line', l => { const m = JSON.parse(l); pc.calls.push(m.cmd); try { if (!run[m.cmd]) throw new Error('Unknown command.'); out({ id: m.id, ok: true, value: run[m.cmd](m.args || {}) }); } catch (e) { out({ id: m.id, ok: false, error: e.message }); } }).on('close', () => process.exit(0)); }
