import type {
  AiTryOnWorkflowStateV1,
  Batch,
  CatalogDesignSource,
  DesignSource,
  DesignStudioStageId,
  FabricGarmentAssignment,
  FutureMeasurementStateV1,
  FutureShippingStateV1,
  WearerOrderStateV2,
} from "../types.js";
import {
  COMMUNITY_BATCH_CLOSED_MESSAGE,
  isCommunityBatchClosedForOrders,
} from "./communityBatchOrderClosure.js";
import {
  DESIGN_STUDIO_TEN_STAGE_SCHEMA_VERSION,
  isSupportedDesignStudioJourneySchemaVersion,
} from "./designSourceJourney.js";
import {
  reconcileFutureShippingState,
  type FutureShippingStageResolution,
} from "./designStudioFutureShipping.js";
import {
  projectFutureDesignStudioSummary,
  type FutureDesignStudioSummaryBlocker,
  type FutureDesignStudioSummaryInput,
} from "./designStudioFutureSummary.js";
import {
  buildAuthoritativePhysicalOccurrences,
  validateFinalPhysicalOccurrenceAssignmentParity,
  validateRawFabricAssignments,
} from "./designSourceState.js";
import {
  getBaseConstructionForGarmentKey,
  getStep1BaseGarmentSpecs,
} from "./garmentLengthVariant.js";
import { projectActiveFutureMeasurementState } from "./measurementBlueprint.js";
import { canonicalWearerDisplayName, isWearerOrderStateV2 } from "./wearerOrder.js";
import { formatCustomerVisibleKaftanText } from "./optionalShortsPresentation.js";
import {
  getCanonicalOrderIdentity,
  type CanonicalOrderIdentity,
} from "./orderContextIdentity.js";
import { individualLagosToEindhovenChargeCents } from "./individualInboundShippingDisplay.js";
import {
  isStep8CustomerSelectableCountry,
  isStep8DestinationZone,
  isSupportedStep8RateVersion,
} from "../config/Step8AdditionalDeliveryConfig.js";
import {
  isStep8FakeCountryCode,
  isValidIsoCountryCode,
  normalizeStep8CountryCode,
  resolveStep8WeightTier,
} from "./step8AdditionalDelivery.js";
import type { PhysicalGarmentOccurrence } from "./designSourceState.js";
import {
  validateGarmentScopedDesignStyleAssignmentLedger,
  type GarmentScopedDesignStyleAssignmentLedgerV2,
  type GarmentScopedDesignStyleValidationAuthority,
} from "./garmentScopedDesignStyleAssignment.js";
import {
  getDesignStyleAuthorityMetadata,
  isAuthoritativeDesignStyleProjection,
} from "./designStyleAuthority.js";
import { createPhysicalGarmentOccurrenceIdentityToken } from "./physicalGarmentOccurrenceIdentity.js";

export const FUTURE_ORDER_CANDIDATE_SCHEMA_VERSION = 1 as const;

export type FutureOrderCandidateStatus = "reviewable" | "blocked" | "invalid";
export type FutureOrderCandidatePaymentStatus =
  "payment_provider_unavailable";

export interface FutureOrderCandidateBlocker {
  readonly code: string;
  readonly stage: DesignStudioStageId;
  readonly message: string;
  readonly garmentKey?: string;
  readonly allocationId?: string;
  readonly diagnostic?: Readonly<{
    sourceCode?: string;
    sourceStatus?: string;
  }>;
}

export interface FutureOrderCandidateConstructionComponentV1 {
  readonly componentKey: string;
  readonly selectionGroup: string;
  readonly optionId: string;
  readonly label: string;
  readonly priceCents: number;
}

export interface FutureOrderCandidateGarmentV1 {
  readonly garmentKey: string;
  readonly garmentType: string;
  readonly label: string;
  readonly role: "main" | "additional";
  readonly demographic: string | null;
  readonly fabricUnits: number;
  readonly physicalComponents: readonly Readonly<{
    garmentKey: string;
    garmentType: string;
    label: string;
  }>[];
  readonly construction: readonly FutureOrderCandidateConstructionComponentV1[];
  readonly constructionTotalCents: number | null;
}

export interface FutureOrderCandidateFabricAllocationV1 {
  readonly allocationId: string;
  readonly fabricId: string | null;
  readonly fabricCode: string;
  readonly fabricName: string;
  readonly availability: "available" | "unavailable" | "missing";
  readonly capacityUnits: number;
  readonly materialPriceCents: number | null;
  readonly pricingTreatment: "included_in_garment_construction";
  readonly garmentAssignments: readonly FabricGarmentAssignment[];
}

export interface FutureOrderCandidateCustomDetailV1 {
  readonly occurrenceKey: string;
  readonly garmentKey: string;
  readonly garmentLabel: string;
  readonly selectionGroup: string;
  readonly selectionGroupTitle: string;
  readonly optionId: string;
  readonly optionLabel: string;
  readonly priceStatus: "exact" | "evaluation_required" | "invalid";
  readonly priceCents: number | null;
  readonly personalizedText: string | null;
  /** Placement label for a Name Monogram line, when one is stored. */
  readonly monogramPlacementLabel?: string | null;
  readonly snapshot: Readonly<{
    label: string;
    description: string;
    garmentGroup: string;
    informational: boolean;
    requiresEvaluation: boolean;
  }> | null;
}

export type FutureOrderCandidatePricingComponentStatus =
  | "included_in_garment_construction"
  | "separately_charged"
  | "pricing_pending"
  | "not_applicable";

export interface FutureOrderCandidatePricingComponentV2 {
  readonly status: FutureOrderCandidatePricingComponentStatus;
  readonly amountCents: number | null;
}

export interface FutureOrderCandidatePricingV1 {
  readonly schemaVersion: 2;
  readonly model: "all_inclusive_garment_construction";
  readonly status: "exact" | "pending" | "invalid";
  readonly garmentConstructionSubtotalCents: number | null;
  readonly customDetailsCents: number | null;
  readonly selectedDesignTotalCents: number | null;
  readonly postEindhovenAdjustmentCents: number | null;
  readonly exactTotalCents: number | null;
  readonly components: Readonly<{
    fabric: FutureOrderCandidatePricingComponentV2;
    sewing: FutureOrderCandidatePricingComponentV2;
    tax: FutureOrderCandidatePricingComponentV2;
    lagosToEindhovenShipping: FutureOrderCandidatePricingComponentV2;
    customDetails: FutureOrderCandidatePricingComponentV2;
    postEindhovenDelivery: FutureOrderCandidatePricingComponentV2;
  }>;
}

export interface FutureOrderCandidateV1 {
  readonly schemaVersion: 1;
  readonly journey: Readonly<{
    mode: "future_nine_stage" | "future_ten_stage";
    schemaVersion: number;
  }>;
  readonly authorityVersions: Readonly<{
    customDetailsSchemaVersion: number;
    measurementSchemaVersion: number;
    measurementBlueprintVersion: string;
    measurementFormulaVersion: string | null;
    shippingSchemaVersion: number;
    shippingTariffVersion: string | null;
    shippingRuleFingerprint: string | null;
    shippingInputFingerprint: string | null;
  }>;
  readonly source: Readonly<{
    kind: "catalog";
    sourceKey: string;
    styleId: string;
  }>;
  readonly design: Readonly<{
    styleId: string;
    name: string;
    image: string | null;
    demographic: string;
    compositionLabel: string;
    resolutionStatus: "selected";
    compatibilityStatus: string;
    compatibilityCode: string;
    compatibilityMessage: string;
  }> | null;
  readonly garments: readonly FutureOrderCandidateGarmentV1[];
  readonly fabricAllocations: readonly FutureOrderCandidateFabricAllocationV1[];
  readonly customDetails: readonly FutureOrderCandidateCustomDetailV1[];
  readonly aiTryOn: Readonly<{
    status: AiTryOnWorkflowStateV1["status"];
    reviewStatus: string;
    verifiedPrivateResultReference: Readonly<{
      kind: "verified_private_try_on_result";
      assetId: string;
      ownerBindingId: string;
    }> | null;
  }>;
  /**
   * The only measurement document on the order.
   * A new build that has wearer runtimes stores WearerOrderStateV2,
   * including a one-wearer order. Schema 1 remains only for historical
   * orders and for builders that have no wearer runtime.
   */
  readonly measurements: FutureMeasurementStateV1 | WearerOrderStateV2;
  readonly shipping: Readonly<{
    state: FutureShippingStateV1;
    status: FutureShippingStageResolution["status"];
    customerInformationComplete: boolean;
    formInputsComplete: boolean;
    formComplete: boolean;
    quoteReady: boolean;
    quoteRequired: boolean;
    destinationLabel: string | null;
    parcelWeightKg: number | null;
    weightTier: FutureShippingStageResolution["weightTier"];
    additionalDeliveryFeeCents: number | null;
    rateVersion: string;
  }>;
  readonly pricing: FutureOrderCandidatePricingV1;
  readonly contentStatus: FutureOrderCandidateStatus;
  readonly paymentStatus: FutureOrderCandidatePaymentStatus;
  readonly blockers: readonly FutureOrderCandidateBlocker[];
}

