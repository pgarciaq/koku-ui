import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { IntlProvider } from 'react-intl';

import type { PVCQualityRow, QualityRow, QualitySummary } from 'api/ros/quality';
import { fetchPVCQualityMetrics, fetchQualityMetrics, fetchQualitySummary } from 'api/ros/quality';

import { QualityDashboard } from './qualityDashboard';

// #1039: the KPI cards used to reduce whichever page the table happened to
// show, so paging or re-sorting rewrote them. They now render the server-side
// period aggregate. These tests pin that: two pages with different row values
// must leave the header untouched, and the summary must not be refetched when
// only the page changes.
//
// The Victory charts are stubbed — they crash on a synchronous jsdom mount and
// carry no logic of their own (all shaping lives in qualitySeries, covered by
// qualitySeries.test.ts).
jest.mock('./qualityCharts', () => ({
  QualityCharts: ({ buckets }: { buckets: unknown[] }) => (
    <div data-testid="quality-charts">{buckets.length}</div>
  ),
}));

jest.mock('./qualityToolbar', () => ({
  QualityToolbar: () => <div data-testid="quality-toolbar" />,
}));

jest.mock('api/ros/quality', () => ({
  fetchGPUMIGQualityMetrics: jest.fn(),
  fetchPVCQualityMetrics: jest.fn(),
  fetchQualityMetrics: jest.fn(),
  fetchQualitySummary: jest.fn(),
  fetchSnapshotQualityMetrics: jest.fn(),
  fetchVMQualityMetrics: jest.fn(),
}));

const pageARows: QualityRow[] = [
  {
    measured_at: '2026-04-02T00:00:00Z',
    cluster_uuid: 'cluster-a',
    cluster_alias: 'cluster-a',
    namespace: 'ns-a',
    workload: 'wl-a',
    container_name: 'ctr-a',
    engine: 'cost',
    stability_pct: 0.1,
    adoption_detected: false,
    oom_events_after_rec: 9,
    recommendation_age_hours: 24,
  },
];

// The other page: wildly different rows. If the header ever reads them again,
// every assertion below flips.
const pageBRows: QualityRow[] = [
  {
    ...pageARows[0],
    measured_at: '2026-04-01T00:00:00Z',
    container_name: 'ctr-b',
    stability_pct: 0.9,
    adoption_detected: true,
    oom_events_after_rec: 0,
  },
];

const periodSummary: QualitySummary = {
  recommendation_count: 120,
  stability_pct: 0.72,
  adoption_pct: 0.4,
  oom_events_total: 13,
  buckets: [
    { date: '2026-04-01', recommendation_count: 60, stability_pct: 0.6, adoption_pct: 0.3, oom_events_total: 5 },
    { date: '2026-04-02', recommendation_count: 60, stability_pct: 0.84, adoption_pct: 0.5, oom_events_total: 8 },
  ],
};

const renderDashboard = () =>
  render(
    <IntlProvider locale="en">
      <QualityDashboard />
    </IntlProvider>
  );

const kpiCardText = (title: string) => screen.getByText(title).closest('.pf-v6-c-card')?.textContent ?? '';

const kpiValues = () => ({
  stability: kpiCardText('Overall stability'),
  adoption: kpiCardText('Fleet adoption rate'),
  oom: kpiCardText('OOM events this period'),
});

