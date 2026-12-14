import fs from 'fs';
import path from 'path';

// #1151: each table's cold-start gate looked the active term up by bare name —
// `termSettings.find(t => t.name === termName)` with `termName` from
// INTERVAL_TO_TERM_NAME. Only the VM family serves `short_term` / `medium_term` /
// `long_term` names, so the lookup missed on every VM term and the gate always
// waited the container short term's 3 days instead of the term's 7 or 15.
//
// The lookup now lives in `resolveColdStartMinDataDays`, which normalizes both
// spellings. This scan fails if the bare-name copy reappears in a table, which is
// how the bug arrived in all eight in the first place (same shape as
// `sortKeyVocabulary.test.ts` against #1003).
const TABLE_DIR = __dirname;
const BARE_TERM_LOOKUP = /\.find\(t => t\.name === termName\)/;
const COLD_START_HELPER = /resolveColdStartMinDataDays\(/;

function listSources(dir: string, prefix = ''): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      out.push(...listSources(path.join(dir, entry.name), rel));
      continue;
    }
    if (entry.name.includes('.test.')) {
      continue;
    }
    if (!entry.name.endsWith('.ts') && !entry.name.endsWith('.tsx')) {
      continue;
    }
    out.push(rel);
  }
  return out.sort();
}

describe('cold-start term lookup', () => {
  const sources = listSources(TABLE_DIR).map(rel => ({
    rel,
    source: fs.readFileSync(path.join(TABLE_DIR, rel), 'utf8'),
  }));

  it('scans the table sources', () => {
    // Without this, a broken walker would make every case below pass vacuously.
    expect(sources.length).toBeGreaterThan(15);
  });

  it('does not look a term up by bare name', () => {
    const offenders = sources.filter(({ source }) => BARE_TERM_LOOKUP.test(source)).map(({ rel }) => rel);

    expect(offenders).toEqual([]);
  });

  it('routes every table gate through the shared helper', () => {
    const users = sources.filter(({ source }) => COLD_START_HELPER.test(source));

    expect(users.length).toBeGreaterThanOrEqual(8);
  });
});
