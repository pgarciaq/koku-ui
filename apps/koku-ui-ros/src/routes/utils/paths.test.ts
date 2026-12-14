import { getOptimizationsBreakdownPath } from './paths';

describe('getOptimizationsBreakdownPath', () => {
  // #1062: the breakdown's term/engine lived only in router state, which a new
  // tab, a restored history entry or a pasted link does not carry.
  it('carries the projection in the URL so a shared link reproduces it', () => {
    const path = getOptimizationsBreakdownPath({
      basePath: '/optimizations/container-breakdown',
      engine: 'performance',
      id: 'container-1',
      term: 'long_term',
      title: 'my-container',
    });

    const params = new URLSearchParams(path.split('?')[1]);
    expect(params.get('term')).toBe('long_term');
    expect(params.get('engine')).toBe('performance');
  });

  it('omits the projection when the caller has none', () => {
    const path = getOptimizationsBreakdownPath({
      basePath: '/optimizations/container-breakdown',
      id: 'container-1',
      title: 'my-container',
    });

    const params = new URLSearchParams(path.split('?')[1]);
    expect(params.has('term')).toBe(false);
    expect(params.has('engine')).toBe(false);
  });
});
