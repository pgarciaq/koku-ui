import { axiosInstance } from 'api';
import { RosType } from 'api/ros/ros';

import { encodePvcDetailFetchQuery, runRosReport, runRosReports } from './recommendations';

test('api run reports calls axios get', () => {
  const query = 'limit=10';
  runRosReports(RosType.ros, query);
  expect(axiosInstance.get).toHaveBeenCalledWith(`recommendations/openshift?${query}`);
});

test('api run reports calls namespace endpoint', () => {
  const query = 'limit=10';
  runRosReports(RosType.namespace, query);
  expect(axiosInstance.get).toHaveBeenCalledWith(`recommendations/openshift/namespace?${query}`);
});

test('api run report by id calls axios get', () => {
  const query = 'abc-123';
  runRosReport(RosType.namespace, query);
  // Detail reads always ask for the explanation block (getDetailQueryParams);
  // the backend allows `include` on these routes (queryvocab `:247`).
  expect(axiosInstance.get).toHaveBeenCalledWith(`recommendations/openshift/namespace/${query}?include=explanation`);
});

test('api run report without query calls axios get', () => {
  runRosReport(RosType.container, '');
  expect(axiosInstance.get).toHaveBeenCalledWith('recommendations/openshift/container');
});

describe('encodePvcDetailFetchQuery', () => {
  // /pvcs/detail accepts cluster, cluster_uuid and project only, so a
  // filter[term] answered 400 and the PVC drill-down never loaded (#1004). The
  // active term comes from the projection selector, not from this query.
  test('sends no filter[term]', () => {
    const query = encodePvcDetailFetchQuery({
      cluster_uuid: '00000000-0000-0000-0000-000000000001',
      namespace: 'ns',
      persistentvolumeclaim: 'pvc',
    });
    const params = new URLSearchParams(query);
    expect(params.has('filter[term]')).toBe(false);
    expect([...params.keys()].sort()).toEqual(['cluster_uuid', 'include', 'namespace', 'persistentvolumeclaim']);
  });
});
