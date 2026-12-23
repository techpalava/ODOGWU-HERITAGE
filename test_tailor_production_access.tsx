import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { DecodedIdToken } from "firebase-admin/auth";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { AuthorizationEngine } from "./src/engine/AuthorizationEngine";
import {
  ALLOWED_ADMIN_EMAILS,
  getAllowedTailorEmails,
  isAllowedTailorEmail,
} from "./src/server/adminAllowlist";
import { authErrorResponse } from "./src/server/authHttp";
import {
  bootstrapFirebaseCustomer,
  completeEmailCodeSignIn,
  hashPin,
  loginWithPin,
  registerWithPin,
} from "./src/server/customerAuth";
import { handleAiTryOn } from "./src/server/aiTryOnHttp";
import { AI_TRY_ON_ORDER_IMAGE_COLLECTION } from "./src/server/aiTryOnOrderImages";
import { AiTryOnOrderImagePanel } from "./src/components/AiTryOnOrderImagePanel";
import type { AiTryOnOrderImageService } from "./src/services/aiTryOnOrderImages";
import { createFakeAuth, createFakeDb } from "./testing/authFirestoreFake";

const token = (uid: string, email: string) =>
  ({ uid, email, firebase: { sign_in_provider: "google.com" } }) as unknown as DecodedIdToken;

// 1. Tailor allowlist env parsing (empty by default, canonicalized Gmail matching).
{
  assert.deepEqual(getAllowedTailorEmails({}), []);
  assert.equal(isAllowedTailorEmail("tailor@example.test", {}), false);
  const env = { TAILOR_EMAILS: "Lagos.Tailor+work@gmail.com, cutter@atelier.test" };
  assert.deepEqual(getAllowedTailorEmails(env), [
    "lagostailor@gmail.com",
    "cutter@atelier.test",
  ]);
  assert.equal(isAllowedTailorEmail("lagostailor@googlemail.com", env), true);
  assert.equal(isAllowedTailorEmail("customer@gmail.com", env), false);
}

// 2. Bootstrap issues tailor custom claim ONLY for verified Google identity + TAILOR_EMAILS or admin-assigned role: "Tailor".
{
  const previousTailors = process.env.TAILOR_EMAILS;
  process.env.TAILOR_EMAILS = "env.tailor@gmail.com";
  try {
    const { db, table } = createFakeDb();
    table("customers").set("dbtailor@gmail.com", {
      canonicalEmail: "dbtailor@gmail.com",
      email: "dbtailor@gmail.com",
      name: "DB Tailor",
      role: "Tailor",
      method: "gmail",
    });
    const { auth, byUid } = createFakeAuth([
      {
        uid: "env-tailor-google",
        email: "env.tailor@gmail.com",
        displayName: "Env Tailor",
        emailVerified: true,
        providerData: [{ providerId: "google.com", email: "env.tailor@gmail.com" }],
        customClaims: {},
      },
      {
        uid: "db-tailor-google",
        email: "dbtailor@gmail.com",
        displayName: "DB Tailor",
        emailVerified: true,
        providerData: [{ providerId: "google.com", email: "dbtailor@gmail.com" }],
        customClaims: {},
      },
      {
        uid: "tailor-unverified",
        email: "env.tailor@gmail.com",
        displayName: "Unverified Tailor",
        emailVerified: false,
        providerData: [{ providerId: "password", email: "env.tailor@gmail.com" }],
        customClaims: { tailor: true },
      },
      {
        uid: "regular-customer",
        email: "customer@gmail.com",
        displayName: "Customer",
        emailVerified: true,
        providerData: [{ providerId: "google.com", email: "customer@gmail.com" }],
        customClaims: { tailor: true },
      },
      {
        uid: "admin-user",
        email: ALLOWED_ADMIN_EMAILS[0],
        displayName: "Super Admin",
        emailVerified: true,
        providerData: [{ providerId: "google.com", email: ALLOWED_ADMIN_EMAILS[0] }],
        customClaims: {},
      },
    ]);

    const envTailorRes = await bootstrapFirebaseCustomer(
      db,
      auth,
      token("env-tailor-google", "env.tailor@gmail.com"),
    );
    assert.equal(envTailorRes.admin, false);
    assert.equal(envTailorRes.tailor, true);
    assert.equal(envTailorRes.customer.role, "Tailor");
    assert.deepEqual(byUid.get("env-tailor-google")!.customClaims, {
      admin: false,
      tailor: true,
    });

    const dbTailorRes = await bootstrapFirebaseCustomer(
      db,
      auth,
      token("db-tailor-google", "dbtailor@gmail.com"),
    );
    assert.equal(dbTailorRes.admin, false);
    assert.equal(dbTailorRes.tailor, true);
    assert.equal(dbTailorRes.customer.role, "Tailor");
    assert.deepEqual(byUid.get("db-tailor-google")!.customClaims, {
      admin: false,
      tailor: true,
    });

    // Demoting DB Tailor back to Customer revokes the tailor claim on next bootstrap.
    table("customers").set("dbtailor@gmail.com", {
      ...table("customers").get("dbtailor@gmail.com")!,
      role: "Customer",
    });
    const demotedRes = await bootstrapFirebaseCustomer(
      db,
      auth,
      token("db-tailor-google", "dbtailor@gmail.com"),
    );
    assert.equal(demotedRes.tailor, false);
    assert.equal(demotedRes.customer.role, "Customer");
    assert.equal(byUid.get("db-tailor-google")!.customClaims.tailor, false);

    // Unverified / password-only user never gets tailor claim, and stale claim is cleared.
    const unverifiedRes = await bootstrapFirebaseCustomer(
      db,
      auth,
      token("tailor-unverified", "env.tailor@gmail.com"),
    );
    assert.equal(unverifiedRes.tailor, false);
    assert.equal(byUid.get("tailor-unverified")!.customClaims.tailor, false);

    // Regular customer with stale tailor claim has it revoked.
    const regularRes = await bootstrapFirebaseCustomer(
      db,
      auth,
      token("regular-customer", "customer@gmail.com"),
    );
    assert.equal(regularRes.tailor, false);
    assert.equal(byUid.get("regular-customer")!.customClaims.tailor, false);

    // Admin keeps admin: true, tailor: false.
    const adminRes = await bootstrapFirebaseCustomer(
      db,
      auth,
      token("admin-user", ALLOWED_ADMIN_EMAILS[0]),
    );
    assert.equal(adminRes.admin, true);
    assert.equal(adminRes.tailor, false);
    assert.equal(adminRes.customer.role, "Super Administrator");
  } finally {
    if (previousTailors === undefined) delete process.env.TAILOR_EMAILS;
    else process.env.TAILOR_EMAILS = previousTailors;
  }
}

