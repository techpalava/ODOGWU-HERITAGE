import {
  getBaseConstructionForGarmentKey,
  getStep1BaseGarmentSpecs,
  resolveBasePhysicalGarmentTypeForKey,
} from "./garmentLengthVariant.js";
import type {
  CanonicalPhysicalGarmentType,
  CustomDetailDemographic,
  CustomDetailGarmentGroup,
  CustomDetailOption,
  CustomDetailSelectionGroup,
  AdditionalGarmentConstructionStateV1,
  FabricGarmentAssignment,
  GarmentConstructionPricingResolution,
  GarmentScopedCustomDetailSelection,
  GarmentScopedCustomDetailInputsV1,
  GarmentScopedCustomDetailsStateV1,
  GarmentTypeStepSelection,
  FabricAllocationState,
  StyleCategory,
} from "../types.js";
import {
  ALL_CUSTOM_DETAIL_SELECTION_GROUPS,
  isCustomerVisibleAdditionalClothesCostForGarment,
} from "../config/GarmentDetailsConfig.js";
import {
  createStyleBaseGarmentSpec,
} from "../config/StyleFabricCapacityConfig.js";
import {
  resolveCustomDetailPhysicalComponents,
} from "../config/CustomDetailPhysicalComponentConfig.js";
import {
  type CustomDetailCatalogInspection,
  type ProvenanceAwareCustomDetailCatalogEntry,
  isClothingPriceSelectionGroup,
  sortCustomDetailOptions,
} from "./catalogHelpers.js";
import { normalizePersistedGarmentTypeStepSelection } from "./garmentTypeStepState.js";
import { isCanonicalPhysicalGarmentType } from "./garmentConstructionPricing.js";
import { parseAdditionalGarmentTypeFromKey } from "./designSourceState.js";
import {
  cloneGarmentScopedCustomDetailsState,
  createEmptyGarmentScopedCustomDetailsState,
  enumerateGarmentScopedCustomDetails,
  normalizeGarmentScopedCustomDetailsState,
  setGarmentScopedCustomDetailSelection,
  setGarmentScopedCustomDetailSnapshot,
} from "./garmentScopedCustomDetailsState.js";
import {
  enumerateGarmentScopedCustomDetailInputs,
  normalizeGarmentScopedCustomDetailInputs,
  PERSONALIZED_ADDITIONAL_REQUIREMENT_OPTION_ID,
  retainGarmentScopedCustomDetailInputIdentities,
  validateGarmentScopedCustomDetailText,
} from "./garmentScopedCustomDetailInputsState.js";
import type {
  GarmentDesignStyleAssignmentTarget,
  GarmentDesignStyleAssignmentV2,
} from "./garmentScopedDesignStyleAssignment.js";
import type { DesignStyleStepOccurrenceStatus } from "./designStyleStepRuntime.js";

const FUTURE_CUSTOM_DETAIL_GARMENT_ORDER: readonly CanonicalPhysicalGarmentType[] = [
  "shirt",
  "trouser",
  "standard_shorts",
  "skirt",
  "long_skirt",
  "bum_shorts",
  "dress",
  "kaftan",
  "full_length_gown",
  "agbada",
  "suit_jacket",
  "waistcoat",
  "crop_blazer",
];

const GARMENT_ORDER = new Map(
  FUTURE_CUSTOM_DETAIL_GARMENT_ORDER.map((garmentType, index) => [
    garmentType,
    (index + 1) * 100,
  ]),
);
const SELECTION_GROUP_ORDER = new Map(
  ALL_CUSTOM_DETAIL_SELECTION_GROUPS.map((group, index) => [group, index]),
);
const CONSTRUCTION_GROUP_GARMENT_GROUP: Readonly<
  Partial<Record<CustomDetailSelectionGroup, CustomDetailGarmentGroup>>
> = {
  shirt_construction: "shirt",
  dress_construction: "dress",
  standard_shorts_fastening: "standard_shorts",
  bum_shorts_fastening: "bum_shorts",
  trouser_fastening: "trousers",
  skirt_length: "skirt",
  suit_jacket_construction: "suit_jacket",
  waistcoat_construction: "waistcoat",
  crop_blazer_construction: "crop_blazer",
};

const compareSelectionGroups = (
  left: CustomDetailSelectionGroup,
  right: CustomDetailSelectionGroup,
): number =>
  (SELECTION_GROUP_ORDER.get(left) ?? Number.MAX_SAFE_INTEGER) -
    (SELECTION_GROUP_ORDER.get(right) ?? Number.MAX_SAFE_INTEGER) ||
  left.localeCompare(right);

const getSelectionOptionIds = (
  selection: GarmentScopedCustomDetailSelection,
): string[] => (Array.isArray(selection) ? [...selection] : [selection]);

