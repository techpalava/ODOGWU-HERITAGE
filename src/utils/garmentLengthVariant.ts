import type {
  CanonicalPhysicalGarmentType,
  CustomDetailSelectionGroup,
  FabricCapacityGarmentSpec,
  FabricGarmentType,
  GarmentConstructionPricingResolution,
  GarmentTypeStepSelection,
  Step1GarmentCardPresetId,
} from "../types.js";
import { createStyleBaseGarmentSpec } from "../config/StyleFabricCapacityConfig.js";
import {
  CANONICAL_PHYSICAL_GARMENT_TYPES,
  STEP_1_GARMENT_CARD_PRESETS,
  findStep1CardPresetForResolution,
  getStep1GarmentCardPresetById,
  getStep1GarmentDisplayLabel,
  getStep1PrimaryPresetIdForGarmentType,
  resolveStep1GarmentCardPresetId,
} from "./garmentConstructionPricing.js";

/**
 * Standard and Long garments of one family (Standard Shirt / Long Shirt, Standard Dress /
 * Long Dress, Standard Skirt / Long Skirt). In Step 4 each garment offers the Main Garment
 * options of both lengths; the chosen option decides which garment type the order holds.
 *
 * A garment keeps its key (`base:shirt`, `additional:skirt:1`) for life, so everything stored
 * against that key (custom details, measurements, design style, fabric assignment, links to a
 * main garment) stays attached. The key's type is the type the customer picked (the Step 1
 * card or the added garment); the physical type is the one the chosen length resolves to.
 */
export type GarmentLength = "standard" | "long";

export interface GarmentLengthFamily {
  readonly id: "shirt" | "dress" | "skirt";
  readonly selectionGroup: CustomDetailSelectionGroup;
  readonly standard: CanonicalPhysicalGarmentType;
  readonly long: CanonicalPhysicalGarmentType;
  readonly standardOptionPrefix: string;
  readonly longOptionPrefix: string;
}

export const GARMENT_LENGTH_FAMILIES: readonly GarmentLengthFamily[] = [
  {
    id: "shirt",
    selectionGroup: "shirt_construction",
    standard: "shirt",
    long: "kaftan",
    standardOptionPrefix: "shirt_std_",
    longOptionPrefix: "shirt_long_",
  },
  {
    id: "dress",
    selectionGroup: "dress_construction",
    standard: "dress",
    long: "full_length_gown",
    standardOptionPrefix: "dress_std_",
    longOptionPrefix: "dress_long_",
  },
  {
    id: "skirt",
    selectionGroup: "skirt_length",
    standard: "skirt",
    long: "long_skirt",
    standardOptionPrefix: "skirt_std",
    longOptionPrefix: "skirt_long",
  },
];

export const getGarmentLengthFamily = (
  garmentType: FabricGarmentType | null | undefined,
): GarmentLengthFamily | null =>
  GARMENT_LENGTH_FAMILIES.find(
    (family) => family.standard === garmentType || family.long === garmentType,
  ) || null;

export const getGarmentLengthFamilyForSelectionGroup = (
  selectionGroup: CustomDetailSelectionGroup,
): GarmentLengthFamily | null =>
  GARMENT_LENGTH_FAMILIES.find(
    (family) => family.selectionGroup === selectionGroup,
  ) || null;

export const getGarmentLength = (
  garmentType: FabricGarmentType | null | undefined,
): GarmentLength | null => {
  const family = getGarmentLengthFamily(garmentType);
  if (!family) return null;
  return family.long === garmentType ? "long" : "standard";
};

export const getGarmentTypeForLength = (
  garmentType: CanonicalPhysicalGarmentType,
  length: GarmentLength,
): CanonicalPhysicalGarmentType => {
  const family = getGarmentLengthFamily(garmentType);
  if (!family) return garmentType;
  return length === "long" ? family.long : family.standard;
};

