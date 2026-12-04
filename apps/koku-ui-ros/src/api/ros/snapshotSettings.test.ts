import { axiosInstance } from 'api';

import {
  clearSnapshotCostRate,
  fetchSnapshotSettings,
  resetSnapshotSettings,
  updateSnapshotSettings,
} from './snapshotSettings';

jest.mock('api', () => ({
  axiosInstance: {
    delete: jest.fn(),
    get: jest.fn(),
    put: jest.fn(),
  },
}));

const SNAPSHOT_SETTINGS_URL = '/recommendations/openshift/settings/snapshot';

describe('snapshotSettings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('fetches snapshot settings', async () => {
    await fetchSnapshotSettings();
    expect(axiosInstance.get).toHaveBeenCalledWith(SNAPSHOT_SETTINGS_URL);
  });

  it('updates snapshot settings', async () => {
    const update = {
      orphan_age_days: 7,
      never_restored_days: 30,
      stale_days: 45,
      redundant_threshold: 3,
      inventory_fresh_hours: 6,
      cost_per_gib_month_usd: 0.1,
    };
    await updateSnapshotSettings(update);
    expect(axiosInstance.put).toHaveBeenCalledWith(SNAPSHOT_SETTINGS_URL, update);
  });

  it('resets every snapshot override', async () => {
    await resetSnapshotSettings();
    expect(axiosInstance.delete).toHaveBeenCalledWith(SNAPSHOT_SETTINGS_URL);
  });

  it('clears only the org cost rate', async () => {
    // The narrow clear is its own endpoint: PUT cannot unset the rate, so a
    // regression that routes this through the parent DELETE would wipe the age
    // thresholds too (#1092).
    await clearSnapshotCostRate();
    expect(axiosInstance.delete).toHaveBeenCalledWith(`${SNAPSHOT_SETTINGS_URL}/cost-rate`);
  });
});
