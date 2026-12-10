import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestContext,
} from "@firebase/rules-unit-testing";
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import { createStyleBaseGarmentSpec } from "./src/config/StyleFabricCapacityConfig";
import type { StyleCategory } from "./src/types";
import {
  parseAuthoritativeDesignStyleRecord,
  prepareAuthoritativeDesignStyleRecord,
} from "./src/utils/designStyleAuthority";

const PROJECT_ID = "demo-odogwu-future-drafts";
const COLLECTION = "futureDesignStudioDrafts";
const STAFF_PREVIEW_COLLECTION = "staffPreviewEntitlements";
const STYLE_COLLECTION = "styles";
const CUSTOM_GROUP_COLLECTION = "customGroups";
const OWNER_UID = "future-draft-owner";
const OTHER_UID = "different-future-draft-owner";
const MEMBER_UID = "private-batch-member";
const PRIVATE_GROUP_ID = "private_batch_123456";
const PUBLIC_GROUP_ID = "public_batch_1234567";

const testEnvironment = await initializeTestEnvironment({
  projectId: PROJECT_ID,
  firestore: {
    host: "127.0.0.1",
    port: 8088,
    rules: readFileSync("firestore.rules", "utf8"),
  },
});

const signedIn = (uid: string): RulesTestContext =>
  testEnvironment.authenticatedContext(uid, {
    email: `${uid}@example.test`,
    firebase: { sign_in_provider: "password" },
  });

const anonymous = (): RulesTestContext =>
  testEnvironment.authenticatedContext("anonymous-user", {
    firebase: { sign_in_provider: "anonymous" },
  });

const admin = (): RulesTestContext =>
  testEnvironment.authenticatedContext("design-style-admin", {
    admin: true,
    firebase: { sign_in_provider: "password" },
  });

const reference = (context: RulesTestContext, ownerUid = OWNER_UID) =>
  doc(context.firestore(), COLLECTION, ownerUid);

const staffPreviewReference = (
  context: RulesTestContext,
  ownerUid = OWNER_UID,
) => doc(context.firestore(), STAFF_PREVIEW_COLLECTION, ownerUid);

const styleReference = (
  context: RulesTestContext,
  styleId = "strict-style-1",
) => doc(context.firestore(), STYLE_COLLECTION, styleId);

const customGroupReference = (
  context: RulesTestContext,
  groupId = PRIVATE_GROUP_ID,
) => doc(context.firestore(), CUSTOM_GROUP_COLLECTION, groupId);

const membershipReference = (
  context: RulesTestContext,
  groupId = PRIVATE_GROUP_ID,
  memberUid = MEMBER_UID,
) =>
  doc(
    context.firestore(),
    CUSTOM_GROUP_COLLECTION,
    groupId,
    "privateBatchMembers",
    memberUid,
  );

const orderReference = (context: RulesTestContext, orderId: string) =>
  doc(context.firestore(), "orders", orderId);

const directV2Order = (
  ownerUid: string,
  orderIdentity: Record<string, unknown>,
) => ({
  schemaVersion: 2,
  recordType: "future_order_v2",
  orderId: `v2-${ownerUid}`,
  ownerUid,
  customer: { ownerUid },
  masterOrder: { cartItem: { candidate: { orderIdentity } } },
  persistedAt: "2026-09-12T10:00:00.000Z",
});

const legacyOrder = (ownerUid: string) => ({
  ownerUid,
  customer: { ownerUid },
  legacyOrder: true,
});

const validPrivateGroupRecord = (
  groupId = PRIVATE_GROUP_ID,
  overrides: Record<string, unknown> = {},
) => {
  const timestamp = Timestamp.fromDate(new Date("2026-09-12T10:00:00.000Z"));
  return {
    schemaVersion: 1,
    batchId: groupId,
    ownerUid: OWNER_UID,
    organizerId: OWNER_UID,
    organizer: "Private Batch Owner",
    batchName: "Private Family Celebration",
    occasion: "Family celebration",
    description: "A private group order.",
    country: "Netherlands",
    city: "Eindhoven",
    preferredDeliveryMonth: "October 2026",
    expectedParticipants: 10,
    maxParticipants: 20,
    visibility: "PRIVATE",
    currentMembers: 1,
    closingDate: "2026-09-30",
    deliveryWindow: "October 2026",
    status: "OPEN",
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  };
};

const privateGroupCreate = (
  groupId = PRIVATE_GROUP_ID,
  overrides: Record<string, unknown> = {},
) =>
  validPrivateGroupRecord(groupId, {
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  });

const seedPrivateBatchSettings = async () => {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "settings", "business"), {
      batchSettings: {
        minParticipantsRequired: 10,
        maxGarmentsPerBatch: 300,
      },
    });
  });
};

const seedPrivateGroup = async (
  groupId = PRIVATE_GROUP_ID,
  record: Record<string, unknown> = validPrivateGroupRecord(groupId),
) => {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    await setDoc(customGroupReference(context, groupId), record);
  });
};

const seedPrivateMembership = async (
  groupId = PRIVATE_GROUP_ID,
  memberUid = MEMBER_UID,
) => {
  const timestamp = Timestamp.fromDate(new Date("2026-09-12T10:00:00.000Z"));
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    await setDoc(membershipReference(context, groupId, memberUid), {
      schemaVersion: 1,
      groupId,
      memberUid,
      role: "member",
      addedByUid: OWNER_UID,
      joinedAt: timestamp,
    });
  });
};

const validStyleRecord = (overrides: Record<string, unknown> = {}) => ({
  schemaVersion: 1,
  id: "strict-style-1",
  lifecycle: "published",
  publicRevision: 1,
  eligibilityRevision: 1,
  eligibilityFingerprint: "style-eligibility-v1-test",
  presentation: {
    name: "Strict Style",
    description: "Published through the strict Admin contract.",
    image: "https://example.test/style.webp",
    displayOrder: 1,
    gender: "unisex",
    outfitType: "Senator Set",
    garmentComposition: "2-Piece Set",
    fabricCategory: "Any",
    options: [],
    designCategories: [],
    detectedColors: { main: "", secondary: "" },
    constructionDetails: [],
    customDetailConfiguration: {
      supportedGarmentGroups: ["shirt", "trousers"],
      requiredSelectionGroups: ["shirt_construction"],
      enabled: true,
    },
    includedDesignFeatures: {
      hasMonogram: false,
      hasEmbroidery: false,
      hasMonogramTrimming: false,
    },
    monogramCuffEligible: false,
    embroideryProminence: "standard",
    defaultGarmentDetails: {},
  },
  eligibility: {
    garmentTypes: ["shirt", "trouser"],
    demographics: ["male", "female"],
    adaptability: {
      mode: "exact_only",
      garmentTypes: [],
      demographics: [],
    },
  },
  referenceComposition: {
    status: "known",
    garmentTypes: ["shirt", "trouser"],
  },
  ...overrides,
});

const seedStyle = async (
  record: Record<string, unknown> = validStyleRecord(),
  styleId = "strict-style-1",
) => {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    await setDoc(styleReference(context, styleId), record);
  });
};

