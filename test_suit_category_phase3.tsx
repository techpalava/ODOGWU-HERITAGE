import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { act, create, type ReactTestInstance } from "react-test-renderer";
import { SEED_CUSTOM_DETAIL_CATALOG } from "./src/config/GarmentDetailsConfig.js";
import {
  inspectCustomDetailCatalog,
  normalizeCustomDetailCatalog,
} from "./src/utils/catalogHelpers.js";
import { reconcileGarmentScopedCustomDetails } from "./src/utils/garmentScopedCustomDetailsDomain.js";
import { createEmptyGarmentScopedCustomDetailsState } from "./src/utils/garmentScopedCustomDetailsState.js";
import {
  CUSTOMER_SELECTABLE_GARMENT_TYPES,
  STEP_1_GARMENT_CARD_PRESETS,
  STEP_1_GARMENT_CATEGORY_GROUPS,
  STEP_1_SELECTABLE_GARMENT_TYPES,
  isBaseGarmentConstructionLockedInStep4,
  resolveGarmentConstructionPricingForOptionId,
} from "./src/utils/garmentConstructionPricing.js";
import {
  SUIT_GARMENT_TYPES,
  SUIT_STEP1_ALL_QUICK_ADD_SETS,
  SUIT_STEP1_BUNDLES,
  SUIT_STEP1_SUBGROUP_CONTROLS,
} from "./src/utils/suitCategoryConfig.js";
import {
  STEP1_DUAL_IMAGE_GARMENT_TYPES,
  STEP1_GARMENT_PRESET_REFERENCE_IMAGES,
  STEP1_GARMENT_REFERENCE_IMAGES,
  STEP1_GARMENT_SECONDARY_REFERENCE_IMAGES,
} from "./src/utils/step1GarmentReferenceImages.js";
import {
  applyStep1SuitBundleQuickAdd,
  getSelectedStep1PresetIds,
  selectStep1GarmentCardPreset,
} from "./src/utils/garmentTypeStepState.js";
import {
  getStep1BaseGarmentSpecs,
  resolveStep1SiblingSleeveDisplayLabel,
} from "./src/utils/garmentLengthVariant.js";
import {
  GarmentTypeStep,
  formatGarmentTypeStepEuro,
} from "./src/components/GarmentTypeStep.js";
import {
  isAdditionalGarmentType,
  resolveAdditionalGarmentPolicyCandidates,
} from "./src/config/AdditionalGarmentPolicy.js";
import { FABRIC_APPEND_GARMENT_CHOICES } from "./src/engine/FabricCapacityEngine.js";
import type {
  FabricCapacityGarmentSpec,
  FabricGarmentType,
  GarmentTypeStepSelection,
  Step1GarmentCardPresetId,
} from "./src/types.js";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const catalog = normalizeCustomDetailCatalog(SEED_CUSTOM_DETAIL_CATALOG);
const repoRoot = dirname(fileURLToPath(import.meta.url));

const textContent = (node: ReactTestInstance | string | null): string =>
  typeof node === "string"
    ? node
    : node
      ? node.children
          .map((child) => textContent(child as ReactTestInstance | string))
          .join("")
      : "";

