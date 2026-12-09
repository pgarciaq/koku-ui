import { useEffect, useState } from 'react';

/**
 * Detects when all visible rows have null/zero savings and triggers a one-time
 * fallback sort by a variation field instead. Prevents infinite loops by tracking
 * whether the fallback has already been applied for the current data set.
 *
 * Savings are not flat on every table — containers, namespaces and HCP carry
 * them under `recommendations`, nodes under the selected term and engine — so
 * each caller supplies `savingsSelector` instead of the hook guessing a shape.
 * A wrong guess used to make the all-zero predicate vacuously true and fire the
 * fallback on every savings sort (#1087).
 */
export interface UseSavingsFallbackSortOptions {
  data: any[] | undefined;
  currentOrderBy: string | undefined;
  /** Extracts a row's savings; may return a number, `{ value }`, null or undefined. */
  savingsSelector: (item: any) => unknown;
  /** The `order_by` key that means "sort by savings". */
  savingsOrderBy?: string;
  fallbackOrderBy: string;
  fallbackOrderHow?: string;
  onSort: (orderBy: string, isAscending: boolean) => void;
}

export function useSavingsFallbackSort({
  data,
  currentOrderBy,
  savingsSelector,
  savingsOrderBy = 'estimated_monthly_savings',
  fallbackOrderBy,
  fallbackOrderHow = 'desc',
  onSort,
}: UseSavingsFallbackSortOptions) {
  // State, not a ref: `isFallbackActive` is derived during render, where reading
  // a ref is neither reactive nor permitted by react-hooks/refs. The fingerprint
  // doubles as the effect's loop guard.
  const [appliedFingerprint, setAppliedFingerprint] = useState<string | null>(null);

  useEffect(() => {
    if (!data || data.length === 0) {
      return;
    }

    const fingerprint = `${data.length}-${currentOrderBy}`;
    if (appliedFingerprint === fingerprint) {
      return;
    }

    if (currentOrderBy !== savingsOrderBy) {
      return;
    }

    const allZeroOrNull = data.every(item => {
      const savings = savingsSelector(item);
      if (savings == null) {
        return true;
      }
      const val = typeof savings === 'object' ? (savings as { value?: unknown }).value : savings;
      return val == null || Number(val) === 0;
    });

    if (allZeroOrNull) {
      setAppliedFingerprint(fingerprint);
      onSort(fallbackOrderBy, fallbackOrderHow === 'asc');
    }
  }, [
    data,
    currentOrderBy,
    savingsSelector,
    savingsOrderBy,
    fallbackOrderBy,
    fallbackOrderHow,
    onSort,
    appliedFingerprint,
  ]);

  const isFallbackActive = appliedFingerprint !== null && currentOrderBy === fallbackOrderBy;

  return { isFallbackActive };
}
