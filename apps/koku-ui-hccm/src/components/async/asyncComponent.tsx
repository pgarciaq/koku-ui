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
    // #1212: the timeout belongs to one attempt. The retry installs a new one,
    // and an attempt may only clear the timer it installed — a shared field let
    // attempt 1's late settlement cancel attempt 2's guard.
    private _timer: ReturnType<typeof setTimeout> | null = null;
    private _attempt = 0;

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
      this.clearTimer();
    }

    private clearTimer() {
      if (this._timer !== null) {
        clearTimeout(this._timer);
        this._timer = null;
      }
    }

    private load() {
      this.clearTimer();
      const attempt = ++this._attempt;
      const isCurrent = () => attempt === this._attempt;

      const timer = setTimeout(() => {
        if (!isCurrent()) {
          return;
        }
        this._timer = null;
        if (!this._isMounted) {
          return;
        }
        const error = new Error(`chunk load timed out after ${CHUNK_LOAD_TIMEOUT_MS}ms`);
        // eslint-disable-next-line no-console -- the card is generic; keep the cause for debugging
        console.error('Lazy chunk timed out:', error);
        this.setState({ isLoading: false, error });
      }, CHUNK_LOAD_TIMEOUT_MS);
      this._timer = timer;

      // #1212: only the attempt holding the live timer may clear it. Attempt 1's
      // pending promise is still open when the retry starts; its late settlement
      // used to cancel attempt 2's 15s guard and null the field, so a retried
      // hung chunk spun forever — the very symptom the timeout prevents.
      const settle = () => {
        if (this._timer === timer) {
          this.clearTimer();
        }
      };

      loader()
        .then(Comp => {
          settle();
          LoadedComponent = (Comp as any).default ? (Comp as any).default : Comp;
          // A superseded attempt may fill the cache, but its state write belongs
          // to the attempt the user is actually waiting on.
          if (!isCurrent() || !this._isMounted) {
            return;
          }
          // A late resolution after the timeout still recovers the page.
          this.setState({ isLoading: false, error: null });
        })
        .catch((reason: unknown) => {
          settle();
          if (!isCurrent()) {
            return;
          }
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
