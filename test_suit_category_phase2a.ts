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
import { createEmptyGarmentScopedCustomDetailsState } from "./src/utils/garmentScopedCustomDetailsState";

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

// Double-breasted replaces price (not adds) -> 12000 cents / €120
const suitJacketDouble = resolveGarmentConstructionPricingForOptionId(
  "suit_jacket",
  "suit_jacket_double_breasted",
  catalog,
);
if (suitJacketDouble.status === "resolved") {
  assert.equal(suitJacketDouble.totalPriceCents, 12000);
}

// waistcoat defaults to single-breasted (5500 cents / €55)
const waistcoatDefault = resolveGarmentConstructionPricing("waistcoat", catalog);
assert.equal(waistcoatDefault.status, "resolved");
if (waistcoatDefault.status === "resolved") {
  assert.equal(waistcoatDefault.totalPriceCents, 5500);
  assert.equal(waistcoatDefault.components[0].optionId, "waistcoat_single_breasted");
}

// Double-breasted replaces price -> 6000 cents / €60
const waistcoatDouble = resolveGarmentConstructionPricingForOptionId(
  "waistcoat",
  "waistcoat_double_breasted",
  catalog,
);
if (waistcoatDouble.status === "resolved") {
  assert.equal(waistcoatDouble.totalPriceCents, 6000);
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

// Verify completion validation transitions
// Incomplete state (missing selections)
const incomplete = reconcileGarmentScopedCustomDetails({
  garmentTypeSelection: { garmentTypes: ["suit_jacket"], demographic: "unisex" },
  catalogInspection,
  existingState: createEmptyGarmentScopedCustomDetailsState(),
});
const incompleteResult = validateGarmentScopedCustomDetailsCompletion({
  earlierStagesComplete: true, reconciliation: incomplete,
});
// Status may be "invalid" or "incomplete" depending on the validation rules
assert.ok(
  incompleteResult.status === "incomplete" || incompleteResult.status === "invalid",
  `expected incomplete or invalid status, got ${incompleteResult.status}`,
);
assert.ok(incompleteResult.blockers.length > 0);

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
// 5. CUSTOMER_SELECTABLE_GARMENT_TYPES & STEP_1_SELECTABLE_GARMENT_TYPES unchanged
// ---------------------------------------------------------------------------

assert.equal(CUSTOMER_SELECTABLE_GARMENT_TYPES.includes("suit_jacket"), false);
assert.equal(CUSTOMER_SELECTABLE_GARMENT_TYPES.includes("waistcoat"), false);
assert.equal(STEP_1_SELECTABLE_GARMENT_TYPES.includes("suit_jacket"), false);
assert.equal(STEP_1_SELECTABLE_GARMENT_TYPES.includes("waistcoat"), false);

console.log("PASS: Suit category Phase 2A pricing, COGS & Step 4 custom details");