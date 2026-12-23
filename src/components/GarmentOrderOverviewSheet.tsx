import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, FileText, Printer, Scissors, User, X } from "lucide-react";
import {
  DRAFT_OVERVIEW_BANNER_LABEL,
  type GarmentOrderOverviewAudience,
  type GarmentOrderOverviewItem,
  type GarmentOrderOverviewModel,
} from "../utils/garmentOrderOverview";
import type { OrderGarmentPicture } from "../utils/orderGarmentPictures";
import { OrderGarmentPictureTiles } from "./orderPictures/OrderGarmentPictures";
import { useUploadedDesignPreviewServices } from "./orderPictures/useUploadedDesignPreview";
import {
  eagerLoadOrderPictureImages,
  waitForOrderPicturesBeforePrint,
} from "../utils/orderPicturePrintReadiness";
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
import { AiTryOnOrderImagePanel } from "./AiTryOnOrderImagePanel";

/** Marks document.body while a printable overview dialog is mounted so @media print isolates it cleanly. */
export const useGarmentOverviewPrintIsolation = (): void => {
  useEffect(() => {
    if (typeof document === "undefined" || !document.body) return;
    document.body.setAttribute("data-garment-overview-print-active", "true");
    return () => {
      if (!document.querySelector('[data-garment-overview-print-root="true"]')) {
        document.body.removeAttribute("data-garment-overview-print-active");
      }
    };
  }, []);
};

interface GarmentCardProps {
  item: GarmentOrderOverviewItem;
  audience: GarmentOrderOverviewAudience;
  isDraft: boolean;
  preserveCustomerV2Attributes?: boolean;
  renderGarmentPictureTiles?: (picture: OrderGarmentPicture) => ReactNode;
}

