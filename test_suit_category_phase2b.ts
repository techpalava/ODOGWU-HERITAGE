import assert from "node:assert/strict";
import {
  ALL_MEASUREMENT_DEFINITIONS,
  ALL_MEASUREMENT_PROFILES,
  EXPECTED_MEASUREMENT_SOURCE_MARKER_COUNTS,
  MANUAL_ONLY_MEASUREMENT_DEFINITIONS,
  MANUAL_ONLY_MEASUREMENT_PROFILES,
  MEASUREMENT_DEFINITIONS,
  MEASUREMENT_PROFILELESS_GARMENT_TYPES,
  MEASUREMENT_PROFILES,
  SUIT_JACKET_MANUAL,
  WAISTCOAT_MANUAL,
  getMeasurementProfileField,
  getRequiredMeasurementIdsForRoute,
  type CanonicalMeasurementId,
} from "./src/config/MeasurementBlueprintConfig";
import {
  createEmptyFutureMeasurementState,
  getMeasurementCustomerLabel,
  getMeasurementDefinition,
  getMeasurementProfile,
  getSampleClothGeometry,
  isCriticalRiskSupportedForOccurrence,
  isImplausibleCanonicalMeasurement,
  isMeasurementProfilelessGarmentType,
  isSampleClothOptionalMeasurement,
  planMeasurementRequirements,
  resolveMeasurementProfile,
} from "./src/utils/measurementBlueprint";
import { projectTailoringMeasurementReadout } from "./src/utils/tailoringMeasurementProjection";
import type {
  CustomDetailDemographic,
  FabricGarmentType,
  FutureMeasurementStateV1,
  GarmentTypeStepSelection,
  MeasurementRiskRoute,
} from "./src/types";

// ===========================================================================
// 1. Workbook immutability & SHA-256 integrity
// ===========================================================================
assert.equal(MEASUREMENT_PROFILES.length, 13, "MEASUREMENT_PROFILES must keep 13 workbook entries A–M");
assert.deepEqual(
  MEASUREMENT_PROFILES.map(({ id }) => id),
  ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M"],
  "MEASUREMENT_PROFILES IDs must remain strictly A–M",
);
assert.equal(MEASUREMENT_DEFINITIONS.length, 38, "MEASUREMENT_DEFINITIONS must remain 38 workbook entries");
assert.deepEqual(
  MEASUREMENT_PROFILELESS_GARMENT_TYPES,
  ["agbada", "other"],
  "MEASUREMENT_PROFILELESS_GARMENT_TYPES must contain only agbada and other",
);
assert.equal(isMeasurementProfilelessGarmentType("suit_jacket"), false);
assert.equal(isMeasurementProfilelessGarmentType("waistcoat"), false);
assert.equal(isMeasurementProfilelessGarmentType("crop_blazer"), false);
assert.equal(isMeasurementProfilelessGarmentType("agbada"), true);
assert.equal(isMeasurementProfilelessGarmentType("other"), true);

assert.equal(MANUAL_ONLY_MEASUREMENT_DEFINITIONS.length, 3);
assert.equal(ALL_MEASUREMENT_DEFINITIONS.length, 41);
assert.equal(MANUAL_ONLY_MEASUREMENT_PROFILES.length, 3);
assert.equal(ALL_MEASUREMENT_PROFILES.length, 16);
assert.equal(Object.keys(EXPECTED_MEASUREMENT_SOURCE_MARKER_COUNTS).length, 13);
// ===========================================================================
// 2. Profile mapping: suit_jacket & waistcoat
// ===========================================================================
const SUIT_JACKET_FIELD_IDS: readonly CanonicalMeasurementId[] = [
  "neck_circumference",
  "shoulder_length",
  "chest_bust_circumference",
  "belly_circumference",
  "waist_circumference",
  "hip_circumference",
  "armhole_circumference",
  "bicep_circumference",
  "elbow_circumference",
  "wrist_circumference",
  "sleeve_length_long",
  "suit_jacket_length",
  "total_height",
];

const WAISTCOAT_FIELD_IDS: readonly CanonicalMeasurementId[] = [
  "neck_circumference",
  "shoulder_length",
  "chest_bust_circumference",
  "belly_circumference",
  "waist_circumference",
  "armhole_circumference",
  "waistcoat_length",
  "total_height",
];

