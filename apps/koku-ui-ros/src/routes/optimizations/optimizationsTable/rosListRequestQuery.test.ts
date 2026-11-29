import { getQuery } from 'api/queries/query';
import type { RosQuery } from 'api/queries/rosQuery';

import { buildOptimizationsTableQuery } from './optimizationsTable';
import { buildGenericRecommendationsQuery } from './useOptimizationsNamespacesReport';
import { buildHcpRecommendationsQuery } from './useHcpRecommendationsReport';
import { buildNamespaceRecommendationsQuery } from './useNamespaceRecommendationsReport';

// One fixture, four routes: each builder must accept only what its own route
// declares, so a key accepted by one and not another is the interesting case.
const filterBy = {
  category: 'oversized',
  cluster: 'from-filter',
  container: 'web',
  hosted_cluster_id: 'h1',
  is_power_off_candidate: 'true',
  'tag:env': 'prod',
};

const query: RosQuery = { filter_by: filterBy, limit: 10, offset: 0 };

const requestKeys = (arg: RosQuery) => [...new URLSearchParams(getQuery(arg)).keys()];

describe('list request builders keep every key inside the route vocabulary', () => {
  it('generic route sends declared keys nested and drops the rest', () => {
    const keys = requestKeys(buildGenericRecommendationsQuery({ cluster: 'prop-cluster', query }));

    expect(keys).toEqual(expect.arrayContaining(['filter[category]', 'filter[cluster]', 'filter[container]']));
    expect(keys).toEqual(expect.arrayContaining(['filter[tag:env]']));
    expect(keys).not.toContain('filter[hosted_cluster_id]');
    expect(keys).not.toContain('is_power_off_candidate');
    expect(keys).not.toContain('filter[is_power_off_candidate]');
  });

  it('namespaces route drops keys only the generic route declares', () => {
    const keys = requestKeys(buildNamespaceRecommendationsQuery({ cluster: 'prop-cluster', query }));

    expect(keys).toEqual(expect.arrayContaining(['filter[category]', 'filter[cluster]']));
    expect(keys).not.toContain('filter[container]');
    expect(keys).not.toContain('filter[hosted_cluster_id]');
    expect(keys).not.toContain('is_power_off_candidate');
  });

  it('HCP route keeps hosted_cluster_id and drops category', () => {
    const keys = requestKeys(buildHcpRecommendationsQuery({ cluster: 'prop-cluster', query }));

    expect(keys).toEqual(expect.arrayContaining(['filter[cluster]', 'filter[container]', 'filter[hosted_cluster_id]']));
    expect(keys).not.toContain('filter[category]');
    expect(keys).not.toContain('is_power_off_candidate');
  });

  it('legacy table sends the generic route vocabulary', () => {
    const keys = requestKeys(buildOptimizationsTableQuery({ cluster: 'prop-cluster', project: 'prop-project', query }));

    expect(keys).toEqual(expect.arrayContaining(['filter[category]', 'filter[container]', 'filter[project]']));
    expect(keys).not.toContain('filter[hosted_cluster_id]');
    expect(keys).not.toContain('is_power_off_candidate');
  });

  it.each([
    ['generic', buildGenericRecommendationsQuery],
    ['namespaces', buildNamespaceRecommendationsQuery],
    ['hcp', buildHcpRecommendationsQuery],
    ['legacy', buildOptimizationsTableQuery],
  ])('%s sends no filter key bare', (_name, build) => {
    const keys = requestKeys(build({ cluster: 'prop-cluster', query }) as RosQuery);

    // Bare filter names are the spelling the backend key gate never inspects
    // (#985), so a key that reaches the wire must be bracketed.
    const bare = keys.filter(key => !key.includes('[') && ['category', 'cluster', 'container', 'project'].includes(key));
    expect(bare).toEqual([]);
  });

  it('lets an explicit filter_by value win over the cluster prop', () => {
    const params = new URLSearchParams(getQuery(buildGenericRecommendationsQuery({ cluster: 'prop-cluster', query })));
    expect(params.get('filter[cluster]')).toBe('from-filter');
  });
});
