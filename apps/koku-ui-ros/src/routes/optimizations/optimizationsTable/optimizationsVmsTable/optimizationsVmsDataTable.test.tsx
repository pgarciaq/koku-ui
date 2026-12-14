import { render, screen } from '@testing-library/react';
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

import { OptimizationsVmsDataTable } from './optimizationsVmsDataTable';

// #1201 (V21-LEG5-UI-B-02): the VM row link carried identity only, so a
// freshly opened detail URL lost both the selected term and engine (and even
// in-app navigation relied on the router-state spread alone).
describe('OptimizationsVmsDataTable detail row links carry the projection (#1201)', () => {
  test('the row detail URL carries the selected term and engine', async () => {
    render(
      <IntlProvider locale="en" messages={messages.en}>
        <MemoryRouter>
          <OptimizationsVmsDataTable
            engine="performance"
            linkPath="/optimizations/vm-breakdown"
            onSort={jest.fn()}
            report={{
              meta: { count: 1, limit: 10, offset: 0 },
              data: [
                {
                  cluster_uuid: 'cluster-1',
                  cluster_alias: 'prod-east',
                  namespace: 'prod',
                  vm_name: 'web-vm',
                  current: { vcpu: 4, memory_gib: 8 },
                  recommended: { vcpu: 2, memory_gib: 4 },
                },
              ],
            }}
            reportQueryString=""
            term="long_term"
          />
        </MemoryRouter>
      </IntlProvider>
    );

    const link = await screen.findByRole('link', { name: 'web-vm' });
    const href = link.getAttribute('href') ?? '';

    expect(href).toContain('id=web-vm');
    expect(href).toContain('cluster_uuid=cluster-1');
    expect(href).toContain('namespace=prod');
    expect(href).toContain('term=long_term');
    expect(href).toContain('engine=performance');
  });
});
