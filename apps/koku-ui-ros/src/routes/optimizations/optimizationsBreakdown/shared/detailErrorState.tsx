import { PageSection } from '@patternfly/react-core';
import type { AxiosError } from 'axios';
import messages from 'locales/messages';
import React from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { ErrorState } from 'routes/components/state/errorState';

import { styles } from '../optimizationsBreakdown.styles';

interface DetailErrorStateProps {
  breadcrumbLabel?: string;
  breadcrumbPath?: string;
  error?: AxiosError;
  linkState?: any;
}

/**
 * Failed-fetch view for an optimizations detail page (#1037).
 *
 * `rosReducer` marks a rejected fetch `complete` and leaves `byId` untouched, so
 * a detail page that only asks "am I still loading?" renders its content against
 * an undefined report — an empty shell (containers) or nothing at all (PVC).
 * Every detail page returns this before its content instead.
 *
 * The breadcrumb is rendered here rather than by the page's own header: those
 * headers read the report (title, metadata) and would render a shell of em
 * dashes for data that never arrived. One back link is all the error view needs.
 */
export const DetailErrorState: React.FC<DetailErrorStateProps> = ({
  breadcrumbLabel,
  breadcrumbPath,
  error,
  linkState,
}) => {
  const intl = useIntl();

  return (
    <>
      <PageSection style={styles.headerContainer}>
        <header>
          <Link to={breadcrumbPath ?? '#'} state={{ ...linkState }}>
            {breadcrumbLabel ?? intl.formatMessage(messages.breakdownBackToOptimizations)}
          </Link>{' '}
        </header>
      </PageSection>
      <PageSection>
        <ErrorState error={error} />
      </PageSection>
    </>
  );
};
