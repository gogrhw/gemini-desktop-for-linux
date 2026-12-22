'use strict';

const fs = require('fs');
const path = require('path');
const { screen } = require('electron');

const DEFAULT_STATE = { width: 1200, height: 820, isMaximized: false };
const MIN_WIDTH = 480;
const MIN_HEIGHT = 400;
const VISIBLE_MARGIN = 64;

function createWindowStateManager(getStateFile) {
  let saveTimer = null;

  function load() {
    try {
      const parsed = JSON.parse(fs.readFileSync(getStateFile(), 'utf-8'));
      const width = Number.isFinite(parsed.width) && parsed.width >= MIN_WIDTH
        ? Math.round(parsed.width)
        : DEFAULT_STATE.width;
      const height = Number.isFinite(parsed.height) && parsed.height >= MIN_HEIGHT
        ? Math.round(parsed.height)
        : DEFAULT_STATE.height;
      const state = { width, height, isMaximized: Boolean(parsed.isMaximized) };

      if (Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
        const onScreen = screen.getAllDisplays().some(({ workArea: wa }) => (
          parsed.x + width > wa.x + VISIBLE_MARGIN &&
          parsed.x < wa.x + wa.width - VISIBLE_MARGIN &&
          parsed.y + height > wa.y + VISIBLE_MARGIN &&
          parsed.y < wa.y + wa.height - VISIBLE_MARGIN
        ));
        if (onScreen) {
          state.x = Math.round(parsed.x);
          state.y = Math.round(parsed.y);
        }
      }
      return state;
    } catch {
      return { ...DEFAULT_STATE };
    }
  }

  function save(win) {
    if (!win || win.isDestroyed() || !win.isVisible() || win.isMinimized()) return;
    try {
      const prev = load();
      const isMaximized = win.isMaximized();
      const next = { ...prev, isMaximized };
      if (!isMaximized && !win.isFullScreen()) {
        const bounds = win.getBounds();
        if (bounds.width >= MIN_WIDTH && bounds.height >= MIN_HEIGHT) {
          next.x = bounds.x;
          next.y = bounds.y;
          next.width = bounds.width;
          next.height = bounds.height;
        }
      }
      const stateFile = getStateFile();
      fs.mkdirSync(path.dirname(stateFile), { recursive: true });
      fs.writeFileSync(stateFile, JSON.stringify(next, null, 2), 'utf-8');
    } catch (err) {
      console.error('[Gemini] Failed to save window state:', err);
    }
  }

  function scheduleSave(win) {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      save(win);
    }, 300);
  }

  return { load, save, scheduleSave };
}

module.exports = { createWindowStateManager };
