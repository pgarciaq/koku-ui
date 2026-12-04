// Federated modules this app exposes to the host shell.
//
// Kept out of `fec.config.js` on purpose: requiring that file instantiates
// webpack plugins, so the guard test (`src/fed-modules/exposedModules.test.ts`)
// could not load the list without a webpack runtime. #991 found four entries
// here pointing at wrapper files deleted in 8b8d38e69; the guard now fails when
// an entry resolves to nothing.
//
// Note: `webpack-onprem.config.ts` keeps its own list (see #994). Both must be
// updated when a wrapper is added or removed.
const path = require('path');

const fedModules = path.resolve(__dirname, './src/fed-modules');

module.exports = {
  './RootApp': path.resolve(__dirname, './src/appEntry.tsx'),
  // Shared component module path. Must include default export!
  './OptimizationsBadge': path.resolve(fedModules, './optimizationsBadgeWrapper.tsx'),
  './OptimizationsBreakdown': path.resolve(fedModules, './optimizationsBreakdownWrapper.tsx'),
  './OptimizationsHcpBadge': path.resolve(fedModules, './optimizationsHcpBadgeWrapper.tsx'),
  './OptimizationsDetailsTitle': path.resolve(fedModules, './optimizationsDetailsTitleWrapper.tsx'),
  './OptimizationsLink': path.resolve(fedModules, './optimizationsLinkWrapper.tsx'),
  './OptimizationsNamespacesBadge': path.resolve(fedModules, './optimizationsNamespacesBadgeWrapper.tsx'),
  './OptimizationsNodesBadge': path.resolve(fedModules, './optimizationsNodesBadgeWrapper.tsx'),
  './OptimizationsStorageBadge': path.resolve(fedModules, './optimizationsStorageBadgeWrapper.tsx'),
  './OptimizationsStorageDetails': path.resolve(fedModules, './optimizationsStorageDetailsWrapper.tsx'),
  './OptimizationsQuotaBadge': path.resolve(fedModules, './optimizationsQuotaBadgeWrapper.tsx'),
  './OptimizationsQuotaDetails': path.resolve(fedModules, './optimizationsQuotaDetailsWrapper.tsx'),
  './OptimizationsTabSummaryBanner': path.resolve(fedModules, './optimizationsTabSummaryBannerWrapper.tsx'),
  './OptimizationsOcpBreakdown': path.resolve(fedModules, './optimizationsOcpBreakdownWrapper.tsx'),
  './OptimizationsTable': path.resolve(fedModules, './optimizationsTableWrapper.tsx'),
  './OptimizationsSummary': path.resolve(fedModules, './optimizationsSummaryWrapper.tsx'),
  './SnapshotSettings': path.resolve(fedModules, './snapshotSettingsWrapper.tsx'),
};