assert.equal(SUIT_JACKET_MANUAL.id, "SUIT_JACKET_MANUAL");
assert.equal(SUIT_JACKET_MANUAL.garmentType, "suit_jacket");
assert.equal(SUIT_JACKET_MANUAL.fields.length, 13);
assert.deepEqual(
  SUIT_JACKET_MANUAL.fields.map((f) => f.measurementId),
  SUIT_JACKET_FIELD_IDS,
);
for (const field of SUIT_JACKET_MANUAL.fields) {
  assert.equal(field.sourceRow, 0);
  if (field.measurementId === "suit_jacket_length") {
    assert.equal(field.averageFactor, null);
    assert.equal(field.factorStatus, "missing");
  } else {
    assert.equal(typeof field.averageFactor, "number");
    assert.equal(field.factorStatus, "present");
  }
}

assert.equal(WAISTCOAT_MANUAL.id, "WAISTCOAT_MANUAL");
assert.equal(WAISTCOAT_MANUAL.garmentType, "waistcoat");
assert.equal(WAISTCOAT_MANUAL.fields.length, 8);
assert.deepEqual(
  WAISTCOAT_MANUAL.fields.map((f) => f.measurementId),
  WAISTCOAT_FIELD_IDS,
);
for (const field of WAISTCOAT_MANUAL.fields) {
  assert.equal(field.sourceRow, 0);
  if (field.measurementId === "waistcoat_length") {
    assert.equal(field.averageFactor, null);
    assert.equal(field.factorStatus, "missing");
  } else {
    assert.equal(typeof field.averageFactor, "number");
    assert.equal(field.factorStatus, "present");
  }
}

const demographics: CustomDetailDemographic[] = ["male", "female", "unisex"];
for (const demo of demographics) {
  const jacketGarment = { garmentKey: "base:suit_jacket", garmentType: "suit_jacket" as FabricGarmentType };
  const jacketSelection: GarmentTypeStepSelection = {
    garmentTypes: ["suit_jacket" as any],
    demographic: demo,
    constructionByGarment: {},
  };
  const jacketResolution = resolveMeasurementProfile({ garment: jacketGarment, garmentTypeSelection: jacketSelection });
  assert.equal(jacketResolution.status, "resolved");
  if (jacketResolution.status === "resolved") {
    assert.equal(jacketResolution.profile.id, "SUIT_JACKET_MANUAL");
    assert.equal(jacketResolution.profile.garmentType, "suit_jacket");
    assert.equal(jacketResolution.profile.fields.length, 13);
  }

  const waistcoatGarment = { garmentKey: "base:waistcoat", garmentType: "waistcoat" as FabricGarmentType };
  const waistcoatSelection: GarmentTypeStepSelection = {
    garmentTypes: ["waistcoat" as any],
    demographic: demo,
    constructionByGarment: {},
  };
  const waistcoatResolution = resolveMeasurementProfile({ garment: waistcoatGarment, garmentTypeSelection: waistcoatSelection });
  assert.equal(waistcoatResolution.status, "resolved");
  if (waistcoatResolution.status === "resolved") {
    assert.equal(waistcoatResolution.profile.id, "WAISTCOAT_MANUAL");
    assert.equal(waistcoatResolution.profile.garmentType, "waistcoat");
    assert.equal(waistcoatResolution.profile.fields.length, 8);
  }

  assert.equal(
    isCriticalRiskSupportedForOccurrence({ garment: jacketGarment, garmentTypeSelection: jacketSelection }),
    true,
    "Critical Risk must be supported for suit_jacket across all demographics",
  );
  assert.equal(
    isCriticalRiskSupportedForOccurrence({ garment: waistcoatGarment, garmentTypeSelection: waistcoatSelection }),
    true,
    "Critical Risk must be supported for waistcoat across all demographics",
  );
}

