import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  EXPECTED_MEASUREMENT_SOURCE_MARKER_COUNTS,
  MEASUREMENT_BLUEPRINT_VERSION,
  MEASUREMENT_DEFINITIONS,
  MEASUREMENT_FORMULA_VERSION,
  MEASUREMENT_PROFILES,
  MEASUREMENT_ROUTE_MARKER_STYLE,
} from "./src/config/MeasurementBlueprintConfig";
import type {
  AdditionalGarmentConstructionStateV1,
  FutureMeasurementStateV1,
  GarmentTypeStepSelection,
  MeasurementRiskRoute,
} from "./src/types";
import {
  centimetresToInches,
  createEmptyFutureMeasurementState,
  getActiveFutureMeasurementEntered,
  getMeasurementPhysicalGarments,
  inchesToCentimetres,
  isFutureMeasurementEnteredBagEmpty,
  isFutureMeasurementSelectedPathInputComplete,
  isFutureMeasurementStageComplete,
  isOrderAiTryOnFinishedForSummary,
  isTryOnUnlockedByMeasurements,
  isSelectedMeasurementRiskRoute,
  MEASUREMENT_RISK_ROUTE_LABELS,
  MEASUREMENT_RISK_ROUTE_STAFF_LABELS,
  MEASUREMENT_RISK_SELECTION_NOTICE,
  migrateLegacyManualMeasurements,
  normalizeFutureMeasurementState,
  planMeasurementRequirements,
  projectActiveFutureMeasurementState,
  projectMeasurementRequirementsForPresentation,
  reconcileFutureMeasurementState,
  resolveMeasurementProfile,
  setFutureMeasurementInput,
  setFutureMeasurementRoute,
  countRemainingCustomerRequiredMeasurementUnits,
  countRequiredMeasurementUnits,
  getEnteredMeasurementValue,
} from "./src/utils/measurementBlueprint";
import { createDormantDesignStudioJourneyState } from "./src/utils/designStudioJourneyMode";
import { reconcileGuestDesignDraftGarmentTypeSelection } from "./src/utils/garmentTypeStepState";
import { SEED_CUSTOM_DETAIL_CATALOG } from "./src/config/GarmentDetailsConfig";
import { createStyleBaseGarmentSpec } from "./src/config/StyleFabricCapacityConfig";
import { inspectCustomDetailCatalog } from "./src/utils/catalogHelpers";

const construction = (
  garmentType: keyof GarmentTypeStepSelection["constructionByGarment"],
  optionId: string,
  selectionGroup: any,
) => ({
  status: "resolved" as const,
  garmentType,
  components: [{
    componentKey: `${garmentType}:${selectionGroup}:${optionId}`,
    optionId,
    selectionGroup,
    priceCents: 1,
    price: 0.01,
  }],
  totalPriceCents: 1,
  totalPrice: 0.01,
});

const selection: GarmentTypeStepSelection = {
  garmentTypes: ["shirt", "trouser", "skirt"],
  demographic: "female",
  constructionByGarment: {
    shirt: construction("shirt", "shirt_std_short", "shirt_construction"),
    trouser: construction("trouser", "trouser_rope", "trouser_fastening"),
    skirt: construction("skirt", "skirt_long", "skirt_length"),
  },
};

assert.equal(MEASUREMENT_PROFILES.length, 13);
assert.deepEqual(MEASUREMENT_PROFILES.map(({ id }) => id), [
  "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M",
]);
assert.equal(MEASUREMENT_PROFILES.some(({ id }) => ["N", "O"].includes(id)), false);
assert.equal(
  MEASUREMENT_PROFILES.flatMap(({ fields }) => fields).some(({ sourceRow }) => sourceRow >= 267),
  false,
);
assert.equal(JSON.stringify(MEASUREMENT_PROFILES).includes("#REF!"), false);
assert.equal(MEASUREMENT_DEFINITIONS.length, 38);
assert.equal(
  MEASUREMENT_DEFINITIONS.find(({ id }) => id === "total_height")
    ?.futureCalculationBasis,
  "height",
);
assert.deepEqual(MEASUREMENT_ROUTE_MARKER_STYLE, {
  conditionalFormattingRange: "G13:H405",
  rule: "containsText:Yes, Provide",
  fillArgb: "FF66FFCC",
  mediumRiskColumn: "G",
  highRiskColumn: "H",
});

for (const profile of MEASUREMENT_PROFILES) {
  for (const route of ["low_risk", "medium_risk", "high_risk"] as const) {
    assert.equal(
      profile.fields.filter(({ directRoutes }) => directRoutes.includes(route)).length,
      EXPECTED_MEASUREMENT_SOURCE_MARKER_COUNTS[profile.id][route],
      `${profile.id} ${route} source-marker count`,
    );
  }
  assert.equal(
    profile.fields.some(
      ({ measurementId, directRoutes }) =>
        measurementId === "total_height" &&
        directRoutes.includes("medium_risk") &&
        directRoutes.includes("high_risk"),
    ),
    true,
    `${profile.id} has the canonical height basis for Mid and High Risk routes`,
  );
}

const markerDigest = createHash("sha256")
  .update(JSON.stringify(MEASUREMENT_PROFILES.map((profile) => [
    profile.id,
    profile.fields.map((field) => [
      field.sourceRow,
      field.measurementId,
      field.directRoutes,
      field.averageFactor,
      field.minFactor,
      field.maxFactor,
      field.stdFactor,
      field.conditionalRule ?? null,
      field.alternativeGroup ?? null,
    ]),
  ])))
  .digest("hex");
assert.equal(markerDigest, "b960b05cbea4681f7703fb5ca2fb17277467330d1b9103d958d31883eee0505b");

assert.equal(
  MEASUREMENT_PROFILES.find(({ id }) => id === "A")?.fields.find(
    ({ measurementId }) => measurementId === "total_height",
  )?.averageFactor,
  1,
);
assert.equal(
  MEASUREMENT_PROFILES.find(({ id }) => id === "G")?.fields.find(
    ({ measurementId }) => measurementId === "dress_length_long",
  )?.factorStatus,
  "present",
);
assert.equal(
  MEASUREMENT_PROFILES.find(({ id }) => id === "I")?.fields.find(
    ({ measurementId }) => measurementId === "waist_to_feet_back_length",
  )?.averageFactor,
  0.561814572654843,
);
assert.equal(
  MEASUREMENT_PROFILES.find(({ id }) => id === "E")?.fields.find(
    ({ measurementId }) => measurementId === "under_bust_circumference",
  )?.conditionalRule,
  "applicability_unresolved",
);
assert.equal(
  MEASUREMENT_PROFILES.find(({ id }) => id === "B")?.fields.filter(
    ({ alternativeGroup }) => alternativeGroup === "B_sleeve_length",
  ).length,
  2,
);

