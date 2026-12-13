import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { fetchRecommendationTermSettings, resetRecommendationTermSettings, updateRecommendationTermSettings } from 'api/ros/termSettings';
import React from 'react';
import { IntlProvider } from 'react-intl';

import { DecaySettings } from './decaySettings';

jest.mock('api/ros/termSettings');

const mockFetch = fetchRecommendationTermSettings as jest.MockedFunction<typeof fetchRecommendationTermSettings>;
const mockUpdate = updateRecommendationTermSettings as jest.MockedFunction<typeof updateRecommendationTermSettings>;
const mockResetApi = resetRecommendationTermSettings as jest.MockedFunction<typeof resetRecommendationTermSettings>;

const mockTermSettingsResponse = {
  data: {
    recommendation_type: 'container',
    settings_locked: false,
    terms: [
      { name: 'short', window_days: 1, min_data_days: 1, decay_halflife_hours: 0, locked: false, is_default: true },
      { name: 'medium', window_days: 7, min_data_days: 3, decay_halflife_hours: 168, locked: false, is_default: true },
      { name: 'long', window_days: 15, min_data_days: 7, decay_halflife_hours: 360, locked: false, is_default: true },
    ],
  },
};

const wrapper = ({ children }) => <IntlProvider locale="en">{children}</IntlProvider>;

describe('DecaySettings', () => {
  beforeEach(() => {
    mockFetch.mockResolvedValue(mockTermSettingsResponse as any);
    mockUpdate.mockResolvedValue(mockTermSettingsResponse as any);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('renders the page title', async () => {
    render(<DecaySettings />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Term & decay settings')).toBeTruthy();
    });
  });

  it('renders plugin tabs', async () => {
    render(<DecaySettings />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Container')).toBeTruthy();
      expect(screen.getByText('Namespace')).toBeTruthy();
      expect(screen.getByText('Node')).toBeTruthy();
      expect(screen.getByText('GPU')).toBeTruthy();
      expect(screen.getByText('PVC')).toBeTruthy();
      expect(screen.getByText('VM')).toBeTruthy();
    });
  });

  it('renders term cards after loading', async () => {
    render(<DecaySettings />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Short')).toBeTruthy();
      expect(screen.getByText('Medium')).toBeTruthy();
      expect(screen.getByText('Long')).toBeTruthy();
    });
  });

  it('fetches settings on mount', async () => {
    render(<DecaySettings />, { wrapper });
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('container');
    });
  });

  it('renders locked indicators when settings_locked is true', async () => {
    mockFetch.mockResolvedValue({
      data: {
        ...mockTermSettingsResponse.data,
        settings_locked: true,
      },
    } as any);

    render(<DecaySettings />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Short')).toBeTruthy();
    });
  });

  it('displays save and reset buttons', async () => {
    render(<DecaySettings />, { wrapper });
    await waitFor(() => {
      expect(screen.getByText('Save')).toBeTruthy();
      expect(screen.getByText('Reset to defaults')).toBeTruthy();
    });
  });
});

describe('DecaySettings save payload (#1038, #1040)', () => {
  // Stored min_data_days (5) deliberately differs from the derivation for a
  // 7-day window (3) so a payload that omits the field cannot look correct.
  const saveFixture = {
    data: {
      recommendation_type: 'container',
      settings_locked: false,
      terms: [
        { name: 'short', window_days: 7, min_data_days: 5, decay_halflife_hours: 24, locked: false, is_default: false },
        {
          name: 'medium',
          window_days: 15,
          min_data_days: 7,
          decay_halflife_hours: 168,
          locked: true,
          is_default: false,
        },
        { name: 'long', window_days: 30, min_data_days: 15, decay_halflife_hours: 360, locked: false, is_default: false },
      ],
    },
  };

  const getNumberInput = (id: string) => document.querySelector(`#${id} input`) as HTMLInputElement;

  beforeEach(() => {
    mockFetch.mockResolvedValue(saveFixture as any);
    mockUpdate.mockResolvedValue(saveFixture as any);
  });

  it('sends only unlocked terms, with the stored min_data_days', async () => {
    render(<DecaySettings />, { wrapper });

    await waitFor(() => {
      expect(getNumberInput('window-short')).toBeTruthy();
    });
    fireEvent.change(getNumberInput('window-short'), { target: { value: '9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(mockUpdate).toHaveBeenCalledTimes(1);
    });

    const [, updates] = mockUpdate.mock.calls[0];
    expect(updates.map(update => update.name)).toEqual(['short', 'long']);
    expect(updates.find(update => update.name === 'medium')).toBeUndefined();
    expect(updates.find(update => update.name === 'short')).toEqual({
      name: 'short',
      window_days: 9,
      decay_halflife_hours: 24,
      min_data_days: 5,
    });
  });

  it('shows the stored min_data_days and marks it as not derived', async () => {
    render(<DecaySettings />, { wrapper });

    await waitFor(() => {
      expect(getNumberInput('mindata-short').value).toBe('5');
    });
    expect(screen.getAllByText('Saved as shown')).toHaveLength(1);
    // medium 7/15 and long 15/30 are exactly the derived half-window
    expect(screen.getAllByText('Auto-derived from window')).toHaveLength(2);
  });

  it('labels the derived half-window value as derived', async () => {
    mockFetch.mockResolvedValue({
      data: {
        ...saveFixture.data,
        terms: [
          { name: 'short', window_days: 7, min_data_days: 3, decay_halflife_hours: 24, locked: false, is_default: true },
        ],
      },
    } as any);

    render(<DecaySettings />, { wrapper });

    await waitFor(() => {
      expect(screen.getAllByText('Auto-derived from window').length).toBeGreaterThan(0);
    });
    expect(getNumberInput('mindata-short').value).toBe('3');
  });
});

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });
  return { promise, resolve };
};

