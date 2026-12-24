const { contextBridge, ipcRenderer } = require('electron');

const ON = ['speak', 'emote', 'status', 'point', 'perm-ask', 'perm-close', 'open-chat', 'window', 'idle', 'watching', 'settings', 'summon'];

contextBridge.exposeInMainWorld('pets', {
  on: (channel, fn) => { if (ON.includes(channel)) ipcRenderer.on(channel, (_e, data) => fn(data)); },
  captureMouse: on => ipcRenderer.send('capture-mouse', !!on),
  focus: () => ipcRenderer.send('focus'),
  blur: () => ipcRenderer.send('blur'),
  chat: (text, dog, withScreen) => ipcRenderer.send('chat', { text, dog, withScreen }),
  answer: (id, answer) => ipcRenderer.send('perm-answer', { id, answer }),
  action: (action, arg) => ipcRenderer.send('action', { action, arg }),
  trayIcon: dataUrl => ipcRenderer.send('tray-icon', dataUrl),
  saveState: patch => ipcRenderer.send('state-update', patch),
  getState: () => ipcRenderer.invoke('get-state'),
  grokSearch: terms => ipcRenderer.invoke('grok-search', terms),
  getActivity: () => ipcRenderer.invoke('get-activity'),
  setSetting: (key, value) => ipcRenderer.send('set-setting', { key, value }),
});