const shirtResolution = resolveMeasurementProfile({
  garment: { garmentKey: "shirt:1", garmentType: "shirt" },
  garmentTypeSelection: selection,
});
assert.equal(shirtResolution.status, "resolved");
assert.equal(shirtResolution.status === "resolved" && shirtResolution.profile.id, "A");
const kaftanMidlongSelection: GarmentTypeStepSelection = {
  garmentTypes: ["kaftan"],
  demographic: "male",
  constructionByGarment: {
    kaftan: construction("kaftan", "shirt_long_midlong", "shirt_construction"),
  },
};
const kaftanShortSelection: GarmentTypeStepSelection = {
  ...kaftanMidlongSelection,
  constructionByGarment: {
    kaftan: construction("kaftan", "shirt_long_short", "shirt_construction"),
  },
};
const assertResolvedProfile = (
  garment: { garmentKey: string; garmentType: "shirt" | "dress" | "kaftan" | "full_length_gown" },
  garmentTypeSelection: GarmentTypeStepSelection,
  expectedProfileId: string,
  additionalGarmentConstructions?: AdditionalGarmentConstructionStateV1,
) => {
  const result = resolveMeasurementProfile({
    garment,
    garmentTypeSelection,
    additionalGarmentConstructions,
  });
  assert.equal(result.status, "resolved");
  assert.equal(
    result.status === "resolved" && result.profile.id,
    expectedProfileId,
  );
};

assertResolvedProfile(
  { garmentKey: "base:kaftan", garmentType: "kaftan" },
  kaftanMidlongSelection,
  "D",
);
assertResolvedProfile(
  { garmentKey: "base:kaftan", garmentType: "kaftan" },
  kaftanShortSelection,
  "C",
);
const hydrateKaftanConstruction = (optionId: string) =>
  reconcileGuestDesignDraftGarmentTypeSelection({
    garmentTypeSelection: JSON.parse(JSON.stringify({
      ...kaftanMidlongSelection,
      constructionByGarment: {
        kaftan: construction("kaftan", optionId, "shirt_construction"),
      },
    })),
  } as any).garmentTypeSelection!;
const assertUnresolvedKaftanConstruction = (optionId: string) => {
  const hydratedSelection = hydrateKaftanConstruction(optionId);
  const resolution = resolveMeasurementProfile({
    garment: { garmentKey: "hydrated:kaftan", garmentType: "kaftan" },
    garmentTypeSelection: hydratedSelection,
  });
  assert.equal(resolution.status, "unresolved");
  const plan = planMeasurementRequirements({
    route: "low_risk",
    garmentTypeSelection: hydratedSelection,
    physicalGarments: [{ garmentKey: "hydrated:kaftan", garmentType: "kaftan" }],
  });
  assert.equal(plan.requirements.length, 0);
  const reconciled = reconcileFutureMeasurementState({
    state: createEmptyFutureMeasurementState("low_risk", "cm"),
    plan,
  });
  assert.equal(reconciled.calculationStatus, "incomplete");
  assert.equal(isTryOnUnlockedByMeasurements(reconciled), false);
  if (optionId === "shirt_std_short") {
    const profileAPlan = planMeasurementRequirements({
      route: "low_risk",
      garmentTypeSelection: {
        garmentTypes: ["shirt"],
        demographic: "male",
        constructionByGarment: {
          shirt: construction("shirt", "shirt_std_short", "shirt_construction"),
        },
      },
      physicalGarments: [{ garmentKey: "hydrated:kaftan", garmentType: "shirt" }],
    });
    let profileACompleteState = createEmptyFutureMeasurementState("low_risk", "cm");
    for (const requirement of profileAPlan.requirements.filter(({ directInput }) => directInput)) {
      profileACompleteState = setFutureMeasurementInput({
        state: profileACompleteState,
        requirement,
        displayValue: 100,
      });
    }
    profileACompleteState = reconcileFutureMeasurementState({
      state: profileACompleteState,
      plan: profileAPlan,
    });
    assert.equal(profileACompleteState.calculationStatus, "complete");
    const blockedWithProfileAValues = reconcileFutureMeasurementState({
      state: profileACompleteState,
      plan,
    });
    assert.equal(blockedWithProfileAValues.calculationStatus, "incomplete");
    assert.equal(isTryOnUnlockedByMeasurements(blockedWithProfileAValues), false);
  }
};
assertUnresolvedKaftanConstruction("shirt_std_short");
assertUnresolvedKaftanConstruction("shirt_std_midlong");
assertUnresolvedKaftanConstruction("shirt_unknown");
assertResolvedProfile(
  { garmentKey: "hydrated:kaftan", garmentType: "kaftan" },
  hydrateKaftanConstruction("shirt_long_midlong"),
  "D",
);
assertResolvedProfile(
  { garmentKey: "base:shirt", garmentType: "shirt" },
  selection,
  "A",
);
assertResolvedProfile(
  { garmentKey: "base:shirt", garmentType: "shirt" },
  {
    ...selection,
    constructionByGarment: {
      ...selection.constructionByGarment,
      shirt: construction("shirt", "shirt_std_midlong", "shirt_construction"),
    },
  },
  "B",
);
const additionalKaftanConstructions: AdditionalGarmentConstructionStateV1 = {
  schemaVersion: 1,
  byGarmentKey: {
    "additional:kaftan:manual": construction(
      "kaftan",
      "shirt_long_short",
      "shirt_construction",
    ),
  },
};
assertResolvedProfile(
  { garmentKey: "additional:kaftan:manual", garmentType: "kaftan" },
  kaftanMidlongSelection,
  "C",
  additionalKaftanConstructions,
);
const fullLengthGownSelection = (optionId: string): GarmentTypeStepSelection => ({
  garmentTypes: ["full_length_gown"],
  demographic: "female",
  constructionByGarment: {
    full_length_gown: construction(
      "full_length_gown",
      optionId,
      "dress_construction",
    ),
  },
});
assertResolvedProfile(
  { garmentKey: "base:full_length_gown", garmentType: "full_length_gown" },
  fullLengthGownSelection("dress_long_short"),
  "G",
);
assertResolvedProfile(
  { garmentKey: "base:full_length_gown", garmentType: "full_length_gown" },
  fullLengthGownSelection("dress_long_midlong"),
  "H",
);
assert.equal(
  resolveMeasurementProfile({
    garment: { garmentKey: "base:full_length_gown", garmentType: "full_length_gown" },
    garmentTypeSelection: {
      garmentTypes: ["full_length_gown"],
      demographic: "female",
      constructionByGarment: {},
    },
  }).status,
  "unresolved",
);
assert.equal(
  resolveMeasurementProfile({
    garment: { garmentKey: "agbada:1", garmentType: "agbada" },
    garmentTypeSelection: selection,
  }).status,
  "unmapped",
);

