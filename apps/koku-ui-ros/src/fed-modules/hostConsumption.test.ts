import fs from 'fs';
import path from 'path';

// The exposure list is plain CommonJS outside `src` so it can be loaded without
// instantiating webpack; see `fed-modules.manifest.js`.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const exposedModules: Record<string, string> = require('../../fed-modules.manifest.js');

const REPO_ROOT = path.resolve(__dirname, '../../../..');
const HOST_SCOPE = 'costManagementRos';
const FED_MODULES_DIR = path.resolve(__dirname);

/**
 * `optimizationsWrapper.tsx` is the Redux/Intl wrapper the other modules use, not
 * a remote module, so it is expected on disk without an exposure entry.
 */
const SHARED_HELPERS = ['optimizationsWrapper.tsx'];

/**
 * asyncComponentAttributes returns the attribute text of every `<AsyncComponent
 * .../>` in a source file, so `scope` and `module` can be read from the same
 * tag. A naive regex breaks on `fallback={<div>Loading…</div>}`, which contains
 * a `>`; the scan therefore tracks quotes and brace depth.
 */
export function asyncComponentAttributes(source: string): string[] {
  const out: string[] = [];
  const tag = /<AsyncComponent\b/g;
  let match: RegExpExecArray | null;
  while ((match = tag.exec(source))) {
    let index = tag.lastIndex;
    let quote: string | null = null;
    let braces = 0;
    for (; index < source.length; index += 1) {
      const char = source[index];
      if (quote) {
        if (char === quote && source[index - 1] !== '\\') {
          quote = null;
        }
        continue;
      }
      if (char === '"' || char === "'") {
        quote = char;
      } else if (char === '{') {
        braces += 1;
      } else if (char === '}') {
        braces -= 1;
      } else if (char === '>' && braces === 0) {
        break;
      }
    }
    out.push(source.slice(tag.lastIndex, index));
    tag.lastIndex = index + 1;
  }
  return out;
}

function listSources(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') {
        continue;
      }
      out.push(...listSources(full));
      continue;
    }
    if (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts')) {
      out.push(full);
    }
  }
  return out;
}

/** Modules any app or lib consumes through the ROS federated scope. */
export function consumedModules(): Map<string, string> {
  const consumers = new Map<string, string>();
  const roots = ['apps', 'libs'].map(dir => path.join(REPO_ROOT, dir));
  for (const root of roots) {
    for (const source of listSources(root)) {
      const text = fs.readFileSync(source, 'utf8');
      if (!text.includes(`scope="${HOST_SCOPE}"`)) {
        continue;
      }
      for (const attributes of asyncComponentAttributes(text)) {
        if (!attributes.includes(`scope="${HOST_SCOPE}"`)) {
          continue;
        }
        const name = /module="([^"]+)"/.exec(attributes)?.[1];
        if (name && !consumers.has(name)) {
          consumers.set(name, path.relative(REPO_ROOT, source));
        }
      }
    }
  }
  return consumers;
}

describe('koku-ui-ros federated exposures', () => {
  const consumed = consumedModules();

  it('finds the host consumers', () => {
    // Guards the scan itself: a broken extractor would make every case below pass.
    expect(consumed.size).toBeGreaterThan(15);
  });

  it('exposes every module a host consumes', () => {
    const missing = [...consumed.entries()].filter(([name]) => !(name in exposedModules));
    expect(missing.map(([name, file]) => `${name} (consumed by ${file})`)).toEqual([]);
  });

  it('exposes every wrapper on disk', () => {
    const unexposed = fs
      .readdirSync(FED_MODULES_DIR)
      .filter(file => file.endsWith('Wrapper.tsx'))
      .filter(file => !file.includes('.test.'))
      .filter(file => !SHARED_HELPERS.includes(file))
      .map(file => file.replace(/Wrapper\.tsx$/, ''))
      .map(base => `./${base.charAt(0).toUpperCase()}${base.slice(1)}`)
      .filter(name => !(name in exposedModules));
    expect(unexposed).toEqual([]);
  });
});
