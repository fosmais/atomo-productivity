# Android build checklist (MVP1)

This is an Android scaffold, **not** a release-ready app.

1. From `apps/mobile`, install dependencies and run `npx expo-doctor` and `npm run typecheck`.
2. Configure `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` for the isolated homologation environment. These are client-public values; never use a service-role key.
   - `EXPO_PUBLIC_APP_ENV`: `production`, `homologation` or `development` (default). Only `production` may fall back to `https://www.myryra.com`; any other value **requires** `EXPO_PUBLIC_MYRYRA_API_URL` and refuses the production domain, so an HML build can never call PROD.
   - `EXPO_PUBLIC_MYRYRA_API_URL`: HTTPS base of the API for this environment (LAN `http://192.168.x.x:3100` / `http://10.0.2.2:3100` only in `__DEV__`).
   - `EXPO_PUBLIC_GIT_SHA` and `EXPO_PUBLIC_APP_VERSION`: shown on the login, loading and profile screens (`vX · sha · HML · host`) so homologation always confirms the exact build. Example (PowerShell): `$env:EXPO_PUBLIC_GIT_SHA = git rev-parse --short HEAD`.
   - Run `npm test` for the auth gate / draft isolation unit tests (Node 22).
3. Create/associate an Expo EAS project using your Expo account (`npx eas-cli init`); this step requires account authorization.
4. For internal Android testing, use `npx eas-cli build --platform android --profile preview` (APK).
5. For Play Store delivery, use `npx eas-cli build --platform android --profile production` (AAB), after confirming Android application ID ownership, signing credentials, store policies, privacy disclosures and billing requirements.

**Not yet implemented:** Google sign-in, calendar sync, push, Google Play Billing and release signing. Do not ship production with these missing.
