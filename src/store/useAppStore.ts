import { legalPageTabFromPath } from "../utils/legalPages";
import { AuthorizationEngine } from "../engine/AuthorizationEngine";
import { create } from "zustand";
import { CustomDetailOption, Customer, 
  MasterOrder,
  CustomGroup,
  DesignStyleCategory,
  Fabric,
  StyleCategory,
  Showpiece,
  CommunityPhoto,
  CustomerReview,
  HistoricalOrder,
  CartItem,
  OrderContext,
  Batch,
  BusinessSettings,
  MediaItem,
  Plugin,
  AuditLog,
  Role,
  ReferenceDataGroup,
} from "../types";
import { ApiService } from "../services/api";
import {
  DEFAULT_BUSINESS_SETTINGS,
} from "../data/mockData";
import { StorageService } from "../services/storageService";
import { FabricService } from "../services/fabricService";
import { auth, db } from "../services/firebase";
import {
  onAuthStateChanged,
  onIdTokenChanged,
} from "firebase/auth";
import { processDynamicBatches } from "../utils/batchUtils";
import { migrateLegacyCartShippingItems } from "../utils/shippingPricing";
import { GuestOrderSessionService } from "../services/guestOrderSessionService";
import { FirebaseCustomerAuth } from "../services/firebaseCustomerAuth";
import { guestUploadedDesignOwnershipContinuity } from "../services/guestUploadedDesignOwnershipContinuity";
import { DesignStyleAuthorityService } from "../services/designStyleAuthorityService";
import { DesignStyleCategoryService } from "../services/designStyleCategoryService";
import type { FabricCatalogueLoadState } from "../utils/fabricCatalogueNotice";
import type { StylesLoadState } from "../utils/stylesCatalogueLoadState";
import {
  applyStylesCatalogueListenerEvent,
  invalidateStylesCatalogueLoadGeneration,
  isCurrentStylesCatalogueLoadGeneration,
} from "../utils/stylesCatalogueLoadState";
import {
  createFirestorePrivateBatchSubscriptionAdapter,
  createPrivateBatchSubscriptionController,
  type PrivateBatchSubscriptionAdapter,
} from "../services/privateBatchGroupSubscriptions";
import { createPrivateBatchAccessSession } from "../services/privateBatchAccessSession";
import type { PrivateBatchAccessById } from "../utils/orderContextIdentity";
import { createPrivateBatchAuthCoordinator } from "../services/privateBatchAuthCoordinator";
import type { FutureOrderCartItemV2 } from "../utils/futureOrderV2Storage";
import type { FutureOrderCandidateV2 } from "../utils/futureOrderCandidate";
import {
  dropMatchingFutureOrderV2CartItems,
  parkReviewableFutureOrderV2Candidate,
  sanitizeFutureOrderV2CartItems,
} from "../utils/futureOrderV2CartBag";
import { communityBatchClosureForIdentity } from "../utils/communityBatchOrderClosure";

export interface AppState {

  // Navigation & UI
  activeTab:
    | "home"
    | "design"
    | "accessories"
    | "dashboard"
    | "about"
    | "gallery"
    | "database"
    | "custom-order" | "private-batch-setup" | "login" | "reviews"
    | "privacy" | "terms";
  pendingRedirect: string | null;
  setPendingRedirect: (redirect: string | null) => void;
  setActiveTab: (
    tab:
      | "home"
      | "design"
      | "accessories"
      | "dashboard"
      | "about"
      | "gallery"
      | "database"
      | "custom-order" | "private-batch-setup" | "login" | "reviews"
      | "privacy" | "terms",
  ) => void;
  /** Incremented by the site nav. App decides whether Design Studio may open. */
  designStudioNavRequest: number;
  requestDesignStudioFromNav: () => void;
  /** Incremented by the desktop header Feedback button. SiteFeedbackButton opens its panel. */
  siteFeedbackOpenRequest: number;
  /**
   * How the latest open was requested. `order_flow` shows Maybe later and ties
   * submits to the Design Studio step prompt (once per draft).
   */
  siteFeedbackOpenSource: "manual" | "order_flow";
  siteFeedbackOpenTrigger: "after_step_5" | "after_step_10" | null;
  siteFeedbackOpenDraftKey: string | null;
  requestSiteFeedbackOpen: (options?: {
    source?: "manual" | "order_flow";
    trigger?: "after_step_5" | "after_step_10" | null;
    draftKey?: string | null;
  }) => void;
  isMobileMenuOpen: boolean;
  setIsMobileMenuOpen: (isOpen: boolean) => void;
  notification: { message: string; type: "success" | "info" } | null;
  setNotification: (
    notif: { message: string; type: "success" | "info" } | null,
  ) => void;

  // Presets & Context
  presetStyleId: string | null;
  setPresetStyleId: (id: string | null) => void;
  presetFabricCode: string | null;
  setPresetFabricCode: (code: string | null) => void;
  orderContext: OrderContext | null;
  setOrderContext: (ctx: OrderContext | null) => void;

  // Checkout UI
  isCheckoutPaymentOpen: boolean;
  setIsCheckoutPaymentOpen: (isOpen: boolean) => void;
  isCartOpen: boolean;
  setIsCartOpen: (isOpen: boolean) => void;
  guestCartId: string;
  checkoutIntent: boolean;
  setCheckoutIntent: (required: boolean) => void;

