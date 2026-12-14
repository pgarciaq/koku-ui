import fs from 'fs';
import path from 'path';

/**
 * The optimizations cluster filter must send the cluster **UUID**, never the
 * alias (#1208).
 *
 * The server resolves a non-UUID include value as an org-scoped,
 * case-insensitive alias *substring* and unions every match
 * (`internal/api/cluster_filter_predicate.go`, #947; docs § cluster filter), so
 * a table that filters on the alias it displays widens the result set: clicking
 * cluster `prod` brings in every `prod-*` cluster. The rule is settled —
 * koku-ui #1003 (`optimizationsVmsDataTable.tsx:210-212`: "the cluster filter
 * keeps the UUID because it is unambiguous") and #1090's report ("the cluster
 * filter and group drill-down keep sending `cluster_uuid`").
 *
 * This is a review tripwire, not proof — it can only see the writing side. The
 * resolution semantics live in ros-ocp-backend, and IQE is the layer that
 * exercises both sides together (#1214 tracks the missing UI lane).
 */
const TABLE_DIR = __dirname;
// Every site is `onFilterAdded({ type: 'cluster', value: <expr> })`.
const CLUSTER_FILTER = /onFilterAdded\(\{\s*type:\s*'cluster',\s*value:\s*([^}]+?)\s*\}\)/g;
// A value expression that reaches the UUID directly...
const DIRECT_UUID = /(?:item\.)?cluster_uuid\b/;

/**
 * Sites that still filter on the alias, with the issue that owns the repair.
 *
 * Empty today: #1215 repaired the last two (HCP and namespaces), so every site
 * reaches the UUID and the strict case holds all of them. Add an entry only
 * with the issue that owns the repair — the debt case then asserts the alias
 * explicitly, so an entry cannot outlive the defect, and it cannot grow
 * unnoticed because every other site is held to the UUID.
 */
const KNOWN_ALIAS_FILTER_DEBT: Record<string, string> = {};

/**
 * Resolves the filter expression to the source it is drawn from.
 *
 * Most sites pass `item.cluster_uuid ?? ''` inline; the tables that also show a
 * label bind it first (`const clusterUuid = item.cluster_uuid ?? ''`) and pass
 * the name. One level of binding is enough: a name bound to another name would
 * be indirection this tripwire should refuse to guess about.
 */
function resolveSource(source: string, expr: string): string | null {
  if (DIRECT_UUID.test(expr)) {
    return expr;
  }
  const binding = new RegExp(`const ${expr}\\s*=\\s*([^;]+);`).exec(source);
  return binding ? binding[1] : null;
}

function listSources(dir: string, prefix = ''): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      out.push(...listSources(path.join(dir, entry.name), rel));
      continue;
    }
    if (!entry.name.endsWith('.tsx') || entry.name.includes('.test.')) {
      continue;
    }
    out.push(rel);
  }
  return out.sort();
}

const sources = new Map(listSources(TABLE_DIR).map(rel => [rel, fs.readFileSync(path.join(TABLE_DIR, rel), 'utf8')]));

const sites = [...sources].flatMap(([rel, source]) =>
  [...source.matchAll(CLUSTER_FILTER)].map(match => {
    const expr = match[1];
    return { expr, rel, resolved: resolveSource(source, expr) };
  })
);

// The debt half of the tripwire (see KNOWN_ALIAS_FILTER_DEBT). Computed once:
// Jest refuses `it.each([])`, so its length decides whether the case exists.
const debtSites = sites.filter(site => KNOWN_ALIAS_FILTER_DEBT[site.rel]);

describe('optimizations cluster filter value (#1208)', () => {
  it('scans every table that filters by cluster', () => {
    // Without this, a broken matcher would green the cases below by finding
    // nothing: seven tables build a cluster filter today (containers, cluster
    // quotas, HCP, namespaces, nodes, PVCs, VMs).
    expect(sites.length).toBeGreaterThanOrEqual(7);
  });

  it.each(sites.filter(site => !KNOWN_ALIAS_FILTER_DEBT[site.rel]))('$rel sends the UUID ($expr)', ({ resolved }) => {
    // An unresolvable expression is a failure, not a pass: the tripwire
    // cannot vouch for a value it could not trace back to a field.
    expect(resolved).not.toBeNull();
    expect(resolved).toMatch(DIRECT_UUID);
    expect(resolved).not.toContain('cluster_alias');
  });

  // Jest 30 refuses `it.each([])` — ".each called with an empty Array of table
  // data" — so the debt case is registered only while debt exists. The strict
  // case above is the ratchet either way: it covers every site.
  if (debtSites.length > 0) {
    it.each(debtSites)('$rel still draws the alias, as its debt entry records', ({ rel, resolved }) => {
      // Deliberately asserting the bug: fixing the site without dropping its
      // entry must fail here, so the list cannot outlive the defect.
      expect(resolved).not.toBeNull();
      expect(resolved).toContain('cluster_alias');
      expect(KNOWN_ALIAS_FILTER_DEBT[rel]).toMatch(/^#\d+$/);
    });
  }

  it('lists only real, still-alias-filtering sites as debt', () => {
    const scanned = sites.map(site => site.rel);
    for (const rel of Object.keys(KNOWN_ALIAS_FILTER_DEBT)) {
      expect(scanned).toContain(rel);
    }
  });
});
