import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const root = process.cwd();
const android = path.join(root, 'apps', 'mobile', 'android');
const required = [path.join(android, 'gradlew.bat'), path.join(android, 'app', 'build.gradle'), path.join(root, 'apps', 'mobile', 'capacitor.config.ts')];
const missing = required.filter((file) => !existsSync(file));
if (missing.length) { console.error(`ANDROID_DOCTOR_FAILED: missing ${missing.join(', ')}`); process.exit(1); }
const gradle = readFileSync(path.join(android, 'app', 'build.gradle'), 'utf8');
const variables = readFileSync(path.join(android, 'variables.gradle'), 'utf8');
if (!/applicationId\s+["']org\.sadhana\.app["']/.test(gradle)) throw new Error('ANDROID_DOCTOR_FAILED: unexpected applicationId');
const sdk = Number(variables.match(/targetSdkVersion\s*=\s*(\d+)/)?.[1] ?? 0);
if (sdk < 36) throw new Error(`ANDROID_DOCTOR_FAILED: targetSdkVersion ${sdk} is below 36`);
console.log(`Android project files: PASS (org.sadhana.app, targetSdk ${sdk})`);
function configuredSdkRoot() {
  const candidates = [process.env.ANDROID_SDK_ROOT, process.env.ANDROID_HOME];
  const localProperties = path.join(android, 'local.properties');
  if (existsSync(localProperties)) {
    const match = readFileSync(localProperties, 'utf8').match(/^sdk\.dir=(.+)$/m);
    if (match?.[1]) candidates.push(match[1].trim().replace(/\\/g, path.sep));
  }
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    candidates.push(path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'));
  }
  return candidates.find((candidate) => candidate && existsSync(candidate)) ?? null;
}

const sdkRoot = configuredSdkRoot();
if (sdkRoot) console.log(`Android SDK: FOUND (${sdkRoot})`);
else console.log('Android SDK: NOT CONFIGURED (set ANDROID_SDK_ROOT/ANDROID_HOME or add sdk.dir to local.properties)');

function commandExists(command) {
  try {
    execFileSync(process.platform === 'win32' ? 'where' : 'which', [command], { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

const javaFound = commandExists('java');
const adbPath = sdkRoot ? path.join(sdkRoot, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb') : null;
const adbFound = commandExists('adb') || Boolean(adbPath && existsSync(adbPath));
console.log(javaFound ? 'java: FOUND' : 'java: NOT FOUND (install/configure a JDK before building)');
console.log(adbFound ? 'adb: FOUND' : 'adb: NOT FOUND (install/configure Android platform-tools before building)');
