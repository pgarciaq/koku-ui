// translation-branches.js — ICU select/plural branch comparison shared by the
// per-app `scripts/checkTranslations.js` gates (#1063, #1211).
//
// The previous scanner found the FIRST select/plural construct in a message and
// stopped at its closing brace, so `nodeColdStartDesc` (`minDays` + `currentDays`)
// and `optimizationsTabSummarySavingsSplit` (`savingsCount` + `costCount`) never
// had their second construct's branches validated. It also merged every
// construct's option names into one set, so deleting a branch that another
// construct still carried was invisible.
//
// This module returns one entry per construct, in traversal order, and compares
// a source message against the compiled catalog construct by construct.
//
// #1211: entries also carry the argument the construct switches on, and the
// chain of parent option keys for a nested construct. Matching by branch overlap
// alone could credit one argument's construct with another argument's branches:
// in `{a, plural, =0 {…} other {…}} and {b, plural, one {…} other {…}}` a catalog
// where `a` lost `=0` and `b` gained it was certified, because `a`'s set scored
// a higher overlap against `b`'s construct than against its own. Pairing is now
// keyed by (argument, nesting path); overlap only breaks a tie inside one
// construct's own bucket.
const { parse, TYPE } = require('@formatjs/icu-messageformat-parser');

const BRANCH_TYPES = new Set([TYPE.select, TYPE.plural]);

/**
 * branchSets returns one entry per select/plural/selectordinal construct in an
 * ICU message, in traversal order (nested constructs follow their parent's
 * options). Each entry is:
 *
 *   { arg: 'count', path: [], branches: ['one', 'other'] }
 *
 * `arg` is the argument the construct switches on, `path` the option keys a
 * nested construct sits under (so `{a, select, x {{b, plural, …}} other {…}}`
 * yields `path: ['x']` for `b`), and `branches` the sorted option names.
 */
function branchSets(message) {
  const out = [];
  walk(parse(message), out, []);
  return out;
}

/**
 * compiledBranchSets reads the same entries from a formatjs-compiled AST node
 * (the arrays stored in locales/data.json).
 */
function compiledBranchSets(node) {
  const out = [];
  walkCompiled(node, out, []);
  return out;
}

function entry(arg, path, options) {
  return { arg, path: path.slice(), branches: Object.keys(options).sort() };
}

function walk(nodes, out, path) {
  if (!Array.isArray(nodes)) {
    return;
  }
  for (const node of nodes) {
    if (!node || typeof node !== 'object') {
      continue;
    }
    if (BRANCH_TYPES.has(node.type)) {
      out.push(entry(node.value, path, node.options));
      for (const [optionKey, option] of Object.entries(node.options)) {
        walk(option.value, out, path.concat(optionKey));
      }
      continue;
    }
    // Tag elements keep their children in `children`; recurse into any array
    // so a construct nested in a tag is still found.
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) {
        walk(value, out, path);
      }
    }
  }
}

function walkCompiled(node, out, path) {
  if (Array.isArray(node)) {
    node.forEach(child => walkCompiled(child, out, path));
    return;
  }
  if (!node || typeof node !== 'object') {
    return;
  }
  if (node.options && typeof node.options === 'object') {
    out.push(entry(node.value, path, node.options));
    for (const [optionKey, option] of Object.entries(node.options)) {
      walkCompiled(option && option.value, out, path.concat(optionKey));
    }
    return;
  }
  Object.values(node).forEach(child => walkCompiled(child, out, path));
}

const bucketKey = entry => JSON.stringify([entry.arg, entry.path]);

const where = entry =>
  `for argument '${entry.arg}'` + (entry.path.length > 0 ? ` under {${entry.path.join(' → ')}}` : '');

/**
 * crossingHint names the argument that does carry a branch this construct lost,
 * which is the shape #1211 missed: the catalog has the branch, under the wrong
 * argument.
 */
function crossingHint(entry, branches, compiledSets) {
  const elsewhere = new Map();
  for (const candidate of compiledSets) {
    if (candidate.arg === entry.arg) {
      continue;
    }
    const shared = branches.filter(branch => candidate.branches.includes(branch));
    if (shared.length > 0) {
      elsewhere.set(candidate.arg, shared);
    }
  }
  if (elsewhere.size === 0) {
    return '';
  }
  const parts = [...elsewhere].map(([arg, shared]) => `'${shared.join("', '")}' appears under argument '${arg}'`);
  return ` — ${parts.join('; ')}`;
}

/**
 * missingBranches pairs each source construct with an unconsumed compiled
 * construct for the same (argument, nesting path) and returns one message per
 * uncovered source construct. A compiled catalog that dropped a whole construct
 * is reported as such instead of having its branches merged into a sibling, and
 * branches that moved to another argument are reported by name.
 */
function missingBranches(sourceSets, compiledSets) {
  const failures = [];
  const buckets = new Map();

  for (const compiled of compiledSets) {
    const key = bucketKey(compiled);
    if (!buckets.has(key)) {
      buckets.set(key, []);
    }
    buckets.get(key).push(compiled);
  }

  sourceSets.forEach((source, index) => {
    const label = `select/plural #${index + 1} {${source.branches.join(', ')}} ${where(source)}`;
    const bucket = buckets.get(bucketKey(source)) || [];
    let best = -1;
    let bestOverlap = -1;
    let bestExtras = Number.POSITIVE_INFINITY;

    // A message may use one argument twice at the same depth; overlap only
    // orders candidates inside this bucket, so it can never reach another
    // argument's construct.
    bucket.forEach((candidate, candidateIndex) => {
      const overlap = source.branches.filter(branch => candidate.branches.includes(branch)).length;
      const extras = candidate.branches.length - overlap;
      if (overlap > bestOverlap || (overlap === bestOverlap && extras < bestExtras)) {
        best = candidateIndex;
        bestOverlap = overlap;
        bestExtras = extras;
      }
    });

    if (best === -1 || bestOverlap === 0) {
      failures.push(
        `branches '${source.branches.join("', '")}' missing from locales/data.json ` +
          `(${label}; the catalog has no construct for this argument)` +
          crossingHint(source, source.branches, compiledSets)
      );
      return;
    }

    const compiled = bucket[best];
    const missing = source.branches.filter(branch => !compiled.branches.includes(branch));
    if (missing.length > 0) {
      failures.push(
        `branches '${missing.join("', '")}' missing from locales/data.json ` +
          `(${label}; catalog has {${compiled.branches.join(', ')}})` +
          crossingHint(source, missing, compiledSets)
      );
      return;
    }
    bucket.splice(best, 1);
  });

  return failures;
}

module.exports = { branchSets, compiledBranchSets, missingBranches };