  // Data State
  isLoadingData: boolean;
  hasLoadedBatches: boolean;
  hasLoadedOrders: boolean;
  hasLoadedBusinessSettings: boolean;
  /** Authoritative Style catalogue readiness (first Firestore snapshot / error). */
  stylesLoadState: StylesLoadState;
  stylesLoadError: string | null;
  currentUser: Customer | null;
  /**
   * False until the signed-in Firebase session has finished bootstrap
   * (or confirmed there is no signed-in customer). Admin UI must wait.
   */
  customerAuthReady: boolean;
  setCurrentUser: (user: Customer | null) => void;
  customers: Customer[];
  setCustomers: (
    customers: Customer[] | ((prev: Customer[]) => Customer[]),
  ) => void;
  orders: MasterOrder[];
  setOrders: (
    orders: MasterOrder[] | ((prev: MasterOrder[]) => MasterOrder[]),
  ) => void;
  customGroups: CustomGroup[];
  /** Source-backed private-group authorization used by draft hydration only. */
  customGroupAccessById: PrivateBatchAccessById;
  customGroupPrivateAccessReady: boolean;
  /** Exact source lifecycle for personalized authority classification. */
  customGroupPrivateDiscoveryLifecycleId: number | null;
  /** Monotonic authorization epoch for protected Private Batch continuations. */
  customGroupPrivateAccessGeneration: number;
  setCustomGroups: (
    groups: CustomGroup[] | ((prev: CustomGroup[]) => CustomGroup[]),
  ) => void;
  batches: Batch[];
  setBatches: (batches: Batch[] | ((prev: Batch[]) => Batch[])) => void;
  cartItems: CartItem[];
  setCartItems: (
    items: CartItem[] | ((prev: CartItem[]) => CartItem[]),
  ) => void;
  futureOrderV2CartItems: FutureOrderCartItemV2[];
  studioParkedInFutureOrderV2Cart: boolean;
  setFutureOrderV2CartItems: (
    items:
      | FutureOrderCartItemV2[]
      | ((prev: FutureOrderCartItemV2[]) => FutureOrderCartItemV2[]),
  ) => void;
  setStudioParkedInFutureOrderV2Cart: (parked: boolean) => void;
  parkFutureOrderV2Candidate: (
    candidate: FutureOrderCandidateV2,
  ) => "added" | "already_present" | "blocked";
  dropPaidFutureOrderV2CartCandidate: (
    candidate: FutureOrderCandidateV2,
  ) => void;
  dropFutureOrderV2CartItem: (cartItemId: string) => void;
  historicalOrders: HistoricalOrder[];
  setHistoricalOrders: (
    orders:
      HistoricalOrder[] | ((prev: HistoricalOrder[]) => HistoricalOrder[]),
  ) => void;

  fabrics: Fabric[];
  /** First Firestore fabrics snapshot, or the listener error. */
  fabricsLoadState: FabricCatalogueLoadState;
  setFabrics: (fabrics: Fabric[] | ((prev: Fabric[]) => Fabric[])) => void;
  retryFabricsSubscription: () => void;
  customDetailCatalog: CustomDetailOption[];
  setCustomDetailCatalog: (
    catalog:
      | CustomDetailOption[]
      | ((prev: CustomDetailOption[]) => CustomDetailOption[]),
  ) => void;
  styles: StyleCategory[];
  setStyles: (
    styles: StyleCategory[] | ((prev: StyleCategory[]) => StyleCategory[]),
  ) => Promise<void>;
  designStyleCategories: DesignStyleCategory[];
  showpieces: Showpiece[];
  setShowpieces: (
    showpieces: Showpiece[] | ((prev: Showpiece[]) => Showpiece[]),
  ) => void;
  communityPhotos: CommunityPhoto[];
  setCommunityPhotos: (
    photos: CommunityPhoto[] | ((prev: CommunityPhoto[]) => CommunityPhoto[]),
  ) => void;
  /** Published reviews, readable by everyone. */
  customerReviews: CustomerReview[];
  hasLoadedCustomerReviews: boolean;
  /** Every review including hidden ones; only filled for gallery managers. */
  adminCustomerReviews: CustomerReview[];
  businessSettings: BusinessSettings;
  setBusinessSettings: (
    settings: BusinessSettings | ((prev: BusinessSettings) => BusinessSettings),
  ) => void;

  // Foundation Platform Data
  referenceData: ReferenceDataGroup[];
  setReferenceData: (
    data: ReferenceDataGroup[] | ((prev: ReferenceDataGroup[]) => ReferenceDataGroup[]),
  ) => void;
  mediaLibrary: MediaItem[];
  setMediaLibrary: (
    media: MediaItem[] | ((prev: MediaItem[]) => MediaItem[]),
  ) => void;
  plugins: Plugin[];
  setPlugins: (plugins: Plugin[] | ((prev: Plugin[]) => Plugin[])) => void;
  auditLogs: AuditLog[];
  setAuditLogs: (logs: AuditLog[] | ((prev: AuditLog[]) => AuditLog[])) => void;
  roles: Role[];
  setRoles: (roles: Role[] | ((prev: Role[]) => Role[])) => void;

  // Initialization
  initializeData: () => Promise<void>;
}

// Track global snapshot listeners to prevent duplicates
let storeUnsubs: (() => void)[] = [];
let privateStoreUnsubs: (() => void)[] = [];
let authBootstrapSequence = 0;
// Separate from the Private Batch access generation: this authority answers
// only whether an initializeData invocation is still the newest startup run.
let initializationRequestId = 0;
let fabricsListenerUnsubscribe: (() => void) | null = null;
/**
 * Firestore's first settings snapshot is usually well under a couple of seconds.
 * If that read never settles, Create Private Batch must not stay disabled: keep
 * DEFAULT_BUSINESS_SETTINGS and treat the load as finished.
 */
export const BUSINESS_SETTINGS_LOAD_FALLBACK_MS = 8_000;
let businessSettingsLoadFallbackMs = BUSINESS_SETTINGS_LOAD_FALLBACK_MS;
let businessSettingsLoadFallback: ReturnType<typeof setTimeout> | null = null;

