import {
  getBaseConstructionForGarmentKey,
  getStep1BaseGarmentSpecs,
  parseBaseGarmentTypeFromKey,
  resolveBasePhysicalGarmentTypeForKey,
} from "./garmentLengthVariant.js";
import {
  ALL_MEASUREMENT_DEFINITIONS,
  ALL_MEASUREMENT_PROFILES,
  MEASUREMENT_BLUEPRINT_VERSION,
  MEASUREMENT_FORMULA_VERSION,
  MEASUREMENT_PROFILELESS_GARMENT_TYPES,
  SQUARE_NECK_OPTION_IDS,
  type AnyMeasurementProfileId,
  type CanonicalMeasurementId,
  type MeasurementDefinition,
  type MeasurementKind,
  type MeasurementProfile,
  type MeasurementProfileField,
  type MeasurementProfileId,
} from "../config/MeasurementBlueprintConfig.js";
import {
  calculateMeasurementFromAverageFactor,
  isManualValueOutsideExpectedRange,
} from "./measurementFactorEngine.js";
import {
  projectAuthoritativePhysicalOccurrences,
  resolveActiveDesignSource,
  resolveAuthoritativePhysicalOrder,
} from "./designSourceState.js";
import { buildEffectiveUploadedJourneyGarmentTypeSelection } from "./uploadedDesignStep1.js";
import {
  getStep1GarmentDisplayLabel,
  type CustomerSelectableGarmentType,
} from "./garmentConstructionPricing.js";
import type {
  AdditionalGarmentConstructionStateV1,
  AiTryOnWorkflowStateV1,
  CustomDetailDemographic,
  CustomDetailOption,
  DesignSource,
  FabricAllocationState,
  FabricGarmentType,
  StyleCategory,
  FutureMeasurementDiagnostic,
  FutureMeasurementEnteredBagV1,
  FutureMeasurementEnteredByRouteV1,
  FutureMeasurementStateV1,
  FutureMeasurementValueV1,
  GarmentScopedCustomDetailsStateV1,
  GarmentTypeStepSelection,
  MeasurementMethodId,
  MeasurementRiskRoute,
  MeasurementUnit,
  Measurements,
  SelectedMeasurementMethod,
  SelectedMeasurementRiskRoute,
} from "../types.js";

const MEASUREMENT_ID_SET = new Set<CanonicalMeasurementId>(
  ALL_MEASUREMENT_DEFINITIONS.map((definition) => definition.id),
);
const PROFILE_BY_ID = new Map<AnyMeasurementProfileId, MeasurementProfile>(
  ALL_MEASUREMENT_PROFILES.map((profile) => [profile.id, profile]),
);
const DEFINITION_BY_ID = new Map<CanonicalMeasurementId, MeasurementDefinition>(
  ALL_MEASUREMENT_DEFINITIONS.map((definition) => [definition.id, definition]),
);
const VALID_ROUTES = new Set<MeasurementRiskRoute>([
  "low_risk",
  "medium_risk",
  "high_risk",
  "critical_risk",
]);
const VALID_METHODS = new Set<MeasurementMethodId>([
  "low_risk",
  "medium_risk",
  "high_risk",
  "critical_risk",
  "sample_cloth",
  "onsite_physical",
]);

export const MEASUREMENT_RISK_ROUTE_ORDER = [
  "low_risk",
  "medium_risk",
  "high_risk",
  "critical_risk",
] as const satisfies ReadonlyArray<MeasurementRiskRoute>;

export const MEASUREMENT_SAMPLE_CLOTH_METHOD = "sample_cloth" as const;
export const MEASUREMENT_SAMPLE_CLOTH_LABEL = "Sample Cloth Measurements";
export const MEASUREMENT_SAMPLE_CLOTH_FORM_TITLE = "Sample Cloth Measurements";
export const MEASUREMENT_SAMPLE_CLOTH_REQUIRED_DESCRIPTION =
  "Measure these on the sample garment.";
export const MEASUREMENT_SAMPLE_CLOTH_CONVERTED_COPY =
  "Laid-flat widths are doubled for production. No extra ease is added — the sample already has the fit you like.";
export const MEASUREMENT_SAMPLE_CLOTH_DESCRIPTION =
  `${MEASUREMENT_SAMPLE_CLOTH_REQUIRED_DESCRIPTION} ${MEASUREMENT_SAMPLE_CLOTH_CONVERTED_COPY}`;
export const MEASUREMENT_SAMPLE_CLOTH_LENGTH_INSTRUCTION =
  "Measure on the sample.";
export const MEASUREMENT_SAMPLE_CLOTH_HALF_WIDTH_INSTRUCTION =
  "Measure across the sample garment laid flat.";
export const SAMPLE_CLOTH_PRODUCTION_SCALE = 2;

export const MEASUREMENT_ONSITE_PHYSICAL_METHOD = "onsite_physical" as const;
export const MEASUREMENT_ONSITE_PHYSICAL_LABEL = "Onsite Physical Measurements";
export const MEASUREMENT_ONSITE_BOOKING_INSTRUCTION =
  "Contact us on WhatsApp within 3 days of placing your order to arrange your measurement appointment. Our team will confirm the time and location.";
export const MEASUREMENT_ONSITE_BOOKING_REASON =
  "So we can keep your tailoring slot and deliver on time.";
export const MEASUREMENT_ONSITE_WHATSAPP_BUTTON_LABEL =
  "Arrange measurements on WhatsApp";
export const MEASUREMENT_ONSITE_ACKNOWLEDGEMENT_LABEL =
  "I understand I need to contact ODOGWU HERITAGE on WhatsApp within 3 days of placing my order to arrange my onsite physical measurement.";
export const MEASUREMENT_ONSITE_ACKNOWLEDGEMENT_REQUIRED_MESSAGE =
  "Confirm the 3-day WhatsApp booking acknowledgement above to continue.";
export const MEASUREMENT_ONSITE_COMPLETE_MESSAGE =
  "Onsite physical measurement confirmed. Contact us on WhatsApp within 3 days of placing your order to arrange your appointment.";
export const MEASUREMENT_ONSITE_INCOMPLETE_MESSAGE =
  "Tick the 3-day WhatsApp booking confirmation above to complete this step.";
export const MEASUREMENT_ONSITE_LIVE_SUMMARY_COMPLETE_DETAIL =
  "Book appointment on WhatsApp within 3 days of placing your order";
export const MEASUREMENT_ONSITE_LIVE_SUMMARY_INCOMPLETE_DETAIL =
  "Confirm 3-day WhatsApp booking requirement";
export const MEASUREMENT_ONSITE_SUMMARY_CONFIRMED_NOTE =
  "3-day WhatsApp booking requirement acknowledged. No online measurements needed.";
export const MEASUREMENT_ONSITE_SUMMARY_UNCONFIRMED_NOTE =
  "3-day WhatsApp booking confirmation required before continuing.";
export const MEASUREMENT_ONSITE_STAFF_METHOD_NOTE =
  "No online measurements submitted — appointment must be confirmed within 3 days via WhatsApp (+31 6 44533190).";

const SAMPLE_CLOTH_OMITTED_IDS = new Set<CanonicalMeasurementId>([
  "total_height",
  "height_head_to_lower_neck",
  "height_lower_neck_to_waist",
  "height_waist_to_feet",
  "head_circumference",
]);

const SAMPLE_CLOTH_OPTIONAL_IDS = new Set<CanonicalMeasurementId>([
  "elbow_circumference",
  "knee_circumference",
  "waist_to_hip_length",
  "waist_to_feet_back_length",
  "under_bust_circumference",
  "shoulder_to_under_bust_length",
]);

const SAMPLE_CLOTH_HALF_WIDTH_IDS = new Set<CanonicalMeasurementId>([
  "chest_bust_circumference",
  "belly_circumference",
  "waist_circumference",
  "hip_circumference",
  "under_bust_circumference",
  "bicep_circumference",
  "elbow_circumference",
  "wrist_circumference",
  "thigh_circumference",
  "knee_circumference",
  "ankle_circumference",
  "skirt_bottom_circumference",
  "armhole_circumference",
]);

const SAMPLE_CLOTH_CUSTOMER_LABELS: Partial<Record<CanonicalMeasurementId, string>> = {
  belly_circumference: "Belly across sample (laid flat)",
  waist_circumference: "Waist across sample (laid flat)",
  hip_circumference: "Hip across sample (laid flat)",
  bicep_circumference: "Bicep across sample (laid flat)",
  elbow_circumference: "Elbow across sample (laid flat)",
  wrist_circumference: "Wrist across sample (laid flat)",
  thigh_circumference: "Thigh across sample (laid flat)",
  knee_circumference: "Knee across sample (laid flat)",
  ankle_circumference: "Ankle across sample (laid flat)",
  skirt_bottom_circumference: "Skirt bottom across sample (laid flat)",
  armhole_circumference: "Armhole across sample (laid flat)",
  neck_circumference: "Neck opening (full inside loop)",
};

export type SampleClothGeometry = "laid_flat_half_width" | "length_or_opening";

export const isSampleClothOmittedMeasurement = (
  measurementId: CanonicalMeasurementId,
): boolean => SAMPLE_CLOTH_OMITTED_IDS.has(measurementId);

export const isSampleClothHalfWidthMeasurement = (
  measurementId: string,
): measurementId is CanonicalMeasurementId =>
  SAMPLE_CLOTH_HALF_WIDTH_IDS.has(measurementId as CanonicalMeasurementId);

export const isSampleClothOptionalMeasurement = (measurementId: CanonicalMeasurementId): boolean => SAMPLE_CLOTH_OPTIONAL_IDS.has(measurementId);

export const getSampleClothGeometry = (
  measurementId: CanonicalMeasurementId,
): SampleClothGeometry | null => {
  if (SAMPLE_CLOTH_OMITTED_IDS.has(measurementId)) return null;
  return SAMPLE_CLOTH_HALF_WIDTH_IDS.has(measurementId)
    ? "laid_flat_half_width"
    : "length_or_opening";
};

/**
 * Chest and under-chest wording follows the Step 1 garment demographic:
 * Male garments say Chest, Female garments say Borst. Unisex, mixed, or
 * unknown keeps both ("Chest / Borst"). Labels only: ids and stored fields
 * keep their bust names.
 */
type DemographicLabels = Readonly<Record<CustomDetailDemographic, string>>;

const DEMOGRAPHIC_BODY_LABELS: Partial<Record<CanonicalMeasurementId, DemographicLabels>> = {
  chest_bust_circumference: {
    male: "Chest Circumference",
    female: "Borst Circumference",
    unisex: "Chest / Borst Circumference",
  },
  under_bust_circumference: {
    male: "Under Chest Circumference",
    female: "Under Borst Circumference",
    unisex: "Under Chest / Borst Circumference",
  },
  shoulder_to_under_bust_length: {
    male: "Shoulder to Under-Chest Length",
    female: "Shoulder to Under-Borst Length",
    unisex: "Shoulder to Under-Chest / Borst Length",
  },
};

const DEMOGRAPHIC_SAMPLE_CLOTH_LABELS: Partial<Record<CanonicalMeasurementId, DemographicLabels>> = {
  chest_bust_circumference: {
    male: "Chest across sample (laid flat)",
    female: "Borst across sample (laid flat)",
    unisex: "Chest / Borst across sample (laid flat)",
  },
  under_bust_circumference: {
    male: "Under Chest across sample (laid flat)",
    female: "Under Borst across sample (laid flat)",
    unisex: "Under Chest / Borst across sample (laid flat)",
  },
};

/** Male or Female when that is the only demographic; otherwise Unisex (the Chest / Borst fallback). */
export const resolveMeasurementLabelDemographic = (
  demographic: unknown,
): CustomDetailDemographic =>
  demographic === "male" || demographic === "female" ? demographic : "unisex";

/** One demographic for a set of garments: shared only when every garment agrees. */
export const resolveMeasurementLabelDemographicForGarments = (
  demographics: readonly unknown[],
): CustomDetailDemographic => {
  const resolved = new Set(demographics.map(resolveMeasurementLabelDemographic));
  return resolved.size === 1 ? [...resolved][0] : "unisex";
};

/** Chest / Borst wording for the chest and under-chest fields; null for every other field. */
export const getDemographicMeasurementCustomerLabel = (
  measurementId: string,
  demographic: unknown,
): string | null =>
  DEMOGRAPHIC_BODY_LABELS[measurementId as CanonicalMeasurementId]?.[
    resolveMeasurementLabelDemographic(demographic)
  ] ?? null;

export const getMeasurementCustomerLabel = (
  measurementId: CanonicalMeasurementId,
  demographic: unknown,
  fallbackLabel?: string,
): string =>
  DEMOGRAPHIC_BODY_LABELS[measurementId]?.[
    resolveMeasurementLabelDemographic(demographic)
  ] ||
  fallbackLabel ||
  DEFINITION_BY_ID.get(measurementId)?.customerLabel ||
  measurementId;

export const getSampleClothCustomerLabel = (
  measurementId: CanonicalMeasurementId,
  fallbackLabel: string,
  demographic?: unknown,
): string =>
  DEMOGRAPHIC_SAMPLE_CLOTH_LABELS[measurementId]?.[
    resolveMeasurementLabelDemographic(demographic)
  ] ||
  SAMPLE_CLOTH_CUSTOMER_LABELS[measurementId] ||
  fallbackLabel;

const labelDefinitionCache = new Map<string, MeasurementDefinition>();

/** The shared definition, with the customer label worded for this demographic. */
const definitionForLabelDemographic = (
  definition: MeasurementDefinition,
  demographic: CustomDetailDemographic,
): MeasurementDefinition => {
  const label = DEMOGRAPHIC_BODY_LABELS[definition.id]?.[demographic];
  if (!label || label === definition.customerLabel) return definition;
  const cacheKey = `${definition.id}:${demographic}`;
  const cached = labelDefinitionCache.get(cacheKey);
  if (cached) return cached;
  const next = { ...definition, customerLabel: label };
  labelDefinitionCache.set(cacheKey, next);
  return next;
};