// 1. Preset, Group & Reference Image Integrity (Revised Ankara Male & Female Suit Scope)
{
  assert.deepEqual([...SUIT_GARMENT_TYPES], ["suit_jacket", "waistcoat"]);
  assert.equal(STEP_1_GARMENT_CARD_PRESETS.length, 21);
  assert.equal(STEP_1_GARMENT_CATEGORY_GROUPS.length, 5);

  const suitsGroup = STEP_1_GARMENT_CATEGORY_GROUPS.find((g) => g.groupId === "suits");
  assert.ok(suitsGroup);
  assert.equal(suitsGroup.title, "Suits");
  assert.deepEqual([...suitsGroup.presetIds], [
    "male_suit_jacket",
    "male_waistcoat",
    "female_suit_jacket",
    "female_suit_trouser",
  ]);
  assert.ok(suitsGroup.subGroups);
  assert.deepEqual(
    suitsGroup.subGroups.map((s) => s.subGroupId),
    ["male_suit", "female_suit"],
  );
  assert.deepEqual(
    [...suitsGroup.subGroups[0].presetIds],
    ["male_suit_jacket", "male_waistcoat"],
  );
  assert.deepEqual(
    [...suitsGroup.subGroups[1].presetIds],
    ["female_suit_jacket"],
  );

  // Zero Double-Breasted presets in Step 1
  for (const preset of STEP_1_GARMENT_CARD_PRESETS) {
    assert.doesNotMatch(preset.id, /double_breasted/i);
    assert.doesNotMatch(preset.label, /double.?breasted/i);
  }

  // Male Suit sets & bottom toggles
  assert.deepEqual(
    SUIT_STEP1_SUBGROUP_CONTROLS.male_suit.sets.map((s) => s.id),
    ["male_two_piece", "male_three_piece"],
  );
  assert.deepEqual(
    SUIT_STEP1_SUBGROUP_CONTROLS.male_suit.bottomPieceToggles.map((b) => b.presetId),
    ["trouser"],
  );

  // Female Suit sets & bottom toggles (Trouser, Standard Skirt, Long Skirt — ZERO Waistcoat!)
  assert.deepEqual(
    SUIT_STEP1_SUBGROUP_CONTROLS.female_suit.sets.map((s) => s.id),
    ["female_trouser_suit", "female_standard_skirt_suit", "female_long_skirt_suit"],
  );
  assert.deepEqual(
    SUIT_STEP1_SUBGROUP_CONTROLS.female_suit.bottomPieceToggles.map((b) => b.presetId),
    ["female_suit_trouser", "skirt", "long_skirt"],
  );
  for (const femaleSet of SUIT_STEP1_SUBGROUP_CONTROLS.female_suit.sets) {
    assert.equal(
      femaleSet.pieces.includes("waistcoat"),
      false,
      `Female set ${femaleSet.id} must never include waistcoat`,
    );
    assert.equal(
      femaleSet.presetIds.includes("male_waistcoat"),
      false,
      `Female set ${femaleSet.id} must never add male_waistcoat`,
    );
  }
  assert.equal(SUIT_STEP1_ALL_QUICK_ADD_SETS.length, 5);

  assert.equal(CUSTOMER_SELECTABLE_GARMENT_TYPES.length, 11);
  assert.equal(CUSTOMER_SELECTABLE_GARMENT_TYPES.includes("suit_jacket"), true);
  assert.equal(CUSTOMER_SELECTABLE_GARMENT_TYPES.includes("waistcoat"), true);
  assert.equal(CUSTOMER_SELECTABLE_GARMENT_TYPES.includes("agbada"), false);
  assert.equal(STEP_1_SELECTABLE_GARMENT_TYPES.length, 11);

  // Reference image config mapping
  assert.equal(
    STEP1_GARMENT_PRESET_REFERENCE_IMAGES.male_suit_jacket.filename,
    "ankara-male-suit-jacket.webp",
  );
  assert.equal(
    STEP1_GARMENT_PRESET_REFERENCE_IMAGES.male_waistcoat.filename,
    "ankara-waistcoat-single-breasted.webp",
  );
  assert.equal(
    STEP1_GARMENT_PRESET_REFERENCE_IMAGES.female_suit_jacket.filename,
    "ankara-female-suit-jacket.webp",
  );
  assert.equal(
    STEP1_GARMENT_REFERENCE_IMAGES.suit_jacket.filename,
    "ankara-male-suit-jacket.webp",
  );
  assert.equal(
    STEP1_GARMENT_REFERENCE_IMAGES.waistcoat.filename,
    "ankara-waistcoat-single-breasted.webp",
  );
  assert.equal(
    (STEP1_DUAL_IMAGE_GARMENT_TYPES as readonly string[]).includes("suit_jacket"),
    true,
  );
  assert.equal(
    (STEP1_DUAL_IMAGE_GARMENT_TYPES as readonly string[]).includes("waistcoat"),
    false,
  );
  assert.equal(
    STEP1_GARMENT_SECONDARY_REFERENCE_IMAGES.suit_jacket?.filename,
    "ankara-female-suit-jacket.webp",
  );

  // Check asset files present on disk
  for (const filename of [
    "ankara-male-suit-jacket.webp",
    "ankara-waistcoat-single-breasted.webp",
    "ankara-female-suit-jacket.webp",
  ]) {
    assert.equal(existsSync(join(repoRoot, "public", "images", "garments", filename)), true);
  }

  console.log("PASS: 1. Preset, Group & Reference Image Integrity");
}

