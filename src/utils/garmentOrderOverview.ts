import type {
  Fabric,
  FutureMeasurementStateV1,
  SelectedMeasurementMethod,
  WearerOrderStateV2,
} from "../types.js";
import type { CustomerOrderContextPresentation } from "./customerOrderContextPresentation.js";
import {
  getFuturePaymentReviewGarments,
  getFuturePaymentReviewMeasurementGroups,
  getFuturePaymentReviewOnsiteWearers,
  getFuturePaymentReviewWearerMeasurementSections,
  type FuturePaymentReviewMeasurementItem,
} from "./designStudioFuturePaymentReview.js";
import type {
  FutureDesignStudioSummary,
  FutureSummaryMeasurementValue,
} from "./designStudioFutureSummary.js";
import type {
  FutureOrderCandidateConstructionComponentV1,
  FutureOrderCandidateCustomDetailV1,
  FutureOrderCandidateV2,
} from "./futureOrderCandidate.js";
import { formatCustomerOrderDate } from "./futureOrderV2PaymentRecord.js";
import type { PersistedFutureOrderV2 } from "./futureOrderV2PersistenceContract.js";
import {
  formatPersonalizedPriceEuros,
  listPersonalizedEvaluationSeeds,
  personalizedAdditionCustomerStatusLabel,
  personalizedAdditionOpsStatusLabel,
  presentPersonalizedAdditionLines,
  type FutureOrderV2PersonalizedPriceRecord,
} from "./futureOrderV2PersonalizedPrice.js";
import type { FutureOrderV2WorkshopProgress } from "./futureOrderV2WorkshopProgress.js";
import {
  getFuturePaymentReviewGarmentPictures,
} from "./futurePaymentReviewPictures.js";
import {
  getStep1GarmentCardPresetById,
  getStep1PresetSleeveShortLabel,
} from "./garmentConstructionPricing.js";
import { parseBasePresetIdFromKey } from "./garmentLengthVariant.js";
import {
  isOnsitePhysicalMeasurementMethod,
  isSampleClothMeasurementMethod,
  isSelectedMeasurementMethod,
  MEASUREMENT_METHOD_LABELS,
  MEASUREMENT_ONSITE_BOOKING_INSTRUCTION,
  MEASUREMENT_ONSITE_PHYSICAL_LABEL,
  MEASUREMENT_ONSITE_STAFF_METHOD_NOTE,
  isFutureMeasurementStateV1,
} from "./measurementBlueprint.js";
import {
  formatCustomDetailsGarmentLabel,
  formatCustomerVisibleKaftanText,
  formatSavedNikkaDisplayText,
} from "./optionalShortsPresentation.js";
import {
  createFabricCatalogueLookup,
  getOrderGarmentPictures,
  type OrderGarmentPicture,
} from "./orderGarmentPictures.js";
import {
  DRESS_LONG_LENGTH_LONG_SLEEVE_OPTION_ID,
  DRESS_LONG_LENGTH_MID_SLEEVE_OPTION_ID,
  DRESS_STANDARD_LONG_SLEEVE_OPTION_ID,
  DRESS_STANDARD_MID_SLEEVE_OPTION_ID,
  resolveLegacySleeveConstructionOptionId,
  SHIRT_LONG_LENGTH_LONG_SLEEVE_OPTION_ID,
  SHIRT_STANDARD_LONG_SLEEVE_OPTION_ID,
} from "./sleeveConstruction.js";
import {
  groupSummaryGarmentsByWearer,
  SUMMARY_UNASSIGNED_GARMENT_GROUP_LABEL,
} from "./summaryGarmentGroups.js";
import {
  projectTailoringMeasurementReadout,
  type TailoringMeasurementValue,
  type TailoringWearerReadout,
} from "./tailoringMeasurementProjection.js";
import { isWearerOrderStateV2, wearerPublicLabel } from "./wearerOrder.js";
import {
  formatCustomerFacingFabricCapacityAmount,
  formatCustomerFacingFabricCapacityNoun,
} from "../config/StyleFabricCapacityConfig.js";

export type GarmentOrderOverviewAudience = "customer" | "tailor";

export interface GarmentOrderOverviewFabric {
  readonly allocationId: string;
  readonly fabricName: string;
  readonly fabricCode: string;
  readonly capacityLabel?: string | null;
}

export interface GarmentOrderOverviewDesignStyle {
  readonly kind: "catalogue" | "uploaded" | "missing";
  readonly label: string;
  readonly publicRevision?: number | null;
}

export interface GarmentOrderOverviewCustomDetail {
  readonly occurrenceKey: string;
  readonly groupTitle: string;
  readonly optionLabel: string;
  readonly personalizedText?: string | null;
  readonly monogramPlacementLabel?: string | null;
}

export type GarmentOrderOverviewAdditionalStatus =
  | "evaluation_pending"
  | "price_ready"
  | "accepted"
  | "declined"
  | "draft";

