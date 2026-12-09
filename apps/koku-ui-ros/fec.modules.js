// Federated modules this app exposes to the host shell (cloud `fec build`).
//
// The shared component list lives in `fed-modules.manifest.js` and is also read
// by `webpack-onprem.config.ts`; #1063 found the two lists had drifted by nine
// modules. Only the cloud host's own entry point is added here.
//
// Kept out of `fec.config.js` on purpose: requiring that file instantiates
// webpack plugins, so the guard test (`src/fed-modules/exposedModules.test.ts`)
// could not load the list without a webpack runtime. #991 found four entries
// here pointing at wrapper files deleted in 8b8d38e69; the guard now fails when
// an entry resolves to nothing.
const path = require('path');

const fedModules = require('./fed-modules.manifest');

const resolved = Object.fromEntries(
  Object.entries(fedModules).map(([name, file]) => [name, path.resolve(__dirname, file)])
);

module.exports = {
  './RootApp': path.resolve(__dirname, './src/appEntry.tsx'),
  // Shared component module path. Must include default export!
  ...resolved,
};
