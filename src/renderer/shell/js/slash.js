// Typing / in the message box lists the skills and commands of the installed plugins, as in Claude. Typing @ lists the agents.
import { h, fill, call } from './lib.js';
import { on, state } from './state.js';
import { current } from './chat.js';
export function installSlash() {
  for (const kind of ['composer', 'composer-group']) on(kind, box => {
    const { el, input } = box, pop = h('div.slashes', { role: 'listbox', 'aria-label': 'Skills and commands', hidden: true }); el.style.position = 'relative'; el.append(pop); let all = null, hits = [], at = 0;
    const shut = () => { pop.hidden = true; }, pick = x => { input.value = x.agent ? `@${x.id} ` : `/${x.full} `; shut(); input.focus(); input.dispatchEvent(new Event('input')); };
    const draw = () => { pop.hidden = !hits.length; fill(pop, hits.map((x, i) => h('button', { class: i === at ? 'on' : '', role: 'option', 'aria-selected': String(i === at), onclick: () => pick(x) }, h('div', h('b', (x.agent ? '@' : '/') + x.id), ' ', h('span.muted.small', x.hint || '')), h('div.muted.small', [x.about, x.from].filter(Boolean).join(' · '))))); pop.children[at]?.scrollIntoView({ block: 'nearest' }); };
    input.addEventListener('input', async () => {
      const who = /^@([\p{L}\p{N} _-]*)$/u.exec(input.value)?.[1].toLowerCase(); if (who !== undefined && (box.group || !current.isPrivate)) { all = null; hits = [...state.team.agents, ...(box.group && state.team.staff || [])].filter(a => a.name.toLowerCase().startsWith(who)).map(a => ({ agent: true, id: a.name, full: a.name, about: a.role })); at = 0; draw(); return; }
      const m = /^\/([a-z0-9:-]*)$/i.exec(input.value); if (!m) { all = null; shut(); return; } all ||= call('packs:commands').catch(() => []); const list = await all; if (!/^\/[a-z0-9:-]*$/i.test(input.value)) return;
      const w = input.value.slice(1).toLowerCase(); hits = list.filter(x => x.full.includes(w) || x.title.toLowerCase().includes(w)).sort((a, b) => b.id.startsWith(w) - a.id.startsWith(w)).slice(0, 30); at = 0; draw();
    });
    el.addEventListener('keydown', e => {
      if (pop.hidden || e.isComposing) return; const typed = input.value.slice(1).trim(), step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step) at = (at + step + hits.length) % hits.length; else if (e.key === 'Escape') shut(); else if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey && typed !== hits[at].full && typed !== hits[at].id)) pick(hits[at]); else return;
      e.preventDefault(); e.stopPropagation(); if (step) draw();
    }, true);
    input.addEventListener('blur', () => setTimeout(() => { if (!pop.contains(document.activeElement)) shut(); }, 150));
  });
}
