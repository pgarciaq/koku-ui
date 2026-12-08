// Single source for the modules koku-ui-ros exposes as a federated remote.
//
// `fec.modules.js` (cloud `fec build`) and the `exposedModules` map in
// `webpack-onprem.config.ts` (`build:onprem`) both read this map. #1063: they
// used to be two hand-kept lists and had drifted — the cloud artifact
// advertised nine modules fewer than the onprem one (and the onprem list
// lacked `./OptimizationsOcpBreakdown`), while HCCM consumes all of them. A
// missing exposure makes `<AsyncComponent scope="costManagementRos" .../>`
// render nothing in that build (#994).
//
// Values are paths relative to this file so both webpack configs resolve them
// the same way. `src/fed-modules/hostConsumption.test.ts` fails when a module
// HCCM consumes is absent here.
const fedModules = {
  './DecaySettings': './src/fed-modules/decaySettingsWrapper.tsx',
  './FleetHeatmap': './src/fed-modules/fleetHeatmapWrapper.tsx',
  './FleetSummaryCards': './src/fed-modules/fleetSummaryCardsWrapper.tsx',
  './HistoryExplorer': './src/fed-modules/historyExplorerWrapper.tsx',
  './OptimizationsBadge': './src/fed-modules/optimizationsBadgeWrapper.tsx',
  './OptimizationsBreakdown': './src/fed-modules/optimizationsBreakdownWrapper.tsx',
  './OptimizationsDetails': './src/fed-modules/optimizationsDetailsWrapper.tsx',
  './OptimizationsDetailsTitle': './src/fed-modules/optimizationsDetailsTitleWrapper.tsx',
  './OptimizationsGpuBadge': './src/fed-modules/optimizationsGpuBadgeWrapper.tsx',
  './OptimizationsGpuDetails': './src/fed-modules/optimizationsGpuDetailsWrapper.tsx',
  './OptimizationsHcpBadge': './src/fed-modules/optimizationsHcpBadgeWrapper.tsx',
  './OptimizationsLink': './src/fed-modules/optimizationsLinkWrapper.tsx',
  './OptimizationsNamespacesBadge': './src/fed-modules/optimizationsNamespacesBadgeWrapper.tsx',
  './OptimizationsNodesBadge': './src/fed-modules/optimizationsNodesBadgeWrapper.tsx',
  './OptimizationsOcpBreakdown': './src/fed-modules/optimizationsOcpBreakdownWrapper.tsx',
  './OptimizationsQuotaBadge': './src/fed-modules/optimizationsQuotaBadgeWrapper.tsx',
  './OptimizationsQuotaDetails': './src/fed-modules/optimizationsQuotaDetailsWrapper.tsx',
  './OptimizationsStorageBadge': './src/fed-modules/optimizationsStorageBadgeWrapper.tsx',
  './OptimizationsStorageDetails': './src/fed-modules/optimizationsStorageDetailsWrapper.tsx',
  './OptimizationsSummary': './src/fed-modules/optimizationsSummaryWrapper.tsx',
  './OptimizationsTabSummaryBanner': './src/fed-modules/optimizationsTabSummaryBannerWrapper.tsx',
  './OptimizationsTable': './src/fed-modules/optimizationsTableWrapper.tsx',
  './OptimizationsVmsBadge': './src/fed-modules/optimizationsVmsBadgeWrapper.tsx',
  './QualityDashboard': './src/fed-modules/qualityDashboardWrapper.tsx',
  './SavingsWaterfallChart': './src/fed-modules/savingsWaterfallChartWrapper.tsx',
  './SnapshotSettings': './src/fed-modules/snapshotSettingsWrapper.tsx',
};

module.exports = fedModules;
