# Releasing KAGE on Google Play

KAGE is a web game (Next.js + React + Phaser 3) wrapped as an Android app with Capacitor 7.
Application ID: `com.ritwik.kage`. Branch: `kage-play-release` (the earlier `kage-android` branch is untouched).

## How a release is made

1. **Raise the version** in `android/app/version.properties`: `versionCode` +1 for every upload to Play
   (Play rejects a code it has seen), and `versionName` as you like (e.g. 1.0.1).
2. **Push to `kage-play-release`.** GitHub Actions then:
   - builds the game and the Android project (`npm ci`, `npm run build:standalone`, `npx cap sync android`);
   - builds the debug APK (as before) and an **unsigned** release App Bundle (`./gradlew bundleRelease`);
   - audits native libraries (`scripts/android/check-native.sh`: 64-bit, 16 KB page size);
   - publishes everything as a GitHub Release named `kage-build-<run number>`
     (`kage-release-unsigned.aab`, `kage-debug.apk`, `native-audit.txt`, `KageRelease.java`, `SHA256SUMS.txt`).
   No key, password or secret is used or stored on GitHub.
3. **Sign on your own computer** (needs a JDK 17+, e.g. Eclipse Temurin 21):
   ```
   java KageRelease.java sign kage-build-<run number>
   ```
   It downloads that build, checks its checksum and package name, asks for the keystore password, signs the
   bundle with `jarsigner`, builds a universal release APK with Google's bundletool (pinned 1.18.3, checksum
   verified) signed with the same key, and verifies both signatures. Output: `~/KAGE-signing/releases/<tag>/`
   - `KAGE-<version>-<code>.aab` → upload to Play Console
   - `KAGE-<version>-<code>-release.apk` → install on a phone to test
4. **Upload** the `.aab` in Play Console (Play App Signing re-signs what users download with Google's app key).

## The upload key (once, ever)

```
java KageRelease.java keygen
```
Creates `~/KAGE-signing/kage-upload.p12` (RSA 4096, valid 30 years, alias `kage-upload`) and the public
`kage-upload-certificate.pem`. The password is typed into the terminal only. Back up the `.p12` (encrypted
drive or private cloud folder) and keep the password in a password manager, separately. Every future update
must be signed with this key; if it is lost, Google Play support can reset the upload key (slow).
`java KageRelease.java info` prints its fingerprints. Set `KAGE_SIGNING_DIR` to keep it somewhere else.

## Building and signing entirely on your computer (optional, with Android Studio)

Put in `~/.gradle/gradle.properties` (outside the repo):
```
KAGE_UPLOAD_STORE_FILE=/Users/you/KAGE-signing/kage-upload.p12
KAGE_UPLOAD_KEY_ALIAS=kage-upload
```
then, in the project: `npm ci && npm run build:standalone && npx cap sync android`, and
`KAGE_UPLOAD_STORE_PASSWORD=… ./gradlew bundleRelease` in `android/` (type the password in that shell only).
Without these settings the release build is unsigned.

## Settings that matter for Play

- `compileSdk`/`targetSdk` 36 (Android 16), `minSdk` 24 (Android 7.0, required by Play automatic protection) — `android/variables.gradle`
- Android Gradle Plugin 8.13.0, Gradle 8.14.3, built with JDK 21 on GitHub
- `android:appCategory="game"` (manifest): Android 16 keeps the portrait lock for games on tablets/foldables
- Fonts are bundled in `public/fonts` (no network needed); after adding new kanji to the game's text, re-run
  `python3 scripts/subset-fonts.py <folder with the Google Fonts .ttf files>`
- Only permission: `INTERNET`
