import assert from "node:assert/strict";
import {
  STEP_1_GARMENT_DISPLAY_LABELS,
  CUSTOMER_SELECTABLE_GARMENT_TYPES,
  STEP_1_SELECTABLE_GARMENT_TYPES,
} from "./src/utils/garmentConstructionPricing";
import { SEED_CUSTOM_DETAIL_CATALOG } from "./src/config/GarmentDetailsConfig";
import {
  resolveGarmentConstructionPricing,
  resolveGarmentConstructionPricingForOptionId,
} from "./src/utils/garmentConstructionPricing";
import { normalizeCustomDetailCatalog, inspectCustomDetailCatalog } from "./src/utils/catalogHelpers";
import { getConstructionSewingCost } from "./src/utils/designPricing";
import {
  reconcileGarmentScopedCustomDetails,
  resolveFutureCustomDetailPhysicalSubjects,
  validateGarmentScopedCustomDetailsCompletion,
} from "./src/utils/garmentScopedCustomDetailsDomain";
import {
  createEmptyGarmentScopedCustomDetailsState,
  setGarmentScopedCustomDetailSelection,
} from "./src/utils/garmentScopedCustomDetailsState";

const catalog = normalizeCustomDetailCatalog(SEED_CUSTOM_DETAIL_CATALOG);
const catalogInspection = inspectCustomDetailCatalog(SEED_CUSTOM_DETAIL_CATALOG);

// ---------------------------------------------------------------------------
// 1. Default & switched construction pricing
// ---------------------------------------------------------------------------

// suit_jacket defaults to single-breasted (11000 cents / €110)
const suitJacketDefault = resolveGarmentConstructionPricing("suit_jacket", catalog);
assert.equal(suitJacketDefault.status, "resolved");
if (suitJacketDefault.status === "resolved") {
  assert.equal(suitJacketDefault.totalPriceCents, 11000);
  assert.equal(suitJacketDefault.components[0].optionId, "suit_jacket_single_breasted");
}

// Double-breasted options are retained in seed for backwards compatibility but
// set inactive (`active: false`) for Ankara customer flows in Phase 3.
const seedSuitJacketDouble = SEED_CUSTOM_DETAIL_CATALOG.find(
  (option) => option.id === "suit_jacket_double_breasted",
);
assert.ok(seedSuitJacketDouble);
assert.equal(seedSuitJacketDouble.active, false);
assert.equal(seedSuitJacketDouble.priceCents, 12000);
const suitJacketDoubleInactive = resolveGarmentConstructionPricingForOptionId(
  "suit_jacket",
  "suit_jacket_double_breasted",
  catalog,
);
assert.equal(suitJacketDoubleInactive.status, "unresolved");

// If an Admin explicitly activates double-breasted, pricing still resolves to €120 (not added).
const adminActivatedDoubleCatalog = normalizeCustomDetailCatalog([
  { id: "suit_jacket_double_breasted", active: true, priceCents: 12000 },
  { id: "waistcoat_double_breasted", active: true, priceCents: 6000 },
]);
const suitJacketDouble = resolveGarmentConstructionPricingForOptionId(
  "suit_jacket",
  "suit_jacket_double_breasted",
  adminActivatedDoubleCatalog,
);
assert.equal(suitJacketDouble.status, "resolved");
if (suitJacketDouble.status === "resolved") {
  assert.equal(suitJacketDouble.totalPriceCents, 12000);
  assert.equal(suitJacketDouble.components.length, 1);
}

// waistcoat defaults to single-breasted (5500 cents / €55)
const waistcoatDefault = resolveGarmentConstructionPricing("waistcoat", catalog);
assert.equal(waistcoatDefault.status, "resolved");
if (waistcoatDefault.status === "resolved") {
  assert.equal(waistcoatDefault.totalPriceCents, 5500);
  assert.equal(waistcoatDefault.components[0].optionId, "waistcoat_single_breasted");
}

// Double-breasted waistcoat is inactive in default seed, resolves to €60 if Admin activates it
const seedWaistcoatDouble = SEED_CUSTOM_DETAIL_CATALOG.find(
  (option) => option.id === "waistcoat_double_breasted",
);
assert.ok(seedWaistcoatDouble);
assert.equal(seedWaistcoatDouble.active, false);
assert.equal(seedWaistcoatDouble.priceCents, 6000);
const waistcoatDoubleInactive = resolveGarmentConstructionPricingForOptionId(
  "waistcoat",
  "waistcoat_double_breasted",
  catalog,
);
assert.equal(waistcoatDoubleInactive.status, "unresolved");