const termsFor = (windowDays: number[]) => ({
  data: {
    recommendation_type: 'container',
    settings_locked: false,
    terms: ['short', 'medium', 'long'].map((name, i) => ({
      name,
      window_days: windowDays[i],
      min_data_days: 1,
      decay_halflife_hours: 0,
      locked: false,
      is_default: true,
    })),
  },
});

describe('DecaySettings request ordering (#1062)', () => {
  const getNumberInput = (id: string) => document.querySelector(`#${id} input`) as HTMLInputElement;

  // #1062: switching plugin tabs while the previous tab was still loading let
  // that response land last, so the new tab's form was filled with the old
  // plugin's terms.
  it('keeps the selected tab when the previous tab’s response resolves last', async () => {
    const containerFetch = deferred<any>();
    const nodeFetch = deferred<any>();
    mockFetch.mockReturnValueOnce(containerFetch.promise);
    mockFetch.mockReturnValueOnce(nodeFetch.promise);

    render(<DecaySettings />, { wrapper });

    fireEvent.click(screen.getByRole('tab', { name: 'Node' }));
    await waitFor(() => expect(mockFetch).toHaveBeenCalledWith('node'));

    await act(async () => {
      nodeFetch.resolve(termsFor([3, 10, 30]) as any);
    });
    await waitFor(() => expect(getNumberInput('window-short').value).toBe('3'));

    // The container response lands after the user has moved to Node.
    await act(async () => {
      containerFetch.resolve(termsFor([1, 7, 15]) as any);
    });

    expect(getNumberInput('window-short').value).toBe('3');
  });
});

