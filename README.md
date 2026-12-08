# PixelGram — Android + Web starter

PixelGram is a premium dark-themed social app starter built with Expo (React Native) and Firebase. One codebase runs on Android and the web.

## Included in this starter
- Email/password sign up and login
- Firestore user profiles
- Live newest-first feed
- Create text posts and image posts
- Like/unlike posts
- Basic profile screen and sign out
- Responsive web layout and Android support

This is a functional starter, not a complete Instagram clone. Stories, Reels/video processing, chat, push notifications, moderation, reporting, and production-grade follow/feed ranking are future modules.

## 1. Install tools
Install Node.js LTS from https://nodejs.org and install Android Studio if you want an Android emulator. On a phone, install Expo Go from Play Store.

## 2. Create Firebase project
1. Open https://console.firebase.google.com and create a project named PixelGram.
2. Add a **Web app** to the Firebase project and copy its config values.
3. In Authentication > Sign-in method, enable **Email/Password**.
4. In Firestore Database, create a database.
5. In Storage, get started.
6. In Project Settings > General > Your apps, copy the Firebase config into a new `.env` file using `.env.example` as the template.
7. Publish `firestore.rules` in Firestore Rules and `storage.rules` in Storage Rules.

Firebase web config is designed to be included in client apps; security comes from Authentication and the rules. Never put service-account credentials in this app.

## 3. Run the app
Open a terminal in this folder:

```bash
npm install
```

Create `.env` and fill all six Firebase values, then:

```bash
npx expo start
```

- Android: scan the QR code with Expo Go, or press `a` for an installed Android emulator.
- Web: press `w`, or run `npm run web`.

If you change `.env`, stop and restart Expo.

## 4. Build an installable Android APK
For a distributable Android build, install EAS CLI and sign in:

```bash
npm install -g eas-cli
eas login
eas build:configure
eas build --platform android --profile preview
```

The first build may ask to create an EAS project. Follow its prompts. EAS builds in the cloud. For Play Store release, use `--profile production` and complete Google Play's current developer requirements.

## Notes
- The starter uses Firebase's client SDK. Test with a separate Firebase project before launch.
- The supplied rules are a starting point. They allow signed-in users to read posts and update likes; add stricter field validation, rate limiting, moderation and abuse controls before public launch.
- Image uploads are limited to 10 MB and images only.
