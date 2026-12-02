import { getGarmentFabricCapacityUsageCopy } from "../config/StyleFabricCapacityConfig";
import { FabricCapacityEngine } from "../engine/FabricCapacityEngine";
import type {
  Fabric,
  FabricAllocationState,
  FabricGarmentType,
  GarmentTypeStepSelection,
} from "../types";
import { resolveCurrentCatalogueFabricForAssignment } from "./additionalGarmentFabricPicker";
import {
  assignFutureFabricToGarment,
  assignSameFabricProductToGarments,
  type FutureFabricPiecePlacement,
  formatFabricQuantityLimitChangeCopy,
  formatFabricUseForAllQuantityNote,
  getFabricQuantityFitBlockedCopyForGarment,
  getFabricQuantityIfGarmentsUseFabric,
  getFutureFabricBulkChoiceCandidates,
  getFutureFabricStep1AssignmentTargets,
  getFutureGarmentFabricPlanning,
  hasFutureReusableHalfCapacityForFabric,
  type FutureFabricAssignmentTarget,
  type FutureFabricBulkAssignmentResult,
} from "./designStudioFutureFabricStage";
import {
  formatFabricStockExhaustedCopy,
  getOrderAwareFabricStockPresentation,
} from "./fabricStockAvailability";
import type { FabricStockPresentation } from "./fabricStockPresentation";
import { resolveStep1SiblingSleeveDisplayLabel } from "./garmentLengthVariant";

export const STEP1_FABRIC_ASSIGNMENT_TITLE = "Assign Fabric to Garments";
export const STEP1_FABRIC_ASSIGNMENT_DESCRIPTION =
  "Choose which garments should use this Fabric.";
export const STEP1_FABRIC_GROUP_ASSIGN_BUTTON_LABEL = "Assign Fabric";
export const STEP1_SELECT_MORE_GARMENT_CAPACITY_MESSAGE =
  "1/2 fabric capacity will remain available.";
export const STEP1_FABRIC_CAPACITY_COMPLETE_MESSAGE = "Fabric capacity complete.";
export const STEP1_ZERO_CAPACITY_GUIDANCE_MESSAGE =
  "Select garments to use this Fabric.";
export const STEP1_EXISTING_FABRIC_PIECE_FULL_MESSAGE =
  "Your saved piece of this Fabric is full (2/2). Garments you tick here will use a new piece of this Fabric.";
export const STEP1_FINAL_RESIDUAL_CAPACITY_MESSAGE =
  "1/2 fabric capacity will remain available.";
export const formatStep1FabricCapacityProgress = (
  usedUnits: number,
  maxUnits: number = FabricCapacityEngine.MAX_UNITS_PER_ALLOCATION,
): string => `Fabric Capacity: ${usedUnits}/${maxUnits}`;
export const STEP1_USE_FOR_ALL_LABEL = "YES — Use for All";
export const STEP1_INSUFFICIENT_CAPACITY_REASON =
  "Not enough available Fabric capacity for this garment in the current assignment.";
export const STEP1_GARMENT_CAPACITY_MESSAGE = STEP1_INSUFFICIENT_CAPACITY_REASON;
export const STEP1_SELECTED_CAPACITY_MESSAGE =
  "This Fabric cannot cover all selected garments. Select fewer garments.";
export const STEP1_REMAINING_CAPACITY_MESSAGE =
  "This Fabric cannot cover all remaining garments. Select fewer garments.";
export const STEP1_GARMENT_ALREADY_ASSIGNED_MESSAGE =
  "One of the selected garments already has fabric assigned. No garments were changed.";
export const STEP1_ASSIGNMENT_FAILED_MESSAGE =
  "That fabric could not be assigned. No garments were changed.";
export const STEP1_FABRIC_NO_LONGER_AVAILABLE_MESSAGE =
  "This Fabric is no longer available. Close this window and choose another Fabric.";
export const STEP1_NO_GARMENTS_TO_ASSIGN_STATUS = "ALL GARMENTS HAVE FABRIC";

export type Step1FabricAssignmentDisplaySnapshot = {
  fabricCode: string;
  fabricName: string;
  description: string;
  color: string;
  colorHex: string;
  image?: string;
  stockStatus: Fabric["stockStatus"];
  stock?: number;
  category?: string;
};

export type PendingStep1FabricAssignment = {
  fabricCode: string;
  selectedGarmentKeys: string[];
  displayFabric: Step1FabricAssignmentDisplaySnapshot;
};

