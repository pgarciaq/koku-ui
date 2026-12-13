import '../optimizationsBreakdown.scss';

import { Alert, List, ListItem, PageSection } from '@patternfly/react-core';
import type { Query } from 'api/queries/query';
import { parseQuery } from 'api/queries/query';
import type { RecommendationReportData } from 'api/ros/recommendations';
import { RosPathsType, RosType } from 'api/ros/ros';
import { encodeRosDetailFetchQuery } from 'api/ros/rosListParams';
import type { AxiosError } from 'axios';
import { useIsBoxPlotToggleEnabled } from 'components/featureToggle';
import messages from 'locales/messages';
import React, { useEffect } from 'react';
import { useIntl } from 'react-intl';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation } from 'react-router-dom';
import type { AnyAction } from 'redux';
import type { ThunkDispatch } from 'redux-thunk';
import { LoadingState } from 'routes/components/state/loadingState';
import { DetailErrorState } from 'routes/optimizations/optimizationsBreakdown/shared/detailErrorState';
import type { RootState } from 'store';
import { FetchStatus } from 'store/common';
import { rosActions, rosSelectors } from 'store/ros';
import { getNotifications } from 'utils/notifications';
import { breadcrumbLabelKey } from 'utils/props';
import { getRecommendationTerm } from 'utils/recomendations';

import { styles } from '../optimizationsBreakdown.styles';
import { OptimizationsBreakdownConfiguration } from '../optimizationsBreakdownConfiguration';
import { OptimizationsBreakdownExplanation } from '../optimizationsBreakdownExplanation';
import { OptimizationsBreakdownUtilization } from '../optimizationsBreakdownUtilization';
import { useBreakdownProjection } from '../useBreakdownProjection';
import { NamespaceBreakdownHeader } from './namespaceBreakdownHeader';
import { NamespaceContainerInventory } from './namespaceContainerInventory';

interface NamespaceBreakdownOwnProps {
  containerBreakdownPath?: string;
  linkState?: any;
  queryStateName: string;
}

interface NamespaceBreakdownMapProps {
  queryStateName: string;
}

interface NamespaceBreakdownStateProps {
  breadcrumbLabel?: string;
  breadcrumbPath?: string;
  isBoxPlotToggleEnabled?: boolean;
  report?: RecommendationReportData;
  reportError?: AxiosError;
  reportFetchStatus?: FetchStatus;
  reportQueryString?: string;
}

type NamespaceBreakdownProps = NamespaceBreakdownOwnProps & NamespaceBreakdownStateProps;

const reportType = RosType.ros as any;
const reportPathsType = RosPathsType.namespaceRecommendation as any;

