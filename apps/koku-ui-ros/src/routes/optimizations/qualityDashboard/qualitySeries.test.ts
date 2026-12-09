import type { QualitySummaryBucket } from 'api/ros/quality';

import { buildQualitySeries, formatDayLabel, formatRate } from './qualitySeries';

// #1039: the dashboard's trend lines used to bucket whatever page of rows the
// table showed. They now plot the daily buckets of the period aggregate, so the
// mapping from bucket to series is the contract that keeps the header honest.

const bucket = (overrides: Partial<QualitySummaryBucket>): QualitySummaryBucket => ({
  date: '2026-04-01',
  recommendation_count: 10,
  stability_pct: 0.5,
  adoption_pct: 0.5,
  oom_events_total: 0,
  ...overrides,
});

describe('formatRate', () => {
  it('converts a 0.0-1.0 share to one-decimal percent', () => {
    expect(formatRate(0.824)).toBe('82.4%');
    expect(formatRate(0)).toBe('0.0%');
    expect(formatRate(1)).toBe('100.0%');
  });

  it('renders an em dash when the population produced no rate', () => {
    expect(formatRate(null)).toBe('—');
    expect(formatRate(undefined)).toBe('—');
  });
});

describe('buildQualitySeries', () => {
  it('orders buckets by date regardless of arrival order', () => {
    const series = buildQualitySeries([
      bucket({ date: '2026-04-03', stability_pct: 0.9 }),
      bucket({ date: '2026-04-01', stability_pct: 0.1 }),
      bucket({ date: '2026-04-02', stability_pct: 0.5 }),
    ]);

    expect(series.stability.map(p => p.x)).toEqual([
      formatDayLabel('2026-04-01'),
      formatDayLabel('2026-04-02'),
      formatDayLabel('2026-04-03'),
    ]);
    expect(series.stability.map(p => p.y)).toEqual([10, 50, 90]);
  });

  it('scales stability and adoption by 100 and passes OOM counts through', () => {
    const series = buildQualitySeries([
      bucket({ date: '2026-04-01', stability_pct: 0.725, adoption_pct: 0.25, oom_events_total: 4 }),
    ]);

    expect(series.stability[0]).toMatchObject({ y: 72.5, name: 'stability' });
    expect(series.adoption[0]).toMatchObject({ y: 25, name: 'adoption' });
    expect(series.oom[0]).toMatchObject({ y: 4, name: 'oom' });
  });

  it('breaks the rate lines on a day with nothing to average, without faking 0%', () => {
    const series = buildQualitySeries([
      bucket({ date: '2026-04-01', stability_pct: null, adoption_pct: null }),
      bucket({ date: '2026-04-02', stability_pct: 0.5, adoption_pct: 0 }),
    ]);

    expect(series.stability.map(p => p.y)).toEqual([null, 50]);
    expect(series.adoption.map(p => p.y)).toEqual([null, 0]);
    // A real zero and an absent value must not be conflated.
    expect(series.adoption[1].y).toBe(0);
  });

  it('formats a day label in UTC so a date cannot slide back a day', () => {
    // The reference is computed with an explicit UTC zone: the label is the
    // server's calendar day, not the viewer's.
    expect(formatDayLabel('2026-04-01')).toBe(
      new Date('2026-04-01T00:00:00Z').toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
      })
    );
    expect(formatDayLabel('2026-04-01')).toContain('1');
  });

  it('returns empty series for an empty population', () => {
    const series = buildQualitySeries([]);

    expect(series.stability).toEqual([]);
    expect(series.adoption).toEqual([]);
    expect(series.oom).toEqual([]);
  });
});
