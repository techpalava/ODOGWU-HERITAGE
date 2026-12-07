import type {
  CanonicalPhysicalGarmentType,
  CustomDetailDemographic,
  CustomDetailOption,
  CustomDetailSelectionGroup,
  FabricGarmentType,
  GarmentConstructionPriceComponent,
  GarmentConstructionPricingFailureCode,
  GarmentConstructionPricingResolution,
  GarmentTypeStepSelection,
  GuestDesignDraft,
  Step1GarmentCardPresetId,
} from "../types.js";
import { normalizePhysicalGarmentOccurrenceIdentityState } from "./physicalGarmentOccurrenceIdentity.js";
import {
  CANONICAL_PHYSICAL_GARMENT_TYPES,
  STEP_1_GARMENT_CARD_PRESETS,
  findStep1CardPresetForResolution,
  getStep1GarmentCardPresetById,
  getStep1PrimaryPresetIdForGarmentType,
  resolveGarmentConstructionPricing,
  resolveGarmentConstructionPricingForOptionId,
  resolveStep1GarmentCardPresetId,
} from "./garmentConstructionPricing.js";
import { isClothingPriceSelectionGroup } from "./catalogHelpers.js";
import {
  getBaseOwnerPresetIdForGarmentType,
  getOptionGarmentLength,
  getSelectedStep1PresetIds,
  getStep1PresetIdForBaseGarmentKey,
  parseBaseGarmentTypeFromKey,
  parseBasePresetIdFromKey,
} from "./garmentLengthVariant.js";
import { resolveLegacySleeveConstructionOptionId } from "./sleeveConstruction.js";

export { getSelectedStep1PresetIds };

const CANONICAL_GARMENT_TYPE_SET = new Set<FabricGarmentType>(
  CANONICAL_PHYSICAL_GARMENT_TYPES,
);
const DEMOGRAPHIC_SET = new Set<CustomDetailDemographic>([
  "male",
  "female",
  "unisex",
]);
const DEMOGRAPHIC_ORDER: readonly CustomDetailDemographic[] = [
  "male",
  "female",
  "unisex",
];
export const GARMENT_TYPE_AUDIENCE_SCHEMA_VERSION = 1 as const;
const FAILURE_CODE_SET = new Set<GarmentConstructionPricingFailureCode>([
  "unsupported_garment",
  "missing_construction_configuration",
  "missing_catalog_option",
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));

const normalizeGarmentTypes = (
  value: unknown,
): CanonicalPhysicalGarmentType[] => {
  const supplied = new Set(
    Array.isArray(value)
      ? value.filter(
          (entry): entry is CanonicalPhysicalGarmentType =>
            typeof entry === "string" &&
            CANONICAL_GARMENT_TYPE_SET.has(entry as FabricGarmentType),
        )
      : [],
  );
  return CANONICAL_PHYSICAL_GARMENT_TYPES.filter((garmentType) =>
    supplied.has(garmentType),
  );
};

const normalizeDemographic = (
  value: unknown,
): CustomDetailDemographic | null =>
  typeof value === "string" &&
  DEMOGRAPHIC_SET.has(value as CustomDetailDemographic)
    ? (value as CustomDetailDemographic)
    : null;

const normalizeVersionedDemographics = (value: unknown) => {
  if (!isRecord(value) || value.schemaVersion !== GARMENT_TYPE_AUDIENCE_SCHEMA_VERSION) {
    return null;
  }
  if (
    !Array.isArray(value.demographics) ||
    value.demographics.some(
      (entry) =>
        typeof entry !== "string" ||
        !DEMOGRAPHIC_SET.has(entry as CustomDetailDemographic),
    )
  ) {
    return [];
  }
  const selected = new Set(
    value.demographics as CustomDetailDemographic[],
  );
  return DEMOGRAPHIC_ORDER.filter((demographic) => selected.has(demographic));
};

export const getGarmentTypeSelectedDemographics = (
  selection: Pick<GarmentTypeStepSelection, "audienceSelection" | "demographic">,
): CustomDetailDemographic[] => {
  const versioned = normalizeVersionedDemographics(selection.audienceSelection);
  if (selection.audienceSelection !== undefined) return versioned || [];
  const legacy = normalizeDemographic(selection.demographic);
  return legacy ? [legacy] : [];
};

export const getGarmentTypeCompatibilityDemographic = (
  demographics: readonly CustomDetailDemographic[],
): CustomDetailDemographic | null => {
  const normalized = normalizeVersionedDemographics({
    schemaVersion: GARMENT_TYPE_AUDIENCE_SCHEMA_VERSION,
    demographics,
  });
  if (!normalized || normalized.length === 0) return null;
  return normalized.length === 1 ? normalized[0] : "unisex";
};

const clonePersistedComponent = (
  value: unknown,
  garmentType: CanonicalPhysicalGarmentType,
): GarmentConstructionPriceComponent | null => {
  if (!isRecord(value)) return null;
  if (
    typeof value.componentKey !== "string" ||
    !value.componentKey.startsWith(`${garmentType}:`) ||
    typeof value.optionId !== "string" ||
    typeof value.selectionGroup !== "string" ||
    !Number.isFinite(value.priceCents) ||
    !Number.isFinite(value.price)
  ) {
    return null;
  }
  return {
    componentKey: value.componentKey,
    optionId: value.optionId,
    selectionGroup: value.selectionGroup as CustomDetailSelectionGroup,
    priceCents: Number(value.priceCents),
    price: Number(value.price),
  };
};

const clonePersistedResolution = (
  value: unknown,
  garmentType: CanonicalPhysicalGarmentType,
): GarmentConstructionPricingResolution | null => {
  if (!isRecord(value) || value.garmentType !== garmentType) return null;
  if (value.status === "resolved" && Array.isArray(value.components)) {
    const components = value.components.map((component) =>
      clonePersistedComponent(component, garmentType),
    );
    if (
      components.length === 0 ||
      components.some((component) => component === null) ||
      !Number.isFinite(value.totalPriceCents) ||
      !Number.isFinite(value.totalPrice)
    ) {
      return null;
    }
    return {
      status: "resolved",
      garmentType,
      components: components as GarmentConstructionPriceComponent[],
      totalPriceCents: Number(value.totalPriceCents),
      totalPrice: Number(value.totalPrice),
    };
  }
  if (
    value.status === "unresolved" &&
    typeof value.code === "string" &&
    FAILURE_CODE_SET.has(value.code as GarmentConstructionPricingFailureCode)
  ) {
    return {
      status: "unresolved",
      garmentType,
      code: value.code as GarmentConstructionPricingFailureCode,
      ...(typeof value.selectionGroup === "string"
        ? { selectionGroup: value.selectionGroup as CustomDetailSelectionGroup }
        : {}),
      ...(typeof value.expectedOptionId === "string"
        ? { expectedOptionId: value.expectedOptionId }
        : {}),
    };
  }
  return null;
};

