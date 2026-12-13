import { Card, CardBody, Divider } from '@patternfly/react-core';
import messages from 'locales/messages';
import React, { useState } from 'react';
import { useIntl } from 'react-intl';
import { useLocation } from 'react-router-dom';
import { OptimizationsContainersTable, OptimizationsProjectsTable } from 'routes/optimizations/optimizationsTable';
import {
  genericRecommendationsBaseQuery,
  useGenericRecommendationsReport,
} from 'routes/optimizations/optimizationsTable/useGenericRecommendationsReport';
import { getQueryState } from 'routes/utils/queryState';
import type { Interval, OptimizationType } from 'utils/commonTypes';

import { styles } from './optimizationsOcpBreakdown.styles';
import { OptimizationsOcpBreakdownToolbar } from './optimizationsOcpBreakdownToolbar';

interface OptimizationsOcpBreakdownOwnProps {
  breadcrumbLabel?: string; // Breadcrumb label displayed in the page defined by linkPath
  breadcrumbPath?: string; // Breadcrumb path used in the page defined by linkPath
  cluster?: string | string[]; // Cluster name to filter by
  isClusterHidden?: boolean; // Hides cluster filter and column
  linkPath?: string; // Path used by the link displayed in each table row
  linkState?: any; // Link state used by the link displayed in each table row
  project?: string | string[]; // Project name to filter by
  queryStateName: string; // Name used to store query state
}

type OptimizationsOcpBreakdownProps = OptimizationsOcpBreakdownOwnProps;

const OptimizationsOcpBreakdown: React.FC<OptimizationsOcpBreakdownProps> = ({
  breadcrumbLabel,
  breadcrumbPath,
  cluster,
  isClusterHidden,
  linkPath,
  linkState,
  project,
  queryStateName,
}) => {
  const intl = useIntl();
  const location = useLocation();
  const queryState = getQueryState(location, queryStateName);
  const [query, setQuery] = useState({ ...genericRecommendationsBaseQuery, ...(queryState && queryState) });
  const { report, reportError, reportFetchStatus, reportQueryString } = useGenericRecommendationsReport({
    cluster,
    project,
    query,
  });

  const sharedTableProps = {
    onQueryChange: setQuery,
    query,
    report,
    reportError,
    reportFetchStatus,
    reportQueryString,
  };

  // Both cards share this query, so writing the selection here refetches each
  // table and keeps the toolbar in sync (#1035). The cursor must be dropped
  // too: the generic builder prefers `after` over `offset` whenever it is
  // set, so zeroing only the offset kept the previous page boundary and the
  // new projection started past its first rows (#1201).
  const handleOnIntervalSelect = (value: Interval) => {
    setQuery({ ...query, after: undefined, offset: 0, term: value });
  };

  const handleOnOptimizationTypeSelect = (value: OptimizationType) => {
    setQuery({ ...query, after: undefined, engine: value, offset: 0 });
  };

  return (
    <>
      <div style={styles.toolbarContainer}>
        <OptimizationsOcpBreakdownToolbar
          currentInterval={query?.term}
          onIntervalSelect={handleOnIntervalSelect}
          onOptimizationTypeSelect={handleOnOptimizationTypeSelect}
          optimizationType={query?.engine}
        />
      </div>
      <Divider style={styles.divider} />
      <div style={styles.title}>{intl.formatMessage(messages.optimizationsProject)}</div>
      <Card style={styles.card}>
        <CardBody>
          <OptimizationsProjectsTable
            breadcrumbLabel={breadcrumbLabel}
            breadcrumbPath={breadcrumbPath}
            cluster={cluster}
            isClusterHidden={isClusterHidden}
            isPaginationHidden
            isToolbarHidden
            linkPath={linkPath}
            linkState={linkState}
            project={project}
            queryStateName={queryStateName}
            {...sharedTableProps}
          />
        </CardBody>
      </Card>
      <Divider style={styles.divider} />
      <div style={styles.title}>{intl.formatMessage(messages.optimizableContainers)}</div>
      <Card style={styles.card}>
        <CardBody>
          <OptimizationsContainersTable
            breadcrumbLabel={breadcrumbLabel}
            breadcrumbPath={breadcrumbPath}
            cluster={cluster}
            isClusterHidden={isClusterHidden}
            isProjectHidden
            linkPath={linkPath}
            linkState={linkState}
            project={project}
            queryStateName={queryStateName}
            {...sharedTableProps}
          />
        </CardBody>
      </Card>
    </>
  );
};

export default OptimizationsOcpBreakdown;
