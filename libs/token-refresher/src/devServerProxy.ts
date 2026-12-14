import type WebpackDevServer from 'webpack-dev-server';

import type { TokenRefresher } from './TokenRefresher';

export interface DevServerProxyOptions {
  context: string | string[];
  target: string;
  pathRewrite?: Record<string, string>;
  changeOrigin?: boolean;
  secure?: boolean;
  /** Optional http(s) agent, such as a PAC proxy agent, forwarded to http-proxy. */
  agent?: unknown;
}

export function createDevServerProxy(
  refresher: TokenRefresher,
  options: DevServerProxyOptions
): WebpackDevServer.ProxyConfigArrayItem {
  const { context, target, pathRewrite, changeOrigin = true, secure = true, agent } = options;

  return {
    context,
    target,
    changeOrigin,
    secure,
    ...(pathRewrite && { pathRewrite }),
    // #1063: the Keycloak-refreshing path returned early and dropped the PAC
    // agent, so PAC_URL only worked with a static API_TOKEN.
    ...(agent ? { agent } : {}),
    onProxyReq: proxyReq => {
      const tok = refresher.token;
      if (tok) {
        proxyReq.setHeader('Authorization', `Bearer ${tok}`);
      }
      // A stale/degraded refresher is otherwise invisible until requests start
      // failing with 401; the header shows up in the browser's network panel.
      if (refresher.status === 'degraded') {
        proxyReq.setHeader('x-token-refresher-status', 'degraded');
      }
    },
  };
}
