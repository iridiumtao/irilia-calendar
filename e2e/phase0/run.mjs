// Phase 0 runner: one command, fully automatic, at most 30 minutes.
//   npm run test:phase0              -> emulator tests + iOS Simulator (macOS default)
//   npm run test:phase0 -- android   -> emulator tests + Android device or emulator
//   npm run test:phase0 -- emulator  -> emulator tests only
import { execFileSync, spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { HOST, PORTS, PROJECT } from './config.mjs';
import { android, ios } from './native/devices.mjs';
import { createChecks, createHarness } from './native/lib.mjs';
import { startServer } from './native/server.mjs';
import { runS2 } from './native/s2.mjs';
import { runS3 } from './native/s3.mjs';
import { runS4 } from './native/s4.mjs';

const HERE = import.meta.dirname;
const ROOT = path.resolve(HERE, '../..');
const OUT = path.join(HERE, 'out');
const BIN = path.join(ROOT, 'node_modules/.bin');
const LIMIT_MS = 30 * 60_000;
const started = Date.now();
const platform = process.argv[2] ?? (process.platform === 'darwin' ? 'ios' : 'emulator');
if (!['ios', 'android', 'emulator'].includes(platform)) {
  console.error('usage: npm run test:phase0 -- [ios|android|emulator]');
  process.exit(2);
}
mkdirSync(OUT, { recursive: true });

const children = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const elapsed = () => `${((Date.now() - started) / 1000).toFixed(0)}s`;
const step = (text) => console.log(`\n=== [${elapsed()}] ${text}`);

// Starts a long-running process in its own group, logging to out/<name>.log.
function startProcess(name, cmd, args, env = {}) {
  const logFile = createWriteStream(path.join(OUT, `${name}.log`));
  const child = spawn(cmd, args, { cwd: ROOT, env: { ...process.env, ...env }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.pipe(logFile);
  child.stderr.pipe(logFile);
  children.push(child);
  return child;
}
async function stopAll() {
  for (const child of children) {
    if (child.exitCode !== null) continue;
    try { process.kill(-child.pid, 'SIGINT'); } catch {}
  }
  const end = Date.now() + 10000;
  while (Date.now() < end && children.some((c) => c.exitCode === null)) await sleep(200);
  for (const child of children) if (child.exitCode === null) try { process.kill(-child.pid, 'SIGKILL'); } catch {}
}
async function waitHttp(url, ok, timeout, what) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try {
      const res = await fetch(url);
      if (await ok(res)) return;
    } catch {}
    await sleep(500);
  }
  throw new Error(`${what} did not start (see e2e/phase0/out/)`);
}

function checkJava() {
  try {
    execFileSync('java', ['-version'], { stdio: 'pipe', env: process.env });
  } catch {
    throw new Error('The Firestore emulator needs Java (21 recommended). Install a JDK, or set JAVA_HOME and put $JAVA_HOME/bin on PATH.');
  }
}

// S1: Node tests against the emulator; returns one result per test.
function runEmulatorTests() {
  const tap = path.join(OUT, 's1.tap');
  try {
    execFileSync(process.execPath, ['--test', '--test-concurrency=1',
      '--test-reporter=spec', '--test-reporter-destination=stdout',
      '--test-reporter=tap', `--test-reporter-destination=${tap}`,
      path.join(HERE, 'emulator', '*.test.mjs')], { cwd: ROOT, stdio: 'inherit' });
  } catch {}
  const results = [];
  for (const line of readFileSync(tap, 'utf8').split('\n')) {
    const m = line.match(/^(not )?ok \d+ - (S\d+\.\d+) (.*)$/);
    if (m) results.push({ id: m[2], description: m[3], ok: !m[1], evidence: 'Firestore emulator, JS SDK' });
  }
  if (!results.length) results.push({ id: 'S1', description: 'emulator tests did not run', ok: false, evidence: 'see output above' });
  return results;
}

async function runDevice(checks) {
  const device = platform === 'ios' ? ios() : android();
  const server = startServer();
  await server.ready;
  try {
    step(`starting Metro with the test harness on port ${PORTS.metro}`);
    startProcess('metro', path.join(BIN, 'expo'), ['start', '--dev-client', '--port', String(PORTS.metro)],
      { IRILIA_E2E_HARNESS: '1', CI: '1', EXPO_NO_TELEMETRY: '1' });
    await waitHttp(`http://${HOST}:${PORTS.metro}/status`, async (r) => (await r.text()).includes('running'), 120000, 'Metro');

    step(`preparing ${platform} device`);
    await device.prepare();
    const h = createHarness(server, device);
    for (const [name, run] of [['S2 rejected writes', runS2], ['S3 account switching', runS3], ['S4 cache completeness', runS4]]) {
      step(name);
      try {
        await run(h, checks);
      } catch (e) {
        checks.check(name.split(' ')[0], `${name}: scenario crashed`, false, String(e?.stack ?? e).slice(0, 500));
      }
    }
  } finally {
    await device.cleanup().catch(() => {});
    await server.close();
  }
}

async function main() {
  const timer = setTimeout(async () => {
    console.error(`\nFAIL: Phase 0 exceeded ${LIMIT_MS / 60000} minutes`);
    await stopAll();
    process.exit(1);
  }, LIMIT_MS);

  checkJava();
  step('starting Firebase emulators (Firestore, Auth)');
  startProcess('emulators', path.join(BIN, 'firebase'),
    ['emulators:start', '--config', path.join(HERE, 'firebase.json'), '--project', PROJECT, '--only', 'firestore,auth']);
  await waitHttp(`http://${HOST}:${PORTS.firestore}/`, (r) => r.ok, 120000, 'Firestore emulator');
  await waitHttp(`http://${HOST}:${PORTS.auth}/`, (r) => r.status < 500, 60000, 'Auth emulator');

  step('S1 conflicts (Firestore emulator)');
  const results = runEmulatorTests();

  if (platform !== 'emulator') {
    const checks = createChecks();
    await runDevice(checks);
    results.push(...checks.results.map((r) => ({ ...r, evidence: r.evidence || `${platform} device` })));
  }

  await stopAll();
  clearTimeout(timer);

  const failed = results.filter((r) => r.ok === false);
  step(`summary (${platform})`);
  for (const r of results) console.log(`${r.ok === null ? 'NOTE' : r.ok ? 'PASS' : 'FAIL'}  ${r.id.padEnd(16)} ${r.description}`);
  console.log(`\n${results.filter((r) => r.ok).length} passed, ${failed.length} failed, total ${elapsed()}`);
  writeFileSync(path.join(OUT, `results-${platform}.json`), JSON.stringify({ platform, seconds: (Date.now() - started) / 1000, results }, null, 2));
  process.exit(failed.length ? 1 : 0);
}

process.on('SIGINT', async () => { await stopAll(); process.exit(130); });
main().catch(async (e) => {
  console.error('\nFAIL:', e?.message ?? e);
  await stopAll();
  process.exit(1);
});
