import AsyncComponent from '@redhat-cloud-services/frontend-components/AsyncComponent';
import React from 'react';
import { useLocation } from 'react-router-dom';
import { routePaths } from 'routePaths';
import { formatPath } from 'utils/paths';

import { TAB_KEY_TO_INDEX } from '../useOptimizationsTabUrl';

const QuotaBreakdown: React.FC = () => {
  const location = useLocation();

  return (
    <AsyncComponent
      scope="costManagementRos"
      module="./OptimizationsBreakdown"
      type="quota"
      linkState={{
        ...(location?.state || {}),
        efficiencyState: {
          ...(location?.state?.efficiencyState || {}),
          activeTabKey: TAB_KEY_TO_INDEX.quota,
        },
        quotaDetailsState: {
          ...(location?.state?.quotaDetailsState || {}),
          breadcrumbPath: formatPath(`${routePaths.optimizations.path}?tab=quota&sub=namespace`),
        },
      }}
      queryStateName="quotaDetailsState"
    />
  );
};

export default QuotaBreakdown;
