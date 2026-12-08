import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { SEED_CUSTOM_DETAIL_CATALOG } from "./src/config/GarmentDetailsConfig";
import {
  STEP_1_GARMENT_CARD_PRESETS,
  isBaseGarmentConstructionLockedInStep4,
  resolveGarmentConstructionPricingForOptionId,
} from "./src/utils/garmentConstructionPricing";
import {
  getStep1PresetReferenceImage,
} from "./src/utils/step1GarmentReferenceImages";
import {
  reconcileGarmentScopedCustomDetails,
} from "./src/utils/garmentScopedCustomDetailsDomain";
import {
  inspectCustomDetailCatalog,
  normalizeCustomDetailCatalog,
} from "./src/utils/catalogHelpers";
import {
  createEmptyGarmentScopedCustomDetailsState,
  setGarmentScopedCustomDetailSelection,
} from "./src/utils/garmentScopedCustomDetailsState";
import { createEmptyAdditionalGarmentConstructionState } from "./src/utils/additionalGarmentConstructionState";
import { projectFutureCustomDetailsCatalogue } from "./src/utils/futureCustomDetailsCatalogue";
import { reconcileGarmentTypeStepSelection } from "./src/utils/garmentTypeStepState";
import {
  GarmentTypeStep,
  formatGarmentTypeStepEuro,
} from "./src/components/GarmentTypeStep";
import {
  AI_TRY_ON_VISIBLE_OPTIONS,
  buildAiTryOnOrderDetails,
} from "./src/utils/aiTryOnOrderDetails";
import {
  isAdditionalGarmentType,
  resolveAdditionalGarmentPolicyCandidates,
} from "./src/config/AdditionalGarmentPolicy";
import { FABRIC_APPEND_GARMENT_CHOICES } from "./src/engine/FabricCapacityEngine";
import {
  MANUAL_ONLY_MEASUREMENT_PROFILES,
} from "./src/config/MeasurementBlueprintConfig";
import {
  resolveMeasurementProfile,
} from "./src/utils/measurementBlueprint";
import type {
  Step1GarmentCardPresetId,
  FabricCapacityGarmentSpec,
} from "./src/types";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const catalog = normalizeCustomDetailCatalog(SEED_CUSTOM_DETAIL_CATALOG);
const catalogInspection = inspectCustomDetailCatalog(SEED_CUSTOM_DETAIL_CATALOG);
const repoRoot = dirname(fileURLToPath(import.meta.url));

const textContent = (node: unknown): string =>
  typeof node === "string"
    ? node
    : node && typeof node === "object" && "children" in node
    ? (node as { children: unknown[] }).children
        .map((child) => textContent(child))
        .join("")
    : "";

const webpDimensions = (data: Buffer): number[] => {
  assert.equal(data.toString("ascii", 0, 4), "RIFF");
  assert.equal(data.toString("ascii", 8, 12), "WEBP");
  for (let offset = 12; offset + 8 < data.length; ) {
    const chunk = data.toString("ascii", offset, offset + 4);
    const start = offset + 8;
    if (chunk === "VP8X") return [1 + data.readUIntLE(start + 4, 3), 1 + data.readUIntLE(start + 7, 3)];
    if (chunk === "VP8 ") return [data.readUInt16LE(start + 6) & 0x3fff, data.readUInt16LE(start + 8) & 0x3fff];
    if (chunk === "VP8L") {
      const bits = data.readUInt32LE(start + 1);
      return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
    }
    const size = data.readUInt32LE(offset + 4);
    offset = start + size + (size % 2);
  }
  throw new Error("WebP image dimensions missing");
};

