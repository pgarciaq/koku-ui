import fs from 'fs';
import path from 'path';

import { sortKeysByTable } from './sortKeyVocabulary';
import { storedUrlOrderByUpgrades } from './storedUrlOrderByUpgrade';

// A column header's orderBy is a raw backend query key, and the backend answers
// 400 for a key outside its route allowlist. #1003 shipped five wrong keys that
// no test could see. This scan fails on the same defect without a browser, the
// way `fed-modules/exposedModules.test.ts` catches dead module paths (#991).
const TABLE_DIR = __dirname;
const SORT_KEY_LITERAL = /\b(?:orderBy|fallbackOrderBy):\s*'([^']+)'/g;

function listTableSources(dir: string, prefix = ''): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      out.push(...listTableSources(path.join(dir, entry.name), rel));
      continue;
    }
    if (!entry.name.endsWith('.ts') && !entry.name.endsWith('.tsx')) {
      continue;
    }
    if (entry.name.includes('.test.')) {
      continue;
    }
    out.push(rel);
  }
  return out.sort();
}

function sortKeyLiterals(relPath: string): Set<string> {
  const source = fs.readFileSync(path.join(TABLE_DIR, relPath), 'utf8');
  const keys = new Set<string>();
  for (const match of source.matchAll(SORT_KEY_LITERAL)) {
    keys.add(match[1]);
  }
  return keys;
}

describe('optimizations sort-key vocabulary', () => {
  const sourcesWithKeys = listTableSources(TABLE_DIR).filter(rel => sortKeyLiterals(rel).size > 0);

  it('scans the table sources', () => {
    // Without this, a broken walker would make every case below pass vacuously.
    expect(sourcesWithKeys.length).toBeGreaterThan(15);
  });

  it.each(sourcesWithKeys)('%s only sends inventoried order_by keys', rel => {
    const literals = sortKeyLiterals(rel);
    const inventoried = sortKeysByTable[rel];

    expect(inventoried).toBeDefined();
    expect(inventoried.length).toBeGreaterThan(0);

    const missing = [...literals].filter(key => !inventoried.includes(key));
    expect(missing).toEqual([]);

    const stale = inventoried.filter(key => !literals.has(key));
    expect(stale).toEqual([]);
  });

  it('has no inventory entry without a source file', () => {
    const unknown = Object.keys(sortKeysByTable).filter(rel => !sourcesWithKeys.includes(rel));
    expect(unknown).toEqual([]);
  });
});

// #1208: `deserializeQuery` now rewrites stored `order_by` keys, which is a
// second place a sort literal can live — and the scan above only sees the
// writing side. Each upgrade must land on a key its target table declares, and
// must not rewrite a spelling that table still accepts: a redirect onto a live
// key would silently replace the sort the user chose.
describe('stored URL order_by upgrades (#1208)', () => {
  const entries = Object.entries(storedUrlOrderByUpgrades).flatMap(([prefix, keys]) =>
    Object.entries(keys).map(([from, upgrade]) => ({ from, prefix, ...upgrade }))
  );

  it('inventories every legacy key', () => {
    // Guards against a walker that silently reads nothing and greens the cases.
    expect(entries).toHaveLength(8);
  });

  it.each(entries)('$prefix $from maps onto a declared key of $table', ({ from, table, to }) => {
    const inventoried = sortKeysByTable[table];
    expect(inventoried).toBeDefined();

    // The stored spelling must really be the rejected one.
    expect(inventoried).not.toContain(from);

    if (to === null) {
      // Dropped: the route has no column for it at all.
      return;
    }
    expect(inventoried).toContain(to);
  });
});
