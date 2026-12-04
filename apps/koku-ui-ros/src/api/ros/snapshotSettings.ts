import { axiosInstance } from 'api';

export type SnapshotCostRateSource = 'tenant' | 'env' | 'cost_model' | 'unset';

/**
 * Snapshot classification thresholds and the org cost rate.
 *
 * `cost_per_gib_month_usd` is null when nobody set it: the endpoint has no
 * cluster context, and savings are then priced per cluster from that cluster's
 * cost model (#1092). `cost_per_gib_month_usd_source` says which value is in
 * force — `tenant` (org override), `env` (admin lock), or `unset`.
 */
export interface SnapshotSettings {
  orphan_age_days: number;
  never_restored_days: number;
  stale_days: number;
  redundant_threshold: number;
  cost_per_gib_month_usd: number | null;
  cost_per_gib_month_usd_source: SnapshotCostRateSource;
  inventory_fresh_hours: number;
  locked_fields?: string[];
  settings_locked?: boolean;
}

/**
 * PUT body. Omitting or nulling `cost_per_gib_month_usd` means "keep the stored
 * rate"; clearing the rate is `DELETE .../snapshot/cost-rate`.
 */
export interface SnapshotSettingsUpdate {
  orphan_age_days: number;
  never_restored_days: number;
  stale_days: number;
  redundant_threshold: number;
  cost_per_gib_month_usd?: number | null;
  inventory_fresh_hours: number;
}

const SNAPSHOT_SETTINGS_URL = '/recommendations/openshift/settings/snapshot';

/**
 * The stored rate is a REAL (float4) column, so 0.07 comes back as
 * 0.07000000029802322. Show the rate the operator typed, not the float32
 * artefact, without losing sub-cent precision (6 significant digits).
 */
export function formatRateForInput(value: number): string {
  return String(parseFloat(value.toPrecision(6)));
}

export function fetchSnapshotSettings() {
  return axiosInstance.get<SnapshotSettings>(SNAPSHOT_SETTINGS_URL);
}

export function updateSnapshotSettings(update: SnapshotSettingsUpdate) {
  return axiosInstance.put<SnapshotSettings>(SNAPSHOT_SETTINGS_URL, update);
}

/** Resets every snapshot override (thresholds and rate). */
export function resetSnapshotSettings() {
  return axiosInstance.delete(SNAPSHOT_SETTINGS_URL);
}

/** Clears only the org cost rate, so savings fall back to per-cluster pricing. */
export function clearSnapshotCostRate() {
  return axiosInstance.delete(`${SNAPSHOT_SETTINGS_URL}/cost-rate`);
}