export const setBusinessSettingsLoadFallbackMsForTests = (ms: number): void => {
  businessSettingsLoadFallbackMs = ms;
};

const clearBusinessSettingsLoadFallback = (): void => {
  if (businessSettingsLoadFallback !== null) {
    clearTimeout(businessSettingsLoadFallback);
    businessSettingsLoadFallback = null;
  }
};

const attachFabricsListener = (
  set: (partial: {
    fabrics?: Fabric[];
    fabricsLoadState: FabricCatalogueLoadState;
  }) => void,
): (() => void) => {
  fabricsListenerUnsubscribe?.();
  const requestId = initializationRequestId;
  let active = true;
  const unsubscribe = FabricService.subscribeToFabrics(
    (nextFabrics) => {
      if (!active || requestId !== initializationRequestId) return;
      set({ fabrics: nextFabrics, fabricsLoadState: "ready" });
    },
    () => {
      if (!active || requestId !== initializationRequestId) return;
      set({ fabricsLoadState: "error" });
    },
  );
  const wrapped = () => {
    if (!active) return;
    active = false;
    unsubscribe();
    if (fabricsListenerUnsubscribe === wrapped) {
      fabricsListenerUnsubscribe = null;
    }
  };
  fabricsListenerUnsubscribe = wrapped;
  return wrapped;
};
let privateBatchSubscriptionController: ReturnType<
  typeof createPrivateBatchSubscriptionController
> | null = null;
// Store-lifetime, never controller-lifetime. Every auth/listener/reset path
// passes this one authority to the controller and token coordinator.
const privateBatchAccessSession = createPrivateBatchAccessSession();
// Narrow observability seam for the initialization-race regression. It is
// unset in production and does not alter subscription behavior.
let privateBatchDiscoveryStartObserverForTests: (() => void) | null = null;
export const setPrivateBatchDiscoveryStartObserverForTests = (
  observer: (() => void) | null,
): (() => void) => {
  const previous = privateBatchDiscoveryStartObserverForTests;
  privateBatchDiscoveryStartObserverForTests = observer;
  return () => {
    if (privateBatchDiscoveryStartObserverForTests === observer) {
      privateBatchDiscoveryStartObserverForTests = previous;
    }
  };
};

const clearPrivateStoreSubscriptions = () => {
  privateStoreUnsubs.forEach((unsubscribe) => unsubscribe());
  privateStoreUnsubs = [];
};

// Token events, rather than only sign-in transitions, are the authoritative
// boundary for Private Batch visibility. This exact coordinator is also used
// by the lifecycle regression tests.
const privateBatchAuthCoordinator = createPrivateBatchAuthCoordinator({
  getTarget: () => privateBatchSubscriptionController,
  getCurrentUser: () => auth.currentUser,
  accessSession: privateBatchAccessSession,
  onClaimError: (error) =>
    console.error("Unable to verify Private Batch admin authority:", error),
});

const synchronizePrivateBatchIdentity = privateBatchAuthCoordinator.synchronize;

/**
 * Private persistence reaches the same store-lifetime discovery authority as
 * the Firestore listeners. These exports intentionally expose no group data:
 * callers can only await a token-scoped authorization result.
 */
export const getPrivateBatchDiscoveryAnchor = () =>
  privateBatchAuthCoordinator.getDiscoveryAnchor();

export const awaitPrivateBatchPostRefreshAccess =
  privateBatchAccessSession.awaitPrivateBatchAccess;

export const ensureFreshPrivateBatchDiscoveryForCurrentSession =
  privateBatchAuthCoordinator.ensureFreshPrivateDiscoveryForCurrentSession;

const initialGuestSession =
  typeof window !== "undefined"
    ? GuestOrderSessionService.getActiveSession()
    : null;