/** Both lengths of the family, or just the type itself outside a family. */
export const getLengthVariantGarmentTypes = (
  garmentType: FabricGarmentType,
): readonly FabricGarmentType[] => {
  const family = getGarmentLengthFamily(garmentType);
  return family ? [family.standard, family.long] : [garmentType];
};

export const areLengthVariantsOfSameGarment = (
  left: FabricGarmentType | null | undefined,
  right: FabricGarmentType | null | undefined,
): boolean => {
  if (!left || !right) return false;
  if (left === right) return true;
  const family = getGarmentLengthFamily(left);
  return Boolean(family && getGarmentLengthFamily(right)?.id === family.id);
};

export const getOptionGarmentLength = (
  selectionGroup: CustomDetailSelectionGroup,
  optionId: string,
): GarmentLength | null => {
  const family = getGarmentLengthFamilyForSelectionGroup(selectionGroup);
  if (!family) return null;
  if (optionId.startsWith(family.longOptionPrefix)) return "long";
  if (optionId.startsWith(family.standardOptionPrefix)) return "standard";
  return null;
};

/**
 * The physical garment type a construction describes. A garment of a length family follows the
 * length of its chosen Main Garment option; anything else keeps `garmentType`.
 */
export const resolveConstructionPhysicalGarmentType = (
  garmentType: CanonicalPhysicalGarmentType,
  construction: GarmentConstructionPricingResolution | null | undefined,
): CanonicalPhysicalGarmentType => {
  const family = getGarmentLengthFamily(garmentType);
  if (!family || construction?.status !== "resolved") return garmentType;
  const component = construction.components.find(
    (candidate) => candidate.selectionGroup === family.selectionGroup,
  );
  const length = component
    ? getOptionGarmentLength(family.selectionGroup, component.optionId)
    : null;
  return length ? getGarmentTypeForLength(garmentType, length) : garmentType;
};

/** `base:preset:shirt_long_sleeve` -> `shirt_long_sleeve`. */
export const parseBasePresetIdFromKey = (
  garmentKey: string,
): Step1GarmentCardPresetId | null => {
  const match = garmentKey.match(/^base:preset:([a-z_]+)$/);
  if (!match) return null;
  return resolveStep1GarmentCardPresetId(match[1]);
};

/** `base:shirt` or `base:preset:shirt_long_sleeve` -> `shirt`. The type of a main garment key is the Step 1 card. */
export const parseBaseGarmentTypeFromKey = (
  garmentKey: string,
): CanonicalPhysicalGarmentType | null => {
  const presetId = parseBasePresetIdFromKey(garmentKey);
  if (presetId) {
    return getStep1GarmentCardPresetById(presetId)?.garmentType ?? null;
  }
  const match = garmentKey.match(/^base:([a-z_]+)$/);
  if (!match || match[1] === "preset") return null;
  return match[1] as CanonicalPhysicalGarmentType;
};

/** `additional:skirt:2` -> `skirt`. The type the added garment was added as. */
export const parseAdditionalGarmentKeyType = (
  garmentKey: string,
): CanonicalPhysicalGarmentType | null => {
  const match = garmentKey.match(/^additional:([a-z_]+):[1-9][0-9]*$/);
  return match ? (match[1] as CanonicalPhysicalGarmentType) : null;
};

/** The type a garment key was created as (Step 1 card or added garment type). */
export const getOriginalGarmentTypeFromKey = (
  garmentKey: string,
): CanonicalPhysicalGarmentType | null =>
  parseBaseGarmentTypeFromKey(garmentKey) ??
  parseAdditionalGarmentKeyType(garmentKey);

/**
 * Returns the preset ID that owns the canonical `base:<garmentType>` key for a
 * preset-aware selection. Keeping this stable across add/deselect/reload ensures
 * sibling `base:preset:<presetId>` keys never mutate when another sleeve is toggled.
 */
