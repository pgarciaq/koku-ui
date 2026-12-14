import { createIntl } from 'react-intl';

import catalog from '../../locales/data.json';

import messages from './messages';

type AstNode = { type: number; value: unknown };

describe('optimizationsValue renders the same number the same way (#1064)', () => {
  // `src/__mocks__/react-intl.ts` returns one instance that formats descriptor
  // defaultMessages (it cannot see a messages map), so this validates
  // messages.ts; the catalog is asserted structurally below.
  const intl = createIntl({ locale: 'en' });
  const format = (count: number) =>
    intl.formatMessage(messages.optimizationsValue, { count, value: '8', units: 'GiB' });

  // Two call sites pick the branch by hand: `count: 0` in the breakdown
  // configuration and `count: 1` in the table column formatter. The `other`
  // branch used to omit the separator, so the same 8 GiB read "8GiB" on one
  // page and "8 GiB" on the other.
  it('separates value and units with a space for count 0', () => {
    expect(format(0)).toBe('8 GiB');
  });

  it('separates value and units with a space for count 1', () => {
    expect(format(1)).toBe('8 GiB');
  });

  it('does not depend on which branch the call site selects', () => {
    expect(format(0)).toBe(format(1));
  });

  // The UI formats against locales/data.json, not messages.ts, and the branch
  // check in translationBranches.test.ts compares branch *names* only — a
  // catalog that lost the separator would still pass it.
  it('carries the separator into the compiled catalog', () => {
    const plural = ((catalog as { en: Record<string, AstNode[]> }).en.optimizationsValue ?? [])[0];
    const branches = (plural as unknown as { options: Record<string, { value: AstNode[] }> }).options;

    for (const branch of ['=1', 'other']) {
      const nodes = branches[branch].value;
      const separators = nodes.filter(node => node.type === 0 && node.value === ' ');
      expect({ branch, separators: separators.length }).toEqual({ branch, separators: 1 });
    }
  });
});
