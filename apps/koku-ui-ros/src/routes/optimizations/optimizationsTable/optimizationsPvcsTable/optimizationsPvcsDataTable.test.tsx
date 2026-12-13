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

import { OptimizationsPvcsDataTable } from './optimizationsPvcsDataTable';

// #1201 (V21-LEG5-UI-B-02): the PVC row link carried only
// id/cluster_uuid/namespace, keeping the selected term in router state alone —
// a shared or freshly opened detail URL fell back to the default term. PVC has
// no engine concept, and the URL must not grow one.
describe('OptimizationsPvcsDataTable detail row links carry the projection (#1201)', () => {
  test('the row detail URL carries the selected term', async () => {
    render(
      <IntlProvider locale="en" messages={messages.en}>
        <MemoryRouter>
          <OptimizationsPvcsDataTable
            linkPath="/optimizations/pvc-breakdown"
            onSort={jest.fn()}
            report={{
              meta: { count: 1, limit: 10, offset: 0 },
              data: [
                {
                  cluster_uuid: 'cluster-1',
                  namespace: 'prod',
                  persistentvolumeclaim: 'data-pvc',
                },
              ],
            }}
            term="long_term"
          />
        </MemoryRouter>
      </IntlProvider>
    );

    const link = await screen.findByRole('link', { name: 'data-pvc' });
    const href = link.getAttribute('href') ?? '';

    expect(href).toContain('id=data-pvc');
    expect(href).toContain('cluster_uuid=cluster-1');
    expect(href).toContain('namespace=prod');
    expect(href).toContain('term=long_term');
    expect(href).not.toContain('engine=');
  });
});