const orderStep1PresetIds = (
  presetIds: Iterable<Step1GarmentCardPresetId>,
): Step1GarmentCardPresetId[] => {
  const selected = new Set(presetIds);
  const ordered: Step1GarmentCardPresetId[] = [];
  for (const garmentType of CANONICAL_PHYSICAL_GARMENT_TYPES) {
    for (const preset of STEP_1_GARMENT_CARD_PRESETS) {
      if (preset.garmentType === garmentType && selected.has(preset.id)) {
        ordered.push(preset.id);
      }
    }
  }
  return ordered;
};

const parseStrictSelectedPresetIds = (
  value: unknown,
):
  | { readonly ok: true; readonly presetIds: Step1GarmentCardPresetId[] }
  | { readonly ok: false; readonly reason: string } => {
  if (!Array.isArray(value)) {
    return { ok: false, reason: "invalid_selected_preset_ids_type" };
  }
  const resolved: Step1GarmentCardPresetId[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") {
      return { ok: false, reason: "invalid_selected_preset_id_element" };
    }
    const presetId = resolveStep1GarmentCardPresetId(entry);
    if (!presetId) {
      return { ok: false, reason: `unknown_selected_preset_id:${entry}` };
    }
    resolved.push(presetId);
  }
  return { ok: true, presetIds: orderStep1PresetIds(resolved) };
};

const parseStrictConstructionByPresetId = (
  value: unknown,
):
  | {
      readonly ok: true;
      readonly constructionByPresetId: Partial<
        Record<Step1GarmentCardPresetId, GarmentConstructionPricingResolution>
      >;
    }
  | { readonly ok: false; readonly reason: string } => {
  if (!isRecord(value)) {
    return { ok: false, reason: "invalid_construction_by_preset_id_type" };
  }
  const constructionByPresetId: Partial<
    Record<Step1GarmentCardPresetId, GarmentConstructionPricingResolution>
  > = {};
  for (const [rawKey, rawResolution] of Object.entries(value)) {
    if (rawResolution === undefined) continue;
    const presetId = resolveStep1GarmentCardPresetId(rawKey);
    if (!presetId) {
      return { ok: false, reason: `unknown_construction_preset_id:${rawKey}` };
    }
    const preset = getStep1GarmentCardPresetById(presetId);
    if (!preset) {
      return { ok: false, reason: `unknown_construction_preset_id:${rawKey}` };
    }
    const cloned = clonePersistedResolution(rawResolution, preset.garmentType);
    if (!cloned) {
      return {
        ok: false,
        reason: `invalid_construction_by_preset_id_entry:${rawKey}`,
      };
    }
    constructionByPresetId[presetId] = cloned;
  }
  return { ok: true, constructionByPresetId };
};

const parseStrictBasePresetByGarment = (
  value: unknown,
):
  | {
      readonly ok: true;
      readonly basePresetByGarment: Partial<
        Record<CanonicalPhysicalGarmentType, Step1GarmentCardPresetId>
      >;
    }
  | { readonly ok: false; readonly reason: string } => {
  if (!isRecord(value)) {
    return { ok: false, reason: "invalid_base_preset_by_garment_type" };
  }
  const basePresetByGarment: Partial<
    Record<CanonicalPhysicalGarmentType, Step1GarmentCardPresetId>
  > = {};
  for (const [rawGarmentType, rawPresetId] of Object.entries(value)) {
    if (rawPresetId === undefined) continue;
    if (!CANONICAL_GARMENT_TYPE_SET.has(rawGarmentType as FabricGarmentType)) {
      return {
        ok: false,
        reason: `unknown_base_preset_garment_type:${rawGarmentType}`,
      };
    }
    if (typeof rawPresetId !== "string") {
      return {
        ok: false,
        reason: `invalid_base_preset_value:${rawGarmentType}`,
      };
    }
    const preset = getStep1GarmentCardPresetById(rawPresetId);
    if (!preset || preset.garmentType !== rawGarmentType) {
      return {
        ok: false,
        reason: `mismatched_base_preset:${rawGarmentType}:${rawPresetId}`,
      };
    }
    basePresetByGarment[rawGarmentType as CanonicalPhysicalGarmentType] =
      preset.id;
  }
  return { ok: true, basePresetByGarment };
};

const pruneBasePresetByGarment = (
  basePresetByGarment:
    | Partial<Record<CanonicalPhysicalGarmentType, Step1GarmentCardPresetId>>
    | undefined,
  selectedPresetIds: readonly Step1GarmentCardPresetId[],
):
  | Partial<Record<CanonicalPhysicalGarmentType, Step1GarmentCardPresetId>>
  | undefined => {
  if (!basePresetByGarment) return undefined;
  const activeGarmentTypes = new Set<CanonicalPhysicalGarmentType>();
  for (const presetId of selectedPresetIds) {
    const preset = getStep1GarmentCardPresetById(presetId);
    if (preset) activeGarmentTypes.add(preset.garmentType);
  }
  const pruned: Partial<
    Record<CanonicalPhysicalGarmentType, Step1GarmentCardPresetId>
  > = {};
  let hasEntries = false;
  for (const garmentType of CANONICAL_PHYSICAL_GARMENT_TYPES) {
    if (!activeGarmentTypes.has(garmentType)) continue;
    const owner = basePresetByGarment[garmentType];
    if (!owner) continue;
    const primary = getStep1PrimaryPresetIdForGarmentType(garmentType);
    if (owner !== primary) {
      pruned[garmentType] = owner;
      hasEntries = true;
    }
  }
  return hasEntries ? pruned : undefined;
};

const deriveGarmentTypesFromPresetIds = (
  presetIds: readonly Step1GarmentCardPresetId[],
  extraGarmentTypes: readonly CanonicalPhysicalGarmentType[] = [],
): CanonicalPhysicalGarmentType[] => {
  const active = new Set<CanonicalPhysicalGarmentType>();
  for (const presetId of presetIds) {
    const preset = getStep1GarmentCardPresetById(presetId);
    if (preset) active.add(preset.garmentType);
  }
  for (const extra of extraGarmentTypes) {
    if (getStep1PrimaryPresetIdForGarmentType(extra) === null) {
      active.add(extra);
    }
  }
  return CANONICAL_PHYSICAL_GARMENT_TYPES.filter((garmentType) =>
    active.has(garmentType),
  );
};

