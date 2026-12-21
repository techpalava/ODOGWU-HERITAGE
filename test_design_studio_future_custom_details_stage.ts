import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createElement, useRef, useState } from "react";
import { act, create, type ReactTestInstance } from "react-test-renderer";
import { DormantFutureCustomDetailsStep } from "./src/components/DormantFutureCustomDetailsStep";
import { DesignStudioOrderSummary } from "./src/components/DesignStudioOrderSummary";
import { SEED_CUSTOM_DETAIL_CATALOG } from "./src/config/GarmentDetailsConfig";
import { inspectCustomDetailCatalog } from "./src/utils/catalogHelpers";
import {
  calculateGarmentScopedCustomDetailsPricing,
  projectAuthorizedAdditionalGarmentAssignments,
  reconcileGarmentScopedCustomDetails,
  reconcileGarmentScopedPersonalizedInputs,
  resolveFutureCustomDetailPhysicalSubjects,
  validateGarmentScopedCustomDetailsCompletion,
} from "./src/utils/garmentScopedCustomDetailsDomain";
import {
  clearGarmentScopedCustomDetailSelection,
  createEmptyGarmentScopedCustomDetailsState,
  setGarmentScopedCustomDetailSelection,
} from "./src/utils/garmentScopedCustomDetailsState";
import {
  createEmptyGarmentScopedCustomDetailInputs,
  PERSONALIZED_ADDITIONAL_REQUIREMENT_OPTION_ID,
  PERSONALIZED_ADDITIONAL_REQUIREMENT_SELECTION_GROUP,
  setGarmentScopedCustomDetailText,
} from "./src/utils/garmentScopedCustomDetailInputsState";
import { projectFutureCustomDetailsCatalogue } from "./src/utils/futureCustomDetailsCatalogue";
import {
  createCatalogueAdditionalGarmentSelection,
  projectCatalogueStep1PhysicalOccurrences,
} from "./src/utils/additionalGarmentDomain";
import {
  reconcileAdditionalGarmentConstructionState,
} from "./src/utils/additionalGarmentConstructionState";
import type { TraditionalAccessory } from "./src/utils/decorativePricing";
import {
  SHOW_STUDIO_TRADITIONAL_ACCESSORIES,
  TRADITIONAL_ACCESSORY_DESCRIPTIONS,
  TRADITIONAL_ACCESSORY_OPTIONS,
  getTraditionalAccessoryPrice,
} from "./src/utils/decorativePricing";
import { TRADITIONAL_ACCESSORY_IMAGES } from "./src/utils/traditionalAccessoryImages";
import {
  NECK_DESIGN_IMAGES,
  NECK_DESIGN_OPTION_IDS,
} from "./src/utils/neckDesignImages";
import type {
  DecorativeFeature,
  DesignSelections,
  DesignStudioStageId,
  FabricGarmentAssignment,
} from "./src/types";
import { createDormantDesignStudioJourneyState } from "./src/utils/designStudioJourneyMode";
import { reconcileGarmentTypeStepSelection } from "./src/utils/garmentTypeStepState";
import { resolveGarmentConstructionPricing } from "./src/utils/garmentConstructionPricing";
import type { LiveOrderSummaryView } from "./src/utils/designStudioLiveOrderSummary";

const catalogInspection = inspectCustomDetailCatalog(SEED_CUSTOM_DETAIL_CATALOG);
const garmentTypeSelection = reconcileGarmentTypeStepSelection({
  selectedGarmentTypes: ["shirt", "kaftan"],
  selectedDemographic: "male",
  normalizedCustomDetailCatalog: catalogInspection.activeOptions,
}).selection;
const subjectResolution = resolveFutureCustomDetailPhysicalSubjects(
  garmentTypeSelection,
);
assert.deepEqual(
  subjectResolution.subjects.map((subject) => subject.garmentKey),
  ["base:shirt", "base:kaftan"],
);

const initial = reconcileGarmentScopedCustomDetails({
  garmentTypeSelection,
  catalogInspection,
  existingState: createEmptyGarmentScopedCustomDetailsState(),
});
const shirtNeck = initial.applicabilityByGarmentKey
  .get("base:shirt")
  ?.groups.find((group) => group.selectionGroup === "neck_design")?.options[0];
const kaftanNeck = initial.applicabilityByGarmentKey
  .get("base:kaftan")
  ?.groups.find((group) => group.selectionGroup === "neck_design")?.options[0];
assert.ok(shirtNeck);
assert.ok(kaftanNeck);

let scopedState = initial.state;
initial.subjects.forEach((subject) => {
  initial.applicabilityByGarmentKey
    .get(subject.garmentKey)
    ?.groups.filter((group) => group.required)
    .forEach((group) => {
      scopedState = setGarmentScopedCustomDetailSelection(
        scopedState,
        subject.garmentKey,
        group.selectionGroup,
        group.allowMultiple ? [group.options[0].id] : group.options[0].id,
      );
    });
});
scopedState = setGarmentScopedCustomDetailSelection(
  scopedState,
  "base:shirt",
  "neck_design",
  shirtNeck.id,
);
scopedState = setGarmentScopedCustomDetailSelection(
  scopedState,
  "base:kaftan",
  "neck_design",
  kaftanNeck.id,
);
const selected = reconcileGarmentScopedCustomDetails({
  garmentTypeSelection,
  catalogInspection,
  existingState: scopedState,
});
assert.equal(
  selected.state.selectionsByGarmentKey["base:shirt"]?.neck_design,
  shirtNeck.id,
);
assert.equal(
  selected.state.selectionsByGarmentKey["base:kaftan"]?.neck_design,
  kaftanNeck.id,
);
assert.equal(
  calculateGarmentScopedCustomDetailsPricing({
    reconciliation: selected,
    catalogInspection,
  }).lines.filter((line) => line.selectionGroup === "neck_design").length,
  2,
);

const personalizedState = setGarmentScopedCustomDetailSelection(
  selected.state,
  "base:shirt",
  PERSONALIZED_ADDITIONAL_REQUIREMENT_SELECTION_GROUP,
  PERSONALIZED_ADDITIONAL_REQUIREMENT_OPTION_ID,
);
const personalizedReconciliation = reconcileGarmentScopedCustomDetails({
  garmentTypeSelection,
  catalogInspection,
  existingState: personalizedState,
});
let personalizedInputs = reconcileGarmentScopedPersonalizedInputs({
  reconciliation: personalizedReconciliation,
  catalogInspection,
  existingInputs: createEmptyGarmentScopedCustomDetailInputs(),
});
assert.equal(
  validateGarmentScopedCustomDetailsCompletion({
    earlierStagesComplete: true,
    reconciliation: personalizedReconciliation,
    personalizedInputs,
  }).status,
  "incomplete",
);
personalizedInputs = reconcileGarmentScopedPersonalizedInputs({
  reconciliation: personalizedReconciliation,
  catalogInspection,
  existingInputs: setGarmentScopedCustomDetailText({
    state: personalizedInputs.state,
    garmentKey: "base:shirt",
    selectionGroup: PERSONALIZED_ADDITIONAL_REQUIREMENT_SELECTION_GROUP,
    optionId: PERSONALIZED_ADDITIONAL_REQUIREMENT_OPTION_ID,
    text: "Please add a family crest on the left chest.",
  }).state,
});
assert.equal(
  validateGarmentScopedCustomDetailsCompletion({
    earlierStagesComplete: true,
    reconciliation: personalizedReconciliation,
    personalizedInputs,
  }).status,
  "pricing_pending",
);

assert.equal(
  createDormantDesignStudioJourneyState({
    persistedDraft: {
      currentStageId: "custom_details",
      garmentTypeSelection,
    },
    normalizedCustomDetailCatalog: catalogInspection.activeOptions,
    isFabricStageComplete: true,
  }).currentStageId,
  "custom_details",
);

const textContent = (node: ReactTestInstance | string | null): string =>
  typeof node === "string"
    ? node
    : node
      ? node.children
        .map((child) => textContent(child as ReactTestInstance | string))
        .join("")
      : "";

const neckLayoutGarmentTypeSelection = reconcileGarmentTypeStepSelection({
  selectedGarmentTypes: ["shirt"],
  selectedDemographic: "male",
  normalizedCustomDetailCatalog: catalogInspection.activeOptions,
}).selection;
let neckLayoutReconciliation = reconcileGarmentScopedCustomDetails({
  garmentTypeSelection: neckLayoutGarmentTypeSelection,
  catalogInspection,
  existingState: createEmptyGarmentScopedCustomDetailsState(),
});
let neckLayoutInputs = reconcileGarmentScopedPersonalizedInputs({
  reconciliation: neckLayoutReconciliation,
  catalogInspection,
  existingInputs: createEmptyGarmentScopedCustomDetailInputs(),
});
let neckLayoutCatalogue = projectFutureCustomDetailsCatalogue({
  garmentTypeSelection: neckLayoutGarmentTypeSelection,
  style: null,
  reconciliation: neckLayoutReconciliation,
  activeOptions: catalogInspection.activeOptions,
  additionalGarments: [],
});
let neckLayoutCompletion = validateGarmentScopedCustomDetailsCompletion({
  earlierStagesComplete: true,
  reconciliation: neckLayoutReconciliation,
  personalizedInputs: neckLayoutInputs,
});
let neckLayoutPricing = calculateGarmentScopedCustomDetailsPricing({
  reconciliation: neckLayoutReconciliation,
  catalogInspection,
});

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let neckRenderer!: ReturnType<typeof create>;
let personalizedLayoutRenderer: ReturnType<typeof create> | null = null;
const refreshNeckLayout = (
  nextState: typeof neckLayoutReconciliation.state,
  nextInputs = neckLayoutInputs.state,
) => {
  neckLayoutReconciliation = reconcileGarmentScopedCustomDetails({
    garmentTypeSelection: neckLayoutGarmentTypeSelection,
    catalogInspection,
    existingState: nextState,
  });
  neckLayoutInputs = reconcileGarmentScopedPersonalizedInputs({
    reconciliation: neckLayoutReconciliation,
    catalogInspection,
    existingInputs: nextInputs,
  });
  neckLayoutCatalogue = projectFutureCustomDetailsCatalogue({
    garmentTypeSelection: neckLayoutGarmentTypeSelection,
    style: null,
    reconciliation: neckLayoutReconciliation,
    activeOptions: catalogInspection.activeOptions,
    additionalGarments: [],
  });
  neckLayoutCompletion = validateGarmentScopedCustomDetailsCompletion({
    earlierStagesComplete: true,
    reconciliation: neckLayoutReconciliation,
    personalizedInputs: neckLayoutInputs,
  });
  neckLayoutPricing = calculateGarmentScopedCustomDetailsPricing({
    reconciliation: neckLayoutReconciliation,
    catalogInspection,
  });
  neckRenderer.update(createNeckStep());
  personalizedLayoutRenderer?.update(
    createNeckStep({ stage: "personalized_additions" }),
  );
};
const createNeckStep = ({
  stage = "custom_details",
  constructionBreakdown = { status: "complete" as const, rows: [] },
  constructionSubtotal = 0,
  orderLevelCustomDetailsPrice = 0,
  designSelections = {},
  showTraditionalAccessories,
  onDecorativeFeatureEnable = () => undefined,
  onDecorativeFeatureDisable = () => undefined,
  onDecorativeFeatureGarmentAssign = () => undefined,
  onClearDecorativeFeatures = () => undefined,
  onAccessoryToggle = () => undefined,
  onClearAccessories = () => undefined,
}: {
  stage?: "custom_details" | "personalized_additions";
  constructionBreakdown?: Parameters<typeof DormantFutureCustomDetailsStep>[0]["constructionBreakdown"];
  constructionSubtotal?: number | null;
  orderLevelCustomDetailsPrice?: number;
  designSelections?: DesignSelections;
  showTraditionalAccessories?: boolean;
  onDecorativeFeatureEnable?: (feature: DecorativeFeature) => void;
  onDecorativeFeatureDisable?: (feature: DecorativeFeature) => void;
  onDecorativeFeatureGarmentAssign?: (
    feature: DecorativeFeature,
    garmentKey: string,
    assigned: boolean,
  ) => void;
  onClearDecorativeFeatures?: () => void;
  onAccessoryToggle?: (accessory: TraditionalAccessory) => void;
  onClearAccessories?: () => void;
} = {}) =>
  createElement(DormantFutureCustomDetailsStep, {
    stage,
    reconciliation: neckLayoutReconciliation,
    catalogue: neckLayoutCatalogue,
    personalizedInputs: neckLayoutInputs.state,
    completion: neckLayoutCompletion,
    pricing: neckLayoutPricing,
    orderLevelCustomDetailsPrice,
    constructionBreakdown,
    constructionSubtotal,
    designSelections,
    showTraditionalAccessories,
    selectedStyle: null,
    additionalGarments: [],
    additionalGarmentConstructionOptions: [],
    onSingleSelect: (garmentKey, selectionGroup, optionId) => {
      refreshNeckLayout(
        setGarmentScopedCustomDetailSelection(
          neckLayoutReconciliation.state,
          garmentKey,
          selectionGroup,
          optionId,
        ),
      );
    },
    onClearSelection: (garmentKey, selectionGroup) => {
      refreshNeckLayout(
        clearGarmentScopedCustomDetailSelection(
          neckLayoutReconciliation.state,
          garmentKey,
          selectionGroup,
        ),
      );
    },
    onConstructionSelect: () => undefined,
    onToggleMultiSelect: (garmentKey, selectionGroup, optionId) => {
      refreshNeckLayout(
        setGarmentScopedCustomDetailSelection(
          neckLayoutReconciliation.state,
          garmentKey,
          selectionGroup,
          optionId,
        ),
      );
    },
    onPersonalizedTextChange: (garmentKey, selectionGroup, optionId, text) => {
      refreshNeckLayout(
        neckLayoutReconciliation.state,
        setGarmentScopedCustomDetailText({
          state: neckLayoutInputs.state,
          garmentKey,
          selectionGroup,
          optionId,
          text,
        }).state,
      );
    },
    onDecorativeFeatureEnable,
    onDecorativeFeatureDisable,
    onDecorativeFeatureGarmentAssign,
    onClearDecorativeFeatures,
    onMonogramPlacementChange: () => undefined,
    onMonogramTextChange: () => undefined,
    onAccessoryToggle,
    onClearAccessories,
    onAddAdditionalGarment: () => undefined,
    onRemoveAdditionalGarment: () => undefined,
    onBack: () => undefined,
    onContinue: () => undefined,
  });
act(() => {
  neckRenderer = create(createNeckStep());
});

const neckFieldsets = neckRenderer.root.findAllByProps({
  "data-custom-detail-group": "neck_design",
});
assert.ok(
  !/STANDARD LEG SHORTS|Nikka|Knicker/i.test(textContent(neckRenderer.root)),
  "inactive policy garments such as Nikka must not render in Custom Details",
);
const neckFieldset = neckFieldsets[0];
const neckLegend = neckFieldset.findByType("legend");
assert.equal(
  textContent(neckLegend.findAllByType("span")[0]).trim().toUpperCase(),
  "NECK DESIGN",
);
assert.match(
  String(neckFieldset.props.className),
  /\[column-span:all\]/,
  "Rendered Neck fieldset must span the full Custom Details section width",
);
act(() => {
  personalizedLayoutRenderer = create(
    createNeckStep({ stage: "personalized_additions" }),
  );
});
assert.equal(
  neckRenderer.root.findAllByProps({
    "data-custom-detail-group": PERSONALIZED_ADDITIONAL_REQUIREMENT_SELECTION_GROUP,
  }).length,
  0,
  "Step 4 must not render Personalized Additional",
);
const personalizedLayoutFieldset = personalizedLayoutRenderer.root.findByProps({
  "data-custom-detail-group": PERSONALIZED_ADDITIONAL_REQUIREMENT_SELECTION_GROUP,
});
assert.match(
  String(personalizedLayoutFieldset.props.className),
  /\[column-span:all\]/,
  "Personalized Additional must span the available Custom Details width",
);

