// What moves while an agent works: one picture for each department and one for each of the staff.
// Drawn in SVG and moved by shell.css, without any timer of its own. With "Reduce motion" each one stands still as a finished picture.
import { h } from './lib.js';
import { state } from './state.js';

const s = (tag, set = {}, ...kids) => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(set)) el.setAttribute(k, v); el.append(...kids); return el; };
const path = (d, cls) => s('path', { d, ...(cls ? { class: cls } : {}) }), g = (cls, ...kids) => s('g', { class: cls }, ...kids), dot = (cx, cy, r, cls) => s('circle', { cx, cy, r, class: cls });
const DRAW = {
  // Productivity: a checklist that ticks itself, line by line.
  productivity: () => [4.5, 12, 19.5].flatMap(y => [path(`M10.500 ${y}H21`, 'ld-soft'), path(`M3 ${y}l2 2 3.500-4`, 'ld-tick')]),
  // Development: blocks of code that stack up.
  development: () => [[3, 16, 18], [3, 9.5, 12], [3, 3, 15]].map(([x, y, w]) => s('rect', { x, y, width: w, height: 5, rx: 1.6, class: 'ld-block' })),
  // High John: a gold ring with a calm light in it.
  john: () => [dot(12, 12, 9, 'ld-gold ld-soft'), path('M12 3a9 9 0 019 9', 'ld-gold ld-turn'), dot(12, 12, 2.6, 'ld-gold ld-fill ld-glow')],
  // Chronos: a clock whose hands go round.
  chronos: () => [dot(12, 12, 9, 'ld-soft'), path('M12 12V8', 'ld-hour'), path('M12 12V5.500', 'ld-minute'), dot(12, 12, 1.1, 'ld-fill')],
  // Eshu: an envelope that hops from one dot to the other.
  eshu: () => [dot(5, 20.500, 1.700, 'ld-fill ld-soft'), dot(19, 20.500, 1.700, 'ld-fill ld-soft'), g('ld-across', g('ld-hop', path('M6 5.500h12v8.500H6zM6 6l6 4.700 6-4.700')))],
  // Gid Bot: a radar that sweeps round and finds something.
  gidbot: () => [dot(12, 12, 9, 'ld-soft'), dot(12, 12, 4.500, 'ld-soft'), g('ld-sweep', path('M12 12V3a9 9 0 016.400 2.600z', 'ld-fill ld-wedge'), path('M12 12V3')), dot(16.500, 9.500, 1.400, 'ld-fill ld-blip')]
};
export const LOADERS = Object.keys(DRAW);
const kindOf = id => ({ golem: 'john', chronos: 'chronos', eshu: 'eshu', gidbot: 'gidbot' }[id] || state.team?.agents?.find(a => a.id === id)?.dept || '');
// Agents the owner added belong to no department and keep the plain ring.
export function loader(id, { size = 16, label = '' } = {}) {
  const kind = DRAW[id] ? id : kindOf(id), say = label ? { role: 'status', 'aria-label': label } : { 'aria-hidden': 'true' };
  if (!kind) return h('span.spin', say);
  return h('span.loader', { ...say, data: { loader: kind } }, s('svg', { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true' }, ...DRAW[kind]()));
}
// Several agents at once: each picture once.
export const loaders = (ids, set) => [...new Map(ids.map(id => [kindOf(id), id])).values()].map(id => loader(id, set));
