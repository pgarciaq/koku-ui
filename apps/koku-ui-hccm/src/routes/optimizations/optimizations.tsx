import type { MenuToggleElement } from '@patternfly/react-core';
import {
  Dropdown,
  DropdownItem,
  DropdownList,
  MenuToggle,
  PageSection,
  Tab,
  Tabs,
  TabTitleText,
} from '@patternfly/react-core';
import { CogIcon } from '@patternfly/react-icons';
import AsyncComponent from '@redhat-cloud-services/frontend-components/AsyncComponent';
import { useIsEfficiencyToggleEnabled, useIsQualityDashboardToggleEnabled } from 'components/featureToggle';
import messages from 'locales/messages';
import React from 'react';
import { useIntl } from 'react-intl';
import { useNavigate } from 'react-router-dom';
import { routePaths } from 'routePaths';
import type { ChromeComponentProps } from 'utils/chrome';
import { withChrome } from 'utils/chrome';
import { formatPath } from 'utils/paths';

import { ContainerDetails } from './containerDetails';
import { Efficiency } from './efficiency';
import { FleetSummaryDetails } from './fleetSummaryDetails';
import { GpuDetails } from './gpuDetails';
import { HcpDetails } from './hcpDetails';
import { HistoryDetails } from './historyDetails';
import { NamespaceDetails } from './namespaceDetails';
import { NodeDetails } from './nodeDetails';
import { styles } from './optimizations.styles';
import { QualityDetails } from './qualityDetails';
import { QuotaDetails } from './quotaDetails';
import { StorageDetails } from './storageDetails';
import { useOptimizationsTabUrl } from './useOptimizationsTabUrl';
import { VmDetails } from './vmDetails';

interface OptimizationsOwnProps extends ChromeComponentProps {
  // TBD...
}

type OptimizationsProps = OptimizationsOwnProps;

const QUALITY_TAB_KEY = 10;