const waistcoatDouble = resolveGarmentConstructionPricingForOptionId(
  "waistcoat",
  "waistcoat_double_breasted",
  adminActivatedDoubleCatalog,
);
assert.equal(waistcoatDouble.status, "resolved");
if (waistcoatDouble.status === "resolved") {
  assert.equal(waistcoatDouble.totalPriceCents, 6000);
  assert.equal(waistcoatDouble.components.length, 1);
}

// Resolved trouser / skirt defaults and suit bundle sums of pieces
const trouserDefault = resolveGarmentConstructionPricing("trouser", catalog);
assert.equal(trouserDefault.status, "resolved");
if (trouserDefault.status === "resolved") {
  assert.equal(trouserDefault.totalPriceCents, 7500);
}

const skirtDefault = resolveGarmentConstructionPricing("skirt", catalog);
assert.equal(skirtDefault.status, "resolved");
if (skirtDefault.status === "resolved") {
  assert.equal(skirtDefault.totalPriceCents, 7500);
}

if (
  suitJacketDefault.status === "resolved" &&
  trouserDefault.status === "resolved"
) {
  assert.equal(
    suitJacketDefault.totalPriceCents + trouserDefault.totalPriceCents,
    18500,
    "2-Piece = jacket default + trouser default",
  );
}

if (
  suitJacketDefault.status === "resolved" &&
  waistcoatDefault.status === "resolved" &&
  trouserDefault.status === "resolved"
) {
  assert.equal(
    suitJacketDefault.totalPriceCents +
      waistcoatDefault.totalPriceCents +
      trouserDefault.totalPriceCents,
    24000,
    "3-Piece = jacket default + waistcoat default + trouser default",
  );
}

if (
  suitJacketDefault.status === "resolved" &&
  skirtDefault.status === "resolved"
) {
  assert.equal(
    suitJacketDefault.totalPriceCents + skirtDefault.totalPriceCents,
    18500,
    "Skirt Suit = jacket default + skirt default",
  );
}

// ---------------------------------------------------------------------------
// 2. Internal COGS (getConstructionSewingCost)
// ---------------------------------------------------------------------------

assert.equal(getConstructionSewingCost({
  customDetails: { suit_jacket_construction: "suit_jacket_single_breasted" },
}), 12.5);

assert.equal(getConstructionSewingCost({
  customDetails: { suit_jacket_construction: "suit_jacket_double_breasted" },
}), 13.75);

assert.equal(getConstructionSewingCost({
  customDetails: { waistcoat_construction: "waistcoat_single_breasted" },
}), 5.63);

assert.equal(getConstructionSewingCost({
  customDetails: { waistcoat_construction: "waistcoat_double_breasted" },
}), 6.25);

// ---------------------------------------------------------------------------
// 3. Step 4 custom detail stage resolution
// Note: suit_jacket and waistcoat are not customer-selectable in Phase 2A.
// Pass garmentTypes directly to resolveFutureCustomDetailPhysicalSubjects.
// ---------------------------------------------------------------------------

// suit_jacket occurrence requires all 5 groups
const suitSubjectRes = resolveFutureCustomDetailPhysicalSubjects({
  garmentTypes: ["suit_jacket"],
  demographic: "unisex",
});
assert.deepEqual(suitSubjectRes.subjects.map((s) => s.garmentKey), ["base:suit_jacket"]);

const suitReconciliation = reconcileGarmentScopedCustomDetails({
  garmentTypeSelection: { garmentTypes: ["suit_jacket"], demographic: "unisex" },
  catalogInspection,
  existingState: createEmptyGarmentScopedCustomDetailsState(),
});

const suitApp = suitReconciliation.applicabilityByGarmentKey.get("base:suit_jacket");
assert.ok(suitApp, "suit_jacket applicability must exist");

const requireSuitGroups: readonly string[] = [
  "suit_jacket_construction",
  "suit_jacket_lapel",
  "suit_jacket_vents",
  "suit_jacket_pockets",
  "suit_jacket_lining",
];
for (const g of requireSuitGroups) {
  assert.ok(suitApp.groups.some((x) => x.selectionGroup === g), `missing ${g}`);
}

