/**
 * jest's automatic react-intl mock — hccm adoption of the mechanism #938 fixed
 * in koku-ui-ros (#939).
 *
 * formatMessage delegates to a REAL react-intl instance so ICU placeholders
 * interpolate exactly like production, and missing placeholder values fail
 * tests (MissingValueError -> FORMAT_ERROR; the app's runtime rethrows
 * non-MISSING_TRANSLATION errors — src/components/i18n/intl.ts — and this
 * mock mirrors that). The previous implementation returned
 * `defaultMessage + JSON.stringify(params)`, which masked broken placeholders
 * and let tests pin the raw un-interpolated string as an expectation (see
 * reportSummaryItem.test.tsx before #939).
 *
 * Known limitation (shared with ros): useIntl/createIntl return this fixed
 * instance, so messages passed to IntlProvider are not visible in tests —
 * components under test render via descriptor defaultMessages (the English
 * catalog text), which is what the assertions validate.
 */
const reactIntl = jest.requireActual('react-intl');
const reactActual = jest.requireActual('react');

// Real formatting, no messages: components pass descriptors carrying
// defaultMessage — the path they actually use (#938 D2). Identical
// semantics to the compiled catalog for English, without coupling test
// output to locales/data.json freshness. MISSING_TRANSLATION is expected
// without messages and filtered, like the app's runtime.
const realIntl = reactIntl.createIntl(
  {
    locale: 'en',
    defaultLocale: 'en',
    onError: error => {
      if (error?.code === 'MISSING_TRANSLATION') {
        return;
      }
      throw error;
    },
  },
  reactIntl.createIntlCache()
);

const intl = {
  ...realIntl,
  formatDate: jest.fn(() => ''), // Dates won't match snapshots during PR builds
  formatDateTimeRange: jest.fn(() => ''), // Dates won't match snapshots during PR builds
  formatNumber: jest.fn(v => v),
  // Used by getCurrencySymbol; mimic Intl.NumberFormat(...).formatToParts.
  // Preserved from hccm's previous mock (#939): the fallback shape is what
  // keeps currency lookups working when a locale/option combination is
  // unavailable in the test environment.
  formatNumberToParts: jest.fn((value: number, options?: any) => {
    try {
      return new Intl.NumberFormat('en', options).formatToParts(value);
    } catch {
      // Fallback minimal shape if environment lacks formatToParts for given options
      const currency = options?.currency || '';
      // Basic symbol map for common currencies used in tests
      const symbolMap: Record<string, string> = {
        USD: '$',
        EUR: '€',
        GBP: '£',
        JPY: '¥',
        CAD: 'CA$',
        AUD: 'A$',
        SGD: 'S$',
      };
      const symbol = symbolMap[currency] || currency;
      return [{ type: 'currency', value: symbol }];
    }
  }),
};

module.exports = {
  ...reactIntl,
  createIntl: () => intl,
  defineMessages: jest.fn(v => v),
  // #939: react-intl's real injectIntl (adopted in #938) throws
  // "Could not find required `intl` object" when the component has no
  // <IntlProvider> ancestry — and hccm's suite renders provider-free on
  // purpose (20 suites would otherwise need one). This HOC injects the same
  // fixed instance useIntl returns, which keeps #938's point (wrapped
  // components get a real `intl` prop instead of the old jest.fn(v => v)
  // silent unwrapping) without requiring a provider in every test.
  injectIntl: (WrappedComponent: any) => {
    const WithIntl = (props: any) => reactActual.createElement(WrappedComponent, { ...props, intl });
    WithIntl.displayName = `injectIntl(${WrappedComponent.displayName || WrappedComponent.name || 'Component'})`;
    return WithIntl;
  },
  useIntl: () => intl,
};
