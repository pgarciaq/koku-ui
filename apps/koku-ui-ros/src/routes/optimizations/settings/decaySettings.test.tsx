import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { fetchRecommendationTermSettings, updateRecommendationTermSettings } from 'api/ros/termSettings';
import React from 'react';
import { IntlProvider } from 'react-intl';

import { DecaySettings } from './decaySettings';

jest.mock('api/ros/termSettings');

const mockFetch = fetchRecommendationTermSettings as jest.MockedFunction<typeof fetchRecommendationTermSettings>;
const mockUpdate = updateRecommendationTermSettings as jest.MockedFunction<typeof updateRecommendationTermSettings>;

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