export interface FutureOrderCandidateOccurrenceStyleSnapshotV2 {
  readonly occurrence: Readonly<{
    garmentKey: string;
    occurrenceToken: string;
    label: string;
    garmentType: string;
  }>;
  readonly assignmentRevision: number;
  readonly sourceKind: "catalogue" | "uploaded";
  readonly sourceKey: string;
  readonly catalogue: Readonly<{
    styleId: string;
    name: string;
    image: string | null;
    publicRevision: number;
    eligibilityRevision: number;
    eligibilityFingerprint: string;
    adaptabilityConfirmationFingerprint: string | null;
  }> | null;
  readonly uploaded: Readonly<{
    uploadedSourceRef: string;
    displayLabel: string;
    previewReference: string | null;
  }> | null;
}

type FutureOrderCandidateNonStyleEnvelope = Omit<
  FutureOrderCandidateV1,
  "schemaVersion" | "source" | "design"
>;

/** Complete immutable V2 envelope for review, unpaid cart parking, and V2 checkout. */
export type FutureOrderCandidateV2 = Readonly<
  FutureOrderCandidateNonStyleEnvelope & {
    readonly schemaVersion: 2;
    /** New candidates retain stable routing identity; older V2 records omit it. */
    readonly orderIdentity?: CanonicalOrderIdentity;
    readonly occurrenceStyleSnapshots: readonly FutureOrderCandidateOccurrenceStyleSnapshotV2[];
  }
>;

export interface FutureOrderCandidateUploadedStyleAuthorityV2 {
  readonly uploadedSourceRef: string;
  readonly confirmed: boolean;
  readonly displayLabel?: string;
  /** Already-safe persistent display evidence only; never a Storage path or object URL. */
  readonly previewReference?: string | null;
}

export interface FutureOrderCandidateOccurrenceStylesBuildInput {
  readonly occurrences: readonly PhysicalGarmentOccurrence[];
  readonly ledger: GarmentScopedDesignStyleAssignmentLedgerV2;
  readonly validationAuthority: GarmentScopedDesignStyleValidationAuthority;
  readonly styles: readonly import("../types.js").StyleCategory[];
  readonly uploadedAuthorityBySourceRef: Readonly<Record<string, FutureOrderCandidateUploadedStyleAuthorityV2 | undefined>>;
}

export interface FutureOrderCandidateV2BuildInput
  extends Omit<FutureOrderCandidateOccurrenceStylesBuildInput, "occurrences"> {
  /** Existing authoritative Candidate input; scalar style output is not consumed by V2. */
  readonly coreInput: FutureOrderCandidateBuildInput;
  readonly orderIdentity: CanonicalOrderIdentity | null;
  /** Live batch records are consulted only for retained Community eligibility. */
  readonly liveBatches: readonly Batch[];
}

/**
 * New Community candidates retain their exact batch ID. Review, preparation,
 * and the payment boundary use this same helper so an eligible homepage batch
 * can never replace a closed retained batch.
 */
export const getRetainedCommunityBatchEligibilityBlocker = (
  orderIdentity: CanonicalOrderIdentity,
  liveBatches: readonly Batch[],
): FutureOrderCandidateBlocker | null => {
  if (orderIdentity.orderType !== "Community") return null;
  const retainedBatch = liveBatches.find(
    (batch) => batch.id === orderIdentity.batchId,
  );
  if (!retainedBatch) {
    return {
      code: "RETAINED_COMMUNITY_BATCH_MISSING",
      stage: "payment",
      message: "This batch is no longer available for orders.",
    };
  }
  if (isCommunityBatchClosedForOrders(retainedBatch)) {
    return {
      code: "RETAINED_COMMUNITY_BATCH_INELIGIBLE",
      stage: "payment",
      message: COMMUNITY_BATCH_CLOSED_MESSAGE,
    };
  }
  return null;
};

type FutureOrderCandidateOccurrenceStylesBuildResult =
  | { readonly status: "valid"; readonly snapshots: readonly FutureOrderCandidateOccurrenceStyleSnapshotV2[]; readonly blockers: readonly [] }
  | { readonly status: "blocked"; readonly snapshots: null; readonly blockers: readonly FutureOrderCandidateBlocker[] };

export type FutureOrderCandidateV2BuildResult =
  | { readonly status: "valid"; readonly candidate: FutureOrderCandidateV2; readonly blockers: readonly [] }
  | { readonly status: "blocked"; readonly candidate: null; readonly blockers: readonly FutureOrderCandidateBlocker[] };

export interface FutureOrderCandidateBuildInput
  extends FutureDesignStudioSummaryInput {
  readonly source: DesignSource | null;
  readonly shippingResolution: FutureShippingStageResolution;
}

export type FutureOrderCandidateBuildResult =
  | {
      readonly status: FutureOrderCandidateStatus;
      readonly paymentStatus: FutureOrderCandidatePaymentStatus;
      readonly candidate: FutureOrderCandidateV1;
      readonly blockers: readonly FutureOrderCandidateBlocker[];
    }
  | {
      readonly status: "invalid";
      readonly paymentStatus: FutureOrderCandidatePaymentStatus;
      readonly candidate: null;
      readonly blockers: readonly FutureOrderCandidateBlocker[];
    };

export type FutureOrderCandidateNormalizationResult =
  | {
      readonly status: "valid";
      readonly candidate: FutureOrderCandidateV1;
      readonly blockers: readonly [];
    }
  | {
      readonly status: "invalid";
      readonly candidate: null;
      readonly blockers: readonly FutureOrderCandidateBlocker[];
    };

const STAGE_ORDER: readonly DesignStudioStageId[] = [
  "garment_type",
  "fabric",
  "design_style",
  "custom_details",
  "personalized_additions",
  "measurement",
  "try_on",
  "summary",
  "shipping",
  "payment",
];

const SUMMARY_STAGE: Record<
  FutureDesignStudioSummaryBlocker["section"],
  DesignStudioStageId
> = {
  garments: "garment_type",
  fabrics: "fabric",
  design_style: "design_style",
  custom_details: "custom_details",
  ai_try_on: "try_on",
  measurements: "measurement",
  pricing: "summary",
};

const PAYMENT_BLOCKER: FutureOrderCandidateBlocker = Object.freeze({
  code: "PAYMENT_PROVIDER_UNAVAILABLE",
  stage: "payment",
  message: "Online payment is not available yet.",
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));

const isStableIdentifier = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.trim() === value;

const isMoneyCents = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) >= 0;

const moneyToCents = (value: unknown): number | null => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return null;
  }
  const cents = Math.round(value * 100);
  return Number.isSafeInteger(cents) ? cents : null;
};

const cloneJsonValue = <T>(value: T): T =>
  JSON.parse(JSON.stringify(value)) as T;

const deepFreeze = <T>(value: T): T => {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) {
    return value;
  }
  Object.values(value as Record<string, unknown>).forEach((nested) =>
    deepFreeze(nested),
  );
  return Object.freeze(value);
};

const candidateV2Blocker = (
  code: string,
  message: string,
  garmentKey?: string,
): FutureOrderCandidateBlocker => ({
  code,
  stage: "design_style",
  message,
  ...(garmentKey ? { garmentKey } : {}),
});

const isSafeCandidatePreviewReference = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= 256 &&
  !/[\\/]/.test(value);

/**
 * Builds the Task 5F occurrence-style submission snapshot only. It is pure,
 * deep-frozen, and deliberately separate from the V1/cart conversion path.
 */
