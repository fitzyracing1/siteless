#!/usr/bin/env node
// Update the vendored core in an existing service:  npm run sync-core -- ../siteless-<name>
// Copies packages/core/src over <dir>/vendor/siteless-core and restamps CORE_VERSION.json.
// Touches nothing else. Review the diff and run the service's tests afterwards.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { vendorCore, coreFingerprint } from './new.mjs';

const dir = resolve(process.argv[2] || '');
if (!process.argv[2] || !existsSync(join(dir, 'vendor', 'siteless-core', 'CORE_VERSION.json'))) {
  console.error('usage: npm run sync-core -- <path to a service made with npm run new>');
  process.exit(1);
}
const before = coreFingerprint(join(dir, 'vendor', 'siteless-core'));
vendorCore(dir);
const after = coreFingerprint(join(dir, 'vendor', 'siteless-core'));
console.log(before === after ? 'vendored core already up to date' : `vendored core updated (${before.slice(0, 12)} -> ${after.slice(0, 12)}); run npm test in ${dir}`);
