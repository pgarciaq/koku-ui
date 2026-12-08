import { renderHook } from '@testing-library/react';

import { ROS_LIST_ENGINE, ROS_LIST_TERM } from 'api/ros/rosListParams';
import { Interval, OptimizationType } from 'utils/commonTypes';

import { useBreakdownProjection } from './useBreakdownProjection';

const queryStateName = 'optimizationsDetailsState';
const mockUseLocation = jest.fn();

jest.mock('react-router-dom', () => ({
  useLocation: () => mockUseLocation(),
}));

describe('useBreakdownProjection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // #1062: the projection lived only in router state, so a breakdown opened in a
  // new tab or pasted to a colleague fell back to the default term/engine and
  // showed different numbers than the sender saw. The URL is now authoritative.
  it('reads term and engine from the URL when the link carried them', () => {
    mockUseLocation.mockReturnValue({
      search: '?term=long_term&engine=performance',
      state: {},
    });

    const { result } = renderHook(() => useBreakdownProjection(queryStateName));

    expect(result.current.term).toBe(Interval.long_term);
    expect(result.current.engine).toBe(OptimizationType.performance);
  });

  it('falls back to router state when the URL carries no projection', () => {
    mockUseLocation.mockReturnValue({
      search: '',
      state: { [queryStateName]: { term: Interval.medium_term, engine: OptimizationType.performance } },
    });

    const { result } = renderHook(() => useBreakdownProjection(queryStateName));

    expect(result.current.term).toBe(Interval.medium_term);
    expect(result.current.engine).toBe(OptimizationType.performance);
  });

  it('falls back to the list defaults when neither carries a projection', () => {
    mockUseLocation.mockReturnValue({ search: '', state: {} });

    const { result } = renderHook(() => useBreakdownProjection(queryStateName));

    expect(result.current.term).toBe(ROS_LIST_TERM);
    expect(result.current.engine).toBe(ROS_LIST_ENGINE);
  });
});
