import {
  DESIGN_STUDIO_STEP_LAYOUT_CLASS,
  DESIGN_STUDIO_STEP_MAIN_CLASS,
  DESIGN_STUDIO_STEP_SIDEBAR_CLASS,
} from "./DesignStudioStepLayout";
import {
  normalizeCustomDetailCatalog,
  inspectCustomDetailCatalog,
} from "../utils/catalogHelpers";
import React, {
  useCallback,
  useState,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import {
  Batch,
  StyleCategory,
  Fabric,
  Measurements,
  DesignSelections,
  CartItem,
  OrderContext,
  Customer,
  CustomDetailSelectionGroup,
  GuestDesignDraft,
  FabricAllocation,
  FabricAllocationState,
  GarmentConstructionPricingResolution,
  CustomDetailDemographic,
  FabricGarmentType,
  GarmentTypeStepSelection,
  Step1GarmentCardPresetId,
  AiTryOnVerifiedPrivateResultReference,
  AiTryOnWorkflowStateV1,
  FutureMeasurementStateV1,
  FutureShippingStateV1,
  MeasurementMethodId,
  DesignStudioStageId,
  CanonicalPhysicalGarmentType,
  DecorativeFeature,
  MonogramPlacement,
  CustomerDesignUploadReference,
  DesignSource,
  FabricCapacityGarmentSpec,
  UploadedDesignSource,
} from "../types";
import {
  awaitPrivateBatchPostRefreshAccess,
  ensureFreshPrivateBatchDiscoveryForCurrentSession,
  getPrivateBatchDiscoveryAnchor,
  useAppStore,
} from "../store/useAppStore";
import { BatchBusinessRules } from "../engine/BatchBusinessRules";
import { CapacityService } from "../services/CapacityService";
import { OrderRoutingEngine } from "../engine/OrderRoutingEngine";
import { FabricAllocationStateEngine } from "../engine/FabricAllocationStateEngine";
import { GarmentTypeStep, getGarmentTypeStepLabel } from "./GarmentTypeStep";
import { DormantFutureFabricStep } from "./DormantFutureFabricStep";
import { DormantFutureDesignStyleStep } from "./DormantFutureDesignStyleStep";
import { DesignStudioJourneyStepper, DESIGN_STUDIO_STEPS } from "./DesignStudioJourneyStepper";
import { GalleryStyleIntentBanner } from "./GalleryStyleIntentBanner";
import {
  isGalleryStyleId,
  readGalleryStyleId,
  replaceGalleryStyleId,
  requestReturnToExploreDesignStyles,
  resolveGalleryStyleIntent,
} from "../utils/galleryStyleIntent";
import { formatDesignStudioStepCounter } from "../utils/designSourceJourney";
import {
  decideOrderFeedbackPromptAfterNavigation,
  readOrderFeedbackPromptState,
  writeOrderFeedbackPromptState,
} from "../utils/designStudioOrderFeedbackPrompt";
import {
  canBeginFutureDesignDraftHydration,
  preserveUnresolvedCatalogueStyleSelection,
  resolveHydratedDesignStyleSelection,
} from "../utils/stylesCatalogueLoadState";
import {
  DormantFutureCustomDetailsStep,
  type AdditionalGarmentCustomDetailsChoice,
  type AdditionalGarmentCustomDetailsRequest,
} from "./DormantFutureCustomDetailsStep";
import { DormantFutureAiTryOnStep } from "./DormantFutureAiTryOnStep";
import {
  DormantFutureMeasurementStep,
  type MeasurementGroupFocusRequest,
} from "./DormantFutureMeasurementStep";
import { DormantFutureSummaryStep } from "./DormantFutureSummaryStep";
import { DormantFutureShippingStep } from "./DormantFutureShippingStep";
import { DormantFuturePaymentReviewStep } from "./DormantFuturePaymentReviewStep";
import { DesignStudioOrderSummary } from "./DesignStudioOrderSummary";
import { DesignStudioScrollFabHost } from "./DesignStudioScrollFabHost";
import { DesignStudioBlockingOverlayProvider, useReportDesignStudioBlockingOverlay } from "./designStudioBlockingOverlay";
import { DesignStudioHandGuide } from "./DesignStudioHandGuide";
import { StudioOrderContextIndicator } from "./CustomerOrderContext";
import {
  createDesignStudioNavigationRequest,
  getDesignStyleIncompleteNavigationTarget,
  getMeasurementGroupNavigationTarget,
  getFabricUnassignedNavigationTarget,
  getMainStageNavigationTarget,
  getOrderSummaryNavigationTarget,
  getValidationNavigationTarget,
  type DesignStudioNavigationRequest,
  type DesignStudioNavigationTarget,
} from "../utils/designStudioNavigation";
import {
  captureFabricReentryBaseline,
  detectFabricContextualReentryGuidance,
  getFirstUnassignedFabricGarmentKey,
  type ContextualReentryGuidance,
  type FabricReentryBaseline,
} from "../utils/designStudioContextualReentryGuidance";
import { projectOccurrenceDisplayLabels } from "../utils/occurrenceDisplayLabel";
import {
  getCurrentCommunityBatch,
  getNextOpenCommunityBatch,
} from "../utils/batchUtils";
import {
  batchOrderWindowContextFields,
  getBatchOrderWindow,
} from "../utils/batchOrderWindow";
import { formatHomepageBatchDeadline } from "../utils/homepageOrderGateway";
import { CommunityBatchClosedNotice } from "./CommunityBatchClosedNotice";
import {
  canonicalOrderIdentitiesMatch,
  getCanonicalOrderIdentity,
  getPersistedDraftOrderIdentity,
  isGroupRoleOrderIdentity,
  isPrivateBatchOrderIdentityAuthorized,
  resolvePersonalizedGroupAuthority,
  resolvePersistedDraftHydrationContext,
  type GroupRoleOrderIdentity,
  type PersonalizedGroupAuthority,
} from "../utils/orderContextIdentity";
import { resolveCustomerOrderContextPresentation } from "../utils/customerOrderContextPresentation";
import {
  BATCH_MINIMUM_GARMENTS,
} from "../utils/shippingPricing";
import {
  isPrivateBatchOrder,
} from "../utils/individualInboundShippingDisplay";
import { calculateDesignPricing } from "../utils/designPricing";
import { projectCustomerGarmentConstructionBreakdown } from "../utils/designPriceBreakdownPresentation";
import { GuestOrderSessionService } from "../services/guestOrderSessionService";
import {
  SAVED_STUDIO_ORDER_RETRY_MESSAGE,
  getSavedStudioOrderGate,
  stampLinkedSavedOrderId,
  rememberSavedOrderCartLink,
  rememberSavedOrderPaymentLink,
  takeSavedOrderPaymentLink,
} from "../utils/savedStudioOrderModel";
import { SaveOrderActionProvider } from "./SaveOrderActionContext";
import type { SaveOrderFocusTarget } from "./SaveOrderActionContext";
import { SavedOrderConfirmationDialog } from "./SavedOrderConfirmationDialog";
import { SavedOrderChangeWarningBanner } from "./SavedOrderChangeWarningBanner";
import { useSavedStudioOrders } from "./SavedStudioOrderProvider";
import { getDesignStudioStepCounter } from "../utils/designSourceJourney";
import { getFutureOrderV2CandidateFingerprint } from "../utils/futureOrderV2Preparation";
import {
  allowNextStudioFutureDesignDraftSession,
  isStudioFutureDesignDraftRetired,
  retireStudioFutureDesignDraft,
} from "../services/retirePaidStudioDraft";
import { auth } from "../services/firebase";
import {
  areFutureDraftsEquivalent,
  createFirebaseAuthenticatedFutureDraftRepository,
  isPristineFutureDesignDraft,
  resolveAuthenticatedFutureDraftIdentity,
  type AuthenticatedFutureDraftIntegrationStatus,
  type AuthenticatedFutureDraftIdentity,
  type AuthenticatedFutureDraftRepository,
  type AuthenticatedFutureDraftSyncResult,
} from "../services/authenticatedFutureDraftService";
import {
  buildDesignStyleDraftValidationAuthority,
  buildUploadedDesignStyleAuthority,
  buildUploadedDesignStyleAuthorityFromSources,
  hydrateDesignStyleDraftEnvelope,
  hydrateDesignStyleDraftPersistence,
  inspectPersistedDesignStyleDraft,
  createDesignStylePersistenceAcknowledgement,
  prepareDesignStyleDraftAutosave,
  recoverDesignStyleHydrationAfterFailedRestore,
  shouldAcceptDesignStyleDraftSaveCompletion,
  shouldApplyDesignStyleDraftHydration,
  type DesignStyleDraftHydrationResult,
} from "../utils/designStyleDraftPersistence";
import { resolveUploadedOccurrenceSelectedPreviewUrl } from "../utils/designStyleOccurrencePreview";
import {
  mergeRestoredOccurrencePreviewMap,
  objectUrlsToRevokeAfterPreviewMerge,
  restoreUploadedDesignOccurrencePreviews,
  retainAssignedOccurrencePreviews,
} from "../utils/restoredUploadedDesignPreviewPublication";
import {
  bindUploadedDesignRestoreRequest,
  deriveUploadedDesignSourcesByGarmentKey,
  isCurrentUploadedDesignRestoreRequest,
  proveUploadedDesignDraftAccess,
  restoreUploadedDesignSourcesFromDraft,
} from "../utils/uploadedDesignSourceRegistry";
import {
  applyDesignStyleStepLedgerToHydration,
  applyDesignStyleUploadForActiveOccurrence,
  assignCatalogueStyleToOccurrencesThroughStepRuntime,
  beginDesignStyleUploadForActiveOccurrence,
  bindDesignStyleStepCatalogueLedgerRevision,
  clearCatalogueStyleThroughStepRuntime,
  detachUploadedStyleThroughStepRuntime,
  designStyleStepTargetsEqual,
  projectActiveOccurrenceDesignStyleCatalogue,
  projectDesignStyleStep,
  resolveActiveDesignStyleOccurrence,
  type DesignStyleStepCatalogMutationRequest,
  type DesignStyleStepCatalogueEntry,
  type DesignStyleStepClearMutationRequest,
  type UploadedDesignStyleDetachLifecycleOutcome,
} from "../utils/designStyleStepRuntime";
import { projectYourGarmentsConstructionDisplayLabels } from "../utils/yourGarmentsConstructionLabel";
import { resolveLatestSuccessfulDesignStyleFeedbackTarget } from "../utils/designStyleAssignmentFeedback";
import {
  clearGarmentDesignStyleAssignment,
  removeExactGarmentDesignStyleAssignment,
} from "../utils/garmentScopedDesignStyleAssignment";
import {
  createSummaryEditReturnLease,
  createSummaryEditReturnTripController,
  type SummaryEditFocusStageId,
  type SummaryEditReturnStageId,
} from "../utils/designStudioSummaryEditReturn";
import {
  createDesignStyleUploadOperationState,
  failDesignStyleUploadOperation,
  type DesignStyleUploadOperationState,
  type DesignStyleUploadOperationTicket,
} from "../utils/designStyleUploadOperation";
import {
  competingDesignStyleUploadRejectionUi,
  FUTURE_DESIGN_STYLE_UPLOAD_STALE_MESSAGE,
  isStaleUploadedDesignOperationResult,
  shouldAcceptInFlightDesignStyleUploadSuccess,
  shouldRejectCompetingDesignStyleUpload,
  shouldReleaseUploadedDesignOperationBusy,
} from "../utils/designStyleUploadSingleFlight";
import { resolveDesignStudioFabricAllocationPricing } from "../utils/fabricAllocationPricing";
import {
  cloneFabricAllocations,
  resolveDraftAutosaveFabricAllocations,
  resolveDraftHydrationAllocations,
  type InvalidPersistedFabricAllocationDiagnostic,
} from "../utils/fabricAllocationPersistence";
import {
  acceptDormantGarmentConstructionDefaults,
  createDormantDesignStudioJourneyState,
  getGarmentTypeStageCompletion,
  persistDormantGarmentTypeStage,
  updateDormantGarmentTypeSelection,
} from "../utils/designStudioJourneyMode";
import {
  assignFutureFabricToGarment,
  applyFutureFabricCardSelection,
  assignFutureGarmentToExistingFabricAllocation,
  moveFutureGarmentToFabricAllocation,
  assignSameFabricProductToGarments,
  cancelFutureFabricCatalogueAssignment,
  changeFutureFabricAllocationProduct,
  type ChangeFutureFabricAllocationExpectation,
  type FutureFabricGarmentAssignmentOptions,
  type FutureFabricPiecePlacement,
  getFutureGarmentFabricPlanning,
  getGarmentTypeStepSelectedFabricQuantity,
  getFutureFabricCapacityComposition,
  getFutureFabricGarmentSelections,
  getFutureRemainingFabricCapacityOffers,
  getRemainingFabricCapacityOfferSignature,
  getFutureFabricStageCompletion,
  getHydratedOrphanFabricAssignmentRepairTargets,
  prepareHydratedFabricAllocationState,
  repairHydratedOrphanFabricAssignment,
  reconcileFutureFabricAllocationStateIfChanged,
  revalidateHydratedFabricIntegrityAfterExplicitRepair,
  type HydratedOrphanFabricAssignmentRepairTarget,
} from "../utils/designStudioFutureFabricStage";
import {
  applyStep1SuitBundleQuickAdd,
  getGarmentTypeSelectedDemographics,
  selectGarmentConstructionOption,
  selectStep1GarmentCardPreset,
  updateStep1BaseConstructionForGarmentKey,
} from "../utils/garmentTypeStepState";
import { reconcileFutureDesignStyleSelection } from "../utils/designStudioFutureDesignStyle";
import {
  calculateGarmentScopedCustomDetailsPricing,
  projectAuthorizedAdditionalGarmentAssignments,
  reconcileGarmentScopedCustomDetails,
  reconcileGarmentScopedPersonalizedInputs,
  validateGarmentScopedCustomDetailsCompletion,
} from "../utils/garmentScopedCustomDetailsDomain";
import { getCustomDetailsStageCompletion } from "../utils/customDetailsStageOwnership";
import { resolveShowAdditionalClothesCosts } from "../config/GarmentDetailsConfig";
import {
  clearHiddenStudioTraditionalAccessories,
  projectActiveCustomerDesignSelections,
} from "../utils/customerAvailableDesignSelections";
import {
  advanceAdditionalGarmentSessionToCustomDetailsChoice,
  advanceAdditionalGarmentSessionToDesignStyle,
  applyAdditionalGarmentConstructionAndCopy,
  canCancelPendingForAdditionalGarmentTransaction,
  confirmAdditionalGarmentFabricAssignment,
  confirmAdditionalGarmentTransactionCommitted,
  createAdditionalGarmentDesignStyleOnlySession,
  dismissDeferredAdditionalGarmentCustomDetailsPrompt,
  isAdditionalGarmentCustomDetailsChoiceSessionPhase,
  isAdditionalGarmentDesignStyleSessionPhase,
  isAdditionalGarmentFabricTransactionTargetValid,
  mergeProvisionalAdditionalConstructionForLiveSummary,
  queueDeferredAdditionalGarmentCustomDetailsPrompt,
  resolveAuthoritativePrimaryFabricCode,
  resolveCurrentCatalogueFabricForAssignment,
  resolveDeferredAdditionalGarmentCustomDetailsRequest,
  STALE_ADDITIONAL_GARMENT_FABRIC_MESSAGE,
  type AdditionalGarmentFabricTransaction,
  type DeferredAdditionalGarmentCustomDetailsPrompt,
} from "../utils/additionalGarmentFabricPicker";
import {
  resolveFutureStageCorrection,
  resolveTryOnRestoreFallback,
} from "../utils/resolveFutureStageCorrection";
import { FutureAdditionalGarmentFabricDialog } from "./FutureAdditionalGarmentFabricDialog";
import { FutureAdditionalGarmentDesignStyleDialog } from "./FutureAdditionalGarmentDesignStyleDialog";
import {
  FutureRemainingFabricCapacityOfferCard,
  FutureRemainingFabricCapacityOfferPrompt,
  resolveRemainingFabricCapacityOfferPresentation,
  resolveRemainingFabricCapacityReturnStage,
} from "./FutureRemainingFabricCapacityOffer";
import { getCustomDetailsGarmentLabel } from "../utils/optionalShortsPresentation";
import {
  clearGarmentScopedCustomDetailSelection,
  getGarmentScopedCustomDetailSelection,
  removeGarmentScopedCustomDetails,
  setGarmentScopedCustomDetailSelection,
} from "../utils/garmentScopedCustomDetailsState";
import {
  setGarmentScopedCustomDetailText,
} from "../utils/garmentScopedCustomDetailInputsState";
import {
  AI_TRY_ON_FIT_HINTS_IN_FINGERPRINT,
  createAiTryOnFingerprintFromOccurrenceAssignments,
  createEmptyAiTryOnWorkflowState,
  isFutureCustomDetailsContentReady,
  restoreAiTryOnWorkflowState,
  reconcileAiTryOnWorkflow,
  isAiTryOnInputFingerprintPending,
  recordAiTryOnPreviewCompletion,
  transitionAiTryOnWorkflow,
} from "../utils/aiTryOnWorkflow";
import { AI_TRY_ON_TRIES_PER_ORDER } from "../utils/aiTryOnGatewayContract";
import {
  aiTryOnControlsVisible,
  aiTryOnGenerationEnabled,
  resolveAiTryOnStepAvailability,
  useAiTryOnStepAvailability,
} from "../utils/aiTryOnStepAvailability";
import {
  aiTryOnOrderPreviewTargets as aiTryOnPreviewTargets,
  aiTryOnPreviewFingerprintIsCurrent,
  buildAiTryOnWearerTargets,
} from "../utils/aiTryOnWearerTargets";
import {
  deleteStoredAiTryOnPreviews,
  fetchAiTryOnAvailability,
  fetchStoredAiTryOnPreview,
  saveAiTryOnOrderSelection,
  releaseAiTryOnBusyJob,
} from "../services/aiTryOnGateway";
import {
  AiTryOnOrderPreviewThumbnails,
  selectAiTryOnOrderPreviews,
  type AiTryOnOrderPreviewSummary,
} from "./AiTryOnOrderPreviewThumbnails";
import { AI_TRY_ON_ORDER_IMAGE_COPY } from "../utils/aiTryOnOrderImageCopy";
import {
  AI_TRY_ON_GUEST_IDENTITY_KEY,
  aiTryOnCredentialsForIdentity,
  saveAiTryOnSessionToken,
} from "../services/aiTryOnSessionToken";
import {
  createAiTryOnCredentials,
  type AiTryOnCredentials,
} from "../services/aiTryOnGateway";
import {
  AiTryOnPhotoPanel,
  type AiTryOnSessionPhoto,
  type AiTryOnSessionPreview,
} from "./AiTryOnPhotoPanel";
import {
  clearAiTryOnPreviewGalleryStorage,
  EMPTY_AI_TRY_ON_PREVIEW_GALLERY_STATE,
  readAiTryOnPreviewGalleryState,
  type AiTryOnPreviewGalleryState,
} from "../services/aiTryOnPreviewGalleryStorage";
import {
  aiTryOnBackgroundJobs,
  useAiTryOnBackgroundJobs,
} from "../services/aiTryOnBackgroundJobs";
import {
  AiTryOnBackLink,
  AiTryOnBackgroundToasts,
  AiTryOnGeneratingChip,
  aiTryOnToastKind,
} from "./AiTryOnBackgroundToasts";
import { buildAiTryOnFitHints } from "../utils/aiTryOnFitHints";
import { buildAiTryOnOrderDetails } from "../utils/aiTryOnOrderDetails";
import {
  createEmptyFutureMeasurementState,
  getActiveFutureMeasurementEntered,
  getMeasurementPhysicalGarments,
  resolveHydratedMeasurementPhysicalGarments,
  isFutureMeasurementEnteredBagEmpty,
  isFutureMeasurementStageComplete,
  isOrderAiTryOnFinishedForSummary,
  isTryOnUnlockedByMeasurements,
  setFutureMeasurementRoute,
  type FutureMeasurementHydrationResult,
} from "../utils/measurementBlueprint";
import {
  addPersonAndAssignGarment,
  addWearer,
  applyWearerMeasurementUpdate,
  assignGarmentToWearer,
  classifyPersistedMeasurement,
  copySharedBodyMeasurementsBetweenWearers,
  createEmptyWearerOrder,
  deleteWearer,
  getWearerCopyableSharedBodyMeasurements,
  isWearerOrderMeasurementComplete,
  planWearerOrderMeasurements,
  resolveWearerAssignmentPresentation,
  summarizeWearerOrderMeasurementCompletion,
  canonicalizeWearerOrderNames,
  clearWearerIdentity,
  reconcileWearerOrder,
  removeGarmentFromWearerOrder,
  renameWearer,
  reorderWearers,
  shouldReplacePersistedMeasurement,
  updateWearerMeasurement,
  wearerAssignmentLabel,
} from "../utils/wearerOrder";
import { createWearerGarmentToggleHandlers } from "../utils/wearerGarmentToggle";
import {
  createDesignStudioResumeLocus,
  resolveDesignStudioResumeLocus,
} from "../utils/designStudioResumeLocus";
import { WearerAssignmentPanel } from "./WearerAssignmentPanel";
import { projectFutureDesignStudioSummary } from "../utils/designStudioFutureSummary";
import { getFuturePaymentReviewGarmentPictures } from "../utils/futurePaymentReviewPictures";
import {
  projectDesignStudioLiveOrderSummary,
  shouldShowPersistentLiveOrderSummary,
} from "../utils/designStudioLiveOrderSummary";
import {
  createEmptyFutureShippingState,
  isFutureShippingStageUnlocked,
  isFutureShippingStepComplete,
  normalizeFutureShippingState,
  persistFutureShippingState,
  prefillFutureShippingContact,
  reconcileFutureShippingState,
  refreshFutureShippingQuote,
} from "../utils/designStudioFutureShipping";
import {
  buildFutureOrderCandidateV2,
  type FutureOrderCandidateBlocker,
  type FutureOrderCandidateUploadedStyleAuthorityV2,
  type FutureOrderCandidateV2BuildResult,
} from "../utils/futureOrderCandidate";
import {
  COMMUNITY_BATCH_CLOSED_MESSAGE,
  COMMUNITY_BATCH_CHECKING_MESSAGE,
  COMMUNITY_BATCH_CLOSED_REVIEW_MESSAGE,
  requestFutureOrderCartAdmission,
  resolveCommunityBatchClosureStatus,
} from "../utils/communityBatchOrderClosure";
import {
  createFutureOrderV2PaymentReviewHandoff,
  FUTURE_ORDER_V2_SIGN_IN_TO_PAY_MESSAGE,
  isFuturePaymentReviewStageUnlocked,
  type FutureOrderV2PaymentReviewHandoff,
} from "../utils/designStudioFuturePaymentReview";
import {
  prepareFutureOrderV2Submission,
  type FutureOrderV2PreparationAttempt,
} from "../utils/futureOrderV2Preparation";
import {
  authorizeFutureOrderV2Payment,
  executeFutureOrderV2Payment,
  readFutureOrderV2JsonBody,
  validatePreparedFutureOrderV2PaymentEligibility,
  type FutureOrderV2PaymentAttempt,
} from "../utils/futureOrderV2Payment";
import {
  recordFutureOrderV2Payment,
  verifyFutureOrderV2PixCheckout,
} from "../services/futureOrderV2PaymentRecordClient";
import { resumeFutureOrderV2PixReturn } from "../utils/futureOrderV2Pix";
import {
  resumeFutureOrderV2StripeReturn,
  stashFutureOrderV2OpenOrderId,
} from "../utils/futureOrderV2StripeReturn";
import { loadStripe } from "@stripe/stripe-js";
import { ensureCurrentAppVersion } from "../utils/appVersionCheck";
import {
  persistFutureOrderV2,
  type PrivateBatchPersistenceCapability,
  type PrivateBatchPersistenceCapabilityFactory,
} from "../services/futureOrderV2Persistence";
import {
  buildAuthoritativePhysicalOccurrences,
  activateFutureCatalogStyleSelection,
  createCatalogDesignSource,
  isValidUploadedDesignDraftSource,
  projectAuthoritativePhysicalOccurrences,
  type AuthoritativePhysicalOrderDiagnostic,
  type PhysicalGarmentOccurrence,
} from "../utils/designSourceState";
import {
  buildEffectiveUploadedJourneyGarmentTypeSelection,
  createUploadedDesignOperationCoordinator,
  createUploadedDesignSourceWhenReady,
  getUploadedDesignAdditionalGarmentTypes,
  getUploadedDesignCompositionNeedsReview,
  getUploadedDesignCompositionSignature,
  evaluateAuthoritativeUploadedDesignReadiness,
  getUploadedDesignRequiredStep1GarmentTypes,
  mergeUploadedDesignCompositionWithStep1,
  resolveAuthorityAfterSuccessfulUploadedDesignPreview,
  resolveFabricStepGarmentTypeSelection,
  runUploadedDesignOperation,
  UPLOADED_DESIGN_COMPOSITION_NEEDS_REVIEW_MESSAGE,
  UPLOADED_DESIGN_MISSING_REQUIRED_STEP1_GARMENTS_MESSAGE,
} from "../utils/uploadedDesignStep1";
import { useDesignStudioEffectiveJourneyComposition } from "../utils/useDesignStudioEffectiveJourneyComposition";
import {
  getPhysicalGarmentOccurrenceGeneration,
  reconcileGarmentTypeSelectionOccurrenceIdentities,
} from "../utils/physicalGarmentOccurrenceIdentity";
import {
  CustomerDesignUploadError,
  CustomerDesignUploadService,
} from "../services/customerDesignUploadService";
import { ensureCustomerUploadIdentity } from "../services/customerDesignUploadIdentity";
import { guestUploadedDesignOwnershipContinuity } from "../services/guestUploadedDesignOwnershipContinuity";
import { removeForeignUploadedDesignSources } from "../utils/foreignUploadedDesignSources";
import {
  deleteUploadedDesignBeforeSourceChange,
  deleteUploadedDesignCanonicalSource,
} from "../utils/uploadedDesignDeletionOrchestration";
import {
  coordinateUploadedSourceCleanup,
  createUploadedSourceCleanupCandidate,
  type UploadedSourceCleanupCandidate,
} from "../utils/designStyleUploadedSourceCleanup";
import { getFutureOrderV2HistorySafetyStatus } from "../services/futureOrderV2History";
import { designStylePrecanonicalUploadCleanupCoordinator } from "../utils/designStylePrecanonicalUploadCleanup";
import {
  cloneGarmentConstructionPricingResolution,
  createEmptyAdditionalGarmentConstructionState,
  reconcileAdditionalGarmentConstructionState,
  removeAdditionalGarmentConstruction,
} from "../utils/additionalGarmentConstructionState";
import {
  getBaseConstructionForGarmentKey,
  getBaseGarmentConstruction,
  getGarmentKeyForStep1Preset,
  getSelectedStep1PresetIds,
  getStep1BaseGarmentSpecs,
  getStep1LengthSwitchNote,
  getStep1LengthSwitchNoteForPreset,
  parseBaseGarmentTypeFromKey,
} from "../utils/garmentLengthVariant";
import {
  DEFAULT_FEMALE_SUIT_TROUSER_FIT_OPTION_ID,
  type FemaleSuitTrouserFitOptionId,
} from "../utils/suitCategoryConfig";
import {
  placeLengthSwitchedGarmentOnFabric,
  planGarmentLengthSwitch,
  previewLengthSwitchedOccurrences,
  type GarmentLengthSwitchPlan,
  type LengthSwitchFabricChoice,
} from "../utils/garmentLengthSwitch";
import { CATALOGUE_ADDITIONAL_GARMENT_TYPES, createCatalogueAdditionalGarmentSelection } from "../utils/additionalGarmentDomain";
import {
  CUSTOMER_SELECTABLE_GARMENT_TYPES,
  getStep1GarmentDisplayLabel,
  orderByCustomerSelectableGarmentType,
  resolveGarmentConstructionPricing,
  resolveGarmentConstructionPricingForOptionId,
} from "../utils/garmentConstructionPricing";
import { projectFutureCustomDetailsCatalogue } from "../utils/futureCustomDetailsCatalogue";
import {
  clearAllDecorativeFeatures,
  clearDecorativeFeatureAcrossGarments,
  expandLegacyDecorativeFeaturesOntoGarments,
  getGarmentKeysForDecorativeFeature,
  areAssignedMonogramNamesComplete,
  hasGarmentScopedDecorativeFeatureSelections,
  prefillMonogramTextForGarment,
  resolveShowStudioTraditionalAccessories,
  setDecorativeFeatureGarmentAssignment,
  setMonogramPlacementForGarment,
  setMonogramTextForGarment,
  sortTraditionalAccessories,
  type TraditionalAccessory,
} from "../utils/decorativePricing";
import {
  resolveFuturePhysicalGarmentRemovalAuthority,
  type FuturePhysicalGarmentRemovalBlockerCode,
} from "../utils/midProcessGarmentRemoval";
import {
  applyFuturePhysicalGarmentRemovalCommit,
  createRemovalStageRetentionLease,
  isCurrentAdditionalGarmentFabricOperation,
  isRemovalStageRetentionLeaseActive,
  preparePendingAdditionalGarmentCancellationCommit,
  prepareFuturePhysicalGarmentRemovalTransaction,
  projectFutureGarmentRemovalTransientPlan,
  type RemovalStageRetentionLease,
} from "../utils/midProcessGarmentRemovalIntegration";
import {
  FutureGarmentRemovalConfirmationDialog,
  projectFutureGarmentRemovalTargets,
  type FutureGarmentRemovalTarget,
} from "./FutureGarmentRemovalConfirmationDialog";
import { FutureOrderCancelConfirmationDialog } from "./FutureOrderCancelConfirmationDialog";
import { SummaryFabricChangeDependencyDialog } from "./SummaryFabricChangeDependencyDialog";

export interface DesignStudioViewProps {
  onAddToCart?: (item: Omit<CartItem, "id">) => void;
  openCartDrawer?: () => void;
  currentUser?: {
    email?: string;
    phone?: string;
    name: string;
    ownerUid?: string;
  } | null;
  orderContext?: OrderContext | null;
  styles?: StyleCategory[];
  fabrics?: Fabric[];
  customers?: Customer[];
  setCustomers?: React.Dispatch<React.SetStateAction<Customer[]>>;
  initialStyleId?: string | null;
  initialFabricCode?: string | null;
  clearInitialPreset?: () => void;
  /** Shown after a gallery look has been saved into this studio session. */
  loadedLookBanner?: string | null;
  /** JSON list of gallery card id corrections applied for this look. */
  loadedLookCorrections?: string | null;
  onStartFreshIndividualOrder?: () => void;
  /**
   * Starts the homepage Join flow for another community batch. Used only by
   * the closed-batch notice's "Join next open batch" button.
   */
  onJoinCommunityBatch?: (batch: Batch) => void;
  /** Test-only dependency seam; production uses the Firebase-backed repository. */
  futureDraftRepository?: AuthenticatedFutureDraftRepository;
  /** Test-only deterministic replacement for the production autosave timer. */
  futureDraftAutosaveScheduler?: {
    schedule(callback: () => void, delayMs: number): unknown;
    cancel(handle: unknown): void;
  };
  /**
   * Narrow test seam for exercising the mounted V2 preparation/payment
   * continuation guards. Production callers never provide this.
   */
  futureOrderV2TestHooks?: {
    buildCurrentCandidate?: () => FutureOrderCandidateV2BuildResult;
    persist?: typeof persistFutureOrderV2;
    authorizePayment?: typeof authorizeFutureOrderV2Payment;
    recordPayment?: typeof recordFutureOrderV2Payment;
    onActions?: (actions: {
      seedPaymentReview: (handoff: FutureOrderV2PaymentReviewHandoff) => void;
      prepare: () => Promise<void>;
      executePayment: () => Promise<void>;
      pay: () => Promise<void>;
    }) => void;
  };
}

const getCustomerDesignUploadErrorMessage = (error: unknown): string => {
  if (!(error instanceof CustomerDesignUploadError)) {
    return "We could not update your design image. Please try again.";
  }

  switch (error.code) {
    case "UNSUPPORTED_FILE_TYPE":
      return "Please upload a JPEG, PNG, or WebP image.";
    case "FILE_TOO_LARGE":
      return "Your image must be 5 MB or smaller.";
    case "IMAGE_DIMENSIONS_TOO_LARGE":
      return "Your image is too large. Please use an image no larger than 4096px on either side.";
    case "IMAGE_DECODE_FAILED":
      return "We couldn't read this image. Please choose another file.";
    case "UPLOAD_IDENTITY_UNAVAILABLE":
      return "Secure uploads are unavailable right now. Please try again.";
    case "READ_NOT_AUTHORIZED":
    case "READ_FAILED":
      return "Your design preview is unavailable right now. Your saved design is still available.";
    case "DELETE_NOT_AUTHORIZED":
    case "DELETE_FAILED":
      return "Your private design image could not be removed. Please try again later.";
    default:
      return "We could not upload your design. Please try again.";
  }
};

/** Stage where garment removal was requested; retention lease only for summary/payment. */
type FutureGarmentRemovalOriginStage = DesignStudioStageId;

type FutureGarmentRemovalDialogRequest = {
  target: FutureGarmentRemovalTarget;
  expectedAuthoritySignature: string;
  originStage: FutureGarmentRemovalOriginStage;
  confirmationGeneration: number;
  opener: HTMLButtonElement | null;
  sessionIdentityKey: string;
};

type FutureGarmentRemovalFocusRequest =
  | {
      kind: "cancel";
      confirmationGeneration: number;
      originStage: FutureGarmentRemovalOriginStage;
      opener: HTMLButtonElement | null;
      sessionIdentityKey: string;
    }
  | {
      kind: "removed";
      confirmationGeneration: number;
      originStage: FutureGarmentRemovalOriginStage;
      suggestedGarmentKey: string | null;
      authoritySignature: string;
      removalGeneration: number;
      sessionIdentityKey: string;
    }
  | {
      kind: "stale";
      confirmationGeneration: number;
      originStage: FutureGarmentRemovalOriginStage;
      sessionIdentityKey: string;
    };

type FutureGarmentRemovalAnnouncement = {
  kind: "success" | "error";
  message: string;
  generation: number;
} | null;

const LAST_GARMENT_REMOVAL_MESSAGE =
  "At least one garment must remain in your order.";

const getFutureGarmentRemovalBlockerMessage = (
  code: FuturePhysicalGarmentRemovalBlockerCode,
): string => {
  switch (code) {
    case "LAST_GARMENT_REMOVAL_FORBIDDEN":
      return LAST_GARMENT_REMOVAL_MESSAGE;
    case "DEPENDENT_ADDITIONAL_GARMENT_PRESENT":
      return "Remove the dependent added garment first, then try again.";
    case "PROTECTED_SOURCE_MUTATION_PENDING":
      return "Wait for the current design update to finish, then try again.";
    case "UPLOAD_SOURCE_NOT_CONFIRMED":
    case "UPLOAD_COMPOSITION_MIRROR_MISMATCH":
    case "UPLOAD_ADDITIONAL_TYPES_MIRROR_MISMATCH":
      return "Review the current uploaded design before removing this garment.";
    case "AUTHORITATIVE_ORDER_INVALID":
    case "TARGET_GARMENT_NOT_FOUND":
    case "TARGET_GARMENT_AMBIGUOUS":
    case "TARGET_MEMBERSHIP_INVALID":
    case "POST_REMOVAL_AUTHORITY_INVALID":
      return "We couldn’t safely remove this garment. Close this message and review your order.";
  }
};

const findElementByExactDataValue = <T extends HTMLElement>(
  attribute: string,
  value: string,
  originStage?: FutureGarmentRemovalOriginStage,
): T | null => {
  if (typeof document === "undefined") return null;
  return (
    Array.from(document.querySelectorAll<T>(`[${attribute}]`)).find(
      (element) =>
        element.getAttribute(attribute) === value &&
        (!originStage ||
          element.getAttribute("data-garment-removal-origin-stage") ===
            originStage),
    ) || null
  );
};

interface FutureDesignStyleRuntimeHydration {
  readonly identityKey: string;
  readonly identityGeneration: number;
  readonly runtimeGeneration: number;
  readonly result: DesignStyleDraftHydrationResult;
  readonly fingerprint: string;
}

const browserFutureDraftAutosaveScheduler = {
  schedule: (callback: () => void, delayMs: number): unknown =>
    window.setTimeout(callback, delayMs),
  cancel: (handle: unknown): void => {
    window.clearTimeout(handle as number);
  },
};

interface FutureDesignStyleMutationAuthority {
  readonly identityKey: string;
  readonly identityGeneration: number;
  readonly runtimeGeneration: number;
  readonly hydration: DesignStyleDraftHydrationResult;
  readonly activeOccurrences: readonly PhysicalGarmentOccurrence[];
  readonly occurrenceTargets: readonly DesignStyleStepClearMutationRequest["target"][];
  readonly activeTarget: DesignStyleStepClearMutationRequest["target"] | null;
  readonly authority: ReturnType<typeof buildDesignStyleDraftValidationAuthority>;
  readonly stepIsActive: boolean;
}

interface FutureDesignStyleUploadUiState {
  readonly garmentKey: string;
  readonly occurrenceToken: string;
  readonly operationGeneration: number;
  readonly status: "pending" | "success" | "error";
  readonly message?: string;
  readonly previewUrl?: string;
  readonly uploadedSourceRef?: string;
  readonly sourceKey?: string;
}

const getFutureDesignStyleHydrationFingerprint = (
  result: DesignStyleDraftHydrationResult,
): string =>
  JSON.stringify({
    status: result.status,
    envelope: result.envelope,
    canAutosave: result.canAutosave,
    destructiveNormalizationProhibited:
      result.destructiveNormalizationProhibited,
    authorityPending: result.authorityPending,
    reviewRequired: result.reviewRequired,
    shouldPersistEnvelope: result.shouldPersistEnvelope,
    reconciliation: result.reconciliation,
    validation: result.validation,
    diagnostics: result.diagnostics,
    legacyScalarFingerprint: result.legacyScalarFingerprint,
  });

const EMPTY_ADDITIONAL_GARMENT_DESIGN_STYLE_CATALOGUE: readonly DesignStyleStepCatalogueEntry[] =
  [];

export default function DesignStudioView({
  currentUser,
  orderContext,
  styles = [],
  fabrics = [],
  initialStyleId,
  initialFabricCode,
  clearInitialPreset,
  loadedLookBanner,
  loadedLookCorrections,
  onStartFreshIndividualOrder,
  onJoinCommunityBatch,
  futureDraftRepository,
  futureDraftAutosaveScheduler,
  futureOrderV2TestHooks,
}: DesignStudioViewProps) {
  const activeFutureDraftAutosaveScheduler =
    futureDraftAutosaveScheduler ?? browserFutureDraftAutosaveScheduler;
  const [guestDraftHydrated, setGuestDraftHydrated] = useState<boolean>(false);
  const [hydratedOrderContext, setHydratedOrderContext] =
    useState<OrderContext | null>(null);
  const [persistedOrderContextStatus, setPersistedOrderContextStatus] =
    useState<"resolving" | "empty" | "valid" | "invalid" | "unavailable">(
      "resolving",
    );
  const [firebaseDraftAuth, setFirebaseDraftAuth] = useState<{
    resolved: boolean;
    user: User | null;
  }>({ resolved: false, user: null });
  const [futureDraftFabricIntegrityBlockers, setFutureDraftFabricIntegrityBlockers] =
    useState<AuthoritativePhysicalOrderDiagnostic[]>([]);
  const [futureDraftPersistenceStatus, setFutureDraftPersistenceStatus] =
    useState<AuthenticatedFutureDraftIntegrationStatus>("resolving");
  const [futureDraftPersistenceReason, setFutureDraftPersistenceReason] =
    useState<string | null>(null);
  const [
    futureRemovedGuestUploadGarmentKeys,
    setFutureRemovedGuestUploadGarmentKeys,
  ] = useState<readonly string[]>([]);
  const [designStyleFailedRestoreNotice, setDesignStyleFailedRestoreNotice] =
    useState(false);
  const cloudFutureDraftRevisionRef = useRef<number | null>(null);
  const cloudFutureDraftSaveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const futureDraftIdentityGenerationRef = useRef(0);
  const futureDraftHydrationRequestGenerationRef = useRef(0);
  const futureDraftAutosaveGenerationRef = useRef(0);
  /** Owner uid that painted from local before customer/cloud sync finished. */
  const localOnlyHydrationOwnerUidRef = useRef<string | null>(null);
  /**
   * When set (including `null` for a cleared cloud draft), the next hydration
   * pass applies this payload without waiting on synchronize again.
   */
  const pendingCloudReconcileDraftRef = useRef<
    GuestDesignDraft | null | undefined
  >(undefined);
  const authenticatedCloudSyncDoneRef = useRef(false);
  // Retain only stable identity and known visibility. This survives a private
  // listener reset without retaining any protected display data.
  const retainedGroupOrderIdentityRef = useRef<
    | {
        identity: GroupRoleOrderIdentity;
        visibility: "PRIVATE" | "PUBLIC" | "unknown";
      }
    | null
  >(null);
  const privateAuthorizationRef = useRef({
    generation: 0,
    identityKey: null as string | null,
    isPrivate: false,
  });
  const authenticatedCloudDraftAuthorityEstablishedRef = useRef(false);
  const authenticatedCloudDraftUserMutationRef = useRef(false);
  const awaitingFreshAuthenticatedDraftMutationRef = useRef(false);
  const futureDesignStyleRuntimeGenerationRef = useRef(0);
  const futureDesignStyleDraftHydrationRef =
    useRef<FutureDesignStyleRuntimeHydration | null>(null);
  const [futureDesignStyleDraftHydration, setFutureDesignStyleDraftHydration] =
    useState<FutureDesignStyleRuntimeHydration | null>(null);
  const [futureActiveDesignStyleOccurrence, setFutureActiveDesignStyleOccurrence] =
    useState<DesignStyleStepClearMutationRequest["target"] | null>(null);
  const futureDesignStyleAssignmentFeedbackIdRef = useRef(0);
  const [futureDesignStyleAssignmentFeedback, setFutureDesignStyleAssignmentFeedback] =
    useState<{
      readonly target: DesignStyleStepClearMutationRequest["target"];
      readonly eventId: number;
    } | null>(null);
  const previousFutureDesignStyleOccurrenceOrderRef = useRef<
    readonly DesignStyleStepClearMutationRequest["target"][]
  >([]);
  const [futureDesignStyleMutationError, setFutureDesignStyleMutationError] =
    useState<string | null>(null);
  const [futurePaymentReviewHandoff, setFuturePaymentReviewHandoff] =
    useState<FutureOrderV2PaymentReviewHandoff | null>(null);
  const [
    futurePaymentReviewRemovalRefreshNonce,
    setFuturePaymentReviewRemovalRefreshNonce,
  ] = useState(0);
  const [futureOrderV2AddToCartStatus, setFutureOrderV2AddToCartStatus] =
    useState<"idle" | "added" | "already_present">("idle");
  const futureOrderV2PreparationRef =
    useRef<FutureOrderV2PreparationAttempt | null>(null);
  // A successful PRIVATE preparation is bound to the exact post-refresh
  // discovery capability, not to the authorization that happened to exist
  // when the Prepare button was pressed.
  const futureOrderV2PreparationPrivateCapabilityRef =
    useRef<PrivateBatchPersistenceCapability | null>(null);
  const futureOrderV2PreparationPersonalizedAuthorityRef = useRef<
    Extract<
      PersonalizedGroupAuthority,
      { status: "FINAL_PUBLIC" | "FINAL_PRIVATE" }
    > | null
  >(null);
  const futureOrderV2PreparationInFlightRef = useRef(false);
  const futureOrderV2PaymentAttemptRef =
    useRef<FutureOrderV2PaymentAttempt | null>(null);
  const futureOrderV2PaymentInFlightRef = useRef(false);
  const futureOrderV2PaymentRecordInFlightRef = useRef(false);
  const futureOrderV2PayInFlightRef = useRef(false);
  const [futurePaymentReviewTransitionBlockers, setFuturePaymentReviewTransitionBlockers] =
    useState<readonly FutureOrderCandidateBlocker[]>([]);
  const futureDesignStyleMutationAuthorityRef =
    useRef<FutureDesignStyleMutationAuthority | null>(null);
  const futureDesignStyleUploadOperationStateRef =
    useRef<DesignStyleUploadOperationState>(
      createDesignStyleUploadOperationState(),
    );
  const [futureDesignStyleUploadUiByGarmentKey, setFutureDesignStyleUploadUiByGarmentKey] =
    useState<Readonly<Record<string, FutureDesignStyleUploadUiState>>>({});
  const [futureUploadedDesignSourcesByUploadedSourceRef, setFutureUploadedDesignSourcesByUploadedSourceRef] =
    useState<Readonly<Record<string, UploadedDesignSource>>>({});
  const futureUploadedDesignSourcesByUploadedSourceRefRef = useRef<
    Readonly<Record<string, UploadedDesignSource>>
  >({});
  const [futureUploadedDesignAccessProvedBySourceKey, setFutureUploadedDesignAccessProvedBySourceKey] =
    useState<Readonly<Record<string, true>>>({});
  const futureUploadedDesignAccessProvedBySourceKeyRef = useRef(
    futureUploadedDesignAccessProvedBySourceKey,
  );
  futureUploadedDesignAccessProvedBySourceKeyRef.current =
    futureUploadedDesignAccessProvedBySourceKey;
  const [futureUploadedDesignRestoreFailedBySourceKey, setFutureUploadedDesignRestoreFailedBySourceKey] =
    useState<Readonly<Record<string, true>>>({});
  const futureUploadedDesignRestoreFailedBySourceKeyRef = useRef(
    futureUploadedDesignRestoreFailedBySourceKey,
  );
  futureUploadedDesignRestoreFailedBySourceKeyRef.current =
    futureUploadedDesignRestoreFailedBySourceKey;
  const [futureRestoredUploadedPreviewByOccurrenceToken, setFutureRestoredUploadedPreviewByOccurrenceToken] =
    useState<Readonly<Record<string, string>>>({});
  const futureRestoredUploadedPreviewUrlByOccurrenceTokenRef = useRef<
    Record<string, string>
  >({});
  const replaceFutureUploadedDesignSources = (
    sources: Readonly<Record<string, UploadedDesignSource>>,
  ) => {
    futureUploadedDesignSourcesByUploadedSourceRefRef.current = sources;
    setFutureUploadedDesignSourcesByUploadedSourceRef(sources);
  };
  const revokeRestoredUploadedDesignPreviews = () => {
    Object.values(
      futureRestoredUploadedPreviewUrlByOccurrenceTokenRef.current,
    ).forEach((previewUrl) => URL.revokeObjectURL(previewUrl));
    futureRestoredUploadedPreviewUrlByOccurrenceTokenRef.current = {};
    setFutureRestoredUploadedPreviewByOccurrenceToken({});
  };
  const futureDesignStyleUploadPreviewUrlByGarmentKeyRef = useRef<
    Record<string, string>
  >({});
  const futureDesignStyleDetachedSourceLifecycleRef =
    useRef<UploadedDesignStyleDetachLifecycleOutcome | null>(null);
  const lastPersistedFutureDraftRef = useRef<GuestDesignDraft | null>(null);
  const latestSaveableDraftRef = useRef<GuestDesignDraft | null>(null);
  /**
   * The saved order this active Studio draft belongs to (set by Continue or a
   * successful Save Order). Autosave rebuilds the draft from Studio state, so
   * the id lives here and is written into every autosaved draft.
   */
  const linkedSavedOrderIdRef = useRef<string | null>(null);
  /** A Save Order tap waiting for autosave to produce a saveable draft. */
  const queuedSaveOrderRef = useRef<{
    focus: SaveOrderFocusTarget | null;
    timer: ReturnType<typeof setTimeout> | null;
  } | null>(null);
  const savedStudioOrders = useSavedStudioOrders();
  const [saveOrderBusy, setSaveOrderBusy] = useState(false);
  const [saveOrderConfirmationOpen, setSaveOrderConfirmationOpen] =
    useState(false);
  const [saveOrderRestoreFocus, setSaveOrderRestoreFocus] =
    useState<SaveOrderFocusTarget | null>(null);
  const lastDesignStylePersistenceAcknowledgementRef = useRef<
    ReturnType<typeof createDesignStylePersistenceAcknowledgement>
  >(null);
  const uploadedSourceCleanupCandidatesRef = useRef<
    Map<
      string,
      {
        readonly candidate: UploadedSourceCleanupCandidate;
        readonly reference: CustomerDesignUploadReference;
        readonly confirmation: {
          readonly sourceKey: string;
          readonly uploadedSourceRef: string;
          readonly ownerUid: string;
        } | null;
      }
    >
  >(new Map());
  const uploadedSourceCleanupInFlightRef = useRef(new Set<string>());
  const lastScheduledFutureDraftRef = useRef<GuestDesignDraft | null>(null);
  const preservedInvalidHydratedDraftFabricAllocationsRef = useRef<
    FabricAllocation[] | null
  >(null);
  const preservedInvalidHydratedMeasurementsRef = useRef<
    Extract<FutureMeasurementHydrationResult, { status: "invalid" }> | null
  >(null);
  const [futureMeasurementHydrationInvalid, setFutureMeasurementHydrationInvalid] =
    useState(false);
  const blockedPersistedFabricHydrationRef = useRef<{
    rawFabricAllocations: unknown;
    diagnostic: InvalidPersistedFabricAllocationDiagnostic;
  } | null>(null);
  const businessSettings = useAppStore((state) => state.businessSettings);
  const designStyleCategories = useAppStore(
    (state) => state.designStyleCategories,
  );
  const isLoadingData = useAppStore((state) => state.isLoadingData);
  const stylesLoadState = useAppStore((state) => state.stylesLoadState);
  const fabricsLoadState = useAppStore((state) => state.fabricsLoadState);
  const retryFabricsSubscription = useAppStore(
    (state) => state.retryFabricsSubscription,
  );
  const storeBatches = useAppStore((state) => state.batches);
  const hasLoadedStoreBatches = useAppStore((state) => state.hasLoadedBatches);
  // Batch id that already received the load-time "batch is closed" toast.
  const closedBatchToastIdRef = useRef<string | null>(null);
  const storeCustomGroups = useAppStore((state) => state.customGroups);
  const customGroupAccessById = useAppStore(
    (state) => state.customGroupAccessById,
  );
  const customGroupPrivateAccessReady = useAppStore(
    (state) => state.customGroupPrivateAccessReady,
  );
  const customGroupPrivateAccessGeneration = useAppStore(
    (state) => state.customGroupPrivateAccessGeneration,
  );
  const setNotification = useAppStore((state) => state.setNotification);
  const requestSiteFeedbackOpen = useAppStore(
    (state) => state.requestSiteFeedbackOpen,
  );
  const orderFeedbackSessionIdRef = useRef(
    `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
  );
  const customDetailCatalog = useAppStore(
    (state: any) => state.customDetailCatalog,
  );
  const futureDraftIdentity = useMemo<AuthenticatedFutureDraftIdentity>(
    () =>
      resolveAuthenticatedFutureDraftIdentity({
        authResolved: firebaseDraftAuth.resolved,
        firebaseUser: firebaseDraftAuth.user,
        customer: currentUser,
      }),
    [firebaseDraftAuth, currentUser],
  );
  const futureDraftIdentityKey =
    futureDraftIdentity.status === "authenticated" ||
    futureDraftIdentity.status === "pending_authenticated"
      ? `authenticated:${futureDraftIdentity.ownerUid}`
      : futureDraftIdentity.status === "blocked"
        ? `blocked:${futureDraftIdentity.reason}`
        : futureDraftIdentity.status;
  const [garmentTypeSelection, setGarmentTypeSelection] =
    useState<GarmentTypeStepSelection>(
      () =>
        createDormantDesignStudioJourneyState({
          normalizedCustomDetailCatalog: normalizeCustomDetailCatalog([]),
        }).garmentTypeSelection,
    );
  const garmentTypeStageCompletion =
    getGarmentTypeStageCompletion(garmentTypeSelection);
  const [futureStageId, setFutureStageId] =
    useState<DesignStudioStageId>("garment_type");
  const [galleryStyleId, setGalleryStyleId] = useState<string | null>(() => {
    if (typeof window === "undefined") return initialStyleId ?? null;
    return readGalleryStyleId(window.location.search) || initialStyleId || null;
  });
  const [galleryStyleDismissed, setGalleryStyleDismissed] = useState(false);
  const [galleryReplaceConfirmed, setGalleryReplaceConfirmed] = useState(false);
  const galleryAssignAttemptRef = useRef<string | null>(null);
  const galleryAssignRef = useRef<
    (requests: readonly DesignStyleStepCatalogMutationRequest[]) => void
  >(() => {});
  const futureStageNavigationRequestIdRef = useRef(0);
  const [futureStageNavigationRequest, setFutureStageNavigationRequest] =
    useState<DesignStudioNavigationRequest | null>(null);
  const futureStageNavigationTargetRef = useRef<HTMLElement | null>(null);
  const futureStageBottomTargetRef = useRef<HTMLDivElement | null>(null);
  const fabricReentryBaselineRef = useRef<FabricReentryBaseline | null>(null);
  const fabricReentryDetectInputsRef = useRef<{
    garmentTypeSelection: GarmentTypeStepSelection;
    fabricAllocationState: FabricAllocationState;
    requiredPhysicalOccurrences?: readonly PhysicalGarmentOccurrence[];
    fabricHistoricallyVisited: boolean;
    fabricStageComplete: boolean;
    designStyleComplete: boolean;
    firstIncompleteDesignStyleOccurrenceToken: string | null;
    labelForGarmentKey: (garmentKey: string, garmentType: string) => string;
  } | null>(null);
  const [activeContextualReentryGuidance, setActiveContextualReentryGuidance] =
    useState<ContextualReentryGuidance | null>(null);
  const [fabricUnassignedFocusRequest, setFabricUnassignedFocusRequest] =
    useState<{ id: number; garmentKey: string } | null>(null);
  const [designStyleIncompleteFocusRequest, setDesignStyleIncompleteFocusRequest] =
    useState<{ id: number; occurrenceToken: string } | null>(null);
  /** Transient Summary section-Edit jump into Step 7 (never persisted). */
  const [measurementGroupFocusRequest, setMeasurementGroupFocusRequest] =
    useState<MeasurementGroupFocusRequest | null>(null);
  /** Private Batch minimum 10-garment warning modal. */
  const [privateBatchMinModalOpen, setPrivateBatchMinModalOpen] = useState(false);
  useReportDesignStudioBlockingOverlay(
    "private-batch-minimum-warning",
    privateBatchMinModalOpen,
  );
  /**
   * Only explicit customer navigation is routed through this helper. Hydration,
   * safety correction, and modal/sub-flow state updates continue to set the
   * stage directly so they preserve their existing context.
   */
  const navigateToFutureStage = useCallback(
    (
      stage: DesignStudioStageId,
      target: DesignStudioNavigationTarget = getMainStageNavigationTarget(),
    ) => {
      const detectInputs = fabricReentryDetectInputsRef.current;
      let effectiveStage = stage;
      let effectiveTarget = target;
      let redirectedForIncompleteFabric = false;
      let redirectedForIncompleteDesignStyle = false;

      if (
        detectInputs &&
        !detectInputs.fabricStageComplete &&
        effectiveStage !== "garment_type" &&
        effectiveStage !== "fabric"
      ) {
        effectiveStage = "fabric";
        redirectedForIncompleteFabric = true;
      } else if (
        detectInputs &&
        !detectInputs.designStyleComplete &&
        effectiveStage !== "garment_type" &&
        effectiveStage !== "fabric" &&
        effectiveStage !== "design_style"
      ) {
        effectiveStage = "design_style";
        redirectedForIncompleteDesignStyle = true;
      }

      const reentryGuidance =
        effectiveStage === "fabric" && detectInputs
          ? detectFabricContextualReentryGuidance({
              baseline: fabricReentryBaselineRef.current,
              fabricHistoricallyVisited: detectInputs.fabricHistoricallyVisited,
              garmentTypeSelection: detectInputs.garmentTypeSelection,
              fabricAllocationState: detectInputs.fabricAllocationState,
              requiredPhysicalOccurrences:
                detectInputs.requiredPhysicalOccurrences,
              labelForGarmentKey: detectInputs.labelForGarmentKey,
            })
          : null;

      if (effectiveStage === "fabric" && detectInputs) {
        const focusGarmentKey =
          effectiveTarget.kind === "fabric_unassigned"
            ? effectiveTarget.garmentKey
            : (reentryGuidance?.focusGarmentKey ??
              (redirectedForIncompleteFabric ||
              effectiveTarget.kind === "validation_target"
                ? getFirstUnassignedFabricGarmentKey({
                    garmentTypeSelection: detectInputs.garmentTypeSelection,
                    fabricAllocationState: detectInputs.fabricAllocationState,
                    requiredPhysicalOccurrences:
                      detectInputs.requiredPhysicalOccurrences,
                  })
                : null));
        if (focusGarmentKey) {
          effectiveTarget = getFabricUnassignedNavigationTarget(focusGarmentKey);
        }
      }

      if (effectiveStage === "design_style" && detectInputs) {
        const focusOccurrenceToken =
          effectiveTarget.kind === "design_style_incomplete"
            ? effectiveTarget.occurrenceToken
            : redirectedForIncompleteDesignStyle ||
                effectiveTarget.kind === "validation_target"
              ? detectInputs.firstIncompleteDesignStyleOccurrenceToken
              : null;
        if (focusOccurrenceToken) {
          effectiveTarget =
            getDesignStyleIncompleteNavigationTarget(focusOccurrenceToken);
        }
      }

      // A Step 7 group jump only makes sense if we actually land on Step 7.
      if (
        effectiveTarget.kind === "measurement_group" &&
        effectiveStage !== "measurement"
      ) {
        effectiveTarget = getMainStageNavigationTarget();
      }

      futureStageNavigationRequestIdRef.current += 1;
      setFutureStageId(effectiveStage);
      setFutureStageNavigationRequest(
        createDesignStudioNavigationRequest({
          id: futureStageNavigationRequestIdRef.current,
          stage: effectiveStage,
          target: effectiveTarget,
          reentryGuidance,
        }),
      );
    },
    [],
  );
  const promptOrderFeedbackAfterSuccessfulContinue = (
    fromStageId: DesignStudioStageId,
    toStageId: DesignStudioStageId,
  ) => {
    const draftKey = `${futureDraftIdentityKey}:${orderFeedbackSessionIdRef.current}`;
    const storage =
      typeof window !== "undefined" ? window.sessionStorage : null;
    const decision = decideOrderFeedbackPromptAfterNavigation({
      draftKey,
      fromStageId,
      toStageId,
      state: readOrderFeedbackPromptState(storage, draftKey),
    });
    if (!decision.shouldOpen || !decision.trigger) return;
    writeOrderFeedbackPromptState(storage, draftKey, decision.nextState);
    requestSiteFeedbackOpen({
      source: "order_flow",
      trigger: decision.trigger,
      draftKey,
    });
  };
  const futureGarmentRemovalGenerationRef = useRef(0);
  const futureGarmentRemovalStageRetentionLeaseRef =
    useRef<RemovalStageRetentionLease | null>(null);
  const summaryEditReturnGenerationRef = useRef(0);
  /** M2: the return lease and its trip phase (approach / focus / detour). */
  const [summaryEditReturnTrip] = useState(() =>
    createSummaryEditReturnTripController(DESIGN_STUDIO_STEPS.map((step) => step.id)),
  );
  const [summaryFabricChangePending, setSummaryFabricChangePending] = useState<{
    garmentKey: string;
    garmentLabel: string;
  } | null>(null);
  const [futureOrderCancelDialogOpen, setFutureOrderCancelDialogOpen] =
    useState(false);
  const [futureOrderCancelConfirming, setFutureOrderCancelConfirming] =
    useState(false);
  const futureGarmentRemovalConfirmationGenerationRef = useRef(0);
  const futureGarmentRemovalProcessedGenerationRef = useRef<number | null>(null);
  const futureGarmentRemovalConfirmingRef = useRef(false);
  const futureGarmentRemovalDialogRequestRef =
    useRef<FutureGarmentRemovalDialogRequest | null>(null);
  const [futureGarmentRemovalDialogRequest, setFutureGarmentRemovalDialogRequest] =
    useState<FutureGarmentRemovalDialogRequest | null>(null);
  const [futureGarmentRemovalDialogError, setFutureGarmentRemovalDialogError] =
    useState<string | null>(null);
  const [futureGarmentRemovalDialogConfirming, setFutureGarmentRemovalDialogConfirming] =
    useState(false);
  const [futureGarmentRemovalFocusRequest, setFutureGarmentRemovalFocusRequest] =
    useState<FutureGarmentRemovalFocusRequest | null>(null);
  const [futureGarmentRemovalAnnouncement, setFutureGarmentRemovalAnnouncement] =
    useState<FutureGarmentRemovalAnnouncement>(null);
  const previousFutureStageIdRef = useRef<DesignStudioStageId>(futureStageId);
  const previousFutureGarmentRemovalSessionIdentityRef = useRef(
    futureDraftIdentityKey,
  );
  const [highestUnlockedStageIndex, setHighestUnlockedStageIndex] =
    useState(0);
  const [futureAiTryOnWorkflow, setFutureAiTryOnWorkflow] =
    useState<AiTryOnWorkflowStateV1>(createEmptyAiTryOnWorkflowState);
  /** A Try-on preview is generating; the step hides its skip button. */
  const [aiTryOnGenerating, setAiTryOnGenerating] = useState(false);
  const [wearerOrder, setWearerOrder] = useState(createEmptyWearerOrder);
  /** Step 7 people panel: wearers whose name is typed but not yet saved (Save / blur). */
  const [unsavedWearerNameIds, setUnsavedWearerNameIds] = useState<readonly string[]>(
    () => [],
  );
  /** People panel open (Add a person / 2+ people). */
  const [, setMeasurementPeopleUiOpen] = useState(false);
  /**
   * Set when Step 7 Add Garment leaves Measurement for the Step 5 Additional
   * Garment chooser, so the remounted people panel opens expanded on return.
   * Consumed when the panel reports it is open.
   */
  const [measurementResumePeopleExpanded, setMeasurementResumePeopleExpanded] =
    useState(false);
  const [activeWearerId, setActiveWearerId] = useState<string | null>(null);
  const pendingResumeScrollYRef = useRef<number | null>(null);
  /** Set when a saved draft is applied so refresh scrolls to that step. */
  const pendingRestoreStageAnchorRef = useRef(false);
  const [hydratedMeasurementGarmentKey, setHydratedMeasurementGarmentKey] =
    useState<string | null>(null);
  const [measurementPersistFlushNonce, setMeasurementPersistFlushNonce] =
    useState(0);
  const futureDraftAutosaveDelayMsRef = useRef(250);
  const [futureShippingState, setFutureShippingState] =
    useState<FutureShippingStateV1>(createEmptyFutureShippingState);
  const [futureSelectedStyleId, setFutureSelectedStyleId] = useState<
    string | null
  >(null);
  const [futureDesignSource, setFutureDesignSource] =
    useState<DesignSource | null>(null);
  const [futureConfirmedDesignSourceKey, setFutureConfirmedDesignSourceKey] =
    useState<string | null>(null);
  const futureGarmentRemovalSessionIdentityKey = futureDraftIdentityKey;
  const [femaleSuitTrouserFitPreference, setFemaleSuitTrouserFitPreference] =
    useState<FemaleSuitTrouserFitOptionId>(
      DEFAULT_FEMALE_SUIT_TROUSER_FIT_OPTION_ID,
    );
  const [futurePriceActivatedFabricCode, setFuturePriceActivatedFabricCode] =
    useState<string | null>(null);
  const [uploadedDesignReference, setUploadedDesignReference] =
    useState<CustomerDesignUploadReference | null>(null);
  const [uploadedDesignComposition, setUploadedDesignComposition] = useState<
    FabricCapacityGarmentSpec[]
  >([]);
  const [uploadedDesignAdditionalGarmentTypes, setUploadedDesignAdditionalGarmentTypes] =
    useState<FabricGarmentType[]>([]);
  const [uploadedDesignDemographic, setUploadedDesignDemographic] =
    useState<CustomDetailDemographic | null>(null);
  const [uploadedDesignPreviewUrl, setUploadedDesignPreviewUrl] = useState<
    string | null
  >(null);
  const uploadedDesignPreviewUrlRef = useRef<string | null>(null);
  const [uploadedDesignPreviewReferenceId, setUploadedDesignPreviewReferenceId] =
    useState<string | null>(null);
  const [, setUploadedDesignError] = useState("");
  const [isUploadingDesign, setIsUploadingDesign] = useState(false);
  const [isReplacingDesign, setIsReplacingDesign] = useState(false);
  const uploadedDesignOperationCoordinatorRef = useRef(
    createUploadedDesignOperationCoordinator(),
  );
  const uploadedDesignOperationGenerationRef = useRef<number | null>(null);
  const uploadedDesignOperationPendingRef = useRef(false);
  const [isRemovingDesign, setIsRemovingDesign] = useState(false);
  const uploadedDesignDeletionInFlightRef = useRef(false);
  const uploadedDesignDeletionGenerationRef = useRef(0);
  const [pendingCatalogStyleId, setPendingCatalogStyleId] = useState<
    string | null
  >(null);
  const [, setIsLoadingUploadedDesignPreview] = useState(false);

  const publishFutureDesignStyleHydration = useCallback(
    ({
      identityKey,
      identityGeneration,
      result,
    }: {
      identityKey: string;
      identityGeneration: number;
      result: DesignStyleDraftHydrationResult;
    }): FutureDesignStyleRuntimeHydration => {
      const fingerprint = getFutureDesignStyleHydrationFingerprint(result);
      const current = futureDesignStyleDraftHydrationRef.current;
      if (
        current?.identityKey === identityKey &&
        current.identityGeneration === identityGeneration &&
        current.fingerprint === fingerprint
      ) {
        return current;
      }
      const next: FutureDesignStyleRuntimeHydration = {
        identityKey,
        identityGeneration,
        runtimeGeneration: ++futureDesignStyleRuntimeGenerationRef.current,
        result,
        fingerprint,
      };
      futureDesignStyleDraftHydrationRef.current = next;
      setFutureDesignStyleDraftHydration(next);
      return next;
    },
    [],
  );

  const clearFutureDesignStyleRuntimeHydration = useCallback(() => {
    futureDesignStyleRuntimeGenerationRef.current += 1;
    futureDesignStyleDraftHydrationRef.current = null;
    futureDesignStyleMutationAuthorityRef.current = null;
    setFutureDesignStyleDraftHydration(null);
    setFutureActiveDesignStyleOccurrence(null);
    setFutureDesignStyleAssignmentFeedback(null);
    previousFutureDesignStyleOccurrenceOrderRef.current = [];
    setFutureDesignStyleMutationError(null);
  }, []);

  const computedActiveBatch = getCurrentCommunityBatch(storeBatches || []);
  const defaultCtx: OrderContext = computedActiveBatch
    ? {
        orderType: "Community",
        batchId: computedActiveBatch.id,
        batchName: computedActiveBatch.name,
        closingDate: computedActiveBatch.endDate,
        deliveryWindow: computedActiveBatch.estimatedDelivery || "",
        pickupLocation:
          computedActiveBatch.pickupLocation ||
          businessSettings.productionSettings.defaultPickupLocation,
        currentMembers:
          CapacityService.getReservedCapacity(computedActiveBatch),
        expectedParticipants:
          CapacityService.getTargetCapacity(computedActiveBatch),
        allowOrders: computedActiveBatch.allowOrders,
        batchStatus: computedActiveBatch.status,
        ...batchOrderWindowContextFields(computedActiveBatch),
      }
    : {
        orderType: "Community",
        batchName: "No Active Batch",
        closingDate: "TBD",
        deliveryWindow: "TBD",
        pickupLocation:
          businessSettings.productionSettings.defaultPickupLocation,
        currentMembers: 0,
        expectedParticipants: 0,
        allowOrders: false,
        batchStatus: "CLOSED",
      };

  const isPersistedOrderContextBlocked =
    !orderContext &&
    !hydratedOrderContext &&
    (persistedOrderContextStatus === "invalid" ||
      persistedOrderContextStatus === "unavailable");
  const activeOrderContext = orderContext || hydratedOrderContext;
  const renderedOrderIdentity = getCanonicalOrderIdentity(activeOrderContext);
  const renderedGroupOrderIdentity = isGroupRoleOrderIdentity(renderedOrderIdentity)
    ? renderedOrderIdentity
    : null;
  const retainedGroupIdentity = retainedGroupOrderIdentityRef.current;
  if (
    renderedGroupOrderIdentity &&
    (!retainedGroupIdentity ||
      retainedGroupIdentity.identity.orderType !== renderedGroupOrderIdentity.orderType ||
      retainedGroupIdentity.identity.batchId !== renderedGroupOrderIdentity.batchId)
  ) {
    retainedGroupOrderIdentityRef.current = {
      identity: renderedGroupOrderIdentity,
      visibility: "unknown",
    };
  }
  const effectiveGroupOrderIdentity =
    renderedGroupOrderIdentity || retainedGroupOrderIdentityRef.current?.identity || null;
  const liveReferencedGroup = effectiveGroupOrderIdentity
    ? storeCustomGroups.find(
        (group) => group.batchId === effectiveGroupOrderIdentity.batchId,
      ) || null
    : null;
  if (effectiveGroupOrderIdentity && liveReferencedGroup) {
    retainedGroupOrderIdentityRef.current = {
      identity: effectiveGroupOrderIdentity,
      visibility: liveReferencedGroup.visibility,
    };
  }
  const retainedPrivateIdentity =
    retainedGroupOrderIdentityRef.current?.visibility === "PRIVATE" &&
    retainedGroupOrderIdentityRef.current.identity.batchId ===
      effectiveGroupOrderIdentity?.batchId &&
    retainedGroupOrderIdentityRef.current.identity.orderType ===
      effectiveGroupOrderIdentity?.orderType
      ? retainedGroupOrderIdentityRef.current.identity
      : null;
  const privateOrderIdentity =
    liveReferencedGroup?.visibility === "PRIVATE"
      ? effectiveGroupOrderIdentity
      : retainedPrivateIdentity;
  const isActivePrivateOrder = Boolean(privateOrderIdentity);
  const activePrivateOrderAuthorization = !privateOrderIdentity
    ? "not_private"
    : futureDraftIdentity.status === "resolving"
      ? "resolving"
      : futureDraftIdentity.status !== "authenticated"
        ? "invalid"
        : !customGroupPrivateAccessReady
          ? "resolving"
          : isPrivateBatchOrderIdentityAuthorized({
                identity: privateOrderIdentity,
                groups: storeCustomGroups,
                viewerUid: futureDraftIdentity.ownerUid,
                accessById: customGroupAccessById,
              })
            ? "authorized"
            : "invalid";
  const privateIdentityKey = privateOrderIdentity
    ? `${privateOrderIdentity.orderType}:${privateOrderIdentity.batchId}`
    : null;
  privateAuthorizationRef.current = {
    generation: customGroupPrivateAccessGeneration,
    identityKey: privateIdentityKey,
    isPrivate: isActivePrivateOrder,
  };
  // A private context is blocked for every state other than authorized. In
  // particular, a listener reset is a revocation boundary, not a permission
  // to continue until it happens to resolve again.
  const isActivePrivateOrderBlocked =
    isActivePrivateOrder && activePrivateOrderAuthorization !== "authorized";
  // A fresh token/session discovery has no current authorization yet, but it
  // is not terminal proof that the prior identity was revoked. Existing
  // protected continuations must still obtain a new capability before they
  // can publish; only an authoritative invalid result clears their state.
  const isActivePrivateOrderTerminallyInvalid =
    isActivePrivateOrder && activePrivateOrderAuthorization === "invalid";
  const hasUnresolvedPrivateOrderAuthorization = isActivePrivateOrderBlocked;
  const capturePrivateAuthorization = () => {
    // This capture is made at scheduling/operation start, not when deferred
    // work wakes up. Store state is read synchronously so the descriptor is a
    // real capability, not a render-timing observation.
    const currentStore = useAppStore.getState();
    const firebaseUser = auth.currentUser;
    return {
      generation: currentStore.customGroupPrivateAccessGeneration,
      uid:
        firebaseUser && !firebaseUser.isAnonymous ? firebaseUser.uid : null,
      orderType: privateOrderIdentity?.orderType || null,
      batchId: privateOrderIdentity?.batchId || null,
      identityKey: privateIdentityKey,
      isPrivate: Boolean(privateOrderIdentity),
    };
  };
  const isCurrentPrivateAuthorization = (
    captured: ReturnType<typeof capturePrivateAuthorization>,
  ): boolean => {
    if (!captured.isPrivate) return true;
    const currentStore = useAppStore.getState();
    const firebaseUser = auth.currentUser;
    if (
      !captured.uid ||
      !captured.orderType ||
      !captured.batchId ||
      firebaseUser?.isAnonymous ||
      firebaseUser?.uid !== captured.uid ||
      currentStore.customGroupPrivateAccessGeneration !== captured.generation ||
      !currentStore.customGroupPrivateAccessReady
    ) {
      return false;
    }
    // The live store is the authority for generation, UID-scoped visibility,
    // and membership. The render ref is only an additional context-change
    // guard; it is never the sole authorization source.
    const current = privateAuthorizationRef.current;
    return (
      current.isPrivate &&
      current.identityKey === captured.identityKey &&
      isPrivateBatchOrderIdentityAuthorized({
        identity: {
          orderType: captured.orderType,
          batchId: captured.batchId,
        },
        groups: currentStore.customGroups,
        viewerUid: captured.uid,
        accessById: currentStore.customGroupAccessById,
      })
    );
  };
  const resolveLivePersonalizedGroupAuthority = (
    identity: GroupRoleOrderIdentity,
  ) => {
    const currentStore = useAppStore.getState();
    return resolvePersonalizedGroupAuthority({
      identity,
      groups: currentStore.customGroups,
      privateAccessReady: currentStore.customGroupPrivateAccessReady,
      discoveryLifecycleId:
        currentStore.customGroupPrivateDiscoveryLifecycleId,
    });
  };
  // After token establishment, ensure a real owner/member/admin discovery
  // lifecycle. This covers both Firebase token-event and unchanged-token
  // refreshes without guessing that a token generation advanced.
  const createCurrentPrivateBatchPersistenceCapability:
    PrivateBatchPersistenceCapabilityFactory = {
    captureDiscoveryAnchor: getPrivateBatchDiscoveryAnchor,
    ensurePostRefreshCapability: async ({
      uid,
      identity,
      anchor,
    }) => {
      const lifecycle = ensureFreshPrivateBatchDiscoveryForCurrentSession({
        uid,
        anchor,
      });
      if (!lifecycle) return undefined;
      const established = await awaitPrivateBatchPostRefreshAccess({
        uid,
        orderType: identity.orderType,
        batchId: identity.batchId,
        discoveryLifecycleId: lifecycle.discoveryLifecycleId,
      });
      if (established.status !== "AUTHORIZED") return undefined;
      const captured = {
        orderType: established.orderType,
        batchId: established.batchId,
      } as const;
      return {
        generation: established.accessGeneration,
        discoveryLifecycleId: established.discoveryLifecycleId,
        uid: established.uid,
        orderType: established.orderType,
        batchId: established.batchId,
        // This capability is created directly from the just-settled store
        // lifecycle. Do not require a React render ref to catch up before
        // accepting it: a source callback may resolve the access waiter before
        // the component rerenders. Store state and Firebase UID remain the
        // continuation authority at this boundary.
        isCurrent: () => {
          const currentStore = useAppStore.getState();
          const currentFirebaseUser = auth.currentUser;
          return (
            currentStore.customGroupPrivateAccessGeneration ===
              established.accessGeneration &&
            currentStore.customGroupPrivateAccessReady &&
            currentFirebaseUser?.uid === established.uid &&
            !currentFirebaseUser.isAnonymous &&
            isPrivateBatchOrderIdentityAuthorized({
              identity: {
                orderType: captured.orderType,
                batchId: captured.batchId,
              },
              groups: currentStore.customGroups,
              viewerUid: established.uid,
              accessById: currentStore.customGroupAccessById,
            })
          );
        },
      };
    },
  };
  // This intentionally lacks a batchId. It represents an inspected persisted
  // identity which cannot be used, and prevents defaultCtx from attaching the
  // current registration batch to invalid saved bytes.
  const blockedPersistedOrderContext: OrderContext = {
    orderType: "Community",
    batchName: "Saved order requires recovery",
    allowOrders: false,
    batchStatus: "CLOSED",
  };
  // Retain the fact that the protected route is a Private Batch; do not
  // convert it to Community/Individual when its live authorization vanishes.
  const blockedPrivateOrderContext: OrderContext = {
    orderType:
      privateOrderIdentity?.orderType === "Group Organizer"
        ? "Group Organizer"
        : "Group Member",
    // Deliberately retain only canonical identity. Do not republish a saved
    // batch name, organizer, city, or other protected group display data.
    batchId: privateOrderIdentity?.batchId,
    allowOrders: false,
    batchStatus: "LOCKED",
  };
  const ctx =
    isActivePrivateOrderBlocked
      ? blockedPrivateOrderContext
      : orderContext ||
          hydratedOrderContext ||
          (isPersistedOrderContextBlocked ? blockedPersistedOrderContext : defaultCtx);
  const customerOrderContextPresentation =
    resolveCustomerOrderContextPresentation(ctx, storeBatches || []);

  // Automatically adapt batchType based on the custom orderContext passed down
  useEffect(() => {
    if (isPersistedOrderContextBlocked) {
      setBatchType("community");
      return;
    }
    if (isActivePrivateOrderBlocked) {
      setBatchType("personalized");
      setCustomGroupCode("");
      return;
    }
    const effectiveOrderContext = orderContext || hydratedOrderContext;
    if (effectiveOrderContext) {
      if (effectiveOrderContext.orderType === "Individual") {
        setBatchType("alone");
      } else if (effectiveOrderContext.orderType === "Group Organizer") {
        setBatchType("personalized");
        setCustomGroupCode(effectiveOrderContext.batchId || "");
      } else if (effectiveOrderContext.orderType === "Group Member") {
        setBatchType("personalized");
        setCustomGroupCode(effectiveOrderContext.batchId || "");
      } else if (effectiveOrderContext.batchId) {
        // A persisted Community order retains its canonical batch identity.
        // A closed live batch must not be silently rebound to individual
        // pricing; downstream actions revalidate and fail closed.
        setBatchType("community");
        // Judge closure from the live batch record only. Before the batches
        // listener delivers, a reloaded draft's context has no schedule or
        // status yet, and reading that as "closed" flashed a false toast.
        const closureStatus = resolveCommunityBatchClosureStatus(
          { orderType: "Community", batchId: effectiveOrderContext.batchId },
          storeBatches || [],
          hasLoadedStoreBatches,
        );
        if (closureStatus === "closed") {
          if (closedBatchToastIdRef.current !== effectiveOrderContext.batchId) {
            closedBatchToastIdRef.current = effectiveOrderContext.batchId;
            setNotification({
              message: COMMUNITY_BATCH_CLOSED_MESSAGE,
              type: "info",
            });
          }
        } else if (closureStatus === "open") {
          closedBatchToastIdRef.current = null;
        }
      } else {
        const eligibility = BatchBusinessRules.canAcceptOrders(
          effectiveOrderContext,
        );
        if (!eligibility.canAcceptOrders) {
          setNotification({
            message: COMMUNITY_BATCH_CLOSED_MESSAGE,
            type: "info",
          });
          setBatchType("alone");
        } else {
          setBatchType("community");
        }
      }
    }
  }, [
    orderContext,
    hydratedOrderContext,
    isPersistedOrderContextBlocked,
    isActivePrivateOrderBlocked,
    setNotification,
    storeBatches,
    hasLoadedStoreBatches,
  ]);

  // Hydration authorization is not a one-time check. An authoritative
  // invalid result invalidates every protected continuation. A resolving
  // replacement lifecycle is intentionally excluded: it is fenced by the
  // fresh capability flow and must be allowed to settle before absence is
  // treated as terminal.
  useEffect(() => {
    if (!isActivePrivateOrderTerminallyInvalid) return;
    futureDraftAutosaveGenerationRef.current += 1;
    futureOrderV2PreparationRef.current = null;
    futureOrderV2PreparationPrivateCapabilityRef.current = null;
    futureOrderV2PreparationPersonalizedAuthorityRef.current = null;
    futureOrderV2PreparationInFlightRef.current = false;
    futureOrderV2PaymentAttemptRef.current = null;
    futureOrderV2PaymentInFlightRef.current = false;
    setFuturePaymentReviewHandoff(null);
    setFuturePaymentReviewTransitionBlockers([
      {
        code: "ORDER_CONTEXT_IDENTITY_INVALID",
        stage: "summary",
        message: "Private Batch authorization is no longer available.",
      },
    ]);
    setFutureDraftPersistenceStatus("blocked");
    setFutureDraftPersistenceReason("private_batch_authorization_invalid");
    setPersistedOrderContextStatus("invalid");
    if (!orderContext) setHydratedOrderContext(null);
  }, [isActivePrivateOrderTerminallyInvalid, orderContext]);

  // STEP 2: Fabric Selection, Filtering & Pagination States
  const [selectedFabric, setSelectedFabric] = useState<Fabric | null>(null);
  const [fabricAllocationState, setFabricAllocationState] =
    useState<FabricAllocationState>(FabricAllocationStateEngine.initialize());
  // Step 4 length switch waiting for the customer to pick a fabric for the bigger garment.
  const [futureLengthSwitchFabricPicker, setFutureLengthSwitchFabricPicker] =
    useState<{
      parentGarmentKey: string;
      isMainGarment: boolean;
      stepOneGarmentType: CanonicalPhysicalGarmentType;
      selectionGroup: CustomDetailSelectionGroup;
      optionId: string;
      resolution: GarmentConstructionPricingResolution;
      plan: Extract<GarmentLengthSwitchPlan, { status: "needs_fabric" }>;
      errorMessage: string | null;
    } | null>(null);
  const [designSelections, setDesignSelections] = useState<DesignSelections>({
    accessories: [],
  });
  const additionalGarmentFabricTransactionIdRef = useRef(0);
  const [additionalGarmentFabricTransaction, setAdditionalGarmentFabricTransaction] =
    useState<AdditionalGarmentFabricTransaction | null>(null);
  const [
    deferredAdditionalGarmentCustomDetailsPrompts,
    setDeferredAdditionalGarmentCustomDetailsPrompts,
  ] = useState<readonly DeferredAdditionalGarmentCustomDetailsPrompt[]>([]);
  const [designStyleReuseAddedOccurrence, setDesignStyleReuseAddedOccurrence] =
    useState<{ garmentKey: string; styleId: string } | null>(null);
  const additionalGarmentFabricTransactionRef =
    useRef<AdditionalGarmentFabricTransaction | null>(null);
  additionalGarmentFabricTransactionRef.current =
    additionalGarmentFabricTransaction;
  const [futureCustomDetailsFocusGarmentKey, setFutureCustomDetailsFocusGarmentKey] =
    useState<string | null>(null);
  const futureAdditionalGarmentNavigationRequestIdRef = useRef(0);
  const [
    futureAdditionalGarmentNavigationRequestId,
    setFutureAdditionalGarmentNavigationRequestId,
  ] = useState<number | null>(null);
  const [additionalGarmentFabricError, setAdditionalGarmentFabricError] =
    useState<string | null>(null);
  const [
    additionalGarmentDesignStyleError,
    setAdditionalGarmentDesignStyleError,
  ] = useState<string | null>(null);
  const [
    additionalGarmentDesignStyleAssigning,
    setAdditionalGarmentDesignStyleAssigning,
  ] = useState(false);
  const [
    additionalGarmentFabricPersistentError,
    setAdditionalGarmentFabricPersistentError,
  ] = useState<string | null>(null);
  const additionalGarmentFabricPersistentErrorGarmentKeyRef = useRef<
    string | null
  >(null);
  const [additionalGarmentFabricAnnouncement, setAdditionalGarmentFabricAnnouncement] =
    useState("");
  const [dismissedRemainingFabricCapacityOfferKeys, setDismissedRemainingFabricCapacityOfferKeys] =
    useState<ReadonlySet<string>>(() => new Set());
  const [remainingFabricCapacityOfferRequested, setRemainingFabricCapacityOfferRequested] =
    useState(false);
  const [
    remainingFabricCapacityOfferRequestedAllocationId,
    setRemainingFabricCapacityOfferRequestedAllocationId,
  ] = useState<string | null>(null);
  const additionalGarmentFabricAnnouncementGarmentKeyRef = useRef<
    string | null
  >(null);
  const additionalGarmentFabricScrollYRef = useRef<number | null>(null);
  const additionalGarmentFabricTriggerRef = useRef<HTMLElement | null>(null);
  const additionalGarmentFabricSnapshotRef = useRef<FabricAllocationState | null>(
    null,
  );
  const futureDesignStyleSelection =
    stylesLoadState === "ready"
      ? reconcileFutureDesignStyleSelection({
          selectedStyleId: futureSelectedStyleId,
          styles,
          garmentTypeSelection,
        })
      : preserveUnresolvedCatalogueStyleSelection(futureSelectedStyleId);
  const activeFutureDesignSource =
    futureDesignSource || createCatalogDesignSource(futureSelectedStyleId || "");
  const activeUploadedDesignSource =
    activeFutureDesignSource?.kind === "uploaded"
      ? activeFutureDesignSource
      : null;
  const normalizedGarmentTypeCatalogForAuthority = useMemo(
    () => normalizeCustomDetailCatalog(customDetailCatalog),
    [customDetailCatalog],
  );
  const additionalConstructionLedgerSignature = useMemo(
    () =>
      JSON.stringify(
        Object.keys(
          designSelections.additionalGarmentConstructions?.byGarmentKey || {},
        ).sort(),
      ),
    [designSelections.additionalGarmentConstructions],
  );
  const futureAdditionalConstructionReconciliation = useMemo(
    () =>
      reconcileAdditionalGarmentConstructionState({
        existingState: designSelections.additionalGarmentConstructions,
        assignments: [],
        normalizedCustomDetailCatalog: normalizedGarmentTypeCatalogForAuthority,
      }),
    [
      designSelections.additionalGarmentConstructions,
      additionalConstructionLedgerSignature,
      normalizedGarmentTypeCatalogForAuthority,
    ],
  );
  const authoritativeAdditionalGarmentConstructionState =
    futureAdditionalConstructionReconciliation.state;
  const futureAdditionalGarments = useMemo(
    () =>
      projectAuthorizedAdditionalGarmentAssignments({
        additionalGarmentConstructions:
          authoritativeAdditionalGarmentConstructionState,
        fabricAllocationState,
      }),
    [
      authoritativeAdditionalGarmentConstructionState,
      fabricAllocationState,
    ],
  );
  const {
    normalizedGarmentTypeCatalog,
    effectiveJourneyGarmentTypeSelection,
    authoritativePhysicalOrder,
  } = useDesignStudioEffectiveJourneyComposition({
    customDetailCatalog,
    garmentTypeSelection,
    activeUploadedDesignSource,
    confirmedDesignSourceKey: futureConfirmedDesignSourceKey,
    fabricAllocationState,
    additionalGarmentConstructionState:
      authoritativeAdditionalGarmentConstructionState,
  });
  const authoritativePhysicalOccurrencesForDomain =
    authoritativePhysicalOrder.status === "resolved"
      ? authoritativePhysicalOrder.physicalOccurrences
      : projectAuthoritativePhysicalOccurrences({
          sourceKind: activeUploadedDesignSource ? "uploaded" : "catalogue",
          step1GarmentTypeSelection: garmentTypeSelection,
          effectiveGarmentTypeSelection: effectiveJourneyGarmentTypeSelection,
          uploadedCompositionSpecs:
            activeUploadedDesignSource?.fabricCapacityComposition || null,
          additionalGarmentConstructionState:
            authoritativeAdditionalGarmentConstructionState,
        });
  // Step 1 keeps the card the customer picked and notes a Step 4 length switch under it.
  const garmentTypeStepLengthSwitchNotes = Object.fromEntries(
    garmentTypeSelection.garmentTypes.flatMap((garmentType) => {
      const note = getStep1LengthSwitchNote(garmentTypeSelection, garmentType);
      return note ? [[garmentType, note] as const] : [];
    }),
  ) as Partial<Record<CanonicalPhysicalGarmentType, string>>;
  const garmentTypeStepLengthSwitchNotesByPreset = Object.fromEntries(
    getSelectedStep1PresetIds(garmentTypeSelection).flatMap((presetId) => {
      const note = getStep1LengthSwitchNoteForPreset(
        garmentTypeSelection,
        presetId,
      );
      return note ? [[presetId, note] as const] : [];
    }),
  ) as Partial<Record<Step1GarmentCardPresetId, string>>;
  const step1SelectedGarmentCount =
    getStep1BaseGarmentSpecs(garmentTypeSelection).length;
  const provisionalAdditionalGarmentKey =
    additionalGarmentFabricTransaction?.origin === "new_addition"
      ? additionalGarmentFabricTransaction.garmentKey
      : null;
  const fabricTransactionPhysicalOccurrences = useMemo(
    () => {
      if (
        !provisionalAdditionalGarmentKey ||
        !additionalGarmentFabricTransaction?.occurrenceGeneration ||
        !additionalGarmentFabricTransaction.fabricUnits ||
        authoritativePhysicalOccurrencesForDomain.some(
          (occurrence) =>
            occurrence.garmentKey === provisionalAdditionalGarmentKey,
        )
      ) {
        return authoritativePhysicalOccurrencesForDomain;
      }
      const provisionalOccurrence: PhysicalGarmentOccurrence = {
        garmentKey: provisionalAdditionalGarmentKey,
        garmentType: additionalGarmentFabricTransaction.garmentType,
        sourceRole: "additional",
        fabricUnits: additionalGarmentFabricTransaction.fabricUnits,
        occurrenceGeneration:
          additionalGarmentFabricTransaction.occurrenceGeneration,
        additionalPersistenceAuthority: "authorized_pending_transaction",
      };
      return [...authoritativePhysicalOccurrencesForDomain, provisionalOccurrence];
    },
    [
      authoritativePhysicalOccurrencesForDomain,
      provisionalAdditionalGarmentKey,
      additionalGarmentFabricTransaction?.garmentType,
      additionalGarmentFabricTransaction?.fabricUnits,
      additionalGarmentFabricTransaction?.occurrenceGeneration,
    ],
  );
  const authoritativeOccurrenceIdentityMembershipSignature = JSON.stringify(
    fabricTransactionPhysicalOccurrences.map(
      (occurrence) => occurrence.garmentKey,
    ),
  );
  useEffect(() => {
    const activeGarmentKeys = JSON.parse(
      authoritativeOccurrenceIdentityMembershipSignature,
    ) as string[];
    setGarmentTypeSelection((current) =>
      reconcileGarmentTypeSelectionOccurrenceIdentities({
        selection: current,
        activeGarmentKeys,
      }),
    );
  }, [authoritativeOccurrenceIdentityMembershipSignature]);
  const futurePhysicalGarmentRemovalAuthority =
    resolveFuturePhysicalGarmentRemovalAuthority({
      garmentTypeSelection,
      designSource: futureDesignSource,
      selectedStyle: futureDesignStyleSelection.selectedStyle,
      confirmedDesignSourceKey: futureConfirmedDesignSourceKey,
      normalizedCustomDetailCatalog: normalizedGarmentTypeCatalog,
      fabricAllocationState,
      additionalGarmentConstructionState:
        authoritativeAdditionalGarmentConstructionState,
    });
  const futurePhysicalGarmentRemovalAuthoritySignature =
    futurePhysicalGarmentRemovalAuthority.status === "resolved"
      ? futurePhysicalGarmentRemovalAuthority.signature
      : null;
  const futureGarmentRemovalTargets =
    futurePhysicalGarmentRemovalAuthority.status === "resolved"
      ? projectFutureGarmentRemovalTargets({
          occurrences:
            futurePhysicalGarmentRemovalAuthority.physicalOccurrences,
          provisionalGarmentKey: provisionalAdditionalGarmentKey,
        })
      : [];
  const invalidateFutureGarmentRemovalRetention = () => {
    futureGarmentRemovalGenerationRef.current += 1;
    futureGarmentRemovalStageRetentionLeaseRef.current = null;
  };
  const shouldRetainCurrentStageAfterGarmentRemoval = (
    stageId: DesignStudioStageId,
  ): boolean => {
    const lease = futureGarmentRemovalStageRetentionLeaseRef.current;
    const isActive = isRemovalStageRetentionLeaseActive({
      lease,
      currentStageId: stageId,
      liveAuthoritySignature:
        futurePhysicalGarmentRemovalAuthoritySignature,
      removalGeneration: futureGarmentRemovalGenerationRef.current,
      sessionIdentityKey: futureDraftIdentityKey,
    });
    if (lease && !isActive) {
      futureGarmentRemovalStageRetentionLeaseRef.current = null;
    }
    return isActive;
  };
  const futureFabricStageCompletion = getFutureFabricStageCompletion({
    garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
    fabricAllocationState,
    fabrics,
    // A newly assigned Additional Garment remains an exact required occurrence
    // while its committed transaction settles into the construction ledger.
    // Validating against the older ledger during that render classifies its
    // real assignment as malformed and incorrectly blocks Fabric completion.
    requiredPhysicalOccurrences: fabricTransactionPhysicalOccurrences,
    rawFabricIntegrityDiagnostics: futureDraftFabricIntegrityBlockers,
  });
  const authoritativePhysicalOccurrenceKeys = new Set(
    fabricTransactionPhysicalOccurrences.map(
      (occurrence) => occurrence.garmentKey,
    ),
  );
  const futureFabricOrphanRepairTargets =
    getHydratedOrphanFabricAssignmentRepairTargets({
      preservedRawFabricAllocations:
        preservedInvalidHydratedDraftFabricAllocationsRef.current ?? [],
      authoritativeOccurrenceKeys: authoritativePhysicalOccurrenceKeys,
    });
  const futureGarmentFabricPlanning = getFutureGarmentFabricPlanning({
    garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
    fabricAllocationState,
    requiredPhysicalOccurrences: fabricTransactionPhysicalOccurrences,
  });
  const fabricStepGarmentTypeSelection = resolveFabricStepGarmentTypeSelection({
    step1GarmentTypeSelection: garmentTypeSelection,
    effectiveJourneyGarmentTypeSelection,
  });
  const fabricOccurrenceLabels = projectOccurrenceDisplayLabels(
    fabricTransactionPhysicalOccurrences,
  );
  const fabricStageIndex = DESIGN_STUDIO_STEPS.findIndex(
    (step) => step.id === "fabric",
  );
  fabricReentryDetectInputsRef.current = {
    garmentTypeSelection: fabricStepGarmentTypeSelection,
    fabricAllocationState,
    requiredPhysicalOccurrences: fabricTransactionPhysicalOccurrences,
    fabricHistoricallyVisited:
      fabricStageIndex >= 0 && fabricStageIndex <= highestUnlockedStageIndex,
    fabricStageComplete: futureFabricStageCompletion.isComplete,
    designStyleComplete:
      fabricReentryDetectInputsRef.current?.designStyleComplete ?? true,
    firstIncompleteDesignStyleOccurrenceToken:
      fabricReentryDetectInputsRef.current
        ?.firstIncompleteDesignStyleOccurrenceToken ?? null,
    labelForGarmentKey: (garmentKey, garmentType) => {
      const occurrenceLabel = fabricOccurrenceLabels.get(garmentKey);
      if (occurrenceLabel) return occurrenceLabel.conciseLabel;
      if (garmentType === "other") return "Other Garment";
      return getGarmentTypeStepLabel(
        garmentType as Exclude<FabricGarmentType, "other">,
      );
    },
  };
  const futureFabricComposition = getFutureFabricCapacityComposition(
    effectiveJourneyGarmentTypeSelection,
  );
  const garmentTypeStepSelectedFabricQuantity =
    getGarmentTypeStepSelectedFabricQuantity({
      garmentTypeSelection,
      fabricAllocationState,
    });
  const futurePrimaryFabricCode = resolveAuthoritativePrimaryFabricCode(
    fabricAllocationState,
  );
  const authoritativeUploadedDesignReadiness = activeUploadedDesignSource
    ? evaluateAuthoritativeUploadedDesignReadiness({
        uploadInput: {
          uploadReference: activeUploadedDesignSource.uploadReference,
          fabricCapacityComposition:
            activeUploadedDesignSource.fabricCapacityComposition,
          demographic: activeUploadedDesignSource.demographic,
        },
        step1GarmentTypes: garmentTypeSelection.garmentTypes,
        designSource: activeUploadedDesignSource,
        confirmedDesignSourceKey: futureConfirmedDesignSourceKey,
        selectedFabricCode: futurePrimaryFabricCode,
        priceActivatedFabricCode: futurePriceActivatedFabricCode,
      })
    : null;
  const isFutureUploadedDesignPricingActive = Boolean(
    authoritativeUploadedDesignReadiness?.isPricingEligible,
  );
  const futureDraftPersistenceFailed =
    futureDraftPersistenceStatus === "blocked" ||
    futureDraftPersistenceStatus === "conflict" ||
    futureDraftPersistenceStatus === "invalid";
  const currentFutureDesignStyleDraftHydration =
    futureDesignStyleDraftHydration?.identityKey === futureDraftIdentityKey &&
    futureDesignStyleDraftHydration.identityGeneration ===
      futureDraftIdentityGenerationRef.current
      ? futureDesignStyleDraftHydration
      : null;
  const futureUploadedDesignStyleAuthority = useMemo(
    () =>
      buildUploadedDesignStyleAuthority({
        source: activeUploadedDesignSource,
        confirmedDesignSourceKey: futureConfirmedDesignSourceKey,
        expectedOwnerUid: firebaseDraftAuth.user?.uid || null,
        ownershipTransferPending: Boolean(
          lastPersistedFutureDraftRef.current
            ?.uploadedDesignOwnershipTransition,
        ),
        sourceOperationStable:
          !isUploadingDesign && !isReplacingDesign && !isRemovingDesign,
        activeOccurrences: authoritativePhysicalOccurrencesForDomain,
      }),
    [
      activeUploadedDesignSource,
      futureConfirmedDesignSourceKey,
      firebaseDraftAuth.user?.uid,
      isUploadingDesign,
      isReplacingDesign,
      isRemovingDesign,
      authoritativePhysicalOccurrencesForDomain,
    ],
  );
  const targetedAdditionalGarmentNeedsFabric = Boolean(
    futureCustomDetailsFocusGarmentKey &&
      futureAdditionalGarments.some(
        (garment) =>
          garment.garmentKey === futureCustomDetailsFocusGarmentKey &&
          garment.sourceRole === "additional",
      ) &&
      !fabricAllocationState.fabricAllocations.some((allocation) =>
        allocation.garmentAssignments.some(
          (assignment) =>
            assignment.garmentKey === futureCustomDetailsFocusGarmentKey,
        ),
      ),
  );
  const futureDesignStyleUploadedSourceByGarmentKey = useMemo(
    () =>
      deriveUploadedDesignSourcesByGarmentKey({
        ledger: currentFutureDesignStyleDraftHydration?.result.ledger || null,
        sourcesByUploadedSourceRef:
          futureUploadedDesignSourcesByUploadedSourceRef,
      }),
    [
      currentFutureDesignStyleDraftHydration?.result.ledger,
      futureUploadedDesignSourcesByUploadedSourceRef,
    ],
  );
  // Live, autosave, and hydrate share one parsed uploaded-source collection.
  // The saved confirmation is the same key Fabric approval already required.
  // A failed private-photo proof still drops the source.
  const futureOccurrenceUploadedDesignStyleAuthority = useMemo(
    () =>
      buildUploadedDesignStyleAuthorityFromSources({
        sources: Object.values(futureUploadedDesignSourcesByUploadedSourceRef),
        accessProvedSourceKeys: futureUploadedDesignAccessProvedBySourceKey,
        failedSourceKeys: futureUploadedDesignRestoreFailedBySourceKey,
        confirmedDesignSourceKey: futureConfirmedDesignSourceKey,
        expectedOwnerUid:
          firebaseDraftAuth.user?.uid || auth.currentUser?.uid || null,
        ownershipTransferPending: false,
        sourceOperationStable: true,
        activeOccurrences: authoritativePhysicalOccurrencesForDomain,
      }),
    [
      futureUploadedDesignSourcesByUploadedSourceRef,
      futureUploadedDesignAccessProvedBySourceKey,
      futureUploadedDesignRestoreFailedBySourceKey,
      futureConfirmedDesignSourceKey,
      firebaseDraftAuth.user?.uid,
      authoritativePhysicalOccurrencesForDomain,
    ],
  );
  const futureDesignStyleDraftAuthority = useMemo(
    () =>
      buildDesignStyleDraftValidationAuthority({
        catalogueState: stylesLoadState,
        styles,
        garmentTypeSelection,
        activeOccurrences: authoritativePhysicalOccurrencesForDomain,
        uploadedSourcesByKey: {
          ...futureUploadedDesignStyleAuthority,
          ...futureOccurrenceUploadedDesignStyleAuthority,
        },
        unresolvedLegacyScalar: Boolean(
          currentFutureDesignStyleDraftHydration?.result.migrationEvidence,
        ),
      }),
    [
      stylesLoadState,
      styles,
      garmentTypeSelection,
      authoritativePhysicalOccurrencesForDomain,
      futureUploadedDesignStyleAuthority,
      futureOccurrenceUploadedDesignStyleAuthority,
      currentFutureDesignStyleDraftHydration?.result.migrationEvidence,
    ],
  );
  const futurePaymentReviewUploadedAuthorityBySourceRef = useMemo(() => {
    const sources = [
      ...(activeUploadedDesignSource ? [activeUploadedDesignSource] : []),
      ...Object.values(futureDesignStyleUploadedSourceByGarmentKey),
    ];
    return sources.reduce<Record<string, FutureOrderCandidateUploadedStyleAuthorityV2>>(
      (authorityBySourceRef, source) => {
        const uploadedSourceRef = source.uploadReference.designReferenceId;
        const validation = futureDesignStyleDraftAuthority.uploadedSourcesByKey[
          source.sourceKey
        ];
        authorityBySourceRef[uploadedSourceRef] = {
          uploadedSourceRef,
          confirmed: validation?.status === "confirmed",
          displayLabel: source.uploadReference.originalFileName,
          previewReference: uploadedSourceRef,
        };
        return authorityBySourceRef;
      },
      {},
    );
  }, [
    activeUploadedDesignSource,
    futureDesignStyleUploadedSourceByGarmentKey,
    futureDesignStyleDraftAuthority,
  ]);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncGalleryStyleFromUrl = () => {
      const next = readGalleryStyleId(window.location.search);
      setGalleryStyleDismissed(false);
      setGalleryReplaceConfirmed(false);
      galleryAssignAttemptRef.current = null;
      setGalleryStyleId(next);
    };
    window.addEventListener("popstate", syncGalleryStyleFromUrl);
    return () => window.removeEventListener("popstate", syncGalleryStyleFromUrl);
  }, []);
  useEffect(() => {
    if (galleryStyleDismissed || galleryStyleId || !initialStyleId) return;
    if (!isGalleryStyleId(initialStyleId)) return;
    setGalleryStyleId(initialStyleId);
    if (typeof window !== "undefined" && readGalleryStyleId(window.location.search) !== initialStyleId) {
      replaceGalleryStyleId(initialStyleId, window.history, window.location);
    }
  }, [galleryStyleDismissed, galleryStyleId, initialStyleId]);
  const activeGalleryStyleId = galleryStyleDismissed ? null : galleryStyleId;
  const futureDesignStyleStepProjection = useMemo(
    () =>
      projectDesignStyleStep({
        activeOccurrences: authoritativePhysicalOccurrencesForDomain,
        hydration: currentFutureDesignStyleDraftHydration?.result || null,
        authority: futureDesignStyleDraftAuthority,
        styles,
      }),
    [
      authoritativePhysicalOccurrencesForDomain,
      currentFutureDesignStyleDraftHydration,
      futureDesignStyleDraftAuthority,
      styles,
    ],
  );
  const galleryStyleIntent = useMemo(
    () =>
      resolveGalleryStyleIntent({
        styleId: activeGalleryStyleId,
        stylesLoadState,
        styles,
        garmentTypeSelection,
        occurrences: futureDesignStyleStepProjection.occurrences.map(
          (occurrence) => ({
            occurrenceToken: occurrence.target.occurrenceToken,
            garmentKey: occurrence.target.garmentKey,
            garmentType: occurrence.garmentType,
            label: occurrence.label,
            assignmentKind: occurrence.assignment?.sourceKind ?? "none",
            assignmentStyleId:
              occurrence.assignment?.sourceKind === "catalog"
                ? occurrence.assignment.catalogStyleId
                : null,
          }),
        ),
        hydrationSettled:
          guestDraftHydrated &&
          Boolean(currentFutureDesignStyleDraftHydration?.result.ledger) &&
          futureDesignStyleStepProjection.runtimeStatus !== "hydrating" &&
          futureDesignStyleStepProjection.runtimeStatus !== "blocked",
        replaceConfirmed: galleryReplaceConfirmed,
      }),
    [
      activeGalleryStyleId,
      stylesLoadState,
      styles,
      garmentTypeSelection,
      futureDesignStyleStepProjection,
      guestDraftHydrated,
      currentFutureDesignStyleDraftHydration,
      galleryReplaceConfirmed,
    ],
  );
  const galleryBannerIntent =
    galleryStyleIntent.kind === "ready_to_assign" && futureStageId !== "design_style"
      ? {
          kind: "awaiting_choices" as const,
          styleId: galleryStyleIntent.styleId,
          styleName: galleryStyleIntent.styleName,
        }
      : galleryStyleIntent;
  const resolvedFutureActiveDesignStyleOccurrence =
    resolveActiveDesignStyleOccurrence({
      occurrences: futureDesignStyleStepProjection.occurrences,
      current: futureActiveDesignStyleOccurrence,
      previousOrder: previousFutureDesignStyleOccurrenceOrderRef.current,
    });
  const futureDesignStyleCatalogueEntries = useMemo(
    () =>
      bindDesignStyleStepCatalogueLedgerRevision({
        entries: projectActiveOccurrenceDesignStyleCatalogue({
          projection: futureDesignStyleStepProjection,
          activeTarget: resolvedFutureActiveDesignStyleOccurrence,
          styles,
          authority: futureDesignStyleDraftAuthority,
          runtimeGeneration:
            currentFutureDesignStyleDraftHydration?.runtimeGeneration ?? -1,
        }),
        ledgerRevision:
          currentFutureDesignStyleDraftHydration?.result.ledger?.revision ?? -1,
      }),
    [
      futureDesignStyleStepProjection,
      resolvedFutureActiveDesignStyleOccurrence,
      styles,
      futureDesignStyleDraftAuthority,
      currentFutureDesignStyleDraftHydration,
    ],
  );
  const additionalGarmentDesignStyleSessionTarget = useMemo(() => {
    if (
      !isAdditionalGarmentDesignStyleSessionPhase(
        additionalGarmentFabricTransaction,
      )
    ) {
      return null;
    }
    return (
      futureDesignStyleStepProjection.occurrences.find(
        (occurrence) =>
          occurrence.target.garmentKey ===
          additionalGarmentFabricTransaction!.garmentKey,
      )?.target ?? null
    );
  }, [
    additionalGarmentFabricTransaction,
    futureDesignStyleStepProjection.occurrences,
  ]);
  const additionalGarmentDesignStyleCatalogueEntries = useMemo(
    () =>
      additionalGarmentDesignStyleSessionTarget
        ? bindDesignStyleStepCatalogueLedgerRevision({
            entries: projectActiveOccurrenceDesignStyleCatalogue({
              projection: futureDesignStyleStepProjection,
              activeTarget: additionalGarmentDesignStyleSessionTarget,
              styles,
              authority: futureDesignStyleDraftAuthority,
              runtimeGeneration:
                currentFutureDesignStyleDraftHydration?.runtimeGeneration ?? -1,
            }),
            ledgerRevision:
              currentFutureDesignStyleDraftHydration?.result.ledger?.revision ??
              -1,
          })
        : EMPTY_ADDITIONAL_GARMENT_DESIGN_STYLE_CATALOGUE,
    [
      additionalGarmentDesignStyleSessionTarget,
      futureDesignStyleStepProjection,
      styles,
      futureDesignStyleDraftAuthority,
      currentFutureDesignStyleDraftHydration,
    ],
  );
  const additionalGarmentDesignStyleLabelsByKey = useMemo(() => {
    const additionalKeys = new Set(
      futureAdditionalGarments
        .filter((garment) => garment.sourceRole === "additional")
        .map((garment) => garment.garmentKey),
    );
    const labels: Record<string, string | null> = {};
    for (const occurrence of futureDesignStyleStepProjection.occurrences) {
      const garmentKey = occurrence.target.garmentKey;
      if (!additionalKeys.has(garmentKey) || !occurrence.assignment) {
        continue;
      }
      labels[garmentKey] = occurrence.assignmentLabel;
    }
    return labels;
  }, [
    futureAdditionalGarments,
    futureDesignStyleStepProjection.occurrences,
  ]);
  const futureDesignStyleClearRequest: DesignStyleStepClearMutationRequest | null =
    resolvedFutureActiveDesignStyleOccurrence &&
    currentFutureDesignStyleDraftHydration?.result.ledger
      ? {
          runtimeGeneration:
            currentFutureDesignStyleDraftHydration.runtimeGeneration,
          expectedLedgerRevision:
            currentFutureDesignStyleDraftHydration.result.ledger.revision,
          target: resolvedFutureActiveDesignStyleOccurrence,
        }
      : null;
  const futureDesignStyleClearRequests: readonly DesignStyleStepClearMutationRequest[] =
    currentFutureDesignStyleDraftHydration?.result.ledger
      ? futureDesignStyleStepProjection.occurrences.map((occurrence) => ({
          runtimeGeneration: currentFutureDesignStyleDraftHydration.runtimeGeneration,
          expectedLedgerRevision:
            currentFutureDesignStyleDraftHydration.result.ledger!.revision,
          target: occurrence.target,
        }))
      : [];
  const activeFutureDesignStyleUploadUi =
    resolvedFutureActiveDesignStyleOccurrence
      ? futureDesignStyleUploadUiByGarmentKey[
          resolvedFutureActiveDesignStyleOccurrence.garmentKey
        ]
      : null;
  const activeFutureDesignStyleOccurrencePresentation =
    futureDesignStyleStepProjection.occurrences.find((occurrence) =>
      designStyleStepTargetsEqual(
        occurrence.target,
        resolvedFutureActiveDesignStyleOccurrence,
      ),
    ) || null;
  const retainedUploadedDesignPreviewUrl =
    activeFutureDesignStyleOccurrencePresentation?.assignment?.sourceKind ===
      "uploaded" &&
    activeUploadedDesignSource?.uploadReference.designReferenceId ===
      activeFutureDesignStyleOccurrencePresentation.assignment.uploadedSourceRef &&
    uploadedDesignPreviewReferenceId ===
      activeFutureDesignStyleOccurrencePresentation.assignment.uploadedSourceRef
      ? uploadedDesignPreviewUrl
      : null;
  const futureDesignStyleUploadStateForActiveOccurrence =
    activeFutureDesignStyleUploadUi &&
    resolvedFutureActiveDesignStyleOccurrence &&
    activeFutureDesignStyleUploadUi.occurrenceToken ===
      resolvedFutureActiveDesignStyleOccurrence.occurrenceToken
      ? {
          status: activeFutureDesignStyleUploadUi.status,
          ...(activeFutureDesignStyleUploadUi.message
            ? { message: activeFutureDesignStyleUploadUi.message }
            : {}),
          ...(activeFutureDesignStyleUploadUi.previewUrl
            ? { previewUrl: activeFutureDesignStyleUploadUi.previewUrl }
            : retainedUploadedDesignPreviewUrl
              ? { previewUrl: retainedUploadedDesignPreviewUrl }
            : {}),
        }
      : {
          status: "idle" as const,
          ...(retainedUploadedDesignPreviewUrl
            ? { previewUrl: retainedUploadedDesignPreviewUrl }
            : {}),
        };
  const futureDesignStyleUploadStateByOccurrenceToken = useMemo(
    () =>
      Object.fromEntries(
        futureDesignStyleStepProjection.occurrences.map((occurrence) => {
          const uploadUi =
            futureDesignStyleUploadUiByGarmentKey[occurrence.target.garmentKey];
          if (
            uploadUi &&
            uploadUi.occurrenceToken === occurrence.target.occurrenceToken
          ) {
            const assignment = occurrence.assignment;
            const allowUploadPreview = assignment?.sourceKind === "uploaded";
            return [
              occurrence.target.occurrenceToken,
              {
                status: uploadUi.status,
                ...(uploadUi.message ? { message: uploadUi.message } : {}),
                ...(allowUploadPreview && uploadUi.previewUrl
                  ? { previewUrl: uploadUi.previewUrl }
                  : {}),
                ...(allowUploadPreview && uploadUi.uploadedSourceRef
                  ? { uploadedSourceRef: uploadUi.uploadedSourceRef }
                  : {}),
                ...(allowUploadPreview && uploadUi.sourceKey
                  ? { sourceKey: uploadUi.sourceKey }
                  : {}),
              },
            ] as const;
          }
          return [
            occurrence.target.occurrenceToken,
            { status: "idle" as const },
          ] as const;
        }),
      ),
    [
      futureDesignStyleStepProjection.occurrences,
      futureDesignStyleUploadUiByGarmentKey,
    ],
  );
  const futureDesignStylePreviewByOccurrenceToken = useMemo(
    () =>
      Object.fromEntries(
        futureDesignStyleStepProjection.occurrences.flatMap((occurrence) => {
          if (occurrence.assignment?.sourceKind !== "uploaded") return [];
          const uploadUi =
            futureDesignStyleUploadUiByGarmentKey[occurrence.target.garmentKey];
          const assignment = occurrence.assignment;
          const identityMatches =
            assignment?.sourceKind === "uploaded" &&
            uploadUi?.occurrenceToken === occurrence.target.occurrenceToken &&
            (!uploadUi.uploadedSourceRef ||
              uploadUi.uploadedSourceRef === assignment.uploadedSourceRef) &&
            (!uploadUi.sourceKey || uploadUi.sourceKey === assignment.sourceKey);
          const previewUrl = resolveUploadedOccurrenceSelectedPreviewUrl({
            matchingLiveUploadPreviewUrl: identityMatches
              ? uploadUi.previewUrl
              : null,
            retainedActivePreviewUrl:
              designStyleStepTargetsEqual(
                occurrence.target,
                resolvedFutureActiveDesignStyleOccurrence,
              )
                ? retainedUploadedDesignPreviewUrl
                : null,
            restoredPreviewUrl:
              futureRestoredUploadedPreviewByOccurrenceToken[
                occurrence.target.occurrenceToken
              ],
          });
          return previewUrl
            ? [[occurrence.target.occurrenceToken, previewUrl] as const]
            : [];
        }),
      ),
    [
      futureDesignStyleStepProjection.occurrences,
      futureDesignStyleUploadUiByGarmentKey,
      resolvedFutureActiveDesignStyleOccurrence,
      retainedUploadedDesignPreviewUrl,
      futureRestoredUploadedPreviewByOccurrenceToken,
    ],
  );
  const isFutureDesignSourceReadyForCustomDetails =
    futureDesignStyleStepProjection.isComplete;
  const firstIncompleteDesignStyleOccurrenceToken =
    futureDesignStyleStepProjection.occurrences.find(
      (occurrence) => occurrence.status !== "complete",
    )?.target.occurrenceToken ?? null;
  if (fabricReentryDetectInputsRef.current) {
    fabricReentryDetectInputsRef.current = {
      ...fabricReentryDetectInputsRef.current,
      designStyleComplete: isFutureDesignSourceReadyForCustomDetails,
      firstIncompleteDesignStyleOccurrenceToken,
    };
  }
  futureDesignStyleMutationAuthorityRef.current =
    currentFutureDesignStyleDraftHydration?.result.ledger
      ? {
          identityKey: currentFutureDesignStyleDraftHydration.identityKey,
          identityGeneration:
            currentFutureDesignStyleDraftHydration.identityGeneration,
          runtimeGeneration:
            currentFutureDesignStyleDraftHydration.runtimeGeneration,
          hydration: currentFutureDesignStyleDraftHydration.result,
          activeOccurrences: authoritativePhysicalOccurrencesForDomain,
          occurrenceTargets: futureDesignStyleStepProjection.occurrences.map(
            (occurrence) => occurrence.target,
          ),
          activeTarget: resolvedFutureActiveDesignStyleOccurrence,
          authority: futureDesignStyleDraftAuthority,
          stepIsActive: futureStageId === "design_style",
        }
      : null;

  useEffect(() => {
    setFutureActiveDesignStyleOccurrence((current) =>
      designStyleStepTargetsEqual(
        current,
        resolvedFutureActiveDesignStyleOccurrence,
      )
        ? current
        : resolvedFutureActiveDesignStyleOccurrence,
    );
    previousFutureDesignStyleOccurrenceOrderRef.current =
      futureDesignStyleStepProjection.occurrences.map(
        (occurrence) => occurrence.target,
      );
  }, [
    futureDesignStyleStepProjection.occurrences,
    resolvedFutureActiveDesignStyleOccurrence,
  ]);

  useEffect(() => {
    const current = futureDesignStyleDraftHydrationRef.current;
    if (
      !guestDraftHydrated ||
      !current ||
      current.identityKey !== futureDraftIdentityKey ||
      current.identityGeneration !== futureDraftIdentityGenerationRef.current ||
      !current.result.envelope ||
      current.result.destructiveNormalizationProhibited
    ) {
      return;
    }
    const refreshed = hydrateDesignStyleDraftEnvelope({
      envelope: current.result.envelope,
      activeOccurrences: authoritativePhysicalOccurrencesForDomain,
      authority: futureDesignStyleDraftAuthority,
      legacyScalarFingerprint: current.result.legacyScalarFingerprint,
    });
    if (
      getFutureDesignStyleHydrationFingerprint(refreshed) ===
      current.fingerprint
    ) {
      return;
    }
    publishFutureDesignStyleHydration({
      identityKey: futureDraftIdentityKey,
      identityGeneration: current.identityGeneration,
      result: refreshed,
    });
  }, [
    guestDraftHydrated,
    futureDraftIdentityKey,
    authoritativePhysicalOccurrencesForDomain,
    futureDesignStyleDraftAuthority,
    publishFutureDesignStyleHydration,
  ]);

  useEffect(() => {
    const recovered = recoverDesignStyleHydrationAfterFailedRestore({
      persistenceStatus: futureDraftPersistenceStatus,
      hydrationPresent: Boolean(currentFutureDesignStyleDraftHydration),
      catalogueReady: stylesLoadState === "ready",
      activeOccurrences: authoritativePhysicalOccurrencesForDomain,
      authority: futureDesignStyleDraftAuthority,
    });
    if (!recovered) return;
    publishFutureDesignStyleHydration({
      identityKey: futureDraftIdentityKey,
      identityGeneration: futureDraftIdentityGenerationRef.current,
      result: recovered,
    });
    setFutureDesignStyleMutationError(null);
    setDesignStyleFailedRestoreNotice(true);
  }, [
    futureDraftPersistenceStatus,
    currentFutureDesignStyleDraftHydration,
    stylesLoadState,
    authoritativePhysicalOccurrencesForDomain,
    futureDesignStyleDraftAuthority,
    futureDraftIdentityKey,
    publishFutureDesignStyleHydration,
  ]);

  const [fabricSearchInput] = useState<string>("");
  const [fabricSearch, setFabricSearch] = useState<string>("");
  const [fabricCategoryFilter] = useState<string>("all");
  const [, setFabricPage] = useState<number>(1);

  // Sync selectedFabric if fabrics prop changes and current selectedFabric is not in fabrics
  useEffect(() => {
    if (
      selectedFabric &&
      fabrics.length > 0 &&
      !fabrics.some((f) => f?.code === selectedFabric?.code)
    ) {
      setSelectedFabric(null);
    }
  }, [fabrics, selectedFabric]);

  useEffect(() => {
    const primaryFabricCode = resolveAuthoritativePrimaryFabricCode(
      fabricAllocationState,
    );
    if (!primaryFabricCode) return;
    const primaryFabric = fabrics.find(
      (fabric) => fabric.code === primaryFabricCode,
    );
    setSelectedFabric((current) =>
      current?.code === primaryFabricCode ? current : primaryFabric || null,
    );
  }, [fabricAllocationState, fabrics]);

  // Debounce Fabric Search
  useEffect(() => {
    const timer = setTimeout(() => {
      setFabricSearch(fabricSearchInput);
    }, 300);
    return () => clearTimeout(timer);
  }, [fabricSearchInput]);

  // Reset page to 1 when fabric filters change
  useEffect(() => {
    // Reset page to 1 when fabric filters change. Bail out when already on page 1
    // so mount/filter-stable renders do not schedule a useless update.
    setFabricPage((current) => (current === 1 ? current : 1));
  }, [fabricSearch, fabricCategoryFilter]);

  // Fabric preset still applies when the catalogue can see it. Gallery styles
  // are owned by ?style= and are not written into the legacy selected-style id.
  useEffect(() => {
    if (initialFabricCode) {
      const match = fabrics.find((f) => f?.code === initialFabricCode);
      if (match) {
        setSelectedFabric(match);
      }
    }
    const styleSettled =
      !initialStyleId || stylesLoadState === "ready" || stylesLoadState === "error";
    const fabricSettled =
      !initialFabricCode ||
      fabrics.some((fabric) => fabric?.code === initialFabricCode) ||
      fabrics.length > 0;
    if ((initialStyleId || initialFabricCode) && styleSettled && fabricSettled) {
      clearInitialPreset?.();
    }
  }, [
    initialStyleId,
    initialFabricCode,
    stylesLoadState,
    styles,
    fabrics,
    clearInitialPreset,
  ]);

  const revokeUploadedDesignPreview = () => {
    if (uploadedDesignPreviewUrlRef.current) {
      URL.revokeObjectURL(uploadedDesignPreviewUrlRef.current);
      uploadedDesignPreviewUrlRef.current = null;
    }
    setUploadedDesignPreviewUrl(null);
    setUploadedDesignPreviewReferenceId(null);
  };

  const setUploadedDesignPreviewFromBlob = (
    blob: Blob,
    designReferenceId: string,
  ) => {
    if (uploadedDesignPreviewUrlRef.current) {
      URL.revokeObjectURL(uploadedDesignPreviewUrlRef.current);
    }
    const objectUrl = URL.createObjectURL(blob);
    uploadedDesignPreviewUrlRef.current = objectUrl;
    setUploadedDesignPreviewUrl(objectUrl);
    setUploadedDesignPreviewReferenceId(designReferenceId);
  };

  const invalidateUploadedDesignOperation = () => {
    uploadedDesignOperationCoordinatorRef.current.invalidate();
    uploadedDesignOperationGenerationRef.current = null;
    uploadedDesignOperationPendingRef.current = false;
    setIsUploadingDesign(false);
    setIsReplacingDesign(false);
  };

  const clearUploadedDesignLocalState = (clearError = true) => {
    invalidateUploadedDesignOperation();
    revokeUploadedDesignPreview();
    setUploadedDesignReference(null);
    setUploadedDesignComposition([]);
    setUploadedDesignAdditionalGarmentTypes([]);
    setUploadedDesignDemographic(null);
    if (clearError) setUploadedDesignError("");
  };

  useEffect(
    () => () => {
      futureGarmentRemovalGenerationRef.current += 1;
      futureGarmentRemovalStageRetentionLeaseRef.current = null;
      if (uploadedDesignPreviewUrlRef.current) {
        URL.revokeObjectURL(uploadedDesignPreviewUrlRef.current);
      }
      Object.values(
        futureDesignStyleUploadPreviewUrlByGarmentKeyRef.current,
      ).forEach((previewUrl) => URL.revokeObjectURL(previewUrl));
      Object.values(
        futureRestoredUploadedPreviewUrlByOccurrenceTokenRef.current,
      ).forEach((previewUrl) => URL.revokeObjectURL(previewUrl));
    },
    [],
  );

  useEffect(() => {
    const reference =
      activeUploadedDesignSource?.uploadReference || uploadedDesignReference;
    if (
      !reference ||
      uploadedDesignPreviewReferenceId === reference.designReferenceId
    ) {
      return;
    }
    let cancelled = false;
    setIsLoadingUploadedDesignPreview(true);
    setUploadedDesignError("");
    void CustomerDesignUploadService.readCustomerDesignDraft(reference)
      .then((blob) => {
        if (!cancelled) {
          setUploadedDesignPreviewFromBlob(blob, reference.designReferenceId);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setUploadedDesignError(getCustomerDesignUploadErrorMessage(error));
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingUploadedDesignPreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    activeUploadedDesignSource,
    uploadedDesignReference,
    uploadedDesignPreviewReferenceId,
  ]);

  useEffect(() => {
    const assignedOccurrenceTokens = new Set(
      futureDesignStyleStepProjection.occurrences.flatMap((occurrence) =>
        occurrence.assignment?.sourceKind === "uploaded"
          ? [occurrence.target.occurrenceToken]
          : [],
      ),
    );
    const previousPreviewMap =
      futureRestoredUploadedPreviewUrlByOccurrenceTokenRef.current;
    const retainedPreviewMap = retainAssignedOccurrencePreviews({
      currentByOccurrenceToken: previousPreviewMap,
      assignedOccurrenceTokens,
    });
    objectUrlsToRevokeAfterPreviewMerge({
      previousByOccurrenceToken: previousPreviewMap,
      nextByOccurrenceToken: retainedPreviewMap,
    }).forEach((previewUrl) => URL.revokeObjectURL(previewUrl));
    futureRestoredUploadedPreviewUrlByOccurrenceTokenRef.current = {
      ...retainedPreviewMap,
    };
    setFutureRestoredUploadedPreviewByOccurrenceToken((current) =>
      retainAssignedOccurrencePreviews({
        currentByOccurrenceToken: current,
        assignedOccurrenceTokens,
      }),
    );

    const identityKey = futureDraftIdentityKey;
    const identityGeneration =
      currentFutureDesignStyleDraftHydration?.identityGeneration ??
      futureDraftIdentityGenerationRef.current;
    const expectedOwnerUid =
      firebaseDraftAuth.user?.uid || auth.currentUser?.uid || null;
    const pendingSources = Object.values(
      futureUploadedDesignSourcesByUploadedSourceRef,
    ).flatMap((source) => {
      if (
        futureUploadedDesignAccessProvedBySourceKeyRef.current[source.sourceKey] ||
        futureUploadedDesignRestoreFailedBySourceKeyRef.current[source.sourceKey]
      ) {
        return [];
      }
      const uploadedSourceRef = source.uploadReference.designReferenceId;
      const occurrenceTokens = futureDesignStyleStepProjection.occurrences.flatMap(
        (occurrence) =>
          occurrence.assignment?.sourceKind === "uploaded" &&
          occurrence.assignment.uploadedSourceRef === uploadedSourceRef
            ? [occurrence.target.occurrenceToken]
            : [],
      );
      return occurrenceTokens.length > 0
        ? [
            {
              sourceKey: source.sourceKey,
              uploadedSourceRef,
              occurrenceTokens,
              source,
            },
          ]
        : [];
    });
    if (pendingSources.length === 0) return;
    let cancelled = false;
    const uncommittedPreviewUrls = new Set<string>();
    void restoreUploadedDesignOccurrencePreviews({
      sources: pendingSources,
      cancelled: () => cancelled,
      prove: async (item) => {
        const source = pendingSources.find(
          (candidate) => candidate.sourceKey === item.sourceKey,
        )?.source;
        if (!source) return { status: "failed" };
        const result = await proveUploadedDesignDraftAccess({
          source,
          expectedOwnerUid,
          readCustomerDesignDraft: (reference) =>
            CustomerDesignUploadService.readCustomerDesignDraft(reference),
        });
        if (result.status === "proved") return result;
        if (result.status === "unavailable" && result.reason === "MISSING_OWNER") {
          return { status: "missing-owner" };
        }
        return { status: "failed" };
      },
      isCurrent: (item) => {
        if (cancelled) return false;
        const latest = futureDesignStyleDraftHydrationRef.current;
        const ledger = latest?.result.ledger;
        if (
          !latest ||
          !ledger ||
          latest.identityKey !== identityKey ||
          latest.identityGeneration !== identityGeneration ||
          futureDraftIdentityKey !== identityKey
        ) {
          return false;
        }
        return item.occurrenceTokens.every((occurrenceToken) => {
          const occurrence = futureDesignStyleStepProjection.occurrences.find(
            (candidate) => candidate.target.occurrenceToken === occurrenceToken,
          );
          const assignment = occurrence
            ? ledger.assignmentsByGarmentKey[occurrence.target.garmentKey]
            : undefined;
          return (
            Boolean(occurrence) &&
            assignment?.sourceKind === "uploaded" &&
            assignment.uploadedSourceRef === item.uploadedSourceRef &&
            assignment.occurrenceToken === occurrenceToken &&
            isCurrentUploadedDesignRestoreRequest({
              request: bindUploadedDesignRestoreRequest({
                draftIdentityKey: identityKey,
                identityGeneration,
                occurrenceToken,
                uploadedSourceRef: item.uploadedSourceRef,
              }),
              current: bindUploadedDesignRestoreRequest({
                draftIdentityKey: futureDraftIdentityKey,
                identityGeneration: latest.identityGeneration,
                occurrenceToken,
                uploadedSourceRef: item.uploadedSourceRef,
              }),
            })
          );
        });
      },
      createPreviewUrl: (blob) => {
        const previewUrl = URL.createObjectURL(blob);
        uncommittedPreviewUrls.add(previewUrl);
        return previewUrl;
      },
      onProved: (item) => {
        futureUploadedDesignAccessProvedBySourceKeyRef.current = {
          ...futureUploadedDesignAccessProvedBySourceKeyRef.current,
          [item.sourceKey]: true,
        };
        setFutureUploadedDesignAccessProvedBySourceKey((current) => ({
          ...current,
          [item.sourceKey]: true,
        }));
      },
      onFailed: (item) => {
        futureUploadedDesignRestoreFailedBySourceKeyRef.current = {
          ...futureUploadedDesignRestoreFailedBySourceKeyRef.current,
          [item.sourceKey]: true,
        };
        setFutureUploadedDesignRestoreFailedBySourceKey((current) => ({
          ...current,
          [item.sourceKey]: true,
        }));
      },
      onDiscardPreviewUrl: (previewUrl) => {
        uncommittedPreviewUrls.delete(previewUrl);
        URL.revokeObjectURL(previewUrl);
      },
      onPublish: (_item, updates, previewUrl) => {
        uncommittedPreviewUrls.delete(previewUrl);
        if (cancelled) {
          URL.revokeObjectURL(previewUrl);
          return;
        }
        const previous = {
          ...futureRestoredUploadedPreviewUrlByOccurrenceTokenRef.current,
        };
        const next = mergeRestoredOccurrencePreviewMap(previous, updates);
        objectUrlsToRevokeAfterPreviewMerge({
          previousByOccurrenceToken: previous,
          nextByOccurrenceToken: next,
        }).forEach((staleUrl) => URL.revokeObjectURL(staleUrl));
        futureRestoredUploadedPreviewUrlByOccurrenceTokenRef.current = {
          ...next,
        };
        setFutureRestoredUploadedPreviewByOccurrenceToken((current) =>
          mergeRestoredOccurrencePreviewMap(current, updates),
        );
      },
    });
    return () => {
      cancelled = true;
      uncommittedPreviewUrls.forEach((previewUrl) =>
        URL.revokeObjectURL(previewUrl),
      );
      uncommittedPreviewUrls.clear();
    };
  }, [
    futureDraftIdentityKey,
    currentFutureDesignStyleDraftHydration?.identityGeneration,
    firebaseDraftAuth.user?.uid,
    futureUploadedDesignSourcesByUploadedSourceRef,
    futureDesignStyleStepProjection.occurrences,
  ]);

  const applyUploadedDesignSource = (
    nextSource: UploadedDesignSource | null,
  ) => {
    invalidateFutureGarmentRemovalRetention();
    setFutureDesignSource(nextSource);
    setFutureSelectedStyleId(null);
    setFutureConfirmedDesignSourceKey(null);
    setFuturePriceActivatedFabricCode(null);
    if (!nextSource) {
      setFabricAllocationState((current) =>
        reconcileFutureFabricAllocationStateIfChanged({
          state: current,
          garmentTypeSelection,
          requiredPhysicalOccurrences: authoritativePhysicalOccurrencesForDomain,
        }),
      );
      return;
    }

    // Keep Step 1 customer selection intact. Fabric plans against the upload
    // composition via effectiveJourneyGarmentTypeSelection when the source is active.
    const fabricPlanningSelection =
      buildEffectiveUploadedJourneyGarmentTypeSelection({
        step1Selection: garmentTypeSelection,
        uploadedComposition: nextSource.fabricCapacityComposition,
        normalizedCustomDetailCatalog: normalizedGarmentTypeCatalog,
      });
    setFabricAllocationState((current) =>
      reconcileFutureFabricAllocationStateIfChanged({
        state: current,
        garmentTypeSelection: fabricPlanningSelection,
        requiredPhysicalOccurrences: authoritativePhysicalOccurrencesForDomain,
      }),
    );
  };

  const applyUploadedDesignForm = ({
    reference,
    composition,
    demographic,
  }: {
    reference: CustomerDesignUploadReference | null;
    composition: FabricCapacityGarmentSpec[];
    demographic: CustomDetailDemographic | null;
  }) => {
    setUploadedDesignReference(reference);
    setUploadedDesignComposition(composition);
    setUploadedDesignDemographic(demographic);
    const nextSource = createUploadedDesignSourceWhenReady({
      uploadReference: reference,
      fabricCapacityComposition: composition,
      demographic,
    });
    if (nextSource) {
      applyUploadedDesignSource(nextSource);
    } else if (activeUploadedDesignSource) {
      applyUploadedDesignSource(null);
    }
  };

  /**
   * Successful upload/replacement preview takes over Step 3 design authority.
   * Catalogue selection is fully cleared even when the uploaded form is still
   * incomplete (demographic pending, etc.). Local draft + preview remain.
   */
  const applySuccessfulUploadedDesignPreview = ({
    reference,
    composition,
    demographic,
  }: {
    reference: CustomerDesignUploadReference;
    composition: FabricCapacityGarmentSpec[];
    demographic: CustomDetailDemographic | null;
  }) => {
    const authority = resolveAuthorityAfterSuccessfulUploadedDesignPreview({
      uploadReference: reference,
      fabricCapacityComposition: composition,
      demographic,
    });
    setUploadedDesignReference(reference);
    setUploadedDesignComposition(composition);
    setUploadedDesignDemographic(demographic);
    setFutureSelectedStyleId(authority.selectedStyleId);
    setFutureConfirmedDesignSourceKey(authority.confirmedDesignSourceKey);
    setFuturePriceActivatedFabricCode(authority.priceActivatedFabricCode);
    if (authority.designSource) {
      applyUploadedDesignSource(authority.designSource);
      return;
    }
    // Incomplete uploaded form: drop catalogue authority without deleting the
    // private image or clearing Step 1 / Fabric unless an uploaded source was
    // already active and must be suspended until the form is complete again.
    setFutureDesignSource(null);
    if (activeUploadedDesignSource) {
      setFabricAllocationState((current) =>
        reconcileFutureFabricAllocationStateIfChanged({
          state: current,
          garmentTypeSelection,
          requiredPhysicalOccurrences: authoritativePhysicalOccurrencesForDomain,
        }),
      );
    }
  };

  const handleUploadedDesignFile = async (
    file: File,
    isReplacement: boolean,
  ) => {
    await runUploadedDesignOperation({
      coordinator: uploadedDesignOperationCoordinatorRef.current,
      kind: isReplacement ? "replacement" : "upload",
      onBegin: (operation) => {
        invalidateFutureGarmentRemovalRetention();
        uploadedDesignOperationGenerationRef.current = operation.generation;
        uploadedDesignOperationPendingRef.current = true;
        setUploadedDesignError("");
        setIsUploadingDesign(!isReplacement);
        setIsReplacingDesign(isReplacement);
      },
      validate: () =>
        CustomerDesignUploadService.validateCustomerDesignFile(file),
      execute: async () => {
        const currentReference =
          activeUploadedDesignSource?.uploadReference || uploadedDesignReference;
        const previousUploadedComposition =
          activeUploadedDesignSource?.fabricCapacityComposition.map((spec) => ({
            ...spec,
          })) || uploadedDesignComposition;
        const previousUploadedDemographic =
          activeUploadedDesignSource?.demographic || uploadedDesignDemographic;
        const replacement =
          isReplacement && currentReference
            ? await CustomerDesignUploadService.replaceCustomerDesignDraft(
                currentReference,
                file,
              )
            : {
                reference:
                  await CustomerDesignUploadService.uploadCustomerDesignDraft(
                    file,
                  ),
              };
        const composition = isReplacement
          ? previousUploadedComposition.length > 0
            ? previousUploadedComposition
            : mergeUploadedDesignCompositionWithStep1({
                step1GarmentTypes: garmentTypeSelection.garmentTypes,
                additionalGarmentTypes: [],
                preservedHiddenComposition: [],
              })
          : uploadedDesignComposition.length > 0
            ? uploadedDesignComposition
            : mergeUploadedDesignCompositionWithStep1({
                step1GarmentTypes: garmentTypeSelection.garmentTypes,
                additionalGarmentTypes: uploadedDesignAdditionalGarmentTypes,
                preservedHiddenComposition: uploadedDesignComposition,
              });
        const demographic = isReplacement
          ? previousUploadedDemographic
          : uploadedDesignDemographic;
        return {
          composition,
          demographic,
          previousUploadedComposition,
          replacement,
        };
      },
      onSuccess: ({
        composition,
        demographic,
        previousUploadedComposition,
        replacement,
      }) => {
        // Preview acceptance is the switch point: catalogue must not remain
        // selected alongside a successful uploaded preview.
        setUploadedDesignPreviewFromBlob(
          file,
          replacement.reference.designReferenceId,
        );
        applySuccessfulUploadedDesignPreview({
          reference: replacement.reference,
          composition,
          demographic,
        });
        if (isReplacement && previousUploadedComposition.length === 0) {
          setUploadedDesignAdditionalGarmentTypes([]);
        }
        setPendingCatalogStyleId(null);
        if (replacement.previousDraftCleanupError) {
          setUploadedDesignError(
            "Your new image was saved, but the previous private image could not be removed.",
          );
        }
      },
      onError: (error) => {
        setUploadedDesignError(getCustomerDesignUploadErrorMessage(error));
      },
      onFinish: (operation) => {
        if (
          uploadedDesignOperationGenerationRef.current ===
          operation.generation
        ) {
          uploadedDesignOperationPendingRef.current = false;
        }
        setIsUploadingDesign(false);
        setIsReplacingDesign(false);
      },
    });
  };

  const handleUploadedDesignCompositionToggle = (
    garmentType: FabricGarmentType,
  ) => {
    invalidateFutureGarmentRemovalRetention();
    const step1GarmentTypes = garmentTypeSelection.garmentTypes;
    const required = new Set(
      getUploadedDesignRequiredStep1GarmentTypes(step1GarmentTypes),
    );
    if (required.has(garmentType)) {
      return;
    }

    const currentComposition =
      activeUploadedDesignSource?.fabricCapacityComposition ||
      uploadedDesignComposition;
    const nextAdditional = new Set(
      getUploadedDesignAdditionalGarmentTypes({
        step1GarmentTypes,
        composition: currentComposition,
        additionalGarmentTypes: uploadedDesignAdditionalGarmentTypes,
      }),
    );
    if (nextAdditional.has(garmentType)) {
      nextAdditional.delete(garmentType);
    } else if (
      CUSTOMER_SELECTABLE_GARMENT_TYPES.includes(
        garmentType as (typeof CUSTOMER_SELECTABLE_GARMENT_TYPES)[number],
      )
    ) {
      nextAdditional.add(garmentType);
    } else {
      return;
    }

    const additionalGarmentTypes = [...nextAdditional];
    setUploadedDesignAdditionalGarmentTypes(additionalGarmentTypes);
    const composition = mergeUploadedDesignCompositionWithStep1({
      step1GarmentTypes,
      additionalGarmentTypes,
      preservedHiddenComposition:
        activeUploadedDesignSource?.fabricCapacityComposition ||
        uploadedDesignComposition,
    });
    applyUploadedDesignForm({
      reference:
        activeUploadedDesignSource?.uploadReference || uploadedDesignReference,
      composition,
      demographic:
        activeUploadedDesignSource?.demographic || uploadedDesignDemographic,
    });
  };

  const handleUploadedDesignDemographicChange = (
    demographic: CustomDetailDemographic,
  ) => {
    applyUploadedDesignForm({
      reference:
        activeUploadedDesignSource?.uploadReference || uploadedDesignReference,
      composition:
        activeUploadedDesignSource?.fabricCapacityComposition.map((spec) => ({
          ...spec,
        })) || uploadedDesignComposition,
      demographic,
    });
  };

  const activateFutureCatalogStyle = (styleId: string) => {
    invalidateFutureGarmentRemovalRetention();
    invalidateUploadedDesignOperation();
    const activated = activateFutureCatalogStyleSelection({
      styleId,
      primaryFabricCode: futurePrimaryFabricCode,
    });
    setFutureSelectedStyleId(activated.selectedStyleId);
    setFutureDesignSource(activated.designSource);
    setFutureConfirmedDesignSourceKey(activated.confirmedDesignSourceKey);
    setFuturePriceActivatedFabricCode(activated.priceActivatedFabricCode);
  };

  const deleteUploadedDesign = async ({
    reference,
    catalogStyleIdAfterDelete,
  }: {
    reference: CustomerDesignUploadReference;
    catalogStyleIdAfterDelete: string | null;
  }) => {
    if (uploadedDesignDeletionInFlightRef.current) return;
    invalidateFutureGarmentRemovalRetention();
    invalidateUploadedDesignOperation();
    const deletionGeneration =
      ++uploadedDesignDeletionGenerationRef.current;
    uploadedDesignDeletionInFlightRef.current = true;
    setIsRemovingDesign(true);
    setUploadedDesignError("");

    // A saved order may still show this upload. Detach it from the active
    // draft but keep the stored file (unknown saved-order state = keep).
    const retainedBySavedOrder = Boolean(
      savedStudioOrders?.isUploadedSourceRetained(reference.designReferenceId),
    );
    const result = await deleteUploadedDesignBeforeSourceChange({
      reference,
      deleteDraft: retainedBySavedOrder
        ? async () => undefined
        : CustomerDesignUploadService.deleteCustomerDesignDraft,
      commitSourceChange: () => {
        if (
          deletionGeneration !== uploadedDesignDeletionGenerationRef.current
        ) {
          return;
        }
        clearUploadedDesignLocalState();
        setPendingCatalogStyleId(null);
        if (catalogStyleIdAfterDelete) {
          activateFutureCatalogStyle(catalogStyleIdAfterDelete);
        } else if (activeUploadedDesignSource) {
          applyUploadedDesignSource(null);
        }
      },
    });

    if (deletionGeneration !== uploadedDesignDeletionGenerationRef.current) {
      return;
    }
    if (result.status === "failed") {
      setUploadedDesignError(
        getCustomerDesignUploadErrorMessage(result.error),
      );
    }
    uploadedDesignDeletionInFlightRef.current = false;
    setIsRemovingDesign(false);
  };

  const handleRemoveUploadedDesign = () => {
    const reference =
      activeUploadedDesignSource?.uploadReference || uploadedDesignReference;
    if (!reference) return;
    void deleteUploadedDesign({
      reference,
      catalogStyleIdAfterDelete: null,
    });
  };

  const handleSelectFutureStyle = (styleId: string) => {
    if (uploadedDesignDeletionInFlightRef.current) return;
    const previousUploadedReference =
      activeUploadedDesignSource?.uploadReference || uploadedDesignReference;
    if (!previousUploadedReference) {
      activateFutureCatalogStyle(styleId);
      return;
    }

    setPendingCatalogStyleId(styleId);
    void deleteUploadedDesign({
      reference: previousUploadedReference,
      catalogStyleIdAfterDelete: styleId,
    });
  };

  const handleRetryUploadedDesignDeletion = () => {
    const reference =
      activeUploadedDesignSource?.uploadReference || uploadedDesignReference;
    if (!reference || !pendingCatalogStyleId) return;
    void deleteUploadedDesign({
      reference,
      catalogStyleIdAfterDelete: pendingCatalogStyleId,
    });
  };

  const revalidatePreservedFabricIntegrityAfterMutation = ({
    previousState,
    nextState,
    explicitlyRepairedGarmentKeys = [],
  }: {
    previousState: FabricAllocationState;
    nextState: FabricAllocationState;
    explicitlyRepairedGarmentKeys?: readonly string[];
  }) => {
    const preservedRawFabricAllocations =
      preservedInvalidHydratedDraftFabricAllocationsRef.current;
    if (!preservedRawFabricAllocations) return;
    const repairResolution =
      revalidateHydratedFabricIntegrityAfterExplicitRepair({
        preservedRawFabricAllocations,
        previousRuntimeState: previousState,
        nextRuntimeState: nextState,
        authoritativeOccurrenceKeys: new Set(
          fabricTransactionPhysicalOccurrences.map(
            (occurrence) => occurrence.garmentKey,
          ),
        ),
        explicitlyRepairedGarmentKeys,
      });
    preservedInvalidHydratedDraftFabricAllocationsRef.current =
      repairResolution.preservedRawFabricAllocations;
    setFutureDraftFabricIntegrityBlockers([
      ...repairResolution.integrity.diagnostics,
    ]);
  };

  const handleRepairInvalidFutureFabricAssignment = (
    target: HydratedOrphanFabricAssignmentRepairTarget,
  ) => {
    const result = repairHydratedOrphanFabricAssignment({
      preservedRawFabricAllocations:
        preservedInvalidHydratedDraftFabricAllocationsRef.current,
      runtimeState: fabricAllocationState,
      authoritativeOccurrenceKeys: authoritativePhysicalOccurrenceKeys,
      target,
    });
    if (result.status !== "removed") return result;

    preservedInvalidHydratedDraftFabricAllocationsRef.current =
      result.preservedRawFabricAllocations;
    setFutureDraftFabricIntegrityBlockers([...result.integrity.diagnostics]);
    return result;
  };

  const handleAssignFutureFabricToGarment = (
    fabric: Fabric,
    garmentKey: string,
    placement?: FutureFabricPiecePlacement,
    options?: FutureFabricGarmentAssignmentOptions,
  ) => {
    const nextState = applyFutureFabricCardSelection({
      state: fabricAllocationState,
      garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
      garmentKey,
      fabricCode: fabric.code,
      fabrics,
      requiredPhysicalOccurrences: authoritativePhysicalOccurrencesForDomain,
      placement,
      detachFromSharedPiece: options?.detachFromSharedPiece === true,
      pairLoneGarment: options?.pairLoneGarment === true,
    });
    if (nextState === fabricAllocationState) {
      return nextState;
    }
    if (activeUploadedDesignSource) {
      setFuturePriceActivatedFabricCode(null);
    }
    revalidatePreservedFabricIntegrityAfterMutation({
      previousState: fabricAllocationState,
      nextState,
    });
    setFabricAllocationState(nextState);
    return nextState;
  };
  const handleChangeFutureFabricAllocationProduct = (
    allocationId: string,
    fabricCode: string,
    expectation?: ChangeFutureFabricAllocationExpectation,
  ) => {
    const result = changeFutureFabricAllocationProduct({
      state: fabricAllocationState,
      allocationId,
      nextFabricCode: fabricCode,
      fabrics,
      expectation,
    });
    if (result.status !== "assigned") {
      return {
        status: "blocked" as const,
        reason:
          result.reason === "FABRIC_STOCK_EXHAUSTED"
            ? ("FABRIC_STOCK_EXHAUSTED" as const)
            : result.reason === "ALLOCATION_NOT_FOUND"
              ? ("ALLOCATION_NOT_FOUND" as const)
              : result.reason === "ALLOCATION_CHANGED"
                ? ("ALLOCATION_CHANGED" as const)
                : ("INVALID_CAPACITY" as const),
        state: fabricAllocationState,
      };
    }
    if (result.state === fabricAllocationState) {
      return { status: "assigned" as const, state: result.state };
    }
    if (activeUploadedDesignSource) {
      setFuturePriceActivatedFabricCode(null);
    }
    revalidatePreservedFabricIntegrityAfterMutation({
      previousState: fabricAllocationState,
      nextState: result.state,
    });
    setFabricAllocationState(result.state);
    return { status: "assigned" as const, state: result.state };
  };

  const handleRemoveFutureFabricAssignment = (garmentKey: string) => {
    if (activeUploadedDesignSource) {
      setFuturePriceActivatedFabricCode(null);
    }
    const result = cancelFutureFabricCatalogueAssignment({
      state: fabricAllocationState,
      garmentKey,
    });
    if (result.status !== "cancelled") {
      return result;
    }
    if (
      additionalGarmentFabricTransaction?.garmentKey === garmentKey &&
      additionalGarmentFabricTransaction.origin === "new_addition"
    ) {
      setAdditionalGarmentFabricTransaction(null);
    }
    revalidatePreservedFabricIntegrityAfterMutation({
      previousState: fabricAllocationState,
      nextState: result.state,
      explicitlyRepairedGarmentKeys: [garmentKey],
    });
    setFabricAllocationState(result.state);
    return result;
  };

  // STEP 3: Design Details
  const showAdditionalClothesCosts = resolveShowAdditionalClothesCosts();
  const showStudioTraditionalAccessories =
    resolveShowStudioTraditionalAccessories();
  const activeCustomerDesignSelections = useMemo(
    () =>
      projectActiveCustomerDesignSelections({
        designSelections,
        showAdditionalClothesCosts,
        showTraditionalAccessories: showStudioTraditionalAccessories,
      }),
    [
      designSelections,
      showAdditionalClothesCosts,
      showStudioTraditionalAccessories,
    ],
  );
  const selectedStep1DemographicsForAdditional =
    getGarmentTypeSelectedDemographics(garmentTypeSelection);
  const isFemaleOnlyAudienceForAdditional =
    selectedStep1DemographicsForAdditional.length === 1 &&
    selectedStep1DemographicsForAdditional[0] === "female";
  const futureAdditionalGarmentConstructionOptions =
    CATALOGUE_ADDITIONAL_GARMENT_TYPES.filter(
      (garmentType) =>
        !(garmentType === "waistcoat" && isFemaleOnlyAudienceForAdditional),
    ).map((garmentType) => ({
      garmentType,
      construction: resolveGarmentConstructionPricing(
        garmentType,
        normalizedGarmentTypeCatalog,
      ),
    }));
  const remainingFabricCapacityOfferGarmentTypes = useMemo(
    () =>
      futureAdditionalGarmentConstructionOptions.flatMap(
        ({ garmentType, construction }) => {
          if (construction.status !== "resolved") return [];
          const addition = createCatalogueAdditionalGarmentSelection({
            garmentType,
            authoritativePhysicalOccurrences:
              authoritativePhysicalOccurrencesForDomain,
            authorizedOccurrenceKeys: Object.keys(
              futureAdditionalConstructionReconciliation.state.byGarmentKey,
            ),
          });
          return addition.status === "resolved" &&
            addition.selection.garmentSpec?.fabricUnits === 1
            ? [garmentType]
            : [];
        },
      ),
    [
      authoritativePhysicalOccurrencesForDomain,
      futureAdditionalGarmentConstructionOptions,
      futureAdditionalConstructionReconciliation.state.byGarmentKey,
    ],
  );
  const remainingFabricCapacityOffers = useMemo(
    () =>
      getFutureRemainingFabricCapacityOffers({
        fabricAllocationState,
        fabricStageComplete:
          futureFabricStageCompletion.isComplete &&
          (!additionalGarmentFabricTransaction ||
            additionalGarmentFabricTransaction.phase === "committed"),
        hasEligibleHalfCapacityAdditionalGarment:
          remainingFabricCapacityOfferGarmentTypes.length > 0,
      }),
    [
      additionalGarmentFabricTransaction,
      fabricAllocationState,
      futureFabricStageCompletion.isComplete,
      remainingFabricCapacityOfferGarmentTypes.length,
    ],
  );
  const remainingFabricCapacityOfferSignature =
    getRemainingFabricCapacityOfferSignature(remainingFabricCapacityOffers);
  const remainingFabricCapacityOfferPresentation =
    resolveRemainingFabricCapacityOfferPresentation({
      stageId: futureStageId,
      offerExists: Boolean(remainingFabricCapacityOfferSignature),
      offerDismissed: dismissedRemainingFabricCapacityOfferKeys.has(
        remainingFabricCapacityOfferSignature,
      ),
      requested: remainingFabricCapacityOfferRequested,
    });
  const showRemainingFabricCapacityOffer =
    remainingFabricCapacityOfferPresentation.showModal;
  const showLaterStageRemainingFabricCapacityPrompt =
    remainingFabricCapacityOfferPresentation.showPrompt;
  const remainingFabricCapacityLockedAllocationId =
    remainingFabricCapacityOfferRequestedAllocationId &&
    remainingFabricCapacityOffers.some(
      (offer) =>
        offer.allocationId === remainingFabricCapacityOfferRequestedAllocationId,
    )
      ? remainingFabricCapacityOfferRequestedAllocationId
      : null;
  const closeRemainingFabricCapacityOfferRequest = () => {
    setRemainingFabricCapacityOfferRequested(false);
    setRemainingFabricCapacityOfferRequestedAllocationId(null);
  };
  useEffect(() => {
    setRemainingFabricCapacityOfferRequested(false);
    setRemainingFabricCapacityOfferRequestedAllocationId(null);
  }, [futureStageId]);
  const futureCatalogInspection =
    inspectCustomDetailCatalog(customDetailCatalog);
  const yourGarmentsConstructionDisplayLabelByGarmentKey = useMemo(
    () =>
      projectYourGarmentsConstructionDisplayLabels({
        presentationOccurrences: futureDesignStyleStepProjection.occurrences.map(
          (occurrence) => ({
            garmentKey: occurrence.target.garmentKey,
            garmentType: occurrence.garmentType,
            broadLabel: occurrence.label,
          }),
        ),
        physicalOccurrences: authoritativePhysicalOccurrencesForDomain,
        garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
        additionalGarmentConstructionState:
          authoritativeAdditionalGarmentConstructionState,
        catalogInspection: futureCatalogInspection,
      }),
    [
      futureDesignStyleStepProjection.occurrences,
      authoritativePhysicalOccurrencesForDomain,
      effectiveJourneyGarmentTypeSelection,
      authoritativeAdditionalGarmentConstructionState,
      futureCatalogInspection,
    ],
  );
  const removedGuestUploadGarmentLabels = useMemo(() => {
    const removedGarmentKeys = new Set(futureRemovedGuestUploadGarmentKeys);
    return futureDesignStyleStepProjection.occurrences
      .filter(
        (occurrence) =>
          removedGarmentKeys.has(occurrence.target.garmentKey) &&
          !occurrence.assignment,
      )
      .map(
        (occurrence) =>
          yourGarmentsConstructionDisplayLabelByGarmentKey[
            occurrence.target.garmentKey
          ] ?? occurrence.label,
      );
  }, [
    futureRemovedGuestUploadGarmentKeys,
    futureDesignStyleStepProjection.occurrences,
    yourGarmentsConstructionDisplayLabelByGarmentKey,
  ]);
  const futureScopedCustomDetailsReconciliation =
    reconcileGarmentScopedCustomDetails({
      garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
      additionalGarments: futureAdditionalGarments,
      additionalGarmentConstructions:
        futureAdditionalConstructionReconciliation.state,
      style: futureDesignStyleSelection.selectedStyle,
      designStyleOccurrences: futureDesignStyleStepProjection.occurrences,
      catalogInspection: futureCatalogInspection,
      existingState: designSelections.garmentScopedCustomDetails,
    });
  const futureCustomDetailsCatalogue = projectFutureCustomDetailsCatalogue({
    garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
    style: futureDesignStyleSelection.selectedStyle,
    reconciliation: futureScopedCustomDetailsReconciliation,
    activeOptions: futureCatalogInspection.activeOptions,
    additionalGarments: futureAdditionalGarments,
    additionalGarmentConstructions:
      futureAdditionalConstructionReconciliation.state,
    showAdditionalClothesCosts,
  });
  const futureScopedPersonalizedInputsReconciliation =
    futureScopedCustomDetailsReconciliation
      ? reconcileGarmentScopedPersonalizedInputs({
          reconciliation: futureScopedCustomDetailsReconciliation,
          catalogInspection: futureCatalogInspection,
          existingInputs: designSelections.garmentScopedCustomDetailInputs,
        })
      : null;
  const futureCustomDetailsCompletion = futureScopedCustomDetailsReconciliation
    ? validateGarmentScopedCustomDetailsCompletion({
        earlierStagesComplete:
          futureFabricStageCompletion.isComplete &&
          isFutureDesignSourceReadyForCustomDetails,
        reconciliation: futureScopedCustomDetailsReconciliation,
        personalizedInputs:
          futureScopedPersonalizedInputsReconciliation || undefined,
        showAdditionalClothesCosts,
      })
    : null;
  const futureStep4CustomDetailsCompletion =
    futureCustomDetailsCompletion && futureScopedCustomDetailsReconciliation
      ? getCustomDetailsStageCompletion({
          stage: "custom_details",
          completion: futureCustomDetailsCompletion,
          reconciliation: futureScopedCustomDetailsReconciliation,
        })
      : null;
  const futureStep5PersonalizedAdditionsCompletion =
    futureCustomDetailsCompletion && futureScopedCustomDetailsReconciliation
      ? getCustomDetailsStageCompletion({
          stage: "personalized_additions",
          completion: futureCustomDetailsCompletion,
          reconciliation: futureScopedCustomDetailsReconciliation,
        })
      : null;
  const isFutureStep4CustomDetailsReady = isFutureCustomDetailsContentReady(
    futureStep4CustomDetailsCompletion,
  );
  const monogramNamesReady = areAssignedMonogramNamesComplete(designSelections);
  const isFutureStep5PersonalizedAdditionsReady =
    isFutureCustomDetailsContentReady(
      futureStep5PersonalizedAdditionsCompletion,
    ) && monogramNamesReady;
  const futureCustomDetailsPricing = futureScopedCustomDetailsReconciliation
    ? calculateGarmentScopedCustomDetailsPricing({
        reconciliation: futureScopedCustomDetailsReconciliation,
        catalogInspection: futureCatalogInspection,
        showAdditionalClothesCosts,
      })
    : null;
  const isFutureCustomDetailsStageReady = isFutureCustomDetailsContentReady(
    futureCustomDetailsCompletion,
  );
  const isFuturePersonalizedAdditionsNavigationReady =
    isFutureCustomDetailsStageReady && monogramNamesReady;
  const futureMeasurementPhysicalGarments = useMemo(
    () =>
      getMeasurementPhysicalGarments({
        garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
        physicalOccurrences:
          authoritativePhysicalOrder.status === "resolved"
            ? authoritativePhysicalOrder.physicalOccurrences
            : undefined,
      }),
    [authoritativePhysicalOrder, effectiveJourneyGarmentTypeSelection],
  );
  const reconciledWearerOrder = useMemo(
    () =>
      reconcileWearerOrder({
        order: wearerOrder,
        garmentKeys: futureMeasurementPhysicalGarments.map(
          (garment) => garment.garmentKey,
        ),
        compatibilityDemographic: effectiveJourneyGarmentTypeSelection.demographic,
        garments: futureMeasurementPhysicalGarments,
        garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
        additionalGarmentConstructions:
          designSelections.additionalGarmentConstructions,
      }),
    [
      wearerOrder,
      futureMeasurementPhysicalGarments,
      effectiveJourneyGarmentTypeSelection,
      designSelections.additionalGarmentConstructions,
    ],
  );
  // Single source of truth: per-wearer measurements live solely inside wearerOrder.
  const wearerOrderForPlan = reconciledWearerOrder;
  const wearerOrderForPlanRef = useRef(wearerOrderForPlan);
  wearerOrderForPlanRef.current = wearerOrderForPlan;
  const activeWearer =
    (activeWearerId
      ? wearerOrderForPlan.wearers.find(
          (wearer) => wearer.wearerId === activeWearerId,
        )
      : null) ||
    wearerOrderForPlan.wearers[0] ||
    null;
  /**
   * Latest selected person, written on render and synchronously on select/mutation,
   * so handlers running later in the same event always target the current wearer.
   */
  const activeWearerIdRef = useRef<string | null>(activeWearer?.wearerId || null);
  activeWearerIdRef.current = activeWearer?.wearerId || null;
  useEffect(() => {
    if (wearerOrderForPlan.wearers.length === 0) {
      if (activeWearerId !== null) {
        activeWearerIdRef.current = null;
        setActiveWearerId(null);
      }
      return;
    }
    const hasValidActive =
      activeWearerId !== null &&
      wearerOrderForPlan.wearers.some(
        (wearer) => wearer.wearerId === activeWearerId,
      );
    if (!hasValidActive) {
      const firstWearerId = wearerOrderForPlan.wearers[0]!.wearerId;
      activeWearerIdRef.current = firstWearerId;
      setActiveWearerId(firstWearerId);
    }
  }, [activeWearerId, wearerOrderForPlan.wearers]);
  const futureMeasurementState = useMemo<FutureMeasurementStateV1>(
    () => activeWearer?.measurement || createEmptyFutureMeasurementState(),
    [activeWearer],
  );
  // Tier-1 fit hints come only from the customer's own Measurement step.
  // They join the fingerprint only once Measurement precedes AI Try-on (#1181).
  const futureAiTryOnFitHints = useMemo(
    () =>
      buildAiTryOnFitHints({
        measurement: futureMeasurementState,
        garmentKeys: futureDesignStyleStepProjection.occurrences.map(
          (occurrence) => occurrence.target.garmentKey,
        ),
      }),
    [futureMeasurementState, futureDesignStyleStepProjection.occurrences],
  );
  // Visible order details for the Try-on prompt (ids only; no prices, names or letters).
  const futureAiTryOnOrderDetails = useMemo(
    () =>
      buildAiTryOnOrderDetails({
        occurrences: authoritativePhysicalOccurrencesForDomain,
        garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
        additionalGarmentConstructions:
          designSelections.additionalGarmentConstructions?.byGarmentKey,
        garmentScopedCustomDetails: futureScopedCustomDetailsReconciliation?.state,
        decorativeFeaturesByGarmentKey: designSelections.decorativeFeaturesByGarmentKey,
        monogramPlacementByGarmentKey: designSelections.monogramPlacementByGarmentKey,
        fabricAllocations: fabricAllocationState.fabricAllocations,
        fabrics,
      }),
    [
      authoritativePhysicalOccurrencesForDomain,
      effectiveJourneyGarmentTypeSelection,
      designSelections.additionalGarmentConstructions,
      futureScopedCustomDetailsReconciliation?.state,
      designSelections.decorativeFeaturesByGarmentKey,
      designSelections.monogramPlacementByGarmentKey,
      fabricAllocationState.fabricAllocations,
      fabrics,
    ],
  );
  const futureAiTryOnInputFingerprint = futureScopedCustomDetailsReconciliation
    ? createAiTryOnFingerprintFromOccurrenceAssignments({
        customDetailsReady: isFutureCustomDetailsStageReady,
        designSourceReady: isFutureDesignSourceReadyForCustomDetails,
        occurrences: futureDesignStyleStepProjection.occurrences.map(
          (occurrence) => ({
            garmentKey: occurrence.target.garmentKey,
            assignment: occurrence.assignment,
          }),
        ),
        visualInput: {
          garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
          fabricAllocations: fabricAllocationState.fabricAllocations,
          garmentScopedCustomDetails:
            futureScopedCustomDetailsReconciliation.state,
          physicalOccurrences: authoritativePhysicalOccurrencesForDomain,
          ...(AI_TRY_ON_FIT_HINTS_IN_FINGERPRINT
            ? { measurementFitHints: futureAiTryOnFitHints }
            : {}),
          orderDetails: futureAiTryOnOrderDetails,
        },
      })
    : null;
  // AI Try-on (Step 5): one target per wearer, each with its own garments,
  // swatch, order details, fit hints and fingerprint. 5 tries per order.
  // Step 7: the server issues the session; these are the caller's
  // credentials for it (guest token and/or Firebase ID token).
  const [aiTryOnCredentials, setAiTryOnCredentials] = useState<AiTryOnCredentials>(() =>
    createAiTryOnCredentials(null, async () => null),
  );
  /**
   * Summary can be the first step after a reload. The owner session token
   * (guest) or ID token (signed in) has to be read before that step asks
   * for saved previews, or the request looks like a new empty session.
   */
  const [aiTryOnOwnerCredentialsReady, setAiTryOnOwnerCredentialsReady] = useState(false);
  // Try-on photo, model choice, photo wearer, measurement wearer and the
  // last preview image for this tab only. Never written to the draft,
  // localStorage or the server. Cleared on a new order and sign-out.
  // Switching the photo wearer drops the photo and puts measurements back
  // on that person. A reload drops the preview bytes; the panel loads the
  // private server copy when the design fingerprint still matches.
  const [aiTryOnSessionPhoto, setAiTryOnSessionPhoto] = useState<AiTryOnSessionPhoto | null>(null);
  const [aiTryOnModelIdByWearer, setAiTryOnModelIdByWearer] = useState<Record<string, string>>({});
  const [aiTryOnSessionWearerId, setAiTryOnSessionWearerId] = useState<string | null>(null);
  const [aiTryOnSessionMeasurementWearerId, setAiTryOnSessionMeasurementWearerId] = useState<
    string | null
  >(null);
  const [aiTryOnSessionPreviews, setAiTryOnSessionPreviews] = useState<
    Record<string, AiTryOnSessionPreview>
  >({});
  const [aiTryOnSessionGallery, setAiTryOnSessionGallery] = useState<AiTryOnPreviewGalleryState>(
    () => {
      const initial = readAiTryOnPreviewGalleryState(futureDraftIdentityKey);
      if (initial.items.length > 0 || futureDraftIdentityKey !== "resolving") {
        return initial;
      }
      return readAiTryOnPreviewGalleryState("guest");
    },
  );
  const aiTryOnGalleryScopeRef = useRef(futureDraftIdentityKey);
  useEffect(() => {
    if (aiTryOnGalleryScopeRef.current === futureDraftIdentityKey) return;
    aiTryOnGalleryScopeRef.current = futureDraftIdentityKey;
    const restored = readAiTryOnPreviewGalleryState(futureDraftIdentityKey);
    setAiTryOnSessionGallery((current) => {
      if (restored.items.length > 0) return restored;
      if (current.items.length > 0 && futureDraftIdentityKey === "guest") return current;
      return restored;
    });
  }, [futureDraftIdentityKey]);
  useEffect(() => {
    if (!guestDraftHydrated) return;
    setAiTryOnSessionGallery((current) => {
      if (current.items.length > 0) return current;
      return readAiTryOnPreviewGalleryState(futureDraftIdentityKey);
    });
  }, [guestDraftHydrated, futureDraftIdentityKey]);
  const aiTryOnSessionPhotoRef = useRef(aiTryOnSessionPhoto);
  aiTryOnSessionPhotoRef.current = aiTryOnSessionPhoto;
  const replaceAiTryOnSessionPhoto = useCallback((next: AiTryOnSessionPhoto | null) => {
    setAiTryOnSessionPhoto((current) => {
      if (current?.thumbnailUrl && current.thumbnailUrl !== next?.thumbnailUrl) {
        if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
          URL.revokeObjectURL(current.thumbnailUrl);
        }
      }
      return next;
    });
  }, []);
  const clearAiTryOnSessionMemory = useCallback(() => {
    setAiTryOnSessionPhoto((current) => {
      if (current?.thumbnailUrl && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(current.thumbnailUrl);
      }
      return null;
    });
    setAiTryOnModelIdByWearer({});
    setAiTryOnSessionWearerId(null);
    setAiTryOnSessionMeasurementWearerId(null);
    setAiTryOnSessionPreviews({});
    setAiTryOnSessionGallery(EMPTY_AI_TRY_ON_PREVIEW_GALLERY_STATE);
    clearAiTryOnPreviewGalleryStorage();
  }, []);
  const loadStoredAiTryOnPreview = useCallback(
    (previewId: string) => fetchStoredAiTryOnPreview({ credentials: aiTryOnCredentials, previewId }),
    [aiTryOnCredentials],
  );
  const deleteStoredAiTryOnPreview = useCallback(
    (previewId: string) =>
      deleteStoredAiTryOnPreviews({ credentials: aiTryOnCredentials, previewId }),
    [aiTryOnCredentials],
  );
  useEffect(
    () => () => {
      const url = aiTryOnSessionPhotoRef.current?.thumbnailUrl;
      if (url && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(url);
      }
    },
    [],
  );
  const aiTryOnWearerTargets = useMemo(
    () =>
      futureScopedCustomDetailsReconciliation
        ? buildAiTryOnWearerTargets({
            occurrences: futureDesignStyleStepProjection.occurrences.map((occurrence) => {
              const assignment = occurrence.assignment;
              const catalogueStyle =
                assignment?.sourceKind === "catalog"
                  ? styles.find((style) => style.id === assignment.catalogStyleId) ?? null
                  : null;
              return {
                garmentKey: occurrence.target.garmentKey,
                garmentType: occurrence.garmentType,
                assignment,
                assignmentImage: occurrence.assignmentImage,
                uploadedDesignPreviewUrl: futureDesignStylePreviewByOccurrenceToken[occurrence.target.occurrenceToken] || null,
                styleShowsWearer: catalogueStyle?.showsWearer === true,
                styleGender: catalogueStyle?.gender ?? null,
              };
            }),
            physicalOccurrences: authoritativePhysicalOccurrencesForDomain,
            wearerOrder: wearerOrderForPlan,
            measurement: futureMeasurementState,
            customDetailsReady: isFutureCustomDetailsStageReady,
            designSourceReady: isFutureDesignSourceReadyForCustomDetails,
            garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
            additionalGarmentConstructions:
              designSelections.additionalGarmentConstructions?.byGarmentKey,
            garmentScopedCustomDetails: futureScopedCustomDetailsReconciliation.state,
            decorativeFeaturesByGarmentKey: designSelections.decorativeFeaturesByGarmentKey,
            monogramPlacementByGarmentKey: designSelections.monogramPlacementByGarmentKey,
            fabricAllocations: fabricAllocationState.fabricAllocations,
            fabrics,
          })
        : [],
    [
      futureScopedCustomDetailsReconciliation,
      futureDesignStyleStepProjection.occurrences,
      futureDesignStylePreviewByOccurrenceToken,
      styles,
      authoritativePhysicalOccurrencesForDomain,
      wearerOrderForPlan,
      futureMeasurementState,
      isFutureCustomDetailsStageReady,
      isFutureDesignSourceReadyForCustomDetails,
      effectiveJourneyGarmentTypeSelection,
      designSelections.additionalGarmentConstructions,
      designSelections.decorativeFeaturesByGarmentKey,
      designSelections.monogramPlacementByGarmentKey,
      fabricAllocationState.fabricAllocations,
      fabrics,
    ],
  );
  const aiTryOnAvailabilityState = useAiTryOnStepAvailability({
    active: guestDraftHydrated && futureStageId === "try_on",
    reloadKey: `${futureDraftIdentityKey}`,
    load: async () => {
      const credentials = aiTryOnCredentialsForIdentity(futureDraftIdentityKey);
      const availability = await fetchAiTryOnAvailability({ credentials });
      if (availability.status === "available") {
        const signedIn = futureDraftIdentityKey.startsWith("authenticated:");
        if (signedIn) {
          // The account now owns the session. If the guest session was
          // adopted, this guest-only close is a no-op; if the account already
          // had a session, it deletes the guest's previews instead of leaving
          // them unreachable until they expire.
          if (credentials.sessionToken) {
            void deleteStoredAiTryOnPreviews({
              credentials: createAiTryOnCredentials(credentials.sessionToken, async () => null),
              previewId: null,
              closeSession: true,
            });
            saveAiTryOnSessionToken(AI_TRY_ON_GUEST_IDENTITY_KEY, null);
          }
          setAiTryOnCredentials(createAiTryOnCredentials(null, credentials.getIdToken));
        } else {
          saveAiTryOnSessionToken(futureDraftIdentityKey, availability.sessionToken);
          setAiTryOnCredentials(
            createAiTryOnCredentials(availability.sessionToken, credentials.getIdToken),
          );
        }
      }
      return availability;
    },
  });
  const aiTryOnAvailability = aiTryOnAvailabilityState.details;
  const aiTryOnGatewayAvailable: boolean | "unknown" =
    aiTryOnAvailability.status === "unknown"
      ? "unknown"
      : aiTryOnAvailability.status === "available";
  // Background AI Try-on: requests outlive the step, one per wearer.
  const aiTryOnJobScope = futureDraftIdentityKey;
  const aiTryOnJobs = useAiTryOnBackgroundJobs();
  const aiTryOnScopedJobs = Object.values(aiTryOnJobs).filter(
    (job) => job.scope === aiTryOnJobScope,
  );
  /** Latest values for request callbacks that end after many renders. */
  const futureAiTryOnInputFingerprintRef = useRef(futureAiTryOnInputFingerprint);
  futureAiTryOnInputFingerprintRef.current = futureAiTryOnInputFingerprint;
  const aiTryOnWearerTargetsRef = useRef(aiTryOnWearerTargets);
  aiTryOnWearerTargetsRef.current = aiTryOnWearerTargets;
  // After a reload mid-request: look for the stored preview instead of
  // sending the request again (never a second try).
  useEffect(() => {
    if (!guestDraftHydrated) return;
    const credentials = aiTryOnCredentialsForIdentity(futureDraftIdentityKey);
    aiTryOnBackgroundJobs.resume({
      scope: futureDraftIdentityKey,
      listStoredPreviews: async () => {
        const availability = await fetchAiTryOnAvailability({ credentials });
        return availability.status === "available" ? availability.storedPreviews : null;
      },
      loadStoredPreview: (previewId) => fetchStoredAiTryOnPreview({ credentials, previewId }),
      giveUpBusy: (wearerId, jobId) => releaseAiTryOnBusyJob({ credentials, jobId, wearerKey: wearerId }),
    });
  }, [guestDraftHydrated, futureDraftIdentityKey]);
  const wearerMeasurementRuntimes = useMemo(
    () =>
      planWearerOrderMeasurements({
        order: wearerOrderForPlan,
        garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
        physicalGarments: futureMeasurementPhysicalGarments,
        garmentScopedCustomDetails: designSelections.garmentScopedCustomDetails,
        additionalGarmentConstructions:
          designSelections.additionalGarmentConstructions,
      }),
    [
      wearerOrderForPlan,
      effectiveJourneyGarmentTypeSelection,
      futureMeasurementPhysicalGarments,
      designSelections.garmentScopedCustomDetails,
      designSelections.additionalGarmentConstructions,
    ],
  );
  const activeWearerRuntime =
    wearerMeasurementRuntimes.find(
      (runtime) => runtime.wearerId === activeWearer?.wearerId,
    ) || wearerMeasurementRuntimes[0] || null;
  const futureMeasurementPlan = activeWearerRuntime?.plan || {
    blueprintVersion: "",
    route: futureMeasurementState.route,
    profiles: [],
    requirements: [],
    diagnostics: [],
    inputFingerprint: "",
    canCalculate: false,
    criticalRiskSupported: false,
    criticalRiskBlockingGarmentKeys: [],
  };
  const reconciledFutureMeasurementState =
    activeWearerRuntime?.measurement || futureMeasurementState;
  const wearerOrderMeasurementCompletion = summarizeWearerOrderMeasurementCompletion({
    order: wearerOrderForPlan,
    runtimes: wearerMeasurementRuntimes,
    physicalGarmentKeys: futureMeasurementPhysicalGarments.map(
      (garment) => garment.garmentKey,
    ),
  });
  const wearerMeasurementsComplete = wearerOrderMeasurementCompletion.complete;
  const wearerLabelById = new Map(
    wearerOrderForPlan.wearers.map((wearer) => [
      wearer.wearerId,
      wearerAssignmentLabel(wearer.displayName, wearer.presentationOrder),
    ]),
  );
  const labelForMeasurementWearer = (wearerId: string, displayName: string) =>
    wearerLabelById.get(wearerId) ||
    wearerAssignmentLabel(displayName, 0);
  const measurementEmptyWearerLabels = wearerMeasurementRuntimes
    .filter((runtime) => runtime.garmentKeys.length === 0)
    .map((runtime) =>
      labelForMeasurementWearer(runtime.wearerId, runtime.displayName),
    );
  const measurementOtherWearerIncompleteLabels = wearerMeasurementRuntimes
    .filter(
      (runtime) =>
        runtime.wearerId !== activeWearer?.wearerId &&
        runtime.garmentKeys.length > 0 &&
        !isFutureMeasurementStageComplete(runtime.measurement),
    )
    .map((runtime) =>
      labelForMeasurementWearer(runtime.wearerId, runtime.displayName),
    );
  const measurementNextIncompleteWearer = (() => {
    const empty = wearerMeasurementRuntimes.find(
      (runtime) =>
        runtime.wearerId !== activeWearer?.wearerId &&
        runtime.garmentKeys.length === 0,
    );
    if (empty) {
      return {
        wearerId: empty.wearerId,
        label: labelForMeasurementWearer(empty.wearerId, empty.displayName),
      };
    }
    const incomplete = wearerMeasurementRuntimes.find(
      (runtime) =>
        runtime.wearerId !== activeWearer?.wearerId &&
        runtime.garmentKeys.length > 0 &&
        !isFutureMeasurementStageComplete(runtime.measurement),
    );
    if (!incomplete) return null;
    return {
      wearerId: incomplete.wearerId,
      label: labelForMeasurementWearer(
        incomplete.wearerId,
        incomplete.displayName,
      ),
    };
  })();
  const measurementWearerAssignmentPresentation =
    resolveWearerAssignmentPresentation({
      wearerCount: wearerOrderForPlan.wearers.length,
    });
  const measurementActiveWearerLabel =
    activeWearer &&
    (wearerOrderForPlan.wearers.length > 1 ||
      measurementWearerAssignmentPresentation === "people")
      ? labelForMeasurementWearer(activeWearer.wearerId, activeWearer.displayName)
      : null;
  const measurementActiveWearerGarmentLabels = (
    activeWearerRuntime?.garmentKeys || []
  ).map((garmentKey) => {
    const garment = futureMeasurementPhysicalGarments.find(
      (candidate) => candidate.garmentKey === garmentKey,
    );
    return (
      yourGarmentsConstructionDisplayLabelByGarmentKey[garmentKey] ||
      (garment ? getStep1GarmentDisplayLabel(garment.garmentType) : garmentKey)
    );
  });
  // Measuring-for chips: every person, in card order, with card labels and per-wearer completion.
  const measurementWearerChips = measurementActiveWearerLabel
    ? [...wearerOrderForPlan.wearers]
        .sort((left, right) => left.presentationOrder - right.presentationOrder)
        .map((wearer) => {
          const completion =
            wearerOrderMeasurementCompletion.byWearerId?.[wearer.wearerId];
          return {
            wearerId: wearer.wearerId,
            label: labelForMeasurementWearer(wearer.wearerId, wearer.displayName),
            ...(completion
              ? {
                  completedCount: completion.completedCount,
                  requiredCount: completion.requiredCount,
                  complete: completion.complete,
                  hasAssignedGarments: completion.hasAssignedGarments,
                }
              : {}),
          };
        })
    : [];
  const copyableBodyMeasurementWearers = activeWearer
    ? [...wearerOrderForPlan.wearers]
        .sort((left, right) => left.presentationOrder - right.presentationOrder)
        .filter((wearer) => wearer.wearerId !== activeWearer.wearerId)
        .map((wearer) => ({
          wearerId: wearer.wearerId,
          label: labelForMeasurementWearer(wearer.wearerId, wearer.displayName),
          sharedCount: Object.keys(
            getWearerCopyableSharedBodyMeasurements(wearer.measurement),
          ).length,
        }))
        .filter((candidate) => candidate.sharedCount > 0)
    : [];
  const commitWearerMeasurement = (
    wearerId: string | null | undefined,
    updater:
      | FutureMeasurementStateV1
      | ((current: FutureMeasurementStateV1) => FutureMeasurementStateV1),
  ) => {
    const baseOrder = wearerOrderForPlanRef.current;
    const targetWearerId = wearerId || activeWearerIdRef.current || null;
    if (!targetWearerId) return null;
    const targetWearer = baseOrder.wearers.find(
      (wearer) => wearer.wearerId === targetWearerId,
    );
    if (!targetWearer) return null;
    const nextMeasurement =
      typeof updater === "function"
        ? updater(targetWearer.measurement)
        : updater;
    const nextOrder = applyWearerMeasurementUpdate(
      baseOrder,
      baseOrder,
      targetWearerId,
      nextMeasurement,
    );
    wearerOrderForPlanRef.current = nextOrder;
    setWearerOrder((stored) =>
      applyWearerMeasurementUpdate(
        stored,
        nextOrder,
        targetWearerId,
        nextMeasurement,
      ),
    );
    return nextOrder;
  };
  /** One atomic select-wearer path for the people panel, Measuring-for chips, and Go to person. */
  const selectWearer = (nextWearerId: string) => {
    const currentOrder = wearerOrderForPlanRef.current;
    const next = currentOrder.wearers.find(
      (wearer) => wearer.wearerId === nextWearerId,
    );
    if (!next) return;
    activeWearerIdRef.current = nextWearerId;
    setActiveWearerId(nextWearerId);
    setHydratedMeasurementGarmentKey(null);
  };
  const handleSelectMeasurementWearer = selectWearer;
  /** Person-card garment tick / untick: assignment only; measurements live per wearer in wearerOrder. */
  const measurementGarmentToggleHandlers = createWearerGarmentToggleHandlers({
    getOrder: () => wearerOrderForPlanRef.current,
    getActiveWearerId: () => activeWearerIdRef.current,
    garments: futureMeasurementPhysicalGarments,
    garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
    additionalGarmentConstructions: designSelections.additionalGarmentConstructions,
    commitOrder: (order) => {
      wearerOrderForPlanRef.current = order;
      setWearerOrder(order);
    },
    reconcileOrder: (order) =>
      reconcileWearerOrder({
        order,
        garmentKeys: futureMeasurementPhysicalGarments.map(
          (garment) => garment.garmentKey,
        ),
        compatibilityDemographic: effectiveJourneyGarmentTypeSelection.demographic,
        garments: futureMeasurementPhysicalGarments,
        garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
        additionalGarmentConstructions:
          designSelections.additionalGarmentConstructions,
      }),
  });
  // Batch / Group Options (Site-wide adaptive ordering options)
  const [batchType, setBatchType] = useState<
    "community" | "alone" | "personalized" | "actual"
  >("community");
  const [initialRouteSet, setInitialRouteSet] = useState(false);
  const [customGroupCode, setCustomGroupCode] = useState<string>("");

  useEffect(() => {
    if (isPersistedOrderContextBlocked) return;
    const dynamicCtx = { ...ctx };
    if (batchType === "alone") dynamicCtx.orderType = "Individual";
    else if (batchType === "personalized")
      dynamicCtx.orderType = "Group Organizer";
    else dynamicCtx.orderType = "Community";

    const decision = OrderRoutingEngine.evaluateOrder(
      dynamicCtx,
      storeBatches || [],
    );

    if (!initialRouteSet && storeBatches) {
      if (
        decision.mode === "COMMUNITY_CLOSED" &&
        batchType === "community" &&
        !dynamicCtx.batchId
      ) {
        setBatchType("alone");
      }
      setInitialRouteSet(true);
    }
  }, [
    batchType,
    storeBatches,
    initialRouteSet,
    isPersistedOrderContextBlocked,
  ]);

  const futureFabricMaterialPricing =
    fabricAllocationState.fabricAllocations.length > 0
      ? resolveDesignStudioFabricAllocationPricing({
          fabricAllocationState,
          fabrics,
          selectedFabric,
          preserveInvalidHydratedModernData: false,
        })
      : null;
  const futureFabricAuthoritativePricing =
    futureFabricMaterialPricing?.status === "resolved" &&
    (!activeUploadedDesignSource || isFutureUploadedDesignPricingActive)
      ? calculateDesignPricing({
          route: batchType,
          design: {
            ...activeCustomerDesignSelections,
            additionalGarmentConstructions:
              futureAdditionalConstructionReconciliation.state,
          },
          materialPricing: futureFabricMaterialPricing,
          decorativeFeatureApplicabilityStyle:
            futureDesignStyleSelection.selectedStyle,
          baseGarmentComposition: futureFabricComposition,
          additionalGarments: futureAdditionalGarments,
          catalog: customDetailCatalog,
          businessSettings,
          garmentConstructionSelectionMode: "garment_type_locked",
          garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
        })
      : null;
  const futureConstructionPrice =
    getStep1BaseGarmentSpecs(effectiveJourneyGarmentTypeSelection).reduce(
      (total, spec) => {
        const resolution = getBaseConstructionForGarmentKey(
          effectiveJourneyGarmentTypeSelection,
          spec.key,
        );
        return (
          total +
          (resolution?.status === "resolved" ? resolution.totalPrice : 0)
        );
      },
      0,
    ) +
    Object.values(
      futureAdditionalConstructionReconciliation.state.byGarmentKey,
    ).reduce(
      (total, resolution) =>
        total + (resolution.status === "resolved" ? resolution.totalPrice : 0),
      0,
    );
  const futureGarmentPieceCount =
    authoritativePhysicalOccurrencesForDomain.length;
  const futureSummaryInput = {
    step1GarmentTypeSelection: garmentTypeSelection,
    garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
    designSourceKind: activeUploadedDesignSource ? ("uploaded" as const) : ("catalogue" as const),
    uploadedCompositionSpecs:
      activeUploadedDesignSource?.fabricCapacityComposition || null,
    additionalGarmentConstructionState:
      futureAdditionalConstructionReconciliation.state,
    catalogInspection: futureCatalogInspection,
    fabricAllocationState,
    fabricCompletion: futureFabricStageCompletion,
    materialPricing: futureFabricMaterialPricing,
    designStyleSelection: futureDesignStyleSelection,
    designStyleOccurrences: futureDesignStyleStepProjection.occurrences,
    uploadedPreviewByOccurrenceToken: futureDesignStylePreviewByOccurrenceToken,
    styles,
    customDetailsReconciliation: futureScopedCustomDetailsReconciliation,
    customDetailsCompletion: futureCustomDetailsCompletion,
    customDetailsPricing: futureCustomDetailsPricing,
    personalizedInputs:
      futureScopedPersonalizedInputsReconciliation?.state || null,
    designSelections: activeCustomerDesignSelections,
    aiTryOnWorkflow: futureAiTryOnWorkflow,
    measurementPlan: futureMeasurementPlan,
    measurementState: reconciledFutureMeasurementState,
    wearerOrder: wearerOrderForPlan,
    unsavedWearerNameIds,
    wearerRuntimes: wearerMeasurementRuntimes,
    basePricing: futureFabricAuthoritativePricing,
  };
  const futureSummary = projectFutureDesignStudioSummary(futureSummaryInput);
  const futureOrderIdentity =
    isPersistedOrderContextBlocked || hasUnresolvedPrivateOrderAuthorization
    ? null
    : getCanonicalOrderIdentity({
        orderType:
          batchType === "alone"
            ? "Individual"
            : batchType === "community"
              ? "Community"
              : ctx.orderType,
        batchId: batchType === "alone" ? undefined : ctx.batchId,
      });
  // Closure messages need the loaded batch list. While it loads the batch is
  // unknown: no closed message, but Review and PAY wait (see "checking").
  const communityBatchClosureStatus = resolveCommunityBatchClosureStatus(
    futureOrderIdentity,
    storeBatches || [],
    hasLoadedStoreBatches,
  );
  const communityBatchClosed = communityBatchClosureStatus === "closed";
  const communityBatchChecking = communityBatchClosureStatus === "loading";
  const closedCommunityBatchId =
    communityBatchClosed && futureOrderIdentity?.orderType === "Community"
      ? futureOrderIdentity.batchId
      : null;
  const closedCommunityBatchClosedOn = (() => {
    if (!closedCommunityBatchId) return null;
    const batch = (storeBatches || []).find(
      (entry) => entry.id === closedCommunityBatchId,
    );
    if (!batch) return null;
    const batchWindow = getBatchOrderWindow(batch);
    if (
      (batchWindow.dateReason !== "ended" &&
        batchWindow.dateReason !== "ongoing_ended") ||
      !batchWindow.effectiveCloseDate
    ) {
      return null;
    }
    // Boundaries are end of day at +01:00; show that calendar day.
    const day = new Date(batchWindow.effectiveCloseDate.getTime() + 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    return formatHomepageBatchDeadline(day);
  })();
  const closedCommunityBatchNextBatch = closedCommunityBatchId
    ? getNextOpenCommunityBatch(storeBatches || [], closedCommunityBatchId) ??
      null
    : null;
  // Order-wide measurement completion. This unlocks AI Try-on. It is also
  // required for Summary, together with the order-level Try-on workflow
  // (one preview or a skip — not a preview for every wearer). Do not use
  // active-wearer-only completeness here.
  const tryOnUnlockedByMeasurements =
    !futureMeasurementHydrationInvalid &&
    (wearerMeasurementRuntimes.length > 0
      ? wearerMeasurementsComplete
      : isTryOnUnlockedByMeasurements(reconciledFutureMeasurementState));
  const isFutureSummaryStageUnlocked =
    (futureSummary.status === "ready" ||
      futureSummary.status === "pricing_pending") &&
    tryOnUnlockedByMeasurements;
  // Summary (Step 8) waits until the order-level Try-on workflow is
  // completed or skipped. One wearer's preview or an order skip is enough.
  const orderAiTryOnFinishedForSummary =
    isOrderAiTryOnFinishedForSummary(futureAiTryOnWorkflow);
  const isFutureShippingUnlocked = isFutureShippingStageUnlocked(
    futureSummary.status,
  );
  const futureSelectedDesignPrice =
    futureSummary.pricingSummary.status === "exact"
      ? (futureSummary.pricingSummary.selectedDesignPrice
          ?.selectedDesignPrice ?? null)
      : null;
  const futureDefaultPickupLocation =
    businessSettings.productionSettings.defaultPickupLocation || "";
  const futureShippingResolution = useMemo(
    () =>
      reconcileFutureShippingState({
        state: futureShippingState,
        garmentCount: futureGarmentPieceCount,
        selectedDesignPrice: futureSelectedDesignPrice,
        defaultPickupLocation: futureDefaultPickupLocation,
      }),
    [
      futureShippingState,
      futureGarmentPieceCount,
      futureSelectedDesignPrice,
      futureDefaultPickupLocation,
    ],
  );
  const isFuturePaymentReviewUnlocked = Boolean(
    futurePaymentReviewHandoff &&
      isFuturePaymentReviewStageUnlocked(futurePaymentReviewHandoff),
  );
  const showPersistentLiveOrderSummary =
    shouldShowPersistentLiveOrderSummary(futureStageId);
  const liveOrderSummary = useMemo(() => {
    const overlayState = mergeProvisionalAdditionalConstructionForLiveSummary(
      futureAdditionalConstructionReconciliation.state,
      additionalGarmentFabricTransaction,
    );
    const summaryForLiveOrder =
      overlayState === futureAdditionalConstructionReconciliation.state
        ? futureSummary
        : projectFutureDesignStudioSummary({
            ...futureSummaryInput,
            additionalGarmentConstructionState: overlayState,
          });
    const provisionalConstructionPrice =
      overlayState !== futureAdditionalConstructionReconciliation.state &&
      additionalGarmentFabricTransaction?.construction?.status === "resolved"
        ? additionalGarmentFabricTransaction.construction.totalPrice
        : 0;
    const baseConstructionSubtotal =
      summaryForLiveOrder.pricingSummary.garmentConstructionSubtotal;
    const previewConstructionSubtotal =
      provisionalConstructionPrice > 0 && baseConstructionSubtotal !== null
        ? Math.round(
            (baseConstructionSubtotal + provisionalConstructionPrice) * 100,
          ) / 100
        : baseConstructionSubtotal;
    const baseSelectedDesignPrice =
      summaryForLiveOrder.pricingSummary.selectedDesignPrice;
    const pricedSummaryForLiveOrder =
      previewConstructionSubtotal === baseConstructionSubtotal
        ? summaryForLiveOrder
        : {
            ...summaryForLiveOrder,
            pricingSummary: {
              ...summaryForLiveOrder.pricingSummary,
              garmentConstructionSubtotal: previewConstructionSubtotal,
              selectedDesignPrice:
                baseSelectedDesignPrice?.selectedDesignPrice == null ||
                previewConstructionSubtotal === null
                  ? baseSelectedDesignPrice
                  : {
                      ...baseSelectedDesignPrice,
                      garmentConstructionSubtotal: previewConstructionSubtotal,
                      selectedDesignPrice:
                        Math.round(
                          (baseSelectedDesignPrice.selectedDesignPrice +
                            provisionalConstructionPrice) *
                            100,
                        ) / 100,
                    },
            },
          };
    return projectDesignStudioLiveOrderSummary({
      summary: pricedSummaryForLiveOrder,
      shippingResolution: futureShippingResolution,
      candidatePricing: null,
      fabricAllocationState,
      measurementState: reconciledFutureMeasurementState,
      measurementPlan: futureMeasurementPlan,
      orderMeasurementCompletion:
        wearerMeasurementRuntimes.length > 0
          ? wearerOrderMeasurementCompletion
          : null,
      designSource: activeFutureDesignSource,
      additionalConstructionState: overlayState,
      catalogInspection: futureCatalogInspection,
      showAdditionalClothesCosts,
      orderType: futureOrderIdentity?.orderType ?? ctx.orderType,
    });
  }, [
    futureSummary,
    futureSummaryInput,
    futureShippingResolution,
    fabricAllocationState,
    reconciledFutureMeasurementState,
    futureMeasurementPlan,
    wearerMeasurementRuntimes.length,
    wearerOrderMeasurementCompletion,
    activeFutureDesignSource,
    futureAdditionalConstructionReconciliation.state,
    additionalGarmentFabricTransaction,
    futureCatalogInspection,
    showAdditionalClothesCosts,
    futureOrderIdentity?.orderType,
    ctx.orderType,
  ]);
  const measurementStageIndex = DESIGN_STUDIO_STEPS.findIndex(
    (step) => step.id === "measurement",
  );
  const effectiveHighestUnlockedStageIndex =
    tryOnUnlockedByMeasurements || measurementStageIndex < 0
      ? highestUnlockedStageIndex
      : Math.min(highestUnlockedStageIndex, measurementStageIndex);
  const liveOrderSummaryUnlockedStages = useMemo(() => {
    const unlocked = new Set<DesignStudioStageId>();
    // The Summary uses the same currently-enterable authority as the Journey
    // Stepper, in addition to its in-session historical progress. The latter
    // resets while an authenticated draft is hydrated, so it cannot be the
    // Summary's only eligibility source.
    const currentlyEnterable = new Set<DesignStudioStageId>(["garment_type"]);
    if (garmentTypeStageCompletion.isComplete) {
      currentlyEnterable.add("fabric");
    }
    if (futureFabricStageCompletion.isComplete) {
      currentlyEnterable.add("design_style");
    }
    if (isFutureDesignSourceReadyForCustomDetails) {
      currentlyEnterable.add("custom_details");
    }
    if (isFutureStep4CustomDetailsReady) {
      currentlyEnterable.add("personalized_additions");
    }
    if (isFuturePersonalizedAdditionsNavigationReady) {
      currentlyEnterable.add("measurement");
    }
    if (tryOnUnlockedByMeasurements) {
      currentlyEnterable.add("try_on");
    }
    if (isFutureSummaryStageUnlocked && orderAiTryOnFinishedForSummary) {
      currentlyEnterable.add("summary");
    }
    if (isFutureShippingUnlocked) {
      currentlyEnterable.add("shipping");
    }
    if (isFuturePaymentReviewUnlocked) {
      currentlyEnterable.add("payment");
    }
    DESIGN_STUDIO_STEPS.forEach((step, index) => {
      if (index <= effectiveHighestUnlockedStageIndex || currentlyEnterable.has(step.id)) {
        unlocked.add(step.id);
      }
    });
    return unlocked;
  }, [
    effectiveHighestUnlockedStageIndex,
    garmentTypeStageCompletion.isComplete,
    futureFabricStageCompletion.isComplete,
    isFutureDesignSourceReadyForCustomDetails,
    isFutureStep4CustomDetailsReady,
    isFuturePersonalizedAdditionsNavigationReady,
    tryOnUnlockedByMeasurements,
    isFutureSummaryStageUnlocked,
    orderAiTryOnFinishedForSummary,
    isFutureShippingUnlocked,
    isFuturePaymentReviewUnlocked,
  ]);

  useEffect(() => {
    if (
      JSON.stringify(futureShippingState) !==
      JSON.stringify(futureShippingResolution.state)
    ) {
      setFutureShippingState(futureShippingResolution.state);
    }
  }, [futureShippingState, futureShippingResolution.state]);

  useEffect(() => {
    setFutureShippingState((current) =>
      prefillFutureShippingContact({
        state: current,
        name: currentUser?.name,
        email: currentUser?.email,
        phone: currentUser?.phone,
      }),
    );
  }, [currentUser?.name, currentUser?.email, currentUser?.phone]);

  useEffect(() => {
    if (previousFutureStageIdRef.current !== futureStageId) {
      if (previousFutureStageIdRef.current === "fabric") {
        const detectInputs = fabricReentryDetectInputsRef.current;
        if (detectInputs) {
          fabricReentryBaselineRef.current = captureFabricReentryBaseline({
            garmentTypeSelection: detectInputs.garmentTypeSelection,
            fabricAllocationState: detectInputs.fabricAllocationState,
            requiredPhysicalOccurrences:
              detectInputs.requiredPhysicalOccurrences,
          });
        }
        setActiveContextualReentryGuidance(null);
        setFabricUnassignedFocusRequest(null);
      }
      if (previousFutureStageIdRef.current === "design_style") {
        setDesignStyleIncompleteFocusRequest(null);
      }
      if (previousFutureStageIdRef.current === "measurement") {
        setMeasurementGroupFocusRequest(null);
      }
      futureGarmentRemovalStageRetentionLeaseRef.current = null;
      futureGarmentRemovalConfirmationGenerationRef.current += 1;
      futureGarmentRemovalConfirmingRef.current = false;
      futureGarmentRemovalDialogRequestRef.current = null;
      setFutureGarmentRemovalDialogRequest(null);
      setFutureGarmentRemovalDialogError(null);
      setFutureGarmentRemovalDialogConfirming(false);
      setFutureGarmentRemovalFocusRequest(null);
      setFutureGarmentRemovalAnnouncement(null);
      previousFutureStageIdRef.current = futureStageId;
    }
  }, [futureStageId]);

  useEffect(() => {
    if (!guestDraftHydrated) return;
    const scrollY = pendingResumeScrollYRef.current;
    const anchorStage = pendingRestoreStageAnchorRef.current;
    if (scrollY === null && !anchorStage) return;

    let cancelled = false;
    const apply = () => {
      if (cancelled || typeof window === "undefined") return;
      const stageTarget = futureStageNavigationTargetRef.current;
      let stageTop: number | null = null;
      if (
        anchorStage &&
        stageTarget &&
        typeof stageTarget.getBoundingClientRect === "function"
      ) {
        // Keep the restored step under the sticky header instead of the
        // top of the document, where the stepper starts at Step 1.
        stageTop = Math.max(
          0,
          Math.round(
            stageTarget.getBoundingClientRect().top + window.scrollY - 96,
          ),
        );
      }
      const top =
        stageTop == null
          ? scrollY
          : typeof scrollY === "number" && scrollY > stageTop
            ? scrollY
            : stageTop;
      if (typeof top === "number") {
        window.scrollTo({ top, behavior: "auto" });
      }
    };

    const frame = window.requestAnimationFrame(apply);
    // App scrolls the active tab to the top ~150ms after data loads, and
    // entering Design Studio clears that tab's saved scroll. Re-apply after
    // that so a refresh stays on the restored step.
    const timer = window.setTimeout(() => {
      apply();
      pendingResumeScrollYRef.current = null;
      pendingRestoreStageAnchorRef.current = false;
    }, 250);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [guestDraftHydrated, futureStageId]);

  useLayoutEffect(() => {
    const request = futureStageNavigationRequest;
    if (!request || request.stage !== futureStageId) return;

    if (
      request.reentryGuidance &&
      request.reentryGuidance.destinationStageId === futureStageId
    ) {
      setActiveContextualReentryGuidance(request.reentryGuidance);
      const detectInputs = fabricReentryDetectInputsRef.current;
      if (detectInputs) {
        fabricReentryBaselineRef.current = captureFabricReentryBaseline({
          garmentTypeSelection: detectInputs.garmentTypeSelection,
          fabricAllocationState: detectInputs.fabricAllocationState,
          requiredPhysicalOccurrences:
            detectInputs.requiredPhysicalOccurrences,
        });
      }
    }

    const unassignedFocusGarmentKey =
      request.target.kind === "fabric_unassigned"
        ? request.target.garmentKey
        : (request.reentryGuidance?.focusGarmentKey ?? null);
    if (unassignedFocusGarmentKey && request.stage === "fabric") {
      setFabricUnassignedFocusRequest({
        id: request.id,
        garmentKey: unassignedFocusGarmentKey,
      });
      setFutureStageNavigationRequest((current) =>
        current?.id === request.id ? null : current,
      );
      return;
    }

    if (
      request.target.kind === "design_style_incomplete" &&
      request.stage === "design_style"
    ) {
      setDesignStyleIncompleteFocusRequest({
        id: request.id,
        occurrenceToken: request.target.occurrenceToken,
      });
      setFutureStageNavigationRequest((current) =>
        current?.id === request.id ? null : current,
      );
      return;
    }

    // Summary section-Edit jumps are fulfilled by Step 7 once the right person
    // and garment are showing; it falls back to the stage top if they are gone.
    if (
      request.target.kind === "measurement_group" &&
      request.stage === "measurement"
    ) {
      setMeasurementGroupFocusRequest({
        id: request.id,
        wearerId: request.target.wearerId,
        groupKey: request.target.groupKey,
      });
      setFutureStageNavigationRequest((current) =>
        current?.id === request.id ? null : current,
      );
      return;
    }

    // Exact Additional Garment requests are fulfilled by Step 4 after its
    // occurrence cards mount. They must not first scroll to the stage top.
    if (request.target.kind === "additional_garment") {
      setFutureStageNavigationRequest((current) =>
        current?.id === request.id ? null : current,
      );
      return;
    }

    const stageTarget = futureStageNavigationTargetRef.current;
    if (!stageTarget || typeof window === "undefined") return;
    const validationTarget =
      request.target.kind === "validation_target"
        ? stageTarget.querySelector<HTMLElement>(
            '[aria-invalid="true"], [data-validation-target="true"]',
          ) ||
          stageTarget.querySelector<HTMLElement>('[role="alert"]') ||
          stageTarget
        : stageTarget;

    let focusFrame: number | null = null;
    const frame = window.requestAnimationFrame(() => {
      validationTarget.scrollIntoView({ behavior: "auto", block: "start" });
      // Let the click that initiated the transition settle before placing
      // logical focus, otherwise Chromium can restore focus to the old action.
      focusFrame = window.requestAnimationFrame(() => {
        if (validationTarget === stageTarget) {
          stageTarget.focus({ preventScroll: true });
        } else {
          validationTarget.focus?.({ preventScroll: true });
          if (document.activeElement !== validationTarget) {
            stageTarget.focus({ preventScroll: true });
          }
        }
        setFutureStageNavigationRequest((current) =>
          current?.id === request.id ? null : current,
        );
      });
    });
    return () => {
      window.cancelAnimationFrame(frame);
      if (focusFrame !== null) window.cancelAnimationFrame(focusFrame);
    };
  }, [futureStageId, futureStageNavigationRequest]);

  useEffect(() => {
    if (
      previousFutureGarmentRemovalSessionIdentityRef.current ===
      futureDraftIdentityKey
    ) {
      return;
    }
    previousFutureGarmentRemovalSessionIdentityRef.current =
      futureDraftIdentityKey;
    futureGarmentRemovalConfirmationGenerationRef.current += 1;
    futureGarmentRemovalGenerationRef.current += 1;
    futureGarmentRemovalStageRetentionLeaseRef.current = null;
    futureGarmentRemovalConfirmingRef.current = false;
    futureGarmentRemovalDialogRequestRef.current = null;
    setFutureGarmentRemovalDialogRequest(null);
    setFutureGarmentRemovalDialogError(null);
    setFutureGarmentRemovalDialogConfirming(false);
    setFutureGarmentRemovalFocusRequest(null);
    setFutureGarmentRemovalAnnouncement(null);
  }, [futureDraftIdentityKey]);

  useLayoutEffect(() => {
    const request = futureGarmentRemovalFocusRequest;
    if (!request) return;
    if (
      request.confirmationGeneration !==
        futureGarmentRemovalConfirmationGenerationRef.current ||
      request.sessionIdentityKey !== futureGarmentRemovalSessionIdentityKey ||
      request.originStage !== futureStageId
    ) {
      setFutureGarmentRemovalFocusRequest(null);
      return;
    }

    const focusOriginHeading = (): HTMLElement | null =>
      findElementByExactDataValue<HTMLElement>(
        "data-garment-removal-list-heading",
        request.originStage,
      ) ||
      (typeof document !== "undefined"
        ? document.getElementById(
            request.originStage === "custom_details"
              ? "future-custom_details-title"
              : request.originStage === "personalized_additions"
                ? "future-personalized_additions-title"
                : request.originStage === "summary"
                ? "future-summary-title"
                : request.originStage === "payment"
                  ? "future-payment-review-title"
                  : "live-order-summary-heading",
          )
        : null);

    let focusTarget: HTMLElement | null = null;
    if (request.kind === "cancel") {
      const opener = request.opener;
      focusTarget =
        opener?.isConnected && !opener.disabled ? opener : focusOriginHeading();
    } else if (request.kind === "stale") {
      focusTarget = focusOriginHeading();
    } else {
      if (
        request.authoritySignature !==
          futurePhysicalGarmentRemovalAuthoritySignature ||
        request.removalGeneration !==
          futureGarmentRemovalGenerationRef.current
      ) {
        setFutureGarmentRemovalFocusRequest(null);
        return;
      }
      if (request.suggestedGarmentKey) {
        const suggestedButton = findElementByExactDataValue<HTMLButtonElement>(
          "data-garment-removal-button",
          request.suggestedGarmentKey,
          request.originStage,
        );
        focusTarget =
          suggestedButton && !suggestedButton.disabled
            ? suggestedButton
            : findElementByExactDataValue<HTMLElement>(
                "data-garment-removal-row-heading",
                request.suggestedGarmentKey,
              );
      }
      focusTarget ||= focusOriginHeading();
    }

    focusTarget?.focus({ preventScroll: true });
    setFutureGarmentRemovalFocusRequest(null);
  }, [
    futureGarmentRemovalFocusRequest,
    futureStageId,
    futurePhysicalGarmentRemovalAuthoritySignature,
    futureGarmentRemovalSessionIdentityKey,
    futureGarmentRemovalTargets,
  ]);

  useEffect(() => {
    const lease = futureGarmentRemovalStageRetentionLeaseRef.current;
    if (
      lease &&
      !isRemovalStageRetentionLeaseActive({
        lease,
        currentStageId: futureStageId,
        liveAuthoritySignature:
          futurePhysicalGarmentRemovalAuthoritySignature,
        removalGeneration: futureGarmentRemovalGenerationRef.current,
        sessionIdentityKey: futureDraftIdentityKey,
      })
    ) {
      futureGarmentRemovalStageRetentionLeaseRef.current = null;
    }
  }, [
    futureStageId,
    futurePhysicalGarmentRemovalAuthoritySignature,
    futureDraftIdentityKey,
  ]);

  useEffect(() => {
    if (futureStageId === "shipping" && !isFutureShippingUnlocked) {
      if (shouldRetainCurrentStageAfterGarmentRemoval("shipping")) return;
      setFutureStageId("summary");
    }
  }, [
    futureStageId,
    isFutureShippingUnlocked,
    futurePhysicalGarmentRemovalAuthoritySignature,
    futureDraftIdentityKey,
  ]);

  useEffect(() => {
    if (futureStageId === "payment" && !isFuturePaymentReviewUnlocked) {
      if (shouldRetainCurrentStageAfterGarmentRemoval("payment")) return;
      setFutureStageId("shipping");
    }
  }, [
    futureStageId,
    isFuturePaymentReviewUnlocked,
    futurePhysicalGarmentRemovalAuthoritySignature,
    futureDraftIdentityKey,
  ]);

  useEffect(
    () =>
      onAuthStateChanged(auth, (firebaseUser) => {
        setFirebaseDraftAuth({ resolved: true, user: firebaseUser });
      }),
    [],
  );

  useEffect(() => {
    allowNextStudioFutureDesignDraftSession();
    invalidateFutureGarmentRemovalRetention();
    futureDraftIdentityGenerationRef.current += 1;
    futureDraftHydrationRequestGenerationRef.current += 1;
    futureDraftAutosaveGenerationRef.current += 1;
    authenticatedCloudDraftAuthorityEstablishedRef.current = false;
    authenticatedCloudDraftUserMutationRef.current = false;
    awaitingFreshAuthenticatedDraftMutationRef.current = false;
    localOnlyHydrationOwnerUidRef.current = null;
    pendingCloudReconcileDraftRef.current = undefined;
    authenticatedCloudSyncDoneRef.current = false;
    cloudFutureDraftRevisionRef.current = null;
    cloudFutureDraftSaveQueueRef.current = Promise.resolve();
    clearFutureDesignStyleRuntimeHydration();
    setDesignStyleFailedRestoreNotice(false);
    lastPersistedFutureDraftRef.current = null;
    latestSaveableDraftRef.current = null;
    linkedSavedOrderIdRef.current = null;
    lastDesignStylePersistenceAcknowledgementRef.current = null;
    uploadedSourceCleanupCandidatesRef.current.clear();
    uploadedSourceCleanupInFlightRef.current.clear();
    lastScheduledFutureDraftRef.current = null;
    setFutureDesignStyleUploadUiByGarmentKey({});
    Object.values(
      futureDesignStyleUploadPreviewUrlByGarmentKeyRef.current,
    ).forEach((previewUrl) => URL.revokeObjectURL(previewUrl));
    futureDesignStyleUploadPreviewUrlByGarmentKeyRef.current = {};
    replaceFutureUploadedDesignSources({});
    setFutureUploadedDesignAccessProvedBySourceKey({});
    setFutureUploadedDesignRestoreFailedBySourceKey({});
    revokeRestoredUploadedDesignPreviews();
    setFutureDraftPersistenceStatus("resolving");
    setFutureDraftPersistenceReason(null);
    setFutureRemovedGuestUploadGarmentKeys([]);
    setHydratedOrderContext(null);
    setPersistedOrderContextStatus("resolving");
    futureOrderV2PreparationRef.current = null;
    futureOrderV2PreparationPrivateCapabilityRef.current = null;
    futureOrderV2PreparationPersonalizedAuthorityRef.current = null;
    futureOrderV2PreparationInFlightRef.current = false;
    futureOrderV2PaymentAttemptRef.current = null;
    futureOrderV2PaymentInFlightRef.current = false;
    setFuturePaymentReviewHandoff(null);
    setGuestDraftHydrated(false);
    preservedInvalidHydratedDraftFabricAllocationsRef.current = null;
    preservedInvalidHydratedMeasurementsRef.current = null;
    setFutureMeasurementHydrationInvalid(false);
    blockedPersistedFabricHydrationRef.current = null;
    setFutureDraftFabricIntegrityBlockers([]);

    // Remove the previous identity's dormant draft from rendered state before
    // any local or owner-scoped cloud hydration is allowed to begin.
    setGarmentTypeSelection(
      createDormantDesignStudioJourneyState({
        normalizedCustomDetailCatalog: normalizedGarmentTypeCatalog,
      }).garmentTypeSelection,
    );
    setFutureStageId("garment_type");
    setHighestUnlockedStageIndex(0);
    setFutureAiTryOnWorkflow(createEmptyAiTryOnWorkflowState());
    clearAiTryOnSessionMemory();
    const emptyWearerOrder = createEmptyWearerOrder();
    wearerOrderForPlanRef.current = emptyWearerOrder;
    setWearerOrder(emptyWearerOrder);
    activeWearerIdRef.current = null;
    setActiveWearerId(null);
    setHydratedMeasurementGarmentKey(null);
    pendingResumeScrollYRef.current = null;
    pendingRestoreStageAnchorRef.current = false;
    setFutureShippingState(createEmptyFutureShippingState());
    setFutureSelectedStyleId(null);
    setFutureDesignSource(null);
    setFutureConfirmedDesignSourceKey(null);
    setFuturePriceActivatedFabricCode(null);
    uploadedDesignDeletionGenerationRef.current += 1;
    uploadedDesignDeletionInFlightRef.current = false;
    setIsRemovingDesign(false);
    setPendingCatalogStyleId(null);
    clearUploadedDesignLocalState();
    additionalGarmentFabricTransactionRef.current = null;
    setAdditionalGarmentFabricTransaction(null);
    additionalGarmentFabricSnapshotRef.current = null;
    additionalGarmentFabricTriggerRef.current = null;
    additionalGarmentFabricScrollYRef.current = null;
    setAdditionalGarmentFabricError(null);
    additionalGarmentFabricPersistentErrorGarmentKeyRef.current = null;
    setAdditionalGarmentFabricPersistentError(null);
    additionalGarmentFabricAnnouncementGarmentKeyRef.current = null;
    setAdditionalGarmentFabricAnnouncement("");
    setFutureCustomDetailsFocusGarmentKey(null);
    setFutureAdditionalGarmentNavigationRequestId(null);
    setDesignSelections({ accessories: [] });
    setFabricAllocationState(FabricAllocationStateEngine.initialize());
    setSelectedFabric(null);
  }, [
    futureDraftIdentityKey,
    clearFutureDesignStyleRuntimeHydration,
    clearAiTryOnSessionMemory,
  ]);

  useEffect(() => {
    if (
      !canBeginFutureDesignDraftHydration({
        guestDraftHydrated,
        isLoadingData,
        stylesLoadState,
        hasFabrics: fabrics.length > 0,
        hasGarmentCatalog: normalizedGarmentTypeCatalog.length > 0,
        identityStatus: futureDraftIdentity.status,
      })
    ) {
      return;
    }
    const failFutureDraftRestore = (
      status: "blocked" | "conflict" | "invalid",
      reason: string,
    ) => {
      console.warn("Future draft restore failed.", status, reason);
      setFutureDraftPersistenceStatus(status);
      setFutureDraftPersistenceReason(reason);
    };
    if (futureDraftIdentity.status === "blocked") {
      failFutureDraftRestore("blocked", futureDraftIdentity.reason);
      return;
    }
    const identityGeneration = futureDraftIdentityGenerationRef.current;
    const hydrationRequestGeneration =
      ++futureDraftHydrationRequestGenerationRef.current;
    let cancelled = false;
    void (async () => {
      const localInspection = GuestOrderSessionService.inspectFutureDesignDraft();
      if (localInspection.status === "invalid") {
        failFutureDraftRestore("invalid", "local_draft_invalid");
        setPersistedOrderContextStatus("invalid");
        setGuestDraftHydrated(true);
        return;
      }
      if (localInspection.status === "unavailable") {
        failFutureDraftRestore("blocked", "local_draft_unavailable");
        setPersistedOrderContextStatus("unavailable");
        setGuestDraftHydrated(true);
        return;
      }
      let localDraft = null;
      if (localInspection.status === "valid") {
        // The intentional Studio entry may now perform the established legacy
        // migration. Preflight itself never reaches this mutating loader.
        const loaded = GuestOrderSessionService.loadFutureDesignDraftForHydration();
        if (loaded.status === "invalid") {
          failFutureDraftRestore("invalid", "local_draft_invalid");
          setPersistedOrderContextStatus("invalid");
          setGuestDraftHydrated(true);
          return;
        }
        if (loaded.status === "unavailable") {
          failFutureDraftRestore("blocked", "local_draft_unavailable");
          setPersistedOrderContextStatus("unavailable");
          setGuestDraftHydrated(true);
          return;
        }
        if (loaded.status !== "loaded") {
          failFutureDraftRestore("invalid", `local_draft_${loaded.status}`);
          setPersistedOrderContextStatus("invalid");
          setGuestDraftHydrated(true);
          return;
        }
        localDraft = loaded.draft;
      }
      let storedDraft = localDraft;
      let hydratedPersistenceReason: string | null = null;
      let shouldSynchronizeAfterLocalPaint = false;
      const applyAuthenticatedSynchronization = (
        synchronization: AuthenticatedFutureDraftSyncResult,
        ownerUid: string,
      ):
        | { ok: true; draft: GuestDesignDraft | null; reapply: boolean }
        | { ok: false } => {
        if (synchronization.status === "conflict") {
          cloudFutureDraftRevisionRef.current = synchronization.record.revision;
          failFutureDraftRestore("conflict", "local_and_cloud_drafts_differ");
          setPersistedOrderContextStatus("unavailable");
          return { ok: false };
        }
        if (
          synchronization.status === "invalid" ||
          synchronization.status === "blocked"
        ) {
          failFutureDraftRestore(synchronization.status, synchronization.reason);
          setPersistedOrderContextStatus(
            synchronization.status === "invalid" ? "invalid" : "unavailable",
          );
          return { ok: false };
        }
        if (
          synchronization.draft &&
          !getPersistedDraftOrderIdentity(synchronization.draft)
        ) {
          failFutureDraftRestore("invalid", "cloud_draft_missing_order_identity");
          setPersistedOrderContextStatus("invalid");
          setGuestDraftHydrated(true);
          return { ok: false };
        }
        cloudFutureDraftRevisionRef.current =
          synchronization.record?.revision ?? null;
        if (synchronization.record) {
          GuestOrderSessionService.recordFutureDesignDraftCloudSynchronization(
            ownerUid,
            synchronization.record.revision,
          );
          if (
            synchronization.status === "guest_transferred" ||
            synchronization.status === "equivalent" ||
            synchronization.status === "cloud_restored" ||
            synchronization.status === "cloud_cleared"
          ) {
            GuestOrderSessionService.clearFutureDesignDraftAfterCloudSynchronization();
          }
        }
        if (synchronization.status === "cloud_cleared") {
          awaitingFreshAuthenticatedDraftMutationRef.current = true;
        }
        const reapply =
          synchronization.status === "cloud_restored" ||
          synchronization.status === "cloud_cleared" ||
          synchronization.status === "guest_transferred";
        return { ok: true, draft: synchronization.draft, reapply };
      };

      if (pendingCloudReconcileDraftRef.current !== undefined) {
        storedDraft = pendingCloudReconcileDraftRef.current;
        pendingCloudReconcileDraftRef.current = undefined;
        authenticatedCloudSyncDoneRef.current = true;
      } else if (futureDraftIdentity.status === "pending_authenticated") {
        if (!localDraft) {
          // No local copy yet — wait for customer bootstrap + cloud sync.
          return;
        }
        const removal = removeForeignUploadedDesignSources(
          localDraft,
          futureDraftIdentity.ownerUid,
        );
        if (removal.draft !== localDraft) {
          GuestOrderSessionService.saveFutureDesignDraft(removal.draft);
          localDraft = removal.draft;
        }
        if (removal.removedGarmentKeys.length > 0) {
          setFutureRemovedGuestUploadGarmentKeys((current) => [
            ...new Set([...current, ...removal.removedGarmentKeys]),
          ]);
        }
        localOnlyHydrationOwnerUidRef.current = futureDraftIdentity.ownerUid;
        storedDraft = localDraft;
      } else if (futureDraftIdentity.status === "authenticated") {
        const localDraftProvenance =
          authenticatedCloudDraftAuthorityEstablishedRef.current &&
          authenticatedCloudDraftUserMutationRef.current
            ? "authenticated_user_edit"
            : "pre_authenticated_cloud_authority";
        const repository =
          futureDraftRepository ??
          createFirebaseAuthenticatedFutureDraftRepository({
            customer: currentUser,
            authResolved: firebaseDraftAuth.resolved,
            firebaseUser: firebaseDraftAuth.user,
          });
        const removedGuestUploadGarmentKeys = new Set(
          guestUploadedDesignOwnershipContinuity.takeRemovedGarmentKeys(),
        );
        if (localDraft) {
          const removal = removeForeignUploadedDesignSources(
            localDraft,
            futureDraftIdentity.ownerUid,
          );
          if (removal.draft !== localDraft) {
            GuestOrderSessionService.saveFutureDesignDraft(removal.draft);
            localDraft = removal.draft;
          }
          removal.removedGarmentKeys.forEach((garmentKey) =>
            removedGuestUploadGarmentKeys.add(garmentKey),
          );
        }
        if (removedGuestUploadGarmentKeys.size > 0) {
          setFutureRemovedGuestUploadGarmentKeys((current) => [
            ...new Set([...current, ...removedGuestUploadGarmentKeys]),
          ]);
        }
        if (localDraft) {
          // Paint the local draft immediately; reconcile cloud afterward.
          localOnlyHydrationOwnerUidRef.current = null;
          storedDraft = localDraft;
          shouldSynchronizeAfterLocalPaint = true;
        } else {
          localOnlyHydrationOwnerUidRef.current = null;
          let synchronization;
          try {
            synchronization = await repository.synchronize(localDraft, {
              localDraftProvenance,
            });
          } catch (error) {
            if (
              !cancelled &&
              identityGeneration === futureDraftIdentityGenerationRef.current &&
              hydrationRequestGeneration ===
                futureDraftHydrationRequestGenerationRef.current
            ) {
              console.error("Future draft synchronization failed.", error);
              failFutureDraftRestore(
                "blocked",
                `synchronize_threw:${error instanceof Error ? error.message : String(error)}`,
              );
              setPersistedOrderContextStatus("unavailable");
            }
            return;
          }
          if (
            cancelled ||
            identityGeneration !== futureDraftIdentityGenerationRef.current ||
            hydrationRequestGeneration !==
              futureDraftHydrationRequestGenerationRef.current
          ) {
            return;
          }
          const applied = applyAuthenticatedSynchronization(
            synchronization,
            futureDraftIdentity.ownerUid,
          );
          if (!applied.ok) {
            return;
          }
          storedDraft = applied.draft;
          authenticatedCloudSyncDoneRef.current = true;
        }
      }
      if (
        cancelled ||
        identityGeneration !== futureDraftIdentityGenerationRef.current ||
        hydrationRequestGeneration !==
          futureDraftHydrationRequestGenerationRef.current
      ) {
        return;
      }
      // Persisted identity must be valid before any selections hydrate. This
      // applies equally after a reload without an in-memory order context: a
      // missing Community batch ID may never fall back to the current batch.
      const persistedIdentity = storedDraft
        ? getPersistedDraftOrderIdentity(storedDraft)
        : null;
      const isPersistedPrivateBatch =
        persistedIdentity?.orderType === "Group Organizer" ||
        persistedIdentity?.orderType === "Group Member";
      if (storedDraft && isPersistedPrivateBatch) {
        // Group roles are shared by legacy PUBLIC personalized groups and
        // hardened PRIVATE batches. Visibility comes from the referenced
        // group, never from the role label.
        const referencedGroup = storeCustomGroups.find(
          (group) => group.batchId === persistedIdentity.batchId,
        );
        // Once this hydration has resolved the referenced group as PRIVATE,
        // retain only its canonical identity and visibility before evaluating
        // the caller's current authority. That way an authorization failure
        // or a later listener reset cannot turn a persisted private route
        // into the current Community batch. A role label alone never sets
        // this marker, so released PUBLIC personalized drafts remain public.
        if (referencedGroup?.visibility === "PRIVATE") {
          retainedGroupOrderIdentityRef.current = {
            identity: persistedIdentity,
            visibility: "PRIVATE",
          };
        }
        const requiresPrivateAuthority =
          referencedGroup?.visibility === "PRIVATE" ||
          (!referencedGroup &&
            retainedGroupOrderIdentityRef.current?.identity.batchId ===
              persistedIdentity.batchId &&
            retainedGroupOrderIdentityRef.current.visibility === "PRIVATE");
        if (requiresPrivateAuthority && futureDraftIdentity.status === "guest") {
          failFutureDraftRestore("invalid", "private_batch_requires_sign_in");
          setPersistedOrderContextStatus("invalid");
          setGuestDraftHydrated(true);
          return;
        }
        if (
          requiresPrivateAuthority &&
          futureDraftIdentity.status === "pending_authenticated"
        ) {
          // Wait for customer bootstrap before deciding private-batch access.
          return;
        }
        if (requiresPrivateAuthority && !customGroupPrivateAccessReady) {
          // Do not convert a temporarily unresolved UID-scoped listener into
          // either a Community batch or a local authorization decision.
          return;
        }
      }
      const persistedHydration = storedDraft
        ? resolvePersistedDraftHydrationContext(
            storedDraft,
            storeBatches || [],
            businessSettings.productionSettings.defaultPickupLocation ||
              "Eindhoven",
            {
              groups: storeCustomGroups,
              viewerUid: firebaseDraftAuth.user?.uid || null,
              accessById: customGroupAccessById,
            },
          )
        : null;
      const resolvedPersistedHydration =
        persistedHydration?.status === "valid" ? persistedHydration : null;
      if (storedDraft && !resolvedPersistedHydration) {
        failFutureDraftRestore(
          "invalid",
          persistedHydration?.status === "invalid"
            ? persistedHydration.reason
            : "order_context_unresolved",
        );
        setPersistedOrderContextStatus("invalid");
        setGuestDraftHydrated(true);
        return;
      }
      // Homepage entry preflights the same condition. Keep this guard at the
      // hydration boundary so a stale or direct caller can never combine an
      // existing draft's selections with a newly supplied order context.
      if (
        storedDraft &&
        orderContext &&
        !canonicalOrderIdentitiesMatch(
          resolvedPersistedHydration?.identity || null,
          getCanonicalOrderIdentity(orderContext),
        )
      ) {
        failFutureDraftRestore("blocked", "order_context_mismatch");
        setPersistedOrderContextStatus("unavailable");
        setGuestDraftHydrated(true);
        return;
      }
      const futureJourney = createDormantDesignStudioJourneyState({
        persistedDraft: storedDraft,
        normalizedCustomDetailCatalog: normalizedGarmentTypeCatalog,
      });
      if (!orderContext) {
        const resolvedIdentity = resolvedPersistedHydration?.identity || null;
        if (isGroupRoleOrderIdentity(resolvedIdentity)) {
          const resolvedGroup = storeCustomGroups.find(
            (group) => group.batchId === resolvedIdentity.batchId,
          );
          retainedGroupOrderIdentityRef.current = {
            identity: resolvedIdentity,
            visibility: resolvedGroup?.visibility || "unknown",
          };
        }
        setHydratedOrderContext(resolvedPersistedHydration?.context || null);
      }
      setPersistedOrderContextStatus(
        storedDraft ? "valid" : "empty",
      );
      invalidateFutureGarmentRemovalRetention();
      const restoredUploadedSource = isValidUploadedDesignDraftSource(
        storedDraft?.designSource,
      )
        ? storedDraft!.designSource
        : null;
      const restoredGarmentTypeSelectionBeforeIdentity =
        futureJourney.garmentTypeSelection;
      const restoredFabricPlanningSelectionBeforeIdentity = restoredUploadedSource
        ? updateDormantGarmentTypeSelection({
            currentSelection: restoredGarmentTypeSelectionBeforeIdentity,
            normalizedCustomDetailCatalog: normalizedGarmentTypeCatalog,
            selectedGarmentTypes:
              restoredUploadedSource.fabricCapacityComposition.map(
                (spec) => spec.garmentType,
              ),
          })
        : restoredGarmentTypeSelectionBeforeIdentity;
      const hydratedAllocations = storedDraft
        ? resolveDraftHydrationAllocations(storedDraft)
        : null;
      const blockedPersistedFabricHydration =
        hydratedAllocations?.status === "invalid"
          ? {
              rawFabricAllocations: hydratedAllocations.rawFabricAllocations,
              diagnostic: hydratedAllocations.diagnostic,
            }
          : null;
      blockedPersistedFabricHydrationRef.current = blockedPersistedFabricHydration;
      if (blockedPersistedFabricHydration) {
        hydratedPersistenceReason = "fabric_allocations_invalid";
      }
      const rawFabricState = hydratedAllocations?.status === "valid"
        ? {
            fabricAllocations:
              cloneFabricAllocations(hydratedAllocations.fabricAllocations) ||
              [],
            activeAllocationId:
              hydratedAllocations.fabricAllocations[0]?.allocationId || null,
            pendingFabricGarment: null,
            awaitingFabricForPendingGarment: false,
          }
        : FabricAllocationStateEngine.initialize();
      const restoredMembershipOccurrences = buildAuthoritativePhysicalOccurrences({
        sourceKind: restoredUploadedSource ? "uploaded" : "catalogue",
        step1GarmentTypeSelection: restoredGarmentTypeSelectionBeforeIdentity,
        effectiveGarmentTypeSelection:
          restoredFabricPlanningSelectionBeforeIdentity,
        uploadedCompositionSpecs:
          restoredUploadedSource?.fabricCapacityComposition || null,
        additionalGarmentConstructionState:
          storedDraft?.designSelections?.additionalGarmentConstructions || null,
      });
      const restoredGarmentTypeSelection =
        reconcileGarmentTypeSelectionOccurrenceIdentities({
          selection: restoredGarmentTypeSelectionBeforeIdentity,
          activeGarmentKeys: restoredMembershipOccurrences.map(
            (occurrence) => occurrence.garmentKey,
          ),
        });
      const restoredFabricPlanningSelection = {
        ...restoredFabricPlanningSelectionBeforeIdentity,
        physicalOccurrenceIdentityState:
          restoredGarmentTypeSelection.physicalOccurrenceIdentityState,
      };
      const restoredLedgerParse = inspectPersistedDesignStyleDraft(
        storedDraft || {},
      );
      const restoredUploadedSources = restoreUploadedDesignSourcesFromDraft({
        rawDraft: storedDraft || {},
        ledger:
          restoredLedgerParse.status === "valid"
            ? restoredLedgerParse.envelope.ledger
            : null,
      });
      const restoredUploadedDesignStyleAuthority =
        buildUploadedDesignStyleAuthorityFromSources({
          sources: Object.values(
            restoredUploadedSources.sourcesByUploadedSourceRef,
          ),
          accessProvedSourceKeys: {},
          failedSourceKeys: {},
          confirmedDesignSourceKey: storedDraft?.confirmedDesignSourceKey,
          expectedOwnerUid:
            firebaseDraftAuth.user?.uid || auth.currentUser?.uid || null,
          ownershipTransferPending: Boolean(
            storedDraft?.uploadedDesignOwnershipTransition,
          ),
          sourceOperationStable: true,
          activeOccurrences: restoredMembershipOccurrences,
        });
      const restoredDesignStyleDraftAuthority =
        buildDesignStyleDraftValidationAuthority({
          catalogueState: stylesLoadState,
          styles,
          garmentTypeSelection: restoredGarmentTypeSelection,
          activeOccurrences: restoredMembershipOccurrences,
          uploadedSourcesByKey: restoredUploadedDesignStyleAuthority,
        });
      const restoredDesignStyleDraftHydration =
        hydrateDesignStyleDraftPersistence({
          rawDraft: storedDraft || {},
          activeOccurrences: restoredMembershipOccurrences,
          authority: restoredDesignStyleDraftAuthority,
        });
      if (
        !shouldApplyDesignStyleDraftHydration({
          requestGeneration: hydrationRequestGeneration,
          currentGeneration: futureDraftHydrationRequestGenerationRef.current,
          current: futureDesignStyleDraftHydrationRef.current?.result || null,
          incoming: restoredDesignStyleDraftHydration,
        })
      ) {
        return;
      }
      publishFutureDesignStyleHydration({
        identityKey: futureDraftIdentityKey,
        identityGeneration,
        result: restoredDesignStyleDraftHydration,
      });
      if (
        futureDraftIdentity.status === "authenticated" ||
        futureDraftIdentity.status === "pending_authenticated"
      ) {
        authenticatedCloudDraftAuthorityEstablishedRef.current = true;
        authenticatedCloudDraftUserMutationRef.current = false;
      }
      lastPersistedFutureDraftRef.current = storedDraft;
      lastScheduledFutureDraftRef.current = storedDraft;
      linkedSavedOrderIdRef.current = storedDraft?.linkedSavedOrderId || null;
      replaceFutureUploadedDesignSources(
        restoredUploadedSources.sourcesByUploadedSourceRef,
      );
      setFutureUploadedDesignAccessProvedBySourceKey({});
      setFutureUploadedDesignRestoreFailedBySourceKey({});
      revokeRestoredUploadedDesignPreviews();
      if (restoredDesignStyleDraftHydration.destructiveNormalizationProhibited) {
        hydratedPersistenceReason = `design_style_${restoredDesignStyleDraftHydration.status}`;
      }
      setGarmentTypeSelection(restoredGarmentTypeSelection);
      const restoredAuthoritativeOccurrenceKeys = new Set(
        restoredMembershipOccurrences.map((occurrence) => occurrence.garmentKey),
      );
      const hydratedFabricPreparation = blockedPersistedFabricHydration
        ? null
        : prepareHydratedFabricAllocationState({
            rawState: rawFabricState,
            garmentTypeSelection: restoredFabricPlanningSelection,
            authoritativeOccurrenceKeys: restoredAuthoritativeOccurrenceKeys,
            requiredPhysicalOccurrences: restoredMembershipOccurrences,
          });
      preservedInvalidHydratedDraftFabricAllocationsRef.current =
        hydratedFabricPreparation?.preservedRawFabricAllocations ?? null;
      setFutureDraftFabricIntegrityBlockers([
        ...(hydratedFabricPreparation?.integrity.diagnostics || []),
      ]);
      const reconciledFabricState =
        hydratedFabricPreparation?.reconciledState ?? rawFabricState;
      const restoredFabricCompletion = getFutureFabricStageCompletion({
        garmentTypeSelection: restoredFabricPlanningSelection,
        fabricAllocationState: reconciledFabricState,
        fabrics,
        requiredPhysicalOccurrences: restoredMembershipOccurrences,
        rawFabricIntegrityDiagnostics:
          hydratedFabricPreparation?.integrity.diagnostics || [],
      });
      const restoredStyleId = restoredUploadedSource
        ? null
        : storedDraft?.selectedStyleId || null;
      const restoredStyleSelection = resolveHydratedDesignStyleSelection({
        stylesLoadState,
        selectedStyleId: restoredStyleId,
        styles,
        garmentTypeSelection: restoredGarmentTypeSelection,
      });
      const restoredDesignSource =
        restoredUploadedSource || createCatalogDesignSource(restoredStyleId || "");
      const restoredSourceReady = Boolean(
        !restoredDesignStyleDraftHydration.destructiveNormalizationProhibited &&
          !restoredDesignStyleDraftHydration.migrationEvidence &&
          restoredDesignStyleDraftHydration.validation?.isComplete,
      );
      const restoredAiTryOnWorkflow =
        restoreAiTryOnWorkflowState(storedDraft?.aiTryOnWorkflow) ||
        createEmptyAiTryOnWorkflowState();
      const pendingMeasurementValue = storedDraft?.futureMeasurementState;
      const restoredShippingState = normalizeFutureShippingState(
        storedDraft?.futureShippingState,
      ).state;
      const restoredAdditionalGarments =
        projectAuthorizedAdditionalGarmentAssignments({
          additionalGarmentConstructions:
            storedDraft?.designSelections?.additionalGarmentConstructions,
          fabricAllocationState: reconciledFabricState,
        });
      const restoredAdditionalConstructions =
        reconcileAdditionalGarmentConstructionState({
          existingState:
            storedDraft?.designSelections?.additionalGarmentConstructions,
          assignments: restoredAdditionalGarments,
          normalizedCustomDetailCatalog: normalizedGarmentTypeCatalog,
        });
      const restoredCustomDetails = reconcileGarmentScopedCustomDetails({
        garmentTypeSelection: restoredFabricPlanningSelection,
        additionalGarments: restoredAdditionalGarments,
        additionalGarmentConstructions:
          restoredAdditionalConstructions.state,
        style: restoredStyleSelection.selectedStyle,
        catalogInspection: futureCatalogInspection,
        existingState:
          storedDraft?.designSelections?.garmentScopedCustomDetails,
      });
      const restoredPersonalizedInputs =
        reconcileGarmentScopedPersonalizedInputs({
          reconciliation: restoredCustomDetails,
          catalogInspection: futureCatalogInspection,
          existingInputs:
            storedDraft?.designSelections?.garmentScopedCustomDetailInputs,
        });
      const restoredCustomDetailsCompletion =
        validateGarmentScopedCustomDetailsCompletion({
          earlierStagesComplete:
            restoredFabricCompletion.isComplete && restoredSourceReady,
          reconciliation: restoredCustomDetails,
          personalizedInputs: restoredPersonalizedInputs,
          showAdditionalClothesCosts,
        });
      const restoredStep4CustomDetailsCompletion =
        getCustomDetailsStageCompletion({
          stage: "custom_details",
          completion: restoredCustomDetailsCompletion,
          reconciliation: restoredCustomDetails,
        });
      const restoredMeasurementPhysicalGarments =
        resolveHydratedMeasurementPhysicalGarments({
          garmentTypeSelection: restoredGarmentTypeSelection,
          designSource: restoredDesignSource,
          selectedStyle: restoredStyleSelection.selectedStyle,
          confirmedDesignSourceKey: storedDraft?.confirmedDesignSourceKey,
          normalizedCustomDetailCatalog: normalizedGarmentTypeCatalog,
          fabricAllocationState: reconciledFabricState,
          additionalGarmentConstructionState:
            restoredAdditionalConstructions.state,
        });
      const measurementHydration = classifyPersistedMeasurement({
        value: pendingMeasurementValue,
        garmentKeys: restoredMeasurementPhysicalGarments.map(
          (garment) => garment.garmentKey,
        ),
        compatibilityDemographic: restoredGarmentTypeSelection.demographic,
      });
      if (measurementHydration.status === "invalid") {
        preservedInvalidHydratedMeasurementsRef.current = measurementHydration;
        setFutureMeasurementHydrationInvalid(true);
      } else {
        preservedInvalidHydratedMeasurementsRef.current = null;
        setFutureMeasurementHydrationInvalid(false);
      }
      const restoredWearerOrder =
        measurementHydration.status === "valid"
          ? reconcileWearerOrder({
              order: measurementHydration.order,
              garmentKeys: restoredMeasurementPhysicalGarments.map(
                (garment) => garment.garmentKey,
              ),
              compatibilityDemographic: restoredGarmentTypeSelection.demographic,
              garments: restoredMeasurementPhysicalGarments,
              garmentTypeSelection: restoredFabricPlanningSelection,
              additionalGarmentConstructions:
                restoredAdditionalConstructions.state,
            })
          : createEmptyWearerOrder();
      const restoredWearerRuntimes = planWearerOrderMeasurements({
        order: restoredWearerOrder,
        garmentTypeSelection: restoredFabricPlanningSelection,
        physicalGarments: restoredMeasurementPhysicalGarments,
        garmentScopedCustomDetails: restoredCustomDetails.state,
        additionalGarmentConstructions: restoredAdditionalConstructions.state,
      });
      const restoredActiveRuntime = restoredWearerRuntimes[0] || null;
      const restoredReconciledMeasurementState =
        restoredActiveRuntime?.measurement || createEmptyFutureMeasurementState();
      const restoredMeasurementsComplete = isWearerOrderMeasurementComplete({
        order: restoredWearerOrder,
        runtimes: restoredWearerRuntimes,
        physicalGarmentKeys: restoredMeasurementPhysicalGarments.map(
          (garment) => garment.garmentKey,
        ),
      });
      const restoredMeasurementsReady =
        restoredWearerRuntimes.length > 0
          ? restoredMeasurementsComplete
          : isTryOnUnlockedByMeasurements(
              restoredReconciledMeasurementState,
            );
      const canRestoreSummary =
        restoredFabricCompletion.isComplete &&
        restoredSourceReady &&
        isFutureCustomDetailsContentReady(restoredCustomDetailsCompletion) &&
        isOrderAiTryOnFinishedForSummary(restoredAiTryOnWorkflow) &&
        restoredMeasurementsReady;
      const restoredShippingResolution = reconcileFutureShippingState({
        state: restoredShippingState,
        garmentCount: restoredMembershipOccurrences.length,
        selectedDesignPrice:
          typeof storedDraft?.pricingBreakdown?.selectedDesignPrice === "number"
            ? storedDraft.pricingBreakdown.selectedDesignPrice
            : null,
        defaultPickupLocation:
          businessSettings.productionSettings.defaultPickupLocation || "",
      });
      const canRestoreShipping = canRestoreSummary;
      const restoredPersonalizedAdditionsReady =
        isFutureCustomDetailsContentReady(restoredCustomDetailsCompletion);
      const restoredStep4Ready = isFutureCustomDetailsContentReady(
        restoredStep4CustomDetailsCompletion,
      );
      // Step 10 needs the in-memory review handoff, so a draft saved on
      // Order Review & Payment (for example before a guest signs in to pay)
      // reopens on Delivery & Pickup, one Review Order click from PAY.
      const restoredStageId =
        (storedDraft?.currentStageId === "shipping" ||
          storedDraft?.currentStageId === "payment") &&
        canRestoreShipping
          ? "shipping"
          : storedDraft?.currentStageId === "summary" && canRestoreSummary
            ? "summary"
            : storedDraft?.currentStageId === "try_on" &&
                restoredFabricCompletion.isComplete &&
                restoredSourceReady &&
                restoredPersonalizedAdditionsReady &&
                restoredMeasurementsReady
              ? "try_on"
              : storedDraft?.currentStageId === "measurement" &&
                  restoredFabricCompletion.isComplete &&
                  restoredSourceReady
                ? "measurement"
                : storedDraft?.currentStageId === "try_on" &&
                    restoredFabricCompletion.isComplete &&
                    restoredSourceReady &&
                    restoredPersonalizedAdditionsReady
                  ? "measurement"
                  : storedDraft?.currentStageId === "personalized_additions" &&
                    restoredFabricCompletion.isComplete &&
                    restoredSourceReady &&
                    restoredStep4Ready
                  ? "personalized_additions"
                : storedDraft?.currentStageId === "custom_details" &&
                    restoredFabricCompletion.isComplete &&
                    restoredSourceReady
                  ? "custom_details"
                  : storedDraft?.currentStageId === "design_style" &&
                      restoredFabricCompletion.isComplete
                    ? "design_style"
                    : storedDraft?.currentStageId === "try_on"
                      ? resolveTryOnRestoreFallback({
                          garmentTypeComplete:
                            futureJourney.completion.isComplete,
                          fabricComplete: restoredFabricCompletion.isComplete,
                          designSourceReady: restoredSourceReady,
                          customDetailsReady: restoredStep4Ready,
                          personalizedAdditionsReady:
                            restoredPersonalizedAdditionsReady,
                          measurementsReady: restoredMeasurementsReady,
                        }) ??
                        (futureJourney.currentStageId === "fabric"
                          ? "fabric"
                          : "garment_type")
                      : futureJourney.currentStageId === "fabric"
                        ? "fabric"
                        : "garment_type";
      setFutureStageId(restoredStageId);
      setFutureAiTryOnWorkflow(restoredAiTryOnWorkflow);
      const restoredResumeLocus = resolveDesignStudioResumeLocus({
        locus: storedDraft?.resumeLocus,
        wearerIds: restoredWearerOrder.wearers.map((wearer) => wearer.wearerId),
        garmentKeys: restoredMeasurementPhysicalGarments.map(
          (garment) => garment.garmentKey,
        ),
      });
      const restoredWearerId =
        restoredResumeLocus.activeWearerId ||
        restoredWearerOrder.wearers[0]?.wearerId ||
        null;
      const hydratedWearerOrder =
        restoredWearerId && restoredResumeLocus.measurementGarmentKey
          ? updateWearerMeasurement(
              restoredWearerOrder,
              restoredWearerId,
              {
                ...(restoredWearerOrder.wearers.find(
                  (wearer) => wearer.wearerId === restoredWearerId,
                )?.measurement || restoredReconciledMeasurementState),
                activeGarmentKey: restoredResumeLocus.measurementGarmentKey,
              },
            )
          : restoredWearerOrder;
      wearerOrderForPlanRef.current = hydratedWearerOrder;
      setWearerOrder(hydratedWearerOrder);
      activeWearerIdRef.current = restoredWearerId;
      setActiveWearerId(restoredWearerId);
      setHydratedMeasurementGarmentKey(
        restoredResumeLocus.measurementGarmentKey,
      );
      pendingResumeScrollYRef.current = restoredResumeLocus.scrollY;
      pendingRestoreStageAnchorRef.current = Boolean(storedDraft);
      setFutureShippingState(restoredShippingResolution.state);
      setFutureSelectedStyleId(restoredStyleId);
      setFutureDesignSource(restoredDesignSource);
      setFutureConfirmedDesignSourceKey(
        storedDraft?.confirmedDesignSourceKey || null,
      );
      setFuturePriceActivatedFabricCode(
        storedDraft?.priceActivatedFabricCode || null,
      );
      if (restoredUploadedSource) {
        setUploadedDesignReference(restoredUploadedSource.uploadReference);
        setUploadedDesignComposition(
          restoredUploadedSource.fabricCapacityComposition.map((spec) => ({
            ...spec,
          })),
        );
        setUploadedDesignAdditionalGarmentTypes(
          getUploadedDesignAdditionalGarmentTypes({
            step1GarmentTypes: restoredGarmentTypeSelection.garmentTypes,
            composition: restoredUploadedSource.fabricCapacityComposition,
          }),
        );
        setUploadedDesignDemographic(restoredUploadedSource.demographic);
        if (
          getUploadedDesignCompositionNeedsReview(
            restoredUploadedSource.fabricCapacityComposition,
          )
        ) {
          setUploadedDesignError(
            UPLOADED_DESIGN_COMPOSITION_NEEDS_REVIEW_MESSAGE,
          );
        }
      } else {
        setUploadedDesignAdditionalGarmentTypes([]);
        setUploadedDesignComposition(
          mergeUploadedDesignCompositionWithStep1({
            step1GarmentTypes: restoredGarmentTypeSelection.garmentTypes,
            additionalGarmentTypes: [],
          }),
        );
      }
      setDesignSelections(
        clearHiddenStudioTraditionalAccessories(
          {
            ...(storedDraft?.designSelections || { accessories: [] }),
            additionalGarmentConstructions:
              restoredAdditionalConstructions.state,
            garmentScopedCustomDetails: restoredCustomDetails.state,
            garmentScopedCustomDetailInputs: restoredPersonalizedInputs.state,
          },
          showStudioTraditionalAccessories,
        ),
      );
      setFabricAllocationState(reconciledFabricState);
      setSelectedFabric(
        fabrics.find(
          (fabric) =>
            fabric.code ===
            reconciledFabricState.fabricAllocations[0]?.fabricCode,
        ) || null,
      );
      if (hydratedPersistenceReason) {
        failFutureDraftRestore("invalid", hydratedPersistenceReason);
      } else {
        setFutureDraftPersistenceStatus("ready");
        setFutureDraftPersistenceReason(null);
        setDesignStyleFailedRestoreNotice(false);
      }
      setGuestDraftHydrated(true);

      if (
        shouldSynchronizeAfterLocalPaint &&
        futureDraftIdentity.status === "authenticated"
      ) {
        const localDraftProvenance =
          authenticatedCloudDraftAuthorityEstablishedRef.current &&
          authenticatedCloudDraftUserMutationRef.current
            ? "authenticated_user_edit"
            : "pre_authenticated_cloud_authority";
        const repository =
          futureDraftRepository ??
          createFirebaseAuthenticatedFutureDraftRepository({
            customer: currentUser,
            authResolved: firebaseDraftAuth.resolved,
            firebaseUser: firebaseDraftAuth.user,
          });
        let synchronization;
        try {
          synchronization = await repository.synchronize(localDraft, {
            localDraftProvenance,
          });
        } catch (error) {
          if (
            !cancelled &&
            identityGeneration === futureDraftIdentityGenerationRef.current &&
            hydrationRequestGeneration ===
              futureDraftHydrationRequestGenerationRef.current
          ) {
            console.error("Future draft synchronization failed.", error);
            failFutureDraftRestore(
              "blocked",
              `synchronize_threw:${error instanceof Error ? error.message : String(error)}`,
            );
            setPersistedOrderContextStatus("unavailable");
          }
          return;
        }
        if (
          cancelled ||
          identityGeneration !== futureDraftIdentityGenerationRef.current ||
          hydrationRequestGeneration !==
            futureDraftHydrationRequestGenerationRef.current
        ) {
          return;
        }
        const applied = applyAuthenticatedSynchronization(
          synchronization,
          futureDraftIdentity.ownerUid,
        );
        if (!applied.ok) {
          return;
        }
        authenticatedCloudSyncDoneRef.current = true;
        if (applied.reapply) {
          pendingCloudReconcileDraftRef.current = applied.draft;
          setGuestDraftHydrated(false);
        }
      }
    })().catch((error) => {
      if (
        !cancelled &&
        identityGeneration === futureDraftIdentityGenerationRef.current &&
        hydrationRequestGeneration ===
          futureDraftHydrationRequestGenerationRef.current
      ) {
        console.error("Future draft hydration failed.", error);
        failFutureDraftRestore(
          "invalid",
          `hydration_threw:${error instanceof Error ? error.message : String(error)}`,
        );
        setPersistedOrderContextStatus("invalid");
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    currentUser,
    firebaseDraftAuth,
    futureDraftIdentity,
    futureDraftIdentityKey,
    guestDraftHydrated,
    isLoadingData,
    stylesLoadState,
    customDetailCatalog,
    fabrics,
    styles,
    orderContext,
    storeBatches,
    storeCustomGroups,
    customGroupAccessById,
    customGroupPrivateAccessReady,
    businessSettings.productionSettings.defaultPickupLocation,
    publishFutureDesignStyleHydration,
  ]);

  // After a pending-authenticated local paint, reconcile the cloud draft once
  // the application customer is ready — without hard-resetting Studio.
  useEffect(() => {
    if (futureDraftIdentity.status !== "authenticated") return;
    if (!guestDraftHydrated) return;
    if (authenticatedCloudSyncDoneRef.current) return;
    if (localOnlyHydrationOwnerUidRef.current !== futureDraftIdentity.ownerUid) {
      return;
    }
    if (!currentUser) return;

    const identityGeneration = futureDraftIdentityGenerationRef.current;
    const hydrationRequestGeneration =
      futureDraftHydrationRequestGenerationRef.current;
    let cancelled = false;
    localOnlyHydrationOwnerUidRef.current = null;

    void (async () => {
      const localInspection = GuestOrderSessionService.inspectFutureDesignDraft();
      let localDraft =
        localInspection.status === "valid"
          ? GuestOrderSessionService.loadFutureDesignDraftForHydration()
          : null;
      const loadedDraft =
        localDraft && localDraft.status === "loaded" ? localDraft.draft : null;
      const localDraftProvenance =
        authenticatedCloudDraftAuthorityEstablishedRef.current &&
        authenticatedCloudDraftUserMutationRef.current
          ? "authenticated_user_edit"
          : "pre_authenticated_cloud_authority";
      const repository =
        futureDraftRepository ??
        createFirebaseAuthenticatedFutureDraftRepository({
          customer: currentUser,
          authResolved: firebaseDraftAuth.resolved,
          firebaseUser: firebaseDraftAuth.user,
        });
      let synchronization: AuthenticatedFutureDraftSyncResult;
      try {
        synchronization = await repository.synchronize(loadedDraft, {
          localDraftProvenance,
        });
      } catch (error) {
        if (!cancelled) {
          console.error("Future draft synchronization failed.", error);
          setFutureDraftPersistenceStatus("blocked");
          setFutureDraftPersistenceReason(
            `synchronize_threw:${error instanceof Error ? error.message : String(error)}`,
          );
        }
        return;
      }
      if (
        cancelled ||
        identityGeneration !== futureDraftIdentityGenerationRef.current ||
        hydrationRequestGeneration !==
          futureDraftHydrationRequestGenerationRef.current
      ) {
        return;
      }
      if (synchronization.status === "conflict") {
        cloudFutureDraftRevisionRef.current = synchronization.record.revision;
        setFutureDraftPersistenceStatus("conflict");
        setFutureDraftPersistenceReason("local_and_cloud_drafts_differ");
        return;
      }
      if (
        synchronization.status === "invalid" ||
        synchronization.status === "blocked"
      ) {
        setFutureDraftPersistenceStatus(synchronization.status);
        setFutureDraftPersistenceReason(synchronization.reason);
        return;
      }
      cloudFutureDraftRevisionRef.current =
        synchronization.record?.revision ?? null;
      if (synchronization.record) {
        GuestOrderSessionService.recordFutureDesignDraftCloudSynchronization(
          futureDraftIdentity.ownerUid,
          synchronization.record.revision,
        );
        if (
          synchronization.status === "guest_transferred" ||
          synchronization.status === "equivalent" ||
          synchronization.status === "cloud_restored" ||
          synchronization.status === "cloud_cleared"
        ) {
          GuestOrderSessionService.clearFutureDesignDraftAfterCloudSynchronization();
        }
      }
      if (synchronization.status === "cloud_cleared") {
        awaitingFreshAuthenticatedDraftMutationRef.current = true;
      }
      authenticatedCloudSyncDoneRef.current = true;
      if (
        synchronization.status === "cloud_restored" ||
        synchronization.status === "cloud_cleared" ||
        synchronization.status === "guest_transferred"
      ) {
        pendingCloudReconcileDraftRef.current = synchronization.draft;
        setGuestDraftHydrated(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    currentUser,
    firebaseDraftAuth,
    futureDraftIdentity,
    futureDraftRepository,
    guestDraftHydrated,
  ]);

  useEffect(() => {
    if (!guestDraftHydrated) return;
    setGarmentTypeSelection((current) =>
      updateDormantGarmentTypeSelection({
        currentSelection: current,
        normalizedCustomDetailCatalog: normalizedGarmentTypeCatalog,
      }),
    );
  }, [guestDraftHydrated, customDetailCatalog]);

  const isAdditionalGarmentCommitPending =
    additionalGarmentFabricTransaction !== null &&
    (additionalGarmentFabricTransaction.phase === "assigning" ||
      additionalGarmentFabricTransaction.phase === "awaiting_commit" ||
      additionalGarmentFabricTransaction.origin === "new_addition");

  useEffect(() => {
    if (
      !guestDraftHydrated ||
      isAdditionalGarmentCommitPending ||
      !futureScopedCustomDetailsReconciliation ||
      !futureScopedPersonalizedInputsReconciliation ||
      (!futureScopedCustomDetailsReconciliation.stateChanged &&
        !futureScopedPersonalizedInputsReconciliation.stateChanged &&
        !futureAdditionalConstructionReconciliation.stateChanged)
    ) {
      return;
    }
    setDesignSelections((current) => ({
      ...current,
      additionalGarmentConstructions:
        futureAdditionalConstructionReconciliation.state,
      garmentScopedCustomDetails: futureScopedCustomDetailsReconciliation.state,
      garmentScopedCustomDetailInputs:
        futureScopedPersonalizedInputsReconciliation.state,
    }));
  }, [
    guestDraftHydrated,
    isAdditionalGarmentCommitPending,
    futureScopedCustomDetailsReconciliation,
    futureScopedPersonalizedInputsReconciliation,
    futureAdditionalConstructionReconciliation,
  ]);

  useEffect(() => {
    if (!guestDraftHydrated) return;
    const nextAdditional = getUploadedDesignAdditionalGarmentTypes({
      step1GarmentTypes: garmentTypeSelection.garmentTypes,
      additionalGarmentTypes: uploadedDesignAdditionalGarmentTypes,
    });
    const composition = mergeUploadedDesignCompositionWithStep1({
      step1GarmentTypes: garmentTypeSelection.garmentTypes,
      additionalGarmentTypes: nextAdditional,
      preservedHiddenComposition:
        activeUploadedDesignSource?.fabricCapacityComposition ||
        uploadedDesignComposition,
    });
    const compositionKey = getUploadedDesignCompositionSignature(composition);
    const currentKey = getUploadedDesignCompositionSignature(
      uploadedDesignComposition,
    );
    if (compositionKey !== currentKey) {
      setUploadedDesignComposition(composition);
    }
    if (
      nextAdditional.length !== uploadedDesignAdditionalGarmentTypes.length ||
      nextAdditional.some(
        (garmentType, index) =>
          uploadedDesignAdditionalGarmentTypes[index] !== garmentType,
      )
    ) {
      setUploadedDesignAdditionalGarmentTypes(nextAdditional);
    }
  }, [
    guestDraftHydrated,
    garmentTypeSelection.garmentTypes,
    uploadedDesignAdditionalGarmentTypes,
    uploadedDesignComposition,
  ]);

  const fabricTransactionPhysicalOccurrenceSignature = JSON.stringify(
    fabricTransactionPhysicalOccurrences.map((occurrence) => [
      occurrence.garmentKey,
      occurrence.garmentType,
      occurrence.fabricUnits,
      occurrence.occurrenceGeneration ?? null,
      occurrence.additionalPersistenceAuthority ?? null,
    ]),
  );
  const fabricTransactionPhysicalOccurrencesRef = useRef(
    fabricTransactionPhysicalOccurrences,
  );
  fabricTransactionPhysicalOccurrencesRef.current =
    fabricTransactionPhysicalOccurrences;
  const fabricAllocationStateRef = useRef(fabricAllocationState);
  fabricAllocationStateRef.current = fabricAllocationState;
  const effectiveJourneyGarmentTypeSelectionRef = useRef(
    effectiveJourneyGarmentTypeSelection,
  );
  effectiveJourneyGarmentTypeSelectionRef.current =
    effectiveJourneyGarmentTypeSelection;
  const garmentTypeSelectionReconcileSignature = JSON.stringify({
    types: garmentTypeSelection.garmentTypes,
    presets: garmentTypeSelection.selectedPresetIds ?? null,
    baseOwners: garmentTypeSelection.basePresetByGarment ?? null,
    demographic: garmentTypeSelection.demographic,
    identity: garmentTypeSelection.physicalOccurrenceIdentityState,
  });

  useEffect(() => {
    if (!guestDraftHydrated) return;
    if (!garmentTypeStageCompletion.isComplete) {
      setFutureStageId("garment_type");
    }
    const current = fabricAllocationStateRef.current;
    // Pending Fabric is owned by an in-flight Optional Extra Garment (or other)
    // catalogue choice. Auto-reconcile rewrites that pending assignment and
    // re-enters journey composition through fabricAssignmentSignature.
    if (current.pendingFabricGarment) {
      return;
    }
    const next = reconcileFutureFabricAllocationStateIfChanged({
      state: current,
      garmentTypeSelection: effectiveJourneyGarmentTypeSelectionRef.current,
      requiredPhysicalOccurrences:
        fabricTransactionPhysicalOccurrencesRef.current,
    });
    if (next !== current) {
      futureDraftAutosaveDelayMsRef.current = 0;
      setFabricAllocationState(next);
    }
  }, [
    guestDraftHydrated,
    garmentTypeStageCompletion.isComplete,
    activeUploadedDesignSource?.sourceKey,
    fabricTransactionPhysicalOccurrenceSignature,
    garmentTypeSelectionReconcileSignature,
    fabricAllocationState.pendingFabricGarment?.garmentKey,
  ]);

  useEffect(() => {
    const transaction = additionalGarmentFabricTransaction;
    if (!transaction) return;

    if (
      !isAdditionalGarmentFabricTransactionTargetValid({
        transaction,
        fabricAllocationState,
      })
    ) {
      const ownsPending = canCancelPendingForAdditionalGarmentTransaction({
        transaction,
        fabricAllocationState,
        expectedTransactionId: transaction.transactionId,
      });
      if (transaction.origin === "new_addition") {
        const cancellation = preparePendingAdditionalGarmentCancellationCommit({
          garmentKey: transaction.garmentKey,
          fabricAllocationState,
          designSelections,
        });
        revalidatePreservedFabricIntegrityAfterMutation({
          previousState: fabricAllocationState,
          nextState: cancellation.fabricAllocationState,
          explicitlyRepairedGarmentKeys: [transaction.garmentKey],
        });
        setFabricAllocationState(cancellation.fabricAllocationState);
        setDesignSelections(cancellation.designSelections);
      } else if (ownsPending) {
        setFabricAllocationState((current) =>
          FabricAllocationStateEngine.cancelPendingGarment(current),
        );
      }
      additionalGarmentFabricTransactionRef.current = null;
      setAdditionalGarmentFabricTransaction(null);
      setAdditionalGarmentFabricError(null);
      additionalGarmentFabricSnapshotRef.current = null;
      additionalGarmentFabricPersistentErrorGarmentKeyRef.current =
        transaction.garmentKey;
      setAdditionalGarmentFabricPersistentError(
        STALE_ADDITIONAL_GARMENT_FABRIC_MESSAGE,
      );
      setNotification({
        message: STALE_ADDITIONAL_GARMENT_FABRIC_MESSAGE,
        type: "info",
      });
      return;
    }

    if (
      transaction.phase !== "assigning" &&
      transaction.phase !== "awaiting_commit"
    ) {
      if (
        transaction.phase === "catalogue" &&
        transaction.capacityReuse
      ) {
        const reuse = transaction.capacityReuse;
        const allocation = fabricAllocationState.fabricAllocations.find(
          (candidate) => candidate.allocationId === reuse.allocationId,
        );
        const liveAssignedGarmentKeys = allocation
          ? allocation.garmentAssignments
              .map((assignment) => assignment.garmentKey)
              .sort()
          : [];
        const expectedAssignedGarmentKeys = [...reuse.assignedGarmentKeys].sort();
        if (
          !allocation ||
          allocation.fabricCode !== reuse.fabricCode ||
          JSON.stringify(liveAssignedGarmentKeys) !==
            JSON.stringify(expectedAssignedGarmentKeys)
        ) {
          cancelAdditionalGarmentFabricTransaction({
            transactionId: transaction.transactionId,
            garmentKey: transaction.garmentKey,
            occurrenceGeneration: transaction.occurrenceGeneration,
          });
          setNotification({
            message:
              "This Fabric capacity offer is no longer current. Your existing order was not changed.",
            type: "info",
          });
          return;
        }
        const assignment = assignFutureGarmentToExistingFabricAllocation({
          state: fabricAllocationState,
          garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
          garmentKey: transaction.garmentKey,
          allocationId: reuse.allocationId,
          requiredPhysicalOccurrences: fabricTransactionPhysicalOccurrences,
        });
        if (assignment.status !== "assigned") {
          cancelAdditionalGarmentFabricTransaction({
            transactionId: transaction.transactionId,
            garmentKey: transaction.garmentKey,
            occurrenceGeneration: transaction.occurrenceGeneration,
          });
          setNotification({
            message:
              "That Fabric no longer has enough capacity for this garment. Your existing order was not changed.",
            type: "info",
          });
          return;
        }
        const confirmed = confirmAdditionalGarmentFabricAssignment({
          previousState: fabricAllocationState,
          nextState: assignment.state,
          garmentKey: transaction.garmentKey,
          fabricCode: reuse.fabricCode,
        });
        if (confirmed.status !== "assigned") {
          cancelAdditionalGarmentFabricTransaction({
            transactionId: transaction.transactionId,
            garmentKey: transaction.garmentKey,
            occurrenceGeneration: transaction.occurrenceGeneration,
          });
          setNotification({
            message:
              "This Fabric could not be reused for that garment. Your existing order was not changed.",
            type: "info",
          });
          return;
        }
        revalidatePreservedFabricIntegrityAfterMutation({
          previousState: fabricAllocationState,
          nextState: confirmed.state,
          explicitlyRepairedGarmentKeys: [transaction.garmentKey],
        });
        const assigningTransaction: AdditionalGarmentFabricTransaction = {
          ...transaction,
          phase: "assigning",
          openedModal: false,
          requestedFabricCode: confirmed.fabricCode,
        };
        additionalGarmentFabricTransactionRef.current = assigningTransaction;
        setFabricAllocationState(confirmed.state);
        setAdditionalGarmentFabricError(null);
        setAdditionalGarmentFabricTransaction(assigningTransaction);
      }
      return;
    }

    if (
      transaction.origin === "new_addition" &&
      transaction.constructionAppliedForTransactionId !==
        transaction.transactionId &&
      !designSelections.additionalGarmentConstructions?.byGarmentKey[
        transaction.garmentKey
      ]
    ) {
      const applied = applyAdditionalGarmentConstructionAndCopy({
        current: designSelections,
        transaction,
        catalogInspection: futureCatalogInspection,
      });
      if (!applied.applied) {
        setAdditionalGarmentFabricError(
          applied.reason ||
            "Could not finish garment setup. Choose another fabric or cancel.",
        );
        if (additionalGarmentFabricSnapshotRef.current) {
          setFabricAllocationState(additionalGarmentFabricSnapshotRef.current);
        }
        if (transaction.openedModal) {
          setAdditionalGarmentFabricTransaction((current) =>
            current
              ? {
                  ...current,
                  phase: "catalogue",
                  requestedFabricCode: undefined,
                }
              : current,
          );
        } else {
          setAdditionalGarmentFabricTransaction(null);
          additionalGarmentFabricSnapshotRef.current = null;
        }
        return;
      }
      setDesignSelections(applied.next);
      setAdditionalGarmentFabricTransaction((current) =>
        current && current.transactionId === transaction.transactionId
          ? {
              ...current,
              phase: "awaiting_commit",
              constructionAppliedForTransactionId: transaction.transactionId,
            }
          : current,
      );
      return;
    }

    const commitResult = confirmAdditionalGarmentTransactionCommitted({
      transaction: {
        ...transaction,
        constructionAppliedForTransactionId:
          transaction.constructionAppliedForTransactionId ??
          (transaction.origin === "change_existing"
            ? transaction.transactionId
            : transaction.constructionAppliedForTransactionId),
      },
      fabricAllocationState,
      designSelections,
      reconciliationParentGarmentKeys:
        futureScopedCustomDetailsReconciliation?.subjects.map(
          (subject) => subject.parentGarmentKey,
        ) || [],
    });

    if (commitResult.status === "pending") {
      return;
    }
    if (commitResult.status !== "committed") {
      setAdditionalGarmentFabricError(commitResult.reason);
      setAdditionalGarmentFabricTransaction((current) =>
        current?.openedModal
          ? {
              ...current,
              phase:
                current.origin === "change_existing" ? "catalogue" : "catalogue",
              requestedFabricCode: undefined,
            }
          : null,
      );
      if (
        transaction.origin === "new_addition" &&
        additionalGarmentFabricSnapshotRef.current
      ) {
        setFabricAllocationState(additionalGarmentFabricSnapshotRef.current);
        setDesignSelections((current) => ({
          ...current,
          additionalGarmentConstructions: removeAdditionalGarmentConstruction(
            current.additionalGarmentConstructions ||
              createEmptyAdditionalGarmentConstructionState(),
            transaction.garmentKey,
          ),
          garmentScopedCustomDetails: removeGarmentScopedCustomDetails(
            current.garmentScopedCustomDetails || {
              schemaVersion: 1,
              selectionsByGarmentKey: {},
              snapshotsByGarmentKey: {},
            },
            transaction.garmentKey,
          ),
        }));
      }
      return;
    }

    const fabricName =
      fabrics.find((fabric) => fabric.code === commitResult.fabricCode)?.name ||
      commitResult.fabricCode;
    const garmentLabel = getCustomDetailsGarmentLabel(transaction.garmentType);
    setAdditionalGarmentFabricError(null);
    additionalGarmentFabricPersistentErrorGarmentKeyRef.current = null;
    setAdditionalGarmentFabricPersistentError(null);
    additionalGarmentFabricSnapshotRef.current = null;
    additionalGarmentFabricAnnouncementGarmentKeyRef.current =
      transaction.garmentKey;
    setAdditionalGarmentFabricAnnouncement(
      transaction.origin === "change_existing"
        ? `${garmentLabel} now uses ${fabricName}.`
        : `${garmentLabel} added with ${fabricName}.`,
    );
    // Keep the Step 5 configuration session alive after fabric so Design Style
    // and Custom Detail Copy can run without bouncing to the Step 3 page.
    // Change Fabric (change_existing) and reuse paths stay terminal "committed".
    // Add Fabric (repair_missing) continues the same Design Style → Copy chain.
    const shouldContinueStep5Configuration =
      (transaction.origin === "new_addition" ||
        transaction.origin === "repair_missing") &&
      !transaction.designStyleReuse &&
      !transaction.capacityReuse;
    const committedTransaction: AdditionalGarmentFabricTransaction =
      shouldContinueStep5Configuration
        ? advanceAdditionalGarmentSessionToDesignStyle(
            transaction,
            commitResult.fabricCode,
          )
        : {
            ...transaction,
            phase: "committed",
            openedModal: false,
            requestedFabricCode: commitResult.fabricCode,
          };
    additionalGarmentFabricTransactionRef.current = committedTransaction;
    setAdditionalGarmentFabricTransaction(committedTransaction);
    if (transaction.designStyleReuse) {
      setDesignStyleReuseAddedOccurrence({
        garmentKey: commitResult.garmentKey,
        styleId: transaction.designStyleReuse.styleId,
      });
      additionalGarmentFabricTransactionRef.current = null;
      setAdditionalGarmentFabricTransaction(null);
      setFutureStageId("design_style");
      return;
    }
    if (transaction.capacityReuse) {
      // Reusing a known spare slot is fully authoritative once the occurrence
      // and its exact allocation assignment have both committed. Design Style
      // belongs to Step 3, so it must not keep this Fabric transaction alive
      // and block the autosave that protects the physical result on refresh.
      additionalGarmentFabricTransactionRef.current = null;
      setAdditionalGarmentFabricTransaction(null);
      setFutureStageId(transaction.capacityReuse.returnStage);
      return;
    }
    setFutureCustomDetailsFocusGarmentKey(commitResult.garmentKey);
    setFutureStageId("personalized_additions");
  }, [
    additionalGarmentFabricTransaction,
    fabricAllocationState,
    designSelections,
    futureCatalogInspection,
    futureScopedCustomDetailsReconciliation,
    fabrics,
    effectiveJourneyGarmentTypeSelection,
    fabricTransactionPhysicalOccurrences,
  ]);

  useEffect(() => {
    const transaction = additionalGarmentFabricTransaction;
    if (!transaction || transaction.phase !== "committed") return;
    if (
      !futureFabricStageCompletion.isComplete ||
      !isFutureDesignSourceReadyForCustomDetails
    ) {
      return;
    }
    additionalGarmentFabricTransactionRef.current = null;
    setAdditionalGarmentFabricTransaction(null);
    const scrollY = additionalGarmentFabricScrollYRef.current;
    additionalGarmentFabricScrollYRef.current = null;
    const trigger = additionalGarmentFabricTriggerRef.current;
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        if (typeof scrollY === "number") {
          window.scrollTo({ top: scrollY, behavior: "auto" });
        }
        if (
          trigger?.isConnected &&
          !(trigger instanceof HTMLButtonElement && trigger.disabled)
        ) {
          trigger.focus({ preventScroll: true });
        }
      });
    }
  }, [
    additionalGarmentFabricTransaction,
    futureFabricStageCompletion.isComplete,
    isFutureDesignSourceReadyForCustomDetails,
  ]);

  useEffect(() => {
    const stageIndex = DESIGN_STUDIO_STEPS.findIndex(
      (step) => step.id === futureStageId,
    );
    if (stageIndex < 0) return;
    setHighestUnlockedStageIndex((current) => Math.max(current, stageIndex));
  }, [futureStageId]);

  // M2: the single clear point. Every stage change re-checks the return lease;
  // leaving its focus stage by anything but its own Back / Continue (which
  // consume the lease first) drops it. Allowed: approach / correction detour
  // on stages before the focus stage, and Step 5 sub-flows (Fabric picker,
  // Design Style, Copy), which run as modals on Step 5 without a stage change.
  useEffect(() => {
    summaryEditReturnTrip.onStageChange(futureStageId);
  }, [futureStageId, summaryEditReturnTrip]);

  useEffect(() => {
    const correctedStageId = resolveFutureStageCorrection({
      currentStageId: futureStageId,
      garmentTypeComplete: garmentTypeStageCompletion.isComplete,
      fabricComplete: futureFabricStageCompletion.isComplete,
      designSourceReady: isFutureDesignSourceReadyForCustomDetails,
      customDetailsReady: isFutureStep4CustomDetailsReady,
      personalizedAdditionsReady: isFuturePersonalizedAdditionsNavigationReady,
      tryOnFinishedForSummary: isOrderAiTryOnFinishedForSummary(futureAiTryOnWorkflow),
      tryOnUnlockedByMeasurements: tryOnUnlockedByMeasurements,
      inlineAdditionalGarmentFabricTransaction:
        additionalGarmentFabricTransaction,
      additionalGarmentFabricRepairTargeted:
        targetedAdditionalGarmentNeedsFabric,
    });
    if (!correctedStageId || correctedStageId === futureStageId) return;
    if (shouldRetainCurrentStageAfterGarmentRemoval(futureStageId)) return;
    // M2: a correction bounce off a return lease's focus stage (e.g. a Step 5
    // Add Garment session that left the new garment without Fabric / Design
    // Style) is an allowed in-trip detour, not the customer leaving.
    summaryEditReturnTrip.markCorrection();
    if (correctedStageId === "fabric") {
      // Bounce with unassigned-card focus instead of a silent stage-top dump.
      navigateToFutureStage("fabric", getValidationNavigationTarget());
      return;
    }
    if (correctedStageId === "design_style") {
      // Bounce to the incomplete occurrence, not Design Style stage top / capacity.
      navigateToFutureStage("design_style", getValidationNavigationTarget());
      return;
    }
    setFutureStageId(correctedStageId);
  }, [
    futureStageId,
    futureFabricStageCompletion.isComplete,
    navigateToFutureStage,
    garmentTypeStageCompletion.isComplete,
    isFutureDesignSourceReadyForCustomDetails,
    isFutureStep4CustomDetailsReady,
    isFuturePersonalizedAdditionsNavigationReady,
    futureAiTryOnWorkflow,
    tryOnUnlockedByMeasurements,
    additionalGarmentFabricTransaction,
    targetedAdditionalGarmentNeedsFabric,
    futurePhysicalGarmentRemovalAuthoritySignature,
    futureDraftIdentityKey,
  ]);

  const aiTryOnInputFingerprintPending = isAiTryOnInputFingerprintPending({
    authResolved: firebaseDraftAuth.resolved,
    uploadOperationInFlight: isUploadingDesign || isReplacingDesign || isRemovingDesign,
    designStyleHydrated: Boolean(currentFutureDesignStyleDraftHydration),
    hasUploadedAssignment: futureDesignStyleStepProjection.occurrences.some(
      (occurrence) => occurrence.assignment?.sourceKind === "uploaded",
    ),
    uploadedSourceAccess: [
      ...(activeUploadedDesignSource ? [activeUploadedDesignSource] : []),
      ...Object.values(futureUploadedDesignSourcesByUploadedSourceRef),
    ].map((source) => ({
      proved: futureUploadedDesignAccessProvedBySourceKey[source.sourceKey] === true,
      failed: futureUploadedDesignRestoreFailedBySourceKey[source.sourceKey] === true,
    })),
  });
  useEffect(() => {
    if (!guestDraftHydrated) return;
    setFutureAiTryOnWorkflow((current) =>
      reconcileAiTryOnWorkflow({
        state: current,
        currentInputFingerprint: futureAiTryOnInputFingerprint,
        inputFingerprintPending: aiTryOnInputFingerprintPending,
        policy: { gatewayAvailable: aiTryOnGatewayAvailable, skipAllowed: true },
      }),
    );
  }, [guestDraftHydrated, futureAiTryOnInputFingerprint, aiTryOnGatewayAvailable, aiTryOnInputFingerprintPending]);

  const coordinatePersistedUploadedSourceCleanup = (
    acknowledgement: NonNullable<
      ReturnType<typeof createDesignStylePersistenceAcknowledgement>
    >,
  ) => {
    uploadedSourceCleanupCandidatesRef.current.forEach((pending, sourceRef) => {
      if (uploadedSourceCleanupInFlightRef.current.has(sourceRef)) return;
      uploadedSourceCleanupInFlightRef.current.add(sourceRef);
      void (async () => {
        try {
          const historySafetyStatus = await getFutureOrderV2HistorySafetyStatus(
            sourceRef,
          );
          const firebaseUser = firebaseDraftAuth.user || auth.currentUser;
          const exactCanonicalSource =
            pending.confirmation?.sourceKey === `uploaded:${sourceRef}` &&
            pending.confirmation.uploadedSourceRef === sourceRef &&
            pending.confirmation.ownerUid === pending.reference.ownerUid &&
            pending.reference.designReferenceId === sourceRef;
          const exactAuthenticatedOwner =
            exactCanonicalSource &&
            firebaseDraftAuth.resolved &&
            Boolean(firebaseUser) &&
            !firebaseUser?.isAnonymous &&
            futureDraftIdentity.status === "authenticated" &&
            futureDraftIdentity.ownerUid === firebaseUser?.uid &&
            pending.reference.ownerUid === firebaseUser?.uid;
          if (savedStudioOrders?.isUploadedSourceRetained(sourceRef)) {
            return;
          }
          const result = await coordinateUploadedSourceCleanup({
            candidate: pending.candidate,
            acknowledgement,
            currentSaveGeneration: futureDraftAutosaveGenerationRef.current,
            currentIdentityGeneration: futureDraftIdentityGenerationRef.current,
            activeOccurrences: authoritativePhysicalOccurrencesForDomain,
            lifecycleProof: {
              referenceAuthorityStatus: "complete",
              currentDraftReferenceStatus: "not-referenced",
              ownershipStatus: exactAuthenticatedOwner
                ? "settled"
                : "unknown",
              ownershipTransferStatus: exactAuthenticatedOwner
                ? "settled"
                : "unknown",
              confirmationStatus: exactCanonicalSource
                ? "settled"
                : "unknown",
              historySafetyStatus,
            },
            deleteCanonicalSource: async () => {
              const deletion = await deleteUploadedDesignCanonicalSource({
                reference: pending.reference,
                deleteDraft:
                  CustomerDesignUploadService.deleteCustomerDesignDraft,
              });
              if (deletion.status === "failed") throw deletion.error;
            },
          });
          if (result.status === "deleted") {
            uploadedSourceCleanupCandidatesRef.current.delete(sourceRef);
          }
        } finally {
          uploadedSourceCleanupInFlightRef.current.delete(sourceRef);
        }
      })();
    });
  };

  useEffect(() => {
    if (
      !guestDraftHydrated ||
      isAdditionalGarmentCommitPending ||
      blockedPersistedFabricHydrationRef.current !== null ||
      hasUnresolvedPrivateOrderAuthorization
    ) {
      return;
    }
    const canRetryAuthenticatedAutosaveThrow =
      futureDraftIdentity.status === "authenticated" &&
      futureDraftPersistenceStatus === "blocked" &&
      typeof futureDraftPersistenceReason === "string" &&
      futureDraftPersistenceReason.startsWith("autosave_threw:");
    if (
      (futureDraftPersistenceStatus !== "ready" &&
        !canRetryAuthenticatedAutosaveThrow) ||
      (futureDraftIdentity.status !== "guest" &&
        futureDraftIdentity.status !== "authenticated")
    ) {
      return;
    }

    // Bind the queued autosave to the access capability that scheduled it.
    // It must never wake up under a newer generation and adopt that user's
    // authority or a different private batch.
    const scheduledPrivateAuthorization = capturePrivateAuthorization();
    const persistTimer = activeFutureDraftAutosaveScheduler.schedule(() => {
      if (!isCurrentPrivateAuthorization(scheduledPrivateAuthorization)) {
        // A queued timer never inherits authority from the render that created
        // it. The current listener epoch must still authorize this exact
        // private context immediately before persistence begins.
        return;
      }
      if (isStudioFutureDesignDraftRetired()) return;
      const autosaveAllocationResolution =
        resolveDraftAutosaveFabricAllocations({
          preservedInvalidHydratedFabricAllocations:
            preservedInvalidHydratedDraftFabricAllocationsRef.current,
          hasUnresolvedHydratedFabricIntegrity:
            preservedInvalidHydratedDraftFabricAllocationsRef.current !== null,
          generatedFabricAllocations: fabricAllocationState.fabricAllocations,
        });
      if (autosaveAllocationResolution.blockedByInvalidGeneratedAllocations) {
        setFutureDraftPersistenceStatus("invalid");
        setFutureDraftPersistenceReason("generated_fabric_allocations_invalid");
        return;
      }
      if (!autosaveAllocationResolution.preserveInvalidHydratedModernData) {
        preservedInvalidHydratedDraftFabricAllocationsRef.current = null;
      }

      const activeCatalogStyleId =
        activeFutureDesignSource?.kind === "catalog"
          ? activeFutureDesignSource.styleId
          : null;
      const activeDesignSource = activeFutureDesignSource;
      const selectedDesignPricing =
        futureSummary.pricingSummary.selectedDesignPrice;
      const baseDraft = {
        aiTryOnWorkflow: futureAiTryOnWorkflow,
        futureMeasurementState: preservedInvalidHydratedMeasurementsRef.current
          ? (preservedInvalidHydratedMeasurementsRef.current
              .preservedRaw as GuestDesignDraft["futureMeasurementState"])
          : // Draft stores canonical (trimmed) names; the live field keeps the raw value.
            canonicalizeWearerOrderNames(wearerOrderForPlanRef.current),
        resumeLocus: createDesignStudioResumeLocus({
          activeWearerId: activeWearerIdRef.current || activeWearer?.wearerId || null,
          measurementGarmentKey:
            futureMeasurementState.activeGarmentKey ||
            hydratedMeasurementGarmentKey,
          scrollY:
            typeof window === "undefined" ? null : Math.round(window.scrollY),
        }),
        selectedFabricCode: selectedFabric?.code || null,
        selectedStyleId: activeCatalogStyleId,
        designSource: activeDesignSource,
        confirmedStyleId:
          activeDesignSource?.kind === "catalog" ? activeCatalogStyleId : null,
        confirmedDesignSourceKey:
          activeDesignSource?.kind === "uploaded"
            ? futureConfirmedDesignSourceKey
            : activeDesignSource?.sourceKey || null,
        priceActivatedFabricCode:
          activeDesignSource?.kind === "uploaded"
            ? futurePriceActivatedFabricCode
            : futurePrimaryFabricCode,
        selectedGarment: null,
        designSelections,
        measurements: {} as Measurements,
        sizingMode: "manual" as const,
        deliveryMethod: null,
        deliveryAddress: {
          addressLine1: "",
          addressLine2: "",
          city: "",
          postalCode: "",
          countryCode: "",
        },
        pickupTime: "",
        customerName: futureShippingState.customerInformation?.fullName || "",
        customerEmail: futureShippingState.customerInformation?.email || "",
        customerPhone: futureShippingState.customerInformation?.phone || "",
        batchType,
        ...(ctx.orderType === "Group Organizer"
          ? { privateBatchRole: "organizer" as const }
          : ctx.orderType === "Group Member"
            ? { privateBatchRole: "member" as const }
            : {}),
        batchId: ctx.batchId,
        batchName: ctx.batchName,
        customGroupCode,
        garmentPieceCount: futureGarmentPieceCount,
        specialInstructions:
          futureShippingState.customerInformation?.comment || "",
        leftoverFabricChoice: "Return leftover fabric pieces with garment",
        hasLining: false,
        pricingBreakdown: {
          pricingModel: "all_inclusive_garment_construction",
          garmentConstructionSubtotal:
            futureSummary.pricingSummary.garmentConstructionSubtotal ??
            undefined,
          clothingPrice:
            futureSummary.pricingSummary.garmentConstructionSubtotal ??
            undefined,
          includesFabricAndSewing: true,
          includedComponents: {
            fabric: "included_in_garment_construction",
            sewing: "included_in_garment_construction",
            tax: "included_in_garment_construction",
            lagosToEindhovenShipping:
              "included_in_garment_construction",
          },
          customDetailsPrice:
            futureSummary.pricingSummary.customDetailsExactSubtotal,
          selectedDesignPrice: selectedDesignPricing?.selectedDesignPrice,
          eindhovenToDestinationShipping:
            selectedDesignPricing?.eindhovenToDestinationShipping ?? null,
          total:
            selectedDesignPricing?.finalOrderSubtotal ??
            selectedDesignPricing?.selectedDesignPrice ??
            undefined,
        },
        shippingSnapshot: {},
        fabricAllocations: autosaveAllocationResolution.fabricAllocations,
        ...(linkedSavedOrderIdRef.current
          ? { linkedSavedOrderId: linkedSavedOrderIdRef.current }
          : {}),
        updatedAt: new Date().toISOString(),
      } as GuestDesignDraft;
      const futureDraft = persistFutureShippingState({
        draft: baseDraft,
        state: futureShippingState,
      });
      const guestDraft = persistDormantGarmentTypeStage({
        garmentTypeSelection,
        currentStageId: futureStageId,
        draft: futureDraft,
      });
      const designStyleHydration = futureDesignStyleDraftHydrationRef.current;
      if (
        !designStyleHydration ||
        designStyleHydration.identityGeneration !==
          futureDraftIdentityGenerationRef.current
      ) {
        return;
      }
      const uploadedDesignSources = Object.values(
        futureUploadedDesignSourcesByUploadedSourceRefRef.current,
      );
      const uploadedDesignStyleAuthority =
        buildUploadedDesignStyleAuthorityFromSources({
          sources: uploadedDesignSources,
          accessProvedSourceKeys: futureUploadedDesignAccessProvedBySourceKey,
          failedSourceKeys: futureUploadedDesignRestoreFailedBySourceKey,
          confirmedDesignSourceKey: futureConfirmedDesignSourceKey,
          expectedOwnerUid: firebaseDraftAuth.user?.uid || null,
          ownershipTransferPending: Boolean(
            lastPersistedFutureDraftRef.current
              ?.uploadedDesignOwnershipTransition,
          ),
          sourceOperationStable: true,
          activeOccurrences: authoritativePhysicalOccurrencesForDomain,
        });
      const designStyleAuthority = buildDesignStyleDraftValidationAuthority({
        catalogueState: stylesLoadState,
        styles,
        garmentTypeSelection,
        activeOccurrences: authoritativePhysicalOccurrencesForDomain,
        uploadedSourcesByKey: {
          ...buildUploadedDesignStyleAuthority({
            source: activeDesignSource,
            confirmedDesignSourceKey: futureConfirmedDesignSourceKey,
            expectedOwnerUid: firebaseDraftAuth.user?.uid || null,
            ownershipTransferPending: Boolean(
              lastPersistedFutureDraftRef.current
                ?.uploadedDesignOwnershipTransition,
            ),
            sourceOperationStable:
              !isUploadingDesign && !isReplacingDesign && !isRemovingDesign,
            activeOccurrences: authoritativePhysicalOccurrencesForDomain,
          }),
          ...uploadedDesignStyleAuthority,
        },
      });
      const preparedDesignStyleDraft = prepareDesignStyleDraftAutosave({
        draft: guestDraft,
        hydrated: designStyleHydration.result,
        activeOccurrences: authoritativePhysicalOccurrencesForDomain,
        authority: designStyleAuthority,
        hydrationGeneration: designStyleHydration.identityGeneration,
        currentHydrationGeneration: futureDraftIdentityGenerationRef.current,
        uploadedDesignSources,
      });
      if (preparedDesignStyleDraft.status === "blocked") return;
      publishFutureDesignStyleHydration({
        identityKey: futureDraftIdentityKey,
        identityGeneration: designStyleHydration.identityGeneration,
        result: preparedDesignStyleDraft.hydration,
      });
      const canonicalGuestDraft = preparedDesignStyleDraft.draft;
      latestSaveableDraftRef.current = canonicalGuestDraft;
      if (queuedSaveOrderRef.current && isSaveOrderDraftReady(canonicalGuestDraft)) {
        const queued = queuedSaveOrderRef.current;
        queuedSaveOrderRef.current = null;
        if (queued.timer) clearTimeout(queued.timer);
        const runQueuedSave = () => runSaveCurrentOrder(canonicalGuestDraft, queued.focus);
        if (typeof queueMicrotask === "function") queueMicrotask(runQueuedSave);
        else void Promise.resolve().then(runQueuedSave);
      }
      if (
        !shouldReplacePersistedMeasurement({
          persisted: lastPersistedFutureDraftRef.current?.futureMeasurementState,
          incoming: canonicalGuestDraft.futureMeasurementState,
        })
      ) {
        return;
      }
      if (
        (lastScheduledFutureDraftRef.current &&
          areFutureDraftsEquivalent(
            lastScheduledFutureDraftRef.current,
            canonicalGuestDraft,
          )) ||
        (lastPersistedFutureDraftRef.current &&
          areFutureDraftsEquivalent(
            lastPersistedFutureDraftRef.current,
            canonicalGuestDraft,
          ))
      ) {
        return;
      }
      if (
        futureDraftIdentity.status === "authenticated" &&
        awaitingFreshAuthenticatedDraftMutationRef.current
      ) {
        // Hydration creates an untouched Step 1 shell after a reset. It must
        // not recreate a cloud draft until the customer actually starts a new
        // Studio draft; the first meaningful mutation then uses the cleared
        // record's revision-checked active transition.
        if (isPristineFutureDesignDraft(canonicalGuestDraft)) {
          return;
        }
        awaitingFreshAuthenticatedDraftMutationRef.current = false;
      }
      if (
        futureDraftIdentity.status === "authenticated" &&
        authenticatedCloudDraftAuthorityEstablishedRef.current
      ) {
        authenticatedCloudDraftUserMutationRef.current = true;
      }
      const saveGeneration = ++futureDraftAutosaveGenerationRef.current;
      lastDesignStylePersistenceAcknowledgementRef.current = null;
      lastScheduledFutureDraftRef.current = canonicalGuestDraft;
      if (futureDraftIdentity.status === "authenticated") {
        // Mirror cloud-bound drafts locally so a refresh before the cloud write
        // lands can still prefer the newer Clear-all / edit snapshot.
        if (isCurrentPrivateAuthorization(scheduledPrivateAuthorization)) {
          GuestOrderSessionService.saveFutureDesignDraft(canonicalGuestDraft);
        }
      }
      if (futureDraftIdentity.status === "guest") {
        if (!isCurrentPrivateAuthorization(scheduledPrivateAuthorization)) {
          return;
        }
        const saved =
          GuestOrderSessionService.saveFutureDesignDraft(canonicalGuestDraft);
        if (
          saved?.status === "saved" &&
          isCurrentPrivateAuthorization(scheduledPrivateAuthorization) &&
          shouldAcceptDesignStyleDraftSaveCompletion({
            saveGeneration,
            currentSaveGeneration: futureDraftAutosaveGenerationRef.current,
            identityGeneration: designStyleHydration.identityGeneration,
            currentIdentityGeneration:
              futureDraftIdentityGenerationRef.current,
          })
        ) {
          lastPersistedFutureDraftRef.current = saved.draft;
          const acknowledgement = createDesignStylePersistenceAcknowledgement({
              persistenceKind: "guest",
              draftIdentity: futureDraftIdentityKey,
              saveGeneration,
              currentSaveGeneration: futureDraftAutosaveGenerationRef.current,
              identityGeneration: designStyleHydration.identityGeneration,
              currentIdentityGeneration:
                futureDraftIdentityGenerationRef.current,
              persistedDraft: saved.draft,
            });
          lastDesignStylePersistenceAcknowledgementRef.current = acknowledgement;
          if (acknowledgement) {
            coordinatePersistedUploadedSourceCleanup(acknowledgement);
          }
        } else if (
          saveGeneration === futureDraftAutosaveGenerationRef.current &&
          designStyleHydration.identityGeneration ===
            futureDraftIdentityGenerationRef.current
        ) {
          lastScheduledFutureDraftRef.current =
            lastPersistedFutureDraftRef.current;
        }
      } else if (futureDraftIdentity.status === "authenticated") {
        const identityGeneration = futureDraftIdentityGenerationRef.current;
        const repository =
          futureDraftRepository ??
          createFirebaseAuthenticatedFutureDraftRepository({
            customer: currentUser,
            authResolved: firebaseDraftAuth.resolved,
            firebaseUser: firebaseDraftAuth.user,
          });
        cloudFutureDraftSaveQueueRef.current =
          cloudFutureDraftSaveQueueRef.current
            .then(async () => {
              if (
                identityGeneration !==
                  futureDraftIdentityGenerationRef.current ||
                futureDraftPersistenceStatus !== "ready" ||
                !isCurrentPrivateAuthorization(scheduledPrivateAuthorization)
              ) {
                return;
              }
              const result = await repository.save(
                canonicalGuestDraft,
                cloudFutureDraftRevisionRef.current,
              );
              if (
                identityGeneration !== futureDraftIdentityGenerationRef.current ||
                !isCurrentPrivateAuthorization(scheduledPrivateAuthorization)
              ) {
                return;
              }
              if (result.status === "saved") {
                cloudFutureDraftRevisionRef.current = result.record.revision;
                if (
                  isCurrentPrivateAuthorization(scheduledPrivateAuthorization) &&
                  shouldAcceptDesignStyleDraftSaveCompletion({
                    saveGeneration,
                    currentSaveGeneration:
                      futureDraftAutosaveGenerationRef.current,
                    identityGeneration,
                    currentIdentityGeneration:
                      futureDraftIdentityGenerationRef.current,
                  })
                ) {
                  lastPersistedFutureDraftRef.current =
                    result.record.draft || canonicalGuestDraft;
                  if (result.record.draft) {
                    const acknowledgement = createDesignStylePersistenceAcknowledgement({
                        persistenceKind: "authenticated",
                        draftIdentity: futureDraftIdentityKey,
                        saveGeneration,
                        currentSaveGeneration:
                          futureDraftAutosaveGenerationRef.current,
                        identityGeneration,
                        currentIdentityGeneration:
                          futureDraftIdentityGenerationRef.current,
                        persistedDraft: result.record.draft,
                      });
                    lastDesignStylePersistenceAcknowledgementRef.current =
                      acknowledgement;
                    if (acknowledgement) {
                      coordinatePersistedUploadedSourceCleanup(acknowledgement);
                    }
                  }
                }
              } else if (result.status === "conflict") {
                // A persistence conflict belongs to this same customer draft.
                // Advancing the identity generation here detached the current
                // reconciled Step 3 hydration permanently, which hid the
                // catalogue behind its hydrator guard after a stale action.
                setFutureDraftPersistenceStatus("conflict");
                setFutureDraftPersistenceReason("autosave_revision_conflict");
              } else {
                setFutureDraftPersistenceStatus(result.status);
                setFutureDraftPersistenceReason(`autosave_${result.reason}`);
              }
            })
            .catch((error) => {
              if (
                identityGeneration === futureDraftIdentityGenerationRef.current &&
                isCurrentPrivateAuthorization(scheduledPrivateAuthorization)
              ) {
                if (saveGeneration === futureDraftAutosaveGenerationRef.current) {
                  lastScheduledFutureDraftRef.current =
                    lastPersistedFutureDraftRef.current;
                }
                console.error("Future draft autosave failed.", error);
                setFutureDraftPersistenceStatus("blocked");
                setFutureDraftPersistenceReason(
                  `autosave_threw:${error instanceof Error ? error.message : String(error)}`,
                );
              }
            });
      }
    }, (() => {
      const delayMs = futureDraftAutosaveDelayMsRef.current;
      futureDraftAutosaveDelayMsRef.current = 250;
      return delayMs;
    })());

    return () => activeFutureDraftAutosaveScheduler.cancel(persistTimer);
  }, [
    currentUser,
    activeFutureDraftAutosaveScheduler,
    firebaseDraftAuth,
    futureDraftIdentity,
    hasUnresolvedPrivateOrderAuthorization,
    futureDraftPersistenceStatus,
    futureDraftPersistenceReason,
    guestDraftHydrated,
    isAdditionalGarmentCommitPending,
    futureDraftFabricIntegrityBlockers,
    selectedFabric,
    designSelections,
    batchType,
    customGroupCode,
    futurePaymentReviewHandoff?.candidate?.pricing,
    futureSummary.pricingSummary.selectedDesignPrice,
    futureGarmentPieceCount,
    fabricAllocationState.fabricAllocations,
    ctx.batchId,
    ctx.batchName,
    garmentTypeSelection,
    futureStageId,
    futureSelectedStyleId,
    activeFutureDesignSource,
    futureConfirmedDesignSourceKey,
    futurePriceActivatedFabricCode,
    futurePrimaryFabricCode,
    futureAiTryOnWorkflow,
    reconciledFutureMeasurementState,
    wearerOrderForPlan,
    measurementPersistFlushNonce,
    futureShippingState,
    styles,
    stylesLoadState,
    authoritativePhysicalOccurrencesForDomain,
    isUploadingDesign,
    isReplacingDesign,
    isRemovingDesign,
    futureDraftIdentityKey,
    currentFutureDesignStyleDraftHydration?.result.ledger?.revision,
    futureUploadedDesignSourcesByUploadedSourceRef,
    futureUploadedDesignAccessProvedBySourceKey,
    futureUploadedDesignRestoreFailedBySourceKey,
    publishFutureDesignStyleHydration,
  ]);

  const syncUploadedCompositionAfterStep1Change = (
    garmentTypes: FabricGarmentType[],
  ) => {
    const nextAdditional = getUploadedDesignAdditionalGarmentTypes({
      step1GarmentTypes: garmentTypes,
      additionalGarmentTypes: uploadedDesignAdditionalGarmentTypes,
    });
    setUploadedDesignAdditionalGarmentTypes(nextAdditional);
    const composition = mergeUploadedDesignCompositionWithStep1({
      step1GarmentTypes: garmentTypes,
      additionalGarmentTypes: nextAdditional,
      preservedHiddenComposition:
        activeUploadedDesignSource?.fabricCapacityComposition ||
        uploadedDesignComposition,
    });
    setUploadedDesignComposition(composition);
    if (
      activeUploadedDesignSource ||
      uploadedDesignReference ||
      uploadedDesignDemographic
    ) {
      applyUploadedDesignForm({
        reference:
          activeUploadedDesignSource?.uploadReference || uploadedDesignReference,
        composition,
        demographic:
          activeUploadedDesignSource?.demographic || uploadedDesignDemographic,
      });
    }
  };

  const resolveFemaleSuitTrouserKey = (
    selection: GarmentTypeStepSelection,
  ): string | null => {
    const femaleSuitTrouserKey = getGarmentKeyForStep1Preset(
      selection,
      "female_suit_trouser",
    );
    if (femaleSuitTrouserKey) return femaleSuitTrouserKey;
    const demographics = getGarmentTypeSelectedDemographics(selection);
    if (demographics.includes("female") && !demographics.includes("male")) {
      return getGarmentKeyForStep1Preset(selection, "trouser");
    }
    return null;
  };
  const activeFemaleSuitTrouserKey = resolveFemaleSuitTrouserKey(
    garmentTypeSelection,
  );
  const activeFemaleSuitTrouserFitSelection = activeFemaleSuitTrouserKey
    ? designSelections.garmentScopedCustomDetails?.selectionsByGarmentKey?.[
        activeFemaleSuitTrouserKey
      ]?.trouser_fit
    : undefined;
  const effectiveStep1FemaleSuitTrouserFit: FemaleSuitTrouserFitOptionId =
    activeFemaleSuitTrouserFitSelection === "trouser_fit_slim" ||
    activeFemaleSuitTrouserFitSelection === "trouser_fit_loose"
      ? activeFemaleSuitTrouserFitSelection
      : femaleSuitTrouserFitPreference;
  const seedFemaleSuitTrouserFitForNextSelection = (
    nextSelection: GarmentTypeStepSelection,
    targetGarmentKey: string | null,
    fitOptionId: FemaleSuitTrouserFitOptionId,
  ) => {
    if (!targetGarmentKey) return;
    setDesignSelections((current) => {
      const updatedDetails = setGarmentScopedCustomDetailSelection(
        current.garmentScopedCustomDetails || {
          schemaVersion: 1,
          selectionsByGarmentKey: {},
          snapshotsByGarmentKey: {},
        },
        targetGarmentKey,
        "trouser_fit",
        fitOptionId,
      );
      const reconciliation = reconcileGarmentScopedCustomDetails({
        garmentTypeSelection: nextSelection,
        additionalGarments: futureAdditionalGarments,
        additionalGarmentConstructions:
          futureAdditionalConstructionReconciliation.state,
        style: futureDesignStyleSelection.selectedStyle,
        catalogInspection: futureCatalogInspection,
        existingState: updatedDetails,
      });
      const personalizedInputs = reconcileGarmentScopedPersonalizedInputs({
        reconciliation,
        catalogInspection: futureCatalogInspection,
        existingInputs: current.garmentScopedCustomDetailInputs,
      });
      return {
        ...current,
        garmentScopedCustomDetails: reconciliation.state,
        garmentScopedCustomDetailInputs: personalizedInputs.state,
      };
    });
  };
  const handleStep1FemaleSuitTrouserFitChange = (
    fitOptionId: FemaleSuitTrouserFitOptionId,
  ) => {
    futureDraftAutosaveDelayMsRef.current = 0;
    setFemaleSuitTrouserFitPreference(fitOptionId);
    if (activeFemaleSuitTrouserKey) {
      handleFutureSingleCustomDetailSelect(
        activeFemaleSuitTrouserKey,
        "trouser_fit",
        fitOptionId,
      );
    }
  };
  const handleDormantPresetToggle = (presetId: Step1GarmentCardPresetId) => {
    invalidateFutureGarmentRemovalRetention();
    futureDraftAutosaveDelayMsRef.current = 0;
    const additionalKeys = authoritativePhysicalOccurrencesForDomain
      .filter((occurrence) => occurrence.sourceRole === "additional")
      .map((occurrence) => occurrence.garmentKey);
    const previewNext = selectStep1GarmentCardPreset({
      currentSelection: garmentTypeSelection,
      presetId,
      normalizedCustomDetailCatalog: normalizedGarmentTypeCatalog,
    }).selection;
    const reconciledPreview = reconcileGarmentTypeSelectionOccurrenceIdentities({
      selection: previewNext,
      activeGarmentKeys: [
        ...getStep1BaseGarmentSpecs(previewNext).map((spec) => spec.key),
        ...additionalKeys,
      ],
    });
    const prevFemaleTrouserKey = resolveFemaleSuitTrouserKey(
      garmentTypeSelection,
    );
    const nextFemaleTrouserKey = resolveFemaleSuitTrouserKey(reconciledPreview);
    setGarmentTypeSelection((current) => {
      const updated = selectStep1GarmentCardPreset({
        currentSelection: current,
        presetId,
        normalizedCustomDetailCatalog: normalizedGarmentTypeCatalog,
      }).selection;
      const nextBaseGarmentKeys = getStep1BaseGarmentSpecs(updated).map(
        (spec) => spec.key,
      );
      return reconcileGarmentTypeSelectionOccurrenceIdentities({
        selection: updated,
        activeGarmentKeys: [...nextBaseGarmentKeys, ...additionalKeys],
      });
    });
    if (nextFemaleTrouserKey && nextFemaleTrouserKey !== prevFemaleTrouserKey) {
      seedFemaleSuitTrouserFitForNextSelection(
        reconciledPreview,
        nextFemaleTrouserKey,
        femaleSuitTrouserFitPreference,
      );
    }
    syncUploadedCompositionAfterStep1Change(previewNext.garmentTypes);
  };

  const handleDormantPresetsQuickAdd = (
    presetIds: readonly Step1GarmentCardPresetId[],
  ) => {
    invalidateFutureGarmentRemovalRetention();
    futureDraftAutosaveDelayMsRef.current = 0;
    const additionalKeys = authoritativePhysicalOccurrencesForDomain
      .filter((occurrence) => occurrence.sourceRole === "additional")
      .map((occurrence) => occurrence.garmentKey);
    const previewNext = applyStep1SuitBundleQuickAdd({
      currentSelection: garmentTypeSelection,
      presetIds,
      normalizedCustomDetailCatalog: normalizedGarmentTypeCatalog,
    });
    const reconciledPreview = reconcileGarmentTypeSelectionOccurrenceIdentities({
      selection: previewNext,
      activeGarmentKeys: [
        ...getStep1BaseGarmentSpecs(previewNext).map((spec) => spec.key),
        ...additionalKeys,
      ],
    });
    const prevFemaleTrouserKey = resolveFemaleSuitTrouserKey(
      garmentTypeSelection,
    );
    const nextFemaleTrouserKey = resolveFemaleSuitTrouserKey(reconciledPreview);
    setGarmentTypeSelection((current) => {
      const updated = applyStep1SuitBundleQuickAdd({
        currentSelection: current,
        presetIds,
        normalizedCustomDetailCatalog: normalizedGarmentTypeCatalog,
      });
      const nextBaseGarmentKeys = getStep1BaseGarmentSpecs(updated).map(
        (spec) => spec.key,
      );
      return reconcileGarmentTypeSelectionOccurrenceIdentities({
        selection: updated,
        activeGarmentKeys: [...nextBaseGarmentKeys, ...additionalKeys],
      });
    });
    if (nextFemaleTrouserKey && nextFemaleTrouserKey !== prevFemaleTrouserKey) {
      seedFemaleSuitTrouserFitForNextSelection(
        reconciledPreview,
        nextFemaleTrouserKey,
        femaleSuitTrouserFitPreference,
      );
    }
    syncUploadedCompositionAfterStep1Change(previewNext.garmentTypes);
  };

  const handleDormantGarmentTypesChange = (
    garmentTypes: FabricGarmentType[],
  ) => {
    invalidateFutureGarmentRemovalRetention();
    futureDraftAutosaveDelayMsRef.current = 0;
    const additionalKeys = authoritativePhysicalOccurrencesForDomain
      .filter((occurrence) => occurrence.sourceRole === "additional")
      .map((occurrence) => occurrence.garmentKey);
    setGarmentTypeSelection((current) => {
      const updated = updateDormantGarmentTypeSelection({
        currentSelection: current,
        normalizedCustomDetailCatalog: normalizedGarmentTypeCatalog,
        selectedGarmentTypes: garmentTypes,
      });
      const nextBaseGarmentKeys = getStep1BaseGarmentSpecs(updated).map(
        (spec) => spec.key,
      );
      return reconcileGarmentTypeSelectionOccurrenceIdentities({
        selection: updated,
        activeGarmentKeys: [...nextBaseGarmentKeys, ...additionalKeys],
      });
    });
    syncUploadedCompositionAfterStep1Change(garmentTypes);
  };
  const handleDormantGarmentDemographicsChange = (
    demographics: CustomDetailDemographic[],
  ) => {
    setGarmentTypeSelection((current) =>
      updateDormantGarmentTypeSelection({
        currentSelection: current,
        normalizedCustomDetailCatalog: normalizedGarmentTypeCatalog,
        selectedDemographics: demographics,
      }),
    );
  };
  const handleDormantConstructionDefaultsChange = (
    resolutions: Parameters<
      typeof acceptDormantGarmentConstructionDefaults
    >[0]["resolutions"],
  ) => {
    setGarmentTypeSelection((current) =>
      acceptDormantGarmentConstructionDefaults({
        currentSelection: current,
        resolutions,
        normalizedCustomDetailCatalog: normalizedGarmentTypeCatalog,
      }),
    );
  };

  const rejectFutureDesignStyleMutation = (reason?: string) => {
    setFutureDesignStyleMutationError(
      reason === "ADAPTABILITY_CONFIRMATION_REQUIRED"
        ? "Confirm this design adaptation before applying it to the garment."
        : reason === "STYLE_NOT_ELIGIBLE" ||
            reason === "STYLE_AUTHORITY_CHANGED"
          ? "This design is no longer available for the selected garment. Review the current catalogue and try again."
          : "Your Design Style choices changed before this action completed. Review the garment and try again.",
    );
  };

  const applyFutureDesignStyleMutationLedger = (
    current: FutureDesignStyleMutationAuthority,
    ledger: NonNullable<DesignStyleDraftHydrationResult["ledger"]>,
    options: { readonly requireMatchingActiveTarget?: boolean } = {},
  ): boolean => {
    const latest = futureDesignStyleMutationAuthorityRef.current;
    const requireMatchingActiveTarget =
      options.requireMatchingActiveTarget !== false;
    if (
      !latest ||
      latest.identityKey !== current.identityKey ||
      latest.identityGeneration !== current.identityGeneration ||
      latest.runtimeGeneration !== current.runtimeGeneration ||
      (requireMatchingActiveTarget &&
        !designStyleStepTargetsEqual(latest.activeTarget, current.activeTarget))
    ) {
      rejectFutureDesignStyleMutation("STALE_RUNTIME_GENERATION");
      return false;
    }
    const nextHydration = applyDesignStyleStepLedgerToHydration({
      hydration: current.hydration,
      ledger,
      activeOccurrences: current.activeOccurrences,
      authority: current.authority,
    });
    publishFutureDesignStyleHydration({
      identityKey: current.identityKey,
      identityGeneration: current.identityGeneration,
      result: nextHydration,
    });
    setFutureDesignStyleMutationError(null);
    return true;
  };

  const requestFutureDesignStyleAssignmentFeedback = (
    target: DesignStyleStepClearMutationRequest["target"],
  ) => {
    futureDesignStyleAssignmentFeedbackIdRef.current += 1;
    setFutureDesignStyleAssignmentFeedback({
      target,
      eventId: futureDesignStyleAssignmentFeedbackIdRef.current,
    });
  };

  const handleSelectFutureDesignStyleOccurrence = (
    target: DesignStyleStepClearMutationRequest["target"],
  ) => {
    const current = futureDesignStyleMutationAuthorityRef.current;
    const targetIsCurrent = current?.occurrenceTargets.some((candidate) =>
      designStyleStepTargetsEqual(candidate, target),
    );
    if (!current?.stepIsActive || !targetIsCurrent) {
      rejectFutureDesignStyleMutation("STALE_ACTIVE_OCCURRENCE");
      return;
    }
    setFutureDesignStyleMutationError(null);
    setFutureActiveDesignStyleOccurrence(target);
  };

  const handleAssignFutureCatalogueStyle = (
    requests: readonly DesignStyleStepCatalogMutationRequest[],
  ) => {
    const current = futureDesignStyleMutationAuthorityRef.current;
    const ledger = current?.hydration.ledger || null;
    if (!current || !ledger) {
      rejectFutureDesignStyleMutation("HYDRATION_NOT_MUTABLE");
      return;
    }
    const result = assignCatalogueStyleToOccurrencesThroughStepRuntime({
      ledger,
      activeOccurrences: current.activeOccurrences,
      authority: current.authority,
      requests,
      currentRuntimeGeneration: current.runtimeGeneration,
      stepIsActive: current.stepIsActive,
      hydrationMutable:
        current.hydration.canAutosave &&
        !current.hydration.destructiveNormalizationProhibited,
    });
    if (result.status === "rejected") {
      rejectFutureDesignStyleMutation(result.reason);
      return;
    }
    if (!applyFutureDesignStyleMutationLedger(current, result.ledger)) return;
    for (const request of requests) {
      retireFutureDesignStyleUploadDisplayForTarget(request.target);
    }
    const feedbackTarget = resolveLatestSuccessfulDesignStyleFeedbackTarget({
      result,
      requests,
      previousLedger: ledger,
    });
    if (feedbackTarget) {
      requestFutureDesignStyleAssignmentFeedback(feedbackTarget);
    }
  };
  galleryAssignRef.current = handleAssignFutureCatalogueStyle;

  useEffect(() => {
    if (galleryStyleIntent.kind !== "ready_to_assign") return;
    if (futureStageId !== "design_style") return;
    const current = futureDesignStyleMutationAuthorityRef.current;
    const ledger = current?.hydration.ledger;
    if (!current?.stepIsActive || !ledger) return;
    const facts = current.authority.catalogStylesById[galleryStyleIntent.styleId];
    if (!facts || facts.availability !== "available") return;
    const key = `${galleryStyleIntent.styleId}:${galleryStyleIntent.targets
      .map((target) => target.occurrenceToken)
      .join(",")}:${ledger.revision}`;
    if (galleryAssignAttemptRef.current === key) return;
    const requests: DesignStyleStepCatalogMutationRequest[] = [];
    for (const target of galleryStyleIntent.targets) {
      const eligibility = facts.occurrenceEligibilityByToken[target.occurrenceToken];
      if (eligibility?.status !== "eligible") continue;
      const occurrence = current.occurrenceTargets.find(
        (candidate) => candidate.occurrenceToken === target.occurrenceToken,
      );
      if (!occurrence || occurrence.garmentKey !== target.garmentKey) continue;
      requests.push({
        runtimeGeneration: current.runtimeGeneration,
        expectedLedgerRevision: ledger.revision,
        target: occurrence,
        styleId: galleryStyleIntent.styleId,
        sourceKey: facts.sourceKey,
        eligibilityFingerprint: facts.eligibilityFingerprint,
      });
    }
    if (requests.length === 0) return;
    galleryAssignAttemptRef.current = key;
    galleryAssignRef.current(requests);
  }, [galleryStyleIntent, futureStageId]);

  const dismissGalleryStyle = () => {
    galleryAssignAttemptRef.current = null;
    setGalleryStyleDismissed(true);
    setGalleryStyleId(null);
    setGalleryReplaceConfirmed(false);
    if (typeof window !== "undefined") {
      replaceGalleryStyleId(null, window.history, window.location);
    }
  };

  const clearAdditionalGarmentStep5ConfigurationSession = () => {
    additionalGarmentFabricTransactionRef.current = null;
    setAdditionalGarmentFabricTransaction(null);
    setAdditionalGarmentDesignStyleError(null);
    setAdditionalGarmentDesignStyleAssigning(false);
  };

  const handleCancelAdditionalGarmentDesignStyleDialog = () => {
    const transaction = additionalGarmentFabricTransactionRef.current;
    if (!isAdditionalGarmentDesignStyleSessionPhase(transaction)) return;
    // Keep fabric + construction; do not open Custom Detail Copy.
    if (transaction.designStyleOnly) {
      clearAdditionalGarmentStep5ConfigurationSession();
      return;
    }
    // Hold the terminal committed phase so Step 5 is not bounced to Step 3.
    const committedTransaction: AdditionalGarmentFabricTransaction = {
      ...transaction,
      phase: "committed",
      openedModal: false,
    };
    additionalGarmentFabricTransactionRef.current = committedTransaction;
    setAdditionalGarmentFabricTransaction(committedTransaction);
    setAdditionalGarmentDesignStyleError(null);
    setAdditionalGarmentDesignStyleAssigning(false);
  };

  const handleAssignAdditionalGarmentDesignStyle = (
    entry: DesignStyleStepCatalogueEntry,
  ) => {
    const transaction = additionalGarmentFabricTransactionRef.current;
    if (!isAdditionalGarmentDesignStyleSessionPhase(transaction)) return;
    const request =
      Object.values(entry.requestsByOccurrenceToken).find(
        (candidate) =>
          candidate.target.garmentKey === transaction.garmentKey,
      ) ||
      (entry.request.target.garmentKey === transaction.garmentKey
        ? entry.request
        : null);
    if (!request) {
      setAdditionalGarmentDesignStyleError(
        "That design style is no longer available for this garment.",
      );
      return;
    }
    setAdditionalGarmentDesignStyleAssigning(true);
    setAdditionalGarmentDesignStyleError(null);
    const current = futureDesignStyleMutationAuthorityRef.current;
    const ledger = current?.hydration.ledger || null;
    if (!current || !ledger) {
      setAdditionalGarmentDesignStyleAssigning(false);
      setAdditionalGarmentDesignStyleError(
        "Design Style is not ready yet. Try again in a moment.",
      );
      return;
    }
    const result = assignCatalogueStyleToOccurrencesThroughStepRuntime({
      ledger,
      activeOccurrences: current.activeOccurrences,
      authority: current.authority,
      requests: [request],
      currentRuntimeGeneration: current.runtimeGeneration,
      stepIsActive: true,
      hydrationMutable:
        current.hydration.canAutosave &&
        !current.hydration.destructiveNormalizationProhibited,
    });
    if (result.status === "rejected") {
      setAdditionalGarmentDesignStyleAssigning(false);
      setAdditionalGarmentDesignStyleError(
        result.reason === "STYLE_NOT_ELIGIBLE"
          ? "That design style cannot be used for this garment."
          : "That design style could not be saved. Try another style.",
      );
      return;
    }
    if (!applyFutureDesignStyleMutationLedger(current, result.ledger)) {
      setAdditionalGarmentDesignStyleAssigning(false);
      setAdditionalGarmentDesignStyleError(
        "That design style could not be saved. Try another style.",
      );
      return;
    }
    retireFutureDesignStyleUploadDisplayForTarget(request.target);
    const nextSession = advanceAdditionalGarmentSessionToCustomDetailsChoice(
      transaction,
    );
    additionalGarmentFabricTransactionRef.current = nextSession;
    setAdditionalGarmentFabricTransaction(nextSession);
    setAdditionalGarmentDesignStyleAssigning(false);
    setAdditionalGarmentDesignStyleError(null);
  };

  const queueUploadedSourceCleanupCandidate = ({
    source,
    sourceRef,
    reason,
    ledger,
    identityKey,
    identityGeneration,
  }: {
    source: UploadedDesignSource | undefined;
    sourceRef: string;
    reason: "detach" | "replacement";
    ledger: NonNullable<DesignStyleDraftHydrationResult["ledger"]>;
    identityKey: string;
    identityGeneration: number;
  }) => {
    if (!source || source.uploadReference.designReferenceId !== sourceRef) return;
    const candidate = createUploadedSourceCleanupCandidate({
      sourceRef,
      reason,
      draftIdentity: identityKey,
      // The mutation has already published its ledger; the next autosave is
      // the only save that may establish this candidate's proof.
      expectedSaveGeneration: futureDraftAutosaveGenerationRef.current + 1,
      expectedIdentityGeneration: identityGeneration,
      ledger,
    });
    if (!candidate) return;
    const authority =
      futureDesignStyleDraftAuthority.uploadedSourcesByKey[source.sourceKey];
    const confirmation =
      authority?.status === "confirmed" &&
      authority.sourceKey === source.sourceKey &&
      authority.uploadedSourceRef === sourceRef
        ? {
            sourceKey: source.sourceKey,
            uploadedSourceRef: sourceRef,
            ownerUid: source.uploadReference.ownerUid,
          }
        : null;
    uploadedSourceCleanupCandidatesRef.current.set(sourceRef, {
      candidate,
      reference: source.uploadReference,
      confirmation,
    });
  };

  const handleClearFutureDesignStyleAssignment = (
    request: DesignStyleStepClearMutationRequest,
  ) => {
    const current = futureDesignStyleMutationAuthorityRef.current;
    const ledger = current?.hydration.ledger || null;
    if (!current || !ledger) {
      rejectFutureDesignStyleMutation("HYDRATION_NOT_MUTABLE");
      return;
    }
    const targetIsCurrent = current.occurrenceTargets.some((candidate) =>
      designStyleStepTargetsEqual(candidate, request.target),
    );
    if (!targetIsCurrent) {
      rejectFutureDesignStyleMutation("STALE_ACTIVE_OCCURRENCE");
      return;
    }
    const assignment = ledger.assignmentsByGarmentKey[request.target.garmentKey];
    const pendingUpload =
      futureDesignStyleUploadUiByGarmentKey[request.target.garmentKey];
    if (
      assignment?.sourceKind === "uploaded" &&
      assignment.occurrenceToken === request.target.occurrenceToken
    ) {
      const result = detachUploadedStyleThroughStepRuntime({
        ledger,
        activeOccurrences: current.activeOccurrences,
        activeTarget: request.target,
        request,
        currentRuntimeGeneration: current.runtimeGeneration,
        stepIsActive: current.stepIsActive,
        hydrationMutable:
          current.hydration.canAutosave &&
          !current.hydration.destructiveNormalizationProhibited,
        uploadOperationPending: Boolean(
          pendingUpload?.status === "pending" &&
            pendingUpload.occurrenceToken === request.target.occurrenceToken,
        ),
        deletionProof: {},
      });
      if (result.status !== "detached") {
        rejectFutureDesignStyleMutation(
          result.status === "rejected" ? result.reason : undefined,
        );
        return;
      }
      futureDesignStyleDetachedSourceLifecycleRef.current = result.lifecycle;
      queueUploadedSourceCleanupCandidate({
        source:
          futureUploadedDesignSourcesByUploadedSourceRef[
            result.lifecycle.sourceRef
          ],
        sourceRef: result.lifecycle.sourceRef,
        reason: "detach",
        ledger: result.ledger,
        identityKey: current.identityKey,
        identityGeneration: current.identityGeneration,
      });
      applyFutureDesignStyleMutationLedger(current, result.ledger);
      retireFutureDesignStyleUploadDisplayForTarget(request.target);
      return;
    }

    const result = clearCatalogueStyleThroughStepRuntime({
      ledger,
      activeOccurrences: current.activeOccurrences,
      activeTarget: request.target,
      request,
      currentRuntimeGeneration: current.runtimeGeneration,
      stepIsActive: current.stepIsActive,
      hydrationMutable:
        current.hydration.canAutosave &&
        !current.hydration.destructiveNormalizationProhibited,
    });
    if (result.status === "rejected") {
      rejectFutureDesignStyleMutation(result.reason);
      return;
    }
    applyFutureDesignStyleMutationLedger(current, result.ledger);
    retireFutureDesignStyleUploadDisplayForTarget(request.target);
    if (
      assignment?.sourceKind === "catalog" &&
      assignment.catalogStyleId === activeGalleryStyleId
    ) {
      dismissGalleryStyle();
    }
  };

  const handleClearAllFutureDesignStyleAssignments = () => {
    const current = futureDesignStyleMutationAuthorityRef.current;
    const ledger = current?.hydration.ledger || null;
    if (!current || !ledger) {
      rejectFutureDesignStyleMutation("HYDRATION_NOT_MUTABLE");
      return;
    }
    let nextLedger = ledger;
    const detachedUploads: Array<{
      readonly source: UploadedDesignSource | undefined;
      readonly sourceRef: string;
    }> = [];
    for (const target of current.occurrenceTargets) {
      const assignment = nextLedger.assignmentsByGarmentKey[target.garmentKey];
      if (!assignment || assignment.occurrenceToken !== target.occurrenceToken) continue;
      const request: DesignStyleStepClearMutationRequest = {
        runtimeGeneration: current.runtimeGeneration,
        expectedLedgerRevision: nextLedger.revision,
        target,
      };
      if (assignment.sourceKind === "uploaded") {
        const result = detachUploadedStyleThroughStepRuntime({
          ledger: nextLedger,
          activeOccurrences: current.activeOccurrences,
          activeTarget: target,
          request,
          currentRuntimeGeneration: current.runtimeGeneration,
          stepIsActive: current.stepIsActive,
          hydrationMutable:
            current.hydration.canAutosave &&
            !current.hydration.destructiveNormalizationProhibited,
          uploadOperationPending: false,
          deletionProof: {},
        });
        if (result.status !== "detached") {
          rejectFutureDesignStyleMutation(
            result.status === "rejected" ? result.reason : undefined,
          );
          return;
        }
        detachedUploads.push({
          source:
            futureUploadedDesignSourcesByUploadedSourceRef[result.lifecycle.sourceRef],
          sourceRef: result.lifecycle.sourceRef,
        });
        nextLedger = result.ledger;
        continue;
      }
      const result = clearCatalogueStyleThroughStepRuntime({
        ledger: nextLedger,
        activeOccurrences: current.activeOccurrences,
        activeTarget: target,
        request,
        currentRuntimeGeneration: current.runtimeGeneration,
        stepIsActive: current.stepIsActive,
        hydrationMutable:
          current.hydration.canAutosave &&
          !current.hydration.destructiveNormalizationProhibited,
      });
      if (result.status === "rejected") {
        rejectFutureDesignStyleMutation(result.reason);
        return;
      }
      nextLedger = result.ledger;
    }
    if (nextLedger === ledger) return;
    const clearedGalleryStyle = Object.values(ledger.assignmentsByGarmentKey).some(
      (assignment) =>
        assignment.sourceKind === "catalog" &&
        assignment.catalogStyleId === activeGalleryStyleId,
    );
    applyFutureDesignStyleMutationLedger(current, nextLedger);
    for (const target of current.occurrenceTargets) {
      retireFutureDesignStyleUploadDisplayForTarget(target);
    }
    detachedUploads.forEach(({ source, sourceRef }) =>
      queueUploadedSourceCleanupCandidate({
        source,
        sourceRef,
        reason: "detach",
        ledger: nextLedger,
        identityKey: current.identityKey,
        identityGeneration: current.identityGeneration,
      }),
    );
    if (clearedGalleryStyle) dismissGalleryStyle();
  };

  const retireFutureDesignStyleUploadDisplayForTarget = (
    target: DesignStyleStepClearMutationRequest["target"],
  ) => {
    setFutureDesignStyleUploadUiByGarmentKey((current) => {
      const existing = current[target.garmentKey];
      if (
        !existing ||
        existing.occurrenceToken !== target.occurrenceToken ||
        existing.status === "pending"
      ) {
        return current;
      }
      const preview =
        futureDesignStyleUploadPreviewUrlByGarmentKeyRef.current[target.garmentKey];
      if (preview && existing.previewUrl === preview) {
        const stillUsed = Object.entries(current).some(
          ([garmentKey, ui]) =>
            garmentKey !== target.garmentKey && ui.previewUrl === preview,
        );
        if (!stillUsed) {
          URL.revokeObjectURL(preview);
          delete futureDesignStyleUploadPreviewUrlByGarmentKeyRef.current[
            target.garmentKey
          ];
        }
      }
      const { [target.garmentKey]: _cleared, ...remaining } = current;
      return remaining;
    });
  };

  const clearFutureDesignStyleUploadUi = (
    ticket: DesignStyleUploadOperationTicket,
  ) => {
    setFutureDesignStyleUploadUiByGarmentKey((current) => {
      const existing = current[ticket.garmentKey];
      if (
        !existing ||
        existing.occurrenceToken !== ticket.occurrenceToken ||
        existing.operationGeneration !== ticket.operationGeneration
      ) {
        return current;
      }
      const { [ticket.garmentKey]: _cleared, ...remaining } = current;
      return remaining;
    });
  };

  const setFutureDesignStyleUploadUiForTicket = (
    ticket: DesignStyleUploadOperationTicket,
    next: Omit<FutureDesignStyleUploadUiState, "garmentKey" | "occurrenceToken" | "operationGeneration">,
  ) => {
    setFutureDesignStyleUploadUiByGarmentKey((current) => {
      const existing = current[ticket.garmentKey];
      if (
        existing &&
        (existing.occurrenceToken !== ticket.occurrenceToken ||
          existing.operationGeneration > ticket.operationGeneration)
      ) {
        return current;
      }
      const preservedPreviewUrl =
        existing?.occurrenceToken === ticket.occurrenceToken
          ? existing.previewUrl
          : undefined;
      const preservedUploadedSourceRef =
        existing?.occurrenceToken === ticket.occurrenceToken
          ? existing.uploadedSourceRef
          : undefined;
      const preservedSourceKey =
        existing?.occurrenceToken === ticket.occurrenceToken
          ? existing.sourceKey
          : undefined;
      return {
        ...current,
        [ticket.garmentKey]: {
          garmentKey: ticket.garmentKey,
          occurrenceToken: ticket.occurrenceToken,
          operationGeneration: ticket.operationGeneration,
          ...(preservedPreviewUrl ? { previewUrl: preservedPreviewUrl } : {}),
          ...(preservedUploadedSourceRef
            ? { uploadedSourceRef: preservedUploadedSourceRef }
            : {}),
          ...(preservedSourceKey ? { sourceKey: preservedSourceKey } : {}),
          ...next,
        },
      };
    });
  };

  const finishFutureDesignStyleUploadWithoutMutation = ({
    ticket,
    ledger,
    showError,
    message,
  }: {
    ticket: DesignStyleUploadOperationTicket;
    ledger: NonNullable<DesignStyleDraftHydrationResult["ledger"]>;
    showError: boolean;
    message?: string;
  }) => {
    const before = futureDesignStyleUploadOperationStateRef.current;
    const failed = failDesignStyleUploadOperation({
      state: before,
      ticket,
      ledger,
      reason: "external-operation-failed",
    });
    futureDesignStyleUploadOperationStateRef.current = failed.state;
    if (failed.state === before) return;
    if (showError) {
      setFutureDesignStyleUploadUiForTicket(ticket, {
        status: "error",
        message:
          message ||
          "The design could not be prepared. Your previous selection is unchanged. Try again.",
      });
    } else {
      clearFutureDesignStyleUploadUi(ticket);
    }
  };

  const handleFutureDesignStyleUploadFile = async (
    target: DesignStyleStepClearMutationRequest["target"],
    file: File,
  ) => {
    const captured = futureDesignStyleMutationAuthorityRef.current;
    const ledger = captured?.hydration.ledger || null;
    const targetIsCurrent = Boolean(
      captured?.occurrenceTargets.some((candidate) =>
        designStyleStepTargetsEqual(candidate, target),
      ),
    );
    if (
      !captured ||
      !ledger ||
      !captured.stepIsActive ||
      !captured.hydration.canAutosave ||
      captured.hydration.destructiveNormalizationProhibited ||
      !targetIsCurrent
    ) {
      rejectFutureDesignStyleMutation("STALE_ACTIVE_OCCURRENCE");
      return;
    }
    if (
      shouldRejectCompetingDesignStyleUpload({
        coordinatorHasActiveOperation:
          uploadedDesignOperationCoordinatorRef.current.hasActiveOperation(),
        localPending: uploadedDesignOperationPendingRef.current,
      })
    ) {
      setFutureDesignStyleUploadUiByGarmentKey((current) => {
        const existing = current[target.garmentKey];
        const pendingEntry = Object.values(current).find(
          (entry) => entry.status === "pending",
        );
        const decision = competingDesignStyleUploadRejectionUi({
          initiatingTarget: target,
          pendingTarget: pendingEntry
            ? {
                garmentKey: pendingEntry.garmentKey,
                occurrenceToken: pendingEntry.occurrenceToken,
              }
            : null,
        });
        if (decision.action === "ignore") return current;
        if (existing?.status === "pending") return current;
        const sameOccurrence =
          existing?.occurrenceToken === target.occurrenceToken;
        return {
          ...current,
          [target.garmentKey]: {
            garmentKey: target.garmentKey,
            occurrenceToken: target.occurrenceToken,
            operationGeneration: sameOccurrence
              ? existing.operationGeneration
              : 0,
            status: "error",
            message: decision.message,
            ...(sameOccurrence && existing.previewUrl
              ? { previewUrl: existing.previewUrl }
              : {}),
            ...(sameOccurrence && existing.uploadedSourceRef
              ? { uploadedSourceRef: existing.uploadedSourceRef }
              : {}),
            ...(sameOccurrence && existing.sourceKey
              ? { sourceKey: existing.sourceKey }
              : {}),
          },
        };
      });
      return;
    }
    uploadedDesignOperationPendingRef.current = true;
    const existingAssignment = ledger.assignmentsByGarmentKey[target.garmentKey];
    const operationKind = existingAssignment ? "replace" : "assign";
    const started = beginDesignStyleUploadForActiveOccurrence({
      state: futureDesignStyleUploadOperationStateRef.current,
      ledger,
      activeOccurrences: captured.activeOccurrences,
      activeTarget: target,
      operationKind,
    });
    if (started.status === "rejected") {
      uploadedDesignOperationPendingRef.current = false;
      rejectFutureDesignStyleMutation(started.reason);
      return;
    }
    futureDesignStyleUploadOperationStateRef.current = started.state;
    setFutureDesignStyleUploadUiForTicket(started.ticket, { status: "pending" });
    const precanonicalCleanupOperation =
      designStylePrecanonicalUploadCleanupCoordinator.registerOperation({
        operationGeneration: started.ticket.operationGeneration,
        garmentKey: started.ticket.garmentKey,
        occurrenceToken: started.ticket.occurrenceToken,
      });

    let begunOperationGeneration: number | null = null;
    const outcome = await runUploadedDesignOperation({
      coordinator: uploadedDesignOperationCoordinatorRef.current,
      kind: "upload",
      onBegin: (operation) => {
        begunOperationGeneration = operation.generation;
        uploadedDesignOperationGenerationRef.current = operation.generation;
        uploadedDesignOperationPendingRef.current = true;
        setIsUploadingDesign(true);
      },
      validate: () =>
        CustomerDesignUploadService.validateCustomerDesignFile(file),
      execute: async () => {
        const uploadIdentity = await ensureCustomerUploadIdentity();
        const ownerBinding =
          designStylePrecanonicalUploadCleanupCoordinator.bindOriginalOwner(
            precanonicalCleanupOperation,
            uploadIdentity.uid,
          );
        if (ownerBinding.status === "rejected") {
          throw new Error("PRECANONICAL_UPLOAD_OWNER_BINDING_FAILED");
        }
        const reference =
          await CustomerDesignUploadService.uploadCustomerDesignDraft(file);
        const referenceBinding =
          designStylePrecanonicalUploadCleanupCoordinator.attachReference(
            precanonicalCleanupOperation,
            reference,
          );
        if (referenceBinding.status === "rejected") {
          throw new Error("PRECANONICAL_UPLOAD_REFERENCE_BINDING_FAILED");
        }
        const source = createUploadedDesignSourceWhenReady({
          uploadReference: reference,
          fabricCapacityComposition: mergeUploadedDesignCompositionWithStep1({
            step1GarmentTypes: garmentTypeSelection.garmentTypes,
            additionalGarmentTypes: [],
            preservedHiddenComposition: [],
          }),
          demographic: garmentTypeSelection.demographic,
        });
        if (!source) {
          throw new Error("UPLOADED_DESIGN_SOURCE_NOT_READY");
        }
        return source;
      },
      onSuccess: (source) => {
        const latest = futureDesignStyleMutationAuthorityRef.current;
        const latestLedger = latest?.hydration.ledger || null;
        const ticketTarget = {
          garmentKey: started.ticket.garmentKey,
          occurrenceToken: started.ticket.occurrenceToken,
        };
        const ticketTargetStillCurrent = Boolean(
          latest?.occurrenceTargets.some((candidate) =>
            designStyleStepTargetsEqual(candidate, ticketTarget),
          ),
        );
        if (
          !latest ||
          !latestLedger ||
          !shouldAcceptInFlightDesignStyleUploadSuccess({
            capturedIdentityKey: captured.identityKey,
            capturedIdentityGeneration: captured.identityGeneration,
            latestIdentityKey: latest.identityKey,
            latestIdentityGeneration: latest.identityGeneration,
            latestStepIsActive: latest.stepIsActive,
            ticketTargetStillCurrent,
          })
        ) {
          finishFutureDesignStyleUploadWithoutMutation({
            ticket: started.ticket,
            ledger: latestLedger || ledger,
            showError: true,
            message: FUTURE_DESIGN_STYLE_UPLOAD_STALE_MESSAGE,
          });
          designStylePrecanonicalUploadCleanupCoordinator.markDiscarded(
            precanonicalCleanupOperation,
          );
          return;
        }
        const result = applyDesignStyleUploadForActiveOccurrence({
          state: futureDesignStyleUploadOperationStateRef.current,
          ticket: started.ticket,
          ledger: latestLedger,
          activeOccurrences: latest.activeOccurrences,
          activeTarget: ticketTarget,
          operationKind,
          source: {
            sourceKey: source.sourceKey,
            uploadedSourceRef: source.uploadReference.designReferenceId,
          },
        });
        if (result.status === "rejected") {
          finishFutureDesignStyleUploadWithoutMutation({
            ticket: started.ticket,
            ledger: latestLedger,
            showError: true,
            message: FUTURE_DESIGN_STYLE_UPLOAD_STALE_MESSAGE,
          });
          designStylePrecanonicalUploadCleanupCoordinator.markDiscarded(
            precanonicalCleanupOperation,
          );
          return;
        }
        futureDesignStyleUploadOperationStateRef.current = result.state;
        if (result.assignmentResult.status === "rejected") {
          setFutureDesignStyleUploadUiForTicket(started.ticket, {
            status: "error",
            message:
              "The uploaded design could not be assigned safely. Your previous selection is unchanged. Try again.",
          });
          designStylePrecanonicalUploadCleanupCoordinator.markDiscarded(
            precanonicalCleanupOperation,
          );
          return;
        }
        if (
          result.assignmentResult.status !== "applied" ||
          !applyFutureDesignStyleMutationLedger(latest, result.ledger, {
            requireMatchingActiveTarget: false,
          })
        ) {
          setFutureDesignStyleUploadUiForTicket(started.ticket, {
            status: "error",
            message: FUTURE_DESIGN_STYLE_UPLOAD_STALE_MESSAGE,
          });
          designStylePrecanonicalUploadCleanupCoordinator.markDiscarded(
            precanonicalCleanupOperation,
          );
          return;
        }

        const previousPreviewUrl =
          futureDesignStyleUploadPreviewUrlByGarmentKeyRef.current[
            started.ticket.garmentKey
          ];
        const previousAssignment = result.assignmentResult.previousAssignment;
        if (previousAssignment?.sourceKind === "uploaded") {
          queueUploadedSourceCleanupCandidate({
            source:
              futureUploadedDesignSourcesByUploadedSourceRef[
                previousAssignment.uploadedSourceRef
              ],
            sourceRef: previousAssignment.uploadedSourceRef,
            reason: "replacement",
            ledger: result.ledger,
            identityKey: latest.identityKey,
            identityGeneration: latest.identityGeneration,
          });
        }
        if (previousPreviewUrl) URL.revokeObjectURL(previousPreviewUrl);
        const previewUrl = URL.createObjectURL(file);
        futureDesignStyleUploadPreviewUrlByGarmentKeyRef.current[
          started.ticket.garmentKey
        ] = previewUrl;
        const uploadedSourceRef = source.uploadReference.designReferenceId;
        const nextSources = {
          ...futureUploadedDesignSourcesByUploadedSourceRefRef.current,
          [uploadedSourceRef]: source,
        };
        replaceFutureUploadedDesignSources(nextSources);
        setFutureUploadedDesignAccessProvedBySourceKey((current) => ({
          ...current,
          [source.sourceKey]: true,
        }));
        setFutureUploadedDesignRestoreFailedBySourceKey((current) => {
          if (!current[source.sourceKey]) return current;
          const { [source.sourceKey]: _ignored, ...rest } = current;
          return rest;
        });
        setFutureDesignStyleUploadUiForTicket(started.ticket, {
          status: "success",
          previewUrl,
          uploadedSourceRef,
          sourceKey: source.sourceKey,
        });
        requestFutureDesignStyleAssignmentFeedback(ticketTarget);
        const canonicalHandoff =
          designStylePrecanonicalUploadCleanupCoordinator.acceptCanonical(
            precanonicalCleanupOperation,
            source.uploadReference,
          );
        if (canonicalHandoff.status === "rejected") {
          throw new Error("PRECANONICAL_UPLOAD_CANONICAL_HANDOFF_FAILED");
        }
      },
      onError: (error) => {
        designStylePrecanonicalUploadCleanupCoordinator.markDiscarded(
          precanonicalCleanupOperation,
        );
        const latestLedger =
          futureDesignStyleMutationAuthorityRef.current?.hydration.ledger ||
          ledger;
        finishFutureDesignStyleUploadWithoutMutation({
          ticket: started.ticket,
          ledger: latestLedger,
          showError: true,
          message: getCustomerDesignUploadErrorMessage(error),
        });
      },
      onFinish: (operation) => {
        if (
          uploadedDesignOperationGenerationRef.current === operation.generation
        ) {
          uploadedDesignOperationPendingRef.current = false;
          setIsUploadingDesign(false);
        }
      },
    });
    if (isStaleUploadedDesignOperationResult(outcome)) {
      finishFutureDesignStyleUploadWithoutMutation({
        ticket: started.ticket,
        ledger:
          futureDesignStyleMutationAuthorityRef.current?.hydration.ledger ||
          ledger,
        showError: true,
        message: FUTURE_DESIGN_STYLE_UPLOAD_STALE_MESSAGE,
      });
      if (
        shouldReleaseUploadedDesignOperationBusy({
          startedGeneration: begunOperationGeneration,
          currentGeneration: uploadedDesignOperationGenerationRef.current,
        })
      ) {
        uploadedDesignOperationPendingRef.current = false;
        setIsUploadingDesign(false);
      }
    }
    designStylePrecanonicalUploadCleanupCoordinator.settleUpload(
      precanonicalCleanupOperation,
    );
    const cleanupSnapshot =
      designStylePrecanonicalUploadCleanupCoordinator.getSnapshot(
        precanonicalCleanupOperation,
      );
    if (cleanupSnapshot?.disposition !== "accepted-canonical") {
      designStylePrecanonicalUploadCleanupCoordinator.markDiscarded(
        precanonicalCleanupOperation,
      );
      const cleanup =
        await designStylePrecanonicalUploadCleanupCoordinator.cleanupDiscarded(
          precanonicalCleanupOperation,
          () => auth.currentUser,
        );
      if (
        cleanup.status === "discarded-cleanup-failed" ||
        cleanup.status === "discarded-cleanup-blocked"
      ) {
        setFutureDesignStyleUploadUiForTicket(started.ticket, {
          status: "error",
          message:
            "The unused upload could not be safely removed. It was not assigned. Please try again before signing in.",
        });
      }
    }
  };

  const isStageHistoricallyUnlocked = (stageId: DesignStudioStageId): boolean => {
    const index = DESIGN_STUDIO_STEPS.findIndex((step) => step.id === stageId);
    return index >= 0 && index <= highestUnlockedStageIndex;
  };
  const beginSummaryEditReturn = ({
    focusStageId,
    focusGarmentKey = null,
    returnStageId = "summary",
  }: {
    focusStageId: SummaryEditFocusStageId;
    focusGarmentKey?: string | null;
    returnStageId?: SummaryEditReturnStageId;
  }) => {
    summaryEditReturnGenerationRef.current += 1;
    summaryEditReturnTrip.begin(
      createSummaryEditReturnLease({
        returnStageId,
        focusStageId,
        focusGarmentKey,
        generation: summaryEditReturnGenerationRef.current,
        sessionIdentityKey: futureDraftIdentityKey,
      }),
      futureStageId,
    );
  };
  const clearSummaryEditReturnLease = () => {
    summaryEditReturnTrip.clear();
  };
  const summaryEditReturnContext = () => ({
    generation: summaryEditReturnGenerationRef.current,
    sessionIdentityKey: futureDraftIdentityKey,
    currentStageId: futureStageId,
  });
  const consumeSummaryEditReturnLeaseIfActive =
    (): SummaryEditReturnStageId | null =>
      summaryEditReturnTrip.consumeOnContinue(summaryEditReturnContext());
  /**
   * Back returns to the lease's returnStageId only while the customer is still
   * on its focus stage (M2). On an approach / detour stage it is a normal Back
   * (lease kept for the way back); anywhere else the stale lease is dropped.
   */
  const handleBackDuringSummaryEdit = (fallbackStage: DesignStudioStageId) => {
    const returnStageId = summaryEditReturnTrip.back(summaryEditReturnContext());
    navigateToFutureStage(returnStageId ?? fallbackStage);
  };
  /**
   * Journey Stepper jumps share the stage-open handlers with Continue, which
   * consume a return lease on its focus stage. A jump is never that Continue,
   * so drop the lease first and go where the customer clicked (M2).
   */
  const handleStepperJump = (open: () => void) => () => {
    clearSummaryEditReturnLease();
    open();
  };
  /**
   * Step 7 people panel Add Garment. Reuses the existing Add Garment entries:
   * - spare fabric capacity: the remaining-fabric-capacity offer modal (#392),
   *   whose commit returns to Measurement via capacityReuse.returnStage, so the
   *   people panel never unmounts;
   * - otherwise: the Step 5 Additional Garment chooser (#392) under a return
   *   lease, so Step 5 Continue / Back comes back to Measurement with the people
   *   panel expanded.
   */
  const handleMeasurementAddGarment = () => {
    if (remainingFabricCapacityOffers.length > 0) {
      setRemainingFabricCapacityOfferRequestedAllocationId(
        remainingFabricCapacityOffers.length === 1
          ? remainingFabricCapacityOffers[0].allocationId
          : null,
      );
      setRemainingFabricCapacityOfferRequested(true);
      return;
    }
    setMeasurementResumePeopleExpanded(true);
    beginSummaryEditReturn({
      focusStageId: "personalized_additions",
      returnStageId: "measurement",
    });
    navigateToFutureStage("personalized_additions");
  };
  const clearSummaryDesignStyleForGarment = (garmentKey: string): boolean => {
    const authority = futureDesignStyleMutationAuthorityRef.current;
    const ledger = authority?.hydration.ledger || null;
    if (!authority || !ledger) return false;
    const target = authority.occurrenceTargets.find(
      (candidate) => candidate.garmentKey === garmentKey,
    );
    if (!target) return false;
    const assignment = ledger.assignmentsByGarmentKey[garmentKey];
    if (!assignment || assignment.occurrenceToken !== target.occurrenceToken) {
      return true;
    }
    const cleared = clearGarmentDesignStyleAssignment({
      ledger,
      expectedLedgerRevision: ledger.revision,
      activeOccurrences: authority.activeOccurrences,
      target,
    });
    if (cleared.status === "rejected") {
      rejectFutureDesignStyleMutation(cleared.reason);
      return false;
    }
    if (cleared.status === "unchanged") return true;
    const nextHydration = applyDesignStyleStepLedgerToHydration({
      hydration: authority.hydration,
      ledger: cleared.ledger,
      activeOccurrences: authority.activeOccurrences,
      authority: authority.authority,
    });
    publishFutureDesignStyleHydration({
      identityKey: authority.identityKey,
      identityGeneration: authority.identityGeneration,
      result: nextHydration,
    });
    retireFutureDesignStyleUploadDisplayForTarget(target);
    return true;
  };
  const navigateSummaryEditToFabric = (garmentKey: string) => {
    beginSummaryEditReturn({
      focusStageId: "fabric",
      focusGarmentKey: garmentKey,
      returnStageId: "summary",
    });
    if (
      !garmentTypeStageCompletion.isComplete &&
      !isStageHistoricallyUnlocked("fabric")
    ) {
      navigateToFutureStage("garment_type", getValidationNavigationTarget());
      return;
    }
    navigateToFutureStage(
      "fabric",
      getFabricUnassignedNavigationTarget(garmentKey),
    );
  };
  const navigateSummaryEditToDesignStyle = (garmentKey: string) => {
    const occurrence = futureDesignStyleStepProjection.occurrences.find(
      (candidate) => candidate.target.garmentKey === garmentKey,
    );
    beginSummaryEditReturn({
      focusStageId: "design_style",
      focusGarmentKey: garmentKey,
      returnStageId: "summary",
    });
    if (
      !futureFabricStageCompletion.isComplete &&
      !isStageHistoricallyUnlocked("design_style")
    ) {
      navigateToFutureStage("fabric", getValidationNavigationTarget());
      return;
    }
    if (occurrence) {
      navigateToFutureStage(
        "design_style",
        getDesignStyleIncompleteNavigationTarget(
          occurrence.target.occurrenceToken,
        ),
      );
      return;
    }
    navigateToFutureStage("design_style");
  };
  const handleSummaryEditGarment = (garmentKey: string) => {
    navigateSummaryEditToFabric(garmentKey);
  };
  const handleSummaryChangeGarmentFabric = (garmentKey: string) => {
    const styleOccurrence = (futureSummary.designStyleOccurrences || []).find(
      (occurrence) =>
        occurrence.garmentKey === garmentKey && occurrence.status === "selected",
    );
    if (styleOccurrence) {
      const garmentLabel =
        futureSummary.garmentSummary.find(
          (garment) => garment.garmentKey === garmentKey,
        )?.label || styleOccurrence.occurrenceLabel;
      setSummaryFabricChangePending({ garmentKey, garmentLabel });
      return;
    }
    navigateSummaryEditToFabric(garmentKey);
  };
  const handleSummaryFabricChangeProceed = () => {
    const pending = summaryFabricChangePending;
    if (!pending) return;
    setSummaryFabricChangePending(null);
    clearSummaryDesignStyleForGarment(pending.garmentKey);
    navigateSummaryEditToFabric(pending.garmentKey);
  };
  const handleSummaryRemoveGarmentFabric = (garmentKey: string) => {
    handleRemoveFutureFabricAssignment(garmentKey);
  };
  const handleSummaryRemoveGarmentDesignStyle = (garmentKey: string) => {
    clearSummaryDesignStyleForGarment(garmentKey);
  };
  const handleSummaryChangeGarmentDesignStyle = (garmentKey: string) => {
    navigateSummaryEditToDesignStyle(garmentKey);
  };
  const handleSummaryEditGarmentCustomDetails = (garmentKey: string) => {
    beginSummaryEditReturn({
      focusStageId: "custom_details",
      focusGarmentKey: garmentKey,
      returnStageId: "summary",
    });
    handleOpenDormantCustomDetailsStage(
      getOrderSummaryNavigationTarget({
        focusAdditionalGarmentKey: garmentKey,
      }),
    );
  };
  const handleOpenDormantFabricStage = () => {
    const returnStage = consumeSummaryEditReturnLeaseIfActive();
    if (returnStage) {
      navigateToFutureStage(returnStage);
      return;
    }
    if (
      !garmentTypeStageCompletion.isComplete &&
      !isStageHistoricallyUnlocked("fabric")
    ) {
      navigateToFutureStage("garment_type", getValidationNavigationTarget());
      return;
    }
  // Private Batch minimum 10-garment check
  const orderType = futureOrderIdentity?.orderType ?? ctx.orderType;
  const garmentCount = step1SelectedGarmentCount;
  if (
    futureStageId === "garment_type" &&
    isPrivateBatchOrder({ orderType, batchType }) &&
    garmentCount >= 1 &&
    garmentCount < BATCH_MINIMUM_GARMENTS
  ) {
    setPrivateBatchMinModalOpen(true);
    return;
  }
    navigateToFutureStage("fabric");
  };
  const handleOpenDormantDesignStyleStage = () => {
    const returnStage = consumeSummaryEditReturnLeaseIfActive();
    if (
      !returnStage &&
      !futureFabricStageCompletion.isComplete &&
      !isStageHistoricallyUnlocked("design_style")
    ) {
      navigateToFutureStage("fabric", getValidationNavigationTarget());
      return;
    }
    // Fabric approval activates uploaded pricing only after the existing
    // confirmation check has already accepted this upload. An unconfirmed or
    // incomplete upload keeps the price inactive.
    if (
      activeUploadedDesignSource &&
      futureFabricStageCompletion.isComplete &&
      futurePrimaryFabricCode
    ) {
      const pricingReadiness = evaluateAuthoritativeUploadedDesignReadiness({
        uploadInput: {
          uploadReference: activeUploadedDesignSource.uploadReference,
          fabricCapacityComposition:
            activeUploadedDesignSource.fabricCapacityComposition,
          demographic: activeUploadedDesignSource.demographic,
        },
        step1GarmentTypes: garmentTypeSelection.garmentTypes,
        designSource: activeUploadedDesignSource,
        confirmedDesignSourceKey: futureConfirmedDesignSourceKey,
        selectedFabricCode: futurePrimaryFabricCode,
        priceActivatedFabricCode: futurePrimaryFabricCode,
      });
      if (pricingReadiness.isPricingEligible) {
        setFuturePriceActivatedFabricCode(futurePrimaryFabricCode);
      }
    }
    if (returnStage) {
      navigateToFutureStage(returnStage);
      return;
    }
    navigateToFutureStage("design_style");
  };
  const handleContinueWithUploadedDesign = () => {
    if (!activeUploadedDesignSource) return;
    const uploadReadiness = evaluateAuthoritativeUploadedDesignReadiness({
      uploadInput: {
        uploadReference: activeUploadedDesignSource.uploadReference,
        fabricCapacityComposition:
          activeUploadedDesignSource.fabricCapacityComposition,
        demographic: activeUploadedDesignSource.demographic,
      },
      step1GarmentTypes: garmentTypeSelection.garmentTypes,
      designSource: activeUploadedDesignSource,
      confirmedDesignSourceKey: futureConfirmedDesignSourceKey,
    });
    if (!uploadReadiness.isReady) {
      if (uploadReadiness.needsReview) {
        setUploadedDesignError(UPLOADED_DESIGN_COMPOSITION_NEEDS_REVIEW_MESSAGE);
      } else if (uploadReadiness.missingRequiredStep1Garments) {
        setUploadedDesignError(
          UPLOADED_DESIGN_MISSING_REQUIRED_STEP1_GARMENTS_MESSAGE,
        );
      }
      navigateToFutureStage("design_style", getValidationNavigationTarget());
      return;
    }
    setFutureConfirmedDesignSourceKey(activeUploadedDesignSource.sourceKey);
    setFuturePriceActivatedFabricCode(null);
    navigateToFutureStage("fabric");
  };
  // Task 5E will reconnect these existing upload operations to exact occurrence
  // targets. Task 5D deliberately leaves them off the active Step 3 surface.
  void [
    handleUploadedDesignFile,
    handleUploadedDesignCompositionToggle,
    handleUploadedDesignDemographicChange,
    handleRemoveUploadedDesign,
    handleSelectFutureStyle,
    handleRetryUploadedDesignDeletion,
  ];
  const handleOpenDormantCustomDetailsStage = (
    target: DesignStudioNavigationTarget = getMainStageNavigationTarget(),
  ) => {
    const returnStage = consumeSummaryEditReturnLeaseIfActive();
    if (returnStage) {
      navigateToFutureStage(returnStage);
      return;
    }
    if (
      activeUploadedDesignSource &&
      futureConfirmedDesignSourceKey !== activeUploadedDesignSource.sourceKey
    ) {
      handleContinueWithUploadedDesign();
      return;
    }
    if (
      (!futureFabricStageCompletion.isComplete ||
        !isFutureDesignSourceReadyForCustomDetails) &&
      !isStageHistoricallyUnlocked("custom_details")
    ) {
      navigateToFutureStage("design_style", getValidationNavigationTarget());
      return;
    }
    navigateToFutureStage("custom_details", target);
  };
  const handleOpenDormantPersonalizedAdditionsStage = (
    target: DesignStudioNavigationTarget = getMainStageNavigationTarget(),
  ) => {
    const returnStage = consumeSummaryEditReturnLeaseIfActive();
    if (returnStage) {
      navigateToFutureStage(returnStage);
      return;
    }
    if (
      !isFutureStep4CustomDetailsReady &&
      !isStageHistoricallyUnlocked("personalized_additions")
    ) {
      navigateToFutureStage("custom_details", getValidationNavigationTarget());
      return;
    }
    navigateToFutureStage("personalized_additions", target);
  };
  const handleOpenDormantAiTryOnStage = () => {
    if (!tryOnUnlockedByMeasurements) {
      navigateToFutureStage("measurement", getValidationNavigationTarget());
      return;
    }
    const returnStage = consumeSummaryEditReturnLeaseIfActive();
    if (returnStage) {
      const fromStageId = futureStageId;
      navigateToFutureStage(returnStage);
      if (fromStageId === "personalized_additions") {
        promptOrderFeedbackAfterSuccessfulContinue(fromStageId, returnStage);
      }
      return;
    }
    const fromStageId = futureStageId;
    navigateToFutureStage("try_on");
    if (fromStageId === "personalized_additions") {
      promptOrderFeedbackAfterSuccessfulContinue(fromStageId, "try_on");
    }
  };
  const handleOpenDormantMeasurementStage = () => {
    const returnStage = consumeSummaryEditReturnLeaseIfActive();
    if (returnStage) {
      const fromStageId = futureStageId;
      navigateToFutureStage(returnStage);
      if (fromStageId === "personalized_additions") {
        promptOrderFeedbackAfterSuccessfulContinue(fromStageId, returnStage);
      }
      return;
    }
    if (
      !isFuturePersonalizedAdditionsNavigationReady &&
      !isStageHistoricallyUnlocked("measurement")
    ) {
      navigateToFutureStage(
        isFutureStep4CustomDetailsReady
          ? "personalized_additions"
          : "custom_details",
        getValidationNavigationTarget(),
      );
      return;
    }
    const fromStageId = futureStageId;
    navigateToFutureStage("measurement");
    if (fromStageId === "personalized_additions") {
      promptOrderFeedbackAfterSuccessfulContinue(fromStageId, "measurement");
    }
  };
  const handleOpenDormantSummaryStage = () => {
    if (!tryOnUnlockedByMeasurements) {
      navigateToFutureStage("measurement", getValidationNavigationTarget());
      return;
    }
    const returnStage = consumeSummaryEditReturnLeaseIfActive();
    if (returnStage) {
      navigateToFutureStage(returnStage);
      return;
    }
    if (
      !isFutureSummaryStageUnlocked &&
      !isStageHistoricallyUnlocked("summary")
    ) {
      navigateToFutureStage("measurement", getValidationNavigationTarget());
      return;
    }
    if (
      !orderAiTryOnFinishedForSummary &&
      !isStageHistoricallyUnlocked("summary")
    ) {
      navigateToFutureStage("try_on", getValidationNavigationTarget());
      return;
    }
    navigateToFutureStage("summary");
  };
  const handleOpenDormantShippingStage = () => {
    if (!tryOnUnlockedByMeasurements) {
      navigateToFutureStage("measurement", getValidationNavigationTarget());
      return;
    }
    if (
      !isFutureShippingUnlocked &&
      !isStageHistoricallyUnlocked("shipping")
    ) {
      navigateToFutureStage("summary", getValidationNavigationTarget());
      return;
    }
    navigateToFutureStage("shipping");
  };
  const buildCurrentFutureOrderCandidateV2 = (): FutureOrderCandidateV2BuildResult => {
    const ledger = currentFutureDesignStyleDraftHydration?.result.ledger;
    if (!ledger) {
      return {
        status: "blocked",
        candidate: null,
        blockers: [
          {
            code: "DESIGN_STYLE_ASSIGNMENT_INVALID",
            stage: "design_style",
            message: "Design Style assignments are not ready for review.",
          },
        ],
      };
    }
    return buildFutureOrderCandidateV2({
      coreInput: {
        ...futureSummaryInput,
        source: activeFutureDesignSource,
        shippingResolution: futureShippingResolution,
      },
      orderIdentity: futureOrderIdentity,
      liveBatches: storeBatches || [],
      ledger,
      validationAuthority: futureDesignStyleDraftAuthority,
      styles,
      uploadedAuthorityBySourceRef:
        futurePaymentReviewUploadedAuthorityBySourceRef,
    });
  };
  const handleOpenDormantPaymentReviewStage = () => {
    if (!tryOnUnlockedByMeasurements) {
      navigateToFutureStage("measurement", getValidationNavigationTarget());
      return;
    }
    const capturedPrivateAuthorization = capturePrivateAuthorization();
    if (!isCurrentPrivateAuthorization(capturedPrivateAuthorization)) {
      return;
    }
    futureOrderV2PreparationRef.current = null;
    futureOrderV2PreparationPrivateCapabilityRef.current = null;
    futureOrderV2PreparationPersonalizedAuthorityRef.current = null;
    futureOrderV2PreparationInFlightRef.current = false;
    futureOrderV2PaymentAttemptRef.current = null;
    futureOrderV2PaymentInFlightRef.current = false;
    const result = buildCurrentFutureOrderCandidateV2();
    if (result.status !== "valid") {
      setFuturePaymentReviewHandoff(null);
      setFuturePaymentReviewTransitionBlockers(result.blockers);
      navigateToFutureStage("shipping", getValidationNavigationTarget());
      return;
    }
    setFuturePaymentReviewTransitionBlockers([]);
    setFuturePaymentReviewHandoff(
      createFutureOrderV2PaymentReviewHandoff(result.candidate),
    );
    const fromStageId = futureStageId;
    navigateToFutureStage("payment");
    if (fromStageId === "shipping") {
      promptOrderFeedbackAfterSuccessfulContinue(fromStageId, "payment");
    }
  };
  useEffect(() => {
    if (futurePaymentReviewRemovalRefreshNonce === 0) return;
    if (futureStageId !== "payment" || futurePaymentReviewConfirmed) return;
    futureOrderV2PreparationRef.current = null;
    futureOrderV2PreparationPrivateCapabilityRef.current = null;
    futureOrderV2PreparationPersonalizedAuthorityRef.current = null;
    futureOrderV2PreparationInFlightRef.current = false;
    futureOrderV2PaymentAttemptRef.current = null;
    futureOrderV2PaymentInFlightRef.current = false;
    const nextResult = buildCurrentFutureOrderCandidateV2();
    if (nextResult.status !== "valid") {
      setFuturePaymentReviewHandoff(null);
      setFuturePaymentReviewTransitionBlockers(nextResult.blockers);
      navigateToFutureStage("shipping", getValidationNavigationTarget());
      return;
    }
    setFuturePaymentReviewTransitionBlockers([]);
    setFuturePaymentReviewHandoff(
      createFutureOrderV2PaymentReviewHandoff(nextResult.candidate),
    );
  }, [futurePaymentReviewRemovalRefreshNonce]);
  const handlePrepareFutureOrderV2 = async (): Promise<FutureOrderV2PaymentReviewHandoff | null> => {
    if (futureOrderV2PreparationInFlightRef.current) return null;
    if (!(await ensureCurrentAppVersion())) return null;
    if (futureOrderV2PreparationInFlightRef.current) return null;
    const capturedPrivateAuthorization = capturePrivateAuthorization();
    if (!isCurrentPrivateAuthorization(capturedPrivateAuthorization)) return null;
    const reviewed = futurePaymentReviewHandoff?.candidate;
    if (!reviewed) return null;
    const reviewedGroupIdentity = isGroupRoleOrderIdentity(reviewed.orderIdentity)
      ? reviewed.orderIdentity
      : null;
    const firebaseUser = firebaseDraftAuth.user || auth.currentUser;
    if (
      !firebaseDraftAuth.resolved ||
      !firebaseUser ||
      firebaseUser.isAnonymous
    ) {
      setFuturePaymentReviewHandoff(
        createFutureOrderV2PaymentReviewHandoff(reviewed, {
          status: "authentication_required",
          message: FUTURE_ORDER_V2_SIGN_IN_TO_PAY_MESSAGE,
        }),
      );
      return null;
    }

    futureOrderV2PreparationInFlightRef.current = true;
    futureOrderV2PreparationPrivateCapabilityRef.current = null;
    futureOrderV2PreparationPersonalizedAuthorityRef.current = null;
    setFuturePaymentReviewHandoff(
      createFutureOrderV2PaymentReviewHandoff(reviewed, {
        status: "preparing",
      }),
    );
    const outcome = await prepareFutureOrderV2Submission({
      reviewed,
      fresh:
        futureOrderV2TestHooks?.buildCurrentCandidate?.() ??
        buildCurrentFutureOrderCandidateV2(),
      identity: { uid: firebaseUser.uid, isAnonymous: firebaseUser.isAnonymous },
      existingAttempt: futureOrderV2PreparationRef.current,
      privateBatchCapabilityFactory:
        createCurrentPrivateBatchPersistenceCapability,
      resolvePersonalizedGroupAuthority: reviewedGroupIdentity
        ? resolveLivePersonalizedGroupAuthority
        : undefined,
      persist: futureOrderV2TestHooks?.persist ?? persistFutureOrderV2,
    });
    // A successful response is not a continuation capability. Private
    // preparation may publish only with its new post-refresh capability;
    // public/ordinary paths retain their existing current-context guard.
    const establishedPrivateCapability =
      outcome.status === "prepared" ? outcome.privateBatchCapability : undefined;
    const preparedAuthority =
      outcome.status === "prepared"
        ? outcome.personalizedGroupAuthority
        : undefined;
    if (
      outcome.status === "prepared" &&
      reviewedGroupIdentity &&
      (!preparedAuthority ||
        resolveLivePersonalizedGroupAuthority(reviewedGroupIdentity).status !==
          preparedAuthority.status ||
        resolveLivePersonalizedGroupAuthority(reviewedGroupIdentity)
          .discoveryLifecycleId !== preparedAuthority.discoveryLifecycleId)
    ) {
      futureOrderV2PreparationInFlightRef.current = false;
      futureOrderV2PreparationRef.current = null;
      futureOrderV2PreparationPrivateCapabilityRef.current = null;
      futureOrderV2PreparationPersonalizedAuthorityRef.current = null;
      setFuturePaymentReviewHandoff(
        createFutureOrderV2PaymentReviewHandoff(reviewed, {
          status: "error",
          message: "The personalized group changed while this order was being prepared.",
        }),
      );
      return null;
    }
    if (
      preparedAuthority?.status === "FINAL_PRIVATE" &&
      (!establishedPrivateCapability || !establishedPrivateCapability.isCurrent())
    ) {
      futureOrderV2PreparationInFlightRef.current = false;
      futureOrderV2PreparationRef.current = null;
      futureOrderV2PreparationPrivateCapabilityRef.current = null;
      futureOrderV2PreparationPersonalizedAuthorityRef.current = null;
      setFuturePaymentReviewHandoff(
        createFutureOrderV2PaymentReviewHandoff(reviewed, {
          status: "error",
          message: "Private Batch authorization changed while this order was being prepared.",
        }),
      );
      return null;
    }
    if (
      !establishedPrivateCapability &&
      !isCurrentPrivateAuthorization(capturedPrivateAuthorization)
    ) {
      futureOrderV2PreparationInFlightRef.current = false;
      return null;
    }
    futureOrderV2PreparationInFlightRef.current = false;
    if (outcome.status === "invalid_current") {
      futureOrderV2PreparationRef.current = null;
      futureOrderV2PreparationPrivateCapabilityRef.current = null;
      futureOrderV2PreparationPersonalizedAuthorityRef.current = null;
      const nextStage =
        outcome.blockers.find((blocker) => blocker.stage !== "payment")?.stage ||
        "shipping";
      setFuturePaymentReviewHandoff(null);
      setFuturePaymentReviewTransitionBlockers(outcome.blockers);
      navigateToFutureStage(nextStage, getValidationNavigationTarget());
      return null;
    }
    if (outcome.status === "review_refresh_required") {
      futureOrderV2PreparationRef.current = null;
      futureOrderV2PreparationPrivateCapabilityRef.current = null;
      futureOrderV2PreparationPersonalizedAuthorityRef.current = null;
      setFuturePaymentReviewTransitionBlockers([]);
      setFuturePaymentReviewHandoff(
        createFutureOrderV2PaymentReviewHandoff(outcome.candidate, {
          status: "review_required",
        }),
      );
      return null;
    }
    if (outcome.status === "authentication_required") {
      setFuturePaymentReviewHandoff(
        createFutureOrderV2PaymentReviewHandoff(reviewed, {
          status: "authentication_required",
          message: FUTURE_ORDER_V2_SIGN_IN_TO_PAY_MESSAGE,
        }),
      );
      return null;
    }
    if (outcome.status === "preparation_invalid") {
      setFuturePaymentReviewHandoff(
        createFutureOrderV2PaymentReviewHandoff(outcome.candidate, {
          status: "error",
          message: "This order could not be prepared safely. Review the highlighted details.",
        }),
      );
      return null;
    }
    futureOrderV2PreparationRef.current = outcome.attempt;
    if (outcome.status === "prepared") {
      futureOrderV2PreparationPrivateCapabilityRef.current =
        outcome.privateBatchCapability ?? null;
      futureOrderV2PreparationPersonalizedAuthorityRef.current =
        outcome.personalizedGroupAuthority ?? null;
      rememberSavedOrderPaymentLink(
        outcome.attempt.orderId,
        linkedSavedOrderIdRef.current,
      );
      void rememberAiTryOnOrderSelection(outcome.attempt.orderId);
      const preparedHandoff = createFutureOrderV2PaymentReviewHandoff(
        outcome.attempt.candidate,
        {
          status: "prepared",
          cartItemId: outcome.attempt.cartItemId,
          orderId: outcome.attempt.orderId,
        },
      );
      setFuturePaymentReviewHandoff(preparedHandoff);
      return preparedHandoff;
    }
    setFuturePaymentReviewHandoff(
      createFutureOrderV2PaymentReviewHandoff(outcome.attempt.candidate, {
        status: "error",
        message:
          outcome.result?.status === "conflict"
            ? "This order ID cannot be prepared safely. Your reviewed order was not replaced."
            : "We could not confirm order preparation. Retry using the same reviewed order.",
      }),
    );
  };
  const handleExecuteFutureOrderV2Payment = async (
    reviewedOverride?: FutureOrderV2PaymentReviewHandoff,
  ) => {
    if (futureOrderV2PaymentInFlightRef.current) return;
    const establishedPrivateCapability =
      futureOrderV2PreparationPrivateCapabilityRef.current;
    const capturedPrivateAuthorization = capturePrivateAuthorization();
    if (
      establishedPrivateCapability
        ? !establishedPrivateCapability.isCurrent()
        : !isCurrentPrivateAuthorization(capturedPrivateAuthorization)
    ) {
      return;
    }
    // Right after a same-click preparation, the rendered state is still stale.
    const reviewed = reviewedOverride ?? futurePaymentReviewHandoff;
    const prepared = futureOrderV2PreparationRef.current;
    if (
      !reviewed ||
      reviewed.preparation.status !== "prepared" ||
      !prepared ||
      reviewed.preparation.orderId !== prepared.orderId ||
      reviewed.preparation.cartItemId !== prepared.cartItemId ||
      reviewed.payment.status === "authorized" ||
      reviewed.payment.status === "confirmed"
    ) {
      return;
    }
    if (!(await ensureCurrentAppVersion())) return;
    if (futureOrderV2PaymentInFlightRef.current) return;
    const preparedGroupIdentity = isGroupRoleOrderIdentity(
      reviewed.candidate.orderIdentity,
    )
      ? reviewed.candidate.orderIdentity
      : null;
    const preparedPersonalizedAuthority =
      futureOrderV2PreparationPersonalizedAuthorityRef.current;
    const hasCurrentPreparedPersonalizedClassification = () =>
      !preparedGroupIdentity ||
      (preparedPersonalizedAuthority !== null &&
        resolveLivePersonalizedGroupAuthority(preparedGroupIdentity).status ===
          preparedPersonalizedAuthority.status &&
        resolveLivePersonalizedGroupAuthority(preparedGroupIdentity)
          .discoveryLifecycleId ===
          preparedPersonalizedAuthority.discoveryLifecycleId);
    if (!hasCurrentPreparedPersonalizedClassification()) {
      futureOrderV2PreparationRef.current = null;
      futureOrderV2PreparationPrivateCapabilityRef.current = null;
      futureOrderV2PreparationPersonalizedAuthorityRef.current = null;
      setFuturePaymentReviewHandoff(
        createFutureOrderV2PaymentReviewHandoff(reviewed.candidate, {
          status: "error",
          message: "The personalized group changed after preparation. Prepare the order again.",
        }),
      );
      return;
    }

    futureOrderV2PaymentInFlightRef.current = true;
    const existingAttempt = futureOrderV2PaymentAttemptRef.current;
    const paymentReference =
      existingAttempt?.orderId === prepared.orderId
        ? existingAttempt.paymentReference
        : `future-v2-payment-${prepared.orderId}`;
    setFuturePaymentReviewHandoff(
      createFutureOrderV2PaymentReviewHandoff(
        reviewed.candidate,
        reviewed.preparation,
        { status: "processing", paymentReference },
      ),
    );
    const outcome = await executeFutureOrderV2Payment({
      prepared,
      existingAttempt,
      validateBeforeAuthorization: () =>
        validatePreparedFutureOrderV2PaymentEligibility({
          prepared,
          liveBatches: storeBatches || [],
        }),
      authorize:
        futureOrderV2TestHooks?.authorizePayment ??
        authorizeFutureOrderV2Payment,
    });
    if (
      (establishedPrivateCapability
        ? !establishedPrivateCapability.isCurrent()
        : !isCurrentPrivateAuthorization(capturedPrivateAuthorization)) ||
      !hasCurrentPreparedPersonalizedClassification()
    ) {
      futureOrderV2PaymentInFlightRef.current = false;
      return;
    }
    futureOrderV2PaymentInFlightRef.current = false;
    if (outcome.status === "invalid") {
      setFuturePaymentReviewHandoff(
        createFutureOrderV2PaymentReviewHandoff(
          reviewed.candidate,
          reviewed.preparation,
          { status: "failed", paymentReference, message: outcome.message },
        ),
      );
      return;
    }
    futureOrderV2PaymentAttemptRef.current = outcome.attempt;
    if (outcome.status === "authorized") {
      await recordFutureOrderV2PaymentForHandoff({
        candidate: reviewed.candidate,
        preparation: reviewed.preparation,
        paymentReference: outcome.attempt.paymentReference,
        providerTransactionReference: outcome.providerTransactionReference,
      });
      return;
    }
    if (outcome.status === "redirecting") {
      setFuturePaymentReviewHandoff(
        createFutureOrderV2PaymentReviewHandoff(
          reviewed.candidate,
          reviewed.preparation,
          {
            status: "redirecting",
            paymentReference: outcome.attempt.paymentReference,
          },
        ),
      );
      return;
    }
    setFuturePaymentReviewHandoff(
      createFutureOrderV2PaymentReviewHandoff(
        reviewed.candidate,
        reviewed.preparation,
        {
          status: "failed",
          paymentReference: outcome.attempt.paymentReference,
          message: outcome.message,
        },
      ),
    );
  };
  const recordFutureOrderV2PaymentForHandoff = async ({
    candidate,
    preparation,
    paymentReference,
    providerTransactionReference,
  }: {
    candidate: FutureOrderV2PaymentReviewHandoff["candidate"];
    preparation: Extract<
      FutureOrderV2PaymentReviewHandoff["preparation"],
      { status: "prepared" }
    >;
    paymentReference: string;
    providerTransactionReference: string;
  }) => {
    if (futureOrderV2PaymentRecordInFlightRef.current) return;
    futureOrderV2PaymentRecordInFlightRef.current = true;
    setFuturePaymentReviewHandoff(
      createFutureOrderV2PaymentReviewHandoff(candidate, preparation, {
        status: "authorized",
        paymentReference,
        providerTransactionReference,
        recording: true,
      }),
    );
    const recordPayment =
      futureOrderV2TestHooks?.recordPayment ?? recordFutureOrderV2Payment;
    const result = await recordPayment({
      orderId: preparation.orderId,
      paymentIntentId: providerTransactionReference,
    });
    futureOrderV2PaymentRecordInFlightRef.current = false;
    setFuturePaymentReviewHandoff((current) => {
      if (
        !current ||
        current.preparation.status !== "prepared" ||
        current.preparation.orderId !== preparation.orderId ||
        current.payment.status !== "authorized" ||
        current.payment.providerTransactionReference !==
          providerTransactionReference
      ) {
        return current;
      }
      return createFutureOrderV2PaymentReviewHandoff(
        current.candidate,
        current.preparation,
        result.status === "recorded"
          ? {
              status: "confirmed",
              paymentReference,
              providerTransactionReference,
              amountCents: result.record.amountCents,
              recordedAt: result.record.recordedAt,
            }
          : {
              status: "authorized",
              paymentReference,
              providerTransactionReference,
              recordError: result.message,
            },
      );
    });
      if (result.status === "recorded") {
        useAppStore.getState().dropPaidFutureOrderV2CartCandidate(candidate);
        // This handoff paid the active Studio order, so its own link (or the
        // link recorded when this order id was prepared) is the one to remove.
        const paidSavedOrderId =
          takeSavedOrderPaymentLink(preparation.orderId) ||
          linkedSavedOrderIdRef.current;
        linkedSavedOrderIdRef.current = null;
        retireCurrentStudioDraft({ removeSavedOrderId: paidSavedOrderId });
      }
  };
  const retireCurrentStudioDraft = (
    options: { removeSavedOrderId?: string | null } = {},
  ) => {
    clearAiTryOnSessionMemory();
    linkedSavedOrderIdRef.current = null;
    const repository =
      futureDraftRepository ??
      createFirebaseAuthenticatedFutureDraftRepository({
        customer: currentUser,
        authResolved: firebaseDraftAuth.resolved,
        firebaseUser: firebaseDraftAuth.user,
      });
    void retireStudioFutureDesignDraft({
      repository,
      expectedRevision: cloudFutureDraftRevisionRef.current,
      removeSavedOrderId: options.removeSavedOrderId ?? null,
    });
  };
  // Guests must sign in before PAY. Return to Design Studio afterwards: the
  // guest draft transfers to the account and reopens at Delivery & Pickup,
  // where Review Order leads straight back to PAY.
  const handleSignInToPayFutureOrderV2 = () => {
    const store = useAppStore.getState();
    // A stale cart checkout intent would send the customer to Home instead.
    if (store.checkoutIntent) store.setCheckoutIntent(false);
    store.setPendingRedirect("design");
    store.setActiveTab("login");
    setNotification({
      message: "Sign in or create an account to pay this order. Your order is saved.",
      type: "info",
    });
  };
  const handlePayFutureOrderV2 = async () => {
    if (communityBatchChecking) return;
    if (communityBatchClosed) {
      setNotification({
        message: COMMUNITY_BATCH_CLOSED_MESSAGE,
        type: "info",
      });
      return;
    }
    if (futureOrderV2PayInFlightRef.current) return;
    futureOrderV2PayInFlightRef.current = true;
    try {
      const current = futurePaymentReviewHandoff;
      const prepared =
        current?.preparation.status === "prepared"
          ? current
          : await handlePrepareFutureOrderV2();
      // A reused prepared order still carries the latest previews (M3).
      if (prepared && prepared === current && current.preparation.status === "prepared") {
        await rememberAiTryOnOrderSelection(current.preparation.orderId).catch(() => undefined);
      }
      if (prepared) await handleExecuteFutureOrderV2Payment(prepared);
    } finally {
      futureOrderV2PayInFlightRef.current = false;
    }
  };
  const handleParkFutureOrderV2InCart = async () => {
    const candidate = futurePaymentReviewHandoff?.candidate;
    if (!candidate || candidate.schemaVersion !== 2) return;
    if (communityBatchChecking) return;
    if (
      communityBatchClosed ||
      candidate.orderIdentity?.orderType === "Community"
    ) {
      const admission = communityBatchClosed
        ? { accepted: false, message: COMMUNITY_BATCH_CLOSED_MESSAGE }
        : await requestFutureOrderCartAdmission(candidate.orderIdentity);
      if (!admission.accepted) {
        setNotification({
          message: admission.message || COMMUNITY_BATCH_CLOSED_MESSAGE,
          type: "info",
        });
        return;
      }
    }
    const linkedSavedOrderId = linkedSavedOrderIdRef.current;
    if (linkedSavedOrderId) {
      rememberSavedOrderCartLink(
        getFutureOrderV2CandidateFingerprint(candidate),
        linkedSavedOrderId,
      );
    }
    const status = useAppStore.getState().parkFutureOrderV2Candidate(candidate);
    if (status === "blocked") {
      setNotification({
        message:
          "This order is not ready to add to the cart. Finish review first.",
        type: "info",
      });
      return;
    }
    setFutureOrderV2AddToCartStatus(status);
    setNotification({
      message:
        status === "already_present"
          ? "This complete order is already in your tailoring cart."
          : "Complete order added to your tailoring cart. You can still pay now.",
      type: "success",
    });
  };
  const handleStartAnotherOrderAfterCartPark = () => {
    retireCurrentStudioDraft();
    useAppStore.getState().setActiveTab("home");
    setNotification({
      message:
        "Your bagged order is saved in the cart. You can start a new design.",
      type: "info",
    });
  };
  const canCancelFutureOrderDraft =
    futurePaymentReviewHandoff?.payment.status !== "confirmed";
  const handleRequestCancelFutureOrder = () => {
    if (!canCancelFutureOrderDraft) return;
    setFutureOrderCancelDialogOpen(true);
  };
  const handleConfirmCancelFutureOrder = () => {
    if (!canCancelFutureOrderDraft) return;
    setFutureOrderCancelConfirming(true);
    clearSummaryEditReturnLease();
    setSummaryFabricChangePending(null);
    invalidateFutureGarmentRemovalRetention();
    retireCurrentStudioDraft();
    setFutureOrderCancelDialogOpen(false);
    setFutureOrderCancelConfirming(false);
    useAppStore.getState().setActiveTab("home");
    setNotification({
      message: "Order cancelled. You can start a new design when ready.",
      type: "info",
    });
  };
  const handleRetryFutureOrderV2PaymentRecord = async () => {
    const reviewed = futurePaymentReviewHandoff;
    if (
      !reviewed ||
      reviewed.preparation.status !== "prepared" ||
      reviewed.payment.status !== "authorized" ||
      reviewed.payment.recording
    ) {
      return;
    }
    await recordFutureOrderV2PaymentForHandoff({
      candidate: reviewed.candidate,
      preparation: reviewed.preparation,
      paymentReference: reviewed.payment.paymentReference,
      providerTransactionReference: reviewed.payment.providerTransactionReference,
    });
  };
  useEffect(() => {
    let cancelled = false;
    const resumeIdealReturn = async () => {
      if (typeof window === "undefined") return;
      const search = window.location.search;
      if (!search.includes("future_order_v2_stripe_return=1")) return;

      const configResponse = await fetch("/api/future-order-v2/payment-intent");
      const configPayload = await readFutureOrderV2JsonBody(configResponse);
      const publishableKey =
        configResponse.ok &&
        configPayload &&
        typeof configPayload === "object" &&
        "publishableKey" in configPayload &&
        typeof configPayload.publishableKey === "string"
          ? configPayload.publishableKey
          : "";
      if (!publishableKey.startsWith("pk_test_")) return;
      const stripe = await loadStripe(publishableKey);
      if (!stripe || cancelled) return;

      const result = await resumeFutureOrderV2StripeReturn({
        search,
        retrievePaymentIntent: async (clientSecret) => {
          const retrieved = await stripe.retrievePaymentIntent(clientSecret);
          const paymentIntent = retrieved.paymentIntent;
          return paymentIntent
            ? { id: paymentIntent.id, status: paymentIntent.status }
            : null;
        },
        record: (input) =>
          (futureOrderV2TestHooks?.recordPayment ?? recordFutureOrderV2Payment)(
            input,
          ),
      });
      if (cancelled || result.status === "ignored") return;
      if (result.status === "recorded") {
        void retireStudioFutureDesignDraft({
          ...(futureDraftRepository
            ? { repository: futureDraftRepository }
            : {}),
          expectedRevision: cloudFutureDraftRevisionRef.current,
          removeSavedOrderId: takeSavedOrderPaymentLink(result.orderId),
        });
      }

      // Bank redirect reloads the app; open the order on the dashboard.
      if (result.orderId) stashFutureOrderV2OpenOrderId(result.orderId);
      useAppStore.getState().setActiveTab("dashboard");
    };
    void resumeIdealReturn();
    return () => {
      cancelled = true;
    };
  }, [futureOrderV2TestHooks?.recordPayment]);
  useEffect(() => {
    // Hosted Pix Checkout return; same dashboard landing as the bank redirect.
    if (typeof window === "undefined") return;
    if (!window.location.search.includes("future_order_v2_pix_return=")) return;
    void (async () => {
      const result = await resumeFutureOrderV2PixReturn({
        search: window.location.search,
        verify: verifyFutureOrderV2PixCheckout,
      });
      if (result.status === "ignored") return;
      if (result.status === "recorded") {
        void retireStudioFutureDesignDraft({
          ...(futureDraftRepository ? { repository: futureDraftRepository } : {}),
          expectedRevision: cloudFutureDraftRevisionRef.current,
          removeSavedOrderId: takeSavedOrderPaymentLink(result.orderId),
        });
      }
      stashFutureOrderV2OpenOrderId(result.orderId);
      useAppStore.getState().setActiveTab("dashboard");
    })();
  }, []);
  useEffect(() => {
    futureOrderV2TestHooks?.onActions?.({
      seedPaymentReview: (handoff) => {
        futureOrderV2PreparationRef.current = null;
        futureOrderV2PreparationPrivateCapabilityRef.current = null;
        futureOrderV2PreparationPersonalizedAuthorityRef.current = null;
        futureOrderV2PaymentAttemptRef.current = null;
        setFuturePaymentReviewHandoff(handoff);
        setFutureStageId("payment");
      },
      prepare: async () => {
        await handlePrepareFutureOrderV2();
      },
      executePayment: () => handleExecuteFutureOrderV2Payment(),
      pay: handlePayFutureOrderV2,
    });
  }, [
    futureOrderV2TestHooks,
    handlePrepareFutureOrderV2,
    handleExecuteFutureOrderV2Payment,
    handlePayFutureOrderV2,
  ]);
  const handleLiveOrderSummaryEdit = (
    stage: DesignStudioStageId,
    options?: { focusAdditionalGarmentKey?: string | null },
  ) => {
    // The persistent Summary remains visible while the Custom Details steps
    // are mounted. During
    // hydration, its Edit can fire before the historical-unlock effect catches
    // up; the already mounted stage is safe to target in that case.
    if (!liveOrderSummaryUnlockedStages.has(stage)) return;
    // A live summary Edit is a jump, not a return-lease Continue (M2).
    clearSummaryEditReturnLease();
    if (stage === "garment_type") {
      navigateToFutureStage("garment_type");
      return;
    }
    if (stage === "fabric") {
      handleOpenDormantFabricStage();
      return;
    }
    if (stage === "design_style") {
      handleOpenDormantDesignStyleStage();
      return;
    }
    if (stage === "custom_details") {
      handleOpenDormantCustomDetailsStage(
        getOrderSummaryNavigationTarget({
          focusAdditionalGarmentKey: options?.focusAdditionalGarmentKey,
        }),
      );
      return;
    }
    if (stage === "personalized_additions") {
      if (options) {
        setFutureCustomDetailsFocusGarmentKey(
          options.focusAdditionalGarmentKey || null,
        );
        futureAdditionalGarmentNavigationRequestIdRef.current += 1;
        setFutureAdditionalGarmentNavigationRequestId(
          futureAdditionalGarmentNavigationRequestIdRef.current,
        );
      }
      handleOpenDormantPersonalizedAdditionsStage(
        getOrderSummaryNavigationTarget({
          focusAdditionalGarmentKey: options?.focusAdditionalGarmentKey,
        }),
      );
      return;
    }
    if (stage === "measurement") {
      handleOpenDormantMeasurementStage();
      return;
    }
    if (stage === "try_on") {
      handleOpenDormantAiTryOnStage();
      return;
    }
    if (stage === "summary") {
      handleOpenDormantSummaryStage();
      return;
    }
    if (stage === "shipping") {
      handleOpenDormantShippingStage();
    }
  };
  const handleRefreshDormantShippingQuote = () => {
    setFutureShippingState(
      refreshFutureShippingQuote({
        state: futureShippingResolution.state,
        garmentCount: futureGarmentPieceCount,
        selectedDesignPrice: futureSelectedDesignPrice,
        defaultPickupLocation: futureDefaultPickupLocation,
      }).state,
    );
  };
  const handleRetryDormantAiTryOn = () => {
    setFutureAiTryOnWorkflow((current) => {
      const transition = transitionAiTryOnWorkflow({
        state: current,
        event: { type: "retry" },
        skipAllowed: true,
      });
      return transition.ok
        ? reconcileAiTryOnWorkflow({
            state: transition.state,
            currentInputFingerprint: futureAiTryOnInputFingerprint,
            policy: { gatewayAvailable: aiTryOnGatewayAvailable, skipAllowed: true },
          })
        : current;
    });
  };
  /** A wearer's preview completes the order-level Try-on (opaque reference only). */
  const handleAiTryOnPreviewCreated = ({
    wearerId,
    resultReference,
    inputFingerprint,
  }: {
    wearerId: string;
    resultReference: AiTryOnVerifiedPrivateResultReference;
    inputFingerprint: string;
  }) => {
    // The request may end long after Generate (background): read the
    // design as it is now, and skip a preview of a design since changed.
    const target = aiTryOnPreviewTargets(aiTryOnWearerTargetsRef.current).find((entry) => entry.wearerId === wearerId);
    if (!target || !aiTryOnPreviewFingerprintIsCurrent(target, inputFingerprint)) return;
    setFutureAiTryOnWorkflow((current) =>
      recordAiTryOnPreviewCompletion({
        state: current,
        currentInputFingerprint: futureAiTryOnInputFingerprintRef.current,
        resultReference,
      }),
    );
  };
  /** Where "View preview" came from, for the "Back to <step>" link. */
  const [aiTryOnReturnTo, setAiTryOnReturnTo] = useState<{
    stage: DesignStudioStageId;
    scrollY: number;
  } | null>(null);
  const openAiTryOnForWearer = (wearerId: string) => {
    aiTryOnBackgroundJobs.requestFocus(wearerId);
    if (futureStageId !== "try_on") {
      setAiTryOnReturnTo({
        stage: futureStageId,
        scrollY: typeof window !== "undefined" ? window.scrollY : 0,
      });
      navigateToFutureStage("try_on");
    }
  };
  // Summary (Step 8) and Review & Payment (Step 10), before payment: the
  // wearers' stored previews, read fresh from the server on entering either
  // step (and again when a background preview finishes), so a preview
  // deleted on AI Try-on never shows here. Images come from the finished
  // job in memory when it has one, otherwise from the owner-only route.
  /** The stored-preview list has been read from the server in this visit. */
  const aiTryOnOrderPreviewSummariesLoadedRef = useRef(false);
  const [aiTryOnOrderPreviewSummaries, setAiTryOnOrderPreviewSummaries] = useState<
    AiTryOnOrderPreviewSummary[]
  >([]);
  const futurePaymentReviewConfirmed = Boolean(
    futurePaymentReviewHandoff &&
      "payment" in futurePaymentReviewHandoff &&
      (futurePaymentReviewHandoff as { payment?: { status?: string } | null }).payment?.status ===
        "confirmed",
  );
  const aiTryOnFinishedPreviewKey = aiTryOnScopedJobs
    .filter((job) => job.status === "completed" && job.storedPreviewId)
    .map((job) => job.storedPreviewId)
    .sort()
    .join(",");
  // The gateway is known to be on (AI Try-on was opened in this visit), or
  // the draft records a preview (also after a reload straight onto Summary).
  // Production with try-on off has neither, so it sends no request.
  // A guest's saved session token also counts (deep check L2): after a
  // reload straight onto Summary the gateway is unknown, and the workflow
  // may say "skipped" even though previews were made and stored.
  // Restore the guest's saved token (local only, no request) when the visit
  // starts on Summary or Review instead of passing through AI Try-on.
  useEffect(() => {
    if (!guestDraftHydrated) return;
    if (futureStageId !== "summary" && futureStageId !== "payment") return;
    if (aiTryOnCredentials.sessionToken || futureDraftIdentityKey.startsWith("authenticated:")) return;
    const stored = aiTryOnCredentialsForIdentity(futureDraftIdentityKey);
    if (stored.sessionToken) setAiTryOnCredentials(stored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guestDraftHydrated, futureStageId, futureDraftIdentityKey]);
  const aiTryOnOrderPreviewStageActive =
    (futureStageId === "summary" || futureStageId === "payment") &&
    (aiTryOnGatewayAvailable === true ||
      futureAiTryOnWorkflow.status === "completed" ||
      futureAiTryOnWorkflow.status === "stale" ||
      Boolean(aiTryOnCredentials.sessionToken)) &&
    !futurePaymentReviewConfirmed;
  useEffect(() => {
    if (!guestDraftHydrated) return;
    if (futureDraftIdentity.status !== "guest" && futureDraftIdentity.status !== "authenticated") return;
    setAiTryOnCredentials(aiTryOnCredentialsForIdentity(futureDraftIdentityKey));
    setAiTryOnOwnerCredentialsReady(true);
  }, [guestDraftHydrated, futureDraftIdentity.status, futureDraftIdentityKey]);
  useEffect(() => {
    if (!aiTryOnOrderPreviewStageActive || !aiTryOnOwnerCredentialsReady) return;
    let cancelled = false;
    void fetchAiTryOnAvailability({ credentials: aiTryOnCredentials }).then((availability) => {
      if (cancelled) return;
      aiTryOnOrderPreviewSummariesLoadedRef.current = true;
      // Also when generation is off or capped: stored previews stay listed.
      setAiTryOnOrderPreviewSummaries(availability.storedPreviews ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, [aiTryOnOrderPreviewStageActive, aiTryOnOwnerCredentialsReady, futureStageId, aiTryOnCredentials, aiTryOnFinishedPreviewKey]);
  const aiTryOnOrderPreviewImagesRef = useRef(new Map<string, { mimeType: string; data: string }>());
  const aiTryOnScopedJobsRef = useRef(aiTryOnScopedJobs);
  aiTryOnScopedJobsRef.current = aiTryOnScopedJobs;
  const loadAiTryOnOrderPreviewImage = useCallback(
    async (previewId: string) => {
      const cached = aiTryOnOrderPreviewImagesRef.current.get(previewId);
      if (cached) return cached;
      const galleryItem = aiTryOnSessionGallery.items.find(
        (entry) =>
          (entry.storedPreviewId && entry.storedPreviewId === previewId) ||
          entry.id === previewId,
      );
      if (galleryItem?.data) {
        const result = { mimeType: galleryItem.mimeType, data: galleryItem.data };
        aiTryOnOrderPreviewImagesRef.current.set(previewId, result);
        return result;
      }
      const job = aiTryOnScopedJobsRef.current.find(
        (entry) => entry.storedPreviewId === previewId && entry.preview,
      );
      const image =
        job?.preview ?? (await fetchStoredAiTryOnPreview({ credentials: aiTryOnCredentials, previewId }));
      if (image) aiTryOnOrderPreviewImagesRef.current.set(previewId, image);
      return image;
    },
    [aiTryOnCredentials, aiTryOnSessionGallery.items],
  );
  const aiTryOnOrderPreviewEntries = aiTryOnOrderPreviewStageActive
    ? selectAiTryOnOrderPreviews(aiTryOnPreviewTargets(aiTryOnWearerTargets), aiTryOnOrderPreviewSummaries)
    : [];
  const aiTryOnOrderPreviewsNode =
    aiTryOnOrderPreviewEntries.length > 0 ? (
      <AiTryOnOrderPreviewThumbnails
        entries={aiTryOnOrderPreviewEntries}
        loadImage={loadAiTryOnOrderPreviewImage}
        onMakeNew={openAiTryOnForWearer}
        notice={futureStageId === "payment" ? AI_TRY_ON_ORDER_IMAGE_COPY.savedWithOrderNotice : undefined}
        fullCardWidth={futureStageId === "summary"}
      />
    ) : null;
  // Order prepared: the current previews go with it at payment (PR 2). Out-
  // of-date previews are never sent. Fire and forget: never blocks payment.
  function buildAiTryOnOrderSelections() {
    return aiTryOnOrderPreviewEntries.flatMap((entry) => {
      if (entry.kind !== "fresh" || !entry.inputFingerprint) return [];
      return [
        {
          wearerKey: entry.wearerId,
          previewId: entry.previewId,
          inputFingerprint: entry.inputFingerprint,
          label: entry.label,
        },
      ];
    });
  }
  async function rememberAiTryOnOrderSelection(orderId: string) {
    const selections = buildAiTryOnOrderSelections();
    if (selections.length === 0) return;
    const key = `${orderId}|${JSON.stringify(selections)}`;
    if (lastAiTryOnOrderSelectionRef.current === key) return;
    lastAiTryOnOrderSelectionRef.current = key;
    await saveAiTryOnOrderSelection({ credentials: aiTryOnCredentials, orderId, selections });
  }
  // Deep check M3: the previews that go with the order are the latest ones.
  // While an order is prepared and not yet paid, a changed list (a new
  // preview made after preparing, one deleted or gone out of date) is sent
  // again. An empty list is sent only once the server list has been read,
  // so a reload never clears a valid selection before it loads.
  const lastAiTryOnOrderSelectionRef = useRef<string | null>(null);
  const preparedAiTryOnOrderId =
    futurePaymentReviewHandoff?.preparation.status === "prepared" && !futurePaymentReviewConfirmed
      ? futurePaymentReviewHandoff.preparation.orderId
      : null;
  const latestAiTryOnOrderSelections = aiTryOnOrderPreviewStageActive ? buildAiTryOnOrderSelections() : null;
  const latestAiTryOnOrderSelectionKey =
    preparedAiTryOnOrderId && latestAiTryOnOrderSelections
      ? `${preparedAiTryOnOrderId}|${JSON.stringify(latestAiTryOnOrderSelections)}`
      : null;
  useEffect(() => {
    if (!preparedAiTryOnOrderId || !latestAiTryOnOrderSelections || !latestAiTryOnOrderSelectionKey) return;
    if (lastAiTryOnOrderSelectionRef.current === latestAiTryOnOrderSelectionKey) return;
    if (latestAiTryOnOrderSelections.length === 0 && !aiTryOnOrderPreviewSummariesLoadedRef.current) return;
    if (latestAiTryOnOrderSelections.length === 0 && lastAiTryOnOrderSelectionRef.current === null) return;
    lastAiTryOnOrderSelectionRef.current = latestAiTryOnOrderSelectionKey;
    void saveAiTryOnOrderSelection({
      credentials: aiTryOnCredentials,
      orderId: preparedAiTryOnOrderId,
      selections: latestAiTryOnOrderSelections,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestAiTryOnOrderSelectionKey]);
  const handleAiTryOnBack = () => {
    const returnTo = aiTryOnReturnTo;
    if (!returnTo) return;
    setAiTryOnReturnTo(null);
    pendingResumeScrollYRef.current = returnTo.scrollY;
    navigateToFutureStage(returnTo.stage);
  };
  // The link belongs to one trip to AI Try-on.
  useEffect(() => {
    if (futureStageId !== "try_on") setAiTryOnReturnTo(null);
  }, [futureStageId]);
  const handleSkipDormantAiTryOn = () => {
    const transition = transitionAiTryOnWorkflow({
      state: futureAiTryOnWorkflow,
      event: { type: "skip", whileGenerating: aiTryOnGenerating },
      skipAllowed: true,
    });
    if (!transition.ok) return;
    setFutureAiTryOnWorkflow(transition.state);
    navigateToFutureStage("summary");
  };
  const handleFutureMeasurementRouteChange = (route: MeasurementMethodId) => {
    if (futureMeasurementHydrationInvalid) return;
    if (route === "critical_risk" && !futureMeasurementPlan.criticalRiskSupported) {
      return;
    }
    const currentWearerId = activeWearerIdRef.current || activeWearer?.wearerId;
    if (!currentWearerId) return;
    commitWearerMeasurement(currentWearerId, (current) =>
      setFutureMeasurementRoute(
        currentWearerId === activeWearer?.wearerId
          ? reconciledFutureMeasurementState
          : current,
        route,
      ),
    );
  };
  const updateFutureScopedCustomDetails = (
    update: (current: DesignSelections) => DesignSelections,
  ) => {
    setDesignSelections((current) => {
      const proposed = update(current);
      const reconciliation = reconcileGarmentScopedCustomDetails({
        garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
        additionalGarments: futureAdditionalGarments,
        additionalGarmentConstructions:
          futureAdditionalConstructionReconciliation.state,
        style: futureDesignStyleSelection.selectedStyle,
        catalogInspection: futureCatalogInspection,
        existingState: proposed.garmentScopedCustomDetails,
      });
      const personalizedInputs = reconcileGarmentScopedPersonalizedInputs({
        reconciliation,
        catalogInspection: futureCatalogInspection,
        existingInputs: proposed.garmentScopedCustomDetailInputs,
      });
      return {
        ...proposed,
        garmentScopedCustomDetails: reconciliation.state,
        garmentScopedCustomDetailInputs: personalizedInputs.state,
      };
    });
  };
  const handleFutureSingleCustomDetailSelect = (
    garmentKey: string,
    selectionGroup: CustomDetailSelectionGroup,
    optionId: string,
  ) => {
    updateFutureScopedCustomDetails((current) => ({
      ...current,
      garmentScopedCustomDetails: setGarmentScopedCustomDetailSelection(
        current.garmentScopedCustomDetails || {
          schemaVersion: 1,
          selectionsByGarmentKey: {},
          snapshotsByGarmentKey: {},
        },
        garmentKey,
        selectionGroup,
        optionId,
      ),
    }));
  };
  const handleFutureCustomDetailClear = (
    garmentKey: string,
    selectionGroup: CustomDetailSelectionGroup,
  ) => {
    updateFutureScopedCustomDetails((current) => ({
      ...current,
      garmentScopedCustomDetails: clearGarmentScopedCustomDetailSelection(
        current.garmentScopedCustomDetails || {
          schemaVersion: 1,
          selectionsByGarmentKey: {},
          snapshotsByGarmentKey: {},
        },
        garmentKey,
        selectionGroup,
      ),
    }));
  };
  const handleFutureConstructionSelect = (
    parentGarmentKey: string,
    garmentType: CanonicalPhysicalGarmentType,
    selectionGroup: CustomDetailSelectionGroup,
    optionId: string,
  ) => {
    const isMainGarment = parentGarmentKey.startsWith("base:");
    // Main garment constructions stay stored under the Step 1 card (the key's type).
    const stepOneGarmentType =
      parseBaseGarmentTypeFromKey(parentGarmentKey) ?? garmentType;
    const currentResolution = isMainGarment
      ? getBaseConstructionForGarmentKey(garmentTypeSelection, parentGarmentKey)
      : designSelections.additionalGarmentConstructions?.byGarmentKey[
          parentGarmentKey
        ];
    if (!currentResolution) return;
    const selected = selectGarmentConstructionOption({
      resolution: currentResolution,
      selectionGroup,
      optionId,
      normalizedCustomDetailCatalog: normalizedGarmentTypeCatalog,
    });
    if (selected.status !== "selected") return;

    // Picking the other length's option switches the garment type in the order (Standard Shirt
    // <-> Long Shirt, etc.). The garment keeps its key, so its custom details, measurements,
    // design style and links stay attached; its type, price and fabric size follow the option.
    const lengthSwitch = planGarmentLengthSwitch({
      parentGarmentKey,
      currentGarmentType: garmentType,
      selectionGroup,
      optionId,
      fabricAllocationState,
      fabrics,
    });
    if (lengthSwitch.status === "needs_fabric") {
      // Keep the previous option until the customer picks a fabric for the bigger garment.
      setFutureLengthSwitchFabricPicker({
        parentGarmentKey,
        isMainGarment,
        stepOneGarmentType,
        selectionGroup,
        optionId,
        resolution: selected.resolution,
        plan: lengthSwitch,
        errorMessage: null,
      });
      return;
    }
    applyFutureConstructionSelection({
      parentGarmentKey,
      isMainGarment,
      stepOneGarmentType,
      resolution: selected.resolution,
      toGarmentType:
        lengthSwitch.status === "switch" ? lengthSwitch.toGarmentType : null,
      fabricAllocationState:
        lengthSwitch.status === "switch"
          ? lengthSwitch.fabricAllocationState
          : null,
    });
  };
  const applyFutureConstructionSelection = ({
    parentGarmentKey,
    isMainGarment,
    stepOneGarmentType: _stepOneGarmentType,
    resolution,
    toGarmentType,
    fabricAllocationState: nextFabricAllocationState,
  }: {
    parentGarmentKey: string;
    isMainGarment: boolean;
    stepOneGarmentType: CanonicalPhysicalGarmentType;
    resolution: GarmentConstructionPricingResolution;
    /** Set when the option switches the garment to the other length. */
    toGarmentType: CanonicalPhysicalGarmentType | null;
    fabricAllocationState: FabricAllocationState | null;
  }) => {
    if (nextFabricAllocationState) {
      // Same update as the construction, so reconciliation never sees a fabric assignment whose
      // size disagrees with the garment.
      setFabricAllocationState(nextFabricAllocationState);
    }
    if (isMainGarment) {
      setGarmentTypeSelection((current) =>
        updateStep1BaseConstructionForGarmentKey({
          currentSelection: current,
          garmentKey: parentGarmentKey,
          resolution,
          normalizedCustomDetailCatalog: normalizedGarmentTypeCatalog,
        }).selection,
      );
      return;
    }
    const nextResolution = toGarmentType
      ? { ...resolution, garmentType: toGarmentType }
      : resolution;
    setDesignSelections((current) => {
      const state =
        current.additionalGarmentConstructions ||
        createEmptyAdditionalGarmentConstructionState();
      if (!state.byGarmentKey[parentGarmentKey]) return current;
      return {
        ...current,
        additionalGarmentConstructions: {
          ...state,
          byGarmentKey: {
            ...state.byGarmentKey,
            // An added garment carries the garment type it now is.
            [parentGarmentKey]: nextResolution,
          },
        },
      };
    });
  };
  // The order as it will be once the waiting length switch applies (for the fabric picker).
  const futureLengthSwitchFabricPreview = futureLengthSwitchFabricPicker
    ? {
        garmentTypeSelection: futureLengthSwitchFabricPicker.isMainGarment
          ? updateStep1BaseConstructionForGarmentKey({
              currentSelection: effectiveJourneyGarmentTypeSelection,
              garmentKey: futureLengthSwitchFabricPicker.parentGarmentKey,
              resolution: futureLengthSwitchFabricPicker.resolution,
              normalizedCustomDetailCatalog: normalizedGarmentTypeCatalog,
            }).selection
          : effectiveJourneyGarmentTypeSelection,
        requiredPhysicalOccurrences: previewLengthSwitchedOccurrences(
          authoritativePhysicalOccurrencesForDomain,
          futureLengthSwitchFabricPicker.parentGarmentKey,
          futureLengthSwitchFabricPicker.plan.toGarmentType,
        ),
      }
    : null;
  useEffect(() => {
    // Leaving Step 4 closes a waiting fabric picker; the previous option stays.
    if (futureStageId !== "custom_details") setFutureLengthSwitchFabricPicker(null);
  }, [futureStageId]);
  const handleFutureLengthSwitchFabricChoice = (
    choice: LengthSwitchFabricChoice,
  ) => {
    const picker = futureLengthSwitchFabricPicker;
    if (!picker || !futureLengthSwitchFabricPreview) return;
    // The picker was opened on the fabric state it shows; refuse a pick on a stale order.
    const current = planGarmentLengthSwitch({
      parentGarmentKey: picker.parentGarmentKey,
      currentGarmentType: picker.plan.fromGarmentType,
      selectionGroup: picker.selectionGroup,
      optionId: picker.optionId,
      fabricAllocationState,
      fabrics,
    });
    if (current.status !== "needs_fabric") {
      setFutureLengthSwitchFabricPicker(null);
      return;
    }
    const placement = placeLengthSwitchedGarmentOnFabric({
      plan: current,
      parentGarmentKey: picker.parentGarmentKey,
      garmentTypeSelection: futureLengthSwitchFabricPreview.garmentTypeSelection,
      requiredPhysicalOccurrences:
        futureLengthSwitchFabricPreview.requiredPhysicalOccurrences,
      fabrics,
      choice,
    });
    if (placement.status !== "assigned") {
      setFutureLengthSwitchFabricPicker({
        ...picker,
        errorMessage: placement.reason,
      });
      return;
    }
    setFutureLengthSwitchFabricPicker(null);
    applyFutureConstructionSelection({
      parentGarmentKey: picker.parentGarmentKey,
      isMainGarment: picker.isMainGarment,
      stepOneGarmentType: picker.stepOneGarmentType,
      resolution: picker.resolution,
      toGarmentType: current.toGarmentType,
      fabricAllocationState: placement.fabricAllocationState,
    });
  };
  const handleFutureMultiCustomDetailToggle = (
    garmentKey: string,
    selectionGroup: CustomDetailSelectionGroup,
    optionId: string,
  ) => {
    updateFutureScopedCustomDetails((current) => {
      const state = current.garmentScopedCustomDetails || {
        schemaVersion: 1 as const,
        selectionsByGarmentKey: {},
        snapshotsByGarmentKey: {},
      };
      const selection = getGarmentScopedCustomDetailSelection(
        state,
        garmentKey,
        selectionGroup,
      );
      const selectedIds = Array.isArray(selection)
        ? selection
        : selection
          ? [selection]
          : [];
      const nextSelection = selectedIds.includes(optionId)
        ? selectedIds.filter((id) => id !== optionId)
        : [...selectedIds, optionId];
      return {
        ...current,
        garmentScopedCustomDetails: setGarmentScopedCustomDetailSelection(
          state,
          garmentKey,
          selectionGroup,
          nextSelection,
        ),
      };
    });
  };
  const handleFuturePersonalizedTextChange = (
    garmentKey: string,
    selectionGroup: CustomDetailSelectionGroup,
    optionId: string,
    text: string,
  ) => {
    updateFutureScopedCustomDetails((current) => {
      const updated = setGarmentScopedCustomDetailText({
        state: current.garmentScopedCustomDetailInputs || {
          schemaVersion: 1,
          textByGarmentKey: {},
        },
        garmentKey,
        selectionGroup,
        optionId,
        text,
      });
      return {
        ...current,
        garmentScopedCustomDetailInputs: updated.state,
      };
    });
  };
  const futureDecorativeParentGarmentKeys = useMemo(() => {
    const seen = new Set<string>();
    const parents: { garmentKey: string; garmentType: FabricGarmentType }[] = [];
    futureScopedCustomDetailsReconciliation.subjects.forEach((subject) => {
      if (seen.has(subject.parentGarmentKey)) return;
      seen.add(subject.parentGarmentKey);
      parents.push({
        garmentKey: subject.parentGarmentKey,
        garmentType: subject.parentGarmentType,
      });
    });
    return orderByCustomerSelectableGarmentType(
      parents,
      (parent) => parent.garmentType,
    ).map((parent) => parent.garmentKey);
  }, [futureScopedCustomDetailsReconciliation.subjects]);
  useEffect(() => {
    if (futureDecorativeParentGarmentKeys.length === 0) return;
    setDesignSelections((current) => {
      if (hasGarmentScopedDecorativeFeatureSelections(current)) return current;
      if (!(current.decorativeFeatures || []).length) return current;
      return expandLegacyDecorativeFeaturesOntoGarments(
        current,
        futureDecorativeParentGarmentKeys,
      );
    });
  }, [futureDecorativeParentGarmentKeys]);
  const handleFutureDecorativeFeatureEnable = (feature: DecorativeFeature) => {
    setDesignSelections((current) => {
      const seeded = expandLegacyDecorativeFeaturesOntoGarments(
        current,
        futureDecorativeParentGarmentKeys,
      );
      if (getGarmentKeysForDecorativeFeature(seeded, feature).length > 0) {
        return seeded;
      }
      if (futureDecorativeParentGarmentKeys.length !== 1) {
        return seeded;
      }
      const assigned = setDecorativeFeatureGarmentAssignment(
        seeded,
        feature,
        futureDecorativeParentGarmentKeys[0],
        true,
      );
      if (feature !== "Name Monogram") return assigned;
      return prefillMonogramTextForGarment(
        assigned,
        futureDecorativeParentGarmentKeys[0],
        futureDecorativeParentGarmentKeys,
      );
    });
  };
  const handleFutureDecorativeFeatureDisable = (feature: DecorativeFeature) => {
    setDesignSelections((current) => {
      const seeded = expandLegacyDecorativeFeaturesOntoGarments(
        current,
        futureDecorativeParentGarmentKeys,
      );
      return clearDecorativeFeatureAcrossGarments(seeded, feature);
    });
  };
  const handleFutureDecorativeFeatureGarmentAssign = (
    feature: DecorativeFeature,
    garmentKey: string,
    assigned: boolean,
  ) => {
    setDesignSelections((current) => {
      const seeded = expandLegacyDecorativeFeaturesOntoGarments(
        current,
        futureDecorativeParentGarmentKeys,
      );
      const next = setDecorativeFeatureGarmentAssignment(
        seeded,
        feature,
        garmentKey,
        assigned,
      );
      if (!assigned || feature !== "Name Monogram") return next;
      return prefillMonogramTextForGarment(
        next,
        garmentKey,
        futureDecorativeParentGarmentKeys,
      );
    });
  };
  const handleClearFutureDecorativeFeatures = () => {
    setDesignSelections((current) => clearAllDecorativeFeatures(current));
  };
  const handleFutureMonogramPlacementChange = (
    garmentKey: string,
    placement: MonogramPlacement,
  ) => {
    setDesignSelections((current) => {
      const seeded = expandLegacyDecorativeFeaturesOntoGarments(
        current,
        futureDecorativeParentGarmentKeys,
      );
      return setMonogramPlacementForGarment(seeded, garmentKey, placement);
    });
  };
  const handleFutureMonogramTextChange = (garmentKey: string, text: string) => {
    setDesignSelections((current) => {
      const seeded = expandLegacyDecorativeFeaturesOntoGarments(
        current,
        futureDecorativeParentGarmentKeys,
      );
      return setMonogramTextForGarment(seeded, garmentKey, text);
    });
  };
  const handleFutureAccessoryToggle = (accessory: TraditionalAccessory) => {
    setDesignSelections((current) => {
      const selected = new Set(current.accessories || []);
      if (selected.has(accessory)) selected.delete(accessory);
      else selected.add(accessory);
      return {
        ...current,
        accessories: sortTraditionalAccessories([...selected]),
      };
    });
  };
  const handleClearFutureAccessories = () => {
    setDesignSelections((current) => ({ ...current, accessories: [] }));
  };
  const beginAdditionalGarmentFabricTransaction = (
    partial: Omit<AdditionalGarmentFabricTransaction, "transactionId">,
  ): AdditionalGarmentFabricTransaction => {
    additionalGarmentFabricTransactionIdRef.current += 1;
    return {
      ...partial,
      transactionId: additionalGarmentFabricTransactionIdRef.current,
    };
  };
  const restoreAdditionalGarmentFabricFocus = () => {
    const scrollY = additionalGarmentFabricScrollYRef.current;
    additionalGarmentFabricScrollYRef.current = null;
    window.setTimeout(() => {
      if (typeof scrollY === "number") {
        window.scrollTo({ top: scrollY, behavior: "auto" });
      }
      const trigger = additionalGarmentFabricTriggerRef.current;
      if (
        trigger?.isConnected &&
        !(trigger instanceof HTMLButtonElement && trigger.disabled)
      ) {
        trigger.focus({ preventScroll: true });
      }
    }, 0);
  };
  const getCurrentAdditionalGarmentFabricOperation = ({
    transactionId,
    garmentKey,
    occurrenceGeneration,
  }: {
    transactionId: number;
    garmentKey: string;
    occurrenceGeneration?: number;
  }): AdditionalGarmentFabricTransaction | null => {
    const currentTransaction =
      additionalGarmentFabricTransactionRef.current;
    if (
      !isCurrentAdditionalGarmentFabricOperation({
        currentTransaction,
        expectedTransactionId: transactionId,
        expectedGarmentKey: garmentKey,
      }) ||
      (occurrenceGeneration !== undefined &&
        currentTransaction?.occurrenceGeneration !== occurrenceGeneration)
    ) {
      return null;
    }
    if (currentTransaction?.origin === "new_addition") {
      const liveGeneration = getPhysicalGarmentOccurrenceGeneration(
        garmentTypeSelection.physicalOccurrenceIdentityState,
        garmentKey,
      );
      if (
        !currentTransaction.occurrenceGeneration ||
        liveGeneration !== currentTransaction.occurrenceGeneration
      ) {
        return null;
      }
    }
    return currentTransaction;
  };
  const cancelAdditionalGarmentFabricTransaction = ({
    transactionId,
    garmentKey,
    occurrenceGeneration,
  }: {
    transactionId: number;
    garmentKey: string;
    occurrenceGeneration?: number;
  }): boolean => {
    const transaction = getCurrentAdditionalGarmentFabricOperation({
      transactionId,
      garmentKey,
      occurrenceGeneration,
    });
    if (!transaction) return false;

    const fabricSnapshot = additionalGarmentFabricSnapshotRef.current;
    additionalGarmentFabricTransactionRef.current = null;
    setAdditionalGarmentFabricError(null);
    additionalGarmentFabricPersistentErrorGarmentKeyRef.current = null;
    setAdditionalGarmentFabricPersistentError(null);
    setAdditionalGarmentFabricTransaction(null);
    if (transaction.origin === "new_addition") {
      const cancellation = preparePendingAdditionalGarmentCancellationCommit({
        garmentKey: transaction.garmentKey,
        fabricAllocationState,
        designSelections,
      });
      revalidatePreservedFabricIntegrityAfterMutation({
        previousState: fabricAllocationState,
        nextState: fabricSnapshot || cancellation.fabricAllocationState,
        explicitlyRepairedGarmentKeys: [transaction.garmentKey],
      });
      setFabricAllocationState(
        fabricSnapshot || cancellation.fabricAllocationState,
      );
      setDesignSelections(cancellation.designSelections);
      setGarmentTypeSelection((current) =>
        reconcileGarmentTypeSelectionOccurrenceIdentities({
          selection: current,
          activeGarmentKeys: authoritativePhysicalOccurrencesForDomain
            .filter(
              (occurrence) =>
                occurrence.garmentKey !== transaction.garmentKey,
            )
            .map((occurrence) => occurrence.garmentKey),
        }),
      );
    }
    additionalGarmentFabricSnapshotRef.current = null;
    restoreAdditionalGarmentFabricFocus();
    return true;
  };
  const handleAddFutureAdditionalGarment = (
    garmentType: CanonicalPhysicalGarmentType,
    triggerElement?: HTMLElement | null,
    context?:
      | { origin: "design_style_reuse"; styleId: string }
      | {
          origin: "remaining_fabric_capacity_offer";
          offerSignature: string;
          allocationId: string;
        },
  ) => {
    invalidateFutureGarmentRemovalRetention();
    setFutureCustomDetailsFocusGarmentKey(null);
    setAdditionalGarmentFabricError(null);
    additionalGarmentFabricPersistentErrorGarmentKeyRef.current = null;
    setAdditionalGarmentFabricPersistentError(null);
    additionalGarmentFabricAnnouncementGarmentKeyRef.current = null;
    setAdditionalGarmentFabricAnnouncement("");
    if (
      fabricAllocationState.pendingFabricGarment ||
      fabricAllocationState.awaitingFabricForPendingGarment ||
      (additionalGarmentFabricTransactionRef.current &&
        !(context?.origin === "remaining_fabric_capacity_offer" &&
          additionalGarmentFabricTransactionRef.current.phase === "committed"))
    ) {
      setNotification({
        message: "Finish the current fabric assignment before adding another garment.",
        type: "info",
      });
      return;
    }
    const selectedCapacityOffer =
      context?.origin === "remaining_fabric_capacity_offer"
        ? remainingFabricCapacityOffers.find(
            (offer) =>
              offer.allocationId === context.allocationId &&
              context.offerSignature === remainingFabricCapacityOfferSignature,
          )
        : null;
    const selectedCapacityOfferSignature =
      context?.origin === "remaining_fabric_capacity_offer"
        ? context.offerSignature
        : null;
    if (
      context?.origin === "remaining_fabric_capacity_offer" &&
      !selectedCapacityOffer
    ) {
      setNotification({
        message:
          "This Fabric no longer has capacity for another garment. Your existing order was not changed.",
        type: "info",
      });
      return;
    }
    const addition = createCatalogueAdditionalGarmentSelection({
      garmentType,
      authoritativePhysicalOccurrences: authoritativePhysicalOccurrencesForDomain,
      authorizedOccurrenceKeys: Object.keys(
        futureAdditionalConstructionReconciliation.state.byGarmentKey,
      ),
    });
    const construction = resolveGarmentConstructionPricing(
      garmentType,
      normalizedGarmentTypeCatalog,
    );
    if (addition.status !== "resolved" || construction.status !== "resolved") {
      setNotification({
        message: "This garment construction price is not ready yet.",
        type: "info",
      });
      return;
    }
    const garmentKey = addition.selection.garmentSpec!.key;
    const identitySelection =
      reconcileGarmentTypeSelectionOccurrenceIdentities({
        selection: garmentTypeSelection,
        activeGarmentKeys: [
          ...authoritativePhysicalOccurrencesForDomain.map(
            (occurrence) => occurrence.garmentKey,
          ),
          garmentKey,
        ],
      });
    const occurrenceGeneration = getPhysicalGarmentOccurrenceGeneration(
      identitySelection.physicalOccurrenceIdentityState,
      garmentKey,
    );
    if (!occurrenceGeneration) {
      setNotification({
        message: "This garment could not be added. Your existing order was not changed.",
        type: "info",
      });
      return;
    }
    additionalGarmentFabricTriggerRef.current = triggerElement || null;
    additionalGarmentFabricScrollYRef.current =
      typeof window !== "undefined" ? window.scrollY : null;
    additionalGarmentFabricSnapshotRef.current = fabricAllocationState;

    const transactionBase = {
      origin: "new_addition" as const,
      garmentKey,
      garmentType,
      occurrenceGeneration,
      fabricUnits: addition.selection.garmentSpec!.fabricUnits,
      construction: cloneGarmentConstructionPricingResolution(construction),
      ...(context?.origin === "design_style_reuse"
        ? { designStyleReuse: { styleId: context.styleId } }
        : {}),
      ...(selectedCapacityOffer
        ? {
            capacityReuse: {
              allocationId: selectedCapacityOffer.allocationId,
              fabricCode: selectedCapacityOffer.fabricCode,
              remainingUnits: selectedCapacityOffer.remainingUnits,
              assignedGarmentKeys: selectedCapacityOffer.assignedGarmentKeys,
              offerSignature: selectedCapacityOfferSignature!,
              returnStage: resolveRemainingFabricCapacityReturnStage(futureStageId),
            },
          }
        : {}),
    };
    const pendingTransaction = beginAdditionalGarmentFabricTransaction({
      ...transactionBase,
      phase: "catalogue",
      openedModal: !selectedCapacityOffer,
    });

    const pendingState =
      FabricAllocationStateEngine.beginPendingAdditionalGarmentSelection(
        fabricAllocationState,
        addition.selection,
      );
    if (pendingState.pendingFabricGarment?.garmentKey !== garmentKey) {
      additionalGarmentFabricSnapshotRef.current = null;
      setNotification({
        message: "This garment could not be added. Your existing order was not changed.",
        type: "info",
      });
      return;
    }

    const nextTransaction: AdditionalGarmentFabricTransaction = {
      ...pendingTransaction,
      // Normal additions open the catalogue. A capacity offer carries an
      // explicit allocation identity and is committed atomically below.
      phase: "catalogue",
      openedModal: !selectedCapacityOffer,
    };
    additionalGarmentFabricTransactionRef.current = nextTransaction;
    setGarmentTypeSelection(identitySelection);
    setFabricAllocationState(pendingState);
    setAdditionalGarmentFabricTransaction(nextTransaction);
  };
  const handleCompleteAdditionalGarmentCustomDetails = (
    request: AdditionalGarmentCustomDetailsRequest,
    choice: AdditionalGarmentCustomDetailsChoice,
  ): boolean => {
    const deferredPrompt = deferredAdditionalGarmentCustomDetailsPrompts.find(
      (prompt) =>
        prompt.transactionId === request.transactionId &&
        prompt.garmentKey === request.garmentKey &&
        prompt.occurrenceGeneration === request.occurrenceGeneration,
    );
    if (!deferredPrompt) {
      return false;
    }

    const sourceSubject =
      choice.mode === "copy"
        ? futureScopedCustomDetailsReconciliation.subjects.find(
            (subject) =>
              subject.parentGarmentKey === choice.sourceParentGarmentKey &&
              subject.parentGarmentType === deferredPrompt.garmentType,
          )
        : null;
    const sourceConstruction = sourceSubject
      ? sourceSubject.parentGarmentKey.startsWith("base:")
        ? getBaseGarmentConstruction(
            garmentTypeSelection,
            sourceSubject.parentGarmentKey,
          )
        : futureAdditionalConstructionReconciliation.state.byGarmentKey[
            sourceSubject.parentGarmentKey
          ]
      : null;
    if (choice.mode === "copy" && !sourceSubject) {
      setNotification({
        message: "The garment selected for copying is no longer available.",
        type: "info",
      });
      return false;
    }
    if (choice.mode === "copy" && sourceConstruction?.status !== "resolved") {
      setNotification({
        message:
          "The source garment construction needs review before it can be copied.",
        type: "info",
      });
      return false;
    }
    const existingAdditionalConstruction =
      futureAdditionalConstructionReconciliation.state.byGarmentKey[
        deferredPrompt.garmentKey
      ];
    const construction =
      existingAdditionalConstruction?.status === "resolved"
        ? existingAdditionalConstruction
        : choice.mode === "copy"
          ? // The source may be a main garment switched to this length in Step 4: its construction
            // is stored under its Step 1 card, so name the added garment's own type.
            { ...sourceConstruction!, garmentType: deferredPrompt.garmentType }
          : resolveGarmentConstructionPricing(
              deferredPrompt.garmentType,
              normalizedGarmentTypeCatalog,
            );
    if (construction.status !== "resolved") {
      setNotification({
        message: "This garment construction price is not ready yet.",
        type: "info",
      });
      return false;
    }

    const transactionWithCustomDetails: AdditionalGarmentFabricTransaction = {
      transactionId: deferredPrompt.transactionId,
      phase: "awaiting_commit",
      origin: "new_addition",
      garmentKey: deferredPrompt.garmentKey,
      garmentType: deferredPrompt.garmentType,
      occurrenceGeneration: deferredPrompt.occurrenceGeneration,
      construction: cloneGarmentConstructionPricingResolution(construction),
      copyFromParentGarmentKey:
        choice.mode === "copy" ? choice.sourceParentGarmentKey : undefined,
    };
    const authorization = applyAdditionalGarmentConstructionAndCopy({
      current: designSelections,
      transaction: transactionWithCustomDetails,
      catalogInspection: futureCatalogInspection,
    });
    if (!authorization.applied) {
      setNotification({
        message:
          authorization.reason ||
          "This garment could not be added. Your existing order was not changed.",
        type: "info",
      });
      return false;
    }

    setDesignSelections(authorization.next);
    setDeferredAdditionalGarmentCustomDetailsPrompts((current) =>
      dismissDeferredAdditionalGarmentCustomDetailsPrompt(
        current,
        deferredPrompt.garmentKey,
      ),
    );
    if (
      isAdditionalGarmentCustomDetailsChoiceSessionPhase(
        additionalGarmentFabricTransactionRef.current,
      ) &&
      additionalGarmentFabricTransactionRef.current?.garmentKey ===
        deferredPrompt.garmentKey
    ) {
      clearAdditionalGarmentStep5ConfigurationSession();
    }
    return true;
  };
  const handleCancelAdditionalGarmentCustomDetails = (
    request: AdditionalGarmentCustomDetailsRequest,
  ): boolean => {
    const deferredPrompt = deferredAdditionalGarmentCustomDetailsPrompts.find(
      (prompt) =>
        prompt.transactionId === request.transactionId &&
        prompt.garmentKey === request.garmentKey &&
        prompt.occurrenceGeneration === request.occurrenceGeneration,
    );
    if (!deferredPrompt) {
      return false;
    }
    setDeferredAdditionalGarmentCustomDetailsPrompts((current) =>
      dismissDeferredAdditionalGarmentCustomDetailsPrompt(
        current,
        deferredPrompt.garmentKey,
      ),
    );
    if (
      isAdditionalGarmentCustomDetailsChoiceSessionPhase(
        additionalGarmentFabricTransactionRef.current,
      ) &&
      additionalGarmentFabricTransactionRef.current?.garmentKey ===
        deferredPrompt.garmentKey
    ) {
      clearAdditionalGarmentStep5ConfigurationSession();
    }
    return true;
  };
  const handleRemoveFuturePhysicalGarmentOccurrence = ({
    garmentKey,
    expectedAuthoritySignature,
    originStage,
  }: {
    garmentKey: string;
    expectedAuthoritySignature: string;
    originStage: DesignStudioStageId;
  }) => {
    const currentAdditionalFabricTransaction =
      additionalGarmentFabricTransactionRef.current;
    const prepared = prepareFuturePhysicalGarmentRemovalTransaction({
      input: {
        targetGarmentKey: garmentKey,
        expectedAuthoritySignature,
        garmentTypeSelection,
        designSource: futureDesignSource,
        selectedStyle: futureDesignStyleSelection.selectedStyle,
        confirmedDesignSourceKey: futureConfirmedDesignSourceKey,
        uploadedCompositionMirror: uploadedDesignComposition,
        uploadedAdditionalGarmentTypes:
          uploadedDesignAdditionalGarmentTypes,
        additionalGarmentConstructionState:
          authoritativeAdditionalGarmentConstructionState,
        fabricAllocationState,
        garmentScopedCustomDetails:
          futureScopedCustomDetailsReconciliation?.state ||
          designSelections.garmentScopedCustomDetails || {
            schemaVersion: 1,
            selectionsByGarmentKey: {},
            snapshotsByGarmentKey: {},
          },
        garmentScopedCustomDetailInputs:
          futureScopedPersonalizedInputsReconciliation?.state ||
          designSelections.garmentScopedCustomDetailInputs || {
            schemaVersion: 1,
            textByGarmentKey: {},
          },
        measurementState: reconciledFutureMeasurementState,
        measurementGarmentKeys: activeWearerRuntime?.garmentKeys,
        aiTryOnWorkflowState: futureAiTryOnWorkflow,
        shippingState: futureShippingResolution.state,
        normalizedCustomDetailCatalog: normalizedGarmentTypeCatalog,
        aiTryOnPolicy: { gatewayAvailable: aiTryOnGatewayAvailable, skipAllowed: true },
        pendingOperations: {
          protectedSourceMutationPending:
            uploadedDesignDeletionInFlightRef.current ||
            uploadedDesignOperationPendingRef.current ||
            isRemovingDesign ||
            isUploadingDesign ||
            isReplacingDesign,
          pickerGarmentKey:
            currentAdditionalFabricTransaction?.openedModal
              ? currentAdditionalFabricTransaction.garmentKey
              : null,
          additionalFabricTransactionGarmentKey:
            currentAdditionalFabricTransaction?.garmentKey || null,
          uploadOperationGeneration:
            uploadedDesignOperationGenerationRef.current,
        },
      },
      currentDesignSelections: designSelections,
      currentPriceActivatedFabricCode: futurePriceActivatedFabricCode,
    });
    if (prepared.status !== "removed") return prepared.result;

    // Task 4 owns the physical removal transaction. Reconcile its proven
    // survivor set into the Task 5A ledger here, using the exact target that
    // was current before React publishes the removal commit.
    const designStyleAuthority = futureDesignStyleMutationAuthorityRef.current;
    const designStyleLedger = designStyleAuthority?.hydration.ledger || null;
    const removalTarget = designStyleAuthority?.occurrenceTargets.find(
      (target) => target.garmentKey === prepared.result.removedOccurrence.garmentKey,
    );
    if (designStyleAuthority && designStyleLedger && removalTarget) {
      const styleRemoval = removeExactGarmentDesignStyleAssignment({
        ledger: designStyleLedger,
        expectedLedgerRevision: designStyleLedger.revision,
        target: removalTarget,
      });
      if (styleRemoval.status === "rejected") {
        setFutureDesignStyleMutationError(
          "Your Design Style choices changed before this garment could be removed. Review the garment and try again.",
        );
        return prepared.result;
      }
      const nextHydration = applyDesignStyleStepLedgerToHydration({
        hydration: designStyleAuthority.hydration,
        ledger: styleRemoval.ledger,
        activeOccurrences: prepared.result.survivorOccurrences,
        authority: designStyleAuthority.authority,
      });
      publishFutureDesignStyleHydration({
        identityKey: designStyleAuthority.identityKey,
        identityGeneration: designStyleAuthority.identityGeneration,
        result: nextHydration,
      });
    }

    const removalGeneration =
      ++futureGarmentRemovalGenerationRef.current;
    futureGarmentRemovalStageRetentionLeaseRef.current =
      createRemovalStageRetentionLease({
        result: prepared.result,
        originStage,
        removalGeneration,
        sessionIdentityKey: futureDraftIdentityKey,
      });

    const preservedRawFabricAllocations =
      preservedInvalidHydratedDraftFabricAllocationsRef.current;
    if (preservedRawFabricAllocations) {
      const repaired =
        revalidateHydratedFabricIntegrityAfterExplicitRepair({
          preservedRawFabricAllocations,
          previousRuntimeState: fabricAllocationState,
          nextRuntimeState: prepared.commit.fabricAllocationState,
          authoritativeOccurrenceKeys: new Set(
            prepared.result.survivorOccurrences.map(
              (occurrence) => occurrence.garmentKey,
            ),
          ),
          explicitlyRepairedGarmentKeys: [garmentKey],
        });
      preservedInvalidHydratedDraftFabricAllocationsRef.current =
        repaired.preservedRawFabricAllocations;
      setFutureDraftFabricIntegrityBlockers([
        ...repaired.integrity.diagnostics,
      ]);
    }

    setDeferredAdditionalGarmentCustomDetailsPrompts((current) =>
      dismissDeferredAdditionalGarmentCustomDetailsPrompt(current, garmentKey),
    );
    applyFuturePhysicalGarmentRemovalCommit(prepared.commit, {
      setGarmentTypeSelection,
      setDesignSource: setFutureDesignSource,
      setConfirmedDesignSourceKey: setFutureConfirmedDesignSourceKey,
      setUploadedCompositionMirror: (composition) =>
        setUploadedDesignComposition(
          composition.map((spec) => ({ ...spec })),
        ),
      setUploadedAdditionalGarmentTypes: (garmentTypes) =>
        setUploadedDesignAdditionalGarmentTypes([...garmentTypes]),
      setFabricAllocationState,
      setDesignSelections,
      setMeasurementState: () => {
        const nextOrder = removeGarmentFromWearerOrder(
          wearerOrderForPlanRef.current,
          garmentKey,
        );
        wearerOrderForPlanRef.current = nextOrder;
        setWearerOrder((order) => removeGarmentFromWearerOrder(order, garmentKey));
      },
      setAiTryOnWorkflowState: setFutureAiTryOnWorkflow,
      setShippingState: setFutureShippingState,
      setSelectedFabricCode: (fabricCode) =>
        setSelectedFabric(
          fabrics.find((fabric) => fabric.code === fabricCode) || null,
        ),
      setPriceActivatedFabricCode: setFuturePriceActivatedFabricCode,
    });

    const transientPlan = projectFutureGarmentRemovalTransientPlan({
      result: prepared.result,
      currentAdditionalFabricTransaction,
      currentCustomDetailsFocusGarmentKey:
        futureCustomDetailsFocusGarmentKey,
    });
    if (transientPlan.clearAdditionalFabricTransaction) {
      additionalGarmentFabricTransactionRef.current = null;
      setAdditionalGarmentFabricTransaction(null);
      additionalGarmentFabricSnapshotRef.current = null;
      additionalGarmentFabricTriggerRef.current = null;
      additionalGarmentFabricScrollYRef.current = null;
      setAdditionalGarmentFabricError(null);
    }
    if (
      additionalGarmentFabricPersistentErrorGarmentKeyRef.current ===
      garmentKey
    ) {
      additionalGarmentFabricPersistentErrorGarmentKeyRef.current = null;
      setAdditionalGarmentFabricPersistentError(null);
    }
    if (
      additionalGarmentFabricAnnouncementGarmentKeyRef.current === garmentKey
    ) {
      additionalGarmentFabricAnnouncementGarmentKeyRef.current = null;
      setAdditionalGarmentFabricAnnouncement("");
    }
    if (
      transientPlan.nextCustomDetailsFocusGarmentKey !==
      futureCustomDetailsFocusGarmentKey
    ) {
      setFutureCustomDetailsFocusGarmentKey(
        transientPlan.nextCustomDetailsFocusGarmentKey,
      );
    }
    if (transientPlan.invalidateUploadedOperation) {
      invalidateUploadedDesignOperation();
    }
    return prepared.result;
  };
  const openFutureGarmentRemovalDialog = ({
    target,
    originStage,
    opener,
  }: {
    target: FutureGarmentRemovalTarget;
    originStage: FutureGarmentRemovalOriginStage;
    opener: HTMLButtonElement;
  }) => {
    if (
      !target.canRequestRemoval ||
      futurePhysicalGarmentRemovalAuthority.status !== "resolved" ||
      !futurePhysicalGarmentRemovalAuthority.physicalOccurrences.some(
        (occurrence) => occurrence.garmentKey === target.garmentKey,
      )
    ) {
      return;
    }
    const confirmationGeneration =
      ++futureGarmentRemovalConfirmationGenerationRef.current;
    const request: FutureGarmentRemovalDialogRequest = {
      target,
      expectedAuthoritySignature:
        futurePhysicalGarmentRemovalAuthority.signature,
      originStage,
      confirmationGeneration,
      opener,
      sessionIdentityKey: futureGarmentRemovalSessionIdentityKey,
    };
    futureGarmentRemovalConfirmingRef.current = false;
    futureGarmentRemovalProcessedGenerationRef.current = null;
    futureGarmentRemovalDialogRequestRef.current = request;
    setFutureGarmentRemovalDialogError(null);
    setFutureGarmentRemovalDialogConfirming(false);
    setFutureGarmentRemovalFocusRequest(null);
    setFutureGarmentRemovalDialogRequest(request);
  };

  const cancelFutureGarmentRemovalDialog = () => {
    const request = futureGarmentRemovalDialogRequestRef.current;
    if (!request || futureGarmentRemovalConfirmingRef.current) return;
    futureGarmentRemovalDialogRequestRef.current = null;
    setFutureGarmentRemovalDialogRequest(null);
    setFutureGarmentRemovalDialogError(null);
    setFutureGarmentRemovalDialogConfirming(false);
    setFutureGarmentRemovalFocusRequest({
      kind: "cancel",
      confirmationGeneration: request.confirmationGeneration,
      originStage: request.originStage,
      opener: request.opener,
      sessionIdentityKey: request.sessionIdentityKey,
    });
  };

  const confirmFutureGarmentRemoval = () => {
    const request = futureGarmentRemovalDialogRequestRef.current;
    if (
      !request ||
      futureGarmentRemovalConfirmingRef.current ||
      futureGarmentRemovalDialogError ||
      futureGarmentRemovalProcessedGenerationRef.current ===
        request.confirmationGeneration ||
      request.confirmationGeneration !==
        futureGarmentRemovalConfirmationGenerationRef.current
    ) {
      return;
    }
    futureGarmentRemovalProcessedGenerationRef.current =
      request.confirmationGeneration;
    futureGarmentRemovalConfirmingRef.current = true;
    setFutureGarmentRemovalDialogConfirming(true);

    try {
      const result = handleRemoveFuturePhysicalGarmentOccurrence({
        garmentKey: request.target.garmentKey,
        expectedAuthoritySignature: request.expectedAuthoritySignature,
        originStage: request.originStage,
      });
      if (
        futureGarmentRemovalDialogRequestRef.current
          ?.confirmationGeneration !== request.confirmationGeneration
      ) {
        return;
      }

      if (result.status === "removed") {
        futureGarmentRemovalDialogRequestRef.current = null;
        setFutureGarmentRemovalDialogRequest(null);
        setFutureGarmentRemovalDialogError(null);
        if (futureStageId === "payment" && !futurePaymentReviewConfirmed) {
          setFuturePaymentReviewRemovalRefreshNonce((current) => current + 1);
        }
        setFutureGarmentRemovalAnnouncement({
          kind: "success",
          message: `${request.target.occurrenceLabel} was removed from your order.`,
          generation: request.confirmationGeneration,
        });
        setFutureGarmentRemovalFocusRequest({
          kind: "removed",
          confirmationGeneration: request.confirmationGeneration,
          originStage: request.originStage,
          suggestedGarmentKey: result.suggestedSurvivingGarmentKey,
          authoritySignature: result.authoritySignature,
          removalGeneration: futureGarmentRemovalGenerationRef.current,
          sessionIdentityKey: request.sessionIdentityKey,
        });
        return;
      }

      if (result.status === "stale_authority") {
        futureGarmentRemovalDialogRequestRef.current = null;
        setFutureGarmentRemovalDialogRequest(null);
        setFutureGarmentRemovalDialogError(null);
        setFutureGarmentRemovalAnnouncement({
          kind: "error",
          message:
            "Your garment selection changed. Review the updated garments and try again.",
          generation: request.confirmationGeneration,
        });
        setFutureGarmentRemovalFocusRequest({
          kind: "stale",
          confirmationGeneration: request.confirmationGeneration,
          originStage: request.originStage,
          sessionIdentityKey: request.sessionIdentityKey,
        });
        return;
      }

      setFutureGarmentRemovalDialogError(
        getFutureGarmentRemovalBlockerMessage(result.code),
      );
    } catch {
      console.error("Unexpected garment removal UI failure.");
      setFutureGarmentRemovalDialogError(
        "We couldn’t safely remove this garment. Keep it in your order and try again.",
      );
    } finally {
      futureGarmentRemovalConfirmingRef.current = false;
      setFutureGarmentRemovalDialogConfirming(false);
    }
  };
  const handleUseSameFutureFabric = () => {
    if (activeUploadedDesignSource) {
      setFuturePriceActivatedFabricCode(null);
    }
    const previousState = fabricAllocationState;
    const nextState =
      FabricAllocationStateEngine.useSameFabricForPendingGarmentAndContinue(
        previousState,
        getFutureFabricGarmentSelections(effectiveJourneyGarmentTypeSelection),
      );
    revalidatePreservedFabricIntegrityAfterMutation({
      previousState,
      nextState,
    });
    setFabricAllocationState(nextState);
  };
  const handleAssignSameFabricProductToGarments = (
    fabricCode: string,
    garmentKeys: string[],
    placement?: FutureFabricPiecePlacement,
  ) => {
    if (activeUploadedDesignSource) {
      setFuturePriceActivatedFabricCode(null);
    }
    const result = assignSameFabricProductToGarments({
      state: fabricAllocationState,
      garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
      fabricCode,
      garmentKeys,
      fabrics,
      requiredPhysicalOccurrences: authoritativePhysicalOccurrencesForDomain,
      placement,
    });
    if (result.status === "assigned") {
      if (result.state !== fabricAllocationState) {
        revalidatePreservedFabricIntegrityAfterMutation({
          previousState: fabricAllocationState,
          nextState: result.state,
        });
      }
      setFabricAllocationState(result.state);
    }
    return result;
  };
  const handleAssignGarmentToExistingAllocation = (
    garmentKey: string,
    allocationId: string,
  ) => {
    const result = assignFutureGarmentToExistingFabricAllocation({
      state: fabricAllocationState,
      garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
      garmentKey,
      allocationId,
      requiredPhysicalOccurrences: authoritativePhysicalOccurrencesForDomain,
    });
    if (result.status === "assigned") {
      if (activeUploadedDesignSource) {
        setFuturePriceActivatedFabricCode(null);
      }
      if (result.state !== fabricAllocationState) {
        revalidatePreservedFabricIntegrityAfterMutation({
          previousState: fabricAllocationState,
          nextState: result.state,
        });
      }
      setFabricAllocationState(result.state);
    }
    return result;
  };
  const handleMoveFutureGarmentToFabricAllocation = (
    garmentKey: string,
    allocationId: string,
  ) => {
    const result = moveFutureGarmentToFabricAllocation({
      state: fabricAllocationState,
      garmentKey,
      allocationId,
    });
    if (result.status === "moved") {
      if (activeUploadedDesignSource) {
        setFuturePriceActivatedFabricCode(null);
      }
      revalidatePreservedFabricIntegrityAfterMutation({
        previousState: fabricAllocationState,
        nextState: result.state,
      });
      setFabricAllocationState(result.state);
    }
    return result;
  };
  const handleUseSameFutureFabricForGarment = (garmentKey: string) => {
    if (activeUploadedDesignSource) {
      setFuturePriceActivatedFabricCode(null);
    }
    const previousState = fabricAllocationState;
    const activeAllocation = previousState.fabricAllocations.find(
      (allocation) => allocation.allocationId === previousState.activeAllocationId,
    );
    if (!activeAllocation) return;
    const result = assignFutureFabricToGarment({
      state: previousState,
      garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
      garmentKey,
      fabricCode: activeAllocation.fabricCode,
      fabrics,
      requiredPhysicalOccurrences: authoritativePhysicalOccurrencesForDomain,
    });
    if (result.status !== "assigned") return;
    if (result.state !== previousState) {
      revalidatePreservedFabricIntegrityAfterMutation({
        previousState,
        nextState: result.state,
      });
    }
    setFabricAllocationState(result.state);
  };
  const handleChooseAnotherFutureFabric = () => {
    setFabricAllocationState((current) =>
      FabricAllocationStateEngine.beginChooseAnotherFabric(current),
    );
  };
  const handleCancelFuturePendingFabric = () => {
    const transaction = additionalGarmentFabricTransactionRef.current;
    if (transaction) {
      cancelAdditionalGarmentFabricTransaction({
        transactionId: transaction.transactionId,
        garmentKey: transaction.garmentKey,
        occurrenceGeneration: transaction.occurrenceGeneration,
      });
      return;
    }
    setAdditionalGarmentFabricError(null);
    additionalGarmentFabricPersistentErrorGarmentKeyRef.current = null;
    setAdditionalGarmentFabricPersistentError(null);
    additionalGarmentFabricSnapshotRef.current = null;
    setFabricAllocationState((current) =>
      FabricAllocationStateEngine.cancelPendingGarment(current),
    );
    restoreAdditionalGarmentFabricFocus();
  };
  const beginAssignedFabricCommit = ({
    transaction,
    nextState,
    fabricCode,
  }: {
    transaction: AdditionalGarmentFabricTransaction;
    nextState: FabricAllocationState;
    fabricCode: string;
  }) => {
    if (
      !getCurrentAdditionalGarmentFabricOperation({
        transactionId: transaction.transactionId,
        garmentKey: transaction.garmentKey,
        occurrenceGeneration: transaction.occurrenceGeneration,
      })
    ) {
      return;
    }
    const shouldDeferCustomDetails =
      (transaction.origin === "new_addition" ||
        transaction.origin === "repair_missing") &&
      !transaction.designStyleReuse &&
      !transaction.capacityReuse;
    let constructionAppliedTransaction = transaction;
    if (shouldDeferCustomDetails) {
      const construction =
        transaction.construction?.status === "resolved"
          ? transaction.construction
          : resolveGarmentConstructionPricing(
              transaction.garmentType,
              normalizedGarmentTypeCatalog,
            );
      if (
        construction.status !== "resolved" ||
        !transaction.occurrenceGeneration
      ) {
        setNotification({
          message: "This garment construction price is not ready yet.",
          type: "info",
        });
        return;
      }
      constructionAppliedTransaction = {
        ...transaction,
        construction: cloneGarmentConstructionPricingResolution(construction),
        requestedFabricCode: fabricCode,
        openedModal: false,
      };
      const authorization = applyAdditionalGarmentConstructionAndCopy({
        current: designSelections,
        transaction: constructionAppliedTransaction,
        catalogInspection: futureCatalogInspection,
      });
      if (!authorization.applied) {
        setNotification({
          message:
            authorization.reason ||
            "This garment could not be added. Your existing order was not changed.",
          type: "info",
        });
        return;
      }
      setDesignSelections(authorization.next);
      setDeferredAdditionalGarmentCustomDetailsPrompts((current) =>
        queueDeferredAdditionalGarmentCustomDetailsPrompt(current, {
          transactionId: transaction.transactionId,
          garmentKey: transaction.garmentKey,
          garmentType: transaction.garmentType,
          occurrenceGeneration: transaction.occurrenceGeneration,
        }),
      );
    }
    revalidatePreservedFabricIntegrityAfterMutation({
      previousState: fabricAllocationState,
      nextState,
      explicitlyRepairedGarmentKeys: [transaction.garmentKey],
    });
    setFabricAllocationState(nextState);
    setAdditionalGarmentFabricError(null);
    const nextTransaction = {
      ...constructionAppliedTransaction,
      phase: shouldDeferCustomDetails ? "awaiting_commit" : "assigning",
      openedModal: shouldDeferCustomDetails
        ? false
        : transaction.origin !== "new_addition",
      requestedFabricCode: fabricCode,
      ...(shouldDeferCustomDetails
        ? {
            constructionAppliedForTransactionId: transaction.transactionId,
          }
        : {}),
    } as AdditionalGarmentFabricTransaction;
    additionalGarmentFabricTransactionRef.current = nextTransaction;
    setAdditionalGarmentFabricTransaction(nextTransaction);
  };
  const handleAdditionalGarmentSelectExistingAllocation = ({
    transactionId,
    garmentKey,
    allocationId,
    occurrenceGeneration,
  }: {
    transactionId: number;
    garmentKey: string;
    allocationId: string;
    occurrenceGeneration?: number;
  }) => {
    const transaction = getCurrentAdditionalGarmentFabricOperation({
      transactionId,
      garmentKey,
      occurrenceGeneration,
    });
    if (!transaction) return;
    const previous = fabricAllocationState;
    const allocation = previous.fabricAllocations.find(
      (candidate) => candidate.allocationId === allocationId,
    );
    const resolved = resolveCurrentCatalogueFabricForAssignment({
      fabrics,
      fabricCode: allocation?.fabricCode || "",
    });
    if (resolved.status !== "resolved") {
      setAdditionalGarmentFabricError(resolved.reason);
      return;
    }
    const assignment = assignFutureGarmentToExistingFabricAllocation({
      state: previous,
      garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
      garmentKey: transaction.garmentKey,
      allocationId,
      requiredPhysicalOccurrences: fabricTransactionPhysicalOccurrences,
    });
    if (assignment.status !== "assigned") {
      setAdditionalGarmentFabricError(
        assignment.reason === "INVALID_CAPACITY"
          ? "That Fabric no longer has enough capacity for this garment."
          : "That Fabric selection is no longer available. Choose another fabric.",
      );
      return;
    }
    const result = confirmAdditionalGarmentFabricAssignment({
      previousState: previous,
      nextState: assignment.state,
      garmentKey: transaction.garmentKey,
      fabricCode: resolved.fabric.code,
    });
    if (result.status !== "assigned") {
      setAdditionalGarmentFabricError(result.reason);
      return;
    }
    beginAssignedFabricCommit({
      transaction,
      nextState: result.state,
      fabricCode: result.fabricCode,
    });
  };
  const handleAdditionalGarmentSelectSleeveOption = ({
    transactionId,
    garmentKey,
    optionId,
    occurrenceGeneration,
  }: {
    transactionId: number;
    garmentKey: string;
    optionId: string;
    occurrenceGeneration?: number;
  }) => {
    const transaction = getCurrentAdditionalGarmentFabricOperation({
      transactionId,
      garmentKey,
      occurrenceGeneration,
    });
    if (!transaction || transaction.origin !== "new_addition") return;
    const resolvedConstruction = resolveGarmentConstructionPricingForOptionId(
      transaction.garmentType,
      optionId,
      normalizedGarmentTypeCatalog,
    );
    if (resolvedConstruction.status !== "resolved") {
      setAdditionalGarmentFabricError(
        "This sleeve pricing is not ready yet. Choose another sleeve or cancel.",
      );
      return;
    }
    const nextTransaction: AdditionalGarmentFabricTransaction = {
      ...transaction,
      construction: cloneGarmentConstructionPricingResolution(resolvedConstruction),
    };
    additionalGarmentFabricTransactionRef.current = nextTransaction;
    setAdditionalGarmentFabricTransaction(nextTransaction);
    setAdditionalGarmentFabricError(null);
  };
  const handleAdditionalGarmentSelectFabric = ({
    transactionId,
    garmentKey,
    fabricCode,
    occurrenceGeneration,
  }: {
    transactionId: number;
    garmentKey: string;
    fabricCode: string;
    occurrenceGeneration?: number;
  }) => {
    const transaction = getCurrentAdditionalGarmentFabricOperation({
      transactionId,
      garmentKey,
      occurrenceGeneration,
    });
    if (!transaction) return;
    const resolved = resolveCurrentCatalogueFabricForAssignment({
      fabrics,
      fabricCode,
    });
    if (resolved.status !== "resolved") {
      setAdditionalGarmentFabricError(resolved.reason);
      return;
    }
    if (
      !isAdditionalGarmentFabricTransactionTargetValid({
        transaction,
        fabricAllocationState,
      })
    ) {
      setAdditionalGarmentFabricError(
        "This garment is no longer available for fabric assignment.",
      );
      return;
    }
    const previous = fabricAllocationState;
    const nextState = applyFutureFabricCardSelection({
      state: previous,
      garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
      garmentKey: transaction.garmentKey,
      fabricCode: resolved.fabric.code,
      fabrics,
      requiredPhysicalOccurrences: fabricTransactionPhysicalOccurrences,
    });
    const result = confirmAdditionalGarmentFabricAssignment({
      previousState: previous,
      nextState,
      garmentKey: transaction.garmentKey,
      fabricCode: resolved.fabric.code,
    });
    if (result.status !== "assigned") {
      setAdditionalGarmentFabricError(result.reason);
      return;
    }
    beginAssignedFabricCommit({
      transaction,
      nextState: result.state,
      fabricCode: result.fabricCode,
    });
  };
  const handleChangeAdditionalGarmentFabric = (
    garmentKey: string,
    triggerElement?: HTMLElement | null,
  ) => {
    if (
      fabricAllocationState.pendingFabricGarment ||
      fabricAllocationState.awaitingFabricForPendingGarment ||
      additionalGarmentFabricTransaction
    ) {
      setNotification({
        message: "Finish the current fabric assignment before changing another garment.",
        type: "info",
      });
      return;
    }
    const assignment = fabricAllocationState.fabricAllocations
      .flatMap((allocation) =>
        allocation.garmentAssignments.map((candidate) => ({
          ...candidate,
          fabricCode: allocation.fabricCode,
        })),
      )
      .find((candidate) => candidate.garmentKey === garmentKey);
    const authoritativeAdditional = futureAdditionalGarments.find(
      (garment) =>
        garment.garmentKey === garmentKey &&
        garment.sourceRole === "additional",
    );
    if (
      !authoritativeAdditional ||
      (assignment && assignment.sourceRole !== "additional")
    ) {
      return;
    }
    const occurrenceGeneration = getPhysicalGarmentOccurrenceGeneration(
      garmentTypeSelection.physicalOccurrenceIdentityState,
      garmentKey,
    );
    if (!occurrenceGeneration) {
      setNotification({
        message: "This garment is no longer available for fabric assignment.",
        type: "info",
      });
      return;
    }
    additionalGarmentFabricTriggerRef.current = triggerElement || null;
    additionalGarmentFabricScrollYRef.current =
      typeof window !== "undefined" ? window.scrollY : null;
    additionalGarmentFabricSnapshotRef.current = fabricAllocationState;
    setAdditionalGarmentFabricError(null);
    additionalGarmentFabricPersistentErrorGarmentKeyRef.current = null;
    setAdditionalGarmentFabricPersistentError(null);
    const transaction = beginAdditionalGarmentFabricTransaction({
      phase: "catalogue",
      origin: assignment ? "change_existing" : "repair_missing",
      garmentKey,
      garmentType:
        authoritativeAdditional.garmentType as CanonicalPhysicalGarmentType,
      occurrenceGeneration,
      ...(assignment ? { previousFabricCode: assignment.fabricCode } : {}),
      openedModal: true,
    });
    // Keep the operation identity available for the first card action, not
    // only after React has committed the dialog render.
    additionalGarmentFabricTransactionRef.current = transaction;
    setAdditionalGarmentFabricTransaction(transaction);
  };
  const handleOpenAdditionalGarmentDesignStyle = (
    garmentKey: string,
    triggerElement?: HTMLElement | null,
  ) => {
    if (
      fabricAllocationState.pendingFabricGarment ||
      fabricAllocationState.awaitingFabricForPendingGarment ||
      additionalGarmentFabricTransaction
    ) {
      setNotification({
        message:
          "Finish the current additional-garment setup before changing Design Style.",
        type: "info",
      });
      return;
    }
    const authoritativeAdditional = futureAdditionalGarments.find(
      (garment) =>
        garment.garmentKey === garmentKey &&
        garment.sourceRole === "additional",
    );
    if (!authoritativeAdditional) return;
    const hasFabric = fabricAllocationState.fabricAllocations.some((allocation) =>
      allocation.garmentAssignments.some(
        (candidate) =>
          candidate.garmentKey === garmentKey &&
          candidate.sourceRole === "additional",
      ),
    );
    if (!hasFabric) {
      setNotification({
        message: "Assign fabric for this garment before choosing Design Style.",
        type: "info",
      });
      return;
    }
    const occurrenceGeneration = getPhysicalGarmentOccurrenceGeneration(
      garmentTypeSelection.physicalOccurrenceIdentityState,
      garmentKey,
    );
    if (!occurrenceGeneration) {
      setNotification({
        message: "This garment is no longer available for Design Style.",
        type: "info",
      });
      return;
    }
    additionalGarmentFabricTriggerRef.current = triggerElement || null;
    additionalGarmentFabricScrollYRef.current =
      typeof window !== "undefined" ? window.scrollY : null;
    setAdditionalGarmentDesignStyleError(null);
    setAdditionalGarmentDesignStyleAssigning(false);
    const transaction = beginAdditionalGarmentFabricTransaction(
      createAdditionalGarmentDesignStyleOnlySession({
        garmentKey,
        garmentType:
          authoritativeAdditional.garmentType as CanonicalPhysicalGarmentType,
        occurrenceGeneration,
      }),
    );
    additionalGarmentFabricTransactionRef.current = transaction;
    setAdditionalGarmentFabricTransaction(transaction);
    setDeferredAdditionalGarmentCustomDetailsPrompts((current) =>
      queueDeferredAdditionalGarmentCustomDetailsPrompt(current, {
        transactionId: transaction.transactionId,
        garmentKey: transaction.garmentKey,
        garmentType: transaction.garmentType,
        occurrenceGeneration,
      }),
    );
    setFutureCustomDetailsFocusGarmentKey(garmentKey);
    setFutureStageId("personalized_additions");
  };
  const handleCancelAdditionalGarmentFabricDialog = ({
    transactionId,
    garmentKey,
    occurrenceGeneration,
  }: {
    transactionId: number;
    garmentKey: string;
    occurrenceGeneration?: number;
  }) => {
    const transaction = getCurrentAdditionalGarmentFabricOperation({
      transactionId,
      garmentKey,
      occurrenceGeneration,
    });
    if (!transaction) return;
    if (transaction.origin === "new_addition") {
      cancelAdditionalGarmentFabricTransaction({
        transactionId,
        garmentKey,
        occurrenceGeneration,
      });
      return;
    }
    additionalGarmentFabricTransactionRef.current = null;
    setAdditionalGarmentFabricTransaction(null);
    setAdditionalGarmentFabricError(null);
    additionalGarmentFabricPersistentErrorGarmentKeyRef.current = null;
    setAdditionalGarmentFabricPersistentError(null);
    additionalGarmentFabricSnapshotRef.current = null;
    restoreAdditionalGarmentFabricFocus();
  };
  const showAdditionalGarmentFabricDialog = Boolean(
    additionalGarmentFabricTransaction?.openedModal &&
      (additionalGarmentFabricTransaction.phase === "catalogue" ||
        additionalGarmentFabricTransaction.phase === "assigning" ||
        additionalGarmentFabricTransaction.phase === "awaiting_commit"),
  );
  const showAdditionalGarmentDesignStyleDialog =
    isAdditionalGarmentDesignStyleSessionPhase(
      additionalGarmentFabricTransaction,
    ) && futureStageId === "personalized_additions";
  const additionalGarmentCustomDetailsRequest: AdditionalGarmentCustomDetailsRequest | null =
    resolveDeferredAdditionalGarmentCustomDetailsRequest({
      prompts: deferredAdditionalGarmentCustomDetailsPrompts,
      occurrences: futureDesignStyleStepProjection.occurrences,
    });
  const garmentTypeBlockerMessage = !garmentTypeStageCompletion.isComplete
    ? "Select at least one garment, choose who the order is for, and resolve every construction price to continue to Fabric."
    : null;
  const liveOrderSummaryCard = (
    <DesignStudioOrderSummary
      view={liveOrderSummary}
      unlockedStages={liveOrderSummaryUnlockedStages}
      currentStageId={futureStageId}
      onEditStage={handleLiveOrderSummaryEdit}
      removalTargets={futureGarmentRemovalTargets}
      onRequestGarmentRemoval={(target, trigger) =>
        openFutureGarmentRemovalDialog({
          target,
          originStage: futureStageId,
          opener: trigger,
        })
      }
      onRequestCancelOrder={
        canCancelFutureOrderDraft &&
        futureSummary.garmentSummary.length > 0
          ? handleRequestCancelFutureOrder
          : undefined
      }
    />
  );
  const embedPersistentLiveOrderSummary =
    showPersistentLiveOrderSummary &&
    (futureStageId === "garment_type" ||
      futureStageId === "fabric" ||
      futureStageId === "custom_details" ||
      futureStageId === "personalized_additions");
  const showShellLiveOrderSummary =
    showPersistentLiveOrderSummary && !embedPersistentLiveOrderSummary;
  const isRestoringFutureDraft =
    !guestDraftHydrated &&
    futureDraftIdentity.status !== "blocked" &&
    (futureDraftIdentity.status === "resolving" ||
      futureDraftIdentity.status === "pending_authenticated" ||
      futureDraftIdentity.status === "authenticated" ||
      futureDraftIdentity.status === "guest");
  const studioBlockingOverlayOpen =
    showAdditionalGarmentFabricDialog ||
    showAdditionalGarmentDesignStyleDialog ||
    Boolean(futureGarmentRemovalDialogRequest) ||
    Boolean(summaryFabricChangePending) ||
    futureOrderCancelDialogOpen ||
    showRemainingFabricCapacityOffer ||
    privateBatchMinModalOpen;
  const currentStageLabel =
    DESIGN_STUDIO_STEPS.find((step) => step.id === futureStageId)?.label ||
    "Design Studio";

  const saveOrderGate = getSavedStudioOrderGate({ garmentTypeSelection });
  function isSaveOrderDraftReady(draft: GuestDesignDraft | null): draft is GuestDesignDraft {
    return Boolean(
      draft &&
        getSavedStudioOrderGate(draft).ok &&
        // Guest uploads still moving to the account would leave the saved copy
        // pointing at the old owner; wait for the transfer to settle.
        !draft.uploadedDesignOwnershipTransition,
    );
  }
  function runSaveCurrentOrder(
    draft: GuestDesignDraft,
    focus: SaveOrderFocusTarget | null,
  ) {
    if (!savedStudioOrders) return;
    setSaveOrderBusy(true);
    void (async () => {
      const result = await savedStudioOrders.saveDraft({
        draft,
        savedStage: futureStageId,
        savedStep: getDesignStudioStepCounter(futureStageId).step,
        resumeLocus: createDesignStudioResumeLocus({
          activeWearerId: activeWearerIdRef.current || activeWearer?.wearerId || null,
          measurementGarmentKey:
            futureMeasurementState.activeGarmentKey ||
            hydratedMeasurementGarmentKey,
          scrollY:
            typeof window === "undefined" ? null : Math.round(window.scrollY),
        }),
        savedOrderId: linkedSavedOrderIdRef.current || draft.linkedSavedOrderId,
      });
      setSaveOrderBusy(false);
      if (result.status === "saved" || result.status === "updated") {
        linkedSavedOrderIdRef.current = result.item.savedOrderId;
        const stamped = stampLinkedSavedOrderId(
          draft,
          result.item.savedOrderId,
        );
        lastPersistedFutureDraftRef.current = stamped;
        latestSaveableDraftRef.current = stamped;
        GuestOrderSessionService.saveFutureDesignDraft(stamped);
        setSaveOrderRestoreFocus(focus);
        setSaveOrderConfirmationOpen(true);
      }
    })();
  }
  const handleSaveCurrentOrder = (focus?: SaveOrderFocusTarget) => {
    if (!savedStudioOrders) return;
    if (futureDraftIdentity.status !== "authenticated") {
      savedStudioOrders.beginGuestSaveSignIn();
      return;
    }
    const draft =
      latestSaveableDraftRef.current || lastPersistedFutureDraftRef.current;
    if (isSaveOrderDraftReady(draft)) {
      runSaveCurrentOrder(draft, focus ?? null);
      return;
    }
    // The live selection says the order is saveable but autosave has not
    // produced the matching draft yet (just picked a garment, or right after
    // sign-in). Queue the save for the next autosave pass instead of failing.
    if (queuedSaveOrderRef.current?.timer) {
      clearTimeout(queuedSaveOrderRef.current.timer);
    }
    setSaveOrderBusy(true);
    queuedSaveOrderRef.current = {
      focus: focus ?? null,
      timer: setTimeout(() => {
        if (!queuedSaveOrderRef.current) return;
        queuedSaveOrderRef.current = null;
        setSaveOrderBusy(false);
        setNotification({
          message: SAVED_STUDIO_ORDER_RETRY_MESSAGE,
          type: "info",
        });
      }, 6000),
    };
  };

  useEffect(
    () => () => {
      if (queuedSaveOrderRef.current?.timer) {
        clearTimeout(queuedSaveOrderRef.current.timer);
      }
      queuedSaveOrderRef.current = null;
    },
    [],
  );

  useEffect(() => {
    if (
      !guestDraftHydrated ||
      futureDraftIdentity.status !== "authenticated" ||
      !savedStudioOrders
    ) {
      return;
    }
    if (!savedStudioOrders.consumePendingSave()) return;
    handleSaveCurrentOrder();
    // Pending-save runs once after sign-in hydration; if the draft is not
    // ready yet, handleSaveCurrentOrder queues it for the next autosave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guestDraftHydrated, futureDraftIdentity.status]);

  // Decision 10: after Continue, compare the saved total with the total the
  // Studio recomputes from the live catalogue (not the saved draft's copy).
  const savedOrderLivePriceTotal =
    futureSummary.pricingSummary.selectedDesignPrice?.finalOrderSubtotal ??
    futureSummary.pricingSummary.selectedDesignPrice?.selectedDesignPrice ??
    null;
  const savedOrderPriceCatalogueReady =
    guestDraftHydrated &&
    fabricsLoadState === "ready" &&
    stylesLoadState === "ready";
  useEffect(() => {
    const check = savedStudioOrders?.pendingPriceCheck;
    if (!check || !savedOrderPriceCatalogueReady) return;
    if (linkedSavedOrderIdRef.current !== check.savedOrderId) return;
    if (typeof savedOrderLivePriceTotal !== "number") return;
    savedStudioOrders?.resolvePriceCheck(savedOrderLivePriceTotal);
  }, [
    savedStudioOrders,
    savedOrderPriceCatalogueReady,
    savedOrderLivePriceTotal,
  ]);

  const tryOnKnownAvailability = aiTryOnAvailability.status === "available" ? aiTryOnAvailability : null;
  const tryOnStepAvailability = resolveAiTryOnStepAvailability({
    reported:
      aiTryOnAvailability.status === "available" || aiTryOnAvailability.status === "unavailable"
        ? aiTryOnAvailability.status
        : "unknown",
    checkInFlight: aiTryOnAvailabilityState.checkInFlight,
    inputFingerprintPending: aiTryOnInputFingerprintPending,
  });

  return (
    <SaveOrderActionProvider
      value={{
        disabled: !saveOrderGate.ok || saveOrderBusy,
        disabledReason: "reason" in saveOrderGate ? saveOrderGate.reason : null,
        busy: saveOrderBusy,
        onSave: handleSaveCurrentOrder,
      }}
    >
    <DesignStudioBlockingOverlayProvider ownedOpen={studioBlockingOverlayOpen}>
      <DesignStudioHandGuide stageId={futureStageId} />
    <div
      id="design-studio-ten-stage-journey"
      data-journey-mode="ten_stage"
      data-stage-id={futureStageId}
      data-order-context-type={ctx.orderType}
      data-order-context-batch-id={ctx.batchId || ""}
      data-private-batch-authorization={activePrivateOrderAuthorization}
      data-private-batch-authorization-generation={
        privateAuthorizationRef.current.generation
      }
      data-persisted-order-context-status={persistedOrderContextStatus}
      data-future-draft-persistence-status={futureDraftPersistenceStatus}
      data-future-draft-persistence-reason={futureDraftPersistenceReason || ""}
      data-future-draft-restoring={isRestoringFutureDraft ? "true" : "false"}
      data-stage-complete={
        futureStageId === "garment_type"
          ? garmentTypeStageCompletion.isComplete
          : futureStageId === "fabric"
            ? futureFabricStageCompletion.isComplete
            : futureStageId === "design_style"
              ? isFutureDesignSourceReadyForCustomDetails
              : futureStageId === "custom_details"
                ? isFutureStep4CustomDetailsReady
                : futureStageId === "personalized_additions"
                  ? isFutureStep5PersonalizedAdditionsReady
                  : futureStageId === "try_on"
                  ? futureAiTryOnWorkflow.status === "completed" ||
                    futureAiTryOnWorkflow.status === "skipped"
                  : futureStageId === "measurement"
                    ? tryOnUnlockedByMeasurements
                    : futureStageId === "summary"
                      ? futureSummary.status === "ready"
                      : futureStageId === "shipping"
                        ? isFutureShippingStepComplete(futureShippingResolution)
                        : isFuturePaymentReviewUnlocked
      }
      className="font-sans"
    >
      {loadedLookBanner ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="gallery-look-banner"
          data-gallery-look-corrections={loadedLookCorrections || "[]"}
          className="mb-4 min-w-0 rounded-2xl border border-heritage-gold/40 bg-heritage-cream px-4 py-3 text-sm font-semibold leading-relaxed text-heritage-green"
        >
          {loadedLookBanner}
        </div>
      ) : null}
      {isRestoringFutureDraft && (
        <div
          role="status"
          aria-live="polite"
          data-future-draft-restoring-shell="true"
          className="mb-4 min-w-0 rounded-2xl border border-heritage-green/20 bg-heritage-green/5 px-4 py-3 text-sm font-semibold leading-relaxed text-heritage-green"
        >
          Restoring your draft…
        </div>
      )}
      {futureGarmentRemovalAnnouncement && (
        <div
          role={
            futureGarmentRemovalAnnouncement.kind === "success"
              ? "status"
              : "alert"
          }
          aria-live={
            futureGarmentRemovalAnnouncement.kind === "success"
              ? "polite"
              : "assertive"
          }
          data-future-garment-removal-announcement={
            futureGarmentRemovalAnnouncement.kind
          }
          className={`mb-4 min-w-0 rounded-2xl border px-4 py-3 text-sm font-semibold leading-relaxed ${
            futureGarmentRemovalAnnouncement.kind === "success"
              ? "border-heritage-green/25 bg-heritage-green/5 text-heritage-green"
              : "border-red-300/60 bg-red-50 text-red-900"
          }`}
        >
          {futureGarmentRemovalAnnouncement.message}
        </div>
      )}
      <div className="mb-3">
        <StudioOrderContextIndicator context={customerOrderContextPresentation} />
      </div>
      {communityBatchClosed ? (
        <CommunityBatchClosedNotice
          closedOn={closedCommunityBatchClosedOn}
          nextBatch={closedCommunityBatchNextBatch}
          onJoinNextBatch={
            closedCommunityBatchNextBatch && onJoinCommunityBatch
              ? () => onJoinCommunityBatch(closedCommunityBatchNextBatch)
              : undefined
          }
          onStartIndividualOrder={onStartFreshIndividualOrder}
        />
      ) : null}
      {savedStudioOrders?.changeWarnings.length ? (
        <div className="mb-3">
          <SavedOrderChangeWarningBanner
            warnings={savedStudioOrders.changeWarnings}
          />
        </div>
      ) : null}
      <DesignStudioJourneyStepper
        currentStageId={futureStageId}
        highestUnlockedStageIndex={effectiveHighestUnlockedStageIndex}
        canEnterFabric={
          garmentTypeStageCompletion.isComplete &&
          !(communityBatchClosed && futureStageId === "garment_type")
        }
        canEnterDesignStyle={futureFabricStageCompletion.isComplete}
        canEnterCustomDetails={isFutureDesignSourceReadyForCustomDetails}
        canEnterPersonalizedAdditions={isFutureStep4CustomDetailsReady}
        canEnterTryOn={tryOnUnlockedByMeasurements}
        canEnterMeasurement={isFuturePersonalizedAdditionsNavigationReady}
        canEnterSummary={
          isFutureSummaryStageUnlocked && orderAiTryOnFinishedForSummary
        }
        canEnterShipping={isFutureShippingUnlocked}
        canEnterPayment={isFuturePaymentReviewUnlocked}
        onSelectGarmentType={handleStepperJump(() => navigateToFutureStage("garment_type"))}
        onSelectFabric={handleStepperJump(handleOpenDormantFabricStage)}
        onSelectDesignStyle={handleStepperJump(handleOpenDormantDesignStyleStage)}
        onSelectCustomDetails={handleStepperJump(() => handleOpenDormantCustomDetailsStage())}
        onSelectPersonalizedAdditions={handleStepperJump(() =>
          handleOpenDormantPersonalizedAdditionsStage(),
        )}
        onSelectTryOn={handleStepperJump(handleOpenDormantAiTryOnStage)}
        onSelectMeasurement={handleStepperJump(handleOpenDormantMeasurementStage)}
        onSelectSummary={handleStepperJump(handleOpenDormantSummaryStage)}
        onSelectShipping={handleStepperJump(handleOpenDormantShippingStage)}
        onSelectPayment={handleStepperJump(handleOpenDormantPaymentReviewStage)}
      />
      {galleryBannerIntent.kind !== "none" ? (
        <GalleryStyleIntentBanner
          intent={galleryBannerIntent}
          style={styles.find((style) => style.id === galleryBannerIntent.styleId) || null}
          onBackToStyles={() => {
            const action = requestReturnToExploreDesignStyles(
              window.history,
              window.location,
            );
            if (action === "home") {
              useAppStore.getState().setActiveTab("home");
            }
          }}
          onClear={dismissGalleryStyle}
          onUseSavedStyle={() => setGalleryReplaceConfirmed(true)}
          onKeepSavedDesigns={dismissGalleryStyle}
        />
      ) : null}
      <AiTryOnGeneratingChip
        jobs={aiTryOnScopedJobs
          .filter((job) => job.status === "running")
          .map((job) => ({
            ...job,
            wearerName:
              aiTryOnPreviewTargets(aiTryOnWearerTargets).length > 1
                ? aiTryOnPreviewTargets(aiTryOnWearerTargets).find((entry) => entry.wearerId === job.wearerId)?.label ??
                  job.wearerName
                : null,
          }))}
      />
      <div
        data-studio-step-layout={showShellLiveOrderSummary ? "true" : undefined}
        className={
          showShellLiveOrderSummary
            ? `mt-4 ${DESIGN_STUDIO_STEP_LAYOUT_CLASS}`
            : "mt-4"
        }
      >
        <section
          ref={futureStageNavigationTargetRef}
          tabIndex={-1}
          aria-label={`${formatDesignStudioStepCounter(futureStageId)}: ${currentStageLabel}`}
          data-design-studio-stage-target={futureStageId}
          data-studio-step-main={showShellLiveOrderSummary ? "true" : undefined}
          className={`${showShellLiveOrderSummary ? `${DESIGN_STUDIO_STEP_MAIN_CLASS} lg:row-span-2` : "min-w-0"} scroll-mt-24 outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2`}
        >
      {futureStageId === "garment_type" ? (
        <div className="space-y-5">
           {isPrivateBatchOrder({ orderType: futureOrderIdentity?.orderType ?? ctx.orderType, batchType }) && step1SelectedGarmentCount >= 1 && step1SelectedGarmentCount < BATCH_MINIMUM_GARMENTS ? (
             <div
               data-testid="private-batch-minimum-banner"
               className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
             >
               Private Batch minimum: {step1SelectedGarmentCount} of 10
               garments selected — orders under 10 garments include €131.25 Lagos
               → Eindhoven shipping.
             </div>
           ) : null}
          <GarmentTypeStep
            selectedGarmentTypes={garmentTypeSelection.garmentTypes}
            selectedDemographics={getGarmentTypeSelectedDemographics(
              garmentTypeSelection,
            )}
            selectedConstructionByGarment={
              garmentTypeSelection.constructionByGarment
            }
            selectedPresetIds={garmentTypeSelection.selectedPresetIds}
            selectedConstructionByPresetId={
              garmentTypeSelection.constructionByPresetId
            }
            selectedBasePresetByGarment={
              garmentTypeSelection.basePresetByGarment
            }
            selectedFabricQuantity={garmentTypeStepSelectedFabricQuantity}
            normalizedCustomDetailCatalog={normalizedGarmentTypeCatalog}
            selectedFemaleSuitTrouserFit={effectiveStep1FemaleSuitTrouserFit}
            onFemaleSuitTrouserFitChange={handleStep1FemaleSuitTrouserFitChange}
            onGarmentTypesChange={handleDormantGarmentTypesChange}
            onPresetToggle={handleDormantPresetToggle}
            onPresetsQuickAdd={handleDormantPresetsQuickAdd}
            onDemographicsChange={handleDormantGarmentDemographicsChange}
            onConstructionDefaultsChange={
              handleDormantConstructionDefaultsChange
            }
            statusMessage={garmentTypeBlockerMessage}
            idPrefix="future-garment-type-step"
            orderSummary={
              embedPersistentLiveOrderSummary ? liveOrderSummaryCard : null
            }
            onContinue={handleOpenDormantFabricStage}
            // A closed community batch stops at Step 1 (see the closed notice
            // above) instead of after Steps 1-8.
            continueDisabled={
              !garmentTypeStageCompletion.isComplete || communityBatchClosed
            }
            stageBlockers={garmentTypeStageCompletion.blockers}
            lengthSwitchNotes={garmentTypeStepLengthSwitchNotes}
            lengthSwitchNotesByPreset={garmentTypeStepLengthSwitchNotesByPreset}
          />
        </div>
      ) : futureStageId === "fabric" ? (
        <DormantFutureFabricStep
          fabrics={fabrics}
          garmentTypeSelection={fabricStepGarmentTypeSelection}
          fabricAllocationState={fabricAllocationState}
          completion={futureFabricStageCompletion}
          requiredPhysicalOccurrences={fabricTransactionPhysicalOccurrences}
          orphanRepairTargets={futureFabricOrphanRepairTargets}
          requiredFabricQuantity={
            futureGarmentFabricPlanning.requiredFabricQuantity
          }
          selectedFabricQuantity={
            futureGarmentFabricPlanning.selectedFabricQuantity
          }
          constructionPrice={futureConstructionPrice}
          orderType={futureOrderIdentity?.orderType ?? ctx.orderType}
          contextualReentryGuidance={
            activeContextualReentryGuidance?.destinationStageId === "fabric"
              ? activeContextualReentryGuidance
              : null
          }
          onDismissContextualReentryGuidance={() =>
            setActiveContextualReentryGuidance(null)
          }
          unassignedFocusRequestId={fabricUnassignedFocusRequest?.id ?? null}
          unassignedFocusGarmentKey={
            fabricUnassignedFocusRequest?.garmentKey ?? null
          }
          onUnassignedFocusHandled={(requestId) => {
            setFabricUnassignedFocusRequest((current) =>
              current?.id === requestId ? null : current,
            );
          }}
          onAssignFabricToGarment={handleAssignFutureFabricToGarment}
          onChangeFabricAllocationProduct={handleChangeFutureFabricAllocationProduct}
          onRemoveFabricFromGarment={handleRemoveFutureFabricAssignment}
          onRepairInvalidFabricAssignment={
            handleRepairInvalidFutureFabricAssignment
          }
          onUseSameFabricForGarment={handleUseSameFutureFabricForGarment}
          onAssignSameFabricProduct={handleAssignSameFabricProductToGarments}
          onAssignGarmentToExistingAllocation={
            handleAssignGarmentToExistingAllocation
          }
          onAutoPairNotice={(message) =>
            setNotification({ message, type: "success" })
          }
          onMoveGarmentToFabricAllocation={
            handleMoveFutureGarmentToFabricAllocation
          }
          onBack={() => handleBackDuringSummaryEdit("garment_type")}
          onContinue={handleOpenDormantDesignStyleStage}
          onUseSameFabric={handleUseSameFutureFabric}
          onChooseAnotherFabric={handleChooseAnotherFutureFabric}
          onCancelPendingFabric={handleCancelFuturePendingFabric}
          fabricsCatalogueState={fabricsLoadState}
          onRetryFabricCatalogue={retryFabricsSubscription}
          orderSummary={
            embedPersistentLiveOrderSummary ? liveOrderSummaryCard : null
          }
        />
      ) : futureStageId === "design_style" ? (
        <div className="space-y-4">
          {showLaterStageRemainingFabricCapacityPrompt ? (
            <FutureRemainingFabricCapacityOfferPrompt
              offers={remainingFabricCapacityOffers}
              fabrics={fabrics}
              onAddGarment={(allocationId) => {
                setRemainingFabricCapacityOfferRequestedAllocationId(allocationId);
                setRemainingFabricCapacityOfferRequested(true);
              }}
            />
          ) : null}
        <DormantFutureDesignStyleStep
          occurrences={futureDesignStyleStepProjection.occurrences}
          constructionDisplayLabelByGarmentKey={
            yourGarmentsConstructionDisplayLabelByGarmentKey
          }
          activeOccurrenceTarget={resolvedFutureActiveDesignStyleOccurrence}
          catalogueEntries={futureDesignStyleCatalogueEntries}
          designStyleCategories={designStyleCategories}
          clearRequest={futureDesignStyleClearRequest}
          clearRequests={futureDesignStyleClearRequests}
          runtimeStatus={futureDesignStyleStepProjection.runtimeStatus}
          completedCount={futureDesignStyleStepProjection.completedCount}
          totalCount={futureDesignStyleStepProjection.totalCount}
          exactSetComplete={futureDesignStyleStepProjection.isComplete}
          reviewMessage={futureDesignStyleStepProjection.reviewMessage}
          mutationError={futureDesignStyleMutationError}
          draftHydrationFailed={designStyleFailedRestoreNotice}
          draftHydrationUnrecoverable={
            !designStyleFailedRestoreNotice &&
            !currentFutureDesignStyleDraftHydration &&
            futureDraftPersistenceFailed
          }
          draftHydrationFailureReason={
            futureDraftPersistenceFailed
              ? [futureDraftPersistenceStatus, futureDraftPersistenceReason]
                  .filter(Boolean)
                  .join(" · ")
              : null
          }
          removedGuestUploadGarmentLabels={removedGuestUploadGarmentLabels}
          uploadState={futureDesignStyleUploadStateForActiveOccurrence}
          uploadStateByOccurrenceToken={
            futureDesignStyleUploadStateByOccurrenceToken
          }
          uploadOperationBusy={isUploadingDesign || isReplacingDesign}
          selectedDesignPreviewByOccurrenceToken={
            futureDesignStylePreviewByOccurrenceToken
          }
          stagePrice={
            futureFabricAuthoritativePricing?.garmentConstructionSubtotal ??
            null
          }
          orderType={futureOrderIdentity?.orderType ?? ctx.orderType}
          isCatalogueLoading={stylesLoadState === "loading"}
          stylesLoadState={stylesLoadState}
          additionalGarmentOptions={futureAdditionalGarmentConstructionOptions}
          reuseFabricPending={Boolean(
            additionalGarmentFabricTransaction?.designStyleReuse,
          )}
          reuseAddedOccurrence={designStyleReuseAddedOccurrence}
          assignmentFeedback={futureDesignStyleAssignmentFeedback}
          onAssignmentFeedbackHandled={(eventId) => {
            setFutureDesignStyleAssignmentFeedback((current) =>
              current?.eventId === eventId ? null : current,
            );
          }}
          incompleteFocusRequestId={
            designStyleIncompleteFocusRequest?.id ?? null
          }
          incompleteFocusOccurrenceToken={
            designStyleIncompleteFocusRequest?.occurrenceToken ?? null
          }
          galleryStyleId={activeGalleryStyleId}
          onIncompleteFocusHandled={(requestId) => {
            setDesignStyleIncompleteFocusRequest((current) =>
              current?.id === requestId ? null : current,
            );
          }}
          onSelectOccurrence={handleSelectFutureDesignStyleOccurrence}
          onAssignCatalogueStyle={handleAssignFutureCatalogueStyle}
          onClearAssignment={handleClearFutureDesignStyleAssignment}
          onClearAllAssignments={handleClearAllFutureDesignStyleAssignments}
          onSelectUploadFile={handleFutureDesignStyleUploadFile}
          onAddAdditionalGarment={handleAddFutureAdditionalGarment}
          onReuseAddedOccurrenceHandled={(garmentKey) => {
            setDesignStyleReuseAddedOccurrence((current) =>
              current?.garmentKey === garmentKey ? null : current,
            );
          }}
          onBack={() => handleBackDuringSummaryEdit("fabric")}
          onReturnToGarmentType={() => handleBackDuringSummaryEdit("garment_type")}
          onContinue={handleOpenDormantCustomDetailsStage}
        />
        </div>
      ) : (futureStageId === "custom_details" ||
          futureStageId === "personalized_additions") &&
        futureScopedCustomDetailsReconciliation &&
        futureScopedPersonalizedInputsReconciliation &&
        futureStep4CustomDetailsCompletion &&
        futureStep5PersonalizedAdditionsCompletion &&
        futureCustomDetailsPricing ? (
        <div className="space-y-4">
          {showLaterStageRemainingFabricCapacityPrompt ? (
            <FutureRemainingFabricCapacityOfferPrompt
              offers={remainingFabricCapacityOffers}
              fabrics={fabrics}
              onAddGarment={(allocationId) => {
                setRemainingFabricCapacityOfferRequestedAllocationId(allocationId);
                setRemainingFabricCapacityOfferRequested(true);
              }}
            />
          ) : null}
        <DormantFutureCustomDetailsStep
          stage={futureStageId}
          reconciliation={futureScopedCustomDetailsReconciliation}
          catalogue={futureCustomDetailsCatalogue}
          personalizedInputs={
            futureScopedPersonalizedInputsReconciliation.state
          }
          completion={
            futureStageId === "custom_details"
              ? futureStep4CustomDetailsCompletion
              : futureStep5PersonalizedAdditionsCompletion
          }
          pricing={futureCustomDetailsPricing}
          garmentDesignPictures={getFuturePaymentReviewGarmentPictures(
            null,
            futureSummary,
          )}
          garmentLabels={yourGarmentsConstructionDisplayLabelByGarmentKey}
          orderLevelCustomDetailsPrice={
            futureFabricAuthoritativePricing?.customDetailsPrice || 0
          }
          constructionBreakdown={projectCustomerGarmentConstructionBreakdown({
            pricing: futureFabricAuthoritativePricing,
            subjects: futureScopedCustomDetailsReconciliation.subjects,
            garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
            additionalGarments: futureAdditionalGarments,
            additionalGarmentConstructions:
              futureAdditionalConstructionReconciliation.state,
            catalogInspection: futureCatalogInspection,
            constructionSubtotal:
              futureSummary.pricingSummary.garmentConstructionSubtotal,
          })}
          constructionSubtotal={
            futureSummary.pricingSummary.garmentConstructionSubtotal
          }
          orderType={futureOrderIdentity?.orderType ?? ctx.orderType}
          designSelections={activeCustomerDesignSelections}
          showAdditionalClothesCosts={showAdditionalClothesCosts}
          showTraditionalAccessories={showStudioTraditionalAccessories}
          selectedStyle={futureDesignStyleSelection.selectedStyle}
          additionalGarments={futureAdditionalGarments}
          additionalGarmentConstructionOptions={
            futureAdditionalGarmentConstructionOptions
          }
          onSingleSelect={handleFutureSingleCustomDetailSelect}
          onClearSelection={handleFutureCustomDetailClear}
          onConstructionSelect={handleFutureConstructionSelect}
          onToggleMultiSelect={handleFutureMultiCustomDetailToggle}
          onPersonalizedTextChange={handleFuturePersonalizedTextChange}
          onDecorativeFeatureEnable={handleFutureDecorativeFeatureEnable}
          onDecorativeFeatureDisable={handleFutureDecorativeFeatureDisable}
          onDecorativeFeatureGarmentAssign={
            handleFutureDecorativeFeatureGarmentAssign
          }
          onClearDecorativeFeatures={handleClearFutureDecorativeFeatures}
          onMonogramPlacementChange={handleFutureMonogramPlacementChange}
          onMonogramTextChange={handleFutureMonogramTextChange}
          onAccessoryToggle={handleFutureAccessoryToggle}
          onClearAccessories={handleClearFutureAccessories}
          onAddAdditionalGarment={handleAddFutureAdditionalGarment}
          additionalGarmentCustomDetailsRequest={
            additionalGarmentCustomDetailsRequest
          }
          allowAdditionalGarmentCustomDetailsPrompt={
            futureStageId === "custom_details" ||
            isAdditionalGarmentCustomDetailsChoiceSessionPhase(
              additionalGarmentFabricTransaction,
            )
          }
          onCompleteAdditionalGarmentCustomDetails={
            handleCompleteAdditionalGarmentCustomDetails
          }
          onCancelAdditionalGarmentCustomDetails={
            handleCancelAdditionalGarmentCustomDetails
          }
          removalTargets={futureGarmentRemovalTargets}
          onRequestGarmentRemoval={(target, trigger) =>
            openFutureGarmentRemovalDialog({
              target,
              originStage: futureStageId,
              opener: trigger,
            })
          }
          onChangeAdditionalGarmentFabric={handleChangeAdditionalGarmentFabric}
          onChangeAdditionalGarmentDesignStyle={
            handleOpenAdditionalGarmentDesignStyle
          }
          additionalGarmentDesignStyleLabelsByKey={
            additionalGarmentDesignStyleLabelsByKey
          }
          fabrics={fabrics}
          fabricAllocationState={fabricAllocationState}
          fabricAnnouncement={additionalGarmentFabricAnnouncement}
          fabricPersistentError={additionalGarmentFabricPersistentError}
          focusAdditionalGarmentKey={futureCustomDetailsFocusGarmentKey}
          additionalGarmentNavigationRequestId={
            futureAdditionalGarmentNavigationRequestId
          }
          onAdditionalGarmentNavigationHandled={(requestId) => {
            setFutureAdditionalGarmentNavigationRequestId((current) =>
              current === requestId ? null : current,
            );
          }}
          onViewAdditionalGarment={(garmentKey) => {
            setFutureCustomDetailsFocusGarmentKey(garmentKey);
            window.requestAnimationFrame(() => {
              const target = document.querySelector<HTMLElement>(
                `[data-parent-garment-key="${garmentKey}"]`,
              );
              target
                ?.querySelector<HTMLElement>("[data-added-garment-heading]")
                ?.scrollIntoView({ behavior: "smooth", block: "start" });
            });
          }}
          onBack={() =>
            handleBackDuringSummaryEdit(
              futureStageId === "custom_details"
                ? "design_style"
                : "custom_details",
            )
          }
          onContinue={
            futureStageId === "custom_details"
              ? handleOpenDormantPersonalizedAdditionsStage
              : handleOpenDormantMeasurementStage
          }
          orderSummary={
            embedPersistentLiveOrderSummary ? liveOrderSummaryCard : null
          }
        />
        </div>
      ) : futureStageId === "try_on" ? (
        <>
        {aiTryOnReturnTo ? (
          <AiTryOnBackLink
            stepName={
              DESIGN_STUDIO_STEPS.find((step) => step.id === aiTryOnReturnTo.stage)?.label ||
              "Design Studio"
            }
            onClick={handleAiTryOnBack}
          />
        ) : null}
        <DormantFutureAiTryOnStep
          workflow={futureAiTryOnWorkflow}
          skipAllowed
          onBack={() => handleBackDuringSummaryEdit("measurement")}
          onRetry={handleRetryDormantAiTryOn}
          onSkip={handleSkipDormantAiTryOn}
          onContinue={handleOpenDormantSummaryStage}
          availability={tryOnStepAvailability}
          missingInputs={[
            ...(!isFutureDesignSourceReadyForCustomDetails ? ["Design Style"] : []),
            ...(!futureScopedCustomDetailsReconciliation || !isFutureCustomDetailsStageReady
              ? ["Custom Details"]
              : []),
          ]}
          livePanel={
            aiTryOnControlsVisible(tryOnStepAvailability) &&
            futureAiTryOnInputFingerprint &&
            aiTryOnWearerTargets.length > 0 ? (
              <AiTryOnPhotoPanel
                targets={aiTryOnWearerTargets}
                generateEnabled={aiTryOnGenerationEnabled(tryOnStepAvailability)}
                onUploadAnotherDesign={(garmentKey) => {
                  const occurrence = futureDesignStyleStepProjection.occurrences.find((entry) => entry.target.garmentKey === garmentKey);
                  if (!occurrence) return;
                  setFutureActiveDesignStyleOccurrence(occurrence.target);
                  navigateToFutureStage("design_style");
                }}
                credentials={aiTryOnCredentials}
                triesPerOrder={tryOnKnownAvailability?.triesPerOrder ?? AI_TRY_ON_TRIES_PER_ORDER}
                initialTriesRemaining={tryOnKnownAvailability ? tryOnKnownAvailability.orderTriesRemaining : null}
                initialAccountTriesRemaining={tryOnKnownAvailability ? tryOnKnownAvailability.accountTriesRemaining : null}
                storedPreviews={tryOnKnownAvailability?.storedPreviews ?? []}
                loadStoredPreview={loadStoredAiTryOnPreview}
                deleteStoredPreview={deleteStoredAiTryOnPreview}
                onPreviewCreated={handleAiTryOnPreviewCreated}
                onUnavailable={() => aiTryOnAvailabilityState.reportUnavailable()}
                onGeneratingChange={setAiTryOnGenerating}
                jobScope={aiTryOnJobScope}
                sessionPhoto={aiTryOnSessionPhoto}
                onSessionPhotoChange={replaceAiTryOnSessionPhoto}
                sessionModelIdByWearer={aiTryOnModelIdByWearer}
                onSessionModelIdByWearerChange={setAiTryOnModelIdByWearer}
                sessionWearerId={aiTryOnSessionWearerId}
                onSessionWearerIdChange={setAiTryOnSessionWearerId}
                sessionMeasurementWearerId={aiTryOnSessionMeasurementWearerId}
                onSessionMeasurementWearerIdChange={setAiTryOnSessionMeasurementWearerId}
                sessionPreviews={aiTryOnSessionPreviews}
                onSessionPreviewsChange={(update) => setAiTryOnSessionPreviews(update)}
                sessionGallery={aiTryOnSessionGallery}
                onSessionGalleryChange={(update) => setAiTryOnSessionGallery(update)}
              />
            ) : undefined
          }
          generating={aiTryOnGenerating}
        />
        </>
      ) : futureStageId === "measurement" ? (
        <DormantFutureMeasurementStep
          wearerAssignmentPanel={(
            <WearerAssignmentPanel
              order={wearerOrderForPlan}
          presentation={measurementWearerAssignmentPresentation}
          activeWearerId={activeWearer?.wearerId || null}
          garments={futureMeasurementPhysicalGarments}
          garmentLabels={yourGarmentsConstructionDisplayLabelByGarmentKey}
          garmentTypeSelection={effectiveJourneyGarmentTypeSelection}
          additionalGarmentConstructions={designSelections.additionalGarmentConstructions}
          onSelectWearer={handleSelectMeasurementWearer}
          onAddWearer={(displayName, fitContext) => {
            const currentOrder = wearerOrderForPlanRef.current;
            const result = addWearer({
              order: currentOrder,
              physicalGarmentCount: futureMeasurementPhysicalGarments.length,
              displayName,
              fitContext,
            });
            if (result.status !== "updated") return;
            wearerOrderForPlanRef.current = result.order;
            setWearerOrder(result.order);
            const previousIds = new Set(
              currentOrder.wearers.map((wearer) => wearer.wearerId),
            );
            const addedWearer = result.order.wearers.find(
              (wearer) => !previousIds.has(wearer.wearerId),
            );
            const nextActiveId =
              addedWearer?.wearerId ||
              (activeWearerIdRef.current &&
              result.order.wearers.some(
                (wearer) => wearer.wearerId === activeWearerIdRef.current,
              )
                ? activeWearerIdRef.current
                : result.order.wearers[0]?.wearerId || null);
            activeWearerIdRef.current = nextActiveId;
            setActiveWearerId(nextActiveId);
            setHydratedMeasurementGarmentKey(null);
          }}
          onRenameWearer={(wearerId, displayName) => {
            const result = renameWearer(wearerOrderForPlanRef.current, wearerId, displayName);
            if (result.status === "updated") {
              wearerOrderForPlanRef.current = result.order;
              setWearerOrder(result.order);
            }
          }}
          onReorderWearers={(wearerIds) => {
            const result = reorderWearers(wearerOrderForPlanRef.current, wearerIds);
            if (result.status === "updated") {
              wearerOrderForPlanRef.current = result.order;
              setWearerOrder(result.order);
            }
          }}
          onDeleteWearer={(wearerId) => {
            const result = deleteWearer(wearerOrderForPlanRef.current, wearerId);
            if (result.status === "updated") {
              const nextOrder =
                result.order.wearers.length === 1
                  ? reconcileWearerOrder({
                      order: result.order,
                      garmentKeys: futureMeasurementPhysicalGarments.map(
                        (garment) => garment.garmentKey,
                      ),
                      compatibilityDemographic:
                        effectiveJourneyGarmentTypeSelection.demographic,
                      garments: futureMeasurementPhysicalGarments,
                      garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
                      additionalGarmentConstructions:
                        designSelections.additionalGarmentConstructions,
                    })
                  : result.order;
              wearerOrderForPlanRef.current = nextOrder;
              setWearerOrder(nextOrder);
              if (
                activeWearerIdRef.current === wearerId ||
                activeWearer?.wearerId === wearerId
              ) {
                const nextActiveId = nextOrder.wearers[0]?.wearerId || null;
                activeWearerIdRef.current = nextActiveId;
                setActiveWearerId(nextActiveId);
                setHydratedMeasurementGarmentKey(null);
              }
            }
            return result.status === "updated"
              ? { ...result, order: wearerOrderForPlanRef.current }
              : result;
          }}
          onAssignGarment={(garmentKey, wearerId) =>
            measurementGarmentToggleHandlers.assign(garmentKey, wearerId)
          }
          onUnassignGarment={(garmentKey) =>
            measurementGarmentToggleHandlers.unassign(garmentKey)
          }
          onCollapseToSolo={(options) => {
            const current = wearerOrderForPlanRef.current;
            const soleId = current.wearers[0]?.wearerId;
            const cleared =
              options?.clearSoleIdentity && current.wearers.length === 1 && soleId
                ? clearWearerIdentity(current, soleId)
                : null;
            const base =
              cleared && cleared.status === "updated" ? cleared.order : current;
            const nextOrder = reconcileWearerOrder({
              order: base,
              garmentKeys: futureMeasurementPhysicalGarments.map(
                (garment) => garment.garmentKey,
              ),
              compatibilityDemographic:
                effectiveJourneyGarmentTypeSelection.demographic,
              garments: futureMeasurementPhysicalGarments,
              garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
              additionalGarmentConstructions:
                designSelections.additionalGarmentConstructions,
            });
            wearerOrderForPlanRef.current = nextOrder;
            setWearerOrder(nextOrder);
            const soleWearerId = nextOrder.wearers[0]?.wearerId || null;
            activeWearerIdRef.current = soleWearerId;
            setActiveWearerId(soleWearerId);
            setHydratedMeasurementGarmentKey(null);
          }}
          onUnsavedNameWearerIdsChange={(wearerIds) => {
            setUnsavedWearerNameIds((current) =>
              current.length === wearerIds.length &&
              current.every((wearerId, index) => wearerId === wearerIds[index])
                ? current
                : [...wearerIds],
            );
          }}
          onPeopleUiChange={(open) => {
            setMeasurementPeopleUiOpen(open);
            if (open) setMeasurementResumePeopleExpanded(false);
          }}
          onAddGarment={handleMeasurementAddGarment}
              spareFabricCapacityAvailable={Boolean(remainingFabricCapacityOfferSignature)}
              initialPeopleExpanded={measurementResumePeopleExpanded}
            />
          )}
          plan={futureMeasurementPlan}
          state={reconciledFutureMeasurementState}
          restoredGarmentKey={hydratedMeasurementGarmentKey}
          orderMeasurementsComplete={tryOnUnlockedByMeasurements}
          physicalGarments={futureMeasurementPhysicalGarments}
          garmentLabels={yourGarmentsConstructionDisplayLabelByGarmentKey}
          multiPersonAssignmentActive={wearerOrderForPlan.wearers.length > 1}
          unassignedGarments={futureMeasurementPhysicalGarments.filter(
            (garment) => !wearerOrderForPlan.assignmentByGarmentKey[garment.garmentKey],
          )}
          otherWearerIncompleteLabels={measurementOtherWearerIncompleteLabels}
          emptyWearerLabels={measurementEmptyWearerLabels}
          activeWearerLabel={measurementActiveWearerLabel}
          activeWearerGarmentLabels={measurementActiveWearerGarmentLabels}
          wearerChips={measurementWearerChips}
          activeWearerId={activeWearer?.wearerId || null}
          onSelectWearer={handleSelectMeasurementWearer}
          copyableBodyMeasurementWearers={copyableBodyMeasurementWearers}
          onCopySharedBodyMeasurements={(sourceWearerId) => {
            if (futureMeasurementHydrationInvalid) return null;
            const targetWearerId =
              activeWearerIdRef.current || activeWearer?.wearerId;
            if (!targetWearerId) return null;
            const copied = copySharedBodyMeasurementsBetweenWearers({
              order: wearerOrderForPlanRef.current,
              sourceWearerId,
              targetWearerId,
            });
            if (
              copied.status !== "copied" ||
              !copied.previousTargetMeasurement
            ) {
              return null;
            }
            wearerOrderForPlanRef.current = copied.order;
            setWearerOrder(copied.order);
            return {
              copiedCount: copied.copiedCount,
              previousMeasurement: copied.previousTargetMeasurement,
            };
          }}
          onAssignUnassignedGarment={(garmentKey, wearerId) => {
            const garment = futureMeasurementPhysicalGarments.find(
              (candidate) => candidate.garmentKey === garmentKey,
            );
            if (!garment) return;
            const assigned = assignGarmentToWearer({
              order: wearerOrderForPlanRef.current,
              garmentKey,
              wearerId,
              garment,
              garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
              additionalGarmentConstructions:
                designSelections.additionalGarmentConstructions,
            });
            if (assigned.status !== "updated") return;
            const defaultRoute =
              reconciledFutureMeasurementState.route ?? "medium_risk";
            const nextOrder = {
              ...assigned.order,
              wearers: assigned.order.wearers.map((wearer) =>
                wearer.wearerId === wearerId
                  ? {
                      ...wearer,
                      measurement: {
                        ...(wearer.measurement.route
                          ? wearer.measurement
                          : setFutureMeasurementRoute(
                              wearer.measurement,
                              defaultRoute,
                            )),
                        activeGarmentKey: garmentKey,
                      },
                    }
                  : wearer,
              ),
            };
            wearerOrderForPlanRef.current = nextOrder;
            setWearerOrder(nextOrder);
            activeWearerIdRef.current = wearerId;
            setActiveWearerId(wearerId);
            setHydratedMeasurementGarmentKey(garmentKey);
          }}
          onAddPersonAndAssignGarment={(displayName, garmentKey) => {
            const defaultRoute =
              reconciledFutureMeasurementState.route ?? "medium_risk";
            const result = addPersonAndAssignGarment({
              order: wearerOrderForPlanRef.current,
              garments: futureMeasurementPhysicalGarments,
              garmentTypeSelection: effectiveJourneyGarmentTypeSelection,
              additionalGarmentConstructions:
                designSelections.additionalGarmentConstructions,
              displayName,
              garmentKey,
              defaultRoute,
            });
            if (result.status !== "updated") return;
            const nextOrder = {
              ...result.order,
              wearers: result.order.wearers.map((wearer) =>
                wearer.wearerId === result.wearerId
                  ? {
                      ...wearer,
                      measurement: {
                        ...(wearer.measurement.route
                          ? wearer.measurement
                          : setFutureMeasurementRoute(
                              wearer.measurement,
                              defaultRoute,
                            )),
                        activeGarmentKey: garmentKey,
                      },
                    }
                  : wearer,
              ),
            };
            wearerOrderForPlanRef.current = nextOrder;
            setWearerOrder(nextOrder);
            setUnsavedWearerNameIds((current) =>
              current.filter((id) => id !== result.wearerId),
            );
            activeWearerIdRef.current = result.wearerId;
            setActiveWearerId(result.wearerId);
            setHydratedMeasurementGarmentKey(garmentKey);
          }}
          groupFocusRequest={measurementGroupFocusRequest}
          onGroupFocusHandled={(requestId, found) => {
            setMeasurementGroupFocusRequest((current) =>
              current?.id === requestId ? null : current,
            );
            if (found) return;
            // Silent fallback: the ordinary top-of-Step-7 landing.
            futureStageNavigationRequestIdRef.current += 1;
            setFutureStageNavigationRequest(
              createDesignStudioNavigationRequest({
                id: futureStageNavigationRequestIdRef.current,
                stage: "measurement",
                target: getMainStageNavigationTarget(),
              }),
            );
          }}
          nextIncompleteWearer={measurementNextIncompleteWearer}
          onGoToWearer={handleSelectMeasurementWearer}
          hydrationInvalid={futureMeasurementHydrationInvalid}
          onChange={(state) => {
            if (futureMeasurementHydrationInvalid) return;
            const currentWearerId =
              activeWearerIdRef.current || activeWearer?.wearerId;
            if (!currentWearerId) return;
            const previousMeasurement =
              wearerOrderForPlanRef.current.wearers.find(
                (wearer) => wearer.wearerId === currentWearerId,
              )?.measurement ?? futureMeasurementState;
            const previousBagFilled = !isFutureMeasurementEnteredBagEmpty(
              getActiveFutureMeasurementEntered(previousMeasurement),
            );
            const nextBagEmpty = isFutureMeasurementEnteredBagEmpty(
              getActiveFutureMeasurementEntered(state),
            );
            if (
              hydratedMeasurementGarmentKey &&
              state.activeGarmentKey &&
              state.activeGarmentKey !== hydratedMeasurementGarmentKey
            ) {
              setHydratedMeasurementGarmentKey(null);
            }
            commitWearerMeasurement(currentWearerId, state);
            if (previousBagFilled && nextBagEmpty) {
              futureDraftAutosaveDelayMsRef.current = 0;
              setMeasurementPersistFlushNonce((current) => current + 1);
            }
          }}
          onRouteChange={handleFutureMeasurementRouteChange}
          onBack={() => handleBackDuringSummaryEdit("personalized_additions")}
          onContinue={handleOpenDormantAiTryOnStage}
        />
      ) : futureStageId === "summary" ? (
        <>
        {showLaterStageRemainingFabricCapacityPrompt ? (
          <FutureRemainingFabricCapacityOfferPrompt
            offers={remainingFabricCapacityOffers}
            fabrics={fabrics}
            onAddGarment={(allocationId) => {
              setRemainingFabricCapacityOfferRequestedAllocationId(allocationId);
              setRemainingFabricCapacityOfferRequested(true);
            }}
          />
        ) : null}
        <DormantFutureSummaryStep
          aiTryOnOrderPreviews={aiTryOnOrderPreviewsNode}
          summary={futureSummary}
          orderContext={customerOrderContextPresentation}
          inboundOrderType={futureOrderIdentity?.orderType ?? ctx.orderType}
          onBack={() => navigateToFutureStage("try_on")}
          onEditGarments={() => {
            beginSummaryEditReturn({ focusStageId: "garment_type" });
            navigateToFutureStage("garment_type");
          }}
          onEditFabrics={() => {
            beginSummaryEditReturn({ focusStageId: "fabric" });
            if (
              !garmentTypeStageCompletion.isComplete &&
              !isStageHistoricallyUnlocked("fabric")
            ) {
              navigateToFutureStage("garment_type", getValidationNavigationTarget());
              return;
            }
            navigateToFutureStage("fabric");
          }}
          onEditDesignStyle={() => {
            beginSummaryEditReturn({ focusStageId: "design_style" });
            if (
              !futureFabricStageCompletion.isComplete &&
              !isStageHistoricallyUnlocked("design_style")
            ) {
              navigateToFutureStage("fabric", getValidationNavigationTarget());
              return;
            }
            navigateToFutureStage("design_style");
          }}
          onEditCustomDetails={() => {
            beginSummaryEditReturn({ focusStageId: "custom_details" });
            if (
              (!futureFabricStageCompletion.isComplete ||
                !isFutureDesignSourceReadyForCustomDetails) &&
              !isStageHistoricallyUnlocked("custom_details")
            ) {
              navigateToFutureStage("design_style", getValidationNavigationTarget());
              return;
            }
            navigateToFutureStage("custom_details");
          }}
          onEditAiTryOn={() => {
            beginSummaryEditReturn({ focusStageId: "try_on" });
            navigateToFutureStage("try_on");
          }}
          onEditMeasurements={() => {
            beginSummaryEditReturn({ focusStageId: "measurement" });
            navigateToFutureStage("measurement");
          }}
          onEditMeasurementGroup={(target) => {
            beginSummaryEditReturn({ focusStageId: "measurement" });
            navigateToFutureStage(
              "measurement",
              getMeasurementGroupNavigationTarget(target),
            );
          }}
          onEditGarment={handleSummaryEditGarment}
          onChangeGarmentFabric={handleSummaryChangeGarmentFabric}
          onRemoveGarmentFabric={handleSummaryRemoveGarmentFabric}
          onChangeGarmentDesignStyle={handleSummaryChangeGarmentDesignStyle}
          onRemoveGarmentDesignStyle={handleSummaryRemoveGarmentDesignStyle}
          onEditGarmentCustomDetails={handleSummaryEditGarmentCustomDetails}
          canContinueToShipping={isFutureShippingUnlocked}
          onContinueToShipping={handleOpenDormantShippingStage}
          shippingResolution={futureShippingResolution}
          removalTargets={futureGarmentRemovalTargets}
          onRequestGarmentRemoval={(target, trigger) =>
            openFutureGarmentRemovalDialog({
              target,
              originStage: "summary",
              opener: trigger,
            })
          }
          onRequestCancelOrder={
            canCancelFutureOrderDraft
              ? handleRequestCancelFutureOrder
              : undefined
          }
        />
        </>
      ) : futureStageId === "shipping" ? (
        <>
          {futurePaymentReviewTransitionBlockers[0] && (
            <div
              tabIndex={-1}
              role="alert"
              data-future-payment-review-blocker={
                futurePaymentReviewTransitionBlockers[0].code
              }
              className="mb-4 scroll-mt-28 rounded-2xl border border-heritage-gold/35 bg-heritage-gold/8 p-4 text-sm text-heritage-ink/75 outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold"
            >
              {futurePaymentReviewTransitionBlockers[0].message}
            </div>
          )}
          <DormantFutureShippingStep
            state={futureShippingResolution.state}
            resolution={futureShippingResolution}
            selectedDesignPrice={futureSelectedDesignPrice}
            garmentCount={futureGarmentPieceCount}
            orderType={futureOrderIdentity?.orderType ?? ctx.orderType}
            onChange={setFutureShippingState}
            onRefreshQuote={handleRefreshDormantShippingQuote}
            onBack={() => navigateToFutureStage("summary")}
            canContinueToReview={isFutureShippingStepComplete(
              futureShippingResolution,
            )}
            priceEvaluationPending={futureSummary.status === "pricing_pending"}
            onEditPersonalizedAdditions={() =>
              navigateToFutureStage("personalized_additions")
            }
            onContinueToReview={handleOpenDormantPaymentReviewStage}
            reviewBlockedMessage={
              communityBatchClosed ? COMMUNITY_BATCH_CLOSED_REVIEW_MESSAGE : null
            }
            reviewCheckingMessage={
              communityBatchChecking ? COMMUNITY_BATCH_CHECKING_MESSAGE : null
            }
          />
        </>
      ) : futureStageId === "payment" ? (
        futurePaymentReviewHandoff ? (
          <DormantFuturePaymentReviewStep
            result={futurePaymentReviewHandoff}
            aiTryOnOrderPreviews={aiTryOnOrderPreviewsNode}
            orderContext={customerOrderContextPresentation}
            inboundOrderType={futureOrderIdentity?.orderType ?? ctx.orderType}
            survivorSummary={futureSummary}
            removalTargets={futureGarmentRemovalTargets}
            onRequestGarmentRemoval={(target, trigger) =>
              openFutureGarmentRemovalDialog({
                target,
                originStage: "payment",
                opener: trigger,
              })
            }
            onBack={() => navigateToFutureStage("shipping")}
            onEditStage={(stage) => {
              if (
                stage === "garment_type" ||
                stage === "fabric" ||
                stage === "design_style" ||
                stage === "custom_details" ||
                stage === "personalized_additions" ||
                stage === "try_on" ||
                stage === "measurement" ||
                stage === "shipping"
              ) {
                beginSummaryEditReturn({
                  focusStageId: stage,
                  returnStageId: "payment",
                });
              }
              navigateToFutureStage(stage);
            }}
            onPay={handlePayFutureOrderV2}
            onParkCompleteOrder={handleParkFutureOrderV2InCart}
            communityBatchClosed={communityBatchClosed}
            communityBatchChecking={communityBatchChecking}
            parkCompleteOrderStatus={futureOrderV2AddToCartStatus}
            onStartAnotherOrder={handleStartAnotherOrderAfterCartPark}
            onRequestCancelOrder={
              canCancelFutureOrderDraft
                ? handleRequestCancelFutureOrder
                : undefined
            }
            onRetryPaymentRecord={handleRetryFutureOrderV2PaymentRecord}
            onViewDashboard={() => useAppStore.getState().setActiveTab("dashboard")}
            onSignInToPay={handleSignInToPayFutureOrderV2}
          />
        ) : null
      ) : null}
          <div
            ref={futureStageBottomTargetRef}
            data-design-studio-stage-bottom-target="true"
            tabIndex={-1}
            className="h-px w-full outline-none"
          />
        </section>
        {showShellLiveOrderSummary ? (
          <div data-studio-step-sidebar="true" className={DESIGN_STUDIO_STEP_SIDEBAR_CLASS}>
            {liveOrderSummaryCard}
          </div>
        ) : null}
      </div>
      <AiTryOnBackgroundToasts
        toasts={aiTryOnScopedJobs
          .filter((job) => job.status !== "running" && job.toast === "open")
          .map((job) => ({
            // Names come from the order as it is now (also after a reload).
            job: {
              ...job,
              wearerName:
                aiTryOnPreviewTargets(aiTryOnWearerTargets).length > 1
                  ? aiTryOnPreviewTargets(aiTryOnWearerTargets).find((entry) => entry.wearerId === job.wearerId)?.label ??
                    job.wearerName
                  : null,
            },
            kind: (() => {
              const current = aiTryOnPreviewTargets(aiTryOnWearerTargets).find((entry) => entry.wearerId === job.wearerId);
              return aiTryOnToastKind(
                job,
                current && aiTryOnPreviewFingerprintIsCurrent(current, job.inputFingerprint)
                  ? job.inputFingerprint
                  : current?.inputFingerprint,
              );
            })(),
          }))}
        onView={openAiTryOnForWearer}
        onRetry={openAiTryOnForWearer}
        onClose={(wearerId) => aiTryOnBackgroundJobs.closeToast(wearerId)}
      />
      <DesignStudioScrollFabHost
        stageLabel={currentStageLabel}
        topTargetRef={futureStageNavigationTargetRef}
        bottomTargetRef={futureStageBottomTargetRef}
      />
      {showRemainingFabricCapacityOffer && (
        <FutureRemainingFabricCapacityOfferCard
          offers={remainingFabricCapacityOffers}
          fabrics={fabrics}
          eligibleGarmentTypes={remainingFabricCapacityOfferGarmentTypes}
          lockedAllocationId={remainingFabricCapacityLockedAllocationId}
          showContinueToDesignStyle={futureStageId === "fabric"}
          onDismiss={() => {
            closeRemainingFabricCapacityOfferRequest();
            setDismissedRemainingFabricCapacityOfferKeys((current) =>
              new Set([...current, remainingFabricCapacityOfferSignature]),
            );
          }}
          onContinue={() => {
            closeRemainingFabricCapacityOfferRequest();
            setDismissedRemainingFabricCapacityOfferKeys((current) =>
              new Set([...current, remainingFabricCapacityOfferSignature]),
            );
            navigateToFutureStage("design_style");
          }}
          onAddAdditionalGarment={(garmentType, allocationId) => {
            closeRemainingFabricCapacityOfferRequest();
            setDismissedRemainingFabricCapacityOfferKeys((current) =>
              new Set([...current, remainingFabricCapacityOfferSignature]),
            );
            handleAddFutureAdditionalGarment(garmentType, null, {
              origin: "remaining_fabric_capacity_offer",
              offerSignature: remainingFabricCapacityOfferSignature,
              allocationId,
            });
          }}
        />
      )}
      {futureLengthSwitchFabricPicker &&
        futureLengthSwitchFabricPreview &&
        futureStageId === "custom_details" && (
        <FutureAdditionalGarmentFabricDialog
          transaction={{
            transactionId: 0,
            phase: "catalogue",
            origin: "change_existing",
            garmentKey: futureLengthSwitchFabricPicker.parentGarmentKey,
            garmentType: futureLengthSwitchFabricPicker.plan.toGarmentType,
          }}
          eyebrow={null}
          fabrics={fabrics}
          garmentTypeSelection={futureLengthSwitchFabricPreview.garmentTypeSelection}
          fabricAllocationState={
            futureLengthSwitchFabricPicker.plan.fabricAllocationStateWithoutGarment
          }
          requiredPhysicalOccurrences={
            futureLengthSwitchFabricPreview.requiredPhysicalOccurrences
          }
          errorMessage={futureLengthSwitchFabricPicker.errorMessage}
          // Pre-selected when it can still hold the garment at its new length.
          preselectedFabricCode={futureLengthSwitchFabricPicker.plan.fromFabricCode}
          cancelLabel="Cancel, Keep Standard Length"
          onSelectFabric={(fabricCode) =>
            handleFutureLengthSwitchFabricChoice({ kind: "fabric", fabricCode })
          }
          onSelectExistingAllocation={(allocationId) =>
            handleFutureLengthSwitchFabricChoice({
              kind: "allocation",
              allocationId,
            })
          }
          // Closing without a pick keeps the previous option and fabric.
          onCancel={() => setFutureLengthSwitchFabricPicker(null)}
        />
      )}
      {showAdditionalGarmentFabricDialog &&
        additionalGarmentFabricTransaction && (
        <FutureAdditionalGarmentFabricDialog
          transaction={additionalGarmentFabricTransaction}
          fabrics={fabrics}
          garmentTypeSelection={effectiveJourneyGarmentTypeSelection}
          fabricAllocationState={fabricAllocationState}
          requiredPhysicalOccurrences={fabricTransactionPhysicalOccurrences}
          normalizedCustomDetailCatalog={normalizedGarmentTypeCatalog}
          errorMessage={additionalGarmentFabricError}
          onSelectSleeveOption={(optionId) =>
            handleAdditionalGarmentSelectSleeveOption({
              transactionId:
                additionalGarmentFabricTransaction.transactionId,
              garmentKey: additionalGarmentFabricTransaction.garmentKey,
              optionId,
              occurrenceGeneration:
                additionalGarmentFabricTransaction.occurrenceGeneration,
            })
          }
          onSelectFabric={(fabricCode) =>
            handleAdditionalGarmentSelectFabric({
              transactionId:
                additionalGarmentFabricTransaction.transactionId,
              garmentKey: additionalGarmentFabricTransaction.garmentKey,
              fabricCode,
              occurrenceGeneration:
                additionalGarmentFabricTransaction.occurrenceGeneration,
            })
          }
          onSelectExistingAllocation={(allocationId) =>
            handleAdditionalGarmentSelectExistingAllocation({
              transactionId:
                additionalGarmentFabricTransaction.transactionId,
              garmentKey: additionalGarmentFabricTransaction.garmentKey,
              allocationId,
              occurrenceGeneration:
                additionalGarmentFabricTransaction.occurrenceGeneration,
            })
          }
          onCancel={() =>
            handleCancelAdditionalGarmentFabricDialog({
              transactionId:
                additionalGarmentFabricTransaction.transactionId,
              garmentKey: additionalGarmentFabricTransaction.garmentKey,
              occurrenceGeneration:
                additionalGarmentFabricTransaction.occurrenceGeneration,
            })
          }
        />
      )}
      {showAdditionalGarmentDesignStyleDialog &&
        additionalGarmentFabricTransaction && (
          <FutureAdditionalGarmentDesignStyleDialog
            garmentType={additionalGarmentFabricTransaction.garmentType}
            garmentKey={additionalGarmentFabricTransaction.garmentKey}
            catalogueEntries={additionalGarmentDesignStyleCatalogueEntries}
            assigning={additionalGarmentDesignStyleAssigning}
            errorMessage={additionalGarmentDesignStyleError}
            onSelectStyle={handleAssignAdditionalGarmentDesignStyle}
            onCancel={handleCancelAdditionalGarmentDesignStyleDialog}
          />
        )}
      {futureGarmentRemovalDialogRequest && (
        <FutureGarmentRemovalConfirmationDialog
          target={futureGarmentRemovalDialogRequest.target}
          confirming={futureGarmentRemovalDialogConfirming}
          terminalError={futureGarmentRemovalDialogError}
          onCancel={cancelFutureGarmentRemovalDialog}
          onConfirm={confirmFutureGarmentRemoval}
        />
      )}
      {summaryFabricChangePending && (
        <SummaryFabricChangeDependencyDialog
          garmentLabel={summaryFabricChangePending.garmentLabel}
          onCancelChange={() => setSummaryFabricChangePending(null)}
          onChooseNewDesignStyle={handleSummaryFabricChangeProceed}
        />
      )}
      {futureOrderCancelDialogOpen && (
        <FutureOrderCancelConfirmationDialog
          confirming={futureOrderCancelConfirming}
          onKeepOrder={() => {
            if (!futureOrderCancelConfirming) {
              setFutureOrderCancelDialogOpen(false);
            }
          }}
          onConfirmCancel={handleConfirmCancelFutureOrder}
        />
      )}
      {privateBatchMinModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="private-batch-minimum-title"
          data-testid="private-batch-minimum-modal"
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-heritage-ink/45 p-4"
          onClick={() => setPrivateBatchMinModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-heritage-gold/25 bg-white p-6 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <h2
              id="private-batch-minimum-title"
              className="font-serif text-xl font-bold text-heritage-green"
            >
              Private Batch minimum
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-heritage-ink/70">
              Private Batch requires at least 10 garments (you currently have{" "}
              {step1SelectedGarmentCount} selected). Orders under
              10 garments include the €131.25 Lagos → Eindhoven shipping charge
              — the same as an Individual Order.
            </p>
            <p className="mt-2 text-xs leading-relaxed text-heritage-ink/60">
              You can add more garments here on Step 1 or add additional
              garments and wearers in later steps to reach 10 garments and waive
              the €131.25 shipping fee.
            </p>
            <div className="mt-6 flex flex-col gap-2">
              <button
                type="button"
                data-testid="private-batch-min-add-more"
                onClick={() => setPrivateBatchMinModalOpen(false)}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-heritage-green/25 px-4 text-sm font-bold text-heritage-green transition hover:bg-heritage-green hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
              >
                Add More Garments
              </button>
              {computedActiveBatch && onJoinCommunityBatch ? (
                <button
                  type="button"
                  data-testid="private-batch-min-switch-community"
                  onClick={() => {
                    setPrivateBatchMinModalOpen(false);
                    onJoinCommunityBatch(computedActiveBatch);
                  }}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-heritage-gold/40 bg-heritage-cream/40 px-4 text-sm font-bold text-heritage-green transition hover:bg-heritage-gold/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
                >
                  Switch to Community Batch
                </button>
              ) : null}
              <button
                type="button"
                data-testid="private-batch-min-continue"
                onClick={() => {
                  setPrivateBatchMinModalOpen(false);
                  navigateToFutureStage("fabric");
                }}
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-heritage-green px-4 text-sm font-bold text-white transition hover:bg-heritage-green/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold focus-visible:ring-offset-2"
              >
                Continue (+€131.25 shipping)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </DesignStudioBlockingOverlayProvider>
    <SavedOrderConfirmationDialog
      open={saveOrderConfirmationOpen}
      restoreFocusTo={saveOrderRestoreFocus}
      onContinue={() => setSaveOrderConfirmationOpen(false)}
      onStartNewOrder={() => {
        setSaveOrderConfirmationOpen(false);
        // The new order must never update the order that was just saved.
        linkedSavedOrderIdRef.current = null;
        clearAiTryOnSessionMemory();
        onStartFreshIndividualOrder?.();
      }}
    />
    </SaveOrderActionProvider>
  );
}