export const useAppStore = create<AppState>((set, get) => {
  const markBusinessSettingsLoaded = (businessSettings?: BusinessSettings) => {
    clearBusinessSettingsLoadFallback();
    if (businessSettings) {
      set({ businessSettings, hasLoadedBusinessSettings: true });
      return;
    }
    if (!get().hasLoadedBusinessSettings) {
      set({ hasLoadedBusinessSettings: true });
    }
  };

  const armBusinessSettingsLoadFallback = (requestId: number) => {
    clearBusinessSettingsLoadFallback();
    if (get().hasLoadedBusinessSettings) return;
    const timer = setTimeout(() => {
      if (businessSettingsLoadFallback === timer) {
        businessSettingsLoadFallback = null;
      }
      if (requestId !== initializationRequestId) return;
      if (!get().hasLoadedBusinessSettings) {
        set({ hasLoadedBusinessSettings: true });
      }
    }, businessSettingsLoadFallbackMs);
    businessSettingsLoadFallback = timer;
    const maybeUnref = timer as { unref?: () => void };
    maybeUnref.unref?.();
  };

  return ({
  customDetailCatalog: [],
  setCustomDetailCatalog: (catalog) => {
    const nextCatalog =
      typeof catalog === "function"
        ? catalog(get().customDetailCatalog)
        : catalog;
    set({ customDetailCatalog: nextCatalog });
  },
  activeTab:
    (typeof window !== "undefined" &&
      (legalPageTabFromPath(window.location.pathname) ||
        (window.location.hash.toLowerCase() === "#accessories" ||
        window.location.pathname.replace(/\/+$/, "").toLowerCase() ===
          "/accessories"
          ? "accessories"
          : null) ||
        (sessionStorage.getItem("asml_active_tab") as any))) ||
    "home",
  setActiveTab: (tab) => {
    const state = get();
    if (
      (tab === "dashboard" || tab === "database") &&
      !AuthorizationEngine.canAccessRoute(tab, state.currentUser)
    ) {
      set({ pendingRedirect: tab });
      tab = "login";
    }

    if (typeof window !== "undefined") {
      sessionStorage.setItem("asml_active_tab", tab);
      sessionStorage.removeItem(`asml_scroll_position_${tab}`);
    }
    set({ activeTab: tab });
  },
  designStudioNavRequest: 0,
  requestDesignStudioFromNav: () => {
    set({ designStudioNavRequest: get().designStudioNavRequest + 1 });
  },
  siteFeedbackOpenRequest: 0,
  siteFeedbackOpenSource: "manual",
  siteFeedbackOpenTrigger: null,
  siteFeedbackOpenDraftKey: null,
  requestSiteFeedbackOpen: (options) => {
    set({
      siteFeedbackOpenRequest: get().siteFeedbackOpenRequest + 1,
      siteFeedbackOpenSource: options?.source ?? "manual",
      siteFeedbackOpenTrigger: options?.trigger ?? null,
      siteFeedbackOpenDraftKey: options?.draftKey ?? null,
    });
  },
  pendingRedirect: null,
  setPendingRedirect: (redirect) => set({ pendingRedirect: redirect }),
  isMobileMenuOpen: false,
  setIsMobileMenuOpen: (isOpen) => set({ isMobileMenuOpen: isOpen }),
  notification: null,
  setNotification: (notif) => set({ notification: notif }),

  presetStyleId: null,
  setPresetStyleId: (id) => set({ presetStyleId: id }),
  presetFabricCode: null,
  setPresetFabricCode: (code) => set({ presetFabricCode: code }),
  orderContext: null,
  setOrderContext: (ctx) => set({ orderContext: ctx }),

  isCheckoutPaymentOpen: false,
  setIsCheckoutPaymentOpen: (isOpen) => set({ isCheckoutPaymentOpen: isOpen }),
  isCartOpen: false,
  setIsCartOpen: (isOpen) => set({ isCartOpen: isOpen }),
  guestCartId: initialGuestSession?.guestCartId || "",
  checkoutIntent: initialGuestSession?.checkoutIntent || false,
  setCheckoutIntent: (required) => {
    if (!get().currentUser) {
      GuestOrderSessionService.setCheckoutIntent(required);
    }
    set({ checkoutIntent: required });
  },

  // Data State
  isLoadingData: true,
  hasLoadedBatches: false,
  hasLoadedOrders: false,
  hasLoadedBusinessSettings: false,
  stylesLoadState: "loading",
  stylesLoadError: null,
  currentUser: null,
  customerAuthReady: false,
  setCurrentUser: (user) => {
    clearPrivateStoreSubscriptions();
    // Clear UID-scoped group state synchronously before a new identity can
    // subscribe. Public discovery remains intact; no private record survives
    // a guest → A → B → logout transition in this store.
    synchronizePrivateBatchIdentity(null);
    if (user) {
      const firebaseUser = auth.currentUser;
      if (!firebaseUser) {
        console.error(
          "Rejected a local-only customer session without Firebase authentication.",
        );
        ApiService.clearSession();
        return;
      }
      const canonicalUser: Customer = {
        ...user,
        ownerUid: firebaseUser.uid,
        email: AuthorizationEngine.getCanonicalEmail(user.email),
        canonicalEmail: AuthorizationEngine.getCanonicalEmail(user.email),
        // Server bootstrap role only. resolveRole does not elevate by email.
        role: AuthorizationEngine.resolveRole(user),
      };
      const claim = GuestOrderSessionService.claimGuestCart(canonicalUser);
      set({
        currentUser: canonicalUser,
        cartItems: claim.items,
        futureOrderV2CartItems: claim.futureOrderV2CartItems,
        studioParkedInFutureOrderV2Cart:
          claim.studioParkedInFutureOrderV2Cart,
        customers: [canonicalUser],
        orders: [],
        hasLoadedOrders: false,
        adminCustomerReviews: [],
      });
      ApiService.saveSession(canonicalUser);
      if (!firebaseUser.isAnonymous) {
        synchronizePrivateBatchIdentity(firebaseUser);
      }

      if (AuthorizationEngine.canViewStaffDashboard(canonicalUser)) {
        if (AuthorizationEngine.canManageCustomers(canonicalUser)) {
          privateStoreUnsubs.push(
            StorageService.subscribeToCollection<Customer>(
              "customers",
              (accountsList) => set({ customers: accountsList }),
            ),
          );
        } else {
          privateStoreUnsubs.push(
            StorageService.subscribeToCustomerAccount(
              canonicalUser.email,
              (account) =>
                set({
                  customers: [
                    account
                      ? {
                          ...account,
                          email: AuthorizationEngine.getCanonicalEmail(
                            account.email,
                          ),
                        }
                      : canonicalUser,
                  ],
                }),
            ),
          );
        }
        if (
          AuthorizationEngine.canManageOrders(canonicalUser) ||
          AuthorizationEngine.canUpdateProductionStatus(canonicalUser)
        ) {
          privateStoreUnsubs.push(
            StorageService.subscribeToCollection<MasterOrder>(
              "orders",
              (ordersList) =>
                set({ orders: ordersList, hasLoadedOrders: true }),
            ),
          );
        }
        if (AuthorizationEngine.canManageGallery(canonicalUser)) {
          privateStoreUnsubs.push(
            StorageService.subscribeToCustomerReviews("all", (reviews) =>
              set({ adminCustomerReviews: reviews }),
            ),
          );
        }
      } else {
        privateStoreUnsubs.push(
          StorageService.subscribeToCustomerAccount(
            canonicalUser.email,
            (account) =>
              set({
                customers: [
                  account
                    ? {
                        ...account,
                        email: AuthorizationEngine.getCanonicalEmail(
                          account.email,
                        ),
                      }
                    : canonicalUser,
                ],
              }),
          ),
          StorageService.subscribeToCustomerOrders(
            canonicalUser.email,
            (ordersList) =>
              set({ orders: ordersList, hasLoadedOrders: true }),
          ),
        );
      }
    } else {
      const previousUser = get().currentUser;
      if (previousUser) {
        GuestOrderSessionService.saveAccountCartItems(
          previousUser.email,
          get().cartItems,
        );
        GuestOrderSessionService.saveAccountFutureOrderV2Cart(
          previousUser.email,
          {
            items: get().futureOrderV2CartItems,
            studioParkedInFutureOrderV2Cart:
              get().studioParkedInFutureOrderV2Cart,
          },
        );
      }
      ApiService.clearSession();
      const guestSession = GuestOrderSessionService.getActiveSession();
      set({
        currentUser: null,
        cartItems: guestSession.cartItems,
        futureOrderV2CartItems: sanitizeFutureOrderV2CartItems(
          guestSession.futureOrderV2CartItems,
        ),
        studioParkedInFutureOrderV2Cart: Boolean(
          guestSession.studioParkedInFutureOrderV2Cart,
        ),
        guestCartId: guestSession.guestCartId,
        checkoutIntent: guestSession.checkoutIntent,
        customers: [],
        orders: [],
        hasLoadedOrders: true,
      });
    }
  },
  customers: [],
  setCustomers: (customers) => {
    const newCustomers =
      typeof customers === "function" ? customers(get().customers) : customers;
    set({ customers: newCustomers });
    if (AuthorizationEngine.canViewStaffDashboard(get().currentUser)) {
      ApiService.saveAccounts(newCustomers);
    } else {
      void Promise.all(
        newCustomers.map((customer) =>
          StorageService.saveAccount(customer),
        ),
      );
    }
  },
  orders: [],
  setOrders: (orders) => {
    const newOrders =
      typeof orders === "function" ? orders(get().orders) : orders;
    set({ orders: newOrders });
    if (AuthorizationEngine.canViewStaffDashboard(get().currentUser)) {
      ApiService.saveOrders(newOrders);
    } else {
      void Promise.all(
        newOrders.map((order) => StorageService.saveOrder(order)),
      );
    }
  },
  customGroups: [],
  customGroupAccessById: {},
  customGroupPrivateAccessReady: false,
  customGroupPrivateDiscoveryLifecycleId: null,
  customGroupPrivateAccessGeneration: 0,
  setCustomGroups: (groups) => {
    const previousGroups = get().customGroups;
    const newGroups =
      typeof groups === "function" ? groups(get().customGroups) : groups;
    set({ customGroups: newGroups });
    const currentUser = get().currentUser;
    if (AuthorizationEngine.canViewStaffDashboard(currentUser)) {
      ApiService.saveGroups(newGroups);
    } else if (currentUser?.ownerUid) {
      const changedGroups = newGroups.filter((group) => {
        const previous = previousGroups.find(
          (candidate) => candidate.batchId === group.batchId,
        );
        return !previous || JSON.stringify(previous) !== JSON.stringify(group);
      });
      const removedOwnedGroups = previousGroups.filter(
        (group) =>
          group.ownerUid === currentUser.ownerUid &&
          !newGroups.some((candidate) => candidate.batchId === group.batchId),
      );
      void Promise.all([
        ...changedGroups.map((group) => StorageService.saveGroup(group)),
        ...removedOwnedGroups.map((group) =>
          StorageService.deleteDocument("customGroups", group.batchId),
        ),
      ]);
    }
  },
  batches: [],
  setBatches: (batches) => {
    const newBatches =
      typeof batches === "function" ? batches(get().batches) : batches;
    set({ batches: newBatches });
    StorageService.saveBatches(newBatches);
  },
  cartItems: initialGuestSession?.cartItems || [],
  futureOrderV2CartItems: sanitizeFutureOrderV2CartItems(
    initialGuestSession?.futureOrderV2CartItems,
  ),
  studioParkedInFutureOrderV2Cart: Boolean(
    initialGuestSession?.studioParkedInFutureOrderV2Cart,
  ),
  setCartItems: (items) => {
    const requestedItems =
      typeof items === "function" ? items(get().cartItems) : items;
    const migration = migrateLegacyCartShippingItems(requestedItems);
    const currentUser = get().currentUser;
    const newItems = currentUser
      ? GuestOrderSessionService.saveAccountCartItems(
          currentUser.email,
          migration.items,
        )
      : GuestOrderSessionService.saveGuestCartItems(migration.items);
    set({ cartItems: newItems });
  },
  setFutureOrderV2CartItems: (items) => {
    const requested =
      typeof items === "function"
        ? items(get().futureOrderV2CartItems)
        : items;
    const currentUser = get().currentUser;
    const studioParkedInFutureOrderV2Cart = get().studioParkedInFutureOrderV2Cart;
    const newItems = currentUser
      ? GuestOrderSessionService.saveAccountFutureOrderV2Cart(currentUser.email, {
          items: requested,
          studioParkedInFutureOrderV2Cart,
        })
      : GuestOrderSessionService.saveGuestFutureOrderV2Cart({
          items: requested,
          studioParkedInFutureOrderV2Cart,
        });
    set({
      futureOrderV2CartItems: newItems,
      studioParkedInFutureOrderV2Cart:
        studioParkedInFutureOrderV2Cart && newItems.length > 0,
    });
  },
  setStudioParkedInFutureOrderV2Cart: (parked) => {
    const currentUser = get().currentUser;
    const items = get().futureOrderV2CartItems;
    const studioParkedInFutureOrderV2Cart = parked && items.length > 0;
    if (currentUser) {
      GuestOrderSessionService.saveAccountFutureOrderV2Cart(currentUser.email, {
        items,
        studioParkedInFutureOrderV2Cart,
      });
    } else {
      GuestOrderSessionService.saveGuestFutureOrderV2Cart({
        items,
        studioParkedInFutureOrderV2Cart,
      });
    }
    set({ studioParkedInFutureOrderV2Cart });
  },
  parkFutureOrderV2Candidate: (candidate) => {
    if (candidate.orderIdentity?.orderType === "Community") {
      const batches = get().batches;
      if (
        batches.length === 0 ||
        communityBatchClosureForIdentity(candidate.orderIdentity, batches).closed
      ) {
        return "blocked";
      }
    }
    const result = parkReviewableFutureOrderV2Candidate({
      candidate,
      items: get().futureOrderV2CartItems,
    });
    if (result.status === "blocked") return "blocked";
    const currentUser = get().currentUser;
    const studioParkedInFutureOrderV2Cart = true;
    const newItems = currentUser
      ? GuestOrderSessionService.saveAccountFutureOrderV2Cart(currentUser.email, {
          items: result.items,
          studioParkedInFutureOrderV2Cart,
        })
      : GuestOrderSessionService.saveGuestFutureOrderV2Cart({
          items: result.items,
          studioParkedInFutureOrderV2Cart,
        });
    set({
      futureOrderV2CartItems: newItems,
      studioParkedInFutureOrderV2Cart: true,
    });
    return result.status;
  },
  dropPaidFutureOrderV2CartCandidate: (candidate) => {
    const currentUser = get().currentUser;
    const nextItems = dropMatchingFutureOrderV2CartItems({
      items: get().futureOrderV2CartItems,
      candidate,
    });
    const studioParkedInFutureOrderV2Cart =
      get().studioParkedInFutureOrderV2Cart && nextItems.length > 0;
    if (currentUser) {
      GuestOrderSessionService.saveAccountFutureOrderV2Cart(currentUser.email, {
        items: nextItems,
        studioParkedInFutureOrderV2Cart,
      });
    } else {
      GuestOrderSessionService.saveGuestFutureOrderV2Cart({
        items: nextItems,
        studioParkedInFutureOrderV2Cart,
      });
    }
    set({
      futureOrderV2CartItems: nextItems,
      studioParkedInFutureOrderV2Cart,
    });
  },
  dropFutureOrderV2CartItem: (cartItemId) => {
    const currentUser = get().currentUser;
    const nextItems = dropMatchingFutureOrderV2CartItems({
      items: get().futureOrderV2CartItems,
      cartItemId,
    });
    const studioParkedInFutureOrderV2Cart =
      get().studioParkedInFutureOrderV2Cart && nextItems.length > 0;
    if (currentUser) {
      GuestOrderSessionService.saveAccountFutureOrderV2Cart(currentUser.email, {
        items: nextItems,
        studioParkedInFutureOrderV2Cart,
      });
    } else {
      GuestOrderSessionService.saveGuestFutureOrderV2Cart({
        items: nextItems,
        studioParkedInFutureOrderV2Cart,
      });
    }
    set({
      futureOrderV2CartItems: nextItems,
      studioParkedInFutureOrderV2Cart,
    });
  },
  historicalOrders: [],
  setHistoricalOrders: (orders) => {
    const newOrders =
      typeof orders === "function" ? orders(get().historicalOrders) : orders;
    set({ historicalOrders: newOrders });
  },

  fabrics: [],
  fabricsLoadState: "loading",
  setFabrics: (fabrics) => {
    const newFabrics =
      typeof fabrics === "function" ? fabrics(get().fabrics) : fabrics;
    set({ fabrics: newFabrics });
    StorageService.saveFabrics(newFabrics);
  },
  retryFabricsSubscription: () => {
    const previous = fabricsListenerUnsubscribe;
    if (previous) {
      previous();
      storeUnsubs = storeUnsubs.filter((unsub) => unsub !== previous);
    }
    set({ fabricsLoadState: "loading" });
    storeUnsubs.push(attachFabricsListener(set));
  },
  styles: [],
  setStyles: async (styles) => {
    const newStyles =
      typeof styles === "function" ? styles(get().styles) : styles;
    await StorageService.saveStyles(newStyles);
    set({ styles: newStyles });
  },
  showpieces: [],
  setShowpieces: (showpieces) => {
    const newShowpieces =
      typeof showpieces === "function"
        ? showpieces(get().showpieces)
        : showpieces;
    set({ showpieces: newShowpieces });
    StorageService.saveShowpieces(newShowpieces);
  },
  communityPhotos: [],
  setCommunityPhotos: (communityPhotos) => {
    const newPhotos =
      typeof communityPhotos === "function"
        ? communityPhotos(get().communityPhotos)
        : communityPhotos;
    set({ communityPhotos: newPhotos });
    StorageService.saveCommunityPhotos(newPhotos);
  },
  customerReviews: [],
  hasLoadedCustomerReviews: false,
  adminCustomerReviews: [],
  businessSettings: DEFAULT_BUSINESS_SETTINGS,
  setBusinessSettings: (settings) => {
    const newSettings =
      typeof settings === "function"
        ? settings(get().businessSettings)
        : settings;
    set({ businessSettings: newSettings });
    StorageService.saveBusinessSettings(newSettings);
  },

  referenceData: [],
  designStyleCategories: [],
  setReferenceData: (data) => {
    const newData =
      typeof data === "function" ? data(get().referenceData) : data;
    set({ referenceData: newData });
  },

  mediaLibrary: [],
  setMediaLibrary: (media) => {
    const newMedia =
      typeof media === "function" ? media(get().mediaLibrary) : media;
    set({ mediaLibrary: newMedia });
  },

  plugins: [],
  setPlugins: (plugins) => {
    const newPlugins =
      typeof plugins === "function" ? plugins(get().plugins) : plugins;
    set({ plugins: newPlugins });
  },

  auditLogs: [],
  setAuditLogs: (logs) => {
    const newLogs = typeof logs === "function" ? logs(get().auditLogs) : logs;
    set({ auditLogs: newLogs });
  },

  roles: [],
  setRoles: (roles) => {
    const newRoles = typeof roles === "function" ? roles(get().roles) : roles;
    set({ roles: newRoles });
  },

  // Initialization
  initializeData: async () => {
    const requestId = ++initializationRequestId;
    const isCurrentInitialization = () =>
      requestId === initializationRequestId;
    clearBusinessSettingsLoadFallback();
    // This is a synchronous security boundary, not normal listener cleanup.
    // It must run before the first awaited data call so a stalled reload
    // cannot retain an earlier user's owner/member/admin capability.
    privateBatchAccessSession.invalidate();
    authBootstrapSequence += 1;
    storeUnsubs.forEach((unsub) => unsub && unsub());
    storeUnsubs = [];
    clearPrivateStoreSubscriptions();
    privateBatchSubscriptionController?.dispose();
    privateBatchSubscriptionController = null;
    set({
      customerAuthReady: false,
      customGroups: [],
      customGroupAccessById: {},
      customGroupPrivateAccessReady: false,
      customGroupPrivateDiscoveryLifecycleId: null,
      customGroupPrivateAccessGeneration:
        privateBatchAccessSession.getGeneration(),
    });
    // Invalidate + unsubscribe Style listeners BEFORE any await so a stale
    // first-snapshot callback cannot flip the new reload back to ready.
    const stylesSubscriptionGeneration =
      invalidateStylesCatalogueLoadGeneration();
    set({
      isLoadingData: true,
      stylesLoadState: "loading",
      stylesLoadError: null,
      fabricsLoadState: "loading",
    });
    try {
      // Start catalog/settings fetches and real-time listeners together so
      // fabrics/styles can arrive while those reads are in flight.
      const catalogPromise = StorageService.getCatalog();
      const settingsPromise = StorageService.getBusinessSettings();

      if (!isCurrentInitialization()) return;

      storeUnsubs.push(
        StorageService.subscribeToDocument<BusinessSettings>(
          "settings",
          "business",
          (settings) => {
            if (!isCurrentInitialization()) return;
            // A missing document is a settled read: keep the built-in defaults.
            markBusinessSettingsLoaded(settings ?? undefined);
          },
          () => {
            if (!isCurrentInitialization()) return;
            markBusinessSettingsLoaded();
          },
        ),
      );

      // Private Batch authorization must react before the async customer
      // bootstrap below. This also receives custom-claim refreshes.
      storeUnsubs.push(
        privateBatchAuthCoordinator.bindTokenChanges((listener) =>
          onIdTokenChanged(auth, listener),
        ),
      );

      // Customer/session bootstrap remains sign-in based, but is deliberately
      // no longer the first point at which private state is cleared.
      storeUnsubs.push(
        onAuthStateChanged(auth, (firebaseUser) => {
          if (!isCurrentInitialization()) return;
          const sequence = ++authBootstrapSequence;
          if (firebaseUser && !firebaseUser.isAnonymous) {
            void (async () => {
              try {
                const continuity =
                  await guestUploadedDesignOwnershipContinuity.ensure(
                    firebaseUser,
                  );
                if (continuity.status === "transfer_required") {
                  if (
                    sequence === authBootstrapSequence &&
                    isCurrentInitialization()
                  ) {
                    ApiService.clearSession();
                    get().setCurrentUser(null);
                    set({ customerAuthReady: true });
                  }
                  return;
                }
                const customer =
                  await FirebaseCustomerAuth.bootstrap(firebaseUser);
                if (
                  sequence === authBootstrapSequence &&
                  isCurrentInitialization()
                ) {
                  get().setCurrentUser(customer);
                  set({ customerAuthReady: true });
                }
              } catch (error) {
                console.error(
                  "Failed to establish the secure Firebase customer session:",
                  error,
                );
                if (
                  sequence === authBootstrapSequence &&
                  isCurrentInitialization()
                ) {
                  ApiService.clearSession();
                  get().setCurrentUser(null);
                  set({ customerAuthReady: true });
                }
              }
            })();
          } else {
            ApiService.clearSession();
            get().setCurrentUser(null);
            set({ customerAuthReady: true });
          }
        })
      );

      // Real-time Fabric Listener
      storeUnsubs.push(attachFabricsListener(set));

      storeUnsubs.push(
        DesignStyleAuthorityService.subscribeToPublished(
          (styles) => {
            if (
              !isCurrentStylesCatalogueLoadGeneration(
                stylesSubscriptionGeneration,
              )
            ) {
              return;
            }
            const next = applyStylesCatalogueListenerEvent(
              {
                styles: get().styles,
                stylesLoadState: get().stylesLoadState,
                stylesLoadError: get().stylesLoadError,
              },
              {
                kind: "snapshot",
                callbackGeneration: stylesSubscriptionGeneration,
                styles,
              },
            );
            set(next);
          },
          (error) => {
            if (
              !isCurrentStylesCatalogueLoadGeneration(
                stylesSubscriptionGeneration,
              )
            ) {
              return;
            }
            const next = applyStylesCatalogueListenerEvent(
              {
                styles: get().styles,
                stylesLoadState: get().stylesLoadState,
                stylesLoadError: get().stylesLoadError,
              },
              {
                kind: "error",
                callbackGeneration: stylesSubscriptionGeneration,
                message:
                  error?.message ||
                  "The Design Style catalogue could not be loaded.",
              },
            );
            set(next);
          },
        ),
      );

      storeUnsubs.push(
        StorageService.subscribeToCollection<Batch>("batches", (batches) => {
          set({ batches: processDynamicBatches(batches), hasLoadedBatches: true });
        })
      );

      storeUnsubs.push(
        StorageService.subscribeToCollection<Showpiece>("showpieces", (showpieces) => {
          set({ showpieces });
        })
      );

      storeUnsubs.push(
        StorageService.subscribeToCollection<CommunityPhoto>("communityPhotos", (photos) => {
          set({ communityPhotos: photos });
        })
      );

      storeUnsubs.push(
        StorageService.subscribeToCustomerReviews(
          "published",
          (reviews) =>
            set({ customerReviews: reviews, hasLoadedCustomerReviews: true }),
          () => set({ customerReviews: [], hasLoadedCustomerReviews: true }),
        )
      );

      privateBatchSubscriptionController?.dispose();
      if (!isCurrentInitialization()) return;
      privateBatchDiscoveryStartObserverForTests?.();
      privateBatchSubscriptionController = createPrivateBatchSubscriptionController({
        adapter: createFirestorePrivateBatchSubscriptionAdapter(db),
        accessSession: privateBatchAccessSession,
        onSnapshot: ({
          groups,
          accessById,
          privateAccessReady,
          privateAccessGeneration,
          discoveryLifecycleId,
        }) => {
          set({
            customGroups: [...groups],
            customGroupAccessById: accessById,
            customGroupPrivateAccessReady: privateAccessReady,
            customGroupPrivateAccessGeneration: privateAccessGeneration,
            customGroupPrivateDiscoveryLifecycleId: discoveryLifecycleId,
          });
        },
        onError: (error) => {
          console.error("Error subscribing to authorized custom groups:", error);
        },
      });
      privateBatchSubscriptionController.startPublic();
      if (!isCurrentInitialization()) return;
      const existingAuthenticatedUser = get().currentUser;
      if (existingAuthenticatedUser && auth.currentUser && !auth.currentUser.isAnonymous) {
        synchronizePrivateBatchIdentity(auth.currentUser);
      }

      storeUnsubs.push(
        StorageService.subscribeToCollection<ReferenceDataGroup>("reference_data", (data) => {
          set({ referenceData: data });
        })
      );

      storeUnsubs.push(
        DesignStyleCategoryService.subscribe(
          (categories) => {
            set({ designStyleCategories: [...categories] });
          },
          (error) => {
            console.error("Error subscribing to design style categories:", error);
          },
        ),
      );

      armBusinessSettingsLoadFallback(requestId);
      const [catalog, storedSettings] = await Promise.all([
        catalogPromise,
        settingsPromise,
      ]);
      if (!isCurrentInitialization()) return;

      const isInitialized =
        storedSettings?.applicationSettings?.hasInitializedData;

      const savedBusinessSettings: BusinessSettings = {
        ...DEFAULT_BUSINESS_SETTINGS,
        ...(storedSettings || {}),
        discountSettings:
          storedSettings?.discountSettings ||
          DEFAULT_BUSINESS_SETTINGS.discountSettings,
        outfitTypes:
          storedSettings?.outfitTypes || DEFAULT_BUSINESS_SETTINGS.outfitTypes,
        garmentCompositions:
          storedSettings?.garmentCompositions ||
          DEFAULT_BUSINESS_SETTINGS.garmentCompositions,
      };

      if (!isInitialized) {
        savedBusinessSettings.applicationSettings = {
          ...savedBusinessSettings.applicationSettings,
          hasInitializedData: true,
        };
      }

      // A live snapshot (or an earlier settle) already published settings.
      // A failed or empty one-shot read must not replace those with defaults.
      const keepSettledSettings =
        !storedSettings && get().hasLoadedBusinessSettings;
      clearBusinessSettingsLoadFallback();
      set({
        customDetailCatalog: catalog,
        // others are set via subscriptions
        ...(keepSettledSettings
          ? {}
          : {
              businessSettings: savedBusinessSettings,
              hasLoadedBusinessSettings: true,
            }),
        mediaLibrary: [],
        plugins: [],
        auditLogs: [],
        roles: [],
        isLoadingData: false,
      });
    } catch (error) {
      if (!isCurrentInitialization()) return;
      console.error("Failed to initialize app data:", error);
      markBusinessSettingsLoaded();
      set({
        isLoadingData: false,
        stylesLoadState: "error",
        stylesLoadError:
          error instanceof Error
            ? error.message
            : "The Design Style catalogue could not be loaded.",
      });
    }
  },
  });
});

