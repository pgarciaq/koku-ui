import '../optimizationsBreakdown.scss';

import { Alert, List, ListItem, PageSection } from '@patternfly/react-core';
import type { Query } from 'api/queries/query';
import { parseQuery } from 'api/queries/query';
import type { RecommendationReportData } from 'api/ros/recommendations';
import { RosPathsType, RosType } from 'api/ros/ros';
import { encodeRosDetailFetchQuery } from 'api/ros/rosListParams';
import type { AxiosError } from 'axios';
import { useIsBoxPlotToggleEnabled } from 'components/featureToggle';
import { useRecommendationHistory } from 'hooks/useRecommendationHistory';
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
import { VisualInsightsSection } from 'routes/optimizations/optimizationsBreakdown/visualInsights';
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
import { HcpBreakdownHeader } from './hcpBreakdownHeader';

interface HcpBreakdownOwnProps {
  containerBreakdownPath?: string;
  linkState?: any;
  projectPath?: string;
  queryStateName: string;
}

interface HcpBreakdownMapProps {
  queryStateName: string;
}

interface HcpBreakdownStateProps {
  breadcrumbLabel?: string;
  breadcrumbPath?: string;
  isBoxPlotToggleEnabled?: boolean;
  report?: RecommendationReportData;
  reportError?: AxiosError;
  reportFetchStatus?: FetchStatus;
  reportQueryString?: string;
}

type HcpBreakdownProps = HcpBreakdownOwnProps & HcpBreakdownStateProps;

const reportType = RosType.ros as any;
const reportPathsType = RosPathsType.hcpRecommendation as any;

const HcpBreakdown: React.FC<HcpBreakdownProps> = ({ linkState, queryStateName }) => {
  const { breadcrumbLabel, breadcrumbPath, isBoxPlotToggleEnabled, report, reportError, reportFetchStatus } =
    useMapToProps({
      queryStateName,
    });
  const { term, engine } = useBreakdownProjection(queryStateName);
  const queryFromRoute = useQueryFromRoute();
  const intl = useIntl();

  // History API matches clusters.cluster_alias (handlers_history.go); a
  // cluster UUID only matches if it also happens to be an alias, so pass
  // the alias the detail response serves (#696).
  const historyParams =
    (report?.cluster_alias || report?.cluster_uuid) && report?.project && report?.workload && report?.container
      ? {
          cluster: report.cluster_alias || report.cluster_uuid,
          project: report.project,
          workload: report.workload,
          container: report.container,
          term,
          engine,
        }
      : null;
  const { data: historyResponse, fetchStatus: historyFetchStatus } = useRecommendationHistory(historyParams);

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
    const recommendationId = queryFromRoute?.id as string;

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
              recommendationType="container"
              recommendations={report?.recommendations}
            />
          </div>
        )}
        <OptimizationsBreakdownExplanation explanation={recommendationEngine?.explanation} />
        <BreakdownDecayInfoCard recommendationType="container" term={term} />
        {recommendationId && (
          <div style={styles.utilizationContainer}>
            <VisualInsightsSection
              plotsData={plotsData}
              recommendationId={recommendationId}
              historyData={historyResponse?.data}
              historyFetchStatus={historyFetchStatus}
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
        <HcpBreakdownHeader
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

const useMapToProps = ({ queryStateName }: HcpBreakdownMapProps): HcpBreakdownStateProps => {
  const dispatch: ThunkDispatch<RootState, any, AnyAction> = useDispatch();
  const queryFromRoute = useQueryFromRoute();
  const location = useLocation();

  // #1201: URL-first projection for the fetch, matching the labels.
  const { term, engine } = useBreakdownProjection(queryStateName);

  const reportQueryString = encodeRosDetailFetchQuery({
    id: queryFromRoute ? queryFromRoute.id : '',
    term,
    engine,
    // #694: scope rides the report path (known to the API); the management
    // sub-tab detail must be gated on the same scope its list used, or the
    // detail 404s for management rows.
    ...(queryFromRoute?.scope === 'management' && { scope: 'management' }),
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

export default HcpBreakdown;
