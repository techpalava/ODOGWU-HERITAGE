import type {
  CanonicalPhysicalGarmentType,
  CustomDetailOption,
  CustomDetailSelectionGroup,
  FabricGarmentType,
  GarmentConstructionPriceComponent,
  GarmentConstructionPricingResolution,
  Step1GarmentCardPresetId,
} from "../types.js";
export type {
  GarmentConstructionPriceComponent,
  GarmentConstructionPricingFailureCode,
  GarmentConstructionPricingResolution,
  ResolvedGarmentConstructionPricing,
  Step1GarmentCardPresetId,
  UnresolvedGarmentConstructionPricing,
} from "../types.js";
import {
  STYLE_BASE_GARMENT_TYPES,
  createStyleBaseGarmentSpec,
  getDefaultGarmentDetailsForSpec,
} from "../config/StyleFabricCapacityConfig.js";
import {
  isClothingPriceSelectionGroup,
  sortCustomDetailOptions,
} from "./catalogHelpers.js";
import {
  DRESS_LONG_LENGTH_LONG_SLEEVE_OPTION_ID,
  DRESS_LONG_LENGTH_MID_SLEEVE_OPTION_ID,
  DRESS_STANDARD_LONG_SLEEVE_OPTION_ID,
  DRESS_STANDARD_MID_SLEEVE_OPTION_ID,
  SHIRT_LONG_LENGTH_LONG_SLEEVE_OPTION_ID,
  SHIRT_STANDARD_LONG_SLEEVE_OPTION_ID,
  resolveLegacySleeveConstructionOptionId,
} from "./sleeveConstruction.js";

export const CANONICAL_PHYSICAL_GARMENT_TYPES: readonly CanonicalPhysicalGarmentType[] = [
  ...STYLE_BASE_GARMENT_TYPES,
] as CanonicalPhysicalGarmentType[];

/**
 * Customer-selectable Step 1 garment keys. Agbada remains canonical/internal only.
 * Suit Jacket and Waistcoat are customer-selectable in Phase 3.
 */
export type CustomerSelectableGarmentType = Exclude<
  CanonicalPhysicalGarmentType,
  "agbada"
>;

/**
 * Authoritative customer-facing garment picker list for Design Studio.
 * Agbada remains canonical/internal but is hidden from NEW customer selection.
 * Suit Jacket and Waistcoat are customer-selectable in Phase 3.
 * Excludes `other` (not a customer base garment card).
 */
export const CUSTOMER_SELECTABLE_GARMENT_TYPES: readonly CanonicalPhysicalGarmentType[] =
  CANONICAL_PHYSICAL_GARMENT_TYPES.filter(
    (garmentType) => garmentType !== "agbada",
  );

const customerSelectableGarmentTypeRank = (
  garmentType: FabricGarmentType,
): number => {
  const index = CUSTOMER_SELECTABLE_GARMENT_TYPES.indexOf(
    garmentType as CanonicalPhysicalGarmentType,
  );
  return index === -1 ? CUSTOMER_SELECTABLE_GARMENT_TYPES.length : index;
};

/**
 * Stable order for customer garment rows such as Step 5 assign lists.
 * Rank comes from CUSTOMER_SELECTABLE_GARMENT_TYPES. Repeated instances of
 * one type keep the order they already had. Types outside that list stay
 * at the end.
 */
export const orderByCustomerSelectableGarmentType = <T>(
  items: readonly T[],
  garmentTypeOf: (item: T) => FabricGarmentType,
): T[] =>
  items
    .map((item, index) => ({ item, index }))
    .sort((left, right) => {
      const byType =
        customerSelectableGarmentTypeRank(garmentTypeOf(left.item)) -
        customerSelectableGarmentTypeRank(garmentTypeOf(right.item));
      return byType || left.index - right.index;
    })
    .map(({ item }) => item);

/** Approved Step 1 display order; canonical selection ordering remains unchanged. */
export const STEP_1_SELECTABLE_GARMENT_TYPES: readonly CanonicalPhysicalGarmentType[] = [
  "shirt",
  "kaftan",
  "dress",
  "full_length_gown",
  "standard_shorts",
  "bum_shorts",
  "trouser",
  "skirt",
  "long_skirt",
  "suit_jacket",
  "waistcoat",
];

