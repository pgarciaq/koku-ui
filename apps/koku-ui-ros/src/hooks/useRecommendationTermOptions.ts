import type { RecommendationTermSetting, RecommendationTermSettingsType } from 'api/ros/termSettings';
import { fetchRecommendationTermSettings } from 'api/ros/termSettings';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useIntl } from 'react-intl';
import {
  buildRecommendationTermSelectOptions,
  defaultPvcTermSettings,
  defaultVmTermSettings,
  type RecommendationTermSelectOption,
} from 'routes/optimizations/optimizationsTable/recommendationTermLabels';

/**
 * Term settings change rarely, so a successful response is reused. #1063: a
 * failed fetch used to be cached as `[]` (or the PVC defaults) for the whole
 * session, so every later mount showed an empty dropdown with no retry. Now
 * only successful responses are cached, and the hook exposes `isError`/`retry`.
 */
const CACHE_TTL_MS = 5 * 60 * 1000;

interface CacheEntry {
  loadedAt: number;
  terms: RecommendationTermSetting[];
}

const termSettingsCache = new Map<RecommendationTermSettingsType, CacheEntry>();
const termSettingsInflight = new Map<RecommendationTermSettingsType, Promise<RecommendationTermSetting[]>>();

function isFresh(entry: CacheEntry): boolean {
  return Date.now() - entry.loadedAt < CACHE_TTL_MS;
}

function fetchTerms(recommendationType: RecommendationTermSettingsType): Promise<RecommendationTermSetting[]> {
  const cached = termSettingsCache.get(recommendationType);
  if (cached && isFresh(cached)) {
    return Promise.resolve(cached.terms);
  }

  const pending = termSettingsInflight.get(recommendationType);
  if (pending) {
    return pending;
  }

  const request = fetchRecommendationTermSettings(recommendationType)
    .then(response => {
      const terms = response.data.terms;
      // An empty list is usually "no terms configured yet"; caching it would
      // hide a later fix for the rest of the session.
      if (terms.length > 0) {
        termSettingsCache.set(recommendationType, { loadedAt: Date.now(), terms });
      }
      return terms;
    })
    .finally(() => {
      termSettingsInflight.delete(recommendationType);
    });

  termSettingsInflight.set(recommendationType, request);
  return request;
}

export interface UseRecommendationTermOptionsResult {
  /** The last fetch failed; `termOptions` is a fallback and `retry` refetches. */
  isError: boolean;
  isLoading: boolean;
  /** Raw term settings from the API (includes min_data_days for trend gating). */
  termSettings: RecommendationTermSetting[];
  termOptions: RecommendationTermSelectOption[];
  retry: () => void;
}

export function useRecommendationTermOptions(
  recommendationType: RecommendationTermSettingsType
): UseRecommendationTermOptionsResult {
  const intl = useIntl();
  const [loaded, setLoaded] = useState<{
    type: RecommendationTermSettingsType;
    terms: RecommendationTermSetting[];
  } | null>(null);
  const [isError, setIsError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setIsError(false);
    setIsLoading(true);
    fetchTerms(recommendationType)
      .then(terms => {
        if (!cancelled) {
          setLoaded({ type: recommendationType, terms });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setIsError(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, recommendationType]);

  const retry = useCallback(() => {
    termSettingsCache.delete(recommendationType);
    setAttempt(current => current + 1);
  }, [recommendationType]);

  const terms = loaded?.type === recommendationType ? loaded.terms : null;
  // Error-path families (#1202): PVC keeps its own 7/30/90 and VM its own
  // 7/15/30 (the server's documented windows), so a failed settings fetch
  // cannot relabel them with the container family's 1/7/15. Container-family
  // types (container/namespace/node/gpu — node and gpu default to the
  // container table by ADR-0346) keep [], which the projection toolbar's
  // CONTAINER_TERM_OPTIONS covers by design.
  const fallback = useMemo(
    () =>
      recommendationType === 'pvc'
        ? defaultPvcTermSettings()
        : recommendationType === 'vm'
          ? defaultVmTermSettings()
          : [],
    [recommendationType]
  );

  const termOptions = useMemo(
    () => buildRecommendationTermSelectOptions(intl, terms ?? fallback),
    [fallback, intl, terms]
  );

  const termSettings = terms ?? fallback;

  return {
    isError,
    isLoading: isLoading && terms === null,
    retry,
    termOptions,
    termSettings,
  };
}

/** Visible for unit tests that need a fresh settings fetch. */
export function clearRecommendationTermSettingsCache(): void {
  termSettingsCache.clear();
  termSettingsInflight.clear();
}
