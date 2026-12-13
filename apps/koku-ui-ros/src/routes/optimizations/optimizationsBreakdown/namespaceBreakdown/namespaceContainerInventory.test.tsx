import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { IntlProvider } from 'react-intl';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';

jest.mock('store/ros', () => ({
  rosActions: { fetchRosReport: jest.fn(() => ({ type: 'MOCK_FETCH' })) },
  rosSelectors: {
    selectRos: jest.fn(() => undefined),
    selectRosFetchStatus: jest.fn(() => 2),
    selectRosError: jest.fn(() => undefined),
  },
}));

jest.mock('utils/dates', () => ({
  getTimeFromNow: jest.fn(() => '1 day ago'),
}));

jest.mock('routes/components/page/noOptimizations/noOptimizationsState', () => ({
  NoOptimizationsState: () => <div data-testid="no-optimizations">No optimizations available</div>,
}));

jest.mock('routes/components/state/loadingState', () => ({
  LoadingState: () => <div data-testid="loading-state">Loading...</div>,
}));

jest.mock('routes/components/dataTable', () => ({
  // Renders the real component's two states: rows, or its `emptyState` when the
  // page came back empty — the overshoot in #1209 lands in the second one.
  DataTable: ({ columns, rows, emptyState }: any) =>
    rows?.length ? (
      <table data-testid="data-table">
        <thead>
          <tr>
            {columns?.map((col: any, i: number) => (
              <th key={i}>{col.name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows?.map((row: any, i: number) => (
            <tr key={i}>
              {row.cells?.map((cell: any, j: number) => (
                <td key={j}>{cell.value}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    ) : (
      <div data-testid="data-table-empty">{emptyState}</div>
    ),
}));

jest.mock('routes/optimizations/optimizationsTable/utils', () => ({
  getRequestProps: jest.fn(() => ({
    cpuRequestCurrent: '100m',
    cpuVariation: '+50m',
    memoryRequestCurrent: '256Mi',
    memoryVariation: '-64Mi',
  })),
}));

import { configureStore } from '@reduxjs/toolkit';

import { NamespaceContainerInventory } from './namespaceContainerInventory';

function createTestStore() {
  return configureStore({
    reducer: { ros: (state = {}) => state },
    middleware: gDM => gDM({ serializableCheck: false, immutableCheck: false }),
  });
}

function renderWithProviders(ui: React.ReactElement) {
  const store = createTestStore();
  return render(
    <Provider store={store}>
      <IntlProvider locale="en">
        <MemoryRouter>{ui}</MemoryRouter>
      </IntlProvider>
    </Provider>
  );
}

describe('NamespaceContainerInventory', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('renders section title with helper popover icon', () => {
    const { rosSelectors } = require('store/ros');
    rosSelectors.selectRosFetchStatus.mockReturnValue(2);
    rosSelectors.selectRos.mockReturnValue({ meta: { count: 0 }, data: [] });

    renderWithProviders(<NamespaceContainerInventory namespace="my-project" />);

    expect(screen.getByText('Container recommendations in this namespace')).toBeInTheDocument();
  });

  test('renders loading state when fetch is in progress', () => {
    const { rosSelectors } = require('store/ros');
    rosSelectors.selectRosFetchStatus.mockReturnValue(1);
    rosSelectors.selectRos.mockReturnValue(undefined);

    renderWithProviders(<NamespaceContainerInventory namespace="my-project" />);

    expect(screen.getByTestId('loading-state')).toBeInTheDocument();
  });

  test('renders empty state when no containers have recommendations', () => {
    const { rosSelectors } = require('store/ros');
    rosSelectors.selectRosFetchStatus.mockReturnValue(2);
    rosSelectors.selectRos.mockReturnValue({ meta: { count: 0 }, data: [] });

    renderWithProviders(<NamespaceContainerInventory namespace="my-project" />);

    expect(screen.getByTestId('no-optimizations')).toBeInTheDocument();
  });

  test('renders container data when recommendations exist', () => {
    const { rosSelectors } = require('store/ros');
    rosSelectors.selectRosFetchStatus.mockReturnValue(2);
    rosSelectors.selectRos.mockReturnValue({
      meta: { count: 2, limit: 10, offset: 0 },
      data: [
        {
          id: 'rec-1',
          container: 'web-server',
          project: 'my-project',
          workload: 'deployment-web',
          workload_type: 'Deployment',
          last_reported: '2026-06-29T12:00:00Z',
          recommendations: {
            estimated_monthly_savings: { value: '15.50', units: 'USD' },
          },
        },
        {
          id: 'rec-2',
          container: 'sidecar',
          project: 'my-project',
          workload: 'deployment-web',
          workload_type: 'Deployment',
          last_reported: '2026-06-29T12:00:00Z',
          recommendations: {
            estimated_monthly_savings: { value: '3.20', units: 'USD' },
          },
        },
      ],
    });

    renderWithProviders(<NamespaceContainerInventory namespace="my-project" />);

    expect(screen.getByText('web-server')).toBeInTheDocument();
    expect(screen.getByText('sidecar')).toBeInTheDocument();
    expect(screen.getByText('$15.50 USD')).toBeInTheDocument();
    expect(screen.getByText('$3.20 USD')).toBeInTheDocument();
  });

  test('renders container name as link when breakdownPath is provided', () => {
    const { rosSelectors } = require('store/ros');
    rosSelectors.selectRosFetchStatus.mockReturnValue(2);
    rosSelectors.selectRos.mockReturnValue({
      meta: { count: 1, limit: 10, offset: 0 },
      data: [
        {
          id: 'rec-1',
          container: 'web-server',
          project: 'my-project',
          workload: 'deployment-web',
          workload_type: 'Deployment',
          last_reported: '2026-06-29T12:00:00Z',
          recommendations: {
            estimated_monthly_savings: { value: '5.00', units: 'USD' },
          },
        },
      ],
    });

    renderWithProviders(
      <NamespaceContainerInventory
        breakdownPath="/optimizations/breakdown"
        namespace="my-project"
      />
    );

    const link = screen.getByRole('link', { name: 'web-server' });
    expect(link).toBeInTheDocument();
  });

  test('renders dash when savings data is not available', () => {
    const { rosSelectors } = require('store/ros');
    rosSelectors.selectRosFetchStatus.mockReturnValue(2);
    rosSelectors.selectRos.mockReturnValue({
      meta: { count: 1, limit: 10, offset: 0 },
      data: [
        {
          id: 'rec-1',
          container: 'no-savings-ctr',
          project: 'my-project',
          workload: 'deployment-x',
          workload_type: 'Deployment',
          last_reported: '2026-06-29T12:00:00Z',
          recommendations: {},
        },
      ],
    });

    renderWithProviders(<NamespaceContainerInventory namespace="my-project" />);

    expect(screen.getByText('—')).toBeInTheDocument();
  });

  test('dispatches fetch with project filter', () => {
    const { rosActions, rosSelectors } = require('store/ros');
    rosSelectors.selectRosFetchStatus.mockReturnValue(2);
    rosSelectors.selectRos.mockReturnValue(undefined);
    rosSelectors.selectRosError.mockReturnValue(undefined);

    renderWithProviders(
      <NamespaceContainerInventory namespace="my-project" clusterUuid="cluster-123" />
    );

    expect(rosActions.fetchRosReport).toHaveBeenCalled();
    const queryString = rosActions.fetchRosReport.mock.calls[0][2];
    expect(queryString).toContain('project=my-project');
    expect(queryString).toContain('cluster=cluster-123');
  });

  // #1209 (V21-LEG1-K3-02): the inventory keeps `page` locally and reset it
  // only on a per-page change, so a term switch refetched at the old offset.
  // 28 containers under `short_term` is three pages; 4 under `long_term` is
  // one, and page 3 of the new set came back empty — which the table renders
  // with the same "no optimizations" state as a namespace that has none.
  describe('pagination across a projection change', () => {
    const rows = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        id: `rec-${i}`,
        container: `ctr-${i}`,
        project: 'my-project',
        recommendations: {},
        workload: 'deployment-web',
        workload_type: 'Deployment',
        last_reported: '2026-06-29T12:00:00Z',
      }));

    const renderInventory = (store: ReturnType<typeof createTestStore>, term: string) => (
      <Provider store={store}>
        <IntlProvider locale="en">
          <MemoryRouter>
            <NamespaceContainerInventory namespace="my-project" term={term} />
          </MemoryRouter>
        </IntlProvider>
      </Provider>
    );

    test('a term switch resets to page 1 instead of keeping the old offset', () => {
      const { rosActions, rosSelectors } = require('store/ros');
      rosSelectors.selectRosFetchStatus.mockReturnValue(2);
      rosSelectors.selectRosError.mockReturnValue(undefined);
      // Model the server instead of a fixed response: 28 containers under
      // `short_term` (three pages), 4 under `long_term` (one). A request past
      // the end of the set returns the true count and no rows, which is the
      // response the table renders as "no optimizations".
      rosSelectors.selectRos.mockImplementation((_state: any, _paths: any, _type: any, qs: string) => {
        const isLongTerm = qs.includes('term=long_term');
        const all = rows(isLongTerm ? 4 : 28);
        const offset = Number(/offset=(\d+)/.exec(qs)?.[1] ?? 0);
        return { meta: { count: all.length, limit: 10, offset }, data: all.slice(offset, offset + 10) };
      });

      const store = createTestStore();
      const { rerender } = render(renderInventory(store, 'short_term'));

      // Paging inside one projection still works: page 3 of 10 is offset 20.
      fireEvent.click(screen.getAllByRole('button', { name: 'Go to next page' })[0]);
      fireEvent.click(screen.getAllByRole('button', { name: 'Go to next page' })[0]);
      expect(rosActions.fetchRosReport.mock.calls.at(-1)[2]).toContain('offset=20');
      expect(screen.getByText('ctr-20')).toBeInTheDocument();

      rerender(renderInventory(store, 'long_term'));

      const lastQuery = rosActions.fetchRosReport.mock.calls.at(-1)[2];
      expect(lastQuery).toContain('term=long_term');
      // The regression marker: offset=20 survived the switch, so the request
      // went past the end of a 4-row set.
      expect(lastQuery).toContain('offset=0');
      expect(lastQuery).not.toContain('offset=20');

      // The user-visible half: the four containers render, instead of the empty
      // state shown for a namespace that has none.
      expect(screen.getByText('ctr-0')).toBeInTheDocument();
      expect(screen.getByText('ctr-3')).toBeInTheDocument();
      expect(screen.queryByTestId('no-optimizations')).toBeNull();
    });
  });
});
