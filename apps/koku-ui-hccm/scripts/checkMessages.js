#!/usr/bin/env node
// checkMessages.js — fail when a message id in src/locales/messages.ts has no
// reference in src/ (#1064).
//
// `checkTranslations.js` catches a used id that is missing from the compiled
// catalog. This catches the reverse: an id that ships in locales/data.json (and
// locales/translations.json, so every translator run) but that no code path can
// render. It also rejects an entry whose declared `id` differs from its object
// key, because code looks messages up by key while formatjs extracts by id.
// Run as part of `npm run check:translations` so CI enforces it.
//
// #1211: it also compares the translator export (locales/translations.json)
// with the catalog in both directions. A stale export keeps feeding removed ids
// to translators and never offers the ids added since it was generated — the
// HCCM export had drifted both ways (11 stale, 10 missing).
const path = require('path');

const { exportDrift, findUnused } = require('../../../scripts/message-usage.js');

const appRoot = path.join(__dirname, '..');
const catalogFile = path.join(appRoot, 'src', 'locales', 'messages.ts');

// Ids that must ship without a src/ reference. Empty today: every id in this
// app's catalog is reachable. Add an entry only with a comment naming why the
// string has to ship (e.g. a backend-emitted key the UI maps by prefix).
const ALLOWLIST = [];

const { unused, testOnly, mismatched, total } = findUnused({
  srcDir: path.join(appRoot, 'src'),
  catalogFile,
  allowlist: ALLOWLIST,
});

const drift = exportDrift({
  catalogFile,
  exportFile: path.join(appRoot, 'locales', 'translations.json'),
});

const exportClean = drift.error === null && drift.missing.length === 0 && drift.stale.length === 0;

if (unused.length === 0 && testOnly.length === 0 && mismatched.length === 0 && exportClean) {
  console.log(`OK: all ${total} message ids are referenced by src/, and locales/translations.json matches the catalog`);
  process.exit(0);
}

let failed = false;

if (unused.length > 0 || testOnly.length > 0) {
  failed = true;
  console.error('Unreferenced message ids in src/locales/messages.ts:');
  unused.forEach(id => console.error(`  ${id}`));
  testOnly.forEach(id => console.error(`  ${id} (referenced only from tests)`));
  console.error(
    `\n${unused.length + testOnly.length} of ${total} ids have no production reader. ` +
      'Delete them, or add an entry to scripts/checkMessages.js with the reason it must ship.'
  );
}

if (mismatched.length > 0) {
  failed = true;
  console.error('Catalog entries whose declared id does not match their key:');
  mismatched.forEach(({ key, id, line }) => console.error(`  ${key} (line ${line}) declares id '${id}'`));
  console.error('Code looks messages up by key; formatjs extracts and compiles by id.');
}

if (drift.error) {
  failed = true;
  console.error(`Cannot read the translator export: ${drift.error}`);
} else if (drift.missing.length > 0 || drift.stale.length > 0) {
  failed = true;
  console.error('locales/translations.json is out of step with src/locales/messages.ts:');
  drift.missing.forEach(id => console.error(`  missing from the export: ${id}`));
  drift.stale.forEach(id => console.error(`  stale in the export:   ${id}`));
  console.error('\nRun `npm run translations` in this workspace and commit the result.');
}

process.exit(failed ? 1 : 0);
