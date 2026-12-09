import { asyncComponent } from 'components/async';
import React from 'react';

import { OptimizationsWrapper } from './optimizationsWrapper';

const HistoryExplorer = asyncComponent(() => import('routes/optimizations/historyExplorer/historyExplorer'));

const HistoryExplorerWrapper: React.FC = () => {
  return (
    <OptimizationsWrapper>
      <HistoryExplorer />
    </OptimizationsWrapper>
  );
};

export default HistoryExplorerWrapper;
