import fs from 'fs';
import path from 'path';

/**
 * #1201 (V21-LEG1-K3-01): every breakdown's detail fetch key must source
 * term/engine from `useBreakdownProjection` (URL → router state → default).
 * A revert to the location.state-only spelling makes a pasted, shared or
 * restored-history URL fetch the default projection while the header,
 * charts and alerts label themselves with the projection the URL asked for.
 *
 * Render-level coverage for the container, VM and node breakdowns lives in
 * `optimizationsBreakdown.integration.test.tsx`, `vmBreakdown.test.tsx` and
 * `nodeBreakdown.test.tsx`; this scan carries the remaining surfaces
 * (namespace, HCP, both quotas) so none can silently regress.
 */
const BREAKDOWNS = [
  'optimizationsBreakdown.tsx',
  'namespaceBreakdown/namespaceBreakdown.tsx',
  'hcpBreakdown/hcpBreakdown.tsx',
  'nodeBreakdown/nodeBreakdown.tsx',
  'vmBreakdown/vmBreakdown.tsx',
  'quotaBreakdown/quotaBreakdown.tsx',
  'clusterQuotaBreakdown/clusterQuotaBreakdown.tsx',
];

const stateOnlyProjection = /(term|engine)\s*[:=]\s*listQueryState\.(term|engine)/;

describe('breakdown fetch keys read the URL-first projection (#1201)', () => {
  it('every useMapToProps builds the detail fetch key from useBreakdownProjection', () => {
    const failures: string[] = [];

    for (const file of BREAKDOWNS) {
      const source = fs.readFileSync(path.join(__dirname, file), 'utf-8');
      const start = source.indexOf('const useMapToProps');
      if (start === -1) {
        failures.push(`${file}: no useMapToProps found — scan needs a new anchor`);
        continue;
      }
      const body = source.slice(start);

      if (!body.includes('useBreakdownProjection(')) {
        failures.push(
          `${file}: the fetch key is built without useBreakdownProjection, so a fresh-tab URL fetches the default projection`
        );
      }
      if (stateOnlyProjection.test(body)) {
        failures.push(
          `${file}: term/engine is read from listQueryState (location.state only), so a pasted URL loses the projection the sender selected`
        );
      }
    }

    expect(failures).toEqual([]);
  });
});
