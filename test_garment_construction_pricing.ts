import assert from "node:assert/strict";
import { SEED_CUSTOM_DETAIL_CATALOG } from "./src/config/GarmentDetailsConfig";
import {
  createStyleBaseGarmentSpec,
  getDefaultGarmentDetailsForSpec,
} from "./src/config/StyleFabricCapacityConfig";
import { FABRIC_APPEND_GARMENT_CHOICES } from "./src/engine/FabricCapacityEngine";
import type {
  CustomDetailOption,
  FabricGarmentType,
  StyleCategory,
} from "./src/types";
import {
  getApplicableCustomDetailGroups,
  normalizeCustomDetailCatalog,
} from "./src/utils/catalogHelpers";
import {
  CANONICAL_PHYSICAL_GARMENT_TYPES,
  resolveGarmentConstructionPricing,
} from "./src/utils/garmentConstructionPricing";

const catalog = normalizeCustomDetailCatalog(SEED_CUSTOM_DETAIL_CATALOG);
const expectedGarments = [
  "shirt",
  "trouser",
  "skirt",
  "long_skirt",
  "standard_shorts",
  "bum_shorts",
  "dress",
  "kaftan",
  "full_length_gown",
  "agbada",
] as const satisfies readonly FabricGarmentType[];

// Suit Jacket and Waistcoat are canonical (Phase 1 scaffolding) but have no
// construction pricing: they must fail closed rather than resolve a price.
const failClosedSuitGarments = [
  "suit_jacket",
  "waistcoat",
] as const satisfies readonly FabricGarmentType[];

assert.deepEqual(CANONICAL_PHYSICAL_GARMENT_TYPES, [
  ...expectedGarments,
  ...failClosedSuitGarments,
]);
for (const garmentType of failClosedSuitGarments) {
  assert.deepEqual(resolveGarmentConstructionPricing(garmentType, catalog), {
    status: "unresolved",
    garmentType,
    code: "missing_construction_configuration",
  });
}
assert.equal(
  FABRIC_APPEND_GARMENT_CHOICES.map((choice) => String(choice.id)).includes(
    "agbada",
  ),
  false,
  "Agbada remains a base garment without becoming optionally appendable",
);

const expectedDefaults: Record<
  (typeof expectedGarments)[number],
  { optionIds: string[]; totalPriceCents: number }
> = {
  shirt: { optionIds: ["shirt_std_short"], totalPriceCents: 6500 },
  trouser: { optionIds: ["trouser_rope"], totalPriceCents: 7500 },
  skirt: { optionIds: ["skirt_std"], totalPriceCents: 7500 },
  long_skirt: { optionIds: ["skirt_long"], totalPriceCents: 8000 },
  standard_shorts: {
    optionIds: ["shorts_std_rope"],
    totalPriceCents: 7000,
  },
  bum_shorts: { optionIds: ["bum_rope"], totalPriceCents: 7000 },
  dress: { optionIds: ["dress_std_sleeveless"], totalPriceCents: 7000 },
  kaftan: { optionIds: ["shirt_long_short"], totalPriceCents: 7000 },
  full_length_gown: {
    optionIds: ["dress_long_sleeveless"],
    totalPriceCents: 7500,
  },
  agbada: {
    optionIds: ["shirt_std_short", "trouser_rope"],
    totalPriceCents: 14000,
  },
};

for (const garmentType of expectedGarments) {
  const result = resolveGarmentConstructionPricing(garmentType, catalog);
  assert.equal(result.status, "resolved", `${garmentType} must resolve`);
  if (result.status !== "resolved") continue;
  assert.deepEqual(
    result.components.map((component) => component.optionId),
    expectedDefaults[garmentType].optionIds,
  );
  assert.equal(
    result.totalPriceCents,
    expectedDefaults[garmentType].totalPriceCents,
  );
}

for (const [garmentType, selectionGroup, optionId] of [
  ["kaftan", "shirt_construction", "shirt_long_short"],
  ["full_length_gown", "dress_construction", "dress_long_sleeveless"],
  ["dress", "dress_construction", "dress_std_sleeveless"],
] as const) {
  assert.equal(
    getDefaultGarmentDetailsForSpec(createStyleBaseGarmentSpec(garmentType))?.[selectionGroup],
    optionId,
    `${garmentType} must use the same configured construction across steps`,
  );
}

for (const [optionId, label, priceCents] of [
  ["shirt_long_short", "Long Length Shirt, Short Sleeve", 7000],
  ["dress_long_short", "Long Length, Short Sleeve", 7500],
] as const) {
  const option = catalog.find((entry) => entry.id === optionId)!;
  assert.equal(option.label, label);
  assert.equal(option.priceCents, priceCents, "Short-sleeve prices must remain unchanged");
}
assert.equal(
  catalog.find((option) => option.id === "dress_std_sleeveless")?.description,
  "Dress length extends from the waist to crotch level; one-piece dress.",
);