const SAMPLE_CLOTH_FIELD_INSTRUCTIONS: Partial<Record<CanonicalMeasurementId, string>> = {
  neck_circumference:
    "Measure all the way around the inside of the collar or neckline opening (full loop — not laid flat, not doubled).",
  shoulder_length:
    "Lay flat and measure straight across the back from left shoulder seam to right shoulder seam.",
  chest_bust_circumference:
    "Lay flat and measure straight across from armpit seam to armpit seam (doubled automatically).",
  belly_circumference:
    "Lay flat and measure straight across the mid-section / belly area, edge to edge (doubled automatically).",
  waist_circumference:
    "Lay flat and measure straight across the top waistband, edge to edge (doubled automatically).",
  hip_circumference:
    "Lay flat and measure straight across the widest part of the hip area, edge to edge (doubled automatically).",
  armhole_circumference:
    "Lay flat and measure straight from the top shoulder seam down to the bottom underarm seam (doubled automatically).",
  bicep_circumference:
    "Lay flat and measure across the sleeve width midway between shoulder and elbow (doubled automatically).",
  wrist_circumference:
    "Lay flat and measure across the sleeve cuff opening, edge to edge (doubled automatically).",
  thigh_circumference:
    "Lay flat and measure across the upper leg just below the crotch seam (doubled automatically).",
  ankle_circumference:
    "Lay flat and measure across the trouser hem opening, edge to edge (doubled automatically).",
  skirt_bottom_circumference:
    "Lay flat and measure straight across the bottom hem of the skirt, edge to edge (doubled automatically).",
  shirt_length_standard:
    "Lay flat and measure from the highest shoulder point next to the collar straight down to the bottom hem.",
  shirt_length_long:
    "Lay flat and measure from the highest shoulder point next to the collar straight down to the bottom hem.",
  dress_length_standard:
    "Lay flat and measure from the highest shoulder point next to the collar straight down to the bottom hem.",
  dress_length_long:
    "Lay flat and measure from the highest shoulder point next to the collar straight down to the bottom hem.",
  sleeve_length_short:
    "Lay flat and measure from the top shoulder seam straight down the outer sleeve edge to the hem.",
  sleeve_length_mid:
    "Lay flat and measure from the top shoulder seam straight down the outer sleeve edge to the hem.",
  sleeve_length_long:
    "Lay flat and measure from the top shoulder seam straight down the outer sleeve edge to the cuff.",
  sleeve_length_sleeveless:
    "Measure along the armhole/shoulder finish of the sample garment.",
  waist_to_crotch_depth_length:
    "Lay flat and measure from the top of the waistband straight down to the crotch seam intersection.",
  waist_to_knee_length:
    "Lay flat and measure from the top of the waistband straight down the outer side seam to the bottom hem.",
  waist_to_ankle_length:
    "Lay flat and measure from the top of the waistband straight down the outer side seam to the bottom hem.",
  waist_to_feet_side_length:
    "Lay flat and measure from the top of the waistband straight down the outer side seam to the bottom hem.",
  waist_to_lap_length:
    "Lay flat and measure from the top of the waistband straight down the outer side seam to the bottom hem.",
  square_neck_length:
    "Lay flat and measure straight down from mid-shoulder to the bottom edge of the square neckline.",
  square_neck_width:
    "Lay flat and measure straight across the inner width of the square neckline opening.",
  elbow_circumference:
    "Optional — lay sleeve flat and measure across the elbow area, edge to edge (doubled automatically).",
  knee_circumference:
    "Optional — lay leg flat and measure across the knee area, edge to edge (doubled automatically).",
  waist_to_hip_length:
    "Optional — lay flat and measure from the top of the waistband down to the widest hip line.",
  waist_to_feet_back_length:
    "Optional — lay flat and measure from the back waistband straight down to the hem.",
  under_bust_circumference:
    "Optional — lay flat and measure straight across directly below the chest area, edge to edge (doubled automatically).",
  shoulder_to_under_bust_length:
    "Optional — lay flat and measure from the highest shoulder point down to the seam below the chest area.",
};

export const getSampleClothFieldInstruction = (
  geometry: SampleClothGeometry | undefined,
  measurementId?: CanonicalMeasurementId,
): string => {
  if (measurementId && SAMPLE_CLOTH_FIELD_INSTRUCTIONS[measurementId]) {
    return SAMPLE_CLOTH_FIELD_INSTRUCTIONS[measurementId]!;
  }
  if (geometry === "laid_flat_half_width") {
    return MEASUREMENT_SAMPLE_CLOTH_HALF_WIDTH_INSTRUCTION;
  }
  return MEASUREMENT_SAMPLE_CLOTH_LENGTH_INSTRUCTION;
};

export const getSampleClothProductionEquivalentCm = (valueCm: number): number =>
  valueCm * SAMPLE_CLOTH_PRODUCTION_SCALE;

export const MEASUREMENT_METHOD_ORDER = [
  ...MEASUREMENT_RISK_ROUTE_ORDER,
  MEASUREMENT_SAMPLE_CLOTH_METHOD,
  MEASUREMENT_ONSITE_PHYSICAL_METHOD,
] as const satisfies ReadonlyArray<MeasurementMethodId>;

/**
 * Customer-facing names for the four body-measurement routes (Measurement by
 * Risk Level). The persisted route IDs
 * (`low_risk` … `critical_risk`) are unchanged.
 */
export const MEASUREMENT_RISK_ROUTE_LABELS: Record<MeasurementRiskRoute, string> = {
  low_risk: "Low Risk (Full Measurements)",
  medium_risk: "Medium Risk (Most Measurements)",
  high_risk: "High Risk (Key Measurements)",
  critical_risk: "Critical Risk (Height Only)",
};

/** One-line customer descriptions for each route card on Step 7. */
export const MEASUREMENT_RISK_ROUTE_DESCRIPTIONS: Record<MeasurementRiskRoute, string> = {
  low_risk: "You measure everything for your selected garments. Nothing is calculated from height.",
  medium_risk: "You measure most of the fields. A few are calculated from your Total Height.",
  high_risk: "You measure only a few key fields. Most are calculated from your Total Height.",
  critical_risk: "Provide only your Total Height. All required measurements are calculated automatically.",
};

export const MEASUREMENT_METHOD_LABELS: Record<MeasurementMethodId, string> = {
  ...MEASUREMENT_RISK_ROUTE_LABELS,
  sample_cloth: MEASUREMENT_SAMPLE_CLOTH_LABEL,
  onsite_physical: MEASUREMENT_ONSITE_PHYSICAL_LABEL,
};

/**
 * Staff-facing route names (admin tailoring readouts). Staff keep the original
 * Low / Medium / High / Critical Risk wording.
 */
export const MEASUREMENT_RISK_ROUTE_STAFF_LABELS: Record<MeasurementRiskRoute, string> = {
  low_risk: "Low Risk",
  medium_risk: "Medium Risk",
  high_risk: "High Risk",
  critical_risk: "Critical Risk",
};

export const MEASUREMENT_METHOD_STAFF_LABELS: Record<MeasurementMethodId, string> = {
  ...MEASUREMENT_RISK_ROUTE_STAFF_LABELS,
  sample_cloth: MEASUREMENT_SAMPLE_CLOTH_LABEL,
  onsite_physical: MEASUREMENT_ONSITE_PHYSICAL_LABEL,
};

export const CRITICAL_RISK_AVAILABLE_COPY = MEASUREMENT_RISK_ROUTE_DESCRIPTIONS.critical_risk;
export const CRITICAL_RISK_UNAVAILABLE_COPY =
  "Critical Risk (Height Only) is unavailable for this garment selection because one or more required measurements cannot yet be calculated from height.";

export const criticalRiskUnavailableCopy = (
  garmentLabels: readonly string[],
): string => {
  if (garmentLabels.length === 0) return CRITICAL_RISK_UNAVAILABLE_COPY;
  const list =
    garmentLabels.length === 1
      ? garmentLabels[0]
      : garmentLabels.length === 2
        ? `${garmentLabels[0]} and ${garmentLabels[1]}`
        : `${garmentLabels.slice(0, -1).join(", ")}, and ${garmentLabels[garmentLabels.length - 1]}`;
  const verb = garmentLabels.length === 1 ? "needs" : "need";
  return `Critical Risk (Height Only) is unavailable because ${list} still ${verb} measurements that cannot be calculated from height.`;
};

export const MEASUREMENT_RISK_SELECTION_NOTICE =
  "Choose one measurement option and complete only the measurements shown for your selected method.";

const formatGarmentList = (labels: readonly string[]): string =>
  labels.length === 1
    ? labels[0]!
    : labels.length === 2
      ? `${labels[0]} and ${labels[1]}`
      : `${labels.slice(0, -1).join(", ")}, and ${labels[labels.length - 1]}`;

const AUDIENCE_LABELS: Record<CustomDetailDemographic, string> = {
  male: "Male",
  female: "Female",
  unisex: "Unisex",
};

/**
 * Step 7 warning when the Step 1 audience could not pick these garments'
 * measurement profile, so the standard (unisex) sizing is used instead.
 * Measurement is never blocked by it.
 */
export const measurementAudienceNoticeCopy = (
  notice: MeasurementAudienceNotice,
  garmentLabels: readonly string[],
): string => {
  const list = formatGarmentList(garmentLabels);
  if (notice.kind === "no_audience") {
    return `No audience chosen for ${list}, so we're using our standard sizing. Please check your choice in Step 1.`;
  }
  const one = garmentLabels.length === 1;
  const audience = AUDIENCE_LABELS[notice.audience];
  if (notice.audience === "male") {
    return one
      ? `${list} is usually a women's garment, but this order is set to ${audience}. We'll still measure it using our standard sizing. Please check your choice in Step 1.`
      : `${list} are usually women's garments, but this order is set to ${audience}. We'll still measure them using our standard sizing. Please check your choice in Step 1.`;
  }
  return one
    ? `${list} is not usually made for ${audience}, but this order is set to ${audience}. We'll still measure it using our standard sizing. Please check your choice in Step 1.`
    : `${list} are not usually made for ${audience}, but this order is set to ${audience}. We'll still measure them using our standard sizing. Please check your choice in Step 1.`;
};

const PATH_INPUT_BLOCKING_CODES = new Set<FutureMeasurementDiagnostic["code"]>([
  "required_measurement_missing",
  "invalid_measurement_value",
  "implausible_measurement_value",
  "applicability_unresolved",
  "invalid_state",
  "invalid_measurement_id",
  "invalid_route",
  "invalid_unit",
  "onsite_booking_acknowledgement_required",
]);

const NON_BLOCKING_DIAGNOSTIC_CODES = new Set<FutureMeasurementDiagnostic["code"]>([
  "measurement_range_recheck",
]);

export const isSelectedMeasurementRiskRoute = (
  route: SelectedMeasurementMethod | SelectedMeasurementRiskRoute | undefined,
): route is MeasurementRiskRoute =>
  typeof route === "string" && VALID_ROUTES.has(route as MeasurementRiskRoute);

export const isSampleClothMeasurementMethod = (
  route: SelectedMeasurementMethod | undefined,
): route is typeof MEASUREMENT_SAMPLE_CLOTH_METHOD =>
  route === MEASUREMENT_SAMPLE_CLOTH_METHOD;

export const isOnsitePhysicalMeasurementMethod = (
  route: SelectedMeasurementMethod | undefined,
): route is typeof MEASUREMENT_ONSITE_PHYSICAL_METHOD =>
  route === MEASUREMENT_ONSITE_PHYSICAL_METHOD;

/**
 * Pure check for whether a single-wearer measurement state, multi-wearer order,
 * or raw persisted order/candidate measurement payload uses `onsite_physical`.
 * Never throws on malformed or absent inputs.
 */
export const hasOnsitePhysicalMeasurements = (measurements: unknown): boolean => {
  if (!measurements || typeof measurements !== "object" || Array.isArray(measurements)) {
    return false;
  }
  const record = measurements as Record<string, unknown>;
  if (record.route === MEASUREMENT_ONSITE_PHYSICAL_METHOD) {
    return true;
  }
  if (Array.isArray(record.wearers)) {
    return record.wearers.some((wearer) => {
      if (!wearer || typeof wearer !== "object" || Array.isArray(wearer)) return false;
      const measurement = (wearer as { measurement?: unknown }).measurement;
      return (
        Boolean(measurement) &&
        typeof measurement === "object" &&
        !Array.isArray(measurement) &&
        (measurement as { route?: unknown }).route === MEASUREMENT_ONSITE_PHYSICAL_METHOD
      );
    });
  }
  return false;
};

export const isSelectedMeasurementMethod = (
  route: SelectedMeasurementMethod | undefined,
): route is MeasurementMethodId =>
  typeof route === "string" && VALID_METHODS.has(route as MeasurementMethodId);

export const getMeasurementPlanningRiskRoute = (
  method: MeasurementMethodId,
): MeasurementRiskRoute =>
  isSampleClothMeasurementMethod(method) || isOnsitePhysicalMeasurementMethod(method)
    ? "low_risk"
    : method;
const VALID_UNITS = new Set<MeasurementUnit>(["inch", "cm"]);
const SQUARE_NECK_OPTION_ID_SET = new Set<string>(SQUARE_NECK_OPTION_IDS);

const ALLOWED_MEASUREMENT_PROFILE_IDS_BY_PHYSICAL_GARMENT: Partial<
  Readonly<Record<FabricGarmentType, readonly MeasurementProfileId[]>>
> = {
  kaftan: ["C", "D"],
  long_skirt: ["M"],
  full_length_gown: ["G", "H"],
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));

