/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type DesignStyleSleeveOption =
  | "sleeveless"
  | "short_sleeve"
  | "mid_sleeve"
  | "long_sleeve";

export interface NamedMeasurementProfile {
  id: string;
  name: string;
  createdAt: string;
  measurements: Measurements;
}

export interface BiometricConsent {
  status: "accepted" | "declined";
  timestamp: string;
  gdprVersion: string;
  userAgent?: string;
}

export interface Customer {
  ownerUid?: string;
  canonicalEmail?: string;
  name: string;
  email: string;
  phone: string;
  location?: string; // e.g. "Eindhoven" or similar
  role?: string;
  passcode?: string;
  orderStatus?: string;
  method?: "email" | "gmail" | "phone";
  measurementProfile?: Measurements;
  measurementProfiles?: NamedMeasurementProfile[]; // structured sub-collection under profile
  biometricConsent?: BiometricConsent;
}

export type CustomDetailDemographic = "male" | "female" | "unisex";

export type CustomDetailGarmentGroup =
  | "shirt"
  | "dress"
  | "neck"
  | "standard_shorts"
  | "bum_shorts"
  | "trousers"
  | "skirt"
  | "suit_jacket"
  | "waistcoat"
  | "crop_blazer"
  | "personalized";

export type CustomDetailSelectionGroup =
  | "additional_physical_garment"
  | "shirt_construction"
  | "shirt_pockets"
  | "dress_construction"
  | "dress_pockets"
  | "neck_design"
  | "standard_shorts_fastening"
  | "standard_shorts_pockets"
  | "bum_shorts_fastening"
  | "bum_shorts_pockets"
  | "trouser_fastening"
  | "trouser_fit"
  | "trouser_pockets"
  | "skirt_length"
  | "skirt_pockets"
  | "suit_jacket_construction"
  | "suit_jacket_lapel"
  | "suit_jacket_vents"
  | "suit_jacket_pockets"
  | "suit_jacket_lining"
  | "waistcoat_construction"
  | "waistcoat_pockets"
  | "crop_blazer_construction"
  | "shirt_additional"
  | "dress_additional"
  | "neck_additional"
  | "trouser_additional"
  | "standard_shorts_additional"
  | "bum_shorts_additional"
  | "skirt_additional"
  | "personalized_additional";

export interface CustomDetailOption {
  id: string;
  label: string;
  description: string;
  garmentGroup: CustomDetailGarmentGroup;
  selectionGroup: CustomDetailSelectionGroup;
  priceCents: number;
  eligibleDemographics: CustomDetailDemographic[];
  displayOrder: number;
  required: boolean;
  active: boolean;
  allowMultiple: boolean;
  informational?: boolean;
  requiresEvaluation?: boolean;
  fabricCapacityGarmentSpec?: FabricCapacityGarmentSpec;
  createdAt: string;
  updatedAt: string;
}

export interface CustomDetailConfig {
  representedGenders: Array<"male" | "female">;
  featuresMaleAndFemale: boolean;
  supportedGarmentGroups: CustomDetailGarmentGroup[];
  requiredSelectionGroups: CustomDetailSelectionGroup[];
  enabled: boolean;
}

export interface CustomDetailGarmentContext {
  type?: string;
  code?: string;
  composition?: string;
  lowerGarmentType?: "trousers" | "skirt";
}

export interface ConstructionDetail {
  code: string;
  type: string;
  price: number;
  discountPrice?: number;
}

export type StyleApplicabilityMode = "exact_only" | "adaptable";

/**
 * Explicit Design Style applicability. Distinct from fabricCapacityComposition,
 * which remains the original/displayed catalogue composition.
 *
 * Missing metadata is treated as mode "exact_only".
 */
export interface StyleApplicability {
  mode: StyleApplicabilityMode;
  garmentTypes?: CanonicalPhysicalGarmentType[];
  demographics?: CustomDetailDemographic[];
}

export interface DesignStyleCategory {
  id: string;
  name: string;
  displayOrder: number;
  enabled: boolean;
  description?: string;
}

export interface StyleCategory {
  id: string;
  name: string;
  description: string;
  gender: "male" | "female" | "unisex" | "couple" | "family";
  outfitType?: string;
  garmentComposition?: string;
  fabricCategory?: string;
  categoryIds?: string[];
  designCategories?: string[]; // Read-only legacy mirror of assigned category names.
  options: string[]; // specific sub-styles
  image?: string;
  detectedColors?: {
    main: string;
    secondary: string;
  };
  constructionDetails?: ConstructionDetail[];
  customDetailConfig?: CustomDetailConfig;

  // New metadata fields
  targetDemographic?: "male" | "female" | "unisex";
  featuresMaleAndFemale?: boolean;
  garmentCompositionList?: string[];
  supportedGarmentDetails?: any;

  // Premium features
  hasMonogram?: boolean;
  hasEmbroidery?: boolean;
  hasMonogramTrimming?: boolean;
  hasLining?: boolean;
  hasNet?: boolean;
  monogramCuffEligible?: boolean;
  embroideryProminence?: "standard" | "heavy";
  includedDesignFeatures?: {
    hasMonogram?: boolean;
    hasEmbroidery?: boolean;
    hasMonogramTrimming?: boolean;
    hasLining?: boolean;
    hasNet?: boolean;
  };
  
  defaultGarmentDetails?: DesignSelections;
  fabricCapacityComposition?: FabricCapacityGarmentSpec[];
  /**
   * Optional explicit mapping of which Step 1 garments/demographics this
   * catalogue design may be adapted to. Never inferred from composition,
   * outfitType, image, or display labels.
   */
  styleApplicability?: StyleApplicability;
  /**
   * Admin-only. True when this design's photograph shows a person wearing
   * the style, so AI Try-on may offer that photo as the wearer. Missing
   * means false.
   */
  showsWearer?: boolean;

  /**
   * Optional sleeve style for this design. Used as an informational badge
   * on the design's photo in Step 3 Design Studio and Step 5 Additional
   * Garment popup. Does not affect construction pricing.
   */
  sleeveOption?: DesignStyleSleeveOption;
}

/** Internal half-fabric integers: 1 = 1/2 customer-facing unit, 2 = 1 customer-facing unit. */
export type FabricUnitCount = 1 | 2;

export type FabricGarmentType =
 | "shirt"
 | "trouser"
 | "skirt"
 | "long_skirt"
 | "standard_shorts"
 | "bum_shorts"
 | "dress"
 | "kaftan"
 | "full_length_gown"
 | "agbada"
 | "suit_jacket"
 | "waistcoat"
 | "crop_blazer"
  | "other";

export type CanonicalPhysicalGarmentType = Exclude<
  FabricGarmentType,
  "other"
>;

export interface GarmentConstructionPriceComponent {
  componentKey: string;
  optionId: string;
  selectionGroup: CustomDetailSelectionGroup;
  priceCents: number;
  price: number;
}

