import { asyncComponent } from 'components/async';
import React from 'react';

import { OptimizationsWrapper } from './optimizationsWrapper';

const ContainerBreakdown = asyncComponent<any>(
  () => import('routes/optimizations/optimizationsBreakdown/optimizationsBreakdown')
);
const ClusterQuotaBreakdown = asyncComponent<any>(
  () => import('routes/optimizations/optimizationsBreakdown/clusterQuotaBreakdown/clusterQuotaBreakdown')
);
const GpuMigBreakdown = asyncComponent<any>(
  () => import('routes/optimizations/optimizationsBreakdown/gpuMigBreakdown/gpuMigBreakdown')
);
const GpuTimeslicingBreakdown = asyncComponent<any>(
  () => import('routes/optimizations/optimizationsBreakdown/gpuTimeslicingBreakdown/gpuTimeslicingBreakdown')
);
const NamespaceBreakdown = asyncComponent<any>(
  () => import('routes/optimizations/optimizationsBreakdown/namespaceBreakdown/namespaceBreakdown')
);
const HcpBreakdown = asyncComponent<any>(
  () => import('routes/optimizations/optimizationsBreakdown/hcpBreakdown/hcpBreakdown')
);
const NodeBreakdown = asyncComponent<any>(
  () => import('routes/optimizations/optimizationsBreakdown/nodeBreakdown/nodeBreakdown')
);
const OcpBreakdown = asyncComponent<any>(
  () => import('routes/optimizations/optimizationsOcpBreakdown/optimizationsOcpBreakdown')
);
const PvcBreakdown = asyncComponent<any>(
  () => import('routes/optimizations/optimizationsBreakdown/pvcBreakdown/pvcBreakdown')
);
const QuotaBreakdown = asyncComponent<any>(
  () => import('routes/optimizations/optimizationsBreakdown/quotaBreakdown/quotaBreakdown')
);
const VmBreakdown = asyncComponent<any>(
  () => import('routes/optimizations/optimizationsBreakdown/vmBreakdown/vmBreakdown')
);

const componentMap: Record<string, React.ComponentType<any>> = {
  container: ContainerBreakdown,
  'cluster-quota': ClusterQuotaBreakdown,
  'gpu-mig': GpuMigBreakdown,
  'gpu-timeslicing': GpuTimeslicingBreakdown,
  hcp: HcpBreakdown,
  namespace: NamespaceBreakdown,
  node: NodeBreakdown,
  ocp: OcpBreakdown,
  pvc: PvcBreakdown,
  quota: QuotaBreakdown,
  vm: VmBreakdown,
};

export interface OptimizationsBreakdownWrapperProps {
  type?: string;
  [key: string]: any;
}

const OptimizationsBreakdownWrapper: React.FC<OptimizationsBreakdownWrapperProps> = ({
  type = 'container',
  ...rest
}) => {
  const Component = componentMap[type];

  if (!Component) {
    return null;
  }

  return (
    <OptimizationsWrapper>
      <Component {...rest} />
    </OptimizationsWrapper>
  );
};

export default OptimizationsBreakdownWrapper;