const maleBumSelection: GarmentTypeStepSelection = {
  garmentTypes: ["bum_shorts"],
  demographic: "male",
  constructionByGarment: {
    bum_shorts: construction("bum_shorts", "bum_rope", "bum_shorts_fastening"),
  },
};
const maleBumProfile = resolveMeasurementProfile({
  garment: { garmentKey: "bum:1", garmentType: "bum_shorts" },
  garmentTypeSelection: maleBumSelection,
});
assert.equal(maleBumProfile.status, "resolved");
if (maleBumProfile.status === "resolved") {
  assert.equal(maleBumProfile.profile.id, "K");
}

const maleDressSelection: GarmentTypeStepSelection = {
  garmentTypes: ["dress"],
  demographic: "male",
  constructionByGarment: {
    dress: construction("dress", "dress_std_short", "dress_construction"),
  },
};
assert.deepEqual(
  resolveMeasurementProfile({
    garment: { garmentKey: "dress:1", garmentType: "dress" },
    garmentTypeSelection: maleDressSelection,
  }),
  {
    status: "unresolved",
    garmentKey: "dress:1",
    garmentType: "dress",
    code: "demographic_ineligible",
  },
);

const maleSkirtSelection: GarmentTypeStepSelection = {
  garmentTypes: ["skirt"],
  demographic: "male",
  constructionByGarment: {
    skirt: construction("skirt", "skirt_std", "skirt_length"),
  },
};
assert.deepEqual(
  resolveMeasurementProfile({
    garment: { garmentKey: "skirt:1", garmentType: "skirt" },
    garmentTypeSelection: maleSkirtSelection,
  }),
  {
    status: "unresolved",
    garmentKey: "skirt:1",
    garmentType: "skirt",
    code: "demographic_ineligible",
  },
);

const physicalGarments = getMeasurementPhysicalGarments({
  garmentTypeSelection: selection,
  physicalOccurrences: [
    { garmentKey: "base:shirt", garmentType: "shirt" },
    { garmentKey: "base:trouser", garmentType: "trouser" },
    { garmentKey: "base:skirt", garmentType: "skirt" },
  ],
});
const lowPlan = planMeasurementRequirements({
  route: "low_risk",
  garmentTypeSelection: selection,
  physicalGarments,
});
assert.equal(
  lowPlan.requirements.filter(({ measurementId }) => measurementId === "total_height").length,
  3,
  "Every garment profile keeps its own Height requirement instance.",
);
assert.equal(
  projectMeasurementRequirementsForPresentation({
    requirements: lowPlan.requirements,
  }).filter(({ measurementId }) => measurementId === "total_height").length,
  1,
  "Compatible shared manual Height instances render as one customer input.",
);
assert.equal(
  projectMeasurementRequirementsForPresentation({
    requirements: lowPlan.requirements,
  })[0]?.measurementId,
  "total_height",
  "Total Height is the first presented measurement on Low Risk.",
);
assert.equal(
  lowPlan.requirements.some((requirement) =>
    requirement.measurementId === "total_height" && requirement.directInput,
  ),
  true,
);
assert.equal(
  lowPlan.requirements.filter(({ measurementId }) =>
    ["shirt_length_standard", "waist_to_ankle_length"].includes(measurementId),
  ).every(({ scope, garmentKey }) => scope === "garment" && Boolean(garmentKey)),
  true,
);
assert.equal(
  lowPlan.diagnostics.some(({ code }) => code === "applicability_unresolved"),
  false,
  "Profile M has no unresolved alternative group.",
);

for (const route of ["medium_risk", "high_risk"] as MeasurementRiskRoute[]) {
  const plan = planMeasurementRequirements({
    route,
    garmentTypeSelection: selection,
    physicalGarments,
  });
  assert.equal(
    plan.diagnostics.some(({ code }) => code === "calculation_configuration_pending"),
    false,
  );
  assert.equal(plan.canCalculate, true);
  assert.equal(
    plan.requirements.some((requirement) => requirement.measurementId === "total_height" && requirement.directInput),
    true,
    "Height remains an explicit calculation basis.",
  );
  assert.equal(
    projectMeasurementRequirementsForPresentation({
      requirements: plan.requirements,
    })[0]?.measurementId,
    "total_height",
    `Total Height is the first presented measurement on ${route}.`,
  );
}

const longDressSelection: GarmentTypeStepSelection = {
  garmentTypes: ["dress"],
  demographic: "female",
  constructionByGarment: {
    dress: construction("dress", "dress_long_short", "dress_construction"),
  },
};
assertResolvedProfile(
  { garmentKey: "base:dress", garmentType: "dress" },
  longDressSelection,
  "G",
);
assertResolvedProfile(
  { garmentKey: "base:dress", garmentType: "dress" },
  {
    ...longDressSelection,
    constructionByGarment: {
      dress: construction("dress", "dress_long_midlong", "dress_construction"),
    },
  },
  "H",
);
const factorlessManualPlan = planMeasurementRequirements({
  route: "medium_risk",
  garmentTypeSelection: longDressSelection,
  physicalGarments: [{ garmentKey: "dress:1", garmentType: "dress" }],
});
assert.deepEqual(
  factorlessManualPlan.requirements.find(
    ({ measurementId }) => measurementId === "dress_length_long",
  ) && {
    directInput: factorlessManualPlan.requirements.find(
      ({ measurementId }) => measurementId === "dress_length_long",
    )?.directInput,
    inputSource: factorlessManualPlan.requirements.find(
      ({ measurementId }) => measurementId === "dress_length_long",
    )?.inputSource,
    section: factorlessManualPlan.requirements.find(
      ({ measurementId }) => measurementId === "dress_length_long",
    )?.section,
  },
  { directInput: false, inputSource: "calculated_average_factor", section: "optional" },
);

let state = createEmptyFutureMeasurementState("low_risk", "inch");
for (const requirement of lowPlan.requirements.filter(({ directInput }) => directInput)) {
  state = setFutureMeasurementInput({ state, requirement, displayValue: 40 });
}
state = reconcileFutureMeasurementState({ state, plan: lowPlan });
assert.equal(state.calculationStatus, "complete");
assert.equal(Object.keys(state.derived.shared).length, 0);
assert.equal(
  Object.values(state.entered.shared).every(({ provenance }) => provenance === "customer_entered"),
  true,
);

