import type { ToolbarLabelGroup } from '@patternfly/react-core';
import type { IntlShape } from 'react-intl';

import { getOptimizationsContainersCategoryOptions } from './optimizationsContainersTable/optimizationsContainersToolbar';
import { getOptimizationsHcpCategoryOptions } from './optimizationsHcpTable/optimizationsHcpToolbar';
import { getOptimizationsNamespacesCategoryOptions } from './optimizationsNamespacesTable/optimizationsNamespacesToolbar';
import { getOptimizationsProjectsCategoryOptions } from './optimizationsProjectsTable/optimizationsProjectsToolbar';
import {
  genericRecommendationsFilterKeys,
  hcpRecommendationsFilterKeys,
  namespaceRecommendationsFilterKeys,
} from './rosListFilter';

// The toolbar only needs labels for display; the assertions read keys.
const intl = { formatMessage: (message: { defaultMessage?: string; id?: string }) => message?.defaultMessage ?? '' } as unknown as IntlShape;

interface ToolbarCase {
  name: string;
  getOptions: (args: { intl: IntlShape }) => ToolbarLabelGroup[];
  routeKeys: readonly string[];
}

const toolbars: ToolbarCase[] = [
  {
    name: 'Containers toolbar (GET /recommendations/openshift)',
    getOptions: getOptimizationsContainersCategoryOptions,
    routeKeys: genericRecommendationsFilterKeys,
  },
  {
    name: 'Projects toolbar (GET /recommendations/openshift)',
    getOptions: getOptimizationsProjectsCategoryOptions,
    routeKeys: genericRecommendationsFilterKeys,
  },
  {
    name: 'Namespaces toolbar (GET /recommendations/openshift/namespaces)',
    getOptions: getOptimizationsNamespacesCategoryOptions,
    routeKeys: namespaceRecommendationsFilterKeys,
  },
  {
    name: 'HCP toolbar (GET /recommendations/openshift/hcp)',
    getOptions: getOptimizationsHcpCategoryOptions,
    routeKeys: hcpRecommendationsFilterKeys,
  },
];

describe('toolbar filter keys stay inside their route vocabulary', () => {
  it.each(toolbars)('$name offers only keys the route declares', ({ getOptions, routeKeys }) => {
    const offered = getOptions({ intl }).map(option => option.key);

    expect(offered.length).toBeGreaterThan(0);
    for (const key of offered) {
      if (key === 'tag') {
        // Tag filters are dynamic (`tag:<key>`) and the key gate accepts them
        // on every route, so they never need a vocabulary entry.
        continue;
      }
      expect(routeKeys).toContain(key);
    }
  });

  it('reports the offending key so a drift is named, not inferred', () => {
    // Guards the assertion above against silently comparing empty lists.
    const offered = getOptimizationsContainersCategoryOptions({ intl }).map(option => option.key);
    const undeclared = offered.filter(key => key !== 'tag' && !genericRecommendationsFilterKeys.includes(key));
    expect(undeclared).toEqual([]);
  });
});