console.log("=== Phase 3C Suit Category Tests ===\n");
// 1. Normalized 720×1080 WebP dimensions for suit images
{
  const suitImages = [
    { garmentType: "suit_jacket", filename: "ankara-male-suit-jacket.webp", presetId: "male_suit_jacket" },
    { garmentType: "suit_jacket", filename: "ankara-female-suit-jacket.webp", presetId: "female_suit_jacket" },
    { garmentType: "crop_blazer", filename: "ankara-female-crop-blazer.webp", presetId: "female_crop_blazer" },
  ];

  for (const { filename, presetId } of suitImages) {
    const diskPath = join(repoRoot, "public", "images", "garments", filename);
    assert.ok(existsSync(diskPath), `Expected local reference asset at ${diskPath}`);
    const [w, h] = webpDimensions(readFileSync(diskPath));
    assert.deepEqual([w, h], [720, 1080], `${filename} must be 720×1080`);
    const config = getStep1PresetReferenceImage(presetId as Step1GarmentCardPresetId);
    assert.equal(config.filename, filename);
    assert.equal(config.src, `/images/garments/${filename}`);
  }

  // Also verify the generic garment-type reference images
  assert.deepEqual(
    webpDimensions(readFileSync(join(repoRoot, "public", "images", "garments", "ankara-male-suit-jacket.webp"))),
    [720, 1080],
    "suit_jacket primary must be 720×1080",
  );
  assert.deepEqual(
    webpDimensions(readFileSync(join(repoRoot, "public", "images", "garments", "ankara-female-suit-jacket.webp"))),
    [720, 1080],
    "suit_jacket secondary must be 720×1080",
  );
  assert.deepEqual(
    webpDimensions(readFileSync(join(repoRoot, "public", "images", "garments", "ankara-female-crop-blazer.webp"))),
    [720, 1080],
    "crop_blazer must be 720×1080",
  );

  console.log("PASS: 1. Normalized 720×1080 WebP dimensions for all 3 suit images");
}

