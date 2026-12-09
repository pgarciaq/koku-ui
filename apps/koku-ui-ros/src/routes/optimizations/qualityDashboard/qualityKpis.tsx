import { Card, CardBody, CardTitle, Flex, FlexItem, Title } from '@patternfly/react-core';
import type { QualitySummary } from 'api/ros/quality';
import messages from 'locales/messages';
import React from 'react';
import { useIntl } from 'react-intl';

import { formatRate } from './qualitySeries';

interface QualityKpisProps {
  summary: QualitySummary;
}

/**
 * KPI cards for the container quality dashboard.
 *
 * Every value comes from the server-side period aggregate (#1039). Before that,
 * these cards reduced the current page of at most 50 rows, so paging or
 * re-sorting rewrote them. A null rate means the population had nothing to
 * average and renders as an em dash instead of a fake 0.0%.
 */
const QualityKpis: React.FC<QualityKpisProps> = ({ summary }) => {
  const intl = useIntl();

  return (
    <Flex spaceItems={{ default: 'spaceItemsMd' }} style={{ marginBottom: 16 }}>
      <FlexItem flex={{ default: 'flex_1' }}>
        <Card isCompact>
          <CardTitle>{intl.formatMessage(messages.qualityKpiStability)}</CardTitle>
          <CardBody>
            <Title headingLevel="h2" size="2xl">
              {formatRate(summary.stability_pct)}
            </Title>
          </CardBody>
        </Card>
      </FlexItem>
      <FlexItem flex={{ default: 'flex_1' }}>
        <Card isCompact>
          <CardTitle>{intl.formatMessage(messages.qualityKpiAdoption)}</CardTitle>
          <CardBody>
            <Title headingLevel="h2" size="2xl">
              {formatRate(summary.adoption_pct)}
            </Title>
          </CardBody>
        </Card>
      </FlexItem>
      <FlexItem flex={{ default: 'flex_1' }}>
        <Card isCompact>
          <CardTitle>{intl.formatMessage(messages.qualityKpiOom)}</CardTitle>
          <CardBody>
            <Title headingLevel="h2" size="2xl">
              {summary.oom_events_total}
            </Title>
          </CardBody>
        </Card>
      </FlexItem>
    </Flex>
  );
};

export { QualityKpis };
