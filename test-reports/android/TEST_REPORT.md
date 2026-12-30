# Android Test Report

Date: 2026-12-30
Environment: Windows 11, JDK 21.0.12, Gradle 9.8.2, Capacitor 9, Android SDK platform 37/build-tools 37.0.0.
Host hardware: AMD Ryzen 7 7445HS (6 cores/12 logical), 15.2 GB RAM, 126 GB free disk. WHPX is installed and usable; Windows hypervisor is active.

## Results

| Check | Result | Evidence |
|---|---|---|
| Phone/Test build | PASS | `npm run android:build:test`; Vite phone build completed and only the Test Supabase host was configured |
| Capacitor sync | PASS | `npm run android:sync` completed |
| Android project contract | PASS | app id `org.sadhana.app`; compile/target SDK 37; min SDK 26 |
| Gradle assembleDebug | PASS | Gradle 9.8.2; `:app:assembleDebug` completed |
| APK package metadata | PASS | `org.sadhana.app`, versionCode 1, targetSdk 37, size 9,161,688 bytes |
| APK signature | PASS | `apksigner verify --verbose`; v2 scheme valid; debug keystore only |
| APK SHA-256 | PASS | `683B4DAE3F12AA4429683722BAD1B60DB84A3B9DBBE03D03FDBD876C1B0C50C0` |
| APK copy | PASS | `C:\Users\avadu\Downloads\Sadhana-Test-debug.apk` |
| Private credential marker scan | PASS | no private key/service-role value found; `sb_secret_` was only a public SDK prefix validator string |
| Existing web/unit/contract/secret checks | PASS | prior `npm run verify`, `npm run test:e2e`, and `npm run secret-scan` passed |
| ADB physical device | NOT RUN | `adb devices` returned no attached device |
| Android emulator UI startup | PASS | `Sadhana_Test_Device`, API 35, WHPX, ADB `emulator-5554`; app launched to the Sadhana sign-in screen after fixing native WebView embedded-browser detection; emulator shut down after testing |
| Android emulator screenshot | PASS | `test-reports/android/01-app-launch.png` contains only the generic sign-in screen and Cloudflare widget state |
| Android app crash filter | PASS | No `FATAL EXCEPTION`/`AndroidRuntime` entries for `org.sadhana.app`; WebView initialized |
| Android notification permission declaration | PASS | Manifest contains `android.permission.POST_NOTIFICATIONS`; Capacitor plugin synced |
| Real-device push/Google/reset flows | NOT RUN | requires owner-operated phone, Firebase Android app config and credentials; per plan these remain owner gates |

## Notification evidence

| Check | Result | Evidence |
|---|---|---|
| Capacitor FCM plugin compiled | PASS | `@capacitor/push-notifications@9.0.3` detected by `cap sync android` and Gradle |
| Android permission/channel declaration | PASS | `POST_NOTIFICATIONS` and `sadhana-announcements` channel code present |
| Device registration/token refresh/logout code | PASS | client RPC contract tests passed |
| Admin-to-consumer FCM delivery | NOT RUN | Test Firebase service-account JSON and authorized Test staff/consumer sessions were not available; no notification was sent |
| Foreground/background/closed-app FCM delivery | NOT RUN | requires configured Firebase Test project and device token |
| Physical Android delivery | NOT RUN | owner explicitly cannot connect a physical phone |

## Manual owner test list — NOT RUN

- Install the APK on a real Android phone and confirm the app opens.
- Test Google sign-in using the native Android picker, including cancel and retry.
- Test email/password sign-in and password confirmation.
- Request a reset email, open it on the phone, and complete the reset.
- Confirm deep-link return from Google and reset flows.
- Confirm account-linking behavior for an existing verified account.
- Turn the network off after sign-in; confirm the app does not treat offline as signed out.
- Sign out locally and separately exercise the all-devices sign-out behavior.
- Confirm push notification delivery and post-open behavior on a real device.

## Blocked owner actions

- Attach or start a real Android phone with USB debugging enabled, then rerun `adb devices` and `npm run android:install` with the configured Gradle binary.
- Emulator testing is complete for startup/restart: `Sadhana_Test_Device` was created, used, and shut down. Repeat only after a new APK build or if broader UI coverage is added.
- Provide the remaining deployment/provider credentials only when live/Test infrastructure verification is explicitly authorized. R2 and Live were not touched.

## Final audit retest — 2026-12-30 02:23 IST

- Android variables now consume `targetSdkVersion = 36` through `app/build.gradle`.
- Final APK: `C:\Users\avadu\Downloads\Sadhana-Test-debug-final-audit.apk`.
- Final SHA-256: `82191D64F726569B1CE6BCE618A749AD1B231DEE093A9842178FD5F1E545CB56`.
- Final metadata: package `org.sadhana.app`, min SDK 26, target SDK 36, debug v2 signature.
- `Sadhana_Test_Device` booted fully, APK installed, app data was cleared, and
  `05-final-audit-target36-cold-start.png` captured the Sadhana sign-in screen.
- Physical-device FCM delivery, Google picker, reset email, offline signed-in reconnect,
  and closed-app notification receipt remain **NOT RUN**.
