import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createStyleBaseGarmentSpec,
  FABRIC_GARMENT_CAPACITY_UNITS,
  STYLE_BASE_GARMENT_TYPES,
} from "./src/config/StyleFabricCapacityConfig";
import {
  SUIT_GARMENT_TYPES,
  SUIT_STEP1_BUNDLES,
  getSuitBundleFabricUnits,
  isSuitGarmentType,
} from "./src/utils/suitCategoryConfig";
import {
  CANONICAL_PHYSICAL_GARMENT_TYPES,
  CUSTOMER_SELECTABLE_GARMENT_TYPES,
  STEP_1_GARMENT_DISPLAY_LABELS,
  STEP_1_SELECTABLE_GARMENT_TYPES,
  getCustomerSelectableGarmentTypes,
  isCustomerSelectableGarmentType,
} from "./src/utils/garmentConstructionPricing";
import {
  FABRIC_APPEND_GARMENT_CHOICES,
  FabricCapacityEngine,
  getFabricGarmentLabel,
} from "./src/engine/FabricCapacityEngine";
import { CUSTOM_DETAIL_PHYSICAL_COMPONENTS_BY_GARMENT } from "./src/config/CustomDetailPhysicalComponentConfig";
import {
  parseAuthoritativeDesignStyleRecord,
  prepareAuthoritativeDesignStyleRecord,
  projectDesignStyleRecordForAdmin,
  type AuthoritativeDesignStyleRecordV1,
} from "./src/utils/designStyleAuthority";
import {
  EXPECTED_MEASUREMENT_SOURCE_MARKER_COUNTS,
  MEASUREMENT_PROFILELESS_GARMENT_TYPES,
  MEASUREMENT_PROFILES,
  PROFILELESS_GARMENT_MEASUREMENT_METHODS,
} from "./src/config/MeasurementBlueprintConfig";
import {
  isCriticalRiskSupportedForOccurrence,
  isMeasurementProfilelessGarmentType,
  planMeasurementRequirements,
  resolveMeasurementProfile,
} from "./src/utils/measurementBlueprint";
import type {
  FabricAllocation,
  FabricGarmentAssignment,
  FabricGarmentType,
  GarmentTypeStepSelection,
  SelectedMeasurementMethod,
  StyleCategory,
} from "./src/types";

const SUIT_PIECES = ["suit_jacket", "waistcoat"] as const;

const assignment = (
  garmentKey: string,
  garmentType: FabricGarmentType,
): FabricGarmentAssignment => ({
  garmentKey,
  code: `TEST_${garmentType.toUpperCase()}`,
  garmentType,
  fabricUnits: FABRIC_GARMENT_CAPACITY_UNITS[garmentType],
});

const allocation = (
  allocationId: string,
  garmentAssignments: FabricGarmentAssignment[],
): FabricAllocation => ({
  allocationId,
  fabricCode: "TEST_FABRIC",
  garmentAssignments,
});

// ---------------------------------------------------------------------------
// 1. Capacity units, base garment types, suit types and Step 1 bundles
// ---------------------------------------------------------------------------
assert.equal(FABRIC_GARMENT_CAPACITY_UNITS.suit_jacket, 2);
assert.equal(FABRIC_GARMENT_CAPACITY_UNITS.waistcoat, 1);
assert.equal(FABRIC_GARMENT_CAPACITY_UNITS.trouser, 1);
for (const piece of SUIT_PIECES) {
  assert.equal(
    STYLE_BASE_GARMENT_TYPES.includes(piece),
    true,
    `${piece} must be a canonical style base garment type`,
  );
  assert.equal(
    (CANONICAL_PHYSICAL_GARMENT_TYPES as readonly string[]).includes(piece),
    true,
    `${piece} must be a canonical physical garment type`,
  );
}
assert.deepEqual([...SUIT_GARMENT_TYPES], ["suit_jacket", "waistcoat", "crop_blazer"]);
assert.equal(isSuitGarmentType("suit_jacket"), true);
assert.equal(isSuitGarmentType("waistcoat"), true);
assert.equal(isSuitGarmentType("crop_blazer"), true);
for (const other of ["shirt", "trouser", "skirt", "agbada", "other"] as const) {
  assert.equal(isSuitGarmentType(other), false, `${other} is not a suit piece`);
}

