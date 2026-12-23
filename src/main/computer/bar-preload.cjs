'use strict';
// For the small bar and the screen border only.
const { contextBridge, ipcRenderer } = require('electron');
const ACTS = new Set(['stop', 'end', 'pause', 'resume', 'show', 'type', 'typed', 'yes', 'no', 'size']);
contextBridge.exposeInMainWorld('bar', { act: (name, value) => { if (ACTS.has(name)) ipcRenderer.send('golem:bar', name, value); }, on: fn => { ipcRenderer.on('golem:bar', (_e, data) => fn(data)); } });
