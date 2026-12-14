import {
  Chart,
  ChartAxis,
  ChartLegend,
  ChartLegendTooltip,
  ChartLine,
  createContainer,
} from '@patternfly/react-charts/victory';
import { EmptyState, EmptyStateBody, EmptyStateVariant, Grid, GridItem, Title } from '@patternfly/react-core';
import type { HistoryRow } from 'api/ros/recommendationHistory';
import messages from 'locales/messages';
import React, { useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { getResizeObserver } from 'routes/components/charts/common/chartUtils';
import ChartTheme from 'routes/components/charts/theme';

interface ContainerHistoryChartProps {
  data: HistoryRow[];
}

const CPU_REQUEST_COLOR = '#0066CC';
const CPU_LIMIT_COLOR = '#004B95';
const MEM_REQUEST_COLOR = '#3E8635';
const MEM_LIMIT_COLOR = '#1E4D2B';

const CHART_HEIGHT = 250;

const CursorVoronoiContainer: any = createContainer('voronoi', 'cursor');

const formatDate = (dateStr: string) => {
  return new Date(dateStr).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

// A row that carries no recommendation for a metric is a gap in that series,
// not a zero: `?? 0` drew a drop to zero that never happened, because the
// recommendation was missing rather than the value being 0 (#1062). Victory
// breaks a line at a null point, which is the honest rendering. Exported so the
// projection is asserted without rendering a chart.
export const buildHistorySeries = (data: HistoryRow[]) => {
  const sorted = [...data].sort((a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime());
  const memGiB = (kib: number | null) => (kib != null ? Math.round(kib / 1024) : null);

  return {
    cpuLimit: sorted.map(row => ({
      x: formatDate(row.recorded_at),
      y: row.rec_cpu_limit_millicores,
      name: 'cpuLimit',
    })),
    cpuRequest: sorted.map(row => ({
      x: formatDate(row.recorded_at),
      y: row.rec_cpu_request_millicores,
      name: 'cpuRequest',
    })),
    memLimit: sorted.map(row => ({
      x: formatDate(row.recorded_at),
      y: memGiB(row.rec_memory_limit_kib),
      name: 'memLimit',
    })),
    memRequest: sorted.map(row => ({
      x: formatDate(row.recorded_at),
      y: memGiB(row.rec_memory_request_kib),
      name: 'memRequest',
    })),
  };
};

// #1207: rows whose recommendation columns are all null draw titled axes,
// legends and an empty plot — visually identical to a healthy empty history.
// #1062 settled the MIXED case (a gap in some series is drawn as a gap); this
// covers only the degenerate all-null case, where nothing can be drawn at all.
// Exported so the predicate is asserted without rendering a chart.
export const hasAnyRecommendation = (data: HistoryRow[]) =>
  data.some(
    row =>
      row.rec_cpu_limit_millicores != null ||
      row.rec_cpu_request_millicores != null ||
      row.rec_memory_limit_kib != null ||
      row.rec_memory_request_kib != null
  );

const ContainerHistoryChart: React.FC<ContainerHistoryChartProps> = ({ data }) => {
  const intl = useIntl();
  const cpuContainerRef = useRef<HTMLDivElement>(null);
  const memContainerRef = useRef<HTMLDivElement>(null);
  const [cpuWidth, setCpuWidth] = useState(0);
  const [memWidth, setMemWidth] = useState(0);

  useEffect(() => {
    if (cpuContainerRef.current) {
      const unobserve = getResizeObserver(cpuContainerRef.current, () => {
        if (cpuContainerRef.current) {
          setCpuWidth(cpuContainerRef.current.clientWidth);
        }
      });
      return () => {
        if (unobserve) {
          unobserve();
        }
      };
    }
  }, []);

  useEffect(() => {
    if (memContainerRef.current) {
      const unobserve = getResizeObserver(memContainerRef.current, () => {
        if (memContainerRef.current) {
          setMemWidth(memContainerRef.current.clientWidth);
        }
      });
      return () => {
        if (unobserve) {
          unobserve();
        }
      };
    }
  }, []);

  if (!data || data.length === 0) {
    return (
      <EmptyState variant={EmptyStateVariant.sm}>
        <Title headingLevel="h4" size="md">
          {intl.formatMessage(messages.historyChartTitle)}
        </Title>
        <EmptyStateBody>{intl.formatMessage(messages.historyChartEmpty)}</EmptyStateBody>
      </EmptyState>
    );
  }

  // #1207: rows came back, but no recommendation was recorded in any of them.
  // Drawing the axes here produced an empty plot that read as "the container
  // used nothing" rather than "there is nothing to plot".
  if (!hasAnyRecommendation(data)) {
    return (
      <EmptyState variant={EmptyStateVariant.sm}>
        <Title headingLevel="h4" size="md">
          {intl.formatMessage(messages.historyChartTitle)}
        </Title>
        <EmptyStateBody>{intl.formatMessage(messages.historyChartNoRecommendations)}</EmptyStateBody>
      </EmptyState>
    );
  }

  const {
    cpuLimit: cpuLimitData,
    cpuRequest: cpuRequestData,
    memLimit: memLimitData,
    memRequest: memRequestData,
  } = buildHistorySeries(data);

  const cpuLegendData = [
    {
      childName: 'cpuRequest',
      name: intl.formatMessage(messages.historyChartCpuRequest),
      symbol: { fill: CPU_REQUEST_COLOR, type: 'minus' },
    },
    {
      childName: 'cpuLimit',
      name: intl.formatMessage(messages.historyChartCpuLimit),
      symbol: { fill: CPU_LIMIT_COLOR, type: 'minus' },
    },
  ];

  const memLegendData = [
    {
      childName: 'memRequest',
      name: intl.formatMessage(messages.historyChartMemRequest),
      symbol: { fill: MEM_REQUEST_COLOR, type: 'minus' },
    },
    {
      childName: 'memLimit',
      name: intl.formatMessage(messages.historyChartMemLimit),
      symbol: { fill: MEM_LIMIT_COLOR, type: 'minus' },
    },
  ];

  const cpuContainer = (
    <CursorVoronoiContainer
      cursorDimension="x"
      labels={({ datum }) => (datum.y == null ? '' : `${datum.y} mc`)}
      mouseFollowTooltips
      voronoiDimension="x"
      labelComponent={<ChartLegendTooltip legendData={cpuLegendData} title={datum => datum.x} />}
    />
  );

  const memContainer = (
    <CursorVoronoiContainer
      cursorDimension="x"
      labels={({ datum }) => (datum.y == null ? '' : `${datum.y} MiB`)}
      mouseFollowTooltips
      voronoiDimension="x"
      labelComponent={<ChartLegendTooltip legendData={memLegendData} title={datum => datum.x} />}
    />
  );

  return (
    <Grid hasGutter>
      <GridItem md={6}>
        <Title headingLevel="h4" size="md">
          {intl.formatMessage(messages.historyChartCpuTitle)}
        </Title>
        <div ref={cpuContainerRef}>
          <div style={{ height: CHART_HEIGHT }}>
            <Chart
              ariaTitle={intl.formatMessage(messages.historyChartCpuTitle)}
              ariaDesc={intl.formatMessage(messages.historyChartCpuDesc)}
              containerComponent={cpuContainer}
              height={CHART_HEIGHT}
              legendComponent={<ChartLegend data={cpuLegendData} height={25} gutter={20} responsive={false} />}
              legendPosition="bottom"
              padding={{ bottom: 75, left: 70, right: 30, top: 20 }}
              theme={ChartTheme}
              width={cpuWidth}
            >
              <ChartAxis fixLabelOverlap />
              <ChartAxis dependentAxis showGrid label={intl.formatMessage(messages.historyChartCpuYAxis)} />
              <ChartLine
                data={cpuRequestData}
                interpolation="monotoneX"
                name="cpuRequest"
                style={{ data: { stroke: CPU_REQUEST_COLOR, strokeWidth: 2 } }}
              />
              <ChartLine
                data={cpuLimitData}
                interpolation="monotoneX"
                name="cpuLimit"
                style={{ data: { stroke: CPU_LIMIT_COLOR, strokeWidth: 2, strokeDasharray: '6,3' } }}
              />
            </Chart>
          </div>
        </div>
      </GridItem>
      <GridItem md={6}>
        <Title headingLevel="h4" size="md">
          {intl.formatMessage(messages.historyChartMemTitle)}
        </Title>
        <div ref={memContainerRef}>
          <div style={{ height: CHART_HEIGHT }}>
            <Chart
              ariaTitle={intl.formatMessage(messages.historyChartMemTitle)}
              ariaDesc={intl.formatMessage(messages.historyChartMemDesc)}
              containerComponent={memContainer}
              height={CHART_HEIGHT}
              legendComponent={<ChartLegend data={memLegendData} height={25} gutter={20} responsive={false} />}
              legendPosition="bottom"
              padding={{ bottom: 75, left: 70, right: 30, top: 20 }}
              theme={ChartTheme}
              width={memWidth}
            >
              <ChartAxis fixLabelOverlap />
              <ChartAxis dependentAxis showGrid label={intl.formatMessage(messages.historyChartMemYAxis)} />
              <ChartLine
                data={memRequestData}
                interpolation="monotoneX"
                name="memRequest"
                style={{ data: { stroke: MEM_REQUEST_COLOR, strokeWidth: 2 } }}
              />
              <ChartLine
                data={memLimitData}
                interpolation="monotoneX"
                name="memLimit"
                style={{ data: { stroke: MEM_LIMIT_COLOR, strokeWidth: 2, strokeDasharray: '6,3' } }}
              />
            </Chart>
          </div>
        </div>
      </GridItem>
    </Grid>
  );
};

export { ContainerHistoryChart };