const stableSerialize = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stableSerialize).join(",")}]`;
  if (isRecord(value)) {
    return `{${Object.entries(value)
      .filter(([, entry]) => entry !== undefined)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entry]) => `${JSON.stringify(key)}:${stableSerialize(entry)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
};

const stableHash = (value: unknown): string => {
  const serialized = stableSerialize(value);
  let hash = 2166136261;
  for (let index = 0; index < serialized.length; index += 1) {
    hash ^= serialized.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
};

const getBaseConstructionOptionIds = (
  selection: GarmentTypeStepSelection,
  garmentKeyOrType: string,
): string[] => {
  const resolution = getBaseConstructionForGarmentKey(
    selection,
    garmentKeyOrType,
  );
  return resolution?.status === "resolved"
    ? resolution.components.map((component) => component.optionId)
    : [];
};

const getOccurrenceConstructionOptionIds = ({
  garment,
  garmentTypeSelection,
  additionalGarmentConstructions,
}: {
  garment: MeasurementPhysicalGarment;
  garmentTypeSelection: GarmentTypeStepSelection;
  additionalGarmentConstructions?: AdditionalGarmentConstructionStateV1;
}): string[] | null => {
  if (garment.garmentKey.startsWith("additional:")) {
    const additionalResolution =
      additionalGarmentConstructions?.byGarmentKey[garment.garmentKey];
    if (!additionalResolution) return null;
    return additionalResolution.status === "resolved"
      ? additionalResolution.components.map((component) => component.optionId)
      : null;
  }
  // A main garment's construction is stored under its Step 1 occurrence key
  // (`base:<type>` or `base:preset:<presetId>`), which stays stable across
  // sibling sleeve selection/deselection and Step 4 length switches.
  return getBaseConstructionOptionIds(
    garmentTypeSelection,
    parseBaseGarmentTypeFromKey(garment.garmentKey)
      ? garment.garmentKey
      : garment.garmentType,
  );
};

export interface MeasurementPhysicalGarment {
  garmentKey: string;
  garmentType: FabricGarmentType;
}

export type MeasurementProfileResolution =
  | {
      status: "resolved";
      garmentKey: string;
      garmentType: FabricGarmentType;
      profile: MeasurementProfile;
      constructionOptionId: string | null;
    }
  | {
      status: "unmapped";
      garmentKey: string;
      garmentType: FabricGarmentType;
      code: "measurement_profile_unmapped";
    }
  | {
      status: "unresolved";
      garmentKey: string;
      garmentType: FabricGarmentType;
      code: "construction_unresolved" | "demographic_ineligible";
    };

export const getMeasurementPhysicalGarments = ({
  garmentTypeSelection,
  physicalOccurrences,
}: {
  garmentTypeSelection: GarmentTypeStepSelection;
  physicalOccurrences?: readonly {
    garmentKey: string;
    garmentType: FabricGarmentType;
  }[];
}): MeasurementPhysicalGarment[] => {
  const source =
    physicalOccurrences && physicalOccurrences.length > 0
      ? physicalOccurrences.map(({ garmentKey, garmentType }) => ({
          garmentKey,
          garmentType,
        }))
      : getStep1BaseGarmentSpecs(garmentTypeSelection).map((spec) => ({
          garmentKey: spec.key,
          garmentType: resolveBasePhysicalGarmentTypeForKey(
            garmentTypeSelection,
            spec.key,
          ),
        }));
  const seen = new Set<string>();
  return source.filter(({ garmentKey }) => {
    if (!garmentKey || seen.has(garmentKey)) return false;
    seen.add(garmentKey);
    return true;
  });
};

export const resolveHydratedMeasurementPhysicalGarments = ({
  garmentTypeSelection,
  designSource,
  selectedStyle,
  confirmedDesignSourceKey,
  normalizedCustomDetailCatalog,
  fabricAllocationState,
  additionalGarmentConstructionState,
}: {
  garmentTypeSelection: GarmentTypeStepSelection;
  designSource?: DesignSource | null;
  selectedStyle?: StyleCategory | null;
  confirmedDesignSourceKey?: string | null;
  normalizedCustomDetailCatalog?: readonly CustomDetailOption[];
  fabricAllocationState?: FabricAllocationState | null;
  additionalGarmentConstructionState?: AdditionalGarmentConstructionStateV1 | null;
}): MeasurementPhysicalGarment[] => {
  const authoritativePhysicalOrder = resolveAuthoritativePhysicalOrder({
    garmentTypeSelection,
    designSource,
    selectedStyle,
    confirmedDesignSourceKey,
    normalizedCustomDetailCatalog,
    fabricAllocationState,
    additionalGarmentConstructionState,
  });
  if (authoritativePhysicalOrder.status === "resolved") {
    return getMeasurementPhysicalGarments({
      garmentTypeSelection:
        authoritativePhysicalOrder.effectiveGarmentTypeSelection,
      physicalOccurrences: authoritativePhysicalOrder.physicalOccurrences,
    });
  }

  const activeSource = resolveActiveDesignSource(designSource, selectedStyle);
  const uploadedCompositionSpecs =
    activeSource?.kind === "uploaded"
      ? activeSource.fabricCapacityComposition
      : null;
  const effectiveGarmentTypeSelection =
    authoritativePhysicalOrder.sourceKind === "uploaded" &&
    uploadedCompositionSpecs
      ? buildEffectiveUploadedJourneyGarmentTypeSelection({
          step1Selection: garmentTypeSelection,
          uploadedComposition: uploadedCompositionSpecs,
          normalizedCustomDetailCatalog: normalizedCustomDetailCatalog || [],
        })
      : garmentTypeSelection;
  const physicalOccurrences = projectAuthoritativePhysicalOccurrences({
    sourceKind: authoritativePhysicalOrder.sourceKind,
    step1GarmentTypeSelection: garmentTypeSelection,
    effectiveGarmentTypeSelection,
    uploadedCompositionSpecs,
    additionalGarmentConstructionState,
  });
  return getMeasurementPhysicalGarments({
    garmentTypeSelection: effectiveGarmentTypeSelection,
    physicalOccurrences,
  });
};

/** Agbada and Other have no measurement profile. */
export const isMeasurementProfilelessGarmentType = (
  garmentType: FabricGarmentType,
): boolean =>
  (MEASUREMENT_PROFILELESS_GARMENT_TYPES as readonly FabricGarmentType[]).includes(
    garmentType,
  );

const getMeasurementProfilesForPhysicalGarment = (
  garmentType: FabricGarmentType,
): readonly MeasurementProfile[] => {
  if (isMeasurementProfilelessGarmentType(garmentType)) {
    return [];
  }
  const measurementFamily =
    garmentType === "kaftan"
      ? "shirt"
      : garmentType === "long_skirt"
        ? "skirt"
        : garmentType === "full_length_gown"
          ? "dress"
          : garmentType;
  const allowedProfileIds =
    ALLOWED_MEASUREMENT_PROFILE_IDS_BY_PHYSICAL_GARMENT[garmentType];
  return ALL_MEASUREMENT_PROFILES.filter(
    (profile) =>
      profile.garmentType === measurementFamily &&
      (!allowedProfileIds || (allowedProfileIds as readonly AnyMeasurementProfileId[]).includes(profile.id)),
  );
};

export interface Step1DemographicMismatch {
  readonly mismatchedGarmentTypes: readonly CustomerSelectableGarmentType[];
  readonly hasUnisexGarments: boolean;
  readonly message: string;
}

/**
 * Advisory Step 1 check: warns (without blocking) only when the customer
 * selects Male alone alongside women's-profile garments (derived directly from
 * MEASUREMENT_PROFILES).
 */
export const resolveStep1DemographicMismatch = (
  selectedGarmentTypes: readonly FabricGarmentType[],
  selectedDemographics: readonly CustomDetailDemographic[],
): Step1DemographicMismatch | null => {
  if (
    selectedDemographics.length !== 1 ||
    selectedDemographics[0] !== "male"
  ) {
    return null;
  }

  const mismatchedGarmentTypes: CustomerSelectableGarmentType[] = [];
  let hasUnisexGarments = false;
  const seen = new Set<FabricGarmentType>();

  for (const garmentType of selectedGarmentTypes) {
    if (seen.has(garmentType)) continue;
    seen.add(garmentType);
    const profiles = getMeasurementProfilesForPhysicalGarment(garmentType);
    if (profiles.length === 0) continue;
    if (profiles.some((profile) => profile.demographics.includes("male"))) {
      hasUnisexGarments = true;
    } else {
      mismatchedGarmentTypes.push(garmentType as CustomerSelectableGarmentType);
    }
  }

  if (mismatchedGarmentTypes.length === 0) {
    return null;
  }

  const labels = mismatchedGarmentTypes.map((garmentType) =>
    getStep1GarmentDisplayLabel(garmentType),
  );
  const labelList = formatGarmentList(labels);
  const isSingle = labels.length === 1;
  const message = isSingle
    ? `${labelList} is usually a women's garment, but you selected Male. If this order is for a woman or a mixed/family group, update your choice below — otherwise we'll still continue using standard sizing.`
    : `${labelList} are usually women's garments, but you selected Male. If this order is for a woman or a mixed/family group, update your choice below — otherwise we'll still continue using standard sizing.`;

  return {
    mismatchedGarmentTypes,
    hasUnisexGarments,
    message,
  };
};

export const resolveMeasurementProfile = ({
  garment,
  garmentTypeSelection,
  additionalGarmentConstructions,
}: {
  garment: MeasurementPhysicalGarment;
  garmentTypeSelection: GarmentTypeStepSelection;
  additionalGarmentConstructions?: AdditionalGarmentConstructionStateV1;
}): MeasurementProfileResolution => {
  const { garmentKey, garmentType } = garment;
  if (isMeasurementProfilelessGarmentType(garmentType)) {
    return { status: "unmapped", garmentKey, garmentType, code: "measurement_profile_unmapped" };
  }
  const demographic = garmentTypeSelection.demographic;
  if (!demographic) {
    return { status: "unresolved", garmentKey, garmentType, code: "demographic_ineligible" };
  }
  const candidates = getMeasurementProfilesForPhysicalGarment(garmentType);
  const eligible = candidates.filter((profile) =>
    profile.demographics.includes(demographic),
  );
  if (eligible.length === 0) {
    return { status: "unresolved", garmentKey, garmentType, code: "demographic_ineligible" };
  }
  const constructionOptionIds = getOccurrenceConstructionOptionIds({
    garment,
    garmentTypeSelection,
    additionalGarmentConstructions,
  });
  if (!constructionOptionIds) {
    return { status: "unresolved", garmentKey, garmentType, code: "construction_unresolved" };
  }
  if (eligible.length === 1 && eligible[0].constructionOptionIds.length === 0) {
    return {
      status: "resolved",
      garmentKey,
      garmentType,
      profile: eligible[0],
      constructionOptionId: constructionOptionIds[0] || null,
    };
  }
  const profile = eligible.find((candidate) =>
    candidate.constructionOptionIds.some((optionId) =>
      constructionOptionIds.includes(optionId),
    ),
  );
  const constructionOptionId = profile?.constructionOptionIds.find((optionId) =>
    constructionOptionIds.includes(optionId),
  );
  return profile
    ? {
        status: "resolved",
        garmentKey,
        garmentType,
        profile,
        constructionOptionId: constructionOptionId || null,
      }
    : { status: "unresolved", garmentKey, garmentType, code: "construction_unresolved" };
};

/** Profile eligibility for one wearer. Does not invent a second measurement engine. */
export const isGarmentMeasurementEligibleForDemographic = ({
  garment,
  garmentTypeSelection,
  demographic,
  additionalGarmentConstructions,
}: {
  garment: MeasurementPhysicalGarment;
  garmentTypeSelection: GarmentTypeStepSelection;
  demographic: GarmentTypeStepSelection["demographic"];
  additionalGarmentConstructions?: AdditionalGarmentConstructionStateV1;
}): boolean => {
  const resolution = resolveMeasurementProfile({
    garment,
    garmentTypeSelection: { ...garmentTypeSelection, demographic },
    additionalGarmentConstructions,
  });
  return !(
    resolution.status === "unresolved" &&
    resolution.code === "demographic_ineligible"
  );
};

export type MeasurementAudienceNotice =
  | { readonly kind: "no_audience"; readonly garmentKeys: readonly string[] }
  | {
      readonly kind: "audience_mismatch";
      readonly audience: CustomDetailDemographic;
      readonly garmentKeys: readonly string[];
    };

/**
 * Which garments are measured with the standard (unisex) blueprint because the
 * Step 1 audience is missing or cannot pick their profile (for example a dress
 * on a Male order). Garments with no profile at all (Agbada / Other) or an
 * unresolved construction are not included: their behaviour is unchanged.
 */
export const resolveMeasurementAudienceNotice = ({
  garments,
  garmentTypeSelection,
  additionalGarmentConstructions,
}: {
  garments: readonly MeasurementPhysicalGarment[];
  garmentTypeSelection: GarmentTypeStepSelection;
  additionalGarmentConstructions?: AdditionalGarmentConstructionStateV1;
}): MeasurementAudienceNotice | null => {
  const measurable = garments.filter(
    (garment) =>
      resolveMeasurementProfile({
        garment,
        garmentTypeSelection: { ...garmentTypeSelection, demographic: "unisex" },
        additionalGarmentConstructions,
      }).status === "resolved",
  );
  const audience = garmentTypeSelection.demographic;
  if (!audience) {
    return measurable.length > 0
      ? { kind: "no_audience", garmentKeys: measurable.map((garment) => garment.garmentKey) }
      : null;
  }
  const mismatched = measurable.filter(
    (garment) =>
      !isGarmentMeasurementEligibleForDemographic({
        garment,
        garmentTypeSelection,
        demographic: audience,
        additionalGarmentConstructions,
      }),
  );
  return mismatched.length > 0
    ? {
        kind: "audience_mismatch",
        audience,
        garmentKeys: mismatched.map((garment) => garment.garmentKey),
      }
    : null;
};

export type MeasurementInputSource =
  | "route_marker"
  | "calculated_average_factor"
  | "optional_manual";

export interface PlannedMeasurementRequirement {
  key: string;
  manualValueKey: string;
  measurementId: CanonicalMeasurementId;
  definition: MeasurementDefinition;
  scope: "shared" | "garment";
  garmentKey: string;
  garmentType: FabricGarmentType;
  profileId: AnyMeasurementProfileId;
  sourceRow: number;
  directInput: boolean;
  section: "required" | "optional";
  inputSource: MeasurementInputSource;
  averageFactor: number | null;
  minFactor: number | null;
  maxFactor: number | null;
  stdFactor: number | null;
  alternativeGroup?: string;
  sampleGeometry?: SampleClothGeometry;
  /** Step 1 demographic used for Chest / Borst wording (labels only). */
  labelDemographic: CustomDetailDemographic;
  /**
   * Presentation only (never on plan requirements): a shared body measurement
   * calculated from height for several garments with the same Average Factor,
   * collapsed to this one row so it shows once, under the shared group.
   */
  sharedPresentation?: true;
}

export interface MeasurementRequirementPlan {
  blueprintVersion: string;
  route: SelectedMeasurementMethod;
  profiles: MeasurementProfileResolution[];
  requirements: PlannedMeasurementRequirement[];
  diagnostics: FutureMeasurementDiagnostic[];
  inputFingerprint: string;
  canCalculate: boolean;
  criticalRiskSupported: boolean;
  criticalRiskBlockingGarmentKeys: readonly string[];
  /**
   * Set by the per-person planner (planPersonMeasurementRequirements): garments
   * measured with the standard sizing because of the Step 1 audience.
   * Presentation only; not part of the input fingerprint.
   */
  audienceNotice?: MeasurementAudienceNotice | null;
}

const presentationBand = (requirement: PlannedMeasurementRequirement): number => {
  if (requirement.measurementId === "total_height") return 0;
  if (requirement.section === "required") return 1;
  if (requirement.inputSource === "calculated_average_factor") return 2;
  return 3;
};

const compareMeasurementRequirementsForPresentation = (
  left: PlannedMeasurementRequirement,
  right: PlannedMeasurementRequirement,
): number => {
  const band = presentationBand(left) - presentationBand(right);
  if (band !== 0) return band;
  const sourceRow = left.sourceRow - right.sourceRow;
  return sourceRow !== 0 ? sourceRow : left.key.localeCompare(right.key);
};

/** True when a presented row belongs in the shared body group, not a garment group. */
export const isSharedPresentationRequirement = (
  requirement: PlannedMeasurementRequirement,
): boolean =>
  requirement.scope === "shared" &&
  (requirement.inputSource !== "calculated_average_factor" ||
    requirement.sharedPresentation === true);

export const projectMeasurementRequirementsForPresentation = ({
  requirements,
  state,
}: {
  requirements: readonly PlannedMeasurementRequirement[];
  state?: FutureMeasurementStateV1;
}): PlannedMeasurementRequirement[] => {
  const ordered = [...requirements].sort((left, right) =>
    left.key.localeCompare(right.key),
  );
  const sharedManual = new Map<string, PlannedMeasurementRequirement>();
  const sharedCalculated = new Map<string, PlannedMeasurementRequirement[]>();
  const projected: PlannedMeasurementRequirement[] = [];
  // A shared body measurement the customer must type for one garment is not
  // also shown as a height estimate for another garment (one field, one row).
  const requiredSharedManualKeys = new Set(
    requirements
      .filter(
        (requirement) =>
          requirement.scope === "shared" &&
          requirement.inputSource !== "calculated_average_factor" &&
          requirement.directInput,
      )
      .map((requirement) => requirement.manualValueKey),
  );

  ordered.forEach((requirement) => {
    if (
      requirement.scope === "shared" &&
      requirement.inputSource !== "calculated_average_factor"
    ) {
      const current = sharedManual.get(requirement.manualValueKey);
      if (!current || (requirement.directInput && !current.directInput)) {
        sharedManual.set(requirement.manualValueKey, requirement);
      }
      return;
    }
    if (
      requirement.inputSource === "calculated_average_factor" &&
      requirement.scope === "shared" &&
      Boolean(
        state?.entered.shared[requirement.measurementId] &&
          Number.isFinite(
            state.entered.shared[requirement.measurementId].valueCm,
          ) &&
          state.entered.shared[requirement.measurementId].valueCm > 0,
      )
    ) {
      return;
    }
    if (
      requirement.inputSource === "calculated_average_factor" &&
      requirement.scope === "shared"
    ) {
      if (requiredSharedManualKeys.has(requirement.manualValueKey)) return;
      const group = sharedCalculated.get(requirement.manualValueKey) || [];
      group.push(requirement);
      sharedCalculated.set(requirement.manualValueKey, group);
      return;
    }
    projected.push(requirement);
  });

  // The same body measurement estimated for several garments (for example
  // Waist for Trousers and Shorts on Height Only) has one value, so it is
  // presented once. Rows with differing factors stay per garment.
  sharedCalculated.forEach((group) => {
    const sameFactor = group.every(
      (requirement) => requirement.averageFactor === group[0]!.averageFactor,
    );
    if (group.length > 1 && sameFactor) {
      projected.push({ ...group[0]!, sharedPresentation: true });
      return;
    }
    projected.push(...group);
  });

  return [...sharedManual.values(), ...projected].sort(
    compareMeasurementRequirementsForPresentation,
  );
};

const getSelectedOptionIds = (
  state: GarmentScopedCustomDetailsStateV1 | undefined,
  garmentKey: string,
): string[] => {
  const groups = state?.selectionsByGarmentKey[garmentKey];
  if (!groups) return [];
  return Object.values(groups).flatMap((selection) =>
    Array.isArray(selection) ? selection : selection ? [selection] : [],
  );
};

const resolveFieldApplicability = ({
  field,
  profile,
  constructionOptionId,
  selectedOptionIds,
}: {
  field: MeasurementProfileField;
  profile: MeasurementProfile;
  constructionOptionId: string | null;
  selectedOptionIds: readonly string[];
}): "include" | "exclude" | "unresolved" => {
  if (field.conditionalRule === "applicability_unresolved") return "unresolved";
  if (field.conditionalRule === "square_neck_option") {
    const neckSelections = selectedOptionIds.filter((optionId) => optionId.startsWith("neck_"));
    if (neckSelections.length === 0) return "unresolved";
    return neckSelections.some((optionId) => SQUARE_NECK_OPTION_ID_SET.has(optionId))
      ? "include"
      : "exclude";
  }
  if (field.alternativeGroup) {
    const selectedAlternative = constructionOptionId
      ? profile.alternativeSelectionByConstructionId?.[constructionOptionId]
      : undefined;
    if (!selectedAlternative) return "unresolved";
    return selectedAlternative === field.measurementId ? "include" : "exclude";
  }
  return "include";
};

/**
 * Critical-only applicability. Dress IF-APPLICABLE / square-neck rows never
 * participate in Critical (null-factor prefs), even when Custom Details prove
 * them — so a U/square neck cannot disable Critical. Unresolved mid/long sleeve
 * groups default to the single factored sibling (long) so B/F/H can calculate
 * from height without collapsing Medium/High one-of choice.
 */
const resolveCriticalFieldApplicability = ({
  field,
  profile,
  constructionOptionId,
  selectedOptionIds,
}: {
  field: MeasurementProfileField;
  profile: MeasurementProfile;
  constructionOptionId: string | null;
  selectedOptionIds: readonly string[];
}): "include" | "exclude" | "unresolved" => {
  if (
    field.conditionalRule === "applicability_unresolved" ||
    field.conditionalRule === "square_neck_option"
  ) {
    return "exclude";
  }
  const applicability = resolveFieldApplicability({
    field,
    profile,
    constructionOptionId,
    selectedOptionIds,
  });
  if (applicability !== "unresolved") return applicability;
  if (!field.alternativeGroup) return "unresolved";
  const siblings = profile.fields.filter(
    (candidate) => candidate.alternativeGroup === field.alternativeGroup,
  );
  const factored = siblings.filter((candidate) => candidate.averageFactor !== null);
  if (factored.length === 1) {
    return factored[0]!.measurementId === field.measurementId ? "include" : "exclude";
  }
  if (factored.length === 2) {
    const hasMid = factored.some((f) => f.measurementId === "sleeve_length_mid");
    const hasLong = factored.some((f) => f.measurementId === "sleeve_length_long");
    if (hasMid && hasLong) {
      // Unresolved mid/long group on Critical Risk defaults to sleeve_length_long
      return field.measurementId === "sleeve_length_long" ? "include" : "exclude";
    }
  }
  return "unresolved";
};

const isCompleteSetField = (field: MeasurementProfileField): boolean =>
  field.directRoutes.includes("low_risk");

/**
 * Xavier (2026-10-19): every measurement without an Average Factor is
 * required, because it cannot be estimated from height. Applies to the
 * Low / Medium / High body-measurement routes. Critical Risk keeps its
 * height-only contract and Sample Cloth measures a garment, not height.
 * One-of sleeve groups keep their existing one-of rule, and square-neck rows
 * stay optional until a U neck is chosen.
 */
const requiresFactorlessMeasurement = ({
  field,
  applicability,
  route,
}: {
  field: MeasurementProfileField;
  applicability: "include" | "exclude" | "unresolved";
  route: SelectedMeasurementMethod;
}): boolean => {
  if (
    route !== "low_risk" &&
    route !== "medium_risk" &&
    route !== "high_risk"
  ) {
    return false;
  }
  if (field.measurementId === "total_height" || field.averageFactor !== null) {
    return false;
  }
  if (!isCompleteSetField(field)) return false;
  if (applicability === "include") return true;
  return (
    applicability === "unresolved" &&
    field.conditionalRule === "applicability_unresolved" &&
    !field.alternativeGroup
  );
};

export const isCriticalRiskCompleteSetCalculable = ({
  profile,
  constructionOptionId,
  selectedOptionIds = [],
}: {
  profile: MeasurementProfile;
  constructionOptionId: string | null;
  selectedOptionIds?: readonly string[];
}): boolean => {
  let hasHeight = false;
  for (const field of profile.fields) {
    if (!isCompleteSetField(field)) continue;
    const applicability = resolveCriticalFieldApplicability({
      field,
      profile,
      constructionOptionId,
      selectedOptionIds,
    });
    if (applicability === "exclude") continue;
    if (applicability === "unresolved") return false;
    if (field.measurementId === "total_height") {
      hasHeight = true;
      continue;
    }
    // Xavier (2026-10-20): a measurement with no Average Factor no longer
    // blocks Height Only. It is asked as a required manual input instead
    // (see the critical_risk branch of planMeasurementRequirements).
  }
  return hasHeight;
};

export const isCriticalRiskSupportedForOccurrence = ({
  garment,
  garmentTypeSelection,
  additionalGarmentConstructions,
  garmentScopedCustomDetails,
}: {
  garment: MeasurementPhysicalGarment;
  garmentTypeSelection: GarmentTypeStepSelection;
  additionalGarmentConstructions?: AdditionalGarmentConstructionStateV1;
  garmentScopedCustomDetails?: GarmentScopedCustomDetailsStateV1;
}): boolean => {
  const resolution = resolveMeasurementProfile({
    garment,
    garmentTypeSelection,
    additionalGarmentConstructions,
  });
  if (resolution.status !== "resolved") return false;
  return isCriticalRiskCompleteSetCalculable({
    profile: resolution.profile,
    constructionOptionId: resolution.constructionOptionId,
    selectedOptionIds: getSelectedOptionIds(
      garmentScopedCustomDetails,
      resolution.garmentKey,
    ),
  });
};

export const isCriticalRiskSupportedForSelection = ({
  garmentTypeSelection,
  physicalGarments,
  additionalGarmentConstructions,
  garmentScopedCustomDetails,
}: {
  garmentTypeSelection: GarmentTypeStepSelection;
  physicalGarments: readonly MeasurementPhysicalGarment[];
  additionalGarmentConstructions?: AdditionalGarmentConstructionStateV1;
  garmentScopedCustomDetails?: GarmentScopedCustomDetailsStateV1;
}): boolean =>
  physicalGarments.length > 0 &&
  physicalGarments.every((garment) =>
    isCriticalRiskSupportedForOccurrence({
      garment,
      garmentTypeSelection,
      additionalGarmentConstructions,
      garmentScopedCustomDetails,
    }),
  );

export const planMeasurementRequirements = ({
  route,
  garmentTypeSelection,
  physicalGarments,
  garmentScopedCustomDetails,
  additionalGarmentConstructions,
}: {
  route: SelectedMeasurementMethod;
  garmentTypeSelection: GarmentTypeStepSelection;
  physicalGarments: readonly MeasurementPhysicalGarment[];
  garmentScopedCustomDetails?: GarmentScopedCustomDetailsStateV1;
  additionalGarmentConstructions?: AdditionalGarmentConstructionStateV1;
}): MeasurementRequirementPlan => {
  const criticalRiskBlockingGarmentKeys = physicalGarments
    .filter(
      (garment) =>
        !isCriticalRiskSupportedForOccurrence({
          garment,
          garmentTypeSelection,
          additionalGarmentConstructions,
          garmentScopedCustomDetails,
        }),
    )
    .map((garment) => garment.garmentKey);
  const criticalRiskSupported =
    physicalGarments.length > 0 && criticalRiskBlockingGarmentKeys.length === 0;
  if (!isSelectedMeasurementMethod(route)) {
    return {
      blueprintVersion: MEASUREMENT_BLUEPRINT_VERSION,
      route: null,
      profiles: [],
      requirements: [],
      diagnostics: [],
      inputFingerprint: `measurement_unresolved_${MEASUREMENT_BLUEPRINT_VERSION}`,
      canCalculate: false,
      criticalRiskSupported,
      criticalRiskBlockingGarmentKeys,
    };
  }
  if (isOnsitePhysicalMeasurementMethod(route)) {
    const fingerprintInput = {
      blueprintVersion: MEASUREMENT_BLUEPRINT_VERSION,
      formulaVersion: MEASUREMENT_FORMULA_VERSION,
      route,
      garmentKeys: physicalGarments
        .map((garment) => `${garment.garmentKey}:${garment.garmentType}`)
        .sort(),
    };
    return {
      blueprintVersion: MEASUREMENT_BLUEPRINT_VERSION,
      route,
      profiles: [],
      requirements: [],
      diagnostics: [],
      inputFingerprint: `measurement_${stableHash(fingerprintInput)}`,
      canCalculate: false,
      criticalRiskSupported,
      criticalRiskBlockingGarmentKeys,
    };
  }
  const planningRoute = getMeasurementPlanningRiskRoute(route);
  const profiles = physicalGarments
    .map((garment) =>
      resolveMeasurementProfile({
        garment,
        garmentTypeSelection,
        additionalGarmentConstructions,
      }),
    )
    .sort((left, right) => left.garmentKey.localeCompare(right.garmentKey));
  const diagnostics: FutureMeasurementDiagnostic[] = [];
  const requirements: PlannedMeasurementRequirement[] = [];
  const labelDemographic = resolveMeasurementLabelDemographic(
    garmentTypeSelection.demographic,
  );
  if (route === "critical_risk" && !criticalRiskSupported) {
    diagnostics.push({
      code: "calculation_configuration_pending",
    });
  }

  profiles.forEach((resolution) => {
    if (route === "critical_risk" && !criticalRiskSupported) return;
    if (resolution.status !== "resolved") {
      diagnostics.push({
        code: resolution.status === "unmapped"
          ? "measurement_profile_unmapped"
          : "applicability_unresolved",
        garmentKey: resolution.garmentKey,
        garmentType: resolution.garmentType,
      });
      return;
    }
    const selectedOptionIds = getSelectedOptionIds(
      garmentScopedCustomDetails,
      resolution.garmentKey,
    );
    resolution.profile.fields.forEach((field) => {
      const applicability = route === "critical_risk"
        ? resolveCriticalFieldApplicability({
            field,
            profile: resolution.profile,
            constructionOptionId: resolution.constructionOptionId,
            selectedOptionIds,
          })
        : resolveFieldApplicability({
            field,
            profile: resolution.profile,
            constructionOptionId: resolution.constructionOptionId,
            selectedOptionIds,
          });
      if (applicability === "exclude") return;
      if (route === "critical_risk") {
        if (!isCompleteSetField(field)) return;
        if (applicability === "unresolved") {
          diagnostics.push({
            code: "calculation_configuration_pending",
            garmentKey: resolution.garmentKey,
            garmentType: resolution.garmentType,
            measurementId: field.measurementId,
            profileId: resolution.profile.id,
          });
          return;
        }
        const baseDefinition = DEFINITION_BY_ID.get(field.measurementId);
        if (!baseDefinition) return;
        const definition = definitionForLabelDemographic(baseDefinition, labelDemographic);
        const isHeight = field.measurementId === "total_height";
        // Factorless rows cannot be calculated from height, so Height Only
        // asks for them as required manual inputs next to Total Height.
        const manualRequired = isHeight || field.averageFactor === null;
        const scope = definition.scope === "shared_body" ? "shared" : "garment";
        requirements.push({
          key: [
            route,
            resolution.garmentKey,
            resolution.profile.id,
            field.measurementId,
          ].join(":"),
          manualValueKey: scope === "shared"
            ? `shared:${field.measurementId}`
            : `${resolution.garmentKey}:${field.measurementId}`,
          measurementId: field.measurementId,
          definition,
          scope,
          garmentKey: resolution.garmentKey,
          garmentType: resolution.garmentType,
          profileId: resolution.profile.id,
          sourceRow: field.sourceRow,
          directInput: manualRequired,
          section: manualRequired ? "required" : "optional",
          inputSource: manualRequired ? "route_marker" : "calculated_average_factor",
          averageFactor: field.averageFactor,
          minFactor: field.minFactor,
          maxFactor: field.maxFactor,
          stdFactor: field.stdFactor,
          labelDemographic,
        });
        return;
      }
      const provenRequiredOnRoute = field.directRoutes.includes(planningRoute);
      // Unproven IF APPLICABLE rows stay optional. Unresolved alternative
      // groups (mid/long sleeve when construction cannot discriminate) stay
      // enterable as a one-of requirement: at least one member, never both
      // independently required, never both omissible — including Medium/High/
      // Critical planning, where sleeve rows are Low-only markers so they would
      // otherwise silently become calculated_average_factor / optional_manual.
      // A measurement with no Average Factor cannot be calculated from height,
      // so on the body-measurement routes it is required instead of optional.
      // Square-neck rows stay optional until the neck choice proves a U neck.
      const requiredBecauseFactorless = requiresFactorlessMeasurement({
        field,
        applicability,
        route,
      });
      const requiredOnRoute = applicability === "unresolved"
        ? requiredBecauseFactorless
        : provenRequiredOnRoute || requiredBecauseFactorless;
      const alternativeOneOf = applicability === "unresolved"
        && Boolean(field.alternativeGroup)
        && (provenRequiredOnRoute || isCompleteSetField(field));
      const baseDefinition = DEFINITION_BY_ID.get(field.measurementId);
      if (!baseDefinition) return;
      const definition = definitionForLabelDemographic(baseDefinition, labelDemographic);
      const sampleGeometry = isSampleClothMeasurementMethod(route)
        ? getSampleClothGeometry(field.measurementId)
        : null;
      if (isSampleClothMeasurementMethod(route) && sampleGeometry === null) {
        return;
      }
      const isSampleClothOptional = isSampleClothMeasurementMethod(route)
        && SAMPLE_CLOTH_OPTIONAL_IDS.has(field.measurementId);
      const inputSource: MeasurementInputSource = isSampleClothOptional
        ? "optional_manual"
        : requiredOnRoute || alternativeOneOf
          ? "route_marker"
          : field.averageFactor === null
            ? "optional_manual"
            : "calculated_average_factor";
      const directInput = isSampleClothOptional ? false : requiredOnRoute;
      const section = isSampleClothOptional
        ? "optional"
        : requiredOnRoute || alternativeOneOf
          ? "required"
          : "optional";
      const scope = definition.scope === "shared_body" ? "shared" : "garment";
      const key = [
        route,
        resolution.garmentKey,
        resolution.profile.id,
        field.measurementId,
      ].join(":");
      const nextRequirement: PlannedMeasurementRequirement = {
        key,
        manualValueKey: scope === "shared"
          ? `shared:${field.measurementId}`
          : `${resolution.garmentKey}:${field.measurementId}`,
        measurementId: field.measurementId,
        definition,
        scope,
        garmentKey: resolution.garmentKey,
        garmentType: resolution.garmentType,
        profileId: resolution.profile.id,
        sourceRow: field.sourceRow,
        directInput,
        section,
        inputSource,
        averageFactor: field.averageFactor,
        minFactor: field.minFactor,
        maxFactor: field.maxFactor,
        stdFactor: field.stdFactor,
        labelDemographic,
        ...(alternativeOneOf ? { alternativeGroup: field.alternativeGroup } : {}),
        ...(sampleGeometry ? { sampleGeometry } : {}),
      };
      requirements.push(nextRequirement);
    });
    const requiresFutureCalculation =
      planningRoute !== "low_risk" &&
      planningRoute !== "critical_risk" &&
      resolution.profile.fields.some(
        (field) =>
          field.directRoutes.includes("low_risk") &&
          !field.directRoutes.includes(planningRoute) &&
          field.averageFactor !== null,
      );
    const hasCanonicalHeightInput = resolution.profile.fields.some(
      (field) =>
        field.measurementId === "total_height" &&
        field.directRoutes.includes(planningRoute),
    );
    if (requiresFutureCalculation && !hasCanonicalHeightInput) {
      diagnostics.push({
        code: "calculation_basis_unresolved",
        garmentKey: resolution.garmentKey,
        garmentType: resolution.garmentType,
        profileId: resolution.profile.id,
      });
    }
  });

  const orderedRequirements = [...requirements].sort((left, right) =>
    left.key.localeCompare(right.key),
  );
  diagnostics.sort((left, right) =>
    [left.code, left.garmentKey || "", left.profileId || "", left.measurementId || ""]
      .join(":")
      .localeCompare(
        [right.code, right.garmentKey || "", right.profileId || "", right.measurementId || ""]
          .join(":"),
      ),
  );
  const fingerprintInput = {
    blueprintVersion: MEASUREMENT_BLUEPRINT_VERSION,
    formulaVersion: MEASUREMENT_FORMULA_VERSION,
    route,
    profiles: profiles.map((resolution) =>
      resolution.status === "resolved"
        ? [resolution.garmentKey, resolution.profile.id, resolution.constructionOptionId]
        : [resolution.garmentKey, resolution.status, resolution.code],
    ),
    requirements: orderedRequirements.map((requirement) => [
      requirement.key,
      requirement.directInput,
      requirement.section,
      requirement.inputSource,
      requirement.alternativeGroup || "",
      requirement.sampleGeometry || "",
      requirement.averageFactor,
      requirement.minFactor,
      requirement.maxFactor,
      requirement.stdFactor,
    ]),
    diagnostics: diagnostics.map((diagnostic) => [
      diagnostic.code,
      diagnostic.garmentKey,
      diagnostic.measurementId,
    ]),
  };
  return {
    blueprintVersion: MEASUREMENT_BLUEPRINT_VERSION,
    route,
    profiles,
    requirements: orderedRequirements,
    diagnostics,
    inputFingerprint: `measurement_${stableHash(fingerprintInput)}`,
    canCalculate:
      route === "medium_risk" ||
      route === "high_risk" ||
      (route === "critical_risk" && criticalRiskSupported),
    criticalRiskSupported,
    criticalRiskBlockingGarmentKeys,
  };
};

/**
 * Demographic used to pick one person's measurement profiles. It is the Step 1
 * Garment Type audience (one picked gender, or "unisex" when several were
 * picked), never a per-person fit. When Step 1 has no audience, or the audience
 * cannot pick a profile for one of these garments (for example a dress on a
 * Male order), the standard "unisex" blueprint is used, which every
 * measurement profile supports.
 */
export const resolveMeasurementPlanningDemographic = ({
  garments,
  garmentTypeSelection,
  additionalGarmentConstructions,
}: {
  garments: readonly MeasurementPhysicalGarment[];
  garmentTypeSelection: GarmentTypeStepSelection;
  additionalGarmentConstructions?: AdditionalGarmentConstructionStateV1;
}): CustomDetailDemographic => {
  const audience = garmentTypeSelection.demographic;
  if (!audience) return "unisex";
  const allResolve = garments.every((garment) =>
    isGarmentMeasurementEligibleForDemographic({
      garment,
      garmentTypeSelection,
      demographic: audience,
      additionalGarmentConstructions,
    }),
  );
  return allResolve ? audience : "unisex";
};

/**
 * The one way to plan the measurements for one person's garments. Step 7
 * (planWearerOrderMeasurements) and mid-order garment removal both use it, so
 * the standard-sizing fallback and its warning can never differ between them.
 */
export const planPersonMeasurementRequirements = ({
  route,
  garmentTypeSelection,
  physicalGarments,
  garmentScopedCustomDetails,
  additionalGarmentConstructions,
}: {
  route: SelectedMeasurementMethod;
  garmentTypeSelection: GarmentTypeStepSelection;
  physicalGarments: readonly MeasurementPhysicalGarment[];
  garmentScopedCustomDetails?: GarmentScopedCustomDetailsStateV1;
  additionalGarmentConstructions?: AdditionalGarmentConstructionStateV1;
}): MeasurementRequirementPlan => {
  const plan = planMeasurementRequirements({
    route,
    garmentTypeSelection: {
      ...garmentTypeSelection,
      demographic: resolveMeasurementPlanningDemographic({
        garments: physicalGarments,
        garmentTypeSelection,
        additionalGarmentConstructions,
      }),
    },
    physicalGarments,
    garmentScopedCustomDetails,
    additionalGarmentConstructions,
  });
  const audienceNotice = resolveMeasurementAudienceNotice({
    garments: physicalGarments,
    garmentTypeSelection,
    additionalGarmentConstructions,
  });
  return audienceNotice ? { ...plan, audienceNotice } : plan;
};

export const inchesToCentimetres = (value: number): number => value * 2.54;
export const centimetresToInches = (value: number): number => value / 2.54;
export const toCanonicalCentimetres = (
  value: number,
  unit: MeasurementUnit,
): number => unit === "inch" ? inchesToCentimetres(value) : value;
export const fromCanonicalCentimetres = (
  valueCm: number,
  unit: MeasurementUnit,
): number => unit === "inch" ? centimetresToInches(valueCm) : valueCm;
export const roundMeasurementDisplayValue = (value: number): number =>
  Math.round(value * 100) / 100;

/** New empty Measurement forms use centimetres. Saved drafts keep their stored unit. */
export const DEFAULT_CUSTOMER_MEASUREMENT_UNIT: MeasurementUnit = "cm";

type MeasurementCmBounds = Readonly<{ minCm: number; maxCm: number }>;

const MEASUREMENT_CM_BOUNDS_BY_ID: Partial<
  Record<CanonicalMeasurementId, MeasurementCmBounds>
> = {
  total_height: { minCm: 40, maxCm: 230 },
  chest_bust_circumference: { minCm: 30, maxCm: 200 },
  suit_jacket_length: { minCm: 50, maxCm: 100 },
  waistcoat_length: { minCm: 35, maxCm: 80 },
};

const MEASUREMENT_CM_BOUNDS_BY_KIND: Record<MeasurementKind, MeasurementCmBounds> = {
  circumference: { minCm: 8, maxCm: 220 },
  vertical_length: { minCm: 4, maxCm: 220 },
  horizontal_length: { minCm: 4, maxCm: 120 },
  total_height: { minCm: 40, maxCm: 230 },
  finished_garment_preference: { minCm: 1, maxCm: 300 },
};

export const getPlausibleMeasurementBoundsCm = (
  measurementId: CanonicalMeasurementId,
  kind: MeasurementKind,
): MeasurementCmBounds =>
  MEASUREMENT_CM_BOUNDS_BY_ID[measurementId] ?? MEASUREMENT_CM_BOUNDS_BY_KIND[kind];

/** Absolute centimetre bounds. Ratio checks alone accept inch-sized numbers typed as inches. */
export const isImplausibleCanonicalMeasurement = (
  valueCm: number,
  measurementId: CanonicalMeasurementId,
  kind: MeasurementKind,
  sampleGeometry?: SampleClothGeometry,
): boolean => {
  if (!Number.isFinite(valueCm) || valueCm <= 0) return false;
  const comparableCm = sampleGeometry === "laid_flat_half_width"
    ? getSampleClothProductionEquivalentCm(valueCm)
    : valueCm;
  const bounds = getPlausibleMeasurementBoundsCm(measurementId, kind);
  return comparableCm < bounds.minCm || comparableCm > bounds.maxCm;
};

export const formatImplausibleMeasurementMessage = (
  measurementId: CanonicalMeasurementId,
  kind: MeasurementKind,
  unit: MeasurementUnit,
  sampleGeometry?: SampleClothGeometry,
): string => {
  const bounds = getPlausibleMeasurementBoundsCm(measurementId, kind);
  const scale = sampleGeometry === "laid_flat_half_width" ? SAMPLE_CLOTH_PRODUCTION_SCALE : 1;
  const min = roundMeasurementDisplayValue(
    fromCanonicalCentimetres(bounds.minCm / scale, unit),
  );
  const max = roundMeasurementDisplayValue(
    fromCanonicalCentimetres(bounds.maxCm / scale, unit),
  );
  const unitWord = unit === "inch" ? "inches" : "centimetres";
  return `This value is outside the plausible range for this measurement (${min}–${max} ${unitWord}). Check the unit, then enter the measurement again.`;
};

const measurementDisplayUnitLabel = (unit: MeasurementUnit): "in" | "cm" =>
  unit === "inch" ? "in" : "cm";

export interface DualUnitMeasurementParts {
  /** Preferred unit (Step 7 unit), e.g. "42 in". */
  readonly preferred: string;
  /** The other unit, e.g. "106.68 cm". */
  readonly alternate: string;
}

/** Preferred and alternate unit text. Both sides are formatted from valueCm. */
export const getDualUnitMeasurementParts = (
  valueCm: number,
  preferredUnit: MeasurementUnit,
): DualUnitMeasurementParts => {
  const alternateUnit: MeasurementUnit = preferredUnit === "inch" ? "cm" : "inch";
  const preferred = roundMeasurementDisplayValue(
    fromCanonicalCentimetres(valueCm, preferredUnit),
  );
  const alternate = roundMeasurementDisplayValue(
    fromCanonicalCentimetres(valueCm, alternateUnit),
  );
  return {
    preferred: `${preferred} ${measurementDisplayUnitLabel(preferredUnit)}`,
    alternate: `${alternate} ${measurementDisplayUnitLabel(alternateUnit)}`,
  };
};

const MEASUREMENT_CHECK_FLAG_DIAGNOSTIC_CODES = new Set<FutureMeasurementDiagnostic["code"]>([
  "measurement_range_recheck",
  "implausible_measurement_value",
]);

/**
 * True when Step 7 already flagged this value as outside its usual range: the
 * non-blocking "Please recheck this measurement." hint (workbook height factors
 * plus MANUAL_RANGE_RECHECK_TOLERANCE) or the absolute plausibility bounds.
 * Shared values (garmentKey null) match any garment, like Step 7 does.
 * Display only; it never changes completion or payment gates.
 */
export const isMeasurementOutsideUsualRange = (
  diagnostics: readonly FutureMeasurementDiagnostic[] | undefined,
  measurementId: string,
  garmentKey: string | null,
): boolean =>
  (diagnostics ?? []).some(
    (diagnostic) =>
      MEASUREMENT_CHECK_FLAG_DIAGNOSTIC_CODES.has(diagnostic.code) &&
      diagnostic.measurementId === measurementId &&
      (garmentKey === null || diagnostic.garmentKey === garmentKey),
  );

/** Preferred unit first, alternate in parentheses. Both sides are formatted from valueCm. */
export const formatDualUnitMeasurementDisplay = (
  valueCm: number,
  preferredUnit: MeasurementUnit,
): string => {
  const { preferred, alternate } = getDualUnitMeasurementParts(valueCm, preferredUnit);
  return `${preferred} (${alternate})`;
};

const createEmptyEnteredBag = (): FutureMeasurementEnteredBagV1 => ({
  shared: {},
  byGarmentKey: {},
});

const createEmptyEnteredByRoute = (): FutureMeasurementEnteredByRouteV1 => ({
  low_risk: createEmptyEnteredBag(),
  medium_risk: createEmptyEnteredBag(),
  high_risk: createEmptyEnteredBag(),
  critical_risk: createEmptyEnteredBag(),
  sample_cloth: createEmptyEnteredBag(),
  onsite_physical: createEmptyEnteredBag(),
});

const createEmptyInvalidKeysByRoute = (): Record<MeasurementMethodId, string[]> => ({
  low_risk: [],
  medium_risk: [],
  high_risk: [],
  critical_risk: [],
  sample_cloth: [],
  onsite_physical: [],
});

export const cloneFutureMeasurementEnteredBag = (
  bag: FutureMeasurementEnteredBagV1 | undefined,
): FutureMeasurementEnteredBagV1 => ({
  shared: { ...(bag?.shared || {}) },
  byGarmentKey: Object.fromEntries(
    Object.entries(bag?.byGarmentKey || {}).map(([key, values]) => [key, { ...values }]),
  ),
});

const cloneEnteredByRoute = (
  byRoute: FutureMeasurementEnteredByRouteV1 | undefined,
): FutureMeasurementEnteredByRouteV1 => ({
  low_risk: cloneFutureMeasurementEnteredBag(byRoute?.low_risk),
  medium_risk: cloneFutureMeasurementEnteredBag(byRoute?.medium_risk),
  high_risk: cloneFutureMeasurementEnteredBag(byRoute?.high_risk),
  critical_risk: cloneFutureMeasurementEnteredBag(byRoute?.critical_risk),
  sample_cloth: cloneFutureMeasurementEnteredBag(byRoute?.sample_cloth),
  onsite_physical: cloneFutureMeasurementEnteredBag(byRoute?.onsite_physical),
});

export const isFutureMeasurementEnteredBagEmpty = (
  bag: FutureMeasurementEnteredBagV1 | undefined,
): boolean =>
  !bag ||
  (Object.keys(bag.shared).length === 0 && Object.keys(bag.byGarmentKey).length === 0);

export const getActiveFutureMeasurementEntered = (
  state: FutureMeasurementStateV1,
): FutureMeasurementEnteredBagV1 => {
  if (!isSelectedMeasurementMethod(state.route)) {
    return createEmptyEnteredBag();
  }
  if (state.enteredByRoute) {
    return cloneFutureMeasurementEnteredBag(state.enteredByRoute[state.route]);
  }
  return cloneFutureMeasurementEnteredBag(state.entered);
};

const ensureEnteredByRoute = (
  state: FutureMeasurementStateV1,
): FutureMeasurementEnteredByRouteV1 => {
  if (state.enteredByRoute) return cloneEnteredByRoute(state.enteredByRoute);
  const next = createEmptyEnteredByRoute();
  if (isSelectedMeasurementMethod(state.route)) {
    next[state.route] = cloneFutureMeasurementEnteredBag(state.entered);
  }
  return next;
};

const ensureInvalidKeysByRoute = (
  state: FutureMeasurementStateV1,
): Record<MeasurementMethodId, string[]> => {
  const next = createEmptyInvalidKeysByRoute();
  if (state.invalidInputKeysByRoute) {
    MEASUREMENT_METHOD_ORDER.forEach((route) => {
      next[route] = [...(state.invalidInputKeysByRoute?.[route] || [])];
    });
    return next;
  }
  if (isSelectedMeasurementMethod(state.route)) {
    next[state.route] = [...state.invalidInputKeys];
  }
  return next;
};

export const createEmptyFutureMeasurementState = (
  route: SelectedMeasurementMethod = null,
  unit: MeasurementUnit = DEFAULT_CUSTOMER_MEASUREMENT_UNIT,
): FutureMeasurementStateV1 => ({
  schemaVersion: 1,
  route,
  unit,
  entered: createEmptyEnteredBag(),
  enteredByRoute: createEmptyEnteredByRoute(),
  derived: { shared: {}, byGarmentKey: {} },
  blueprintVersion: MEASUREMENT_BLUEPRINT_VERSION,
  formulaVersion: MEASUREMENT_FORMULA_VERSION,
  inputFingerprint: "",
  calculationStatus: "incomplete",
  diagnostics: [],
  invalidInputKeys: [],
  invalidInputKeysByRoute: createEmptyInvalidKeysByRoute(),
  onsiteBookingAcknowledged: false,
});

const normalizeValueMap = (
  value: unknown,
  provenance: FutureMeasurementValueV1["provenance"],
): Record<string, FutureMeasurementValueV1> => {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([measurementId, entry]) => {
      if (!MEASUREMENT_ID_SET.has(measurementId as CanonicalMeasurementId) || !isRecord(entry)) return [];
      const valueCm = entry.valueCm;
      return typeof valueCm === "number" && Number.isFinite(valueCm) && valueCm > 0 && entry.provenance === provenance
        ? [[measurementId, { valueCm, provenance }]]
        : [];
    }),
  );
};

const normalizeScopedValueMap = (
  value: unknown,
  provenance: FutureMeasurementValueV1["provenance"],
): Record<string, Record<string, FutureMeasurementValueV1>> => {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([garmentKey, entries]) => {
      if (!garmentKey.trim()) return [];
      const normalized = normalizeValueMap(entries, provenance);
      return Object.keys(normalized).length ? [[garmentKey, normalized]] : [];
    }),
  );
};

const normalizeEnteredBag = (value: unknown): FutureMeasurementEnteredBagV1 => {
  if (!isRecord(value)) return createEmptyEnteredBag();
  return {
    shared: normalizeValueMap(value.shared, "customer_entered"),
    byGarmentKey: normalizeScopedValueMap(value.byGarmentKey, "customer_entered"),
  };
};

export const normalizeFutureMeasurementState = (
  value: unknown,
): FutureMeasurementStateV1 | null => {
  if (!isRecord(value) || value.schemaVersion !== 1) return null;
  const hasSelectedMethod = VALID_METHODS.has(value.route as MeasurementMethodId);
  const hasUnresolvedRoute = value.route === null || value.route === undefined;
  if (!hasSelectedMethod && !hasUnresolvedRoute) return null;
  if (!VALID_UNITS.has(value.unit as MeasurementUnit)) return null;
  if (!isRecord(value.entered) || !isRecord(value.derived)) return null;
  const route = hasSelectedMethod
    ? (value.route as MeasurementMethodId)
    : null;
  const unit = value.unit as MeasurementUnit;
  const legacyEntered = normalizeEnteredBag(value.entered);
  const enteredByRouteSource = isRecord(value.enteredByRoute) ? value.enteredByRoute : null;
  const hasEnteredByRouteField = Boolean(enteredByRouteSource);
  if (
    hasEnteredByRouteField &&
    MEASUREMENT_METHOD_ORDER.some((method) =>
      Object.prototype.hasOwnProperty.call(enteredByRouteSource, method) &&
      enteredByRouteSource![method] != null &&
      !isRecord(enteredByRouteSource![method]),
    )
  ) {
    return null;
  }
  const enteredByRoute = enteredByRouteSource
    ? {
        low_risk: normalizeEnteredBag(enteredByRouteSource.low_risk),
        medium_risk: normalizeEnteredBag(enteredByRouteSource.medium_risk),
        high_risk: normalizeEnteredBag(enteredByRouteSource.high_risk),
        critical_risk: normalizeEnteredBag(enteredByRouteSource.critical_risk),
        sample_cloth: normalizeEnteredBag(enteredByRouteSource.sample_cloth),
        onsite_physical: normalizeEnteredBag(enteredByRouteSource.onsite_physical),
      }
    : createEmptyEnteredByRoute();
  if (!hasEnteredByRouteField && route && !isOnsitePhysicalMeasurementMethod(route)) {
    enteredByRoute[route] = cloneFutureMeasurementEnteredBag(legacyEntered);
  } else if (
    hasEnteredByRouteField &&
    route &&
    !isOnsitePhysicalMeasurementMethod(route) &&
    // Present-but-empty active bags are intentional (e.g. Clear all). Only
    // lift legacy `entered` when that route key was omitted from the map.
    !Object.prototype.hasOwnProperty.call(enteredByRouteSource, route) &&
    !isFutureMeasurementEnteredBagEmpty(legacyEntered)
  ) {
    enteredByRoute[route] = cloneFutureMeasurementEnteredBag(legacyEntered);
  }
  const unassignedEntered = !route && !hasEnteredByRouteField && !isFutureMeasurementEnteredBagEmpty(legacyEntered)
    ? cloneFutureMeasurementEnteredBag(legacyEntered)
    : !route
      ? normalizeEnteredBag(value.unassignedEntered)
      : undefined;
  const entered =
    route && !isOnsitePhysicalMeasurementMethod(route)
      ? cloneFutureMeasurementEnteredBag(enteredByRoute[route])
      : createEmptyEnteredBag();
  const invalidInputKeysByRoute = createEmptyInvalidKeysByRoute();
  const normalizeKeys = (keys: unknown): string[] =>
    Array.isArray(keys)
      ? keys.filter((key): key is string => typeof key === "string" && key.trim().length > 0)
      : [];
  const invalidKeysSource = isRecord(value.invalidInputKeysByRoute)
    ? value.invalidInputKeysByRoute
    : null;
  if (invalidKeysSource) {
    MEASUREMENT_METHOD_ORDER.forEach((riskRoute) => {
      invalidInputKeysByRoute[riskRoute] = normalizeKeys(invalidKeysSource[riskRoute]);
    });
  } else if (route && !isOnsitePhysicalMeasurementMethod(route)) {
    invalidInputKeysByRoute[route] = normalizeKeys(value.invalidInputKeys);
  }
  if (
    Object.prototype.hasOwnProperty.call(value, "onsiteBookingAcknowledged") &&
    value.onsiteBookingAcknowledged !== undefined &&
    typeof value.onsiteBookingAcknowledged !== "boolean"
  ) {
    return null;
  }
  const onsiteBookingAcknowledged = value.onsiteBookingAcknowledged === true;
  const derived = { shared: {}, byGarmentKey: {} };
  return {
    schemaVersion: 1,
    route,
    unit,
    entered,
    enteredByRoute,
    ...(unassignedEntered && !isFutureMeasurementEnteredBagEmpty(unassignedEntered)
      ? { unassignedEntered }
      : {}),
    derived,
    blueprintVersion: MEASUREMENT_BLUEPRINT_VERSION,
    formulaVersion: MEASUREMENT_FORMULA_VERSION,
    inputFingerprint: typeof value.inputFingerprint === "string" ? value.inputFingerprint : "",
    calculationStatus: "incomplete",
    diagnostics: [],
    invalidInputKeys:
      route && !isOnsitePhysicalMeasurementMethod(route)
        ? invalidInputKeysByRoute[route]
        : [],
    invalidInputKeysByRoute,
    onsiteBookingAcknowledged,
    ...(typeof value.activeGarmentKey === "string" && value.activeGarmentKey.trim()
      ? { activeGarmentKey: value.activeGarmentKey }
      : {}),
  };
};

export type FutureMeasurementHydrationResult =
  | { readonly status: "absent" }
  | { readonly status: "valid"; readonly state: FutureMeasurementStateV1 }
  | { readonly status: "invalid"; readonly preservedRaw: unknown };

export const isFutureMeasurementStateV1 = (
  value: unknown,
): value is FutureMeasurementStateV1 =>
  Boolean(value) &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  (value as { schemaVersion?: unknown }).schemaVersion === 1 &&
  "route" in value &&
  "entered" in value &&
  "derived" in value;

export const requireFutureMeasurementStateV1 = (
  value: unknown,
): FutureMeasurementStateV1 => {
  if (!isFutureMeasurementStateV1(value)) {
    throw new Error("Expected a single-wearer measurement document.");
  }
  return value;
};

export const FUTURE_MEASUREMENT_INVALID_HYDRATION_MESSAGE =
  "Your saved measurements could not be loaded. Your saved draft has been kept unchanged.";

export const classifyFutureMeasurementHydration = (
  value: unknown,
): FutureMeasurementHydrationResult => {
  if (value === undefined) return { status: "absent" };
  const state = normalizeFutureMeasurementState(value);
  if (state) return { status: "valid", state };
  return { status: "invalid", preservedRaw: value };
};

export const resolvePersistedFutureMeasurementState = ({
  hydration,
  reconciled,
}: {
  hydration: FutureMeasurementHydrationResult;
  reconciled: FutureMeasurementStateV1;
}): unknown =>
  hydration.status === "invalid" ? hydration.preservedRaw : reconciled;

export const migrateLegacyManualMeasurements = (
  measurements: Measurements,
  sizingMode: "ai" | "manual",
): FutureMeasurementStateV1 | null => {
  if (sizingMode !== "manual") return null;
  const state = createEmptyFutureMeasurementState("low_risk", measurements.unit === "cm" ? "cm" : "inch");
  const legacyMap: Array<[keyof Measurements, CanonicalMeasurementId]> = [
    ["neck", "neck_circumference"],
    ["shoulder", "shoulder_length"],
    ["chest", "chest_bust_circumference"],
    ["waist", "waist_circumference"],
    ["hip", "hip_circumference"],
  ];
  legacyMap.forEach(([legacyKey, measurementId]) => {
    const value = measurements[legacyKey];
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
      state.entered.shared[measurementId] = {
        valueCm: toCanonicalCentimetres(value, state.unit),
        provenance: "customer_entered",
      };
    }
  });
  if (
    typeof measurements.height === "number" &&
    Number.isFinite(measurements.height) &&
    measurements.height > 0
  ) {
    state.entered.shared.total_height = {
      valueCm: measurements.height,
      provenance: "customer_entered",
    };
  }
  if (state.enteredByRoute) {
    state.enteredByRoute.low_risk = cloneFutureMeasurementEnteredBag(state.entered);
  }
  return Object.keys(state.entered.shared).length ? state : null;
};

export const setFutureMeasurementInput = ({
  state,
  requirement,
  displayValue,
}: {
  state: FutureMeasurementStateV1;
  requirement: PlannedMeasurementRequirement;
  displayValue: number | null;
}): FutureMeasurementStateV1 => {
  if (!isSelectedMeasurementMethod(state.route)) return state;
  if (isOnsitePhysicalMeasurementMethod(state.route)) return state;
  if (requirement.inputSource === "calculated_average_factor") return state;
  const enteredByRoute = ensureEnteredByRoute(state);
  const entered = cloneFutureMeasurementEnteredBag(enteredByRoute[state.route]);
  const target = requirement.scope === "shared"
    ? entered.shared
    : (entered.byGarmentKey[requirement.garmentKey || ""] ||= {});
  const invalidInputKeysByRoute = ensureInvalidKeysByRoute(state);
  const invalidInputKeys = invalidInputKeysByRoute[state.route].filter(
    (key) => key !== requirement.key,
  );
  if (displayValue === null) {
    delete target[requirement.measurementId];
  } else if (!Number.isFinite(displayValue) || displayValue <= 0) {
    delete target[requirement.measurementId];
    invalidInputKeys.push(requirement.key);
  } else {
    target[requirement.measurementId] = {
      valueCm: toCanonicalCentimetres(displayValue, state.unit),
      provenance: "customer_entered",
    };
  }
  enteredByRoute[state.route] = entered;
  invalidInputKeysByRoute[state.route] = invalidInputKeys;
  return {
    ...state,
    entered,
    enteredByRoute,
    derived: { shared: {}, byGarmentKey: {} },
    invalidInputKeys,
    invalidInputKeysByRoute,
  };
};

export const setFutureMeasurementUnit = (
  state: FutureMeasurementStateV1,
  unit: MeasurementUnit,
): FutureMeasurementStateV1 => ({
  ...state,
  unit,
  derived: { shared: {}, byGarmentKey: {} },
});

export const setFutureMeasurementRoute = (
  state: FutureMeasurementStateV1,
  route: MeasurementMethodId,
): FutureMeasurementStateV1 => {
  const enteredByRoute = ensureEnteredByRoute(state);
  const invalidInputKeysByRoute = ensureInvalidKeysByRoute(state);
  const onsite = isOnsitePhysicalMeasurementMethod(route);
  return {
    ...state,
    route,
    entered: onsite
      ? createEmptyEnteredBag()
      : cloneFutureMeasurementEnteredBag(enteredByRoute[route]),
    enteredByRoute,
    derived: { shared: {}, byGarmentKey: {} },
    calculationStatus: "incomplete",
    diagnostics: [],
    invalidInputKeys: onsite ? [] : [...invalidInputKeysByRoute[route]],
    invalidInputKeysByRoute,
  };
};

export const setFutureMeasurementOnsiteAcknowledged = (
  state: FutureMeasurementStateV1,
  acknowledged: boolean,
): FutureMeasurementStateV1 => ({
  ...state,
  onsiteBookingAcknowledged: acknowledged,
  calculationStatus: "incomplete",
});

/** Clears only the active method bag. Other routes, route selection, unit, and garment focus stay. */
export const clearActiveFutureMeasurementEntered = (
  state: FutureMeasurementStateV1,
): FutureMeasurementStateV1 => {
  if (!isSelectedMeasurementMethod(state.route)) {
    return state;
  }
  const route = state.route;
  const enteredByRoute = ensureEnteredByRoute(state);
  const invalidInputKeysByRoute = ensureInvalidKeysByRoute(state);
  if (
    isFutureMeasurementEnteredBagEmpty(enteredByRoute[route]) &&
    invalidInputKeysByRoute[route].length === 0 &&
    isFutureMeasurementEnteredBagEmpty(state.entered) &&
    state.invalidInputKeys.length === 0
  ) {
    return state;
  }
  enteredByRoute[route] = createEmptyEnteredBag();
  invalidInputKeysByRoute[route] = [];
  return {
    ...state,
    entered: createEmptyEnteredBag(),
    enteredByRoute,
    derived: { shared: {}, byGarmentKey: {} },
    calculationStatus: "incomplete",
    diagnostics: [],
    invalidInputKeys: [],
    invalidInputKeysByRoute,
  };
};

export const getEnteredMeasurementValue = (
  entered: FutureMeasurementEnteredBagV1,
  requirement: PlannedMeasurementRequirement,
): FutureMeasurementValueV1 | undefined =>
  requirement.scope === "shared"
    ? entered.shared[requirement.measurementId]
    : entered.byGarmentKey[requirement.garmentKey || ""]?.[requirement.measurementId];

const isPositiveMeasurementValue = (
  value: FutureMeasurementValueV1 | undefined,
): value is FutureMeasurementValueV1 =>
  Boolean(value && Number.isFinite(value.valueCm) && value.valueCm > 0);

export const getRequiredAlternativeGroupId = (
  requirement: PlannedMeasurementRequirement,
): string | null =>
  requirement.alternativeGroup &&
  requirement.section === "required" &&
  !requirement.directInput
    ? `${requirement.garmentKey}:${requirement.alternativeGroup}`
    : null;

export const collectRequiredAlternativeGroups = (
  requirements: readonly PlannedMeasurementRequirement[],
): Map<string, PlannedMeasurementRequirement[]> => {
  const groups = new Map<string, PlannedMeasurementRequirement[]>();
  requirements.forEach((requirement) => {
    const groupId = getRequiredAlternativeGroupId(requirement);
    if (!groupId) return;
    const current = groups.get(groupId) || [];
    current.push(requirement);
    groups.set(groupId, current);
  });
  return groups;
};

export const isRequiredAlternativeGroupSatisfied = ({
  members,
  entered,
  invalidInputKeys,
}: {
  members: readonly PlannedMeasurementRequirement[];
  entered: FutureMeasurementEnteredBagV1;
  invalidInputKeys: readonly string[];
}): boolean =>
  members.some((requirement) => {
    const value = getEnteredMeasurementValue(entered, requirement);
    return (
      !invalidInputKeys.includes(requirement.key) &&
      isPositiveMeasurementValue(value) &&
      !isImplausibleCanonicalMeasurement(
        value.valueCm,
        requirement.measurementId,
        requirement.definition.kind,
        requirement.sampleGeometry,
      )
    );
  });

const uniqueDirectInputRequirements = (
  requirements: readonly PlannedMeasurementRequirement[],
): PlannedMeasurementRequirement[] => {
  const byManualValueKey = new Map<string, PlannedMeasurementRequirement>();
  requirements.forEach((requirement) => {
    if (!requirement.directInput) return;
    if (!byManualValueKey.has(requirement.manualValueKey)) {
      byManualValueKey.set(requirement.manualValueKey, requirement);
    }
  });
  return [...byManualValueKey.values()];
};

export const countRequiredMeasurementUnits = (
  requirements: readonly PlannedMeasurementRequirement[],
): number =>
  uniqueDirectInputRequirements(requirements).length +
  collectRequiredAlternativeGroups(requirements).size;

export const countSatisfiedRequiredMeasurementUnits = ({
  requirements,
  entered,
  invalidInputKeys,
}: {
  requirements: readonly PlannedMeasurementRequirement[];
  entered: FutureMeasurementEnteredBagV1;
  invalidInputKeys: readonly string[];
}): number => {
  const individualSatisfied = uniqueDirectInputRequirements(requirements).filter(
    (requirement) => {
      const value = getEnteredMeasurementValue(entered, requirement);
      return (
        !invalidInputKeys.includes(requirement.key) &&
        isPositiveMeasurementValue(value) &&
        !isImplausibleCanonicalMeasurement(
          value.valueCm,
          requirement.measurementId,
          requirement.definition.kind,
          requirement.sampleGeometry,
        )
      );
    },
  ).length;
  const satisfiedGroups = [...collectRequiredAlternativeGroups(requirements).values()]
    .filter((members) => isRequiredAlternativeGroupSatisfied({
      members,
      entered,
      invalidInputKeys,
    }))
    .length;
  return individualSatisfied + satisfiedGroups;
};

export const countRemainingRequiredMeasurementUnits = ({
  requirements,
  entered,
  invalidInputKeys,
}: {
  requirements: readonly PlannedMeasurementRequirement[];
  entered: FutureMeasurementEnteredBagV1;
  invalidInputKeys: readonly string[];
}): number =>
  Math.max(
    0,
    countRequiredMeasurementUnits(requirements) -
      countSatisfiedRequiredMeasurementUnits({
        requirements,
        entered,
        invalidInputKeys,
      }),
  );

export const collectPresentedRequiredMeasurementRequirements = ({
  plan,
  state,
}: {
  plan: MeasurementRequirementPlan;
  state: FutureMeasurementStateV1;
}): PlannedMeasurementRequirement[] =>
  projectMeasurementRequirementsForPresentation({
    requirements: plan.requirements,
    state,
  }).filter((requirement) => requirement.section === "required");

export const countRemainingCustomerRequiredMeasurementUnits = ({
  plan,
  state,
}: {
  plan: MeasurementRequirementPlan;
  state: FutureMeasurementStateV1;
}): number =>
  countRemainingRequiredMeasurementUnits({
    requirements: collectPresentedRequiredMeasurementRequirements({ plan, state }),
    entered: state.entered,
    invalidInputKeys: state.invalidInputKeys,
  });

const getRequirementFactors = (
  requirement: PlannedMeasurementRequirement,
) =>
  requirement.averageFactor !== null &&
  requirement.minFactor !== null &&
  requirement.maxFactor !== null &&
  requirement.stdFactor !== null
    ? {
        averageFactor: requirement.averageFactor,
        minFactor: requirement.minFactor,
        maxFactor: requirement.maxFactor,
        stdFactor: requirement.stdFactor,
      }
    : null;

/**
 * A Total Height can drive height estimates when it is a positive, finite
 * number inside the existing plausible height bounds (40-230 cm). A height
 * typed in the wrong unit (for example 5.9 as centimetres) gives no estimates.
 */
export const isValidHeightForEstimates = (
  height: FutureMeasurementValueV1 | undefined,
): height is FutureMeasurementValueV1 =>
  isPositiveMeasurementValue(height) &&
  !isImplausibleCanonicalMeasurement(height.valueCm, "total_height", "total_height");

export const deriveActiveCalculatedMeasurements = ({
  route,
  entered,
  plan,
  requiredComplete,
}: {
  route: MeasurementMethodId;
  entered: FutureMeasurementEnteredBagV1;
  plan: MeasurementRequirementPlan;
  requiredComplete: boolean;
}): FutureMeasurementStateV1["derived"] => {
  const derived: FutureMeasurementStateV1["derived"] = {
    shared: {},
    byGarmentKey: {},
  };
  if (isOnsitePhysicalMeasurementMethod(route)) return derived;
  if (route === "sample_cloth") {
    if (!requiredComplete) return derived;
    plan.requirements.forEach((requirement) => {
      if (requirement.sampleGeometry !== "laid_flat_half_width") return;
      const enteredValue = getEnteredMeasurementValue(entered, requirement);
      if (!isPositiveMeasurementValue(enteredValue)) return;
      const converted: FutureMeasurementValueV1 = {
        valueCm: getSampleClothProductionEquivalentCm(enteredValue.valueCm),
        provenance: "system_derived",
      };
      if (requirement.scope === "shared") {
        derived.shared[requirement.measurementId] = converted;
        return;
      }
      (derived.byGarmentKey[requirement.garmentKey] ||= {})[requirement.measurementId] =
        converted;
    });
    return derived;
  }
  if (route === "low_risk") return derived;
  const height = entered.shared.total_height;
  // Estimates fill in as soon as a valid Total Height is entered. They no
  // longer wait for the other required measurements; completion still does.
  if (!isValidHeightForEstimates(height)) return derived;
  plan.requirements.forEach((requirement) => {
    if (
      requirement.inputSource !== "calculated_average_factor" ||
      requirement.averageFactor === null
    ) {
      return;
    }
    if (
      requirement.scope === "shared" &&
      isPositiveMeasurementValue(entered.shared[requirement.measurementId])
    ) {
      return;
    }
    const derivedValue: FutureMeasurementValueV1 = {
      valueCm: calculateMeasurementFromAverageFactor(
        height.valueCm,
        requirement.averageFactor,
      ),
      provenance: "calculated_average_factor",
      calculation: {
        route,
        profileId: requirement.profileId,
        garmentKey: requirement.garmentKey,
        measurementId: requirement.measurementId,
        averageFactor: requirement.averageFactor,
      },
    };
    (derived.byGarmentKey[requirement.garmentKey] ||= {})[requirement.measurementId] =
      derivedValue;
  });
  return derived;
};

export const reconcileFutureMeasurementState = ({
  state,
  plan,
}: {
  state: FutureMeasurementStateV1;
  plan: MeasurementRequirementPlan;
}): FutureMeasurementStateV1 => {
  const route = isSelectedMeasurementMethod(state.route)
    ? state.route
    : null;
  const enteredByRoute = ensureEnteredByRoute(state);
  const invalidInputKeysByRoute = ensureInvalidKeysByRoute(state);
  if (!route) {
    return {
      ...state,
      route: null,
      entered: createEmptyEnteredBag(),
      enteredByRoute,
      blueprintVersion: MEASUREMENT_BLUEPRINT_VERSION,
      formulaVersion: MEASUREMENT_FORMULA_VERSION,
      inputFingerprint: plan.inputFingerprint,
      derived: { shared: {}, byGarmentKey: {} },
      calculationStatus: "incomplete",
      diagnostics: [],
      invalidInputKeys: [],
      invalidInputKeysByRoute,
    };
  }
  if (isOnsitePhysicalMeasurementMethod(route)) {
    const acknowledged = state.onsiteBookingAcknowledged === true;
    const diagnostics: FutureMeasurementDiagnostic[] = acknowledged
      ? []
      : [{ code: "onsite_booking_acknowledgement_required" }];
    return {
      ...state,
      route,
      entered: createEmptyEnteredBag(),
      enteredByRoute,
      blueprintVersion: MEASUREMENT_BLUEPRINT_VERSION,
      formulaVersion: MEASUREMENT_FORMULA_VERSION,
      inputFingerprint: plan.inputFingerprint,
      derived: { shared: {}, byGarmentKey: {} },
      calculationStatus: acknowledged ? "complete" : "incomplete",
      diagnostics,
      invalidInputKeys: [],
      invalidInputKeysByRoute,
      onsiteBookingAcknowledged: acknowledged,
    };
  }
  const entered = cloneFutureMeasurementEnteredBag(enteredByRoute[route]);
  if (isSampleClothMeasurementMethod(route)) {
    SAMPLE_CLOTH_OMITTED_IDS.forEach((measurementId) => {
      delete entered.shared[measurementId];
    });
  }
  const diagnostics = [...plan.diagnostics];
  const requiredDirect = plan.requirements.filter((requirement) => requirement.directInput);
  const invalidInputKeys = invalidInputKeysByRoute[route].filter((key) =>
    plan.requirements.some((requirement) => requirement.key === key),
  );
  invalidInputKeysByRoute[route] = invalidInputKeys;
  invalidInputKeys.forEach((key) => {
    const requirement = plan.requirements.find((item) => item.key === key);
    if (!requirement) return;
    diagnostics.push({
      code: "invalid_measurement_value",
      garmentKey: requirement.garmentKey,
      garmentType: requirement.garmentType,
      measurementId: requirement.measurementId,
      profileId: requirement.profileId,
    });
  });
  requiredDirect.forEach((requirement) => {
    const value = getEnteredMeasurementValue(entered, requirement);
    if (!isPositiveMeasurementValue(value)) {
      diagnostics.push({
        code: "required_measurement_missing",
        garmentKey: requirement.garmentKey,
        garmentType: requirement.garmentType,
        measurementId: requirement.measurementId,
        profileId: requirement.profileId,
      });
      return;
    }
    const heightValue = entered.shared.total_height?.valueCm;
    if (
      !isSampleClothMeasurementMethod(route) &&
      heightValue &&
      Number.isFinite(heightValue) &&
      heightValue > 0 &&
      isManualValueOutsideExpectedRange({
        value: value.valueCm,
        heightValue,
        factors: getRequirementFactors(requirement),
      })
    ) {
      diagnostics.push({
        code: "measurement_range_recheck",
        garmentKey: requirement.garmentKey,
        garmentType: requirement.garmentType,
        measurementId: requirement.measurementId,
        profileId: requirement.profileId,
      });
    }
  });
  plan.requirements.forEach((requirement) => {
    if (requirement.inputSource === "calculated_average_factor") return;
    const value = getEnteredMeasurementValue(entered, requirement);
    if (!isPositiveMeasurementValue(value)) return;
    if (
      !isImplausibleCanonicalMeasurement(
        value.valueCm,
        requirement.measurementId,
        requirement.definition.kind,
        requirement.sampleGeometry,
      )
    ) {
      return;
    }
    diagnostics.push({
      code: "implausible_measurement_value",
      garmentKey: requirement.garmentKey,
      garmentType: requirement.garmentType,
      measurementId: requirement.measurementId,
      profileId: requirement.profileId,
    });
  });
  collectRequiredAlternativeGroups(plan.requirements).forEach((members) => {
    if (isRequiredAlternativeGroupSatisfied({
      members,
      entered,
      invalidInputKeys,
    })) return;
    const representative = members[0];
    if (!representative) return;
    diagnostics.push({
      code: "required_measurement_missing",
      garmentKey: representative.garmentKey,
      garmentType: representative.garmentType,
      profileId: representative.profileId,
    });
  });
  plan.requirements
    .filter((requirement) => requirement.inputSource === "calculated_average_factor")
    .forEach((requirement) => {
      const hasCompatibleManualRequirement = plan.requirements.some(
        (candidate) =>
          candidate.manualValueKey === requirement.manualValueKey &&
          candidate.inputSource !== "calculated_average_factor",
      );
      if (hasCompatibleManualRequirement) return;
      if (requirement.scope === "shared") {
        delete entered.shared[requirement.measurementId];
        return;
      }
      const garmentKey = requirement.garmentKey || "";
      if (entered.byGarmentKey[garmentKey]) {
        delete entered.byGarmentKey[garmentKey][requirement.measurementId];
      }
    });
  const blockingDiagnostics = diagnostics.filter(
    (diagnostic) => !NON_BLOCKING_DIAGNOSTIC_CODES.has(diagnostic.code),
  );
  const profileMappingPending = blockingDiagnostics.some(
    (diagnostic) => diagnostic.code === "measurement_profile_unmapped",
  );
  const invalid = blockingDiagnostics.some(
    (diagnostic) =>
      diagnostic.code === "invalid_measurement_value" ||
      diagnostic.code === "implausible_measurement_value" ||
      diagnostic.code === "invalid_state" ||
      diagnostic.code === "invalid_measurement_id",
  );
  const requiredValuesComplete = requiredDirect.every((requirement) =>
    isPositiveMeasurementValue(getEnteredMeasurementValue(entered, requirement)),
  );
  const complete = blockingDiagnostics.length === 0;
  const derived = deriveActiveCalculatedMeasurements({
    route,
    entered,
    plan,
    requiredComplete: requiredValuesComplete,
  });
  return {
    ...state,
    route,
    entered,
    enteredByRoute: {
      ...enteredByRoute,
      [route]: cloneFutureMeasurementEnteredBag(entered),
    },
    blueprintVersion: MEASUREMENT_BLUEPRINT_VERSION,
    formulaVersion: MEASUREMENT_FORMULA_VERSION,
    inputFingerprint: plan.inputFingerprint,
    derived,
    calculationStatus: invalid
      ? "invalid"
      : profileMappingPending
        ? "profile_mapping_pending"
        : complete
          ? "complete"
          : "incomplete",
    diagnostics,
    invalidInputKeys,
    invalidInputKeysByRoute,
  };
};

/**
 * Order-level AI Try-on gate for Summary.
 * True when this order's Try-on workflow is completed or skipped.
 * One wearer's successful preview, or a skip for the order, is enough.
 * This is not "every wearer has a preview": other wearers may still
 * generate within the shared try limit. Measurement is not gated on this.
 */
export const isOrderAiTryOnFinishedForSummary = (
  workflow: AiTryOnWorkflowStateV1,
): boolean => workflow.status === "completed" || workflow.status === "skipped";

export const isFutureMeasurementSelectedPathInputComplete = (
  state: FutureMeasurementStateV1 | null | undefined,
): boolean => {
  if (!state || !isSelectedMeasurementMethod(state.route)) return false;
  return !state.diagnostics.some((diagnostic) =>
    PATH_INPUT_BLOCKING_CODES.has(diagnostic.code),
  );
};

export const isFutureMeasurementStageComplete = (
  state: FutureMeasurementStateV1 | null | undefined,
): boolean =>
  Boolean(
    isSelectedMeasurementMethod(state?.route) &&
      state?.calculationStatus === "complete",
  );

/**
 * This measurement state is complete, so AI Try-on may be entered.
 * Summary still waits for the order-level Try-on workflow as well
 * (completed or skipped). Completeness here does not unlock Summary alone.
 */
export const isTryOnUnlockedByMeasurements = (
  state: FutureMeasurementStateV1 | null | undefined,
): boolean =>
  Boolean(
    isSelectedMeasurementMethod(state?.route) &&
      state?.calculationStatus === "complete",
  );

/** Customer-facing Measurement status when Continue is still locked. */
export type MeasurementStepProgressPresentation = {
  readonly statusLabel: string | null;
  readonly statusMessage: string;
  readonly blockedByAssignment: boolean;
  readonly blockedByProfileSetup: boolean;
};

export type MeasurementGarmentChipKind =
  | "assignment"
  | "profile"
  | "remaining"
  | "shared"
  | "done";

export type MeasurementGarmentChipState = {
  readonly garmentKey: string;
  readonly kind: MeasurementGarmentChipKind;
  readonly remainingCount: number;
};

export type MeasurementGarmentChipProjection = {
  readonly chips: readonly MeasurementGarmentChipState[];
  readonly sharedRemainingCount: number;
  readonly nextIncompleteGarmentKey: string | null;
};

/**
 * Per-garment chip progress for the Measurement picker. Shared required units
 * are counted once separately so they do not mark every garment incomplete.
 * Garment-specific complete + shared still open → kind "shared" (not Done).
 */
export const projectMeasurementGarmentChipStates = ({
  garmentKeys,
  requiredRequirements,
  state,
  unassignedGarmentKeys = [],
  profilePendingGarmentKeys = [],
}: {
  garmentKeys: readonly string[];
  requiredRequirements: readonly PlannedMeasurementRequirement[];
  state: FutureMeasurementStateV1;
  unassignedGarmentKeys?: readonly string[];
  profilePendingGarmentKeys?: readonly string[];
}): MeasurementGarmentChipProjection => {
  const unassigned = new Set(unassignedGarmentKeys);
  const profilePending = new Set(profilePendingGarmentKeys);
  const sharedRequired = requiredRequirements.filter(
    (requirement) =>
      requirement.scope === "shared" &&
      requirement.inputSource !== "calculated_average_factor",
  );
  const sharedRemainingCount = countRemainingRequiredMeasurementUnits({
    requirements: sharedRequired,
    entered: state.entered,
    invalidInputKeys: state.invalidInputKeys,
  });
  const chips = garmentKeys.map((garmentKey): MeasurementGarmentChipState => {
    if (unassigned.has(garmentKey)) {
      return { garmentKey, kind: "assignment", remainingCount: 0 };
    }
    if (profilePending.has(garmentKey)) {
      return { garmentKey, kind: "profile", remainingCount: 0 };
    }
    const garmentSpecific = requiredRequirements.filter(
      (requirement) =>
        requirement.garmentKey === garmentKey &&
        requirement.scope !== "shared",
    );
    const remainingCount = countRemainingRequiredMeasurementUnits({
      requirements: garmentSpecific,
      entered: state.entered,
      invalidInputKeys: state.invalidInputKeys,
    });
    if (remainingCount > 0) {
      return { garmentKey, kind: "remaining", remainingCount };
    }
    if (sharedRemainingCount > 0) {
      return { garmentKey, kind: "shared", remainingCount: 0 };
    }
    return { garmentKey, kind: "done", remainingCount: 0 };
  });
  const nextIncompleteGarmentKey =
    chips.find((chip) => chip.kind === "remaining")?.garmentKey ??
    (sharedRemainingCount > 0
      ? chips.find((chip) => chip.kind === "shared")?.garmentKey ?? null
      : null);
  return { chips, sharedRemainingCount, nextIncompleteGarmentKey };
};

/**
 * Pure status copy for the Measurement step. Distinguishes wearer assignment
 * gaps from true profile-setup failures and never claims "saved" while the
 * order-wide Continue gate is still locked.
 */
export const projectMeasurementStepProgressPresentation = ({
  selectedMethod,
  sampleSelected,
  criticalRiskUnavailable,
  criticalRiskBlockMessage,
  activeWearerComplete,
  orderComplete,
  unassignedLabels,
  profilePendingLabels,
  remainingManualInputCount,
  nextIncompleteGarmentLabel = null,
  otherWearerIncompleteLabels = [],
  emptyWearerLabels = [],
  fitConflictMessage = null,
  riskSelectionNotice,
  sampleFormTitle,
}: {
  selectedMethod: MeasurementMethodId | null;
  sampleSelected: boolean;
  criticalRiskUnavailable: boolean;
  criticalRiskBlockMessage: string;
  activeWearerComplete: boolean;
  orderComplete: boolean;
  unassignedLabels: readonly string[];
  profilePendingLabels: readonly string[];
  remainingManualInputCount: number;
  nextIncompleteGarmentLabel?: string | null;
  otherWearerIncompleteLabels?: readonly string[];
  emptyWearerLabels?: readonly string[];
  /**
   * Garments a person's selected Measurement fit cannot wear. Fixed here on
   * Measurement (change the fit / reassign / add a person), never in earlier steps.
   */
  fitConflictMessage?: string | null;
  riskSelectionNotice: string;
  sampleFormTitle: string;
}): MeasurementStepProgressPresentation => {
  if (!selectedMethod) {
    return {
      statusLabel: null,
      statusMessage: riskSelectionNotice,
      blockedByAssignment: false,
      blockedByProfileSetup: false,
    };
  }
  if (criticalRiskUnavailable) {
    return {
      statusLabel: "Setup pending",
      statusMessage: criticalRiskBlockMessage,
      blockedByAssignment: false,
      blockedByProfileSetup: true,
    };
  }
  if (orderComplete) {
    return {
      statusLabel: sampleSelected ? sampleFormTitle : "Complete",
      statusMessage: isOnsitePhysicalMeasurementMethod(selectedMethod)
        ? MEASUREMENT_ONSITE_COMPLETE_MESSAGE
        : "All required measurements are saved.",
      blockedByAssignment: false,
      blockedByProfileSetup: false,
    };
  }
  if (unassignedLabels.length > 0) {
    const list = unassignedLabels.join(", ");
    return {
      statusLabel: "Assignment needed",
      statusMessage:
        unassignedLabels.length === 1
          ? `Assign ${list} to a person before Summary unlocks.`
          : `Assign these garments to a person before Summary unlocks: ${list}.`,
      blockedByAssignment: true,
      blockedByProfileSetup: false,
    };
  }
  if (fitConflictMessage) {
    return {
      statusLabel: "Fit conflict",
      statusMessage: fitConflictMessage,
      blockedByAssignment: true,
      blockedByProfileSetup: false,
    };
  }
  if (profilePendingLabels.length > 0) {
    const list = profilePendingLabels.join(", ");
    return {
      statusLabel: "Setup pending",
      statusMessage:
        `${list} still need measurement setup for this profile, so Summary stays locked. Change or remove ${
          profilePendingLabels.length === 1 ? "this garment" : "these garments"
        } in earlier steps to continue.`,
      blockedByAssignment: false,
      blockedByProfileSetup: true,
    };
  }
  if (remainingManualInputCount > 0) {
    const base = `${remainingManualInputCount} required measurement${
      remainingManualInputCount === 1 ? " remains" : "s remain"
    }`;
    return {
      statusLabel: sampleSelected ? sampleFormTitle : "Incomplete",
      statusMessage: nextIncompleteGarmentLabel
        ? `${base} for ${nextIncompleteGarmentLabel}.`
        : `${base}.`,
      blockedByAssignment: false,
      blockedByProfileSetup: false,
    };
  }
  if (activeWearerComplete) {
    if (emptyWearerLabels.length > 0) {
      const list = emptyWearerLabels.join(", ");
      return {
        statusLabel: "Assignment needed",
        statusMessage:
          emptyWearerLabels.length === 1
            ? `Assign garments to ${list}, or remove this person, before Summary unlocks.`
            : `Assign garments to these people, or remove them, before Summary unlocks: ${list}.`,
        blockedByAssignment: true,
        blockedByProfileSetup: false,
      };
    }
    if (otherWearerIncompleteLabels.length > 0) {
      const list = otherWearerIncompleteLabels.join(", ");
      return {
        statusLabel: "Incomplete",
        statusMessage:
          otherWearerIncompleteLabels.length === 1
            ? `Finish measurements for ${list} before Summary unlocks.`
            : `Finish measurements for these people before Summary unlocks: ${list}.`,
        blockedByAssignment: false,
        blockedByProfileSetup: false,
      };
    }
    return {
      statusLabel: "Incomplete",
      statusMessage:
        "Finish measurements for every person and garment before Summary unlocks.",
      blockedByAssignment: false,
      blockedByProfileSetup: false,
    };
  }
  if (isOnsitePhysicalMeasurementMethod(selectedMethod)) {
    return {
      statusLabel: "Incomplete",
      statusMessage: MEASUREMENT_ONSITE_INCOMPLETE_MESSAGE,
      blockedByAssignment: false,
      blockedByProfileSetup: false,
    };
  }
  return {
    statusLabel: sampleSelected ? sampleFormTitle : "Incomplete",
    statusMessage: "Review the measurements shown below before this step can be completed.",
    blockedByAssignment: false,
    blockedByProfileSetup: false,
  };
};

const omitUnassignedEntered = (
  state: FutureMeasurementStateV1,
): Omit<FutureMeasurementStateV1, "unassignedEntered"> => {
  const { unassignedEntered, ...rest } = state;
  void unassignedEntered;
  return rest;
};

const cloneEnteredMap = (
  value: Record<string, FutureMeasurementValueV1>,
  allowedIds: ReadonlySet<string>,
  provenance?: FutureMeasurementValueV1["provenance"],
): Record<string, FutureMeasurementValueV1> =>
  Object.fromEntries(
    Object.entries(value).filter(([measurementId, entry]) =>
      allowedIds.has(measurementId) &&
      (!provenance || entry.provenance === provenance),
    ),
  );

export const projectActiveFutureMeasurementState = ({
  state,
  plan,
}: {
  state: FutureMeasurementStateV1;
  plan: MeasurementRequirementPlan;
}): FutureMeasurementStateV1 => {
  const route = isSelectedMeasurementMethod(state.route) ? state.route : null;
  if (!route || plan.route !== route) {
    return {
      ...omitUnassignedEntered(state),
      route,
      entered: createEmptyEnteredBag(),
      enteredByRoute: createEmptyEnteredByRoute(),
      derived: { shared: {}, byGarmentKey: {} },
    };
  }
  const activeEntered = getActiveFutureMeasurementEntered(state);
  const sharedIds = new Set(
    plan.requirements
      .filter((requirement) =>
        requirement.scope === "shared" &&
        requirement.inputSource !== "calculated_average_factor",
      )
      .map((requirement) => requirement.measurementId),
  );
  const garmentIds = new Map<string, Set<string>>();
  plan.requirements
    .filter((requirement) =>
      requirement.scope === "garment" &&
      requirement.garmentKey &&
      requirement.inputSource !== "calculated_average_factor",
    )
    .forEach((requirement) => {
      const garmentKey = requirement.garmentKey!;
      const ids = garmentIds.get(garmentKey) || new Set<string>();
      ids.add(requirement.measurementId);
      garmentIds.set(garmentKey, ids);
    });
  const entered = {
    shared: cloneEnteredMap(activeEntered.shared, sharedIds, "customer_entered"),
    byGarmentKey: Object.fromEntries(
      Object.entries(activeEntered.byGarmentKey).flatMap(([garmentKey, values]) => {
        const allowed = garmentIds.get(garmentKey);
        if (!allowed) return [];
        const next = cloneEnteredMap(values, allowed, "customer_entered");
        return Object.keys(next).length ? [[garmentKey, next]] : [];
      }),
    ),
  };
  const enteredByRoute = createEmptyEnteredByRoute();
  enteredByRoute[route] = cloneFutureMeasurementEnteredBag(entered);
  const calculatedGarmentIds = new Map<string, Set<string>>();
  plan.requirements
    .filter((requirement) =>
      requirement.inputSource === "calculated_average_factor",
    )
    .forEach((requirement) => {
      const garmentKey = requirement.garmentKey;
      const ids = calculatedGarmentIds.get(garmentKey) || new Set<string>();
      ids.add(requirement.measurementId);
      calculatedGarmentIds.set(garmentKey, ids);
    });
  const calculatedDerived = {
    shared: {},
    byGarmentKey: Object.fromEntries(
      Object.entries(state.derived.byGarmentKey).flatMap(([garmentKey, values]) => {
        const allowed = calculatedGarmentIds.get(garmentKey);
        if (!allowed) return [];
        const next = cloneEnteredMap(values, allowed, "calculated_average_factor");
        return Object.keys(next).length ? [[garmentKey, next]] : [];
      }),
    ),
  };
  const derived = route === "sample_cloth"
    ? {
        shared: cloneEnteredMap(
          state.derived.shared,
          new Set(
            plan.requirements
              .filter((requirement) =>
                requirement.scope === "shared" &&
                requirement.sampleGeometry === "laid_flat_half_width",
              )
              .map((requirement) => requirement.measurementId),
          ),
          "system_derived",
        ),
        byGarmentKey: Object.fromEntries(
          Object.entries(state.derived.byGarmentKey).flatMap(([garmentKey, values]) => {
            const allowed = new Set(
              plan.requirements
                .filter((requirement) =>
                  requirement.garmentKey === garmentKey &&
                  requirement.sampleGeometry === "laid_flat_half_width",
                )
                .map((requirement) => requirement.measurementId),
            );
            if (allowed.size === 0) return [];
            const next = cloneEnteredMap(values, allowed, "system_derived");
            return Object.keys(next).length ? [[garmentKey, next]] : [];
          }),
        ),
      }
    : calculatedDerived;
  return {
    ...omitUnassignedEntered(state),
    route,
    entered,
    enteredByRoute,
    derived,
  };
};

export const getResolvedMeasurementValue = (
  state: FutureMeasurementStateV1,
  requirement: PlannedMeasurementRequirement,
): FutureMeasurementValueV1 | undefined => {
  const entered = getEnteredMeasurementValue(
    getActiveFutureMeasurementEntered(state),
    requirement,
  );
  if (isPositiveMeasurementValue(entered)) return entered;
  if (requirement.inputSource === "calculated_average_factor") {
    return state.derived.byGarmentKey[requirement.garmentKey]?.[
      requirement.measurementId
    ];
  }
  return entered;
};

export const getMeasurementDefinition = (
  measurementId: CanonicalMeasurementId,
): MeasurementDefinition | undefined => DEFINITION_BY_ID.get(measurementId);

export const getMeasurementProfile = (
  profileId: AnyMeasurementProfileId,
): MeasurementProfile | undefined => PROFILE_BY_ID.get(profileId);
