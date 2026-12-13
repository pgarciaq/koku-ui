import { useEffect, useRef, useState } from 'react';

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
 *
 * The data set is identified by `data.length`, `currentOrderBy` and
 * `projectionKey` (#1202): the selector reads the selected term/engine, so the
 * same row count under a different projection is a *different* data set. An
 * armed fallback must not survive a projection switch, and a needed fallback
 * must not be suppressed because an older projection produced the same length
 * and order key.
 */
export interface UseSavingsFallbackSortOptions {
  data: any[] | undefined;
  currentOrderBy: string | undefined;
  /** Extra fingerprint identity: the projection inputs (term/engine) the
   *  savingsSelector reads. A change re-identifies the data set. */
  projectionKey?: string;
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
  projectionKey,
  savingsSelector,
  savingsOrderBy = 'estimated_monthly_savings',
  fallbackOrderBy,
  fallbackOrderHow = 'desc',
  onSort,
}: UseSavingsFallbackSortOptions) {
  // State, not a ref: `isFallbackActive` is derived during render, where reading
  // a ref is neither reactive nor permitted by react-hooks/refs. The
  // fingerprint doubles as the effect's loop guard.
  const [appliedFingerprint, setAppliedFingerprint] = useState<string | null>(null);

  // #1202 (V21-LEG1-K2-04): every call site passes inline-arrow selectors and
  // onSort callbacks — a new identity each render. Reading them through refs
  // keeps the effect's dependencies to the values that actually identify a
  // data set, so a plain re-render cannot re-run the check. The sync effect
  // is declared before the check, so each evaluation reads the callbacks of
  // the render that produced its inputs.
  const savingsSelectorRef = useRef(savingsSelector);
  const onSortRef = useRef(onSort);
  useEffect(() => {
    savingsSelectorRef.current = savingsSelector;
    onSortRef.current = onSort;
  });

  useEffect(() => {
    if (!data || data.length === 0) {
      return;
    }

    const fingerprint = `${data.length}-${currentOrderBy}-${projectionKey ?? ''}`;
    if (appliedFingerprint === fingerprint) {
      return;
    }

    const isAllZeroOrNull = () =>
      data.every(item => {
        const savings = savingsSelectorRef.current(item);
        if (savings == null) {
          return true;
        }
        const val = typeof savings === 'object' ? (savings as { value?: unknown }).value : savings;
        return val == null || Number(val) === 0;
      });

    if (currentOrderBy === savingsOrderBy) {
      if (isAllZeroOrNull()) {
        setAppliedFingerprint(fingerprint);
        onSortRef.current(fallbackOrderBy, fallbackOrderHow === 'asc');
      }
      return;
    }

    // #1202 (V21-LEG1-K2-01): the fallback once fired for an older data set and
    // the sort is still sitting on the fallback field. A new data set (a
    // projection change, or any fingerprint change while here) must not
    // inherit that decision: re-check, restore the requested savings sort
    // when there is something to sort, and re-arm silently when there is not.
    if (currentOrderBy === fallbackOrderBy && appliedFingerprint !== null) {
      if (isAllZeroOrNull()) {
        setAppliedFingerprint(fingerprint);
      } else {
        setAppliedFingerprint(null);
        onSortRef.current(savingsOrderBy, false);
      }
      return;
    }
  }, [appliedFingerprint, currentOrderBy, data, fallbackOrderBy, fallbackOrderHow, projectionKey, savingsOrderBy]);

  const isFallbackActive = appliedFingerprint !== null && currentOrderBy === fallbackOrderBy;

  return { isFallbackActive };
}
