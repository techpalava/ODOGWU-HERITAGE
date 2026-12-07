import {
  DESIGN_STUDIO_STEP_LAYOUT_CLASS,
  DESIGN_STUDIO_STEP_MAIN_CLASS,
  DESIGN_STUDIO_STEP_SIDEBAR_CLASS,
} from "./DesignStudioStepLayout";
import { useState, type ChangeEvent, type MouseEvent, type ReactNode } from "react";
import { AlertCircle, Check, CheckCircle2, ImageOff, Layers3, UsersRound, X } from "lucide-react";
import {
  DesignStudioStepActions,
  STEP1_CONTINUE_ENTRANCE_CLASS,
  studioStep1GoldContinueClass,
  STUDIO_CONTINUE_RING_BLINK_CLASS,
} from "./DesignStudioBackButton.js";
import { DesignStudioStepGuide } from "./DesignStudioStepGuide.js";
import type {
  CanonicalPhysicalGarmentType,
  CustomDetailDemographic,
  CustomDetailOption,
  FabricCapacityGarmentSpec,
  FabricGarmentAssignment,
  FabricGarmentType,
} from "../types.js";
import {
  createStyleBaseGarmentSpec,
  formatCustomerFacingFabricCapacityAmount,
  formatGarmentFabricCapacityUsage,
} from "../config/StyleFabricCapacityConfig.js";
import {
  FabricCapacityEngine,
  getCustomerFacingFabricQuantityForAssignments,
} from "../engine/FabricCapacityEngine.js";
import { PRICING_CURRENCY_SYMBOL } from "../utils/money.js";
import {
  CANONICAL_PHYSICAL_GARMENT_TYPES,
  STEP_1_GARMENT_CARD_PRESETS,
  STEP_1_GARMENT_CATEGORY_GROUPS,
  STEP_1_SELECTABLE_GARMENT_TYPES,
  findStep1CardPresetForResolution,
  getStep1GarmentCardPresetById,
  getStep1GarmentDisplayLabel,
  getStep1GarmentPlainDescription,
  getStep1SelectableGarmentTypes,
  isStep1SelectableGarmentType,
  type GarmentConstructionPricingResolution,
  type Step1GarmentCardPresetId,
  resolveGarmentConstructionPricing,
  resolveGarmentConstructionPricingForOptionId,
} from "../utils/garmentConstructionPricing.js";
import {
  DEFAULT_FEMALE_SUIT_TROUSER_FIT_OPTION_ID,
  FEMALE_SUIT_TROUSER_FIT_OPTIONS,
  SUIT_STEP1_SUBGROUP_CONTROLS,
  type FemaleSuitTrouserFitOptionId,
  type SuitStep1SubGroupId,
} from "../utils/suitCategoryConfig.js";
import {
  getBaseConstructionForGarmentKey,
  getStep1BaseGarmentSpecs,
} from "../utils/garmentLengthVariant.js";

import {
  GARMENT_TYPE_AUDIENCE_SCHEMA_VERSION,
  applyStep1SuitBundleQuickAdd,
  reconcileGarmentConstructionResolution,
  selectStep1GarmentCardPreset,
} from "../utils/garmentTypeStepState.js";
import {
  STEP1_GARMENT_REFERENCE_DISCLAIMER,
  getStep1GarmentReferenceAlt,
  getStep1PresetReferenceImage,
  isStep1GarmentReferenceType,
} from "../utils/step1GarmentReferenceImages.js";
import { formatRequiredFabricQuantitySentence } from "../utils/designStudioFutureFabricStage.js";
import {
  describeGarmentTypeStageBlockers,
  type GarmentTypeStageBlocker,
  type GarmentTypeStageBlockerCode,
} from "../utils/designStudioJourneyMode.js";
import { formatDesignStudioStepCounter } from "../utils/designSourceJourney.js";
import { resolveStep1DemographicMismatch } from "../utils/measurementBlueprint.js";

const DEMOGRAPHIC_OPTIONS: ReadonlyArray<{
  value: CustomDetailDemographic;
  label: string;
  description: string;
}> = [
  { value: "male", label: "Male", description: "Menswear or boyswear." },
  { value: "female", label: "Female", description: "Womenswear or girlswear." },
  {
    value: "unisex",
    label: "Unisex / Family",
    description: "Matching, couple, or family order.",
  },
];

export const getGarmentTypeStepLabel = (
  garmentType: Exclude<FabricGarmentType, "other">,
): string => getStep1GarmentDisplayLabel(garmentType);

const FIRST_VISIBLE_REFERENCE_IMAGE_COUNT = 3;

/** Half-height Step 1 reference frame on desktop (sm:aspect-[2/1]); taller 4:5 frame (min 240px) on mobile. */
export const STEP1_GARMENT_REFERENCE_FRAME_CLASS =
  "relative aspect-[2/1] w-full max-sm:aspect-[4/5] max-sm:min-h-[240px] overflow-hidden rounded-t-2xl bg-[#f4eee6]";

/** Mobile reference frame alias kept for backward compatibility. */
export const STEP1_GARMENT_REFERENCE_FRAME_CLASS_MOBILE =
  STEP1_GARMENT_REFERENCE_FRAME_CLASS;

export const STEP1_GARMENT_SELECT_ATTENTION_CLASS =
  "motion-safe:animate-step1-select-attention motion-reduce:animate-none";

/** Soft gold beam on the audience question while it still blocks Continue to Fabric. */
export const STEP1_AUDIENCE_GUIDE_BEAM_CLASS =
  "motion-safe:animate-step1-audience-beam motion-reduce:animate-none";

export const STEP1_GARMENT_SELECT_BUTTON_BASE_CLASS =
  "mt-auto inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl px-2 text-[11px] font-bold uppercase tracking-wider transition duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-green focus-visible:ring-offset-2 active:scale-[0.97]";

export const Step1GarmentReferencePhoto = ({
  src,
  alt,
  eager = false,
  frameClassName = STEP1_GARMENT_REFERENCE_FRAME_CLASS,
}: {
  src: string | null;
  alt: string;
  eager?: boolean;
  frameClassName?: string;
}) => {
  const [failed, setFailed] = useState(!src);

  return (
    <div
      className={frameClassName}
      data-testid="step1-garment-reference-frame"
    >
      {failed || !src ? (
        <div
          className="flex h-full w-full flex-col items-center justify-center gap-1 px-2 text-center"
          data-testid="step1-garment-reference-fallback"
        >
          <ImageOff
            aria-hidden="true"
            size={16}
            className="text-heritage-ink/35"
          />
          <span className="text-[10px] leading-snug text-heritage-ink/55">
            Reference image unavailable
          </span>
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          width={720}
          height={900}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onError={() => setFailed(true)}
          className="h-full w-full object-contain object-center"
          data-testid="step1-garment-reference-image"
        />
      )}
    </div>
  );
};

export const Step1GarmentReferenceGallery = ({
  primary,
  secondary,
  garmentLabel,
  eager = false,
}: {
  primary: { src: string; alt: string } | null;
  secondary: { src: string; alt: string } | null;
  garmentLabel: string;
  eager?: boolean;
}) => (
  <div
    className="grid grid-cols-2 gap-px overflow-hidden rounded-t-2xl bg-heritage-gold/15"
    data-testid="step1-garment-reference-gallery"
    aria-label={`${garmentLabel} reference photos`}
  >
    <Step1GarmentReferencePhoto
      src={primary?.src ?? null}
      alt={primary?.alt ?? `Ankara ${garmentLabel} reference`}
      eager={eager}
      frameClassName="relative aspect-square min-w-0 overflow-hidden bg-[#f4eee6]"
    />
    <Step1GarmentReferencePhoto
      src={secondary?.src ?? null}
      alt={secondary?.alt ?? `Ankara ${garmentLabel} reference`}
      frameClassName="relative aspect-square min-w-0 overflow-hidden bg-[#f4eee6]"
    />
  </div>
);

