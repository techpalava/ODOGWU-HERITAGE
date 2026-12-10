import assert from "node:assert/strict";
import { createStyleBaseGarmentSpec } from "./src/config/StyleFabricCapacityConfig";
import type { StyleCategory } from "./src/types";
import {
  prepareAuthoritativeDesignStyleRecord,
  projectPublishedDesignStyleRecord,
  type AuthoritativeDesignStyleRecordV1,
} from "./src/utils/designStyleAuthority";
import {
  DesignStylePublicationError,
  describeDesignStyleSaveFailure,
  isSupersededDesignStyleImageUnreferenced,
  publishDesignStyleWithDependencies,
  rejectDesignStyleHardDelete,
  type DesignStylePublicationDependencies,
} from "./src/utils/designStylePublication";

const style = (overrides: Partial<StyleCategory> = {}): StyleCategory => ({
  id: "published-style-1",
  name: "Published Style",
  description: "Atomic publication test style.",
  gender: "unisex",
  options: [],
  image: "https://firebasestorage.googleapis.com/old.webp",
  fabricCapacityComposition: [createStyleBaseGarmentSpec("shirt")],
  customDetailConfig: {
    representedGenders: ["male", "female"],
    featuresMaleAndFemale: true,
    supportedGarmentGroups: ["shirt"],
    requiredSelectionGroups: ["shirt_construction"],
    enabled: true,
  },
  styleApplicability: { mode: "exact_only" },
  ...overrides,
});

const firstRecord = prepareAuthoritativeDesignStyleRecord({
  style: style(),
  lifecycle: "published",
  displayOrder: 1,
  referenceComposition: { status: "known", garmentTypes: ["shirt"] },
  currentRecord: null,
});

const createHarness = ({
  initial = firstRecord,
  failCommit = false,
  safeToDelete = true,
}: {
  initial?: AuthoritativeDesignStyleRecordV1 | null;
  failCommit?: boolean;
  safeToDelete?: boolean;
} = {}) => {
  let stored = initial;
  const events: string[] = [];
  const deleted: string[] = [];
  let publicProjection = stored
    ? projectPublishedDesignStyleRecord(stored)
    : null;
  const dependencies: DesignStylePublicationDependencies = {
    readCurrent: async () => {
      events.push("read");
      return stored
        ? {
            record: stored,
            legacyMigrationAllowed: false,
            currentImage: stored.presentation.image,
          }
        : null;
    },
    uploadReplacementImage: async () => {
      events.push("upload-new");
      return "https://firebasestorage.googleapis.com/new.webp";
    },
    commitAuthoritativeRecord: async ({
      record,
      expectedPublicRevision,
    }) => {
      events.push("commit");
      assert.equal(stored?.publicRevision || 0, expectedPublicRevision);
      if (failCommit) throw new Error("simulated Firestore failure");
      stored = record;
      publicProjection = projectPublishedDesignStyleRecord(record);
    },
    canDeleteSupersededImage: async () => {
      events.push("reference-check");
      return safeToDelete;
    },
    deleteImage: async (url) => {
      events.push(url.endsWith("old.webp") ? "delete-old" : "delete-new");
      deleted.push(url);
    },
  };
  return {
    dependencies,
    events,
    deleted,
    getStored: () => stored,
    getPublicProjection: () => publicProjection,
  };
};

const success = createHarness();
const replacement = await publishDesignStyleWithDependencies(
  {
    style: style({ image: "data:image/png;base64,AAAA" }),
    lifecycle: "published",
    displayOrder: 1,
    referenceComposition: { status: "known", garmentTypes: ["shirt"] },
    expectedPublicRevision: firstRecord.publicRevision,
  },
  success.dependencies,
);
assert.deepEqual(success.events, [
  "read",
  "upload-new",
  "commit",
  "reference-check",
  "delete-old",
]);
assert.equal(replacement.presentation.image.endsWith("new.webp"), true);
assert.equal(success.getStored(), replacement);
assert.equal(success.deleted.includes(firstRecord.presentation.image), true);
assert.equal(success.getPublicProjection()?.name, "Published Style");

const retained = createHarness({ safeToDelete: false });
await publishDesignStyleWithDependencies(
  {
    style: style({ image: "data:image/png;base64,BBBB" }),
    lifecycle: "published",
    displayOrder: 1,
    referenceComposition: { status: "known", garmentTypes: ["shirt"] },
    expectedPublicRevision: firstRecord.publicRevision,
  },
  retained.dependencies,
);
assert.equal(retained.deleted.includes(firstRecord.presentation.image), false);

