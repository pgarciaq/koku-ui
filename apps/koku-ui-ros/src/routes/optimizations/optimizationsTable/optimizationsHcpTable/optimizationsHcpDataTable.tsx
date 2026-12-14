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
import { formatSavingsCellValue } from 'routes/optimizations/optimizationsTable/savingsCellUtils';
import { getOptimizationsBreakdownPath } from 'routes/utils/paths';
import { getTimeFromNow } from 'utils/dates';

import { OptimizationStateCell } from '../optimizationStateCell';
import { RecommendationTagsLink } from '../recommendationTagsLink';
import { getRequestProps } from '../utils';
import type { HcpGroupBy } from './hcpTableUtils';

interface OptimizationsHcpDataTableOwnProps {
  breadcrumbLabel?: string;
  engine?: string;
  filterBy?: any;
  groupBy?: HcpGroupBy;
  isClusterHidden?: boolean;
  isLoading?: boolean;
  linkPath?: string;
  linkState?: any;
  onDrillDown?(filter: { key: string; value: string });
  onFilterAdded?(filter: { type: string; value: string });
  onSort(value: string, isSortAscending: boolean);
  orderBy?: any;
  report: RecommendationReport;
  reportQueryString: string;
  scope?: string;
  term?: string;
}

type OptimizationsHcpDataTableProps = OptimizationsHcpDataTableOwnProps;