const staleState: FutureMeasurementStateV1 = {
  ...state,
  inputFingerprint: "old",
  derived: {
    shared: { total_height: { valueCm: 180, provenance: "system_derived" } },
    byGarmentKey: {},
  },
  invalidInputKeys: [],
};
assert.deepEqual(
  reconcileFutureMeasurementState({ state: staleState, plan: lowPlan }).derived,
  { shared: {}, byGarmentKey: {} },
);

const mediumPlan = planMeasurementRequirements({
  route: "medium_risk",
  garmentTypeSelection: selection,
  physicalGarments,
});
let mediumState = createEmptyFutureMeasurementState("medium_risk", "cm");
for (const requirement of mediumPlan.requirements.filter(({ directInput }) => directInput)) {
  mediumState = setFutureMeasurementInput({ state: mediumState, requirement, displayValue: 100 });
}
mediumState = reconcileFutureMeasurementState({ state: mediumState, plan: mediumPlan });
assert.equal(mediumState.calculationStatus, "complete");
assert.equal(
  Object.values(mediumState.derived.byGarmentKey).some((values) =>
    Object.values(values).some(
      (value) => value.provenance === "calculated_average_factor",
    ),
  ),
  true,
);

const highPlan = planMeasurementRequirements({
  route: "high_risk",
  garmentTypeSelection: selection,
  physicalGarments,
});
let highState = createEmptyFutureMeasurementState("high_risk", "cm");
for (const requirement of highPlan.requirements.filter(({ directInput }) => directInput)) {
  highState = setFutureMeasurementInput({ state: highState, requirement, displayValue: 100 });
}
highState = reconcileFutureMeasurementState({ state: highState, plan: highPlan });
assert.equal(highState.calculationStatus, "complete");

const kaftanMidlongPlan = planMeasurementRequirements({
  route: "low_risk",
  garmentTypeSelection: kaftanMidlongSelection,
  physicalGarments: [{ garmentKey: "base:kaftan", garmentType: "kaftan" }],
});
assert.deepEqual(
  kaftanMidlongPlan.profiles.map((profile) =>
    profile.status === "resolved" ? profile.profile.id : profile.status,
  ),
  ["D"],
);
assert.equal(kaftanMidlongPlan.diagnostics.length, 0);
let completeKaftanState = createEmptyFutureMeasurementState("low_risk", "cm");
for (const requirement of kaftanMidlongPlan.requirements.filter(({ directInput }) => directInput)) {
  completeKaftanState = setFutureMeasurementInput({
    state: completeKaftanState,
    requirement,
    displayValue: 100,
  });
}
completeKaftanState = reconcileFutureMeasurementState({
  state: completeKaftanState,
  plan: kaftanMidlongPlan,
});
assert.equal(
  completeKaftanState.calculationStatus,
  "complete",
  "A fully entered Profile D Kaftan must clear measurement setup pending.",
);
assert.equal(isTryOnUnlockedByMeasurements(completeKaftanState), true);
for (const route of ["medium_risk", "high_risk"] as const) {
  const kaftanPlan = planMeasurementRequirements({
    route,
    garmentTypeSelection: kaftanMidlongSelection,
    physicalGarments: [{ garmentKey: "base:kaftan", garmentType: "kaftan" }],
  });
  assert.equal(
    kaftanPlan.profiles[0]?.status === "resolved" && kaftanPlan.profiles[0].profile.id,
    "D",
  );
  let kaftanState = createEmptyFutureMeasurementState(route, "cm");
  for (const requirement of kaftanPlan.requirements.filter(({ directInput }) => directInput)) {
    kaftanState = setFutureMeasurementInput({ state: kaftanState, requirement, displayValue: 100 });
  }
  kaftanState = reconcileFutureMeasurementState({ state: kaftanState, plan: kaftanPlan });
  assert.equal(kaftanState.calculationStatus, "complete", `Profile D ${route} completes normally.`);
  assert.equal(isTryOnUnlockedByMeasurements(kaftanState), true);
}
const incompleteKaftanState = reconcileFutureMeasurementState({
  state: createEmptyFutureMeasurementState("low_risk", "cm"),
  plan: kaftanMidlongPlan,
});
assert.equal(incompleteKaftanState.calculationStatus, "incomplete");
assert.equal(isTryOnUnlockedByMeasurements(incompleteKaftanState), false);

const invalidState = setFutureMeasurementInput({
  state: createEmptyFutureMeasurementState("medium_risk"),
  requirement: factorlessManualPlan.requirements.find(
    ({ inputSource }) => inputSource === "optional_manual",
  )!,
  displayValue: 0,
});
assert.equal(
  reconcileFutureMeasurementState({ state: invalidState, plan: factorlessManualPlan }).calculationStatus,
  "invalid",
);

const inches = 70.25;
assert.ok(Math.abs(centimetresToInches(inchesToCentimetres(inches)) - inches) < 1e-10);
const roundTripped = normalizeFutureMeasurementState(JSON.parse(JSON.stringify(state)));
assert.deepEqual(roundTripped?.entered, state.entered);
assert.equal(normalizeFutureMeasurementState({ schemaVersion: 1, route: "unknown" }), null);
const legacyMeasurements = {
  neck: 15,
  shoulder: 18,
  chest: 40,
  waist: 34,
  hip: 40,
  sleeve: 24,
  trouserLength: 42,
  height: 178,
  weight: 80,
  age: 35,
  bodyBuild: "Average" as const,
  fitPreference: "Standard" as const,
  isAiEstimated: false,
  unit: "inch" as const,
};
assert.equal(
  migrateLegacyManualMeasurements(legacyMeasurements, "ai"),
  null,
  "Legacy AI measurements must never complete future Step 6.",
);
const migratedLegacyManual = migrateLegacyManualMeasurements(
  legacyMeasurements,
  "manual",
);
assert.equal(migratedLegacyManual?.entered.shared.total_height?.valueCm, 178);
assert.equal(migratedLegacyManual?.entered.shared.neck_circumference?.valueCm, 38.1);
assert.deepEqual(
  normalizeFutureMeasurementState(JSON.parse(JSON.stringify(mediumState)))?.entered,
  mediumState.entered,
  "Formula-pending Medium Risk inputs survive draft JSON persistence.",
);
assert.deepEqual(
  normalizeFutureMeasurementState(JSON.parse(JSON.stringify(highState)))?.entered,
  highState.entered,
  "Formula-pending High Risk inputs survive draft JSON persistence.",
);
assert.notEqual(
  setFutureMeasurementRoute(mediumState, "high_risk").entered,
  mediumState.entered,
);
assert.equal(
  isFutureMeasurementEnteredBagEmpty(
    getActiveFutureMeasurementEntered(setFutureMeasurementRoute(mediumState, "high_risk")),
  ),
  true,
  "Switching route must not keep the previous route's active entered bag.",
);
assert.deepEqual(
  setFutureMeasurementRoute(mediumState, "high_risk").enteredByRoute?.medium_risk,
  mediumState.entered,
  "Previous-route values stay isolated in enteredByRoute.",
);

