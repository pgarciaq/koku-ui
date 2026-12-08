import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import vm from 'vm';

const REPO_ROOT = path.resolve(__dirname, '../../../..');
const SHIM_PATH = path.resolve(REPO_ROOT, 'libs/onprem-cloud-deps/src/unleash/proxy-client-react.ts');

/**
 * The four bundles that alias `@unleash` to the shim. Each one must keep
 * defining the replaced expression, or its flag list is dead again (#1043).
 */
const ONPREM_WEBPACK_CONFIGS = [
  'apps/koku-ui-onprem/webpack.config.ts',
  'apps/koku-ui-hccm/webpack-onprem.config.ts',
  'apps/koku-ui-ros/webpack-onprem.config.ts',
  'apps/rbac-ui-onprem/webpack.config.ts',
];

type Shim = {
  useFlag: (feature: string) => boolean;
  useUnleashClient: () => { isEnabled: (feature: string) => boolean };
};

/**
 * loadShim evaluates the shim the way a webpack bundle runs it: DefinePlugin has
 * already pasted the flag list over the expression, and the global `process`
 * does not exist. `typescript` transpiles the real source so the assertions
 * cannot drift from the file that ships.
 */
const loadShim = (flagsLiteral: string): { shim: Shim; source: string } => {
  const source = fs.readFileSync(SHIM_PATH, 'utf8');
  const replaced = source.split('process.env.ONPREM_UNLEASH_FLAGS').join(JSON.stringify(flagsLiteral));
  const js = ts.transpileModule(replaced, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;

  const module = { exports: {} as Record<string, unknown> };
  // No `process`: the browser has none, and that absence is the whole bug.
  vm.runInNewContext(js, { module, exports: module.exports, console });

  return { shim: module.exports as Shim, source };
};

describe('on-prem unleash shim (#1043)', () => {
  it('honours ONPREM_UNLEASH_FLAGS when the bundle has no process', () => {
    const { shim } = loadShim('cost-management.koku-ui-ros.debug, cost-management.koku-ui-hccm.exports');

    expect(shim.useFlag('cost-management.koku-ui-ros.debug')).toBe(true);
    expect(shim.useUnleashClient().isEnabled('cost-management.koku-ui-hccm.exports')).toBe(true);
  });

  it('keeps the built-in defaults alongside the env list', () => {
    const { shim } = loadShim('cost-management.koku-ui-ros.debug');

    expect(shim.useFlag('cost-management.koku-ui-hccm.price-list')).toBe(true);
    expect(shim.useFlag('cost-management.koku-ui-ros.box-plot')).toBe(true);
  });

  it('leaves flags unset when the list is empty or has separators only', () => {
    for (const literal of ['', ' , ,']) {
      const { shim } = loadShim(literal);
      expect({ literal, enabled: shim.useFlag('cost-management.koku-ui-ros.debug') }).toEqual({
        literal,
        enabled: false,
      });
    }
  });

  it('never gates the replaced expression behind a typeof process check', () => {
    // `typeof process === 'undefined'` is true in every browser, so that guard
    // returns before DefinePlugin's literal is read. Comments are stripped so
    // this test only judges executable code, not the explanation above.
    const { source } = loadShim('');
    const code = source
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map(line => line.replace(/\/\/.*$/, ''))
      .join('\n');
    expect(code).not.toMatch(/typeof\s+process/);
  });

  it('keeps every on-prem bundle defining the flag list', () => {
    const missing: string[] = [];
    for (const relative of ONPREM_WEBPACK_CONFIGS) {
      const file = path.resolve(REPO_ROOT, relative);
      const contents = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      if (!contents.includes("'process.env.ONPREM_UNLEASH_FLAGS'")) {
        missing.push(relative);
      }
    }
    expect(missing).toEqual([]);
  });
});
