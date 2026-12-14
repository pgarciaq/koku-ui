import { render, screen } from '@testing-library/react';
import { intl as defaultIntl } from 'components/i18n';
import React from 'react';

import type { ReportSummaryItemProps } from './reportSummaryItem';
import ReportSummaryItem from './reportSummaryItem';

const props: ReportSummaryItemProps = {
  label: 'Label',
  intl: defaultIntl,
  totalValue: 1000,
  units: 'units',
  value: 100,
  formatOptions: {},
};

test('formats value', () => {
  render(<ReportSummaryItem {...props} />);
  expect(screen.getByText(/label/i)).not.toBeNull();
  // #939: real ICU interpolation. The previous expectation pinned the broken
  // mock's output — raw `{value}` / `{units}` placeholders, the whole `units`
  // select expression as a literal string, and the params JSON appended. What
  // production renders is the message with its values substituted: the cost
  // (100), the units label (empty, because "units" is not a known unit key),
  // and the percentage.
  expect(screen.getByText(/^100\s*\(10 %\)$/)).not.toBeNull();
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('10');
});

test('sets percent to 0 if totalValue is 0', () => {
  render(<ReportSummaryItem {...props} totalValue={0} />);
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0');
});
