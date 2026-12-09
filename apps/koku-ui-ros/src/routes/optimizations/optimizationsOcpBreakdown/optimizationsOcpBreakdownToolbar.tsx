import { Flex, FlexItem } from '@patternfly/react-core';
import type { Query } from 'api/queries/query';
import { useRecommendationTermOptions } from 'hooks/useRecommendationTermOptions';
import messages from 'locales/messages';
import React, { useMemo } from 'react';
import { useIntl } from 'react-intl';
import { PerspectiveSelect } from 'routes/components/perspective/perspectiveSelect';
import {
  buildTermWindowOptions,
  CONTAINER_TERM_OPTIONS,
} from 'routes/optimizations/optimizationsTable/recommendationTermLabels';
import type { Interval } from 'utils/commonTypes';
import { OptimizationType } from 'utils/commonTypes';

interface optimizationsOcpBreakdownToolbarOwnProps {
  currentInterval?: Interval;
  onIntervalSelect?: (value: Interval) => void;
  onOptimizationTypeSelect?: (value: OptimizationType) => void;
  query?: Query;
  optimizationType?: OptimizationType;
}

type optimizationsOcpBreakdownToolbarProps = optimizationsOcpBreakdownToolbarOwnProps;

const OptimizationsOcpBreakdownToolbar: React.FC<optimizationsOcpBreakdownToolbarProps> = ({
  currentInterval,
  onIntervalSelect,
  onOptimizationTypeSelect,
  optimizationType,
}) => {
  const intl = useIntl();
  // This breakdown lists the container family's optimizations, so its term
  // labels come from the same settings the container list toolbar reads — one
  // label per term, even after an org override (#1153).
  const { termSettings } = useRecommendationTermOptions('container');

  const getOptimizationTypeOptions = () => {
    return [
      {
        label: messages.performance,
        value: OptimizationType.performance,
      },
      {
        label: messages.cost,
        value: OptimizationType.cost,
      },
    ];
  };

  const intervalOptions = useMemo(() => {
    const fromSettings = buildTermWindowOptions(intl, termSettings);
    return fromSettings.length > 0 ? fromSettings : CONTAINER_TERM_OPTIONS;
  }, [intl, termSettings]);

  const optimizationTypeOptions = getOptimizationTypeOptions();

  return (
    <Flex>
      <FlexItem>
        <PerspectiveSelect
          currentItem={optimizationType || optimizationTypeOptions[0].value}
          onSelect={onOptimizationTypeSelect}
          options={optimizationTypeOptions}
          title={messages.optimizeFor}
        />
      </FlexItem>
      <FlexItem>
        <PerspectiveSelect
          currentItem={currentInterval || intervalOptions[0].value}
          onSelect={onIntervalSelect}
          options={intervalOptions}
          title={messages.optimizationsType}
        />
      </FlexItem>
    </Flex>
  );
};

export { OptimizationsOcpBreakdownToolbar };