describe('QualityDashboard header (#1039)', () => {
  beforeEach(() => {
    (fetchQualitySummary as jest.Mock).mockResolvedValue({ data: periodSummary });
    (fetchQualityMetrics as jest.Mock).mockResolvedValue({
      data: { data: pageARows, meta: { count: 120 } },
    });
  });

  it('renders the period aggregate, not the page', async () => {
    renderDashboard();

    expect(await screen.findByText('72.0%')).toBeInTheDocument();
    expect(screen.getByText('40.0%')).toBeInTheDocument();
    expect(screen.getByText('13')).toBeInTheDocument();

    // The page's own values must not reach the header.
    const kpis = kpiValues();
    expect(kpis.stability).toContain('72.0%');
    expect(kpis.adoption).toContain('40.0%');
    expect(kpis.oom).toContain('13');
    expect(kpis.oom).not.toContain('9');

    // Charts read the summary buckets, not the single page row.
    expect(await screen.findByTestId('quality-charts')).toHaveTextContent('2');
  });

  it('keeps the header and its fetch unchanged when the page changes', async () => {
    renderDashboard();
    await screen.findByText('72.0%');
    expect(fetchQualitySummary).toHaveBeenCalledTimes(1);

    (fetchQualityMetrics as jest.Mock).mockResolvedValue({
      data: { data: pageBRows, meta: { count: 120 } },
    });

    screen.getByRole('button', { name: 'Next' }).click();

    await waitFor(() => expect(fetchQualityMetrics).toHaveBeenLastCalledWith(expect.objectContaining({ offset: '50' })));
    await screen.findByText('ctr-b');

    const kpis = kpiValues();
    expect(kpis.stability).toContain('72.0%');
    expect(kpis.adoption).toContain('40.0%');
    expect(kpis.oom).toContain('13');
    expect(fetchQualitySummary).toHaveBeenCalledTimes(1);
  });

  it('sends only filters to the summary, never the page or the sort', async () => {
    renderDashboard();
    await screen.findByText('72.0%');

    const summaryParams = (fetchQualitySummary as jest.Mock).mock.calls[0][0];
    expect(summaryParams).not.toHaveProperty('limit');
    expect(summaryParams).not.toHaveProperty('offset');
    expect(summaryParams).not.toHaveProperty('order_by');
    expect(summaryParams).not.toHaveProperty('order_how');

    const listParams = (fetchQualityMetrics as jest.Mock).mock.calls[0][0];
    expect(listParams).toHaveProperty('limit');
    expect(listParams).toHaveProperty('offset');
  });

  it('shows an em dash for a rate the population cannot produce', async () => {
    (fetchQualitySummary as jest.Mock).mockResolvedValue({
      data: { recommendation_count: 0, stability_pct: null, adoption_pct: 0, oom_events_total: 0, buckets: [] },
    });
    renderDashboard();

    await screen.findAllByText('—');
    const kpis = kpiValues();
    expect(kpis.stability).toContain('—');
    expect(kpis.adoption).toContain('0.0%');
  });
});

const pvcRow: PVCQualityRow = {
  measured_at: '2026-04-02T00:00:00Z',
  cluster_uuid: 'cluster-a',
  cluster_alias: 'cluster-a',
  namespace: 'ns-a',
  pvc_name: 'pvc-new',
  engine: 'cost',
  stability_pct: 0.5,
  adoption_detected: true,
  days_above_threshold: 3,
  recommendation_age_hours: 24,
};

// A promise the test resolves by hand, so two responses can land out of order.
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });
  return { promise, resolve };
};

describe('QualityDashboard request ordering (#1062)', () => {
  beforeEach(() => {
    (fetchQualitySummary as jest.Mock).mockResolvedValue({ data: periodSummary });
  });

  // #1062: switching entity type while the previous fetch was still in flight
  // left two requests racing, and the slower (older) one wrote its rows last.
  // The table then showed the previous entity's page under the new selection.
  it('keeps the newly selected entity type when the superseded fetch resolves last', async () => {
    const containerFetch = deferred<any>();
    const pvcFetch = deferred<any>();
    (fetchQualityMetrics as jest.Mock).mockReturnValueOnce(containerFetch.promise);
    (fetchPVCQualityMetrics as jest.Mock).mockReturnValueOnce(pvcFetch.promise);

    renderDashboard();

    fireEvent.click(screen.getByText('PVC'));
    await waitFor(() => expect(fetchPVCQualityMetrics).toHaveBeenCalledTimes(1));

    await act(async () => {
      pvcFetch.resolve({ data: { data: [pvcRow], meta: { count: 1 } } });
    });
    expect(await screen.findByText('pvc-new')).toBeInTheDocument();

    // The container response lands after the user has moved on.
    await act(async () => {
      containerFetch.resolve({ data: { data: pageARows, meta: { count: 120 } } });
    });

    expect(screen.queryByText('pvc-new')?.textContent ?? 'the stale container rows overwrote the PVC page').toBe(
      'pvc-new'
    );
    expect(screen.queryByText('ctr-a')).toBeNull();
  });
});