const step1GarmentDisplayRank = (garmentType: FabricGarmentType): number => {
  const index = STEP_1_SELECTABLE_GARMENT_TYPES.indexOf(
    garmentType as CanonicalPhysicalGarmentType,
  );
  return index === -1 ? STEP_1_SELECTABLE_GARMENT_TYPES.length : index;
};

/**
 * Stable order matching the Step 1 Garment Type cards.
 * Rank comes from STEP_1_SELECTABLE_GARMENT_TYPES, the same list those cards
 * render. The Add Additional Garment buttons use this so their order stays
 * tied to that screen. Repeated instances of one type keep the order they
 * already had. Types outside that list stay at the end.
 */
export const orderByStep1GarmentDisplayOrder = <T>(
  items: readonly T[],
  garmentTypeOf: (item: T) => FabricGarmentType,
): T[] =>
  items
    .map((item, index) => ({ item, index }))
    .sort((left, right) => {
      const byType =
        step1GarmentDisplayRank(garmentTypeOf(left.item)) -
        step1GarmentDisplayRank(garmentTypeOf(right.item));
      return byType || left.index - right.index;
    })
    .map(({ item }) => item);

/**
 * The Step 1 catalogue owns the customer-facing name of a physical garment.
 * Stable garment IDs intentionally remain separate from this presentation data.
 */
export const STEP_1_GARMENT_DISPLAY_LABELS: Readonly<
  Record<CanonicalPhysicalGarmentType, string>
> = {
  shirt: "Standard Shirt",
  trouser: "Trouser",
  skirt: "Standard Skirt",
  long_skirt: "Long Skirt",
  standard_shorts: "Standard Nikka Shorts",
  bum_shorts: "Standard Bum Shorts",
  dress: "Standard Dress",
  kaftan: "Long Shirt",
  full_length_gown: "Long Dress",
  agbada: "Long Shirt (Agbada)",
  suit_jacket: "Suit Jacket",
  waistcoat: "Waistcoat",
};

/**
 * Approved plain description for Standard Nikka Shorts.
 * Other garments have no approved description and must not gain one here.
 */
export const NIKKA_PLAIN_DESCRIPTION =
  "Nikka: native-style shorts that end at or just below the knee.";

/** @deprecated Use NIKKA_PLAIN_DESCRIPTION. */
export const KNICKER_PLAIN_DESCRIPTION = NIKKA_PLAIN_DESCRIPTION;

const STEP_1_GARMENT_PLAIN_DESCRIPTIONS: Partial<
  Record<CanonicalPhysicalGarmentType, string>
> = {
  standard_shorts: NIKKA_PLAIN_DESCRIPTION,
};

export const getStep1GarmentPlainDescription = (
  garmentType: FabricGarmentType,
): string | null =>
  garmentType === "other"
    ? null
    : (STEP_1_GARMENT_PLAIN_DESCRIPTIONS[garmentType] ?? null);

export const getStep1GarmentDisplayLabel = (
  garmentType: FabricGarmentType,
): string =>
  garmentType === "other"
    ? "Other Garment"
    : STEP_1_GARMENT_DISPLAY_LABELS[garmentType];

const CUSTOMER_SELECTABLE_GARMENT_TYPE_SET = new Set<CanonicalPhysicalGarmentType>(
  CUSTOMER_SELECTABLE_GARMENT_TYPES,
);

export const getCustomerSelectableGarmentTypes = (
  selectedGarmentTypes: readonly FabricGarmentType[],
): CanonicalPhysicalGarmentType[] =>
  CUSTOMER_SELECTABLE_GARMENT_TYPES.filter((garmentType) =>
    selectedGarmentTypes.includes(garmentType),
  );

export const getStep1SelectableGarmentTypes = getCustomerSelectableGarmentTypes;

export const isCustomerSelectableGarmentType = (
  garmentType: FabricGarmentType,
): garmentType is CanonicalPhysicalGarmentType =>
  CUSTOMER_SELECTABLE_GARMENT_TYPE_SET.has(
    garmentType as CanonicalPhysicalGarmentType,
  );

export const isStep1SelectableGarmentType = isCustomerSelectableGarmentType;

const CANONICAL_PHYSICAL_GARMENT_TYPE_SET = new Set<FabricGarmentType>(
  CANONICAL_PHYSICAL_GARMENT_TYPES,
);

export const isCanonicalPhysicalGarmentType = (
  garmentType: FabricGarmentType,
): garmentType is CanonicalPhysicalGarmentType =>
  CANONICAL_PHYSICAL_GARMENT_TYPE_SET.has(garmentType);

