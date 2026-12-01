import type {
  AiTryOnFailureCode,
  AiTryOnResumableJobReference,
  AiTryOnVerifiedPrivateResultReference,
  AiTryOnWorkflowStateV1,
  FabricAllocation,
  GarmentScopedCustomDetailsStateV1,
  GarmentTypeStepSelection,
} from "../types.js";
import type { PhysicalGarmentOccurrence } from "./designSourceState.js";
import type { GarmentScopedCustomDetailsCompletionResult } from "./garmentScopedCustomDetailsDomain.js";
import {
  fitHintsFingerprintIdentity,
  type AiTryOnFitHint,
} from "./aiTryOnFitHints.js";
import {
  AI_TRY_ON_UPLOADED_DESIGN_PROMPT_VERSION,
  AI_TRY_ON_OUTFIT_PROMPT_VERSION,
  AI_TRY_ON_PROMPT_VERSION,
  AI_TRY_ON_STYLE_PHOTO_PROMPT_VERSION,
  AI_TRY_ON_TOP_TUCK_PREFERENCES,
  type AiTryOnGenerationRequest,
  type AiTryOnTopTuckPreference,
} from "./aiTryOnGatewayContract.js";
import { DESIGN_STUDIO_STAGE_IDS } from "./designSourceJourney.js";
import { AI_TRY_ON_DEFAULT_MODELS, findAiTryOnDefaultModel } from "./aiTryOnDefaultModels.js";
import {
  orderDetailsFingerprintIdentity,
  type AiTryOnOrderDetails,
} from "./aiTryOnOrderDetails.js";
import {
  getBaseConstructionForGarmentKey,
  getStep1BaseGarmentSpecs,
} from "./garmentLengthVariant.js";

export const AI_TRY_ON_WORKFLOW_SCHEMA_VERSION = 1 as const;

const FAILURE_CODES = new Set<AiTryOnFailureCode>([
  "interrupted",
  "provider_unavailable",
  "provider_rejected",
  "processing_failed",
]);
const OPAQUE_REFERENCE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,191}$/;
const UNSAFE_REFERENCE_PATTERN = /^(?:https?:|blob:|data:)/i;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const isOpaqueReference = (value: unknown): value is string =>
  typeof value === "string" &&
  OPAQUE_REFERENCE_PATTERN.test(value) &&
  !UNSAFE_REFERENCE_PATTERN.test(value);

const normalizeJobReference = (
  value: unknown,
): AiTryOnResumableJobReference | null =>
  isRecord(value) &&
  value.kind === "resumable_job" &&
  isOpaqueReference(value.jobId)
    ? { kind: "resumable_job", jobId: value.jobId }
    : null;

export const normalizeVerifiedAiTryOnResultReference = (
  value: unknown,
): AiTryOnVerifiedPrivateResultReference | null =>
  isRecord(value) &&
  value.kind === "verified_private_try_on_result" &&
  isOpaqueReference(value.assetId) &&
  isOpaqueReference(value.ownerBindingId)
    ? {
        kind: "verified_private_try_on_result",
        assetId: value.assetId,
        ownerBindingId: value.ownerBindingId,
      }
    : null;

export const createEmptyAiTryOnWorkflowState = (): AiTryOnWorkflowStateV1 => ({
  schemaVersion: AI_TRY_ON_WORKFLOW_SCHEMA_VERSION,
  status: "not_started",
  inputFingerprint: null,
});

const normalizeFailure = (
  value: unknown,
): AiTryOnWorkflowStateV1["failure"] => {
  if (!isRecord(value) || typeof value.retryable !== "boolean") return undefined;
  const code =
    typeof value.code === "string" &&
    FAILURE_CODES.has(value.code as AiTryOnFailureCode)
      ? (value.code as AiTryOnFailureCode)
      : "processing_failed";
  return { code, retryable: value.retryable };
};

