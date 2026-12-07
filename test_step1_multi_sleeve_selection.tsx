import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { act, create, type ReactTestInstance } from "react-test-renderer";
import { SEED_CUSTOM_DETAIL_CATALOG } from "./src/config/GarmentDetailsConfig";
import { BATCH_MINIMUM_GARMENTS } from "./src/utils/shippingPricing";
import { FabricAllocationStateEngine } from "./src/engine/FabricAllocationStateEngine";
import type {
  BusinessSettings,
  Fabric,
  GarmentTypeStepSelection,
  GuestDesignDraft,
  StyleCategory,
} from "./src/types";
import { GarmentTypeStep, getGarmentTypeStepPresentation } from "./src/components/GarmentTypeStep";
import { DormantFutureCustomDetailsStep } from "./src/components/DormantFutureCustomDetailsStep";
import { DormantFutureFabricStep } from "./src/components/DormantFutureFabricStep";
import { Step1FabricAssignmentDialog } from "./src/components/Step1FabricAssignmentDialog";
import { buildStep1FabricAssignmentCandidates } from "./src/utils/step1FabricAssignmentPopup";
import { inspectCustomDetailCatalog, normalizeCustomDetailCatalog } from "./src/utils/catalogHelpers";
import {
  STEP_1_GARMENT_CARD_PRESETS,
  STEP_1_GARMENT_CATEGORY_GROUPS,
  resolveGarmentConstructionPricingForOptionId,
} from "./src/utils/garmentConstructionPricing";
import {
  getBaseConstructionForGarmentKey,
  getSelectedStep1PresetIds,
  getStep1BaseGarmentSpecs,
  parseBaseGarmentTypeFromKey,
  parseBasePresetIdFromKey,
  resolveStep1SiblingSleeveDisplayLabel,
} from "./src/utils/garmentLengthVariant";
import {
  inspectPersistedGarmentTypeStepSelection,
  normalizePersistedGarmentTypeStepSelection,
  reconcileGarmentTypeStepSelection,
  reconcileGuestDesignDraftGarmentTypeSelection,
  selectStep1GarmentCardPreset,
  updateStep1BaseConstructionForGarmentKey,
  validateGarmentTypeStepSelectionForStorage,
} from "./src/utils/garmentTypeStepState";
import {
  DESIGN_STUDIO_TEN_STAGE_SCHEMA_VERSION,
} from "./src/utils/designSourceJourney";
import {
  FUTURE_DESIGN_STUDIO_DRAFT_V1_NAMESPACE,
  createDesignStudioDraftRepository,
} from "./src/utils/designStudioDraftPersistence";
import { getGarmentTypeStageCompletion } from "./src/utils/designStudioJourneyMode";
import {
  assignFutureFabricToGarment,
  getFutureFabricAssignmentTargets,
  getFutureFabricCapacityComposition,
  getFutureFabricStageCompletion,
  getGarmentTypeStepSelectedFabricQuantity,
  isFutureFabricStep1BulkAssignment,
  reconcileFutureFabricAllocationState,
} from "./src/utils/designStudioFutureFabricStage";
import {
  buildAuthoritativePhysicalOccurrences,
  createCatalogDesignSource,
  resolveAuthoritativePhysicalOrder,
} from "./src/utils/designSourceState";
import {
  reconcileFutureDesignStyleSelection,
  resolveFutureDesignStyleCompatibility,
} from "./src/utils/designStudioFutureDesignStyle";
import { resolveLockedGarmentConstructionBridge } from "./src/utils/garmentConstructionCustomDetails";
import {
  calculateGarmentScopedCustomDetailsPricing,
  reconcileGarmentScopedCustomDetails,
  reconcileGarmentScopedPersonalizedInputs,
  resolveFutureCustomDetailPhysicalSubjects,
  validateGarmentScopedCustomDetailsCompletion,
} from "./src/utils/garmentScopedCustomDetailsDomain";
import {
  createEmptyGarmentScopedCustomDetailsState,
  setGarmentScopedCustomDetailSelection,
} from "./src/utils/garmentScopedCustomDetailsState";
import { createEmptyGarmentScopedCustomDetailInputs } from "./src/utils/garmentScopedCustomDetailInputsState";
import { projectFutureCustomDetailsCatalogue } from "./src/utils/futureCustomDetailsCatalogue";
import {
  createEmptyFutureMeasurementState,
  getEnteredMeasurementValue,
  getMeasurementPhysicalGarments,
  planMeasurementRequirements,
  reconcileFutureMeasurementState,
  resolveMeasurementProfile,
  setFutureMeasurementInput,
  setFutureMeasurementRoute,
} from "./src/utils/measurementBlueprint";
import { buildAiTryOnOrderDetails } from "./src/utils/aiTryOnOrderDetails";
import { createAiTryOnVisualInputFingerprint } from "./src/utils/aiTryOnWorkflow";
import { calculateDesignPricing } from "./src/utils/designPricing";
import { projectCustomerGarmentConstructionBreakdown } from "./src/utils/designPriceBreakdownPresentation";
import { resolveFabricAllocationMaterialPricing } from "./src/utils/fabricAllocationPricing";
import {
  createEmptyFutureShippingState,
  reconcileFutureShippingState,
} from "./src/utils/designStudioFutureShipping";
import { projectFutureDesignStudioSummary } from "./src/utils/designStudioFutureSummary";
import {
  buildFutureOrderCandidateV2,
  type FutureOrderCandidateBuildInput,
} from "./src/utils/futureOrderCandidate";
import { quoteFutureOrderPayableTotal } from "./src/utils/futureOrderPayableTotal";
import { createEmptyAdditionalGarmentConstructionState } from "./src/utils/additionalGarmentConstructionState";
import {
  removeFuturePhysicalGarmentOccurrence,
  resolveFuturePhysicalGarmentRemovalAuthority,
} from "./src/utils/midProcessGarmentRemoval";
import {
  addWearer,
  assignGarmentToWearer,
  createEmptyWearerOrder,
  planWearerOrderMeasurements,
  reconcileWearerOrder,
  setWearerFitContext,
} from "./src/utils/wearerOrder";
import {
  resolveDraftAutosaveFabricAllocations,
  resolveDraftHydrationAllocations,
} from "./src/utils/fabricAllocationPersistence";
import { projectTailoringMeasurementReadout } from "./src/utils/tailoringMeasurementProjection";
import { createDesignStyleStepTestModel } from "./testing/designStyleStepFixtures";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const catalog = normalizeCustomDetailCatalog(SEED_CUSTOM_DETAIL_CATALOG);
const catalogInspection = inspectCustomDetailCatalog(SEED_CUSTOM_DETAIL_CATALOG);

const textContent = (node: ReactTestInstance): string =>
  node.children
    .map((child) => (typeof child === "string" ? child : textContent(child)))
    .join("");

const fabrics: Fabric[] = [
  {
    id: "fab-a",
    code: "FAB-A",
    name: "Royal Emerald Ankara",
    description: "Emerald test fabric",
    color: "Green",
    colorHex: "#0A4A33",
    priceMultiplier: 1,
    price: 20,
    stockStatus: "IN_STOCK",
    category: "HiTarget Ankara",
  },
  {
    id: "fab-b",
    code: "FAB-B",
    name: "Heritage Gold Ankara",
    description: "Gold test fabric",
    color: "Gold",
    colorHex: "#B99132",
    priceMultiplier: 1,
    price: 25,
    stockStatus: "IN_STOCK",
    category: "HiTarget Ankara",
  },
];

const businessSettings = {
  pricingSettings: {
    depositPercentage: 50,
    balancePercentage: 50,
    currency: "EUR",
    vatTaxPercentage: 7.5,
    discountRulesEnabled: false,
    standardAccessoryCharge: 10,
  },
} as BusinessSettings;

const shirtStyle = {
  id: "style-classic-shirt",
  name: "Classic Ankara Shirt",
  category: "Shirts",
  gender: "male",
  targetDemographic: "male",
  active: true,
  fabricCapacityComposition: [
    { key: "base:shirt", garmentType: "shirt", fabricUnits: 1 },
  ],
  designStyleAuthority: {
    schemaVersion: 1,
    eligibility: {
      garmentTypes: ["shirt"],
      demographics: ["male", "unisex"],
      adaptability: { mode: "exact_only", garmentTypes: [], demographics: [] },
    },
    referenceComposition: {
      status: "known",
      garmentTypes: ["shirt"],
    },
  },
} as unknown as StyleCategory;