export interface ResolvedGarmentConstructionPricing {
  status: "resolved";
  garmentType: CanonicalPhysicalGarmentType;
  components: GarmentConstructionPriceComponent[];
  totalPriceCents: number;
  totalPrice: number;
}

export type GarmentConstructionPricingFailureCode =
  | "unsupported_garment"
  | "missing_construction_configuration"
  | "missing_catalog_option";

export interface UnresolvedGarmentConstructionPricing {
  status: "unresolved";
  garmentType: FabricGarmentType;
  code: GarmentConstructionPricingFailureCode;
  selectionGroup?: CustomDetailSelectionGroup;
  expectedOptionId?: string;
}

export type GarmentConstructionPricingResolution =
  | ResolvedGarmentConstructionPricing
  | UnresolvedGarmentConstructionPricing;

export interface GarmentTypeAudienceSelectionV1 {
  schemaVersion: 1;
  demographics: CustomDetailDemographic[];
}

export interface PhysicalGarmentOccurrenceIdentityStateV1 {
  schemaVersion: 1;
  nextGeneration: number;
  activeGenerationByGarmentKey: Record<string, number>;
}

export type Step1GarmentCardPresetId =
  | "shirt_short_sleeve"
  | "shirt_long_sleeve"
  | "kaftan_short_sleeve"
  | "kaftan_long_sleeve"
  | "dress_sleeveless"
  | "dress_short_sleeve"
  | "dress_mid_sleeve"
  | "dress_long_sleeve"
  | "full_length_gown_sleeveless"
  | "full_length_gown_short_sleeve"
  | "full_length_gown_mid_sleeve"
  | "full_length_gown_long_sleeve"
  | "skirt"
  | "long_skirt"
  | "trouser"
  | "standard_shorts"
  | "bum_shorts"
  | "male_suit_jacket"
  | "male_waistcoat"
  | "female_suit_jacket"
  | "female_crop_blazer";

export interface GarmentTypeStepSelection {
  garmentTypes: CanonicalPhysicalGarmentType[];
  /**
   * Ordered selected Step 1 preset IDs when preset-level / multi-sleeve selection
   * is active. Omitted on legacy single-sleeve-per-type drafts so they hydrate
   * identically via `garmentTypes` + `constructionByGarment`.
   */
  selectedPresetIds?: Step1GarmentCardPresetId[];
  /**
   * Authoritative construction resolution keyed by Step 1 preset ID when
   * `selectedPresetIds` is active.
   */
  constructionByPresetId?: Partial<
    Record<Step1GarmentCardPresetId, GarmentConstructionPricingResolution>
  >;
  /**
   * Records which preset claimed `base:<garmentType>` when a non-primary sleeve
   * preset became the first occurrence for that garment type (or migrated from a
   * legacy draft), keeping sibling `base:preset:<presetId>` keys stable across
   * add, deselection, mid-process removal, and reload.
   */
  basePresetByGarment?: Partial<
    Record<CanonicalPhysicalGarmentType, Step1GarmentCardPresetId>
  >;
  audienceSelection?: GarmentTypeAudienceSelectionV1;
  physicalOccurrenceIdentityState?: PhysicalGarmentOccurrenceIdentityStateV1;
  /** Compatibility projection for downstream rules that still consume one value. */
  demographic: CustomDetailDemographic | null;
  constructionByGarment: Partial<
    Record<
      CanonicalPhysicalGarmentType,
      GarmentConstructionPricingResolution
    >
  >;
}

export type GarmentConstructionSelectionMode =
  | "legacy_custom_details"
  | "garment_type_locked";

export type FabricGarmentRole = "main" | "additional";

export type AdditionalGarmentDependencyStatus = "valid" | "orphaned";

export type AdditionalGarmentEligibilityRule =
  | "same_type"
  | "demographic_policy"
  | "catalog_all";

export interface FabricCapacityGarmentSpec {
 key: string;
 garmentType: FabricGarmentType;
 fabricUnits: FabricUnitCount;
 lowerGarmentType?: "trousers" | "skirt";
}

export interface FabricGarmentInputAssignment {
  id?: string;
  code: string;
  lowerGarmentType?: "trousers" | "skirt";
  garmentSpec?: FabricCapacityGarmentSpec;
  sourceRole?: FabricGarmentRole;
  mainGarmentKey?: string;
  mainGarmentType?: FabricGarmentType;
  eligibilityRule?: AdditionalGarmentEligibilityRule;
  dependencyStatus?: AdditionalGarmentDependencyStatus;
}

export interface FabricGarmentAssignment {
 garmentKey: string;
 code: string;
 garmentType: FabricGarmentType;
 fabricUnits: FabricUnitCount;
  lowerGarmentType?: "trousers" | "skirt";
  garmentSpec?: FabricCapacityGarmentSpec;
  sourceRole?: FabricGarmentRole;
  mainGarmentKey?: string;
  mainGarmentType?: FabricGarmentType;
  eligibilityRule?: AdditionalGarmentEligibilityRule;
  dependencyStatus?: AdditionalGarmentDependencyStatus;
}

export interface FabricAllocation {
 allocationId: string;
 fabricCode: string;
 garmentAssignments: FabricGarmentAssignment[];
}

export interface FabricAllocationState {
 fabricAllocations: FabricAllocation[];
 activeAllocationId: string | null;
 pendingFabricGarment: FabricGarmentAssignment | null;
 awaitingFabricForPendingGarment: boolean;
}

export type FabricCapacityResolution =
 | { status: "resolved"; garments: FabricGarmentAssignment[]; totalUnits: number }
 | {
     status: "unclassified";
     reason: string;
     garmentCode?: string;
     allocationId?: string;
   }
 | {
     status: "capacity_exceeded";
     allocationId: string;
     usedUnitsBeforeAttempt: number;
     attemptedUnits: number;
     maxUnits: number;
     attemptedGarment: FabricGarmentAssignment;
   };

export interface Fabric {
  id?: string;
  code: string;
  name: string;
  description: string;
  color: string;
  colorHex: string;
  priceMultiplier: number; // e.g. 1.0, 1.2
  stockStatus: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK" | "HIDDEN";

  // Database suggested fields
  category?:
    | "HiTarget Ankara"
    | "Hollandis Ankara"
    | "Kampala"
    | "Aso-Oke"
    | "Adire"
    | "Isiagu (Akwa-Oche)"
    | "Lace"
    | string; // keep string for compatibility, though we'll strictly type the literals
  image?: string;
  width?: string;
  price?: number;
  stock?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface Design {
  designCode: string;
  styleCategory: string;
  garmentType: string;
  image: string;
  description: string;
}

export interface DesignSelections {
  // Old fields for backward compat
  collar?: string;
  embroidery?: string;
  sleeve?: string;
  pocket?: string;
  additionalCap?: boolean;
  hemFinish?: string;
  hasLining?: boolean;
  optionalAccessories?: string[];