// 3. Tailor accounts cannot sign in via PIN or Email Code (verified Google required).
{
  const previousTailors = process.env.TAILOR_EMAILS;
  process.env.TAILOR_EMAILS = "tailor.only@gmail.com";
  try {
    const { db, table } = createFakeDb();
    const { auth } = createFakeAuth();
    table("customers").set("dbtailor2@gmail.com", {
      canonicalEmail: "dbtailor2@gmail.com",
      email: "dbtailor2@gmail.com",
      name: "Tailor 2",
      role: "Tailor",
      passcodeHash: hashPin("482619", "0123456789abcdef0123456789abcdef"),
    });
    await assert.rejects(
      loginWithPin(db, auth, "dbtailor2@gmail.com", "482619"),
      (err: unknown) => err instanceof Error && err.message === "TAILOR_GOOGLE_REQUIRED",
    );
    await assert.rejects(
      registerWithPin(db, auth, {
        name: "Tailor",
        email: "tailor.only@gmail.com",
        pin: "482619",
      }),
      (err: unknown) => err instanceof Error && err.message === "TAILOR_GOOGLE_REQUIRED",
    );
    await assert.rejects(
      completeEmailCodeSignIn(db, auth, { email: "dbtailor2@gmail.com" }),
      (err: unknown) => err instanceof Error && err.message === "TAILOR_GOOGLE_REQUIRED",
    );
    assert.deepEqual(authErrorResponse(new Error("TAILOR_GOOGLE_REQUIRED")), {
      status: 403,
      message: "Tailor accounts must sign in with Google.",
    });
  } finally {
    if (previousTailors === undefined) delete process.env.TAILOR_EMAILS;
    else process.env.TAILOR_EMAILS = previousTailors;
  }
}

