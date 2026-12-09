// message-usage.js — find message ids in a catalog that no code path can render.
//
// `checkTranslations.js` validates used ids against the compiled catalog; this
// is the other direction (#1064). An id nothing references is still extracted,
// compiled into locales/data.json and pushed into locales/translations.json, so
// every translator run pays for a string that can never appear.
//
// What counts as a reference:
//   - `messages.someId`                      direct member access
//   - a quoted string equal to the id        `messageKey: 'x'`, `field.label`,
//                                            `entry.id` — tables resolved by a
//                                            `messages[key]` lookup elsewhere
//   - `messages[`prefix${expr}suffix`]`      a template lookup; every id matching
//                                            the literal parts is considered used
//
// Test files are scanned separately: an id reachable only from a test ships in
// the catalog for no production reason, so it is reported as such (and can be
// allowlisted when the test is the reason the id exists).
const fs = require('fs');
const path = require('path');

const SOURCE_FILE = /\.tsx?$/;
const TEST_FILE = /\.test\.tsx?$/;

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return walk(full);
    }
    return SOURCE_FILE.test(entry.name) ? [full] : [];
  });
}

/** ids from a `messages.ts` object literal, in source order */
function catalogIds(source) {
  const ids = [];
  for (const match of source.matchAll(/^\s{4}id: '([^']+)',$/gm)) {
    ids.push(match[1]);
  }
  return ids;
}

/**
 * catalogEntries pairs each object key with the `id` it declares. They must
 * match: code looks the message up as `messages.<key>` while react-intl and
 * formatjs extract/compile by `<id>`, so a mismatch is a message that renders
 * under a name nobody can find (and an id that no key can reach).
 */
function catalogEntries(source) {
  const entries = [];
  let key = null;
  let line = 0;
  source.split('\n').forEach((text, index) => {
    const start = text.match(/^\s{2}(\w+): \{$/);
    if (start) {
      key = start[1];
      line = index + 1;
      return;
    }
    const id = text.match(/^\s{4}id: '([^']+)',$/);
    if (id && key) {
      entries.push({ key, id: id[1], line });
      key = null;
    }
  });
  return entries;
}

/** a `messages[`...${expr}...`]` body, as a matcher over catalog ids */
function templateMatcher(body) {
  const escaped = body
    .split(/\$\{[^}]*\}/)
    .map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('[\\s\\S]*');
  return new RegExp(`^${escaped}$`);
}

function references(files) {
  const direct = new Set();
  const literals = new Set();
  const templates = [];
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    for (const match of source.matchAll(/messages\.(\w+)/g)) {
      direct.add(match[1]);
    }
    for (const match of source.matchAll(/['"]([A-Za-z0-9_]+)['"]/g)) {
      literals.add(match[1]);
    }
    for (const match of source.matchAll(/messages\[`([^`]*)`\]/g)) {
      templates.push(templateMatcher(match[1]));
    }
  }
  return { direct, literals, templates };
}

/**
 * findUnused returns the catalog ids with no production reference, plus the
 * entries whose declared id does not match their object key.
 *
 * @param {{srcDir: string, catalogFile: string, allowlist?: string[]}} args
 * @returns {{unused: string[], testOnly: string[], mismatched: Array<{key: string, id: string, line: number}>, total: number}}
 */
function findUnused({ srcDir, catalogFile, allowlist = [] }) {
  const source = fs.readFileSync(catalogFile, 'utf8');
  const ids = catalogIds(source);
  const mismatched = catalogEntries(source).filter(entry => entry.key !== entry.id);
  const files = walk(srcDir);
  const production = references(files.filter(file => file !== catalogFile && !TEST_FILE.test(file)));
  const tests = references(files.filter(file => TEST_FILE.test(file)));

  const isUsed = refs => id =>
    refs.direct.has(id) || refs.literals.has(id) || refs.templates.some(template => template.test(id));

  const allowed = new Set(allowlist);
  const unused = [];
  const testOnly = [];
  for (const id of ids) {
    if (allowed.has(id) || isUsed(production)(id)) {
      continue;
    }
    if (isUsed(tests)(id)) {
      testOnly.push(id);
    } else {
      unused.push(id);
    }
  }
  return { unused, testOnly, mismatched, total: ids.length };
}

module.exports = { findUnused, catalogIds, catalogEntries, templateMatcher };