export const getBaseOwnerPresetIdForGarmentType = (
  selection: Pick<GarmentTypeStepSelection, "basePresetByGarment">,
  garmentType: FabricGarmentType,
): Step1GarmentCardPresetId | null => {
  const recorded = selection.basePresetByGarment?.[
    garmentType as CanonicalPhysicalGarmentType
  ];
  if (recorded) {
    const preset = getStep1GarmentCardPresetById(recorded);
    if (preset && preset.garmentType === garmentType) {
      return preset.id;
    }
  }
  return getStep1PrimaryPresetIdForGarmentType(garmentType);
};

/**
 * Returns the canonical occurrence key (`base:<garmentType>` or
 * `base:preset:<presetId>`) for a Step 1 card preset under the given selection.
 */
export const getGarmentKeyForStep1Preset = (
  selection: Pick<
    GarmentTypeStepSelection,
    "selectedPresetIds" | "basePresetByGarment"
  >,
  presetId: Step1GarmentCardPresetId,
): string => {
  const preset = getStep1GarmentCardPresetById(presetId);
  if (!preset) return `base:preset:${presetId}`;
  if (selection.selectedPresetIds === undefined) {
    return `base:${preset.garmentType}`;
  }
  const baseOwner = getBaseOwnerPresetIdForGarmentType(
    selection,
    preset.garmentType,
  );
  return preset.id === baseOwner
    ? `base:${preset.garmentType}`
    : `base:preset:${preset.id}`;
};

/**
 * Ordered list of selected Step 1 preset IDs.
 * - Preset-aware selections read `selectedPresetIds` (resolving legacy combined IDs).
 * - Legacy drafts omitting `selectedPresetIds` derive one preset per `garmentTypes` entry.
 */
export const getSelectedStep1PresetIds = (
  selection: Pick<
    GarmentTypeStepSelection,
    | "garmentTypes"
    | "constructionByGarment"
    | "selectedPresetIds"
    | "constructionByPresetId"
  >,
): Step1GarmentCardPresetId[] => {
  if (selection.selectedPresetIds !== undefined) {
    const supplied = new Set<Step1GarmentCardPresetId>();
    for (const rawId of selection.selectedPresetIds) {
      if (typeof rawId !== "string") continue;
      const resolved = resolveStep1GarmentCardPresetId(rawId);
      if (resolved) supplied.add(resolved);
    }
    const ordered: Step1GarmentCardPresetId[] = [];
    for (const garmentType of CANONICAL_PHYSICAL_GARMENT_TYPES) {
      for (const preset of STEP_1_GARMENT_CARD_PRESETS) {
        if (preset.garmentType === garmentType && supplied.has(preset.id)) {
          ordered.push(preset.id);
        }
      }
    }
    return ordered;
  }

  const derived: Step1GarmentCardPresetId[] = [];
  const seen = new Set<Step1GarmentCardPresetId>();
  for (const garmentType of selection.garmentTypes) {
    const preset = findStep1CardPresetForResolution(
      garmentType,
      selection.constructionByGarment[garmentType],
    );
    if (preset && !seen.has(preset.id)) {
      seen.add(preset.id);
      derived.push(preset.id);
    }
  }
  return derived;
};

export interface Step1BaseGarmentSpec extends FabricCapacityGarmentSpec {
  readonly stepOneGarmentType: CanonicalPhysicalGarmentType;
  readonly presetId: Step1GarmentCardPresetId | null;
}

/**
 * Enumerates every active Step 1 base garment occurrence with its stable occurrence key.
 * - Legacy drafts omitting `selectedPresetIds`: 1 `base:<garmentType>` spec per garmentType.
 * - Preset-aware selections: 1 spec per selected preset (`base:<garmentType>` for the base owner,
 *   `base:preset:<presetId>` for sibling sleeves) plus any non-preset canonical types (e.g. legacy `agbada`).
 */
