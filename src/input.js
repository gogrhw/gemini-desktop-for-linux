'use strict';

const { Menu, clipboard, shell } = require('electron');
const { isSafeHttpUrl } = require('./config');

function roleItem(role, macAccelerator, macShortcuts) {
  return macShortcuts ? { role, accelerator: macAccelerator } : { role };
}

function attachContextMenu(wc, { macShortcuts }) {
  wc.on('context-menu', (_event, params) => {
    const template = [];

    if (params.linkURL && isSafeHttpUrl(params.linkURL)) {
      template.push(
        { label: 'Open Link in Browser', click: () => shell.openExternal(params.linkURL) },
        { label: 'Copy Link Address', click: () => clipboard.writeText(params.linkURL) },
        { type: 'separator' }
      );
    }

    if (params.mediaType === 'image' && params.srcURL) {
      template.push(
        { label: 'Copy Image', click: () => wc.copyImageAt(params.x, params.y) },
        { label: 'Save Image As...', click: () => wc.downloadURL(params.srcURL) },
        { type: 'separator' }
      );
    }

    if (params.isEditable) {
      template.push(
        roleItem('undo', 'Super+Z', macShortcuts),
        roleItem('redo', 'Super+Shift+Z', macShortcuts),
        { type: 'separator' },
        roleItem('cut', 'Super+X', macShortcuts),
        roleItem('copy', 'Super+C', macShortcuts),
        roleItem('paste', 'Super+V', macShortcuts),
        roleItem('selectAll', 'Super+A', macShortcuts)
      );
    } else if (params.selectionText && params.selectionText.trim().length > 0) {
      template.push(
        roleItem('copy', 'Super+C', macShortcuts),
        roleItem('selectAll', 'Super+A', macShortcuts)
      );
    }

    if (template.length > 0) {
      Menu.buildFromTemplate(template).popup();
    }
  });
}

function isBlockedBrowserShortcut(input) {
  const mod = input.control || input.meta;
  const key = input.key.toLowerCase();

  return (
    (mod && !input.alt && key === 'r') ||
    input.key === 'F5' ||
    input.key === 'F6' ||
    input.key === 'F7' ||
    input.key === 'BrowserRefresh' ||
    (mod && !input.alt && (key === '=' || key === '+' || key === '-' || key === '_' || key === '0')) ||
    (input.alt && !mod && !input.shift && (input.key === 'ArrowLeft' || input.key === 'ArrowRight')) ||
    input.key === 'BrowserBack' ||
    input.key === 'BrowserForward' ||
    (mod && !input.alt && !input.shift && (key === 'p' || key === 's'))
  );
}

function attachShortcuts(win, { applyWindowZoom, onQuit }) {
  const wc = win.webContents;

  wc.on('zoom-changed', () => applyWindowZoom(win));
  win.on('app-command', (event, cmd) => {
    if (cmd === 'browser-backward' || cmd === 'browser-forward' || cmd === 'browser-refresh') {
      event.preventDefault();
    }
  });

  wc.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const mod = input.control || input.meta;
    const key = input.key.toLowerCase();

    if (mod && !input.alt && !input.shift && key === 'q') {
      event.preventDefault();
      onQuit();
      return;
    }
    if (mod && !input.alt && !input.shift && key === 'w') {
      event.preventDefault();
      win.close();
      return;
    }
    if ((mod && input.shift && key === 'i') || input.key === 'F12') {
      event.preventDefault();
      wc.toggleDevTools();
      return;
    }
    if (isBlockedBrowserShortcut(input)) {
      event.preventDefault();
    }
  });
}

module.exports = { attachContextMenu, attachShortcuts };
