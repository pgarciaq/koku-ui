import fs from 'fs';
import os from 'os';
import path from 'path';

// The unused-id scan shared by `scripts/checkMessages.js` (#1064).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { catalogEntries, findUnused, templateMatcher } = require('../../../../scripts/message-usage.js');

const writeFixture = (files: Record<string, string>): string => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'message-usage-'));
  for (const [name, contents] of Object.entries(files)) {
    const full = path.join(root, name);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, contents);
  }
  return root;
};

const catalog = (...ids: string[]) =>
  ['export default {', ...ids.flatMap(id => [`  ${id}: {`, `    defaultMessage: '${id}',`, `    id: '${id}',`, `  },`]), '};'].join('\n');

describe('unused message id scan (#1064)', () => {
  it('reads each entry key next to the id it declares', () => {
    const root = writeFixture({
      'src/locales/messages.ts': catalog('alpha', 'beta'),
    });

    expect(catalogEntries(fs.readFileSync(path.join(root, 'src/locales/messages.ts'), 'utf8'))).toEqual([
      { key: 'alpha', id: 'alpha', line: 2 },
      { key: 'beta', id: 'beta', line: 6 },
    ]);
  });

  it('counts a direct lookup, a quoted table value and a template as references', () => {
    const root = writeFixture({
      'src/locales/messages.ts': catalog('alpha', 'beta', 'prefixOneSuffix', 'gone'),
      'src/used.ts': [
        "import messages from 'locales/messages';",
        'export const a = messages.alpha;',
        "export const badges = [{ messageKey: 'beta' }];",
        'export const t = messages[`prefix${suffix}Suffix`];',
      ].join('\n'),
    });

    const { unused } = findUnused({
      srcDir: path.join(root, 'src'),
      catalogFile: path.join(root, 'src', 'locales', 'messages.ts'),
    });

    expect(unused).toEqual(['gone']);
  });

  it('reports an id reachable only from a test separately from a dead one', () => {
    const root = writeFixture({
      'src/locales/messages.ts': catalog('testOnly', 'dead'),
      'src/thing.test.tsx': "import messages from 'locales/messages';\nconst x = messages.testOnly;\n",
    });

    const { unused, testOnly } = findUnused({
      srcDir: path.join(root, 'src'),
      catalogFile: path.join(root, 'src', 'locales', 'messages.ts'),
    });

    expect(testOnly).toEqual(['testOnly']);
    expect(unused).toEqual(['dead']);
  });

  it('treats an allowlisted id as used', () => {
    const root = writeFixture({
      'src/locales/messages.ts': catalog('shippedByBackend'),
      'src/used.ts': 'export const nothing = 1;\n',
    });

    const { unused } = findUnused({
      srcDir: path.join(root, 'src'),
      catalogFile: path.join(root, 'src', 'locales', 'messages.ts'),
      allowlist: ['shippedByBackend'],
    });

    expect(unused).toEqual([]);
  });

  it('flags an entry whose declared id does not match its key', () => {
    // `messages.key` resolves by key, while formatjs extracts and compiles by
    // id. A mismatch means the id looks unreferenced even though it renders, so
    // the scan must name it rather than report (or delete) the wrong string.
    const root = writeFixture({
      'src/locales/messages.ts': [
        'export default {',
        '  startDateLabel: {',
        "    defaultMessage: 'Start date',",
        "    id: 'startDateTooltip',",
        '  },',
        '};',
      ].join('\n'),
      'src/used.ts': "import messages from 'locales/messages';\nexport const a = messages.startDateLabel;\n",
    });

    const { unused, mismatched } = findUnused({
      srcDir: path.join(root, 'src'),
      catalogFile: path.join(root, 'src', 'locales', 'messages.ts'),
    });

    expect(mismatched).toEqual([{ key: 'startDateLabel', id: 'startDateTooltip', line: 2 }]);
    expect(unused).toEqual(['startDateTooltip']);
  });

  it('matches a template lookup only against the parts it spells out', () => {
    expect(templateMatcher('fleetBand${x}').test('fleetBandIdle')).toBe(true);
    expect(templateMatcher('fleetBand${x}').test('otherBandIdle')).toBe(false);
  });
});
