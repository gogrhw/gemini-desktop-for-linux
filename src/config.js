'use strict';

const fs = require('fs');
const path = require('path');

const GEMINI_URL = 'https://gemini.google.com/app';
const DESKTOP_LAYOUT_WIDTH = 960;

const CHROME_VERSION = process.versions.chrome || '156.0.0.0';
const CHROME_MAJOR = CHROME_VERSION.split('.')[0] || '156';
const CHROME_UA = `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_MAJOR}.0.0.0 Safari/537.36`;

const ASSETS_DIR = fs.existsSync(path.join(__dirname, '..', 'assets'))
  ? path.join(__dirname, '..', 'assets')
  : __dirname;
const ICON_PATH = path.join(ASSETS_DIR, 'icon.png');
const TRAY_ICON_PATH = path.join(ASSETS_DIR, 'tray-icon.png');
const RENDERER_DIR = path.join(__dirname, 'renderer');

const GOOGLE_AUTH_HOSTS = new Set([
  'accounts.google.com',
  'accounts.youtube.com',
  'myaccount.google.com',
  'gds.google.com',
  'consent.google.com',
  'ogs.google.com',
  'workspace.google.com',
  'families.google.com',
  'one.google.com',
]);

function loadUserConfig(userDataDir) {
  try {
    const raw = fs.readFileSync(path.join(userDataDir, 'config.json'), 'utf-8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function isMacShortcutsEnabled(userConfig = {}) {
  if (process.env.GEMINI_MAC_SHORTCUTS === '1') return true;
  if (process.env.GEMINI_MAC_SHORTCUTS === '0') return false;
  return Boolean(userConfig.macShortcuts);
}

function isQuicDisabled() {
  return process.env.GEMINI_ENABLE_QUIC !== '1';
}

function isSafeHttpUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function isGeminiUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    return u.protocol === 'https:' && (
      u.hostname === 'gemini.google.com' ||
      u.hostname === 'bard.google.com'
    );
  } catch {
    return false;
  }
}

function isGoogleAuthUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return GOOGLE_AUTH_HOSTS.has(host) || (host === 'www.google.com' && u.pathname.startsWith('/accounts/'));
  } catch {
    return false;
  }
}

function isTrustedGoogleOrigin(urlStr) {
  try {
    const u = new URL(urlStr);
    return u.protocol === 'https:' && (
      u.hostname === 'google.com' ||
      u.hostname.endsWith('.google.com')
    );
  } catch {
    return false;
  }
}

module.exports = {
  GEMINI_URL,
  DESKTOP_LAYOUT_WIDTH,
  CHROME_VERSION,
  CHROME_MAJOR,
  CHROME_UA,
  ICON_PATH,
  TRAY_ICON_PATH,
  RENDERER_DIR,
  loadUserConfig,
  isMacShortcutsEnabled,
  isQuicDisabled,
  isSafeHttpUrl,
  isGeminiUrl,
  isGoogleAuthUrl,
  isTrustedGoogleOrigin,
};
