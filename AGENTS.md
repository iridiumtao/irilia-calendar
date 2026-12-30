# Irilia Calendar

Offline-first meal-plan calendar with shopping lists, shared by a couple or family. Expo (development build, not Expo Go) with React Native Firebase (Auth, Firestore), iOS and Android.

## Project Scale: 5-Day Hackathon

This is a small project, scoped like a 5-day hackathon. Do not over-engineer.

- Choose the simplest solution that works for one couple or family. Do not design for large-scale production use yet.
- Add abstractions, layers, dependencies or configuration only when the current feature needs them, not for possible future needs.
- When a simple approach has a known limit at larger scale, accept it and move on.

## Design Principle: Start From the User

Users are couples and families sharing a calendar. Design from what they experience, not from what the technology makes possible.

- Start each feature by naming the real situation the user is in and what they need to know or do. If there is no such situation, do not build it.
- Prefer preventing a problem over building UI to explain or recover from it.
- Interrupt the user only when they need to act or would otherwise be misled. Success stays quiet.
- Use the user's words in UI text, not technical terms such as sync conflict, permission denied or write rejected.
- Before adding a mechanism for an edge case, check how likely real users are to hit it and how comparable apps handle it. Record accepted gaps in an ADR.

## Frontend Skills

- When changing UI, start with `src/ui/theme.ts`, `src/ui/components/`, and the existing personal and shared appearance settings. Use [Expo Design Systems](.claude/skills/expo-design-system/SKILL.md) when consolidating repeated styles or extending shared components. Extend the existing theme where values serve the same purpose across screens.
- Use [React Native Skills](.claude/skills/react-native-skills/SKILL.md) as a reference for the problem at hand, such as list performance, keyboard behavior, safe areas, or rendering. Tie new native dependencies and navigation changes to a current feature need.
- Verify native changes with the project's Expo Development Build. iOS native dependencies use Swift Package Manager.

## Commands

- `npm run ios` / `npm run android`: build and run the development build
- `npm run ios:fresh`: regenerate `ios/` and install the development build. Use it after changing `app.json`, icons or native packages, which `npm run ios` does not pick up once `ios/` exists. Hand edits in Xcode are lost
- `npm run ios:release`: install a Release build that runs without Metro. It does not regenerate `ios/`, so run `ios:fresh` first after native changes
- Both install on the device whose UDID is in `.ios-device` at the repo root (gitignored, one line; UDIDs come from `xcrun devicectl list devices`), and show a device list when the file is missing
- The iOS scripts pass `ios-build.xcconfig` to Xcode, which turns on its compilation cache. After DerivedData is cleared, a Release build takes about 80 s instead of 280 s. The cache does not carry over to another folder, so the first build in a git worktree is still slow
- `npm start`: start Metro for an installed development build
- `npm run typecheck`: TypeScript check
- `npm test`: unit tests (Jest, jest-expo)
- `npm run emulators` + `npm run start:emulator`: run the development build against local Auth and Firestore emulators with `firestore.rules`, instead of the production project. It uses its own `demo-irilia-dev` Firebase app, so its sign-in and offline cache stay apart from production. `npm run seed:emulators` (after each emulator start) adds mia@example.test and leo@example.test, password "password", sharing one empty calendar, and runs `adb reverse` so connected Android phones and emulators reach the emulators and Metro.
- `npm run test:rules`: Security Rules and data-layer tests on the Firestore emulator (`test/`, kept out of `npm test`). Needs Java 21+. `test/jest.config.js` maps `@react-native-firebase/firestore` to the Firebase JS SDK, so `src/data` runs unchanged in Node. Meal and trip types live in `src/model/mealPlan.ts`; enum values must also be listed in `firestore.rules`.
- `npm run test:phase0 -- [ios|android|emulator]`: Phase 0 acceptance tests, fully automatic, 30-minute limit. Needs Java for the Firestore emulator; 21 is recommended (older versions only warn in firebase-tools 14, and firebase-tools 15 will require 21). Test data shapes live in `e2e/phase0/model.mjs`; update them when the schema changes.

## Notes

- We use the pre-release Expo SDK 59.0.7 (npm `next` tag; `latest` is still 58.x) with React Native 0.89.1. These versions let iOS build with Swift Package Manager only, with no CocoaPods (`"useCocoaPods": false` in `app.json`). Do not add CocoaPods or a Podfile-based step; native iOS dependencies come in through Swift Package Manager.
- `google-services.json` and `GoogleService-Info.plist` are gitignored and must exist in the repo root to build.
- `/ios` and `/android` are generated and gitignored; change native settings through `app.json` config plugins.
- Roadmap and progress: `docs/roadmap.md`. Tick an item there when it is verified done. The MVP is Phase 2 complete; Phases 3 and 4 come after it.
- Architecture decisions: `docs/adr/`, one decision per file. Put a new decision in its own ADR rather than growing an existing one.
