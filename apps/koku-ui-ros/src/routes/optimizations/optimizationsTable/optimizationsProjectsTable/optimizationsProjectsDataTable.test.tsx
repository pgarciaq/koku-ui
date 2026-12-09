import { render, screen } from '@testing-library/react';
import React from 'react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';

import catalog from '../../../../../locales/data.json';

import { OptimizationsProjectsDataTable } from './optimizationsProjectsDataTable';

const enMessages = (catalog as { en: Record<string, unknown> }).en;

// The request honours the page's term/engine; these two projections carry
// deliberately different variation amounts so reading the default
// (short_term/cost) instead of the page's (medium_term/performance) cannot
// accidentally produce the same text (#1036).
const item = {
  cluster_alias: 'cluster-a',
  cluster_uuid: 'cluster-a',
  container: 'app',
  id: 'rec-1',
  last_reported: '2026-12-01T00:00:00.000Z',
  project: 'proj-a',
  recommendations: {
    current: {
      requests: {
        cpu: { amount: 1, format: 'cores' },
        memory: { amount: 100, format: 'MiB' },
      },
    },
    recommendation_terms: {
      short_term: {
        recommendation_engines: {
          cost: {
            variation: {
              requests: {
                cpu: { amount: 0.01, format: 'cores' },
                memory: { amount: 1, format: 'MiB' },
              },
            },
          },
        },
      },
      medium_term: {
        recommendation_engines: {
          performance: {
            variation: {
              requests: {
                cpu: { amount: 0.5, format: 'cores' },
                memory: { amount: 50, format: 'MiB' },
              },
            },
          },
        },
      },
    },
  },
};

const report = {
  data: [item],
  meta: { count: 1, limit: 10, offset: 0 },
} as any;

const renderTable = (props: { engine?: string; term?: string }) =>
  render(
    <IntlProvider locale="en" messages={enMessages}>
      <MemoryRouter>
        <OptimizationsProjectsDataTable
          onSort={jest.fn()}
          report={report}
          reportQueryString=""
          {...props}
        />
      </MemoryRouter>
    </IntlProvider>
  );

describe('OptimizationsProjectsDataTable projection (#1036)', () => {
  it('reads the Current and Change columns from the page term and engine', async () => {
    renderTable({ engine: 'performance', term: 'medium_term' });

    expect(await screen.findByText('0.5 cores')).toBeInTheDocument();
    expect(screen.getByText('50 MiB')).toBeInTheDocument();
    expect(screen.queryByText('0.01 cores')).toBeNull();
    expect(screen.queryByText('1 MiB')).toBeNull();
  });

  it('keeps the default projection when the page has none', async () => {
    renderTable({});

    expect(await screen.findByText('0.01 cores')).toBeInTheDocument();
    expect(screen.getByText('1 MiB')).toBeInTheDocument();
    expect(screen.queryByText('0.5 cores')).toBeNull();
  });
});
