import { renderHook } from '@testing-library/react';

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
});
