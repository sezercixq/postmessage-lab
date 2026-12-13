import { createServer } from 'node:http';

const PARENT_PORT = 5173;
const CHILD_PORT = 5174; // different port = different origin, simulating a cross-origin iframe

const parentHtml = `<!doctype html><html><body>
<h1>Parent (origin: http://127.0.0.1:${PARENT_PORT})</h1>
<iframe src="http://localhost:${CHILD_PORT}/child.html" width="400" height="200"></iframe>
<div id="out"></div>
<script>
  // WEAK: substring check — "evil-example.com" would pass this too.
  window.addEventListener('message', (e) => {
    if (e.origin.includes('localhost')) {
      document.getElementById('out').textContent = 'parent got: ' + JSON.stringify(e.data);
    }
  });
  setTimeout(() => {
    const iframe = document.querySelector('iframe');
    iframe.contentWindow.postMessage({ type: 'greet', from: 'parent' }, '*'); // wildcard target
  }, 500);
</script>
</body></html>`;

const childHtml = `<!doctype html><html><body>
<h1>Child (origin: http://localhost:${CHILD_PORT})</h1>
<div id="out"></div>
<script>
  // NO CHECK at all, and it writes attacker-controlled data straight into the DOM.
  window.addEventListener('message', (e) => {
    document.getElementById('out').innerHTML = 'child got: ' + e.data.from;
    window.parent.postMessage('ack-from-child:' + JSON.stringify(e.data), 'http://127.0.0.1:${PARENT_PORT}');
  });
</script>
</body></html>`;

function serve(html, port) {
  createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(html);
  }).listen(port, '127.0.0.1', () => console.log(`listening on ${port}`));
}

serve(parentHtml, PARENT_PORT);
serve(childHtml, CHILD_PORT);
