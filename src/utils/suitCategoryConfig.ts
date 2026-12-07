import type { FabricGarmentType, Step1GarmentCardPresetId } from "../types.js";

/** Suit garment types (canonical physical pieces for Suits category). */
export const SUIT_GARMENT_TYPES = ["suit_jacket", "waistcoat"] as const;

/** Type guard for suit garment types. */
export const isSuitGarmentType = (
  value: FabricGarmentType,
): value is (typeof SUIT_GARMENT_TYPES)[number] =>
  SUIT_GARMENT_TYPES.includes(value as (typeof SUIT_GARMENT_TYPES)[number]);

/** Step 1 Suit bundle definitions (canonical capacity & preset authority). */
export interface SuitStep1Bundle {
  id: string;
  label: string;
  pieces: readonly FabricGarmentType[];
  /** Total internal fabric units (half-fabric units). */
  fabricUnits: number;
  /** Step 1 preset IDs that this bundle adds. */
  presetIds: readonly Step1GarmentCardPresetId[];
}

export const SUIT_STEP1_BUNDLES: readonly SuitStep1Bundle[] = [
  {
    id: "suit_jacket_standalone",
    label: "Suit Jacket / Blazer",
    pieces: ["suit_jacket"],
    fabricUnits: 2, // 2 internal units = 1 full fabric
    presetIds: ["male_suit_jacket"],
  },
  {
    id: "suit_two_piece",
    label: "2-Piece Suit",
    pieces: ["suit_jacket", "trouser"],
    fabricUnits: 3, // 3 internal units = 1.5 fabrics
    presetIds: ["male_suit_jacket", "trouser"],
  },
  {
    id: "suit_three_piece",
    label: "3-Piece Suit",
    pieces: ["suit_jacket", "waistcoat", "trouser"],
    fabricUnits: 4, // 4 internal units = 2 fabrics
    presetIds: ["male_suit_jacket", "male_waistcoat", "trouser"],
  },
  {
    id: "suit_womens_skirt_set",
    label: "Women's Skirt Suit",
    pieces: ["suit_jacket", "skirt"],
    fabricUnits: 3, // 3 internal units = 1.5 fabrics
    presetIds: ["female_suit_jacket", "skirt"],
  },
] as const;

export type SuitStep1SubGroupId = "male_suit" | "female_suit";

export interface SuitStep1QuickAddSet {
  readonly id: string;
  readonly label: string;
  readonly summary: string;
  readonly pieces: readonly FabricGarmentType[];
  readonly presetIds: readonly Step1GarmentCardPresetId[];
  readonly fabricUnits: number;
}

export interface SuitStep1BottomPieceToggle {
  readonly presetId: Extract<
    Step1GarmentCardPresetId,
    "trouser" | "female_suit_trouser" | "skirt" | "long_skirt"
  >;
  readonly label: string;
}

export type FemaleSuitTrouserFitOptionId = "trouser_fit_slim" | "trouser_fit_loose";

export const DEFAULT_FEMALE_SUIT_TROUSER_FIT_OPTION_ID: FemaleSuitTrouserFitOptionId =
  "trouser_fit_slim";

export const FEMALE_SUIT_TROUSER_FIT_OPTIONS: readonly {
  readonly optionId: FemaleSuitTrouserFitOptionId;
  readonly label: string;
}[] = [
  { optionId: "trouser_fit_slim", label: "Slim Fit" },
  { optionId: "trouser_fit_loose", label: "Loose Fit" },
];

export interface SuitStep1SubGroupControls {
  readonly subGroupId: SuitStep1SubGroupId;
  readonly sets: readonly SuitStep1QuickAddSet[];
  readonly bottomPieceToggles: readonly SuitStep1BottomPieceToggle[];
}

/**
 * Authoritative Step 1 Suits subgroup quick-add sets and bottom-piece toggles.
 * - Male Suit: 2-Piece (Top + Trouser), 3-Piece (Top + Waistcoat + Trouser), plus Trouser Only.
 *   Waistcoat is strictly Male-only and rendered as a card inside the Male Suit subgroup.
 * - Female Suit: Trouser Suit, Standard Skirt Suit, Long Skirt Suit, plus Trouser / Standard Skirt /
 *   Long Skirt individual toggles. Zero Waistcoat options appear inside Female Suit.
 */
export const SUIT_STEP1_SUBGROUP_CONTROLS: Readonly<
  Record<SuitStep1SubGroupId, SuitStep1SubGroupControls>
> = {
  male_suit: {
    subGroupId: "male_suit",
    sets: [
      {
        id: "male_two_piece",
        label: "Male 2-Piece Suit",
        summary: "Top + Trouser",
        pieces: ["suit_jacket", "trouser"],
        presetIds: ["male_suit_jacket", "trouser"],
        fabricUnits: 3,
      },
      {
        id: "male_three_piece",
        label: "Male 3-Piece Suit",
        summary: "Top + Waistcoat + Trouser",
        pieces: ["suit_jacket", "waistcoat", "trouser"],
        presetIds: ["male_suit_jacket", "male_waistcoat", "trouser"],
        fabricUnits: 4,
      },
    ],
    bottomPieceToggles: [
      { presetId: "trouser", label: "Trouser Only" },
    ],
  },
  female_suit: {
    subGroupId: "female_suit",
    sets: [
      {
        id: "female_trouser_suit",
        label: "Female Trouser Suit",
        summary: "Top + Trouser",
        pieces: ["suit_jacket", "trouser"],
        presetIds: ["female_suit_jacket", "female_suit_trouser"],
        fabricUnits: 3,
      },
      {
        id: "female_standard_skirt_suit",
        label: "Female Standard Skirt Suit",
        summary: "Top + Standard Skirt",
        pieces: ["suit_jacket", "skirt"],
        presetIds: ["female_suit_jacket", "skirt"],
        fabricUnits: 3,
      },
      {
        id: "female_long_skirt_suit",
        label: "Female Long Skirt Suit",
        summary: "Top + Long Skirt",
        pieces: ["suit_jacket", "long_skirt"],
        presetIds: ["female_suit_jacket", "long_skirt"],
        fabricUnits: 3,
      },
    ],
    bottomPieceToggles: [
      { presetId: "female_suit_trouser", label: "Trouser Only" },
      { presetId: "skirt", label: "Standard Skirt Only" },
      { presetId: "long_skirt", label: "Long Skirt Only" },
    ],
  },
};

export const SUIT_STEP1_ALL_QUICK_ADD_SETS: readonly SuitStep1QuickAddSet[] = [
  ...SUIT_STEP1_SUBGROUP_CONTROLS.male_suit.sets,
  ...SUIT_STEP1_SUBGROUP_CONTROLS.female_suit.sets,
];

/** Get total fabric units for a suit bundle by ID. */
export const getSuitBundleFabricUnits = (bundleId: string): number | undefined => {
  const bundle = SUIT_STEP1_BUNDLES.find((b) => b.id === bundleId);
  return bundle?.fabricUnits;
};
