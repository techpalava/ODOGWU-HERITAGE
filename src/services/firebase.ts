/**
 * ============================================================================
 * DEPLOYMENT CHECKLIST & FIREBASE CONSOLE SETUP NOTE
 * ============================================================================
 * The committed Firebase project is PRE-LAUNCH STAGING, not production.
 * A dedicated production Firebase project must be created before public launch.
 *
 * For Google Authentication in the current staging project:
 * 1. Go to Firebase Console -> Authentication -> Sign-in method.
 * 2. Ensure the "Google" provider is ENABLED.
 * 3. Go to Firebase Console -> Authentication -> Settings -> Authorized domains.
 * 4. Register localhost for local QA after an ignored `.env.local` is present.
 * 5. Do not treat odogwu-heritage.vercel.app as a production Firebase project.
 * ============================================================================
 *
 * Canonical client Firebase boundary. Local development fails closed unless
 * explicit staging VITE_FIREBASE_* configuration is present. Vite production
 * builds currently use the committed staging Web configuration.
 */

import { initializeApp } from "firebase/app";
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  ReCaptchaV3Provider,
  type AppCheck,
} from "firebase/app-check";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getAuth } from "firebase/auth";
import committedStagingConfig from "../../firebase-applet-config.json";
import {
  emitFirebaseClientConfigurationDiagnostic,
  readFirebaseClientEnvironmentVariables,
  resolveFirebaseClientConfiguration,
  resolveFirebaseRuntimeMode,
} from "../utils/firebaseClientConfiguration.js";
import {
  initializeResolvedFirebaseAppCheck,
  readFirebaseAppCheckEnvironmentVariables,
  resolveFirebaseAppCheckConfig,
} from "../utils/firebaseAppCheck.js";

const viteEnv = import.meta.env;
const runtimeMode = resolveFirebaseRuntimeMode({
  DEV: viteEnv?.DEV,
  PROD: viteEnv?.PROD,
  MODE: viteEnv?.MODE,
});

const resolvedFirebaseClientConfiguration = resolveFirebaseClientConfiguration({
  runtimeMode,
  variables: readFirebaseClientEnvironmentVariables({
    VITE_APP_ENV: viteEnv?.VITE_APP_ENV,
    VITE_FIREBASE_API_KEY: viteEnv?.VITE_FIREBASE_API_KEY,
    VITE_FIREBASE_AUTH_DOMAIN: viteEnv?.VITE_FIREBASE_AUTH_DOMAIN,
    VITE_FIREBASE_PROJECT_ID: viteEnv?.VITE_FIREBASE_PROJECT_ID,
    VITE_FIREBASE_STORAGE_BUCKET: viteEnv?.VITE_FIREBASE_STORAGE_BUCKET,
    VITE_FIREBASE_MESSAGING_SENDER_ID: viteEnv?.VITE_FIREBASE_MESSAGING_SENDER_ID,
    VITE_FIREBASE_APP_ID: viteEnv?.VITE_FIREBASE_APP_ID,
    VITE_FIREBASE_MEASUREMENT_ID: viteEnv?.VITE_FIREBASE_MEASUREMENT_ID,
    VITE_FIRESTORE_DATABASE_ID: viteEnv?.VITE_FIRESTORE_DATABASE_ID,
  }),
  committedStagingConfig,
});

emitFirebaseClientConfigurationDiagnostic(
  resolvedFirebaseClientConfiguration,
  runtimeMode,
);

const app = initializeApp(
  resolvedFirebaseClientConfiguration.firebaseOptions,
);
const resolvedAppCheckConfig = resolveFirebaseAppCheckConfig({
  runtimeMode,
  variables: readFirebaseAppCheckEnvironmentVariables({
    VITE_FIREBASE_APP_CHECK_SITE_KEY: viteEnv?.VITE_FIREBASE_APP_CHECK_SITE_KEY,
    VITE_FIREBASE_APP_CHECK_PROVIDER: viteEnv?.VITE_FIREBASE_APP_CHECK_PROVIDER,
    VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN:
      viteEnv?.VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN,
  }),
});
const appCheck = initializeResolvedFirebaseAppCheck({
  app,
  config: resolvedAppCheckConfig,
  sdk: {
    initializeAppCheck: (targetApp, options) =>
      initializeAppCheck(
        targetApp as Parameters<typeof initializeAppCheck>[0],
        options as Parameters<typeof initializeAppCheck>[1],
      ),
    createReCaptchaV3Provider: (siteKey) => new ReCaptchaV3Provider(siteKey),
    createReCaptchaEnterpriseProvider: (siteKey) =>
      new ReCaptchaEnterpriseProvider(siteKey),
  },
  globalScope:
    typeof window !== "undefined"
      ? (window as unknown as Record<string, unknown>)
      : null,
}) as AppCheck | null;
const db =
  resolvedFirebaseClientConfiguration.firestoreDatabaseId === null
    ? getFirestore(app)
    : getFirestore(
        app,
        resolvedFirebaseClientConfiguration.firestoreDatabaseId,
      );
const auth = getAuth(app);
const storage = getStorage(app);

export { app, appCheck, db, auth, storage };
export const firebaseClientConfiguration = resolvedFirebaseClientConfiguration;