const bundleUnits = Object.fromEntries(
  SUIT_STEP1_BUNDLES.map((bundle) => [bundle.id, getSuitBundleFabricUnits(bundle.id)]),
);
assert.deepEqual(bundleUnits, {
  suit_jacket_standalone: 2,
  suit_two_piece: 3,
  suit_three_piece: 4,
  suit_womens_skirt_set: 3,
});
assert.deepEqual(
  SUIT_STEP1_BUNDLES.map((bundle) => bundle.fabricUnits),
  [2, 3, 4, 3],
);
assert.equal(getSuitBundleFabricUnits("does_not_exist"), undefined);
// Bundle units must equal the sum of the canonical per-piece capacity units.
for (const bundle of SUIT_STEP1_BUNDLES) {
  const summed = bundle.pieces.reduce(
    (total, piece) => total + FABRIC_GARMENT_CAPACITY_UNITS[piece],
    0,
  );
  assert.equal(bundle.fabricUnits, summed, `${bundle.id} units must equal piece units`);
}

// Physical component identity: exactly one canonical parent component each,
// matching shirt / trouser / skirt.
for (const piece of SUIT_PIECES) {
  assert.deepEqual(CUSTOM_DETAIL_PHYSICAL_COMPONENTS_BY_GARMENT[piece], [
    {
      componentId: piece,
      garmentType: piece,
      garmentGroups: [piece],
      order: 10,
      keyStrategy: "parent",
    },
  ]);
}
for (const reference of ["shirt", "trouser", "skirt"] as const) {
  assert.equal(CUSTOM_DETAIL_PHYSICAL_COMPONENTS_BY_GARMENT[reference].length, 1);
  assert.equal(CUSTOM_DETAIL_PHYSICAL_COMPONENTS_BY_GARMENT[reference][0].order, 10);
  assert.equal(CUSTOM_DETAIL_PHYSICAL_COMPONENTS_BY_GARMENT[reference][0].keyStrategy, "parent");
}

// ---------------------------------------------------------------------------
// 2. FabricCapacityEngine allocation math
// ---------------------------------------------------------------------------
const jacketOnly = FabricCapacityEngine.resolveFabricAllocation(
  allocation("alloc-jacket", [assignment("base:suit_jacket", "suit_jacket")]),
);
assert.equal(jacketOnly.status, "resolved");
if (jacketOnly.status === "resolved") {
  assert.equal(jacketOnly.totalUnits, 2);
  assert.equal(jacketOnly.totalUnits, FabricCapacityEngine.MAX_UNITS_PER_ALLOCATION);
}

const jacketPlusTrouser = FabricCapacityEngine.resolveFabricAllocation(
  allocation("alloc-two-piece-single", [
    assignment("base:suit_jacket", "suit_jacket"),
    assignment("base:trouser", "trouser"),
  ]),
);
assert.equal(jacketPlusTrouser.status, "capacity_exceeded");
if (jacketPlusTrouser.status === "capacity_exceeded") {
  assert.equal(jacketPlusTrouser.usedUnitsBeforeAttempt, 2);
  assert.equal(jacketPlusTrouser.attemptedUnits, 1);
  assert.equal(jacketPlusTrouser.maxUnits, 2);
  assert.equal(jacketPlusTrouser.attemptedGarment.garmentType, "trouser");
}

const waistcoatPlusTrouser = FabricCapacityEngine.resolveFabricAllocation(
  allocation("alloc-waistcoat-trouser", [
    assignment("base:waistcoat", "waistcoat"),
    assignment("base:trouser", "trouser"),
  ]),
);
assert.equal(waistcoatPlusTrouser.status, "resolved");
if (waistcoatPlusTrouser.status === "resolved") {
  assert.equal(waistcoatPlusTrouser.totalUnits, 2);
}