assert.equal(
  neckRenderer.root.findAllByProps({
    "data-custom-detail-section": "accessories",
  }).length,
  0,
  "Step 4 must not render accessory photos",
);
assert.equal(
  SHOW_STUDIO_TRADITIONAL_ACCESSORIES,
  false,
  "Traditional Accessories are hidden in Design Studio Step 5 by default",
);
assert.equal(
  personalizedLayoutRenderer.root.findAllByProps({
    "data-custom-detail-section": "accessories",
  }).length,
  0,
  "Step 5 hides Traditional Accessories by default when SHOW_STUDIO_TRADITIONAL_ACCESSORIES is false",
);
assert.equal(
  personalizedLayoutRenderer.root.findAllByProps({
    "data-custom-detail-section": "monogram-embroidery",
  }).length,
  1,
  "Step 5 keeps Monogram and Embroidery Design when accessories are hidden",
);
assert.equal(
  personalizedLayoutRenderer.root.findAllByProps({
    "data-custom-detail-section": "add-additional-garment",
  }).length,
  1,
  "Step 5 keeps Add Additional Garment when accessories are hidden",
);
assert.equal(
  textContent(personalizedLayoutRenderer.root).includes("accessories"),
  false,
  "Step 5 intro copy does not mention accessories when Traditional Accessories are hidden",
);
const toggledAccessories: TraditionalAccessory[] = [];
let clearedAccessories = 0;
let accessoryImageRenderer!: ReturnType<typeof create>;
act(() => {
  accessoryImageRenderer = create(
    createNeckStep({
      stage: "personalized_additions",
      showTraditionalAccessories: true,
      designSelections: { accessories: ["Traditional Bead"] },
      onAccessoryToggle: (accessory) => {
        toggledAccessories.push(accessory);
      },
      onClearAccessories: () => {
        clearedAccessories += 1;
      },
    }),
  );
});
const accessorySection = accessoryImageRenderer.root.findByProps({
  "data-custom-detail-section": "accessories",
});
const accessoryLabels = accessorySection.findAllByType("label");
const accessoryNone = accessoryLabels.find((label) =>
  label.findAllByType("input").some((input) => input.props.type === "radio"),
);
assert.ok(accessoryNone, "Accessories must still render the None card");
assert.equal(
  accessoryNone.findAllByType("img").length,
  0,
  "None stays text-only",
);
assert.equal(accessoryNone.findByType("input").props.checked, false);
assert.equal(textContent(accessoryNone).includes("None"), true);
const accessorySrcs = new Set<string>();
for (const accessory of TRADITIONAL_ACCESSORY_OPTIONS) {
  const label = accessoryLabels.find((node) =>
    textContent(node).includes(accessory),
  );
  assert.ok(label, `${accessory} card must render`);
  const img = label.findByType("img");
  const expectedSrc = TRADITIONAL_ACCESSORY_IMAGES[accessory].src;
  assert.equal(img.props.alt, accessory);
  assert.equal(img.props.src, expectedSrc);
  assert.match(String(img.props.className), /\bsize-16\b/);
  assert.match(String(img.props.className), /\bobject-cover\b/);
  assert.ok(expectedSrc.startsWith("/images/accessories/"));
  assert.ok(expectedSrc.endsWith(".webp"));
  accessorySrcs.add(expectedSrc);
  const filename = expectedSrc.slice("/images/accessories/".length);
  const diskPath = `public/images/accessories/${filename}`;
  assert.equal(existsSync(diskPath), true, diskPath);
  const bytes = readFileSync(diskPath);
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
  assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
  const children = label.children.filter(
    (child): child is ReactTestInstance => typeof child !== "string",
  );
  const textColumn = children.find((child) =>
    String(child.props.className).includes("flex-1"),
  );
  const photoHost = children.find((child) => child.findAllByType("img").includes(img));
  assert.ok(textColumn, `${accessory} keeps the text column`);
  assert.ok(photoHost, `${accessory} photo is inside the card`);
  assert.ok(
    children.indexOf(photoHost) > children.indexOf(textColumn),
    `${accessory} photo sits after the text column`,
  );
  assert.equal(
    label.findAllByType("input").find((input) => input.props.type === "checkbox")
      ?.props.checked,
    accessory === "Traditional Bead",
  );
  assert.ok(textContent(label).includes(TRADITIONAL_ACCESSORY_DESCRIPTIONS[accessory]));
  assert.ok(
    textContent(label).includes(
      `+€${getTraditionalAccessoryPrice(null, accessory).toFixed(2)}`,
    ),
    `${accessory} price label stays on the card`,
  );
}
assert.equal(accessorySrcs.size, TRADITIONAL_ACCESSORY_OPTIONS.length);
const hatCheckbox = accessoryLabels
  .find((node) => textContent(node).includes("Traditional Hat"))
  ?.findAllByType("input")
  .find((input) => input.props.type === "checkbox");
assert.ok(hatCheckbox);
act(() => {
  hatCheckbox.props.onChange();
});
assert.deepEqual(toggledAccessories, ["Traditional Hat"]);
act(() => {
  accessoryNone.findByType("input").props.onChange();
});
assert.equal(clearedAccessories, 1);
const stickLabel = accessoryLabels.find((node) =>
  textContent(node).includes("Traditional Stick"),
);
assert.ok(stickLabel);
act(() => {
  stickLabel.findByType("img").props.onError();
});
const stickAfterError = accessoryImageRenderer.root
  .findByProps({ "data-custom-detail-section": "accessories" })
  .findAllByType("label")
  .find((node) => textContent(node).includes("Traditional Stick"));
assert.ok(stickAfterError);
assert.equal(stickAfterError.findAllByType("img").length, 0);
assert.match(
  String(
    stickAfterError.findByProps({
      "data-accessory-image-fallback": "Traditional Stick",
    }).props.className,
  ),
  /\bsize-16\b/,
  "A failed accessory photo keeps its card space",
);
act(() => {
  accessoryImageRenderer.unmount();
});

const enabledDecorativeFeatures: DecorativeFeature[] = [];
const assignedDecorativeEvents: Array<{
  feature: DecorativeFeature;
  garmentKey: string;
  assigned: boolean;
}> = [];
let selectableDecorativeSelections: DesignSelections = {};
let selectableDecorativeRenderer!: ReturnType<typeof create>;
const renderSelectableDecorativeStep = () =>
  createNeckStep({
    stage: "personalized_additions",
    designSelections: selectableDecorativeSelections,
    onDecorativeFeatureEnable: (feature) => {
      enabledDecorativeFeatures.push(feature);
    },
    onDecorativeFeatureGarmentAssign: (feature, garmentKey, assigned) => {
      assignedDecorativeEvents.push({ feature, garmentKey, assigned });
      const byGarment = {
        ...(selectableDecorativeSelections.decorativeFeaturesByGarmentKey || {}),
      };
      const current = new Set(byGarment[garmentKey] || []);
      if (assigned) current.add(feature);
      else current.delete(feature);
      if (current.size === 0) delete byGarment[garmentKey];
      else byGarment[garmentKey] = [...current] as DecorativeFeature[];
      selectableDecorativeSelections = {
        ...selectableDecorativeSelections,
        decorativeFeaturesByGarmentKey: byGarment,
      };
      act(() => {
        selectableDecorativeRenderer.update(renderSelectableDecorativeStep());
      });
    },
  });
act(() => {
  selectableDecorativeRenderer = create(renderSelectableDecorativeStep());
});
assert.equal(
  selectableDecorativeRenderer.root.findAllByProps({
    "data-custom-detail-section": "monogram-embroidery",
  }).length,
  1,
  "Step 5 renders one Monogram and Embroidery section",
);
assert.equal(
  selectableDecorativeRenderer.root.findAll(
    (node) =>
      Boolean(
        node.props &&
        typeof node.props === "object" &&
        typeof node.props["data-decorative-garment-assign"] === "string",
      ),
  ).length,
  0,
  "Garment assignment panels stay collapsed until a feature is selected",
);
for (const feature of [
  "Name Monogram",
  "Embroidery",
  "Monogram Trimming",
] as const) {
  const card = selectableDecorativeRenderer.root.find(
    (node) =>
      Boolean(
        node.props &&
        typeof node.props === "object" &&
        node.props["data-decorative-feature"] === feature,
      ),
  );
  assert.ok(card, `${feature} renders as a Step 5 customer option`);
  assert.match(
    textContent(card),
    /per garment/,
    `${feature} shows unit price as per-garment until garments are assigned`,
  );
  const featureCheckbox = card
    .findAllByType("input")
    .find((input) => input.props.type === "checkbox");
  assert.ok(featureCheckbox, `${feature} has an enable checkbox`);
  act(() => {
    featureCheckbox!.props.onChange({
      target: { checked: true },
    });
  });
}
assert.deepEqual(
  enabledDecorativeFeatures,
  ["Name Monogram", "Embroidery", "Monogram Trimming"],
  "Step 5 enables features without requiring an immediate garment choice",
);
const monogramAssignPanel = selectableDecorativeRenderer.root.findByProps({
  "data-decorative-garment-assign": "Name Monogram",
});
assert.match(
  textContent(monogramAssignPanel),
  /Assign to garments/,
  "Selecting a feature reveals the garment assignment panel",
);
const garmentAssignRows = monogramAssignPanel.findAll(
  (node) =>
    Boolean(
      node.props &&
      typeof node.props === "object" &&
      typeof node.props["data-decorative-garment"] === "string",
    ),
);
assert.ok(
  garmentAssignRows.length > 0,
  "Garment assignment checkboxes render for active garments",
);
if (garmentAssignRows.length > 1) {
  assert.match(
    textContent(monogramAssignPanel),
    /Select which garments this applies to/,
    "Multi-garment orders prompt for garment assignment after feature selection",
  );
}
const firstGarmentKey = String(
  garmentAssignRows[0].props["data-decorative-garment"],
);
const garmentAssignCheckbox = garmentAssignRows[0]
  .findAllByType("input")
  .find((input) => input.props.type === "checkbox");
assert.ok(garmentAssignCheckbox, "Garment assignment checkbox renders");
act(() => {
  garmentAssignCheckbox!.props.onChange({
    target: { checked: true },
  });
});
assert.deepEqual(
  assignedDecorativeEvents,
  [{ feature: "Name Monogram", garmentKey: firstGarmentKey, assigned: true }],
  "Assigning a garment scopes the selected feature to that garment",
);
act(() => {
  selectableDecorativeRenderer.update(
    createNeckStep({
      stage: "personalized_additions",
      designSelections: {
        decorativeFeaturesByGarmentKey: {
          [firstGarmentKey]: ["Name Monogram"],
          "base:kaftan": ["Name Monogram"],
        },
      },
    }),
  );
});
assert.match(
  textContent(
    selectableDecorativeRenderer.root.find(
      (node) =>
        Boolean(
          node.props &&
          typeof node.props === "object" &&
          node.props["data-decorative-feature"] === "Name Monogram",
        ),
    ),
  ),
  /2 × €12\.00/,
  "Feature price label shows N × unit price when multiple garments are assigned",
);
act(() => selectableDecorativeRenderer.unmount());

const ordinaryFieldsets = neckRenderer.root
  .findAllByType("fieldset")
  .filter((fieldset) => fieldset !== neckFieldset);
assert.ok(
  ordinaryFieldsets.length > 0,
  "Rendered tree must contain at least one ordinary non-spanning fieldset",
);
assert.ok(
  ordinaryFieldsets.every(
    (fieldset) => !String(fieldset.props.className).includes("[column-span:all]"),
  ),
  "Only the wide-option Custom Details fieldsets may span the full layout",
);

const collarGridClass =
  "grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] gap-4";
const collarGrids = neckFieldset.findAll(
  (node) => node.type === "div" && node.props.className === collarGridClass,
);
assert.equal(collarGrids.length, 1, "Neck must render one scoped responsive collar grid");
const collarGrid = collarGrids[0];
const collarGroups = collarGrid.findAllByType("section");
const optionTitleSpan = (label: ReactTestInstance) =>
  label.findAllByType("span").find((span) =>
    String(span.props.className).includes("text-sm") &&
    String(span.props.className).includes("font-bold"),
  );

const neckLabels = neckFieldset.findAllByType("label");
const noneLabel = neckLabels.find((label) =>
  textContent(label).trim().startsWith("None"),
);
assert.ok(noneLabel, "Neck must render None as the first selectable option");
assert.equal(
  neckLabels.indexOf(noneLabel),
  0,
  "None must be the first rendered Neck option",
);
const noneInput = noneLabel.findByType("input");
assert.equal(noneInput.props.type, "radio");
assert.equal(noneInput.props.checked, true);
assert.match(
  String(noneLabel.props.className),
  /border-heritage-green bg-heritage-green\/5/,
  "None must retain the existing selected-card styling",
);
assert.equal(
  textContent(optionTitleSpan(noneLabel) || null).trim(),
  "None (As-is-in-Design photo)",
);
assert.ok(
  textContent(noneLabel).includes(
    "No change. Neck stays as shown in the design photo.",
  ),
);
assert.ok(
  textContent(neckFieldset).includes(
    "Select an option, or keep None to match the design photo.",
  ),
  "Neck Design keeps the design-photo helper",
);
const pocketFieldset = neckRenderer.root.findByProps({
  "data-custom-detail-group": "shirt_pockets",
});
const pocketNoneLabel = pocketFieldset
  .findAllByType("label")
  .find((label) => textContent(label).trim().startsWith("None"));
assert.ok(pocketNoneLabel, "Pocket must still render a None tile");
assert.equal(
  textContent(optionTitleSpan(pocketNoneLabel) || null).trim(),
  "None",
  "Pocket None stays the plain label",
);
assert.ok(
  textContent(pocketNoneLabel).includes("No selection for this category"),
  "Pocket None keeps the original small print",
);
assert.ok(
  textContent(pocketFieldset).includes(
    "Select an option or keep None for this category.",
  ),
  "Pocket keeps the original helper sentence",
);
assert.equal(
  textContent(pocketFieldset).includes("None (As-is-in-Design photo)"),
  false,
);
assert.equal(
  textContent(pocketFieldset).includes(
    "No change. Neck stays as shown in the design photo.",
  ),
  false,
);
assert.equal(
  neckRenderer.root.findAllByProps({
    "data-custom-detail-group": "neck_additional",
  }).length,
  0,
  "Neck Design - Additional stays hidden while additional clothes costs are off",
);
assert.equal(
  noneLabel.parent,
  collarGrid.parent,
  "None and the collar grid must share the occurrence-level layout wrapper",
);
assert.equal(
  noneLabel.parent?.children.indexOf(noneLabel),
  0,
  "None must occupy the full-width block before the collar grid",
);
assert.ok(
  /(?:^|\s)space-y-\S+/.test(String(noneLabel.parent?.props.className)),
  "None must remain a full-width sibling of the collar grid",
);

const collarGroupOrder = collarGroups
  .map((group) => textContent(group.findByType("h5")).trim().toUpperCase());
assert.deepEqual(collarGroupOrder, [
  "NO COLLAR",
  "VERTICAL COLLAR",
  "FLAT COLLAR",
]);

const expectedNeckOptionLabels = [
  "No Collar, Round Neck",
  "No Collar, V-Shaped Neck",
  "No Collar, U or Square-Shaped Neck",
  "Vertical Collar, Round Neck",
  "Vertical Collar, V-Shaped Neck",
  "Vertical Collar, U or Square-Shaped Neck",
  "Flat Collar, Round Neck",
  "Flat Collar, V-Shaped Neck",
  "Flat Collar, U or Square-Shaped Neck",
];
const collarOptionLabels = collarGroups.flatMap((group) =>
  group
    .findAllByType("label")
    .map((label) => optionTitleSpan(label))
    .filter((span): span is ReactTestInstance => Boolean(span))
    .map((span) => textContent(span).trim()),
);
assert.deepEqual(collarOptionLabels, expectedNeckOptionLabels);

const assertNeckDesignPhotos = (scope: ReactTestInstance, garmentKey: string) => {
  const occurrence = scope.findByProps({
    "data-custom-detail-occurrence": garmentKey,
  }).parent!;
  const labels = occurrence.findAllByType("label");
  const noneLabel = labels.find((label) => textContent(label).trim().startsWith("None"));
  assert.ok(noneLabel, `${garmentKey} Neck None must render`);
  assert.equal(
    noneLabel.findAllByType("img").length,
    0,
    `${garmentKey} Neck None stays text-only`,
  );
  const seen = new Set<string>();
  for (const optionId of NECK_DESIGN_OPTION_IDS) {
    const label = labels.find((node) =>
      node.findAllByType("input").some((input) =>
        String(input.props.id || "").endsWith(`-neck_design-${optionId}`),
      ),
    );
    assert.ok(label, `${garmentKey} must render ${optionId}`);
    const img = label.findByType("img");
    const expectedSrc = NECK_DESIGN_IMAGES[optionId].src;
    assert.equal(img.props.src, expectedSrc);
    assert.equal(img.props.alt, textContent(optionTitleSpan(label) || null).trim());
    assert.match(String(img.props.className), /\bsize-16\b/);
    assert.match(String(img.props.className), /\bobject-cover\b/);
    assert.equal(label.findByType("input").props.type, "radio");
    const children = label.children.filter(
      (child): child is ReactTestInstance => typeof child !== "string",
    );
    const textColumn = children.find((child) =>
      String(child.props.className || "").includes("flex-1"),
    );
    const photoHost = children.find((child) => child.findAllByType("img").includes(img));
    assert.ok(textColumn, `${garmentKey} ${optionId} keeps the text column`);
    assert.ok(photoHost, `${garmentKey} ${optionId} photo is inside the card`);
    assert.ok(
      children.indexOf(photoHost) > children.indexOf(textColumn),
      `${garmentKey} ${optionId} photo sits after the text column`,
    );
    seen.add(expectedSrc);
  }
  assert.equal(seen.size, NECK_DESIGN_OPTION_IDS.length);
};

assert.deepEqual(
  [...NECK_DESIGN_OPTION_IDS].sort(),
  SEED_CUSTOM_DETAIL_CATALOG
    .filter((option) => option.selectionGroup === "neck_design" && option.active)
    .map((option) => option.id)
    .sort(),
  "Every active Neck Design option has a photo, and no extra ids are mapped",
);
for (const optionId of NECK_DESIGN_OPTION_IDS) {
  const expectedSrc = NECK_DESIGN_IMAGES[optionId].src;
  assert.equal(expectedSrc, `/images/neck-designs/${optionId}.webp`);
  const diskPath = `public${expectedSrc}`;
  assert.equal(existsSync(diskPath), true, diskPath);
  const bytes = readFileSync(diskPath);
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF", diskPath);
  assert.equal(bytes.toString("ascii", 8, 12), "WEBP", diskPath);
}
assertNeckDesignPhotos(neckFieldset, "base:shirt");
for (const label of pocketFieldset.findAllByType("label")) {
  assert.equal(
    label.findAllByType("img").length,
    0,
    "Pocket tiles stay text-only",
  );
}
const roundNeckLabel = neckFieldset.findAllByType("label").find((label) =>
  label.findAllByType("input").some((input) =>
    String(input.props.id || "").endsWith("-neck_design-neck_no_round"),
  ),
);
assert.ok(roundNeckLabel);
act(() => {
  roundNeckLabel.findByType("img").props.onError();
});
const roundNeckAfterError = neckRenderer.root
  .findAllByProps({ "data-custom-detail-group": "neck_design" })[0]
  .findAllByType("label")
  .find((label) =>
    label.findAllByType("input").some((input) =>
      String(input.props.id || "").endsWith("-neck_design-neck_no_round"),
    ),
  );