const projectConstructionByGarment = ({
  garmentTypes,
  selectedPresetIds,
  constructionByPresetId,
  basePresetByGarment,
  fallbackConstructionByGarment,
}: {
  garmentTypes: readonly CanonicalPhysicalGarmentType[];
  selectedPresetIds: readonly Step1GarmentCardPresetId[];
  constructionByPresetId: Partial<
    Record<Step1GarmentCardPresetId, GarmentConstructionPricingResolution>
  >;
  basePresetByGarment?: Partial<
    Record<CanonicalPhysicalGarmentType, Step1GarmentCardPresetId>
  >;
  fallbackConstructionByGarment?: Partial<
    Record<CanonicalPhysicalGarmentType, GarmentConstructionPricingResolution>
  >;
}): GarmentTypeStepSelection["constructionByGarment"] => {
  const constructionByGarment: GarmentTypeStepSelection["constructionByGarment"] = {};
  for (const garmentType of garmentTypes) {
    const typePresets = selectedPresetIds.filter(
      (presetId) =>
        getStep1GarmentCardPresetById(presetId)?.garmentType === garmentType,
    );
    if (typePresets.length > 0) {
      const baseOwner = getBaseOwnerPresetIdForGarmentType(
        { basePresetByGarment },
        garmentType,
      );
      const preferredPresetId =
        baseOwner && typePresets.includes(baseOwner) ? baseOwner : typePresets[0];
      const resolution = constructionByPresetId[preferredPresetId];
      if (resolution) {
        constructionByGarment[garmentType] = resolution;
      }
      continue;
    }
    const fallback = fallbackConstructionByGarment?.[garmentType];
    if (fallback) {
      constructionByGarment[garmentType] = fallback;
    }
  }
  return constructionByGarment;
};

export type PersistedGarmentTypeStepSelectionInspection =
  | { readonly status: "absent" }
  | { readonly status: "valid" }
  | { readonly status: "malformed"; readonly reason: string };

/**
 * Three-way persistence inspection (absent vs valid vs malformed) for
 * `GarmentTypeStepSelection` multi-sleeve fields.
 */
export const inspectPersistedGarmentTypeStepSelection = (
  value: unknown,
): PersistedGarmentTypeStepSelectionInspection => {
  if (value === undefined || value === null) {
    return { status: "absent" };
  }
  if (!isRecord(value)) {
    return {
      status: "malformed",
      reason: "invalid_garment_type_selection_shape",
    };
  }
  if (value.selectedPresetIds !== undefined) {
    const parsedPresets = parseStrictSelectedPresetIds(value.selectedPresetIds);
    if ("reason" in parsedPresets) {
      return { status: "malformed", reason: parsedPresets.reason };
    }
  }
  if (value.constructionByPresetId !== undefined) {
    const parsedConstructions = parseStrictConstructionByPresetId(
      value.constructionByPresetId,
    );
    if ("reason" in parsedConstructions) {
      return { status: "malformed", reason: parsedConstructions.reason };
    }
    if (
      value.selectedPresetIds === undefined &&
      Object.keys(parsedConstructions.constructionByPresetId).length > 0
    ) {
      return {
        status: "malformed",
        reason: "construction_by_preset_id_without_selected_preset_ids",
      };
    }
  }
  if (value.basePresetByGarment !== undefined) {
    const parsedBasePresets = parseStrictBasePresetByGarment(
      value.basePresetByGarment,
    );
    if ("reason" in parsedBasePresets) {
      return { status: "malformed", reason: parsedBasePresets.reason };
    }
  }
  return { status: "valid" };
};

export const validateGarmentTypeStepSelectionForStorage = (
  draft: unknown,
):
  | { readonly status: "valid" }
  | { readonly status: "invalid"; readonly reason: string } => {
  if (!isRecord(draft) || draft.garmentTypeSelection === undefined) {
    return { status: "valid" };
  }
  const inspected = inspectPersistedGarmentTypeStepSelection(
    draft.garmentTypeSelection,
  );
  if (inspected.status === "malformed") {
    return {
      status: "invalid",
      reason: `malformed_garment_type_selection:${inspected.reason}`,
    };
  }
  return { status: "valid" };
};

export const normalizePersistedGarmentTypeStepSelection = (
  value: unknown,
): GarmentTypeStepSelection => {
  const candidate = isRecord(value) ? value : {};
  const versionedDemographics = normalizeVersionedDemographics(
    candidate.audienceSelection,
  );
  const legacyDemographic = normalizeDemographic(candidate.demographic);
  const demographics =
    candidate.audienceSelection !== undefined
      ? versionedDemographics || []
      : legacyDemographic
        ? [legacyDemographic]
        : [];
  const physicalOccurrenceIdentityState =
    normalizePhysicalGarmentOccurrenceIdentityState(
      candidate.physicalOccurrenceIdentityState,
    );

  const hasPresetFields =
    candidate.selectedPresetIds !== undefined ||
    candidate.constructionByPresetId !== undefined ||
    candidate.basePresetByGarment !== undefined;

  if (!hasPresetFields) {
    const garmentTypes = normalizeGarmentTypes(candidate.garmentTypes);
    const persistedConstruction = isRecord(candidate.constructionByGarment)
      ? candidate.constructionByGarment
      : {};
    const constructionByGarment: GarmentTypeStepSelection["constructionByGarment"] = {};

    garmentTypes.forEach((garmentType) => {
      const resolution = clonePersistedResolution(
        persistedConstruction[garmentType],
        garmentType,
      );
      if (resolution) constructionByGarment[garmentType] = resolution;
    });

    return {
      garmentTypes,
      audienceSelection: {
        schemaVersion: GARMENT_TYPE_AUDIENCE_SCHEMA_VERSION,
        demographics,
      },
      ...(physicalOccurrenceIdentityState
        ? { physicalOccurrenceIdentityState }
        : {}),
      demographic: getGarmentTypeCompatibilityDemographic(demographics),
      constructionByGarment,
    };
  }

  const inspection = inspectPersistedGarmentTypeStepSelection(candidate);
  if (inspection.status === "malformed") {
    // Fail closed: malformed preset state must never guess from legacy garmentTypes.
    return {
      garmentTypes: [],
      selectedPresetIds: [],
      constructionByPresetId: {},
      audienceSelection: {
        schemaVersion: GARMENT_TYPE_AUDIENCE_SCHEMA_VERSION,
        demographics,
      },
      ...(physicalOccurrenceIdentityState
        ? { physicalOccurrenceIdentityState }
        : {}),
      demographic: getGarmentTypeCompatibilityDemographic(demographics),
      constructionByGarment: {},
    };
  }

  if (candidate.selectedPresetIds === undefined) {
    // Only empty `constructionByPresetId: {}` or valid `basePresetByGarment` was present without `selectedPresetIds`.
    const garmentTypes = normalizeGarmentTypes(candidate.garmentTypes);
    const persistedConstruction = isRecord(candidate.constructionByGarment)
      ? candidate.constructionByGarment
      : {};
    const constructionByGarment: GarmentTypeStepSelection["constructionByGarment"] = {};
    garmentTypes.forEach((garmentType) => {
      const resolution = clonePersistedResolution(
        persistedConstruction[garmentType],
        garmentType,
      );
      if (resolution) constructionByGarment[garmentType] = resolution;
    });
    return {
      garmentTypes,
      audienceSelection: {
        schemaVersion: GARMENT_TYPE_AUDIENCE_SCHEMA_VERSION,
        demographics,
      },
      ...(physicalOccurrenceIdentityState
        ? { physicalOccurrenceIdentityState }
        : {}),
      demographic: getGarmentTypeCompatibilityDemographic(demographics),
      constructionByGarment,
    };
  }

  const parsedPresets = parseStrictSelectedPresetIds(candidate.selectedPresetIds);
  const selectedPresetIds = parsedPresets.ok ? parsedPresets.presetIds : [];
  const parsedConstructions =
    candidate.constructionByPresetId !== undefined
      ? parseStrictConstructionByPresetId(candidate.constructionByPresetId)
      : { ok: true as const, constructionByPresetId: {} };
  const parsedBasePresets =
    candidate.basePresetByGarment !== undefined
      ? parseStrictBasePresetByGarment(candidate.basePresetByGarment)
      : { ok: true as const, basePresetByGarment: undefined };

  const legacyGarmentTypes = normalizeGarmentTypes(candidate.garmentTypes);
  const garmentTypes = deriveGarmentTypesFromPresetIds(
    selectedPresetIds,
    legacyGarmentTypes,
  );
  const persistedConstruction = isRecord(candidate.constructionByGarment)
    ? candidate.constructionByGarment
    : {};
  const fallbackConstructionByGarment: GarmentTypeStepSelection["constructionByGarment"] = {};
  garmentTypes.forEach((garmentType) => {
    const resolution = clonePersistedResolution(
      persistedConstruction[garmentType],
      garmentType,
    );
    if (resolution) fallbackConstructionByGarment[garmentType] = resolution;
  });

  const constructionByPresetId: Partial<
    Record<Step1GarmentCardPresetId, GarmentConstructionPricingResolution>
  > = {};
  for (const presetId of selectedPresetIds) {
    const preset = getStep1GarmentCardPresetById(presetId);
    if (!preset) continue;
    const explicit = parsedConstructions.ok
      ? parsedConstructions.constructionByPresetId[presetId]
      : undefined;
    if (explicit) {
      constructionByPresetId[presetId] = explicit;
      continue;
    }
    const legacy = fallbackConstructionByGarment[preset.garmentType];
    if (
      legacy &&
      findStep1CardPresetForResolution(preset.garmentType, legacy)?.id === presetId
    ) {
      constructionByPresetId[presetId] = legacy;
    }
  }

  const basePresetByGarment = pruneBasePresetByGarment(
    parsedBasePresets.ok ? parsedBasePresets.basePresetByGarment : undefined,
    selectedPresetIds,
  );
  const constructionByGarment = projectConstructionByGarment({
    garmentTypes,
    selectedPresetIds,
    constructionByPresetId,
    basePresetByGarment,
    fallbackConstructionByGarment,
  });

  return {
    garmentTypes,
    selectedPresetIds,
    constructionByPresetId,
    ...(basePresetByGarment ? { basePresetByGarment } : {}),
    audienceSelection: {
      schemaVersion: GARMENT_TYPE_AUDIENCE_SCHEMA_VERSION,
      demographics,
    },
    ...(physicalOccurrenceIdentityState
      ? { physicalOccurrenceIdentityState }
      : {}),
    demographic: getGarmentTypeCompatibilityDemographic(demographics),
    constructionByGarment,
  };
};

