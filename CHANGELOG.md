# Changelog

All notable changes to koku-ui are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Fixed

- **A federated chunk that fails or hangs shows a reload card instead of a
  blank page ([#1148](https://github.com/pgarciaq/ros-ocp-backend/issues/1148)):**
  `components/async/asyncComponent.tsx` — the wrapper behind the `userAccess`
  route and every ROS table and breakdown — rendered `null` while its `import()`
  was pending and had no `.catch` and no timeout, so a chunk request that was
  aborted or never answered left an empty page with no spinner, no error and no
  way to recover. It now renders a spinner while pending and, on rejection or
  after 15s, an empty state with **Try again** (re-runs the loader; `React.lazy`
  caches a rejection, so this needed the loader-based wrapper) and **Reload
  page**. The ROS federated wrappers move off `React.lazy` +
  `<Suspense fallback={null}>` onto the same wrapper, and a source guard keeps a
  new wrapper from reintroducing a null fallback. Cost: one 15s timer per lazy
  mount, cleared when the module resolves or the wrapper unmounts — no
  measurable runtime change; the loading path renders a spinner where it
  rendered nothing.

- **The OCP breakdown labels its terms from settings, and its empty axis spans
  the term's real window
  ([#1153](https://github.com/pgarciaq/ros-ocp-backend/issues/1153)):** the OCP
  breakdown term dropdown was the last live copy of the container family's
  fixed 24h / 7d / 15d strings, so after an org override the list toolbar on the
  same page family showed the override's label and this dropdown showed the
  shipped one for the same `filter[term]`. It now reads
  `/settings/container/terms` through the same helper as the list toolbars (the
  fixed strings remain the loading/failure fallback). The utilization chart's
  placeholder axis — drawn only when the response carries no `plots_data` —
  used `for (let day = long_term ? 15 : 7; …)`; it now spans the term's own
  `window_days`, with the response's `duration_in_hours` and finally the shipped
  1 / 7 / 15 as fallbacks, and takes its family from a new
  `recommendationType` prop instead of assuming containers. Shipped labels and
  axes are unchanged (short stays hourly, medium 7 slots, long 15). Cost: one
  settings request per family per five minutes on a direct breakdown load —
  free when the page was opened from a list that already fetched that family.

- **The VM cold-start gate waits for the VM term's own minimum
  ([#1151](https://github.com/pgarciaq/ros-ocp-backend/issues/1151)):** all
  eight recommendation tables looked the active term up by bare name
  (`termSettings.find(t => t.name === termName)` with `termName` from
  `INTERVAL_TO_TERM_NAME`), but the VM family serves `short_term` /
  `medium_term` / `long_term` while the others serve `short` / `medium` /
  `long`. Every VM term therefore missed, and a cluster still collecting
  evidence showed the container short term's 3-day minimum — "3 of 3 days
  collected" on `medium_term`, whose real minimum is 7 — instead of the cold
  start it was actually in. The lookup now lives in one
  `resolveColdStartMinDataDays` helper that matches either spelling and is used
  by all eight tables, so a future `_term`-named family cannot miss silently;
  `meta.min_data_days` from the backend still wins when present, and a term
  missing from the settings keeps the shipped 3-day fallback. A source scan
  fails if the bare-name copy reappears. Cost: none at runtime — the same
  single array lookup over at most three rows, now normalizing one string.

- **Term dropdown labels read the family's own `window_days`
  ([#1149](https://github.com/pgarciaq/ros-ocp-backend/issues/1149)):** the
  optimizations toolbars rendered Krüize's fixed `Last 24 hrs (24h)` / `Last 7
  days (168h)` / `Last 15 days (360h)` for every family, but the backend serves
  each plugin's term table — VMs are 7 / 15 / 30 days, so every VM option was
  labelled one step short and "Last 24 hrs (24h)" selected a week of evidence.
  Any org override of `window_days` was ignored on the same path. The
  projection toolbar now takes the table's `recommendationType`, reads its terms
  from the settings API and labels each option by its window (the three
  canonical 1 / 7 / 15 windows keep their existing strings, so container and
  node text is unchanged); the fixed strings remain the fallback while settings
  load, with a retry link on failure, and the VM `short_term`/… spellings now
  resolve through the same name normalizer as the container family's bare
  names. Cost: one settings request per family per five minutes (most tables
  already fetch their own), labels unchanged in bytes for containers/nodes.

- **The Visual Insights heatmaps ask for the selected term's window
  ([#1147](https://github.com/pgarciaq/ros-ocp-backend/issues/1147)):** both
  hourly sections sent a hard-coded `days: 14`, so a VM or node on `long_term`
  was drawn from 14 of its 30 (VM) or 15 (node) evidence days, and a cluster
  whose hourly rows had stopped rendered the heatmap's "no hourly data" empty
  state for entities that had rows inside retention. The sections now pass
  `term` and let the backend resolve the width, render a fetch failure as an
  error instead of the empty state, and caption a window that was re-anchored to
  the newest data (`meta.stale`, with `window_start`/`window_end`) instead of
  presenting it as current. Each fix has a test that fails only under its own
  mutation (the restored `days: 14`, the dropped caption, the dropped error
  branch).


  ten P3 defects, each visible in the UI
  ([#1062](https://github.com/pgarciaq/ros-ocp-backend/issues/1062)). The
  history row's savings amount is typed as the string the API sends, and a
  legitimate `0` request amount renders `0` instead of an em dash. The HCP table
  asked `/settings/terms` for `recommendation_type=hcp`, which the backend
  rejects with 400 on every render; it now reads the container terms its own
  breakdown card uses. The VM sizing callout stated one percentage for vCPU plus
  GiB and now states each resource's reduction. A PVC page no longer shows the
  default term's numbers when the requested term has no entry, and the container
  history chart draws a gap where a row has no recommendation instead of a drop
  to zero. Breakdown links carry `term`/`engine`, so a new tab, a restored
  history entry or a pasted link reproduces the sender's projection. List,
  settings-tab and quota-trend fetches share a request-ordering guard, so a slow
  earlier response cannot overwrite the view the user has already moved to. Each
  fix has a test that fails only under its own mutation (the falsy-`0` check, the
  mixed-unit total, `?? 0` points, the cross-term fallback, the stale response,
  and `tsc` on the removed `'hcp'` member).
  ([Issue #1062](https://github.com/pgarciaq/ros-ocp-backend/issues/1062))

- **Quality dashboard KPIs and trend lines described one page, not the period:**
  the three header cards reduced whichever 50-row page the table showed
  (stability mean, adoption share, OOM sum) and the charts bucketed those same
  rows by day, so every page change and every re-sort rewrote the header. They
  now render `GET /recommendations/openshift/quality/summary`
  ([#1039](https://github.com/pgarciaq/ros-ocp-backend/issues/1039)), which
  aggregates the filtered population server-side and returns one daily bucket
  per UTC day; the summary request carries filters only — never `limit`,
  `offset`, `order_by` — and is not refetched when only the page changes. A rate
  the population cannot produce renders as an em dash instead of a fake `0.0%`.
  Tests render two pages with deliberately different rows and assert the cards
  and the chart buckets stay put, that the summary is fetched once, and that its
  request never carries pagination; the series mapping is pinned separately
  (UTC day labels, null breaks the line, a real zero stays zero).
  ([Issue #1039](https://github.com/pgarciaq/ros-ocp-backend/issues/1039))

- **`ONPREM_UNLEASH_FLAGS` was ignored in every on-prem bundle:** the shim
  guarded the replaced expression with `typeof process === 'undefined'`, which
  is true in every browser, so it returned `''` before webpack's DefinePlugin
  literal was ever read — only the hard-coded defaults applied, and the flag
  lists injected by all four on-prem configs were dead. It reads the expression
  inside `try`/`catch` now, so a bundle built without DefinePlugin still falls
  back to the defaults. A test evaluates the real shim source the way a bundle
  runs it (the literal pasted in, no global `process`) and fails on a `typeof
  process` guard; it also asserts each of the four on-prem configs still defines
  the key.
  ([Issue #1043](https://github.com/pgarciaq/ros-ocp-backend/issues/1043))

- **Price list Rates tab ignored the `price-list-rates` flag:** the breakdown fed
  the prop named `isPriceListRatesToggleEnabled` from the **price-list** flag, so
  every build where price list was on and the rates flag was off — including
  every on-prem build — rendered the new `RateApi` component while the dedicated
  hook kept the rollout switch value. It now reads
  `useIsPriceListRatesToggleEnabled()`, so the rendered component follows the flag
  that names it; the legacy `Rate` component is what renders while the flag is
  off. Both states are asserted in `priceListBreakdown.test.tsx`.
  ([Issue #1044](https://github.com/pgarciaq/ros-ocp-backend/issues/1044))

- **Unlabelled filters, a run-on tooltip, unit-less values and unreferenced
  message ids:** the Optimizations containers, namespaces and nodes toolbars
  offer a **category** filter and the HCP toolbar a **hosted cluster** filter,
  but `filterByValues` had no `category` or `hosted_cluster_id` branch, so each
  row's label formatted to `""` — a blank dropdown entry and a blank chip group.
  The same two keys were missing from `filterByPlaceholder` and
  `filterByInputAriaLabel`, so those SearchInputs also had no placeholder and no
  accessible name; `filterByValues`/`filterByPlaceholder`/
  `filterByInputAriaLabel` were missing branches for other keys already in use
  (`classification`, `container`, `gpu_model`, `namespace`, `storage_class`,
  `vm_name`, `workload`, `workload_type`), and `optimizationsNames` had no
  `storage_class`, so the PVC breakdown labelled its StorageClass value with an
  empty term. The heatmap cell tooltip is now three elements instead of an
  authored `\n` message that ICU compiled to single spaces, and
  `optimizationsValue`'s `other` branch gained the separator its `=1` branch and
  its own description already had (`8GiB` → `8 GiB`). `check:translations`
  gained the missing direction: `checkMessages.js` fails on an id in
  `src/locales/messages.ts` that no `src/` code path references, on an id
  referenced only from tests, and on an entry whose declared `id` differs from
  its object key (code looks up by key, formatjs extracts by id — four HCCM
  entries disagreed, hiding live strings from the check). It replaces the
  always-passing `unused-messages.sh`, resolved 33 unreferenced ROS ids and 16
  HCCM ones, and a jest test asserts every `formatMessage(messages.<select>,
  { value: '<literal>' })` call site names a branch that exists.
  ([Issue #1042](https://github.com/pgarciaq/ros-ocp-backend/issues/1042),
  [Issue #1064](https://github.com/pgarciaq/ros-ocp-backend/issues/1064))

- **Optimizations detail pages show an error instead of a blank shell when the
  fetch fails:** `rosReducer` marks a rejected request `complete` and leaves the
  stored report undefined, so every detail route treated "not loading" as
  "succeeded". Container detail rendered its header and configuration blocks
  against nothing (null title, em-dashed metadata); PVC, node, namespace, VM, HCP,
  GPU MIG, GPU timeslicing and the quota routes rendered nothing at all, because
  their `!detail` guard returned `null`. All of them now check `reportError`
  before their "no data" fallbacks and render a shared `DetailErrorState` — a
  back link plus `ErrorState`, which gained a 404 branch ("Recommendation not
  found") alongside the existing unauthorized and generic messages. The
  reducer's status is unchanged: moving failure to an `error` status would make
  every `reportFetchStatus !== complete` gate spin forever.
  ([Issue #1037](https://github.com/pgarciaq/ros-ocp-backend/issues/1037))

- **Term & decay settings no longer 422 on every save, and no longer rewrite a
  stored `min_data_days`:** the page sent every term in the PUT body, including
  administrator-locked ones, and the endpoint rejects any payload that names a
  locked term — so one lock made every save fail with the generic error alert
  even when the edited terms were unlocked. It now sends every *editable* term
  (the endpoint replaces the org's whole term set, so omitting an unlocked one
  would delete it) and omits locked ones, whose stored row the resolver ignores
  while the admin override is in force. The payload also carries
  `min_data_days` back instead of leaving it out, which used to re-derive
  `window_days / 2` and silently discard a tenant value set through the API. The
  displayed value is now the sent value, sharing one `deriveMinDataDays` helper
  that floors like the backend's `computeMinDataDays` (the page's fallback
  rounded up), and a stored value the window would invalidate is clamped so the
  page cannot send a guaranteed 422. The read-only field's helper text says
  which of the two it is showing.
  ([Issue #1038](https://github.com/pgarciaq/ros-ocp-backend/issues/1038),
  [Issue #1040](https://github.com/pgarciaq/ros-ocp-backend/issues/1040))

- **Optimizations projection, wildcard filters, and the PVC back link:** the OCP
  breakdown's page-level **Optimize for** / **Type** selects were fed
  `query.interval` / `query.optimizationType`, keys the shared query never has,
  so they always showed their first option while their handlers wrote to state
  nothing read; they now read and write `query.term` / `query.engine`, so a
  selection refetches both cards with `offset` reset. The projects table passed
  no term/engine to `getRequestProps`, so its **Current** and **Change** columns
  showed the `short_term`/`cost` variation while the request honoured the linked
  projection; it now passes the page's values, as the containers table already
  did. `addQueryFilter` read `newQuery.group_by[filterType]` without optional
  chaining, so typing `*` into any toolbar filter threw
  `Cannot read properties of undefined` and applied nothing. And the HCCM PVC
  breakdown hard-coded `activeTabKey: 4` (Node) with a breadcrumb carrying the
  PVC's `id`/`cluster_uuid`/`namespace`, so "Back to optimizations" landed on
  Node instead of Storage; it now maps through `TAB_KEY_TO_INDEX` (as do the
  quota wrappers, which had the same stale literal) and returns to
  `?tab=storage&sub=pvc`.
  ([Issue #1035](https://github.com/pgarciaq/ros-ocp-backend/issues/1035),
  [Issue #1036](https://github.com/pgarciaq/ros-ocp-backend/issues/1036),
  [Issue #1041](https://github.com/pgarciaq/ros-ocp-backend/issues/1041),
  [Issue #1045](https://github.com/pgarciaq/ros-ocp-backend/issues/1045))

- **koku-ui tooling and federated-module lifecycle:** eleven defects from the
  V20 delta review. `cypress.yml` now derives its path filter from
  `package.json` `workspaces`, so a ROS-only or HCCM-only change stops skipping
  the job that exercises the onprem shell's `build:onprem` remotes. Both
  `checkTranslations.js` copies share `scripts/translation-branches.js`, which
  compares branches per ICU construct instead of per message — a message with
  two `select`/`plural` blocks (`nodeColdStartDesc`,
  `optimizationsTabSummarySavingsSplit`) used to skip validation entirely.
  `fed-modules.manifest.js` is now the one exposure list that
  `webpack-onprem.config.ts` and `fec.modules.js` spread, and
  `hostConsumption.test.ts` fails when HCCM consumes a `costManagementRos`
  module the manifest does not expose, or a `*Wrapper.tsx` on disk is
  unexposed. A rejected `React.lazy` chunk shows a reload card — one boundary
  in `OptimizationsWrapper` covers every federated module — instead of
  unmounting the page. The always-passing `DEBUG-DUMP dom` test, the dead
  `count` badge prop, and the unreachable `components/App/App*.tsx` files are
  gone. `useRecommendationTermOptions` caches only successful responses (one
  failure used to poison the dropdown for the session) and exposes
  `isError`/`retry` with a toolbar retry link. `TokenRefresher` backs off
  1s→60s with a `degraded` status, and `createDevServerProxy` forwards the PAC
  agent on the Keycloak-refreshing path. The HCCM Quality tab is hidden unless
  `quality-dashboard` is on, and `?tab=quality` falls back to the fleet
  summary.
  ([Issue #1063](https://github.com/pgarciaq/ros-ocp-backend/issues/1063))

- **ROS optimizations savings sort:** `useSavingsFallbackSort` read savings off
  the flat row while containers, namespaces and HCP carry them under
  `recommendations` and nodes under the selected term and engine, so every row
  looked empty and the first click on “Potential savings” silently re-sorted by
  a variation column. The hook now takes a per-table `savingsSelector`, and the
  fallback passes the configured direction through instead of inverting it
  (`desc` requested ascending). The flat PVC and VM callers keep a flat
  selector.
  ([Issue #1087](https://github.com/pgarciaq/ros-ocp-backend/issues/1087))

- **ROS federated modules:** `fec.config.js` still exposed `./NodeBreakdown`,
  `./PvcBreakdown`, `./QuotaBreakdown` and `./ClusterQuotaBreakdown` after
  `8b8d38e69` consolidated those wrappers into `./OptimizationsBreakdown` and
  deleted the files, so `fec build` failed on the branch's first CI run. The
  four dead names are gone, and the list moved to `fec.modules.js` — plain
  CommonJS that loads without a webpack runtime — which `fec.config.js` spreads.
  That lets a jest guard assert that every exposed entry resolves to a file and
  that the list is not empty, so the next wrapper deletion fails a test instead
  of a build months later.
  ([Issue #991](https://github.com/pgarciaq/ros-ocp-backend/issues/991))

- **Lint:** 445 errors (ROS 427, HCCM 18) had accumulated on the phase branch
  because the `Build` job dies in its first step, so `Lint` has never run since
  the branch was created. Most were formatting, import order and dead bindings.
  Two were real: `GpuVramUtilizationGauge` called `useMemo` after an early
  `return null`, so a gauge that gained capacity after rendering without it
  changed its hook count; `useSavingsFallbackSort` read a ref during render to
  derive `isFallbackActive`, which never updated on its own. Three dead props
  (`projectPath` on the namespace breakdown, `engine`/`term` on the VM header,
  `filterBy` on the quota tables) are removed, a shadowed `gpuModel` label is
  renamed, and the sixteen `../*/**` imports move to the workspace's own
  absolute paths. `@typescript-eslint/no-unused-vars` gains
  `ignoreRestSiblings`, since the `{ key: _removed, ...rest }` idiom is how the
  list state drops a key.
  ([Issue #993](https://github.com/pgarciaq/ros-ocp-backend/issues/993))

- **HCCM display settings:** the data-retention section rendered even when the
  build-time flag `KOKU_UI_SETTINGS_DATA_RETENTION_PERIOD` was off. The guard was
  dropped in a broad UX commit and its import removed afterwards, so the
  retention controls appeared alongside the API-driven feature they configure,
  which the explorer pickers and `exportSubmit` still gate on the same flag. The
  guard is restored. The remaining hccm suites that CI's first phase-branch run
  exposed are test-side: the providers store test imported `defaultState` from
  the reducer that never re-exported it, the feature toggle snapshot predated
  `isQualityDashboardToggleEnabled` and the suite asserted a redux `Display`
  selector that was never added (that feature is a build-time flag, and its
  Unleash hook has its own test), the Display test set a variable no mock
  consumed, three price-list suites imported `@patternfly/react-tokens` through
  its ESM build (jest parses CJS only), and two mocks named a folder index while
  the components import the module directly — so the real components ran and
  asked for a redux store and a router the tests never provided.
  ([Issue #990](https://github.com/pgarciaq/ros-ocp-backend/issues/990))

- **ROS recommendation paths:** `RosTypePaths` kept only the `ros` entry, so
  `runRosReports`/`runRosReport` resolved `namespace` and `container` through an
  `undefined` path segment. The routed `/optimizations/ocp` page
  (`RosType.namespace` + `RosPathsType.recommendations`) therefore requested
  `undefined?limit=10` and fell into `NotAvailable`; the backend serves both
  `/recommendations/openshift/namespace` and `/container`. The two mappings are
  restored, and the 11 remaining ROS suites that had gone red on the branch are
  re-pointed at the shapes the projection refactor actually produces: the four
  `useRosCount` consumers queue all four selectors in hook order, three chart
  suites stop stubbing the PatternFly chart theme with `{}` and query the
  visible heading rather than the `ariaTitle` copy, the breakdown sync test
  asserts `term`/`engine` on the configuration card (the header no longer takes
  them), `getConfiguration` is exercised with the native item envelope it now
  receives, and the orphaned `getIdKeyForTab` test — whose function no longer
  exists — is deleted. `RosTypePaths` is the only production change.
  ([Issue #989](https://github.com/pgarciaq/ros-ocp-backend/issues/989))

- **ROS list filters:** the Optimizations list surfaces (Containers, Projects,
  Namespaces, HCP) sent their filter keys as **bare** query parameters
  (`category=oversized`), which the backend's query-key gate (#961) never
  inspects — it validates `filter[...]` only. An unread key was therefore a
  silent no-op that widened the request rather than failing it. Each page now
  sends its filters nested (`filter[category]=oversized`) and drops any key its
  route does not declare, using a per-route allowlist that mirrors the backend
  route vocabulary; tag filters keep their existing `filter[tag:<key>]` form and
  `term`/`engine` stay top-level as list projections. A toolbar that offers a
  key its route does not declare now fails a jest test instead of the request
  quietly doing nothing.
  ([Issue #985](https://github.com/pgarciaq/ros-ocp-backend/issues/985))

- **HCCM tests:** the automatic react-intl jest mock now formats messages like
  the real implementation, adopting the mechanism #938 landed for ROS. ICU
  placeholders interpolate (`100 (10 %)`, `CPU`, `Usage (core-hours)`), a
  broken placeholder (missing value) fails the test instead of silently
  rendering raw placeholders plus a params-JSON suffix, and
  `injectIntl`-wrapped components receive a real `intl` prop instead of being
  silently unwrapped. Because hccm's suite renders provider-free on purpose,
  the mock injects the same fixed instance `useIntl` returns rather than making
  twenty suites grow an `<IntlProvider>`. Five chart snapshots and the
  rate-table snapshot were re-recorded, because they pinned the old mock's raw
  `{placeholders}` plus JSON suffix; three deprecated cost-model suites matched
  `<Select>` options **by** that suffix (`/"value":"cpu"/`) and now match the
  visible label, and `reportSummaryItem`'s expectation — the fossil that
  asserted the mock's broken output — is rewritten to the real interpolated
  string. Test-infrastructure only — no production code change.
  ([Issue #939](https://github.com/pgarciaq/ros-ocp-backend/issues/939))

- **ROS tests:** the automatic react-intl jest mock now formats messages like
  the real implementation — ICU placeholders interpolate (`Value 42 of 100`,
  plurals resolve to their branches), and a broken placeholder (missing value)
  fails the test instead of silently rendering raw placeholders plus a
  params-JSON suffix. The old mock's behavior masked such bugs and made
  catalog lookups appear dead in investigations. Four artifact-pinned test
  expectations were rewritten toward real output. Test-infrastructure only —
  no production code change.
  ([Issue #938](https://github.com/pgarciaq/ros-ocp-backend/issues/938))

### Added

- **ROS:** Warning icons in the Optimizations tables and breakdown headers now
  carry a **tooltip** naming the row's notification codes and their short
  meanings (previously the icon rendered with no explanation anywhere on the
  list surface). Covers all 87 catalogued codes from the documented contract;
  codes newer than the map show a generic fallback. Icon visibility and
  placement are unchanged.
  ([Issue #879](https://github.com/pgarciaq/ros-ocp-backend/issues/879))

- **ROS:** Container and namespace utilization Peak hours **chart mode**.
  All-hours charts stay 24×7 usage + 24×7 request/limit. A second Peak hours
  chart uses `business_hours_plots` with BH request/limit. Hide Peak hours
  charts when the nest is reason-only or BH plots are empty. Do not overlay
  dashed BH usage or BH rec on the all-hours series.
  ([Issue #496](https://github.com/pgarciaq/ros-ocp-backend/issues/496))

- **ROS:** Peak hours Visual Insights on node, GPU MIG, GPU time-slicing, VM, and
  container breakdown. Node/VM Peak hours usage charts use sibling
  `daily_digests_business_hours` with the Peak hours rec on that series only.
  MIG dual radar uses container `gpu.{term}.business_hours` (VRAM from parent
  `total_fb_mib`). Timeslicing Peak hours radar uses nest SM/VRAM. Hide Peak hours
  charts when the nest is reason-only. Do not draw BH recs on all-hours charts.
  ([Issue #494](https://github.com/pgarciaq/ros-ocp-backend/issues/494))

- **ROS:** Peak hours sizing on node, GPU MIG, GPU time-slicing, and VM
  breakdown pages. Detail stays all-hours by default; a Peak hours card (or MIG
  columns) appears only when the nest has sizing fields. Warning text comes from
  nest `message` for codes **79–82** and is not merged into parent notification
  lists. Lists stay all-hours. Timeslicing breakdown fetches
  `GET .../gpu/timeslicing/{node}`. MIG prefers list row `id` for Peak hours
  container detail ([#495](https://github.com/pgarciaq/ros-ocp-backend/issues/495));
  extra-fetch remains a fallback when `id` is absent.
  ([Issue #493](https://github.com/pgarciaq/ros-ocp-backend/issues/493))

- **ROS:** Container Recommendation History Chart in Visual Insights section. Renders
  two multi-line trend charts (CPU/Memory) showing how recommended request and limit
  values drift over time. CPU chart uses millicores, Memory chart uses MiB (converted
  from KiB). Includes legend, voronoi tooltips, responsive sizing via ResizeObserver,
  and empty state when no history data available.
  ([Issue #49](https://github.com/pgarciaq/ros-ocp-backend/issues/49))

- **ROS:** Node Request vs Usage Gap Chart in Visual Insights section. Renders
  two line charts (CPU/Memory) showing aggregate requests overlaid on P95 usage,
  with the gap between them shaded to highlight overcommitted resources. Uses
  `max_cpu_requests_mc` and `max_mem_requests_kib` from the daily digests response.
  Includes WCAG 2.1 AA accessibility (hidden data table, aria labels).
  ([Issue #23](https://github.com/pgarciaq/ros-ocp-backend/issues/23))

### Changed

- **ROS:** Consolidated 5 table federated module wrappers into a single
  `./OptimizationsTable` exposed module with a `type` prop (`containers`,
  `namespaces`, `nodes`, `projects`, `vms`). Follows the same pattern as the
  `./OptimizationsBreakdown` consolidation. Reduces boilerplate and simplifies
  adding new table types.
  ([Issue #93](https://github.com/pgarciaq/ros-ocp-backend/issues/93))

### Fixed

- **ROS:** Added missing `category`, `category_cpu`, and `category_memory` fields
  to the `RosData` TypeScript interface. These fields are returned by the backend
  container recommendation list endpoint and documented in the OpenAPI spec but
  were not present in the frontend types.
  ([Issue #118](https://github.com/pgarciaq/ros-ocp-backend/issues/118))

### Added

- **ROS:** Node recommendations cold-start empty state. When insufficient data is
  available (`meta.data_days_available < min_data_days`), the node recommendations
  table displays a `ColdStartState` component with a "Collecting data" message and
  dynamic day count pulled from the terms API (`GET .../settings/terms?recommendation_type=node`).
  ([Issue #84](https://github.com/pgarciaq/ros-ocp-backend/issues/84))
- **ROS:** GPU summary totals banner on MIG and Time-Slicing tabs. MIG shows
  recommendation count only; Time-Slicing shows total potential savings and count.
  ([Issue #113](https://github.com/pgarciaq/ros-ocp-backend/issues/113))
- **ROS:** Cross-tab navigation links. Entity names (cluster, namespace, node, PVC,
  container) are now clickable, navigating to the relevant tab with a pre-applied filter.
  ([Issue #110](https://github.com/pgarciaq/ros-ocp-backend/issues/110))
- **ROS:** Savings fallback sort. When all visible rows have null/zero savings, tables
  automatically fall back to sorting by the relevant variation field.
  ([Issue #114](https://github.com/pgarciaq/ros-ocp-backend/issues/114))
- **ROS:** GPU Time-Slicing `gpu_model` filter.
  ([Issue #109](https://github.com/pgarciaq/ros-ocp-backend/issues/109))
- **ROS:** VM filters: `is_idle`, `is_abandoned`, `is_oversized`, `is_network_bound`,
  `guest_os`, `node`, and `is_power_off_candidate`.
  ([Issue #108](https://github.com/pgarciaq/ros-ocp-backend/issues/108))
- **ROS:** GPU MIG `workload` filter.
  ([Issue #109](https://github.com/pgarciaq/ros-ocp-backend/issues/109))
- **ROS:** `group_by` support for Node, GPU MIG, GPU Time-Slicing, and VM tabs.
  Adds a group-by dropdown toolbar (reusing `OptimizationsStorageGroupByToolbar`)
  and grouped table rendering with drill-down navigation. Follows the existing
  Storage/Quota group-by pattern.
  ([Issue #112](https://github.com/pgarciaq/ros-ocp-backend/issues/112))

- **ROS:** Node Activity Heatmap on the node breakdown Visual Insights section.
  Reuses the generic `UtilizationHeatmap` component (24×7 hour-of-day × day-of-week
  grid) consuming the new backend
  `GET /recommendations/openshift/node/{id}/hourly-utilization` endpoint. Integrated
  into the existing `NodeVisualInsightsSection` below the utilization trends.
  ([Issue #16](https://github.com/pgarciaq/ros-ocp-backend/issues/16))
- **ROS:** VM Activity Heatmap on the VM breakdown Visual Insights section.
  Renders a 24-column × 7-row hour-of-day × day-of-week grid showing CPU
  utilization intensity. Cells are colored by utilization band using the shared
  `getCellStyle` utilities. Includes tooltips on hover, screen-reader accessible
  data table, sparse data handling, and empty state. Uses the generic
  `UtilizationHeatmap` component (reusable for future node heatmaps).
  Data fetched from the new backend
  `GET /recommendations/openshift/vm/hourly-activity` endpoint.
  ([Issue #13](https://github.com/pgarciaq/ros-ocp-backend/issues/13))
- **ROS:** Node Fleet Utilization Heatmap on the Efficiency tab. Renders all nodes
  as colored cells grouped by MachineSet, with each cell colored by utilization band
  (idle/low/moderate/healthy/hot). Includes CPU/Memory metric toggle, clickable cells
  linking to node breakdown, legend, screen-reader accessible data table, and "Show all"
  toggle for fleets with >100 nodes. Data fetched from the new backend
  `GET /recommendations/openshift/fleet-heatmap` endpoint.
  ([Issue #24](https://github.com/pgarciaq/ros-ocp-backend/issues/24))
- **ROS:** GPU Subsystem Utilization radar chart on MIG and timeslicing GPU
  breakdown pages. Renders a 4-axis polar area chart (Victory `VictoryChart` polar
  + `VictoryArea` + `VictoryPolarAxis`) showing SM Activity, Tensor Core Activity,
  DRAM Bandwidth, and VRAM Usage as percentages. VRAM is normalized from
  `fb_usage_max_mib / total_fb_mib`. Displayed side-by-side with the existing VRAM
  gauge in the Visual Insights section using a PatternFly Grid. Includes a
  visually-hidden accessibility data table.
  ([Issue #17](https://github.com/pgarciaq/ros-ocp-backend/issues/17))
- **ROS:** Quota Headroom Trend charts on the quota breakdown page. Two line charts
  (CPU request and memory request) show daily quota hard limit vs actual usage over
  time, with the gap representing headroom. Fetched lazily from the new backend
  `GET /recommendations/openshift/quota/:quota-id/trend` endpoint. Handles loading,
  empty, and error states. Uses PatternFly Charts (`ChartLine`).
  ([Issue #14](https://github.com/pgarciaq/ros-ocp-backend/issues/14))
- **ROS:** Container Inventory Table on the namespace breakdown page. Displays a
  paginated table of all container-level recommendations within the current
  namespace, fetched from the existing `GET /recommendations/openshift` API with
  `filter[exact:project]=<namespace>`. Columns include container name (linked to
  its container breakdown page), workload, workload type, current/recommended CPU
  and memory, estimated monthly savings, and last reported date. Includes a
  Popover explaining that container recommendations are computed independently
  from aggregated container-level data, not derived from the namespace-level
  recommendation.
  ([Issue #64](https://github.com/pgarciaq/ros-ocp-backend/issues/64))
- **ROS:** GPU VRAM Utilization gauge on the MIG breakdown page. Displays a
  `ChartDonutUtilization` donut chart showing peak VRAM usage (`fb_usage_max_mib`)
  as a percentage of total VRAM capacity (`total_fb_mib` from the GPU catalog).
  Color thresholds at 85% (amber) and 95% (red). Not rendered when the GPU model
  is unrecognized (null capacity). Integrated via a reusable `GpuVisualInsightsSection`
  component that can also be used on the timeslicing breakdown page when VRAM data
  becomes available.
  ([Issue #21](https://github.com/pgarciaq/ros-ocp-backend/issues/21))
- **ROS:** VM Resource Sizing bar chart in the Visual Insights section of the VM
  breakdown page. Displays a grouped bar chart comparing current vs recommended
  vCPU and memory (GiB) allocation, with value labels on each bar, legend, and
  an estimated monthly savings callout when savings data is available.
  ([Issue #7](https://github.com/pgarciaq/ros-ocp-backend/issues/7))
- **ROS:** Business-hours utilization overlay on container and namespace breakdown
  charts. When the backend provides `business_hours_plots`, an orange dashed P50
  line and translucent P50-P95 area band are rendered on top of the existing
  all-hours utilization chart. Legend entries toggle the overlay independently.
  No visual change when business hours are not configured.
  ([Issue #18](https://github.com/pgarciaq/ros-ocp-backend/issues/18))
- **ROS:** Added Snapshot Cost by Type donut chart to the snapshot list page
  (Visual Insights section). Displays a PatternFly `ChartDonut` showing proportional
  breakdown of snapshot storage costs by recommendation type (orphaned, stale, active,
  etc.). Includes color coding per type, formatted USD cost in center, legend with
  cost values, tooltip with count, and empty state handling.
  ([Issue #19](https://github.com/pgarciaq/ros-ocp-backend/issues/19))
- **ROS:** Added Node Pod Scheduling Headroom Gauge to the node breakdown page
  (Visual Insights section). Displays current pod count as a percentage of node
  pod capacity using a `ChartDonutUtilization` donut chart with color thresholds
  (amber at 80%, red at 90%). Includes staleness label when `last_reported` is
  available, accessible hidden data table, and over-capacity handling (caps visual
  at 100% but displays actual percentage).
  ([Issue #100](https://github.com/pgarciaq/ros-ocp-backend/issues/100))
- **ROS:** Added Snapshot Age Distribution Histogram to the snapshot list page
  (Visual Insights section). Displays a bar chart of volume snapshot counts grouped
  by age buckets (<7 days, 7-30 days, 30-90 days, 90+ days) using PatternFly Charts.
  Includes color-coded bars (green/amber/orange/red), accessible hidden data table,
  loading and error states, and i18n support.
  ([Issue #15](https://github.com/pgarciaq/ros-ocp-backend/issues/15))
- **ROS:** Added Cluster Quota Utilization Gauges to the cluster quota breakdown
  page (Visual Insights section). Displays up to three `ChartDonutUtilization`
  donut gauges (CPU, Memory, Pods) showing current usage as a percentage of the
  hard quota limit. Adapts dynamically to available resources — renders 1, 2, or
  3 gauges based on which quota limits are set. Includes amber/red color thresholds
  (default 85%/95%), over-quota handling (>100%), formatted value subtitles, and
  accessible hidden data tables.
- **ROS:** Added PVC Utilization Gauge to the PVC breakdown page (Visual Insights
  section). Displays current PVC usage as a percentage of provisioned capacity
  using a `ChartDonutUtilization` donut chart with color thresholds (green/amber/red)
  derived from the backend `near_full_threshold_basis_points` setting. Includes
  staleness label ("Data as of [date]") and accessible hidden data table.
- **ROS:** Added PVC storage growth projection line to the PVC breakdown usage
  chart. When the active term has sufficient data, a dashed projection line
  extends from the last historical average usage point, showing projected growth
  based on `growth_bytes_per_day`. Includes an exhaustion date tooltip when
  `days_to_full` is within the 90-day projection horizon.
- **ROS:** Added GPU Recommendations tab to the Optimizations page with MIG and
  Time-Slicing sub-views. MIG sub-tab shows container-level MIG profile
  recommendations (current/recommended profile, classification, confidence).
  Time-Slicing sub-tab shows node-level GPU time-slicing recommendations
  (recommended replicas, classification, estimated monthly savings). Both include
  detail/breakdown pages accessible by clicking a row.
- **ROS:** Added GPU MIG and GPU Time-Slicing breakdown (detail) pages. MIG
  breakdown displays all term recommendations for a container's GPU model.
  Time-Slicing breakdown displays node metadata, classification badge, and a
  candidate containers table.
- **ROS:** Added VM (Virtual Machine) tab to the Optimizations page. The new tab displays OpenShift Virtualization VM-level recommendations with columns for VM Name, Namespace, Cluster, Current/Recommended vCPU and Memory, Status badges (idle, abandoned, oversized, power-off candidate), Potential Savings, and Last Reported. Includes term/engine projection toolbar, filtering by cluster/namespace/vm_name/tag, sorting, and cursor-based pagination.
- **ROS:** Added Namespace tab to the Optimizations page (Phase 1 of the multi-tab architecture). The new tab displays namespace-level recommendations with columns for Namespace, Cluster, Memory/CPU current and change, State, and Last Reported. Includes filtering by cluster and project, sorting on all columns, and pagination with cursor-based navigation.
- **ROS:** Fleet summary stat cards on Efficiency tab showing container health
  aggregates and potential savings from the fleet-summary API as PatternFly stat
  cards. Exposed via Module Federation from koku-ui-ros.
  ([Issue #63](https://github.com/pgarciaq/ros-ocp-backend/issues/63))

### Changed

- **ROS:** Consolidated 9 separate Module Federation breakdown wrappers
  (`VmBreakdownWrapper`, `NamespaceBreakdownWrapper`, `NodeBreakdownWrapper`,
  `PvcBreakdownWrapper`, `QuotaBreakdownWrapper`, `ClusterQuotaBreakdownWrapper`,
  `OptimizationsOcpBreakdownWrapper`, plus new GPU wrappers) into a single
  `OptimizationsBreakdownWrapper` with a `type` prop that routes to the correct
  breakdown component via `React.lazy`. Reduces Module Federation surface area
  and eliminates per-entity exposed modules for breakdowns.
- **ROS:** Removed stale `onEngineSelect` prop from GPU table components — the
  prop was passed down but never consumed, causing React warnings.
- **ROS:** Renamed "Optimizations" tab to "Container" in the Efficiency/Optimizations tabbed view to better reflect that this tab shows container-level recommendations (first step of the multi-tab architecture: Efficiency, Container, Namespace, GPU, Storage, Node, Quota, VM).

### Fixed

- **ROS:** Fixed hardcoded test UUID in `OptimizationsProjectsDataTable` that prevented recommendation details from loading when the `namespace` feature flag was enabled — replaced with `item.id`.
- **ROS:** Fixed `formatBasisPoints()` applied to `confidence_level` in the explanation panel — `confidence_level` is a 0–1 ratio, not basis points; dividing by 100 produced `0.0%` for all recommendations. Now correctly displays e.g. `100.0%` for full-confidence recommendations.
- **On-prem:** Removed `cost-management.koku-ui-ros.namespace` and `cost-management.koku-ui-hccm.price-list` from `ONPREM_ENABLED_FLAGS` — these were proactively enabled by a previous commit but the features are not ready for on-prem use.

### Changed

- **ROS:** Read container notifications from engine level on detail (`recommendation_engines.<engine>.notifications`); list rows use `recommendations.notification_codes` for warning badges (ADR-0293 / performance audit A-2).
- **ROS:** Replaced the optimizations breakdown boxplot with a percentile-band chart (P50-P95, P95-P99 bands, median line, and daily max dots) for the digest-based plots API response.
- **H-3:** OCP breakdown optimizations tab now shares a single ROS list API fetch between `OptimizationsProjectsTable` and `OptimizationsContainersTable`, eliminating a duplicate request on page load.
- **H-2:** Removed ~370 lines of hardcoded mock data from `optimizationsProjectsTable.tsx`. The projects table on the ROS/Optimizations breakdown page previously always showed fake hardcoded data regardless of the API response; it now displays real data from the API.
- **H-1:** `OptimizationsBadge` and `OptimizationsSummary` now pass `limit=1` to the ROS list API, reducing wasted backend work by ~99% for count-only requests.
- **S4/H-4:** ROS list calls now pass explicit `term=short_term` and `engine=cost` query params for stable projection and cache keys.
- **H-5:** Optimizations tables prefer `after=<meta.next_cursor>` when advancing to the next page; offset remains the fallback for page-one and backward navigation.
- **H-6:** Badge and summary read `meta.count` from a shared Redux count cache populated by any list response, avoiding duplicate `limit=1` fetches when the table has already loaded.
