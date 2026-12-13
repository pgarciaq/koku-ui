import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

// A promise the test resolves or rejects by hand, so two loads can land out
// of order (#1204).
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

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

  // #1205: the success banner used to be set before the reload that clears it,
  // so a save never showed an outcome at all.
  it('shows the save outcome after the reload that follows it', async () => {
    render(<SnapshotSettingsPage />, { wrapper });
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalled();
    });

    fireEvent.change(screen.getByLabelText('Stale after (days)'), { target: { value: '91' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(mockUpdate).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(screen.getByText('Snapshot settings saved. Changes apply on the next recommendation cycle.')).toBeTruthy();
    });
  });
});

// #1205 (V21-LEG1-K4-04): a save is up to two requests (PUT thresholds, then
// DELETE the org rate) and one reload. The single catch reported every failure
// as "save failed", skipped the reload on the second request, and the reload
// itself had no outcome — so a reload that failed after a committed write blanked
// the page and showed no message at all.
describe('SnapshotSettings reports each write outcome separately (#1205)', () => {
  const savedButNotReread = 'Saved, but the updated settings could not be re-read. Reload the page to confirm.';
  const partialSave =
    'Thresholds saved, but the cost rate could not be cleared. The rate is still in use — save again to retry.';

  it('keeps the form when a save succeeds and the reload fails', async () => {
    mockFetch.mockResolvedValueOnce({ data: autoSettings } as any).mockRejectedValueOnce(new Error('offline'));

    render(<SnapshotSettingsPage />, { wrapper });
    await waitFor(() => {
      expect(screen.getByLabelText('Stale after (days)')).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText('Stale after (days)'), { target: { value: '91' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getByText(savedButNotReread)).toBeTruthy();
    });
    // The write landed: it must not be reported as a save failure, and the page
    // must not collapse into the "unable to load" empty state.
    expect(screen.queryByText('Failed to save snapshot settings.')).toBeNull();
    expect(screen.queryByText('Unable to load snapshot settings.')).toBeNull();
    expect((screen.getByLabelText('Stale after (days)') as HTMLInputElement).value).toBe('91');
  });

  it('names the thresholds as committed when clearing the org rate fails', async () => {
    // Both loads see the tenant rate, so the reload after the failed clear
    // leaves the residual rate visible.
    mockFetch.mockResolvedValue({ data: tenantSettings } as any);
    mockClearRate.mockRejectedValueOnce(new Error('offline'));

    render(<SnapshotSettingsPage />, { wrapper });
    await waitFor(() => {
      expect(screen.getByLabelText('Cost per GiB-month (USD)')).toBeTruthy();
    });

    fireEvent.click(screen.getByLabelText("Use each cluster's cost-model storage rate"));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getByText(partialSave)).toBeTruthy();
    });
    // The PUT committed; only the clear failed. The old single catch said the
    // whole save failed and never re-read, hiding the rate that survived.
    expect(screen.queryByText('Failed to save snapshot settings.')).toBeNull();
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect((screen.getByLabelText('Cost per GiB-month (USD)') as HTMLInputElement).value).toBe('0.25');
  });

  it('keeps the form when a reset succeeds and the reload fails', async () => {
    mockFetch.mockResolvedValueOnce({ data: autoSettings } as any).mockRejectedValueOnce(new Error('offline'));

    render(<SnapshotSettingsPage />, { wrapper });
    await waitFor(() => {
      expect(screen.getByLabelText('Stale after (days)')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Reset to defaults' }));

    await waitFor(() => {
      expect(screen.getByText(savedButNotReread)).toBeTruthy();
    });
    expect(screen.queryByText('Failed to reset snapshot settings.')).toBeNull();
  });

  it('shows the load error when the first load fails', async () => {
    mockFetch.mockRejectedValueOnce(new Error('offline'));

    render(<SnapshotSettingsPage />, { wrapper });

    await waitFor(() => {
      expect(screen.getByText('Unable to load snapshot settings.')).toBeTruthy();
    });
  });
});

// #1206 (V21-LEG1-K1-01, K1-02): the stored rate is a REAL (float4) column, so
// `0.07` is served as 0.07000000029802322 while the field shows the 6-significant
// -digit form. Comparing the field against the raw value made the page dirty on
// first paint, and every save — including a threshold-only edit — PUT the
// truncated display string back as the org rate.
describe('SnapshotSettings cost-rate round trip (#1206)', () => {
  const float4Rate = 0.07000000029802322;
  const sevenDigitFloat4 = 0.12345670163631439;
  const rateInput = () => screen.getByLabelText('Cost per GiB-month (USD)') as HTMLInputElement;
  const saveButton = () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;

  it('is not dirty on load when the served float4 differs from its display form', async () => {
    mockFetch.mockResolvedValue({ data: { ...tenantSettings, cost_per_gib_month_usd: float4Rate } } as any);

    render(<SnapshotSettingsPage />, { wrapper });
    await waitFor(() => {
      expect(rateInput().value).toBe('0.07');
    });

    // The float32 artefact is not an edit: Save stays disabled until the
    // operator changes something.
    expect(saveButton().disabled).toBe(true);

    // ...and a real threshold edit is what enables it.
    fireEvent.change(screen.getByLabelText('Stale after (days)'), { target: { value: '91' } });
    expect(saveButton().disabled).toBe(false);
  });

  it('leaves a stored tenant rate out of a threshold-only save', async () => {
    mockFetch.mockResolvedValue({
      data: { ...tenantSettings, cost_per_gib_month_usd: sevenDigitFloat4 },
    } as any);

    render(<SnapshotSettingsPage />, { wrapper });
    await waitFor(() => {
      expect(rateInput().value).toBe('0.123457');
    });

    fireEvent.change(screen.getByLabelText('Stale after (days)'), { target: { value: '91' } });
    fireEvent.click(saveButton());

    await waitFor(() => {
      expect(mockUpdate).toHaveBeenCalledTimes(1);
    });
    const body = mockUpdate.mock.calls[0][0] as Record<string, unknown>;
    expect(body).toMatchObject({ stale_days: 91 });
    // PUT omits the rate by contract, so the stored float4 survives untouched.
    expect(body).not.toHaveProperty('cost_per_gib_month_usd');
  });

  it('sends a typed rate un-rounded and is clean again after the reload', async () => {
    mockFetch
      .mockResolvedValueOnce({ data: autoSettings } as any)
      .mockResolvedValue({ data: { ...tenantSettings, cost_per_gib_month_usd: sevenDigitFloat4 } } as any);

    render(<SnapshotSettingsPage />, { wrapper });
    await waitFor(() => {
      expect(rateInput().disabled).toBe(true);
    });

    fireEvent.click(screen.getByLabelText("Use each cluster's cost-model storage rate"));
    fireEvent.change(rateInput(), { target: { value: '0.1234567' } });
    fireEvent.click(saveButton());

    await waitFor(() => {
      expect(mockUpdate).toHaveBeenCalledTimes(1);
    });
    // The typed value is what the operator meant, not the field's 6-digit form.
    expect((mockUpdate.mock.calls[0][0] as Record<string, unknown>).cost_per_gib_month_usd).toBe(0.1234567);

    // The reload serves the float4 again; its display form is the new baseline,
    // so the page is clean rather than immediately dirty after saving.
    await waitFor(() => {
      expect(rateInput().value).toBe('0.123457');
    });
    expect(saveButton().disabled).toBe(true);
  });
});

// #1204 (V21-LEG1-K4-06) reachability: at the pin, the spinner branch
// (isLoading ? <Spinner/> : ... ) replaces the whole form — including Save and
// Reset, the only two controls that start a load — whenever a load is in
// flight. Two concurrent loads therefore cannot be produced through the
// rendered UI, which is why the request guard this batch added to
// loadSettings is parity/defence-in-depth with no red-first behavioural test:
// any forced-concurrency test would have to mock the page's own render gate.
// This test pins the serialization fact. If it ever fails, a second
// load-triggering control appeared during loading and the guard becomes the
// only protection — revisit the #1204 notes.
describe('SnapshotSettings load serialization (#1204)', () => {
  it('no load-triggering control is rendered while a load is in flight', async () => {
    const pending = deferred<any>();
    mockFetch.mockReturnValueOnce(pending.promise);

    render(<SnapshotSettingsPage />, { wrapper });

    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));

    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reset to defaults' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();

    await act(async () => {
      pending.resolve({ data: autoSettings } as any);
    });

    expect(screen.getByRole('button', { name: 'Reset to defaults' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
  });
});