assert.ok(roundNeckAfterError);
assert.equal(roundNeckAfterError.findAllByType("img").length, 0);
assert.match(
  String(
    roundNeckAfterError.findByProps({
      "data-neck-design-image-fallback": "neck_no_round",
    }).props.className,
  ),
  /\bsize-16\b/,
  "A failed Neck Design photo keeps its card space",
);

assert.ok(
  collarGroups.every((group) =>
    group.findAllByType("label").every((label) => {
      const title = optionTitleSpan(label);
      return (
        label.findByType("input").props.type === "radio" &&
        new Set(String(title?.props.className).split(/\s+/)).has("min-w-0") &&
        new Set(String(title?.props.className).split(/\s+/)).has("break-words") &&
        !new Set(String(title?.props.className).split(/\s+/)).has("break-all") &&
        String(label.props.className).includes("min-h-20") &&
        String(label.props.className).includes("focus-within:ring-2") &&
        textContent(label).includes("Included")
      );
    }),
  ),
  "Neck option cards must retain radio, wrapping, focus, touch-target, and Included contracts",
);
const includedNeckOption = neckLayoutReconciliation.applicabilityByGarmentKey
  .get("base:shirt")
  ?.groups.find((group) => group.selectionGroup === "neck_design")
  ?.options.find((option) => option.label === "Vertical Collar, U or Square-Shaped Neck");
assert.ok(includedNeckOption, "The real Included Neck option must be available");
const includedNeckLabel = neckFieldset.findAllByType("label").find((label) =>
  textContent(label).includes(includedNeckOption.label),
);
assert.ok(includedNeckLabel, "The real Included Neck option must render");
act(() => {
  includedNeckLabel.findByType("input").props.onChange();
});
const selectedNeckFieldset = neckRenderer.root.findAllByProps({
  "data-custom-detail-group": "neck_design",
})[0];
const selectedIncludedNeckLabel = selectedNeckFieldset.findAllByType("label").find((label) =>
  textContent(label).includes(includedNeckOption.label),
);
assert.ok(selectedIncludedNeckLabel);
assert.equal(selectedIncludedNeckLabel.findByType("input").props.checked, true);
assert.equal(
  neckLayoutReconciliation.state.selectionsByGarmentKey["base:shirt"]?.neck_design,
  includedNeckOption.id,
);
assert.equal(
  neckRenderer.root.findByType(DormantFutureCustomDetailsStep).props.constructionSubtotal,
  0,
  "Selecting an Included Neck option must not change Garment Construction",
);
assert.equal(neckLayoutPricing.status, "exact");
if (neckLayoutPricing.status === "exact") {
  assert.equal(neckLayoutPricing.subtotalCents, 0);
  assert.deepEqual(
    neckLayoutPricing.lines
      .filter((line) => line.selectionGroup === "neck_design")
      .filter((line) => line.optionId === includedNeckOption.id)
      .map((line) => line.lineTotalCents),
    [0],
    "The selected Included Neck option must contribute exactly €0",
  );
}