export const buildFutureOrderCandidateOccurrenceStyleSnapshotsV2 = (
  input: FutureOrderCandidateOccurrenceStylesBuildInput,
): FutureOrderCandidateOccurrenceStylesBuildResult => {
  const validation = validateGarmentScopedDesignStyleAssignmentLedger({
    ledger: input.ledger,
    activeOccurrences: input.occurrences,
    authority: input.validationAuthority,
  });
  const blockers: FutureOrderCandidateBlocker[] = [];
  if (validation.orphanedAssignmentGarmentKeys.length > 0) {
    validation.orphanedAssignmentGarmentKeys.forEach((garmentKey) =>
      blockers.push(candidateV2Blocker(
        "DESIGN_STYLE_ORPHAN_ASSIGNMENT",
        "Reconcile removed garment Design Style assignments before continuing.",
        garmentKey,
      )),
    );
  }
  const stylesById = new Map(
    input.styles
      .filter(isAuthoritativeDesignStyleProjection)
      .map((style) => [style.id, style] as const),
  );
  const counts = new Map<string, number>();
  const snapshots: FutureOrderCandidateOccurrenceStyleSnapshotV2[] = [];
  input.occurrences.forEach((occurrence) => {
    const count = (counts.get(occurrence.garmentType) || 0) + 1;
    counts.set(occurrence.garmentType, count);
    const token = Number.isSafeInteger(occurrence.occurrenceGeneration) &&
      occurrence.occurrenceGeneration! > 0
      ? createPhysicalGarmentOccurrenceIdentityToken({
          garmentKey: occurrence.garmentKey,
          generation: occurrence.occurrenceGeneration!,
        })
      : null;
    const baseLabel =
      occurrence.garmentType === "kaftan"
        ? "Long Shirt"
        : `${occurrence.garmentType[0].toUpperCase()}${occurrence.garmentType.slice(1)}`;
    const label = `${baseLabel}${count > 1 ? ` ${count}` : ""}`;
    const resolved = validation.occurrencesByGarmentKey[occurrence.garmentKey];
    if (!token || !resolved) {
      blockers.push(candidateV2Blocker("DESIGN_STYLE_OCCURRENCE_MISSING", "This garment's Design Style needs review.", occurrence.garmentKey));
      return;
    }
    if (resolved.occurrenceToken !== token) {
      blockers.push(candidateV2Blocker("DESIGN_STYLE_OCCURRENCE_STALE", "This garment occurrence changed. Review its Design Style.", occurrence.garmentKey));
      return;
    }
    if (!resolved.assignment || resolved.status !== "valid") {
      const code = resolved.status === "needs_review"
        ? "DESIGN_STYLE_NEEDS_REVIEW"
        : resolved.status === "awaiting_validation"
          ? "DESIGN_STYLE_UPLOAD_UNCONFIRMED"
          : "DESIGN_STYLE_ASSIGNMENT_INVALID";
      blockers.push(candidateV2Blocker(code, "This garment's Design Style is not ready for submission.", occurrence.garmentKey));
      return;
    }
    const assignment = resolved.assignment;
    if (assignment.sourceKind === "catalog") {
      const style = stylesById.get(assignment.catalogStyleId);
      const metadata = style ? getDesignStyleAuthorityMetadata(style) : null;
      if (!style || !metadata || metadata.lifecycle !== "published" ||
        metadata.eligibilityFingerprint !== assignment.eligibilityFingerprint) {
        blockers.push(candidateV2Blocker("DESIGN_STYLE_SOURCE_UNAVAILABLE", "The selected catalogue Design Style is no longer available.", occurrence.garmentKey));
        return;
      }
      snapshots.push({
        occurrence: { garmentKey: occurrence.garmentKey, occurrenceToken: token, label, garmentType: occurrence.garmentType },
        assignmentRevision: assignment.assignmentRevision,
        sourceKind: "catalogue",
        sourceKey: assignment.sourceKey,
        catalogue: {
          styleId: style.id,
          name: formatCustomerVisibleKaftanText(style.name),
          image: style.image?.trim() || null,
          publicRevision: metadata.publicRevision,
          eligibilityRevision: metadata.eligibilityRevision,
          eligibilityFingerprint: metadata.eligibilityFingerprint,
          adaptabilityConfirmationFingerprint: assignment.adaptabilityConfirmationFingerprint || null,
        },
        uploaded: null,
      });
      return;
    }
    const uploaded = input.uploadedAuthorityBySourceRef[assignment.uploadedSourceRef];
    if (!uploaded || !uploaded.confirmed || uploaded.uploadedSourceRef !== assignment.uploadedSourceRef) {
      blockers.push(candidateV2Blocker("DESIGN_STYLE_UPLOAD_UNCONFIRMED", "The uploaded Design Style needs confirmation before submission.", occurrence.garmentKey));
      return;
    }
    snapshots.push({
      occurrence: { garmentKey: occurrence.garmentKey, occurrenceToken: token, label, garmentType: occurrence.garmentType },
      assignmentRevision: assignment.assignmentRevision,
      sourceKind: "uploaded",
      sourceKey: assignment.sourceKey,
      catalogue: null,
      uploaded: {
        uploadedSourceRef: assignment.uploadedSourceRef,
        displayLabel: uploaded.displayLabel?.trim() || "Uploaded design",
        previewReference: isSafeCandidatePreviewReference(uploaded.previewReference)
          ? uploaded.previewReference : null,
      },
    });
  });
  if (blockers.length > 0 || snapshots.length !== input.occurrences.length) {
    return deepFreeze({ status: "blocked", snapshots: null, blockers: sortBlockers(blockers.length ? blockers : [candidateV2Blocker("DESIGN_STYLE_SNAPSHOT_UNREPRESENTABLE", "Design Style snapshots could not be represented safely.")]) });
  }
  return deepFreeze({
    status: "valid",
    snapshots,
    blockers: [],
  });
};

/**
 * Task 5D activates occurrence-scoped Design Style authority before the order
 * schema can represent it losslessly. Keep Candidate/payment closed until
 * Task 5F replaces this temporary boundary with a versioned order mapping.
 */
export const blockFutureOrderCandidateUntilGarmentScopedDesignStyleMapping =
  (): FutureOrderCandidateBuildResult =>
    deepFreeze({
      status: "invalid",
      paymentStatus: "payment_provider_unavailable",
      candidate: null,
      blockers: [
        {
          code: "GARMENT_SCOPED_DESIGN_STYLE_MAPPING_PENDING",
          stage: "design_style",
          message:
            "Design Style selections need downstream review before this order can continue.",
        },
        {
          code: "PAYMENT_PROVIDER_UNAVAILABLE",
          stage: "payment",
          message: "Online payment is not available yet.",
        },
      ],
    });

const compareBlockers = (
  left: FutureOrderCandidateBlocker,
  right: FutureOrderCandidateBlocker,
): number =>
  STAGE_ORDER.indexOf(left.stage) - STAGE_ORDER.indexOf(right.stage) ||
  left.code.localeCompare(right.code) ||
  (left.garmentKey || "").localeCompare(right.garmentKey || "") ||
  (left.allocationId || "").localeCompare(right.allocationId || "");

const sortBlockers = (
  blockers: readonly FutureOrderCandidateBlocker[],
): FutureOrderCandidateBlocker[] => {
  const unique = new Map<string, FutureOrderCandidateBlocker>();
  blockers.forEach((blocker) => {
    const key = [
      blocker.stage,
      blocker.code,
      blocker.garmentKey || "",
      blocker.allocationId || "",
    ].join("\u0000");
    if (!unique.has(key)) unique.set(key, blocker);
  });
  return [...unique.values()].sort(compareBlockers);
};

const mapSummaryBlocker = (
  blocker: FutureDesignStudioSummaryBlocker,
): FutureOrderCandidateBlocker => ({
  code: blocker.code,
  stage: SUMMARY_STAGE[blocker.section],
  message: blocker.message,
  ...(blocker.garmentKey ? { garmentKey: blocker.garmentKey } : {}),
  ...(blocker.allocationId ? { allocationId: blocker.allocationId } : {}),
  diagnostic: { sourceCode: blocker.code },
});

const getShippingBlocker = (
  resolution: FutureShippingStageResolution,
): FutureOrderCandidateBlocker | null => {
  const definitions: Partial<
    Record<
      FutureShippingStageResolution["status"],
      Pick<FutureOrderCandidateBlocker, "code" | "message">
    >
  > = {
    incomplete: {
      code: "SHIPPING_INCOMPLETE",
      message: "Complete Shipping before reviewing the order.",
    },
    invalid: {
      code: "SHIPPING_INVALID",
      message: "Shipping information needs review.",
    },
    quote_pending: {
      code: "DELIVERY_QUOTE_PENDING",
      message: "Custom shipping quote required",
    },
    quote_unavailable: {
      code: "DELIVERY_QUOTE_PENDING",
      message: "The destination delivery quote is not available yet.",
    },
    quote_stale: {
      code: "STALE_SHIPPING_QUOTE",
      message: "Refresh the destination delivery quote.",
    },
    pickup_arrangement_pending: {
      code: "SHIPPING_INCOMPLETE",
      message: "Complete pickup contact details before reviewing the order.",
    },
  };
  if (resolution.quoteRequired) {
    return {
      code: "DELIVERY_QUOTE_PENDING",
      message: "Custom shipping quote required",
      stage: "shipping",
      diagnostic: { sourceStatus: resolution.status },
    };
  }
  const definition = definitions[resolution.status];
  return definition
    ? {
        ...definition,
        stage: "shipping",
        diagnostic: { sourceStatus: resolution.status },
      }
    : null;
};

const getCatalogSource = (
  source: DesignSource | null,
): CatalogDesignSource | null => source?.kind === "catalog" ? source : null;

