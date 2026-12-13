# Migration incomplete

## Delivered target

The existing Expo Router starter has been replaced with a React Native LabAssist frontend in `frontend/`. It includes a dashboard, native bottom-tab navigation, schedule filters, history/statistics, announcements, profile/password validation, login/register/reset screens, coordinator preview, shift-swap and leave forms, and camera attendance with BAP/piket checkout forms.

The attendance UI uses `expo-camera` only (no gallery picker) and compresses captured photos on-device to JPEG quality 75%, resizing images wider than 1080 pixels. Photos and all form state remain local/demo-only; no API, upload, notification delivery, or server timestamp behavior is implemented.

The source `index.html`, `styles.css`, and `app.js` remain unchanged in the workspace root by user choice. The mobile app is a separate Expo package under `frontend/`.

## Validation evidence

- Runtime-validation mode: `standalone`
- Result: 4 passed, 0 failed, 0 skipped
- Persisted result: `.tsupgrader/runtime-validation/standalone-result.json`
- Final eval-plan hash: `15d9f89c9e773e35c2c25634387af707515205539ad5da7673ba69562eef0225`
- Result is complete and its plan hash matches `.tsupgrader/runtime-validation/eval-plan.json`.
- Assertions: Expo lint; TypeScript `--noEmit`; Vitest (4 passed, 0 failed, 0 skipped); Android JavaScript bundle export.
- Expo Metro was started and its local status endpoint returned `packager-status:running`.
- Validation host: Windows, Node.js `v22.17.1`, npm `10.9.2`. The package does not declare a Node `engines` minimum; no runtime floor change was made.

## Remaining blockers and scope limits

1. **Source baseline:** `source-baseline-blocked`. The original static web app has no package manifest, test runner, or app server script, so the package-bound runtime validator could not capture it as a source package baseline. The target baseline was the Expo starter and was validated separately before migration edits.
2. **Native device validation:** No Android device/emulator was available. Camera permission prompts, live front/back camera capture, photo compression on-device, and screen layout on Android hardware remain unverified. Android bundle export is not an APK install or device run.
3. **Source cutover:** The original HTML/CSS/JS files remain available by explicit user choice. They are retained as a separate web frontend and are not required to run the Expo package.
4. **Backend:** Authentication, database persistence, server-side timestamps, photo uploads, approval workflows, push notifications, and report export remain intentionally simulated or unavailable until backend work begins.
5. **Repository-level consumers:** No root package, CI workflow, or deployment consumer of the Expo package was found in the target package inventory. No APK/CI/deployment integration was added.

## Run the frontend

From `frontend/`:

```bash
npm install
npm start
```

Press `a` in the Expo terminal to launch an available Android emulator. Alternatively use `npm run android` when Android tooling and an emulator are configured. For validation:

```bash
npm run lint
npm test
npx expo export --platform android
```

## Contract status

| Contract | Final status | Evidence / remaining work |
|---|---|---|
| Android React Native target | approved change | Expo Router/React Native app; Android bundle export passed |
| Product name and scheme | approved change | `LabAssist` / `labassist`; Expo config resolves |
| Navigation | approved change | Four native tabs and stacked modal/detail flows are bundled |
| Camera and evidence handling | approved change; device check blocked | Native camera modules and permission config included; requires actual device to validate |
| Data persistence/backend | preserved as demo-only | No backend calls or uploads introduced, matching the requested scope |
| Test command | approved change | `npm test` runs Vitest once; four focused tests pass |
| Node runtime floor | preserved / unspecified | No `engines` floor declared; run validated on Node `v22.17.1` |
| Root web source | preserved by user choice | Original HTML/CSS/JS kept unchanged as a separate web frontend |

The target package is ready for device review. The migration remains incomplete only for native-device validation; the original web frontend is intentionally retained per the user's choice.
