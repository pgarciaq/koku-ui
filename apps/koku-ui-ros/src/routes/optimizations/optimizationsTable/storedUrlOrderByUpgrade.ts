/**
 * `order_by` upgrades for URLs that were written before #1003 (#1208).
 *
 * `deserializeQuery` reads `order_by` verbatim from the URL, so a bookmark
 * written by the pre-#1003 UI keeps forwarding the literal that release
 * removed. The server answers 400 `invalid order_by value` and the list renders
 * its error state instead of rows. #1003 fixed the keys the tables *write*;
 * nothing upgraded the keys a stored URL still *brings*.
 *
 * The table is keyed by URL prefix, not by key alone, because the same literal
 * means different things per route: `cluster_uuid` is a valid sort on the node
 * and both GPU routes and must keep working there, while the VM route renamed
 * its Cluster column to `cluster_alias` (#1003/#1004).
 *
 * `to: null` means the key has no column on that route any more — the GPU
 * time-slicing savings fallback was removed rather than repointed — so the
 * entry is dropped and the route default applies.
 *
 * `table` names the entry in `sortKeyVocabulary.ts` that declares the
 * replacement key; `sortKeyVocabulary.test.ts` asserts the pairing, so a future
 * rename cannot leave a silent redirect behind.
 */
export interface StoredUrlOrderByUpgrade {
  table: string;
  to: string | null;
}

// The four request columns were spelled `*_current_request` before #1003 in
// every table that has them.
const requestColumnUpgrades = (table: string): Record<string, StoredUrlOrderByUpgrade> => ({
  cpu_current_request: { table, to: 'cpu_request_current' },
  memory_current_request: { table, to: 'memory_request_current' },
});

export const storedUrlOrderByUpgrades: Record<string, Record<string, StoredUrlOrderByUpgrade>> = {
  // ContainerAllowedOrderBy.
  ctr_: requestColumnUpgrades('optimizationsContainersTable/optimizationsContainersDataTable.tsx'),
  // HCP reuses ContainerAllowedOrderBy (internal/api/handlers_hcp.go).
  hcp_: requestColumnUpgrades('optimizationsHcpTable/optimizationsHcpDataTable.tsx'),
  // NsAllowedOrderBy.
  ns_: requestColumnUpgrades('optimizationsNamespacesTable/optimizationsNamespacesDataTable.tsx'),
  // vmRecAllowedOrderBy has no `cluster_uuid`; #1003 repointed the Cluster
  // column at the joined alias.
  vm_: {
    cluster_uuid: { table: 'optimizationsVmsTable/optimizationsVmsDataTable.tsx', to: 'cluster_alias' },
  },
  // NodeRecsAllowedOrderBy has no variation key at all: the fallback sort was
  // removed with the key (#1003), not repointed.
  gpu_ts_: {
    gpu_variation_short_cost: {
      table: 'optimizationsGpuTable/optimizationsGpuTimeslicingDataTable.tsx',
      to: null,
    },
  },
};

/**
 * Maps a stored `order_by` key onto the key its route accepts today.
 *
 * Returns the key unchanged when the prefix or key has no upgrade, so an
 * unknown literal still reaches the server and fails loudly. Returns `null`
 * when the key has no column on that route, telling the caller to drop it and
 * let the route default apply.
 */
export function upgradeStoredOrderByKey(prefix: string, key: string): string | null {
  const upgrade = storedUrlOrderByUpgrades[prefix]?.[key];
  return upgrade ? upgrade.to : key;
}
