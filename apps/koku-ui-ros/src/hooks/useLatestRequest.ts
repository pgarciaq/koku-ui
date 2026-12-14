import { useEffect, useState } from 'react';

/**
 * Orders async responses so only the most recently started request may write
 * state. Without this, a slow earlier response resolves after a newer one and
 * overwrites the view the user is looking at — switching the quality dashboard's
 * entity type, a settings plugin tab or the quota being shown was enough
 * (#1062).
 */
export interface RequestGuard {
  /** Marks a request as the newest; the returned check says whether it still is. */
  begin: () => () => boolean;
  /** Invalidates every outstanding request (unmount). */
  cancel: () => void;
}

export function createRequestGuard(): RequestGuard {
  let latest = 0;
  return {
    begin: () => {
      latest += 1;
      const started = latest;
      return () => started === latest;
    },
    cancel: () => {
      latest += 1;
    },
  };
}

/** A `RequestGuard` whose generation survives re-renders but not unmount. */
export function useLatestRequest(): RequestGuard {
  const [guard] = useState(createRequestGuard);
  useEffect(
    () => () => {
      guard.cancel();
    },
    [guard]
  );
  return guard;
}
