import { AiTryOnOrderImagePanel } from "./AiTryOnOrderImagePanel";
import { COMMUNITY_BATCH_CHECKING_MESSAGE } from "../utils/communityBatchOrderClosure";
import {
  AlertTriangle,
  CheckCircle2,
  LockKeyhole,
  LogIn,
  Pencil,
  Ruler,
  Shirt,
  ShoppingBag,
  Sparkles,
  Trash2,
  Truck,
} from "lucide-react";
import { DesignStudioStepActions } from "./DesignStudioBackButton";
import { SaveOrderButton } from "./SaveOrderButton";
import { DesignStudioStepGuide } from "./DesignStudioStepGuide";
import { DualUnitMeasurementPill } from "./DualUnitMeasurementPill";
import { formatDesignStudioStepCounter } from "../utils/designSourceJourney";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AI_TRY_ON_ORDER_IMAGE_COPY } from "../utils/aiTryOnOrderImageCopy";
import { FutureOrderV2PaymentAlert } from "./FutureOrderV2PaymentAlert";
import {
  BLOCKED_GARMENT_REMOVAL_BUTTON_CLASS,
  BlockedGarmentRemovalReason,
} from "./BlockedGarmentRemovalReason";
import { FutureOrderV2StripeCard } from "./FutureOrderV2StripeCard";
import type { DesignStudioStageId } from "../types";
import {
  type FutureOrderCandidateV2,
} from "../utils/futureOrderCandidate";
import type { FutureOrderV2PaymentMethod } from "../utils/futureOrderV2Payment";
import {
  FUTURE_ORDER_NOT_SUBMITTED_MESSAGE,
  FUTURE_PAYMENT_UNAVAILABLE_MESSAGE,
  FUTURE_ORDER_V2_PERSISTENCE_PENDING_MESSAGE,
  FUTURE_ORDER_V2_PAYMENT_READY_MESSAGE,
  FUTURE_ORDER_V2_PAY_HEADING,
  FUTURE_ORDER_V2_PAY_READY_MESSAGE,
  futureOrderV2RedirectingMessage,
  futureOrderV2RedirectingPayLabel,
  getFuturePaymentReviewAiStatusLabel,
  getFuturePaymentReviewContentBlockers,
  getFuturePaymentReviewContentStatusLabel,
  getFuturePaymentReviewEditLabel,
  getFuturePaymentReviewEditStage,
  getFuturePaymentReviewGarments,
  getFuturePaymentReviewMeasurementGroups,
  getFuturePaymentReviewMeasurementHeader,
  getFuturePaymentReviewOnsiteWearers,
  getFuturePaymentReviewWearerMeasurementSections,
  getFuturePaymentReviewPricingRows,
  getFuturePaymentReviewShippingStatusLabel,
  isAwaitingPersonalizedPriceEvaluation,
  isFuturePaymentReviewStageUnlocked,
  type FuturePaymentReviewCandidate,
  type FuturePaymentReviewMeasurementGroup,
  type FuturePaymentReviewResult,
  type FutureOrderV2PreparationPresentation,
  type FutureOrderV2PaymentPresentation,
} from "../utils/designStudioFuturePaymentReview";
import {
  FUTURE_PICKUP_ATELIER_PHONE_DISPLAY,
  FUTURE_PICKUP_ATELIER_WHATSAPP_URL,
} from "../utils/designStudioFutureShipping";
import {
  MEASUREMENT_ONSITE_BOOKING_INSTRUCTION,
  MEASUREMENT_ONSITE_BOOKING_REASON,
  MEASUREMENT_ONSITE_PHYSICAL_LABEL,
  MEASUREMENT_ONSITE_WHATSAPP_BUTTON_LABEL,
} from "../utils/measurementBlueprint";
import { PRICING_CURRENCY_SYMBOL } from "../utils/money";
import {
  formatCustomDetailsGarmentLabel,
  formatCustomerVisibleKaftanText,
  formatSavedNikkaDisplayText,
} from "../utils/optionalShortsPresentation";
import {
  PERSONALIZED_BASE_PAYMENT_NOTICE,
  readFutureOrderV2ChargeableCents,
} from "../utils/futureOrderV2PersonalizedPrice";
import { formatFutureOrderV2PaidAmount } from "../utils/futureOrderV2PaymentRecord";
import {
  formatCustomerFacingFabricCapacityAmount,
  formatCustomerFacingFabricCapacityNoun,
} from "../config/StyleFabricCapacityConfig";
import type { FutureDesignStudioSummary } from "../utils/designStudioFutureSummary";
import type { FutureGarmentRemovalTarget } from "./FutureGarmentRemovalConfirmationDialog";
import { OrderContextDetails } from "./CustomerOrderContext";
import type { CustomerOrderContextPresentation } from "../utils/customerOrderContextPresentation";
import { getFuturePaymentReviewGarmentPictures } from "../utils/futurePaymentReviewPictures";
import {
  PAYMENT_REVIEW_LONG_LIST_THRESHOLD,
  PAYMENT_REVIEW_PAY_PANEL_ID,
  PaymentReviewDisclosure,
  PaymentReviewGarmentPictures,
  PaymentReviewMaybeDisclosure,
  PaymentReviewPictureStrip,
  PaymentReviewStickyPayBar,
} from "./futurePaymentReview/PaymentReviewLayoutParts";

interface DormantFuturePaymentReviewStepProps {
  result: FuturePaymentReviewResult;
  orderContext?: CustomerOrderContextPresentation;
  /** Effective studio order type. Falls back to the visible order context. */
  inboundOrderType?: string | null;
  onBack: () => void;
  onEditStage: (stage: Exclude<DesignStudioStageId, "payment">) => void;
  survivorSummary?: FutureDesignStudioSummary | null;
  removalTargets?: readonly FutureGarmentRemovalTarget[];
  onRequestGarmentRemoval?: (
    target: FutureGarmentRemovalTarget,
    trigger: HTMLButtonElement,
  ) => void;
  onPay?: () => void;
  onParkCompleteOrder?: () => void;
  /** Closed community batches cannot be paid or bagged. */
  communityBatchClosed?: boolean;
  /**
   * The order's community batch is still being checked (batch list loading).
   * PAY and Add to cart wait quietly; no closed message is shown.
   */
  communityBatchChecking?: boolean;
  parkCompleteOrderStatus?: "idle" | "added" | "already_present";
  onStartAnotherOrder?: () => void;
  /** Draft-only; omit after payment is confirmed. */
  onRequestCancelOrder?: () => void;
  onRetryPaymentRecord?: () => void;
  onViewDashboard?: () => void;
  /** Opens the login screen when a guest presses PAY and must sign in first. */
  onSignInToPay?: () => void;
  /** Starting radio. Customers begin on card; tests pass ideal or klarna. */
  initialPaymentMethod?: FutureOrderV2PaymentMethod;
  /**
   * The wearers' current AI previews, before payment only (thumbnails /
   * out-of-date notes). Passed only when at least one wearer has one.
   */
  aiTryOnOrderPreviews?: ReactNode;
}

const moneyFromCents = (amountCents: number): string =>
  `${PRICING_CURRENCY_SYMBOL}${(amountCents / 100).toFixed(2)}`;

const PendingAmount = () => (
  <span className="font-sans text-xs font-semibold text-heritage-ink/55">
    Pending
  </span>
);

const defaultOrderContext: CustomerOrderContextPresentation = {
  kind: "individual",
  studioLabel: "Individual Order",
  detailsOrderType: "Individual Order",
  batchName: null,
  role: null,
};

const isV2PaymentReviewCandidate = (
  candidate: FuturePaymentReviewCandidate | null,
): candidate is FutureOrderCandidateV2 => candidate?.schemaVersion === 2;

