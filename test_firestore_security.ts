import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { AuthorizationEngine } from "./src/engine/AuthorizationEngine";
import { getCanonicalEmail } from "./src/security/authIdentity";
import {
  ALLOWED_ADMIN_EMAILS,
  isAllowedAdminEmail,
} from "./src/server/adminAllowlist";
import {
  hashPin,
  validateLoginPin,
  validateRegisterPin,
  verifyPin,
} from "./src/server/customerAuth";

assert.equal(
  getCanonicalEmail("F.O.Startups+orders@googlemail.com"),
  "fostartups@gmail.com",
);
assert.equal(isAllowedAdminEmail("fostartups@gmail.com"), true);
assert.equal(
  isAllowedAdminEmail("F.O.Startups+orders@googlemail.com"),
  true,
);
assert.equal(isAllowedAdminEmail("customer@gmail.com"), false);
assert.equal(isAllowedAdminEmail(""), false);
assert.equal(isAllowedAdminEmail(undefined), false);

const allowlistedCustomer = {
  name: "Allowlisted",
  email: ALLOWED_ADMIN_EMAILS[0],
  phone: "",
};
assert.equal(
  AuthorizationEngine.resolveRole(null),
  AuthorizationEngine.ROLES.GUEST,
);
assert.equal(
  AuthorizationEngine.resolveRole(allowlistedCustomer),
  AuthorizationEngine.ROLES.CUSTOMER,
  "an allowlisted email without a server role stays Customer",
);
assert.equal(
  AuthorizationEngine.canViewStaffDashboard(allowlistedCustomer),
  false,
);
assert.equal(
  AuthorizationEngine.resolveRole({
    ...allowlistedCustomer,
    role: "Super Administrator",
  }),
  AuthorizationEngine.ROLES.SUPER_ADMINISTRATOR,
);
assert.equal(
  AuthorizationEngine.canViewStaffDashboard({
    ...allowlistedCustomer,
    role: "Super Administrator",
  }),
  true,
);
assert.equal(
  AuthorizationEngine.canManageSettings({
    ...allowlistedCustomer,
    role: "Super Administrator",
  }),
  true,
);
assert.equal(
  AuthorizationEngine.resolveRole({
    name: "Staff",
    email: "customer@gmail.com",
    phone: "",
    role: "Administrator",
  }),
  AuthorizationEngine.ROLES.ADMINISTRATOR,
);
const tailorUser = {
  name: "Workshop Tailor",
  email: "tailor@example.test",
  phone: "",
  role: "Tailor",
};
assert.equal(
  AuthorizationEngine.resolveRole(tailorUser),
  AuthorizationEngine.ROLES.TAILOR,
);
assert.equal(AuthorizationEngine.canViewStaffDashboard(tailorUser), true);
assert.equal(AuthorizationEngine.canUpdateProductionStatus(tailorUser), true);
assert.equal(AuthorizationEngine.canManageOrders(tailorUser), false);
assert.equal(AuthorizationEngine.canApprovePayments(tailorUser), false);
assert.equal(AuthorizationEngine.canManageCustomers(tailorUser), false);
assert.equal(AuthorizationEngine.canManageReferenceData(tailorUser), false);
assert.equal(AuthorizationEngine.canExportReports(tailorUser), false);
assert.equal(AuthorizationEngine.canManageSettings(tailorUser), false);
assert.equal(AuthorizationEngine.canManageUsers(tailorUser), false);
assert.equal(
  AuthorizationEngine.resolveRole({
    ...allowlistedCustomer,
    role: "super administrator",
  }),
  AuthorizationEngine.ROLES.CUSTOMER,
  "only the exact server role string is elevated",
);
assert.equal(
  AuthorizationEngine.resolveRole({
    name: "Missing",
    email: "customer@gmail.com",
    phone: "",
  }),
  AuthorizationEngine.ROLES.CUSTOMER,
);
assert.equal("isAdminEmail" in AuthorizationEngine, false);
assert.equal("ALLOWED_ADMIN_EMAILS" in AuthorizationEngine, false);

const CLIENT_SOURCE_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
]);

