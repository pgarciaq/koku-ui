import { ROS_LIST_ENGINE, ROS_LIST_TERM } from 'api/ros/rosListParams';
import { useLocation } from 'react-router-dom';
import type { Interval, OptimizationType } from 'utils/commonTypes';

export interface BreakdownProjection {
  engine: OptimizationType;
  term: Interval;
}

export function useBreakdownProjection(queryStateName: string): BreakdownProjection {
  const location = useLocation();
  const listQueryState = location?.state?.[queryStateName] ?? {};
  const params = new URLSearchParams(location?.search ?? '');

  // The URL wins over router state: a breakdown opened in a new tab, restored
  // from history, or pasted into a chat has no state, so a state-only
  // projection showed the recipient different numbers than the sender saw
  // (#1062). Links now carry term/engine.
  return {
    term: (params.get('term') ?? listQueryState.term ?? ROS_LIST_TERM) as Interval,
    engine: (params.get('engine') ?? listQueryState.engine ?? ROS_LIST_ENGINE) as OptimizationType,
  };
}
