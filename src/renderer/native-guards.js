(() => {
  if (!window.__geminiNativeGuards) {
    window.__geminiNativeGuards = true;

    const blockSideButtons = (e) => {
      if (e.button === 3 || e.button === 4) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('mousedown', blockSideButtons, true);
    window.addEventListener('mouseup', blockSideButtons, true);
    window.addEventListener('auxclick', blockSideButtons, true);

    window.addEventListener(
      'wheel',
      (e) => {
        if (e.ctrlKey || e.metaKey) e.preventDefault();
      },
      { passive: false, capture: true }
    );
  }

  const host = window.location && window.location.hostname;
  if ((host === 'gemini.google.com' || host === 'bard.google.com') && !window.__geminiFocusGuards) {
    window.__geminiFocusGuards = true;

    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Tab' && !e.ctrlKey && !e.altKey && !e.metaKey) {
          const el = document.activeElement;
          const inCodeEditor = el && el.closest && el.closest('.monaco-editor, .cm-editor, .CodeMirror');
          if (!inCodeEditor) e.preventDefault();
        }
      },
      true
    );

    window.addEventListener('focus', () => {
      const el = document.activeElement;
      if (!el || el === document.body || el === document.documentElement) return;
      const isEditable =
        el.tagName === 'INPUT' ||
        el.tagName === 'TEXTAREA' ||
        el.tagName === 'SELECT' ||
        el.isContentEditable;
      if (!isEditable && typeof el.blur === 'function') {
        el.blur();
      }
    });
  }
})();
