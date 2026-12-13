import 'routes/components/dataTable/dataTable.scss';

import { Tooltip } from '@patternfly/react-core';
import type { RecommendationReport } from 'api/ros/recommendations';
import { NotificationWarningIcon } from 'components/notificationWarningIcon';
import messages from 'locales/messages';
import React, { useEffect, useState } from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { DataTable } from 'routes/components/dataTable';
import { styles } from 'routes/components/dataTable/dataTable.styles';
import { NoOptimizationsState } from 'routes/components/page/noOptimizations/noOptimizationsState';
import { getOptimizationsBreakdownPath } from 'routes/utils/paths';
import { getTimeFromNow } from 'utils/dates';

import { OptimizationStateCell } from '../optimizationStateCell';
import { RecommendationTagsLink } from '../recommendationTagsLink';
import { formatSavingsCellValue } from '../savingsCellUtils';
import { getRequestProps } from '../utils';

interface OptimizationsContainersDataTableOwnProps {
  breadcrumbLabel?: string;
  engine?: string;
  filterBy?: any;
  isClusterHidden?: boolean;
  isLoading?: boolean;
  isProjectHidden?: boolean;
  linkPath?: string;
  linkState?: any;
  onFilterAdded?(filter: { type: string; value: string });
  onSort(value: string, isSortAscending: boolean);
  orderBy?: any;
  report: RecommendationReport;
  reportQueryString: string;
  term?: string;
}

type OptimizationsContainersDataTableProps = OptimizationsContainersDataTableOwnProps;

