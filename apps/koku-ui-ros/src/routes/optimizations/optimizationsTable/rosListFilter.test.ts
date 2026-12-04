import { getQuery } from 'api/queries/query';

import {
  genericRecommendationsFilterKeys,
  hcpRecommendationsFilterKeys,
  namespaceRecommendationsFilterKeys,
  splitRosListFilter,
} from './rosListFilter';

describe('splitRosListFilter', () => {
  it('returns empty parts for undefined input', () => {
    expect(splitRosListFilter(undefined, genericRecommendationsFilterKeys)).toEqual({ filter: {}, tagFilters: {} });
  });

  it('keeps keys the route declares', () => {
    const { filter, tagFilters } = splitRosListFilter(
      { category: 'oversized', cluster: 'c1', project: 'p1' },
      genericRecommendationsFilterKeys
    );
    expect(filter).toEqual({ category: 'oversized', cluster: 'c1', project: 'p1' });
    expect(tagFilters).toEqual({});
  });

  it('drops a key the route does not declare', () => {
    const { filter } = splitRosListFilter(
      { is_power_off_candidate: 'true', cluster: 'c1' },
      genericRecommendationsFilterKeys
    );
    expect(filter).toEqual({ cluster: 'c1' });
    expect(Object.keys(filter)).not.toContain('is_power_off_candidate');
  });

  it('drops a key declared by another route but not this one', () => {
    // `container` is a generic-route filter, `hosted_cluster_id` only HCP.
    const generic = splitRosListFilter({ container: 'c1', hosted_cluster_id: 'h1' }, genericRecommendationsFilterKeys);
    expect(generic.filter).toEqual({ container: 'c1' });

    const hcp = splitRosListFilter({ container: 'c1', hosted_cluster_id: 'h1' }, hcpRecommendationsFilterKeys);
    expect(hcp.filter).toEqual({ container: 'c1', hosted_cluster_id: 'h1' });
  });

  it('keeps same-valued keys distinct rather than merging them', () => {
    const { filter } = splitRosListFilter({ cluster: 'shared', project: 'shared' }, namespaceRecommendationsFilterKeys);
    expect(filter).toEqual({ cluster: 'shared', project: 'shared' });
    expect(Object.keys(filter)).toHaveLength(2);
  });

  it('does not smuggle a dropped key back under a declared name', () => {
    // Same value on a kept and a dropped key: a value-keyed implementation
    // would let the undeclared key arrive as `cluster`.
    const { filter } = splitRosListFilter(
      { cluster: 'value-1', is_power_off_candidate: 'value-1' },
      genericRecommendationsFilterKeys
    );
    expect(filter).toEqual({ cluster: 'value-1' });
  });

  it('preserves array values and their order', () => {
    const { filter } = splitRosListFilter({ cluster: ['b', 'a', 'b'] }, genericRecommendationsFilterKeys);
    expect(filter).toEqual({ cluster: ['b', 'a', 'b'] });
  });

  it('keeps tag filters that no allowlist names', () => {
    const { filter, tagFilters } = splitRosListFilter(
      { 'tag:env': 'prod', 'tag:app': ['web', 'api'] },
      genericRecommendationsFilterKeys
    );
    expect(filter).toEqual({});
    expect(tagFilters).toEqual({ 'filter[tag:env]': 'prod', 'filter[tag:app]': ['web', 'api'] });
  });

  it('keeps legacy tag strings and declared keys together', () => {
    const { filter, tagFilters } = splitRosListFilter(
      { tag: 'env=prod', cluster: 'c1' },
      genericRecommendationsFilterKeys
    );
    expect(filter).toEqual({ cluster: 'c1' });
    expect(tagFilters).toEqual({ 'filter[tag:env]': 'prod' });
  });

  it('sends declared keys nested so the request carries filter[...]', () => {
    const { filter, tagFilters } = splitRosListFilter(
      { category: 'oversized', 'tag:env': 'prod' },
      genericRecommendationsFilterKeys
    );
    expect(getQuery({ ...tagFilters, filter })).toBe('filter%5Bcategory%5D=oversized&filter%5Btag%3Aenv%5D=prod');
  });
});

describe('route filter key lists', () => {
  it('covers the keys each route declares, without extras', () => {
    // Mirrors ros-ocp-backend/internal/api/queryvocab/vocab.go; a change there
    // must be reflected here and in the comment naming the row.
    expect([...genericRecommendationsFilterKeys].sort()).toEqual(
      [
        'category',
        'cluster',
        'container',
        'engine',
        'gpu_classification',
        'gpu_idle_state',
        'gpu_model',
        'has_gpu',
        'idle_state',
        'project',
        'stale',
        'term',
        'workload',
        'workload_type',
      ].sort()
    );
    expect([...namespaceRecommendationsFilterKeys].sort()).toEqual(
      ['category', 'cluster', 'engine', 'idle_state', 'project', 'stale', 'term'].sort()
    );
    expect([...hcpRecommendationsFilterKeys].sort()).toEqual(
      [
        'cluster',
        'container',
        'engine',
        'hosted_cluster_id',
        'project',
        'scope',
        'stale',
        'term',
        'workload',
        'workload_type',
      ].sort()
    );
  });
});