// waistcoat occurrence requires both groups
const waistSubjectRes = resolveFutureCustomDetailPhysicalSubjects({
  garmentTypes: ["waistcoat"],
  demographic: "unisex",
});
assert.deepEqual(waistSubjectRes.subjects.map((s) => s.garmentKey), ["base:waistcoat"]);

const waistReconciliation = reconcileGarmentScopedCustomDetails({
  garmentTypeSelection: { garmentTypes: ["waistcoat"], demographic: "unisex" },
  catalogInspection,
  existingState: createEmptyGarmentScopedCustomDetailsState(),
});

const waistApp = waistReconciliation.applicabilityByGarmentKey.get("base:waistcoat");
assert.ok(waistApp, "waistcoat applicability must exist");

const requireWaistGroups: readonly string[] = ["waistcoat_construction", "waistcoat_pockets"];
for (const g of requireWaistGroups) {
  assert.ok(waistApp.groups.some((x) => x.selectionGroup === g), `missing ${g}`);
}

// Actual Step 4 completion behaviour: once construction is resolved it is
// locked, remaining groups are not required, and empty selections are complete.
assert.equal(suitJacketDefault.status, "resolved");
assert.equal(waistcoatDefault.status, "resolved");
if (suitJacketDefault.status !== "resolved" || waistcoatDefault.status !== "resolved") {
  throw new Error("suit piece defaults must resolve before Step 4 completion assertions");
}

const suitTypeSelection = {
  garmentTypes: ["suit_jacket"],
  demographic: "unisex",
  constructionByGarment: { suit_jacket: suitJacketDefault },
};
const suitLockedReconciliation = reconcileGarmentScopedCustomDetails({
  garmentTypeSelection: suitTypeSelection,
  catalogInspection,
  existingState: createEmptyGarmentScopedCustomDetailsState(),
});
const suitLockedSubject = suitLockedReconciliation.subjects.find(
  (subject) => subject.garmentKey === "base:suit_jacket",
);
assert.ok(suitLockedSubject, "resolved suit_jacket subject must exist");
assert.deepEqual(
  [...suitLockedSubject.lockedSelectionGroups],
  ["suit_jacket_construction"],
);
const suitLockedApp = suitLockedReconciliation.applicabilityByGarmentKey.get(
  "base:suit_jacket",
);
assert.ok(suitLockedApp, "resolved suit_jacket applicability must exist");
assert.equal(
  suitLockedApp.groups.some((group) => group.selectionGroup === "suit_jacket_construction"),
  false,
  "locked construction is not a Step 4 selectable group",
);
for (const group of suitLockedApp.groups) {
  assert.equal(group.required, false, `${group.selectionGroup} is not required`);
}
const suitEmptyCompletion = validateGarmentScopedCustomDetailsCompletion({
  earlierStagesComplete: true,
  reconciliation: suitLockedReconciliation,
});
assert.equal(suitEmptyCompletion.status, "complete");
assert.equal(suitEmptyCompletion.blockers.length, 0);

const jacketSelections = {
  suit_jacket_lapel: "suit_jacket_lapel_notch",
  suit_jacket_vents: "suit_jacket_vent_single",
  suit_jacket_pockets: "suit_jacket_pocket_flap",
  suit_jacket_lining: "suit_jacket_lining_full",
} as const;
let suitSelectedState = createEmptyGarmentScopedCustomDetailsState();
suitSelectedState = setGarmentScopedCustomDetailSelection(
  suitSelectedState,
  "base:suit_jacket",
  "suit_jacket_lapel",
  jacketSelections.suit_jacket_lapel,
);
suitSelectedState = setGarmentScopedCustomDetailSelection(
  suitSelectedState,
  "base:suit_jacket",
  "suit_jacket_vents",
  jacketSelections.suit_jacket_vents,
);
suitSelectedState = setGarmentScopedCustomDetailSelection(
  suitSelectedState,
  "base:suit_jacket",
  "suit_jacket_pockets",
  jacketSelections.suit_jacket_pockets,
);
suitSelectedState = setGarmentScopedCustomDetailSelection(
  suitSelectedState,
  "base:suit_jacket",
  "suit_jacket_lining",
  jacketSelections.suit_jacket_lining,
);
const suitSelectedReconciliation = reconcileGarmentScopedCustomDetails({
  garmentTypeSelection: suitTypeSelection,
  catalogInspection,
  existingState: suitSelectedState,
});
assert.deepEqual(
  suitSelectedReconciliation.state.selectionsByGarmentKey["base:suit_jacket"],
  jacketSelections,
);
for (const [selectionGroup, optionId] of Object.entries(jacketSelections)) {
  const snapshots =
    suitSelectedReconciliation.state.snapshotsByGarmentKey["base:suit_jacket"]?.[
      selectionGroup
    ];
  assert.ok(snapshots && snapshots.length === 1, "missing snapshot for " + selectionGroup);
  assert.equal(snapshots[0].optionId, optionId);
  assert.equal(snapshots[0].garmentGroup, "suit_jacket");
}
const suitSelectedCompletion = validateGarmentScopedCustomDetailsCompletion({
  earlierStagesComplete: true,
  reconciliation: suitSelectedReconciliation,
});
assert.equal(suitSelectedCompletion.status, "complete");
assert.equal(suitSelectedCompletion.blockers.length, 0);