export const normalizeAiTryOnWorkflowState = (
  value: unknown,
): AiTryOnWorkflowStateV1 | null => {
  if (!isRecord(value) || value.schemaVersion !== 1) return null;
  const statuses = new Set([
    "not_started",
    "awaiting_input",
    "ready",
    "processing",
    "completed",
    "failed",
    "skipped",
    "stale",
    "unavailable",
  ]);
  if (typeof value.status !== "string" || !statuses.has(value.status)) {
    return null;
  }
  const rawInputFingerprint = value.inputFingerprint;
  const inputFingerprint: string | null =
    rawInputFingerprint === null
      ? null
      : isOpaqueReference(rawInputFingerprint)
        ? rawInputFingerprint
        : null;
  const jobReference = normalizeJobReference(value.jobReference);
  const resultReference = normalizeVerifiedAiTryOnResultReference(
    value.resultReference,
  );
  const failure = normalizeFailure(value.failure);

  // `processing` may omit a job reference. Generation is synchronous, so a
  // client id is not a server job. Draft reload uses
  // restoreAiTryOnWorkflowState, which marks an in-flight generate interrupted.
  if (value.status === "completed" && (!inputFingerprint || !resultReference)) {
    return null;
  }
  if (value.status === "failed" && !failure) return null;

  return {
    schemaVersion: 1,
    status: value.status as AiTryOnWorkflowStateV1["status"],
    inputFingerprint,
    ...(jobReference ? { jobReference } : {}),
    ...(resultReference ? { resultReference } : {}),
    ...(failure ? { failure } : {}),
    ...(value.status === "skipped" && value.skipOrigin === "continued_while_generating"
      ? { skipOrigin: "continued_while_generating" as const }
      : {}),
  };
};

/**
 * Draft or reload of a Try-on workflow.
 * A `processing` state was an in-flight synchronous generate. The server
 * does not keep a job the client can resume, including when an older client
 * stored a local `job-…` id. Reloading marks that attempt interrupted and
 * retryable. It does not mean a preview was saved.
 */
export const restoreAiTryOnWorkflowState = (
  value: unknown,
): AiTryOnWorkflowStateV1 | null => {
  const normalized = normalizeAiTryOnWorkflowState(value);
  if (!normalized || normalized.status !== "processing") return normalized;
  return {
    schemaVersion: 1,
    status: "failed",
    inputFingerprint: normalized.inputFingerprint,
    failure: { code: "interrupted", retryable: true },
  };
};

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

const hashVisualIdentity = (value: unknown): string => {
  const serialized = stableSerialize(value);
  let first = 2166136261;
  let second = 2246822507;
  for (let index = 0; index < serialized.length; index += 1) {
    const code = serialized.charCodeAt(index);
    first = Math.imul(first ^ code, 16777619);
    second = Math.imul(second ^ code, 3266489917);
  }
  return `tryon-v1-${(first >>> 0).toString(16).padStart(8, "0")}${(
    second >>>
    0
  )
    .toString(16)
    .padStart(8, "0")}`;
};

/**
 * Visual design identity for one garment. Taken from that garment's
 * occurrence assignment, never from the legacy scalar design source.
 */
export interface AiTryOnGarmentDesignIdentity {
  readonly garmentKey: string;
  readonly sourceKind: "catalog" | "uploaded";
  readonly sourceKey: string;
  readonly catalogStyleId?: string;
  readonly uploadedSourceRef?: string;
}

export interface AiTryOnOccurrenceDesignSource {
  readonly garmentKey: string;
  readonly assignment: {
    readonly garmentKey: string;
    readonly sourceKind: string;
    readonly sourceKey: string;
    readonly catalogStyleId?: string;
    readonly uploadedSourceRef?: string;
  } | null;
}

/**
 * Returns one design identity per garment.
 * Returns null when there are no garments or any garment has no assignment.
 */
export const resolveAiTryOnGarmentDesigns = (
  occurrences: readonly AiTryOnOccurrenceDesignSource[],
): readonly AiTryOnGarmentDesignIdentity[] | null => {
  if (occurrences.length === 0) return null;
  const designs: AiTryOnGarmentDesignIdentity[] = [];
  for (const occurrence of occurrences) {
    const assignment = occurrence.assignment;
    if (
      !assignment ||
      assignment.garmentKey !== occurrence.garmentKey ||
      (assignment.sourceKind !== "catalog" &&
        assignment.sourceKind !== "uploaded") ||
      assignment.sourceKey.trim().length === 0
    ) {
      return null;
    }
    designs.push({
      garmentKey: assignment.garmentKey,
      sourceKind: assignment.sourceKind,
      sourceKey: assignment.sourceKey,
      ...(assignment.sourceKind === "catalog" && assignment.catalogStyleId
        ? { catalogStyleId: assignment.catalogStyleId }
        : {}),
      ...(assignment.sourceKind === "uploaded" && assignment.uploadedSourceRef
        ? { uploadedSourceRef: assignment.uploadedSourceRef }
        : {}),
    });
  }
  return designs;
};