const isValidConstructionOption = (
  option: CustomDetailOption,
  selectionGroup: CustomDetailSelectionGroup,
): boolean =>
  option.active &&
  option.selectionGroup === selectionGroup &&
  isClothingPriceSelectionGroup(option.selectionGroup) &&
  !option.informational &&
  !option.requiresEvaluation &&
  Number.isFinite(option.priceCents) &&
  option.priceCents > 0;

/**
 * Resolves Step 1 base garment construction from the normalized Admin catalog.
 * Demographic applicability is deliberately ignored here; later Custom Details
 * continue to apply their existing demographic rules.
 */
export const resolveGarmentConstructionPricing = (
  garmentType: FabricGarmentType,
  normalizedCatalog: readonly CustomDetailOption[],
): GarmentConstructionPricingResolution => {
  if (!CANONICAL_PHYSICAL_GARMENT_TYPE_SET.has(garmentType)) {
    return {
      status: "unresolved",
      garmentType,
      code: "unsupported_garment",
    };
  }
  const canonicalGarmentType = garmentType as CanonicalPhysicalGarmentType;

  const configuredDetails = getDefaultGarmentDetailsForSpec(
    createStyleBaseGarmentSpec(canonicalGarmentType),
  );
  const constructionComponents = Object.entries(configuredDetails || {}).filter(
    ([selectionGroup]) =>
      isClothingPriceSelectionGroup(
        selectionGroup as CustomDetailSelectionGroup,
      ),
  ) as Array<[CustomDetailSelectionGroup, string | string[]]>;

  if (constructionComponents.length === 0) {
    return {
      status: "unresolved",
      garmentType,
      code: "missing_construction_configuration",
    };
  }

  const resolvedComponents: GarmentConstructionPriceComponent[] = [];
  for (const [selectionGroup, configuredSelection] of constructionComponents) {
    const configuredOptionId = Array.isArray(configuredSelection)
      ? configuredSelection[0]
      : configuredSelection;
    const candidates = sortCustomDetailOptions(
      normalizedCatalog.filter((option) =>
        isValidConstructionOption(option, selectionGroup),
      ),
    );
    // Each Step 1 garment carries its own ordered construction defaults. The
    // first configured value is authoritative; never substitute a generic
    // selection-group default from a different garment profile.
    const option = candidates.find((candidate) => candidate.id === configuredOptionId);

    if (!option) {
      return {
        status: "unresolved",
        garmentType,
        code: "missing_catalog_option",
        selectionGroup,
        expectedOptionId: configuredOptionId,
      };
    }

    resolvedComponents.push({
      componentKey: `${canonicalGarmentType}:${selectionGroup}:${option.id}`,
      optionId: option.id,
      selectionGroup,
      priceCents: option.priceCents,
      price: option.priceCents / 100,
    });
  }

  const totalPriceCents = resolvedComponents.reduce(
    (total, component) => total + component.priceCents,
    0,
  );

  return {
    status: "resolved",
    garmentType: canonicalGarmentType,
    components: resolvedComponents,
    totalPriceCents,
    totalPrice: totalPriceCents / 100,
  };
};

export type LegacyStep1GarmentCardPresetId =
  | "dress_sleeveless_or_short"
  | "dress_mid_or_long"
  | "full_length_gown_sleeveless_or_short"
  | "full_length_gown_mid_or_long";

export const LEGACY_STEP1_GARMENT_CARD_PRESET_ID_MAP: Readonly<
  Record<LegacyStep1GarmentCardPresetId, Step1GarmentCardPresetId>
> = {
  dress_sleeveless_or_short: "dress_sleeveless",
  dress_mid_or_long: "dress_long_sleeve",
  full_length_gown_sleeveless_or_short: "full_length_gown_sleeveless",
  full_length_gown_mid_or_long: "full_length_gown_long_sleeve",
};

export const resolveStep1GarmentCardPresetId = (
  presetId: string,
): Step1GarmentCardPresetId | null => {
  const mapped =
    LEGACY_STEP1_GARMENT_CARD_PRESET_ID_MAP[
    presetId as LegacyStep1GarmentCardPresetId
    ];
  if (mapped) return mapped;
  return STEP_1_GARMENT_CARD_PRESET_BY_ID.has(
    presetId as Step1GarmentCardPresetId,
  )
    ? (presetId as Step1GarmentCardPresetId)
    : null;
};

export type Step1CategoryGroupId = "shirts" | "dresses" | "skirts" | "trousers_and_shorts" | "suits";