const NamespaceBreakdown: React.FC<NamespaceBreakdownProps> = ({
  containerBreakdownPath,
  linkState,
  queryStateName,
}) => {
  const { breadcrumbLabel, breadcrumbPath, isBoxPlotToggleEnabled, report, reportError, reportFetchStatus } =
    useMapToProps({
      queryStateName,
    });
  const { term, engine } = useBreakdownProjection(queryStateName);
  const intl = useIntl();

  const getIdleCallout = () => {
    const idleState = (report as any)?.idle_state;
    if (!idleState || idleState === 'active') {
      return null;
    }
    const idleRec = (report as any)?.idle_recommendation;
    return (
      <div style={styles.alertContainer}>
        <Alert
          isInline
          variant={idleState === 'zombie' ? 'danger' : 'warning'}
          title={intl.formatMessage(messages.idleCalloutTitle)}
        >
          <List>
            {idleRec?.action && (
              <ListItem>{intl.formatMessage(messages.idleCalloutAction, { action: idleRec.action })}</ListItem>
            )}
            {idleRec?.confidence && (
              <ListItem>
                {intl.formatMessage(messages.idleCalloutConfidence, { confidence: idleRec.confidence })}
              </ListItem>
            )}
            {idleRec?.reason && (
              <ListItem>{intl.formatMessage(messages.idleCalloutReason, { reason: idleRec.reason })}</ListItem>
            )}
          </List>
        </Alert>
      </div>
    );
  };

  const getDataQualityAlert = () => {
    const analyticsIncomplete = (report as any)?.analytics_incomplete;
    const ingestHooksFailed = (report as any)?.ingest_hooks_failed;
    if (!analyticsIncomplete && !ingestHooksFailed) {
      return null;
    }
    return (
      <div style={styles.alertContainer}>
        <Alert isInline variant="warning" title={intl.formatMessage(messages.dataQualityIncomplete)}>
          <List>
            {analyticsIncomplete && <ListItem>{intl.formatMessage(messages.dataQualityIncomplete)}</ListItem>}
            {ingestHooksFailed && <ListItem>{intl.formatMessage(messages.dataQualityIngestFailed)}</ListItem>}
          </List>
        </Alert>
      </div>
    );
  };

  const getAlert = () => {
    const notifications = getNotifications(report?.recommendations, term, engine);

    if (notifications.length === 0) {
      return null;
    }
    return (
      <div style={styles.alertContainer}>
        <Alert isInline variant="warning" title={intl.formatMessage(messages.notificationsAlertTitle)}>
          <List>
            {notifications?.map((notification, index) => (
              <ListItem key={index}>{notification.message}</ListItem>
            ))}
          </List>
        </Alert>
      </div>
    );
  };

  const getBreakdownContent = () => {
    const recommendationTerm = getRecommendationTerm(report?.recommendations, term);
    const plotsData = recommendationTerm?.plots?.plots_data;
    const recommendationEngine = recommendationTerm?.recommendation_engines?.[engine];

    return (
      <>
        <OptimizationsBreakdownConfiguration
          currentInterval={term}
          optimizationType={engine}
          recommendations={report?.recommendations}
        />
        {plotsData && isBoxPlotToggleEnabled && (
          <div style={styles.utilizationContainer}>
            <OptimizationsBreakdownUtilization
              currentInterval={term}
              optimizationType={engine}
              recommendationType="namespace"
              recommendations={report?.recommendations}
            />
          </div>
        )}
        <OptimizationsBreakdownExplanation explanation={recommendationEngine?.explanation} />
        {report?.project && (
          <div style={styles.utilizationContainer}>
            <NamespaceContainerInventory
              breakdownPath={containerBreakdownPath}
              clusterUuid={report?.cluster_uuid}
              engine={engine}
              linkState={linkState}
              namespace={report.project}
              term={term}
            />
          </div>
        )}
      </>
    );
  };

  // A rejected fetch is marked `complete` with no report (#1037), so an error
  // must be handled before the content, not as another loading state.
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

  const isLoading = reportFetchStatus === FetchStatus.inProgress;

  return (
    <>
      <PageSection style={styles.headerContainer}>
        <NamespaceBreakdownHeader
          breadcrumbLabel={breadcrumbLabel}
          breadcrumbPath={breadcrumbPath}
          linkState={linkState}
          report={report}
        />
      </PageSection>
      <PageSection>
        {isLoading ? (
          <LoadingState
            body={intl.formatMessage(messages.optimizationsLoadingStateDesc)}
            heading={intl.formatMessage(messages.optimizationsLoadingStateTitle)}
          />
        ) : (
          <div>
            {getIdleCallout()}
            {getDataQualityAlert()}
            {getAlert()}
            {getBreakdownContent()}
          </div>
        )}
      </PageSection>
    </>
  );
};

const useQueryFromRoute = () => {
  const location = useLocation();
  return parseQuery<Query>(location.search);
};

const useMapToProps = ({ queryStateName }: NamespaceBreakdownMapProps): NamespaceBreakdownStateProps => {
  const dispatch: ThunkDispatch<RootState, any, AnyAction> = useDispatch();
  const queryFromRoute = useQueryFromRoute();
  const location = useLocation();
  // #1201: URL-first projection for the fetch, matching the labels.
  const { term, engine } = useBreakdownProjection(queryStateName);

  const reportQueryString = encodeRosDetailFetchQuery({
    id: queryFromRoute ? queryFromRoute.id : '',
    term,
    engine,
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
    if (!reportError && reportFetchStatus !== FetchStatus.inProgress) {
      dispatch(rosActions.fetchRosReport(reportPathsType, reportType, reportQueryString));
    }
  }, [reportQueryString]);

  return {
    breadcrumbLabel: queryFromRoute[breadcrumbLabelKey],
    breadcrumbPath: location?.state?.[queryStateName]?.breadcrumbPath,
    isBoxPlotToggleEnabled: useIsBoxPlotToggleEnabled(),
    report,
    reportError,
    reportFetchStatus,
    reportQueryString,
  };
};

export default NamespaceBreakdown;