export interface AiTryOnVisualInput {
  garmentTypeSelection: GarmentTypeStepSelection;
  physicalOccurrences?: readonly PhysicalGarmentOccurrence[];
  fabricAllocations: readonly FabricAllocation[];
  selectedStyleId: string;
  /**
   * Per-garment design identity. When present, this replaces selectedStyleId
   * in the fingerprint so an empty legacy design source cannot change it.
   */
  garmentDesigns?: readonly AiTryOnGarmentDesignIdentity[];
  garmentScopedCustomDetails?: GarmentScopedCustomDetailsStateV1;
  customerPhotoAssetIdentity?: {
    assetId: string;
    ownerBindingId: string;
  } | null;
  personalizedInputRevision?: string | null;
  /**
   * Tier-1 measurement fit hints sent to the prompt. Included in the
   * fingerprint only when non-empty, so orders without measurements keep
   * their existing fingerprint.
   */
  measurementFitHints?: readonly AiTryOnFitHint[] | null;
  /** Visible order details sent to the prompt; any change marks the result stale. */
  orderDetails?: AiTryOnOrderDetails | null;
}

/**
 * Fit hints may only change the Try-on fingerprint when Measurement comes
 * before AI Try-on in the journey (PR #1181). While Try-on comes first,
 * folding later measurements in would turn a finished Try-on stale and lock
 * Measurement again, so the hints still reach the prompt but not the
 * fingerprint.
 */
export const AI_TRY_ON_FIT_HINTS_IN_FINGERPRINT =
  DESIGN_STUDIO_STAGE_IDS.indexOf("measurement") <
  DESIGN_STUDIO_STAGE_IDS.indexOf("try_on");

/** Builds identity only from stable visual semantics, never labels, prices, URLs, or raw text. */
export const createAiTryOnVisualInputFingerprint = (
  input: AiTryOnVisualInput,
): string => {
  const hasPresetSelection =
    input.garmentTypeSelection.selectedPresetIds !== undefined;
  const construction = hasPresetSelection
    ? getStep1BaseGarmentSpecs(input.garmentTypeSelection)
        .map((spec) => {
          const resolution = getBaseConstructionForGarmentKey(
            input.garmentTypeSelection,
            spec.key,
          );
          return {
            garmentKey: spec.key,
            garmentType: spec.stepOneGarmentType,
            status: resolution?.status || "missing",
            components:
              resolution?.status === "resolved"
                ? resolution.components
                    .map((component) => ({
                      selectionGroup: component.selectionGroup,
                      optionId: component.optionId,
                    }))
                    .sort((left, right) =>
                      `${left.selectionGroup}:${left.optionId}`.localeCompare(
                        `${right.selectionGroup}:${right.optionId}`,
                      ),
                    )
                : [],
          };
        })
        .sort((left, right) => left.garmentKey.localeCompare(right.garmentKey))
    : input.garmentTypeSelection.garmentTypes
        .map((garmentType) => {
          const resolution =
            input.garmentTypeSelection.constructionByGarment[garmentType];
          return {
            garmentType,
            status: resolution?.status || "missing",
            components:
              resolution?.status === "resolved"
                ? resolution.components
                    .map((component) => ({
                      selectionGroup: component.selectionGroup,
                      optionId: component.optionId,
                    }))
                    .sort((left, right) =>
                      `${left.selectionGroup}:${left.optionId}`.localeCompare(
                        `${right.selectionGroup}:${right.optionId}`,
                      ),
                    )
                : [],
          };
        })
        .sort((left, right) => left.garmentType.localeCompare(right.garmentType));
  const allocations = input.fabricAllocations
    .map((allocation) => ({
      fabricCode: allocation.fabricCode,
      garments: allocation.garmentAssignments
        .map((assignment) => ({
          garmentKey: assignment.garmentKey,
          garmentType: assignment.garmentType,
          lowerGarmentType: assignment.lowerGarmentType || null,
        }))
        .sort((left, right) => left.garmentKey.localeCompare(right.garmentKey)),
    }))
    .sort((left, right) =>
      stableSerialize(left).localeCompare(stableSerialize(right)),
    );
  const detailSelections = Object.entries(
    input.garmentScopedCustomDetails?.selectionsByGarmentKey || {},
  )
    .map(([garmentKey, selections]) => ({
      garmentKey,
      selections: Object.entries(selections || {})
        .map(([selectionGroup, selection]) => ({
          selectionGroup,
          optionIds: (Array.isArray(selection) ? selection : [selection])
            .filter((optionId): optionId is string => typeof optionId === "string")
            .sort(),
        }))
        .sort((left, right) =>
          left.selectionGroup.localeCompare(right.selectionGroup),
        ),
    }))
    .sort((left, right) => left.garmentKey.localeCompare(right.garmentKey));
  const privatePhoto = input.customerPhotoAssetIdentity;
  const garmentDesigns = input.garmentDesigns?.length
    ? [...input.garmentDesigns]
        .map((design) => ({
          garmentKey: design.garmentKey,
          sourceKind: design.sourceKind,
          sourceKey: design.sourceKey,
          catalogStyleId:
            design.sourceKind === "catalog" ? design.catalogStyleId || null : null,
          uploadedSourceRef:
            design.sourceKind === "uploaded"
              ? design.uploadedSourceRef || null
              : null,
        }))
        .sort(
          (left, right) =>
            left.garmentKey.localeCompare(right.garmentKey) ||
            left.sourceKey.localeCompare(right.sourceKey),
        )
    : null;
  const occurrenceIdentities = input.physicalOccurrences
    ? input.physicalOccurrences
        .map((occurrence) => ({
          garmentKey: occurrence.garmentKey,
          generation: occurrence.occurrenceGeneration ?? null,
        }))
        .sort((left, right) => left.garmentKey.localeCompare(right.garmentKey))
    : Object.entries(
        input.garmentTypeSelection.physicalOccurrenceIdentityState
          ?.activeGenerationByGarmentKey || {},
      )
        .map(([garmentKey, generation]) => ({ garmentKey, generation }))
        .sort((left, right) => left.garmentKey.localeCompare(right.garmentKey));

  const measurementFitHints = fitHintsFingerprintIdentity(
    input.measurementFitHints,
  );

  return hashVisualIdentity({
    demographic: input.garmentTypeSelection.demographic,
    garmentTypes: [...input.garmentTypeSelection.garmentTypes].sort(),
    ...(hasPresetSelection
      ? {
          selectedPresetIds: [
            ...(input.garmentTypeSelection.selectedPresetIds ?? []),
          ].sort(),
        }
      : {}),
    construction,
    allocations,
    ...(garmentDesigns
      ? { garmentDesigns }
      : { selectedStyleId: input.selectedStyleId }),
    occurrenceIdentities,
    detailSelections,
    personalizedInputRevision: input.personalizedInputRevision || null,
    ...(measurementFitHints ? { measurementFitHints } : {}),
    promptVersion: AI_TRY_ON_PROMPT_VERSION,
    ...(garmentDesigns?.some((design) => design.sourceKind === "uploaded")
      ? { uploadedDesignPromptVersion: AI_TRY_ON_UPLOADED_DESIGN_PROMPT_VERSION } : {}),
    orderDetails: orderDetailsFingerprintIdentity(input.orderDetails),
    customerPhotoAssetIdentity:
      privatePhoto &&
      isOpaqueReference(privatePhoto.assetId) &&
      isOpaqueReference(privatePhoto.ownerBindingId)
        ? {
            assetId: privatePhoto.assetId,
            ownerBindingId: privatePhoto.ownerBindingId,
          }
        : null,
  });
};