export interface Step1CategorySubGroup {
  readonly subGroupId: string;
  readonly title: string;
  readonly helper: string;
  readonly presetIds: readonly Step1GarmentCardPresetId[];
}

export interface Step1CategoryGroup {
  readonly groupId: Step1CategoryGroupId;
  readonly title: string;
  readonly helper: string;
  readonly presetIds: readonly Step1GarmentCardPresetId[];
  readonly subGroups?: readonly Step1CategorySubGroup[];
}

export interface Step1GarmentCardPreset {
  readonly id: Step1GarmentCardPresetId;
  readonly garmentType: CustomerSelectableGarmentType;
  readonly label: string;
  readonly selectionGroup: CustomDetailSelectionGroup;
  readonly optionId: string;
  /**
   * Allowed Step 4 construction option IDs for base Step 1 occurrences.
   * - Single-element array (shirts, dresses, skirts): construction is locked in Step 1 and hidden in Step 4.
   * - Null (trouser, standard_shorts, bum_shorts): fastening remains editable in Step 4.
   */
  readonly step4AllowedOptionIds: readonly string[] | null;
  readonly referenceImageVariant: "primary" | "secondary";
  /**
   * When true, rendered inside its parent group controls (e.g. Women's Suit trouser toggle)
   * instead of emitting a separate standalone Step 1 reference photo card.
   */
  readonly compactInGroupOnly?: boolean;
}

/**
 * Canonical 21-preset Step 1 registry.
 * Prices are never hardcoded here — every preset resolves its price dynamically
 * from the normalized Admin CustomDetailOption catalogue.
 */
