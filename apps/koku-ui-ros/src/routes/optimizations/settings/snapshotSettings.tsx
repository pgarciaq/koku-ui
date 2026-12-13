import {
  ActionGroup,
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardTitle,
  Form,
  FormGroup,
  FormHelperText,
  Grid,
  GridItem,
  HelperText,
  HelperTextItem,
  NumberInput,
  PageSection,
  Spinner,
  Switch,
  TextInput,
  Title,
  Tooltip,
} from '@patternfly/react-core';
import { LockIcon } from '@patternfly/react-icons';
import type { SnapshotSettings, SnapshotSettingsUpdate } from 'api/ros/snapshotSettings';
import {
  clearSnapshotCostRate,
  fetchSnapshotSettings,
  formatRateForInput,
  resetSnapshotSettings,
  updateSnapshotSettings,
} from 'api/ros/snapshotSettings';
import { useLatestRequest } from 'hooks/useLatestRequest';
import messages from 'locales/messages';
import React, { useCallback, useEffect, useState } from 'react';
import { useIntl } from 'react-intl';

type ThresholdKey =
  'orphan_age_days' | 'never_restored_days' | 'stale_days' | 'redundant_threshold' | 'inventory_fresh_hours';

interface ThresholdField {
  help: keyof typeof messages;
  key: ThresholdKey;
  label: keyof typeof messages;
  max: number;
  min: number;
}

const THRESHOLD_FIELDS: ThresholdField[] = [
  {
    key: 'orphan_age_days',
    label: 'snapshotSettingsOrphanAgeDays',
    help: 'snapshotSettingsOrphanAgeDaysHelp',
    min: 1,
    max: 3650,
  },
  {
    key: 'never_restored_days',
    label: 'snapshotSettingsNeverRestoredDays',
    help: 'snapshotSettingsNeverRestoredDaysHelp',
    min: 1,
    max: 3650,
  },
  {
    key: 'stale_days',
    label: 'snapshotSettingsStaleDays',
    help: 'snapshotSettingsStaleDaysHelp',
    min: 1,
    max: 3650,
  },
  {
    key: 'redundant_threshold',
    label: 'snapshotSettingsRedundantThreshold',
    help: 'snapshotSettingsRedundantThresholdHelp',
    min: 1,
    max: 100,
  },
  {
    key: 'inventory_fresh_hours',
    label: 'snapshotSettingsInventoryFreshHours',
    help: 'snapshotSettingsInventoryFreshHoursHelp',
    min: 1,
    max: 168,
  },
];

type ThresholdFormState = Record<ThresholdKey, number>;
type ThresholdValidation = Partial<Record<ThresholdKey, string>>;

const MAX_RATE_PER_GIB_MONTH = 1000;

// #1205: this page saves in up to two requests (PUT thresholds, then DELETE the
// org rate). A failure in the second one used to report "save failed" and skip
// the reload, so the page never showed that the thresholds had committed.
type LoadOutcome = 'ok' | 'failed' | 'superseded';

