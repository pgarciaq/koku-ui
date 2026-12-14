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

  // #1213 (V21-LEG5-UI-B-05): every proxied request reads `token`, and the
  // getter started a refresh whenever the cache looked stale — so a dead
  // Keycloak got one attempt per request and the advertised 1s/2s/4s backoff
  // held only until the next request arrived. The record's probe: two reads
  // during one backoff window produced attempt 2 with no timer elapse.
  it('leaves the retry to the timer when a token read lands during a backoff', async () => {
    mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_700_000_000_000 });
    let attempts = 0;
    const refresher = new TokenRefresher({
      fetchToken: () => {
        attempts += 1;
        return Promise.reject(new Error('connect ECONNREFUSED'));
      },
      fallbackToken: 'fallback',
      logger: () => {},
    });

    refresher.start();
    await flush();
    assert.equal(attempts, 1);
    assert.equal(refresher.status, 'degraded');

    // The proxy serves a request: the stale token is returned, nothing is fetched.
    assert.equal(refresher.token, 'fallback');
    assert.equal(refresher.token, 'fallback');
    await flush();
    assert.equal(attempts, 1, 'getter triggered a refresh during a scheduled backoff');

    // The timer still owns the retry, and the next window is protected too.
    mock.timers.tick(1000);
    await flush();
    assert.equal(attempts, 2);
    assert.equal(refresher.token, 'fallback');
    await flush();
    assert.equal(attempts, 2, 'getter triggered a refresh during the second backoff window');

    refresher.stop();
  });

  // The gate covers the backoff window only: once the retry timer fires, a read
  // that finds the cache stale may start the next attempt (and attaches to it
  // rather than fetching twice).
  it('lets a token read start a refresh after the backoff window closes', async () => {
    mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_700_000_000_000 });
    let attempts = 0;
    const refresher = new TokenRefresher({
      fetchToken: () => {
        attempts += 1;
        const exp = Math.floor(Date.now() / 1000) + 300;
        const payload = Buffer.from(JSON.stringify({ exp })).toString('base64url');
        return Promise.resolve(`header.${payload}.sig`);
      },
      logger: () => {},
    });

    refresher.start();
    await flush();
    assert.equal(attempts, 1);
    const fresh = refresher.token;
    assert.match(fresh, /^header\./);

    // A successful refresh clears the retry flag and re-arms a scheduled timer;
    // reading the still-valid token must not fetch again.
    await flush();
    assert.equal(refresher.token, fresh);
    assert.equal(attempts, 1);

    refresher.stop();
  });
});
