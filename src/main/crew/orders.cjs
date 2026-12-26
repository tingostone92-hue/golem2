'use strict';
// Code from outside: CodeBot writes the prompt, the owner takes it to ChatGPT and pastes the answer back. Nothing of it is used right away.
// Golem takes the code out of the answer, Reviewer opens it in the test window, and only then Gid Bot asks for the owner's yes.
// Code that does not work goes back with what is wrong, ready to copy. What was pasted is text from outside in every step.
const { newId, nowIso, clip } = require('../core/util.cjs'), { redact } = require('../core/redact.cjs'), { takeCode } = require('../creations/fixes.cjs'), { lint } = require('../creations/checks.cjs');
const BOOK = 'code-orders', KEEP = 100, ACTION = 'use_pasted_code';
const lined = t => { const n = t.trim().split('\n').length; return n === 1 ? '1 line' : n + ' lines'; };
const FORM = {
  page: 'Give me one complete HTML file with its CSS and JavaScript inside, in one code block. It has to work without internet: no outside scripts, fonts or pictures. Do not use alert(), confirm() or prompt(); show messages in the page. localStorage works.',
  code: 'Give me the complete file in one code block, never only the changed parts and never "rest stays the same".', picture: 'Give me one complete SVG in one code block.', document: 'Give me the complete text in Markdown, in one code block.'
};
class Orders {
  constructor({ store, audit, team, chat, creations, permissions, notices, tryOut }) { Object.assign(this, { store, audit, team, chat, creations, permissions, notices, tryOut }); this.busy = new Set(); }
  all() { return this.store.get(BOOK, {}); }
  get(id) { const o = this.all()[id]; if (!o) throw new Error('That code request is gone.'); return o; }
  put(id, patch) { this.store.update(BOOK, {}, b => { b[id] = { ...b[id], ...patch }; for (const old of Object.keys(b).slice(0, -KEEP)) delete b[old]; }); this.chat.emit({ type: 'rooms' }); return this.get(id); }
  asked(id) { return this.permissions.pending().find(a => a.actionId === ACTION && a.input.id === id); }
  // waiting: for the owner to paste. testing: Reviewer has it. asked: Gid Bot waits for a yes. used, closed: over.
  state(o) { return this.busy.has(o.id) ? 'testing' : o.state === 'asked' && !this.asked(o.id) ? 'waiting' : o.state; }
  view() { return Object.fromEntries(Object.values(this.all()).slice(-40).map(o => [o.id, { title: o.title, state: this.state(o), problem: o.problem || '', again: !!o.answer }])); }
  // Why a project has to wait now, or nothing.
  waits(project) { const o = Object.values(this.all()).find(x => x.project === project && ['waiting', 'asked', 'testing'].includes(this.state(x))); return o ? `Waiting for the code of "${o.title}" from ChatGPT. Copy the prompt in the chat of this project and paste the answer there.` : ''; }
  room(o) { return this.chat.ofProject(o.project); }
  add({ project, chatId = '', title, kind, language = '', prompt }) {
    const p = this.team.project(project), task = p.tasks.find(t => t.chatId && t.chatId === chatId), open = Object.values(this.all()).filter(o => o.project === project && this.state(o) !== 'used' && o.state !== 'closed'); if (open.length >= 3) throw new Error('Three pieces of code are waiting already. Let the owner bring those back first.');
    const o = { id: newId('co'), project, task: task?.id || '', title: clip(title, 80), kind, language: clip(language, 30), prompt: clip(redact(prompt), 12000), state: 'waiting', t: nowIso() }; this.put(o.id, o);
    this.chat.tell(this.room(o), { from: 'codebot', to: 'you', kind: 'question', text: `The prompt for "${o.title}" is ready. Copy it, give it to ChatGPT, and paste the whole answer back here.`, ref: { order: o.id }, key: 'order-' + o.id });
    this.notices.add({ key: 'order-' + o.id, title: `CodeBot has a prompt for you: ${o.title}`, body: 'Copy it into ChatGPT and paste the answer back in the chat of the project.', open: 'group/' + this.room(o).id, source: 'CodeBot', important: true }); return o;
  }
  // What the owner copies: the prompt, or what is wrong with the code that came back.
  copy(id) {
    const o = this.get(id), form = FORM[o.kind] + (o.language ? ` Language: ${o.language}.` : ''); this.audit.add({ actor: 'owner', action: 'Prompt for ChatGPT copied', target: o.title });
    return o.problem ? `This code does not work yet:\n${o.problem}\n\nPlease fix it and keep everything else as it is. ${form}\n\nThe code:\n\`\`\`${o.kind === 'page' ? 'html' : o.language}\n${o.answer}\`\`\`` : `${o.prompt}\n\n${form}`;
  }
  async paste(id, text) {
    const o = this.get(id), room = this.room(o); if (!room || room.state !== 'open') throw new Error('This project is over.'); if (this.busy.has(id)) throw new Error('Reviewer is still testing it.'); if (!['waiting', 'asked'].includes(this.state(o))) throw new Error('This code is in the project already.');
    const got = takeCode(text, o.kind), old = this.asked(id); if (old) this.permissions.close(old.id, 'denied', 'There is newer code'); const say = (from, to, t, kind = 'status', more = {}) => this.chat.tell(room, { from, to, kind, text: t, outside: true, ...more }); this.busy.add(id); this.put(id, { state: 'testing', answer: got.code, problem: '' });
    try {
      say('you', 'codebot', `Here is the code for "${o.title}" from ChatGPT, ${lined(got.code)}.`, 'say', { outside: false }); say('codebot', 'reviewer', `Please test the code of "${o.title}" before anybody uses it.`, 'task');
      let bad = [], how = ''; if (['page', 'picture'].includes(o.kind)) { if (!this.tryOut()) bad = ['The test window could not be opened.']; else try { const r = await this.tryOut()({ id: 'order', title: o.title, kind: o.kind, version: 1, text: got.code }, { checks: [] }); bad = [...r.errors, ...(o.kind === 'page' ? lint(got.code) : [])]; how = 'It opened without errors.'; } catch (e) { bad = ['The test could not run: ' + clip(e.message, 200)]; } } else how = o.kind === 'code' ? 'Golem cannot run this kind of code, so it is not tested.' : 'It is text, so there was nothing to run.';
      if (bad.length) { const problem = bad.slice(0, 8).map(b => '- ' + clip(b, 300)).join('\n'); this.put(id, { state: 'waiting', problem }); say('reviewer', 'codebot', `"${o.title}" does not work yet.\n${problem}`, 'result'); say('codebot', 'you', `The code of "${o.title}" does not work yet. Copy what is wrong, give it to ChatGPT, and paste the new answer.`, 'question', { ref: { order: id } }); return { ok: false, problem }; }
      say('reviewer', 'gidbot', `"${o.title}": ${how}`, 'result'); this.put(id, { state: 'asked', how }); const action = this.action(), input = { id }; this.permissions.request(action, input, { actor: 'golem', who: 'gidbot', summary: action.summary(input), reason: 'The code comes from outside Golem', ref: { chatId: this.team.project(o.project).talkId, project: o.project }, ttl: this.patience(), tainted: true }); return { ok: true, how };
    } finally { this.busy.delete(id); this.chat.emit({ type: 'rooms' }); }
  }
  // After the owner's yes: the code becomes a creation of the project, and the team goes on with it.
  use(id) {
    const o = this.get(id); if (!o.answer) throw new Error('There is no code to use.'); const p = this.team.project(o.project), old = o.creation && this.creations.list().some(c => c.id === o.creation), made = old ? this.creations.save(o.creation, o.answer, { by: 'chatgpt', outside: true }) : this.creations.add({ title: o.title, kind: o.kind, language: o.language, text: o.answer, by: 'chatgpt', agent: 'codebot', project: o.project, chatId: p.talkId, outside: true });
    this.put(id, { state: 'used', creation: made.id, answer: '', problem: '' }); this.chat.tell(this.room(o), { from: 'codebot', to: this.team.lead(o.project), kind: 'result', text: `The code of "${o.title}" is in the project now.`, ref: { open: 'creations/' + made.id }, outside: true });
    this.team.change(o.project, x => { x.outside = true; const t = x.tasks.find(y => y.id === o.task); if (t) t.result = clip(`${t.result}\n\nThe code came back from ChatGPT, passed the first test and is the creation "${o.title}" (${made.id}). ${o.how || ''} Read it with read_creation.`, 8000); }); if (!this.team.running.has(o.project)) this.team.resume(o.project); return { note: `"${o.title}" is in the project`, creation: made.id };
  }
  close(project) { for (const o of Object.values(this.all())) if (o.project === project && !['used', 'closed'].includes(o.state)) { const a = this.asked(o.id); if (a) this.permissions.close(a.id, 'denied', 'The project is over'); this.put(o.id, { state: 'closed', answer: '' }); } }
}
function install({ core, on, s, id, gid }) {
  const { team, groupchat, creations, permissions, notices, audit, store, actions } = core, orders = core.orders = new Orders({ store, audit, team, chat: groupchat, creations, permissions, notices, tryOut: () => core.chats.tryOut }); orders.action = () => actions.get(ACTION); orders.patience = () => gid.patience();
  team.waits = p => orders.waits(p); groupchat.orders = () => orders.view();
  actions.add({ id: 'ask_for_code', title: 'Get code from ChatGPT', about: 'In a project where the owner wants ChatGPT to write the code: write down the complete prompt for one file. The owner copies it, and pastes the answer back. Golem tests it, and the project goes on after the owner\'s yes. Put everything in the prompt that ChatGPT needs, because it knows nothing about the project: what it is for, who uses it, every part, how it should look, and what must not happen. No names, addresses or other private details of the owner. kind: page for something with buttons that opens in Golem, code for any other language, picture for SVG.', scope: 'golem', level: 1, only: ['codebot'], use: ['chat'], input: s.obj({ title: s.str({ min: 1, max: 80 }), kind: s.str({ enum: Object.keys(FORM) }), language: s.str({ max: 30, optional: true }), prompt: s.str({ min: 40, max: 12000 }) }), summary: i => i.title, run: (i, ctx) => {
    const c = ctx.ref?.chatId && store.get('chat-' + ctx.ref.chatId); if (!c?.project) throw new Error('This works only inside a project.'); orders.add({ ...i, project: c.project, chatId: ctx.ref.chatId }); return { note: 'The owner has the prompt now. Nothing more to do until the answer is pasted. Say in one sentence what the prompt asks for.' };
  } }).add({ id: ACTION, title: 'Use code from ChatGPT', about: 'Put code that the owner pasted into the project.', scope: 'golem', level: 4, only: ['gidbot'], use: [], input: s.obj({ id: id() }), summary: i => { const o = orders.get(i.id); return `"${o.title}" for "${team.project(o.project).title}", ${lined(o.answer)} from ChatGPT. ${o.how || ''}`.trim(); }, run: i => orders.use(i.id) });
  on('orders:copy', s.obj({ id: id() }), v => orders.copy(v.id)); on('orders:paste', s.obj({ id: id(), text: s.str({ min: 1, max: 800000, trim: false }) }), v => orders.paste(v.id, v.text));
  return orders;
}
module.exports = { Orders, install, ACTION };