const SnapshotSettingsPage: React.FC = () => {
  const intl = useIntl();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [settings, setSettings] = useState<SnapshotSettings | null>(null);
  const [formState, setFormState] = useState<ThresholdFormState | null>(null);
  const [validation, setValidation] = useState<ThresholdValidation>({});
  // Auto means "no org rate": savings use each cluster's cost-model storage
  // rate. It is the state the API reports when neither the tenant nor an admin
  // env var set a rate (#1092).
  const [autoRate, setAutoRate] = useState(true);
  const [rateInput, setRateInput] = useState('');
  // #1206: whether the operator edited the rate field since the last load. The
  // PUT carries the rate only when they did, so a threshold-only save cannot
  // replace a stored tenant rate with the 6-digit form the field displays.
  const [rateTouched, setRateTouched] = useState(false);
  const [rateError, setRateError] = useState<string | undefined>();
  const [alert, setAlert] = useState<{ variant: 'success' | 'danger'; message: string } | null>(null);

  // #1204 (V21-LEG1-K4-06): this surface never had the request guard the decay
  // page got in #1062. At the pin the rendered UI serializes loads (the
  // spinner branch replaces the whole form, including Save and Reset — the
  // only controls that start a load), so the guard is parity/defence in
  // depth: any future path that lets two loads overlap, or a StrictMode
  // double-mounted dev tree, gets last-writer-wins prevention for free.
  const latestSettingsRequest = useLatestRequest();

  const loadSettings = useCallback(async (): Promise<LoadOutcome> => {
    const isCurrent = latestSettingsRequest.begin();
    setIsLoading(true);
    setAlert(null);
    try {
      const response = await fetchSnapshotSettings();
      if (!isCurrent()) {
        return 'superseded';
      }
      const data = response.data;
      setSettings(data);
      setFormState({
        orphan_age_days: data.orphan_age_days,
        never_restored_days: data.never_restored_days,
        stale_days: data.stale_days,
        redundant_threshold: data.redundant_threshold,
        inventory_fresh_hours: data.inventory_fresh_hours,
      });
      const isTenantRate = data.cost_per_gib_month_usd_source === 'tenant';
      setAutoRate(!isTenantRate);
      setRateInput(
        isTenantRate && data.cost_per_gib_month_usd !== null ? formatRateForInput(data.cost_per_gib_month_usd) : ''
      );
      // The reloaded value is the new baseline: nothing is dirty yet.
      setRateTouched(false);
      setValidation({});
      setRateError(undefined);
    } catch {
      if (!isCurrent()) {
        return 'superseded';
      }
      // #1205: keep whatever was on screen. A reload that fails after a save
      // must not replace the page with "unable to load" when the save landed;
      // the caller decides the message. A failed FIRST load leaves settings
      // null, and the empty state below explains that.
      return 'failed';
    } finally {
      if (isCurrent()) {
        setIsLoading(false);
      }
    }
    return 'ok';
  }, [latestSettingsRequest]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const lockedFields = new Set(settings?.locked_fields ?? []);
  const settingsLocked = settings?.settings_locked ?? false;
  const isRateEnvLocked = lockedFields.has('cost_per_gib_month_usd');

  const validateThreshold = (key: ThresholdKey, value: number): string | undefined => {
    const field = THRESHOLD_FIELDS.find(f => f.key === key);
    if (!field) {
      return undefined;
    }
    return Number.isInteger(value) && value >= field.min && value <= field.max
      ? undefined
      : intl.formatMessage(messages.snapshotSettingsValidationRange, { max: field.max, min: field.min });
  };

  const handleThresholdChange = (key: ThresholdKey, value: number) => {
    const next = Math.max(0, Math.round(value));
    setFormState(prev => (prev ? { ...prev, [key]: next } : prev));
    setValidation(prev => ({ ...prev, [key]: validateThreshold(key, next) }));
  };

  const validateRate = (value: string): string | undefined => {
    if (value.trim() === '') {
      return intl.formatMessage(messages.snapshotSettingsValidationRateRequired);
    }
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > MAX_RATE_PER_GIB_MONTH) {
      return intl.formatMessage(messages.snapshotSettingsValidationRateRange);
    }
    return undefined;
  };

  const handleRateChange = (value: string) => {
    setRateInput(value);
    setRateTouched(true);
    setRateError(validateRate(value));
  };

  const handleAutoRateChange = (_event: React.FormEvent<HTMLInputElement>, checked: boolean) => {
    setAutoRate(checked);
    // Turning Auto off commits the input as the org rate, so an empty field is
    // an error now rather than `Number('') === 0` on save.
    setRateError(checked ? undefined : validateRate(rateInput));
  };

  const hasValidationErrors = Object.values(validation).some(Boolean) || (!autoRate && rateError !== undefined);

  // #1206: the field displays `formatRateForInput`'s 6 significant digits while
  // the column is a REAL (float4), so `0.07` is served as 0.07000000029802322.
  // Comparing Number(rateInput) against that raw value read the float32
  // artefact as an edit: the page was dirty on first paint and Save was enabled
  // before the operator touched anything. The baseline is the same display form
  // the field starts from, and the comparison is exact — a delta would swallow
  // real edits (0.001 is 1.4% of 0.07).
  const baselineRateInput =
    settings?.cost_per_gib_month_usd_source === 'tenant' && settings.cost_per_gib_month_usd !== null
      ? formatRateForInput(settings.cost_per_gib_month_usd)
      : '';

  const hasChanges = (() => {
    if (!settings || !formState) {
      return false;
    }
    if (THRESHOLD_FIELDS.some(field => formState[field.key] !== settings[field.key])) {
      return true;
    }
    if (autoRate) {
      return settings.cost_per_gib_month_usd_source === 'tenant';
    }
    // Auto off: leaving the per-cluster pricing is itself a change; with a
    // stored tenant rate only an edited field is.
    return settings.cost_per_gib_month_usd_source !== 'tenant' || rateInput !== baselineRateInput;
  })();

  const handleSave = async () => {
    if (!settings || !formState || hasValidationErrors || settingsLocked) {
      return;
    }
    setIsSaving(true);
    setAlert(null);
    const clearingRate = autoRate && settings.cost_per_gib_month_usd_source === 'tenant';
    const update: SnapshotSettingsUpdate = { ...formState };
    // #1206: the PUT omits the rate when the operator did not edit the field, so
    // a threshold-only save leaves a stored tenant rate exactly as served
    // instead of rewriting it with the 6-digit form the field displays. A new
    // override (no stored tenant rate) always carries the typed value.
    if (!autoRate && (rateTouched || settings.cost_per_gib_month_usd_source !== 'tenant')) {
      update.cost_per_gib_month_usd = Number(rateInput);
    }
    // PUT omits the rate by design, so a stored tenant rate survives it; the
    // narrow clear is what returns the org to per-cluster pricing.
    try {
      await updateSnapshotSettings(update);
    } catch {
      setAlert({ variant: 'danger', message: intl.formatMessage(messages.snapshotSettingsSaveError) });
      setIsSaving(false);
      return;
    }
    if (clearingRate) {
      try {
        await clearSnapshotCostRate();
      } catch {
        // #1205: the thresholds are committed; only the rate clear failed. Name
        // both halves and re-read so the residual rate is visible and the Save
        // button re-enables for another attempt.
        await loadSettings();
        setAlert({ variant: 'danger', message: intl.formatMessage(messages.snapshotSettingsPartialSave) });
        setIsSaving(false);
        return;
      }
    }
    // #1205: the banner is set AFTER the reload, which clears it — a success
    // message set before the load it triggers was never visible.
    const outcome = await loadSettings();
    if (outcome === 'ok') {
      setAlert({ variant: 'success', message: intl.formatMessage(messages.snapshotSettingsSaveSuccess) });
    } else if (outcome === 'failed') {
      setAlert({ variant: 'danger', message: intl.formatMessage(messages.snapshotSettingsSavedReloadError) });
    }
    setIsSaving(false);
  };

  const handleReset = async () => {
    if (settingsLocked) {
      return;
    }
    setIsSaving(true);
    setAlert(null);
    try {
      await resetSnapshotSettings();
    } catch {
      setAlert({ variant: 'danger', message: intl.formatMessage(messages.snapshotSettingsResetError) });
      setIsSaving(false);
      return;
    }
    const outcome = await loadSettings();
    if (outcome === 'ok') {
      setAlert({ variant: 'success', message: intl.formatMessage(messages.snapshotSettingsResetSuccess) });
    } else if (outcome === 'failed') {
      setAlert({ variant: 'danger', message: intl.formatMessage(messages.snapshotSettingsSavedReloadError) });
    }
    setIsSaving(false);
  };

  const isAutoRateSwitchDisabled = settingsLocked || isRateEnvLocked;
  const isRateInputDisabled = settingsLocked || isRateEnvLocked || autoRate;

  return (
    <PageSection hasBodyWrapper={false}>
      <Title headingLevel="h1" size="2xl" style={{ marginBottom: 8 }}>
        {intl.formatMessage(messages.snapshotSettingsTitle)}
      </Title>
      <p style={{ marginBottom: 24, color: 'var(--pf-t--global--text--color--subtle)' }}>
        {intl.formatMessage(messages.snapshotSettingsDesc)}
      </p>

      {alert && (
        <Alert
          isInline
          variant={alert.variant}
          title={alert.message}
          style={{ marginBottom: 16 }}
          actionClose={<Button variant="plain" onClick={() => setAlert(null)} aria-label="Close" />}
        />
      )}

      {settingsLocked && (
        <Alert
          isInline
          variant="info"
          title={intl.formatMessage(messages.snapshotSettingsLockedAlert)}
          style={{ marginBottom: 16 }}
        />
      )}

      {isLoading ? (
        <Spinner size="lg" aria-label="Loading settings" />
      ) : !settings || !formState ? (
        <Alert isInline variant="danger" title={intl.formatMessage(messages.snapshotSettingsLoadError)} />
      ) : (
        <Form isWidthLimited>
          <Card isCompact style={{ marginBottom: 24 }}>
            <CardTitle>{intl.formatMessage(messages.snapshotSettingsThresholdsTitle)}</CardTitle>
            <CardBody>
              <Grid hasGutter>
                {THRESHOLD_FIELDS.map(field => {
                  const fieldLocked = settingsLocked || lockedFields.has(field.key);
                  const error = validation[field.key];
                  return (
                    <GridItem key={field.key} md={6} sm={12}>
                      <FormGroup
                        label={
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                            {intl.formatMessage(messages[field.label])}
                            {fieldLocked && (
                              <Tooltip content={intl.formatMessage(messages.snapshotSettingsLockedTooltip)}>
                                <LockIcon color="var(--pf-t--global--text--color--subtle)" />
                              </Tooltip>
                            )}
                          </span>
                        }
                        fieldId={field.key}
                      >
                        <NumberInput
                          inputProps={{ id: field.key }}
                          inputAriaLabel={intl.formatMessage(messages[field.label])}
                          value={formState[field.key]}
                          min={field.min}
                          max={field.max}
                          isDisabled={fieldLocked}
                          onMinus={() => handleThresholdChange(field.key, formState[field.key] - 1)}
                          onPlus={() => handleThresholdChange(field.key, formState[field.key] + 1)}
                          onChange={event =>
                            handleThresholdChange(
                              field.key,
                              parseInt((event.target as HTMLInputElement).value, 10) || 0
                            )
                          }
                          validated={error ? 'error' : 'default'}
                          widthChars={6}
                        />
                        <FormHelperText>
                          <HelperText>
                            <HelperTextItem variant={error ? 'error' : 'default'}>
                              {error ?? intl.formatMessage(messages[field.help])}
                            </HelperTextItem>
                          </HelperText>
                        </FormHelperText>
                      </FormGroup>
                    </GridItem>
                  );
                })}
              </Grid>
            </CardBody>
          </Card>

          <Card isCompact>
            <CardTitle>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                {intl.formatMessage(messages.snapshotSettingsSavingsTitle)}
                {autoRate && <Badge isRead>{intl.formatMessage(messages.snapshotSettingsAutoBadge)}</Badge>}
                {isRateEnvLocked && (
                  <Tooltip content={intl.formatMessage(messages.snapshotSettingsLockedTooltip)}>
                    <LockIcon color="var(--pf-t--global--text--color--subtle)" />
                  </Tooltip>
                )}
              </span>
            </CardTitle>
            <CardBody>
              <FormGroup fieldId="snapshot-auto-rate">
                <Switch
                  id="snapshot-auto-rate"
                  label={intl.formatMessage(messages.snapshotSettingsAutoRateLabel)}
                  isChecked={autoRate}
                  isDisabled={isAutoRateSwitchDisabled}
                  onChange={handleAutoRateChange}
                  aria-label={intl.formatMessage(messages.snapshotSettingsAutoRateLabel)}
                />
                <FormHelperText>
                  <HelperText>
                    <HelperTextItem>
                      {intl.formatMessage(
                        isRateEnvLocked ? messages.snapshotSettingsRateEnvLocked : messages.snapshotSettingsAutoRateHelp
                      )}
                    </HelperTextItem>
                  </HelperText>
                </FormHelperText>
              </FormGroup>

              <FormGroup
                label={intl.formatMessage(messages.snapshotSettingsRateLabel)}
                fieldId="snapshot-rate"
                style={{ marginTop: 16 }}
              >
                <TextInput
                  id="snapshot-rate"
                  type="number"
                  value={rateInput}
                  isDisabled={isRateInputDisabled}
                  onChange={(_event, value) => handleRateChange(value)}
                  validated={rateError ? 'error' : 'default'}
                  style={{ maxWidth: 240 }}
                />
                {rateError && (
                  <FormHelperText>
                    <HelperText>
                      <HelperTextItem variant="error">{rateError}</HelperTextItem>
                    </HelperText>
                  </FormHelperText>
                )}
              </FormGroup>
            </CardBody>
          </Card>

          <ActionGroup style={{ marginTop: 24 }}>
            <Button
              variant="primary"
              onClick={handleSave}
              isDisabled={!hasChanges || hasValidationErrors || settingsLocked || isSaving}
              isLoading={isSaving}
            >
              {intl.formatMessage(messages.snapshotSettingsSave)}
            </Button>
            <Button variant="secondary" onClick={handleReset} isDisabled={settingsLocked || isSaving}>
              {intl.formatMessage(messages.snapshotSettingsResetDefaults)}
            </Button>
          </ActionGroup>
        </Form>
      )}
    </PageSection>
  );
};

export default SnapshotSettingsPage;
export { SnapshotSettingsPage };
