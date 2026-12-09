import fs from 'fs';
import path from 'path';

const FED_MODULES_DIR = path.resolve(__dirname);

function listSources(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listSources(full));
      continue;
    }
    if ((entry.name.endsWith('.tsx') || entry.name.endsWith('.ts')) && !entry.name.includes('.test.')) {
      out.push(full);
    }
  }
  return out;
}

/**
 * A React.lazy inside a federated wrapper suspends into its Suspense fallback —
 * `fallback={null}` used to be that fallback, so a chunk that never resolved
 * (net::ERR_ABORTED on the first load of the VM tab, #1148) left the tab blank
 * with no spinner, no card and no timeout. React.lazy also caches a rejection,
 * so a retry cannot recover without a reload.
 *
 * The wrappers load their routes through asyncComponent instead: a spinner
 * while pending, the retry card on rejection or timeout. These scans keep that
 * from regressing on the next wrapper added.
 */
describe('federated module chunk loading (#1148)', () => {
  const sources = listSources(FED_MODULES_DIR);

  it('scans the wrappers (guards the scan itself)', () => {
    expect(sources.length).toBeGreaterThan(10);
    expect(sources.some(file => file.endsWith('optimizationsBreakdownWrapper.tsx'))).toBe(true);
  });

  it('never suspends into a null fallback', () => {
    const offenders = sources
      .filter(file => /<Suspense\b[^>]*fallback=\{null\}/.test(fs.readFileSync(file, 'utf8')))
      .map(file => path.relative(FED_MODULES_DIR, file));
    expect(offenders).toEqual([]);
  });

  it('routes every lazy route through asyncComponent', () => {
    const offenders = sources
      .filter(file => /React\.lazy\s*\(/.test(fs.readFileSync(file, 'utf8')))
      .map(file => path.relative(FED_MODULES_DIR, file));
    expect(offenders).toEqual([]);
  });
});