function listClientSources(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "server") continue;
      files.push(...listClientSources(fullPath));
      continue;
    }
    if (CLIENT_SOURCE_EXTENSIONS.has(path.extname(entry.name))) {
      files.push(fullPath);
    }
  }
  return files;
}

const allowlistedAddresses = [
  ...new Set(
    ALLOWED_ADMIN_EMAILS.flatMap((email) => [
      email,
      getCanonicalEmail(email),
    ]),
  ),
];
const clientSources = listClientSources("src");
assert.ok(
  clientSources.some((file) => file.endsWith(`${path.sep}AuthorizationEngine.ts`)),
  "client scan must include the authorization engine",
);
assert.ok(
  clientSources.every((file) => !file.replace(/\\/g, "/").includes("/server/")),
  "client scan must not include server modules",
);

for (const file of clientSources) {
  const source = readFileSync(file, "utf8");
  const relative = file.replace(/\\/g, "/");
  assert.equal(
    source.includes("ALLOWED_ADMIN_EMAILS"),
    false,
    `${relative} must not reference ALLOWED_ADMIN_EMAILS`,
  );
  assert.equal(
    source.includes("isAllowedAdminEmail"),
    false,
    `${relative} must not reference isAllowedAdminEmail`,
  );
  assert.equal(
    source.includes("isAllowedTailorEmail"),
    false,
    `${relative} must not reference isAllowedTailorEmail`,
  );
  assert.equal(
    source.includes("TAILOR_EMAILS"),
    false,
    `${relative} must not reference TAILOR_EMAILS`,
  );
  assert.equal(
    source.includes("isAdminEmail"),
    false,
    `${relative} must not reference isAdminEmail`,
  );
  assert.equal(
    source.includes("adminAllowlist"),
    false,
    `${relative} must not import the server allowlist module`,
  );
  for (const address of allowlistedAddresses) {
    assert.equal(
      source.includes(address),
      false,
      `${relative} must not contain an admin allowlist address`,
    );
  }
}

const pinHash = hashPin("4826", "0123456789abcdef0123456789abcdef");
assert.equal(verifyPin("4826", pinHash), true);
assert.equal(verifyPin("4827", pinHash), false);
assert.equal(validateLoginPin("4826"), true);
assert.equal(validateLoginPin("482619"), true);
assert.equal(validateRegisterPin("482619"), true);
assert.equal(validateRegisterPin("4826"), false);
assert.equal(validateLoginPin("48261"), false);
assert.equal(validateRegisterPin("48261"), false);
assert.equal(validateLoginPin("48a6"), false);
assert.equal(validateRegisterPin("48a6"), false);

