import { axiosInstance } from 'api';

export interface VmHourlyActivityRow {
  report_date: string;
  hour: number;
  cpu_usage_p95_mc: number;
  mem_usage_p95_kib: number;
  sample_count: number;
  disk_read_iops_p95: number;
  disk_write_iops_p95: number;
}

export interface VmHourlyActivityMeta {
  count: number;
  days: number;
  /** Inclusive first day of the window the rows were read with. */
  window_start: string;
  /** Last day of the window; today unless the series was re-anchored. */
  window_end: string;
  /** Newest hourly report_date the VM has, or null when it has none. */
  latest_report_date: string | null;
  /** True when the window was re-anchored to latest_report_date (#1147). */
  stale: boolean;
}

export interface VmHourlyActivityResponse {
  meta: VmHourlyActivityMeta;
  data: VmHourlyActivityRow[];
}

export interface VmHourlyActivityParams {
  cluster_uuid: string;
  namespace: string;
  vm_name: string;
  /** Term whose lookback sets the window width; an explicit `days` wins. */
  term?: string;
  days?: number;
}

export function fetchVmHourlyActivity(params: VmHourlyActivityParams) {
  return axiosInstance.get<VmHourlyActivityResponse>('/recommendations/openshift/vm/hourly-activity', {
    params,
  });
}
