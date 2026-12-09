import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { IntlProvider } from 'react-intl';
import { Interval, OptimizationType } from 'utils/commonTypes';

import { clearRecommendationTermSettingsCache } from 'hooks/useRecommendationTermOptions';

import { OptimizationsOcpBreakdownToolbar } from './optimizationsOcpBreakdownToolbar';

jest.mock('api/ros/termSettings', () => ({
  fetchRecommendationTermSettings: jest.fn(),
}));

jest.mock('routes/components/perspective/perspectiveSelect', () => ({
  PerspectiveSelect: ({ currentItem, onSelect, options }: any) => (
    <div>
      <span data-testid={`current-${currentItem}`}>{currentItem}</span>
      {options.map((option: any) => (
        <div key={option.value}>
          <button type="button" onClick={() => onSelect?.(option.value)}>
            {option.value}
          </button>
          <span data-testid={`label-${option.value}`}>
            {typeof option.label === 'string' ? option.label : option.label?.defaultMessage}
          </span>
        </div>
      ))}
    </div>
  ),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { fetchRecommendationTermSettings } = require('api/ros/termSettings');
const mockFetch = fetchRecommendationTermSettings as jest.Mock;

const renderToolbar = () =>
  render(
    <IntlProvider locale="en">
      <OptimizationsOcpBreakdownToolbar
        currentInterval={Interval.short_term}
        onIntervalSelect={jest.fn()}
        onOptimizationTypeSelect={jest.fn()}
        optimizationType={OptimizationType.performance}
      />
    </IntlProvider>
  );

describe('OptimizationsOcpBreakdownToolbar', () => {
  beforeEach(() => {
    clearRecommendationTermSettingsCache();
    mockFetch.mockReset();
  });

  test('fires interval and optimization type handlers', () => {
    mockFetch.mockReturnValue(new Promise(() => {}));
    const onIntervalSelect = jest.fn();
    const onOptimizationTypeSelect = jest.fn();

    render(
      <IntlProvider locale="en">
        <OptimizationsOcpBreakdownToolbar
          currentInterval={Interval.short_term}
          onIntervalSelect={onIntervalSelect}
          onOptimizationTypeSelect={onOptimizationTypeSelect}
          optimizationType={OptimizationType.performance}
        />
      </IntlProvider>
    );

    expect(screen.getByTestId(`current-${Interval.short_term}`)).toBeInTheDocument();
    expect(screen.getByTestId(`current-${OptimizationType.performance}`)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: OptimizationType.cost }));
    expect(onOptimizationTypeSelect).toHaveBeenCalledWith(OptimizationType.cost);

    fireEvent.click(screen.getByRole('button', { name: Interval.medium_term }));
    expect(onIntervalSelect).toHaveBeenCalledWith(Interval.medium_term);
  });

  // #1153: this dropdown kept the container family's fixed 24h / 7d / 15d while
  // the optimizations list toolbar beside it labelled its terms from
  // /settings/container/terms (#1149), so an org override showed two labels for
  // the same term. Mutation: drop the settings path and return the fixed
  // CONTAINER_TERM_OPTIONS — the override labels below disappear.
  test('labels each term by the container settings, not the fixed strings', async () => {
    mockFetch.mockResolvedValue({
      data: {
        recommendation_type: 'container',
        terms: [
          { name: 'short', window_days: 3, min_data_days: 1 },
          { name: 'medium', window_days: 10, min_data_days: 3 },
          { name: 'long', window_days: 20, min_data_days: 7 },
        ],
      },
    });

    renderToolbar();

    await waitFor(() =>
      expect(screen.getByTestId(`label-${Interval.medium_term}`)).toHaveTextContent('Last 10 days')
    );
    expect(screen.getByTestId(`label-${Interval.short_term}`)).toHaveTextContent('Last 3 days');
    expect(screen.getByTestId(`label-${Interval.long_term}`)).toHaveTextContent('Last 20 days');
  });

  test('keeps the shipped container strings when settings serve 1 / 7 / 15', async () => {
    mockFetch.mockResolvedValue({
      data: {
        recommendation_type: 'container',
        terms: [
          { name: 'short', window_days: 1, min_data_days: 1 },
          { name: 'medium', window_days: 7, min_data_days: 3 },
          { name: 'long', window_days: 15, min_data_days: 7 },
        ],
      },
    });

    renderToolbar();

    await waitFor(() =>
      expect(screen.getByTestId(`label-${Interval.medium_term}`)).toHaveTextContent('Last 7 days (168h)')
    );
    expect(screen.getByTestId(`label-${Interval.short_term}`)).toHaveTextContent('Last 24 hrs (24h)');
    expect(screen.getByTestId(`label-${Interval.long_term}`)).toHaveTextContent('Last 15 days (360h)');
  });
});