export type Step1FabricAssignmentCandidate = {
  garmentKey: string;
  garmentType: FabricGarmentType;
  garmentLabel?: string;
  fabricUnits: 1 | 2;
  capacityUsageCopy: string;
  individuallyAssignable: boolean;
  disabledReason: string | null;
};

export type Step1FabricCatalogueCardStatus =
  | "SELECT"
  | "USE AGAIN"
  | "IN USE"
  | "ALL GARMENTS HAVE FABRIC"
  | "UNAVAILABLE";

export type Step1FabricCatalogueCardAction = "select" | "use_again" | "none";

export type Step1FabricCatalogueCardPresentation = {
  status: Step1FabricCatalogueCardStatus;
  action: Step1FabricCatalogueCardAction;
};

export type Step1FabricAssignmentCommitResult =
  | {
      status: "assigned";
      state: FabricAllocationState;
      assignedGarmentKeys: string[];
    }
  | {
      status: "blocked";
      state: FabricAllocationState;
      error: string;
      reason:
        | "FABRIC_UNAVAILABLE"
        | "GARMENT_ALREADY_ASSIGNED"
        | "INVALID_CAPACITY"
        | "FABRIC_QUANTITY_LIMIT_REACHED"
        | "FABRIC_STOCK_EXHAUSTED"
        | "ASSIGNMENT_FAILED";
      failedGarmentKey?: string;
    };

export type Step1FabricAssignmentFailure = {
  garmentKey: string;
  message: string;
};

export type Step1FabricAssignmentEvaluation = {
  selectedCount: number;
  /** Units of the ticked garments only. */
  selectedCapacityUnits: number;
  /**
   * Units already used on the saved piece of this Fabric that ticked half-unit
   * garments join first (Use Again). 0 when there is no partly used piece.
   */
  existingCapacityUnits: number;
  /**
   * Header value for "Fabric Capacity: X/2": the saved piece's units after the
   * ticked garments are projected onto it, or the ticked units for a new piece.
   */
  capacityUnitsInUse: number;
  maxCapacityUnits: number;
  canAssignSelected: boolean;
  canUseForAll: boolean;
  groupingCapacityStatus: string | null;
  /** A product-stock failure belongs to the Fabric header, never a garment row. */
  fabricLevelError: string | null;
  selectedCapacityMessage: string | null;
  remainingCapacityMessage: string | null;
  /**
   * Neutral (non-error) note for YES — Use for All when using this Fabric for
   * every remaining garment would exceed Fabrics Needed. Never red: the
   * customer has done nothing wrong by opening the panel.
   */
  remainingCapacityNote: string | null;
  /**
   * Candidate interactivity is projected from the same bulk assignment
   * transaction used by the confirmation action. Selected rows deliberately
   * remain enabled so that a customer can always deselect them.
   */
  candidateEnabled: Record<string, boolean>;
  candidateMessages: Record<string, string | null>;
  selectedFailure: Step1FabricAssignmentFailure | null;
  remainingFailure: Step1FabricAssignmentFailure | null;
};

const formatPredictiveCandidateFailure = (
  result: FutureFabricBulkAssignmentResult | null,
): string => {
  if (result?.status === "blocked") {
    if (result.reason === "FABRIC_STOCK_EXHAUSTED") {
      return "Needs another Fabric piece; no additional stock available.";
    }
    if (result.reason === "FABRIC_QUANTITY_LIMIT_REACHED") {
      return "Needs another Fabric piece; the Fabric quantity limit has been reached.";
    }
  }
  return "This garment cannot be added to the current Fabric selection.";
};

const candidateGarmentKeys = (
  candidates: readonly FutureFabricAssignmentTarget[],
): string[] => candidates.map(({ assignment }) => assignment.garmentKey);

export const getUnassignedStep1FabricAssignmentCandidates = ({
  garmentTypeSelection,
  fabricAllocationState,
}: {
  garmentTypeSelection: GarmentTypeStepSelection;
  fabricAllocationState: FabricAllocationState;
}): FutureFabricAssignmentTarget[] =>
  getFutureFabricBulkChoiceCandidates({
    garmentTypeSelection,
    fabricAllocationState,
  });

export const shouldPromptStep1FabricAssignmentSelection = (
  eligibleCandidateCount: number,
): boolean => eligibleCandidateCount >= 2;

