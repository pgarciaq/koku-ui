import type { RecommendationTermSetting } from 'api/ros/termSettings';

import { buildTermUpdates, deriveMinDataDays, effectiveMinDataDays } from './termSettingsPayload';

const term = (overrides: Partial<RecommendationTermSetting>): RecommendationTermSetting => ({
  name: 'short',
  window_days: 7,
  min_data_days: 3,
  decay_halflife_hours: 24,
  locked: false,
  is_default: false,
  ...overrides,
});

describe('deriveMinDataDays', () => {
  // The backend's engine.ComputeMinDataDays is integer division with a floor of
  // 1. The page used to fall back to ceil, so a 7-day window displayed 4 while
  // the backend would store 3 (#1040).
  it.each([
    [1, 1],
    [3, 1],
    [7, 3],
    [8, 4],
    [15, 7],
    [30, 15],
  ])('derives %i days as %i (floored, at least 1)', (windowDays, expected) => {
    expect(deriveMinDataDays(windowDays)).toBe(expected);
  });

  it('floors rather than rounds up', () => {
    expect(deriveMinDataDays(7)).not.toBe(Math.ceil(7 / 2));
  });
});

describe('effectiveMinDataDays', () => {
  it('keeps a stored value that differs from the derivation', () => {
    expect(effectiveMinDataDays(term({ min_data_days: 5, window_days: 7 }), 7)).toBe(5);
  });

  it('derives the value when the response carries none', () => {
    expect(effectiveMinDataDays(term({ min_data_days: undefined, window_days: 7 }), 7)).toBe(3);
  });

  it('clamps a stored value the backend would reject against the window being saved', () => {
    // min_data_days must be <= window_days; sending 5 with a 3-day window is a
    // guaranteed 422, so the page shows — and sends — the clamped value.
    expect(effectiveMinDataDays(term({ min_data_days: 5, window_days: 7 }), 3)).toBe(3);
  });

  it('tracks the live form window, not the loaded one', () => {
    expect(effectiveMinDataDays(term({ min_data_days: undefined, window_days: 7 }), 15)).toBe(7);
  });
});

describe('buildTermUpdates', () => {
  const formState = {
    short: { window_days: 9, decay_halflife_hours: 24 },
    medium: { window_days: 15, decay_halflife_hours: 168 },
    long: { window_days: 30, decay_halflife_hours: 360 },
  };

  it('omits an administrator-locked term so the request is not rejected (#1038)', () => {
    const updates = buildTermUpdates(
      [
        term({ name: 'short', locked: true }),
        term({ name: 'medium', window_days: 15, min_data_days: 7 }),
        term({ name: 'long', window_days: 30, min_data_days: 15 }),
      ],
      formState
    );

    expect(updates.map(u => u.name)).toEqual(['medium', 'long']);
  });

  it('sends every editable term, changed or not, because the endpoint replaces the set', () => {
    const updates = buildTermUpdates(
      [
        term({ name: 'short' }),
        term({ name: 'medium', window_days: 15, min_data_days: 7 }),
        term({ name: 'long', window_days: 30, min_data_days: 15 }),
      ],
      formState
    );

    expect(updates).toHaveLength(3);
  });

  it('sends the stored min_data_days back instead of omitting it (#1040)', () => {
    const updates = buildTermUpdates(
      [term({ name: 'short', window_days: 7, min_data_days: 5 })],
      { short: { window_days: 7, decay_halflife_hours: 24 } }
    );

    expect(updates[0]).toEqual({
      name: 'short',
      window_days: 7,
      decay_halflife_hours: 24,
      min_data_days: 5,
    });
  });

  it('derives min_data_days when the loaded response carried none', () => {
    const updates = buildTermUpdates(
      [term({ name: 'short', window_days: 7, min_data_days: undefined })],
      { short: { window_days: 8, decay_halflife_hours: 24 } }
    );

    expect(updates[0].min_data_days).toBe(4);
  });

  it('falls back to the loaded term when the form has no entry', () => {
    const updates = buildTermUpdates([term({ name: 'short', window_days: 7, min_data_days: 5 })], {});

    expect(updates[0]).toEqual({
      name: 'short',
      window_days: 7,
      decay_halflife_hours: 24,
      min_data_days: 5,
    });
  });
});