/**
 * Fingerprint for Step 7 from each garment's occurrence assignment.
 * A null result means a garment design is missing or an earlier stage is not ready.
 * The legacy scalar design source is intentionally not an input.
 */
export const createAiTryOnFingerprintFromOccurrenceAssignments = ({
  customDetailsReady,
  designSourceReady,
  occurrences,
  visualInput,
}: {
  customDetailsReady: boolean;
  designSourceReady: boolean;
  occurrences: readonly AiTryOnOccurrenceDesignSource[];
  visualInput: Omit<AiTryOnVisualInput, "selectedStyleId" | "garmentDesigns">;
}): string | null => {
  const garmentDesigns = resolveAiTryOnGarmentDesigns(occurrences);
  if (!customDetailsReady || !designSourceReady || !garmentDesigns) return null;
  return createAiTryOnVisualInputFingerprint({
    ...visualInput,
    selectedStyleId: garmentDesigns.map((design) => design.sourceKey).join("|"),
    garmentDesigns,
  });
};

export const isFutureCustomDetailsContentReady = (
  completion: GarmentScopedCustomDetailsCompletionResult | null | undefined,
): boolean =>
  completion?.status === "complete" || completion?.status === "pricing_pending";

export interface AiTryOnReconciliationPolicy {
  /** "unknown" while `POST /api/ai-try-on?action=session` has not answered. */
  gatewayAvailable: boolean | "unknown";
  skipAllowed: boolean;
}

/**
 * A null fingerprint is not one situation.
 * Pending means the uploaded owner or private photo is still loading, so a
 * finished try-on must stay finished until the design fingerprint resolves.
 * A resolved null means the design is missing or was removed: the finished
 * try-on is not kept. A different resolved fingerprint still marks it stale.
 */
