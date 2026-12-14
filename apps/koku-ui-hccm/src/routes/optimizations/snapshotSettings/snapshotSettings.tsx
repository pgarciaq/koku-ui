import { PageSection } from '@patternfly/react-core';
import AsyncComponent from '@redhat-cloud-services/frontend-components/AsyncComponent';
import React from 'react';

const SnapshotSettingsPage: React.FC = () => {
  return (
    <PageSection>
      <AsyncComponent scope="costManagementRos" module="./SnapshotSettings" />
    </PageSection>
  );
};

export { SnapshotSettingsPage };
