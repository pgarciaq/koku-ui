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
  QualityCharts: ({ buckets }: { buckets: unknown[] }) => <div data-testid="quality-charts">{buckets.length}</div>,
}));

jest.mock('./qualityToolbar', () => ({
  QualityToolbar: ({ onFiltersChange }: { onFiltersChange?: (filters: any) => void }) => (
    <div data-testid="quality-toolbar">
      {/* Stand-in for the real Search button: applies a cluster filter the same
          way the real toolbar's handleSearch does. Existing tests ignore it. */}
      <button type="button" onClick={() => onFiltersChange?.({ 'filter[cluster]': 'x' })}>
        apply-filter-x
      </button>
    </div>
  ),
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

    await waitFor(() =>
      expect(fetchQualityMetrics).toHaveBeenLastCalledWith(expect.objectContaining({ offset: '50' }))
    );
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
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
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

// #1203 (V21-LEG1-K4-02 / V21-LEG5-UI-B-04): #1062 guarded the table fetches
// but not the summary — a superseded summary success overwrote the KPI cards
// with the previous filter's population, and a superseded summary failure set
// summaryError on whatever view was current, hiding a loaded table behind the
// global error state.
describe('QualityDashboard summary request ordering (#1203)', () => {
  beforeEach(() => {
    (fetchQualityMetrics as jest.Mock).mockResolvedValue({
      data: { data: pageARows, meta: { count: 120 } },
    });
    (fetchPVCQualityMetrics as jest.Mock).mockResolvedValue({
      data: { data: [pvcRow], meta: { count: 1 } },
    });
  });

  it('never renders a superseded summary success: the newest search wins', async () => {
    // Two clearly different populations: 72.0% is the mount fetch, 55.0% is
    // the filtered search.
    const staleSummary = { data: periodSummary };
    const freshSummary = {
      data: {
        ...periodSummary,
        stability_pct: 0.55,
        adoption_pct: 0.25,
        oom_events_total: 7,
        buckets: [
          {
            date: '2026-04-04',
            recommendation_count: 30,
            stability_pct: 0.55,
            adoption_pct: 0.25,
            oom_events_total: 7,
          },
        ],
      },
    };
    const mountFetch = deferred<any>();
    const searchFetch = deferred<any>();
    (fetchQualitySummary as jest.Mock).mockReturnValueOnce(mountFetch.promise).mockReturnValueOnce(searchFetch.promise);

    renderDashboard();
    await waitFor(() => expect(fetchQualitySummary).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: 'apply-filter-x' }));
    await waitFor(() => expect(fetchQualitySummary).toHaveBeenCalledTimes(2));

    // The newest response lands first.
    await act(async () => {
      searchFetch.resolve(freshSummary);
    });
    expect(await screen.findByText('55.0%')).toBeInTheDocument();

    // The mount fetch resolves last — a superseded success must be discarded,
    // or the KPI cards show the previous population under the new filter.
    await act(async () => {
      mountFetch.resolve(staleSummary);
    });

    const kpis = kpiValues();
    expect(kpis.stability).toContain('55.0%');
    expect(kpis.adoption).toContain('25.0%');
    expect(kpis.oom).toContain('7');
    expect(await screen.findByTestId('quality-charts')).toHaveTextContent('1');
  });

  it('a stale summary failure after an entity switch cannot hide the loaded table', async () => {
    const mountSummary = deferred<any>();
    (fetchQualitySummary as jest.Mock).mockReturnValueOnce(mountSummary.promise);

    renderDashboard();
    await waitFor(() => expect(fetchQualitySummary).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByText('PVC'));
    await act(async () => {
      // The PVC rows load and render.
    });
    expect(await screen.findByText('pvc-new')).toBeInTheDocument();

    // The old container summary rejects after the switch — its failure must
    // be discarded, or the global gate blanks a loaded PVC table.
    await act(async () => {
      mountSummary.promise.catch(() => undefined); // no unhandled rejection in the test
      mountSummary.reject(new Error('summary down'));
    });

    expect(screen.getByText('pvc-new')).toBeInTheDocument();
    expect(screen.queryByText('Unable to load quality metrics. Please try again later.')).toBeNull();
  });
});

// #1207 (V21-LEG1-K4-03): the rows and the summary are independent fetches, but
// the render gate tested them together and returned one EmptyState for both — a
// failed summary blanked rows that had loaded, and a failed rows fetch hid the
// summary that had loaded.
describe('QualityDashboard partial failures (#1207)', () => {
  const fullError = 'Unable to load quality metrics. Please try again later.';
  const rowsNotice = 'Recommendation rows could not be loaded, so the table is unavailable. Please try again later.';
  const summaryNotice = 'The quality summary could not be loaded. The rows below are still current.';

  beforeEach(() => {
    (fetchQualitySummary as jest.Mock).mockResolvedValue({ data: periodSummary });
    (fetchQualityMetrics as jest.Mock).mockResolvedValue({
      data: { data: pageARows, meta: { count: 120 } },
    });
  });

  it('renders the loaded rows and names the failed summary', async () => {
    (fetchQualitySummary as jest.Mock).mockRejectedValue(new Error('summary down'));

    renderDashboard();

    expect(await screen.findByText('ctr-a')).toBeInTheDocument();
    expect(screen.getByText(summaryNotice)).toBeInTheDocument();
    // The population header has no data to show, so it is absent rather than a
    // zero-filled KPI card.
    expect(screen.queryByText('Overall stability')).toBeNull();
    expect(screen.queryByText(fullError)).toBeNull();
  });

  it('renders the loaded summary and names the failed rows', async () => {
    (fetchQualityMetrics as jest.Mock).mockRejectedValue(new Error('rows down'));

    renderDashboard();

    expect(await screen.findByText('72.0%')).toBeInTheDocument();
    expect(await screen.findByText(rowsNotice)).toBeInTheDocument();
    // No rows arrived: the table and the "no data for these filters" empty state
    // must both be absent, because the rows did not load — they were not empty.
    expect(screen.queryByText('ctr-a')).toBeNull();
    expect(screen.queryByText('No quality metrics data is available for the selected filters.')).toBeNull();
    expect(screen.queryByText(fullError)).toBeNull();
  });

  it('keeps the full error state when both fetches fail', async () => {
    (fetchQualitySummary as jest.Mock).mockRejectedValue(new Error('summary down'));
    (fetchQualityMetrics as jest.Mock).mockRejectedValue(new Error('rows down'));

    renderDashboard();

    expect(await screen.findByText(fullError)).toBeInTheDocument();
  });
});
