// Device adapters. Each exposes the same operations, so the scenarios run unchanged on
// the iOS Simulator and on an Android emulator or phone.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { APP_ID, PORTS } from '../config.mjs';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const BUILD = path.join(ROOT, 'e2e/.build');
const BUNDLE_URL = `http://127.0.0.1:${PORTS.metro}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function sh(cmd, args, { cwd = ROOT, quiet = true, allowFail = false } = {}) {
  try {
    return execFileSync(cmd, args, { cwd, stdio: quiet ? 'pipe' : 'inherit', maxBuffer: 64 * 1024 * 1024 })?.toString() ?? '';
  } catch (e) {
    if (allowFail) return String(e.stderr ?? e.message);
    throw new Error(`${cmd} ${args.join(' ')} failed: ${e.stderr ?? e.message}`);
  }
}
const log = (...a) => console.log('[device]', ...a);

// ---------------------------------------------------------------- iOS

function findIosApp() {
  if (process.env.IRILIA_IOS_APP) return process.env.IRILIA_IOS_APP;
  const own = path.join(BUILD, 'ios/Build/Products/Debug-iphonesimulator/IriliaCalendar.app');
  if (existsSync(own)) return own;
  const derived = path.join(os.homedir(), 'Library/Developer/Xcode/DerivedData');
  if (!existsSync(derived)) return null;
  // Other checkouts (worktrees) build into DerivedData too, and may be mid-build:
  // use only complete builds of this checkout's own Xcode project.
  const workspaceOf = (dir) => sh('plutil', ['-extract', 'WorkspacePath', 'raw', path.join(dir, 'info.plist')], { allowFail: true }).trim();
  const complete = (app) => existsSync(path.join(app, 'Info.plist')) &&
    sh('plutil', ['-extract', 'CFBundleIdentifier', 'raw', path.join(app, 'Info.plist')], { allowFail: true }).trim() === APP_ID;
  const apps = readdirSync(derived)
    .filter((d) => d.startsWith('IriliaCalendar-'))
    .map((d) => path.join(derived, d))
    .filter((dir) => workspaceOf(dir).startsWith(path.join(ROOT, 'ios')))
    .map((dir) => path.join(dir, 'Build/Products/Debug-iphonesimulator/IriliaCalendar.app'))
    .filter(complete)
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return apps[0] ?? null;
}

function buildIosApp() {
  if (!existsSync(path.join(ROOT, 'ios'))) {
    log('generating ios/ with expo prebuild');
    sh('npx', ['expo', 'prebuild', '--platform', 'ios', '--no-install'], { quiet: false });
  }
  log('building the iOS development build (first run only)');
  sh('xcodebuild', ['-project', 'ios/IriliaCalendar.xcodeproj', '-scheme', 'IriliaCalendar', '-configuration', 'Debug',
    '-sdk', 'iphonesimulator', '-derivedDataPath', path.join(BUILD, 'ios'), 'build'], { quiet: false });
  return findIosApp();
}

function iosSimulator() {
  const name = process.env.IRILIA_IOS_SIMULATOR ?? 'Irilia Phase 0';
  const list = JSON.parse(sh('xcrun', ['simctl', 'list', 'devices', '-j'])).devices;
  for (const devices of Object.values(list)) {
    const d = devices.find((x) => x.name === name && x.isAvailable);
    if (d) return { udid: d.udid, booted: d.state === 'Booted' };
  }
  const runtimes = JSON.parse(sh('xcrun', ['simctl', 'list', 'runtimes', '-j'])).runtimes
    .filter((r) => r.isAvailable && r.platform === 'iOS')
    .sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }));
  if (!runtimes.length) throw new Error('no iOS Simulator runtime installed');
  log(`creating simulator "${name}" on iOS ${runtimes[0].version}`);
  const udid = sh('xcrun', ['simctl', 'create', name, 'com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro', runtimes[0].identifier]).trim();
  return { udid, booted: false };
}

export function ios() {
  let udid;
  let bootedByUs = false;
  let app;
  const simctl = (...args) => sh('xcrun', ['simctl', ...args], { allowFail: true });
  return {
    name: 'ios',
    async prepare() {
      app = findIosApp() ?? buildIosApp();
      if (!app) throw new Error('no iOS build found; run `npm run ios` once or set IRILIA_IOS_APP');
      const sim = iosSimulator();
      udid = sim.udid;
      if (!sim.booted) {
        sh('xcrun', ['simctl', 'boot', udid], { allowFail: true });
        sh('xcrun', ['simctl', 'bootstatus', udid, '-b']);
        bootedByUs = true;
      }
      log(`iOS simulator ${udid}, app ${app}`);
    },
    // Fresh install: app data, Firestore cache and keychain (Auth) are wiped.
    async fresh() {
      simctl('terminate', udid, APP_ID);
      simctl('uninstall', udid, APP_ID);
      simctl('keychain', udid, 'reset');
      sh('xcrun', ['simctl', 'install', udid, app]);
    },
    async launch() {
      sh('xcrun', ['simctl', 'launch', '--terminate-running-process', udid, APP_ID,
        '-expo.devlauncher.hasGrantedNetworkPermission', 'YES', '-EXDevMenuIsOnboardingFinished', 'YES',
        '--initialUrl', BUNDLE_URL]);
    },
    async kill() { simctl('terminate', udid, APP_ID); },
    async cleanup() { if (bootedByUs) simctl('shutdown', udid); },
  };
}

// ---------------------------------------------------------------- Android

function adbPath() {
  const home = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
  const candidate = home && path.join(home, 'platform-tools', 'adb');
  return candidate && existsSync(candidate) ? candidate : 'adb';
}
function emulatorPath() {
  const home = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
  const candidate = home && path.join(home, 'emulator', 'emulator');
  return candidate && existsSync(candidate) ? candidate : 'emulator';
}

function findApk() {
  if (process.env.IRILIA_ANDROID_APK) return process.env.IRILIA_ANDROID_APK;
  const apk = path.join(ROOT, 'android/app/build/outputs/apk/debug/app-debug.apk');
  return existsSync(apk) ? apk : null;
}

function buildApk() {
  if (!existsSync(path.join(ROOT, 'android'))) {
    log('generating android/ with expo prebuild');
    sh('npx', ['expo', 'prebuild', '--platform', 'android', '--no-install'], { quiet: false });
  }
  log('building the Android development build (first run only)');
  const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
  sh(gradlew, ['assembleDebug'], { cwd: path.join(ROOT, 'android'), quiet: false });
  return findApk();
}

export function android() {
  const adb = adbPath();
  let serial;
  let emulatorProcess;
  let apk;
  const run = (...args) => sh(adb, ['-s', serial, ...args]);
  const shell = (...args) => sh(adb, ['-s', serial, 'shell', ...args], { allowFail: true });

  const connectedDevices = () => sh(adb, ['devices']).split('\n').slice(1)
    .map((l) => l.trim().split(/\s+/)).filter((p) => p[1] === 'device').map((p) => p[0]);

  async function startEmulator(avd) {
    log(`starting Android emulator ${avd}`);
    emulatorProcess = spawn(emulatorPath(), ['-avd', avd, '-no-snapshot-save', '-no-audio', '-no-boot-anim'], { stdio: 'ignore', detached: false });
    const end = Date.now() + 5 * 60_000;
    while (Date.now() < end) {
      const found = connectedDevices();
      if (found.length) {
        serial = found[0];
        if (shell('getprop', 'sys.boot_completed').trim() === '1') return;
      }
      await sleep(2000);
    }
    throw new Error('Android emulator did not boot in 5 minutes');
  }

  return {
    name: 'android',
    async prepare() {
      apk = findApk() ?? buildApk();
      if (!apk) throw new Error('no APK found; run `npm run android` once or set IRILIA_ANDROID_APK');
      const found = connectedDevices();
      serial = process.env.ANDROID_SERIAL ?? (found.length === 1 ? found[0] : undefined);
      if (!serial && found.length > 1) throw new Error(`several Android devices connected (${found.join(', ')}); set ANDROID_SERIAL`);
      if (!serial) {
        if (!process.env.IRILIA_AVD) throw new Error('no Android device connected; start an emulator or set IRILIA_AVD');
        await startEmulator(process.env.IRILIA_AVD);
      }
      // The harness reaches every host port at 127.0.0.1, as on iOS.
      for (const port of [PORTS.commands, PORTS.deviceFirestore, PORTS.auth, PORTS.metro]) {
        run('reverse', `tcp:${port}`, `tcp:${port}`);
      }
      run('install', '-r', apk);
      log(`Android device ${serial}, apk ${apk}`);
    },
    // Fresh install: app data, Firestore cache and Auth state are wiped.
    async fresh() {
      shell('am', 'force-stop', APP_ID);
      shell('pm', 'clear', APP_ID);
      // Android 17 asks for local network access on first launch, and the dialog stops
      // the dev client loading the bundle (iOS skips its prompt with a launch argument).
      // pm clear resets it, so grant it again. Older Android has no such permission.
      shell('pm', 'grant', APP_ID, 'android.permission.ACCESS_LOCAL_NETWORK');
      // pm clear removes the app's task in the background; a launch before that finishes
      // is killed along with the old task.
      const end = Date.now() + 10_000;
      while (Date.now() < end && shell('dumpsys', 'activity', 'activities').includes(`:${APP_ID}}`)) await sleep(250);
    },
    async launch() {
      shell('am', 'force-stop', APP_ID);
      // expo-dev-client registers the exp+<slug> scheme and opens the given bundle URL.
      const url = `exp+irilia-calendar://expo-development-client/?url=${encodeURIComponent(BUNDLE_URL)}`;
      shell('am', 'start', '-W', '-a', 'android.intent.action.VIEW', '-d', `'${url}'`, APP_ID);
    },
    async kill() { shell('am', 'force-stop', APP_ID); },
    async cleanup() {
      if (serial) for (const port of [PORTS.commands, PORTS.deviceFirestore, PORTS.auth, PORTS.metro]) {
        sh(adb, ['-s', serial, 'reverse', '--remove', `tcp:${port}`], { allowFail: true });
      }
      emulatorProcess?.kill();
    },
  };
}
