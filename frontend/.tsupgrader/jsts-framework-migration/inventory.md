# Framework migration inventory

## Scope and baseline

- Source: standalone static web UI in the workspace root: `index.html`, `styles.css`, and `app.js`; product requirements in `prd_lab.md`.
- Target: the existing Expo Router React Native app under `frontend/`.
- The request is a frontend-only port for Android. The HTML demo remains available as a reference; backend integration, real auth, API persistence, notifications, and upload endpoints are out of scope.
- The source UI is a single-page dashboard with hash-based views and browser-local demo state. It has no package manifest, test runner, or app server script, so the framework runtime validator cannot execute it as a package baseline. Source baseline status: `source-baseline-blocked` by package-bound validation; source file behavior was inventoried directly.
- The target package baseline is the unmodified Expo starter as it exists before the LabAssist port. Standalone validation passed its initial Expo lint and Android bundle export assertions. It is not evidence that the source web application was validated.

## Source framework and units

- Source framework: browser DOM app using semantic HTML, CSS, and imperative JavaScript.
- Target framework: React Native with Expo Router and TypeScript in the existing `frontend/` package.
- Views and behaviors found in `app.js`: dashboard, schedule (piket/teaching tabs and weekday filter), attendance (camera check-in/out and BAP/log form), history (month/year/type filters), announcements, shift-swap form, leave request with camera evidence, profile/password form, authentication (login/register/reset), and coordinator admin (account/swap/leave approvals and schedule management).
- Shared data is demo-only: sample schedules, announcements, attendance history, account and request queues. No backend requests are present.
- Browser-specific features requiring native equivalents: hash navigation, DOM-generated markup/forms/modals/toasts, `getUserMedia`/canvas camera, browser CSV download, and responsive sidebar navigation.
- Source styling uses CSS Grid/Flexbox, cards, teal accent colors, responsive breakpoints, and small typography. Mobile target should use native layout, safe-area handling, and touch controls rather than transplanting browser CSS.

## Target package baseline evidence

- Existing Expo app uses Expo SDK 58, Expo Router, React Native 0.88, strict TypeScript, and native tabs.
- Existing entry screens were the Expo starter `src/app/index.tsx` and `src/app/explore.tsx`; navigation was in `src/app/_layout.tsx` and `src/components/app-tabs.tsx`.
- Existing scripts: `npm start`, `npm run android`, `npm run ios`, `npm run web`, and `npm run lint`. No test script or backend configuration was present.
- Initial runtime-validation plan covered target lint and Android bundle export. The final plan adds strict TypeScript and focused Vitest assertions after migrating the app. These commands validate target package health only, not the web-source baseline.
- Final validation ran on host Node.js `v22.17.1`; `package.json` declares no `engines` minimum. No runtime-floor increase was made.
- Expo Metro was started locally and its `/status` endpoint returned `packager-status:running`. No Android emulator/device was available for visual, permission, or live-camera validation.

## Contract changes

| Contract | Source value | Target value | Why required | Alternatives considered | Validation evidence | Approval status |
|---|---|---|---|---|---|---|
| App runtime and platform | Browser app, HTML/CSS/JS | Expo React Native Android app, TypeScript | User explicitly requested Android React Native frontend | Keep web UI only; embed web content in a WebView | Expo Android bundle export and TypeScript lint | approved change |
| Navigation | Hash routes and sidebar | Native bottom tabs plus native screen state | Android UX and React Native navigation model | Preserve hash-based web navigation | Manual screen-flow review and Expo build | approved change |
| Product identity | Expo starter name/scheme `frontend` | App name `LabAssist`, slug/scheme `labassist` | Target should launch with requested product identity | Keep starter branding | Expo config and Android bundle export | approved change |
| Persistence/backend | Browser session-only mock state | Local in-memory demo state; no backend | Backend explicitly deferred | Add local storage/API now | Form/state validation; no network integration | preserved (demo-only) |
| Camera and evidence | Browser camera via `getUserMedia`; no gallery | `expo-camera` live capture only; compressed in memory, no upload | Preserve camera-only evidence while deferring backend | Gallery/image picker is disallowed by PRD | Android bundle export; live capture still requires device validation | approved change; device validation blocked |
| Testing | No test script | `vitest run` with focused history-filter and checkout-validation tests | Add target behavior checks and runtime-validation test assertion | Leave migrated behavior untested | `npm test` and runtime validation | approved change |