// 2. Dynamic EUR Pricing, Inactive Double-Breasted, and Step 4 Lock
{
  const suitJacketSingle = resolveGarmentConstructionPricingForOptionId(
    "suit_jacket",
    "suit_jacket_single_breasted",
    catalog,
  );
  assert.equal(suitJacketSingle.status, "resolved");
  if (suitJacketSingle.status === "resolved") {
    assert.equal(suitJacketSingle.totalPriceCents, 11000);
    assert.equal(suitJacketSingle.totalPrice, 110);
  }

  const waistcoatSingle = resolveGarmentConstructionPricingForOptionId(
    "waistcoat",
    "waistcoat_single_breasted",
    catalog,
  );
  assert.equal(waistcoatSingle.status, "resolved");
  if (waistcoatSingle.status === "resolved") {
    assert.equal(waistcoatSingle.totalPriceCents, 5500);
    assert.equal(waistcoatSingle.totalPrice, 55);
  }

  // Double-breasted options are retained as inactive (`active: false`) in default Ankara seed catalog
  const customerActiveOptions = catalog.filter((o) => o.active);
  assert.equal(
    catalog.find((o) => o.id === "suit_jacket_double_breasted")?.active,
    false,
    "suit_jacket_double_breasted must be inactive in normalized seed catalog",
  );
  assert.equal(
    catalog.find((o) => o.id === "waistcoat_double_breasted")?.active,
    false,
    "waistcoat_double_breasted must be inactive in normalized seed catalog",
  );
  assert.equal(
    customerActiveOptions.some((o) => o.id === "suit_jacket_double_breasted"),
    false,
    "suit_jacket_double_breasted must be excluded from active customer options",
  );
  assert.equal(
    customerActiveOptions.some((o) => o.id === "waistcoat_double_breasted"),
    false,
    "waistcoat_double_breasted must be excluded from active customer options",
  );
  // Even if Step 4 construction group were unlocked (e.g., additional garment), double-breasted never appears
  const step4Reconciliation = reconcileGarmentScopedCustomDetails({
    garmentTypeSelection: {
      garmentTypes: ["suit_jacket", "waistcoat"],
      demographic: "male",
      constructionByGarment: {},
    },
    catalogInspection: inspectCustomDetailCatalog(SEED_CUSTOM_DETAIL_CATALOG),
    existingState: createEmptyGarmentScopedCustomDetailsState(),
  });
  const jacketConstructionOpts =
    step4Reconciliation.applicabilityByGarmentKey
      .get("base:suit_jacket")
      ?.groups.find((g) => g.selectionGroup === "suit_jacket_construction")
      ?.options ?? [];
  assert.deepEqual(
    jacketConstructionOpts.map((o) => o.id),
    ["suit_jacket_single_breasted"],
  );
  const waistcoatConstructionOpts =
    step4Reconciliation.applicabilityByGarmentKey
      .get("base:waistcoat")
      ?.groups.find((g) => g.selectionGroup === "waistcoat_construction")
      ?.options ?? [];
  assert.deepEqual(
    waistcoatConstructionOpts.map((o) => o.id),
    ["waistcoat_single_breasted"],
  );
  assert.equal(
    resolveGarmentConstructionPricingForOptionId(
      "suit_jacket",
      "suit_jacket_double_breasted",
      catalog,
    ).status,
    "unresolved",
  );
  assert.equal(
    resolveGarmentConstructionPricingForOptionId(
      "waistcoat",
      "waistcoat_double_breasted",
      catalog,
    ).status,
    "unresolved",
  );

  assert.equal(
    isBaseGarmentConstructionLockedInStep4("suit_jacket", "suit_jacket_single_breasted"),
    true,
  );
  assert.equal(
    isBaseGarmentConstructionLockedInStep4("waistcoat", "waistcoat_single_breasted"),
    true,
  );

  console.log("PASS: 2. Dynamic EUR Pricing, Inactive Double-Breasted & Step 4 Lock");
}

