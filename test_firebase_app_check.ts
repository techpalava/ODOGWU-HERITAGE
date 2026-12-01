import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  initializeResolvedFirebaseAppCheck,
  readFirebaseAppCheckEnvironmentVariables,
  resolveFirebaseAppCheckConfig,
} from "./src/utils/firebaseAppCheck";

// Disabled when site key is absent or whitespace-only
{
  const config = resolveFirebaseAppCheckConfig({
    runtimeMode: "production",
    variables: readFirebaseAppCheckEnvironmentVariables({}),
  });
  assert.deepEqual(config, {
    enabled: false,
    siteKey: null,
    provider: "recaptcha_v3",
    debugToken: null,
  });

  let initialized = false;
  const result = initializeResolvedFirebaseAppCheck({
    app: { name: "app" },
    config,
    sdk: {
      initializeAppCheck: () => {
        initialized = true;
        return {};
      },
      createReCaptchaV3Provider: () => ({}),
      createReCaptchaEnterpriseProvider: () => ({}),
    },
    globalScope: {},
  });
  assert.equal(result, null);
  assert.equal(initialized, false);
}

// Production runtime ignores debug tokens and selects requested provider
{
  const config = resolveFirebaseAppCheckConfig({
    runtimeMode: "production",
    variables: readFirebaseAppCheckEnvironmentVariables({
      VITE_FIREBASE_APP_CHECK_SITE_KEY: " 6Lc-site-key ",
      VITE_FIREBASE_APP_CHECK_PROVIDER: "recaptcha_enterprise",
      VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN: "debug-secret-must-be-ignored",
    }),
  });
  assert.deepEqual(config, {
    enabled: true,
    siteKey: "6Lc-site-key",
    provider: "recaptcha_enterprise",
    debugToken: null,
  });

  const scope: Record<string, unknown> = {};
  const calls: string[] = [];
  const result = initializeResolvedFirebaseAppCheck({
    app: { name: "prod-app" },
    config,
    sdk: {
      initializeAppCheck: (_app, options) => {
        assert.equal(options.isTokenAutoRefreshEnabled, true);
        calls.push("init");
        return { options };
      },
      createReCaptchaV3Provider: () => {
        calls.push("v3");
        return { kind: "v3" };
      },
      createReCaptchaEnterpriseProvider: (key) => {
        assert.equal(key, "6Lc-site-key");
        calls.push("enterprise");
        return { kind: "enterprise" };
      },
    },
    globalScope: scope,
  });
  assert.ok(result);
  assert.deepEqual(calls, ["enterprise", "init"]);
  assert.equal("FIREBASE_APPCHECK_DEBUG_TOKEN" in scope, false);
}

// Development runtime supports explicit debug token or boolean "true"
{
  const config = resolveFirebaseAppCheckConfig({
    runtimeMode: "development",
    variables: readFirebaseAppCheckEnvironmentVariables({
      VITE_FIREBASE_APP_CHECK_SITE_KEY: "6Lc-dev-key",
      VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN: "true",
    }),
  });
  assert.equal(config.provider, "recaptcha_v3");
  assert.equal(config.debugToken, true);

  const scope: Record<string, unknown> = {};
  const calls: string[] = [];
  initializeResolvedFirebaseAppCheck({
    app: { name: "dev-app" },
    config,
    sdk: {
      initializeAppCheck: () => {
        calls.push("init");
        return { ok: true };
      },
      createReCaptchaV3Provider: (key) => {
        assert.equal(key, "6Lc-dev-key");
        calls.push("v3");
        return { kind: "v3" };
      },
      createReCaptchaEnterpriseProvider: () => {
        calls.push("enterprise");
        return { kind: "enterprise" };
      },
    },
    globalScope: scope,
  });
  assert.deepEqual(calls, ["v3", "init"]);
  assert.equal(scope.FIREBASE_APPCHECK_DEBUG_TOKEN, true);
}

// Non-browser execution (globalScope == null) is a safe no-op
{
  const config = resolveFirebaseAppCheckConfig({
    runtimeMode: "production",
    variables: { VITE_FIREBASE_APP_CHECK_SITE_KEY: "6Lc-ssr-key" },
  });
  let called = false;
  const result = initializeResolvedFirebaseAppCheck({
    app: { name: "ssr-app" },
    config,
    sdk: {
      initializeAppCheck: () => {
        called = true;
        return {};
      },
      createReCaptchaV3Provider: () => ({}),
      createReCaptchaEnterpriseProvider: () => ({}),
    },
    globalScope: null,
  });
  assert.equal(result, null);
  assert.equal(called, false);
}

// Source boundary: firebase.ts wires opt-in App Check via firebaseAppCheck helper
const firebaseSource = readFileSync("src/services/firebase.ts", "utf8");
assert.match(firebaseSource, /initializeResolvedFirebaseAppCheck/);
assert.match(firebaseSource, /VITE_FIREBASE_APP_CHECK_SITE_KEY/);

console.log("PASS: optional Firebase App Check configuration and initialization");