export const getStep1BaseGarmentSpecs = (
  selection: Pick<
    GarmentTypeStepSelection,
    | "garmentTypes"
    | "constructionByGarment"
    | "selectedPresetIds"
    | "constructionByPresetId"
    | "basePresetByGarment"
  >,
): Step1BaseGarmentSpec[] => {
  if (selection.selectedPresetIds === undefined) {
    return selection.garmentTypes.map((garmentType) => {
      const baseSpec = createStyleBaseGarmentSpec(garmentType);
      const preset = findStep1CardPresetForResolution(
        garmentType,
        selection.constructionByGarment[garmentType],
      );
      return {
        ...baseSpec,
        stepOneGarmentType: garmentType,
        presetId: preset?.id ?? null,
      };
    });
  }

  const presetIds = getSelectedStep1PresetIds(selection);
  const presetIdsByGarment = new Map<
    CanonicalPhysicalGarmentType,
    Step1GarmentCardPresetId[]
  >();
  for (const presetId of presetIds) {
    const preset = getStep1GarmentCardPresetById(presetId);
    if (!preset) continue;
    const list = presetIdsByGarment.get(preset.garmentType) || [];
    list.push(preset.id);
    presetIdsByGarment.set(preset.garmentType, list);
  }

  const specs: Step1BaseGarmentSpec[] = [];
  for (const garmentType of CANONICAL_PHYSICAL_GARMENT_TYPES) {
    const typePresets = presetIdsByGarment.get(garmentType);
    if (typePresets && typePresets.length > 0) {
      const baseOwnerPresetId = getBaseOwnerPresetIdForGarmentType(
        selection,
        garmentType,
      );
      const baseSpec = createStyleBaseGarmentSpec(garmentType);
      for (const presetId of typePresets) {
        specs.push({
          ...baseSpec,
          key:
            presetId === baseOwnerPresetId
              ? baseSpec.key
              : `base:preset:${presetId}`,
          stepOneGarmentType: garmentType,
          presetId,
        });
      }
    } else if (
      selection.garmentTypes.includes(garmentType) &&
      getStep1PrimaryPresetIdForGarmentType(garmentType) === null
    ) {
      const baseSpec = createStyleBaseGarmentSpec(garmentType);
      specs.push({
        ...baseSpec,
        stepOneGarmentType: garmentType,
        presetId: null,
      });
    }
  }
  return specs;
};

/**
 * Resolves the exact Step 1 preset ID owning a base garment key (`base:<type>` or `base:preset:<id>`).
 */
export const getStep1PresetIdForBaseGarmentKey = (
  selection: Pick<
    GarmentTypeStepSelection,
    | "garmentTypes"
    | "constructionByGarment"
    | "selectedPresetIds"
    | "constructionByPresetId"
    | "basePresetByGarment"
  >,
  garmentKey: string,
): Step1GarmentCardPresetId | null => {
  const fromPresetKey = parseBasePresetIdFromKey(garmentKey);
  if (fromPresetKey) return fromPresetKey;
  const baseGarmentType = parseBaseGarmentTypeFromKey(garmentKey);
  if (!baseGarmentType) return null;
  if (selection.selectedPresetIds !== undefined) {
    const owner = getBaseOwnerPresetIdForGarmentType(selection, baseGarmentType);
    return owner && getSelectedStep1PresetIds(selection).includes(owner)
      ? owner
      : null;
  }
  return (
    findStep1CardPresetForResolution(
      baseGarmentType,
      selection.constructionByGarment[baseGarmentType],
    )?.id ?? null
  );
};

/**
 * Main garment construction for an exact base garment key (`base:<type>` or
 * `base:preset:<presetId>`) or bare garmentType.
 */
