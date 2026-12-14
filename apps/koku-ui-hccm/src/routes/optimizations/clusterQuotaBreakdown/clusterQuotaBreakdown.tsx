import AsyncComponent from '@redhat-cloud-services/frontend-components/AsyncComponent';
import React from 'react';
import { useLocation } from 'react-router-dom';
import { routePaths } from 'routePaths';
import { formatPath } from 'utils/paths';

import { TAB_KEY_TO_INDEX } from '../useOptimizationsTabUrl';

const ClusterQuotaBreakdown: React.FC = () => {
  const location = useLocation();

  return (
    <AsyncComponent
      scope="costManagementRos"
      module="./OptimizationsBreakdown"
      type="cluster-quota"
      linkState={{
        ...(location?.state || {}),
        efficiencyState: {
          ...(location?.state?.efficiencyState || {}),
          activeTabKey: TAB_KEY_TO_INDEX.quota,
        },
        clusterQuotaDetailsState: {
          ...(location?.state?.clusterQuotaDetailsState || {}),
          breadcrumbPath: formatPath(`${routePaths.optimizations.path}?tab=quota&sub=cluster`),
        },
      }}
      queryStateName="clusterQuotaDetailsState"
    />
  );
};

export default ClusterQuotaBreakdown;
