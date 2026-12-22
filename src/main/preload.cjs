'use strict';
// The only bridge between the window and the main process: a fixed list of channels, nothing else.
const { contextBridge, ipcRenderer } = require('electron');
const CHANNELS = new Set([
  'supermemory:bring-back', 'supermemory:forget', 'supermemory:get', 'supermemory:key', 'supermemory:learned', 'supermemory:settings', 'supermemory:sync', 'supermemory:wipe', 'agentmail:create', 'agentmail:draft-delete', 'agentmail:draft-open', 'agentmail:drafts', 'agentmail:edit', 'agentmail:key', 'agentmail:list-add', 'agentmail:list-remove', 'agentmail:lists', 'agentmail:pause', 'agentmail:refresh', 'agentmail:remove',
  'ai:ask', 'ai:ask-stop', 'ai:describe', 'ai:key', 'ai:models', 'ai:save', 'ai:test',
  'app:folder', 'app:open', 'app:setup-done', 'app:state',
  'approvals:answer',
  'audit:list',
  'auto:copy', 'auto:delete', 'auto:describe', 'auto:get', 'auto:get-run', 'auto:kit', 'auto:list', 'auto:rollback', 'auto:run', 'auto:runs', 'auto:sample', 'auto:save', 'auto:state', 'auto:stop',
  'backups:delete', 'backups:export', 'backups:import', 'backups:list', 'backups:now', 'backups:restore',
  'briefing:list', 'briefing:make',
  'calendar:follow', 'calendar:key', 'calendar:unfollow',
  'canvas:disconnect', 'canvas:feed', 'canvas:settings', 'canvas:token',
  'chats:delete', 'chats:get', 'chats:list', 'chats:pin', 'chats:rename', 'chats:retry', 'chats:search', 'chats:send', 'chats:stop',
  'checks:list', 'checks:run', 'checks:set',
  'command:add-task', 'command:done', 'command:get', 'command:layout',
  'computer:config', 'computer:end', 'computer:go', 'computer:pause', 'computer:picture', 'computer:plan-answer', 'computer:replan', 'computer:resume', 'computer:screens', 'computer:start', 'computer:state', 'computer:stop', 'computer:tell',
  'grades:add', 'grades:get', 'grades:remove',
  'planner:do', 'planner:event', 'planner:get', 'planner:save',
  'school:get', 'school:remove', 'school:save', 'school:tick', 'school:timer',
  'usage:get', 'usage:key', 'usage:refresh',
  'team:get', 'team:remove', 'team:remove-agent', 'team:resume', 'team:save-agent', 'team:start', 'team:stop',
  'files:add', 'files:pdf-text', 'files:remove', 'files:save-as', 'files:save-text',
  'google:cancel', 'google:check', 'google:client', 'google:connect', 'google:disconnect', 'google:pause', 'google:state', 'google:switches',
  'hub:graph', 'hub:info', 'hub:related', 'hub:search', 'hub:settings',
  'library:add', 'library:add-file', 'library:add-page', 'library:check-page', 'library:edit', 'library:get', 'library:link', 'library:list', 'library:save-as', 'library:status',
  'mail:check', 'mail:draft', 'mail:draft-delete', 'mail:draft-to-gmail', 'mail:file', 'mail:label', 'mail:list', 'mail:mark', 'mail:open', 'mail:search', 'mail:send-draft', 'mail:stamp',
  'memory:act', 'memory:add', 'memory:edit', 'memory:export', 'memory:list', 'memory:revert',
  'notices:act', 'notices:clear', 'notices:read',
  'permissions:level', 'permissions:pause',
  'packs:add-library', 'packs:commands', 'packs:connect', 'packs:copy', 'packs:draft', 'packs:drop-library', 'packs:export', 'packs:fetch', 'packs:install', 'packs:library', 'packs:open', 'packs:remove', 'packs:save', 'packs:service', 'packs:text', 'packs:turn', 'packs:update', 'packs:write',
  'plugins:cancel', 'plugins:check', 'plugins:find', 'plugins:mode', 'plugins:state',
  'prefs:set',
  'recruit:add', 'recruit:add-found', 'recruit:contact', 'recruit:discover', 'recruit:drop-contact', 'recruit:edit', 'recruit:forget-search', 'recruit:found', 'recruit:get', 'recruit:info', 'recruit:key', 'recruit:log', 'recruit:match', 'recruit:next', 'recruit:profile', 'recruit:recheck', 'recruit:remove', 'recruit:research', 'recruit:search', 'recruit:stop', 'recruit:timeline', 'recruit:unlog', 'recruit:write',
  'research:delete', 'research:get', 'research:key', 'research:list', 'research:save-as', 'research:settings', 'research:start', 'research:stop',
  'sentry:auto', 'sentry:lock', 'sentry:pin', 'sentry:unlock',
  'tools:list',
  'undo:list', 'undo:run',
  'updates:auto', 'updates:check', 'updates:key', 'updates:restart', 'updates:state',
  'upgrade:remove-old',
  'voice:info', 'voice:start', 'voice:stop', 'voice:transcribe',
  'windows:open',
  'phone:state', 'phone:set', 'phone:relay', 'phone:relay-remove', 'phone:offer', 'phone:cancel', 'phone:answer', 'phone:shares', 'phone:revoke'
]);
contextBridge.exposeInMainWorld('golem', {
  call: (channel, input) => CHANNELS.has(channel) ? ipcRenderer.invoke(channel, input) : Promise.reject(new Error('Unknown channel')),
  on: fn => { ipcRenderer.on('golem:event', (_e, type, data) => fn(String(type), data)); }
});
