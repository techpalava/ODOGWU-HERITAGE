import {
  getBaseGarmentConstruction,
  getStep1BaseGarmentSpecs,
} from "./garmentLengthVariant.js";
import {
  ADDITIONAL_CLOTHES_COST_SECTION_ORDER,
  CUSTOM_DETAIL_SELECTION_GROUP_SUMMARY_TITLE,
  isCustomerAvailableCustomDetailSelectionGroup,
  isCustomerVisibleAdditionalClothesCostForGarment,
  type CustomDetailParentSectionId,
} from "../config/GarmentDetailsConfig";
import { resolveAdditionalGarmentPolicyCandidates } from "../config/AdditionalGarmentPolicy";
import {
  applyLegacyStyleFabricCapacityConfig,
  getStyleBaseFabricCapacityComposition,
} from "../config/StyleFabricCapacityConfig";
import type {
  AdditionalGarmentConstructionStateV1,
  CanonicalPhysicalGarmentType,
  CustomDetailOption,
  CustomDetailSelectionGroup,
  FabricGarmentAssignment,
  GarmentConstructionPricingResolution,
  GarmentTypeStepSelection,
  StyleCategory,
} from "../types";
import { sortCustomDetailOptions } from "./catalogHelpers";
import { isCustomerHiddenLegacySleeveOption } from "./sleeveConstruction.js";
import type {
  FutureCustomDetailPhysicalSubject,
  GarmentScopedCustomDetailsReconciliationResult,
} from "./garmentScopedCustomDetailsDomain";
import { getGarmentTypeSelectedDemographics } from "./garmentTypeStepState";
import { isCanonicalPhysicalGarmentType } from "./garmentConstructionPricing";

export const CUSTOM_DETAILS_CORE_SECTION_ORDER = [
  "shirt_construction",
  "shirt_pockets",
  "dress_construction",
  "dress_pockets",
  "neck_design",
  "standard_shorts_fastening",
  "standard_shorts_pockets",
  "bum_shorts_fastening",
  "bum_shorts_pockets",
  "trouser_fastening",
  "trouser_fit",
  "trouser_pockets",
  "skirt_length",
  "skirt_pockets",
] as const satisfies readonly CustomDetailSelectionGroup[];

const CORE_GROUPS_BY_PARENT_SECTION: Readonly<
  Record<Exclude<CustomDetailParentSectionId, "additional_garment">, readonly CustomDetailSelectionGroup[]>
> = {
  shirt: ["shirt_construction", "shirt_pockets"],
  dress: ["dress_construction", "dress_pockets"],
  neck: ["neck_design"],
  standard_shorts: ["standard_shorts_fastening", "standard_shorts_pockets"],
  bum_shorts: ["bum_shorts_fastening", "bum_shorts_pockets"],
  trousers: ["trouser_fastening", "trouser_fit", "trouser_pockets"],
  skirts: ["skirt_length", "skirt_pockets"],
  suit_jacket: [
    "suit_jacket_construction",
    "suit_jacket_lapel",
    "suit_jacket_vents",
    "suit_jacket_pockets",
    "suit_jacket_lining",
  ],
  waistcoat: [
    "waistcoat_construction",
    "waistcoat_pockets",
  ],
  crop_blazer: [
    "crop_blazer_construction",
    "suit_jacket_lapel",
    "suit_jacket_pockets",
    "suit_jacket_lining",
  ],
};

const PARENT_SECTIONS_BY_GARMENT: Readonly<
  Record<CanonicalPhysicalGarmentType, readonly Exclude<CustomDetailParentSectionId, "additional_garment">[]>
> = {
  shirt: ["shirt", "neck"],
  trouser: ["trousers"],
  skirt: ["skirts"],
  long_skirt: ["skirts"],
  standard_shorts: ["standard_shorts"],
  bum_shorts: ["bum_shorts"],
  dress: ["dress", "neck"],
  kaftan: ["shirt", "neck"],
  full_length_gown: ["dress", "neck"],
  agbada: ["shirt", "neck", "trousers"],
  suit_jacket: ["suit_jacket"],
  waistcoat: ["waistcoat"],
  crop_blazer: ["crop_blazer"],
};

