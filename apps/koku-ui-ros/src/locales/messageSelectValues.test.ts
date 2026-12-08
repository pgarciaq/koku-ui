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
 */

const srcDir = path.join(__dirname, '..');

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

  it('finds call sites to check', () => {
    // Guards against the regex silently matching nothing after a refactor.
    expect(files.length).toBeGreaterThan(50);
  });

  it('every literal is a declared branch', () => {
    const failures: string[] = [];

    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');
      const callSite = /messages\.(\w+),\s*\{\s*value:\s*'([^']+)'/gs;
      let match: RegExpExecArray | null;
      while ((match = callSite.exec(source)) !== null) {
        const [, id, value] = match;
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
