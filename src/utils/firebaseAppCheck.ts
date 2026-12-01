import type { FirebaseRuntimeMode } from "./firebaseClientConfiguration.js";

export type FirebaseAppCheckProviderKind =
  | "recaptcha_v3"
  | "recaptcha_enterprise";

export interface FirebaseAppCheckEnvironmentVariables {
  VITE_FIREBASE_APP_CHECK_SITE_KEY?: string;
  VITE_FIREBASE_APP_CHECK_PROVIDER?: string;
  VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN?: string;
}

export interface ResolvedFirebaseAppCheckConfig {
  readonly enabled: boolean;
  readonly siteKey: string | null;
  readonly provider: FirebaseAppCheckProviderKind;
  readonly debugToken: string | boolean | null;
}

const trimString = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

export const readFirebaseAppCheckEnvironmentVariables = (
  environment: Readonly<Record<string, unknown>>,
): FirebaseAppCheckEnvironmentVariables => ({
  VITE_FIREBASE_APP_CHECK_SITE_KEY:
    typeof environment.VITE_FIREBASE_APP_CHECK_SITE_KEY === "string"
      ? environment.VITE_FIREBASE_APP_CHECK_SITE_KEY
      : undefined,
  VITE_FIREBASE_APP_CHECK_PROVIDER:
    typeof environment.VITE_FIREBASE_APP_CHECK_PROVIDER === "string"
      ? environment.VITE_FIREBASE_APP_CHECK_PROVIDER
      : undefined,
  VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN:
    typeof environment.VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN === "string"
      ? environment.VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN
      : undefined,
});

/**
 * Resolves optional Firebase App Check configuration.
 *
 * - Disabled (no-op) when `VITE_FIREBASE_APP_CHECK_SITE_KEY` is blank/unset.
 * - Supports `recaptcha_v3` (default) and `recaptcha_enterprise`.
 * - Debug tokens are strictly ignored in `production` builds so a staging or
 *   deployed bundle can never bypass attestation via a debug token.
 */
export const resolveFirebaseAppCheckConfig = ({
  runtimeMode,
  variables,
}: {
  runtimeMode: FirebaseRuntimeMode;
  variables: FirebaseAppCheckEnvironmentVariables;
}): ResolvedFirebaseAppCheckConfig => {
  const siteKey = trimString(variables.VITE_FIREBASE_APP_CHECK_SITE_KEY);
  const rawProvider = trimString(
    variables.VITE_FIREBASE_APP_CHECK_PROVIDER,
  ).toLowerCase();
  const provider: FirebaseAppCheckProviderKind =
    rawProvider === "recaptcha_enterprise"
      ? "recaptcha_enterprise"
      : "recaptcha_v3";

  if (!siteKey) {
    return {
      enabled: false,
      siteKey: null,
      provider,
      debugToken: null,
    };
  }

  let debugToken: string | boolean | null = null;
  if (runtimeMode === "development") {
    const rawDebug = trimString(variables.VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN);
    if (rawDebug === "true") {
      debugToken = true;
    } else if (rawDebug !== "" && rawDebug !== "false") {
      debugToken = rawDebug;
    }
  }

  return {
    enabled: true,
    siteKey,
    provider,
    debugToken,
  };
};

export interface FirebaseAppCheckSdk {
  initializeAppCheck: (
    app: unknown,
    options: { provider: unknown; isTokenAutoRefreshEnabled: boolean },
  ) => unknown;
  createReCaptchaV3Provider: (siteKey: string) => unknown;
  createReCaptchaEnterpriseProvider: (siteKey: string) => unknown;
}

export const initializeResolvedFirebaseAppCheck = ({
  app,
  config,
  sdk,
  globalScope,
}: {
  app: unknown;
  config: ResolvedFirebaseAppCheckConfig;
  sdk: FirebaseAppCheckSdk;
  globalScope?: Record<string, unknown> | null;
}): unknown | null => {
  if (!config.enabled || !config.siteKey) return null;
  if (!globalScope) return null;

  if (config.debugToken !== null) {
    globalScope.FIREBASE_APPCHECK_DEBUG_TOKEN = config.debugToken;
  }

  const provider =
    config.provider === "recaptcha_enterprise"
      ? sdk.createReCaptchaEnterpriseProvider(config.siteKey)
      : sdk.createReCaptchaV3Provider(config.siteKey);

  return sdk.initializeAppCheck(app, {
    provider,
    isTokenAutoRefreshEnabled: true,
  });
};