export interface GarmentOrderOverviewAdditional {
  readonly occurrenceKey: string;
  readonly requirementText: string;
  readonly status: GarmentOrderOverviewAdditionalStatus;
  readonly statusLabel: string;
  readonly evaluatedPriceLabel?: string | null;
  readonly tailorNote?: string | null;
  /** True on tailor sheets for declined personalized additions so tailors never sew them. */
  readonly doNotSew: boolean;
}

export interface GarmentOrderOverviewMeasurementEntry {
  readonly measurementId: string;
  readonly label: string;
  readonly displayText: string;
  readonly displayValue?: number;
  readonly unitLabel?: "in" | "cm";
  readonly estimated?: boolean;
  readonly outsideUsualRange?: boolean;
  readonly convertedDisplayText?: string | null;
}

export interface GarmentOrderOverviewMeasurements {
  readonly wearerId: string | null;
  readonly isOnsite: boolean;
  readonly onsiteAcknowledged?: boolean;
  readonly methodLabel: string | null;
  readonly methodNote: string | null;
  readonly sharedGroupTitle: string | null;
  readonly sharedMeasurements: readonly GarmentOrderOverviewMeasurementEntry[];
  readonly garmentMeasurements: readonly GarmentOrderOverviewMeasurementEntry[];
}

export interface GarmentOrderOverviewItem {
  readonly garmentKey: string;
  readonly garmentLabel: string;
  readonly role: "main" | "additional";
  readonly roleLabel: "Main garment" | "Additional garment";
  readonly wearerName: string | null;
  readonly wearerId: string | null;
  readonly designStyle: GarmentOrderOverviewDesignStyle;
  readonly fabrics: readonly GarmentOrderOverviewFabric[];
  readonly sleeveLabel: string | null;
  readonly customDetails: readonly GarmentOrderOverviewCustomDetail[];
  readonly additionals: readonly GarmentOrderOverviewAdditional[];
  readonly measurements: GarmentOrderOverviewMeasurements;
  readonly picture: OrderGarmentPicture | null;
}

export interface GarmentOrderOverviewWearerGroup {
  readonly key: string;
  readonly wearerId: string | null;
  readonly label: string;
  readonly isUnassigned: boolean;
  readonly garments: readonly GarmentOrderOverviewItem[];
}

export interface GarmentOrderOverviewModel {
  readonly orderId: string | null;
  readonly title: string;
  readonly orderDateLabel: string | null;
  readonly orderTypeLabel: string | null;
  readonly customerName: string | null;
  readonly customerEmail: string | null;
  readonly audience: GarmentOrderOverviewAudience;
  readonly isDraft: boolean;
  readonly workshopStatusLabel: string | null;
  readonly isMultiWearer: boolean;
  readonly garments: readonly GarmentOrderOverviewItem[];
  readonly wearerGroups: readonly GarmentOrderOverviewWearerGroup[] | null;
}

export const TAILOR_DECLINED_DO_NOT_SEW_LABEL = "DECLINED — DO NOT SEW";
export const DRAFT_OVERVIEW_BANNER_LABEL = "Draft — Not Yet Submitted";

const normalizeVisibleText = (text: string): string =>
  formatSavedNikkaDisplayText(formatCustomerVisibleKaftanText(text)).trim();

const namedSoleWearer = (displayName: string | null | undefined): string | null => {
  const trimmed = (displayName ?? "").trim();
  if (!trimmed) return null;
  if (trimmed.toLowerCase() === "you") return null;
  if (/^person\s+1$/i.test(trimmed)) return null;
  return trimmed;
};

const CANONICAL_SLEEVE_BY_OPTION_ID: Readonly<Record<string, string>> = {
  shirt_std_short: "Short Sleeve",
  [SHIRT_STANDARD_LONG_SLEEVE_OPTION_ID]: "Long Sleeve",
  shirt_long_short: "Short Sleeve",
  [SHIRT_LONG_LENGTH_LONG_SLEEVE_OPTION_ID]: "Long Sleeve",
  dress_std_sleeveless: "Sleeveless",
  dress_std_short: "Short Sleeve",
  [DRESS_STANDARD_MID_SLEEVE_OPTION_ID]: "Mid Sleeve",
  [DRESS_STANDARD_LONG_SLEEVE_OPTION_ID]: "Long Sleeve",
  dress_long_sleeveless: "Sleeveless",
  dress_long_short: "Short Sleeve",
  [DRESS_LONG_LENGTH_MID_SLEEVE_OPTION_ID]: "Mid Sleeve",
  [DRESS_LONG_LENGTH_LONG_SLEEVE_OPTION_ID]: "Long Sleeve",
};

const SLEEVE_SELECTION_GROUPS = new Set([
  "shirt_construction",
  "dress_construction",
]);

const isSleeveSelectionGroup = (
  selectionGroup: string,
  selectionGroupTitle?: string,
): boolean => {
  if (SLEEVE_SELECTION_GROUPS.has(selectionGroup)) return true;
  if (/\bsleeve\b/i.test(selectionGroup)) return true;
  if (selectionGroupTitle && /^sleeve\b/i.test(selectionGroupTitle.trim())) return true;
  return false;
};

