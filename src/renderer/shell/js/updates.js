// Settings, Updates, and the "Update ready" button at the top.
import { h, icon, call, run, toast, row, toggle, badge, dialog, markdown, stamp } from './lib.js';
import { on } from './state.js';
import { addSection } from './settings.js';
const KEY_PAGE = 'https://github.com/settings/personal-access-tokens/new?name=Golem+updates&description=Lets+Golem+download+its+own+updates&expires_in=none&contents=read&actions=write';
let data = { status: 'idle' };
export const restart = run(async () => {
  const yes = await dialog({ title: `Golem ${data.version} is ready`, body: [data.notes && h('div.scrollbox', markdown(data.notes)), h('p.muted', 'Golem closes, updates and opens again by itself. That takes about a minute. A backup is made first.')], actions: [{ label: 'Later', value: false }, { label: 'Restart now', primary: true, value: true }] });
  if (yes) { await call('updates:restart'); toast('Updating. Golem opens again by itself.', { ms: 20000 }); }
});
const WORDS = { idle: ['Not checked yet', ''], checking: ['Checking', ''], current: ['Up to date', 'ok'], downloading: ['Downloading', ''], ready: ['Ready', 'accent'], installing: ['Installing', 'accent'], key: ['Needs a key', 'warn'], error: ['Did not work', 'warn'] };
function draw(root, sc) {
  const box = h('div'); root.append(box);
  const show = () => {
    const d = data, key = h('input.input', { type: 'password', autocomplete: 'off', placeholder: d.hasKey ? 'A key is saved' : 'github_pat_…', 'aria-label': 'Update key' }), [word, tone] = WORDS[d.status] || WORDS.idle, busy = ['checking', 'downloading', 'installing'].includes(d.status);
    if (box.contains(document.activeElement) && document.activeElement.value) return; // never wipe a key while it is being pasted
    box.replaceChildren(h('section.group', row('Golem ' + d.current, d.error || (d.version && d.status !== 'current' ? `Version ${d.version}` + (d.status === 'downloading' ? `, ${d.percent}%` : '') : d.checked ? 'Last checked ' + stamp(d.checked) : ''), h('div.row', badge(word, tone), d.status === 'ready' ? h('button.btn.sm.primary', { onclick: restart }, 'Restart to update') : h('button.btn.sm', { disabled: busy, onclick: run(async () => { data = await call('updates:check'); show(); }) }, 'Check now'))),
      row('Get updates by itself', 'Downloads new versions in the background. Installing always waits for you.', toggle(d.auto, run(async v => { data = await call('updates:auto', { on: v }); show(); }), 'Get updates by itself'))),
    h('section.group', h('h2', 'Update key'), !d.hasKey && h('ol.steps-list', h('li', 'Open the GitHub page below and sign in. Most of it is filled in already.'), h('li', 'Under "Repository access" choose "Only select repositories", then pick golem2 and ChatGPT-Workspace.'), h('li', 'Press "Generate token", copy it and paste it here.')),
      row('GitHub key', 'Reads Golem\'s own code and test results, and starts Publish when you approve. It cannot change code. Stored locked by Windows.', h('div.row', key, h('button.btn.sm.primary', { onclick: run(async () => { const v = key.value.trim(); if (!v) return; const r = await call('updates:key', { key: v }); key.value = ''; data = r; if (r.status !== 'key' && r.status !== 'error') toast('Key saved. Updates are on.'); show(); }) }, 'Save'), d.hasKey && h('button.btn.sm', { onclick: run(async () => { data = await call('updates:key', { key: '' }); show(); }) }, 'Remove'))),
      h('div.row', h('button.btn.sm', { onclick: run(() => call('app:open', { url: KEY_PAGE })) }, icon('external', 14), d.hasKey ? 'Make a new key' : 'Open the GitHub page'))));
  };
  sc.on('updates', show); return call('updates:state').then(d => { data = d; show(); });
}
export function installUpdates() {
  addSection('updates', 'Updates', 'download', draw, 'about');
  const sign = () => { const at = document.querySelector('#top .extra'); if (!at) return; at.querySelector('.up-ready')?.remove(); if (data.status === 'ready') at.append(h('button.badge.accent.up-ready', { onclick: restart }, icon('download', 14), 'Update ready, restart')); };
  on('updates', d => { data = d; sign(); }); on('top-ready', sign); call('updates:state').then(d => { data = d; sign(); }).catch(() => {});
}
