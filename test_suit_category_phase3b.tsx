import assert from "node:assert/strict";
import { createElement } from "react";
import { act, create, type ReactTestInstance } from "react-test-renderer";
import { SEED_CUSTOM_DETAIL_CATALOG } from "./src/config/GarmentDetailsConfig.js";
import {
  inspectCustomDetailCatalog,
  normalizeCustomDetailCatalog,
} from "./src/utils/catalogHelpers.js";
import {
  calculateGarmentScopedCustomDetailsPricing,
  reconcileGarmentScopedCustomDetails,
  validateGarmentScopedCustomDetailsCompletion,
} from "./src/utils/garmentScopedCustomDetailsDomain.js";
import {
  createEmptyGarmentScopedCustomDetailsState,
  setGarmentScopedCustomDetailSelection,
} from "./src/utils/garmentScopedCustomDetailsState.js";
import { createEmptyAdditionalGarmentConstructionState } from "./src/utils/additionalGarmentConstructionState.js";
import { projectFutureCustomDetailsCatalogue } from "./src/utils/futureCustomDetailsCatalogue.js";
import {
  STEP_1_GARMENT_CARD_PRESETS,
  STEP_1_GARMENT_CATEGORY_GROUPS,
} from "./src/utils/garmentConstructionPricing.js";
import {
  DEFAULT_FEMALE_SUIT_TROUSER_FIT_OPTION_ID,
  FEMALE_SUIT_TROUSER_FIT_OPTIONS,
  SUIT_STEP1_SUBGROUP_CONTROLS,
  type FemaleSuitTrouserFitOptionId,
} from "./src/utils/suitCategoryConfig.js";
import { STEP1_GARMENT_PRESET_REFERENCE_IMAGES } from "./src/utils/step1GarmentReferenceImages.js";
import {
  applyStep1SuitBundleQuickAdd,
  getSelectedStep1PresetIds,
  reconcileGarmentTypeStepSelection,
  selectStep1GarmentCardPreset,
} from "./src/utils/garmentTypeStepState.js";
import {
  getGarmentKeyForStep1Preset,
  getStep1BaseGarmentSpecs,
  resolveStep1SiblingSleeveDisplayLabel,
} from "./src/utils/garmentLengthVariant.js";
import {
  GarmentTypeStep,
  formatGarmentTypeStepEuro,
} from "./src/components/GarmentTypeStep.js";
import {
  AI_TRY_ON_ORDER_FIELD_ORDER,
  AI_TRY_ON_VISIBLE_OPTIONS,
} from "./src/utils/aiTryOnOrderDetails.js";
import type {
  GarmentTypeStepSelection,
  Step1GarmentCardPresetId,
} from "./src/types.js";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const catalog = normalizeCustomDetailCatalog(SEED_CUSTOM_DETAIL_CATALOG);
const catalogInspection = inspectCustomDetailCatalog([]);

const textContent = (node: ReactTestInstance | string | null): string =>
  typeof node === "string"
    ? node
    : node
      ? node.children
          .map((child) => textContent(child as ReactTestInstance | string))
          .join("")
      : "";

