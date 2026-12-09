import { getConfiguration, getLinkState } from './utils';
import { data } from '../optimizationsBreakdown/data';

// The list/table callers pass the whole recommendation item (getRequestProps),
// whose native envelope is `{ recommendations: { current, recommendation_terms } }`.
const recommendationItem = data.data[0];

describe('getConfiguration', () => {
  test('normalizes the native item envelope into formatted and raw request values', () => {
    const formatted = getConfiguration(recommendationItem, true, false);
    const raw = getConfiguration(recommendationItem, false, false);

    expect(formatted?.cpu_request_current).toBe('1.1 cores');
    expect(formatted?.cpu_variation).toContain('-0.17');
    expect(formatted?.memory_request_current).toBe('50.21 MiB');
    expect(formatted?.memory_variation).toContain('MiB');

    expect(raw?.cpu_request_current).toBe(1.1);
    expect(raw?.cpu_variation).toBeCloseTo(-0.17, 10);
    expect(raw?.memory_request_current).toBe(50.21);
    expect(raw?.memory_variation).toBeCloseTo(187.99, 10);
  });

  test('still accepts the legacy flat shape', () => {
    const legacy = {
      cpu_request_current: { value: 5, format: 'cores' },
      cpu_variation: { value: -0.17, format: 'cores' },
    };

    expect(getConfiguration(legacy, true, false)?.cpu_request_current).toBe('5 cores');
    expect(getConfiguration(legacy, false, false)?.cpu_request_current).toBe(5);
    expect(getConfiguration(legacy, false, false)?.cpu_variation).toBe(-0.17);
  });

  test('returns undefined when values are missing', () => {
    expect(getConfiguration(undefined, true, false)).toBeUndefined();
  });

  // #1062: `if (!value)` treated a legitimate 0 as absent, so a container whose
  // current request is 0 rendered "—" instead of 0.
  test('renders a legitimate zero amount instead of treating it as absent', () => {
    const idle = {
      cpu_request_current: { value: 0, format: 'cores' },
      cpu_variation: { value: 0, format: 'cores' },
    };

    expect(getConfiguration(idle, false, false)?.cpu_request_current).toBe(0);
    expect(getConfiguration(idle, true, false)?.cpu_request_current).not.toBe('');
    expect(getConfiguration(idle, true, false)?.cpu_request_current).toContain('0');
  });
});

describe('getLinkState', () => {
  const queryStateName = 'optimizationsDetailsState';

  test('merges location, link, and query state', () => {
    const result = getLinkState({
      breadcrumbPath: '/optimizations/details',
      linkState: {
        existing: true,
        [queryStateName]: {
          breadcrumbPath: '/old-path',
        },
      },
      location: {
        state: {
          fromPage: 'details',
        },
      } as any,
      query: {
        interval: 'medium_term',
        optimizationType: 'performance',
      },
      queryStateName,
    });

    expect(result).toEqual({
      existing: true,
      fromPage: 'details',
      [queryStateName]: {
        breadcrumbPath: '/optimizations/details',
        interval: 'medium_term',
        optimizationType: 'performance',
      },
    });
  });
});