export const isAiTryOnInputFingerprintPending = ({
  authResolved,
  uploadOperationInFlight,
  designStyleHydrated,
  hasUploadedAssignment,
  uploadedSourceAccess,
}: {
  authResolved: boolean;
  uploadOperationInFlight: boolean;
  designStyleHydrated: boolean;
  hasUploadedAssignment: boolean;
  uploadedSourceAccess: readonly { proved: boolean; failed: boolean }[];
}): boolean => {
  if (uploadOperationInFlight) return true;
  const hasUploadedSource = uploadedSourceAccess.length > 0 || hasUploadedAssignment;
  if (!authResolved && hasUploadedSource) return true;
  const accessUnresolved = uploadedSourceAccess.some(
    (source) => !source.proved && !source.failed,
  );
  if (!accessUnresolved) return false;
  return hasUploadedAssignment || !designStyleHydrated;
};

export const reconcileAiTryOnWorkflow = ({
  state,
  currentInputFingerprint,
  policy,
  inputFingerprintPending = false,
}: {
  state: AiTryOnWorkflowStateV1 | null | undefined;
  currentInputFingerprint: string | null;
  policy: AiTryOnReconciliationPolicy;
  /** True only while uploaded owner or source access is still loading. */
  inputFingerprintPending?: boolean;
}): AiTryOnWorkflowStateV1 => {
  const normalized =
    normalizeAiTryOnWorkflowState(state) || createEmptyAiTryOnWorkflowState();

  if (normalized.status === "skipped" && policy.skipAllowed) return normalized;
  if (!currentInputFingerprint) {
    if (
      inputFingerprintPending &&
      (normalized.status === "completed" || normalized.status === "skipped")
    ) {
      return normalized;
    }
    return {
      schemaVersion: 1,
      status: "awaiting_input",
      inputFingerprint: null,
    };
  }
  if (
    normalized.status === "completed" &&
    normalized.inputFingerprint !== currentInputFingerprint
  ) {
    return { ...normalized, status: "stale" };
  }
  if (
    normalized.status === "processing" &&
    normalized.inputFingerprint !== currentInputFingerprint
  ) {
    return {
      schemaVersion: 1,
      status: "stale",
      inputFingerprint: normalized.inputFingerprint,
    };
  }
  if (
    normalized.status === "completed" ||
    normalized.status === "processing" ||
    normalized.status === "stale" ||
    (normalized.status === "failed" &&
      normalized.inputFingerprint === currentInputFingerprint)
  ) {
    return normalized;
  }
  return {
    schemaVersion: 1,
    // "unknown": the availability check has not answered yet. That is not
    // the server saying try-on is off, so never record "unavailable" then.
    status: policy.gatewayAvailable === false ? "unavailable" : "ready",
    inputFingerprint: currentInputFingerprint,
  };
};

export type AiTryOnWorkflowEvent =
  | {
      type: "start";
      /**
       * Optional. The synchronous generate API does not issue a job id.
       * Omit this for an in-flight request. A stored id is not resumed
       * after reload (see restoreAiTryOnWorkflowState).
       */
      jobReference?: AiTryOnResumableJobReference;
    }
  | { type: "complete"; resultReference: AiTryOnVerifiedPrivateResultReference }
  | { type: "fail"; code: unknown; retryable: boolean }
  | { type: "retry" }
  | { type: "skip"; whileGenerating?: boolean };

export type AiTryOnTransitionResult =
  | { ok: true; state: AiTryOnWorkflowStateV1 }
  | {
      ok: false;
      error: {
        code: "invalid_transition" | "invalid_job_reference" | "invalid_result_reference" | "skip_not_allowed";
      };
    };

export interface AiTryOnWorkflowAllowedActions {
  canRetry: boolean;
  canSkip: boolean;
}

/** Keeps customer controls aligned with the workflow transitions. */
export const getAiTryOnWorkflowAllowedActions = ({
  state,
  skipAllowed,
}: {
  state: AiTryOnWorkflowStateV1;
  skipAllowed: boolean;
}): AiTryOnWorkflowAllowedActions => {
  const current = normalizeAiTryOnWorkflowState(state);
  if (!current) return { canRetry: false, canSkip: false };

  return {
    canRetry:
      current.status === "failed" && Boolean(current.failure?.retryable),
    canSkip:
      skipAllowed &&
      !["processing", "completed", "skipped"].includes(current.status) ||
      (skipAllowed &&
        current.status === "skipped" &&
        current.skipOrigin === "continued_while_generating"),
  };
};

