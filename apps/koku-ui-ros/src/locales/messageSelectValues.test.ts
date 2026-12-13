import { parse, TYPE } from '@formatjs/icu-messageformat-parser';
import fs from 'fs';
import messages from 'locales/messages';
import path from 'path';

/**
 * Every `intl.formatMessage(messages.x, { value: '<literal>' })` call site must
 * name a `select` branch that exists (#1042).
 *
 * react-intl resolves an unknown select value to the message's `other` branch,
 * which these messages author as `other {}` — an empty string. The result is a
 * blank dropdown row, chip or definition term, not an error, and
 * `check:translations` cannot see it: an absent branch is absent from
 * messages.ts and data.json alike, so the two agree.
 *
 * #1211: the matcher accepts single-quoted, double-quoted and template-literal
 * values (it only looked for single quotes), and the "did the regex still match
 * anything" sentinel counts matches rather than files — one file can hold
 * several call sites, so a file count stayed green while the regex matched only
 * a fraction of them.
 */

const srcDir = path.join(__dirname, '..');

// A literal `value:` argument in any of the three spellings. A template with an
// interpolation (`${…}`) carries no static value and is deliberately unmatched:
// it cannot be validated against the catalog.
const LITERAL_CALL_SITE = /messages\.(\w+),\s*\{\s*value:\s*(?:'([^']+)'|"([^"]+)"|`([^`$]+)`)/gs;

interface ValueCallSite {
  id: string;
  value: string;
}

const findValueCallSites = (source: string): ValueCallSite[] => {
  const callSites: ValueCallSite[] = [];
  for (const match of source.matchAll(LITERAL_CALL_SITE)) {
    callSites.push({ id: match[1], value: match[2] ?? match[3] ?? match[4] });
  }
  return callSites;
};

const selectValues = (message: string): Set<string> => {
  const values = new Set<string>();
  for (const node of parse(message)) {
    if (
      (node.type === TYPE.select || node.type === TYPE.plural || node.type === TYPE.selectordinal) &&
      (node as any).value === 'value'
    ) {
      Object.keys((node as any).options).forEach(option => values.add(option));
    }
  }
  return values;
};

const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return walk(full);
    }
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });

describe('select values passed as literals exist as branches', () => {
  const files = walk(srcDir).filter(
    file => !file.endsWith(path.join('locales', 'messages.ts')) && !file.endsWith('.test.ts') && !file.endsWith('.test.tsx')
  );

  it('matches every literal spelling', () => {
    const fixture = [
      `intl.formatMessage(messages.a, { value: 'single' })`,
      `intl.formatMessage(messages.b, { value: "double" })`,
      'intl.formatMessage(messages.c, { value: `template` })',
      'intl.formatMessage(messages.d, { value: computed })',
      'intl.formatMessage(messages.e, { value: `${dynamic}` })',
    ].join('\n');

    expect(findValueCallSites(fixture)).toEqual([
      { id: 'a', value: 'single' },
      { id: 'b', value: 'double' },
      { id: 'c', value: 'template' },
    ]);
  });

  it('finds call sites to check', () => {
    // Guards against the regex silently matching nothing after a refactor. The
    // count is matches, not files: 215 across 37 files when this sentinel was
    // written, so a floor well below that still fails a regex that stopped
    // matching a whole spelling.
    const matched = files.flatMap(file => findValueCallSites(fs.readFileSync(file, 'utf8')));
    expect(matched.length).toBeGreaterThan(150);
  });

  it('every literal is a declared branch', () => {
    const failures: string[] = [];

    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');
      const callSite = new RegExp(LITERAL_CALL_SITE.source, LITERAL_CALL_SITE.flags);
      let match: RegExpExecArray | null;
      while ((match = callSite.exec(source)) !== null) {
        const id = match[1];
        const value = match[2] ?? match[3] ?? match[4];
        const line = source.slice(0, match.index).split('\n').length;
        const where = `${path.relative(srcDir, file)}:${line}`;
        const message = (messages as Record<string, { defaultMessage?: string }>)[id];
        if (!message?.defaultMessage) {
          failures.push(`${where}: messages.${id} has no defaultMessage`);
          continue;
        }
        const values = selectValues(message.defaultMessage);
        if (values.size === 0) {
          failures.push(`${where}: messages.${id} has no 'value' select to pass ${value} to`);
          continue;
        }
        if (!values.has(value)) {
          failures.push(
            `${where}: messages.${id} has no '${value}' branch (has ${[...values].sort().join(', ')})`
          );
        }
        // The filter chip group, its placeholder and its accessible name are
        // three hand-maintained tables keyed by the same filter name (#1064).
        if (id === 'filterByValues') {
          for (const companion of ['filterByPlaceholder', 'filterByInputAriaLabel']) {
            const companionValues = selectValues(
              (messages as Record<string, { defaultMessage: string }>)[companion].defaultMessage
            );
            if (!companionValues.has(value)) {
              failures.push(`${where}: messages.${companion} has no '${value}' branch for the same filter key`);
            }
          }
        }
      }
    }

    expect(failures).toEqual([]);
  });
});
