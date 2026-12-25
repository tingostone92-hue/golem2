import { h, fill, icon, call, run, toast, page } from './lib.js';
import { nav } from './state.js';

function anansiPage(root) {
  const out = h('div.cards'), statusLine = h('p.muted.small');
  const reload = async () => {
    try {
      const state = await call('anansi:get');
      const sharing = state.guidePrivate
        ? 'The guide is marked private in Knowledge and will not be sent.'
        : !state.supermemory
          ? 'Connect Golem to Supermemory and connect Anansi to the same account to share the guide.'
          : !state.librarySync
            ? 'Turn on Knowledge sharing in Golem’s Supermemory settings to share the guide.'
            : state.error
              ? `Supermemory needs attention: ${state.error}`
              : 'Golem keeps the tool and menu guide current here for Anansi to search.';
      statusLine.textContent = sharing;
      const launchButton = state.available
        ? h('button.btn.primary', { onclick: run(async () => { await call('anansi:open'); toast('Anansi opened.'); }) }, 'Open Anansi')
        : h('button.btn.primary', { onclick: run(async () => { await call('anansi:choose'); await reload(); }) }, 'Locate Anansi.exe');
      const launchCard = h('section.card',
        h('div.row', h('span.node-ic', icon('eye', 20)), h('div.grow', h('b', 'Anansi desktop app'), h('p.muted.small', state.available ? state.executable : 'Anansi.exe not found. Install Anansi, or locate its executable.'))),
        h('div.row', launchButton, state.available && h('button.btn', { onclick: run(async () => { await call('anansi:choose'); await reload(); }) }, 'Change app location')));
      const knowledgeCard = h('section.card',
        h('div.row', h('span.node-ic', icon('memory', 20)), h('div.grow', h('b', 'Shared Golem knowledge'), statusLine)),
        h('p.muted.small', 'Each time Golem starts, it refreshes a Knowledge note with its navigation map and available tool descriptions. The note syncs through Golem’s existing Supermemory connection; Anansi searches the connected account for knowledge from other apps.'),
        h('div.row', h('button.btn', { onclick: run(async () => { const result = await call('anansi:sync'); await reload(); toast(result.error ? 'The guide was refreshed locally; Supermemory reported an issue.' : 'The Golem guide was refreshed and Supermemory sync was checked.'); }) }, 'Refresh and sync guide'),
          h('button.btn.sm', { onclick: () => nav.go('settings/keys') }, 'Supermemory settings')),
        h('p.muted.small', sharing));
      fill(out, launchCard, knowledgeCard);
    } catch (error) {
      toast(error.message || 'Could not load Anansi integration status.', { bad: true });
    }
  };
  root.append(page('Anansi', 'Launch Anansi independently and keep its searchable Golem tools and menu guide current.', out));
  void reload();
  return () => {};
}

export function installAnansiPage(addView) { addView('anansi', anansiPage); }