export const shouldOpenStep1FabricGroupingDialog = ({
  candidates,
  action,
  garmentTypeSelection,
  fabricAllocationState,
}: {
  candidates: readonly Step1FabricAssignmentCandidate[];
  action: Step1FabricCatalogueCardAction;
  garmentTypeSelection: GarmentTypeStepSelection;
  fabricAllocationState: FabricAllocationState;
}): boolean => {
  if (candidates.length === 0) {
    return false;
  }
  if (action === "use_again") {
    return shouldPromptStep1FabricAssignmentSelection(candidates.length);
  }
  if (candidates.length >= 2) {
    return true;
  }
  const only = candidates[0];
  if (!only) {
    return false;
  }
  if (only.fabricUnits >= FabricCapacityEngine.MAX_UNITS_PER_ALLOCATION) {
    return true;
  }
  const unassignedStep1 = getUnassignedStep1FabricAssignmentCandidates({
    garmentTypeSelection,
    fabricAllocationState,
  });
  if (unassignedStep1.length <= 1) {
    const hasPriorAssignments = fabricAllocationState.fabricAllocations.some(
      (allocation) => allocation.garmentAssignments.length > 0,
    );
    return hasPriorAssignments;
  }
  return true;
};

const hasExistingStep1FabricProductAllocation = (
  state: FabricAllocationState,
  garmentTypeSelection: GarmentTypeStepSelection,
  fabricCode: string,
): boolean => {
  const step1Keys = new Set(
    getFutureFabricStep1AssignmentTargets(garmentTypeSelection).map(
      ({ assignment }) => assignment.garmentKey,
    ),
  );
  return state.fabricAllocations.some(
    (allocation) =>
      allocation.fabricCode === fabricCode &&
      allocation.garmentAssignments.some((assignment) =>
        step1Keys.has(assignment.garmentKey),
      ),
  );
};

const hasExistingFabricProductAllocation = (
  state: FabricAllocationState,
  fabricCode: string,
): boolean =>
  state.fabricAllocations.some(
    (allocation) =>
      allocation.fabricCode === fabricCode &&
      allocation.garmentAssignments.length > 0,
  );

export const createStep1FabricAssignmentDisplaySnapshot = (
  fabric: Fabric,
): Step1FabricAssignmentDisplaySnapshot => ({
  fabricCode: fabric.code,
  fabricName: fabric.name,
  description: fabric.description,
  color: fabric.color,
  colorHex: fabric.colorHex,
  image: fabric.image,
  stockStatus: fabric.stockStatus,
  stock: fabric.stock,
  category: fabric.category,
});

export const toStep1AssignmentDisplayFabric = (
  snapshot: Step1FabricAssignmentDisplaySnapshot,
): Fabric => ({
  code: snapshot.fabricCode,
  name: snapshot.fabricName,
  description: snapshot.description,
  color: snapshot.color,
  colorHex: snapshot.colorHex,
  image: snapshot.image,
  stockStatus: snapshot.stockStatus,
  stock: snapshot.stock,
  category: snapshot.category,
  priceMultiplier: 1,
});

export const resolveStep1AssignmentDialogFabric = ({
  fabrics,
  fabricCode,
  displaySnapshot,
}: {
  fabrics: readonly Fabric[];
  fabricCode: string;
  displaySnapshot: Step1FabricAssignmentDisplaySnapshot;
}): {
  currentFabric: Fabric | null;
  displayFabric: Fabric;
  unavailableError: string | null;
} => {
  const resolution = resolveCurrentCatalogueFabricForAssignment({
    fabrics,
    fabricCode,
  });
  if (resolution.status === "resolved") {
    return {
      currentFabric: resolution.fabric,
      displayFabric: resolution.fabric,
      unavailableError: null,
    };
  }
  const liveMatch =
    fabrics.find((candidate) => candidate.code === fabricCode) ?? null;
  return {
    currentFabric: null,
    displayFabric: liveMatch ?? toStep1AssignmentDisplayFabric(displaySnapshot),
    unavailableError:
      resolution.code === "missing"
        ? STEP1_FABRIC_NO_LONGER_AVAILABLE_MESSAGE
        : resolution.reason,
  };
};

export const getRemainingCapacityUnitsOnExistingFabricAllocations = ({
  fabricAllocationState,
  fabricCode,
}: {
  fabricAllocationState: FabricAllocationState;
  fabricCode: string;
}): number =>
  fabricAllocationState.fabricAllocations
    .filter((allocation) => allocation.fabricCode === fabricCode)
    .reduce((remaining, allocation) => {
      const usedUnits = allocation.garmentAssignments.reduce(
        (total, assignment) => total + assignment.fabricUnits,
        0,
      );
      return (
        remaining +
        Math.max(0, FabricCapacityEngine.MAX_UNITS_PER_ALLOCATION - usedUnits)
      );
    }, 0);

