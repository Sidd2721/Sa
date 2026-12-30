# Builder reference — Android-first Test milestone

This file records the safe, reusable parts of the owner-provided Android/API
setup reference. It is a project reference, not evidence that any credential,
cloud integration, Android registration, or physical-phone check has succeeded.

## Source material

- Execution plan: `C:\Users\avadu\Downloads\Sadhana app two-agent execution plan and prompts.md`
- Owner setup reference: `C:\Users\avadu\.codex\attachments\140deab6-cf85-4495-93a4-8e1be471d147\Pasted text.txt`
- The pasted reference was read completely: 1,136 lines, 49,889 characters.

## User request and role

The user’s request is to retain the owner setup reference and continue the Sadhana
work. The active role is **Builder agent**: backend, routing, tests, CI,
environment validation, and plain functional screens. The Finisher owns later
visual polish within the plan’s path restrictions.

## Governing implementation rules

- Build and test against Supabase **Test** only. Never use Live credentials for
  development, never write Live data, and never deploy production automatically.
- Never print, commit, bundle, or paste private credentials, database passwords,
  service-account JSON, keystore passwords, or management tokens.
- Only public client configuration belongs in `VITE_*` variables: Test Supabase
  URL/publishable key, Google client ID, Turnstile site key, Firebase web config,
  and VAPID public key.
- Supabase server secrets, SMTP secrets, FCM service-account credentials,
  database passwords, signing credentials, backup keys, and deployment tokens
  belong in protected secret storage/GitHub environments.
- R2 is explicitly deferred and must remain unchanged until the owner provides
  R2 keys/bucket details.
- Never invent score charts, golden cards, syllabus items, package IDs,
  Android fingerprints, business rules, or production success.
- Mark physical-phone checks, real Google sign-in, real reset email, push,
  Android build, deployed database, restore, load test, and Play checks NOT RUN
  until actually observed with sanitized output.

## Immediate milestone

Produce a self-contained **Supabase Test Android debug app** that can be opened
from the phone launcher after USB disconnect and does not need a laptop dev
server. Play Console and production signing can wait.

Before native Google sign-in, the owner must verify the actual Android
`applicationId`, debug SHA-1/SHA-256, Android OAuth registration, Firebase Android
registration, and Supabase Google provider client-ID list. Never guess any of
these values.

## Expected Android commands

These commands are valid only after the repository has a real Capacitor Android
project and installed dependencies. The Builder must use the actual variant and
report real output:

```cmd
npm run android:doctor
npm run android:build:test
npm run android:sync
npm run android:open
npm run android:apk
npm run android:install
```

Fallback inspection/build commands from the owner reference:

```cmd
cd apps\mobile\android
gradlew.bat :app:signingReport
gradlew.bat :app:assembleDebug
dir /s /b app\build\outputs\apk\*.apk
adb devices -l
gradlew.bat :app:installDebug
```

The target SDK must be 36 or higher. The app must use `dist` as the Capacitor
web directory and a fail-closed Test-only build mode that rejects Live hosts or
missing Test settings.

The current repository already has `apps/mobile/android`, application ID
`org.sadhana.app`, compile/target SDK 37, and Capacitor 9. The Builder must keep
that existing Android project rather than recreate it. The repeatable scripts
are defined in the root `package.json`; an APK is not claimed until Gradle and
device output are observed. `android:apk` uses the actual Gradle
`:app:assembleDebug` task and reports the generated APK path; `android:install`
uses `:app:installDebug`.

## Owner checks that remain manual

- Native Google picker, Google account creation/retrieval, cancellation/retry,
  reset email, deep links, and account linking.
- Session persistence after restart, offline behavior, logout isolation,
  profile/consent/guardian/pending/suspended routing.
- Daily card saves, official score comparison, offline retry and duplicate
  prevention.
- Push permission/delivery, Android debug installation, launcher startup after
  USB disconnect, and all Play closed-test actions.

## Current repository interpretation

The repository has the web/shared/Supabase foundation and contract tests, but the
Android folder, official blueprint/input fixtures, and live Test deployment
evidence must be checked before claiming the Android milestone. This reference
does not override `AGENTS.md`, `docs/CORRECTIONS.md`, or the execution plan.
