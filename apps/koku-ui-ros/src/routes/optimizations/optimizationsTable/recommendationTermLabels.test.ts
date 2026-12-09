import {
  buildRecommendationTermSelectOptions,
  buildTermWindowOptions,
  defaultPvcTermSettings,
  formatRecommendationTermWindowLabel,
  formatTermWindowLabel,
  getRecommendationTermLabel,
  PVC_DEFAULT_TERM_MIN_DATA,
  PVC_DEFAULT_TERM_WINDOWS,
  resolveColdStartMinDataDays,
} from './recommendationTermLabels';
import { Interval } from 'utils/commonTypes';

const intl = {
  formatMessage: (descriptor: { defaultMessage?: string }, values?: Record<string, number>) => {
    const template = descriptor.defaultMessage ?? '';
    if (!values) {
      return template;
    }
    return template
      .replace('{windowDays, number}', String(values.windowDays))
      .replace('{windowDays, plural, one {day} other {days}}', values.windowDays === 1 ? 'day' : 'days');
  },
} as any;

describe('recommendationTermLabels', () => {
  it('formats window labels with day count', () => {
    expect(formatRecommendationTermWindowLabel(intl, 7)).toBe('Last 7 days');
    expect(formatRecommendationTermWindowLabel(intl, 1)).toBe('Last 1 day');
  });

  it('builds select options from settings terms in short/medium/long order', () => {
    const options = buildRecommendationTermSelectOptions(intl, [
      { name: 'long', window_days: 90 },
      { name: 'short', window_days: 7 },
      { name: 'medium', window_days: 30 },
    ]);

    expect(options).toEqual([
      { value: Interval.short_term, label: 'Last 7 days' },
      { value: Interval.medium_term, label: 'Last 30 days' },
      { value: Interval.long_term, label: 'Last 90 days' },
    ]);
  });

  it('uses PVC plugin defaults when settings are unavailable', () => {
    const defaults = defaultPvcTermSettings();
    expect(defaults.map(term => term.window_days)).toEqual([
      PVC_DEFAULT_TERM_WINDOWS.short,
      PVC_DEFAULT_TERM_WINDOWS.medium,
      PVC_DEFAULT_TERM_WINDOWS.long,
    ]);
    expect(defaults.map(term => term.min_data_days)).toEqual([
      PVC_DEFAULT_TERM_MIN_DATA.short,
      PVC_DEFAULT_TERM_MIN_DATA.medium,
      PVC_DEFAULT_TERM_MIN_DATA.long,
    ]);
  });

  it('resolves API term names to select labels', () => {
    const options = buildRecommendationTermSelectOptions(intl, defaultPvcTermSettings());
    expect(getRecommendationTermLabel(options, 'medium')).toBe('Last 30 days');
  });

  // #1149: the VM settings route serves the `_term` spellings, which the name
  // lookup compared against the container family's bare names, so no VM term
  // ever matched and every VM label came from a hardcoded string.
  it('resolves the VM `_term` names as well as the bare container names', () => {
    const fromVmNames = buildRecommendationTermSelectOptions(intl, [
      { name: 'short_term', window_days: 7 },
      { name: 'medium_term', window_days: 15 },
      { name: 'long_term', window_days: 30 },
    ]);
    expect(fromVmNames).toEqual([
      { value: Interval.short_term, label: 'Last 7 days' },
      { value: Interval.medium_term, label: 'Last 15 days' },
      { value: Interval.long_term, label: 'Last 30 days' },
    ]);
  });

  it('formats known windows with their shipped strings and others by day count', () => {
    expect(formatTermWindowLabel(intl, 1)).toBe('Last 24 hrs (24h)');
    expect(formatTermWindowLabel(intl, 7)).toBe('Last 7 days (168h)');
    expect(formatTermWindowLabel(intl, 15)).toBe('Last 15 days (360h)');
    expect(formatTermWindowLabel(intl, 30)).toBe('Last 30 days');
    expect(formatTermWindowLabel(intl, 90)).toBe('Last 90 days');
  });

  it('builds window-labelled options for a VM family', () => {
    expect(
      buildTermWindowOptions(intl, [
        { name: 'short_term', window_days: 7 },
        { name: 'medium_term', window_days: 15 },
        { name: 'long_term', window_days: 30 },
      ])
    ).toEqual([
      { value: Interval.short_term, label: 'Last 7 days (168h)' },
      { value: Interval.medium_term, label: 'Last 15 days (360h)' },
      { value: Interval.long_term, label: 'Last 30 days' },
    ]);
  });

  // #1151: the table cold-start gates looked the active term up by bare name, so
  // every VM term missed and the gate always waited the container short term's
  // 3 days (`librobne/vm/vm_terms.go` is 3 / 7 / 15).
  const vmTerms = [
    { name: 'short_term', window_days: 7, min_data_days: 3 },
    { name: 'medium_term', window_days: 15, min_data_days: 7 },
    { name: 'long_term', window_days: 30, min_data_days: 15 },
  ];

  it('reads the cold-start minimum for the active term from `_term` settings', () => {
    expect(resolveColdStartMinDataDays(undefined, Interval.medium_term, vmTerms)).toBe(7);
    expect(resolveColdStartMinDataDays(undefined, Interval.long_term, vmTerms)).toBe(15);
  });

  it('defaults the cold-start term to the list default and keeps terse fallbacks', () => {
    const containerTerms = [{ name: 'short', window_days: 1, min_data_days: 1 }];
    // No term in the query: the list default is short_term, and its minimum is 1.
    expect(resolveColdStartMinDataDays(undefined, undefined, containerTerms)).toBe(1);
    // Term absent from the settings: the conservative 3-day gate, as shipped.
    expect(resolveColdStartMinDataDays(undefined, Interval.medium_term, containerTerms)).toBe(3);
    expect(resolveColdStartMinDataDays(undefined, Interval.medium_term, [])).toBe(3);
  });

  it('prefers the backend-reported minimum over the settings lookup', () => {
    expect(resolveColdStartMinDataDays(4, Interval.short_term, vmTerms)).toBe(4);
    expect(resolveColdStartMinDataDays(0, Interval.medium_term, vmTerms)).toBe(0);
  });
});
