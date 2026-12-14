import { OptimizationsWrapper } from 'fed-modules/optimizationsWrapper';
import React from 'react';
import { OptimizationsQuotaBadge } from 'routes/optimizations/optimizationsQuotaBadge';

const OptimizationsQuotaBadgeWrapper: React.FC = () => {
  return (
    <OptimizationsWrapper>
      <OptimizationsQuotaBadge />
    </OptimizationsWrapper>
  );
};

export default OptimizationsQuotaBadgeWrapper;
