import { join } from 'node:path';
import { app, BrowserWindow, ipcMain } from 'electron';
import type { PadState } from '../../shared/mapping';
import { VirtualPad } from './virtual-pad';

// The game covers this window, but the phone's input must keep flowing.
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');

let window: BrowserWindow | null = null;
let pad: VirtualPad | null = null;

function createWindow(): void {
  window = new BrowserWindow({
    width: 920,
    height: 800,
    autoHideMenuBar: true,
    backgroundColor: '#14181d',
    webPreferences: { preload: join(__dirname, 'preload.cjs'), backgroundThrottling: false },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  void window.loadFile(join(__dirname, '../renderer/index.html'));
  window.on('closed', () => (window = null));
}

// Two copies would fight over the phone and create two pads.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  ipcMain.on('pad-state', (_event, state: PadState) => pad?.set(state));
  ipcMain.on('pad-status-wanted', (event) => {
    if (pad) event.sender.send('pad-status', pad.status);
  });
  void app.whenReady().then(() => {
    pad = new VirtualPad((status) => window?.webContents.send('pad-status', status));
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());

  // Unplug the virtual pad before leaving.
  app.on('will-quit', (event) => {
    if (!pad) return;
    event.preventDefault();
    const closing = pad.close();
    pad = null;
    void closing.finally(() => app.quit());
  });
}
