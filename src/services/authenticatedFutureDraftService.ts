import type { User } from "firebase/auth";
import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  type DocumentData,
  type Firestore,
} from "firebase/firestore";
import type { Customer, GuestDesignDraft } from "../types";
import { AuthorizationEngine } from "../engine/AuthorizationEngine";
import { hasAuthoritativeFutureDraftMarker } from "../utils/designStudioDraftPersistence";
import { isValidUploadedDesignDraftSource } from "../utils/designSourceState";
import { normalizeGuestDesignDraft } from "./guestOrderSessionService";
import { auth, db } from "./firebase";
import {
  inspectPersistedGarmentTypeStepSelection,
  validateGarmentTypeStepSelectionForStorage,
} from "../utils/garmentTypeStepState";
import {
  inspectPersistedDesignStyleDraft,
  validateDesignStyleDraftFieldForStorage,
} from "../utils/designStyleDraftPersistence";
import { inspectUploadedDesignSourceRegistry } from "../utils/uploadedDesignSourceRegistry";

export const AUTHENTICATED_FUTURE_DRAFT_COLLECTION =
  "futureDesignStudioDrafts";
export const AUTHENTICATED_FUTURE_DRAFT_SCHEMA_VERSION = 1 as const;

const MAX_DRAFT_JSON_BYTES = 800_000;
const FORBIDDEN_DRAFT_KEYS = new Set([
  "accessToken",
  "apiKey",
  "authToken",
  "authorization",
  "cardCvc",
  "cardCvv",
  "cardNumber",
  "claimToken",
  "clientSecret",
  "customToken",
  "futureOrderCandidate",
  "futureOrderCandidateV1",
  "idToken",
  "imageBase64",
  "paymentDetails",
  "paymentMethod",
  "orderCandidate",
  "ownershipClaimToken",
  "providerPayload",
  "providerResponse",
  "rawImage",
  "refreshToken",
  "secret",
]);

type DateLike =
  | string
  | Date
  | { toDate(): Date };

export interface AuthenticatedFutureDraftRecordV1 {
  schemaVersion: 1;
  lifecycleStatus: "active" | "cleared";
  revision: number;
  createdAt: string;
  updatedAt: string;
  draft?: GuestDesignDraft;
}

export type FutureDraftApplicationCustomer = Pick<Customer, "name"> &
  Partial<Pick<Customer, "ownerUid" | "email" | "phone">>;

export type AuthenticatedFutureDraftIdentity =
  | { status: "resolving" }
  | { status: "guest" }
  | {
      status: "authenticated";
      ownerUid: string;
    }
  | {
      /**
       * Firebase uid is known; application customer bootstrap is still in flight.
       * Shares the authenticated identity key so Studio does not hard-reset while
       * `/api/auth/bootstrap` completes.
       */
      status: "pending_authenticated";
      ownerUid: string;
    }
  | {
      status: "blocked";
      reason:
        | "application_customer_without_firebase_user"
        | "firebase_uid_mismatch"
        | "firebase_email_mismatch";
    };

export type AuthenticatedFutureDraftIntegrationStatus =
  | "resolving"
  | "ready"
  | "cleared"
  | "blocked"
  | "conflict"
  | "invalid";

export type AuthenticatedFutureDraftLoadResult =
  | { status: "absent"; record: null }
  | { status: "loaded"; record: AuthenticatedFutureDraftRecordV1 }
  | { status: "invalid"; record: null; reason: string }
  | { status: "blocked"; record: null; reason: string };

export type AuthenticatedFutureDraftWriteResult =
  | { status: "saved"; record: AuthenticatedFutureDraftRecordV1 }
  | {
      status: "conflict";
      record: null;
      currentRecord: AuthenticatedFutureDraftRecordV1 | null;
    }
  | { status: "invalid"; record: null; reason: string }
  | { status: "blocked"; record: null; reason: string };

export type AuthenticatedFutureDraftSyncResult =
  | {
      status:
        | "cloud_restored"
        | "equivalent"
        | "guest_transferred"
        | "cloud_cleared"
        | "empty";
      record: AuthenticatedFutureDraftRecordV1 | null;
      draft: GuestDesignDraft | null;
    }
  | {
      status: "conflict";
      record: AuthenticatedFutureDraftRecordV1;
      cloudDraft: GuestDesignDraft;
      guestDraft: GuestDesignDraft;
    }
  | {
      status: "invalid" | "blocked";
      record: null;
      draft: null;
      reason: string;
    };