const buildPricing = ({
  input,
  blockers,
}: {
  input: FutureOrderCandidateBuildInput;
  blockers: FutureOrderCandidateBlocker[];
}): FutureOrderCandidatePricingV1 => {
  const summary = projectFutureDesignStudioSummary(input);
  const selected = summary.pricingSummary.selectedDesignPrice;
  const constructionSubtotalCents = moneyToCents(
    summary.pricingSummary.garmentConstructionSubtotal,
  );
  const customDetailsCents =
    summary.pricingSummary.status === "exact"
      ? moneyToCents(summary.pricingSummary.customDetailsExactSubtotal)
      : null;
  const selectedTotalCents = selected
    ? moneyToCents(selected.selectedDesignPrice)
    : null;
  const postEindhovenCents = input.shippingResolution.postEindhovenAdjustmentCents;
  const exactTotalCents = input.shippingResolution.projectedTotalCents;
  const moneyValues = [
    constructionSubtotalCents,
    customDetailsCents,
    selectedTotalCents,
    postEindhovenCents,
    exactTotalCents,
  ];
  const hasMalformedSourceMoney =
    !input.basePricing ||
    moneyToCents(input.basePricing.garmentConstructionSubtotal) === null ||
    (input.materialPricing?.status === "resolved" &&
      input.materialPricing.allocationLines.some(
        (line) => moneyToCents(line.materialPrice) === null,
      )) ||
    getStep1BaseGarmentSpecs(input.garmentTypeSelection).some((spec) => {
      const construction = getBaseConstructionForGarmentKey(
        input.garmentTypeSelection,
        spec.key,
      );
      return construction?.status === "resolved" &&
        (!isMoneyCents(construction.totalPriceCents) ||
          construction.components.some(
            (component) => !isMoneyCents(component.priceCents),
          ));
    }) ||
    Boolean(
      input.customDetailsPricing?.lines.some(
        (line) =>
          (line.unitPriceCents !== undefined &&
            !isMoneyCents(line.unitPriceCents)) ||
          (line.lineTotalCents !== undefined &&
            !isMoneyCents(line.lineTotalCents)),
      ),
    );
  const hasMalformedCents = hasMalformedSourceMoney || moneyValues.some(
    (value) => value !== null && !isMoneyCents(value),
  );
  const selectedMatches =
    constructionSubtotalCents !== null &&
    customDetailsCents !== null &&
    selectedTotalCents !== null &&
    constructionSubtotalCents + customDetailsCents === selectedTotalCents;
  const finalMatches =
    selectedTotalCents !== null &&
    postEindhovenCents !== null &&
    exactTotalCents !== null &&
    selectedTotalCents + postEindhovenCents === exactTotalCents;

  if (hasMalformedCents) {
    blockers.push({
      code: "MALFORMED_MONEY",
      stage: "summary",
      message: "One price value needs review.",
    });
  }
  if (
    summary.pricingSummary.status === "exact" &&
    !selectedMatches
  ) {
    blockers.push({
      code: "NON_AUTHORITATIVE_TOTAL",
      stage: "summary",
      message: "The order total needs to be recalculated.",
    });
  }
  if (
    input.shippingResolution.status === "quote_ready" &&
    selectedTotalCents !== null &&
    !finalMatches
  ) {
    blockers.push({
      code: "NON_AUTHORITATIVE_TOTAL",
      stage: "shipping",
      message: "The delivery total needs to be recalculated.",
    });
  }

  const status = blockers.some((blocker) =>
    ["MALFORMED_MONEY", "NON_AUTHORITATIVE_TOTAL", "PRICING_INVALID"].includes(
      blocker.code,
    ),
  )
    ? "invalid"
    : summary.pricingSummary.status === "exact" &&
        input.shippingResolution.status === "quote_ready" &&
        selectedMatches && finalMatches
      ? "exact"
      : "pending";

  return {
    schemaVersion: 2,
    model: "all_inclusive_garment_construction",
    status,
    garmentConstructionSubtotalCents: constructionSubtotalCents,
    customDetailsCents,
    selectedDesignTotalCents: selectedTotalCents,
    postEindhovenAdjustmentCents:
      isMoneyCents(postEindhovenCents) ? postEindhovenCents : null,
    exactTotalCents: status === "exact" && isMoneyCents(exactTotalCents)
      ? exactTotalCents
      : null,
    components: {
      fabric: { status: "included_in_garment_construction", amountCents: null },
      sewing: { status: "included_in_garment_construction", amountCents: null },
      tax: { status: "included_in_garment_construction", amountCents: null },
      lagosToEindhovenShipping: {
        status: "included_in_garment_construction",
        amountCents: null,
      },
      customDetails: {
        status:
          summary.pricingSummary.status === "exact"
            ? "separately_charged"
            : "pricing_pending",
        amountCents: customDetailsCents,
      },
      postEindhovenDelivery: {
        status:
          input.shippingResolution.status === "quote_ready"
            ? "separately_charged"
            : input.shippingResolution.state.fulfilmentMethod === null
              ? "not_applicable"
              : "pricing_pending",
        amountCents:
          isMoneyCents(postEindhovenCents) ? postEindhovenCents : null,
      },
    },
  };
};

const INVALID_CONTENT_CODES = new Set([
  "INVALID_JOURNEY_MODE",
  "INVALID_JOURNEY_SCHEMA",
  "UNSUPPORTED_FUTURE_SOURCE",
  "SOURCE_STYLE_MISMATCH",
  "MALFORMED_MONEY",
  "NON_AUTHORITATIVE_TOTAL",
  "GARMENT_CONSTRUCTION_INVALID",
  "GARMENT_COMPONENT_INVALID",
  "GARMENT_CONSTRUCTION_PRICE_INVALID",
  "FABRIC_PRICE_INVALID",
  "DESIGN_STYLE_INVALID",
  "CUSTOM_DETAILS_INVALID",
  "MEASUREMENT_INVALID",
  "PRICING_INVALID",
  "SHIPPING_INVALID",
  "MALFORMED_SHIPPING",
  "PHYSICAL_OCCURRENCE_MISMATCH",
]);

interface FutureOrderCandidateCoreBuildResult {
  readonly core: FutureOrderCandidateNonStyleEnvelope;
  readonly contentBlockers: readonly FutureOrderCandidateBlocker[];
}

const sharedWearerMeasurementVersion = (
  wearers: WearerOrderStateV2["wearers"],
  fallback: FutureMeasurementStateV1,
): Pick<FutureMeasurementStateV1, "blueprintVersion" | "formulaVersion"> => {
  const versions = wearers.map((wearer) => wearer.measurement);
  const blueprintVersion = versions[0]?.blueprintVersion;
  const formulaVersion = versions[0]?.formulaVersion ?? null;
  const uniform =
    blueprintVersion !== undefined &&
    versions.every(
      (measurement) =>
        measurement.blueprintVersion === blueprintVersion &&
        measurement.formulaVersion === formulaVersion,
    );
  return uniform
    ? { blueprintVersion, formulaVersion }
    : {
        blueprintVersion: fallback.blueprintVersion,
        formulaVersion: fallback.formulaVersion,
      };
};

type AuthoritativeMeasurementProjectionInput = Pick<
  FutureDesignStudioSummaryInput,
  "wearerRuntimes" | "measurementState" | "measurementPlan"
>;

const projectWearerMeasurementsForCandidate = (
  input: AuthoritativeMeasurementProjectionInput,
): WearerOrderStateV2 => {
  const runtimes = input.wearerRuntimes || [];
  const assignmentByGarmentKey: Record<string, string> = {};
  runtimes.forEach((runtime) => {
    runtime.garmentKeys.forEach((garmentKey) => {
      assignmentByGarmentKey[garmentKey] = runtime.wearerId;
    });
  });
  return {
    schemaVersion: 2,
    assignmentByGarmentKey,
    wearers: runtimes.map((runtime, index) => ({
      wearerId: runtime.wearerId,
      // Paid V2 snapshot stores the canonical (trimmed) name, never a raw in-progress one.
      displayName: canonicalWearerDisplayName(runtime.displayName),
      fitContext: runtime.fitContext,
      presentationOrder: index,
      measurement: projectActiveFutureMeasurementState({
        state: runtime.measurement,
        plan: runtime.plan,
      }),
    })),
  };
};

export const projectAuthoritativeOrderMeasurements = (
  input: AuthoritativeMeasurementProjectionInput,
): FutureMeasurementStateV1 | WearerOrderStateV2 => {
  if (input.wearerRuntimes && input.wearerRuntimes.length > 0) {
    return projectWearerMeasurementsForCandidate(input);
  }
  return projectActiveFutureMeasurementState({
    state: input.measurementState,
    plan: input.measurementPlan,
  });
};

/**
 * A described personalized requirement can still need a tailor price.
 * That pending price stays on the pricing ledger. It is not a missing
 * selection, so it must not fail order review.
 */
const NON_BLOCKING_CONTENT_CODES = new Set([
  "CUSTOM_DETAIL_PRICE_EVALUATION_REQUIRED",
]);

