#!/usr/bin/env node
// checkMessages.js — fail when a message id in src/locales/messages.ts has no
// reference in src/ (#1064).
//
// `checkTranslations.js` catches a used id that is missing from the compiled
// catalog. This catches the reverse: an id that ships in locales/data.json (and
// locales/translations.json, so every translator run) but that no code path can
// render. Run as part of `npm run check:translations` so CI enforces it.
const path = require('path');

const { findUnused } = require('../../../scripts/message-usage.js');

const appRoot = path.join(__dirname, '..');

// Ids that must ship without a src/ reference. Empty today: every id in this
// app's catalog is reachable. Add an entry only with a comment naming why the
// string has to ship (e.g. a backend-emitted key the UI maps by prefix).
const ALLOWLIST = [];

const { unused, testOnly, mismatched, total } = findUnused({
  srcDir: path.join(appRoot, 'src'),
  catalogFile: path.join(appRoot, 'src', 'locales', 'messages.ts'),
  allowlist: ALLOWLIST,
});

if (unused.length > 0 || testOnly.length > 0) {
  console.error('Unreferenced message ids in src/locales/messages.ts:');
  unused.forEach(id => console.error(`  ${id}`));
  testOnly.forEach(id => console.error(`  ${id} (referenced only from tests)`));
  console.error(
    `\n${unused.length + testOnly.length} of ${total} ids have no production reader. ` +
      'Delete them, or add an entry to scripts/checkMessages.js with the reason it must ship.'
  );
  process.exit(1);
}

console.log(`OK: all ${total} message ids are referenced by src/`);
