import { render, screen } from '@testing-library/react';
import React from 'react';
import { IntlProvider } from 'react-intl';

import catalog from '../../../locales/data.json';

// #1063: the Quality tab was always listed even when `quality-dashboard` was
// off (the flag gated the data, not the tab), and a deep link to a hidden tab
// rendered nothing.
const mockToggles = { quality: false };

jest.mock('@redhat-cloud-services/frontend-components/AsyncComponent', () => ({
  __esModule: true,
  default: () => <span data-testid="async-component" />,
}));

jest.mock('components/featureToggle', () => ({
  useIsEfficiencyToggleEnabled: () => false,
  useIsQualityDashboardToggleEnabled: () => mockToggles.quality,
}));

jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn(),
}));

jest.mock('utils/chrome', () => ({
  withChrome: (Component: React.ComponentType) => Component,
}));

jest.mock('./useOptimizationsTabUrl', () => ({
  useOptimizationsTabUrl: () => ({ activeTabKey: mockTab.activeTabKey, setActiveTab: jest.fn() }),
}));

const mockTab = { activeTabKey: 0 };

jest.mock('./fleetSummaryDetails', () => ({
  FleetSummaryDetails: () => <div>fleet-summary</div>,
}));
jest.mock('./qualityDetails', () => ({
  QualityDetails: () => <div>quality-details</div>,
}));
jest.mock('./containerDetails', () => ({ ContainerDetails: () => null }));
jest.mock('./efficiency', () => ({ Efficiency: () => null }));
jest.mock('./gpuDetails', () => ({ GpuDetails: () => null }));
jest.mock('./hcpDetails', () => ({ HcpDetails: () => null }));
jest.mock('./historyDetails', () => ({ HistoryDetails: () => null }));
jest.mock('./namespaceDetails', () => ({ NamespaceDetails: () => null }));
jest.mock('./nodeDetails', () => ({ NodeDetails: () => null }));
jest.mock('./quotaDetails', () => ({ QuotaDetails: () => null }));
jest.mock('./storageDetails', () => ({ StorageDetails: () => null }));
jest.mock('./vmDetails', () => ({ VmDetails: () => null }));

import Optimizations from './optimizations';

const enMessages = (catalog as { en: Record<string, unknown> }).en;

const renderOptimizations = () =>
  render(
    <IntlProvider locale="en" messages={enMessages}>
      <Optimizations />
    </IntlProvider>
  );

describe('Optimizations quality tab', () => {
  it('hides the Quality tab when the flag is off', () => {
    mockToggles.quality = false;
    mockTab.activeTabKey = 0;
    renderOptimizations();

    expect(screen.queryByText('Quality')).toBeNull();
    expect(screen.getByText('fleet-summary')).toBeInTheDocument();
  });

  it('falls back to the fleet summary when a deep link targets the hidden tab', () => {
    mockToggles.quality = false;
    mockTab.activeTabKey = 10;
    renderOptimizations();

    expect(screen.getByText('fleet-summary')).toBeInTheDocument();
    expect(screen.queryByText('quality-details')).toBeNull();
  });

  it('shows the Quality tab and its content when the flag is on', () => {
    mockToggles.quality = true;
    mockTab.activeTabKey = 10;
    renderOptimizations();

    expect(screen.getByText('Quality')).toBeInTheDocument();
    expect(screen.getByText('quality-details')).toBeInTheDocument();
  });
});
