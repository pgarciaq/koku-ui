import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createDevServerProxy } from '../src/devServerProxy.ts';
import type { TokenRefresher } from '../src/TokenRefresher.ts';

function fakeRefresher(overrides: Partial<Pick<TokenRefresher, 'token' | 'status'>>): TokenRefresher {
  return { token: 'jwt', status: 'ok', ...overrides } as unknown as TokenRefresher;
}

function collectHeaders(proxy: unknown): Record<string, string> {
  const headers: Record<string, string> = {};
  const onProxyReq = (proxy as { onProxyReq: (req: unknown) => void }).onProxyReq;
  onProxyReq({ setHeader: (name: string, value: string) => (headers[name] = value) });
  return headers;
}

// #1063: the Keycloak-refreshing branch returned early and dropped the PAC
// agent, so PAC_URL only applied when a static API_TOKEN was configured.
describe('createDevServerProxy', () => {
  it('forwards the PAC agent on the refreshing path', () => {
    const agent = { pac: true };
    const proxy = createDevServerProxy(fakeRefresher({}), {
      context: ['/api/cost-management/v1'],
      target: 'https://koku.example.com',
      agent,
    });
    assert.equal((proxy as { agent?: unknown }).agent, agent);
  });

  it('omits the agent key when no agent is configured', () => {
    const proxy = createDevServerProxy(fakeRefresher({}), {
      context: ['/api/rbac'],
      target: 'https://koku.example.com',
    });
    assert.equal('agent' in (proxy as object), false);
  });

  it('sends the bearer token and no degraded header while healthy', () => {
    const headers = collectHeaders(
      createDevServerProxy(fakeRefresher({}), { context: ['/api/rbac'], target: 'https://x' })
    );
    assert.equal(headers.Authorization, 'Bearer jwt');
    assert.equal(headers['x-token-refresher-status'], undefined);
  });

  it('marks requests when the refresher is degraded', () => {
    const headers = collectHeaders(
      createDevServerProxy(fakeRefresher({ status: 'degraded' }), { context: ['/api/rbac'], target: 'https://x' })
    );
    assert.equal(headers['x-token-refresher-status'], 'degraded');
  });
});
