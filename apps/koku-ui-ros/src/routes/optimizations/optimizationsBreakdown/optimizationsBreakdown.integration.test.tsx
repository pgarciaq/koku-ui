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
});
