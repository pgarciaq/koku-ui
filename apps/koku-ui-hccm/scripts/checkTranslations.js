#!/usr/bin/env node
// checkTranslations.js — fail when a select/plural branch present in
// src/locales/messages.ts is missing from the compiled locales/data.json.
//
// Background (ros-ocp-backend#652): runtime resolves messages from data.json,
// not messages.ts. A wholly-missing message ID safely falls back to
// defaultMessage — but a missing BRANCH inside a compiled select/plural
// silently renders the `other` fallback (blank for the #637 hosted-cluster
// header). Unused/extra catalog keys are tolerated: only absent branches fail.
//
// #1063: a message with two constructs was only validated for the first one,
// and their branches were merged into one set. The comparison lives in
// `scripts/translation-branches.js` and works construct by construct.
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { branchSets, compiledBranchSets, missingBranches } = require('../../../scripts/translation-branches.js');

const dir = __dirname;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'check-translations-'));
try {
  execFileSync(
    'npx',
    ['formatjs', 'extract', 'src/locales/*.ts', '--out-file', path.join(tmp, 'messages.json')],
    { cwd: path.join(dir, '..'), stdio: 'pipe' }
  );
  const extracted = JSON.parse(fs.readFileSync(path.join(tmp, 'messages.json'), 'utf8'));
  const catalog = JSON.parse(fs.readFileSync(path.join(dir, '..', 'locales', 'data.json'), 'utf8'));
  const entries = catalog.en || catalog;

  const failures = [];
  for (const [id, msg] of Object.entries(extracted)) {
    const source = msg.defaultMessage || msg.message || '';
    let sourceSets;
    try {
      sourceSets = branchSets(source);
    } catch (err) {
      failures.push(`${id}: unparsable ICU message (${err.message})`);
      continue;
    }
    if (sourceSets.length === 0) {
      continue; // plain message: defaultMessage fallback covers absence
    }
    const compiled = entries[id];
    if (!compiled) {
      continue; // wholly-missing messages fall back safely; not this gate's concern
    }
    for (const failure of missingBranches(sourceSets, compiledBranchSets(compiled))) {
      failures.push(`${id}: ${failure}`);
    }
  }
  if (failures.length > 0) {
    console.error('Stale compiled translations in locales/data.json:');
    failures.forEach(f => console.error(`  ${f}`));
    console.error('Run `npm run translations` in this workspace and commit the result.');
    process.exit(1);
  }
  console.log('OK: all select/plural branches covered by locales/data.json');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
