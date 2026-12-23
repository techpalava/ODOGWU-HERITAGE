import type { Fabric } from "../types.js";

/**
 * Matches CLIENT_IMAGE_ERROR_FABRIC_CODE_PATTERN and Firestore document ID rules.
 */
export const FABRIC_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/;

export interface FabricCodeValidationResult {
  valid: boolean;
  normalized: string;
  error: string | null;
}

export interface FabricCodeSuggestion {
  suggestedCode: string;
  missingGapCodes: string[];
  nextSequentialCode: string;
}

export const normalizeFabricCode = (raw: string): string =>
  (raw || "").trim().toUpperCase();

export const parseOdgFabricCodeNumber = (code: string): number | null => {
  const match = /^ODG-(\d+)$/i.exec((code || "").trim());
  if (!match) return null;
  const num = Number.parseInt(match[1], 10);
  if (!Number.isSafeInteger(num) || num <= 0) return null;
  return num;
};

export const formatOdgFabricCode = (num: number): string =>
  `ODG-${String(num).padStart(3, "0")}`;

export const validateFabricCode = (
  raw: string,
  existingFabrics: readonly Pick<Fabric, "id" | "code">[],
  options: { excludeDocId?: string | null } = {},
): FabricCodeValidationResult => {
  const normalized = normalizeFabricCode(raw);
  if (!normalized || normalized === "GENERATING...") {
    return {
      valid: false,
      normalized,
      error: "Fabric Code is required.",
    };
  }
  if (
    !FABRIC_CODE_PATTERN.test(normalized) ||
    normalized === "." ||
    normalized === ".." ||
    /^__.*__$/.test(normalized)
  ) {
    return {
      valid: false,
      normalized,
      error:
        "Use 1–40 letters, numbers, hyphens, underscores, or periods (starting with a letter or number).",
    };
  }

  const excluded = options.excludeDocId?.trim().toUpperCase() || null;
  const duplicate = existingFabrics.some((fabric) => {
    const docId = (fabric.id || fabric.code || "").trim().toUpperCase();
    if (excluded && docId === excluded) {
      return false;
    }
    const codeUpper = (fabric.code || "").trim().toUpperCase();
    const idUpper = (fabric.id || "").trim().toUpperCase();
    return codeUpper === normalized || idUpper === normalized;
  });

  if (duplicate) {
    return {
      valid: false,
      normalized,
      error: `Fabric code "${normalized}" already exists.`,
    };
  }

  return {
    valid: true,
    normalized,
    error: null,
  };
};

export const getHighestOdgFabricCodeNumber = (
  existingFabrics: readonly Pick<Fabric, "code">[],
  sequenceCurrent = 0,
): number => {
  let maxNum =
    typeof sequenceCurrent === "number" &&
    Number.isFinite(sequenceCurrent) &&
    sequenceCurrent > 0
      ? Math.floor(sequenceCurrent)
      : 0;

  for (const fabric of existingFabrics) {
    const parsed = parseOdgFabricCodeNumber(fabric.code);
    if (parsed !== null && parsed > maxNum) {
      maxNum = parsed;
    }
  }
  return maxNum;
};

export const findMissingOdgFabricCodes = (
  existingFabrics: readonly Pick<Fabric, "code">[],
  sequenceCurrent = 0,
): string[] => {
  const maxNum = getHighestOdgFabricCodeNumber(existingFabrics, sequenceCurrent);
  if (maxNum <= 0) return [];

  const usedNumbers = new Set<number>();
  for (const fabric of existingFabrics) {
    const parsed = parseOdgFabricCodeNumber(fabric.code);
    if (parsed !== null) {
      usedNumbers.add(parsed);
    }
  }

  const missing: string[] = [];
  for (let num = 1; num <= maxNum; num += 1) {
    if (!usedNumbers.has(num)) {
      missing.push(formatOdgFabricCode(num));
    }
  }
  return missing;
};

export const getNextSequentialOdgFabricCode = (
  existingFabrics: readonly Pick<Fabric, "code">[],
  sequenceCurrent = 0,
): string => {
  const maxNum = getHighestOdgFabricCodeNumber(existingFabrics, sequenceCurrent);
  return formatOdgFabricCode(maxNum + 1);
};

export const suggestInitialFabricCode = (
  existingFabrics: readonly Pick<Fabric, "code">[],
  sequenceCurrent = 0,
): FabricCodeSuggestion => {
  const missingGapCodes = findMissingOdgFabricCodes(
    existingFabrics,
    sequenceCurrent,
  );
  const nextSequentialCode = getNextSequentialOdgFabricCode(
    existingFabrics,
    sequenceCurrent,
  );
  return {
    suggestedCode: missingGapCodes[0] ?? nextSequentialCode,
    missingGapCodes,
    nextSequentialCode,
  };
};

export const compareFabricCodesForAdmin = (
  a: Pick<Fabric, "code">,
  b: Pick<Fabric, "code">,
): number => {
  const numA = parseOdgFabricCodeNumber(a.code);
  const numB = parseOdgFabricCodeNumber(b.code);

  if (numA !== null && numB !== null) {
    return numA - numB;
  }
  if (numA !== null) return -1;
  if (numB !== null) return 1;

  return (a.code || "").localeCompare(b.code || "", undefined, {
    numeric: true,
    sensitivity: "base",
  });
};

export interface FabricTransactionOps {
  getFabricExists: (docId: string) => Promise<boolean>;
  getSequenceCurrent: () => Promise<number>;
  setFabric: (docId: string, data: Record<string, unknown>) => void;
  deleteFabric: (docId: string) => void;
  setSequenceCurrent: (nextCurrent: number) => void;
}

/**
 * Executes an atomic create or rename move for a Fabric record.
 * All reads happen before writes to satisfy Firestore transaction rules.
 */
export async function executeFabricCodeTransaction(
  ops: FabricTransactionOps,
  params: {
    isNewRecord: boolean;
    previousDocId: string;
    targetCode: string;
    sanitizedFabric: Record<string, unknown>;
  },
): Promise<void> {
  const { isNewRecord, previousDocId, targetCode, sanitizedFabric } = params;
  const isRename = !isNewRecord && previousDocId !== targetCode;

  if (isNewRecord) {
    const [targetExists, currentSeq] = await Promise.all([
      ops.getFabricExists(targetCode),
      ops.getSequenceCurrent(),
    ]);
    if (targetExists) {
      throw new Error(`Fabric code "${targetCode}" already exists.`);
    }
    ops.setFabric(targetCode, sanitizedFabric);
    const parsedNum = parseOdgFabricCodeNumber(targetCode);
    if (parsedNum !== null && parsedNum > currentSeq) {
      ops.setSequenceCurrent(parsedNum);
    }
    return;
  }

  if (isRename) {
    const [oldExists, newExists, currentSeq] = await Promise.all([
      ops.getFabricExists(previousDocId),
      ops.getFabricExists(targetCode),
      ops.getSequenceCurrent(),
    ]);
    if (!oldExists) {
      throw new Error(`Original fabric "${previousDocId}" no longer exists.`);
    }
    if (newExists) {
      throw new Error(`Fabric code "${targetCode}" already exists.`);
    }
    ops.setFabric(targetCode, sanitizedFabric);
    ops.deleteFabric(previousDocId);
    const parsedNum = parseOdgFabricCodeNumber(targetCode);
    if (parsedNum !== null && parsedNum > currentSeq) {
      ops.setSequenceCurrent(parsedNum);
    }
  }
}
