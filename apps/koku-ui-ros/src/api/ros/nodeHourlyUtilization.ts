import { axiosInstance } from 'api';

export interface NodeHourlyUtilizationRow {
  report_date: string;
  hour: number;
  cpu_usage_p95_mc: number;
  mem_usage_p95_kib: number;
  sample_count: number;
  max_pod_count: number;
}

export interface NodeHourlyUtilizationMeta {
  count: number;
  days: number;
  /** Inclusive first day of the window the rows were read with. */
  window_start: string;
  /** Last day of the window; today unless the series was re-anchored. */
  window_end: string;
  /** Newest hourly report_date the node has, or null when it has none. */
  latest_report_date: string | null;
  /** True when the window was re-anchored to latest_report_date (#1147). */
  stale: boolean;
}

export interface NodeHourlyUtilizationResponse {
  meta: NodeHourlyUtilizationMeta;
  data: NodeHourlyUtilizationRow[];
}

export interface NodeHourlyUtilizationParams {
  cluster_uuid: string;
  node_name: string;
  /** Term whose lookback sets the window width; an explicit `days` wins. */
  term?: string;
  days?: number;
}

export function fetchNodeHourlyUtilization(params: NodeHourlyUtilizationParams) {
  const { node_name, ...queryParams } = params;
  return axiosInstance.get<NodeHourlyUtilizationResponse>(
    `/recommendations/openshift/node/${encodeURIComponent(node_name)}/hourly-utilization`,
    { params: queryParams }
  );
}
