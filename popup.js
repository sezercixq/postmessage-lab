const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

async function activeTab() {
  // Real usage: the toolbar popup isn't itself a tab, so this returns the page behind it.
  // Testing-only override (opening popup.html as a plain tab, as Playwright must) needs it named.
  const override = new URLSearchParams(location.search).get('tabId');
  if (override) return { id: Number(override) };
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function frameLabel(frame) {
  try {
    const u = new URL(frame.url);
    return `${frame.isTop ? '' : 'iframe · '}${u.origin}${u.pathname}`.slice(0, 60);
  } catch {
    return frame.url ?? 'unknown frame';
  }
}

function renderListeners(container, events) {
  const items = events.filter((e) => e.kind === 'listener');
  if (items.length === 0) return;
  container.replaceChildren(
    ...items.map((e) => {
      const card = el('article');
      const head = el('div');
      head.append(el('span', `badge ${e.risk}`, e.risk.toUpperCase()));
      head.append(el('span', 'meta', frameLabel(e.frame)));
      card.append(head);
      card.append(el('div', 'meta', e.note));
      card.append(el('pre', null, e.sourcePreview));
      return card;
    }),
  );
}

function renderMessages(container, events, onReplay) {
  const items = events
    .filter((e) => e.kind === 'incoming' || e.kind === 'outgoing')
    .slice()
    .reverse();
  if (items.length === 0) return;
  container.replaceChildren(
    ...items.map((e) => {
      const card = el('article');
      const head = el('div');
      head.append(el('span', `badge ${e.kind === 'incoming' ? 'in' : 'out'}`, e.kind === 'incoming' ? 'IN' : 'OUT'));
      head.append(
        el(
          'span',
          'meta',
          `${frameLabel(e.frame)} — ${e.kind === 'incoming' ? `from ${e.origin}` : `to ${e.targetOrigin}${e.wildcard ? ' (wildcard!)' : ''}`}`,
        ),
      );
      card.append(head);
      card.append(el('pre', null, e.dataPreview));
      if (e.kind === 'incoming') {
        const replayBtn = el('button', null, 'Replay (edit & send)');
        replayBtn.addEventListener('click', () => onReplay(e, card, replayBtn));
        card.append(replayBtn);
      }
      return card;
    }),
  );
}

function renderFrameOptions(select, events) {
  const seen = new Map();
  for (const e of events) {
    if (e.frame?.frameId !== undefined) seen.set(e.frame.frameId, e.frame);
  }
  select.replaceChildren(
    ...[...seen.entries()].map(([frameId, frame]) => {
      const opt = el('option', null, frameLabel(frame));
      opt.value = String(frameId);
      return opt;
    }),
  );
  if (select.options.length === 0) select.append(el('option', null, '(no frame seen yet)'));
}

async function main() {
  const tab = await activeTab();
  if (!tab) return;

  const listenersEl = document.getElementById('listeners');
  const messagesEl = document.getElementById('messages');
  const frameSelect = document.getElementById('frameSelect');

  const refresh = async () => {
    const { events } = await chrome.runtime.sendMessage({ type: 'pml:getEvents', tabId: tab.id });
    renderListeners(listenersEl, events);
    renderMessages(messagesEl, events, onReplay);
    renderFrameOptions(frameSelect, events);
    return events;
  };

  function onReplay(event, card, btn) {
    if (card.querySelector('textarea')) return; // already open
    const box = el('div');
    const data = el('textarea');
    data.rows = 2;
    data.value = event.dataPreview.endsWith('…') ? '' : event.dataPreview;
    // The window.postMessage target-origin check is against the RECEIVING frame's own origin
    // (we're resending into that same frame), not the original sender's — using event.origin
    // here would make the browser silently drop the replay.
    const receivingFrameOrigin = (() => {
      try {
        return new URL(event.frame.url).origin;
      } catch {
        return '*';
      }
    })();
    const origin = el('input');
    origin.value = receivingFrameOrigin;
    origin.placeholder = 'Target origin';
    const row = el('div', 'row');
    const send = el('button', null, 'Send');
    send.addEventListener('click', async () => {
      const res = await chrome.runtime.sendMessage({
        type: 'pml:send',
        tabId: tab.id,
        frameId: event.frame.frameId,
        data: data.value,
        targetOrigin: origin.value || '*',
      });
      send.textContent = res?.ok ? 'Sent ✓' : `Failed: ${res?.error ?? 'unknown'}`;
    });
    row.append(origin, send);
    box.append(data, row);
    btn.replaceWith(box);
  }

  document.getElementById('customSend').addEventListener('click', async () => {
    const frameId = Number(frameSelect.value);
    if (!Number.isFinite(frameId)) return;
    const res = await chrome.runtime.sendMessage({
      type: 'pml:send',
      tabId: tab.id,
      frameId,
      data: document.getElementById('customData').value,
      targetOrigin: document.getElementById('customOrigin').value || '*',
    });
    if (!res?.ok) alert(`Send failed: ${res?.error ?? 'unknown'}`);
  });

  document.getElementById('clear').addEventListener('click', async () => {
    await chrome.runtime.sendMessage({ type: 'pml:clear', tabId: tab.id });
    await refresh();
  });

  await refresh();
  setInterval(refresh, 1500);
}

main();
