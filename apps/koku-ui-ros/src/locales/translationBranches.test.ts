import catalog from '../../locales/data.json';

import messages from './messages';

// The branch comparison shared by `scripts/checkTranslations.js` (#1063) and
// keyed by argument + nesting path (#1211).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { branchSets, compiledBranchSets, missingBranches } = require('../../../../scripts/translation-branches.js');

const compiledCatalog = (catalog as { en: Record<string, unknown> }).en;

describe('ICU branch comparison', () => {
  it('returns one entry per select/plural construct, not one merged set', () => {
    const sets = branchSets(
      'After {minDays, plural, one {# day} other {# days}} and {currentDays, plural, one {# day} other {# days}}.'
    );
    expect(sets).toEqual([
      { arg: 'minDays', path: [], branches: ['one', 'other'] },
      { arg: 'currentDays', path: [], branches: ['one', 'other'] },
    ]);
  });

  it('carries the option chain a nested construct sits under', () => {
    const sets = branchSets('{a, select, x {{b, plural, one {#} other {#}}} other {none}}');
    expect(sets).toEqual([
      { arg: 'a', path: [], branches: ['other', 'x'] },
      { arg: 'b', path: ['x'], branches: ['one', 'other'] },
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

  // #1211: two constructs of different arguments swap their branches. Overlap
  // matching credited `a`'s lost `=0` to `b`'s construct and certified both.
  it('fails when two surviving arguments swap their branches', () => {
    const source = branchSets('{a, plural, =0 {none} other {some}} and {b, plural, one {# thing} other {# things}}');
    const compiled = compiledBranchSets([
      { type: 6, value: 'a', options: { one: { value: [] }, other: { value: [] } } },
      { type: 6, value: 'b', options: { '=0': { value: [] }, other: { value: [] } } },
    ]);
    const failures = missingBranches(source, compiled);
    expect(failures).toHaveLength(2);
    expect(failures[0]).toContain("argument 'a'");
    expect(failures[0]).toContain("'=0'");
    expect(failures[0]).toContain("appears under argument 'b'");
    expect(failures[1]).toContain("argument 'b'");
    expect(failures[1]).toContain("'one'");
  });

  // #1211: the same argument used twice is still paired per construct. Here the
  // catalog swapped `b`'s two constructs; without the nesting path the greedy
  // overlap match credits each one to the other and certifies both.
  it('pairs nested constructs by their option chain, not by branch overlap', () => {
    const source = branchSets(
      '{a, select, x {{b, plural, one {#} other {#}}} other {{b, plural, =0 {none} other {#}}}}'
    );
    const compiled = compiledBranchSets([
      {
        type: 5,
        value: 'a',
        options: {
          x: { value: [{ type: 6, value: 'b', options: { '=0': { value: [] }, other: { value: [] } } }] },
          other: { value: [{ type: 6, value: 'b', options: { one: { value: [] }, other: { value: [] } } }] },
        },
      },
    ]);
    const failures = missingBranches(source, compiled);
    expect(failures).toHaveLength(2);
    expect(failures[0]).toContain("argument 'b'");
    expect(failures[0]).toContain('under {x}');
    expect(failures[0]).toContain("'one'");
    expect(failures[1]).toContain('under {other}');
    expect(failures[1]).toContain("'=0'");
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
        // #1211: a catalog that dropped a whole message falls back to the
        // English defaultMessage at runtime, so every translator locale loses
        // the string. The gate must not skip it.
        failures.push(`${msg.id}: missing from locales/data.json`);
        continue;
      }
      for (const failure of missingBranches(sourceSets, compiledBranchSets(compiled))) {
        failures.push(`${msg.id}: ${failure}`);
      }
    }
    expect(failures).toEqual([]);
  });
});
