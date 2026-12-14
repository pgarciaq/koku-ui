import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import { Interval, OptimizationType } from 'utils/commonTypes';

import catalog from '../../../../locales/data.json';

import OptimizationsOcpBreakdown from './optimizationsOcpBreakdown';

const enMessages = (catalog as { en: Record<string, unknown> }).en;

// The toolbar used to be fed `query.interval` / `query.optimizationType`, keys
// the shared query never has, so the selects always showed their first option
// and the handlers wrote to state nothing read (#1035).
jest.mock('routes/components/perspective/perspectiveSelect', () => ({
  PerspectiveSelect: ({ currentItem, onSelect, options }: any) => (
    <div>
      <span data-testid={`current-${currentItem}`}>{currentItem}</span>
      {options.map((option: any) => (
        <button key={option.value} type="button" onClick={() => onSelect?.(option.value)}>
          {option.value}
        </button>
      ))}
    </div>
  ),
}));

jest.mock('routes/optimizations/optimizationsTable', () => ({
  OptimizationsContainersTable: ({ onQueryChange, query }: any) => (
    <div>
      <span data-testid="containers-query">{`${query.term}/${query.engine}/${query.offset}`}</span>
      {/* #1201: mirrors the real Next handler — queryUtils.handleOnSetPage in cursor
          mode writes `after` and clears `offset` (routes/utils/query.ts:109-126). */}
      <button
        type="button"
        onClick={() => onQueryChange?.({ ...query, after: 'cursor-page-2', offset: undefined })}
      >
        containers-next
      </button>
    </div>
  ),
  OptimizationsProjectsTable: ({ query }: any) => (
    <span data-testid="projects-query">{`${query.term}/${query.engine}/${query.offset}`}</span>
  ),
}));

let fetchedQueries: any[] = [];

jest.mock('routes/optimizations/optimizationsTable/useGenericRecommendationsReport', () => ({
  genericRecommendationsBaseQuery: {
    engine: 'cost',
    limit: 10,
    offset: 0,
    order_by: { last_reported: 'desc' },
    term: 'short_term',
  },
  useGenericRecommendationsReport: ({ query }: any) => {
    fetchedQueries.push(query);
    return {
      report: { data: [], meta: { count: 0 } },
      reportError: undefined,
      reportFetchStatus: 'complete',
      reportQueryString: '',
    };
  },
}));

jest.mock('routes/utils/queryState', () => ({
  getQueryState: () => undefined,
}));

const renderBreakdown = () =>
  render(
    <IntlProvider locale="en" messages={enMessages}>
      <MemoryRouter>
        <OptimizationsOcpBreakdown queryStateName="ocpOptimizationsState" />
      </MemoryRouter>
    </IntlProvider>
  );

describe('OptimizationsOcpBreakdown page toolbar (#1035)', () => {
  beforeEach(() => {
    fetchedQueries = [];
  });

  it('shows the query term and engine instead of the first option', () => {
    renderBreakdown();

    expect(screen.getByTestId(`current-${Interval.short_term}`)).toBeInTheDocument();
    expect(screen.getByTestId(`current-${OptimizationType.cost}`)).toBeInTheDocument();
  });

  it('refetches both cards with the selected term', () => {
    renderBreakdown();

    fireEvent.click(screen.getByRole('button', { name: Interval.medium_term }));

    const last = fetchedQueries[fetchedQueries.length - 1];
    expect(last.term).toBe(Interval.medium_term);
    expect(last.offset).toBe(0);
    expect(screen.getByTestId('projects-query')).toHaveTextContent(`${Interval.medium_term}/${OptimizationType.cost}/0`);
    expect(screen.getByTestId('containers-query')).toHaveTextContent(
      `${Interval.medium_term}/${OptimizationType.cost}/0`
    );
    expect(screen.getByTestId(`current-${Interval.medium_term}`)).toBeInTheDocument();
  });

  it('refetches both cards with the selected engine', () => {
    renderBreakdown();

    fireEvent.click(screen.getByRole('button', { name: OptimizationType.performance }));

    const last = fetchedQueries[fetchedQueries.length - 1];
    expect(last.engine).toBe(OptimizationType.performance);
    expect(last.offset).toBe(0);
    expect(screen.getByTestId('projects-query')).toHaveTextContent(
      `${Interval.short_term}/${OptimizationType.performance}/0`
    );
    expect(screen.getByTestId(`current-${OptimizationType.performance}`)).toBeInTheDocument();
  });

  // #1201 (V21-LEG5-UI-A-03-K2): after Containers-Next the shared query carries
  // the cursor in `after`, and the page-level toolbar zeroed only `offset` — a
  // term/engine change kept the stale page boundary and skipped the first rows
  // of the new projection. The generic builder prefers `after` over `offset`
  // whenever it exists (useGenericRecommendationsReport.ts:75).
  it('resets the page cursor when the page-level projection changes (#1201)', () => {
    renderBreakdown();

    fireEvent.click(screen.getByRole('button', { name: 'containers-next' }));
    expect(fetchedQueries[fetchedQueries.length - 1].after).toBe('cursor-page-2');

    fireEvent.click(screen.getByRole('button', { name: Interval.medium_term }));

    const last = fetchedQueries[fetchedQueries.length - 1];
    expect(last.term).toBe(Interval.medium_term);
    expect(last.offset).toBe(0);
    expect(last.after).toBeUndefined();
  });
});
