import { ROS_LIST_TERM } from 'api/ros/rosListParams';
import type { RecommendationTermSetting } from 'api/ros/termSettings';
import messages from 'locales/messages';
import type { IntlShape, MessageDescriptor } from 'react-intl';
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

/** The settings row for a term ordinal, whichever spelling the family serves. */
export function findTermSetting(
  termSettings: RecommendationTermSetting[],
  interval: string | undefined
): RecommendationTermSetting | undefined {
  return termSettings.find(term => termNameToInterval(term.name) === interval);
}

/**
 * The conservative gate the tables wait for when a term's own minimum is
 * unknown: the container family's short-term minimum, as shipped.
 */
export const COLD_START_FALLBACK_MIN_DATA_DAYS = 3;

/**
 * How many observation days a table's cold-start gate waits for, for the term
 * the list is showing.
 *
 * The backend reports `meta.min_data_days` for the projected term (#997), and
 * that value wins. When a partial or older response omits it, the term's own
 * `min_data_days` from `/settings/<family>/terms` answers — through
 * `findTermSetting`, because the VM family serves `short_term` /
 * `medium_term` / `long_term` while the container family serves `short` /
 * `medium` / `long`, and a bare-name comparison silently missed every VM term
 * and waited 3 days instead of 7 or 15 (#1151).
 */
export function resolveColdStartMinDataDays(
  reportMinDataDays: number | undefined,
  activeTerm: string | undefined,
  termSettings: RecommendationTermSetting[]
): number {
  if (reportMinDataDays != null) {
    return reportMinDataDays;
  }
  return findTermSetting(termSettings, activeTerm ?? ROS_LIST_TERM)?.min_data_days ?? COLD_START_FALLBACK_MIN_DATA_DAYS;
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

/** VM plugin defaults from the server's single source (ADR-0346,
 *  librobne/vm/vm_terms.go DefaultVMTermWindows): short 7 / medium 15 /
 *  long 30, min data 3 / 7 / 15. The VM family's error-path fallback (#1202)
 *  used to fall through to the container 1/7/15 windows. */
export const VM_DEFAULT_TERM_WINDOWS: Record<RecommendationTermName, number> = {
  short: 7,
  medium: 15,
  long: 30,
};

export const VM_DEFAULT_TERM_MIN_DATA: Record<RecommendationTermName, number> = {
  short: 3,
  medium: 7,
  long: 15,
};

export interface RecommendationTermSelectOption {
  label: string;
  value: string;
}

/** A term dropdown option whose label may still be a pre-formatted message. */
export interface TermWindowOption {
  label: string | MessageDescriptor;
  value: Interval;
}

/**
 * The container family's shipped window strings — 1 / 7 / 15 days. They are the
 * fallback only, while a family's settings are loading or unreadable; every
 * loaded family labels its options from `window_days` (#1149, #1153).
 */
export const CONTAINER_TERM_OPTIONS: TermWindowOption[] = [
  {
    label: messages.optimizationsShortTerm,
    value: Interval.short_term,
  },
  {
    label: messages.optimizationsMediumTerm,
    value: Interval.medium_term,
  },
  {
    label: messages.optimizationsLongTerm,
    value: Interval.long_term,
  },
];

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

export function defaultVmTermSettings(): RecommendationTermSetting[] {
  return TERM_NAME_ORDER.map(name => ({
    name,
    min_data_days: VM_DEFAULT_TERM_MIN_DATA[name],
    window_days: VM_DEFAULT_TERM_WINDOWS[name],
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
