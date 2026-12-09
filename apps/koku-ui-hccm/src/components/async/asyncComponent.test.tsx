/* eslint-disable testing-library/no-unnecessary-act */
import { act, render, screen, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import React from 'react';

import asyncComponent, { CHUNK_LOAD_TIMEOUT_MS } from './asyncComponent';

const UnwrappedComponent = props => <div>{props.quote || 'Unwrapped'}</div>;

const renderWithIntl = (ui: React.ReactElement) =>
  render(<IntlProvider locale="en" messages={{}}>{ui}</IntlProvider>);

test('renders a spinner, not an empty page, while loading (#1148)', async () => {
  const loader = jest.fn(() => new Promise(() => undefined));
  const Wrapped = asyncComponent(loader);
  await act(async () => {
    renderWithIntl(<Wrapped />);
  });
  // A null render is the blank-page signature this issue is about.
  expect(screen.getByRole('progressbar')).not.toBeNull();
  expect(screen.queryByText(/unwrapped/i)).toBeNull();
});

test('a rejected chunk renders a failure card, not a blank page (#1148)', async () => {
  const loader = jest.fn(() => Promise.reject(new Error('Loading chunk 9702 failed')));
  const Wrapped = asyncComponent(loader);
  await act(async () => {
    renderWithIntl(<Wrapped />);
  });
  expect(await screen.findByText('This view failed to load')).not.toBeNull();
});

test('a hung chunk renders the failure card after the timeout (#1148)', async () => {
  jest.useFakeTimers();
  try {
    const loader = jest.fn(() => new Promise(() => undefined));
    const Wrapped = asyncComponent(loader);
    await act(async () => {
      renderWithIntl(<Wrapped />);
    });
    expect(screen.queryByText('This view failed to load')).toBeNull();

    await act(async () => {
      jest.advanceTimersByTime(CHUNK_LOAD_TIMEOUT_MS + 1);
    });
    expect(screen.getByText('This view failed to load')).not.toBeNull();
  } finally {
    jest.useRealTimers();
  }
});

test('retry reloads the chunk without a page reload (#1148)', async () => {
  const loader = jest
    .fn()
    .mockRejectedValueOnce(new Error('Loading chunk 9702 failed'))
    .mockResolvedValueOnce(UnwrappedComponent);
  const Wrapped = asyncComponent(loader);
  await act(async () => {
    renderWithIntl(<Wrapped />);
  });

  const retry = await screen.findByRole('button', { name: 'Try again' });
  await act(async () => {
    retry.click();
  });

  expect(await screen.findByText('Unwrapped')).not.toBeNull();
  expect(loader).toHaveBeenCalledTimes(2);
});

test('component is loaded on mount', async () => {
  const loader = jest.fn(() => Promise.resolve(UnwrappedComponent));
  const Wrapped = asyncComponent(loader);
  await act(async () => {
    renderWithIntl(<Wrapped />);
  });
  await waitFor(() => expect(loader).toHaveBeenCalled);
  expect(screen.getByText('Unwrapped')).not.toBeNull();
});

test('component with default export is used', async () => {
  const loader = jest.fn(() => Promise.resolve(UnwrappedComponent));
  const Wrapped = asyncComponent(loader);
  await act(async () => {
    renderWithIntl(<Wrapped />);
  });
  await waitFor(() => expect(loader).toHaveBeenCalled);
  expect(screen.getByText('Unwrapped')).not.toBeNull();
});

test('only loades the component once', async () => {
  const loader = jest.fn(() => Promise.resolve(UnwrappedComponent));
  const Wrapped = asyncComponent(loader);
  await act(async () => {
    const view = renderWithIntl(<Wrapped />);
    view.rerender(<Wrapped />);
  });
  await waitFor(() => expect(loader).toHaveBeenCalled);
  expect(loader).toHaveBeenCalledTimes(1);
});

test('spreads props to wrapped component', async () => {
  const loader = jest.fn(() => Promise.resolve(UnwrappedComponent));
  const Wrapped = asyncComponent(loader);
  const quote = 'The only winning move is not to play.';
  await act(async () => {
    renderWithIntl(<Wrapped quote={quote} />);
  });
  await waitFor(() => expect(loader).toHaveBeenCalled);
  expect(screen.getByText(quote)).not.toBeNull();
});
