import { act, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { IntlProvider } from 'react-intl';

import { fetchQuotaTrend } from 'api/ros/recommendations';

import { QuotaHeadroomTrend } from './quotaHeadroomTrend';

// The chart itself is stubbed: it renders nothing assertable here and carries no
// ordering logic. The states around it (spinner, empty, chart) are what the
// request-ordering fix has to keep in step.
jest.mock('@patternfly/react-charts/victory', () => ({
  Chart: ({ children }: { children?: React.ReactNode }) => <div data-testid="quota-trend-chart">{children}</div>,
  ChartAxis: () => null,
  ChartGroup: () => null,
  ChartLegend: () => null,
  ChartLine: () => null,
  ChartThemeColor: { blue: 'blue' },
  ChartVoronoiContainer: () => null,
}));

jest.mock('api/ros/recommendations', () => ({
  fetchQuotaTrend: jest.fn(),
}));

jest.mock('routes/components/charts/common/chartUtils', () => ({
  getResizeObserver: () => () => undefined,
}));

const mockFetchQuotaTrend = fetchQuotaTrend as jest.MockedFunction<typeof fetchQuotaTrend>;

const wrapper = ({ children }) => <IntlProvider locale="en">{children}</IntlProvider>;

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });
  return { promise, resolve };
};

const entry = { cpu_request_hard_millicores: 1000, cpu_request_used_millicores: 250 };

describe('QuotaHeadroomTrend request ordering (#1062)', () => {
  // #1062: moving to another quota while this one was still loading let the
  // previous quota's response resolve last and paint its headroom under the new
  // quota — here it would replace the new quota's empty state with a chart.
  it('ignores the previous quota’s response when it lands after the new quota', async () => {
    const firstQuota = deferred<any>();
    const secondQuota = deferred<any>();
    mockFetchQuotaTrend.mockReturnValueOnce(firstQuota.promise).mockReturnValueOnce(secondQuota.promise);

    const { rerender } = render(<QuotaHeadroomTrend quotaId="quota-a" />, { wrapper });
    rerender(<QuotaHeadroomTrend quotaId="quota-b" />);
    await waitFor(() => expect(mockFetchQuotaTrend).toHaveBeenCalledWith('quota-b'));

    await act(async () => {
      secondQuota.resolve({ data: { data: [] } });
    });
    expect(await screen.findByText('No quota trend data available for this period')).toBeInTheDocument();

    // The older quota still had data; it must not repaint the newer quota's page.
    await act(async () => {
      firstQuota.resolve({ data: { data: [entry] } });
    });

    expect(screen.queryByTestId('quota-trend-chart')).toBeNull();
    expect(screen.queryByText('No quota trend data available for this period')).toBeInTheDocument();
  });
});
