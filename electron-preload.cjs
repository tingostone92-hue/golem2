const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('golemAITransport', {
  models: config => ipcRenderer.invoke('golem-ai:models', config),
  capabilities: config => ipcRenderer.invoke('golem-ai:capabilities', config),
  chat: request => ipcRenderer.invoke('golem-ai:chat', request),
  cancel: id => ipcRenderer.invoke('golem-ai:cancel', id),
  search: query => ipcRenderer.invoke('golem-research:search', query),
  pdfText: buffer => ipcRenderer.invoke('golem-document:pdf-text', buffer),
  onChunk: callback => {
    const fn = (_event, value) => callback(value);
    ipcRenderer.on('golem-ai:chunk', fn);
    return () => ipcRenderer.removeListener('golem-ai:chunk', fn);
  }
});
contextBridge.exposeInMainWorld('golemMemoryStore', {
  load: () => ipcRenderer.invoke('golem-memory:load'),
  save: (value) => ipcRenderer.invoke('golem-memory:save', String(value || '').slice(0, 4000000)),
  loadSystem: () => ipcRenderer.invoke('golem-system-memory:load'),
  saveSystem: (value) => ipcRenderer.invoke('golem-system-memory:save', String(value || '').slice(0, 4000000)),
  startDictation: () => ipcRenderer.invoke('golem-dictation:start'),
  stopDictation: () => ipcRenderer.invoke('golem-dictation:stop'),
  onDictationText: (callback) => { const fn = (_e, text) => callback(String(text || '')); ipcRenderer.on('golem-dictation:text', fn); return () => ipcRenderer.removeListener('golem-dictation:text', fn); },
  onDictationState: (callback) => { const fn = (_e, state) => callback(state); ipcRenderer.on('golem-dictation:state', fn); return () => ipcRenderer.removeListener('golem-dictation:state', fn); }
});

