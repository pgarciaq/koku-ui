import {
  Bullseye,
  Button,
  EmptyState,
  EmptyStateActions,
  EmptyStateBody,
  EmptyStateFooter,
  Spinner,
} from '@patternfly/react-core';
import messages from 'locales/messages';
import React from 'react';
import { IntlContext } from 'react-intl';

// A chunk request that never settles — net::ERR_ABORTED on a first load, a
// dropped connection, a pod replaced mid-rollout — used to leave this wrapper
// rendering null forever: no spinner, no card, no timeout (#1148).
export const CHUNK_LOAD_TIMEOUT_MS = 15_000;

interface State {
  isLoading: boolean;
  error: Error | null;
}

const toError = (reason: unknown): Error => (reason instanceof Error ? reason : new Error(String(reason)));

interface ChunkErrorCardProps {
  onRetry: () => void;
}

const ChunkErrorCard: React.FC<ChunkErrorCardProps> = ({ onRetry }) => {
  // Mounted by hosts that do not always provide an IntlProvider (the on-prem
  // shell, and tests that mock the page wrapper), so a missing provider falls
  // back to the English default rather than throwing a second failure.
  const intl = React.useContext(IntlContext);
  const t = (message: { id: string; defaultMessage?: string }) =>
    intl ? intl.formatMessage(message) : (message.defaultMessage ?? '');

  return (
    <EmptyState titleText={t(messages.chunkErrorTitle)} headingLevel="h2">
      <EmptyStateBody>{t(messages.chunkErrorDesc)}</EmptyStateBody>
      <EmptyStateFooter>
        <EmptyStateActions>
          <Button variant="primary" onClick={onRetry}>
            {t(messages.chunkErrorRetry)}
          </Button>
          <Button variant="link" onClick={() => window.location.reload()}>
            {t(messages.chunkErrorReload)}
          </Button>
        </EmptyStateActions>
      </EmptyStateFooter>
    </EmptyState>
  );
};

function asyncComponent<Props>(
  loader: () => Promise<React.ComponentType<Props> | { default: React.ComponentType<Props> }>
) {
  let LoadedComponent: React.ComponentType<Props> = null;

  class Async extends React.Component<Props, State> {
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore
    private _isMounted = false;
    private _timeout: ReturnType<typeof setTimeout> | null = null;

    public state: State = {
      isLoading: !LoadedComponent,
      error: null,
    };

    public componentDidMount() {
      this._isMounted = true;

      if (!this.state.isLoading) {
        return;
      }

      this.load();
    }

    public componentWillUnmount() {
      this._isMounted = false;
      this.clearTimeout();
    }

    private clearTimeout() {
      if (this._timeout !== null) {
        clearTimeout(this._timeout);
        this._timeout = null;
      }
    }

    private load() {
      this.clearTimeout();
      this._timeout = setTimeout(() => {
        this._timeout = null;
        if (!this._isMounted) {
          return;
        }
        const error = new Error(`chunk load timed out after ${CHUNK_LOAD_TIMEOUT_MS}ms`);
        // eslint-disable-next-line no-console -- the card is generic; keep the cause for debugging
        console.error('Lazy chunk timed out:', error);
        this.setState({ isLoading: false, error });
      }, CHUNK_LOAD_TIMEOUT_MS);

      loader()
        .then(Comp => {
          this.clearTimeout();
          LoadedComponent = (Comp as any).default ? (Comp as any).default : Comp;
          if (this._isMounted) {
            // A late resolution after the timeout still recovers the page.
            this.setState({ isLoading: false, error: null });
          }
        })
        .catch((reason: unknown) => {
          this.clearTimeout();
          const error = toError(reason);
          // eslint-disable-next-line no-console -- the card is generic; keep the cause for debugging
          console.error('Lazy chunk failed to load:', error);
          if (this._isMounted) {
            this.setState({ isLoading: false, error });
          }
        });
    }

    private retry = () => {
      if (!this._isMounted) {
        return;
      }
      this.setState({ isLoading: true, error: null }, () => this.load());
    };

    public render() {
      const { error, isLoading } = this.state;
      if (error) {
        return <ChunkErrorCard onRetry={this.retry} />;
      }
      if (isLoading || !LoadedComponent) {
        return (
          <Bullseye>
            <Spinner size="lg" />
          </Bullseye>
        );
      }
      return <LoadedComponent {...this.props} />;
    }
  }

  return Async;
}

export default asyncComponent;