const garmentFirstCatalogue = projectFutureCustomDetailsCatalogue({
  garmentTypeSelection,
  reconciliation: selected,
  activeOptions: catalogInspection.activeOptions,
  additionalGarments: [],
});
const garmentFirstInputs = reconcileGarmentScopedPersonalizedInputs({
  reconciliation: selected,
  catalogInspection,
  existingInputs: createEmptyGarmentScopedCustomDetailInputs(),
});
const garmentFirstCompletion = validateGarmentScopedCustomDetailsCompletion({
  earlierStagesComplete: true,
  reconciliation: selected,
  personalizedInputs: garmentFirstInputs,
});
const garmentFirstPricing = calculateGarmentScopedCustomDetailsPricing({
  reconciliation: selected,
  catalogInspection,
});
const garmentFirstConstructionEvents: Array<[
  string,
  string,
  string,
  string,
]> = [];
const garmentFirstSelectionEvents: Array<[string, string, string]> = [];
let garmentFirstRenderer!: ReturnType<typeof create>;
act(() => {
  garmentFirstRenderer = create(
    createElement(DormantFutureCustomDetailsStep, {
      stage: "custom_details",
      reconciliation: selected,
      catalogue: garmentFirstCatalogue,
      personalizedInputs: garmentFirstInputs.state,
      completion: garmentFirstCompletion,
      pricing: garmentFirstPricing,
      orderLevelCustomDetailsPrice: 0,
      constructionBreakdown: { status: "complete", rows: [] },
      constructionSubtotal: 140,
      designSelections: {},
      selectedStyle: null,
      additionalGarments: [],
      additionalGarmentConstructionOptions: [],
      onSingleSelect: (garmentKey, selectionGroup, optionId) => {
        garmentFirstSelectionEvents.push([garmentKey, selectionGroup, optionId]);
      },
      onClearSelection: () => undefined,
      onConstructionSelect: (
        parentGarmentKey,
        garmentType,
        selectionGroup,
        optionId,
      ) => {
        garmentFirstConstructionEvents.push([
          parentGarmentKey,
          garmentType,
          selectionGroup,
          optionId,
        ]);
      },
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
const shirtsSection = garmentFirstRenderer.root.findByProps({
  "data-custom-detail-family-section": "shirts",
});
const groupInGarmentSection = (
  section: ReactTestInstance,
  selectionGroup: string,
) => section.findByProps({ "data-custom-detail-group": selectionGroup });
const optionInOccurrenceGroup = (
  occurrence: ReactTestInstance,
  label: string,
) => occurrence
  .findAllByType("label")
  .find((candidate) => textContent(candidate).includes(label));

assert.match(textContent(shirtsSection), /SHIRTS/);
assert.equal(
  garmentFirstRenderer.root.findAllByProps({
    "data-custom-detail-family-section": "shirts",
  }).length,
  1,
  "Step 4 renders exactly one Shirts family card",
);
assert.equal(
  garmentFirstRenderer.root.findAllByProps({
    "data-custom-detail-garment-section": "base:shirt",
  }).length,
  0,
  "Standard Shirt is not a separate customer-facing card",
);
assert.equal(
  garmentFirstRenderer.root.findAllByProps({
    "data-custom-detail-garment-section": "base:kaftan",
  }).length,
  0,
  "Long Shirt is not a separate customer-facing card",
);
const standardShirtBlock = shirtsSection.findByProps({
  "data-shirt-garment-block": "base:shirt",
});
const longShirtBlock = shirtsSection.findByProps({
  "data-shirt-garment-block": "base:kaftan",
});
assert.equal(
  shirtsSection.findAllByProps({ "data-shirt-garment-block": "base:shirt" }).length,
  1,
  "the Shirts card contains one Standard Shirt garment block",
);
assert.equal(
  shirtsSection.findAllByProps({ "data-shirt-garment-block": "base:kaftan" }).length,
  1,
  "the Shirts card contains one Long Shirt garment block",
);
assert.equal(
  standardShirtBlock.findAllByProps({ "data-custom-detail-group": "shirt_construction" }).length,
  0,
  "Base Standard Shirt hides redundant shirt_construction in Step 4",
);
assert.equal(
  longShirtBlock.findAllByProps({ "data-custom-detail-group": "shirt_construction" }).length,
  0,
  "Base Long Shirt hides redundant shirt_construction in Step 4",
);
assert.match(textContent(standardShirtBlock), /Standard Shirt/);
assert.match(textContent(longShirtBlock), /Long Shirt/);
assert.doesNotMatch(
  textContent(shirtsSection),
  /With Rope Plus Elastic Band/,
  "Shirt section must not gain With Rope Plus Elastic Band",
);
assert.equal(garmentFirstConstructionEvents.length, 0);

const neckSection = garmentFirstRenderer.root.findByProps({
  "data-custom-detail-family-section": "neck",
});
const shirtNeckGroup = groupInGarmentSection(neckSection, "neck_design");
assert.equal(
  neckSection.findAllByProps({ "data-custom-detail-group": "neck_design" }).length,
  1,
  "Neck Design renders exactly once in its shared section after Shirts",
);
assert.match(textContent(shirtNeckGroup), /Neck Design/);
const standardNeckHeading = shirtNeckGroup.findByProps({
  "data-custom-detail-occurrence": "base:shirt",
});
const longNeckHeading = shirtNeckGroup.findByProps({
  "data-custom-detail-occurrence": "base:kaftan",
});
assert.equal(
  textContent(standardNeckHeading).trim(),
  "Neck Design for Standard Shirt",
  "Standard Shirt Neck Design heading derives from its Main Garment label",
);
assert.equal(
  textContent(longNeckHeading).trim(),
  "Neck Design for Long Shirt",
  "Long Shirt Neck Design heading derives from its Main Garment label",
);
assertNeckDesignPhotos(shirtNeckGroup, "base:shirt");
assertNeckDesignPhotos(shirtNeckGroup, "base:kaftan");
assert.doesNotMatch(textContent(shirtNeckGroup), /^Standard Shirt$/m);
assert.doesNotMatch(textContent(shirtNeckGroup), /^Long Shirt$/m);
const longNeck = shirtNeckGroup.findByProps({
  "data-custom-detail-occurrence": "base:kaftan",
}).parent!;
const longNeckOption = optionInOccurrenceGroup(
  longNeck,
  "Vertical Collar, Round Neck",
);
assert.ok(longNeckOption);
act(() => {
  longNeckOption.findByType("input").props.onChange();
});
assert.deepEqual(garmentFirstSelectionEvents, [[
  "base:kaftan",
  "neck_design",
  longNeckOption.findByType("input").props.id.replace(
    "future-custom-detail-base:kaftan-neck_design-",
    "",
  ),
]]);

assert.equal(
  standardShirtBlock.findAllByProps({ "data-custom-detail-group": "shirt_pockets" }).length,
  1,
  "Standard Shirt pockets render inside the Standard Shirt garment block",
);
assert.equal(
  longShirtBlock.findAllByProps({ "data-custom-detail-group": "shirt_pockets" }).length,
  1,
  "Long Shirt pockets render inside the Long Shirt garment block",
);
assert.equal(
  shirtsSection.findAllByProps({ "data-custom-detail-group": "shirt_pockets" }).length,
  2,
  "no shared top-level Pockets fieldset renders outside the garment blocks",
);
const standardPockets = groupInGarmentSection(
  standardShirtBlock,
  "shirt_pockets",
);
const longPockets = groupInGarmentSection(longShirtBlock, "shirt_pockets");
assert.match(textContent(standardPockets), /Pocket for Standard Shirt/);
assert.match(textContent(longPockets), /Pocket for Long Shirt/);
assert.match(textContent(standardPockets), /With 1 Chest Pocket/);
assert.match(textContent(longPockets), /With 1 Chest Pocket/);
assert.doesNotMatch(textContent(standardPockets), /Long Shirt/);
assert.doesNotMatch(textContent(longPockets), /Standard Shirt/);
const standardPocketOption = optionInOccurrenceGroup(
  standardPockets,
  "With 1 Chest Pocket",
);
assert.ok(standardPocketOption, "Standard Shirt pocket choices remain visible");
assert.match(
  String(standardPocketOption.findByType("input").props.id),
  /^future-custom-detail-base:shirt-shirt_pockets-/,
  "the Standard Shirt pocket control retains its exact occurrence identity",
);
const longPocketOption = optionInOccurrenceGroup(
  longPockets,
  "With 1 Chest Pocket",
);
assert.ok(longPocketOption, "Long Shirt pocket choices remain visible");
assert.equal(longPocketOption.findByType("input").props.disabled, undefined);
assert.match(
  String(longPocketOption.findByType("input").props.id),
  /^future-custom-detail-base:kaftan-shirt_pockets-/,
  "the Long Shirt pocket control retains its exact occurrence identity",
);
act(() => {
  longPocketOption.findByType("input").props.onChange();
});
assert.deepEqual(garmentFirstSelectionEvents[1], [
  "base:kaftan",
  "shirt_pockets",
  "shirt_pocket_1",
]);
assert.equal(garmentFirstPricing.status, "exact");
if (garmentFirstPricing.status === "exact") {
  assert.equal(garmentFirstPricing.subtotalCents, 0);
  assert.deepEqual(
    garmentFirstPricing.lines.map((line) => line.garmentKey).sort(),
    ["base:kaftan", "base:shirt"],
    "garment-first presentation leaves authoritative price occurrences unchanged",
  );
}
act(() => garmentFirstRenderer.unmount());

const renderFutureCustomDetailsStage = ({
  reconciliation,
  catalogue,
  personalizedInputs,
  completion,
  pricing,
  constructionEvents,
  selectionEvents,
}: {
  reconciliation: typeof selected;
  catalogue: ReturnType<typeof projectFutureCustomDetailsCatalogue>;
  personalizedInputs: ReturnType<typeof reconcileGarmentScopedPersonalizedInputs>["state"];
  completion: ReturnType<typeof validateGarmentScopedCustomDetailsCompletion>;
  pricing: ReturnType<typeof calculateGarmentScopedCustomDetailsPricing>;
  constructionEvents: Array<[string, string, string, string]>;
  selectionEvents: Array<[string, string, string]>;
}) =>
  create(
    createElement(DormantFutureCustomDetailsStep, {
      stage: "custom_details",
      reconciliation,
      catalogue,
      personalizedInputs,
      completion,
      pricing,
      orderLevelCustomDetailsPrice: 0,
      constructionBreakdown: { status: "complete", rows: [] },
      constructionSubtotal: 0,
      designSelections: {},
      selectedStyle: null,
      additionalGarments: [],
      additionalGarmentConstructionOptions: [],
      onSingleSelect: (garmentKey, selectionGroup, optionId) => {
        selectionEvents.push([garmentKey, selectionGroup, optionId]);
      },
      onClearSelection: () => undefined,
      onConstructionSelect: (
        parentGarmentKey,
        garmentType,
        selectionGroup,
        optionId,
      ) => {
        constructionEvents.push([
          parentGarmentKey,
          garmentType,
          selectionGroup,
          optionId,
        ]);
      },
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

const dressOwnedGarmentTypeSelection = reconcileGarmentTypeStepSelection({
  selectedGarmentTypes: ["dress", "full_length_gown"],
  selectedDemographic: "female",
  normalizedCustomDetailCatalog: catalogInspection.activeOptions,
}).selection;
const dressOwnedReconciliation = reconcileGarmentScopedCustomDetails({
  garmentTypeSelection: dressOwnedGarmentTypeSelection,
  catalogInspection,
  existingState: createEmptyGarmentScopedCustomDetailsState(),
});
assert.deepEqual(
  dressOwnedReconciliation.subjects.map((subject) => [
    subject.garmentKey,
    subject.parentGarmentKey,
    subject.parentGarmentType,
  ]),
  [
    ["base:dress", "base:dress", "dress"],
    ["base:full_length_gown", "base:full_length_gown", "full_length_gown"],
  ],
  "Dress presentation keeps Standard and Long Dress as independent occurrences",
);
const dressOwnedInputs = reconcileGarmentScopedPersonalizedInputs({
  reconciliation: dressOwnedReconciliation,
  catalogInspection,
  existingInputs: createEmptyGarmentScopedCustomDetailInputs(),
});
const dressOwnedCatalogue = projectFutureCustomDetailsCatalogue({
  garmentTypeSelection: dressOwnedGarmentTypeSelection,
  reconciliation: dressOwnedReconciliation,
  activeOptions: catalogInspection.activeOptions,
  additionalGarments: [],
});
assert.deepEqual(
  dressOwnedCatalogue.coreGroups
    .find((group) => group.selectionGroup === "dress_construction")
    ?.options.map((option) => option.id),
  [
    "dress_std_sleeveless",
    "dress_std_short",
    "dress_std_mid",
    "dress_std_long",
    "dress_long_sleeveless",
    "dress_long_short",
    "dress_long_mid",
    "dress_long_long",
  ],
  "Dress construction eligibility remains the full authoritative option set",
);
assert.deepEqual(
  dressOwnedCatalogue.coreGroups
    .find((group) => group.selectionGroup === "dress_pockets")
    ?.options.map((option) => option.id),
  ["dress_pocket_1", "dress_pocket_multi", "dress_pocket_0"],
  "Dress pocket eligibility remains the full authoritative option set",
);
const dressOwnedCompletion = validateGarmentScopedCustomDetailsCompletion({
  earlierStagesComplete: true,
  reconciliation: dressOwnedReconciliation,
  personalizedInputs: dressOwnedInputs,
});
const dressOwnedPricing = calculateGarmentScopedCustomDetailsPricing({
  reconciliation: dressOwnedReconciliation,
  catalogInspection,
});
const dressOwnedConstructionEvents: Array<[string, string, string, string]> = [];
const dressOwnedSelectionEvents: Array<[string, string, string]> = [];
let dressOwnedRenderer!: ReturnType<typeof create>;
act(() => {
  dressOwnedRenderer = renderFutureCustomDetailsStage({
    reconciliation: dressOwnedReconciliation,
    catalogue: dressOwnedCatalogue,
    personalizedInputs: dressOwnedInputs.state,
    completion: dressOwnedCompletion,
    pricing: dressOwnedPricing,
    constructionEvents: dressOwnedConstructionEvents,
    selectionEvents: dressOwnedSelectionEvents,
  });
});
const dressesOwnedSection = dressOwnedRenderer.root.findByProps({
  "data-custom-detail-family-section": "dresses",
});
assert.equal(
  dressOwnedRenderer.root.findAllByProps({
    "data-custom-detail-family-section": "dresses",
  }).length,
  1,
  "Step 4 renders exactly one Dresses family section for a Dress-only order",
);
const standardDressOwnedBlock = dressesOwnedSection.findByProps({
  "data-dress-garment-block": "base:dress",
});
const longDressOwnedBlock = dressesOwnedSection.findByProps({
  "data-dress-garment-block": "base:full_length_gown",
});
assert.equal(
  dressesOwnedSection.findAllByProps({
    "data-dress-garment-block": "base:dress",
  }).length,
  1,
  "the Dresses card contains one Standard Dress garment block",
);
assert.equal(
  dressesOwnedSection.findAllByProps({
    "data-dress-garment-block": "base:full_length_gown",
  }).length,
  1,
  "the Dresses card contains one Long Dress garment block",
);
assert.doesNotMatch(
  textContent(dressesOwnedSection),
  /With Rope Plus Elastic Band/,
  "Dress construction must not gain With Rope Plus Elastic Band",
);
assert.equal(
  standardDressOwnedBlock.findAllByProps({ "data-custom-detail-group": "dress_construction" }).length,
  0,
  "Standard Dress hides locked dress_construction in Step 4",
);
assert.equal(
  longDressOwnedBlock.findAllByProps({ "data-custom-detail-group": "dress_construction" }).length,
  0,
  "Long Dress hides locked dress_construction in Step 4",
);
assert.match(textContent(standardDressOwnedBlock), /Standard Dress/);
assert.match(textContent(longDressOwnedBlock), /Long Dress/);
void dressOwnedConstructionEvents;
assert.equal(
  standardDressOwnedBlock.findAllByProps({ "data-custom-detail-group": "dress_pockets" }).length,
  1,
  "Standard Dress pockets render inside the Standard Dress garment block",
);
assert.equal(
  longDressOwnedBlock.findAllByProps({ "data-custom-detail-group": "dress_pockets" }).length,
  1,
  "Long Dress pockets render inside the Long Dress garment block",
);
assert.equal(
  dressesOwnedSection.findAllByProps({ "data-custom-detail-group": "dress_pockets" }).length,
  2,
  "no shared Dress pocket fieldset renders outside the garment blocks",
);
const standardDressOwnedPockets = groupInGarmentSection(
  standardDressOwnedBlock,
  "dress_pockets",
);
const longDressOwnedPockets = groupInGarmentSection(
  longDressOwnedBlock,
  "dress_pockets",
);
assert.match(textContent(standardDressOwnedPockets), /Pocket for Standard Dress/);
assert.match(textContent(longDressOwnedPockets), /Pocket for Long Dress/);
assert.match(textContent(standardDressOwnedPockets), /With 1 Side Pocket/);
assert.match(textContent(longDressOwnedPockets), /With 1 Side Pocket/);
assert.doesNotMatch(textContent(standardDressOwnedPockets), /Long Dress/);
assert.doesNotMatch(textContent(longDressOwnedPockets), /Standard Dress/);
const longDressPocketOption = optionInOccurrenceGroup(
  longDressOwnedPockets,
  "With 1 Side Pocket",
);
assert.ok(longDressPocketOption, "Long Dress pocket choices remain visible");
assert.equal(longDressPocketOption.findByType("input").props.disabled, undefined);
assert.match(
  String(longDressPocketOption.findByType("input").props.id),
  /^future-custom-detail-base:full_length_gown-dress_pockets-/,
  "the Long Dress pocket control retains its exact occurrence identity",
);
act(() => {
  longDressPocketOption.findByType("input").props.onChange();
});
assert.deepEqual(dressOwnedSelectionEvents, [[
  "base:full_length_gown",
  "dress_pockets",
  "dress_pocket_1",
]]);
assert.equal(dressOwnedPricing.status, "exact");
if (dressOwnedPricing.status === "exact") {
  assert.equal(dressOwnedPricing.subtotalCents, 0);
  assert.deepEqual(
    dressOwnedReconciliation.subjects.map((subject) => subject.garmentKey),
    ["base:dress", "base:full_length_gown"],
    "Dress presentation leaves authoritative occurrence identity unchanged",
  );
}
act(() => dressOwnedRenderer.unmount());

const skirtOwnedGarmentTypeSelection = reconcileGarmentTypeStepSelection({
  selectedGarmentTypes: ["skirt", "long_skirt"],
  selectedDemographic: "female",
  normalizedCustomDetailCatalog: catalogInspection.activeOptions,
}).selection;
const skirtOwnedReconciliation = reconcileGarmentScopedCustomDetails({
  garmentTypeSelection: skirtOwnedGarmentTypeSelection,
  catalogInspection,
  existingState: createEmptyGarmentScopedCustomDetailsState(),
});
assert.deepEqual(
  skirtOwnedReconciliation.subjects.map((subject) => [
    subject.garmentKey,
    subject.parentGarmentKey,
    subject.parentGarmentType,
  ]),
  [
    ["base:skirt", "base:skirt", "skirt"],
    ["base:long_skirt", "base:long_skirt", "long_skirt"],
  ],
  "Skirt presentation keeps Standard and Long Skirt as independent occurrences",
);
const skirtOwnedInputs = reconcileGarmentScopedPersonalizedInputs({
  reconciliation: skirtOwnedReconciliation,
  catalogInspection,
  existingInputs: createEmptyGarmentScopedCustomDetailInputs(),
});
const skirtOwnedCatalogue = projectFutureCustomDetailsCatalogue({
  garmentTypeSelection: skirtOwnedGarmentTypeSelection,
  reconciliation: skirtOwnedReconciliation,
  activeOptions: catalogInspection.activeOptions,
  additionalGarments: [],
});
assert.deepEqual(
  skirtOwnedCatalogue.coreGroups
    .find((group) => group.selectionGroup === "skirt_length")
    ?.options.map((option) => option.id),
  ["skirt_std", "skirt_long"],
  "Skirt length eligibility remains the full authoritative option set",
);
assert.deepEqual(
  skirtOwnedCatalogue.coreGroups
    .find((group) => group.selectionGroup === "skirt_pockets")
    ?.options.map((option) => option.id),
  ["skirt_pocket_1", "skirt_pocket_2", "skirt_pocket_none"],
  "Skirt pocket eligibility remains the full authoritative option set",
);
const skirtOwnedCompletion = validateGarmentScopedCustomDetailsCompletion({
  earlierStagesComplete: true,
  reconciliation: skirtOwnedReconciliation,
  personalizedInputs: skirtOwnedInputs,
});
const skirtOwnedPricing = calculateGarmentScopedCustomDetailsPricing({
  reconciliation: skirtOwnedReconciliation,
  catalogInspection,
});
const skirtOwnedConstructionEvents: Array<[string, string, string, string]> = [];
const skirtOwnedSelectionEvents: Array<[string, string, string]> = [];
let skirtOwnedRenderer!: ReturnType<typeof create>;
act(() => {
  skirtOwnedRenderer = renderFutureCustomDetailsStage({
    reconciliation: skirtOwnedReconciliation,
    catalogue: skirtOwnedCatalogue,
    personalizedInputs: skirtOwnedInputs.state,
    completion: skirtOwnedCompletion,
    pricing: skirtOwnedPricing,
    constructionEvents: skirtOwnedConstructionEvents,
    selectionEvents: skirtOwnedSelectionEvents,
  });
});
const skirtsOwnedSection = skirtOwnedRenderer.root.findByProps({
  "data-custom-detail-family-section": "skirts",
});
assert.equal(
  skirtOwnedRenderer.root.findAllByProps({
    "data-custom-detail-family-section": "skirts",
  }).length,
  1,
  "Step 4 renders exactly one Skirts family section for a Skirt-only order",
);
const standardSkirtOwnedBlock = skirtsOwnedSection.findByProps({
  "data-skirt-garment-block": "base:skirt",
});
const longSkirtOwnedBlock = skirtsOwnedSection.findByProps({
  "data-skirt-garment-block": "base:long_skirt",
});
assert.equal(
  skirtsOwnedSection.findAllByProps({
    "data-skirt-garment-block": "base:skirt",
  }).length,
  1,
  "the Skirts card contains one Standard Skirt garment block",
);
assert.equal(
  skirtsOwnedSection.findAllByProps({
    "data-skirt-garment-block": "base:long_skirt",
  }).length,
  1,
  "the Skirts card contains one Long Skirt garment block",
);
assert.equal(
  standardSkirtOwnedBlock.findAllByProps({ "data-custom-detail-group": "skirt_length" }).length,
  0,
  "Base Standard Skirt hides redundant skirt_length in Step 4",
);
assert.equal(
  longSkirtOwnedBlock.findAllByProps({ "data-custom-detail-group": "skirt_length" }).length,
  0,
  "Base Long Skirt hides redundant skirt_length in Step 4",
);
assert.match(textContent(standardSkirtOwnedBlock), /Standard Skirt/);
assert.match(textContent(longSkirtOwnedBlock), /Long Skirt/);
assert.doesNotMatch(
  textContent(skirtsOwnedSection),
  /With Rope Plus Elastic Band/,
  "Skirt section must not gain With Rope Plus Elastic Band",
);
assert.equal(skirtOwnedConstructionEvents.length, 0);
assert.equal(
  standardSkirtOwnedBlock.findAllByProps({ "data-custom-detail-group": "skirt_pockets" }).length,
  1,
  "Standard Skirt pockets render inside the Standard Skirt garment block",
);
assert.equal(
  longSkirtOwnedBlock.findAllByProps({ "data-custom-detail-group": "skirt_pockets" }).length,
  1,
  "Long Skirt pockets render inside the Long Skirt garment block",
);
assert.equal(
  skirtsOwnedSection.findAllByProps({ "data-custom-detail-group": "skirt_pockets" }).length,
  2,
  "no shared Skirt pocket fieldset renders outside the garment blocks",
);
const standardSkirtOwnedPockets = groupInGarmentSection(
  standardSkirtOwnedBlock,
  "skirt_pockets",
);
const longSkirtOwnedPockets = groupInGarmentSection(
  longSkirtOwnedBlock,
  "skirt_pockets",
);
assert.match(textContent(standardSkirtOwnedPockets), /Pocket for Standard Skirt/);
assert.match(textContent(longSkirtOwnedPockets), /Pocket for Long Skirt/);
assert.match(textContent(standardSkirtOwnedPockets), /With 1 Side Pocket/);
assert.match(textContent(longSkirtOwnedPockets), /With 2 Side Pockets/);
assert.doesNotMatch(textContent(standardSkirtOwnedPockets), /Long Skirt/);
assert.doesNotMatch(textContent(longSkirtOwnedPockets), /Standard Skirt/);
const longSkirtPocketOption = optionInOccurrenceGroup(
  longSkirtOwnedPockets,
  "With 1 Side Pocket",
);
assert.ok(longSkirtPocketOption, "Long Skirt pocket choices remain visible");
assert.equal(longSkirtPocketOption.findByType("input").props.disabled, undefined);
assert.match(
  String(longSkirtPocketOption.findByType("input").props.id),
  /^future-custom-detail-base:long_skirt-skirt_pockets-/,
  "the Long Skirt pocket control retains its exact occurrence identity",
);
act(() => {
  longSkirtPocketOption.findByType("input").props.onChange();
});
assert.deepEqual(skirtOwnedSelectionEvents, [[
  "base:long_skirt",
  "skirt_pockets",
  "skirt_pocket_1",
]]);
assert.equal(skirtOwnedPricing.status, "exact");
if (skirtOwnedPricing.status === "exact") {
  assert.equal(skirtOwnedPricing.subtotalCents, 0);
  assert.deepEqual(
    skirtOwnedReconciliation.subjects.map((subject) => subject.garmentKey),
    ["base:skirt", "base:long_skirt"],
    "Skirt presentation leaves authoritative occurrence identity unchanged",
  );
}
act(() => skirtOwnedRenderer.unmount());

const trouserOwnedGarmentTypeSelection = reconcileGarmentTypeStepSelection({
  selectedGarmentTypes: ["trouser"],
  selectedDemographic: "male",
  normalizedCustomDetailCatalog: catalogInspection.activeOptions,
}).selection;
const trouserOwnedReconciliation = reconcileGarmentScopedCustomDetails({
  garmentTypeSelection: trouserOwnedGarmentTypeSelection,
  catalogInspection,
  existingState: createEmptyGarmentScopedCustomDetailsState(),
});
const trouserOwnedInputs = reconcileGarmentScopedPersonalizedInputs({
  reconciliation: trouserOwnedReconciliation,
  catalogInspection,
  existingInputs: createEmptyGarmentScopedCustomDetailInputs(),
});
const trouserOwnedCatalogue = projectFutureCustomDetailsCatalogue({
  garmentTypeSelection: trouserOwnedGarmentTypeSelection,
  reconciliation: trouserOwnedReconciliation,
  activeOptions: catalogInspection.activeOptions,
  additionalGarments: [],
});
const trouserOwnedCompletion = validateGarmentScopedCustomDetailsCompletion({
  earlierStagesComplete: true,
  reconciliation: trouserOwnedReconciliation,
  personalizedInputs: trouserOwnedInputs,
});
const trouserOwnedPricing = calculateGarmentScopedCustomDetailsPricing({
  reconciliation: trouserOwnedReconciliation,
  catalogInspection,
});
const trouserOwnedConstructionEvents: Array<[string, string, string, string]> = [];
const trouserOwnedSelectionEvents: Array<[string, string, string]> = [];
let trouserOwnedRenderer!: ReturnType<typeof create>;
act(() => {
  trouserOwnedRenderer = renderFutureCustomDetailsStage({
    reconciliation: trouserOwnedReconciliation,
    catalogue: trouserOwnedCatalogue,
    personalizedInputs: trouserOwnedInputs.state,
    completion: trouserOwnedCompletion,
    pricing: trouserOwnedPricing,
    constructionEvents: trouserOwnedConstructionEvents,
    selectionEvents: trouserOwnedSelectionEvents,
  });
});
const trouserOwnedSection = trouserOwnedRenderer.root.findByProps({
  "data-custom-detail-family-section": "trouser",
});
assert.equal(
  trouserOwnedRenderer.root.findAllByProps({
    "data-custom-detail-family-section": "trouser",
  }).length,
  1,
  "Step 4 renders exactly one Trouser family section for a Trouser-only order",
);
const trouserOwnedBlock = trouserOwnedSection.findByProps({
  "data-trouser-garment-block": "base:trouser",
});
assert.equal(
  trouserOwnedSection.findAllByProps({
    "data-trouser-garment-block": "base:trouser",
  }).length,
  1,
  "Trouser Main Garment and Pocket controls share one garment presentation unit",
);
const trouserOwnedConstruction = groupInGarmentSection(
  trouserOwnedBlock,
  "trouser_fastening",
);
const trouserOwnedPockets = groupInGarmentSection(
  trouserOwnedBlock,
  "trouser_pockets",
);
assert.match(textContent(trouserOwnedConstruction), /Waistband Fastening/);
assert.match(
  textContent(trouserOwnedConstruction),
  /Choose your preferred waistband fastening for this garment\./,
);
assert.match(textContent(trouserOwnedPockets), /Pocket for Trouser/);
assert.equal(
  trouserOwnedSection.findAllByProps({ "data-custom-detail-group": "trouser_pockets" }).length,
  1,
  "Trouser pockets stay inside the Trouser garment unit",
);
const trouserBelt = optionInOccurrenceGroup(trouserOwnedConstruction, "With Belt Holder");
assert.ok(trouserBelt);
assert.match(
  String(trouserBelt.findByType("input").props.id),
  /^future-custom-detail-base:trouser-trouser_fastening-trouser_belt$/,
  "the Trouser construction control retains its exact occurrence identity",
);
const trouserRopeElastic = optionInOccurrenceGroup(
  trouserOwnedConstruction,
  "With Rope Plus Elastic Band",
);
assert.ok(trouserRopeElastic, "Trouser exposes With Rope Plus Elastic Band");
assert.match(
  String(trouserRopeElastic.findByType("input").props.id),
  /^future-custom-detail-base:trouser-trouser_fastening-trouser_rope_elastic$/,
  "the Trouser Rope Plus Elastic control retains its exact occurrence identity",
);
assert.match(
  textContent(trouserRopeElastic),
  /€85\.00/,
  "unselected Trouser Rope Plus Elastic shows the €85 construction total",
);
act(() => {
  trouserBelt.findByType("input").props.onChange();
});
assert.deepEqual(trouserOwnedConstructionEvents, [[
  "base:trouser",
  "trouser",
  "trouser_fastening",
  "trouser_belt",
]]);
assert.deepEqual(
  trouserOwnedReconciliation.subjects.map((subject) => [
    subject.garmentKey,
    subject.parentGarmentKey,
  ]),
  [["base:trouser", "base:trouser"]],
);
assert.equal(trouserOwnedPricing.status, "exact");
assert.equal(trouserOwnedPricing.subtotal, 0);
act(() => trouserOwnedRenderer.unmount());

const shortsOwnedGarmentTypeSelection = reconcileGarmentTypeStepSelection({
  selectedGarmentTypes: ["standard_shorts", "bum_shorts"],
  selectedDemographic: "unisex",
  normalizedCustomDetailCatalog: catalogInspection.activeOptions,
}).selection;
const shortsOwnedReconciliation = reconcileGarmentScopedCustomDetails({
  garmentTypeSelection: shortsOwnedGarmentTypeSelection,
  catalogInspection,
  existingState: createEmptyGarmentScopedCustomDetailsState(),
});
const shortsOwnedInputs = reconcileGarmentScopedPersonalizedInputs({
  reconciliation: shortsOwnedReconciliation,
  catalogInspection,
  existingInputs: createEmptyGarmentScopedCustomDetailInputs(),
});
const shortsOwnedCatalogue = projectFutureCustomDetailsCatalogue({
  garmentTypeSelection: shortsOwnedGarmentTypeSelection,
  reconciliation: shortsOwnedReconciliation,
  activeOptions: catalogInspection.activeOptions,
  additionalGarments: [],
});
const shortsOwnedCompletion = validateGarmentScopedCustomDetailsCompletion({
  earlierStagesComplete: true,
  reconciliation: shortsOwnedReconciliation,
  personalizedInputs: shortsOwnedInputs,
});
const shortsOwnedPricing = calculateGarmentScopedCustomDetailsPricing({
  reconciliation: shortsOwnedReconciliation,
  catalogInspection,
});
const shortsOwnedConstructionEvents: Array<[string, string, string, string]> = [];
const shortsOwnedSelectionEvents: Array<[string, string, string]> = [];
let shortsOwnedRenderer!: ReturnType<typeof create>;
act(() => {
  shortsOwnedRenderer = renderFutureCustomDetailsStage({
    reconciliation: shortsOwnedReconciliation,
    catalogue: shortsOwnedCatalogue,
    personalizedInputs: shortsOwnedInputs.state,
    completion: shortsOwnedCompletion,
    pricing: shortsOwnedPricing,
    constructionEvents: shortsOwnedConstructionEvents,
    selectionEvents: shortsOwnedSelectionEvents,
  });
});
const shortsOwnedSection = shortsOwnedRenderer.root.findByProps({
  "data-custom-detail-family-section": "shorts",
});
assert.equal(
  shortsOwnedRenderer.root.findAllByProps({
    "data-custom-detail-family-section": "shorts",
  }).length,
  1,
  "Step 4 renders exactly one Shorts family section for a Shorts-only order",
);
const nikkaOwnedBlock = shortsOwnedSection.findByProps({
  "data-shorts-garment-block": "base:standard_shorts",
});
const bumOwnedBlock = shortsOwnedSection.findByProps({
  "data-shorts-garment-block": "base:bum_shorts",
});
assert.equal(
  shortsOwnedSection.findAllByProps({
    "data-shorts-garment-block": "base:standard_shorts",
  }).length,
  1,
  "Standard Nikka Shorts has its own garment block",
);
assert.equal(
  shortsOwnedSection.findAllByProps({
    "data-shorts-garment-block": "base:bum_shorts",
  }).length,
  1,
  "Standard Bum Shorts has its own garment block",
);
const nikkaOwnedConstruction = groupInGarmentSection(
  nikkaOwnedBlock,
  "standard_shorts_fastening",
);
const bumOwnedConstruction = groupInGarmentSection(
  bumOwnedBlock,
  "bum_shorts_fastening",
);
assert.equal(
  nikkaOwnedBlock.findAllByProps({ "data-custom-detail-group": "bum_shorts_fastening" }).length,
  0,
  "Nikka construction options do not leak into the Bum Shorts block",
);
assert.equal(
  bumOwnedBlock.findAllByProps({ "data-custom-detail-group": "standard_shorts_fastening" }).length,
  0,
  "Bum Shorts construction options do not leak into the Nikka block",
);
assert.match(textContent(nikkaOwnedBlock), /Standard Nikka Shorts/);
assert.match(textContent(nikkaOwnedConstruction), /Waistband Fastening/);
assert.match(
  textContent(nikkaOwnedConstruction),
  /Choose your preferred waistband fastening for this garment\./,
);
assert.match(textContent(nikkaOwnedConstruction), /ending just above the knee/);
assert.doesNotMatch(textContent(nikkaOwnedConstruction), /below the crotch/);
assert.match(textContent(bumOwnedBlock), /Standard Bum Shorts/);
assert.match(textContent(bumOwnedConstruction), /Waistband Fastening/);
assert.match(
  textContent(bumOwnedConstruction),
  /Choose your preferred waistband fastening for this garment\./,
);
assert.match(textContent(bumOwnedConstruction), /below the crotch/);
assert.doesNotMatch(textContent(bumOwnedConstruction), /above the knee/);
const nikkaOwnedPockets = groupInGarmentSection(
  nikkaOwnedBlock,
  "standard_shorts_pockets",
);
const bumOwnedPockets = groupInGarmentSection(
  bumOwnedBlock,
  "bum_shorts_pockets",
);
assert.match(textContent(nikkaOwnedPockets), /Pocket for Standard Nikka Shorts/);
assert.match(textContent(bumOwnedPockets), /Pocket for Standard Bum Shorts/);
assert.equal(
  nikkaOwnedBlock.findAllByProps({ "data-custom-detail-group": "bum_shorts_pockets" }).length,
  0,
);
assert.equal(
  bumOwnedBlock.findAllByProps({ "data-custom-detail-group": "standard_shorts_pockets" }).length,
  0,
);
const nikkaBelt = optionInOccurrenceGroup(nikkaOwnedConstruction, "With Belt Holder");
assert.ok(nikkaBelt);
assert.match(
  String(nikkaBelt.findByType("input").props.id),
  /^future-custom-detail-base:standard_shorts-standard_shorts_fastening-shorts_std_belt$/,
);
const nikkaRopeElastic = optionInOccurrenceGroup(
  nikkaOwnedConstruction,
  "With Rope Plus Elastic Band",
);
const bumRopeElastic = optionInOccurrenceGroup(
  bumOwnedConstruction,
  "With Rope Plus Elastic Band",
);
assert.ok(nikkaRopeElastic, "Nikka exposes With Rope Plus Elastic Band");
assert.ok(bumRopeElastic, "Bum Shorts exposes With Rope Plus Elastic Band");
assert.match(
  String(nikkaRopeElastic.findByType("input").props.id),
  /^future-custom-detail-base:standard_shorts-standard_shorts_fastening-shorts_std_rope_elastic$/,
);
assert.match(
  String(bumRopeElastic.findByType("input").props.id),
  /^future-custom-detail-base:bum_shorts-bum_shorts_fastening-bum_rope_elastic$/,
);
assert.match(textContent(nikkaRopeElastic), /€85\.00/);
assert.match(textContent(bumRopeElastic), /€85\.00/);
act(() => {
  nikkaRopeElastic.findByType("input").props.onChange();
});
assert.deepEqual(shortsOwnedConstructionEvents, [[
  "base:standard_shorts",
  "standard_shorts",
  "standard_shorts_fastening",
  "shorts_std_rope_elastic",
]], "selecting Rope Plus Elastic on Nikka must not select it on Bum Shorts");
act(() => {
  nikkaBelt.findByType("input").props.onChange();
});
assert.deepEqual(shortsOwnedConstructionEvents, [
  [
    "base:standard_shorts",
    "standard_shorts",
    "standard_shorts_fastening",
    "shorts_std_rope_elastic",
  ],
  [
    "base:standard_shorts",
    "standard_shorts",
    "standard_shorts_fastening",
    "shorts_std_belt",
  ],
]);
assert.deepEqual(
  shortsOwnedReconciliation.subjects.map((subject) => subject.garmentKey),
  ["base:standard_shorts", "base:bum_shorts"],
);
assert.equal(shortsOwnedPricing.status, "exact");
assert.equal(shortsOwnedPricing.subtotal, 0);
act(() => shortsOwnedRenderer.unmount());

const dressNeckGarmentTypeSelection = reconcileGarmentTypeStepSelection({
  selectedGarmentTypes: ["dress", "full_length_gown"],
  selectedDemographic: "female",
  normalizedCustomDetailCatalog: catalogInspection.activeOptions,
}).selection;
const dressNeckReconciliation = reconcileGarmentScopedCustomDetails({
  garmentTypeSelection: dressNeckGarmentTypeSelection,
  catalogInspection,
  existingState: createEmptyGarmentScopedCustomDetailsState(),
});
const dressNeckInputs = reconcileGarmentScopedPersonalizedInputs({
  reconciliation: dressNeckReconciliation,
  catalogInspection,
  existingInputs: createEmptyGarmentScopedCustomDetailInputs(),
});
const dressNeckCatalogue = projectFutureCustomDetailsCatalogue({
  garmentTypeSelection: dressNeckGarmentTypeSelection,
  reconciliation: dressNeckReconciliation,
  activeOptions: catalogInspection.activeOptions,
  additionalGarments: [],
});
const dressNeckCompletion = validateGarmentScopedCustomDetailsCompletion({
  earlierStagesComplete: true,
  reconciliation: dressNeckReconciliation,
  personalizedInputs: dressNeckInputs,
});
const dressNeckPricing = calculateGarmentScopedCustomDetailsPricing({
  reconciliation: dressNeckReconciliation,
  catalogInspection,
});
let dressNeckRenderer!: ReturnType<typeof create>;
act(() => {
  dressNeckRenderer = create(
    createElement(DormantFutureCustomDetailsStep, {
      stage: "custom_details",
      reconciliation: dressNeckReconciliation,
      catalogue: dressNeckCatalogue,
      personalizedInputs: dressNeckInputs.state,
      completion: dressNeckCompletion,
      pricing: dressNeckPricing,
      orderLevelCustomDetailsPrice: 0,
      constructionBreakdown: { status: "complete", rows: [] },
      constructionSubtotal: 0,
      designSelections: {},
      selectedStyle: null,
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
const dressNeckGroup = dressNeckRenderer.root.findByProps({
  "data-custom-detail-group": "neck_design",
});
assert.equal(
  textContent(dressNeckGroup.findByProps({
    "data-custom-detail-occurrence": "base:dress",
  })).trim(),
  "Neck Design for Standard Dress",
  "Standard Dress Neck Design heading derives from its Main Garment label",
);
assert.equal(
  textContent(dressNeckGroup.findByProps({
    "data-custom-detail-occurrence": "base:full_length_gown",
  })).trim(),
  "Neck Design for Long Dress",
  "Long Dress Neck Design heading derives from its Main Garment label",
);
assert.match(textContent(dressNeckGroup), /No Collar/);
assert.match(textContent(dressNeckGroup), /Vertical Collar/);
assert.match(textContent(dressNeckGroup), /Flat Collar/);
assertNeckDesignPhotos(dressNeckGroup, "base:dress");
assertNeckDesignPhotos(dressNeckGroup, "base:full_length_gown");
act(() => dressNeckRenderer.unmount());

const fullFamilyOrderSelection = reconcileGarmentTypeStepSelection({
  selectedGarmentTypes: [
    "shirt",
    "kaftan",
    "dress",
    "full_length_gown",
    "trouser",
    "skirt",
    "long_skirt",
    "standard_shorts",
    "bum_shorts",
  ],
  selectedDemographic: "unisex",
  normalizedCustomDetailCatalog: catalogInspection.activeOptions,
}).selection;
const fullFamilyOrderReconciliation = reconcileGarmentScopedCustomDetails({
  garmentTypeSelection: fullFamilyOrderSelection,
  catalogInspection,
  existingState: createEmptyGarmentScopedCustomDetailsState(),
});
const fullFamilyOrderInputs = reconcileGarmentScopedPersonalizedInputs({
  reconciliation: fullFamilyOrderReconciliation,
  catalogInspection,
  existingInputs: createEmptyGarmentScopedCustomDetailInputs(),
});
const fullFamilyOrderCatalogue = projectFutureCustomDetailsCatalogue({
  garmentTypeSelection: fullFamilyOrderSelection,
  reconciliation: fullFamilyOrderReconciliation,
  activeOptions: catalogInspection.activeOptions,
  additionalGarments: [],
});
const fullFamilyOrderCompletion = validateGarmentScopedCustomDetailsCompletion({
  earlierStagesComplete: true,
  reconciliation: fullFamilyOrderReconciliation,
  personalizedInputs: fullFamilyOrderInputs,
});
const fullFamilyOrderPricing = calculateGarmentScopedCustomDetailsPricing({
  reconciliation: fullFamilyOrderReconciliation,
  catalogInspection,
});
let fullFamilyOrderRenderer!: ReturnType<typeof create>;
act(() => {
  fullFamilyOrderRenderer = create(
    createElement(DormantFutureCustomDetailsStep, {
      stage: "custom_details",
      reconciliation: fullFamilyOrderReconciliation,
      catalogue: fullFamilyOrderCatalogue,
      personalizedInputs: fullFamilyOrderInputs.state,
      completion: fullFamilyOrderCompletion,
      pricing: fullFamilyOrderPricing,
      orderLevelCustomDetailsPrice: 0,
      constructionBreakdown: { status: "complete", rows: [] },
      constructionSubtotal: 0,
      designSelections: {},
      selectedStyle: null,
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
assert.deepEqual(
  fullFamilyOrderRenderer.root
    .findAll((node) => Boolean(node.props["data-custom-detail-family-section"]))
    .map((section) => section.props["data-custom-detail-family-section"]),
  ["shirts", "dresses", "neck", "trouser", "skirts", "shorts"],
  "Step 4 renders upper-body garment families before shared Neck Design and lower-body families after it",
);
assert.equal(
  fullFamilyOrderRenderer.root.findByProps({
    "data-custom-detail-family-section": "neck",
  }).findAllByProps({ "data-custom-detail-group": "neck_design" }).length,
  1,
  "shared Neck Design renders once after all upper-body garment families",
);
const getOccurrenceControlIds = (group: ReactTestInstance): string[] =>
  group
    .findAllByType("input")
    .map((input) => input.props.id)
    .filter((id): id is string => typeof id === "string");
const assertOccurrenceOwnedGroup = ({
  block,
  selectionGroup,
  controlIdPrefix,
}: {
  block: ReactTestInstance;
  selectionGroup: string;
  controlIdPrefix: string;
}) => {
  const group = groupInGarmentSection(block, selectionGroup);
  const controlIds = getOccurrenceControlIds(group);
  assert.ok(controlIds.length > 0, `${selectionGroup} retains its selectable controls`);
  assert.ok(
    controlIds.every((controlId) => controlId.startsWith(controlIdPrefix)),
    `${selectionGroup} controls retain their exact garment occurrence identity`,
  );
  return group;
};

const dressesSection = fullFamilyOrderRenderer.root.findByProps({
  "data-custom-detail-family-section": "dresses",
});
const standardDressBlock = dressesSection.findByProps({
  "data-dress-garment-block": "base:dress",
});
const longDressBlock = dressesSection.findByProps({
  "data-dress-garment-block": "base:full_length_gown",
});
assert.equal(
  fullFamilyOrderRenderer.root.findAllByProps({
    "data-custom-detail-family-section": "dresses",
  }).length,
  1,
  "Step 4 renders exactly one Dresses family section",
);
assert.match(textContent(standardDressBlock), /Standard Dress/);
assert.match(textContent(longDressBlock), /Long Dress/);
assert.match(
  String(standardDressBlock.findByType("div").props.className),
  /flex-col/,
  "Dress blocks stack their construction sections as full-width blocks",
);
assert.deepEqual(
  standardDressBlock
    .findAll(
      (node) =>
        typeof node.type === "string" &&
        (node.props["data-custom-detail-group"] === "dress_construction" ||
          node.props["data-custom-detail-section"] === "dress-additional-clothes-costs" ||
          node.props["data-custom-detail-group"] === "dress_pockets"),
    )
    .map((node) => node.props["data-custom-detail-group"] || node.props["data-custom-detail-section"]),
  ["dress-additional-clothes-costs", "dress_pockets"],
  "Dress sections omit locked dress_construction and read Additional Clothes Costs, then Pocket",
);
assert.equal(
  standardDressBlock.findAllByProps({ "data-custom-detail-group": "dress_construction" }).length,
  0,
  "Base Standard Dress hides locked dress_construction in Step 4",
);
assert.equal(
  longDressBlock.findAllByProps({ "data-custom-detail-group": "dress_construction" }).length,
  0,
  "Base Long Dress hides locked dress_construction in Step 4",
);
const standardDressPockets = assertOccurrenceOwnedGroup({
  block: standardDressBlock,
  selectionGroup: "dress_pockets",
  controlIdPrefix: "future-custom-detail-base:dress-dress_pockets-",
});
const longDressPockets = assertOccurrenceOwnedGroup({
  block: longDressBlock,
  selectionGroup: "dress_pockets",
  controlIdPrefix: "future-custom-detail-base:full_length_gown-dress_pockets-",
});
assert.match(textContent(standardDressPockets), /Pocket for Standard Dress/);
assert.match(textContent(longDressPockets), /Pocket for Long Dress/);
assert.doesNotMatch(textContent(standardDressPockets), /Long Dress/);
assert.doesNotMatch(textContent(longDressPockets), /Standard Dress/);
assert.equal(
  dressesSection.findAllByProps({ "data-custom-detail-group": "dress_pockets" }).length,
  2,
  "No shared Dress pocket group renders outside the two garment blocks",
);

const skirtsSection = fullFamilyOrderRenderer.root.findByProps({
  "data-custom-detail-family-section": "skirts",
});
const standardSkirtBlock = skirtsSection.findByProps({
  "data-skirt-garment-block": "base:skirt",
});
const longSkirtBlock = skirtsSection.findByProps({
  "data-skirt-garment-block": "base:long_skirt",
});
assert.equal(
  fullFamilyOrderRenderer.root.findAllByProps({
    "data-custom-detail-family-section": "skirts",
  }).length,
  1,
  "Step 4 renders exactly one Skirts family section",
);
assert.match(textContent(standardSkirtBlock), /Standard Skirt/);
assert.match(textContent(longSkirtBlock), /Long Skirt/);
assert.match(
  String(standardSkirtBlock.findByType("div").props.className),
  /flex-col/,
  "Skirt blocks stack their construction sections as full-width blocks",
);
assert.deepEqual(
  standardSkirtBlock
    .findAll(
      (node) =>
        typeof node.type === "string" &&
        (node.props["data-custom-detail-group"] === "skirt_length" ||
          node.props["data-custom-detail-section"] === "skirt-additional-clothes-costs" ||
          node.props["data-custom-detail-group"] === "skirt_pockets"),
    )
    .map((node) => node.props["data-custom-detail-group"] || node.props["data-custom-detail-section"]),
  ["skirt-additional-clothes-costs", "skirt_pockets"],
  "Base Skirt sections omit locked skirt_length and read Additional Clothes Costs, then Pocket",
);
assert.equal(
  standardSkirtBlock.findAllByProps({ "data-custom-detail-group": "skirt_length" }).length,
  0,
  "Base Standard Skirt hides locked skirt_length in Step 4",
);
assert.equal(
  longSkirtBlock.findAllByProps({ "data-custom-detail-group": "skirt_length" }).length,
  0,
  "Base Long Skirt hides locked skirt_length in Step 4",
);
const standardSkirtPockets = assertOccurrenceOwnedGroup({
  block: standardSkirtBlock,
  selectionGroup: "skirt_pockets",
  controlIdPrefix: "future-custom-detail-base:skirt-skirt_pockets-",
});
const longSkirtPockets = assertOccurrenceOwnedGroup({
  block: longSkirtBlock,
  selectionGroup: "skirt_pockets",
  controlIdPrefix: "future-custom-detail-base:long_skirt-skirt_pockets-",
});
assert.match(textContent(standardSkirtPockets), /Pocket for Standard Skirt/);
assert.match(textContent(longSkirtPockets), /Pocket for Long Skirt/);
assert.doesNotMatch(textContent(standardSkirtPockets), /Long Skirt/);
assert.doesNotMatch(textContent(longSkirtPockets), /Standard Skirt/);
assert.equal(
  skirtsSection.findAllByProps({ "data-custom-detail-group": "skirt_pockets" }).length,
  2,
  "No shared Skirt pocket group renders outside the two garment blocks",
);
const trouserFamilySection = fullFamilyOrderRenderer.root.findByProps({
  "data-custom-detail-family-section": "trouser",
});
assert.equal(
  trouserFamilySection.findAllByProps({
    "data-trouser-garment-block": "base:trouser",
  }).length,
  1,
);
assert.match(
  textContent(trouserFamilySection.findByProps({
    "data-trouser-garment-block": "base:trouser",
  })),
  /Pocket for Trouser/,
);
const shortsFamilySection = fullFamilyOrderRenderer.root.findByProps({
  "data-custom-detail-family-section": "shorts",
});
assert.equal(
  shortsFamilySection.findAllByProps({
    "data-shorts-garment-block": "base:standard_shorts",
  }).length,
  1,
);
assert.equal(
  shortsFamilySection.findAllByProps({
    "data-shorts-garment-block": "base:bum_shorts",
  }).length,
  1,
);
act(() => fullFamilyOrderRenderer.unmount());

const personalizedFieldset = () => personalizedLayoutRenderer!.root.findByProps({
  "data-custom-detail-group": PERSONALIZED_ADDITIONAL_REQUIREMENT_SELECTION_GROUP,
});
const personalizedOptionGrid = () => personalizedLayoutRenderer!.root.findByProps({
  "data-custom-detail-option-grid": PERSONALIZED_ADDITIONAL_REQUIREMENT_SELECTION_GROUP,
});
const personalizedOptionLabel = () => personalizedFieldset()
  .findAllByType("label")
  .find((label) => textContent(label).includes("Personalized Additional Requirement"));
const personalizedNoneLabel = () => personalizedFieldset()
  .findAllByType("label")
  .find((label) => textContent(label).trim().startsWith("None"));

assert.ok(personalizedNoneLabel(), "Personalized Additional must retain None");
assert.ok(
  personalizedOptionLabel(),
  "Personalized Additional must retain its evaluation-required option",
);
assert.ok(
  !textContent(personalizedOptionLabel() || null).includes(
    "Additional cost will depend on evaluation of personalized needs.",
  ),
  "the concise Personalized card must not carry the selected-only evaluation explanation",
);
assert.ok(
  !textContent(personalizedOptionLabel() || null).includes(
    "Confirmed after tailoring review",
  ),
  "the concise Personalized card must not carry the selected-only review notice",
);
assert.equal(personalizedNoneLabel()?.findByType("input").props.checked, true);
assert.match(
  String(personalizedOptionGrid().props.className),
  /sm:grid-cols-2/,
  "Personalized Additional must retain its two peer choices",
);
assert.equal(
  personalizedNoneLabel()?.parent,
  personalizedOptionGrid(),
  "None must share the personalized option grid",
);
assert.equal(
  personalizedOptionLabel()?.parent?.parent,
  personalizedOptionGrid(),
  "the personalized option card must share the same option grid as None",
);
const ordinaryOptionGrids = neckRenderer.root
  .findAll((node) => node.props["data-custom-detail-option-grid"])
  .filter(
    (grid) =>
      grid.props["data-custom-detail-option-grid"] !==
      PERSONALIZED_ADDITIONAL_REQUIREMENT_SELECTION_GROUP,
  );
assert.ok(
  ordinaryOptionGrids.length > 0,
  "the rendered Step 4 catalogue must include ordinary option groups",
);
assert.ok(
  ordinaryOptionGrids.every(
    (grid) => !String(grid.props.className).includes("sm:grid-cols-2"),
  ),
  "ordinary Step 4 option groups must not use the Personalized Additional Requirement sm:grid-cols-2 layout",
);
const ordinaryNoneLabel = ordinaryOptionGrids
  .flatMap((grid) => grid.findAllByType("label"))
  .find((label) => textContent(label).trim().startsWith("None"));
const ordinaryOptionLabel = ordinaryOptionGrids
  .flatMap((grid) => grid.findAllByType("label"))
  .find((label) => !textContent(label).trim().startsWith("None"));
assert.ok(ordinaryNoneLabel, "ordinary option groups must retain None");
assert.ok(ordinaryOptionLabel, "ordinary option groups must retain their options");
assert.ok(
  [ordinaryNoneLabel, ordinaryOptionLabel].every((label) =>
    ["min-h-20", "items-start", "gap-3", "p-3"].every((token) =>
      String(label?.props.className).includes(token),
    ),
  ),
  "None and ordinary choices must share the same normal option-card geometry",
);
assert.equal(
  personalizedLayoutRenderer!.root.findAllByProps({
    "data-custom-detail-conditional-row": PERSONALIZED_ADDITIONAL_REQUIREMENT_OPTION_ID,
  }).length,
  0,
  "the conditional detail must remain hidden until Personalized Additional is selected",
);

act(() => {
  personalizedOptionLabel()?.findByType("input").props.onChange();
});
const personalizedDetail = personalizedLayoutRenderer!.root.findByProps({
  "data-custom-detail-conditional-row": PERSONALIZED_ADDITIONAL_REQUIREMENT_OPTION_ID,
});
assert.equal(
  personalizedDetail.props["data-custom-detail-conditional-group"],
  PERSONALIZED_ADDITIONAL_REQUIREMENT_SELECTION_GROUP,
  "the conditional detail must remain associated with Personalized Additional",
);
assert.ok(
  textContent(personalizedDetail).includes(
    "Additional cost will depend on evaluation of personalized needs.",
  ),
  "the selected-only detail must retain the evaluation explanation",
);
assert.ok(
  textContent(personalizedDetail).includes("Confirmed after tailoring review"),
  "the selected-only detail must retain the tailoring-review notice",
);
assert.equal(
  personalizedDetail.parent,
  personalizedOptionGrid().parent,
  "the conditional detail must be a full-width sibling of the option grid",
);
assert.ok(
  personalizedDetail.parent!.children.indexOf(personalizedDetail) >
  personalizedDetail.parent!.children.indexOf(personalizedOptionGrid()),
  "the conditional detail must follow the entire option grid",
);
assert.match(
  textContent(personalizedFieldset().findByType("legend")),
  /Incomplete/,
  "a selected personalized requirement without a description stays Incomplete",
);
const emptyRequirementMessage = "Describe your personalized requirement before continuing.";
assert.equal(
  textContent(personalizedLayoutRenderer!.root).split(emptyRequirementMessage).length - 1,
  1,
  "an empty personalized requirement shows that error once, under the textarea",
);
const personalizedTextarea = personalizedDetail.findByType("textarea");
act(() => {
  personalizedTextarea.props.onChange({ target: { value: "Add a family crest on the left chest." } });
});
assert.equal(
  personalizedLayoutRenderer!.root
    .findByProps({
      "data-custom-detail-conditional-row": PERSONALIZED_ADDITIONAL_REQUIREMENT_OPTION_ID,
    })
    .findByType("textarea").props.value,
  "Add a family crest on the left chest.",
  "the displayed conditional detail must retain the selected option's persisted text",
);
const describedPersonalizedFieldset = personalizedFieldset();
assert.equal(
  textContent(describedPersonalizedFieldset.findByType("legend")).includes("Incomplete"),
  false,
  "a described personalized requirement must not be marked Incomplete",
);
assert.match(
  textContent(describedPersonalizedFieldset.findByType("legend")),
  /Evaluation pending/,
);
assert.equal(
  textContent(describedPersonalizedFieldset).includes(
    "This personalized detail requires a price evaluation.",
  ),
  false,
  "price evaluation stays a price state and is not an error on a filled requirement",
);
assert.equal(
  neckLayoutReconciliation.state.selectionsByGarmentKey["base:shirt"]?.[
  PERSONALIZED_ADDITIONAL_REQUIREMENT_SELECTION_GROUP
  ],
  PERSONALIZED_ADDITIONAL_REQUIREMENT_OPTION_ID,
  "selecting Personalized Additional must retain the existing selection authority",
);
act(() => {
  personalizedNoneLabel()?.findByType("input").props.onChange();
});
assert.equal(personalizedNoneLabel()?.findByType("input").props.checked, true);
assert.equal(
  personalizedLayoutRenderer!.root.findAllByProps({
    "data-custom-detail-conditional-row": PERSONALIZED_ADDITIONAL_REQUIREMENT_OPTION_ID,
  }).length,
  0,
  "selecting None must hide the personalized detail without changing the option catalogue",
);
assert.match(
  textContent(personalizedFieldset().findByType("legend")),
  /Optional/,
  "clearing Personalized Additional returns the group to optional",
);

let constructionBreakdownRenderer!: ReturnType<typeof create>;
act(() => {
  constructionBreakdownRenderer = create(createNeckStep({
    constructionBreakdown: {
      status: "complete",
      rows: [{
        garmentKey: "base:shirt",
        garmentLabel: "Shirt",
        constructionLabel: "Standard Length Shirt, Short Sleeve",
        role: "main",
        priceCents: 6500,
      }],
    },
    constructionSubtotal: 65,
  }));
});
const constructionBreakdown = constructionBreakdownRenderer.root.findByProps({
  "data-construction-price-breakdown": true,
});
assert.equal(
  textContent(constructionBreakdown.findByProps({ "data-construction-price-row": "base:shirt" })),
  "Standard ShirtStandard Length Shirt, Short Sleeve€65.00",
  "the read-only breakdown renders the garment occurrence, selected construction, and authoritative price together",
);
assert.equal(
  textContent(constructionBreakdown).includes("Vertical Collar"),
  false,
  "Included Neck choices remain outside Garment Construction",
);

let pendingConstructionRenderer!: ReturnType<typeof create>;
act(() => {
  pendingConstructionRenderer = create(createNeckStep({
    constructionBreakdown: {
      status: "pending",
      rows: [{
        garmentKey: "base:shirt",
        garmentLabel: "Shirt",
        constructionLabel: null,
        role: "main",
        priceCents: null,
      }],
    },
    constructionSubtotal: null,
  }));
});
const pendingConstructionBreakdown = pendingConstructionRenderer.root.findByProps({
  "data-construction-price-breakdown": true,
});
assert.match(textContent(pendingConstructionBreakdown), /Price pending/);
assert.equal(
  textContent(pendingConstructionBreakdown).includes("€0.00"),
  false,
  "unresolved construction pricing must never be presented as a free row",
);
assert.match(
  textContent(pendingConstructionRenderer.root),
  /Construction pricing needs review before an exact total is available\./,
);

let repeatedConstructionRenderer!: ReturnType<typeof create>;
act(() => {
  repeatedConstructionRenderer = create(createNeckStep({
    constructionBreakdown: {
      status: "complete",
      rows: [
        {
          garmentKey: "base:shirt",
          garmentLabel: "Shirt",
          constructionLabel: "Standard Length Shirt, Short Sleeve",
          role: "main",
          priceCents: 6500,
        },
        {
          garmentKey: "additional:shirt:1",
          garmentLabel: "Shirt",
          constructionLabel: "Standard Length Shirt, Mid-Long Sleeve",
          role: "additional",
          priceCents: 7000,
        },
      ],
    },
    constructionSubtotal: 135,
    orderLevelCustomDetailsPrice: 12,
  }));
});
const repeatedBasePriceText = textContent(repeatedConstructionRenderer.root.findByProps({
  "data-construction-price-row": "base:shirt",
}));
assert.equal(repeatedBasePriceText.startsWith("Standard Shirt"), true);
assert.equal(repeatedBasePriceText.startsWith("Standard Shirt 2"), false);
assert.equal(
  textContent(repeatedConstructionRenderer.root.findByProps({
    "data-construction-price-row": "additional:shirt:1",
  })).startsWith("Standard Shirt 2"),
  true,
);
assert.match(textContent(repeatedConstructionRenderer.root), /Custom Details subtotal€12\.00/);
assert.match(textContent(repeatedConstructionRenderer.root), /Estimated total so far€147\.00/);

const additionalSelection = createCatalogueAdditionalGarmentSelection({
  garmentType: "shirt",
  authoritativePhysicalOccurrences: projectCatalogueStep1PhysicalOccurrences(["shirt"]),
});
assert.equal(additionalSelection.status, "resolved");
if (
  additionalSelection.status !== "resolved" ||
  !additionalSelection.selection.garmentSpec
) {
  throw new Error("Expected an additional Shirt selection.");
}
const additionalAssignment: FabricGarmentAssignment = {
  garmentKey: additionalSelection.selection.garmentSpec.key,
  code: additionalSelection.selection.code,
  garmentType: "shirt",
  fabricUnits: 1,
  garmentSpec: additionalSelection.selection.garmentSpec,
  sourceRole: "additional",
  eligibilityRule: "catalog_all",
  dependencyStatus: "valid",
  mainGarmentKey: additionalSelection.selection.mainGarmentKey,
  mainGarmentType: additionalSelection.selection.mainGarmentType,
};
const additionalConstruction = resolveGarmentConstructionPricing(
  "shirt",
  catalogInspection.activeOptions,
);
assert.equal(additionalConstruction.status, "resolved");
if (additionalConstruction.status !== "resolved") {
  throw new Error("Expected resolved additional shirt construction");
}
const additionalConstructions = reconcileAdditionalGarmentConstructionState({
  existingState: {
    schemaVersion: 1,
    byGarmentKey: {
      [additionalAssignment.garmentKey]: additionalConstruction,
    },
  },
  assignments: [],
  normalizedCustomDetailCatalog: catalogInspection.activeOptions,
});
const liveAdditionalGarments = projectAuthorizedAdditionalGarmentAssignments({
  additionalGarmentConstructions: additionalConstructions.state,
});
const additionalReconciliation = reconcileGarmentScopedCustomDetails({
  garmentTypeSelection: neckLayoutGarmentTypeSelection,
  additionalGarments: [additionalAssignment],
  additionalGarmentConstructions: additionalConstructions.state,
  catalogInspection,
  existingState: createEmptyGarmentScopedCustomDetailsState(),
});
const additionalCatalogue = projectFutureCustomDetailsCatalogue({
  garmentTypeSelection: neckLayoutGarmentTypeSelection,
  reconciliation: additionalReconciliation,
  activeOptions: catalogInspection.activeOptions,
  additionalGarments: [additionalAssignment],
  additionalGarmentConstructions: additionalConstructions.state,
});
const additionalInputs = reconcileGarmentScopedPersonalizedInputs({
  reconciliation: additionalReconciliation,
  catalogInspection,
  existingInputs: createEmptyGarmentScopedCustomDetailInputs(),
});
const additionalCompletion = validateGarmentScopedCustomDetailsCompletion({
  earlierStagesComplete: true,
  reconciliation: additionalReconciliation,
  personalizedInputs: additionalInputs,
});
const additionalPricing = calculateGarmentScopedCustomDetailsPricing({
  reconciliation: additionalReconciliation,
  catalogInspection,
});
let additionalRenderer!: ReturnType<typeof create>;
const additionalStepProps = {
  stage: "personalized_additions" as const,
  reconciliation: additionalReconciliation,
  catalogue: additionalCatalogue,
  personalizedInputs: additionalInputs.state,
  completion: additionalCompletion,
  pricing: additionalPricing,
  orderLevelCustomDetailsPrice: 0,
  constructionBreakdown: { status: "complete" as const, rows: [] },
  constructionSubtotal: 0,
  designSelections: {},
  selectedStyle: null,
  additionalGarments: liveAdditionalGarments,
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
  onRemoveAdditionalGarment: () => undefined,
  fabricAllocationState: {
    fabricAllocations: [],
    activeAllocationId: null,
    pendingFabricGarment: null,
    awaitingFabricForPendingGarment: false,
  },
  onBack: () => undefined,
  onContinue: () => undefined,
};
act(() => {
  additionalRenderer = create(
    createElement(DormantFutureCustomDetailsStep, additionalStepProps),
  );
});
const addSection = additionalRenderer.root.findByProps({
  "data-custom-detail-section": "add-additional-garment",
});
assert.equal(
  additionalRenderer.root.findAllByProps({
    "data-custom-detail-section": "main-garment-details",
  }).length,
  0,
  "Step 5 must not duplicate Step 4 main-garment Custom Details",
);
assert.equal(
  /STANDARD LEG SHORTS|Nikka|Knicker/i.test(textContent(addSection)),
  false,
  "Additional Garment details must not render inactive Nikka sections",
);
assert.equal(
  textContent(addSection).includes("Base garment"),
  false,
  "Step 5 Additional Garment details must not duplicate the base garment",
);
assert.match(textContent(addSection), /Added garment/);
assert.equal(
  addSection.findAllByProps({ "data-custom-detail-group": "shirt_construction" }).length,
  0,
  "the Additional Shirt hides shirt_construction in Step 4/5 once sleeve is picked in the Add popup",
);
assert.equal(
  addSection.findAllByProps({
    "data-shirt-garment-block": additionalAssignment.garmentKey,
  }).length,
  1,
  "an additional Shirt keeps its own garment-owned block and occurrence identity",
);
assert.equal(
  addSection.findAllByProps({
    "data-shirt-garment-block": "base:shirt",
  }).length,
  0,
  "rendering an additional Shirt does not collapse into the base Shirt occurrence",
);
assert.match(
  textContent(addSection.findByProps({
    "data-shirt-garment-block": additionalAssignment.garmentKey,
  })),
  /Pocket for Standard Shirt/,
);
assert.ok(
  addSection.findByProps({ "data-added-garment-heading": "true" }),
  "a newly added garment must expose a stable focus target inside Add Additional Garment",
);

const contextDesignPictures = [
  {
    garmentKey: "base:shirt",
    design: {
      sourceKind: "catalogue" as const,
      name: "Agbada Royale",
      imageUrl: "https://example.test/designs/agbada-royale.jpg",
    },
  },
  {
    garmentKey: additionalAssignment.garmentKey,
    design: { sourceKind: "uploaded" as const, name: "Uploaded design", imageUrl: null },
  },
];
const assertGarmentContextDesign = (
  renderer: ReturnType<typeof create>,
  stageName: string,
  baseContext: ReturnType<ReturnType<typeof create>["root"]["findByProps"]>,
  addedContext: ReturnType<ReturnType<typeof create>["root"]["findByProps"]>,
) => {
  const baseDesign = baseContext.findByProps({
    "data-garment-context-design": "base:shirt",
  });
  assert.equal(baseDesign.type, "img", `${stageName}: catalogue design renders a thumbnail`);
  assert.equal(baseDesign.props.src, "https://example.test/designs/agbada-royale.jpg");
  assert.equal(baseDesign.props.alt, "Selected design for Standard Shirt");
  assert.equal(baseDesign.props.loading, "lazy");
  assert.equal(
    textContent(baseContext.findByProps({ "data-garment-context-design-name": "base:shirt" })),
    "Agbada Royale",
    `${stageName}: Design line names the chosen design`,
  );
  assert.match(textContent(baseContext), /Assigned Fabric.*Design/s);
  const addedDesign = addedContext.findByProps({
    "data-garment-context-design": additionalAssignment.garmentKey,
  });
  assert.equal(addedDesign.type, "div", `${stageName}: missing design photo uses a dashed box`);
  assert.equal(addedDesign.props.role, "img");
  assert.match(String(addedDesign.props.className), /border-dashed/);
  assert.match(textContent(addedDesign), /No design photo/);
  assert.match(String(addedDesign.props["aria-label"]), /^No design photo for /);
  assert.equal(
    textContent(addedContext.findByProps({
      "data-garment-context-design-name": additionalAssignment.garmentKey,
    })),
    "Uploaded design",
  );
  void renderer;
};

let additionalContextRenderer!: ReturnType<typeof create>;
act(() => {
  additionalContextRenderer = create(
    createElement(DormantFutureCustomDetailsStep, {
      ...additionalStepProps,
      stage: "custom_details",
      fabrics: [
        { code: "FAB-BASE", name: "Base Fabric", image: "https://example.test/base.jpg" },
        { code: "FAB-ADDED", name: "Added Fabric", image: "https://example.test/added.jpg" },
      ] as unknown as Parameters<typeof DormantFutureCustomDetailsStep>[0]["fabrics"],
      fabricAllocationState: {
        fabricAllocations: [
          {
            allocationId: "allocation-base-shirt",
            fabricCode: "FAB-BASE",
            garmentAssignments: [{
              garmentKey: "base:shirt",
              code: "BASE_SHIRT",
              garmentType: "shirt",
              fabricUnits: 1,
              garmentSpec: { key: "base:shirt", garmentType: "shirt", fabricUnits: 1 },
              sourceRole: "main",
              dependencyStatus: "valid",
            }],
          },
          {
            allocationId: "allocation-added-shirt",
            fabricCode: "FAB-ADDED",
            garmentAssignments: [{
              ...additionalAssignment,
              dependencyStatus: "valid",
            }],
          },
        ],
        activeAllocationId: null,
        pendingFabricGarment: null,
        awaitingFabricForPendingGarment: false,
      } as Parameters<typeof DormantFutureCustomDetailsStep>[0]["fabricAllocationState"],
      garmentDesignPictures: contextDesignPictures,
      removalTargets: [{
        garmentKey: "base:shirt",
        occurrenceLabel: "Standard Shirt",
        roleLabel: "Base garment",
        canRequestRemoval: true,
      }] as unknown as Parameters<typeof DormantFutureCustomDetailsStep>[0]["removalTargets"],
    }),
  );
});
const baseContext = additionalContextRenderer.root.findByProps({
  "data-step4-garment-context": "base:shirt",
});
const addedContext = additionalContextRenderer.root.findByProps({
  "data-step4-garment-context": additionalAssignment.garmentKey,
});
assert.match(textContent(baseContext), /Base Fabric/);
assert.match(textContent(addedContext), /Added Fabric/);
assertGarmentContextDesign(additionalContextRenderer, "Custom Details", baseContext, addedContext);
assert.equal(
  additionalContextRenderer.root.findAllByProps({ "data-garment-removal-list": "custom_details" }).length,
  0,
  "Step 4 must not mount a direct garment-removal control",
);
assert.equal(
  additionalContextRenderer.root.findAllByProps({ "data-garment-removal-button": "base:shirt" }).length,
  0,
  "Step 4 keeps garment removal owned by the existing correction flow",
);
act(() => additionalContextRenderer.unmount());

let personalizedContextRenderer!: ReturnType<typeof create>;
act(() => {
  personalizedContextRenderer = create(
    createElement(DormantFutureCustomDetailsStep, {
      ...additionalStepProps,
      stage: "personalized_additions",
      fabrics: [
        { code: "FAB-BASE", name: "Base Fabric", image: "https://example.test/base.jpg" },
        { code: "FAB-ADDED", name: "Added Fabric", image: "https://example.test/added.jpg" },
      ] as unknown as Parameters<typeof DormantFutureCustomDetailsStep>[0]["fabrics"],
      fabricAllocationState: {
        fabricAllocations: [
          {
            allocationId: "allocation-base-shirt",
            fabricCode: "FAB-BASE",
            garmentAssignments: [{
              garmentKey: "base:shirt",
              code: "BASE_SHIRT",
              garmentType: "shirt",
              fabricUnits: 1,
              garmentSpec: { key: "base:shirt", garmentType: "shirt", fabricUnits: 1 },
              sourceRole: "main",
              dependencyStatus: "valid",
            }],
          },
          {
            allocationId: "allocation-added-shirt",
            fabricCode: "FAB-ADDED",
            garmentAssignments: [{
              ...additionalAssignment,
              dependencyStatus: "valid",
            }],
          },
        ],
        activeAllocationId: null,
        pendingFabricGarment: null,
        awaitingFabricForPendingGarment: false,
      } as Parameters<typeof DormantFutureCustomDetailsStep>[0]["fabricAllocationState"],
      garmentDesignPictures: contextDesignPictures,
    }),
  );
});
const step5BaseContext = personalizedContextRenderer.root.findByProps({
  "data-step5-garment-context": "base:shirt",
});
const step5AddedContext = personalizedContextRenderer.root.findByProps({
  "data-step5-garment-context": additionalAssignment.garmentKey,
});
assert.match(textContent(step5BaseContext), /Shirt/);
assert.match(textContent(step5BaseContext), /Base Fabric/);
assert.match(textContent(step5AddedContext), /Added Fabric/);
assert.match(textContent(step5AddedContext), /Additional/);
assertGarmentContextDesign(
  personalizedContextRenderer,
  "Personalised Additions",
  step5BaseContext,
  step5AddedContext,
);
assert.equal(
  personalizedContextRenderer.root.findAllByProps({
    "data-change-additional-garment-fabric": additionalAssignment.garmentKey,
  }).length,
  0,
  "Step 5 context remains read-only; Fabric changes stay in Step 2 authority",
);
assert.equal(
  personalizedContextRenderer.root.findAllByProps({
    "data-garment-removal-list": "personalized_additions",
  }).length,
  0,
  "Step 5 uses compact garment context cards instead of the redundant garments-in-order list",
);
assert.equal(
  personalizedContextRenderer.root.findAllByProps({
    "data-garment-removal-button": "base:shirt",
  }).length,
  0,
  "base garment context is read-only and has no removal control in Step 5",
);
assert.equal(
  personalizedContextRenderer.root.findAllByProps({
    "data-step4-garment-context": "base:shirt",
  }).length,
  0,
  "Step 4 context hooks remain scoped to Step 4",
);
act(() => personalizedContextRenderer.unmount());
for (const contextStage of ["custom_details", "personalized_additions"] as const) {
  let noDesignRenderer!: ReturnType<typeof create>;
  act(() => {
    noDesignRenderer = create(
      createElement(DormantFutureCustomDetailsStep, {
        ...additionalStepProps,
        stage: contextStage,
      }),
    );
  });
  const missingDesign = noDesignRenderer.root.findByProps({
    "data-garment-context-design": "base:shirt",
  });
  assert.equal(missingDesign.type, "div", `${contextStage}: no design shows the dashed box`);
  assert.match(textContent(missingDesign), /No design photo/);
  assert.equal(
    textContent(noDesignRenderer.root.findByProps({
      "data-garment-context-design-name": "base:shirt",
    })),
    "Not assigned",
    `${contextStage}: Design line falls back to Not assigned like Fabric`,
  );
  act(() => noDesignRenderer.unmount());
}
assert.equal(
  addSection.props["data-additional-garment-management"],
  "true",
  "the Additional Garment management section exposes the section-level focus target",
);
assert.equal(
  addSection
    .findByProps({ "data-additional-garment-management-heading": "true" })
    .props.tabIndex,
  -1,
  "the section-level Additional Garment focus target is programmatically focusable",
);
assert.ok(
  addSection.findByProps({
    "data-additional-garment-details": additionalAssignment.garmentKey,
  }),
);
assert.equal(
  addSection.findAllByProps({
    "data-change-additional-garment-fabric": additionalAssignment.garmentKey,
  }).length,
  0,
  "Step 5 keeps Fabric reassignment in Step 2 rather than exposing a repair control",
);

const originalWindow = globalThis.window;
Object.assign(globalThis, {
  window: {
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    requestAnimationFrame: (callback: (timestamp: number) => void) => {
      callback(0);
      return 0;
    },
    cancelAnimationFrame: () => undefined,
  },
});
const navigationEvents: string[] = [];
const exactRepairControl = {
  focus: () => navigationEvents.push("exact-focus"),
  scrollIntoView: () => navigationEvents.push("exact-scroll"),
};
const exactGarmentTarget = {
  dataset: { parentGarmentKey: additionalAssignment.garmentKey },
  querySelector: (selector: string) =>
    selector === "[data-added-garment-heading]"
      ? exactRepairControl
      : null,
  setAttribute: () => undefined,
  removeAttribute: () => undefined,
};
const sectionFocusTarget = {
  focus: () => navigationEvents.push("section-focus"),
  scrollIntoView: () => navigationEvents.push("section-scroll"),
};
const additionalManagementTarget = {
  querySelector: (selector: string) =>
    selector === "[data-additional-garment-management-heading]"
      ? sectionFocusTarget
      : null,
  setAttribute: () => undefined,
  removeAttribute: () => undefined,
};
const contentNodeMock = {
  querySelectorAll: (selector: string) =>
    selector === "[data-parent-garment-key]" ? [exactGarmentTarget] : [],
  querySelector: (selector: string) =>
    selector === "[data-additional-garment-management]"
      ? additionalManagementTarget
      : null,
};
const handledNavigationRequests: number[] = [];
let navigationRenderer!: ReturnType<typeof create>;
const createNavigationRequestStep = (
  requestId: number,
  focusGarmentKey: string | null,
) =>
  createElement(DormantFutureCustomDetailsStep, {
    ...additionalStepProps,
    focusAdditionalGarmentKey: focusGarmentKey,
    additionalGarmentNavigationRequestId: requestId,
    onAdditionalGarmentNavigationHandled: (handledRequestId) => {
      handledNavigationRequests.push(handledRequestId);
    },
  });
try {
  act(() => {
    navigationRenderer = create(
      createNavigationRequestStep(1, additionalAssignment.garmentKey),
      {
        createNodeMock: (element) => {
          const props = element.props as { className?: unknown };
          return element.type === "div" &&
            props.className === "min-w-0 space-y-4"
            ? contentNodeMock
            : null;
        },
      },
    );
  });
  act(() => {
    navigationRenderer.update(
      createNavigationRequestStep(2, additionalAssignment.garmentKey),
    );
  });
  act(() => {
    navigationRenderer.update(createNavigationRequestStep(3, null));
  });
  assert.deepEqual(
    handledNavigationRequests,
    [1, 2, 3],
    "each Order Summary request is consumed independently, including repeated Step 5 clicks",
  );
  assert.deepEqual(
    navigationEvents,
    [
      "exact-scroll",
      "exact-focus",
      "exact-scroll",
      "exact-focus",
      "section-scroll",
      "section-focus",
    ],
    "Step 5 navigation focuses the exact Additional occurrence, then its management section",
  );

  // Exercise the persistent Summary callback and its Step 5 consumer in one
  // production-component tree. This catches a request that is emitted by the
  // Summary but never reaches the rendered exact Additional occurrence.
  const persistentSummaryView: LiveOrderSummaryView = {
    sections: [
      {
        id: "construction",
        title: "Garment Construction",
        editStage: "garment_type",
        lines: [],
        subsections: [
          {
            id: "additional_garments",
            title: "Additional Garments",
            editStage: "personalized_additions",
            focusGarmentKey: additionalAssignment.garmentKey,
            lines: [
              {
                id: `construction-${additionalAssignment.garmentKey}`,
                label: "Shirt 2",
                detail: "Standard Shirt",
                supportingDetail: "Fabric: Needs fabric",
                amountLabel: null,
              },
            ],
          },
        ],
      },
    ],
    totalStatus: "hidden",
    totalLabel: "",
    totalValueLabel: "",
    totalAmountCents: null,
    quoteRequired: false,
  };
  const persistentSummaryNavigationEvents: string[] = [];
  const persistentSummaryFabricRequests: string[] = [];
  const PersistentSummaryStep5Harness = () => {
    const nextRequestIdRef = useRef(0);
    const [focusGarmentKey, setFocusGarmentKey] = useState<string | null>(null);
    const [requestId, setRequestId] = useState<number | null>(null);
    return createElement(
      "div",
      null,
      createElement(DesignStudioOrderSummary, {
        view: persistentSummaryView,
        unlockedStages: new Set<DesignStudioStageId>(["personalized_additions"]),
        currentStageId: "personalized_additions",
        onEditStage: (stage, options) => {
          assert.equal(stage, "personalized_additions");
          setFocusGarmentKey(options?.focusAdditionalGarmentKey || null);
          nextRequestIdRef.current += 1;
          setRequestId(nextRequestIdRef.current);
        },
      }),
      createElement(DormantFutureCustomDetailsStep, {
        ...additionalStepProps,
        focusAdditionalGarmentKey: focusGarmentKey,
        additionalGarmentNavigationRequestId: requestId,
        onAdditionalGarmentNavigationHandled: (handledRequestId) => {
          persistentSummaryNavigationEvents.push(String(handledRequestId));
          setRequestId((current) =>
            current === handledRequestId ? null : current,
          );
        },
        onChangeAdditionalGarmentFabric: (garmentKey: string) => {
          persistentSummaryFabricRequests.push(garmentKey);
        },
      }),
    );
  };
  let persistentSummaryRenderer!: ReturnType<typeof create>;
  act(() => {
    persistentSummaryRenderer = create(
      createElement(PersistentSummaryStep5Harness),
      {
        createNodeMock: (element) => {
          const props = element.props as { className?: unknown };
          return element.type === "div" &&
            props.className === "min-w-0 space-y-4"
            ? contentNodeMock
            : null;
        },
      },
    );
  });
  const persistentEdit = () =>
    persistentSummaryRenderer.root.findByProps({
      "data-testid": "live-order-summary-edit-additional_garments",
    });
  act(() => {
    persistentEdit().props.onClick();
  });
  act(() => {
    persistentEdit().props.onClick();
  });
  assert.deepEqual(
    persistentSummaryNavigationEvents,
    ["1", "2"],
    "repeated persistent Summary edits reach the rendered exact Additional target independently",
  );
  assert.deepEqual(
    navigationEvents.slice(-4),
    ["exact-scroll", "exact-focus", "exact-scroll", "exact-focus"],
    "persistent Summary edits visibly focus and scroll the exact Step 5 occurrence",
  );
  assert.equal(
    persistentSummaryFabricRequests.length,
    0,
    "Step 5 does not expose a Fabric-change action",
  );
  act(() => persistentSummaryRenderer.unmount());
} finally {
  act(() => navigationRenderer.unmount());
  Object.assign(globalThis, { window: originalWindow });
}

const componentSource = readFileSync(
  "src/components/DormantFutureCustomDetailsStep.tsx",
  "utf8",
);
const stepperSource = readFileSync(
  "src/components/DesignStudioJourneyStepper.tsx",
  "utf8",
);
const styleSource = readFileSync(
  "src/components/DormantFutureDesignStyleStep.tsx",
  "utf8",
);
const studioSource = readFileSync("src/components/DesignStudioView.tsx", "utf8");
const appSource = readFileSync("src/App.tsx", "utf8");

assert.match(componentSource, /stage = "custom_details"/);
assert.match(componentSource, /Personalized Additions/);
assert.match(
  componentSource,
  /Garment length and base sleeve tier were chosen in Garment Type and are already included in your price/,
);
assert.match(componentSource, /Price requires evaluation\./);
assert.match(componentSource, /Confirmed after tailoring review/);
assert.match(componentSource, /Describe your personalized requirement/);
assert.match(componentSource, /type=\{group\.allowMultiple \? "checkbox" : "radio"\}/);
assert.match(componentSource, /<DesignStudioStepLayout>[\s\S]*<DesignStudioStepSidebar>[\s\S]*<DesignStudioStepFooter>/);
assert.match(componentSource, /lg:sticky lg:top-24/);
assert.doesNotMatch(componentSource, /Not currently included/);
assert.match(componentSource, /Included in your selected design/);
assert.match(componentSource, /data-custom-detail-section="main-garment-details"/);
assert.match(componentSource, /data-additional-garment-details/);
assert.match(componentSource, /additionalGarmentNavigationRequestId/);
assert.match(componentSource, /lastHandledAdditionalGarmentNavigationRequestIdRef/);
assert.match(componentSource, /data-additional-garment-management/);
assert.match(componentSource, /scrollIntoView\(\{ behavior: "smooth", block: "center" \}\)/);
assert.match(componentSource, /partitionCatalogueGroupsByRole/);
assert.match(componentSource, /Added garment/);
assert.match(componentSource, /Add Additional Garment/);
assert.match(componentSource, /additionalGarmentConstructionOptions/);
assert.match(componentSource, /onConstructionSelect/);
assert.match(componentSource, /onClearSelection/);
assert.match(componentSource, /data-step4-garment-context/);
assert.match(componentSource, /getAssignedFabricForGarment\(context\.garmentKey\)/);
assert.doesNotMatch(componentSource, /Garments in this order/);
assert.doesNotMatch(componentSource, /data-garment-removal-list/);
assert.match(stepperSource, /canEnterCustomDetails/);
assert.match(styleSource, /onContinue/);
assert.match(studioSource, /handleOpenDormantCustomDetailsStage/);
assert.match(studioSource, /reconcileGarmentScopedCustomDetails/);
assert.match(studioSource, /reconcileGarmentScopedPersonalizedInputs/);
assert.match(studioSource, /setGarmentScopedCustomDetailSelection/);
assert.match(studioSource, /futureAdditionalGarmentConstructionOptions/);
assert.equal(appSource.includes("future_nine_stage"), false);

const NECK_NONE_LABEL = "None (As-is-in-Design photo)";
const NECK_NONE_DETAIL = "No change. Neck stays as shown in the design photo.";
const NECK_NONE_HELPER = "Select an option, or keep None to match the design photo.";
const PLAIN_NONE_DETAIL = "No selection for this category";
const PLAIN_NONE_HELPER = "Select an option or keep None for this category.";

const renderNoneWordingStep = (
  selectedGarmentTypes: string[],
  selectedDemographic: "male" | "female",
  garmentLabels?: Readonly<Record<string, string>>,
) => {
  const garmentTypeSelection = reconcileGarmentTypeStepSelection({
    selectedGarmentTypes,
    selectedDemographic,
    normalizedCustomDetailCatalog: catalogInspection.activeOptions,
  }).selection;
  const reconciliation = reconcileGarmentScopedCustomDetails({
    garmentTypeSelection,
    catalogInspection,
    existingState: createEmptyGarmentScopedCustomDetailsState(),
  });
  const inputs = reconcileGarmentScopedPersonalizedInputs({
    reconciliation,
    catalogInspection,
    existingInputs: createEmptyGarmentScopedCustomDetailInputs(),
  });
  const catalogue = projectFutureCustomDetailsCatalogue({
    garmentTypeSelection,
    style: null,
    reconciliation,
    activeOptions: catalogInspection.activeOptions,
    additionalGarments: [],
    showAdditionalClothesCosts: true,
  });
  const completion = validateGarmentScopedCustomDetailsCompletion({
    earlierStagesComplete: true,
    reconciliation,
    personalizedInputs: inputs,
  });
  const pricing = calculateGarmentScopedCustomDetailsPricing({
    reconciliation,
    catalogInspection,
  });
  let renderer!: ReturnType<typeof create>;
  act(() => {
    renderer = create(
      createElement(DormantFutureCustomDetailsStep, {
        reconciliation,
        catalogue,
        personalizedInputs: inputs.state,
        completion,
        pricing,
        orderLevelCustomDetailsPrice: 0,
        constructionBreakdown: { status: "complete", rows: [] },
        constructionSubtotal: 0,
        designSelections: {},
        selectedStyle: null,
        additionalGarments: [],
        additionalGarmentConstructionOptions: [],
        garmentLabels,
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
  return renderer;
};

const assertNeckNoneWording = (
  renderer: ReturnType<typeof create>,
  pocketGroup: "shirt_pockets" | "dress_pockets",
  garmentKey: string,
) => {
  for (const selectionGroup of ["neck_design", "neck_additional"] as const) {
    const fieldset = renderer.root.findByProps({
      "data-custom-detail-group": selectionGroup,
    });
    const noneLabel = fieldset
      .findAllByType("label")
      .find((label) => textContent(label).includes(NECK_NONE_LABEL));
    assert.ok(noneLabel, `${selectionGroup} must render the design-photo None tile`);
    assert.equal(
      textContent(optionTitleSpan(noneLabel) || null).trim(),
      NECK_NONE_LABEL,
    );
    assert.ok(textContent(noneLabel).includes(NECK_NONE_DETAIL));
    assert.ok(textContent(fieldset).includes(NECK_NONE_HELPER));
    assert.equal(textContent(fieldset).includes(PLAIN_NONE_DETAIL), false);
    assert.equal(textContent(fieldset).includes(PLAIN_NONE_HELPER), false);
    if (selectionGroup === "neck_additional") {
      for (const label of fieldset.findAllByType("label")) {
        assert.equal(
          label.findAllByType("img").length,
          0,
          "Neck Design - Additional stays text-only",
        );
      }
    }
  }
  assertNeckDesignPhotos(
    renderer.root.findByProps({ "data-custom-detail-group": "neck_design" }),
    garmentKey,
  );
  const pockets = renderer.root.findByProps({
    "data-custom-detail-group": pocketGroup,
  });
  const pocketNone = pockets
    .findAllByType("label")
    .find((label) => textContent(optionTitleSpan(label) || null).trim() === "None");
  assert.ok(pocketNone, `${pocketGroup} must keep the plain None tile`);
  assert.ok(textContent(pocketNone).includes(PLAIN_NONE_DETAIL));
  assert.ok(textContent(pockets).includes(PLAIN_NONE_HELPER));
  assert.equal(textContent(pockets).includes(NECK_NONE_LABEL), false);
  assert.equal(textContent(pockets).includes(NECK_NONE_DETAIL), false);
  assert.equal(textContent(pockets).includes(NECK_NONE_HELPER), false);
  for (const label of pockets.findAllByType("label")) {
    assert.equal(label.findAllByType("img").length, 0, `${pocketGroup} stays text-only`);
  }
};

const shirtNoneWording = renderNoneWordingStep(["shirt"], "male");
assertNeckNoneWording(shirtNoneWording, "shirt_pockets", "base:shirt");
const dressNoneWording = renderNoneWordingStep(["dress"], "female");
assertNeckNoneWording(dressNoneWording, "dress_pockets", "base:dress");
act(() => {
  shirtNoneWording.unmount();
  dressNoneWording.unmount();
});

const assertLapelThumbnails = (
  renderer: ReturnType<typeof create>,
  garmentLabel: string,
  garmentType: "crop_blazer" | "suit_jacket" = "suit_jacket",
) => {
  const lapelFieldset = renderer.root.findByProps({
    "data-custom-detail-group": "suit_jacket_lapel",
  });
  const lapelFilePrefix =
    garmentType === "crop_blazer" ? "crop-blazer-lapel" : "lapel";
  const expectedLapels = [
    {
      optionId: "suit_jacket_lapel_notch",
      src: `/images/lapels/${lapelFilePrefix}-notch.webp`,
      alt: "Notch lapel",
    },
    {
      optionId: "suit_jacket_lapel_peak",
      src: `/images/lapels/${lapelFilePrefix}-peak.webp`,
      alt: "Peak lapel",
    },
    {
      optionId: "suit_jacket_lapel_shawl",
      src: `/images/lapels/${lapelFilePrefix}-shawl.webp`,
      alt: "Shawl lapel",
    },
  ] as const;

  for (const expected of expectedLapels) {
    const label = lapelFieldset.findAllByType("label").find((node) =>
      node.findAllByType("input").some((input) =>
        String(input.props.id || "").endsWith(`-suit_jacket_lapel-${expected.optionId}`),
      ),
    );
    assert.ok(label, `${garmentLabel}: ${expected.optionId} option card must render`);
    const imgs = label.findAllByType("img");
    assert.equal(imgs.length, 1, `${garmentLabel}: ${expected.optionId} must render 1 thumbnail`);
    assert.equal(imgs[0].props.src, expected.src);
    assert.equal(imgs[0].props.alt, expected.alt);
    assert.match(String(imgs[0].props.className), /\bh-14\b/);
    assert.match(String(imgs[0].props.className), /\bw-14\b/);
    assert.match(String(imgs[0].props.className), /\bobject-cover\b/);

    const diskPath = `public${expected.src}`;
    const bytes = readFileSync(diskPath);
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF", diskPath);
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP", diskPath);
  }

  const noneLabel = lapelFieldset
    .findAllByType("label")
    .find((label) => textContent(optionTitleSpan(label) || null).trim() === "None");
  assert.ok(noneLabel, `${garmentLabel}: suit_jacket_lapel must render None option`);
  assert.equal(
    noneLabel.findAllByType("img").length,
    0,
    `${garmentLabel}: None option must not render a lapel thumbnail`,
  );

  for (const textOnlyGroup of ["suit_jacket_pockets", "suit_jacket_lining"] as const) {
    const groupFieldset = renderer.root.findByProps({
      "data-custom-detail-group": textOnlyGroup,
    });
    for (const label of groupFieldset.findAllByType("label")) {
      assert.equal(
        label.findAllByType("img").length,
        0,
        `${garmentLabel}: ${textOnlyGroup} must stay text-only without lapel thumbnails`,
      );
    }
  }
};

const cropBlazerLapelRenderer = renderNoneWordingStep(["crop_blazer"], "female");
assertLapelThumbnails(cropBlazerLapelRenderer, "crop_blazer", "crop_blazer");
const cropBlazerBlock = cropBlazerLapelRenderer.root.findByProps({
  "data-crop-blazer-garment-block": "base:crop_blazer",
});
assert.equal(
  cropBlazerLapelRenderer.root.findAllByProps({
    "data-custom-detail-group": "crop_blazer_construction",
  }).length,
  0,
  "crop_blazer: single locked Main Garment box must be hidden inside garment-owned block",
);
const cropBlazerLegends = cropBlazerBlock
  .findAllByType("legend")
  .map((legend) => textContent(legend));
assert.ok(
  cropBlazerLegends.some((t) => t.includes("Crop Blazer Lapel")),
  "crop_blazer must show Crop Blazer Lapel heading",
);
assert.ok(
  cropBlazerLegends.some((t) => t.includes("Crop Blazer Pockets")),
  "crop_blazer must show Crop Blazer Pockets heading",
);
assert.ok(
  cropBlazerLegends.some((t) => t.includes("Crop Blazer Lining")),
  "crop_blazer must show Crop Blazer Lining heading",
);
assert.equal(
  cropBlazerLegends.some((t) => t.includes("Suit Jacket")),
  false,
  "crop_blazer must never show Suit Jacket as a group heading",
);
assert.equal(
  cropBlazerBlock.findAllByType("section").length,
  3,
  "crop_blazer must render 3 distinct bordered sub-cards (Lapel, Pockets, Lining)",
);
assert.ok(
  cropBlazerBlock
    .findAllByType("section")
    .every(
      (section) =>
        String(section.props.className).includes("bg-heritage-cream/20") &&
        String(section.props.className).includes("border-heritage-gold/20"),
    ),
  "crop_blazer sub-cards must match the SHIRTS surface classes",
);
assert.equal(
  textContent(cropBlazerBlock).toLowerCase().includes("suit jacket"),
  false,
  "crop_blazer descriptions must not say 'suit jacket'",
);
assert.ok(
  textContent(cropBlazerBlock).toLowerCase().includes("for the crop blazer"),
  "crop_blazer descriptions must read naturally for the crop blazer",
);
const notchLapelBeforeError = cropBlazerLapelRenderer.root
  .findByProps({ "data-custom-detail-group": "suit_jacket_lapel" })
  .findAllByType("label")
  .find((label) =>
    label.findAllByType("input").some((input) =>
      String(input.props.id || "").endsWith("-suit_jacket_lapel-suit_jacket_lapel_notch"),
    ),
  );
assert.ok(notchLapelBeforeError);
const notchLabelChildren = notchLapelBeforeError.children.filter(
  (child) => typeof child !== "string",
);
assert.equal(
  notchLabelChildren[0]?.type,
  "input",
  "Lapel option card must start with radio input",
);
assert.equal(
  notchLabelChildren[1]?.type,
  "span",
  "Lapel option card text must precede right-side thumbnail",
);
assert.equal(
  notchLabelChildren[2]?.findByType("img").props.src,
  "/images/lapels/crop-blazer-lapel-notch.webp",
  "Lapel thumbnail must sit on the right side of the option card",
);
act(() => {
  notchLapelBeforeError.findByType("img").props.onError();
});
const notchLapelAfterError = cropBlazerLapelRenderer.root
  .findByProps({ "data-custom-detail-group": "suit_jacket_lapel" })
  .findAllByType("label")
  .find((label) =>
    label.findAllByType("input").some((input) =>
      String(input.props.id || "").endsWith("-suit_jacket_lapel-suit_jacket_lapel_notch"),
    ),
  );
assert.ok(notchLapelAfterError);
assert.equal(notchLapelAfterError.findAllByType("img").length, 0);
assert.ok(
  notchLapelAfterError.findByProps({
    "data-lapel-image-fallback": "suit_jacket_lapel_notch",
  }),
  "Failed lapel thumbnail should render fallback placeholder",
);

const assertSuitJacketCardLayout = (
  demographic: "male" | "female",
  expectedMainTitle: "SUIT JACKET — MALE" | "SUIT JACKET — FEMALE",
  garmentLabel: "Suit Jacket — Male" | "Suit Jacket — Female",
) => {
  const renderer = renderNoneWordingStep(["suit_jacket"], demographic, {
    "base:suit_jacket": garmentLabel,
  });
  assertLapelThumbnails(renderer, garmentLabel, "suit_jacket");
  const mainHeadings = renderer.root
    .findAllByType("h3")
    .map((h) => textContent(h).trim());
  assert.ok(
    mainHeadings.includes(expectedMainTitle),
    `${garmentLabel}: main card title must keep '${expectedMainTitle}'`,
  );
  const block = renderer.root.findByProps({
    "data-suit-jacket-garment-block": "base:suit_jacket",
  });
  assert.equal(
    renderer.root.findAllByProps({
      "data-custom-detail-group": "suit_jacket_construction",
    }).length,
    0,
    `${garmentLabel}: single locked construction box must be hidden`,
  );
  assert.equal(
    block.findAllByType("h4").length,
    0,
    `${garmentLabel}: must not repeat '${garmentLabel}' as a sub-heading inside the card`,
  );
  assert.equal(
    block.findAllByType("section").length,
    4,
    `${garmentLabel}: must render 4 distinct bordered sub-cards (Lapel, Back Vents, Pockets, Lining)`,
  );
  assert.ok(
    block
      .findAllByType("section")
      .every(
        (section) =>
          String(section.props.className).includes("bg-heritage-cream/20") &&
          String(section.props.className).includes("border-heritage-gold/20"),
      ),
    `${garmentLabel}: sub-cards must use the same bg-heritage-cream/20 + border-heritage-gold/20 surface as SHIRTS`,
  );
  const legends = block.findAllByType("legend").map((legend) => textContent(legend));
  for (const expectedHeading of [
    "Suit Jacket Lapel",
    "Suit Jacket Back Vents",
    "Suit Jacket Pockets",
    "Suit Jacket Lining",
  ]) {
    assert.ok(
      legends.some((t) => t.includes(expectedHeading)),
      `${garmentLabel} must show '${expectedHeading}' heading`,
    );
  }
  assert.equal(
    legends.some((t) => /\b(male|female)\b/i.test(t)),
    false,
    `${garmentLabel}: sub-group titles must not repeat Male/Female`,
  );
  assert.ok(
    textContent(block).toLowerCase().includes("for the suit jacket"),
    `${garmentLabel}: descriptions must retain 'for the suit jacket'`,
  );
  return renderer;
};

const maleSuitJacketRenderer = assertSuitJacketCardLayout(
  "male",
  "SUIT JACKET — MALE",
  "Suit Jacket — Male",
);
const femaleSuitJacketRenderer = assertSuitJacketCardLayout(
  "female",
  "SUIT JACKET — FEMALE",
  "Suit Jacket — Female",
);

act(() => {
  cropBlazerLapelRenderer.unmount();
  maleSuitJacketRenderer.unmount();
  femaleSuitJacketRenderer.unmount();
});

console.log("PASS: future Custom Details stage navigation and scoped state contract");
