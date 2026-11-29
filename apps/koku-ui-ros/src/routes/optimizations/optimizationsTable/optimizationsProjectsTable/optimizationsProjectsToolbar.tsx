import type { ToolbarLabelGroup } from '@patternfly/react-core';
import type { RosQuery } from 'api/queries/rosQuery';
import messages from 'locales/messages';
import React from 'react';
import type { IntlShape, WrappedComponentProps } from 'react-intl';
import { injectIntl } from 'react-intl';
import { BasicToolbar } from 'routes/components/dataToolbar';
import type { Filter } from 'routes/utils/filter';

interface OptimizationsProjectsToolbarOwnProps {
  isClusterHidden?: boolean;
  isDisabled?: boolean;
  isProjectHidden?: boolean;
  itemsPerPage?: number;
  itemsTotal?: number;
  onFilterAdded(filter: Filter);
  onFilterRemoved(filter: Filter);
  pagination?: React.ReactNode;
  query?: RosQuery;
  workloadTypeOptions?: { name: string; key: string }[];
}

interface OptimizationsProjectsToolbarState {
  categoryOptions?: ToolbarLabelGroup[];
}

type OptimizationsProjectsToolbarProps = OptimizationsProjectsToolbarOwnProps & WrappedComponentProps;

export interface OptimizationsProjectsCategoryOptionsArgs {
  intl: IntlShape;
  isClusterHidden?: boolean;
  isProjectHidden?: boolean;
  workloadTypeOptions?: { name: string; key: string }[];
}

/**
 * Exported so `rosListFilterKeys.test.ts` can assert every filter key this
 * toolbar offers is declared by the route its table reads (see rosListFilter).
 */
export const getOptimizationsProjectsCategoryOptions = ({
  intl,
  isClusterHidden,
  isProjectHidden,
  workloadTypeOptions,
}: OptimizationsProjectsCategoryOptionsArgs): ToolbarLabelGroup[] => {
  const defaultWorkloadTypes = [
    { name: 'daemonset', key: 'daemonset' },
    { name: 'deployment', key: 'deployment' },
    { name: 'deploymentconfig', key: 'deploymentconfig' },
    { name: 'replicaset', key: 'replicaset' },
    { name: 'replicationcontroller', key: 'replicationcontroller' },
    { name: 'statefulset', key: 'statefulset' },
  ];

  const options = [
    { name: intl.formatMessage(messages.filterByValues, { value: 'container' }), key: 'container' },
    { name: intl.formatMessage(messages.filterByValues, { value: 'cluster' }), key: 'cluster' },
    { name: intl.formatMessage(messages.filterByValues, { value: 'project' }), key: 'project' },
    { name: intl.formatMessage(messages.filterByValues, { value: 'workload' }), key: 'workload' },
    {
      name: intl.formatMessage(messages.filterByValues, { value: 'workload_type' }),
      key: 'workload_type',
      selectClassName: 'selectOverride',
      selectOptions: workloadTypeOptions && workloadTypeOptions.length > 0 ? workloadTypeOptions : defaultWorkloadTypes,
    },
  ];
  const filteredOptions = isClusterHidden ? options.filter(option => option.key !== 'cluster') : options;
  return isProjectHidden ? filteredOptions.filter(option => option.key !== 'project') : filteredOptions;
};

class OptimizationsProjectsToolbarBase extends React.Component<
  OptimizationsProjectsToolbarProps,
  OptimizationsProjectsToolbarState
> {
  protected defaultState: OptimizationsProjectsToolbarState = {};
  public state: OptimizationsProjectsToolbarState = { ...this.defaultState };

  public componentDidMount() {
    this.setState({
      categoryOptions: this.getCategoryOptions(),
    });
  }

  public componentDidUpdate(prevProps: OptimizationsProjectsToolbarProps) {
    if (prevProps.workloadTypeOptions !== this.props.workloadTypeOptions) {
      this.setState({ categoryOptions: this.getCategoryOptions() });
    }
  }

  private getCategoryOptions = (): ToolbarLabelGroup[] => {
    const { intl, isClusterHidden, isProjectHidden, workloadTypeOptions } = this.props;
    return getOptimizationsProjectsCategoryOptions({
      intl,
      isClusterHidden,
      isProjectHidden,
      workloadTypeOptions,
    });
  };

  public render() {
    const { isDisabled, itemsPerPage, itemsTotal, onFilterAdded, onFilterRemoved, pagination, query } = this.props;
    const { categoryOptions } = this.state;

    return (
      <BasicToolbar
        categoryOptions={categoryOptions}
        isDisabled={isDisabled}
        itemsPerPage={itemsPerPage}
        itemsTotal={itemsTotal}
        onFilterAdded={onFilterAdded}
        onFilterRemoved={onFilterRemoved}
        pagination={pagination}
        query={query}
        showFilter
        useActiveFilters
      />
    );
  }
}

const OptimizationsProjectsToolbar = injectIntl(OptimizationsProjectsToolbarBase);

export { OptimizationsProjectsToolbar };
