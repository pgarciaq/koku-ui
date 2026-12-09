import type { QualitySummaryBucket } from 'api/ros/quality';

/**
 * Chart/KPI shaping for the quality dashboard (#1039).
 *
 * The header used to reduce the current page of at most 50 rows, so every
 * number moved when the table paged or re-sorted. The dashboard now renders
 * these helpers from the server-side period aggregate instead. Keeping the
 * shaping here (rather than inline in the chart) is what lets the tests pin it
 * without mounting Victory.
 */

export interface QualitySeriesPoint {
  x: string;
  y: number | null;
  name: string;
}

export interface QualityChartSeries {
  stability: QualitySeriesPoint[];
  adoption: QualitySeriesPoint[];
  oom: QualitySeriesPoint[];
}

/** Rates arrive as 0.0-1.0 shares; the cards and chart axes show percent. */
export const formatRate = (value: number | null | undefined): string => {
  if (value == null) {
    return '—';
  }
  return `${(value * 100).toFixed(1)}%`;
};

/**
 * `YYYY-MM-DD` is a UTC day from the server. Parsing and formatting in UTC keeps
 * a date from sliding to the previous day in negative-offset browsers.
 */
export const formatDayLabel = (date: string): string =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

const percentPoint = (date: string, value: number | null, name: string): QualitySeriesPoint => ({
  x: formatDayLabel(date),
  // null breaks the line instead of drawing a fake 0% dip for a day whose rows
  // carry no stability score.
  y: value == null ? null : parseFloat((value * 100).toFixed(1)),
  name,
});

export const buildQualitySeries = (buckets: QualitySummaryBucket[]): QualityChartSeries => {
  const ordered = [...buckets].sort((a, b) => a.date.localeCompare(b.date));
  return {
    stability: ordered.map(b => percentPoint(b.date, b.stability_pct, 'stability')),
    adoption: ordered.map(b => percentPoint(b.date, b.adoption_pct, 'adoption')),
    oom: ordered.map(b => ({
      x: formatDayLabel(b.date),
      y: b.oom_events_total,
      name: 'oom',
    })),
  };
};