const rules = readFileSync("firestore.rules", "utf8");
assert.doesNotMatch(rules, /function isAdmin\(\)\s*\{\s*return true/);
assert.match(
  rules,
  /function isTailor\(\)\s*\{\s*return isSignedIn\(\) && request\.auth\.token\.tailor == true;\s*\}/,
);
assert.match(
  rules,
  /match \/customers\/\{customerId\} \{\s*allow read: if isAdmin\(\) \|\| ownsExistingDocument\(\)/,
);
assert.match(
  rules,
  /match \/orders\/\{orderId\} \{\s*allow read: if isAdmin\(\) \|\| isTailor\(\) \|\| ownsExistingDocument\(\)/,
);
assert.match(
  rules,
  /match \/future_order_v2_payments\/\{orderId\} \{[\s\S]*?allow read: if isAdmin\(\) \|\| isTailor\(\) \|\| ownsExistingDocument\(\);[\s\S]*?allow write: if false;/,
);
assert.match(
  rules,
  /match \/future_order_v2_workshop\/\{orderId\} \{[\s\S]*?allow read: if isAdmin\(\) \|\| isTailor\(\) \|\| ownsExistingDocument\(\);[\s\S]*?allow create, update: if isAdmin\(\)[\s\S]*?pickupPin\.matches\('\^\[0-9\]\{6\}\$'\)[\s\S]*?pickupPin == ""[\s\S]*?dispatchStatus in \["not_dispatched", "dispatched", "arrived"\][\s\S]*?stageHistory is list[\s\S]*?stageHistory\.size\(\) >= 1[\s\S]*?stageHistory\.size\(\) <= 24[\s\S]*?stageHistory\.size\(\) - 1\]\.stage\s*== request\.resource\.data\.currentStage[\s\S]*?stageHistory\.size\(\) - 1\]\.status\s*== request\.resource\.data\.status[\s\S]*?allow delete: if false;/,
);
assert.match(
  rules,
  /match \/future_order_v2_personalized_prices\/\{orderId\} \{[\s\S]*?allow read: if isAdmin\(\) \|\| isTailor\(\) \|\| ownsExistingDocument\(\);[\s\S]*?allow create, update: if isAdmin\(\)[\s\S]*?allow delete: if false;/,
);
assert.match(
  rules,
  /match \/future_order_v2_notification_outbox\/\{notificationId\} \{[\s\S]*?allow read: if isAdmin\(\);[\s\S]*?allow create: if isAdmin\(\)[\s\S]*?kind == "personalized_price_ready"[\s\S]*?status == "queued"[\s\S]*?allow update, delete: if false;/,
);
assert.match(
  rules,
  /request\.auth\.token\.firebase\.sign_in_provider != "anonymous"/,
);
assert.match(rules, /request\.auth\.token\.admin == true/);
assert.match(rules, /resource\.data\.ownerUid == request\.auth\.uid/);
assert.match(rules, /request\.resource\.data\.ownerUid == request\.auth\.uid/);
assert.match(
  rules,
  /match \/fabric_drafts\/\{document=\*\*\}[\s\S]*?allow read, write: if isAdmin\(\)/,
);
assert.match(
  rules,
  /match \/futureDesignStudioDrafts\/\{ownerUid\} \{[\s\S]*?allow read: if isAdmin\(\) \|\| ownsDocumentPath\(ownerUid\)/,
);
assert.match(
  rules,
  /draft\.journeySchemaVersion == 1 \|\| draft\.journeySchemaVersion == 2/,
);
assert.match(
  rules,
  /"custom_details",\s*"personalized_additions",\s*"measurement",\s*"try_on"/,
);
assert.match(
  rules,
  /request\.auth\.uid == ownerUid/,
);
assert.match(
  rules,
  /request\.resource\.data\.revision == resource\.data\.revision \+ 1/,
);
assert.match(
  rules,
  /request\.resource\.data\.createdAt == resource\.data\.createdAt/,
);
assert.match(
  rules,
  /request\.resource\.data\.updatedAt == request\.time/,
);
assert.match(
  rules,
  /data\.lifecycleStatus == "cleared"[\s\S]*?!data\.keys\(\)\.hasAny\(\["draft"\]\)/,
);
assert.match(
  rules,
  /match \/futureDesignStudioDrafts\/\{ownerUid\}[\s\S]*?allow delete: if false/,
);
assert.match(
  rules,
  /match \/savedStudioOrders\/\{ownerUid\} \{[\s\S]*?allow read: if isAdmin\(\) \|\| ownsDocumentPath\(ownerUid\)/,
);
assert.match(
  rules,
  /match \/savedStudioOrders\/\{ownerUid\} \{[\s\S]*?allow create: if ownsDocumentPath\(ownerUid\)/,
);
assert.match(
  rules,
  /function savedStudioOrderIndexAfter\(ownerUid\)/,
);
assert.match(
  rules,
  /getAfter\(\/databases\/\$\(database\)\/documents\/savedStudioOrders\/\$\(ownerUid\)\)/,
);
assert.match(
  rules,
  /savedStudioOrderIndexAfter\(ownerUid\)\.itemIds\.size\(\) <= 5/,
);
assert.match(
  rules,
  /match \/savedStudioOrders\/\{ownerUid\}\/items\/\{savedOrderId\} \{[\s\S]*?allow delete: if ownsDocumentPath\(ownerUid\)/,
);
assert.match(
  rules,
  /request\.resource\.data\.revision == resource\.data\.revision \+ 1/,
);
assert.doesNotMatch(
  rules,
  /match \/savedStudioOrders\/\{ownerUid\} \{[\s\S]*?allow (create|update|delete): if isAdmin\(\)/,
);
assert.match(
  rules,
  /match \/staffPreviewEntitlements\/\{ownerUid\} \{\s*allow get: if ownsDocumentPath\(ownerUid\);\s*allow list, create, update, delete: if false;/,
);
assert.match(rules, /function hasValidDesignStyleRecord\(data\)/);
assert.match(
  rules,
  /match \/styles\/\{styleId\} \{[\s\S]*?resource\.data\.lifecycle == "published"/,
);
assert.match(
  rules,
  /match \/styles\/\{styleId\} \{[\s\S]*?allow create: if isAdmin\(\) && hasValidDesignStyleCreate\(styleId\)/,
);
assert.match(
  rules,
  /request\.resource\.data\.publicRevision == resource\.data\.publicRevision \+ 1/,
);
assert.match(
  rules,
  /request\.resource\.data\.eligibilityRevision == resource\.data\.eligibilityRevision \+ 1/,
);
assert.match(rules, /isExplicitLegacyDesignStyleMigration\(styleId\)/);
assert.match(
  rules,
  /resource\.data\.fabricCapacityComposition\.size\(\) > 0/,
);
assert.match(rules, /!resource\.data\.keys\(\)\.hasAny\(\[/);
assert.match(
  rules,
  /match \/styles\/\{styleId\} \{[\s\S]*?allow delete: if false;/,
);

const customerReviewRules = rules.match(
  /match \/customer_reviews\/\{reviewId\} \{[\s\S]*?\n    \}/,
)?.[0];
assert.ok(customerReviewRules, "customer_reviews rules block must exist");
assert.match(
  customerReviewRules,
  /allow read: if resource\.data\.status == "published" \|\| isAdmin\(\);/,
);
assert.match(
  customerReviewRules,
  /allow create: if isAdmin\(\) \|\| hasValidCustomerReviewCreate\(request\.resource\.data\);/,
);
assert.match(customerReviewRules, /allow update, delete: if isAdmin\(\);/);
assert.doesNotMatch(customerReviewRules, /allow (read|write|create|update|delete)[^;]*if true/);
const customerReviewCreate = rules.match(
  /function hasValidCustomerReviewCreate\(data\) \{[\s\S]*?\n    \}/,
)?.[0];
assert.ok(customerReviewCreate, "customer review create validator must exist");
for (const clause of [
  /data\.keys\(\)\.hasOnly\(\[/,
  /data\.rating is int/,
  /data\.rating >= 1/,
  /data\.rating <= 5/,
  /data\.authorName\.size\(\) <= 60/,
  /data\.body\.size\(\) >= 10/,
  /data\.body\.size\(\) <= 1000/,
  /data\.location\.size\(\) <= 80/,
  /data\.status == "published"/,
  /data\.featured == false/,
  /data\.displayOrder == 0/,
  /data\.createdAt == request\.time/,
  /data\.createdByUid == request\.auth\.uid/,
  /data\.keys\(\)\.hasOnly\(\[[^\]]*"nationality", "secondNationality"[^\]]*\]\)/,
  /data\.nationality is string && data\.nationality\.matches\("\^\[A-Z\]\{2\}\$"\)/,
  /\(!\("secondNationality" in data\)\s*\|\| \("nationality" in data/,
  /data\.secondNationality\.matches\("\^\[A-Z\]\{2\}\$"\)/,
  /data\.secondNationality != data\.nationality/,
]) {
  assert.match(customerReviewCreate, clause);
}
// Nationality stays optional: never required on create.
assert.doesNotMatch(
  customerReviewCreate.match(/data\.keys\(\)\.hasAll\(\[[^\]]*\]\)/)?.[0] ?? "",
  /nationality/i,
);

// M3: Public customGroups create shape & single-step currentMembers increment bounds
assert.match(rules, /function hasValidPublicCustomGroupShape\(data, groupId\)/);
assert.match(
  rules,
  /hasValidPublicCustomGroupShape\(request\.resource\.data, groupId\)\s*&& request\.resource\.data\.ownerUid == request\.auth\.uid\s*&& request\.resource\.data\.currentMembers == 1/,
);
assert.match(
  rules,
  /request\.resource\.data\.currentMembers == resource\.data\.currentMembers \+ 1\s*&& request\.resource\.data\.currentMembers <= resource\.data\.maxParticipants/,
);

// L4: Customer self-update cannot alter workflow fields orderStatus or method
const customerMatchBlock = rules.match(
  /match \/customers\/\{customerId\} \{[\s\S]*?\n    \}/,
)?.[0];
assert.ok(customerMatchBlock, "customers rules block must exist");
assert.doesNotMatch(customerMatchBlock, /"orderStatus"/);
assert.doesNotMatch(customerMatchBlock, /"method"/);
assert.match(customerMatchBlock, /"measurementProfiles"/);

// L3: Plaintext PIN login fallback is completely removed from customerAuth
const customerAuthSource = readFileSync("src/server/customerAuth.ts", "utf8");
assert.doesNotMatch(
  customerAuthSource,
  /\.passcode\s*===\s*pin/,
  "customerAuth must not compare plaintext PIN with ===",
);
assert.doesNotMatch(
  customerAuthSource,
  /verifyLegacyPlaintextPin/,
  "plaintext PIN login fallback must be retired from customerAuth",
);

// L1 & L2: vercel.json enforces Content-Security-Policy (no Report-Only) and narrows static HTML ACAO without adding CORS to /api/*
const vercelConfigText = readFileSync("vercel.json", "utf8");
const vercelConfig = JSON.parse(vercelConfigText) as {
  headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
};
assert.doesNotMatch(
  vercelConfigText,
  /Content-Security-Policy-Report-Only/,
  "CSP must be enforcing rather than Report-Only",
);
const globalRule = vercelConfig.headers.find((rule) => rule.source === "/(.*)");
assert.ok(globalRule, "global /(.*) header rule must exist");
const globalCsp = globalRule.headers.find(
  (h) => h.key === "Content-Security-Policy",
)?.value;
assert.ok(globalCsp, "global /(.*) rule must set enforcing Content-Security-Policy");
assert.match(globalCsp, /https:\/\/lh3\.googleusercontent\.com/);
assert.match(globalCsp, /https:\/\/www\.paypal\.com/);
assert.match(globalCsp, /https:\/\/www\.google\.com/);
assert.match(globalCsp, /https:\/\/www\.gstatic\.com/);
assert.equal(
  globalRule.headers.some((h) => h.key === "Access-Control-Allow-Origin"),
  false,
  "global /(.*) rule must not set Access-Control-Allow-Origin on /api/*",
);
const rootRule = vercelConfig.headers.find((rule) => rule.source === "/");
assert.equal(
  rootRule?.headers.find((h) => h.key === "Access-Control-Allow-Origin")?.value,
  "https://odogwu-heritage.vercel.app",
);

// Storage rules isAdmin() and isTailor() parity with Firestore rules (reject anonymous providers)
const storageRules = readFileSync("storage.rules", "utf8");
assert.match(
  storageRules,
  /function isAdmin\(\)\s*\{[\s\S]*?request\.auth\.token\.firebase\.sign_in_provider != "anonymous"[\s\S]*?request\.auth\.token\.admin == true;/,
);
assert.match(
  storageRules,
  /function isTailor\(\)\s*\{[\s\S]*?request\.auth\.token\.firebase\.sign_in_provider != "anonymous"[\s\S]*?request\.auth\.token\.tailor == true;/,
);
assert.match(
  storageRules,
  /match \/customer-design-drafts\/\{uid\}\/\{designReferenceId\}\/\{fileName\} \{[\s\S]*?allow read: if isOwner\(uid\) \|\| isAdmin\(\) \|\| isTailor\(\);[\s\S]*?allow create, update: if isOwner\(uid\)/,
);
assert.match(
  storageRules,
  /match \/customer-order-designs\/\{ownerUid\}\/\{orderId\}\/\{designReferenceId\}\/\{fileName\} \{[\s\S]*?allow read: if isOwner\(ownerUid\) \|\| isAdmin\(\) \|\| isTailor\(\);[\s\S]*?allow create, update, delete: if isAdmin\(\);/,
);

console.log("PASS: Firebase identity and Firestore rule security checks");