// A 3-Piece Suit (jacket + waistcoat + trouser = 4 units) cannot share one
// fabric, and fits in exactly two allocations.
const threePieceSingle = FabricCapacityEngine.resolveFabricAllocation(
  allocation("alloc-three-piece-single", [
    assignment("base:suit_jacket", "suit_jacket"),
    assignment("base:waistcoat", "waistcoat"),
    assignment("base:trouser", "trouser"),
  ]),
);
assert.equal(threePieceSingle.status, "capacity_exceeded");
const threePieceSplit = [
  allocation("alloc-3p-1", [assignment("base:suit_jacket", "suit_jacket")]),
  allocation("alloc-3p-2", [
    assignment("base:waistcoat", "waistcoat"),
    assignment("base:trouser", "trouser"),
  ]),
].map((candidate) => FabricCapacityEngine.resolveFabricAllocation(candidate));
assert.equal(threePieceSplit.length, 2);
for (const resolution of threePieceSplit) {
  assert.equal(resolution.status, "resolved");
  if (resolution.status === "resolved") assert.equal(resolution.totalUnits, 2);
}
assert.equal(
  Math.ceil(
    getSuitBundleFabricUnits("suit_three_piece")! /
      FabricCapacityEngine.MAX_UNITS_PER_ALLOCATION,
  ),
  2,
);

// ---------------------------------------------------------------------------
// 3. Fail-closed pricing and the Phase 1/Phase 3 customer gate
// ---------------------------------------------------------------------------
// In Phase 3, suit_jacket and waistcoat are customer selectable.
for (const piece of SUIT_PIECES) {
  assert.equal(
    (CUSTOMER_SELECTABLE_GARMENT_TYPES as readonly string[]).includes(piece),
    true,
    `${piece} must be customer selectable in Phase 3`,
  );
  assert.equal(
    (STEP_1_SELECTABLE_GARMENT_TYPES as readonly string[]).includes(piece),
    true,
    `${piece} must appear in Step 1 selectable types`,
  );
  assert.equal(
    (getCustomerSelectableGarmentTypes([...SUIT_PIECES, "shirt"]) as readonly string[]).includes(piece),
    true,
  );
  assert.equal(isCustomerSelectableGarmentType(piece), true);
  assert.equal(
    FABRIC_APPEND_GARMENT_CHOICES.some((choice) => (choice.id as string) === piece),
    true,
    `${piece} must be an appendable fabric garment choice`,
  );
}
// In Phase 3, suit_jacket and waistcoat are customer selectable (only agbada remains excluded).
assert.deepEqual(
  [...CUSTOMER_SELECTABLE_GARMENT_TYPES],
  STYLE_BASE_GARMENT_TYPES.filter(
    (type) => type !== "other" && type !== "agbada",
  ),
);

// ---------------------------------------------------------------------------
// 4. Design Style authority + firestore.rules lockstep
// ---------------------------------------------------------------------------
const suitStyle = (piece: (typeof SUIT_PIECES)[number]): StyleCategory => ({
  id: `authority-${piece}`,
  name: `Authority ${piece}`,
  description: "Phase 1 suit scaffolding style.",
  gender: "unisex",
  options: ["Standard"],
  image: "https://example.test/suit.webp",
  outfitType: "Suit",
  garmentComposition: "Single Piece",
  fabricCategory: "Any",
  fabricCapacityComposition: [createStyleBaseGarmentSpec(piece)],
  customDetailConfig: {
    representedGenders: ["male", "female"],
    featuresMaleAndFemale: true,
    supportedGarmentGroups: [piece],
    requiredSelectionGroups: [],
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
  styleApplicability: { mode: "exact_only" },
});

for (const piece of SUIT_PIECES) {
  const record = prepareAuthoritativeDesignStyleRecord({
    style: suitStyle(piece),
    lifecycle: "published",
    displayOrder: 1,
    referenceComposition: { status: "known", garmentTypes: [piece] },
    currentRecord: null,
  });
  assert.deepEqual(record.referenceComposition, { status: "known", garmentTypes: [piece] });
  const parsed = parseAuthoritativeDesignStyleRecord(record.id, record);
  assert.equal(parsed.status, "valid", `${piece} authoritative record must parse valid`);
  // JSON (Firestore-shaped) round-trip stays valid and identical.
  const serialised = JSON.parse(JSON.stringify(record)) as unknown;
  assert.deepEqual(serialised, record);
  assert.equal(parseAuthoritativeDesignStyleRecord(record.id, serialised).status, "valid");
  // Admin projection -> re-prepare is zero-drift.
  const projection = projectDesignStyleRecordForAdmin(record);
  const reprepared: AuthoritativeDesignStyleRecordV1 = prepareAuthoritativeDesignStyleRecord({
    style: projection,
    lifecycle: projection.designStyleAuthority.lifecycle,
    displayOrder: projection.designStyleAuthority.displayOrder,
    referenceComposition: projection.designStyleAuthority.referenceComposition,
    currentRecord: record,
  });
  assert.deepEqual(reprepared.eligibility, record.eligibility);
  assert.deepEqual(reprepared.referenceComposition, record.referenceComposition);
  assert.equal(parseAuthoritativeDesignStyleRecord(reprepared.id, reprepared).status, "valid");
}

const firestoreRulesSource = readFileSync(
  new URL("./firestore.rules", import.meta.url),
  "utf8",
);
const garmentTypeAllowLists = Array.from(
  firestoreRulesSource.matchAll(/garmentTypes\.hasOnly\(\[([^\]]+)\]\)/g),
  (match) => Array.from(match[1].matchAll(/"([^"]+)"/g), (item) => item[1]),
);
assert.equal(garmentTypeAllowLists.length, 3);
for (const allowList of garmentTypeAllowLists) {
  assert.equal(allowList.includes("suit_jacket"), true);
  assert.equal(allowList.includes("waistcoat"), true);
  assert.deepEqual(
    [...allowList].sort(),
    STYLE_BASE_GARMENT_TYPES.filter((type) => type !== "other").sort(),
  );
}

