import { Badge } from '@patternfly/react-core';
import { RosPathsType, RosType } from 'api/ros/ros';
import { useRosCount } from 'hooks/useRosCount';
import messages from 'locales/messages';
import React from 'react';
import { useIntl } from 'react-intl';

export interface OptimizationsBadgeOwnProps {
  cluster?: string | string[]; // Cluster name to filter by
  project?: string | string[]; // Project name to filter by
}

const reportPathsType = RosPathsType.recommendations;
const reportType = RosType.ros;

/**
 * The count always comes from `useRosCount`; there is no `count` prop (#1063
 * removed the `count={0}` callers that made it look configurable).
 */
const OptimizationsBadge: React.FC<OptimizationsBadgeOwnProps> = ({ cluster, project }: OptimizationsBadgeOwnProps) => {
  const { count } = useRosCount({
    cluster,
    project,
    rosPathsType: reportPathsType,
    rosType: reportType,
  });
  const intl = useIntl();

  return <Badge screenReaderText={intl.formatMessage(messages.optimizationsDetails, { count })}>{count}</Badge>;
};

export default OptimizationsBadge;
