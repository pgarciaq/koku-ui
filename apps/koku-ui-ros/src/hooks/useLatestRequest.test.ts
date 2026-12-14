import { createRequestGuard } from './useLatestRequest';

// #1062: a stale in-flight fetch could resolve last and overwrite the view the
// user had already moved to. The guard is the shared answer; these tests pin the
// ordering rule it enforces.
describe('createRequestGuard', () => {
  it('lets only the newest request write', () => {
    const guard = createRequestGuard();
    const first = guard.begin();
    const second = guard.begin();

    expect(first()).toBe(false);
    expect(second()).toBe(true);
  });

  it('keeps a request current while it is the only one in flight', () => {
    const guard = createRequestGuard();

    expect(guard.begin()()).toBe(true);
  });

  it('invalidates the outstanding request on cancel', () => {
    const guard = createRequestGuard();
    const isCurrent = guard.begin();

    guard.cancel();

    expect(isCurrent()).toBe(false);
  });

  it('renews after cancel, so a remount is not permanently stale', () => {
    const guard = createRequestGuard();
    guard.cancel();

    expect(guard.begin()()).toBe(true);
  });
});