export const STEP_1_GARMENT_CARD_PRESETS: readonly Step1GarmentCardPreset[] = [
  {
    id: "shirt_short_sleeve",
    garmentType: "shirt",
    label: "Standard Shirt — Short Sleeve",
    selectionGroup: "shirt_construction",
    optionId: "shirt_std_short",
    step4AllowedOptionIds: ["shirt_std_short"],
    referenceImageVariant: "primary",
  },
  {
    id: "shirt_long_sleeve",
    garmentType: "shirt",
    label: "Standard Shirt — Long Sleeve",
    selectionGroup: "shirt_construction",
    optionId: SHIRT_STANDARD_LONG_SLEEVE_OPTION_ID,
    step4AllowedOptionIds: [SHIRT_STANDARD_LONG_SLEEVE_OPTION_ID],
    referenceImageVariant: "secondary",
  },
  {
    id: "kaftan_short_sleeve",
    garmentType: "kaftan",
    label: "Long Shirt — Short Sleeve",
    selectionGroup: "shirt_construction",
    optionId: "shirt_long_short",
    step4AllowedOptionIds: ["shirt_long_short"],
    referenceImageVariant: "primary",
  },
  {
    id: "kaftan_long_sleeve",
    garmentType: "kaftan",
    label: "Long Shirt — Long Sleeve",
    selectionGroup: "shirt_construction",
    optionId: SHIRT_LONG_LENGTH_LONG_SLEEVE_OPTION_ID,
    step4AllowedOptionIds: [SHIRT_LONG_LENGTH_LONG_SLEEVE_OPTION_ID],
    referenceImageVariant: "secondary",
  },
  {
    id: "dress_sleeveless",
    garmentType: "dress",
    label: "Standard Dress — Sleeveless",
    selectionGroup: "dress_construction",
    optionId: "dress_std_sleeveless",
    step4AllowedOptionIds: ["dress_std_sleeveless"],
    referenceImageVariant: "primary",
  },
  {
    id: "dress_short_sleeve",
    garmentType: "dress",
    label: "Standard Dress — Short Sleeve",
    selectionGroup: "dress_construction",
    optionId: "dress_std_short",
    step4AllowedOptionIds: ["dress_std_short"],
    referenceImageVariant: "primary",
  },
  {
    id: "dress_mid_sleeve",
    garmentType: "dress",
    label: "Standard Dress — Mid Sleeve",
    selectionGroup: "dress_construction",
    optionId: DRESS_STANDARD_MID_SLEEVE_OPTION_ID,
    step4AllowedOptionIds: [DRESS_STANDARD_MID_SLEEVE_OPTION_ID],
    referenceImageVariant: "secondary",
  },
  {
    id: "dress_long_sleeve",
    garmentType: "dress",
    label: "Standard Dress — Long Sleeve",
    selectionGroup: "dress_construction",
    optionId: DRESS_STANDARD_LONG_SLEEVE_OPTION_ID,
    step4AllowedOptionIds: [DRESS_STANDARD_LONG_SLEEVE_OPTION_ID],
    referenceImageVariant: "secondary",
  },
  {
    id: "full_length_gown_sleeveless",
    garmentType: "full_length_gown",
    label: "Long Dress — Sleeveless",
    selectionGroup: "dress_construction",
    optionId: "dress_long_sleeveless",
    step4AllowedOptionIds: ["dress_long_sleeveless"],
    referenceImageVariant: "primary",
  },
  {
    id: "full_length_gown_short_sleeve",
    garmentType: "full_length_gown",
    label: "Long Dress — Short Sleeve",
    selectionGroup: "dress_construction",
    optionId: "dress_long_short",
    step4AllowedOptionIds: ["dress_long_short"],
    referenceImageVariant: "primary",
  },
  {
    id: "full_length_gown_mid_sleeve",
    garmentType: "full_length_gown",
    label: "Long Dress — Mid Sleeve",
    selectionGroup: "dress_construction",
    optionId: DRESS_LONG_LENGTH_MID_SLEEVE_OPTION_ID,
    step4AllowedOptionIds: [DRESS_LONG_LENGTH_MID_SLEEVE_OPTION_ID],
    referenceImageVariant: "secondary",
  },
  {
    id: "full_length_gown_long_sleeve",
    garmentType: "full_length_gown",
    label: "Long Dress — Long Sleeve",
    selectionGroup: "dress_construction",
    optionId: DRESS_LONG_LENGTH_LONG_SLEEVE_OPTION_ID,
    step4AllowedOptionIds: [DRESS_LONG_LENGTH_LONG_SLEEVE_OPTION_ID],
    referenceImageVariant: "secondary",
  },
  {
    id: "skirt",
    garmentType: "skirt",
    label: "Standard Skirt",
    selectionGroup: "skirt_length",
    optionId: "skirt_std",
    step4AllowedOptionIds: ["skirt_std"],
    referenceImageVariant: "primary",
  },
  {
    id: "long_skirt",
    garmentType: "long_skirt",
    label: "Long Skirt",
    selectionGroup: "skirt_length",
    optionId: "skirt_long",
    step4AllowedOptionIds: ["skirt_long"],
    referenceImageVariant: "primary",
  },
  {
    id: "trouser",
    garmentType: "trouser",
    label: "Trouser",
    selectionGroup: "trouser_fastening",
    optionId: "trouser_rope",
    step4AllowedOptionIds: null,
    referenceImageVariant: "primary",
  },
  {
    id: "standard_shorts",
    garmentType: "standard_shorts",
    label: "Standard Nikka Shorts",
    selectionGroup: "standard_shorts_fastening",
    optionId: "shorts_std_rope",
    step4AllowedOptionIds: null,
    referenceImageVariant: "primary",
  },
  {
    id: "bum_shorts",
    garmentType: "bum_shorts",
    label: "Standard Bum Shorts",
    selectionGroup: "bum_shorts_fastening",
    optionId: "bum_rope",
    step4AllowedOptionIds: null,
    referenceImageVariant: "primary",
  },
  {
    id: "male_suit_jacket",
    garmentType: "suit_jacket",
    label: "Suit Jacket — Male",
    selectionGroup: "suit_jacket_construction",
    optionId: "suit_jacket_single_breasted",
    step4AllowedOptionIds: ["suit_jacket_single_breasted"],
    referenceImageVariant: "primary",
  },
  {
    id: "male_waistcoat",
    garmentType: "waistcoat",
    label: "Waistcoat (Men)",
    selectionGroup: "waistcoat_construction",
    optionId: "waistcoat_single_breasted",
    step4AllowedOptionIds: ["waistcoat_single_breasted"],
    referenceImageVariant: "primary",
  },
  {
    id: "female_suit_jacket",
    garmentType: "suit_jacket",
    label: "Suit Jacket — Female",
    selectionGroup: "suit_jacket_construction",
    optionId: "suit_jacket_single_breasted",
    step4AllowedOptionIds: ["suit_jacket_single_breasted"],
    referenceImageVariant: "secondary",
  },
  {
    id: "female_suit_trouser",
    garmentType: "trouser",
    label: "Trouser — Female Suit",
    selectionGroup: "trouser_fastening",
    optionId: "trouser_rope",
    step4AllowedOptionIds: null,
    referenceImageVariant: "primary",
    compactInGroupOnly: true,
  },
];

