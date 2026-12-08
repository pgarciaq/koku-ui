import type { RecommendationTermSetting, RecommendationTermSettingUpdate } from 'api/ros/termSettings';

export interface TermFormState {
  decay_halflife_hours: number;
  window_days: number;
}

/**
 * Mirror of the backend's `engine.ComputeMinDataDays`: half the window, rounded
 * **down**, at least 1. The page used to fall back to `ceil`, so it could show a
 * number the backend would never store (#1040).
 */
export const deriveMinDataDays = (windowDays: number): number => Math.max(1, Math.floor(windowDays / 2));

/**
 * The min_data_days this page displays and sends back (#1040).
 *
 * The stored value is preserved — the PUT replaces the whole row and would
 * otherwise re-derive `window_days / 2`, silently discarding a tenant value set
 * through the API. Only a value the backend rejects (larger than the window
 * being saved) is clamped, so what the page shows is always what it sends.
 */
export const effectiveMinDataDays = (
  term: Pick<RecommendationTermSetting, 'min_data_days'>,
  windowDays: number
): number => Math.min(term.min_data_days ?? deriveMinDataDays(windowDays), windowDays);

/**
 * PUT body for the term settings page.
 *
 * The endpoint upserts the terms it is given: a term omitted from the body
 * keeps its stored row, and DELETE is the reset verb (ros-ocp-backend #1145).
 * This function still sends every editable term so one save covers the page,
 * and it omits an administrator-locked term because the handler rejects any
 * payload that names one with 422 — the shape that used to fail every save on
 * the page (#1038). The resolver ignores a locked term's stored row entirely
 * (admin env wins), so omitting it cannot change its effective value, and its
 * stored row now survives until the lock is removed.
 */
export const buildTermUpdates = (
  terms: RecommendationTermSetting[],
  formState: Record<string, TermFormState>
): RecommendationTermSettingUpdate[] =>
  terms
    .filter(term => term.locked !== true)
    .map(term => {
      const fs = formState[term.name] ?? {
        decay_halflife_hours: term.decay_halflife_hours ?? 0,
        window_days: term.window_days,
      };
      return {
        name: term.name,
        window_days: fs.window_days,
        decay_halflife_hours: fs.decay_halflife_hours,
        min_data_days: effectiveMinDataDays(term, fs.window_days),
      };
    });