assert.equal(getMeasurementProfile("SUIT_JACKET_MANUAL")?.id, "SUIT_JACKET_MANUAL");
assert.equal(getMeasurementProfile("WAISTCOAT_MANUAL")?.id, "WAISTCOAT_MANUAL");
assert.equal(
  getMeasurementProfileField("SUIT_JACKET_MANUAL", "suit_jacket_length")?.measurementId,
  "suit_jacket_length",
);
assert.equal(
  getMeasurementProfileField("WAISTCOAT_MANUAL", "waistcoat_length")?.measurementId,
  "waistcoat_length",
);
assert.deepEqual(
  getRequiredMeasurementIdsForRoute("SUIT_JACKET_MANUAL", "medium_risk"),
  [
    "shoulder_length",
    "chest_bust_circumference",
    "belly_circumference",
    "waist_circumference",
    "hip_circumference",
    "armhole_circumference",
    "wrist_circumference",
    "suit_jacket_length",
    "total_height",
  ],
);
assert.deepEqual(
  getRequiredMeasurementIdsForRoute("WAISTCOAT_MANUAL", "high_risk"),
  [
    "chest_bust_circumference",
    "belly_circumference",
    "waist_circumference",
    "waistcoat_length",
    "total_height",
  ],
);

// ===========================================================================
// 3. Route planning for single suit pieces
// ===========================================================================
const jacketOccurrences = [{ garmentKey: "base:suit_jacket", garmentType: "suit_jacket" as FabricGarmentType }];
const waistcoatOccurrences = [{ garmentKey: "base:waistcoat", garmentType: "waistcoat" as FabricGarmentType }];
const baseSelection = (type: FabricGarmentType): GarmentTypeStepSelection => ({
  garmentTypes: [type as any],
  demographic: "male",
  constructionByGarment: {},
});

// A. low_risk, medium_risk, high_risk
const manualRoutes: MeasurementRiskRoute[] = ["low_risk", "medium_risk", "high_risk"];
for (const route of manualRoutes) {
  // Suit Jacket
  const jacketPlan = planMeasurementRequirements({
    route,
    garmentTypeSelection: baseSelection("suit_jacket"),
    physicalGarments: jacketOccurrences,
  });
  assert.equal(jacketPlan.requirements.length, 13, `suit_jacket ${route} must have 13 requirements`);
  assert.equal(jacketPlan.diagnostics.length, 0, `suit_jacket ${route} must have 0 diagnostics`);
  if (route === "low_risk") {
    assert.equal(jacketPlan.requirements.every((r) => r.directInput === true), true);
    assert.equal(jacketPlan.requirements.every((r) => r.section === "required"), true);
    assert.equal(jacketPlan.requirements.every((r) => r.inputSource === "route_marker"), true);
    assert.equal(
      jacketPlan.requirements.filter((r) => r.inputSource === "calculated_average_factor").length,
      0,
    );
  } else {
    assert.equal(
      jacketPlan.requirements.some((r) => r.inputSource === "calculated_average_factor"),
      true,
    );
  }

  // Waistcoat
  const waistcoatPlan = planMeasurementRequirements({
    route,
    garmentTypeSelection: baseSelection("waistcoat"),
    physicalGarments: waistcoatOccurrences,
  });
  assert.equal(waistcoatPlan.requirements.length, 8, `waistcoat ${route} must have 8 requirements`);
  assert.equal(waistcoatPlan.diagnostics.length, 0, `waistcoat ${route} must have 0 diagnostics`);
  if (route === "low_risk") {
    assert.equal(waistcoatPlan.requirements.every((r) => r.directInput === true), true);
    assert.equal(waistcoatPlan.requirements.every((r) => r.section === "required"), true);
    assert.equal(waistcoatPlan.requirements.every((r) => r.inputSource === "route_marker"), true);
    assert.equal(
      waistcoatPlan.requirements.filter((r) => r.inputSource === "calculated_average_factor").length,
      0,
    );
  } else {
    assert.equal(
      waistcoatPlan.requirements.some((r) => r.inputSource === "calculated_average_factor"),
      true,
    );
  }
}