const OptimizationsContainersDataTable: React.FC<OptimizationsContainersDataTableProps> = ({
  breadcrumbLabel,
  engine,
  filterBy,
  isClusterHidden,
  isLoading,
  isProjectHidden,
  linkPath,
  linkState,
  onFilterAdded,
  onSort,
  orderBy,
  report,
  term,
}) => {
  const intl = useIntl();

  const [columns, setColumns] = useState([]);
  const [nestedColumns, setNestedColumns] = useState([]);
  const [rows, setRows] = useState([]);

  const initDatum = () => {
    if (!report) {
      return;
    }
    const hasData = report?.data && report.data.length > 0;

    const newNestedColumns = [
      {
        colSpan: 4 + (isClusterHidden ? 0 : 1) + (isProjectHidden ? 0 : 1),
        hasRightBorder: true,
      },
      {
        colSpan: 2,
        hasRightBorder: true,
        name: intl.formatMessage(messages.optimizationsNames, { value: 'memory' }),
      },
      {
        colSpan: 2,
        hasRightBorder: true,
        name: intl.formatMessage(messages.optimizationsNames, { value: 'cpu' }),
      },
      {
        isSubheader: true,
        name: intl.formatMessage(messages.optimizationsNames, { value: 'state' }),
        rowSpan: 2,
      },
      {
        isSubheader: true,
        name: intl.formatMessage(messages.optimizationsNames, { value: 'potential_savings' }),
        orderBy: 'estimated_monthly_savings',
        rowSpan: 2,
        ...(hasData && { isSortable: true }),
      },
      {
        isSubheader: true,
        name: intl.formatMessage(messages.optimizationsNames, { value: 'last_reported' }),
        orderBy: 'last_reported',
        rowSpan: 2,
        style: styles.lastItemColumn,
        ...(hasData && { isSortable: true }),
      },
    ];

    const newRows = [];
    const newColumns = [
      {
        name: intl.formatMessage(messages.optimizationsNames, { value: 'container' }),
        orderBy: 'container',
        ...(hasData && { isSortable: true }),
      },
      {
        hidden: isProjectHidden,
        name: intl.formatMessage(messages.optimizationsNames, { value: 'project' }),
        orderBy: 'project',
        ...(hasData && { isSortable: true }),
      },
      {
        name: intl.formatMessage(messages.optimizationsNames, { value: 'workload' }),
        orderBy: 'workload',
        ...(hasData && { isSortable: true }),
      },
      {
        name: intl.formatMessage(messages.optimizationsNames, { value: 'workload_type' }),
        orderBy: 'workload_type',
        ...(hasData && { isSortable: true }),
      },
      {
        isSubheader: true,
        hasRightBorder: true,
        hidden: isClusterHidden,
        name: intl.formatMessage(messages.optimizationsNames, { value: 'cluster' }),
        orderBy: 'cluster',
        ...(hasData && { isSortable: true }),
      },
      {
        isSubheader: true,
        hasRightBorder: true,
        name: intl.formatMessage(messages.optimizationsNames, { value: 'tags' }),
      },
      {
        isSubheader: true,
        name: intl.formatMessage(messages.optimizationsNames, { value: 'current' }),
        orderBy: 'memory_request_current',
        ...(hasData && { isSortable: true }),
      },
      {
        isSubheader: true,
        hasRightBorder: true,
        name: intl.formatMessage(messages.optimizationsNames, { value: 'change' }),
        orderBy: 'memory_variation',
        ...(hasData && { isSortable: true }),
      },
      {
        isSubheader: true,
        name: intl.formatMessage(messages.optimizationsNames, { value: 'current' }),
        orderBy: 'cpu_request_current',
        ...(hasData && { isSortable: true }),
      },
      {
        isSubheader: true,
        hasRightBorder: true,
        name: intl.formatMessage(messages.optimizationsNames, { value: 'change' }),
        orderBy: 'cpu_variation',
        ...(hasData && { isSortable: true }),
      },
    ];

    report?.data?.map(item => {
      // The cell shows the alias, the filter sends the UUID — the shape every
      // sibling table already uses (#1208, #1003). The server resolves a
      // non-UUID include value as an org-scoped, case-insensitive alias
      // *substring* and unions every match (#947), so filtering by `prod`
      // widened the table to every `prod-*` cluster rather than narrowing it
      // to the one that was clicked.
      const clusterLabel = item.cluster_alias ?? item.cluster_uuid ?? '';
      const clusterUuid = item.cluster_uuid ?? '';
      const container = item.container ?? '';
      const lastReported = getTimeFromNow(item.last_reported);
      const project = item.project ?? '';
      const workload = item.workload ?? '';
      const workloadType = item.workload_type ?? '';

      const optimizationsBreakdownPath = getOptimizationsBreakdownPath({
        basePath: linkPath,
        breadcrumbLabel,
        engine,
        id: item.id,
        term,
        title: container,
      });

      const requestProps = getRequestProps(item, term, engine);
      const savings = item.recommendations?.estimated_monthly_savings;
      const category = (item as any).category;
      const idleDays = (item as any).idle_duration_days;
      const waste = (item as any).estimated_monthly_waste;
      const analyticsIncomplete = (item as any).analytics_incomplete;
      const ingestHooksFailed = (item as any).ingest_hooks_failed;

      const isIdleOrZombie = category === 'idle' || category === 'zombie';
      const potentialSavingsSource = isIdleOrZombie ? waste : savings;
      const potentialSavingsCell = (() => {
        const formatted = formatSavingsCellValue(potentialSavingsSource?.value, potentialSavingsSource?.units);
        if (formatted != null) {
          return formatted;
        }
        return (
          <Tooltip content={intl.formatMessage(messages.savingsNoDataTooltip)}>
            <span>—</span>
          </Tooltip>
        );
      })();

      newRows.push({
        cells: [
          {
            value: (
              <Link to={optimizationsBreakdownPath} state={linkState}>
                {container}
              </Link>
            ),
          },
          {
            value: onFilterAdded ? (
              <a
                href="#"
                onClick={e => {
                  e.preventDefault();
                  onFilterAdded({ type: 'project', value: project });
                }}
              >
                {project}
              </a>
            ) : (
              project
            ),
            hidden: isProjectHidden,
          },
          { value: workload },
          { value: workloadType },
          {
            value: (
              <>
                {onFilterAdded ? (
                  <a
                    href="#"
                    onClick={e => {
                      e.preventDefault();
                      onFilterAdded({ type: 'cluster', value: clusterUuid });
                    }}
                  >
                    {clusterLabel}
                  </a>
                ) : (
                  clusterLabel
                )}
                <NotificationWarningIcon
                  recommendations={item?.recommendations}
                  isFilterNotifications
                  style={styles.warningIcon}
                />
              </>
            ),
            hidden: isClusterHidden,
          },
          {
            value: <RecommendationTagsLink tags={(item as any).tags} />,
          },
          { value: requestProps?.memoryRequestCurrent },
          { value: requestProps?.memoryVariation },
          { value: requestProps?.cpuRequestCurrent },
          { value: requestProps?.cpuVariation },
          {
            value: (
              <OptimizationStateCell
                analyticsIncomplete={analyticsIncomplete}
                category={category}
                idleDays={idleDays}
                ingestHooksFailed={ingestHooksFailed}
              />
            ),
          },
          { value: potentialSavingsCell },
          { value: lastReported, style: styles.lastItem },
        ],
        optimization: {
          container: item.container,
          id: item.id,
          project,
        },
      });
    });

    const filteredColumns = (newColumns as any[]).filter(column => !column.hidden);
    const filteredNestedColumns = (newNestedColumns as any[]).filter(column => !column.hidden);
    const filteredRows = newRows.map(({ ...row }) => {
      row.cells = row.cells.filter(cell => !cell.hidden);
      return row;
    });

    setColumns(filteredColumns);
    setNestedColumns(filteredNestedColumns);
    setRows(filteredRows);
  };

  const handleOnSort = (value: string, isSortAscending: boolean) => {
    if (onSort) {
      onSort(value, isSortAscending);
    }
  };

  useEffect(() => {
    initDatum();
  }, [engine, linkState, report, term]);

  return (
    <DataTable
      columns={columns}
      emptyState={<NoOptimizationsState />}
      filterBy={filterBy}
      isLoading={isLoading}
      nestedColumns={nestedColumns}
      onSort={handleOnSort}
      orderBy={orderBy}
      rows={rows}
    />
  );
};

export { OptimizationsContainersDataTable };