const OptimizationsHcpDataTable: React.FC<OptimizationsHcpDataTableProps> = ({
  breadcrumbLabel,
  engine,
  filterBy,
  groupBy,
  isClusterHidden,
  isLoading,
  linkPath,
  linkState,
  onDrillDown,
  onFilterAdded,
  onSort,
  orderBy,
  report,
  scope,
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
    const isGrouped = groupBy === 'hosted_cluster_id' || groupBy === 'namespace';

    if (isGrouped) {
      const isNamespace = groupBy === 'namespace';
      const groupKey = isNamespace ? 'project' : 'hosted_cluster_id';
      const groupLabel = isNamespace
        ? intl.formatMessage(messages.optimizationsNames, { value: 'namespace' })
        : intl.formatMessage(messages.optimizationsNames, { value: 'hosted_cluster' });
      const newColumns = [
        {
          name: groupLabel,
        },
        {
          name: intl.formatMessage(messages.storageRecommendationCount),
        },
        {
          name: intl.formatMessage(messages.optimizationsNames, { value: 'potential_savings' }),
          style: styles.lastItemColumn,
        },
      ];
      const newRows = [];
      report?.data?.map(item => {
        const groupValue = isNamespace ? (item.project ?? item.namespace ?? '') : (item.hosted_cluster_id ?? '');
        const savings = item.estimated_savings;
        newRows.push({
          cells: [
            {
              value: onDrillDown ? (
                <a
                  href="#"
                  onClick={e => {
                    e.preventDefault();
                    onDrillDown({ key: groupKey, value: groupValue });
                  }}
                >
                  {groupValue}
                </a>
              ) : (
                groupValue
              ),
            },
            { value: item.count },
            {
              value: formatSavingsCellValue(savings?.value, savings?.units) ?? '—',
              style: styles.lastItem,
            },
          ],
        });
      });
      setColumns(newColumns);
      setNestedColumns([]);
      setRows(newRows);
      return;
    }

    const newNestedColumns = [
      {
        // Covers hosted, namespace, container, cluster, tags (tags lives in
        // this group on sibling tabs too — not under Memory requests).
        colSpan: 4 + (isClusterHidden ? 0 : 1),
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
        // Not sortable: hosted_cluster_id is outside the backend order_by
        // allowlist (same as the grouped view's fixed hosted_cluster_id ASC).
        name: intl.formatMessage(messages.optimizationsNames, { value: 'hosted_cluster' }),
      },
      {
        name: intl.formatMessage(messages.optimizationsNames, { value: 'namespace' }),
        orderBy: 'project',
        ...(hasData && { isSortable: true }),
      },
      {
        name: intl.formatMessage(messages.optimizationsNames, { value: 'container' }),
        orderBy: 'container',
        ...(hasData && { isSortable: true }),
      },
      {
        isSubheader: true,
        hasRightBorder: true,
        hidden: isClusterHidden,
        name: intl.formatMessage(messages.optimizationsNames, { value: 'management_cluster' }),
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
      const cluster = item.cluster_alias ?? item.cluster_uuid ?? '';
      const namespace = item.project ?? '';
      const container = item.container ?? '';
      const lastReported = getTimeFromNow(item.last_reported);
      // API-decided facts (#695): incomplete only fires for
      // evidenced-but-unassociated rows; management is the CLUSTER-level
      // topology class — hosted-scope rows on a management cluster carry it
      // too, so the alias belongs only to rows with no hosted association
      // (#930).
      const isIncomplete = !!item.incomplete;
      const isManagementRow = !!item.management && !item.hosted_cluster_id;

      const optimizationsBreakdownPath = getOptimizationsBreakdownPath({
        basePath: linkPath,
        breadcrumbLabel,
        engine,
        id: item.id,
        scope,
        term,
        title: container || namespace,
      });

      const requestProps = getRequestProps(item, term, engine);
      const savings = item.recommendations?.estimated_monthly_savings;
      const potentialSavingsCell = (() => {
        const formatted = formatSavingsCellValue(savings?.value, savings?.units);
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
            value: isIncomplete ? (
              <Tooltip content={intl.formatMessage(messages.hcpIncomplete)}>
                <span>{intl.formatMessage(messages.hcpIncomplete)}</span>
              </Tooltip>
            ) : isManagementRow ? (
              // Management-overhead rows have no hosted association: show
              // the management cluster name (cluster_alias), never
              // "Incomplete". Hosted rows on a management cluster (#930)
              // fall through to the hosted cluster ID below.
              cluster
            ) : onFilterAdded ? (
              // NOTE: Filter takes `type`, not `key` — addFilterToQuery reads
              // filter.type. Sibling tables pass `key` (no-op repo-wide).
              <a
                href="#"
                onClick={e => {
                  e.preventDefault();
                  onFilterAdded({ type: 'hosted_cluster_id', value: item.hosted_cluster_id });
                }}
              >
                {item.hosted_cluster_id}
              </a>
            ) : (
              item.hosted_cluster_id
            ),
          },
          {
            value: onFilterAdded ? (
              <a
                href="#"
                onClick={e => {
                  e.preventDefault();
                  onFilterAdded({ type: 'project', value: namespace });
                }}
              >
                {namespace}
              </a>
            ) : (
              namespace
            ),
          },
          {
            value: (
              <Link to={optimizationsBreakdownPath} state={linkState}>
                {container}
              </Link>
            ),
          },
          {
            value: (
              <>
                {onFilterAdded ? (
                  <a
                    href="#"
                    onClick={e => {
                      e.preventDefault();
                      // The cell shows the alias; the filter must bind the UUID,
                      // or the server unions every alias substring match (#947,
                      // #1215).
                      onFilterAdded({ type: 'cluster', value: item.cluster_uuid ?? '' });
                    }}
                  >
                    {cluster}
                  </a>
                ) : (
                  cluster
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
            value: <RecommendationTagsLink tags={item.tags} />,
          },
          { value: requestProps?.memoryRequestCurrent },
          { value: requestProps?.memoryVariation },
          { value: requestProps?.cpuRequestCurrent },
          { value: requestProps?.cpuVariation },
          {
            value: (
              <OptimizationStateCell
                analyticsIncomplete={item.analytics_incomplete}
                category={(item as any).category}
                idleDays={item.idle_duration_days}
                ingestHooksFailed={item.ingest_hooks_failed}
              />
            ),
          },
          {
            value: potentialSavingsCell,
          },
          { value: lastReported, style: styles.lastItem },
        ],
        optimization: {
          id: item.id,
          project: namespace,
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
  }, [engine, groupBy, linkState, report, term]);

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

export { OptimizationsHcpDataTable };
