import { render } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';

import { TAB_KEY_TO_INDEX } from '../useOptimizationsTabUrl';

import PvcBreakdown from './pvcBreakdown';

let asyncComponentProps: any;

jest.mock('@redhat-cloud-services/frontend-components/AsyncComponent', () => ({
  __esModule: true,
  default: (props: any) => {
    asyncComponentProps = props;
    return <span data-testid="async-component" />;
  },
}));

const renderBreakdown = () =>
  render(
    <MemoryRouter
      initialEntries={[
        {
          pathname: '/openshift/cost-management/optimizations/pvc',
          search: '?id=pvc-1&cluster_uuid=c1&namespace=ns1',
          state: { efficiencyState: { activeTabKey: 5 } },
        },
      ]}
    >
      <PvcBreakdown />
    </MemoryRouter>
  );

describe('PvcBreakdown back path (#1045)', () => {
  beforeEach(() => {
    asyncComponentProps = undefined;
  });

  it('returns to the Storage tab, not the stale Node index', () => {
    renderBreakdown();

    expect(asyncComponentProps.linkState.efficiencyState.activeTabKey).toBe(TAB_KEY_TO_INDEX.storage);
    expect(TAB_KEY_TO_INDEX.storage).toBe(5);
  });

  it('drops the drill-down parameters from the breadcrumb path', () => {
    renderBreakdown();

    const breadcrumbPath = asyncComponentProps.linkState.pvcDetailsState.breadcrumbPath;
    expect(breadcrumbPath).toBe('/openshift/cost-management/optimizations?tab=storage&sub=pvc');
    expect(breadcrumbPath).not.toContain('id=');
    expect(breadcrumbPath).not.toContain('cluster_uuid=');
    expect(breadcrumbPath).not.toContain('namespace=');
  });
});
