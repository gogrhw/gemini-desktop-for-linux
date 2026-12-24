'use strict';

const fs = require('fs');
const path = require('path');

const GEMINI_URL = 'https://gemini.google.com/app';
const DESKTOP_LAYOUT_WIDTH = 960;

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

function buildCleanUserAgent(fallbackUa, appName = '') {
  let ua = String(fallbackUa || '');
  if (appName) {
    const escaped = appName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    ua = ua.replace(new RegExp(`\\s+${escaped}\\/[^\\s]+`, 'gi'), '');
  }
  return ua
    .replace(/\s+gemini-desktop-for-linux\/[^\s]+/gi, '')
    .replace(/\s+Electron\/[^\s]+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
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

function extractAccountIndex(urlStr) {
  if (!isGeminiUrl(urlStr)) return null;
  const u = new URL(urlStr);
  const pathMatch = u.pathname.match(/^\/u\/(\d+)(?:\/|$)/);
  let n = 0;
  if (pathMatch) {
    n = Number.parseInt(pathMatch[1], 10);
  } else {
    const authuser = u.searchParams.get('authuser');
    if (authuser && /^\d+$/.test(authuser)) {
      n = Number.parseInt(authuser, 10);
    }
  }
  return Number.isSafeInteger(n) && n >= 0 ? n : 0;
}

function getGeminiHomeUrl(accountIndex = 0) {
  if (Number.isSafeInteger(accountIndex) && accountIndex > 0) {
    return `https://gemini.google.com/u/${accountIndex}/app`;
  }
  return GEMINI_URL;
}

function loadLastAccountIndex(userDataDir) {
  try {
    const raw = fs.readFileSync(path.join(userDataDir, 'account-state.json'), 'utf-8');
    const parsed = JSON.parse(raw);
    return Number.isSafeInteger(parsed?.accountIndex) && parsed.accountIndex >= 0
      ? parsed.accountIndex
      : 0;
  } catch {
    return 0;
  }
}

function saveLastAccountIndex(userDataDir, accountIndex) {
  if (!Number.isSafeInteger(accountIndex) || accountIndex < 0) return;
  try {
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.writeFileSync(
      path.join(userDataDir, 'account-state.json'),
      JSON.stringify({ accountIndex }, null, 2),
      'utf-8'
    );
  } catch (err) {
    console.error('[Gemini] Failed to save account state:', err);
  }
}

module.exports = {
  GEMINI_URL,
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
  isTrustedGoogleOrigin,
  extractAccountIndex,
  getGeminiHomeUrl,
  loadLastAccountIndex,
  saveLastAccountIndex,
};