// B. sample_cloth
{
  const jacketSamplePlan = planMeasurementRequirements({
    route: "sample_cloth",
    garmentTypeSelection: baseSelection("suit_jacket"),
    physicalGarments: jacketOccurrences,
  });
  assert.equal(jacketSamplePlan.requirements.length, 12);
  const jacketRequired = jacketSamplePlan.requirements.filter((r) => r.section === "required");
  const jacketOptional = jacketSamplePlan.requirements.filter((r) => r.section === "optional");
  assert.equal(jacketRequired.length, 11, "suit_jacket sample_cloth must have 11 required fields");
  assert.equal(jacketOptional.length, 1, "suit_jacket sample_cloth must have 1 optional field (elbow)");
  assert.equal(jacketOptional[0]?.measurementId, "elbow_circumference");
  assert.equal(isSampleClothOptionalMeasurement("elbow_circumference"), true);

  // Geometries
  assert.equal(getSampleClothGeometry("chest_bust_circumference"), "laid_flat_half_width");
  assert.equal(getSampleClothGeometry("waist_circumference"), "laid_flat_half_width");
  assert.equal(getSampleClothGeometry("suit_jacket_length"), "length_or_opening");
  assert.equal(getSampleClothGeometry("sleeve_length_long"), "length_or_opening");
  assert.equal(getSampleClothGeometry("shoulder_length"), "length_or_opening");

  const waistcoatSamplePlan = planMeasurementRequirements({
    route: "sample_cloth",
    garmentTypeSelection: baseSelection("waistcoat"),
    physicalGarments: waistcoatOccurrences,
  });
  assert.equal(waistcoatSamplePlan.requirements.length, 7);
  assert.equal(waistcoatSamplePlan.requirements.filter((r) => r.section === "required").length, 7);
  assert.equal(waistcoatSamplePlan.requirements.filter((r) => r.section === "optional").length, 0);
  assert.equal(getSampleClothGeometry("waistcoat_length"), "length_or_opening");
}

// C. onsite_physical
for (const type of ["suit_jacket", "waistcoat"] as const) {
  const plan = planMeasurementRequirements({
    route: "onsite_physical",
    garmentTypeSelection: baseSelection(type),
    physicalGarments: [{ garmentKey: `base:${type}`, garmentType: type }],
  });
  assert.equal(plan.requirements.length, 0);
  assert.equal(plan.diagnostics.length, 0);
}

// D. critical_risk (Height Only)
{
  const jacketPlan = planMeasurementRequirements({
    route: "critical_risk",
    garmentTypeSelection: baseSelection("suit_jacket"),
    physicalGarments: [{ garmentKey: "base:suit_jacket", garmentType: "suit_jacket" }],
  });
  assert.equal(jacketPlan.criticalRiskSupported, true);
  assert.deepEqual(jacketPlan.criticalRiskBlockingGarmentKeys, []);
  assert.equal(jacketPlan.canCalculate, true);

  const waistcoatPlan = planMeasurementRequirements({
    route: "critical_risk",
    garmentTypeSelection: baseSelection("waistcoat"),
    physicalGarments: [{ garmentKey: "base:waistcoat", garmentType: "waistcoat" }],
  });
  assert.equal(waistcoatPlan.criticalRiskSupported, true);
  assert.deepEqual(waistcoatPlan.criticalRiskBlockingGarmentKeys, []);
  assert.equal(waistcoatPlan.canCalculate, true);
}

// ===========================================================================
// 4. Mixed-order test: 2-Piece Suit & 3-Piece Suit
// ===========================================================================
const trouserConstruction = {
  status: "resolved" as const,
  garmentType: "trouser" as const,
  components: [{
    componentKey: "trouser:trouser_fastening:trouser_rope",
    optionId: "trouser_rope",
    selectionGroup: "trouser_fastening" as const,
    priceCents: 0,
    price: 0,
  }],
  totalPriceCents: 0,
  totalPrice: 0,
};