const dryRunAssignGarmentKeys = ({
  state,
  garmentTypeSelection,
  fabricCode,
  garmentKeys,
  fabrics,
}: {
  state: FabricAllocationState;
  garmentTypeSelection: GarmentTypeStepSelection;
  fabricCode: string;
  garmentKeys: readonly string[];
  fabrics?: readonly Fabric[];
}): FutureFabricBulkAssignmentResult => {
  if (garmentKeys.length === 0) {
    return {
      status: "blocked",
      state,
      reason: "INVALID_CAPACITY",
    };
  }
  return assignSameFabricProductToGarments({
    state,
    garmentTypeSelection,
    fabricCode,
    garmentKeys,
    fabrics,
  });
};

export const dryRunAssignFabricProductToStep1GarmentKeys = dryRunAssignGarmentKeys;

/**
 * Pending Assign Fabric checkboxes may preview remaining capacity without
 * mutating allocation authority. Deselecting drops the dry-run projection.
 */
export const projectPendingStep1FabricStockPresentation = ({
  fabric,
  fabricAllocationState,
  selectedGarmentKeys,
  garmentTypeSelection,
  fabrics,
}: {
  fabric: Pick<Fabric, "code" | "stock" | "stockStatus">;
  fabricAllocationState: FabricAllocationState;
  selectedGarmentKeys: readonly string[];
  garmentTypeSelection: GarmentTypeStepSelection;
  fabrics?: readonly Fabric[];
}): FabricStockPresentation => {
  const projectedState =
    selectedGarmentKeys.length === 0
      ? fabricAllocationState
      : (() => {
          const result = dryRunAssignGarmentKeys({
            state: fabricAllocationState,
            garmentTypeSelection,
            fabricCode: fabric.code,
            garmentKeys: selectedGarmentKeys,
            fabrics,
          });
          return result.status === "assigned"
            ? result.state
            : fabricAllocationState;
        })();
  return getOrderAwareFabricStockPresentation(fabric, projectedState, {
    hasCompatibleReusableHalfCapacity: hasFutureReusableHalfCapacityForFabric({
      fabricAllocationState: projectedState,
      fabricCode: fabric.code,
    }),
  });
};

export const canAssignFabricProductToStep1Garment = ({
  garmentTypeSelection,
  fabricAllocationState,
  fabricCode,
  garmentKey,
  fabrics,
}: {
  garmentTypeSelection: GarmentTypeStepSelection;
  fabricAllocationState: FabricAllocationState;
  fabricCode: string;
  garmentKey: string;
  fabrics?: readonly Fabric[];
}): boolean => {
  const result = assignFutureFabricToGarment({
    state: fabricAllocationState,
    garmentTypeSelection,
    garmentKey,
    fabricCode,
    fabrics,
  });
  return result.status === "assigned";
};

export const canAssignFabricProductToStep1GarmentKeys = ({
  garmentTypeSelection,
  fabricAllocationState,
  fabricCode,
  garmentKeys,
  fabrics,
}: {
  garmentTypeSelection: GarmentTypeStepSelection;
  fabricAllocationState: FabricAllocationState;
  fabricCode: string;
  garmentKeys: readonly string[];
  fabrics?: readonly Fabric[];
}): boolean =>
  dryRunAssignGarmentKeys({
    state: fabricAllocationState,
    garmentTypeSelection,
    fabricCode,
    garmentKeys,
    fabrics,
  }).status === "assigned";

export const buildStep1FabricAssignmentCandidates = ({
  garmentTypeSelection,
  fabricAllocationState,
  fabricCode,
  fabrics,
}: {
  garmentTypeSelection: GarmentTypeStepSelection;
  fabricAllocationState: FabricAllocationState;
  fabricCode: string;
  fabrics?: readonly Fabric[];
}): Step1FabricAssignmentCandidate[] =>
  getUnassignedStep1FabricAssignmentCandidates({
    garmentTypeSelection,
    fabricAllocationState,
  }).map(({ assignment }) => {
    const result = assignFutureFabricToGarment({
      state: fabricAllocationState,
      garmentTypeSelection,
      garmentKey: assignment.garmentKey,
      fabricCode,
      fabrics,
    });
    const individuallyAssignable = result.status === "assigned";
    const requiredFabricQuantity = getFutureGarmentFabricPlanning({
      garmentTypeSelection,
      fabricAllocationState,
    }).requiredFabricQuantity;
    const siblingLabel = resolveStep1SiblingSleeveDisplayLabel(
      garmentTypeSelection,
      assignment.garmentKey,
      assignment.garmentType,
    );
    return {
      garmentKey: assignment.garmentKey,
      garmentType: assignment.garmentType,
      ...(siblingLabel ? { garmentLabel: siblingLabel } : {}),
      fabricUnits: assignment.fabricUnits,
      capacityUsageCopy: getGarmentFabricCapacityUsageCopy(assignment.garmentType),
      individuallyAssignable,
      disabledReason: individuallyAssignable
        ? null
        : result.status === "blocked" &&
            result.reason === "FABRIC_STOCK_EXHAUSTED"
          ? null
          : result.status === "blocked" &&
              result.reason === "FABRIC_QUANTITY_LIMIT_REACHED"
            ? getFabricQuantityFitBlockedCopyForGarment({
                state: fabricAllocationState,
                garmentTypeSelection,
                garmentKey: assignment.garmentKey,
                fabricCode,
                fabrics,
              }) ?? formatFabricQuantityLimitChangeCopy(requiredFabricQuantity)
            : STEP1_INSUFFICIENT_CAPACITY_REASON,
    };
  });

