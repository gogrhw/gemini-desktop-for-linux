'use strict';

const fs = require('fs');
const path = require('path');
const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  nativeImage,
  nativeTheme,
  shell,
} = require('electron');

const {
  DESKTOP_LAYOUT_WIDTH,
  ICON_PATH,
  TRAY_ICON_PATH,
  RENDERER_DIR,
  loadUserConfig,
  isMacShortcutsEnabled,
  isQuicDisabled,
  buildCleanUserAgent,
  isSafeHttpUrl,
  isGeminiUrl,
  isGoogleAuthUrl,
  extractAccountIndex,
  getGeminiHomeUrl,
  loadLastAccountIndex,
  saveLastAccountIndex,
} = require('./config');
const { createWindowStateManager } = require('./window-state');
const { setupSession, clearCacheAndReload } = require('./session');
const { attachContextMenu, attachShortcuts } = require('./input');

// Ensure consistent desktop/app identity for GNOME Shell, Wayland & tray-apps-in-dock
app.setName('Gemini');
app.setPath('userData', path.join(app.getPath('appData'), 'Gemini'));
if (typeof app.setDesktopName === 'function') {
  app.setDesktopName('gemini.desktop');
}

const CLEAN_UA = buildCleanUserAgent(app.userAgentFallback, app.getName());
if (CLEAN_UA) {
  app.userAgentFallback = CLEAN_UA;
}

if (isQuicDisabled()) {
  app.commandLine.appendSwitch('disable-quic');
}
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

const userDataDir = app.getPath('userData');
const userConfig = loadUserConfig(userDataDir);
const macShortcuts = isMacShortcutsEnabled(userConfig);
const windowState = createWindowStateManager(() => path.join(userDataDir, 'window-state.json'));
let lastAccountIndex = loadLastAccountIndex(userDataDir);

const GEMINI_CSS = fs.readFileSync(path.join(RENDERER_DIR, 'gemini.css'), 'utf-8');
const NATIVE_GUARDS_JS = fs.readFileSync(path.join(RENDERER_DIR, 'native-guards.js'), 'utf-8');
const MAC_SHORTCUTS_JS = macShortcuts
  ? fs.readFileSync(path.join(RENDERER_DIR, 'mac-shortcuts.js'), 'utf-8')
  : null;

let mainWindow = null;
let tray = null;
let isQuitting = false;

function quitApp() {
  isQuitting = true;
  app.quit();
}

function getCurrentHomeUrl() {
  let index = lastAccountIndex;
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    const liveIndex = extractAccountIndex(mainWindow.webContents.getURL());
    if (liveIndex !== null) index = liveIndex;
  }
  return getGeminiHomeUrl(index);
}

function rememberAccountFromUrl(url) {
  const index = extractAccountIndex(url);
  if (index === null || index === lastAccountIndex) return;
  lastAccountIndex = index;
  saveLastAccountIndex(userDataDir, index);
}

function applyWindowZoom(win) {
  const wc = win.webContents;
  if (wc.isDestroyed()) return;
  const factor = isGeminiUrl(wc.getURL())
    ? Math.min(1, win.getContentSize()[0] / DESKTOP_LAYOUT_WIDTH)
    : 1;
  if (factor > 0 && Math.abs(wc.getZoomFactor() - factor) > 0.000001) {
    wc.setZoomFactor(factor);
  }
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  if (typeof mainWindow.moveTop === 'function') mainWindow.moveTop();
  mainWindow.focus();
  app.focus({ steal: true });
  if (!mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.focus();
  }
}

function hideMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  windowState.save(mainWindow);
  if (mainWindow.isFullScreen()) {
    mainWindow.once('leave-full-screen', () => {
      if (mainWindow && !mainWindow.isDestroyed() && !isQuitting) {
        mainWindow.hide();
      }
    });
    mainWindow.setFullScreen(false);
  } else {
    mainWindow.hide();
  }
}

function toggleMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
    return;
  }
  if (mainWindow.isVisible() && mainWindow.isFocused()) {
    hideMainWindow();
  } else {
    showMainWindow();
  }
}

