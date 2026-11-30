import { useEffect, useState } from 'react';

/**
 * Detects when all visible rows have null/zero savings and triggers a one-time
 * fallback sort by a variation field instead. Prevents infinite loops by tracking
 * whether the fallback has already been applied for the current data set.
 */
export interface UseSavingsFallbackSortOptions {
  data: any[] | undefined;
  currentOrderBy: string | undefined;
  savingsField?: string;
  fallbackOrderBy: string;
  fallbackOrderHow?: string;
  onSort: (orderBy: string, isAscending: boolean) => void;
}

export function useSavingsFallbackSort({
  data,
  currentOrderBy,
  savingsField = 'estimated_monthly_savings',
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

    if (currentOrderBy !== savingsField) {
      return;
    }

    const allZeroOrNull = data.every(item => {
      const savings = item?.[savingsField] ?? item?.estimated_monthly_savings;
      if (savings == null) {
        return true;
      }
      const val = typeof savings === 'object' ? savings.value : savings;
      return val == null || Number(val) === 0;
    });

    if (allZeroOrNull) {
      setAppliedFingerprint(fingerprint);
      onSort(fallbackOrderBy, fallbackOrderHow !== 'asc');
    }
  }, [data, currentOrderBy, savingsField, fallbackOrderBy, fallbackOrderHow, onSort, appliedFingerprint]);

  const isFallbackActive = appliedFingerprint !== null && currentOrderBy === fallbackOrderBy;

  return { isFallbackActive };
}