const failureFromDryRun = (
  result: FutureFabricBulkAssignmentResult | null,
): Step1FabricAssignmentFailure | null => {
  if (!result || result.status !== "blocked" || !result.failedGarmentKey) {
    return null;
  }
  if (
    result.reason === "FABRIC_QUANTITY_LIMIT_REACHED" ||
    result.reason === "FABRIC_STOCK_EXHAUSTED"
  ) {
    return null;
  }
  if (result.reason !== "INVALID_CAPACITY") {
    return null;
  }
  return {
    garmentKey: result.failedGarmentKey,
    message: STEP1_GARMENT_CAPACITY_MESSAGE,
  };
};

const globalMessageForBlockedDryRun = ({
  result,
  failure,
  fallback,
  requiredFabricQuantity,
}: {
  result: FutureFabricBulkAssignmentResult | null;
  failure: Step1FabricAssignmentFailure | null;
  fallback: string;
  requiredFabricQuantity: number;
}): string | null => {
  if (!result || result.status === "assigned") return null;
  if (failure) return null;
  if (result.reason === "FABRIC_QUANTITY_LIMIT_REACHED") {
    return formatFabricQuantityLimitChangeCopy(requiredFabricQuantity);
  }
  if (result.reason === "FABRIC_STOCK_EXHAUSTED") {
    return formatFabricStockExhaustedCopy();
  }
  return fallback;
};

const allocationUsedUnits = (
  allocation: FabricAllocationState["fabricAllocations"][number],
): number =>
  allocation.garmentAssignments.reduce(
    (total, assignment) => total + assignment.fabricUnits,
    0,
  );

/**
 * The saved piece of `fabricCode` that a ticked half-unit garment joins first:
 * the active allocation when it matches, then the others in order (mirrors
 * the assignment engine's append order). Only partly used pieces count.
 */
export const getExistingPartialFabricPiece = (
  state: FabricAllocationState,
  fabricCode: string,
): FabricAllocationState["fabricAllocations"][number] | null => {
  const matching = state.fabricAllocations.filter(
    (allocation) =>
      allocation.fabricCode === fabricCode &&
      allocation.garmentAssignments.length > 0,
  );
  const ordered = [
    ...matching.filter(
      (allocation) => allocation.allocationId === state.activeAllocationId,
    ),
    ...matching.filter(
      (allocation) => allocation.allocationId !== state.activeAllocationId,
    ),
  ];
  return (
    ordered.find(
      (allocation) =>
        allocationUsedUnits(allocation) <
        FabricCapacityEngine.MAX_UNITS_PER_ALLOCATION,
    ) ?? null
  );
};

