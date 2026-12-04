import type { UserAccess } from 'api/userAccess';
import { UserAccessType } from 'api/userAccess';
import { routePaths } from 'routePaths';
import { formatPath } from 'utils/paths';

import { hasPermissions } from './permissions';

const userAccessWith = (type?: UserAccessType, access = true): UserAccess => ({
  meta: { count: 1 },
  data: [{ type, access, write: access }],
});

describe('hasPermissions', () => {
  const snapshotSettingsPath = formatPath(routePaths.optimizationsSnapshotSettings.path);
  const decaySettingsPath = formatPath(routePaths.optimizationsDecaySettings.path);

  it('allows the snapshot settings page with OCP access', () => {
    expect(hasPermissions(snapshotSettingsPath, userAccessWith(UserAccessType.ocp))).toBe(true);
  });

  it('allows the decay settings page with OCP access', () => {
    expect(hasPermissions(decaySettingsPath, userAccessWith(UserAccessType.ocp))).toBe(true);
  });

  it('denies the optimizations settings pages without OCP access', () => {
    const awsOnly = userAccessWith(UserAccessType.aws);

    expect(hasPermissions(snapshotSettingsPath, awsOnly)).toBe(false);
    expect(hasPermissions(decaySettingsPath, awsOnly)).toBe(false);
  });

  it('denies a route that is not registered in the mapping', () => {
    expect(
      hasPermissions('/openshift/cost-management/optimizations/settings/unknown', userAccessWith(UserAccessType.ocp))
    ).toBe(false);
  });
});