// 3. Additive Quick-Add & Couple Dual-Suit Disambiguation
{
  const emptySelection: GarmentTypeStepSelection = {
    garmentTypes: [],
    demographic: null,
    constructionByGarment: {},
  };

  // Male 2-Piece Suit: male_suit_jacket (€110) + trouser (€75) = €185 (18500 cents)
  const male2Piece = applyStep1SuitBundleQuickAdd({
    currentSelection: emptySelection,
    presetIds: ["male_suit_jacket", "trouser"],
    normalizedCustomDetailCatalog: catalog,
  });
  const male2Presets = getSelectedStep1PresetIds(male2Piece);
  assert.deepEqual([...male2Presets].sort(), ["male_suit_jacket", "trouser"].sort());
  const male2Total = male2Presets.reduce((sum, pid) => {
    const res = male2Piece.constructionByPresetId?.[pid];
    return sum + (res?.status === "resolved" ? res.totalPriceCents : 0);
  }, 0);
  assert.equal(male2Total, 18500);

  // Male 3-Piece Suit afterward adds ONLY missing male_waistcoat -> €240 (24000 cents)
  const male3Piece = applyStep1SuitBundleQuickAdd({
    currentSelection: male2Piece,
    presetIds: ["male_suit_jacket", "male_waistcoat", "trouser"],
    normalizedCustomDetailCatalog: catalog,
  });
  const male3Presets = getSelectedStep1PresetIds(male3Piece);
  assert.deepEqual(
    [...male3Presets].sort(),
    ["male_suit_jacket", "male_waistcoat", "trouser"].sort(),
  );
  const male3Total = male3Presets.reduce((sum, pid) => {
    const res = male3Piece.constructionByPresetId?.[pid];
    return sum + (res?.status === "resolved" ? res.totalPriceCents : 0);
  }, 0);
  assert.equal(male3Total, 24000);

  // Clicking Male 2-Piece Suit again is idempotent and NEVER removes male_waistcoat
  const male2Again = applyStep1SuitBundleQuickAdd({
    currentSelection: male3Piece,
    presetIds: ["male_suit_jacket", "trouser"],
    normalizedCustomDetailCatalog: catalog,
  });
  assert.deepEqual(getSelectedStep1PresetIds(male2Again), male3Presets);

  // Couple order: adding Female Long Skirt Suit alongside Male 3-Piece Suit gives BOTH distinct suit_jacket occurrences!
  const coupleSelection = applyStep1SuitBundleQuickAdd({
    currentSelection: male3Piece,
    presetIds: ["female_suit_jacket", "long_skirt"],
    normalizedCustomDetailCatalog: catalog,
  });
  const couplePresets = getSelectedStep1PresetIds(coupleSelection);
  assert.deepEqual(
    [...couplePresets].sort(),
    ["female_suit_jacket", "long_skirt", "male_suit_jacket", "male_waistcoat", "trouser"].sort(),
  );
  const coupleSpecs = getStep1BaseGarmentSpecs(coupleSelection);
  const jacketSpecs = coupleSpecs.filter((s) => s.stepOneGarmentType === "suit_jacket");
  assert.equal(jacketSpecs.length, 2, "Couple order must emit two independent suit_jacket occurrences");
  assert.deepEqual(
    jacketSpecs.map((s) => s.key),
    ["base:suit_jacket", "base:preset:female_suit_jacket"],
  );
  // Sibling disambiguation labels work automatically across Steps 2-8!
  assert.equal(
    resolveStep1SiblingSleeveDisplayLabel(coupleSelection, "base:suit_jacket"),
    "Suit Jacket — Male",
  );
  assert.equal(
    resolveStep1SiblingSleeveDisplayLabel(coupleSelection, "base:preset:female_suit_jacket"),
    "Suit Jacket — Female",
  );

  // Female Suit alone (Standard Skirt Suit: €185, Long Skirt Suit: €190)
  const femaleStdSkirt = applyStep1SuitBundleQuickAdd({
    currentSelection: emptySelection,
    presetIds: ["female_suit_jacket", "skirt"],
    normalizedCustomDetailCatalog: catalog,
  });
  assert.deepEqual([...getSelectedStep1PresetIds(femaleStdSkirt)].sort(), ["female_suit_jacket", "skirt"]);
  assert.equal(
    getSelectedStep1PresetIds(femaleStdSkirt).reduce((s, pid) => {
      const r = femaleStdSkirt.constructionByPresetId?.[pid];
      return s + (r?.status === "resolved" ? r.totalPriceCents : 0);
    }, 0),
    18500,
  );

  const femaleLongSkirt = applyStep1SuitBundleQuickAdd({
    currentSelection: emptySelection,
    presetIds: ["female_suit_jacket", "long_skirt"],
    normalizedCustomDetailCatalog: catalog,
  });
  assert.equal(
    getSelectedStep1PresetIds(femaleLongSkirt).reduce((s, pid) => {
      const r = femaleLongSkirt.constructionByPresetId?.[pid];
      return s + (r?.status === "resolved" ? r.totalPriceCents : 0);
    }, 0),
    19000,
  );

  // Individual piece deselection: deselecting trouser from Male 2-Piece keeps only male_suit_jacket (Top Only)
  const topOnly = selectStep1GarmentCardPreset({
    currentSelection: male2Piece,
    presetId: "trouser",
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  assert.deepEqual(getSelectedStep1PresetIds(topOnly), ["male_suit_jacket"]);

  console.log("PASS: 3. Additive Quick-Add & Couple Dual-Suit Disambiguation");
}

// 4. GarmentTypeStep UI Render (Male Suit & Female Suit Subgroups, Sets, Bottom Toggles, Dynamic Prices)
{
  let quickAddFired: readonly Step1GarmentCardPresetId[] | null = null;
  let presetToggleFired: Step1GarmentCardPresetId | null = null;
  let renderer!: ReturnType<typeof create>;
  act(() => {
    renderer = create(
      createElement(GarmentTypeStep, {
        selectedGarmentTypes: [],
        selectedDemographics: ["male"],
        normalizedCustomDetailCatalog: catalog,
        onGarmentTypesChange: () => undefined,
        onDemographicsChange: () => undefined,
        onConstructionDefaultsChange: () => undefined,
        onPresetToggle: (pid) => { presetToggleFired = pid; },
        onPresetsQuickAdd: (presetIds) => { quickAddFired = presetIds; },
      }),
    );
  });

  const suitsGroup = renderer.root.findByProps({ "data-testid": "step1-category-group-suits" });
  assert.ok(suitsGroup);
  const maleSubGroup = renderer.root.findByProps({ "data-testid": "step1-category-subgroup-male_suit" });
  const femaleSubGroup = renderer.root.findByProps({ "data-testid": "step1-category-subgroup-female_suit" });
  assert.ok(maleSubGroup);
  assert.ok(femaleSubGroup);

  // Standard Step 1 preset cards render cleanly inside their respective subgroups
  assert.ok(maleSubGroup.findByProps({ "data-testid": "step1-garment-card-male_suit_jacket" }));
  assert.ok(maleSubGroup.findByProps({ "data-testid": "step1-garment-card-male_waistcoat" }));
  assert.ok(femaleSubGroup.findByProps({ "data-testid": "step1-garment-card-female_suit_jacket" }));

  // Waistcoat MUST NEVER appear inside Female Suit subgroup
  assert.equal(
    femaleSubGroup.findAllByProps({ "data-testid": "step1-garment-card-male_waistcoat" }).length,
    0,
  );
  assert.equal(/waistcoat/i.test(textContent(femaleSubGroup)), false);

  // Complete set quick-add buttons render dynamic EUR sums
  const btnMale2Piece = maleSubGroup.findByProps({ "data-testid": "step1-suit-set-male_two_piece" });
  const btnMale3Piece = maleSubGroup.findByProps({ "data-testid": "step1-suit-set-male_three_piece" });
  const btnFemaleTrouser = femaleSubGroup.findByProps({ "data-testid": "step1-suit-set-female_trouser_suit" });
  const btnFemaleStdSkirt = femaleSubGroup.findByProps({ "data-testid": "step1-suit-set-female_standard_skirt_suit" });
  const btnFemaleLongSkirt = femaleSubGroup.findByProps({ "data-testid": "step1-suit-set-female_long_skirt_suit" });

  assert.ok(textContent(btnMale2Piece).includes(formatGarmentTypeStepEuro(185)));
  assert.ok(textContent(btnMale3Piece).includes(formatGarmentTypeStepEuro(240)));
  assert.ok(textContent(btnFemaleTrouser).includes(formatGarmentTypeStepEuro(185)));
  assert.ok(textContent(btnFemaleStdSkirt).includes(formatGarmentTypeStepEuro(185)));
  assert.ok(textContent(btnFemaleLongSkirt).includes(formatGarmentTypeStepEuro(190)));

  // Bottom piece toggles (Male: Trouser Only; Female: Trouser / Standard Skirt / Long Skirt)
  const maleTrouserToggle = maleSubGroup.findByProps({ "data-testid": "step1-suit-piece-male_suit-trouser" });
  const femaleLongSkirtToggle = femaleSubGroup.findByProps({ "data-testid": "step1-suit-piece-female_suit-long_skirt" });
  assert.ok(textContent(maleTrouserToggle).includes(formatGarmentTypeStepEuro(75)));
  assert.ok(textContent(femaleLongSkirtToggle).includes(formatGarmentTypeStepEuro(80)));

  act(() => { btnMale3Piece.props.onClick(); });
  assert.deepEqual(quickAddFired, ["male_suit_jacket", "male_waistcoat", "trouser"]);

  act(() => { femaleLongSkirtToggle.props.onClick(); });
  assert.equal(presetToggleFired, "long_skirt");

  // Selected state preserves set label alongside "All pieces selected" and shows couple note when both tops selected
  act(() => {
    renderer.update(
      createElement(GarmentTypeStep, {
        selectedGarmentTypes: ["suit_jacket", "trouser"],
        selectedPresetIds: ["male_suit_jacket", "female_suit_jacket", "trouser"],
        selectedDemographics: ["unisex"],
        normalizedCustomDetailCatalog: catalog,
        onGarmentTypesChange: () => undefined,
        onDemographicsChange: () => undefined,
        onConstructionDefaultsChange: () => undefined,
      }),
    );
  });
  const selectedMale2 = renderer.root.findByProps({ "data-testid": "step1-suit-set-male_two_piece" });
  assert.equal(selectedMale2.props["aria-pressed"], true);
  assert.match(textContent(selectedMale2), /Male 2-Piece Suit/);
  assert.match(textContent(selectedMale2), /All pieces selected/);
  assert.equal(
    renderer.root.findAllByProps({ "data-testid": "step1-suit-couple-trouser-note" }).length,
    0,
  );

  // Admin catalog price override flows dynamically to quick-add set buttons & fallback quickAdd works
  const repricedCatalog = normalizeCustomDetailCatalog([
    { id: "suit_jacket_single_breasted", priceCents: 11500 },
    { id: "waistcoat_single_breasted", priceCents: 6200 },
  ]);
  let fallbackGarments: FabricGarmentType[] = [];
  let fallbackPresets: Step1GarmentCardPresetId[] = [];
  act(() => {
    renderer.update(
      createElement(GarmentTypeStep, {
        selectedGarmentTypes: [],
        selectedPresetIds: [],
        selectedDemographics: ["female"],
        normalizedCustomDetailCatalog: repricedCatalog,
        onGarmentTypesChange: (next) => { fallbackGarments = next; },
        onPresetIdsChange: (nextIds) => { fallbackPresets = nextIds; },
        onDemographicsChange: () => undefined,
        onConstructionDefaultsChange: () => undefined,
      }),
    );
  });
  assert.ok(
    textContent(renderer.root.findByProps({ "data-testid": "step1-suit-set-male_three_piece" })).includes(
      formatGarmentTypeStepEuro(252),
    ),
  );
  const repricedFemaleLong = renderer.root.findByProps({
    "data-testid": "step1-suit-set-female_long_skirt_suit",
  });
  assert.ok(textContent(repricedFemaleLong).includes(formatGarmentTypeStepEuro(195)));
  act(() => { repricedFemaleLong.props.onClick(); });
  assert.deepEqual([...fallbackGarments].sort(), ["long_skirt", "suit_jacket"]);
  assert.deepEqual([...fallbackPresets].sort(), ["female_suit_jacket", "long_skirt"]);

  act(() => { renderer.unmount(); });
  console.log("PASS: 4. GarmentTypeStep UI Render (Male & Female Suits)");
}

// 5. Step 5 Same-Type Additions & Male-Only Waistcoat Guard
{
  assert.equal(isAdditionalGarmentType("suit_jacket"), true);
  assert.equal(isAdditionalGarmentType("waistcoat"), true);
  assert.equal(isAdditionalGarmentType("long_skirt"), false);
  assert.equal(isAdditionalGarmentType("other"), false);

  const mainSpecs: FabricCapacityGarmentSpec[] = [
    { key: "base:suit_jacket", garmentType: "suit_jacket", fabricUnits: 2 },
    { key: "base:waistcoat", garmentType: "waistcoat", fabricUnits: 1 },
  ];

  // Male / unspecified design allows both suit_jacket & waistcoat same-type additions
  const maleCandidates = resolveAdditionalGarmentPolicyCandidates(mainSpecs, {
    id: "test-male-suit",
    name: "Test Male Suit",
    description: "Test",
    gender: "male",
    options: [],
  });
  assert.equal(
    maleCandidates.find((c) => c.garmentType === "suit_jacket")?.eligibilityRule,
    "same_type",
  );
  assert.equal(
    maleCandidates.find((c) => c.garmentType === "waistcoat")?.eligibilityRule,
    "same_type",
  );

  // Female-only design excludes waistcoat even if present in composition
  const femaleCandidates = resolveAdditionalGarmentPolicyCandidates(mainSpecs, {
    id: "test-female-suit",
    name: "Test Female Suit",
    description: "Test",
    gender: "female",
    options: [],
  });
  assert.equal(
    femaleCandidates.some((c) => c.garmentType === "suit_jacket"),
    true,
  );
  assert.equal(
    femaleCandidates.some((c) => c.garmentType === "waistcoat"),
    false,
    "Waistcoat must not be eligible as a Female-only additional garment",
  );

  assert.ok(FABRIC_APPEND_GARMENT_CHOICES.find((c) => c.id === "suit_jacket"));
  assert.ok(FABRIC_APPEND_GARMENT_CHOICES.find((c) => c.id === "waistcoat"));

  console.log("PASS: 5. Step 5 Same-Type Additions & Male-Only Waistcoat Guard");
}

// 6. Zero "Kaftan" / "Knicker" Visible Copy
{
  for (const group of STEP_1_GARMENT_CATEGORY_GROUPS) {
    assert.doesNotMatch(group.title, /kaftan/i);
    assert.doesNotMatch(group.title, /knicker/i);
    assert.doesNotMatch(group.helper, /kaftan/i);
    assert.doesNotMatch(group.helper, /knicker/i);
    if (group.subGroups) {
      for (const sub of group.subGroups) {
        assert.doesNotMatch(sub.title, /kaftan/i);
        assert.doesNotMatch(sub.title, /knicker/i);
        assert.doesNotMatch(sub.helper, /kaftan/i);
        assert.doesNotMatch(sub.helper, /knicker/i);
      }
    }
  }
  for (const bundle of SUIT_STEP1_BUNDLES) {
    assert.doesNotMatch(bundle.label, /kaftan/i);
    assert.doesNotMatch(bundle.label, /knicker/i);
  }
  for (const setItem of SUIT_STEP1_ALL_QUICK_ADD_SETS) {
    assert.doesNotMatch(setItem.label, /kaftan/i);
    assert.doesNotMatch(setItem.label, /knicker/i);
    assert.doesNotMatch(setItem.summary, /kaftan/i);
    assert.doesNotMatch(setItem.summary, /knicker/i);
  }
  for (const preset of STEP_1_GARMENT_CARD_PRESETS) {
    assert.doesNotMatch(preset.label, /kaftan/i);
    assert.doesNotMatch(preset.label, /knicker/i);
  }

  console.log("PASS: 6. Zero Kaftan / Knicker Visible Copy");
}

console.log("\nALL Revised Phase 3 Male & Female Suit tests PASSED successfully!");