/**
 * Test-only source adapter seam. It installs the same store-lifetime access
 * session, coordinator, controller, and snapshot publication used by
 * production; only Firestore callbacks are controlled by the test.
 */
export const installPrivateBatchSubscriptionAdapterForTests = (
  adapter: PrivateBatchSubscriptionAdapter,
): (() => void) => {
  privateBatchSubscriptionController?.dispose();
  privateBatchSubscriptionController = createPrivateBatchSubscriptionController({
    adapter,
    accessSession: privateBatchAccessSession,
    onSnapshot: ({
      groups,
      accessById,
      privateAccessReady,
      privateAccessGeneration,
      discoveryLifecycleId,
    }) => {
      useAppStore.setState({
        customGroups: [...groups],
        customGroupAccessById: accessById,
        customGroupPrivateAccessReady: privateAccessReady,
        customGroupPrivateAccessGeneration: privateAccessGeneration,
        customGroupPrivateDiscoveryLifecycleId: discoveryLifecycleId,
      });
    },
  });
  privateBatchSubscriptionController.startPublic();
  const installedController = privateBatchSubscriptionController;
  return () => {
    if (privateBatchSubscriptionController !== installedController) return;
    installedController.dispose();
    privateBatchSubscriptionController = null;
  };
};

/** Drives the production coordinator in controlled lifecycle tests. */
export const synchronizePrivateBatchIdentityForTests = () =>
  synchronizePrivateBatchIdentity(auth.currentUser);
