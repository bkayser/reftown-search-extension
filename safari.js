// Builds the extension as a Mac app for Safari, signed with your own Apple ID, and installs it in
// /Applications. For your own Mac only. See "Safari" in the README for the one-time setup.
//   npm run build:safari                 build, sign, install, open
//   npm run build:safari -- --no-install   only check that it builds; needs no Apple ID
import { execFileSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { bundle } from './build.js';

const NAME = 'RefTown Search', ID = 'com.github.bkayser.RefTown-Search';
const install = !process.argv.includes('--no-install');
const run = (cmd, ...args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28 });
const stop = (message) => { console.error(message); process.exit(1); };

// The team id is the OU of the certificate Xcode makes for an Apple ID.
function signing() {
  // Not find-identity -v: a new certificate only counts as valid once Xcode has signed with it.
  const hashes = [...run('security', 'find-identity', '-p', 'codesigning').matchAll(/([0-9A-F]{40}) "Apple Development/g)].map((m) => m[1]);
  const pems = hashes.length ? run('security', 'find-certificate', '-a', '-c', 'Apple Development', '-p').match(/-----BEGIN[^]+?END CERTIFICATE-----/g) : [];
  const cert = pems.map((p) => new X509Certificate(p)).find((c) => hashes.includes(c.fingerprint.replaceAll(':', '')) && new Date(c.validTo) > new Date());
  if (!cert) stop('No current Apple Development certificate found. Do the one-time setup under "Safari" in the README.');
  console.log(`Signing certificate is good until ${cert.validTo}. Run this again after that.`);
  return ['CODE_SIGN_STYLE=Automatic', 'CODE_SIGN_IDENTITY=Apple Development', `DEVELOPMENT_TEAM=${/^OU=(.+)$/m.exec(cert.subject)[1]}`];
}

const sign = install ? signing() : ['CODE_SIGN_IDENTITY=-', 'CODE_SIGN_STYLE=Manual', 'DEVELOPMENT_TEAM='];
await bundle();
const work = await mkdtemp(path.join(tmpdir(), 'reftown-safari-'));
try {
  run('xcrun', 'safari-web-extension-packager', path.resolve('dist'), '--project-location', work, '--app-name', NAME,
    '--bundle-identifier', ID, '--swift', '--macos-only', '--copy-resources', '--no-open', '--no-prompt');
  run('xcodebuild', '-quiet', '-project', path.join(work, NAME, `${NAME}.xcodeproj`), '-scheme', NAME, '-configuration', 'Release',
    '-derivedDataPath', path.join(work, 'build'), ...sign, 'build');
  const built = path.join(work, 'build/Build/Products/Release', `${NAME}.app`);
  run('codesign', '--verify', '--deep', '--strict', built);
  // Apple's 7-day limit for free accounts is on provisioning profiles, which this shouldn't need.
  if (existsSync(path.join(built, 'Contents/embedded.provisionprofile'))) console.warn('Note: this build has a provisioning profile, which may expire in 7 days on a free Apple ID.');
  if (install) {
    const target = `/Applications/${NAME}.app`;
    await rm(target, { recursive: true, force: true });
    await cp(built, target, { recursive: true, verbatimSymlinks: true });
    run('open', target);
    console.log(`Installed ${target}. Turn it on in Safari > Settings > Extensions.`);
  } else console.log('The Safari app builds.');
} finally { await rm(work, { recursive: true, force: true }); }
