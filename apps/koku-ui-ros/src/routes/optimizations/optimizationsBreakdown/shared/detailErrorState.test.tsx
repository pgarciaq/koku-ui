import { render, screen } from '@testing-library/react';
import type { AxiosError } from 'axios';
import React from 'react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';

import { DetailErrorState } from './detailErrorState';

const makeError = (status: number) => ({ response: { status } }) as AxiosError;

const renderState = (error?: AxiosError) =>
  render(
    <IntlProvider locale="en">
      <MemoryRouter>
        <DetailErrorState
          breadcrumbLabel="Back to optimizations"
          breadcrumbPath="/optimizations/openshift"
          error={error}
        />
      </MemoryRouter>
    </IntlProvider>
  );

describe('DetailErrorState', () => {
  // #1037: a failed detail fetch used to render either an empty shell (container)
  // or nothing at all (PVC). Each case below is a status the pages can get.
  it('renders a 404 as a not-found state', () => {
    renderState(makeError(404));

    expect(screen.getByText('Recommendation not found')).toBeTruthy();
  });

  it('keeps the generic message for an unexpected 500', () => {
    renderState(makeError(500));

    expect(screen.getByText('Oops!')).toBeTruthy();
  });

  it('keeps the not-authorized message for a 403', () => {
    renderState(makeError(403));

    expect(screen.getByText("You don't have access to the Cost management application")).toBeTruthy();
  });

  it('renders a back link even though the page header never got a report', () => {
    renderState(makeError(404));

    const link = screen.getByRole('link', { name: 'Back to optimizations' });
    expect(link).toHaveAttribute('href', '/optimizations/openshift');
  });

  it('falls back to the generic state when the error has no response', () => {
    renderState({ message: 'Network Error' } as AxiosError);

    expect(screen.getByText('Oops!')).toBeTruthy();
  });
});