export const transitionAiTryOnWorkflow = ({
  state,
  event,
  skipAllowed,
}: {
  state: AiTryOnWorkflowStateV1;
  event: AiTryOnWorkflowEvent;
  skipAllowed: boolean;
}): AiTryOnTransitionResult => {
  const current = normalizeAiTryOnWorkflowState(state);
  if (!current) {
    return { ok: false, error: { code: "invalid_transition" } };
  }
  const allowedActions = getAiTryOnWorkflowAllowedActions({
    state: current,
    skipAllowed,
  });
  if (event.type === "skip") {
    if (!skipAllowed) return { ok: false, error: { code: "skip_not_allowed" } };
    if (!allowedActions.canSkip) {
      return { ok: false, error: { code: "invalid_transition" } };
    }
    return {
      ok: true,
      state: {
        schemaVersion: 1,
        status: "skipped",
        inputFingerprint: current.inputFingerprint,
        ...(event.whileGenerating ? { skipOrigin: "continued_while_generating" as const } : {}),
        ...(current.resultReference
          ? { resultReference: current.resultReference }
          : {}),
      },
    };
  }
  if (event.type === "start") {
    if (
      current.status !== "ready" &&
      !(current.status === "failed" && current.failure?.retryable)
    ) {
      return { ok: false, error: { code: "invalid_transition" } };
    }
    const jobReference = event.jobReference
      ? normalizeJobReference(event.jobReference)
      : null;
    if (event.jobReference && !jobReference) {
      return { ok: false, error: { code: "invalid_job_reference" } };
    }
    return {
      ok: true,
      state: {
        schemaVersion: 1,
        status: "processing",
        inputFingerprint: current.inputFingerprint,
        ...(jobReference ? { jobReference } : {}),
      },
    };
  }
  if (event.type === "complete") {
    if (current.status !== "processing") {
      return { ok: false, error: { code: "invalid_transition" } };
    }
    const resultReference = normalizeVerifiedAiTryOnResultReference(
      event.resultReference,
    );
    if (!resultReference) {
      return { ok: false, error: { code: "invalid_result_reference" } };
    }
    return {
      ok: true,
      state: {
        schemaVersion: 1,
        status: "completed",
        inputFingerprint: current.inputFingerprint,
        resultReference,
      },
    };
  }
  if (event.type === "fail") {
    if (current.status !== "processing") {
      return { ok: false, error: { code: "invalid_transition" } };
    }
    const code =
      typeof event.code === "string" &&
      FAILURE_CODES.has(event.code as AiTryOnFailureCode)
        ? (event.code as AiTryOnFailureCode)
        : "processing_failed";
    return {
      ok: true,
      state: {
        schemaVersion: 1,
        status: "failed",
        inputFingerprint: current.inputFingerprint,
        failure: { code, retryable: event.retryable },
      },
    };
  }
  if (
    event.type === "retry" &&
    allowedActions.canRetry
  ) {
    return {
      ok: true,
      state: {
        schemaVersion: 1,
        status: "ready",
        inputFingerprint: current.inputFingerprint,
      },
    };
  }
  return { ok: false, error: { code: "invalid_transition" } };
};

export type AiTryOnGatewayAvailability =
  | { status: "available" }
  | { status: "unavailable"; code: "not_configured" };

export type AiTryOnGatewayJobResult =
  | { status: "processing"; jobReference: AiTryOnResumableJobReference }
  | {
      status: "completed";
      resultReference: AiTryOnVerifiedPrivateResultReference;
      /**
       * Inline preview from the server. Kept in memory only: it is never
       * persisted to the draft (normalize refuses data: URLs) until private
       * storage lands in Step 6.
       */
      preview?: { mimeType: string; data: string };
      orderTriesRemaining?: number;
    }
  | { status: "failed"; code: AiTryOnFailureCode; retryable: boolean }
  | { status: "unavailable"; code: "not_configured" };

export interface AiTryOnGateway {
  getAvailability(): Promise<AiTryOnGatewayAvailability>;
  /** `request` carries the photos and fit hints for a real generation. */
  start(
    inputFingerprint: string,
    request?: AiTryOnGenerationRequest,
  ): Promise<AiTryOnGatewayJobResult>;
  resume(jobReference: AiTryOnResumableJobReference): Promise<AiTryOnGatewayJobResult>;
  cancel?(jobReference: AiTryOnResumableJobReference): Promise<void>;
}

