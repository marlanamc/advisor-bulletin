import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPage, checkWithRetry } from '../../scripts/check-production-health.mjs';

function browser({ live = true, failedResponse = false } = {}) {
  const handlers = {};
  const tab = {
    on: (event, fn) => { handlers[event] = fn; },
    goto: async () => {
      if (failedResponse) {
        handlers.response({ status: () => 404, url: () => 'https://firestore.googleapis.com/Listen/channel?SID=secret' });
        handlers.console({ type: () => 'error', text: () => 'Failed to load resource' });
      }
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
test('transport diagnostics omit session tokens and still fail the attempt', async () => {
  const result = await checkPage(browser({ failedResponse: true }), page);
  assert.equal(result.ok, false);
  assert.deepEqual(result.failedRequests, [{ status: 404, url: 'https://firestore.googleapis.com/Listen/channel' }]);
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
