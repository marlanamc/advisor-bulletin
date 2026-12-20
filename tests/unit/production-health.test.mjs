import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPage, checkWithRetry } from '../../scripts/check-production-health.mjs';

const GENERIC_404 = 'Failed to load resource: the server responded with a status of 404 ()';

function browser({ live = true, failedResponse = false, failedUrl = 'https://firestore.googleapis.com/google.firestore.v1.Firestore/Listen/channel?SID=secret', extraConsole = [] } = {}) {
  const handlers = {};
  const tab = {
    on: (event, fn) => { handlers[event] = fn; },
    goto: async () => {
      if (failedResponse) {
        handlers.response({ status: () => 404, url: () => failedUrl });
        handlers.console({ type: () => 'error', text: () => GENERIC_404 });
      }
      for (const text of extraConsole) handlers.console({ type: () => 'error', text: () => text });
      return { status: () => 200, ok: () => true };
    },
    waitForTimeout: async () => {},
    waitForFunction: async () => { if (!live) throw new Error('Timed out'); },
    title: async () => 'Bulletin Board',
    evaluate: async () => 'Cached resource content '.repeat(30),
  };
  return { newContext: async () => ({ newPage: async () => tab, close: async () => {} }) };
}
const page = { name: 'Student', url: 'https://example.test', expectedTitle: /Bulletin Board/, requireLiveFeed: true };

test('cached cards cannot hide a failed live Firestore connection', async () => {
  const result = await checkPage(browser({ live: false }), page);
  assert.equal(result.ok, false);
  assert.equal(result.liveFeedReceived, false);
  assert.match(result.reasons.join(), /No confirmed Firestore/);
});
test('transport diagnostics omit session tokens', async () => {
  const result = await checkPage(browser({ failedResponse: true }), page);
  assert.deepEqual(result.failedRequests, [{ status: 404, url: 'https://firestore.googleapis.com/google.firestore.v1.Firestore/Listen/channel' }]);
});
test('a recycled Firestore Listen/channel 404 is forgiven when the live feed arrived', async () => {
  const result = await checkPage(browser({ failedResponse: true }), page);
  assert.equal(result.ok, true, result.reasons.join());
  assert.equal(result.ignoredTransportErrors, 1);
});
test('a Listen/channel 404 still fails when the live feed never arrived', async () => {
  const result = await checkPage(browser({ failedResponse: true, live: false }), page);
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(), /1 console error/);
});
test('a 404 on anything other than Firestore Listen/channel still fails', async () => {
  const result = await checkPage(browser({ failedResponse: true, failedUrl: 'https://ebhcsjobboard.web.app/assets/main.js' }), page);
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(), /1 console error/);
});
test('other console errors are not hidden by a forgiven transport 404', async () => {
  const result = await checkPage(browser({ failedResponse: true, extraConsole: ['Error loading bulletins: permission-denied'] }), page);
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(), /1 console error/);
});
test('healthy pages are not retried', async () => {
  let calls = 0;
  assert.equal((await checkWithRetry(async () => { calls++; return { ok: true }; })).ok, true);
  assert.equal(calls, 1);
});
test('recovery retains the first failure', async () => {
  const first = { ok: false, reasons: ['transport failed'] };
  const attempts = [first, { ok: true }];
  const result = await checkWithRetry(async () => attempts.shift());
  assert.equal(result.recoveredOnRetry, true);
  assert.deepEqual(result.firstAttempt, first);
});
test('persistent failure still reports unhealthy after one retry', async () => {
  let calls = 0;
  const result = await checkWithRetry(async () => { calls++; return { ok: false }; });
  assert.equal(result.ok, false);
  assert.equal(result.recoveredOnRetry, false);
  assert.equal(calls, 2);
});
