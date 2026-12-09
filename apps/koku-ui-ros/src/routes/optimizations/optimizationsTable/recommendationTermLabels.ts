import type { RecommendationTermSetting } from 'api/ros/termSettings';
import messages from 'locales/messages';
import type { IntlShape } from 'react-intl';
import { Interval } from 'utils/commonTypes';

export const TERM_NAME_ORDER = ['short', 'medium', 'long'] as const;

export type RecommendationTermName = (typeof TERM_NAME_ORDER)[number];

export const TERM_NAME_TO_INTERVAL: Record<RecommendationTermName, Interval> = {
  short: Interval.short_term,
  medium: Interval.medium_term,
  long: Interval.long_term,
};

export const INTERVAL_TO_TERM_NAME: Record<string, RecommendationTermName> = {
  [Interval.short_term]: 'short',
  [Interval.medium_term]: 'medium',
  [Interval.long_term]: 'long',
};

/**
 * The VM settings route serves `short_term` / `medium_term` / `long_term`, the
 * container family `short` / `medium` / `long` — the backend's two spellings for
 * one term ordinal (#866). Both resolve to the same interval.
 */
export function termNameToInterval(name: string): Interval | undefined {
  return TERM_NAME_TO_INTERVAL[name.replace(/_term$/, '') as RecommendationTermName];
}

/** PVC plugin defaults from ros-ocp-backend/internal/plugins/pvc/plugin.go */
export const PVC_DEFAULT_TERM_WINDOWS: Record<RecommendationTermName, number> = {
  short: 7,
  medium: 30,
  long: 90,
};

export const PVC_DEFAULT_TERM_MIN_DATA: Record<RecommendationTermName, number> = {
  short: 3,
  medium: 14,
  long: 30,
};

export interface RecommendationTermSelectOption {
  label: string;
  value: string;
}

export function formatRecommendationTermWindowLabel(intl: IntlShape, windowDays: number): string {
  return intl.formatMessage(messages.recommendationTermWindowDays, { windowDays });
}

/**
 * Label for a term's window length. The three canonical Kruize windows reuse the
 * strings the toolbars shipped with, so the container family (1 / 7 / 15 days)
 * keeps its exact text; any other window — the VM family's 7 / 15 / 30, or an
 * org override of `window_days` — has no fixed string and reads "Last N days"
 * (#1149). Keyed by days, not by term position: these are window labels.
 */
export function formatTermWindowLabel(intl: IntlShape, windowDays: number): string {
  switch (windowDays) {
    case 1:
      return intl.formatMessage(messages.optimizationsShortTerm);
    case 7:
      return intl.formatMessage(messages.optimizationsMediumTerm);
    case 15:
      return intl.formatMessage(messages.optimizationsLongTerm);
    default:
      return formatRecommendationTermWindowLabel(intl, windowDays);
  }
}

export function defaultPvcTermSettings(): RecommendationTermSetting[] {
  return TERM_NAME_ORDER.map(name => ({
    name,
    min_data_days: PVC_DEFAULT_TERM_MIN_DATA[name],
    window_days: PVC_DEFAULT_TERM_WINDOWS[name],
  }));
}

export function buildRecommendationTermSelectOptions(
  intl: IntlShape,
  terms: RecommendationTermSetting[]
): RecommendationTermSelectOption[] {
  return TERM_NAME_ORDER.flatMap(name => {
    const term = findTerm(terms, name);
    return term
      ? [{ value: TERM_NAME_TO_INTERVAL[name], label: formatRecommendationTermWindowLabel(intl, term.window_days) }]
      : [];
  });
}

/** Term select options labelled by each term's own `window_days` (#1149). */
export function buildTermWindowOptions(
  intl: IntlShape,
  terms: RecommendationTermSetting[]
): RecommendationTermSelectOption[] {
  return TERM_NAME_ORDER.flatMap(name => {
    const term = findTerm(terms, name);
    return term ? [{ value: TERM_NAME_TO_INTERVAL[name], label: formatTermWindowLabel(intl, term.window_days) }] : [];
  });
}

function findTerm(
  terms: RecommendationTermSetting[],
  name: RecommendationTermName
): RecommendationTermSetting | undefined {
  return terms.find(term => termNameToInterval(term.name) === TERM_NAME_TO_INTERVAL[name]);
}

export function getRecommendationTermLabel(
  termOptions: RecommendationTermSelectOption[],
  termName: RecommendationTermName
): string {
  const interval = TERM_NAME_TO_INTERVAL[termName];
  return termOptions.find(option => option.value === interval)?.label ?? termName;
}
