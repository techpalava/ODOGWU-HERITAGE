import { useEffect, useRef, useState } from "react";
import { BookOpen, Check, Copy, Download, RotateCcw, Ruler, ShieldAlert, UserPlus, Users, X } from "lucide-react";
import { DesignStudioStepActions } from "./DesignStudioBackButton";
import { useReportDesignStudioBlockingOverlay } from "./designStudioBlockingOverlay";
import {
  MeasurementGuideModal,
  MEASUREMENT_COMBINED_GUIDE_PDF_DOWNLOAD_FILENAME,
  MEASUREMENT_COMBINED_GUIDE_PDF_HREF,
  MEASUREMENT_GUIDE_PDF_DOWNLOAD_FILENAME,
  MEASUREMENT_GUIDE_PDF_HREF,
  MEASUREMENT_SAMPLE_CLOTH_GUIDE_PDF_DOWNLOAD_FILENAME,
  MEASUREMENT_SAMPLE_CLOTH_GUIDE_PDF_HREF,
  type MeasurementGuideKind,
} from "./MeasurementGuideModal";
import {
  DESIGN_STUDIO_STEP_GUIDE_BEAM_CLASS,
  DesignStudioStepGuide,
} from "./DesignStudioStepGuide";
import { formatDesignStudioStepCounter } from "../utils/designSourceJourney";
import { DRESS_CONDITIONAL_MEASUREMENT_IDS } from "../config/MeasurementBlueprintConfig";
import type {
  FabricGarmentType,
  FutureMeasurementStateV1,
  MeasurementMethodId,
  MeasurementRiskRoute,
} from "../types";
import { getStep1GarmentDisplayLabel } from "../utils/garmentConstructionPricing";
import { projectOccurrenceDisplayLabels } from "../utils/occurrenceDisplayLabel";
import { FUTURE_PICKUP_ATELIER_WHATSAPP_URL } from "../utils/designStudioFutureShipping";
import {
  clearActiveFutureMeasurementEntered,
  collectRequiredAlternativeGroups,
  countRemainingCustomerRequiredMeasurementUnits,
  countRequiredMeasurementUnits,
  countSatisfiedRequiredMeasurementUnits,
  CRITICAL_RISK_AVAILABLE_COPY,
  CRITICAL_RISK_UNAVAILABLE_COPY,
  criticalRiskUnavailableCopy,
  measurementAudienceNoticeCopy,
  FUTURE_MEASUREMENT_INVALID_HYDRATION_MESSAGE,
  formatDualUnitMeasurementDisplay,
  formatImplausibleMeasurementMessage,
  fromCanonicalCentimetres,
  getActiveFutureMeasurementEntered,
  getRequiredAlternativeGroupId,
  getResolvedMeasurementValue,
  getSampleClothCustomerLabel,
  getSampleClothFieldInstruction,
  getSampleClothProductionEquivalentCm,
  isFutureMeasurementEnteredBagEmpty,
  isFutureMeasurementStageComplete,
  isOnsitePhysicalMeasurementMethod,
  isTryOnUnlockedByMeasurements,
  isSampleClothMeasurementMethod,
  isSelectedMeasurementMethod,
  isSelectedMeasurementRiskRoute,
  isValidHeightForEstimates,
  MEASUREMENT_ONSITE_ACKNOWLEDGEMENT_LABEL,
  MEASUREMENT_ONSITE_ACKNOWLEDGEMENT_REQUIRED_MESSAGE,
  MEASUREMENT_ONSITE_BOOKING_INSTRUCTION,
  MEASUREMENT_ONSITE_BOOKING_REASON,
  MEASUREMENT_ONSITE_PHYSICAL_LABEL,
  MEASUREMENT_ONSITE_PHYSICAL_METHOD,
  MEASUREMENT_ONSITE_WHATSAPP_BUTTON_LABEL,
  MEASUREMENT_RISK_ROUTE_DESCRIPTIONS,
  MEASUREMENT_RISK_ROUTE_LABELS,
  MEASUREMENT_RISK_SELECTION_NOTICE,
  MEASUREMENT_SAMPLE_CLOTH_DESCRIPTION,
  MEASUREMENT_SAMPLE_CLOTH_FORM_TITLE,
  MEASUREMENT_SAMPLE_CLOTH_LABEL,
  MEASUREMENT_SAMPLE_CLOTH_METHOD,
  MEASUREMENT_SAMPLE_CLOTH_REQUIRED_DESCRIPTION,
  projectMeasurementGarmentChipStates,
  isSharedPresentationRequirement,
  projectMeasurementRequirementsForPresentation,
  projectMeasurementStepProgressPresentation,
  reconcileFutureMeasurementState,
  roundMeasurementDisplayValue,
  setFutureMeasurementInput,
  setFutureMeasurementOnsiteAcknowledged,
  setFutureMeasurementUnit,
  type MeasurementGarmentChipState,
  type MeasurementPhysicalGarment,
  type MeasurementRequirementPlan,
  type PlannedMeasurementRequirement,
} from "../utils/measurementBlueprint";

export interface MeasurementWearerChip {
  readonly wearerId: string;
  readonly label: string;
  readonly completedCount?: number;
  readonly requiredCount?: number;
  readonly complete?: boolean;
  readonly hasAssignedGarments?: boolean;
}

export interface CopyableBodyMeasurementWearer {
  readonly wearerId: string;
  readonly label: string;
  readonly sharedCount: number;
}

export interface CopySharedBodyMeasurementsFeedback {
  readonly copiedCount: number;
  readonly previousMeasurement: FutureMeasurementStateV1;
}

interface DormantFutureMeasurementStepProps {
  plan: MeasurementRequirementPlan;
  state: FutureMeasurementStateV1;
  physicalGarments?: readonly MeasurementPhysicalGarment[];
  /** Construction-specific labels by garment key (e.g., "Sleeveless Standard Dress"). */
  garmentLabels?: Readonly<Record<string, string>>;
  /** Garments not yet assigned to a wearer; blocks order-wide Summary unlock. */
  unassignedGarments?: readonly MeasurementPhysicalGarment[];
  /**
   * When false (Only for me / single wearer), garment chips never show
   * "Assign person" even if the assignment map is empty.
   */
  multiPersonAssignmentActive?: boolean;
  /** @deprecated Use unassignedGarments. */
  setupPendingGarments?: readonly MeasurementPhysicalGarment[];
  hydrationInvalid?: boolean;
  orderMeasurementsComplete?: boolean;
  /** Other people still missing measurements (order-wide Continue gate). */
  otherWearerIncompleteLabels?: readonly string[];
  /** People with no garments assigned (order-wide Continue gate). */
  emptyWearerLabels?: readonly string[];
  /** Next person to finish when the active wearer is already complete. */
  nextIncompleteWearer?: { wearerId: string; label: string } | null;
  onGoToWearer?: (wearerId: string) => void;
  restoredGarmentKey?: string | null;
  /** Active person label for matching clarity (Person N / display name). */
  activeWearerLabel?: string | null;
  /** Garments assigned to the active person, for matching clarity. */
  activeWearerGarmentLabels?: readonly string[];
  /**
   * Every person in the order (card / assignment labels), shown as Measuring-for
   * chips when activeWearerLabel is shown. Clicking one switches the person.
   */
  wearerChips?: readonly MeasurementWearerChip[];
  activeWearerId?: string | null;
  onSelectWearer?: (wearerId: string) => void;
  /** Other wearers who have entered shared body measurements that can be explicitly copied. */
  copyableBodyMeasurementWearers?: readonly CopyableBodyMeasurementWearer[];
  /** Explicitly copies ONLY shared body fields from `sourceWearerId` onto the active wearer. */
  onCopySharedBodyMeasurements?: (
    sourceWearerId: string,
  ) => CopySharedBodyMeasurementsFeedback | null | void;
  /** Assign an unassigned garment directly from the Step 5 assignment modal. */
  onAssignUnassignedGarment?: (garmentKey: string, wearerId: string) => void;
  /** Add a new person and assign an unassigned garment to them from the Step 5 assignment modal. */
  onAddPersonAndAssignGarment?: (displayName: string, garmentKey: string) => void;
  /**
   * Transient Summary section-Edit jump: show this person and garment, then
   * scroll to and focus that group's heading. Never persisted.
   */
  groupFocusRequest?: MeasurementGroupFocusRequest | null;
  /** Called once per request; found=false means fall back to the top of Step 7. */
  onGroupFocusHandled?: (requestId: number, found: boolean) => void;
  wearerAssignmentPanel?: React.ReactNode;
  /**
   * @deprecated Ignored. Step 7 no longer shows a fit control or a fit
   * conflict; measurement fields follow the Studio garment demographic.
   */
  showSoleFitControl?: boolean;
  /** @deprecated Ignored (see showSoleFitControl). */
  fitConflictMessage?: string | null;
  /** @deprecated Ignored (see showSoleFitControl). */
  fitConflictGarmentKeys?: readonly string[];
  /** @deprecated Ignored (see showSoleFitControl). */
  soleFitContext?: "male" | "female" | null;
  /** @deprecated Ignored (see showSoleFitControl). */
  onSetSoleFitContext?: (fitContext: "male" | "female") => void;
  onChange: (state: FutureMeasurementStateV1) => void;
  onRouteChange: (route: MeasurementMethodId) => void;
  onBack: () => void;
  onContinue: () => void;
}

const ROUTES: ReadonlyArray<{
  id: MeasurementRiskRoute;
  title: string;
  description: string;
}> = [
  {
    id: "low_risk",
    title: MEASUREMENT_RISK_ROUTE_LABELS.low_risk,
    description: MEASUREMENT_RISK_ROUTE_DESCRIPTIONS.low_risk,
  },
  {
    id: "medium_risk",
    title: MEASUREMENT_RISK_ROUTE_LABELS.medium_risk,
    description: MEASUREMENT_RISK_ROUTE_DESCRIPTIONS.medium_risk,
  },
  {
    id: "high_risk",
    title: MEASUREMENT_RISK_ROUTE_LABELS.high_risk,
    description: MEASUREMENT_RISK_ROUTE_DESCRIPTIONS.high_risk,
  },
  {
    id: "critical_risk",
    title: MEASUREMENT_RISK_ROUTE_LABELS.critical_risk,
    description: CRITICAL_RISK_AVAILABLE_COPY,
  },
];

const CALCULATED_FROM_HEIGHT_LABEL = "Calculated from height";
const CALCULATED_FROM_HEIGHT_DESCRIPTION =
  "These values fill in from your Total Height as soon as you enter it. You still need to enter every required measurement above.";
const CALCULATED_FROM_HEIGHT_PENDING_COPY =
  "Enter your Total Height above and these values fill in straight away.";
const IF_APPLICABLE_LABEL = "If applicable";
const FACTORLESS_REQUIRED_MESSAGE =
  "Required: this measurement can't be calculated from height, so please measure it.";
const RANGE_RECHECK_MESSAGE = "Please recheck this measurement.";
const DRESS_CONDITIONAL_MEASUREMENT_ID_SET = new Set<string>(
  DRESS_CONDITIONAL_MEASUREMENT_IDS,
);

type MeasurementSectionKind = "required" | "calculated" | "optional";

const fallbackGarmentLabel = (garmentType?: string): string => {
  if (!garmentType) return "Garment";
  if (garmentType === "other") return getStep1GarmentDisplayLabel(garmentType);
  const known = garmentType as FabricGarmentType;
  return getStep1GarmentDisplayLabel(known) || garmentType;
};

const formatGarmentLabel = (
  labels: ReadonlyMap<string, { conciseLabel: string }>,
  garmentType?: string,
  garmentKey?: string,
): string => {
  if (garmentKey) {
    const concise = labels.get(garmentKey)?.conciseLabel;
    if (concise) return concise;
  }
  return fallbackGarmentLabel(garmentType);
};

const getBlockerMessage = (
  diagnostic: FutureMeasurementStateV1["diagnostics"][number],
): string => {
  switch (diagnostic.code) {
    case "applicability_unresolved":
      return "A measurement choice still needs confirmation from the selected construction details.";
    case "calculation_basis_unresolved":
      return "The required height basis is not yet available for one selected garment.";
    case "calculation_configuration_pending":
      return CRITICAL_RISK_UNAVAILABLE_COPY;
    case "required_measurement_missing":
      return "Complete every required measurement shown below.";
    case "invalid_measurement_value":
      return "Correct the highlighted measurement before continuing.";
    case "onsite_booking_acknowledgement_required":
      return MEASUREMENT_ONSITE_ACKNOWLEDGEMENT_REQUIRED_MESSAGE;
    default:
      return "Review the measurements shown below before this step can be completed.";
  }
};

const getStatusLabel = (
  route: MeasurementMethodId,
  selectedRoute: FutureMeasurementStateV1["route"],
  status: FutureMeasurementStateV1["calculationStatus"],
): string | null => {
  if (route !== selectedRoute) return null;
  switch (status) {
    case "complete":
      return "Complete";
    case "incomplete":
      return "Incomplete";
    case "invalid":
      return "Needs correction";
    case "calculation_formula_pending":
      return "Calculation pending";
    case "profile_mapping_pending":
      return "Setup pending";
    default:
      return "Selected";
  }
};

const groupGarmentRequirements = (
  requirements: PlannedMeasurementRequirement[],
): Array<[string, PlannedMeasurementRequirement[]]> =>
  Array.from(
    requirements.reduce((sections, requirement) => {
      const garmentKey = requirement.garmentKey || "unknown";
      const current = sections.get(garmentKey) || [];
      current.push(requirement);
      sections.set(garmentKey, current);
      return sections;
    }, new Map<string, PlannedMeasurementRequirement[]>()),
  ).sort(([left], [right]) => left.localeCompare(right));

