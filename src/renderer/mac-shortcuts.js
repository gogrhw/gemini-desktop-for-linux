(() => {
  if (window.__geminiMacShortcutLabels) return;
  window.__geminiMacShortcutLabels = true;

  const MOD_MAP = { Ctrl: '⌘', Shift: '⇧', Alt: '⌥' };
  const MOD_ORDER = { '⌥': 1, '⇧': 2, '⌘': 3 };
  const OVERLAY_SELECTOR =
    '.cdk-overlay-container, keyboard-shortcuts-settings-menu-item, .shortcut-hint, [role="tooltip"], [role="menu"], [role="dialog"]';
  const CHAT_CONTENT_SELECTOR =
    'message-content, user-query, model-response, .markdown, pre, code, textarea, input, [contenteditable="true"]';

  const COMBO_EXACT_RE = /^(?:(?:Ctrl|Shift|Alt)\+)+(?:Esc|Enter|[A-Za-z0-9/\\.,])$/;
  const COMBO_INLINE_RE = /\b(?:(?:Ctrl|Shift|Alt)\+)+(?:Esc|Enter|[A-Za-z0-9])\b|\b(?:(?:Ctrl|Shift|Alt)\+)+[/\\.,]/g;

  function formatCombo(str) {
    const trimmed = str.trim();
    if (trimmed === '^⇧D') return '⇧⌘D';
    if (!COMBO_EXACT_RE.test(trimmed)) return null;
    const parts = trimmed.split('+').map((p) => MOD_MAP[p] || p);
    const mods = parts.slice(0, -1).sort((a, b) => (MOD_ORDER[a] || 9) - (MOD_ORDER[b] || 9));
    return mods.join('') + parts[parts.length - 1];
  }

  function replaceInlineCombos(text) {
    if (!text || (!text.includes('Ctrl+') && !text.includes('Shift+') && !text.includes('Alt+') && !text.includes('^⇧D'))) {
      return text;
    }
    return text
      .replace(/\^⇧D/g, '⇧⌘D')
      .replace(COMBO_INLINE_RE, (m) => formatCombo(m) || m);
  }

  function isInsideChatContent(node) {
    const el = node.nodeType === 1 ? node : node.parentElement;
    return Boolean(el && el.closest && el.closest(CHAT_CONTENT_SELECTOR));
  }

  function patchShortcutKeysGroup(dd) {
    const kbds = Array.from(dd.querySelectorAll('kbd'));
    if (kbds.length === 0) return;
    const raw = kbds.map((k) => k.textContent.trim());
    if (!raw.some((t) => t in MOD_MAP)) return;

    const mapped = raw.map((t) => MOD_MAP[t] || t);
    const mods = mapped.slice(0, -1);
    const ordered = mods.every((m) => m in MOD_ORDER)
      ? [...mods].sort((a, b) => MOD_ORDER[a] - MOD_ORDER[b]).concat(mapped[mapped.length - 1])
      : mapped;

    kbds.forEach((k, i) => {
      const next = ` ${ordered[i]} `;
      if (k.textContent !== next) k.textContent = next;
    });
  }

  function patchNode(root) {
    if (!root || (root.nodeType !== 1 && root.nodeType !== 3)) return;
    if (isInsideChatContent(root)) return;

    if (root.nodeType === 3) {
      const parent = root.parentElement;
      if (!parent || !parent.closest) return;
      const keysGroup = parent.closest('.shortcut-keys');
      if (keysGroup) {
        patchShortcutKeysGroup(keysGroup);
        return;
      }
      if (parent.closest(OVERLAY_SELECTOR)) {
        const next = replaceInlineCombos(root.nodeValue);
        if (next !== root.nodeValue) root.nodeValue = next;
      }
      return;
    }

    if (root.matches && root.matches('.shortcut-keys')) {
      patchShortcutKeysGroup(root);
    }
    if (root.querySelectorAll) {
      root.querySelectorAll('.shortcut-keys').forEach(patchShortcutKeysGroup);
    }

    const targets = [];
    if (root.closest && root.closest(OVERLAY_SELECTOR)) {
      targets.push(root);
    } else if (root.querySelectorAll) {
      root.querySelectorAll(OVERLAY_SELECTOR).forEach((el) => targets.push(el));
    }

    for (const el of targets) {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (isInsideChatContent(node)) continue;
        if (node.parentElement && node.parentElement.closest && node.parentElement.closest('.shortcut-keys')) continue;
        const next = replaceInlineCombos(node.nodeValue);
        if (next !== node.nodeValue) node.nodeValue = next;
      }
    }
  }

  const pending = new Set();
  let scheduled = false;

  function flush() {
    scheduled = false;
    const nodes = Array.from(pending);
    pending.clear();
    for (const node of nodes) patchNode(node);
  }

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'characterData') {
        pending.add(m.target);
      } else {
        for (const node of m.addedNodes) pending.add(node);
      }
    }
    if (!scheduled && pending.size > 0) {
      scheduled = true;
      queueMicrotask(flush);
    }
  });

  if (document.body) {
    patchNode(document.body);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
})();