export const createUnavailableAiTryOnGateway = (): AiTryOnGateway => ({
  getAvailability: async () => ({ status: "unavailable", code: "not_configured" }),
  start: async () => ({ status: "unavailable", code: "not_configured" }),
  resume: async () => ({ status: "unavailable", code: "not_configured" }),
});

/**
 * Records one wearer's finished preview on the order-level Try-on workflow.
 * That order-level status unlocks Summary. It does not mean every wearer
 * has a preview: other wearers may still generate within the shared try
 * limit. The workflow stores only the server result reference (never the
 * image, and never a client-invented job id). A stale, failed, unavailable
 * or skipped order workflow restarts at the current fingerprint, so a fresh
 * preview always completes it. Returns the unchanged state when the
 * reference is not valid or the design is not ready.
 */
export const recordAiTryOnPreviewCompletion = ({
  state,
  currentInputFingerprint,
  resultReference,
}: {
  state: AiTryOnWorkflowStateV1;
  currentInputFingerprint: string | null;
  resultReference: AiTryOnVerifiedPrivateResultReference;
}): AiTryOnWorkflowStateV1 => {
  if (!currentInputFingerprint) return state;
  const ready: AiTryOnWorkflowStateV1 = {
    schemaVersion: 1,
    status: "ready",
    inputFingerprint: currentInputFingerprint,
  };
  const started = transitionAiTryOnWorkflow({
    state: ready,
    event: { type: "start" },
    skipAllowed: true,
  });
  if (!started.ok) return state;
  const completed = transitionAiTryOnWorkflow({
    state: started.state,
    event: { type: "complete", resultReference },
    skipAllowed: true,
  });
  return completed.ok ? completed.state : state;
};

/** Bounded opaque key accepted by the existing private preview endpoints. */
export const aiTryOnGarmentPreviewKey = (wearerId: string, garmentKey: string): string =>
  `garment-${hashVisualIdentity([wearerId, garmentKey])}`;

export const aiTryOnOutfitPreviewKey = (wearerId: string): string => aiTryOnGarmentPreviewKey(wearerId, "__combined_outfit__");

/** Who the combined outfit was pictured on. No photo bytes, names, or tokens. */
export type AiTryOnOutfitVisualSource =
  | { readonly kind: "studio_model"; readonly modelId: string }
  | { readonly kind: "customer_photo" };

/** Allowlisted studio models, or a customer photo. Unknown ids become "no source". */
export const aiTryOnOutfitVisualSource = (
  source: AiTryOnOutfitVisualSource | null | undefined,
): AiTryOnOutfitVisualSource | null => {
  if (!source) return null;
  if (source.kind === "customer_photo") return { kind: "customer_photo" };
  const model = findAiTryOnDefaultModel(source.modelId);
  return model ? { kind: "studio_model", modelId: model.id } : null;
};

/** Every source Summary can treat as the current outfit. The panel picks one. */
export const aiTryOnOutfitVisualSources = (): readonly AiTryOnOutfitVisualSource[] => [
  { kind: "customer_photo" },
  ...AI_TRY_ON_DEFAULT_MODELS.map(
    (model): AiTryOnOutfitVisualSource => ({ kind: "studio_model", modelId: model.id }),
  ),
];

/**
 * Outfit slot (deep check M1): the chosen top and bottom, each by its own
 * garment fingerprint, plus the studio model or customer photo. Changing
 * another garment, the pair, or the model makes an older outfit result out
 * of date. `source` is allowlisted; it never contains a photo or a secret.
 */
/**
 * Who a single-garment preview was pictured on. No photo bytes, names, or
 * measurements. `style_photo` is the catalogue style photograph.
 */
export type AiTryOnWearerSource =
  | { readonly kind: "customer_photo" }
  | { readonly kind: "studio_model"; readonly modelId: string }
  | { readonly kind: "style_photo" };

export const aiTryOnWearerSource = (
  source: AiTryOnWearerSource | null | undefined,
): AiTryOnWearerSource | null => {
  if (!source) return null;
  if (source.kind === "customer_photo") return { kind: "customer_photo" };
  if (source.kind === "style_photo") return { kind: "style_photo" };
  if (source.kind === "studio_model") {
    const model = findAiTryOnDefaultModel(source.modelId);
    return model ? { kind: "studio_model", modelId: model.id } : null;
  }
  return null;
};

/** Every wearer source a stored preview of this design may have used. */
export const aiTryOnWearerSources = (): readonly AiTryOnWearerSource[] => [
  { kind: "customer_photo" },
  { kind: "style_photo" },
  ...AI_TRY_ON_DEFAULT_MODELS.map(
    (model): AiTryOnWearerSource => ({ kind: "studio_model", modelId: model.id }),
  ),
];