const catalog = inspectCustomDetailCatalog(SEED_CUSTOM_DETAIL_CATALOG);
const journeySelection: GarmentTypeStepSelection = {
  garmentTypes: ["shirt"],
  demographic: "male",
  constructionByGarment: {
    shirt: construction("shirt", "shirt_std_short", "shirt_construction"),
  },
};
assert.equal(
  createDormantDesignStudioJourneyState({
    persistedDraft: {
      currentStageId: "measurement",
      garmentTypeSelection: journeySelection,
      aiTryOnWorkflow: { schemaVersion: 1, status: "skipped", inputFingerprint: "x" },
    },
    normalizedCustomDetailCatalog: catalog.activeOptions,
    isFabricStageComplete: true,
    isCustomDetailsStageReady: true,
  }).currentStageId,
  "measurement",
);
assert.equal(
  createDormantDesignStudioJourneyState({
    persistedDraft: {
      currentStageId: "measurement",
      garmentTypeSelection: journeySelection,
      aiTryOnWorkflow: { schemaVersion: 1, status: "unavailable", inputFingerprint: "x" },
    },
    normalizedCustomDetailCatalog: catalog.activeOptions,
    isFabricStageComplete: true,
    isCustomDetailsStageReady: true,
  }).currentStageId,
  "measurement",
  "Measurement stays open when AI Try-on has not been completed or skipped.",
);
assert.equal(
  isOrderAiTryOnFinishedForSummary({ schemaVersion: 1, status: "completed", inputFingerprint: "x", resultReference: { kind: "verified_private_try_on_result", assetId: "a", ownerBindingId: "u" } }),
  true,
);
assert.equal(MEASUREMENT_FORMULA_VERSION, "height-average-factor-v1");
assert.equal(state.blueprintVersion, MEASUREMENT_BLUEPRINT_VERSION);

assert.deepEqual(MEASUREMENT_RISK_ROUTE_LABELS, {
  low_risk: "Low Risk (Full Measurements)",
  medium_risk: "Medium Risk (Most Measurements)",
  high_risk: "High Risk (Key Measurements)",
  critical_risk: "Critical Risk (Height Only)",
});
assert.deepEqual(MEASUREMENT_RISK_ROUTE_STAFF_LABELS, {
  low_risk: "Low Risk",
  medium_risk: "Medium Risk",
  high_risk: "High Risk",
  critical_risk: "Critical Risk",
});
assert.equal(
  MEASUREMENT_RISK_SELECTION_NOTICE,
  "Choose one measurement option and complete only the measurements shown for your selected method.",
);

const unresolvedEmpty = createEmptyFutureMeasurementState();
assert.equal(unresolvedEmpty.route, null);
assert.equal(isSelectedMeasurementRiskRoute(unresolvedEmpty.route), false);
const unresolvedPlan = planMeasurementRequirements({
  route: unresolvedEmpty.route,
  garmentTypeSelection: selection,
  physicalGarments,
});
assert.equal(unresolvedPlan.requirements.length, 0);
const unresolvedReconciled = reconcileFutureMeasurementState({
  state: unresolvedEmpty,
  plan: unresolvedPlan,
});
assert.equal(unresolvedReconciled.calculationStatus, "incomplete");
assert.equal(isFutureMeasurementSelectedPathInputComplete(unresolvedReconciled), false);
assert.equal(isFutureMeasurementStageComplete(unresolvedReconciled), false);
assert.equal(isTryOnUnlockedByMeasurements(unresolvedReconciled), false);

assert.equal(isFutureMeasurementSelectedPathInputComplete(state), true);
assert.equal(isFutureMeasurementStageComplete(state), true);
assert.equal(isTryOnUnlockedByMeasurements(state), true);
assert.equal(isFutureMeasurementSelectedPathInputComplete(mediumState), true);
assert.equal(isFutureMeasurementStageComplete(mediumState), true);
assert.equal(isTryOnUnlockedByMeasurements(mediumState), true);
assert.equal(isFutureMeasurementSelectedPathInputComplete(highState), true);
assert.equal(isFutureMeasurementStageComplete(highState), true);
assert.equal(isTryOnUnlockedByMeasurements(highState), true);

const lowOnlyField = lowPlan.requirements.find(
  (requirement) =>
    requirement.directInput &&
    !mediumPlan.requirements.some(
      (candidate) =>
        candidate.directInput &&
        candidate.garmentKey === requirement.garmentKey &&
        candidate.profileId === requirement.profileId &&
        candidate.measurementId === requirement.measurementId,
    ),
);
assert.ok(lowOnlyField, "Low Risk must require at least one field that Medium Risk does not.");
let switchedFromLow = setFutureMeasurementRoute(state, "medium_risk");
assert.equal(
  getActiveFutureMeasurementEntered(switchedFromLow).shared[lowOnlyField.measurementId] === undefined &&
    getActiveFutureMeasurementEntered(switchedFromLow).byGarmentKey[lowOnlyField.garmentKey || ""]?.[lowOnlyField.measurementId] === undefined,
  true,
  "Active Mid entered values must not include preserved Low-only fields.",
);
assert.equal(
  switchedFromLow.enteredByRoute?.low_risk.shared[lowOnlyField.measurementId] !== undefined ||
    switchedFromLow.enteredByRoute?.low_risk.byGarmentKey[lowOnlyField.garmentKey || ""]?.[lowOnlyField.measurementId] !== undefined,
  true,
  "Low-only values must remain preserved under Low after switching away.",
);
const switchedMediumPlan = planMeasurementRequirements({
  route: "medium_risk",
  garmentTypeSelection: selection,
  physicalGarments,
});
const switchedMediumReconciled = reconcileFutureMeasurementState({
  state: switchedFromLow,
  plan: switchedMediumPlan,
});
assert.equal(
  switchedMediumReconciled.diagnostics.some((diagnostic) =>
    diagnostic.measurementId === lowOnlyField.measurementId &&
    diagnostic.garmentKey === lowOnlyField.garmentKey &&
    diagnostic.profileId === lowOnlyField.profileId &&
    diagnostic.code === "required_measurement_missing",
  ),
  false,
  "Low-only missing/present fields must not be required while Medium Risk is active.",
);
assert.equal(switchedMediumReconciled.route, "medium_risk");