const Optimizations: React.FC<OptimizationsProps> = () => {
  const intl = useIntl();
  const navigate = useNavigate();
  const isEfficiencyToggleEnabled = useIsEfficiencyToggleEnabled();
  const isQualityDashboardEnabled = useIsQualityDashboardToggleEnabled();
  const { activeTabKey, setActiveTab } = useOptimizationsTabUrl();
  // #1063: the Quality tab was always listed even when its flag (which gates
  // the data) was off. A deep link to a hidden tab falls back to the fleet
  // summary instead of rendering an empty section.
  const effectiveTabKey = activeTabKey === QUALITY_TAB_KEY && !isQualityDashboardEnabled ? 0 : activeTabKey;
  const [isSettingsOpen, setIsSettingsOpen] = React.useState(false);

  const handleSettingsSelect = (_event: React.MouseEvent | undefined, value: string | number | undefined) => {
    setIsSettingsOpen(false);
    if (typeof value === 'string') {
      navigate(formatPath(value));
    }
  };

  const handleTabClick = (_event, tabIndex: number) => {
    setActiveTab(tabIndex);
  };

  return (
    <>
      <PageSection style={styles.headerContainer}>
        <header>
          <div
            style={{
              ...styles.headerContent,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
            }}
          >
            <AsyncComponent scope="costManagementRos" module="./OptimizationsDetailsTitle" />
            <Dropdown
              isOpen={isSettingsOpen}
              onOpenChange={(isOpen: boolean) => setIsSettingsOpen(isOpen)}
              onSelect={handleSettingsSelect}
              popperProps={{ position: 'right' }}
              toggle={(toggleRef: React.Ref<MenuToggleElement>) => (
                <MenuToggle
                  ref={toggleRef}
                  variant="plain"
                  onClick={() => setIsSettingsOpen(!isSettingsOpen)}
                  isExpanded={isSettingsOpen}
                  aria-label={intl.formatMessage(messages.optimizationsSettings)}
                >
                  <CogIcon />
                </MenuToggle>
              )}
            >
              <DropdownList>
                <DropdownItem value={routePaths.optimizationsDecaySettings.path}>
                  {intl.formatMessage(messages.optimizationsDecaySettings)}
                </DropdownItem>
                <DropdownItem value={routePaths.optimizationsSnapshotSettings.path}>
                  {intl.formatMessage(messages.optimizationsSnapshotSettings)}
                </DropdownItem>
              </DropdownList>
            </Dropdown>
          </div>
          <div style={styles.tabs}>
            <Tabs activeKey={effectiveTabKey} onSelect={handleTabClick}>
              <Tab eventKey={0} title={<TabTitleText>{intl.formatMessage(messages.fleetSummaryTab)}</TabTitleText>} />
              {isEfficiencyToggleEnabled && (
                <Tab eventKey={1} title={<TabTitleText>{intl.formatMessage(messages.efficiency)}</TabTitleText>} />
              )}
              <Tab
                eventKey={2}
                title={
                  <TabTitleText>
                    {intl.formatMessage(messages.container)}{' '}
                    <AsyncComponent scope="costManagementRos" module="./OptimizationsBadge" />
                  </TabTitleText>
                }
              />
              <Tab
                eventKey={3}
                title={
                  <TabTitleText>
                    {intl.formatMessage(messages.namespace)}{' '}
                    <AsyncComponent scope="costManagementRos" module="./OptimizationsNamespacesBadge" />
                  </TabTitleText>
                }
              />
              <Tab
                eventKey={4}
                title={
                  <TabTitleText>
                    {intl.formatMessage(messages.node)}{' '}
                    <AsyncComponent scope="costManagementRos" module="./OptimizationsNodesBadge" />
                  </TabTitleText>
                }
              />
              <Tab
                eventKey={5}
                title={
                  <TabTitleText>
                    {intl.formatMessage(messages.storage)}{' '}
                    <AsyncComponent scope="costManagementRos" module="./OptimizationsStorageBadge" />
                  </TabTitleText>
                }
              />
              <Tab
                eventKey={6}
                title={
                  <TabTitleText>
                    {intl.formatMessage(messages.virtualMachine)}{' '}
                    <AsyncComponent scope="costManagementRos" module="./OptimizationsVmsBadge" />
                  </TabTitleText>
                }
              />
              <Tab
                eventKey={7}
                title={
                  <TabTitleText>
                    {intl.formatMessage(messages.quota)}{' '}
                    <AsyncComponent scope="costManagementRos" module="./OptimizationsQuotaBadge" />
                  </TabTitleText>
                }
              />
              <Tab
                eventKey={8}
                title={
                  <TabTitleText>
                    {intl.formatMessage(messages.gpuTitle)}{' '}
                    <AsyncComponent scope="costManagementRos" module="./OptimizationsGpuBadge" />
                  </TabTitleText>
                }
              />
              <Tab eventKey={9} title={<TabTitleText>{intl.formatMessage(messages.historyTab)}</TabTitleText>} />
              {isQualityDashboardEnabled && (
                <Tab
                  eventKey={QUALITY_TAB_KEY}
                  title={<TabTitleText>{intl.formatMessage(messages.qualityTab)}</TabTitleText>}
                />
              )}
              <Tab
                eventKey={11}
                title={
                  <TabTitleText>
                    {intl.formatMessage(messages.hostedControlPlane)}{' '}
                    <AsyncComponent scope="costManagementRos" module="./OptimizationsHcpBadge" />
                  </TabTitleText>
                }
              />
            </Tabs>
          </div>
        </header>
      </PageSection>
      <PageSection>
        {effectiveTabKey === 0 && <FleetSummaryDetails />}
        {effectiveTabKey === 1 && isEfficiencyToggleEnabled && <Efficiency />}
        {effectiveTabKey === 2 && <ContainerDetails activeTabKey={2} />}
        {effectiveTabKey === 3 && <NamespaceDetails activeTabKey={3} />}
        {effectiveTabKey === 4 && <NodeDetails activeTabKey={4} />}
        {effectiveTabKey === 5 && <StorageDetails activeTabKey={5} />}
        {effectiveTabKey === 6 && <VmDetails activeTabKey={6} />}
        {effectiveTabKey === 7 && <QuotaDetails activeTabKey={7} />}
        {effectiveTabKey === 8 && <GpuDetails activeTabKey={8} />}
        {effectiveTabKey === 9 && <HistoryDetails activeTabKey={9} />}
        {effectiveTabKey === QUALITY_TAB_KEY && <QualityDetails activeTabKey={QUALITY_TAB_KEY} />}
        {effectiveTabKey === 11 && <HcpDetails activeTabKey={11} />}
      </PageSection>
    </>
  );
};

export default withChrome(Optimizations);
