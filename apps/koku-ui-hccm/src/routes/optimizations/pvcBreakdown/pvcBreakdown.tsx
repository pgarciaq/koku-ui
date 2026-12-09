import AsyncComponent from '@redhat-cloud-services/frontend-components/AsyncComponent';
import React from 'react';
import { useLocation } from 'react-router-dom';
import { routePaths } from 'routePaths';
import { formatPath } from 'utils/paths';

import { TAB_KEY_TO_INDEX } from '../useOptimizationsTabUrl';

const PvcBreakdown: React.FC = () => {
  const location = useLocation();

  return (
    <AsyncComponent
      scope="costManagementRos"
      module="./OptimizationsBreakdown"
      type="pvc"
      linkState={{
        ...(location?.state || {}),
        efficiencyState: {
          ...(location?.state?.efficiencyState || {}),
          // Storage, not the stale literal 4 (Node) (#1045).
          activeTabKey: TAB_KEY_TO_INDEX.storage,
        },
        pvcDetailsState: {
          ...(location?.state?.pvcDetailsState || {}),
          // The drill-down's own id/cluster/namespace must not ride along on the
          // back path (#1045).
          breadcrumbPath: formatPath(`${routePaths.optimizations.path}?tab=storage&sub=pvc`),
        },
      }}
      queryStateName="pvcDetailsState"
    />
  );
};

export default PvcBreakdown;
