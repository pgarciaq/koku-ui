import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
            {row.cells?.map((cell, j) => (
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

import { OptimizationsNamespacesDataTable } from './optimizationsNamespacesDataTable';

// #1215 (V21-LEG1-K2-02): the cluster cell displays the alias, but the filter
// must send the UUID — the shape the VM, PVC and containers tables use
// (#1003, #1208). The server resolves a non-UUID include value as an
// org-scoped, case-insensitive alias *substring* and unions every match
// (`internal/api/cluster_filter_predicate.go`, #947), so an alias filter
// widens the table instead of narrowing it.
const renderTable = (data: any[], onFilterAdded = jest.fn()) =>
  render(
    <IntlProvider locale="en" messages={messages.en}>
      <MemoryRouter>
        <OptimizationsNamespacesDataTable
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

describe('OptimizationsNamespacesDataTable cluster filter (#1215)', () => {
  test('the cell shows the alias and the filter sends the UUID', async () => {
    const onFilterAdded = jest.fn();
    renderTable(
      [
        {
          ...baseItem,
          cluster_alias: 'prod',
          cluster_uuid: '8b4d1e72-6a55-4c3f-8b22-3c8d5e9f7a02',
        },
      ],
      onFilterAdded
    );
    await waitFor(() => screen.getByText('demo-ns'));

    const link = screen.getByRole('link', { name: 'prod' });
    expect(link).toHaveTextContent('prod');

    fireEvent.click(link);

    await waitFor(() => expect(onFilterAdded).toHaveBeenCalledTimes(1));
    // The regression marker: the alias reached `filter[cluster]`, which the
    // server resolves as a substring union (#947).
    expect(onFilterAdded).toHaveBeenCalledWith({
      type: 'cluster',
      value: '8b4d1e72-6a55-4c3f-8b22-3c8d5e9f7a02',
    });
  });

  test('a row without an alias labels and filters on its UUID', async () => {
    const onFilterAdded = jest.fn();
    renderTable(
      [
        {
          ...baseItem,
          cluster_uuid: '1f859c07-fd7e-41fd-b763-dcbd62d1f779',
        },
      ],
      onFilterAdded
    );
    await waitFor(() => screen.getByText('demo-ns'));

    const link = screen.getByRole('link', { name: '1f859c07-fd7e-41fd-b763-dcbd62d1f779' });
    expect(link).toHaveTextContent('1f859c07-fd7e-41fd-b763-dcbd62d1f779');

    fireEvent.click(link);

    await waitFor(() => expect(onFilterAdded).toHaveBeenCalledTimes(1));
    expect(onFilterAdded).toHaveBeenCalledWith({
      type: 'cluster',
      value: '1f859c07-fd7e-41fd-b763-dcbd62d1f779',
    });
  });
});
