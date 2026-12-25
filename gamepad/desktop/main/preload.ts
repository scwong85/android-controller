import { contextBridge, ipcRenderer } from 'electron';
import type { PadBridge, PadStatus } from './ipc';

const bridge: PadBridge = {
  send: (state) => ipcRenderer.send('pad-state', state),
  onStatus: (listener) => {
    ipcRenderer.on('pad-status', (_event, status: PadStatus) => listener(status));
    ipcRenderer.send('pad-status-wanted');
  },
};

contextBridge.exposeInMainWorld('pad', bridge);