const buildFutureOrderCandidateCore = ({
  input,
  summary,
  initialBlockers,
}: {
  input: FutureOrderCandidateBuildInput;
  summary: ReturnType<typeof projectFutureDesignStudioSummary>;
  initialBlockers: readonly FutureOrderCandidateBlocker[];
}): FutureOrderCandidateCoreBuildResult => {
  const blockers = initialBlockers.filter(
    (blocker) => !NON_BLOCKING_CONTENT_CODES.has(blocker.code),
  );
  const physicalGarmentCount = summary.garmentSummary.length;
  const shippingGarmentCount =
    input.shippingResolution.state.quoteReference?.garmentCount;
  if (
    input.shippingResolution.status === "quote_ready" &&
    shippingGarmentCount !== physicalGarmentCount
  ) {
    blockers.push({
      code: "STALE_SHIPPING_QUOTE",
      stage: "shipping",
      message: "Refresh the destination delivery quote.",
      diagnostic: {
        sourceStatus: "garment_count_mismatch",
      },
    });
  }
  const shippingBlocker = getShippingBlocker(input.shippingResolution);
  if (shippingBlocker) blockers.push(shippingBlocker);
  const pricing = buildPricing({ input, blockers });
  blockers.push(PAYMENT_BLOCKER);

  const pricingByAllocation = new Map(
    input.materialPricing?.status === "resolved"
      ? input.materialPricing.allocationLines.map((line) => [line.allocationId, line])
      : [],
  );
  const allocationById = new Map(
    input.fabricAllocationState.fabricAllocations.map((allocation) => [
      allocation.allocationId,
      allocation,
    ]),
  );
  const garments: FutureOrderCandidateGarmentV1[] = summary.garmentSummary.map(
    (garment) => ({
      garmentKey: garment.garmentKey,
      garmentType: garment.garmentType,
      label: garment.label,
      role: garment.role,
      demographic: garment.demographic,
      fabricUnits: garment.fabricUnits,
      physicalComponents: garment.physicalComponents.map((component) => ({
        garmentKey: component.garmentKey,
        garmentType: component.garmentType,
        label: component.label,
      })),
      construction: garment.construction.map((component) => ({
        componentKey: component.componentKey,
        selectionGroup: component.selectionGroup,
        optionId: component.optionId,
        label: component.label,
        priceCents: component.priceCents,
      })),
      constructionTotalCents: garment.constructionTotalCents,
    }),
  );
  const authoritativeOccurrenceKeys = summary.garmentSummary.map(
    (garment) => garment.garmentKey,
  );
  const rawIntegrity = validateRawFabricAssignments({
    authoritativeOccurrenceKeys: new Set(authoritativeOccurrenceKeys),
    fabricAllocationState: input.fabricAllocationState,
  });
  if (rawIntegrity.diagnostics.length > 0) {
    blockers.push({
      code: "PHYSICAL_OCCURRENCE_MISMATCH",
      stage: "garment_type",
      message:
        "Physical garment rows do not match the authoritative Fabric assignments.",
    });
  } else if (input.fabricCompletion.isComplete) {
    const parityDiagnostics = validateFinalPhysicalOccurrenceAssignmentParity({
      authoritativeOccurrenceKeys,
      fabricAllocationState: input.fabricAllocationState,
    });
    if (parityDiagnostics.length > 0) {
      blockers.push({
        code: "PHYSICAL_OCCURRENCE_MISMATCH",
        stage: "garment_type",
        message:
          "Physical garment rows do not match the authoritative Fabric assignments.",
      });
    }
  }
  const fabricAllocations: FutureOrderCandidateFabricAllocationV1[] =
    summary.fabricSummary.map((fabric) => {
      const line = pricingByAllocation.get(fabric.allocationId);
      const allocation = allocationById.get(fabric.allocationId);
      return {
        allocationId: fabric.allocationId,
        fabricId: line?.fabric.id || null,
        fabricCode: fabric.fabricCode,
        fabricName: fabric.fabricName,
        availability: fabric.availability,
        capacityUnits: fabric.capacityUnits,
        materialPriceCents: moneyToCents(fabric.materialPrice),
        pricingTreatment: "included_in_garment_construction",
        garmentAssignments: cloneJsonValue(allocation?.garmentAssignments || []),
      };
    });
  const customDetails: FutureOrderCandidateCustomDetailV1[] =
    summary.customDetailsSummary.flatMap((group) =>
      group.occurrences.map((occurrence) => {
        const snapshot = input.customDetailsReconciliation?.state
          .snapshotsByGarmentKey[occurrence.garmentKey]?.[
            occurrence.selectionGroup as keyof typeof input.customDetailsReconciliation.state.snapshotsByGarmentKey[string]
          ]?.find((candidate) => candidate.optionId === occurrence.optionId);
        return {
          ...occurrence,
          snapshot: snapshot
            ? {
                label: snapshot.label,
                description: snapshot.description,
                garmentGroup: snapshot.garmentGroup,
                informational: snapshot.informational === true,
                requiresEvaluation: snapshot.requiresEvaluation === true,
              }
            : null,
        };
      }),
    );
  const verifiedPrivateResultReference =
    input.aiTryOnWorkflow.status === "completed" &&
    input.aiTryOnWorkflow.resultReference?.kind ===
      "verified_private_try_on_result"
      ? cloneJsonValue(input.aiTryOnWorkflow.resultReference)
      : null;
  const sortedBlockers = sortBlockers(blockers);
  const contentBlockers = sortedBlockers.filter(
    (blocker) => blocker.code !== PAYMENT_BLOCKER.code,
  );
  const contentStatus: FutureOrderCandidateStatus = contentBlockers.some(
    (blocker) => INVALID_CONTENT_CODES.has(blocker.code),
  )
    ? "invalid"
    : contentBlockers.length === 0 && pricing.status === "exact"
      ? "reviewable"
      : "blocked";
  const quoteReference = input.shippingResolution.state.quoteReference;
  const authoritativeMeasurements = projectAuthoritativeOrderMeasurements(input);
  const measurementAuthority = isWearerOrderStateV2(authoritativeMeasurements)
    ? sharedWearerMeasurementVersion(authoritativeMeasurements.wearers, input.measurementState)
    : authoritativeMeasurements;
  const core: FutureOrderCandidateNonStyleEnvelope = {
    journey: {
      mode: "future_ten_stage",
      schemaVersion: DESIGN_STUDIO_TEN_STAGE_SCHEMA_VERSION,
    },
    authorityVersions: {
      customDetailsSchemaVersion:
        input.customDetailsReconciliation?.state.schemaVersion || 1,
      measurementSchemaVersion: authoritativeMeasurements.schemaVersion,
      measurementBlueprintVersion: measurementAuthority.blueprintVersion,
      measurementFormulaVersion: measurementAuthority.formulaVersion,
      shippingSchemaVersion: input.shippingResolution.state.schemaVersion,
      shippingTariffVersion: quoteReference?.tariffVersion || null,
      shippingRuleFingerprint: quoteReference?.ruleFingerprint || null,
      shippingInputFingerprint: quoteReference?.inputFingerprint || null,
    },
    garments,
    fabricAllocations,
    customDetails,
    aiTryOn: {
      status: input.aiTryOnWorkflow.status,
      reviewStatus: summary.aiTryOnSummary.status,
      verifiedPrivateResultReference,
    },
    measurements: cloneJsonValue(authoritativeMeasurements),
    shipping: {
      state: cloneJsonValue(input.shippingResolution.state),
      status: input.shippingResolution.status,
      customerInformationComplete:
        input.shippingResolution.customerInformationComplete,
      formInputsComplete: input.shippingResolution.formInputsComplete,
      formComplete: input.shippingResolution.formComplete,
      quoteReady: input.shippingResolution.quoteReady,
      quoteRequired: input.shippingResolution.quoteRequired,
      destinationLabel: input.shippingResolution.destinationLabel,
      parcelWeightKg: input.shippingResolution.parcelWeightKg,
      weightTier: input.shippingResolution.weightTier,
      additionalDeliveryFeeCents:
        input.shippingResolution.postEindhovenAdjustmentCents,
      rateVersion: input.shippingResolution.rateVersion,
    },
    pricing,
    contentStatus,
    paymentStatus: "payment_provider_unavailable",
    blockers: sortedBlockers,
  };
  return { core, contentBlockers };
};

export const buildFutureOrderCandidate = (
  input: FutureOrderCandidateBuildInput,
): FutureOrderCandidateBuildResult => {
  const source = getCatalogSource(input.source);
  if (!source) {
    const blocker: FutureOrderCandidateBlocker = {
      code: "UNSUPPORTED_FUTURE_SOURCE",
      stage: "design_style",
      message: "This design source is not supported in the future order review yet.",
    };
    return deepFreeze({
      status: "invalid",
      paymentStatus: "payment_provider_unavailable",
      candidate: null,
      blockers: sortBlockers([blocker, PAYMENT_BLOCKER]),
    });
  }

  const summary = projectFutureDesignStudioSummary(input);
  const blockers = summary.blockers.map(mapSummaryBlocker);
  if (source.styleId !== input.designStyleSelection.selectedStyleId) {
    blockers.push({
      code: "SOURCE_STYLE_MISMATCH",
      stage: "design_style",
      message: "Select the Design Style again before reviewing the order.",
    });
  }
  const { core } = buildFutureOrderCandidateCore({
    input,
    summary,
    initialBlockers: blockers,
  });
  const compatibility = input.designStyleSelection.compatibility;
  const design = summary.designStyleSummary
    ? {
        ...summary.designStyleSummary,
        resolutionStatus: "selected" as const,
        compatibilityStatus: compatibility?.status || "indeterminate",
        compatibilityCode: compatibility?.code || "STYLE_ID_MISSING",
        compatibilityMessage:
          compatibility?.customerReason || "Design Style compatibility needs review.",
      }
    : null;
  const candidate: FutureOrderCandidateV1 = {
    schemaVersion: FUTURE_ORDER_CANDIDATE_SCHEMA_VERSION,
    journey: core.journey,
    authorityVersions: core.authorityVersions,
    source: {
      kind: "catalog",
      sourceKey: source.sourceKey,
      styleId: source.styleId,
    },
    design,
    garments: core.garments,
    fabricAllocations: core.fabricAllocations,
    customDetails: core.customDetails,
    aiTryOn: core.aiTryOn,
    measurements: core.measurements,
    shipping: core.shipping,
    pricing: core.pricing,
    contentStatus: core.contentStatus,
    paymentStatus: core.paymentStatus,
    blockers: core.blockers,
  };
  const frozen = deepFreeze(cloneJsonValue(candidate));
  return deepFreeze({
    status: frozen.contentStatus,
    paymentStatus: frozen.paymentStatus,
    candidate: frozen,
    blockers: frozen.blockers,
  });
};

