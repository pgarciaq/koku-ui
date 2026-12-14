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

const renderBreakdown = (linkState?: any) =>
  render(
    <IntlProvider locale="en">
      <PvcBreakdown linkState={linkState} queryStateName={queryStateName} />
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

// #1210 (V21-LEG5-UI-B-01): the #1045 fix corrected the origin the HCCM route
// passes down, but the destination was still read from router state only. A
// fresh tab has none, `to={undefined}` resolves to the current pathname, and
// "Back to optimizations" reloaded the detail route without its identity — the
// corrected prop was asserted as passed, never as used (#1045 bypassed).
describe('PvcBreakdown back path on a stateless entry (#1210)', () => {
  const storageList = '/optimizations?tab=storage&sub=pvc';
  const stateWithProjection = mockLocation.state;

  beforeEach(() => {
    // A fresh tab: the URL carries the identity, router state does not.
    mockLocation.state = {};
  });

  afterEach(() => {
    mockLocation.state = stateWithProjection;
  });

  const detailWithoutError = () =>
    mockUseSelector
      .mockImplementationOnce(() => ({
        cluster_uuid: 'cluster-1',
        namespace: 'ns-1',
        persistentvolumeclaim: 'pvc-1',
      }))
      .mockImplementationOnce(() => FetchStatus.complete)
      .mockImplementationOnce(() => undefined);

  it('resolves the back link from the linkState the route always builds', () => {
    detailWithoutError();

    renderBreakdown({ [queryStateName]: { breadcrumbPath: storageList } });

    // A null href is the state-only lookup: React Router resolved
    // `to={undefined}` to the current pathname.
    expect(screen.getByText('Back to optimizations').closest('a')?.getAttribute('href')).toBe(storageList);
  });

  it('keeps the router-state path wherever one exists', () => {
    mockLocation.state = { [queryStateName]: { breadcrumbPath: '/from-router-state' } };
    detailWithoutError();

    renderBreakdown({ [queryStateName]: { breadcrumbPath: storageList } });

    expect(screen.getByText('Back to optimizations').closest('a')?.getAttribute('href')).toBe('/from-router-state');
  });

  it('gives the failed-fetch view the same fallback', () => {
    mockUseSelector
      .mockImplementationOnce(() => undefined)
      .mockImplementationOnce(() => FetchStatus.complete)
      .mockImplementationOnce(() => ({ response: { status: 404 } }));

    renderBreakdown({ [queryStateName]: { breadcrumbPath: storageList } });

    // Pre-fix this link rendered `to="#"`: the error view is the one place a
    // user with a deleted PVC lands, and its only escape went nowhere.
    expect(screen.getByText('Back to optimizations').closest('a')?.getAttribute('href')).toBe(storageList);
  });
});