const MeasurementField = ({
  requirement,
  state,
  onChange,
  onFieldFocus,
  onFieldBlur,
  rangeRecheck,
}: {
  requirement: PlannedMeasurementRequirement;
  state: FutureMeasurementStateV1;
  onChange: (state: FutureMeasurementStateV1) => void;
  onFieldFocus?: (fieldKey: string) => void;
  onFieldBlur?: (fieldKey: string) => void;
  rangeRecheck: boolean;
}) => {
  const stored = getResolvedMeasurementValue(state, requirement);
  const displayValue = stored
    ? roundMeasurementDisplayValue(
        fromCanonicalCentimetres(stored.valueCm, state.unit),
      )
    : "";
  const inputId = `measurement-${requirement.key.replace(/[^a-z0-9_-]/gi, "-")}`;
  const hasInvalidValue = state.invalidInputKeys.includes(requirement.key);
  const implausible = state.diagnostics.some(
    (diagnostic) =>
      diagnostic.code === "implausible_measurement_value" &&
      diagnostic.measurementId === requirement.measurementId &&
      (requirement.scope === "shared" || diagnostic.garmentKey === requirement.garmentKey),
  );
  const errorId = `${inputId}-error`;
  const unitWord = state.unit === "inch" ? "inches" : "centimetres";
  const calculated = requirement.inputSource === "calculated_average_factor";
  const optionalManual = requirement.inputSource === "optional_manual";
  const oneOfAlternative = Boolean(getRequiredAlternativeGroupId(requirement));
  const factorlessRequired =
    requirement.directInput &&
    requirement.averageFactor === null &&
    requirement.measurementId !== "total_height" &&
    !requirement.sampleGeometry &&
    (state.route === "medium_risk" ||
      state.route === "high_risk" ||
      state.route === "critical_risk");
  const ifApplicable = DRESS_CONDITIONAL_MEASUREMENT_ID_SET.has(
    requirement.measurementId,
  );
  const badge = stored?.provenance === "customer_entered"
    ? "Customer measurement"
    : calculated
    ? CALCULATED_FROM_HEIGHT_LABEL
    : optionalManual
      ? ifApplicable
        ? IF_APPLICABLE_LABEL
        : "Optional"
      : oneOfAlternative
        ? "One required"
        : "Required";
  const sampleGeometry = requirement.sampleGeometry;
  const fieldLabel = sampleGeometry
    ? getSampleClothCustomerLabel(
        requirement.measurementId,
        requirement.definition.customerLabel,
        requirement.labelDemographic,
      )
    : requirement.definition.customerLabel;
  const fieldInstruction = sampleGeometry
    ? getSampleClothFieldInstruction(sampleGeometry, requirement.measurementId)
    : requirement.definition.instructions;
  const convertedDisplay = sampleGeometry === "laid_flat_half_width" && stored
    ? roundMeasurementDisplayValue(
        fromCanonicalCentimetres(
          getSampleClothProductionEquivalentCm(stored.valueCm),
          state.unit,
        ),
      )
    : null;

  return (
    <label
      htmlFor={calculated ? undefined : inputId}
      data-measurement-field={requirement.measurementId}
      data-measurement-source={requirement.inputSource}
      data-measurement-calculated={calculated ? "true" : "false"}
      data-sample-geometry={sampleGeometry || undefined}
      className={`block min-w-0 rounded-xl border p-4 transition ${
        hasInvalidValue || implausible
          ? "border-red-400/70 bg-red-50/40"
          : calculated
            ? "border-heritage-green/10 bg-heritage-cream/35"
            : stored
              ? "border-heritage-green/30 bg-heritage-green/[0.03]"
              : "border-heritage-green/15 bg-heritage-cream/20"
      }`}
    >
      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="min-w-0 break-words text-sm font-bold text-heritage-green">
          {fieldLabel}
          <span className="ml-1 font-sans text-[11px] font-extrabold uppercase tracking-wider text-heritage-ink/75">
            ({unitWord})
          </span>
        </span>
        <span
          data-measurement-badge={badge}
          className="rounded-full border border-heritage-gold/40 bg-white px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-heritage-bronze"
        >
          {badge}
        </span>
      </span>
      {fieldInstruction && (
        <span className="mt-1 block break-words text-xs leading-relaxed font-medium text-heritage-ink/80">
          {fieldInstruction}
        </span>
      )}
      {factorlessRequired && (
        <span
          data-measurement-factorless-required="true"
          className="mt-1 block break-words text-xs font-semibold leading-relaxed text-heritage-bronze"
        >
          {FACTORLESS_REQUIRED_MESSAGE}
        </span>
      )}
      {calculated ? (
        <span className="relative mt-3 block">
          <span
            className="flex min-h-11 w-full min-w-0 items-center rounded-xl border border-heritage-green/15 bg-heritage-cream/50 px-3 pr-14 text-sm text-heritage-ink"
            data-measurement-calculated-value={stored ? String(displayValue) : "pending"}
          >
            {stored ? displayValue : (
              <span className="font-semibold text-heritage-ink/65">Pending</span>
            )}
          </span>
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-extrabold text-heritage-ink/70">
            {state.unit === "inch" ? "in" : "cm"}
          </span>
        </span>
      ) : (
        <span className="relative mt-3 block">
          <input
            id={inputId}
            type="number"
            min="0.01"
            step="0.01"
            inputMode="decimal"
            aria-invalid={hasInvalidValue || implausible || undefined}
            aria-describedby={hasInvalidValue || implausible ? errorId : undefined}
            aria-label={`${fieldLabel} in ${unitWord}`}
            data-hand-guide-target={
              badge === "Required" && displayValue === ""
                ? "measurement-required-field"
                : undefined
            }
            value={displayValue}
            onFocus={() => onFieldFocus?.(requirement.key)}
            onBlur={() => onFieldBlur?.(requirement.key)}
            onChange={(event) => {
              const raw = event.target.value;
              onChange(setFutureMeasurementInput({
                state,
                requirement,
                displayValue: raw === "" ? null : Number(raw),
              }));
            }}
            className="min-h-11 w-full min-w-0 rounded-xl border border-heritage-green/20 bg-white px-3 pr-14 text-sm text-heritage-ink outline-none transition focus:border-heritage-gold focus:ring-2 focus:ring-heritage-gold/30"
          />
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-extrabold text-heritage-ink/70">
            {state.unit === "inch" ? "in" : "cm"}
          </span>
        </span>
      )}
      {convertedDisplay != null && !hasInvalidValue && (
        <span
          data-sample-converted="true"
          data-sample-converted-value={String(convertedDisplay)}
          className="mt-2 block text-xs font-semibold text-heritage-green/80"
        >
          Production equivalent {convertedDisplay} {state.unit === "inch" ? "in" : "cm"}
        </span>
      )}
      {hasInvalidValue && (
        <span id={errorId} className="mt-2 block text-xs font-semibold text-red-700">
          Enter a positive measurement value.
        </span>
      )}
      {implausible && !hasInvalidValue && (
        <span
          id={errorId}
          data-measurement-implausible="true"
          className="mt-2 block text-xs font-semibold text-red-700"
        >
          {formatImplausibleMeasurementMessage(
            requirement.measurementId,
            requirement.definition.kind,
            state.unit,
            requirement.sampleGeometry,
          )}
          {stored
            ? ` Entered as ${formatDualUnitMeasurementDisplay(stored.valueCm, state.unit)}.`
            : ""}
        </span>
      )}
      {rangeRecheck && !hasInvalidValue && !implausible && (
        <span className="mt-2 block text-xs font-semibold text-heritage-bronze">
          {RANGE_RECHECK_MESSAGE}
        </span>
      )}
      {stored && !hasInvalidValue && !implausible && !calculated && !rangeRecheck && (
        <span
          data-measurement-dual-unit="true"
          className="mt-2 block text-xs font-semibold text-heritage-green/75"
        >
          Saved · {formatDualUnitMeasurementDisplay(stored.valueCm, state.unit)}
        </span>
      )}
    </label>
  );
};

export interface MeasurementGroupFocusRequest {
  readonly id: number;
  /** Person to show; null keeps the current (sole) wearer. */
  readonly wearerId: string | null;
  /** "shared" or a garment occurrence key. */
  readonly groupKey: string;
}

export const MEASUREMENT_GROUP_SHARED_KEY = "shared";
const MEASUREMENT_GROUP_SECTION_ORDER: readonly MeasurementSectionKind[] = [
  "required",
  "calculated",
  "optional",
];

