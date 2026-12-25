# Building the Android APK for Pinehollow Plow

This project includes a ready-to-run **Capacitor + GitHub Actions** setup so you can generate a real, downloadable `.apk` automatically with zero local Android Studio setup.

## Option 1: Automatic Download via GitHub Actions (Recommended)
1. Sync this project to GitHub using the **GitHub** button in AI Studio.
2. Open your repository on GitHub and click the **Actions** tab.
3. Open the **Build Android APK** workflow run (it starts automatically on push to `main`/`master`, or click **Run workflow** manually).
4. When it finishes, scroll to **Artifacts** and download **`PinehollowPlow-debug-apk`**.
5. Unzip the downloaded file to get **`app-debug.apk`** and install it on your Android phone.

## Option 2: Build Locally with Android Studio
```bash
npm install
npm run build
npm install --no-save @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
npx cap open android
```
Then choose **Build → Build Bundle(s) / APK(s) → Build APK(s)** inside Android Studio.
