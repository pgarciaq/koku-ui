import { act, renderHook } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';

import type { RosQuery } from 'api/queries/rosQuery';

import { deserializeQuery, serializeQuery, useUrlState } from './useUrlState';

const prefix = 'ns_';

describe('serializeQuery', () => {
  it('serializes limit', () => {
    const params = serializeQuery({ limit: 25 } as RosQuery, prefix);
    expect(params.get('ns_limit')).toBe('25');
  });

  it('serializes offset', () => {
    const params = serializeQuery({ offset: 10 } as RosQuery, prefix);
    expect(params.get('ns_offset')).toBe('10');
  });

  it('serializes after cursor', () => {
    const params = serializeQuery({ after: 'abc123' } as RosQuery, prefix);
    expect(params.get('ns_after')).toBe('abc123');
  });

  it('serializes order_by as key:direction', () => {
    const params = serializeQuery({ order_by: { project: 'asc' } } as RosQuery, prefix);
    expect(params.get('ns_order_by')).toBe('project:asc');
  });

  it('serializes filter_by with bracket notation', () => {
    const params = serializeQuery({ filter_by: { cluster: 'c1' } } as RosQuery, prefix);
    expect(params.get('ns_filter_by[cluster]')).toBe('c1');
  });

  it('serializes multi-value filter_by as repeated keys', () => {
    const params = serializeQuery({ filter_by: { cluster: ['c1', 'c2'] } } as RosQuery, prefix);
    expect(params.getAll('ns_filter_by[cluster]')).toEqual(['c1', 'c2']);
  });

  it('serializes term and engine', () => {
    const params = serializeQuery({ term: 'short_term', engine: 'cost' } as RosQuery, prefix);
    expect(params.get('ns_term')).toBe('short_term');
    expect(params.get('ns_engine')).toBe('cost');
  });

  it('omits keys with null or undefined values', () => {
    const params = serializeQuery({} as RosQuery, prefix);
    expect(Array.from(params.keys())).toHaveLength(0);
  });
});

describe('deserializeQuery', () => {
  it('returns empty partial for empty params', () => {
    expect(deserializeQuery(new URLSearchParams(), prefix)).toEqual({});
  });

  it('deserializes limit', () => {
    const params = new URLSearchParams('ns_limit=25');
    expect(deserializeQuery(params, prefix)).toMatchObject({ limit: 25 });
  });

  it('deserializes offset', () => {
    const params = new URLSearchParams('ns_offset=10');
    expect(deserializeQuery(params, prefix)).toMatchObject({ offset: 10 });
  });

  it('deserializes after cursor', () => {
    const params = new URLSearchParams('ns_after=abc123');
    expect(deserializeQuery(params, prefix)).toMatchObject({ after: 'abc123' });
  });

  it('deserializes order_by from key:direction format', () => {
    const params = new URLSearchParams('ns_order_by=project:asc');
    expect(deserializeQuery(params, prefix)).toMatchObject({
      order_by: { project: 'asc' },
    });
  });

  it('deserializes filter_by from bracket notation', () => {
    const params = new URLSearchParams('ns_filter_by[cluster]=c1');
    expect(deserializeQuery(params, prefix)).toMatchObject({
      filter_by: { cluster: 'c1' },
    });
  });

  it('deserializes repeated filter_by keys into an array', () => {
    const params = new URLSearchParams('ns_filter_by[cluster]=c1&ns_filter_by[cluster]=c2');
    expect(deserializeQuery(params, prefix)).toMatchObject({
      filter_by: { cluster: ['c1', 'c2'] },
    });
  });

  it('deserializes term and engine', () => {
    const params = new URLSearchParams('ns_term=medium_term&ns_engine=performance');
    expect(deserializeQuery(params, prefix)).toMatchObject({
      term: 'medium_term',
      engine: 'performance',
    });
  });

  it('ignores params without the prefix', () => {
    const params = new URLSearchParams('other_limit=99&ns_limit=10');
    const result = deserializeQuery(params, prefix);
    expect(result.limit).toBe(10);
    expect(result).not.toHaveProperty('other_limit');
  });
});

describe('serialize/deserialize roundtrip', () => {
  it('reconstructs original query', () => {
    const original: RosQuery = {
      limit: 25,
      offset: 10,
      after: 'cursor-token',
      order_by: { last_reported: 'desc' },
      filter_by: { cluster: 'c1', project: ['p1', 'p2'] },
    };
    const params = serializeQuery(original, prefix);
    const restored = deserializeQuery(params, prefix);
    expect(restored).toEqual({
      limit: 25,
      offset: 10,
      after: 'cursor-token',
      order_by: { last_reported: 'desc' },
      filter_by: { cluster: 'c1', project: ['p1', 'p2'] },
    });
  });

  it('roundtrips with an empty prefix', () => {
    const original: RosQuery = {
      limit: 10,
      order_by: { project: 'asc' },
    };
    const params = serializeQuery(original, '');
    const restored = deserializeQuery(params, '');
    expect(restored).toMatchObject({
      limit: 10,
      order_by: { project: 'asc' },
    });
  });

  it('roundtrips term and engine', () => {
    const original: RosQuery = {
      term: 'long_term',
      engine: 'performance',
      limit: 25,
    };
    const params = serializeQuery(original, prefix);
    const restored = deserializeQuery(params, prefix);
    expect(restored).toMatchObject({
      term: 'long_term',
      engine: 'performance',
      limit: 25,
    });
  });
});