const MeasurementSection = ({
  title,
  description,
  requirements,
  state,
  onChange,
  onFieldFocus,
  onFieldBlur,
  section,
  sampleMode,
  occurrenceLabels,
  heightPending = false,
  registerGroupHeading,
}: {
  title: string;
  description: string;
  requirements: PlannedMeasurementRequirement[];
  state: FutureMeasurementStateV1;
  onChange: (state: FutureMeasurementStateV1) => void;
  onFieldFocus?: (fieldKey: string) => void;
  onFieldBlur?: (fieldKey: string) => void;
  section: MeasurementSectionKind;
  sampleMode: boolean;
  occurrenceLabels: ReadonlyMap<string, { conciseLabel: string }>;
  /** Calculated section only: no valid Total Height yet, so estimates are pending. */
  heightPending?: boolean;
  /** Registers each group heading so a Summary Edit jump can focus it. */
  registerGroupHeading?: (key: string, element: HTMLElement | null) => void;
}) => {
  const sharedRequirements = requirements.filter(isSharedPresentationRequirement);
  const garmentRequirementSections = groupGarmentRequirements(
    requirements.filter(
      (requirement) => !isSharedPresentationRequirement(requirement),
    ),
  );
  const completedCount = countSatisfiedRequiredMeasurementUnits({
    requirements,
    entered: state.entered,
    invalidInputKeys: state.invalidInputKeys,
  });
  const requiredCount = countRequiredMeasurementUnits(requirements);
  const activeBagEmpty = isFutureMeasurementEnteredBagEmpty(
    getActiveFutureMeasurementEntered(state),
  );
  const canClearActive = section === "required" && !activeBagEmpty;

  const renderFields = (fields: PlannedMeasurementRequirement[]) =>
    fields.map((requirement) => (
      <MeasurementField
        key={requirement.key}
        requirement={requirement}
        state={state}
        onChange={onChange}
        onFieldFocus={onFieldFocus}
        onFieldBlur={onFieldBlur}
        rangeRecheck={state.diagnostics.some(
          (diagnostic) =>
            diagnostic.code === "measurement_range_recheck" &&
            diagnostic.measurementId === requirement.measurementId &&
            (requirement.scope === "shared" || diagnostic.garmentKey === requirement.garmentKey),
        )}
      />
    ));

  return (
    <section
      data-measurement-section={section}
      className={`rounded-2xl border p-5 shadow-sm sm:p-6 ${
        section === "required"
          ? "border-heritage-gold/20 bg-white"
          : "border-heritage-green/15 bg-heritage-cream/25"
      }`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <Ruler aria-hidden="true" className="hidden sm:mt-0.5 sm:block sm:shrink-0 sm:text-heritage-gold" size={20} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Ruler aria-hidden="true" className="shrink-0 text-heritage-gold sm:hidden" size={20} />
            <h3 className="font-serif text-lg font-bold text-heritage-green">{title}</h3>
            {section === "required" && requiredCount > 0 && (
              <span className="rounded-full border border-heritage-gold/40 bg-white px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-heritage-bronze">
                {completedCount} of {requiredCount} complete
              </span>
            )}
            {section === "calculated" && (
              <span className="rounded-full border border-heritage-green/20 bg-white px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-heritage-ink/80">
                {CALCULATED_FROM_HEIGHT_LABEL}
              </span>
            )}
            {section === "optional" && (
              <span className="rounded-full border border-heritage-green/20 bg-white px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-heritage-ink/80">
                Optional
              </span>
            )}
            {section === "required" && (
              <button
                type="button"
                data-measurement-clear-all="true"
                disabled={!canClearActive}
                onClick={() => {
                  if (!canClearActive) return;
                  onChange(clearActiveFutureMeasurementEntered(state));
                }}
                className="ml-auto shrink-0 rounded-full border border-heritage-green/20 bg-white px-3 py-1 text-xs font-semibold text-heritage-green transition enabled:hover:border-heritage-gold/40 enabled:hover:bg-heritage-cream/40 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Clear all
              </button>
            )}
          </div>
          <p className="mt-1 text-sm font-medium leading-relaxed text-heritage-ink/80">{description}</p>
          {section === "calculated" && heightPending && (
            <p
              data-measurement-calculated-pending="true"
              data-measurement-calculated-waiting-on="total_height"
              className="mt-2 text-sm leading-relaxed font-medium text-heritage-ink/80"
            >
              {CALCULATED_FROM_HEIGHT_PENDING_COPY}
            </p>
          )}
        </div>
      </div>
      {sharedRequirements.length > 0 && (
        <div
          className="mt-6 border-t border-heritage-gold/12 pt-6 sm:mt-5 sm:border-t-0 sm:pt-0"
          data-measurement-group={MEASUREMENT_GROUP_SHARED_KEY}
          data-measurement-group-section={section}
        >
          <h4
            ref={(element) =>
              registerGroupHeading?.(`${section}:${MEASUREMENT_GROUP_SHARED_KEY}`, element)
            }
            tabIndex={-1}
            data-measurement-group-heading={MEASUREMENT_GROUP_SHARED_KEY}
            className="scroll-mt-24 text-xs font-bold uppercase tracking-wider text-heritage-green outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
          >
            {sampleMode ? "Shared sample measurements" : "Shared Body Measurements"}
          </h4>
          <p className="mt-1 text-sm font-medium leading-relaxed text-heritage-ink/80">
            {sampleMode
              ? "Shared sample measurements are entered once and used for all applicable garments."
              : section === "calculated"
                ? "Shared body measurements are calculated once from your Total Height and used for all applicable garments."
                : "Shared body measurements are entered once and used for all applicable garments."}
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {renderFields(sharedRequirements)}
          </div>
        </div>
      )}
      {garmentRequirementSections.map(([garmentKey, garmentRequirements]) => {
        const individualRequirements = garmentRequirements.filter(
          (requirement) => !getRequiredAlternativeGroupId(requirement),
        );
        const alternativeGroups = collectRequiredAlternativeGroups(garmentRequirements);
        return (
        <div
          key={garmentKey}
          className="mt-5"
          data-measurement-group={garmentKey}
          data-measurement-group-section={section}
        >
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h4
              ref={(element) => registerGroupHeading?.(`${section}:${garmentKey}`, element)}
              tabIndex={-1}
              data-measurement-group-heading={garmentKey}
              className="scroll-mt-24 font-serif text-base font-bold text-heritage-green outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
            >
              {formatGarmentLabel(occurrenceLabels, garmentRequirements[0]?.garmentType, garmentKey)} Measurements
            </h4>
            <span className="rounded-full border border-heritage-gold/40 bg-heritage-cream/35 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-heritage-bronze">
              Garment specific
            </span>
          </div>
          {individualRequirements.length > 0 && (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {renderFields(individualRequirements)}
            </div>
          )}
          {[...alternativeGroups.entries()].map(([groupId, members]) => (
            <div
              key={groupId}
              data-measurement-alternative-group={members[0]?.alternativeGroup}
              className="mt-4 rounded-xl border border-heritage-gold/20 bg-heritage-cream/20 p-4"
            >
              <h5 className="text-xs font-bold uppercase tracking-wider text-heritage-green">
                Sleeve Length
              </h5>
              <p className="mt-1 text-sm font-medium leading-relaxed text-heritage-ink/80">
                Enter the length that matches the sleeve.
              </p>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {renderFields(members)}
              </div>
            </div>
          ))}
        </div>
        );
      })}
    </section>
  );
};

const MEASUREMENT_GUIDE_FLASH_MS = 800;
const MEASUREMENT_GUIDE_FLASH_CLASS =
  "ring-4 ring-heritage-gold border-heritage-gold motion-safe:animate-measurement-guide-flash";

const measurementGuidePrefersReducedMotion = (): boolean =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const isTypingIntoField = (): boolean => {
  if (typeof document === "undefined") return false;
  const active = document.activeElement as HTMLElement | null;
  if (!active) return false;
  if (active.tagName === "TEXTAREA" || active.isContentEditable) return true;
  return active.tagName === "INPUT" && (active as HTMLInputElement).type !== "radio";
};

const toScopedGarmentPick = (
  wearerScopeKey: string,
  garmentKey: string | null,
): string | null => (garmentKey ? `${wearerScopeKey}:${garmentKey}` : null);

const parseScopedGarmentPick = (
  scopedPick: string | null,
  wearerScopeKey: string,
): string | null => {
  if (!scopedPick) return null;
  const prefix = `${wearerScopeKey}:`;
  return scopedPick.startsWith(prefix) ? scopedPick.slice(prefix.length) : null;
};

export const DormantFutureMeasurementStep = ({
  plan,
  state,
  physicalGarments = [],
  garmentLabels,
  unassignedGarments,
  multiPersonAssignmentActive = true,
  setupPendingGarments = [],
  hydrationInvalid = false,
  orderMeasurementsComplete,
  otherWearerIncompleteLabels = [],
  emptyWearerLabels = [],
  nextIncompleteWearer = null,
  onGoToWearer,
  restoredGarmentKey = null,
  activeWearerLabel = null,
  activeWearerGarmentLabels = [],
  wearerChips = [],
  activeWearerId = null,
  onSelectWearer,
  copyableBodyMeasurementWearers = [],
  onCopySharedBodyMeasurements,
  onAssignUnassignedGarment,
  onAddPersonAndAssignGarment,
  groupFocusRequest = null,
  onGroupFocusHandled,
  wearerAssignmentPanel,
  onChange,
  onRouteChange,
  onBack,
  onContinue,
}: DormantFutureMeasurementStepProps) => {
  const baseOccurrenceLabels = projectOccurrenceDisplayLabels(physicalGarments);
  const occurrenceLabels = garmentLabels
    ? new Map(
        Array.from(baseOccurrenceLabels.entries()).map(([key, entry]) => {
          const customLabel = garmentLabels[key];
          return [
            key,
            customLabel && customLabel.trim().length > 0
              ? { ...entry, conciseLabel: customLabel }
              : entry,
          ] as const;
        }),
      )
    : baseOccurrenceLabels;
  const resolveDisplayGarmentLabel = (
    garmentType?: string,
    garmentKey?: string,
  ): string => {
    if (garmentKey && garmentLabels?.[garmentKey]) {
      return garmentLabels[garmentKey];
    }
    return formatGarmentLabel(occurrenceLabels, garmentType, garmentKey);
  };
  const activeWearerScopeKey = activeWearerId ?? "__sole__";
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [guideModalOpen, setGuideModalOpen] = useState(false);
  const [guideModalKind, setGuideModalKind] =
    useState<MeasurementGuideKind>("close_to_body");
  const openGuideModal = (kind: MeasurementGuideKind) => {
    setGuideModalKind(kind);
    setGuideModalOpen(true);
  };
  useReportDesignStudioBlockingOverlay("step7-measurement-guide-modal", guideModalOpen);
  const [assignModalGarmentKey, setAssignModalGarmentKey] = useState<string | null>(
    null,
  );
  const [assignModalNewPersonName, setAssignModalNewPersonName] = useState("");
  const [assignModalError, setAssignModalError] = useState<string | null>(null);
  const [selectedCopySourceId, setSelectedCopySourceId] = useState<string>("");
  const [pendingCopyConfirmation, setPendingCopyConfirmation] = useState<{
    wearerScopeKey: string;
    sourceWearerId: string;
    sourceLabel: string;
    sharedCount: number;
  } | null>(null);
  const [undoCopyByWearerScope, setUndoCopyByWearerScope] = useState<
    Record<
      string,
      {
        sourceLabel: string;
        copiedCount: number;
        previousMeasurement: FutureMeasurementStateV1;
      }
    >
  >({});
  const incomingGarmentKey = restoredGarmentKey ?? state.activeGarmentKey ?? null;
  const incomingScopedPick = toScopedGarmentPick(
    activeWearerScopeKey,
    incomingGarmentKey,
  );
  const [pickedGarmentScopedKey, setPickedGarmentScopedKey] = useState<string | null>(
    () => incomingScopedPick,
  );
  const lastExternalPickRef = useRef<string | null>(incomingScopedPick);
  const setPickedGarmentKeyForActiveWearer = (garmentKey: string | null) => {
    setPickedGarmentScopedKey(toScopedGarmentPick(activeWearerScopeKey, garmentKey));
  };
  const pickedGarmentKey =
    parseScopedGarmentPick(pickedGarmentScopedKey, activeWearerScopeKey) ??
    incomingGarmentKey;
  useEffect(() => {
    if (incomingScopedPick === lastExternalPickRef.current) {
      return;
    }
    lastExternalPickRef.current = incomingScopedPick;
    setPickedGarmentScopedKey(incomingScopedPick);
  }, [incomingScopedPick]);
  const [pendingChipSelectionScope, setPendingChipSelectionScope] = useState<string | null>(
    null,
  );
  const allowPendingChipSelection = pendingChipSelectionScope === activeWearerScopeKey;
  const setAllowPendingChipSelection = (allow: boolean) => {
    setPendingChipSelectionScope(allow ? activeWearerScopeKey : null);
  };
  const previousSelectedGarmentKeyRef = useRef<string | null>(null);
  const previousActiveWearerIdRef = useRef<string | null>(activeWearerId);
  const previousSelectedRemainingRef = useRef<number | null>(null);
  const previousSharedRemainingRef = useRef<number | null>(null);
  const focusedFieldKeyRef = useRef<string | null>(null);
  const isFieldInputChangeRef = useRef(false);
  useEffect(() => {
    focusedFieldKeyRef.current = null;
  }, [activeWearerId]);
  // Guide cue: only a customer click on an Option 1 / Option 2 radio requests it (never mount/restore).
  const [guideCueRequest, setGuideCueRequest] = useState(0);
  const [guideCuePhase, setGuideCuePhase] = useState<"idle" | "flash" | "beam">("idle");
  const [guideCueTarget, setGuideCueTarget] = useState<"form" | "options">("form");
  const measurementGuideRef = useRef<HTMLElement | null>(null);
  const measurementOptionsRef = useRef<HTMLElement | null>(null);
  // Wearer jump: only a customer click on GO TO <WEARER> requests it (never chips, mount or restore).
  const activeWearerJumpAnchorRef = useRef<HTMLDivElement | null>(null);
  const [wearerJumpRequest, setWearerJumpRequest] = useState<{
    wearerId: string;
    seq: number;
  } | null>(null);
  const profilePendingBannerRef = useRef<HTMLElement | null>(null);
  const [remainingGarmentJumpRequest, setRemainingGarmentJumpRequest] = useState<{
    garmentKey: string;
    seq: number;
  } | null>(null);
  const requestGuideCue = (target: "form" | "options") => {
    setGuideCueTarget(target);
    setGuideCueRequest((count) => count + 1);
  };
  useEffect(() => {
    if (guideCueRequest === 0) return;
    const guide =
      guideCueTarget === "options" ? measurementOptionsRef.current : measurementGuideRef.current;
    const reducedMotion = measurementGuidePrefersReducedMotion();
    if (guide && typeof guide.scrollIntoView === "function") {
      guide.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
    }
    if (guide && typeof guide.focus === "function" && !isTypingIntoField()) {
      try {
        guide.focus({ preventScroll: true });
      } catch {
        // Focus is a courtesy; never block the cue.
      }
    }
    if (reducedMotion) {
      setGuideCuePhase("idle");
      return;
    }
    setGuideCuePhase("flash");
    const timer = setTimeout(() => setGuideCuePhase("beam"), MEASUREMENT_GUIDE_FLASH_MS);
    return () => clearTimeout(timer);
  }, [guideCueRequest, guideCueTarget]);
  const resolvedState = reconcileFutureMeasurementState({ state, plan });
  const selectedMethod = isSelectedMeasurementMethod(resolvedState.route)
    ? resolvedState.route
    : null;
  // Runs after the wearer switch commits (the form section remounts on activeWearerId).
  useEffect(() => {
    if (!wearerJumpRequest || activeWearerId !== wearerJumpRequest.wearerId) return;
    setWearerJumpRequest(null);
    const schedule = (callback: () => void) => {
      if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
        window.requestAnimationFrame(callback);
      } else {
        callback();
      }
    };
    schedule(() => {
      const target =
        activeWearerJumpAnchorRef.current ??
        (!selectedMethod ? measurementOptionsRef.current : measurementGuideRef.current);
      target?.scrollIntoView?.({
        behavior: measurementGuidePrefersReducedMotion() ? "auto" : "smooth",
        block: "start",
      });
      // Let the scroll settle before focus, like the group-focus jump does.
      schedule(() => {
        target?.focus?.({ preventScroll: true });
      });
    });
  }, [wearerJumpRequest, activeWearerId, selectedMethod, hydrationInvalid]);
  const selectedRoute = isSelectedMeasurementRiskRoute(resolvedState.route)
    ? resolvedState.route
    : null;
  const sampleSelected = isSampleClothMeasurementMethod(selectedMethod);
  const onsiteSelected = isOnsitePhysicalMeasurementMethod(selectedMethod);
  const presentationRequirements = projectMeasurementRequirementsForPresentation({
    requirements: plan.requirements,
    state: resolvedState,
  });
  const requiredRequirements = selectedMethod
    ? presentationRequirements.filter((requirement) => requirement.section === "required")
    : [];
  const requiredUnitCount = countRequiredMeasurementUnits(requiredRequirements);
  const completedManualInputCount = countSatisfiedRequiredMeasurementUnits({
    requirements: requiredRequirements,
    entered: resolvedState.entered,
    invalidInputKeys: resolvedState.invalidInputKeys,
  });
  const remainingManualInputCount = countRemainingCustomerRequiredMeasurementUnits({
    plan,
    state: resolvedState,
  });
  const criticalRiskSupported = plan.criticalRiskSupported;
  const criticalRiskUnavailable = selectedRoute === "critical_risk" && !criticalRiskSupported;
  const criticalRiskBlockingLabels = (plan.criticalRiskBlockingGarmentKeys || []).map(
    (garmentKey) => {
      const garmentType = physicalGarments.find(
        (garment) => garment.garmentKey === garmentKey,
      )?.garmentType;
      return formatGarmentLabel(occurrenceLabels, garmentType, garmentKey);
    },
  );
  const criticalRiskBlockMessage = criticalRiskUnavailableCopy(criticalRiskBlockingLabels);
  const audienceNotice = plan.audienceNotice || null;
  const audienceNoticeMessage = audienceNotice && audienceNotice.garmentKeys.length > 0
    ? measurementAudienceNoticeCopy(
        audienceNotice,
        audienceNotice.garmentKeys.map((garmentKey) => {
          const garmentType = physicalGarments.find(
            (garment) => garment.garmentKey === garmentKey,
          )?.garmentType;
          return formatGarmentLabel(occurrenceLabels, garmentType, garmentKey);
        }),
      )
    : null;
  const unsupportedGarments = selectedMethod
    ? resolvedState.diagnostics.filter(
        (diagnostic) => diagnostic.code === "measurement_profile_unmapped",
      )
    : [];
  const measurableGarmentKeys = new Set(
    presentationRequirements
      .map((requirement) => requirement.garmentKey)
      .filter((garmentKey): garmentKey is string => Boolean(garmentKey)),
  );
  const plannedGarmentKeys = new Set(
    [
      ...measurableGarmentKeys,
      ...resolvedState.diagnostics.map((diagnostic) => diagnostic.garmentKey),
    ].filter((garmentKey): garmentKey is string => Boolean(garmentKey)),
  );
  const rawAssignmentPendingGarments = multiPersonAssignmentActive
    ? (unassignedGarments ?? setupPendingGarments)
    : [];
  const assignmentPendingGarments = rawAssignmentPendingGarments;
  const hasUnassignedGarments = assignmentPendingGarments.length > 0;
  useReportDesignStudioBlockingOverlay(
    "step5-unassigned-garment-dialog",
    assignModalOpen && hasUnassignedGarments,
  );
  const unassignedGarmentKeySet = new Set(
    assignmentPendingGarments.map((garment) => garment.garmentKey),
  );
  const measurementGarments = [
    ...physicalGarments.filter((garment) => plannedGarmentKeys.has(garment.garmentKey)),
    ...assignmentPendingGarments.filter(
      (garment) => !plannedGarmentKeys.has(garment.garmentKey),
    ),
  ];
  const profilePendingGarmentKeys = measurementGarments
    .filter(
      (garment) =>
        !unassignedGarmentKeySet.has(garment.garmentKey) &&
        (
          unsupportedGarments.some(
            (diagnostic) => diagnostic.garmentKey === garment.garmentKey,
          ) ||
          !measurableGarmentKeys.has(garment.garmentKey)
        ),
    )
    .map((garment) => garment.garmentKey);
  const chipProjection = projectMeasurementGarmentChipStates({
    garmentKeys: measurementGarments.map((garment) => garment.garmentKey),
    requiredRequirements,
    state: resolvedState,
    unassignedGarmentKeys: [...unassignedGarmentKeySet],
    profilePendingGarmentKeys,
  });
  const chipByGarmentKey = new Map(
    chipProjection.chips.map((chip) => [chip.garmentKey, chip]),
  );
  const defaultGarmentKey =
    chipProjection.chips.find((chip) => chip.kind === "remaining")?.garmentKey ??
    (chipProjection.sharedRemainingCount > 0
      ? chipProjection.chips.find((chip) => chip.kind === "shared")?.garmentKey
      : null) ??
    chipProjection.chips.find((chip) => chip.kind === "done")?.garmentKey ??
    measurementGarments.find((garment) => measurableGarmentKeys.has(garment.garmentKey))
      ?.garmentKey ??
    chipProjection.chips.find((chip) => chip.kind === "assignment")?.garmentKey ??
    null;
  const pickExists = Boolean(
    pickedGarmentKey &&
    measurementGarments.some((garment) => garment.garmentKey === pickedGarmentKey),
  );
  const pickedChipState = pickExists && pickedGarmentKey
    ? chipByGarmentKey.get(pickedGarmentKey) || null
    : null;
  const pickIsPending =
    pickedChipState?.kind === "assignment" || pickedChipState?.kind === "profile";
  const selectedGarmentKey =
    pickExists && (!pickIsPending || allowPendingChipSelection)
      ? pickedGarmentKey
      : defaultGarmentKey;
  const selectedChip: MeasurementGarmentChipState | null = selectedGarmentKey
    ? chipByGarmentKey.get(selectedGarmentKey) || null
    : null;
  const selectedGarmentUnassigned = selectedChip?.kind === "assignment";
  const selectedGarmentProfilePending = selectedChip?.kind === "profile";
  const selectedGarmentPending =
    selectedGarmentUnassigned || selectedGarmentProfilePending;
  const effectiveWearerChips: readonly MeasurementWearerChip[] =
    wearerChips.length > 0
      ? wearerChips
      : activeWearerId
        ? [
            {
              wearerId: activeWearerId,
              label: activeWearerLabel || "Person 1",
            },
          ]
        : [];
  const activeModalGarment =
    assignmentPendingGarments.find(
      (garment) => garment.garmentKey === assignModalGarmentKey,
    ) ??
    assignmentPendingGarments[0] ??
    null;
  const openAssignModal = (preferredGarmentKey?: string | null) => {
    if (!hasUnassignedGarments) return;
    const targetKey =
      preferredGarmentKey &&
      assignmentPendingGarments.some(
        (garment) => garment.garmentKey === preferredGarmentKey,
      )
        ? preferredGarmentKey
        : selectedGarmentUnassigned && selectedGarmentKey
          ? selectedGarmentKey
          : assignmentPendingGarments[0]?.garmentKey ?? null;
    setAssignModalGarmentKey(targetKey);
    setAssignModalError(null);
    setAssignModalOpen(true);
  };
  useEffect(() => {
    if (!hasUnassignedGarments && assignModalOpen) {
      setAssignModalOpen(false);
      setAssignModalError(null);
      setAssignModalNewPersonName("");
    }
  }, [hasUnassignedGarments, assignModalOpen]);
  const handleAssignToExistingPerson = (wearerId: string) => {
    const targetGarment = activeModalGarment;
    if (!targetGarment) return;
    if (!onAssignUnassignedGarment) {
      setAssignModalError("Unable to assign this garment right now.");
      return;
    }
    const remainingAfter = assignmentPendingGarments.filter(
      (garment) => garment.garmentKey !== targetGarment.garmentKey,
    );
    setAssignModalError(null);
    onAssignUnassignedGarment(targetGarment.garmentKey, wearerId);
    setAllowPendingChipSelection(false);
    setPickedGarmentScopedKey(toScopedGarmentPick(wearerId, targetGarment.garmentKey));
    if (remainingAfter.length === 0) {
      setAssignModalOpen(false);
      setAssignModalNewPersonName("");
    } else {
      setAssignModalGarmentKey(remainingAfter[0]?.garmentKey ?? null);
    }
  };
  const handleAddNewPersonAndAssign = () => {
    const targetGarment = activeModalGarment;
    if (!targetGarment) return;
    const trimmedName = assignModalNewPersonName.trim().slice(0, 40).trim();
    if (!trimmedName) {
      setAssignModalError("Enter a name or nickname to add a new person.");
      return;
    }
    if (!onAddPersonAndAssignGarment) {
      setAssignModalError("Unable to add a new person right now.");
      return;
    }
    const remainingAfter = assignmentPendingGarments.filter(
      (garment) => garment.garmentKey !== targetGarment.garmentKey,
    );
    setAssignModalError(null);
    setAssignModalNewPersonName("");
    onAddPersonAndAssignGarment(trimmedName, targetGarment.garmentKey);
    setAllowPendingChipSelection(false);
    if (remainingAfter.length === 0) {
      setAssignModalOpen(false);
    } else {
      setAssignModalGarmentKey(remainingAfter[0]?.garmentKey ?? null);
    }
  };
  const activeCopySources = copyableBodyMeasurementWearers.filter(
    (source) => source.wearerId !== activeWearerId && source.sharedCount > 0,
  );
  const selectedCopySource =
    activeCopySources.find((source) => source.wearerId === selectedCopySourceId) ??
    activeCopySources[0] ??
    null;
  const activePendingCopyConfirmation =
    pendingCopyConfirmation &&
    pendingCopyConfirmation.wearerScopeKey === activeWearerScopeKey
      ? pendingCopyConfirmation
      : null;
  const activeUndoCopy = undoCopyByWearerScope[activeWearerScopeKey] ?? null;
  const clearUndoCopyForActiveWearer = () => {
    setUndoCopyByWearerScope((current) => {
      if (!(activeWearerScopeKey in current)) return current;
      const next = { ...current };
      delete next[activeWearerScopeKey];
      return next;
    });
  };
  const handleConfirmCopySharedBodyMeasurements = () => {
    if (!activePendingCopyConfirmation || !onCopySharedBodyMeasurements) return;
    const fallbackPrevious = structuredClone(state);
    const result = onCopySharedBodyMeasurements(
      activePendingCopyConfirmation.sourceWearerId,
    );
    if (result !== null) {
      const feedback =
        result && typeof result === "object" ? result : null;
      setUndoCopyByWearerScope((current) => ({
        ...current,
        [activeWearerScopeKey]: {
          sourceLabel: activePendingCopyConfirmation.sourceLabel,
          copiedCount:
            feedback?.copiedCount ?? activePendingCopyConfirmation.sharedCount,
          previousMeasurement:
            feedback?.previousMeasurement ?? fallbackPrevious,
        },
      }));
    }
    setPendingCopyConfirmation(null);
  };
  const handleUndoCopySharedBodyMeasurements = () => {
    if (!activeUndoCopy) return;
    const snapshot = structuredClone(activeUndoCopy.previousMeasurement);
    clearUndoCopyForActiveWearer();
    onChange(snapshot);
  };
  const projectionNextKey = chipProjection.nextIncompleteGarmentKey;
  const projectionNextChip = projectionNextKey
    ? chipByGarmentKey.get(projectionNextKey) || null
    : null;
  const nextIncompleteGarmentKey =
    chipProjection.chips.find(
      (chip) =>
        chip.kind === "remaining" && chip.garmentKey !== selectedGarmentKey,
    )?.garmentKey ??
    (projectionNextChip?.kind === "remaining" ? projectionNextKey : null) ??
    null;
  const nextIncompleteGarmentLabel = nextIncompleteGarmentKey
    ? formatGarmentLabel(
        occurrenceLabels,
        measurementGarments.find(
          (garment) => garment.garmentKey === nextIncompleteGarmentKey,
        )?.garmentType,
        nextIncompleteGarmentKey,
      )
    : null;
  const selectedGarmentRemaining =
    selectedChip?.kind === "remaining"
      ? selectedChip.remainingCount
      : selectedChip?.kind === "done" || selectedChip?.kind === "shared"
        ? 0
        : null;
  const selectGarmentKey = (garmentKey: string) => {
    const chip = chipByGarmentKey.get(garmentKey);
    const kind = chip?.kind || "profile";
    previousSelectedGarmentKeyRef.current = garmentKey;
    previousActiveWearerIdRef.current = activeWearerId;
    previousSelectedRemainingRef.current =
      kind === "remaining"
        ? chip?.remainingCount ?? 0
        : kind === "done" || kind === "shared"
          ? 0
          : null;
    previousSharedRemainingRef.current = chipProjection.sharedRemainingCount;
    setAllowPendingChipSelection(kind === "assignment" || kind === "profile");
    setPickedGarmentKeyForActiveWearer(garmentKey);
    if (state.activeGarmentKey !== garmentKey) {
      onChange({ ...state, activeGarmentKey: garmentKey });
    }
    if (kind === "assignment") {
      openAssignModal(garmentKey);
    }
  };
  const handleFieldFocus = (fieldKey: string) => {
    focusedFieldKeyRef.current = fieldKey;
    if (selectedGarmentKey && pickedGarmentKey !== selectedGarmentKey) {
      setPickedGarmentKeyForActiveWearer(selectedGarmentKey);
    }
  };
  const handleFieldBlur = (fieldKey: string) => {
    if (focusedFieldKeyRef.current === fieldKey) {
      focusedFieldKeyRef.current = null;
    }
  };
  const handleFieldChange = (nextState: FutureMeasurementStateV1) => {
    isFieldInputChangeRef.current = true;
    clearUndoCopyForActiveWearer();
    if (selectedGarmentKey && pickedGarmentKey !== selectedGarmentKey) {
      setPickedGarmentKeyForActiveWearer(selectedGarmentKey);
    }
    onChange(
      selectedGarmentKey && nextState.activeGarmentKey !== selectedGarmentKey
        ? { ...nextState, activeGarmentKey: selectedGarmentKey }
        : nextState,
    );
  };
  useEffect(() => {
    const previousGarmentKey = previousSelectedGarmentKeyRef.current;
    const previousWearerId = previousActiveWearerIdRef.current;
    const previousRemaining = previousSelectedRemainingRef.current;
    const previousShared = previousSharedRemainingRef.current;
    const wasFieldInputChange = isFieldInputChangeRef.current;
    isFieldInputChangeRef.current = false;
    previousSelectedGarmentKeyRef.current = selectedGarmentKey;
    previousActiveWearerIdRef.current = activeWearerId;
    previousSelectedRemainingRef.current = selectedGarmentRemaining;
    previousSharedRemainingRef.current = chipProjection.sharedRemainingCount;

    // Never yank the active garment away while the customer is actively typing
    // into a measurement field (even when the first digit satisfies minCm).
    if (
      wasFieldInputChange ||
      focusedFieldKeyRef.current !== null ||
      isTypingIntoField()
    ) {
      return;
    }

    // Only auto-advance when the same wearer's same selected garment transitions
    // from incomplete (> 0 remaining) to complete (0 remaining), never when a newly
    // assigned garment replaces an unassigned/other garment on the first keystroke.
    const sameGarmentAndWearer =
      previousGarmentKey === selectedGarmentKey &&
      previousWearerId === activeWearerId;
    if (!sameGarmentAndWearer) return;

    const garmentJustCompleted =
      selectedGarmentRemaining === 0 &&
      previousRemaining !== null &&
      previousRemaining > 0 &&
      chipProjection.sharedRemainingCount === 0;
    const sharedJustCompleted =
      chipProjection.sharedRemainingCount === 0 &&
      previousShared !== null &&
      previousShared > 0 &&
      (selectedChip?.kind === "done" || selectedChip?.kind === "shared");
    if (!garmentJustCompleted && !sharedJustCompleted) return;
    if (!nextIncompleteGarmentKey || nextIncompleteGarmentKey === selectedGarmentKey) {
      return;
    }
    setAllowPendingChipSelection(false);
    setPickedGarmentKeyForActiveWearer(nextIncompleteGarmentKey);
    if (state.activeGarmentKey !== nextIncompleteGarmentKey) {
      onChange({ ...state, activeGarmentKey: nextIncompleteGarmentKey });
    }
  }, [
    activeWearerId,
    selectedGarmentRemaining,
    chipProjection.sharedRemainingCount,
    nextIncompleteGarmentKey,
    selectedGarmentKey,
    selectedChip?.kind,
    state,
    onChange,
  ]);
  // Summary section-Edit jump. Uses the same person / garment selection a
  // customer tap would, then scrolls to and focuses that group's heading.
  // Anything that no longer matches reports found=false (top-of-Step-7 fallback).
  const groupHeadingsRef = useRef(new Map<string, HTMLElement>());
  const registerGroupHeading = (key: string, element: HTMLElement | null) => {
    if (element) groupHeadingsRef.current.set(key, element);
    else groupHeadingsRef.current.delete(key);
  };
  const groupFocusProgressRef = useRef<{
    id: number;
    wearerRequested: boolean;
    garmentRequested: boolean;
    done: boolean;
  } | null>(null);
  useEffect(() => {
    const request = groupFocusRequest;
    if (!request) return;
    let progress = groupFocusProgressRef.current;
    if (!progress || progress.id !== request.id) {
      progress = { id: request.id, wearerRequested: false, garmentRequested: false, done: false };
      groupFocusProgressRef.current = progress;
    }
    if (progress.done) return;
    const finish = (found: boolean) => {
      progress!.done = true;
      onGroupFocusHandled?.(request.id, found);
    };
    if (request.wearerId && request.wearerId !== activeWearerId) {
      const knownWearer = wearerChips.some((chip) => chip.wearerId === request.wearerId);
      if (!knownWearer || !onSelectWearer || progress.wearerRequested) {
        finish(false);
        return;
      }
      progress.wearerRequested = true;
      onSelectWearer(request.wearerId);
      return;
    }
    if (request.groupKey !== MEASUREMENT_GROUP_SHARED_KEY) {
      if (!measurementGarments.some((garment) => garment.garmentKey === request.groupKey)) {
        finish(false);
        return;
      }
      // Check the stored selection too: right after a person switch the local
      // pick can still show the previous person's garment for one commit.
      if (
        selectedGarmentKey !== request.groupKey ||
        (state.activeGarmentKey ?? null) !== request.groupKey
      ) {
        if (progress.garmentRequested) {
          finish(false);
          return;
        }
        progress.garmentRequested = true;
        selectGarmentKey(request.groupKey);
        return;
      }
    }
    const findHeading = () =>
      MEASUREMENT_GROUP_SECTION_ORDER
        .map((section) => groupHeadingsRef.current.get(`${section}:${request.groupKey}`))
        .find((element): element is HTMLElement => Boolean(element));
    const heading = findHeading();
    if (!heading) {
      finish(false);
      return;
    }
    progress.done = true;
    const schedule = (callback: () => void) => {
      if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
        window.requestAnimationFrame(callback);
      } else {
        callback();
      }
    };
    // A late re-render can swap the heading node; always use the live one.
    const liveHeading = () =>
      heading.isConnected === false ? findHeading() : heading;
    schedule(() => {
      const target = liveHeading();
      if (!target) {
        onGroupFocusHandled?.(request.id, false);
        return;
      }
      target.scrollIntoView?.({ behavior: "auto", block: "start" });
      // Let the scroll settle before focus, like the stage-top navigation does.
      schedule(() => {
        const focusTarget = liveHeading();
        if (!focusTarget) {
          onGroupFocusHandled?.(request.id, false);
          return;
        }
        focusTarget.focus?.({ preventScroll: true });
        onGroupFocusHandled?.(request.id, true);
      });
    });
  });
  useEffect(() => {
    if (
      !remainingGarmentJumpRequest ||
      selectedGarmentKey !== remainingGarmentJumpRequest.garmentKey
    ) {
      return;
    }
    const targetKey = remainingGarmentJumpRequest.garmentKey;
    setRemainingGarmentJumpRequest(null);
    const schedule = (callback: () => void) => {
      if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
        window.requestAnimationFrame(callback);
      } else {
        callback();
      }
    };
    const findTarget = (): HTMLElement | null => {
      if (selectedGarmentProfilePending && profilePendingBannerRef.current) {
        return profilePendingBannerRef.current;
      }
      if (chipProjection.sharedRemainingCount > 0) {
        const sharedHeading = groupHeadingsRef.current.get(
          `required:${MEASUREMENT_GROUP_SHARED_KEY}`,
        );
        if (sharedHeading) return sharedHeading;
      }
      const garmentHeading = groupHeadingsRef.current.get(`required:${targetKey}`);
      if (garmentHeading) return garmentHeading;
      return (
        groupHeadingsRef.current.get(`required:${MEASUREMENT_GROUP_SHARED_KEY}`) ??
        activeWearerJumpAnchorRef.current ??
        measurementGuideRef.current
      );
    };
    schedule(() => {
      const target = findTarget();
      if (!target) return;
      target.scrollIntoView?.({
        behavior: measurementGuidePrefersReducedMotion() ? "auto" : "smooth",
        block: "start",
      });
      schedule(() => {
        findTarget()?.focus?.({ preventScroll: true });
      });
    });
  }, [
    remainingGarmentJumpRequest,
    selectedGarmentKey,
    selectedGarmentProfilePending,
    chipProjection.sharedRemainingCount,
  ]);
  const visibleRequirements = selectedGarmentKey
    ? presentationRequirements.filter(
        (requirement) =>
          requirement.garmentKey === selectedGarmentKey ||
          isSharedPresentationRequirement(requirement),
      )
    : presentationRequirements;
  const visibleRequiredRequirements = visibleRequirements.filter(
    (requirement) => requirement.section === "required",
  );
  const visibleCalculatedRequirements = visibleRequirements.filter(
    (requirement) => requirement.inputSource === "calculated_average_factor",
  );
  const visibleOptionalRequirements = visibleRequirements.filter(
    (requirement) => requirement.inputSource === "optional_manual",
  );
  const calculatedHeightPending = !isValidHeightForEstimates(
    resolvedState.entered.shared.total_height,
  );
  const selectedGarmentLabel = formatGarmentLabel(
    occurrenceLabels,
    physicalGarments.find((garment) => garment.garmentKey === selectedGarmentKey)?.garmentType,
    selectedGarmentKey || undefined,
  );
  const blockerMessages = selectedMethod
    ? [...new Set(
        resolvedState.diagnostics
          .filter((diagnostic) =>
            diagnostic.code !== "measurement_profile_unmapped" &&
            diagnostic.code !== "measurement_range_recheck",
          )
          .map(getBlockerMessage),
      )]
    : [];
  const canContinueToTryOn =
    !hydrationInvalid &&
    !hasUnassignedGarments &&
    otherWearerIncompleteLabels.length === 0 &&
    emptyWearerLabels.length === 0 &&
    isTryOnUnlockedByMeasurements(resolvedState) &&
    (orderMeasurementsComplete ?? true);
  const activeWearerComplete = isFutureMeasurementStageComplete(resolvedState);
  const unassignedLabels = assignmentPendingGarments.map((garment) =>
    formatGarmentLabel(occurrenceLabels, garment.garmentType, garment.garmentKey),
  );
  const profilePendingLabels = profilePendingGarmentKeys
    .map((garmentKey) =>
    formatGarmentLabel(
      occurrenceLabels,
      measurementGarments.find((garment) => garment.garmentKey === garmentKey)
        ?.garmentType,
      garmentKey,
    ),
  );
  const statusNextGarmentLabel =
    selectedChip?.kind === "remaining" && selectedGarmentLabel
      ? selectedGarmentLabel
      : nextIncompleteGarmentLabel ||
        ((projectionNextChip?.kind === "shared" || projectionNextChip?.kind === "done") &&
        projectionNextKey
          ? formatGarmentLabel(
              occurrenceLabels,
              measurementGarments.find(
                (garment) => garment.garmentKey === projectionNextKey,
              )?.garmentType,
              projectionNextKey,
            )
          : null);
  const showGoToNextGarment =
    !canContinueToTryOn &&
    Boolean(nextIncompleteGarmentKey) &&
    nextIncompleteGarmentKey !== selectedGarmentKey &&
    (selectedChip?.kind === "done" || selectedGarmentPending);
  const showGoToNextWearer =
    !canContinueToTryOn &&
    activeWearerComplete &&
    Boolean(nextIncompleteWearer?.wearerId) &&
    Boolean(onGoToWearer);
  const remainingJumpGarments =
    !onsiteSelected && measurementGarments.length > 1
      ? measurementGarments.filter(
          (garment) => (chipByGarmentKey.get(garment.garmentKey)?.kind || "profile") !== "done",
        )
      : [];
  const showRemainingGarmentsJump =
    !onsiteSelected &&
    measurementGarments.length > 1 &&
    remainingJumpGarments.length > 0 &&
    (visibleRequiredRequirements.length > 0 || selectedGarmentPending);
  const progressPresentation = projectMeasurementStepProgressPresentation({
    selectedMethod,
    sampleSelected,
    criticalRiskUnavailable,
    criticalRiskBlockMessage,
    activeWearerComplete,
    orderComplete: canContinueToTryOn,
    unassignedLabels,
    profilePendingLabels,
    remainingManualInputCount,
    nextIncompleteGarmentLabel: statusNextGarmentLabel,
    otherWearerIncompleteLabels,
    emptyWearerLabels,
    // Fit no longer gates garments, so there is never a fit conflict.
    fitConflictMessage: null,
    riskSelectionNotice: MEASUREMENT_RISK_SELECTION_NOTICE,
    sampleFormTitle: MEASUREMENT_SAMPLE_CLOTH_FORM_TITLE,
  });
  const routeSaveMessage = progressPresentation.statusMessage;
  const routeStatusLabel = progressPresentation.statusLabel;
  const beamMethodChoices =
    !canContinueToTryOn && !selectedMethod && !hydrationInvalid;
  const nextRemainingGarmentKey =
    chipProjection.chips.find((chip) => chip.kind === "remaining")?.garmentKey ?? null;
  const beamNextWearer = showGoToNextWearer;
  const beamNextRemainingGarment =
    !canContinueToTryOn &&
    Boolean(selectedMethod) &&
    !hydrationInvalid &&
    !beamNextWearer &&
    Boolean(nextRemainingGarmentKey);
  const withMeasurementGuideBeam = (className: string, active: boolean) =>
    active ? `${className} ${DESIGN_STUDIO_STEP_GUIDE_BEAM_CLASS}` : className;
  const sampleStatus = getStatusLabel(
    MEASUREMENT_SAMPLE_CLOTH_METHOD,
    selectedMethod,
    // Never show Complete on the sample chip while the order gate is locked.
    canContinueToTryOn && resolvedState.calculationStatus === "complete"
      ? "complete"
      : resolvedState.calculationStatus === "complete"
        ? "incomplete"
        : resolvedState.calculationStatus,
  );
  const onsiteStatus = getStatusLabel(
    MEASUREMENT_ONSITE_PHYSICAL_METHOD,
    selectedMethod,
    canContinueToTryOn && resolvedState.calculationStatus === "complete"
      ? "complete"
      : resolvedState.calculationStatus === "complete"
        ? "incomplete"
        : resolvedState.calculationStatus,
  );

  return (
    <section
      aria-labelledby="future-measurement-title"
      data-stage-id="measurement"
      data-measurement-status={hydrationInvalid ? "invalid" : resolvedState.calculationStatus}
      data-measurement-hydration={hydrationInvalid ? "invalid" : "ok"}
      data-measurement-risk-selected={selectedRoute || "none"}
      data-measurement-method-selected={selectedMethod || "none"}
      data-critical-risk-supported={criticalRiskSupported ? "true" : "false"}
      data-measurement-order-complete={canContinueToTryOn ? "true" : "false"}
      data-measurement-blocked-by-assignment={
        progressPresentation.blockedByAssignment ? "true" : "false"
      }
      className="space-y-4 font-sans"
    >
      <header className="rounded-2xl border border-heritage-gold/25 bg-white p-4 shadow-sm sm:p-5">
        <DesignStudioStepActions
          slot="header"
          backDestination="Personalized Additions"
          onBack={onBack}
          className="mb-3"
          forward={{
            destination: "AI Try-on",
            onClick: onContinue,
            disabled: !canContinueToTryOn,
            locked: !canContinueToTryOn,
            onLockedClick: () => {
              if (hasUnassignedGarments) {
                openAssignModal();
              }
              requestGuideCue(selectedMethod && !hydrationInvalid ? "form" : "options");
            },
            ariaLabel: "Continue to AI Try-on",
          }}
        />
        <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-heritage-bronze">
          {formatDesignStudioStepCounter("measurement")}
        </p>
        <h2
          id="future-measurement-title"
          className="mt-1 font-serif text-xl font-bold text-heritage-green sm:text-2xl"
        >
          Dimension / Measurement
        </h2>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed font-medium text-heritage-ink/80">
          Add the measurements needed for your selected garments. Numbers you type
          use the unit selected below. Switching between centimetres and inches
          converts saved values.
        </p>
        <div
          data-measurement-combined-guide-banner="true"
          className="mt-4 flex flex-col gap-3 rounded-2xl border border-heritage-gold/35 bg-heritage-cream/55 p-3.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-heritage-bronze">
              All-in-One Reference (38 Pages)
            </p>
            <p className="mt-0.5 text-xs font-bold leading-relaxed text-heritage-ink sm:text-sm">
              Generic garment matrix + Close-to-Body + Sample Cloth in one PDF.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              data-measurement-combined-guide-open="true"
              onClick={() => openGuideModal("combined")}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-heritage-green px-3.5 py-2 text-xs font-extrabold uppercase tracking-wider text-white shadow-sm transition hover:bg-heritage-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
            >
              <BookOpen size={14} aria-hidden="true" />
              <span>View Combined Guide</span>
            </button>
            <a
              href={MEASUREMENT_COMBINED_GUIDE_PDF_HREF}
              download={MEASUREMENT_COMBINED_GUIDE_PDF_DOWNLOAD_FILENAME}
              data-measurement-combined-guide-download="true"
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-heritage-green/30 bg-white px-3.5 py-2 text-xs font-extrabold uppercase tracking-wider text-heritage-green shadow-sm transition hover:border-heritage-gold hover:bg-heritage-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
            >
              <Download size={14} aria-hidden="true" />
              <span>Download PDF (38p)</span>
            </a>
          </div>
        </div>
      </header>

      {wearerAssignmentPanel}

      {activeWearerLabel ? (
        <section className="rounded-2xl border border-heritage-gold/20 bg-white p-4 shadow-sm sm:p-5">
          <div className="space-y-2">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-heritage-bronze">
                Measuring for
              </p>
              {wearerChips.length > 0 && onSelectWearer ? (
                <div
                  role="group"
                  aria-label="Measuring for"
                  data-measurement-wearer-chips="true"
                  className="mt-1.5 flex flex-wrap gap-2"
                >
                  {wearerChips.map((chip) => {
                    const selected = chip.wearerId === activeWearerId;
                    const hasProgressMetadata =
                      typeof chip.requiredCount === "number" ||
                      typeof chip.complete === "boolean" ||
                      chip.hasAssignedGarments === false;
                    const progressText =
                      typeof chip.requiredCount === "number" && chip.requiredCount > 0
                        ? `${chip.completedCount ?? 0}/${chip.requiredCount}`
                        : null;
                    return (
                      <button
                        key={chip.wearerId}
                        type="button"
                        data-measurement-wearer-chip={chip.wearerId}
                        data-measurement-wearer-chip-selected={selected ? "true" : "false"}
                        data-measurement-wearer-chip-complete={
                          hasProgressMetadata
                            ? chip.complete
                              ? "true"
                              : "false"
                            : undefined
                        }
                        data-measurement-wearer-chip-progress={progressText ?? undefined}
                        data-measurement-active-wearer={selected ? chip.label : undefined}
                        aria-pressed={selected}
                        className={`inline-flex min-h-9 items-center gap-2 rounded-xl border px-3 text-sm font-bold transition ${
                          selected
                            ? "border-heritage-green bg-heritage-green text-white"
                            : "border-heritage-green/30 bg-white text-heritage-green hover:border-heritage-green/60 hover:bg-heritage-cream/30"
                        }`}
                        onClick={() => {
                          if (!selected) onSelectWearer(chip.wearerId);
                        }}
                      >
                        <span>{chip.label}</span>
                        {hasProgressMetadata && (
                          <span
                            data-measurement-wearer-chip-badge={
                              chip.complete
                                ? "complete"
                                : chip.hasAssignedGarments === false
                                  ? "unassigned"
                                  : "progress"
                            }
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold leading-none ${
                              selected
                                ? "bg-white/20 text-white"
                                : chip.complete
                                  ? "bg-heritage-green/12 text-heritage-green"
                                  : "bg-heritage-gold/20 text-heritage-bronze"
                            }`}
                          >
                            {chip.complete ? (
                              <>
                                <Check size={11} aria-hidden="true" />
                                <span>{progressText ?? "Done"}</span>
                              </>
                            ) : chip.hasAssignedGarments === false ? (
                              <span>No garments</span>
                            ) : progressText ? (
                              <span>{progressText}</span>
                            ) : (
                              <span>Not started</span>
                            )}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p
                  data-measurement-active-wearer={activeWearerLabel}
                  className="mt-1 font-serif text-lg font-bold text-heritage-green sm:text-xl"
                >
                  {activeWearerLabel}
                </p>
              )}
            </div>
            <div data-measurement-active-garments="true">
              {activeWearerGarmentLabels.length > 0 ? (
                <div className="flex flex-wrap gap-2" role="list" aria-label={`Garments for ${activeWearerLabel}`}>
                  {activeWearerGarmentLabels.map((label, index) => (
                    <span
                      key={`${label}:${index}`}
                      role="listitem"
                      className="inline-flex min-h-9 items-center rounded-lg border border-heritage-green/20 bg-heritage-cream/50 px-3 text-xs font-semibold text-heritage-green"
                    >
                      {label}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm leading-relaxed font-medium text-heritage-ink/80">
                    No garments assigned to {activeWearerLabel} yet.
                  </p>
                  {hasUnassignedGarments && (
                    <button
                      type="button"
                      data-measurement-empty-wearer-assign-trigger="true"
                      onClick={() => openAssignModal()}
                      className="inline-flex min-h-9 items-center justify-center rounded-xl border border-heritage-gold/45 bg-heritage-gold/10 px-3 text-xs font-bold uppercase tracking-wider text-heritage-green transition hover:border-heritage-green hover:bg-heritage-green hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold"
                    >
                      Assign in order to continue
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      ) : null}

      <section
        ref={measurementOptionsRef}
        tabIndex={-1}
        className={withMeasurementGuideBeam(
          `scroll-mt-24 rounded-2xl border border-heritage-gold/20 bg-white p-4 shadow-sm outline-none transition sm:p-5${
            guideCueTarget === "options" && guideCuePhase === "flash" ? ` ${MEASUREMENT_GUIDE_FLASH_CLASS}` : ""
          }`,
          guideCueTarget === "options" && guideCuePhase === "beam",
        )}
        data-measurement-option-section="risk"
        data-measurement-guide-flash={
          guideCueTarget === "options" && guideCuePhase === "flash" ? "true" : undefined
        }
      >
        {audienceNoticeMessage && audienceNotice && (
          <p
            role="note"
            data-measurement-audience-warning={audienceNotice.kind}
            data-measurement-audience-warning-garments={audienceNotice.garmentKeys.join(" ")}
            className="mb-3 flex min-w-0 items-start gap-2 rounded-xl border border-heritage-gold/40 bg-heritage-gold/10 px-3 py-2 text-sm font-medium leading-relaxed text-heritage-ink"
          >
            <ShieldAlert aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-heritage-bronze" />
            <span className="min-w-0 break-words">{audienceNoticeMessage}</span>
          </p>
        )}
        <header data-measurement-risk-heading="true">
          <h3
            data-measurement-option-heading="body"
            className="font-serif text-lg font-bold text-heritage-green"
          >
            Option 1: Close-to-Body Measurements
          </h3>
          <p
            data-measurement-option-subtitle="risk"
            className="mt-1 text-sm font-medium leading-relaxed text-heritage-ink/80"
          >
            Measurement by Risk Level
          </p>
        </header>
        {!sampleSelected && (
          <section
            aria-label="Measurement guide and PDF download"
            data-measurement-guide-banner="true"
            className="mt-2 sm:mt-3 rounded-2xl border border-heritage-gold/40 bg-heritage-cream/70 p-4 shadow-sm sm:p-5"
          >
            <div className="flex min-w-0 flex-col gap-3.5">
              <div className="flex min-w-0 items-start gap-3">
                <div className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-heritage-gold/30 bg-white text-heritage-green">
                  <BookOpen size={19} aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.16em] text-heritage-bronze">
                    <BookOpen size={15} aria-hidden="true" className="shrink-0 text-heritage-green sm:hidden" />
                    <span>Measurement guide</span>
                  </p>
                  <h3 className="mt-0.5 font-serif text-base font-extrabold text-heritage-green sm:text-lg">
                    Need help taking accurate measurements?
                  </h3>
                  <p className="mt-1 text-xs font-bold leading-relaxed text-heritage-ink sm:text-sm">
                    Open our close-to-body checklists and photo diagrams in this
                    window without losing any values you have typed, or download the
                    full PDF guide.
                  </p>
                </div>
              </div>
              <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2 sm:pl-[52px]">
                <button
                  type="button"
                  data-measurement-guide-open="true"
                  onClick={() => openGuideModal("close_to_body")}
                  className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-heritage-green px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white shadow-sm transition hover:bg-heritage-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
                >
                  <BookOpen size={15} aria-hidden="true" />
                  <span>View Measurement Guide</span>
                </button>
                <a
                  href={MEASUREMENT_GUIDE_PDF_HREF}
                  download={MEASUREMENT_GUIDE_PDF_DOWNLOAD_FILENAME}
                  data-measurement-guide-download="true"
                  className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-heritage-green/30 bg-white px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-heritage-green shadow-sm transition hover:border-heritage-gold hover:bg-heritage-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
                >
                  <Download size={15} aria-hidden="true" />
                  <span>Download PDF Guide</span>
                </a>
              </div>
            </div>
          </section>
        )}
        <fieldset
          data-measurement-risk-selector="true"
          data-hand-guide-target={!selectedRoute && !hydrationInvalid ? "measurement-option-group" : undefined}
          className="mt-3"
        >
          <legend className="sr-only">Option 1: Close-to-Body Measurements</legend>
          <div className="grid grid-cols-1 gap-2">
            {ROUTES.map((route) => {
              const selected = selectedRoute === route.id;
              const unavailable = route.id === "critical_risk" && !criticalRiskSupported;
              const status = getStatusLabel(
                route.id,
                selectedRoute,
                // Keep option chips aligned with the order-wide Continue gate.
                canContinueToTryOn && resolvedState.calculationStatus === "complete"
                  ? "complete"
                  : resolvedState.calculationStatus === "complete"
                    ? "incomplete"
                    : resolvedState.calculationStatus,
              );
              return (
                <label
                  key={route.id}
                  data-measurement-risk-option={route.id}
                  data-measurement-risk-selected={selected ? "true" : "false"}
                  data-measurement-risk-disabled={unavailable ? "true" : "false"}
                  data-measurement-guide-beam={
                    beamMethodChoices && !unavailable ? "true" : undefined
                  }
                  className={withMeasurementGuideBeam(
                    `flex min-w-0 gap-3 rounded-xl border p-3 transition focus-within:ring-2 focus-within:ring-heritage-gold focus-within:ring-offset-2 ${
                      unavailable ? "cursor-not-allowed" : "cursor-pointer"
                    } ${
                      selected
                        ? "border-heritage-gold bg-heritage-gold/10 shadow-sm ring-1 ring-heritage-gold/40"
                        : "border-heritage-green/15 hover:border-heritage-gold/45"
                    }`,
                    beamMethodChoices && !unavailable,
                  )}
                >
                  <input
                    type="radio"
                    name="future-measurement-route"
                    value={route.id}
                    checked={selected}
                    disabled={hydrationInvalid || (unavailable && !selected)}
                    onChange={() => {
                      if (hydrationInvalid || unavailable) return;
                      onRouteChange(route.id);
                      requestGuideCue("form");
                      if (
                        hasUnassignedGarments &&
                        (selectedGarmentUnassigned || measurableGarmentKeys.size === 0)
                      ) {
                        openAssignModal();
                      }
                    }}
                    className="mt-1 size-4 shrink-0 accent-heritage-green disabled:cursor-not-allowed"
                  />
                  <span className="min-w-0">
                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="break-words text-sm font-semibold text-heritage-green">
                        {route.title}
                      </span>
                      {status && (
                        <span className="rounded-full border border-heritage-gold/30 bg-white px-2 py-0.5 text-[10px] font-bold tracking-wide text-heritage-ink/85">
                          {status}
                        </span>
                      )}
                    </span>
                    <span className={`mt-1 block break-words font-medium leading-relaxed ${unavailable ? "text-sm text-heritage-ink" : "text-xs text-heritage-ink/80"}`}>
                      {unavailable && criticalRiskBlockingLabels.length > 0 ? (
                        <>
                          Critical Risk (Height Only) is unavailable because{" "}
                          <strong className="font-semibold text-heritage-green">
                            {criticalRiskBlockingLabels.length === 1
                              ? criticalRiskBlockingLabels[0]
                              : criticalRiskBlockingLabels.length === 2
                                ? `${criticalRiskBlockingLabels[0]} and ${criticalRiskBlockingLabels[1]}`
                                : `${criticalRiskBlockingLabels.slice(0, -1).join(", ")}, and ${criticalRiskBlockingLabels[criticalRiskBlockingLabels.length - 1]}`}
                          </strong>{" "}
                          still {criticalRiskBlockingLabels.length === 1 ? "needs" : "need"} measurements that cannot be calculated from height.
                        </>
                      ) : unavailable ? (
                        criticalRiskBlockMessage
                      ) : (
                        route.description
                      )}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2" data-measurement-option-grid="true">
      <section
        className="flex flex-col justify-between gap-4 rounded-2xl border border-heritage-gold/20 bg-white p-4 shadow-sm sm:p-5"
        data-measurement-option-section="sample_cloth"
      >
        <fieldset
          data-measurement-sample-selector="true"
          className="flex flex-1 flex-col justify-between gap-4"
        >
          <div>
            <legend className="block w-full font-serif text-lg font-bold leading-snug text-heritage-green">
              Option 2: Sample Cloth Measurements
            </legend>
            <p className="mt-2 font-sans text-sm leading-relaxed font-medium text-heritage-ink/80">
              {MEASUREMENT_SAMPLE_CLOTH_DESCRIPTION}
            </p>
          </div>
          <div>
            <label
              data-measurement-sample-option={MEASUREMENT_SAMPLE_CLOTH_METHOD}
              data-measurement-sample-selected={sampleSelected ? "true" : "false"}
              data-measurement-guide-beam={beamMethodChoices ? "true" : undefined}
              className={withMeasurementGuideBeam(
                `flex min-w-0 cursor-pointer gap-3 rounded-xl border p-3 transition focus-within:ring-2 focus-within:ring-heritage-gold focus-within:ring-offset-2 ${
                  sampleSelected
                    ? "border-heritage-gold bg-heritage-gold/10 shadow-sm ring-1 ring-heritage-gold/40"
                    : "border-heritage-green/15 hover:border-heritage-gold/45"
                }`,
                beamMethodChoices,
              )}
            >
              <input
                type="radio"
                name="future-measurement-route"
                value={MEASUREMENT_SAMPLE_CLOTH_METHOD}
                checked={sampleSelected}
                disabled={hydrationInvalid}
                onChange={() => {
                  if (hydrationInvalid) return;
                  onRouteChange(MEASUREMENT_SAMPLE_CLOTH_METHOD);
                  requestGuideCue("form");
                  if (
                    hasUnassignedGarments &&
                    (selectedGarmentUnassigned || measurableGarmentKeys.size === 0)
                  ) {
                    openAssignModal();
                  }
                }}
                className="mt-1 size-4 shrink-0 accent-heritage-green"
              />
              <span className="min-w-0">
                <span className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="break-words text-sm font-semibold text-heritage-green">
                    {MEASUREMENT_SAMPLE_CLOTH_LABEL}
                  </span>
                  {sampleStatus && (
                    <span className="rounded-full border border-heritage-gold/30 bg-white px-2 py-0.5 text-[10px] font-bold tracking-wide text-heritage-ink/85">
                      {sampleStatus}
                    </span>
                  )}
                </span>
              </span>
            </label>
          </div>
        </fieldset>
        <section
          aria-label="Sample cloth measurement guide and PDF download"
          data-measurement-sample-guide-banner="true"
          className="rounded-2xl border border-heritage-gold/40 bg-heritage-cream/70 p-3.5 shadow-sm"
        >
          <div className="flex min-w-0 flex-col gap-3">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.16em] text-heritage-bronze">
                <BookOpen size={14} aria-hidden="true" className="shrink-0 text-heritage-green" />
                <span>Sample Cloth Guide · 25 Pages</span>
              </p>
              <h4 className="mt-0.5 font-serif text-base font-extrabold text-heritage-green">
                Need help measuring a flat-laid sample garment?
              </h4>
              <p className="mt-1 text-xs font-bold leading-relaxed text-heritage-ink">
                Flat-lay photo diagrams and 2× width rules, or download the PDF.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                data-measurement-sample-guide-open="true"
                onClick={() => openGuideModal("sample_cloth")}
                className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-heritage-green px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-white shadow-sm transition hover:bg-heritage-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
              >
                <BookOpen size={14} aria-hidden="true" />
                <span>View Guide</span>
              </button>
              <a
                href={MEASUREMENT_SAMPLE_CLOTH_GUIDE_PDF_HREF}
                download={MEASUREMENT_SAMPLE_CLOTH_GUIDE_PDF_DOWNLOAD_FILENAME}
                data-measurement-sample-guide-download="true"
                className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-heritage-green/30 bg-white px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-heritage-green shadow-sm transition hover:border-heritage-gold hover:bg-heritage-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
              >
                <Download size={14} aria-hidden="true" />
                <span>Download PDF</span>
              </a>
            </div>
          </div>
        </section>
      </section>

      <section
        className="flex flex-col justify-between gap-4 rounded-2xl border border-heritage-gold/20 bg-white p-4 shadow-sm sm:p-5"
        data-measurement-option-section="alternate_contact"
        aria-label="Option 3: Onsite Physical Measurements"
      >
        <fieldset
          data-measurement-onsite-selector="true"
          className="flex flex-1 flex-col justify-between gap-4"
        >
          <div>
            <legend
              data-measurement-option-heading="onsite"
              className="block w-full font-serif text-lg font-bold leading-snug text-heritage-green"
            >
              Option 3: Onsite Physical Measurements
            </legend>
            <p
              data-measurement-onsite-instruction="true"
              className="mt-2 font-sans text-sm leading-relaxed font-medium text-heritage-ink/80"
            >
              {MEASUREMENT_ONSITE_BOOKING_INSTRUCTION}
            </p>
            <p
              data-measurement-onsite-booking-window="true"
              className="mt-1 font-sans text-sm leading-relaxed font-medium text-heritage-ink/80"
            >
              {MEASUREMENT_ONSITE_BOOKING_REASON}
            </p>
          </div>
          <div>
            <label
              data-measurement-onsite-option={MEASUREMENT_ONSITE_PHYSICAL_METHOD}
              data-measurement-onsite-selected={onsiteSelected ? "true" : "false"}
              data-measurement-guide-beam={beamMethodChoices ? "true" : undefined}
              className={withMeasurementGuideBeam(
                `flex min-w-0 cursor-pointer gap-3 rounded-xl border p-3 transition focus-within:ring-2 focus-within:ring-heritage-gold focus-within:ring-offset-2 ${
                  onsiteSelected
                    ? "border-heritage-gold bg-heritage-gold/10 shadow-sm ring-1 ring-heritage-gold/40"
                    : "border-heritage-green/15 hover:border-heritage-gold/45"
                }`,
                beamMethodChoices,
              )}
            >
              <input
                type="radio"
                name="future-measurement-route"
                value={MEASUREMENT_ONSITE_PHYSICAL_METHOD}
                checked={onsiteSelected}
                disabled={hydrationInvalid}
                onChange={() => {
                  if (hydrationInvalid) return;
                  onRouteChange(MEASUREMENT_ONSITE_PHYSICAL_METHOD);
                  if (hasUnassignedGarments && physicalGarments.length === 0) {
                    openAssignModal();
                  }
                }}
                className="mt-1 size-4 shrink-0 accent-heritage-green"
              />
              <span className="min-w-0">
                <span className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="break-words text-sm font-semibold text-heritage-green">
                    {MEASUREMENT_ONSITE_PHYSICAL_LABEL}
                  </span>
                  {onsiteStatus && (
                    <span className="rounded-full border border-heritage-gold/30 bg-white px-2 py-0.5 text-[10px] font-bold tracking-wide text-heritage-ink/85">
                      {onsiteStatus}
                    </span>
                  )}
                </span>
              </span>
            </label>
          </div>
        </fieldset>
        <div>
          <a
            href={FUTURE_PICKUP_ATELIER_WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-measurement-onsite-whatsapp="true"
            className="inline-flex min-h-11 w-full max-w-full items-center justify-center break-words rounded-xl bg-heritage-green px-4 py-2.5 text-center text-sm font-bold leading-snug text-white transition hover:bg-heritage-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
          >
            {MEASUREMENT_ONSITE_WHATSAPP_BUTTON_LABEL}
          </a>
        </div>
        {onsiteSelected && (
          <div
            data-measurement-onsite-info="true"
            className="mt-3 min-w-0 rounded-xl border border-heritage-green/15 bg-heritage-cream/30 p-3 font-sans"
          >
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                data-measurement-onsite-ack="true"
                checked={Boolean(resolvedState.onsiteBookingAcknowledged)}
                disabled={hydrationInvalid}
                onChange={(event) => {
                  if (hydrationInvalid) return;
                  onChange(
                    setFutureMeasurementOnsiteAcknowledged(
                      resolvedState,
                      event.target.checked,
                    ),
                  );
                }}
                className="mt-1 size-4 shrink-0 accent-heritage-green"
              />
              <span className="break-words text-sm leading-relaxed font-medium text-heritage-ink/85">
                {MEASUREMENT_ONSITE_ACKNOWLEDGEMENT_LABEL}
              </span>
            </label>
            <div className="mt-3" data-measurement-onsite-ack-status={resolvedState.onsiteBookingAcknowledged ? "complete" : "incomplete"}>
              {resolvedState.onsiteBookingAcknowledged ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-heritage-green/30 bg-heritage-green/10 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-heritage-green">
                  <Check size={11} aria-hidden="true" />
                  Confirmed
                </span>
              ) : (
                <p className="text-xs font-semibold text-heritage-bronze">
                  {MEASUREMENT_ONSITE_ACKNOWLEDGEMENT_REQUIRED_MESSAGE}
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      <section
        className="flex flex-col gap-3 rounded-2xl border border-heritage-gold/20 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5 md:col-span-2"
        data-measurement-option-section="ai_measurements"
        aria-label="Option 4: AI Photo Measurements"
      >
        <h3
          data-measurement-option-heading="ai_measurements"
          className="font-serif text-lg font-bold leading-snug text-heritage-green"
        >
          Option 4: AI Photo Measurements
        </h3>
        <div
          data-measurement-ai-coming-soon="true"
          aria-disabled="true"
          className="min-w-0 cursor-not-allowed select-none rounded-xl border border-dashed border-heritage-green/15 bg-heritage-green/5 px-4 py-2.5 font-sans opacity-70 sm:shrink-0"
        >
          <p className="break-words text-sm font-semibold leading-relaxed text-heritage-green/80">
            Coming soon
          </p>
        </div>
      </section>
      </div>

      {hydrationInvalid && (
        <DesignStudioStepGuide
          role="alert"
          title="Measurement review needed"
          titleAs="h3"
          titleClassName="font-serif"
          data-measurement-hydration-error="true"
        >
          <p className="mt-2 text-sm font-medium text-heritage-ink/80">
            {FUTURE_MEASUREMENT_INVALID_HYDRATION_MESSAGE}
          </p>
        </DesignStudioStepGuide>
      )}

      {selectedMethod && !hydrationInvalid && (
        <>
      <section
        key={activeWearerId || "measurement-wearer"}
        aria-live="polite"
        data-measurement-form={selectedMethod}
        ref={measurementGuideRef}
        tabIndex={-1}
        data-measurement-guide-flash={
          guideCueTarget === "form" && guideCuePhase === "flash" ? "true" : undefined
        }
        data-measurement-guide-beam={
          guideCueTarget === "form" && guideCuePhase === "beam" ? "true" : undefined
        }
        onClick={() => {
          if (
            hasUnassignedGarments &&
            (selectedGarmentUnassigned || measurableGarmentKeys.size === 0)
          ) {
            openAssignModal();
          }
        }}
        className={withMeasurementGuideBeam(
          `scroll-mt-24 rounded-2xl border border-heritage-gold/25 bg-heritage-cream/35 p-4 outline-none transition sm:p-5${
            guideCueTarget === "form" && guideCuePhase === "flash" ? ` ${MEASUREMENT_GUIDE_FLASH_CLASS}` : ""
          }`,
          guideCueTarget === "form" && guideCuePhase === "beam",
        )}
      >
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-heritage-bronze">
              {sampleSelected
                ? MEASUREMENT_SAMPLE_CLOTH_FORM_TITLE
                : onsiteSelected
                  ? MEASUREMENT_ONSITE_PHYSICAL_LABEL
                  : "Current route status"}
            </p>
            <h3 className="mt-1 font-serif text-lg font-bold text-heritage-green">
              {routeStatusLabel}
            </h3>
            <p className="mt-1 break-words text-sm leading-relaxed font-medium text-heritage-ink/80">
              {routeSaveMessage}
            </p>
          </div>
          <div className="shrink-0 rounded-xl border border-heritage-green/15 bg-white px-3 py-2 text-xs font-semibold text-heritage-green">
            {onsiteSelected
              ? resolvedState.onsiteBookingAcknowledged
                ? "Confirmed"
                : "Confirmation required"
              : `${completedManualInputCount} / ${requiredUnitCount} saved`}
          </div>
        </div>
        {hasUnassignedGarments && (
          <div className="mt-4">
            <button
              type="button"
              data-measurement-status-assign-trigger="true"
              onClick={(event) => {
                event.stopPropagation?.();
                openAssignModal();
              }}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-heritage-green bg-heritage-green px-4 text-xs font-bold uppercase tracking-wider text-white shadow-sm transition hover:bg-heritage-green/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
            >
              Assign in order to continue
            </button>
          </div>
        )}
        {showGoToNextWearer && nextIncompleteWearer && onGoToWearer && (
          <div className="mt-4">
            <button
              type="button"
              data-measurement-go-to-wearer={nextIncompleteWearer.wearerId}
              onClick={() => {
                const targetId = nextIncompleteWearer.wearerId;
                setWearerJumpRequest((prev) => ({
                  wearerId: targetId,
                  seq: (prev?.seq ?? 0) + 1,
                }));
                onGoToWearer(targetId);
              }}
              data-measurement-guide-beam={beamNextWearer ? "true" : undefined}
              className={withMeasurementGuideBeam(
                "inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-heritage-green/75 bg-white px-4 text-xs font-bold uppercase tracking-wider text-heritage-green shadow-sm transition hover:border-heritage-green hover:bg-heritage-green hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2",
                beamNextWearer,
              )}
            >
              Go to {nextIncompleteWearer.label}
            </button>
          </div>
        )}
      </section>

      {!onsiteSelected && (
      <section
        className="rounded-2xl border border-heritage-gold/20 bg-white p-4 shadow-sm sm:p-5"
        data-measurement-unit-garment-row="true"
        data-measurement-unit-garment-layout={measurementGarments.length > 1 ? "stacked" : "unit-only"}
      >
        <div className="flex min-w-0 flex-col gap-5">
      {measurementGarments.length > 1 && (
        <div className="min-w-0" data-measurement-garment-picker="true">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-heritage-ink/85">
            Choose a garment
          </h3>
          <p
            className="mt-1 text-xs leading-snug font-medium text-heritage-ink/80"
            title={sampleSelected ? "Shared sample measurements stay saved when you switch." : "Shared body measurements stay saved when you switch."}
          >
            {activeWearerLabel
              ? `One of ${activeWearerLabel}'s garments at a time.`
              : "One garment at a time."}{" "}
            Shared measurements stay saved.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Choose a garment to measure">
            {measurementGarments.map((garment) => {
              const label = formatGarmentLabel(
                occurrenceLabels,
                garment.garmentType,
                garment.garmentKey,
              );
              const chip = chipByGarmentKey.get(garment.garmentKey);
              const kind = chip?.kind || "profile";
              const pending = kind === "assignment" || kind === "profile";
              const selected = garment.garmentKey === selectedGarmentKey;
              const badgeLabel =
                kind === "assignment"
                  ? "Assign person"
                  : kind === "profile"
                    ? "Setup pending"
                    : kind === "remaining"
                      ? `${chip?.remainingCount ?? 0} left`
                      : kind === "shared"
                        ? "Shared left"
                        : "Done";
              return (
                <button
                  key={garment.garmentKey}
                  type="button"
                  aria-pressed={selected}
                  data-measurement-garment={garment.garmentKey}
                  data-measurement-garment-pending={pending ? "true" : "false"}
                  data-measurement-garment-pending-reason={
                    kind === "assignment"
                      ? "assignment"
                      : kind === "profile"
                        ? "profile"
                        : "none"
                  }
                  data-measurement-garment-chip={kind}
                  data-measurement-garment-remaining={
                    kind === "remaining" ? String(chip?.remainingCount ?? 0) : "0"
                  }
                  data-measurement-guide-beam={
                    beamNextRemainingGarment && garment.garmentKey === nextRemainingGarmentKey
                      ? "true"
                      : undefined
                  }
                  onClick={() => selectGarmentKey(garment.garmentKey)}
                  className={withMeasurementGuideBeam(
                    `inline-flex min-h-10 min-w-0 items-center gap-2 rounded-full border py-1.5 pl-4 pr-1.5 text-left text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2 ${
                      selected
                        ? "border-heritage-green bg-heritage-green text-white shadow-sm"
                        : "border-heritage-green/20 bg-white text-heritage-green hover:border-heritage-green/45 hover:bg-heritage-cream/30"
                    }`,
                    beamNextRemainingGarment && garment.garmentKey === nextRemainingGarmentKey,
                  )}
                >
                  <span className="break-words">{label}</span>
                  <span
                    className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none ${
                      selected
                        ? "bg-white/20 text-white"
                        : kind === "done"
                          ? "bg-heritage-green/10 text-heritage-green"
                          : "bg-heritage-gold/15 text-heritage-ink/75"
                    }`}
                  >
                    {badgeLabel}
                  </span>
                </button>
              );
            })}
          </div>
          {showGoToNextGarment && nextIncompleteGarmentLabel && nextIncompleteGarmentKey && (
            <div className="mt-4">
              <button
                type="button"
                data-measurement-go-to-next={nextIncompleteGarmentKey}
                onClick={() => selectGarmentKey(nextIncompleteGarmentKey)}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-heritage-green/75 bg-white px-4 text-xs font-bold uppercase tracking-wider text-heritage-green shadow-sm transition hover:border-heritage-green hover:bg-heritage-green hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
              >
                Go to {nextIncompleteGarmentLabel}
              </button>
            </div>
          )}
        </div>
      )}
        <div className={measurementGarments.length > 1 ? "border-t border-heritage-gold/25 pt-5" : undefined}>
        <fieldset
          data-measurement-unit={state.unit}
          className="min-w-0 w-full rounded-xl border border-heritage-gold/30 bg-heritage-cream/45 p-4"
        >
          <legend className="text-sm font-extrabold uppercase tracking-wide text-heritage-green">
            Measurement unit
          </legend>
          <p
            data-measurement-entry-unit={state.unit}
            className="mt-1 text-sm leading-snug font-medium text-heritage-ink/85"
            title="Each field shows that unit. Switching units converts what you already saved."
          >
            Numbers you type are {state.unit === "inch" ? "inches" : "centimetres"}.<span className="sr-only"> Each field shows that unit.</span> Tap below to switch — saved values convert automatically.
          </p>
          <div
            data-measurement-unit-toggle="true"
            className="mt-3 inline-flex w-full max-w-md rounded-full border-2 border-heritage-green/35 bg-white p-1 shadow-sm sm:w-auto"
          >
            {(["cm", "inch"] as const).map((unit) => (
              <button
                key={unit}
                type="button"
                aria-pressed={state.unit === unit}
                onClick={() => onChange(setFutureMeasurementUnit(resolvedState, unit))}
                className={`min-h-12 flex-1 rounded-full px-6 text-sm font-bold tracking-wide transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-1 sm:min-w-[164px] sm:flex-initial ${
                  state.unit === unit
                    ? "bg-heritage-green text-white shadow-sm"
                    : "text-heritage-green hover:bg-heritage-cream/70"
                }`}
              >
                {unit === "inch" ? "Inches" : "Centimetres"}
              </button>
            ))}
          </div>
        </fieldset>
        </div>
        </div>
      </section>
      )}

      {selectedGarmentUnassigned && (
        <section
          data-measurement-unassigned-banner="true"
          onClick={() => openAssignModal(selectedGarmentKey)}
          className="cursor-pointer rounded-2xl border border-heritage-gold/35 bg-heritage-gold/8 p-4 transition hover:border-heritage-gold/60 sm:p-5"
        >
          <div className="flex min-w-0 items-start gap-3">
            <ShieldAlert aria-hidden="true" size={19} className="mt-0.5 shrink-0 text-heritage-gold" />
            <div className="min-w-0 flex-1">
              <h3 className="font-serif text-lg font-bold text-heritage-green">
                Assign this garment to a person
              </h3>
              <p className="mt-1 text-sm leading-relaxed font-medium text-heritage-ink/80">
                Assign {selectedGarmentLabel} above before its measurements can unlock Summary.
                You can keep measuring other assigned garments.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <p className="inline-flex rounded-full border border-heritage-gold/25 bg-white px-2.5 py-1 text-xs font-semibold text-heritage-green">
                  {selectedGarmentLabel}
                </p>
                <button
                  type="button"
                  data-measurement-assign-unassigned-trigger="true"
                  onClick={(event) => {
                    event.stopPropagation?.();
                    openAssignModal(selectedGarmentKey);
                  }}
                  className="inline-flex min-h-9 items-center justify-center rounded-xl border border-heritage-green bg-heritage-green px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-white shadow-sm transition hover:bg-heritage-green/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
                >
                  Assign in order to continue
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {selectedGarmentProfilePending && (
        <section
          ref={profilePendingBannerRef}
          tabIndex={-1}
          className="scroll-mt-28 rounded-2xl border border-heritage-gold/35 bg-heritage-gold/8 p-4 outline-none sm:scroll-mt-24 sm:p-5"
        >
          <div className="flex min-w-0 items-start gap-3">
            <ShieldAlert aria-hidden="true" size={19} className="mt-0.5 shrink-0 text-heritage-gold" />
            <div className="min-w-0">
              <h3 className="font-serif text-lg font-bold text-heritage-green">
                Measurement setup pending
              </h3>
              <p className="mt-1 text-sm leading-relaxed font-medium text-heritage-ink/80">
                The measurement setup for this garment is awaiting confirmation for the selected
                profile. You can continue reviewing measurements for your other garments.
              </p>
              <p className="mt-2 inline-flex rounded-full border border-heritage-gold/25 bg-white px-2.5 py-1 text-xs font-semibold text-heritage-green">
                {selectedGarmentLabel}
              </p>
            </div>
          </div>
        </section>
      )}

      {blockerMessages.length > 0 && (
        <DesignStudioStepGuide
          title="Measurement review needed"
          titleAs="h3"
          titleClassName="font-serif"
        >
          <ul className="mt-2 space-y-1 text-sm font-medium text-heritage-ink/80">
            {blockerMessages.map((message) => <li key={message}>{message}</li>)}
          </ul>
        </DesignStudioStepGuide>
      )}

      {activeWearerLabel && (
        <>
        <div
          ref={activeWearerJumpAnchorRef}
          tabIndex={-1}
          data-measurement-active-wearer-jump-anchor="true"
          className="!m-0 h-0 scroll-mt-28 overflow-hidden outline-none sm:scroll-mt-24"
        />
        <div
          data-measurement-active-wearer-banner="true"
          data-measurement-active-wearer-banner-id={activeWearerId || undefined}
          className="sticky top-2 z-20 rounded-2xl border border-heritage-green/30 bg-heritage-cream/95 px-4 py-3 shadow-md backdrop-blur-sm"
        >
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-heritage-green px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-white">
                  Measuring for {activeWearerLabel}
                </span>
                <span
                  data-measurement-active-wearer-banner-progress="true"
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                    activeWearerComplete
                      ? "border-heritage-green/30 bg-heritage-green/10 text-heritage-green"
                      : "border-heritage-gold/40 bg-white text-heritage-bronze"
                  }`}
                >
                  {activeWearerComplete && <Check size={11} aria-hidden="true" />}
                  {onsiteSelected
                    ? resolvedState.onsiteBookingAcknowledged
                      ? "Onsite confirmed"
                      : "Confirmation needed"
                    : `${completedManualInputCount}/${requiredUnitCount} saved`}
                </span>
              </div>
              <p className="mt-1 truncate text-xs font-medium text-heritage-ink/80">
                {activeWearerGarmentLabels.length > 0
                  ? `Garments: ${activeWearerGarmentLabels.join(", ")}`
                  : `No garments assigned to ${activeWearerLabel} yet.`}
              </p>
            </div>
            {selectedRoute &&
              activeCopySources.length > 0 &&
              onCopySharedBodyMeasurements &&
              selectedCopySource && (
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {activeCopySources.length > 1 && (
                    <select
                      aria-label={`Choose person to copy ${sampleSelected ? "sample" : "body"} measurements from`}
                      data-measurement-copy-source-select="true"
                      value={selectedCopySource.wearerId}
                      onChange={(event) => {
                        setSelectedCopySourceId(event.target.value);
                        setPendingCopyConfirmation(null);
                      }}
                      className="min-h-9 rounded-xl border border-heritage-green/25 bg-white px-2.5 text-xs font-semibold text-heritage-green outline-none focus:border-heritage-gold focus:ring-2 focus:ring-heritage-gold/30"
                    >
                      {activeCopySources.map((source) => (
                        <option key={source.wearerId} value={source.wearerId}>
                          {source.label} ({source.sharedCount})
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    data-measurement-copy-trigger={selectedCopySource.wearerId}
                    onClick={() =>
                      setPendingCopyConfirmation({
                        wearerScopeKey: activeWearerScopeKey,
                        sourceWearerId: selectedCopySource.wearerId,
                        sourceLabel: selectedCopySource.label,
                        sharedCount: selectedCopySource.sharedCount,
                      })
                    }
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-heritage-green/30 bg-white px-3 py-1.5 text-xs font-bold text-heritage-green shadow-sm transition hover:border-heritage-green hover:bg-heritage-green hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold"
                  >
                    <Copy size={13} aria-hidden="true" />
                    <span>Copy {sampleSelected ? "sample" : "body"} measurements from {selectedCopySource.label}</span>
                  </button>
                </div>
              )}
          </div>
          {activePendingCopyConfirmation && (
            <div
              role="alertdialog"
              aria-label={`Confirm copying ${sampleSelected ? "sample" : "body"} measurements from ${activePendingCopyConfirmation.sourceLabel}`}
              data-measurement-copy-confirmation="true"
              className="mt-3 flex flex-col gap-2 rounded-xl border border-heritage-gold/45 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="text-xs font-medium leading-relaxed text-heritage-ink/85">
                Copy {activePendingCopyConfirmation.sharedCount} shared {sampleSelected ? "sample" : "body"}{" "}
                {activePendingCopyConfirmation.sharedCount === 1
                  ? "measurement"
                  : "measurements"}{" "}
                from{" "}
                <strong className="font-bold text-heritage-green">
                  {activePendingCopyConfirmation.sourceLabel}
                </strong>{" "}
                to{" "}
                <strong className="font-bold text-heritage-green">
                  {activeWearerLabel}
                </strong>
                ? Only shared {sampleSelected ? "sample" : "body"} fields are copied; garment-specific measurements stay
                separate.
              </p>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-measurement-copy-confirm="true"
                  onClick={handleConfirmCopySharedBodyMeasurements}
                  className="inline-flex min-h-9 items-center justify-center rounded-xl bg-heritage-green px-3.5 text-xs font-bold text-white transition hover:bg-heritage-green/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold"
                >
                  Confirm copy
                </button>
                <button
                  type="button"
                  data-measurement-copy-cancel="true"
                  onClick={() => setPendingCopyConfirmation(null)}
                  className="inline-flex min-h-9 items-center justify-center rounded-xl border border-heritage-green/25 bg-white px-3 text-xs font-semibold text-heritage-green transition hover:bg-heritage-cream/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
          {activeUndoCopy && !activePendingCopyConfirmation && (
            <div
              role="status"
              data-measurement-copy-undo-banner="true"
              className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-heritage-green/25 bg-white px-3 py-2"
            >
              <p className="text-xs font-semibold text-heritage-green">
                Copied {activeUndoCopy.copiedCount} shared {sampleSelected ? "sample" : "body"}{" "}
                {activeUndoCopy.copiedCount === 1 ? "measurement" : "measurements"} from{" "}
                {activeUndoCopy.sourceLabel} to {activeWearerLabel}.
              </p>
              <button
                type="button"
                data-measurement-copy-undo="true"
                onClick={handleUndoCopySharedBodyMeasurements}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-heritage-green/35 bg-heritage-cream/40 px-3 text-xs font-bold text-heritage-green transition hover:border-heritage-green hover:bg-heritage-green hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold"
              >
                <RotateCcw size={12} aria-hidden="true" />
                <span>Undo</span>
              </button>
            </div>
          )}
        </div>
        </>
      )}

      {!onsiteSelected && !selectedGarmentPending && visibleRequiredRequirements.length > 0 && (
      <MeasurementSection
        title="Required Measurements"
        description={
          sampleSelected
            ? MEASUREMENT_SAMPLE_CLOTH_REQUIRED_DESCRIPTION
            : selectedRoute === "low_risk"
            ? "Enter each of these measurements. They are not calculated from height."
            : "Enter every required measurement for this garment. Values that can be calculated fill in as soon as you enter your Total Height."
        }
        requirements={visibleRequiredRequirements}
        state={resolvedState}
        onChange={handleFieldChange}
        onFieldFocus={handleFieldFocus}
        onFieldBlur={handleFieldBlur}
        section="required"
        registerGroupHeading={registerGroupHeading}
        sampleMode={sampleSelected}
        occurrenceLabels={occurrenceLabels}
      />
      )}

      {showRemainingGarmentsJump && (
        <section
          aria-label="Remaining garments to measure"
          data-measurement-remaining-garments-jump="true"
          className="rounded-2xl border border-heritage-gold/45 bg-heritage-cream/70 px-4 py-3.5 shadow-sm sm:px-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-heritage-bronze">
                Still left to measure
              </h3>
              <span
                data-measurement-remaining-garments-total={String(remainingJumpGarments.length)}
                className="rounded-full border border-heritage-gold/40 bg-white px-2.5 py-0.5 text-[11px] font-bold text-heritage-green"
              >
                {`${remainingJumpGarments.length} ${remainingJumpGarments.length === 1 ? "garment" : "garments"} left`}
              </span>
            </div>
            <p className="text-xs font-medium text-heritage-ink/75">
              Tap to jump up to missing fields
            </p>
          </div>
          <div
            className="mt-2.5 flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Jump to remaining garments"
          >
            {remainingJumpGarments.map((garment) => {
              const label = formatGarmentLabel(
                occurrenceLabels,
                garment.garmentType,
                garment.garmentKey,
              );
              const chip = chipByGarmentKey.get(garment.garmentKey);
              const kind = chip?.kind || "profile";
              const pending = kind === "assignment" || kind === "profile";
              const isCurrent = garment.garmentKey === selectedGarmentKey;
              const rawBadge =
                kind === "assignment"
                  ? "Assign person"
                  : kind === "profile"
                    ? "Setup pending"
                    : kind === "remaining"
                      ? `${chip?.remainingCount ?? 0} left`
                      : "Shared left";
              const badgeLabel = isCurrent ? `Current · ${rawBadge}` : rawBadge;
              const isNextTarget =
                !isCurrent &&
                (garment.garmentKey === nextIncompleteGarmentKey ||
                  garment.garmentKey === nextRemainingGarmentKey);
              const beamThis =
                beamNextRemainingGarment &&
                !isCurrent &&
                garment.garmentKey === nextRemainingGarmentKey;
              return (
                <button
                  key={garment.garmentKey}
                  type="button"
                  data-measurement-remaining-garment={garment.garmentKey}
                  data-measurement-remaining-garment-kind={kind}
                  data-measurement-remaining-garment-current={isCurrent ? "true" : "false"}
                  data-measurement-remaining-garment-pending={pending ? "true" : "false"}
                  data-measurement-remaining-garment-count={
                    kind === "remaining" ? String(chip?.remainingCount ?? 0) : "0"
                  }
                  onClick={() => {
                    selectGarmentKey(garment.garmentKey);
                    if (kind !== "assignment") {
                      setRemainingGarmentJumpRequest((prev) => ({
                        garmentKey: garment.garmentKey,
                        seq: (prev?.seq ?? 0) + 1,
                      }));
                    }
                  }}
                  className={withMeasurementGuideBeam(
                    `inline-flex min-h-10 min-w-0 items-center gap-2 rounded-full border py-1.5 pl-3.5 pr-1.5 text-left text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2 sm:text-sm ${
                      isCurrent
                        ? "border-heritage-green/35 bg-white/85 text-heritage-green hover:border-heritage-green/60"
                        : isNextTarget
                          ? "border-heritage-green bg-heritage-green text-white shadow-sm"
                          : "border-heritage-green/30 bg-white text-heritage-green hover:border-heritage-green hover:bg-heritage-green hover:text-white"
                    }`,
                    beamThis,
                  )}
                >
                  <span aria-hidden="true" className="shrink-0">↑</span>
                  <span className="break-words">{label}</span>
                  <span
                    className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold leading-none ${
                      isCurrent
                        ? "bg-heritage-gold/25 text-heritage-bronze"
                        : isNextTarget
                          ? "bg-white/20 text-white"
                          : "bg-heritage-gold/20 text-heritage-ink/85"
                    }`}
                  >
                    {badgeLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {!onsiteSelected && !selectedGarmentPending && visibleCalculatedRequirements.length > 0 && !sampleSelected && (
        <MeasurementSection
          title={CALCULATED_FROM_HEIGHT_LABEL}
          description={CALCULATED_FROM_HEIGHT_DESCRIPTION}
          requirements={visibleCalculatedRequirements}
          state={resolvedState}
          onChange={handleFieldChange}
          onFieldFocus={handleFieldFocus}
          onFieldBlur={handleFieldBlur}
          section="calculated"
        registerGroupHeading={registerGroupHeading}
          sampleMode={false}
          occurrenceLabels={occurrenceLabels}
          heightPending={calculatedHeightPending}
        />
      )}

      {!onsiteSelected && !selectedGarmentPending && visibleOptionalRequirements.length > 0 && (
        <MeasurementSection
          title="Optional Measurements"
          description="Add any of these if you want. They are not required."
          requirements={visibleOptionalRequirements}
          state={resolvedState}
          onChange={handleFieldChange}
          onFieldFocus={handleFieldFocus}
          onFieldBlur={handleFieldBlur}
          section="optional"
        registerGroupHeading={registerGroupHeading}
          sampleMode={sampleSelected}
          occurrenceLabels={occurrenceLabels}
        />
      )}
        </>
      )}

      {assignModalOpen && hasUnassignedGarments && activeModalGarment && (
        <div
          className="fixed inset-0 z-[10000] flex items-end justify-center bg-heritage-ink/40 p-3 sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="step5-unassigned-garment-dialog-title"
          aria-describedby="step5-unassigned-garment-dialog-description"
          data-testid="step5-unassigned-garment-assignment-dialog"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-heritage-gold/40 bg-white p-5 shadow-xl sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-heritage-gold/15 text-heritage-green">
                  <Users size={20} aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-heritage-bronze">
                    Garment Assignment Required
                  </p>
                  <h3
                    id="step5-unassigned-garment-dialog-title"
                    className="mt-1 font-serif text-xl font-bold text-heritage-green sm:text-2xl"
                  >
                    Assign in order to continue
                  </h3>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close assignment dialog"
                data-measurement-assign-modal-close="true"
                onClick={() => {
                  setAssignModalOpen(false);
                  setAssignModalError(null);
                }}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-heritage-green/15 text-heritage-ink/65 transition hover:border-heritage-green/35 hover:text-heritage-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <p
              id="step5-unassigned-garment-dialog-description"
              className="mt-3 text-sm leading-relaxed text-heritage-ink/80"
            >
              Every garment must be assigned to a person before you can enter its
              measurements or continue to AI Try-on.
            </p>

            <div className="mt-4 rounded-2xl border border-heritage-gold/30 bg-heritage-cream/55 p-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-heritage-bronze">
                {assignmentPendingGarments.length === 1
                  ? "1 garment still needs assignment"
                  : `${assignmentPendingGarments.length} garments still need assignment`}
              </p>
              <div
                className="mt-2.5 flex flex-wrap gap-2"
                role="group"
                aria-label="Unassigned garments"
              >
                {assignmentPendingGarments.map((garment) => {
                  const isTarget =
                    garment.garmentKey === activeModalGarment.garmentKey;
                  const label = resolveDisplayGarmentLabel(
                    garment.garmentType,
                    garment.garmentKey,
                  );
                  return (
                    <button
                      key={garment.garmentKey}
                      type="button"
                      aria-pressed={isTarget}
                      data-measurement-assign-modal-garment={garment.garmentKey}
                      onClick={() => {
                        setAssignModalGarmentKey(garment.garmentKey);
                        setAssignModalError(null);
                      }}
                      className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                        isTarget
                          ? "border-heritage-green bg-heritage-green text-white shadow-sm"
                          : "border-heritage-gold/40 bg-white text-heritage-green hover:border-heritage-green/50"
                      }`}
                    >
                      <span>{label}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                          isTarget
                            ? "bg-white/20 text-white"
                            : "bg-heritage-gold/15 text-heritage-bronze"
                        }`}
                      >
                        Unassigned
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <div className="rounded-2xl border border-heritage-green/15 bg-white p-4">
                <p className="text-xs font-extrabold uppercase tracking-wider text-heritage-green">
                  Assign{" "}
                  <span className="underline decoration-heritage-gold/60 underline-offset-2">
                    {resolveDisplayGarmentLabel(
                      activeModalGarment.garmentType,
                      activeModalGarment.garmentKey,
                    )}
                  </span>{" "}
                  to an existing person
                </p>
                <p className="mt-1 text-xs leading-relaxed text-heritage-ink/75">
                  Select a person below to assign this garment and open their
                  measurements.
                </p>
                <div
                  className="mt-3 flex flex-wrap gap-2"
                  role="group"
                  aria-label="Assign to an existing person"
                >
                  {effectiveWearerChips.map((chip) => (
                    <button
                      key={chip.wearerId}
                      type="button"
                      data-measurement-assign-modal-wearer={chip.wearerId}
                      onClick={() => handleAssignToExistingPerson(chip.wearerId)}
                      className="inline-flex min-h-10 items-center justify-center rounded-xl border border-heritage-green/30 bg-heritage-cream/35 px-4 py-2 text-xs font-bold text-heritage-green shadow-sm transition hover:border-heritage-green hover:bg-heritage-green hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
                    >
                      Assign to {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-heritage-green/15 bg-white p-4">
                <div className="flex items-center gap-2">
                  <UserPlus
                    size={16}
                    aria-hidden="true"
                    className="shrink-0 text-heritage-bronze"
                  />
                  <p className="text-xs font-extrabold uppercase tracking-wider text-heritage-green">
                    Or add a new person
                  </p>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-heritage-ink/75">
                  Enter a name or nickname to create a new person and assign{" "}
                  {resolveDisplayGarmentLabel(
                    activeModalGarment.garmentType,
                    activeModalGarment.garmentKey,
                  )}{" "}
                  to them.
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    maxLength={40}
                    aria-label="New person name or nickname"
                    placeholder="e.g., Ada, Chidi, Partner"
                    data-measurement-assign-modal-new-person-input="true"
                    value={assignModalNewPersonName}
                    onChange={(event) => {
                      setAssignModalNewPersonName(event.target.value);
                      if (assignModalError) setAssignModalError(null);
                    }}
                    className="min-h-11 flex-1 rounded-xl border border-heritage-green/25 bg-white px-3.5 text-sm text-heritage-ink outline-none transition focus:border-heritage-gold focus:ring-2 focus:ring-heritage-gold/30"
                  />
                  <button
                    type="button"
                    data-measurement-assign-modal-add-person-button="true"
                    onClick={handleAddNewPersonAndAssign}
                    className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-heritage-green px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-sm transition hover:bg-heritage-green/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
                  >
                    Add person & assign
                  </button>
                </div>
                {assignModalError && (
                  <p
                    role="alert"
                    data-measurement-assign-modal-error="true"
                    className="mt-2 text-xs font-semibold text-red-700"
                  >
                    {assignModalError}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <footer className="rounded-2xl border border-heritage-gold/20 bg-white p-4 shadow-sm sm:p-5">
        <DesignStudioStepActions
          slot="footer"
          backDestination="Personalized Additions"
          onBack={onBack}
          note={(
            <>
              <p
                id="measurement-risk-selection-notice"
                data-measurement-risk-notice="true"
                className="w-full text-xs leading-relaxed font-medium text-heritage-ink/80"
              >
                {MEASUREMENT_RISK_SELECTION_NOTICE}
              </p>
            </>
          )}
          forward={{
            destination: "AI Try-on",
            onClick: onContinue,
            disabled: !canContinueToTryOn,
            locked: !canContinueToTryOn,
            onLockedClick: () => {
              if (hasUnassignedGarments) {
                openAssignModal();
              }
              requestGuideCue(selectedMethod && !hydrationInvalid ? "form" : "options");
            },
            ariaLabel: "Continue to AI Try-on",
            "aria-describedby": "measurement-risk-selection-notice",
          }}
        />
      </footer>

      <MeasurementGuideModal
        open={guideModalOpen}
        initialGuide={guideModalKind}
        onClose={() => setGuideModalOpen(false)}
      />
    </section>
  );
};
