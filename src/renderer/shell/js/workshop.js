// Workshop: changes to Golem itself. Golem writes the prompt, ChatGPT changes the code on GitHub, Golem checks it, the owner approves.
import { h, fill, icon, call, run, toast, dialog, confirmBox, badge, empty, ago, page, plural, row } from './lib.js';
import { state, nav, scope } from './state.js';
const SITES = { keys: 'https://github.com/settings/personal-access-tokens', chatgpt: 'https://chatgpt.com/' };
const WORD = { writing: ['Writing the prompt', 'accent'], error: ['Did not work', 'bad'], impossible: ['Not possible here', 'warn'], waiting: ['Waiting for ChatGPT', ''], checking: ['Being tested', 'accent'], stopped: ['Stopped by the rules', 'bad'], failed: ['Tests did not pass', 'bad'], ready: ['Ready for your yes', 'ok'], publishing: ['Being published', 'accent'], notpublished: ['Publishing did not work', 'bad'], published: ['Published', 'ok'], done: ['In your Golem', 'ok'] };
const web = url => run(() => call('app:open', { url })), copy = async (text, said) => { await navigator.clipboard.writeText(text); toast(said); };
const sign = j => badge(...WORD[j.status]);

function home(root) {
  const sc = scope(), list = h('div'), top = h('div'), back = h('div'), wish = h('textarea.input', { rows: 4, maxLength: 2000, 'aria-label': 'What should look or read differently?', placeholder: 'For example: make the Usage cards a little smaller and call the page "What I used".' });
  const go = h('button.btn.primary', { onclick: run(async () => { if (!state.ai.ready) { nav.go('settings/ai'); toast('Choose an AI provider first.'); return; } if (wish.value.trim().length < 5) { toast('Write what should change first.', { bad: true }); return; } const j = await call('workshop:start', { wish: wish.value.trim() }); wish.value = ''; nav.go('workshop/' + j.id); }) }, icon('edit', 15), 'Write the prompt');
  root.append(page('Workshop', 'Change how Golem looks and what it says. Golem writes a prompt, ChatGPT changes the code, Golem checks it, and you decide.', null, h('section.card.ws-ask', h('label.field', h('span', 'What should look or read differently?'), wish), h('div.row.between', h('span.muted.small', 'New features and everything about safety, keys and data are not possible here.'), go)), top, list, back));
  const draw = d => {
    fill(list, d.jobs.length ? h('section.group', h('h2', 'Your changes'), d.jobs.map(j => h('button.item', { onclick: () => nav.go('workshop/' + j.id) }, h('div.grow', h('b', j.title), h('div.muted.small', [j.release && 'Golem ' + j.release, ago(j.updated)].filter(Boolean).join(' · '))), sign(j)))) : empty('No changes yet.'));
    fill(top, !d.hasKey && h('div.callout', h('p', 'Golem needs its GitHub key to see what ChatGPT did.'), h('button.btn.sm', { onclick: () => nav.go('settings/updates') }, 'Add the key')));
    fill(back, h('section.group', h('h2', 'Connection and undo'), row('Check the connection', 'Can Golem see the workshop and the test results?', h('button.btn.sm', { onclick: checkSetup }, 'Check')), row('Take back an update', 'Publishes an older version again. Your data stays.', h('button.btn.sm', { onclick: takeBack }, 'Choose a version'))));
  };
  call('workshop:get').then(draw).catch(e => toast(e.message, { bad: true })); sc.on('workshop', draw); return () => sc.end();
}
const checkSetup = run(async () => {
  const s = await call('workshop:setup'), good = s.key && s.parts.every(p => p.ok);
  const yes = await dialog({ title: good ? 'Everything is connected' : 'Something is missing', body: s.key ? [s.parts.map(p => row(p.name, p.ok ? '' : p.error, badge(p.ok ? 'Works' : 'Missing', p.ok ? 'ok' : 'warn'))), !good && h('ol.steps-list', h('li', 'Open your keys on GitHub and pick the one for Golem.'), h('li', 'Press "Edit". Under "Repository access" pick golem2 and golem-workshop.'), h('li', 'Under "Permissions" set "Contents" and "Actions" to "Read-only".'), h('li', 'Press "Update". The key itself stays the same, so there is nothing to paste.'))] : h('p', 'Add the GitHub key first.'), actions: good ? undefined : [{ label: 'Close', value: null }, { label: s.key ? 'Open my keys' : 'Add the key', primary: true, value: true }] });
  if (yes) s.key ? await call('app:open', { url: SITES.keys }) : nav.go('settings/updates');
});
const steps = (choice, code) => h('ol.steps-list', h('li', 'On the page that opens, press "Run workflow".'), h('li', `Under "What do you want to do?" choose "${choice}".`), h('li', `Paste the ${code} into the box below it.`), h('li', 'Press the green "Run workflow" button. That is your yes.'));
const takeBack = run(async () => {
  const { versions, button } = await call('workshop:versions'); if (!versions.length) { await dialog({ title: 'Nothing to go back to', body: h('p', 'Going back works for versions from 4.11.0 on. This is the oldest of them.') }); return; }
  const v = await dialog({ title: 'Which version do you want back?', body: close => h('div.list', versions.map(x => h('button.item', { onclick: () => close(x.version) }, h('b.grow', 'Golem ' + x.version), x.at && h('span.muted.small', ago(x.at))))), actions: [{ label: 'Cancel', value: null }] }); if (!v) return;
  if (await dialog({ title: `Go back to ${v}?`, body: [h('p', 'It comes as a normal update with a higher number. The tests run again, so it takes about 15 minutes.'), steps('Go back to an older version', 'number')], actions: [{ label: 'Cancel', value: null }, { label: 'Copy the number and open GitHub', primary: true, value: true }] })) { await copy(v, 'Copied.'); await call('app:open', { url: button }); }
});