// 1. Catalog Seed, Preset & Config Integrity for Women's Suit Trouser Fit
{
  const slimOption = catalog.find((o) => o.id === "trouser_fit_slim");
  const looseOption = catalog.find((o) => o.id === "trouser_fit_loose");
  assert.ok(slimOption && slimOption.active);
  assert.ok(looseOption && looseOption.active);
  assert.equal(slimOption.selectionGroup, "trouser_fit");
  assert.equal(looseOption.selectionGroup, "trouser_fit");
  assert.equal(slimOption.label, "Slim Fit");
  assert.equal(looseOption.label, "Loose Fit");
  assert.equal(slimOption.priceCents, 0);
  assert.equal(looseOption.priceCents, 0);
  assert.equal(slimOption.required, false);
  assert.equal(looseOption.required, false);
  assert.deepEqual([...(slimOption.eligibleDemographics || [])], ["female"]);
  assert.deepEqual([...(looseOption.eligibleDemographics || [])], ["female"]);

  assert.equal(DEFAULT_FEMALE_SUIT_TROUSER_FIT_OPTION_ID, "trouser_fit_slim");
  assert.deepEqual(
    FEMALE_SUIT_TROUSER_FIT_OPTIONS.map((o) => [o.optionId, o.label]),
    [
      ["trouser_fit_slim", "Slim Fit"],
      ["trouser_fit_loose", "Loose Fit"],
    ],
  );

  const femaleSuitTrouserPreset = STEP_1_GARMENT_CARD_PRESETS.find(
    (p) => p.id === "female_suit_trouser",
  );
  assert.ok(femaleSuitTrouserPreset);
  assert.equal(femaleSuitTrouserPreset.garmentType, "trouser");
  assert.equal(femaleSuitTrouserPreset.label, "Trouser — Female Suit");
  assert.equal(femaleSuitTrouserPreset.compactInGroupOnly, true);
  assert.equal(femaleSuitTrouserPreset.step4AllowedOptionIds, null);
  assert.equal(
    STEP1_GARMENT_PRESET_REFERENCE_IMAGES.female_suit_trouser.filename,
    "ankara-trouser.webp",
  );

  const suitsGroup = STEP_1_GARMENT_CATEGORY_GROUPS.find((g) => g.groupId === "suits");
  assert.ok(suitsGroup?.presetIds.includes("female_suit_trouser"));
  assert.deepEqual(
    SUIT_STEP1_SUBGROUP_CONTROLS.female_suit.sets[0].presetIds,
    ["female_suit_jacket", "female_suit_trouser"],
  );
  assert.deepEqual(
    SUIT_STEP1_SUBGROUP_CONTROLS.female_suit.bottomPieceToggles.map((b) => b.presetId),
    ["female_suit_trouser", "skirt", "long_skirt"],
  );

  console.log("PASS: 1. Phase 3B Catalog, Preset & Config Integrity");
}

// 2. Step 1 GarmentTypeStep UI (Slim Fit / Loose Fit Selector Inside Female Suit Only)
{
  let selectedFit: FemaleSuitTrouserFitOptionId = "trouser_fit_slim";
  let quickAddFired: readonly Step1GarmentCardPresetId[] | null = null;
  let presetToggled: Step1GarmentCardPresetId | null = null;
  let renderer!: ReturnType<typeof create>;

  act(() => {
    renderer = create(
      createElement(GarmentTypeStep, {
        selectedGarmentTypes: [],
        selectedPresetIds: [],
        selectedDemographics: ["female"],
        selectedFemaleSuitTrouserFit: selectedFit,
        onFemaleSuitTrouserFitChange: (fit) => {
          selectedFit = fit;
        },
        normalizedCustomDetailCatalog: catalog,
        onGarmentTypesChange: () => undefined,
        onDemographicsChange: () => undefined,
        onConstructionDefaultsChange: () => undefined,
        onPresetToggle: (pid) => {
          presetToggled = pid;
        },
        onPresetsQuickAdd: (pids) => {
          quickAddFired = pids;
        },
      }),
    );
  });

  const maleSubGroup = renderer.root.findByProps({
    "data-testid": "step1-category-subgroup-male_suit",
  });
  const femaleSubGroup = renderer.root.findByProps({
    "data-testid": "step1-category-subgroup-female_suit",
  });

  // Never emits a duplicate standalone photo card for female_suit_trouser
  assert.equal(
    renderer.root.findAllByProps({
      "data-testid": "step1-garment-card-female_suit_trouser",
    }).length,
    0,
  );

  // Selector appears ONLY inside Female Suit
  assert.equal(
    maleSubGroup.findAllByProps({
      "data-testid": "step1-female-suit-trouser-fit-selector",
    }).length,
    0,
  );
  assert.ok(
    femaleSubGroup.findByProps({
      "data-testid": "step1-female-suit-trouser-fit-selector",
    }),
  );

  const slimBtn = femaleSubGroup.findByProps({
    "data-testid": "step1-female-suit-trouser-fit-slim",
  });
  const looseBtn = femaleSubGroup.findByProps({
    "data-testid": "step1-female-suit-trouser-fit-loose",
  });
  const femaleTrouserToggle = femaleSubGroup.findByProps({
    "data-testid": "step1-garment-select-female_suit_trouser",
  });
  const femaleTrouserSuitSetBtn = femaleSubGroup.findByProps({
    "data-testid": "step1-suit-set-female_trouser_suit",
  });

  assert.equal(slimBtn.props["aria-pressed"], true);
  assert.equal(looseBtn.props["aria-pressed"], false);
  assert.ok(textContent(femaleTrouserToggle).includes("Trouser Only"));
  assert.ok(textContent(femaleTrouserToggle).includes(formatGarmentTypeStepEuro(75)));
  assert.ok(textContent(femaleTrouserSuitSetBtn).includes(formatGarmentTypeStepEuro(185)));

  act(() => {
    looseBtn.props.onClick();
  });
  assert.equal(selectedFit, "trouser_fit_loose");

  act(() => {
    renderer.update(
      createElement(GarmentTypeStep, {
        selectedGarmentTypes: ["suit_jacket", "trouser"],
        selectedPresetIds: ["female_suit_jacket", "female_suit_trouser"],
        selectedDemographics: ["female"],
        selectedFemaleSuitTrouserFit: selectedFit,
        onFemaleSuitTrouserFitChange: (fit) => {
          selectedFit = fit;
        },
        normalizedCustomDetailCatalog: catalog,
        onGarmentTypesChange: () => undefined,
        onDemographicsChange: () => undefined,
        onConstructionDefaultsChange: () => undefined,
        onPresetToggle: (pid) => {
          presetToggled = pid;
        },
        onPresetsQuickAdd: (pids) => {
          quickAddFired = pids;
        },
      }),
    );
  });

  const updatedFemaleSubGroup = renderer.root.findByProps({
    "data-testid": "step1-category-subgroup-female_suit",
  });
  assert.equal(
    updatedFemaleSubGroup.findByProps({
      "data-testid": "step1-female-suit-trouser-fit-loose",
    }).props["aria-pressed"],
    true,
  );
  assert.ok(
    textContent(
      updatedFemaleSubGroup.findByProps({
        "data-testid": "step1-garment-select-female_suit_trouser",
      }),
    ).includes("Loose Fit"),
  );

  act(() => {
    updatedFemaleSubGroup
      .findByProps({ "data-testid": "step1-garment-select-female_suit_trouser" })
      .props.onClick();
  });
  assert.equal(presetToggled, "female_suit_trouser");

  act(() => {
    updatedFemaleSubGroup
      .findByProps({ "data-testid": "step1-suit-set-female_trouser_suit" })
      .props.onClick();
  });
  assert.deepEqual(quickAddFired, ["female_suit_jacket", "female_suit_trouser"]);

  const renderedText = textContent(renderer.root);
  assert.equal(/\b(kaftan|knicker)\b/i.test(renderedText), false);

  console.log("PASS: 2. Step 1 Women's Suit Trouser Fit Selector UI");
}

