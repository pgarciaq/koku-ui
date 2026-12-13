import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { IntlProvider } from 'react-intl';

import { clearRecommendationTermSettingsCache } from 'hooks/useRecommendationTermOptions';

import { OptimizationsProjectionToolbar } from './optimizationsProjectionToolbar';

jest.mock('api/ros/termSettings', () => ({
  fetchRecommendationTermSettings: jest.fn(),
}));

jest.mock('routes/components/perspective/perspectiveSelect', () => ({
  PerspectiveSelect: ({ options }: any) => (
    <div>
      {options.map((option: any) => (
        <button key={option.value} type="button">
          {typeof option.label === 'string' ? option.label : option.label?.defaultMessage}
        </button>
      ))}
    </div>
  ),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { fetchRecommendationTermSettings } = require('api/ros/termSettings');
const mockFetch = fetchRecommendationTermSettings as jest.Mock;

const vmTerms = [
  { name: 'short_term', window_days: 7, min_data_days: 3 },
  { name: 'medium_term', window_days: 15, min_data_days: 7 },
  { name: 'long_term', window_days: 30, min_data_days: 15 },
];

const containerTerms = [
  { name: 'short', window_days: 1, min_data_days: 1 },
  { name: 'medium', window_days: 7, min_data_days: 3 },
  { name: 'long', window_days: 15, min_data_days: 7 },
];

function renderToolbar(recommendationType: 'vm' | 'container' | 'node') {
  return render(
    <IntlProvider locale="en">
      <OptimizationsProjectionToolbar recommendationType={recommendationType} />
    </IntlProvider>
  );
}

describe('OptimizationsProjectionToolbar term labels', () => {
  beforeEach(() => {
    clearRecommendationTermSettingsCache();
    mockFetch.mockReset();
  });

  // #1149: the dropdown always rendered the container family's 24h/7d/15d, so a
  // VM's 7/15/30 evidence windows were labelled one step short.
  //
  // Mutation: drop the recommendationType/settings path and return the fixed
  // CONTAINER_TERM_OPTIONS — the VM labels revert to 24h/7d/15d below.
  test('a VM family is labelled by its own window_days, not 24h/7d/15d', async () => {
    mockFetch.mockResolvedValue({ data: { recommendation_type: 'vm', terms: vmTerms } });

    renderToolbar('vm');

    await waitFor(() => expect(screen.getByRole('button', { name: 'Last 30 days' })).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Last 7 days (168h)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Last 15 days (360h)' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Last 24 hrs (24h)' })).not.toBeInTheDocument();
  });

  test('the container family keeps its exact 1 / 7 / 15 strings', async () => {
    mockFetch.mockResolvedValue({ data: { recommendation_type: 'container', terms: containerTerms } });

    renderToolbar('container');

    await waitFor(() => expect(screen.getByRole('button', { name: 'Last 24 hrs (24h)' })).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Last 7 days (168h)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Last 15 days (360h)' })).toBeInTheDocument();
  });

  test('an org override moves the label without a code change', async () => {
    mockFetch.mockResolvedValue({
      data: {
        recommendation_type: 'node',
        terms: [
          { name: 'short', window_days: 3, min_data_days: 1 },
          { name: 'medium', window_days: 10, min_data_days: 3 },
          { name: 'long', window_days: 20, min_data_days: 7 },
        ],
      },
    });

    renderToolbar('node');

    await waitFor(() => expect(screen.getByRole('button', { name: 'Last 20 days' })).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Last 3 days' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Last 10 days' })).toBeInTheDocument();
  });

  // #1202 (V21-LEG1-K2-03, corrected scope): this test previously asserted
  // that the CONTAINER strings ("Last 24 hrs (24h)" / 1-7-15) stand in for the
  // VM family while its settings load — the same mislabel the issue reports on
  // the error path. The VM family now stands in with its OWN documented
  // windows (7/15/30, mirroring PVC's 7/30/90 behaviour) during loading and
  // errors alike, so the narrowed assertion is strictly stronger: the wrong
  // label can no longer appear in any phase.
  test('while the vm settings load the VM windows stand in, not the container 24h (#1202)', () => {
    mockFetch.mockReturnValue(new Promise(() => {}));

    renderToolbar('vm');

    expect(screen.getByRole('button', { name: 'Last 7 days (168h)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Last 15 days (360h)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Last 30 days' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Last 24 hrs (24h)' })).not.toBeInTheDocument();
  });
});