const waistTypeSelection = {
  garmentTypes: ["waistcoat"],
  demographic: "unisex",
  constructionByGarment: { waistcoat: waistcoatDefault },
};
const waistLockedReconciliation = reconcileGarmentScopedCustomDetails({
  garmentTypeSelection: waistTypeSelection,
  catalogInspection,
  existingState: createEmptyGarmentScopedCustomDetailsState(),
});
const waistLockedSubject = waistLockedReconciliation.subjects.find(
  (subject) => subject.garmentKey === "base:waistcoat",
);
assert.ok(waistLockedSubject, "resolved waistcoat subject must exist");
assert.deepEqual(
  [...waistLockedSubject.lockedSelectionGroups],
  ["waistcoat_construction"],
);
const waistLockedApp = waistLockedReconciliation.applicabilityByGarmentKey.get(
  "base:waistcoat",
);
assert.ok(waistLockedApp, "resolved waistcoat applicability must exist");
assert.equal(
  waistLockedApp.groups.some((group) => group.selectionGroup === "waistcoat_construction"),
  false,
  "locked construction is not a Step 4 selectable group",
);
for (const group of waistLockedApp.groups) {
  assert.equal(group.required, false, `${group.selectionGroup} is not required`);
}
const waistEmptyCompletion = validateGarmentScopedCustomDetailsCompletion({
  earlierStagesComplete: true,
  reconciliation: waistLockedReconciliation,
});
assert.equal(waistEmptyCompletion.status, "complete");
assert.equal(waistEmptyCompletion.blockers.length, 0);

const waistSelectedState = setGarmentScopedCustomDetailSelection(
  createEmptyGarmentScopedCustomDetailsState(),
  "base:waistcoat",
  "waistcoat_pockets",
  "waistcoat_pocket_welt",
);
const waistSelectedReconciliation = reconcileGarmentScopedCustomDetails({
  garmentTypeSelection: waistTypeSelection,
  catalogInspection,
  existingState: waistSelectedState,
});
assert.equal(
  waistSelectedReconciliation.state.selectionsByGarmentKey["base:waistcoat"]
    ?.waistcoat_pockets,
  "waistcoat_pocket_welt",
);
const waistcoatSnapshots =
  waistSelectedReconciliation.state.snapshotsByGarmentKey["base:waistcoat"]
    ?.waistcoat_pockets;
assert.ok(waistcoatSnapshots && waistcoatSnapshots.length === 1);
assert.equal(waistcoatSnapshots[0].optionId, "waistcoat_pocket_welt");
assert.equal(waistcoatSnapshots[0].garmentGroup, "waistcoat");
const waistSelectedCompletion = validateGarmentScopedCustomDetailsCompletion({
  earlierStagesComplete: true,
  reconciliation: waistSelectedReconciliation,
});
assert.equal(waistSelectedCompletion.status, "complete");
assert.equal(waistSelectedCompletion.blockers.length, 0);