let incompleteMedium = reconcileFutureMeasurementState({
  state: createEmptyFutureMeasurementState("medium_risk", "cm"),
  plan: mediumPlan,
});
assert.equal(isFutureMeasurementSelectedPathInputComplete(incompleteMedium), false);
assert.equal(
  incompleteMedium.diagnostics.some((diagnostic) => diagnostic.code === "required_measurement_missing"),
  true,
);

const restoredLow = reconcileFutureMeasurementState({
  state: setFutureMeasurementRoute(switchedFromLow, "low_risk"),
  plan: lowPlan,
});
assert.equal(isFutureMeasurementSelectedPathInputComplete(restoredLow), true);
assert.equal(isFutureMeasurementStageComplete(restoredLow), true);

const hydratedOldDraft = normalizeFutureMeasurementState({
  schemaVersion: 1,
  route: "low_risk",
  unit: "inch",
  entered: state.entered,
  derived: { shared: {}, byGarmentKey: {} },
  blueprintVersion: MEASUREMENT_BLUEPRINT_VERSION,
  formulaVersion: MEASUREMENT_FORMULA_VERSION,
  inputFingerprint: "",
  calculationStatus: "complete",
  diagnostics: [],
  invalidInputKeys: [],
});
assert.equal(hydratedOldDraft?.route, "low_risk");
assert.deepEqual(hydratedOldDraft?.entered, state.entered);
assert.equal(
  isFutureMeasurementEnteredBagEmpty(hydratedOldDraft?.enteredByRoute?.medium_risk),
  true,
  "Legacy Low drafts must not smear entered values into Mid.",
);
assert.equal(
  isFutureMeasurementEnteredBagEmpty(hydratedOldDraft?.enteredByRoute?.high_risk),
  true,
  "Legacy Low drafts must not smear entered values into High.",
);
assert.deepEqual(hydratedOldDraft?.enteredByRoute?.low_risk, state.entered);

const hydratedUnresolved = normalizeFutureMeasurementState({
  schemaVersion: 1,
  route: null,
  unit: "inch",
  entered: state.entered,
  derived: { shared: {}, byGarmentKey: {} },
  blueprintVersion: MEASUREMENT_BLUEPRINT_VERSION,
  formulaVersion: MEASUREMENT_FORMULA_VERSION,
  inputFingerprint: "",
  calculationStatus: "complete",
  diagnostics: [],
  invalidInputKeys: [],
});
assert.equal(hydratedUnresolved?.route, null);
assert.equal(
  isFutureMeasurementEnteredBagEmpty(hydratedUnresolved?.entered),
  true,
  "Unresolved legacy values must not be active.",
);
assert.deepEqual(hydratedUnresolved?.unassignedEntered, state.entered);
assert.equal(isFutureMeasurementEnteredBagEmpty(hydratedUnresolved?.enteredByRoute?.low_risk), true);
assert.equal(isFutureMeasurementEnteredBagEmpty(hydratedUnresolved?.enteredByRoute?.medium_risk), true);
assert.equal(isFutureMeasurementEnteredBagEmpty(hydratedUnresolved?.enteredByRoute?.high_risk), true);
assert.equal(
  isFutureMeasurementEnteredBagEmpty(
    getActiveFutureMeasurementEntered(setFutureMeasurementRoute(hydratedUnresolved!, "medium_risk")),
  ),
  true,
  "Selecting a route later must not guess that unassigned legacy values belong to it.",
);
assert.equal(
  reconcileFutureMeasurementState({
    state: hydratedUnresolved!,
    plan: planMeasurementRequirements({
      route: hydratedUnresolved!.route,
      garmentTypeSelection: selection,
      physicalGarments,
    }),
  }).calculationStatus,
  "incomplete",
  "Preserved values must not complete Measurement until a risk level is selected.",
);

const overlappingId = "chest_bust_circumference";
assert.ok(state.entered.shared[overlappingId], "Low Shirt must enter overlapping chest.");
assert.ok(
  mediumPlan.requirements.some(
    (requirement) => requirement.directInput && requirement.measurementId === overlappingId,
  ),
  "Mid Shirt must also require overlapping chest.",
);

const switchedToUntouchedMid = setFutureMeasurementRoute(state, "medium_risk");
assert.equal(switchedToUntouchedMid.entered.shared[overlappingId], undefined);
assert.equal(
  getActiveFutureMeasurementEntered(switchedToUntouchedMid).shared[overlappingId],
  undefined,
);
const untouchedMidReconciled = reconcileFutureMeasurementState({
  state: switchedToUntouchedMid,
  plan: mediumPlan,
});
assert.equal(isFutureMeasurementSelectedPathInputComplete(untouchedMidReconciled), false);
assert.equal(
  untouchedMidReconciled.diagnostics.some(
    (diagnostic) =>
      diagnostic.code === "required_measurement_missing" &&
      diagnostic.measurementId === overlappingId,
  ),
  true,
  "Overlapping Low chest must not satisfy Mid chest.",
);

const projectedUntouchedMid = projectActiveFutureMeasurementState({
  state: switchedToUntouchedMid,
  plan: mediumPlan,
});
assert.equal(projectedUntouchedMid.entered.shared[overlappingId], undefined);
assert.equal(
  isFutureMeasurementEnteredBagEmpty(projectedUntouchedMid.enteredByRoute?.low_risk),
  true,
  "Active projection must not include preserved Low values under another route.",
);

const midChestRequirement = mediumPlan.requirements.find(
  (requirement) => requirement.directInput && requirement.measurementId === overlappingId,
)!;
const midWithOwnChest = setFutureMeasurementInput({
  state: switchedToUntouchedMid,
  requirement: midChestRequirement,
  displayValue: 42,
});
assert.equal(midWithOwnChest.entered.shared[overlappingId]?.valueCm, inchesToCentimetres(42));
assert.equal(midWithOwnChest.enteredByRoute?.low_risk.shared[overlappingId]?.valueCm, state.entered.shared[overlappingId]?.valueCm);
assert.notEqual(
  midWithOwnChest.entered.shared[overlappingId]?.valueCm,
  state.entered.shared[overlappingId]?.valueCm,
);
assert.equal(
  setFutureMeasurementRoute(midWithOwnChest, "low_risk").entered.shared[overlappingId]?.valueCm,
  state.entered.shared[overlappingId]?.valueCm,
);
assert.equal(
  setFutureMeasurementRoute(
    setFutureMeasurementRoute(midWithOwnChest, "low_risk"),
    "medium_risk",
  ).entered.shared[overlappingId]?.valueCm,
  inchesToCentimetres(42),
);

