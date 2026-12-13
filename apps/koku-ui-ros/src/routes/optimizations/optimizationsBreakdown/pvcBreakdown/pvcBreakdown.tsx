import '../optimizationsBreakdown.scss';

import { Alert, List, ListItem, PageSection } from '@patternfly/react-core';
import type { Query } from 'api/queries/query';
import { parseQuery } from 'api/queries/query';
import type { PvcRecommendationDetailResponse } from 'api/ros/recommendations';
import { encodePvcDetailFetchQuery } from 'api/ros/recommendations';
import { RosPathsType, RosType } from 'api/ros/ros';
import messages from 'locales/messages';
import React, { useEffect } from 'react';
import { useIntl } from 'react-intl';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation } from 'react-router-dom';
import type { AnyAction } from 'redux';
import type { ThunkDispatch } from 'redux-thunk';
import { LoadingState } from 'routes/components/state/loadingState';
import { BreakdownDecayInfoCard } from 'routes/optimizations/optimizationsBreakdown/shared/breakdownDecayInfoCard';
import { DetailErrorState } from 'routes/optimizations/optimizationsBreakdown/shared/detailErrorState';
import type { RecommendationTermName } from 'routes/optimizations/optimizationsTable/recommendationTermLabels';
import { termToApiKey } from 'routes/optimizations/optimizationsTable/storageTableUtils';
import type { RootState } from 'store';
import { FetchStatus } from 'store/common';
import { rosActions, rosSelectors } from 'store/ros';
import { breadcrumbLabelKey } from 'utils/props';

import { styles } from '../optimizationsBreakdown.styles';
import { useBreakdownProjection } from '../useBreakdownProjection';
import { PvcBreakdownExplanation } from './pvcBreakdownExplanation';
import { PvcBreakdownHeader } from './pvcBreakdownHeader';
import { PvcBreakdownTermCards } from './pvcBreakdownTermCards';
import { PvcBreakdownUsageChart } from './pvcBreakdownUsageChart';
import { getPvcTrendDisplayState } from './pvcTrendUtils';
import { PvcVisualInsightsSection } from './pvcVisualInsightsSection';

interface PvcBreakdownOwnProps {
  linkState?: any;
  queryStateName: string;
}

const reportType = RosType.ros as any;
const reportPathsType = RosPathsType.pvcRecommendation as any;

const PvcBreakdown: React.FC<PvcBreakdownOwnProps> = ({ linkState, queryStateName }) => {
  const intl = useIntl();
  const { term } = useBreakdownProjection(queryStateName);
  const activeTermKey = termToApiKey(term);
  const { breadcrumbLabel, breadcrumbPath, report, reportError, reportFetchStatus } = useMapToProps({
    linkState,
    queryStateName,
  });
  const detail = report as PvcRecommendationDetailResponse | undefined;
  // Do not fall back to another term's recommendation: the header, explanation
  // and charts are labelled with the requested term, so showing `medium`'s
  // numbers under `short`'s label reports a recommendation that was never made
  // for the term the user asked for (#1062). A missing entry renders as absent.
  const termRec = detail?.terms?.[activeTermKey];

  const getNotificationAlert = () => {
    const notifications = termRec?.notifications ? Object.values(termRec.notifications) : [];
    if (notifications.length === 0) {
      return null;
    }
    return (
      <div style={styles.alertContainer}>
        <Alert isInline variant="warning" title={intl.formatMessage(messages.notificationsAlertTitle)}>
          <List>
            {notifications.map((notification, index) => (
              <ListItem key={index}>{notification.message}</ListItem>
            ))}
          </List>
        </Alert>
      </div>
    );
  };

  const getResizeNote = () => {
    if (!termRec?.resize_note) {
      return null;
    }
    return (
      <div style={styles.alertContainer}>
        <Alert isInline variant="info" title={intl.formatMessage(messages.pvcResizeNoteTitle)}>
          {termRec.resize_note}
        </Alert>
      </div>
    );
  };

  if (reportFetchStatus !== FetchStatus.complete) {
    return (
      <LoadingState
        body={intl.formatMessage(messages.optimizationsLoadingStateDesc)}
        heading={intl.formatMessage(messages.optimizationsLoadingStateTitle)}
      />
    );
  }

  // `reportFetchStatus` is `complete` on a rejected fetch too, and `detail` is
  // undefined then, which used to fall through to `return null` and blank the
  // page (#1037).
  if (reportError) {
    return (
      <DetailErrorState
        breadcrumbLabel={breadcrumbLabel}
        breadcrumbPath={breadcrumbPath}
        error={reportError}
        linkState={linkState}
      />
    );
  }

  if (!detail) {
    return null;
  }

  return (
    <>
      <PageSection style={styles.headerContainer}>
        <PvcBreakdownHeader
          activeTermKey={activeTermKey}
          breadcrumbLabel={breadcrumbLabel}
          breadcrumbPath={breadcrumbPath}
          detail={detail}
          linkState={linkState}
          termRec={termRec}
        />
      </PageSection>
      <PageSection>
        {getNotificationAlert()}
        {getResizeNote()}
        <div style={{ marginBottom: 24 }}>
          <PvcBreakdownTermCards activeTermKey={activeTermKey} terms={detail.terms} />
        </div>
        {detail.historical_usage?.length > 0 &&
          (() => {
            const lastPoint = detail.historical_usage[detail.historical_usage.length - 1];
            const hasValidData =
              lastPoint.usage_bytes_max != null && lastPoint.capacity_bytes != null && lastPoint.capacity_bytes > 0;
            if (!hasValidData) {
              return null;
            }
            return (
              <div style={{ marginBottom: 24 }}>
                <PvcVisualInsightsSection
                  capacityBytes={lastPoint.capacity_bytes}
                  lastDate={lastPoint.date}
                  nearFullThresholdBp={termRec?.explanation?.near_full_threshold_basis_points}
                  usageBytesMax={lastPoint.usage_bytes_max}
                />
              </div>
            );
          })()}
        <div style={{ marginBottom: 24 }}>
          <PvcBreakdownUsageChart
            daysToFull={termRec?.days_to_full}
            growthBytesPerDay={termRec?.growth_bytes_per_day}
            historicalUsage={detail.historical_usage}
            showProjection={
              !!termRec && getPvcTrendDisplayState(termRec, activeTermKey as RecommendationTermName) === 'projected'
            }
          />
        </div>
        <PvcBreakdownExplanation termName={activeTermKey as RecommendationTermName} termRec={termRec} />
        <BreakdownDecayInfoCard recommendationType="pvc" term={term} />
      </PageSection>
    </>
  );
};

