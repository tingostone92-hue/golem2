// First start: a few choices, all changeable later. Nothing is connected or switched on without a tap here.
import { h, fill, icon, call, run, toast, badge } from './lib.js';
import { state, emit } from './state.js';
export function setupView(done) {
  const root = h('div.setup'), found = state.meta.migrated22?.found; let step = 0, provider = '';
  const steps = [hello, brain, trust];
  const next = () => { step++; if (step < steps.length) draw(); else finish(); };
  const finish = run(async () => { await call('app:setup-done'); state.prefs.setupDone = true; root.remove(); done(); });
  const draw = () => fill(root, h('div.setup-box', h('div.dots', steps.map((_, i) => h('i', { class: i === step ? 'on' : '' }))), steps[step]()));
  function hello() {
    const nick = h('input.input', { value: state.prefs.nick, maxLength: 40 });
    return h('div', h('span.mark', icon('orb', 40)), h('h1', 'Welcome to Golem'), found ? h('p', `Your Golem 2.2 data is here: ${state.meta.migrated22.memories} memories, ${state.meta.migrated22.chats} chats and all your lists. It is now encrypted.`) : h('p.muted', 'Everything you add stays on this PC, encrypted.'),
      state.meta.importError && h('p.badtext', 'Moving the 2.2 data did not work: ' + state.meta.importError + ' Nothing was removed.'), h('label.field', 'What should Golem call you?', nick), h('button.btn.primary', { onclick: run(async () => { if (nick.value.trim()) state.prefs = await call('prefs:set', { nick: nick.value.trim() }); next(); }) }, 'Continue'));
  }
  function brain() {
    if (state.ai.ready) return h('div', h('h1', 'Golem\'s brain'), h('p', `${state.ai.providers.find(p => p.id === state.ai.provider).label} is already set up${found ? ', and its key is now stored encrypted' : ''}.`), h('button.btn.primary', { onclick: next }, 'Continue'));
    const key = h('input.input', { type: 'password', autocomplete: 'off', placeholder: 'Paste the API key' }), more = h('div');
    const cards = state.ai.providers.map(p => h('button.card.pick', { onclick: run(async e => { provider = p.id; root.querySelectorAll('.card.pick').forEach(c => c.classList.toggle('on', c === e.currentTarget)); state.ai = await call('ai:save', { provider, model: '', base: '' }); fill(more, p.needsKey ? h('label.field', `Your own ${p.label} key. It is stored encrypted and never shown again.`, key) : h('p.muted', p.note)); }) }, h('b', p.label), p.local && badge('On this PC', 'ok'), h('p.muted.small', p.note)));
    return h('div', h('h1', 'Choose Golem\'s brain'), h('p.muted', 'Golem needs an AI to chat. The rest of the app works without one, so you can also skip this.'), h('div.cards', cards), more, h('div.row', h('button.btn.primary', { onclick: run(async () => { if (key.value.trim()) state.ai = await call('ai:key', { provider, key: key.value }); emit('ai', state.ai); next(); }) }, 'Continue'), h('button.btn', { onclick: next }, 'Skip for now')));
  }
  function trust() {
    const pick = level => run(async () => { if (level !== 1) state.permissions = await call('permissions:level', { scope: 'golem', level }); toast('You can change this in Systems, Permissions.'); next(); });
    return h('div', h('h1', 'How much may Golem do alone?'), h('p.muted', 'This is about Golem\'s own lists: tasks, reminders, training log. Email, files, your computer and anything that leaves this PC stay on "ask first".'),
      h('div.cards.two', h('button.card.pick', { onclick: pick(1) }, icon('shield', 22), h('b', 'Ask me first'), h('p.muted.small', 'Golem shows each change and waits for your OK.')), h('button.card.pick', { onclick: pick(3) }, icon('automations', 22), h('b', 'Change my lists right away'), h('p.muted.small', 'Faster. Every change has an Undo button in Activity.'))));
  }
  draw(); document.body.append(root);
}