const failed = createHarness({ failCommit: true });
await assert.rejects(
  publishDesignStyleWithDependencies(
    {
      style: style({ image: "data:image/png;base64,CCCC" }),
      lifecycle: "published",
      displayOrder: 1,
      referenceComposition: { status: "known", garmentTypes: ["shirt"] },
      expectedPublicRevision: firstRecord.publicRevision,
    },
    failed.dependencies,
  ),
  (error: unknown) =>
    error instanceof DesignStylePublicationError &&
    error.code === "AUTHORITATIVE_COMMIT_FAILED",
);
assert.deepEqual(failed.events, ["read", "upload-new", "commit", "delete-new"]);
assert.equal(failed.getStored(), firstRecord);
assert.equal(failed.getPublicProjection()?.name, "Published Style");
assert.equal(failed.deleted.includes(firstRecord.presentation.image), false);
assert.equal(
  failed.deleted.includes("https://firebasestorage.googleapis.com/new.webp"),
  true,
);

const stale = createHarness();
await assert.rejects(
  publishDesignStyleWithDependencies(
    {
      style: style({ name: "Stale Admin Edit" }),
      lifecycle: "published",
      displayOrder: 1,
      referenceComposition: { status: "known", garmentTypes: ["shirt"] },
      expectedPublicRevision: 0,
    },
    stale.dependencies,
  ),
  (error: unknown) =>
    error instanceof DesignStylePublicationError &&
    error.code === "STALE_PUBLIC_REVISION",
);
assert.deepEqual(stale.events, ["read"]);
assert.equal(stale.getStored(), firstRecord);

const lifecycle = createHarness();
const disabled = await publishDesignStyleWithDependencies(
  {
    style: style(),
    lifecycle: "disabled",
    displayOrder: 1,
    referenceComposition: { status: "known", garmentTypes: ["shirt"] },
    expectedPublicRevision: firstRecord.publicRevision,
  },
  lifecycle.dependencies,
);
assert.equal(disabled.lifecycle, "disabled");
assert.equal(lifecycle.getPublicProjection(), null);

assert.throws(rejectDesignStyleHardDelete, /HARD_DELETE_PROHIBITED/);

assert.equal(
  isSupersededDesignStyleImageUnreferenced({
    styleId: firstRecord.id,
    hasLegacyOrderReference: false,
    hasOrderDesignSourceReference: false,
    styleReferenceIds: [],
  }),
  true,
);
assert.equal(
  isSupersededDesignStyleImageUnreferenced({
    styleId: firstRecord.id,
    hasLegacyOrderReference: false,
    hasOrderDesignSourceReference: false,
    styleReferenceIds: ["duplicated-style-2"],
  }),
  false,
);
assert.equal(
  isSupersededDesignStyleImageUnreferenced({
    styleId: firstRecord.id,
    hasLegacyOrderReference: true,
    hasOrderDesignSourceReference: false,
    styleReferenceIds: [],
  }),
  false,
);

// Admin-facing failure reasons: a rules rejection, a validation error and an
// upload failure must not collapse into one indistinguishable toast.
const GENERIC_SAVE_FAILURE =
  "Failed to save the style configuration. No publication change was applied.";
const permissionDenied = Object.assign(
  new Error("7 PERMISSION_DENIED: Missing or insufficient permissions."),
  { code: "permission-denied" },
);
assert.equal(
  describeDesignStyleSaveFailure(
    new DesignStylePublicationError(
      "AUTHORITATIVE_COMMIT_FAILED",
      "The Design Style publication did not commit.",
      { cause: permissionDenied },
    ),
  ),
  `${GENERIC_SAVE_FAILURE} Reason: Firestore denied the write (permission-denied). The deployed Firestore rules may be older than this release.`,
);
assert.equal(
  describeDesignStyleSaveFailure(
    new DesignStylePublicationError(
      "STALE_PUBLIC_REVISION",
      "stale",
    ),
  ),
  "This style changed in another Admin session. Reopen it before saving.",
);
assert.equal(
  describeDesignStyleSaveFailure(new Error("INVALID_STYLE_ADAPTABILITY")),
  `${GENERIC_SAVE_FAILURE} Reason: INVALID_STYLE_ADAPTABILITY`,
);
assert.equal(
  describeDesignStyleSaveFailure(
    new DesignStylePublicationError(
      "IMAGE_UPLOAD_FAILED",
      "The replacement image could not be uploaded.",
      { cause: Object.assign(new Error("quota"), { code: "storage/quota-exceeded" }) },
    ),
  ),
  `${GENERIC_SAVE_FAILURE} Reason: storage/quota-exceeded: quota`,
);
assert.equal(
  describeDesignStyleSaveFailure(
    new DesignStylePublicationError("CURRENT_RECORD_INVALID", "bad"),
  ),
  `${GENERIC_SAVE_FAILURE} Reason: CURRENT_RECORD_INVALID`,
);
assert.equal(describeDesignStyleSaveFailure(undefined), GENERIC_SAVE_FAILURE);
assert.ok(
  describeDesignStyleSaveFailure(new Error("x".repeat(500))).length <
    GENERIC_SAVE_FAILURE.length + 200,
);
console.log(
  "PASS: optimistic Design Style publication, image ordering, rollback, synchronization, lifecycle, and hard-delete policy",
);
