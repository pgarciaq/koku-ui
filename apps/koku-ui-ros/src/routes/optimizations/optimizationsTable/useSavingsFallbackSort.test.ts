import fs from 'fs';
import path from 'path';

import { renderHook } from '@testing-library/react';

import { hcpSavingsSelector } from './optimizationsHcpTable/hcpTableUtils';
import { useSavingsFallbackSort } from './useSavingsFallbackSort';

const flatSavings = (item: any) => item?.estimated_monthly_savings;
const nestedSavings = (item: any) => item?.recommendations?.estimated_monthly_savings;
const nodeSavings = (term: string, engine: string) => (item: any) =>
  item?.recommendation_terms?.[term]?.recommendation_engines?.[engine]?.estimated_monthly_savings;

const zeroFlatRows = [{ estimated_monthly_savings: { value: 0 } }, { estimated_monthly_savings: null }];
const savingFlatRows = [{ estimated_monthly_savings: { value: 12 } }, { estimated_monthly_savings: null }];
const zeroNestedRows = [
  { recommendations: { estimated_monthly_savings: { value: 0 } } },
  { recommendations: {} },
];
const savingNestedRows = [
  { recommendations: { estimated_monthly_savings: { value: 12 } } },
  { recommendations: {} },
];

describe('useSavingsFallbackSort', () => {
  it('reports the fallback as active once the list sorts by the fallback field', () => {
    const onSort = jest.fn();
    const options = {
      data: zeroFlatRows,
      currentOrderBy: 'estimated_monthly_savings',
      savingsSelector: flatSavings,
      fallbackOrderBy: 'variation',
      onSort,
    };
    const { result, rerender } = renderHook(props => useSavingsFallbackSort(props), { initialProps: options });

    // `fallbackOrderHow` defaults to desc, so the fallback must request descending.
    expect(onSort).toHaveBeenCalledWith('variation', false);
    // Still sorted by savings: the fallback has been requested, not yet applied.
    expect(result.current.isFallbackActive).toBe(false);

    rerender({ ...options, currentOrderBy: 'variation' });
    expect(result.current.isFallbackActive).toBe(true);
  });

  it('leaves the savings sort alone when a row has savings', () => {
    const onSort = jest.fn();
    const { result } = renderHook(() =>
      useSavingsFallbackSort({
        data: savingFlatRows,
        currentOrderBy: 'estimated_monthly_savings',
        savingsSelector: flatSavings,
        fallbackOrderBy: 'variation',
        onSort,
      })
    );

    expect(onSort).not.toHaveBeenCalled();
    expect(result.current.isFallbackActive).toBe(false);
  });

  it('reads nested savings instead of treating every row as empty (#1087)', () => {
    const onSort = jest.fn();
    const { result } = renderHook(() =>
      useSavingsFallbackSort({
        data: savingNestedRows,
        currentOrderBy: 'estimated_monthly_savings',
        savingsSelector: nestedSavings,
        fallbackOrderBy: 'cpu_variation_short_cost',
        onSort,
      })
    );

    // The old flat lookup saw `undefined` on every nested row and fired on the
    // first savings sort; the selector must see the real values and stay put.
    expect(onSort).not.toHaveBeenCalled();
    expect(result.current.isFallbackActive).toBe(false);
  });

  it('falls back for nested rows only when every selected value is zero or null', () => {
    const onSort = jest.fn();
    renderHook(() =>
      useSavingsFallbackSort({
        data: zeroNestedRows,
        currentOrderBy: 'estimated_monthly_savings',
        savingsSelector: nestedSavings,
        fallbackOrderBy: 'cpu_variation_short_cost',
        onSort,
      })
    );

    expect(onSort).toHaveBeenCalledWith('cpu_variation_short_cost', false);
  });

  it('keeps the requested direction, descending by default and ascending when asked', () => {
    const descSort = jest.fn();
    renderHook(() =>
      useSavingsFallbackSort({
        data: zeroFlatRows,
        currentOrderBy: 'estimated_monthly_savings',
        savingsSelector: flatSavings,
        fallbackOrderBy: 'variation',
        onSort: descSort,
      })
    );
    expect(descSort).toHaveBeenCalledWith('variation', false);

    const ascSort = jest.fn();
    renderHook(() =>
      useSavingsFallbackSort({
        data: zeroFlatRows,
        currentOrderBy: 'estimated_monthly_savings',
        savingsSelector: flatSavings,
        fallbackOrderBy: 'variation',
        fallbackOrderHow: 'asc',
        onSort: ascSort,
      })
    );
    expect(ascSort).toHaveBeenCalledWith('variation', true);
  });

  it('reads node savings from the selected term and engine only', () => {
    const rows = [
      {
        recommendation_terms: {
          short_term: { recommendation_engines: { cost: { estimated_monthly_savings: { value: 0 } } } },
          long_term: { recommendation_engines: { cost: { estimated_monthly_savings: { value: 40 } } } },
        },
      },
    ];

    const withSavings = jest.fn();
    renderHook(() =>
      useSavingsFallbackSort({
        data: rows,
        currentOrderBy: 'estimated_monthly_savings',
        savingsSelector: nodeSavings('short_term', 'cost'),
        fallbackOrderBy: 'node',
        onSort: withSavings,
      })
    );
    expect(withSavings).toHaveBeenCalledWith('node', false);

    const withoutSavings = jest.fn();
    renderHook(() =>
      useSavingsFallbackSort({
        data: rows,
        currentOrderBy: 'estimated_monthly_savings',
        savingsSelector: nodeSavings('long_term', 'cost'),
        fallbackOrderBy: 'node',
        onSort: withoutSavings,
      })
    );
    expect(withoutSavings).not.toHaveBeenCalled();
  });

  it('applies the fallback once per data set and order', () => {
    const onSort = jest.fn();
    const options = {
      data: zeroFlatRows,
      currentOrderBy: 'estimated_monthly_savings',
      savingsSelector: flatSavings,
      fallbackOrderBy: 'variation',
      onSort,
    };
    const { rerender } = renderHook(() => useSavingsFallbackSort(options));

    rerender();
    rerender();

    expect(onSort).toHaveBeenCalledTimes(1);
  });

  it('does not fall back while sorted by another field', () => {
    const onSort = jest.fn();
    const { result } = renderHook(() =>
      useSavingsFallbackSort({
        data: zeroFlatRows,
        currentOrderBy: 'project',
        savingsSelector: flatSavings,
        fallbackOrderBy: 'variation',
        onSort,
      })
    );

    expect(onSort).not.toHaveBeenCalled();
    expect(result.current.isFallbackActive).toBe(false);
  });

  // #1202 (V21-LEG1-K2-01): the per-data-set fingerprint must include the
  // projection inputs the selector reads (term/engine). Same row count across
  // a term switch is the same fingerprint otherwise, so an armed fallback both
  // persists where it should not and is suppressed where it should re-fire.
  describe('projection identity (#1202)', () => {
    it('restores the requested savings sort when the projection changes to one with savings', () => {
      const rows = [
        {
          recommendation_terms: {
            short_term: { recommendation_engines: { cost: { estimated_monthly_savings: { value: 0 } } } },
            long_term: { recommendation_engines: { cost: { estimated_monthly_savings: { value: 40 } } } },
          },
        },
      ];
      const onSort = jest.fn();
      const savingsFrom = (projectionKey: string) => (item: any) =>
        projectionKey === 'short_term-cost'
          ? item?.recommendation_terms?.short_term?.recommendation_engines?.cost?.estimated_monthly_savings
          : item?.recommendation_terms?.long_term?.recommendation_engines?.cost?.estimated_monthly_savings;

      const options = (overrides: Record<string, unknown>) => ({
        data: rows,
        fallbackOrderBy: 'node',
        onSort,
        currentOrderBy: 'estimated_monthly_savings',
        projectionKey: 'short_term-cost',
        ...overrides,
      });

      const { rerender } = renderHook(props => useSavingsFallbackSort(props), {
        initialProps: options({ savingsSelector: savingsFrom('short_term-cost') }),
      });

      // short_term has nothing to sort: the fallback fires.
      expect(onSort).toHaveBeenCalledWith('node', false);

      // The fallback rewrote the URL order; this pass re-arms for this data set.
      rerender(options({ currentOrderBy: 'node', savingsSelector: savingsFrom('short_term-cost') }));
      expect(onSort).toHaveBeenCalledTimes(1);

      // Term switch, same row count: long_term has savings — a stale
      // variation sort must not be inherited.
      rerender(
        options({ currentOrderBy: 'node', projectionKey: 'long_term-cost', savingsSelector: savingsFrom('long_term-cost') })
      );
      expect(onSort).toHaveBeenCalledWith('estimated_monthly_savings', false);
      expect(onSort).toHaveBeenCalledTimes(2);

      // Settled back on the savings sort with sortable data: no further writes.
      rerender(
        options({
          currentOrderBy: 'estimated_monthly_savings',
          projectionKey: 'long_term-cost',
          savingsSelector: savingsFrom('long_term-cost'),
        })
      );
      expect(onSort).toHaveBeenCalledTimes(2);
    });

    it('re-arms the fallback on a new projection after the user re-selects the savings column', () => {
      const zeroRows = [{ estimated_monthly_savings: { value: 0 } }];
      const onSort = jest.fn();
      const options = (projectionKey: string, currentOrderBy: string) => ({
        data: zeroRows,
        currentOrderBy,
        fallbackOrderBy: 'variation',
        onSort,
        projectionKey,
        savingsSelector: (item: any) => item?.estimated_monthly_savings,
      });

      const { rerender } = renderHook(props => useSavingsFallbackSort(props), {
        initialProps: options('short_term-cost', 'estimated_monthly_savings'),
      });
      expect(onSort).toHaveBeenCalledWith('variation', false);

      // URL now carries the fallback order; the next pass re-arms.
      rerender(options('short_term-cost', 'variation'));
      expect(onSort).toHaveBeenCalledTimes(1);

      // The user re-selects the savings column under a new term. Everything is
      // still zero there, so the fallback must fire again — the old
      // fingerprint for the same length and order must not suppress it.
      rerender(options('long_term-cost', 'estimated_monthly_savings'));
      expect(onSort).toHaveBeenCalledTimes(2);
      expect(onSort).toHaveBeenLastCalledWith('variation', false);
    });

    it('re-checks a new projection while still sitting on the fallback sort, without re-sorting', () => {
      const zeroRows = [{ estimated_monthly_savings: { value: 0 } }];
      const onSort = jest.fn();
      const options = (projectionKey: string, currentOrderBy: string) => ({
        data: zeroRows,
        currentOrderBy,
        fallbackOrderBy: 'variation',
        onSort,
        projectionKey,
        savingsSelector: (item: any) => item?.estimated_monthly_savings,
      });

      const { rerender } = renderHook(props => useSavingsFallbackSort(props), {
        initialProps: options('short_term-cost', 'estimated_monthly_savings'),
      });
      expect(onSort).toHaveBeenCalledTimes(1);

      rerender(options('short_term-cost', 'variation'));
      // Still nothing to sort under the new term — the sort is already right,
      // so this is a silent re-arm, not another onSort.
      rerender(options('long_term-cost', 'variation'));
      expect(onSort).toHaveBeenCalledTimes(1);
    });

    // #1202 (V21-LEG1-K2-04): all six call sites pass inline-arrow selectors
    // and onSort callbacks; the effect must treat a plain re-render as
    // identity, not as a new data set.
    it('does not re-run the check when only the callbacks change identity', () => {
      const selectorCalls = jest.fn((item: any) => item?.estimated_monthly_savings);
      const onSort = jest.fn();
      const data = [{ estimated_monthly_savings: { value: 12 } }];

      const { rerender } = renderHook(() =>
        useSavingsFallbackSort({
          data,
          currentOrderBy: 'estimated_monthly_savings',
          // Fresh arrows every render, exactly like the call sites.
          savingsSelector: (item: any) => selectorCalls(item),
          fallbackOrderBy: 'variation',
          onSort: (orderBy, isAscending) => onSort(orderBy, isAscending),
        })
      );

      rerender();
      rerender();

      expect(selectorCalls).toHaveBeenCalledTimes(1);
    });

    // #1202 (V21-LEG5-UI-A-02-K2, #1034 residue): the default Hosted-clusters
    // view serves grouped rows whose savings live on `estimated_savings` (the
    // data table reads item.estimated_savings at :94), not under
    // `recommendations` — a flat-row selector fires the fallback for a
    // nonzero-savings grouped page.
    it('does not fall back for grouped rows with nonzero top-level savings', () => {
      const groupedRows = [{ estimated_savings: { value: 12, units: 'USD' } }, { estimated_savings: null }];
      const onSort = jest.fn();
      renderHook(() =>
        useSavingsFallbackSort({
          data: groupedRows,
          currentOrderBy: 'estimated_monthly_savings',
          savingsSelector: hcpSavingsSelector,
          fallbackOrderBy: 'cpu_variation_short_cost',
          onSort,
        })
      );

      expect(onSort).not.toHaveBeenCalled();
    });

    it('every list call site passes the projection key, so a term switch re-identifies the data set', () => {
      const callers = [
        'optimizationsContainersTable/optimizationsContainersTable.tsx',
        'optimizationsHcpTable/optimizationsHcpTable.tsx',
        'optimizationsNamespacesTable/optimizationsNamespacesTable.tsx',
        'optimizationsNodesTable/optimizationsNodesTable.tsx',
        'optimizationsPvcsTable/optimizationsPvcsTable.tsx',
        'optimizationsVmsTable/optimizationsVmsTable.tsx',
      ];
      const failures: string[] = [];

      for (const file of callers) {
        const source = fs.readFileSync(path.join(__dirname, file), 'utf-8');
        const start = source.indexOf('useSavingsFallbackSort({');
        if (start === -1) {
          failures.push(`${file}: no useSavingsFallbackSort call found — scan needs a new anchor`);
          continue;
        }
        const block = source.slice(start, source.indexOf('});', start));
        if (!block.includes('projectionKey:')) {
          failures.push(
            `${file}: the fallback call omits projectionKey, so a term/engine switch does not re-identify the data set and a stale fallback decision is inherited`
          );
        }
      }

      expect(failures).toEqual([]);
    });
  });
});