export const evaluateStep1FabricAssignmentSelection = ({
  candidates,
  selectedGarmentKeys,
  garmentTypeSelection,
  fabricAllocationState,
  fabricCode,
  fabrics,
}: {
  candidates: readonly Step1FabricAssignmentCandidate[];
  selectedGarmentKeys: readonly string[];
  garmentTypeSelection: GarmentTypeStepSelection;
  fabricAllocationState: FabricAllocationState;
  fabricCode: string;
  fabrics?: readonly Fabric[];
}): Step1FabricAssignmentEvaluation => {
  const requiredFabricQuantity = getFutureGarmentFabricPlanning({
    garmentTypeSelection,
    fabricAllocationState,
  }).requiredFabricQuantity;
  const candidateKeys = new Set(candidates.map((candidate) => candidate.garmentKey));
  const selected = selectedGarmentKeys.filter((garmentKey) =>
    candidateKeys.has(garmentKey),
  );
  const remainingKeys = candidates.map((candidate) => candidate.garmentKey);
  const selectedResult =
    selected.length === 0
      ? null
      : dryRunAssignGarmentKeys({
          state: fabricAllocationState,
          garmentTypeSelection,
          fabricCode,
          garmentKeys: selected,
          fabrics,
        });
  const remainingResult =
    remainingKeys.length === 0
      ? null
      : dryRunAssignGarmentKeys({
          state: fabricAllocationState,
          garmentTypeSelection,
          fabricCode,
          garmentKeys: remainingKeys,
          fabrics,
        });
  const canAssignSelected = selectedResult?.status === "assigned";
  const canUseForAll = remainingResult?.status === "assigned";
  const selectedFailure =
    selected.length > 0 && !canAssignSelected
      ? failureFromDryRun(selectedResult)
      : null;
  const remainingFailure = !canUseForAll
    ? failureFromDryRun(remainingResult)
    : null;
  const fabricLevelError =
    selected.length > 0 &&
    selectedResult?.status === "blocked" &&
    selectedResult.reason === "FABRIC_STOCK_EXHAUSTED"
      ? formatFabricStockExhaustedCopy()
      : null;
  const candidateByKey = new Map(
    candidates.map((candidate) => [candidate.garmentKey, candidate]),
  );
  const selectedCapacityUnits = selected.reduce(
    (total, garmentKey) =>
      total + (candidateByKey.get(garmentKey)?.fabricUnits ?? 0),
    0,
  );
  const maxCapacityUnits = FabricCapacityEngine.MAX_UNITS_PER_ALLOCATION;
  // Use Again: ticked garments first join the saved piece of this Fabric that
  // still has room (same order as the assignment engine), so the capacity
  // summary must start from that piece's used units, not from 0.
  const existingPiece = getExistingPartialFabricPiece(
    fabricAllocationState,
    fabricCode,
  );
  const existingCapacityUnits = existingPiece
    ? allocationUsedUnits(existingPiece)
    : 0;
  const projectedExistingPiece =
    existingPiece && selectedResult?.status === "assigned"
      ? selectedResult.state.fabricAllocations.find(
          (allocation) => allocation.allocationId === existingPiece.allocationId,
        )
      : undefined;
  const capacityUnitsInUse = existingPiece
    ? projectedExistingPiece
      ? allocationUsedUnits(projectedExistingPiece)
      : Math.min(maxCapacityUnits, existingCapacityUnits + selectedCapacityUnits)
    : selectedCapacityUnits;
  const savedPieceFull =
    !existingPiece &&
    fabricAllocationState.fabricAllocations.some(
      (allocation) =>
        allocation.fabricCode === fabricCode &&
        allocation.garmentAssignments.length > 0,
    );
  let groupingCapacityStatus: string | null = null;
  if (selected.length === 0) {
    groupingCapacityStatus = savedPieceFull
      ? STEP1_EXISTING_FABRIC_PIECE_FULL_MESSAGE
      : STEP1_ZERO_CAPACITY_GUIDANCE_MESSAGE;
  } else if (capacityUnitsInUse >= maxCapacityUnits) {
    groupingCapacityStatus = STEP1_FABRIC_CAPACITY_COMPLETE_MESSAGE;
  } else {
    groupingCapacityStatus = STEP1_SELECT_MORE_GARMENT_CAPACITY_MESSAGE;
  }
  const selectedKeySet = new Set(selected);
  // State as if the ticked garments were already assigned; per-row guidance
  // points at Fabrics with free capacity in this projected state.
  const selectedProjectedState =
    selectedResult?.status === "assigned"
      ? selectedResult.state
      : fabricAllocationState;
  const candidateEnabled: Record<string, boolean> = {};
  const candidateMessages: Record<string, string | null> = {};
  for (const candidate of candidates) {
    const messages: string[] = [];
    const isSelected = selectedKeySet.has(candidate.garmentKey);
    const projectedResult = isSelected
      ? null
      : dryRunAssignGarmentKeys({
          state: fabricAllocationState,
          garmentTypeSelection,
          fabricCode,
          garmentKeys: [...selected, candidate.garmentKey],
          fabrics,
        });
    const canAddCandidate = projectedResult?.status === "assigned";
    candidateEnabled[candidate.garmentKey] = isSelected || canAddCandidate;
    if (!isSelected && !canAddCandidate) {
      const fitCopy =
        projectedResult?.status === "blocked" &&
        projectedResult.reason === "FABRIC_QUANTITY_LIMIT_REACHED"
          ? getFabricQuantityFitBlockedCopyForGarment({
              state: selectedProjectedState,
              garmentTypeSelection,
              garmentKey: candidate.garmentKey,
              fabricCode,
              fabrics,
            })
          : null;
      messages.push(
        fitCopy ??
          (projectedResult?.status === "blocked" &&
          (projectedResult.reason === "FABRIC_STOCK_EXHAUSTED" ||
            projectedResult.reason === "FABRIC_QUANTITY_LIMIT_REACHED")
            ? formatPredictiveCandidateFailure(projectedResult)
            : candidate.disabledReason ??
                formatPredictiveCandidateFailure(projectedResult)),
      );
    } else if (candidate.disabledReason) {
      messages.push(candidate.disabledReason);
    }
    if (selectedFailure?.garmentKey === candidate.garmentKey) {
      messages.push(selectedFailure.message);
    }
    if (remainingFailure?.garmentKey === candidate.garmentKey) {
      messages.push(remainingFailure.message);
    }
    candidateMessages[candidate.garmentKey] = [...new Set(messages)][0] ?? null;
  }

  const remainingQuantityIfUsedForAll =
    remainingResult?.status === "blocked" &&
    remainingResult.reason === "FABRIC_QUANTITY_LIMIT_REACHED"
      ? getFabricQuantityIfGarmentsUseFabric({
          state: fabricAllocationState,
          garmentTypeSelection,
          fabricCode,
          garmentKeys: remainingKeys,
        })
      : null;
  const remainingCapacityNote =
    !fabricLevelError &&
    remainingQuantityIfUsedForAll !== null &&
    remainingQuantityIfUsedForAll > requiredFabricQuantity
      ? formatFabricUseForAllQuantityNote(
          remainingQuantityIfUsedForAll,
          requiredFabricQuantity,
        )
      : null;

  return {
    selectedCount: selected.length,
    selectedCapacityUnits,
    existingCapacityUnits,
    capacityUnitsInUse,
    maxCapacityUnits,
    canAssignSelected,
    canUseForAll,
    groupingCapacityStatus,
    fabricLevelError,
    selectedCapacityMessage:
      !fabricLevelError && selected.length > 0 && !canAssignSelected
        ? globalMessageForBlockedDryRun({
            result: selectedResult,
            failure: selectedFailure,
            fallback: STEP1_SELECTED_CAPACITY_MESSAGE,
            requiredFabricQuantity,
          })
        : null,
    remainingCapacityNote,
    remainingCapacityMessage:
      !fabricLevelError &&
      !remainingCapacityNote &&
      !(
        remainingResult?.status === "blocked" &&
        remainingResult.reason === "FABRIC_STOCK_EXHAUSTED"
      ) &&
      remainingKeys.length > 0 &&
      !canUseForAll
        ? globalMessageForBlockedDryRun({
            result: remainingResult,
            failure: remainingFailure,
            fallback: STEP1_REMAINING_CAPACITY_MESSAGE,
            requiredFabricQuantity,
          })
        : null,
    candidateEnabled,
    candidateMessages,
    selectedFailure,
    remainingFailure,
  };
};