export const buildFutureOrderCandidateV2 = (
  input: FutureOrderCandidateV2BuildInput,
): FutureOrderCandidateV2BuildResult => {
  const orderIdentity = getCanonicalOrderIdentity(input.orderIdentity);
  if (!orderIdentity) {
    return deepFreeze({
      status: "blocked",
      candidate: null,
      blockers: [
        {
          code: "ORDER_CONTEXT_IDENTITY_INVALID",
          stage: "summary",
          message: "The order context needs review before payment.",
        },
      ],
    });
  }
  const retainedBatchEligibilityBlocker =
    getRetainedCommunityBatchEligibilityBlocker(
      orderIdentity,
      input.liveBatches,
    );
  if (retainedBatchEligibilityBlocker) {
    return deepFreeze({
      status: "blocked",
      candidate: null,
      blockers: [retainedBatchEligibilityBlocker],
    });
  }
  const summary = projectFutureDesignStudioSummary(input.coreInput);
  const nonStyleSummaryBlockers = summary.blockers
    .filter((blocker) => blocker.section !== "design_style")
    .map(mapSummaryBlocker);
  const coreResult = buildFutureOrderCandidateCore({
    input: input.coreInput,
    summary,
    initialBlockers: nonStyleSummaryBlockers,
  });
  const occurrences = buildAuthoritativePhysicalOccurrences({
    sourceKind: input.coreInput.designSourceKind,
    step1GarmentTypeSelection: input.coreInput.step1GarmentTypeSelection,
    effectiveGarmentTypeSelection: input.coreInput.garmentTypeSelection,
    uploadedCompositionSpecs: input.coreInput.uploadedCompositionSpecs,
    additionalGarmentConstructionState:
      input.coreInput.additionalGarmentConstructionState,
  });
  const styleResult = buildFutureOrderCandidateOccurrenceStyleSnapshotsV2({
    ...input,
    occurrences,
  });
  const blockers = sortBlockers([
    ...coreResult.contentBlockers,
    ...(styleResult.status === "blocked" ? styleResult.blockers : []),
  ]);
  if (blockers.length > 0 || styleResult.status === "blocked") {
    return deepFreeze({ status: "blocked", candidate: null, blockers });
  }
  const lagosChargeCents = individualLagosToEindhovenChargeCents({
    orderType: orderIdentity.orderType,
    physicalGarmentCount: coreResult.core.garments.length,
    fulfilmentMethod: coreResult.core.shipping.state.fulfilmentMethod,
  });
  const pricedCore = coreResult.core.pricing;
  const pricing: FutureOrderCandidatePricingV1 = lagosChargeCents === null
    ? pricedCore
    : {
        ...pricedCore,
        exactTotalCents:
          pricedCore.exactTotalCents === null
            ? null
            : pricedCore.exactTotalCents + lagosChargeCents,
        components: {
          ...pricedCore.components,
          lagosToEindhovenShipping: {
            status: "separately_charged",
            amountCents: lagosChargeCents,
          },
        },
      };
  const candidate: FutureOrderCandidateV2 = {
    schemaVersion: 2,
    orderIdentity,
    journey: coreResult.core.journey,
    authorityVersions: coreResult.core.authorityVersions,
    garments: coreResult.core.garments,
    fabricAllocations: coreResult.core.fabricAllocations,
    customDetails: coreResult.core.customDetails,
    aiTryOn: coreResult.core.aiTryOn,
    measurements: coreResult.core.measurements,
    shipping: coreResult.core.shipping,
    pricing,
    contentStatus: coreResult.core.contentStatus,
    paymentStatus: coreResult.core.paymentStatus,
    blockers: coreResult.core.blockers,
    occurrenceStyleSnapshots: styleResult.snapshots,
  };
  return deepFreeze({
    status: "valid",
    candidate: deepFreeze(cloneJsonValue(candidate)),
    blockers: [],
  });
};

const FORBIDDEN_FIELD_NAMES = new Set([
  "cardnumber",
  "cvc",
  "cvv",
  "expiry",
  "paymenttoken",
  "providersecret",
  "rawpaymentresponse",
  "rawuploadedimage",
  "rawimage",
  "base64",
  "bodyphotourl",
  "publicbodyphotourl",
  "authenticationtoken",
  "authtoken",
  "idtoken",
  "accesstoken",
  "refreshtoken",
  "providerpayload",
  "jobreference",
  "jobid",
  "storagepath",
]);

export interface FutureOrderCandidateSecurityInspection {
  readonly safe: boolean;
  readonly forbiddenPaths: readonly string[];
}

export const inspectFutureOrderCandidateSecurity = (
  value: unknown,
): FutureOrderCandidateSecurityInspection => {
  const forbiddenPaths: string[] = [];
  const visit = (current: unknown, path: string) => {
    if (Array.isArray(current)) {
      current.forEach((entry, index) => visit(entry, `${path}[${index}]`));
      return;
    }
    if (!isRecord(current)) return;
    Object.entries(current).forEach(([key, nested]) => {
      const nestedPath = path ? `${path}.${key}` : key;
      if (FORBIDDEN_FIELD_NAMES.has(key.toLowerCase())) {
        forbiddenPaths.push(nestedPath);
      }
      visit(nested, nestedPath);
    });
  };
  visit(value, "");
  return {
    safe: forbiddenPaths.length === 0,
    forbiddenPaths: forbiddenPaths.sort((left, right) => left.localeCompare(right)),
  };
};

const STEP8_WEIGHT_TIERS = new Set([
  "0_2",
  "2_5",
  "5_10",
  "10_20",
  "over_20",
]);

const malformedShipping = (
  message: string,
): { code: string; message: string } => ({
  code: "MALFORMED_SHIPPING",
  message,
});

const sameNumber = (left: unknown, right: unknown): boolean =>
  typeof left === "number" &&
  typeof right === "number" &&
  Number.isFinite(left) &&
  Number.isFinite(right) &&
  left === right;

const storedCountryCode = (address: Record<string, unknown>): string =>
  typeof address.countryCode === "string" ? address.countryCode.trim() : "";

/**
 * Canonical FutureOrderCandidate validation inspects the stored destination
 * declaration before reconciliation. Legacy Step 8 drafts may still omit
 * destinationSelectionMode and normalize unsupported ISO codes such as AU
 * into other_destination. A current candidate that claims supported_country
 * must already carry an automatically priced ISO country; silent repair of
 * that contradiction is not allowed.
 */
const validateStoredCourierDestinationIntent = ({
  state,
  quoteRequired,
  feeCents,
}: {
  state: Record<string, unknown>;
  quoteRequired: unknown;
  feeCents: unknown;
}): { code: string; message: string } | null => {
  if (
    !isRecord(state.customerInformation) ||
    !isRecord(state.customerInformation.deliveryAddress)
  ) {
    return malformedShipping("The saved courier address is malformed.");
  }
  const address = state.customerInformation.deliveryAddress;
  const storedMode = state.destinationSelectionMode;
  const rawCountry = storedCountryCode(address);
  const normalizedCountry = normalizeStep8CountryCode(rawCountry);

  if (storedMode === "supported_country") {
    if (
      address.countryCode !== undefined &&
      address.countryCode !== null &&
      typeof address.countryCode !== "string"
    ) {
      return malformedShipping(
        "A supported-country destination must use an approved automatic-rate ISO country.",
      );
    }
    if (
      !rawCountry ||
      !isValidIsoCountryCode(normalizedCountry) ||
      isStep8FakeCountryCode(normalizedCountry) ||
      !isStep8CustomerSelectableCountry(normalizedCountry)
    ) {
      return malformedShipping(
        "A supported-country destination must use an approved automatic-rate ISO country.",
      );
    }
    return null;
  }

  if (storedMode === "other_destination") {
    if (isStep8FakeCountryCode(normalizedCountry)) {
      return malformedShipping(
        "Other Destination cannot carry a supported or fake ISO country code.",
      );
    }
    if (isStep8CustomerSelectableCountry(normalizedCountry)) {
      return malformedShipping(
        "Other Destination cannot carry a supported or fake ISO country code.",
      );
    }
    if (quoteRequired !== true || feeCents !== null) {
      return malformedShipping(
        "Other Destination must remain quote-required without a numeric fee.",
      );
    }
    if (isStep8DestinationZone(String(state.destinationZoneId || ""))) {
      return malformedShipping(
        "Other Destination cannot carry an automatic shipping zone.",
      );
    }
    return null;
  }

  return null;
};