const stableSerialize = (value: unknown): string => {
  if (Array.isArray(value)) {
    return `[${value.map(stableSerialize).join(",")}]`;
  }
  if (value && typeof value === "object") {
    return `{${Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entry]) => `${JSON.stringify(key)}:${stableSerialize(entry)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
};

export type GarmentScopedCustomDetailsDomainDiagnosticCode =
  | "missing_demographic"
  | "unsupported_physical_garment"
  | "invalid_physical_component_configuration"
  | "demographic_mismatch"
  | "construction_unresolved"
  | "style_custom_details_disabled"
  | "garment_removed"
  | "group_locked_by_garment_type"
  | "group_no_longer_applicable"
  | "option_disabled"
  | "option_deleted"
  | "option_missing"
  | "malformed_selection"
  | "malformed_catalog_option";

export type GarmentScopedPersonalizedTextDiagnosticCode =
  | "personalized_text_garment_removed"
  | "personalized_text_group_removed"
  | "personalized_text_option_deselected"
  | "personalized_text_option_deleted"
  | "personalized_text_option_disabled"
  | "personalized_text_no_longer_required"
  | "personalized_text_malformed"
  | "personalized_text_too_long";

export interface GarmentScopedPersonalizedTextDiagnostic {
  code: GarmentScopedPersonalizedTextDiagnosticCode;
  garmentKey?: string;
  selectionGroup?: CustomDetailSelectionGroup;
  optionId?: string;
}

export interface GarmentScopedCustomDetailsDomainDiagnostic {
  code: GarmentScopedCustomDetailsDomainDiagnosticCode;
  garmentKey?: string;
  selectionGroup?: CustomDetailSelectionGroup;
  optionId?: string;
  detail?: string;
}

export interface FutureCustomDetailPhysicalSubject {
  garmentKey: string;
  parentGarmentKey: string;
  parentGarmentType: CanonicalPhysicalGarmentType;
  garmentType: CanonicalPhysicalGarmentType;
  garmentGroups: readonly CustomDetailGarmentGroup[];
  demographic: CustomDetailDemographic | null;
  order: number;
  componentOrder: number;
  lockedSelectionGroups: readonly CustomDetailSelectionGroup[];
  designStyleContext: FutureCustomDetailDesignStyleContext;
}

/**
 * The Custom Details stage consumes only the exact occurrence projection from
 * Step 3. This is presentation/context authority, not a pricing authority.
 */
export type FutureCustomDetailDesignStyleContext =
  | {
      status: "catalogue";
      occurrenceToken: string;
      sourceKey: string;
      catalogStyleId: string;
    }
  | {
      status: "uploaded";
      occurrenceToken: string;
      sourceKey: string;
      uploadedSourceRef: string;
    }
  | {
      status: "unassigned" | "needs_review" | "unavailable" | "upload_pending";
      occurrenceToken: string;
    }
  | { status: "unavailable"; occurrenceToken: null };

export interface FutureCustomDetailsDesignStyleOccurrence {
  readonly target: GarmentDesignStyleAssignmentTarget;
  readonly assignment: GarmentDesignStyleAssignmentV2 | null;
  readonly status: DesignStyleStepOccurrenceStatus;
}

const unassignedDesignStyleContext = (): FutureCustomDetailDesignStyleContext => ({
  status: "unavailable",
  occurrenceToken: null,
});

const contextForDesignStyleOccurrence = (
  occurrence: FutureCustomDetailsDesignStyleOccurrence | undefined,
): FutureCustomDetailDesignStyleContext => {
  if (!occurrence) return unassignedDesignStyleContext();
  if (occurrence.assignment?.sourceKind === "catalog") {
    return {
      status: "catalogue",
      occurrenceToken: occurrence.target.occurrenceToken,
      sourceKey: occurrence.assignment.sourceKey,
      catalogStyleId: occurrence.assignment.catalogStyleId,
    };
  }
  if (occurrence.assignment?.sourceKind === "uploaded") {
    return {
      status: "uploaded",
      occurrenceToken: occurrence.target.occurrenceToken,
      sourceKey: occurrence.assignment.sourceKey,
      uploadedSourceRef: occurrence.assignment.uploadedSourceRef,
    };
  }
  return {
    status:
      occurrence.status === "needs_review" ||
      occurrence.status === "unavailable" ||
      occurrence.status === "upload_pending"
        ? occurrence.status
        : "unassigned",
    occurrenceToken: occurrence.target.occurrenceToken,
  };
};

export interface FutureCustomDetailPhysicalSubjectResolution {
  garmentTypeSelection: GarmentTypeStepSelection;
  subjects: FutureCustomDetailPhysicalSubject[];
  diagnostics: GarmentScopedCustomDetailsDomainDiagnostic[];
}

export interface CompatibleGarmentScopedCopySource {
  parentGarmentKey: string;
  role: "main" | "additional";
}

/**
 * Projects authorized Step 4 additional garments for live journey UI.
 * Membership comes from the construction ledger only; Fabric may enrich
 * committed assignment metadata but must not create new members.
 */
export const projectAuthorizedAdditionalGarmentAssignments = ({
  additionalGarmentConstructions,
  fabricAllocationState,
}: {
  additionalGarmentConstructions?: AdditionalGarmentConstructionStateV1 | null;
  fabricAllocationState?: FabricAllocationState | null;
}): FabricGarmentAssignment[] => {
  const fabricByKey = new Map<string, FabricGarmentAssignment>();
  fabricAllocationState?.fabricAllocations.forEach((allocation) =>
    allocation.garmentAssignments.forEach((assignment) => {
      if (
        assignment.sourceRole === "additional" &&
        assignment.dependencyStatus !== "orphaned"
      ) {
        fabricByKey.set(assignment.garmentKey, assignment);
      }
    }),
  );

  return Object.keys(additionalGarmentConstructions?.byGarmentKey || {})
    .sort((left, right) => left.localeCompare(right))
    .flatMap((garmentKey) => {
      const construction =
        additionalGarmentConstructions?.byGarmentKey[garmentKey];
      const garmentType =
        construction?.garmentType &&
        isCanonicalPhysicalGarmentType(construction.garmentType)
          ? construction.garmentType
          : parseAdditionalGarmentTypeFromKey(garmentKey);
      if (!garmentType) return [];
      const fromFabric = fabricByKey.get(garmentKey);
      if (fromFabric) {
        return [{ ...fromFabric }];
      }
      const spec = createStyleBaseGarmentSpec(garmentType);
      return [
        {
          garmentKey,
          code: `ADDITIONAL_${garmentType.toUpperCase()}`,
          garmentType,
          fabricUnits: spec.fabricUnits,
          sourceRole: "additional" as const,
          garmentSpec: {
            key: garmentKey,
            garmentType,
            fabricUnits: spec.fabricUnits,
          },
        },
      ];
    });
};

export const resolveAuthorizedAdditionalGarmentParentKeys = (
  additionalGarmentConstructions?: AdditionalGarmentConstructionStateV1 | null,
): readonly string[] =>
  Object.keys(additionalGarmentConstructions?.byGarmentKey || {}).sort(
    (left, right) => left.localeCompare(right),
  );

export const resolveCompatibleGarmentScopedCopySources = (
  subjects: readonly FutureCustomDetailPhysicalSubject[],
  garmentType: CanonicalPhysicalGarmentType,
): CompatibleGarmentScopedCopySource[] => {
  const seen = new Set<string>();
  return subjects.flatMap((subject) => {
    if (
      subject.parentGarmentType !== garmentType ||
      seen.has(subject.parentGarmentKey)
    ) {
      return [];
    }
    seen.add(subject.parentGarmentKey);
    return [{
      parentGarmentKey: subject.parentGarmentKey,
      role: subject.parentGarmentKey.startsWith("base:")
        ? ("main" as const)
        : ("additional" as const),
    }];
  });
};

const resolveLockedGroupsForSubject = (
  selection: GarmentTypeStepSelection,
  parentGarmentKey: string,
  subjectGroups: readonly CustomDetailGarmentGroup[],
): CustomDetailSelectionGroup[] => {
  const construction = getBaseConstructionForGarmentKey(
    selection,
    parentGarmentKey,
  );
  return resolveLockedGroupsForConstruction(construction, subjectGroups);
};

const resolveLockedGroupsForConstruction = (
  construction: GarmentConstructionPricingResolution | undefined,
  subjectGroups: readonly CustomDetailGarmentGroup[],
): CustomDetailSelectionGroup[] => {
  const groups =
    construction?.status === "resolved"
      ? construction.components.map((component) => component.selectionGroup)
      : construction?.selectionGroup
        ? [construction.selectionGroup]
        : [];
  return [...new Set(groups)].filter((group) => {
    if (!isClothingPriceSelectionGroup(group)) return false;
    const garmentGroup = CONSTRUCTION_GROUP_GARMENT_GROUP[group];
    return garmentGroup ? subjectGroups.includes(garmentGroup) : false;
  });
};

export const resolveFutureCustomDetailPhysicalSubjects = (
  garmentTypeSelection: unknown,
  options: {
    additionalGarments?: readonly FabricGarmentAssignment[];
    additionalGarmentConstructions?: AdditionalGarmentConstructionStateV1;
  } = {},
): FutureCustomDetailPhysicalSubjectResolution => {
  const selection = normalizePersistedGarmentTypeStepSelection(
    garmentTypeSelection,
  );
  const diagnostics: GarmentScopedCustomDetailsDomainDiagnostic[] = [];
  if (!selection.demographic) {
    diagnostics.push({ code: "missing_demographic" });
  }
  const baseSpecsByStepOneType = new Map<
    CanonicalPhysicalGarmentType,
    ReturnType<typeof getStep1BaseGarmentSpecs>
  >();
  for (const spec of getStep1BaseGarmentSpecs(selection)) {
    const existing = baseSpecsByStepOneType.get(spec.stepOneGarmentType) || [];
    existing.push(spec);
    baseSpecsByStepOneType.set(spec.stepOneGarmentType, existing);
  }
  const subjects: FutureCustomDetailPhysicalSubject[] = [];

  FUTURE_CUSTOM_DETAIL_GARMENT_ORDER.forEach((stepOneGarmentType) => {
    const typeSpecs = baseSpecsByStepOneType.get(stepOneGarmentType);
    if (!typeSpecs || typeSpecs.length === 0) return;

    typeSpecs.forEach((spec, specIndex) => {
      const parentGarmentKey = spec.key;
      // The key and the stored construction keep the Step 1 card; the subject describes the garment
      // the order now holds (Step 4 may have switched it to the other length).
      const parentGarmentType = resolveBasePhysicalGarmentTypeForKey(
        selection,
        parentGarmentKey,
      );
      const components = resolveCustomDetailPhysicalComponents({
        parentGarmentKey,
        garmentType: parentGarmentType,
      });
      if (components.status !== "resolved") {
        diagnostics.push({
          code:
            components.code === "unsupported_garment_type"
              ? "unsupported_physical_garment"
              : "invalid_physical_component_configuration",
          garmentKey: parentGarmentKey,
          detail: components.code,
        });
        return;
      }

      const construction = getBaseConstructionForGarmentKey(
        selection,
        parentGarmentKey,
      );
      if (!construction || construction.status === "unresolved") {
        diagnostics.push({
          code: "construction_unresolved",
          garmentKey: parentGarmentKey,
          detail:
            construction?.status === "unresolved"
              ? construction.code
              : "missing_construction_resolution",
        });
      }

      components.components.forEach((component) => {
        // Order by the Step 1 card so a garment does not move when its length switches.
        const parentOrder = GARMENT_ORDER.get(stepOneGarmentType) || 0;
        subjects.push({
          garmentKey: component.garmentKey,
          parentGarmentKey,
          parentGarmentType,
          garmentType: component.garmentType,
          garmentGroups: [...component.garmentGroups],
          demographic: selection.demographic,
          order: parentOrder + specIndex * 10 + component.order,
          componentOrder: component.order,
          lockedSelectionGroups: resolveLockedGroupsForSubject(
            selection,
            parentGarmentKey,
            component.garmentGroups,
          ),
          designStyleContext: unassignedDesignStyleContext(),
        });
      });
    });
  });

  (options.additionalGarmentConstructions?.byGarmentKey
    ? Object.keys(options.additionalGarmentConstructions.byGarmentKey)
    : []
  ).forEach((garmentKey, assignmentIndex) => {
    const construction =
      options.additionalGarmentConstructions?.byGarmentKey[garmentKey];
    const parentGarmentType =
      construction?.garmentType &&
      isCanonicalPhysicalGarmentType(construction.garmentType)
        ? construction.garmentType
        : garmentKey.startsWith("additional:")
          ? parseAdditionalGarmentTypeFromKey(garmentKey)
          : null;
    if (!parentGarmentType || !isCanonicalPhysicalGarmentType(parentGarmentType)) {
      return;
    }
    const components = resolveCustomDetailPhysicalComponents({
      parentGarmentKey: garmentKey,
      garmentType: parentGarmentType,
    });
    if (components.status !== "resolved") {
      diagnostics.push({
        code: "invalid_physical_component_configuration",
        garmentKey,
        detail: components.code,
      });
      return;
    }
    if (!construction || construction.status !== "resolved") {
      diagnostics.push({
        code: "construction_unresolved",
        garmentKey,
        detail: "missing_additional_garment_construction",
      });
    }
    components.components.forEach((component) => {
      subjects.push({
        garmentKey: component.garmentKey,
        parentGarmentKey: garmentKey,
        parentGarmentType,
        garmentType: component.garmentType,
        garmentGroups: [...component.garmentGroups],
        demographic: selection.demographic,
        order: 10_000 + assignmentIndex * 100 + component.order,
        componentOrder: component.order,
        lockedSelectionGroups: resolveLockedGroupsForConstruction(
          construction,
          component.garmentGroups,
        ),
        designStyleContext: unassignedDesignStyleContext(),
      });
    });
  });

  return {
    garmentTypeSelection: selection,
    subjects: subjects.sort(
      (left, right) =>
        left.order - right.order || left.garmentKey.localeCompare(right.garmentKey),
    ),
    diagnostics,
  };
};

export interface ResolvedGarmentScopedCustomDetailGroup {
  garmentKey: string;
  selectionGroup: CustomDetailSelectionGroup;
  garmentGroup: CustomDetailGarmentGroup;
  required: boolean;
  allowMultiple: boolean;
  options: readonly CustomDetailOption[];
}

export interface GarmentScopedCustomDetailApplicability {
  subject: FutureCustomDetailPhysicalSubject;
  groups: readonly ResolvedGarmentScopedCustomDetailGroup[];
  diagnostics: readonly GarmentScopedCustomDetailsDomainDiagnostic[];
}

const optionMatchesSubject = (
  option: CustomDetailOption,
  subject: FutureCustomDetailPhysicalSubject,
): boolean => {
  if (option.selectionGroup === "additional_physical_garment") return false;
  if (option.selectionGroup === "trouser_fit") {
    return (
      subject.parentGarmentType === "trouser" &&
      (subject.demographic === "female" || subject.demographic === "unisex")
    );
  }
  if (subject.parentGarmentType === "crop_blazer") {
    if (
      option.selectionGroup === "suit_jacket_construction" ||
      option.selectionGroup === "suit_jacket_vents"
    ) {
      return false;
    }
  }
  const isPersonalized = option.garmentGroup === "personalized";
  if (!isPersonalized && !subject.garmentGroups.includes(option.garmentGroup)) {
    return false;
  }
  return true;
};

export type CopyGarmentScopedCustomDetailsResult =
  | {
      status: "copied";
      state: GarmentScopedCustomDetailsStateV1;
      copiedSelectionCount: number;
    }
  | {
      status: "incompatible";
      state: GarmentScopedCustomDetailsStateV1;
      code:
        | "same_occurrence"
        | "source_components_unresolved"
        | "target_components_unresolved";
    };

/**
 * Copies current, garment-scoped catalogue choices into a new independent
 * occurrence. Construction and customer-authored text have separate owners.
 */
export const copyGarmentScopedCustomDetailsToAdditionalOccurrence = ({
  state,
  sourceParentGarmentKey,
  targetParentGarmentKey,
  garmentType,
  catalogInspection,
}: {
  state: GarmentScopedCustomDetailsStateV1;
  sourceParentGarmentKey: string;
  targetParentGarmentKey: string;
  garmentType: CanonicalPhysicalGarmentType;
  catalogInspection: CustomDetailCatalogInspection;
}): CopyGarmentScopedCustomDetailsResult => {
  const original = cloneGarmentScopedCustomDetailsState(state);
  if (sourceParentGarmentKey === targetParentGarmentKey) {
    return { status: "incompatible", state: original, code: "same_occurrence" };
  }
  const source = resolveCustomDetailPhysicalComponents({
    parentGarmentKey: sourceParentGarmentKey,
    garmentType,
  });
  if (source.status !== "resolved") {
    return {
      status: "incompatible",
      state: original,
      code: "source_components_unresolved",
    };
  }
  const target = resolveCustomDetailPhysicalComponents({
    parentGarmentKey: targetParentGarmentKey,
    garmentType,
  });
  if (target.status !== "resolved") {
    return {
      status: "incompatible",
      state: original,
      code: "target_components_unresolved",
    };
  }

  let next = original;
  let copiedSelectionCount = 0;
  source.components.forEach((sourceComponent) => {
    const targetComponent = target.components.find(
      (candidate) => candidate.componentId === sourceComponent.componentId,
    );
    if (!targetComponent) return;
    const selections = original.selectionsByGarmentKey[sourceComponent.garmentKey];
    if (!selections) return;
    Object.entries(selections).forEach(([rawGroup, rawSelection]) => {
      const selectionGroup = rawGroup as CustomDetailSelectionGroup;
      if (
        !rawSelection ||
        selectionGroup === "personalized_additional" ||
        isClothingPriceSelectionGroup(selectionGroup)
      ) {
        return;
      }
      const targetSubject: FutureCustomDetailPhysicalSubject = {
        garmentKey: targetComponent.garmentKey,
        parentGarmentKey: targetParentGarmentKey,
        parentGarmentType: garmentType,
        garmentType: targetComponent.garmentType,
        garmentGroups: targetComponent.garmentGroups,
        demographic: null,
        order: targetComponent.order,
        componentOrder: targetComponent.order,
        lockedSelectionGroups: [],
        designStyleContext: unassignedDesignStyleContext(),
      };
      const currentOptions = getSelectionOptionIds(rawSelection).flatMap(
        (optionId) => {
          const entry = catalogInspection.byOptionId.get(optionId);
          const option = entry?.option;
          return entry?.lifecycleStatus === "active" &&
            option?.active &&
            option.selectionGroup === selectionGroup &&
            optionMatchesSubject(option, targetSubject)
            ? [option]
            : [];
        },
      );
      if (currentOptions.length === 0) return;
      const allowMultiple = currentOptions.some((option) => option.allowMultiple);
      const selectedOptions = allowMultiple ? currentOptions : currentOptions.slice(0, 1);
      next = setGarmentScopedCustomDetailSelection(
        next,
        targetComponent.garmentKey,
        selectionGroup,
        allowMultiple
          ? selectedOptions.map((option) => option.id)
          : selectedOptions[0].id,
      );
      selectedOptions.forEach((option) => {
        next = setGarmentScopedCustomDetailSnapshot(
          next,
          targetComponent.garmentKey,
          selectionGroup,
          {
            optionId: option.id,
            label: option.label,
            description: option.description,
            garmentGroup: option.garmentGroup,
            selectionGroup: option.selectionGroup,
            priceCents: option.priceCents,
            ...(option.informational !== undefined
              ? { informational: option.informational }
              : {}),
            ...(option.requiresEvaluation !== undefined
              ? { requiresEvaluation: option.requiresEvaluation }
              : {}),
          },
        );
        copiedSelectionCount += 1;
      });
    });
  });
  return { status: "copied", state: next, copiedSelectionCount };
};

export const resolveGarmentScopedCustomDetailApplicability = ({
  subject,
  catalogInspection,
}: {
  subject: FutureCustomDetailPhysicalSubject;
  style?: StyleCategory | null;
  catalogInspection: CustomDetailCatalogInspection;
}): GarmentScopedCustomDetailApplicability => {
  const lockedGroups = new Set(subject.lockedSelectionGroups);
  const applicableOptions = catalogInspection.activeOptions.filter(
    (option) =>
      option.active &&
      !lockedGroups.has(option.selectionGroup) &&
      optionMatchesSubject(option, subject),
  );
  const optionsByGroup = new Map<
    CustomDetailSelectionGroup,
    CustomDetailOption[]
  >();
  applicableOptions.forEach((option) => {
    const options = optionsByGroup.get(option.selectionGroup) || [];
    options.push(option);
    optionsByGroup.set(option.selectionGroup, options);
  });
  const groups = [...optionsByGroup.entries()]
    .sort(([left], [right]) => compareSelectionGroups(left, right))
    .map(([selectionGroup, options]) => {
      const sortedOptions = sortCustomDetailOptions(options);
      return {
        garmentKey: subject.garmentKey,
        selectionGroup,
        garmentGroup: sortedOptions[0].garmentGroup,
        required: false,
        allowMultiple: sortedOptions.some((option) => option.allowMultiple),
        options: sortedOptions,
      };
    });
  return { subject, groups, diagnostics: [] };
};

export interface GarmentScopedCustomDetailsReconciliationResult {
  subjects: readonly FutureCustomDetailPhysicalSubject[];
  applicabilityByGarmentKey: ReadonlyMap<
    string,
    GarmentScopedCustomDetailApplicability
  >;
  state: GarmentScopedCustomDetailsStateV1;
  diagnostics: readonly GarmentScopedCustomDetailsDomainDiagnostic[];
  stateChanged: boolean;
}

export interface GarmentScopedPersonalizedInputsReconciliationResult {
  state: GarmentScopedCustomDetailInputsV1;
  diagnostics: readonly GarmentScopedPersonalizedTextDiagnostic[];
  stateChanged: boolean;
}

export const reconcileGarmentScopedPersonalizedInputs = ({
  reconciliation,
  catalogInspection,
  existingInputs,
}: {
  reconciliation: GarmentScopedCustomDetailsReconciliationResult;
  catalogInspection: CustomDetailCatalogInspection;
  existingInputs: unknown;
}): GarmentScopedPersonalizedInputsReconciliationResult => {
  const normalized = normalizeGarmentScopedCustomDetailInputs(existingInputs);
  const diagnostics: GarmentScopedPersonalizedTextDiagnostic[] =
    normalized.diagnostics.map((diagnostic) =>
      diagnostic.code === "TEXT_TOO_LONG"
        ? { code: "personalized_text_too_long" as const }
        : { code: "personalized_text_malformed" as const },
    );
  const subjectKeys = new Set(
    reconciliation.subjects.map((subject) => subject.garmentKey),
  );
  const retained = enumerateGarmentScopedCustomDetailInputs(normalized.state)
    .flatMap((entry) => {
      if (!subjectKeys.has(entry.garmentKey)) {
        diagnostics.push({
          code: "personalized_text_garment_removed",
          garmentKey: entry.garmentKey,
          selectionGroup: entry.selectionGroup,
          optionId: entry.optionId,
        });
        return [];
      }
      const applicability = reconciliation.applicabilityByGarmentKey.get(
        entry.garmentKey,
      );
      const catalogEntry = catalogInspection.byOptionId.get(entry.optionId);
      if (catalogEntry?.lifecycleStatus === "explicitly_deleted") {
        diagnostics.push({
          code: "personalized_text_option_deleted",
          garmentKey: entry.garmentKey,
          selectionGroup: entry.selectionGroup,
          optionId: entry.optionId,
        });
        return [];
      }
      if (!catalogEntry?.option?.active) {
        diagnostics.push({
          code: "personalized_text_option_disabled",
          garmentKey: entry.garmentKey,
          selectionGroup: entry.selectionGroup,
          optionId: entry.optionId,
        });
        return [];
      }
      if (
        catalogEntry.option.id !== PERSONALIZED_ADDITIONAL_REQUIREMENT_OPTION_ID ||
        !catalogEntry.option.requiresEvaluation
      ) {
        diagnostics.push({
          code: "personalized_text_no_longer_required",
          garmentKey: entry.garmentKey,
          selectionGroup: entry.selectionGroup,
          optionId: entry.optionId,
        });
        return [];
      }
      const group = applicability?.groups.find(
        (candidate) => candidate.selectionGroup === entry.selectionGroup,
      );
      if (!group) {
        diagnostics.push({
          code: "personalized_text_group_removed",
          garmentKey: entry.garmentKey,
          selectionGroup: entry.selectionGroup,
          optionId: entry.optionId,
        });
        return [];
      }
      const selection = reconciliation.state.selectionsByGarmentKey[
        entry.garmentKey
      ]?.[entry.selectionGroup];
      if (!selection || !getSelectionOptionIds(selection).includes(entry.optionId)) {
        diagnostics.push({
          code: "personalized_text_option_deselected",
          garmentKey: entry.garmentKey,
          selectionGroup: entry.selectionGroup,
          optionId: entry.optionId,
        });
        return [];
      }
      const validation = validateGarmentScopedCustomDetailText(entry.text);
      if (validation.status === "too_long") {
        diagnostics.push({
          code: "personalized_text_too_long",
          garmentKey: entry.garmentKey,
          selectionGroup: entry.selectionGroup,
          optionId: entry.optionId,
        });
      }
      return [entry];
    });
  const state = retainGarmentScopedCustomDetailInputIdentities(
    normalized.state,
    retained,
  );
  return {
    state,
    diagnostics,
    stateChanged:
      normalized.diagnostics.length > 0 ||
      stableSerialize(normalized.state) !== stableSerialize(state),
  };
};

const classifyUnavailableOption = ({
  entry,
  optionId,
  subject,
  selectionGroup,
}: {
  entry: ProvenanceAwareCustomDetailCatalogEntry | undefined;
  optionId: string;
  subject: FutureCustomDetailPhysicalSubject;
  selectionGroup: CustomDetailSelectionGroup;
}): GarmentScopedCustomDetailsDomainDiagnostic => {
  const base = { garmentKey: subject.garmentKey, selectionGroup, optionId };
  if (!entry) return { ...base, code: "option_missing" };
  if (entry.lifecycleStatus === "explicitly_deleted") {
    return { ...base, code: "option_deleted" };
  }
  if (entry.lifecycleStatus === "malformed" || !entry.option) {
    return { ...base, code: "malformed_catalog_option" };
  }
  if (!entry.option.active) return { ...base, code: "option_disabled" };
  if (!optionMatchesSubject(entry.option, subject)) {
    return { ...base, code: "group_no_longer_applicable" };
  }
  return { ...base, code: "group_no_longer_applicable" };
};

export const reconcileGarmentScopedCustomDetails = ({
  garmentTypeSelection,
  additionalGarments,
  additionalGarmentConstructions,
  style,
  designStyleOccurrences,
  catalogInspection,
  existingState,
}: {
  garmentTypeSelection: unknown;
  additionalGarments?: readonly FabricGarmentAssignment[];
  additionalGarmentConstructions?: AdditionalGarmentConstructionStateV1;
  style?: StyleCategory | null;
  designStyleOccurrences?: readonly FutureCustomDetailsDesignStyleOccurrence[];
  catalogInspection: CustomDetailCatalogInspection;
  existingState: unknown;
}): GarmentScopedCustomDetailsReconciliationResult => {
  const subjectResolution = resolveFutureCustomDetailPhysicalSubjects(
    garmentTypeSelection,
    { additionalGarments, additionalGarmentConstructions },
  );
  const normalizedExisting = normalizeGarmentScopedCustomDetailsState(existingState);
  const diagnostics: GarmentScopedCustomDetailsDomainDiagnostic[] = [
    ...subjectResolution.diagnostics,
    ...normalizedExisting.diagnostics.map((diagnostic) => ({
      code: "malformed_selection" as const,
      detail: `${diagnostic.code}:${diagnostic.path}`,
    })),
  ];
  const designStyleByGarmentKey = new Map(
    (designStyleOccurrences || []).map((occurrence) => [
      occurrence.target.garmentKey,
      occurrence,
    ] as const),
  );
  const subjects = subjectResolution.subjects.map((subject) => ({
    ...subject,
    designStyleContext: contextForDesignStyleOccurrence(
      designStyleByGarmentKey.get(subject.garmentKey),
    ),
  }));
  const subjectByKey = new Map(subjects.map((subject) => [subject.garmentKey, subject]));
  const applicabilityByGarmentKey = new Map(
    subjects.map((subject) => {
      const applicability = resolveGarmentScopedCustomDetailApplicability({
        subject,
        style: style || null,
        catalogInspection,
      });
      diagnostics.push(...applicability.diagnostics);
      return [subject.garmentKey, applicability] as const;
    }),
  );
  let state = createEmptyGarmentScopedCustomDetailsState();

  Object.entries(normalizedExisting.state.selectionsByGarmentKey)
    .sort(([left], [right]) => left.localeCompare(right))
    .forEach(([garmentKey, garmentSelections]) => {
      const subject = subjectByKey.get(garmentKey);
      if (!subject) {
        diagnostics.push({ code: "garment_removed", garmentKey });
        return;
      }
      const applicability = applicabilityByGarmentKey.get(garmentKey)!;
      const groupsById = new Map(
        applicability.groups.map((group) => [group.selectionGroup, group]),
      );
      Object.entries(garmentSelections)
        .sort(([left], [right]) =>
          compareSelectionGroups(
            left as CustomDetailSelectionGroup,
            right as CustomDetailSelectionGroup,
          ),
        )
        .forEach(([rawGroup, rawSelection]) => {
          const selectionGroup = rawGroup as CustomDetailSelectionGroup;
          const optionIds = getSelectionOptionIds(rawSelection);
          if (subject.lockedSelectionGroups.includes(selectionGroup)) {
            optionIds.forEach((optionId) =>
              diagnostics.push({
                code: "group_locked_by_garment_type",
                garmentKey,
                selectionGroup,
                optionId,
              }),
            );
            return;
          }
          const applicableGroup = groupsById.get(selectionGroup);
          if (!applicableGroup) {
            optionIds.forEach((optionId) =>
              diagnostics.push(
                classifyUnavailableOption({
                  entry: catalogInspection.byOptionId.get(optionId),
                  optionId,
                  subject,
                  selectionGroup,
                }),
              ),
            );
            return;
          }
          if (!applicableGroup.allowMultiple && optionIds.length > 1) {
            diagnostics.push({
              code: "malformed_selection",
              garmentKey,
              selectionGroup,
              detail: "multiple_options_in_single_select_group",
            });
            return;
          }
          const optionsById = new Map(
            applicableGroup.options.map((option) => [option.id, option]),
          );
          const validOptions = optionIds.flatMap((optionId) => {
            const option = optionsById.get(optionId);
            if (option) return [option];
            diagnostics.push(
              classifyUnavailableOption({
                entry: catalogInspection.byOptionId.get(optionId),
                optionId,
                subject,
                selectionGroup,
              }),
            );
            return [];
          });
          if (validOptions.length === 0) return;
          const selection: GarmentScopedCustomDetailSelection = Array.isArray(
            rawSelection,
          )
            ? validOptions.map((option) => option.id)
            : validOptions[0].id;
          state = setGarmentScopedCustomDetailSelection(
            state,
            garmentKey,
            selectionGroup,
            selection,
          );
          validOptions.forEach((option) => {
            state = setGarmentScopedCustomDetailSnapshot(
              state,
              garmentKey,
              selectionGroup,
              {
                optionId: option.id,
                label: option.label,
                description: option.description,
                garmentGroup: option.garmentGroup,
                selectionGroup: option.selectionGroup,
                priceCents: option.priceCents,
                ...(option.informational !== undefined
                  ? { informational: option.informational }
                  : {}),
                ...(option.requiresEvaluation !== undefined
                  ? { requiresEvaluation: option.requiresEvaluation }
                  : {}),
              },
            );
          });
        });
    });

  state = normalizeGarmentScopedCustomDetailsState(state).state;
  const stateChanged =
    normalizedExisting.diagnostics.length > 0 ||
    stableSerialize(normalizedExisting.state) !== stableSerialize(state);
  return {
    subjects,
    applicabilityByGarmentKey,
    state,
    diagnostics,
    stateChanged,
  };
};

export type GarmentScopedCustomDetailsCompletionStatus =
  | "complete"
  | "incomplete"
  | "invalid"
  | "pricing_pending";

export interface GarmentScopedCustomDetailsCompletionBlocker {
  code:
    | "earlier_stage_incomplete"
    | "physical_subject_invalid"
    | "required_selection_missing"
    | "selection_reconciled"
    | "snapshot_missing"
    | "personalized_requirement_missing"
    | "personalized_requirement_invalid"
    | "pricing_evaluation_required";
  message: string;
  garmentKey?: string;
  selectionGroup?: CustomDetailSelectionGroup;
  optionId?: string;
}

export interface GarmentScopedCustomDetailsCompletionResult {
  status: GarmentScopedCustomDetailsCompletionStatus;
  blockers: readonly GarmentScopedCustomDetailsCompletionBlocker[];
}

const RECONCILIATION_SELECTION_CODES = new Set<
  GarmentScopedCustomDetailsDomainDiagnosticCode
>([
  "group_locked_by_garment_type",
  "group_no_longer_applicable",
  "option_disabled",
  "option_deleted",
  "option_missing",
  "malformed_selection",
  "malformed_catalog_option",
]);

export const validateGarmentScopedCustomDetailsCompletion = ({
  earlierStagesComplete,
  reconciliation,
  personalizedInputs,
  showAdditionalClothesCosts,
}: {
  earlierStagesComplete: boolean;
  reconciliation: GarmentScopedCustomDetailsReconciliationResult;
  personalizedInputs?: GarmentScopedPersonalizedInputsReconciliationResult;
  /** Optional override for tests; defaults to SHOW_ADDITIONAL_CLOTHES_COSTS. */
  showAdditionalClothesCosts?: boolean;
}): GarmentScopedCustomDetailsCompletionResult => {
  const availabilityOptions = { showAdditionalClothesCosts };
  const subjectByKey = new Map(
    reconciliation.subjects.map((subject) => [subject.garmentKey, subject]),
  );
  const isCustomerAvailableGroup = (
    group: string | undefined,
    garmentKey?: string,
  ) =>
    !group ||
    isCustomerVisibleAdditionalClothesCostForGarment(
      group,
      garmentKey ? subjectByKey.get(garmentKey)?.parentGarmentType : undefined,
      availabilityOptions,
    );
  const blockers: GarmentScopedCustomDetailsCompletionBlocker[] = [];
  if (!earlierStagesComplete) {
    blockers.push({
      code: "earlier_stage_incomplete",
      message: "Complete the earlier Design Studio stages first.",
    });
  }
  reconciliation.diagnostics.forEach((diagnostic) => {
    if (
      diagnostic.code === "missing_demographic" ||
      diagnostic.code === "unsupported_physical_garment" ||
      diagnostic.code === "invalid_physical_component_configuration" ||
      diagnostic.code === "demographic_mismatch" ||
      diagnostic.code === "construction_unresolved"
    ) {
      blockers.push({
        code: "physical_subject_invalid",
        message:
          diagnostic.detail ||
          "A selected garment requires attention before customization.",
        garmentKey: diagnostic.garmentKey,
      });
    } else if (
      RECONCILIATION_SELECTION_CODES.has(diagnostic.code) &&
      isCustomerAvailableGroup(diagnostic.selectionGroup, diagnostic.garmentKey)
    ) {
      blockers.push({
        code: "selection_reconciled",
        message: "A saved Custom Details selection is no longer valid.",
        garmentKey: diagnostic.garmentKey,
        selectionGroup: diagnostic.selectionGroup,
        optionId: diagnostic.optionId,
      });
    }
  });

  reconciliation.subjects.forEach((subject) => {
    const applicability = reconciliation.applicabilityByGarmentKey.get(
      subject.garmentKey,
    );
    applicability?.groups.forEach((group) => {
      if (!isCustomerAvailableGroup(group.selectionGroup, subject.garmentKey)) return;
      const selection = reconciliation.state.selectionsByGarmentKey[
        subject.garmentKey
      ]?.[group.selectionGroup];
      if (group.required && !selection) {
        blockers.push({
          code: "required_selection_missing",
          message: "Choose an option for this required garment detail.",
          garmentKey: subject.garmentKey,
          selectionGroup: group.selectionGroup,
        });
      }
    });
  });

  enumerateGarmentScopedCustomDetails(reconciliation.state).forEach(
    (occurrence) => {
      if (!isCustomerAvailableGroup(occurrence.selectionGroup, occurrence.garmentKey)) return;
      if (!occurrence.snapshot) {
        blockers.push({
          code: "snapshot_missing",
          message: "Refresh this garment detail before continuing.",
          garmentKey: occurrence.garmentKey,
          selectionGroup: occurrence.selectionGroup,
          optionId: occurrence.optionId,
        });
      } else if (occurrence.snapshot.requiresEvaluation) {
        blockers.push({
          code: "pricing_evaluation_required",
          message: "This personalized detail requires a price evaluation.",
          garmentKey: occurrence.garmentKey,
          selectionGroup: occurrence.selectionGroup,
          optionId: occurrence.optionId,
        });
      }
    },
  );

  const inputEntries = new Map(
    (personalizedInputs
      ? enumerateGarmentScopedCustomDetailInputs(personalizedInputs.state)
      : []
    ).map((entry) => [
      `${entry.garmentKey}\u0000${entry.selectionGroup}\u0000${entry.optionId}`,
      entry,
    ]),
  );
  enumerateGarmentScopedCustomDetails(reconciliation.state).forEach(
    (occurrence) => {
      if (!isCustomerAvailableGroup(occurrence.selectionGroup, occurrence.garmentKey)) return;
      if (
        occurrence.optionId !==
          PERSONALIZED_ADDITIONAL_REQUIREMENT_OPTION_ID ||
        !occurrence.snapshot?.requiresEvaluation
      ) {
        return;
      }
      const input = inputEntries.get(
        `${occurrence.garmentKey}\u0000${occurrence.selectionGroup}\u0000${occurrence.optionId}`,
      );
      const text = input && validateGarmentScopedCustomDetailText(input.text);
      if (!text || text.status === "empty") {
        blockers.push({
          code: "personalized_requirement_missing",
          message: "Describe your personalized requirement before continuing.",
          garmentKey: occurrence.garmentKey,
          selectionGroup: occurrence.selectionGroup,
          optionId: occurrence.optionId,
        });
      } else if (text.status !== "valid") {
        blockers.push({
          code: "personalized_requirement_invalid",
          message: "Your personalized requirement needs attention before continuing.",
          garmentKey: occurrence.garmentKey,
          selectionGroup: occurrence.selectionGroup,
          optionId: occurrence.optionId,
        });
      }
    },
  );

  const hasInvalid = blockers.some(
    (blocker) =>
      blocker.code === "physical_subject_invalid" ||
      blocker.code === "selection_reconciled" ||
      blocker.code === "snapshot_missing" ||
      blocker.code === "personalized_requirement_invalid",
  );
  const hasPending = blockers.some(
    (blocker) => blocker.code === "pricing_evaluation_required",
  );
  const hasIncomplete = blockers.some(
    (blocker) =>
      blocker.code === "earlier_stage_incomplete" ||
      blocker.code === "required_selection_missing" ||
      blocker.code === "personalized_requirement_missing",
  );
  return {
    status: hasInvalid
      ? "invalid"
      : hasIncomplete
        ? "incomplete"
        : hasPending
          ? "pricing_pending"
          : "complete",
    blockers,
  };
};

export interface GarmentScopedCustomDetailPricingLine {
  occurrenceKey: string;
  garmentKey: string;
  selectionGroup: CustomDetailSelectionGroup;
  optionId: string;
  label: string;
  quantity: 1;
  status: "exact" | "evaluation_required" | "invalid";
  unitPriceCents?: number;
  lineTotalCents?: number;
}

export type GarmentScopedCustomDetailsPricingResult =
  | {
      status: "exact";
      subtotalCents: number;
      subtotal: number;
      lines: readonly GarmentScopedCustomDetailPricingLine[];
    }
  | {
      status: "pending" | "invalid";
      exactSubtotalCents: number;
      lines: readonly GarmentScopedCustomDetailPricingLine[];
    };

export const calculateGarmentScopedCustomDetailsPricing = ({
  reconciliation,
  catalogInspection,
  showAdditionalClothesCosts,
}: {
  reconciliation: GarmentScopedCustomDetailsReconciliationResult;
  catalogInspection: CustomDetailCatalogInspection;
  /** Optional override for tests; defaults to SHOW_ADDITIONAL_CLOTHES_COSTS. */
  showAdditionalClothesCosts?: boolean;
}): GarmentScopedCustomDetailsPricingResult => {
  const availabilityOptions = { showAdditionalClothesCosts };
  const subjectByKey = new Map(
    reconciliation.subjects.map((subject) => [subject.garmentKey, subject]),
  );
  const isCustomerAvailableOccurrence = (
    group: string,
    garmentKey?: string,
  ) =>
    isCustomerVisibleAdditionalClothesCostForGarment(
      group,
      garmentKey ? subjectByKey.get(garmentKey)?.parentGarmentType : undefined,
      availabilityOptions,
    );
  const lines = enumerateGarmentScopedCustomDetails(reconciliation.state)
    .filter((occurrence) =>
      isCustomerAvailableOccurrence(
        occurrence.selectionGroup,
        occurrence.garmentKey,
      ),
    )
    .map((occurrence): GarmentScopedCustomDetailPricingLine => {
      const entry = catalogInspection.byOptionId.get(occurrence.optionId);
      const option = entry?.option;
      const occurrenceKey = `${occurrence.garmentKey}:${occurrence.selectionGroup}:${occurrence.optionId}`;
      if (
        !entry ||
        entry.lifecycleStatus !== "active" ||
        !option ||
        !option.active ||
        option.selectionGroup !== occurrence.selectionGroup ||
        reconciliation.applicabilityByGarmentKey
          .get(occurrence.garmentKey)
          ?.groups.find(
            (group) => group.selectionGroup === occurrence.selectionGroup,
          )
          ?.options.some((candidate) => candidate.id === occurrence.optionId) !==
          true
      ) {
        return {
          occurrenceKey,
          garmentKey: occurrence.garmentKey,
          selectionGroup: occurrence.selectionGroup,
          optionId: occurrence.optionId,
          label: option?.label || occurrence.optionId,
          quantity: 1,
          status: "invalid",
        };
      }
      if (entry.priceStatus === "evaluation_required") {
        return {
          occurrenceKey,
          garmentKey: occurrence.garmentKey,
          selectionGroup: occurrence.selectionGroup,
          optionId: option.id,
          label: option.label,
          quantity: 1,
          status: "evaluation_required",
        };
      }
      if (entry.priceStatus !== "exact" || entry.priceCents === undefined) {
        return {
          occurrenceKey,
          garmentKey: occurrence.garmentKey,
          selectionGroup: occurrence.selectionGroup,
          optionId: option.id,
          label: option.label,
          quantity: 1,
          status: "invalid",
        };
      }
      return {
        occurrenceKey,
        garmentKey: occurrence.garmentKey,
        selectionGroup: occurrence.selectionGroup,
        optionId: option.id,
        label: option.label,
        quantity: 1,
        status: "exact",
        unitPriceCents: entry.priceCents,
        lineTotalCents: entry.priceCents,
      };
    });
  const exactSubtotalCents = lines.reduce(
    (total, line) => total + (line.lineTotalCents || 0),
    0,
  );
  if (
    lines.some((line) => line.status === "invalid") ||
    reconciliation.diagnostics.some(
      (diagnostic) =>
        RECONCILIATION_SELECTION_CODES.has(diagnostic.code) &&
        isCustomerAvailableOccurrence(
          diagnostic.selectionGroup || "",
          diagnostic.garmentKey,
        ),
    )
  ) {
    return { status: "invalid", exactSubtotalCents, lines };
  }
  if (lines.some((line) => line.status === "evaluation_required")) {
    return { status: "pending", exactSubtotalCents, lines };
  }
  return {
    status: "exact",
    subtotalCents: exactSubtotalCents,
    subtotal: exactSubtotalCents / 100,
    lines,
  };
};