// 3. Couple Dual-Suit Independent Trousers (Order-Independent) & Disambiguation
{
  const emptySelection: GarmentTypeStepSelection = {
    garmentTypes: [],
    demographic: "unisex",
    constructionByGarment: {},
  };

  // Order A: Male 3-Piece Suit first, then Female Trouser Suit
  const maleThenFemale = applyStep1SuitBundleQuickAdd({
    currentSelection: applyStep1SuitBundleQuickAdd({
      currentSelection: emptySelection,
      presetIds: ["male_suit_jacket", "male_waistcoat", "trouser"],
      normalizedCustomDetailCatalog: catalog,
    }),
    presetIds: ["female_suit_jacket", "female_suit_trouser"],
    normalizedCustomDetailCatalog: catalog,
  });

  // Order B: Female Trouser Suit first, then Male 2-Piece Suit
  const femaleThenMale = applyStep1SuitBundleQuickAdd({
    currentSelection: applyStep1SuitBundleQuickAdd({
      currentSelection: emptySelection,
      presetIds: ["female_suit_jacket", "female_suit_trouser"],
      normalizedCustomDetailCatalog: catalog,
    }),
    presetIds: ["male_suit_jacket", "trouser"],
    normalizedCustomDetailCatalog: catalog,
  });

  for (const selection of [maleThenFemale, femaleThenMale]) {
    const specs = getStep1BaseGarmentSpecs(selection);
    const trouserSpecs = specs.filter((s) => s.garmentType === "trouser");
    assert.equal(
      trouserSpecs.length,
      2,
      "Couple Suit order must emit two independent trouser occurrences regardless of selection order",
    );
    const maleTrouserKey = getGarmentKeyForStep1Preset(selection, "trouser");
    const femaleSuitTrouserKey = getGarmentKeyForStep1Preset(
      selection,
      "female_suit_trouser",
    );
    assert.ok(maleTrouserKey && femaleSuitTrouserKey);
    assert.notEqual(maleTrouserKey, femaleSuitTrouserKey);
    assert.deepEqual(
      trouserSpecs.map((s) => s.key).sort(),
      [femaleSuitTrouserKey, maleTrouserKey].sort(),
    );
    assert.equal(
      resolveStep1SiblingSleeveDisplayLabel(selection, maleTrouserKey),
      null,
      "Primary Trouser keeps broad 'Trouser' display fallback alongside female_suit_trouser",
    );
    assert.equal(
      resolveStep1SiblingSleeveDisplayLabel(selection, femaleSuitTrouserKey),
      "Trouser — Female Suit",
    );

    const coupleRec = reconcileGarmentScopedCustomDetails({
      garmentTypeSelection: selection,
      additionalGarments: [],
      additionalGarmentConstructions: createEmptyAdditionalGarmentConstructionState(),
      style: null,
      catalogInspection,
      existingState: undefined,
    });
    assert.equal(
      coupleRec.applicabilityByGarmentKey
        .get(maleTrouserKey)
        ?.groups.some((g) => g.selectionGroup === "trouser_fit"),
      false,
      "Male trouser must never receive trouser_fit regardless of selection order",
    );
    assert.equal(
      coupleRec.applicabilityByGarmentKey
        .get(femaleSuitTrouserKey)
        ?.groups.some((g) => g.selectionGroup === "trouser_fit"),
      true,
      "Female suit trouser must always receive trouser_fit regardless of selection order",
    );
  }

  // Male 2-Piece + Female 2-Piece Trouser Suit = 6 half-fabric units (2*2 jackets + 2*1 trousers), €370
  const coupleTwoByTwo = applyStep1SuitBundleQuickAdd({
    currentSelection: applyStep1SuitBundleQuickAdd({
      currentSelection: emptySelection,
      presetIds: ["male_suit_jacket", "trouser"],
      normalizedCustomDetailCatalog: catalog,
    }),
    presetIds: ["female_suit_jacket", "female_suit_trouser"],
    normalizedCustomDetailCatalog: catalog,
  });
  const totalCents = getSelectedStep1PresetIds(coupleTwoByTwo).reduce((sum, pid) => {
    const pricing = coupleTwoByTwo.constructionByPresetId?.[pid];
    return sum + (pricing?.status === "resolved" ? pricing.totalPriceCents : 0);
  }, 0);
  assert.equal(totalCents, 37000);

  console.log("PASS: 3. Couple Independent Trousers & Disambiguation");
}

