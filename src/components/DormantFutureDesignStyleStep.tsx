import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Plus, Shirt, X } from "lucide-react";
import { getFabricGarmentLabel } from "../engine/FabricCapacityEngine";
import { getStep1GarmentPlainDescription } from "../utils/garmentConstructionPricing";
import {
  designStyleStepTargetsEqual,
  type DesignStyleStepCatalogMutationRequest,
  type DesignStyleStepCatalogueEntry,
  type DesignStyleStepClearMutationRequest,
  type DesignStyleStepOccurrencePresentation,
  type DesignStyleStepRuntimeStatus,
} from "../utils/designStyleStepRuntime";
import { garmentConstructionInclusionNote } from "../utils/designPriceBreakdownPresentation";
import { PRICING_CURRENCY_SYMBOL } from "../utils/money";
import type {
  CanonicalPhysicalGarmentType,
  DesignStyleCategory,
  GarmentConstructionPricingResolution,
  StyleCategory,
} from "../types";
import {
  normalizeDesignStyleCategoryName,
  sortDesignStyleCategories,
} from "../utils/designStyleCategories";
import {
  paginateDesignStyleEntries,
  getPaginationPageItems,
  STEP3_CATALOGUE_PAGE_SIZE,
} from "../utils/designStylePagination";
import {
  getGarmentTypeStepLabel,
  Step1GarmentReferencePhoto,
} from "./GarmentTypeStep";
import {
  getStep1GarmentReferenceAlt,
  getStep1GarmentReferenceImage,
  isStep1GarmentReferenceType,
} from "../utils/step1GarmentReferenceImages";
import {
  DesignStudioStepActions,
  studioOutlinedNavInteractionClass,
} from "./DesignStudioBackButton";
import { formatDesignStudioStepCounter } from "../utils/designSourceJourney";
import { useReportDesignStudioBlockingOverlay } from "./designStudioBlockingOverlay";
import { resolveDesignStyleOccurrenceCardPreview } from "../utils/designStyleOccurrencePreview";
import { DesignStyleImage } from "./DesignStyleImage";
import { DesignStyleSleeveBadge } from "./DesignStyleSleeveBadge";
import {
  DESIGN_STYLE_CARD_IMAGE_PRESET,
  DESIGN_STYLE_DIALOG_IMAGE_PRESET,
  DESIGN_STYLE_THUMB_IMAGE_PRESET,
} from "../utils/optimizedImageUrl";

interface DormantFutureDesignStyleStepProps {
  occurrences: readonly DesignStyleStepOccurrencePresentation[];
  /**
   * Optional Your Garments display names keyed by exact garmentKey.
   * Absent keys keep the existing broad occurrence label.
   */
  constructionDisplayLabelByGarmentKey?: Readonly<Record<string, string>>;
  activeOccurrenceTarget: DesignStyleStepOccurrencePresentation["target"] | null;
  catalogueEntries: readonly DesignStyleStepCatalogueEntry[];
  designStyleCategories?: readonly DesignStyleCategory[];
  clearRequest: DesignStyleStepClearMutationRequest | null;
  clearRequests?: readonly DesignStyleStepClearMutationRequest[];
  runtimeStatus: DesignStyleStepRuntimeStatus;
  completedCount: number;
  totalCount: number;
  exactSetComplete: boolean;
  reviewMessage: string | null;
  mutationError: string | null;
  /** A saved draft could not be restored and an editable empty ledger replaced it for this visit. */
  draftHydrationFailed?: boolean;
  /** A saved draft could not be restored and no editable ledger is available. */
  draftHydrationUnrecoverable?: boolean;
  draftHydrationFailureReason?: string | null;
  /** Garments whose guest-owned photos were removed at sign-in and still have no design. */
  removedGuestUploadGarmentLabels?: readonly string[];
  uploadState?: {
    readonly status: "idle" | "pending" | "success" | "error";
    readonly message?: string;
    readonly previewUrl?: string | null;
    readonly uploadedSourceRef?: string | null;
    readonly sourceKey?: string | null;
  };
  /** Per-occurrence upload status; overrides uploadState for matching tokens. */
  uploadStateByOccurrenceToken?: Readonly<
    Record<
      string,
      {
        readonly status: "idle" | "pending" | "success" | "error";
        readonly message?: string;
        readonly previewUrl?: string | null;
        readonly uploadedSourceRef?: string | null;
        readonly sourceKey?: string | null;
      }
    >
  >;
  /** True while any uploaded-design coordinator operation is in flight. */
  uploadOperationBusy?: boolean;
  /** Private uploaded-image previews keyed by exact physical occurrence token. */
  selectedDesignPreviewByOccurrenceToken?: Readonly<Record<string, string>>;
  stagePrice: number | null;
  orderType?: string | null;
  isCatalogueLoading?: boolean;
  stylesLoadState?: "loading" | "ready" | "error";
  additionalGarmentOptions?: readonly {
    readonly garmentType: CanonicalPhysicalGarmentType;
    readonly construction: GarmentConstructionPricingResolution;
  }[];
  reuseFabricPending?: boolean;
  reuseAddedOccurrence?: {
    readonly garmentKey: string;
    readonly styleId: string;
  } | null;
  /** Set only by a completed intentional Design Style assignment. */
  assignmentFeedback?: {
    readonly target: DesignStyleStepOccurrencePresentation["target"];
    readonly eventId: number;
  } | null;
  onAssignmentFeedbackHandled?: (eventId: number) => void;
  onSelectOccurrence: (
    target: DesignStyleStepOccurrencePresentation["target"],
  ) => void;
  onAssignCatalogueStyle: (
    requests: readonly DesignStyleStepCatalogMutationRequest[],
  ) => void;
  onClearAssignment: (request: DesignStyleStepClearMutationRequest) => void;
  onClearAllAssignments?: () => void;
  onSelectUploadFile?: (
    target: DesignStyleStepOccurrencePresentation["target"],
    file: File,
  ) => void;
  onAddAdditionalGarment?: (
    garmentType: CanonicalPhysicalGarmentType,
    triggerElement: HTMLElement,
    context: { readonly origin: "design_style_reuse"; readonly styleId: string },
  ) => void;
  onReuseAddedOccurrenceHandled?: (garmentKey: string) => void;
  onBack: () => void;
  onReturnToGarmentType: () => void;
  onContinue: () => void;
  incompleteFocusRequestId?: number | null;
  incompleteFocusOccurrenceToken?: string | null;
  onIncompleteFocusHandled?: (requestId: number) => void;
  /** Catalogue id handed off from Explore Design Styles, when one is active. */
  galleryStyleId?: string | null;
}

const AUDIENCE_FILTER_LABELS: Readonly<
  Record<StyleCategory["gender"], string>
> = {
  male: "Men",
  female: "Women",
  unisex: "Unisex",
  couple: "Couples",
  family: "Families",
};

const AUDIENCE_FILTER_ORDER: readonly StyleCategory["gender"][] = [
  "male",
  "female",
  "unisex",
  "couple",
  "family",
];

const formatDisplayStyleLabel = (style: StyleCategory): string => {
  return String(style.name ?? "").trim();
};

const formatReferenceGarmentTypes = (
  garmentTypes: readonly CanonicalPhysicalGarmentType[],
): string => garmentTypes.map(getFabricGarmentLabel).join(", ");