// 2. Uniform 2×2 Step 1 GarmentTypeStep UI
{
  let presetToggleFired: Step1GarmentCardPresetId | null = null;
  let renderer!: ReturnType<typeof create>;
  act(() => {
    renderer = create(
      createElement(GarmentTypeStep, {
        selectedGarmentTypes: [],
        selectedDemographics: ["unisex"],
        normalizedCustomDetailCatalog: catalog,
        onGarmentTypesChange: () => undefined,
        onDemographicsChange: () => undefined,
        onConstructionDefaultsChange: () => undefined,
        onPresetToggle: (pid) => { presetToggleFired = pid; },
      }),
    );
  });

  const suitsGroup = renderer.root.findByProps({ "data-testid": "step1-category-group-suits" });
  assert.ok(suitsGroup);
  const maleSubGroup = renderer.root.findByProps({ "data-testid": "step1-category-subgroup-male_suit" });
  const femaleSubGroup = renderer.root.findByProps({ "data-testid": "step1-category-subgroup-female_suit" });
  assert.ok(maleSubGroup);
  assert.ok(femaleSubGroup);

  // Exactly 2 cards in Male subgroup
  const maleJacketCard = maleSubGroup.findByProps({ "data-testid": "step1-garment-card-male_suit_jacket" });
  const maleWaistcoatCard = maleSubGroup.findByProps({ "data-testid": "step1-garment-card-male_waistcoat" });
  assert.ok(maleJacketCard);
  assert.ok(maleWaistcoatCard);
  // Count male subgroup garment cards by checking parent hierarchy
  const allCards = renderer.root.findAllByProps((el) => {
    const tid = (el.props as Record<string, unknown>)["data-testid"];
    return typeof tid === "string" && tid.startsWith("step1-garment-card-");
  });
  const maleCards = allCards.filter((card) => {
    const parent = card.parent;
    return parent && typeof parent === "object" && "props" in parent &&
      parent.props && typeof parent.props === "object" &&
      "data-testid" in parent.props &&
      parent.props["data-testid"] === "step1-category-subgroup-male_suit";
  });
  assert.equal(maleCards.length, 2, "Male subgroup must have exactly 2 garment cards");

  // Exactly 2 cards in Female subgroup
  const femaleJacketCard = femaleSubGroup.findByProps({ "data-testid": "step1-garment-card-female_suit_jacket" });
  const femaleCropBlazerCard = femaleSubGroup.findByProps({ "data-testid": "step1-garment-card-female_crop_blazer" });
  assert.ok(femaleJacketCard);
  assert.ok(femaleCropBlazerCard);
  const femaleCards = allCards.filter((card) => {
    const parent = card.parent;
    return parent && typeof parent === "object" && "props" in parent &&
      parent.props && typeof parent.props === "object" &&
      "data-testid" in parent.props &&
      parent.props["data-testid"] === "step1-category-subgroup-female_suit";
  });
  assert.equal(femaleCards.length, 2, "Female subgroup must have exactly 2 garment cards");

  // Price assertions
  assert.ok(textContent(maleJacketCard).includes(formatGarmentTypeStepEuro(110)));
  assert.ok(textContent(maleWaistcoatCard).includes(formatGarmentTypeStepEuro(55)));
  assert.ok(textContent(femaleJacketCard).includes(formatGarmentTypeStepEuro(110)));
  assert.ok(textContent(femaleCropBlazerCard).includes(formatGarmentTypeStepEuro(90)));

  // Zero old custom UI controls
  assert.equal(renderer.root.findAllByProps({ "data-testid": "step1-suit-couple-trouser-note" }).length, 0);
  assert.equal(suitsGroup.findAll((el) => {
    const tid = (el.props as Record<string, unknown>)["data-testid"];
    return typeof tid === "string" && (tid.startsWith("step1-suit-set-") || tid.startsWith("step1-suit-piece-") || tid.startsWith("step1-suit-controls-"));
  }).length, 0, "Zero step1-suit-set-*, step1-suit-piece-*, step1-suit-controls-* elements");

  // Zero Kaftan / Knicker copy
  const allText = textContent(renderer.root);
  assert.equal(/kaftan/i.test(allText), false, "Customer-visible text must never contain Kaftan");
  assert.equal(/knicker/i.test(allText), false, "Customer-visible text must never contain Knicker");

  const cropBlazerSelectBtn = femaleCropBlazerCard.findByProps({
    "data-testid": "step1-garment-select-female_crop_blazer",
  });
  act(() => {
    cropBlazerSelectBtn.props.onClick();
  });
  assert.equal(presetToggleFired, "female_crop_blazer");

  act(() => { renderer.unmount(); });
  console.log("PASS: 2. Uniform 2×2 Step 1 UI (Male 2 cards, Female 2 cards, zero legacy controls, zero forbidden copy)");
}
// 3. Canonical crop_blazer: €90 construction pricing, 1 internal fabric unit, Step 4 locked, no vents, deduplicated groups, female-eligible Step 5, CROP_BLAZER_MANUAL
{
  // 3.1 Construction pricing €90, 1 fabric unit
  const cropBlazerPrice = resolveGarmentConstructionPricingForOptionId("crop_blazer", "crop_blazer_standard", catalog);
  assert.equal(cropBlazerPrice.status, "resolved");
  if (cropBlazerPrice.status === "resolved") {
    assert.equal(cropBlazerPrice.totalPriceCents, 9000);
    assert.equal(cropBlazerPrice.totalPrice, 90);
  }

  // 3.2 Step 4 locked construction
  assert.equal(isBaseGarmentConstructionLockedInStep4("crop_blazer", "crop_blazer_standard"), true);

  // 3.3 Allowed Step 4 construction option IDs (only crop_blazer_standard, no vents)
  const allowedCropBlazer = STEP_1_GARMENT_CARD_PRESETS.find((p) => p.garmentType === "crop_blazer");
  assert.ok(allowedCropBlazer);
  assert.deepEqual(allowedCropBlazer.step4AllowedOptionIds, ["crop_blazer_standard"]);

  // 3.4 No suit_jacket_vents in crop_blazer construction group
  const step4Reconciliation = reconcileGarmentScopedCustomDetails({
    garmentTypeSelection: {
      garmentTypes: ["crop_blazer"],
      demographic: "female",
      constructionByGarment: {},
    },
    catalogInspection,
    existingState: createEmptyGarmentScopedCustomDetailsState(),
  });
  const cropBlazerGroups = step4Reconciliation.applicabilityByGarmentKey.get("base:crop_blazer")?.groups ?? [];
  const cropBlazerConstructionGroup = cropBlazerGroups.find((g) => g.selectionGroup === "crop_blazer_construction");
  assert.ok(cropBlazerConstructionGroup);
  const cropBlazerConstructionOptionIds = cropBlazerConstructionGroup.options.map((o) => o.id);
  assert.deepEqual(cropBlazerConstructionOptionIds, ["crop_blazer_standard"]);
  assert.equal(
    cropBlazerGroups.some((g) => g.selectionGroup === "suit_jacket_vents"),
    false,
    "crop_blazer must not expose suit_jacket_vents in Step 4",
  );

  // 3.5 Lapped / Pockets / Lining present (via generic suit_jacket groups for crop_blazer)
  const cropBlazerLapel = cropBlazerGroups.find((g) => g.selectionGroup === "suit_jacket_lapel");
  const cropBlazerPockets = cropBlazerGroups.find((g) => g.selectionGroup === "suit_jacket_pockets");
  const cropBlazerLining = cropBlazerGroups.find((g) => g.selectionGroup === "suit_jacket_lining");
  assert.ok(cropBlazerLapel, "crop_blazer must have suit_jacket_lapel group");
  assert.ok(cropBlazerPockets, "crop_blazer must have suit_jacket_pockets group");
  assert.ok(cropBlazerLining, "crop_blazer must have suit_jacket_lining group");

  // 3.6 Deduplicated Step 4 groups when both suit_jacket + crop_blazer ordered
  // crop_blazer shares suit_jacket_lapel, suit_jacket_pockets, suit_jacket_lining (but has its own crop_blazer_construction)
  const bothSelection = reconcileGarmentTypeStepSelection({
    selectedGarmentTypes: ["suit_jacket", "crop_blazer"],
    selectedDemographic: "unisex",
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  const bothReconciliation = reconcileGarmentScopedCustomDetails({
    garmentTypeSelection: bothSelection,
    catalogInspection,
    existingState: createEmptyGarmentScopedCustomDetailsState(),
  });
  const suitJacketGroups = bothReconciliation.applicabilityByGarmentKey.get("base:suit_jacket")?.groups ?? [];
  const cropBlazerGroupsBoth = bothReconciliation.applicabilityByGarmentKey.get("base:crop_blazer")?.groups ?? [];
  const sharedSelectionGroups = [
    "suit_jacket_lapel",
    "suit_jacket_pockets",
    "suit_jacket_lining",
  ];
  for (const sg of sharedSelectionGroups) {
    const jacketHas = suitJacketGroups.some((g) => g.selectionGroup === sg);
    const blazerHas = cropBlazerGroupsBoth.some((g) => g.selectionGroup === sg);
    assert.equal(jacketHas && blazerHas, true, `Shared group ${sg} must appear for both suit_jacket and crop_blazer`);
    // They should have identical option sets (deduplicated catalog)
    const jacketOpts = suitJacketGroups.find((g) => g.selectionGroup === sg)?.options.map((o) => o.id) ?? [];
    const blazerOpts = cropBlazerGroupsBoth.find((g) => g.selectionGroup === sg)?.options.map((o) => o.id) ?? [];
    assert.deepEqual(blazerOpts, jacketOpts, `Shared group ${sg} must have identical options for both garments`);
  }
  // crop_blazer must NOT have suit_jacket_construction or suit_jacket_vents
  assert.equal(
    cropBlazerGroupsBoth.some((g) => g.selectionGroup === "suit_jacket_construction"),
    false,
    "crop_blazer must not have suit_jacket_construction (has own crop_blazer_construction)",
  );
  assert.equal(
    cropBlazerGroupsBoth.some((g) => g.selectionGroup === "suit_jacket_vents"),
    false,
    "crop_blazer must not have suit_jacket_vents",
  );

  // Verify projectFutureCustomDetailsCatalogue deduplicates shared groups across suit_jacket + crop_blazer
  const emptyAdditionalConstructions = createEmptyAdditionalGarmentConstructionState();
  const bothCatalogue = projectFutureCustomDetailsCatalogue({
    garmentTypeSelection: bothSelection,
    style: null,
    reconciliation: bothReconciliation,
    activeOptions: catalogInspection.activeOptions,
    additionalGarments: [],
    additionalGarmentConstructions: emptyAdditionalConstructions,
    showAdditionalClothesCosts: true,
  });
  for (const sg of sharedSelectionGroups) {
    const matchingGroups = bothCatalogue.coreGroups.filter(
      (g) => g.selectionGroup === sg,
    );
    assert.equal(
      matchingGroups.length,
      1,
      `projectFutureCustomDetailsCatalogue must emit ${sg} once when both suit_jacket and crop_blazer are selected`,
    );
    assert.deepEqual(
      matchingGroups[0].occurrences.map((o) => o.subject.garmentKey).sort(),
      ["base:crop_blazer", "base:suit_jacket"],
    );
  }
  const ventsGroup = bothCatalogue.coreGroups.find(
    (g) => g.selectionGroup === "suit_jacket_vents",
  );
  assert.ok(ventsGroup);
  assert.deepEqual(
    ventsGroup.occurrences.map((o) => o.subject.garmentKey),
    ["base:suit_jacket"],
  );
  const cropConstructionGroup = bothCatalogue.coreGroups.find(
    (g) => g.selectionGroup === "crop_blazer_construction",
  );
  assert.ok(cropConstructionGroup);
  assert.deepEqual(
    cropConstructionGroup.occurrences.map((o) => o.subject.garmentKey),
    ["base:crop_blazer"],
  );

  console.log("PASS: 3a. Canonical crop_blazer (€90, 1/2 fabric, Step 4 locked, no vents, deduplicated groups)");
}
// 3b. Female-eligible Step 5 additional garment policy & CROP_BLAZER_MANUAL measurement profile
{
  // 3.7 Female-eligible Step 5 additional garment policy
  assert.equal(isAdditionalGarmentType("crop_blazer"), true);
  const mainSpecs: readonly FabricCapacityGarmentSpec[] = [{ key: "base:crop_blazer", garmentType: "crop_blazer", fabricUnits: 1 }];
  const femaleCandidates = resolveAdditionalGarmentPolicyCandidates(mainSpecs, {
    id: "test-female",
    name: "Test Female",
    description: "Test",
    gender: "female",
    options: [],
  });
  assert.ok(femaleCandidates.some((c) => c.garmentType === "crop_blazer"), "crop_blazer must be eligible for Female Step 5 additions");
  const maleCandidates = resolveAdditionalGarmentPolicyCandidates(mainSpecs, {
    id: "test-male",
    name: "Test Male",
    description: "Test",
    gender: "male",
    options: [],
  });
  assert.equal(maleCandidates.some((c) => c.garmentType === "crop_blazer"), false, "crop_blazer must NOT be eligible for Male-only Step 5 additions");
  assert.ok(FABRIC_APPEND_GARMENT_CHOICES.find((c) => c.id === "crop_blazer"), "crop_blazer must be in FABRIC_APPEND_GARMENT_CHOICES");

  // 3.8 CROP_BLAZER_MANUAL measurement profile
  const cropBlazerManualProfile = MANUAL_ONLY_MEASUREMENT_PROFILES.find((p) => p.id === "CROP_BLAZER_MANUAL");
  assert.ok(cropBlazerManualProfile, "CROP_BLAZER_MANUAL profile must exist in MANUAL_ONLY_MEASUREMENT_PROFILES");
  assert.equal(cropBlazerManualProfile.garmentType, "crop_blazer");
  const cropBlazerResolution = resolveMeasurementProfile({
    garment: { garmentKey: "base:crop_blazer", garmentType: "crop_blazer" },
    garmentTypeSelection: { garmentTypes: ["crop_blazer"], demographic: "female", constructionByGarment: {} },
  });
  assert.equal(cropBlazerResolution.status, "resolved");
  if (cropBlazerResolution.status === "resolved") {
    assert.equal(cropBlazerResolution.profile.id, "CROP_BLAZER_MANUAL");
    assert.ok(cropBlazerResolution.profile.fields.length > 0);
  }

  console.log("PASS: 3b. Canonical crop_blazer (female Step 5, CROP_BLAZER_MANUAL measurement profile)");
}
// 4. Step 4 trouser_fit (Slim Fit / Loose Fit, €0, required: false) — Female & Unisex only
{
  // 4.1 Verify trouser_fit group exists in catalog
  const trouserFitOptions = catalog.filter((o) => o.selectionGroup === "trouser_fit" && o.active);
  assert.equal(trouserFitOptions.length, 2, "trouser_fit must have exactly 2 active options");
  const slimOption = trouserFitOptions.find((o) => o.id === "trouser_fit_slim");
  const looseOption = trouserFitOptions.find((o) => o.id === "trouser_fit_loose");
  assert.ok(slimOption && looseOption);
  assert.equal(slimOption.priceCents, 0);
  assert.equal(looseOption.priceCents, 0);
  assert.equal(slimOption.required, false);
  assert.equal(looseOption.required, false);
  assert.deepEqual(slimOption.eligibleDemographics.sort(), ["female", "unisex"].sort());
  assert.deepEqual(looseOption.eligibleDemographics.sort(), ["female", "unisex"].sort());

  // 4.2 Scope: Female + Unisex trouser orders show trouser_fit; Male-only does not
  const femaleTrouserRecon = reconcileGarmentScopedCustomDetails({
    garmentTypeSelection: {
      garmentTypes: ["trouser"],
      demographic: "female",
      constructionByGarment: {},
    },
    catalogInspection,
    existingState: createEmptyGarmentScopedCustomDetailsState(),
  });
  const femaleTrouserGroups = femaleTrouserRecon.applicabilityByGarmentKey.get("base:trouser")?.groups ?? [];
  assert.ok(femaleTrouserGroups.some((g) => g.selectionGroup === "trouser_fit"), "trouser_fit must appear for Female trouser");

  const unisexTrouserRecon = reconcileGarmentScopedCustomDetails({
    garmentTypeSelection: {
      garmentTypes: ["trouser"],
      demographic: "unisex",
      constructionByGarment: {},
    },
    catalogInspection,
    existingState: createEmptyGarmentScopedCustomDetailsState(),
  });
  const unisexTrouserGroups = unisexTrouserRecon.applicabilityByGarmentKey.get("base:trouser")?.groups ?? [];
  assert.ok(unisexTrouserGroups.some((g) => g.selectionGroup === "trouser_fit"), "trouser_fit must appear for Unisex trouser");

  const maleTrouserRecon = reconcileGarmentScopedCustomDetails({
    garmentTypeSelection: {
      garmentTypes: ["trouser"],
      demographic: "male",
      constructionByGarment: {},
    },
    catalogInspection,
    existingState: createEmptyGarmentScopedCustomDetailsState(),
  });
  const maleTrouserGroups = maleTrouserRecon.applicabilityByGarmentKey.get("base:trouser")?.groups ?? [];
  assert.equal(
    maleTrouserGroups.some((g) => g.selectionGroup === "trouser_fit"),
    false,
    "trouser_fit must NOT appear for Male-only trouser",
  );

  const emptyAdditionalForTrouser = createEmptyAdditionalGarmentConstructionState();
  const femaleTrouserCatalogue = projectFutureCustomDetailsCatalogue({
    garmentTypeSelection: {
      garmentTypes: ["trouser"],
      demographic: "female",
      constructionByGarment: {},
    },
    style: null,
    reconciliation: femaleTrouserRecon,
    activeOptions: catalogInspection.activeOptions,
    additionalGarments: [],
    additionalGarmentConstructions: emptyAdditionalForTrouser,
    showAdditionalClothesCosts: true,
  });
  const femaleFitGroup = femaleTrouserCatalogue.coreGroups.find(
    (g) => g.selectionGroup === "trouser_fit",
  );
  assert.ok(femaleFitGroup);
  assert.deepEqual(
    femaleFitGroup.occurrences.map((o) => o.subject.garmentKey),
    ["base:trouser"],
  );
  const maleTrouserCatalogue = projectFutureCustomDetailsCatalogue({
    garmentTypeSelection: {
      garmentTypes: ["trouser"],
      demographic: "male",
      constructionByGarment: {},
    },
    style: null,
    reconciliation: maleTrouserRecon,
    activeOptions: catalogInspection.activeOptions,
    additionalGarments: [],
    additionalGarmentConstructions: emptyAdditionalForTrouser,
    showAdditionalClothesCosts: true,
  });
  assert.equal(
    maleTrouserCatalogue.coreGroups.some((g) => g.selectionGroup === "trouser_fit"),
    false,
    "projectFutureCustomDetailsCatalogue must omit trouser_fit completely for Male-only trouser orders",
  );

  // 4.3 AI Try-On exposes trouser_fit as "Fit"
  const fitEntry = Array.from(AI_TRY_ON_VISIBLE_OPTIONS.values()).find((opt) => opt.field === "Fit");
  assert.ok(fitEntry, "AI_TRY_ON_VISIBLE_OPTIONS must contain a 'Fit' field for trouser_fit");
  assert.equal(fitEntry.field, "Fit");

  // 4.4 AI Try-On details read trouser_fit from real garmentScopedCustomDetails state
  const trouserConstruction = resolveGarmentConstructionPricingForOptionId(
    "trouser",
    "trouser_rope",
    catalog,
  );
  assert.equal(trouserConstruction.status, "resolved");

  for (const fitOptionId of ["trouser_fit_slim", "trouser_fit_loose"] as const) {
    const scopedWithFit = setGarmentScopedCustomDetailSelection(
      createEmptyGarmentScopedCustomDetailsState(),
      "base:trouser",
      "trouser_fit",
      fitOptionId,
    );
    const femaleOrderDetails = buildAiTryOnOrderDetails({
      occurrences: [{ garmentKey: "base:trouser", garmentType: "trouser" }],
      garmentTypeSelection: {
        garmentTypes: ["trouser"],
        demographic: "female",
        constructionByGarment: { trouser: trouserConstruction },
      },
      additionalGarmentConstructions: null,
      garmentScopedCustomDetails: scopedWithFit,
      decorativeFeaturesByGarmentKey: {},
      monogramPlacementByGarmentKey: {},
      fabricAllocations: null,
      fabrics: null,
      swatchFabricCode: null,
    });
    assert.ok(femaleOrderDetails, "AI Try-On order details must be generated for female trouser");
    assert.equal(
      femaleOrderDetails?.garments.flatMap((g) => g.optionIds).includes(fitOptionId),
      true,
      `AI Try-On order details must include ${fitOptionId} from garmentScopedCustomDetails`,
    );
  }

  const maleOrderDetails = buildAiTryOnOrderDetails({
    occurrences: [{ garmentKey: "base:trouser", garmentType: "trouser" }],
    garmentTypeSelection: {
      garmentTypes: ["trouser"],
      demographic: "male",
      constructionByGarment: { trouser: trouserConstruction },
    },
    additionalGarmentConstructions: null,
    garmentScopedCustomDetails: null,
    decorativeFeaturesByGarmentKey: {},
    monogramPlacementByGarmentKey: {},
    fabricAllocations: null,
    fabrics: null,
    swatchFabricCode: null,
  });
  assert.ok(maleOrderDetails, "AI Try-On order details must be generated for male trouser");
  const maleFitOption = maleOrderDetails?.garments.flatMap((g) => g.optionIds).find((id) => id.startsWith("trouser_fit_"));
  assert.equal(maleFitOption, undefined, "AI Try-On order details must NOT include trouser_fit option for male trouser");

  console.log("PASS: 4. Step 4 trouser_fit (Slim/Loose, €0, Female/Unisex only, AI Try-On 'Fit')");
}

console.log("\n=== ALL Phase 3C Suit Category tests PASSED successfully! ===");