export interface GarmentTypeStepCategoryPresentation {
  presetId: Step1GarmentCardPresetId;
  garmentType: FabricGarmentType;
  label: string;
  optionId: string;
  referenceImageVariant: "primary" | "secondary";
  fabricUnits: 1 | 2;
  fabricCapacityUsage: string;
  selected: boolean;
  constructionPricing: GarmentConstructionPricingResolution | null;
}

export interface GarmentTypeStepPresentation {
  categories: GarmentTypeStepCategoryPresentation[];
  selectedGarmentTypes: FabricGarmentType[];
  selectedPresetIds: Step1GarmentCardPresetId[];
  constructionPricing: GarmentConstructionPricingResolution[];
  constructionSubtotalCents: number;
  garmentCount: number;
  capacityUnits: number;
  customerFacingCapacityAmount: string;
  fabricQuantity: number;
  requiresMultipleFabricAllocations: boolean;
}

export interface GarmentTypeStepProps {
  selectedGarmentTypes: readonly FabricGarmentType[];
  selectedDemographics: readonly CustomDetailDemographic[];
  selectedConstructionByGarment?: Readonly<
    Partial<Record<FabricGarmentType, GarmentConstructionPricingResolution>>
  >;
  selectedPresetIds?: readonly Step1GarmentCardPresetId[];
  selectedConstructionByPresetId?: Readonly<
    Partial<Record<Step1GarmentCardPresetId, GarmentConstructionPricingResolution>>
  >;
  selectedBasePresetByGarment?: Readonly<
    Partial<Record<CanonicalPhysicalGarmentType, Step1GarmentCardPresetId>>
  >;
  selectedFabricQuantity?: number;
  normalizedCustomDetailCatalog: readonly CustomDetailOption[];
  onGarmentTypesChange: (garmentTypes: FabricGarmentType[]) => void;
  onDemographicsChange: (demographics: CustomDetailDemographic[]) => void;
  onConstructionDefaultsChange: (
    resolutions: GarmentConstructionPricingResolution[],
  ) => void;
  onPresetToggle?: (presetId: Step1GarmentCardPresetId) => void;
  onPresetsQuickAdd?: (presetIds: readonly Step1GarmentCardPresetId[]) => void;
  onPresetIdsChange?: (
    presetIds: Step1GarmentCardPresetId[],
    constructionByPresetId: Partial<
      Record<Step1GarmentCardPresetId, GarmentConstructionPricingResolution>
    >,
  ) => void;
  statusMessage?: string | null;
  orderSummary?: ReactNode;
  idPrefix?: string;
  onContinue?: () => void;
  continueDisabled?: boolean;
  /**
   * Canonical Step 1 blockers from getGarmentTypeStageCompletion.
   * When omitted, the step derives the same three codes from its own props.
   */
  stageBlockers?: readonly GarmentTypeStageBlocker[];
  /**
   * A note under a selected card whose garment was switched to its other length in Step 4
   * (the card stays selected: it is what the customer picked here).
   */
  lengthSwitchNotes?: Readonly<Partial<Record<FabricGarmentType, string>>>;
  lengthSwitchNotesByPreset?: Readonly<
    Partial<Record<Step1GarmentCardPresetId, string>>
  >;
  /**
   * Selected silhouette fit for the Women's Suit trouser ("trouser_fit_slim" | "trouser_fit_loose").
   * Syncs cleanly with Step 4 Custom Details (`trouser_fit`).
   */
  selectedFemaleSuitTrouserFit?: FemaleSuitTrouserFitOptionId;
  onFemaleSuitTrouserFitChange?: (fitOptionId: FemaleSuitTrouserFitOptionId) => void;
}

export const formatGarmentTypeStepEuro = (price: number): string =>
  `${PRICING_CURRENCY_SYMBOL}${price.toFixed(2)}`;

export const updateGarmentTypeSelection = (
  current: readonly FabricGarmentType[],
  garmentType: FabricGarmentType,
  selected: boolean,
): FabricGarmentType[] => {
  const currentSet = new Set(current);
  if (selected) currentSet.add(garmentType);
  else currentSet.delete(garmentType);

  return CANONICAL_PHYSICAL_GARMENT_TYPES.filter((type) =>
    currentSet.has(type),
  );
};

export const updateGarmentTypeDemographics = (
  current: readonly CustomDetailDemographic[],
  demographic: CustomDetailDemographic,
  selected: boolean,
): CustomDetailDemographic[] => {
  const currentSet = new Set(current);
  if (selected) currentSet.add(demographic);
  else currentSet.delete(demographic);
  return DEMOGRAPHIC_OPTIONS.map((option) => option.value).filter((value) =>
    currentSet.has(value),
  );
};

const getAssignmentsForSpecs = (
  specs: readonly FabricCapacityGarmentSpec[],
): FabricGarmentAssignment[] =>
  specs.flatMap((spec) => {
    const resolution = FabricCapacityEngine.resolveGarmentAssignment({
      code: `GARMENT_TYPE_${spec.key.replace(/[^a-z0-9]+/gi, "_").toUpperCase()}`,
      garmentSpec: spec,
    });
    return resolution.status === "resolved" ? resolution.assignments : [];
  });

