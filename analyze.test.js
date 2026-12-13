import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyListener } from './analyze.js';

test('no event.origin check at all -> no-check', () => {
  const r = classifyListener('function (e) { eval(e.data); }');
  assert.equal(r.risk, 'no-check');
});

test("origin === '*' -> no-check (accepts anything)", () => {
  const r = classifyListener('function (e) { if (e.origin === "*" || true) handle(e.data); }');
  assert.equal(r.risk, 'no-check');
});

test('origin.includes(...) -> weak', () => {
  const r = classifyListener('function (e) { if (e.origin.includes("example.com")) handle(e.data); }');
  assert.equal(r.risk, 'weak');
});

test('origin.endsWith(...) -> weak', () => {
  const r = classifyListener('function (e) { if (e.origin.endsWith("example.com")) handle(e.data); }');
  assert.equal(r.risk, 'weak');
});

test('strict equality check -> checked', () => {
  const r = classifyListener('function (e) { if (e.origin === "https://example.com") handle(e.data); }');
  assert.equal(r.risk, 'checked');
});
