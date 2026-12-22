'use strict';
// The only bridge between the window and the main process: a fixed list of channels, nothing else.
const { contextBridge, ipcRenderer } = require('electron');
const CHANNELS = new Set([
  'ai:ask', 'ai:ask-stop', 'ai:describe', 'ai:key', 'ai:models', 'ai:save', 'ai:test',
  'app:folder', 'app:open', 'app:setup-done', 'app:state', 'approvals:answer', 'audit:list',
  'backups:delete', 'backups:export', 'backups:import', 'backups:list', 'backups:now', 'backups:restore',
  'chats:delete', 'chats:get', 'chats:list', 'chats:pin', 'chats:rename', 'chats:retry', 'chats:search', 'chats:send', 'chats:stop',
  'computer:config', 'computer:end', 'computer:go', 'computer:pause', 'computer:picture', 'computer:plan-answer', 'computer:replan', 'computer:resume', 'computer:screens', 'computer:start', 'computer:state', 'computer:stop', 'computer:tell',
  'command:add-task', 'command:done', 'command:get', 'command:layout',
  'files:add', 'files:pdf-text', 'files:remove', 'files:save-as', 'files:save-text',
  'hub:graph', 'hub:info', 'hub:related', 'hub:search', 'hub:settings',
  'legacy:load', 'legacy:save', 'legacy:text', 'legacy:today',
  'library:add', 'library:add-file', 'library:add-page', 'library:check-page', 'library:edit', 'library:get', 'library:link', 'library:list', 'library:save-as', 'library:status',
  'memory:act', 'memory:add', 'memory:edit', 'memory:export', 'memory:list', 'memory:revert',
  'notices:act', 'notices:clear', 'notices:read', 'permissions:level', 'permissions:pause', 'prefs:set',
  'research:delete', 'research:get', 'research:key', 'research:list', 'research:save-as', 'research:settings', 'research:start', 'research:stop',
  'sentry:auto', 'sentry:lock', 'sentry:pin', 'sentry:unlock', 'undo:list', 'undo:run', 'upgrade:remove-old',
  'voice:info', 'voice:start', 'voice:stop', 'voice:transcribe'
]);
contextBridge.exposeInMainWorld('golem', {
  call: (channel, input) => CHANNELS.has(channel) ? ipcRenderer.invoke(channel, input) : Promise.reject(new Error('Unknown channel')),
  on: fn => { ipcRenderer.on('golem:event', (_e, type, data) => fn(String(type), data)); }
});