const extractSleeveFromText = (text: string): string | null => {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (/\bsleeveless\b/i.test(trimmed)) return "Sleeveless";
  if (/\bmid[-\s]?(?:to[-\s]?)?long\s+sleeve\b/i.test(trimmed)) return "Long Sleeve";
  if (/\bmid\s*\(3-quarter\)\s*\/\s*long\s+sleeve\b/i.test(trimmed)) return "Long Sleeve";
  if (/\bshort\s+sleeve\b/i.test(trimmed)) return "Short Sleeve";
  if (/\bmid(?:\s*\(3-quarter\))?\s+sleeve\b/i.test(trimmed)) return "Mid Sleeve";
  if (/\blong\s+sleeve\b/i.test(trimmed)) return "Long Sleeve";
  return null;
};

const sleeveFromOption = (optionId: string, label: string): string | null => {
  const normalizedId = resolveLegacySleeveConstructionOptionId(optionId, label);
  const canonical = CANONICAL_SLEEVE_BY_OPTION_ID[normalizedId];
  if (canonical) return canonical;
  return extractSleeveFromText(label);
};

interface SleeveResolutionInput {
  readonly garmentKey: string;
  readonly garmentLabel: string;
  readonly construction: readonly Pick<
    FutureOrderCandidateConstructionComponentV1,
    "selectionGroup" | "optionId" | "label"
  >[];
  readonly customDetails: readonly {
    readonly selectionGroup: string;
    readonly selectionGroupTitle: string;
    readonly optionId: string;
    readonly optionLabel: string;
  }[];
}

/**
 * Resolves sleeve once per garment from Step 4 sleeve/construction choices,
 * Step 1 construction components, Step 1 preset garment keys, or garment labels.
 */
export const resolveGarmentSleeveLabel = (
  input: SleeveResolutionInput,
): string | null => {
  for (const detail of input.customDetails) {
    if (!isSleeveSelectionGroup(detail.selectionGroup, detail.selectionGroupTitle)) {
      continue;
    }
    const sleeve = sleeveFromOption(detail.optionId, detail.optionLabel);
    if (sleeve) return sleeve;
  }

  for (const component of input.construction) {
    if (!isSleeveSelectionGroup(component.selectionGroup)) continue;
    const sleeve = sleeveFromOption(component.optionId, component.label);
    if (sleeve) return sleeve;
  }

  const presetId = parseBasePresetIdFromKey(input.garmentKey);
  if (presetId) {
    const preset = getStep1GarmentCardPresetById(presetId);
    if (preset && isSleeveSelectionGroup(preset.selectionGroup)) {
      const suffix = getStep1PresetSleeveShortLabel(preset);
      const sleeve = extractSleeveFromText(suffix);
      if (sleeve) return sleeve;
    }
  }

  const fromLabel = extractSleeveFromText(input.garmentLabel);
  if (fromLabel) return fromLabel;

  return null;
};

const formatCustomerMeasurementEntry = (
  item: FuturePaymentReviewMeasurementItem,
): GarmentOrderOverviewMeasurementEntry => ({
  measurementId: item.measurementId,
  label: normalizeVisibleText(item.label),
  displayText: item.formattedDisplay,
  displayValue: item.displayValue,
  unitLabel: item.unitLabel,
  outsideUsualRange: item.outsideUsualRange,
});

const formatTailorMeasurementEntry = (
  item: TailoringMeasurementValue,
): GarmentOrderOverviewMeasurementEntry => ({
  measurementId: item.measurementId,
  label: normalizeVisibleText(item.label),
  displayText: item.display,
  estimated: item.estimated,
});

const formatSummaryMeasurementEntry = (
  item: FutureSummaryMeasurementValue,
): GarmentOrderOverviewMeasurementEntry => ({
  measurementId: item.measurementId,
  label: normalizeVisibleText(item.label),
  displayText: item.formattedValue,
  displayValue: item.value,
  unitLabel: item.unit === "inch" ? "in" : "cm",
  outsideUsualRange: item.outsideUsualRange,
  convertedDisplayText: item.convertedFormattedValue,
});

const formatCustomerMethodLabel = (
  route: SelectedMeasurementMethod | undefined,
): string | null => {
  if (!route) return null;
  if (isSelectedMeasurementMethod(route)) return MEASUREMENT_METHOD_LABELS[route];
  return null;
};

const formatCustomerMethodNote = (
  route: SelectedMeasurementMethod | undefined,
): string | null => {
  if (isOnsitePhysicalMeasurementMethod(route)) {
    return MEASUREMENT_ONSITE_BOOKING_INSTRUCTION;
  }
  if (isSampleClothMeasurementMethod(route)) {
    return "Measured on your sample garment.";
  }
  return null;
};

