import { addQueryFilter, expandTagFilters } from './filter';
import { handleOnFilterAdded } from './query';

describe('expandTagFilters', () => {
  it('returns empty object for undefined input', () => {
    expect(expandTagFilters(undefined)).toEqual({});
  });

  it('returns empty object for empty input', () => {
    expect(expandTagFilters({})).toEqual({});
  });

  it('passes non-tag filters through unchanged', () => {
    expect(expandTagFilters({ cluster: 'foo' })).toEqual({ cluster: 'foo' });
  });

  it('expands a single legacy tag string', () => {
    expect(expandTagFilters({ tag: 'key=value' })).toEqual({ 'filter[tag:key]': 'value' });
  });

  it('expands an array of different legacy tags', () => {
    expect(expandTagFilters({ tag: ['env=prod', 'app=web'] })).toEqual({
      'filter[tag:env]': 'prod',
      'filter[tag:app]': 'web',
    });
  });

  it('groups multiple values for the same legacy tag key into an array', () => {
    expect(expandTagFilters({ tag: ['env=prod', 'env=stage'] })).toEqual({
      'filter[tag:env]': ['prod', 'stage'],
    });
  });

  it('skips legacy entries without an = sign', () => {
    expect(expandTagFilters({ tag: 'invalidtag' })).toEqual({});
  });

  it('preserves non-tag filters alongside expanded legacy tags', () => {
    expect(expandTagFilters({ cluster: 'c1', tag: 'env=prod' })).toEqual({
      cluster: 'c1',
      'filter[tag:env]': 'prod',
    });
  });

  it('keeps an empty string value after =', () => {
    expect(expandTagFilters({ tag: 'key=' })).toEqual({ 'filter[tag:key]': '' });
  });

  it('skips entries where = is at position 0', () => {
    expect(expandTagFilters({ tag: '=value' })).toEqual({});
  });

  // New dropdown-selected format tests
  it('handles dropdown-selected tag:key format', () => {
    expect(expandTagFilters({ 'tag:env': 'prod' })).toEqual({ 'filter[tag:env]': 'prod' });
  });

  it('handles dropdown-selected tag:key with array values', () => {
    expect(expandTagFilters({ 'tag:env': ['prod', 'stage'] })).toEqual({
      'filter[tag:env]': ['prod', 'stage'],
    });
  });

  it('handles multiple dropdown-selected tag keys', () => {
    expect(expandTagFilters({ 'tag:env': 'prod', 'tag:app': 'web' })).toEqual({
      'filter[tag:env]': 'prod',
      'filter[tag:app]': 'web',
    });
  });

  it('handles mixed non-tag, legacy tag, and dropdown tag formats', () => {
    expect(
      expandTagFilters({
        cluster: 'c1',
        tag: 'region=us-east',
        'tag:env': 'prod',
      })
    ).toEqual({
      cluster: 'c1',
      'filter[tag:region]': 'us-east',
      'filter[tag:env]': 'prod',
    });
  });
});

describe('handleOnFilterAdded (#653)', () => {
  it('applies type-shaped cell filters to filter_by', () => {
    const next = handleOnFilterAdded({ limit: 10 }, { type: 'cluster', value: 'c1' } as any);
    expect(next.filter_by).toEqual({ cluster: ['c1'] });
  });

  it('applies hosted_cluster_id cell filters to filter_by', () => {
    const next = handleOnFilterAdded({ limit: 10 }, { type: 'hosted_cluster_id', value: 'hc-1' } as any);
    expect(next.filter_by).toEqual({ hosted_cluster_id: ['hc-1'] });
  });
});

describe('addQueryFilter wildcard (#1041)', () => {
  // Every URL-state list query derives from a `*BaseQuery` constant with no
  // `group_by`, so reading `newQuery.group_by[filterType]` threw inside the
  // toolbar handler and the `*` filter was silently dropped.
  it('adds a * filter when the query has no group_by', () => {
    const next = addQueryFilter({ limit: 10, offset: 0, term: 'short_term' } as any, 'project', '*', 'filter_by');
    expect(next.filter_by).toEqual({ project: ['*'] });
    expect(next.limit).toBe(10);
  });

  it('still skips a * filter that duplicates an existing group_by *', () => {
    const next = addQueryFilter({ group_by: { project: '*' } } as any, 'project', '*', 'filter_by');
    expect(next).toBeUndefined();
  });

  it('keeps a * filter when group_by is a different key', () => {
    const next = addQueryFilter({ group_by: { cluster: '*' } } as any, 'project', '*', 'filter_by');
    expect(next.filter_by).toEqual({ project: ['*'] });
  });
});