export const getBaseConstructionForGarmentKey = (
  selection: Pick<GarmentTypeStepSelection, "constructionByGarment"> &
    Partial<
      Pick<
        GarmentTypeStepSelection,
        "selectedPresetIds" | "constructionByPresetId" | "basePresetByGarment"
      >
    >,
  garmentKeyOrType: string,
): GarmentConstructionPricingResolution | undefined => {
  const presetId = parseBasePresetIdFromKey(garmentKeyOrType);
  if (presetId) {
    const fromPresetMap = selection.constructionByPresetId?.[presetId];
    if (fromPresetMap) return fromPresetMap;
    if (
      selection.selectedPresetIds !== undefined &&
      !selection.selectedPresetIds
        .map((id) => (typeof id === "string" ? resolveStep1GarmentCardPresetId(id) : null))
        .includes(presetId)
    ) {
      return undefined;
    }
    const preset = getStep1GarmentCardPresetById(presetId);
    if (!preset) return undefined;
    const legacyResolution = selection.constructionByGarment[preset.garmentType];
    if (
      legacyResolution &&
      findStep1CardPresetForResolution(preset.garmentType, legacyResolution)?.id ===
        presetId
    ) {
      return legacyResolution;
    }
    return undefined;
  }

  const baseGarmentType = parseBaseGarmentTypeFromKey(garmentKeyOrType);
  if (baseGarmentType) {
    if (selection.selectedPresetIds !== undefined) {
      const baseOwnerPresetId = getBaseOwnerPresetIdForGarmentType(
        selection,
        baseGarmentType,
      );
      if (baseOwnerPresetId) {
        const selected = selection.selectedPresetIds
          .map((id) => (typeof id === "string" ? resolveStep1GarmentCardPresetId(id) : null));
        if (!selected.includes(baseOwnerPresetId)) {
          return undefined;
        }
        const fromPresetMap = selection.constructionByPresetId?.[baseOwnerPresetId];
        if (fromPresetMap) return fromPresetMap;
      }
    }
    return selection.constructionByGarment[baseGarmentType];
  }

  return selection.constructionByGarment[
    garmentKeyOrType as CanonicalPhysicalGarmentType
  ];
};

/**
 * Main garment construction for a key. Supports `base:<type>`, `base:preset:<presetId>`,
 * and bare garment type strings.
 */
export const getBaseGarmentConstruction = (
  selection: Pick<GarmentTypeStepSelection, "constructionByGarment"> &
    Partial<
      Pick<
        GarmentTypeStepSelection,
        "selectedPresetIds" | "constructionByPresetId" | "basePresetByGarment"
      >
    >,
  garmentKeyOrType: string,
): GarmentConstructionPricingResolution | undefined =>
  getBaseConstructionForGarmentKey(selection, garmentKeyOrType);

/** Physical type of a main garment occurrence identified by key (`base:<type>` or `base:preset:<presetId>`) or bare type. */
export const resolveBasePhysicalGarmentTypeForKey = (
  selection: Pick<GarmentTypeStepSelection, "constructionByGarment"> &
    Partial<
      Pick<
        GarmentTypeStepSelection,
        "selectedPresetIds" | "constructionByPresetId" | "basePresetByGarment"
      >
    >,
  garmentKeyOrType: string,
): CanonicalPhysicalGarmentType => {
  const stepOneType =
    parseBaseGarmentTypeFromKey(garmentKeyOrType) ??
    (garmentKeyOrType as CanonicalPhysicalGarmentType);
  return resolveConstructionPhysicalGarmentType(
    stepOneType,
    getBaseConstructionForGarmentKey(selection, garmentKeyOrType),
  );
};

/** Physical type of a main garment chosen in Step 1 as `stepOneType`. */
export const resolveBasePhysicalGarmentType = (
  selection: Pick<GarmentTypeStepSelection, "constructionByGarment"> &
    Partial<
      Pick<
        GarmentTypeStepSelection,
        "selectedPresetIds" | "constructionByPresetId" | "basePresetByGarment"
      >
    >,
  stepOneType: CanonicalPhysicalGarmentType,
): CanonicalPhysicalGarmentType =>
  resolveConstructionPhysicalGarmentType(
    stepOneType,
    getBaseConstructionForGarmentKey(selection, stepOneType),
  );

/**
 * Step 1 card label note for a card whose garment now has the other length.
 * Null when the garment still has the card's length.
 */
