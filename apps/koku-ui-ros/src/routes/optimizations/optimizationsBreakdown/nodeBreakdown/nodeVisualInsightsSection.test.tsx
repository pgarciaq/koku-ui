import { render, screen } from '@testing-library/react';
import { useNodeHourlyUtilization } from 'hooks/useNodeHourlyUtilization';
import React from 'react';
import { IntlProvider } from 'react-intl';
import { FetchStatus } from 'store/common';

jest.mock('routes/components/charts/common/chartUtils', () => ({
  getResizeObserver: jest.fn(() => jest.fn()),
}));

jest.mock('hooks/useNodeHourlyUtilization', () => ({
  useNodeHourlyUtilization: jest.fn(),
}));

import { NodeVisualInsightsSection } from './nodeVisualInsightsSection';

const mockedUseNodeHourlyUtilization = useNodeHourlyUtilization as jest.Mock;

const wrapper = ({ children }) => <IntlProvider locale="en">{children}</IntlProvider>;

const hourlyRow = {
  report_date: '2026-12-08',
  hour: 3,
  cpu_usage_p95_mc: 900,
  mem_usage_p95_kib: 4096,
  sample_count: 4,
  max_pod_count: 12,
};

const hourlyMeta = {
  count: 1,
  days: 15,
  window_start: '2026-11-23',
  window_end: '2026-12-08',
  latest_report_date: '2026-12-08',
  stale: false,
};

// Identity the hourly heatmap needs to render at all.
const hmIdentity = { clusterUuid: 'cluster-1', nodeName: 'node-ros-A' };

describe('NodeVisualInsightsSection', () => {
  beforeEach(() => {
    mockedUseNodeHourlyUtilization.mockReturnValue({
      data: { meta: hourlyMeta, data: [hourlyRow] },
      fetchStatus: FetchStatus.complete,
      error: undefined,
    });
  });

  it('renders the Visual Insights card with valid data', () => {
    render(<NodeVisualInsightsSection podCapacity={110} podCount={88} lastReported="2026-06-15" />, { wrapper });
    expect(screen.getByText('Visual Insights')).toBeTruthy();
    expect(screen.getByRole('table', { name: /Pod Scheduling Headroom/i })).toBeTruthy();
  });

  it('does not render when podCapacity is 0', () => {
    const { container } = render(<NodeVisualInsightsSection podCapacity={0} podCount={5} />, { wrapper });
    expect(container.innerHTML).toBe('');
  });

  it('does not render when podCapacity is negative', () => {
    const { container } = render(<NodeVisualInsightsSection podCapacity={-1} podCount={5} />, { wrapper });
    expect(container.innerHTML).toBe('');
  });

  it('renders gauge when podCount is 0 (empty node)', () => {
    render(<NodeVisualInsightsSection podCapacity={110} podCount={0} />, { wrapper });
    expect(screen.getByText('Visual Insights')).toBeTruthy();
    const table = screen.getByRole('table', { name: /Pod Scheduling Headroom/i });
    expect(table.textContent).toContain('0% scheduled');
  });

  it('renders Peak hours usage when sizing and BH digests are present', () => {
    render(
      <NodeVisualInsightsSection
        dailyDigestsBusinessHours={[
          {
            bucket_date: '2026-06-15',
            cpu_usage_p50_mc: 2000,
            cpu_usage_p95_mc: 4000,
            mem_usage_p50_kib: 1048576,
            mem_usage_p95_kib: 2097152,
            max_cpu_allocatable_mc: 8000,
            max_mem_allocatable_kib: 8388608,
            max_cpu_requests_mc: 0,
            max_mem_requests_kib: 0,
          },
        ]}
        peakHoursCpuCores={4}
        peakHoursMemoryGib={8}
        podCapacity={0}
        podCount={0}
        showPeakHoursCharts
      />,
      { wrapper }
    );
    expect(screen.getByTestId('node-peak-hours-usage')).toBeInTheDocument();
    expect(screen.getByTestId('peak-hours-chart-caption')).toBeInTheDocument();
  });

  it('hides Peak hours usage when nest is reason-only', () => {
    const { container } = render(
      <NodeVisualInsightsSection
        dailyDigestsBusinessHours={[
          {
            bucket_date: '2026-06-15',
            cpu_usage_p50_mc: 2000,
            cpu_usage_p95_mc: 4000,
            mem_usage_p50_kib: 1048576,
            mem_usage_p95_kib: 2097152,
            max_cpu_allocatable_mc: 8000,
            max_mem_allocatable_kib: 8388608,
            max_cpu_requests_mc: 0,
            max_mem_requests_kib: 0,
          },
        ]}
        podCapacity={0}
        podCount={0}
        showPeakHoursCharts={false}
      />,
      { wrapper }
    );
    expect(container.innerHTML).toBe('');
  });

  // #1147: the section used to send a hard-coded `days: 14`, ignoring the term
  // whose evidence window the recommendation covers.
  //
  // Mutation: restore `days: 14` in hourlyParams — the recorded argument gains
  // days and the assertion on the term request fails.
  it('asks the hourly hook for the selected term and no fixed day count', () => {
    render(<NodeVisualInsightsSection {...hmIdentity} podCapacity={110} podCount={88} term="long_term" />, {
      wrapper,
    });

    expect(mockedUseNodeHourlyUtilization).toHaveBeenCalledWith({
      cluster_uuid: 'cluster-1',
      node_name: 'node-ros-A',
      term: 'long_term',
    });
    expect(mockedUseNodeHourlyUtilization.mock.calls[0][0]).not.toHaveProperty('days');
  });

  // A window re-anchored to the node's newest report_date is not the last two
  // weeks; the section must name the window it is showing.
  //
  // Mutation: drop the stale caption block — this test finds no caption.
  it('captions a re-anchored window instead of presenting it as current', () => {
    mockedUseNodeHourlyUtilization.mockReturnValue({
      data: {
        meta: { ...hourlyMeta, stale: true, window_start: '2026-10-25', window_end: '2026-11-24' },
        data: [{ ...hourlyRow, report_date: '2026-11-24' }],
      },
      fetchStatus: FetchStatus.complete,
      error: undefined,
    });

    render(<NodeVisualInsightsSection {...hmIdentity} podCapacity={110} podCount={88} />, { wrapper });

    const caption = screen.getByTestId('node-hourly-utilization-stale-window');
    expect(caption.textContent).toContain('2026-11-24');
    expect(caption.textContent).toContain('2026-10-25');
  });

  // A failed fetch must not read as "this node reports no hourly metrics".
  //
  // Mutation: drop the hourlyError branch — the error testid disappears and the
  // empty-state heatmap renders instead.
  it('renders an error instead of the empty heatmap when the fetch fails', () => {
    mockedUseNodeHourlyUtilization.mockReturnValue({
      data: undefined,
      fetchStatus: FetchStatus.none,
      error: 'network down',
    });

    render(<NodeVisualInsightsSection {...hmIdentity} podCapacity={110} podCount={88} />, { wrapper });

    expect(screen.getByTestId('node-hourly-utilization-error')).toBeInTheDocument();
    expect(screen.getByText('Unable to load hourly activity data')).toBeInTheDocument();
    expect(screen.queryByText(/No hourly activity data available/)).not.toBeInTheDocument();
  });
});
