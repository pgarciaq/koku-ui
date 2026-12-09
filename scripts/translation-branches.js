// translation-branches.js — ICU select/plural branch comparison shared by the
// per-app `scripts/checkTranslations.js` gates (#1063).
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
const { parse, TYPE } = require('@formatjs/icu-messageformat-parser');

const BRANCH_TYPES = new Set([TYPE.select, TYPE.plural]);

/**
 * branchSets returns the option names of every select/plural/selectordinal
 * construct in an ICU message, one sorted array per construct, in traversal
 * order (nested constructs follow their parent's options).
 */
function branchSets(message) {
  const out = [];
  walk(parse(message), out);
  return out;
}

/**
 * compiledBranchSets reads the same constructs from a formatjs-compiled AST
 * node (the arrays stored in locales/data.json).
 */
function compiledBranchSets(node) {
  const out = [];
  walkCompiled(node, out);
  return out;
}

function walk(nodes, out) {
  if (!Array.isArray(nodes)) {
    return;
  }
  for (const node of nodes) {
    if (!node || typeof node !== 'object') {
      continue;
    }
    if (BRANCH_TYPES.has(node.type)) {
      out.push(Object.keys(node.options).sort());
      for (const option of Object.values(node.options)) {
        walk(option.value, out);
      }
      continue;
    }
    // Tag elements keep their children in `children`; recurse into any array
    // so a construct nested in a tag is still found.
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) {
        walk(value, out);
      }
    }
  }
}

function walkCompiled(node, out) {
  if (Array.isArray(node)) {
    node.forEach(child => walkCompiled(child, out));
    return;
  }
  if (!node || typeof node !== 'object') {
    return;
  }
  if (node.options && typeof node.options === 'object') {
    out.push(Object.keys(node.options).sort());
  }
  Object.values(node).forEach(child => walkCompiled(child, out));
}

/**
 * missingBranches pairs each source construct with an unconsumed compiled
 * construct that covers it and returns one message per uncovered source
 * construct. Constructs are matched by branch overlap, so a compiled catalog
 * that dropped a whole construct is reported as such instead of having its
 * branches merged into a sibling.
 */
function missingBranches(sourceSets, compiledSets) {
  const remaining = compiledSets.slice();
  const failures = [];

  sourceSets.forEach((set, index) => {
    const label = `select/plural #${index + 1} {${set.join(', ')}}`;
    let best = -1;
    let bestOverlap = -1;
    let bestExtras = Number.POSITIVE_INFINITY;

    remaining.forEach((candidate, candidateIndex) => {
      const overlap = set.filter(branch => candidate.includes(branch)).length;
      const extras = candidate.length - overlap;
      if (overlap > bestOverlap || (overlap === bestOverlap && extras < bestExtras)) {
        best = candidateIndex;
        bestOverlap = overlap;
        bestExtras = extras;
      }
    });

    if (best === -1 || bestOverlap === 0) {
      failures.push(`branches '${set.join("', '")}' missing from locales/data.json (${label})`);
      return;
    }

    const compiled = remaining[best];
    const missing = set.filter(branch => !compiled.includes(branch));
    if (missing.length > 0) {
      failures.push(
        `branches '${missing.join("', '")}' missing from locales/data.json (${label}; catalog has {${compiled.join(', ')}})`
      );
      return;
    }
    remaining.splice(best, 1);
  });

  return failures;
}

module.exports = { branchSets, compiledBranchSets, missingBranches };