const STEP_1_GARMENT_CARD_PRESET_BY_ID = new Map<
  Step1GarmentCardPresetId,
  Step1GarmentCardPreset
>(STEP_1_GARMENT_CARD_PRESETS.map((preset) => [preset.id, preset]));

export const getStep1GarmentCardPresetById = (
  presetId: string,
): Step1GarmentCardPreset | null => {
  const resolvedId = resolveStep1GarmentCardPresetId(presetId);
  return resolvedId
    ? STEP_1_GARMENT_CARD_PRESET_BY_ID.get(resolvedId) ?? null
    : null;
};

export const getStep1GarmentCardPresetsForType = (
  garmentType: FabricGarmentType,
): readonly Step1GarmentCardPreset[] =>
  STEP_1_GARMENT_CARD_PRESETS.filter(
    (preset) => preset.garmentType === garmentType,
  );

export const getStep1PrimaryPresetIdForGarmentType = (
  garmentType: FabricGarmentType,
): Step1GarmentCardPresetId | null =>
  getStep1GarmentCardPresetsForType(garmentType)[0]?.id ?? null;

export const getStep1PresetSleeveShortLabel = (
  preset: Pick<Step1GarmentCardPreset, "label">,
): string => {
  const dashIndex = preset.label.indexOf(" — ");
  return dashIndex >= 0 ? preset.label.slice(dashIndex + 3) : preset.label;
};

/** Category group IDs used by the UX grid. */
/**
 * Step 1 category grouping definition — 5 clear Category Group Cards.
 * Groups all 21 `STEP_1_GARMENT_CARD_PRESETS` without dropping or duplicating any preset.
 */
export const STEP_1_GARMENT_CATEGORY_GROUPS: readonly Step1CategoryGroup[] = [
  {
    groupId: "shirts",
    title: "Shirts",
    helper: "Select one or more sleeves",
    presetIds: [
      "shirt_short_sleeve",
      "shirt_long_sleeve",
      "kaftan_short_sleeve",
      "kaftan_long_sleeve",
    ] as const,
    subGroups: [
      {
        subGroupId: "standard_shirt",
        title: "Standard Shirt",
        helper: "Select one or more sleeves",
        presetIds: [
          "shirt_short_sleeve",
          "shirt_long_sleeve",
        ] as const,
      },
      {
        subGroupId: "long_shirt",
        title: "Long Shirt",
        helper: "Select one or more sleeves",
        presetIds: [
          "kaftan_short_sleeve",
          "kaftan_long_sleeve",
        ] as const,
      },
    ],
  },
  {
    groupId: "dresses",
    title: "Dresses",
    helper: "Select one or more sleeves",
    presetIds: [
      "dress_sleeveless",
      "dress_short_sleeve",
      "dress_mid_sleeve",
      "dress_long_sleeve",
      "full_length_gown_sleeveless",
      "full_length_gown_short_sleeve",
      "full_length_gown_mid_sleeve",
      "full_length_gown_long_sleeve",
    ] as const,
    subGroups: [
      {
        subGroupId: "standard_dress",
        title: "Standard Dress",
        helper: "Select one or more sleeves",
        presetIds: [
          "dress_sleeveless",
          "dress_short_sleeve",
          "dress_mid_sleeve",
          "dress_long_sleeve",
        ] as const,
      },
      {
        subGroupId: "long_dress",
        title: "Long Dress",
        helper: "Select one or more sleeves",
        presetIds: [
          "full_length_gown_sleeveless",
          "full_length_gown_short_sleeve",
          "full_length_gown_mid_sleeve",
          "full_length_gown_long_sleeve",
        ] as const,
      },
    ],
  },
  {
    groupId: "skirts",
    title: "Skirts",
    helper: "Select one or both",
    presetIds: [
      "skirt",
      "long_skirt",
    ] as const,
  },
  {
    groupId: "trousers_and_shorts",
    title: "Trousers & Shorts",
    helper: "Select any combination",
    presetIds: [
      "trouser",
      "standard_shorts",
      "bum_shorts",
    ] as const,
  },
  {
    groupId: "suits",
    title: "Suits",
    helper: "Choose Male Suit or Female Suit — order a complete set or individual pieces",
    presetIds: [
      "male_suit_jacket",
      "male_waistcoat",
      "female_suit_jacket",
      "female_suit_trouser",
    ] as const,
    subGroups: [
      {
        subGroupId: "male_suit",
        title: "Male Suit",
        helper: "Top, Waistcoat (Men only), or full set",
        presetIds: ["male_suit_jacket", "male_waistcoat"] as const,
      },
      {
        subGroupId: "female_suit",
        title: "Female Suit",
        helper: "Top, Trouser, Standard Skirt, or Long Skirt",
        presetIds: ["female_suit_jacket"] as const,
      },
    ],
  },
] as const;

