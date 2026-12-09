import React from 'react';
import { SnapshotSettingsPage } from 'routes/optimizations/settings';

import { OptimizationsWrapper } from './optimizationsWrapper';

const SnapshotSettingsWrapper: React.FC = () => {
  return (
    <OptimizationsWrapper>
      <SnapshotSettingsPage />
    </OptimizationsWrapper>
  );
};

export default SnapshotSettingsWrapper;
