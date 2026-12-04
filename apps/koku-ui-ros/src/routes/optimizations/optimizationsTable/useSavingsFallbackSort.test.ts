import { renderHook } from '@testing-library/react';

import { useSavingsFallbackSort } from './useSavingsFallbackSort';

const zeroRows = [{ estimated_monthly_savings: { value: 0 } }, { estimated_monthly_savings: null }];
const savingRows = [{ estimated_monthly_savings: { value: 12 } }, { estimated_monthly_savings: null }];

describe('useSavingsFallbackSort', () => {
  it('reports the fallback as active once the list sorts by the fallback field', () => {
    const onSort = jest.fn();
    const options = {
      data: zeroRows,
      currentOrderBy: 'estimated_monthly_savings',
      fallbackOrderBy: 'variation',
      onSort,
    };
    const { result, rerender } = renderHook(props => useSavingsFallbackSort(props), { initialProps: options });

    expect(onSort).toHaveBeenCalledWith('variation', true);
    // Still sorted by savings: the fallback has been requested, not yet applied.
    expect(result.current.isFallbackActive).toBe(false);

    rerender({ ...options, currentOrderBy: 'variation' });
    expect(result.current.isFallbackActive).toBe(true);
  });

  it('leaves the savings sort alone when a row has savings', () => {
    const onSort = jest.fn();
    const { result } = renderHook(() =>
      useSavingsFallbackSort({
        data: savingRows,
        currentOrderBy: 'estimated_monthly_savings',
        fallbackOrderBy: 'variation',
        onSort,
      })
    );

    expect(onSort).not.toHaveBeenCalled();
    expect(result.current.isFallbackActive).toBe(false);
  });

  it('applies the fallback once per data set and order', () => {
    const onSort = jest.fn();
    const options = {
      data: zeroRows,
      currentOrderBy: 'estimated_monthly_savings',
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
        data: zeroRows,
        currentOrderBy: 'project',
        fallbackOrderBy: 'variation',
        onSort,
      })
    );

    expect(onSort).not.toHaveBeenCalled();
    expect(result.current.isFallbackActive).toBe(false);
  });
});