export const reconcileGarmentConstructionResolution = (
  previous: GarmentConstructionPricingResolution | undefined,
  canonicalDefault: GarmentConstructionPricingResolution,
  normalizedCustomDetailCatalog: readonly CustomDetailOption[],
  options: {
    /**
     * Step 1 constructions are stored under the Step 1 card. A Long Skirt card whose garment was
     * switched to Standard Length in Step 4 legitimately holds the standard skirt length.
     * Callers that price a garment by its physical type (server recompute) leave this off.
     */
    readonly allowLengthSwitch?: boolean;
  } = {},
): GarmentConstructionPricingResolution | null => {
  if (
    previous?.status !== "resolved" ||
    canonicalDefault.status !== "resolved" ||
    previous.components.length !== canonicalDefault.components.length
  ) {
    return null;
  }

  const components = previous.components.flatMap((component, index) => {
    const expected = canonicalDefault.components[index];
    if (component.selectionGroup !== expected.selectionGroup) return [];
    // Long Skirt has a fixed base length. Reject another skirt length so the
    // caller applies the existing deterministic canonical-default repair.
    if (
      canonicalDefault.garmentType === "long_skirt" &&
      component.optionId !== expected.optionId &&
      !(
        options.allowLengthSwitch &&
        getOptionGarmentLength(component.selectionGroup, component.optionId) ===
          "standard"
      )
    ) {
      return [];
    }
    const option = normalizedCustomDetailCatalog.find(
      (candidate) =>
        candidate.id ===
        resolveLegacySleeveConstructionOptionId(
          component.optionId,
          `${component.componentKey} ${component.selectionGroup}`,
        ),
    );
    if (
      !option?.active ||
      option.selectionGroup !== component.selectionGroup ||
      !isClothingPriceSelectionGroup(option.selectionGroup) ||
      option.informational ||
      option.requiresEvaluation ||
      !Number.isFinite(option.priceCents) ||
      option.priceCents <= 0
    ) {
      return [];
    }
    return [
      {
        componentKey:
          option.id === component.optionId
            ? component.componentKey
            : `${canonicalDefault.garmentType}:${option.selectionGroup}:${option.id}`,
        optionId: option.id,
        selectionGroup: option.selectionGroup,
        priceCents: option.priceCents,
        price: option.priceCents / 100,
      },
    ];
  });
  if (components.length !== previous.components.length) return null;

  const totalPriceCents = components.reduce(
    (total, component) => total + component.priceCents,
    0,
  );
  return {
    status: "resolved",
    garmentType: canonicalDefault.garmentType,
    components,
    totalPriceCents,
    totalPrice: totalPriceCents / 100,
  };
};

export interface GarmentTypeStepPriceChange {
  garmentType: CanonicalPhysicalGarmentType;
  presetId?: Step1GarmentCardPresetId;
  previousTotalPriceCents: number;
  currentTotalPriceCents: number;
}

export interface GarmentTypeStepReconciliationResult {
  selection: GarmentTypeStepSelection;
  priceChanges: GarmentTypeStepPriceChange[];
  unresolvedGarmentTypes: CanonicalPhysicalGarmentType[];
}

export interface ReconcileGarmentTypeStepSelectionInput {
  selectedGarmentTypes?: unknown;
  selectedPresetIds?: unknown;
  basePresetByGarment?: GarmentTypeStepSelection["basePresetByGarment"];
  selectedDemographics?: unknown;
  selectedDemographic?: unknown;
  normalizedCustomDetailCatalog: readonly CustomDetailOption[];
  persistedSelection?: unknown;
}

