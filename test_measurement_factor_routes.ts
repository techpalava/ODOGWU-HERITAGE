import assert from "node:assert/strict";
import type {
  CanonicalPhysicalGarmentType,
  CustomDetailSelectionGroup,
  FutureMeasurementStateV1,
  GarmentTypeStepSelection,
  MeasurementRiskRoute,
} from "./src/types";
import type { MeasurementProfileId } from "./src/config/MeasurementBlueprintConfig";
import {
  getMeasurementProfileField,
  getRequiredMeasurementIdsForRoute,
} from "./src/config/MeasurementBlueprintConfig";
import {
  centimetresToInches,
  createEmptyFutureMeasurementState,
  isFutureMeasurementSelectedPathInputComplete,
  isFutureMeasurementStageComplete,
  isTryOnUnlockedByMeasurements,
  planMeasurementRequirements,
  projectActiveFutureMeasurementState,
  reconcileFutureMeasurementState,
  setFutureMeasurementInput,
  setFutureMeasurementRoute,
} from "./src/utils/measurementBlueprint";
import { calculateMeasurementFromAverageFactor } from "./src/utils/measurementFactorEngine";

const construction = (
  garmentType: keyof GarmentTypeStepSelection["constructionByGarment"],
  optionId: string,
  selectionGroup: CustomDetailSelectionGroup,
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

const PROFILE_FIXTURES: Record<
  MeasurementProfileId,
  {
    garmentType: CanonicalPhysicalGarmentType;
    garmentKey: string;
    optionId?: string;
    selectionGroup?: CustomDetailSelectionGroup;
    demographic: "male" | "female";
  }
> = {
  A: { garmentType: "shirt", garmentKey: "shirt:1", optionId: "shirt_std_short", selectionGroup: "shirt_construction", demographic: "male" },
  B: { garmentType: "shirt", garmentKey: "shirt:1", optionId: "shirt_std_midlong", selectionGroup: "shirt_construction", demographic: "male" },
  C: { garmentType: "shirt", garmentKey: "shirt:1", optionId: "shirt_long_short", selectionGroup: "shirt_construction", demographic: "male" },
  D: { garmentType: "shirt", garmentKey: "shirt:1", optionId: "shirt_long_midlong", selectionGroup: "shirt_construction", demographic: "male" },
  E: { garmentType: "dress", garmentKey: "dress:1", optionId: "dress_std_short", selectionGroup: "dress_construction", demographic: "female" },
  F: { garmentType: "dress", garmentKey: "dress:1", optionId: "dress_std_midlong", selectionGroup: "dress_construction", demographic: "female" },
  G: { garmentType: "dress", garmentKey: "dress:1", optionId: "dress_long_short", selectionGroup: "dress_construction", demographic: "female" },
  H: { garmentType: "dress", garmentKey: "dress:1", optionId: "dress_long_midlong", selectionGroup: "dress_construction", demographic: "female" },
  I: { garmentType: "trouser", garmentKey: "trouser:1", demographic: "male" },
  J: { garmentType: "standard_shorts", garmentKey: "standard_shorts:1", demographic: "male" },
  K: { garmentType: "bum_shorts", garmentKey: "bum_shorts:1", demographic: "female" },
  L: { garmentType: "skirt", garmentKey: "skirt:1", optionId: "skirt_std", selectionGroup: "skirt_length", demographic: "female" },
  M: { garmentType: "skirt", garmentKey: "skirt:1", optionId: "skirt_long", selectionGroup: "skirt_length", demographic: "female" },
};

const selectionFor = (profileId: MeasurementProfileId): {
  garmentTypeSelection: GarmentTypeStepSelection;
    physicalGarments: Array<{ garmentKey: string; garmentType: CanonicalPhysicalGarmentType }>;
} => {
  const fixture = PROFILE_FIXTURES[profileId];
  const constructionByGarment = fixture.optionId && fixture.selectionGroup
    ? {
        [fixture.garmentType]: construction(
          fixture.garmentType as keyof GarmentTypeStepSelection["constructionByGarment"],
          fixture.optionId,
          fixture.selectionGroup,
        ),
      }
    : {};
  return {
    garmentTypeSelection: {
      garmentTypes: [fixture.garmentType],
      demographic: fixture.demographic,
      constructionByGarment,
    },
    physicalGarments: [{ garmentKey: fixture.garmentKey, garmentType: fixture.garmentType }],
  };
};

const planFor = (profileId: MeasurementProfileId, route: MeasurementRiskRoute) => {
  const { garmentTypeSelection, physicalGarments } = selectionFor(profileId);
  return planMeasurementRequirements({
    route,
    garmentTypeSelection,
    physicalGarments,
  });
};

const fillRequired = (
  profileId: MeasurementProfileId,
  route: MeasurementRiskRoute,
  height = 180,
  otherValue = 90,
) => {
  const plan = planFor(profileId, route);
  let state = createEmptyFutureMeasurementState(route, "cm");
  for (const requirement of plan.requirements.filter((item) => item.directInput)) {
    state = setFutureMeasurementInput({
      state,
      requirement,
      displayValue: requirement.measurementId === "total_height" ? height : otherValue,
    });
  }
  state = reconcileFutureMeasurementState({ state, plan });
  return { state, plan };
};

const nearlyEqual = (actual: number, expected: number) => {
  assert.ok(Math.abs(actual - expected) < 1e-9, `expected ${expected}, received ${actual}`);
};

const derivedFor = (
  state: FutureMeasurementStateV1,
  requirement: ReturnType<typeof planFor>["requirements"][number],
) => state.derived.byGarmentKey[requirement.garmentKey]?.[requirement.measurementId];

const lowShirt = fillRequired("A", "low_risk");
assert.equal(
  lowShirt.plan.requirements.every((requirement) => requirement.section === "required"),
  true,
);
assert.equal(
  lowShirt.plan.requirements.some((requirement) => requirement.inputSource === "calculated_average_factor"),
  false,
);
assert.equal(Object.keys(lowShirt.state.derived.shared).length, 0);
assert.equal(isFutureMeasurementStageComplete(lowShirt.state), true);
assert.equal(isTryOnUnlockedByMeasurements(lowShirt.state), true);

const missingLow = reconcileFutureMeasurementState({
  state: createEmptyFutureMeasurementState("low_risk", "cm"),
  plan: lowShirt.plan,
});
assert.equal(isFutureMeasurementStageComplete(missingLow), false);
assert.equal(
  missingLow.diagnostics.some((diagnostic) => diagnostic.code === "required_measurement_missing"),
  true,
);

const dressLowPlan = planFor("E", "low_risk");
assert.equal(
  dressLowPlan.diagnostics.some((diagnostic) => diagnostic.code === "applicability_unresolved"),
  false,
  "Unproven IF APPLICABLE rows must not hide-and-block Dress Low Risk completion.",
);
assert.equal(
  dressLowPlan.requirements.some(
    (requirement) =>
      requirement.measurementId === "under_bust_circumference" &&
      requirement.directInput &&
      requirement.section === "required",
  ),
  true,
  "Factorless Dress rows are required because height cannot estimate them.",
);
const dressLowFilled = fillRequired("E", "low_risk");
assert.equal(isFutureMeasurementStageComplete(dressLowFilled.state), true);
assert.equal(isTryOnUnlockedByMeasurements(dressLowFilled.state), true);

const longSleeveShirtLowFilled = fillRequired("B", "low_risk");
assert.equal(isFutureMeasurementStageComplete(longSleeveShirtLowFilled.state), true);
assert.equal(isTryOnUnlockedByMeasurements(longSleeveShirtLowFilled.state), true);
assert.equal(
  longSleeveShirtLowFilled.plan.requirements.some(
    (requirement) => requirement.measurementId === "sleeve_length_mid",
  ),
  false,
  "Profile B (shirt_std_midlong) resolves directly to Long Sleeve Length without Mid Sleeve Length.",
);
assert.equal(
  longSleeveShirtLowFilled.plan.requirements.some(
    (requirement) =>
      requirement.measurementId === "sleeve_length_long" &&
      requirement.directInput &&
      requirement.section === "required",
  ),
  true,
);

const midLongDressLowFilled = fillRequired("F", "low_risk");
assert.equal(isFutureMeasurementStageComplete(midLongDressLowFilled.state), false);
assert.equal(isTryOnUnlockedByMeasurements(midLongDressLowFilled.state), false);
const midSleeve = midLongDressLowFilled.plan.requirements.find(
  (requirement) => requirement.measurementId === "sleeve_length_mid",
);
assert.ok(midSleeve);
assert.equal(midSleeve.directInput, false);
assert.equal(midSleeve.section, "required");
assert.equal(midSleeve.alternativeGroup, "F_sleeve_length");
assert.equal(midSleeve.inputSource, "route_marker");
const midLongDressOneSleeve = reconcileFutureMeasurementState({
  state: setFutureMeasurementInput({
    state: midLongDressLowFilled.state,
    requirement: midSleeve,
    displayValue: 40,
  }),
  plan: midLongDressLowFilled.plan,
});
assert.equal(isFutureMeasurementStageComplete(midLongDressOneSleeve), true);
assert.equal(isTryOnUnlockedByMeasurements(midLongDressOneSleeve), true);
assert.equal(
  midLongDressLowFilled.plan.requirements.some(
    (requirement) =>
      requirement.measurementId === "sleeve_length_long" &&
      !requirement.directInput &&
      requirement.section === "required" &&
      requirement.alternativeGroup === "F_sleeve_length",
  ),
  true,
  "Unresolved sleeve alternatives stay a required one-of group, not two independent required rows.",
);

for (const route of ["medium_risk", "high_risk"] as const) {
  const planB = planFor("B", route);
  assert.equal(
    planB.requirements.some((requirement) => requirement.measurementId === "sleeve_length_mid"),
    false,
    `Profile B ${route} excludes Mid Sleeve Length`,
  );
  assert.equal(
    planB.requirements.some(
      (requirement) =>
        requirement.measurementId === "sleeve_length_long" &&
        requirement.inputSource === "calculated_average_factor",
    ),
    true,
    `Profile B ${route} estimates Long Sleeve Length from height`,
  );
  const filledB = fillRequired("B", route);
  assert.equal(isFutureMeasurementStageComplete(filledB.state), true);
  assert.equal(isTryOnUnlockedByMeasurements(filledB.state), true);
}

for (const profileId of ["F", "H"] as const) {
  for (const route of ["medium_risk", "high_risk"] as const) {
    const plan = planFor(profileId, route);
    const sleeveOneOf = plan.requirements.filter(
      (requirement) =>
        requirement.alternativeGroup?.endsWith("_sleeve_length") &&
        requirement.section === "required" &&
        !requirement.directInput &&
        requirement.inputSource === "route_marker",
    );
    const sleeveIds = sleeveOneOf.map((requirement) => requirement.measurementId).sort();
    assert.deepEqual(
      sleeveIds,
      ["sleeve_length_long", "sleeve_length_mid"],
      `${profileId} ${route} keeps mid/long as a required one-of`,
    );
    assert.equal(
      plan.requirements.some(
        (requirement) =>
          requirement.measurementId === "sleeve_length_long" &&
          requirement.inputSource === "calculated_average_factor",
      ),
      false,
      `${profileId} ${route} must not auto-calculate long sleeve while mid/long is unresolved`,
    );
    const filled = fillRequired(profileId, route);
    assert.equal(
      isFutureMeasurementStageComplete(filled.state),
      false,
      `${profileId} ${route} stays incomplete until a sleeve alternative is entered`,
    );
    const midSleeve = sleeveOneOf.find(
      (requirement) => requirement.measurementId === "sleeve_length_mid",
    )!;
    const withSleeve = reconcileFutureMeasurementState({
      state: setFutureMeasurementInput({
        state: filled.state,
        requirement: midSleeve,
        displayValue: 40,
      }),
      plan,
    });
    assert.equal(isFutureMeasurementStageComplete(withSleeve), true);
    assert.equal(isTryOnUnlockedByMeasurements(withSleeve), true);
    assert.equal(
      withSleeve.derived.byGarmentKey[PROFILE_FIXTURES[profileId].garmentKey]?.sleeve_length_long,
      undefined,
    );
  }
}

const sleevelessDressHigh = (() => {
  const fixture = PROFILE_FIXTURES.E;
  const garmentTypeSelection: GarmentTypeStepSelection = {
    garmentTypes: ["dress"],
    demographic: "female",
    constructionByGarment: {
      dress: construction("dress", "dress_std_sleeveless", "dress_construction"),
    },
  };
  const plan = planMeasurementRequirements({
    route: "high_risk",
    garmentTypeSelection,
    physicalGarments: [{ garmentKey: fixture.garmentKey, garmentType: "dress" }],
  });
  assert.equal(
    plan.requirements.some((requirement) => requirement.measurementId === "sleeve_length_short"),
    false,
    "Sleeveless construction excludes short sleeve on High Risk",
  );
  assert.equal(
    plan.requirements.some(
      (requirement) =>
        requirement.measurementId === "sleeve_length_sleeveless" &&
        requirement.inputSource === "route_marker" &&
        requirement.directInput &&
        requirement.section === "required",
    ),
    true,
    "Sleeveless finish is required (no average factor) when construction selects it",
  );
  return plan;
})();
assert.ok(sleevelessDressHigh);

for (const profileId of ["A", "E", "I", "L"] as const) {
  const before = fillRequired(profileId, "medium_risk");
  const requiredIds = before.plan.requirements
    .filter((requirement) => requirement.section === "required")
    .map((requirement) => requirement.measurementId);
  assert.equal(
    before.plan.requirements
      .filter((requirement) => requirement.section === "required")
      .every((requirement) => requirement.directInput && requirement.inputSource === "route_marker"),
    true,
    `${profileId} Mid required stay manual`,
  );
  const calculated = before.plan.requirements.filter(
    (requirement) => requirement.inputSource === "calculated_average_factor",
  );
  assert.ok(calculated.length > 0, `${profileId} Mid has factor-backed optionals`);
  assert.equal(
    Object.keys(before.state.derived.shared).length + Object.keys(before.state.derived.byGarmentKey).length > 0,
    true,
    `${profileId} Mid derived after required complete; status=${before.state.calculationStatus}; diags=${before.state.diagnostics.map((d) => d.code).join(",")}`,
  );
  const optionalManual = before.plan.requirements.filter(
    (requirement) => requirement.inputSource === "optional_manual",
  );
  assert.equal(
    optionalManual.every((requirement) => !requirement.directInput),
    true,
  );
  const chest = calculated.find((requirement) => requirement.measurementId === "chest_bust_circumference")
    || before.plan.requirements.find((requirement) => requirement.measurementId === "head_circumference");
  const derived = chest ? derivedFor(before.state, chest) : undefined;
  if (chest?.averageFactor != null && derived) {
    nearlyEqual(
      derived.valueCm,
      calculateMeasurementFromAverageFactor(180, chest.averageFactor),
    );
    assert.equal(
      derived.provenance,
      "calculated_average_factor",
    );
    assert.equal(derived.calculation?.profileId, chest.profileId);
    assert.equal(derived.calculation?.garmentKey, chest.garmentKey);
  }
  assert.equal(isTryOnUnlockedByMeasurements(before.state), true);
  // Factorless Dress rows (E) are required on Medium Risk; others have none.
  assert.equal(
    requiredIds.includes("under_bust_circumference"),
    profileId === "E",
  );
}

const pendingMid = reconcileFutureMeasurementState({
  state: createEmptyFutureMeasurementState("medium_risk", "cm"),
  plan: planFor("A", "medium_risk"),
});
assert.equal(Object.keys(pendingMid.derived.shared).length, 0);
assert.equal(Object.keys(pendingMid.derived.byGarmentKey).length, 0);
assert.equal(isFutureMeasurementSelectedPathInputComplete(pendingMid), false);

for (const profileId of ["A", "C", "E", "I", "K", "M"] as const) {
  const filled = fillRequired(profileId, "high_risk");
  assert.equal(isFutureMeasurementStageComplete(filled.state), true);
  assert.equal(isTryOnUnlockedByMeasurements(filled.state), true);
  assert.equal(
    filled.plan.requirements
      .filter((requirement) => requirement.section === "required")
      .every((requirement) => requirement.directInput),
    true,
  );
  assert.ok(
    filled.plan.requirements.some((requirement) => requirement.inputSource === "calculated_average_factor"),
  );
  assert.equal(
    Object.keys(filled.state.derived.shared).length > 0 ||
      Object.keys(filled.state.derived.byGarmentKey).length > 0,
    true,
  );
}

for (const profileId of Object.keys(PROFILE_FIXTURES) as MeasurementProfileId[]) {
  const plan = planFor(profileId, "high_risk");
  const planned = [
    ...new Set(
      plan.requirements
        .filter((requirement) => requirement.directInput)
        .map((requirement) => requirement.measurementId),
    ),
  ].sort();
  // Source-matrix YES, PROVIDE set, plus the factorless Dress body rows that
  // are required because height cannot estimate them.
  const factorlessDressRows = ["E", "F", "G", "H"].includes(profileId)
    ? ["hip_circumference", "shoulder_to_under_bust_length", "under_bust_circumference"]
    : [];
  assert.deepEqual(
    planned,
    [...getRequiredMeasurementIdsForRoute(profileId, "high_risk"), ...factorlessDressRows].sort(),
    `${profileId} High planner manuals must match the source-matrix YES, PROVIDE set plus factorless rows`,
  );
  for (const requirement of plan.requirements.filter((item) => item.directInput)) {
    assert.equal(requirement.inputSource, "route_marker");
    assert.notEqual(requirement.inputSource, "calculated_average_factor");
  }
}

const dressMid = fillRequired("E", "medium_risk");
const dressHip = dressMid.plan.requirements.find(
  (requirement) => requirement.measurementId === "hip_circumference",
);
assert.ok(dressHip);
assert.equal(dressHip.directInput, true);
assert.equal(dressHip.inputSource, "route_marker");
assert.equal(dressHip.averageFactor, null);
assert.equal(dressMid.state.derived.byGarmentKey["dress:1"]?.hip_circumference, undefined);
assert.equal(getMeasurementProfileField("I", "hip_circumference")?.averageFactor, 0.584591437335114);

const longDressMid = fillRequired("G", "medium_risk");
const longDressLength = longDressMid.plan.requirements.find(
  (requirement) => requirement.measurementId === "dress_length_long",
);
assert.ok(longDressLength);
assert.equal(longDressLength.inputSource, "calculated_average_factor");
nearlyEqual(longDressLength.averageFactor!, 0.597092331523786);
nearlyEqual(
  longDressMid.state.derived.byGarmentKey["dress:1"]!.dress_length_long!.valueCm,
  calculateMeasurementFromAverageFactor(180, longDressLength.averageFactor!),
);

const skirtMid = fillRequired("L", "medium_risk");
const skirtKnee = skirtMid.plan.requirements.find(
  (requirement) => requirement.measurementId === "waist_to_knee_length",
);
assert.ok(skirtKnee);
assert.equal(skirtKnee.section, "required");
nearlyEqual(skirtKnee.averageFactor!, 0.242042112706051);

const pantsOptionalKnee = fillRequired("I", "medium_risk").plan.requirements.find(
  (requirement) => requirement.measurementId === "waist_to_knee_length",
);
assert.equal(pantsOptionalKnee?.inputSource, "calculated_average_factor");
nearlyEqual(pantsOptionalKnee!.averageFactor!, 0.289493733847171);

const heightA = fillRequired("A", "medium_risk", 180, 90);
const headRequirement = heightA.plan.requirements.find(
  (requirement) => requirement.measurementId === "head_circumference",
)!;
const headAt180 = derivedFor(heightA.state, headRequirement)!.valueCm;
const requiredChest = heightA.state.entered.shared.chest_bust_circumference!.valueCm;
const heightRequirement = heightA.plan.requirements.find(
  (requirement) => requirement.measurementId === "total_height",
)!;
let heightB = setFutureMeasurementInput({
  state: heightA.state,
  requirement: heightRequirement,
  displayValue: 170,
});
heightB = reconcileFutureMeasurementState({ state: heightB, plan: heightA.plan });
nearlyEqual(
  derivedFor(heightB, headRequirement)!.valueCm,
  calculateMeasurementFromAverageFactor(
    170,
    heightA.plan.requirements.find((requirement) => requirement.measurementId === "head_circumference")!.averageFactor!,
  ),
);
assert.notEqual(derivedFor(heightB, headRequirement)!.valueCm, headAt180);
assert.equal(heightB.entered.shared.chest_bust_circumference!.valueCm, requiredChest);

const isolatedLow = fillRequired("A", "low_risk");
const switchedMid = reconcileFutureMeasurementState({
  state: setFutureMeasurementRoute(isolatedLow.state, "medium_risk"),
  plan: planFor("A", "medium_risk"),
});
assert.equal(switchedMid.entered.shared.chest_bust_circumference, undefined);
assert.equal(switchedMid.derived.byGarmentKey[headRequirement.garmentKey]?.head_circumference, undefined);
assert.ok(isolatedLow.state.entered.shared.chest_bust_circumference);

const midOwn = fillRequired("A", "medium_risk");
const midHeadRequirement = midOwn.plan.requirements.find(
  (requirement) => requirement.measurementId === "head_circumference",
)!;
const midHead = derivedFor(midOwn.state, midHeadRequirement)!.valueCm;
const switchedHigh = reconcileFutureMeasurementState({
  state: setFutureMeasurementRoute(midOwn.state, "high_risk"),
  plan: planFor("A", "high_risk"),
});
assert.equal(switchedHigh.entered.shared.shoulder_length, undefined);
assert.equal(switchedHigh.derived.byGarmentKey[midHeadRequirement.garmentKey]?.head_circumference, undefined);
assert.equal(
  switchedHigh.entered.shared.chest_bust_circumference,
  undefined,
);
const restoredMid = reconcileFutureMeasurementState({
  state: setFutureMeasurementRoute(switchedHigh, "medium_risk"),
  plan: midOwn.plan,
});
assert.equal(
  restoredMid.entered.shared.chest_bust_circumference?.valueCm,
  midOwn.state.entered.shared.chest_bust_circumference?.valueCm,
);
nearlyEqual(derivedFor(restoredMid, midHeadRequirement)!.valueCm, midHead);

const projected = projectActiveFutureMeasurementState({
  state: midOwn.state,
  plan: midOwn.plan,
});
assert.equal(projected.entered.shared.head_circumference, undefined);
assert.equal(
  projected.derived.byGarmentKey[midHeadRequirement.garmentKey]?.head_circumference?.provenance,
  "calculated_average_factor",
);
assert.equal(projected.entered.shared.chest_bust_circumference?.provenance, "customer_entered");
assert.equal(projected.enteredByRoute?.low_risk.shared.chest_bust_circumference, undefined);
assert.equal(projected.enteredByRoute?.high_risk.shared.chest_bust_circumference, undefined);

const optionalBlank = fillRequired("G", "medium_risk");
assert.equal(
  optionalBlank.state.entered.byGarmentKey["dress:1"]?.dress_length_long,
  undefined,
);
assert.equal(
  optionalBlank.state.derived.byGarmentKey["dress:1"]?.dress_length_long?.provenance,
  "calculated_average_factor",
);
assert.equal(isTryOnUnlockedByMeasurements(optionalBlank.state), true);

// Fred's High-Risk mix: Profile B shirt + Profile K bum shorts.
// YES, PROVIDE manuals stay customer-entered even when a height factor exists.
const fredSelection: GarmentTypeStepSelection = {
  garmentTypes: ["shirt", "bum_shorts"],
  demographic: "female",
  constructionByGarment: {
    shirt: construction("shirt", "shirt_std_midlong", "shirt_construction"),
    bum_shorts: construction("bum_shorts", "bum_rope", "bum_shorts_fastening"),
  },
};
const fredPlan = planMeasurementRequirements({
  route: "high_risk",
  garmentTypeSelection: fredSelection,
  physicalGarments: [
    { garmentKey: "fred:shirt:1", garmentType: "shirt" },
    { garmentKey: "fred:bum-shorts:1", garmentType: "bum_shorts" },
  ],
});
assert.deepEqual(
  fredPlan.profiles.map((profile) =>
    profile.status === "resolved" ? profile.profile.id : profile.status,
  ),
  ["K", "B"],
);
assert.deepEqual(
  [...new Set(
    fredPlan.requirements
      .filter((requirement) => requirement.directInput)
      .map((requirement) => requirement.measurementId),
  )].sort(),
  [
    "belly_circumference",
    "chest_bust_circumference",
    "thigh_circumference",
    "total_height",
    "waist_circumference",
    "waist_to_lap_length",
  ],
);

let fredState = createEmptyFutureMeasurementState("high_risk", "inch");
const fredRequirement = (measurementId: string, garmentKey?: string) =>
  fredPlan.requirements.find((candidate) =>
    candidate.directInput &&
    candidate.measurementId === measurementId &&
    (garmentKey ? candidate.garmentKey === garmentKey : true),
  )!;
const fredHeightRequirement = fredRequirement("total_height");
fredState = setFutureMeasurementInput({
  state: fredState,
  requirement: fredHeightRequirement,
  displayValue: 66.9,
});
fredState = reconcileFutureMeasurementState({ state: fredState, plan: fredPlan });
assert.equal(fredState.calculationStatus, "incomplete");
assert.equal(
  fredState.derived.byGarmentKey["fred:shirt:1"]?.chest_bust_circumference,
  undefined,
  "Height calculation must not satisfy the High Risk Borst YES, PROVIDE row.",
);

for (const requirement of fredPlan.requirements.filter((item) => item.directInput)) {
  if (requirement.measurementId === "total_height") continue;
  fredState = setFutureMeasurementInput({
    state: fredState,
    requirement,
    displayValue: 20,
  });
}
fredState = reconcileFutureMeasurementState({ state: fredState, plan: fredPlan });
assert.equal(
  fredPlan.requirements.some(
    (candidate) =>
      candidate.garmentKey === "fred:shirt:1" &&
      candidate.measurementId === "sleeve_length_mid",
  ),
  false,
  "Profile B shirt_std_midlong excludes Mid Sleeve Length",
);
assert.equal(
  fredPlan.requirements.some(
    (candidate) =>
      candidate.garmentKey === "fred:shirt:1" &&
      candidate.measurementId === "sleeve_length_long" &&
      candidate.inputSource === "calculated_average_factor",
  ),
  true,
  "Profile B High Risk derives Long Sleeve Length from height",
);
assert.equal(fredState.calculationStatus, "complete");
assert.equal(fredState.entered.shared.chest_bust_circumference?.provenance, "customer_entered");
assert.equal(fredState.entered.shared.belly_circumference?.provenance, "customer_entered");
assert.equal(fredState.entered.shared.waist_circumference?.provenance, "customer_entered");
assert.equal(fredState.entered.shared.thigh_circumference?.provenance, "customer_entered");
assert.equal(
  fredState.entered.byGarmentKey["fred:bum-shorts:1"]?.waist_to_lap_length?.provenance,
  "customer_entered",
);
assert.equal(
  fredState.derived.byGarmentKey["fred:shirt:1"]?.sleeve_length_long?.provenance,
  "calculated_average_factor",
);

const fredAutomaticRows = [
  ["fred:shirt:1", "head_circumference", 22.97],
  ["fred:shirt:1", "neck_circumference", 15.89],
  ["fred:shirt:1", "shoulder_length", 17.19],
  ["fred:shirt:1", "shirt_length_standard", 29.96],
  ["fred:shirt:1", "bicep_circumference", 13.37],
  ["fred:shirt:1", "elbow_circumference", 11.52],
  ["fred:shirt:1", "armhole_circumference", 19.76],
  ["fred:shirt:1", "height_head_to_lower_neck", 10.15],
  ["fred:shirt:1", "height_lower_neck_to_waist", 19.24],
  ["fred:shirt:1", "height_waist_to_feet", 37.68],
  ["fred:bum-shorts:1", "hip_circumference", 39.11],
  ["fred:bum-shorts:1", "knee_circumference", 16.19],
  ["fred:bum-shorts:1", "waist_to_hip_length", 6],
  ["fred:bum-shorts:1", "waist_to_crotch_depth_length", 8.82],
  ["fred:bum-shorts:1", "height_head_to_lower_neck", 10.15],
  ["fred:bum-shorts:1", "height_lower_neck_to_waist", 19.24],
  ["fred:bum-shorts:1", "height_waist_to_feet", 37.68],
] as const;

for (const [garmentKey, measurementId, expectedDisplayInches] of fredAutomaticRows) {
  const requirement = fredPlan.requirements.find(
    (candidate) =>
      candidate.garmentKey === garmentKey &&
      candidate.measurementId === measurementId,
  );
  assert.ok(requirement, `${garmentKey} ${measurementId} is planned.`);
  assert.equal(requirement.inputSource, "calculated_average_factor");
  const derived = fredState.derived.byGarmentKey[garmentKey]?.[measurementId];
  assert.ok(derived, `${garmentKey} ${measurementId} is derived from height.`);
  const actualInches = centimetresToInches(derived.valueCm);
  nearlyEqual(actualInches, 66.9 * requirement.averageFactor!);
  assert.equal(Math.round(actualInches * 100) / 100, expectedDisplayInches);
}

for (const garmentKey of ["fred:shirt:1", "fred:bum-shorts:1"]) {
  const genericWaistToFeet = fredState.derived.byGarmentKey[garmentKey]?.height_waist_to_feet;
  assert.ok(genericWaistToFeet);
  assert.equal(
    Math.round(centimetresToInches(genericWaistToFeet.valueCm) * 10) / 10,
    37.7,
    "The generic Height 4 / Waist-to-Floor-under-feet reference rounds from 37.68 to 37.7.",
  );
}

assert.equal(fredRequirement("waist_to_lap_length", "fred:bum-shorts:1").inputSource, "route_marker");
assert.equal(fredRequirement("waist_to_lap_length", "fred:bum-shorts:1").directInput, true);

const fredReloaded = reconcileFutureMeasurementState({
  state: JSON.parse(JSON.stringify(fredState)),
  plan: fredPlan,
});
nearlyEqual(
  centimetresToInches(
    fredReloaded.derived.byGarmentKey["fred:shirt:1"]!.head_circumference!.valueCm,
  ),
  66.9 * fredPlan.requirements.find(
    (requirement) =>
      requirement.garmentKey === "fred:shirt:1" &&
      requirement.measurementId === "head_circumference",
  )!.averageFactor!,
);
assert.equal(
  fredReloaded.derived.byGarmentKey["fred:shirt:1"]?.chest_bust_circumference,
  undefined,
);
let fredAfterHeightChange = setFutureMeasurementInput({
  state: fredReloaded,
  requirement: fredHeightRequirement,
  displayValue: 67.9,
});
fredAfterHeightChange = reconcileFutureMeasurementState({
  state: fredAfterHeightChange,
  plan: fredPlan,
});
assert.notEqual(
  fredAfterHeightChange.derived.byGarmentKey["fred:shirt:1"]!.head_circumference!.valueCm,
  fredReloaded.derived.byGarmentKey["fred:shirt:1"]!.head_circumference!.valueCm,
  "A height change must replace, rather than retain, a High-Risk derived value.",
);
assert.equal(
  fredAfterHeightChange.entered.shared.chest_bust_circumference?.valueCm,
  fredReloaded.entered.shared.chest_bust_circumference?.valueCm,
  "A height change must not overwrite the High Risk Borst manual.",
);

let fredAfterChestClear = setFutureMeasurementInput({
  state: fredAfterHeightChange,
  requirement: fredRequirement("chest_bust_circumference"),
  displayValue: null,
});
fredAfterChestClear = reconcileFutureMeasurementState({
  state: fredAfterChestClear,
  plan: fredPlan,
});
assert.equal(isTryOnUnlockedByMeasurements(fredAfterChestClear), false);

let fredAfterHeightClear = setFutureMeasurementInput({
  state: fredAfterHeightChange,
  requirement: fredHeightRequirement,
  displayValue: null,
});
fredAfterHeightClear = reconcileFutureMeasurementState({
  state: fredAfterHeightClear,
  plan: fredPlan,
});
assert.equal(fredAfterHeightClear.entered.shared.total_height, undefined);
assert.equal(
  fredAfterHeightClear.derived.byGarmentKey["fred:shirt:1"]?.head_circumference,
  undefined,
  "Clearing Height must drop dependent calculated values.",
);
assert.equal(isTryOnUnlockedByMeasurements(fredAfterHeightClear), false);
assert.equal(fredAfterHeightClear.calculationStatus, "incomplete");

const shirtTrouserPlan = planMeasurementRequirements({
  route: "high_risk",
  garmentTypeSelection: {
    garmentTypes: ["shirt", "trouser"],
    demographic: "male",
    constructionByGarment: {
      shirt: construction("shirt", "shirt_std_short", "shirt_construction"),
    },
  },
  physicalGarments: [
    { garmentKey: "base:shirt", garmentType: "shirt" },
    { garmentKey: "base:trouser", garmentType: "trouser" },
  ],
});
const shirtCalculated = shirtTrouserPlan.requirements.find(
  (requirement) =>
    requirement.garmentKey === "base:shirt" &&
    requirement.inputSource === "calculated_average_factor" &&
    requirement.averageFactor !== null,
);
const trouserCalculated = shirtTrouserPlan.requirements.find(
  (requirement) =>
    requirement.garmentKey === "base:trouser" &&
    requirement.inputSource === "calculated_average_factor" &&
    requirement.averageFactor !== null,
);
assert.ok(shirtCalculated?.averageFactor);
assert.ok(trouserCalculated);
let shirtOnly = createEmptyFutureMeasurementState("high_risk", "cm");
for (const requirement of shirtTrouserPlan.requirements.filter(
  (item) => item.directInput && item.garmentKey === "base:shirt",
)) {
  shirtOnly = setFutureMeasurementInput({
    state: shirtOnly,
    requirement,
    displayValue: requirement.measurementId === "total_height" ? 180 : 90,
  });
}
shirtOnly = reconcileFutureMeasurementState({ state: shirtOnly, plan: shirtTrouserPlan });
nearlyEqual(
  derivedFor(shirtOnly, shirtCalculated)!.valueCm,
  calculateMeasurementFromAverageFactor(180, shirtCalculated.averageFactor),
);
// The shared Total Height fills the trouser estimates too, even before the
// trouser's own required measurements are entered.
nearlyEqual(
  derivedFor(shirtOnly, trouserCalculated)!.valueCm,
  calculateMeasurementFromAverageFactor(180, trouserCalculated.averageFactor!),
);
assert.equal(shirtOnly.calculationStatus, "incomplete");
assert.equal(isTryOnUnlockedByMeasurements(shirtOnly), false);
let bothGarments = shirtOnly;
for (const requirement of shirtTrouserPlan.requirements.filter(
  (item) => item.directInput && item.garmentKey === "base:trouser",
)) {
  bothGarments = setFutureMeasurementInput({
    state: bothGarments,
    requirement,
    displayValue: 90,
  });
}
bothGarments = reconcileFutureMeasurementState({ state: bothGarments, plan: shirtTrouserPlan });
assert.ok(derivedFor(bothGarments, trouserCalculated));
assert.equal(bothGarments.calculationStatus, "complete");
assert.equal(isTryOnUnlockedByMeasurements(bothGarments), true);

console.log("PASS: measurement factor routes, height change, isolation, and summary readiness");
