import { app, BrowserWindow } from 'electron';
import path from 'node:path';
import { buildAppContext } from './app-context';
import { registerIpcHandlers } from './ipc/handlers';

let ctx: ReturnType<typeof buildAppContext> | null = null;

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280, height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    backgroundColor: '#0b0b0d',
  });
  if (process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  }
  return win;
}

app.whenReady().then(() => {
  ctx = buildAppContext();
  registerIpcHandlers(ctx);
  const win = createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
