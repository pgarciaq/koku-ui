import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { SnapshotSettings } from 'api/ros/snapshotSettings';
import {
  clearSnapshotCostRate,
  fetchSnapshotSettings,
  resetSnapshotSettings,
  updateSnapshotSettings,
} from 'api/ros/snapshotSettings';
import React from 'react';
import { IntlProvider } from 'react-intl';

import { SnapshotSettingsPage } from './snapshotSettings';

// Partial mock: the page composes the displayed rate with formatRateForInput,
// so only the HTTP calls are replaced.
jest.mock('api/ros/snapshotSettings', () => ({
  ...jest.requireActual('api/ros/snapshotSettings'),
  fetchSnapshotSettings: jest.fn(),
  updateSnapshotSettings: jest.fn(),
  resetSnapshotSettings: jest.fn(),
  clearSnapshotCostRate: jest.fn(),
}));

const mockFetch = fetchSnapshotSettings as jest.MockedFunction<typeof fetchSnapshotSettings>;
const mockUpdate = updateSnapshotSettings as jest.MockedFunction<typeof updateSnapshotSettings>;
const mockClearRate = clearSnapshotCostRate as jest.MockedFunction<typeof clearSnapshotCostRate>;
const mockReset = resetSnapshotSettings as jest.MockedFunction<typeof resetSnapshotSettings>;

const autoSettings: SnapshotSettings = {
  orphan_age_days: 7,
  never_restored_days: 30,
  stale_days: 90,
  redundant_threshold: 3,
  cost_per_gib_month_usd: null,
  cost_per_gib_month_usd_source: 'unset',
  inventory_fresh_hours: 6,
  locked_fields: [],
  settings_locked: false,
};

const tenantSettings: SnapshotSettings = {
  ...autoSettings,
  cost_per_gib_month_usd: 0.25,
  cost_per_gib_month_usd_source: 'tenant',
};

const wrapper = ({ children }) => <IntlProvider locale="en">{children}</IntlProvider>;

describe('SnapshotSettingsPage', () => {
  beforeEach(() => {
    mockFetch.mockResolvedValue({ data: autoSettings } as any);
    mockUpdate.mockResolvedValue({ data: autoSettings } as any);
    mockClearRate.mockResolvedValue({ data: {} } as any);
    mockReset.mockResolvedValue({ data: {} } as any);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('renders the page title and threshold fields', async () => {
    render(<SnapshotSettingsPage />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Snapshot settings')).toBeTruthy();
    });
    expect(screen.getByText('Orphaned after (days)')).toBeTruthy();
    expect(screen.getByText('Stale after (days)')).toBeTruthy();
    expect(screen.getByText('Snapshots kept per volume')).toBeTruthy();
  });

  it('shows the auto state instead of a pre-filled compiled default', async () => {
    render(<SnapshotSettingsPage />, { wrapper });
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalled();
    });
    const switchInput = screen.getByLabelText("Use each cluster's cost-model storage rate") as HTMLInputElement;
    expect(switchInput.checked).toBe(true);
    const rateInput = screen.getByLabelText('Cost per GiB-month (USD)') as HTMLInputElement;
    // #1092: an unset rate must not be presented as $0.05 — neither as a value
    // nor as a placeholder hint that reads like the effective rate.
    expect(rateInput.value).toBe('');
    expect(rateInput.placeholder).toBe('');
    expect(rateInput.disabled).toBe(true);
    expect(screen.getByText('Auto')).toBeTruthy();
  });

  it('pre-fills the stored tenant rate in override mode', async () => {
    mockFetch.mockResolvedValue({ data: tenantSettings } as any);
    render(<SnapshotSettingsPage />, { wrapper });
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalled();
    });
    const switchInput = screen.getByLabelText("Use each cluster's cost-model storage rate") as HTMLInputElement;
    expect(switchInput.checked).toBe(false);
    const rateInput = screen.getByLabelText('Cost per GiB-month (USD)') as HTMLInputElement;
    expect(rateInput.value).toBe('0.25');
    expect(rateInput.disabled).toBe(false);
  });

  it('shows the stored rate without float32 noise in override mode', async () => {
    mockFetch.mockResolvedValue({
      data: { ...tenantSettings, cost_per_gib_month_usd: 0.07000000029802322 },
    } as any);
    render(<SnapshotSettingsPage />, { wrapper });
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalled();
    });
    const rateInput = screen.getByLabelText('Cost per GiB-month (USD)') as HTMLInputElement;
    expect(rateInput.value).toBe('0.07');
  });

  it('clears only the org rate when Auto is turned on for a tenant rate', async () => {
    mockFetch.mockResolvedValue({ data: tenantSettings } as any);
    render(<SnapshotSettingsPage />, { wrapper });
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalled();
    });

    fireEvent.click(screen.getByLabelText("Use each cluster's cost-model storage rate"));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(mockUpdate).toHaveBeenCalled();
    });
    expect(mockUpdate.mock.calls[0][0]).not.toHaveProperty('cost_per_gib_month_usd');
    // The whole-settings reset would drop the tuned thresholds too.
    expect(mockClearRate).toHaveBeenCalledTimes(1);
    expect(mockReset).not.toHaveBeenCalled();
  });

  it('sends the override rate when Auto is off', async () => {
    render(<SnapshotSettingsPage />, { wrapper });
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalled();
    });

    fireEvent.click(screen.getByLabelText("Use each cluster's cost-model storage rate"));
    fireEvent.change(screen.getByLabelText('Cost per GiB-month (USD)'), { target: { value: '0.1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(mockUpdate).toHaveBeenCalled();
    });
    expect(mockUpdate.mock.calls[0][0]).toMatchObject({ cost_per_gib_month_usd: 0.1 });
    expect(mockClearRate).not.toHaveBeenCalled();
  });

  it('blocks saving an empty rate when Auto is off', async () => {
    render(<SnapshotSettingsPage />, { wrapper });
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalled();
    });

    // Make the form dirty first, so the Save button's state below reflects the
    // rate validation rather than "no changes".
    fireEvent.change(screen.getByLabelText('Stale after (days)'), { target: { value: '91' } });
    const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(save.disabled).toBe(false);

    fireEvent.click(screen.getByLabelText("Use each cluster's cost-model storage rate"));
    // Auto off commits the input as the org rate; an empty field must not be
    // sent as Number('') === 0.
    expect(screen.getByText('Enter a rate, or turn on Auto.')).toBeTruthy();
    expect(save.disabled).toBe(true);
  });

  it('disables the rate controls when the environment locks the rate', async () => {
    mockFetch.mockResolvedValue({
      data: {
        ...autoSettings,
        cost_per_gib_month_usd: 0.2,
        cost_per_gib_month_usd_source: 'env',
        locked_fields: ['cost_per_gib_month_usd'],
      },
    } as any);

    render(<SnapshotSettingsPage />, { wrapper });
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalled();
    });

    const switchInput = screen.getByLabelText("Use each cluster's cost-model storage rate") as HTMLInputElement;
    expect(switchInput.disabled).toBe(true);
    expect(
      screen.getByText('Set by the platform administrator. The organization rate cannot be changed.')
    ).toBeTruthy();
  });

  it('resets every snapshot override from the reset button', async () => {
    render(<SnapshotSettingsPage />, { wrapper });
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalled();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Reset to defaults' }));
    await waitFor(() => {
      expect(mockReset).toHaveBeenCalledTimes(1);
    });
  });
});
