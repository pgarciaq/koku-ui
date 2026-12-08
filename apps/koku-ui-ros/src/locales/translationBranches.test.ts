import catalog from '../../locales/data.json';

import messages from './messages';

// The branch comparison shared by `scripts/checkTranslations.js` (#1063).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { branchSets, compiledBranchSets, missingBranches } = require('../../../../scripts/translation-branches.js');

const compiledCatalog = (catalog as { en: Record<string, unknown> }).en;

describe('ICU branch comparison', () => {
  it('returns one entry per select/plural construct, not one merged set', () => {
    const sets = branchSets(
      'After {minDays, plural, one {# day} other {# days}} and {currentDays, plural, one {# day} other {# days}}.'
    );
    expect(sets).toEqual([
      ['one', 'other'],
      ['one', 'other'],
    ]);
  });

  it('fails when the second construct loses a branch', () => {
    const source = branchSets(
      'After {minDays, plural, one {# day} other {# days}} and {currentDays, plural, one {# day} other {# days}}.'
    );
    // Only the first construct survived compilation.
    const compiled = compiledBranchSets([
      { type: 6, value: 'minDays', options: { one: { value: [] }, other: { value: [] } } },
    ]);
    const failures = missingBranches(source, compiled);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain('select/plural #2');
  });

  it('does not let one construct cover a sibling that lost a branch', () => {
    const source = branchSets(
      '{count, plural, one {# thing} other {# things}} · {other, plural, =1 {one} other {many}}'
    );
    const compiled = compiledBranchSets([
      { type: 6, value: 'count', options: { one: { value: [] }, other: { value: [] } } },
      { type: 6, value: 'other', options: { other: { value: [] } } },
    ]);
    const failures = missingBranches(source, compiled);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain("'=1'");
  });

  it('reports a construct the catalog dropped entirely', () => {
    const source = branchSets('{a, select, x {X} other {O}} {b, select, y {Y} other {O}}');
    const compiled = compiledBranchSets([{ type: 5, value: 'a', options: { x: { value: [] }, other: { value: [] } } }]);
    const failures = missingBranches(source, compiled);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain('{other, y}');
  });

  it('finds every branch construct in messages.ts in locales/data.json', () => {
    const failures: string[] = [];
    for (const msg of Object.values(messages) as { id: string; defaultMessage: string }[]) {
      const sourceSets = branchSets(msg.defaultMessage);
      if (sourceSets.length === 0) {
        continue;
      }
      const compiled = compiledCatalog[msg.id];
      if (!compiled) {
        continue; // wholly-missing ids fall back to defaultMessage
      }
      for (const failure of missingBranches(sourceSets, compiledBranchSets(compiled))) {
        failures.push(`${msg.id}: ${failure}`);
      }
    }
    expect(failures).toEqual([]);
  });
});