export const getStep1LengthSwitchNote = (
  selection: Pick<GarmentTypeStepSelection, "constructionByGarment"> &
    Partial<
      Pick<
        GarmentTypeStepSelection,
        "selectedPresetIds" | "constructionByPresetId" | "basePresetByGarment"
      >
    >,
  stepOneType: CanonicalPhysicalGarmentType,
): string | null => {
  const physical = resolveBasePhysicalGarmentType(selection, stepOneType);
  if (physical === stepOneType) return null;
  return getGarmentLength(physical) === "long"
    ? "Switched to Long Length in Step 4"
    : "Switched to Standard Length in Step 4";
};

export const getStep1LengthSwitchNoteForPreset = (
  selection: Pick<GarmentTypeStepSelection, "constructionByGarment"> &
    Partial<
      Pick<
        GarmentTypeStepSelection,
        "selectedPresetIds" | "constructionByPresetId" | "basePresetByGarment"
      >
    >,
  presetId: Step1GarmentCardPresetId,
): string | null => {
  const preset = getStep1GarmentCardPresetById(presetId);
  if (!preset) return null;
  const resolution =
    selection.constructionByPresetId?.[preset.id] ??
    (selection.selectedPresetIds === undefined
      ? selection.constructionByGarment[preset.garmentType]
      : undefined);
  const physical = resolveConstructionPhysicalGarmentType(
    preset.garmentType,
    resolution,
  );
  if (physical === preset.garmentType) return null;
  return getGarmentLength(physical) === "long"
    ? "Switched to Long Length in Step 4"
    : "Switched to Standard Length in Step 4";
};

/**
 * `additional:<type>:<n>` whose `<type>` is `garmentType` or its other length (an added garment
 * that Step 4 switched to the other length keeps its key).
 */
export const isAdditionalKeyOfGarmentLengthVariant = (
  garmentKey: string,
  garmentType: FabricGarmentType,
): boolean => {
  const keyType = parseAdditionalGarmentKeyType(garmentKey);
  return Boolean(keyType && areLengthVariantsOfSameGarment(keyType, garmentType));
};

/**
 * When 2+ sibling sleeve presets of the same garment family are active in Step 1,
 * returns e.g. "Standard Shirt — Short Sleeve" / "Standard Shirt — Long Sleeve"
 * so Steps 2–7 distinguish siblings consistently without touching single-garment labels.
 */
export const resolveStep1SiblingSleeveDisplayLabel = (
  selection:
    | (Pick<GarmentTypeStepSelection, "garmentTypes" | "constructionByGarment"> &
        Partial<
          Pick<
            GarmentTypeStepSelection,
            "selectedPresetIds" | "constructionByPresetId" | "basePresetByGarment"
          >
        >)
    | null
    | undefined,
  garmentKey: string,
  physicalGarmentType?: FabricGarmentType | null,
): string | null => {
  if (!selection) return null;
  const presetId = getStep1PresetIdForBaseGarmentKey(selection, garmentKey);
  if (!presetId) return null;
  const preset = getStep1GarmentCardPresetById(presetId);
  if (!preset) return null;
  const selectedPresets = getSelectedStep1PresetIds(selection)
    .map((id) => getStep1GarmentCardPresetById(id))
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
  const siblingCount = selectedPresets.filter(
    (entry) => entry.garmentType === preset.garmentType,
  ).length;
  if (siblingCount < 2) return null;
  const separatorIndex = preset.label.indexOf(" — ");
  const suffix =
    separatorIndex >= 0 ? preset.label.slice(separatorIndex + 3) : null;
  if (!suffix) return preset.label;
  const displayType =
    physicalGarmentType &&
    areLengthVariantsOfSameGarment(physicalGarmentType, preset.garmentType)
      ? physicalGarmentType
      : preset.garmentType;
  return `${getStep1GarmentDisplayLabel(displayType)} — ${suffix}`;
};
