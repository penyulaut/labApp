# Framework migration plan

Source path: workspace-root static web frontend (`index.html`, `styles.css`, `app.js`).
Target path: existing Expo Router package at `frontend/`.

| ID | Work item | Source evidence | Target design | Dependencies | Validation | Status |
|---|---|---|---|---|---|---|
| 1 | Establish target baseline | `frontend/package.json`, Expo starter routes | Capture current Expo lint and Android export before app changes | None | Standalone baseline: 2 passed (lint and Android export) | Done |
| 2 | Build native shell and dashboard | `index.html`; dashboard markup and `.stats-grid` / `.schedule-panel` styles | Native safe-area dashboard with summary cards, today's schedule, announcements, bottom tabs | 1 | TypeScript, lint, Android bundle export | Implemented; all automated checks pass |
| 3 | Port schedule and history views | `app.js` `renderSchedule`, `renderHistory`; `scheduleData`, `sampleActivities` | Native filters, cards and activity detail in tabs/modal screens | 2 | Focused Vitest tests, lint, Android bundle export | Implemented; all automated checks pass |
| 4 | Port attendance UX and forms | `app.js` `renderAttendance`, `renderLeave`, `renderSwap` | Native live camera, image compression, BAP/log forms, shift-swap and leave screens; no backend writes | 2 | Form validation tests, Android bundle export; camera requires device | Implemented; live device capture is unvalidated |
| 5 | Port announcements, profile, auth and coordinator UI | `app.js` renderers for announcements/profile/auth/admin | Native screens reachable from dashboard and profile/navigation | 2 | TypeScript, lint, Android bundle export | Implemented; all automated checks pass |
| 6 | Cross-cutting behavior and frontend handoff | Browser DOM/modals/toasts, demo labels, sample data | Native navigation, Alert feedback, form validation, and demo-only disclosure | 2-5 | Final standalone validation; device check unavailable | Automated validation passed; device validation blocked |
| 7 | Source cutover and removal | Root `index.html`, `styles.css`, `app.js` remain intact | Keep the web source as a separate reference frontend | 1-6 | User selected retaining the source files | Preserved by user choice; no removal planned |

## Contract changes

| Contract | Source value | Target value | Why required | Alternatives considered | Validation evidence | Approval status |
|---|---|---|---|---|---|---|
| App runtime and platform | Browser app, HTML/CSS/JS | Expo React Native Android app, TypeScript | Explicit target requested by user | Keep browser UI or WebView | Expo lint and Android export | approved change |
| Product identity | Expo starter name/scheme `frontend` | App name `LabAssist`, slug/scheme `labassist` | Use the requested product name on the mobile target | Keep starter branding | Expo config and Android bundle export | approved change |
| Navigation | Hash route links | Expo Router/native navigation | Required for native UX | WebView hash navigation | Android bundle export and route smoke review | approved change |
| Dev/build/test scripts | Static file opening; no scripts | Preserve Expo `start`, `android`, `web`, `lint`; add `test: vitest run` | Target is existing Expo project; test script runs focused tests | Replace scripts | Run retained commands and tests | approved change |
| Backend and persistence | In-memory browser demo only | In-memory mobile demo only; no API | Backend deferred by user | Add backend or local persistence | Confirm no HTTP/API calls added | preserved |
| Camera and image processing | Browser live capture via `getUserMedia`, JPEG 75% | `expo-camera` live capture and `expo-image-manipulator` JPEG 75%, resize width to 1080; camera permission configured; no upload | Native camera replacement and PRD camera-only requirement | Gallery picker (not acceptable by PRD); defer all camera UI | Android bundle export; hardware/permission check unavailable without device | approved change; device validation blocked |
| Test command | No test script | `npm test` runs Vitest once | Add focused regression coverage for migrated history filters and checkout validation | No test script | `npm test` | approved change |
| Source cutover | Standalone static web frontend still exists | Retain unchanged alongside the independently runnable Android package | User selected keeping the original frontend files | Remove source and switch exclusively to mobile | User selected retaining the source files | preserved by user choice |