// The lines of a change: what was there and what is there now.
const diff = f => h('details.skill', { data: { name: f.file } }, h('summary', h('b.grow', f.file), h('span.muted.small', plural(f.lines || 0, 'line'))), h('pre.patch', String(f.patch || 'Too large to show.').split('\n').map(l => h('div', { class: l[0] === '+' ? 'plus' : l[0] === '-' ? 'minus' : l.startsWith('@@') ? 'muted' : '' }, l || ' '))));
function one(root, id) {
  const sc = scope(), out = h('div'), look = run(async () => { const j = await call('workshop:look', { id }); if (j?.problem) toast(j.problem, { bad: true }); }); let shown = '';
  const follow = run(async () => copy(await call('workshop:follow', { id }), 'Copied. Paste it into the same ChatGPT chat.'));
  const approve = run(async () => { const { code, button } = await call('workshop:approve', { id }); if (await dialog({ title: 'Publish this change?', body: [h('p', 'All tests run once more, then the new version goes out. It takes about 15 minutes.'), steps('Publish an approved change', 'approval code'), h('p.muted.small', 'The code counts only for exactly what you see here.')], actions: [{ label: 'Not yet', value: null }, { label: 'Copy the code and open GitHub', primary: true, value: true }] })) { await copy(code, 'Approval code copied.'); await call('app:open', { url: button }); } });
  const next = j => ({
    writing: () => h('p', h('span.spin'), ' This takes about a minute.'),
    error: () => [h('p', j.note), h('button.btn.primary', { onclick: run(() => call('workshop:again', { id })) }, 'Try again')],
    impossible: () => [h('p', j.note), h('p.muted', 'Here only looks and texts can change. Describe it differently, or ask for it in Claude.'), h('button.btn', { onclick: run(() => call('workshop:again', { id })) }, 'Try again')],
    waiting: () => [h('ol.steps-list', h('li', 'Copy the prompt.'), h('li', 'Paste it into a new ChatGPT chat that is connected to golem-workshop.'), h('li', 'Come back when ChatGPT says "Done". Golem also looks by itself every five minutes.')), h('div.row', h('button.btn.primary', { onclick: run(() => copy(j.prompt, 'Prompt copied.')) }, icon('copy', 15), 'Copy prompt'), h('button.btn', { onclick: web(SITES.chatgpt) }, icon('external', 14), 'Open ChatGPT'), h('button.btn', { onclick: look }, 'Look now'))],
    checking: () => [h('p', h('span.spin'), ' The rules allow it. Now GitHub runs the tests, which takes about 10 minutes.'), h('div.row', h('button.btn', { onclick: look }, 'Look now'), j.tests?.url && h('button.btn', { onclick: web(j.tests.url) }, 'See it on GitHub'))],
    stopped: () => [h('ul', j.wrong.map(w => h('li', w.file && h('b', w.file + ': '), w.why))), h('p', 'Copy the next prompt and paste it into the same ChatGPT chat.'), h('div.row', h('button.btn.primary', { onclick: follow }, icon('copy', 15), 'Copy next prompt'), h('button.btn', { onclick: look }, 'Look now'))],
    failed: () => [h('ul', (j.tests?.failed || []).map(f => h('li', f))), h('p', 'Copy the next prompt and paste it into the same ChatGPT chat. It holds what went wrong.'), h('div.row', h('button.btn.primary', { onclick: follow }, icon('copy', 15), 'Copy next prompt'), h('button.btn', { onclick: look }, 'Look now'), j.tests?.url && h('button.btn', { onclick: web(j.tests.url) }, 'See it on GitHub'))],
    ready: () => [h('p', 'The rules allow it and all tests passed. Look at what changed, then decide.'), h('div.row', h('button.btn.primary', { onclick: approve }, icon('check', 15), 'Publish it'), h('button.btn', { onclick: look }, 'Look now'))],
    publishing: () => [h('p', h('span.spin'), ' GitHub tests it once more and then publishes it. This takes about 15 minutes.'), h('div.row', h('button.btn', { onclick: look }, 'Look now'), j.runUrl && h('button.btn', { onclick: web(j.runUrl) }, 'See it on GitHub'))],
    notpublished: () => [h('p', 'Your Golem was not changed. GitHub says why on its page. You can publish it again from there.'), h('div.row', j.runUrl && h('button.btn.primary', { onclick: web(j.runUrl) }, 'See why'), h('button.btn', { onclick: look }, 'Look now'))],
    published: () => [h('p', `Golem ${j.release} is out. It downloads by itself, then "Update ready" shows at the top.`), h('button.btn.primary', { onclick: () => nav.go('settings/updates') }, 'Go to Updates')],
    done: () => h('p', `This came with Golem ${j.release}.`)
  })[j.status]();
  const draw = d => {
    const j = d.jobs.find(x => x.id === id); if (!j) { fill(out, empty('That change is gone.')); return; } const now = JSON.stringify(j); if (now === shown) return; shown = now; const open = new Set([...out.querySelectorAll('details[open]')].map(x => x.dataset.name));
    fill(out, h('div.row.between', h('h1', j.title), sign(j)), h('p.muted', j.goal || j.wish), j.problem && h('div.warnline', icon('warning', 15), h('span.grow', j.problem), h('button.btn.sm', { onclick: checkSetup }, 'Check the connection')), h('section.card.next', { role: 'status' }, next(j)),
      j.changed?.length > 0 && !['waiting', 'writing'].includes(j.status) && h('section.group', h('h2', 'What changed'), j.summary ? h('p', j.summary, h('span.muted.small', ' (the AI\'s summary)')) : j.said?.length > 0 && h('p', 'ChatGPT says: ' + j.said.join('. ')), j.changed.map(diff)),
      j.prompt && h('details.skill', { data: { name: 'prompt' } }, h('summary', h('b', 'The prompt')), h('pre', j.prompt)), h('p.muted.small', [`Written by ${j.by === 'chat' ? 'Golem in a chat' : d.writer}`, j.branch && 'Branch ' + j.branch, j.looked && 'Last looked ' + ago(j.looked)].filter(Boolean).join(' · ')),
      h('div.row', h('button.btn.sm', { onclick: () => nav.go('workshop') }, 'All changes'), h('button.btn.sm.danger', { onclick: run(async () => { if (await confirmBox('Remove this change?', 'Golem forgets it. What ChatGPT saved on its branch stays on GitHub, and nothing of it reaches your Golem.', 'Remove', true)) { await call('workshop:drop', { id }); nav.go('workshop'); } }) }, 'Remove')));
    for (const x of out.querySelectorAll('details')) if (open.has(x.dataset.name)) x.open = true;
  };
  root.append(h('div.page.narrow.workshop', out)); call('workshop:get').then(d => { draw(d); const j = d.jobs.find(x => x.id === id); if (d.hasKey && j && !['writing', 'error', 'impossible', 'done'].includes(j.status)) look(); }).catch(e => toast(e.message, { bad: true })); sc.on('workshop', draw); return () => sc.end();
}
export function installWorkshop(addView) { addView('workshop', (root, id) => id ? one(root, id) : home(root)); }