// =============================================================================
// 1. All 20 cards additive selection, key uniqueness, Step 1 totals & Private Batch < 10
// =============================================================================
{
  let selection: GarmentTypeStepSelection = reconcileGarmentTypeStepSelection({
    selectedGarmentTypes: [],
    selectedDemographics: ["unisex"],
    normalizedCustomDetailCatalog: catalog,
  }).selection;

  let expectedSubtotalCents = 0;
  for (const preset of STEP_1_GARMENT_CARD_PRESETS) {
    selection = selectStep1GarmentCardPreset({
      currentSelection: selection,
      presetId: preset.id,
      normalizedCustomDetailCatalog: catalog,
    }).selection;
    const price = resolveGarmentConstructionPricingForOptionId(
      preset.garmentType,
      preset.optionId,
      catalog,
    );
    assert.equal(price.status, "resolved", `Preset ${preset.id} must resolve`);
    if (price.status === "resolved") {
      expectedSubtotalCents += price.totalPriceCents;
    }
  }

  assert.equal(selection.selectedPresetIds?.length, 21, "All 21 Step 1 presets can be selected simultaneously");
  assert.equal(selection.garmentTypes.length, 11, "garmentTypes stays deduplicated across 11 canonical customer types");
  const allSpecs = getStep1BaseGarmentSpecs(selection);
  assert.equal(allSpecs.length, 21, "getStep1BaseGarmentSpecs emits all 21 occurrences");
  assert.equal(
    new Set(allSpecs.map((spec) => spec.key)).size,
    21,
    "All 21 Step 1 occurrences have distinct keys",
  );
  assert.equal(
    allSpecs.filter((spec) => spec.key.startsWith("base:preset:")).length,
    10,
    "10 non-primary sibling presets receive base:preset:<presetId> keys",
  );
  assert.equal(
    allSpecs.filter((spec) => !spec.key.startsWith("base:preset:")).length,
    11,
    "11 primary cards keep canonical base:<garmentType> keys",
  );

  assert.equal(parseBasePresetIdFromKey("base:preset:shirt_long_sleeve"), "shirt_long_sleeve");
  assert.equal(parseBasePresetIdFromKey("base:shirt"), null);
  assert.equal(parseBaseGarmentTypeFromKey("base:preset:shirt_long_sleeve"), "shirt");
  assert.equal(parseBaseGarmentTypeFromKey("base:preset:full_length_gown_mid_sleeve"), "full_length_gown");
  assert.equal(parseBaseGarmentTypeFromKey("base:shirt"), "shirt");
  assert.equal(parseBaseGarmentTypeFromKey("base:preset"), null);

  const presentation = getGarmentTypeStepPresentation({
    selectedGarmentTypes: selection.garmentTypes,
    selectedConstructionByGarment: selection.constructionByGarment,
    selectedPresetIds: selection.selectedPresetIds,
    selectedConstructionByPresetId: selection.constructionByPresetId,
    selectedBasePresetByGarment: selection.basePresetByGarment,
    normalizedCustomDetailCatalog: catalog,
  });
  assert.equal(presentation.garmentCount, 21, "Step 1 garmentCount counts all 21 selected presets");
  assert.equal(presentation.capacityUnits, 27, "15 x 1 unit + 4 Long Dress x 2 units + 2 Suit Jacket x 2 units = 27 half-fabric units");
  assert.equal(presentation.fabricQuantity, 14, "27 half-fabric units require 14 fabrics");
  assert.equal(
    presentation.constructionSubtotalCents,
    expectedSubtotalCents,
    "Step 1 subtotal sums all 21 exact preset prices without dropping or double-counting",
  );
  assert.equal(getGarmentTypeStageCompletion(selection).isComplete, true);

  // Private Batch < 10 counter reaches 10+ on Step 1 using multi-sleeve cards
  let batchSelection = reconcileGarmentTypeStepSelection({
    selectedGarmentTypes: [],
    selectedDemographics: ["unisex"],
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  const firstTenPresets = STEP_1_GARMENT_CARD_PRESETS.slice(0, BATCH_MINIMUM_GARMENTS);
  firstTenPresets.slice(0, BATCH_MINIMUM_GARMENTS - 1).forEach((preset) => {
    batchSelection = selectStep1GarmentCardPreset({
      currentSelection: batchSelection,
      presetId: preset.id,
      normalizedCustomDetailCatalog: catalog,
    }).selection;
  });
  assert.equal(getStep1BaseGarmentSpecs(batchSelection).length, 9);
  assert.ok(getStep1BaseGarmentSpecs(batchSelection).length < BATCH_MINIMUM_GARMENTS);
  batchSelection = selectStep1GarmentCardPreset({
    currentSelection: batchSelection,
    presetId: firstTenPresets[BATCH_MINIMUM_GARMENTS - 1].id,
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  assert.equal(
    getStep1BaseGarmentSpecs(batchSelection).length,
    BATCH_MINIMUM_GARMENTS,
    "Selecting a 10th multi-sleeve card reaches the Private Batch minimum of 10 garments",
  );

  // Unresolved 2nd sibling blocks Step 1 completion
  const catalogWithoutLongShirt = catalog.filter((option) => option.id !== "shirt_std_midlong");
  const blockedTwoSleeves = reconcileGarmentTypeStepSelection({
    persistedSelection: {
      garmentTypes: ["shirt"],
      selectedPresetIds: ["shirt_short_sleeve", "shirt_long_sleeve"],
      demographic: "male",
      constructionByGarment: {},
      constructionByPresetId: {},
    },
    normalizedCustomDetailCatalog: catalogWithoutLongShirt,
  });
  assert.equal(
    getGarmentTypeStageCompletion(blockedTwoSleeves.selection).isComplete,
    false,
    "Unresolved 2nd sibling sleeve must block Step 1 completion",
  );
  assert.deepEqual(blockedTwoSleeves.unresolvedGarmentTypes, ["shirt"]);
}

// =============================================================================
// 2. Legacy draft hydration & fail-closed persistence (zero destructive autosave)
// =============================================================================
{
  const legacyLongSleeve = resolveGarmentConstructionPricingForOptionId(
    "shirt",
    "shirt_std_midlong",
    catalog,
  );
  const legacyMidDress = resolveGarmentConstructionPricingForOptionId(
    "dress",
    "dress_std_mid",
    catalog,
  );
  const legacyRaw = {
    garmentTypes: ["shirt", "dress"],
    demographic: "female",
    constructionByGarment: {
      shirt: legacyLongSleeve,
      dress: legacyMidDress,
    },
  };
  assert.equal(inspectPersistedGarmentTypeStepSelection(legacyRaw).status, "valid");
  const normalizedLegacy = normalizePersistedGarmentTypeStepSelection(legacyRaw);
  assert.equal(normalizedLegacy.selectedPresetIds, undefined, "Legacy drafts keep selectedPresetIds omitted");
  assert.equal(normalizedLegacy.constructionByPresetId, undefined, "Legacy drafts keep constructionByPresetId omitted");
  const legacySpecs = getStep1BaseGarmentSpecs(normalizedLegacy);
  assert.deepEqual(
    legacySpecs.map((spec) => spec.key),
    ["base:shirt", "base:dress"],
    "Legacy single-sleeve selection still gets canonical base:<garmentType> keys",
  );
  assert.deepEqual(
    getSelectedStep1PresetIds(normalizedLegacy),
    ["shirt_long_sleeve", "dress_mid_sleeve"],
  );
  const legacyShirtConstruction = getBaseConstructionForGarmentKey(
    normalizedLegacy,
    "base:shirt",
  );
  assert.equal(
    legacyShirtConstruction?.status === "resolved"
      ? legacyShirtConstruction.components[0]?.optionId
      : null,
    "shirt_std_midlong",
  );

  // Adding a 2nd sibling sleeve onto a legacy draft keeps the legacy sleeve on base:shirt!
  const upgradedLegacy = selectStep1GarmentCardPreset({
    currentSelection: normalizedLegacy,
    presetId: "shirt_short_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  const upgradedSpecs = getStep1BaseGarmentSpecs(upgradedLegacy);
  assert.deepEqual(
    upgradedSpecs.map((spec) => [spec.presetId, spec.key]),
    [
      ["shirt_short_sleeve", "base:preset:shirt_short_sleeve"],
      ["shirt_long_sleeve", "base:shirt"],
      ["dress_mid_sleeve", "base:dress"],
    ],
    "Upgrading a legacy draft preserves base:shirt for the existing legacy sleeve",
  );

  // Malformed/unknown selectedPresetIds / constructionByPresetId / basePresetByGarment fail closed
  const malformedPayloads = [
    { garmentTypes: ["shirt"], selectedPresetIds: "shirt_short_sleeve", demographic: "male", constructionByGarment: {} },
    { garmentTypes: ["shirt"], selectedPresetIds: ["shirt_short_sleeve", "nonexistent_sleeve"], demographic: "male", constructionByGarment: {} },
    { garmentTypes: ["shirt"], selectedPresetIds: [123], demographic: "male", constructionByGarment: {} },
    {
      garmentTypes: ["shirt"],
      selectedPresetIds: ["shirt_short_sleeve"],
      constructionByPresetId: { bogus_id: legacyLongSleeve },
      demographic: "male",
      constructionByGarment: {},
    },
    {
      garmentTypes: ["shirt"],
      selectedPresetIds: ["shirt_long_sleeve"],
      constructionByPresetId: { shirt_long_sleeve: legacyMidDress },
      demographic: "male",
      constructionByGarment: {},
    },
    {
      garmentTypes: ["shirt"],
      constructionByPresetId: { shirt_long_sleeve: legacyLongSleeve },
      demographic: "male",
      constructionByGarment: {},
    },
    {
      garmentTypes: ["shirt"],
      selectedPresetIds: ["shirt_short_sleeve"],
      basePresetByGarment: { shirt: "dress_long_sleeve" },
      demographic: "male",
      constructionByGarment: {},
    },
  ];

  const storageMap = new Map<string, string>();
  const memoryStorage = {
    getItem: (key: string) => storageMap.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storageMap.set(key, value);
    },
    removeItem: (key: string) => {
      storageMap.delete(key);
    },
  };
  const draftRepo = createDesignStudioDraftRepository({
    storage: memoryStorage,
    legacy: { load: () => null },
    normalizeDraft: (draft) => reconcileGuestDesignDraftGarmentTypeSelection(draft),
    legacySourceVersion: "test-v1",
  });

  for (const malformedSelection of malformedPayloads) {
    assert.equal(
      inspectPersistedGarmentTypeStepSelection(malformedSelection).status,
      "malformed",
      "Malformed preset state must be detected as malformed",
    );
    const directNormalized = normalizePersistedGarmentTypeStepSelection(malformedSelection);
    assert.deepEqual(
      directNormalized.garmentTypes,
      [],
      "Direct normalization of malformed preset state fails closed without guessing from garmentTypes",
    );
    const badDraft = {
      journeySchemaVersion: DESIGN_STUDIO_TEN_STAGE_SCHEMA_VERSION,
      currentStageId: "garment_type",
      currentStep: 1,
      garmentTypeSelection: malformedSelection,
      designSelections: {},
      measurements: {},
      updatedAt: "2026-12-01T00:00:00.000Z",
    } as unknown as GuestDesignDraft;
    assert.equal(
      validateGarmentTypeStepSelectionForStorage(badDraft).status,
      "invalid",
      "Storage validator rejects malformed garmentTypeSelection",
    );
    // Reconciler preserves raw malformed state so validator still catches it
    const reconciledBadDraft = reconcileGuestDesignDraftGarmentTypeSelection(badDraft);
    assert.equal(
      validateGarmentTypeStepSelectionForStorage(reconciledBadDraft).status,
      "invalid",
      "Guest draft reconciler must not convert malformed preset state into valid empty state",
    );
    const rawEnvelope = JSON.stringify({
      storageVersion: 1,
      journeyMode: "future_ten_stage",
      draft: badDraft,
    });
    memoryStorage.setItem(FUTURE_DESIGN_STUDIO_DRAFT_V1_NAMESPACE, rawEnvelope);
    assert.equal(
      draftRepo.loadFutureDraftV1().status,
      "invalid",
      "loadFutureDraftV1 fails closed on malformed preset state",
    );
    assert.equal(
      draftRepo.inspectFutureDraftForHomepage().status,
      "invalid",
      "inspectFutureDraftForHomepage fails closed on malformed preset state",
    );
    const saveResult = draftRepo.saveFutureDraftV1(badDraft);
    assert.equal(saveResult.status, "rejected", "saveFutureDraftV1 rejects malformed preset state");
    assert.equal(
      memoryStorage.getItem(FUTURE_DESIGN_STUDIO_DRAFT_V1_NAMESPACE),
      rawEnvelope,
      "Zero destructive autosave: rejected save must leave stored payload untouched",
    );
  }
}

// =============================================================================
// 3. Deselection key stability (both Short->Long and Long->Short orders + reload)
// =============================================================================
{
  let selection = reconcileGarmentTypeStepSelection({
    selectedGarmentTypes: [],
    selectedDemographics: ["male"],
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  selection = selectStep1GarmentCardPreset({
    currentSelection: selection,
    presetId: "shirt_short_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  selection = selectStep1GarmentCardPreset({
    currentSelection: selection,
    presetId: "shirt_long_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  selection = selectStep1GarmentCardPreset({
    currentSelection: selection,
    presetId: "trouser",
    normalizedCustomDetailCatalog: catalog,
  }).selection;

  assert.deepEqual(
    getStep1BaseGarmentSpecs(selection).map((spec) => [spec.presetId, spec.key]),
    [
      ["shirt_short_sleeve", "base:shirt"],
      ["shirt_long_sleeve", "base:preset:shirt_long_sleeve"],
      ["trouser", "base:trouser"],
    ],
  );

  // Attach fabric, custom details, measurements, and wearers to BOTH sleeves
  let fabricState = FabricAllocationStateEngine.initialize();
  const shortFabricRes = assignFutureFabricToGarment({
    state: fabricState,
    garmentTypeSelection: selection,
    garmentKey: "base:shirt",
    fabricCode: fabrics[0].code,
    fabrics,
  });
  assert.equal(shortFabricRes.status, "assigned");
  fabricState = shortFabricRes.state;
  const longFabricRes = assignFutureFabricToGarment({
    state: fabricState,
    garmentTypeSelection: selection,
    garmentKey: "base:preset:shirt_long_sleeve",
    fabricCode: fabrics[1].code,
    fabrics,
  });
  assert.equal(longFabricRes.status, "assigned");
  fabricState = longFabricRes.state;
  const trouserFabricRes = assignFutureFabricToGarment({
    state: fabricState,
    garmentTypeSelection: selection,
    garmentKey: "base:trouser",
    fabricCode: fabrics[0].code,
    fabrics,
  });
  assert.equal(trouserFabricRes.status, "assigned");
  fabricState = trouserFabricRes.state;

  let scopedDetails = createEmptyGarmentScopedCustomDetailsState();
  scopedDetails = setGarmentScopedCustomDetailSelection(scopedDetails, "base:shirt", "shirt_pockets", "shirt_pocket_1");
  scopedDetails = setGarmentScopedCustomDetailSelection(
    scopedDetails,
    "base:preset:shirt_long_sleeve",
    "shirt_pockets",
    "shirt_pocket_2",
  );

  const initialMeasurementGarments = getMeasurementPhysicalGarments({
    garmentTypeSelection: selection,
  });
  let measurementState = setFutureMeasurementRoute(
    createEmptyFutureMeasurementState("low_risk", "cm"),
    "low_risk",
  );
  const initialPlan = planMeasurementRequirements({
    route: "low_risk",
    garmentTypeSelection: selection,
    physicalGarments: initialMeasurementGarments,
  });
  const shortLenReq = initialPlan.requirements.find(
    (req) => req.garmentKey === "base:shirt" && req.scope === "garment",
  );
  const longLenReq = initialPlan.requirements.find(
    (req) => req.garmentKey === "base:preset:shirt_long_sleeve" && req.scope === "garment",
  );
  assert.ok(shortLenReq, "Short sleeve garment-scoped requirement exists");
  assert.ok(longLenReq, "Long sleeve garment-scoped requirement exists");
  measurementState = setFutureMeasurementInput({
    state: measurementState,
    requirement: shortLenReq,
    displayValue: 72,
  });
  measurementState = setFutureMeasurementInput({
    state: measurementState,
    requirement: longLenReq,
    displayValue: 76,
  });

  // Deselect Short Sleeve (`base:shirt`)
  const afterDeselectShort = selectStep1GarmentCardPreset({
    currentSelection: selection,
    presetId: "shirt_short_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;

  // Verify immediately AND after JSON persistence round-trip
  const reloadedAfterDeselect = reconcileGarmentTypeStepSelection({
    persistedSelection: JSON.parse(JSON.stringify(afterDeselectShort)),
    normalizedCustomDetailCatalog: catalog,
  }).selection;

  assert.deepEqual(
    getStep1BaseGarmentSpecs(reloadedAfterDeselect).map((spec) => [spec.presetId, spec.key]),
    [
      ["shirt_long_sleeve", "base:preset:shirt_long_sleeve"],
      ["trouser", "base:trouser"],
    ],
    "Deselecting first sleeve leaves surviving sibling on its exact base:preset:<id> key across reload",
  );
  assert.equal(
    getBaseConstructionForGarmentKey(reloadedAfterDeselect, "base:shirt"),
    undefined,
    "Removed base:shirt key no longer resolves construction",
  );
  assert.equal(
    getBaseConstructionForGarmentKey(reloadedAfterDeselect, "base:preset:shirt_long_sleeve")?.status,
    "resolved",
  );

  const reconciledFabricAfterDeselect = reconcileFutureFabricAllocationState({
    state: fabricState,
    garmentTypeSelection: reloadedAfterDeselect,
  });
  const survivingFabricAssignments = reconciledFabricAfterDeselect.fabricAllocations.flatMap(
    (alloc) => alloc.garmentAssignments.map((a) => [a.garmentKey, alloc.fabricCode]),
  );
  assert.ok(
    survivingFabricAssignments.some(
      ([key, code]) => key === "base:preset:shirt_long_sleeve" && code === "FAB-B",
    ),
    "Long sleeve keeps its FAB-B fabric assignment after Short sleeve is deselected",
  );
  assert.equal(
    survivingFabricAssignments.some(([key]) => key === "base:shirt"),
    false,
    "Deselected base:shirt fabric assignment is cleanly removed",
  );

  const reconciledDetailsAfterDeselect = reconcileGarmentScopedCustomDetails({
    garmentTypeSelection: reloadedAfterDeselect,
    catalogInspection,
    existingState: scopedDetails,
  });
  assert.equal(
    reconciledDetailsAfterDeselect.state.selectionsByGarmentKey["base:preset:shirt_long_sleeve"]?.shirt_pockets,
    "shirt_pocket_2",
    "Long sleeve keeps its attached Step 4 custom details intact",
  );
  assert.equal(
    reconciledDetailsAfterDeselect.state.selectionsByGarmentKey["base:shirt"],
    undefined,
    "Deselected base:shirt custom details are pruned",
  );

  const survivingMeasurementGarments = getMeasurementPhysicalGarments({
    garmentTypeSelection: reloadedAfterDeselect,
  });
  const survivingPlan = planMeasurementRequirements({
    route: "low_risk",
    garmentTypeSelection: reloadedAfterDeselect,
    physicalGarments: survivingMeasurementGarments,
  });
  const reconciledMeasurement = reconcileFutureMeasurementState({
    state: measurementState,
    plan: survivingPlan,
  });
  assert.equal(
    getEnteredMeasurementValue(reconciledMeasurement.entered, longLenReq)?.valueCm,
    76,
    "Long sleeve keeps its attached Step 6 measurement value intact",
  );
  assert.equal(
    survivingPlan.requirements.some((req) => req.garmentKey === "base:shirt"),
    false,
    "Deselected base:shirt is no longer in the surviving Step 6 measurement plan",
  );

  // Reverse order stability: start empty -> Long first (`base:shirt`), add Short (`base:preset:shirt_short_sleeve`), deselect Long
  let reverseSel = reconcileGarmentTypeStepSelection({
    selectedGarmentTypes: [],
    selectedDemographics: ["male"],
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  reverseSel = selectStep1GarmentCardPreset({
    currentSelection: reverseSel,
    presetId: "shirt_long_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  assert.deepEqual(
    getStep1BaseGarmentSpecs(reverseSel).map((spec) => [spec.presetId, spec.key]),
    [["shirt_long_sleeve", "base:shirt"]],
  );
  reverseSel = selectStep1GarmentCardPreset({
    currentSelection: reverseSel,
    presetId: "shirt_short_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  assert.deepEqual(
    getStep1BaseGarmentSpecs(reverseSel).map((spec) => [spec.presetId, spec.key]),
    [
      ["shirt_short_sleeve", "base:preset:shirt_short_sleeve"],
      ["shirt_long_sleeve", "base:shirt"],
    ],
  );
  reverseSel = selectStep1GarmentCardPreset({
    currentSelection: reverseSel,
    presetId: "shirt_long_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  const reverseReloaded = reconcileGarmentTypeStepSelection({
    persistedSelection: JSON.parse(JSON.stringify(reverseSel)),
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  assert.deepEqual(
    getStep1BaseGarmentSpecs(reverseReloaded).map((spec) => [spec.presetId, spec.key]),
    [["shirt_short_sleeve", "base:preset:shirt_short_sleeve"]],
    "Reverse order deselection also keeps surviving sibling on base:preset:shirt_short_sleeve across reload",
  );
}

// =============================================================================
// 4. End-to-End Steps 2-10 Parity (Fabric, Style, Custom Details, Measurements,
//    AI Try-On, Summary, Pricing, Candidate, Payable Total, Removal, Wearers)
// =============================================================================
{
  let twoShirtSelection = reconcileGarmentTypeStepSelection({
    selectedGarmentTypes: [],
    selectedDemographics: ["male"],
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  twoShirtSelection = selectStep1GarmentCardPreset({
    currentSelection: twoShirtSelection,
    presetId: "shirt_short_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  twoShirtSelection = selectStep1GarmentCardPreset({
    currentSelection: twoShirtSelection,
    presetId: "shirt_long_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;

  // Step 2 Fabric: capacity, targets, bulk check, progress numerator
  const fabricComp = getFutureFabricCapacityComposition(twoShirtSelection);
  assert.deepEqual(
    fabricComp.map((spec) => [spec.key, spec.garmentType, spec.fabricUnits]),
    [
      ["base:shirt", "shirt", 1],
      ["base:preset:shirt_long_sleeve", "shirt", 1],
    ],
  );
  const fabricTargets = getFutureFabricAssignmentTargets(twoShirtSelection);
  assert.equal(fabricTargets.length, 2);
  assert.equal(
    fabricTargets.every((target) =>
      isFutureFabricStep1BulkAssignment(target.assignment, twoShirtSelection),
    ),
    true,
  );
  let fabricState = FabricAllocationStateEngine.initialize();
  const a1 = assignFutureFabricToGarment({
    state: fabricState,
    garmentTypeSelection: twoShirtSelection,
    garmentKey: "base:shirt",
    fabricCode: fabrics[0].code,
    fabrics,
  });
  assert.equal(a1.status, "assigned");
  fabricState = a1.state;
  const a2 = assignFutureFabricToGarment({
    state: fabricState,
    garmentTypeSelection: twoShirtSelection,
    garmentKey: "base:preset:shirt_long_sleeve",
    fabricCode: fabrics[0].code,
    fabrics,
  });
  assert.equal(a2.status, "assigned");
  fabricState = a2.state;
  assert.equal(
    getGarmentTypeStepSelectedFabricQuantity({
      garmentTypeSelection: twoShirtSelection,
      fabricAllocationState: fabricState,
    }),
    1,
    "Both sibling shirts share 1 fabric allocation (2 half-units = 1 fabric)",
  );
  const fabricCompletion = getFutureFabricStageCompletion({
    garmentTypeSelection: twoShirtSelection,
    fabricAllocationState: fabricState,
    fabrics,
  });
  assert.equal(fabricCompletion.isComplete, true);
  assert.equal(fabricCompletion.requiredGarmentCount, 2);
  assert.equal(fabricCompletion.assignedGarmentCount, 2);

  // Step 3 Design Style: physical order & style compatibility
  const catalogSource = createCatalogDesignSource(shirtStyle.id);
  const physicalOrder = resolveAuthoritativePhysicalOrder({
    garmentTypeSelection: twoShirtSelection,
    designSource: catalogSource,
    selectedStyle: shirtStyle,
    confirmedDesignSourceKey: catalogSource.sourceKey,
    normalizedCustomDetailCatalog: catalog,
    fabricAllocationState: fabricState,
  });
  assert.equal(physicalOrder.status, "resolved");
  if (physicalOrder.status === "resolved") {
    assert.deepEqual(
      physicalOrder.physicalOccurrences.map((occ) => occ.garmentKey),
      ["base:shirt", "base:preset:shirt_long_sleeve"],
    );
  }
  const styleCompat = resolveFutureDesignStyleCompatibility({
    garmentTypeSelection: twoShirtSelection,
    style: shirtStyle,
  });
  assert.equal(
    styleCompat.status,
    "exact_match",
    "Selecting both Short and Long Sleeve shirts still exact-matches a Shirt catalog style",
  );

  // Step 4 Custom Details & Step 5 Construction Isolation
  const bridge = resolveLockedGarmentConstructionBridge({
    mode: "garment_type_locked",
    garmentTypeSelection: twoShirtSelection,
    catalog,
    selections: {},
  });
  assert.deepEqual(
    bridge.readOnlyConstructionRows.map((row) => [row.garmentKey, row.priceCents]),
    [
      ["base:shirt", 6500],
      ["base:preset:shirt_long_sleeve", 7000],
    ],
    "Locked construction bridge emits distinct rows for both sleeves with exact prices (€65 + €70)",
  );

  const subjectsResult = resolveFutureCustomDetailPhysicalSubjects(twoShirtSelection);
  assert.deepEqual(
    subjectsResult.subjects.map((subject) => subject.parentGarmentKey),
    ["base:shirt", "base:preset:shirt_long_sleeve"],
  );
  let scopedDetails = createEmptyGarmentScopedCustomDetailsState();
  scopedDetails = setGarmentScopedCustomDetailSelection(scopedDetails, "base:shirt", "neck_design", "neck_no_round");
  scopedDetails = setGarmentScopedCustomDetailSelection(scopedDetails, "base:shirt", "shirt_pockets", "shirt_pocket_1");
  scopedDetails = setGarmentScopedCustomDetailSelection(
    scopedDetails,
    "base:preset:shirt_long_sleeve",
    "neck_design",
    "neck_no_v",
  );
  scopedDetails = setGarmentScopedCustomDetailSelection(
    scopedDetails,
    "base:preset:shirt_long_sleeve",
    "shirt_pockets",
    "shirt_pocket_2",
  );
  const customReconciliation = reconcileGarmentScopedCustomDetails({
    garmentTypeSelection: twoShirtSelection,
    catalogInspection,
    existingState: scopedDetails,
  });
  const customInputs = reconcileGarmentScopedPersonalizedInputs({
    reconciliation: customReconciliation,
    catalogInspection,
    existingInputs: createEmptyGarmentScopedCustomDetailInputs(),
  });
  const customCatalogue = projectFutureCustomDetailsCatalogue({
    garmentTypeSelection: twoShirtSelection,
    reconciliation: customReconciliation,
    activeOptions: catalogInspection.activeOptions,
    additionalGarments: [],
  });
  const customCompletion = validateGarmentScopedCustomDetailsCompletion({
    earlierStagesComplete: true,
    reconciliation: customReconciliation,
    personalizedInputs: customInputs,
  });
  assert.equal(customCompletion.status, "complete");
  const customPricing = calculateGarmentScopedCustomDetailsPricing({
    reconciliation: customReconciliation,
    catalogInspection,
  });
  assert.equal(customPricing.status, "exact");

  // Render Step 4 UI and confirm both sleeves render distinct Garment Context cards
  let step4Renderer!: ReturnType<typeof create>;
  act(() => {
    step4Renderer = create(
      createElement(DormantFutureCustomDetailsStep, {
        stage: "custom_details",
        reconciliation: customReconciliation,
        catalogue: customCatalogue,
        personalizedInputs: customInputs.state,
        completion: customCompletion,
        pricing: customPricing,
        orderLevelCustomDetailsPrice: 0,
        constructionBreakdown: { status: "complete", rows: [] },
        constructionSubtotal: 135,
        designSelections: {},
        selectedStyle: shirtStyle,
        additionalGarments: [],
        additionalGarmentConstructionOptions: [],
        onSingleSelect: () => undefined,
        onClearSelection: () => undefined,
        onConstructionSelect: () => undefined,
        onToggleMultiSelect: () => undefined,
        onPersonalizedTextChange: () => undefined,
        onDecorativeFeatureEnable: () => undefined,
        onDecorativeFeatureDisable: () => undefined,
        onDecorativeFeatureGarmentAssign: () => undefined,
        onClearDecorativeFeatures: () => undefined,
        onMonogramPlacementChange: () => undefined,
        onMonogramTextChange: () => undefined,
        onAccessoryToggle: () => undefined,
        onClearAccessories: () => undefined,
        onAddAdditionalGarment: () => undefined,
        onBack: () => undefined,
        onContinue: () => undefined,
      }),
    );
  });
  const shortContext = step4Renderer.root.findByProps({ "data-step4-garment-context": "base:shirt" });
  const longContext = step4Renderer.root.findByProps({
    "data-step4-garment-context": "base:preset:shirt_long_sleeve",
  });
  assert.match(textContent(shortContext), /Standard Shirt — Short Sleeve/);
  assert.match(textContent(longContext), /Standard Shirt — Long Sleeve/);
  act(() => step4Renderer.unmount());

  // Updating construction for one key must not overwrite sibling key
  const altResolution = resolveGarmentConstructionPricingForOptionId(
    "shirt",
    "shirt_long_short",
    catalog,
  );
  const isolatedUpdate = updateStep1BaseConstructionForGarmentKey({
    currentSelection: twoShirtSelection,
    garmentKey: "base:shirt",
    resolution: altResolution,
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  const isolatedShortConstruction = getBaseConstructionForGarmentKey(
    isolatedUpdate,
    "base:shirt",
  );
  const isolatedLongConstruction = getBaseConstructionForGarmentKey(
    isolatedUpdate,
    "base:preset:shirt_long_sleeve",
  );
  assert.equal(
    isolatedShortConstruction?.status === "resolved"
      ? isolatedShortConstruction.components[0]?.optionId
      : null,
    "shirt_long_short",
  );
  assert.equal(
    isolatedLongConstruction?.status === "resolved"
      ? isolatedLongConstruction.components[0]?.optionId
      : null,
    "shirt_std_midlong",
    "Updating base:shirt construction must leave sibling base:preset:shirt_long_sleeve untouched",
  );

  // Step 6 Measurements: distinct Short vs Long Sleeve profiles & zero duplicate field keys
  const measurementGarments = getMeasurementPhysicalGarments({
    garmentTypeSelection: twoShirtSelection,
  });
  assert.deepEqual(
    measurementGarments.map((g) => g.garmentKey),
    ["base:shirt", "base:preset:shirt_long_sleeve"],
  );
  const shortProfile = resolveMeasurementProfile({
    garment: measurementGarments[0],
    garmentTypeSelection: twoShirtSelection,
  });
  const longProfile = resolveMeasurementProfile({
    garment: measurementGarments[1],
    garmentTypeSelection: twoShirtSelection,
  });
  assert.equal(shortProfile.status, "resolved");
  assert.equal(longProfile.status, "resolved");
  if (shortProfile.status === "resolved" && longProfile.status === "resolved") {
    assert.equal(shortProfile.constructionOptionId, "shirt_std_short");
    assert.equal(longProfile.constructionOptionId, "shirt_std_midlong");
  }
  const measurementPlan = planMeasurementRequirements({
    route: "low_risk",
    garmentTypeSelection: twoShirtSelection,
    physicalGarments: measurementGarments,
    garmentScopedCustomDetails: customReconciliation.state,
  });
  const requirementKeys = measurementPlan.requirements.map((req) => req.key);
  assert.equal(
    new Set(requirementKeys).size,
    requirementKeys.length,
    "Step 6 plan has zero duplicate requirement keys across Short + Long Sleeve shirts",
  );
  const garmentScopedManualKeys = measurementPlan.requirements
    .filter((req) => req.scope === "garment")
    .map((req) => req.manualValueKey);
  assert.equal(
    new Set(garmentScopedManualKeys).size,
    garmentScopedManualKeys.length,
    "Step 6 garment-scoped manualValueKeys are unique across Short + Long Sleeve shirts",
  );
  const shortIds = new Set(
    measurementPlan.requirements
      .filter((req) => req.garmentKey === "base:shirt")
      .map((req) => req.measurementId),
  );
  const longIds = new Set(
    measurementPlan.requirements
      .filter((req) => req.garmentKey === "base:preset:shirt_long_sleeve")
      .map((req) => req.measurementId),
  );
  assert.equal(shortIds.has("sleeve_length_short"), true, "Short sleeve requires sleeve_length_short");
  assert.equal(shortIds.has("sleeve_length_long"), false, "Short sleeve excludes sleeve_length_long");
  assert.equal(longIds.has("sleeve_length_long"), true, "Long sleeve requires sleeve_length_long");
  assert.equal(longIds.has("sleeve_length_short"), false, "Long sleeve excludes sleeve_length_short");

  // Fill every required measurement so Summary + Candidate become completely ready
  let filledMeasurementState = setFutureMeasurementRoute(
    createEmptyFutureMeasurementState("low_risk", "cm"),
    "low_risk",
  );
  const seenFilled = new Set<string>();
  for (const req of measurementPlan.requirements) {
    if (req.section !== "required" || seenFilled.has(req.manualValueKey)) continue;
    seenFilled.add(req.manualValueKey);
    const val = req.measurementId === "total_height" ? 178 : 55;
    filledMeasurementState = setFutureMeasurementInput({
      state: filledMeasurementState,
      requirement: req,
      displayValue: val,
    });
  }
  filledMeasurementState = reconcileFutureMeasurementState({
    state: filledMeasurementState,
    plan: measurementPlan,
  });

  // Step 7 AI Try-On details & fingerprint distinguish Short vs Long vs Both
  const occurrences = buildAuthoritativePhysicalOccurrences({
    sourceKind: "catalogue",
    step1GarmentTypeSelection: twoShirtSelection,
    effectiveGarmentTypeSelection: twoShirtSelection,
  });
  const tryOnDetails = buildAiTryOnOrderDetails({
    occurrences: occurrences.map((o) => ({ garmentKey: o.garmentKey, garmentType: o.garmentType })),
    garmentTypeSelection: twoShirtSelection,
    garmentScopedCustomDetails: customReconciliation.state,
    fabricAllocations: fabricState.fabricAllocations,
    fabrics,
  });
  assert.ok(tryOnDetails);
  assert.equal(tryOnDetails.garments.length, 2);
  assert.equal(tryOnDetails.garments[0].optionIds.includes("shirt_std_short"), true);
  assert.equal(tryOnDetails.garments[1].optionIds.includes("shirt_std_midlong"), true);

  const shortOnlySelection = selectStep1GarmentCardPreset({
    currentSelection: twoShirtSelection,
    presetId: "shirt_long_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  const longOnlySelection = selectStep1GarmentCardPreset({
    currentSelection: twoShirtSelection,
    presetId: "shirt_short_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  const fpBoth = createAiTryOnVisualInputFingerprint({
    garmentTypeSelection: twoShirtSelection,
    fabricAllocations: fabricState.fabricAllocations,
    selectedStyleId: shirtStyle.id,
    garmentScopedCustomDetails: customReconciliation.state,
  });
  const fpShort = createAiTryOnVisualInputFingerprint({
    garmentTypeSelection: shortOnlySelection,
    fabricAllocations: fabricState.fabricAllocations,
    selectedStyleId: shirtStyle.id,
    garmentScopedCustomDetails: customReconciliation.state,
  });
  const fpLong = createAiTryOnVisualInputFingerprint({
    garmentTypeSelection: longOnlySelection,
    fabricAllocations: fabricState.fabricAllocations,
    selectedStyleId: shirtStyle.id,
    garmentScopedCustomDetails: customReconciliation.state,
  });
  assert.notEqual(fpBoth, fpShort);
  assert.notEqual(fpBoth, fpLong);
  assert.notEqual(fpShort, fpLong);

  // Steps 8-10: Pricing, Breakdown, Summary, Candidate, Payable Total
  const materialPricing = resolveFabricAllocationMaterialPricing(
    fabricState.fabricAllocations,
    fabrics,
  );
  assert.equal(materialPricing.status, "resolved");
  if (materialPricing.status !== "resolved") {
    throw new Error("Expected resolved material pricing");
  }
  const basePricing = calculateDesignPricing({
    route: "alone",
    design: {},
    materialPricing,
    baseGarmentComposition: fabricComp,
    additionalGarments: [],
    catalog,
    businessSettings,
    garmentConstructionSelectionMode: "garment_type_locked",
    garmentTypeSelection: twoShirtSelection,
  });
  assert.ok(basePricing, "calculateDesignPricing must return pricing");
  assert.equal(basePricing.baseGarmentPricingStatus, "resolved");
  assert.equal(basePricing.baseGarmentPriceRows.length, 2);
  assert.equal(
    basePricing.garmentConstructionSubtotal,
    135,
    "Authoritative pricing sums Short (€65) + Long (€70) = €135 with zero drop or double-count",
  );

  const breakdownProjection = projectCustomerGarmentConstructionBreakdown({
    pricing: basePricing,
    subjects: customReconciliation.subjects,
    garmentTypeSelection: twoShirtSelection,
    additionalGarments: [],
    additionalGarmentConstructions: createEmptyAdditionalGarmentConstructionState(),
    catalogInspection,
    constructionSubtotal: basePricing.garmentConstructionSubtotal,
  });
  assert.equal(
    breakdownProjection.status,
    "complete",
    "Price breakdown projection resolves complete for multi-sleeve siblings",
  );
  assert.equal(breakdownProjection.rows.length, 2);
  assert.deepEqual(
    breakdownProjection.rows.map((row) => [row.garmentKey, row.priceCents]),
    [
      ["base:shirt", 6500],
      ["base:preset:shirt_long_sleeve", 7000],
    ],
  );

  const styleStepModel = createDesignStyleStepTestModel({
    garmentTypeSelection: twoShirtSelection,
    styles: [shirtStyle],
    occurrences,
    selectedStyleIdByGarmentKey: {
      "base:shirt": shirtStyle.id,
      "base:preset:shirt_long_sleeve": shirtStyle.id,
    },
  });
  const designStyleSelection = reconcileFutureDesignStyleSelection({
    garmentTypeSelection: twoShirtSelection,
    styles: styleStepModel.styles,
    selectedStyleId: shirtStyle.id,
  });

  const emptyShippingState = createEmptyFutureShippingState();
  const shippingState = {
    ...emptyShippingState,
    fulfilmentMethod: "eindhoven_pickup" as const,
    customerInformation: {
      ...emptyShippingState.customerInformation,
      fullName: "Chinedu Okafor",
      email: "chinedu@example.com",
      phone: "+31612345678",
      deliveryAddress: {
        ...emptyShippingState.customerInformation.deliveryAddress,
        addressLine1: "",
        city: "",
        postalCode: "",
        countryCode: "NL",
      },
      comment: "",
    },
  };
  const shippingResolution = reconcileFutureShippingState({
    state: shippingState,
    garmentCount: occurrences.length,
    selectedDesignPrice: basePricing.garmentConstructionSubtotal,
  });

  const candidateInput: FutureOrderCandidateBuildInput = {
    step1GarmentTypeSelection: twoShirtSelection,
    garmentTypeSelection: twoShirtSelection,
    designSourceKind: "catalogue",
    source: catalogSource,
    additionalGarmentConstructionState: createEmptyAdditionalGarmentConstructionState(),
    catalogInspection,
    fabricAllocationState: fabricState,
    fabricCompletion,
    materialPricing,
    designStyleSelection,
    designStyleOccurrences: styleStepModel.projection.occurrences,
    styles: styleStepModel.styles,
    customDetailsReconciliation: customReconciliation,
    customDetailsCompletion: customCompletion,
    customDetailsPricing: customPricing,
    personalizedInputs: customInputs.state,
    basePricing,
    designSelections: {
      garmentScopedCustomDetails: customReconciliation.state,
      garmentScopedCustomDetailInputs: customInputs.state,
    },
    aiTryOnWorkflow: {
      schemaVersion: 1,
      status: "skipped",
      inputFingerprint: fpBoth,
    },
    measurementPlan,
    measurementState: filledMeasurementState,
    shippingResolution,
  };

  const summary = projectFutureDesignStudioSummary(candidateInput);
  assert.equal(summary.garmentSummary.length, 2);
  assert.equal(summary.pricingSummary.garmentConstructionSubtotal, 135);

  assert.ok(styleStepModel.hydration.ledger, "Design style ledger must hydrate");
  const candidateResult = buildFutureOrderCandidateV2({
    coreInput: candidateInput,
    orderIdentity: { orderType: "Individual" },
    liveBatches: [],
    ledger: styleStepModel.hydration.ledger,
    validationAuthority: styleStepModel.authority,
    styles: styleStepModel.styles,
    uploadedAuthorityBySourceRef: {},
  });
  assert.equal(
    candidateResult.status,
    "valid",
    `Expected valid V2 candidate, got blockers: ${JSON.stringify(candidateResult.blockers)}`,
  );
  if (candidateResult.status === "valid") {
    assert.equal(candidateResult.candidate.garments.length, 2);
    assert.equal(candidateResult.candidate.pricing.garmentConstructionSubtotalCents, 13500);
    const quote = quoteFutureOrderPayableTotal(candidateResult.candidate, catalog);
    assert.ok(quote, "quoteFutureOrderPayableTotal resolves exact quote");
    assert.equal(quote.garmentConstructionSubtotalCents, 13500);
    assert.equal(quote.garments.length, 2);
  }

  // Mid-process garment removal: removing `base:preset:shirt_long_sleeve` keeps `base:shirt` intact
  const removalBaseInput = {
    garmentTypeSelection: twoShirtSelection,
    designSource: catalogSource,
    selectedStyle: shirtStyle,
    confirmedDesignSourceKey: catalogSource.sourceKey,
    normalizedCustomDetailCatalog: catalog,
    catalogInspection,
    fabrics,
    fabricAllocationState: fabricState,
    additionalGarmentConstructionState: createEmptyAdditionalGarmentConstructionState(),
    garmentScopedCustomDetails: customReconciliation.state,
    garmentScopedCustomDetailInputs: customInputs.state,
    measurementState: filledMeasurementState,
    aiTryOnWorkflowState: candidateInput.aiTryOnWorkflow,
    aiTryOnPolicy: { gatewayAvailable: false, skipAllowed: true },
    shippingState,
    uploadedCompositionMirror: [],
    uploadedAdditionalGarmentTypes: [],
    pendingOperations: {
      protectedSourceMutationPending: false,
      pickerGarmentKey: null,
      additionalFabricTransactionGarmentKey: null,
      uploadOperationGeneration: null,
    },
  };
  const removalAuthority = resolveFuturePhysicalGarmentRemovalAuthority(removalBaseInput);
  assert.equal(removalAuthority.status, "resolved");
  if (removalAuthority.status === "resolved") {
    const removeLongResult = removeFuturePhysicalGarmentOccurrence({
      ...removalBaseInput,
      targetGarmentKey: "base:preset:shirt_long_sleeve",
      expectedAuthoritySignature: removalAuthority.signature,
    });
    assert.equal(removeLongResult.status, "removed");
    if (removeLongResult.status === "removed") {
      assert.deepEqual(
        getStep1BaseGarmentSpecs(removeLongResult.state.garmentTypeSelection).map((s) => s.key),
        ["base:shirt"],
      );
      assert.equal(
        removeLongResult.state.garmentScopedCustomDetails.selectionsByGarmentKey["base:shirt"]?.shirt_pockets,
        "shirt_pocket_1",
      );
    }

    // Removing `base:shirt` keeps `base:preset:shirt_long_sleeve` intact on its exact key!
    const removeShortResult = removeFuturePhysicalGarmentOccurrence({
      ...removalBaseInput,
      targetGarmentKey: "base:shirt",
      expectedAuthoritySignature: removalAuthority.signature,
    });
    assert.equal(removeShortResult.status, "removed");
    if (removeShortResult.status === "removed") {
      assert.deepEqual(
        getStep1BaseGarmentSpecs(removeShortResult.state.garmentTypeSelection).map((s) => s.key),
        ["base:preset:shirt_long_sleeve"],
        "Mid-process removal of base:shirt leaves surviving sibling on base:preset:shirt_long_sleeve",
      );
      assert.equal(
        removeShortResult.state.garmentScopedCustomDetails.selectionsByGarmentKey["base:preset:shirt_long_sleeve"]?.shirt_pockets,
        "shirt_pocket_2",
      );
    }
  }

  // Wearer assignment: assign base:shirt to Wearer 1 and base:preset:shirt_long_sleeve to Wearer 2
  const garmentKeys = occurrences.map((occ) => occ.garmentKey);
  let wearerOrder = reconcileWearerOrder({
    order: createEmptyWearerOrder(),
    garmentKeys,
    compatibilityDemographic: "male",
    garmentTypeSelection: twoShirtSelection,
  });
  const wearer1Id = wearerOrder.wearers[0].wearerId;
  const w1Fit = setWearerFitContext(wearerOrder, wearer1Id, "male");
  assert.equal(w1Fit.status, "updated");
  wearerOrder = w1Fit.order;
  const addedWearer = addWearer({
    order: wearerOrder,
    physicalGarmentCount: garmentKeys.length,
    displayName: "Tunde",
    fitContext: "male",
  });
  assert.equal(addedWearer.status, "updated");
  wearerOrder = addedWearer.order;
  const wearer2Id = wearerOrder.wearers[1].wearerId;
  const assignShort = assignGarmentToWearer({
    order: wearerOrder,
    garmentKey: "base:shirt",
    wearerId: wearer1Id,
    garment: measurementGarments[0],
    garmentTypeSelection: twoShirtSelection,
  });
  assert.equal(assignShort.status, "updated");
  wearerOrder = assignShort.order;
  const assignLong = assignGarmentToWearer({
    order: wearerOrder,
    garmentKey: "base:preset:shirt_long_sleeve",
    wearerId: wearer2Id,
    garment: measurementGarments[1],
    garmentTypeSelection: twoShirtSelection,
  });
  assert.equal(assignLong.status, "updated");
  wearerOrder = assignLong.order;
  const w1Route = setFutureMeasurementRoute(wearerOrder.wearers[0].measurement, "low_risk");
  const w2Route = setFutureMeasurementRoute(wearerOrder.wearers[1].measurement, "low_risk");
  wearerOrder = {
    ...wearerOrder,
    wearers: wearerOrder.wearers.map((wearer, index) => ({
      ...wearer,
      measurement: index === 0 ? w1Route : w2Route,
    })),
  };
  const wearerPlans = planWearerOrderMeasurements({
    order: wearerOrder,
    physicalGarments: measurementGarments,
    garmentTypeSelection: twoShirtSelection,
  });
  const w1Plan = wearerPlans.find((entry) => entry.wearerId === wearer1Id);
  const w2Plan = wearerPlans.find((entry) => entry.wearerId === wearer2Id);
  assert.deepEqual(w1Plan?.garmentKeys, ["base:shirt"]);
  assert.deepEqual(w2Plan?.garmentKeys, ["base:preset:shirt_long_sleeve"]);
  assert.equal(
    w1Plan?.plan.profiles[0]?.status === "resolved"
      ? w1Plan.plan.profiles[0].constructionOptionId
      : null,
    "shirt_std_short",
  );
  assert.equal(
    w2Plan?.plan.profiles[0]?.status === "resolved"
      ? w2Plan.plan.profiles[0].constructionOptionId
      : null,
    "shirt_std_midlong",
  );
}

// =============================================================================
// 5. Wording & Badge Copy Guard (Zero "Kaftan", "Knicker", or "Choose 1 sleeve")
// =============================================================================
{
  const step1Markup = renderToStaticMarkup(
    createElement(GarmentTypeStep, {
      selectedGarmentTypes: ["shirt", "kaftan", "dress", "standard_shorts"],
      selectedPresetIds: [
        "shirt_short_sleeve",
        "shirt_long_sleeve",
        "kaftan_short_sleeve",
        "kaftan_long_sleeve",
        "dress_sleeveless",
        "dress_long_sleeve",
        "standard_shorts",
      ],
      selectedDemographics: ["unisex"],
      normalizedCustomDetailCatalog: catalog,
      onGarmentTypesChange: () => undefined,
      onDemographicsChange: () => undefined,
      onConstructionDefaultsChange: () => undefined,
    }),
  );
  const visibleStep1Text = step1Markup.replace(/<[^>]+>/g, " ");
  assert.equal(/\bkaftan\b/i.test(visibleStep1Text), false, "Customer Step 1 visible text must never say Kaftan");
  assert.equal(/\bknicker\b/i.test(visibleStep1Text), false, "Customer Step 1 visible text must never say Knicker");
  assert.equal(step1Markup.includes("Kaftan"), false, "Customer Step 1 markup must never contain capitalized Kaftan");
  assert.equal(step1Markup.includes("Knicker"), false, "Customer Step 1 markup must never contain capitalized Knicker");
  assert.equal(visibleStep1Text.includes("Choose 1 sleeve"), false, "Old 'Choose 1 sleeve' copy must be replaced");
  assert.equal(visibleStep1Text.includes("Select one or more sleeves"), true, "Updated multi-sleeve helper badge must render");
  assert.equal(visibleStep1Text.includes("Long Shirt"), true, "Long Shirt display copy present");
  assert.equal(visibleStep1Text.includes("Nikka"), true, "Nikka display copy present");

  for (const group of STEP_1_GARMENT_CATEGORY_GROUPS) {
    assert.equal(group.helper.includes("Choose 1 sleeve"), false);
    for (const subGroup of group.subGroups ?? []) {
      assert.equal(subGroup.helper.includes("Choose 1 sleeve"), false);
    }
  }
}

// =============================================================================
// 6. P1 Regressions: Step 2 Sibling Sleeve Labels & Step 6 Long Sleeve Only
// =============================================================================
{
  const singleShirtSelection = selectStep1GarmentCardPreset({
    currentSelection: {
      garmentTypes: [],
      demographic: "male",
      audienceSelection: { schemaVersion: 1, demographics: ["male"] },
      constructionByGarment: {},
    },
    presetId: "shirt_short_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;

  const bothShirtsSelection = selectStep1GarmentCardPreset({
    currentSelection: singleShirtSelection,
    presetId: "shirt_long_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;

  const reverseLongFirst = selectStep1GarmentCardPreset({
    currentSelection: {
      garmentTypes: [],
      demographic: "male",
      audienceSelection: { schemaVersion: 1, demographics: ["male"] },
      constructionByGarment: {},
    },
    presetId: "shirt_long_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  const reverseBothShirts = selectStep1GarmentCardPreset({
    currentSelection: reverseLongFirst,
    presetId: "shirt_short_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;

  // Single garment preserves plain label (returns null from sibling disambiguator)
  assert.equal(
    resolveStep1SiblingSleeveDisplayLabel(singleShirtSelection, "base:shirt", "shirt"),
    null,
    "Single shirt must keep existing plain Step 2 label",
  );

  // Sibling shirts disambiguate cleanly in both Short-first and Long-first order
  assert.equal(
    resolveStep1SiblingSleeveDisplayLabel(bothShirtsSelection, "base:shirt", "shirt"),
    "Standard Shirt — Short Sleeve",
  );
  assert.equal(
    resolveStep1SiblingSleeveDisplayLabel(
      bothShirtsSelection,
      "base:preset:shirt_long_sleeve",
      "shirt",
    ),
    "Standard Shirt — Long Sleeve",
  );
  assert.equal(
    resolveStep1SiblingSleeveDisplayLabel(reverseBothShirts, "base:shirt", "shirt"),
    "Standard Shirt — Long Sleeve",
  );
  assert.equal(
    resolveStep1SiblingSleeveDisplayLabel(
      reverseBothShirts,
      "base:preset:shirt_short_sleeve",
      "shirt",
    ),
    "Standard Shirt — Short Sleeve",
  );

  // Step 4 length switch on a sibling shirt keeps the sleeve label aligned with physical length
  assert.equal(
    resolveStep1SiblingSleeveDisplayLabel(
      bothShirtsSelection,
      "base:preset:shirt_long_sleeve",
      "kaftan",
    ),
    "Long Shirt — Long Sleeve",
  );

  const testFabrics: Fabric[] = [
    {
      code: "ODG-007",
      name: "Classic Ivory Shield",
      description: "Lace",
      color: "Blue",
      colorHex: "#1d4ed8",
      priceMultiplier: 1,
      stockStatus: "IN_STOCK",
    },
    {
      code: "ODG-009",
      name: "Ivory Imperial Leaf",
      description: "Ankara",
      color: "Brown",
      colorHex: "#78350f",
      priceMultiplier: 1,
      stockStatus: "IN_STOCK",
    },
  ];
  const emptyFabricState = FabricAllocationStateEngine.initialize();

  // Assign Fabric to Garments modal candidates carry explicit sibling sleeve labels
  const siblingCandidates = buildStep1FabricAssignmentCandidates({
    garmentTypeSelection: bothShirtsSelection,
    fabricAllocationState: emptyFabricState,
    fabricCode: "ODG-007",
    fabrics: testFabrics,
  });
  assert.deepEqual(
    siblingCandidates.map((candidate) => [candidate.garmentKey, candidate.garmentLabel]),
    [
      ["base:shirt", "Standard Shirt — Short Sleeve"],
      ["base:preset:shirt_long_sleeve", "Standard Shirt — Long Sleeve"],
    ],
  );
  const singleCandidate = buildStep1FabricAssignmentCandidates({
    garmentTypeSelection: singleShirtSelection,
    fabricAllocationState: emptyFabricState,
    fabricCode: "ODG-007",
    fabrics: testFabrics,
  });
  assert.equal(singleCandidate[0]?.garmentLabel, undefined);

  const modalMarkup = renderToStaticMarkup(
    createElement(Step1FabricAssignmentDialog, {
      displayFabric: testFabrics[0],
      currentFabric: testFabrics[0],
      candidates: siblingCandidates,
      selectedGarmentKeys: [],
      selectedCount: 0,
      selectedCapacityUnits: 0,
      maxCapacityUnits: 2,
      canAssignSelected: false,
      canUseForAll: true,
      groupingCapacityStatus: null,
      selectedCapacityMessage: null,
      remainingCapacityMessage: null,
      errorMessage: null,
      onToggleGarmentKey: () => undefined,
      onAssignSelected: () => undefined,
      onUseForAll: () => undefined,
      onCancel: () => undefined,
    }),
  );
  assert.equal(
    modalMarkup.includes("Standard Shirt — Short Sleeve"),
    true,
    "Assign Fabric to Garments modal must show Short Sleeve label",
  );
  assert.equal(
    modalMarkup.includes("Standard Shirt — Long Sleeve"),
    true,
    "Assign Fabric to Garments modal must show Long Sleeve label",
  );

  // DormantFutureFabricStep cards clearly distinguish Short vs Long Sleeve
  const step2Completion = getFutureFabricStageCompletion({
    garmentTypeSelection: bothShirtsSelection,
    fabricAllocationState: emptyFabricState,
    fabrics: testFabrics,
  });
  const step2Markup = renderToStaticMarkup(
    createElement(DormantFutureFabricStep, {
      garmentTypeSelection: bothShirtsSelection,
      fabricAllocationState: emptyFabricState,
      completion: step2Completion,
      requiredFabricQuantity: 1,
      selectedFabricQuantity: 0,
      constructionPrice: 135,
      fabrics: testFabrics,
      onAssignFabricToGarment: () => undefined,
      onAssignSameFabricProduct: () => undefined,
      onAssignGarmentToExistingAllocation: () => undefined,
      onRemoveFabricFromGarment: () => undefined,
      onUseSameFabricForGarment: () => undefined,
      onUseSameFabric: () => undefined,
      onChooseAnotherFabric: () => undefined,
      onCancelPendingFabric: () => undefined,
      onChangeFabricAllocationProduct: () => undefined,
      onContinue: () => undefined,
      onBack: () => undefined,
    }),
  );
  assert.equal(
    step2Markup.includes("Standard Shirt — Short Sleeve"),
    true,
    "Step 2 garment card must render Standard Shirt — Short Sleeve",
  );
  assert.equal(
    step2Markup.includes("Standard Shirt — Long Sleeve"),
    true,
    "Step 2 garment card must render Standard Shirt — Long Sleeve",
  );

  // Step 6 Measurements: Standard Shirt — Long Sleeve asks ONLY for Long Sleeve Length (zero Mid Sleeve Length)
  const bothMeasurementGarments = getMeasurementPhysicalGarments({
    garmentTypeSelection: bothShirtsSelection,
  });
  for (const route of ["low_risk", "medium_risk", "high_risk", "sample_cloth"] as const) {
    const plan = planMeasurementRequirements({
      route,
      garmentTypeSelection: bothShirtsSelection,
      physicalGarments: bothMeasurementGarments,
    });
    const longSleeveRequirements = plan.requirements.filter(
      (req) => req.garmentKey === "base:preset:shirt_long_sleeve",
    );
    assert.equal(
      longSleeveRequirements.some((req) => req.measurementId === "sleeve_length_mid"),
      false,
      `Long Sleeve shirt must NEVER show Mid Sleeve Length on route=${route}`,
    );
    assert.equal(
      longSleeveRequirements.some((req) => req.measurementId === "sleeve_length_long"),
      true,
      `Long Sleeve shirt must include Long Sleeve Length on route=${route}`,
    );
    const shortSleeveRequirements = plan.requirements.filter(
      (req) => req.garmentKey === "base:shirt",
    );
    assert.equal(
      shortSleeveRequirements.some((req) => req.measurementId === "sleeve_length_short"),
      true,
      `Short Sleeve shirt must include Short Sleeve Length on route=${route}`,
    );
  }
}

// =============================================================================
// 7. Journey 3 Regression: Sibling Sleeves Autosave + Step 1 Deselect + Reload
// =============================================================================
{
  const memory = new Map<string, string>();
  const storage = {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memory.set(key, value);
    },
    removeItem: (key: string) => {
      memory.delete(key);
    },
  };
  const draftRepo = createDesignStudioDraftRepository({
    storage,
    legacy: { load: () => null },
    normalizeDraft: (draft) => reconcileGuestDesignDraftGarmentTypeSelection(draft, catalog),
    legacySourceVersion: "test-v1",
  });

  const fabrics: Fabric[] = [
    {
      code: "ODG-007",
      name: "Classic Ivory Shield",
      description: "Lace fabric",
      color: "Blue",
      colorHex: "#1d4ed8",
      priceMultiplier: 1,
      stockStatus: "IN_STOCK",
    },
    {
      code: "ODG-009",
      name: "Ivory Imperial Leaf",
      description: "Ankara fabric",
      color: "Brown",
      colorHex: "#78350f",
      priceMultiplier: 1,
      stockStatus: "IN_STOCK",
    },
  ];

  const shirtStyle: StyleCategory = {
    id: "style-journey3-shirt",
    name: "Journey 3 Shirt Style",
    description: "Shirt style for persistence regression",
    gender: "male",
    options: [],
    fabricCapacityComposition: [{ key: "base:shirt", garmentType: "shirt", fabricUnits: 1 }],
  };
  const catalogSource = createCatalogDesignSource(shirtStyle.id);
  const catalogInspection = inspectCustomDetailCatalog(catalog);

  // Build Short Sleeve (base:shirt) + Long Sleeve (base:preset:shirt_long_sleeve)
  const step1Short = selectStep1GarmentCardPreset({
    currentSelection: {
      garmentTypes: [],
      demographic: "male",
      audienceSelection: { schemaVersion: 1, demographics: ["male"] },
      constructionByGarment: {},
    },
    presetId: "shirt_short_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  const step1Both = selectStep1GarmentCardPreset({
    currentSelection: step1Short,
    presetId: "shirt_long_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;

  const bothOccurrences = buildAuthoritativePhysicalOccurrences({
    sourceKind: "catalogue",
    step1GarmentTypeSelection: step1Both,
    effectiveGarmentTypeSelection: step1Both,
  });

  // Assign Fabric A (ODG-007) to Short Sleeve and Fabric B (ODG-009) to Long Sleeve
  let fabricState = FabricAllocationStateEngine.initialize();
  const assignA = assignFutureFabricToGarment({
    state: fabricState,
    garmentTypeSelection: step1Both,
    fabrics,
    garmentKey: "base:shirt",
    fabricCode: "ODG-007",
    requiredPhysicalOccurrences: bothOccurrences,
  });
  assert.equal(assignA.status, "assigned");
  fabricState = assignA.state;
  const assignB = assignFutureFabricToGarment({
    state: fabricState,
    garmentTypeSelection: step1Both,
    fabrics,
    garmentKey: "base:preset:shirt_long_sleeve",
    fabricCode: "ODG-009",
    requiredPhysicalOccurrences: bothOccurrences,
  });
  assert.equal(assignB.status, "assigned");
  fabricState = assignB.state;

  // Critical P0 check: autosave allocation validator MUST accept base:preset:shirt_long_sleeve
  const bothAutosaveAllocations = resolveDraftAutosaveFabricAllocations({
    preservedInvalidHydratedFabricAllocations: null,
    hasUnresolvedHydratedFabricIntegrity: false,
    generatedFabricAllocations: fabricState.fabricAllocations,
  });
  assert.equal(
    bothAutosaveAllocations.blockedByInvalidGeneratedAllocations,
    false,
    "Autosave must NOT block when Fabric B is assigned to base:preset:shirt_long_sleeve",
  );
  assert.equal(bothAutosaveAllocations.fabricAllocations?.length, 2);

  // Distinct Step 4 details (1 pocket on Short, 2 pockets on Long)
  let customDetails = createEmptyGarmentScopedCustomDetailsState();
  customDetails = setGarmentScopedCustomDetailSelection(
    customDetails,
    "base:shirt",
    "shirt_pockets",
    "shirt_pocket_1",
  );
  customDetails = setGarmentScopedCustomDetailSelection(
    customDetails,
    "base:preset:shirt_long_sleeve",
    "shirt_pockets",
    "shirt_pocket_2",
  );

  // Distinct Step 6 measurements (74/25 on Short, 78/64 on Long)
  const bothMeasurementGarments = getMeasurementPhysicalGarments({
    garmentTypeSelection: step1Both,
    physicalOccurrences: bothOccurrences,
  });
  const bothMeasurementPlan = planMeasurementRequirements({
    route: "low_risk",
    garmentTypeSelection: step1Both,
    physicalGarments: bothMeasurementGarments,
  });
  const shortLenReq = bothMeasurementPlan.requirements.find(
    (req) =>
      req.garmentKey === "base:shirt" &&
      req.measurementId === "shirt_length_standard",
  );
  const shortSleeveReq = bothMeasurementPlan.requirements.find(
    (req) =>
      req.garmentKey === "base:shirt" &&
      req.measurementId === "sleeve_length_short",
  );
  const longLenReq = bothMeasurementPlan.requirements.find(
    (req) =>
      req.garmentKey === "base:preset:shirt_long_sleeve" &&
      req.measurementId === "shirt_length_standard",
  );
  const longSleeveReq = bothMeasurementPlan.requirements.find(
    (req) =>
      req.garmentKey === "base:preset:shirt_long_sleeve" &&
      req.measurementId === "sleeve_length_long",
  );
  assert.ok(shortLenReq && shortSleeveReq && longLenReq && longSleeveReq);

  let measurementState = setFutureMeasurementRoute(
    createEmptyFutureMeasurementState(),
    "low_risk",
  );
  measurementState = setFutureMeasurementInput({
    state: measurementState,
    requirement: shortLenReq,
    displayValue: 74,
  });
  measurementState = setFutureMeasurementInput({
    state: measurementState,
    requirement: shortSleeveReq,
    displayValue: 25,
  });
  measurementState = setFutureMeasurementInput({
    state: measurementState,
    requirement: longLenReq,
    displayValue: 78,
  });
  measurementState = setFutureMeasurementInput({
    state: measurementState,
    requirement: longSleeveReq,
    displayValue: 64,
  });

  // Save full Step 10 snapshot with both sibling sleeves
  const step10Draft = {
    journeySchemaVersion: DESIGN_STUDIO_TEN_STAGE_SCHEMA_VERSION,
    currentStageId: "payment",
    currentStep: 10,
    garmentTypeSelection: step1Both,
    selectedFabricCode: "ODG-007",
    selectedStyleId: shirtStyle.id,
    designSource: catalogSource,
    confirmedStyleId: shirtStyle.id,
    confirmedDesignSourceKey: catalogSource.sourceKey,
    priceActivatedFabricCode: "ODG-007",
    selectedGarment: null,
    designSelections: {
      garmentScopedCustomDetails: customDetails,
    },
    measurements: {},
    sizingMode: "manual",
    futureMeasurementState: measurementState,
    deliveryMethod: null,
    deliveryAddress: {
      addressLine1: "",
      addressLine2: "",
      city: "",
      postalCode: "",
      countryCode: "",
    },
    pickupTime: "",
    customerName: "Alex Test",
    customerEmail: "alex.test@example.com",
    customerPhone: "+31612345678",
    batchType: "INDIVIDUAL",
    customGroupCode: "",
    garmentPieceCount: 2,
    specialInstructions: "",
    leftoverFabricChoice: "Return leftover fabric pieces with garment",
    hasLining: false,
    pricingBreakdown: {},
    shippingSnapshot: {},
    fabricAllocations: bothAutosaveAllocations.fabricAllocations,
    updatedAt: "2026-12-01T16:00:00.000Z",
  } as unknown as GuestDesignDraft;
  const savedBoth = draftRepo.saveFutureDraftV1(step10Draft);
  assert.equal(savedBoth.status, "saved");

  // Step 1: Deselect Short Sleeve (first-selected sleeve), prune fabrics, save, and hard-reload
  const afterDeselectShort = selectStep1GarmentCardPreset({
    currentSelection: step1Both,
    presetId: "shirt_short_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  const survivingOccurrences = buildAuthoritativePhysicalOccurrences({
    sourceKind: "catalogue",
    step1GarmentTypeSelection: afterDeselectShort,
    effectiveGarmentTypeSelection: afterDeselectShort,
  });
  const prunedFabricState = reconcileFutureFabricAllocationState({
    state: fabricState,
    garmentTypeSelection: afterDeselectShort,
    requiredPhysicalOccurrences: survivingOccurrences,
  });
  const afterDeselectAutosave = resolveDraftAutosaveFabricAllocations({
    preservedInvalidHydratedFabricAllocations: null,
    hasUnresolvedHydratedFabricIntegrity: false,
    generatedFabricAllocations: prunedFabricState.fabricAllocations,
  });
  assert.equal(afterDeselectAutosave.blockedByInvalidGeneratedAllocations, false);
  const savedAfterDeselect = draftRepo.saveFutureDraftV1({
    ...step10Draft,
    currentStageId: "garment_type",
    currentStep: 1,
    garmentTypeSelection: afterDeselectShort,
    selectedFabricCode: "ODG-009",
    garmentPieceCount: 1,
    fabricAllocations: afterDeselectAutosave.fabricAllocations,
    updatedAt: "2026-12-01T16:01:00.000Z",
  });
  assert.equal(savedAfterDeselect.status, "saved");

  // Simulate full browser reload from storage
  const loadedAfterReload = draftRepo.loadFutureDraftV1();
  assert.equal(loadedAfterReload.status, "loaded", "Reloaded draft must hydrate cleanly");
  const hydratedDraft = loadedAfterReload.draft!;
  assert.deepEqual(
    hydratedDraft.garmentTypeSelection?.selectedPresetIds,
    ["shirt_long_sleeve"],
    "Only Long Sleeve must survive reload after Step 1 Short Sleeve deselection",
  );
  const hydratedAllocations = resolveDraftHydrationAllocations(hydratedDraft);
  assert.equal(
    hydratedAllocations.status,
    "valid",
    "Reloaded fabric allocations for surviving base:preset:shirt_long_sleeve must hydrate as valid",
  );
  assert.deepEqual(
    hydratedAllocations.fabricAllocations.map((allocation) => ({
      fabricCode: allocation.fabricCode,
      keys: allocation.garmentAssignments.map((assignment) => assignment.garmentKey),
    })),
    [{ fabricCode: "ODG-009", keys: ["base:preset:shirt_long_sleeve"] }],
    "Long Sleeve must retain its OWN Fabric B (ODG-009) across reload",
  );

  const reloadedCustom = reconcileGarmentScopedCustomDetails({
    garmentTypeSelection: hydratedDraft.garmentTypeSelection!,
    style: shirtStyle,
    catalogInspection,
    existingState: hydratedDraft.designSelections.garmentScopedCustomDetails,
  });
  assert.equal(
    reloadedCustom.state.selectionsByGarmentKey["base:preset:shirt_long_sleeve"]
      ?.shirt_pockets,
    "shirt_pocket_2",
    "Long Sleeve must retain its OWN Step 4 details across reload",
  );
  assert.equal(
    reloadedCustom.state.selectionsByGarmentKey["base:shirt"],
    undefined,
    "Deselected Short Sleeve details must not appear as active after reload",
  );

  const reloadedMeasurementGarments = getMeasurementPhysicalGarments({
    garmentTypeSelection: hydratedDraft.garmentTypeSelection!,
    physicalOccurrences: buildAuthoritativePhysicalOccurrences({
      sourceKind: "catalogue",
      step1GarmentTypeSelection: hydratedDraft.garmentTypeSelection!,
      effectiveGarmentTypeSelection: hydratedDraft.garmentTypeSelection!,
    }),
  });
  const reloadedMeasurementPlan = planMeasurementRequirements({
    route: "low_risk",
    garmentTypeSelection: hydratedDraft.garmentTypeSelection!,
    physicalGarments: reloadedMeasurementGarments,
  });
  const reloadedMeasurements = reconcileFutureMeasurementState({
    state: hydratedDraft.futureMeasurementState as ReturnType<
      typeof createEmptyFutureMeasurementState
    >,
    plan: reloadedMeasurementPlan,
  });
  assert.equal(
    getEnteredMeasurementValue(reloadedMeasurements.entered, longLenReq)?.valueCm,
    78,
    "Long Sleeve must retain its OWN shirt_length (78 cm) across reload",
  );
  assert.equal(
    getEnteredMeasurementValue(reloadedMeasurements.entered, longSleeveReq)?.valueCm,
    64,
    "Long Sleeve must retain its OWN long_sleeve_length (64 cm) across reload",
  );

  // Tailoring measurement projection must resolve clean label for base:preset:shirt_long_sleeve
  const tailoringReadout = projectTailoringMeasurementReadout(reloadedMeasurements);
  assert.ok(tailoringReadout && tailoringReadout.length === 1);
  assert.equal(
    tailoringReadout[0]?.garments[0]?.label.includes("base:preset:"),
    false,
    `Tailoring readout must never expose raw key; got "${tailoringReadout[0]?.garments[0]?.label}"`,
  );

  // Reverse-order check: select Long Sleeve first (owns base:shirt), add Short Sleeve
  // (owns base:preset:shirt_short_sleeve), assign distinct fabrics, deselect Long Sleeve, reload
  const longFirst = selectStep1GarmentCardPreset({
    currentSelection: {
      garmentTypes: [],
      demographic: "male",
      audienceSelection: { schemaVersion: 1, demographics: ["male"] },
      constructionByGarment: {},
    },
    presetId: "shirt_long_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  const longThenShort = selectStep1GarmentCardPreset({
    currentSelection: longFirst,
    presetId: "shirt_short_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  const reverseOccurrences = buildAuthoritativePhysicalOccurrences({
    sourceKind: "catalogue",
    step1GarmentTypeSelection: longThenShort,
    effectiveGarmentTypeSelection: longThenShort,
  });
  let reverseFabric = FabricAllocationStateEngine.initialize();
  const revA = assignFutureFabricToGarment({
    state: reverseFabric,
    garmentTypeSelection: longThenShort,
    fabrics,
    garmentKey: "base:shirt",
    fabricCode: "ODG-009",
    requiredPhysicalOccurrences: reverseOccurrences,
  });
  assert.equal(revA.status, "assigned");
  reverseFabric = revA.state;
  const revB = assignFutureFabricToGarment({
    state: reverseFabric,
    garmentTypeSelection: longThenShort,
    fabrics,
    garmentKey: "base:preset:shirt_short_sleeve",
    fabricCode: "ODG-007",
    requiredPhysicalOccurrences: reverseOccurrences,
  });
  assert.equal(revB.status, "assigned");
  reverseFabric = revB.state;

  const afterDeselectLong = selectStep1GarmentCardPreset({
    currentSelection: longThenShort,
    presetId: "shirt_long_sleeve",
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  const survivingShortOccurrences = buildAuthoritativePhysicalOccurrences({
    sourceKind: "catalogue",
    step1GarmentTypeSelection: afterDeselectLong,
    effectiveGarmentTypeSelection: afterDeselectLong,
  });
  const prunedReverseFabric = reconcileFutureFabricAllocationState({
    state: reverseFabric,
    garmentTypeSelection: afterDeselectLong,
    requiredPhysicalOccurrences: survivingShortOccurrences,
  });
  const reverseAutosave = resolveDraftAutosaveFabricAllocations({
    preservedInvalidHydratedFabricAllocations: null,
    hasUnresolvedHydratedFabricIntegrity: false,
    generatedFabricAllocations: prunedReverseFabric.fabricAllocations,
  });
  assert.equal(reverseAutosave.blockedByInvalidGeneratedAllocations, false);
  const reverseSaved = draftRepo.saveFutureDraftV1({
    ...step10Draft,
    garmentTypeSelection: afterDeselectLong,
    selectedFabricCode: "ODG-007",
    fabricAllocations: reverseAutosave.fabricAllocations,
    updatedAt: "2026-12-01T16:02:00.000Z",
  });
  assert.equal(reverseSaved.status, "saved");
  const reverseLoaded = draftRepo.loadFutureDraftV1();
  assert.equal(reverseLoaded.status, "loaded");
  const reverseHydration = resolveDraftHydrationAllocations(reverseLoaded.draft!);
  assert.equal(reverseHydration.status, "valid");
  assert.deepEqual(
    reverseHydration.fabricAllocations.map((allocation) => ({
      fabricCode: allocation.fabricCode,
      keys: allocation.garmentAssignments.map((assignment) => assignment.garmentKey),
    })),
    [{ fabricCode: "ODG-007", keys: ["base:preset:shirt_short_sleeve"] }],
    "Reverse-order deselection must preserve Short Sleeve on base:preset:shirt_short_sleeve with its own fabric",
  );
}

console.log("PASS: Step 1 multi-sleeve selection end-to-end suite (20 cards, persistence, key stability, Steps 2-10, removal, wearers, wording)");
