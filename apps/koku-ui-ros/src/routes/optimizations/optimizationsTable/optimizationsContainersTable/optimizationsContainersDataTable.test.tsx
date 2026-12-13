import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';

// eslint-disable-next-line no-restricted-imports
import messages from '../../../../../locales/data.json';

jest.mock('routes/components/dataTable', () => ({
  DataTable: ({ columns, rows }: { columns?: any[]; rows?: any[] }) => (
    <table data-testid="data-table">
      <thead>
        <tr>
          {columns?.map((col: { name: React.ReactNode }, i: number) => (
            <th key={i}>{col.name}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows?.map((row: { cells?: Array<{ value: React.ReactNode }> }, i: number) => (
          <tr key={i}>
            {row.cells?.map((cell, j: number) => (
              <td key={j}>{cell.value}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  ),
}));

jest.mock('utils/dates', () => ({
  getTimeFromNow: jest.fn(() => 'recently'),
}));

import { OptimizationsContainersDataTable } from './optimizationsContainersDataTable';

// #1208 (V21-LEG1-K2-02): the cluster cell displays the alias, but the filter
// must send the UUID — the shape the VM and PVC tables already use (#1003).
// The server resolves a non-UUID include value as an org-scoped, case-sensitive
// *substring* and unions every match (#947), so an alias filter widens the
// table to every cluster whose alias contains it instead of narrowing it.
const renderTable = (data: any[], onFilterAdded = jest.fn()) =>
  render(
    <IntlProvider locale="en" messages={messages.en}>
      <MemoryRouter>
        <OptimizationsContainersDataTable
          onFilterAdded={onFilterAdded}
          onSort={jest.fn()}
          report={{ meta: { count: data.length, limit: 10, offset: 0 }, data }}
          reportQueryString=""
        />
      </MemoryRouter>
    </IntlProvider>
  );

const baseItem = {
  id: 'row-id',
  project: 'demo-ns',
  recommendations: {},
  workload: 'demo-deploy',
  workload_type: 'Deployment',
};

describe('OptimizationsContainersDataTable cluster filter (#1208)', () => {
  test('the cell shows the alias and the filter sends the UUID', async () => {
    const onFilterAdded = jest.fn();
    renderTable(
      [
        {
          ...baseItem,
          cluster_alias: 'prod',
          cluster_uuid: '8b4d1e72-6a55-4c3f-8b22-3c8d5e9f7a02',
          container: 'web',
        },
      ],
      onFilterAdded
    );

    const link = await waitFor(() => screen.getByRole('link', { name: 'prod' }));
    fireEvent.click(link);

    expect(onFilterAdded).toHaveBeenCalledTimes(1);
    // The regression marker: the alias reached `filter[cluster]`, which the
    // server treats as a substring and unions — the table got wider, not
    // narrower, and it disagreed with every sibling table.
    expect(onFilterAdded).toHaveBeenCalledWith({
      type: 'cluster',
      value: '8b4d1e72-6a55-4c3f-8b22-3c8d5e9f7a02',
    });
  });

  test('a row with no alias labels and filters on the UUID', async () => {
    const onFilterAdded = jest.fn();
    renderTable(
      [
        {
          ...baseItem,
          cluster_alias: undefined,
          cluster_uuid: 'cluster-uuid-only',
          container: 'worker',
        },
      ],
      onFilterAdded
    );

    const row = await waitFor(() => screen.getByText('worker').closest('tr') as HTMLElement);
    const cells = within(row).getAllByRole('cell');
    const clusterCell = cells[4];

    expect(clusterCell).toHaveTextContent('cluster-uuid-only');
    fireEvent.click(within(clusterCell).getByRole('link'));
    expect(onFilterAdded).toHaveBeenCalledWith({ type: 'cluster', value: 'cluster-uuid-only' });
  });
});