const validDraft = (overrides: Record<string, unknown> = {}) => ({
  journeySchemaVersion: 1,
  currentStageId: "custom_details",
  currentStep: 4,
  updatedAt: "2026-08-15T10:00:00.000Z",
  ...overrides,
});

const activeCreate = (
  overrides: Record<string, unknown> = {},
  draftOverrides: Record<string, unknown> = {},
) => ({
  schemaVersion: 1,
  lifecycleStatus: "active",
  revision: 1,
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  draft: validDraft(draftOverrides),
  ...overrides,
});

const seedRecord = async ({
  ownerUid = OWNER_UID,
  revision = 1,
  lifecycleStatus = "active",
}: {
  ownerUid?: string;
  revision?: number;
  lifecycleStatus?: "active" | "cleared";
} = {}) => {
  const createdAt = Timestamp.fromDate(new Date("2026-08-15T10:00:00.000Z"));
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    await setDoc(reference(context, ownerUid), {
      schemaVersion: 1,
      lifecycleStatus,
      revision,
      createdAt,
      updatedAt: createdAt,
      ...(lifecycleStatus === "active" ? { draft: validDraft() } : {}),
    });
  });
  return createdAt;
};

const seedStaffPreviewEntitlement = async (ownerUid = OWNER_UID) => {
  const timestamp = Timestamp.fromDate(new Date("2026-08-15T10:00:00.000Z"));
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    await setDoc(staffPreviewReference(context, ownerUid), {
      schemaVersion: 1,
      capability: "design_studio_nine_stage_preview",
      status: "active",
      revision: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
      grantedAt: timestamp,
    });
  });
};

const updateEnvelope = ({
  createdAt,
  revision,
  lifecycleStatus = "active",
  updatedAt = serverTimestamp(),
  draft = validDraft(),
}: {
  createdAt: Timestamp;
  revision: unknown;
  lifecycleStatus?: "active" | "cleared" | string;
  updatedAt?: unknown;
  draft?: Record<string, unknown>;
}) => ({
  schemaVersion: 1,
  lifecycleStatus,
  revision,
  createdAt,
  updatedAt,
  ...(lifecycleStatus === "active" ? { draft } : {}),
});

let passed = 0;
const runCase = async (name: string, test: () => Promise<void>) => {
  await testEnvironment.clearFirestore();
  await test();
  passed += 1;
  console.log(`PASS ${String(passed).padStart(2, "0")}: ${name}`);
};