  // Premium features
  hasMonogram?: boolean;
  hasEmbroidery?: boolean;
  hasMonogramTrimming?: boolean;
  /** @deprecated Prefer decorativeFeaturesByGarmentKey for Future Design Studio. */
  decorativeFeatures?: DecorativeFeature[];
  /** @deprecated Prefer monogramPlacementByGarmentKey for Future Design Studio. */
  monogramPlacement?: MonogramPlacement;
  /** @deprecated Prefer monogramTextByGarmentKey for Future Design Studio. */
  monogramText?: string;
  /** Per-garment embroidery/monogram selections (parent garment keys). */
  decorativeFeaturesByGarmentKey?: Record<string, DecorativeFeature[]>;
  /** Per-garment monogram placement when Name Monogram is selected for that garment. */
  monogramPlacementByGarmentKey?: Record<string, MonogramPlacement>;
  /** Per-garment embroidered name when Name Monogram is selected for that garment. */
  monogramTextByGarmentKey?: Record<string, string>;

  // New detailed garment fields
  customDetails?: Partial<
    Record<CustomDetailSelectionGroup, string | string[]>
  >;
  customDetailSnapshots?: CustomDetailSelectionSnapshot[];
  garmentScopedCustomDetails?: GarmentScopedCustomDetailsStateV1;
  garmentScopedCustomDetailInputs?: GarmentScopedCustomDetailInputsV1;
  additionalGarmentConstructions?: AdditionalGarmentConstructionStateV1;
  topLength?: string;
  topPocket?: string;
  dressLength?: string;
  dressPocket?: string;
  sleeveLength?: string;
  trouserFastening?: string;
  trouserPocket?: string;
  shortFastening?: string;
  shortPocket?: string;
  skirtLength?: string;
  skirtPocket?: string;
  embroideryDesign?: string;
  accessories?: string[];
  lowerGarmentType?: "trousers" | "skirt";
  priceCode?: string;
}

export type DecorativeFeature =
  | "Name Monogram"
  | "Embroidery"
  | "Monogram Trimming"
  | "Lining"
  | "Net";

export type MonogramPlacement =
  | "left_chest"
  | "right_chest"
  | "cuff"
  | "neckline"
  | "upper_back"
  | "hem";

export interface CustomDetailSelectionSnapshot {
  optionId: string;
  label: string;
  description: string;
  garmentGroup: CustomDetailGarmentGroup;
  selectionGroup: CustomDetailSelectionGroup;
  priceCents: number;
  informational?: boolean;
  requiresEvaluation?: boolean;
}

export interface AdditionalGarmentConstructionStateV1 {
  schemaVersion: 1;
  byGarmentKey: Record<string, GarmentConstructionPricingResolution>;
}

export type CustomDetailOptionId = string;

export type GarmentScopedCustomDetailSelection =
  | CustomDetailOptionId
  | CustomDetailOptionId[];

export interface GarmentScopedCustomDetailSnapshot
  extends CustomDetailSelectionSnapshot {
  garmentKey: string;
}

export interface GarmentScopedCustomDetailsStateV1 {
  schemaVersion: 1;
  selectionsByGarmentKey: Record<
    string,
    Partial<
      Record<CustomDetailSelectionGroup, GarmentScopedCustomDetailSelection>
    >
  >;
  snapshotsByGarmentKey: Record<
    string,
    Partial<
      Record<CustomDetailSelectionGroup, GarmentScopedCustomDetailSnapshot[]>
    >
  >;
}

/**
 * Future-only customer-authored text for garment-scoped Custom Details.
 * V1 selection state remains unchanged so existing drafts retain their schema.
 */
export interface GarmentScopedCustomDetailInputsV1 {
  schemaVersion: 1;
  textByGarmentKey: Record<
    string,
    Partial<
      Record<
        CustomDetailSelectionGroup,
        Record<CustomDetailOptionId, string>
      >
    >
  >;
}

export type AiTryOnWorkflowStatus =
  | "not_started"
  | "awaiting_input"
  | "ready"
  | "processing"
  | "completed"
  | "failed"
  | "skipped"
  | "stale"
  | "unavailable";

export type AiTryOnFailureCode =
  | "interrupted"
  | "provider_unavailable"
  | "provider_rejected"
  | "processing_failed";

export interface AiTryOnResumableJobReference {
  kind: "resumable_job";
  jobId: string;
}

export interface AiTryOnVerifiedPrivateResultReference {
  kind: "verified_private_try_on_result";
  assetId: string;
  ownerBindingId: string;
}

export interface AiTryOnWorkflowFailure {
  code: AiTryOnFailureCode;
  retryable: boolean;
}

/** Future-only state. It deliberately stores no image bytes, URLs, or provider payloads. */
export interface AiTryOnWorkflowStateV1 {
  schemaVersion: 1;
  status: AiTryOnWorkflowStatus;
  inputFingerprint: string | null;
  jobReference?: AiTryOnResumableJobReference;
  resultReference?: AiTryOnVerifiedPrivateResultReference;
  failure?: AiTryOnWorkflowFailure;
  /**
   * Set only when the step was passed with "Continue while we make your
   * preview" (a preview was still generating). The customer did NOT choose
   * to go without AI Try-on, so the step never says they did.
   */
  skipOrigin?: "continued_while_generating";
}

export interface IndividualShippingSnapshot {
  routeId: "LAGOS_EINDHOVEN";
  pricingVersion: string;
  origin: "Lagos";
  destination: "Eindhoven";
  garmentPieceCount: number;
  estimatedWeightKg: number;
  weightBand: "0 - 2 kg" | ">2 - 5 kg" | ">5 - 10 kg" | ">10 - 20 kg" | ">20 kg";
  priceEur: number;
  priceNgn: number;
  exchangeRateNgnPerEur: number;
  /** ceil(garment rows / 10). A set is one garment row. */
  blockCount?: number;
  garmentsPerBlock?: number;
  coveredWeightKg?: number;
}

export interface BatchShippingSnapshot {
  routeId: "LAGOS_EINDHOVEN_BATCH";
  pricingVersion: string;
  rateModel?: "FLAT_PER_GARMENT";
  origin: "Lagos";
  destination: "Eindhoven";
  batchId: string;
  batchName: string;
  plannedGarmentCapacity: number;
  capacityBand:
    | "1 - 4 garments"
    | "5 - 10 garments"
    | "11 - 20 garments"
    | "21 - 40 garments"
    | "41+ garments"
    | "10+ garments";
  minimumBatchGarments?: number;
  allowsSplitShipments?: boolean;
  garmentPieceCount: number;
  exactRateEurPerGarment: number;
  rateNgnPerGarment: number;
  priceEur: number;
  priceNgn: number;
  exchangeRateNgnPerEur: number;
}

export type DeliveryMethod = "PICKUP" | "DELIVERY";

export type FinalMileDestinationZone =
  | "EINDHOVEN"
  | "NETHERLANDS_OTHER"
  | "EUROPE"
  | "NORTH_AMERICA"
  | "SOUTH_AMERICA"
  | "AFRICA"
  | "ASIA";

export type FinalMileWeightBand =
  | "0 - 2 kg"
  | ">2 - 5 kg"
  | ">5 - 10 kg"
  | ">10 - 20 kg"
  | ">20 kg";

export type ShippingQuoteStatus =
  | "READY"
  | "DESTINATION_REQUIRED"
  | "MANUAL_QUOTE_REQUIRED";

export type FinalMileWeightSource =
  | "ACTUAL_WEIGHT"
  | "GARMENT_COUNT_ESTIMATE";

export interface DeliveryAddress {
  addressLine1: string;
  addressLine2?: string;
  city: string;
  stateRegion?: string;
  postalCode: string;
  countryCode: string;
}

export type FutureShippingFulfilmentSelection =
  | "eindhoven_pickup"
  | "destination_delivery";

export type FutureShippingDestinationZone =
  | "EINDHOVEN"
  | "NETHERLANDS_OTHER"
  | "EUROPE"
  | "NORTH_AMERICA"
  | "SOUTH_AMERICA"
  | "AFRICA"
  | "ASIA";

export interface FutureShippingCustomerInformationV1 {
  fullName: string;
  phone: string;
  email: string;
  deliveryAddress: DeliveryAddress;
  comment: string;
}

export type FutureShippingWeightTier =
  | "0_2"
  | "2_5"
  | "5_10"
  | "10_20"
  | "over_20";

export type FutureShippingDestinationZoneSource = "iso_resolved" | null;

export type FutureShippingDestinationSelectionMode =
  | "supported_country"
  | "other_destination";

/** Stores tariff identity only. Current configuration remains price authority. */
export interface FutureShippingQuoteReferenceV1 {
  tariffVersion: string;
  ruleId: string;
  ruleFingerprint: string;
  inputFingerprint: string;
  garmentCount: number;
  weightKg: number;
  weightTier: FutureShippingWeightTier | null;
  destinationZoneId: FutureShippingDestinationZone | null;
  quoteRequired: boolean;
}

export interface FutureShippingStateV1 {
  schemaVersion: 1;
  fulfilmentMethod: FutureShippingFulfilmentSelection | null;
  destinationSelectionMode: FutureShippingDestinationSelectionMode | null;
  otherDestinationCountry: string;
  /** Snapshotted Admin default pickup venue when fulfilment is Eindhoven pickup; empty otherwise. */
  pickupLocation: string;
  customerInformation: FutureShippingCustomerInformationV1;
  destinationZoneId: FutureShippingDestinationZone | null;
  destinationZoneSource: FutureShippingDestinationZoneSource;
  quoteReference: FutureShippingQuoteReferenceV1 | null;
}

export interface DeliverySelection {
  method: DeliveryMethod;
  pickupLocation?: string;
  pickupWindow?: string;
  address?: DeliveryAddress;
  // Trusted fulfillment data can override the garment-count estimate.
  actualParcelWeightKg?: number;
}

export interface FinalMileShippingSnapshot {
  routeId: "EINDHOVEN_DESTINATION";
  pricingVersion: string;
  shipmentGroupId: string;
  arrivalGroupKey: string;
  status: ShippingQuoteStatus;
  method: DeliveryMethod | null;
  zone: FinalMileDestinationZone | null;
  zoneLabel: string;
  address?: DeliveryAddress;
  pickupLocation?: string;
  pickupWindow?: string;
  garmentPieceCount: number;
  weightSource: FinalMileWeightSource | null;
  actualParcelWeightKg?: number;
  weightBand: FinalMileWeightBand | null;
  priceEur: number | null;
  manualQuoteReason?: string;
}

export interface ShippingBreakdownSnapshot {
  lagosToEindhovenShipping: number;
  eindhovenToDestinationShipping: number | null;
  totalShipping: number | null;
  status: ShippingQuoteStatus;
}

export type CartShippingReviewStatus =
  | "CURRENT"
  | "CONFIRMATION_REQUIRED"
  | "REVIEW_REQUIRED";

export interface CartShippingSnapshot {
  pricingVersion: string;
  repricedAt: string;
  sourceFingerprint: string;
  status: CartShippingReviewStatus;
  garmentPieceCount: number | null;
  lagosToEindhovenShipping: number | null;
  eindhovenToDestinationShipping: number | null;
  totalShipping: number | null;
  previousShippingTotal?: number;
  updatedShippingTotal?: number;
  confirmedAt?: string;
  reviewReason?: string;
}

export type CartPricingReviewStatus =
  | "CURRENT"
  | "CONFIRMATION_REQUIRED";

export interface CartPricingReview {
  pricingVersion: string;
  repricedAt: string;
  sourceFingerprint: string;
  status: CartPricingReviewStatus;
  previousGarmentSubtotal: number;
  updatedGarmentSubtotal: number;
  confirmedAt?: string;
}

export interface GarmentSelection {
  type: string; // e.g., "Shirt Only", "Shirt + Trouser", "Complete Set", "Gown Only"
  totalPrice: number;
  preTaxDesignSubtotal?: number;
  taxPercentage?: number;
  taxAmount?: number;
  taxInclusiveDesignSubtotal?: number;
  selectedDesignPrice?: number;
  clothingPrice?: number;
  includesFabricAndSewing?: boolean;
  includedFabricPrice?: number;
  includedSewingCost?: number;
  fabricSewingCost?: number;
  constructionSewingCost?: number;
  fabricPrice?: number;
  constructionUpgradesPrice?: number;
  customDetailsPrice?: number;
  monogramPrice?: number;
  traditionalAccessoriesPrice?: number;
  individualShipping?: IndividualShippingSnapshot;
  batchShipping?: BatchShippingSnapshot;
  // Read-only compatibility for carts created before the shipping-rate engine.
  courierSurcharge?: number;
  checkoutTotal?: number;
}

export interface Measurements {
  // Input parameters for AI Estimation
  height: number; // cm
  weight: number; // kg
  age: number;
  bodyBuild: "Slim" | "Average" | "Muscular" | "Broad";
  fitPreference: "Slim/Executive" | "Standard" | "Relaxed";

