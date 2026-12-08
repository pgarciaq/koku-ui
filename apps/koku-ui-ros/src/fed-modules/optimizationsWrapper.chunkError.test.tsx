import { render, screen } from '@testing-library/react';
import React from 'react';

import { OptimizationsWrapper } from './optimizationsWrapper';

// A chunk that fails to load after a redeploy (#1063). React.lazy rejects, and
// before the wrapper's error boundary the rejection unmounted the whole page.
// Every federated module renders through `OptimizationsWrapper`, so the case
// below covers the tables and the breakdowns alike.
const FailedChunk = (): React.ReactElement => {
  throw new Error('Loading chunk 199 failed.');
};

describe('OptimizationsWrapper chunk failure', () => {
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  it('shows an error card with a reload action instead of a blank page', async () => {
    render(
      <OptimizationsWrapper>
        <FailedChunk />
      </OptimizationsWrapper>
    );

    expect(await screen.findByText('This view failed to load')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument();
  });

  it('logs the chunk failure', async () => {
    render(
      <OptimizationsWrapper>
        <FailedChunk />
      </OptimizationsWrapper>
    );

    await screen.findByText('This view failed to load');
    expect(consoleError).toHaveBeenCalledWith(
      'Federated module failed to load:',
      expect.objectContaining({ message: 'Loading chunk 199 failed.' }),
      expect.anything()
    );
  });
});
