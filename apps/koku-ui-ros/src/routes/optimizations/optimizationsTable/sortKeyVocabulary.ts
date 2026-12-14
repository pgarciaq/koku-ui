/**
 * Every `order_by` key the optimizations tables may send, per source file.
 *
 * Why this file exists (#1003): a column header's `orderBy` is a raw query key.
 * Each backend route validates it against its own allowlist and answers 400 for
 * anything else, but a wrong key looks like every other string literal in
 * review. Five keys shipped wrong (four `*_current_request` spellings and a GPU
 * variation key that has no column anywhere) and nothing failed until someone
 * clicked the header.
 *
 * `sortKeyVocabulary.test.ts` scans the table sources and fails when a literal
 * is missing here, or an inventory entry no longer matches its source. The
 * mechanism is a review tripwire, not proof: it can only see the writing side.
 * The allowlists live in ros-ocp-backend — `internal/api/listoptions/list_options.go`
 * (`ContainerAllowedOrderBy`, `NsAllowedOrderBy`, `NodeRecsAllowedOrderBy`,
 * `GpuMigAllowedOrderBy`) and the per-handler maps (`vmRecAllowedOrderBy`,
 * `pvcAllowedOrderBy`, `quotaAllowedOrderBy`, `clusterQuotaAllowedOrderBy`,
 * `snapshotAllowedOrderBy`, `nodeUtilAllowedOrderBy`). IQE is the layer that
 * exercises the two sides together.
 *
 * `cpu_variation` and `memory_variation` belong here as written: the backend
 * expands them per `filter[term]` and `filter[engine]`
 * (`internal/api/queryparams/projection.go`), so the bare key is what the
 * table sends and what the server accepts.
 */
export const sortKeysByTable: Record<string, readonly string[]> = {
  // Shared container table (ContainerAllowedOrderBy).
  'optimizationsDataTable.tsx': [
    'cluster',
    'container',
    'estimated_monthly_savings',
    'last_reported',
    'project',
    'workload',
    'workload_type',
  ],
  // ContainerAllowedOrderBy.
  'optimizationsContainersTable/optimizationsContainersDataTable.tsx': [
    'cluster',
    'container',
    'cpu_request_current',
    'cpu_variation',
    'estimated_monthly_savings',
    'last_reported',
    'memory_request_current',
    'memory_variation',
    'project',
    'workload',
    'workload_type',
  ],
  // Savings fallback; ContainerAllowedOrderBy has this exact key.
  'optimizationsContainersTable/optimizationsContainersTable.tsx': ['cpu_variation_short_cost'],
  // ContainerAllowedOrderBy, remapped for the project view.
  'optimizationsProjectsTable/optimizationsProjectsDataTable.tsx': [
    'cluster',
    'cpu_request_current',
    'cpu_variation',
    'last_reported',
    'memory_request_current',
    'memory_variation',
    'project',
  ],
  // HCP list reuses ContainerAllowedOrderBy (internal/api/handlers_hcp.go).
  'optimizationsHcpTable/optimizationsHcpDataTable.tsx': [
    'cluster',
    'container',
    'cpu_request_current',
    'cpu_variation',
    'estimated_monthly_savings',
    'last_reported',
    'memory_request_current',
    'memory_variation',
    'project',
  ],
  'optimizationsHcpTable/optimizationsHcpTable.tsx': ['cpu_variation_short_cost'],
  // NsAllowedOrderBy.
  'optimizationsNamespacesTable/optimizationsNamespacesDataTable.tsx': [
    'cluster',
    'cpu_request_current',
    'cpu_variation',
    'estimated_monthly_savings',
    'last_reported',
    'memory_request_current',
    'memory_variation',
    'project',
  ],
  'optimizationsNamespacesTable/optimizationsNamespacesTable.tsx': ['cpu_variation_short_cost'],
  // nodeUtilAllowedOrderBy (internal/api/handlers_node_utilization.go).
  'optimizationsNodesTable/optimizationsNodesDataTable.tsx': [
    'cluster_uuid',
    'cpu_util_p95',
    'estimated_monthly_savings',
    'fleet_reduction',
    'mem_util_p95',
    'node',
  ],
  'optimizationsNodesTable/optimizationsNodesTable.tsx': ['node'],
  // pvcAllowedOrderBy (internal/api/handlers_pvc.go).
  'optimizationsPvcsTable/optimizationsPvcsDataTable.tsx': [
    'capacity_bytes',
    'estimated_monthly_savings',
    'namespace',
    'pvc_name',
    'recommendation_type',
    'usage_ratio',
  ],
  'optimizationsPvcsTable/optimizationsPvcsTable.tsx': ['usage_ratio'],
  // quotaAllowedOrderBy (internal/api/handlers_quota_order.go).
  'optimizationsQuotasTable/optimizationsQuotasDataTable.tsx': ['namespace', 'quota_name', 'risk_level', 'utilization'],
  // clusterQuotaAllowedOrderBy.
  'optimizationsClusterQuotasTable/optimizationsClusterQuotasDataTable.tsx': [
    'cluster_quota_name',
    'risk_level',
    'utilization',
  ],
  // snapshotAllowedOrderBy (internal/api/handlers_snapshot_pagination.go).
  'optimizationsSnapshotsTable/optimizationsSnapshotsDataTable.tsx': [
    'age_days',
    'estimated_monthly_cost',
    'namespace',
    'snapshot_name',
  ],
  // GpuMigAllowedOrderBy (listoptions).
  'optimizationsGpuTable/optimizationsGpuMigDataTable.tsx': ['cluster_uuid'],
  // NodeRecsAllowedOrderBy. The savings key works on the persisted path; the
  // cold-start triple-SQL path rejects every computed key (documented in
  // handlers_node_recs.go), which is a separate defect.
  'optimizationsGpuTable/optimizationsGpuTimeslicingDataTable.tsx': ['cluster_uuid', 'estimated_monthly_savings'],
  // vmRecAllowedOrderBy (internal/api/handlers_vm_recs.go), including the
  // joined cluster_alias label added for #1004.
  'optimizationsVmsTable/optimizationsVmsDataTable.tsx': [
    'cluster_alias',
    'current_memory_gib',
    'current_vcpu',
    'estimated_monthly_savings',
    'last_recommended_at',
    'namespace',
    'recommended_memory_gib',
    'recommended_vcpu',
    'vm_name',
  ],
  'optimizationsVmsTable/optimizationsVmsTable.tsx': ['vm_name'],
};
