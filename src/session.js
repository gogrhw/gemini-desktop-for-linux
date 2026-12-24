'use strict';

const { session } = require('electron');
const {
  GEMINI_URL,
  isGeminiUrl,
  isTrustedGoogleOrigin,
} = require('./config');

const ALLOWED_PERMISSIONS = new Set([
  'clipboard-read',
  'clipboard-sanitized-write',
  'fullscreen',
  'media',
  'microphone',
  'notifications',
  'pointerLock',
  'openExternal',
]);

function setupSession(userAgent = '') {
  const ses = session.defaultSession;
  if (userAgent) {
    ses.setUserAgent(userAgent);
  }

  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const origin = details?.requestingUrl || webContents.getURL();
    callback(ALLOWED_PERMISSIONS.has(permission) && isTrustedGoogleOrigin(origin));
  });

  ses.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    const origin = requestingOrigin || webContents?.getURL?.() || '';
    return ALLOWED_PERMISSIONS.has(permission) && isTrustedGoogleOrigin(origin);
  });
}

async function clearCacheAndReload(getMainWindow, showMainWindow, getHomeUrl = () => GEMINI_URL) {
  const existing = getMainWindow();
  const hadWindow = Boolean(existing && !existing.isDestroyed());
  showMainWindow();

  try {
    await session.defaultSession.clearCache();
    await session.defaultSession.clearCodeCaches({});
    await session.defaultSession.clearStorageData({
      storages: ['serviceworkers', 'cachestorage'],
    });
  } catch (err) {
    console.error('[Gemini] Failed to clear cache:', err);
  }

  const win = getMainWindow();
  if (hadWindow && win && !win.isDestroyed() && !win.webContents.isDestroyed()) {
    if (isGeminiUrl(win.webContents.getURL())) {
      win.webContents.reloadIgnoringCache();
    } else {
      void win.webContents.loadURL(getHomeUrl());
    }
  }
}

module.exports = { setupSession, clearCacheAndReload };
