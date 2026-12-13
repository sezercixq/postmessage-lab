# PostMessage Lab

A pentest-focused Chrome extension (MV3, no build step) for auditing `window.postMessage` usage
on a page: it finds `message` listeners with a weak or missing `event.origin` check, logs every
message sent and received across all frames, and lets you replay a captured message — or craft a
brand-new one — into any frame on the page to see how its listener actually handles it.

## Why

Most `postMessage` bugs come down to one line: a listener that trusts `event.data` without first
checking `event.origin` strictly. Finding that by reading minified bundles is slow. This extension
watches the real listener registrations and the real traffic as the page runs, and flags the ones
worth looking at.

## What it does

- **Listener audit** (page's own world, before any page script runs): wraps
  `EventTarget.prototype.addEventListener` to catch every `message` listener the page registers,
  grabs its source via `Function.prototype.toString`, and classifies it:
  - `NO-CHECK` — no `event.origin` check at all, or it accepts `event.origin === '*'`.
  - `WEAK` — checks origin with `.includes()`/`.indexOf()`/`.endsWith()` (bypassable, e.g.
    `evil-example.com`.includes("example.com")`).
  - `CHECKED` — looks like a proper strict-equality (or similar) check.
- **Traffic log**: every outgoing `window.postMessage(data, targetOrigin)` call the page makes
  (flagging a wildcard `'*'` target), and every incoming `message` event any frame receives —
  across the top frame and all iframes.
- **Replay**: click any captured incoming message to re-send it (edited, if you like) into the
  exact frame it arrived in, using the frame's real origin by default. Useful for checking what a
  listener actually *does* with a payload once you've spotted a weak check.
- **Send custom**: pick any frame seen so far and send it an arbitrary `data` (JSON or a plain
  string) and `targetOrigin` of your choosing, without needing a captured message to start from.

## Install (unpacked)

1. `chrome://extensions` → enable Developer Mode → **Load unpacked** → select this folder.
2. Open the target page, then open the extension's popup (reload the page first if you want the
   listener audit — it only sees listeners registered after it's loaded).
3. The toolbar badge shows how many `NO-CHECK`/`WEAK` listeners were found on the active tab.

## How replay reaches the right frame

The background worker tracks which frame (`frameId`) each event came from and, when you reply or
send a custom message, addresses that exact frame with
`chrome.tabs.sendMessage(tabId, msg, { frameId })` — Chrome delivers it only there, including into
cross-origin iframes (calling `.postMessage()` on another origin's window is always allowed; it's
*reading* its contents that's restricted).

## Limits

- The listener audit only sees `addEventListener('message', …)` calls made *after* the content
  script loads (`document_start`, before any page script) — reload the tab if you installed or
  enabled the extension after the page already loaded. It does not catch an `onmessage =` property
  assignment (rare in practice, but not instrumented here).
- Event log is in-memory per tab and clears on reload/navigation — it's a live session view, not a
  saved history.
- `classifyListener`'s origin-check heuristic reads the listener's source text; a check that's
  wrapped in a helper function (`isAllowedOrigin(e.origin)`) won't contain `.origin` in the
  listener itself and will be flagged `NO-CHECK` even if the helper does check it properly.
  Treat `NO-CHECK`/`WEAK` as "look at this", not as a confirmed finding.

## Test

```
node --test
```

Covers the `classifyListener` heuristic (`analyze.js`). `hook.js` keeps its own inline copy of
that function since Manifest V3 content scripts can't `import` — see the comment there.
