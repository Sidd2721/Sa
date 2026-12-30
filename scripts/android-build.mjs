import { existsSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const root = process.cwd();
const android = path.join(root, 'apps', 'mobile', 'android');
const wrapper = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
const task = process.argv.includes('--install') ? ':app:installDebug' : ':app:assembleDebug';
if (!existsSync(path.join(android, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew'))) {
  console.error('ANDROID_BUILD_FAILED: Gradle wrapper is missing.');
  process.exit(1);
}
try {
  // CI and developer machines may already have the exact wrapper distribution
  // extracted but be unable to acquire the wrapper lock. Allow the owner to
  // point at that official Gradle binary without changing the project wrapper.
  const gradleBin = process.env.SADHANA_GRADLE_BIN || wrapper;
  execFileSync(gradleBin, [task], { cwd: android, stdio: 'inherit', shell: process.platform === 'win32' });
} catch (error) {
  console.error(`ANDROID_BUILD_FAILED: ${task} did not complete.`);
  process.exit(error?.status ?? 1);
}
if (task.endsWith('assembleDebug')) {
  const apkRoot = path.join(android, 'app', 'build', 'outputs', 'apk');
  const variants = [];
  const walk = (directory) => {
    if (!existsSync(directory)) return;
    for (const name of readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, name.name);
      if (name.isDirectory()) walk(file);
      else if (name.name.endsWith('.apk')) variants.push(file);
    }
  };
  walk(apkRoot);
  if (!variants.length) { console.error('ANDROID_BUILD_FAILED: assembleDebug completed without an APK.'); process.exit(1); }
  for (const file of variants) console.log(`APK: ${file}`);
}
