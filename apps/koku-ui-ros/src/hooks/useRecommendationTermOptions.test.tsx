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
});