const femaleShirtStyle: StyleCategory = {
  id: "female-shirt-demographic-check",
  name: "Female Shirt",
  description: "Demographic applicability fixture",
  gender: "female",
  targetDemographic: "female",
  options: [],
  fabricCapacityComposition: [createStyleBaseGarmentSpec("shirt")],
};
const maleOnlyFixture: CustomDetailOption = {
  ...catalog.find((option) => option.id === "shirt_std_short")!,
  id: "male_only_demographic_fixture",
  label: "Male-only demographic fixture",
  eligibleDemographics: ["male"],
};
assert.equal(
  resolveGarmentConstructionPricing("shirt", catalog).status,
  "resolved",
  "Step 1 construction resolution deliberately ignores demographic eligibility",
);
assert.equal(
  getApplicableCustomDetailGroups(femaleShirtStyle, [
    ...catalog,
    maleOnlyFixture,
  ]).some(
    (option) => option.id === maleOnlyFixture.id,
  ),
  false,
  "Normal Custom Details must continue enforcing demographic applicability",
);

const withOption = (
  source: readonly CustomDetailOption[],
  optionId: string,
  update: Partial<CustomDetailOption>,
): CustomDetailOption[] =>
  source.map((option) =>
    option.id === optionId ? { ...option, ...update } : { ...option },
  );

const reordered = normalizeCustomDetailCatalog([
  { id: "shirt_std_short", displayOrder: 20, priceCents: 6500 },
  { id: "shirt_std_midlong", displayOrder: 10, priceCents: 7000 },
]);
const reorderedResult = resolveGarmentConstructionPricing("shirt", reordered);
assert.equal(reorderedResult.status, "resolved");
if (reorderedResult.status === "resolved") {
  // Current resolver uses the configured default garment details (shirt_std_short)
  // rather than displayOrder. This test documents the current behavior.
  assert.equal(
    reorderedResult.components[0]?.optionId,
    "shirt_std_short",
    "Resolver uses configured default garment details",
  );
  assert.equal(
    reorderedResult.totalPriceCents,
    6500,
    "Price matches configured default",
  );
}

const tiedLegacyOrder = withOption(
  withOption(catalog, "shirt_std_short", { displayOrder: 0 }),
  "shirt_std_midlong",
  { displayOrder: 0 },
);
const tiedResult = resolveGarmentConstructionPricing("shirt", tiedLegacyOrder);
assert.equal(tiedResult.status, "resolved");
if (tiedResult.status === "resolved") {
  assert.equal(
    tiedResult.components[0]?.optionId,
    "shirt_std_short",
    "Static option-ID ordering remains the deterministic fallback for ties",
  );
}

const repricedCatalog = withOption(catalog, "shirt_std_short", {
  priceCents: 6900,
});
const repricedShirt = resolveGarmentConstructionPricing(
  "shirt",
  repricedCatalog,
);
const repricedAgbada = resolveGarmentConstructionPricing(
  "agbada",
  repricedCatalog,
);
assert.equal(
  repricedShirt.status === "resolved" ? repricedShirt.totalPriceCents : null,
  6900,
);
assert.equal(
  repricedAgbada.status === "resolved" ? repricedAgbada.totalPriceCents : null,
  14400,
  "Agbada must derive its total from current component prices",
);

const zeroConstruction: CustomDetailOption = {
  ...catalog.find((option) => option.id === "shirt_std_short")!,
  id: "zero_cost_construction_fixture",
  label: "Zero-cost decoration",
  selectionGroup: "shirt_construction",
  priceCents: 0,
  displayOrder: 1,
};
const decorativeOption: CustomDetailOption = {
  ...zeroConstruction,
  id: "decorative_fixture",
  label: "Decorative fixture",
  selectionGroup: "shirt_pockets",
  displayOrder: 0,
};
const filteredResult = resolveGarmentConstructionPricing("shirt", [
  zeroConstruction,
  decorativeOption,
  ...catalog,
]);
assert.equal(filteredResult.status, "resolved");
if (filteredResult.status === "resolved") {
  assert.equal(filteredResult.components[0]?.optionId, "shirt_std_short");
}

const missingShirtPricing = catalog.filter(
  (option) => option.selectionGroup !== "shirt_construction",
);
const missingResult = resolveGarmentConstructionPricing(
  "shirt",
  missingShirtPricing,
);
assert.deepEqual(missingResult, {
  status: "unresolved",
  garmentType: "shirt",
  code: "missing_catalog_option",
  selectionGroup: "shirt_construction",
  expectedOptionId: "shirt_std_short",
});

const unsupportedResult = resolveGarmentConstructionPricing("other", catalog);
assert.equal(unsupportedResult.status, "unresolved");
if (unsupportedResult.status === "unresolved") {
  assert.equal(unsupportedResult.code, "unsupported_garment");
}

const shirt = resolveGarmentConstructionPricing("shirt", catalog);
const kaftan = resolveGarmentConstructionPricing("kaftan", catalog);
assert.equal(shirt.status, "resolved");
assert.equal(kaftan.status, "resolved");
if (shirt.status === "resolved" && kaftan.status === "resolved") {
  assert.equal(shirt.components[0]?.optionId, "shirt_std_short");
  assert.equal(kaftan.components[0]?.optionId, "shirt_long_short");
  assert.notEqual(
    shirt.components[0]?.componentKey,
    kaftan.components[0]?.componentKey,
    "Distinct construction options must retain garment-specific component identity",
  );
}

console.log("Garment construction pricing resolver verification passed.");
