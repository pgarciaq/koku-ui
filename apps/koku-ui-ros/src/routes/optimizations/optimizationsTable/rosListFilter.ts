import { expandTagFilters } from 'routes/utils/filter';

/**
 * The filter keys each ROS list route declares as read.
 *
 * Copied from the backend route vocabulary,
 * `ros-ocp-backend/internal/api/queryvocab/vocab.go`. `QueryKeyGate` (#961)
 * answers 400 for a `filter[...]` key the matched route does not declare, so a
 * key missing here must not be sent nested — that would be a broken page, not
 * a filtered list. Key names are verbatim: the gate compares spellings.
 *
 * Tag filters (`tag:<key>`) are the exception. The gate accepts them on every
 * route without consulting the vocabulary, so they never need an entry.
 */

/** `GET /api/cost-management/v1/recommendations/openshift` (vocab.go:87) */
export const genericRecommendationsFilterKeys: readonly string[] = [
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
];

/** `GET /api/cost-management/v1/recommendations/openshift/namespaces` (vocab.go:104) */
export const namespaceRecommendationsFilterKeys: readonly string[] = [
  'category',
  'cluster',
  'engine',
  'idle_state',
  'project',
  'stale',
  'term',
];

/** `GET /api/cost-management/v1/recommendations/openshift/hcp` (vocab.go:327) */
export const hcpRecommendationsFilterKeys: readonly string[] = [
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
];

export interface RosListFilterParts {
  /** Keys this route declares, to be sent nested as `filter[<key>]`. */
  filter: Record<string, any>;
  /** Expanded tag filters, already `filter[tag:<key>]` spelled. */
  tagFilters: Record<string, any>;
}

/**
 * Splits page filter state into the parts a list request may carry, keeping
 * only keys the receiving route declares. An undeclared key is dropped rather
 * than forwarded: since #961 forwarding it as `filter[...]` is a 400 page.
 *
 * `filter_by` arrives from the page URL (`filter_by[<key>]`, see
 * `routes/utils/useUrlState.ts`) and from a table toolbar.
 */
export const splitRosListFilter = (
  filterBy: Record<string, any> | undefined,
  allowedKeys: readonly string[]
): RosListFilterParts => {
  const filter: Record<string, any> = {};
  const tagFilters: Record<string, any> = {};

  for (const [key, value] of Object.entries(expandTagFilters(filterBy))) {
    if (key.startsWith('filter[tag:')) {
      tagFilters[key] = value;
    } else if (allowedKeys.includes(key)) {
      filter[key] = value;
    }
  }

  return { filter, tagFilters };
};