const getFocusableElements = (container: HTMLElement): HTMLElement[] =>
  Array.from(
    container.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter(
    (element) =>
      !element.hasAttribute("disabled") &&
      element.getAttribute("aria-hidden") !== "true",
  );

const yourGarmentsDisplayLabel = (
  occurrence: DesignStyleStepOccurrencePresentation,
  constructionDisplayLabelByGarmentKey: Readonly<Record<string, string>> | undefined,
): string => {
  const projected =
    constructionDisplayLabelByGarmentKey?.[occurrence.target.garmentKey];
  return typeof projected === "string" && projected.trim().length > 0
    ? projected
    : occurrence.label;
};

const isAdditionalDesignStyleOccurrence = (
  occurrence: DesignStyleStepOccurrencePresentation,
): boolean => occurrence.target.garmentKey.startsWith("additional:");

const assignmentListClassName = (count: number): string =>
  `mt-2 overflow-hidden rounded-xl border border-heritage-green/15 bg-white max-sm:[&>*+*]:border-t max-sm:[&>*+*]:border-heritage-green/15${count > 2 ? " divide-y divide-heritage-green/15" : ""
  }`;

/**
 * Soft gold beam on the "X of N garments assigned" pill while Continue to
 * Custom Details is locked. Slower and softer than the note under Continue.
 * Reduced motion: no animation, a steady heritage gold border.
 */
export const STEP3_PROGRESS_BEAM_CLASS =
  "motion-safe:animate-step3-progress-beam motion-reduce:animate-none motion-reduce:border-heritage-gold";

/** Soft gold beam on the note under the locked bottom Continue. */
export const STEP3_CONTINUE_NOTE_BEAM_CLASS =
  "motion-safe:animate-step3-continue-note-beam motion-reduce:animate-none motion-reduce:border-heritage-gold";

/** One short gold pulse on the garment card a locked Continue jumps to. None for reduced motion. */
export const STEP3_CONTINUE_TARGET_PULSE_CLASS =
  "motion-safe:animate-step3-continue-target-pulse";

const STEP3_CONTINUE_TARGET_PULSE_MS = 1200;

export const STEP3_CONTINUE_NOTE_ID = "design-style-continue-lock-note";

const DesignStyleCatalogueCardImage = ({
  imageUrl,
  alt,
  styleId,
}: {
  imageUrl: string | null | undefined;
  alt: string;
  styleId: string;
}) => (
  <DesignStyleImage
    imageUrl={imageUrl}
    alt={alt}
    preset={DESIGN_STYLE_CARD_IMAGE_PRESET}
    surface="design-style-card"
    reportCode={styleId}
    imgClassName="h-full w-full object-contain"
    fallbackClassName="flex h-full flex-col items-center justify-center gap-2 px-4 text-center text-xs text-heritage-ink/45"
    imgDataAttributes={{ "data-style-card-image": "true" }}
    fallbackDataAttributes={{ "data-style-card-image-fallback": "true" }}
  />
);

export const DormantFutureDesignStyleStep = ({
  occurrences,
  constructionDisplayLabelByGarmentKey,
  activeOccurrenceTarget,
  catalogueEntries,
  designStyleCategories = [],
  clearRequest,
  clearRequests = [],
  runtimeStatus,
  completedCount,
  totalCount,
  exactSetComplete,
  reviewMessage,
  mutationError,
  draftHydrationFailed = false,
  draftHydrationUnrecoverable = false,
  draftHydrationFailureReason = null,
  removedGuestUploadGarmentLabels = [],
  uploadState = { status: "idle" },
  uploadStateByOccurrenceToken = {},
  uploadOperationBusy = false,
  selectedDesignPreviewByOccurrenceToken = {},
  stagePrice,
  orderType = null,
  isCatalogueLoading = false,
  stylesLoadState = "ready",
  additionalGarmentOptions = [],
  reuseFabricPending = false,
  reuseAddedOccurrence = null,
  assignmentFeedback = null,
  onAssignmentFeedbackHandled,
  onSelectOccurrence,
  onAssignCatalogueStyle,
  onClearAssignment,
  onClearAllAssignments,
  onSelectUploadFile,
  onAddAdditionalGarment,
  onReuseAddedOccurrenceHandled,
  onBack,
  onReturnToGarmentType,
  onContinue,
  incompleteFocusRequestId = null,
  incompleteFocusOccurrenceToken = null,
  onIncompleteFocusHandled,
  galleryStyleId = null,
}: DormantFutureDesignStyleStepProps) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const lastHandledIncompleteFocusRequestIdRef = useRef<number | null>(null);
  const dialogContentRef = useRef<HTMLDivElement | null>(null);
  const dialogInitialFocusRef = useRef<HTMLButtonElement | null>(null);
  const dialogTriggerRef = useRef<HTMLElement | null>(null);
  const detailsDialogRef = useRef<HTMLDivElement | null>(null);
  const detailsCloseRef = useRef<HTMLButtonElement | null>(null);
  const detailsTriggerRef = useRef<HTMLElement | null>(null);
  const allDesignsRef = useRef<HTMLDivElement | null>(null);
  const mappingsSectionRef = useRef<HTMLElement | null>(null);
  const continueTargetPulseTimerRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const continueTargetFrameRef = useRef<number | null>(null);
  const continueActionRef = useRef<HTMLDivElement | null>(null);
  const previousExactSetCompleteRef = useRef(exactSetComplete);
  const completingAssignmentScrollYRef = useRef<number | null>(null);
  const garmentCardRefs = useRef(new Map<string, HTMLElement>());
  const assignmentFeedbackFrameRef = useRef<number | null>(null);
  const assignmentFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const incompleteFocusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const continueFocusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const handledAssignmentFeedbackIdRef = useRef<number | null>(null);
  const mappingScrollTopRef = useRef(0);
  const hasSeenReuseFabricRef = useRef(false);
  const handledReuseAddedOccurrenceRef = useRef<string | null>(null);
  const [pendingEntry, setPendingEntry] =
    useState<DesignStyleStepCatalogueEntry | null>(null);
  const [detailsEntry, setDetailsEntry] =
    useState<DesignStyleStepCatalogueEntry | null>(null);
  useReportDesignStudioBlockingOverlay(
    "design-style-step",
    pendingEntry !== null || detailsEntry !== null,
  );
  const [selectedOccurrenceTokens, setSelectedOccurrenceTokens] = useState<
    ReadonlySet<string>
  >(new Set());
  // Rows with another design that the customer unlocked with "Change".
  const [unlockedOccurrenceTokens, setUnlockedOccurrenceTokens] = useState<
    ReadonlySet<string>
  >(new Set());
  const [dialogView, setDialogView] = useState<"mapping" | "add_garment">(
    "mapping",
  );
  const [highlightedOccurrenceToken, setHighlightedOccurrenceToken] = useState<
    string | null
  >(null);
  const [highlightPrefersReducedMotion, setHighlightPrefersReducedMotion] =
    useState(false);
  // Card a locked Continue (or the progress pill) jumped to: focusable while
  // targeted, and pulses once.
  const [continueTargetToken, setContinueTargetToken] = useState<
    string | null
  >(null);
  const [continueTargetPulseToken, setContinueTargetPulseToken] = useState<
    string | null
  >(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [selectedAudience, setSelectedAudience] = useState<string>("all");
  const [categorySheetOpen, setCategorySheetOpen] = useState(false);
  const categoryFilterRowRef = useRef<HTMLDivElement | null>(null);
  const audienceFilterRowRef = useRef<HTMLDivElement | null>(null);
  const [cataloguePage, setCataloguePage] = useState(1);
  const dialogTitleId = useId();
  const dialogDescriptionId = useId();
  const uploadInputIdPrefix = useId();
  const catalogueReady = stylesLoadState === "ready";
  const mutationsEnabled =
    catalogueReady && (runtimeStatus === "ready" || runtimeStatus === "review");
  const visibleCategories = useMemo(
    () =>
      sortDesignStyleCategories(
        designStyleCategories.filter(
          (category) =>
            category.enabled &&
            catalogueEntries.some((entry) =>
              entry.style.categoryIds?.includes(category.id),
            ),
        ),
      ),
    [designStyleCategories, catalogueEntries],
  );
  const availableAudiences = useMemo(
    () =>
      AUDIENCE_FILTER_ORDER.filter((audience) =>
        catalogueEntries.some((entry) => entry.style.gender === audience),
      ),
    [catalogueEntries],
  );
  useEffect(() => {
    if (
      selectedCategoryId !== "all" &&
      !visibleCategories.some((category) => category.id === selectedCategoryId)
    ) {
      setSelectedCategoryId("all");
    }
  }, [selectedCategoryId, visibleCategories]);
  useEffect(() => {
    if (
      selectedAudience !== "all" &&
      !availableAudiences.includes(
        selectedAudience as StyleCategory["gender"],
      )
    ) {
      setSelectedAudience("all");
    }
  }, [selectedAudience, availableAudiences]);

  // Reset catalogue page to 1 when category or audience filter changes
  useEffect(() => {
    setCataloguePage(1);
  }, [selectedCategoryId, selectedAudience]);

  // Auto-scroll active category/audience filter chip into view on mobile
  useEffect(() => {
    const activeCatChip = categoryFilterRowRef.current?.querySelector<HTMLElement>(
      '[aria-pressed="true"]',
    );
    activeCatChip?.scrollIntoView?.({
      behavior: "smooth",
      block: "nearest",
      inline: "center",
    });
  }, [selectedCategoryId]);

  useEffect(() => {
    const activeAudChip = audienceFilterRowRef.current?.querySelector<HTMLElement>(
      '[aria-pressed="true"]',
    );
    activeAudChip?.scrollIntoView?.({
      behavior: "smooth",
      block: "nearest",
      inline: "center",
    });
  }, [selectedAudience]);

  const filteredCatalogueEntries = useMemo(
    () =>
      catalogueEntries.filter((entry) => {
        if (
          selectedCategoryId !== "all" &&
          !entry.style.categoryIds?.includes(selectedCategoryId)
        ) {
          return false;
        }
        if (
          selectedAudience !== "all" &&
          entry.style.gender !== selectedAudience
        ) {
          return false;
        }
        return true;
      }),
    [catalogueEntries, selectedCategoryId, selectedAudience],
  );

  // Paginate the filtered catalogue entries
  const paginatedCatalogue = useMemo(
    () =>
      paginateDesignStyleEntries(
        filteredCatalogueEntries,
        cataloguePage,
        STEP3_CATALOGUE_PAGE_SIZE,
      ),
    [filteredCatalogueEntries, cataloguePage],
  );
  const hasAnySelectedStyle = useMemo(
    () =>
      filteredCatalogueEntries.some(
        (candidate) => candidate.selectedOccurrenceLabels.length > 0,
      ),
    [filteredCatalogueEntries],
  );

  // Keep cataloguePage clamped if catalogue shrinks dynamically
  useEffect(() => {
    if (cataloguePage > paginatedCatalogue.totalPages) {
      setCataloguePage(paginatedCatalogue.totalPages);
    }
  }, [cataloguePage, paginatedCatalogue.totalPages]);

  const handleCataloguePageChange = (nextPage: number) => {
    const clampedPage = Math.max(
      1,
      Math.min(nextPage, paginatedCatalogue.totalPages),
    );
    if (clampedPage === paginatedCatalogue.page) {
      return;
    }
    setCataloguePage(clampedPage);
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    allDesignsRef.current?.scrollIntoView?.({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "start",
    });
  };

  const firstIncompleteOccurrence = occurrences.find(
    (occurrence) => occurrence.status !== "complete",
  );
  const showContinueLockNote =
    !exactSetComplete && Boolean(firstIncompleteOccurrence);
  const baseOccurrences = useMemo(
    () =>
      occurrences.filter(
        (occurrence) => !isAdditionalDesignStyleOccurrence(occurrence),
      ),
    [occurrences],
  );
  const additionalOccurrences = useMemo(
    () => occurrences.filter(isAdditionalDesignStyleOccurrence),
    [occurrences],
  );
  const showCatalogue =
    occurrences.length > 0 &&
    runtimeStatus !== "blocked" &&
    runtimeStatus !== "hydrating" &&
    catalogueReady;
  const highlightedOccurrence =
    occurrences.find(
      (occurrence) =>
        occurrence.target.occurrenceToken === highlightedOccurrenceToken,
    ) || null;

  useEffect(() => {
    const completedByThisAssignment =
      exactSetComplete && !previousExactSetCompleteRef.current;
    previousExactSetCompleteRef.current = exactSetComplete;
    if (
      !assignmentFeedback ||
      handledAssignmentFeedbackIdRef.current === assignmentFeedback.eventId
    ) {
      return;
    }
    const token = assignmentFeedback.target.occurrenceToken;
    const card = garmentCardRefs.current.get(token);
    if (!completedByThisAssignment && !card) return;

    if (assignmentFeedbackFrameRef.current !== null) {
      if (typeof window !== "undefined") {
        window.cancelAnimationFrame?.(assignmentFeedbackFrameRef.current);
      }
      assignmentFeedbackFrameRef.current = null;
    }
    if (assignmentFeedbackTimerRef.current !== null) {
      clearTimeout(assignmentFeedbackTimerRef.current);
      assignmentFeedbackTimerRef.current = null;
    }
    if (incompleteFocusTimerRef.current !== null) {
      clearTimeout(incompleteFocusTimerRef.current);
      incompleteFocusTimerRef.current = null;
    }
    if (continueFocusTimerRef.current !== null) {
      clearTimeout(continueFocusTimerRef.current);
      continueFocusTimerRef.current = null;
    }

    handledAssignmentFeedbackIdRef.current = assignmentFeedback.eventId;
    setHighlightedOccurrenceToken(token);
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setHighlightPrefersReducedMotion(prefersReducedMotion);
    const placeContinueFocus = () => {
      const savedScroll = completingAssignmentScrollYRef.current;
      completingAssignmentScrollYRef.current = null;
      if (savedScroll !== null && typeof window !== "undefined") {
        window.scrollTo({ top: savedScroll, behavior: "auto" });
      }
      const continueButton = continueActionRef.current?.querySelector(
        '[data-studio-nav="forward"]',
      );
      if (continueButton && "focus" in continueButton) {
        (continueButton as HTMLElement).focus();
      }
      assignmentFeedbackFrameRef.current = null;
    };
    const scheduleContinueFocus = () => {
      const run = () => {
        continueFocusTimerRef.current = null;
        placeContinueFocus();
      };
      const afterPaint = () => {
        assignmentFeedbackFrameRef.current = null;
        continueFocusTimerRef.current = setTimeout(run, 0);
      };
      // Dialog Apply unmounts first; Chromium restore lands one or two frames
      // later. Wait those frames, then a timeout, so Continue keeps focus.
      if (
        typeof window !== "undefined" &&
        typeof window.requestAnimationFrame === "function"
      ) {
        assignmentFeedbackFrameRef.current = window.requestAnimationFrame(
          () => {
            assignmentFeedbackFrameRef.current =
              window.requestAnimationFrame(afterPaint);
          },
        );
        return;
      }
      afterPaint();
    };
    const revealAssignment = () => {
      if (completedByThisAssignment) {
        scheduleContinueFocus();
        return;
      }
      card?.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "center",
      });
      card?.focus({ preventScroll: true });
      assignmentFeedbackFrameRef.current = null;
    };
    if (
      typeof window !== "undefined" &&
      typeof window.requestAnimationFrame === "function"
    ) {
      assignmentFeedbackFrameRef.current = window.requestAnimationFrame(revealAssignment);
    } else {
      revealAssignment();
    }
    assignmentFeedbackTimerRef.current = setTimeout(() => {
      assignmentFeedbackTimerRef.current = null;
      setHighlightedOccurrenceToken((current) =>
        current === token ? null : current,
      );
    }, 800);
    onAssignmentFeedbackHandled?.(assignmentFeedback.eventId);
  }, [assignmentFeedback, exactSetComplete, onAssignmentFeedbackHandled]);

  useEffect(() => {
    if (
      incompleteFocusRequestId == null ||
      !incompleteFocusOccurrenceToken ||
      lastHandledIncompleteFocusRequestIdRef.current === incompleteFocusRequestId
    ) {
      return;
    }
    lastHandledIncompleteFocusRequestIdRef.current = incompleteFocusRequestId;
    const token = incompleteFocusOccurrenceToken;
    if (assignmentFeedbackTimerRef.current !== null) {
      clearTimeout(assignmentFeedbackTimerRef.current);
      assignmentFeedbackTimerRef.current = null;
    }
    if (incompleteFocusTimerRef.current !== null) {
      clearTimeout(incompleteFocusTimerRef.current);
      incompleteFocusTimerRef.current = null;
    }
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setHighlightPrefersReducedMotion(prefersReducedMotion);
    setHighlightedOccurrenceToken(token);
    const focusCard = () => {
      const card = garmentCardRefs.current.get(token);
      card?.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "center",
      });
      card?.focus({ preventScroll: true });
    };
    if (
      typeof window !== "undefined" &&
      typeof window.requestAnimationFrame === "function"
    ) {
      window.requestAnimationFrame(focusCard);
    } else {
      focusCard();
    }
    incompleteFocusTimerRef.current = setTimeout(() => {
      incompleteFocusTimerRef.current = null;
      setHighlightedOccurrenceToken((current) =>
        current === token ? null : current,
      );
    }, 1200);
    onIncompleteFocusHandled?.(incompleteFocusRequestId);
  }, [
    incompleteFocusRequestId,
    incompleteFocusOccurrenceToken,
    onIncompleteFocusHandled,
  ]);

  useEffect(
    () => () => {
      if (
        assignmentFeedbackFrameRef.current !== null &&
        typeof window !== "undefined"
      ) {
        window.cancelAnimationFrame?.(assignmentFeedbackFrameRef.current);
      }
      if (assignmentFeedbackTimerRef.current !== null) {
        clearTimeout(assignmentFeedbackTimerRef.current);
      }
      if (incompleteFocusTimerRef.current !== null) {
        clearTimeout(incompleteFocusTimerRef.current);
      }
      if (continueFocusTimerRef.current !== null) {
        clearTimeout(continueFocusTimerRef.current);
      }
      if (continueTargetPulseTimerRef.current !== null) {
        clearTimeout(continueTargetPulseTimerRef.current);
      }
      if (
        continueTargetFrameRef.current !== null &&
        typeof window !== "undefined"
      ) {
        window.cancelAnimationFrame?.(continueTargetFrameRef.current);
      }
    },
    [],
  );

  /**
   * Locked Continue and the progress pill: scroll to the first garment that
   * still needs a design, focus it and pulse it once. Falls back to Your
   * Garments, then the catalogue, when that garment has no card. Never
   * continues.
   */
  const revealFirstIncompleteGarment = () => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const token = firstIncompleteOccurrence?.target.occurrenceToken ?? null;
    const card = token ? garmentCardRefs.current.get(token) : undefined;
    const target: HTMLElement | null =
      card ?? mappingsSectionRef.current ?? allDesignsRef.current;
    if (!target) return;
    target.scrollIntoView?.({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "center",
    });
    if (continueTargetPulseTimerRef.current !== null) {
      clearTimeout(continueTargetPulseTimerRef.current);
      continueTargetPulseTimerRef.current = null;
    }
    if (
      continueTargetFrameRef.current !== null &&
      typeof window !== "undefined"
    ) {
      window.cancelAnimationFrame?.(continueTargetFrameRef.current);
      continueTargetFrameRef.current = null;
    }
    const pulseToken = card && token ? token : null;
    setContinueTargetToken(pulseToken);
    // Clear first so a repeat tap restarts the one-shot pulse.
    setContinueTargetPulseToken(null);
    const focusAndPulse = () => {
      continueTargetFrameRef.current = null;
      target.focus?.({ preventScroll: true });
      if (!pulseToken) return;
      setContinueTargetPulseToken(pulseToken);
      continueTargetPulseTimerRef.current = setTimeout(() => {
        continueTargetPulseTimerRef.current = null;
        setContinueTargetPulseToken((current) =>
          current === pulseToken ? null : current,
        );
      }, STEP3_CONTINUE_TARGET_PULSE_MS);
    };
    if (
      typeof window !== "undefined" &&
      typeof window.requestAnimationFrame === "function"
    ) {
      continueTargetFrameRef.current =
        window.requestAnimationFrame(focusAndPulse);
    } else {
      focusAndPulse();
    }
  };

  const selectedOccurrences = useMemo(
    () =>
      occurrences.filter((occurrence) =>
        selectedOccurrenceTokens.has(occurrence.target.occurrenceToken),
      ),
    [occurrences, selectedOccurrenceTokens],
  );
  const currentStyleOccurrenceTokens = useMemo(
    () =>
      new Set(
        pendingEntry
          ? occurrences
            .filter(
              (occurrence) =>
                occurrence.assignment?.sourceKind === "catalog" &&
                occurrence.assignment.catalogStyleId === pendingEntry.style.id,
            )
            .map((occurrence) => occurrence.target.occurrenceToken)
          : [],
      ),
    [occurrences, pendingEntry],
  );
  const selectionMatchesCurrentStyle =
    selectedOccurrenceTokens.size === currentStyleOccurrenceTokens.size &&
    [...selectedOccurrenceTokens].every((token) =>
      currentStyleOccurrenceTokens.has(token),
    );
  const mismatchOccurrences = useMemo(() => {
    if (!pendingEntry || pendingEntry.referenceGarmentTypes.length === 0) return [];
    const referenceTypes = new Set(pendingEntry.referenceGarmentTypes);
    return selectedOccurrences.filter(
      (occurrence) => !referenceTypes.has(occurrence.garmentType),
    );
  }, [pendingEntry, selectedOccurrences]);
  const allCurrentOccurrencesUsePendingEntry = Boolean(
    pendingEntry &&
    occurrences.length > 0 &&
    occurrences.every(
      (occurrence) =>
        occurrence.assignment?.sourceKind === "catalog" &&
        occurrence.assignment.catalogStyleId === pendingEntry.style.id,
    ),
  );
  const canApplyMapping =
    !selectionMatchesCurrentStyle &&
    selectedOccurrences.length > 0 &&
    selectedOccurrences.every(
      (occurrence) =>
        Boolean(
          pendingEntry?.requestsByOccurrenceToken[
          occurrence.target.occurrenceToken
          ],
        ),
    );
  const applyMappingLabel = selectionMatchesCurrentStyle
    ? "No changes"
    : `Apply to ${selectedOccurrences.length} ${selectedOccurrences.length === 1 ? "garment" : "garments"
    }`;

  const restoreMappingScroll = () => {
    if (typeof window === "undefined") return;
    window.requestAnimationFrame(() => {
      if (dialogContentRef.current) {
        dialogContentRef.current.scrollTop = mappingScrollTopRef.current;
      }
    });
  };

  const returnToMappingDialog = () => {
    setDialogView("mapping");
    restoreMappingScroll();
  };

  const closeDialog = () => {
    setPendingEntry(null);
    setSelectedOccurrenceTokens(new Set());
    setUnlockedOccurrenceTokens(new Set());
    setDialogView("mapping");
    mappingScrollTopRef.current = 0;
    dialogTriggerRef.current?.focus?.();
  };

  const openDialog = (
    entry: DesignStyleStepCatalogueEntry,
    trigger: HTMLElement,
  ) => {
    if (!mutationsEnabled) return;
    dialogTriggerRef.current = trigger;
    setPendingEntry(entry);
    setDialogView("mapping");
    setUnlockedOccurrenceTokens(new Set());
    setSelectedOccurrenceTokens(
      new Set(
        occurrences
          .filter(
            (occurrence) =>
              occurrence.assignment?.sourceKind === "catalog" &&
              occurrence.assignment.catalogStyleId === entry.style.id,
          )
          .map((occurrence) => occurrence.target.occurrenceToken),
      ),
    );
  };

  const closeDetails = () => {
    setDetailsEntry(null);
    detailsTriggerRef.current?.focus?.();
  };

  const openDetails = (
    entry: DesignStyleStepCatalogueEntry,
    trigger: HTMLElement,
  ) => {
    detailsTriggerRef.current = trigger;
    setDetailsEntry(entry);
  };

  const chooseStyleFromDetails = () => {
    if (!detailsEntry || !mutationsEnabled) return;
    const trigger = detailsTriggerRef.current;
    if (!trigger) return;
    const entry = detailsEntry;
    setDetailsEntry(null);
    openDialog(entry, trigger);
  };

  const applyMapping = () => {
    if (!pendingEntry || !canApplyMapping) return;
    const requests = selectedOccurrences.flatMap((occurrence) => {
      const request =
        pendingEntry.requestsByOccurrenceToken[
        occurrence.target.occurrenceToken
        ];
      return request ? [request] : [];
    });
    if (requests.length !== selectedOccurrences.length) return;
    const completesDesignStep = occurrences.every(
      (occurrence) =>
        occurrence.status === "complete" ||
        selectedOccurrenceTokens.has(occurrence.target.occurrenceToken),
    );
    if (completesDesignStep && typeof window !== "undefined") {
      completingAssignmentScrollYRef.current = window.scrollY;
    }
    setPendingEntry(null);
    setSelectedOccurrenceTokens(new Set());
    setUnlockedOccurrenceTokens(new Set());
    onAssignCatalogueStyle(requests);
    if (!completesDesignStep) {
      dialogTriggerRef.current?.focus?.();
    }
  };

  useEffect(() => {
    if (!pendingEntry) return;
    if (typeof document === "undefined" || !document.body?.style) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [pendingEntry]);

  useEffect(() => {
    if (!detailsEntry) return;
    if (typeof document === "undefined" || !document.body?.style) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [detailsEntry]);

  useEffect(() => {
    if (!pendingEntry) return;
    (dialogInitialFocusRef.current || dialogRef.current)?.focus?.();
  }, [pendingEntry]);

  useEffect(() => {
    if (!detailsEntry) return;
    (detailsCloseRef.current || detailsDialogRef.current)?.focus?.();
  }, [detailsEntry]);

  useEffect(() => {
    if (!pendingEntry) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDialog();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = getFocusableElements(dialog);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    dialog.addEventListener("keydown", handleKeyDown);
    return () => dialog.removeEventListener("keydown", handleKeyDown);
  }, [pendingEntry]);

  useEffect(() => {
    if (!detailsEntry) return;
    const dialog = detailsDialogRef.current;
    if (!dialog) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDetails();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = getFocusableElements(dialog);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    dialog.addEventListener("keydown", handleKeyDown);
    return () => dialog.removeEventListener("keydown", handleKeyDown);
  }, [detailsEntry]);

  useEffect(() => {
    if (!pendingEntry) return;
    const currentEntry = catalogueEntries.find(
      (entry) => entry.style.id === pendingEntry.style.id,
    );
    if (!currentEntry) {
      setPendingEntry(null);
      setSelectedOccurrenceTokens(new Set());
      setUnlockedOccurrenceTokens(new Set());
      return;
    }
    if (currentEntry !== pendingEntry) setPendingEntry(currentEntry);
  }, [catalogueEntries, pendingEntry]);

  useEffect(() => {
    if (reuseFabricPending) {
      hasSeenReuseFabricRef.current = true;
      return;
    }
    if (!hasSeenReuseFabricRef.current) return;
    hasSeenReuseFabricRef.current = false;
    returnToMappingDialog();
  }, [reuseFabricPending]);

  useEffect(() => {
    if (!reuseAddedOccurrence) {
      handledReuseAddedOccurrenceRef.current = null;
      return;
    }
    if (
      !pendingEntry ||
      reuseAddedOccurrence.styleId !== pendingEntry.style.id
    ) {
      return;
    }
    const addedOccurrence = occurrences.find(
      (occurrence) =>
        occurrence.target.garmentKey === reuseAddedOccurrence.garmentKey,
    );
    if (!addedOccurrence) return;
    const handledKey = `${reuseAddedOccurrence.styleId}:${reuseAddedOccurrence.garmentKey}`;
    if (handledReuseAddedOccurrenceRef.current === handledKey) return;
    handledReuseAddedOccurrenceRef.current = handledKey;
    setSelectedOccurrenceTokens((current) => {
      if (current.has(addedOccurrence.target.occurrenceToken)) return current;
      const next = new Set(current);
      next.add(addedOccurrence.target.occurrenceToken);
      return next;
    });
    setDialogView("mapping");
    restoreMappingScroll();
    onReuseAddedOccurrenceHandled?.(reuseAddedOccurrence.garmentKey);
  }, [
    occurrences,
    onReuseAddedOccurrenceHandled,
    pendingEntry,
    reuseAddedOccurrence,
  ]);

  const uploadStateForOccurrence = (
    occurrence: DesignStyleStepOccurrencePresentation,
  ) =>
    uploadStateByOccurrenceToken[occurrence.target.occurrenceToken] ??
    (designStyleStepTargetsEqual(occurrence.target, activeOccurrenceTarget)
      ? uploadState
      : { status: "idle" as const });

  const renderOccurrenceRow = (
    occurrence: DesignStyleStepOccurrencePresentation,
  ) => {
    const isAssignmentFeedbackTarget =
      highlightedOccurrenceToken === occurrence.target.occurrenceToken;
    const isContinueTarget =
      continueTargetToken === occurrence.target.occurrenceToken;
    const isContinueTargetPulsing =
      continueTargetPulseToken === occurrence.target.occurrenceToken;
    const occurrenceClearRequest =
      clearRequests.find((request) =>
        designStyleStepTargetsEqual(request.target, occurrence.target),
      ) ||
      (designStyleStepTargetsEqual(occurrence.target, activeOccurrenceTarget)
        ? clearRequest
        : null);
    const occurrenceUploadState = uploadStateForOccurrence(occurrence);
    const isUploadedAssignment = occurrence.assignment?.sourceKind === "uploaded";
    const catalogueChooseLabel =
      occurrence.assignment?.sourceKind === "catalog"
        ? "Change Design"
        : "Choose Design";
    const garmentDisplayLabel = yourGarmentsDisplayLabel(
      occurrence,
      constructionDisplayLabelByGarmentKey,
    );
    const uploadActionLabel = isUploadedAssignment
      ? `Replace uploaded design for ${garmentDisplayLabel}`
      : `Upload a design for ${garmentDisplayLabel}`;
    const uploadInputId = `${uploadInputIdPrefix}-${occurrence.target.occurrenceToken}`;
    const uploadControlsBusy =
      uploadOperationBusy || occurrenceUploadState.status === "pending";
    const selectedDesignPreview = resolveDesignStyleOccurrenceCardPreview({
      occurrence,
      uploadState: occurrenceUploadState,
      selectedDesignPreviewByOccurrenceToken,
    });
    const selectedDesignImage = selectedDesignPreview.image;
    const previewAlt = selectedDesignPreview.alt;
    const showOccurrenceUploadStatus =
      occurrenceUploadState.status === "pending" ||
      occurrenceUploadState.status === "error";
    const uploadDescribedBy = showOccurrenceUploadStatus
      ? `design-style-upload-guidance ${uploadInputId}-status`
      : "design-style-upload-guidance";
    return (
      <article
        key={occurrence.target.occurrenceToken}
        ref={(element) => {
          const token = occurrence.target.occurrenceToken;
          if (element) garmentCardRefs.current.set(token, element);
          else garmentCardRefs.current.delete(token);
        }}
        role="listitem"
        tabIndex={
          (isAssignmentFeedbackTarget || isContinueTarget) && !exactSetComplete
            ? -1
            : undefined
        }
        data-step3-continue-target={isContinueTarget ? "true" : undefined}
        data-step3-continue-target-pulse={
          isContinueTargetPulsing ? "true" : undefined
        }
        data-occurrence-label={occurrence.label}
        data-occurrence-token={occurrence.target.occurrenceToken}
        data-occurrence-garment-key={occurrence.target.garmentKey}
        data-design-assignment-feedback={
          isAssignmentFeedbackTarget ? "true" : undefined
        }
        data-contextual-reentry-focus={
          isAssignmentFeedbackTarget &&
            incompleteFocusOccurrenceToken ===
            occurrence.target.occurrenceToken
            ? "design_style"
            : undefined
        }
        className={`grid min-w-0 grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2.5 border-l-2 px-3 py-3 sm:gap-y-1.5 sm:py-2 sm:grid-cols-[4rem_minmax(0,1fr)] ${highlightPrefersReducedMotion
            ? ""
            : "transition-[background-color,border-color,box-shadow] duration-200"
          } lg:grid-cols-[4rem_minmax(0,1fr)_22rem] lg:gap-x-3 ${isAssignmentFeedbackTarget
            ? "border-l-heritage-gold bg-heritage-cream/30 ring-2 ring-inset ring-heritage-gold/70"
            : "border-transparent bg-white"
          }${isContinueTargetPulsing ? ` ${STEP3_CONTINUE_TARGET_PULSE_CLASS}` : ""}`}
      >
        {occurrence.assignment && selectedDesignImage ? (
          <div
            className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-heritage-gold/20 bg-heritage-cream/35 sm:h-16 sm:w-16"
            data-selected-design-preview="true"
            data-preview-source-kind={occurrence.assignment.sourceKind}
            data-preview-source-key={occurrence.assignment.sourceKey}
            data-preview-uploaded-source-ref={
              occurrence.assignment.sourceKind === "uploaded"
                ? occurrence.assignment.uploadedSourceRef
                : undefined
            }
          >
            <DesignStyleImage
              imageUrl={selectedDesignImage}
              alt={previewAlt}
              preset={DESIGN_STYLE_THUMB_IMAGE_PRESET}
              surface="design-style-preview"
              reportCode={
                occurrence.assignment.sourceKind === "uploaded"
                  ? null
                  : occurrence.assignment.sourceKey
              }
              imgClassName="h-full w-full object-contain"
              fallbackClassName="flex h-full items-center justify-center text-center text-[9px] text-heritage-ink/45"
              compactFallback
            />
          </div>
        ) : !occurrence.assignment ? (
          // Decorative "no design yet" card in the picture column, the same
          // size and shape as the design thumbnail, so garment and design
          // names start at the same x on every row.
          <div
            aria-hidden="true"
            data-design-preview-placeholder="no-design"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-dashed border-heritage-gold/40 bg-heritage-cream/35 sm:h-16 sm:w-16"
          >
            <Shirt aria-hidden="true" focusable="false" strokeWidth={1.5} className="h-6 w-6 text-heritage-green/25" />
          </div>
        ) : (
          // Layout-only: a row with a design but no picture keeps the picture
          // column empty so its names still line up.
          <div aria-hidden="true" data-design-preview-placeholder="slot" className="h-14 w-14 sm:h-16 sm:w-16" />
        )}
        <div className="grid min-w-0 gap-0.5 lg:grid-cols-[12rem_minmax(8rem,16rem)] lg:items-baseline lg:gap-x-4">
          <p className="font-serif text-sm font-bold text-heritage-green">
            {garmentDisplayLabel}
          </p>
          <p className="break-words text-xs leading-relaxed text-heritage-ink/70">
            <span className={occurrence.assignmentLabel ? "font-semibold text-heritage-green" : "font-normal text-heritage-ink/65 sm:font-semibold sm:text-heritage-green"}>
              {occurrence.assignmentLabel || "No design selected"}
            </span>
          </p>
          {isUploadedAssignment ? (
            <p className="text-[11px] leading-relaxed text-heritage-ink/55 lg:col-span-2">
              Removing this assignment keeps the uploaded source available for any
              other garment that uses it.
            </p>
          ) : null}
        </div>
        <div className="@container col-span-2 flex min-w-0 flex-col items-stretch gap-1.5 lg:col-span-1 lg:items-end lg:self-center">
          <div className={`grid w-full gap-2 sm:flex sm:w-auto sm:flex-wrap sm:justify-end ${occurrence.assignment && occurrenceClearRequest && mutationsEnabled && occurrenceUploadState.status !== "pending" ? (isUploadedAssignment ? "grid-cols-2" : "grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]") : "grid-cols-2"}`}>
            <button
              type="button"
              onClick={(event) => {
                event?.stopPropagation?.();
                onSelectOccurrence(occurrence.target);
                allDesignsRef.current?.scrollIntoView?.({
                  behavior: "smooth",
                  block: "start",
                });
              }}
              className="inline-flex min-h-10 w-full items-center justify-center rounded-lg border border-heritage-green/25 px-3 text-xs font-bold text-heritage-green sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
            >
              {catalogueChooseLabel}
            </button>
            {onSelectUploadFile ? (
              <>
                <label htmlFor={uploadInputId} className="sr-only">
                  {uploadActionLabel}
                </label>
                <button
                  type="button"
                  disabled={!mutationsEnabled || uploadControlsBusy}
                  onClick={(event) => {
                    event?.stopPropagation?.();
                    const input = document.getElementById(uploadInputId);
                    if (input instanceof HTMLInputElement) input.click();
                  }}
                  aria-label={uploadActionLabel}
                  className="inline-flex min-h-10 w-full items-center justify-center rounded-lg border border-heritage-green/25 bg-heritage-green px-3 text-xs font-bold text-white sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {isUploadedAssignment ? "Replace Upload" : "Upload Design"}
                </button>
                {!uploadControlsBusy ? (
                  <input
                    id={uploadInputId}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    aria-label={uploadActionLabel}
                    aria-describedby={uploadDescribedBy}
                    disabled={!mutationsEnabled}
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0] || null;
                      event.currentTarget.value = "";
                      if (file) onSelectUploadFile(occurrence.target, file);
                    }}
                    className="sr-only"
                  />
                ) : null}
              </>
            ) : null}
            {occurrence.assignment &&
              occurrenceClearRequest &&
              mutationsEnabled &&
              occurrenceUploadState.status !== "pending" ? (
              <button
                type="button"
                onClick={(event) => {
                  event?.stopPropagation?.();
                  onClearAssignment(occurrenceClearRequest);
                }}
                aria-label={
                  isUploadedAssignment
                    ? `Remove uploaded design from ${garmentDisplayLabel}`
                    : `Clear design for ${garmentDisplayLabel}`
                }
                title={isUploadedAssignment ? undefined : `Clear design for ${garmentDisplayLabel}`}
                data-design-clear-compact={isUploadedAssignment ? undefined : "true"}
                className={
                  isUploadedAssignment
                    ? "col-span-2 inline-flex min-h-9 items-center justify-center rounded-lg border border-red-200 px-2.5 text-[11px] font-bold text-red-700 sm:col-span-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
                    : // A 40px red X when the button row is too narrow for the
                    // "Clear" text to fit beside Choose/Change and Upload
                    // (container query on the row); the "Clear" text otherwise.
                    "inline-flex size-10 items-center justify-center rounded-lg border border-red-200 text-[11px] font-bold text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 @min-[18.75rem]:h-auto @min-[18.75rem]:min-h-9 @min-[18.75rem]:w-auto @min-[18.75rem]:px-2.5"
                }
              >
                {isUploadedAssignment ? (
                  `Remove uploaded design from ${garmentDisplayLabel}`
                ) : (
                  <>
                    <X aria-hidden="true" focusable="false" strokeWidth={2.5} className="size-4 @min-[18.75rem]:hidden" />
                    <span className="hidden @min-[18.75rem]:inline">Clear</span>
                  </>
                )}
              </button>
            ) : null}
            {!occurrence.assignment ? (
              // Layout-only stand-in for Clear so rows without a design keep
              // their buttons in the same columns as rows that have one. It
              // has Clear's width but no height (a wrapped narrow-screen line
              // stays empty) and is never focusable, clickable or announced.
              <span
                aria-hidden="true"
                data-design-clear-placeholder="true"
                className="pointer-events-none invisible max-sm:hidden inline-flex h-0 w-10 select-none overflow-hidden border-x border-transparent text-[11px] font-bold @min-[18.75rem]:w-auto @min-[18.75rem]:px-2.5 @min-[18.75rem]:before:content-['Clear']"
              />
            ) : null}
          </div>
          {showOccurrenceUploadStatus ? (
            <div
              id={`${uploadInputId}-status`}
              className="max-w-[20rem] text-left lg:text-right"
              aria-live="polite"
            >
              {occurrenceUploadState.status === "pending" ? (
                <p role="status" className="text-[11px] font-semibold text-heritage-green">
                  {isUploadedAssignment
                    ? `Preparing a replacement design for ${garmentDisplayLabel}...`
                    : `Preparing your uploaded design for ${garmentDisplayLabel}...`}
                </p>
              ) : null}
              {occurrenceUploadState.status === "error" ? (
                <p role="alert" className="text-[11px] font-semibold text-red-700">
                  {occurrenceUploadState.message ||
                    "The design could not be prepared. Your previous selection is unchanged. Try again."}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </article>
    );
  };

  const pendingDisplayStyleName = pendingEntry
    ? formatDisplayStyleLabel(pendingEntry.style)
    : null;

  const mappingDialog = pendingEntry ? (
    <div
      className={`fixed inset-0 ${reuseFabricPending ? "z-[70]" : "z-[10000]"} flex items-end justify-center bg-heritage-ink/45 p-3 sm:items-center sm:p-6`}
      onClick={closeDialog}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-hidden={reuseFabricPending || undefined}
        aria-labelledby={dialogTitleId}
        aria-describedby={dialogDescriptionId}
        tabIndex={-1}
        data-testid="design-garment-mapping-dialog"
        data-hand-guide-modal="apply-design-style"
        data-pending-style={pendingDisplayStyleName || ""}
        data-dialog-view={dialogView}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-xl min-w-0 flex-col overflow-hidden rounded-3xl border border-heritage-gold/40 bg-white shadow-xl"
      >
        <header className="flex min-w-0 items-start justify-between gap-3 border-b border-heritage-gold/20 px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <h2 id={dialogTitleId} className="font-serif text-xl font-bold text-heritage-green sm:text-2xl">{dialogView === "add_garment" ? "Add a garment" : "Apply Design Style"}</h2>
            {dialogView === "mapping" ? <><p className="mt-1 break-words font-serif text-lg font-semibold text-heritage-green">{pendingDisplayStyleName}</p><p id={dialogDescriptionId} className="mt-2 text-sm leading-relaxed text-heritage-ink/70">Choose the garments you want to use this design on.</p></> : <p id={dialogDescriptionId} className="mt-2 text-sm leading-relaxed text-heritage-ink/70">Choose a garment type to add. Fabric will be selected for the new occurrence before you apply this design.</p>}
          </div>
          <button ref={dialogInitialFocusRef} type="button" onClick={closeDialog} aria-label="Close garment mapping dialog" className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-heritage-green/20 text-heritage-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"><X aria-hidden="true" size={18} /></button>
        </header>
        <div ref={dialogContentRef} className="min-h-0 overflow-y-auto px-4 py-4 sm:px-5">
          {dialogView === "mapping" ? <>
            {pendingEntry.style.image && pendingDisplayStyleName && <DesignStyleImage imageUrl={pendingEntry.style.image} alt={`${pendingDisplayStyleName} design reference`} preset={DESIGN_STYLE_DIALOG_IMAGE_PRESET} surface="design-style-dialog" reportCode={pendingEntry.style.id} imgClassName="mb-4 max-h-56 w-full rounded-2xl bg-heritage-cream/35 object-contain" fallbackClassName="mb-4 flex min-h-32 w-full flex-col items-center justify-center gap-2 rounded-2xl bg-heritage-cream/35 px-4 text-center text-xs text-heritage-ink/45" />}
            {pendingEntry.referenceGarmentTypes.length > 0 && <p className="text-xs leading-relaxed text-heritage-ink/70"><span className="font-bold text-heritage-green">Originally designed for:</span> {formatReferenceGarmentTypes(pendingEntry.referenceGarmentTypes)}</p>}
            <fieldset className="mt-4 space-y-2">
              <legend className="mb-2 text-sm font-bold text-heritage-green">Choose garments</legend>
              {occurrences.map((occurrence, occurrenceIndex) => {
                const token = occurrence.target.occurrenceToken;
                const checked = selectedOccurrenceTokens.has(token);
                const alreadyUsing = occurrence.assignment?.sourceKind === "catalog" && occurrence.assignment.catalogStyleId === pendingEntry.style.id;
                const willReplace = checked && Boolean(occurrence.assignment && !alreadyUsing);
                // A garment that already has a different design starts locked: a
                // disabled, unticked checkbox until the customer taps Change (no
                // re-lock until the dialog closes).
                const locked = Boolean(occurrence.assignment) && !alreadyUsing && !unlockedOccurrenceTokens.has(token);
                const rowNameId = `${dialogTitleId}-garment-${occurrenceIndex}`;
                const lockedHintId = `${dialogTitleId}-locked-${occurrenceIndex}`;
                const dialogOccurrenceLabel = yourGarmentsDisplayLabel(
                  occurrence,
                  constructionDisplayLabelByGarmentKey,
                );
                const rowText = (
                  <span className="min-w-0 break-words">
                    <span id={rowNameId} className="font-bold text-heritage-green">{dialogOccurrenceLabel}</span>
                    {alreadyUsing && <span className="mt-0.5 block text-xs font-semibold text-heritage-ink/60">Using this design</span>}
                    {!alreadyUsing && occurrence.assignmentLabel && <span className="mt-0.5 block text-xs text-heritage-ink/60">Current design: {occurrence.assignmentLabel}</span>}
                    {willReplace && <span role="status" data-testid="design-style-replacement-warning" data-occurrence-token={token} className="mt-2 block rounded-lg border border-amber-300 bg-amber-50 px-2 py-1.5 text-xs leading-relaxed text-amber-900">This garment currently uses {occurrence.assignmentLabel}. Applying {pendingDisplayStyleName} will replace it.</span>}
                  </span>
                );
                return (
                  <div key={token} data-occurrence-token={token} data-design-mapping-row-locked={locked ? "true" : "false"} className={`flex min-w-0 items-center gap-2 rounded-xl border border-heritage-green/15 text-sm focus-within:ring-2 focus-within:ring-heritage-gold ${alreadyUsing || locked ? "bg-heritage-cream/20" : ""}`}>
                    {locked ? (
                      <div data-testid={`design-mapping-locked-${token}`} className="flex min-w-0 flex-1 cursor-default items-start gap-3 px-3 py-3">
                        <input
                          type="checkbox"
                          checked={false}
                          disabled
                          readOnly
                          aria-labelledby={rowNameId}
                          aria-describedby={lockedHintId}
                          data-design-mapping-locked-checkbox="true"
                          onChange={() => undefined}
                          className="mt-0.5 size-4 shrink-0 cursor-not-allowed appearance-none rounded-[3px] border-2 border-gray-400 bg-gray-200"
                        />
                        {rowText}
                        <span id={lockedHintId} className="sr-only">Locked. This garment already has a design. Tap Change to choose it for {pendingDisplayStyleName}.</span>
                      </div>
                    ) : (
                      <label className={`flex min-w-0 flex-1 items-start gap-3 px-3 py-3 ${alreadyUsing ? "cursor-default" : "cursor-pointer"}`}>
                        <input type="checkbox" checked={checked} disabled={alreadyUsing} data-hand-guide-target={!canApplyMapping && !alreadyUsing && !checked ? "modal-checkbox" : undefined} onChange={() => { if (alreadyUsing) return; setSelectedOccurrenceTokens((current) => { const next = new Set(current); if (next.has(token)) next.delete(token); else next.add(token); return next; }); }} className="mt-0.5 size-4 shrink-0 accent-heritage-green disabled:cursor-default disabled:opacity-70" />
                        {rowText}
                      </label>
                    )}
                    {locked && (
                      <button
                        type="button"
                        data-testid={`design-mapping-change-${token}`}
                        aria-label={`Change design for ${dialogOccurrenceLabel}`}
                        onClick={(event) => {
                          event?.stopPropagation?.();
                          setUnlockedOccurrenceTokens((current) => {
                            const next = new Set(current);
                            next.add(token);
                            return next;
                          });
                        }}
                        className="mr-2 inline-flex min-h-11 min-w-16 shrink-0 items-center justify-center rounded-xl border border-heritage-gold/60 bg-white px-3 text-xs font-bold uppercase tracking-wider text-heritage-green transition hover:border-heritage-gold hover:bg-heritage-cream/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
                      >
                        Change
                      </button>
                    )}
                  </div>
                );
              })}
            </fieldset>
            {allCurrentOccurrencesUsePendingEntry && onAddAdditionalGarment && additionalGarmentOptions.length > 0 && <section className="mt-4 rounded-2xl border border-heritage-gold/30 bg-heritage-cream/35 p-4" data-testid="design-reuse-add-another-garment"><p className="font-serif text-base font-bold text-heritage-green">Want to use this design for another garment?</p><button type="button" onClick={() => { mappingScrollTopRef.current = dialogContentRef.current?.scrollTop || 0; setDialogView("add_garment"); }} aria-label="Add another garment to use this design" className="mt-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-heritage-green/30 bg-white px-4 text-xs font-bold uppercase tracking-wider text-heritage-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"><Plus aria-hidden="true" size={15} />Add Another Garment</button></section>}
            {mismatchOccurrences.length > 0 && <div role="status" data-testid="reference-composition-warning" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">This design was originally created for {pendingEntry.referenceGarmentTypes.map(getFabricGarmentLabel).join(" + ")}. It may need adaptation for {mismatchOccurrences.map((occurrence) => yourGarmentsDisplayLabel(occurrence, constructionDisplayLabelByGarmentKey)).join(" + ")}, but you can still apply it.</div>}
          </> : <section data-testid="design-reuse-add-garment-options"><p className="text-xs leading-relaxed text-heritage-ink/70">These are the same customer-selectable Step 1 garment types. A new exact physical occurrence is created only after its Fabric selection is confirmed.</p><div className="mt-4 grid min-w-0 grid-cols-2 gap-2.5 max-[340px]:grid-cols-1 sm:grid-cols-3">{additionalGarmentOptions.map(({ garmentType, construction }, index) => { const label = getGarmentTypeStepLabel(garmentType); const plainDescription = getStep1GarmentPlainDescription(garmentType); const isReady = construction.status === "resolved"; const referenceImage = isStep1GarmentReferenceType(garmentType) ? getStep1GarmentReferenceImage(garmentType) : null; return <article key={garmentType} data-testid={`design-reuse-add-garment-card-${garmentType}`} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-heritage-gold/20 bg-white"><Step1GarmentReferencePhoto src={referenceImage?.src || null} alt={getStep1GarmentReferenceAlt(label)} eager={index < 3} /><div className="flex min-w-0 flex-1 flex-col p-2.5 sm:p-3"><div className="flex min-w-0 flex-wrap items-start justify-between gap-x-2 gap-y-1"><h3 className="min-w-0 break-words text-sm font-bold leading-snug text-heritage-green">{label}</h3><p className="shrink-0 font-mono text-sm font-bold text-heritage-green">{isReady ? `${PRICING_CURRENCY_SYMBOL}${construction.totalPrice.toFixed(2)}` : "Pending"}</p></div>{plainDescription ? <p data-testid={`design-reuse-garment-description-${garmentType}`} className="mt-1 break-words text-[11px] leading-snug text-heritage-ink/65">{plainDescription}</p> : null}<button type="button" disabled={!isReady || reuseFabricPending} aria-label={`Add ${label} to use this design`} onClick={(event) => onAddAdditionalGarment?.(garmentType, event.currentTarget, { origin: "design_style_reuse", styleId: pendingEntry.style.id })} className="mt-2.5 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-heritage-green bg-heritage-cream px-2 text-[11px] font-bold uppercase tracking-wider text-heritage-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45"><Plus aria-hidden="true" size={14} />Add</button>{!isReady && <p className="mt-2 text-[11px] font-semibold text-amber-800">Construction pricing needs review.</p>}</div></article>; })}</div></section>}
        </div>
        <footer className="flex flex-col gap-2 border-t border-heritage-gold/20 px-4 py-4 sm:flex-row sm:justify-end sm:px-5">
          <button type="button" onClick={closeDialog} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-heritage-green/25 px-4 text-xs font-bold uppercase tracking-wider text-heritage-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2">Cancel</button>
          {dialogView === "add_garment" ? <button type="button" onClick={returnToMappingDialog} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-heritage-green px-4 text-xs font-bold uppercase tracking-wider text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2">Back to Design</button> : <button type="button" onClick={applyMapping} disabled={!canApplyMapping} data-testid="apply-design-mapping" data-hand-guide-target={canApplyMapping ? "modal-primary" : undefined} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-heritage-green px-4 text-xs font-bold uppercase tracking-wider text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45">{applyMappingLabel}</button>}
        </footer>
      </div>
    </div>
  ) : null;

  const detailsDialog = detailsEntry ? (
    <div className="fixed inset-0 z-[10000] flex items-end justify-center bg-heritage-ink/45 p-3 sm:items-center sm:p-6" onClick={closeDetails}>
      <div ref={detailsDialogRef} role="dialog" aria-modal="true" aria-labelledby="design-style-details-title" tabIndex={-1} data-testid="design-style-details-dialog" onClick={(event) => event.stopPropagation()} className="flex max-h-[92vh] w-full max-w-lg min-w-0 flex-col overflow-hidden rounded-3xl border border-heritage-gold/40 bg-white shadow-xl">
        <header className="flex min-w-0 items-start justify-between gap-3 border-b border-heritage-gold/20 px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-heritage-gold">Design style details</p>
            <h2 id="design-style-details-title" className="mt-1 break-words font-serif text-xl font-bold text-heritage-green sm:text-2xl">{formatDisplayStyleLabel(detailsEntry.style)}</h2>
          </div>
          <button ref={detailsCloseRef} type="button" onClick={closeDetails} aria-label="Close Design Style details" className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-heritage-green/20 text-heritage-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"><X aria-hidden="true" size={18} /></button>
        </header>
        <div className="min-h-0 overflow-y-auto px-4 py-4 sm:px-5">
          {detailsEntry.style.image && (
            <div className="relative">
              <DesignStyleImage
                imageUrl={detailsEntry.style.image}
                alt={`${formatDisplayStyleLabel(detailsEntry.style)} design`}
                preset={DESIGN_STYLE_DIALOG_IMAGE_PRESET}
                surface="design-style-dialog"
                reportCode={detailsEntry.style.id}
                imgClassName="max-h-80 w-full rounded-2xl bg-heritage-cream/35 object-contain"
                fallbackClassName="flex min-h-40 w-full flex-col items-center justify-center gap-2 rounded-2xl bg-heritage-cream/35 px-4 text-center text-xs text-heritage-ink/45"
              />
              <DesignStyleSleeveBadge
                sleeveOption={detailsEntry.style.sleeveOption}
                className="absolute bottom-3 left-3"
              />
            </div>
          )}
          {detailsEntry.style.description && <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-relaxed text-heritage-ink/75">{detailsEntry.style.description}</p>}
          {detailsEntry.referenceGarmentTypes.length > 0 && <p className="mt-4 rounded-xl bg-heritage-cream/45 px-3 py-2 text-xs leading-relaxed text-heritage-ink/70"><span className="font-bold text-heritage-green">Originally designed for:</span> {formatReferenceGarmentTypes(detailsEntry.referenceGarmentTypes)}</p>}
        </div>
        <footer className="flex flex-col gap-2 border-t border-heritage-gold/20 px-4 py-4 sm:flex-row sm:justify-end sm:px-5">
          <button type="button" onClick={closeDetails} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-heritage-green/25 px-4 text-xs font-bold uppercase tracking-wider text-heritage-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2">Close</button>
          <button type="button" disabled={!mutationsEnabled} onClick={chooseStyleFromDetails} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-heritage-green px-4 text-xs font-bold uppercase tracking-wider text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45">Choose this style</button>
        </footer>
      </div>
    </div>
  ) : null;

  return (
    <>
      <section aria-labelledby="future-design-style-title" data-stage-id="design_style" data-stage-complete={exactSetComplete} className="min-w-0 space-y-6 font-sans [overflow-wrap:anywhere]">
        <p className="sr-only" aria-live="polite">
          {highlightedOccurrence
            ? `Design assigned to ${yourGarmentsDisplayLabel(highlightedOccurrence, constructionDisplayLabelByGarmentKey)}.`
            : ""}
        </p>
        <div className="rounded-3xl border border-heritage-gold/25 bg-white p-5 shadow-sm sm:p-7">
          <DesignStudioStepActions
            slot="header"
            backDestination="Fabric"
            onBack={onBack}
            className="mb-5"
            forward={{
              destination: "Custom Details",
              onClick: onContinue,
              disabled: !exactSetComplete,
              locked: !exactSetComplete,
              onLockedClick: revealFirstIncompleteGarment,
              describedBy: showContinueLockNote ? STEP3_CONTINUE_NOTE_ID : undefined,
              ariaLabel: "Continue to Custom Details",
            }}
          />
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-heritage-gold">{formatDesignStudioStepCounter("design_style")}</p>
          <h2 id="future-design-style-title" className="mt-2 font-serif text-2xl font-bold text-heritage-green sm:text-3xl">Design Style</h2>
          <p
            id={onSelectUploadFile ? "design-style-upload-guidance" : undefined}
            className="mt-2 max-w-3xl text-sm leading-relaxed text-heritage-ink/70"
          >
            {onSelectUploadFile
              ? "Choose a catalogue design or upload a JPEG, PNG, or WebP image."
              : "Choose a design reference for your garments."}
          </p>
          {/* The live region stays mounted; the pill inside is a button only
              while Continue is locked. */}
          <div aria-live="polite" data-testid="step3-assignment-progress-region" className="mt-4">
            {exactSetComplete ? (
              <div data-testid="step3-assignment-progress" data-step3-progress-beam="off" className="inline-flex items-center gap-1.5 rounded-full border border-heritage-gold/25 bg-heritage-cream/30 px-3 py-1.5 text-xs font-bold text-heritage-green"><Check aria-hidden="true" size={14} /><span>{completedCount} of {totalCount} garment{totalCount === 1 ? "" : "s"} assigned</span></div>
            ) : (
              <button
                type="button"
                data-testid="step3-assignment-progress"
                data-step3-progress-beam="on"
                onClick={revealFirstIncompleteGarment}
                aria-describedby={showContinueLockNote ? STEP3_CONTINUE_NOTE_ID : undefined}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-heritage-gold/25 bg-heritage-cream/30 px-3 py-1.5 text-xs font-bold text-heritage-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2 ${STEP3_PROGRESS_BEAM_CLASS}`}
              ><span>{completedCount} of {totalCount} garment{totalCount === 1 ? "" : "s"} assigned</span></button>
            )}
          </div>
          {reviewMessage && <div role="alert" data-testid="step3-migration-review" className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"><p className="font-bold">Review your Design Style choices</p><p className="mt-1 text-xs leading-relaxed">{reviewMessage}</p></div>}
          {mutationError && <div role="alert" className="mt-4 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">{mutationError}</div>}
          {runtimeStatus === "hydrating" && !draftHydrationFailed && !draftHydrationUnrecoverable && <div role="status" className="mt-5 rounded-2xl border border-dashed border-heritage-gold/30 p-5 text-sm text-heritage-ink/70">Restoring your Design Style choices...</div>}
          {(draftHydrationFailed || draftHydrationUnrecoverable) && <div role="alert" data-testid={draftHydrationFailed ? "step3-draft-hydration-failed" : "step3-draft-hydration-unrecoverable"} className="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900"><p>{draftHydrationFailed ? "We could not restore your saved Design Style choices, so they were not replaced. You can choose or upload a design for this visit." : "We could not restore your saved Design Style choices, so they were not replaced. Reload the page to try again."}</p>{draftHydrationFailureReason && <p data-testid="step3-draft-hydration-reason" className="mt-2 break-all font-mono text-[11px] text-amber-900/75">Reference: {draftHydrationFailureReason}</p>}</div>}
          {removedGuestUploadGarmentLabels.length > 0 && <div role="status" data-testid="step3-guest-uploads-removed" className="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">Photos you uploaded before signing in could not be moved to your account. Upload them again for: {removedGuestUploadGarmentLabels.join(", ")}.</div>}
          {runtimeStatus === "blocked" && <div role="alert" className="mt-5 rounded-2xl border border-red-300 bg-red-50 p-5 text-sm text-red-900">Your saved Design Style choices cannot be changed safely here. Nothing has been overwritten.</div>}
          {(isCatalogueLoading || runtimeStatus === "loading") && <div role="status" className="mt-5 rounded-2xl border border-dashed border-heritage-gold/30 p-5 text-sm text-heritage-ink/70">Loading catalogue designs. Your saved assignments are preserved.</div>}
          {runtimeStatus === "error" && <div role="alert" className="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">The Design Style catalogue is temporarily unavailable. Your saved assignments are preserved.</div>}

          {baseOccurrences.length > 0 && (
            <section ref={mappingsSectionRef} aria-labelledby="current-design-mappings-title" className="mt-2 sm:mt-5">
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <h3 id="current-design-mappings-title" className="font-serif text-lg font-bold text-heritage-green">Your Garments</h3>
                {occurrences.some((occurrence) => occurrence.assignment) && onClearAllAssignments && <button type="button" onClick={onClearAllAssignments} disabled={!mutationsEnabled} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-red-200 px-3 text-xs font-bold text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45">Clear All</button>}
              </div>
              <div
                role="list"
                data-testid="step3-garment-assignment-list"
                className={assignmentListClassName(baseOccurrences.length)}
              >
                {baseOccurrences.map(renderOccurrenceRow)}
              </div>
            </section>
          )}

          {additionalOccurrences.length > 0 && (
            <section
              aria-labelledby="additional-design-mappings-title"
              data-testid="step3-additional-garments"
              className="mt-5"
            >
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <h3 id="additional-design-mappings-title" className="font-serif text-lg font-bold text-heritage-green">Additional Garments</h3>
                {baseOccurrences.length === 0 && occurrences.some((occurrence) => occurrence.assignment) && onClearAllAssignments && <button type="button" onClick={onClearAllAssignments} disabled={!mutationsEnabled} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-red-200 px-3 text-xs font-bold text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45">Clear All</button>}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-heritage-ink/65">Choose or upload a design for garments added in Personalized Additions.</p>
              <div
                role="list"
                data-testid="step3-additional-garment-assignment-list"
                className={assignmentListClassName(additionalOccurrences.length)}
              >
                {additionalOccurrences.map(renderOccurrenceRow)}
              </div>
            </section>
          )}

          {showCatalogue && catalogueEntries.length === 0 && <div role="status" data-testid="step3-zero-selectable" className="mt-7 rounded-2xl border border-heritage-gold/30 bg-heritage-cream/35 p-4"><p className="font-bold text-heritage-green">No published Design Styles are currently available.</p><button type="button" onClick={onReturnToGarmentType} className={`mt-3 inline-flex min-h-11 items-center rounded-xl border border-heritage-green/25 bg-white px-4 text-xs font-bold uppercase tracking-wider text-heritage-green ${studioOutlinedNavInteractionClass}`}>Return to Garment Type</button></div>}

          {showCatalogue && catalogueEntries.length > 0 && (
            <section ref={allDesignsRef} data-testid="step3-all-designs" className="mt-8 min-w-0 scroll-mt-24">
              <h3 className="font-serif text-xl font-bold text-heritage-green">Choose design styles you like</h3>
              <p className="mt-1 text-xs leading-relaxed text-heritage-ink/65">Browse our design styles and choose the ones you want to use for your garments.</p>
              {(visibleCategories.length > 0 || availableAudiences.length > 1) && (
                <div className="mt-4 space-y-2.5">
                  {visibleCategories.length > 0 && (
                    <>
                      {visibleCategories.length > 12 && (
                        <div className="sm:hidden">
                          <button
                            type="button"
                            data-testid="step3-category-sheet-trigger"
                            onClick={() => setCategorySheetOpen(true)}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-heritage-gold/40 bg-white px-3.5 py-1.5 text-xs font-semibold text-heritage-green shadow-xs"
                          >
                            <span>
                              Category:{" "}
                              {selectedCategoryId === "all"
                                ? "All"
                                : normalizeDesignStyleCategoryName(
                                    visibleCategories.find((c) => c.id === selectedCategoryId)?.name ?? "All",
                                  )}{" "}
                              ▾
                            </span>
                          </button>
                        </div>
                      )}
                      <div className={`relative min-w-0 ${visibleCategories.length > 12 ? "hidden sm:block" : ""}`}>
                        <div
                          ref={categoryFilterRowRef}
                          role="group"
                          aria-label="Filter design styles by category"
                          data-testid="step3-category-filter"
                          className="flex flex-nowrap items-center gap-2 overflow-x-auto pr-8 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible sm:pr-0"
                        >
                          <button
                            type="button"
                            data-testid="step3-category-chip-all"
                            aria-pressed={selectedCategoryId === "all"}
                            onClick={() => setSelectedCategoryId("all")}
                            className={`inline-flex min-h-9 shrink-0 items-center rounded-full border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition ${selectedCategoryId === "all"
                                ? "border-heritage-green bg-heritage-green text-white"
                                : "border-heritage-gold/30 bg-white text-heritage-green hover:border-heritage-green/50"
                              }`}
                          >
                            All
                          </button>
                          {visibleCategories.map((category) => {
                            const displayCategoryName =
                              normalizeDesignStyleCategoryName(category.name);
                            const active = selectedCategoryId === category.id;
                            return (
                              <button
                                key={category.id}
                                type="button"
                                data-testid={`step3-category-chip-${category.id}`}
                                aria-pressed={active}
                                onClick={() => setSelectedCategoryId(category.id)}
                                className={`inline-flex min-h-9 shrink-0 items-center rounded-full border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition ${active
                                    ? "border-heritage-green bg-heritage-green text-white"
                                    : "border-heritage-gold/30 bg-white text-heritage-green hover:border-heritage-green/50"
                                  }`}
                              >
                                {displayCategoryName}
                              </button>
                            );
                          })}
                        </div>
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white to-transparent sm:hidden"
                        />
                      </div>
                      {categorySheetOpen && visibleCategories.length > 12 && (
                        <div
                          role="dialog"
                          aria-modal="true"
                          aria-label="Select design category"
                          data-testid="step3-category-bottom-sheet"
                          onClick={() => setCategorySheetOpen(false)}
                          className="fixed inset-0 z-[10000] flex items-end justify-center bg-heritage-ink/45 p-0 sm:hidden"
                        >
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="flex max-h-[80dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-heritage-gold/40 bg-white shadow-xl"
                          >
                            <div className="flex items-center justify-between border-b border-heritage-gold/20 px-4 py-3.5">
                              <h4 className="font-serif text-base font-bold text-heritage-green">Select Category</h4>
                              <button
                                type="button"
                                aria-label="Close category selector"
                                onClick={() => setCategorySheetOpen(false)}
                                className="inline-flex size-9 items-center justify-center rounded-xl border border-heritage-green/20 text-heritage-green"
                              >
                                <X aria-hidden="true" size={16} />
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-2 overflow-y-auto p-4">
                              <button
                                type="button"
                                aria-pressed={selectedCategoryId === "all"}
                                onClick={() => {
                                  setSelectedCategoryId("all");
                                  setCategorySheetOpen(false);
                                }}
                                className={`inline-flex min-h-9 items-center rounded-full border px-3.5 py-1.5 text-xs font-semibold ${selectedCategoryId === "all"
                                    ? "border-heritage-green bg-heritage-green text-white"
                                    : "border-heritage-gold/30 bg-white text-heritage-green"
                                  }`}
                              >
                                All
                              </button>
                              {visibleCategories.map((category) => {
                                const displayCategoryName = normalizeDesignStyleCategoryName(category.name);
                                const active = selectedCategoryId === category.id;
                                return (
                                  <button
                                    key={category.id}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => {
                                      setSelectedCategoryId(category.id);
                                      setCategorySheetOpen(false);
                                    }}
                                    className={`inline-flex min-h-9 items-center rounded-full border px-3.5 py-1.5 text-xs font-semibold ${active
                                        ? "border-heritage-green bg-heritage-green text-white"
                                        : "border-heritage-gold/30 bg-white text-heritage-green"
                                      }`}
                                  >
                                    {displayCategoryName}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                  {availableAudiences.length > 1 && (
                    <div className="relative min-w-0">
                      <div
                        ref={audienceFilterRowRef}
                        role="group"
                        aria-label="Filter design styles by audience"
                        data-testid="step3-audience-filter"
                        className="flex flex-nowrap items-center gap-2 overflow-x-auto pr-8 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible sm:pr-0"
                      >
                        <button
                          type="button"
                          data-testid="step3-audience-chip-all"
                          aria-pressed={selectedAudience === "all"}
                          onClick={() => setSelectedAudience("all")}
                          className={`inline-flex min-h-8 shrink-0 items-center rounded-full border px-3 py-1 text-[11px] font-semibold whitespace-nowrap transition ${selectedAudience === "all"
                              ? "border-heritage-gold bg-heritage-gold/15 text-heritage-green"
                              : "border-gray-200 bg-white text-heritage-ink/75 hover:border-heritage-gold/40"
                            }`}
                        >
                          All Audiences
                        </button>
                        {availableAudiences.map((audience) => {
                          const active = selectedAudience === audience;
                          return (
                            <button
                              key={audience}
                              type="button"
                              data-testid={`step3-audience-chip-${audience}`}
                              aria-pressed={active}
                              onClick={() => setSelectedAudience(audience)}
                              className={`inline-flex min-h-8 shrink-0 items-center rounded-full border px-3 py-1 text-[11px] font-semibold whitespace-nowrap transition ${active
                                  ? "border-heritage-gold bg-heritage-gold/15 text-heritage-green"
                                  : "border-gray-200 bg-white text-heritage-ink/75 hover:border-heritage-gold/40"
                                }`}
                            >
                              {AUDIENCE_FILTER_LABELS[audience]}
                            </button>
                          );
                        })}
                      </div>
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white to-transparent sm:hidden"
                      />
                    </div>
                  )}
                </div>
              )}
              {filteredCatalogueEntries.length === 0 ? (
                <div
                  role="status"
                  data-testid="step3-filter-empty"
                  className="mt-4 rounded-2xl border border-heritage-gold/30 bg-heritage-cream/35 p-4"
                >
                  <p className="font-bold text-heritage-green">
                    No design styles match the selected filters.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategoryId("all");
                      setSelectedAudience("all");
                    }}
                    className={`mt-3 inline-flex min-h-10 items-center rounded-xl border border-heritage-green/25 bg-white px-4 text-xs font-bold uppercase tracking-wider text-heritage-green ${studioOutlinedNavInteractionClass}`}
                  >
                    Show all designs
                  </button>
                </div>
              ) : (
                <>
                  {(paginatedCatalogue.totalPages > 1 || selectedCategoryId !== "all" || selectedAudience !== "all") && (
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                      {paginatedCatalogue.totalPages > 1 ? (
                        <div
                          data-testid="step3-catalogue-range"
                          className="text-xs text-heritage-ink/60"
                          aria-live="polite"
                        >
                          Showing {paginatedCatalogue.startIndex}–{paginatedCatalogue.endIndex} of{" "}
                          {paginatedCatalogue.totalItems} designs
                        </div>
                      ) : (
                        <div
                          className="text-xs text-heritage-ink/60 sm:hidden"
                          aria-live="polite"
                        >
                          Showing {paginatedCatalogue.totalItems} of {catalogueEntries.length} designs
                        </div>
                      )}
                      {(selectedCategoryId !== "all" || selectedAudience !== "all") && (
                        <button
                          type="button"
                          data-testid="step3-clear-filters"
                          onClick={() => {
                            setSelectedCategoryId("all");
                            setSelectedAudience("all");
                          }}
                          className="cursor-pointer text-xs font-bold text-heritage-green underline decoration-heritage-gold underline-offset-2 sm:hidden"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  )}
                  <div className="mt-4 grid min-w-0 grid-cols-1 items-stretch gap-5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
                    {paginatedCatalogue.items.map((entry, index) => {
                      const displayStyleName = formatDisplayStyleLabel(entry.style);
                    return (
                      <article key={entry.style.id} data-style-card="true" data-style-name={entry.style.name} className="relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border-2 border-gray-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-heritage-gold/60 hover:shadow-md">
                        <button type="button" disabled={!mutationsEnabled} onClick={(event) => openDialog(entry, event.currentTarget)} aria-label={`Select ${displayStyleName}`} className="absolute inset-0 z-0 cursor-pointer rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-heritage-gold disabled:cursor-not-allowed" />
                        <div className="pointer-events-none relative z-[1] aspect-[4/3] overflow-hidden bg-heritage-cream/35">
                          <DesignStyleCatalogueCardImage
                            imageUrl={entry.style.image}
                            alt={`${displayStyleName} design`}
                            styleId={entry.style.id}
                          />
                          <DesignStyleSleeveBadge
                            sleeveOption={entry.style.sleeveOption}
                            className="absolute bottom-2.5 left-2.5"
                          />
                          {galleryStyleId && galleryStyleId === entry.style.id ? <span className="absolute left-3 top-3 inline-flex max-w-[58%] items-center rounded-full border border-heritage-gold bg-white px-2 py-1.5 text-[10px] font-bold uppercase tracking-wide text-heritage-green shadow-sm">From gallery</span> : null}
                          {entry.selectedOccurrenceLabels.length > 0 && <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-heritage-gold px-2 py-1.5 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm"><Check aria-hidden="true" size={14} />IN USE</span>}
                        </div>
                        <div data-testid="design-style-card-content" className="pointer-events-none relative z-[1] flex min-w-0 flex-1 flex-col px-3 pt-2.5 pb-3 sm:p-4">
                          <div data-testid="design-style-card-title-zone" className="min-h-[2.75rem] max-sm:min-h-0">
                            <h4 className="break-words font-serif text-base font-bold leading-snug text-heritage-green line-clamp-2">{displayStyleName}</h4>
                          </div>
                          <div className={entry.selectedOccurrenceLabels.length > 0 ? "mt-1 min-h-4" : "hidden sm:mt-1 sm:block sm:min-h-4"}>
                            {entry.selectedOccurrenceLabels.length > 0 && <p title={`Applied to ${entry.selectedOccurrenceLabels.join(", ")}`} className="break-words text-[11px] leading-4 text-heritage-ink/60 line-clamp-1">Applied to {entry.selectedOccurrenceLabels.join(", ")}</p>}
                          </div>
                          <div data-testid="design-style-card-description-zone" className="mt-1 sm:mt-2 min-h-[2.5rem] max-sm:min-h-0">
                            {entry.style.description && <p data-testid="design-style-description-preview" className="break-words text-xs leading-snug text-heritage-ink/80 sm:leading-relaxed sm:text-heritage-ink/65 line-clamp-2">{entry.style.description}</p>}
                          </div>
                          <button type="button" onClick={(event) => { event.stopPropagation?.(); openDetails(entry, event.currentTarget); }} aria-label={`Read more about ${displayStyleName}`} className="pointer-events-auto relative z-[2] mt-1 sm:mt-2 inline-flex w-fit min-h-8 sm:min-h-9 items-center text-xs font-bold text-heritage-green underline decoration-heritage-gold/70 underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2">Read more</button>
                          <div data-testid="design-style-card-cta-zone" className="pointer-events-auto relative z-[2] mt-auto pt-2 sm:pt-3">
                            <button type="button" disabled={!mutationsEnabled} onClick={(event) => { event.stopPropagation?.(); openDialog(entry, event.currentTarget); }} aria-label={`${entry.selectedOccurrenceLabels.length > 0 ? "Use Again" : "Use This Design"} ${displayStyleName}`} className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-heritage-green px-4 py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-heritage-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-heritage-ink/45" data-hand-guide-target={!hasAnySelectedStyle && mutationsEnabled && index === 0 ? "design-style-select" : undefined}>{entry.selectedOccurrenceLabels.length > 0 ? "Use Again" : "Use This Design"}</button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
                  {paginatedCatalogue.totalPages > 1 && (
                    <nav
                      aria-label="Design styles pagination"
                      data-testid="step3-catalogue-pagination"
                      className="mt-6 flex items-center justify-between gap-2 sm:justify-center sm:gap-3"
                    >
                      <button
                        type="button"
                        data-testid="step3-pagination-prev"
                        disabled={paginatedCatalogue.page <= 1}
                        onClick={() =>
                          handleCataloguePageChange(paginatedCatalogue.page - 1)
                        }
                        className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-heritage-gold/30 bg-white px-3 text-xs font-bold uppercase tracking-wider text-heritage-green transition disabled:cursor-not-allowed disabled:opacity-40 disabled:border-gray-200 disabled:text-heritage-ink/30 ${studioOutlinedNavInteractionClass}`}
                      >
                        Previous
                      </button>
                      <span
                        data-testid="step3-pagination-mobile-status"
                        className="text-xs font-semibold text-heritage-ink/75 sm:hidden"
                      >
                        Page {paginatedCatalogue.page} of {paginatedCatalogue.totalPages}
                      </span>
                      <div className="hidden flex-wrap items-center justify-center gap-1 sm:flex">
                        {getPaginationPageItems(
                          paginatedCatalogue.page,
                          paginatedCatalogue.totalPages,
                        ).map((item, idx) =>
                          item === "ellipsis" ? (
                            <span
                              key={`ellipsis-${idx}`}
                              className="inline-flex min-h-11 min-w-11 items-center justify-center px-2 text-xs font-semibold text-heritage-ink/45"
                              aria-hidden="true"
                            >
                              …
                            </span>
                          ) : (
                            <button
                              key={`page-${item}`}
                              type="button"
                              aria-label={`Page ${item}`}
                              aria-current={
                                item === paginatedCatalogue.page ? "page" : undefined
                              }
                              disabled={item === paginatedCatalogue.page}
                              onClick={() => handleCataloguePageChange(item)}
                              className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-1 ${
                                item === paginatedCatalogue.page
                                  ? "bg-heritage-green text-white disabled:cursor-default"
                                  : "border border-heritage-gold/30 bg-white text-heritage-green hover:bg-heritage-cream"
                              }`}
                            >
                              {item}
                            </button>
                          ),
                        )}
                      </div>
                      <button
                        type="button"
                        data-testid="step3-pagination-next"
                        disabled={
                          paginatedCatalogue.page >= paginatedCatalogue.totalPages
                        }
                        onClick={() =>
                          handleCataloguePageChange(paginatedCatalogue.page + 1)
                        }
                        className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-heritage-gold/30 bg-white px-3 text-xs font-bold uppercase tracking-wider text-heritage-green transition disabled:cursor-not-allowed disabled:opacity-40 disabled:border-gray-200 disabled:text-heritage-ink/30 ${studioOutlinedNavInteractionClass}`}
                      >
                        Next
                      </button>
                    </nav>
                  )}
                </>
              )}
            </section>
          )}
        </div>

        <aside className="rounded-2xl border border-heritage-gold/20 bg-white p-4 shadow-sm"><div className="flex min-w-0 flex-wrap items-start justify-between gap-3 text-sm"><span className="min-w-0 text-heritage-ink/70">Garment Construction Subtotal</span><span className="shrink-0 font-mono font-bold text-heritage-green">{stagePrice === null ? "Pending" : `${PRICING_CURRENCY_SYMBOL}${stagePrice.toFixed(2)}`}</span></div><p className="mt-2 text-[11px] leading-relaxed text-heritage-ink/55">{garmentConstructionInclusionNote(orderType)} Design Style does not add another charge.</p></aside>
        <div
          ref={continueActionRef}
          data-testid="future-design-style-continue-action"
        >
          <DesignStudioStepActions
            slot="footer"
            backDestination="Fabric"
            onBack={onBack}
            forwardNote={showContinueLockNote && firstIncompleteOccurrence ? (
              <p
                id={STEP3_CONTINUE_NOTE_ID}
                role="status"
                data-testid="step3-continue-lock-note"
                className={`w-full rounded-lg border border-heritage-gold/45 bg-white px-3 py-2 sm:w-max sm:max-w-full text-xs font-semibold text-amber-800 ${STEP3_CONTINUE_NOTE_BEAM_CLASS}`}
              >
                <button
                  type="button"
                  data-testid="step3-continue-lock-note-button"
                  onClick={revealFirstIncompleteGarment}
                  className="w-full cursor-pointer text-left underline decoration-amber-600/40 underline-offset-2 transition hover:text-heritage-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-1"
                >
                  Choose a design reference for {firstIncompleteOccurrence.label} to continue.
                </button>
              </p>
            ) : null}
            forward={{
              destination: "Custom Details",
              onClick: onContinue,
              disabled: !exactSetComplete,
              locked: !exactSetComplete,
              onLockedClick: revealFirstIncompleteGarment,
              describedBy: showContinueLockNote ? STEP3_CONTINUE_NOTE_ID : undefined,
              ariaLabel: "Continue to Custom Details",
            }}
          />
        </div>
      </section>
      {mappingDialog ? (typeof document !== "undefined" && document.body ? createPortal(mappingDialog, document.body) : mappingDialog) : null}
      {detailsDialog ? (typeof document !== "undefined" && document.body ? createPortal(detailsDialog, document.body) : detailsDialog) : null}
    </>
  );
};