const projectedMidOwnChest = projectActiveFutureMeasurementState({
  state: midWithOwnChest,
  plan: mediumPlan,
});
assert.equal(projectedMidOwnChest.entered.shared[overlappingId]?.valueCm, inchesToCentimetres(42));
assert.equal(projectedMidOwnChest.enteredByRoute?.low_risk.shared[overlappingId], undefined);

const projectedMediumFromEnumOnly = projectActiveFutureMeasurementState({
  state: { ...state, route: "medium_risk" },
  plan: mediumPlan,
});
assert.equal(projectedMediumFromEnumOnly.route, "medium_risk");
assert.equal(
  projectedMediumFromEnumOnly.entered.shared[overlappingId],
  undefined,
  "Changing only the route enum must not project Low-origin overlapping IDs as Mid.",
);
assert.equal(
  projectedMediumFromEnumOnly.entered.shared[lowOnlyField.measurementId] === undefined &&
    projectedMediumFromEnumOnly.entered.byGarmentKey[lowOnlyField.garmentKey || ""]?.[lowOnlyField.measurementId] === undefined,
  true,
  "Inactive Low / No Risk values must not project as active Medium Risk measurements.",
);
const projectedLow = projectActiveFutureMeasurementState({
  state,
  plan: lowPlan,
});
assert.equal(projectedLow.route, "low_risk");
assert.ok(Object.keys(projectedLow.entered.shared).length + Object.keys(projectedLow.entered.byGarmentKey).length > 0);
assert.equal(projectedLow.entered.shared[overlappingId]?.valueCm, state.entered.shared[overlappingId]?.valueCm);

const isolatedHydrated = normalizeFutureMeasurementState(JSON.parse(JSON.stringify(midWithOwnChest)));
assert.equal(isolatedHydrated?.route, "medium_risk");
assert.equal(isolatedHydrated?.entered.shared[overlappingId]?.valueCm, inchesToCentimetres(42));
assert.equal(
  isolatedHydrated?.enteredByRoute?.low_risk.shared[overlappingId]?.valueCm,
  state.entered.shared[overlappingId]?.valueCm,
);
assert.equal(
  setFutureMeasurementRoute(isolatedHydrated!, "low_risk").entered.shared[overlappingId]?.valueCm,
  state.entered.shared[overlappingId]?.valueCm,
);

// Partial Fabric assignment keeps authoritative measurement membership
{
  const shirtTrouserSelection: GarmentTypeStepSelection = {
    garmentTypes: ["shirt", "trouser"],
    demographic: "male",
    constructionByGarment: {
      shirt: construction("shirt", "shirt_std_short", "shirt_construction"),
      trouser: construction("trouser", "trouser_rope", "trouser_fastening"),
    },
  };
  const partialMembership = getMeasurementPhysicalGarments({
    garmentTypeSelection: shirtTrouserSelection,
    physicalOccurrences: [
      {
        garmentKey: createStyleBaseGarmentSpec("shirt").key,
        garmentType: "shirt",
      },
      {
        garmentKey: createStyleBaseGarmentSpec("trouser").key,
        garmentType: "trouser",
      },
    ],
  });
  assert.deepEqual(
    partialMembership.map((garment) => garment.garmentType).sort(),
    ["shirt", "trouser"],
  );
}

// Complete Fabric assignment keeps the same membership
{
  const shirtTrouserSelection: GarmentTypeStepSelection = {
    garmentTypes: ["shirt", "trouser"],
    demographic: "male",
    constructionByGarment: {
      shirt: construction("shirt", "shirt_std_short", "shirt_construction"),
      trouser: construction("trouser", "trouser_rope", "trouser_fastening"),
    },
  };
  const completeMembership = getMeasurementPhysicalGarments({
    garmentTypeSelection: shirtTrouserSelection,
    physicalOccurrences: [
      { garmentKey: "base:shirt", garmentType: "shirt" },
      { garmentKey: "base:trouser", garmentType: "trouser" },
    ],
  });
  assert.deepEqual(
    completeMembership.map((garment) => garment.garmentKey).sort(),
    ["base:shirt", "base:trouser"],
  );
}

// Orphan Fabric assignment must not become a measurement subject
{
  const shirtOnlySelection: GarmentTypeStepSelection = {
    garmentTypes: ["shirt"],
    demographic: "male",
    constructionByGarment: {
      shirt: construction("shirt", "shirt_std_short", "shirt_construction"),
    },
  };
  const orphanSafeMembership = getMeasurementPhysicalGarments({
    garmentTypeSelection: shirtOnlySelection,
    physicalOccurrences: [{ garmentKey: "base:shirt", garmentType: "shirt" }],
  });
  assert.deepEqual(
    orphanSafeMembership.map((garment) => garment.garmentKey),
    ["base:shirt"],
  );
}

