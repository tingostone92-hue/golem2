'use strict';
const path = require('node:path');

const DOC_TITLE = 'Golem tools and menus for Anansi';
const executableName = value => String(value || '').split(/[\\/]/).at(-1).toLowerCase();
const RAIL = [
  'Chats: start a new High John chat; chat with Apollo or Chronos from Agents.',
  'Systems: keys and accounts, AI provider, permissions, privacy, backups, activity, updates and About.',
  'Modules: School, Grades, Classroom, Planner, Automations and Knowledge.',
  'Email: inbox, approvals and update requests.',
  'Call: start a spoken conversation with an agent; optional local camera preview.',
  'Browser: web pages in tabs inside the Golem window, an account to sign in with, Apollo chat and missions, browser-session history.',
  'URC: update request center. Develop: group chat, projects and agent team.',
  'Productivity: Apollo-team assignment chats and missions.'
];

class AnansiBridge {
  constructor({ store, library, supermemory, actions, fs, platform, home, localAppData, selectPath, launch }) {
    Object.assign(this, { store, library, supermemory, actions, fs, platform, home, localAppData, selectPath, launch });
    this.docId = '';
  }
  executable() {
    const saved = this.store.get('anansi-executable', '');
    return saved || (this.platform === 'win32' ? path.join(this.localAppData || path.join(this.home, 'AppData', 'Local'), 'Programs', 'Anansi', 'Anansi.exe') : '');
  }
  available() {
    const executable = this.executable();
    try { return !!executable && executableName(executable) === 'anansi.exe' && this.fs.statSync(executable).isFile(); }
    catch (error) { if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false; throw error; }
  }
  status() {
    const cloud = this.supermemory.describe();
    const guide = this.library.all().find(row => row.source?.kind === 'anansi-bridge');
    return { executable: this.executable(), available: this.available(), supermemory: cloud.on, librarySync: cloud.send.library, guidePrivate: !!guide?.private, error: cloud.error || '' };
  }
  async choose() {
    const executable = await this.selectPath();
    if (!executable) return this.status();
    if (executableName(executable) !== 'anansi.exe') throw new Error('Choose Anansi.exe from the Anansi installation folder.');
    let stat;
    try { stat = this.fs.statSync(executable); } catch (error) { if (error.code === 'ENOENT') throw new Error('That Anansi.exe file no longer exists.'); throw error; }
    if (!stat.isFile()) throw new Error('Choose the Anansi.exe application file.');
    this.store.set('anansi-executable', executable);
    return this.status();
  }
  async open() {
    const executable = this.executable();
    if (!this.available()) throw new Error('Anansi.exe was not found. Locate it in the Anansi app page first.');
    const error = await this.launch(executable);
    if (error) throw new Error('Could not launch Anansi: ' + error);
    return this.status();
  }
  guide() {
    const actions = this.actions.list().sort((a, b) => a.id.localeCompare(b.id));
    const tools = actions.map(tool => `- ${tool.id} — ${tool.title} [${tool.scope}; level ${tool.level}; ${tool.use.join(', ')}]: ${tool.about}\n  Input schema: ${JSON.stringify(tool.input)}`).join('\n');
    const text = [
      'Purpose: Reference map for Anansi to answer questions about the Golem desktop app. This is capability documentation only; do not claim to operate Golem unless a Golem connection is available.',
      'Use this shared Supermemory guide to find Golem navigation, features and tool names. Golem refreshes it when the app starts after an update.',
      'Navigation:', ...RAIL,
      'Agent team: Apollo orchestrates Assignment bot, Calendar bot, GradeBot, RubricChaser and Progress report bot. Chronos, Eshu and Gid Bot are staff roles. High John is Golem’s built-in chat assistant.',
      'Available Golem actions (names, scopes and permission levels):', tools
    ].join('\n');
    return text.slice(0, 400000);
  }
  updateGuide() {
    const text = this.guide();
    const existing = this.library.all().find(row => row.source?.kind === 'anansi-bridge');
    if (existing) {
      const current = this.library.get(existing.id);
      if (current.title !== DOC_TITLE || current.text !== text) this.library.edit(existing.id, { title: DOC_TITLE, text, source: { kind: 'anansi-bridge' } });
      this.docId = existing.id;
    } else {
      this.docId = this.library.add({ type: 'note', title: DOC_TITLE, text, tags: ['Anansi', 'Golem'], source: { kind: 'anansi-bridge' } }).id;
    }
    return { id: this.docId, characters: text.length };
  }
  async sync() {
    this.updateGuide();
    const result = await this.supermemory.sync();
    return { ...this.status(), waiting: result.waiting, error: result.error || '' };
  }
}

module.exports = { AnansiBridge, DOC_TITLE };