export const getGarmentTypeStepPresentation = ({
  selectedGarmentTypes,
  normalizedCustomDetailCatalog,
  selectedConstructionByGarment,
  selectedPresetIds,
  selectedConstructionByPresetId,
  selectedBasePresetByGarment,
}: Pick<
  GarmentTypeStepProps,
  | "selectedGarmentTypes"
  | "normalizedCustomDetailCatalog"
  | "selectedConstructionByGarment"
  | "selectedPresetIds"
  | "selectedConstructionByPresetId"
  | "selectedBasePresetByGarment"
>): GarmentTypeStepPresentation => {
  const selectedSet = new Set(selectedGarmentTypes);
  const canonicalSelection = CANONICAL_PHYSICAL_GARMENT_TYPES.filter((type) =>
    selectedSet.has(type),
  );

  if (selectedPresetIds !== undefined) {
    const selectionSnapshot = {
      garmentTypes: canonicalSelection,
      selectedPresetIds: [...selectedPresetIds],
      constructionByPresetId: selectedConstructionByPresetId
        ? { ...selectedConstructionByPresetId }
        : {},
      ...(selectedBasePresetByGarment
        ? { basePresetByGarment: { ...selectedBasePresetByGarment } }
        : {}),
      constructionByGarment: selectedConstructionByGarment
        ? ({ ...selectedConstructionByGarment } as Partial<
            Record<
              CanonicalPhysicalGarmentType,
              GarmentConstructionPricingResolution
            >
          >)
        : {},
    };
    const baseSpecs = getStep1BaseGarmentSpecs(selectionSnapshot);
    const activePresetIdSet = new Set<Step1GarmentCardPresetId>();
    const activeResolutionByPresetId = new Map<
      Step1GarmentCardPresetId,
      GarmentConstructionPricingResolution
    >();
    const constructionPricing: GarmentConstructionPricingResolution[] = [];

    for (const spec of baseSpecs) {
      if (spec.presetId) {
        const preset = getStep1GarmentCardPresetById(spec.presetId);
        if (!preset) continue;
        const canonicalPresetDefault =
          resolveGarmentConstructionPricingForOptionId(
            preset.garmentType,
            preset.optionId,
            normalizedCustomDetailCatalog,
          );
        const saved =
          selectedConstructionByPresetId?.[preset.id] ??
          getBaseConstructionForGarmentKey(selectionSnapshot, spec.key);
        const resolved =
          reconcileGarmentConstructionResolution(
            saved,
            canonicalPresetDefault,
            normalizedCustomDetailCatalog,
            { allowLengthSwitch: true },
          ) || canonicalPresetDefault;
        activePresetIdSet.add(preset.id);
        activeResolutionByPresetId.set(preset.id, resolved);
        constructionPricing.push(resolved);
      } else {
        const canonicalDefault = resolveGarmentConstructionPricing(
          spec.stepOneGarmentType,
          normalizedCustomDetailCatalog,
        );
        const saved = selectedConstructionByGarment?.[spec.stepOneGarmentType];
        const resolved =
          reconcileGarmentConstructionResolution(
            saved,
            canonicalDefault,
            normalizedCustomDetailCatalog,
            { allowLengthSwitch: true },
          ) || canonicalDefault;
        constructionPricing.push(resolved);
      }
    }

    const selectableSpecs = baseSpecs.filter((spec) =>
      isStep1SelectableGarmentType(spec.stepOneGarmentType),
    );
    const quantitySummary = getCustomerFacingFabricQuantityForAssignments(
      getAssignmentsForSpecs(selectableSpecs),
    );
    const effectiveSelectedGarmentTypes = CANONICAL_PHYSICAL_GARMENT_TYPES.filter(
      (garmentType) =>
        baseSpecs.some((spec) => spec.stepOneGarmentType === garmentType),
    );

    return {
      categories: STEP_1_GARMENT_CARD_PRESETS.map((preset) => {
        const fabricUnits = createStyleBaseGarmentSpec(
          preset.garmentType,
        ).fabricUnits;
        const selected = activePresetIdSet.has(preset.id);
        const activeResolution = activeResolutionByPresetId.get(preset.id) || null;
        const cardConstructionPricing =
          selected && activeResolution
            ? activeResolution
            : resolveGarmentConstructionPricingForOptionId(
                preset.garmentType,
                preset.optionId,
                normalizedCustomDetailCatalog,
              );
        return {
          presetId: preset.id,
          garmentType: preset.garmentType,
          label: preset.label,
          optionId: preset.optionId,
          referenceImageVariant: preset.referenceImageVariant,
          fabricUnits,
          fabricCapacityUsage: formatGarmentFabricCapacityUsage(fabricUnits),
          selected,
          constructionPricing: cardConstructionPricing,
        };
      }),
      selectedGarmentTypes: effectiveSelectedGarmentTypes,
      selectedPresetIds: [...activePresetIdSet],
      constructionPricing,
      constructionSubtotalCents: constructionPricing.reduce(
        (total, resolution) =>
          resolution.status === "resolved"
            ? total + resolution.totalPriceCents
            : total,
        0,
      ),
      garmentCount: quantitySummary.garmentCount,
      capacityUnits: quantitySummary.capacityUnits,
      customerFacingCapacityAmount: formatCustomerFacingFabricCapacityAmount(
        quantitySummary.capacityUnits,
      ),
      fabricQuantity: quantitySummary.fabricQuantity,
      requiresMultipleFabricAllocations: quantitySummary.fabricQuantity > 1,
    };
  }

  const constructionPricing = canonicalSelection.map((garmentType) => {
    const canonicalDefault = resolveGarmentConstructionPricing(
      garmentType,
      normalizedCustomDetailCatalog,
    );
    const saved = selectedConstructionByGarment?.[garmentType];
    return (
      reconcileGarmentConstructionResolution(
        saved,
        canonicalDefault,
        normalizedCustomDetailCatalog,
        { allowLengthSwitch: true },
      ) || canonicalDefault
    );
  });
  const constructionByGarmentMap = new Map(
    constructionPricing.map((resolution) => [resolution.garmentType, resolution]),
  );
  const step1SelectableSelection = getStep1SelectableGarmentTypes(
    canonicalSelection,
  );
  const quantitySummary = getCustomerFacingFabricQuantityForAssignments(
    getAssignmentsForSpecs(
      step1SelectableSelection.map(createStyleBaseGarmentSpec),
    ),
  );
  const derivedSelectedPresetIds: Step1GarmentCardPresetId[] = [];

  const categories = STEP_1_GARMENT_CARD_PRESETS.map((preset) => {
    const fabricUnits = createStyleBaseGarmentSpec(preset.garmentType).fabricUnits;
    const activeResolution = selectedSet.has(preset.garmentType)
      ? constructionByGarmentMap.get(preset.garmentType) || null
      : null;
    const activePreset = activeResolution
      ? findStep1CardPresetForResolution(preset.garmentType, activeResolution)
      : null;
    const selected = activePreset?.id === preset.id;
    if (selected) derivedSelectedPresetIds.push(preset.id);
    const cardConstructionPricing =
      selected && activeResolution
        ? activeResolution
        : resolveGarmentConstructionPricingForOptionId(
            preset.garmentType,
            preset.optionId,
            normalizedCustomDetailCatalog,
          );
    return {
      presetId: preset.id,
      garmentType: preset.garmentType,
      label: preset.label,
      optionId: preset.optionId,
      referenceImageVariant: preset.referenceImageVariant,
      fabricUnits,
      fabricCapacityUsage: formatGarmentFabricCapacityUsage(fabricUnits),
      selected,
      constructionPricing: cardConstructionPricing,
    };
  });

  return {
    categories,
    selectedGarmentTypes: canonicalSelection,
    selectedPresetIds: derivedSelectedPresetIds,
    constructionPricing,
    constructionSubtotalCents: constructionPricing.reduce(
      (total, resolution) =>
        resolution.status === "resolved"
          ? total + resolution.totalPriceCents
          : total,
      0,
    ),
    garmentCount: quantitySummary.garmentCount,
    capacityUnits: quantitySummary.capacityUnits,
    customerFacingCapacityAmount: formatCustomerFacingFabricCapacityAmount(
      quantitySummary.capacityUnits,
    ),
    fabricQuantity: quantitySummary.fabricQuantity,
    requiresMultipleFabricAllocations: quantitySummary.fabricQuantity > 1,
  };
};