export const reconcileGarmentTypeStepSelection = ({
  selectedGarmentTypes,
  selectedPresetIds,
  basePresetByGarment: explicitBasePresetByGarment,
  selectedDemographics,
  selectedDemographic,
  normalizedCustomDetailCatalog,
  persistedSelection,
}: ReconcileGarmentTypeStepSelectionInput): GarmentTypeStepReconciliationResult => {
  const previous = normalizePersistedGarmentTypeStepSelection(persistedSelection);
  const demographics =
    selectedDemographics !== undefined
      ? normalizeVersionedDemographics({
          schemaVersion: GARMENT_TYPE_AUDIENCE_SCHEMA_VERSION,
          demographics: selectedDemographics,
        }) || []
      : selectedDemographic !== undefined
        ? (() => {
            const normalized = normalizeDemographic(selectedDemographic);
            return normalized ? [normalized] : [];
          })()
        : getGarmentTypeSelectedDemographics(previous);
  const demographic = getGarmentTypeCompatibilityDemographic(demographics);
  const priceChanges: GarmentTypeStepPriceChange[] = [];
  const unresolvedGarmentTypes: CanonicalPhysicalGarmentType[] = [];

  const isPresetMode =
    selectedPresetIds !== undefined || previous.selectedPresetIds !== undefined;

  if (isPresetMode) {
    let nextPresetIds: Step1GarmentCardPresetId[];
    let extraNonPresetGarmentTypes: CanonicalPhysicalGarmentType[] =
      previous.garmentTypes.filter(
        (garmentType) =>
          getStep1PrimaryPresetIdForGarmentType(garmentType) === null,
      );

    if (selectedPresetIds !== undefined) {
      const parsed = parseStrictSelectedPresetIds(selectedPresetIds);
      nextPresetIds = parsed.ok ? parsed.presetIds : [];
      if (!parsed.ok) {
        extraNonPresetGarmentTypes = [];
      }
    } else if (selectedGarmentTypes !== undefined) {
      const requestedTypes = normalizeGarmentTypes(selectedGarmentTypes);
      const requestedTypeSet = new Set(requestedTypes);
      const keptPresets = (previous.selectedPresetIds ?? []).filter((presetId) => {
        const preset = getStep1GarmentCardPresetById(presetId);
        return Boolean(preset && requestedTypeSet.has(preset.garmentType));
      });
      const coveredTypes = new Set<CanonicalPhysicalGarmentType>();
      for (const presetId of keptPresets) {
        const gt = getStep1GarmentCardPresetById(presetId)?.garmentType;
        if (gt) coveredTypes.add(gt);
      }
      const addedPresets = requestedTypes
        .filter((garmentType) => !coveredTypes.has(garmentType))
        .map((garmentType) => getStep1PrimaryPresetIdForGarmentType(garmentType))
        .filter((presetId): presetId is Step1GarmentCardPresetId =>
          Boolean(presetId),
        );
      nextPresetIds = orderStep1PresetIds([...keptPresets, ...addedPresets]);
      extraNonPresetGarmentTypes = requestedTypes.filter(
        (garmentType) =>
          getStep1PrimaryPresetIdForGarmentType(garmentType) === null,
      );
    } else {
      nextPresetIds = [...(previous.selectedPresetIds ?? [])];
    }

    const garmentTypes = deriveGarmentTypesFromPresetIds(
      nextPresetIds,
      extraNonPresetGarmentTypes,
    );
    const nextBasePresetByGarment = pruneBasePresetByGarment(
      explicitBasePresetByGarment !== undefined
        ? explicitBasePresetByGarment
        : previous.basePresetByGarment,
      nextPresetIds,
    );
    const constructionByPresetId: Partial<
      Record<Step1GarmentCardPresetId, GarmentConstructionPricingResolution>
    > = {};

    for (const presetId of nextPresetIds) {
      const preset = getStep1GarmentCardPresetById(presetId);
      if (!preset) continue;
      const canonicalPresetDefault =
        resolveGarmentConstructionPricingForOptionId(
          preset.garmentType,
          preset.optionId,
          normalizedCustomDetailCatalog,
        );
      const saved = previous.constructionByPresetId?.[presetId];
      const current =
        reconcileGarmentConstructionResolution(
          saved,
          canonicalPresetDefault,
          normalizedCustomDetailCatalog,
          { allowLengthSwitch: true },
        ) || canonicalPresetDefault;
      constructionByPresetId[presetId] = current;

      if (
        current.status === "unresolved" &&
        !unresolvedGarmentTypes.includes(preset.garmentType)
      ) {
        unresolvedGarmentTypes.push(preset.garmentType);
      }
      if (
        saved?.status === "resolved" &&
        current.status === "resolved" &&
        saved.totalPriceCents !== current.totalPriceCents
      ) {
        priceChanges.push({
          garmentType: preset.garmentType,
          presetId,
          previousTotalPriceCents: saved.totalPriceCents,
          currentTotalPriceCents: current.totalPriceCents,
        });
      }
    }

    const fallbackConstructionByGarment: GarmentTypeStepSelection["constructionByGarment"] = {};
    for (const garmentType of extraNonPresetGarmentTypes) {
      const canonicalDefault = resolveGarmentConstructionPricing(
        garmentType,
        normalizedCustomDetailCatalog,
      );
      const saved = previous.constructionByGarment[garmentType];
      const current =
        reconcileGarmentConstructionResolution(
          saved,
          canonicalDefault,
          normalizedCustomDetailCatalog,
          { allowLengthSwitch: true },
        ) || canonicalDefault;
      fallbackConstructionByGarment[garmentType] = current;
      if (
        current.status === "unresolved" &&
        !unresolvedGarmentTypes.includes(garmentType)
      ) {
        unresolvedGarmentTypes.push(garmentType);
      }
      if (
        saved?.status === "resolved" &&
        current.status === "resolved" &&
        saved.totalPriceCents !== current.totalPriceCents
      ) {
        priceChanges.push({
          garmentType,
          previousTotalPriceCents: saved.totalPriceCents,
          currentTotalPriceCents: current.totalPriceCents,
        });
      }
    }

    const constructionByGarment = projectConstructionByGarment({
      garmentTypes,
      selectedPresetIds: nextPresetIds,
      constructionByPresetId,
      basePresetByGarment: nextBasePresetByGarment,
      fallbackConstructionByGarment,
    });

    return {
      selection: {
        garmentTypes,
        selectedPresetIds: nextPresetIds,
        constructionByPresetId,
        ...(nextBasePresetByGarment
          ? { basePresetByGarment: nextBasePresetByGarment }
          : {}),
        audienceSelection: {
          schemaVersion: GARMENT_TYPE_AUDIENCE_SCHEMA_VERSION,
          demographics,
        },
        ...(previous.physicalOccurrenceIdentityState
          ? {
              physicalOccurrenceIdentityState:
                previous.physicalOccurrenceIdentityState,
            }
          : {}),
        demographic,
        constructionByGarment,
      },
      priceChanges,
      unresolvedGarmentTypes,
    };
  }

  const garmentTypes =
    selectedGarmentTypes === undefined
      ? previous.garmentTypes
      : normalizeGarmentTypes(selectedGarmentTypes);
  const constructionByGarment: GarmentTypeStepSelection["constructionByGarment"] = {};

  garmentTypes.forEach((garmentType) => {
    const canonicalDefault = resolveGarmentConstructionPricing(
      garmentType,
      normalizedCustomDetailCatalog,
    );
    const saved = previous.constructionByGarment[garmentType];
    // Valid saved construction option IDs outrank the canonical Rope/default.
    // Missing, malformed, or inactive saved options still fail closed to the
    // canonical default. Current catalog prices always replace persisted cents.
    const current =
      reconcileGarmentConstructionResolution(
        saved,
        canonicalDefault,
        normalizedCustomDetailCatalog,
        // Any Standard or Long card may hold the other length (switched in Step 4), also when
        // Step 1 holds both cards of the family.
        { allowLengthSwitch: true },
      ) || canonicalDefault;
    constructionByGarment[garmentType] = current;

    if (current.status === "unresolved") {
      unresolvedGarmentTypes.push(garmentType);
    }
    if (
      saved?.status === "resolved" &&
      current.status === "resolved" &&
      saved.totalPriceCents !== current.totalPriceCents
    ) {
      priceChanges.push({
        garmentType,
        previousTotalPriceCents: saved.totalPriceCents,
        currentTotalPriceCents: current.totalPriceCents,
      });
    }
  });

  return {
    selection: {
      garmentTypes,
      audienceSelection: {
        schemaVersion: GARMENT_TYPE_AUDIENCE_SCHEMA_VERSION,
        demographics,
      },
      ...(previous.physicalOccurrenceIdentityState
        ? {
            physicalOccurrenceIdentityState:
              previous.physicalOccurrenceIdentityState,
          }
        : {}),
      demographic,
      constructionByGarment,
    },
    priceChanges,
    unresolvedGarmentTypes,
  };
};

