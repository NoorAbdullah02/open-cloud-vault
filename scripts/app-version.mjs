#!/usr/bin/env node
/**
 * Single source of truth for the app version: `apps/mobile/pubspec.yaml`.
 *
 *   version: 1.0.74+74
 *            ^^^^^^^ ^^
 *            semver  build number
 *
 * The in-app updater parses the build number out of a `v1.0.<build>` release
 * tag (see apps/mobile/lib/core/updater_service.dart), so the tag's patch
 * component and the build number must stay equal.
 *
 * Usage:
 *   node scripts/app-version.mjs                     # prints version=/build=/tag=
 *   node scripts/app-version.mjs --sync-generated    # ...and refreshes generated files
 *   node scripts/app-version.mjs --pubspec <path>    # read another pubspec (tests)
 *
 * Output lines are shell-friendly (`KEY=value`), so workflows can do:
 *   OUT=$(node scripts/app-version.mjs --sync-generated); eval "$OUT"
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function fail(message) {
  console.error(`::error::${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const args = { pubspec: resolve(repoRoot, 'apps/mobile/pubspec.yaml'), sync: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--sync-generated') {
      args.sync = true;
    } else if (arg === '--pubspec') {
      const value = argv[i + 1];
      if (!value) fail('--pubspec needs a path');
      args.pubspec = resolve(process.cwd(), value);
      i += 1;
    } else {
      fail(`Unknown argument: ${arg}`);
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));

let pubspec = '';
try {
  pubspec = readFileSync(args.pubspec, 'utf8');
} catch {
  fail(`Could not read ${args.pubspec}`);
}

const versionLine = pubspec.split(/\r?\n/).find((line) => /^version:/.test(line.trim()));
if (!versionLine) fail(`${args.pubspec} has no 'version:' line`);

const raw = versionLine.replace(/^version:/, '').trim();
if (!raw.includes('+')) {
  fail(`pubspec version '${raw}' must be '<semver>+<build>' (e.g. 1.0.75+75)`);
}

const [version, build] = raw.split('+');
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  fail(`Unsupported version '${version}' in pubspec (expected MAJOR.MINOR.PATCH)`);
}
if (!/^\d+$/.test(build)) {
  fail(`Build number '${build}' in pubspec must be numeric`);
}

const majorMinor = version.split('.').slice(0, 2).join('.');
const patch = version.split('.')[2];

if (majorMinor !== '1.0') {
  fail(
    `Version ${version} is outside the v1.0.x scheme the in-app updater parses. ` +
      'Update apps/mobile/lib/core/updater_service.dart before releasing it.',
  );
}
if (patch !== build) {
  fail(
    `pubspec version '${raw}' must keep patch and build in sync (e.g. 1.0.75+75); ` +
      'the release tag patch is the build number phones compare against.',
  );
}

const tag = `v${version}`;

if (args.sync) {
  const banner = '// Generated from apps/mobile/pubspec.yaml by scripts/app-version.mjs — do not edit.\n';
  writeFileSync(
    resolve(repoRoot, 'apps/api/src/common/app-version.generated.ts'),
    `${banner}export const APP_VERSION = '${version}';\n` +
      `export const APP_BUILD_NUMBER = ${build};\n` +
      `export const APP_VERSION_TAG = '${tag}';\n`,
  );
  writeFileSync(
    resolve(repoRoot, 'apps/mobile/lib/core/app_version.generated.dart'),
    `${banner}const String appVersionName = '${version}';\n` +
      `const int appBuildNumber = ${build};\n` +
      `const String appVersionTag = '${tag}';\n`,
  );
}

console.log(`version=${version}`);
console.log(`build=${build}`);
console.log(`tag=${tag}`);