{
  const shirtTrouserSelection: GarmentTypeStepSelection = {
    garmentTypes: ["shirt", "trouser"],
    demographic: "male",
    constructionByGarment: {
      shirt: construction("shirt", "shirt_std_short", "shirt_construction"),
      trouser: construction("trouser", "trouser_rope", "trouser_fastening"),
    },
  };
  const shirtTrouserHighPlan = planMeasurementRequirements({
    route: "high_risk",
    garmentTypeSelection: shirtTrouserSelection,
    physicalGarments: [
      { garmentKey: "base:shirt", garmentType: "shirt" },
      { garmentKey: "base:trouser", garmentType: "trouser" },
    ],
  });
  const heightRequirements = shirtTrouserHighPlan.requirements.filter(
    (requirement) => requirement.measurementId === "total_height" && requirement.directInput,
  );
  assert.equal(heightRequirements.length, 2);
  assert.deepEqual(
    [...new Set(heightRequirements.map((requirement) => requirement.manualValueKey))],
    ["shared:total_height"],
  );
  let highState = reconcileFutureMeasurementState({
    state: createEmptyFutureMeasurementState("high_risk", "inch"),
    plan: shirtTrouserHighPlan,
  });
  assert.equal(
    countRemainingCustomerRequiredMeasurementUnits({
      plan: shirtTrouserHighPlan,
      state: highState,
    }),
    6,
  );
  assert.equal(
    highState.diagnostics.filter(
      (diagnostic) => diagnostic.code === "required_measurement_missing",
    ).length,
    7,
    "occurrence plans still emit one missing diagnostic each",
  );
  const heightRequirement = heightRequirements[0]!;
  highState = reconcileFutureMeasurementState({
    state: setFutureMeasurementInput({
      state: highState,
      requirement: heightRequirement,
      displayValue: 66.9,
    }),
    plan: shirtTrouserHighPlan,
  });
  assert.equal(highState.calculationStatus, "incomplete");
  assert.equal(
    countRemainingCustomerRequiredMeasurementUnits({
      plan: shirtTrouserHighPlan,
      state: highState,
    }),
    5,
  );
  heightRequirements.forEach((requirement) => {
    assert.equal(
      Boolean(getEnteredMeasurementValue(highState.entered, requirement)),
      true,
      `${requirement.garmentKey} must still independently read shared Height`,
    );
  });
  const remainingSharedManuals = [
    "chest_bust_circumference",
    "belly_circumference",
    "waist_circumference",
    "thigh_circumference",
    "waist_to_crotch_depth_length",
  ];
  remainingSharedManuals.forEach((measurementId) => {
    const requirement = shirtTrouserHighPlan.requirements.find(
      (candidate) => candidate.measurementId === measurementId && candidate.directInput,
    )!;
    assert.equal(requirement.manualValueKey, `shared:${measurementId}`);
    highState = setFutureMeasurementInput({
      state: highState,
      requirement,
      displayValue: 20,
    });
  });
  highState = reconcileFutureMeasurementState({
    state: highState,
    plan: shirtTrouserHighPlan,
  });
  assert.equal(highState.calculationStatus, "complete");
  assert.equal(
    countRemainingCustomerRequiredMeasurementUnits({
      plan: shirtTrouserHighPlan,
      state: highState,
    }),
    0,
  );
  assert.equal(isFutureMeasurementStageComplete(highState), true);
  assert.equal(isTryOnUnlockedByMeasurements(highState), true);
  highState = reconcileFutureMeasurementState({
    state: setFutureMeasurementInput({
      state: highState,
      requirement: heightRequirement,
      displayValue: null,
    }),
    plan: shirtTrouserHighPlan,
  });
  assert.equal(highState.calculationStatus, "incomplete");
  assert.equal(isFutureMeasurementStageComplete(highState), false);
  assert.equal(isTryOnUnlockedByMeasurements(highState), false);
  assert.equal(
    countRemainingCustomerRequiredMeasurementUnits({
      plan: shirtTrouserHighPlan,
      state: highState,
    }),
    1,
  );
}

{
  const twoShirtSelection: GarmentTypeStepSelection = {
    garmentTypes: ["shirt"],
    demographic: "male",
    constructionByGarment: {
      shirt: construction("shirt", "shirt_std_short", "shirt_construction"),
    },
  };
  const twoShirtConstructions: AdditionalGarmentConstructionStateV1 = {
    schemaVersion: 1,
    byGarmentKey: {
      "additional:shirt:1": construction("shirt", "shirt_std_short", "shirt_construction"),
    },
  };
  const twoShirtLowPlan = planMeasurementRequirements({
    route: "low_risk",
    garmentTypeSelection: twoShirtSelection,
    physicalGarments: [
      { garmentKey: "base:shirt", garmentType: "shirt" },
      { garmentKey: "additional:shirt:1", garmentType: "shirt" },
    ],
    additionalGarmentConstructions: twoShirtConstructions,
  });
  const shirtLengthKeys = twoShirtLowPlan.requirements
    .filter((requirement) => requirement.measurementId === "shirt_length_standard")
    .map((requirement) => requirement.manualValueKey)
    .sort();
  assert.deepEqual(shirtLengthKeys, [
    "additional:shirt:1:shirt_length_standard",
    "base:shirt:shirt_length_standard",
  ]);
  const emptyTwoShirt = reconcileFutureMeasurementState({
    state: createEmptyFutureMeasurementState("low_risk", "inch"),
    plan: twoShirtLowPlan,
  });
  const presentedRequired = projectMeasurementRequirementsForPresentation({
    requirements: twoShirtLowPlan.requirements,
    state: emptyTwoShirt,
  }).filter((requirement) => requirement.section === "required");
  assert.equal(
    countRequiredMeasurementUnits(presentedRequired),
    countRemainingCustomerRequiredMeasurementUnits({
      plan: twoShirtLowPlan,
      state: emptyTwoShirt,
    }),
  );
  assert.equal(
    presentedRequired.filter(
      (requirement) => requirement.measurementId === "shirt_length_standard",
    ).length,
    2,
    "occurrence-specific shirt length must not collapse across garments",
  );
}

{
  const longSleeveShirtSelection: GarmentTypeStepSelection = {
    garmentTypes: ["shirt"],
    demographic: "male",
    constructionByGarment: {
      shirt: construction("shirt", "shirt_std_midlong", "shirt_construction"),
    },
  };
  const longSleeveShirtPlan = planMeasurementRequirements({
    route: "low_risk",
    garmentTypeSelection: longSleeveShirtSelection,
    physicalGarments: [{ garmentKey: "base:shirt", garmentType: "shirt" }],
  });
  const shirtSleeveIds = longSleeveShirtPlan.requirements
    .filter(
      (requirement) =>
        requirement.measurementId === "sleeve_length_mid" ||
        requirement.measurementId === "sleeve_length_long",
    )
    .map((requirement) => requirement.measurementId);
  assert.deepEqual(
    shirtSleeveIds,
    ["sleeve_length_long"],
    "Standard Shirt — Long Sleeve (shirt_std_midlong) must require only Long Sleeve Length, never Mid Sleeve Length",
  );

  const midLongDressSelection: GarmentTypeStepSelection = {
    garmentTypes: ["dress"],
    demographic: "female",
    constructionByGarment: {
      dress: construction("dress", "dress_std_midlong", "dress_construction"),
    },
  };
  const midLongPlan = planMeasurementRequirements({
    route: "low_risk",
    garmentTypeSelection: midLongDressSelection,
    physicalGarments: [{ garmentKey: "base:dress", garmentType: "dress" }],
  });
  const emptyMidLong = reconcileFutureMeasurementState({
    state: createEmptyFutureMeasurementState("low_risk", "inch"),
    plan: midLongPlan,
  });
  const presentedRequired = projectMeasurementRequirementsForPresentation({
    requirements: midLongPlan.requirements,
    state: emptyMidLong,
  }).filter((requirement) => requirement.section === "required");
  const sleeveAlternatives = midLongPlan.requirements.filter(
    (requirement) =>
      requirement.measurementId === "sleeve_length_mid" ||
      requirement.measurementId === "sleeve_length_long",
  );
  assert.equal(sleeveAlternatives.length, 2);
  assert.equal(
    presentedRequired.filter((requirement) => requirement.directInput).length + 1,
    countRequiredMeasurementUnits(presentedRequired),
    "mid/long one-of counts as one required customer unit",
  );
}

console.log("PASS: authoritative measurement blueprint, planning, units, and state");