const ADDITIONAL_COST_PARENT_SECTION: Readonly<
  Record<(typeof ADDITIONAL_CLOTHES_COST_SECTION_ORDER)[number], Exclude<CustomDetailParentSectionId, "additional_garment"> | "personalized">
> = {
  shirt_additional: "shirt",
  dress_additional: "dress",
  neck_additional: "neck",
  trouser_additional: "trousers",
  standard_shorts_additional: "standard_shorts",
  bum_shorts_additional: "bum_shorts",
  skirt_additional: "skirts",
  personalized_additional: "personalized",
};

export const CUSTOM_DETAILS_CONSTRUCTION_GROUPS = new Set<
  CustomDetailSelectionGroup
>([
  "shirt_construction",
  "dress_construction",
  "standard_shorts_fastening",
  "bum_shorts_fastening",
  "trouser_fastening",
  "skirt_length",
  "suit_jacket_construction",
  "waistcoat_construction",
  "crop_blazer_construction",
]);

export interface FutureCustomDetailsCatalogueOccurrence {
  subject: FutureCustomDetailPhysicalSubject;
  role: "main" | "additional";
  construction: GarmentConstructionPricingResolution | null;
}

export interface FutureCustomDetailsCatalogueGroup {
  selectionGroup: CustomDetailSelectionGroup;
  title: string;
  options: readonly CustomDetailOption[];
  occurrences: readonly FutureCustomDetailsCatalogueOccurrence[];
  isConstruction: boolean;
  allowMultiple: boolean;
}

export interface FutureCustomDetailsCatalogueProjection {
  coreGroups: readonly FutureCustomDetailsCatalogueGroup[];
  additionalCostGroups: readonly FutureCustomDetailsCatalogueGroup[];
  personalizedGroup: FutureCustomDetailsCatalogueGroup;
  activeParentGarmentOrder: readonly CanonicalPhysicalGarmentType[];
}

export const filterCatalogueGroupOccurrences = (
  group: FutureCustomDetailsCatalogueGroup,
  predicate: (occurrence: FutureCustomDetailsCatalogueOccurrence) => boolean,
): FutureCustomDetailsCatalogueGroup | null => {
  const occurrences = group.occurrences.filter(predicate);
  return occurrences.length > 0 ? { ...group, occurrences } : null;
};

export const partitionCatalogueGroupsByRole = (
  groups: readonly FutureCustomDetailsCatalogueGroup[],
  role: FutureCustomDetailsCatalogueOccurrence["role"],
  parentGarmentKey?: string,
): FutureCustomDetailsCatalogueGroup[] =>
  groups.flatMap((group) => {
    const next = filterCatalogueGroupOccurrences(
      group,
      (occurrence) =>
        occurrence.role === role &&
        (parentGarmentKey === undefined ||
          occurrence.subject.parentGarmentKey === parentGarmentKey),
    );
    return next ? [next] : [];
  });

const getSelectedParentGarmentOrder = ({
  garmentTypeSelection,
  style,
}: {
  garmentTypeSelection: GarmentTypeStepSelection;
  style?: StyleCategory | null;
}): CanonicalPhysicalGarmentType[] => {
  const selected = new Set(garmentTypeSelection.garmentTypes);
  const physicalOrder = [...garmentTypeSelection.garmentTypes];
  const styleOrder = style
    ? getStyleBaseFabricCapacityComposition(
        applyLegacyStyleFabricCapacityConfig(style),
      )
        .map((spec) => spec.garmentType)
        .filter(
          (garmentType): garmentType is CanonicalPhysicalGarmentType =>
            garmentType !== "other" && selected.has(garmentType),
        )
    : [];
  const ordered = [
    ...styleOrder,
    ...physicalOrder.filter((garmentType) => !styleOrder.includes(garmentType)),
  ];
  if (
    getGarmentTypeSelectedDemographics(garmentTypeSelection).includes(
      "unisex",
    ) &&
    ordered.includes("trouser")
  ) {
    return ["trouser", ...ordered.filter((type) => type !== "trouser")];
  }
  return ordered;
};

