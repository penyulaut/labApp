# LabAssist mobile frontend

LabAssist is an Expo Router / React Native mobile frontend for Android. It ports the demo flows and visual language from the workspace-root `index.html`, `styles.css`, and `app.js`; screens use native components and `StyleSheet` rather than browser DOM or CSS.

## Run

```bash
npm install
npm start
```

Press `a` in the Expo terminal to open Android, or run `npm run android` when an Android emulator is available. `npm run web` remains available for Expo's web preview.

## Frontend demo screens

- Beranda, jadwal piket/praktikum, announcements, and quick attendance actions
- Live camera attendance check-in/out, piket activity log, and teaching BAP form
- Attendance history and month/year/activity filters
- Shift-swap and leave-request forms (leave evidence is captured from the camera only)
- Profile, password validation, login/register/reset, and coordinator preview

Sample account, schedules, announcements, and attendance data are for UI demonstration only. Form submissions are not persisted to a server. Attendance photos are compressed on-device and held only in the current app session; there is no upload or backend integration yet.

## Checks

```bash
npm run lint
npm test
npx expo export --platform android
```

The Android export verifies the JavaScript/native-module bundle, but camera permission and capture behavior still need a device or emulator run.
