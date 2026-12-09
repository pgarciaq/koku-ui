import { getQueryRoute } from 'api/queries/query';
import { breadcrumbLabelKey, breadcrumbPathKey, breakdownDescKey, breakdownTitleKey } from 'utils/props';

export const getBreakdownPath = ({
  basePath,
  breadcrumbLabel,
  breadcrumbPath,
  description,
  groupBy,
  id,
  isPlatformCosts,
  isOptimizationsTab,
  title,
}: {
  basePath: string;
  breadcrumbLabel?: string; // Used to display a breadcrumb in the breakdown header
  breadcrumbPath?: string; // Used as breadcrumb path in the breakdown header
  description?: string; // Used to display a description in the breakdown header
  groupBy: string | number;
  id: string | number; // group_by[account]=<id> param in the breakdown page
  isPlatformCosts?: boolean;
  isOptimizationsTab?: boolean;
  title?: string | number; // Used to display a title in the breakdown header
}) => {
  const newQuery: any = {
    ...(breadcrumbLabel && { [breadcrumbLabelKey]: breadcrumbLabel }),
    ...(breadcrumbPath && { [breadcrumbPathKey]: breadcrumbPath }),
    ...(description && description !== title && { [breakdownDescKey]: description }),
    ...(isOptimizationsTab && { optimizationsTab: true }),
    ...(title && { [breakdownTitleKey]: title }),
    ...(groupBy && {
      group_by: {
        [groupBy]: isPlatformCosts ? '*' : id, // Use ID here -- see https://github.com/project-koku/koku-ui/pull/2821
      },
    }),
    id,
    isPlatformCosts: isPlatformCosts ? true : undefined,
  };
  return `${basePath}?${getQueryRoute(newQuery)}`;
};

export const getOptimizationsBreakdownPath = ({
  basePath,
  breadcrumbLabel,
  breadcrumbPath,
  id,
  isContainers,
  engine,
  scope,
  term,
  title,
}: {
  basePath?: string;
  breadcrumbLabel?: string; // Used to display a breadcrumb in the breakdown header
  breadcrumbPath?: string; // Used for breadcrumb path in the breakdown header
  id: string | number; // group_by[account]=<id> param in the breakdown page
  isContainers?: boolean; // Flag indicating to use containers API
  engine?: string; // Projection carried in the URL so a shared link reproduces it
  scope?: string; // HCP scope selector (#694): management when the source sub-tab is overhead
  term?: string; // Projection carried in the URL so a shared link reproduces it
  title: string | number; // Used to display a title in the breakdown header
}) => {
  const newQuery: any = {
    id,
    ...(breadcrumbLabel && { [breadcrumbLabelKey]: breadcrumbLabel }),
    ...(breadcrumbPath && { [breadcrumbPathKey]: breadcrumbPath }),
    // The page's term/engine lived only in router state, which a new tab or a
    // pasted link does not carry, so the recipient saw the default projection's
    // numbers while the sender saw the selected one (#1062).
    ...(engine && { engine }),
    ...(isContainers && { isContainers }),
    ...(scope && { scope }),
    ...(term && { term }),
    ...(title && { [breakdownTitleKey]: title }),
  };
  return `${basePath}?${getQueryRoute(newQuery)}`;
};
