import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { IntlProvider } from 'react-intl';
import { Interval, OptimizationType } from 'utils/commonTypes';

import { clearRecommendationTermSettingsCache } from 'hooks/useRecommendationTermOptions';

import { OptimizationsBreakdownUtilization } from './optimizationsBreakdownUtilization';

jest.mock('./optimizationsBreakdownChart', () => ({
  OptimizationsBreakdownChart: ({ name, requestData, limitData, usageData }) => (
    <div
      data-testid={name}
      data-request-amount={String(requestData?.[1]?.y ?? '')}
      data-limit-amount={String(limitData?.[1]?.y ?? '')}
      data-usage-points={String(usageData?.length ?? '')}
    />
  ),
}));

jest.mock('api/ros/termSettings', () => ({
  fetchRecommendationTermSettings: jest.fn(),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { fetchRecommendationTermSettings } = require('api/ros/termSettings');
const mockFetchTermSettings = fetchRecommendationTermSettings as jest.Mock;

const wrapper = ({ children }) => <IntlProvider locale="en">{children}</IntlProvider>;

const amount = (n: number, format = 'cores') => ({ amount: n, format });

const plotsBucket = {
  cpuUsage: { p50: 0.2, p95: 0.4, p99: 0.5, max: 0.6, format: 'cores' },
  memoryUsage: { p50: 1, p95: 2, p99: 2, max: 3, format: 'GiB' },
};

const recommendationsWithPeakHours = {
  monitoring_end_time: '2026-08-01T00:00:00Z',
  recommendation_terms: {
    short_term: {
      plots: { plots_data: { '2026-08-01T00:00:00Z': plotsBucket } },
      business_hours_plots: { plots_data: { '2026-08-01T09:00:00Z': plotsBucket } },
      recommendation_engines: {
        cost: {
          config: {
            requests: { cpu: amount(1), memory: amount(4, 'GiB') },
            limits: { cpu: amount(2), memory: amount(8, 'GiB') },
          },
          variation: {
            requests: { cpu: {}, memory: {} },
            limits: { cpu: {}, memory: {} },
          },
          business_hours: {
            requests: { cpu: amount(3), memory: amount(6, 'GiB') },
            limits: { cpu: amount(4), memory: amount(12, 'GiB') },
          },
        },
      },
    },
  },
};

const renderUtilization = (
  recommendations: Record<string, unknown> = recommendationsWithPeakHours,
  currentInterval: Interval = Interval.short_term
) =>
  render(
    <OptimizationsBreakdownUtilization
      currentInterval={currentInterval as any}
      optimizationType={OptimizationType.cost}
      recommendations={recommendations as any}
    />,
    { wrapper }
  );

describe('OptimizationsBreakdownUtilization', () => {
  beforeEach(() => {
    clearRecommendationTermSettingsCache();
    mockFetchTermSettings.mockReset();
    // A pending fetch keeps every existing case on the shipped fallback axis.
    mockFetchTermSettings.mockReturnValue(new Promise(() => {}));
  });

  it('keeps 24×7 request/limit on the all-hours charts', () => {
    renderUtilization();
    const cpu = screen.getByTestId('utilization-cpuUsage');
    expect(cpu).toHaveAttribute('data-request-amount', '1');
    expect(cpu).toHaveAttribute('data-limit-amount', '2');
  });

  it('renders Peak hours charts with BH request/limit when sizing and plots are present', () => {
    renderUtilization();
    expect(screen.getByTestId('utilization-peak-hours')).toBeInTheDocument();
    expect(screen.getByTestId('peak-hours-chart-caption')).toHaveTextContent(
      'This series excludes hours outside the office window'
    );
    const cpu = screen.getByTestId('utilization-peak-hours-cpuUsage');
    expect(cpu).toHaveAttribute('data-request-amount', '3');
    expect(cpu).toHaveAttribute('data-limit-amount', '4');
    const memory = screen.getByTestId('utilization-peak-hours-memoryUsage');
    expect(memory).toHaveAttribute('data-request-amount', '6');
    expect(memory).toHaveAttribute('data-limit-amount', '12');
  });

  it('hides Peak hours charts when the nest is reason-only', () => {
    renderUtilization({
      ...recommendationsWithPeakHours,
      recommendation_terms: {
        short_term: {
          ...recommendationsWithPeakHours.recommendation_terms.short_term,
          recommendation_engines: {
            cost: {
              ...recommendationsWithPeakHours.recommendation_terms.short_term.recommendation_engines.cost,
              business_hours: { reason: 'Insufficient business-hours data for this term' },
            },
          },
        },
      },
    });
    expect(screen.queryByTestId('utilization-peak-hours')).not.toBeInTheDocument();
    expect(screen.getByTestId('utilization-cpuUsage')).toBeInTheDocument();
  });

  it('hides Peak hours charts when BH plots are empty', () => {
    renderUtilization({
      ...recommendationsWithPeakHours,
      recommendation_terms: {
        short_term: {
          ...recommendationsWithPeakHours.recommendation_terms.short_term,
          business_hours_plots: undefined,
        },
      },
    });
    expect(screen.queryByTestId('utilization-peak-hours')).not.toBeInTheDocument();
  });

  it('hides Peak hours charts when BH plots_data is an empty object', () => {
    renderUtilization({
      ...recommendationsWithPeakHours,
      recommendation_terms: {
        short_term: {
          ...recommendationsWithPeakHours.recommendation_terms.short_term,
          business_hours_plots: { plots_data: {} },
        },
      },
    });
    expect(screen.queryByTestId('utilization-peak-hours')).not.toBeInTheDocument();
  });

  // #1153: the empty axis was built from the container family's literals —
  // `for (let day = long_term ? 15 : 7; …)` — so a term whose window an org had
  // widened drew the old number of day slots. Mutation: restore that loop and
  // the medium term below renders 7 points instead of its settings' 10.
  it('draws the empty axis over the term window the settings serve', async () => {
    mockFetchTermSettings.mockResolvedValue({
      data: {
        recommendation_type: 'container',
        terms: [
          { name: 'short', window_days: 1, min_data_days: 1 },
          { name: 'medium', window_days: 10, min_data_days: 3 },
          { name: 'long', window_days: 20, min_data_days: 7 },
        ],
      },
    });

    renderUtilization(
      {
        monitoring_end_time: '2026-08-01T00:00:00Z',
        recommendation_terms: {
          medium_term: {
            recommendation_engines: {
              cost: {
                config: {
                  requests: { cpu: amount(1), memory: amount(4, 'GiB') },
                  limits: { cpu: amount(2), memory: amount(8, 'GiB') },
                },
              },
            },
          },
        },
      },
      Interval.medium_term
    );

    await waitFor(() =>
      expect(screen.getByTestId('utilization-cpuUsage')).toHaveAttribute('data-usage-points', '10')
    );
  });
});