// #1204 (V21-LEG5-UI-B-03): the #1062 guard keys on request recency, not tab
// identity. A save or reset that resolves after a tab switch starts a reload
// for the tab the user left — "newest" by recency — and its write lands under
// whichever tab is on screen.
describe('DecaySettings writes follow the tab the user is on (#1204)', () => {
  const getNumberInput = (id: string) => document.querySelector(`#${id} input`) as HTMLInputElement;

  it('keeps the Node form when a Container save resolves after the tab switch', async () => {
    const mountFetch = deferred<any>();
    const nodeFetch = deferred<any>();
    const putFetch = deferred<any>();
    mockFetch.mockReturnValueOnce(mountFetch.promise).mockReturnValueOnce(nodeFetch.promise);
    mockUpdate.mockReturnValueOnce(putFetch.promise);

    render(<DecaySettings />, { wrapper });

    // Mount loads the Container tab; an edit enables Save.
    await act(async () => {
      mountFetch.resolve(termsFor([1, 7, 15]) as any);
    });
    await waitFor(() => expect(getNumberInput('window-short')).toBeTruthy());
    fireEvent.change(getNumberInput('window-short'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    expect(mockUpdate.mock.calls[0][0]).toBe('container');

    // The PUT is in flight: the user switches to Node.
    fireEvent.click(screen.getByRole('tab', { name: 'Node' }));
    await waitFor(() => expect(mockFetch).toHaveBeenNthCalledWith(2, 'node'));
    await act(async () => {
      nodeFetch.resolve(termsFor([3, 10, 30]) as any);
    });
    await waitFor(() => expect(getNumberInput('window-short').value).toBe('3'));

    // The Container PUT resolves late. The reload it triggers is for a tab the
    // user left: it must not run, and the Node values must survive.
    await act(async () => {
      putFetch.resolve(termsFor([1, 7, 15]) as any);
    });

    expect(getNumberInput('window-short').value).toBe('3');
    // No 'container' reload was started after the switch.
    expect(mockFetch).toHaveBeenCalledTimes(2);
    // The success banner belongs to the view the user is no longer on.
    expect(screen.queryByText('Term settings saved. Changes apply on the next recommendation cycle.')).toBeNull();
  });

  it('keeps the Node form when a Container reset resolves after the tab switch', async () => {
    const mountFetch = deferred<any>();
    const nodeFetch = deferred<any>();
    const resetFetch = deferred<any>();
    mockFetch.mockReturnValueOnce(mountFetch.promise).mockReturnValueOnce(nodeFetch.promise);
    mockResetApi.mockReturnValueOnce(resetFetch.promise);

    render(<DecaySettings />, { wrapper });

    await act(async () => {
      mountFetch.resolve(termsFor([1, 7, 15]) as any);
    });
    await waitFor(() => expect(getNumberInput('window-short')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'Reset to defaults' }));
    await waitFor(() => expect(mockResetApi).toHaveBeenCalledTimes(1));
    expect(mockResetApi.mock.calls[0][0]).toBe('container');

    // The reset is in flight: the user switches to Node.
    fireEvent.click(screen.getByRole('tab', { name: 'Node' }));
    await waitFor(() => expect(mockFetch).toHaveBeenNthCalledWith(2, 'node'));
    await act(async () => {
      nodeFetch.resolve(termsFor([3, 10, 30]) as any);
    });
    await waitFor(() => expect(getNumberInput('window-short').value).toBe('3'));

    // The Container reset resolves late; its reload must not run for the tab
    // the user left.
    await act(async () => {
      resetFetch.resolve(termsFor([1, 7, 15]) as any);
    });

    expect(getNumberInput('window-short').value).toBe('3');
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Term settings reset to defaults.')).toBeNull();
  });

  it('still reloads and reports success when the save resolves on the same tab', async () => {
    mockFetch.mockResolvedValueOnce(termsFor([1, 7, 15]) as any).mockResolvedValueOnce(termsFor([4, 8, 16]) as any);
    mockUpdate.mockResolvedValue({ data: {} } as any);

    render(<DecaySettings />, { wrapper });

    await waitFor(() => expect(getNumberInput('window-short')).toBeTruthy());
    fireEvent.change(getNumberInput('window-short'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    // Same-tab saves reload and refresh the values. #1205 moved the banner past
    // the reload that clears it, so the success message is now observable here
    // (before that fix this assertion could not pass: loadSettings'
    // setAlert(null) wiped it before a paint).
    await waitFor(() => expect(mockFetch).toHaveBeenNthCalledWith(2, 'container'));
    await waitFor(() => expect(getNumberInput('window-short').value).toBe('4'));
    expect(screen.getByText('Term settings saved. Changes apply on the next recommendation cycle.')).toBeTruthy();
  });
});

// #1205 (V21-LEG1-K4-04): the reload that follows a save had no outcome. When
// it failed it cleared terms/formState silently and the save's banner had
// already been wiped, so a committed write looked like a save that erased the
// page. The reload now reports, keeps the values, and the caller names which
// half succeeded.
describe('DecaySettings reports a write and a failed reload separately (#1205)', () => {
  const getNumberInput = (id: string) => document.querySelector(`#${id} input`) as HTMLInputElement;
  const reloadError = 'Unable to reload the term settings. The values shown may be out of date.';
  const savedButNotReread = 'Saved, but the updated settings could not be re-read. Reload the page to confirm.';

  it('keeps the terms on screen and names the reload when a save succeeds and the reload fails', async () => {
    mockFetch.mockResolvedValueOnce(termsFor([1, 7, 15]) as any).mockRejectedValueOnce(new Error('offline'));
    mockUpdate.mockResolvedValue({ data: {} } as any);

    render(<DecaySettings />, { wrapper });

    await waitFor(() => expect(getNumberInput('window-short')).toBeTruthy());
    fireEvent.change(getNumberInput('window-short'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.getByText(savedButNotReread)).toBeTruthy());
    // The form keeps what the user saved instead of collapsing to an empty page.
    expect(getNumberInput('window-short').value).toBe('4');
    expect(screen.getByText('Medium')).toBeTruthy();
    // The write landed: it must not be reported as a save failure.
    expect(screen.queryByText('Failed to save term settings.')).toBeNull();
  });

  it('keeps the terms on screen when a reset succeeds and the reload fails', async () => {
    mockFetch.mockResolvedValueOnce(termsFor([1, 7, 15]) as any).mockRejectedValueOnce(new Error('offline'));
    mockResetApi.mockResolvedValue({ data: {} } as any);

    render(<DecaySettings />, { wrapper });

    await waitFor(() => expect(getNumberInput('window-short')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Reset to defaults' }));

    await waitFor(() => expect(screen.getByText(savedButNotReread)).toBeTruthy());
    expect(screen.queryByText('Failed to reset term settings.')).toBeNull();
    expect(screen.getByText('Medium')).toBeTruthy();
  });

  it('shows a load error when the first load fails', async () => {
    mockFetch.mockRejectedValueOnce(new Error('offline'));

    render(<DecaySettings />, { wrapper });

    await waitFor(() => expect(screen.getByText(reloadError)).toBeTruthy());
  });
});
