// Isolated world: relays what hook.js (page world) captured to the background service worker,
// independently captures incoming `message` events (events are delivered to every world on this
// window, so this works even if hook.js didn't run), and performs replay/custom sends on request.
(() => {
  const frameInfo = { url: location.href, isTop: window.top === window };

  const send = (payload) => {
    chrome.runtime.sendMessage({ type: 'pml:event', frame: frameInfo, payload }).catch(() => {});
  };

  window.addEventListener('__pml_event', (e) => send(e.detail));

  window.addEventListener('message', (e) => {
    let dataPreview;
    try {
      dataPreview = typeof e.data === 'string' ? e.data : JSON.stringify(e.data);
    } catch {
      dataPreview = String(e.data);
    }
    send({
      kind: 'incoming',
      origin: e.origin,
      dataPreview: dataPreview.length > 500 ? `${dataPreview.slice(0, 500)}…` : dataPreview,
      sourceRelation: e.source === window ? 'self' : e.source === window.parent ? 'parent' : 'other',
      at: Date.now(),
    });
  });

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    // Background addresses this exact frame via {frameId}, so any 'pml:send' that reaches this
    // content script instance is meant for it.
    if (msg.type !== 'pml:send') return;
    try {
      let data = msg.data;
      try {
        data = JSON.parse(msg.data);
      } catch {
        // Not JSON — send as a raw string, which is the most common postMessage payload anyway.
      }
      window.postMessage(data, msg.targetOrigin || '*');
      sendResponse({ ok: true });
    } catch (err) {
      sendResponse({ ok: false, error: String(err) });
    }
    return true;
  });
})();
