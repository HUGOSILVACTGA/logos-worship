const { contextBridge, ipcRenderer } = require('electron');
const fs = require('fs').promises;
const path = require('path');

contextBridge.exposeInMainWorld('logosBible', {
  load: async () => {
    const raw = await fs.readFile(path.join(__dirname, 'acf.json'), 'utf8');
    return JSON.parse(raw.replace(/^\\uFEFF/, ''));
  }
});

async function getScreenDetails() {
  const screens = await ipcRenderer.invoke('projector:list-displays');
  return {
    screens: screens.map((s) => ({
      id: s.id,
      label: s.label,
      width: s.width,
      height: s.height,
      availWidth: s.availWidth,
      availHeight: s.availHeight,
      availLeft: s.availLeft,
      availTop: s.availTop,
      left: s.left,
      top: s.top,
      isPrimary: s.isPrimary,
      isInternal: false,
      devicePixelRatio: s.scaleFactor
    })),
    currentScreen: screens.find((s) => s.isPrimary) || screens[0] || null,
    addEventListener: (eventName, callback) => {
      if (eventName === 'screenschange' && typeof callback === 'function') {
        ipcRenderer.on('projector:displays-changed', async () => {
          callback({ screens: (await ipcRenderer.invoke('projector:list-displays')) });
        });
      }
    }
  };
}

window.addEventListener('DOMContentLoaded', () => {
  // Compatibilidade com a API usada pelo HTML original para detectar monitores.
  if (typeof window.getScreenDetails !== 'function') {
    Object.defineProperty(window, 'getScreenDetails', {
      configurable: true,
      value: getScreenDetails
    });
  }
});