export type GarmentConstructionOptionSelectionResult =
  | {
      status: "selected";
      resolution: GarmentConstructionPricingResolution;
    }
  | {
      status: "blocked";
      reason:
        | "CONSTRUCTION_UNRESOLVED"
        | "GROUP_NOT_OWNED"
        | "OPTION_NOT_AVAILABLE";
      resolution: GarmentConstructionPricingResolution;
    };

export const selectGarmentConstructionOption = ({
  resolution,
  selectionGroup,
  optionId,
  normalizedCustomDetailCatalog,
}: {
  resolution: GarmentConstructionPricingResolution;
  selectionGroup: CustomDetailSelectionGroup;
  optionId: string;
  normalizedCustomDetailCatalog: readonly CustomDetailOption[];
}): GarmentConstructionOptionSelectionResult => {
  if (resolution.status !== "resolved") {
    return {
      status: "blocked",
      reason: "CONSTRUCTION_UNRESOLVED",
      resolution,
    };
  }
  const componentIndex = resolution.components.findIndex(
    (component) => component.selectionGroup === selectionGroup,
  );
  if (componentIndex < 0) {
    return { status: "blocked", reason: "GROUP_NOT_OWNED", resolution };
  }
  const option = normalizedCustomDetailCatalog.find(
    (candidate) =>
      candidate.id === optionId &&
      candidate.selectionGroup === selectionGroup &&
      candidate.active &&
      isClothingPriceSelectionGroup(candidate.selectionGroup) &&
      !candidate.informational &&
      !candidate.requiresEvaluation &&
      Number.isFinite(candidate.priceCents) &&
      candidate.priceCents > 0,
  );
  if (!option) {
    return { status: "blocked", reason: "OPTION_NOT_AVAILABLE", resolution };
  }
  const components = resolution.components.map((component, index) =>
    index === componentIndex
      ? {
          componentKey: `${resolution.garmentType}:${selectionGroup}:${option.id}`,
          optionId: option.id,
          selectionGroup,
          priceCents: option.priceCents,
          price: option.priceCents / 100,
        }
      : { ...component },
  );
  const totalPriceCents = components.reduce(
    (total, component) => total + component.priceCents,
    0,
  );
  return {
    status: "selected",
    resolution: {
      status: "resolved",
      garmentType: resolution.garmentType,
      components,
      totalPriceCents,
      totalPrice: totalPriceCents / 100,
    },
  };
};

export const reconcileGuestDesignDraftGarmentTypeSelection = <
  T extends GuestDesignDraft,
>(
  draft: T,
  normalizedCustomDetailCatalog?: readonly CustomDetailOption[],
): T => {
  if (draft.garmentTypeSelection === undefined) return draft;
  // Preserve malformed preset state untouched so storage/load validators fail
  // closed instead of silently converting corrupt state into an empty draft.
  if (
    inspectPersistedGarmentTypeStepSelection(draft.garmentTypeSelection)
      .status === "malformed"
  ) {
    return draft;
  }
  const normalized = normalizePersistedGarmentTypeStepSelection(
    draft.garmentTypeSelection,
  );
  return {
    ...draft,
    garmentTypeSelection: normalizedCustomDetailCatalog
      ? reconcileGarmentTypeStepSelection({
          persistedSelection: normalized,
          normalizedCustomDetailCatalog,
        }).selection
      : normalized,
  } as T;
};

export interface GarmentTypeStepControlledState {
  selectedGarmentTypes: CanonicalPhysicalGarmentType[];
  selectedPresetIds: Step1GarmentCardPresetId[];
  constructionByPresetId: Partial<
    Record<Step1GarmentCardPresetId, GarmentConstructionPricingResolution>
  >;
  selectedDemographics: CustomDetailDemographic[];
  selectedDemographic: CustomDetailDemographic | null;
  constructionDefaults: GarmentConstructionPricingResolution[];
}

export const getGarmentTypeStepControlledState = (
  selection: GarmentTypeStepSelection,
): GarmentTypeStepControlledState => {
  const selectedPresetIds = getSelectedStep1PresetIds(selection);
  const constructionByPresetId: Partial<
    Record<Step1GarmentCardPresetId, GarmentConstructionPricingResolution>
  > = {};
  for (const presetId of selectedPresetIds) {
    const preset = getStep1GarmentCardPresetById(presetId);
    if (!preset) continue;
    const resolution =
      selection.constructionByPresetId?.[presetId] ??
      (selection.selectedPresetIds === undefined
        ? selection.constructionByGarment[preset.garmentType]
        : undefined);
    if (resolution) {
      constructionByPresetId[presetId] = resolution;
    }
  }
  const constructionDefaults: GarmentConstructionPricingResolution[] =
    selection.selectedPresetIds !== undefined
      ? [
          ...selectedPresetIds.flatMap((presetId) => {
            const resolution = constructionByPresetId[presetId];
            return resolution ? [resolution] : [];
          }),
          ...selection.garmentTypes
            .filter(
              (garmentType) =>
                getStep1PrimaryPresetIdForGarmentType(garmentType) === null,
            )
            .flatMap((garmentType) => {
              const resolution = selection.constructionByGarment[garmentType];
              return resolution ? [resolution] : [];
            }),
        ]
      : selection.garmentTypes.flatMap((garmentType) => {
          const resolution = selection.constructionByGarment[garmentType];
          return resolution ? [resolution] : [];
        });

  return {
    selectedGarmentTypes: [...selection.garmentTypes],
    selectedPresetIds,
    constructionByPresetId,
    selectedDemographics: getGarmentTypeSelectedDemographics(selection),
    selectedDemographic: selection.demographic,
    constructionDefaults,
  };
};