// ---------------------------------------------------------------------------
// 5. Measurement policy: no profile, no height derivation, Profiles A-M intact
// ---------------------------------------------------------------------------
assert.deepEqual(
  MEASUREMENT_PROFILES.map((profile) => [profile.id, profile.garmentType, profile.sourceHeaderRow]),
  [
    ["A", "shirt", 13],
    ["B", "shirt", 31],
    ["C", "shirt", 50],
    ["D", "shirt", 69],
    ["E", "dress", 89],
    ["F", "dress", 114],
    ["G", "dress", 139],
    ["H", "dress", 164],
    ["I", "trouser", 189],
    ["J", "standard_shorts", 208],
    ["K", "bum_shorts", 223],
    ["L", "skirt", 238],
    ["M", "skirt", 253],
  ],
);
assert.deepEqual(EXPECTED_MEASUREMENT_SOURCE_MARKER_COUNTS, {
  A: { low_risk: 14, medium_risk: 8, high_risk: 3 },
  B: { low_risk: 15, medium_risk: 8, high_risk: 3 },
  C: { low_risk: 15, medium_risk: 9, high_risk: 4 },
  D: { low_risk: 16, medium_risk: 9, high_risk: 4 },
  E: { low_risk: 20, medium_risk: 8, high_risk: 3 },
  F: { low_risk: 20, medium_risk: 8, high_risk: 3 },
  G: { low_risk: 20, medium_risk: 8, high_risk: 3 },
  H: { low_risk: 20, medium_risk: 8, high_risk: 3 },
  I: { low_risk: 15, medium_risk: 10, high_risk: 4 },
  J: { low_risk: 11, medium_risk: 9, high_risk: 4 },
  K: { low_risk: 11, medium_risk: 9, high_risk: 4 },
  L: { low_risk: 11, medium_risk: 9, high_risk: 4 },
  M: { low_risk: 10, medium_risk: 8, high_risk: 3 },
});
for (const piece of SUIT_PIECES) {
  assert.equal(
    MEASUREMENT_PROFILES.some((profile) => profile.garmentType === piece),
    false,
    `${piece} must not own a workbook measurement profile A–M (no invented factors)`,
  );
  assert.equal(isMeasurementProfilelessGarmentType(piece), false);
  assert.equal(
    (MEASUREMENT_PROFILELESS_GARMENT_TYPES as readonly string[]).includes(piece),
    false,
  );
}
assert.deepEqual(MEASUREMENT_PROFILELESS_GARMENT_TYPES, ["agbada", "other"]);
for (const profileless of ["agbada", "other"] as const) {
  assert.equal(isMeasurementProfilelessGarmentType(profileless), true);
}
assert.equal(isMeasurementProfilelessGarmentType("shirt"), false);
assert.deepEqual([...PROFILELESS_GARMENT_MEASUREMENT_METHODS], ["onsite_physical"]);

