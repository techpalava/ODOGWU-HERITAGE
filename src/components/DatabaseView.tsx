import { AdminAiTryOnReset } from "./AdminAiTryOnReset";
import { AdminAiTryOnUsage } from "./AdminAiTryOnUsage";
import { AI_TRY_ON_ADMIN_TAB_STORAGE_KEY } from "../services/aiTryOnAdminUsage";
import { AuthorizationEngine } from "../engine/AuthorizationEngine";
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from "react";
import {
  garmentDemographicByKeyFromGarments,
  garmentTypeByKeyFromFabricAllocations,
  projectTailoringMeasurementReadout,
} from "../utils/tailoringMeasurementProjection";
import { motion, AnimatePresence } from "motion/react";
import {
  Database,
  Search,
  Layers,
  BookOpen,
  Info,
  Plus,
  Edit2,
  Trash2,
  User,
  Users,
  Shirt,
  Layers2,
  Sliders,
  ClipboardList,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  AlertTriangle,
  Check,
  X,
  Tag,
  Upload,
  Image,
  Download,
  Puzzle,
  FileText,
  Copy,
  ListCollapse,
  Pen,
  Printer,
  Star,
  MessageSquare,
} from "lucide-react";
import {
  Fabric,
  StyleCategory,
  Customer,
  CustomGroup,
  MasterOrder,
  Showpiece,
  CommunityPhoto,
  Batch,
  BusinessSettings,
  FutureDiscount,
  DiscountSettings,
  DiscountPlanningRule,
  CanonicalPhysicalGarmentType,
  DesignStyleCategory,
  FabricGarmentType,
  OutfitType,
} from "../types";
import {
  ALL_CUSTOM_DETAIL_SELECTION_GROUPS,
  CUSTOM_DETAIL_SELECTION_GROUPS,
} from "../config/GarmentDetailsConfig";
import odogwuLogo from "../assets/images/odogwu_logo_1782556303014.jpg";
import { BusinessIntelligenceEngine } from "../engine/BusinessIntelligenceEngine";
import { CapacityService } from "../services/CapacityService";
import { useAppStore } from "../store/useAppStore";
import { useReferenceDataFallback } from "../hooks/useReferenceData";
import {
  clampDepositPercentage,
  PRICING_CURRENCY,
  PRICING_CURRENCY_SYMBOL,
} from "../utils/money";
import {
  BATCH_FLAT_RATE_EUR_PER_GARMENT,
  BATCH_MINIMUM_GARMENTS,
} from "../utils/shippingPricing";
import { presentFutureOrderV2History, unwrapDocumentProjection } from "../utils/futureOrderV2History";
import {
  adminOrderPaymentState,
  matchesAdminPaymentFilter,
  summarizeAdminDocumentationOrders,
  type AdminPaymentFilter,
} from "../utils/futureOrderV2AdminPayment";
import {
  applyCustomerDetailsToMatchingOrders,
  ensureLegacyOrderEditorShape,
  formatAdminShippingStatus,
  legacyTrackingId,
  presentLegacyMasterOrderRow,
  replaceOrderByTrackingId,
} from "../utils/masterOrderAdmin";
import { buildProductionManifestCsv } from "../utils/productionManifestCsv";
import { PersonalizedAdditionContactScript } from "./PersonalizedAdditionContactScript";
import { workshopDeliveryDateInputValue } from "../utils/customerWorkshopProgress";
import { FutureOrderV2AdminPaymentCell } from "./FutureOrderV2AdminPaymentCell";
import { AdminAiTryOnOrderImage } from "./AiTryOnOrderImagePanel";

interface DatabaseViewProps {
  customers: Customer[];
  setCustomers: React.Dispatch<React.SetStateAction<Customer[]>>;
  styles: StyleCategory[];
  setStyles: React.Dispatch<React.SetStateAction<StyleCategory[]>>;
  fabrics: Fabric[];
  setFabrics: React.Dispatch<React.SetStateAction<Fabric[]>>;
  customGroups: CustomGroup[];
  setCustomGroups: React.Dispatch<React.SetStateAction<CustomGroup[]>>;
  orders: MasterOrder[];
  setOrders: React.Dispatch<React.SetStateAction<MasterOrder[]>>;
  showpieces?: Showpiece[];
  setShowpieces?: React.Dispatch<React.SetStateAction<Showpiece[]>>;
  communityPhotos?: CommunityPhoto[];
  setCommunityPhotos?: React.Dispatch<React.SetStateAction<CommunityPhoto[]>>;
  batches: Batch[];
  setBatches: React.Dispatch<React.SetStateAction<Batch[]>>;
  businessSettings: BusinessSettings;
  setBusinessSettings: React.Dispatch<React.SetStateAction<BusinessSettings>>;
  initialTab?: TabType;
  onInitialTabApplied?: () => void;
}

import { compressImage } from "../utils/imageUtils";
import {
  getPaginationPageItems,
  paginateDesignStyleEntries,
} from "../utils/designStylePagination";
import { getClosestColorName } from "../utils/colorMatcher";
import {
  generateFabricNameSuggestionsFromTraits,
  generateLocalFabricNames,
  type FabricNameSuggestionItem,
} from "../lib/fabricNamingEngine";
import { FabricService } from "../services/fabricService";
import {
  compareFabricCodesForAdmin,
  normalizeFabricCode,
  suggestInitialFabricCode,
  validateFabricCode,
} from "../utils/fabricCatalogueCode";
import { StorageService } from "../services/storageService";
import { ImageService } from "../services/imageService";
import {
  DesignStyleAuthorityService,
  type AdminDesignStyleSnapshot,
} from "../services/designStyleAuthorityService";
import { DesignStyleCategoryService } from "../services/designStyleCategoryService";
import {
  DESIGN_STYLE_CATEGORY_MAX_PER_STYLE,
  getCategoryUsageCountById,
  normalizeDesignStyleCategoryLookupKey,
  normalizeDesignStyleCategoryName,
  resolveMirroredDesignCategories,
  slugifyDesignStyleCategoryId,
  sortDesignStyleCategories,
  validateDesignStyleCategoryName,
} from "../utils/designStyleCategories";
import {
  cloneReferenceComposition,
  createDefaultDesignStyleAuthorityMetadata,
  getDesignStyleAuthorityMetadata,
  type DesignStyleAdminProjection,
  type DesignStyleLifecycle,
} from "../utils/designStyleAuthority";
import {
  DESIGN_STYLE_SLEEVE_OPTIONS,
  getDesignStyleSleeveOptionLabel,
  type DesignStyleSleeveOption,
} from "../utils/designStyleSleeveOption";
import { describeDesignStyleSaveFailure } from "../utils/designStylePublication";
import { getNextDesignStyleId } from "../utils/designStyleId";
import {
  ADMIN_DESIGN_STYLE_SORT_OPTIONS,
  DEFAULT_ADMIN_DESIGN_STYLE_SORT,
  sortAdminDesignStyles,
  type AdminDesignStyleSortMode,
} from "../utils/designStyleAdminSort";
import { customerCatalogueLabel } from "../utils/customerCatalogueLabel";
import { DEFAULT_BUSINESS_SETTINGS } from "../data/mockData";
import {
  ADAPTABLE_DESIGN_STYLE_GARMENT_TYPES,
  applyOutfitTypeToStyleDraft,
  createDefaultDesignStyleDraft,
  DEFAULT_ADMIN_STYLE_COMPOSITION,
  DEFAULT_ADMIN_STYLE_OUTFIT_TYPE,
  deriveFeaturesMaleAndFemale,
  deriveRepresentedGendersFromStyleAudience,
  formatDerivedGarmentCompositionLabel,
  mergeOutfitTypesWithDefaults,
  resolveDesignStyleGenderOptions,
  resolveGroupedOutfitTypeOptions,
  getDefaultOutfitTypeForGender,
  getUnifiedStyleGarmentTypes,
  syncUnifiedStyleGarmentComposition,
  toggleUnifiedStyleGarmentType,
} from "../utils/designStyleAdminDefaults";
import { DesignStyleDecorativePriceOverrides } from "./DesignStyleDecorativePriceOverrides";
import { getCurrentCommunityBatch } from "../utils/batchUtils";
import { collection, onSnapshot, deleteDoc, doc, setDoc, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "../services/firebase";
import {
  FUTURE_ORDER_V2_PAYMENT_COLLECTION,
  getFutureOrderV2ProviderTransactionId,
  parseFutureOrderV2PaymentRecord,
  type FutureOrderV2PaymentRecord,
} from "../utils/futureOrderV2PaymentRecord";
import {
  appendWorkshopStageHistory,
  FUTURE_ORDER_V2_WORKSHOP_COLLECTION,
  parseFutureOrderV2WorkshopProgress,
  resolveWorkshopPickupPin,
  workshopDispatchLabel,
  workshopStageStatus,
  type FutureOrderV2WorkshopProgress,
} from "../utils/futureOrderV2WorkshopProgress";
import {
  parsePersistedFutureOrderV2,
  type PersistedFutureOrderV2,
} from "../utils/futureOrderV2PersistenceContract";
import {
  buildGarmentOrderOverviewFromV2Order,
  type GarmentOrderOverviewAudience,
} from "../utils/garmentOrderOverview";
import { GarmentOrderOverviewDialog } from "./GarmentOrderOverviewSheet";
import {
  buildPersonalizedPriceOrderLink,
  contactScriptForPricedLine,
  evaluatePersonalizedAddition,
  FUTURE_ORDER_V2_NOTIFICATION_OUTBOX_COLLECTION,
  FUTURE_ORDER_V2_PERSONALIZED_PRICE_COLLECTION,
  listPersonalizedEvaluationSeeds,
  listTailorPricablePersonalizedLines,
  personalizedAdditionOpsStatusLabel,
  parseEuroAmountToCents,
  parseFutureOrderV2PersonalizedPrice,
  presentPersonalizedAdditionSettlement,
  reportedPaidTotalCents,
  type FutureOrderV2PersonalizedPriceRecord,
  type PersonalizedEvaluationSeed,
} from "../utils/futureOrderV2PersonalizedPrice";
import { BatchManagementPanel } from "./BatchManagementPanel";
import AdminReviewsPanel from "./AdminReviewsPanel";
import AdminSiteFeedbackPanel from "./AdminSiteFeedbackPanel";
import {
  getFabricGarmentLabel,
} from "../engine/FabricCapacityEngine";
import {
  FABRIC_GARMENT_CAPACITY_UNITS,
  INTERNAL_FABRIC_UNITS_PER_FABRIC,
  STYLE_BASE_GARMENT_TYPES,
} from "../config/StyleFabricCapacityConfig";

type TabType =
  | "documentation"
  | "users"
  | "styles"
  | "fabrics"
  | "batches"
  | "orders"
  | "showpieces"
  | "photos"
  | "reviews"
  | "feedback"
  | "settings"
  | "media"
  | "plugins"
  | "audit"
  | "roles"
  | "operations"
  | "compliance";


export default function DatabaseView({
  customers,
  setCustomers,
  styles,
  setStyles: _setStyles,
  fabrics,
  setFabrics: _setFabrics,
  customGroups: _customGroups,
  setCustomGroups: _setCustomGroups,
  orders,
  setOrders,
  showpieces = [],
  setShowpieces,
  communityPhotos: _communityPhotos = [],
  setCommunityPhotos,
  batches,
  setBatches,
  businessSettings,
  setBusinessSettings,
  initialTab,
  onInitialTabApplied,
}: DatabaseViewProps) {
  const genderOptionsCollection = useReferenceDataFallback("genders", [
    { value: "male", label: "Men's Collection" },
    { value: "female", label: "Women's Collection" },
    { value: "unisex", label: "Unisex Collection" },
    { value: "family", label: "Family Collection" },
  ]);

  const fabricCategoryOptions = useReferenceDataFallback("fabric_categories", [
    { value: "HiTarget Ankara", label: "HiTarget Ankara" },
    { value: "Hollandis Ankara", label: "Hollandis Ankara" },
    { value: "Kampala", label: "Kampala" },
    { value: "Aso-Oke", label: "Aso-Oke" },
    { value: "Adire", label: "Adire" },
    { value: "Isiagu (Akwa-Oche)", label: "Isiagu (Akwa-Oche)" },
    { value: "Lace", label: "Lace" },
  ]);

  const [activeTab, setActiveTab] = useState<TabType>(() => {
    if (initialTab) return initialTab;
    if (typeof window === "undefined") return "documentation";
    try {
      if (window.sessionStorage.getItem(AI_TRY_ON_ADMIN_TAB_STORAGE_KEY) !== "settings") return "documentation";
      window.sessionStorage.removeItem(AI_TRY_ON_ADMIN_TAB_STORAGE_KEY);
      return "settings";
    } catch {
      return "documentation";
    }
  });

  useEffect(() => {
    if (!initialTab) {
      return;
    }

    setActiveTab(initialTab);
    onInitialTabApplied?.();
  }, [initialTab, onInitialTabApplied]);
  const [futureOrderV2PaymentsByOrderId, setFutureOrderV2PaymentsByOrderId] =
    useState<ReadonlyMap<string, FutureOrderV2PaymentRecord>>(new Map());
  useEffect(() => {
    if (activeTab !== "orders") return;
    return onSnapshot(
      collection(db, FUTURE_ORDER_V2_PAYMENT_COLLECTION),
      (snapshot) => {
        const records = new Map<string, FutureOrderV2PaymentRecord>();
        snapshot.docs.forEach((paymentDoc) => {
          const record = parseFutureOrderV2PaymentRecord(paymentDoc.data());
          if (record && record.orderId === paymentDoc.id) {
            records.set(record.orderId, record);
          }
        });
        setFutureOrderV2PaymentsByOrderId(records);
      },
      (error) => {
        console.error("Error subscribing to V2 order payments:", error);
      },
    );
  }, [activeTab]);
  const [futureOrderV2WorkshopByOrderId, setFutureOrderV2WorkshopByOrderId] =
    useState<ReadonlyMap<string, FutureOrderV2WorkshopProgress>>(new Map());
  useEffect(() => {
    if (activeTab !== "orders") return;
    return onSnapshot(
      collection(db, FUTURE_ORDER_V2_WORKSHOP_COLLECTION),
      (snapshot) => {
        const records = new Map<string, FutureOrderV2WorkshopProgress>();
        snapshot.docs.forEach((progressDoc) => {
          const record = parseFutureOrderV2WorkshopProgress(progressDoc.data());
          if (record && record.orderId === progressDoc.id) {
            records.set(record.orderId, record);
          }
        });
        setFutureOrderV2WorkshopByOrderId(records);
      },
      (error) => {
        console.error("Error subscribing to V2 workshop progress:", error);
      },
    );
  }, [activeTab]);
  const [futureOrderV2PersonalizedPricesByOrderId, setFutureOrderV2PersonalizedPricesByOrderId] =
    useState<ReadonlyMap<string, FutureOrderV2PersonalizedPriceRecord>>(new Map());
  useEffect(() => {
    if (activeTab !== "orders") return;
    return onSnapshot(
      collection(db, FUTURE_ORDER_V2_PERSONALIZED_PRICE_COLLECTION),
      (snapshot) => {
        const records = new Map<string, FutureOrderV2PersonalizedPriceRecord>();
        snapshot.docs.forEach((priceDoc) => {
          const record = parseFutureOrderV2PersonalizedPrice(priceDoc.data());
          if (record && record.orderId === priceDoc.id) {
            records.set(record.orderId, record);
          }
        });
        setFutureOrderV2PersonalizedPricesByOrderId(records);
      },
      (error) => {
        console.error("Error subscribing to personalized prices:", error);
      },
    );
  }, [activeTab]);
  const [settingsSubTab, setSettingsSubTab] = useState<
    "rules" | "discounts" | "pricing_engine"
  >("rules");
  const [editingFutureDiscount, setEditingFutureDiscount] =
    useState<FutureDiscount | null>(null);
  const [isAddingFutureDiscount, setIsAddingFutureDiscount] = useState(false);
  const {
    currentUser,
    customDetailCatalog,
    setCustomDetailCatalog,
    mediaLibrary,
    plugins,
    auditLogs,
    roles,
  } = useAppStore();
  const canManageOrders = AuthorizationEngine.canManageOrders(currentUser);
  const canViewProductionOrders =
    canManageOrders || AuthorizationEngine.canUpdateProductionStatus(currentUser);
  const canExportReports = AuthorizationEngine.canExportReports(currentUser);

  // Land non-admin tailor / production staff directly on Production Orders.
  useEffect(() => {
    if (!initialTab && canViewProductionOrders && !canManageOrders && activeTab === "documentation") {
      setActiveTab("orders");
    }
  }, [initialTab, canViewProductionOrders, canManageOrders, activeTab]);

  // Search states for each table
  const [userSearch, setUserSearch] = useState("");
  const [styleSubTab, setStyleSubTab] = useState<
    "styles" | "drafts" | "add" | "categories" | "catalogue"
  >("styles");
  const [styleSearch, setStyleSearch] = useState("");
  const [styleCategoryFilter, setStyleCategoryFilter] = useState<string>("all");
  const [adminDesignStyleCategories, setAdminDesignStyleCategories] = useState<
    DesignStyleCategory[]
  >([]);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryDescription, setNewCategoryDescription] = useState("");
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(
    null,
  );
  const [editingCategoryName, setEditingCategoryName] = useState("");
  const [editingCategoryDescription, setEditingCategoryDescription] =
    useState("");
  const [adminStyles, setAdminStyles] = useState<DesignStyleAdminProjection[]>([]);
  const [adminStylesLoadState, setAdminStylesLoadState] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [adminStylesLoadError, setAdminStylesLoadError] = useState<string | null>(
    null,
  );
  const [adminStyleDiagnostics, setAdminStyleDiagnostics] = useState<
    AdminDesignStyleSnapshot["diagnostics"]
  >([]);
  const [catalogSearch, setCatalogSearch] = useState("");
  const [editingCatalogOption, setEditingCatalogOption] = useState<any>(null);
  const [isNewCatalogOption, setIsNewCatalogOption] = useState(false);
  const catalogEditorRef = useRef<HTMLDivElement>(null);
  const [fabricSearch, setFabricSearch] = useState("");
  const [batchSearch, setBatchSearch] = useState("");
  const [orderSearch, setOrderSearch] = useState("");
  const [orderPaymentFilter, setOrderPaymentFilter] = useState<AdminPaymentFilter>("all");
  const [showpieceSearch, setShowpieceSearch] = useState("");
  const [photoSearch, setPhotoSearch] = useState("");

  useEffect(() => {
    if (!currentUser || !AuthorizationEngine.canManageReferenceData(currentUser)) {
      setAdminStyles([]);
      setAdminStyleDiagnostics([]);
      setAdminStylesLoadState("error");
      setAdminStylesLoadError("Administrator access is required.");
      return;
    }
    setAdminStylesLoadState("loading");
    setAdminStylesLoadError(null);
    return DesignStyleAuthorityService.subscribeToAdminRecords(
      (snapshot) => {
        setAdminStyles([...snapshot.styles]);
        setAdminStyleDiagnostics(snapshot.diagnostics);
        setAdminStylesLoadState("ready");
        setAdminStylesLoadError(null);
      },
      (error) => {
        // Keep the last authoritative Admin snapshot visible on listener failure.
        setAdminStylesLoadState("error");
        setAdminStylesLoadError(
          error.message || "Design Style records could not be loaded.",
        );
      },
    );
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser || !AuthorizationEngine.canManageReferenceData(currentUser)) {
      setAdminDesignStyleCategories([]);
      return;
    }
    return DesignStyleCategoryService.subscribe(
      (categories) => {
        setAdminDesignStyleCategories([...categories]);
      },
      (error) => {
        console.error("Failed to load Design Style categories", error);
      },
    );
  }, [currentUser]);

  const communityPhotos = Array.isArray(_communityPhotos)
    ? _communityPhotos
    : [];

  // Editing modal/form states
  const [overviewOrderState, setOverviewOrderState] = useState<{
    order: PersistedFutureOrderV2;
    audience: GarmentOrderOverviewAudience;
  } | null>(null);
  const [isSavingStyle, setIsSavingStyle] = useState(false);
  const styleSaveInFlightRef = useRef(false);
  const [editingType, setEditingTypeState] = useState<
    | "user"
    | "style"
    | "fabric"
    | "batch"
    | "order"
    | "showpiece"
    | "photo"
    | "catalog_option"
    | "v2-workshop"
    | "v2-personalized-price"
    | null
  >(null);
  const [editorFocusRequestCount, setEditorFocusRequestCount] = useState(0);
  const setEditingType = (nextType: typeof editingType) => {
    setEditingTypeState(nextType);
    if (nextType !== null) {
      setEditorFocusRequestCount((count) => count + 1);
    }
  };
  const [editingItem, setEditingItem] = useState<any>(null); // holds the item being edited or new template
  const [isNewRecord, setIsNewRecord] = useState(false);
  // Track if admin has manually changed outfitType (to avoid auto-overwrite on gender change)
  const [outfitTypeManuallyChanged, setOutfitTypeManuallyChanged] = useState(false);
  // Quick-add outfit type inline state
  const [showQuickAddOutfitType, setShowQuickAddOutfitType] = useState(false);
  const [quickAddOutfitTypeValue, setQuickAddOutfitTypeValue] = useState("");
  const [quickAddOutfitTypeError, setQuickAddOutfitTypeError] = useState<string | null>(null);

  const openStyleEditor = (styleItem: DesignStyleAdminProjection, isNew: boolean) => {
    setIsNewRecord(isNew);
    setEditingItem(styleItem);
    setEditingType("style");
    // Reset manual change tracking when opening editor
    setOutfitTypeManuallyChanged(false);
    setShowQuickAddOutfitType(false);
    setQuickAddOutfitTypeValue("");
    setQuickAddOutfitTypeError(null);
  };
  useEffect(() => {
    if (!editingType || editorFocusRequestCount === 0) return;
    const editorEl = catalogEditorRef.current;
    if (!editorEl) return;
    editorEl.scrollIntoView?.({ behavior: "auto", block: "start" });
    editorEl.focus?.({ preventScroll: true });
  }, [editingType, editorFocusRequestCount]);

  // Design Styles tabs: after a save, jump to the saved style's tab, scroll it
  // into view, focus it and briefly highlight it.
  const [pendingStyleFocusId, setPendingStyleFocusId] = useState<string | null>(null);
  const [highlightedStyleId, setHighlightedStyleId] = useState<string | null>(null);
  const [isAddDesignDragging, setIsAddDesignDragging] = useState(false);
  const [styleListPage, setStyleListPage] = useState(1);
  const [styleListSort, setStyleListSort] = useState<AdminDesignStyleSortMode>(
    DEFAULT_ADMIN_DESIGN_STYLE_SORT,
  );
  const styleCardRefs = useRef(new Map<string, HTMLElement>());
  const adminStylesRef = useRef<DesignStyleAdminProjection[]>([]);
  adminStylesRef.current = adminStyles;
  useEffect(() => {
    if (!pendingStyleFocusId || activeTab !== "styles") return;
    const cardEl = styleCardRefs.current.get(pendingStyleFocusId);
    if (!cardEl) return; // wait for the saved style to appear in the list
    cardEl.scrollIntoView?.({ behavior: "auto", block: "center" });
    cardEl.focus?.({ preventScroll: true });
    setHighlightedStyleId(pendingStyleFocusId);
    setPendingStyleFocusId(null);
  });
  useEffect(() => {
    if (!pendingStyleFocusId) return;
    const timer = setTimeout(() => setPendingStyleFocusId(null), 5000);
    return () => clearTimeout(timer);
  }, [pendingStyleFocusId]);
  useEffect(() => {
    if (!highlightedStyleId) return;
    const timer = setTimeout(() => setHighlightedStyleId(null), 3000);
    return () => clearTimeout(timer);
  }, [highlightedStyleId]);
  const [fabricNameSuggestions, setFabricNameSuggestions] = useState<FabricNameSuggestionItem[]>([]);
  const [fabricSecondaryColor, setFabricSecondaryColor] = useState<string | null>(null);
  const [suggestionHistory, setSuggestionHistory] = useState<string[]>([]);
  const [suggestionBatchSeed, setSuggestionBatchSeed] = useState<number>(1);
  const [isGeneratingSuggestions, setIsGeneratingSuggestions] = useState(false);

  const refreshFabricNameSuggestionsFromForm = (options?: {
    primaryColor?: string;
    secondaryColor?: string | null;
    category?: string;
    resetHistory?: boolean;
  }) => {
    const primaryColor = options?.primaryColor ?? editingItem?.color ?? "Heritage";
    const secondaryColor =
      options?.secondaryColor !== undefined
        ? options.secondaryColor
        : fabricSecondaryColor;
    const category = options?.category ?? editingItem?.category ?? "HiTarget Ankara";
    const history = options?.resetHistory ? [] : suggestionHistory;
    const nextSeed = suggestionBatchSeed + 1;
    setSuggestionBatchSeed(nextSeed);

    const existingFabricNames = useAppStore
      .getState()
      .fabrics.map((f) => f.name)
      .filter(Boolean);

    const items = generateFabricNameSuggestionsFromTraits({
      primaryColor,
      secondaryColor,
      category,
      existingFabricNames,
      previousSuggestions: history,
      seed: nextSeed * 7919,
      count: 4,
    });

    setFabricNameSuggestions(items);
    setSuggestionHistory(
      options?.resetHistory
        ? items.map((item) => item.name)
        : [...history, ...items.map((item) => item.name)],
    );
    triggerStatus("Generated fresh name suggestions matching color & category.", "info");
    return items;
  };

  const handleGenerateSuggestions = async (
    imageBase64OrUrl: string,
    options: {
      autoFillEmptyName?: boolean;
      applyDetectedPalette?: boolean;
      category?: string;
      fallbackColor?: string;
      resetHistory?: boolean;
    } = {},
  ) => {
    if (!imageBase64OrUrl) return null;
    setIsGeneratingSuggestions(true);
    triggerStatus("Analyzing fabric swatch to generate suggestions...", "info");
    try {
      const history = options.resetHistory ? [] : suggestionHistory;
      const existingFabricNames = useAppStore
        .getState()
        .fabrics.map((f) => f.name)
        .filter(Boolean);
      const nextSeed = suggestionBatchSeed + 1;
      setSuggestionBatchSeed(nextSeed);

      const data = await generateLocalFabricNames(imageBase64OrUrl, history, {
        category: options.category ?? editingItem?.category ?? "HiTarget Ankara",
        fallbackColor: options.fallbackColor ?? editingItem?.color ?? "Heritage",
        existingFabricNames,
        seedOffset: nextSeed * 7919,
      });

      if (data && data.suggestionItems.length > 0) {
        setFabricNameSuggestions(data.suggestionItems);
        setFabricSecondaryColor(data.secondaryColor);
        setSuggestionHistory(
          options.resetHistory
            ? data.suggestions
            : [...history, ...data.suggestions],
        );

        setEditingItem((prev: any) => {
          if (!prev) return prev;
          const nextItem = { ...prev };
          if (options.applyDetectedPalette && data.primaryHex && data.primaryColor) {
            nextItem.colorHex = data.primaryHex;
            nextItem.color = data.primaryColor;
          }
          const currentName = (prev.name || "").trim();
          const shouldFillName =
            options.autoFillEmptyName &&
            (!currentName || currentName === "Generating...");
          if (shouldFillName) {
            nextItem.name = data.suggestions[0];
          }
          return nextItem;
        });

        triggerStatus("Generated tailored fabric name suggestions!", "success");
        return data;
      } else {
        triggerStatus("Failed to generate suggestions", "error");
        return null;
      }
    } catch (err) {
      console.error("Failed to generate fabric suggestions locally", err);
      triggerStatus("Failed to generate fabric suggestions", "error");
      return null;
    } finally {
      setIsGeneratingSuggestions(false);
    }
  };

  // Listener for AI Prompt Fabric Import Workflow
  useEffect(() => {
    const unsub = onSnapshot(collection(db, "fabric_drafts"), async (snapshot) => {
      if (snapshot.empty) return;
      
      for (const draftDoc of snapshot.docs) {
        const data = draftDoc.data();
        
        // Populate and open the Add Fabric form
        setIsNewRecord(true);
        setEditingFabricOriginalId(null);
        setFabricCodeError(null);
        setActiveTab("fabrics");
        
        try {
          const nextCode = await StorageService.previewNextFabricCode();
          const fallbackCode = suggestInitialFabricCode(
            useAppStore.getState().fabrics,
          ).suggestedCode;
          
          setEditingItem({
            code: nextCode || fallbackCode,
            name: data.name || "Generating...",
            description: data.description || "Premium Nigerian Traditional weave.",
            category: data.category || "HiTarget Ankara",
            priceMultiplier: 1.2,
            color: data.color || "Multi",
            colorHex: data.colorHex || "#2e3a1e",
            stock: 30, // Specified default for import workflow
            width: "45 inches",
            image: data.image || ""
          });
          setFabricFormError(null);
          setEditingType("fabric");
          setFabricNameSuggestions([]);
          setFabricSecondaryColor(null);
          setSuggestionHistory([]);
          
          triggerStatus("AI uploaded fabric imported! Please review.", "info");

          if (!data.name && data.image) {
            await handleGenerateSuggestions(data.image, {
              autoFillEmptyName: true,
              applyDetectedPalette: !data.color,
              category: data.category || "HiTarget Ankara",
              fallbackColor: data.color || "Heritage",
              resetHistory: true,
            });
          }
          
        } catch (err) {
          console.error("Failed to process fabric draft", err);
          triggerStatus("Failed to process imported fabric.", "error");
        }

        // Delete the draft so it doesn't trigger again
        await deleteDoc(doc(db, "fabric_drafts", draftDoc.id));
        break; // Only process one draft at a time to avoid overlapping modals
      }
    });
    
    return () => unsub();
  }, []);

  // Outfit Type Manager states
  const [editingOutfitType, setEditingOutfitType] = useState<OutfitType | null>(
    null,
  );
  const [newOutfitName, setNewOutfitName] = useState("");
  const [newOutfitGender, setNewOutfitGender] = useState<
    "male" | "female" | "unisex" | "family"
  >("male");
  const [newOutfitOrder, setNewOutfitOrder] = useState<number>(1);
  const [outfitGenderFilter, setOutfitGenderFilter] = useState<
    "all" | "male" | "female" | "unisex" | "family"
  >("all");

  // Status message HUD
  const [statusMsg, setStatusMsg] = useState<{
    text: string;
    type: "success" | "info" | "error";
  } | null>(null);

  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerStatus = (
    text: string,
    type: "success" | "info" | "error" = "success",
  ) => {
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    setStatusMsg({ text, type });
    statusTimerRef.current = setTimeout(() => setStatusMsg(null), 3000);
  };

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    };
  }, []);

  // Inline validation message shown on the fabric form
  const [fabricFormError, setFabricFormError] = useState<string | null>(null);
  const [fabricCodeError, setFabricCodeError] = useState<string | null>(null);
  const [editingFabricOriginalId, setEditingFabricOriginalId] = useState<string | null>(null);
  const [isSavingFabric, setIsSavingFabric] = useState(false);

  // Discount configuration helper state mutations (Administrative Sandbox)
  const dSettings: DiscountSettings = businessSettings.discountSettings || {
    individualOrders: {
      suggestedMinRange: 5,
      suggestedMaxRange: 10,
      minimumDiscount: 0,
      maximumDiscount: 15,
      internalNotes: "Planning only. Standard bespoke sizing applies.",
    },
    communityOrders: {
      suggestedMinRange: 10,
      suggestedMaxRange: 20,
      minimumDiscount: 5,
      maximumDiscount: 25,
      internalNotes: "Planning only. Volume-based batch rules remain standard.",
    },
    vipOrders: {
      status: "planning_only",
      internalNotes:
        "VIP benefits will integrate directly with high-net-worth individual client groups.",
    },
    futureDiscounts: [],
  };

  const updatePlanningRule = (
    type: "individualOrders" | "communityOrders",
    field: keyof DiscountPlanningRule,
    value: any,
  ) => {
    setBusinessSettings((prev) => {
      const currentSettings = prev.discountSettings || {
        individualOrders: {
          suggestedMinRange: 5,
          suggestedMaxRange: 10,
          minimumDiscount: 0,
          maximumDiscount: 15,
          internalNotes: "Planning only. Standard bespoke sizing applies.",
        },
        communityOrders: {
          suggestedMinRange: 10,
          suggestedMaxRange: 20,
          minimumDiscount: 5,
          maximumDiscount: 25,
          internalNotes:
            "Planning only. Volume-based batch rules remain standard.",
        },
        vipOrders: {
          status: "planning_only",
          internalNotes:
            "VIP benefits will integrate directly with high-net-worth individual client groups.",
        },
        futureDiscounts: [],
      };
      return {
        ...prev,
        discountSettings: {
          ...currentSettings,
          [type]: {
            ...currentSettings[type],
            [field]: value,
          },
        },
      };
    });
  };

  const updateVipNotes = (notes: string) => {
    setBusinessSettings((prev) => {
      const currentSettings = prev.discountSettings || {
        individualOrders: {
          suggestedMinRange: 5,
          suggestedMaxRange: 10,
          minimumDiscount: 0,
          maximumDiscount: 15,
          internalNotes: "Planning only. Standard bespoke sizing applies.",
        },
        communityOrders: {
          suggestedMinRange: 10,
          suggestedMaxRange: 20,
          minimumDiscount: 5,
          maximumDiscount: 25,
          internalNotes:
            "Planning only. Volume-based batch rules remain standard.",
        },
        vipOrders: {
          status: "planning_only",
          internalNotes:
            "VIP benefits will integrate directly with high-net-worth individual client groups.",
        },
        futureDiscounts: [],
      };
      return {
        ...prev,
        discountSettings: {
          ...currentSettings,
          vipOrders: {
            ...currentSettings.vipOrders,
            internalNotes: notes,
          },
        },
      };
    });
  };

  const addFutureDiscount = (discount: Omit<FutureDiscount, "id">) => {
    setBusinessSettings((prev) => {
      const currentSettings = prev.discountSettings || {
        individualOrders: {
          suggestedMinRange: 5,
          suggestedMaxRange: 10,
          minimumDiscount: 0,
          maximumDiscount: 15,
          internalNotes: "Planning only. Standard bespoke sizing applies.",
        },
        communityOrders: {
          suggestedMinRange: 10,
          suggestedMaxRange: 20,
          minimumDiscount: 5,
          maximumDiscount: 25,
          internalNotes:
            "Planning only. Volume-based batch rules remain standard.",
        },
        vipOrders: {
          status: "planning_only",
          internalNotes:
            "VIP benefits will integrate directly with high-net-worth individual client groups.",
        },
        futureDiscounts: [],
      };
      const newDiscount: FutureDiscount = {
        ...discount,
        id: `disc-${Date.now()}`,
      };
      return {
        ...prev,
        discountSettings: {
          ...currentSettings,
          futureDiscounts: [...currentSettings.futureDiscounts, newDiscount],
        },
      };
    });
    triggerStatus("Future discount rule registered successfully!", "success");
  };

  const updateFutureDiscount = (
    id: string,
    updatedFields: Partial<FutureDiscount>,
  ) => {
    setBusinessSettings((prev) => {
      const currentSettings = prev.discountSettings || {
        individualOrders: {
          suggestedMinRange: 5,
          suggestedMaxRange: 10,
          minimumDiscount: 0,
          maximumDiscount: 15,
          internalNotes: "Planning only. Standard bespoke sizing applies.",
        },
        communityOrders: {
          suggestedMinRange: 10,
          suggestedMaxRange: 20,
          minimumDiscount: 5,
          maximumDiscount: 25,
          internalNotes:
            "Planning only. Volume-based batch rules remain standard.",
        },
        vipOrders: {
          status: "planning_only",
          internalNotes:
            "VIP benefits will integrate directly with high-net-worth individual client groups.",
        },
        futureDiscounts: [],
      };
      return {
        ...prev,
        discountSettings: {
          ...currentSettings,
          futureDiscounts: currentSettings.futureDiscounts.map((d) =>
            d.id === id ? { ...d, ...updatedFields } : d,
          ),
        },
      };
    });
    triggerStatus("Future discount rule updated successfully!", "success");
  };

  const deleteFutureDiscount = (id: string) => {
    setBusinessSettings((prev) => {
      const currentSettings = prev.discountSettings || {
        individualOrders: {
          suggestedMinRange: 5,
          suggestedMaxRange: 10,
          minimumDiscount: 0,
          maximumDiscount: 15,
          internalNotes: "Planning only. Standard bespoke sizing applies.",
        },
        communityOrders: {
          suggestedMinRange: 10,
          suggestedMaxRange: 20,
          minimumDiscount: 5,
          maximumDiscount: 25,
          internalNotes:
            "Planning only. Volume-based batch rules remain standard.",
        },
        vipOrders: {
          status: "planning_only",
          internalNotes:
            "VIP benefits will integrate directly with high-net-worth individual client groups.",
        },
        futureDiscounts: [],
      };
      return {
        ...prev,
        discountSettings: {
          ...currentSettings,
          futureDiscounts: currentSettings.futureDiscounts.filter(
            (d) => d.id !== id,
          ),
        },
      };
    });
    triggerStatus("Future discount rule deleted.", "info");
  };

  const discSettingsNotesBlock = (
    <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 flex gap-3 text-xs text-blue-800">
      <Info size={16} className="shrink-0 mt-0.5" />
      <div className="space-y-1">
        <p>
          <strong>Bespoke Pricing Isolation Rule:</strong>
        </p>
        <p className="text-blue-700/90 leading-relaxed font-sans">
          All active bespoke pricing calculations (Design Studio fabric
          formulas, Shopping Cart totals, Escrow deposits, and Batch
          calculations) strictly bypass these planning structures. No
          customer-facing view or query possesses access to these values,
          keeping your baseline revenue fully secure.
        </p>
      </div>
    </div>
  );

  const [isExporting, setIsExporting] = useState(false);

  const handleExportManifest = () => {
    setIsExporting(true);
    try {
      const csv = buildProductionManifestCsv(orders, {
        personalizedPricesByOrderId: futureOrderV2PersonalizedPricesByOrderId,
        paymentsByOrderId: futureOrderV2PaymentsByOrderId,
      });
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `heritage_workshop_production_manifest_${Date.now()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      triggerStatus(
        "Production manifest exported successfully for workshop floor!",
        "success",
      );
    } catch (err) {
      console.error(err);
      alert("Failed to generate production manifest.");
    } finally {
      setIsExporting(false);
    }
  };

  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const extractColors = (
    dataURL: string,
  ): Promise<{ main: string; secondary: string }> => {
    return new Promise((resolve) => {
      const img = new globalThis.Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve({ main: "#2c3e50", secondary: "#e67e22" });

        // Resize for faster processing
        const scale = Math.min(100 / img.width, 100 / img.height);
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        // Sample center for main, edge for secondary
        const cx = Math.floor(canvas.width / 2);
        const cy = Math.floor(canvas.height / 2);
        const mainData = ctx.getImageData(cx, cy, 1, 1).data;

        const sx = Math.floor(canvas.width * 0.8);
        const sy = Math.floor(canvas.height * 0.2);
        const secData = ctx.getImageData(sx, sy, 1, 1).data;

        const rgbToHex = (r: number, g: number, b: number) =>
          "#" +
          [r, g, b]
            .map((x) => {
              const hex = x.toString(16);
              return hex.length === 1 ? "0" + hex : hex;
            })
            .join("");

        resolve({
          main: rgbToHex(mainData[0], mainData[1], mainData[2]),
          secondary: rgbToHex(secData[0], secData[1], secData[2]),
        });
      };
      img.onerror = () => resolve({ main: "#2c3e50", secondary: "#e67e22" });
      img.src = dataURL;
    });
  };

  const processFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      alert("Please upload an image file.");
      return;
    }

    try {
      triggerStatus("Processing image file...", "info");

      const reader = new FileReader();
      reader.onload = async (e) => {
        const dataURL = e.target?.result as string;
        
        let compressedURL = dataURL;
        // Do not compress fabric images to preserve original as requested
        if (editingType !== "fabric") {
          compressedURL = await compressImage(dataURL);
        }
        if (editingItem) {
          if (editingType === "photo") {
            const updatedPhotoItem = {
              ...editingItem,
              url: compressedURL,
            };
            setEditingItem(updatedPhotoItem);

            if (isNewRecord && setCommunityPhotos) {
              setCommunityPhotos((prev) => {
                if (prev.some((p) => p.id === updatedPhotoItem.id)) {
                  return prev.map((p) =>
                    p.id === updatedPhotoItem.id ? updatedPhotoItem : p,
                  );
                }
                return [...prev, updatedPhotoItem];
              });
              setIsNewRecord(false); // Make it an existing record now
            } else if (setCommunityPhotos) {
              setCommunityPhotos((prev) =>
                prev.map((p) =>
                  p.id === updatedPhotoItem.id ? updatedPhotoItem : p,
                ),
              );
            }

            triggerStatus("Community image processed successfully!", "success");
          } else if (editingType === "style") {
            // Detect colors for style
            triggerStatus("Detecting garment colors...", "info");
            const colors = await extractColors(compressedURL);
            setEditingItem({
              ...editingItem,
              image: compressedURL,
              detectedColors: colors,
            });
            triggerStatus(
              "Image processed & colors detected successfully!",
              "success",
            );
          } else if (editingType === "fabric") {
            triggerStatus("Analyzing swatch palette & uploading image...", "info");

            // Analyze the local dataURL directly (zero CORS issues) in parallel with Storage upload
            const [uploadedUrl, analysis] = await Promise.all([
              ImageService.uploadImageIfBase64(
                compressedURL,
                "fabrics",
                editingItem?.code || "draft",
              ).then((url) => url || compressedURL),
              handleGenerateSuggestions(compressedURL, {
                autoFillEmptyName: true,
                applyDetectedPalette: false,
                category: editingItem?.category || "HiTarget Ankara",
                fallbackColor: editingItem?.color || "Heritage",
                resetHistory: true,
              }),
            ]);

            const fallbackColors =
              !analysis?.primaryHex ? await extractColors(compressedURL) : null;
            const detectedHex =
              analysis?.primaryHex || fallbackColors?.main || "#2e3a1e";
            const detectedColor =
              analysis?.primaryColor || getClosestColorName(detectedHex);

            setEditingItem((prev: any) => {
              if (!prev) return prev;
              const currentName = (prev.name || "").trim();
              const nextName =
                (!currentName || currentName === "Generating...") &&
                analysis?.suggestions?.[0]
                  ? analysis.suggestions[0]
                  : prev.name;
              return {
                ...prev,
                image: uploadedUrl,
                colorHex: detectedHex,
                color: detectedColor,
                name: nextName,
                stock: isNewRecord ? 30 : (prev.stock ?? 30),
              };
            });

            triggerStatus("Image uploaded, swatch colors detected & names suggested!", "success");
          } else {
            setEditingItem({
              ...editingItem,
              image: compressedURL,
            });
            triggerStatus("Image processed successfully!", "success");
          }
        }
      };
      reader.onerror = () => {
        triggerStatus("Error reading image file.", "error");
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error("Error processing file:", error);
      triggerStatus("Error processing image. Please try again.", "error");
    }
  };

  // Starts a new Design Style draft (optionally pre-filled with an uploaded image).
  const startNewStyleDraft = (initial?: {
    image: string;
    detectedColors: { main: string; secondary: string };
  }) => {
    const existingStyles = adminStylesRef.current;
    let nextStyleId: string;
    try {
      nextStyleId = getNextDesignStyleId(existingStyles.map((style) => style.id));
    } catch (error) {
      console.error("Unable to generate a Design Style ID", error);
      triggerStatus("A new Design Style ID cannot be generated safely.", "error");
      return;
    }
    const draft = createDefaultDesignStyleDraft(nextStyleId, existingStyles.length);
    openStyleEditor(initial ? { ...draft, ...initial } : draft, true);
  };

  // "Add Design" tab: an uploaded image becomes a new draft with the same
  // compression + colour detection as the editor's own image upload.
  const handleAddDesignFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      triggerStatus("Please upload an image file.", "error");
      return;
    }
    try {
      triggerStatus("Processing image file...", "info");
      const dataURL = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      let image = dataURL;
      try {
        image = await compressImage(dataURL);
      } catch {
        // keep the original image when compression is unavailable
      }
      let detectedColors = { main: "#2c3e50", secondary: "#e67e22" };
      try {
        detectedColors = await extractColors(image);
      } catch {
        // keep neutral default colours when detection is unavailable
      }
      startNewStyleDraft({ image, detectedColors });
      triggerStatus(
        "Image processed. Complete the details, then save the draft.",
        "success",
      );
    } catch (error) {
      console.error("Error processing Add Design image:", error);
      triggerStatus("Error processing image. Please try again.", "error");
    }
  };

  // ----------------------------------------------------
  // CRUD Action Handlers
  // ----------------------------------------------------

  // USERS
  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault();
    const { passcode: _legacyPasscode, ...safeEditingItem } =
      editingItem as Customer;
    const item = safeEditingItem as Customer;
    if (!item.email || !item.name) {
      alert("Email and Name are required.");
      return;
    }

    if (isNewRecord) {
      if (
        customers.some(
          (c) => c.email.toLowerCase() === item.email.toLowerCase(),
        )
      ) {
        alert("A customer with this email already exists.");
        return;
      }
      setCustomers((prev) => [
        ...prev,
        {
          ...item,
          passcode: undefined,
          role: item.role || "Customer",
          location: item.location || businessSettings.productionSettings.defaultPickupLocation,
        },
      ]);
      triggerStatus(`Added Customer ${item.name} successfully!`);
    } else {
      setCustomers((prev) =>
        prev.map((c) =>
          c.email.toLowerCase() === item.email.toLowerCase() ? item : c,
        ),
      );
      // Update any orders placed by this customer as well
      setOrders((prev) =>
        applyCustomerDetailsToMatchingOrders(prev, {
          email: item.email,
          name: item.name,
          phone: item.phone,
          location: item.location,
        }),
      );
      triggerStatus(`Updated Customer ${item.name} successfully!`);
    }
    setEditingType(null);
  };

  const handleDeleteUser = async (email: string) => {
    try {
      await StorageService.deleteDocument("customers", email);
      triggerStatus("Customer record deleted.", "info");
    } catch (err) {
      triggerStatus("Failed to delete customer", "error");
    }
  };

  // STYLES
  const handleSaveStyle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (styleSaveInFlightRef.current) return;
    styleSaveInFlightRef.current = true;
    setIsSavingStyle(true);
    try {
      await saveStyleConfiguration();
    } finally {
      styleSaveInFlightRef.current = false;
      setIsSavingStyle(false);
    }
  };

  const saveStyleConfiguration = async () => {
    const item = editingItem as StyleCategory;
    if (!item.id || !item.name) {
      alert("Style ID and Name are required.");
      return;
    }
    
    if (!item.targetDemographic && !item.gender) {
      alert("A Design Style audience is required.");
      return;
    }
    
    if (item.customDetailConfig) {
      const conf = item.customDetailConfig;
      if (!conf.representedGenders || conf.representedGenders.length === 0) {
        alert("Represented genders must be assigned.");
        return;
      }
    }

    if (
      item.styleApplicability?.mode === "adaptable" &&
      (!Array.isArray(item.styleApplicability.garmentTypes) ||
        item.styleApplicability.garmentTypes.length === 0)
    ) {
      alert(
        "Select at least one adaptable garment type or switch Style Applicability to Exact Match Only.",
      );
      return;
    }

    const baseStyleToPublish: StyleCategory = item.customDetailConfig
      ? {
          ...item,
          customDetailConfig: {
            ...item.customDetailConfig,
            featuresMaleAndFemale: deriveFeaturesMaleAndFemale(
              item.customDetailConfig.representedGenders,
            ),
          },
        }
      : item;

    const rawAuthority = getDesignStyleAuthorityMetadata(baseStyleToPublish);
    if (!rawAuthority) {
      triggerStatus("This Design Style has no valid publication authority.", "error");
      return;
    }
    const styleToPublish: DesignStyleAdminProjection =
      rawAuthority.referenceComposition.status === "legacy_unresolved" &&
      Array.isArray(baseStyleToPublish.fabricCapacityComposition) &&
      baseStyleToPublish.fabricCapacityComposition.length > 0
        ? syncUnifiedStyleGarmentComposition(
            baseStyleToPublish as DesignStyleAdminProjection,
          )
        : (baseStyleToPublish as DesignStyleAdminProjection);
    const authority = styleToPublish.designStyleAuthority;
    if (isNewRecord) {
      if (adminStyles.some((s) => s.id === styleToPublish.id)) {
        alert("A style with this ID already exists.");
        return;
      }
    }

    try {
      await DesignStyleAuthorityService.publish({
        style: styleToPublish,
        lifecycle: authority.lifecycle,
        displayOrder: authority.displayOrder,
        referenceComposition: cloneReferenceComposition(
          authority.referenceComposition,
        ),
        expectedPublicRevision: authority.publicRevision,
        categories: adminDesignStyleCategories,
      });
      triggerStatus(
        `${isNewRecord ? "Created" : "Updated"} ${authority.lifecycle} style ${styleToPublish.name} successfully!`,
      );
      // Land on the tab that lists the saved style (drafts live under Drafts)
      // and clear any filter that could hide it, then focus its card.
      setStyleSearch("");
      setStyleCategoryFilter("all");
      setStyleSubTab(authority.lifecycle === "draft" ? "drafts" : "styles");
      setPendingStyleFocusId(styleToPublish.id);
      setEditingType(null);
    } catch (error) {
      console.error("Failed to persist style configuration", {
        styleId: styleToPublish.id,
        lifecycle: authority.lifecycle,
        error,
        cause: (error as { cause?: unknown })?.cause,
      });
      triggerStatus(describeDesignStyleSaveFailure(error), "error");
    }
  };

  const effectiveStyleOutfitTypes = mergeOutfitTypesWithDefaults(
    businessSettings.outfitTypes,
    DEFAULT_BUSINESS_SETTINGS.outfitTypes || [],
  );

  const handleQuickAddOutfitType = () => {
    const trimmed = quickAddOutfitTypeValue.trim();
    if (!trimmed) {
      setQuickAddOutfitTypeError("Outfit type name cannot be empty.");
      return;
    }
    if (trimmed.length > 160) {
      setQuickAddOutfitTypeError("Outfit type name must be 160 characters or fewer.");
      return;
    }
    const normalized = customerCatalogueLabel(trimmed);
    if (!normalized) {
      setQuickAddOutfitTypeError("Invalid outfit type name.");
      return;
    }
    // Reject "Kaftan"/"Knicker" or case-insensitive duplicates
    const lowerNormalized = normalized.toLowerCase();
    if (lowerNormalized === "kaftan" || lowerNormalized === "knicker") {
      setQuickAddOutfitTypeError("This outfit type name is not allowed.");
      return;
    }
    // Mirror resolveGroupedOutfitTypeOptions: an empty/undefined saved list
    // falls back to the defaults so quick-add never wipes them.
    const existingTypes =
      businessSettings.outfitTypes && businessSettings.outfitTypes.length > 0
        ? businessSettings.outfitTypes
        : DEFAULT_BUSINESS_SETTINGS.outfitTypes || [];
    const isDuplicate = effectiveStyleOutfitTypes.some(
      (t) => customerCatalogueLabel(t.name).toLowerCase() === lowerNormalized,
    );
    if (isDuplicate) {
      setQuickAddOutfitTypeError("An outfit type with this name already exists.");
      return;
    }
    // Determine gender from editingItem.gender
    let newGender: "male" | "female" | "family" = "male";
    const currentGender = editingItem.gender?.toLowerCase();
    if (currentGender === "female") {
      newGender = "female";
    } else if (currentGender === "couple" || currentGender === "family") {
      newGender = "family";
    }
    // Generate a new ID
    const newId = normalized
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const newType = {
      id: newId,
      name: normalized,
      gender: newGender,
      enabled: true,
      displayOrder:
        (existingTypes.length > 0
          ? Math.max(...existingTypes.map((t) => t.displayOrder ?? 0))
          : 0) + 1,
    };
    const nextOutfitTypes = [...existingTypes, newType];
    const nextBusinessSettings: BusinessSettings = {
      ...businessSettings,
      outfitTypes: nextOutfitTypes,
    };
    // Persist via the existing businessSettings path (store setter ->
    // StorageService.saveBusinessSettings). On failure, leave the editing
    // state untouched so nothing references an unsaved outfit type.
    try {
      setBusinessSettings(nextBusinessSettings);
    } catch (error) {
      console.error("Failed to save new outfit type", error);
      setQuickAddOutfitTypeError(
        "Failed to save the new outfit type. Please try again.",
      );
      triggerStatus("Failed to save the new outfit type.", "error");
      return;
    }
    // Immediately select it
    setEditingItem((prev: any) => ({
      ...prev,
      outfitType: normalized,
    }));
    setOutfitTypeManuallyChanged(true);
    // Close quick-add
    setShowQuickAddOutfitType(false);
    setQuickAddOutfitTypeValue("");
    setQuickAddOutfitTypeError(null);
    triggerStatus(`Added outfit type "${normalized}" successfully!`, "success");
  };

  const handleArchiveStyle = async (style: DesignStyleAdminProjection) => {
    const authority = getDesignStyleAuthorityMetadata(style);
    if (!authority) {
      triggerStatus("This Design Style cannot be archived safely.", "error");
      return;
    }
    try {
      await DesignStyleAuthorityService.publish({
        style,
        lifecycle: "archived",
        displayOrder: authority.displayOrder,
        referenceComposition: cloneReferenceComposition(
          authority.referenceComposition,
        ),
        expectedPublicRevision: authority.publicRevision,
        categories: adminDesignStyleCategories,
      });
      triggerStatus("Style archived. Its stable identity was retained.", "info");
    } catch (error) {
      console.error("Failed to archive Design Style", error);
      triggerStatus("Failed to archive the style. No change was applied.", "error");
    }
  };

  const handleAddStyleCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateDesignStyleCategoryName(newCategoryName);
    if (!validation.valid) {
      triggerStatus(validation.reason, "error");
      return;
    }
    const id = slugifyDesignStyleCategoryId(validation.normalizedName);
    if (!id) {
      triggerStatus("Category name must include letters or numbers.", "error");
      return;
    }
    const lookupKey = normalizeDesignStyleCategoryLookupKey(
      validation.normalizedName,
    );
    if (
      adminDesignStyleCategories.some(
        (cat) =>
          cat.id === id ||
          normalizeDesignStyleCategoryLookupKey(cat.name) === lookupKey,
      )
    ) {
      triggerStatus(
        "A Design Style category with that name or ID already exists.",
        "error",
      );
      return;
    }
    const nextOrder =
      adminDesignStyleCategories.length > 0
        ? Math.max(...adminDesignStyleCategories.map((c) => c.displayOrder)) + 1
        : 0;
    try {
      const saved = await DesignStyleCategoryService.saveCategory({
        id,
        name: validation.normalizedName,
        displayOrder: nextOrder,
        enabled: true,
        description: newCategoryDescription,
      });
      setNewCategoryName("");
      setNewCategoryDescription("");
      triggerStatus(
        validation.replacedKaftan
          ? `Added category "${saved.name}" (legacy wording normalized to Long Shirt).`
          : `Added category "${saved.name}".`,
      );
    } catch (error) {
      console.error("Failed to add Design Style category", error);
      triggerStatus("Failed to save category.", "error");
    }
  };

  const handleSaveEditedStyleCategory = async (
    target: DesignStyleCategory,
  ) => {
    const validation = validateDesignStyleCategoryName(editingCategoryName);
    if (!validation.valid) {
      triggerStatus(validation.reason, "error");
      return;
    }
    const lookupKey = normalizeDesignStyleCategoryLookupKey(
      validation.normalizedName,
    );
    if (
      adminDesignStyleCategories.some(
        (cat) =>
          cat.id !== target.id &&
          normalizeDesignStyleCategoryLookupKey(cat.name) === lookupKey,
      )
    ) {
      triggerStatus("Another category already uses that name.", "error");
      return;
    }
    try {
      const saved = await DesignStyleCategoryService.saveCategory({
        ...target,
        name: validation.normalizedName,
        description: editingCategoryDescription,
      });
      setEditingCategoryId(null);
      setEditingCategoryName("");
      setEditingCategoryDescription("");
      triggerStatus(`Updated category "${saved.name}".`);
    } catch (error) {
      console.error("Failed to update Design Style category", error);
      triggerStatus("Failed to update category.", "error");
    }
  };

  const handleReorderStyleCategory = async (
    index: number,
    direction: -1 | 1,
  ) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= sortedAdminCategories.length) return;
    const reordered = [...sortedAdminCategories];
    const current = reordered[index];
    const swap = reordered[targetIndex];
    if (!current || !swap) return;
    reordered[index] = swap;
    reordered[targetIndex] = current;
    try {
      await DesignStyleCategoryService.reorderCategories(reordered);
      triggerStatus("Updated category order.");
    } catch (error) {
      console.error("Failed to reorder Design Style categories", error);
      triggerStatus("Failed to reorder categories.", "error");
    }
  };

  const handleToggleStyleCategoryEnabled = async (
    category: DesignStyleCategory,
  ) => {
    try {
      const saved = await DesignStyleCategoryService.setCategoryEnabled(
        category,
        !category.enabled,
      );
      triggerStatus(
        saved.enabled
          ? `Restored category "${saved.name}".`
          : `Archived category "${saved.name}".`,
        "info",
      );
    } catch (error) {
      console.error("Failed to update category lifecycle", error);
      triggerStatus("Failed to update category status.", "error");
    }
  };

  const handleDeleteUnusedStyleCategory = async (
    category: DesignStyleCategory,
  ) => {
    if ((categoryUsageCountById[category.id] || 0) > 0) {
      triggerStatus(
        "Categories in use by Design Styles cannot be deleted. Archive it instead.",
        "error",
      );
      return;
    }
    try {
      await DesignStyleCategoryService.deleteUnusedCategory(
        category.id,
        adminStyles,
      );
      triggerStatus(`Deleted unused category "${category.name}".`, "info");
    } catch (error) {
      console.error("Failed to delete unused category", error);
      triggerStatus(
        error instanceof Error && error.message.includes("CATEGORY_IN_USE")
          ? "Categories in use by Design Styles cannot be deleted. Archive it instead."
          : "Failed to delete category.",
        "error",
      );
    }
  };

  const handleDuplicateStyle = (style: StyleCategory) => {
    const nameMatch = style.name.match(/^(.*?)\s*[-#]?\s*(\d+)$/);
    const baseName = nameMatch ? nameMatch[1].trim() : style.name;
    let newId: string;
    try {
      newId = getNextDesignStyleId(adminStyles.map((item) => item.id));
    } catch (error) {
      console.error("Unable to generate a Design Style ID", error);
      triggerStatus("A new Design Style ID cannot be generated safely.", "error");
      return;
    }
    const newName = `${baseName} Copy`;

    const sourceAuthority = getDesignStyleAuthorityMetadata(style);
    const newStyle: DesignStyleAdminProjection = {
      ...style,
      id: newId,
      name: newName,
      designStyleAuthority: {
        ...createDefaultDesignStyleAuthorityMetadata(adminStyles.length),
        referenceComposition: sourceAuthority
          ? cloneReferenceComposition(sourceAuthority.referenceComposition)
          : { status: "legacy_unresolved", garmentTypes: [] },
      },
    };
    openStyleEditor(newStyle, true);
    triggerStatus(`Prepared ${newName} as a new draft. Save to persist it.`, "info");
  };

  // FABRICS
  const handleSaveFabric = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingFabric) return;
    console.log("[handleSaveFabric] Start. editingItem:", editingItem);
    const item = editingItem as Fabric;
    const excludeDocId = isNewRecord
      ? null
      : editingFabricOriginalId || item.id || item.code;
    const codeCheck = validateFabricCode(item.code || "", fabrics, {
      excludeDocId,
    });
    if (!codeCheck.valid) {
      const codeMessage = codeCheck.error || "Invalid Fabric Code.";
      setFabricCodeError(codeMessage);
      triggerStatus(codeMessage, "error");
      return;
    }
    setFabricCodeError(null);

    if (!item.name?.trim()) {
      const message = "Fabric Name is required.";
      setFabricFormError(message);
      triggerStatus(message, "error");
      return;
    }
    setFabricFormError(null);
    
    if (!item.category) {
      triggerStatus("Fabric Category is required. Please select an allowed category.", "error");
      return;
    }

    console.log("[handleSaveFabric] Base pricing calculation");
    // Auto-calculate the price from base if multiplier is updated
    const basePrice = 35; // Standard mill pricing
    const price = Math.round(basePrice * (item.priceMultiplier || 1));

    console.log("[handleSaveFabric] Creating finalItem");
    const finalItem: Fabric = {
      ...item,
      id: codeCheck.normalized,
      code: codeCheck.normalized,
      price,
      stockStatus:
        item.stock <= 0
          ? "OUT_OF_STOCK"
          : item.stock <= 5
            ? "LOW_STOCK"
            : "IN_STOCK",
    };

    console.log("[handleSaveFabric] isNewRecord:", isNewRecord);
    setIsSavingFabric(true);
    try {
      if (isNewRecord) {
        console.log("[handleSaveFabric] Calling FabricService.saveFabric for new record");
        const savedItem = await FabricService.saveFabric(finalItem, true);
        console.log("[handleSaveFabric] Saved item successfully:", savedItem);
        triggerStatus(`Added fabric ${item.name} (${codeCheck.normalized}) to catalogue!`, "success");
        setEditingFabricOriginalId(null);
        setEditingType(null);
      } else {
        console.log("[handleSaveFabric] Calling FabricService.saveFabric for update");
        const savedItem = await FabricService.saveFabric(finalItem, false, {
          previousDocId: editingFabricOriginalId || item.id || codeCheck.normalized,
        });
        console.log("[handleSaveFabric] Updated item successfully:", savedItem);
        triggerStatus(`Updated fabric ${item.name} (${codeCheck.normalized}) specifications.`, "success");
        setEditingFabricOriginalId(null);
        setEditingType(null);
      }
    } catch (err: any) {
      console.error("[handleSaveFabric] Error saving fabric:", err);
      const actionLabel = isNewRecord ? "save" : "update";
      triggerStatus(`Failed to ${actionLabel} fabric: ${err?.message || err}`, "error");
    } finally {
      setIsSavingFabric(false);
    }
  };

  const handleDeleteFabric = async (identifier: string) => {
    const fabricToDelete = fabrics.find(
      (f) => (f.id || f.code) === identifier || f.code === identifier,
    );
    if (fabricToDelete) {
      if (
        !window.confirm(
          `Delete fabric "${fabricToDelete.name}" (${fabricToDelete.code}) from the catalogue?`,
        )
      )
        return;
      try {
        await FabricService.deleteFabric(fabricToDelete);
        triggerStatus("Fabric catalogue entry deleted.", "info");
      } catch (err) {
        triggerStatus("Failed to delete fabric", "error");
      }
    }
  };

  // BATCHES
  const handleSaveBatch = (e: React.FormEvent) => {
    e.preventDefault();
    const item = editingItem as Batch;
    if (!item.id || !item.name) {
      alert("Batch ID and Name are required.");
      return;
    }

    if (isNewRecord) {
      if (batches.some((b) => b.id === item.id)) {
        alert("A cohort batch with this ID already exists.");
        return;
      }
      setBatches((prev) => [...prev, item]);
      triggerStatus(`Cohort batch ${item.name} created!`);
    } else {
      setBatches((prev) => prev.map((b) => (b.id === item.id ? item : b)));
      triggerStatus(`Cohort batch ${item.name} details synchronized.`);
    }
    setEditingType(null);
  };

  // ORDERS
  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const item = ensureLegacyOrderEditorShape(editingItem) as unknown as MasterOrder;
    const trackingId = legacyTrackingId(item);
    if (!trackingId) {
      alert("Order tracking ID is required.");
      return;
    }
    if (presentFutureOrderV2History(item).status !== "not_v2") {
      triggerStatus("V2 orders are read-only.", "error");
      return;
    }
    const saved = {
      ...item,
      shipment: { ...item.shipment, trackingId },
    };

    try {
      await StorageService.saveOrder(saved);
      if (isNewRecord) {
        setOrders((prev) => [saved, ...prev]);
        triggerStatus(`Manually registered order ${trackingId}`);
      } else {
        setOrders((prev) => replaceOrderByTrackingId(prev, trackingId, saved));
        triggerStatus(`Order ${trackingId} tracking & payments updated!`);
      }
      setEditingType(null);
    } catch {
      triggerStatus("Failed to save order", "error");
    }
  };

  const handleSaveV2Workshop = async (e: React.FormEvent) => {
    e.preventDefault();
    const orderId = typeof editingItem?.orderId === "string" ? editingItem.orderId : "";
    const ownerUid = typeof editingItem?.ownerUid === "string" ? editingItem.ownerUid : "";
    const currentStage = Number(editingItem?.currentStage);
    if (!orderId || !ownerUid || !Number.isInteger(currentStage) || currentStage < 1 || currentStage > 6) {
      alert("A paid order, owner, and stage are required.");
      return;
    }
    if (!futureOrderV2PaymentsByOrderId.has(orderId)) {
      triggerStatus("Only a paid order can move into production.", "error");
      return;
    }
    const existingWorkshop = futureOrderV2WorkshopByOrderId.get(orderId);
    const status = workshopStageStatus(
      currentStage,
      businessSettings.productionSettings.defaultPickupLocation,
    );
    try {
      await setDoc(doc(db, FUTURE_ORDER_V2_WORKSHOP_COLLECTION, orderId), {
        schemaVersion: 1,
        orderId,
        ownerUid,
        currentStage,
        status,
        stageHistory: appendWorkshopStageHistory(
          existingWorkshop,
          currentStage,
          status,
          new Date().toISOString(),
        ),
        estimatedDeliveryDate:
          typeof editingItem?.estimatedDeliveryDate === "string"
            ? editingItem.estimatedDeliveryDate
            : "",
        pickupPin: resolveWorkshopPickupPin(currentStage, existingWorkshop),
        dispatchStatus:
          editingItem?.dispatchStatus === "dispatched" || editingItem?.dispatchStatus === "arrived"
            ? editingItem.dispatchStatus
            : "not_dispatched",
        updatedAt: serverTimestamp(),
      });
      triggerStatus(`Workshop progress saved for ${orderId}`);
      setEditingType(null);
    } catch {
      triggerStatus("Failed to save workshop progress", "error");
    }
  };

  const handleSaveV2PersonalizedPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    const orderId = typeof editingItem?.orderId === "string" ? editingItem.orderId : "";
    const ownerUid = typeof editingItem?.ownerUid === "string" ? editingItem.ownerUid : "";
    const occurrenceKey = typeof editingItem?.occurrenceKey === "string" ? editingItem.occurrenceKey : "";
    const amountCents = parseEuroAmountToCents(String(editingItem?.amountEuros ?? ""));
    const seeds = Array.isArray(editingItem?.seeds)
      ? (editingItem.seeds as PersonalizedEvaluationSeed[])
      : [];
    if (!orderId || !ownerUid || !occurrenceKey || amountCents === null) {
      alert("Enter the evaluated euro amount.");
      return;
    }
    const outcome = evaluatePersonalizedAddition({
      existing: futureOrderV2PersonalizedPricesByOrderId.get(orderId) ?? null,
      orderId,
      ownerUid,
      seeds,
      occurrenceKey,
      amountCents,
      tailorNote: typeof editingItem?.tailorNote === "string" ? editingItem.tailorNote : "",
      toEmail: typeof editingItem?.customerEmail === "string" ? editingItem.customerEmail : "",
      customerName: typeof editingItem?.customerName === "string" ? editingItem.customerName : "",
      orderLink: buildPersonalizedPriceOrderLink(
        typeof window !== "undefined" ? window.location.origin : "",
        orderId,
      ),
    });
    if (outcome.status !== "ready") {
      alert(outcome.message);
      return;
    }
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, FUTURE_ORDER_V2_PERSONALIZED_PRICE_COLLECTION, orderId), {
        ...outcome.record,
        updatedAt: serverTimestamp(),
      });
      const { notificationId, ...notification } = outcome.notification;
      batch.set(doc(db, FUTURE_ORDER_V2_NOTIFICATION_OUTBOX_COLLECTION, notificationId), {
        ...notification,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      const pricedLine = outcome.record.lines.find((line) => line.occurrenceKey === occurrenceKey);
      setEditingItem({
        ...editingItem,
        amountEuros: (amountCents / 100).toFixed(2),
        tailorNote: pricedLine?.tailorNote ?? "",
        contactMessage: pricedLine?.contactMessage ?? "",
        contactFollowUp: pricedLine?.contactFollowUp ?? "",
      });
      triggerStatus(
        `Personalized price saved for ${orderId}. Copy the contact script below. Nothing is sent automatically.`,
      );
    } catch {
      triggerStatus("Failed to save the personalized price", "error");
    }
  };

  const handleDeleteOrder = async (trackingId: string) => {
    try {
      await StorageService.deleteDocument("orders", trackingId);
      triggerStatus("Order deleted.", "info");
    } catch (err) {
      triggerStatus("Failed to delete order", "error");
    }
  };

  // SHOWPIECES
  const handleSaveShowpiece = (e: React.FormEvent) => {
    e.preventDefault();
    const item = editingItem as Showpiece;
    if (!item.id || !item.title) {
      alert("Showpiece ID and Title are required.");
      return;
    }

    if (isNewRecord) {
      if (showpieces.some((s) => s.id === item.id)) {
        alert("A showpiece with this ID already exists.");
        return;
      }
      if (setShowpieces) {
        setShowpieces((prev) => [...prev, item]);
      }
      triggerStatus(`Created showpiece "${item.title}" successfully!`);
    } else {
      if (setShowpieces) {
        setShowpieces((prev) => prev.map((s) => (s.id === item.id ? item : s)));
      }
      triggerStatus(`Updated showpiece "${item.title}" successfully!`);
    }
    setEditingType(null);
  };

  const handleDeleteShowpiece = async (id: string) => {
    try {
      await StorageService.deleteDocument("showpieces", id);
      triggerStatus("Showpiece deleted.", "info");
    } catch (err) {
      triggerStatus("Failed to delete showpiece", "error");
    }
  };

  // COMMUNITY PHOTOS
  const handleSavePhoto = (e: React.FormEvent) => {
    e.preventDefault();
    const item = editingItem as CommunityPhoto;
    if (!item.id) {
      alert("Photo ID is required.");
      return;
    }
    if (!item.url) {
      alert("Photo Image or URL is required.");
      return;
    }

    if (isNewRecord) {
      if (communityPhotos.length >= 20) {
        alert(
          "Maximum capacity reached! The community photo gallery has a strict limit of 20 photos. Please delete some photos before adding new ones.",
        );
        return;
      }
      if (communityPhotos.some((p) => p.id === item.id)) {
        alert("A photo with this ID already exists.");
        return;
      }
      if (setCommunityPhotos) {
        setCommunityPhotos((prev) => [...prev, item]);
      }
      triggerStatus(`Added photo "${item.id}" successfully!`);
    } else {
      if (setCommunityPhotos) {
        setCommunityPhotos((prev) =>
          prev.map((p) => (p.id === item.id ? item : p)),
        );
      }
      triggerStatus(`Updated photo "${item.id}" successfully!`);
    }
    setEditingType(null);
  };

  const handleDeletePhoto = async (id: string) => {
    try {
      await StorageService.deleteDocument("communityPhotos", id);
      triggerStatus("Community photo deleted.", "info");
    } catch (err) {
      triggerStatus("Failed to delete photo", "error");
    }
  };

  const handleDeleteCatalogOption = async (id: string) => {
    if (!window.confirm("Delete this Custom Details option?")) return;
    try {
      await StorageService.deleteCatalogOption(id);
      setCustomDetailCatalog((previous) =>
        previous.filter((option) => option.id !== id),
      );
      triggerStatus("Custom Details option deleted.", "info");
    } catch (err) {
      console.error("Failed to delete Custom Details option", err);
      triggerStatus("Failed to delete Custom Details option.", "error");
    }
  };

  // ----------------------------------------------------
  // Render Filters & Helpers
  // ----------------------------------------------------
  const filteredCustomers = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(userSearch.toLowerCase()) ||
      c.email.toLowerCase().includes(userSearch.toLowerCase()) ||
      c.phone.includes(userSearch) ||
      (c.role && c.role.toLowerCase().includes(userSearch.toLowerCase())),
  );

  const sortedAdminCategories = sortDesignStyleCategories(
    adminDesignStyleCategories,
  );
  const adminCategoryById = new Map<string, DesignStyleCategory>(
    sortedAdminCategories.map((category) => [category.id, category]),
  );
  const categoryUsageCountById = getCategoryUsageCountById(adminStyles);

  const filteredStyles = adminStyles.filter((s) => {
    const query = styleSearch.toLowerCase();
    const matchesSearch =
      s.name.toLowerCase().includes(query) ||
      s.id.toLowerCase().includes(query) ||
      s.description.toLowerCase().includes(query);
    if (!matchesSearch) return false;
    if (styleCategoryFilter === "all") return true;
    if (styleCategoryFilter === "uncategorized") {
      return !s.categoryIds || s.categoryIds.length === 0;
    }
    return Boolean(s.categoryIds?.includes(styleCategoryFilter));
  });
  const draftStyleCount = adminStyles.filter(
    (s) => s.designStyleAuthority.lifecycle === "draft",
  ).length;
  const visibleStyles = sortAdminDesignStyles(
    styleSubTab === "drafts"
      ? filteredStyles.filter((s) => s.designStyleAuthority.lifecycle === "draft")
      : filteredStyles,
    styleListSort,
  );
  const ADMIN_STYLE_LIST_PAGE_SIZE = 24;

  // All Styles / Drafts grid pagination (24 per page). The requested page is
  // clamped so the list shrinking never leaves an empty page.
  const pagedStyles = paginateDesignStyleEntries(
    visibleStyles,
    styleListPage,
    ADMIN_STYLE_LIST_PAGE_SIZE,
  );
  useEffect(() => {
    if (styleListPage !== pagedStyles.page) setStyleListPage(pagedStyles.page);
  }, [styleListPage, pagedStyles.page]);

  // After a save: once the saved style is in the visible list, switch to the
  // page that contains it before the card-focus effect scrolls/focuses it.
  useEffect(() => {
    if (!pendingStyleFocusId) return;
    const index = visibleStyles.findIndex((style) => style.id === pendingStyleFocusId);
    if (index < 0) return;
    const targetPage = Math.floor(index / ADMIN_STYLE_LIST_PAGE_SIZE) + 1;
    if (pagedStyles.page !== targetPage) setStyleListPage(targetPage);
  }, [pendingStyleFocusId, visibleStyles, pagedStyles.page]);

  const styleTabs = [
    { id: "add", label: "Add Design" },
    { id: "styles", label: "All Styles" },
    { id: "drafts", label: "Drafts" },
    { id: "categories", label: "Categories" },
    { id: "catalogue", label: "Custom Detail Catalogue" },
  ] as const;
  const handleStyleTabKeyDown = (event: React.KeyboardEvent) => {
    const currentIndex = styleTabs.findIndex((tab) => tab.id === styleSubTab);
    let nextIndex = -1;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % styleTabs.length;
    else if (event.key === "ArrowLeft")
      nextIndex = (currentIndex - 1 + styleTabs.length) % styleTabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = styleTabs.length - 1;
    if (nextIndex < 0) return;
    event.preventDefault();
    const nextTab = styleTabs[nextIndex];
    setStyleSubTab(nextTab.id);
    setEditingType(null);
    if (typeof document !== "undefined") {
      document.getElementById(`style-tab-${nextTab.id}`)?.focus?.();
    }
  };
  const styleSaveButtonLabel = isSavingStyle
    ? "Saving..."
    : editingType === "style" &&
        editingItem &&
        getDesignStyleAuthorityMetadata(editingItem as StyleCategory)?.lifecycle ===
          "published"
      ? "Publish Style"
      : "Save Style Record";
  const editingStyleAuthority =
    editingType === "style" && editingItem
      ? getDesignStyleAuthorityMetadata(editingItem as StyleCategory)
      : null;

  const fabricCodeSuggestions = suggestInitialFabricCode(fabrics);

  const filteredFabrics = fabrics
    .filter(
      (f) =>
        f.name.toLowerCase().includes(fabricSearch.toLowerCase()) ||
        f.code.toLowerCase().includes(fabricSearch.toLowerCase()) ||
        (f.category || "").toLowerCase().includes(fabricSearch.toLowerCase()),
    )
    .sort(compareFabricCodesForAdmin);

  const filteredBatches = batches.filter(
    (b) =>
      b.name.toLowerCase().includes(batchSearch.toLowerCase()) ||
      b.id.toLowerCase().includes(batchSearch.toLowerCase()) ||
      (b.pickupLocation &&
        b.pickupLocation.toLowerCase().includes(batchSearch.toLowerCase())),
  );

  const paymentStateForOrder = (order: (typeof orders)[number]) => {
    try {
      const history = presentFutureOrderV2History(order);
      return adminOrderPaymentState({
        historyStatus: history.status,
        hasV2PaymentRecord:
          history.status === "valid" && futureOrderV2PaymentsByOrderId.has(history.value.orderId),
        legacyIsPaid: order.payment?.isPaid,
      });
    } catch {
      return "unknown" as const;
    }
  };
  const documentationOrderSummary = summarizeAdminDocumentationOrders(orders);
  const orderPaymentCounts = orders.reduce(
    (counts, order) => {
      counts.all += 1;
      const state = paymentStateForOrder(order);
      if (state === "paid" || state === "awaiting") counts[state] += 1;
      return counts;
    },
    { all: 0, paid: 0, awaiting: 0 },
  );

  const filteredOrders = orders.filter((order) => {
    try {
    if (!matchesAdminPaymentFilter(orderPaymentFilter, paymentStateForOrder(order))) {
      return false;
    }
    const query = orderSearch.toLowerCase();
    const includesQuery = (value: unknown) => String(value ?? "").toLowerCase().includes(query);
    const v2History = presentFutureOrderV2History(order);
    if (v2History.status === "valid") {
      return [
        v2History.value.orderId,
        v2History.value.customer?.fullName,
        v2History.value.customer?.email,
        (() => {
          const paid = futureOrderV2PaymentsByOrderId.get(v2History.value.orderId);
          return paid ? getFutureOrderV2ProviderTransactionId(paid) : "";
        })(),
        ...v2History.value.occurrences.flatMap((occurrence) => [
          occurrence.garmentLabel,
          occurrence.style.kind === "catalogue"
            ? occurrence.style.name
            : occurrence.style.displayLabel,
        ]),
      ].some(includesQuery);
    }
    if (v2History.status === "invalid_history") {
      return includesQuery((order as unknown as { orderId?: unknown }).orderId);
    }
    return [
      order.shipment?.trackingId,
      order.customer?.name,
      order.customer?.email,
      order.style?.name,
      order.fabric?.name,
    ].some(includesQuery);
    } catch {
      return orderPaymentFilter === "all";
    }
  });

  const filteredPhotos = communityPhotos.filter(
    (p) =>
      p.id.toLowerCase().includes(photoSearch.toLowerCase()) ||
      (p.caption &&
        p.caption.toLowerCase().includes(photoSearch.toLowerCase())) ||
      (p.cohortName &&
        p.cohortName.toLowerCase().includes(photoSearch.toLowerCase())) ||
      (p.deliveryYear && p.deliveryYear.toString().includes(photoSearch)),
  );

  return (
    <div
      data-admin-full-width="true"
      className="w-full max-w-none space-y-3 sm:space-y-5 font-sans py-1 sm:py-2"
    >
      {/* Toast HUD Status messages */}
      <AnimatePresence>
        {statusMsg && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            role={statusMsg.type === "error" ? "alert" : "status"}
            className={`fixed top-24 left-1/2 transform -translate-x-1/2 z-50 px-6 py-3 rounded-full shadow-2xl flex items-center gap-2 text-xs font-semibold uppercase tracking-wider border ${
              statusMsg.type === "error"
                ? "bg-red-700 text-white border-red-300"
                : "bg-heritage-green text-heritage-gold border-heritage-gold/30"
            }`}
          >
            {statusMsg.type === "error" ? (
              <AlertTriangle size={14} className="text-white" />
            ) : (
              <Check size={14} className="text-heritage-gold" />
            )}
            <span>{statusMsg.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Page Header */}
      <div
        data-admin-header="compact"
        className="text-center space-y-1.5 sm:space-y-2.5 flex flex-col items-center"
      >
        <div className="hidden sm:block mb-1">
          <img
            loading="lazy"
            src={odogwuLogo}
            alt="The Odogwu Heritage Official Logo"
            className="w-16 h-16 rounded-full border-2 border-heritage-gold/35 object-cover bg-heritage-forest shadow-md"
            referrerPolicy="no-referrer"
          />
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 sm:px-3 sm:py-1 bg-heritage-gold/10 text-heritage-gold border border-heritage-gold/25 rounded-full text-[10px] font-bold uppercase tracking-widest">
          <Database size={11} className="animate-pulse text-heritage-gold shrink-0" />{" "}
          Relational Database Management Panel
        </span>
        <h1 className="text-xl sm:text-3xl font-display font-semibold text-heritage-green leading-tight tracking-tight">
          Bespoke Tailoring Database Hub
        </h1>
        <p className="hidden sm:block text-xs sm:text-sm text-heritage-ink/70 max-w-2xl mx-auto leading-relaxed">
          Manage, create, and audit live relational records. Changes propagate
          instantly to active client tracking dashboards and the live
          configurator studio.
        </p>
      </div>

      <div className="flex flex-col gap-4 sm:gap-5">
        {/* Top Navigation Bar (wraps cleanly on all screen sizes, full-width viewport below) */}
        <nav
          aria-label="Admin portal sections"
          data-admin-top-nav="true"
          className="w-full"
        >
          <div className="flex flex-wrap items-center gap-1.5 bg-[#12422C] p-2 rounded-2xl border border-heritage-gold/15 w-full">
            {[
              {
                id: "documentation",
                label: "Schema Models & ERD",
                icon: BookOpen,
                condition: true // Everyone who can view staff dashboard
              },
              { id: "operations", label: "Operations Dashboard", icon: Layers, condition: AuthorizationEngine.canViewReports(currentUser) },
              { id: "users", label: "Users & Profiles", icon: User, condition: AuthorizationEngine.canManageCustomers(currentUser) },
              { id: "styles", label: "Design Styles", icon: Shirt, condition: AuthorizationEngine.canManageReferenceData(currentUser) },
              { id: "fabrics", label: "Fabrics Catalogue", icon: Layers, condition: AuthorizationEngine.canManageFabrics(currentUser) },
              { id: "batches", label: "Sourcing Batches", icon: Layers2, condition: AuthorizationEngine.canManageBatches(currentUser) },
              { id: "orders", label: canManageOrders ? "Master Orders" : "Production Orders", icon: ClipboardList, condition: canViewProductionOrders },
              { id: "showpieces", label: "Gallery Showpieces", icon: Tag, condition: AuthorizationEngine.canManageShowpieces(currentUser) },
              { id: "photos", label: "Community & Cohorts", icon: Image, condition: AuthorizationEngine.canManageGallery(currentUser) },
              { id: "reviews", label: "Customer Reviews", icon: Star, condition: AuthorizationEngine.canManageGallery(currentUser) },
              { id: "feedback", label: "Site Feedback", icon: MessageSquare, condition: AuthorizationEngine.canViewReports(currentUser) },
              { id: "media", label: "Media Library", icon: Image, condition: AuthorizationEngine.canManageMedia(currentUser) },
              { id: "plugins", label: "Plugins", icon: Puzzle, condition: AuthorizationEngine.canManageSettings(currentUser) },
              { id: "audit", label: "Audit Logs", icon: FileText, condition: AuthorizationEngine.canManageUsers(currentUser) },
              { id: "roles", label: "Roles", icon: ShieldCheck, condition: AuthorizationEngine.canManageUsers(currentUser) },
              {
                id: "compliance",
                label: "Compliance & GDPR",
                icon: ShieldCheck,
                condition: AuthorizationEngine.canManageSettings(currentUser)
              },
              { id: "settings", label: "System Settings", icon: Sliders, condition: AuthorizationEngine.canManageSettings(currentUser) },
            ].filter(tab => tab.condition !== false).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id as TabType);
                    setEditingType(null);
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3 sm:py-2 text-[10px] md:text-[11px] font-bold uppercase tracking-wide sm:tracking-wider rounded-xl transition cursor-pointer select-none text-left ${
                    isActive
                      ? "bg-heritage-green text-heritage-gold border border-heritage-gold/25 shadow-md font-bold"
                      : "text-white hover:text-white hover:bg-heritage-forest/30"
                  }`}
                >
                  <Icon size={14} className="shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* CORE VIEWPORT */}
        <div className="w-full min-w-0">
          <div className="bg-white border border-heritage-gold/15 rounded-3xl p-4 sm:p-6 shadow-sm h-full">
            {/* EDITING FORMS OVERLAYS */}
            {editingType && (editingItem || editingType === "catalog_option") && (
              <div
                ref={catalogEditorRef}
                tabIndex={-1}
                data-testid="admin-record-editor"
                className="scroll-mt-28 mb-8 p-6 bg-heritage-forest/5 border-2 border-heritage-gold/20 rounded-2xl text-left space-y-4 focus:outline-none"
              >
                <div className="flex items-center justify-between border-b border-heritage-gold/10 pb-3">
                  <h3 className="text-sm font-bold font-serif text-heritage-green uppercase tracking-wider">
                    {(() => {
                      const entityNames: Record<string, string> = {
                        user: "User Profile",
                        style: "Garment Option",
                        fabric: "Fabric Item",
                        batch: "Sourcing Batch",
                        order: "Master Order",
                        "v2-workshop": "Workshop Progress",
                        "v2-personalized-price": "Personalized Price",
                        showpiece: "Gallery Showpiece",
                        photo: "Community Photo",
                        catalog_option: "Custom Detail Option",
                      };
                      const name = entityNames[editingType] || "Record";
                      const creating =
                        editingType === "catalog_option"
                          ? isNewCatalogOption
                          : isNewRecord;
                      return creating
                        ? `➕ Add New ${name}`
                        : `✏️ Modify Selected ${name}`;
                    })()}
                  </h3>
                  <button
                    onClick={() => setEditingType(null)}
                    className="h-7 w-7 rounded-full bg-heritage-forest/15 text-heritage-green flex items-center justify-center hover:bg-heritage-green hover:text-heritage-gold transition cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>

                {/* Entity-Specific Form Elements */}
                {editingType === "user" && (
                  <form
                    onSubmit={handleSaveUser}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-sans"
                  >
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Email Address (Key / Login)
                      </label>
                      <input
                        type="email"
                        required
                        disabled={!isNewRecord}
                        value={editingItem.email}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            email: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg focus:ring-1 focus:ring-heritage-gold"
                        placeholder="e.g. x.e@asml-corp.nl"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Customer Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={editingItem.name}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            name: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                        placeholder="e.g. Xavier E."
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Phone Number
                      </label>
                      <input
                        type="text"
                        value={editingItem.phone}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            phone: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                        placeholder="e.g. +31 6 1234 5678"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Campus Location / Pickup Lockers
                      </label>
                      <input
                        type="text"
                        value={editingItem.location}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            location: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                        placeholder={`e.g. ${businessSettings.productionSettings.defaultPickupLocation}`}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Organizational Role
                      </label>
                      <select
                        value={editingItem.role || "Engineer"}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            role: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      >
                        <option value="Active Cohort Member">
                          Active Cohort Member
                        </option>
                        <option value="Customer">Customer</option>
                        <option value="Tailor">Tailor (Read-Only Production Orders)</option>
                        <option value="Engineer">Engineer</option>
                        <option value="NTCC Founder & Coordinator">
                          NTCC Founder & Coordinator
                        </option>
                        <option value="Lead Fabric Sourcing Agent">
                          Lead Fabric Sourcing Agent
                        </option>
                      </select>
                    </div>
                    <div className="sm:col-span-2 pt-4 flex gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => setEditingType(null)}
                        className="px-4 py-2 bg-gray-100 rounded-lg font-bold"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 bg-heritage-green text-heritage-gold font-bold rounded-lg border border-heritage-gold/20"
                      >
                        Save Customer Record
                      </button>
                    </div>
                  </form>
                )}

                {editingType === "catalog_option" && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const item = editingCatalogOption;
                      if (!item.id || !item.label || !item.description || !item.garmentGroup || !item.selectionGroup || item.eligibleDemographics.length === 0) {
                        alert("Missing required fields");
                        return;
                      }
                      if (
                        isNewCatalogOption &&
                        customDetailCatalog.some((option) => option.id === item.id)
                      ) {
                        alert("An option with this ID already exists.");
                        return;
                      }
                      if (
                        item.requiresEvaluation !== true &&
                        (!Number.isInteger(item.priceCents) ||
                          item.priceCents < 0)
                      ) {
                        alert("Price must be a non-negative whole number of cents.");
                        return;
                      }
                      try {
                        item.updatedAt = new Date().toISOString();
                        item.createdAt = item.createdAt || item.updatedAt;
                        await StorageService.saveCatalogOption(item);
                        
                        setCustomDetailCatalog((prev: any) => {
                          const existing = prev.find((o: any) => o.id === item.id);
                          if (existing) return prev.map((o: any) => o.id === item.id ? item : o);
                          return [...prev, item];
                        });
                        setEditingType(null);
                        setEditingCatalogOption(null);
                      } catch (err) {
                        alert("Failed to save catalog option");
                      }
                    }}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-sans"
                  >
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">Option ID (Primary Key)</label>
                      <input
                        type="text"
                        required
                        disabled={!isNewCatalogOption}
                        value={editingCatalogOption?.id || ""}
                        onChange={(e) => setEditingCatalogOption({ ...editingCatalogOption, id: e.target.value })}
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">Customer-Facing Label</label>
                      <input
                        type="text"
                        required
                        value={editingCatalogOption?.label || ""}
                        onChange={(e) => setEditingCatalogOption({ ...editingCatalogOption, label: e.target.value })}
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label className="font-bold text-heritage-green">Description</label>
                      <textarea
                        required
                        value={editingCatalogOption?.description || ""}
                        onChange={(e) => setEditingCatalogOption({ ...editingCatalogOption, description: e.target.value })}
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg min-h-[60px]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">Garment Group</label>
                      <select
                        required
                        value={editingCatalogOption?.garmentGroup || ""}
                        onChange={(e) => setEditingCatalogOption({ ...editingCatalogOption, garmentGroup: e.target.value })}
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      >
                        {['shirt', 'dress', 'neck', 'standard_shorts', 'bum_shorts', 'trousers', 'skirt', 'suit_jacket', 'waistcoat', 'crop_blazer', 'personalized'].map(g => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">Selection Group</label>
                      <select
                        required
                        value={editingCatalogOption?.selectionGroup || ""}
                        onChange={(e) => {
                          const selectionGroup = e.target.value;
                          const garmentSpec =
                            editingCatalogOption?.fabricCapacityGarmentSpec;
                          setEditingCatalogOption({
                            ...editingCatalogOption,
                            selectionGroup,
                            ...(garmentSpec
                              ? {
                                  fabricCapacityGarmentSpec: {
                                    ...garmentSpec,
                                    key: `custom-detail:${selectionGroup}:${garmentSpec.garmentType}`,
                                  },
                                }
                              : {}),
                          });
                        }}
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      >
                        {ALL_CUSTOM_DETAIL_SELECTION_GROUPS.map(g => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">Price (in cents, e.g. 6500 for €65.00)</label>
                      <input
                        type="number"
                        min="0"
                        required
                        value={editingCatalogOption?.priceCents ?? ""}
                        onChange={(e) => {
                          const rawPrice = e.target.value;
                          setEditingCatalogOption({
                            ...editingCatalogOption,
                            priceCents:
                              rawPrice === "" ? undefined : Number(rawPrice),
                          });
                        }}
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Display Order
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={editingCatalogOption?.displayOrder ?? 0}
                        onChange={(e) =>
                          setEditingCatalogOption({
                            ...editingCatalogOption,
                            displayOrder: parseInt(e.target.value, 10) || 0,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green block">Eligible Demographics</label>
                      <div className="flex gap-4 mt-2">
                        {['male', 'female', 'unisex'].map(d => (
                          <label key={d} className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={(editingCatalogOption?.eligibleDemographics || []).includes(d)}
                              onChange={(e) => {
                                const curr = editingCatalogOption?.eligibleDemographics || [];
                                setEditingCatalogOption({
                                  ...editingCatalogOption,
                                  eligibleDemographics: e.target.checked ? [...curr, d] : curr.filter((x: string) => x !== d)
                                });
                              }}
                              className="h-4 w-4 text-heritage-green rounded"
                            />
                            <span className="capitalize">{d}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-2 sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <label className="flex items-center gap-2 cursor-pointer p-2 bg-heritage-cream/30 rounded border border-heritage-gold/20">
                        <input
                          type="checkbox"
                          checked={editingCatalogOption?.active ?? true}
                          onChange={(e) => setEditingCatalogOption({ ...editingCatalogOption, active: e.target.checked })}
                          className="h-4 w-4 text-heritage-green rounded"
                        />
                        <span className="font-bold text-heritage-green">Active (Available for new orders)</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer p-2 bg-heritage-cream/30 rounded border border-heritage-gold/20">
                        <input
                          type="checkbox"
                          checked={editingCatalogOption?.required ?? true}
                          onChange={(e) =>
                            setEditingCatalogOption({
                              ...editingCatalogOption,
                              required: e.target.checked,
                            })
                          }
                          className="h-4 w-4 text-heritage-green rounded"
                        />
                        <span className="font-bold text-heritage-green">
                          Required by Default
                        </span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer p-2 bg-heritage-cream/30 rounded border border-heritage-gold/20">
                        <input
                          type="checkbox"
                          checked={editingCatalogOption?.allowMultiple ?? false}
                          onChange={(e) =>
                            setEditingCatalogOption({
                              ...editingCatalogOption,
                              allowMultiple: e.target.checked,
                            })
                          }
                          className="h-4 w-4 text-heritage-green rounded"
                        />
                        <span className="font-bold text-heritage-green">
                          Allow Multiple
                        </span>
                      </label>
                    </div>

                    <div className="space-y-3 sm:col-span-2 rounded-xl border border-heritage-gold/20 bg-heritage-cream/20 p-3">
                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={Boolean(
                            editingCatalogOption?.fabricCapacityGarmentSpec,
                          )}
                          onChange={(event) => {
                            if (!event.target.checked) {
                              const nextOption = { ...editingCatalogOption };
                              delete nextOption.fabricCapacityGarmentSpec;
                              setEditingCatalogOption(nextOption);
                              return;
                            }
                            const garmentType: FabricGarmentType = "shirt";
                            setEditingCatalogOption({
                              ...editingCatalogOption,
                              allowMultiple: false,
                              informational: false,
                              fabricCapacityGarmentSpec: {
                                key: `custom-detail:${editingCatalogOption?.selectionGroup || "additional_physical_garment"}:${garmentType}`,
                                garmentType,
                                fabricUnits:
                                  FABRIC_GARMENT_CAPACITY_UNITS[garmentType],
                              },
                            });
                          }}
                          className="h-4 w-4 rounded text-heritage-green"
                        />
                        <span className="font-bold text-heritage-green">
                          Adds one physical garment
                        </span>
                      </label>
                      {editingCatalogOption?.fabricCapacityGarmentSpec && (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="space-y-1">
                            <label className="font-bold text-heritage-green">
                              Physical Garment Type
                            </label>
                            <select
                              value={
                                editingCatalogOption.fabricCapacityGarmentSpec
                                  .garmentType
                              }
                              onChange={(event) => {
                                const garmentType = event.target
                                  .value as FabricGarmentType;
                                setEditingCatalogOption({
                                  ...editingCatalogOption,
                                  allowMultiple: false,
                                  fabricCapacityGarmentSpec: {
                                    key: `custom-detail:${editingCatalogOption.selectionGroup}:${garmentType}`,
                                    garmentType,
                                    fabricUnits:
                                      FABRIC_GARMENT_CAPACITY_UNITS[
                                        garmentType
                                      ],
                                  },
                                });
                              }}
                              className="w-full rounded-lg border border-heritage-gold/20 bg-white px-3 py-2"
                            >
                              {STYLE_BASE_GARMENT_TYPES.filter(
                                (garmentType) => garmentType !== "agbada",
                              ).map((garmentType) => (
                                <option key={garmentType} value={garmentType}>
                                  {getFabricGarmentLabel(garmentType)}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="space-y-1">
                            <label className="font-bold text-heritage-green">
                              Fabric Capacity
                            </label>
                            <div className="rounded-lg border border-heritage-gold/20 bg-white px-3 py-2">
                              {
                                editingCatalogOption.fabricCapacityGarmentSpec
                                  .fabricUnits
                              }{" "}
                              fabric unit(s)
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                    
                    <div className="col-span-1 sm:col-span-2 flex justify-end gap-3 mt-4 pt-4 border-t border-heritage-gold/20">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingType(null);
                          setEditingCatalogOption(null);
                        }}
                        className="px-4 py-2 text-heritage-ink/70 font-bold hover:bg-gray-100 rounded-lg transition cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-6 py-2 bg-heritage-green text-heritage-gold font-bold rounded-lg shadow-sm hover:bg-emerald-800 transition cursor-pointer"
                      >
                        Save Option
                      </button>
                    </div>
                  </form>
                )}

                {editingType === "style" && (
                  <form
                    onSubmit={handleSaveStyle}
                    className="text-xs font-sans max-lg:pb-20"
                  >
                    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
                    <div className="col-span-1 sm:col-span-2 border-b border-heritage-gold/20 pb-2">
                      <h3 className="font-serif text-lg font-bold text-heritage-green">Core information</h3>
                      <p className="mt-1 text-[11px] leading-relaxed text-heritage-ink/60">Create the customer-facing Design Style here. Its generated ID remains stable after publication.</p>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Design Style ID (Generated)
                      </label>
                      <input
                        type="text"
                        required
                        readOnly
                        value={editingItem.id}
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-gray-50 text-heritage-ink/65 rounded-lg font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Publication Lifecycle
                      </label>
                      <select
                        value={editingStyleAuthority?.lifecycle || "draft"}
                        onChange={(event) => {
                          if (!editingStyleAuthority) return;
                          setEditingItem({
                            ...editingItem,
                            designStyleAuthority: {
                              ...editingStyleAuthority,
                              lifecycle: event.target.value as DesignStyleLifecycle,
                            },
                          });
                        }}
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      >
                        <option value="draft">Draft — Admin only</option>
                        <option value="published">Published — Customer visible</option>
                        <option value="disabled">Disabled — Unavailable</option>
                        <option value="archived">Archived — Retained</option>
                      </select>
                      <p className="text-[10px] text-heritage-ink/60">
                        Public revision {editingStyleAuthority?.publicRevision || 0};
                        eligibility revision {editingStyleAuthority?.eligibilityRevision || 0}.
                      </p>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Display Order
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={editingStyleAuthority?.displayOrder || 0}
                        onChange={(event) => {
                          if (!editingStyleAuthority) return;
                          setEditingItem({
                            ...editingItem,
                            designStyleAuthority: {
                              ...editingStyleAuthority,
                              displayOrder: Math.max(
                                0,
                                Number.parseInt(event.target.value, 10) || 0,
                              ),
                            },
                          });
                        }}
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Design Style Name
                      </label>
                      <input
                        type="text"
                        required
                        value={editingItem.name}
                        onChange={(e) => {
                          const newName = e.target.value;
                          setEditingItem({ ...editingItem, name: newName });
                        }}
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                        placeholder="e.g. Royal Senator"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Collection Audience
                      </label>
                      <select
                        aria-label="Collection Audience"
                        value={editingItem.gender || "male"}
                        onChange={(event) => {
                          const nextGender = event.target.value;
                          const representedGenders =
                            deriveRepresentedGendersFromStyleAudience(
                              nextGender,
                            );
                          setEditingItem((prev: any) => {
                            const conf = prev.customDetailConfig || {
                              supportedGarmentGroups: [],
                              requiredSelectionGroups: [],
                              enabled: true,
                            };
                            return {
                              ...prev,
                              gender: nextGender,
                              customDetailConfig: {
                                ...conf,
                                representedGenders,
                                featuresMaleAndFemale:
                                  deriveFeaturesMaleAndFemale(
                                    representedGenders,
                                  ),
                              },
                            };
                          });
                          if (isNewRecord && !outfitTypeManuallyChanged) {
                            const defaultOutfitType = getDefaultOutfitTypeForGender(
                              nextGender,
                              { outfitTypes: effectiveStyleOutfitTypes },
                              DEFAULT_BUSINESS_SETTINGS.outfitTypes || [],
                            );
                            setEditingItem((prev: any) => ({
                              ...prev,
                              outfitType: defaultOutfitType,
                            }));
                          }
                        }}
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      >
                        {resolveDesignStyleGenderOptions(genderOptionsCollection).map(
                          (option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ),
                        )}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="font-bold text-heritage-green">
                          Outfit Type
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setShowQuickAddOutfitType(!showQuickAddOutfitType);
                            if (!showQuickAddOutfitType) {
                              setQuickAddOutfitTypeValue("");
                              setQuickAddOutfitTypeError(null);
                            }
                          }}
                          className="text-xs text-heritage-green hover:text-heritage-gold font-medium transition-colors"
                          aria-label={showQuickAddOutfitType ? "Cancel adding new outfit type" : "Add new outfit type"}
                        >
                          {showQuickAddOutfitType ? "Cancel" : "+ Add new"}
                        </button>
                      </div>
                      <p className="text-[10px] text-heritage-ink/60">
                        Shown as the style label in the customer catalogue.
                      </p>
                      {showQuickAddOutfitType && (
                        <div className="flex gap-2 min-h-11">
                          <input
                            type="text"
                            value={quickAddOutfitTypeValue}
                            onChange={(e) => {
                              setQuickAddOutfitTypeValue(e.target.value);
                              setQuickAddOutfitTypeError(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleQuickAddOutfitType();
                              } else if (e.key === "Escape") {
                                setShowQuickAddOutfitType(false);
                                setQuickAddOutfitTypeValue("");
                                setQuickAddOutfitTypeError(null);
                              }
                            }}
                            placeholder="e.g. Custom Style Name"
                            maxLength={160}
                            className="flex-1 px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-heritage-gold/30"
                            aria-label="New outfit type name"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={handleQuickAddOutfitType}
                            disabled={!quickAddOutfitTypeValue.trim() || !!quickAddOutfitTypeError}
                            className="px-3 py-2 bg-heritage-green text-white text-xs rounded-lg hover:bg-heritage-green/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                            aria-label="Save new outfit type"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowQuickAddOutfitType(false);
                              setQuickAddOutfitTypeValue("");
                              setQuickAddOutfitTypeError(null);
                            }}
                            className="px-3 py-2 border border-heritage-gold/20 bg-white text-heritage-green text-xs rounded-lg hover:bg-heritage-cream/30 transition-colors"
                            aria-label="Cancel adding new outfit type"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                      {quickAddOutfitTypeError && (
                        <p className="text-[10px] text-red-600" role="alert">
                          {quickAddOutfitTypeError}
                        </p>
                      )}
                      <select
                        aria-label="Outfit Type"
                        value={
                          editingItem.outfitType
                            ? customerCatalogueLabel(editingItem.outfitType)
                            : DEFAULT_ADMIN_STYLE_OUTFIT_TYPE
                        }
                        onChange={(event) => {
                          setOutfitTypeManuallyChanged(true);
                          setEditingItem((prev: any) =>
                            applyOutfitTypeToStyleDraft(prev, event.target.value),
                          );
                        }}
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      >
                        {resolveGroupedOutfitTypeOptions({
                          businessSettings: { outfitTypes: effectiveStyleOutfitTypes },
                          fallbackOutfitTypes: DEFAULT_BUSINESS_SETTINGS.outfitTypes || [],
                          selectedGender: editingItem.gender,
                          currentValue: editingItem.outfitType,
                        }).map((group) => (
                          <optgroup key={group.label} label={group.label}>
                            {group.options.map((label) => (
                              <option key={`${group.label}::${label}`} value={label}>
                                {label}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Garments Included
                      </label>
                      <input
                        type="text"
                        readOnly
                        aria-label="Garment Composition"
                        value={formatDerivedGarmentCompositionLabel(
                          editingItem.fabricCapacityComposition,
                          editingItem.garmentComposition,
                        )}
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-gray-50 text-heritage-ink/75 rounded-lg"
                      />
                      <p className="text-[10px] text-heritage-ink/60">
                        Updates automatically from the garment types you choose below.
                      </p>
                    </div>
                    <div
                      className="space-y-2 col-span-1 sm:col-span-2"
                      data-testid="admin-style-category-picker"
                    >
                      {(() => {
                        const selectedCategoryIds: string[] = Array.isArray(
                          editingItem.categoryIds,
                        )
                          ? editingItem.categoryIds
                          : [];
                        const activeCategories = sortedAdminCategories.filter(
                          (cat) => cat.enabled,
                        );
                        const orphanedOrArchivedSelectedIds =
                          selectedCategoryIds.filter(
                            (id) => !activeCategories.some((cat) => cat.id === id),
                          );
                        const toggleCategoryId = (categoryId: string) => {
                          const currentlySelected =
                            selectedCategoryIds.includes(categoryId);
                          if (
                            !currentlySelected &&
                            selectedCategoryIds.length >=
                              DESIGN_STYLE_CATEGORY_MAX_PER_STYLE
                          ) {
                            return;
                          }
                          const nextCategoryIds = currentlySelected
                            ? selectedCategoryIds.filter((id) => id !== categoryId)
                            : [...selectedCategoryIds, categoryId];
                          const nextDesignCategories =
                            resolveMirroredDesignCategories({
                              categoryIds: nextCategoryIds,
                              categories: adminDesignStyleCategories,
                            });
                          setEditingItem((prev: any) => ({
                            ...prev,
                            categoryIds: nextCategoryIds,
                            designCategories: nextDesignCategories,
                          }));
                        };

                        return (
                          <>
                            <div className="flex items-center justify-between gap-2">
                              <label className="font-bold text-heritage-green">
                                Style Categories (up to{" "}
                                {DESIGN_STYLE_CATEGORY_MAX_PER_STYLE})
                              </label>
                              <span className="text-[11px] font-mono text-heritage-ink/60">
                                {selectedCategoryIds.length}/
                                {DESIGN_STYLE_CATEGORY_MAX_PER_STYLE} selected
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {activeCategories.map((cat) => {
                                const isSelected = selectedCategoryIds.includes(
                                  cat.id,
                                );
                                const disabled =
                                  !isSelected &&
                                  selectedCategoryIds.length >=
                                    DESIGN_STYLE_CATEGORY_MAX_PER_STYLE;
                                return (
                                  <button
                                    key={cat.id}
                                    type="button"
                                    aria-label={`Category ${cat.name}`}
                                    aria-pressed={isSelected}
                                    disabled={disabled}
                                    onClick={() => toggleCategoryId(cat.id)}
                                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                                      isSelected
                                        ? "bg-heritage-green text-heritage-gold border-heritage-green"
                                        : "bg-white text-heritage-green border-heritage-gold/30 hover:border-heritage-green/50"
                                    } ${
                                      disabled
                                        ? "opacity-45 cursor-not-allowed"
                                        : "cursor-pointer"
                                    }`}
                                  >
                                    {cat.name}
                                  </button>
                                );
                              })}
                              {orphanedOrArchivedSelectedIds.map((id) => {
                                const archived = adminCategoryById.get(id);
                                const label = archived
                                  ? `${archived.name} (Archived)`
                                  : `${id} (Unavailable)`;
                                return (
                                  <button
                                    key={`archived-${id}`}
                                    type="button"
                                    aria-label={`Category ${label}`}
                                    aria-pressed={true}
                                    onClick={() => toggleCategoryId(id)}
                                    className="px-3 py-1.5 rounded-full text-xs font-semibold border bg-amber-50 text-amber-900 border-amber-300 cursor-pointer"
                                  >
                                    {label} &times;
                                  </button>
                                );
                              })}
                              {activeCategories.length === 0 &&
                                orphanedOrArchivedSelectedIds.length === 0 && (
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <p className="text-xs text-heritage-ink/60">
                                      No categories yet. Add categories in the Categories tab so customers can filter styles.
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setStyleSubTab("categories");
                                        setEditingType(null);
                                      }}
                                      className="text-xs text-heritage-green hover:text-heritage-gold font-medium underline transition-colors"
                                      aria-label="Manage Categories"
                                    >
                                      Manage Categories
                                    </button>
                                  </div>
                                )}
                            </div>
                            {selectedCategoryIds.length === 0 &&
                              Array.isArray(editingItem.designCategories) &&
                              editingItem.designCategories.length > 0 && (
                                <p className="text-[10px] text-heritage-ink/60">
                                  Previous tags (kept until you choose categories):{" "}
                                  {editingItem.designCategories
                                    .map((tag: string) =>
                                      normalizeDesignStyleCategoryName(tag),
                                    )
                                    .filter(Boolean)
                                    .join(", ")}
                                </p>
                              )}
                          </>
                        );
                      })()}
                    </div>
                    <div className="col-span-1 sm:col-span-2">
                      <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-heritage-gold/20 bg-white px-3 py-2">
                        <input
                          type="checkbox"
                          aria-label="Style photo shows a wearer"
                          data-design-style-shows-wearer="true"
                          checked={editingItem.showsWearer === true}
                          onChange={(event) =>
                            setEditingItem({
                              ...editingItem,
                              showsWearer: event.target.checked,
                            })
                          }
                          className="mt-0.5 h-4 w-4 rounded text-heritage-green"
                        />
                        <span>
                          <span className="block font-bold text-heritage-green">Style photo shows a wearer</span>
                          <span className="mt-1 block text-[11px] leading-relaxed text-heritage-ink/60">
                            Off by default. Turn this on only when this design’s photo shows a person wearing the style. AI Try-on can then offer “Use the style photo”, which keeps that person and changes only the customer’s fabric. It uses one try.
                          </span>
                        </span>
                      </label>
                    </div>
                    <div className="space-y-2 col-span-1 sm:col-span-2 rounded-xl border border-heritage-gold/20 bg-heritage-cream/10 p-4">
                      <div>
                        <h4 className="font-bold text-heritage-green">
                          Included Decorative Features
                        </h4>
                        <p className="mt-1 text-[10px] text-heritage-ink/60">
                          Checked features are required by this design and add
                          their configured price automatically in Design Studio
                          Step 3. Style names and descriptions do not control
                          pricing.
                        </p>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {(
                          [
                            {
                              key: "hasMonogram",
                              label: "Name Monogram",
                            },
                            {
                              key: "hasEmbroidery",
                              label: "Embroidery",
                            },
                            {
                              key: "hasMonogramTrimming",
                              label: "Monogram Trimming",
                            },
                            {
                              key: "hasLining",
                              label: "Lining",
                            },
                            {
                              key: "hasNet",
                              label: "Net",
                            },
                          ] as const
                        ).map(({ key, label }) => {
                          const usesStyleFlagOnly =
                            key === "hasLining" || key === "hasNet";
                          const checked = usesStyleFlagOnly
                            ? Boolean(
                                editingItem.includedDesignFeatures?.[key] ??
                                  editingItem[key],
                              )
                            : Boolean(
                                editingItem.includedDesignFeatures?.[key] ??
                                  editingItem[key] ??
                                  editingItem.defaultGarmentDetails?.[key],
                              );

                          return (
                            <label
                              key={key}
                              className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-150 bg-white px-3 py-2 text-xs"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(event) => {
                                  const current =
                                    editingItem.includedDesignFeatures || {};
                                  setEditingItem({
                                    ...editingItem,
                                    includedDesignFeatures: {
                                      hasMonogram:
                                        current.hasMonogram ??
                                        editingItem.hasMonogram ??
                                        editingItem.defaultGarmentDetails
                                          ?.hasMonogram ??
                                        false,
                                      hasEmbroidery:
                                        current.hasEmbroidery ??
                                        editingItem.hasEmbroidery ??
                                        editingItem.defaultGarmentDetails
                                          ?.hasEmbroidery ??
                                        false,
                                      hasMonogramTrimming:
                                        current.hasMonogramTrimming ??
                                        editingItem.hasMonogramTrimming ??
                                        editingItem.defaultGarmentDetails
                                          ?.hasMonogramTrimming ??
                                        false,
                                      hasLining:
                                        current.hasLining ??
                                        editingItem.hasLining ??
                                        false,
                                      hasNet:
                                        current.hasNet ??
                                        editingItem.hasNet ??
                                        false,
                                      [key]: event.target.checked,
                                    },
                                  });
                                }}
                                className="h-4 w-4 rounded text-heritage-green"
                              />
                              <span className="font-bold text-heritage-green">
                                {label}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                      <div className="grid grid-cols-1 gap-3 border-t border-heritage-gold/15 pt-3 sm:grid-cols-2">
                        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-150 bg-white px-3 py-2 text-xs">
                          <input
                            type="checkbox"
                            aria-label="Monogram on sleeve cuff eligible"
                            checked={editingItem.monogramCuffEligible === true}
                            onChange={(event) =>
                              setEditingItem({
                                ...editingItem,
                                monogramCuffEligible: event.target.checked,
                              })
                            }
                            className="h-4 w-4 rounded text-heritage-green"
                          />
                          <span className="font-bold text-heritage-green">
                            Monogram on Sleeve Cuff Eligible
                          </span>
                        </label>
                        <div className="space-y-1">
                          <label className="block font-bold text-heritage-green">
                            Embroidery Prominence
                          </label>
                          <select
                            aria-label="Embroidery Prominence"
                            value={
                              editingItem.embroideryProminence === "heavy"
                                ? "heavy"
                                : "standard"
                            }
                            onChange={(event) =>
                              setEditingItem({
                                ...editingItem,
                                embroideryProminence: event.target.value as
                                  | "standard"
                                  | "heavy",
                              })
                            }
                            className="w-full rounded-lg border border-heritage-gold/20 bg-white px-3 py-1.5 text-xs"
                          >
                            <option value="standard">Standard</option>
                            <option value="heavy">Heavy</option>
                          </select>
                        </div>
                      </div>
                    </div>
                    <div className="space-y-4 col-span-1 sm:col-span-2 bg-heritage-cream/10 p-4 rounded-xl border border-heritage-gold/20">
                      <h4 className="font-bold text-heritage-green text-sm mb-2 border-b border-heritage-gold/20 pb-2">Garment Guidance</h4>
                      
                      <div className="space-y-2">
                        <label className="font-bold text-heritage-green block">
                          Garments in this design
                        </label>
                        <p className="text-[10px] text-heritage-ink/60">
                          Select the garments shown in the photo. Used for "Originally designed for" guidance in Step 3, Gallery Look presets, and fabric unit metadata. Customers can still apply this design to other garments.
                        </p>
                          <div className="flex flex-wrap gap-2">
                            {(() => {
                              const unifiedGarmentTypes = getUnifiedStyleGarmentTypes(editingItem);
                              return STYLE_BASE_GARMENT_TYPES.map((garmentType) => {
                                const isCanonical = garmentType !== "other";
                                const checked = isCanonical && unifiedGarmentTypes.includes(garmentType as CanonicalPhysicalGarmentType);
                                const fabricUnits = FABRIC_GARMENT_CAPACITY_UNITS[garmentType];
                                return (
                                  <label
                                    key={garmentType}
                                    className="flex cursor-pointer items-center gap-2 rounded border border-gray-150 bg-white px-3 py-1.5 text-xs"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => {
                                        if (!isCanonical) return;
                                        const nextItem = toggleUnifiedStyleGarmentType(
                                          editingItem,
                                          garmentType as CanonicalPhysicalGarmentType,
                                        );
                                        setEditingItem(nextItem);
                                      }}
                                      className="h-4 w-4 rounded text-heritage-green"
                                    />
                                    <span>
                                      {getFabricGarmentLabel(garmentType)} ({fabricUnits})
                                    </span>
                                  </label>
                                );
                              });
                            })()}
                          </div>
                          <p
                            data-testid="admin-style-fabric-units-note"
                            className="text-[10px] text-heritage-ink/60"
                          >
                            Number = fabric units. 1 Fabric = {INTERNAL_FABRIC_UNITS_PER_FABRIC} units, so (1) shares a Fabric and ({INTERNAL_FABRIC_UNITS_PER_FABRIC}) needs a whole one.
                          </p>
                        </div>
                        <details
                          data-testid="admin-style-advanced-overrides"
                          className="col-span-1 sm:col-span-2 rounded-xl border border-heritage-gold/20 bg-white/80 p-3"
                        >
                          <summary className="cursor-pointer select-none font-bold text-heritage-green flex flex-wrap items-center justify-between gap-2">
                            <span>Advanced Garment & Custom Detail Overrides</span>
                            <span className="text-[10px] font-normal text-heritage-ink/60">
                              Auto-synced from Audience & Garment Types unless overridden
                            </span>
                          </summary>
                          <div className="mt-3 space-y-4 border-t border-heritage-gold/15 pt-3">
                        <div className="space-y-2">
                          <label className="font-bold text-heritage-green block">
                            Sleeve Option
                          </label>
                          <p className="text-[10px] text-heritage-ink/60">
                            Optional. Shown as a badge on this design's photo in Step 3 so
                            customers can see the sleeve style at a glance. Does not affect
                            Step 4 construction pricing.
                          </p>
                          <select
                            aria-label="Sleeve Option"
                            data-testid="admin-style-sleeve-option"
                            value={editingItem.sleeveOption || ""}
                            onChange={(event) => {
                              const value = event.target.value;
                              setEditingItem({
                                ...editingItem,
                                sleeveOption:
                                  value === ""
                                    ? undefined
                                    : (value as DesignStyleSleeveOption),
                              });
                            }}
                            className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg text-xs"
                          >
                            <option value="">Not specified (No badge)</option>
                            {DESIGN_STYLE_SLEEVE_OPTIONS.map((option) => (
                              <option key={option} value={option}>
                                {getDesignStyleSleeveOptionLabel(option)}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-2">
                          <label className="font-bold text-heritage-green block">Design audience</label>
                          <div className="flex gap-4">
                            {['male', 'female'].map(g => (
                              <label key={g} className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={editingItem.customDetailConfig?.representedGenders?.includes(g) || false}
                                  onChange={(e) => {
                                    const conf = editingItem.customDetailConfig || { representedGenders: [], featuresMaleAndFemale: false, supportedGarmentGroups: [], requiredSelectionGroups: [], enabled: true };
                                    const list = conf.representedGenders || [];
                                    const representedGenders = e.target.checked ? [...list, g] : list.filter((i: string) => i !== g);
                                    setEditingItem({
                                      ...editingItem,
                                      customDetailConfig: {
                                        ...conf,
                                        representedGenders,
                                        featuresMaleAndFemale:
                                          deriveFeaturesMaleAndFemale(
                                            representedGenders,
                                          ),
                                      }
                                    });
                                  }}
                                  className="h-4 w-4 text-heritage-green rounded"
                                />
                                <span className="capitalize">{g}</span>
                              </label>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-3 col-span-1 sm:col-span-2 rounded-lg border border-heritage-gold/20 bg-white p-3">
                          <div className="space-y-1">
                            <label className="font-bold text-heritage-green block">
                              Style Applicability
                            </label>
                            <p className="text-[10px] text-heritage-ink/60">
                              Controls whether customers can apply this design only to its original garments or adapt it to other selected garments in Step 3.
                            </p>
                            <select
                              aria-label="Style Applicability Mode"
                              value={
                                editingItem.styleApplicability?.mode === "adaptable"
                                  ? "adaptable"
                                  : "exact_only"
                              }
                              onChange={(event) => {
                                if (event.target.value !== "adaptable") {
                                  setEditingItem({
                                    ...editingItem,
                                    styleApplicability: { mode: "exact_only" },
                                  });
                                  return;
                                }
                                const existingGarments: CanonicalPhysicalGarmentType[] =
                                  Array.isArray(
                                    editingItem.styleApplicability?.garmentTypes,
                                  )
                                    ? editingItem.styleApplicability.garmentTypes.filter(
                                        (g: CanonicalPhysicalGarmentType) =>
                                          ADAPTABLE_DESIGN_STYLE_GARMENT_TYPES.includes(
                                            g,
                                          ),
                                      )
                                    : [];
                                const fallbackGarments: CanonicalPhysicalGarmentType[] =
                                  getUnifiedStyleGarmentTypes(
                                    editingItem,
                                  ).filter((g) =>
                                    ADAPTABLE_DESIGN_STYLE_GARMENT_TYPES.includes(
                                      g,
                                    ),
                                  );
                                const garmentTypes =
                                  existingGarments.length > 0
                                    ? existingGarments
                                    : fallbackGarments;
                                const existingDemographics: Array<"male" | "female"> =
                                  Array.isArray(
                                    editingItem.styleApplicability?.demographics,
                                  )
                                    ? editingItem.styleApplicability.demographics.filter(
                                        (d: unknown): d is "male" | "female" =>
                                          d === "male" || d === "female",
                                      )
                                    : [];
                                setEditingItem({
                                  ...editingItem,
                                  styleApplicability: {
                                    mode: "adaptable",
                                    garmentTypes,
                                    ...(existingDemographics.length > 0
                                      ? { demographics: existingDemographics }
                                      : {}),
                                  },
                                });
                              }}
                              className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg text-xs"
                            >
                              <option value="exact_only">
                                Exact Match Only (Default)
                              </option>
                              <option value="adaptable">
                                Adaptable to Selected Garments
                              </option>
                            </select>
                          </div>

                          {editingItem.styleApplicability?.mode === "adaptable" && (
                            <div className="space-y-3 border-t border-heritage-gold/15 pt-3">
                              <div className="space-y-1.5">
                                <label className="font-bold text-heritage-green block text-xs">
                                  Adaptable Garment Types
                                </label>
                                <div className="flex flex-wrap gap-2">
                                  {ADAPTABLE_DESIGN_STYLE_GARMENT_TYPES.map(
                                    (garmentType) => {
                                      const garmentLabel =
                                        getFabricGarmentLabel(garmentType);
                                      const checked = Boolean(
                                        editingItem.styleApplicability?.garmentTypes?.includes(
                                          garmentType,
                                        ),
                                      );
                                      return (
                                        <label
                                          key={`adaptable-${garmentType}`}
                                          className="flex cursor-pointer items-center gap-2 rounded border border-gray-150 bg-heritage-cream/10 px-3 py-1.5 text-xs"
                                        >
                                          <input
                                            type="checkbox"
                                            aria-label={`Adaptable garment ${garmentLabel}`}
                                            checked={checked}
                                            onChange={(event) => {
                                              const current: CanonicalPhysicalGarmentType[] =
                                                Array.isArray(
                                                  editingItem.styleApplicability
                                                    ?.garmentTypes,
                                                )
                                                  ? editingItem.styleApplicability
                                                      .garmentTypes
                                                  : [];
                                              const garmentTypes = event.target
                                                .checked
                                                ? [
                                                    ...new Set([
                                                      ...current,
                                                      garmentType,
                                                    ]),
                                                  ]
                                                : current.filter(
                                                    (item) => item !== garmentType,
                                                  );
                                              const existingDemographics: Array<
                                                "male" | "female"
                                              > = Array.isArray(
                                                editingItem.styleApplicability
                                                  ?.demographics,
                                              )
                                                ? editingItem.styleApplicability.demographics.filter(
                                                    (
                                                      d: unknown,
                                                    ): d is "male" | "female" =>
                                                      d === "male" || d === "female",
                                                  )
                                                : [];
                                              setEditingItem({
                                                ...editingItem,
                                                styleApplicability: {
                                                  mode: "adaptable",
                                                  garmentTypes,
                                                  ...(existingDemographics.length > 0
                                                    ? {
                                                        demographics:
                                                          existingDemographics,
                                                      }
                                                    : {}),
                                                },
                                              });
                                            }}
                                            className="h-4 w-4 rounded text-heritage-green"
                                          />
                                          <span>{garmentLabel}</span>
                                        </label>
                                      );
                                    },
                                  )}
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                <label className="font-bold text-heritage-green block text-xs">
                                  Optional Adaptable Audiences
                                </label>
                                <p className="text-[10px] text-heritage-ink/60">
                                  Leave unchecked to use the style&apos;s Design audience. Check audiences only to allow adapting this design across additional audiences.
                                </p>
                                <div className="flex gap-4">
                                  {(["male", "female"] as const).map((g) => (
                                    <label
                                      key={`adaptable-audience-${g}`}
                                      className="flex cursor-pointer items-center gap-2 text-xs"
                                    >
                                      <input
                                        type="checkbox"
                                        aria-label={`Adaptable audience ${g}`}
                                        checked={Boolean(
                                          editingItem.styleApplicability?.demographics?.includes(
                                            g,
                                          ),
                                        )}
                                        onChange={(event) => {
                                          const currentGarments: CanonicalPhysicalGarmentType[] =
                                            Array.isArray(
                                              editingItem.styleApplicability
                                                ?.garmentTypes,
                                            )
                                              ? editingItem.styleApplicability
                                                  .garmentTypes
                                              : [];
                                          const currentDemographics: Array<
                                            "male" | "female"
                                          > = Array.isArray(
                                            editingItem.styleApplicability
                                              ?.demographics,
                                          )
                                            ? editingItem.styleApplicability.demographics.filter(
                                                (
                                                  d: unknown,
                                                ): d is "male" | "female" =>
                                                  d === "male" || d === "female",
                                              )
                                            : [];
                                          const demographics = event.target.checked
                                            ? [...new Set([...currentDemographics, g])]
                                            : currentDemographics.filter(
                                                (d) => d !== g,
                                              );
                                          setEditingItem({
                                            ...editingItem,
                                            styleApplicability: {
                                              mode: "adaptable",
                                              garmentTypes: currentGarments,
                                              ...(demographics.length > 0
                                                ? { demographics }
                                                : {}),
                                            },
                                          });
                                        }}
                                        className="h-4 w-4 rounded text-heritage-green"
                                      />
                                      <span className="capitalize">{g}</span>
                                    </label>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="space-y-2 col-span-1 sm:col-span-2">
                          <label className="font-bold text-heritage-green block">Supported Garment Groups</label>
                          <p className="text-[10px] text-heritage-ink/60">
                            Used by the downstream Custom Details configuration;
                            it does not filter the Step 3 catalogue.
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {['shirt', 'dress', 'neck', 'standard_shorts', 'bum_shorts', 'trousers', 'skirt', 'suit_jacket', 'waistcoat', 'crop_blazer'].map(g => (
                              <label key={g} className="flex items-center gap-2 cursor-pointer bg-white px-3 py-1.5 rounded border border-gray-150 text-xs">
                                <input
                                  type="checkbox"
                                  checked={editingItem.customDetailConfig?.supportedGarmentGroups?.includes(g) || false}
                                  onChange={(e) => {
                                    const conf = editingItem.customDetailConfig || { representedGenders: [], featuresMaleAndFemale: deriveFeaturesMaleAndFemale([]), supportedGarmentGroups: [], requiredSelectionGroups: [], enabled: true };
                                    const list = conf.supportedGarmentGroups || [];
                                    const supportedGarmentGroups = e.target.checked
                                      ? [...list, g]
                                      : list.filter((i: string) => i !== g);
                                    const validSelectionGroups = new Set(
                                      customDetailCatalog
                                        .filter((option) =>
                                          supportedGarmentGroups.includes(option.garmentGroup),
                                        )
                                        .map((option) => option.selectionGroup),
                                    );
                                    setEditingItem({
                                      ...editingItem,
                                      customDetailConfig: {
                                        ...conf,
                                        supportedGarmentGroups,
                                        requiredSelectionGroups:
                                          conf.requiredSelectionGroups.filter(
                                            (group: string) =>
                                              validSelectionGroups.has(group as any),
                                          ),
                                      }
                                    });
                                  }}
                                  className="h-4 w-4 text-heritage-green rounded"
                                />
                                <span className="capitalize">{g.replace(/_/g, ' ')}</span>
                              </label>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-2 col-span-1 sm:col-span-2">
                          <label className="font-bold text-heritage-green block">
                            Required Selection Groups
                          </label>
                          <p className="text-[10px] text-heritage-ink/60">
                            Used downstream to determine the Custom Details
                            groups that must be completed. Only supported groups
                            are available.
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {CUSTOM_DETAIL_SELECTION_GROUPS.filter((group) =>
                              customDetailCatalog.some(
                                (option) =>
                                  option.selectionGroup === group &&
                                  editingItem.customDetailConfig?.supportedGarmentGroups?.includes(
                                    option.garmentGroup,
                                  ),
                              ),
                            ).map((group) => (
                              <label
                                key={group}
                                className="flex items-center gap-2 cursor-pointer bg-white px-3 py-1.5 rounded border border-gray-150 text-xs"
                              >
                                <input
                                  type="checkbox"
                                  checked={
                                    editingItem.customDetailConfig?.requiredSelectionGroups?.includes(
                                      group,
                                    ) || false
                                  }
                                  onChange={(e) => {
                                    const conf = editingItem.customDetailConfig || {
                                      representedGenders: [],
                                      featuresMaleAndFemale: deriveFeaturesMaleAndFemale([]),
                                      supportedGarmentGroups: [],
                                      requiredSelectionGroups: [],
                                      enabled: true,
                                    };
                                    const required = conf.requiredSelectionGroups || [];
                                    setEditingItem({
                                      ...editingItem,
                                      customDetailConfig: {
                                        ...conf,
                                        requiredSelectionGroups: e.target.checked
                                          ? [...required, group]
                                          : required.filter(
                                              (item: string) => item !== group,
                                            ),
                                      },
                                    });
                                  }}
                                  className="h-4 w-4 text-heritage-green rounded"
                                />
                                <span className="capitalize">
                                  {group.replace(/_/g, " ")}
                                </span>
                              </label>
                            ))}
                          </div>
                        </div>
                      </div>
                        </details>
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label className="font-bold text-heritage-green">
                        Description
                      </label>
                      <input
                        type="text"
                        value={editingItem.description}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            description: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                        placeholder="Short summary of fit guidelines..."
                      />
                    </div>
                    <DesignStyleDecorativePriceOverrides
                      constructionDetails={editingItem.constructionDetails || []}
                      onChange={(constructionDetails) =>
                        setEditingItem({ ...editingItem, constructionDetails })
                      }
                    />
                    <div className="sm:col-span-2 pt-4 flex gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => setEditingType(null)}
                        disabled={isSavingStyle}
                        className="px-4 py-2 bg-gray-100 rounded-lg font-bold disabled:opacity-60"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        data-testid="admin-style-publish-bottom"
                        disabled={isSavingStyle}
                        aria-busy={isSavingStyle}
                        className="px-4 py-2 bg-heritage-green text-heritage-gold font-bold rounded-lg border border-heritage-gold/20 disabled:opacity-60"
                      >
                        {styleSaveButtonLabel}
                      </button>
                    </div>
                    </div>
                    <aside
                      data-testid="admin-style-floating-photo"
                      className="order-first lg:order-last lg:sticky lg:top-24 lg:self-start rounded-2xl border border-heritage-gold/25 bg-white p-4 shadow-md space-y-3"
                    >
                      <div
                        data-testid="admin-style-floating-actions"
                        className="flex items-center justify-end gap-2 border-b border-heritage-gold/15 pb-3 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-40 max-lg:border-b-0 max-lg:border-t max-lg:bg-white/95 max-lg:px-4 max-lg:pt-3 max-lg:pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] max-lg:shadow-[0_-6px_20px_rgba(0,0,0,0.12)] max-lg:backdrop-blur"
                      >
                        <button
                          type="button"
                          onClick={() => setEditingType(null)}
                          disabled={isSavingStyle}
                          className="px-3 py-1.5 bg-gray-100 rounded-lg font-bold disabled:opacity-60"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          data-testid="admin-style-publish-floating"
                          disabled={isSavingStyle}
                          aria-busy={isSavingStyle}
                          className="px-4 py-1.5 bg-heritage-green text-heritage-gold font-bold rounded-lg border border-heritage-gold/20 disabled:opacity-60"
                        >
                          {styleSaveButtonLabel}
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2 border-b border-heritage-gold/15 pb-2">
                        <span className="font-bold text-heritage-green">
                          Design Style Image
                        </span>
                        <span className="text-[10px] text-heritage-ink/55">
                          URL or drop file
                        </span>
                      </div>

                      <div
                        className={`relative w-full aspect-[3/4] max-h-[380px] border-2 border-dashed rounded-xl overflow-hidden transition-colors mx-auto ${
                          isDragging
                            ? "border-heritage-gold bg-heritage-gold/5"
                            : "border-gray-300 hover:border-heritage-gold/50 bg-gray-50"
                        }`}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                      >
                        <input
                          type="file"
                          id="style-file-input"
                          accept="image/*"
                          className="hidden"
                          onChange={handleFileChange}
                        />
                        {editingItem.image ? (
                          <div className="absolute inset-0 flex items-center justify-center bg-heritage-cream/40 border border-heritage-gold/10 shadow-sm group">
                            <img
                              loading="lazy"
                              src={editingItem.image}
                              alt="Style Preview"
                              className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                              referrerPolicy="no-referrer"
                            />
                            <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2 text-white text-[10px]">
                              <label
                                htmlFor="style-file-input"
                                className="flex flex-col items-center cursor-pointer bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded font-semibold"
                              >
                                <Upload size={15} className="mb-1" />
                                <span>Replace Image</span>
                              </label>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingItem({ ...editingItem, image: "" });
                                }}
                                className="bg-red-600 hover:bg-red-700 px-3 py-1 rounded text-[10px] font-bold cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ) : (
                          <label
                            htmlFor="style-file-input"
                            className="absolute inset-0 flex flex-col items-center justify-center text-heritage-ink/50 cursor-pointer hover:text-heritage-gold transition-colors p-3 text-center"
                          >
                            <Image size={24} className="mb-1.5 opacity-50" />
                            <p className="text-[11px] font-semibold">
                              Upload or Drop Style Photo
                            </p>
                          </label>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5 text-[10px]">
                        <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-semibold capitalize">
                          {editingStyleAuthority?.lifecycle || "draft"}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-heritage-green/10 text-heritage-green font-semibold capitalize">
                          {editingItem.gender || "male"}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-heritage-gold/15 text-heritage-ink font-semibold">
                          {customerCatalogueLabel(
                            editingItem.outfitType ||
                              DEFAULT_ADMIN_STYLE_OUTFIT_TYPE,
                          )}
                        </span>
                        {editingItem.sleeveOption && (
                          <span className="px-2 py-0.5 rounded bg-heritage-forest/10 text-heritage-green font-semibold capitalize">
                            {getDesignStyleSleeveOptionLabel(editingItem.sleeveOption)}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded bg-heritage-green text-heritage-gold font-semibold">
                          {editingItem.showsWearer === true
                            ? "Shows Wearer"
                            : "Garment / Unconsented"}
                        </span>
                      </div>

                      {(editingItem.detectedColors?.main ||
                        editingItem.detectedColors?.secondary) && (
                        <div className="flex items-center gap-2 text-[10px] text-heritage-ink/70">
                          <span className="font-semibold">Colors:</span>
                          {editingItem.detectedColors?.main && (
                            <span className="inline-flex items-center gap-1">
                              <span
                                className="inline-block h-3 w-3 rounded-full border border-gray-300"
                                style={{
                                  backgroundColor:
                                    editingItem.detectedColors.main,
                                }}
                              />
                              <span className="font-mono">
                                {editingItem.detectedColors.main}
                              </span>
                            </span>
                          )}
                          {editingItem.detectedColors?.secondary && (
                            <span className="inline-flex items-center gap-1">
                              <span
                                className="inline-block h-3 w-3 rounded-full border border-gray-300"
                                style={{
                                  backgroundColor:
                                    editingItem.detectedColors.secondary,
                                }}
                              />
                              <span className="font-mono">
                                {editingItem.detectedColors.secondary}
                              </span>
                            </span>
                          )}
                        </div>
                      )}

                      <div className="space-y-1">
                        <label className="font-bold text-heritage-green text-[11px] block">
                          Image URL
                        </label>
                        <input
                          type="text"
                          placeholder="https://images.unsplash.com..."
                          value={editingItem.image || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              image: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg font-mono text-[10px]"
                        />
                      </div>
                    </aside>
                    </div>
                  </form>
                )}

                {editingType === "fabric" && (
                  <form
                    onSubmit={handleSaveFabric}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs font-sans"
                  >
                    {/* Left Column: Details */}
                    <div className="space-y-4">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="fabric-catalogue-code-input"
                          className="font-bold text-heritage-green"
                        >
                          Fabric Catalogue Code
                        </label>
                        <input
                          id="fabric-catalogue-code-input"
                          type="text"
                          value={editingItem.code || ""}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            setEditingItem({
                              ...editingItem,
                              code: nextVal,
                            });
                            const check = validateFabricCode(nextVal, fabrics, {
                              excludeDocId: isNewRecord
                                ? null
                                : editingFabricOriginalId ||
                                  editingItem.id ||
                                  editingItem.code,
                            });
                            setFabricCodeError(check.valid ? null : check.error);
                          }}
                          onBlur={(e) => {
                            const normalized = normalizeFabricCode(e.target.value);
                            if (normalized !== e.target.value) {
                              setEditingItem((prev: any) => ({
                                ...prev,
                                code: normalized,
                              }));
                            }
                          }}
                          aria-invalid={!!fabricCodeError}
                          placeholder="e.g. ODG-004"
                          className={`w-full px-3 py-2 border bg-white rounded-lg font-mono text-xs uppercase ${
                            fabricCodeError
                              ? "border-red-400"
                              : "border-heritage-gold/20"
                          }`}
                        />
                        {fabricCodeError && (
                          <p
                            role="alert"
                            className="text-[11px] font-semibold text-red-600"
                          >
                            {fabricCodeError}
                          </p>
                        )}
                        {(fabricCodeSuggestions.missingGapCodes.length > 0 ||
                          isNewRecord) && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {fabricCodeSuggestions.missingGapCodes.length > 0 && (
                              <span className="text-[10px] font-semibold text-heritage-ink/60">
                                Open gaps:
                              </span>
                            )}
                            {fabricCodeSuggestions.missingGapCodes
                              .slice(0, 6)
                              .map((gapCode) => (
                                <button
                                  key={gapCode}
                                  type="button"
                                  onClick={() => {
                                    setEditingItem((prev: any) => ({
                                      ...prev,
                                      code: gapCode,
                                    }));
                                    setFabricCodeError(null);
                                  }}
                                  className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold transition cursor-pointer ${
                                    normalizeFabricCode(editingItem.code || "") ===
                                    gapCode
                                      ? "bg-heritage-green text-heritage-gold border-heritage-green"
                                      : "bg-heritage-cream/60 hover:bg-heritage-forest/10 text-heritage-green border-heritage-gold/30"
                                  }`}
                                >
                                  {gapCode}
                                </button>
                              ))}
                            {fabricCodeSuggestions.missingGapCodes.length > 6 && (
                              <span className="text-[10px] text-heritage-ink/50">
                                +{fabricCodeSuggestions.missingGapCodes.length - 6} more
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingItem((prev: any) => ({
                                  ...prev,
                                  code: fabricCodeSuggestions.nextSequentialCode,
                                }));
                                setFabricCodeError(null);
                              }}
                              className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold transition cursor-pointer ${
                                normalizeFabricCode(editingItem.code || "") ===
                                fabricCodeSuggestions.nextSequentialCode
                                  ? "bg-heritage-green text-heritage-gold border-heritage-green"
                                  : "bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-200"
                              }`}
                            >
                              Next: {fabricCodeSuggestions.nextSequentialCode}
                            </button>
                          </div>
                        )}
                        {!isNewRecord &&
                          editingFabricOriginalId &&
                          normalizeFabricCode(editingItem.code || "") !==
                            editingFabricOriginalId.toUpperCase() && (
                            <p className="text-[10px] leading-snug text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-1">
                              Renaming this code from{" "}
                              <span className="font-mono font-bold">
                                {editingFabricOriginalId}
                              </span>{" "}
                              to{" "}
                              <span className="font-mono font-bold">
                                {normalizeFabricCode(editingItem.code || "") || "..."}
                              </span>{" "}
                              moves this fabric to the new key. Active unsubmitted
                              customer drafts referencing the old code will need to
                              re-select it.
                            </p>
                          )}
                      </div>
                      <div className="space-y-1">
                        <label className="font-bold text-heritage-green">
                          Fabric Name
                        </label>
                        <input
                          type="text"
                          value={editingItem.name}
                          onChange={(e) => {
                            setEditingItem({
                              ...editingItem,
                              name: e.target.value,
                            });
                            if (
                              e.target.value.trim() &&
                              (isNewRecord || editingItem.code?.trim())
                            )
                              setFabricFormError(null);
                          }}
                          aria-invalid={!!fabricFormError}
                          className={`w-full px-3 py-2 border bg-white rounded-lg ${
                            fabricFormError ? "border-red-400" : "border-heritage-gold/20"
                          }`}
                          placeholder="e.g. Royal Emerald Ankara"
                        />
                        {fabricFormError && (
                          <p role="alert" className="text-[11px] font-semibold text-red-600">
                            {fabricFormError}
                          </p>
                        )}
                        {(() => {
                          const typedName = (editingItem.name || "").trim().toLowerCase();
                          if (!typedName) return null;
                          const excludeId = isNewRecord
                            ? null
                            : (editingFabricOriginalId || editingItem.id || editingItem.code || "")
                                .trim()
                                .toUpperCase();
                          const duplicateNameFabric = fabrics.find((f) => {
                            const docId = (f.id || f.code || "").trim().toUpperCase();
                            if (excludeId && docId === excludeId) return false;
                            return (f.name || "").trim().toLowerCase() === typedName;
                          });
                          if (!duplicateNameFabric) return null;
                          return (
                            <p className="text-[10px] font-medium text-amber-700">
                              Note: {duplicateNameFabric.code} already uses this fabric name.
                            </p>
                          );
                        })()}
                      </div>
                      <div className="space-y-1">
                        <label className="font-bold text-heritage-green">
                          Fabric Category Class
                        </label>
                        <select
                          value={editingItem.category || "HiTarget Ankara"}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              category: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                        >
                          <option value="" disabled>Select fabric category</option>
                          {fabricCategoryOptions.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="font-bold text-heritage-green">
                            Color
                          </label>
                          <input
                            type="text"
                            value={editingItem.color || ""}
                            onChange={(e) =>
                              setEditingItem({
                                ...editingItem,
                                color: e.target.value,
                              })
                            }
                            className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                            placeholder="e.g. Emerald Green"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="font-bold text-heritage-green">
                            HEX Hue Code
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="color"
                              value={editingItem.colorHex || "#1e3a1e"}
                              onChange={(e) =>
                                setEditingItem({
                                  ...editingItem,
                                  colorHex: e.target.value,
                                  color: getClosestColorName(e.target.value),
                                })
                              }
                              className="h-8 w-10 border border-heritage-gold/20 rounded-lg p-0.5 cursor-pointer"
                            />
                            <input
                              type="text"
                              value={editingItem.colorHex || "#1e3a1e"}
                              onChange={(e) =>
                                setEditingItem({
                                  ...editingItem,
                                  colorHex: e.target.value,
                                })
                              }
                              className="w-full px-2 py-1.5 border border-heritage-gold/20 bg-white rounded-lg font-mono text-center text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Right Column: Swatches and Stock controls */}
                    <div className="space-y-4">
                      <div className="space-y-1">
                        <label className="font-bold text-heritage-green">
                          Stock Inventory &amp; Status
                        </label>
                        <div className="flex gap-4 items-center">
                          <div className="w-1/2 space-y-1">
                            <span className="text-[10px] text-gray-500 font-medium">
                              Linear Yards
                            </span>
                            <input
                              type="number"
                              min="0"
                              value={editingItem.stock ?? 30}
                              onChange={(e) => {
                                const stock = parseInt(e.target.value) || 0;
                                setEditingItem({
                                  ...editingItem,
                                  stock,
                                  stockStatus:
                                    stock <= 0
                                      ? "OUT_OF_STOCK"
                                      : stock <= 5
                                        ? "LOW_STOCK"
                                        : "IN_STOCK",
                                });
                              }}
                              className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg font-mono"
                            />
                          </div>
                          <div className="w-1/2 self-end">
                            <button
                              type="button"
                              onClick={() => {
                                const currentStock = editingItem.stock ?? 30;
                                const newStock = currentStock <= 0 ? 25 : 0;
                                setEditingItem({
                                  ...editingItem,
                                  stock: newStock,
                                  stockStatus:
                                    newStock <= 0 ? "OUT_OF_STOCK" : "IN_STOCK",
                                });
                              }}
                              className={`w-full py-2 px-3 border rounded-lg font-bold text-center transition cursor-pointer select-none text-[10px] ${
                                (editingItem.stock ?? 30) <= 0
                                  ? "bg-green-50 border-green-200 text-green-700 hover:bg-green-100"
                                  : "bg-red-50 border-red-200 text-red-700 hover:bg-red-100"
                              }`}
                            >
                              {(editingItem.stock ?? 30) <= 0
                                ? "Mark as In Stock (25 Yds)"
                                : "Mark Out of Stock (0 Yds)"}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* High-res Image / Swatch URL with Upload Simulation */}
                      <div className="space-y-2">
                        <label className="font-bold text-heritage-green flex justify-between items-center">
                          <span>Fabric Swatch Texture Image URL</span>
                          <span className="text-gray-400 font-normal">
                            Enter URL or drag file
                          </span>
                        </label>
                        <input
                          type="text"
                          placeholder="https://images.unsplash.com..."
                          value={editingItem.image || ""}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              image: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg font-mono text-[10px]"
                        />

                        {/* Drag and Drop Swatch Area */}
                        <div
                          onDragOver={handleDragOver}
                          onDragLeave={handleDragLeave}
                          onDrop={handleDrop}
                          onClick={() =>
                            document
                              .getElementById("swatch-file-input")
                              ?.click()
                          }
                          className={`relative h-24 border-2 border-dashed rounded-xl flex flex-col items-center justify-center p-4 transition-all cursor-pointer overflow-hidden ${
                            isDragging
                              ? "border-heritage-gold bg-heritage-gold/10"
                              : "border-heritage-gold/30 hover:border-heritage-gold hover:bg-heritage-forest/5"
                          }`}
                        >
                          <input
                            type="file"
                            id="swatch-file-input"
                            accept="image/*"
                            className="hidden"
                            onChange={handleFileChange}
                          />
                          {editingItem.image ? (
                            <div className="absolute inset-0 flex items-center justify-center bg-black/30 group">
                              <img
                                loading="lazy"
                                src={editingItem.image}
                                alt="Swatch Preview"
                                className="h-full w-full object-cover"
                                referrerPolicy="no-referrer"
                              />
                              <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-[9px]">
                                <Upload size={14} className="mb-1" />
                                <span>Replace Swatch File</span>
                              </div>
                            </div>
                          ) : (
                            <div className="text-center space-y-1 text-heritage-ink/70">
                              <Upload
                                size={16}
                                className="mx-auto text-heritage-gold"
                              />
                              <p className="text-[10px] font-semibold">
                                Drag &amp; drop swatch image, or click to browse
                              </p>
                              <p className="text-[9px] text-gray-400">
                                Supports PNG, JPG, WebP (Converts to high-res
                                data URL)
                              </p>
                            </div>
                          )}
                        </div>

                        {/* Quick Fabric Name Suggestions (available for both Add and Modify) */}
                        <div className="space-y-2 pt-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[9px] text-gray-500 uppercase font-bold tracking-wider">
                              Quick Fabric Name Suggestions
                            </span>
                            {fabricSecondaryColor && (
                              <span className="text-[9px] font-semibold text-heritage-ink/60">
                                Palette: {editingItem.color || "Primary"} + {fabricSecondaryColor}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-col gap-2">
                            {isGeneratingSuggestions ? (
                              <div className="text-[10px] text-heritage-forest animate-pulse">
                                Analyzing swatch colors and crafting unique names...
                              </div>
                            ) : fabricNameSuggestions.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {fabricNameSuggestions.map((item) => {
                                  const isSelected =
                                    (editingItem.name || "").trim().toLowerCase() ===
                                    item.name.toLowerCase();
                                  return (
                                    <button
                                      key={item.name}
                                      type="button"
                                      title={`${item.style} suggestion`}
                                      onClick={() => {
                                        setEditingItem((prev: any) => ({
                                          ...prev,
                                          name: item.name,
                                        }));
                                        setFabricFormError(null);
                                        triggerStatus(`Applied suggested name: ${item.name}`);
                                      }}
                                      className={`px-2.5 py-1 text-[10px] font-bold rounded-lg border transition cursor-pointer ${
                                        isSelected
                                          ? "bg-heritage-green text-heritage-gold border-heritage-green shadow-sm"
                                          : "bg-heritage-forest/10 hover:bg-heritage-forest/20 text-heritage-green border-heritage-gold/20"
                                      }`}
                                    >
                                      {item.name}
                                    </button>
                                  );
                                })}
                              </div>
                            ) : null}
                            {!isGeneratingSuggestions && (
                              <div className="flex flex-wrap items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    refreshFabricNameSuggestionsFromForm({
                                      resetHistory: false,
                                    })
                                  }
                                  className="self-start text-[10px] text-heritage-gold font-bold hover:underline cursor-pointer"
                                >
                                  {fabricNameSuggestions.length > 0
                                    ? "Generate New Suggestions"
                                    : "Suggest Names for Color & Category"}
                                </button>
                                {fabricNameSuggestions.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      refreshFabricNameSuggestionsFromForm({
                                        resetHistory: true,
                                      })
                                    }
                                    className="self-start text-[10px] text-heritage-ink/60 font-semibold hover:text-heritage-green hover:underline cursor-pointer"
                                  >
                                    Match current color &amp; category
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Footer buttons */}
                    <div className="sm:col-span-2 border-t border-heritage-gold/10 pt-4 flex gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => setEditingType(null)}
                        className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-bold transition cursor-pointer select-none"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSavingFabric}
                        className="px-4 py-2 bg-heritage-green hover:bg-heritage-forest text-heritage-gold font-bold rounded-lg border border-heritage-gold/20 transition cursor-pointer select-none disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isSavingFabric ? "Saving..." : "Save Fabric Settings"}
                      </button>
                    </div>
                  </form>
                )}

                {editingType === "batch" && (
                  <form
                    onSubmit={handleSaveBatch}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-sans"
                  >
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Batch ID (Primary Key)
                      </label>
                      <input
                        type="text"
                        required
                        disabled={!isNewRecord}
                        value={editingItem.id}
                        onChange={(e) =>
                          setEditingItem({ ...editingItem, id: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg disabled:opacity-50"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Batch Name
                      </label>
                      <input
                        type="text"
                        required
                        value={editingItem.name}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            name: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Duration (Timeline String)
                      </label>
                      <input
                        type="text"
                        required
                        value={editingItem.duration}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            duration: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                        placeholder="e.g. Mar 10 - Apr 25, 2025"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Estimated Delivery
                      </label>
                      <input
                        type="text"
                        required
                        value={editingItem.estimatedDelivery || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            estimatedDelivery: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Target Garments
                      </label>
                      <input
                        type="number"
                        required
                        value={editingItem.targetGarments}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            targetGarments: parseInt(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Current Garments
                      </label>
                      <input
                        type="number"
                        required
                        value={editingItem.currentGarments}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            currentGarments: parseInt(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Pickup Coordinates
                      </label>
                      <input
                        type="text"
                        value={editingItem.pickupLocation || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            pickupLocation: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Pipeline Status
                      </label>
                      <select
                        value={editingItem.status}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            status: e.target.value as Batch["status"],
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      >
                        <option value="DRAFT">Draft</option>
                        <option value="YET_TO_START">Yet To Start</option>
                        <option value="OPEN">Open</option>
                        <option value="ALMOST_FULL">Almost Full</option>
                        <option value="FULL">Full</option>
                        <option value="CLOSED">Closed</option>
                        <option value="PRODUCTION_STARTED">In Progress</option>
                        <option value="LOCKED">Locked</option>
                        <option value="COMPLETED">Completed</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2 pt-4 flex gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => setEditingType(null)}
                        className="px-4 py-2 bg-gray-100 rounded-lg font-bold"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 bg-heritage-green text-heritage-gold font-bold rounded-lg border border-heritage-gold/20"
                      >
                        Save Batch Parameters
                      </button>
                    </div>
                  </form>
                )}

                {editingType === "v2-workshop" && (
                  <form
                    onSubmit={handleSaveV2Workshop}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-sans"
                  >
                    <div className="space-y-1 sm:col-span-2">
                      <label className="font-bold text-heritage-green">Order</label>
                      <p className="font-mono text-heritage-ink/70">{editingItem.orderId}</p>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Stitch tracking status (Shipment Stage 1 to 6)
                      </label>
                      <select
                        value={editingItem.currentStage || 1}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            currentStage: parseInt(e.target.value, 10),
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      >
                        <option value={1}>Stage 1: Deposit Verified & Sourced Fabric</option>
                        <option value={2}>Stage 2: Pattern Drafting & Marking</option>
                        <option value={3}>Stage 3: Cutting & Stitching on Atelier Floor</option>
                        <option value={4}>Stage 4: Sewing Completed & Cultural QA Checked</option>
                        <option value={5}>Stage 5: Schiphol Freight Transited</option>
                        <option value={6}>Stage 6: Arrived at Pickup Location!</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">Estimated delivery</label>
                      <input
                        type="date"
                        value={workshopDeliveryDateInputValue(editingItem.estimatedDeliveryDate)}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            estimatedDeliveryDate: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label className="font-bold text-heritage-green">Dispatch</label>
                      <select
                        value={
                          editingItem.dispatchStatus === "dispatched" || editingItem.dispatchStatus === "arrived"
                            ? editingItem.dispatchStatus
                            : "not_dispatched"
                        }
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            dispatchStatus: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      >
                        <option value="not_dispatched">Not dispatched</option>
                        <option value="dispatched">Dispatched</option>
                        <option value="arrived">Arrived for pickup</option>
                      </select>
                    </div>
                    {Number(editingItem.currentStage) === 6 && (
                      <div className="space-y-1 sm:col-span-2">
                        <label className="font-bold text-heritage-green">Pickup PIN</label>
                        <p className="font-mono text-heritage-ink/70">
                          {futureOrderV2WorkshopByOrderId.get(editingItem.orderId)?.currentStage === 6
                            && futureOrderV2WorkshopByOrderId.get(editingItem.orderId)?.pickupPin
                            ? futureOrderV2WorkshopByOrderId.get(editingItem.orderId)?.pickupPin
                            : "A pickup PIN is created when you save stage 6."}
                        </p>
                      </div>
                    )}
                    <div className="sm:col-span-2 pt-4 flex gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => setEditingType(null)}
                        className="px-4 py-2 bg-gray-100 rounded-lg font-bold"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 bg-heritage-green text-heritage-gold font-bold rounded-lg border border-heritage-gold/20"
                      >
                        Save progress
                      </button>
                    </div>
                  </form>
                )}

                {editingType === "v2-personalized-price" && (
                  <form
                    onSubmit={handleSaveV2PersonalizedPrice}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-sans"
                  >
                    <div className="space-y-1 sm:col-span-2">
                      <label className="font-bold text-heritage-green">Order</label>
                      <p className="font-mono text-heritage-ink/70">{editingItem.orderId}</p>
                    </div>
                    {Array.isArray(editingItem.seeds) && editingItem.seeds.length > 1 && (
                      <div className="space-y-1 sm:col-span-2">
                        <label className="font-bold text-heritage-green">Requirement</label>
                        <select
                          value={editingItem.occurrenceKey}
                          onChange={(e) => {
                            const seed = (editingItem.seeds as PersonalizedEvaluationSeed[]).find(
                              (item) => item.occurrenceKey === e.target.value,
                            );
                            setEditingItem({
                              ...editingItem,
                              occurrenceKey: e.target.value,
                              requirementText: seed?.requirementText ?? "",
                            });
                          }}
                          className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                        >
                          {(editingItem.seeds as PersonalizedEvaluationSeed[]).map((seed) => (
                            <option key={seed.occurrenceKey} value={seed.occurrenceKey}>
                              {seed.requirementText}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div className="space-y-1 sm:col-span-2">
                      <label className="font-bold text-heritage-green">What they asked for</label>
                      <p className="text-heritage-ink/80">{editingItem.requirementText}</p>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green" htmlFor="personalized-price-euros">
                        Evaluated price (EUR)
                      </label>
                      <input
                        id="personalized-price-euros"
                        type="text"
                        inputMode="decimal"
                        required
                        value={editingItem.amountEuros || ""}
                        onChange={(e) =>
                          setEditingItem({ ...editingItem, amountEuros: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                        placeholder="25.00"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green" htmlFor="personalized-price-note">
                        Tailor note
                      </label>
                      <input
                        id="personalized-price-note"
                        type="text"
                        value={editingItem.tailorNote || ""}
                        onChange={(e) =>
                          setEditingItem({ ...editingItem, tailorNote: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      />
                    </div>
                    <p className="sm:col-span-2 text-heritage-ink/70">
                      Saves the price and a contact script for staff to send by email or WhatsApp.
                      Nothing is sent automatically. If the customer does not reply, follow up once after a few days, then mark the addition declined so it is left off. Do not charge it.
                    </p>
                    {typeof editingItem.contactMessage === "string" && editingItem.contactMessage.trim() ? (
                      <div className="sm:col-span-2">
                        <PersonalizedAdditionContactScript
                          customerName={
                            typeof editingItem.customerName === "string" ? editingItem.customerName : ""
                          }
                          message={editingItem.contactMessage}
                          followUp={
                            typeof editingItem.contactFollowUp === "string" ? editingItem.contactFollowUp : ""
                          }
                        />
                      </div>
                    ) : null}
                    <div className="sm:col-span-2 pt-4 flex gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => setEditingType(null)}
                        className="px-4 py-2 bg-gray-100 rounded-lg font-bold"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 bg-heritage-green text-heritage-gold font-bold rounded-lg border border-heritage-gold/20"
                      >
                        Save price and contact script
                      </button>
                    </div>
                  </form>
                )}

                {editingType === "order" && (
                  <form
                    onSubmit={handleSaveOrder}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-sans"
                  >
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Tracking ID (Primary Key)
                      </label>
                      <input
                        type="text"
                        required
                        disabled={!isNewRecord}
                        value={editingItem.shipment?.trackingId || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            shipment: {
                              ...(editingItem.shipment || {}),
                              trackingId: e.target.value,
                            },
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg font-mono"
                        placeholder="e.g. ODG-TRK-3950"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Customer Link (User Email)
                      </label>
                      <select
                        value={editingItem.customer?.email || ""}
                        onChange={(e) => {
                          const matched = customers.find(
                            (c) => c.email === e.target.value,
                          );
                          if (matched) {
                            setEditingItem({
                              ...editingItem,
                              customer: {
                                name: matched.name,
                                email: matched.email,
                                phone: matched.phone,
                                location: matched.location,
                              },
                            });
                          }
                        }}
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      >
                        {filteredCustomers.map((c) => (
                          <option key={c.email} value={c.email}>
                            {c.name} ({c.email})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Stitch tracking status (Shipment Stage 1 to 6)
                      </label>
                      <select
                        value={editingItem.shipment?.currentStage || 1}
                        onChange={(e) => {
                          const val = parseInt(e.target.value);
                          const statusTexts = [
                            "Deposit Verified. Securing Fabric Swatch...",
                            "Fabric Cut & Registered with Lagos Atelier floor",
                            "Pattern Drafting & Sewing on Lagos floor",
                            "Garment Sewing Completed. Passing QA & Fit Checks...",
                            "Consolidated & Dispatched via Lagos-Schiethol Air Freight Route",
                            `Arrived at ${businessSettings.productionSettings.defaultPickupLocation}. Ready for secure PIN pickup!`,
                          ];
                          setEditingItem({
                            ...editingItem,
                            shipment: {
                              ...(editingItem.shipment || {}),
                              currentStage: val,
                              status:
                                statusTexts[val - 1] ||
                                "In Production Pipeline",
                            },
                          });
                        }}
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      >
                        <option value={1}>
                          Stage 1: Deposit Verified & Sourced Fabric
                        </option>
                        <option value={2}>
                          Stage 2: Pattern Drafting & Marking
                        </option>
                        <option value={3}>
                          Stage 3: Cutting & Stitching on Atelier Floor
                        </option>
                        <option value={4}>
                          Stage 4: Sewing Completed & Cultural QA Checked
                        </option>
                        <option value={5}>
                          Stage 5: Schiphol Freight Transited
                        </option>
                        <option value={6}>
                          Stage 6: Arrived at Pickup Location!
                        </option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Estimated delivery
                      </label>
                      <input
                        type="date"
                        value={workshopDeliveryDateInputValue(
                          editingItem.shipment?.estimatedDeliveryDate,
                        )}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            shipment: {
                              ...(editingItem.shipment || {}),
                              estimatedDeliveryDate: e.target.value,
                            },
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      />
                      {editingItem.shipment?.estimatedDeliveryDate &&
                        !workshopDeliveryDateInputValue(
                          editingItem.shipment.estimatedDeliveryDate,
                        ) && (
                          <p className="text-[10px] text-heritage-ink/60">
                            Current note: {editingItem.shipment.estimatedDeliveryDate}
                          </p>
                        )}
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Sourced Fabric Swatch
                      </label>
                      <select
                        value={editingItem.fabric?.code || ""}
                        onChange={(e) => {
                          const f = fabrics.find(
                            (fb) => fb.code === e.target.value,
                          );
                          if (f) {
                            setEditingItem({
                              ...editingItem,
                              fabric: f,
                            });
                          }
                        }}
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      >
                        {fabrics.map((f) => (
                          <option key={f.code} value={f.code}>
                            {f.name} ({f.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Garment Style Base
                      </label>
                      <select
                        value={editingItem.style?.id || ""}
                        onChange={(e) => {
                          const s = styles.find(
                            (st) => st.id === e.target.value,
                          );
                          if (s) {
                            setEditingItem({
                              ...editingItem,
                              style: s,
                            });
                          }
                        }}
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      >
                        {styles.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Special Custom Instructions
                      </label>
                      <input
                        type="text"
                        value={editingItem.specialInstructions || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            specialInstructions: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label className="font-bold text-heritage-green">
                        Notes about Leftover Fabric Piece Management
                      </label>
                      <input
                        type="text"
                        value={editingItem.notesAboutLeftoverFabric || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            notesAboutLeftoverFabric: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                        placeholder="e.g. Please sew traditional custom matching cap or returning scraps."
                      />
                    </div>
                    {(() => {
                      // Label each garment by the order's garment type (follows a length switch).
                      const tailoringReadout = projectTailoringMeasurementReadout(
                        editingItem.measurements,
                        garmentTypeByKeyFromFabricAllocations(editingItem.fabricAllocations),
                        garmentDemographicByKeyFromGarments(editingItem.garments),
                      );
                      if (!tailoringReadout) return null;
                      return (
                        <div className="sm:col-span-2 space-y-3 rounded-xl border border-heritage-green/15 bg-heritage-cream/30 p-4">
                          <p className="font-bold text-heritage-green">
                            Tailoring measurements
                          </p>
                          {tailoringReadout.map((wearer) => (
                            <section key={wearer.wearerId} className="space-y-1">
                              <h4 className="font-bold uppercase tracking-wide text-heritage-green">
                                {wearer.displayName}
                              </h4>
                              <p>Method: {wearer.methodLabel}</p>
                              {wearer.methodNote && (
                                <p data-tailoring-method-note className="text-heritage-bronze">
                                  {wearer.methodNote}
                                </p>
                              )}
                              {/* Step 7 order: shared values (Total Height first), then each garment. */}
                              {wearer.shared.map((value) => (
                                <p key={value.measurementId}>
                                  Shared {value.label}: {value.display}
                                </p>
                              ))}
                              {wearer.garments.map((garment) => (
                                <div key={garment.garmentKey}>
                                  <p className="font-semibold">
                                    {garment.label}
                                    <span className="ml-2 font-mono text-[10px] text-heritage-ink/60">
                                      {garment.garmentKey}
                                    </span>
                                  </p>
                                  {garment.values.map((value) => (
                                    <p key={value.measurementId} className="pl-3">
                                      {value.label}: {value.display}
                                    </p>
                                  ))}
                                </div>
                              ))}
                            </section>
                          ))}
                          <details>
                            <summary className="cursor-pointer text-[10px] uppercase tracking-wider text-heritage-ink/50">
                              measurements JSON
                            </summary>
                            <pre className="mt-2 overflow-auto text-[10px]">
                              {JSON.stringify(editingItem.measurements, null, 2)}
                            </pre>
                          </details>
                        </div>
                      );
                    })()}
                    <div className="sm:col-span-2 pt-4 flex gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => setEditingType(null)}
                        className="px-4 py-2 bg-gray-100 rounded-lg font-bold"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 bg-heritage-green text-heritage-gold font-bold rounded-lg border border-heritage-gold/20"
                      >
                        Sync Master Order
                      </button>
                    </div>
                  </form>
                )}

                {editingType === "showpiece" && (
                  <form
                    onSubmit={handleSaveShowpiece}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-sans"
                  >
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Showpiece ID (Unique Key)
                      </label>
                      <input
                        type="text"
                        required
                        disabled={!isNewRecord}
                        value={editingItem.id}
                        onChange={(e) =>
                          setEditingItem({ ...editingItem, id: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg focus:ring-1 focus:ring-heritage-gold font-mono"
                        placeholder="e.g. item-6"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Showpiece Title
                      </label>
                      <input
                        type="text"
                        required
                        value={editingItem.title}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            title: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg focus:ring-1 focus:ring-heritage-gold"
                        placeholder="e.g. The Sovereign Crimson Senator"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Gender / Style Category
                      </label>
                      <select
                        value={editingItem.category}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            category: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      >
                        {batches.sort((a,b) => a.batchNumber - b.batchNumber).map((b) => {
                          const catValue = (() => {
                            switch (b.batchNumber) {
                              case 1: return "male";
                              case 2: return "female";
                              case 3: return "fabric";
                              case 4: return "group4";
                              case 5: return "group5";
                              default: return `group${b.batchNumber}`;
                            }
                          })();
                          return (
                            <option key={catValue} value={catValue}>
                              Group {b.batchNumber} - {b.name}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Highlight Tag
                      </label>
                      <input
                        type="text"
                        value={editingItem.tag || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            tag: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                        placeholder="e.g. Bestseller, Trending, Exclusive"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Style Template (FK Link)
                      </label>
                      <select
                        value={editingItem.styleId}
                        onChange={(e) => {
                          const selectedStyle = styles.find(
                            (s) => s.id === e.target.value,
                          );
                          setEditingItem({
                            ...editingItem,
                            styleId: e.target.value,
                            styleName: selectedStyle ? selectedStyle.name : "",
                          });
                        }}
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      >
                        {styles.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Fabric Sourcing (FK Link)
                      </label>
                      <select
                        value={editingItem.fabricCode}
                        onChange={(e) => {
                          const selectedFabric = fabrics.find(
                            (f) => f.code === e.target.value,
                          );
                          setEditingItem({
                            ...editingItem,
                            fabricCode: e.target.value,
                            fabricName: selectedFabric
                              ? selectedFabric.name
                              : "",
                            colorHex: selectedFabric
                              ? selectedFabric.colorHex
                              : "#000000",
                          });
                        }}
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      >
                        {fabrics.map((f) => (
                          <option key={f.code} value={f.code}>
                            {f.name} ({f.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label className="font-bold text-heritage-green">
                        Showpiece Description
                      </label>
                      <textarea
                        rows={2}
                        value={editingItem.description || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            description: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg font-sans text-xs"
                        placeholder="Describe the aesthetic flow, embroidery details, and mandarin collar options..."
                      />
                    </div>
                    <div className="sm:col-span-2 pt-4 flex gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => setEditingType(null)}
                        className="px-4 py-2 bg-gray-100 rounded-lg font-bold"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 bg-heritage-gold text-heritage-forest font-bold rounded-lg border border-heritage-gold/20"
                      >
                        Save Showpiece Combo
                      </button>
                    </div>
                  </form>
                )}

                {editingType === "photo" && (
                  <form
                    onSubmit={handleSavePhoto}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-sans"
                  >
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Photo ID (Unique Key)
                      </label>
                      <input
                        type="text"
                        required
                        disabled={!isNewRecord}
                        value={editingItem.id}
                        onChange={(e) =>
                          setEditingItem({ ...editingItem, id: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg focus:ring-1 focus:ring-heritage-gold font-mono"
                        placeholder="e.g. photo-6"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Delivery Year
                      </label>
                      <input
                        type="number"
                        required
                        value={editingItem.deliveryYear || 2026}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            deliveryYear: parseInt(e.target.value) || 2026,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg focus:ring-1 focus:ring-heritage-gold"
                        placeholder="e.g. 2026"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Cohort Name
                      </label>
                      <select
                        required
                        value={editingItem.cohortName || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            cohortName: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg focus:ring-1 focus:ring-heritage-gold"
                      >
                        <option value="">Select Cohort</option>
                        {batches.sort((a,b) => a.batchNumber - b.batchNumber).map((b) => {
                          const cohortName = `Group ${b.batchNumber} - ${b.name}`;
                          return (
                            <option key={b.batchNumber} value={cohortName}>
                              {cohortName}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Display Order
                      </label>
                      <input
                        type="number"
                        required
                        value={editingItem.displayOrder || 1}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            displayOrder: parseInt(e.target.value) || 1,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg focus:ring-1 focus:ring-heritage-gold"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Gallery Status
                      </label>
                      <select
                        value={editingItem.status || "active"}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            status: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      >
                        <option value="active">
                          Active (Visible in Gallery Slider)
                        </option>
                        <option value="inactive">
                          Inactive (Hidden from Client View)
                        </option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-heritage-green">
                        Featured Status
                      </label>
                      <select
                        value={editingItem.featured ? "yes" : "no"}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            featured: e.target.value === "yes",
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg"
                      >
                        <option value="yes">Yes (Featured Showcase)</option>
                        <option value="no">No (Standard Showcase)</option>
                      </select>
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label className="font-bold text-heritage-green">
                        Community Caption
                      </label>
                      <textarea
                        rows={2}
                        required
                        value={editingItem.caption || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            caption: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg font-sans text-xs"
                        placeholder="Describe who is wearing what traditional attire in this shot..."
                      />
                    </div>

                    <div className="sm:col-span-2 space-y-2">
                      <label className="font-bold text-heritage-green block">
                        Client Attire Photo Image
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Enter absolute Unsplash URL or drag/drop file below"
                        value={editingItem.url || ""}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            url: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 border border-heritage-gold/20 bg-white rounded-lg font-mono text-[10px]"
                      />

                      {/* Drag and Drop Swatch Area for Photo */}
                      <div
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        onClick={() =>
                          document.getElementById("photo-file-input")?.click()
                        }
                        className={`relative h-28 border-2 border-dashed rounded-xl flex flex-col items-center justify-center p-4 transition-all cursor-pointer overflow-hidden ${
                          isDragging
                            ? "border-heritage-gold bg-heritage-gold/10"
                            : "border-heritage-gold/30 hover:border-heritage-gold hover:bg-heritage-forest/5"
                        }`}
                      >
                        <input
                          type="file"
                          id="photo-file-input"
                          accept="image/*"
                          className="hidden"
                          onChange={handleFileChange}
                        />
                        {editingItem.url ? (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/30 group">
                            <img
                              loading="lazy"
                              src={editingItem.url}
                              alt="Photo Preview"
                              className="h-full w-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                            <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-[9px]">
                              <Upload size={14} className="mb-1" />
                              <span>Replace Image File</span>
                            </div>
                          </div>
                        ) : (
                          <div className="text-center space-y-1 text-heritage-ink/70">
                            <Upload
                              size={16}
                              className="mx-auto text-heritage-gold"
                            />
                            <p className="text-[10px] font-semibold">
                              Drag &amp; drop attire image, or click to browse
                            </p>
                            <p className="text-[9px] text-gray-400">
                              Supports PNG, JPG, WebP (Converts to high-res data
                              URL)
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="sm:col-span-2 pt-4 flex gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => setEditingType(null)}
                        className="px-4 py-2 bg-gray-100 rounded-lg font-bold"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 bg-heritage-green text-heritage-gold font-bold rounded-lg border border-heritage-gold/20"
                      >
                        Save Community Photo
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* ACTIVE TAB RENDER VIEWS */}

            {activeTab === "documentation" && (
              <div className="space-y-8 text-left">
                {/* DATABASE HEALTH */}
                <div className="bg-heritage-green text-heritage-gold rounded-3xl p-6 shadow-md border border-heritage-gold/20 flex flex-col md:flex-row justify-between items-center gap-4">
                  <div className="flex items-center gap-4">
                    <div className="h-12 w-12 bg-heritage-gold/20 rounded-full flex items-center justify-center animate-pulse">
                      <Database size={24} className="text-heritage-gold" />
                    </div>
                    <div>
                      <h2 className="text-lg font-serif font-bold tracking-wide">Live Database Status</h2>
                      <p className="text-xs text-heritage-beige/70">Connected to Google Cloud Firestore & Firebase Storage</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-2 text-xs font-mono">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-heritage-beige">Firestore</span>
                      <span className="text-green-400 font-bold">Connected</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-heritage-beige">Collection Count</span>
                      <span className="text-heritage-gold">{customers.length + fabrics.length + orders.length + communityPhotos.length + showpieces.length + batches.length} Docs</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-heritage-beige">Firebase Storage</span>
                      <span className="text-green-400 font-bold">Connected</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-heritage-beige">Images Stored</span>
                      <span className="text-heritage-gold">
                        {(() => {
                          let count = 0;
                          const checkUrl = (url) => { if (typeof url === 'string' && url.includes('firebasestorage')) count++; };
                          fabrics.forEach(f => checkUrl(f.image));
                          communityPhotos.forEach(p => checkUrl(p.url));
                          showpieces.forEach(s => checkUrl(s.image));
                          return count;
                        })()} Images
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-heritage-beige">Authentication</span>
                      <span className="text-green-400 font-bold">Online</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-heritage-beige">Realtime Listeners</span>
                      <span className="text-green-400 font-bold">Active</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-heritage-beige">Last Event</span>
                      <span className="text-heritage-gold">Just now</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-heritage-beige">System Status</span>
                      <span className="text-green-400 font-bold">Healthy</span>
                    </div>
                  </div>
                </div>

                {/* LIVE SUMMARY CARDS */}
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {/* Customers */}
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Total Customers</span>
                    <strong className="text-xl text-heritage-green font-mono">{customers.length}</strong>
                  </div>
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Active Customers</span>
                    <strong className="text-xl text-heritage-green font-mono">{customers.filter(c => orders.some(o => o.customer?.email === c.email)).length}</strong>
                  </div>
                  
                  {/* Fabrics */}
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Total Fabrics</span>
                    <strong className="text-xl text-heritage-green font-mono">{fabrics.length}</strong>
                  </div>
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Available Fabrics</span>
                    <strong className="text-xl text-heritage-green font-mono">{fabrics.filter(f => (f.stock || 0) > 0 && f.stockStatus !== 'OUT_OF_STOCK' && f.stockStatus !== 'HIDDEN').length}</strong>
                  </div>
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Out of Stock Fabrics</span>
                    <strong className="text-xl text-red-600 font-mono">{fabrics.filter(f => (f.stock || 0) <= 0 || f.stockStatus === 'OUT_OF_STOCK').length}</strong>
                  </div>
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Hidden Fabrics</span>
                    <strong className="text-xl text-gray-500 font-mono">{fabrics.filter(f => f.stockStatus === 'HIDDEN').length}</strong>
                  </div>

                  {/* Orders */}
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Total Orders</span>
                    <strong className="text-xl text-heritage-green font-mono">{orders.length}</strong>
                  </div>
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Pending Orders</span>
                    <strong className="text-xl text-amber-600 font-mono">{documentationOrderSummary.pending}</strong>
                  </div>
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Production Orders</span>
                    <strong className="text-xl text-heritage-gold font-mono">{documentationOrderSummary.production}</strong>
                  </div>
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Completed Orders</span>
                    <strong className="text-xl text-heritage-green font-mono">{documentationOrderSummary.completed}</strong>
                  </div>
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Cancelled Orders</span>
                    <strong className="text-xl text-gray-500 font-mono">{documentationOrderSummary.cancelled}</strong>
                  </div>

                  {/* Payments */}
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Pending Payments</span>
                    <strong className="text-xl text-amber-600 font-mono">€{documentationOrderSummary.pendingPayments.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</strong>
                  </div>
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Completed Payments</span>
                    <strong className="text-xl text-heritage-green font-mono">€{documentationOrderSummary.completedPayments.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</strong>
                  </div>
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Total Revenue</span>
                    <strong className="text-xl text-heritage-green font-mono">€{documentationOrderSummary.completedPayments.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</strong>
                  </div>
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Outstanding Balance</span>
                    <strong className="text-xl text-amber-600 font-mono">€{documentationOrderSummary.outstandingBalance.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</strong>
                  </div>

                  {/* Gallery */}
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Community Photos</span>
                    <strong className="text-xl text-heritage-green font-mono">{communityPhotos.length}</strong>
                  </div>
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Showpieces</span>
                    <strong className="text-xl text-heritage-green font-mono">{showpieces.length}</strong>
                  </div>
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Published Designs</span>
                    <strong className="text-xl text-heritage-green font-mono">{styles.length}</strong>
                  </div>

                  {/* Batch Production */}
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Active Batches</span>
                    <strong className="text-xl text-heritage-green font-mono">{batches.filter(b => ["OPEN", "RECRUITING", "ALMOST_FULL", "FULL", "PRODUCTION_READY", "PRODUCTION_STARTED"].includes(b.status)).length}</strong>
                  </div>
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Completed Batches</span>
                    <strong className="text-xl text-heritage-green font-mono">{batches.filter(b => b.status === "COMPLETED").length}</strong>
                  </div>
                  <div className="bg-white border border-heritage-gold/20 rounded-xl p-4 shadow-sm">
                    <span className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Upcoming Shipments</span>
                    <strong className="text-xl text-heritage-gold font-mono">{batches.filter(b => ["Quality Control", "Packed", "Shipped", "Arrived Netherlands"].includes(b.status)).length}</strong>
                  </div>
                </div>

                {/* Database Cards Overview HUD */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="bg-white border border-heritage-gold/15 rounded-2xl p-6 space-y-3 shadow-sm hover:border-heritage-gold/30 transition-all">
                    <div className="h-9 w-9 bg-heritage-gold/10 text-heritage-gold rounded-xl flex items-center justify-center border border-heritage-gold/15">
                      <Layers2 size={18} />
                    </div>
                    <h3 className="text-sm font-bold text-heritage-green tracking-tight">
                      Relational Integrity Mapping
                    </h3>
                    <p className="text-[11px] text-heritage-ink/75 leading-relaxed">
                      Strict foreign key definitions ensure order fabric codes
                      connect beautifully with live warehouse fabric quantities.
                    </p>
                    <div className="pt-2 text-[10px] text-heritage-gold font-bold uppercase tracking-wider flex items-center gap-1">
                      <span>5 Normalized Tables Live</span>
                      <ChevronRight size={10} />
                    </div>
                  </div>

                  <div className="bg-white border border-heritage-gold/15 rounded-2xl p-6 space-y-3 shadow-sm hover:border-heritage-gold/30 transition-all">
                    <div className="h-9 w-9 bg-heritage-green/10 text-heritage-green rounded-xl flex items-center justify-center border border-heritage-green/20">
                      <Database size={18} />
                    </div>
                    <h3 className="text-sm font-bold text-heritage-green tracking-tight">
                      Active State Syncing
                    </h3>
                    <p className="text-[11px] text-heritage-ink/75 leading-relaxed">
                      Direct React context linkage. Updating stock levels or
                      style prices here updates options inside Design Studio.
                    </p>
                    <div className="pt-2 text-[10px] text-heritage-green font-bold uppercase tracking-wider flex items-center gap-1">
                      <span>Zero Delay Propagated</span>
                      <ChevronRight size={10} />
                    </div>
                  </div>

                  <div className="bg-white border border-heritage-gold/15 rounded-2xl p-6 space-y-3 shadow-sm hover:border-heritage-gold/30 transition-all">
                    <div className="h-9 w-9 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center border border-blue-100">
                      <Sliders size={18} />
                    </div>
                    <h3 className="text-sm font-bold text-heritage-green tracking-tight">
                      Escrow Tracking Audit
                    </h3>
                    <p className="text-[11px] text-heritage-ink/75 leading-relaxed">
                      Track stages 1 to 6 to safely release 50% deposits from
                      Schiphol custom ports directly to Lagos weavers.
                    </p>
                    <div className="pt-2 text-[10px] text-blue-600 font-bold uppercase tracking-wider flex items-center gap-1">
                      <span>Stages 1 - 6 Audited</span>
                      <ChevronRight size={10} />
                    </div>
                  </div>
                </div>

                {/* Entity-Relationship ERD Diagram */}
                <div className="bg-heritage-forest/20 border border-heritage-gold/15 rounded-3xl p-6 sm:p-8 space-y-6 shadow-md">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-heritage-gold/10 pb-4">
                    <div>
                      <h3 className="text-base sm:text-lg font-serif font-semibold text-heritage-green">
                        Odogwu Heritage Database ER Architecture
                      </h3>
                      <p className="text-[11px] text-heritage-ink/70">
                        Visualizing table linkages, primary key constraints, and
                        normalized connections.
                      </p>
                    </div>
                    <span className="self-start sm:self-auto inline-flex items-center gap-1 px-2.5 py-0.5 bg-heritage-gold/15 text-heritage-gold border border-heritage-gold/20 rounded-md text-[9px] font-bold uppercase tracking-widest">
                      <ShieldCheck size={10} /> 3NF Normalized Schema
                    </span>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Table: Users */}
                    <div className="bg-white border border-heritage-gold/15 rounded-2xl shadow-sm overflow-hidden flex flex-col">
                      <div className="bg-heritage-green text-heritage-gold px-4 py-2 flex items-center justify-between border-b border-heritage-gold/15">
                        <span className="text-[11px] font-bold font-serif tracking-wider">
                          Users_Customers
                        </span>
                        <span className="text-[8px] font-mono bg-heritage-forest/40 px-1 py-0.5 rounded text-heritage-beige">
                          Accounts ({customers.length})
                        </span>
                      </div>
                      <div className="p-3.5 space-y-2 text-[10px] font-mono">
                        <div className="flex justify-between pb-1 border-b border-gray-100">
                          <span className="font-bold text-heritage-green">
                            email (PK)
                          </span>
                          <span className="text-gray-400">VARCHAR</span>
                        </div>
                        <div className="flex justify-between pb-1 border-b border-gray-100">
                          <span>name</span>
                          <span className="text-gray-400">VARCHAR</span>
                        </div>
                        <div className="flex justify-between pb-1 border-b border-gray-100">
                          <span>phone</span>
                          <span className="text-gray-400">VARCHAR</span>
                        </div>
                        <div className="flex justify-between pb-1 border-b border-gray-100">
                          <span>location</span>
                          <span className="text-gray-400">VARCHAR</span>
                        </div>
                        <div className="flex justify-between pb-1 border-b border-gray-100">
                          <span>role</span>
                          <span className="text-gray-400">VARCHAR</span>
                        </div>
                        <div className="flex justify-between pb-1 border-b border-gray-100">
                          <span className="text-heritage-gold">
                            measurements (JSON)
                          </span>
                          <span className="text-gray-400">JSONB</span>
                        </div>
                      </div>
                    </div>

                    {/* Table: Fabrics */}
                    <div className="bg-white border border-heritage-gold/15 rounded-2xl shadow-sm overflow-hidden flex flex-col">
                      <div className="bg-heritage-green text-heritage-gold px-4 py-2 flex items-center justify-between border-b border-heritage-gold/15">
                        <span className="text-[11px] font-bold font-serif tracking-wider">
                          Fabrics_Catalogue
                        </span>
                        <span className="text-[8px] font-mono bg-heritage-forest/40 px-1 py-0.5 rounded text-heritage-beige">
                          Inventory ({fabrics.length})
                        </span>
                      </div>
                      <div className="p-3.5 space-y-2 text-[10px] font-mono">
                        <div className="flex justify-between pb-1 border-b border-gray-100">
                          <span className="font-bold text-heritage-green">
                            fabric_code (PK)
                          </span>
                          <span className="text-gray-400">VARCHAR</span>
                        </div>
                        <div className="flex justify-between pb-1 border-b border-gray-100">
                          <span>name</span>
                          <span className="text-gray-400">VARCHAR</span>
                        </div>
                        <div className="flex justify-between pb-1 border-b border-gray-100">
                          <span>category</span>
                          <span className="text-gray-400">VARCHAR</span>
                        </div>
                        <div className="flex justify-between pb-1 border-b border-gray-100">
                          <span>multiplier</span>
                          <span className="text-gray-400">FLOAT</span>
                        </div>
                        <div className="flex justify-between pb-1 border-b border-gray-100">
                          <span>price</span>
                          <span className="text-gray-400">DECIMAL</span>
                        </div>
                        <div className="flex justify-between pb-1 border-b border-gray-100">
                          <span>stock_quantity</span>
                          <span className="text-gray-400">INTEGER</span>
                        </div>
                        <div className="flex justify-between pb-1 border-b border-gray-100">
                          <span>color_hex</span>
                          <span className="text-gray-400">VARCHAR</span>
                        </div>
                      </div>
                    </div>

                    {/* Table: Master Orders */}
                    <div className="bg-white border border-heritage-gold/15 rounded-2xl shadow-sm overflow-hidden flex flex-col">
                      <div className="bg-heritage-green text-heritage-gold px-4 py-2 flex items-center justify-between border-b border-heritage-gold/15">
                        <span className="text-[11px] font-bold font-serif tracking-wider">
                          Master_Orders
                        </span>
                        <span className="text-[8px] font-mono bg-heritage-forest/40 px-1 py-0.5 rounded text-heritage-beige">
                          Pipeline ({orders.length})
                        </span>
                      </div>
                      <div className="p-3.5 space-y-2 text-[10px] font-mono">
                        <div className="flex justify-between pb-1 border-b border-gray-100">
                          <span className="font-bold text-heritage-green">
                            tracking_id (PK)
                          </span>
                          <span className="text-gray-400">VARCHAR</span>
                        </div>
                        <div className="flex justify-between pb-1 border-b border-gray-100">
                          <span className="text-heritage-gold">
                            customer_email (FK)
                          </span>
                          <span className="text-gray-400">VARCHAR 🔗</span>
                        </div>
                        <div className="flex justify-between pb-1 border-b border-gray-100">
                          <span className="text-heritage-gold">
                            fabric_code (FK)
                          </span>
                          <span className="text-gray-400">VARCHAR 🔗</span>
                        </div>
                        <div className="flex justify-between pb-1 border-b border-gray-100">
                          <span>style_id</span>
                          <span className="text-gray-400">VARCHAR</span>
                        </div>
                        <div className="flex justify-between pb-1 border-b border-gray-100">
                          <span>payment_status</span>
                          <span className="text-gray-400">VARCHAR</span>
                        </div>
                        <div className="flex justify-between pb-1 border-b border-gray-100">
                          <span>tracking_stage</span>
                          <span className="text-gray-400">INTEGER</span>
                        </div>
                        <div className="flex justify-between pb-1 border-b border-gray-100">
                          <span>leftover_fabric_instructions</span>
                          <span className="text-gray-400">TEXT</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "users" && (
              <div className="space-y-6 text-left">
                <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
                  <div className="relative w-full sm:w-80">
                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-heritage-beige">
                      <Search size={14} />
                    </span>
                    <input
                      type="text"
                      placeholder="Search accounts by name or email..."
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 border border-heritage-gold/20 rounded-xl text-xs"
                    />
                  </div>
                  <button
                    onClick={() => {
                      setIsNewRecord(true);
                      setEditingItem({
                        name: "",
                        email: "",
                        phone: "",
                        location: businessSettings.productionSettings.defaultPickupLocation,
                        role: "Customer",
                        measurementProfile: {
                          height: 180,
                          weight: 78,
                          age: 32,
                          bodyBuild: "Average",
                          fitPreference: "Standard",
                          neck: 16,
                          shoulder: 18.5,
                          chest: 41.5,
                          waist: 36,
                          hip: 39,
                          sleeve: 24.5,
                          trouserLength: 40,
                          isAiEstimated: true,
                        },
                      });
                      setEditingType("user");
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 bg-heritage-green text-heritage-gold text-xs font-bold rounded-xl border border-heritage-gold/20 shadow-sm cursor-pointer select-none uppercase tracking-wider shrink-0"
                  >
                    <Plus size={13} /> Add New User
                  </button>
                </div>

                <div className="bg-white border border-heritage-gold/15 rounded-2xl overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs font-sans">
                      <thead>
                        <tr className="bg-heritage-forest/20 border-b border-heritage-gold/15 text-heritage-green font-serif font-bold text-[10px] tracking-wider uppercase">
                          <th className="px-4 py-3">Customer Email (Key)</th>
                          <th className="px-4 py-3">Full Name</th>
                          <th className="px-4 py-3">Phone</th>
                          <th className="px-4 py-3">Campus Location</th>
                          <th className="px-4 py-3">Role Class</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {filteredCustomers.length === 0 ? (
                          <tr>
                            <td
                              colSpan={7}
                              className="px-4 py-8 text-center text-gray-400"
                            >
                              No accounts registered in localStorage schema.
                            </td>
                          </tr>
                        ) : (
                          filteredCustomers.map((c) => (
                            <tr
                              key={c.email}
                              className="hover:bg-heritage-forest/5 transition"
                            >
                              <td className="px-4 py-3 font-mono font-bold text-heritage-green">
                                {c.email}
                              </td>
                              <td className="px-4 py-3 font-semibold text-heritage-ink">
                                {c.name}
                              </td>
                              <td className="px-4 py-3 text-gray-500">
                                {c.phone || "N/A"}
                              </td>
                              <td className="px-4 py-3 text-gray-600 truncate max-w-[150px]">
                                {c.location}
                              </td>
                              <td className="px-4 py-3">
                                <span className="px-2 py-0.5 text-[9px] font-bold rounded bg-heritage-gold/10 text-heritage-gold border border-heritage-gold/20">
                                  {c.role || "Active Cohort Member"}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="flex gap-2 justify-end">
                                  <button
                                    onClick={() => {
                                      setIsNewRecord(false);
                                      setEditingItem(c);
                                      setEditingType("user");
                                    }}
                                    className="p-1.5 bg-gray-50 hover:bg-heritage-green/10 text-heritage-green rounded transition"
                                    title="Edit Customer profile"
                                  >
                                    <Edit2 size={12} />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteUser(c.email)}
                                    className="p-1.5 bg-gray-50 hover:bg-red-50 text-red-600 rounded transition"
                                    title="Delete user"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "styles" && (
              <div className="space-y-6 text-left">
                <div
                  role="tablist"
                  aria-label="Design Styles sections"
                  onKeyDown={handleStyleTabKeyDown}
                  className="flex bg-heritage-cream rounded-t-2xl border-b border-heritage-gold/20 overflow-x-auto"
                >
                  {styleTabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      id={`style-tab-${tab.id}`}
                      aria-selected={styleSubTab === tab.id}
                      aria-controls={`style-tabpanel-${tab.id}`}
                      tabIndex={styleSubTab === tab.id ? 0 : -1}
                      onClick={() => { setStyleSubTab(tab.id); setEditingType(null); }}
                      className={`px-4 py-2 text-xs font-bold uppercase tracking-widest transition-all rounded-t-xl select-none cursor-pointer flex items-center gap-1.5 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold ${
                        styleSubTab === tab.id
                          ? "bg-white text-heritage-green border-t border-l border-r border-heritage-gold/20 -mb-[1px]"
                          : "text-heritage-ink/40 hover:text-heritage-green hover:bg-white/50"
                      }`}
                    >
                      {tab.id === "add" && <Plus size={13} aria-hidden="true" />}
                      {tab.label}
                      {tab.id === "drafts" && draftStyleCount > 0 && (
                        <span
                          data-testid="admin-style-drafts-count"
                          className="rounded-full bg-heritage-gold/20 px-1.5 text-[9px] text-heritage-green"
                        >
                          {draftStyleCount}
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                {(styleSubTab === "styles" || styleSubTab === "drafts") && (
                  <div
                    role="tabpanel"
                    id={`style-tabpanel-${styleSubTab}`}
                    aria-labelledby={`style-tab-${styleSubTab}`}
                    className="space-y-6"
                  >
                    <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
                  <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto flex-grow">
                    <div className="relative w-full sm:w-72">
                      <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-heritage-beige">
                        <Search size={14} />
                      </span>
                      <input
                        type="text"
                        placeholder="Search styles..."
                        value={styleSearch}
                        onChange={(e) => {
                          setStyleSearch(e.target.value);
                          setStyleListPage(1);
                        }}
                        className="w-full pl-9 pr-4 py-2 border border-heritage-gold/20 rounded-xl text-xs"
                      />
                    </div>
                    <select
                      aria-label="Filter styles by category"
                      value={styleCategoryFilter}
                      onChange={(e) => {
                        setStyleCategoryFilter(e.target.value);
                        setStyleListPage(1);
                      }}
                      className="px-3 py-2 border border-heritage-gold/20 rounded-xl text-xs bg-white text-heritage-green font-medium"
                    >
                      <option value="all">All Categories</option>
                      {sortedAdminCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                          {cat.enabled ? "" : " (Archived)"}
                        </option>
                      ))}
                      <option value="uncategorized">Uncategorized</option>
                    </select>
                    <label className="flex items-center gap-2 text-xs font-medium text-heritage-green">
                      <span>Sort</span>
                      <select
                        aria-label="Sort styles"
                        data-testid="admin-style-sort"
                        value={styleListSort}
                        onChange={(e) => {
                          setStyleListSort(e.target.value as AdminDesignStyleSortMode);
                          setStyleListPage(1);
                        }}
                        className="px-3 py-2 border border-heritage-gold/20 rounded-xl text-xs bg-white text-heritage-green font-medium"
                      >
                        {ADMIN_DESIGN_STYLE_SORT_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>

                {adminStylesLoadState === "loading" && (
                  <div className="rounded-xl border border-heritage-gold/20 bg-white p-4 text-xs text-heritage-ink/70">
                    Loading authoritative Design Style records…
                  </div>
                )}
                {adminStylesLoadState === "error" && (
                  <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
                    {adminStylesLoadError ||
                      "Authoritative Design Style records could not be loaded."}
                    {adminStyles.length > 0 &&
                      " The last successful snapshot remains visible."}
                  </div>
                )}
                {adminStyleDiagnostics.length > 0 && (
                  <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                    {adminStyleDiagnostics.filter(
                      (item) => item.reason === "LEGACY_MIGRATION_REQUIRED",
                    ).length} legacy style record(s) require an explicit Admin
                    save into the versioned authority. Malformed records remain
                    excluded and cannot be published implicitly.
                  </div>
                )}

                {adminStylesLoadState === "ready" && visibleStyles.length === 0 && (
                  <div
                    role="status"
                    data-testid="admin-style-list-empty"
                    className="rounded-xl border border-heritage-gold/20 bg-white p-6 text-center text-xs text-heritage-ink/60"
                  >
                    {styleSubTab === "drafts"
                      ? "No draft Design Styles. Use the Add Design tab to start one."
                      : "No Design Styles match your search."}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {pagedStyles.items.map((s) => (
                    <div
                      key={s.id}
                      ref={(node) => {
                        if (node) styleCardRefs.current.set(s.id, node);
                        else styleCardRefs.current.delete(s.id);
                      }}
                      tabIndex={-1}
                      data-testid={`admin-style-card-${s.id}`}
                      data-highlighted={highlightedStyleId === s.id ? "true" : undefined}
                      className={`scroll-mt-28 bg-white border rounded-2xl p-5 space-y-3 shadow-sm transition flex flex-col justify-between focus:outline-none focus:ring-2 focus:ring-heritage-gold ${
                        highlightedStyleId === s.id
                          ? "border-heritage-gold ring-2 ring-heritage-gold bg-heritage-gold/10"
                          : "border-heritage-gold/15 hover:border-heritage-gold/30"
                      }`}
                    >
                      <div className="flex gap-4">
                        {s.image && (
                          <div className="w-[120px] h-[120px] sm:w-[144px] sm:h-[144px] rounded-xl overflow-hidden bg-heritage-cream border border-heritage-gold/10 shadow-sm shrink-0">
                            <img
                              loading="lazy"
                              src={s.image}
                              alt={s.name}
                              className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                              referrerPolicy="no-referrer"
                            />
                          </div>
                        )}
                        <div className="space-y-2 flex-grow min-w-0">
                          <div>
                            <h4 className="font-serif font-bold text-sm text-heritage-green">
                              {s.name}
                            </h4>
                            <p className="font-mono text-[9px] text-gray-400">
                              ID: {s.id}
                            </p>
                          </div>
                          <p className="text-[11px] text-gray-600 leading-normal line-clamp-2">
                            {s.description}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="px-2 py-0.5 text-[8.5px] font-sans font-bold uppercase tracking-wider rounded bg-gray-100 text-gray-700 border border-gray-200">
                              {s.designStyleAuthority.source === "legacy_migration"
                                ? "Migration required"
                                : s.designStyleAuthority.lifecycle}
                            </span>
                            <span className="px-2 py-0.5 text-[8.5px] font-sans font-bold uppercase tracking-wider rounded bg-heritage-green/10 text-heritage-green border border-heritage-green/20">
                              {s.gender}
                            </span>
                            <span className="px-2 py-0.5 text-[8.5px] font-sans font-bold uppercase tracking-wider rounded bg-heritage-gold/10 text-heritage-gold border border-heritage-gold/20">
                              {customerCatalogueLabel(
                                s.outfitType || DEFAULT_ADMIN_STYLE_OUTFIT_TYPE,
                              )}
                            </span>
                            <span className="px-2 py-0.5 text-[8.5px] font-sans font-bold uppercase tracking-wider rounded bg-heritage-green text-heritage-gold border border-heritage-gold/20">
                              {customerCatalogueLabel(
                                s.garmentComposition ||
                                  DEFAULT_ADMIN_STYLE_COMPOSITION,
                              )}
                            </span>
                            {(s.categoryIds && s.categoryIds.length > 0
                              ? s.categoryIds.map((id) => {
                                  const cat = adminCategoryById.get(id);
                                  return cat
                                    ? `${cat.name}${cat.enabled ? "" : " (Archived)"}`
                                    : id;
                                })
                              : (s.designCategories || []).map((entry) =>
                                  normalizeDesignStyleCategoryName(entry),
                                )
                            )
                              .filter(Boolean)
                              .map((categoryLabel) => (
                                <span
                                  key={`${s.id}-${categoryLabel}`}
                                  className="px-2 py-0.5 text-[8.5px] font-sans font-bold uppercase tracking-wider rounded border border-heritage-gold/30 text-heritage-green bg-heritage-cream/40"
                                >
                                  {categoryLabel}
                                </span>
                              ))}
                          </div>
                          {s.detectedColors && (
                            <div className="flex items-center gap-2 pt-1">
                              <span className="text-[9px] font-bold text-gray-400">
                                Garment Colors:
                              </span>
                              <div className="flex gap-1">
                                <div
                                  className="w-3 h-3 rounded-full border border-gray-300"
                                  style={{
                                    backgroundColor: s.detectedColors.main,
                                  }}
                                  title={s.detectedColors.main}
                                ></div>
                                <div
                                  className="w-3 h-3 rounded-full border border-gray-300"
                                  style={{
                                    backgroundColor: s.detectedColors.secondary,
                                  }}
                                  title={s.detectedColors.secondary}
                                ></div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="space-y-3">
                        {s.constructionDetails &&
                          s.constructionDetails.length > 0 && (
                            <div className="pt-2 border-t border-gray-50 mt-2 space-y-1">
                              <span className="text-[10px] font-bold text-heritage-green block">
                                Garment Construction Details:
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {s.constructionDetails.map(
                                  (c: any, i: number) => (
                                    <span
                                      key={i}
                                      className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-heritage-green/5 text-heritage-green border border-heritage-gold/20"
                                    >
                                      {c.code} (€{c.price})
                                    </span>
                                  ),
                                )}
                              </div>
                            </div>
                          )}
                      </div>
                      <div className="flex justify-end gap-2 pt-3 border-t border-gray-50">
                        <button
                          onClick={() => openStyleEditor(s, false)}
                          className="px-2.5 py-1 text-[10px] font-bold bg-heritage-forest/10 hover:bg-heritage-green hover:text-heritage-gold text-heritage-green rounded-lg transition flex items-center gap-1"
                        >
                          <Edit2 size={10} /> Edit Garment Option
                        </button>
                        <button
                          onClick={() => handleDuplicateStyle(s)}
                          className="p-1.5 bg-gray-50 text-gray-600 hover:bg-heritage-green/10 hover:text-heritage-green rounded-lg transition flex items-center justify-center"
                          title="Duplicate Garment Option"
                        >
                          <Copy size={12} />
                        </button>
                        <button
                          onClick={() => handleArchiveStyle(s)}
                          className="p-1.5 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg transition flex items-center justify-center"
                          title="Archive Design Style"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                {pagedStyles.totalItems > 0 && (
                  <div
                    data-testid="admin-style-pagination"
                    className="flex flex-col items-center justify-between gap-3 sm:flex-row"
                  >
                    <p
                      data-testid="admin-style-pagination-summary"
                      className="text-[11px] text-heritage-ink/60"
                    >
                      Showing {pagedStyles.startIndex}–{pagedStyles.endIndex} of {pagedStyles.totalItems}
                    </p>
                    {pagedStyles.totalPages > 1 && (
                      <nav
                        aria-label="Design Styles pagination"
                        className="flex flex-wrap items-center justify-center gap-1"
                      >
                        <button
                          type="button"
                          data-testid="admin-style-pagination-prev"
                          disabled={pagedStyles.page <= 1}
                          onClick={() => setStyleListPage(pagedStyles.page - 1)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-heritage-gold/30 bg-white px-2 text-[11px] font-bold text-heritage-green transition hover:bg-heritage-cream disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <ChevronLeft size={12} aria-hidden="true" /> Prev
                        </button>
                        {getPaginationPageItems(pagedStyles.page, pagedStyles.totalPages).map(
                          (item, idx) =>
                            item === "ellipsis" ? (
                              <span
                                key={`ellipsis-${idx}`}
                                aria-hidden="true"
                                className="inline-flex h-8 min-w-6 items-center justify-center px-1 text-[11px] text-heritage-ink/45"
                              >
                                …
                              </span>
                            ) : (
                              <button
                                key={`page-${item}`}
                                type="button"
                                aria-label={`Page ${item}`}
                                aria-current={item === pagedStyles.page ? "page" : undefined}
                                disabled={item === pagedStyles.page}
                                onClick={() => setStyleListPage(item)}
                                className={`inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-[11px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-heritage-gold ${
                                  item === pagedStyles.page
                                    ? "bg-heritage-green text-heritage-gold disabled:cursor-default"
                                    : "border border-heritage-gold/30 bg-white text-heritage-green hover:bg-heritage-cream"
                                }`}
                              >
                                {item}
                              </button>
                            ),
                        )}
                        <button
                          type="button"
                          data-testid="admin-style-pagination-next"
                          disabled={pagedStyles.page >= pagedStyles.totalPages}
                          onClick={() => setStyleListPage(pagedStyles.page + 1)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-heritage-gold/30 bg-white px-2 text-[11px] font-bold text-heritage-green transition hover:bg-heritage-cream disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Next <ChevronRight size={12} aria-hidden="true" />
                        </button>
                      </nav>
                    )}
                  </div>
                )}
                </div>
                )}

                {styleSubTab === "categories" && (
                  <div
                    role="tabpanel"
                    id="style-tabpanel-categories"
                    aria-labelledby="style-tab-categories"
                    className="space-y-6"
                    data-testid="admin-categories-manager"
                  >
                    <form
                      onSubmit={handleAddStyleCategory}
                      className="bg-heritage-cream/20 border border-heritage-gold/20 rounded-2xl p-5 space-y-4"
                    >
                      <div>
                        <h4 className="font-bold text-sm text-heritage-green">
                          Add Design Style Category
                        </h4>
                        <p className="text-[11px] text-heritage-ink/65 mt-0.5">
                          Categories organize styles for Admin curation and customer filters. Use &quot;Long Shirt&quot; wording (legacy wording is normalized automatically).
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          aria-label="New category name"
                          value={newCategoryName}
                          onChange={(e) => setNewCategoryName(e.target.value)}
                          placeholder="e.g. Ceremonial, Long Shirt Classics"
                          className="px-3 py-2 border border-heritage-gold/20 bg-white rounded-xl text-xs"
                        />
                        <input
                          type="text"
                          aria-label="New category description"
                          value={newCategoryDescription}
                          onChange={(e) =>
                            setNewCategoryDescription(e.target.value)
                          }
                          placeholder="Optional description"
                          className="px-3 py-2 border border-heritage-gold/20 bg-white rounded-xl text-xs"
                        />
                      </div>
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-heritage-green text-heritage-gold text-xs font-bold rounded-xl uppercase tracking-wider cursor-pointer"
                      >
                        <Plus size={13} /> Add Category
                      </button>
                    </form>

                    {sortedAdminCategories.length === 0 ? (
                      <div className="rounded-xl border border-heritage-gold/20 bg-white p-5 text-xs text-heritage-ink/60">
                        No Design Style categories configured yet.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {sortedAdminCategories.map((cat, index) => {
                          const usageCount =
                            categoryUsageCountById[cat.id] || 0;
                          const isEditingCat = editingCategoryId === cat.id;
                          return (
                            <div
                              key={cat.id}
                              data-testid={`admin-category-row-${cat.id}`}
                              className="bg-white border border-heritage-gold/20 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
                            >
                              <div className="space-y-1.5 flex-grow min-w-0">
                                {isEditingCat ? (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <input
                                      type="text"
                                      aria-label="Edit category name"
                                      value={editingCategoryName}
                                      onChange={(e) =>
                                        setEditingCategoryName(e.target.value)
                                      }
                                      className="px-3 py-1.5 border border-heritage-gold/30 rounded-lg text-xs"
                                    />
                                    <input
                                      type="text"
                                      aria-label="Edit category description"
                                      value={editingCategoryDescription}
                                      onChange={(e) =>
                                        setEditingCategoryDescription(
                                          e.target.value,
                                        )
                                      }
                                      placeholder="Optional description"
                                      className="px-3 py-1.5 border border-heritage-gold/30 rounded-lg text-xs"
                                    />
                                  </div>
                                ) : (
                                  <>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-serif font-bold text-sm text-heritage-green">
                                        {cat.name}
                                      </span>
                                      <span className="font-mono text-[10px] text-gray-400">
                                        #{cat.displayOrder + 1} · {cat.id}
                                      </span>
                                      <span
                                        className={`px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded ${
                                          cat.enabled
                                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                            : "bg-amber-50 text-amber-800 border border-amber-200"
                                        }`}
                                      >
                                        {cat.enabled ? "Active" : "Archived"}
                                      </span>
                                      <span className="px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded bg-heritage-cream/60 text-heritage-green border border-heritage-gold/20">
                                        Used by {usageCount} style
                                        {usageCount === 1 ? "" : "s"}
                                      </span>
                                    </div>
                                    {cat.description && (
                                      <p className="text-xs text-gray-600">
                                        {cat.description}
                                      </p>
                                    )}
                                  </>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                {isEditingCat ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSaveEditedStyleCategory(cat)
                                      }
                                      className="px-3 py-1.5 text-[11px] font-bold bg-heritage-green text-heritage-gold rounded-lg"
                                    >
                                      Save Category
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingCategoryId(null);
                                        setEditingCategoryName("");
                                        setEditingCategoryDescription("");
                                      }}
                                      className="px-3 py-1.5 text-[11px] font-bold bg-gray-100 text-gray-700 rounded-lg"
                                    >
                                      Cancel
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      aria-label={`Move ${cat.name} up`}
                                      disabled={index === 0}
                                      onClick={() =>
                                        handleReorderStyleCategory(index, -1)
                                      }
                                      className="px-2.5 py-1 text-[10px] font-bold bg-gray-100 text-heritage-green rounded-lg disabled:opacity-40"
                                    >
                                      Move up
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Move ${cat.name} down`}
                                      disabled={
                                        index ===
                                        sortedAdminCategories.length - 1
                                      }
                                      onClick={() =>
                                        handleReorderStyleCategory(index, 1)
                                      }
                                      className="px-2.5 py-1 text-[10px] font-bold bg-gray-100 text-heritage-green rounded-lg disabled:opacity-40"
                                    >
                                      Move down
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Rename ${cat.name}`}
                                      onClick={() => {
                                        setEditingCategoryId(cat.id);
                                        setEditingCategoryName(cat.name);
                                        setEditingCategoryDescription(
                                          cat.description || "",
                                        );
                                      }}
                                      className="px-2.5 py-1 text-[10px] font-bold bg-heritage-forest/10 text-heritage-green rounded-lg"
                                    >
                                      Rename
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`${cat.enabled ? "Archive" : "Restore"} ${cat.name}`}
                                      onClick={() =>
                                        handleToggleStyleCategoryEnabled(cat)
                                      }
                                      className="px-2.5 py-1 text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-200 rounded-lg"
                                    >
                                      {cat.enabled ? "Archive" : "Restore"}
                                    </button>
                                    {usageCount > 0 ? (
                                      <span className="text-[10px] font-semibold text-amber-800 px-1">
                                        In use — archive instead
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        aria-label={`Delete ${cat.name}`}
                                        onClick={() =>
                                          handleDeleteUnusedStyleCategory(cat)
                                        }
                                        className="px-2.5 py-1 text-[10px] font-bold bg-red-50 text-red-700 border border-red-200 rounded-lg"
                                      >
                                        Delete
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {styleSubTab === "add" && (
                  <div
                    role="tabpanel"
                    id="style-tabpanel-add"
                    aria-labelledby="style-tab-add"
                    data-testid="admin-add-design-panel"
                  >
                    <label
                      htmlFor="add-design-file-input"
                      onDragOver={(event) => {
                        event.preventDefault();
                        setIsAddDesignDragging(true);
                      }}
                      onDragLeave={() => setIsAddDesignDragging(false)}
                      onDrop={(event) => {
                        event.preventDefault();
                        setIsAddDesignDragging(false);
                        const file = event.dataTransfer.files?.[0];
                        if (file) void handleAddDesignFile(file);
                      }}
                      data-testid="admin-add-design-dropzone"
                      className={`flex min-h-[150px] w-full cursor-pointer flex-col items-center justify-center gap-2 px-4 py-8 text-center rounded-2xl border-2 border-dashed transition-colors focus-within:ring-2 focus-within:ring-heritage-gold ${
                        isAddDesignDragging
                          ? "border-heritage-gold bg-heritage-gold/10"
                          : "border-heritage-gold/40 bg-heritage-cream/30 hover:border-heritage-gold hover:bg-heritage-cream/60"
                      }`}
                    >
                      <Upload
                        size={28}
                        strokeWidth={1.5}
                        aria-hidden="true"
                        className="h-7 w-7 text-heritage-green/70"
                      />
                      <span className="font-serif text-sm font-bold uppercase tracking-widest text-heritage-green">
                        Upload Photo
                      </span>
                      <span className="text-[10px] text-heritage-ink/60">
                        Click or drag an image here
                      </span>
                      <input
                        type="file"
                        id="add-design-file-input"
                        data-testid="admin-add-design-input"
                        accept="image/*"
                        className="sr-only"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (file) void handleAddDesignFile(file);
                        }}
                      />
                    </label>
                  </div>
                )}

                {styleSubTab === "catalogue" && (
                  <div
                    role="tabpanel"
                    id="style-tabpanel-catalogue"
                    aria-labelledby="style-tab-catalogue"
                    className="space-y-6"
                  >
                    <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
                      <div className="relative w-full sm:w-80">
                        <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-heritage-beige">
                          <Search size={14} />
                        </span>
                        <input
                          type="text"
                          placeholder="Search custom options..."
                          value={catalogSearch}
                          onChange={(e) => setCatalogSearch(e.target.value)}
                          className="w-full pl-9 pr-4 py-2 border border-heritage-gold/20 rounded-xl text-xs"
                        />
                      </div>
                      <button
                        onClick={() => {
                          setIsNewCatalogOption(true);
                          setEditingCatalogOption({
                            id: `opt-${Date.now().toString().slice(-6)}`,
                            label: "",
                            description: "",
                            garmentGroup: "shirt",
                            selectionGroup: "shirt_construction",
                            priceCents: 0,
                            eligibleDemographics: ["male", "unisex"],
                            displayOrder: 0,
                            required: true,
                            active: true,
                            allowMultiple: false,
                            createdAt: new Date().toISOString(),
                            updatedAt: new Date().toISOString()
                          });
                          setEditingType("catalog_option");
                        }}
                        className="flex items-center gap-1.5 px-4 py-2 bg-heritage-green text-heritage-gold text-xs font-bold rounded-xl border border-heritage-gold/20 shadow-sm cursor-pointer select-none uppercase tracking-wider shrink-0"
                      >
                        <Plus size={13} /> Add Option
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {customDetailCatalog
                        .filter(
                          (c) =>
                            c.label.toLowerCase().includes(catalogSearch.toLowerCase()) ||
                            c.garmentGroup.toLowerCase().includes(catalogSearch.toLowerCase()) ||
                            c.selectionGroup.toLowerCase().includes(catalogSearch.toLowerCase())
                        )
                        .map((opt) => (
                          <div
                            key={opt.id}
                            className="bg-white border border-heritage-gold/20 p-4 rounded-xl flex flex-col justify-between"
                          >
                            <div>
                              <div className="flex justify-between items-start mb-2">
                                <h3 className="font-bold text-heritage-green text-sm line-clamp-1">{opt.label}</h3>
                                <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${opt.active ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
                                  {opt.active ? "Active" : "Inactive"}
                                </span>
                              </div>
                              <p className="text-xs text-heritage-ink/70 mb-2 line-clamp-2">{opt.description}</p>
                              
                              <div className="flex flex-wrap gap-1 mb-3">
                                <span className="bg-blue-50 text-blue-700 text-[9px] px-1.5 py-0.5 rounded font-mono">
                                  {opt.garmentGroup} / {opt.selectionGroup}
                                </span>
                                <span className="bg-purple-50 text-purple-700 text-[9px] px-1.5 py-0.5 rounded font-mono">
                                  {opt.eligibleDemographics.join(", ")}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center justify-between pt-3 border-t border-gray-100 mt-2">
                              <span className="font-bold text-heritage-green text-sm">
                                {opt.requiresEvaluation
                                  ? "Requires evaluation"
                                  : opt.priceCents === 0
                                    ? "Included"
                                    : `€${(opt.priceCents / 100).toFixed(2)}`}
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => {
                                    setEditingCatalogOption({ ...opt });
                                    setIsNewCatalogOption(false);
                                    setEditingType("catalog_option");
                                  }}
                                  className="text-heritage-gold bg-heritage-green px-3 py-1.5 rounded-lg text-xs font-bold transition hover:bg-emerald-800 flex items-center gap-1 cursor-pointer"
                                >
                                  <Pen size={12} /> Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCatalogOption(opt.id)}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 text-red-700 transition hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-600 focus:ring-offset-2"
                                  aria-label={`Delete ${opt.label}`}
                                  title="Delete Custom Details option"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === "fabrics" && (
              <div className="space-y-6 text-left">
                <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
                  <div className="relative w-full sm:w-80">
                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-heritage-beige">
                      <Search size={14} />
                    </span>
                    <input
                      type="text"
                      placeholder="Search fabric list..."
                      value={fabricSearch}
                      onChange={(e) => setFabricSearch(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 border border-heritage-gold/20 rounded-xl text-xs"
                    />
                  </div>
                  <button
                    onClick={() => {
                      const { suggestedCode } = suggestInitialFabricCode(fabrics);
                      setIsNewRecord(true);
                      setEditingFabricOriginalId(null);
                      setEditingItem({
                        code: suggestedCode,
                        name: "",
                        description: "Premium Nigerian Traditional weave.",
                        category: "HiTarget Ankara",
                        priceMultiplier: 1.2,
                        color: "Multi",
                        colorHex: "#2e3a1e",
                        stock: 6,
                        width: "45 inches",
                      });
                      setFabricNameSuggestions([]);
                      setFabricSecondaryColor(null);
                      setSuggestionHistory([]);
                      setFabricFormError(null);
                      setFabricCodeError(null);
                      setEditingType("fabric");
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 bg-heritage-green text-heritage-gold text-xs font-bold rounded-xl border border-heritage-gold/20 shadow-sm cursor-pointer select-none uppercase tracking-wider shrink-0"
                  >
                    <Plus size={13} /> Add Fabric Code
                  </button>
                </div>

                <div className="bg-white border border-heritage-gold/15 rounded-2xl overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs font-sans">
                      <thead>
                        <tr className="bg-heritage-forest/20 border-b border-heritage-gold/15 text-heritage-green font-serif font-bold text-[10px] tracking-wider uppercase">
                          <th className="px-4 py-3">Code (Key)</th>
                          <th className="px-4 py-3">Fabric Image &amp; Name</th>
                          <th className="px-4 py-3">Category</th>
                          <th className="px-4 py-3">Quantity (Yds)</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {filteredFabrics.map((f) => (
                          <tr
                            key={f.id || f.code}
                            className="hover:bg-heritage-forest/5 transition"
                          >
                            <td className="px-4 py-3 font-mono font-bold text-heritage-green">
                              {f.code}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                {f.image ? (
                                  <img
                                    src={f.image}
                                    referrerPolicy="no-referrer"
                                    alt={f.name}
                                    className="h-6 w-6 rounded-full object-cover border border-gray-300 shrink-0"
                                  />
                                ) : (
                                  <span
                                    className="h-6 w-6 rounded-full border border-gray-300 shrink-0"
                                    style={{ backgroundColor: f.colorHex }}
                                  />
                                )}
                                <div>
                                  <p className="font-semibold text-heritage-ink leading-tight">
                                    {f.name}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-gray-500">
                              {f.category}
                            </td>
                            <td className="px-4 py-3 font-mono text-gray-600">
                              {f.stock}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                  f.stock <= 0
                                    ? "bg-red-100 text-red-700"
                                    : f.stock <= 5
                                      ? "bg-amber-100 text-amber-700"
                                      : "bg-green-100 text-green-700"
                                }`}
                              >
                                {f.stock <= 0
                                  ? "OUT_OF_STOCK"
                                  : f.stock <= 5
                                    ? "LOW_STOCK"
                                    : "IN_STOCK"}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="flex gap-2 justify-end">
                                <button
                                  onClick={async () => {
                                    const currentStock = f.stock ?? 30;
                                    const newStock = currentStock <= 0 ? 30 : 0;
                                    const finalItem: Fabric = {
                                      ...f,
                                      stock: newStock,
                                      stockStatus:
                                        newStock <= 0
                                          ? "OUT_OF_STOCK"
                                          : "IN_STOCK",
                                    };
                                    try {
                                      await FabricService.saveFabric(finalItem);
                                      triggerStatus(
                                        newStock <= 0
                                          ? `Marked ${f.name} as Out of Stock!`
                                          : `Restocked ${f.name} to 30 yards!`,
                                      );
                                    } catch (err) {
                                      console.error("Failed to update stock", err);
                                      triggerStatus("Failed to update stock", "error");
                                    }
                                  }}
                                  className={`p-1.5 rounded transition ${
                                    (f.stock ?? 30) <= 0
                                      ? "bg-green-50 hover:bg-green-100 text-green-700"
                                      : "bg-amber-50 hover:bg-amber-100 text-amber-700"
                                  }`}
                                  title={
                                    (f.stock ?? 30) <= 0
                                      ? "Restock to 30 yds"
                                      : "Mark Out of Stock"
                                  }
                                >
                                  {(f.stock ?? 30) <= 0 ? (
                                    <CheckCircle2 size={12} />
                                  ) : (
                                    <AlertTriangle size={12} />
                                  )}
                                </button>
                                <button
                                  onClick={() => {
                                    setIsNewRecord(false);
                                    setEditingFabricOriginalId(f.id || f.code);
                                    setFabricCodeError(null);
                                    
                                    const allowedCategories = ["HiTarget Ankara", "Hollandis Ankara", "Kampala", "Aso-Oke", "Adire", "Isiagu (Akwa-Oche)", "Lace"];
                                    let cat = f.category;
                                    if (cat === "Hi-Target Ankara" || cat === "Hi-Target") cat = "HiTarget Ankara";
                                    if (cat && !allowedCategories.includes(cat)) {
                                      cat = ""; // force re-selection
                                    }
                                    
                                    setEditingItem({
                                      ...f,
                                      category: cat || "",
                                      stock: f.stock ?? 0,
                                      color: f.color || "Multi",
                                      colorHex: f.colorHex || "#2e3a1e",
                                      width: f.width || "45 inches",
                                    });
                                    setFabricNameSuggestions([]);
                                    setFabricSecondaryColor(null);
                                    setSuggestionHistory([]);
                                    setFabricFormError(null);
                                    setEditingType("fabric");
                                  }}
                                  className="p-1.5 bg-gray-50 hover:bg-heritage-green/10 text-heritage-green rounded transition"
                                  title="Edit fabric settings"
                                >
                                  <Edit2 size={12} />
                                </button>
                                <button
                                  onClick={() => handleDeleteFabric(f.id || f.code)}
                                  className="p-1.5 bg-gray-50 hover:bg-red-50 text-red-600 rounded transition"
                                  title="Delete fabric"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "batches" && (
              <div className="space-y-6 text-left">
                <BatchManagementPanel batches={batches} />
                {/* Business Intelligence Engine: Production Analytics */}
                <div className="bg-white border border-heritage-gold/20 rounded-2xl p-6 shadow-sm mb-6">
                  <h3 className="font-serif font-bold text-lg text-heritage-green mb-4">
                    Business Intelligence: Production Analytics
                  </h3>
                  {(() => {
                    const analytics =
                      BusinessIntelligenceEngine.getBatchAnalytics(
                        batches,
                        businessSettings,
                      );
                    return (
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                          <span className="block text-xs text-gray-500 uppercase tracking-wider mb-1">
                            Total Garments
                          </span>
                          <strong className="text-2xl text-heritage-green font-mono">
                            {analytics.totalGarments}
                          </strong>
                        </div>
                        <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                          <span className="block text-xs text-gray-500 uppercase tracking-wider mb-1">
                            Total Customers
                          </span>
                          <strong className="text-2xl text-heritage-green font-mono">
                            {analytics.totalCustomers}
                          </strong>
                        </div>
                        <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                          <span className="block text-xs text-gray-500 uppercase tracking-wider mb-1">
                            Avg Garments / Customer
                          </span>
                          <strong className="text-2xl text-heritage-green font-mono">
                            {analytics.avgGarmentsPerCustomer}
                          </strong>
                        </div>
                        <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                          <span className="block text-xs text-gray-500 uppercase tracking-wider mb-1">
                            Avg Order Size
                          </span>
                          <strong className="text-2xl text-heritage-green font-mono">
                            {analytics.avgOrderSize}
                          </strong>
                        </div>
                        <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                          <span className="block text-xs text-gray-500 uppercase tracking-wider mb-1">
                            Est. Production Hours
                          </span>
                          <strong className="text-2xl text-heritage-green font-mono">
                            {analytics.estimatedProductionHours}h
                          </strong>
                        </div>
                        <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                          <span className="block text-xs text-gray-500 uppercase tracking-wider mb-1">
                            Production Efficiency
                          </span>
                          <strong className="text-2xl text-heritage-green font-mono text-green-600">
                            {analytics.productionEfficiency}
                          </strong>
                        </div>
                        <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                          <span className="block text-xs text-gray-500 uppercase tracking-wider mb-1">
                            Current Batch Capacity
                          </span>
                          <strong className="text-2xl text-heritage-green font-mono">
                            {(() => {
                              const active = getCurrentCommunityBatch(batches);
                              return active
                                ? `${BusinessIntelligenceEngine.calculateCapacityPercentage(active, businessSettings)}%`
                                : "N/A";
                            })()}
                          </strong>
                        </div>
                        <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                          <span className="block text-xs text-gray-500 uppercase tracking-wider mb-1">
                            Est. Completion Date
                          </span>
                          <strong className="text-xl text-heritage-green font-sans mt-1 block">
                            {(() => {
                              const active = getCurrentCommunityBatch(batches);
                              return active?.estimatedDelivery || "TBD";
                            })()}
                          </strong>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
                  {/* Fabric Forecast Engine */}
                  <div className="bg-white border border-heritage-gold/20 rounded-2xl p-6 shadow-sm">
                    <h3 className="font-serif font-bold text-lg text-heritage-green mb-4 flex items-center gap-2">
                      <span className="text-heritage-gold">🧵</span> Fabric
                      Forecast Engine
                    </h3>
                    {(() => {
                      const active = getCurrentCommunityBatch(batches);
                      if (!active)
                        return (
                          <p className="text-xs text-gray-500">
                            No active production batch.
                          </p>
                        );

                      const requiredYards =
                        active.fabricForecast?.requiredYards ||
                        CapacityService.getReservedCapacity(active) * 6.5; // default estimate
                      const requiredRolls =
                        active.fabricForecast?.requiredRolls ||
                        Math.ceil(requiredYards / 6);
                      const inventoryStatus =
                        active.fabricForecast?.inventoryStatus || "Sufficient";

                      return (
                        <div className="space-y-4 text-xs">
                          <div className="flex justify-between items-center border-b border-gray-50 pb-2">
                            <span className="text-gray-500">Active Batch</span>
                            <strong className="text-heritage-green">
                              {active.name}
                            </strong>
                          </div>
                          <div className="flex justify-between items-center border-b border-gray-50 pb-2">
                            <span className="text-gray-500">
                              Target Garments
                            </span>
                            <strong className="text-heritage-green">
                              {CapacityService.getTargetCapacity(active)} Garments
                            </strong>
                          </div>
                          <div className="flex justify-between items-center border-b border-gray-50 pb-2">
                            <span className="text-gray-500">
                              Estimated Fabric
                            </span>
                            <strong className="text-heritage-green">
                              {Math.round(requiredYards)} Yards
                            </strong>
                          </div>
                          <div className="flex justify-between items-center border-b border-gray-50 pb-2">
                            <span className="text-gray-500">
                              Fabric Rolls Required
                            </span>
                            <strong className="text-heritage-green">
                              {requiredRolls} Pieces
                            </strong>
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-gray-500">
                              Inventory Status
                            </span>
                            <strong
                              className={`px-2 py-0.5 rounded-full ${inventoryStatus === "Sufficient" ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"}`}
                            >
                              {inventoryStatus}
                            </strong>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Shipping Intelligence */}
                  <div className="bg-white border border-heritage-gold/20 rounded-2xl p-6 shadow-sm">
                    <h3 className="font-serif font-bold text-lg text-heritage-green mb-4 flex items-center gap-2">
                      <span className="text-heritage-gold">✈️</span> Shipping
                      Intelligence
                    </h3>
                    {(() => {
                      const active = getCurrentCommunityBatch(batches);
                      if (!active)
                        return (
                          <p className="text-xs text-gray-500">
                            No active production batch.
                          </p>
                        );

                      const pkgs =
                        active.shippingForecast?.totalPackages ||
                        Math.ceil(active.currentOrders * 1.2);
                      const weight =
                        active.shippingForecast?.estimatedWeightKg ||
                        pkgs * 2.5;
                      const volume =
                        active.shippingForecast?.estimatedVolumeCbm ||
                        pkgs * 0.05;
                      const tier =
                        active.shippingForecast?.shippingTier ||
                        "Air Freight (Standard)";
                      const cost =
                        active.shippingForecast?.expectedTransportCost ||
                        weight * 8.5;

                      return (
                        <div className="space-y-4 text-xs">
                          <div className="grid grid-cols-2 gap-4">
                            <div className="bg-gray-50 p-3 rounded-lg border border-gray-100">
                              <span className="block text-gray-500 mb-1">
                                Total Packages
                              </span>
                              <strong className="text-lg text-heritage-green">
                                {pkgs}
                              </strong>
                            </div>
                            <div className="bg-gray-50 p-3 rounded-lg border border-gray-100">
                              <span className="block text-gray-500 mb-1">
                                Est. Weight
                              </span>
                              <strong className="text-lg text-heritage-green">
                                {Math.round(weight)} kg
                              </strong>
                            </div>
                          </div>
                          <div className="flex justify-between items-center border-b border-gray-50 pb-2">
                            <span className="text-gray-500">Est. Volume</span>
                            <strong className="text-heritage-green">
                              {volume.toFixed(2)} cbm
                            </strong>
                          </div>
                          <div className="flex justify-between items-center border-b border-gray-50 pb-2">
                            <span className="text-gray-500">Shipping Tier</span>
                            <strong className="text-heritage-green">
                              {tier}
                            </strong>
                          </div>
                          <div className="flex justify-between items-center border-b border-gray-50 pb-2">
                            <span className="text-gray-500">
                              Expected Transport Cost
                            </span>
                            <strong className="text-heritage-green">
                              €{cost.toFixed(2)}
                            </strong>
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-gray-500">
                              Pickup Location
                            </span>
                            <strong className="text-heritage-green">
                              {active.pickupLocation}
                            </strong>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
                  <div className="relative w-full sm:w-80">
                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-heritage-beige">
                      <Search size={14} />
                    </span>
                    <input
                      type="text"
                      placeholder="Search custom batches..."
                      value={batchSearch}
                      onChange={(e) => setBatchSearch(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 border border-heritage-gold/20 rounded-xl text-xs"
                    />
                  </div>
                  <button
                    onClick={() => {
                      setIsNewRecord(true);
                      setEditingItem({
                        id: `batch-${Date.now().toString().slice(-4)}`,
                        batchNumber: batches.length + 1,
                        name: "",
                        startDate: "",
                        endDate: "",
                        duration: "",
                        targetGarments: 30,
                        currentGarments: 0,
                        currentOrders: 0,
                        currentCustomers: 0,
                        status: "Yet To Start",
                        pickupLocation: businessSettings.productionSettings.defaultPickupLocation,
                        visibility: "Public",
                      });
                      setEditingType("batch");
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 bg-heritage-green text-heritage-gold text-xs font-bold rounded-xl border border-heritage-gold/20 shadow-sm cursor-pointer select-none uppercase tracking-wider shrink-0"
                  >
                    <Plus size={13} /> Create Sourcing Batch
                  </button>
                </div>

                <div className="space-y-4 relative before:absolute before:inset-0 before:ml-5 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-gray-200 before:to-transparent">
                  {filteredBatches
                    .sort((a, b) => a.batchNumber - b.batchNumber)
                    .map((b) => (
                      <div
                        key={b.id}
                        className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active"
                      >
                        <div className="flex items-center justify-center w-10 h-10 rounded-full border-4 border-white bg-white shadow-sm shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 z-10 text-xl text-center shadow-heritage-gold/20">
                          {b.status === "COMPLETED"
                            ? "✅"
                            : [
                                  "Production Ready",
                                  "Production Started",
                                  "Quality Control",
                                ].includes(b.status)
                              ? "🧵"
                              : [
                                    "Packed",
                                    "Shipped",
                                    "Arrived Netherlands",
                                    "Ready For Pickup",
                                  ].includes(b.status)
                                ? "✈️"
                                : "🕒"}
                        </div>
                        <div className="w-[calc(100%-4rem)] md:w-[calc(50%-2.5rem)] bg-white border border-heritage-gold/15 rounded-2xl p-5 shadow-sm">
                          <div className="flex justify-between items-start mb-2">
                            <div>
                              <h4 className="font-serif font-bold text-sm text-heritage-green">
                                {b.name}
                              </h4>
                              <p className="font-mono text-[9px] text-gray-400">
                                BATCH #{b.batchNumber}
                              </p>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[9px] font-bold ${
                                ["OPEN", "RECRUITING", "ALMOST_FULL"].includes(
                                  b.status,
                                )
                                  ? "bg-green-100 text-green-700"
                                  : [
                                        "Production Started",
                                        "Quality Control",
                                        "Production Ready",
                                      ].includes(b.status)
                                    ? "bg-blue-100 text-blue-700"
                                    : b.status === "COMPLETED"
                                      ? "bg-gray-100 text-gray-700"
                                      : ["YET_TO_START", "DRAFT"].includes(
                                            b.status,
                                          )
                                        ? "bg-yellow-100 text-yellow-700"
                                        : "bg-purple-100 text-purple-700"
                              }`}
                            >
                              {b.status}
                            </span>
                          </div>
                          <div className="text-xs space-y-1 text-gray-600">
                            <p>
                              📅{" "}
                              <strong className="text-heritage-green">
                                Timeline:
                              </strong>{" "}
                              {b.duration}
                            </p>
                            <p>
                              📦{" "}
                              <strong className="text-heritage-green">
                                Est. Delivery:
                              </strong>{" "}
                              {b.estimatedDelivery}
                            </p>
                            <div className="pt-2 border-t border-gray-100 mt-2">
                              <div className="flex justify-between items-end mb-1">
                                <span className="text-[10px] font-bold text-heritage-green uppercase tracking-wider">
                                  Garments
                                </span>
                                <span className="text-[10px] font-mono font-bold text-heritage-gold">
                                  {CapacityService.getCapacitySummary(b).progressBadge}
                                </span>
                              </div>
                              <div className="h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-heritage-green"
                                  style={{
                                    width: `${CapacityService.getCapacitySummary(b).completionPercentage}%`,
                                  }}
                                ></div>
                              </div>
                            </div>
                          </div>
                          <div className="flex justify-end gap-2 pt-3 border-t border-gray-50 mt-3">
                            <button
                              onClick={() => {
                                setIsNewRecord(false);
                                setEditingItem(b);
                                setEditingType("batch");
                              }}
                              className="px-2.5 py-1 text-[10px] font-bold bg-heritage-forest/10 hover:bg-heritage-green hover:text-heritage-gold text-heritage-green rounded-lg transition"
                            >
                              Configure Batch
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {activeTab === "orders" && (
              <div className="space-y-6 text-left">
                <div
                  data-admin-orders-toolbar="true"
                  className="flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="relative w-full sm:w-72 lg:w-80">
                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-heritage-beige">
                      <Search size={14} />
                    </span>
                    <input
                      type="text"
                      placeholder="Search orders by tracking, customer name..."
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 border border-heritage-gold/20 rounded-xl text-xs"
                    />
                  </div>
                  <div className="flex w-full flex-wrap gap-1 sm:w-auto" role="group" aria-label="Filter orders by payment">
                    {(
                      [
                        ["all", `All (${orderPaymentCounts.all})`],
                        ["paid", `Paid (${orderPaymentCounts.paid})`],
                        ["awaiting", `Awaiting payment (${orderPaymentCounts.awaiting})`],
                      ] as const
                    ).map(([filter, label]) => (
                      <button
                        key={filter}
                        type="button"
                        data-admin-order-payment-filter={filter}
                        aria-pressed={orderPaymentFilter === filter}
                        onClick={() => setOrderPaymentFilter(filter)}
                        className={`rounded-xl border px-3 py-2 text-[10px] font-bold uppercase tracking-wider ${
                          orderPaymentFilter === filter
                            ? "border-heritage-green bg-heritage-green text-white"
                            : "border-heritage-gold/20 bg-white text-heritage-green"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {canManageOrders ? (
                  <button
                    onClick={() => {
                      setIsNewRecord(true);
                      setEditingItem({
                        customer: customers[0] || {
                          name: "Guest User",
                          email: "guest@asml.com",
                          phone: "",
                          location: businessSettings.productionSettings.defaultPickupLocation,
                        },
                        style: styles[0] || {
                          id: "style-kaftan",
                          name: "Standard Senator",
                        },
                        fabric: fabrics[0] || {
                          code: "ODG-001",
                          name: "Traditional Ankara",
                        },
                        design: {
                          collar: "Mandarin High Collar",
                          embroidery: "Geometric embroidery",
                          sleeve: "Long Sleeve",
                          pocket: "Side pocket",
                          additionalCap: false,
                          hemFinish: "Split sides",
                        },
                        garment: {
                          type: "Shirt + Trouser Set",
                          totalPrice: 195,
                        },
                        measurements: {
                          height: 180,
                          weight: 78,
                          age: 32,
                          bodyBuild: "Average",
                          fitPreference: "Standard",
                          neck: 16,
                          shoulder: 18.5,
                          chest: 41.5,
                          waist: 36,
                          hip: 39,
                          sleeve: 24.5,
                          trouserLength: 40,
                          isAiEstimated: true,
                        },
                        payment: {
                          subtotal: 195,
                          deposit: 97.5,
                          remaining: 97.5,
                          method: "Escrow Portal Transaction",
                          date: "June 26, 2026",
                          isPaid: true,
                        },
                        shipment: {
                          trackingId: `ODH-${Date.now().toString().slice(-4)}`,
                          status: "Pattern Drafting & Sewing on Lagos floor",
                          currentStage: 3,
                          estimatedDeliveryDate: "",
                        },
                        specialInstructions: "Ensure loose comfort fits",
                        notesAboutLeftoverFabric: "Sew traditional fila cap",
                      });
                      setEditingType("order");
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 bg-heritage-green text-heritage-gold text-xs font-bold rounded-xl border border-heritage-gold/20 shadow-sm cursor-pointer select-none uppercase tracking-wider shrink-0"
                  >
                    <Plus size={13} /> Manually Place Order
                  </button>
                  ) : null}
                  {canExportReports ? (
                  <button
                    type="button"
                    onClick={handleExportManifest}
                    disabled={isExporting}
                    className="flex items-center gap-1.5 px-4 py-2 bg-heritage-gold hover:bg-heritage-gold/80 text-heritage-forest text-xs font-bold rounded-xl border border-heritage-gold/30 shadow-sm cursor-pointer select-none uppercase tracking-wider shrink-0 transition disabled:opacity-50"
                  >
                    {isExporting ? (
                      <span className="animate-spin inline-block h-3 w-3 border-2 border-heritage-forest border-t-transparent rounded-full" />
                    ) : (
                      <Download size={13} />
                    )}
                    Export Manifest
                  </button>
                  ) : null}
                </div>

                {!canManageOrders ? (
                  <div
                    data-tailor-production-orders-banner="true"
                    className="rounded-xl border border-heritage-gold/30 bg-heritage-cream/50 px-4 py-2.5 text-xs text-heritage-green"
                  >
                    <span className="font-bold uppercase tracking-wider">Production Orders (Read-Only Tailor View):</span>{" "}
                    Click <span className="font-semibold">Tailor Sheet / Print PDF</span> on any order to inspect garments, measurements, fabric codes, and print workshop sheets.
                  </div>
                ) : null}

                <div className="bg-white border border-heritage-gold/15 rounded-2xl overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs font-sans">
                      <thead>
                        <tr className="bg-heritage-forest/20 border-b border-heritage-gold/15 text-heritage-green font-serif font-bold text-[10px] tracking-wider uppercase">
                          <th className="px-4 py-3">Tracking ID</th>
                          <th className="px-4 py-3">Customer</th>
                          <th className="px-4 py-3">Fabric</th>
                          <th className="px-4 py-3">Selected Design</th>
                          <th className="px-4 py-3">Outfit Type</th>
                          <th className="px-4 py-3">Garment Composition</th>
                          <th className="px-4 py-3">Order Type</th>
                          <th className="px-4 py-3">Payment Status</th>
                          <th className="px-4 py-3">Production Status</th>
                          <th className="px-4 py-3">Shipping Status</th>
                          <th className="px-4 py-3">Total Price</th>
                          <th className="px-4 py-3">Created Date</th>
                          <th className="px-4 py-3 text-right sticky right-0 z-10 bg-[#d5e0da] shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.1)]">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {filteredOrders.length === 0 ? (
                          <tr>
                            <td
                              colSpan={13}
                              className="px-4 py-8 text-center text-gray-400"
                            >
                              No active custom selections registered.
                            </td>
                          </tr>
                        ) : (
                          filteredOrders.map((o, index) => {
                            const v2History = presentFutureOrderV2History(o);
                            if (v2History.status === "valid") {
                              const history = v2History.value;
                              const parsedOrder = parsePersistedFutureOrderV2(
                                unwrapDocumentProjection(o),
                              );
                              const candidate =
                                parsedOrder.status === "valid"
                                  ? parsedOrder.value.masterOrder.cartItem.candidate
                                  : null;
                              const priceRecord =
                                futureOrderV2PersonalizedPricesByOrderId.get(history.orderId) ?? null;
                              const additionSettlement = candidate
                                ? presentPersonalizedAdditionSettlement(candidate, priceRecord)
                                : null;
                              const basePayment = futureOrderV2PaymentsByOrderId.get(history.orderId);
                              const totalPaidCents = reportedPaidTotalCents({
                                basePaymentCents: basePayment?.amountCents ?? null,
                                settlement: additionSettlement,
                              });
                              const totalLabel =
                                additionSettlement?.additionSettled && totalPaidCents !== null
                                  ? `€${(totalPaidCents / 100).toFixed(2)}`
                                  : history.exactTotalCents === null
                                    ? "Pending"
                                    : `€${(history.exactTotalCents / 100).toFixed(2)}`;
                              const savedScripts = (priceRecord?.lines ?? []).flatMap((line) => {
                                const script = contactScriptForPricedLine({
                                  customerName: history.customer.fullName,
                                  orderId: history.orderId,
                                  orderLink: buildPersonalizedPriceOrderLink(
                                    window.location.origin,
                                    history.orderId,
                                  ),
                                  line,
                                });
                                return script
                                  ? [{ occurrenceKey: line.occurrenceKey, ...script }]
                                  : [];
                              });
                              return (
                                <tr
                                  key={history.orderId}
                                  data-future-order-v2={history.orderId}
                                  className="hover:bg-heritage-forest/5 transition"
                                >
                                  <td className="px-4 py-3 font-mono font-bold text-heritage-green">
                                    {history.orderId}
                                  </td>
                                  <td className="px-4 py-3 space-y-0.5">
                                    <p className="font-semibold text-heritage-ink leading-tight">
                                      {history.customer.fullName}
                                    </p>
                                    <p className="text-[9px] text-gray-400 font-mono">
                                      {history.customer.email}
                                    </p>
                                  </td>
                                  <td className="px-4 py-3 text-[10px] text-gray-500">
                                    Submitted V2 snapshot
                                  </td>
                                  <td className="px-4 py-3" colSpan={3}>
                                    <div className="space-y-1.5" data-future-order-v2-occurrences>
                                      {history.tailoringMeasurements?.map((wearer) => (
                                        <div key={wearer.wearerId} data-tailoring-wearer={wearer.wearerId}>
                                          <p className="font-bold uppercase text-heritage-green">
                                            {wearer.displayName}
                                          </p>
                                          <p>Method: {wearer.methodLabel}</p>
                                          {wearer.methodNote && (
                                            <p data-tailoring-method-note>{wearer.methodNote}</p>
                                          )}
                                          {wearer.garments.map((garment) => (
                                            <p key={garment.garmentKey}>
                                              {garment.label}
                                              <span className="ml-1 font-mono text-gray-400">
                                                {garment.garmentKey}
                                              </span>
                                            </p>
                                          ))}
                                        </div>
                                      ))}
                                      {history.monogramLines.map((line) => (
                                        <p
                                          key={`${line.garmentKey}:${line.text}`}
                                          data-admin-v2-monogram-name={line.garmentKey}
                                          className="text-[10px] text-heritage-ink"
                                        >
                                          {line.garmentLabel}: Name Monogram “{line.text}”
                                          {line.placementLabel ? ` · ${line.placementLabel}` : ""}
                                        </p>
                                      ))}
                                      {history.occurrences.map((occurrence) => (
                                        <div
                                          key={`${occurrence.garmentKey}:${occurrence.occurrenceToken}`}
                                          data-future-order-v2-occurrence={occurrence.occurrenceToken}
                                          className="flex min-w-0 items-center gap-2 text-[10px]"
                                        >
                                          <span className="shrink-0 font-semibold text-heritage-ink">
                                            {occurrence.garmentLabel} →
                                          </span>
                                          {occurrence.style.kind === "catalogue" ? (
                                            <span className="min-w-0 text-heritage-green">
                                              {occurrence.style.image && (
                                                <img
                                                  src={occurrence.style.image}
                                                  alt=""
                                                  className="mr-1 inline-block h-4 w-4 rounded object-cover align-middle"
                                                />
                                              )}
                                              {occurrence.style.name}
                                              <span className="ml-1 text-gray-400">
                                                (submitted r{occurrence.style.evidence.publicRevision})
                                              </span>
                                            </span>
                                          ) : (
                                            <span className="min-w-0 text-heritage-green">
                                              Uploaded design: {occurrence.style.displayLabel}
                                            </span>
                                          )}
                                        </div>
                                      ))}
                                      {basePayment ? <AdminAiTryOnOrderImage orderId={history.orderId} /> : null}
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 text-xs">
                                    <span className="px-2 py-0.5 rounded-full font-semibold bg-gray-100 text-gray-600 text-[9px] uppercase tracking-wider">
                                      V2 submitted
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 text-[10px]">
                                    <FutureOrderV2AdminPaymentCell
                                      orderId={history.orderId}
                                      record={basePayment}
                                      settledAddition={
                                        additionSettlement?.additionSettled && totalPaidCents !== null
                                          ? {
                                              paidCents: additionSettlement.paidAdditionCents,
                                              references: additionSettlement.additionPaymentReferences,
                                              totalPaidCents,
                                            }
                                          : null
                                      }
                                    />
                                  </td>
                                  <td className="px-4 py-3 text-[10px] font-mono text-heritage-gold">
                                    {futureOrderV2WorkshopByOrderId.get(history.orderId)?.status || "Immutable snapshot"}
                                  </td>
                                  <td className="px-4 py-3 text-[10px] font-mono text-blue-600">
                                    {futureOrderV2WorkshopByOrderId.has(history.orderId)
                                      ? workshopDispatchLabel(
                                          futureOrderV2WorkshopByOrderId.get(history.orderId)!.dispatchStatus,
                                        )
                                      : formatAdminShippingStatus(history.shippingStatus)}
                                  </td>
                                  <td
                                    className="px-4 py-3 font-bold text-heritage-green"
                                    data-future-order-v2-total={history.orderId}
                                  >
                                    {totalLabel}
                                  </td>
                                  <td className="px-4 py-3 text-[10px] text-gray-400">
                                    {history.persistedAt}
                                  </td>
                                  <td className="px-4 py-3 text-right text-[10px] text-gray-400 sticky right-0 z-10 bg-white shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.08)]">
                                    {(() => {
                                      const pending = candidate
                                        ? listTailorPricablePersonalizedLines(candidate, priceRecord)
                                        : [];
                                      const paid = futureOrderV2PaymentsByOrderId.has(history.orderId);
                                      return (
                                        <div className="flex flex-col items-end gap-2">
                                          {parsedOrder.status === "valid" && (
                                            <button
                                              type="button"
                                              data-admin-v2-tailor-sheet={history.orderId}
                                              onClick={() =>
                                                setOverviewOrderState({
                                                  order: parsedOrder.value,
                                                  audience: "tailor",
                                                })
                                              }
                                              className="inline-flex items-center gap-1 rounded-lg border border-heritage-green/35 bg-heritage-cream/60 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-heritage-green transition hover:bg-heritage-green hover:text-white cursor-pointer"
                                            >
                                              <Printer size={11} aria-hidden="true" />
                                              Tailor Sheet / Print PDF
                                            </button>
                                          )}
                                          {canManageOrders && pending.length > 0 && candidate && (
                                            <>
                                            <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-800">
                                              {personalizedAdditionOpsStatusLabel(
                                                priceRecord?.lines.find(
                                                  (line) => line.occurrenceKey === pending[0].occurrenceKey,
                                                )?.status ?? "evaluation_pending",
                                              )}
                                            </p>
                                            <button
                                              type="button"
                                              data-admin-v2-personalized-price={history.orderId}
                                              onClick={() => {
                                                const first = pending[0];
                                                const priced = priceRecord?.lines.find(
                                                  (line) => line.occurrenceKey === first.occurrenceKey,
                                                );
                                                const savedScript = priced
                                                  ? contactScriptForPricedLine({
                                                      customerName: history.customer.fullName,
                                                      orderId: history.orderId,
                                                      orderLink: buildPersonalizedPriceOrderLink(
                                                        window.location.origin,
                                                        history.orderId,
                                                      ),
                                                      line: priced,
                                                    })
                                                  : null;
                                                setIsNewRecord(false);
                                                setEditingItem({
                                                  orderId: history.orderId,
                                                  ownerUid: history.customer.ownerUid,
                                                  customerEmail: history.customer.email,
                                                  customerName: history.customer.fullName,
                                                  occurrenceKey: first.occurrenceKey,
                                                  requirementText: first.requirementText,
                                                  amountEuros:
                                                    priced?.amountCents != null
                                                      ? (priced.amountCents / 100).toFixed(2)
                                                      : "",
                                                  tailorNote: priced?.tailorNote ?? "",
                                                  contactMessage: savedScript?.message ?? "",
                                                  contactFollowUp: savedScript?.followUp ?? "",
                                                  seeds: listPersonalizedEvaluationSeeds(candidate),
                                                });
                                                setEditingType("v2-personalized-price");
                                              }}
                                              className="rounded-lg border border-heritage-gold/40 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-heritage-green hover:bg-heritage-green hover:text-white"
                                            >
                                              Price addition
                                            </button>
                                            </>
                                          )}
                                          {canManageOrders && paid ? (
                                            <button
                                              type="button"
                                              data-admin-v2-workshop-progress={history.orderId}
                                              onClick={() => {
                                                const progress = futureOrderV2WorkshopByOrderId.get(history.orderId);
                                                setIsNewRecord(false);
                                                setEditingItem({
                                                  orderId: history.orderId,
                                                  ownerUid: history.customer.ownerUid,
                                                  currentStage: progress?.currentStage || 1,
                                                  estimatedDeliveryDate: progress?.estimatedDeliveryDate || "",
                                                  dispatchStatus: progress?.dispatchStatus || "not_dispatched",
                                                });
                                                setEditingType("v2-workshop");
                                              }}
                                              className="rounded-lg border border-heritage-green/30 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-heritage-green hover:bg-heritage-green hover:text-white"
                                            >
                                              Update progress
                                            </button>
                                          ) : pending.length === 0 && parsedOrder.status !== "valid" ? (
                                            "Read-only"
                                          ) : null}
                                          {canManageOrders && savedScripts.map((line) => (
                                            <details
                                              key={line.occurrenceKey}
                                              data-admin-v2-saved-contact-script={history.orderId}
                                              className="w-64 text-left"
                                            >
                                              <summary className="cursor-pointer text-[10px] font-bold uppercase tracking-wider text-heritage-green">
                                                Contact script
                                              </summary>
                                              <PersonalizedAdditionContactScript
                                                customerName={history.customer.fullName}
                                                message={line.message}
                                                followUp={line.followUp}
                                              />
                                            </details>
                                          ))}
                                        </div>
                                      );
                                    })()}
                                  </td>
                                </tr>
                              );
                            }
                            if (v2History.status === "invalid_history") {
                              return (
                                <tr key={`invalid-v2-${String((o as unknown as { orderId?: unknown }).orderId || "unknown")}`}>
                                  <td colSpan={13} className="px-4 py-3 text-xs text-red-700">
                                    Invalid V2 historical order record. No legacy fallback was applied.
                                  </td>
                                </tr>
                              );
                            }
                            const row = presentLegacyMasterOrderRow(o);
                            return (
                            <tr
                              key={row.canMutate ? row.trackingId : `legacy-${index}`}
                              className="hover:bg-heritage-forest/5 transition"
                            >
                              <td className="px-4 py-3 font-mono font-bold text-heritage-green">
                                {row.trackingId}
                              </td>
                              <td className="px-4 py-3 space-y-0.5">
                                <p className="font-semibold text-heritage-ink leading-tight">
                                  {row.customerName}
                                </p>
                                <p className="text-[9px] text-gray-400 font-mono">
                                  {row.customerEmail}
                                </p>
                              </td>
                              <td className="px-4 py-3 space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className="h-2 w-2 rounded-full border border-gray-300"
                                    style={{
                                      backgroundColor: row.fabricColor,
                                    }}
                                  />
                                  <span className="text-[9px] text-gray-500 font-mono">
                                    {row.fabricName}{row.fabricCode ? ` (${row.fabricCode})` : ""}
                                  </span>
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <span className="inline-block px-1.5 py-0.5 bg-heritage-forest/5 text-heritage-green rounded font-semibold text-[10px]">
                                  {row.styleName}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-xs text-gray-600">
                                {row.outfitType}
                              </td>
                              <td className="px-4 py-3 text-xs text-gray-600">
                                {row.composition}
                              </td>
                              <td className="px-4 py-3 text-xs">
                                <span className="px-2 py-0.5 rounded-full font-semibold bg-gray-100 text-gray-600 text-[9px] uppercase tracking-wider">
                                  {row.batchType}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-[10px] font-mono">
                                {row.paymentLabel}
                              </td>
                              <td className="px-4 py-3 text-[10px] font-mono text-heritage-gold">
                                Stage {row.stage}
                              </td>
                              <td className="px-4 py-3 text-[10px] font-mono text-blue-600">
                                {row.status}
                              </td>
                              <td className="px-4 py-3 font-bold text-heritage-green">
                                €{row.totalLabel}
                              </td>
                              <td className="px-4 py-3 text-[10px] text-gray-400">
                                {row.date}
                              </td>
                              <td className="px-4 py-3 text-right sticky right-0 z-10 bg-white shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.08)]">
                                {canManageOrders ? (
                                <div className="flex gap-2 justify-end">
                                  <button
                                    onClick={() => {
                                      setIsNewRecord(false);
                                      setEditingItem(ensureLegacyOrderEditorShape(o));
                                      setEditingType("order");
                                    }}
                                    className="p-1.5 bg-gray-50 hover:bg-heritage-green/10 text-heritage-green rounded transition"
                                    title="Edit order"
                                  >
                                    <Edit2 size={12} />
                                  </button>
                                  {row.canMutate && (
                                    <button
                                      onClick={() =>
                                        handleDeleteOrder(row.trackingId)
                                      }
                                      className="p-1.5 bg-gray-50 hover:bg-red-50 text-red-600 rounded transition"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  )}
                                </div>
                                ) : (
                                  <span className="text-[10px] text-gray-400">Read-only</span>
                                )}
                              </td>
                            </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "showpieces" && (
              <div className="space-y-6 text-left">
                <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
                  <div className="relative w-full sm:w-80">
                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-heritage-beige">
                      <Search size={14} />
                    </span>
                    <input
                      type="text"
                      placeholder="Search showpieces by title, tag, style..."
                      value={showpieceSearch}
                      onChange={(e) => setShowpieceSearch(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 border border-heritage-gold/20 rounded-xl text-xs"
                    />
                  </div>
                  <button
                    onClick={() => {
                      setIsNewRecord(true);
                      setEditingItem({
                        id: `item-${Date.now().toString().slice(-4)}`,
                        title: "",
                        category: "male",
                        styleId: styles[0]?.id || "royal-senator",
                        fabricCode: fabrics[0]?.code || "ODG-001",
                        styleName: styles[0]?.name || "Royal Senator",
                        fabricName: fabrics[0]?.name || "Royal Emerald Cotton",
                        colorHex: fabrics[0]?.colorHex || "#0D3E26",
                        description: "",
                        tag: "New",
                      });
                      setEditingType("showpiece");
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 bg-heritage-green text-heritage-gold text-xs font-bold rounded-xl border border-heritage-gold/20 shadow-sm cursor-pointer select-none uppercase tracking-wider shrink-0"
                  >
                    <Plus size={13} /> Add Gallery Showpiece
                  </button>
                </div>

                <div className="bg-white border border-heritage-gold/15 rounded-2xl overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs font-sans">
                      <thead>
                        <tr className="bg-heritage-forest/20 border-b border-heritage-gold/15 text-heritage-green font-serif font-bold text-[10px] tracking-wider uppercase">
                          <th className="px-4 py-3">Showpiece ID</th>
                          <th className="px-4 py-3">Title &amp; Highlight</th>
                          <th className="px-4 py-3">Category</th>
                          <th className="px-4 py-3">Style Class Link (FK)</th>
                          <th className="px-4 py-3">Fabric Sourcing (FK)</th>
                          <th className="px-4 py-3">Aesthetic Swatch</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {showpieces.filter(
                          (s) =>
                            s.title
                              .toLowerCase()
                              .includes(showpieceSearch.toLowerCase()) ||
                            s.tag
                              .toLowerCase()
                              .includes(showpieceSearch.toLowerCase()) ||
                            s.description
                              .toLowerCase()
                              .includes(showpieceSearch.toLowerCase()) ||
                            s.styleName
                              .toLowerCase()
                              .includes(showpieceSearch.toLowerCase()) ||
                            s.fabricName
                              .toLowerCase()
                              .includes(showpieceSearch.toLowerCase()),
                        ).length === 0 ? (
                          <tr>
                            <td
                              colSpan={7}
                              className="px-4 py-8 text-center text-gray-400"
                            >
                              No matching showpiece combinations found.
                            </td>
                          </tr>
                        ) : (
                          showpieces
                            .filter(
                              (s) =>
                                s.title
                                  .toLowerCase()
                                  .includes(showpieceSearch.toLowerCase()) ||
                                s.tag
                                  .toLowerCase()
                                  .includes(showpieceSearch.toLowerCase()) ||
                                s.description
                                  .toLowerCase()
                                  .includes(showpieceSearch.toLowerCase()) ||
                                s.styleName
                                  .toLowerCase()
                                  .includes(showpieceSearch.toLowerCase()) ||
                                s.fabricName
                                  .toLowerCase()
                                  .includes(showpieceSearch.toLowerCase()),
                            )
                            .map((s) => (
                              <tr
                                key={s.id}
                                className="hover:bg-heritage-forest/5 transition"
                              >
                                <td className="px-4 py-3 font-mono font-bold text-heritage-green">
                                  {s.id}
                                </td>
                                <td className="px-4 py-3 space-y-1">
                                  <p className="font-semibold text-heritage-ink leading-tight">
                                    {s.title}
                                  </p>
                                  <p className="text-[10px] text-gray-500 leading-snug">
                                    {s.description}
                                  </p>
                                  {s.tag && (
                                    <span className="inline-block px-2 py-0.5 bg-heritage-gold/10 text-heritage-gold border border-heritage-gold/25 rounded-md font-bold text-[9px] uppercase tracking-wider">
                                      {s.tag}
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-3 capitalize font-semibold text-heritage-ink">
                                  {(() => {
                                      let bNum = 0;
                                      const cat = s.category as string;
                                      if (cat === "male") bNum = 1;
                                      else if (cat === "female") bNum = 2;
                                      else if (cat === "fabric") bNum = 3;
                                      else if (cat === "group4") bNum = 4;
                                      else if (cat === "group5") bNum = 5;
                                      else if (cat.startsWith("group")) bNum = parseInt(cat.replace("group", ""));
                                      
                                      if (bNum > 0) {
                                        const b = batches.find(x => x.batchNumber === bNum);
                                        if (b) return `Group ${b.batchNumber} - ${b.name}`;
                                        return `Group ${bNum}`;
                                      }
                                      return cat;
                                    })()}
                                </td>
                                <td className="px-4 py-3">
                                  <span className="inline-block px-2 py-0.5 bg-heritage-forest/5 text-heritage-green rounded font-semibold text-[10px]">
                                    👔 {s.styleName} ({s.styleId})
                                  </span>
                                </td>
                                <td className="px-4 py-3 font-mono font-semibold text-gray-500">
                                  {s.fabricName} ({s.fabricCode})
                                </td>
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className="h-4 w-4 rounded-full border border-gray-300 shadow-sm"
                                      style={{ backgroundColor: s.colorHex }}
                                    />
                                    <span className="font-mono text-[9px] text-gray-400 select-all">
                                      {s.colorHex}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-right">
                                  <div className="flex gap-2 justify-end">
                                    <button
                                      onClick={() => {
                                        setIsNewRecord(false);
                                        setEditingItem(s);
                                        setEditingType("showpiece");
                                      }}
                                      className="p-1.5 bg-gray-50 hover:bg-heritage-green/10 text-heritage-green rounded transition"
                                    >
                                      <Edit2 size={12} />
                                    </button>
                                    <button
                                      onClick={() =>
                                        handleDeleteShowpiece(s.id)
                                      }
                                      className="p-1.5 bg-gray-50 hover:bg-red-50 text-red-600 rounded transition"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "photos" && (
              <div className="space-y-6 text-left">
                {/* Cohorts Management Panel */}
                <div className="bg-white border border-heritage-gold/20 rounded-2xl p-6 shadow-sm mb-8">
                  <h3 className="font-serif font-bold text-lg text-heritage-green mb-4 flex items-center gap-2">
                    <Users size={18} /> Cohorts & Groups Management
                  </h3>
                  <p className="text-xs text-gray-500 mb-4">
                    Define the groups/cohorts (e.g. Sample from Group 1, Cohort
                    2026) that organize community gallery photos.
                  </p>

                  <div className="flex gap-4">
                    <div className="flex-1">
                      <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 flex items-center justify-between">
                        <div>
                          <h4 className="font-bold text-heritage-green text-sm">
                            Sample from Group 1
                          </h4>
                          <p className="text-[10px] text-gray-500">
                            Currently active in gallery
                          </p>
                        </div>
                        <button className="text-[10px] bg-white border border-gray-200 px-3 py-1 rounded-lg font-bold hover:bg-gray-50">
                          Manage
                        </button>
                      </div>
                    </div>
                    <div className="flex-1">
                      <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 flex items-center justify-between">
                        <div>
                          <h4 className="font-bold text-heritage-green text-sm">
                            Sample from Group 2
                          </h4>
                          <p className="text-[10px] text-gray-500">
                            Currently active in gallery
                          </p>
                        </div>
                        <button className="text-[10px] bg-white border border-gray-200 px-3 py-1 rounded-lg font-bold hover:bg-gray-50">
                          Manage
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-center border-2 border-dashed border-gray-200 rounded-xl p-4 flex-1 cursor-pointer hover:bg-gray-50 transition">
                      <span className="text-xs font-bold text-gray-400 flex items-center gap-1">
                        <Plus size={14} /> Add New Group
                      </span>
                    </div>
                  </div>
                </div>

                <h3 className="font-serif font-bold text-lg text-heritage-green flex items-center gap-2 mb-2">
                  <Image size={18} /> Community Gallery Photos
                </h3>

                <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
                  <div className="relative w-full sm:w-80">
                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-heritage-beige">
                      <Search size={14} />
                    </span>
                    <input
                      type="text"
                      placeholder="Search community gallery photos..."
                      value={photoSearch}
                      onChange={(e) => setPhotoSearch(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 border border-heritage-gold/20 rounded-xl text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-gray-500 font-medium">
                      Capacity: {communityPhotos.length} / 20 photos
                    </span>
                    <button
                      onClick={() => {
                        if (communityPhotos.length >= 20) {
                          alert(
                            "Maximum capacity reached! The community photo gallery has a strict limit of 20 photos. Please delete some photos before adding new ones.",
                          );
                          return;
                        }
                        setIsNewRecord(true);
                        setEditingItem({
                          id: `photo-${Date.now().toString().slice(-4)}`,
                          url: "",
                          caption: "",
                          cohortName: batches.length > 0 ? `Group ${batches[0].batchNumber} - ${batches[0].name}` : "",
                          deliveryYear: new Date().getFullYear(),
                          featured: true,
                          status: "active",
                          displayOrder: communityPhotos.length + 1,
                        });
                        setEditingType("photo");
                      }}
                      className="flex items-center gap-1.5 px-4 py-2 bg-heritage-green text-heritage-gold text-xs font-bold rounded-xl border border-heritage-gold/20 shadow-sm cursor-pointer select-none uppercase tracking-wider shrink-0 transition hover:bg-heritage-forest"
                    >
                      <Plus size={13} /> Add Gallery Photo
                    </button>
                  </div>
                </div>

                <div className="bg-white border border-heritage-gold/15 rounded-2xl overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs font-sans">
                      <thead>
                        <tr className="bg-heritage-forest/20 border-b border-heritage-gold/15 text-heritage-green font-serif font-bold text-[10px] tracking-wider uppercase">
                          <th className="px-4 py-3 w-24">Preview</th>
                          <th className="px-4 py-3">Photo ID</th>
                          <th className="px-4 py-3">Caption</th>
                          <th className="px-4 py-3">Cohort Info</th>
                          <th className="px-4 py-3">Display Order</th>
                          <th className="px-4 py-3">Gallery Status</th>
                          <th className="px-4 py-3">Featured</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {filteredPhotos.length === 0 ? (
                          <tr>
                            <td
                              colSpan={8}
                              className="px-4 py-8 text-center text-gray-400"
                            >
                              No community gallery photos found.
                            </td>
                          </tr>
                        ) : (
                          [...filteredPhotos]
                            .sort(
                              (a, b) =>
                                (a.displayOrder || 0) - (b.displayOrder || 0),
                            )
                            .map((p) => (
                              <tr
                                key={p.id}
                                className="hover:bg-heritage-forest/5 transition"
                              >
                                <td className="px-4 py-3">
                                  <div className="h-12 w-12 rounded-lg border border-heritage-gold/15 overflow-hidden bg-gray-50 flex items-center justify-center">
                                    {p.url ? (
                                      <img
                                        loading="lazy"
                                        src={p.url}
                                        alt={p.caption}
                                        className="h-full w-full object-cover"
                                        referrerPolicy="no-referrer"
                                      />
                                    ) : (
                                      <Image
                                        size={16}
                                        className="text-gray-300"
                                      />
                                    )}
                                  </div>
                                </td>
                                <td className="px-4 py-3 font-mono font-bold text-heritage-green">
                                  {p.id}
                                </td>
                                <td className="px-4 py-3 max-w-xs">
                                  <p
                                    className="text-heritage-ink font-medium leading-tight line-clamp-2"
                                    title={p.caption}
                                  >
                                    {p.caption}
                                  </p>
                                </td>
                                <td className="px-4 py-3 space-y-0.5">
                                  <p className="font-semibold text-heritage-ink leading-tight">
                                    {p.cohortName}
                                  </p>
                                  <p className="text-[9px] text-gray-400 font-mono">
                                    Delivered: {p.deliveryYear}
                                  </p>
                                </td>
                                <td className="px-4 py-3 font-mono font-semibold text-gray-500">
                                  {p.displayOrder || 0}
                                </td>
                                <td className="px-4 py-3">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold ${
                                      p.status === "active"
                                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                        : "bg-gray-50 text-gray-400 border border-gray-200"
                                    }`}
                                  >
                                    {p.status === "active"
                                      ? "● Active"
                                      : "○ Inactive"}
                                  </span>
                                </td>
                                <td className="px-4 py-3">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold ${
                                      p.featured
                                        ? "bg-heritage-gold/10 text-heritage-gold border border-heritage-gold/25"
                                        : "bg-gray-50 text-gray-400 border border-gray-200"
                                    }`}
                                  >
                                    {p.featured ? "Yes" : "No"}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-right">
                                  <div className="flex gap-2 justify-end">
                                    <div className="flex flex-col gap-0.5">
                                      <button
                                        disabled={p.displayOrder === 1}
                                        onClick={() => {
                                          if (setCommunityPhotos) {
                                            setCommunityPhotos((prev) => {
                                              const currentIdx = prev.findIndex(
                                                (item) => item.id === p.id,
                                              );
                                              if (currentIdx <= 0) return prev;
                                              const updated = [...prev];
                                              const tempOrder =
                                                updated[currentIdx]
                                                  .displayOrder || 1;
                                              updated[currentIdx].displayOrder =
                                                updated[currentIdx - 1]
                                                  .displayOrder || 1;
                                              updated[
                                                currentIdx - 1
                                              ].displayOrder = tempOrder;
                                              return updated;
                                            });
                                            triggerStatus(
                                              "Adjusted display order!",
                                            );
                                          }
                                        }}
                                        className="p-0.5 text-[9px] font-mono hover:text-heritage-gold transition disabled:opacity-30 cursor-pointer"
                                        title="Move Up"
                                      >
                                        ▲
                                      </button>
                                      <button
                                        disabled={
                                          p.displayOrder ===
                                          communityPhotos.length
                                        }
                                        onClick={() => {
                                          if (setCommunityPhotos) {
                                            setCommunityPhotos((prev) => {
                                              const currentIdx = prev.findIndex(
                                                (item) => item.id === p.id,
                                              );
                                              if (
                                                currentIdx === -1 ||
                                                currentIdx >= prev.length - 1
                                              )
                                                return prev;
                                              const updated = [...prev];
                                              const tempOrder =
                                                updated[currentIdx]
                                                  .displayOrder || 1;
                                              updated[currentIdx].displayOrder =
                                                updated[currentIdx + 1]
                                                  .displayOrder || 1;
                                              updated[
                                                currentIdx + 1
                                              ].displayOrder = tempOrder;
                                              return updated;
                                            });
                                            triggerStatus(
                                              "Adjusted display order!",
                                            );
                                          }
                                        }}
                                        className="p-0.5 text-[9px] font-mono hover:text-heritage-gold transition disabled:opacity-30 cursor-pointer"
                                        title="Move Down"
                                      >
                                        ▼
                                      </button>
                                    </div>

                                    <button
                                      onClick={() => {
                                        setIsNewRecord(false);
                                        setEditingItem(p);
                                        setEditingType("photo");
                                      }}
                                      className="p-1.5 bg-gray-50 hover:bg-heritage-green/10 text-heritage-green rounded transition"
                                      title="Edit Photo Details"
                                    >
                                      <Edit2 size={12} />
                                    </button>
                                    <button
                                      onClick={() => handleDeletePhoto(p.id)}
                                      className="p-1.5 bg-gray-50 hover:bg-red-50 text-red-600 rounded transition"
                                      title="Delete Photo"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "reviews" &&
              AuthorizationEngine.canManageGallery(currentUser) && (
                <AdminReviewsPanel />
              )}

            {activeTab === "feedback" &&
              AuthorizationEngine.canViewReports(currentUser) && (
                <AdminSiteFeedbackPanel />
              )}

            {activeTab === "settings" && (
              <div className="space-y-6 text-left">
                <AdminAiTryOnReset key={currentUser?.email || "signed-out"} />
                <AdminAiTryOnUsage key={`usage-${currentUser?.email || "signed-out"}`} />
                {/* Settings Sub-Tab Navigation */}
                <div className="flex border-b border-heritage-gold/25 gap-2 pb-1">
                  <button
                    type="button"
                    onClick={() => setSettingsSubTab("rules")}
                    className={`px-4 py-2 text-xs font-bold uppercase tracking-widest transition-all rounded-t-xl select-none cursor-pointer flex items-center gap-1.5 ${
                      settingsSubTab === "rules"
                        ? "bg-heritage-green text-heritage-gold border-t border-x border-heritage-gold/30 shadow-xs"
                        : "text-heritage-beige hover:text-heritage-gold hover:bg-heritage-forest/30"
                    }`}
                  >
                    <Sliders size={12} />
                    <span>⚙️ Central Business Rules</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettingsSubTab("discounts")}
                    className={`px-4 py-2 text-xs font-bold uppercase tracking-widest transition-all rounded-t-xl select-none cursor-pointer flex items-center gap-1.5 ${
                      settingsSubTab === "discounts"
                        ? "bg-heritage-green text-heritage-gold border-t border-x border-heritage-gold/30 shadow-xs"
                        : "text-heritage-beige hover:text-heritage-gold hover:bg-heritage-forest/30"
                    }`}
                  >
                    <Tag size={12} />
                    <span>🏷️ Discount Management</span>
                    <span className="bg-heritage-gold/25 text-heritage-gold text-[8px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider">
                      Planning Only
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettingsSubTab("pricing_engine")}
                    className={`px-4 py-2 text-xs font-bold uppercase tracking-widest transition-all rounded-t-xl select-none cursor-pointer flex items-center gap-1.5 ${
                      settingsSubTab === "pricing_engine"
                        ? "bg-heritage-green text-heritage-gold border-t border-x border-heritage-gold/30 shadow-xs"
                        : "text-heritage-beige hover:text-heritage-gold hover:bg-heritage-forest/30"
                    }`}
                  >
                    <Tag size={12} />
                    <span>💰 Pricing Engine</span>
                  </button>
                </div>

                {settingsSubTab === "rules" && (
                  <div className="bg-white border border-heritage-gold/20 rounded-2xl p-6 shadow-sm">
                    <div className="flex justify-between items-center mb-6">
                      <div>
                        <h3 className="font-serif font-bold text-xl text-heritage-green">
                          Central Business Rules
                        </h3>
                        <p className="text-xs text-gray-500 mt-1">
                          Configure global application variables. Changes
                          propagate instantly across all modules.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          triggerStatus("Settings saved successfully")
                        }
                        className="bg-heritage-green text-heritage-gold hover:bg-heritage-forest px-6 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors shadow-sm"
                      >
                        Save Configuration
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      {/* Batch Settings */}
                      <div className="space-y-4">
                        <h4 className="font-bold text-sm text-heritage-green border-b border-gray-100 pb-2 flex items-center gap-2">
                          <Layers2 size={14} className="text-heritage-gold" />{" "}
                          Batch & Capacity Settings
                        </h4>
                        <div className="space-y-3">
                          <div className="flex justify-between items-center">
                            <label className="text-xs text-gray-600 font-medium">
                              Minimum Garments Per Batch
                            </label>
                            <div className="text-right">
                              <strong className="block text-xs font-mono text-heritage-green">
                                {BATCH_MINIMUM_GARMENTS}
                              </strong>
                              <span className="block text-[9px] text-gray-400">
                                Flat-rate dispatch policy
                              </span>
                            </div>
                          </div>
                          <div className="flex justify-between items-center">
                            <label className="text-xs text-gray-600 font-medium">
                              Maximum Garments Per Batch
                            </label>
                            <input
                              type="number"
                              value={
                                businessSettings.batchSettings
                                  .maxGarmentsPerBatch
                              }
                              onChange={(e) =>
                                setBusinessSettings((prev) => ({
                                  ...prev,
                                  batchSettings: {
                                    ...prev.batchSettings,
                                    maxGarmentsPerBatch:
                                      parseInt(e.target.value) || 0,
                                  },
                                }))
                              }
                              className="w-24 px-2 py-1 text-right border border-gray-200 rounded text-xs focus:outline-none focus:border-heritage-gold"
                            />
                          </div>
                          <div className="flex justify-between items-center">
                            <label className="text-xs text-gray-600 font-medium">
                              Minimum Participants Required
                            </label>
                            <input
                              type="number"
                              value={
                                businessSettings.batchSettings
                                  .minParticipantsRequired
                              }
                              onChange={(e) =>
                                setBusinessSettings((prev) => ({
                                  ...prev,
                                  batchSettings: {
                                    ...prev.batchSettings,
                                    minParticipantsRequired:
                                      parseInt(e.target.value) || 0,
                                  },
                                }))
                              }
                              className="w-24 px-2 py-1 text-right border border-gray-200 rounded text-xs focus:outline-none focus:border-heritage-gold"
                            />
                          </div>
                          <div className="flex justify-between items-center">
                            <label className="text-xs text-gray-600 font-medium">
                              Default Community Batch Size
                            </label>
                            <input
                              type="number"
                              value={
                                businessSettings.batchSettings
                                  .defaultCommunityBatchSize
                              }
                              onChange={(e) =>
                                setBusinessSettings((prev) => ({
                                  ...prev,
                                  batchSettings: {
                                    ...prev.batchSettings,
                                    defaultCommunityBatchSize:
                                      parseInt(e.target.value) || 0,
                                  },
                                }))
                              }
                              className="w-24 px-2 py-1 text-right border border-gray-200 rounded text-xs focus:outline-none focus:border-heritage-gold"
                            />
                          </div>
                          <div className="flex justify-between items-center pt-2">
                            <label className="text-xs text-gray-600 font-medium">
                              Auto-manage Batch Status Rules
                            </label>
                            <label className="relative inline-flex items-center cursor-pointer">
                              <input
                                type="checkbox"
                                checked={
                                  businessSettings.batchSettings
                                    .automaticBatchStatusRules
                                }
                                onChange={(e) =>
                                  setBusinessSettings((prev) => ({
                                    ...prev,
                                    batchSettings: {
                                      ...prev.batchSettings,
                                      automaticBatchStatusRules:
                                        e.target.checked,
                                    },
                                  }))
                                }
                                className="sr-only peer"
                              />
                              <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-heritage-green"></div>
                            </label>
                          </div>
                        </div>
                      </div>

                      {/* Shipping Settings */}
                      <div className="space-y-4">
                        <h4 className="font-bold text-sm text-heritage-green border-b border-gray-100 pb-2 flex items-center gap-2">
                          <span className="text-heritage-gold">✈️</span>{" "}
                          Shipping & Fulfillment Rates
                        </h4>
                        <div className="space-y-3">
                          <div className="flex justify-between items-center">
                            <label className="text-xs text-gray-600 font-medium">
                              Flat Batch Shipping per Garment (
                              {PRICING_CURRENCY})
                            </label>
                            <div className="text-right">
                              <strong className="block text-xs font-mono text-heritage-green">
                                {PRICING_CURRENCY_SYMBOL}
                                {BATCH_FLAT_RATE_EUR_PER_GARMENT.toFixed(2)}
                              </strong>
                              <span className="block text-[9px] text-gray-400">
                                Community + personalized
                              </span>
                            </div>
                          </div>
                          <div className="flex justify-between items-center">
                            <label className="text-xs text-gray-600 font-medium">
                              Individual Order Shipping (
                              {PRICING_CURRENCY}) — not used for checkout
                            </label>
                            <input
                              type="number"
                              value={
                                businessSettings.shippingSettings
                                  .individualOrderShippingRate
                              }
                              onChange={(e) =>
                                setBusinessSettings((prev) => ({
                                  ...prev,
                                  shippingSettings: {
                                    ...prev.shippingSettings,
                                    individualOrderShippingRate:
                                      parseFloat(e.target.value) || 0,
                                  },
                                }))
                              }
                              className="w-24 px-2 py-1 text-right border border-gray-200 rounded text-xs focus:outline-none focus:border-heritage-gold"
                            />
                          </div>
                          <p className="text-[10px] leading-relaxed text-gray-500">
                            Batch dispatch requires at least{" "}
                            {BATCH_MINIMUM_GARMENTS} confirmed garments. Large
                            batches may be split across shipments at the same
                            per-garment rate.
                          </p>
                          <div className="flex justify-between items-center">
                            <label className="text-xs text-gray-600 font-medium">
                              International Delivery Surcharge
                            </label>
                            <input
                              type="number"
                              value={
                                businessSettings.shippingSettings
                                  .internationalDeliverySurcharge
                              }
                              onChange={(e) =>
                                setBusinessSettings((prev) => ({
                                  ...prev,
                                  shippingSettings: {
                                    ...prev.shippingSettings,
                                    internationalDeliverySurcharge:
                                      parseFloat(e.target.value) || 0,
                                  },
                                }))
                              }
                              className="w-24 px-2 py-1 text-right border border-gray-200 rounded text-xs focus:outline-none focus:border-heritage-gold"
                            />
                          </div>
                          <div className="flex justify-between items-center">
                            <label className="text-xs text-gray-600 font-medium">
                              Express Delivery Surcharge
                            </label>
                            <input
                              type="number"
                              value={
                                businessSettings.shippingSettings
                                  .expressDeliverySurcharge
                              }
                              onChange={(e) =>
                                setBusinessSettings((prev) => ({
                                  ...prev,
                                  shippingSettings: {
                                    ...prev.shippingSettings,
                                    expressDeliverySurcharge:
                                      parseFloat(e.target.value) || 0,
                                  },
                                }))
                              }
                              className="w-24 px-2 py-1 text-right border border-gray-200 rounded text-xs focus:outline-none focus:border-heritage-gold"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Pricing Rules */}
                      <div className="space-y-4">
                        <h4 className="font-bold text-sm text-heritage-green border-b border-gray-100 pb-2 flex items-center gap-2">
                          <span className="text-heritage-gold">€</span>{" "}
                          Financial & Pricing Rules
                        </h4>
                        <div className="space-y-3">
                          <div className="flex justify-between items-center">
                            <label className="text-xs text-gray-600 font-medium">
                              Required Deposit Percentage (%)
                            </label>
                            <input
                              type="number"
                              value={
                                businessSettings.pricingSettings
                                  .depositPercentage
                              }
                              onChange={(e) =>
                                setBusinessSettings((prev) => ({
                                  ...prev,
                                  pricingSettings: {
                                    ...prev.pricingSettings,
                                    depositPercentage:
                                      clampDepositPercentage(
                                        Number(e.target.value),
                                      ),
                                  },
                                }))
                              }
                              className="w-24 px-2 py-1 text-right border border-gray-200 rounded text-xs focus:outline-none focus:border-heritage-gold"
                            />
                          </div>
                          <div className="flex justify-between items-center">
                            <label className="text-xs text-gray-600 font-medium">
                              Balance Percentage (%)
                            </label>
                            <input
                              type="number"
                              disabled
                              value={
                                100 -
                                clampDepositPercentage(
                                  businessSettings.pricingSettings
                                    .depositPercentage,
                                )
                              }
                              className="w-24 px-2 py-1 text-right border border-gray-100 bg-gray-50 text-gray-400 rounded text-xs cursor-not-allowed"
                            />
                          </div>
                          <div className="flex justify-between items-center">
                            <label className="text-xs text-gray-600 font-medium">
                              Primary Currency
                            </label>
                            <input
                              type="text"
                              readOnly
                              value={`${PRICING_CURRENCY} (${PRICING_CURRENCY_SYMBOL})`}
                              className="w-24 px-2 py-1 border border-gray-100 bg-gray-50 text-gray-500 rounded text-xs text-right cursor-not-allowed"
                            />
                          </div>
                          <div className="flex justify-between items-center">
                            <label className="text-xs text-gray-600 font-medium">
                              VAT / Tax Rate (%)
                            </label>
                            <input
                              type="number"
                              value={
                                businessSettings.pricingSettings
                                  .vatTaxPercentage
                              }
                              onChange={(e) =>
                                setBusinessSettings((prev) => ({
                                  ...prev,
                                  pricingSettings: {
                                    ...prev.pricingSettings,
                                    vatTaxPercentage:
                                      parseFloat(e.target.value) || 0,
                                  },
                                }))
                              }
                              className="w-24 px-2 py-1 text-right border border-gray-200 rounded text-xs focus:outline-none focus:border-heritage-gold"
                            />
                          </div>
                          <div className="flex justify-between items-center pt-2">
                            <label className="text-xs text-gray-600 font-medium">
                              Enable Global Discount Engine
                            </label>
                            <label className="relative inline-flex items-center cursor-pointer">
                              <input
                                type="checkbox"
                                checked={
                                  businessSettings.pricingSettings
                                    .discountRulesEnabled
                                }
                                onChange={(e) =>
                                  setBusinessSettings((prev) => ({
                                    ...prev,
                                    pricingSettings: {
                                      ...prev.pricingSettings,
                                      discountRulesEnabled: e.target.checked,
                                    },
                                  }))
                                }
                                className="sr-only peer"
                              />
                              <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-heritage-green"></div>
                            </label>
                          </div>
                        </div>
                      </div>

                      {/* Production Settings */}
                      <div className="space-y-4">
                        <h4 className="font-bold text-sm text-heritage-green border-b border-gray-100 pb-2 flex items-center gap-2">
                          <span className="text-heritage-gold">🧵</span>{" "}
                          Production Timelines
                        </h4>
                        <div className="space-y-3">
                          <div className="flex justify-between items-center">
                            <label className="text-xs text-gray-600 font-medium">
                              Production Start Threshold (%)
                            </label>
                            <input
                              type="number"
                              value={
                                businessSettings.productionSettings
                                  .productionStartThresholdPercentage
                              }
                              onChange={(e) =>
                                setBusinessSettings((prev) => ({
                                  ...prev,
                                  productionSettings: {
                                    ...prev.productionSettings,
                                    productionStartThresholdPercentage:
                                      parseInt(e.target.value) || 0,
                                  },
                                }))
                              }
                              className="w-24 px-2 py-1 text-right border border-gray-200 rounded text-xs focus:outline-none focus:border-heritage-gold"
                            />
                          </div>
                          <div className="flex justify-between items-center">
                            <label className="text-xs text-gray-600 font-medium">
                              Est. Production Duration (Days)
                            </label>
                            <input
                              type="number"
                              value={
                                businessSettings.productionSettings
                                  .estimatedProductionDurationDays
                              }
                              onChange={(e) =>
                                setBusinessSettings((prev) => ({
                                  ...prev,
                                  productionSettings: {
                                    ...prev.productionSettings,
                                    estimatedProductionDurationDays:
                                      parseInt(e.target.value) || 0,
                                  },
                                }))
                              }
                              className="w-24 px-2 py-1 text-right border border-gray-200 rounded text-xs focus:outline-none focus:border-heritage-gold"
                            />
                          </div>
                          <div className="flex justify-between items-center">
                            <label className="text-xs text-gray-600 font-medium">
                              Default Delivery Window (Days)
                            </label>
                            <input
                              type="number"
                              value={
                                businessSettings.productionSettings
                                  .defaultDeliveryWindowDays
                              }
                              onChange={(e) =>
                                setBusinessSettings((prev) => ({
                                  ...prev,
                                  productionSettings: {
                                    ...prev.productionSettings,
                                    defaultDeliveryWindowDays:
                                      parseInt(e.target.value) || 0,
                                  },
                                }))
                              }
                              className="w-24 px-2 py-1 text-right border border-gray-200 rounded text-xs focus:outline-none focus:border-heritage-gold"
                            />
                          </div>
                          <div className="flex justify-between items-center">
                            <label className="text-xs text-gray-600 font-medium">
                              Default Pickup Location
                            </label>
                            <input
                              type="text"
                              value={
                                businessSettings.productionSettings
                                  .defaultPickupLocation
                              }
                              onChange={(e) =>
                                setBusinessSettings((prev) => ({
                                  ...prev,
                                  productionSettings: {
                                    ...prev.productionSettings,
                                    defaultPickupLocation: e.target.value,
                                  },
                                }))
                              }
                              className="w-48 px-2 py-1 text-right border border-gray-200 rounded text-xs focus:outline-none focus:border-heritage-gold"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Application Wide */}
                      <div className="space-y-4 md:col-span-2">
                        <h4 className="font-bold text-sm text-heritage-green border-b border-gray-100 pb-2 flex items-center gap-2">
                          <span className="text-heritage-gold">🌐</span>{" "}
                          Platform Branding & Announcements
                        </h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                          <div className="space-y-3">
                            <div className="flex justify-between items-center">
                              <label className="text-xs text-gray-600 font-medium">
                                Community Name
                              </label>
                              <input
                                type="text"
                                value={
                                  businessSettings.applicationSettings
                                    .communityName
                                }
                                onChange={(e) =>
                                  setBusinessSettings((prev) => ({
                                    ...prev,
                                    applicationSettings: {
                                      ...prev.applicationSettings,
                                      communityName: e.target.value,
                                    },
                                  }))
                                }
                                className="w-48 px-2 py-1 text-right border border-gray-200 rounded text-xs focus:outline-none focus:border-heritage-gold"
                              />
                            </div>
                            <div className="flex justify-between items-center">
                              <label className="text-xs text-gray-600 font-medium">
                                Default Active Batch ID
                              </label>
                              <input
                                type="text"
                                value={
                                  businessSettings.applicationSettings
                                    .defaultActiveBatchId
                                }
                                onChange={(e) =>
                                  setBusinessSettings((prev) => ({
                                    ...prev,
                                    applicationSettings: {
                                      ...prev.applicationSettings,
                                      defaultActiveBatchId: e.target.value,
                                    },
                                  }))
                                }
                                className="w-48 px-2 py-1 text-right border border-gray-200 rounded text-xs focus:outline-none focus:border-heritage-gold"
                              />
                            </div>
                            <div className="flex justify-between items-center">
                              <label className="text-xs text-gray-600 font-medium">
                                Default Country Scope
                              </label>
                              <input
                                type="text"
                                value={
                                  businessSettings.applicationSettings
                                    .defaultCountry
                                }
                                onChange={(e) =>
                                  setBusinessSettings((prev) => ({
                                    ...prev,
                                    applicationSettings: {
                                      ...prev.applicationSettings,
                                      defaultCountry: e.target.value,
                                    },
                                  }))
                                }
                                className="w-48 px-2 py-1 text-right border border-gray-200 rounded text-xs focus:outline-none focus:border-heritage-gold"
                              />
                            </div>
                          </div>
                          <div className="space-y-3">
                            <div className="flex justify-between items-center">
                              <label className="text-xs text-gray-600 font-medium">
                                System Announcements
                              </label>
                              <textarea
                                value={
                                  businessSettings.applicationSettings
                                    .systemAnnouncements
                                }
                                onChange={(e) =>
                                  setBusinessSettings((prev) => ({
                                    ...prev,
                                    applicationSettings: {
                                      ...prev.applicationSettings,
                                      systemAnnouncements: e.target.value,
                                    },
                                  }))
                                }
                                placeholder="Global notice banner text (empty to disable)..."
                                className="w-48 px-2 py-1 text-right border border-gray-200 rounded text-xs focus:outline-none focus:border-heritage-gold resize-none h-16"
                              />
                            </div>
                            <div className="flex justify-between items-center pt-2">
                              <label className="text-xs text-gray-600 font-medium">
                                Enable Active Platform Notifications
                              </label>
                              <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={
                                    businessSettings.applicationSettings
                                      .notificationMessagesEnabled
                                  }
                                  onChange={(e) =>
                                    setBusinessSettings((prev) => ({
                                      ...prev,
                                      applicationSettings: {
                                        ...prev.applicationSettings,
                                        notificationMessagesEnabled:
                                          e.target.checked,
                                      },
                                    }))
                                  }
                                  className="sr-only peer"
                                />
                                <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-heritage-green"></div>
                              </label>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Virtual Try-On Showcase Management */}
                      <div className="space-y-4 md:col-span-2 border-t border-gray-100 pt-6">
                        <h4 className="font-bold text-sm text-heritage-green flex items-center gap-2">
                          <span className="text-heritage-gold">✨</span> Virtual
                          Try-On Showcase Management
                        </h4>
                        <p className="text-xs text-gray-500">
                          Upload and manage the primary placeholder showcase
                          image used to introduce the Virtual Try-On feature to
                          customers during their custom bespoke ordering flow.
                        </p>
                        <div className="flex flex-col md:flex-row items-center gap-6 bg-gray-50 border border-gray-100 p-4 rounded-xl">
                          <div className="relative w-32 h-44 rounded-xl border border-gray-200 overflow-hidden shrink-0 bg-gray-100 flex items-center justify-center">
                            {businessSettings.applicationSettings
                              .virtualTryOnConceptImage ? (
                              <img
                                src={
                                  businessSettings.applicationSettings
                                    .virtualTryOnConceptImage
                                }
                                alt="Custom Showcase Preview"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="text-center p-3 text-gray-400">
                                <Image
                                  size={24}
                                  className="mx-auto mb-1 text-gray-300"
                                />
                                <span className="text-[10px] block font-mono">
                                  Default Image (Concept 1)
                                </span>
                              </div>
                            )}
                          </div>
                          <div className="space-y-3 flex-1 w-full">
                            <div className="flex flex-wrap gap-2">
                              <label className="px-3 py-1.5 bg-heritage-green hover:bg-heritage-forest text-white hover:text-heritage-gold rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer inline-flex items-center gap-1.5 select-none">
                                <Upload size={12} />
                                <span>Upload New Custom Photo</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      const reader = new FileReader();
                                      reader.onload = async () => {
                                        const dataURL = reader.result as string;
                                        const compressedURL = await compressImage(dataURL);
                                        const finalUrl = await ImageService.uploadImageIfBase64(compressedURL, "settings", "virtualTryOnConcept");
                                        if (finalUrl) {
                                          setBusinessSettings((prev) => ({
                                            ...prev,
                                            applicationSettings: {
                                              ...prev.applicationSettings,
                                              virtualTryOnConceptImage: finalUrl,
                                            },
                                          }));
                                          triggerStatus(
                                            "Virtual Try-On showcase image updated successfully!",
                                            "success",
                                          );
                                        }
                                      };
                                      reader.readAsDataURL(file);
                                    }
                                  }}
                                />
                              </label>
                              {businessSettings.applicationSettings
                                .virtualTryOnConceptImage && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBusinessSettings((prev) => ({
                                      ...prev,
                                      applicationSettings: {
                                        ...prev.applicationSettings,
                                        virtualTryOnConceptImage: "",
                                      },
                                    }));
                                    triggerStatus(
                                      "Showcase image reset to default.",
                                      "info",
                                    );
                                  }}
                                  className="px-3 py-1.5 bg-white border border-red-200 hover:bg-red-50 text-red-600 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors inline-flex items-center gap-1.5"
                                >
                                  <Trash2 size={12} />
                                  <span>Reset to Default</span>
                                </button>
                              )}
                            </div>
                            <p className="text-[11px] text-gray-500 leading-relaxed">
                              Tip: For best visual alignment, upload a portrait
                              aspect ratio (3:4 or 9:16) image with high
                              contrast. This image is stored dynamically inside
                              your secure cloud database and persists across
                              sessions.
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Garment Composition List Management */}
                      <div className="space-y-4 md:col-span-2 border-t border-gray-100 pt-6">
                        <h4 className="font-bold text-sm text-heritage-green flex items-center gap-2">
                          <ListCollapse
                            size={14}
                            className="text-heritage-gold"
                          />{" "}
                          Manage Garment Composition Options
                        </h4>
                        <p className="text-xs text-gray-500">
                          Define and update the options of garment composition
                          sets. These options are dynamically available to all
                          style cards.
                        </p>
                        <div className="bg-heritage-cream/20 border border-heritage-gold/15 p-5 rounded-2xl space-y-4">
                          <div className="flex flex-wrap gap-2">
                            {(businessSettings.garmentCompositions || []).map(
                              (compOption, idx) => (
                                <div
                                  key={idx}
                                  className="flex items-center gap-1.5 bg-white border border-heritage-gold/10 hover:border-heritage-gold/30 px-3 py-1.5 rounded-xl text-xs text-heritage-green font-medium shadow-sm transition-all"
                                >
                                  <span>{compOption}</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const updatedComps = (
                                        businessSettings.garmentCompositions ||
                                        []
                                      ).filter((_, i) => i !== idx);
                                      setBusinessSettings((prev) => ({
                                        ...prev,
                                        garmentCompositions: updatedComps,
                                      }));
                                      triggerStatus(
                                        `Removed ${compOption} option.`,
                                      );
                                    }}
                                    className="text-red-500 hover:text-red-700 font-bold ml-1 hover:scale-110 transition-transform"
                                    title="Delete Option"
                                  >
                                    &times;
                                  </button>
                                </div>
                              ),
                            )}
                            {(businessSettings.garmentCompositions || [])
                              .length === 0 && (
                              <p className="text-xs text-gray-400 italic">
                                No garment composition options configured.
                              </p>
                            )}
                          </div>

                          <div className="flex gap-2 max-w-md">
                            <input
                              type="text"
                              placeholder="Add new composition option (e.g., 5-Piece Set)"
                              id="new-composition-input"
                              className="flex-grow px-3 py-2 border border-heritage-gold/20 bg-white rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-heritage-gold focus:border-heritage-gold"
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  const val = (
                                    e.currentTarget as HTMLInputElement
                                  ).value.trim();
                                  if (val) {
                                    if (
                                      (
                                        businessSettings.garmentCompositions ||
                                        []
                                      ).includes(val)
                                    ) {
                                      triggerStatus(
                                        "Option already exists!",
                                        "info",
                                      );
                                      return;
                                    }
                                    const updatedComps = [
                                      ...(businessSettings.garmentCompositions ||
                                        []),
                                      val,
                                    ];
                                    setBusinessSettings((prev) => ({
                                      ...prev,
                                      garmentCompositions: updatedComps,
                                    }));
                                    (
                                      e.currentTarget as HTMLInputElement
                                    ).value = "";
                                    triggerStatus(
                                      `Added ${val} successfully!`,
                                      "success",
                                    );
                                  }
                                }
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const input = document.getElementById(
                                  "new-composition-input",
                                ) as HTMLInputElement;
                                const val = input?.value.trim();
                                if (val) {
                                  if (
                                    (
                                      businessSettings.garmentCompositions || []
                                    ).includes(val)
                                  ) {
                                    triggerStatus(
                                      "Option already exists!",
                                      "info",
                                    );
                                    return;
                                  }
                                  const updatedComps = [
                                    ...(businessSettings.garmentCompositions ||
                                      []),
                                    val,
                                  ];
                                  setBusinessSettings((prev) => ({
                                    ...prev,
                                    garmentCompositions: updatedComps,
                                  }));
                                  input.value = "";
                                  triggerStatus(
                                    `Added ${val} successfully!`,
                                    "success",
                                  );
                                }
                              }}
                              className="bg-heritage-green hover:bg-heritage-forest text-heritage-gold font-sans uppercase font-bold text-[10px] tracking-wider px-4 py-2 rounded-xl transition-colors shadow-sm"
                            >
                              Add Option
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Centralized Outfit Type Manager */}
                      <div className="space-y-4 md:col-span-2 border-t border-gray-100 pt-6">
                        <h4 className="font-bold text-sm text-heritage-green flex items-center gap-2">
                          <Layers2 size={14} className="text-heritage-gold" />{" "}
                          Manage Centralized Outfit Types
                        </h4>
                        <p className="text-xs text-gray-500">
                          Define and update standard clothing styles/categories
                          dynamically used site-wide in Design Collection,
                          Design Studio, and Orders.
                        </p>

                        <div className="bg-heritage-cream/20 border border-heritage-gold/15 p-5 rounded-2xl space-y-4">
                          {/* Add / Edit Form */}
                          <div className="bg-white border border-heritage-gold/10 p-4 rounded-xl space-y-3">
                            <h5 className="font-bold text-xs text-heritage-green uppercase tracking-wider">
                              {editingOutfitType
                                ? "Edit Outfit Type"
                                : "Add New Centralized Outfit Type"}
                            </h5>
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                              <div className="space-y-1">
                                <label className="text-[10px] font-bold text-heritage-green uppercase tracking-wider">
                                  Outfit Type Name
                                </label>
                                <input
                                  type="text"
                                  placeholder="e.g., Senator Set, Boubou"
                                  value={
                                    editingOutfitType
                                      ? editingOutfitType.name
                                      : newOutfitName
                                  }
                                  onChange={(e) => {
                                    if (editingOutfitType) {
                                      setEditingOutfitType({
                                        ...editingOutfitType,
                                        name: e.target.value,
                                      });
                                    } else {
                                      setNewOutfitName(e.target.value);
                                    }
                                  }}
                                  className="w-full px-3 py-1.5 border border-heritage-gold/20 bg-white rounded-lg text-xs"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[10px] font-bold text-heritage-green uppercase tracking-wider">
                                  Target Collection
                                </label>
                                <select
                                  value={
                                    editingOutfitType
                                      ? editingOutfitType.gender
                                      : newOutfitGender
                                  }
                                  onChange={(e) => {
                                    const val = e.target.value as any;
                                    if (editingOutfitType) {
                                      setEditingOutfitType({
                                        ...editingOutfitType,
                                        gender: val,
                                      });
                                    } else {
                                      setNewOutfitGender(val);
                                    }
                                  }}
                                  className="w-full px-3 py-1.5 border border-heritage-gold/20 bg-white rounded-lg text-xs"
                                >
                                  {genderOptionsCollection.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="space-y-1">
                                <label className="text-[10px] font-bold text-heritage-green uppercase tracking-wider">
                                  Display Order
                                </label>
                                <input
                                  type="number"
                                  value={
                                    editingOutfitType
                                      ? editingOutfitType.displayOrder
                                      : newOutfitOrder
                                  }
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value) || 1;
                                    if (editingOutfitType) {
                                      setEditingOutfitType({
                                        ...editingOutfitType,
                                        displayOrder: val,
                                      });
                                    } else {
                                      setNewOutfitOrder(val);
                                    }
                                  }}
                                  className="w-full px-3 py-1.5 border border-heritage-gold/20 bg-white rounded-lg text-xs font-mono"
                                />
                              </div>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editingOutfitType) {
                                      // Save edit
                                      if (!editingOutfitType.name.trim()) {
                                        triggerStatus(
                                          "Name cannot be empty!",
                                          "error",
                                        );
                                        return;
                                      }
                                      const updatedTypes = (
                                        businessSettings.outfitTypes || []
                                      ).map((t) =>
                                        t.id === editingOutfitType.id
                                          ? editingOutfitType
                                          : t,
                                      );
                                      setBusinessSettings((prev) => ({
                                        ...prev,
                                        outfitTypes: updatedTypes,
                                      }));
                                      setEditingOutfitType(null);
                                      triggerStatus(
                                        "Outfit type updated successfully!",
                                        "success",
                                      );
                                    } else {
                                      // Add new
                                      if (!newOutfitName.trim()) {
                                        triggerStatus(
                                          "Name cannot be empty!",
                                          "error",
                                        );
                                        return;
                                      }
                                      const newId = newOutfitName
                                        .toLowerCase()
                                        .trim()
                                        .replace(/[^a-z0-9]+/g, "-");
                                      if (
                                        (
                                          businessSettings.outfitTypes || []
                                        ).some((t) => t.id === newId)
                                      ) {
                                        triggerStatus(
                                          "Outfit type already exists!",
                                          "error",
                                        );
                                        return;
                                      }
                                      const newType: OutfitType = {
                                        id: newId,
                                        name: newOutfitName.trim(),
                                        gender: newOutfitGender,
                                        enabled: true,
                                        displayOrder: newOutfitOrder,
                                      };
                                      const updatedTypes = [
                                        ...(businessSettings.outfitTypes || []),
                                        newType,
                                      ];
                                      setBusinessSettings((prev) => ({
                                        ...prev,
                                        outfitTypes: updatedTypes,
                                      }));
                                      setNewOutfitName("");
                                      setNewOutfitOrder(
                                        (businessSettings.outfitTypes || [])
                                          .length + 2,
                                      );
                                      triggerStatus(
                                        `Added ${newType.name} successfully!`,
                                        "success",
                                      );
                                    }
                                  }}
                                  className="flex-grow bg-heritage-green hover:bg-heritage-forest text-heritage-gold font-sans uppercase font-bold text-[10px] tracking-wider py-2 rounded-lg transition-colors shadow-sm"
                                >
                                  {editingOutfitType
                                    ? "Save Changes"
                                    : "Add Outfit Type"}
                                </button>
                                {editingOutfitType && (
                                  <button
                                    type="button"
                                    onClick={() => setEditingOutfitType(null)}
                                    className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-sans uppercase font-bold text-[10px] tracking-wider rounded-lg transition-colors"
                                  >
                                    Cancel
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Filter Tabs */}
                          <div className="flex flex-wrap items-center gap-1 border-b border-heritage-gold/10 pb-2">
                            <span className="text-[10px] font-bold text-heritage-green uppercase tracking-wider mr-2">
                              Filter List:
                            </span>
                            {(
                              [
                                "all",
                                "male",
                                "female",
                                "unisex",
                                "family",
                              ] as const
                            ).map((g) => (
                              <button
                                key={g}
                                type="button"
                                onClick={() => setOutfitGenderFilter(g)}
                                className={`px-2.5 py-1 text-[10px] font-bold uppercase rounded-lg border transition-all ${
                                  outfitGenderFilter === g
                                    ? "bg-heritage-green text-heritage-gold border-heritage-green shadow-sm"
                                    : "bg-white text-heritage-green border-heritage-gold/15 hover:border-heritage-gold/30"
                                }`}
                              >
                                {g === "all"
                                  ? "All Collections"
                                  : g === "male"
                                    ? "Men's"
                                    : g === "female"
                                      ? "Women's"
                                      : g === "unisex"
                                        ? "Unisex"
                                        : "Family"}
                              </button>
                            ))}
                          </div>

                          {/* List Table */}
                          <div className="max-h-80 overflow-y-auto border border-heritage-gold/10 bg-white rounded-xl divide-y divide-gray-100">
                            {(businessSettings.outfitTypes || [])
                              .filter(
                                (t) =>
                                  outfitGenderFilter === "all" ||
                                  t.gender === outfitGenderFilter,
                              )
                              .sort(
                                (a, b) =>
                                  (a.displayOrder || 0) - (b.displayOrder || 0),
                              )
                              .map((type) => (
                                <div
                                  key={type.id}
                                  className="flex items-center justify-between p-3 hover:bg-heritage-cream/10 transition-colors"
                                >
                                  <div className="flex items-center gap-3">
                                    <span className="text-[10px] font-mono text-gray-400 w-6">
                                      #{type.displayOrder}
                                    </span>
                                    <div>
                                      <h6
                                        className={`text-xs font-bold ${type.enabled ? "text-heritage-green" : "text-gray-400 line-through"}`}
                                      >
                                        {type.name}
                                      </h6>
                                      <span className="text-[9px] bg-gray-100 text-gray-500 uppercase font-semibold px-1.5 py-0.5 rounded tracking-wider">
                                        {type.gender}
                                      </span>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    {/* Enable/Disable Toggle */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const updatedTypes = (
                                          businessSettings.outfitTypes || []
                                        ).map((t) =>
                                          t.id === type.id
                                            ? { ...t, enabled: !t.enabled }
                                            : t,
                                        );
                                        setBusinessSettings((prev) => ({
                                          ...prev,
                                          outfitTypes: updatedTypes,
                                        }));
                                        triggerStatus(
                                          `${type.name} ${!type.enabled ? "Enabled" : "Disabled"}`,
                                          "info",
                                        );
                                      }}
                                      className={`px-2 py-1 text-[9px] font-bold rounded uppercase tracking-wider border transition-colors ${
                                        type.enabled
                                          ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                          : "bg-gray-100 text-gray-400 border-gray-200 hover:bg-gray-200"
                                      }`}
                                    >
                                      {type.enabled ? "Enabled" : "Disabled"}
                                    </button>

                                    {/* Edit Button */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingOutfitType(type);
                                      }}
                                      className="p-1.5 text-heritage-green hover:bg-heritage-green/5 rounded-lg transition-colors"
                                      title="Edit Outfit Type"
                                    >
                                      <Edit2 size={13} />
                                    </button>

                                    {/* Delete Button */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (
                                          confirm(
                                            `Are you sure you want to delete "${type.name}"? This might impact cards referencing it.`,
                                          )
                                        ) {
                                          const updatedTypes = (
                                            businessSettings.outfitTypes || []
                                          ).filter((t) => t.id !== type.id);
                                          setBusinessSettings((prev) => ({
                                            ...prev,
                                            outfitTypes: updatedTypes,
                                          }));
                                          triggerStatus(
                                            `Deleted "${type.name}" option.`,
                                            "info",
                                          );
                                        }
                                      }}
                                      className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                      title="Delete Outfit Type"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            {(businessSettings.outfitTypes || []).filter(
                              (t) =>
                                outfitGenderFilter === "all" ||
                                t.gender === outfitGenderFilter,
                            ).length === 0 && (
                              <p className="text-xs text-gray-400 italic p-4 text-center">
                                No outfit types found matching the selection.
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-8 bg-blue-50 border border-blue-100 rounded-lg p-4 flex gap-3 text-sm text-blue-800">
                      <Info size={16} className="shrink-0 mt-0.5" />
                      <p>
                        <strong>WordPress Integration Ready:</strong> This
                        unified settings object is designed to serialize cleanly
                        to a standard SQL options table or WordPress Settings
                        API layer in future headless integrations.
                      </p>
                    </div>
                  </div>
                )}

                {settingsSubTab === "discounts" && (
                  <div className="space-y-6">
                    {/* Feature Status Announcement Banner */}
                    <div className="bg-amber-50 border border-amber-200/60 rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 text-amber-900 shadow-xs">
                      <div className="flex gap-3 items-start">
                        <AlertTriangle
                          size={20}
                          className="text-amber-600 shrink-0 mt-0.5"
                        />
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-black text-[9px] uppercase tracking-widest bg-amber-200/80 text-amber-950 px-2.5 py-0.5 rounded border border-amber-300">
                              Feature Status: Planning Phase
                            </span>
                          </div>
                          <h4 className="font-bold text-sm font-serif">
                            Administrative Discount Infrastructure (Disabled)
                          </h4>
                          <p className="text-xs text-amber-800/90 leading-relaxed font-sans max-w-2xl">
                            Discounts are currently disabled. These
                            configurations are for administrative formulation
                            and future WordPress/WooCommerce compatibility
                            planning only. No promotional fields or discounted
                            rates will appear in customer-facing checkout paths.
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="px-3 py-1.5 bg-amber-200/50 text-amber-900 font-extrabold uppercase rounded-lg text-[10px] tracking-wider border border-amber-300/40 select-none">
                          🔒 Inactive
                        </span>
                      </div>
                    </div>

                    {/* Base settings input grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Individual Orders Card */}
                      <div className="bg-white border border-heritage-gold/20 rounded-2xl p-5 space-y-4 shadow-xs text-left">
                        <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                          <h4 className="font-bold text-sm text-heritage-green flex items-center gap-2">
                            <span className="text-xs">👤</span> Individual
                            Orders Planning
                          </h4>
                          <span className="text-[10px] uppercase font-black tracking-widest text-gray-400">
                            Section I
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <label className="text-[10px] text-gray-500 font-bold uppercase tracking-wider block">
                              Suggested Range Min (%)
                            </label>
                            <input
                              type="number"
                              value={
                                dSettings.individualOrders.suggestedMinRange
                              }
                              onChange={(e) =>
                                updatePlanningRule(
                                  "individualOrders",
                                  "suggestedMinRange",
                                  parseInt(e.target.value) || 0,
                                )
                              }
                              className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-bold text-heritage-green focus:outline-none focus:border-heritage-gold"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] text-gray-500 font-bold uppercase tracking-wider block">
                              Suggested Range Max (%)
                            </label>
                            <input
                              type="number"
                              value={
                                dSettings.individualOrders.suggestedMaxRange
                              }
                              onChange={(e) =>
                                updatePlanningRule(
                                  "individualOrders",
                                  "suggestedMaxRange",
                                  parseInt(e.target.value) || 0,
                                )
                              }
                              className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-bold text-heritage-green focus:outline-none focus:border-heritage-gold"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <label className="text-[10px] text-gray-500 font-bold uppercase tracking-wider block">
                              Minimum Discount (
                              {PRICING_CURRENCY})
                            </label>
                            <input
                              type="number"
                              value={dSettings.individualOrders.minimumDiscount}
                              onChange={(e) =>
                                updatePlanningRule(
                                  "individualOrders",
                                  "minimumDiscount",
                                  parseInt(e.target.value) || 0,
                                )
                              }
                              className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-bold text-heritage-green focus:outline-none focus:border-heritage-gold"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] text-gray-500 font-bold uppercase tracking-wider block">
                              Maximum Discount (
                              {PRICING_CURRENCY})
                            </label>
                            <input
                              type="number"
                              value={dSettings.individualOrders.maximumDiscount}
                              onChange={(e) =>
                                updatePlanningRule(
                                  "individualOrders",
                                  "maximumDiscount",
                                  parseInt(e.target.value) || 0,
                                )
                              }
                              className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-bold text-heritage-green focus:outline-none focus:border-heritage-gold"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] text-gray-500 font-bold uppercase tracking-wider block">
                            Internal Strategy Notes
                          </label>
                          <textarea
                            value={dSettings.individualOrders.internalNotes}
                            onChange={(e) =>
                              updatePlanningRule(
                                "individualOrders",
                                "internalNotes",
                                e.target.value,
                              )
                            }
                            placeholder="Define scope, conditions, or guidelines for individual bespoke clients..."
                            rows={3}
                            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs text-heritage-green focus:outline-none focus:border-heritage-gold font-sans"
                          />
                        </div>
                      </div>

                      {/* Community Batch Orders Card */}
                      <div className="bg-white border border-heritage-gold/20 rounded-2xl p-5 space-y-4 shadow-xs text-left">
                        <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                          <h4 className="font-bold text-sm text-heritage-green flex items-center gap-2">
                            <span className="text-xs">👥</span> Community Batch
                            Orders Planning
                          </h4>
                          <span className="text-[10px] uppercase font-black tracking-widest text-gray-400">
                            Section II
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <label className="text-[10px] text-gray-500 font-bold uppercase tracking-wider block">
                              Suggested Range Min (%)
                            </label>
                            <input
                              type="number"
                              value={
                                dSettings.communityOrders.suggestedMinRange
                              }
                              onChange={(e) =>
                                updatePlanningRule(
                                  "communityOrders",
                                  "suggestedMinRange",
                                  parseInt(e.target.value) || 0,
                                )
                              }
                              className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-bold text-heritage-green focus:outline-none focus:border-heritage-gold"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] text-gray-500 font-bold uppercase tracking-wider block">
                              Suggested Range Max (%)
                            </label>
                            <input
                              type="number"
                              value={
                                dSettings.communityOrders.suggestedMaxRange
                              }
                              onChange={(e) =>
                                updatePlanningRule(
                                  "communityOrders",
                                  "suggestedMaxRange",
                                  parseInt(e.target.value) || 0,
                                )
                              }
                              className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-bold text-heritage-green focus:outline-none focus:border-heritage-gold"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <label className="text-[10px] text-gray-500 font-bold uppercase tracking-wider block">
                              Minimum Discount (
                              {PRICING_CURRENCY})
                            </label>
                            <input
                              type="number"
                              value={dSettings.communityOrders.minimumDiscount}
                              onChange={(e) =>
                                updatePlanningRule(
                                  "communityOrders",
                                  "minimumDiscount",
                                  parseInt(e.target.value) || 0,
                                )
                              }
                              className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-bold text-heritage-green focus:outline-none focus:border-heritage-gold"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] text-gray-500 font-bold uppercase tracking-wider block">
                              Maximum Discount (
                              {PRICING_CURRENCY})
                            </label>
                            <input
                              type="number"
                              value={dSettings.communityOrders.maximumDiscount}
                              onChange={(e) =>
                                updatePlanningRule(
                                  "communityOrders",
                                  "maximumDiscount",
                                  parseInt(e.target.value) || 0,
                                )
                              }
                              className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-bold text-heritage-green focus:outline-none focus:border-heritage-gold"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] text-gray-500 font-bold uppercase tracking-wider block">
                            Internal Strategy Notes
                          </label>
                          <textarea
                            value={dSettings.communityOrders.internalNotes}
                            onChange={(e) =>
                              updatePlanningRule(
                                "communityOrders",
                                "internalNotes",
                                e.target.value,
                              )
                            }
                            placeholder="Define conditions, member volume discount thresholds, or guidelines..."
                            rows={3}
                            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs text-heritage-green focus:outline-none focus:border-heritage-gold font-sans"
                          />
                        </div>
                      </div>
                    </div>

                    {/* VIP / Enterprise Orders Card (Planning Only Display) */}
                    <div className="bg-white border border-heritage-gold/20 rounded-2xl p-5 space-y-4 shadow-xs text-left">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-gray-100 pb-2">
                        <h4 className="font-bold text-sm text-heritage-green flex items-center gap-2">
                          <span className="text-xs">👑</span> VIP / Enterprise
                          Orders
                        </h4>
                        <span className="inline-flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest bg-purple-50 text-purple-800 border border-purple-200 px-2 py-0.5 rounded">
                          <span>Status:</span> Planning Only
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="md:col-span-2 space-y-3">
                          <p className="text-xs text-gray-500 leading-relaxed font-sans">
                            Prepare high-end strategies for our premium partners
                            and special bespoke cohorts. VIP and Corporate
                            enterprise packages are custom formulated to reflect
                            bulk ordering, material reservation protocols, and
                            advanced logistics pipelines.
                          </p>
                          <div className="space-y-1">
                            <label className="text-[10px] text-gray-500 font-bold uppercase tracking-wider block">
                              VIP/Enterprise Strategic Log
                            </label>
                            <textarea
                              value={dSettings.vipOrders.internalNotes}
                              onChange={(e) => updateVipNotes(e.target.value)}
                              placeholder="Log strategic details regarding exclusive discounts or privileges for high-net-worth individual client groups..."
                              rows={2}
                              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs text-heritage-green focus:outline-none focus:border-heritage-gold font-sans"
                            />
                          </div>
                        </div>
                        <div className="bg-purple-50/50 border border-purple-100 rounded-xl p-4 flex flex-col justify-between space-y-3">
                          <div className="space-y-1">
                            <h5 className="font-bold text-xs text-purple-900 uppercase">
                              Enterprise Scope
                            </h5>
                            <p className="text-[11px] text-purple-700 font-sans leading-normal">
                              Future capabilities will support dedicated
                              discount rules configured specifically for user
                              roles, enterprise organizations, or custom invite
                              codes.
                            </p>
                          </div>
                          <span className="text-[10px] font-bold text-purple-900 flex items-center gap-1 font-mono">
                            🔒 PLATFORM_LOCKED_VIP
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Future Discount Playground (The Data Model CRUD) */}
                    <div className="bg-white border border-heritage-gold/20 rounded-2xl p-6 shadow-sm space-y-6 text-left">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-gray-100 pb-4">
                        <div>
                          <h4 className="font-serif font-bold text-lg text-heritage-green">
                            Future Coupon & Discount Schemas
                          </h4>
                          <p className="text-xs text-gray-500 mt-0.5 font-sans">
                            Mock and model upcoming campaigns. This sandbox
                            generates records compliant with WooCommerce coupons
                            schema.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setIsAddingFutureDiscount(true);
                            setEditingFutureDiscount({
                              id: "",
                              name: "",
                              type: "percentage",
                              value: 10,
                              appliesTo: "all",
                              startDate: new Date().toISOString().split("T")[0],
                              endDate: new Date(
                                Date.now() + 30 * 24 * 60 * 60 * 1000,
                              )
                                .toISOString()
                                .split("T")[0],
                              stackable: false,
                              active: false,
                              internalNotes: "",
                            });
                          }}
                          className="bg-heritage-green text-heritage-gold hover:bg-heritage-forest px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors shadow-sm inline-flex items-center gap-1.5 self-start select-none cursor-pointer"
                        >
                          <Plus size={12} />
                          <span>Configure Planned Coupon</span>
                        </button>
                      </div>

                      {/* Coupon Creation / Edit Form (Conditional) */}
                      {editingFutureDiscount && (
                        <div className="bg-heritage-cream/15 border border-heritage-gold/30 rounded-2xl p-5 space-y-4">
                          <div className="flex items-center justify-between border-b border-heritage-gold/10 pb-2">
                            <h5 className="font-bold text-xs text-heritage-green uppercase tracking-wider">
                              {isAddingFutureDiscount
                                ? "✨ New Coupon Specification"
                                : "📝 Edit Coupon Specification"}
                            </h5>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingFutureDiscount(null);
                                setIsAddingFutureDiscount(false);
                              }}
                              className="text-gray-400 hover:text-gray-600 cursor-pointer"
                            >
                              <X size={16} />
                            </button>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="space-y-1">
                              <label className="text-[10px] text-gray-500 font-bold uppercase block">
                                Discount Code / Name
                              </label>
                              <input
                                type="text"
                                placeholder="e.g. LAGOSROYAL10"
                                value={editingFutureDiscount.name}
                                onChange={(e) =>
                                  setEditingFutureDiscount({
                                    ...editingFutureDiscount,
                                    name: e.target.value.toUpperCase(),
                                  })
                                }
                                className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-mono font-bold text-heritage-green focus:outline-none focus:border-heritage-gold"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="text-[10px] text-gray-500 font-bold uppercase block">
                                Discount Type
                              </label>
                              <select
                                value={editingFutureDiscount.type}
                                onChange={(e) =>
                                  setEditingFutureDiscount({
                                    ...editingFutureDiscount,
                                    type: e.target.value as
                                      "percentage" | "fixed_amount",
                                  })
                                }
                                className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-bold text-heritage-green focus:outline-none bg-white"
                              >
                                <option value="percentage">
                                  Percentage Discount (%)
                                </option>
                                <option value="fixed_amount">
                                  Fixed Surcharge Slicing (
                                  {PRICING_CURRENCY})
                                </option>
                              </select>
                            </div>

                            <div className="space-y-1">
                              <label className="text-[10px] text-gray-500 font-bold uppercase block">
                                Discount Value (
                                {editingFutureDiscount.type === "percentage"
                                  ? "%"
                                  : PRICING_CURRENCY}
                                )
                              </label>
                              <input
                                type="number"
                                value={editingFutureDiscount.value}
                                onChange={(e) =>
                                  setEditingFutureDiscount({
                                    ...editingFutureDiscount,
                                    value: parseInt(e.target.value) || 0,
                                  })
                                }
                                className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-bold text-heritage-green focus:outline-none focus:border-heritage-gold"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                            <div className="space-y-1">
                              <label className="text-[10px] text-gray-500 font-bold uppercase block">
                                Applies To
                              </label>
                              <select
                                value={editingFutureDiscount.appliesTo}
                                onChange={(e) =>
                                  setEditingFutureDiscount({
                                    ...editingFutureDiscount,
                                    appliesTo: e.target.value as any,
                                  })
                                }
                                className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-bold text-heritage-green focus:outline-none bg-white"
                              >
                                <option value="all">All Orders</option>
                                <option value="individual">
                                  Individual Orders only
                                </option>
                                <option value="community">
                                  Community Batches only
                                </option>
                                <option value="vip">VIP Cohorts only</option>
                              </select>
                            </div>

                            <div className="space-y-1">
                              <label className="text-[10px] text-gray-500 font-bold uppercase block">
                                Start Date
                              </label>
                              <input
                                type="date"
                                value={editingFutureDiscount.startDate}
                                onChange={(e) =>
                                  setEditingFutureDiscount({
                                    ...editingFutureDiscount,
                                    startDate: e.target.value,
                                  })
                                }
                                className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs text-heritage-green focus:outline-none focus:border-heritage-gold"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="text-[10px] text-gray-500 font-bold uppercase block">
                                End Date
                              </label>
                              <input
                                type="date"
                                value={editingFutureDiscount.endDate}
                                onChange={(e) =>
                                  setEditingFutureDiscount({
                                    ...editingFutureDiscount,
                                    endDate: e.target.value,
                                  })
                                }
                                className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs text-heritage-green focus:outline-none focus:border-heritage-gold"
                              />
                            </div>

                            <div className="flex items-center gap-6 pt-5 pl-2">
                              <label className="flex items-center gap-2 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={editingFutureDiscount.stackable}
                                  onChange={(e) =>
                                    setEditingFutureDiscount({
                                      ...editingFutureDiscount,
                                      stackable: e.target.checked,
                                    })
                                  }
                                  className="rounded border-gray-300 text-heritage-green focus:ring-heritage-gold"
                                />
                                <span className="text-[11px] text-gray-600 font-medium font-sans">
                                  Stackable coupon
                                </span>
                              </label>

                              <div
                                className="flex items-center gap-2"
                                title="Always false in planning phase"
                              >
                                <input
                                  type="checkbox"
                                  checked={false}
                                  disabled
                                  className="rounded border-gray-300 text-gray-300 cursor-not-allowed"
                                />
                                <span className="text-[11px] text-gray-400 italic font-sans">
                                  Active (Locked False)
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <label className="text-[10px] text-gray-500 font-bold uppercase block">
                              Internal Notes & WordPress Hooks
                            </label>
                            <input
                              type="text"
                              placeholder="WooCommerce coupon synchronization tag / notes..."
                              value={editingFutureDiscount.internalNotes}
                              onChange={(e) =>
                                setEditingFutureDiscount({
                                  ...editingFutureDiscount,
                                  internalNotes: e.target.value,
                                })
                              }
                              className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs text-heritage-green focus:outline-none focus:border-heritage-gold"
                            />
                          </div>

                          <div className="flex gap-2 justify-end pt-2 border-t border-heritage-gold/10">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingFutureDiscount(null);
                                setIsAddingFutureDiscount(false);
                              }}
                              className="px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-bold text-gray-500 hover:bg-gray-50 select-none transition cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (!editingFutureDiscount.name.trim()) {
                                  alert(
                                    "Please provide a coupon code / campaign name.",
                                  );
                                  return;
                                }
                                if (isAddingFutureDiscount) {
                                  addFutureDiscount(editingFutureDiscount);
                                } else {
                                  updateFutureDiscount(
                                    editingFutureDiscount.id,
                                    editingFutureDiscount,
                                  );
                                }
                                setEditingFutureDiscount(null);
                                setIsAddingFutureDiscount(false);
                              }}
                              className="px-4 py-1.5 bg-heritage-green text-heritage-gold rounded-lg text-xs font-bold uppercase tracking-wider select-none transition cursor-pointer"
                            >
                              Save Planned Record
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Planned Coupons List Table */}
                      <div className="overflow-x-auto rounded-xl border border-gray-150">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-gray-50 text-[10px] font-bold uppercase text-gray-500 border-b border-gray-200">
                              <th className="px-4 py-3">Campaign Code</th>
                              <th className="px-4 py-3">Specification Type</th>
                              <th className="px-4 py-3">Value</th>
                              <th className="px-4 py-3">Applies To</th>
                              <th className="px-4 py-3">Campaign Interval</th>
                              <th className="px-4 py-3">Stackable</th>
                              <th className="px-4 py-3">Status</th>
                              <th className="px-4 py-3 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 text-xs">
                            {dSettings.futureDiscounts.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={8}
                                  className="px-4 py-8 text-center text-gray-400 italic font-sans"
                                >
                                  No future coupons configured yet. Click
                                  "Configure Planned Coupon" above to start
                                  modeling.
                                </td>
                              </tr>
                            ) : (
                              dSettings.futureDiscounts.map((disc) => (
                                <tr
                                  key={disc.id}
                                  className="hover:bg-gray-50/50"
                                >
                                  <td className="px-4 py-3.5">
                                    <span className="font-mono font-bold text-heritage-green bg-heritage-cream/30 px-2 py-1 rounded border border-heritage-gold/20">
                                      {disc.name}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3.5 text-gray-600 font-sans">
                                    {disc.type === "percentage"
                                      ? "Percentage"
                                      : "Fixed Surcharge"}
                                  </td>
                                  <td className="px-4 py-3.5 font-bold text-heritage-green">
                                    {disc.type === "percentage"
                                      ? `${disc.value}%`
                                      : `${disc.value} ${PRICING_CURRENCY}`}
                                  </td>
                                  <td className="px-4 py-3.5">
                                    <span className="px-2 py-0.5 bg-gray-100 text-gray-700 font-extrabold uppercase text-[9px] rounded tracking-wider font-mono">
                                      {disc.appliesTo}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3.5 text-gray-500 text-[11px] font-sans">
                                    {disc.startDate} to {disc.endDate}
                                  </td>
                                  <td className="px-4 py-3.5 font-sans">
                                    <span
                                      className={`text-[10px] font-bold ${disc.stackable ? "text-emerald-600" : "text-gray-400"}`}
                                    >
                                      {disc.stackable ? "Yes" : "No"}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3.5">
                                    <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-widest text-amber-600 bg-amber-50 border border-amber-200/50 px-2 py-0.5 rounded font-mono">
                                      Planning
                                    </span>
                                  </td>
                                  <td className="px-4 py-3.5 text-right">
                                    <div className="flex gap-2 justify-end">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setIsAddingFutureDiscount(false);
                                          setEditingFutureDiscount(disc);
                                        }}
                                        className="p-1.5 text-heritage-green hover:bg-heritage-cream/30 rounded cursor-pointer"
                                        title="Edit design specifications"
                                      >
                                        <Edit2 size={13} />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          deleteFutureDiscount(disc.id)
                                        }
                                        className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                                        title="Delete future campaign placeholder"
                                      >
                                        <Trash2 size={13} />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>

                      {discSettingsNotesBlock}
                    </div>

                    {/* Integration Specifications */}
                    <div className="bg-heritage-forest text-heritage-beige rounded-2xl p-6 border border-heritage-gold/30 space-y-4 shadow-sm text-left">
                      <h4 className="font-serif font-bold text-md text-heritage-gold flex items-center gap-2">
                        <Puzzle size={16} /> WordPress & WooCommerce Headless
                        Readiness API
                      </h4>
                      <p className="text-xs text-heritage-beige/85 leading-relaxed font-sans">
                        The schema models formulated above map directly to the
                        WooCommerce coupon and pricing rule formats. This module
                        enforces data structure completeness so that during the
                        production launch, a standard hook synchronizes these
                        objects instantly with the REST API.
                      </p>

                      <div className="bg-black/25 rounded-xl p-4 font-mono text-[10px] text-heritage-gold/90 space-y-2 border border-white/5">
                        <p className="text-white/40">
                          // Expected WordPress Options serialized structure
                        </p>
                        <p>
                          <span className="text-pink-400">add_action</span>('
                          <span className="text-emerald-400">
                            woocommerce_get_shop_coupon_data
                          </span>
                          ',{" "}
                          <span className="text-emerald-400">
                            'sync_odogwu_heritage_discount_planning'
                          </span>
                          , 10, 2);
                        </p>
                        <p>
                          <span className="text-blue-400">function</span>{" "}
                          <span className="text-yellow-400">
                            sync_odogwu_heritage_discount_planning
                          </span>
                          ($coupon_code) &#123;
                        </p>
                        <p className="pl-4">
                          $local_settings ={" "}
                          <span className="text-pink-400">json_decode</span>(
                          <span className="text-pink-400">get_option</span>('
                          <span className="text-emerald-400">
                            odogwu_heritage_business_settings
                          </span>
                          '), true);
                        </p>
                        <p className="pl-4">
                          <span className="text-blue-400">return</span>{" "}
                          <span className="text-pink-400">array_filter</span>
                          ($local_settings['discountSettings']['futureDiscounts'],{" "}
                          <span className="text-blue-400">
                            function
                          </span>($disc){" "}
                          <span className="text-blue-400">use</span>
                          ($coupon_code) &#123;
                        </p>
                        <p className="pl-8">
                          <span className="text-blue-400">return</span>{" "}
                          $disc['name'] === $coupon_code;
                        </p>
                        <p className="pl-4">&#125;);</p>
                        <p>&#125;</p>
                      </div>
                    </div>
                  </div>
                )}

                {settingsSubTab === "pricing_engine" && (
                  <div className="space-y-6">
                    {/* Accessory Surcharge Card */}
                    <div className="bg-white border border-heritage-gold/20 rounded-2xl p-6 shadow-sm">
                      <div className="flex justify-between items-center mb-4">
                        <div>
                          <h3 className="font-serif font-bold text-lg text-heritage-green">
                            Accessory Pricing
                          </h3>
                          <p className="text-xs text-gray-500 mt-0.5">
                            Define standard accessory surcharges applied to
                            checkout when extras are selected.
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                        <div className="space-y-2">
                          <label className="text-xs font-bold text-heritage-green block">
                            Standard Accessory Charge (€)
                          </label>
                          <div className="flex items-center gap-2">
                            <span className="text-heritage-green font-bold text-sm">
                              €
                            </span>
                            <input
                              type="number"
                              min="0"
                              value={
                                businessSettings.pricingSettings
                                  ?.standardAccessoryCharge ?? 10
                              }
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                setBusinessSettings((prev) => ({
                                  ...prev,
                                  pricingSettings: {
                                    ...prev.pricingSettings,
                                    standardAccessoryCharge: val,
                                  },
                                }));
                              }}
                              className="w-32 px-3 py-1.5 border border-gray-200 rounded-lg text-xs outline-none focus:border-heritage-gold"
                            />
                          </div>
                          <span className="text-[10px] text-gray-400 block">
                            Current Standard Accessory Charge:{" "}
                            <strong>
                              €
                              {businessSettings.pricingSettings
                                ?.standardAccessoryCharge ?? 10}
                            </strong>
                          </span>
                        </div>
                        <div className="bg-heritage-cream/20 border border-heritage-gold/15 p-4 rounded-xl text-xs leading-relaxed text-heritage-green">
                          💡 <strong>Odogwu Heritage Rule:</strong> Selected
                          optional accessories automatically add this fixed
                          charge per item (e.g., matching traditional caps/fila,
                          gele, shawls, bags, beads) to the total tailoring
                          invoice.
                        </div>
                      </div>
                    </div>

                    {/* Customization Surcharges Card */}
                    <div className="bg-white border border-heritage-gold/20 rounded-2xl p-6 shadow-sm">
                      <div className="mb-4">
                        <h3 className="font-serif font-bold text-lg text-heritage-green">
                          Customization Pricing
                        </h3>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Define standard pricing surcharges for specific
                          tailoring and finish options.
                        </p>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="flex justify-between items-center bg-gray-50/50 p-3 rounded-xl border border-gray-100">
                          <span className="text-xs font-bold text-heritage-green">
                            Female Lining/Inner Net (L5)
                          </span>
                          <span className="text-xs text-heritage-ink/70 font-bold">
                            €10.00 (Fixed)
                          </span>
                        </div>
                        <div className="flex justify-between items-center bg-gray-50/50 p-3 rounded-xl border border-gray-100">
                          <span className="text-xs font-bold text-heritage-green">
                            Bespoke Monogram Name Inscription
                          </span>
                          <span className="text-xs text-heritage-ink/70 font-bold">
                            €10.00 (Fixed)
                          </span>
                        </div>
                        <div className="flex justify-between items-center bg-gray-50/50 p-3 rounded-xl border border-gray-100">
                          <span className="text-xs font-bold text-heritage-green">
                            Premium Metallic Buttons Addon
                          </span>
                          <span className="text-xs text-heritage-ink/70 font-bold">
                            €15.00 (Fixed)
                          </span>
                        </div>
                        <div className="flex justify-between items-center bg-gray-50/50 p-3 rounded-xl border border-gray-100">
                          <span className="text-xs font-bold text-heritage-green">
                            Handmade Chest Embroidery Accents
                          </span>
                          <span className="text-xs text-heritage-ink/70 font-bold">
                            €30.00 (Fixed)
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Shipping Rules Card */}
                    <div className="bg-white border border-heritage-gold/20 rounded-2xl p-6 shadow-sm">
                      <div className="mb-4">
                        <h3 className="font-serif font-bold text-lg text-heritage-green">
                          Shipping Rules & Courier Rates
                        </h3>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Configure physical transport parameters and express
                          production rules.
                        </p>
                      </div>
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <label className="text-xs text-gray-600 font-medium block">
                              Flat Batch Shipping per Garment (
                              {PRICING_CURRENCY_SYMBOL})
                            </label>
                            <div className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-mono text-heritage-green bg-gray-50">
                              {BATCH_FLAT_RATE_EUR_PER_GARMENT.toFixed(2)}
                            </div>
                            <p className="text-[9px] text-gray-400">
                              Community and personalized batches · minimum{" "}
                              {BATCH_MINIMUM_GARMENTS} confirmed garments
                            </p>
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs text-gray-600 font-medium block">
                              Individual Home Courier Shipping Rate (€) — not
                              used for checkout
                            </label>
                            <input
                              type="number"
                              value={
                                businessSettings.shippingSettings
                                  .individualOrderShippingRate
                              }
                              onChange={(e) => {
                                const val = parseInt(e.target.value) || 0;
                                setBusinessSettings((prev) => ({
                                  ...prev,
                                  shippingSettings: {
                                    ...prev.shippingSettings,
                                    individualOrderShippingRate: val,
                                  },
                                }));
                              }}
                              className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs outline-none focus:border-heritage-gold font-mono"
                            />
                            <p className="text-[9px] text-gray-400">
                              Checkout uses €131.25 per 10 garments for Individual
                              home delivery. This field is not read by pricing.
                            </p>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <label className="text-xs text-gray-600 font-medium block">
                              International Delivery Surcharge (€)
                            </label>
                            <input
                              type="number"
                              value={
                                businessSettings.shippingSettings
                                  .internationalDeliverySurcharge
                              }
                              onChange={(e) => {
                                const val = parseInt(e.target.value) || 0;
                                setBusinessSettings((prev) => ({
                                  ...prev,
                                  shippingSettings: {
                                    ...prev.shippingSettings,
                                    internationalDeliverySurcharge: val,
                                  },
                                }));
                              }}
                              className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs outline-none focus:border-heritage-gold font-mono"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs text-gray-600 font-medium block">
                              Express Production / Rush Order Surcharge (€)
                            </label>
                            <input
                              type="number"
                              value={
                                businessSettings.shippingSettings
                                  .expressDeliverySurcharge
                              }
                              onChange={(e) => {
                                const val = parseInt(e.target.value) || 0;
                                setBusinessSettings((prev) => ({
                                  ...prev,
                                  shippingSettings: {
                                    ...prev.shippingSettings,
                                    expressDeliverySurcharge: val,
                                  },
                                }));
                              }}
                              className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs outline-none focus:border-heritage-gold font-mono"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* --- FOUNDATION TABS --- */}
            {activeTab === "operations" && (
              <div className="space-y-6 text-left">
                <div className="bg-white border border-heritage-gold/20 rounded-2xl p-6 shadow-sm">
                  <h2 className="text-xl font-bold font-serif text-heritage-green mb-4">
                    Operations Command Centre
                  </h2>
                  <p className="text-sm text-heritage-ink/70 mb-6">
                    Centralized production, shipping, and fabric forecasting
                    dashboard.
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="bg-blue-50/50 border border-blue-100 p-4 rounded-xl">
                      <h3 className="font-bold text-blue-900 mb-2">
                        Production Queue
                      </h3>
                      <div className="space-y-3">
                        <div className="flex justify-between text-sm">
                          <span className="text-blue-700">Yet To Start</span>
                          <strong className="text-blue-900">4</strong>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-blue-700">In Production</span>
                          <strong className="text-blue-900">2</strong>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-blue-700">Quality Control</span>
                          <strong className="text-blue-900">1</strong>
                        </div>
                      </div>
                    </div>

                    <div className="bg-green-50/50 border border-green-100 p-4 rounded-xl">
                      <h3 className="font-bold text-green-900 mb-2">
                        Shipping Forecast
                      </h3>
                      <div className="space-y-3">
                        <div className="flex justify-between text-sm">
                          <span className="text-green-700">
                            Pending Shipment
                          </span>
                          <strong className="text-green-900">28 Pkgs</strong>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-green-700">In Transit</span>
                          <strong className="text-green-900">12 Pkgs</strong>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-green-700">Arrived NL Hub</span>
                          <strong className="text-green-900">5 Pkgs</strong>
                        </div>
                      </div>
                    </div>

                    <div className="bg-amber-50/50 border border-amber-100 p-4 rounded-xl">
                      <h3 className="font-bold text-amber-900 mb-2">
                        Fabric Logistics
                      </h3>
                      <div className="space-y-3">
                        <div className="flex justify-between text-sm">
                          <span className="text-amber-700">Procuring</span>
                          <strong className="text-amber-900">420 Yds</strong>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-amber-700">In Stock</span>
                          <strong className="text-amber-900">1,250 Yds</strong>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-amber-700">
                            Low Stock Alerts
                          </span>
                          <strong className="text-amber-900">3 Fabrics</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "media" && (
              <div className="space-y-6 text-left">
                <div className="bg-white border border-heritage-gold/20 rounded-2xl p-6 shadow-sm">
                  <div className="flex justify-between items-center mb-6">
                    <div>
                      <h2 className="text-xl font-bold font-serif text-heritage-green">
                        Global Media Library
                      </h2>
                      <p className="text-sm text-heritage-ink/70">
                        Centralized repository for all images, banners, and
                        assets.
                      </p>
                    </div>
                    <button className="flex items-center gap-2 bg-heritage-green text-white px-4 py-2 rounded-lg text-sm hover:bg-emerald-800 transition">
                      <Upload size={16} /> Upload Media
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                    {mediaLibrary.map((media) => (
                      <div
                        key={media.id}
                        className="border border-gray-200 rounded-lg overflow-hidden group"
                      >
                        <div className="aspect-square bg-gray-100 relative">
                          <img
                            src={media.url}
                            alt={media.altText}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center gap-2 transition">
                            <button className="h-8 w-8 bg-white text-gray-800 rounded-full flex items-center justify-center hover:bg-gray-100">
                              <Edit2 size={14} />
                            </button>
                            <button className="h-8 w-8 bg-white text-red-600 rounded-full flex items-center justify-center hover:bg-gray-100">
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                        <div className="p-2 text-xs truncate text-gray-700 font-medium">
                          {media.filename}
                        </div>
                      </div>
                    ))}
                    {mediaLibrary.length === 0 && (
                      <div className="col-span-full py-12 text-center text-gray-500 text-sm">
                        No media items found.
                      </div>
                    )}
                  </div>
                  <div className="mt-6 bg-blue-50 border border-blue-100 rounded-lg p-4 flex gap-3 text-sm text-blue-800">
                    <Info size={16} className="shrink-0 mt-0.5" />
                    <p>
                      <strong>WordPress Ready:</strong> This unified media
                      library will seamlessly sync with the WordPress Media
                      Library REST API in future releases.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "plugins" && (
              <div className="space-y-6 text-left">
                <div className="bg-white border border-heritage-gold/20 rounded-2xl p-6 shadow-sm">
                  <h2 className="text-xl font-bold font-serif text-heritage-green mb-4">
                    Plugin Manager
                  </h2>
                  <p className="text-sm text-heritage-ink/70 mb-6">
                    Manage external integrations and premium modules.
                  </p>

                  <div className="space-y-4">
                    {plugins.map((plugin) => (
                      <div
                        key={plugin.id}
                        className="border border-gray-200 rounded-xl p-4 flex items-start justify-between"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-bold text-gray-800">
                              {plugin.name}
                            </h3>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                plugin.status === "active"
                                  ? "bg-green-100 text-green-700"
                                  : plugin.status === "update_available"
                                    ? "bg-blue-100 text-blue-700"
                                    : "bg-gray-100 text-gray-700"
                              }`}
                            >
                              {plugin.status.replace("_", " ")}
                            </span>
                          </div>
                          <p className="text-sm text-gray-500 mt-1">
                            {plugin.description}
                          </p>
                          <p className="text-xs text-gray-400 mt-2 font-mono">
                            v{plugin.version} • by {plugin.author}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <button className="px-3 py-1.5 border border-gray-300 rounded-lg text-xs font-medium hover:bg-gray-50">
                            Settings
                          </button>
                          <button className="px-3 py-1.5 border border-red-200 text-red-600 rounded-lg text-xs font-medium hover:bg-red-50">
                            Disable
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === "audit" && (
              <div className="space-y-6 text-left">
                <div className="bg-white border border-heritage-gold/20 rounded-2xl p-6 shadow-sm overflow-hidden">
                  <h2 className="text-xl font-bold font-serif text-heritage-green mb-4">
                    System Audit Logs
                  </h2>
                  <p className="text-sm text-heritage-ink/70 mb-6">
                    Immutable record of administrative actions and system
                    events.
                  </p>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-gray-50 text-gray-600 text-xs uppercase">
                        <tr>
                          <th className="px-4 py-3 font-medium">Timestamp</th>
                          <th className="px-4 py-3 font-medium">User</th>
                          <th className="px-4 py-3 font-medium">Action</th>
                          <th className="px-4 py-3 font-medium">Entity</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {auditLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-gray-50">
                            <td className="px-4 py-3 font-mono text-[10px] text-gray-500">
                              {new Date(log.timestamp).toLocaleString()}
                            </td>
                            <td className="px-4 py-3 font-medium text-gray-700">
                              {log.userName}
                            </td>
                            <td className="px-4 py-3 text-gray-600">
                              {log.action}
                            </td>
                            <td className="px-4 py-3">
                              <span className="px-2 py-1 bg-gray-100 rounded text-xs text-gray-600 border border-gray-200">
                                {log.entityType} ({log.entityId})
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "roles" && (
              <div className="space-y-6 text-left">
                <div className="bg-white border border-heritage-gold/20 rounded-2xl p-6 shadow-sm">
                  <h2 className="text-xl font-bold font-serif text-heritage-green mb-4">
                    Roles & Permissions
                  </h2>
                  <p className="text-sm text-heritage-ink/70 mb-6">
                    Manage access control and operational capabilities.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {roles.map((role) => (
                      <div
                        key={role.id}
                        className="border border-gray-200 p-4 rounded-xl space-y-3"
                      >
                        <div className="flex justify-between items-start">
                          <h3 className="font-bold text-gray-800">
                            {role.name}
                          </h3>
                          {role.isSystem && (
                            <span className="px-2 py-0.5 bg-purple-100 text-purple-700 rounded-full text-[10px] font-bold uppercase tracking-wider">
                              System Role
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-600">
                          {role.description}
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {role.permissions.map((p) => (
                            <span
                              key={p}
                              className="px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded text-[9px] font-mono"
                            >
                              {p}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === "compliance" && (
              <div className="space-y-6 text-left">
                <div className="bg-white border border-heritage-gold/20 rounded-2xl p-6 shadow-sm space-y-6 animate-in fade-in duration-300">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-heritage-gold/10 pb-4 gap-4">
                    <div>
                      <h2 className="text-xl font-bold font-serif text-heritage-green">
                        Compliance & Biometric Consent (GDPR)
                      </h2>
                      <p className="text-xs text-heritage-ink/70">
                        Audit, verify, and monitor biometric consent records in
                        compliance with EU/Netherlands privacy guidelines.
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        const dataStr =
                          "data:text/json;charset=utf-8," +
                          encodeURIComponent(
                            JSON.stringify(
                              filteredCustomers.map((c) => ({
                                name: c.name,
                                email: c.email,
                                consentStatus:
                                  c.biometricConsent?.status || "No Action",
                                consentTimestamp:
                                  c.biometricConsent?.timestamp || "N/A",
                                gdprVersion:
                                  c.biometricConsent?.gdprVersion || "N/A",
                                userAgent:
                                  c.biometricConsent?.userAgent || "N/A",
                              })),
                              null,
                              2,
                            ),
                          );
                        const downloadAnchor = document.createElement("a");
                        downloadAnchor.setAttribute("href", dataStr);
                        downloadAnchor.setAttribute(
                          "download",
                          "odogwu_biometric_consent_export.json",
                        );
                        document.body.appendChild(downloadAnchor);
                        downloadAnchor.click();
                        downloadAnchor.remove();
                      }}
                      className="flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-heritage-green bg-heritage-gold/15 hover:bg-heritage-gold/25 border border-heritage-gold/30 rounded-xl transition cursor-pointer select-none whitespace-nowrap"
                    >
                      <Download size={13} />
                      <span>Export GDPR Consent Audit List</span>
                    </button>
                  </div>

                  {/* Stats overview widgets */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1">
                      <span className="text-[10px] text-emerald-800 uppercase tracking-wider font-bold">
                        Accepted Consent
                      </span>
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-bold text-emerald-900">
                          {
                            customers.filter(
                              (c) => c.biometricConsent?.status === "accepted",
                            ).length
                          }
                        </span>
                        <span className="text-xs text-emerald-700">
                          active customers
                        </span>
                      </div>
                    </div>
                    <div className="p-4 bg-red-50 border border-red-200 rounded-xl space-y-1">
                      <span className="text-[10px] text-red-800 uppercase tracking-wider font-bold">
                        Declined Consent
                      </span>
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-bold text-red-900">
                          {
                            customers.filter(
                              (c) => c.biometricConsent?.status === "declined",
                            ).length
                          }
                        </span>
                        <span className="text-xs text-red-700">
                          returned to manual
                        </span>
                      </div>
                    </div>
                    <div className="p-4 bg-heritage-cream/40 border border-heritage-gold/25 rounded-xl space-y-1">
                      <span className="text-[10px] text-heritage-green uppercase tracking-wider font-bold">
                        GDPR Scope
                      </span>
                      <div className="flex items-baseline gap-2">
                        <span className="text-sm font-bold text-heritage-forest">
                          v1.0 Netherlands
                        </span>
                        <span className="text-[9px] text-heritage-ink/60 bg-heritage-gold/15 px-1.5 py-0.5 rounded font-mono font-bold">
                          Active
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Consent record table */}
                  <div className="space-y-3">
                    <h3 className="font-bold text-heritage-green text-xs uppercase tracking-wider font-serif">
                      Consent Audit History
                    </h3>
                    <div className="overflow-x-auto border border-gray-150 rounded-xl">
                      <table className="min-w-full divide-y divide-gray-150 text-xs">
                        <thead className="bg-heritage-cream/25">
                          <tr>
                            <th className="px-4 py-3 text-left font-bold text-heritage-green">
                              Customer Name
                            </th>
                            <th className="px-4 py-3 text-left font-bold text-heritage-green">
                              Email Address
                            </th>
                            <th className="px-4 py-3 text-left font-bold text-heritage-green">
                              Consent Status
                            </th>
                            <th className="px-4 py-3 text-left font-bold text-heritage-green">
                              GDPR Version
                            </th>
                            <th className="px-4 py-3 text-left font-bold text-heritage-green">
                              Authorized Timestamp
                            </th>
                            <th className="px-4 py-3 text-left font-bold text-heritage-green">
                              User Agent / Platform
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 bg-white">
                          {filteredCustomers.map((c, i) => (
                            <tr
                              key={c.email || i}
                              className="hover:bg-gray-50/50"
                            >
                              <td className="px-4 py-3 font-semibold text-heritage-ink">
                                {c.name}
                              </td>
                              <td className="px-4 py-3 font-mono text-gray-500">
                                {c.email}
                              </td>
                              <td className="px-4 py-3">
                                {c.biometricConsent ? (
                                  c.biometricConsent.status === "accepted" ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full font-bold text-[9px] uppercase tracking-wide">
                                      <CheckCircle2 size={10} /> Accepted
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-50 text-red-700 border border-red-200 rounded-full font-bold text-[9px] uppercase tracking-wide">
                                      <X size={10} className="w-2.5 h-2.5" />{" "}
                                      Declined
                                    </span>
                                  )
                                ) : (
                                  <span className="text-gray-400 italic">
                                    No Action Taken
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3 font-mono text-gray-600">
                                {c.biometricConsent?.gdprVersion || "N/A"}
                              </td>
                              <td className="px-4 py-3 text-gray-500">
                                {c.biometricConsent?.timestamp
                                  ? new Date(
                                      c.biometricConsent.timestamp,
                                    ).toLocaleString()
                                  : "N/A"}
                              </td>
                              <td
                                className="px-4 py-3 text-gray-400 max-w-xs truncate"
                                title={c.biometricConsent?.userAgent || "N/A"}
                              >
                                {c.biometricConsent?.userAgent || "N/A"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Future WordPress Readiness note */}
                  <div className="bg-heritage-cream/20 border border-heritage-gold/25 p-4 rounded-xl flex items-start gap-3 text-xs text-heritage-ink/75">
                    <Info
                      size={16}
                      className="text-heritage-gold shrink-0 mt-0.5"
                    />
                    <div className="space-y-1">
                      <h4 className="font-bold text-heritage-green">
                        WordPress & WooCommerce GDPR Readiness
                      </h4>
                      <p className="leading-relaxed">
                        This consent schema is structured to map directly onto
                        standard WooCommerce Customer Meta keys (e.g.,{" "}
                        <code>_wp_odogwu_biometric_consent_v1_0</code>) and
                        WordPress User Meta records. Integrating with external
                        GDPR compliance plugins requires no structural schema
                        changes.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {overviewOrderState ? (
        <GarmentOrderOverviewDialog
          model={buildGarmentOrderOverviewFromV2Order({
            order: overviewOrderState.order,
            audience: overviewOrderState.audience,
            fabrics,
            workshop:
              futureOrderV2WorkshopByOrderId.get(
                overviewOrderState.order.orderId,
              ) ?? null,
            personalizedPrice:
              futureOrderV2PersonalizedPricesByOrderId.get(
                overviewOrderState.order.orderId,
              ) ?? null,
          })}
          allowAudienceToggle={canManageOrders}
          onAudienceChange={(audience) =>
            setOverviewOrderState((current) =>
              current ? { ...current, audience } : null,
            )
          }
          tailorAiTryOnOrderId={
            futureOrderV2PaymentsByOrderId.has(
              overviewOrderState.order.orderId,
            )
              ? overviewOrderState.order.orderId
              : null
          }
          tailorAiTryOnReadOnly={!canManageOrders}
          onClose={() => setOverviewOrderState(null)}
        />
      ) : null}

    </div>
  );
}
