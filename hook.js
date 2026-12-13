// Runs in the page's own world, before page scripts, so it sees the real postMessage calls and
// listener registrations the page makes — not just what our own isolated-world script could see.
(() => {
  const preview = (value) => {
    try {
      const s = typeof value === 'string' ? value : JSON.stringify(value);
      return s.length > 500 ? `${s.slice(0, 500)}…` : s;
    } catch {
      return String(value).slice(0, 500);
    }
  };

  const stack = () => {
    const lines = new Error().stack?.split('\n').slice(2, 6) ?? [];
    return lines.map((l) => l.trim().slice(0, 160));
  };

  /** Heuristic read of a listener's source: does it check event.origin, and how strictly? */
  const classifyListener = (source) => {
    if (!/\.origin\b/.test(source)) return { risk: 'no-check', note: 'No event.origin check found.' };
    if (/\.origin\s*(?:===|==)\s*['"]\*['"]/.test(source))
      return { risk: 'no-check', note: "Accepts event.origin === '*' (any origin)." };
    if (/\.origin\.(?:includes|indexOf)\s*\(/.test(source))
      return { risk: 'weak', note: 'Matches origin with includes()/indexOf() — bypassable substring check.' };
    if (/\.origin\.endsWith\s*\(/.test(source))
      return { risk: 'weak', note: "Matches origin with endsWith() — check it anchors on a '.' boundary." };
    return { risk: 'checked', note: 'Appears to check event.origin.' };
  };

  const emit = (detail) => window.dispatchEvent(new CustomEvent('__pml_event', { detail }));

  // 1. Capture the page's own outgoing postMessage calls.
  const nativePostMessage = window.postMessage.bind(window);
  window.postMessage = function (data, targetOriginOrOptions, transfer) {
    const targetOrigin =
      typeof targetOriginOrOptions === 'string' ? targetOriginOrOptions : (targetOriginOrOptions?.targetOrigin ?? '*');
    emit({
      kind: 'outgoing',
      targetOrigin,
      dataPreview: preview(data),
      wildcard: targetOrigin === '*',
      stack: stack(),
      at: Date.now(),
    });
    return transfer !== undefined
      ? nativePostMessage(data, targetOriginOrOptions, transfer)
      : nativePostMessage(data, targetOriginOrOptions);
  };

  // 2. Capture every `message` listener the page registers, with a weak-origin-check heuristic.
  const nativeAdd = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, listener, options) {
    if (type === 'message' && (this === window || this === self) && typeof listener === 'function') {
      const source = Function.prototype.toString.call(listener);
      const { risk, note } = classifyListener(source);
      emit({
        kind: 'listener',
        risk,
        note,
        sourcePreview: preview(source),
        stack: stack(),
        at: Date.now(),
      });
    }
    return nativeAdd.call(this, type, listener, options);
  };
})();
