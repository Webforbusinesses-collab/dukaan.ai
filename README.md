# DukaanAI – Android app

This repository is a **native Android application** built with Kotlin and Jetpack Compose. It is not a static website, so Cloudflare Pages/Workers static deployment settings (`dist`, `wrangler deploy`, etc.) do not apply to this project. That is why the Cloudflare build failed: Wrangler was looking for website assets, while this repository contains an Android Gradle project.

## Build and run locally

1. Install Android Studio.
2. Open this project folder (the folder containing `settings.gradle.kts`).
3. Let Android Studio sync Gradle and install any requested SDK components.
4. Run the `app` configuration on an emulator or Android phone.

## Build a test APK

On Windows PowerShell, from the project root run:

```powershell
.\gradlew.bat assembleDebug
```

On macOS/Linux run:

```bash
chmod +x ./gradlew
./gradlew assembleDebug
```

The APK will be created at:

```text
app/build/outputs/apk/debug/app-debug.apk
```

This is a debug APK suitable for testing and direct sharing. It is not a Play Store release build. Do not share signing keys or API secrets publicly.

## Build an APK automatically with GitHub Actions

1. Create a new **private** GitHub repository and upload this project.
2. Open the repository's **Actions** tab.
3. Run the workflow named **Build Android APK** (or push a commit to `main`).
4. Open the completed workflow run and download the `DukaanAI-debug-apk` artifact.
5. Extract the downloaded artifact to get `app-debug.apk`.

## Public distribution

For free testing, share the APK through a GitHub Release or the downloaded Actions artifact. For a public production release or Google Play publication, create and securely store your own release upload key and build a signed release APK/AAB. Keep the same signing key for future app updates.

## Firebase / app configuration

This project includes Firebase configuration and Firestore rules. Before distributing, verify the Firebase project, Authentication providers, Firestore rules, App Check configuration, and any required API restrictions. Never commit private service-account credentials or signing keystores.

## Original AI Studio project

AI Studio app: https://ai.studio/apps/d985666e-6c95-4738-b400-f89db16bd2f2
