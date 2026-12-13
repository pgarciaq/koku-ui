/* eslint-disable testing-library/no-unnecessary-act */
import { act, render, screen, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import React from 'react';

import asyncComponent, { CHUNK_LOAD_TIMEOUT_MS } from './asyncComponent';

const UnwrappedComponent = props => <div>{props.quote || 'Unwrapped'}</div>;

const renderWithIntl = (ui: React.ReactElement) =>
  render(
    <IntlProvider locale="en" messages={{}}>
      {ui}
    </IntlProvider>
  );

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

// #1212 (V21-LEG1-K5-02): the timeout lived in one shared field, so attempt 1's
// still-pending promise settling after the retry cleared attempt 2's timer. A
// retried hung chunk then spun forever — the #1148 symptom, reached through the
// retry button #1148 added.
describe('asyncComponent retry owns its timeout (#1212)', () => {
  const errorCard = 'This view failed to load';

  // A promise the test settles by hand, standing in for the chunk request.
  const deferred = <T,>() => {
    let resolve!: (value: T) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };

  const renderHungFirstAttempt = async (second: Promise<any>) => {
    const first = deferred<React.ComponentType<{}>>();
    const loader = jest.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second);
    const Wrapped = asyncComponent(loader);
    await act(async () => {
      renderWithIntl(<Wrapped />);
    });
    // Let attempt 1 time out so the retry button exists.
    await act(async () => {
      jest.advanceTimersByTime(CHUNK_LOAD_TIMEOUT_MS + 1);
    });
    expect(screen.getByText(errorCard)).not.toBeNull();
    await act(async () => {
      screen.getByRole('button', { name: 'Try again' }).click();
    });
    expect(loader).toHaveBeenCalledTimes(2);
    return { first, loader };
  };

  test("attempt 2's timeout survives attempt 1's late fulfilment", async () => {
    jest.useFakeTimers();
    try {
      const { first } = await renderHungFirstAttempt(new Promise(() => undefined));

      // Attempt 1 finally resolves — after the retry started.
      await act(async () => {
        first.resolve(UnwrappedComponent);
      });

      // Attempt 2 is still hanging: its guard must still be armed.
      await act(async () => {
        jest.advanceTimersByTime(CHUNK_LOAD_TIMEOUT_MS + 1);
      });
      expect(screen.getByText(errorCard)).not.toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  test("attempt 1's late rejection does not report attempt 2 as failed", async () => {
    jest.useFakeTimers();
    try {
      const { first } = await renderHungFirstAttempt(new Promise(() => undefined));

      await act(async () => {
        first.reject(new Error('Loading chunk 9702 failed'));
        first.promise.catch(() => undefined);
      });

      // The stale failure must not surface while attempt 2 is still loading.
      expect(screen.queryByText(errorCard)).toBeNull();
      expect(screen.getByRole('progressbar')).not.toBeNull();

      await act(async () => {
        jest.advanceTimersByTime(CHUNK_LOAD_TIMEOUT_MS + 1);
      });
      expect(screen.getByText(errorCard)).not.toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  test('a successful retry leaves no timer armed', async () => {
    jest.useFakeTimers();
    try {
      const { loader } = await renderHungFirstAttempt(Promise.resolve(UnwrappedComponent));

      expect(await screen.findByText('Unwrapped')).not.toBeNull();
      expect(loader).toHaveBeenCalledTimes(2);

      await act(async () => {
        jest.advanceTimersByTime(CHUNK_LOAD_TIMEOUT_MS * 2);
      });
      // Nothing fired: the retry cleared the guard it no longer needs.
      expect(screen.queryByText(errorCard)).toBeNull();
      expect(screen.getByText('Unwrapped')).not.toBeNull();
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

  test('unmount leaves no timer behind', async () => {
    jest.useFakeTimers();
    try {
      const loader = jest.fn(() => new Promise(() => undefined));
      const Wrapped = asyncComponent(loader);
      let view: ReturnType<typeof renderWithIntl>;
      await act(async () => {
        view = renderWithIntl(<Wrapped />);
      });
      expect(jest.getTimerCount()).toBe(1);

      await act(async () => {
        view.unmount();
      });
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });
});
