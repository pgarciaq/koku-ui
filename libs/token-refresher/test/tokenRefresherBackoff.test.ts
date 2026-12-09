import assert from 'node:assert/strict';
import { afterEach, describe, it, mock } from 'node:test';

import { TokenRefresher } from '../src/TokenRefresher.ts';

// #1063: the refresher retried an unreachable Keycloak endpoint every 30s
// forever. Retries now back off (1s, 2s, 4s, … capped at 60s) and the failure is
// visible through `status`.
describe('TokenRefresher backoff', () => {
  const flush = () => new Promise(resolve => setImmediate(resolve));

  afterEach(() => {
    mock.timers.reset();
  });

  it('backs off exponentially, caps the delay, and reports degraded', async () => {
    mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_700_000_000_000 });
    const logs: string[] = [];
    let attempts = 0;
    const refresher = new TokenRefresher({
      fetchToken: () => {
        attempts += 1;
        return Promise.reject(new Error('connect ECONNREFUSED'));
      },
      logger: message => logs.push(message),
    });

    refresher.start();
    await flush();
    assert.equal(attempts, 1);
    assert.equal(refresher.status, 'degraded');
    assert.match(logs.at(-1) ?? '', /retrying in 1s \(attempt 1\)/);

    const expectedDelays = [1, 2, 4, 8, 16, 32, 60, 60];
    for (const [index, seconds] of expectedDelays.entries()) {
      mock.timers.tick(seconds * 1000 - 1);
      await flush();
      assert.equal(attempts, index + 1, `attempt ${index + 1} must wait the full ${seconds}s`);
      mock.timers.tick(1);
      await flush();
      assert.equal(attempts, index + 2);
      const nextDelay = expectedDelays[index + 1] ?? 60;
      assert.match(logs.at(-1) ?? '', new RegExp(`retrying in ${nextDelay}s \\(attempt ${index + 2}\\)`));
    }
    assert.equal(refresher.status, 'degraded');

    refresher.stop();
  });

  it('recovers, resets the backoff, and logs the recovery once', async () => {
    mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_700_000_000_000 });
    const logs: string[] = [];
    let attempts = 0;
    const refresher = new TokenRefresher({
      fetchToken: () => {
        attempts += 1;
        if (attempts < 3) {
          return Promise.reject(new Error('connect ECONNREFUSED'));
        }
        const exp = Math.floor(Date.now() / 1000) + 300;
        const payload = Buffer.from(JSON.stringify({ exp })).toString('base64url');
        return Promise.resolve(`header.${payload}.sig`);
      },
      logger: message => logs.push(message),
    });

    refresher.start();
    await flush();
    mock.timers.tick(1000);
    await flush();
    assert.equal(attempts, 2);
    mock.timers.tick(2000);
    await flush();

    assert.equal(attempts, 3);
    assert.equal(refresher.status, 'ok');
    assert.match(logs.at(-1) ?? '', /Token refresh recovered, expires in 300s/);

    refresher.stop();
  });
});