  // Specific tailored dimensions
  neck: number; // inches or cm
  shoulder: number; // inches or cm
  chest: number; // inches or cm
  waist: number; // inches or cm
  hip: number; // inches or cm
  sleeve: number; // inches or cm
  trouserLength: number; // inches or cm

  isAiEstimated: boolean;

  // Selected unit of measurement
  unit?: "inch" | "cm";

  // Shirt/Dress Advanced Measurements (G, L, B)
  head?: number;
  ankleCircumference?: number;
  shirtLengthStandard?: number;
  shirtLengthLong?: number;
  bicep?: number;
  elbow?: number;
  armHole?: number;
  underBorst?: number; // Ladies only
  hipCircumference?: number; // Ladies only
  squareNeckLength?: number; // Ladies only
  squareNeckWidth?: number; // Ladies only
  shoulderToUnderBorst?: number; // Ladies only

  // Pants/Shorts Advanced Measurements (G, L, B)
  trouserWaist?: number;
  trouserHip?: number;
  trouserThigh?: number;
  trouserKnee?: number;
  trouserAnkleHorizontal?: number;
  trouserAnkleDiagonal?: number;
  trouserWaistToHip?: number;
  trouserCrotchDepth?: number;
  trouserWaistToKnee?: number;
  trouserWaistToAnkle?: number;
  trouserWaistToFloor?: number;

