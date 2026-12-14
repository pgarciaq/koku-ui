import { render, screen } from '@testing-library/react';
import React from 'react';
import { IntlProvider } from 'react-intl';
import { FetchStatus } from 'store/common';

import OptimizationsHcpBadge from './optimizationsHcpBadge';

const mockUseSelector = jest.fn();

jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
  useSelector: (selector: any) => mockUseSelector(selector),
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

describe('OptimizationsHcpBadge', () => {
  beforeEach(() => {
    mockUseSelector.mockImplementation(() => undefined);
  });

  /**
   * `useRosCount` reads four selectors in this order: the cached count, the
   * fallback report, that report's fetch status, and its error. Queue all four
   * so a change to that order fails here by name, instead of quietly feeding a
   * report object into the count slot.
   */
  const mockCachedCount = (count: number) =>
    mockUseSelector
      .mockImplementationOnce(() => count)
      .mockImplementationOnce(() => undefined)
      .mockImplementationOnce(() => FetchStatus.complete)
      .mockImplementationOnce(() => undefined);

  test('renders the HCP recommendation count', () => {
    mockCachedCount(3);

    render(
      <IntlProvider locale="en">
        <OptimizationsHcpBadge cluster="cluster-a" />
      </IntlProvider>
    );

    expect(screen.getByText('3')).toBeTruthy();
  });

  test('renders nothing when count is zero', () => {
    mockCachedCount(0);

    const { container } = render(
      <IntlProvider locale="en">
        <OptimizationsHcpBadge cluster="cluster-a" />
      </IntlProvider>
    );

    expect(container.textContent).toBe('');
  });
});