const validateCandidateShipping = (
  shipping: Record<string, unknown>,
  garments: unknown[],
  selectedDesignTotalCents: unknown,
): { code: string; message: string } | null => {
  if (
    !isRecord(shipping.state) ||
    typeof shipping.status !== "string" ||
    typeof shipping.quoteRequired !== "boolean" ||
    typeof shipping.quoteReady !== "boolean" ||
    typeof shipping.formComplete !== "boolean" ||
    typeof shipping.formInputsComplete !== "boolean" ||
    typeof shipping.customerInformationComplete !== "boolean"
  ) {
    return malformedShipping(
      "The saved shipping record is missing required Step 8 fields.",
    );
  }
  if (!isSupportedStep8RateVersion(String(shipping.rateVersion || ""))) {
    return malformedShipping(
      "The saved shipping rate version is missing or unsupported.",
    );
  }

  const state = shipping.state;
  const fulfilment = state.fulfilmentMethod;
  if (fulfilment !== "eindhoven_pickup" && fulfilment !== "destination_delivery") {
    return malformedShipping("The saved shipping method is invalid.");
  }

  const feeCents = shipping.additionalDeliveryFeeCents;
  if (shipping.quoteRequired) {
    if (feeCents !== null) {
      return malformedShipping(
        "A custom shipping quote cannot carry a numeric Additional Delivery fee.",
      );
    }
  } else if (!isMoneyCents(feeCents)) {
    return malformedShipping(
      "Additional Delivery must be a finite non-negative amount when resolved.",
    );
  }

  if (fulfilment === "eindhoven_pickup") {
    if (shipping.quoteRequired || feeCents !== 0) {
      return malformedShipping(
        "Pick Up in Eindhoven must resolve Additional Delivery at €0.00.",
      );
    }
  }

  if (
    typeof shipping.parcelWeightKg === "number" &&
    typeof shipping.weightTier === "string" &&
    STEP8_WEIGHT_TIERS.has(shipping.weightTier) &&
    resolveStep8WeightTier(shipping.parcelWeightKg) !== shipping.weightTier
  ) {
    return malformedShipping(
      "The saved shipment weight does not match the saved weight tier.",
    );
  }

  const quoteReference = isRecord(state.quoteReference)
    ? state.quoteReference
    : null;
  const storedGarmentCount =
    quoteReference && Number.isInteger(quoteReference.garmentCount)
      ? Number(quoteReference.garmentCount)
      : null;
  const physicalGarmentCount = Array.isArray(garments) ? garments.length : 0;
  const garmentCount =
    shipping.status === "quote_ready" && physicalGarmentCount > 0
      ? physicalGarmentCount
      : storedGarmentCount && storedGarmentCount > 0
        ? storedGarmentCount
        : physicalGarmentCount;
  if (!garmentCount || garmentCount <= 0) {
    return malformedShipping(
      "The saved shipping record is missing a physical garment count.",
    );
  }

  if (fulfilment === "destination_delivery") {
    const storedIntentError = validateStoredCourierDestinationIntent({
      state,
      quoteRequired: shipping.quoteRequired,
      feeCents,
    });
    if (storedIntentError) return storedIntentError;
  }

  const selectedDesignPrice = isMoneyCents(selectedDesignTotalCents)
    ? Number(selectedDesignTotalCents) / 100
    : null;
  const canonical = reconcileFutureShippingState({
    state,
    garmentCount,
    selectedDesignPrice,
  });

  if (canonical.status === "invalid" || canonical.status === "incomplete") {
    return malformedShipping(
      "The saved shipping details are incomplete or invalid.",
    );
  }

  if (
    canonical.state.fulfilmentMethod !== fulfilment ||
    canonical.quoteRequired !== shipping.quoteRequired ||
    canonical.quoteReady !== shipping.quoteReady ||
    canonical.formComplete !== shipping.formComplete ||
    canonical.status !== shipping.status ||
    canonical.rateVersion !== shipping.rateVersion ||
    canonical.weightTier !== shipping.weightTier ||
    canonical.postEindhovenAdjustmentCents !== feeCents
  ) {
    return malformedShipping(
      "The saved Additional Delivery values do not match the authoritative Step 8 resolution.",
    );
  }

  if (
    canonical.parcelWeightKg !== shipping.parcelWeightKg &&
    !sameNumber(canonical.parcelWeightKg, shipping.parcelWeightKg)
  ) {
    return malformedShipping(
      "The saved shipment weight does not match the authoritative Step 8 resolution.",
    );
  }

  if (fulfilment === "destination_delivery") {
    if (
      !isRecord(state.customerInformation) ||
      !isRecord(state.customerInformation.deliveryAddress)
    ) {
      return malformedShipping("The saved courier address is malformed.");
    }
    const address = state.customerInformation.deliveryAddress;
    const storedMode = state.destinationSelectionMode;
    const storedCountry = storedCountryCode(address);
    const canonicalMode = canonical.state.destinationSelectionMode;
    const canonicalCountry = normalizeStep8CountryCode(
      canonical.state.customerInformation.deliveryAddress.countryCode,
    );
    if (
      typeof address.addressLine1 !== "string" ||
      !address.addressLine1.trim() ||
      typeof address.city !== "string" ||
      !address.city.trim()
    ) {
      return malformedShipping("The saved courier address is malformed.");
    }
    if (storedMode === "supported_country") {
      if (canonicalMode !== "supported_country") {
        return malformedShipping(
          "A supported-country destination cannot reconcile to another destination mode.",
        );
      }
      if (
        canonicalCountry !== normalizeStep8CountryCode(storedCountry) ||
        !isStep8CustomerSelectableCountry(canonicalCountry)
      ) {
        return malformedShipping(
          "A supported-country destination must use an approved automatic-rate ISO country.",
        );
      }
    }
    if (storedMode === "other_destination" || canonicalMode === "other_destination") {
      if (storedMode === "other_destination" && canonicalMode !== "other_destination") {
        return malformedShipping(
          "Other Destination cannot reconcile to a supported automatic-rate country.",
        );
      }
      if (
        isStep8FakeCountryCode(storedCountry) ||
        isStep8CustomerSelectableCountry(storedCountry)
      ) {
        return malformedShipping(
          "Other Destination cannot carry a supported or fake ISO country code.",
        );
      }
      if (canonicalCountry) {
        return malformedShipping(
          "Other Destination must not store an ISO country code.",
        );
      }
      if (
        !shipping.quoteRequired ||
        feeCents !== null ||
        canonical.quoteRequired !== true ||
        canonical.postEindhovenAdjustmentCents !== null ||
        canonical.formComplete ||
        canonical.state.destinationZoneId
      ) {
        return malformedShipping(
          "Other Destination must remain quote-required without a numeric fee.",
        );
      }
    } else if (canonicalMode === "supported_country") {
      if (typeof address.countryCode !== "string" || !address.countryCode.trim()) {
        return malformedShipping("The saved courier address is malformed.");
      }
      if (!isStep8CustomerSelectableCountry(String(address.countryCode || ""))) {
        return malformedShipping(
          "A supported-country destination must use an approved automatic-rate ISO country.",
        );
      }
    }
    if (!canonical.quoteRequired) {
      if (
        !isStep8DestinationZone(String(state.destinationZoneId || "")) ||
        state.destinationZoneId !== canonical.state.destinationZoneId
      ) {
        return malformedShipping(
          "The saved destination zone does not match the authoritative Step 8 resolution.",
        );
      }
      if (
        typeof shipping.parcelWeightKg !== "number" ||
        !(shipping.parcelWeightKg > 0) ||
        typeof shipping.weightTier !== "string" ||
        !STEP8_WEIGHT_TIERS.has(shipping.weightTier)
      ) {
        return malformedShipping(
          "The saved courier shipment weight or tier is missing.",
        );
      }
    }
  }

  if (
    storedGarmentCount !== null &&
    storedGarmentCount !== garmentCount &&
    canonical.status === "quote_ready"
  ) {
    return malformedShipping(
      "The saved shipping garment count does not match the order garments.",
    );
  }

  return null;
};

const invalidNormalization = (
  code: string,
  message: string,
): FutureOrderCandidateNormalizationResult =>
  deepFreeze({
    status: "invalid",
    candidate: null,
    blockers: [{ code, stage: "summary", message }],
  });