const GarmentOverviewCard = ({
  item,
  audience,
  isDraft,
  preserveCustomerV2Attributes = false,
  renderGarmentPictureTiles,
}: GarmentCardProps) => {
  const isTailor = audience === "tailor";
  const hasMeasurements =
    item.measurements.isOnsite ||
    item.measurements.sharedMeasurements.length > 0 ||
    item.measurements.garmentMeasurements.length > 0 ||
    Boolean(item.measurements.methodNote);

  return (
    <li
      data-garment-overview-card={item.garmentKey}
      {...(preserveCustomerV2Attributes
        ? { "data-customer-v2-order-garment": item.garmentKey }
        : {})}
      className="rounded-xl border border-heritage-green/15 bg-white p-3.5 sm:p-4 break-inside-avoid"
    >
      {item.picture ? (
        <div
          data-garment-overview-pictures={item.garmentKey}
          {...(preserveCustomerV2Attributes
            ? { "data-customer-v2-order-garment-pictures": item.garmentKey }
            : {})}
          className="mb-2.5 overflow-x-auto pb-1 print:overflow-visible"
        >
          {renderGarmentPictureTiles ? (
            renderGarmentPictureTiles(item.picture)
          ) : (
            <OrderGarmentPictureTiles
              picture={item.picture}
              tileClassName="w-16 sm:w-20 print:w-20"
              textClassName="text-[9px]"
              eager
            />
          )}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5">
        <p className="font-serif font-bold text-heritage-green text-sm sm:text-base">
          {item.garmentLabel}
        </p>
        <span
          data-garment-overview-role={item.role}
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
            item.role === "additional"
              ? "border-heritage-gold/45 bg-heritage-gold/15 text-heritage-bronze"
              : "border-heritage-green/20 bg-heritage-cream/70 text-heritage-green"
          }`}
        >
          {item.roleLabel}
        </span>
        {item.wearerName ? (
          <span
            data-garment-overview-wearer={item.wearerName}
            className="inline-flex items-center gap-1 rounded-full border border-heritage-green/20 bg-heritage-green/5 px-2 py-0.5 text-[10px] font-semibold text-heritage-green"
          >
            <User size={10} aria-hidden="true" />
            {item.wearerName}
          </span>
        ) : null}
        {isTailor ? (
          <span
            data-garment-overview-key={item.garmentKey}
            className="ml-auto font-mono text-[10px] text-heritage-ink/50"
          >
            {item.garmentKey}
          </span>
        ) : null}
      </div>

      <div className="mt-2.5 space-y-1.5 text-xs text-heritage-ink/85">
        <p data-garment-overview-style={item.garmentKey}>
          Style: {item.designStyle.label}
          {isTailor && item.designStyle.publicRevision != null ? (
            <span className="ml-1 font-mono text-[10px] text-heritage-ink/55">
              (r{item.designStyle.publicRevision})
            </span>
          ) : null}
        </p>

        {item.fabrics.length > 0 ? (
          item.fabrics.map((fabric) => (
            <p
              key={fabric.allocationId}
              data-garment-overview-fabric={fabric.allocationId}
            >
              Fabric: {fabric.fabricName}{" "}
              <span className="font-mono text-heritage-ink/60">({fabric.fabricCode})</span>
              {isTailor && fabric.capacityLabel ? (
                <span className="ml-1 text-[10px] text-heritage-ink/60">
                  · {fabric.capacityLabel}
                </span>
              ) : null}
            </p>
          ))
        ) : isDraft ? (
          <p className="text-heritage-ink/60">
            Fabric: Not selected yet
          </p>
        ) : null}

        {item.sleeveLabel ? (
          <p data-garment-overview-sleeve={item.sleeveLabel}>
            Sleeve: {item.sleeveLabel}
          </p>
        ) : null}

        {item.customDetails.length > 0 ? (
          <div
            data-garment-overview-custom-details={item.garmentKey}
            className="pt-1"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-heritage-ink/55">
              Custom Details
            </p>
            <ul className="mt-1 space-y-0.5 text-xs">
              {item.customDetails.map((detail) => (
                <li key={detail.occurrenceKey}>
                  <span className="font-medium text-heritage-ink">
                    {detail.groupTitle}:
                  </span>{" "}
                  {detail.optionLabel}
                  {detail.personalizedText ? ` "${detail.personalizedText}"` : ""}
                  {detail.monogramPlacementLabel ? (
                    <span className="text-heritage-ink/65">
                      {" "}
                      · Placement: {detail.monogramPlacementLabel}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {item.additionals.length > 0 ? (
          <div
            data-garment-overview-additionals={item.garmentKey}
            className="pt-1.5"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-heritage-ink/55">
              Personalized Additions
            </p>
            <ul className="mt-1 space-y-1.5">
              {item.additionals.map((additional) => (
                <li
                  key={additional.occurrenceKey}
                  data-garment-overview-additional={additional.occurrenceKey}
                  className={`rounded-lg border p-2 text-xs ${
                    additional.doNotSew
                      ? "border-red-400 bg-red-50 text-red-950"
                      : "border-heritage-gold/30 bg-heritage-cream/40"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span
                      data-garment-overview-additional-status={additional.status}
                      {...(additional.doNotSew
                        ? { "data-garment-overview-do-not-sew": additional.occurrenceKey }
                        : {})}
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        additional.doNotSew
                          ? "bg-red-700 text-white"
                          : additional.status === "accepted"
                            ? "bg-emerald-100 text-emerald-900"
                            : additional.status === "declined"
                              ? "bg-gray-200 text-gray-700"
                              : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {additional.doNotSew ? (
                        <AlertTriangle size={10} aria-hidden="true" />
                      ) : null}
                      {additional.statusLabel}
                    </span>
                    {additional.evaluatedPriceLabel ? (
                      <span className="font-mono font-semibold text-heritage-green">
                        {additional.evaluatedPriceLabel}
                      </span>
                    ) : null}
                  </div>
                  <p
                    className={`mt-1 ${
                      additional.doNotSew ? "line-through opacity-80" : ""
                    }`}
                  >
                    {additional.requirementText}
                  </p>
                  {additional.tailorNote ? (
                    <p className="mt-0.5 text-[11px] text-heritage-ink/70">
                      Tailor note: {additional.tailorNote}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {hasMeasurements ? (
          <div
            data-garment-overview-measurements={item.garmentKey}
            className="mt-2.5 border-t border-heritage-green/10 pt-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-heritage-ink/55">
                Measurements
              </p>
              {item.measurements.methodLabel ? (
                <span
                  data-garment-overview-method={item.measurements.methodLabel}
                  className="inline-flex items-center rounded-full border border-heritage-gold/35 bg-heritage-cream/70 px-2 py-0.5 text-[10px] font-semibold text-heritage-green"
                >
                  {item.measurements.methodLabel}
                </span>
              ) : null}
            </div>

            {item.measurements.isOnsite ? (
              <div
                data-garment-overview-onsite={item.measurements.wearerId ?? item.garmentKey}
                {...(preserveCustomerV2Attributes
                  ? {
                      "data-customer-v2-order-measurement-onsite":
                        item.measurements.wearerId ?? "wearer-1",
                    }
                  : {})}
                className="mt-1.5 rounded-lg border border-heritage-gold/35 bg-heritage-cream/40 p-2.5 text-xs"
              >
                <p className="font-semibold text-heritage-green">
                  {item.wearerName
                    ? `${item.wearerName} — ${MEASUREMENT_ONSITE_PHYSICAL_LABEL}`
                    : MEASUREMENT_ONSITE_PHYSICAL_LABEL}
                </p>
                <p className="mt-1 font-medium text-heritage-green">
                  {item.measurements.methodNote || MEASUREMENT_ONSITE_BOOKING_INSTRUCTION}
                </p>
                {!isTailor ? (
                  <>
                    <p className="mt-0.5 text-heritage-ink/70">
                      {MEASUREMENT_ONSITE_BOOKING_REASON}
                    </p>
                    <div className="mt-2 print:hidden">
                      <a
                        href={FUTURE_PICKUP_ATELIER_WHATSAPP_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        {...(preserveCustomerV2Attributes
                          ? { "data-customer-v2-order-measurement-onsite-whatsapp": "true" }
                          : {})}
                        className="inline-flex min-h-9 items-center justify-center rounded-lg bg-heritage-green px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-heritage-bronze"
                      >
                        {MEASUREMENT_ONSITE_WHATSAPP_BUTTON_LABEL} (
                        {FUTURE_PICKUP_ATELIER_PHONE_DISPLAY})
                      </a>
                    </div>
                  </>
                ) : null}
              </div>
            ) : (
              <div className="mt-1.5 space-y-2">
                {item.measurements.methodNote ? (
                  <p
                    data-garment-overview-method-note="true"
                    className="rounded-lg border border-amber-300/70 bg-amber-50/80 px-2.5 py-1.5 text-[11px] font-medium text-amber-950"
                  >
                    {item.measurements.methodNote}
                  </p>
                ) : null}

                {item.measurements.garmentMeasurements.length > 0 ? (
                  <div>
                    <p className="text-[11px] font-semibold text-heritage-green">
                      Garment measurements
                    </p>
                    <dl className="mt-1 grid grid-cols-1 gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
                      {item.measurements.garmentMeasurements.map((entry) => (
                        <div
                          key={entry.measurementId}
                          className="flex justify-between gap-2 border-b border-heritage-green/5 pb-0.5"
                        >
                          <dt className="text-heritage-ink/75">{entry.label}</dt>
                          <dd
                            className={`text-right font-mono font-semibold ${
                              entry.estimated ? "text-amber-900" : "text-heritage-ink"
                            }`}
                          >
                            {entry.displayText}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ) : null}

                {item.measurements.sharedMeasurements.length > 0 ? (
                  <div>
                    <p className="text-[11px] font-semibold text-heritage-green">
                      {item.measurements.sharedGroupTitle || "Shared measurements"}
                    </p>
                    <dl className="mt-1 grid grid-cols-1 gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
                      {item.measurements.sharedMeasurements.map((entry) => (
                        <div
                          key={entry.measurementId}
                          className="flex justify-between gap-2 border-b border-heritage-green/5 pb-0.5"
                        >
                          <dt className="text-heritage-ink/75">{entry.label}</dt>
                          <dd
                            className={`text-right font-mono font-semibold ${
                              entry.estimated ? "text-amber-900" : "text-heritage-ink"
                            }`}
                          >
                            {entry.displayText}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </li>
  );
};

export interface GarmentOrderOverviewSheetProps {
  model: GarmentOrderOverviewModel;
  /** Render the top header block (title, order ID, customer/order metadata, draft banner). */
  showHeader?: boolean;
  /** Preserve existing data-customer-v2-order-* attributes when embedded in CustomerFutureOrderV2Details. */
  preserveCustomerV2Attributes?: boolean;
  /** Optional custom tile renderer (used by CustomerFutureOrderV2Details to pass eager tiles directly). */
  renderGarmentPictureTiles?: (picture: OrderGarmentPicture) => ReactNode;
  /** Optional extra content rendered after garments (e.g. saved AI Try-on reference on tailor sheet). */
  afterGarments?: ReactNode;
}

export const GarmentOrderOverviewSheet = ({
  model,
  showHeader = true,
  preserveCustomerV2Attributes = false,
  renderGarmentPictureTiles,
  afterGarments = null,
}: GarmentOrderOverviewSheetProps) => {
  const isTailor = model.audience === "tailor";

  return (
    <div
      data-garment-overview-sheet="true"
      data-garment-overview-audience={model.audience}
      data-garment-overview-draft={model.isDraft ? "true" : "false"}
      className="space-y-4 text-left text-sm text-heritage-ink/85"
    >
      {model.isDraft ? (
        <div
          data-garment-overview-draft-banner="true"
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-950"
        >
          {DRAFT_OVERVIEW_BANNER_LABEL} — This overview reflects your current Design Studio selections. Prices and production begin only after you complete checkout.
        </div>
      ) : null}

      {showHeader ? (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-heritage-green pb-3.5">
          <div className="min-w-0 space-y-0.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-heritage-gold">
              ODOGWU HERITAGE · {isTailor ? "Workshop Tailor Sheet" : "Garment Order Overview"}
            </p>
            <h3 className="font-serif text-xl font-bold text-heritage-green">
              {model.title}
            </h3>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-heritage-ink/70">
              {model.orderId ? (
                <span className="font-mono font-semibold text-heritage-ink">
                  Order #{model.orderId}
                </span>
              ) : null}
              {model.orderDateLabel ? <span>Placed {model.orderDateLabel}</span> : null}
              {model.orderTypeLabel ? <span>{model.orderTypeLabel}</span> : null}
            </div>
            {model.customerName ? (
              <p className="text-xs text-heritage-ink/80">
                <span className="font-semibold text-heritage-green">Customer:</span>{" "}
                {model.customerName}
                {model.customerEmail ? (
                  <span className="ml-1.5 font-mono text-[11px] text-heritage-ink/60">
                    ({model.customerEmail})
                  </span>
                ) : null}
              </p>
            ) : null}
          </div>
          {model.workshopStatusLabel ? (
            <span className="rounded-lg border border-heritage-green/25 bg-heritage-cream px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-heritage-green">
              {model.workshopStatusLabel}
            </span>
          ) : null}
        </div>
      ) : null}

      {model.wearerGroups && model.wearerGroups.length > 0 ? (
        <div className="space-y-4">
          {model.wearerGroups.map((group) => (
            <div
              key={group.key}
              data-garment-overview-wearer-group={group.key}
              className="space-y-2.5"
            >
              <div className="flex items-center gap-2 border-b border-heritage-gold/30 pb-1">
                <User size={14} className="text-heritage-gold" aria-hidden="true" />
                <h4 className="font-serif text-base font-bold text-heritage-green">
                  {group.label}
                </h4>
                <span className="text-[11px] text-heritage-ink/55">
                  ({group.garments.length}{" "}
                  {group.garments.length === 1 ? "garment" : "garments"})
                </span>
              </div>
              <ul className="space-y-3">
                {group.garments.map((item) => (
                  <GarmentOverviewCard
                    key={item.garmentKey}
                    item={item}
                    audience={model.audience}
                    isDraft={model.isDraft}
                    preserveCustomerV2Attributes={preserveCustomerV2Attributes}
                    renderGarmentPictureTiles={renderGarmentPictureTiles}
                  />
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        <ul className="space-y-3">
          {model.garments.map((item) => (
            <GarmentOverviewCard
              key={item.garmentKey}
              item={item}
              audience={model.audience}
              isDraft={model.isDraft}
              preserveCustomerV2Attributes={preserveCustomerV2Attributes}
              renderGarmentPictureTiles={renderGarmentPictureTiles}
            />
          ))}
        </ul>
      )}

      {afterGarments}
    </div>
  );
};

export interface GarmentOrderOverviewDialogProps {
  model: GarmentOrderOverviewModel;
  onClose: () => void;
  /** Optional Staff Hub toggle between Tailor Sheet and Customer Preview. */
  allowAudienceToggle?: boolean;
  onAudienceChange?: (audience: GarmentOrderOverviewAudience) => void;
  /** When provided on a paid tailor sheet, renders the saved AI Try-on reference panel. */
  tailorAiTryOnOrderId?: string | null;
  /** Hides delete controls on the AI Try-on reference panel for read-only tailor accounts. */
  tailorAiTryOnReadOnly?: boolean;
}

export const GarmentOrderOverviewDialog = ({
  model,
  onClose,
  allowAudienceToggle = false,
  onAudienceChange,
  tailorAiTryOnOrderId = null,
  tailorAiTryOnReadOnly = false,
}: GarmentOrderOverviewDialogProps) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const printInFlightRef = useRef(false);
  const { loader: uploadedDesignPreviews } = useUploadedDesignPreviewServices();

  useGarmentOverviewPrintIsolation();
  useEffect(() => eagerLoadOrderPictureImages(dialogRef.current), []);

  useEffect(() => {
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handlePrint = async () => {
    if (printInFlightRef.current) return;
    printInFlightRef.current = true;
    try {
      await waitForOrderPicturesBeforePrint(dialogRef.current, () =>
        uploadedDesignPreviews.settle(),
      );
    } finally {
      printInFlightRef.current = false;
      window.print();
    }
  };

  const isTailor = model.audience === "tailor";
  const headingId = `garment-order-overview-dialog-${model.orderId ?? "draft"}`;

  const dialog = (
    <div
      data-garment-overview-print-root="true"
      className="fixed inset-0 z-[85] overflow-y-auto bg-heritage-ink/60 backdrop-blur-sm"
    >
      <div
        data-garment-overview-print-frame="true"
        className="flex min-h-full items-center justify-center p-4"
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={headingId}
          data-garment-overview-print-dialog="true"
          data-garment-overview-dialog={model.orderId ?? "draft"}
          className="w-full max-w-3xl overflow-hidden rounded-3xl border border-heritage-gold/25 bg-white shadow-2xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-heritage-gold/15 bg-heritage-cream/60 px-6 py-4 print:hidden">
            <span
              id={headingId}
              className="flex items-center gap-1.5 font-serif text-sm font-bold text-heritage-green"
            >
              {isTailor ? (
                <Scissors size={16} className="text-heritage-gold" aria-hidden="true" />
              ) : (
                <FileText size={16} className="text-heritage-gold" aria-hidden="true" />
              )}
              {isTailor ? "Tailor Production Sheet" : "Order Overview"}
            </span>

            <div className="flex flex-wrap items-center gap-2">
              {allowAudienceToggle && onAudienceChange ? (
                <div
                  role="group"
                  aria-label="Sheet view mode"
                  className="inline-flex rounded-xl border border-heritage-green/20 bg-white p-0.5 text-[10px] font-bold uppercase tracking-wider"
                >
                  <button
                    type="button"
                    data-garment-overview-mode="tailor"
                    aria-pressed={isTailor}
                    onClick={() => onAudienceChange("tailor")}
                    className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                      isTailor
                        ? "bg-heritage-green text-white"
                        : "text-heritage-green hover:bg-heritage-cream"
                    }`}
                  >
                    Tailor view
                  </button>
                  <button
                    type="button"
                    data-garment-overview-mode="customer"
                    aria-pressed={!isTailor}
                    onClick={() => onAudienceChange("customer")}
                    className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                      !isTailor
                        ? "bg-heritage-green text-white"
                        : "text-heritage-green hover:bg-heritage-cream"
                    }`}
                  >
                    Customer view
                  </button>
                </div>
              ) : null}

              <button
                type="button"
                data-garment-overview-print-button="true"
                onClick={() => {
                  void handlePrint();
                }}
                className="flex cursor-pointer items-center gap-1 rounded-xl bg-heritage-green px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-heritage-gold hover:text-heritage-forest"
              >
                <Printer size={12} aria-hidden="true" />
                Print / Save PDF
              </button>

              <button
                ref={closeButtonRef}
                type="button"
                aria-label="Close order overview"
                data-garment-overview-dialog-close="true"
                onClick={onClose}
                className="cursor-pointer rounded-xl bg-gray-100 p-1.5 text-gray-700 transition hover:bg-gray-200"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="p-6 sm:p-8">
            <GarmentOrderOverviewSheet
              model={model}
              showHeader
              afterGarments={
                isTailor && tailorAiTryOnOrderId ? (
                  <div
                    data-garment-overview-tailor-ai-preview={tailorAiTryOnOrderId}
                    className="pt-2 break-inside-avoid"
                  >
                    <AiTryOnOrderImagePanel
                      orderId={tailorAiTryOnOrderId}
                      variant="admin"
                      readOnly={tailorAiTryOnReadOnly}
                    />
                  </div>
                ) : null
              }
            />
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document !== "undefined" && document.body) {
    return createPortal(dialog, document.body);
  }
  return dialog;
};