// 4. Step 4 Scoped `trouser_fit` Applicability, Zero-Cost Pricing, Persistence & AI Try-On
{
  const coupleSelection = applyStep1SuitBundleQuickAdd({
    currentSelection: applyStep1SuitBundleQuickAdd({
      currentSelection: {
        garmentTypes: [],
        demographic: "unisex",
        constructionByGarment: {},
      },
      presetIds: ["male_suit_jacket", "male_waistcoat", "trouser"],
      normalizedCustomDetailCatalog: catalog,
    }),
    presetIds: ["female_suit_jacket", "female_suit_trouser"],
    normalizedCustomDetailCatalog: catalog,
  });

  const additionalConstructions = createEmptyAdditionalGarmentConstructionState();
  const withLooseFit = setGarmentScopedCustomDetailSelection(
    createEmptyGarmentScopedCustomDetailsState(),
    "base:preset:female_suit_trouser",
    "trouser_fit",
    "trouser_fit_loose",
  );

  const reconciliation = reconcileGarmentScopedCustomDetails({
    garmentTypeSelection: coupleSelection,
    additionalGarments: [],
    additionalGarmentConstructions: additionalConstructions,
    style: null,
    catalogInspection,
    existingState: withLooseFit,
  });

  const maleTrouserApp = reconciliation.applicabilityByGarmentKey.get("base:trouser");
  const femaleTrouserApp = reconciliation.applicabilityByGarmentKey.get(
    "base:preset:female_suit_trouser",
  );
  assert.ok(maleTrouserApp && femaleTrouserApp);
  assert.equal(
    maleTrouserApp.groups.some((g) => g.selectionGroup === "trouser_fit"),
    false,
    "Male trouser must NEVER expose trouser_fit in couple order",
  );
  const femaleFitGroup = femaleTrouserApp.groups.find(
    (g) => g.selectionGroup === "trouser_fit",
  );
  assert.ok(femaleFitGroup, "Female suit trouser must expose trouser_fit");
  assert.equal(femaleFitGroup.required, false);
  assert.deepEqual(
    femaleFitGroup.options.map((o) => o.id),
    ["trouser_fit_slim", "trouser_fit_loose"],
  );
  assert.equal(
    reconciliation.state.selectionsByGarmentKey["base:preset:female_suit_trouser"]
      ?.trouser_fit,
    "trouser_fit_loose",
    "Loose Fit selection persists across domain reconciliation even before style selection",
  );

  const pricing = calculateGarmentScopedCustomDetailsPricing({
    reconciliation,
    catalogInspection,
  });
  assert.equal(pricing.status, "exact");
  if (pricing.status === "exact") {
    assert.equal(
      pricing.subtotalCents,
      0,
      "trouser_fit adds zero extra construction cost",
    );
  }
  const completion = validateGarmentScopedCustomDetailsCompletion({
    earlierStagesComplete: true,
    reconciliation,
  });
  assert.equal(completion.status, "complete");

  const coupleCatalogue = projectFutureCustomDetailsCatalogue({
    garmentTypeSelection: coupleSelection,
    style: null,
    reconciliation,
    activeOptions: catalogInspection.activeOptions,
    additionalGarments: [],
    additionalGarmentConstructions: additionalConstructions,
    showAdditionalClothesCosts: true,
  });
  const fitGroups = coupleCatalogue.coreGroups.filter(
    (g) => g.selectionGroup === "trouser_fit",
  );
  assert.equal(fitGroups.length, 1);
  assert.deepEqual(
    fitGroups[0].occurrences.map((o) => o.subject.garmentKey),
    ["base:preset:female_suit_trouser"],
  );

  // Female-only regular trouser ALSO receives trouser_fit
  const femaleOnlyTrouserSelection = selectStep1GarmentCardPreset({
    currentSelection: reconcileGarmentTypeStepSelection({
      selectedGarmentTypes: [],
      selectedDemographic: "female",
      normalizedCustomDetailCatalog: catalog,
    }).selection,
    presetId: "trouser",
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  const femaleOnlyRec = reconcileGarmentScopedCustomDetails({
    garmentTypeSelection: femaleOnlyTrouserSelection,
    additionalGarments: [],
    additionalGarmentConstructions: additionalConstructions,
    style: null,
    catalogInspection,
    existingState: undefined,
  });
  assert.equal(
    femaleOnlyRec.applicabilityByGarmentKey
      .get("base:trouser")
      ?.groups.some((g) => g.selectionGroup === "trouser_fit"),
    true,
  );

  // Male-only trouser hides trouser_fit cleanly with ZERO empty core group card
  const maleOnlyTrouserSelection = selectStep1GarmentCardPreset({
    currentSelection: reconcileGarmentTypeStepSelection({
      selectedGarmentTypes: [],
      selectedDemographic: "male",
      normalizedCustomDetailCatalog: catalog,
    }).selection,
    presetId: "trouser",
    normalizedCustomDetailCatalog: catalog,
  }).selection;
  const maleOnlyRec = reconcileGarmentScopedCustomDetails({
    garmentTypeSelection: maleOnlyTrouserSelection,
    additionalGarments: [],
    additionalGarmentConstructions: additionalConstructions,
    style: null,
    catalogInspection,
    existingState: undefined,
  });
  const maleOnlyCatalogue = projectFutureCustomDetailsCatalogue({
    garmentTypeSelection: maleOnlyTrouserSelection,
    style: null,
    reconciliation: maleOnlyRec,
    activeOptions: catalogInspection.activeOptions,
    additionalGarments: [],
    additionalGarmentConstructions: additionalConstructions,
    showAdditionalClothesCosts: true,
  });
  assert.equal(
    maleOnlyCatalogue.coreGroups.some((g) => g.selectionGroup === "trouser_fit"),
    false,
    "Male-only trouser order must omit trouser_fit completely",
  );

  // AI Try-On Order Details exposes trouser_fit cleanly under "Fit"
  assert.equal(AI_TRY_ON_ORDER_FIELD_ORDER.includes("Fit"), true);
  assert.deepEqual(AI_TRY_ON_VISIBLE_OPTIONS.get("trouser_fit_slim"), {
    field: "Fit",
    label: "Slim Fit",
  });
  assert.deepEqual(AI_TRY_ON_VISIBLE_OPTIONS.get("trouser_fit_loose"), {
    field: "Fit",
    label: "Loose Fit",
  });

  console.log("PASS: 4. Step 4 Scoped trouser_fit, Pricing, Catalogue Projection & AI Try-On");
}