export const GarmentTypeStep = ({
  selectedGarmentTypes,
  selectedDemographics,
  selectedConstructionByGarment,
  selectedPresetIds,
  selectedConstructionByPresetId,
  selectedBasePresetByGarment,
  selectedFabricQuantity = 0,
  normalizedCustomDetailCatalog,
  onGarmentTypesChange,
  onDemographicsChange,
  onConstructionDefaultsChange,
  onPresetToggle,
  onPresetsQuickAdd,
  onPresetIdsChange,
  statusMessage = null,
  orderSummary = null,
  idPrefix = "garment-type-step",
  onContinue,
  continueDisabled = false,
  stageBlockers,
  lengthSwitchNotes = {},
  lengthSwitchNotesByPreset = {},
  selectedFemaleSuitTrouserFit,
  onFemaleSuitTrouserFitChange,
}: GarmentTypeStepProps) => {
  void selectedFabricQuantity;
  void STEP_1_SELECTABLE_GARMENT_TYPES;
  const [uncontrolledFemaleSuitTrouserFit, setUncontrolledFemaleSuitTrouserFit] =
    useState<FemaleSuitTrouserFitOptionId>(DEFAULT_FEMALE_SUIT_TROUSER_FIT_OPTION_ID);
  const activeFemaleSuitTrouserFit =
    selectedFemaleSuitTrouserFit ?? uncontrolledFemaleSuitTrouserFit;
  const handleFemaleSuitTrouserFitSelect = (
    fitOptionId: FemaleSuitTrouserFitOptionId,
  ) => {
    if (selectedFemaleSuitTrouserFit === undefined) {
      setUncontrolledFemaleSuitTrouserFit(fitOptionId);
    }
    onFemaleSuitTrouserFitChange?.(fitOptionId);
  };
  const presentation = getGarmentTypeStepPresentation({
    selectedGarmentTypes,
    selectedConstructionByGarment,
    selectedPresetIds,
    selectedConstructionByPresetId,
    selectedBasePresetByGarment,
    normalizedCustomDetailCatalog,
  });
  const hasUnresolvedConstructionPricing = presentation.constructionPricing.some(
    (resolution) => resolution.status === "unresolved",
  );
  const garmentCount = presentation.garmentCount;
  const fabricQuantity = presentation.fabricQuantity;

  // Group the 21 presets from STEP_1_GARMENT_CARD_PRESETS into 5 category groups
  const categoryGroups = STEP_1_GARMENT_CATEGORY_GROUPS.map((group) => {
    const matchingCategories = presentation.categories.filter((cat) =>
      group.presetIds.includes(cat.presetId),
    );
    return {
      ...group,
      categories: matchingCategories,
      selectedCount: matchingCategories.filter((c) => c.selected).length,
    };
  });

  const activeFemaleSuitTrouserFitLabel =
    FEMALE_SUIT_TROUSER_FIT_OPTIONS.find(
      (opt) => opt.optionId === activeFemaleSuitTrouserFit,
    )?.label ?? "Slim Fit";

  // Render a single preset card with all required attributes
  const renderPresetCard = (
    category: typeof presentation.categories[0],
    globalIndex: number,
  ) => {
    const price = category.constructionPricing;
    const isResolved = price?.status === "resolved";
    const buttonId = `${idPrefix}-${category.presetId}`;
    const referenceImage = isStep1GarmentReferenceType(category.garmentType)
      ? getStep1PresetReferenceImage(category.presetId)
      : null;
    const referenceAlt = getStep1GarmentReferenceAlt(category.label);
    const plainDescription = getStep1GarmentPlainDescription(category.garmentType);
    return (
      <article
        key={category.presetId}
        data-testid={`step1-garment-card-${category.presetId}`}
        data-step1-garment-type={category.garmentType}
        data-step1-preset-id={category.presetId}
        onClick={(event) => {
          if (!isInteractiveCardTarget(event.target)) {
            togglePreset(category.presetId);
          }
        }}
        className={`flex h-full min-w-0 cursor-pointer flex-col overflow-hidden rounded-2xl border transition-shadow hover:shadow-md ${
          category.selected
            ? "border-heritage-green shadow-sm ring-2 ring-heritage-green/25"
            : "border-heritage-gold/20 bg-white"
        } ${
          category.selected && !isResolved
            ? "border-amber-500 ring-amber-400/40"
            : ""
        }`}
      >
        <Step1GarmentReferencePhoto
          key={referenceImage?.src ?? "missing"}
          src={referenceImage?.src ?? null}
          alt={referenceAlt}
          eager={globalIndex < FIRST_VISIBLE_REFERENCE_IMAGE_COUNT}
        />
        <div
          className={`flex min-w-0 flex-1 flex-col p-2.5 sm:p-3 text-center sm:text-left ${
            category.selected && !isResolved
              ? "bg-amber-50"
              : category.selected
              ? "bg-heritage-cream/55"
              : "bg-white"
          }`}
        >
          <div className="mb-2.5 min-w-0">
            <div className="flex min-w-0 flex-col items-center sm:flex-row sm:flex-wrap sm:items-start sm:justify-between gap-x-2 gap-y-1">
              <h3 className="min-w-0 break-words text-balance text-sm font-bold leading-snug text-heritage-green">
                {category.label}
              </h3>
              {isResolved && (
                <p className="shrink-0 font-mono text-sm font-bold text-heritage-green">
                  {formatGarmentTypeStepEuro(price.totalPrice)}
                </p>
              )}
            </div>
            {plainDescription ? (
              <p
                data-testid={`step1-garment-description-${category.garmentType}`}
                className="mt-1 break-words text-[11px] leading-snug text-heritage-ink/65"
              >
                {plainDescription}
              </p>
            ) : null}
            <p className="mt-1 break-words text-[11px] leading-relaxed text-heritage-ink/60">
              {category.fabricCapacityUsage}
            </p>
            {category.selected &&
              (lengthSwitchNotesByPreset[category.presetId] ??
                lengthSwitchNotes[category.garmentType]) && (
              <p
                data-garment-type-length-switch-note={category.garmentType}
                className="mt-1 break-words text-[11px] leading-relaxed text-heritage-ink/60"
              >
                {lengthSwitchNotesByPreset[category.presetId] ??
                  lengthSwitchNotes[category.garmentType]}
              </p>
            )}
            {category.selected && !isResolved && (
              <p className="mt-2 flex min-w-0 items-start justify-center sm:items-start gap-1.5 text-[11px] font-semibold text-amber-800">
                <AlertCircle aria-hidden="true" size={14} className="mt-0.5 shrink-0" />
                <span className="min-w-0 break-words">Construction pricing needs review.</span>
              </p>
            )}
          </div>
          <button
            id={buttonId}
            type="button"
            aria-pressed={category.selected}
            aria-label={
              category.selected
                ? `Deselect ${category.label}`
                : `Select ${category.label}`
            }
            data-testid={`step1-garment-select-${category.presetId}`}
            data-hand-guide-target={
              !presentation.categories.some((item) => item.selected) && globalIndex === 0
                ? "garment-type-select"
                : undefined
            }
            onClick={() => togglePreset(category.presetId)}
            className={`${STEP1_GARMENT_SELECT_BUTTON_BASE_CLASS} ${
              category.selected
                ? "group justify-between gap-0 bg-heritage-green px-0 text-heritage-cream hover:bg-heritage-forest"
                : `${STEP1_GARMENT_SELECT_ATTENTION_CLASS} border border-heritage-green bg-heritage-cream text-heritage-green hover:animate-none hover:-translate-y-0.5 hover:border-heritage-forest hover:bg-white hover:shadow-md`
            }`}
          >
            {category.selected ? (
              <>
                <span className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 px-2">
                  <Check aria-hidden="true" size={14} />
                  SELECTED
                </span>
                <span
                  aria-hidden="true"
                  data-step1-deselect-cue="true"
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-r-xl border border-red-200 bg-white text-red-700 group-hover:bg-red-50 group-hover:text-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
                >
                  <X size={16} />
                </span>
              </>
            ) : (
              "SELECT"
            )}
          </button>
        </div>
      </article>
    );
  };

  const togglePreset = (presetId: Step1GarmentCardPresetId) => {
    if (onPresetToggle) {
      onPresetToggle(presetId);
      return;
    }
    const currentConstructionByGarment = Object.fromEntries(
      presentation.constructionPricing.map((resolution) => [
        resolution.garmentType,
        resolution,
      ]),
    );
    const nextResult = selectStep1GarmentCardPreset({
      currentSelection: {
        garmentTypes: presentation.selectedGarmentTypes as typeof CANONICAL_PHYSICAL_GARMENT_TYPES[number][],
        ...(selectedPresetIds !== undefined
          ? {
              selectedPresetIds: [...selectedPresetIds],
              constructionByPresetId: selectedConstructionByPresetId
                ? { ...selectedConstructionByPresetId }
                : {},
              ...(selectedBasePresetByGarment
                ? { basePresetByGarment: { ...selectedBasePresetByGarment } }
                : {}),
            }
          : {}),
        audienceSelection: {
          schemaVersion: GARMENT_TYPE_AUDIENCE_SCHEMA_VERSION,
          demographics: [...selectedDemographics],
        },
        demographic:
          selectedDemographics.length === 0
            ? null
            : selectedDemographics.length === 1
              ? selectedDemographics[0]
              : "unisex",
        constructionByGarment: currentConstructionByGarment,
      },
      presetId,
      normalizedCustomDetailCatalog,
    });
    const nextGarmentTypes = nextResult.selection.garmentTypes;
    const nextResolutions =
      nextResult.selection.selectedPresetIds !== undefined
        ? nextResult.selection.selectedPresetIds.flatMap((id) => {
            const resolution = nextResult.selection.constructionByPresetId?.[id];
            return resolution ? [resolution] : [];
          })
        : nextGarmentTypes.flatMap((garmentType) => {
            const resolution =
              nextResult.selection.constructionByGarment[garmentType];
            return resolution ? [resolution] : [];
          });
    onPresetIdsChange?.(
      nextResult.selection.selectedPresetIds ?? [],
      nextResult.selection.constructionByPresetId ?? {},
    );
    onGarmentTypesChange(nextGarmentTypes);
    onConstructionDefaultsChange(nextResolutions);
  };

  const quickAddPresets = (presetIds: readonly Step1GarmentCardPresetId[]) => {
    if (onPresetsQuickAdd) {
      onPresetsQuickAdd(presetIds);
      return;
    }
    const currentConstructionByGarment = Object.fromEntries(
      presentation.constructionPricing.map((resolution) => [
        resolution.garmentType,
        resolution,
      ]),
    );
    const nextSelection = applyStep1SuitBundleQuickAdd({
      currentSelection: {
        garmentTypes: presentation.selectedGarmentTypes as typeof CANONICAL_PHYSICAL_GARMENT_TYPES[number][],
        ...(selectedPresetIds !== undefined
          ? {
              selectedPresetIds: [...selectedPresetIds],
              constructionByPresetId: selectedConstructionByPresetId
                ? { ...selectedConstructionByPresetId }
                : {},
              ...(selectedBasePresetByGarment
                ? { basePresetByGarment: { ...selectedBasePresetByGarment } }
                : {}),
            }
          : {}),
        audienceSelection: {
          schemaVersion: GARMENT_TYPE_AUDIENCE_SCHEMA_VERSION,
          demographics: [...selectedDemographics],
        },
        demographic:
          selectedDemographics.length === 0
            ? null
            : selectedDemographics.length === 1
              ? selectedDemographics[0]
              : "unisex",
        constructionByGarment: currentConstructionByGarment,
      },
      presetIds,
      normalizedCustomDetailCatalog,
    });
    const nextGarmentTypes = nextSelection.garmentTypes;
    const nextResolutions =
      nextSelection.selectedPresetIds !== undefined
        ? nextSelection.selectedPresetIds.flatMap((id) => {
            const resolution = nextSelection.constructionByPresetId?.[id];
            return resolution ? [resolution] : [];
          })
        : nextGarmentTypes.flatMap((garmentType) => {
            const resolution =
              nextSelection.constructionByGarment[garmentType];
            return resolution ? [resolution] : [];
          });
    onPresetIdsChange?.(
      nextSelection.selectedPresetIds ?? [],
      nextSelection.constructionByPresetId ?? {},
    );
    onGarmentTypesChange(nextGarmentTypes);
    onConstructionDefaultsChange(nextResolutions);
  };

  const handleDemographicChange = (
    demographic: CustomDetailDemographic,
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    onDemographicsChange(
      updateGarmentTypeDemographics(
        selectedDemographics,
        demographic,
        event.currentTarget.checked,
      ),
    );
  };

  const isInteractiveCardTarget = (target: EventTarget | null): boolean => {
    const element = target as Element | null;
    return Boolean(
      element?.closest?.(
        "button, a, input, select, textarea, [role='button'], [contenteditable='true']",
      ),
    );
  };

  const showInlineContinue = Boolean(onContinue) && !continueDisabled;
  const stillNeeded = describeGarmentTypeStageBlockers(
    stageBlockers ??
      [
        ...(presentation.selectedGarmentTypes.length === 0
          ? [{ code: "GARMENT_REQUIRED" as const }]
          : []),
        ...(selectedDemographics.length === 0
          ? [{ code: "DEMOGRAPHIC_REQUIRED" as const }]
          : []),
        ...presentation.constructionPricing
          .filter((resolution) => resolution.status !== "resolved")
          .map((resolution) => ({
            code: "CONSTRUCTION_UNRESOLVED" as const,
            garmentType: resolution.garmentType,
          })),
      ],
  );
  const showStillNeeded =
    Boolean(onContinue) && continueDisabled && stillNeeded.length > 0;
  const audienceNeeded =
    showStillNeeded &&
    stillNeeded.some((item) => item.code === "DEMOGRAPHIC_REQUIRED") &&
    presentation.selectedGarmentTypes.length > 0;
  const stillNeededId = `${idPrefix}-still-needed`;

  const scrollToStillNeeded =
    (targetId: string) => (event: MouseEvent<HTMLAnchorElement>) => {
      if (typeof document === "undefined") return;
      const target = document.getElementById(targetId);
      if (!target) return;
      event.preventDefault();
      const reduceMotion =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "start",
      });
      target.querySelector<HTMLElement>("input, button")?.focus();
    };

  const stillNeededTarget = (
    code: GarmentTypeStageBlockerCode,
  ): string | null => {
    if (code === "DEMOGRAPHIC_REQUIRED") return `${idPrefix}-audience`;
    if (code === "GARMENT_REQUIRED" || code === "CONSTRUCTION_UNRESOLVED") {
      return `${idPrefix}-garments`;
    }
    return null;
  };

  const fabricQuantitySummary = (
    <div className="flex min-w-0 items-start gap-3 rounded-2xl border border-heritage-gold/20 bg-heritage-cream/35 p-3 sm:p-4">
      <Layers3 aria-hidden="true" size={20} className="mt-0.5 shrink-0 text-heritage-gold" />
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-bold text-heritage-green">
          {garmentCount > 0
            ? `${fabricQuantity} ${fabricQuantity === 1 ? "fabric" : "fabrics"} · ${garmentCount} ${garmentCount === 1 ? "garment" : "garments"}`
            : "Select garment types to see fabric quantities."}
        </p>
        {garmentCount > 0 && (
          <>
            <p className="mt-1 break-words text-xs leading-relaxed text-heritage-ink/65">
              {formatRequiredFabricQuantitySentence(fabricQuantity, garmentCount)}
            </p>
          </>
        )}
      </div>
    </div>
  );

  return (
    <section
      aria-labelledby={`${idPrefix}-title`}
      data-studio-step-layout="true"
      className={DESIGN_STUDIO_STEP_LAYOUT_CLASS}
    >
      <div
        data-studio-step-main="true"
        className={`${DESIGN_STUDIO_STEP_MAIN_CLASS} rounded-3xl border border-heritage-gold/25 bg-white p-5 shadow-sm sm:p-7`}
      >
        <DesignStudioStepActions
          slot="header"
          backDisabled
          className="mb-5"
          variant={showInlineContinue ? "step1-unlocked-footer" : "default"}
          note={
            showStillNeeded ? (
              <DesignStudioStepGuide
                id={stillNeededId}
                role="status"
                density="compact"
                data-testid="step1-still-needed"
                data-step1-still-needed={stillNeeded
                  .map((item) => item.code)
                  .join(" ")}
                title="Still needed before Fabric"
              >
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  {stillNeeded.map((item) => {
                    const targetId = stillNeededTarget(item.code);
                    return (
                      <li
                        key={item.code}
                        data-step1-still-needed-item={item.code}
                      >
                        {targetId ? (
                          <a
                            href={`#${targetId}`}
                            onClick={scrollToStillNeeded(targetId)}
                            className="font-semibold text-heritage-green underline decoration-heritage-gold underline-offset-2"
                          >
                            {item.label}
                          </a>
                        ) : (
                          item.label
                        )}
                      </li>
                    );
                  })}
                </ul>
              </DesignStudioStepGuide>
            ) : showInlineContinue ? (
              <p
                id={stillNeededId}
                role="status"
                data-testid="step1-all-set"
                className="flex items-center gap-1.5 rounded-xl border border-heritage-gold/40 bg-heritage-cream/60 px-3 py-2 text-xs font-semibold text-heritage-green"
              >
                <CheckCircle2 aria-hidden="true" size={14} className="shrink-0 text-heritage-green" />
                <span>All set — continue to Fabric.</span>
              </p>
            ) : null
          }
          forward={onContinue ? {
            destination: "Fabric",
            onClick: onContinue,
            disabled: continueDisabled,
            ariaLabel: "Continue to Fabric",
            describedBy: showStillNeeded ? stillNeededId : undefined,
            className: continueDisabled
              ? "hidden"
              : `${studioStep1GoldContinueClass} ${STEP1_CONTINUE_ENTRANCE_CLASS} ${STUDIO_CONTINUE_RING_BLINK_CLASS}`,
          } : undefined}
        />
        <div className="border-b border-heritage-gold/15 pb-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-heritage-gold">
            {formatDesignStudioStepCounter("garment_type")}
          </p>
          <h2
            id={`${idPrefix}-title`}
            className="mt-1 font-serif text-3xl font-bold text-heritage-green"
          >
            What garment type do you want to order?
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-heritage-ink/70">
            Select every physical garment included in this order, then choose who it is for.
            Step 3 will show every published Design Style, and you can map any reference to the exact garments you choose.
          </p>
        </div>

        <fieldset
          id={`${idPrefix}-garments`}
          className="mt-6 min-w-0 scroll-mt-24 lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start lg:gap-x-6 lg:gap-y-1"
        >
          <legend className="font-serif text-lg font-bold text-heritage-green lg:col-start-1 lg:row-start-1">
            Garment Type
          </legend>
          <p className="mt-1 text-xs text-heritage-ink/60 lg:col-start-1 lg:row-start-2 lg:mt-1">
            Choose one or more garments. Construction pricing is selected from the current catalogue.
          </p>
          <div className="mt-4 w-full shrink-0 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:mt-0 lg:max-w-xs lg:justify-self-end xl:max-w-xs">
            {fabricQuantitySummary}
          </div>
          <p className="mt-4 text-xs leading-relaxed text-heritage-ink/55 font-bold lg:col-span-full">
            {STEP1_GARMENT_REFERENCE_DISCLAIMER}
          </p>
          <div className="mt-4 space-y-5 lg:col-span-full">
            {categoryGroups.map((group) => (
              <div
                key={group.groupId}
                data-testid={`step1-category-group-${group.groupId}`}
                data-step1-category-group={group.groupId}
                className="rounded-2xl border border-heritage-gold/25 bg-heritage-cream/25 p-3.5 sm:p-4"
              >
                <div className="mb-3 flex min-w-0 items-start justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-heritage-green">{group.title}</h4>
                    <p className="mt-0.5 text-xs text-heritage-ink/60">{group.helper}</p>
                  </div>
                  {group.selectedCount > 0 && (
                    <span
                      data-testid={`step1-category-group-count-${group.groupId}`}
                      className="shrink-0 rounded-full bg-heritage-gold/15 px-2 py-0.5 text-xs font-semibold text-heritage-green"
                    >
                      {group.selectedCount} selected
                    </span>
                  )}
                </div>
                {group.subGroups ? (
                  <>
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      {group.subGroups.map((subGroup) => {
                        const suitSubGroupControls =
                          group.groupId === "suits" &&
                          (subGroup.subGroupId === "male_suit" || subGroup.subGroupId === "female_suit")
                            ? SUIT_STEP1_SUBGROUP_CONTROLS[subGroup.subGroupId as SuitStep1SubGroupId]
                            : null;
                        return (
                          <div
                            key={subGroup.subGroupId}
                            data-testid={`step1-category-subgroup-${subGroup.subGroupId}`}
                            className="flex h-full flex-col gap-2.5 rounded-2xl border border-heritage-gold/40 bg-white/55 p-3 sm:p-3.5"
                          >
                            <div className="flex min-w-0 items-center justify-between gap-2">
                              <h5 className="font-semibold text-heritage-ink">{subGroup.title}</h5>
                              <span className="shrink-0 rounded bg-heritage-gold/15 px-1.5 py-0.5 text-[10px] font-medium text-heritage-green">
                                {subGroup.helper}
                              </span>
                            </div>
                            <div
                              className={`grid min-w-0 flex-1 grid-cols-1 gap-2.5 ${
                                subGroup.presetIds.length > 1 ? "sm:grid-cols-2" : ""
                              }`}
                            >
                              {subGroup.presetIds.map((presetId) => {
                                const category = presentation.categories.find((c) => c.presetId === presetId);
                                if (!category) return null;
                                const globalIndex = presentation.categories.findIndex((c) => c.presetId === presetId);
                                return renderPresetCard(category, globalIndex);
                              })}
                            </div>
                            {suitSubGroupControls && (
                              <div
                                data-testid={`step1-suit-controls-${suitSubGroupControls.subGroupId}`}
                                className="mt-1 space-y-2.5 rounded-xl border border-heritage-gold/30 bg-heritage-cream/35 p-2.5"
                              >
                                <div>
                                  <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-heritage-green">
                                    Quick-Add Complete Set
                                  </p>
                                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                    {suitSubGroupControls.sets.map((suitSet) => {
                                      const allSelected = suitSet.presetIds.every(
                                        (presetId) =>
                                          presentation.categories.find((c) => c.presetId === presetId)?.selected,
                                      );
                                      let setTotalCents = 0;
                                      let allResolved = true;
                                      for (const presetId of suitSet.presetIds) {
                                        const cat = presentation.categories.find((c) => c.presetId === presetId);
                                        if (cat?.constructionPricing?.status === "resolved") {
                                          setTotalCents += cat.constructionPricing.totalPriceCents;
                                        } else {
                                          allResolved = false;
                                        }
                                      }
                                      const formattedSetTotal = allResolved
                                        ? formatGarmentTypeStepEuro(setTotalCents / 100)
                                        : "—";
                                      return (
                                        <button
                                          key={suitSet.id}
                                          type="button"
                                          aria-pressed={allSelected}
                                          aria-label={
                                            allSelected
                                              ? `${suitSet.label}: All pieces selected`
                                              : allResolved
                                                ? `Quick-add ${suitSet.label} for ${formattedSetTotal}`
                                                : `Quick-add ${suitSet.label}`
                                          }
                                          data-testid={`step1-suit-set-${suitSet.id}`}
                                          onClick={() => quickAddPresets(suitSet.presetIds)}
                                          className={`flex min-h-11 cursor-pointer flex-col justify-between rounded-xl border p-2.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold ${
                                            allSelected
                                              ? "border-heritage-green/50 bg-heritage-green/10 text-heritage-green shadow-xs"
                                              : "border-heritage-gold/40 bg-white hover:border-heritage-forest hover:shadow-sm"
                                          }`}
                                        >
                                          <div className="flex w-full items-center justify-between gap-1.5">
                                            <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-bold text-heritage-green">
                                              {allSelected ? (
                                                <>
                                                  <Check aria-hidden="true" size={14} className="shrink-0" />
                                                  <span className="truncate">{suitSet.label}</span>
                                                </>
                                              ) : (
                                                <span className="truncate">+ {suitSet.label}</span>
                                              )}
                                            </span>
                                            <span className="shrink-0 font-mono text-xs font-bold text-heritage-green">
                                              {formattedSetTotal}
                                            </span>
                                          </div>
                                          <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1">
                                            <span className="text-[11px] text-heritage-ink/65">{suitSet.summary}</span>
                                            {allSelected && (
                                              <span className="text-[10px] font-semibold text-heritage-green">
                                                All pieces selected
                                              </span>
                                            )}
                                          </div>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                                <div>
                                  <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-heritage-ink/70">
                                    Or toggle matching bottom piece
                                  </p>
                                  <div className="flex flex-wrap gap-1.5">
                                    {suitSubGroupControls.bottomPieceToggles.map((toggle) => {
                                      const bottomCat = presentation.categories.find(
                                        (c) => c.presetId === toggle.presetId,
                                      );
                                      if (!bottomCat) return null;
                                      const bottomSelected = bottomCat.selected;
                                      const bottomPrice =
                                        bottomCat.constructionPricing?.status === "resolved"
                                          ? formatGarmentTypeStepEuro(bottomCat.constructionPricing.totalPrice)
                                          : null;
                                      const showFitOnBottom =
                                        toggle.presetId === "female_suit_trouser";
                                      const buttonTestId =
                                        toggle.presetId === "female_suit_trouser"
                                          ? "step1-garment-select-female_suit_trouser"
                                          : `step1-suit-piece-${suitSubGroupControls.subGroupId}-${toggle.presetId}`;
                                      return (
                                        <button
                                          key={`${suitSubGroupControls.subGroupId}-${toggle.presetId}`}
                                          type="button"
                                          aria-pressed={bottomSelected}
                                          aria-label={
                                            bottomSelected
                                              ? `Deselect ${toggle.label} (${subGroup.title})`
                                              : `Select ${toggle.label} (${subGroup.title})`
                                          }
                                          data-testid={buttonTestId}
                                          onClick={() => togglePreset(toggle.presetId)}
                                          className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold ${
                                            bottomSelected
                                              ? "border-heritage-green bg-heritage-green text-heritage-cream shadow-xs"
                                              : "border-heritage-gold/45 bg-white text-heritage-green hover:border-heritage-forest hover:bg-heritage-cream/40"
                                          }`}
                                        >
                                          {bottomSelected && (
                                            <Check aria-hidden="true" size={13} className="shrink-0" />
                                          )}
                                          <span>
                                            {toggle.label}
                                            {showFitOnBottom && bottomSelected
                                              ? ` · ${activeFemaleSuitTrouserFitLabel}`
                                              : ""}
                                          </span>
                                          {bottomPrice && (
                                            <span
                                              className={`font-mono text-[11px] font-bold ${
                                                bottomSelected ? "text-heritage-cream/90" : "text-heritage-green"
                                              }`}
                                            >
                                              {bottomPrice}
                                            </span>
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                  {suitSubGroupControls.subGroupId === "female_suit" && (
                                    <div
                                      data-testid="step1-female-suit-trouser-fit-selector"
                                      className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-heritage-gold/30 bg-white/80 px-2.5 py-2"
                                    >
                                      <span className="text-[11px] font-semibold text-heritage-ink/75">
                                        Women&apos;s Trouser Fit
                                      </span>
                                      <div
                                        role="group"
                                        aria-label="Women's Suit Trouser Fit"
                                        className="inline-flex rounded-lg border border-heritage-gold/35 bg-heritage-cream/40 p-0.5"
                                      >
                                        {FEMALE_SUIT_TROUSER_FIT_OPTIONS.map((fitOption) => {
                                          const isFitSelected =
                                            activeFemaleSuitTrouserFit === fitOption.optionId;
                                          const fitTestSuffix =
                                            fitOption.optionId === "trouser_fit_slim" ? "slim" : "loose";
                                          return (
                                            <button
                                              key={fitOption.optionId}
                                              type="button"
                                              aria-pressed={isFitSelected}
                                              data-testid={`step1-female-suit-trouser-fit-${fitTestSuffix}`}
                                              onClick={() =>
                                                handleFemaleSuitTrouserFitSelect(fitOption.optionId)
                                              }
                                              className={`min-h-8 cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold ${
                                                isFitSelected
                                                  ? "bg-heritage-green text-heritage-cream shadow-xs"
                                                  : "text-heritage-green hover:bg-white"
                                              }`}
                                            >
                                              {fitOption.label}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="grid min-w-0 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                    {group.presetIds.map((presetId) => {
                      const category = presentation.categories.find((c) => c.presetId === presetId);
                      if (!category) return null;
                      const globalIndex = presentation.categories.findIndex((c) => c.presetId === presetId);
                      return renderPresetCard(category, globalIndex);
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </fieldset>

        <fieldset
          id={`${idPrefix}-audience`}
          data-step1-audience-needed={audienceNeeded ? "true" : undefined}
          className={
            audienceNeeded
              ? `mt-7 min-w-0 scroll-mt-24 rounded-2xl border border-heritage-gold bg-heritage-cream/50 px-4 pb-5 pt-4 ${STEP1_AUDIENCE_GUIDE_BEAM_CLASS}`
              : "mt-7 min-w-0 scroll-mt-24 border-t-0 pt-0 sm:border-t sm:border-heritage-gold/15 sm:pt-6"
          }
        >
          <legend
            className="float-left w-full font-serif text-lg font-bold text-heritage-green sm:float-none sm:w-auto"
          >
            Who is this design for?
          </legend>
          {audienceNeeded ? (
            <p className="clear-both mt-2 text-sm font-semibold leading-relaxed text-heritage-green">
              Still needed to continue to Fabric.
            </p>
          ) : null}
          <div
            className="clear-both mt-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3"
          >
            {DEMOGRAPHIC_OPTIONS.map((option, idx) => {
              const inputId = `${idPrefix}-demographic-${option.value}`;
              const selected = selectedDemographics.includes(option.value);
              return (
                <label
                  key={option.value}
                  htmlFor={inputId}
                  className={`flex min-h-[72px] min-w-0 cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 text-left sm:items-start sm:justify-start transition focus-within:ring-2 focus-within:ring-heritage-gold focus-within:ring-offset-2 ${
                    selected
                      ? "border-heritage-green bg-heritage-green/5 sm:border-heritage-gold sm:bg-heritage-cream/55"
                      : "border-heritage-gold/20 bg-white hover:border-heritage-gold/60"
                  }`}
                >
                  <input
                    id={inputId}
                    type="checkbox"
                    value={option.value}
                    checked={selected}
                    onChange={(event) =>
                      handleDemographicChange(option.value, event)
                    }
                    className="order-2 h-5 w-5 shrink-0 accent-heritage-green sm:order-1 sm:mt-0.5"
                    data-hand-guide-target={
                      selectedDemographics.length === 0 && idx === 0
                        ? "garment-type-audience"
                        : undefined
                    }
                  />
                  <span className="order-1 min-w-0 flex-1 text-left sm:order-2">
                    <span className="block break-words font-bold text-heritage-green">
                      {option.label}
                    </span>
                    <span className="mt-1 block break-words text-[11px] leading-relaxed text-heritage-ink/60">
                      {option.description}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
          {(() => {
            const demographicMismatch = resolveStep1DemographicMismatch(
              presentation.selectedGarmentTypes,
              selectedDemographics,
            );
            if (!demographicMismatch) return null;
            return (
              <div
                role="status"
                data-testid="step1-demographic-mismatch-warning"
                className="mt-4 flex min-w-0 items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950"
              >
                <AlertCircle
                  aria-hidden="true"
                  size={16}
                  className="mt-0.5 shrink-0 text-amber-700"
                />
                <div className="min-w-0 flex-1 space-y-2.5">
                  <p className="break-words font-medium">{demographicMismatch.message}</p>
                  <div className="flex flex-wrap gap-2">
                    {demographicMismatch.hasUnisexGarments ? (
                      <button
                        type="button"
                        data-testid="step1-demographic-add-female"
                        onClick={() =>
                          onDemographicsChange(
                            updateGarmentTypeDemographics(
                              selectedDemographics,
                              "female",
                              true,
                            ),
                          )
                        }
                        className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-xl border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 transition hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-green focus-visible:ring-offset-2"
                      >
                        Add Female
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid="step1-demographic-switch-female"
                        onClick={() => onDemographicsChange(["female"])}
                        className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-xl border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 transition hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-green focus-visible:ring-offset-2"
                      >
                        Switch to Female
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid="step1-demographic-switch-unisex"
                      onClick={() => onDemographicsChange(["unisex"])}
                      className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-xl border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 transition hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-green focus-visible:ring-offset-2"
                    >
                      Switch to Unisex / Family
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </fieldset>
        {showInlineContinue && (
          <div
            data-testid="future-garment-type-continue-action"
            className="mt-6"
          >
            <DesignStudioStepActions
              slot="footer"
              variant="step1-unlocked-footer"
              backDisabled
              forward={{
                destination: "Fabric",
                onClick: onContinue,
                disabled: continueDisabled,
                ariaLabel: "Continue to Fabric",
                className: `${studioStep1GoldContinueClass} ${STEP1_CONTINUE_ENTRANCE_CLASS} ${STUDIO_CONTINUE_RING_BLINK_CLASS}`,
              }}
            />
          </div>
        )}
      </div>

      <div data-studio-step-sidebar="true" className={DESIGN_STUDIO_STEP_SIDEBAR_CLASS}>
        {orderSummary ? (
          orderSummary
        ) : (
        <aside className="min-w-0" aria-label="Order Summary">
        <div className="min-w-0 rounded-3xl border border-heritage-gold/25 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex min-w-0 items-center gap-2 border-b border-gray-100 pb-3">
            <UsersRound aria-hidden="true" size={18} className="shrink-0 text-heritage-gold" />
            <h3 className="min-w-0 break-words font-serif text-lg font-bold uppercase tracking-wide text-heritage-green">
              Order Summary
            </h3>
          </div>

          <div className="mt-4 min-w-0 space-y-3 text-sm">
            {presentation.constructionPricing.length === 0 ? (
              <p className="rounded-xl border border-dashed border-heritage-gold/30 bg-heritage-cream/25 p-3 text-xs leading-relaxed text-heritage-ink/60">
                Select garment types to view their construction pricing.
              </p>
            ) : (
              presentation.constructionPricing.map((pricing, index) => {
                  const garmentType = pricing.garmentType as Exclude<
                    FabricGarmentType,
                    "other"
                  >;
                  const activePreset = findStep1CardPresetForResolution(
                    garmentType,
                    pricing,
                  );
                  const summaryLabel =
                    activePreset?.label ?? getGarmentTypeStepLabel(garmentType);
                  const plainDescription =
                    getStep1GarmentPlainDescription(garmentType);
                  return (
                    <div
                      key={`${activePreset?.id ?? pricing.garmentType}-${index}`}
                      className="flex min-w-0 items-start justify-between gap-3 text-heritage-ink/70"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="break-words">
                          {summaryLabel}
                        </p>
                        {plainDescription ? (
                          <p
                            data-testid={`step1-summary-description-${garmentType}`}
                            className="mt-0.5 break-words text-[11px] leading-snug text-heritage-ink/60"
                          >
                            {plainDescription}
                          </p>
                        ) : null}
                      </div>
                      {pricing?.status === "resolved" ? (
                        <span className="shrink-0 font-mono font-bold text-heritage-green">
                          {formatGarmentTypeStepEuro(pricing.totalPrice)}
                        </span>
                      ) : (
                        <span className="flex min-w-0 items-center gap-1 text-xs font-semibold text-amber-800">
                          <AlertCircle aria-hidden="true" size={13} className="shrink-0" />
                          <span className="break-words">Pricing review required</span>
                        </span>
                      )}
                    </div>
                  );
                })
            )}
          </div>

          <div className="mt-5 border-t border-heritage-gold/20 pt-4">
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 font-serif text-base font-bold text-heritage-green">
              <span className="min-w-0 break-words">Garment Construction Subtotal</span>
              <span className="shrink-0 font-mono">
                {presentation.constructionSubtotalCents > 0
                  ? formatGarmentTypeStepEuro(
                      presentation.constructionSubtotalCents / 100,
                    )
                  : hasUnresolvedConstructionPricing
                    ? "Pricing review required"
                    : formatGarmentTypeStepEuro(0)}
              </span>
            </div>
            <p className="mt-3 break-words text-[11px] leading-relaxed text-heritage-ink/60">
              Fabric, tax, shipping, and other selected options will be added in later steps.
            </p>
          </div>

          {hasUnresolvedConstructionPricing && (
            <div className="mt-4 flex min-w-0 items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
              <AlertCircle aria-hidden="true" size={16} className="mt-0.5 shrink-0" />
              <span className="min-w-0 break-words">
                One or more garment construction prices need administrator review before this order can continue.
              </span>
            </div>
          )}

          {statusMessage && (
            <div
              role="status"
              className="mt-4 rounded-xl border border-heritage-gold/25 bg-heritage-cream/35 p-3 text-xs leading-relaxed text-heritage-ink/70"
            >
              {statusMessage}
            </div>
          )}

          {presentation.constructionPricing.length > 0 &&
            presentation.constructionPricing.every(
              (resolution) => resolution.status === "resolved",
            ) && (
              <div className="mt-4 flex min-w-0 items-center gap-2 text-xs font-semibold text-emerald-700">
                <CheckCircle2 aria-hidden="true" size={16} className="shrink-0" />
                <span className="min-w-0 break-words">Construction prices are ready.</span>
              </div>
            )}
        </div>
        </aside>
        )}
      </div>
    </section>
  );
};