const getAuthorizedAdditionalGarmentTypes = (
  additionalGarmentConstructions?: AdditionalGarmentConstructionStateV1,
): CanonicalPhysicalGarmentType[] =>
  Object.entries(additionalGarmentConstructions?.byGarmentKey || {}).flatMap(
    ([garmentKey, construction]) => {
      const garmentType =
        construction?.garmentType &&
        construction.garmentType !== "other" &&
        isCanonicalPhysicalGarmentType(construction.garmentType)
          ? construction.garmentType
          : garmentKey.startsWith("additional:")
            ? (garmentKey.split(":")[1] as CanonicalPhysicalGarmentType)
            : null;
      return garmentType && isCanonicalPhysicalGarmentType(garmentType)
        ? [garmentType]
        : [];
    },
  );

const getRelevantParentSectionOrder = ({
  garmentTypeSelection,
  style,
  additionalGarmentConstructions,
}: {
  garmentTypeSelection: GarmentTypeStepSelection;
  style?: StyleCategory | null;
  additionalGarmentConstructions?: AdditionalGarmentConstructionStateV1;
}): Exclude<CustomDetailParentSectionId, "additional_garment">[] => {
  const normalizedStyle = style
    ? applyLegacyStyleFabricCapacityConfig(style)
    : null;
  const styleComposition = normalizedStyle
    ? getStyleBaseFabricCapacityComposition(normalizedStyle).filter(
        (
          spec,
        ): spec is typeof spec & { garmentType: CanonicalPhysicalGarmentType } =>
          spec.garmentType !== "other" &&
          isCanonicalPhysicalGarmentType(spec.garmentType),
      )
    : [];
  const selectedTypes = getSelectedParentGarmentOrder({
    garmentTypeSelection,
    style,
  });
  const activeAdditionalTypes = getAuthorizedAdditionalGarmentTypes(
    additionalGarmentConstructions,
  );
  const baseComposition =
    styleComposition.length > 0
      ? styleComposition
      : getStep1BaseGarmentSpecs(garmentTypeSelection);
  const policyTypes = resolveAdditionalGarmentPolicyCandidates(
    baseComposition,
    normalizedStyle,
  ).flatMap((candidate) =>
    candidate.garmentType === "other"
      ? []
      : [candidate.garmentType as CanonicalPhysicalGarmentType],
  );
  const styleGarmentTypes = styleComposition.map((spec) => spec.garmentType);
  const orderedGarmentTypes = [
    ...new Set([...selectedTypes, ...styleGarmentTypes, ...activeAdditionalTypes]),
  ];
  const orderedSections = orderedGarmentTypes.flatMap(
    (garmentType) => PARENT_SECTIONS_BY_GARMENT[garmentType],
  );

  const insertPolicySection = (
    section: "standard_shorts" | "bum_shorts",
    anchor: "trousers" | "skirts",
  ) => {
    if (!policyTypes.includes(section === "standard_shorts" ? "standard_shorts" : "bum_shorts")) {
      return;
    }
    const existingIndex = orderedSections.indexOf(section);
    if (existingIndex >= 0) orderedSections.splice(existingIndex, 1);
    const anchorIndex = orderedSections.lastIndexOf(anchor);
    orderedSections.splice(anchorIndex >= 0 ? anchorIndex + 1 : orderedSections.length, 0, section);
  };

  insertPolicySection("bum_shorts", "skirts");
  insertPolicySection("standard_shorts", "trousers");
  policyTypes.forEach((garmentType) => {
    PARENT_SECTIONS_BY_GARMENT[garmentType].forEach((section) => {
      if (!orderedSections.includes(section)) orderedSections.push(section);
    });
  });
  return [...new Set(orderedSections)];
};

const getConstructionForSubject = ({
  subject,
  garmentTypeSelection,
  additionalGarmentConstructions,
}: {
  subject: FutureCustomDetailPhysicalSubject;
  garmentTypeSelection: GarmentTypeStepSelection;
  additionalGarmentConstructions?: AdditionalGarmentConstructionStateV1;
}): GarmentConstructionPricingResolution | null =>
  subject.parentGarmentKey.startsWith("base:")
    ? getBaseGarmentConstruction(garmentTypeSelection, subject.parentGarmentKey) ||
      null
    : additionalGarmentConstructions?.byGarmentKey[
        subject.parentGarmentKey
      ] || null;

