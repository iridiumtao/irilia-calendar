# Irilia Calendar

Offline-first, collaborative calendar + todo app. Expo (development build, not Expo Go) with React Native Firebase (Auth, Firestore), iOS and Android.

## Commands

- `npm run ios` / `npm run android`: build and run the development build
- `npm start`: start Metro for an installed development build
- `npm run typecheck`: TypeScript check

## Notes

- The product name is "Irilia" (one `l`). The Firebase project ID `irillia-calendar` (two `l`) is permanent; do not "fix" it.
- `google-services.json` and `GoogleService-Info.plist` are gitignored and must exist in the repo root to build.
- `/ios` and `/android` are generated and gitignored; change native settings through `app.json` config plugins.
- Roadmap and architecture decisions: `docs/adr/`. Tick the checklist in ADR-0001 when an item is verified done.
