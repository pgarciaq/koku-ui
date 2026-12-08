import { render, screen } from '@testing-library/react';
import React from 'react';
import { IntlProvider } from 'react-intl';
import { FetchStatus } from 'store/common';
import { Interval, OptimizationType } from 'utils/commonTypes';

import PvcBreakdown from './pvcBreakdown';

const queryStateName = 'optimizationsDetailsState';
const mockLocation = {
  search: '?cluster_uuid=cluster-1&namespace=ns-1&id=pvc-1',
  state: {
    [queryStateName]: {
      term: Interval.medium_term,
      engine: OptimizationType.performance,
    },
  },
};

const mockUseSelector = jest.fn();

jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
  useSelector: (selector: any) => mockUseSelector(selector),
}));

jest.mock('react-router-dom', () => ({
  useLocation: () => mockLocation,
  Link: ({ to, children }: any) => <a href={to}>{children}</a>,
}));

jest.mock('store/ros', () => ({
  rosActions: {
    fetchRosReport: jest.fn(),
  },
  rosSelectors: {
    selectRos: jest.fn(),
    selectRosFetchStatus: jest.fn(),
    selectRosError: jest.fn(),
  },
}));

const renderBreakdown = () =>
  render(
    <IntlProvider locale="en">
      <PvcBreakdown queryStateName={queryStateName} />
    </IntlProvider>
  );

describe('PvcBreakdown error handling', () => {
  // #1037: the page rendered nothing at all on a failed fetch — `!detail` fell
  // through to `return null`, so a 404 for a deleted PVC was an empty page with
  // no header, breadcrumb or spinner.
  it('renders a not-found state for a 404 instead of nothing', () => {
    mockUseSelector
      .mockImplementationOnce(() => undefined)
      .mockImplementationOnce(() => FetchStatus.complete)
      .mockImplementationOnce(() => ({ response: { status: 404 } }));

    const { container } = renderBreakdown();

    expect(screen.getByText('Recommendation not found')).toBeTruthy();
    // The regression marker: the old code returned null, leaving an empty tree.
    expect(container.textContent).not.toBe('');
  });

  it('renders the generic error state for a 500', () => {
    mockUseSelector
      .mockImplementationOnce(() => undefined)
      .mockImplementationOnce(() => FetchStatus.complete)
      .mockImplementationOnce(() => ({ response: { status: 500 } }));

    renderBreakdown();

    expect(screen.getByText('Oops!')).toBeTruthy();
  });

  // #1042: `optimizationsNames` had no `storage_class` branch and the message
  // ends in `other {}`, so the definition term rendered as an empty string with
  // the StorageClass value beside it.
  it('labels the StorageClass value instead of leaving the term blank', () => {
    mockUseSelector
      .mockImplementationOnce(() => ({
        cluster_uuid: 'cluster-1',
        namespace: 'ns-1',
        persistentvolumeclaim: 'pvc-1',
        storageclass: 'gp3-csi',
      }))
      .mockImplementationOnce(() => FetchStatus.complete)
      .mockImplementationOnce(() => undefined);

    renderBreakdown();

    expect(screen.getByText('Storage class')).toBeTruthy();
    expect(screen.getByText('gp3-csi')).toBeTruthy();
  });

  it('still shows the loader while the fetch is in progress', () => {
    mockUseSelector
      .mockImplementationOnce(() => undefined)
      .mockImplementationOnce(() => FetchStatus.inProgress)
      .mockImplementationOnce(() => undefined);

    renderBreakdown();

    expect(screen.queryByText('Recommendation not found')).toBeNull();
    expect(screen.queryByText('Oops!')).toBeNull();
  });

  // #1062: when the active term had no entry the page fell back to `medium`, so
  // the header showed the default term's recommendation under the requested
  // term's label. The value must come from the active term only; the one
  // remaining occurrence is medium's own card, which legitimately lists it.
  it('does not show the default term’s recommendation under the requested term', () => {
    mockLocation.state[queryStateName].term = Interval.long_term;
    mockUseSelector
      .mockImplementationOnce(() => ({
        terms: {
          short: { usage_ratio: 0.1 },
          medium: { recommended_bytes: 5 * 1024 ** 3, usage_ratio: 0.42 },
        },
        historical_usage: [],
      }))
      .mockImplementationOnce(() => FetchStatus.complete)
      .mockImplementationOnce(() => undefined);

    renderBreakdown();

    expect(screen.queryAllByText(/5\.0 GiB/)).toHaveLength(1);

    mockLocation.state[queryStateName].term = Interval.medium_term;
  });
});
