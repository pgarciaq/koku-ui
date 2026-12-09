import { render, screen } from '@testing-library/react';
import { useVmHourlyActivity } from 'hooks/useVmHourlyActivity';
import React from 'react';
import { IntlProvider } from 'react-intl';
import { FetchStatus } from 'store/common';

import { VmVisualInsightsSection } from './vmVisualInsightsSection';

jest.mock('routes/components/charts/common/chartUtils', () => ({
  getResizeObserver: jest.fn(() => jest.fn()),
}));

jest.mock('hooks/useVmHourlyActivity', () => ({
  useVmHourlyActivity: jest.fn(),
}));

const mockedUseVmHourlyActivity = useVmHourlyActivity as jest.Mock;

const wrapper = ({ children }) => <IntlProvider locale="en">{children}</IntlProvider>;

const bhDigest = {
  bucket_date: '2026-06-15',
  cpu_usage_p95_mc: 2500,
  mem_usage_p95_kib: 2097152,
  sample_count: 9,
};

const hourlyRow = {
  report_date: '2026-12-08',
  hour: 3,
  cpu_usage_p95_mc: 900,
  mem_usage_p95_kib: 4096,
  sample_count: 4,
  disk_read_iops_p95: 0,
  disk_write_iops_p95: 0,
};

const hourlyMeta = {
  count: 1,
  days: 30,
  window_start: '2026-11-08',
  window_end: '2026-12-08',
  latest_report_date: '2026-12-08',
  stale: false,
};

// The hourly section is only rendered when the entity identifies itself; every
// case below passes the same identity so the assertions are about the hook and
// its result, not about the section's visibility rule.
const hmIdentity = {
  clusterUuid: 'cluster-1',
  namespace: 'production',
  vmName: 'web-server-linux-01',
};

describe('VmVisualInsightsSection', () => {
  beforeEach(() => {
    mockedUseVmHourlyActivity.mockReturnValue({
      data: { meta: hourlyMeta, data: [hourlyRow] },
      fetchStatus: FetchStatus.complete,
      error: undefined,
    });
  });

  it('renders Peak hours usage when sizing and BH digests are present', () => {
    render(
      <VmVisualInsightsSection
        dailyDigestsBusinessHours={[bhDigest]}
        peakHoursMemoryGib={8}
        peakHoursVcpu={4}
        showPeakHoursCharts
      />,
      { wrapper }
    );
    expect(screen.getByTestId('vm-peak-hours-usage')).toBeInTheDocument();
    expect(screen.getByTestId('peak-hours-chart-caption')).toBeInTheDocument();
  });

  it('hides Peak hours usage when nest is reason-only', () => {
    const { container } = render(
      <VmVisualInsightsSection
        dailyDigestsBusinessHours={[bhDigest]}
        showPeakHoursCharts={false}
      />,
      { wrapper }
    );
    expect(container.innerHTML).toBe('');
    expect(screen.queryByTestId('vm-peak-hours-usage')).not.toBeInTheDocument();
  });

  it('does not overlay Peak hours rec on all-hours utilization', () => {
    render(
      <VmVisualInsightsSection
        dailyDigests={[bhDigest]}
        dailyDigestsBusinessHours={[bhDigest]}
        peakHoursVcpu={4}
        recommended={{ vcpu: 2, memory_gib: 4 }}
        current={{ vcpu: 8, memory_gib: 16 }}
        showPeakHoursCharts
      />,
      { wrapper }
    );
    expect(screen.getByTestId('vm-peak-hours-usage')).toBeInTheDocument();
    expect(screen.getByTestId('vm-utilization-trend-cpu')).toBeInTheDocument();
    expect(screen.getByTestId('vm-peak-hours-trend-cpu')).toBeInTheDocument();
    const peakHoursSection = screen.getByTestId('vm-peak-hours-usage');
    expect(peakHoursSection.contains(screen.getByTestId('vm-utilization-trend-cpu'))).toBe(false);
    expect(peakHoursSection.contains(screen.getByTestId('vm-peak-hours-trend-cpu'))).toBe(true);
  });

  // #1147: the section used to send a hard-coded `days: 14`, which narrowed a
  // long_term 30-day evidence window to two weeks and ignored the term the user
  // selected. The window is now the backend's to resolve from the term.
  //
  // Mutation: restore `days: 14` in hourlyParams — the recorded argument gains
  // days and the assertion on the term request fails.
  it('asks the hourly hook for the selected term and no fixed day count', () => {
    render(<VmVisualInsightsSection {...hmIdentity} term="long_term" />, { wrapper });

    expect(mockedUseVmHourlyActivity).toHaveBeenCalledWith({
      cluster_uuid: 'cluster-1',
      namespace: 'production',
      vm_name: 'web-server-linux-01',
      term: 'long_term',
    });
    expect(mockedUseVmHourlyActivity.mock.calls[0][0]).not.toHaveProperty('days');
  });

  // A window re-anchored to the VM's newest report_date is not the last two
  // weeks, and presenting it as such would misdate every cell. The section must
  // name the window it is showing.
  //
  // Mutation: drop the stale caption block — this test finds no caption.
  it('captions a re-anchored window instead of presenting it as current', () => {
    mockedUseVmHourlyActivity.mockReturnValue({
      data: {
        meta: { ...hourlyMeta, stale: true, window_start: '2026-10-25', window_end: '2026-11-24' },
        data: [{ ...hourlyRow, report_date: '2026-11-24' }],
      },
      fetchStatus: FetchStatus.complete,
      error: undefined,
    });

    render(<VmVisualInsightsSection {...hmIdentity} />, { wrapper });

    const caption = screen.getByTestId('vm-hourly-activity-stale-window');
    expect(caption.textContent).toContain('2026-11-24');
    expect(caption.textContent).toContain('2026-10-25');
  });

  // A failed fetch used to fall through to the heatmap's empty state, which
  // says "no hourly data" — the same words as a cluster that reports no hourly
  // metrics. The two must not be confused.
  //
  // Mutation: drop the hourlyError branch — the error testid disappears and the
  // empty-state heatmap renders instead.
  it('renders an error instead of the empty heatmap when the fetch fails', () => {
    mockedUseVmHourlyActivity.mockReturnValue({
      data: undefined,
      fetchStatus: FetchStatus.none,
      error: 'network down',
    });

    render(<VmVisualInsightsSection {...hmIdentity} />, { wrapper });

    expect(screen.getByTestId('vm-hourly-activity-error')).toBeInTheDocument();
    expect(screen.getByText('Unable to load hourly activity data')).toBeInTheDocument();
    expect(screen.queryByText(/No hourly activity data available/)).not.toBeInTheDocument();
  });
});