/**
 * Resolves exact garment construction pricing for an explicit optionId from the
 * normalized Admin catalogue without hardcoding prices or double-adding components.
 */
export const resolveGarmentConstructionPricingForOptionId = (
  garmentType: FabricGarmentType,
  optionId: string,
  normalizedCatalog: readonly CustomDetailOption[],
): GarmentConstructionPricingResolution => {
  if (!CANONICAL_PHYSICAL_GARMENT_TYPE_SET.has(garmentType)) {
    return {
      status: "unresolved",
      garmentType,
      code: "unsupported_garment",
    };
  }
  const canonicalGarmentType = garmentType as CanonicalPhysicalGarmentType;
  const configuredDetails = getDefaultGarmentDetailsForSpec(
    createStyleBaseGarmentSpec(canonicalGarmentType),
  );
  const constructionComponents = Object.entries(configuredDetails || {}).filter(
    ([selectionGroup]) =>
      isClothingPriceSelectionGroup(
        selectionGroup as CustomDetailSelectionGroup,
      ),
  ) as Array<[CustomDetailSelectionGroup, string | string[]]>;

  if (constructionComponents.length === 0) {
    return {
      status: "unresolved",
      garmentType,
      code: "missing_construction_configuration",
    };
  }

  const normalizedOptionId = resolveLegacySleeveConstructionOptionId(
    optionId,
    canonicalGarmentType,
  );
  const explicitCatalogOption = normalizedCatalog.find(
    (candidate) => candidate.id === normalizedOptionId,
  );
  const targetSelectionGroup =
    constructionComponents.length === 1
      ? constructionComponents[0][0]
      : explicitCatalogOption &&
        constructionComponents.some(
          ([selectionGroup]) =>
            selectionGroup === explicitCatalogOption.selectionGroup,
        )
        ? explicitCatalogOption.selectionGroup
        : constructionComponents[0][0];

  const resolvedComponents: GarmentConstructionPriceComponent[] = [];
  for (const [selectionGroup, configuredSelection] of constructionComponents) {
    const expectedOptionId =
      selectionGroup === targetSelectionGroup
        ? normalizedOptionId
        : Array.isArray(configuredSelection)
          ? configuredSelection[0]
          : configuredSelection;
    const candidates = sortCustomDetailOptions(
      normalizedCatalog.filter((option) =>
        isValidConstructionOption(option, selectionGroup),
      ),
    );
    const option = candidates.find(
      (candidate) => candidate.id === expectedOptionId,
    );
    if (!option) {
      return {
        status: "unresolved",
        garmentType,
        code: "missing_catalog_option",
        selectionGroup,
        expectedOptionId,
      };
    }
    resolvedComponents.push({
      componentKey: `${canonicalGarmentType}:${selectionGroup}:${option.id}`,
      optionId: option.id,
      selectionGroup,
      priceCents: option.priceCents,
      price: option.priceCents / 100,
    });
  }

  const totalPriceCents = resolvedComponents.reduce(
    (total, component) => total + component.priceCents,
    0,
  );

  return {
    status: "resolved",
    garmentType: canonicalGarmentType,
    components: resolvedComponents,
    totalPriceCents,
    totalPrice: totalPriceCents / 100,
  };
};

const extractOptionIdForSelectionGroup = (
  resolutionOrOptionId:
    | GarmentConstructionPricingResolution
    | string
    | null
    | undefined,
  selectionGroup: CustomDetailSelectionGroup,
): string | null => {
  if (typeof resolutionOrOptionId === "string") {
    return resolutionOrOptionId.trim() || null;
  }
  if (!resolutionOrOptionId) return null;
  if (resolutionOrOptionId.status === "resolved") {
    return (
      resolutionOrOptionId.components.find(
        (component) => component.selectionGroup === selectionGroup,
      )?.optionId ?? null
    );
  }
  return resolutionOrOptionId.expectedOptionId ?? null;
};

