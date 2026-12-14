import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { HistoryRow } from 'api/ros/recommendationHistory';
import { fetchRecommendationHistory } from 'api/ros/recommendationHistory';
import React from 'react';
import { IntlProvider } from 'react-intl';

import HistoryExplorer from './historyExplorer';

jest.mock('api', () => ({
  axiosInstance: { get: jest.fn() },
}));

jest.mock('api/ros/recommendationHistory', () => ({
  fetchRecommendationHistory: jest.fn(),
}));

const mockFetch = fetchRecommendationHistory as jest.MockedFunction<typeof fetchRecommendationHistory>;

const wrapper = ({ children }) => <IntlProvider locale="en">{children}</IntlProvider>;

const row = (containerName: string): HistoryRow => ({
  recorded_at: '2026-06-01T12:00:00Z',
  cluster_uuid: 'cluster-a',
  cluster_alias: 'cluster-a',
  namespace: 'ns-a',
  workload: 'wl-a',
  container_name: containerName,
  term: 'short_term',
  engine: 'cost',
  rec_cpu_request_millicores: 250,
  rec_cpu_limit_millicores: 500,
  rec_memory_request_kib: 1024,
  rec_memory_limit_kib: 2048,
  notification_codes: null,
  confidence_level: 0.9,
  estimated_monthly_savings: { value: '12.50', units: 'USD' },
});

const page = (containerName: string): { data: { data: HistoryRow[]; meta: any } } => ({
  data: { data: [row(containerName)], meta: { count: 60, limit: 20, offset: 0 } },
});

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });
  return { promise, resolve };
};

describe('HistoryExplorer request ordering (#1062)', () => {
  // #1062: paging, sorting and filtering each start a new fetch from the same
  // effect, and the response that arrived last won — so a slow earlier page
  // replaced the page the user had already moved to.
  it('keeps the newer page when the superseded page resolves last', async () => {
    const firstPage = deferred<any>();
    const pageTwo = deferred<any>();
    const pageThree = deferred<any>();
    mockFetch.mockReturnValueOnce(firstPage.promise).mockReturnValueOnce(pageTwo.promise).mockReturnValueOnce(
      pageThree.promise
    );

    render(<HistoryExplorer />, { wrapper });

    await act(async () => {
      firstPage.resolve(page('ctr-p1'));
    });
    expect(await screen.findByText('ctr-p1')).toBeInTheDocument();

    fireEvent.click(screen.getAllByLabelText('Go to next page')[0]);
    await waitFor(() =>
      expect(mockFetch).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 20 }))
    );

    fireEvent.click(screen.getAllByLabelText('Go to next page')[0]);
    await waitFor(() =>
      expect(mockFetch).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 40 }))
    );

    await act(async () => {
      pageThree.resolve(page('ctr-p3'));
    });
    expect(await screen.findByText('ctr-p3')).toBeInTheDocument();

    // Page two lands after the user is already on page three.
    await act(async () => {
      pageTwo.resolve(page('ctr-p2'));
    });

    expect(screen.queryByText('ctr-p3')?.textContent ?? 'the stale page-two rows overwrote the page-three table').toBe(
      'ctr-p3'
    );
  });
});