// 4. AI Try-on saved order images: Tailor can GET (read-only), CANNOT DELETE.
{
  const { db, table } = createFakeDb();
  const orderId = "order-tailor-img-1";
  const imagePath = "ai-try-on-order-images/order-tailor-img-1/wearer.webp";
  table(AI_TRY_ON_ORDER_IMAGE_COLLECTION).set(orderId, {
    orderId,
    ownerUid: "customer-uid-1",
    status: "saved",
    images: [
      {
        wearerKey: "wearer-1",
        label: "Wearer 1",
        onModel: false,
        path: imagePath,
        mimeType: "image/webp",
        bytes: 4,
      },
    ],
    createdAt: new Date("2026-10-01T10:00:00.000Z"),
    expiresAt: new Date("2099-01-01T00:00:00.000Z"),
  });

  let deletedFiles = 0;
  const fakeBucket = {
    file: () => ({
      download: async () => [Buffer.from([1, 2, 3, 4])],
      delete: async () => {
        deletedFiles += 1;
      },
      save: async () => undefined,
    }),
  } as any;

  const invoke = async (method: "GET" | "DELETE", action: string, extraQuery = "") => {
    let statusCode = 200;
    let body: any = null;
    const res = {
      setHeader: () => undefined,
      status: (code: number) => {
        statusCode = code;
        return res;
      },
      json: (payload: any) => {
        body = payload;
        return res;
      },
    } as any;
    await handleAiTryOn(
      {
        method,
        url: `/api/ai-try-on?action=${action}&orderId=${orderId}${extraQuery}`,
        headers: { authorization: "Bearer tailor-token" },
      } as any,
      res,
      {
        getDb: () => db,
        getOrderImageBucket: () => fakeBucket,
        verifyIdToken: async () => ({
          uid: "tailor-uid-1",
          admin: false,
          tailor: true,
          firebase: { sign_in_provider: "google.com" },
        }),
        log: () => undefined,
      },
    );
    return { statusCode, body };
  };

  const listRes = await invoke("GET", "order-images");
  assert.equal(listRes.statusCode, 200);
  assert.equal(listRes.body.status, "saved");
  assert.equal(listRes.body.images.length, 1);

  const imgRes = await invoke("GET", "order-image", "&wearerKey=wearer-1");
  assert.equal(imgRes.statusCode, 200);
  assert.equal(imgRes.body.image.mimeType, "image/webp");

  const delRes = await invoke("DELETE", "order-images");
  assert.equal(delRes.statusCode, 404, "tailors cannot delete saved AI Try-on order images");
  assert.equal(deletedFiles, 0);
  assert.equal(table(AI_TRY_ON_ORDER_IMAGE_COLLECTION).get(orderId)!.status, "saved");
}

// 5. AiTryOnOrderImagePanel readOnly hides Delete AI preview button for tailors.
{
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const service: AiTryOnOrderImageService = {
    list: async () => ({
      status: "saved",
      expiresAt: "2099-01-01T00:00:00.000Z",
      images: [{ wearerKey: "w1", label: "Amaka", onModel: false }],
    }),
    image: async () => ({ mimeType: "image/webp", data: "AAAA" }),
    remove: async () => true,
  };
  let tree!: ReturnType<typeof create>;
  await act(async () => {
    tree = create(
      createElement(AiTryOnOrderImagePanel, {
        orderId: "order-ro-1",
        variant: "admin",
        service,
        readOnly: true,
      }),
    );
    await Promise.resolve();
  });
  const deleteButtons = tree.root.findAll(
    (node) => node.type === "button" && node.props["data-ai-try-on-order-image-delete"] === true,
  );
  assert.equal(deleteButtons.length, 0, "readOnly hides delete button for tailor view");
  act(() => tree.unmount());
}

// 6. Client role & UI wiring verification.
{
  const tailor = { name: "Ayo", email: "ayo@atelier.test", phone: "", role: "Tailor" };
  assert.equal(AuthorizationEngine.canAccessRoute("database", tailor), true);
  assert.equal(AuthorizationEngine.canViewStaffDashboard(tailor), true);
  assert.equal(AuthorizationEngine.canUpdateProductionStatus(tailor), true);
  assert.equal(AuthorizationEngine.canManageOrders(tailor), false);

  const dbView = readFileSync("src/components/DatabaseView.tsx", "utf8");
  assert.match(dbView, /label:\s*canManageOrders \? "Master Orders" : "Production Orders"/);
  assert.match(dbView, /data-tailor-production-orders-banner="true"/);
  assert.match(dbView, /tailorAiTryOnReadOnly=\{!canManageOrders\}/);
  assert.match(dbView, /allowAudienceToggle=\{canManageOrders\}/);
  assert.match(dbView, /<option value="Tailor">Tailor \(Read-Only Production Orders\)<\/option>/);
  assert.match(dbView, /data-admin-full-width="true"/);
  assert.match(dbView, /data-admin-header="compact"/);
  assert.match(dbView, /data-admin-top-nav="true"/);
  assert.match(dbView, /flex flex-wrap items-center gap-1\.5 bg-\[#12422C\]/);
  assert.doesNotMatch(dbView, /flex-nowrap sm:flex-wrap/);
  assert.match(dbView, /data-admin-orders-toolbar="true"\s+className="flex flex-wrap/);

  const appSource = readFileSync("src/App.tsx", "utf8");
  assert.match(appSource, /activeTab === "database"\s*\?\s*"max-w-none py-4 sm:py-6"/);

  const storeSource = readFileSync("src/store/useAppStore.ts", "utf8");
  assert.match(storeSource, /if \(AuthorizationEngine\.canManageCustomers\(canonicalUser\)\)/);
  assert.match(
    storeSource,
    /AuthorizationEngine\.canManageOrders\(canonicalUser\) \|\|\s*AuthorizationEngine\.canUpdateProductionStatus\(canonicalUser\)/,
  );
}

console.log("PASS: tailor non-admin access, custom claim, rules, and read-only Production Orders checks");
