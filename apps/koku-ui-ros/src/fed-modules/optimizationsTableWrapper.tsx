import { asyncComponent } from 'components/async';
import React from 'react';

import { OptimizationsWrapper } from './optimizationsWrapper';

const ContainersTable = asyncComponent<any>(
  () => import('routes/optimizations/optimizationsTable/optimizationsContainersTable/optimizationsContainersTable')
);
const HcpTable = asyncComponent<any>(
  () => import('routes/optimizations/optimizationsTable/optimizationsHcpTable/optimizationsHcpTable')
);
const NamespacesTable = asyncComponent<any>(
  () => import('routes/optimizations/optimizationsTable/optimizationsNamespacesTable/optimizationsNamespacesTable')
);
const NodesTable = asyncComponent<any>(
  () => import('routes/optimizations/optimizationsTable/optimizationsNodesTable/optimizationsNodesTable')
);
const ProjectsTable = asyncComponent<any>(
  () => import('routes/optimizations/optimizationsTable/optimizationsProjectsTable/optimizationsProjectsTable')
);
const VmsTable = asyncComponent<any>(
  () => import('routes/optimizations/optimizationsTable/optimizationsVmsTable/optimizationsVmsTable')
);

const componentMap: Record<string, React.ComponentType<any>> = {
  containers: ContainersTable,
  hcp: HcpTable,
  namespaces: NamespacesTable,
  nodes: NodesTable,
  projects: ProjectsTable,
  vms: VmsTable,
};

export interface OptimizationsTableWrapperProps {
  type?: string;
  [key: string]: any;
}

const OptimizationsTableWrapper: React.FC<OptimizationsTableWrapperProps> = ({ type = 'containers', ...rest }) => {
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

export default OptimizationsTableWrapper;