describe('setQuery extra params (atomic sub+query navigation)', () => {
  const wrapper =
    (initialSearch: string) =>
    ({ children }: { children: React.ReactNode }) => (
      <MemoryRouter initialEntries={[`/optimizations?${initialSearch}`]}>{children}</MemoryRouter>
    );

  function useProbe(initialSearch: string) {
    const { query, setQuery } = useUrlState({ baseQuery: { limit: 10 } as RosQuery, prefix: 'hcp_' });
    const location = useLocation();
    return { query, setQuery, search: location.search, initialSearch };
  }

  test('group change and sub land in one URL: sub survives alongside serialized fields', () => {
    const { result } = renderHook(() => useProbe('sub=hosted&hcp_limit=10'), {
      wrapper: wrapper('sub=hosted&hcp_limit=10'),
    });

    act(() => {
      // Regression: two sequential navigations (sub, then query) built from
      // the same stale location.search dropped the sub param entirely, so
      // the toggle visibly did nothing with no console error.
      result.current.setQuery({ limit: 10, offset: 0 } as RosQuery, { sub: 'overhead' });
    });

    const params = new URLSearchParams(result.current.search);
    expect(params.get('sub')).toBe('overhead');
    expect(params.get('hcp_limit')).toBe('10');
    expect(params.get('hcp_offset')).toBe('0');
  });

  test('omitted extras leave other params untouched', () => {
    const { result } = renderHook(() => useProbe('sub=overhead&hcp_limit=10'), {
      wrapper: wrapper('sub=overhead&hcp_limit=10'),
    });

    act(() => {
      result.current.setQuery({ limit: 25 } as RosQuery);
    });

    const params = new URLSearchParams(result.current.search);
    expect(params.get('sub')).toBe('overhead');
    expect(params.get('hcp_limit')).toBe('25');
  });
});

// #1208 (V21-LEG5-UI-A-01-K2): #1003 fixed the order_by keys the tables write,
// but a bookmark written by the pre-#1003 UI still carries the rejected literal
// and the server answers 400 `invalid order_by value` — the list renders "Not
// available" for a URL that used to work. Deserialization upgrades the key, or
// drops it so the route default applies.
describe('stored URL order_by upgrades (#1208)', () => {
  const orderByOf = (search: string, urlPrefix: string) =>
    deserializeQuery(new URLSearchParams(search), urlPrefix).order_by;

  it.each([
    ['ctr_', 'cpu_current_request', 'cpu_request_current'],
    ['ctr_', 'memory_current_request', 'memory_request_current'],
    ['ns_', 'cpu_current_request', 'cpu_request_current'],
    ['ns_', 'memory_current_request', 'memory_request_current'],
    ['hcp_', 'cpu_current_request', 'cpu_request_current'],
    ['hcp_', 'memory_current_request', 'memory_request_current'],
    ['vm_', 'cluster_uuid', 'cluster_alias'],
  ])('%s %s is upgraded to %s', (urlPrefix, stored, accepted) => {
    expect(orderByOf(`${urlPrefix}order_by=${stored}:asc`, urlPrefix)).toEqual({ [accepted]: 'asc' });
  });

  it('drops a stored key that no route accepts any more', () => {
    // gpu_variation_short_cost was removed, not repointed (#1003): dropping the
    // entry lets the base query's own sort apply.
    expect(orderByOf('gpu_ts_order_by=gpu_variation_short_cost:asc', 'gpu_ts_')).toBeUndefined();
  });

  it.each([
    // `cluster_uuid` is a valid sort on these three routes — a key-only upgrade
    // map would silently sort the node and GPU tables by a VM alias instead.
    ['node_', 'cluster_uuid'],
    ['gpu_ts_', 'cluster_uuid'],
    ['gpu_mig_', 'cluster_uuid'],
    // The post-#1003 spelling passes through untouched.
    ['ctr_', 'cpu_request_current'],
    ['vm_', 'cluster_alias'],
    // An unknown literal still reaches the server: the 400 is what catches a
    // typo, and a permissive escape hatch would hide it.
    ['ctr_', 'some_future_key'],
  ])('%s %s is forwarded unchanged', (urlPrefix, key) => {
    expect(orderByOf(`${urlPrefix}order_by=${key}:desc`, urlPrefix)).toEqual({ [key]: 'desc' });
  });

  test('a dropped key leaves the route default in place', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <MemoryRouter initialEntries={['/optimizations?gpu_ts_order_by=gpu_variation_short_cost:asc']}>
        {children}
      </MemoryRouter>
    );
    const { result } = renderHook(
      () =>
        useUrlState({
          baseQuery: { limit: 10, order_by: { node_name: 'asc' } } as RosQuery,
          prefix: 'gpu_ts_',
        }),
      { wrapper }
    );

    expect(result.current.query.order_by).toEqual({ node_name: 'asc' });
  });

  test('an upgraded key reaches the hook query', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <MemoryRouter initialEntries={['/optimizations?vm_order_by=cluster_uuid:asc']}>{children}</MemoryRouter>
    );
    const { result } = renderHook(
      () => useUrlState({ baseQuery: { limit: 10 } as RosQuery, prefix: 'vm_' }),
      { wrapper }
    );

    expect(result.current.query.order_by).toEqual({ cluster_alias: 'asc' });
  });
});