function createMainWindow(startUrl = getCurrentHomeUrl()) {
  const state = windowState.load();
  const icon = nativeImage.createFromPath(ICON_PATH);

  mainWindow = new BrowserWindow({
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
    minWidth: 480,
    minHeight: 400,
    title: 'Gemini',
    icon,
    autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#131314' : '#ffffff',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
      backgroundThrottling: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);
  if (state.isMaximized) mainWindow.maximize();

  const wc = mainWindow.webContents;

  wc.on('did-navigate', (_event, url) => {
    rememberAccountFromUrl(url);
    applyWindowZoom(mainWindow);
    void wc.setVisualZoomLevelLimits(1, 1);
  });

  wc.on('did-navigate-in-page', (_event, url) => {
    rememberAccountFromUrl(url);
  });

  wc.on('dom-ready', () => {
    applyWindowZoom(mainWindow);
    void wc.setVisualZoomLevelLimits(1, 1);
    wc.executeJavaScript(NATIVE_GUARDS_JS).catch((err) => {
      console.error('[Gemini] Failed to install native guards:', err);
    });

    if (isGeminiUrl(wc.getURL())) {
      wc.insertCSS(GEMINI_CSS).catch((err) => {
        console.error('[Gemini] Failed to apply desktop styles:', err);
      });
      if (MAC_SHORTCUTS_JS) {
        wc.executeJavaScript(MAC_SHORTCUTS_JS).catch((err) => {
          console.error('[Gemini] Failed to install mac shortcut label patch:', err);
        });
      }
    }
  });

  wc.setWindowOpenHandler(({ url }) => {
    if (!url || url === 'about:blank' || isGoogleAuthUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          parent: mainWindow,
          width: 540,
          height: 680,
          autoHideMenuBar: true,
          icon,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    }
    if (isGeminiUrl(url)) {
      void wc.loadURL(url);
      return { action: 'deny' };
    }
    if (isSafeHttpUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  wc.on('will-navigate', (event, url) => {
    if (isGeminiUrl(url) || isGoogleAuthUrl(url)) return;
    if (isSafeHttpUrl(url)) {
      event.preventDefault();
      void shell.openExternal(url);
    }
  });

  attachContextMenu(wc, { macShortcuts });
  attachShortcuts(mainWindow, { applyWindowZoom, onQuit: quitApp });

  const onResizeOrState = () => {
    applyWindowZoom(mainWindow);
    windowState.scheduleSave(mainWindow);
  };
  mainWindow.on('resize', onResizeOrState);
  mainWindow.on('maximize', onResizeOrState);
  mainWindow.on('unmaximize', onResizeOrState);
  mainWindow.on('move', () => windowState.scheduleSave(mainWindow));

  mainWindow.on('close', (event) => {
    if (isQuitting) {
      windowState.save(mainWindow);
      return;
    }
    event.preventDefault();
    hideMainWindow();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  void wc.loadURL(startUrl);
}

function createTray() {
  tray = new Tray(nativeImage.createFromPath(TRAY_ICON_PATH));
  tray.setToolTip('Gemini');

  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Show Gemini', click: showMainWindow },
    { label: 'Hide to Menu', click: hideMainWindow },
    { type: 'separator' },
    {
      label: 'New Chat',
      click: () => {
        showMainWindow();
        if (mainWindow && !mainWindow.isDestroyed()) {
          void mainWindow.webContents.loadURL(getCurrentHomeUrl());
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Clear Cache && Reload',
      click: () => {
        void clearCacheAndReload(() => mainWindow, showMainWindow, getCurrentHomeUrl);
      },
    },
    { label: 'Quit Gemini', click: quitApp },
  ]));

  tray.on('click', toggleMainWindow);
}

app.on('second-instance', (_event, commandLine) => {
  showMainWindow();
  const targetUrl = commandLine.find((arg) => isGeminiUrl(arg));
  if (targetUrl && mainWindow && !mainWindow.isDestroyed()) {
    void mainWindow.webContents.loadURL(targetUrl);
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  windowState.save(mainWindow);
});

app.on('window-all-closed', () => {
  if (isQuitting) app.quit();
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  setupSession(CLEAN_UA);
  createTray();
  const startUrl = process.argv.find((arg) => isGeminiUrl(arg)) || getCurrentHomeUrl();
  createMainWindow(startUrl);
});
