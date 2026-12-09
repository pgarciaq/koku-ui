import type { ToolbarLabelGroup } from '@patternfly/react-core';
import type { IntlShape } from 'react-intl';

// eslint-disable-next-line no-restricted-imports
import compiled from '../../../../locales/data.json';
import messagesList from 'locales/messages';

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

describe('every filter key resolves a visible label (#1042, #1064)', () => {
  // `intl` above returns each message's raw ICU source, so a missing `select`
  // branch still looks non-empty there. The automatic react-intl mock ignores a
  // passed catalog (it formats descriptor defaultMessages), so these use the
  // real implementation with locales/data.json — the catalog the UI renders —
  // where an unknown select value becomes an empty string.
  const realReactIntl = jest.requireActual('react-intl') as typeof import('react-intl');
  const compiledIntl = realReactIntl.createIntl({ locale: 'en', messages: compiled.en as never });

  const format = (id: keyof typeof messagesList, value: string) =>
    compiledIntl.formatMessage(messagesList[id], { value });

  it.each(toolbars)('$name labels every option it offers', ({ getOptions }) => {
    const options = getOptions({ intl: compiledIntl });

    expect(options.length).toBeGreaterThan(0);
    for (const option of options) {
      expect(format('filterByValues', option.key)).not.toBe('');
    }
  });

  it.each(toolbars)('$name gives every option a placeholder and an accessible name', ({ getOptions }) => {
    const options = getOptions({ intl: compiledIntl });

    for (const option of options) {
      const placeholderKey = (option as { placeholderKey?: string }).placeholderKey ?? option.key;
      const ariaLabelKey = (option as { ariaLabelKey?: string }).ariaLabelKey ?? option.key;
      expect(format('filterByPlaceholder', placeholderKey)).not.toBe('');
      expect(format('filterByInputAriaLabel', ariaLabelKey)).not.toBe('');
    }
  });
});