const useQueryFromRoute = () => {
  const location = useLocation();
  return parseQuery<Query>(location.search);
};

const useMapToProps = ({ linkState, queryStateName }: { linkState?: any; queryStateName: string }) => {
  const dispatch: ThunkDispatch<RootState, any, AnyAction> = useDispatch();
  const queryFromRoute = useQueryFromRoute();
  const location = useLocation();
  const listQueryState = location?.state?.[queryStateName] ?? {};

  const clusterUuid = (queryFromRoute as any)?.cluster_uuid ?? listQueryState.cluster_uuid;
  const namespace = (queryFromRoute as any)?.namespace ?? listQueryState.namespace;
  const pvcName = queryFromRoute?.id ?? listQueryState.persistentvolumeclaim;

  const reportQueryString = encodePvcDetailFetchQuery({
    cluster_uuid: clusterUuid,
    namespace,
    persistentvolumeclaim: pvcName,
  });

  const report: any = useSelector((state: RootState) =>
    rosSelectors.selectRos(state, reportPathsType, reportType, reportQueryString)
  );
  const reportFetchStatus = useSelector((state: RootState) =>
    rosSelectors.selectRosFetchStatus(state, reportPathsType, reportType, reportQueryString)
  );
  const reportError = useSelector((state: RootState) =>
    rosSelectors.selectRosError(state, reportPathsType, reportType, reportQueryString)
  );

  useEffect(() => {
    if (!reportError && reportFetchStatus !== FetchStatus.inProgress && clusterUuid && namespace && pvcName) {
      dispatch(rosActions.fetchRosReport(reportPathsType, reportType, reportQueryString));
    }
  }, [clusterUuid, dispatch, namespace, pvcName, reportError, reportFetchStatus, reportQueryString]);

  // #1210: on a fresh tab there is no router state, and `to={undefined}`
  // resolves to the current pathname — "Back to optimizations" reloaded the
  // detail route without its identity instead of returning to Storage. The HCCM
  // route always builds this path into `linkState` (#1045), so it is the
  // fallback; router state still wins wherever it exists.
  const breadcrumbPath = listQueryState.breadcrumbPath ?? linkState?.[queryStateName]?.breadcrumbPath;

  return {
    breadcrumbLabel: queryFromRoute[breadcrumbLabelKey],
    breadcrumbPath,
    report,
    reportError,
    reportFetchStatus,
  };
};

export default PvcBreakdown;