// Two suit_jacket occurrences store independent Step 4 selections.
const twoJacketTypeSelection = suitTypeSelection;
const twoJacketConstructions = {
  schemaVersion: 1 as const,
  byGarmentKey: { "additional:suit_jacket:1": suitJacketDefault },
};
const twoJacketSubjects = resolveFutureCustomDetailPhysicalSubjects(
  twoJacketTypeSelection,
  { additionalGarmentConstructions: twoJacketConstructions },
);
assert.deepEqual(
  twoJacketSubjects.subjects.map((subject) => [
    subject.garmentKey,
    subject.garmentType,
    [...subject.lockedSelectionGroups],
  ]),
  [
    ["base:suit_jacket", "suit_jacket", ["suit_jacket_construction"]],
    ["additional:suit_jacket:1", "suit_jacket", ["suit_jacket_construction"]],
  ],
);

let twoJacketState = createEmptyGarmentScopedCustomDetailsState();
twoJacketState = setGarmentScopedCustomDetailSelection(
  twoJacketState,
  "base:suit_jacket",
  "suit_jacket_lapel",
  "suit_jacket_lapel_notch",
);
twoJacketState = setGarmentScopedCustomDetailSelection(
  twoJacketState,
  "additional:suit_jacket:1",
  "suit_jacket_lapel",
  "suit_jacket_lapel_peak",
);
const twoJacketReconciliation = reconcileGarmentScopedCustomDetails({
  garmentTypeSelection: twoJacketTypeSelection,
  additionalGarmentConstructions: twoJacketConstructions,
  catalogInspection,
  existingState: twoJacketState,
});
assert.equal(
  twoJacketReconciliation.state.selectionsByGarmentKey["base:suit_jacket"]
    ?.suit_jacket_lapel,
  "suit_jacket_lapel_notch",
);
assert.equal(
  twoJacketReconciliation.state.selectionsByGarmentKey["additional:suit_jacket:1"]
    ?.suit_jacket_lapel,
  "suit_jacket_lapel_peak",
);
assert.notEqual(
  twoJacketReconciliation.state.selectionsByGarmentKey["base:suit_jacket"]
    ?.suit_jacket_lapel,
  twoJacketReconciliation.state.selectionsByGarmentKey["additional:suit_jacket:1"]
    ?.suit_jacket_lapel,
);
assert.equal(
  twoJacketReconciliation.state.snapshotsByGarmentKey["base:suit_jacket"]
    ?.suit_jacket_lapel?.[0]?.optionId,
  "suit_jacket_lapel_notch",
);
assert.equal(
  twoJacketReconciliation.state.snapshotsByGarmentKey["additional:suit_jacket:1"]
    ?.suit_jacket_lapel?.[0]?.optionId,
  "suit_jacket_lapel_peak",
);
const twoJacketCompletion = validateGarmentScopedCustomDetailsCompletion({
  earlierStagesComplete: true,
  reconciliation: twoJacketReconciliation,
});
assert.equal(twoJacketCompletion.status, "complete");
assert.equal(twoJacketCompletion.blockers.length, 0);

// ---------------------------------------------------------------------------
// 4. Zero "Kaftan" / "Knicker" copy invariants (customer-facing labels only)
// ---------------------------------------------------------------------------

const displayLabels = Object.values(STEP_1_GARMENT_DISPLAY_LABELS);
for (const label of displayLabels) {
  assert.doesNotMatch(label, /kaftan/i, `"${label}" must not contain "kaftan"`);
  assert.doesNotMatch(label, /knicker/i, `"${label}" must not contain "knicker"`);
}

const suitLabels = catalog.filter(o =>
  o.selectionGroup.startsWith("suit_jacket_") ||
  o.selectionGroup === "waistcoat_construction" ||
  o.selectionGroup === "waistcoat_pockets",
).map(o => o.label);
for (const label of suitLabels) {
  assert.doesNotMatch(label, /kaftan/i);
  assert.doesNotMatch(label, /knicker/i);
}

// ---------------------------------------------------------------------------
// 5. CUSTOMER_SELECTABLE_GARMENT_TYPES & STEP_1_SELECTABLE_GARMENT_TYPES in Phase 3
// ---------------------------------------------------------------------------

assert.equal(CUSTOMER_SELECTABLE_GARMENT_TYPES.includes("suit_jacket"), true);
assert.equal(CUSTOMER_SELECTABLE_GARMENT_TYPES.includes("waistcoat"), true);
assert.equal(STEP_1_SELECTABLE_GARMENT_TYPES.includes("suit_jacket"), true);
assert.equal(STEP_1_SELECTABLE_GARMENT_TYPES.includes("waistcoat"), true);

console.log("PASS: Suit category Phase 2A pricing, COGS & Step 4 custom details");
