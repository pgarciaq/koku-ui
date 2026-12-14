import { Button, EmptyState, EmptyStateActions, EmptyStateBody, EmptyStateFooter } from '@patternfly/react-core';
import messages from 'locales/messages';
import React from 'react';
import { useIntl } from 'react-intl';

interface ChunkErrorBoundaryProps {
  children: React.ReactNode;
}

interface ChunkErrorBoundaryState {
  error: Error | null;
}

// Shown when a `React.lazy` federated chunk rejects (#1063). The common cause is
// a redeploy while the page was open: the hashed chunk that was requested no
// longer exists. React caches the rejection on the lazy component, so the only
// recovery is a full reload.
const ChunkErrorFallback: React.FC = () => {
  const intl = useIntl();
  return (
    <EmptyState titleText={intl.formatMessage(messages.chunkErrorTitle)} headingLevel="h2">
      <EmptyStateBody>{intl.formatMessage(messages.chunkErrorDesc)}</EmptyStateBody>
      <EmptyStateFooter>
        <EmptyStateActions>
          <Button variant="primary" onClick={() => window.location.reload()}>
            {intl.formatMessage(messages.chunkErrorReload)}
          </Button>
        </EmptyStateActions>
      </EmptyStateFooter>
    </EmptyState>
  );
};

ChunkErrorFallback.displayName = 'ChunkErrorFallback';

class ChunkErrorBoundary extends React.Component<ChunkErrorBoundaryProps, ChunkErrorBoundaryState> {
  static displayName = 'ChunkErrorBoundary';

  static getDerivedStateFromError(error: Error): ChunkErrorBoundaryState {
    return { error };
  }

  state: ChunkErrorBoundaryState = { error: null };

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    // eslint-disable-next-line no-console -- keep the chunk URL visible for debugging
    console.error('Federated module failed to load:', error, errorInfo);
  }

  render() {
    if (this.state.error) {
      return <ChunkErrorFallback />;
    }
    return this.props.children;
  }
}

export { ChunkErrorBoundary };
