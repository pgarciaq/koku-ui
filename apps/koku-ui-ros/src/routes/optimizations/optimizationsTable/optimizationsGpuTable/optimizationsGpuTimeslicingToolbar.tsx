import type { RosQuery } from 'api/queries/rosQuery';
import messages from 'locales/messages';
import React from 'react';
import type { WrappedComponentProps } from 'react-intl';
import { injectIntl } from 'react-intl';
import { BasicToolbar } from 'routes/components/dataToolbar';
import type { ToolbarChipGroupExt } from 'routes/components/dataToolbar/utils/common';
import type { Filter } from 'routes/utils/filter';

import { OptimizationsProjectionToolbar } from '../optimizationsProjectionToolbar';
import { OptimizationsStorageGroupByToolbar } from '../optimizationsStorageGroupByToolbar';
import type { StorageGroupBy } from '../storageTableUtils';

interface OptimizationsGpuTimeslicingToolbarOwnProps {
  groupBy?: StorageGroupBy;
  isDisabled?: boolean;
  itemsPerPage?: number;
  itemsTotal?: number;
  onFilterAdded(filter: Filter);
  onFilterRemoved(filter: Filter);
  onGroupBySelect?: (value: StorageGroupBy) => void;
  onTermSelect?: (value: string) => void;
  pagination?: React.ReactNode;
  query?: RosQuery;
}

interface OptimizationsGpuTimeslicingToolbarState {
  categoryOptions?: ToolbarChipGroupExt[];
}

type OptimizationsGpuTimeslicingToolbarProps = OptimizationsGpuTimeslicingToolbarOwnProps & WrappedComponentProps;

class OptimizationsGpuTimeslicingToolbarBase extends React.Component<
  OptimizationsGpuTimeslicingToolbarProps,
  OptimizationsGpuTimeslicingToolbarState
> {
  protected defaultState: OptimizationsGpuTimeslicingToolbarState = {};
  public state: OptimizationsGpuTimeslicingToolbarState = { ...this.defaultState };

  public componentDidMount() {
    this.setState({
      categoryOptions: this.getCategoryOptions(),
    });
  }

  private getCategoryOptions = (): ToolbarChipGroupExt[] => {
    const { intl } = this.props;

    return [
      { name: intl.formatMessage(messages.filterByValues, { value: 'cluster' }), key: 'cluster' },
      { name: intl.formatMessage(messages.filterByValues, { value: 'node' }), key: 'node' },
      { name: intl.formatMessage(messages.filterByValues, { value: 'gpu_model' }), key: 'gpu_model' },
    ];
  };

  public render() {
    const {
      groupBy,
      isDisabled,
      itemsPerPage,
      itemsTotal,
      onFilterAdded,
      onFilterRemoved,
      onGroupBySelect,
      onTermSelect,
      pagination,
      query,
    } = this.props;
    const { categoryOptions } = this.state;

    return (
      <BasicToolbar
        actions={
          <>
            <OptimizationsStorageGroupByToolbar
              groupBy={groupBy}
              isDisabled={isDisabled}
              onGroupBySelect={onGroupBySelect}
              projectGroupByDisabled
            />
            <OptimizationsProjectionToolbar
              isDisabled={isDisabled}
              onTermSelect={onTermSelect}
              recommendationType="gpu"
              showEngine={false}
              term={query?.term}
            />
          </>
        }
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

const OptimizationsGpuTimeslicingToolbar = injectIntl(OptimizationsGpuTimeslicingToolbarBase);

export { OptimizationsGpuTimeslicingToolbar };