/**
 * The caller, not draft content, knows whether a local snapshot predates the
 * current page's authenticated cloud authority. Defaulting to a real edit
 * preserves conflict protection for direct callers and future sync paths.
 */
export type AuthenticatedFutureDraftLocalProvenance =
  | "pre_authenticated_cloud_authority"
  | "authenticated_user_edit";

export interface AuthenticatedFutureDraftPersistenceAdapter {
  load(ownerUid: string): Promise<unknown | null>;
  commit(input: {
    ownerUid: string;
    expectedRevision: number | null;
    lifecycleStatus: "active" | "cleared";
    draft?: GuestDesignDraft;
    allowReplaceUnrecoverable?: boolean;
  }): Promise<
    | { status: "saved"; value: unknown }
    | { status: "conflict"; currentValue: unknown | null }
  >;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const toIsoString = (value: unknown): string | null => {
  if (typeof value === "string" && !Number.isNaN(Date.parse(value))) {
    return new Date(value).toISOString();
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (
    isRecord(value) &&
    typeof (value as { toDate?: unknown }).toDate === "function"
  ) {
    const date = (value as { toDate(): Date }).toDate();
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  return null;
};

const stableSerialize = (value: unknown): string => {
  if (Array.isArray(value)) {
    return `[${value.map(stableSerialize).join(",")}]`;
  }
  if (isRecord(value)) {
    return `{${Object.entries(value)
      .filter(([, entry]) => entry !== undefined)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entry]) => `${JSON.stringify(key)}:${stableSerialize(entry)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
};

const inspectForbiddenDraftContent = (
  value: unknown,
  path = "draft",
): string | null => {
  if (typeof value === "string") {
    if (/^(?:data:image|blob:)/i.test(value)) return `${path}:embedded_image`;
    return null;
  }
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      const forbidden = inspectForbiddenDraftContent(value[index], `${path}[${index}]`);
      if (forbidden) return forbidden;
    }
    return null;
  }
  if (!isRecord(value)) return null;
  for (const [key, entry] of Object.entries(value)) {
    if (FORBIDDEN_DRAFT_KEYS.has(key)) return `${path}.${key}`;
    const forbidden = inspectForbiddenDraftContent(entry, `${path}.${key}`);
    if (forbidden) return forbidden;
  }
  return null;
};

export const normalizeAuthenticatedFutureDraft = (
  value: unknown,
): { draft: GuestDesignDraft | null; reason: string | null } => {
  if (!hasAuthoritativeFutureDraftMarker(value)) {
    return { draft: null, reason: "missing_authoritative_future_marker" };
  }
  const forbidden = inspectForbiddenDraftContent(value);
  if (forbidden) {
    return { draft: null, reason: `forbidden_sensitive_content:${forbidden}` };
  }
  const designStyleDraftValidation =
    validateDesignStyleDraftFieldForStorage(value);
  if (designStyleDraftValidation.status === "invalid") {
    return { draft: null, reason: designStyleDraftValidation.reason };
  }
  const garmentTypeValidation = validateGarmentTypeStepSelectionForStorage(value);
  if (garmentTypeValidation.status === "invalid") {
    return { draft: null, reason: garmentTypeValidation.reason };
  }
  try {
    const json = JSON.stringify(value);
    if (new TextEncoder().encode(json).byteLength > MAX_DRAFT_JSON_BYTES) {
      return { draft: null, reason: "future_draft_too_large" };
    }
    const normalized = normalizeGuestDesignDraft(
      JSON.parse(json) as GuestDesignDraft,
    );
    if (!hasAuthoritativeFutureDraftMarker(normalized)) {
      return { draft: null, reason: "normalizer_removed_future_marker" };
    }
    const normalizedDesignStyleDraftValidation =
      validateDesignStyleDraftFieldForStorage(normalized);
    if (normalizedDesignStyleDraftValidation.status === "invalid") {
      return {
        draft: null,
        reason: normalizedDesignStyleDraftValidation.reason,
      };
    }
    const normalizedGarmentTypeValidation =
      validateGarmentTypeStepSelectionForStorage(normalized);
    if (normalizedGarmentTypeValidation.status === "invalid") {
      return {
        draft: null,
        reason: normalizedGarmentTypeValidation.reason,
      };
    }
    const normalizedForbidden = inspectForbiddenDraftContent(normalized);
    if (normalizedForbidden) {
      return {
        draft: null,
        reason: `forbidden_sensitive_content:${normalizedForbidden}`,
      };
    }
    return {
      draft: JSON.parse(JSON.stringify(normalized)) as GuestDesignDraft,
      reason: null,
    };
  } catch {
    return { draft: null, reason: "future_draft_normalization_failed" };
  }
};

export const normalizeAuthenticatedFutureDraftRecord = (
  value: unknown,
): { record: AuthenticatedFutureDraftRecordV1 | null; reason: string | null } => {
  if (
    !isRecord(value) ||
    value.schemaVersion !== AUTHENTICATED_FUTURE_DRAFT_SCHEMA_VERSION ||
    (value.lifecycleStatus !== "active" && value.lifecycleStatus !== "cleared") ||
    !Number.isSafeInteger(value.revision) ||
    (value.revision as number) < 1
  ) {
    return { record: null, reason: "invalid_cloud_record_envelope" };
  }
  const createdAt = toIsoString(value.createdAt as DateLike);
  const updatedAt = toIsoString(value.updatedAt as DateLike);
  if (!createdAt || !updatedAt) {
    return { record: null, reason: "invalid_cloud_record_timestamps" };
  }
  if (value.lifecycleStatus === "cleared") {
    if ("draft" in value) {
      return { record: null, reason: "cleared_record_retains_payload" };
    }
    return {
      record: {
        schemaVersion: 1,
        lifecycleStatus: "cleared",
        revision: value.revision as number,
        createdAt,
        updatedAt,
      },
      reason: null,
    };
  }
  const normalized = normalizeAuthenticatedFutureDraft(value.draft);
  if (!normalized.draft) {
    return { record: null, reason: normalized.reason || "invalid_cloud_draft" };
  }
  return {
    record: {
      schemaVersion: 1,
      lifecycleStatus: "active",
      revision: value.revision as number,
      createdAt,
      updatedAt,
      draft: normalized.draft,
    },
    reason: null,
  };
};

export const areFutureDraftsEquivalent = (
  left: GuestDesignDraft,
  right: GuestDesignDraft,
): boolean => {
  const withoutClientTimestamp = (draft: GuestDesignDraft) => {
    const { updatedAt: _updatedAt, ...content } = draft;
    return content;
  };
  return (
    stableSerialize(withoutClientTimestamp(left)) ===
    stableSerialize(withoutClientTimestamp(right))
  );
};

/** True when local `updatedAt` is a strictly later ISO timestamp than cloud. */
export const isFutureDraftUpdatedAtNewer = (
  local: Pick<GuestDesignDraft, "updatedAt">,
  cloud: Pick<GuestDesignDraft, "updatedAt">,
): boolean => {
  const localMs = Date.parse(local.updatedAt);
  const cloudMs = Date.parse(cloud.updatedAt);
  if (!Number.isFinite(localMs) || !Number.isFinite(cloudMs)) return false;
  return localMs > cloudMs;
};

/**
 * A local draft can be written while the client is still resolving an existing
 * authenticated session. It is not a customer edit when it has not progressed
 * beyond the untouched Step 1 shell. If a cloud draft already exists, letting
 * that shell win would turn a cold refresh into a false conflict and prevent
 * the authenticated draft from hydrating.
 *
 * This deliberately stays narrow: any garment, Fabric, Design Style, legacy
 * source evidence, or non-empty V2 assignment ledger remains a real local
 * draft and follows the existing conflict path.
 */
export const isPristineFutureDesignDraft = (
  draft: GuestDesignDraft,
): boolean => {
  if (draft.currentStageId !== "garment_type") return false;
  if (
    inspectPersistedGarmentTypeStepSelection(draft.garmentTypeSelection)
      .status === "malformed"
  ) {
    return false;
  }
  if (draft.garmentTypeSelection?.garmentTypes.length) return false;
  if (draft.garmentTypeSelection?.selectedPresetIds?.length) return false;
  if (draft.fabricAllocations?.length) return false;
  if (
    draft.selectedFabricCode !== null ||
    draft.selectedStyleId !== null ||
    draft.designSource ||
    draft.confirmedStyleId ||
    draft.confirmedDesignSourceKey ||
    draft.priceActivatedFabricCode ||
    draft.selectedGarment
  ) {
    return false;
  }

  const persistedDesignStyle = inspectPersistedDesignStyleDraft(draft);
  if (persistedDesignStyle.status === "absent") return true;
  return (
    persistedDesignStyle.status === "valid" &&
    !persistedDesignStyle.envelope.migration &&
    Object.keys(persistedDesignStyle.envelope.ledger.assignmentsByGarmentKey)
      .length === 0
  );
};

export const resolveAuthenticatedFutureDraftIdentity = ({
  authResolved,
  firebaseUser,
  customer,
}: {
  authResolved: boolean;
  firebaseUser: Pick<User, "uid" | "email" | "isAnonymous"> | null;
  customer: FutureDraftApplicationCustomer | null;
}): AuthenticatedFutureDraftIdentity => {
  if (!authResolved) return { status: "resolving" };
  if (!firebaseUser || firebaseUser.isAnonymous) {
    return customer
      ? {
          status: "blocked",
          reason: "application_customer_without_firebase_user",
        }
      : { status: "guest" };
  }
  if (!customer) {
    return {
      status: "pending_authenticated",
      ownerUid: firebaseUser.uid,
    };
  }
  if (customer.ownerUid !== firebaseUser.uid) {
    return { status: "blocked", reason: "firebase_uid_mismatch" };
  }
  if (
    firebaseUser.email &&
    customer.email &&
    AuthorizationEngine.getCanonicalEmail(firebaseUser.email) !==
      AuthorizationEngine.getCanonicalEmail(customer.email)
  ) {
    return { status: "blocked", reason: "firebase_email_mismatch" };
  }
  return { status: "authenticated", ownerUid: firebaseUser.uid };
};

export const getAuthenticatedDraftUploadedDesignOwnershipIssue = (
  draft: GuestDesignDraft,
  ownerUid: string,
): string | null => {
  if (draft.uploadedDesignOwnershipTransition?.status === "transfer_required") {
    return "uploaded_design_ownership_transfer_required";
  }
  if (
    isValidUploadedDesignDraftSource(draft.designSource) &&
    draft.designSource.uploadReference.ownerUid !== ownerUid
  ) {
    return "uploaded_design_owner_mismatch";
  }
  const registry = inspectUploadedDesignSourceRegistry(draft);
  if (registry.status === "valid") {
    for (const source of Object.values(
      registry.registry.sourcesByUploadedSourceRef,
    )) {
      if (source.uploadReference.ownerUid !== ownerUid) {
        return "uploaded_design_owner_mismatch";
      }
    }
  }
  return null;
};

const normalizeLoadedValue = (
  value: unknown | null,
  ownerUid: string,
): AuthenticatedFutureDraftLoadResult => {
  if (value === null) return { status: "absent", record: null };
  const normalized = normalizeAuthenticatedFutureDraftRecord(value);
  const ownershipIssue =
    normalized.record?.lifecycleStatus === "active" && normalized.record.draft
      ? getAuthenticatedDraftUploadedDesignOwnershipIssue(
          normalized.record.draft,
          ownerUid,
        )
      : null;
  if (ownershipIssue) {
    return {
      status: "blocked",
      record: null,
      reason: ownershipIssue,
    };
  }
  return normalized.record
    ? { status: "loaded", record: normalized.record }
    : {
        status: "invalid",
        record: null,
        reason: normalized.reason || "invalid_cloud_record",
      };
};

export const createAuthenticatedFutureDraftRepository = ({
  adapter,
  getIdentity,
}: {
  adapter: AuthenticatedFutureDraftPersistenceAdapter;
  getIdentity: () => AuthenticatedFutureDraftIdentity;
}) => {
  const requireOwner = () => {
    const identity = getIdentity();
    return identity.status === "authenticated"
      ? { ownerUid: identity.ownerUid, reason: null }
      : {
          ownerUid: null,
          reason:
            identity.status === "blocked"
              ? identity.reason
              : `identity_${identity.status}`,
        };
  };

  const load = async (): Promise<AuthenticatedFutureDraftLoadResult> => {
    const owner = requireOwner();
    if (!owner.ownerUid) {
      return { status: "blocked", record: null, reason: owner.reason! };
    }
    return normalizeLoadedValue(await adapter.load(owner.ownerUid), owner.ownerUid);
  };

  const write = async ({
    expectedRevision,
    lifecycleStatus,
    draft,
    allowReplaceUnrecoverable = false,
  }: {
    expectedRevision: number | null;
    lifecycleStatus: "active" | "cleared";
    draft?: GuestDesignDraft;
    allowReplaceUnrecoverable?: boolean;
  }): Promise<AuthenticatedFutureDraftWriteResult> => {
    const owner = requireOwner();
    if (!owner.ownerUid) {
      return { status: "blocked", record: null, reason: owner.reason! };
    }
    let normalizedDraft: GuestDesignDraft | undefined;
    if (lifecycleStatus === "active") {
      const normalized = normalizeAuthenticatedFutureDraft(draft);
      if (!normalized.draft) {
        return {
          status: "invalid",
          record: null,
          reason: normalized.reason || "invalid_future_draft",
        };
      }
      normalizedDraft = normalized.draft;
      const ownershipIssue = getAuthenticatedDraftUploadedDesignOwnershipIssue(
        normalizedDraft,
        owner.ownerUid,
      );
      if (ownershipIssue) {
        return {
          status: "blocked",
          record: null,
          reason: ownershipIssue,
        };
      }
    }
    const committed = await adapter.commit({
      ownerUid: owner.ownerUid,
      expectedRevision,
      lifecycleStatus,
      ...(normalizedDraft ? { draft: normalizedDraft } : {}),
      ...(allowReplaceUnrecoverable ? { allowReplaceUnrecoverable: true } : {}),
    });
    if (committed.status === "conflict") {
      const current = normalizeLoadedValue(
        committed.currentValue,
        owner.ownerUid,
      );
      return {
        status: "conflict",
        record: null,
        currentRecord: current.status === "loaded" ? current.record : null,
      };
    }
    const normalizedRecord = normalizeAuthenticatedFutureDraftRecord(
      committed.value,
    );
    return normalizedRecord.record
      ? { status: "saved", record: normalizedRecord.record }
      : {
          status: "invalid",
          record: null,
          reason: normalizedRecord.reason || "invalid_saved_record",
        };
  };

  const save = (draft: GuestDesignDraft, expectedRevision: number | null) =>
    write({ expectedRevision, lifecycleStatus: "active", draft });

  const clear = (expectedRevision: number | null) =>
    write({ expectedRevision, lifecycleStatus: "cleared" });

  /**
   * Explicitly requested fresh-start recovery for an invalid or blocked cloud
   * draft whose payload could not be loaded normally.
   */
  const clearUnrecoverable = async () => {
    const owner = requireOwner();
    if (!owner.ownerUid) {
      return {
        status: "blocked" as const,
        record: null,
        reason: owner.reason!,
      };
    }
    const raw = await adapter.load(owner.ownerUid);
    const rawRevision =
      isRecord(raw) &&
      Number.isSafeInteger(raw.revision) &&
      (raw.revision as number) >= 1
        ? (raw.revision as number)
        : null;
    return write({
      expectedRevision: rawRevision,
      lifecycleStatus: "cleared",
      allowReplaceUnrecoverable: true,
    });
  };

  const synchronize = async (
    guestDraftValue: unknown | null,
    {
      localDraftProvenance = "authenticated_user_edit",
    }: {
      localDraftProvenance?: AuthenticatedFutureDraftLocalProvenance;
    } = {},
  ): Promise<AuthenticatedFutureDraftSyncResult> => {
    const guest =
      guestDraftValue === null
        ? { draft: null, reason: null }
        : normalizeAuthenticatedFutureDraft(guestDraftValue);
    if (guestDraftValue !== null && !guest.draft) {
      return {
        status: "invalid",
        record: null,
        draft: null,
        reason: `invalid_guest_draft:${guest.reason}`,
      };
    }
    const owner = requireOwner();
    if (!owner.ownerUid) {
      return {
        status: "blocked",
        record: null,
        draft: null,
        reason: owner.reason!,
      };
    }
    if (guest.draft) {
      const ownershipIssue = getAuthenticatedDraftUploadedDesignOwnershipIssue(
        guest.draft,
        owner.ownerUid,
      );
      if (ownershipIssue) {
        return {
          status: "blocked",
          record: null,
          draft: null,
          reason: ownershipIssue,
        };
      }
    }
    const cloud = await load();
    if (cloud.status === "blocked" || cloud.status === "invalid") {
      return {
        status: cloud.status,
        record: null,
        draft: null,
        reason: cloud.reason,
      };
    }
    const resolvePresentCloud = (
      record: AuthenticatedFutureDraftRecordV1,
    ): AuthenticatedFutureDraftSyncResult => {
      if (record.lifecycleStatus === "cleared") {
        return { status: "cloud_cleared", record, draft: null };
      }
      const cloudDraft = record.draft!;
      if (!guest.draft) {
        return { status: "cloud_restored", record, draft: cloudDraft };
      }
      if (areFutureDraftsEquivalent(cloudDraft, guest.draft)) {
        return { status: "equivalent", record, draft: cloudDraft };
      }
      if (localDraftProvenance === "pre_authenticated_cloud_authority") {
        return { status: "cloud_restored", record, draft: cloudDraft };
      }
      if (isPristineFutureDesignDraft(guest.draft)) {
        return { status: "cloud_restored", record, draft: cloudDraft };
      }
      return {
        status: "conflict",
        record,
        cloudDraft,
        guestDraft: guest.draft,
      };
    };
    const transferGuestOverCloud = async (
      record: AuthenticatedFutureDraftRecordV1,
      localDraft: GuestDesignDraft,
    ): Promise<AuthenticatedFutureDraftSyncResult> => {
      try {
        const transferred = await save(localDraft, record.revision);
        if (transferred.status === "saved") {
          return {
            status: "guest_transferred",
            record: transferred.record,
            draft: transferred.record.draft || localDraft,
          };
        }
        if (transferred.status === "conflict") {
          const racedCloud = await load();
          if (racedCloud.status === "loaded") {
            return resolvePresentCloud(racedCloud.record);
          }
        }
        // Hydrate the newer local draft even if the cloud write raced; autosave retries.
        return {
          status: "cloud_restored",
          record,
          draft: localDraft,
        };
      } catch {
        // Keep the newer local draft for hydrate; autosave retries the cloud write.
        return {
          status: "cloud_restored",
          record,
          draft: localDraft,
        };
      }
    };
    if (cloud.status === "absent") {
      if (!guest.draft) {
        return { status: "empty", record: null, draft: null };
      }
      const transferred = await save(guest.draft, null);
      if (transferred.status !== "saved") {
        if (transferred.status === "conflict") {
          const racedCloud = await load();
          if (racedCloud.status === "loaded") {
            return resolvePresentCloud(racedCloud.record);
          }
          return {
            status: racedCloud.status === "absent" ? "invalid" : racedCloud.status,
            record: null,
            draft: null,
            reason:
              racedCloud.status === "absent"
                ? "cloud_record_disappeared_after_conflict"
                : racedCloud.reason,
          };
        }
        return {
              status: transferred.status,
              record: null,
              draft: null,
              reason: transferred.reason,
            };
      }
      return {
        status: "guest_transferred",
        record: transferred.record,
        draft: transferred.record.draft || null,
      };
    }
    const cloudRecord = cloud.record;
    if (
      cloudRecord.lifecycleStatus === "active" &&
      cloudRecord.draft &&
      guest.draft &&
      !areFutureDraftsEquivalent(cloudRecord.draft, guest.draft) &&
      isFutureDraftUpdatedAtNewer(guest.draft, cloudRecord.draft)
    ) {
      return transferGuestOverCloud(cloudRecord, guest.draft);
    }
    const resolved = resolvePresentCloud(cloudRecord);
    return resolved;
  };

  return { load, save, clear, clearUnrecoverable, synchronize };
};

type BaseAuthenticatedFutureDraftRepository = ReturnType<
  typeof createAuthenticatedFutureDraftRepository
>;

export type AuthenticatedFutureDraftRepository = Omit<
  BaseAuthenticatedFutureDraftRepository,
  "clearUnrecoverable"
> &
  Partial<Pick<BaseAuthenticatedFutureDraftRepository, "clearUnrecoverable">>;

const createFirestoreAdapter = (
  firestore: Firestore,
  now: () => Date = () => new Date(),
): AuthenticatedFutureDraftPersistenceAdapter => ({
  async load(ownerUid) {
    const snapshot = await getDoc(
      doc(firestore, AUTHENTICATED_FUTURE_DRAFT_COLLECTION, ownerUid),
    );
    return snapshot.exists() ? snapshot.data() : null;
  },
  async commit({
    ownerUid,
    expectedRevision,
    lifecycleStatus,
    draft,
    allowReplaceUnrecoverable = false,
  }) {
    const reference = doc(
      firestore,
      AUTHENTICATED_FUTURE_DRAFT_COLLECTION,
      ownerUid,
    );
    return runTransaction(firestore, async (transaction) => {
      const snapshot = await transaction.get(reference);
      const currentValue = snapshot.exists() ? snapshot.data() : null;
      const current = normalizeLoadedValue(currentValue, ownerUid);
      const canRecoverClear =
        allowReplaceUnrecoverable && lifecycleStatus === "cleared";
      if (snapshot.exists() && current.status !== "loaded" && !canRecoverClear) {
        return { status: "conflict" as const, currentValue };
      }
      const rawRevision =
        isRecord(currentValue) &&
        Number.isSafeInteger(currentValue.revision) &&
        (currentValue.revision as number) >= 1
          ? (currentValue.revision as number)
          : null;
      const currentRevision =
        current.status === "loaded"
          ? current.record.revision
          : canRecoverClear
            ? rawRevision
            : null;
      if (snapshot.exists() && currentRevision === null) {
        return { status: "conflict" as const, currentValue };
      }
      if (!canRecoverClear && currentRevision !== expectedRevision) {
        return { status: "conflict" as const, currentValue };
      }
      const hasExistingCreatedAt =
        snapshot.exists() &&
        isRecord(currentValue) &&
        currentValue.createdAt !== undefined &&
        currentValue.createdAt !== null;
      if (snapshot.exists() && !hasExistingCreatedAt) {
        return { status: "conflict" as const, currentValue };
      }
      const revision = (currentRevision || 0) + 1;
      const clientNow = now().toISOString();
      const value: DocumentData = {
        schemaVersion: AUTHENTICATED_FUTURE_DRAFT_SCHEMA_VERSION,
        lifecycleStatus,
        revision,
        createdAt:
          snapshot.exists() && isRecord(currentValue)
            ? currentValue.createdAt
            : serverTimestamp(),
        updatedAt: serverTimestamp(),
        ...(lifecycleStatus === "active" ? { draft } : {}),
      };
      transaction.set(reference, value);
      return {
        status: "saved" as const,
        value: {
          ...value,
          createdAt:
            current.status === "loaded" ? current.record.createdAt : clientNow,
          updatedAt: clientNow,
        },
      };
    });
  },
});

export const loadAuthenticatedCloudDraftForOwner = async (
  ownerUid: string,
  firestore: Firestore = db,
): Promise<AuthenticatedFutureDraftLoadResult> => {
  if (!ownerUid) {
    return {
      status: "blocked",
      record: null,
      reason: "application_customer_without_firebase_user",
    };
  }
  try {
    const raw = await createFirestoreAdapter(firestore).load(ownerUid);
    return normalizeLoadedValue(raw, ownerUid);
  } catch {
    return {
      status: "blocked",
      record: null,
      reason: "cloud_draft_load_failed",
    };
  }
};

export const createFirebaseAuthenticatedFutureDraftRepository = ({
  customer,
  authResolved,
  firebaseUser = auth.currentUser,
}: {
  customer: FutureDraftApplicationCustomer | null;
  authResolved: boolean;
  firebaseUser?: User | null;
}): AuthenticatedFutureDraftRepository =>
  createAuthenticatedFutureDraftRepository({
    adapter: createFirestoreAdapter(db),
    getIdentity: () =>
      resolveAuthenticatedFutureDraftIdentity({
        authResolved,
        firebaseUser,
        customer,
      }),
  });
