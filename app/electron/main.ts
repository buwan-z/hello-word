import { app, BrowserWindow, ipcMain, globalShortcut } from 'electron';
import path from 'path';
import { initDatabase, getDb } from './db';
import { registerIpcHandlers } from './ipc';
import { registerVoiceHandlers } from './voice';
import { registerPastureBlessingHandler } from './pastureBlessing';

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    title: '单词异世界',
    icon: path.join(__dirname, '../dist/starlight/app-icon.ico'),
    backgroundColor: '#1a1a2e',
  });

  // 开发模式加载 vite dev server，生产模式加载打包文件
  if (process.env.NODE_ENV === 'development' || !app.isPackaged) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  // 初始化数据库
  initDatabase();

  // 注册 IPC 处理器
  registerIpcHandlers();
  registerVoiceHandlers();
  registerPastureBlessingHandler();

  // 创建窗口
  createWindow();

  // 注册全局快捷键
  globalShortcut.register('CommandOrControl+Shift+L', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
      mainWindow.webContents.send('navigate-to', 'dictionary');
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  const db = getDb();
  if (db) db.close();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
