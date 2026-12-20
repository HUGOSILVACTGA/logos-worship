const { app, BrowserWindow, screen, ipcMain } = require('electron');
const path = require('path');

const preloadPath = path.join(__dirname, 'preload.cjs');
let mainWindow = null;

function listDisplays() {
  return screen.getAllDisplays().map((d, index) => ({
    id: String(d.id),
    index,
    label: `Tela ${index + 1}: ${d.size.width}×${d.size.height}${d.id === screen.getPrimaryDisplay().id ? ' (principal)' : ''}`,
    width: d.size.width,
    height: d.size.height,
    availWidth: d.workAreaSize.width,
    availHeight: d.workAreaSize.height,
    availLeft: d.workArea.x,
    availTop: d.workArea.y,
    left: d.bounds.x,
    top: d.bounds.y,
    isPrimary: d.id === screen.getPrimaryDisplay().id,
    scaleFactor: d.scaleFactor
  }));
}

ipcMain.handle('projector:list-displays', () => listDisplays());

function parseFeatures(features) {
  const out = {};
  for (const part of String(features || '').split(',')) {
    const [rawKey, rawValue] = part.split('=');
    if (!rawKey || rawValue === undefined) continue;
    const key = rawKey.trim().toLowerCase();
    const value = Number(rawValue.trim());
    if (Number.isFinite(value)) out[key] = value;
  }
  return out;
}

function createMainWindow() {
  const primary = screen.getPrimaryDisplay();
  mainWindow = new BrowserWindow({
    x: primary.bounds.x,
    y: primary.bounds.y,
    width: primary.workAreaSize.width,
    height: primary.workAreaSize.height,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0d0f13',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.maximize();
  mainWindow.loadFile(path.join(__dirname, 'app', 'index.html'));
  mainWindow.once('ready-to-show', () => mainWindow.show());

  mainWindow.webContents.setWindowOpenHandler(({ url, features }) => {
    // As janelas auxiliares são criadas sem moldura e em tela cheia no
    // monitor indicado pelo próprio HTML (left/top/width/height).
    const f = parseFeatures(features);
    const x = Number.isFinite(f.left) ? f.left : (Number.isFinite(f.screenx) ? f.screenx : primary.bounds.x);
    const y = Number.isFinite(f.top) ? f.top : (Number.isFinite(f.screeny) ? f.screeny : primary.bounds.y);
    const width = Math.max(480, Math.round(f.width || primary.workAreaSize.width));
    const height = Math.max(300, Math.round(f.height || primary.workAreaSize.height));
    const targetDisplay = screen.getDisplayNearestPoint({ x: x + 5, y: y + 5 });

    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        x: targetDisplay.bounds.x,
        y: targetDisplay.bounds.y,
        width: targetDisplay.bounds.width,
        height: targetDisplay.bounds.height,
        frame: false,
        fullscreen: true,
        autoHideMenuBar: true,
        backgroundColor: '#000000',
        show: true,
        webPreferences: {
          preload: preloadPath,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: false
        }
      }
    };
  });

  mainWindow.on('closed', () => { mainWindow = null; });
}

app.whenReady().then(() => {
  app.setAppUserModelId('br.projetordeletras.app');
  createMainWindow();

  screen.on('display-added', () => mainWindow?.webContents.send('projector:displays-changed'));
  screen.on('display-removed', () => mainWindow?.webContents.send('projector:displays-changed'));
  screen.on('display-metrics-changed', () => mainWindow?.webContents.send('projector:displays-changed'));

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