const EditButton = ({
  label,
  onClick,
  mobileLink = false,
}: {
  label: string;
  onClick: () => void;
  /** Phones: a small pencil "Edit" link instead of a full-width button. */
  mobileLink?: boolean;
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    data-payment-review-edit-link={mobileLink ? "true" : undefined}
    className={`inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-heritage-green/20 px-3 text-[10px] font-bold uppercase tracking-wider text-heritage-green transition hover:bg-heritage-green hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2 sm:w-auto${
      mobileLink
        ? " max-sm:w-auto max-sm:gap-1 max-sm:border-transparent max-sm:px-1.5 max-sm:text-xs max-sm:normal-case max-sm:tracking-normal max-sm:underline max-sm:underline-offset-2 max-sm:hover:bg-transparent max-sm:hover:text-heritage-gold"
        : ""
    }`}
  >
    <Pencil aria-hidden="true" size={13} />
    {mobileLink ? (
      <>
        <span className="max-sm:hidden">{label}</span>
        <span aria-hidden="true" className="sm:hidden">Edit</span>
      </>
    ) : (
      label
    )}
  </button>
);

const GarmentRemovalAction = ({
  target,
  originStage,
  reasonId,
  onRequest,
}: {
  target: FutureGarmentRemovalTarget;
  originStage: "payment";
  reasonId: string;
  onRequest?: DormantFuturePaymentReviewStepProps["onRequestGarmentRemoval"];
}) => {
  const [reasonRevealed, setReasonRevealed] = useState(false);
  return (
  <div className="min-w-0 max-sm:flex max-sm:flex-col max-sm:items-end sm:text-right">
    <button
      type="button"
      aria-disabled={!target.canRequestRemoval || undefined}
      title={target.disabledReason ?? undefined}
      aria-label={target.accessibleName}
      aria-describedby={target.disabledReason ? reasonId : undefined}
      data-garment-removal-button={target.garmentKey}
      data-garment-removal-origin-stage={originStage}
      onClick={(event) => {
        event.stopPropagation();
        if (!target.canRequestRemoval) {
          setReasonRevealed(true);
          return;
        }
        onRequest?.(target, event.currentTarget);
      }}
      className={`inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-red-200 px-3 text-xs font-bold text-red-700 transition hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto max-sm:size-11 max-sm:border-transparent max-sm:px-0 ${BLOCKED_GARMENT_REMOVAL_BUTTON_CLASS}`}
    >
      <Trash2 aria-hidden="true" size={15} />
      <span className="max-sm:sr-only">Remove</span>
    </button>
    <BlockedGarmentRemovalReason
      id={reasonId}
      reason={target.disabledReason}
      revealed={reasonRevealed}
      className="mt-2 break-words text-left text-xs leading-relaxed text-heritage-ink/65 max-sm:max-w-40 max-sm:text-right sm:max-w-56 sm:text-right"
    />
  </div>
  );
};

const ReviewSection = ({
  title,
  description,
  editLabel,
  onEdit,
  removalHeadingMarker,
  compact = false,
  children,
}: {
  title: string;
  description?: string;
  editLabel?: string;
  onEdit?: () => void;
  removalHeadingMarker?: string;
  compact?: boolean;
  children: ReactNode;
}) => (
  <section
    className={`min-w-0 rounded-2xl border border-heritage-gold/20 bg-white shadow-sm ${
      compact ? "p-4 sm:p-5" : "p-5 sm:p-6"
    }`}
  >
    <div
      className={`grid min-w-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start ${
        compact ? "gap-2" : "gap-3"
      }`}
    >
      <div className="min-w-0">
        <h3
          tabIndex={removalHeadingMarker ? -1 : undefined}
          data-garment-removal-list-heading={removalHeadingMarker}
          className={`break-words font-serif font-bold text-heritage-green outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2 ${
            compact ? "text-base" : "text-lg"
          }`}
        >
          {title}
        </h3>
        {description && (
          <p className="mt-1 break-words text-xs leading-relaxed text-heritage-ink/60">
            {description}
          </p>
        )}
      </div>
      {editLabel && onEdit && <EditButton label={editLabel} onClick={onEdit} />}
    </div>
    <div className={`min-w-0 ${compact ? "mt-3" : "mt-4"}`}>{children}</div>
  </section>
);

const CandidateAttention = ({
  result,
  onEditStage,
}: {
  result: FuturePaymentReviewResult;
  onEditStage: DormantFuturePaymentReviewStepProps["onEditStage"];
}) => {
  const blockers = getFuturePaymentReviewContentBlockers(result);
  if (blockers.length === 0) return null;
  const firstBlocker = blockers[0];
  const editStage = getFuturePaymentReviewEditStage(firstBlocker);
  return (
    <DesignStudioStepGuide
      title="Your order needs attention"
      titleAs="h2"
      titleId="future-order-attention-title"
      titleClassName="font-serif text-xl"
    >
      <p className="mt-1 break-words text-sm leading-relaxed text-heritage-ink/70">
        {firstBlocker.message}
      </p>
      {editStage && (
        <div className="mt-3">
          <EditButton
            label={getFuturePaymentReviewEditLabel(editStage)}
            onClick={() => onEditStage(editStage)}
          />
        </div>
      )}
      {blockers.length > 1 && (
        <ul className="mt-4 space-y-2 border-t border-heritage-gold/20 pt-4 text-sm text-heritage-ink/65">
          {blockers.slice(1).map((blocker) => (
            <li
              key={`${blocker.stage}:${blocker.code}:${blocker.garmentKey || ""}:${blocker.allocationId || ""}`}
              className="break-words"
            >
              {blocker.message}
            </li>
          ))}
        </ul>
      )}
    </DesignStudioStepGuide>
  );
};

const GarmentReview = ({
  candidate,
  onEditStage,
  removalTargets,
  onRequestGarmentRemoval,
}: {
  candidate: FuturePaymentReviewCandidate;
  onEditStage: DormantFuturePaymentReviewStepProps["onEditStage"];
  removalTargets: readonly FutureGarmentRemovalTarget[];
  onRequestGarmentRemoval?: DormantFuturePaymentReviewStepProps["onRequestGarmentRemoval"];
}) => {
  const garments = getFuturePaymentReviewGarments(candidate);
  return (
    <ReviewSection
      title="Garments"
      description="Each physical garment, fabric assignment, and Custom Detail remains listed."
      editLabel="Edit Garments"
      onEdit={() => onEditStage("garment_type")}
      removalHeadingMarker="payment"
      compact
    >
      <div className="grid min-w-0 gap-3">
        {garments.map(({ garment, fabricAllocations, customDetails }, index) => {
          const constructionIsLong =
            garment.construction.length > PAYMENT_REVIEW_LONG_LIST_THRESHOLD;
          const customDetailsAreLong =
            customDetails.length > PAYMENT_REVIEW_LONG_LIST_THRESHOLD;
          const constructionTotalRepeatsSingleLine =
            garment.construction.length === 1 &&
            garment.constructionTotalCents !== null &&
            garment.constructionTotalCents === garment.construction[0].priceCents;
          const constructionTotalRow = (
                <div
                  data-construction-total-repeats-single-line={constructionTotalRepeatsSingleLine ? "true" : undefined}
                  className={`flex min-w-0 flex-wrap justify-between gap-2 border-t border-heritage-green/10 pt-1.5${constructionTotalRepeatsSingleLine ? " max-sm:hidden" : ""}`}
                >
                  <dt className="font-bold text-heritage-green">Construction total</dt>
                  <dd className="min-w-0 max-w-full break-words text-right font-mono font-bold text-heritage-green">
                    {garment.constructionTotalCents === null ? (
                      <PendingAmount />
                    ) : (
                      moneyFromCents(garment.constructionTotalCents)
                    )}
                  </dd>
                </div>
          );
          const removalTarget = removalTargets.find(
            (target) => target.garmentKey === garment.garmentKey,
          );
          const reasonId = `payment-removal-reason-${index}`;
          return (
            <article
              key={garment.garmentKey}
              className="min-w-0 rounded-xl border border-heritage-green/15 bg-heritage-cream/20 p-3 sm:p-4"
              data-garment-removal-row={garment.garmentKey}
            >
              <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <Shirt aria-hidden="true" className="shrink-0 text-heritage-gold" size={18} />
                  <h4
                    tabIndex={-1}
                    data-garment-removal-row-heading={garment.garmentKey}
                    className="min-w-0 break-words font-serif text-base font-bold text-heritage-green outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
                  >
                    {formatCustomDetailsGarmentLabel(garment.label)}
                  </h4>
                  <span className="shrink-0 rounded-full border border-heritage-gold/25 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-heritage-gold">
                    {garment.role}
                  </span>
                </div>
                {removalTarget && (
                  <GarmentRemovalAction
                    target={removalTarget}
                    originStage="payment"
                    reasonId={reasonId}
                    onRequest={onRequestGarmentRemoval}
                  />
                )}
              </div>
            {garment.physicalComponents.length > 1 && (
              <div className="mt-2 rounded-lg bg-white/80 p-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-heritage-ink/55">
                  Garment components
                </p>
                <ul className="mt-1 space-y-0.5 text-sm text-heritage-ink/70">
                  {garment.physicalComponents.map((component) => (
                    <li key={component.garmentKey} className="break-words">
                      {component.label}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-3 min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-heritage-ink/55">
                Construction
              </p>
              <PaymentReviewMaybeDisclosure
                collapse={constructionIsLong}
                id={`construction-${garment.garmentKey}`}
                showLabel={`Show all ${garment.construction.length} construction lines`}
                hideLabel="Hide construction lines"
                className="mt-1"
              >
              <dl className={constructionIsLong ? "space-y-1.5 text-sm" : "mt-1 space-y-1.5 text-sm"}>
                {garment.construction.map((component) => (
                  <div
                    key={component.componentKey}
                    className="flex min-w-0 flex-wrap justify-between gap-2"
                  >
                    <dt className="min-w-0 break-words text-heritage-ink/70">
                      {component.label}
                    </dt>
                    <dd className="min-w-0 max-w-full break-words text-right font-mono font-bold text-heritage-green">
                      {moneyFromCents(component.priceCents)}
                    </dd>
                  </div>
                ))}
                {constructionIsLong ? null : constructionTotalRow}
              </dl>
              </PaymentReviewMaybeDisclosure>
              {constructionIsLong ? (
                <dl className="mt-1.5 text-sm">{constructionTotalRow}</dl>
              ) : null}
            </div>

            <div className="mt-3 rounded-lg border border-heritage-gold/15 bg-white p-2.5 max-sm:rounded-none max-sm:border-x-0 max-sm:border-b-0 max-sm:border-heritage-green/10 max-sm:bg-transparent max-sm:px-0 max-sm:pb-0 max-sm:pt-3">
              <div className="flex min-w-0 flex-col gap-2 max-sm:flex-row max-sm:items-start max-sm:justify-between sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-heritage-ink/55">
                    Assigned fabric
                  </p>
                  {fabricAllocations.length > 0 ? (
                    <ul className="mt-1 space-y-1">
                      {fabricAllocations.map((allocation) => (
                        <li key={allocation.allocationId} className="min-w-0">
                          <p className="break-words text-sm font-bold text-heritage-green">
                            {allocation.fabricName}
                          </p>
                          <p className="break-words font-mono text-xs text-heritage-ink/55">
                            {allocation.fabricCode} | Quantity 1 | {formatCustomerFacingFabricCapacityAmount(allocation.capacityUnits)} capacity {formatCustomerFacingFabricCapacityNoun(allocation.capacityUnits)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-sm text-heritage-ink/60">Fabric assignment pending.</p>
                  )}
                </div>
                <EditButton
                  label={`Edit ${formatCustomDetailsGarmentLabel(garment.label)} fabric`}
                  onClick={() => onEditStage("fabric")}
                  mobileLink
                />
              </div>
            </div>

            <div className="mt-3 min-w-0 max-sm:border-t max-sm:border-heritage-green/10 max-sm:pt-3">
              <div className="flex min-w-0 flex-col gap-2 max-sm:flex-row max-sm:items-center max-sm:justify-between sm:flex-row sm:items-start sm:justify-between">
                <p className="text-[10px] font-bold uppercase tracking-wider text-heritage-ink/55">
                  Custom Details
                </p>
                <EditButton
                  label={`Edit ${formatCustomDetailsGarmentLabel(garment.label)} Custom Details`}
                  onClick={() => onEditStage("custom_details")}
                  mobileLink
                />
              </div>
              {customDetails.length === 0 ? (
                <p className="mt-1 text-sm text-heritage-ink/60">No optional details selected.</p>
              ) : (
                <PaymentReviewMaybeDisclosure
                  collapse={customDetailsAreLong}
                  id={`custom-details-${garment.garmentKey}`}
                  showLabel={`Show all ${customDetails.length} Custom Details`}
                  hideLabel="Hide Custom Details"
                  className="mt-2"
                >
                <ul className={`${customDetailsAreLong ? "space-y-2" : "mt-2 space-y-2"} max-sm:space-y-0 max-sm:divide-y max-sm:divide-heritage-green/10`}>
                  {customDetails.map((detail) => (
                    <li
                      key={detail.occurrenceKey}
                      className="min-w-0 rounded-lg bg-white/80 p-2.5 max-sm:rounded-none max-sm:bg-transparent max-sm:px-0 max-sm:py-2"
                    >
                      <div className="flex min-w-0 flex-wrap justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-words text-sm font-bold text-heritage-green">
                            {detail.optionLabel}
                          </p>
                          <p className="mt-0.5 break-words text-xs text-heritage-ink/55">
                            {formatSavedNikkaDisplayText(detail.selectionGroupTitle)}
                          </p>
                        </div>
                        <span className="min-w-0 max-w-full break-words text-right font-mono text-sm font-bold text-heritage-green">
                          {detail.priceStatus === "evaluation_required" ? (
                            <span className="font-sans text-xs text-heritage-gold">
                              Price requires evaluation.
                            </span>
                          ) : detail.priceCents === null ? (
                            <PendingAmount />
                          ) : (
                            moneyFromCents(detail.priceCents)
                          )}
                        </span>
                      </div>
                      {detail.personalizedText && (
                        <div className="mt-1.5 rounded-lg border border-heritage-gold/15 bg-heritage-cream/30 p-2">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-heritage-ink/50">
                            Personalized requirement
                          </p>
                          <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-heritage-ink/70">
                            {detail.personalizedText}
                          </p>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
                </PaymentReviewMaybeDisclosure>
              )}
            </div>
            </article>
          );
        })}
      </div>
    </ReviewSection>
  );
};

const RetainedGarmentReview = ({
  summary,
  removalTargets,
  onEditStage,
  onRequestGarmentRemoval,
}: {
  summary: FutureDesignStudioSummary;
  removalTargets: readonly FutureGarmentRemovalTarget[];
  onEditStage: DormantFuturePaymentReviewStepProps["onEditStage"];
  onRequestGarmentRemoval?: DormantFuturePaymentReviewStepProps["onRequestGarmentRemoval"];
}) => (
  <ReviewSection
    title="Garments"
    description="Your surviving garments remain visible while the updated order is reviewed."
    editLabel="Edit Garments"
    onEdit={() => onEditStage("garment_type")}
    removalHeadingMarker="payment"
    compact
  >
    <div className="grid min-w-0 gap-3 lg:grid-cols-2">
      {summary.garmentSummary.map((garment, index) => {
        const removalTarget = removalTargets.find(
          (target) => target.garmentKey === garment.garmentKey,
        );
        const fabricAllocations = summary.fabricSummary.filter((allocation) =>
          allocation.garments.some(
            (assigned) => assigned.garmentKey === garment.garmentKey,
          ),
        );
        const customDetails = summary.customDetailsSummary.find(
          (group) => group.garmentKey === garment.garmentKey,
        )?.occurrences || [];
        const reasonId = `payment-retained-removal-reason-${index}`;
        return (
          <article
            key={garment.garmentKey}
            data-retained-payment-garment="true"
            data-garment-removal-row={garment.garmentKey}
            className="min-w-0 rounded-xl border border-heritage-green/15 bg-heritage-cream/20 p-3 sm:p-4"
          >
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Shirt
                  aria-hidden="true"
                  className="shrink-0 text-heritage-gold"
                  size={18}
                />
                <h4
                  tabIndex={-1}
                  data-garment-removal-row-heading={garment.garmentKey}
                  className="min-w-0 break-words font-serif text-base font-bold text-heritage-green outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
                >
                  {formatCustomDetailsGarmentLabel(garment.label)}
                </h4>
                <span className="shrink-0 rounded-full border border-heritage-gold/25 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-heritage-gold">
                  {garment.role}
                </span>
              </div>
              {removalTarget && (
                <GarmentRemovalAction
                  target={removalTarget}
                  originStage="payment"
                  reasonId={reasonId}
                  onRequest={onRequestGarmentRemoval}
                />
              )}
            </div>

            <dl className="mt-3 space-y-1.5 text-sm">
              {garment.construction.map((component) => (
                <div
                  key={component.componentKey}
                  className="flex min-w-0 flex-wrap justify-between gap-2"
                >
                  <dt className="min-w-0 break-words text-heritage-ink/70">
                    {component.label}
                  </dt>
                  <dd className="shrink-0 font-mono font-bold text-heritage-green">
                    {moneyFromCents(component.priceCents)}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-3 rounded-lg border border-heritage-gold/15 bg-white p-2.5 max-sm:rounded-none max-sm:border-x-0 max-sm:border-b-0 max-sm:border-heritage-green/10 max-sm:bg-transparent max-sm:px-0 max-sm:pb-0 max-sm:pt-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-heritage-ink/55">
                Assigned fabric
              </p>
              {fabricAllocations.length > 0 ? (
                <ul className="mt-1 space-y-1">
                  {fabricAllocations.map((allocation) => (
                    <li key={allocation.allocationId} className="min-w-0">
                      <p className="break-words text-sm font-bold text-heritage-green">
                        {allocation.fabricName}
                      </p>
                      <p className="break-words font-mono text-xs text-heritage-ink/55">
                        {allocation.fabricCode}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-heritage-ink/60">
                  Fabric assignment needs review.
                </p>
              )}
            </div>

            <div className="mt-3 min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-heritage-ink/55">
                Custom Details
              </p>
              {customDetails.length > 0 ? (
                <ul className="mt-1 space-y-1.5">
                  {customDetails.map((detail) => (
                    <li
                      key={detail.occurrenceKey}
                      className="flex min-w-0 flex-wrap justify-between gap-2 rounded-lg bg-white/80 p-2.5 text-sm"
                    >
                      <span className="min-w-0 break-words text-heritage-ink/70">
                        {detail.optionLabel}
                      </span>
                      <span className="shrink-0 font-mono font-bold text-heritage-green">
                        {detail.priceStatus === "evaluation_required"
                          ? "Price requires evaluation"
                          : detail.priceCents === null
                            ? "Price unavailable"
                            : detail.priceCents === 0
                              ? "Included"
                              : moneyFromCents(detail.priceCents)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-heritage-ink/60">
                  No optional details selected.
                </p>
              )}
            </div>
          </article>
        );
      })}
    </div>
  </ReviewSection>
);

export const DormantFuturePaymentReviewStep = ({
  result,
  orderContext = defaultOrderContext,
  inboundOrderType = null,
  onBack,
  onEditStage,
  survivorSummary = null,
  removalTargets = [],
  aiTryOnOrderPreviews = null,
  onRequestGarmentRemoval,
  onPay,
  onParkCompleteOrder,
  communityBatchClosed = false,
  communityBatchChecking = false,
  parkCompleteOrderStatus = "idle",
  onStartAnotherOrder,
  onRequestCancelOrder,
  onRetryPaymentRecord,
  onViewDashboard,
  onSignInToPay,
  initialPaymentMethod = "card",
}: DormantFuturePaymentReviewStepProps) => {
  const candidate = result.candidate;
  const reviewStageOpen = isFuturePaymentReviewStageUnlocked(result);
  const awaitingPersonalizedEvaluation = Boolean(
    candidate &&
      reviewStageOpen &&
      isAwaitingPersonalizedPriceEvaluation(candidate),
  );
  const measurementGroups = candidate
    ? getFuturePaymentReviewMeasurementGroups(candidate, {
        plainPersonGarmentLabels: true,
      })
    : [];
  const measurementWearerSections = candidate
    ? getFuturePaymentReviewWearerMeasurementSections(candidate, {
        plainPersonGarmentLabels: true,
      })
    : [];
  const onsiteWearers = candidate
    ? getFuturePaymentReviewOnsiteWearers(candidate, {
        plainPersonGarmentLabels: true,
      })
    : [];
  const measurementCount = measurementGroups.reduce(
    (count, group) => count + group.items.length,
    0,
  );
  const pricingRows = candidate
    ? getFuturePaymentReviewPricingRows(candidate.pricing, {
        orderType:
          inboundOrderType ??
          (orderContext.kind === "individual"
            ? "Individual"
            : orderContext.kind === "community"
              ? "Community"
              : orderContext.role === "Member"
                ? "Group Member"
                : "Group Organizer"),
        physicalGarmentCount: candidate.garments.length,
        fulfilmentMethod: candidate.shipping.state.fulfilmentMethod,
      })
    : [];
  const shippingCustomer = candidate?.shipping.state.customerInformation;
  const shippingAddress = shippingCustomer?.deliveryAddress;
  const garmentLabelByKey = new Map(
    candidate?.garments.map((garment) => [garment.garmentKey, garment.label]) ||
      [],
  );
  const isDelivery =
    candidate?.shipping.state.fulfilmentMethod === "destination_delivery";
  const preparation: FutureOrderV2PreparationPresentation | null =
    "preparation" in result ? result.preparation : null;
  const preparationIsPending = preparation?.status === "preparing";
  const preparationIsComplete = preparation?.status === "prepared";
  const payment: FutureOrderV2PaymentPresentation | null =
    "payment" in result ? result.payment : null;
  const paymentIsProcessing =
    payment?.status === "processing" || payment?.status === "redirecting";
  // Before payment only: after payment the session previews are retired.
  const showAiTryOnPreviews = Boolean(aiTryOnOrderPreviews) && payment?.status !== "confirmed";
  const paymentIsAuthorized = payment?.status === "authorized";
  const paymentIsRecording =
    payment?.status === "authorized" && Boolean(payment.recording);
  const v2Payable = isV2PaymentReviewCandidate(candidate) && Boolean(onPay);
  const payIsBusy = preparationIsPending || paymentIsProcessing;
  const reviewedTotalCents =
    candidate?.pricing.status === "exact" ? candidate.pricing.exactTotalCents : null;
  const personalizedBaseCents =
    candidate && isV2PaymentReviewCandidate(candidate)
      ? readFutureOrderV2ChargeableCents(candidate, null)
      : null;
  const payableNowCents =
    reviewedTotalCents ??
    (awaitingPersonalizedEvaluation ? personalizedBaseCents : null);
  const canSettleReviewedOrder =
    reviewStageOpen &&
    payableNowCents !== null &&
    (candidate?.contentStatus === "reviewable" || awaitingPersonalizedEvaluation);
  const [stripePaymentReady, setStripePaymentReady] = useState(false);
  const [paymentMethod, setPaymentMethod] =
    useState<FutureOrderV2PaymentMethod>(initialPaymentMethod);
  const redirectingMessage = futureOrderV2RedirectingMessage(paymentMethod);
  const redirectingPayLabel = futureOrderV2RedirectingPayLabel(paymentMethod);
  const payLabel = preparationIsPending
    ? "Saving your order..."
    : paymentIsProcessing
      ? "Processing payment..."
      : payableNowCents === null
        ? "Pay"
        : `Pay ${moneyFromCents(payableNowCents)}`;
  const garmentPictures = getFuturePaymentReviewGarmentPictures(
    candidate,
    survivorSummary,
  );
  const totalLabel =
    awaitingPersonalizedEvaluation && payableNowCents !== null
      ? "Total today"
      : "Total";
  const totalText =
    candidate?.pricing.status === "exact" &&
    candidate.pricing.exactTotalCents !== null
      ? moneyFromCents(candidate.pricing.exactTotalCents)
      : awaitingPersonalizedEvaluation && payableNowCents !== null
        ? moneyFromCents(payableNowCents)
        : null;
  const confirmedHeadingRef = useRef<HTMLHeadingElement>(null);
  const paymentIsConfirmed = payment?.status === "confirmed";
  useEffect(() => {
    if (paymentIsConfirmed) confirmedHeadingRef.current?.focus();
  }, [paymentIsConfirmed]);
  const showStickyPayBar =
    v2Payable &&
    payableNowCents !== null &&
    totalText !== null &&
    !communityBatchClosed &&
    !paymentIsConfirmed &&
    !paymentIsAuthorized &&
    payment?.status !== "redirecting";
  const preparationMessage =
    payment?.status === "authorized"
      ? payment.recordError
        ? payment.recordError
        : payment.recording
          ? "Payment received. Saving it to your order..."
          : `Payment received. Reference: ${payment.providerTransactionReference}.`
      : payment?.status === "redirecting"
        ? redirectingMessage
      : payment?.status === "processing"
        ? "Processing your payment..."
        : preparationIsPending
            ? "Saving your order..."
            : preparation?.status === "authentication_required" ||
                preparation?.status === "error"
              ? preparation.message
              : v2Payable
                ? FUTURE_ORDER_V2_PAY_READY_MESSAGE
                : preparationIsComplete
                  ? FUTURE_ORDER_V2_PAYMENT_READY_MESSAGE
                  : FUTURE_ORDER_V2_PERSISTENCE_PENDING_MESSAGE;

  return (
    <main
      aria-labelledby="future-payment-review-title"
      data-stage-id="payment"
      data-candidate-status={result.status}
      className="mx-auto min-w-0 max-w-6xl space-y-5 font-sans [overflow-wrap:anywhere]"
    >
      <header className="min-w-0 rounded-3xl border border-heritage-gold/25 bg-white p-5 shadow-sm sm:p-7">
        <DesignStudioStepActions
          slot="header"
          backDestination="Delivery & Pickup"
          onBack={onBack}
          className="mb-5"
        />
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-heritage-gold">
            {formatDesignStudioStepCounter("payment")}
          </p>
          <span className="rounded-full border border-heritage-green/15 bg-heritage-green/5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-heritage-green">
            1 Design
          </span>
        </div>
        <h1
          id="future-payment-review-title"
          className="mt-2 break-words font-serif text-2xl font-bold text-heritage-green sm:text-3xl"
        >
          Order Review &amp; Payment
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-heritage-ink/70">
          Review your selections and totals before payment.
        </p>
        {onRequestCancelOrder ? (
          <div className="mt-4">
            <button
              type="button"
              onClick={onRequestCancelOrder}
              data-payment-review-cancel-order="true"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-red-200 px-4 text-xs font-bold uppercase tracking-wider text-red-700 transition hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
            >
              Cancel Order
            </button>
          </div>
        ) : null}
      </header>

      <OrderContextDetails context={orderContext} />

      <div
        role="status"
        aria-live="polite"
        className={`min-w-0 rounded-2xl border p-4 sm:p-5 ${
          canSettleReviewedOrder
            ? "border-heritage-green/20 bg-heritage-green/5"
            : "border-heritage-gold/35 bg-heritage-gold/8"
        }`}
      >
        <div className="flex min-w-0 items-start gap-3">
          {canSettleReviewedOrder ? (
            <CheckCircle2
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-heritage-green"
              size={20}
            />
          ) : (
            <AlertTriangle
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-heritage-gold"
              size={20}
            />
          )}
          <div className="min-w-0">
            <h2 className="font-serif text-lg font-bold text-heritage-green">
              {canSettleReviewedOrder || awaitingPersonalizedEvaluation
                ? "Your order review is ready"
                : "Review is currently locked"}
            </h2>
            <p className="mt-1 break-words text-sm leading-relaxed text-heritage-ink/70">
              {awaitingPersonalizedEvaluation
                ? PERSONALIZED_BASE_PAYMENT_NOTICE
                : canSettleReviewedOrder
                  ? "Your selections and authoritative total are ready to review."
                  : "Complete the highlighted requirement before opening this stage through normal navigation."}
            </p>
          </div>
        </div>
      </div>

      <CandidateAttention result={result} onEditStage={onEditStage} />

      <div
        data-payment-review-layout
        className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(340px,420px)] lg:items-start"
      >
      <div data-payment-review-details className="min-w-0 space-y-5">
      <PaymentReviewGarmentPictures pictures={garmentPictures} />

      {!candidate && survivorSummary && (
        <RetainedGarmentReview
          summary={survivorSummary}
          removalTargets={removalTargets}
          onEditStage={onEditStage}
          onRequestGarmentRemoval={onRequestGarmentRemoval}
        />
      )}

      {candidate && (
        <>
          <ReviewSection
            title="Your Order"
            description="One active future Design Studio configuration."
            editLabel="Edit Design Style"
            onEdit={() => onEditStage("design_style")}
            compact
          >
            {isV2PaymentReviewCandidate(candidate) ? (
              <ul className="divide-y divide-heritage-green/10 overflow-hidden rounded-xl border border-heritage-green/12 bg-heritage-cream/20">
                {candidate.occurrenceStyleSnapshots.map((snapshot) => (
                  <li
                    key={snapshot.occurrence.occurrenceToken}
                    data-occurrence-style-snapshot={snapshot.occurrence.garmentKey}
                    className="grid min-w-0 gap-x-4 gap-y-1 px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
                  >
                    <div className="min-w-0">
                      <p className="break-words text-sm font-bold text-heritage-green">
                        {formatCustomDetailsGarmentLabel(snapshot.occurrence.label)}
                      </p>
                      <p className="break-words text-xs text-heritage-ink/60">
                        {snapshot.sourceKind === "catalogue"
                          ? snapshot.catalogue
                            ? `Catalogue style · Eligibility revision ${snapshot.catalogue.eligibilityRevision}`
                            : "Catalogue style"
                          : "Confirmed uploaded design"}
                      </p>
                    </div>
                    <p className="min-w-0 break-words text-sm font-semibold text-heritage-green sm:text-right">
                      {snapshot.sourceKind === "catalogue"
                        ? snapshot.catalogue?.name
                          ? formatCustomerVisibleKaftanText(snapshot.catalogue.name)
                          : undefined
                        : snapshot.uploaded?.displayLabel
                          ? formatCustomerVisibleKaftanText(snapshot.uploaded.displayLabel)
                          : undefined}
                    </p>
                  </li>
                ))}
              </ul>
            ) : candidate.design ? (
              <div className="grid min-w-0 grid-cols-[64px_minmax(0,1fr)] gap-3 sm:grid-cols-[80px_minmax(0,1fr)] sm:items-center">
                <div className="aspect-[4/5] overflow-hidden rounded-lg bg-heritage-cream/35">
                  {candidate.design.image ? (
                    <img
                      src={candidate.design.image}
                      alt={`${formatCustomerVisibleKaftanText(candidate.design.name)} design`}
                      className="h-full w-full object-contain"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="flex h-full items-center justify-center p-3 text-center text-xs text-heritage-ink/45">
                      Design image unavailable
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-heritage-gold">
                    Design Style
                  </p>
                  <h2 className="mt-1 break-words font-serif text-lg font-bold text-heritage-green">
                    {formatCustomerVisibleKaftanText(candidate.design.name)}
                  </h2>
                  <p className="mt-1 break-words text-sm text-heritage-ink/70">
                    {candidate.design.compositionLabel}
                  </p>
                  <p className="mt-1 text-xs capitalize text-heritage-ink/55">
                    For: {candidate.design.demographic}
                  </p>
                  <p className="mt-1 break-words text-xs text-heritage-ink/50">
                    Catalogue style
                  </p>
                  <p className="mt-1 text-xs font-semibold text-heritage-green">
                    Status: {getFuturePaymentReviewContentStatusLabel(candidate)}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-heritage-ink/65">Design Style needs review.</p>
            )}
          </ReviewSection>

          <GarmentReview
            candidate={candidate}
            onEditStage={onEditStage}
            removalTargets={removalTargets}
            onRequestGarmentRemoval={onRequestGarmentRemoval}
          />

          <ReviewSection
            title="Fabric selections"
            description="Each authoritative fabric allocation appears once."
            editLabel="Edit Fabrics"
            onEdit={() => onEditStage("fabric")}
          >
            <div className="grid min-w-0 gap-3 md:grid-cols-2">
              {candidate.fabricAllocations.map((allocation, index) => (
                <article
                  key={allocation.allocationId}
                  className="min-w-0 rounded-xl border border-heritage-green/12 bg-heritage-cream/20 p-4"
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-heritage-gold">
                    Fabric Selection {index + 1}
                  </p>
                  <h4 className="mt-1 break-words font-bold text-heritage-green">
                    {allocation.fabricName}
                  </h4>
                  <p className="mt-1 break-words font-mono text-xs text-heritage-ink/55">
                    {allocation.fabricCode}
                  </p>
                  <p className="mt-2 break-words text-xs text-heritage-ink/65">
                    Assigned to: {allocation.garmentAssignments.map(
                      (assignment) =>
                        formatCustomDetailsGarmentLabel(
                          garmentLabelByKey.get(assignment.garmentKey) ||
                            "Garment",
                        ),
                    ).join(", ")}
                  </p>
                  <dl className="mt-3 space-y-2 text-sm">
                    <div className="flex min-w-0 flex-wrap justify-between gap-2">
                      <dt>Quantity</dt>
                      <dd className="font-bold">1</dd>
                    </div>
                    <div className="flex min-w-0 flex-wrap justify-between gap-2">
                      <dt>Capacity</dt>
                      <dd className="font-bold">
                        {formatCustomerFacingFabricCapacityAmount(allocation.capacityUnits)} {formatCustomerFacingFabricCapacityNoun(allocation.capacityUnits)}
                      </dd>
                    </div>
                    <div className="flex min-w-0 flex-wrap justify-between gap-2">
                      <dt>Fabric</dt>
                      <dd className="font-bold text-heritage-green">Included</dd>
                    </div>
                  </dl>
                  <p className="mt-3 text-xs font-semibold capitalize text-heritage-ink/60">
                    Availability: {allocation.availability}
                  </p>
                </article>
              ))}
            </div>
          </ReviewSection>

          <ReviewSection
            title="AI Try-on"
            description={
              showAiTryOnPreviews
                ? AI_TRY_ON_ORDER_IMAGE_COPY.summarySectionWithImages
                : "Only the safe workflow status is shown."
            }
            editLabel="Edit AI Try-on"
            onEdit={() => onEditStage("try_on")}
          >
            <div className="flex min-w-0 items-start gap-3 rounded-xl bg-heritage-cream/20 p-4">
              <Sparkles aria-hidden="true" className="mt-0.5 shrink-0 text-heritage-gold" size={19} />
              <div className="min-w-0">
                <p className="font-bold text-heritage-green">
                  {getFuturePaymentReviewAiStatusLabel(candidate)}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-heritage-ink/60">
                  Your AI Try-on choice is recorded for this design.
                </p>
              </div>
            </div>
            {showAiTryOnPreviews ? aiTryOnOrderPreviews : null}
          </ReviewSection>

          <ReviewSection
            title="Measurements"
            description="Shared and garment-specific measurements use your preferred display unit."
            editLabel="Edit Measurements"
            onEdit={() => onEditStage("measurement")}
          >
            <div className="flex min-w-0 items-start gap-3 rounded-xl bg-heritage-cream/20 p-4">
              <Ruler aria-hidden="true" className="mt-0.5 shrink-0 text-heritage-gold" size={19} />
              <div className="min-w-0">
                {(() => {
                  const measurementHeader = getFuturePaymentReviewMeasurementHeader(
                    candidate.measurements,
                  );
                  if (measurementHeader.kind === "single") {
                    const isOnsiteRoute =
                      measurementHeader.routeLabel === MEASUREMENT_ONSITE_PHYSICAL_LABEL;
                    return (
                      <>
                        {measurementHeader.wearerLabel ? (
                          <p className="font-bold text-heritage-green">
                            {measurementHeader.wearerLabel}
                          </p>
                        ) : null}
                        <p className={`font-bold text-heritage-green ${isOnsiteRoute ? "" : "capitalize"}`}>
                          {isOnsiteRoute
                            ? measurementHeader.routeLabel
                            : `${measurementHeader.routeLabel} route`}
                        </p>
                        <p className="mt-1 text-xs text-heritage-ink/60">
                          Status: {measurementHeader.statusLabel}
                        </p>
                      </>
                    );
                  }
                  const wearerSectionById = new Map(
                    measurementWearerSections.map((section) => [section.wearerId, section]),
                  );
                  return (
                    <div className="space-y-2">
                      {measurementHeader.wearers.map((wearer) => {
                        const assignedGarmentLabels =
                          wearerSectionById.get(wearer.wearerId)?.assignedGarmentLabels || [];
                        const isOnsiteRoute =
                          wearer.routeLabel === MEASUREMENT_ONSITE_PHYSICAL_LABEL;
                        return (
                        <div key={wearer.wearerId}>
                          <p className="font-bold text-heritage-green">
                            {wearer.displayName}
                          </p>
                          {assignedGarmentLabels.length > 0 ? (
                            <p className="text-xs text-heritage-ink/75">
                              Garments: {assignedGarmentLabels.join(", ")}
                            </p>
                          ) : null}
                          <p className={`text-xs text-heritage-ink/70 ${isOnsiteRoute ? "font-semibold text-heritage-green" : "capitalize"}`}>
                            {isOnsiteRoute ? wearer.routeLabel : `${wearer.routeLabel} route`}
                          </p>
                          <p className="text-xs text-heritage-ink/60">
                            Status: {wearer.statusLabel}
                          </p>
                        </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>
            {onsiteWearers.length > 0 && (
              <div className="mt-3 space-y-3">
                {onsiteWearers.map((onsiteWearer) => (
                  <div
                    key={onsiteWearer.wearerId}
                    data-payment-review-measurement-onsite-info="true"
                    data-payment-review-measurement-onsite-wearer={onsiteWearer.wearerId}
                    className="rounded-xl border border-heritage-gold/35 bg-heritage-cream/30 p-3.5 sm:p-4"
                  >
                    <p className="text-xs font-bold uppercase tracking-wider text-heritage-gold">
                      {onsiteWearer.wearerLabel
                        ? `${onsiteWearer.wearerLabel} · ${MEASUREMENT_ONSITE_PHYSICAL_LABEL}`
                        : MEASUREMENT_ONSITE_PHYSICAL_LABEL}
                    </p>
                    <p className="mt-1 text-sm font-semibold leading-snug text-heritage-green">
                      {MEASUREMENT_ONSITE_BOOKING_INSTRUCTION}
                    </p>
                    {onsiteWearer.assignedGarmentLabels.length > 0 && (
                      <p
                        data-payment-review-measurement-onsite-garments={onsiteWearer.wearerId}
                        className="mt-1.5 text-xs font-medium text-heritage-ink/75"
                      >
                        Covered garments:{" "}
                        {onsiteWearer.assignedGarmentLabels
                          .map((label) => formatCustomDetailsGarmentLabel(label))
                          .join(", ")}
                      </p>
                    )}
                    <p className="mt-1 text-xs leading-relaxed text-heritage-ink/75">
                      {MEASUREMENT_ONSITE_BOOKING_REASON}
                    </p>
                    <div className="mt-2.5">
                      <a
                        href={FUTURE_PICKUP_ATELIER_WHATSAPP_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-payment-review-measurement-onsite-whatsapp="true"
                        className="inline-flex min-h-11 items-center justify-center rounded-xl bg-heritage-green px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-heritage-bronze focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
                      >
                        {MEASUREMENT_ONSITE_WHATSAPP_BUTTON_LABEL} ({FUTURE_PICKUP_ATELIER_PHONE_DISPLAY})
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {measurementGroups.length === 0 ? (
              onsiteWearers.length > 0 ? null : (
                <p className="mt-3 text-sm text-heritage-ink/60">
                  Measurement values are pending.
                </p>
              )
            ) : (
              <PaymentReviewDisclosure
                id="measurements"
                showLabel={`Show all ${measurementCount} measurements`}
                hideLabel="Hide measurements"
                className="mt-4"
              >
              {(() => {
                const renderMeasurementGroupCard = (
                  group: FuturePaymentReviewMeasurementGroup,
                  keyPrefix = "",
                  headingLevel: "h4" | "h5" = "h4",
                ) => {
                  const GroupHeading = headingLevel;
                  return (
                  <article
                    key={`${keyPrefix}${group.garmentKey ?? "shared"}:${group.title}`}
                    className="min-w-0 rounded-xl border border-heritage-green/12 p-4"
                  >
                    <GroupHeading className="break-words font-bold text-heritage-green">
                      {group.title}
                    </GroupHeading>
                    <dl className="mt-3 space-y-2 text-sm">
                      {group.items.map((item) => (
                        <div
                          key={item.measurementId}
                          className="flex min-w-0 flex-wrap items-center justify-between gap-2"
                        >
                          <dt className="min-w-0 break-words text-heritage-ink/70">
                            {item.label}
                            <span className="ml-1 text-[10px] text-heritage-ink/45">
                              ({item.provenanceLabel})
                            </span>
                          </dt>
                          <dd className="min-w-0 max-w-full text-right">
                            <DualUnitMeasurementPill
                              parts={item.formattedParts}
                              outsideUsualRange={item.outsideUsualRange}
                            />
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </article>
                  );
                };
                if (measurementWearerSections.length > 1) {
                  return (
                    <div className="space-y-4">
                      {measurementWearerSections.map((wearerSection) => (
                        <section
                          key={wearerSection.wearerId}
                          data-payment-review-measurement-wearer={wearerSection.wearerId}
                          className="min-w-0 rounded-xl border border-heritage-green/15 bg-heritage-cream/10 p-4"
                        >
                          <div className="mb-3 flex min-w-0 flex-wrap items-baseline justify-between gap-2">
                            <h4 className="font-serif text-base font-bold text-heritage-green">
                              {wearerSection.displayName}
                            </h4>
                            {wearerSection.assignedGarmentLabels.length > 0 ? (
                              <p
                                data-payment-review-measurement-wearer-garments={wearerSection.wearerId}
                                className="text-xs text-heritage-ink/70"
                              >
                                {wearerSection.assignedGarmentLabels.join(", ")}
                              </p>
                            ) : null}
                          </div>
                          {wearerSection.groups.length > 0 ? (
                            <div className="grid min-w-0 gap-4 md:grid-cols-2">
                              {wearerSection.groups.map((group) =>
                                renderMeasurementGroupCard(
                                  group,
                                  `${wearerSection.wearerId}:`,
                                  "h5",
                                ),
                              )}
                            </div>
                          ) : (
                            <p className="text-xs text-heritage-ink/70">
                              {wearerSection.routeLabel}: {MEASUREMENT_ONSITE_BOOKING_INSTRUCTION}
                            </p>
                          )}
                        </section>
                      ))}
                    </div>
                  );
                }
                return (
                  <div className="grid min-w-0 gap-4 md:grid-cols-2">
                    {measurementGroups.map((group) => renderMeasurementGroupCard(group))}
                  </div>
                );
              })()}
              </PaymentReviewDisclosure>
            )}
          </ReviewSection>

          <ReviewSection
            title="Delivery & Pickup"
            description="Contact and destination details are kept within this dedicated review section."
            editLabel="Edit Delivery & Pickup"
            onEdit={() => onEditStage("shipping")}
          >
            <div className="flex min-w-0 items-start gap-3 rounded-xl bg-heritage-green/5 p-4">
              <Truck aria-hidden="true" className="mt-0.5 shrink-0 text-heritage-green" size={19} />
              <div className="min-w-0">
                <p className="break-words font-bold text-heritage-green">
                  {candidate.shipping.state.fulfilmentMethod === "eindhoven_pickup"
                    ? "Pick Up in Eindhoven"
                    : candidate.shipping.state.fulfilmentMethod === "destination_delivery"
                      ? "Deliver to an Address"
                      : "Delivery method pending"}
                </p>
                <p className="mt-1 break-words text-xs text-heritage-ink/60">
                  {getFuturePaymentReviewShippingStatusLabel(candidate)}
                </p>
              </div>
            </div>
            {shippingCustomer && (
              <dl className="mt-4 grid min-w-0 gap-3 text-sm">
                <div className="min-w-0 rounded-xl border border-heritage-green/10 p-3">
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-heritage-ink/50">
                    {isDelivery ? "Destination" : "Pickup location"}
                  </dt>
                  <dd className="mt-1 break-words text-heritage-ink/70">
                    {isDelivery
                      ? [
                          shippingAddress?.addressLine1,
                          shippingAddress?.addressLine2,
                          shippingAddress?.city,
                          shippingAddress?.stateRegion,
                          shippingAddress?.postalCode,
                          shippingAddress?.countryCode ||
                            candidate.shipping.state.otherDestinationCountry,
                        ].filter(Boolean).join(", ") || "Address pending"
                      : candidate.shipping.state.pickupLocation.trim() ||
                        candidate.shipping.destinationLabel ||
                        "Pick Up in Eindhoven"}
                  </dd>
                  {isDelivery && candidate.shipping.destinationLabel && (
                    <dd className="mt-2 break-words text-xs text-heritage-ink/60">
                      Zone: {candidate.shipping.destinationLabel}
                    </dd>
                  )}
                  {isDelivery && candidate.shipping.parcelWeightKg !== null && (
                    <dd className="mt-1 break-words text-xs text-heritage-ink/60">
                      Estimated shipment weight: {candidate.shipping.parcelWeightKg.toFixed(1)} kg
                    </dd>
                  )}
                </div>
              </dl>
            )}
            {shippingCustomer && (
              <PaymentReviewDisclosure
                id="delivery-contact"
                showLabel={
                  shippingCustomer.comment
                    ? "Show contact details and comment"
                    : "Show contact details"
                }
                hideLabel="Hide contact details"
              >
                <dl className="grid min-w-0 gap-3 text-sm">
                <div className="min-w-0 rounded-xl border border-heritage-green/10 p-3">
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-heritage-ink/50">Contact</dt>
                  <dd className="mt-1 break-words font-semibold text-heritage-green">{shippingCustomer.fullName || "Pending"}</dd>
                  <dd className="break-words text-heritage-ink/65">{shippingCustomer.email || "Email pending"}</dd>
                  <dd className="break-words text-heritage-ink/65">{shippingCustomer.phone || "Phone pending"}</dd>
                </div>
                </dl>
                {shippingCustomer.comment && (
              <div className="mt-3 min-w-0 rounded-xl border border-heritage-gold/15 bg-heritage-cream/20 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-heritage-ink/50">Comment</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-heritage-ink/70">
                  {shippingCustomer.comment}
                </p>
              </div>
                )}
              </PaymentReviewDisclosure>
            )}
            <p className="mt-4 break-words text-sm font-semibold text-heritage-green">
              {pricingRows.some((row) => row.id === "lagos_eindhoven_included")
                ? "Lagos → Eindhoven shipping is added to the total."
                : "Standard Shipping to Eindhoven is included in Garment Construction."}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-heritage-ink/60">
              {candidate.shipping.quoteRequired
                ? "Custom shipping quote required. Shipping is not a final charge yet."
                : candidate.pricing.postEindhovenAdjustmentCents === null
                  ? "Shipping is still pending."
                  : candidate.shipping.state.fulfilmentMethod === "eindhoven_pickup"
                    ? "Pick up in Eindhoven adds no extra shipping charge."
                    : "Shipping is itemized once in the price breakdown below."}
            </p>
          </ReviewSection>

          <ReviewSection title="Price breakdown">
            <dl className="space-y-3 text-sm">
              {pricingRows.map((row) => (
                row.presentation === "supporting_note" ? (
                  <div
                    key={row.id}
                    id="garment-construction-included-note"
                    data-pricing-row={row.id}
                    className="-mt-1 border-b border-heritage-green/10 pb-3 text-xs leading-relaxed text-heritage-ink/60"
                  >
                    {row.label}
                  </div>
                ) : row.presentation === "included" ? (
                  <div
                    key={row.id}
                    data-pricing-row={row.id}
                    data-amount-cents={row.amountCents ?? undefined}
                    className="flex min-w-0 flex-wrap justify-between gap-2"
                  >
                    <dt className="min-w-0 break-words text-heritage-ink/70">{row.label}</dt>
                    <dd className="min-w-0 max-w-full break-words text-right font-mono font-medium text-heritage-green">
                      {row.amountCents === null ? <PendingAmount /> : moneyFromCents(row.amountCents)}
                    </dd>
                  </div>
                ) : (
                  <div
                    key={row.id}
                    data-pricing-row={row.id}
                    aria-describedby={
                      row.id === "garment_construction"
                        ? "garment-construction-included-note"
                        : undefined
                    }
                    className="flex min-w-0 flex-wrap justify-between gap-2"
                  >
                    <dt className="min-w-0 break-words text-heritage-ink/70">{row.label}</dt>
                    <dd className="min-w-0 max-w-full break-words text-right font-mono font-medium text-heritage-green">
                      {row.amountCents === null ? (
                        <PendingAmount />
                      ) : (
                        moneyFromCents(row.amountCents)
                      )}
                    </dd>
                    {row.note ? (
                      <p
                        data-pricing-row-note={row.id}
                        className="basis-full text-xs leading-relaxed text-heritage-ink/60"
                      >
                        {row.note}
                      </p>
                    ) : null}
                  </div>
                )
              ))}
              <div
                data-pricing-final-total
                className="flex min-w-0 flex-wrap justify-between gap-3 border-t-2 border-heritage-green/25 pt-4 text-base"
              >
                <dt className="font-bold uppercase tracking-wide text-heritage-green">
                  {awaitingPersonalizedEvaluation && payableNowCents !== null
                    ? "Total today"
                    : "Total"}
                </dt>
                <dd className="min-w-0 max-w-full break-words text-right font-mono text-xl font-bold text-heritage-green sm:text-2xl">
                  {candidate.pricing.status === "exact" &&
                  candidate.pricing.exactTotalCents !== null ? (
                    moneyFromCents(candidate.pricing.exactTotalCents)
                  ) : awaitingPersonalizedEvaluation && payableNowCents !== null ? (
                    moneyFromCents(payableNowCents)
                  ) : (
                    "Available after all prices are confirmed"
                  )}
                </dd>
              </div>
              {awaitingPersonalizedEvaluation && payableNowCents !== null ? (
                <p className="text-xs leading-relaxed text-heritage-ink/70">
                  {PERSONALIZED_BASE_PAYMENT_NOTICE}
                </p>
              ) : null}
            </dl>
          </ReviewSection>
        </>
      )}
      </div>

      <aside
        id={PAYMENT_REVIEW_PAY_PANEL_ID}
        aria-label="Order total and payment"
        data-payment-review-pay-column
        className="min-w-0 scroll-mt-24 space-y-4 lg:top-24 lg:[@media(min-height:760px)]:sticky"
      >
      {garmentPictures.length > 0 || totalText !== null ? (
        <div
          data-payment-review-order-card
          className="hidden min-w-0 rounded-2xl border border-heritage-gold/25 bg-white p-4 shadow-sm lg:block"
        >
          <p className="text-[10px] font-bold uppercase tracking-wider text-heritage-gold">
            Your order
          </p>
          <div className="mt-2">
            <PaymentReviewPictureStrip pictures={garmentPictures} />
          </div>
          <div
            data-payment-review-order-card-total
            className="mt-3 flex min-w-0 flex-wrap items-baseline justify-between gap-2 border-t border-heritage-green/15 pt-3"
          >
            <span className="text-xs font-bold uppercase tracking-wide text-heritage-green">
              {totalLabel}
            </span>
            <span className="min-w-0 break-words text-right font-mono text-xl font-bold text-heritage-green">
              {totalText ?? "Available after all prices are confirmed"}
            </span>
          </div>
        </div>
      ) : null}

      {payment?.status === "confirmed" && preparation?.status === "prepared" ? (
      <section
        aria-labelledby="future-order-confirmed-title"
        data-future-order-v2-confirmed
        className="min-w-0 rounded-2xl border border-heritage-gold/40 bg-heritage-green p-5 text-white shadow-sm sm:p-6"
      >
        <div className="flex min-w-0 items-start gap-3">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 shrink-0 text-heritage-gold" size={28} />
          <div className="min-w-0 flex-1">
            <h2
              id="future-order-confirmed-title"
              ref={confirmedHeadingRef}
              tabIndex={-1}
              className="font-serif text-2xl font-bold focus:outline-none"
            >
              Order confirmed
            </h2>
            <p role="status" className="mt-2 text-sm leading-relaxed text-white/85">
              Thank you. Your payment was received and your order has been saved.
            </p>
            <dl className="mt-4 grid min-w-0 gap-3 rounded-xl bg-white/10 p-4 text-sm sm:grid-cols-3">
              <div className="min-w-0">
                <dt className="text-[10px] font-bold uppercase tracking-wider text-white/60">Order ID</dt>
                <dd data-future-order-v2-confirmed-order-id className="mt-1 break-all font-mono font-semibold">
                  {preparation.orderId}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[10px] font-bold uppercase tracking-wider text-white/60">Amount paid</dt>
                <dd data-future-order-v2-confirmed-amount className="mt-1 font-mono text-lg font-bold text-heritage-gold">
                  {formatFutureOrderV2PaidAmount(payment.amountCents)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[10px] font-bold uppercase tracking-wider text-white/60">Payment reference</dt>
                <dd data-future-order-v2-confirmed-reference className="mt-1 break-all font-mono text-xs">
                  {payment.providerTransactionReference}
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-sm font-semibold text-heritage-gold">
              Test payment: no real money was charged.
            </p>
            <p className="mt-2 text-sm leading-relaxed text-white/80">
              What happens next: the atelier reviews your order and measurements, then contacts you about production and delivery. Keep your order ID for reference.
            </p>
            {onViewDashboard && (
              <button
                type="button"
                data-future-order-v2-view-dashboard
                onClick={onViewDashboard}
                className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-heritage-gold px-5 py-2 text-xs font-bold uppercase tracking-wider text-heritage-green transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-heritage-green sm:w-auto"
              >
                Go to my dashboard
              </button>
            )}
            <div className="mt-5 text-heritage-ink" data-future-order-v2-confirmed-ai-preview>
              <AiTryOnOrderImagePanel orderId={preparation.orderId} variant="confirmation" />
            </div>
          </div>
        </div>
      </section>
      ) : (
      <section
        aria-labelledby="future-payment-unavailable-title"
        data-future-order-v2-prepared={preparation?.status}
        className="min-w-0 rounded-2xl border border-heritage-gold/30 bg-heritage-green p-5 text-white shadow-sm sm:p-6"
      >
        <div className="flex min-w-0 items-start gap-3 max-sm:block">
          <LockKeyhole aria-hidden="true" className="mt-0.5 shrink-0 text-heritage-gold max-sm:hidden" size={20} />
          <div className="min-w-0 flex-1">
            <h2
              id="future-payment-unavailable-title"
              className="font-serif text-xl font-bold max-sm:flex max-sm:items-center max-sm:gap-2"
            >
              <LockKeyhole aria-hidden="true" className="shrink-0 text-heritage-gold sm:hidden" size={18} />
              {paymentIsAuthorized
                ? "Payment received"
                : v2Payable
                  ? FUTURE_ORDER_V2_PAY_HEADING
                  : FUTURE_PAYMENT_UNAVAILABLE_MESSAGE}
            </h2>
            <p id="future-payment-pending-explanation" role="status" aria-atomic="true" className="mt-2 break-words text-sm leading-relaxed text-white/80">
              {isV2PaymentReviewCandidate(candidate)
                ? preparationMessage
                : FUTURE_ORDER_NOT_SUBMITTED_MESSAGE}
            </p>
            {preparation?.status === "authentication_required" && onSignInToPay ? (
              <button
                type="button"
                data-future-payment-sign-in="true"
                onClick={onSignInToPay}
                className="mt-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-heritage-gold px-5 text-xs font-bold uppercase tracking-wider text-heritage-ink shadow-md transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-heritage-green"
              >
                <LogIn aria-hidden="true" size={14} />
                Sign in
              </button>
            ) : null}
            {paymentIsAuthorized && preparation?.status === "prepared" && (
              <p className="mt-2 break-all text-xs text-white/70">
                Order ID: <span className="font-mono">{preparation.orderId}</span>
              </p>
            )}
            {!v2Payable && !preparationIsComplete && (
              <p className="mt-1 text-xs leading-relaxed text-white/65">
                Authentication and a verified payment provider will be required before real payment can begin.
              </p>
            )}
            {v2Payable && !paymentIsAuthorized && payment?.status !== "redirecting" && (
              <>
                {communityBatchClosed ? (
                  <p
                    role="status"
                    data-testid="payment-community-batch-closed"
                    className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-900"
                  >
                    This batch is closed
                  </p>
                ) : (
                <FutureOrderV2StripeCard
                  disabled={!canSettleReviewedOrder || payIsBusy}
                  orderId={
                    preparation?.status === "prepared" ? preparation.orderId : ""
                  }
                  returnSurface="design-studio"
                  amountCents={payableNowCents}
                  onExpressCheckoutConfirm={onPay}
                  onReadyChange={setStripePaymentReady}
                  onMethodChange={setPaymentMethod}
                  shippingState={
                    isV2PaymentReviewCandidate(candidate)
                      ? candidate.shipping.state
                      : null
                  }
                />
                )}
                {payment?.status === "failed" && (
                  <FutureOrderV2PaymentAlert message={payment.message} />
                )}
                {communityBatchChecking && !communityBatchClosed ? (
                  <p
                    role="status"
                    data-testid="payment-community-batch-checking"
                    className="mt-3 text-xs leading-relaxed text-white/70"
                  >
                    {COMMUNITY_BATCH_CHECKING_MESSAGE}
                  </p>
                ) : null}
                <div className="mt-4 flex min-w-0 flex-col gap-3 max-sm:grid max-sm:grid-cols-2 sm:flex-row sm:flex-wrap sm:items-center" data-future-order-v2-pay-actions>
                    <button
                    type="button"
                    data-future-order-v2-pay={true}
                    data-hand-guide-target={
                      !(
                        communityBatchClosed ||
                        communityBatchChecking ||
                        !canSettleReviewedOrder ||
                        payIsBusy ||
                        !stripePaymentReady
                      )
                        ? "payment-pay-button"
                        : undefined
                    }
                    disabled={communityBatchClosed || communityBatchChecking || !canSettleReviewedOrder || payIsBusy || !stripePaymentReady}
                    aria-busy={payIsBusy}
                    aria-describedby="future-payment-pending-explanation"
                    onClick={communityBatchClosed || communityBatchChecking ? undefined : onPay}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-heritage-gold px-5 py-2 text-xs font-bold uppercase tracking-wider text-heritage-green transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-heritage-green disabled:cursor-not-allowed disabled:bg-white/20 disabled:text-white sm:w-auto max-sm:col-span-2 max-sm:min-h-[52px]"
                  >
                    <LockKeyhole aria-hidden="true" size={14} />
                    {payLabel}
                  </button>
                    {onParkCompleteOrder ? (
                      <button
                        type="button"
                        data-testid="future-order-v2-add-to-cart"
                        disabled={communityBatchClosed || communityBatchChecking || !canSettleReviewedOrder || payIsBusy}
                        onClick={communityBatchClosed || communityBatchChecking ? undefined : onParkCompleteOrder}
                        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-heritage-gold/50 bg-heritage-forest px-5 py-2 text-xs font-bold uppercase tracking-wider text-heritage-gold transition hover:bg-heritage-gold hover:text-heritage-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2 focus-visible:ring-offset-heritage-green disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto max-sm:bg-transparent max-sm:px-2"
                      >
                        <ShoppingBag aria-hidden="true" size={14} />
                        {parkCompleteOrderStatus === "already_present"
                          ? "Already in cart"
                          : parkCompleteOrderStatus === "added"
                            ? "In your cart"
                            : "Add to cart"}
                      </button>
                    ) : null}
                    <SaveOrderButton
                      variant="payment-panel"
                      className={onParkCompleteOrder ? "max-sm:bg-transparent max-sm:px-2" : "max-sm:col-span-2 max-sm:bg-transparent"}
                    />
                  </div>
                {onParkCompleteOrder && parkCompleteOrderStatus !== "idle" ? (
                  <p className="mt-3 text-xs leading-relaxed text-white/75">
                    This complete order is in your tailoring bag. You can still
                    pay now, or start another order.
                  </p>
                ) : null}
                {onStartAnotherOrder && parkCompleteOrderStatus !== "idle" ? (
                  <button
                    type="button"
                    data-testid="future-order-v2-start-another-order"
                    onClick={onStartAnotherOrder}
                    className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl px-5 py-2 text-xs font-bold uppercase tracking-wider text-white/80 underline-offset-4 hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2 focus-visible:ring-offset-heritage-green sm:w-auto"
                  >
                    Start another order
                  </button>
                ) : null}
              </>
            )}
            {payment?.status === "redirecting" && (
              <>
                <button
                  type="button"
                  data-future-order-v2-pay={true}
                  data-future-order-v2-redirecting-pay={paymentMethod}
                  disabled
                  aria-busy="true"
                  aria-describedby="future-payment-pending-explanation"
                  className="mt-4 inline-flex min-h-11 w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-white/20 px-5 text-xs font-bold uppercase tracking-wider text-white sm:w-auto"
                >
                  <LockKeyhole aria-hidden="true" size={14} />
                  {redirectingPayLabel}
                </button>
                <p
                  data-future-order-v2-redirecting={paymentMethod}
                  {...(paymentMethod === "klarna"
                    ? { "data-future-order-v2-klarna-redirecting": true }
                    : paymentMethod === "pix"
                      ? { "data-future-order-v2-pix-redirecting": true }
                      : { "data-future-order-v2-ideal-redirecting": true })}
                  className="mt-4 text-sm leading-relaxed text-white/85"
                >
                  {redirectingMessage}
                </p>
              </>
            )}
            {paymentIsRecording && (
              <button
                type="button"
                data-future-order-v2-pay
                disabled
                aria-busy="true"
                aria-describedby="future-payment-pending-explanation"
                className="mt-4 inline-flex min-h-11 w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-white/20 px-5 text-xs font-bold uppercase tracking-wider text-white sm:w-auto"
              >
                <LockKeyhole aria-hidden="true" size={14} />
                Confirming payment...
              </button>
            )}
            {payment?.status === "authorized" &&
              payment.recordError &&
              !payment.recording &&
              onRetryPaymentRecord && (
                <button
                  type="button"
                  data-future-order-v2-retry-record
                  onClick={onRetryPaymentRecord}
                  aria-describedby="future-payment-pending-explanation"
                  className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-heritage-gold px-5 py-2 text-xs font-bold uppercase tracking-wider text-heritage-green transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-heritage-green sm:w-auto"
                >
                  <CheckCircle2 aria-hidden="true" size={14} />
                  Retry saving
                </button>
              )}
            {!v2Payable && !preparationIsComplete && (
              <button
                type="button"
                disabled
                aria-describedby="future-payment-unavailable-title future-payment-pending-explanation"
                className="mt-4 inline-flex min-h-11 w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-white/20 px-5 text-xs font-bold uppercase tracking-wider text-white sm:w-auto"
              >
                <LockKeyhole aria-hidden="true" size={14} />
                Payment integration pending
              </button>
            )}
          </div>
        </div>
      </section>
      )}
      </aside>
      </div>

      {showStickyPayBar ? (
        <PaymentReviewStickyPayBar
          totalLabel={totalLabel}
          totalText={totalText ?? ""}
          payText={`Pay ${moneyFromCents(payableNowCents as number)}`}
        />
      ) : null}

      <footer className="rounded-2xl border border-heritage-gold/20 bg-white p-4 shadow-sm sm:p-5">
        <DesignStudioStepActions
          slot="footer"
          backDestination="Delivery & Pickup"
          onBack={onBack}
        />
      </footer>
    </main>
  );
};
