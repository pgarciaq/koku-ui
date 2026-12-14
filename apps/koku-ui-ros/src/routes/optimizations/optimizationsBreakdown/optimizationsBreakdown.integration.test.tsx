import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { IntlProvider } from 'react-intl';
import { FetchStatus } from 'store/common';
import { Interval, OptimizationType } from 'utils/commonTypes';

import { data } from './data';
import OptimizationsBreakdown from './optimizationsBreakdown';

const queryStateName = 'optimizationsDetailsState';
// useBreakdownProjection reads `term`/`engine` from the list page's navigation
// state (the pre-projection keys were `interval`/`optimizationType`).
const mockLocation = {
  search: '?id=test-id',
  state: {
    [queryStateName]: {
      term: Interval.medium_term,
      engine: OptimizationType.performance,
    },
  },
};

const mockReport = {
  recommendations: data.data[0].recommendations,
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

jest.mock('components/featureToggle', () => ({
  useIsBoxPlotToggleEnabled: () => false,
  useIsNamespaceToggleEnabled: () => true,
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

// The projection refactor moved term/engine off the breadcrumb header and onto
// the configuration card, so that card is where the route-state sync is observed.
jest.mock('./optimizationsBreakdownHeader', () => ({
  OptimizationsBreakdownHeader: () => null,
}));

jest.mock('./optimizationsBreakdownConfiguration', () => ({
  OptimizationsBreakdownConfiguration: ({ currentInterval, optimizationType }: any) => (
    <div>
      <span data-testid="configuration-interval">{currentInterval}</span>
      <span data-testid="configuration-optimization-type">{optimizationType}</span>
    </div>
  ),
}));

jest.mock('./optimizationsBreakdownUtilization', () => ({
  OptimizationsBreakdownUtilization: () => null,
}));

describe('OptimizationsBreakdown', () => {
  beforeEach(() => {
    mockUseSelector
      .mockImplementationOnce(() => mockReport)
      .mockImplementationOnce(() => FetchStatus.complete)
      .mockImplementationOnce(() => undefined);
  });

  test('syncs interval and optimization type from route state after report loads', async () => {
    render(
      <IntlProvider locale="en">
        <OptimizationsBreakdown queryStateName={queryStateName} />
      </IntlProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('configuration-interval')).toHaveTextContent(Interval.medium_term);
    });
    expect(screen.getByTestId('configuration-optimization-type')).toHaveTextContent(OptimizationType.performance);
  });

  // #1037: `fetchRosFailure` marks the fetch `complete` and leaves `byId`
  // untouched, so the page rendered its content against an undefined report —
  // a header with no title and blank metadata instead of an error.
  test('renders the not-found state when the detail fetch 404s', async () => {
    mockUseSelector
      .mockImplementationOnce(() => undefined)
      .mockImplementationOnce(() => FetchStatus.complete)
      .mockImplementationOnce(() => ({ response: { status: 404 } }));

    render(
      <IntlProvider locale="en">
        <OptimizationsBreakdown queryStateName={queryStateName} />
      </IntlProvider>
    );

    expect(await screen.findByText('Recommendation not found')).toBeTruthy();
    expect(screen.queryByTestId('configuration-interval')).toBeNull();
  });

  test('shows the generic error state for a 500 rather than a blank shell', async () => {
    mockUseSelector
      .mockImplementationOnce(() => undefined)
      .mockImplementationOnce(() => FetchStatus.complete)
      .mockImplementationOnce(() => ({ response: { status: 500 } }));

    render(
      <IntlProvider locale="en">
        <OptimizationsBreakdown queryStateName={queryStateName} />
      </IntlProvider>
    );

    expect(await screen.findByText('Oops!')).toBeTruthy();
  });

  // #1201 (V21-LEG1-K3-01): a pasted detail URL has router state empty, so the
  // fetch key used to contain no projection filters and the request served the
  // default projection under the label the URL asked for.
  test('fetches the URL term and engine when the entry has no router state (#1201)', async () => {
    const previousSearch = mockLocation.search;
    const previousState = mockLocation.state;
    mockLocation.search = '?id=test-id&term=long_term&engine=performance';
    mockLocation.state = {};

    const { rosActions } = require('store/ros');
    (rosActions.fetchRosReport as jest.Mock).mockClear();

    try {
      render(
        <IntlProvider locale="en">
          <OptimizationsBreakdown queryStateName={queryStateName} />
        </IntlProvider>
      );

      await waitFor(() => {
        expect(rosActions.fetchRosReport).toHaveBeenCalledWith(
          expect.anything(),
          expect.anything(),
          expect.stringContaining('filter%5Bterm%5D=long_term&filter%5Bengine%5D=performance')
        );
      });
    } finally {
      mockLocation.search = previousSearch;
      mockLocation.state = previousState;
    }
  });
});
