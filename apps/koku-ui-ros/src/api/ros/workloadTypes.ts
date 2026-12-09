import { axiosInstance } from 'api';

import { RosTypePaths } from './recommendations';
import { RosType } from './ros';

export interface WorkloadTypesResponse {
  data: string[];
}

export function fetchWorkloadTypes(): Promise<WorkloadTypesResponse> {
  const path = RosTypePaths[RosType.ros];
  return axiosInstance.get<WorkloadTypesResponse>(`${path}/workload-types`).then(res => res.data);
}
