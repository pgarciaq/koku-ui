import fs from 'fs';

// The federated-module list is plain CommonJS outside `src` so it can be loaded
// without instantiating webpack; see `fec.modules.js`.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const exposedModules: Record<string, string> = require('../../fec.modules.js');

/**
 * `fec build` resolves every exposed module, but only when it runs. #991: four
 * entries pointed at wrapper files deleted in 8b8d38e69 and nothing noticed
 * until CI first ran on this branch, months later. This test fails on the same
 * defect without a webpack build.
 */
describe('federated module exposures', () => {
  const names = Object.keys(exposedModules);

  it('registers the remote modules', () => {
    // Without this, a failed load (empty object) would make every case below
    // pass vacuously.
    expect(names.length).toBeGreaterThan(1);
  });

  it.each(names)('%s resolves to an existing module', name => {
    expect(fs.existsSync(exposedModules[name])).toBe(true);
  });
});
