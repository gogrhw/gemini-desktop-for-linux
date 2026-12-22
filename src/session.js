'use strict';

const { session } = require('electron');
const {
  GEMINI_URL,
  CHROME_VERSION,
  CHROME_MAJOR,
  CHROME_UA,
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

function setupSession() {
  const ses = session.defaultSession;
  ses.setUserAgent(CHROME_UA);

  ses.webRequest.onBeforeSendHeaders((details, callback) => {
    const headers = { ...details.requestHeaders };
    for (const key of Object.keys(headers)) {
      const lower = key.toLowerCase();
      if (lower === 'user-agent') {
        headers[key] = CHROME_UA;
      } else if (lower === 'sec-ch-ua') {
        headers[key] = `"Google Chrome";v="${CHROME_MAJOR}", "Chromium";v="${CHROME_MAJOR}", "Not_A Brand";v="24"`;
      } else if (lower === 'sec-ch-ua-full-version-list') {
        headers[key] = `"Google Chrome";v="${CHROME_VERSION}", "Chromium";v="${CHROME_VERSION}", "Not_A Brand";v="24.0.0.0"`;
      }
    }
    callback({ requestHeaders: headers });
  });

  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const origin = details?.requestingUrl || webContents.getURL();
    callback(ALLOWED_PERMISSIONS.has(permission) && isTrustedGoogleOrigin(origin));
  });

  ses.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    const origin = requestingOrigin || webContents?.getURL?.() || '';
    return ALLOWED_PERMISSIONS.has(permission) && isTrustedGoogleOrigin(origin);
  });
}

async function clearCacheAndReload(getMainWindow, showMainWindow) {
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
      void win.webContents.loadURL(GEMINI_URL);
    }
  }
}

module.exports = { setupSession, clearCacheAndReload };