export const projectFutureCustomDetailsCatalogue = ({
  garmentTypeSelection,
  style,
  reconciliation,
  activeOptions,
  additionalGarments,
  additionalGarmentConstructions,
  showAdditionalClothesCosts,
}: {
  garmentTypeSelection: GarmentTypeStepSelection;
  style?: StyleCategory | null;
  reconciliation: GarmentScopedCustomDetailsReconciliationResult;
  activeOptions: readonly CustomDetailOption[];
  additionalGarments: readonly FabricGarmentAssignment[];
  additionalGarmentConstructions?: AdditionalGarmentConstructionStateV1;
  /** Optional override for tests; defaults to SHOW_ADDITIONAL_CLOTHES_COSTS. */
  showAdditionalClothesCosts?: boolean;
}): FutureCustomDetailsCatalogueProjection => {
  void additionalGarments;
  const activeParentGarmentOrder = getSelectedParentGarmentOrder({
    garmentTypeSelection,
    style,
  });
  const relevantParentSections = getRelevantParentSectionOrder({
    garmentTypeSelection,
    style,
    additionalGarmentConstructions,
  });
  const coreOrder = [
    ...new Set(
      relevantParentSections.flatMap(
        (section) => CORE_GROUPS_BY_PARENT_SECTION[section],
      ),
    ),
  ];
  const relevantParentSectionSet = new Set(relevantParentSections);
  const additionalRoleByKey = new Set(
    Object.keys(additionalGarmentConstructions?.byGarmentKey || {}),
  );
  const makeGroup = (
    selectionGroup: CustomDetailSelectionGroup,
  ): FutureCustomDetailsCatalogueGroup => {
    const options = sortCustomDetailOptions(
      activeOptions.filter(
        (option) =>
          option.active &&
          option.selectionGroup === selectionGroup &&
          !isCustomerHiddenLegacySleeveOption(option.id),
      ),
    );
    const occurrences = reconciliation.subjects.flatMap((subject) => {
      const ownsGroup = CUSTOM_DETAILS_CONSTRUCTION_GROUPS.has(selectionGroup)
        ? subject.lockedSelectionGroups.includes(selectionGroup)
        : reconciliation.applicabilityByGarmentKey
            .get(subject.garmentKey)
            ?.groups.some((group) => group.selectionGroup === selectionGroup) ===
          true;
      if (!ownsGroup) return [];
      if (
        !isCustomerVisibleAdditionalClothesCostForGarment(
          selectionGroup,
          subject.parentGarmentType,
          { showAdditionalClothesCosts },
        )
      ) {
        return [];
      }
      return [
        {
          subject,
          role: additionalRoleByKey.has(subject.parentGarmentKey)
            ? ("additional" as const)
            : ("main" as const),
          construction: getConstructionForSubject({
            subject,
            garmentTypeSelection,
            additionalGarmentConstructions,
          }),
        },
      ];
    });
    return {
      selectionGroup,
      title: CUSTOM_DETAIL_SELECTION_GROUP_SUMMARY_TITLE[selectionGroup],
      options,
      occurrences,
      isConstruction: CUSTOM_DETAILS_CONSTRUCTION_GROUPS.has(selectionGroup),
      allowMultiple: options.some((option) => option.allowMultiple),
    };
  };

  return {
    coreGroups: coreOrder
      .map(makeGroup)
      .filter((group) => group.selectionGroup !== "trouser_fit" || group.occurrences.length > 0),
    additionalCostGroups: ADDITIONAL_CLOTHES_COST_SECTION_ORDER.filter(
      (group) =>
        group !== "personalized_additional" &&
        isCustomerAvailableCustomDetailSelectionGroup(group, {
          showAdditionalClothesCosts,
        }) &&
        relevantParentSectionSet.has(
          ADDITIONAL_COST_PARENT_SECTION[group] as Exclude<
            CustomDetailParentSectionId,
            "additional_garment"
          >,
        ),
    )
      .map(makeGroup)
      .filter((group) => group.occurrences.length > 0),
    personalizedGroup: makeGroup("personalized_additional"),
    activeParentGarmentOrder,
  };
};