  // Heights for Estimations (Optional)
  heightHeadToShoulder?: number;
  heightShoulderToWaist?: number;
  heightHeadToWaist?: number;
  heightWaistToFloor?: number;
}

export interface Showpiece {
  id: string;
  title: string;
  category: "male" | "female" | "fabric";
  styleId: string;
  fabricCode: string;
  styleName: string;
  fabricName: string;
  colorHex: string;
  description: string;
  image?: string;
  tag: string;
}

export interface PaymentDetails {
  subtotal: number;
  deposit: number; // 50%
  remaining: number; // 50%
  method: string;
  date: string;
  isPaid: boolean;
  paymentMethod?: "iDEAL" | "Stripe";
  idealBank?: string;
  transactionId?: string;
  secondPaymentStatus?: "unpaid" | "pending" | "paid";
  secondPaymentMethod?: "iDEAL" | "Stripe";
  secondPaymentDate?: string;
  secondTransactionId?: string;
  lockerPasscode?: string;
}

export interface ShipmentTracking {
  trackingId: string;
  status: string;
  currentStage: number; // 1 to 6 (1: Deposit Paid, 2: Measurements Approved, 3: Sewing, 4: Quality Control, 5: Shipment, 6: Delivered)
  estimatedDeliveryDate: string;
}

export interface MasterOrder {
  ownerUid?: string;
  customer: Customer;
  /** Legacy catalogue orders retain the full style snapshot. */
  style?: StyleCategory;
  /**
   * Durable source identity for catalogue and customer-uploaded designs.
   * Uploaded draft images are deliberately not represented as immutable order
   * images until the trusted ownership/copy phase exists.
   */
  orderDesignSource?: StoredOrderDesignSource;
  fabric: Fabric;
  design: DesignSelections;
  garment: GarmentSelection;
  measurements: Measurements;
  payment: PaymentDetails;
  shipment: ShipmentTracking;
  specialInstructions: string;
  notesAboutLeftoverFabric: string; // "Return leftover fabric" or "Donate to community"
  batchType?: "community" | "alone" | "personalized" | "actual";
  batchName?: string;
  customGroupCode?: string;
  checkoutId?: string;
  deliverySelection?: DeliverySelection;
  finalMileShipping?: FinalMileShippingSnapshot;
  shippingBreakdown?: ShippingBreakdownSnapshot;
  fabricAllocations?: FabricAllocation[];
}

export interface HistoricalOrder {
  id: string;
  date: string;
  styleName: string;
  garmentType: string;
  fabricName: string;
  fabricCode: string;
  amount: number;
  status: "Delivered" | "In Progress" | "Cancelled";
  trackingId: string;
}

export interface CartItem {
  id: string;
  customer: Customer;
  /** Present for catalogue items and legacy carts; never faked for uploads. */
  style?: StyleCategory;
  /** Durable, JSON-safe design identity independent of the mutable Studio draft. */
  cartDesignSource?: CartDesignSource;
  /** Display-only snapshot captured when the item entered the cart. */
  cartDesignPricingSnapshot?: CartDesignPricingSnapshot;
  /** Deterministic hydration result; invalid items remain reviewable instead of guessed. */
  cartDesignValidation?: CartDesignValidation;
  fabric: Fabric;
  design: DesignSelections;
  garment: GarmentSelection;
  measurements: Measurements;
  specialInstructions: string;
  notesAboutLeftoverFabric: string;
  batchType?: "community" | "alone" | "personalized" | "actual";
  batchId?: string;
  batchName?: string;
  customGroupCode?: string;
  garmentPieceCount?: number;
  deliverySelection?: DeliverySelection;
  shippingSnapshot?: CartShippingSnapshot;
  pricingReview?: CartPricingReview;
  guestCartId?: string;
  configurationHash?: string;
  claimedByEmail?: string;
  fabricAllocations?: FabricAllocation[];
}

export type CustomerDesignImageMimeType =
  | "image/jpeg"
  | "image/png"
  | "image/webp";

export interface CustomerDesignUploadReference {
  designReferenceId: string;
  ownerUid: string;
  storagePath: string;
  mimeType: CustomerDesignImageMimeType;
  originalFileName?: string;
  createdAt: string;
}

/** A durable, non-catalog design selected by the customer. */
export interface UploadedDesignSource {
  kind: "uploaded";
  sourceKey: string;
  uploadReference: CustomerDesignUploadReference;
  fabricCapacityComposition: FabricCapacityGarmentSpec[];
  demographic: CustomDetailDemographic;
  displayLabel: string;
}

/**
 * Structured applicability data for a customer-uploaded design. This is
 * intentionally distinct from a catalogue StyleCategory.
 */
export interface UploadedDesignCustomDetailContext {
  kind: "uploaded";
  sourceKey: string;
  fabricCapacityComposition: FabricCapacityGarmentSpec[];
  demographic: CustomDetailDemographic;
  displayLabel: string;
}

export type CustomDetailDesignContext =
  | StyleCategory
  | UploadedDesignCustomDetailContext;

/** A real catalogue style remains the authoritative source for catalogue flows. */
export interface CatalogDesignSource {
  kind: "catalog";
  sourceKey: string;
  styleId: string;
}

export type DesignSource = CatalogDesignSource | UploadedDesignSource;

/** Source-aware snapshot retained by a cart item. */
export interface CatalogCartDesignSource {
  kind: "catalog";
  sourceKey: string;
  styleId: string;
}

/** A private draft reference is safe for cart storage, but is not an order asset. */
export interface UploadedCartDesignSource {
  kind: "uploaded";
  sourceKey: string;
  displayLabel: string;
  uploadReference: CustomerDesignUploadReference;
  fabricCapacityComposition: FabricCapacityGarmentSpec[];
  demographic: CustomDetailDemographic;
}

export type CartDesignSource =
  | CatalogCartDesignSource
  | UploadedCartDesignSource;

export interface CartDesignPricingSnapshot {
  status: "resolved" | "unresolved";
  capturedAt: string;
  garmentSubtotal?: number;
  /** Explicitly non-authoritative: checkout must revalidate before payment. */
  authority: "display_snapshot_only";
}

export interface CartDesignValidation {
  status: "valid" | "invalid";
  reasons: string[];
}

export interface CatalogStoredOrderDesignSource {
  kind: "catalog";
  sourceKey: string;
  styleId: string;
}

export interface UploadedOrderDraftDesignSource {
  kind: "uploaded";
  sourceKey: string;
  displayLabel: string;
  fabricCapacityComposition: FabricCapacityGarmentSpec[];
  demographic: CustomDetailDemographic;
  imageState: {
    kind: "draft_pending_trusted_transfer";
    draftReference: CustomerDesignUploadReference;
  };
}

export interface ImmutableUploadedOrderDesignReference {
  orderId: string;
  storagePath: string;
  mimeType: CustomerDesignImageMimeType;
  createdAt: string;
}

export interface UploadedOrderImmutableDesignSource {
  kind: "uploaded";
  sourceKey: string;
  displayLabel: string;
  fabricCapacityComposition: FabricCapacityGarmentSpec[];
  demographic: CustomDetailDemographic;
  imageState: {
    kind: "immutable_order_asset";
    orderReference: ImmutableUploadedOrderDesignReference;
  };
}

export type StoredOrderDesignSource =
  | CatalogStoredOrderDesignSource
  | UploadedOrderDraftDesignSource
  | UploadedOrderImmutableDesignSource;

export type DesignStudioStageId =
  | "garment_type"
  | "fabric"
  | "design_style"
  | "custom_details"
  | "personalized_additions"
  | "measurement"
  | "try_on"
  | "summary"
  | "shipping"
  | "payment";

export type MeasurementWorkbookRiskRoute =
  | "low_risk"
  | "medium_risk"
  | "high_risk";

export type MeasurementRiskRoute =
  | MeasurementWorkbookRiskRoute
  | "critical_risk";

export type MeasurementMethodId =
  | MeasurementRiskRoute
  | "sample_cloth"
  | "onsite_physical";

/** Persisted risk IDs are `low_risk` / `medium_risk` / `high_risk` / `critical_risk`. `null` means no risk level is selected yet. */
export type SelectedMeasurementRiskRoute = MeasurementRiskRoute | null;

/** Persisted method IDs include the four risk routes, `sample_cloth`, and `onsite_physical`. `null` means no method is selected yet. */
export type SelectedMeasurementMethod = MeasurementMethodId | null;

export type MeasurementUnit = "inch" | "cm";

export type MeasurementValueProvenance =
  | "customer_entered"
  | "system_derived"
  | "calculated_average_factor";

export interface FutureMeasurementValueV1 {
  /** Canonical storage is centimetres; display units are presentation only. */
  valueCm: number;
  provenance: MeasurementValueProvenance;
  /** Present only for deterministic profile-owned calculations. */
  calculation?: {
    route: MeasurementRiskRoute;
    profileId: string;
    garmentKey: string;
    measurementId: string;
    averageFactor: number;
  };
}

export type FutureMeasurementDiagnosticCode =
  | "invalid_state"
  | "invalid_route"
  | "invalid_unit"
  | "invalid_measurement_id"
  | "invalid_measurement_value"
  | "measurement_profile_unmapped"
  | "applicability_unresolved"
  | "calculation_basis_unresolved"
  | "calculation_configuration_pending"
  | "required_measurement_missing"
  | "measurement_range_recheck"
  | "implausible_measurement_value"
  | "stale_derived_value"
  | "onsite_booking_acknowledgement_required";

export interface FutureMeasurementDiagnostic {
  code: FutureMeasurementDiagnosticCode;
  garmentKey?: string;
  garmentType?: FabricGarmentType;
  measurementId?: string;
  profileId?: string;
}

export interface FutureMeasurementEnteredBagV1 {
  shared: Record<string, FutureMeasurementValueV1>;
  byGarmentKey: Record<string, Record<string, FutureMeasurementValueV1>>;
}

export type FutureMeasurementEnteredByRouteV1 = Record<
  MeasurementMethodId,
  FutureMeasurementEnteredBagV1
>;

export interface FutureMeasurementStateV1 {
  schemaVersion: 1;
  route: SelectedMeasurementMethod;
  unit: MeasurementUnit;
  /** Active selected-method values only. Never a shared bag across methods. */
  entered: FutureMeasurementEnteredBagV1;
  /**
   * Authoritative per-method snapshots. Optional on legacy drafts; normalize always
   * materializes it. Inactive methods stay preserved here and must not satisfy the
   * active path.
   */
  enteredByRoute?: FutureMeasurementEnteredByRouteV1;
  /**
   * Legacy drafts that have entered values but no trustworthy selected route.
   * Preserved for round-trip only; never treated as active and never copied to
   * all three routes.
   */
  unassignedEntered?: FutureMeasurementEnteredBagV1;
  derived: {
    shared: Record<string, FutureMeasurementValueV1>;
    byGarmentKey: Record<string, Record<string, FutureMeasurementValueV1>>;
  };
  blueprintVersion: string;
  formulaVersion: string | null;
  inputFingerprint: string;
  calculationStatus:
    | "not_required"
    | "calculation_formula_pending"
    | "profile_mapping_pending"
    | "incomplete"
    | "complete"
    | "invalid";
  diagnostics: FutureMeasurementDiagnostic[];
  invalidInputKeys: string[];
  invalidInputKeysByRoute?: Record<MeasurementMethodId, string[]>;
  /** Customer acknowledged the 3-day WhatsApp booking requirement for onsite physical measurements. Absent in older drafts normalizes cleanly to false. */
  onsiteBookingAcknowledged?: boolean;
  /** Garment the customer had open. Optional so older drafts still load. */
  activeGarmentKey?: string;
}

/** New wearers choose male or female. `unisex` is only a legacy single-wearer lift. */
export type WearerFitContext = "male" | "female" | "unisex";

export interface WearerProfileV1 {
  wearerId: string;
  displayName: string;
  /** Null until a new wearer explicitly chooses male or female. */
  fitContext: WearerFitContext | null;
  presentationOrder: number;
  measurement: FutureMeasurementStateV1;
}

/**
 * Order-level measurement authority. Inner bags stay FutureMeasurementStateV1
 * so formulas, Sample conversion, and required-field rules stay unchanged.
 */
export interface WearerOrderStateV2 {
  schemaVersion: 2;
  wearers: WearerProfileV1[];
  assignmentByGarmentKey: Record<string, string>;
}

export interface DesignStudioResumeLocusV1 {
  schemaVersion: 1;
  activeWearerId: string | null;
  measurementGarmentKey: string | null;
  scrollY: number | null;
}

export interface GuestDesignDraft {
  journeySchemaVersion?: number;
  currentStageId?: DesignStudioStageId;
  currentStep: number;
  garmentTypeSelection?: GarmentTypeStepSelection;
  /** Raw persisted Task 5C boundary. Parse before using as V2 authority. */
  designStyleAssignmentDraft?: unknown;
  /**
   * Additive sibling of the V2 assignment ledger. Parse before use.
   * Keyed by existing opaque uploadedSourceRef; never stored inside the V2 envelope.
   */
  uploadedDesignSourceRegistry?: unknown;
  aiTryOnWorkflow?: AiTryOnWorkflowStateV1;
  futureMeasurementState?: FutureMeasurementStateV1 | WearerOrderStateV2;
  futureShippingState?: FutureShippingStateV1;
  resumeLocus?: DesignStudioResumeLocusV1;
  /**
   * When this active Studio draft was created by continuing or saving a
   * named saved order, later Save Order updates that same item.
   */
  linkedSavedOrderId?: string;
  selectedFabricCode: string | null;
  selectedStyleId: string | null;
  designSource?: DesignSource | null;
  uploadedDesignOwnershipTransition?: {
    schemaVersion: 1;
    status: "transfer_required";
    reason:
      | "source_identity_unavailable"
      | "claim_preparation_failed"
      | "claim_unavailable"
      | "transfer_failed";
  };
  confirmedStyleId?: string | null;
  confirmedDesignSourceKey?: string | null;
  priceActivatedFabricCode?: string | null;
  selectedGarment: {
    type: string;
    fee: number;
    discountFee?: number;
    code?: string;
  } | null;
  designSelections: DesignSelections;
  measurements: Measurements;
  sizingMode: "ai" | "manual";
  deliveryMethod: DeliveryMethod | null;
  deliveryAddress: DeliveryAddress;
  pickupTime: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  batchType: "community" | "alone" | "personalized" | "actual";
  /**
   * The persisted role for a canonical private-batch order.  A personalized
   * draft without both this role and batchId is deliberately not routable.
   */
  privateBatchRole?: "organizer" | "member";
  batchId?: string;
  batchName?: string;
  customGroupCode: string;
  garmentPieceCount: number | null;
  specialInstructions: string;
  leftoverFabricChoice: string;
  hasLining: boolean;
  pricingBreakdown: {
    pricingModel?: "legacy_additive" | "all_inclusive_garment_construction";
    garmentConstructionSubtotal?: number;
    includedComponents?: {
      fabric: "included_in_garment_construction";
      sewing: "included_in_garment_construction";
      tax: "included_in_garment_construction";
      lagosToEindhovenShipping: "included_in_garment_construction";
    };
    clothingPrice?: number;
    includesFabricAndSewing?: boolean;
    fabricPrice?: number;
    fabricSewingCost?: number;
    constructionSewingCost?: number;
    constructionUpgradesPrice?: number;
    customDetailsPrice: number;
    preTaxDesignSubtotal?: number;
    taxPercentage?: number;
    taxAmount?: number;
    taxInclusiveDesignSubtotal?: number;
    selectedDesignPrice?: number | null;
    lagosToEindhovenShipping?: number | null;
    eindhovenToDestinationShipping: number | null;
    total?: number;
  };
  shippingSnapshot: {
    individual?: IndividualShippingSnapshot;
    batch?: BatchShippingSnapshot;
    finalMile?: FinalMileShippingSnapshot;
  };
  fabricAllocations?: FabricAllocation[];
  updatedAt: string;
}

export interface GuestOrderSession {
  schemaVersion: string;
  guestCartId: string;
  status: "ACTIVE" | "CLAIMED";
  createdAt: string;
  updatedAt: string;
  checkoutIntent: boolean;
  designDraft?: GuestDesignDraft;
  cartItems: CartItem[];
  /** Unpaid complete Future Order V2 designs parked from Studio. */
  futureOrderV2CartItems?: unknown[];
  /** True after Add to cart until the Studio draft is cleared or edited. */
  studioParkedInFutureOrderV2Cart?: boolean;
  claimedAt?: string;
  claimedByEmail?: string;
}

export interface OrderContext {
  orderType: "Individual" | "Group Organizer" | "Group Member" | "Community";
  batchId?: string;
  batchName?: string;
  /** Customer presentation only; authorization remains source-backed. */
  batchVisibility?: "PRIVATE" | "PUBLIC";
  organizer?: string;
  deliveryWindow?: string;
  closingDate?: string;
  pickupLocation?: string;
  currentMembers?: number;
  expectedParticipants?: number;
  allowOrders?: boolean;
  batchStatus?: string;
  /** Copied from the live batch only when its keep-open toggle is on. */
  keepOpenAfterEndDate?: boolean;
  /** Copied from the live batch only when its keep-open toggle is on. */
  ongoingUntil?: string;
  isPaid?: boolean;
}

export interface Batch {
  id: string; // Batch ID
  batchNumber: number;
  name: string; // Batch Name
  startDate: string; // Registration Opens / Start Date
  endDate: string; // Registration Closes / End Date
  duration: string; // Duration string
  targetGarments: number;
  currentGarments: number;
  currentOrders: number;
  currentCustomers: number;
  status:
    | "DRAFT"
    | "YET_TO_START"
    | "OPEN"
    | "RECRUITING"
    | "ALMOST_FULL"
    | "FULL"
    | "CLOSED"
    | "COMING_SOON"
    | "PRODUCTION_READY"
    | "PRODUCTION_STARTED"
    | "QUALITY_CONTROL"
    | "PACKED"
    | "SHIPPED"
    | "ARRIVED_NETHERLANDS"
    | "READY_FOR_PICKUP"
    | "COLLECTED"
    | "COMPLETED";
  isActive?: boolean;
  allowOrders?: boolean;
  displayOrder?: number;
  description?: string;
  isAutoScheduled?: boolean;
  /**
   * Admin "Keep open after end date (ongoing)": keeps ordering open after
   * endDate. Only the date check is overridden; allowOrders, capacity and
   * production statuses still close the batch. Default false.
   */
  keepOpenAfterEndDate?: boolean;
  /**
   * Optional "Open until" date (YYYY-MM-DD) for keepOpenAfterEndDate. Blank
   * means open until an administrator closes it; otherwise ordering closes
   * at the end of this day (+01:00), like endDate.
   */
  ongoingUntil?: string;
  registrationOpens?: string;
  registrationCloses?: string;
  productionStart?: string;
  estimatedDelivery?: string;
  pickupLocation?: string;
  visibility: "PRIVATE" | "PUBLIC";
  createdBy?: string;
  createdDate?: string;
  updatedDate?: string;
  fabricForecast?: {
    requiredYards: number;
    requiredRolls: number;
    inventoryStatus: string;
  };
  shippingForecast?: {
    totalPackages: number;
    estimatedWeightKg: number;
    estimatedVolumeCbm: number;
    shippingTier: string;
    expectedTransportCost: number;
  };
  timeline?: any;
  administratorNotes?: string;
  galleryUrls?: string[];
  testimonials?: string[];
  newParticipants?: number;
  previousParticipants?: number;
  dressesMade?: number;
}

export interface OutfitType {
  id: string;
  name: string;
  gender: "male" | "female" | "unisex" | "family";
  enabled: boolean;
  displayOrder: number;
}

export interface BusinessSettings {
  collaborationLogos: {
    left: string | null;
    right: string | null;
  };
  batchSettings: {
    minGarmentsPerBatch: number;
    maxGarmentsPerBatch: number;
    minParticipantsRequired: number;
    defaultCommunityBatchSize: number;
    automaticBatchStatusRules: boolean;
  };
  shippingSettings: {
    // Legacy mirrors retained for persisted settings. Active batch pricing is
    // controlled by the centralized flat-rate shipping policy.
    communityBatchShippingRate: number;
    individualOrderShippingRate: number;
    personalizedBatchShippingRate: number;
    internationalDeliverySurcharge: number;
    expressDeliverySurcharge: number;
  };
  pricingSettings: {
    depositPercentage: number;
    balancePercentage: number;
    currency: string;
    vatTaxPercentage: number; // future
    discountRulesEnabled: boolean; // future
    standardAccessoryCharge: number;
  };
  productionSettings: {
    productionStartThresholdPercentage: number;
    estimatedProductionDurationDays: number;
    defaultDeliveryWindowDays: number;
    defaultPickupLocation: string;
  };
  applicationSettings: {
    communityName: string;
    defaultActiveBatchId: string;
    defaultCountry: string;
    notificationMessagesEnabled: boolean;
    systemAnnouncements: string;
    virtualTryOnConceptImage?: string;
    hasInitializedData?: boolean;
    tagline?: string;
    description?: string;
    primaryPhone?: string;
    whatsappNumber?: string;
    primaryEmail?: string;
    secondaryEmail?: string;
    businessHours?: string;
    socialLinks?: {
      facebook?: string;
      instagram?: string;
      whatsapp?: string;
      tiktok?: string;
      linkedin?: string;
      youtube?: string;
    };
  };
  discountSettings?: DiscountSettings;
  garmentCompositions?: string[];
  outfitTypes?: OutfitType[];
}

export interface DiscountPlanningRule {
  suggestedMinRange: number;
  suggestedMaxRange: number;
  minimumDiscount: number;
  maximumDiscount: number;
  internalNotes: string;
}

export interface FutureDiscount {
  id: string;
  name: string;
  type: "percentage" | "fixed_amount";
  value: number;
  appliesTo: "all" | "individual" | "community" | "vip";
  startDate: string;
  endDate: string;
  stackable: boolean;
  active: boolean;
  internalNotes: string;
}

export interface DiscountSettings {
  individualOrders: DiscountPlanningRule;
  communityOrders: DiscountPlanningRule;
  vipOrders: {
    status: "planning_only" | string;
    internalNotes: string;
  };
  futureDiscounts: FutureDiscount[];
}

export interface CustomGroup {
  /** Present on the hardened Private Batch records. Historical records omit it. */
  schemaVersion?: 1;
  ownerUid?: string;
  batchId: string;
  batchName: string;
  occasion: string;
  description: string;
  country: string;
  city: string;
  preferredDeliveryMonth: string;
  expectedParticipants: number;
  maxParticipants: number;
  visibility: "PRIVATE" | "PUBLIC";
  notes?: string;
  organizer: string;
  organizerId?: string;
  currentMembers: number;
  closingDate: string;
  deliveryWindow: string;
  status:
    | "DRAFT"
    | "OPEN"
    | "ALMOST_FULL"
    | "FULL"
    | "CLOSED"
    | "LOCKED"
    | "COMPLETED";
  pickupLocation?: string;
  createdDate?: string;
  /** Firestore server timestamps on hardened Private Batch records. */
  createdAt?: unknown;
  updatedAt?: unknown;
  inviteCode?: string;
}

export interface CommunityPhoto {
  id: string;
  url: string;
  caption: string;
  cohortName: string;
  deliveryYear: number;
  featured: boolean;
  displayOrder: number;
  status: "active" | "inactive";
}

export interface CustomerReview {
  id: string;
  authorName: string;
  location?: string;
  /** Optional ISO 3166-1 alpha-2 code, e.g. "NG". */
  nationality?: string;
  /** Optional second ISO code for dual nationals; only with `nationality`, never equal to it. */
  secondNationality?: string;
  body: string;
  rating: 1 | 2 | 3 | 4 | 5;
  status: "published" | "hidden";
  featured: boolean;
  displayOrder: number;
  /** ISO string normalized from the Firestore server timestamp. */
  createdAt: string;
  createdByUid?: string | null;
  /**
   * Optional "wearing it" photo. The customer's upload stays private at
   * `customer-review-photos/{uid}/{reviewId}/photo.{ext}` until an admin
   * approves it; only then is `photoUrl` (a public copy) set and shown.
   */
  photoPath?: string;
  photoContentType?: "image/jpeg" | "image/png" | "image/webp";
  photoSizeBytes?: number;
  /** Customer agreed the photo may be shown publicly with the review. */
  photoConsent?: boolean;
  photoStatus?: "pending" | "approved";
  /** Public download URL of the approved copy; only with photoStatus "approved". */
  photoUrl?: string;
}

// Foundation Platform Types
export interface MediaItem {
  id: string;
  url: string;
  filename: string;
  title: string;
  altText: string;
  caption: string;
  description: string;
  folder: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  uploadedBy: string;
  uploadedAt: string;
  updatedAt: string;
  assignments: string[]; // e.g. ['hero-banner', 'fabric-collection']
}

export interface Plugin {
  id: string;
  name: string;
  version: string;
  description: string;
  status: "active" | "inactive" | "error" | "update_available";
  author: string;
  settings: Record<string, any>;
  hooks: string[];
}

export interface AuditLog {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  action: string;
  entityType: string;
  entityId: string;
  previousValue?: any;
  newValue?: any;
  ipAddress?: string;
}

export interface Role {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  isSystem: boolean; // cannot be deleted
}

export interface ReferenceOption {
  id: string;
  code: string;
  label: string;
  value?: string; // Kept for backwards compatibility if needed
  enabled: boolean;
  displayOrder: number;
  metadata?: Record<string, any>;
}

export interface ReferenceDataGroup {
  id: string; // e.g., 'batch_status', 'garment_categories'
  name: string; // e.g., 'Batch Status'
  description?: string;
  options: ReferenceOption[];
}

export interface SystemEvent {
  id: string;
  type: string;
  timestamp: string;
  payload: any;
  source: string;
  status: "pending" | "processed" | "failed";
}
