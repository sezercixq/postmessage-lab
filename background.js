// Per-tab in-memory event log. Not persisted: this is a live-session tool, not a history log.
const MAX_EVENTS_PER_TAB = 400;
/** @type {Map<number, Array<object>>} */
const byTab = new Map();
let nextId = 1;

function pushEvent(tabId, frame, payload) {
  const list = byTab.get(tabId) ?? [];
  list.push({ id: nextId++, frame, ...payload });
  if (list.length > MAX_EVENTS_PER_TAB) list.splice(0, list.length - MAX_EVENTS_PER_TAB);
  byTab.set(tabId, list);
  const weakCount = list.filter((e) => e.kind === 'listener' && e.risk !== 'checked').length;
  chrome.action.setBadgeText({ tabId, text: weakCount ? String(weakCount) : '' }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ tabId, color: '#dc2626' }).catch(() => {});
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'pml:event' && sender.tab?.id !== undefined) {
    pushEvent(sender.tab.id, { ...msg.frame, frameId: sender.frameId }, msg.payload);
    return;
  }
  if (msg.type === 'pml:getEvents') {
    sendResponse({ events: byTab.get(msg.tabId) ?? [] });
    return true;
  }
  if (msg.type === 'pml:clear') {
    byTab.delete(msg.tabId);
    chrome.action.setBadgeText({ tabId: msg.tabId, text: '' }).catch(() => {});
    sendResponse({ ok: true });
    return true;
  }
  if (msg.type === 'pml:send') {
    chrome.tabs
      .sendMessage(msg.tabId, { type: 'pml:send', data: msg.data, targetOrigin: msg.targetOrigin }, { frameId: msg.frameId })
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }
});

// A reload/navigation means a fresh page: start that tab's log over so it never mixes sessions.
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'loading') byTab.delete(tabId);
});

chrome.tabs.onRemoved.addListener((tabId) => byTab.delete(tabId));