export const resolveStep1FabricCatalogueCardPresentation = ({
  fabricCode,
  garmentTypeSelection,
  fabricAllocationState,
  availabilityMessage,
  fabrics,
}: {
  fabricCode: string;
  garmentTypeSelection: GarmentTypeStepSelection;
  fabricAllocationState: FabricAllocationState;
  availabilityMessage: string | null;
  fabrics?: readonly Fabric[];
}): Step1FabricCatalogueCardPresentation => {
  if (availabilityMessage) {
    return { status: "UNAVAILABLE", action: "none" };
  }
  const candidates = buildStep1FabricAssignmentCandidates({
    garmentTypeSelection,
    fabricAllocationState,
    fabricCode,
    fabrics,
  });
  const usedOnStep1 = hasExistingStep1FabricProductAllocation(
    fabricAllocationState,
    garmentTypeSelection,
    fabricCode,
  );
  const canServeRemaining = candidates.some(
    (candidate) => candidate.individuallyAssignable,
  );
  if (!usedOnStep1 && candidates.length > 0 && canServeRemaining) {
    return { status: "SELECT", action: "select" };
  }
  if (usedOnStep1 && candidates.length > 0 && canServeRemaining) {
    return { status: "USE AGAIN", action: "use_again" };
  }
  if (
    usedOnStep1 ||
    hasExistingFabricProductAllocation(fabricAllocationState, fabricCode)
  ) {
    return { status: "IN USE", action: "none" };
  }
  if (candidates.length > 0) {
    return { status: "SELECT", action: "none" };
  }
  return { status: "ALL GARMENTS HAVE FABRIC", action: "none" };
};