const buildWearerGroups = (
  wearersInOrder: readonly { readonly wearerId: string; readonly label: string }[],
  garments: readonly GarmentOrderOverviewItem[],
): readonly GarmentOrderOverviewWearerGroup[] => {
  const claimed = new Set<string>();
  const groups: GarmentOrderOverviewWearerGroup[] = [];
  for (const wearer of wearersInOrder) {
    const owned = garments.filter(
      (garment) =>
        garment.wearerId === wearer.wearerId && !claimed.has(garment.garmentKey),
    );
    owned.forEach((garment) => claimed.add(garment.garmentKey));
    if (owned.length === 0) continue;
    groups.push({
      key: `wearer:${wearer.wearerId}`,
      wearerId: wearer.wearerId,
      label: wearer.label,
      isUnassigned: false,
      garments: owned,
    });
  }
  const unassigned = garments.filter((garment) => !claimed.has(garment.garmentKey));
  if (unassigned.length > 0) {
    groups.push({
      key: "unassigned",
      wearerId: null,
      label: SUMMARY_UNASSIGNED_GARMENT_GROUP_LABEL,
      isUnassigned: true,
      garments: unassigned,
    });
  }
  return groups;
};

const filterOverviewCustomDetails = (
  details: readonly Pick<
    FutureOrderCandidateCustomDetailV1,
    | "occurrenceKey"
    | "selectionGroup"
    | "selectionGroupTitle"
    | "optionId"
    | "optionLabel"
    | "priceStatus"
    | "personalizedText"
    | "monogramPlacementLabel"
  >[],
  sleeveLabel: string | null,
): GarmentOrderOverviewCustomDetail[] => {
  const seen = new Set<string>();
  const filtered: GarmentOrderOverviewCustomDetail[] = [];
  for (const detail of details) {
    if (detail.priceStatus === "evaluation_required") continue;
    if (
      sleeveLabel &&
      isSleeveSelectionGroup(detail.selectionGroup, detail.selectionGroupTitle)
    ) {
      continue;
    }
    const dedupeKey = `${detail.selectionGroup}:${detail.optionId}:${detail.personalizedText ?? ""}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    filtered.push({
      occurrenceKey: detail.occurrenceKey,
      groupTitle: normalizeVisibleText(detail.selectionGroupTitle),
      optionLabel: normalizeVisibleText(detail.optionLabel),
      personalizedText: detail.personalizedText?.trim() || null,
      monogramPlacementLabel: detail.monogramPlacementLabel
        ? normalizeVisibleText(detail.monogramPlacementLabel)
        : null,
    });
  }
  return filtered;
};

export interface BuildGarmentOrderOverviewFromV2OrderInput {
  readonly order: PersistedFutureOrderV2;
  readonly audience: GarmentOrderOverviewAudience;
  readonly fabrics?: readonly Fabric[];
  readonly workshop?: FutureOrderV2WorkshopProgress | null;
  readonly personalizedPrice?: FutureOrderV2PersonalizedPriceRecord | null;
}

const resolveOrderTypeLabel = (candidate: FutureOrderCandidateV2): string | null => {
  const orderType = candidate.orderIdentity?.orderType;
  if (!orderType) return null;
  if (orderType === "Community") return "Community Batch Order";
  if (orderType === "Individual") return "Individual Order";
  if (orderType === "Group Organizer") return "Private Batch (Organizer)";
  if (orderType === "Group Member") return "Private Batch (Member)";
  return orderType;
};

export const buildGarmentOrderOverviewFromV2Order = ({
  order,
  audience,
  fabrics = [],
  workshop = null,
  personalizedPrice = null,
}: BuildGarmentOrderOverviewFromV2OrderInput): GarmentOrderOverviewModel => {
  const candidate = order.masterOrder.cartItem.candidate;
  const reviewGarments = getFuturePaymentReviewGarments(candidate);
  const pictureByGarmentKey = new Map(
    getOrderGarmentPictures(candidate, fabrics, { ownerUid: order.ownerUid }).map(
      (picture) => [picture.garmentKey, picture],
    ),
  );
  const snapshotByGarmentKey = new Map(
    candidate.occurrenceStyleSnapshots.map((snapshot) => [
      snapshot.occurrence.garmentKey,
      snapshot,
    ]),
  );

  // Personalized additions linked to their exact garment occurrence.
  const garmentKeyByOccurrenceKey = new Map(
    listPersonalizedEvaluationSeeds(candidate).map((seed) => [
      seed.occurrenceKey,
      seed.garmentKey,
    ]),
  );
  const additionalsByGarmentKey = new Map<string, GarmentOrderOverviewAdditional[]>();
  for (const line of presentPersonalizedAdditionLines(candidate, personalizedPrice)) {
    const garmentKey = garmentKeyByOccurrenceKey.get(line.occurrenceKey);
    if (!garmentKey) continue;
    const doNotSew = audience === "tailor" && line.status === "declined";
    const statusLabel = doNotSew
      ? TAILOR_DECLINED_DO_NOT_SEW_LABEL
      : audience === "tailor"
        ? personalizedAdditionOpsStatusLabel(line.status)
        : personalizedAdditionCustomerStatusLabel(line.status);
    const list = additionalsByGarmentKey.get(garmentKey) ?? [];
    list.push({
      occurrenceKey: line.occurrenceKey,
      requirementText: normalizeVisibleText(line.requirementText),
      status: line.status,
      statusLabel,
      evaluatedPriceLabel:
        line.amountCents !== null ? formatPersonalizedPriceEuros(line.amountCents) : null,
      tailorNote: line.tailorNote.trim() ? normalizeVisibleText(line.tailorNote) : null,
      doNotSew,
    });
    additionalsByGarmentKey.set(garmentKey, list);
  }

  // Wearer metadata from canonical WearerOrderStateV2 (or legacy single-bag measurements).
  const measurements = candidate.measurements;
  const isV2Wearers = isWearerOrderStateV2(measurements);
  const sortedWearers = isV2Wearers
    ? [...measurements.wearers].sort(
        (left, right) => left.presentationOrder - right.presentationOrder,
      )
    : [];
  const isMultiWearer = sortedWearers.length >= 2;
  const wearerById = new Map(
    sortedWearers.map((wearer) => [wearer.wearerId, wearer]),
  );

  // Customer measurement projections (reused directly from designStudioFuturePaymentReview.ts).
  const customerSections =
    audience === "customer" && isMultiWearer
      ? getFuturePaymentReviewWearerMeasurementSections(candidate)
      : [];
  const customerSectionByWearerId = new Map(
    customerSections.map((section) => [section.wearerId, section]),
  );
  const customerSoloGroups =
    audience === "customer" && !isMultiWearer
      ? getFuturePaymentReviewMeasurementGroups(candidate)
      : [];
  const customerOnsiteWearers =
    audience === "customer"
      ? getFuturePaymentReviewOnsiteWearers(candidate)
      : [];
  const customerOnsiteByWearerId = new Map(
    customerOnsiteWearers.map((entry) => [entry.wearerId, entry]),
  );

  // Tailor measurement projection (reused directly from tailoringMeasurementProjection.ts).
  const tailorReadouts: readonly TailoringWearerReadout[] =
    audience === "tailor"
      ? projectTailoringMeasurementReadout(
          measurements,
          Object.fromEntries(
            candidate.garments.map((garment) => [garment.garmentKey, garment.garmentType]),
          ),
          Object.fromEntries(
            candidate.garments.map((garment) => [garment.garmentKey, garment.demographic]),
          ),
        ) ?? []
      : [];
  const tailorReadoutByWearerId = new Map(
    tailorReadouts.map((readout) => [readout.wearerId, readout]),
  );

  const resolveGarmentOwner = (
    garmentKey: string,
  ): { wearerId: string | null; wearerName: string | null; route: SelectedMeasurementMethod | undefined } => {
    if (isV2Wearers) {
      if (isMultiWearer) {
        const wearerId = measurements.assignmentByGarmentKey[garmentKey] ?? null;
        const wearer = wearerId ? wearerById.get(wearerId) : undefined;
        return {
          wearerId: wearer?.wearerId ?? null,
          wearerName: wearer
            ? wearerPublicLabel(wearer.displayName, wearer.presentationOrder)
            : null,
          route: wearer?.measurement.route,
        };
      }
      const sole = sortedWearers[0];
      return {
        wearerId: sole?.wearerId ?? null,
        wearerName: namedSoleWearer(sole?.displayName),
        route: sole?.measurement.route,
      };
    }
    return {
      wearerId: null,
      wearerName: null,
      route: isFutureMeasurementStateV1(measurements) ? measurements.route : undefined,
    };
  };

  const garments: GarmentOrderOverviewItem[] = reviewGarments.map(
    ({ garment, fabricAllocations, customDetails }) => {
      const garmentLabel = formatCustomDetailsGarmentLabel(garment.label);
      const snapshot = snapshotByGarmentKey.get(garment.garmentKey);
      const designStyle: GarmentOrderOverviewDesignStyle =
        snapshot?.sourceKind === "catalogue" && snapshot.catalogue
          ? {
              kind: "catalogue",
              label: normalizeVisibleText(snapshot.catalogue.name),
              publicRevision: snapshot.catalogue.publicRevision,
            }
          : snapshot?.sourceKind === "uploaded" && snapshot.uploaded
            ? {
                kind: "uploaded",
                label:
                  audience === "tailor" && snapshot.uploaded.displayLabel.trim()
                    ? `Uploaded design (${normalizeVisibleText(snapshot.uploaded.displayLabel)})`
                    : "Uploaded design",
                publicRevision: null,
              }
            : {
                kind: "missing",
                label: "Not recorded",
                publicRevision: null,
              };

      const fabricsList: GarmentOrderOverviewFabric[] = fabricAllocations.map(
        (allocation) => ({
          allocationId: allocation.allocationId,
          fabricName: normalizeVisibleText(allocation.fabricName),
          fabricCode: allocation.fabricCode,
          capacityLabel:
            allocation.capacityUnits > 0
              ? `${formatCustomerFacingFabricCapacityAmount(allocation.capacityUnits)} ${formatCustomerFacingFabricCapacityNoun(allocation.capacityUnits)}`
              : null,
        }),
      );

      const sleeveLabel = resolveGarmentSleeveLabel({
        garmentKey: garment.garmentKey,
        garmentLabel,
        construction: garment.construction,
        customDetails,
      });

      const filteredCustomDetails = filterOverviewCustomDetails(
        customDetails,
        sleeveLabel,
      );

      const owner = resolveGarmentOwner(garment.garmentKey);

      let garmentMeasurementBlock: GarmentOrderOverviewMeasurements;
      if (audience === "tailor") {
        const readout =
          (owner.wearerId ? tailorReadoutByWearerId.get(owner.wearerId) : undefined) ??
          tailorReadouts.find((entry) =>
            entry.garments.some((g) => g.garmentKey === garment.garmentKey),
          ) ??
          (tailorReadouts.length === 1 ? tailorReadouts[0] : undefined);
        const garmentReadout = readout?.garments.find(
          (g) => g.garmentKey === garment.garmentKey,
        );
        const isOnsite =
          isOnsitePhysicalMeasurementMethod(owner.route) ||
          readout?.methodNote === MEASUREMENT_ONSITE_STAFF_METHOD_NOTE;
        garmentMeasurementBlock = {
          wearerId: readout?.wearerId ?? owner.wearerId,
          isOnsite,
          methodLabel: readout?.methodLabel ?? null,
          methodNote: readout?.methodNote ?? null,
          sharedGroupTitle: readout && readout.shared.length > 0 ? "Shared body measurements" : null,
          sharedMeasurements: (readout?.shared ?? []).map(formatTailorMeasurementEntry),
          garmentMeasurements: (garmentReadout?.values ?? []).map(formatTailorMeasurementEntry),
        };
      } else if (isMultiWearer) {
        const section = owner.wearerId
          ? customerSectionByWearerId.get(owner.wearerId)
          : undefined;
        const onsite = owner.wearerId
          ? customerOnsiteByWearerId.get(owner.wearerId)
          : undefined;
        const isOnsite =
          Boolean(onsite) || isOnsitePhysicalMeasurementMethod(section?.route ?? owner.route);
        const sharedGroup = section?.groups.find((group) => group.garmentKey === null);
        const garmentGroup = section?.groups.find(
          (group) => group.garmentKey === garment.garmentKey,
        );
        garmentMeasurementBlock = {
          wearerId: owner.wearerId,
          isOnsite,
          onsiteAcknowledged: onsite?.acknowledged ?? section?.onsiteBookingAcknowledged,
          methodLabel: isOnsite
            ? MEASUREMENT_ONSITE_PHYSICAL_LABEL
            : formatCustomerMethodLabel(section?.route ?? owner.route),
          methodNote: formatCustomerMethodNote(section?.route ?? owner.route),
          sharedGroupTitle: sharedGroup ? normalizeVisibleText(sharedGroup.title) : null,
          sharedMeasurements: (sharedGroup?.items ?? []).map(formatCustomerMeasurementEntry),
          garmentMeasurements: (garmentGroup?.items ?? []).map(formatCustomerMeasurementEntry),
        };
      } else {
        const onsite = customerOnsiteWearers[0];
        const isOnsite =
          Boolean(onsite) || isOnsitePhysicalMeasurementMethod(owner.route);
        const sharedGroup = customerSoloGroups.find((group) => group.garmentKey === null);
        const garmentGroup = customerSoloGroups.find(
          (group) => group.garmentKey === garment.garmentKey,
        );
        garmentMeasurementBlock = {
          wearerId: onsite?.wearerId ?? owner.wearerId,
          isOnsite,
          onsiteAcknowledged: onsite?.acknowledged,
          methodLabel: isOnsite
            ? MEASUREMENT_ONSITE_PHYSICAL_LABEL
            : formatCustomerMethodLabel(owner.route),
          methodNote: formatCustomerMethodNote(owner.route),
          sharedGroupTitle: sharedGroup ? normalizeVisibleText(sharedGroup.title) : null,
          sharedMeasurements: (sharedGroup?.items ?? []).map(formatCustomerMeasurementEntry),
          garmentMeasurements: (garmentGroup?.items ?? []).map(formatCustomerMeasurementEntry),
        };
      }

      return {
        garmentKey: garment.garmentKey,
        garmentLabel,
        role: garment.role,
        roleLabel: garment.role === "additional" ? "Additional garment" : "Main garment",
        wearerName: owner.wearerName,
        wearerId: owner.wearerId,
        designStyle,
        fabrics: fabricsList,
        sleeveLabel,
        customDetails: filteredCustomDetails,
        additionals: additionalsByGarmentKey.get(garment.garmentKey) ?? [],
        measurements: garmentMeasurementBlock,
        picture: pictureByGarmentKey.get(garment.garmentKey) ?? null,
      };
    },
  );

  const wearerGroups = isMultiWearer
    ? buildWearerGroups(
        sortedWearers.map((wearer) => ({
          wearerId: wearer.wearerId,
          label: wearerPublicLabel(wearer.displayName, wearer.presentationOrder),
        })),
        garments,
      )
    : null;

  const customerInfo = candidate.shipping.state.customerInformation;
  const customerName =
    customerInfo.fullName?.trim() || order.customer.fullName?.trim() || null;
  const customerEmail =
    customerInfo.email?.trim() || order.customer.email?.trim() || null;

  return {
    orderId: order.orderId,
    title:
      audience === "tailor"
        ? `Tailor Production Sheet — ${order.orderId}`
        : `Order placed ${formatCustomerOrderDate(order.persistedAt)}`,
    orderDateLabel: formatCustomerOrderDate(order.persistedAt),
    orderTypeLabel: resolveOrderTypeLabel(candidate),
    customerName,
    customerEmail,
    audience,
    isDraft: false,
    workshopStatusLabel: workshop?.status ?? null,
    isMultiWearer,
    garments,
    wearerGroups,
  };
};

export interface BuildGarmentOrderOverviewFromStudioSummaryInput {
  readonly summary: FutureDesignStudioSummary;
  readonly orderContext?: CustomerOrderContextPresentation | null;
  readonly fabrics?: readonly Fabric[];
  readonly measurementState?: FutureMeasurementStateV1 | WearerOrderStateV2 | null;
  readonly uploadedDesignPreviewUrls?: Readonly<Record<string, string | null | undefined>>;
}

export const buildGarmentOrderOverviewFromStudioSummary = ({
  summary,
  orderContext = null,
  fabrics = [],
  uploadedDesignPreviewUrls = {},
}: BuildGarmentOrderOverviewFromStudioSummaryInput): GarmentOrderOverviewModel => {
  const fabricLookup = fabrics.length > 0 ? createFabricCatalogueLookup(fabrics) : undefined;
  const basePictures = getFuturePaymentReviewGarmentPictures(null, summary, {
    fabricLookup,
  });
  const pictureByGarmentKey = new Map<string, OrderGarmentPicture>(
    basePictures.map((picture) => {
      const overrideUrl = uploadedDesignPreviewUrls[picture.garmentKey]?.trim() || null;
      const merged: OrderGarmentPicture =
        overrideUrl && !picture.design.imageUrl
          ? {
              ...picture,
              design: {
                ...picture.design,
                imageUrl: overrideUrl,
              },
            }
          : picture;
      return [picture.garmentKey, merged];
    }),
  );

  const designStyleByGarmentKey = new Map(
    (summary.designStyleOccurrences ?? []).map((occurrence) => [
      occurrence.garmentKey,
      occurrence,
    ]),
  );
  const customDetailsByGarmentKey = new Map(
    summary.customDetailsSummary.map((group) => [group.garmentKey, group.occurrences]),
  );

  const summaryWearerGroups = summary.measurementSummary.wearerGroups ?? [];
  const personGroups = groupSummaryGarmentsByWearer(summary);
  const isMultiWearer = personGroups !== null;

  const wearerGroupByGarmentKey = new Map<
    string,
    (typeof summaryWearerGroups)[number]
  >();
  for (const wg of summaryWearerGroups) {
    for (const key of wg.garmentKeys) {
      wearerGroupByGarmentKey.set(key, wg);
    }
  }

  const soleNamedWearer =
    !isMultiWearer && summaryWearerGroups.length === 1
      ? namedSoleWearer(summaryWearerGroups[0]?.displayName)
      : null;

  const garments: GarmentOrderOverviewItem[] = summary.garmentSummary.map((garment) => {
    const garmentLabel = formatCustomDetailsGarmentLabel(garment.label);
    const styleOcc = designStyleByGarmentKey.get(garment.garmentKey);
    let designStyle: GarmentOrderOverviewDesignStyle;
    if (styleOcc && styleOcc.sourceKind === "catalogue" && styleOcc.status === "selected") {
      designStyle = {
        kind: "catalogue",
        label: normalizeVisibleText(styleOcc.name),
        publicRevision: null,
      };
    } else if (styleOcc && styleOcc.sourceKind === "uploaded" && styleOcc.status === "selected") {
      designStyle = {
        kind: "uploaded",
        label: "Uploaded design",
        publicRevision: null,
      };
    } else if (summary.designStyleSummary) {
      designStyle = {
        kind: "catalogue",
        label: normalizeVisibleText(summary.designStyleSummary.name),
        publicRevision: null,
      };
    } else {
      designStyle = {
        kind: "missing",
        label: "Not selected",
        publicRevision: null,
      };
    }

    const garmentFabrics: GarmentOrderOverviewFabric[] = summary.fabricSummary
      .filter((allocation) =>
        allocation.garments.some((assigned) => assigned.garmentKey === garment.garmentKey),
      )
      .map((allocation) => ({
        allocationId: allocation.allocationId,
        fabricName: normalizeVisibleText(allocation.fabricName),
        fabricCode: allocation.fabricCode,
        capacityLabel:
          allocation.capacityUnits > 0
            ? `${formatCustomerFacingFabricCapacityAmount(allocation.capacityUnits)} ${formatCustomerFacingFabricCapacityNoun(allocation.capacityUnits)}`
            : null,
      }));

    const rawDetails = customDetailsByGarmentKey.get(garment.garmentKey) ?? [];
    const sleeveLabel = resolveGarmentSleeveLabel({
      garmentKey: garment.garmentKey,
      garmentLabel,
      construction: garment.construction,
      customDetails: rawDetails,
    });

    const filteredCustomDetails = filterOverviewCustomDetails(
      rawDetails,
      sleeveLabel,
    );

    const additionals: GarmentOrderOverviewAdditional[] = rawDetails
      .filter((detail) => detail.priceStatus === "evaluation_required")
      .map((detail) => ({
        occurrenceKey: detail.occurrenceKey,
        requirementText: normalizeVisibleText(
          detail.personalizedText || detail.optionLabel,
        ),
        status: "draft" as const,
        statusLabel: "Evaluation after order",
        evaluatedPriceLabel: null,
        tailorNote: null,
        doNotSew: false,
      }));

    const assignedWearerGroup = wearerGroupByGarmentKey.get(garment.garmentKey);
    const wearerId = assignedWearerGroup?.wearerId ?? null;
    const wearerName = isMultiWearer
      ? assignedWearerGroup?.displayName ?? garment.wearerLabel ?? null
      : soleNamedWearer ?? namedSoleWearer(garment.wearerLabel);

    const activeRoute =
      isMultiWearer && assignedWearerGroup
        ? assignedWearerGroup.route
        : summary.measurementSummary.route;
    const isOnsite = isOnsitePhysicalMeasurementMethod(activeRoute);
    const sharedValues =
      isMultiWearer && assignedWearerGroup
        ? assignedWearerGroup.shared
        : summary.measurementSummary.shared;
    const garmentValues =
      (isMultiWearer && assignedWearerGroup
        ? assignedWearerGroup.byGarment
        : summary.measurementSummary.byGarment
      ).find((entry) => entry.garmentKey === garment.garmentKey)?.values ?? [];

    const measurements: GarmentOrderOverviewMeasurements = {
      wearerId,
      isOnsite,
      onsiteAcknowledged:
        isMultiWearer && assignedWearerGroup
          ? assignedWearerGroup.onsiteBookingAcknowledged
          : summary.measurementSummary.onsiteBookingAcknowledged,
      methodLabel: isOnsite
        ? MEASUREMENT_ONSITE_PHYSICAL_LABEL
        : formatCustomerMethodLabel(activeRoute),
      methodNote: formatCustomerMethodNote(activeRoute),
      sharedGroupTitle:
        sharedValues.length > 0
          ? wearerName && !isMultiWearer
            ? `${wearerName} - ${formatCustomerMethodLabel(activeRoute) ?? "Shared measurements"}`
            : "Shared measurements"
          : null,
      sharedMeasurements: sharedValues.map(formatSummaryMeasurementEntry),
      garmentMeasurements: garmentValues.map(formatSummaryMeasurementEntry),
    };

    return {
      garmentKey: garment.garmentKey,
      garmentLabel,
      role: garment.role,
      roleLabel: garment.role === "additional" ? "Additional garment" : "Main garment",
      wearerName,
      wearerId,
      designStyle,
      fabrics: garmentFabrics,
      sleeveLabel,
      customDetails: filteredCustomDetails,
      additionals,
      measurements,
      picture: pictureByGarmentKey.get(garment.garmentKey) ?? null,
    };
  });

  const wearerGroups =
    personGroups !== null
      ? personGroups.map<GarmentOrderOverviewWearerGroup>((group) => ({
          key: group.key,
          wearerId: group.key.startsWith("wearer:")
            ? group.key.slice("wearer:".length)
            : null,
          label: group.label,
          isUnassigned: group.kind === "unassigned",
          garments: group.garments
            .map((summaryGarment) =>
              garments.find((item) => item.garmentKey === summaryGarment.garmentKey),
            )
            .filter((item): item is GarmentOrderOverviewItem => Boolean(item)),
        }))
      : null;

  return {
    orderId: null,
    title: "Order Overview",
    orderDateLabel: null,
    orderTypeLabel: orderContext?.detailsOrderType ?? null,
    customerName: null,
    customerEmail: null,
    audience: "customer",
    isDraft: true,
    workshopStatusLabel: null,
    isMultiWearer,
    garments,
    wearerGroups,
  };
};