// 2-Piece Suit: suit_jacket + trouser
{
  const twoPieceSelection: GarmentTypeStepSelection = {
    garmentTypes: ["suit_jacket" as any, "trouser"],
    demographic: "male",
    constructionByGarment: {
      trouser: trouserConstruction,
    },
  };
  const twoPieceGarments = [
    { garmentKey: "base:suit_jacket", garmentType: "suit_jacket" as FabricGarmentType },
    { garmentKey: "base:trouser", garmentType: "trouser" as FabricGarmentType },
  ];

  const midPlan = planMeasurementRequirements({
    route: "medium_risk",
    garmentTypeSelection: twoPieceSelection,
    physicalGarments: twoPieceGarments,
  });
  const jacketReqs = midPlan.requirements.filter((r) => r.garmentKey === "base:suit_jacket");
  const trouserReqs = midPlan.requirements.filter((r) => r.garmentKey === "base:trouser");
  assert.equal(jacketReqs.length, 13, "suit_jacket in 2-piece must have 13 requirements");
  assert.equal(jacketReqs.some((r) => r.inputSource === "calculated_average_factor"), true);

  const trouserCalculated = trouserReqs.filter((r) => r.inputSource === "calculated_average_factor");
  assert.equal(trouserCalculated.length > 0, true, "trouser must have calculated values from Profile I");

  const critPlan = planMeasurementRequirements({
    route: "critical_risk",
    garmentTypeSelection: twoPieceSelection,
    physicalGarments: twoPieceGarments,
  });
  assert.equal(critPlan.criticalRiskSupported, true);
  assert.deepEqual(critPlan.criticalRiskBlockingGarmentKeys, []);
  assert.equal(critPlan.canCalculate, true);
}

// 3-Piece Suit: suit_jacket + waistcoat + trouser
{
  const threePieceSelection: GarmentTypeStepSelection = {
    garmentTypes: ["suit_jacket" as any, "waistcoat" as any, "trouser"],
    demographic: "male",
    constructionByGarment: {
      trouser: trouserConstruction,
    },
  };
  const threePieceGarments = [
    { garmentKey: "base:suit_jacket", garmentType: "suit_jacket" as FabricGarmentType },
    { garmentKey: "base:waistcoat", garmentType: "waistcoat" as FabricGarmentType },
    { garmentKey: "base:trouser", garmentType: "trouser" as FabricGarmentType },
  ];

  for (const route of ["medium_risk", "high_risk"] as const) {
    const plan = planMeasurementRequirements({
      route,
      garmentTypeSelection: threePieceSelection,
      physicalGarments: threePieceGarments,
    });
    const jacketReqs = plan.requirements.filter((r) => r.garmentKey === "base:suit_jacket");
    const waistcoatReqs = plan.requirements.filter((r) => r.garmentKey === "base:waistcoat");
    const trouserReqs = plan.requirements.filter((r) => r.garmentKey === "base:trouser");

    assert.equal(jacketReqs.length, 13, `suit_jacket in 3-piece on ${route} must have 13 requirements`);
    assert.equal(jacketReqs.some((r) => r.inputSource === "calculated_average_factor"), true);
    assert.equal(waistcoatReqs.length, 8, `waistcoat in 3-piece on ${route} must have 8 requirements`);
    assert.equal(waistcoatReqs.some((r) => r.inputSource === "calculated_average_factor"), true);

    const trouserCalculated = trouserReqs.filter((r) => r.inputSource === "calculated_average_factor");
    assert.equal(trouserCalculated.length > 0, true, `trouser on ${route} must have calculated values`);
  }

  const critPlan = planMeasurementRequirements({
    route: "critical_risk",
    garmentTypeSelection: threePieceSelection,
    physicalGarments: threePieceGarments,
  });
  assert.equal(critPlan.criticalRiskSupported, true);
  assert.deepEqual(critPlan.criticalRiskBlockingGarmentKeys, []);
  assert.equal(critPlan.canCalculate, true);
}


// ===========================================================================
// 5. Plausible bounds & wording
// ===========================================================================
assert.equal(isImplausibleCanonicalMeasurement(75, "suit_jacket_length", "finished_garment_preference"), false);
assert.equal(isImplausibleCanonicalMeasurement(50, "suit_jacket_length", "finished_garment_preference"), false);
assert.equal(isImplausibleCanonicalMeasurement(100, "suit_jacket_length", "finished_garment_preference"), false);
assert.equal(isImplausibleCanonicalMeasurement(20, "suit_jacket_length", "finished_garment_preference"), true);
assert.equal(isImplausibleCanonicalMeasurement(150, "suit_jacket_length", "finished_garment_preference"), true);