try {
  await runCase("unauthenticated and anonymous reads are denied", async () => {
    await seedRecord();
    await assertFails(getDoc(reference(testEnvironment.unauthenticatedContext())));
    await assertFails(getDoc(reference(anonymous())));
  });

  await runCase("unauthenticated create is denied", async () => {
    await assertFails(
      setDoc(reference(testEnvironment.unauthenticatedContext()), activeCreate()),
    );
  });

  await runCase("unauthenticated update is denied", async () => {
    const createdAt = await seedRecord();
    await assertFails(
      setDoc(
        reference(testEnvironment.unauthenticatedContext()),
        updateEnvelope({ createdAt, revision: 2 }),
      ),
    );
  });

  await runCase("unauthenticated delete is denied", async () => {
    await seedRecord();
    await assertFails(
      deleteDoc(reference(testEnvironment.unauthenticatedContext())),
    );
  });

  await runCase("owner can create an active draft", async () => {
    await assertSucceeds(setDoc(reference(signedIn(OWNER_UID)), activeCreate()));
  });

  await runCase("owner can read their own draft", async () => {
    await seedRecord();
    const snapshot = await assertSucceeds(getDoc(reference(signedIn(OWNER_UID))));
    assert.equal(snapshot.exists(), true);
  });

  await runCase("owner can perform an exactly sequential update", async () => {
    const createdAt = await seedRecord();
    await assertSucceeds(
      setDoc(
        reference(signedIn(OWNER_UID)),
        updateEnvelope({ createdAt, revision: 2 }),
      ),
    );
  });

  await runCase("owner can write a cleared tombstone", async () => {
    const createdAt = await seedRecord();
    await assertSucceeds(
      setDoc(
        reference(signedIn(OWNER_UID)),
        updateEnvelope({
          createdAt,
          revision: 2,
          lifecycleStatus: "cleared",
        }),
      ),
    );
  });

  await runCase("cross-owner read is denied", async () => {
    await seedRecord();
    await assertFails(getDoc(reference(signedIn(OTHER_UID))));
  });

  await runCase("cross-owner update and clear are denied", async () => {
    const createdAt = await seedRecord();
    await assertFails(
      setDoc(
        reference(signedIn(OTHER_UID)),
        updateEnvelope({ createdAt, revision: 2 }),
      ),
    );
    await assertFails(
      setDoc(
        reference(signedIn(OTHER_UID)),
        updateEnvelope({
          createdAt,
          revision: 2,
          lifecycleStatus: "cleared",
        }),
      ),
    );
  });

  await runCase("user cannot create under another UID", async () => {
    await assertFails(
      setDoc(reference(signedIn(OTHER_UID), OWNER_UID), activeCreate()),
    );
  });

  await runCase("document deletion is denied to its owner", async () => {
    await seedRecord();
    await assertFails(deleteDoc(reference(signedIn(OWNER_UID))));
  });

  await runCase("unsupported schema version is denied", async () => {
    await assertFails(
      setDoc(reference(signedIn(OWNER_UID)), activeCreate({ schemaVersion: 2 })),
    );
  });

  await runCase("invalid lifecycle status is denied", async () => {
    await assertFails(
      setDoc(
        reference(signedIn(OWNER_UID)),
        activeCreate({ lifecycleStatus: "archived" }),
      ),
    );
  });

  await runCase("unexpected top-level envelope fields are denied", async () => {
    await assertFails(
      setDoc(
        reference(signedIn(OWNER_UID)),
        activeCreate({ injectedOwnerUid: OTHER_UID }),
      ),
    );
  });

  await runCase("create timestamps use request time and createdAt is immutable", async () => {
    const fixed = Timestamp.fromDate(new Date("2025-01-01T00:00:00.000Z"));
    await assertFails(
      setDoc(
        reference(signedIn(OWNER_UID)),
        activeCreate({ createdAt: fixed }),
      ),
    );
    const createdAt = await seedRecord();
    await assertFails(
      setDoc(
        reference(signedIn(OWNER_UID)),
        updateEnvelope({ createdAt: fixed, revision: 2 }),
      ),
    );
    assert.notEqual(createdAt.toMillis(), fixed.toMillis());
  });

  await runCase("updatedAt must equal request time on create and update", async () => {
    const fixed = Timestamp.fromDate(new Date("2025-01-01T00:00:00.000Z"));
    await assertFails(
      setDoc(
        reference(signedIn(OWNER_UID)),
        activeCreate({ updatedAt: fixed }),
      ),
    );
    const createdAt = await seedRecord();
    await assertFails(
      setDoc(
        reference(signedIn(OWNER_UID)),
        updateEnvelope({ createdAt, revision: 2, updatedAt: fixed }),
      ),
    );
  });

  await runCase("initial revision must be exactly one", async () => {
    await assertFails(
      setDoc(reference(signedIn(OWNER_UID)), activeCreate({ revision: 0 })),
    );
    await assertFails(
      setDoc(reference(signedIn(OWNER_UID)), activeCreate({ revision: 2 })),
    );
  });

  await runCase("updates require revision to increase by exactly one", async () => {
    const createdAt = await seedRecord({ revision: 4 });
    await assertSucceeds(
      setDoc(
        reference(signedIn(OWNER_UID)),
        updateEnvelope({ createdAt, revision: 5 }),
      ),
    );
  });

  await runCase("malformed revisions are denied", async () => {
    const invalidRevisions: unknown[] = [1, 3, 0, -1, "2", 2.5, null];
    for (const revision of invalidRevisions) {
      await testEnvironment.clearFirestore();
      const createdAt = await seedRecord();
      await assertFails(
        setDoc(
          reference(signedIn(OWNER_UID)),
          updateEnvelope({ createdAt, revision }),
        ),
      );
    }
  });

  await runCase("active records require an approved normalized draft marker", async () => {
    await assertSucceeds(
      setDoc(reference(signedIn(OWNER_UID)), activeCreate({}, {
        journeySchemaVersion: 2,
      })),
    );
    await assertFails(
      setDoc(reference(signedIn(OWNER_UID)), activeCreate({}, {
        journeySchemaVersion: 3,
      })),
    );
    await assertFails(
      setDoc(reference(signedIn(OWNER_UID)), activeCreate({}, {
        currentStageId: "unknown_stage",
      })),
    );
    await assertFails(
      setDoc(reference(signedIn(OWNER_UID)), activeCreate({ draft: {} })),
    );
  });

  await runCase("cleared records must not retain a draft payload", async () => {
    const createdAt = await seedRecord();
    await assertFails(
      setDoc(reference(signedIn(OWNER_UID)), {
        ...updateEnvelope({
          createdAt,
          revision: 2,
          lifecycleStatus: "cleared",
        }),
        draft: validDraft(),
      }),
    );
  });

  await runCase("client owner fields cannot redirect path ownership", async () => {
    await assertSucceeds(
      setDoc(
        reference(signedIn(OWNER_UID)),
        activeCreate({}, { ownerUid: OTHER_UID }),
      ),
    );
    await assertFails(getDoc(reference(signedIn(OTHER_UID), OWNER_UID)));
  });

  await runCase("owner can read only their staff preview entitlement", async () => {
    await seedStaffPreviewEntitlement();
    const snapshot = await assertSucceeds(
      getDoc(staffPreviewReference(signedIn(OWNER_UID))),
    );
    assert.equal(snapshot.exists(), true);
    await assertFails(
      getDoc(staffPreviewReference(signedIn(OTHER_UID), OWNER_UID)),
    );
    await assertFails(
      getDoc(
        staffPreviewReference(
          testEnvironment.authenticatedContext(OTHER_UID, {
            admin: true,
            firebase: { sign_in_provider: "password" },
          }),
          OWNER_UID,
        ),
      ),
    );
  });

  await runCase("anonymous and signed-out entitlement reads are denied", async () => {
    await seedStaffPreviewEntitlement();
    await assertFails(
      getDoc(staffPreviewReference(testEnvironment.unauthenticatedContext())),
    );
    await assertFails(getDoc(staffPreviewReference(anonymous())));
  });

  await runCase("staff preview entitlement listing is denied", async () => {
    await seedStaffPreviewEntitlement();
    await assertFails(
      getDocs(
        collection(
          signedIn(OWNER_UID).firestore(),
          STAFF_PREVIEW_COLLECTION,
        ),
      ),
    );
  });

  await runCase("owner cannot create a staff preview entitlement", async () => {
    const timestamp = Timestamp.fromDate(new Date("2026-08-15T10:00:00.000Z"));
    await assertFails(
      setDoc(staffPreviewReference(signedIn(OWNER_UID)), {
        schemaVersion: 1,
        capability: "design_studio_nine_stage_preview",
        status: "active",
        revision: 1,
        createdAt: timestamp,
        updatedAt: timestamp,
        grantedAt: timestamp,
      }),
    );
  });

  await runCase("owner cannot update, revoke, or delete an entitlement", async () => {
    await seedStaffPreviewEntitlement();
    const ownerReference = staffPreviewReference(signedIn(OWNER_UID));
    await assertFails(setDoc(ownerReference, { status: "revoked" }, { merge: true }));
    await assertFails(deleteDoc(ownerReference));
  });

  await runCase("public reads are limited to valid published Design Styles", async () => {
    await seedStyle();
    await seedStyle(
      validStyleRecord({
        id: "draft-style-1",
        lifecycle: "draft",
      }),
      "draft-style-1",
    );
    const unauthenticated = testEnvironment.unauthenticatedContext();
    await assertSucceeds(getDoc(styleReference(unauthenticated)));
    await assertFails(getDoc(styleReference(unauthenticated, "draft-style-1")));
    const snapshot = await assertSucceeds(
      getDocs(
        query(
          collection(unauthenticated.firestore(), STYLE_COLLECTION),
          where("schemaVersion", "==", 1),
          where("lifecycle", "==", "published"),
        ),
      ),
    );
    assert.deepEqual(snapshot.docs.map((item) => item.id), ["strict-style-1"]);
  });

  await runCase("unbounded public Design Style listing is denied", async () => {
    await seedStyle();
    await assertFails(
      getDocs(
        collection(
          testEnvironment.unauthenticatedContext().firestore(),
          STYLE_COLLECTION,
        ),
      ),
    );
    await assertSucceeds(
      getDocs(collection(admin().firestore(), STYLE_COLLECTION)),
    );
  });

  await runCase("anonymous and non-admin Design Style writes are denied", async () => {
    await assertFails(
      setDoc(
        styleReference(testEnvironment.unauthenticatedContext()),
        validStyleRecord(),
      ),
    );
    await assertFails(setDoc(styleReference(anonymous()), validStyleRecord()));
    await assertFails(
      setDoc(styleReference(signedIn(OWNER_UID)), validStyleRecord()),
    );
  });

  await runCase("admin can create a strict Design Style record", async () => {
    await assertSucceeds(setDoc(styleReference(admin()), validStyleRecord()));
    const snapshot = await assertSucceeds(getDoc(styleReference(admin())));
    assert.equal(snapshot.data()?.lifecycle, "published");
  });

  await runCase(
    "records prepared by the Admin publish path for suit garments and sleeve option pass the rules",
    async () => {
      const suitStyle = {
        id: "admin-suit-jacket-style",
        name: "Admin Suit Jacket Style",
        description: "",
        gender: "male",
        outfitType: "Suit Jacket",
        garmentComposition: "Suit Jacket + Waistcoat + Crop Blazer",
        fabricCategory: "Any",
        options: [],
        image: "https://firebasestorage.googleapis.com/v0/b/demo/o/styles%2Fsuit.webp?alt=media&token=t",
        detectedColors: { main: "#34312e", secondary: "#67584b" },
        showsWearer: true,
        sleeveOption: "long_sleeve",
        constructionDetails: [],
        fabricCapacityComposition: [
          createStyleBaseGarmentSpec("suit_jacket"),
          createStyleBaseGarmentSpec("waistcoat"),
          createStyleBaseGarmentSpec("crop_blazer"),
        ],
        customDetailConfig: {
          representedGenders: ["male"],
          featuresMaleAndFemale: false,
          supportedGarmentGroups: ["shirt"],
          requiredSelectionGroups: [],
          enabled: true,
        },
        styleApplicability: {
          mode: "adaptable",
          garmentTypes: ["suit_jacket", "waistcoat", "crop_blazer"],
          demographics: ["male"],
        },
      } as unknown as StyleCategory;
      const created = prepareAuthoritativeDesignStyleRecord({
        style: suitStyle,
        lifecycle: "published",
        displayOrder: 1,
        referenceComposition: {
          status: "known",
          garmentTypes: ["suit_jacket", "waistcoat", "crop_blazer"],
        },
        currentRecord: null,
      });
      await assertSucceeds(
        setDoc(styleReference(admin(), created.id), created),
      );
      const parsed = parseAuthoritativeDesignStyleRecord(created.id, created);
      assert.equal(parsed.status, "valid");
      const updated = prepareAuthoritativeDesignStyleRecord({
        style: { ...suitStyle, description: "edited" } as StyleCategory,
        lifecycle: "published",
        displayOrder: 1,
        referenceComposition: created.referenceComposition,
        currentRecord: parsed.status === "valid" ? parsed.record : null,
      });
      await assertSucceeds(
        setDoc(styleReference(admin(), created.id), updated),
      );
    },
  );
  await runCase(
    "published styles may include lining and net without requiring them",
    async () => {
      const omittedId = "style-without-lining";
      await assertSucceeds(
        setDoc(
          styleReference(admin(), omittedId),
          validStyleRecord({ id: omittedId }),
        ),
      );
      const omitted = await assertSucceeds(
        getDoc(styleReference(admin(), omittedId)),
      );
      const omittedFeatures = omitted.data()?.presentation.includedDesignFeatures;
      assert.equal(Object.hasOwn(omittedFeatures, "hasLining"), false);
      assert.equal(Object.hasOwn(omittedFeatures, "hasNet"), false);

      const linedId = "style-with-lining";
      const basePresentation = validStyleRecord().presentation as Record<
        string,
        unknown
      >;
      await assertSucceeds(
        setDoc(
          styleReference(admin(), linedId),
          validStyleRecord({
            id: linedId,
            presentation: {
              ...basePresentation,
              includedDesignFeatures: {
                hasMonogram: false,
                hasEmbroidery: false,
                hasMonogramTrimming: false,
                hasLining: true,
                hasNet: true,
              },
            },
          }),
        ),
      );
      const lined = await assertSucceeds(
        getDoc(styleReference(admin(), linedId)),
      );
      const linedFeatures = lined.data()?.presentation.includedDesignFeatures;
      assert.equal(linedFeatures.hasLining, true);
      assert.equal(linedFeatures.hasNet, true);
    },
  );

  await runCase("admin cannot write malformed, unknown, or mismatched style data", async () => {
    await assertFails(
      setDoc(
        styleReference(admin()),
        validStyleRecord({ id: "different-style-id" }),
      ),
    );
    await assertFails(
      setDoc(
        styleReference(admin()),
        validStyleRecord({ lifecycle: "deleted" }),
      ),
    );
    await assertFails(
      setDoc(
        styleReference(admin()),
        validStyleRecord({ injectedPrivateField: "unsafe" }),
      ),
    );
  });

  await runCase("Design Style updates enforce public and eligibility revisions", async () => {
    await seedStyle();
    const adminReference = styleReference(admin());
    await assertSucceeds(
      setDoc(
        adminReference,
        validStyleRecord({
          publicRevision: 2,
          presentation: {
            ...(validStyleRecord().presentation as Record<string, unknown>),
            name: "Cosmetic Rename",
          },
        }),
      ),
    );
    await assertFails(
      setDoc(
        adminReference,
        validStyleRecord({ publicRevision: 2 }),
      ),
    );
    await assertFails(
      setDoc(
        adminReference,
        validStyleRecord({
          publicRevision: 3,
          eligibility: {
            ...(validStyleRecord().eligibility as Record<string, unknown>),
            garmentTypes: ["dress"],
          },
        }),
      ),
    );
    await assertSucceeds(
      setDoc(
        adminReference,
        validStyleRecord({
          publicRevision: 3,
          eligibilityRevision: 2,
          eligibilityFingerprint: "style-eligibility-v1-updated",
          eligibility: {
            ...(validStyleRecord().eligibility as Record<string, unknown>),
            garmentTypes: ["dress"],
          },
        }),
      ),
    );
  });

  await runCase("admin can explicitly migrate a valid legacy style", async () => {
    await seedStyle(
      {
        id: "strict-style-1",
        name: "Legacy Style",
        fabricCapacityComposition: [
          { key: "base:shirt", garmentType: "shirt", fabricUnits: 1 },
        ],
      },
      "strict-style-1",
    );
    await assertSucceeds(setDoc(styleReference(admin()), validStyleRecord()));
    await seedStyle(
      {
        id: "malformed-legacy-style",
        name: "Malformed legacy style",
      },
      "malformed-legacy-style",
    );
    await assertFails(
      setDoc(
        styleReference(admin(), "malformed-legacy-style"),
        validStyleRecord({ id: "malformed-legacy-style" }),
      ),
    );
    await seedStyle(
      {
        schemaVersion: 1,
        id: "malformed-v1-style",
        fabricCapacityComposition: [
          { key: "base:shirt", garmentType: "shirt", fabricUnits: 1 },
        ],
      },
      "malformed-v1-style",
    );
    await assertFails(
      setDoc(
        styleReference(admin(), "malformed-v1-style"),
        validStyleRecord({ id: "malformed-v1-style" }),
      ),
    );
  });

  await runCase("Design Style hard deletion is denied even to admin", async () => {
    await seedStyle();
    await assertFails(deleteDoc(styleReference(admin())));
    const snapshot = await assertSucceeds(getDoc(styleReference(admin())));
    assert.equal(snapshot.exists(), true);
  });

  await runCase("Private Batch creation requires an authenticated canonical owner", async () => {
    await seedPrivateBatchSettings();
    await assertFails(
      setDoc(
        customGroupReference(testEnvironment.unauthenticatedContext()),
        privateGroupCreate(),
      ),
    );
    await assertFails(
      setDoc(
        customGroupReference(signedIn(OWNER_UID), "short"),
        privateGroupCreate("short"),
      ),
    );
    await assertFails(
      setDoc(
        customGroupReference(signedIn(OWNER_UID)),
        privateGroupCreate(PRIVATE_GROUP_ID, { ownerUid: OTHER_UID }),
      ),
    );
    await assertSucceeds(
      setDoc(customGroupReference(signedIn(OWNER_UID)), privateGroupCreate()),
    );
  });

  await runCase("Private Batch creation rejects blank required text at the rules boundary", async () => {
    await seedPrivateBatchSettings();
    for (const field of [
      "batchName",
      "organizer",
      "occasion",
      "country",
      "city",
      "preferredDeliveryMonth",
      "closingDate",
      "deliveryWindow",
    ]) {
      for (const blank of ["", " ", "    ", "\t", "\n", " \t \n "]) {
        const groupId = `private_${field}_${Buffer.from(blank || "empty").toString("hex")}_123456`;
        await assertFails(
          setDoc(
            customGroupReference(signedIn(OWNER_UID), groupId),
            privateGroupCreate(groupId, { [field]: blank }),
          ),
        );
      }
    }
  });

  await runCase("Private Batch creation allows empty description and rejects whitespace-only description", async () => {
    await seedPrivateBatchSettings();
    await assertSucceeds(
      setDoc(
        customGroupReference(signedIn(OWNER_UID), "private_empty_description_ok_01"),
        privateGroupCreate("private_empty_description_ok_01", { description: "" }),
      ),
    );
    for (const blank of [" ", "    ", "\t", "\n", " \t \n "]) {
      const groupId = `private_desc_ws_${Buffer.from(blank).toString("hex")}_123456`;
      await assertFails(
        setDoc(
          customGroupReference(signedIn(OWNER_UID), groupId),
          privateGroupCreate(groupId, { description: blank }),
        ),
      );
    }
  });

  await runCase("Private Batch owner lifecycle never reopens terminal states", async () => {
    await seedPrivateBatchSettings();
    await seedPrivateGroup(PRIVATE_GROUP_ID, validPrivateGroupRecord(PRIVATE_GROUP_ID, {
      status: "COMPLETED",
    }));
    await assertFails(
      setDoc(
        customGroupReference(signedIn(OWNER_UID)),
        { status: "OPEN", updatedAt: serverTimestamp() },
        { merge: true },
      ),
    );
    await seedPrivateGroup(PRIVATE_GROUP_ID, validPrivateGroupRecord(PRIVATE_GROUP_ID, {
      status: "LOCKED",
    }));
    await assertFails(
      setDoc(
        customGroupReference(signedIn(OWNER_UID)),
        { status: "OPEN", updatedAt: serverTimestamp() },
        { merge: true },
      ),
    );
    await seedPrivateGroup(PRIVATE_GROUP_ID, validPrivateGroupRecord(PRIVATE_GROUP_ID, {
      status: "DRAFT",
    }));
    await assertSucceeds(
      setDoc(
        customGroupReference(signedIn(OWNER_UID)),
        { status: "OPEN", updatedAt: serverTimestamp() },
        { merge: true },
      ),
    );
  });

  await runCase("V2 client creates stay denied and legacy client creates are denied", async () => {
    await assertFails(
      setDoc(
        orderReference(signedIn(OWNER_UID), "v2-organizer-client"),
        directV2Order(OWNER_UID, {
          orderType: "Group Organizer",
          batchId: PRIVATE_GROUP_ID,
        }),
      ),
    );
    await assertFails(
      setDoc(
        orderReference(signedIn(MEMBER_UID), "v2-member-client"),
        directV2Order(MEMBER_UID, {
          orderType: "Group Member",
          batchId: PRIVATE_GROUP_ID,
        }),
      ),
    );
    await assertFails(
      setDoc(
        orderReference(signedIn(OTHER_UID), "v2-unrelated-client"),
        directV2Order(OTHER_UID, {
          orderType: "Group Organizer",
          batchId: PRIVATE_GROUP_ID,
        }),
      ),
    );
    const { recordType: _recordType, ...schemaOnlyV2 } = directV2Order(
      OWNER_UID,
      { orderType: "Individual" },
    );
    await assertFails(
      setDoc(
        orderReference(signedIn(OWNER_UID), "v2-schema-only-client"),
        schemaOnlyV2,
      ),
    );
    const { schemaVersion: _schemaVersion, ...recordTypeOnlyV2 } = directV2Order(
      OWNER_UID,
      { orderType: "Individual" },
    );
    await assertFails(
      setDoc(
        orderReference(signedIn(OWNER_UID), "v2-record-type-only-client"),
        recordTypeOnlyV2,
      ),
    );
    await assertFails(
      setDoc(orderReference(signedIn(OWNER_UID), "legacy-client"), legacyOrder(OWNER_UID)),
    );
    await assertFails(
      setDoc(
        orderReference(signedIn(OWNER_UID), "legacy-paid-stage-6"),
        {
          ...legacyOrder(OWNER_UID),
          customer: {
            ownerUid: OWNER_UID,
            name: "Claimed customer",
            email: "claimed@example.test",
          },
          payment: { isPaid: true, subtotal: 1, deposit: 0, remaining: 0 },
          shipment: {
            trackingId: "legacy-paid-stage-6",
            status: "Delivered",
            currentStage: 6,
          },
        },
      ),
    );
    await assertFails(
      setDoc(
        orderReference(signedIn(OWNER_UID), "legacy-extra-key"),
        { ...legacyOrder(OWNER_UID), unexpectedNote: "not a staff field" },
      ),
    );
    await assertFails(
      setDoc(
        orderReference(signedIn(OWNER_UID), "legacy-owner-mismatch"),
        { ownerUid: OTHER_UID, customer: { ownerUid: OWNER_UID } },
      ),
    );
    await assertFails(
      setDoc(
        orderReference(signedIn(OWNER_UID), "legacy-customer-mismatch"),
        { ownerUid: OWNER_UID, customer: { ownerUid: OTHER_UID } },
      ),
    );
    await assertFails(
      setDoc(
        orderReference(anonymous(), "legacy-anonymous"),
        legacyOrder("anonymous-user"),
      ),
    );
    await assertFails(
      setDoc(
        orderReference(testEnvironment.unauthenticatedContext(), "legacy-signed-out"),
        legacyOrder(OWNER_UID),
      ),
    );
    await assertSucceeds(
      setDoc(orderReference(admin(), "legacy-manual"), {
        ownerUid: "design-style-admin",
        customer: {
          name: "Guest User",
          email: "guest@asml.com",
          phone: "",
          location: "Eindhoven",
          ownerUid: "design-style-admin",
        },
        style: { id: "style-kaftan", name: "Standard Senator" },
        fabric: { code: "ODG-001", name: "Traditional Ankara" },
        design: { collar: "Mandarin High Collar" },
        garment: { type: "Shirt + Trouser Set", totalPrice: 195 },
        measurements: { neck: 16, chest: 41.5 },
        payment: {
          subtotal: 195,
          deposit: 97.5,
          remaining: 97.5,
          method: "Escrow Portal Transaction",
          date: "June 26, 2026",
          isPaid: true,
        },
        shipment: {
          trackingId: "ODH-manual",
          status: "Pattern Drafting & Sewing on Lagos floor",
          currentStage: 3,
          estimatedDeliveryDate: "",
        },
        specialInstructions: "Ensure loose comfort fits",
        notesAboutLeftoverFabric: "Sew traditional fila cap",
      }),
    );
    const ownedLegacyOrder = {
      ownerUid: OWNER_UID,
      customer: { ownerUid: OWNER_UID },
      payment: { isPaid: false, subtotal: 10, deposit: 5, remaining: 5 },
      shipment: {
        trackingId: "legacy-owned",
        status: "Saved",
        currentStage: 1,
      },
    };
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(orderReference(context, "legacy-owned"), ownedLegacyOrder);
      await setDoc(
        orderReference(context, "v2-trusted-server"),
        directV2Order(OWNER_UID, {
          orderType: "Group Organizer",
          batchId: PRIVATE_GROUP_ID,
        }),
      );
    });
    await assertSucceeds(
      setDoc(
        orderReference(signedIn(OWNER_UID), "legacy-owned"),
        ownedLegacyOrder,
        { merge: true },
      ),
    );
    await assertFails(
      setDoc(
        orderReference(signedIn(OWNER_UID), "legacy-owned"),
        {
          ...ownedLegacyOrder,
          payment: { ...ownedLegacyOrder.payment, isPaid: true },
        },
        { merge: true },
      ),
    );
  });

  await runCase("PUBLIC discovery query excludes Private Batches", async () => {
    await seedPrivateGroup();
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(customGroupReference(context, PUBLIC_GROUP_ID), {
        batchId: PUBLIC_GROUP_ID,
        ownerUid: "public-owner",
        visibility: "PUBLIC",
      });
    });
    const publicSnapshot = await assertSucceeds(
      getDocs(
        query(
          collection(
            testEnvironment.unauthenticatedContext().firestore(),
            CUSTOM_GROUP_COLLECTION,
          ),
          where("visibility", "==", "PUBLIC"),
        ),
      ),
    );
    assert.deepEqual(publicSnapshot.docs.map((item) => item.id), [PUBLIC_GROUP_ID]);
    await assertFails(
      getDocs(
        collection(
          testEnvironment.unauthenticatedContext().firestore(),
          CUSTOM_GROUP_COLLECTION,
        ),
      ),
    );
  });

  await runCase("Private Batches are unreadable and unjoinable when unauthenticated", async () => {
    await seedPrivateGroup();
    const unauthenticated = testEnvironment.unauthenticatedContext();
    await assertFails(getDoc(customGroupReference(unauthenticated)));
    await assertFails(
      setDoc(membershipReference(unauthenticated), {
        schemaVersion: 1,
        groupId: PRIVATE_GROUP_ID,
        memberUid: MEMBER_UID,
        role: "member",
      }),
    );
  });

  await runCase("owner query and organizer metadata update remain scoped", async () => {
    await seedPrivateBatchSettings();
    await seedPrivateGroup();
    const owner = signedIn(OWNER_UID);
    const ownerSnapshot = await assertSucceeds(
      getDocs(
        query(
          collection(owner.firestore(), CUSTOM_GROUP_COLLECTION),
          where("ownerUid", "==", OWNER_UID),
        ),
      ),
    );
    assert.deepEqual(ownerSnapshot.docs.map((item) => item.id), [PRIVATE_GROUP_ID]);
    await assertSucceeds(
      setDoc(
        customGroupReference(owner),
        { batchName: "Renamed Private Celebration", updatedAt: serverTimestamp() },
        { merge: true },
      ),
    );
    await assertFails(
      setDoc(
        customGroupReference(owner),
        { ownerUid: OTHER_UID, updatedAt: serverTimestamp() },
        { merge: true },
      ),
    );
  });

  await runCase("unrelated users cannot discover, mutate, delete, or forge membership", async () => {
    await seedPrivateGroup();
    const unrelated = signedIn(OTHER_UID);
    await assertFails(getDoc(customGroupReference(unrelated)));
    await assertFails(
      getDocs(collection(unrelated.firestore(), CUSTOM_GROUP_COLLECTION)),
    );
    await assertFails(
      setDoc(
        customGroupReference(unrelated),
        { batchName: "Tampered", updatedAt: serverTimestamp() },
        { merge: true },
      ),
    );
    await assertFails(deleteDoc(customGroupReference(unrelated)));
    await assertFails(
      setDoc(membershipReference(unrelated, PRIVATE_GROUP_ID, OTHER_UID), {
        schemaVersion: 1,
        groupId: PRIVATE_GROUP_ID,
        memberUid: OTHER_UID,
        role: "member",
      }),
    );
  });

  await runCase("authorized members use their UID index and exact group read only", async () => {
    await seedPrivateGroup();
    await seedPrivateMembership();
    const member = signedIn(MEMBER_UID);
    const memberships = await assertSucceeds(
      getDocs(
        query(
          collectionGroup(member.firestore(), "privateBatchMembers"),
          where("memberUid", "==", MEMBER_UID),
          where("role", "==", "member"),
        ),
      ),
    );
    assert.deepEqual(memberships.docs.map((item) => item.data().groupId), [PRIVATE_GROUP_ID]);
    await assertSucceeds(getDoc(customGroupReference(member)));
    await assertFails(
      setDoc(
        customGroupReference(member),
        { ownerUid: MEMBER_UID, updatedAt: serverTimestamp() },
        { merge: true },
      ),
    );
    await assertFails(
      getDocs(
        query(
          collection(member.firestore(), CUSTOM_GROUP_COLLECTION),
          where("ownerUid", "==", OWNER_UID),
        ),
      ),
    );
    await assertFails(
      getDocs(
        query(
          collectionGroup(signedIn(OTHER_UID).firestore(), "privateBatchMembers"),
          where("memberUid", "==", MEMBER_UID),
          where("role", "==", "member"),
        ),
      ),
    );
  });

  await runCase("historical Private Batches without membership remain owner-only", async () => {
    await seedPrivateGroup(
      PRIVATE_GROUP_ID,
      {
        batchId: PRIVATE_GROUP_ID,
        ownerUid: OWNER_UID,
        visibility: "PRIVATE",
        batchName: "Historical private group",
      },
    );
    await assertSucceeds(getDoc(customGroupReference(signedIn(OWNER_UID))));
    await assertFails(getDoc(customGroupReference(signedIn(OTHER_UID))));
  });

  await runCase("admin retains legitimate Private Batch collection access", async () => {
    await seedPrivateGroup();
    await assertSucceeds(getDoc(customGroupReference(admin())));
    await assertSucceeds(
      getDocs(collection(admin().firestore(), CUSTOM_GROUP_COLLECTION)),
    );
  });

  const savedIndexRef = (context: RulesTestContext, ownerUid = OWNER_UID) =>
    doc(context.firestore(), "savedStudioOrders", ownerUid);
  const savedItemRef = (
    context: RulesTestContext,
    savedOrderId: string,
    ownerUid = OWNER_UID,
  ) =>
    doc(
      context.firestore(),
      "savedStudioOrders",
      ownerUid,
      "items",
      savedOrderId,
    );
  const validSavedItem = (ownerUid: string, savedOrderId: string) => ({
    schemaVersion: 1,
    savedOrderId,
    ownerUid,
    name: "Standard Shirt, 22 Oct",
    garmentSummary: "Standard Shirt",
    savedStage: "garment_type",
    savedStep: 1,
    draft: {
      journeySchemaVersion: 2,
      currentStageId: "garment_type",
    },
    priceSnapshot: {
      schemaVersion: 1,
      total: 65,
      garmentConstructionSubtotal: 65,
      customDetailsPrice: 0,
      capturedAt: "2026-10-22T12:00:00.000Z",
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    revision: 1,
  });
  const commitSavedOrder = async (
    context: RulesTestContext,
    savedOrderId: string,
    itemIds: string[],
    ownerUid = OWNER_UID,
    item: Record<string, unknown> = validSavedItem(ownerUid, savedOrderId),
  ) => {
    const batch = writeBatch(context.firestore());
    batch.set(savedIndexRef(context, ownerUid), {
      schemaVersion: 1,
      ownerUid,
      itemIds,
      updatedAt: serverTimestamp(),
    });
    batch.set(savedItemRef(context, savedOrderId, ownerUid), item);
    return batch.commit();
  };

  await runCase("saved orders: other users are blocked", async () => {
    await commitSavedOrder(signedIn(OWNER_UID), "savedord00000001", [
      "savedord00000001",
    ]);
    await assertFails(getDoc(savedItemRef(signedIn(OTHER_UID), "savedord00000001")));
    await assertFails(
      commitSavedOrder(signedIn(OTHER_UID), "savedord00000002", [
        "savedord00000002",
      ]),
    );
  });

  await runCase("saved orders: guests and anonymous are blocked", async () => {
    await assertFails(
      getDoc(savedItemRef(testEnvironment.unauthenticatedContext(), "savedord00000001")),
    );
    await assertFails(
      commitSavedOrder(anonymous(), "savedord00000003", ["savedord00000003"]),
    );
  });

  await runCase("saved orders: a 6th item is rejected", async () => {
    const ids = [
      "savedord00000011",
      "savedord00000012",
      "savedord00000013",
      "savedord00000014",
      "savedord00000015",
    ];
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(savedIndexRef(context), {
        schemaVersion: 1,
        ownerUid: OWNER_UID,
        itemIds: ids,
        updatedAt: Timestamp.now(),
      });
      for (const id of ids) {
        await setDoc(savedItemRef(context, id), {
          ...validSavedItem(OWNER_UID, id),
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        });
      }
    });
    await assertFails(
      commitSavedOrder(
        signedIn(OWNER_UID),
        "savedord00000016",
        [...ids, "savedord00000016"],
      ),
    );
  });

  await runCase("saved orders: a bad shape is rejected", async () => {
    await assertFails(
      commitSavedOrder(
        signedIn(OWNER_UID),
        "savedord00000021",
        ["savedord00000021"],
        OWNER_UID,
        {
          ...validSavedItem(OWNER_UID, "savedord00000021"),
          name: "",
        },
      ),
    );
  });

  await runCase("saved orders: owner delete is allowed", async () => {
    await commitSavedOrder(signedIn(OWNER_UID), "savedord00000031", [
      "savedord00000031",
    ]);
    const owner = signedIn(OWNER_UID);
    const batch = writeBatch(owner.firestore());
    batch.set(savedIndexRef(owner), {
      schemaVersion: 1,
      ownerUid: OWNER_UID,
      itemIds: [],
      updatedAt: serverTimestamp(),
    });
    batch.delete(savedItemRef(owner, "savedord00000031"));
    await assertSucceeds(batch.commit());
  });

  await runCase("saved orders: index cannot drop an id while its item still exists", async () => {
    await commitSavedOrder(signedIn(OWNER_UID), "savedord00000041", [
      "savedord00000041",
    ]);
    const owner = signedIn(OWNER_UID);
    // Orphaning an item (to dodge the 5 cap) is rejected.
    await assertFails(
      setDoc(savedIndexRef(owner), {
        schemaVersion: 1,
        ownerUid: OWNER_UID,
        itemIds: [],
        updatedAt: serverTimestamp(),
      }),
    );
  });

  await runCase("saved orders: index cannot add two ids in one write", async () => {
    const owner = signedIn(OWNER_UID);
    const batch = writeBatch(owner.firestore());
    batch.set(savedIndexRef(owner), {
      schemaVersion: 1,
      ownerUid: OWNER_UID,
      itemIds: ["savedord00000051", "savedord00000052"],
      updatedAt: serverTimestamp(),
    });
    batch.set(
      savedItemRef(owner, "savedord00000051"),
      validSavedItem(OWNER_UID, "savedord00000051"),
    );
    batch.set(
      savedItemRef(owner, "savedord00000052"),
      validSavedItem(OWNER_UID, "savedord00000052"),
    );
    await assertFails(batch.commit());
  });

  await runCase("saved orders: swapping an id to sneak in a 6th item is rejected", async () => {
    const ids = [
      "savedord00000061",
      "savedord00000062",
      "savedord00000063",
      "savedord00000064",
      "savedord00000065",
    ];
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(savedIndexRef(context), {
        schemaVersion: 1,
        ownerUid: OWNER_UID,
        itemIds: ids,
        updatedAt: Timestamp.now(),
      });
      for (const id of ids) {
        await setDoc(savedItemRef(context, id), {
          ...validSavedItem(OWNER_UID, id),
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        });
      }
    });
    // Drop 61 from the index without deleting it, add 66: still 6 items.
    await assertFails(
      commitSavedOrder(signedIn(OWNER_UID), "savedord00000066", [
        "savedord00000066",
        ...ids.slice(1),
      ]),
    );
  });

  await runCase("saved orders: re-save updates fields wholesale with the next revision", async () => {
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(savedIndexRef(context), {
        schemaVersion: 1,
        ownerUid: OWNER_UID,
        itemIds: ["savedord00000071"],
        updatedAt: Timestamp.now(),
      });
      await setDoc(savedItemRef(context, "savedord00000071"), {
        ...validSavedItem(OWNER_UID, "savedord00000071"),
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
    });
    const owner = signedIn(OWNER_UID);
    const { createdAt: _createdAt, ...rest } = validSavedItem(
      OWNER_UID,
      "savedord00000071",
    );
    const update = { ...rest, name: "Renamed", revision: 2 };
    const batch = writeBatch(owner.firestore());
    batch.set(savedIndexRef(owner), {
      schemaVersion: 1,
      ownerUid: OWNER_UID,
      itemIds: ["savedord00000071"],
      updatedAt: serverTimestamp(),
    });
    batch.set(savedItemRef(owner, "savedord00000071"), update, {
      mergeFields: Object.keys(update),
    });
    await assertSucceeds(batch.commit());
    // A stale revision is rejected.
    const stale = writeBatch(owner.firestore());
    stale.set(savedIndexRef(owner), {
      schemaVersion: 1,
      ownerUid: OWNER_UID,
      itemIds: ["savedord00000071"],
      updatedAt: serverTimestamp(),
    });
    stale.set(savedItemRef(owner, "savedord00000071"), update, {
      mergeFields: Object.keys(update),
    });
    await assertFails(stale.commit());
  });

  const validPublicGroupRecord = (
    groupId = PUBLIC_GROUP_ID,
    overrides: Record<string, unknown> = {},
  ) => ({
    batchId: groupId,
    ownerUid: OWNER_UID,
    organizerId: OWNER_UID,
    organizer: "Public Batch Owner",
    batchName: "Public Heritage Group",
    occasion: "Festival",
    description: "Open community order.",
    country: "Netherlands",
    city: "Eindhoven",
    preferredDeliveryMonth: "November 2026",
    expectedParticipants: 10,
    maxParticipants: 25,
    visibility: "PUBLIC",
    currentMembers: 1,
    closingDate: "2026-10-30",
    deliveryWindow: "November 2026",
    status: "OPEN",
    ...overrides,
  });

  await runCase("M3: PUBLIC customGroups create enforces shape, bounds, and currentMembers == 1", async () => {
    const owner = signedIn(OWNER_UID);
    await assertSucceeds(
      setDoc(customGroupReference(owner, PUBLIC_GROUP_ID), validPublicGroupRecord()),
    );
    await assertFails(
      setDoc(
        customGroupReference(owner, "pub_bad_members"),
        validPublicGroupRecord("pub_bad_members", { currentMembers: 2 }),
      ),
    );
    await assertFails(
      setDoc(
        customGroupReference(owner, "pub_bad_cap"),
        validPublicGroupRecord("pub_bad_cap", { maxParticipants: 1001 }),
      ),
    );
    await assertFails(
      setDoc(
        customGroupReference(owner, "pub_bad_expected"),
        validPublicGroupRecord("pub_bad_expected", { expectedParticipants: 30, maxParticipants: 25 }),
      ),
    );
    await assertFails(
      setDoc(
        customGroupReference(owner, "pub_extra_key"),
        validPublicGroupRecord("pub_extra_key", { injectedAdminFlag: true }),
      ),
    );
    await assertFails(
      setDoc(
        customGroupReference(owner, "pub_bad_status"),
        validPublicGroupRecord("pub_bad_status", { status: "HACKED" }),
      ),
    );
    await assertFails(
      setDoc(
        customGroupReference(signedIn(OTHER_UID), "pub_wrong_owner"),
        validPublicGroupRecord("pub_wrong_owner", { ownerUid: OWNER_UID }),
      ),
    );
  });

  await runCase("M3: PUBLIC customGroups non-owner currentMembers update requires exact +1 within capacity", async () => {
    await seedPrivateGroup(
      PUBLIC_GROUP_ID,
      validPublicGroupRecord(PUBLIC_GROUP_ID, {
        expectedParticipants: 2,
        currentMembers: 2,
        maxParticipants: 3,
      }),
    );
    const joiner = signedIn(OTHER_UID);
    // Exact +1 within maxParticipants succeeds.
    await assertSucceeds(
      setDoc(
        customGroupReference(joiner, PUBLIC_GROUP_ID),
        { currentMembers: 3 },
        { merge: true },
      ),
    );
    // Overflow past maxParticipants is denied.
    await assertFails(
      setDoc(
        customGroupReference(joiner, PUBLIC_GROUP_ID),
        { currentMembers: 4 },
        { merge: true },
      ),
    );
    // Decrement, jump by +2, non-int, or altering another field are denied.
    await assertFails(
      setDoc(
        customGroupReference(joiner, PUBLIC_GROUP_ID),
        { currentMembers: 2 },
        { merge: true },
      ),
    );
    await assertFails(
      setDoc(
        customGroupReference(joiner, PUBLIC_GROUP_ID),
        { currentMembers: 0 },
        { merge: true },
      ),
    );
    await assertFails(
      setDoc(
        customGroupReference(joiner, PUBLIC_GROUP_ID),
        { currentMembers: "3" },
        { merge: true },
      ),
    );
    await assertFails(
      setDoc(
        customGroupReference(joiner, PUBLIC_GROUP_ID),
        { currentMembers: 3, batchName: "Hijacked" },
        { merge: true },
      ),
    );
    // Anonymous and unauthenticated users cannot increment.
    await assertFails(
      setDoc(
        customGroupReference(anonymous(), PUBLIC_GROUP_ID),
        { currentMembers: 3 },
        { merge: true },
      ),
    );
    // Owner valid shape update succeeds; invalid shape or changing ownerUid fails.
    const owner = signedIn(OWNER_UID);
    await assertSucceeds(
      setDoc(
        customGroupReference(owner, PUBLIC_GROUP_ID),
        { batchName: "Renamed Public Group" },
        { merge: true },
      ),
    );
    await assertFails(
      setDoc(
        customGroupReference(owner, PUBLIC_GROUP_ID),
        { ownerUid: OTHER_UID },
        { merge: true },
      ),
    );
    await assertFails(
      setDoc(
        customGroupReference(owner, PUBLIC_GROUP_ID),
        { unexpectedKey: true },
        { merge: true },
      ),
    );
  });

  await runCase("L4: customers self-update allows profile/measurements and denies orderStatus, method, and privilege fields", async () => {
    const customerId = "owner@example.test";
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "customers", customerId), {
        ownerUid: OWNER_UID,
        canonicalEmail: customerId,
        email: customerId,
        name: "Owner Customer",
        phone: "+31600000000",
        role: "Customer",
        orderStatus: "Fresh Passport Activation",
        method: "gmail",
      });
    });
    const ownerRef = doc(signedIn(OWNER_UID).firestore(), "customers", customerId);
    const otherRef = doc(signedIn(OTHER_UID).firestore(), "customers", customerId);
    const adminRef = doc(admin().firestore(), "customers", customerId);

    // Owner can update allowed profile and measurement fields.
    await assertSucceeds(
      setDoc(
        ownerRef,
        {
          name: "Updated Owner",
          phone: "+31611111111",
          location: "Eindhoven",
          biometricConsent: true,
        },
        { merge: true },
      ),
    );
    // Owner cannot alter workflow or privilege fields.
    await assertFails(setDoc(ownerRef, { orderStatus: "Shipped" }, { merge: true }));
    await assertFails(setDoc(ownerRef, { method: "email-code" }, { merge: true }));
    await assertFails(setDoc(ownerRef, { role: "Super Administrator" }, { merge: true }));
    await assertFails(setDoc(ownerRef, { passcodeHash: "scrypt$fake$hash" }, { merge: true }));
    await assertFails(setDoc(ownerRef, { ownerUid: OTHER_UID }, { merge: true }));
    await assertFails(setDoc(ownerRef, { email: "spoof@example.test" }, { merge: true }));
    // Another signed-in customer cannot update this document.
    await assertFails(setDoc(otherRef, { name: "Attacker" }, { merge: true }));
    // Admin retains workflow update authority.
    await assertSucceeds(
      setDoc(adminRef, { orderStatus: "In Production", method: "gmail" }, { merge: true }),
    );
  });

  await runCase("representative unrelated collection rules are unchanged", async () => {
    const publicFabric = doc(
      testEnvironment.unauthenticatedContext().firestore(),
      "fabrics",
      "public-fabric",
    );
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "fabrics", "public-fabric"), {
        name: "Public fabric",
      });
    });
    await assertSucceeds(getDoc(publicFabric));
    await assertFails(setDoc(publicFabric, { name: "Tampered fabric" }));
  });

  assert.equal(passed, 63);
  console.log(`Firestore emulator security matrix passed (${passed}/63).`);
} finally {
  await testEnvironment.cleanup();
}
