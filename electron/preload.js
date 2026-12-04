const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('api', {
  platform: process.platform,
  checkTools: () => ipcRenderer.invoke('tools:check'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  checkUpdates: () => ipcRenderer.invoke('update:check'),
  updateYtdlp: () => ipcRenderer.invoke('update:ytdlp'),
  openRelease: (url) => ipcRenderer.invoke('update:openRelease', url),
  readClipboard: () => ipcRenderer.invoke('clipboard:read'),
  chooseDir: () => ipcRenderer.invoke('settings:chooseDir'),
  fetchInfo: (url) => ipcRenderer.invoke('info:fetch', url),
  addJobs: (payload) => ipcRenderer.invoke('job:add', payload),
  cancelJob: (id) => ipcRenderer.invoke('job:cancel', id),
  removeJob: (id) => ipcRenderer.invoke('job:remove', id),
  revealJob: (id) => ipcRenderer.invoke('job:reveal', id),
  openFolder: () => ipcRenderer.invoke('folder:open'),
  getHistory: () => ipcRenderer.invoke('history:get'),
  clearHistory: () => ipcRenderer.invoke('history:clear'),
  revealHistory: (filePath) => ipcRenderer.invoke('history:reveal', filePath),
  onJobUpdate: (cb) => {
    const listener = (_e, data) => cb(data)
    ipcRenderer.on('job:update', listener)
    return () => ipcRenderer.removeListener('job:update', listener)
  }
})
