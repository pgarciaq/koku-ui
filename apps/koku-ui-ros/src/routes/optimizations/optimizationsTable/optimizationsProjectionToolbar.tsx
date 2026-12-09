import { Button, Flex, FlexItem } from '@patternfly/react-core';
import { ROS_LIST_ENGINE, ROS_LIST_TERM } from 'api/ros/rosListParams';
import type { RecommendationTermSettingsType } from 'api/ros/termSettings';
import { useRecommendationTermOptions } from 'hooks/useRecommendationTermOptions';
import messages from 'locales/messages';
import React, { useMemo } from 'react';
import { useIntl } from 'react-intl';
import type { PerspectiveSelectOptionLabel } from 'routes/components/perspective/perspectiveSelect';
import { PerspectiveSelect } from 'routes/components/perspective/perspectiveSelect';
import { Interval, OptimizationType } from 'utils/commonTypes';

import { buildTermWindowOptions } from './recommendationTermLabels';

export interface OptimizationsProjectionTermOption {
  label: PerspectiveSelectOptionLabel;
  value: string;
}

/**
 * The container family's own window strings. They stay the fallback while the
 * family's settings are loading or unreadable; every loaded family labels its
 * options from `window_days` (#1149).
 */
const CONTAINER_TERM_OPTIONS: OptimizationsProjectionTermOption[] = [
  {
    label: messages.optimizationsShortTerm,
    value: Interval.short_term,
  },
  {
    label: messages.optimizationsMediumTerm,
    value: Interval.medium_term,
  },
  {
    label: messages.optimizationsLongTerm,
    value: Interval.long_term,
  },
];

interface OptimizationsProjectionToolbarOwnProps {
  engine?: string;
  isDisabled?: boolean;
  onEngineSelect?: (value: string) => void;
  onTermSelect?: (value: string) => void;
  /**
   * Term family whose `window_days` label the dropdown. Without it the labels
   * are the container family's fixed 1 / 7 / 15 — correct for containers, wrong
   * for a VM (7 / 15 / 30) or any org override.
   */
  recommendationType?: RecommendationTermSettingsType;
  /** Lists with no engine choice (PVC, GPU) set false; the term family still comes from `recommendationType`. */
  showEngine?: boolean;
  term?: string;
  /** Override term dropdown options outright, bypassing the family's settings. */
  termOptions?: OptimizationsProjectionTermOption[];
}

type OptimizationsProjectionToolbarProps = OptimizationsProjectionToolbarOwnProps;

const OptimizationsProjectionToolbar: React.FC<OptimizationsProjectionToolbarProps> = ({
  engine,
  isDisabled,
  onEngineSelect,
  onTermSelect,
  recommendationType = 'container',
  showEngine = true,
  term,
  termOptions: termOptionsProp,
}) => {
  const intl = useIntl();
  const { isError, retry, termSettings } = useRecommendationTermOptions(recommendationType);

  const termOptions = useMemo(() => {
    if (termOptionsProp) {
      return termOptionsProp;
    }
    const fromSettings = buildTermWindowOptions(intl, termSettings);
    return fromSettings.length > 0 ? fromSettings : CONTAINER_TERM_OPTIONS;
  }, [intl, termOptionsProp, termSettings]);

  const engineOptions = [
    {
      label: messages.cost,
      value: OptimizationType.cost,
    },
    {
      label: messages.performance,
      value: OptimizationType.performance,
    },
  ];

  const termSelectDisabled = isDisabled || (!termOptionsProp && termOptions.length === 0);

  return (
    <Flex alignItems={{ default: 'alignItemsCenter' }} gap={{ default: 'gapMd' }}>
      <FlexItem>
        <PerspectiveSelect
          currentItem={term || ROS_LIST_TERM}
          isDisabled={termSelectDisabled}
          onSelect={onTermSelect}
          options={termOptions}
          title={messages.optimizationsType}
        />
      </FlexItem>
      {!termOptionsProp && isError && (
        <FlexItem>
          <Button variant="link" isInline onClick={retry}>
            {intl.formatMessage(messages.termOptionsRetry)}
          </Button>
        </FlexItem>
      )}
      {showEngine && (
        <FlexItem>
          <PerspectiveSelect
            currentItem={engine || ROS_LIST_ENGINE}
            isDisabled={isDisabled}
            onSelect={onEngineSelect}
            options={engineOptions}
            title={messages.optimizeFor}
          />
        </FlexItem>
      )}
    </Flex>
  );
};

export { OptimizationsProjectionToolbar };