export const normalizeFutureOrderCandidate = (
  value: unknown,
): FutureOrderCandidateNormalizationResult => {
  let parsed: unknown = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      return invalidNormalization(
        "MALFORMED_CANDIDATE_JSON",
        "The saved order review could not be read.",
      );
    }
  }
  if (!isRecord(parsed) || parsed.schemaVersion !== 1) {
    return invalidNormalization(
      "UNSUPPORTED_CANDIDATE_SCHEMA",
      "This saved order review uses an unsupported version.",
    );
  }
  const security = inspectFutureOrderCandidateSecurity(parsed);
  if (!security.safe) {
    return invalidNormalization(
      "FORBIDDEN_SENSITIVE_FIELD",
      "The saved order review contains unsupported sensitive data.",
    );
  }
  if (
    !isRecord(parsed.journey) ||
    (parsed.journey.mode !== "future_nine_stage" &&
      parsed.journey.mode !== "future_ten_stage") ||
    !isSupportedDesignStudioJourneySchemaVersion(parsed.journey.schemaVersion) ||
    !isRecord(parsed.source) ||
    parsed.source.kind !== "catalog" ||
    !isStableIdentifier(parsed.source.sourceKey) ||
    !isStableIdentifier(parsed.source.styleId) ||
    !Array.isArray(parsed.garments) ||
    !Array.isArray(parsed.fabricAllocations) ||
    !Array.isArray(parsed.customDetails) ||
    !isRecord(parsed.pricing) ||
    !isRecord(parsed.shipping) ||
    !isRecord(parsed.measurements) ||
    !Array.isArray(parsed.blockers) ||
    !["reviewable", "blocked", "invalid"].includes(
      String(parsed.contentStatus),
    ) ||
    parsed.paymentStatus !== "payment_provider_unavailable"
  ) {
    return invalidNormalization(
      "MALFORMED_CANDIDATE",
      "The saved order review contains invalid data.",
    );
  }
  const pricingComponents = parsed.pricing.components;
  if (
    parsed.pricing.schemaVersion !== 2 ||
    parsed.pricing.model !== "all_inclusive_garment_construction" ||
    !isRecord(pricingComponents)
  ) {
    return invalidNormalization(
      "MALFORMED_CANDIDATE",
      "The saved order review uses an unsupported pricing ledger.",
    );
  }
  const moneyFields = [
    "garmentConstructionSubtotalCents",
    "customDetailsCents",
    "selectedDesignTotalCents",
    "postEindhovenAdjustmentCents",
    "exactTotalCents",
  ];
  if (
    moneyFields.some((field) => {
      const money = parsed.pricing[field];
      return money !== null && money !== undefined && !isMoneyCents(money);
    }) ||
    parsed.garments.some(
      (garment) =>
        !isRecord(garment) ||
        (garment.constructionTotalCents !== null &&
          !isMoneyCents(garment.constructionTotalCents)) ||
        !Array.isArray(garment.construction) ||
        garment.construction.some(
          (component) =>
            !isRecord(component) || !isMoneyCents(component.priceCents),
        ),
    ) ||
    parsed.fabricAllocations.some(
      (allocation) =>
        !isRecord(allocation) ||
        allocation.pricingTreatment !== "included_in_garment_construction" ||
        (allocation.materialPriceCents !== null &&
          !isMoneyCents(allocation.materialPriceCents)),
    ) ||
    parsed.customDetails.some(
      (detail) =>
        !isRecord(detail) ||
        (detail.priceCents !== null && !isMoneyCents(detail.priceCents)),
    )
  ) {
    return invalidNormalization(
      "MALFORMED_MONEY",
      "The saved order review contains an invalid price.",
    );
  }
  const pricingStatus = parsed.pricing.status;
  const constructionCents = parsed.pricing.garmentConstructionSubtotalCents;
  const customDetailsCents = parsed.pricing.customDetailsCents;
  const selectedTotalCents = parsed.pricing.selectedDesignTotalCents;
  const finalMileCents = parsed.pricing.postEindhovenAdjustmentCents;
  const exactTotalCents = parsed.pricing.exactTotalCents;
  const includedComponentKeys = ["fabric", "sewing", "tax"];
  const lagosComponent = pricingComponents.lagosToEindhovenShipping;
  const lagosIsIncluded =
    isRecord(lagosComponent) &&
    lagosComponent.status === "included_in_garment_construction" &&
    lagosComponent.amountCents === null;
  const lagosIsCharged =
    isRecord(lagosComponent) &&
    lagosComponent.status === "separately_charged" &&
    isMoneyCents(lagosComponent.amountCents);
  const includedComponentsAreValid = includedComponentKeys.every((key) => {
    const component = pricingComponents[key];
    return isRecord(component) &&
      component.status === "included_in_garment_construction" &&
      component.amountCents === null;
  }) && (lagosIsIncluded || lagosIsCharged);
  const lagosChargeCents = lagosIsCharged ? Number(lagosComponent.amountCents) : 0;
  const customDetailsComponent = pricingComponents.customDetails;
  const finalMileComponent = pricingComponents.postEindhovenDelivery;
  const separatelyTrackedComponentsAreValid =
    isRecord(customDetailsComponent) &&
    ["separately_charged", "pricing_pending"].includes(
      String(customDetailsComponent.status),
    ) &&
    (customDetailsComponent.amountCents === null ||
      isMoneyCents(customDetailsComponent.amountCents)) &&
    isRecord(finalMileComponent) &&
    ["separately_charged", "pricing_pending", "not_applicable"].includes(
      String(finalMileComponent.status),
    ) &&
    (finalMileComponent.amountCents === null ||
      isMoneyCents(finalMileComponent.amountCents));
  const garmentConstructionCents = parsed.garments.reduce(
    (total, garment) =>
      total +
      (isRecord(garment) && isMoneyCents(garment.constructionTotalCents)
        ? Number(garment.constructionTotalCents)
        : 0),
    0,
  );
  if (!includedComponentsAreValid || !separatelyTrackedComponentsAreValid) {
    return invalidNormalization(
      "MALFORMED_CANDIDATE",
      "The saved order review contains invalid pricing component states.",
    );
  }
  const exactPricingReconciles =
    pricingStatus === "exact" &&
    [
      constructionCents,
      customDetailsCents,
      selectedTotalCents,
      finalMileCents,
      exactTotalCents,
    ].every(isMoneyCents) &&
    includedComponentsAreValid &&
    separatelyTrackedComponentsAreValid &&
    customDetailsComponent.status === "separately_charged" &&
    Number(customDetailsComponent.amountCents) === Number(customDetailsCents) &&
    finalMileComponent.status === "separately_charged" &&
    Number(finalMileComponent.amountCents) === Number(finalMileCents) &&
    garmentConstructionCents === Number(constructionCents) &&
    Number(constructionCents) + Number(customDetailsCents) ===
      Number(selectedTotalCents) &&
    Number(selectedTotalCents) + Number(finalMileCents) + lagosChargeCents ===
      Number(exactTotalCents);
  if (
    (pricingStatus === "exact" && !exactPricingReconciles) ||
    (parsed.contentStatus === "reviewable" && !exactPricingReconciles) ||
    (pricingStatus !== "exact" && exactTotalCents !== null)
  ) {
    return invalidNormalization(
      "NON_AUTHORITATIVE_TOTAL",
      "The saved order total needs to be recalculated.",
    );
  }
  const shippingError = validateCandidateShipping(
    parsed.shipping,
    parsed.garments,
    selectedTotalCents,
  );
  if (shippingError) {
    return invalidNormalization(shippingError.code, shippingError.message);
  }
  const clone = cloneJsonValue(parsed) as unknown as FutureOrderCandidateV1;
  return deepFreeze({ status: "valid", candidate: deepFreeze(clone), blockers: [] });
};

export const cloneFutureOrderCandidate = (
  candidate: FutureOrderCandidateV1,
): FutureOrderCandidateNormalizationResult =>
  normalizeFutureOrderCandidate(cloneJsonValue(candidate));

export const enumerateFutureOrderCandidateGarments = (
  candidate: FutureOrderCandidateV1,
): readonly FutureOrderCandidateGarmentV1[] =>
  deepFreeze(cloneJsonValue(candidate.garments));

export const enumerateFutureOrderCandidateFabricAllocations = (
  candidate: FutureOrderCandidateV1,
): readonly FutureOrderCandidateFabricAllocationV1[] =>
  deepFreeze(cloneJsonValue(candidate.fabricAllocations));

export const enumerateFutureOrderCandidateCustomDetails = (
  candidate: FutureOrderCandidateV1,
): readonly FutureOrderCandidateCustomDetailV1[] =>
  deepFreeze(cloneJsonValue(candidate.customDetails));

export const enumerateFutureOrderCandidateBlockers = (
  candidate: FutureOrderCandidateV1,
): readonly FutureOrderCandidateBlocker[] =>
  deepFreeze(sortBlockers(cloneJsonValue(candidate.blockers)));

export type FutureOrderCandidateSerializationResult =
  | { readonly status: "serialized"; readonly json: string }
  | {
      readonly status: "invalid";
      readonly blockers: readonly FutureOrderCandidateBlocker[];
    };

export const serializeFutureOrderCandidate = (
  candidate: FutureOrderCandidateV1,
): FutureOrderCandidateSerializationResult => {
  const normalized = normalizeFutureOrderCandidate(candidate);
  return normalized.status === "valid"
    ? { status: "serialized", json: JSON.stringify(normalized.candidate) }
    : { status: "invalid", blockers: normalized.blockers };
};

/** Production CartItem/MasterOrder conversion is intentionally unavailable. */
export const FUTURE_ORDER_CANDIDATE_PRODUCTION_CONVERSION = Object.freeze({
  supported: false as const,
  reason:
    "A lossless production cart and order adapter has not been implemented.",
});