/**
 * Preview fingerprint for one design plus the wearer source. Switching
 * wearer (photo, studio model, or style photo) changes it. The design
 * fingerprint itself is unchanged, so older callers stay stable.
 */
export const aiTryOnWearerPreviewFingerprint = (
  designFingerprint: string | null | undefined,
  source: AiTryOnWearerSource | null | undefined,
  topTuckPreference: AiTryOnTopTuckPreference = "auto",
): string | null => {
  const wearerSource = aiTryOnWearerSource(source);
  if (!designFingerprint || !wearerSource) return null;
  const tuck = wearerSource.kind !== "style_photo" && topTuckPreference !== "auto" ? topTuckPreference : null;
  return hashVisualIdentity({
    designFingerprint,
    wearerSource,
    ...(wearerSource.kind === "style_photo"
      ? { stylePhotoPromptVersion: AI_TRY_ON_STYLE_PHOTO_PROMPT_VERSION }
      : {}),
    ...(tuck ? { topTuckPreference: tuck } : {}),
  });
};

/**
 * A stored preview still belongs to this design. Wearer-source fingerprints
 * and the older design-only fingerprint both count, so Summary can keep a
 * paid preview when the try-on step's selected wearer changes.
 */
export const aiTryOnPreviewFingerprintMatchesDesign = (
  designFingerprint: string | null | undefined,
  fingerprint: string | null | undefined,
): boolean => {
  if (!designFingerprint || !fingerprint) return false;
  if (fingerprint === designFingerprint) return true;
  return aiTryOnWearerSources().some((source) =>
    AI_TRY_ON_TOP_TUCK_PREFERENCES.some(
      (tuck) => aiTryOnWearerPreviewFingerprint(designFingerprint, source, tuck) === fingerprint,
    ),
  );
};

/**
 * The preview was made for this wearer source. A design-only fingerprint
 * from before wearer source was recorded still matches a customer photo
 * with no model id, or the studio model id stored on that preview.
 */
export const aiTryOnPreviewMatchesWearerSource = ({
  designFingerprint,
  fingerprint,
  source,
  storedModelId = null,
  topTuckPreference = "auto",
}: {
  designFingerprint: string | null | undefined;
  fingerprint: string | null | undefined;
  source: AiTryOnWearerSource | null | undefined;
  storedModelId?: string | null;
  topTuckPreference?: AiTryOnTopTuckPreference;
}): boolean => {
  const wearerSource = aiTryOnWearerSource(source);
  const expected = aiTryOnWearerPreviewFingerprint(designFingerprint, wearerSource, topTuckPreference);
  if (!fingerprint || !expected || !wearerSource) return false;
  if (fingerprint === expected) return true;
  if (topTuckPreference !== "auto") return false;
  if (fingerprint !== designFingerprint) return false;
  if (wearerSource.kind === "style_photo") return false;
  if (wearerSource.kind === "studio_model") return storedModelId === wearerSource.modelId;
  return storedModelId == null || storedModelId === "";
};

export const resolveAiTryOnTopTuckFromFingerprint = ({
  designFingerprint,
  source,
  fingerprint,
}: {
  designFingerprint: string | null | undefined;
  source: AiTryOnWearerSource | null | undefined;
  fingerprint: string | null | undefined;
}): AiTryOnTopTuckPreference | null => {
  const wearerSource = aiTryOnWearerSource(source);
  if (!designFingerprint || !wearerSource || !fingerprint) return null;
  for (const tuck of AI_TRY_ON_TOP_TUCK_PREFERENCES) {
    if (aiTryOnWearerPreviewFingerprint(designFingerprint, wearerSource, tuck) === fingerprint) {
      return tuck;
    }
  }
  return null;
};

export const aiTryOnOutfitFingerprint = (
  top: { garmentKey: string; inputFingerprint?: string | null },
  bottom: { garmentKey: string; inputFingerprint?: string | null },
  source: AiTryOnOutfitVisualSource | null = null,
  topTuckPreference: AiTryOnTopTuckPreference = "auto",
): string | null =>
  top.inputFingerprint && bottom.inputFingerprint
    ? hashVisualIdentity({
        top: [top.garmentKey, top.inputFingerprint],
        bottom: [bottom.garmentKey, bottom.inputFingerprint],
        outfitPromptVersion: AI_TRY_ON_OUTFIT_PROMPT_VERSION,
        visualSource: aiTryOnOutfitVisualSource(source),
        ...(topTuckPreference !== "auto" ? { topTuckPreference } : {}),
      })
    : null;