const resolveCommitTargets = ({
  garmentTypeSelection,
  fabricAllocationState,
  selectedGarmentKeys,
  mode,
}: {
  garmentTypeSelection: GarmentTypeStepSelection;
  fabricAllocationState: FabricAllocationState;
  selectedGarmentKeys: readonly string[];
  mode: "selected" | "all_remaining";
}): { garmentKeys: string[]; error?: Step1FabricAssignmentCommitResult } => {
  const currentCandidates = getUnassignedStep1FabricAssignmentCandidates({
    garmentTypeSelection,
    fabricAllocationState,
  });
  const currentKeys = candidateGarmentKeys(currentCandidates);
  if (mode === "all_remaining") {
    return { garmentKeys: currentKeys };
  }
  const requested = [...selectedGarmentKeys];
  if (requested.some((garmentKey) => !currentKeys.includes(garmentKey))) {
    return {
      garmentKeys: [],
      error: {
        status: "blocked",
        state: fabricAllocationState,
        error: STEP1_GARMENT_ALREADY_ASSIGNED_MESSAGE,
        reason: "GARMENT_ALREADY_ASSIGNED",
        failedGarmentKey: requested.find(
          (garmentKey) => !currentKeys.includes(garmentKey),
        ),
      },
    };
  }
  return { garmentKeys: requested };
};

export const commitStep1FabricAssignment = ({
  state,
  garmentTypeSelection,
  fabrics,
  fabricCode,
  selectedGarmentKeys,
  mode,
  placement = "auto",
}: {
  state: FabricAllocationState;
  garmentTypeSelection: GarmentTypeStepSelection;
  fabrics: readonly Fabric[];
  fabricCode: string;
  selectedGarmentKeys: readonly string[];
  mode: "selected" | "all_remaining";
  placement?: FutureFabricPiecePlacement;
}): Step1FabricAssignmentCommitResult => {
  const resolved = resolveCurrentCatalogueFabricForAssignment({
    fabrics,
    fabricCode,
  });
  if (resolved.status !== "resolved") {
    return {
      status: "blocked",
      state,
      error: resolved.reason,
      reason: "FABRIC_UNAVAILABLE",
    };
  }
  const currentFabricCode = resolved.fabric.code;
  const targets = resolveCommitTargets({
    garmentTypeSelection,
    fabricAllocationState: state,
    selectedGarmentKeys,
    mode,
  });
  if (targets.error) {
    return targets.error;
  }
  const garmentKeys = targets.garmentKeys;
  if (garmentKeys.length === 0) {
    return {
      status: "blocked",
      state,
      error: STEP1_ASSIGNMENT_FAILED_MESSAGE,
      reason: "ASSIGNMENT_FAILED",
    };
  }
  const result = assignSameFabricProductToGarments({
    state,
    garmentTypeSelection,
    fabricCode: currentFabricCode,
    garmentKeys,
    fabrics,
    placement,
  });
  if (result.status !== "assigned") {
    const requiredFabricQuantity = getFutureGarmentFabricPlanning({
      garmentTypeSelection,
      fabricAllocationState: state,
    }).requiredFabricQuantity;
    if (result.reason === "FABRIC_QUANTITY_LIMIT_REACHED") {
      return {
        status: "blocked",
        state,
        error: formatFabricQuantityLimitChangeCopy(requiredFabricQuantity),
        reason: "FABRIC_QUANTITY_LIMIT_REACHED",
        failedGarmentKey: result.failedGarmentKey,
      };
    }
    if (result.reason === "FABRIC_STOCK_EXHAUSTED") {
      return {
        status: "blocked",
        state,
        error: formatFabricStockExhaustedCopy(),
        reason: "FABRIC_STOCK_EXHAUSTED",
        failedGarmentKey: result.failedGarmentKey,
      };
    }
    return {
      status: "blocked",
      state,
      error: result.failedGarmentKey
        ? STEP1_GARMENT_CAPACITY_MESSAGE
        : STEP1_ASSIGNMENT_FAILED_MESSAGE,
      reason:
        result.reason === "INVALID_CAPACITY"
          ? "INVALID_CAPACITY"
          : "ASSIGNMENT_FAILED",
      failedGarmentKey: result.failedGarmentKey,
    };
  }
  return {
    status: "assigned",
    state: result.state,
    assignedGarmentKeys: result.assignedGarmentKeys,
  };
};
