import type React from 'react';

const ONPREM_DEFAULT_FLAGS = [
  'cost-management.koku-ui-hccm.efficiency',
  'cost-management.koku-ui-hccm.gpu',
  'cost-management.koku-ui-hccm.mig',
  'cost-management.koku-ui-hccm.wasted-cost',
  'cost-management.koku-ui-hccm.exact-filter',
  'cost-management.koku-ui-hccm.aws-ec2-instances',
  'cost-management.koku-ui-hccm.price-list',
  // ROS federated module flags (host shell initializes the shared @unleash singleton).
  'cost-management.koku-ui-ros.box-plot',
  'cost-management.koku-ui-ros.project-link',
  'cost-management.koku-ui-ros.namespace',
];

const readUnleashFlagsEnv = (): string => {
  try {
    // DefinePlugin replaces this exact expression with a string literal at build
    // time, so `try`/`catch` is the only safe guard: do NOT gate on
    // `typeof process === 'undefined'`. The browser has no `process`, so such a
    // guard returns before the replaced expression is evaluated and silently
    // drops every ONPREM_UNLEASH_FLAGS value (#1043).
    return process.env.ONPREM_UNLEASH_FLAGS ?? '';
  } catch {
    // A bundle built without DefinePlugin (or a test harness) has no `process`.
    return '';
  }
};

const parseEnabledFlags = (): Set<string> => {
  const raw = readUnleashFlagsEnv();
  const envFlags = raw
    .split(',')
    .map(flag => flag.trim())
    .filter(Boolean);
  return new Set([...ONPREM_DEFAULT_FLAGS, ...envFlags]);
};

/** Lazy init avoids TDZ when this module loads early in federated HCCM chunks. */
let enabledFlags: Set<string> | undefined;

const getEnabledFlags = (): Set<string> => {
  if (!enabledFlags) {
    enabledFlags = parseEnabledFlags();
  }
  return enabledFlags;
};

/** Test-only hook to override flags without rebuilding. */
export const __setOnpremUnleashFlags = (features: string[]) => {
  enabledFlags = new Set(features);
};

export const useUnleashClient = () => ({
  isEnabled: (feature: string) => getEnabledFlags().has(feature),
});

/** POC default: flags off unless listed in `ONPREM_UNLEASH_FLAGS` (comma-separated). */
export const useFlag = (feature: string) => getEnabledFlags().has(feature);

export const FlagProvider = ({ children }: { children: React.ReactNode }) => children;