export type GarmentTypeStepSelectionAction =
  | { type: "set_garment_types"; garmentTypes: unknown }
  | { type: "toggle_preset"; presetId: Step1GarmentCardPresetId }
  | { type: "set_demographics"; demographics: unknown }
  | { type: "set_demographic"; demographic: unknown };

const hydrateCurrentPresetState = (
  normalized: GarmentTypeStepSelection,
): {
  presetIds: Step1GarmentCardPresetId[];
  constructionByPresetId: Partial<
    Record<Step1GarmentCardPresetId, GarmentConstructionPricingResolution>
  >;
  basePresetByGarment: Partial<
    Record<CanonicalPhysicalGarmentType, Step1GarmentCardPresetId>
  >;
} => {
  if (normalized.selectedPresetIds !== undefined) {
    return {
      presetIds: [...normalized.selectedPresetIds],
      constructionByPresetId: { ...(normalized.constructionByPresetId ?? {}) },
      basePresetByGarment: { ...(normalized.basePresetByGarment ?? {}) },
    };
  }
  const presetIds: Step1GarmentCardPresetId[] = [];
  const constructionByPresetId: Partial<
    Record<Step1GarmentCardPresetId, GarmentConstructionPricingResolution>
  > = {};
  const basePresetByGarment: Partial<
    Record<CanonicalPhysicalGarmentType, Step1GarmentCardPresetId>
  > = {};
  for (const garmentType of normalized.garmentTypes) {
    const legacyResolution = normalized.constructionByGarment[garmentType];
    const preset = findStep1CardPresetForResolution(
      garmentType,
      legacyResolution,
    );
    if (!preset) continue;
    presetIds.push(preset.id);
    if (legacyResolution) {
      constructionByPresetId[preset.id] = legacyResolution;
    }
    const primary = getStep1PrimaryPresetIdForGarmentType(garmentType);
    if (primary && preset.id !== primary) {
      // Preserve `base:<garmentType>` ownership for the existing legacy sleeve so
      // adding a sibling sleeve later never mutates its occurrence key.
      basePresetByGarment[garmentType] = preset.id;
    }
  }
  return {
    presetIds: orderStep1PresetIds(presetIds),
    constructionByPresetId,
    basePresetByGarment,
  };
};

/**
 * Applies a Step 1 20-card preset click with additive independent-preset semantics:
 * - Unselected preset: adds it to `selectedPresetIds` and resolves its exact construction
 *   without removing sibling sleeve variants of the same garment type.
 * - Already-selected preset: removes ONLY that preset while preserving sibling presets
 *   and their occurrence keys (`base:preset:<presetId>`).
 */
export const selectStep1GarmentCardPreset = ({
  currentSelection,
  presetId,
  normalizedCustomDetailCatalog,
}: {
  currentSelection: GarmentTypeStepSelection;
  presetId: Step1GarmentCardPresetId;
  normalizedCustomDetailCatalog: readonly CustomDetailOption[];
}): GarmentTypeStepReconciliationResult => {
  const normalized = normalizePersistedGarmentTypeStepSelection(currentSelection);
  const preset = getStep1GarmentCardPresetById(presetId);
  if (!preset) {
    return reconcileGarmentTypeStepSelection({
      persistedSelection: normalized,
      normalizedCustomDetailCatalog,
    });
  }

  const hydrated = hydrateCurrentPresetState(normalized);
  const alreadySelected = hydrated.presetIds.includes(preset.id);

  if (alreadySelected) {
    const nextPresetIds = hydrated.presetIds.filter((id) => id !== preset.id);
    const { [preset.id]: _removed, ...remainingConstructionByPresetId } =
      hydrated.constructionByPresetId;
    const nextBasePresetByGarment = pruneBasePresetByGarment(
      hydrated.basePresetByGarment,
      nextPresetIds,
    );
    return reconcileGarmentTypeStepSelection({
      persistedSelection: {
        ...normalized,
        selectedPresetIds: nextPresetIds,
        constructionByPresetId: remainingConstructionByPresetId,
        ...(nextBasePresetByGarment
          ? { basePresetByGarment: nextBasePresetByGarment }
          : { basePresetByGarment: undefined }),
      },
      selectedPresetIds: nextPresetIds,
      basePresetByGarment: nextBasePresetByGarment,
      normalizedCustomDetailCatalog,
    });
  }

  const hasExistingPresetForType = hydrated.presetIds.some(
    (id) => getStep1GarmentCardPresetById(id)?.garmentType === preset.garmentType,
  );
  const nextBasePresetByGarment: Partial<
    Record<CanonicalPhysicalGarmentType, Step1GarmentCardPresetId>
  > = { ...hydrated.basePresetByGarment };
  if (!hasExistingPresetForType) {
    const primary = getStep1PrimaryPresetIdForGarmentType(preset.garmentType);
    if (primary && preset.id !== primary) {
      nextBasePresetByGarment[preset.garmentType] = preset.id;
    } else {
      delete nextBasePresetByGarment[preset.garmentType];
    }
  }

  const nextPresetIds = orderStep1PresetIds([...hydrated.presetIds, preset.id]);
  const nextPresetResolution = resolveGarmentConstructionPricingForOptionId(
    preset.garmentType,
    preset.optionId,
    normalizedCustomDetailCatalog,
  );
  const nextConstructionByPresetId: Partial<
    Record<Step1GarmentCardPresetId, GarmentConstructionPricingResolution>
  > = {
    ...hydrated.constructionByPresetId,
    [preset.id]: nextPresetResolution,
  };
  const prunedBasePresetByGarment = pruneBasePresetByGarment(
    nextBasePresetByGarment,
    nextPresetIds,
  );

  return reconcileGarmentTypeStepSelection({
    persistedSelection: {
      ...normalized,
      selectedPresetIds: nextPresetIds,
      constructionByPresetId: nextConstructionByPresetId,
      ...(prunedBasePresetByGarment
        ? { basePresetByGarment: prunedBasePresetByGarment }
        : { basePresetByGarment: undefined }),
    },
    selectedPresetIds: nextPresetIds,
    basePresetByGarment: prunedBasePresetByGarment,
    normalizedCustomDetailCatalog,
  });
};

/**
 * Updates construction resolution for a single Step 1 base occurrence key
 * (`base:<garmentType>` or `base:preset:<presetId>`) without overwriting
 * sibling sleeve variants of the same garment type.
 */