assert.equal(isImplausibleCanonicalMeasurement(55, "waistcoat_length", "finished_garment_preference"), false);
assert.equal(isImplausibleCanonicalMeasurement(35, "waistcoat_length", "finished_garment_preference"), false);
assert.equal(isImplausibleCanonicalMeasurement(80, "waistcoat_length", "finished_garment_preference"), false);
assert.equal(isImplausibleCanonicalMeasurement(15, "waistcoat_length", "finished_garment_preference"), true);
assert.equal(isImplausibleCanonicalMeasurement(120, "waistcoat_length", "finished_garment_preference"), true);

const jacketDef = getMeasurementDefinition("suit_jacket_length");
assert.equal(jacketDef?.id, "suit_jacket_length");
assert.equal(jacketDef?.customerLabel, "Suit Jacket Length");
assert.equal(jacketDef?.sourceLabel, "Suit Jacket Length");
assert.equal(jacketDef?.kind, "finished_garment_preference");
assert.equal(jacketDef?.scope, "garment");

const waistcoatDef = getMeasurementDefinition("waistcoat_length");
assert.equal(waistcoatDef?.id, "waistcoat_length");
assert.equal(waistcoatDef?.customerLabel, "Waistcoat Length");
assert.equal(waistcoatDef?.sourceLabel, "Waistcoat Length");
assert.equal(waistcoatDef?.kind, "finished_garment_preference");
assert.equal(waistcoatDef?.scope, "garment");

for (const demo of ["male", "female", "unisex", null, undefined]) {
  assert.equal(getMeasurementCustomerLabel("suit_jacket_length", demo), "Suit Jacket Length");
  assert.equal(getMeasurementCustomerLabel("waistcoat_length", demo), "Waistcoat Length");
}

const sampleMeasurementState: FutureMeasurementStateV1 = {
  ...createEmptyFutureMeasurementState("low_risk", "cm"),
  entered: {
    shared: {
      neck_circumference: { valueCm: 40, provenance: "customer_entered" },
      chest_bust_circumference: { valueCm: 100, provenance: "customer_entered" },
    },
    byGarmentKey: {
      "base:suit_jacket": {
        suit_jacket_length: { valueCm: 75, provenance: "customer_entered" },
      },
      "base:waistcoat": {
        waistcoat_length: { valueCm: 55, provenance: "customer_entered" },
      },
    },
  },
};

const readout = projectTailoringMeasurementReadout(
  sampleMeasurementState,
  { "base:suit_jacket": "suit_jacket", "base:waistcoat": "waistcoat" },
  { "base:suit_jacket": "male", "base:waistcoat": "male" },
);
assert.notEqual(readout, null);
if (readout) {
  const suitJacketGarment = readout[0]?.garments.find((g) => g.garmentKey === "base:suit_jacket");
  assert.notEqual(suitJacketGarment, undefined);
  const jacketLen = suitJacketGarment?.values.find((v) => v.measurementId === "suit_jacket_length");
  assert.equal(jacketLen?.label, "Suit Jacket Length");
  assert.equal(jacketLen?.display, "75 cm");

  const waistcoatGarment = readout[0]?.garments.find((g) => g.garmentKey === "base:waistcoat");
  assert.notEqual(waistcoatGarment, undefined);
  const waistcoatLen = waistcoatGarment?.values.find((v) => v.measurementId === "waistcoat_length");
  assert.equal(waistcoatLen?.label, "Waistcoat Length");
  assert.equal(waistcoatLen?.display, "55 cm");
}

const allTextToCheck = [
  jacketDef?.instructions ?? "",
  jacketDef?.customerLabel ?? "",
  waistcoatDef?.instructions ?? "",
  waistcoatDef?.customerLabel ?? "",
  SUIT_JACKET_MANUAL.title,
  SUIT_JACKET_MANUAL.sourceTitle,
  WAISTCOAT_MANUAL.title,
  WAISTCOAT_MANUAL.sourceTitle,
];
for (const text of allTextToCheck) {
  assert.doesNotMatch(text, /kaftan/i, `Text must not contain Kaftan: ${text}`);
  assert.doesNotMatch(text, /knicker/i, `Text must not contain Knicker: ${text}`);
}

console.log("PASS: Suit Category Phase 2B measurement profiles & verification gate");