for (const profileless of ["agbada", "other"] as const) {
  const garment = { garmentKey: `base:${profileless}`, garmentType: profileless } as const;
  const selection: GarmentTypeStepSelection = {
    garmentTypes: profileless === "agbada" ? ["agbada"] : [],
    demographic: "male",
    constructionByGarment: {},
  };
  const resolution = resolveMeasurementProfile({ garment, garmentTypeSelection: selection });
  assert.equal(resolution.status, "unmapped");
  if (resolution.status === "unmapped") {
    assert.equal(resolution.code, "measurement_profile_unmapped");
  }
}

{
  const garment = { garmentKey: "base:agbada", garmentType: "agbada" } as const;
  const selection: GarmentTypeStepSelection = {
    garmentTypes: ["agbada"],
    demographic: "male",
    constructionByGarment: {},
  };
  const plan = (route: SelectedMeasurementMethod) =>
    planMeasurementRequirements({
      route,
      garmentTypeSelection: selection,
      physicalGarments: [garment],
    });

  const critical = plan("critical_risk");
  assert.equal(critical.criticalRiskSupported, false);
  assert.deepEqual(critical.criticalRiskBlockingGarmentKeys, [garment.garmentKey]);
  assert.equal(critical.canCalculate, false);
  assert.deepEqual(critical.requirements, []);

  for (const route of ["low_risk", "medium_risk", "high_risk", "sample_cloth"] as const) {
    const planned = plan(route);
    assert.deepEqual(planned.profiles.map((p) => p.status), ["unmapped"]);
    assert.deepEqual(planned.requirements, []);
    assert.equal(
      planned.diagnostics.some(
        (d) => d.code === "measurement_profile_unmapped" && d.garmentKey === garment.garmentKey,
      ),
      true,
    );
  }

  for (const method of PROFILELESS_GARMENT_MEASUREMENT_METHODS) {
    const planned = plan(method);
    assert.deepEqual(planned.profiles, []);
    assert.deepEqual(planned.requirements, []);
    assert.deepEqual(planned.diagnostics, []);
  }
}

for (const piece of SUIT_PIECES) {
  const garment = { garmentKey: `base:${piece}`, garmentType: piece } as const;
  const selection: GarmentTypeStepSelection = {
    garmentTypes: [piece],
    demographic: "male",
    constructionByGarment: {},
  };
  const resolution = resolveMeasurementProfile({ garment, garmentTypeSelection: selection });
  assert.equal(resolution.status, "resolved");
  assert.equal(
    isCriticalRiskSupportedForOccurrence({ garment, garmentTypeSelection: selection }),
    false,
    `${piece} Critical Risk (Height Only) must be unsupported`,
  );
}

// ---------------------------------------------------------------------------
// 6. Friendly labels and copy invariants
// ---------------------------------------------------------------------------
assert.equal(STEP_1_GARMENT_DISPLAY_LABELS.suit_jacket, "Suit Jacket");
assert.equal(STEP_1_GARMENT_DISPLAY_LABELS.waistcoat, "Waistcoat");
assert.equal(getFabricGarmentLabel("suit_jacket"), "Suit Jacket");
assert.equal(getFabricGarmentLabel("waistcoat"), "Waistcoat");
const suitCopy = [
  STEP_1_GARMENT_DISPLAY_LABELS.suit_jacket,
  STEP_1_GARMENT_DISPLAY_LABELS.waistcoat,
  getFabricGarmentLabel("suit_jacket"),
  getFabricGarmentLabel("waistcoat"),
  ...SUIT_STEP1_BUNDLES.map((bundle) => bundle.label),
  readFileSync(new URL("./src/utils/suitCategoryConfig.ts", import.meta.url), "utf8"),
];
for (const text of suitCopy) {
  assert.doesNotMatch(text, /kaftan/i);
  assert.doesNotMatch(text, /knicker/i);
}
assert.deepEqual(
  SUIT_STEP1_BUNDLES.map((bundle) => bundle.label),
  ["Suit Jacket / Blazer", "2-Piece Suit", "3-Piece Suit", "Women's Skirt Suit"],
);

console.log("PASS: Suit category Phase 1 scaffolding (fail-closed, canonical, internal-only)");