export const updateStep1BaseConstructionForGarmentKey = ({
  currentSelection,
  garmentKey,
  resolution,
  normalizedCustomDetailCatalog,
}: {
  currentSelection: GarmentTypeStepSelection;
  garmentKey: string;
  resolution: GarmentConstructionPricingResolution;
  normalizedCustomDetailCatalog: readonly CustomDetailOption[];
}): GarmentTypeStepReconciliationResult => {
  const normalized = normalizePersistedGarmentTypeStepSelection(currentSelection);
  if (normalized.selectedPresetIds !== undefined) {
    const presetId =
      parseBasePresetIdFromKey(garmentKey) ??
      getStep1PresetIdForBaseGarmentKey(normalized, garmentKey);
    if (presetId && normalized.selectedPresetIds.includes(presetId)) {
      const nextConstructionByPresetId: Partial<
        Record<Step1GarmentCardPresetId, GarmentConstructionPricingResolution>
      > = {
        ...(normalized.constructionByPresetId ?? {}),
        [presetId]: resolution,
      };
      return reconcileGarmentTypeStepSelection({
        persistedSelection: {
          ...normalized,
          constructionByPresetId: nextConstructionByPresetId,
        },
        selectedPresetIds: normalized.selectedPresetIds,
        basePresetByGarment: normalized.basePresetByGarment,
        normalizedCustomDetailCatalog,
      });
    }
  }
  const garmentType = parseBaseGarmentTypeFromKey(garmentKey);
  if (!garmentType || !normalized.garmentTypes.includes(garmentType)) {
    return reconcileGarmentTypeStepSelection({
      persistedSelection: normalized,
      normalizedCustomDetailCatalog,
    });
  }
  return reconcileGarmentTypeStepSelection({
    persistedSelection: {
      ...normalized,
      constructionByGarment: {
        ...normalized.constructionByGarment,
        [garmentType]: resolution,
      },
    },
    normalizedCustomDetailCatalog,
  });
};

/**
 * Removes a single Step 1 base occurrence (`base:<garmentType>` or
 * `base:preset:<presetId>`) without affecting sibling sleeve variants or
 * mutating surviving siblings' occurrence keys.
 */
export const removeStep1BaseOccurrence = ({
  currentSelection,
  garmentKey,
  normalizedCustomDetailCatalog,
}: {
  currentSelection: GarmentTypeStepSelection;
  garmentKey: string;
  normalizedCustomDetailCatalog?: readonly CustomDetailOption[];
}): GarmentTypeStepSelection => {
  const normalized = normalizePersistedGarmentTypeStepSelection(currentSelection);
  if (normalized.selectedPresetIds !== undefined) {
    const presetId =
      parseBasePresetIdFromKey(garmentKey) ??
      getStep1PresetIdForBaseGarmentKey(normalized, garmentKey);
    if (presetId && normalized.selectedPresetIds.includes(presetId)) {
      const nextPresetIds = normalized.selectedPresetIds.filter(
        (id) => id !== presetId,
      );
      const { [presetId]: _removed, ...remainingConstructionByPresetId } =
        normalized.constructionByPresetId ?? {};
      const nextBasePresetByGarment = pruneBasePresetByGarment(
        normalized.basePresetByGarment,
        nextPresetIds,
      );
      const extraNonPreset = normalized.garmentTypes.filter(
        (garmentType) =>
          getStep1PrimaryPresetIdForGarmentType(garmentType) === null,
      );
      const nextGarmentTypes = deriveGarmentTypesFromPresetIds(
        nextPresetIds,
        extraNonPreset,
      );
      const nextConstructionByGarment = projectConstructionByGarment({
        garmentTypes: nextGarmentTypes,
        selectedPresetIds: nextPresetIds,
        constructionByPresetId: remainingConstructionByPresetId,
        basePresetByGarment: nextBasePresetByGarment,
        fallbackConstructionByGarment: normalized.constructionByGarment,
      });
      const updated: GarmentTypeStepSelection = {
        ...normalized,
        garmentTypes: nextGarmentTypes,
        selectedPresetIds: nextPresetIds,
        constructionByPresetId: remainingConstructionByPresetId,
        ...(nextBasePresetByGarment
          ? { basePresetByGarment: nextBasePresetByGarment }
          : { basePresetByGarment: undefined }),
        constructionByGarment: nextConstructionByGarment,
      };
      if (!nextBasePresetByGarment) {
        delete updated.basePresetByGarment;
      }
      return normalizedCustomDetailCatalog
        ? reconcileGarmentTypeStepSelection({
            persistedSelection: updated,
            selectedPresetIds: nextPresetIds,
            basePresetByGarment: nextBasePresetByGarment,
            normalizedCustomDetailCatalog,
          }).selection
        : updated;
    }
  }

  const targetType = parseBaseGarmentTypeFromKey(garmentKey);
  if (!targetType || !normalized.garmentTypes.includes(targetType)) {
    return normalized;
  }
  const nextGarmentTypes = normalized.garmentTypes.filter(
    (garmentType) => garmentType !== targetType,
  );
  const { [targetType]: _removed, ...remainingConstruction } =
    normalized.constructionByGarment;
  const updated: GarmentTypeStepSelection = {
    ...normalized,
    garmentTypes: nextGarmentTypes,
    constructionByGarment: remainingConstruction,
  };
  return normalizedCustomDetailCatalog
    ? reconcileGarmentTypeStepSelection({
        persistedSelection: updated,
        selectedGarmentTypes: nextGarmentTypes,
        normalizedCustomDetailCatalog,
      }).selection
    : updated;
};

export const reduceGarmentTypeStepSelection = (
  selection: GarmentTypeStepSelection,
  action: GarmentTypeStepSelectionAction,
  normalizedCustomDetailCatalog: readonly CustomDetailOption[],
): GarmentTypeStepReconciliationResult =>
  action.type === "toggle_preset"
    ? selectStep1GarmentCardPreset({
        currentSelection: selection,
        presetId: action.presetId,
        normalizedCustomDetailCatalog,
      })
    : reconcileGarmentTypeStepSelection({
        persistedSelection: selection,
        normalizedCustomDetailCatalog,
        ...(action.type === "set_garment_types"
          ? { selectedGarmentTypes: action.garmentTypes }
          : action.type === "set_demographics"
            ? { selectedDemographics: action.demographics }
            : { selectedDemographic: action.demographic }),
      });

/**
 * Applies a suit bundle quick-add with STRICT ADDITIVE SEMANTICS:
 * - Iterates through `presetIds` and applies `selectStep1GarmentCardPreset` ONLY for presets NOT already selected.
 * - NEVER removes any already-selected preset (including an already-selected trouser, skirt, or sibling suit piece).
 * - Idempotent if clicked again when all presets are already selected.
 * - Preserves sibling occurrence keys and generations.
 */
export const applyStep1SuitBundleQuickAdd = ({
  currentSelection,
  presetIds,
  normalizedCustomDetailCatalog,
}: {
  currentSelection: GarmentTypeStepSelection;
  presetIds: readonly Step1GarmentCardPresetId[];
  normalizedCustomDetailCatalog: readonly CustomDetailOption[];
}): GarmentTypeStepSelection => {
  const normalized = normalizePersistedGarmentTypeStepSelection(currentSelection);
  const alreadySelected = new Set(getSelectedStep1PresetIds(normalized));
  let selection = normalized;

  for (const presetId of presetIds) {
    if (alreadySelected.has(presetId)) continue;
    const result = selectStep1GarmentCardPreset({
      currentSelection: selection,
      presetId,
      normalizedCustomDetailCatalog,
    });
    selection = result.selection;
    alreadySelected.add(presetId);
  }

  return selection;
};
