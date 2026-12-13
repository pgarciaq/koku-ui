import { render, screen } from '@testing-library/react';
import type { HistoryRow } from 'api/ros/recommendationHistory';
import React from 'react';
import { IntlProvider } from 'react-intl';

import { ContainerHistoryChart, buildHistorySeries, hasAnyRecommendation } from './containerHistoryChart';

jest.mock('routes/components/charts/common/chartUtils', () => ({
  getResizeObserver: jest.fn(() => jest.fn()),
}));

const wrapper = ({ children }) => <IntlProvider locale="en">{children}</IntlProvider>;

// A chart's ariaTitle republishes the visible heading's text so screen readers
// get a name for the graphic. Query the visible one rather than relaxing the
// assertion to getAllByText, which would also pass if the heading disappeared.
const getVisibleText = (text: string) => screen.getAllByText(text).find(el => !el.closest('svg'));

const makeSampleRow = (overrides: Partial<HistoryRow> = {}): HistoryRow => ({
  recorded_at: '2026-06-15T12:00:00Z',
  cluster_uuid: 'cluster-1',
  cluster_alias: 'my-cluster',
  namespace: 'default',
  workload: 'my-app',
  container_name: 'app',
  term: 'short_term',
  engine: 'cost',
  rec_cpu_request_millicores: 250,
  rec_cpu_limit_millicores: 500,
  rec_memory_request_kib: 262144,
  rec_memory_limit_kib: 524288,
  notification_codes: null,
  confidence_level: 0.95,
  ...overrides,
});

describe('ContainerHistoryChart', () => {
  it('renders empty state when data is empty', () => {
    render(<ContainerHistoryChart data={[]} />, { wrapper });
    expect(screen.getByText('No recommendation history available for this container.')).toBeTruthy();
  });

  it('renders chart when data is provided', () => {
    const data = [
      makeSampleRow({ recorded_at: '2026-06-01T12:00:00Z', rec_cpu_request_millicores: 200 }),
      makeSampleRow({ recorded_at: '2026-06-08T12:00:00Z', rec_cpu_request_millicores: 250 }),
      makeSampleRow({ recorded_at: '2026-06-15T12:00:00Z', rec_cpu_request_millicores: 300 }),
    ];
    const { container } = render(<ContainerHistoryChart data={data} />, { wrapper });
    expect(screen.queryByText('No recommendation history available for this container.')).toBeNull();
    expect(getVisibleText('CPU Recommendation Trend')).toBeTruthy();
    expect(getVisibleText('Memory Recommendation Trend')).toBeTruthy();
    expect(container.querySelector('div')).toBeTruthy();
  });

  it('handles null recommendation values gracefully', () => {
    const data = [
      makeSampleRow({
        recorded_at: '2026-06-01T12:00:00Z',
        rec_cpu_request_millicores: null,
        rec_cpu_limit_millicores: null,
        rec_memory_request_kib: null,
        rec_memory_limit_kib: null,
      }),
    ];
    const { container } = render(<ContainerHistoryChart data={data} />, { wrapper });
    expect(container.querySelector('div')).toBeTruthy();
  });

  // #1207 (V21-LEG1-K3-03): rows came back but no recommendation was recorded
  // in any of them. The chart used to render titled axes, legends and an empty
  // plot — indistinguishable from a healthy history with nothing to show.
  it('explains an all-null series instead of drawing blank axes', () => {
    const data = [
      makeSampleRow({
        recorded_at: '2026-06-01T12:00:00Z',
        rec_cpu_request_millicores: null,
        rec_cpu_limit_millicores: null,
        rec_memory_request_kib: null,
        rec_memory_limit_kib: null,
      }),
      makeSampleRow({
        recorded_at: '2026-06-08T12:00:00Z',
        rec_cpu_request_millicores: null,
        rec_cpu_limit_millicores: null,
        rec_memory_request_kib: null,
        rec_memory_limit_kib: null,
      }),
    ];
    render(<ContainerHistoryChart data={data} />, { wrapper });

    expect(screen.getByText('No recommendation values were recorded for this container in this window.')).toBeTruthy();
    // The axes card is what made the old rendering read as a healthy chart.
    expect(screen.queryByText('CPU Recommendation Trend')).toBeNull();
    expect(screen.queryByText('Memory Recommendation Trend')).toBeNull();
    // It is not the "no history at all" state either: rows did arrive.
    expect(screen.queryByText('No recommendation history available for this container.')).toBeNull();
  });

  // The guard must not swallow the #1062 mixed case: one value anywhere in the
  // window is enough to plot, and the empty rows stay gaps. The second row
  // clears every other metric, so only the memory limit can justify the chart.
  it('still draws the chart when only one metric of one row is recorded', () => {
    const data = [
      makeSampleRow({
        recorded_at: '2026-06-01T12:00:00Z',
        rec_cpu_request_millicores: null,
        rec_cpu_limit_millicores: null,
        rec_memory_request_kib: null,
        rec_memory_limit_kib: null,
      }),
      makeSampleRow({
        recorded_at: '2026-06-08T12:00:00Z',
        rec_cpu_request_millicores: null,
        rec_cpu_limit_millicores: null,
        rec_memory_request_kib: null,
        rec_memory_limit_kib: 524288,
      }),
    ];
    render(<ContainerHistoryChart data={data} />, { wrapper });

    expect(getVisibleText('CPU Recommendation Trend')).toBeTruthy();
    expect(getVisibleText('Memory Recommendation Trend')).toBeTruthy();
    expect(screen.queryByText('No recommendation values were recorded for this container in this window.')).toBeNull();
  });

  it('reports whether any row carries a recommendation', () => {
    const nothingRecorded = {
      rec_cpu_request_millicores: null,
      rec_cpu_limit_millicores: null,
      rec_memory_request_kib: null,
      rec_memory_limit_kib: null,
    };
    expect(hasAnyRecommendation([])).toBe(false);
    expect(hasAnyRecommendation([makeSampleRow(nothingRecorded)])).toBe(false);
    // A real zero is a recorded value, not a gap.
    expect(hasAnyRecommendation([makeSampleRow({ ...nothingRecorded, rec_cpu_request_millicores: 0 })])).toBe(true);
    // Each metric on its own is enough, with every other one cleared.
    expect(hasAnyRecommendation([makeSampleRow({ ...nothingRecorded, rec_cpu_limit_millicores: 500 })])).toBe(true);
    expect(hasAnyRecommendation([makeSampleRow({ ...nothingRecorded, rec_memory_request_kib: 262144 })])).toBe(true);
    expect(hasAnyRecommendation([makeSampleRow({ ...nothingRecorded, rec_memory_limit_kib: 524288 })])).toBe(true);
  });

  // #1062: `?? 0` turned a row with no recommendation into a zero point, so the
  // line drew a drop to zero that never happened. A gap is the honest series;
  // a real 0 must still plot as 0.
  it('leaves a gap where a row has no recommendation, and plots a real zero as zero', () => {
    const series = buildHistorySeries([
      makeSampleRow({ recorded_at: '2026-06-01T12:00:00Z' }),
      makeSampleRow({
        recorded_at: '2026-06-08T12:00:00Z',
        rec_cpu_request_millicores: null,
        rec_memory_limit_kib: null,
      }),
    ]);

    expect(series.cpuRequest.map(point => point.y)).toEqual([250, null]);
    expect(series.memLimit.map(point => point.y)).toEqual([512, null]);

    const zero = buildHistorySeries([makeSampleRow({ rec_cpu_request_millicores: 0 })]);
    expect(zero.cpuRequest[0].y).toBe(0);
  });
});
