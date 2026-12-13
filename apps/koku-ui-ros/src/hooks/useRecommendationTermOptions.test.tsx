import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { IntlProvider } from 'react-intl';

import catalog from '../../locales/data.json';

import {
  clearRecommendationTermSettingsCache,
  useRecommendationTermOptions,
} from './useRecommendationTermOptions';

jest.mock('api/ros/termSettings', () => ({
  fetchRecommendationTermSettings: jest.fn(),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { fetchRecommendationTermSettings } = require('api/ros/termSettings');
const mockFetch = fetchRecommendationTermSettings as jest.Mock;

const enMessages = (catalog as { en: Record<string, unknown> }).en;

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <IntlProvider locale="en" messages={enMessages}>
    {children}
  </IntlProvider>
);

const terms = [{ name: 'short', window_days: 7, min_data_days: 3 }];

function respondWith(value: unknown) {
  return Promise.resolve({ data: { recommendation_type: 'pvc', terms: value } });
}

describe('useRecommendationTermOptions', () => {
  beforeEach(() => {
    clearRecommendationTermSettingsCache();
    mockFetch.mockReset();
  });

  it('does not cache a failed fetch, so a later mount retries', async () => {
    mockFetch.mockImplementationOnce(() => Promise.reject(new Error('network down')));
    const first = renderHook(() => useRecommendationTermOptions('pvc'), { wrapper });

    await waitFor(() => expect(first.result.current.isError).toBe(true));
    // PVC keeps its documented defaults while the fetch is failing.
    expect(first.result.current.termOptions.map(option => option.value)).toEqual([
      'short_term',
      'medium_term',
      'long_term',
    ]);
    first.unmount();

    mockFetch.mockImplementationOnce(() => respondWith(terms));
    const second = renderHook(() => useRecommendationTermOptions('pvc'), { wrapper });

    await waitFor(() => expect(second.result.current.isError).toBe(false));
    await waitFor(() => expect(second.result.current.termSettings).toEqual(terms));
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('refetches only after the cache TTL expires', async () => {
    mockFetch.mockImplementation(() => respondWith(terms));

    const first = renderHook(() => useRecommendationTermOptions('pvc'), { wrapper });
    await waitFor(() => expect(first.result.current.isLoading).toBe(false));
    expect(mockFetch).toHaveBeenCalledTimes(1);
    first.unmount();

    const second = renderHook(() => useRecommendationTermOptions('pvc'), { wrapper });
    await waitFor(() => expect(second.result.current.isLoading).toBe(false));
    expect(mockFetch).toHaveBeenCalledTimes(1);
    second.unmount();

    act(() => {
      jest.advanceTimersByTime(6 * 60 * 1000);
    });

    const third = renderHook(() => useRecommendationTermOptions('pvc'), { wrapper });
    await waitFor(() => expect(third.result.current.isLoading).toBe(false));
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('retry() refetches after a failure', async () => {
    mockFetch.mockImplementationOnce(() => Promise.reject(new Error('network down')));
    const { result } = renderHook(() => useRecommendationTermOptions('pvc'), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));

    mockFetch.mockImplementationOnce(() => respondWith(terms));
    act(() => {
      result.current.retry();
    });

    await waitFor(() => expect(result.current.isError).toBe(false));
    await waitFor(() => expect(result.current.termSettings).toEqual(terms));
  });

  it('shares one request between simultaneous mounts', async () => {
    mockFetch.mockImplementation(() => respondWith(terms));

    const first = renderHook(() => useRecommendationTermOptions('pvc'), { wrapper });
    const second = renderHook(() => useRecommendationTermOptions('pvc'), { wrapper });

    await waitFor(() => expect(first.result.current.isLoading).toBe(false));
    await waitFor(() => expect(second.result.current.isLoading).toBe(false));
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  // #1202 (V21-LEG1-K2-01 residue, corrected scope): on a failed settings
  // fetch the hook's fallback was PVC-only, so the VM family reached the
  // toolbar's container fallback (1/7/15 windows = "Last 24 hours"). The VM
  // plugin's documented windows are the server's single source (ADR-0346,
  // librobne/vm/vm_terms.go DefaultVMTermWindows): short 7 / medium 15 /
  // long 30. Node and GPU return the container-family windows
  // (internal/engine/term_config.go DefaultTerms), so the container fallback
  // is correct for them and stays untouched.
  it('a failed vm settings fetch falls back to the VM windows, not the container 1/7/15 (#1202)', async () => {
    mockFetch.mockImplementationOnce(() => Promise.reject(new Error('network down')));
    const { result } = renderHook(() => useRecommendationTermOptions('vm'), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.termSettings.map(term => term.window_days)).toEqual([7, 15, 30]);
    // The dropdown labels must be window-derived, not the container 24h text.
    expect(result.current.termOptions.map(option => option.value)).toEqual(['short_term', 'medium_term', 'long_term']);
  });

  it('a failed node settings fetch keeps the container-family fallback the server defines', async () => {
    mockFetch.mockImplementationOnce(() => Promise.reject(new Error('network down')));
    const { result } = renderHook(() => useRecommendationTermOptions('node'), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));

    // The node plugin's DefaultTerms is the container-family table
    // (1/7/15) — the toolbar's CONTAINER_TERM_OPTIONS is the documented
    // fallback for it, supplied by the toolbar rather than the hook.
    expect(result.current.termSettings).toEqual([]);
  });
});
