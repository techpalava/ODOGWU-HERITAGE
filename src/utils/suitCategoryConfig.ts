import type { FabricGarmentType } from "../types.js";

/** Suit garment types (canonical physical pieces for Suits category). */
export const SUIT_GARMENT_TYPES = ["suit_jacket", "waistcoat"] as const;

/** Type guard for suit garment types. */
export const isSuitGarmentType = (value: FabricGarmentType): value is (typeof SUIT_GARMENT_TYPES)[number] =>
  SUIT_GARMENT_TYPES.includes(value as (typeof SUIT_GARMENT_TYPES)[number]);

/** Step 1 Suit bundle definitions (Phase 1 scaffolding, ready for Phase 3 UI wiring). */
export interface SuitStep1Bundle {
  id: string;
  label: string;
  pieces: readonly FabricGarmentType[];
  /** Total internal fabric units (half-fabric units). */
  fabricUnits: number;
}

export const SUIT_STEP1_BUNDLES: readonly SuitStep1Bundle[] = [
  {
    id: "suit_jacket_standalone",
    label: "Suit Jacket / Blazer",
    pieces: ["suit_jacket"],
    fabricUnits: 2, // 2 internal units = 1 full fabric
  },
  {
    id: "suit_two_piece",
    label: "2-Piece Suit",
    pieces: ["suit_jacket", "trouser"],
    fabricUnits: 3, // 3 internal units = 1.5 fabrics
  },
  {
    id: "suit_three_piece",
    label: "3-Piece Suit",
    pieces: ["suit_jacket", "waistcoat", "trouser"],
    fabricUnits: 4, // 4 internal units = 2 fabrics
  },
  {
    id: "suit_womens_skirt_set",
    label: "Women's Skirt Suit",
    pieces: ["suit_jacket", "skirt"],
    fabricUnits: 3, // 3 internal units = 1.5 fabrics
  },
] as const;

/** Get total fabric units for a suit bundle by ID. */
export const getSuitBundleFabricUnits = (bundleId: string): number | undefined => {
  const bundle = SUIT_STEP1_BUNDLES.find((b) => b.id === bundleId);
  return bundle?.fabricUnits;
};