/**
 * Maps any persisted/active construction resolution or optionId (including legacy
 * combined dress sleeve IDs) back to its exact active Step 1 card preset.
 */
export const findStep1CardPresetForResolution = (
  garmentType: FabricGarmentType,
  resolutionOrOptionId?:
    | GarmentConstructionPricingResolution
    | string
    | null,
): Step1GarmentCardPreset | null => {
  const presetsForType = STEP_1_GARMENT_CARD_PRESETS.filter(
    (preset) => preset.garmentType === garmentType,
  );
  if (presetsForType.length === 0) return null;
  if (presetsForType.length === 1) return presetsForType[0];

  const primaryGroup = presetsForType[0].selectionGroup;
  const rawOptionId = extractOptionIdForSelectionGroup(
    resolutionOrOptionId,
    primaryGroup,
  );
  if (!rawOptionId) return presetsForType[0];

  const normalizedOptionId = resolveLegacySleeveConstructionOptionId(
    rawOptionId,
    `${garmentType} ${primaryGroup}`,
  );

  const exactMatch = presetsForType.find(
    (preset) =>
      preset.optionId === normalizedOptionId ||
      preset.step4AllowedOptionIds?.includes(normalizedOptionId) === true,
  );
  if (exactMatch) return exactMatch;

  // Legacy length-switched drafts (e.g. Standard Shirt card switched to Long Shirt
  // Long Sleeve in Step 4) still hydrate to the matching sleeve tier on their card.
  if (
    primaryGroup === "shirt_construction" &&
    normalizedOptionId.endsWith("_midlong")
  ) {
    return presetsForType[1];
  }
  if (primaryGroup === "dress_construction") {
    if (normalizedOptionId.endsWith("_short")) {
      return presetsForType.find((p) => p.optionId.endsWith("_short")) ?? presetsForType[0];
    }
    if (normalizedOptionId.endsWith("_mid")) {
      return presetsForType.find((p) => p.optionId.endsWith("_mid")) ?? presetsForType[2];
    }
    if (
      normalizedOptionId.endsWith("_long") ||
      normalizedOptionId.endsWith("_midlong")
    ) {
      return presetsForType.find((p) => p.optionId.endsWith("_long")) ?? presetsForType[3];
    }
  }
  return presetsForType[0];
};

/**
 * Returns the allowed Step 4 construction option IDs for a Step 1 garment.
 * - Single ID (shirts, dresses, skirts, suit jackets, waistcoats): construction is locked in Step 1 and hidden in Step 4.
 * - Null (trouser, shorts, agbada): Step 4 keeps the fastening/construction group editable.
 */
export const getAllowedStep4ConstructionOptionIdsForBaseGarment = (
  garmentType: FabricGarmentType,
  step1Resolution?: GarmentConstructionPricingResolution | string | null,
): readonly string[] | null => {
  const presetsForType = STEP_1_GARMENT_CARD_PRESETS.filter(
    (preset) => preset.garmentType === garmentType,
  );
  if (presetsForType.length === 0) return null;

  // Preserve legacy saved drafts where a base dress already holds the other length's
  // sleeve option by matching across all presets in the same selectionGroup first.
  const selectionGroup = presetsForType[0].selectionGroup;
  const rawOptionId = extractOptionIdForSelectionGroup(
    step1Resolution,
    selectionGroup,
  );
  if (rawOptionId) {
    const normalizedOptionId = resolveLegacySleeveConstructionOptionId(
      rawOptionId,
      `${garmentType} ${selectionGroup}`,
    );
    const matchedPreset = STEP_1_GARMENT_CARD_PRESETS.find(
      (preset) =>
        preset.selectionGroup === selectionGroup &&
        (preset.optionId === normalizedOptionId ||
          preset.step4AllowedOptionIds?.includes(normalizedOptionId) === true),
    );
    if (matchedPreset) return matchedPreset.step4AllowedOptionIds;
  }

  const preset = findStep1CardPresetForResolution(garmentType, step1Resolution);
  return preset?.step4AllowedOptionIds ?? null;
};

export const isBaseGarmentConstructionLockedInStep4 = (
  garmentType: FabricGarmentType,
  step1Resolution?: GarmentConstructionPricingResolution | string | null,
): boolean => {
  const allowed = getAllowedStep4ConstructionOptionIdsForBaseGarment(
    garmentType,
    step1Resolution,
  );
  return allowed !== null && allowed.length === 1;
};
