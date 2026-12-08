import {
  CustomDetailDemographic,
  CustomDetailGarmentGroup,
  CustomDetailOption,
  CustomDetailSelectionGroup,
  FabricGarmentType,
} from "../types.js";
import {
  DRESS_LONG_LENGTH_LONG_SLEEVE_OPTION_ID,
  DRESS_LONG_LENGTH_MID_OR_LONG_SLEEVE_PRICE_CENTS,
  DRESS_LONG_LENGTH_MID_SLEEVE_OPTION_ID,
  DRESS_STANDARD_LONG_SLEEVE_OPTION_ID,
  DRESS_STANDARD_MID_OR_LONG_SLEEVE_PRICE_CENTS,
  DRESS_STANDARD_MID_SLEEVE_OPTION_ID,
  SHIRT_LONG_LENGTH_LONG_SLEEVE_OPTION_ID,
  SHIRT_LONG_LENGTH_LONG_SLEEVE_PRICE_CENTS,
  SHIRT_STANDARD_LONG_SLEEVE_OPTION_ID,
  SHIRT_STANDARD_LONG_SLEEVE_PRICE_CENTS,
} from "../utils/sleeveConstruction.js";
import { FABRIC_GARMENT_CAPACITY_UNITS } from "./StyleFabricCapacityConfig.js";

export type Demographic = CustomDetailDemographic;
export type GarmentGroup = CustomDetailGarmentGroup;
export type SelectionGroup = CustomDetailSelectionGroup;

export type StandardCustomDetailSelectionGroup = Exclude<
  CustomDetailSelectionGroup,
  | "shirt_additional"
  | "dress_additional"
  | "neck_additional"
  | "trouser_additional"
  | "standard_shorts_additional"
  | "bum_shorts_additional"
  | "skirt_additional"
  | "personalized_additional"
>;

export const CUSTOM_DETAIL_SELECTION_GROUPS: StandardCustomDetailSelectionGroup[] = [
  "additional_physical_garment",
  "shirt_construction",
  "shirt_pockets",
  "dress_construction",
  "dress_pockets",
  "neck_design",
  "standard_shorts_fastening",
  "standard_shorts_pockets",
  "bum_shorts_fastening",
  "bum_shorts_pockets",
  "trouser_fastening",
  "trouser_fit",
  "trouser_pockets",
  "skirt_length",
  "skirt_pockets",
  "suit_jacket_construction",
  "suit_jacket_lapel",
  "suit_jacket_vents",
  "suit_jacket_pockets",
  "suit_jacket_lining",
  "waistcoat_construction",
  "waistcoat_pockets",
  "crop_blazer_construction",
];

export const CUSTOM_DETAIL_SELECTION_GROUP_ORDER: Readonly<
  Record<StandardCustomDetailSelectionGroup, number>
> = {
  additional_physical_garment: 5,
  shirt_construction: 10,
  shirt_pockets: 20,
  dress_construction: 30,
  dress_pockets: 40,
  neck_design: 50,
  skirt_length: 60,
  skirt_pockets: 70,
  bum_shorts_fastening: 80,
  bum_shorts_pockets: 90,
  trouser_fastening: 100,
  trouser_fit: 105,
  trouser_pockets: 110,
  standard_shorts_fastening: 120,
  standard_shorts_pockets: 130,
  suit_jacket_construction: 140,
  suit_jacket_lapel: 150,
  suit_jacket_vents: 160,
  suit_jacket_pockets: 170,
  suit_jacket_lining: 180,
  waistcoat_construction: 190,
  waistcoat_pockets: 200,
  crop_blazer_construction: 210,
};

export const CUSTOM_DETAIL_OPTION_ORDER: Readonly<Record<string, number>> = {
  additional_garment_shirt: 10,
  additional_garment_trouser: 20,
  additional_garment_skirt: 30,
  additional_garment_standard_shorts: 40,
  additional_garment_bum_shorts: 50,
  additional_garment_dress: 60,
  additional_garment_kaftan: 70,
  additional_garment_full_length_gown: 80,
  additional_garment_suit_jacket: 90,
  additional_garment_waistcoat: 100,
  additional_garment_crop_blazer: 110,
  shirt_std_short: 10,
  shirt_std_midlong: 20,
  shirt_long_short: 30,
  shirt_long_midlong: 40,
  shirt_pocket_1: 10,
  shirt_pocket_2: 20,
  shirt_pocket_0: 30,
  dress_std_sleeveless: 10,
  dress_std_short: 20,
  dress_std_mid: 28,
  dress_std_long: 29,
  dress_std_midlong: 30,
  dress_long_sleeveless: 40,
  dress_long_short: 50,
  dress_long_mid: 58,
  dress_long_long: 59,
  dress_long_midlong: 60,
  dress_pocket_1: 10,
  dress_pocket_multi: 20,
  dress_pocket_0: 30,
  neck_no_round: 10,
  neck_no_v: 20,
  neck_no_u: 30,
  neck_vert_round: 40,
  neck_vert_v: 50,
  neck_vert_u: 60,
  neck_flat_round: 70,
  neck_flat_v: 80,
  neck_flat_u: 90,
  shorts_std_rope: 10,
  shorts_std_elastic: 20,
  shorts_std_belt: 30,
  shorts_std_rope_elastic: 40,
  shorts_std_pocket_regular: 10,
  shorts_std_pocket_back: 20,
  shorts_std_pocket_none: 30,
  bum_rope: 10,
  bum_elastic: 20,
  bum_belt: 30,
  bum_rope_elastic: 40,
  bum_pocket_regular: 10,
  bum_pocket_back: 20,
  bum_pocket_none: 30,
  trouser_rope: 10,
  trouser_elastic: 20,
  trouser_belt: 30,
  trouser_rope_elastic: 40,
  trouser_fit_slim: 10,
  trouser_fit_loose: 20,
  trouser_pocket_regular: 10,
  trouser_pocket_back: 20,
  trouser_pocket_none: 30,
  skirt_std: 10,
  skirt_long: 20,
  skirt_pocket_1: 10,
  skirt_pocket_2: 20,
  skirt_pocket_none: 30,
};

export const CUSTOM_DETAIL_SELECTION_GROUP_PRESENTATION: Readonly<
  Record<
    StandardCustomDetailSelectionGroup,
    { title: string; description?: string }
  >
> = {
  additional_physical_garment: {
    title: "Optional Extra Garment",
    description: "Add an extra garment to your design if required.",
  },
  shirt_construction: { title: "Shirt Length and Sleeve Length" },
  shirt_pockets: { title: "Shirt Pockets" },
  dress_construction: {
    title: "Dress Length and Sleeve Length",
  },
  dress_pockets: { title: "Dress Pockets" },
  neck_design: { title: "Neck Design" },
  standard_shorts_fastening: {
    title: "Fastening",
    description: "Just above the Knee",
  },
  standard_shorts_pockets: {
    title: "Pockets",
    description: "Just above the Knee",
  },
  bum_shorts_fastening: {
    title: "Fastening",
    description: "Just below the Crotch (At Lap level)",
  },
  bum_shorts_pockets: {
    title: "Pockets",
    description: "Just below the Crotch (At Lap level)",
  },
  trouser_fastening: {
    title: "Fastening",
    description: "Up to the ankle",
  },
  trouser_fit: {
    title: "Trouser Fit",
    description: "Up to the ankle",
  },
  trouser_pockets: {
    title: "Pockets",
    description: "Up to the ankle",
  },
  skirt_length: {
    title: "Length",
  },
  skirt_pockets: {
    title: "Pockets",
  },
  suit_jacket_construction: {
    title: "Suit Jacket Construction",
  },
  suit_jacket_lapel: {
    title: "Lapel Style",
  },
  suit_jacket_vents: {
    title: "Back Vents",
  },
  suit_jacket_pockets: {
    title: "Pockets",
  },
  suit_jacket_lining: {
    title: "Jacket Lining",
  },
  waistcoat_construction: {
    title: "Waistcoat Construction",
  },
  waistcoat_pockets: {
    title: "Pockets",
  },
  crop_blazer_construction: {
    title: "Crop Blazer Construction",
  },
};

export type NeckDesignSubcategory =
  | "No Collar"
  | "Vertical Collar"
  | "Flat Collar";

export const NECK_DESIGN_SUBCATEGORY_ORDER: readonly NeckDesignSubcategory[] = [
  "No Collar",
  "Vertical Collar",
  "Flat Collar",
];

export const NECK_DESIGN_SUBCATEGORY_BY_OPTION_ID: Readonly<
  Record<string, NeckDesignSubcategory>
> = {
  neck_no_round: "No Collar",
  neck_no_v: "No Collar",
  neck_no_u: "No Collar",
  neck_vert_round: "Vertical Collar",
  neck_vert_v: "Vertical Collar",
  neck_vert_u: "Vertical Collar",
  neck_flat_round: "Flat Collar",
  neck_flat_v: "Flat Collar",
  neck_flat_u: "Flat Collar",
};

export type CustomDetailParentSectionId =
  | "additional_garment"
  | "shirt"
  | "dress"
  | "neck"
  | "standard_shorts"
  | "bum_shorts"
  | "trousers"
  | "skirts"
  | "suit_jacket"
  | "waistcoat"
  | "crop_blazer";

export const CUSTOM_DETAIL_PARENT_SECTION_ORDER: readonly CustomDetailParentSectionId[] = [
  "additional_garment",
  "shirt",
  "dress",
  "neck",
  "skirts",
  "bum_shorts",
  "trousers",
  "standard_shorts",
  "suit_jacket",
  "waistcoat",
  "crop_blazer"
];

export const CUSTOM_DETAIL_PARENT_SECTION_PRESENTATION: Readonly<
  Record<CustomDetailParentSectionId, { title: string }>
> = {
  additional_garment: { title: "OPTIONAL EXTRA GARMENT" },
  shirt: { title: "SHIRT" },
  dress: { title: "DRESS (LADIES)" },
  neck: { title: "NECK DESIGN" },
  standard_shorts: { title: "STANDARD NIKKA SHORTS" },
  bum_shorts: { title: "STANDARD BUM SHORTS" },
  trousers: { title: "LEG PANTS (TROUSER)" },
  skirts: { title: "SKIRTS (LADIES)" },
  suit_jacket: { title: "SUIT JACKET" },
  waistcoat: { title: "WAISTCOAT" },
  crop_blazer: { title: "CROP BLAZER" },
};

export const CUSTOM_DETAIL_SELECTION_GROUP_TO_PARENT_SECTION: Readonly<
  Record<StandardCustomDetailSelectionGroup, CustomDetailParentSectionId>
> = {
  additional_physical_garment: "additional_garment",
  shirt_construction: "shirt",
  shirt_pockets: "shirt",
  dress_construction: "dress",
  dress_pockets: "dress",
  neck_design: "neck",
  standard_shorts_fastening: "standard_shorts",
  standard_shorts_pockets: "standard_shorts",
  bum_shorts_fastening: "bum_shorts",
  bum_shorts_pockets: "bum_shorts",
  trouser_fastening: "trousers",
  trouser_fit: "trousers",
  trouser_pockets: "trousers",
  skirt_length: "skirts",
  skirt_pockets: "skirts",
  suit_jacket_construction: "suit_jacket",
  suit_jacket_lapel: "suit_jacket",
  suit_jacket_vents: "suit_jacket",
  suit_jacket_pockets: "suit_jacket",
  suit_jacket_lining: "suit_jacket",
  waistcoat_construction: "waistcoat",
  waistcoat_pockets: "waistcoat",
  crop_blazer_construction: "crop_blazer",
};



export const ADDITIONAL_CLOTHES_COST_SECTION_ORDER = [
  "shirt_additional",
  "dress_additional",
  "neck_additional",
  "trouser_additional",
  "standard_shorts_additional",
  "bum_shorts_additional",
  "skirt_additional",
  "personalized_additional",
] as const;

export type AdditionalClothesCostSection =
  (typeof ADDITIONAL_CLOTHES_COST_SECTION_ORDER)[number];

/**
 * Customer-facing “Additional Clothes Costs” full restore.
 * Flip to `true` to restore every additional-cost group, its completion rules,
 * and active pricing. Dress, Skirt, and Standard Nikka Shorts additional costs remain
 * customer-visible even while this flag is false. Does not delete catalogue
 * options, Admin support, or draft/historical data.
 */
export const SHOW_ADDITIONAL_CLOTHES_COSTS = false;

/** Groups rendered inside the Additional Clothes Costs card (excludes personalized_additional). */
export const CUSTOMER_FACING_ADDITIONAL_CLOTHES_COST_GROUPS =
  ADDITIONAL_CLOTHES_COST_SECTION_ORDER.filter(
    (group) => group !== "personalized_additional",
  );

export type CustomerFacingAdditionalClothesCostGroup =
  (typeof CUSTOMER_FACING_ADDITIONAL_CLOTHES_COST_GROUPS)[number];

/**
 * Additional-cost groups shown to customers while the full restore flag is off.
 * Add a group here to re-enable it later without flipping the global flag.
 */
export const CUSTOMER_VISIBLE_ADDITIONAL_CLOTHES_COST_GROUPS = [
  "dress_additional",
  "skirt_additional",
  "standard_shorts_additional",
] as const satisfies readonly CustomerFacingAdditionalClothesCostGroup[];

/** Groups rendered as a compact companion beside their parent garment section. */
export const CUSTOMER_COMPANION_ADDITIONAL_CLOTHES_COST_GROUPS =
  CUSTOMER_VISIBLE_ADDITIONAL_CLOTHES_COST_GROUPS;

export const ADDITIONAL_CLOTHES_COST_CUSTOMER_VISIBLE_PARENT: Readonly<
  Partial<
    Record<CustomerFacingAdditionalClothesCostGroup, readonly FabricGarmentType[]>
  >
> = {
  dress_additional: ["dress", "full_length_gown"],
  skirt_additional: ["skirt", "long_skirt"],
  standard_shorts_additional: ["standard_shorts"],
};

export const resolveShowAdditionalClothesCosts = (
  override?: boolean,
): boolean => override ?? SHOW_ADDITIONAL_CLOTHES_COSTS;

export const isCustomerFacingAdditionalClothesCostGroup = (
  group: string,
): group is CustomerFacingAdditionalClothesCostGroup =>
  (CUSTOMER_FACING_ADDITIONAL_CLOTHES_COST_GROUPS as readonly string[]).includes(
    group,
  );

export const isCompanionCustomerAdditionalClothesCostGroup = (
  group: string,
): boolean =>
  (CUSTOMER_COMPANION_ADDITIONAL_CLOTHES_COST_GROUPS as readonly string[]).includes(
    group,
  );

/** Whether a selection group may appear in the active customer Custom Details journey. */
export const isCustomerAvailableCustomDetailSelectionGroup = (
  group: string,
  options?: { showAdditionalClothesCosts?: boolean },
): boolean => {
  if (!isCustomerFacingAdditionalClothesCostGroup(group)) return true;
  if (resolveShowAdditionalClothesCosts(options?.showAdditionalClothesCosts)) {
    return true;
  }
  return (CUSTOMER_VISIBLE_ADDITIONAL_CLOTHES_COST_GROUPS as readonly string[]).includes(
    group,
  );
};

/** Group availability scoped to a physical parent garment when the full restore is off. */
export const isCustomerVisibleAdditionalClothesCostForGarment = (
  group: string,
  parentGarmentType: string | null | undefined,
  options?: { showAdditionalClothesCosts?: boolean },
): boolean => {
  if (!isCustomerAvailableCustomDetailSelectionGroup(group, options)) {
    return false;
  }
  if (!isCustomerFacingAdditionalClothesCostGroup(group)) {
    return true;
  }
  if (resolveShowAdditionalClothesCosts(options?.showAdditionalClothesCosts)) {
    return true;
  }
  const requiredParents = ADDITIONAL_CLOTHES_COST_CUSTOMER_VISIBLE_PARENT[group];
  if (!requiredParents || requiredParents.length === 0 || !parentGarmentType) {
    return true;
  }
  return (requiredParents as readonly string[]).includes(parentGarmentType);
};

export const ALL_CUSTOM_DETAIL_SELECTION_GROUPS: readonly CustomDetailSelectionGroup[] = [
  ...CUSTOM_DETAIL_SELECTION_GROUPS,
  ...ADDITIONAL_CLOTHES_COST_SECTION_ORDER,
];

export const CUSTOM_DETAIL_SELECTION_GROUP_SUMMARY_TITLE: Readonly<
  Record<CustomDetailSelectionGroup, string>
> = {
  additional_physical_garment: "Optional Extra Garment",
  shirt_construction: "Shirt Length and Sleeve Length",
  shirt_pockets: "Shirt Pockets",
  dress_construction: "Dress Length and Sleeve Length",
  dress_pockets: "Dress Pockets",
  neck_design: "Neck Design",
  standard_shorts_fastening: "Nikka/Standard Shorts Fastening",
  standard_shorts_pockets: "Nikka Pockets",
  bum_shorts_fastening: "Bum Shorts Fastening",
  bum_shorts_pockets: "Bum Shorts Pockets",
  trouser_fastening: "Trouser Fastening",
  trouser_fit: "Trouser Fit",
  trouser_pockets: "Trouser Pockets",
  skirt_length: "Skirt Length",
  skirt_pockets: "Skirt Pockets",
  suit_jacket_construction: "Suit Jacket Construction",
  suit_jacket_lapel: "Lapel Style",
  suit_jacket_vents: "Back Vents",
  suit_jacket_pockets: "Pockets",
  suit_jacket_lining: "Jacket Lining",
  waistcoat_construction: "Waistcoat Construction",
  waistcoat_pockets: "Pockets",
  crop_blazer_construction: "Crop Blazer Construction",
  shirt_additional: "Shirts - Additional",
  dress_additional: "Dress - Additional",
  neck_additional: "Neck Design - Additional",
  trouser_additional: "Trouser - Additional",
  standard_shorts_additional: "Standard Shorts - Additional",
  bum_shorts_additional: "Bum Shorts - Additional",
  skirt_additional: "Skirts - Additional",
  personalized_additional: "Personalized Additional",
};

export const ADDITIONAL_CLOTHES_COST_SECTION_RANK: Readonly<
  Record<AdditionalClothesCostSection, number>
> = Object.fromEntries(
  ADDITIONAL_CLOTHES_COST_SECTION_ORDER.map((section, index) => [
    section,
    (index + 1) * 10,
  ]),
) as Record<AdditionalClothesCostSection, number>;

export const ADDITIONAL_CLOTHES_COST_SECTION_PRESENTATION: Readonly<
  Record<
    AdditionalClothesCostSection,
    { title: string; description?: string }
  >
> = {
  shirt_additional: { title: "Shirts - Additional" },
  dress_additional: { title: "Dress (Ladies) - Additional" },
  neck_additional: { title: "Neck Design - Additional" },
  trouser_additional: { title: "Leg Pants (Trouser) - Additional" },
  standard_shorts_additional: {
    title: "Standard Nikka Shorts - Additional",
  },
  bum_shorts_additional: { title: "Standard Bum Shorts - Additional" },
  skirt_additional: { title: "Skirts (Ladies) - Additional" },
  personalized_additional: {
    title: "Miscellaneous - Personalized Additional",
  },
};

export const ADDITIONAL_CLOTHES_COST_OPTION_ORDER: Readonly<
  Record<string, number>
> = {
  shirt_additional_no_cost: 10,
  L5: 10,
  dress_additional_net: 20,
  dress_additional_head_wrap: 30,
  dress_additional_shoulder_waist_wrap: 40,
  neck_additional_no_cost: 10,
  trouser_additional_no_cost: 10,
  standard_shorts_additional_combat_pockets: 10,
  bum_shorts_additional_no_cost: 10,
  skirt_additional_lining: 10,
  skirt_additional_net: 20,
  personalized_additional_evaluation: 10,
};

const ADDITIONAL_PHYSICAL_GARMENT_OPTION_ORDER: Readonly<
  Record<string, number>
> = {
  additional_garment_shirt: 10,
  additional_garment_trouser: 20,
  additional_garment_skirt: 30,
  additional_garment_standard_shorts: 40,
  additional_garment_bum_shorts: 50,
  additional_garment_dress: 60,
  additional_garment_kaftan: 70,
  additional_garment_full_length_gown: 80,
  additional_garment_suit_jacket: 90,
  additional_garment_waistcoat: 100,
  additional_garment_crop_blazer: 110,
};

const createAdditionalPhysicalGarmentOption = (
  garmentType: Exclude<FabricGarmentType, "agbada" | "other">,
  label: string,
  description: string,
): CustomDetailOption => ({
  id: `additional_garment_${garmentType}`,
  label,
  description,
  garmentGroup: "personalized",
  selectionGroup: "additional_physical_garment",
  priceCents: 0,
  eligibleDemographics: ["unisex"],
  displayOrder:
    ADDITIONAL_PHYSICAL_GARMENT_OPTION_ORDER[
      `additional_garment_${garmentType}`
    ],
  required: false,
  active: true,
  allowMultiple: false,
  fabricCapacityGarmentSpec: {
    key: `custom-detail:additional_physical_garment:${garmentType}`,
    garmentType,
    fabricUnits: FABRIC_GARMENT_CAPACITY_UNITS[garmentType],
  },
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});

export const DRESS_LINING_OPTION_ID = "L5";

export const SEED_CUSTOM_DETAIL_CATALOG: CustomDetailOption[] = [

  // OPTIONAL PHYSICAL GARMENT
  createAdditionalPhysicalGarmentOption(
    "shirt",
    "Standard Shirt",
    "Add one separately tailored shirt to this design.",
  ),
  createAdditionalPhysicalGarmentOption(
    "trouser",
    "Trouser",
    "Add one separately tailored trouser to this design.",
  ),
  createAdditionalPhysicalGarmentOption(
    "skirt",
    "Standard Skirt",
    "Add one separately tailored skirt to this design.",
  ),
  createAdditionalPhysicalGarmentOption(
    "standard_shorts",
    "Standard Nikka Shorts",
    "Add one pair of standard-length shorts.",
  ),
  createAdditionalPhysicalGarmentOption(
    "bum_shorts",
    "Standard Bum Shorts",
    "Add one pair of bum shorts.",
  ),
  createAdditionalPhysicalGarmentOption(
    "dress",
    "Standard Dress",
    "Add one separately tailored dress.",
  ),
  createAdditionalPhysicalGarmentOption(
    "kaftan",
    "Long Shirt",
    "Add one Long shirt using two fabric units.",
  ),
  createAdditionalPhysicalGarmentOption(
    "full_length_gown",
    "Long Dress",
    "Add one Long Dress using two fabric units.",
  ),
  createAdditionalPhysicalGarmentOption(
    "suit_jacket",
    "Suit Jacket",
    "Add one separately tailored suit jacket.",
  ),
  createAdditionalPhysicalGarmentOption(
    "waistcoat",
    "Waistcoat",
    "Add one separately tailored waistcoat.",
  ),
  createAdditionalPhysicalGarmentOption(
    "crop_blazer",
    "Crop Blazer",
    "Add one separately tailored female crop blazer.",
  ),

  // SHIRT LENGTH AND SLEEVE LENGTH
{
    id: "shirt_std_short",
    label: "Standard Length Shirt, Short Sleeve",
    description: "Shirt length is up to crotch level; one-piece shirt.",
    priceCents: 6500,
    garmentGroup: "shirt",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "shirt_construction",
    displayOrder: 10,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: SHIRT_STANDARD_LONG_SLEEVE_OPTION_ID,
    label: "Standard Length Shirt, Long Sleeve",
    description: "Shirt length is up to crotch level; one-piece shirt.",
    priceCents: SHIRT_STANDARD_LONG_SLEEVE_PRICE_CENTS,
    garmentGroup: "shirt",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "shirt_construction",
    displayOrder: 20,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "shirt_long_short",
    label: "Long Length Shirt, Short Sleeve",
    description: "Shirt length extends from knee level toward the ankle; one-piece shirt.",
    priceCents: 7000,
    garmentGroup: "shirt",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "shirt_construction",
    displayOrder: 30,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: SHIRT_LONG_LENGTH_LONG_SLEEVE_OPTION_ID,
    label: "Long Length Shirt, Long Sleeve",
    description: "Shirt length extends from knee level toward the ankle; one-piece shirt.",
    priceCents: SHIRT_LONG_LENGTH_LONG_SLEEVE_PRICE_CENTS,
    garmentGroup: "shirt",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "shirt_construction",
    displayOrder: 40,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // SHIRT POCKETS
{
    id: "shirt_pocket_1",
    label: "With 1 Chest Pocket",
    description: "One pocket on the left or right side of the chest.",
    priceCents: 0,
    garmentGroup: "shirt",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "shirt_pockets",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "shirt_pocket_2",
    label: "With 2 Chest Pockets",
    description: "One pocket on each side of the chest.",
    priceCents: 0,
    garmentGroup: "shirt",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "shirt_pockets",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "shirt_pocket_0",
    label: "No Pockets",
    description: "No chest pockets.",
    priceCents: 0,
    garmentGroup: "shirt",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "shirt_pockets",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // DRESS LENGTH AND SLEEVE LENGTH — LADIES
{
    id: "dress_std_sleeveless",
    label: "Standard Length, Sleeveless / Over Shoulder",
    description: "Dress length extends from the waist to crotch level; one-piece dress.",
    priceCents: 7000,
    garmentGroup: "dress",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "dress_construction",
    displayOrder: 10,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "dress_std_short",
    label: "Standard Length, Short Sleeve",
    description: "Dress length extends from the waist to crotch level; one-piece dress.",
    priceCents: 7000,
    garmentGroup: "dress",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "dress_construction",
    displayOrder: 20,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: DRESS_STANDARD_MID_SLEEVE_OPTION_ID,
    label: "Standard Length, Mid Sleeve",
    description: "Dress length extends from the waist to crotch level; one-piece dress.",
    priceCents: DRESS_STANDARD_MID_OR_LONG_SLEEVE_PRICE_CENTS,
    garmentGroup: "dress",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "dress_construction",
    displayOrder: 28,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: DRESS_STANDARD_LONG_SLEEVE_OPTION_ID,
    label: "Standard Length, Long Sleeve",
    description: "Dress length extends from the waist to crotch level; one-piece dress.",
    priceCents: DRESS_STANDARD_MID_OR_LONG_SLEEVE_PRICE_CENTS,
    garmentGroup: "dress",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "dress_construction",
    displayOrder: 29,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "dress_std_midlong",
    label: "Standard Length, Long Sleeve",
    description: "Dress length extends from the waist to crotch level; one-piece dress.",
    priceCents: DRESS_STANDARD_MID_OR_LONG_SLEEVE_PRICE_CENTS,
    garmentGroup: "dress",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "dress_construction",
    displayOrder: 30,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "dress_long_sleeveless",
    label: "Long Length, Sleeveless / Over Shoulder",
    description: "Dress length extends from knee level toward the ankle; one-piece dress.",
    priceCents: 7500,
    garmentGroup: "dress",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "dress_construction",
    displayOrder: 40,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "dress_long_short",
    label: "Long Length, Short Sleeve",
    description: "Dress length extends from knee level toward the ankle; one-piece dress.",
    priceCents: 7500,
    garmentGroup: "dress",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "dress_construction",
    displayOrder: 50,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: DRESS_LONG_LENGTH_MID_SLEEVE_OPTION_ID,
    label: "Long Length, Mid Sleeve",
    description: "Dress length extends from knee level toward the ankle; one-piece dress.",
    priceCents: DRESS_LONG_LENGTH_MID_OR_LONG_SLEEVE_PRICE_CENTS,
    garmentGroup: "dress",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "dress_construction",
    displayOrder: 58,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: DRESS_LONG_LENGTH_LONG_SLEEVE_OPTION_ID,
    label: "Long Length, Long Sleeve",
    description: "Dress length extends from knee level toward the ankle; one-piece dress.",
    priceCents: DRESS_LONG_LENGTH_MID_OR_LONG_SLEEVE_PRICE_CENTS,
    garmentGroup: "dress",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "dress_construction",
    displayOrder: 59,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "dress_long_midlong",
    label: "Long Length, Long Sleeve",
    description: "Dress length extends from knee level toward the ankle; one-piece dress.",
    priceCents: DRESS_LONG_LENGTH_MID_OR_LONG_SLEEVE_PRICE_CENTS,
    garmentGroup: "dress",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "dress_construction",
    displayOrder: 60,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // DRESS POCKETS
{
    id: "dress_pocket_1",
    label: "With 1 Side Pocket",
    description: "One pocket on the left or right side seam.",
    priceCents: 0,
    garmentGroup: "dress",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "dress_pockets",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "dress_pocket_multi",
    label: "With 2 Pocket(s)",
    description: "Specify the number and preferred position of the pockets.",
    priceCents: 0,
    garmentGroup: "dress",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "dress_pockets",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "dress_pocket_0",
    label: "No Pockets",
    description: "No dress pockets.",
    priceCents: 0,
    garmentGroup: "dress",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "dress_pockets",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // NECK DESIGN
{
    id: "neck_no_round",
    label: "No Collar, Round Neck",
    description: "Collarless design with a round neckline.",
    priceCents: 0,
    garmentGroup: "neck",
    eligibleDemographics: ["male", "female", "unisex"],
    selectionGroup: "neck_design",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "neck_no_v",
    label: "No Collar, V-Shaped Neck",
    description: "Collarless design with a V-shaped neckline.",
    priceCents: 0,
    garmentGroup: "neck",
    eligibleDemographics: ["male", "female", "unisex"],
    selectionGroup: "neck_design",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "neck_no_u",
    label: "No Collar, U or Square-Shaped Neck",
    description: "Collarless design with a U or square neckline.",
    priceCents: 0,
    garmentGroup: "neck",
    eligibleDemographics: ["male", "female", "unisex"],
    selectionGroup: "neck_design",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "neck_vert_round",
    label: "Vertical Collar, Round Neck",
    description: "Vertical collar (mandarin style) with a round neckline.",
    priceCents: 0,
    garmentGroup: "neck",
    eligibleDemographics: ["male", "female", "unisex"],
    selectionGroup: "neck_design",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "neck_vert_v",
    label: "Vertical Collar, V-Shaped Neck",
    description: "Vertical collar with a V-shaped neckline.",
    priceCents: 0,
    garmentGroup: "neck",
    eligibleDemographics: ["male", "female", "unisex"],
    selectionGroup: "neck_design",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "neck_vert_u",
    label: "Vertical Collar, U or Square-Shaped Neck",
    description: "Vertical collar with a U or square neckline.",
    priceCents: 0,
    garmentGroup: "neck",
    eligibleDemographics: ["male", "female", "unisex"],
    selectionGroup: "neck_design",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "neck_flat_round",
    label: "Flat Collar, Round Neck",
    description: "Flat lay collar with a round neckline.",
    priceCents: 0,
    garmentGroup: "neck",
    eligibleDemographics: ["male", "female", "unisex"],
    selectionGroup: "neck_design",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "neck_flat_v",
    label: "Flat Collar, V-Shaped Neck",
    description: "Flat lay collar with a V-shaped neckline.",
    priceCents: 0,
    garmentGroup: "neck",
    eligibleDemographics: ["male", "female", "unisex"],
    selectionGroup: "neck_design",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "neck_flat_u",
    label: "Flat Collar, U or Square-Shaped Neck",
    description: "Flat lay collar with a U or square neckline.",
    priceCents: 0,
    garmentGroup: "neck",
    eligibleDemographics: ["male", "female", "unisex"],
    selectionGroup: "neck_design",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // STANDARD LEG SHORTS — NIKKA
{
    id: "shorts_std_rope",
    label: "With Rope",
    description: "Shorts ending just above the knee with a drawstring rope.",
    priceCents: 7000,
    garmentGroup: "standard_shorts",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "standard_shorts_fastening",
    displayOrder: 10,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "shorts_std_elastic",
    label: "With Elastic Band",
    description: "Shorts ending just above the knee with an elastic waistband.",
    priceCents: 7500,
    garmentGroup: "standard_shorts",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "standard_shorts_fastening",
    displayOrder: 20,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "shorts_std_belt",
    label: "With Belt Holder",
    description: "Shorts ending just above the knee with belt loops.",
    priceCents: 7500,
    garmentGroup: "standard_shorts",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "standard_shorts_fastening",
    displayOrder: 30,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "shorts_std_rope_elastic",
    label: "With Rope Plus Elastic Band",
    description: "Shorts ending just above the knee with a drawstring rope plus an elastic waistband.",
    priceCents: 8500,
    garmentGroup: "standard_shorts",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "standard_shorts_fastening",
    displayOrder: 40,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "shorts_std_pocket_regular",
    label: "Regular Side Waist Pockets",
    description: "Standard side pockets on the waist.",
    priceCents: 0,
    garmentGroup: "standard_shorts",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "standard_shorts_pockets",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "shorts_std_pocket_back",
    label: "Back Pocket",
    description: "Pocket on the back of the shorts.",
    priceCents: 0,
    garmentGroup: "standard_shorts",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "standard_shorts_pockets",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "shorts_std_pocket_none",
    label: "No Pockets",
    description: "No pockets on the shorts.",
    priceCents: 0,
    garmentGroup: "standard_shorts",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "standard_shorts_pockets",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // BUM / LEG SHORTS
{
    id: "bum_rope",
    label: "With Rope",
    description: "Shorts ending just below the crotch at lap level with a drawstring rope.",
    priceCents: 7000,
    garmentGroup: "bum_shorts",
    eligibleDemographics: ["male", "female", "unisex"],
    selectionGroup: "bum_shorts_fastening",
    displayOrder: 10,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "bum_elastic",
    label: "With Elastic Band",
    description: "Shorts ending just below the crotch at lap level with an elastic waistband.",
    priceCents: 7500,
    garmentGroup: "bum_shorts",
    eligibleDemographics: ["male", "female", "unisex"],
    selectionGroup: "bum_shorts_fastening",
    displayOrder: 20,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "bum_belt",
    label: "With Belt Holder",
    description: "Shorts ending just below the crotch at lap level with belt loops.",
    priceCents: 7500,
    garmentGroup: "bum_shorts",
    eligibleDemographics: ["male", "female", "unisex"],
    selectionGroup: "bum_shorts_fastening",
    displayOrder: 30,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "bum_rope_elastic",
    label: "With Rope Plus Elastic Band",
    description: "Shorts ending just below the crotch at lap level with a drawstring rope plus an elastic waistband.",
    priceCents: 8500,
    garmentGroup: "bum_shorts",
    eligibleDemographics: ["male", "female", "unisex"],
    selectionGroup: "bum_shorts_fastening",
    displayOrder: 40,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "bum_pocket_regular",
    label: "Regular Side Waist Pockets",
    description: "Standard side pockets on the waist.",
    priceCents: 0,
    garmentGroup: "bum_shorts",
    eligibleDemographics: ["male", "female", "unisex"],
    selectionGroup: "bum_shorts_pockets",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "bum_pocket_back",
    label: "Back Pocket",
    description: "Pocket on the back of the shorts.",
    priceCents: 0,
    garmentGroup: "bum_shorts",
    eligibleDemographics: ["male", "female", "unisex"],
    selectionGroup: "bum_shorts_pockets",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "bum_pocket_none",
    label: "No Pockets",
    description: "No pockets on the shorts.",
    priceCents: 0,
    garmentGroup: "bum_shorts",
    eligibleDemographics: ["male", "female", "unisex"],
    selectionGroup: "bum_shorts_pockets",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // LEG PANTS — TROUSERS
{
    id: "trouser_rope",
    label: "With Rope",
    description: "Full-length trousers extending to the ankle with a drawstring rope.",
    priceCents: 7500,
    garmentGroup: "trousers",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "trouser_fastening",
    displayOrder: 10,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "trouser_elastic",
    label: "With Elastic Band",
    description: "Full-length trousers extending to the ankle with an elastic waistband.",
    priceCents: 8000,
    garmentGroup: "trousers",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "trouser_fastening",
    displayOrder: 20,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "trouser_belt",
    label: "With Belt Holder",
    description: "Full-length trousers extending to the ankle with belt loops.",
    priceCents: 8000,
    garmentGroup: "trousers",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "trouser_fastening",
    displayOrder: 30,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "trouser_rope_elastic",
    label: "With Rope Plus Elastic Band",
    description: "Full-length trousers extending to the ankle with a drawstring rope plus an elastic waistband.",
    priceCents: 8500,
    garmentGroup: "trousers",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "trouser_fastening",
    displayOrder: 40,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "trouser_fit_slim",
    label: "Slim Fit",
    description: "Tailored slim-cut trouser silhouette.",
    priceCents: 0,
    garmentGroup: "trousers",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "trouser_fit",
    displayOrder: 10,
    required: false,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "trouser_fit_loose",
    label: "Loose Fit",
    description: "Relaxed wide-leg loose-cut trouser silhouette.",
    priceCents: 0,
    garmentGroup: "trousers",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "trouser_fit",
    displayOrder: 20,
    required: false,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "trouser_pocket_regular",
    label: "Regular Side Waist Pockets",
    description: "Standard side pockets on the waist.",
    priceCents: 0,
    garmentGroup: "trousers",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "trouser_pockets",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "trouser_pocket_back",
    label: "Back Pocket",
    description: "Pocket on the back of the trousers.",
    priceCents: 0,
    garmentGroup: "trousers",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "trouser_pockets",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "trouser_pocket_none",
    label: "No Pockets",
    description: "No pockets on the trousers.",
    priceCents: 0,
    garmentGroup: "trousers",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "trouser_pockets",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // SKIRTS — LADIES
{
    id: "skirt_std",
    label: "Standard Length, Above Knee",
    description: "Skirt ending just above the knee.",
    priceCents: 7500,
    garmentGroup: "skirt",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "skirt_length",
    displayOrder: 10,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "skirt_long",
    label: "Long Length",
    description: "Skirt length is From Waist Up to Ankle",
    priceCents: 8000,
    garmentGroup: "skirt",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "skirt_length",
    displayOrder: 20,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "skirt_pocket_1",
    label: "With 1 Side Pocket",
    description: "One pocket on the left or right side seam.",
    priceCents: 0,
    garmentGroup: "skirt",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "skirt_pockets",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "skirt_pocket_2",
    label: "With 2 Side Pockets",
    description: "One pocket on each side seam.",
    priceCents: 0,
    garmentGroup: "skirt",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "skirt_pockets",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
{
    id: "skirt_pocket_none",
    label: "No Pockets",
    description: "No skirt pockets.",
    priceCents: 0,
    garmentGroup: "skirt",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "skirt_pockets",
    displayOrder: 0,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // ADDITIONAL CLOTHES COSTS
  {
    id: "shirt_additional_no_cost",
    label: "No Additional Cost Listed",
    description: "When additional costs are required, they will be listed.",
    priceCents: 0,
    garmentGroup: "shirt",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "shirt_additional",
    displayOrder: 0,
    required: false,
    active: true,
    allowMultiple: false,
    informational: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: DRESS_LINING_OPTION_ID,
    label: "Lining in Dress - to keep dress firm (in shape)",
    description:
      "Lining is to prevent sheerness, provide a smooth barrier against the skin, and help the outer garment drape elegantly without clinging.",
    priceCents: 1000,
    garmentGroup: "dress",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "dress_additional",
    displayOrder: 0,
    required: false,
    active: true,
    allowMultiple: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "dress_additional_net",
    label: "Net - to keep dress firm (in shape)",
    description:
      "Netting (or tulle) is used to create dramatic volume, lift, and structure, transforming flat dresses into bouncy, fairytale silhouettes.",
    priceCents: 1000,
    garmentGroup: "dress",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "dress_additional",
    displayOrder: 0,
    required: false,
    active: true,
    allowMultiple: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "dress_additional_head_wrap",
    label: "Head Wrap / Gear / Skarf",
    description: "Head-Tie (traditional look)",
    priceCents: 1000,
    garmentGroup: "dress",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "dress_additional",
    displayOrder: 0,
    required: false,
    active: true,
    allowMultiple: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "dress_additional_shoulder_waist_wrap",
    label: "Shoulder or Waist Wrap / Skarf",
    description:
      "Over the Shoulder or around both shoulders or around the Waist",
    priceCents: 1500,
    garmentGroup: "dress",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "dress_additional",
    displayOrder: 0,
    required: false,
    active: true,
    allowMultiple: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "neck_additional_no_cost",
    label: "No Additional Cost Listed",
    description: "When additional costs are required, they will be listed.",
    priceCents: 0,
    garmentGroup: "neck",
    eligibleDemographics: ["male", "female", "unisex"],
    selectionGroup: "neck_additional",
    displayOrder: 0,
    required: false,
    active: true,
    allowMultiple: false,
    informational: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "trouser_additional_no_cost",
    label: "No Additional Cost Listed",
    description: "When additional costs are required, they will be listed.",
    priceCents: 0,
    garmentGroup: "trousers",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "trouser_additional",
    displayOrder: 0,
    required: false,
    active: true,
    allowMultiple: false,
    informational: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "standard_shorts_additional_combat_pockets",
    label: "Combat (Extra side hip-pockets)",
    description: "Additional combat-style pockets at the sides of the hips.",
    priceCents: 500,
    garmentGroup: "standard_shorts",
    eligibleDemographics: ["male", "unisex"],
    selectionGroup: "standard_shorts_additional",
    displayOrder: 0,
    required: false,
    active: true,
    allowMultiple: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "bum_shorts_additional_no_cost",
    label: "No Additional Cost Listed",
    description: "When additional costs are required, they will be listed.",
    priceCents: 0,
    garmentGroup: "bum_shorts",
    eligibleDemographics: ["male", "female", "unisex"],
    selectionGroup: "bum_shorts_additional",
    displayOrder: 0,
    required: false,
    active: true,
    allowMultiple: false,
    informational: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "skirt_additional_lining",
    label: "Lining in Skirt - to keep skirt firm (in shape)",
    description:
      "Lining is to prevent sheerness, provide a smooth barrier against the skin, and help the outer garment drape elegantly without clinging.",
    priceCents: 1000,
    garmentGroup: "skirt",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "skirt_additional",
    displayOrder: 0,
    required: false,
    active: true,
    allowMultiple: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "skirt_additional_net",
    label: "Net - to keep skirt firm (in shape)",
    description:
      "Netting (or tulle) is used to create dramatic volume, lift, and structure, transforming flat dresses into bouncy, fairytale silhouettes.",
    priceCents: 1000,
    garmentGroup: "skirt",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "skirt_additional",
    displayOrder: 0,
    required: false,
    active: true,
    allowMultiple: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "personalized_additional_evaluation",
    label: "Personalized Additional Requirement",
    description:
      "Additional cost will depend on evaluation of personalized needs.",
    priceCents: 0,
    garmentGroup: "personalized",
    eligibleDemographics: ["male", "female", "unisex"],
    selectionGroup: "personalized_additional",
    displayOrder: 0,
    required: false,
    active: true,
    allowMultiple: true,
    requiresEvaluation: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },

  // SUIT JACKET — CONSTRUCTION
  {
    id: "suit_jacket_single_breasted",
    label: "Single-Breasted Suit Jacket",
    description: "Classic single-breasted suit jacket construction.",
    priceCents: 11000,
    garmentGroup: "suit_jacket",
    eligibleDemographics: ["unisex"],
    selectionGroup: "suit_jacket_construction",
    displayOrder: 10,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: "suit_jacket_double_breasted",
    label: "Double-Breasted Suit Jacket",
    description: "Formal double-breasted suit jacket construction.",
    priceCents: 12000,
    garmentGroup: "suit_jacket",
    eligibleDemographics: ["unisex"],
    selectionGroup: "suit_jacket_construction",
    displayOrder: 20,
    required: true,
    active: false,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // SUIT JACKET — LAPEL
  {
    id: "suit_jacket_lapel_notch",
    label: "With Notch Lapel",
    description: "Classic notch lapel for the suit jacket.",
    priceCents: 0,
    garmentGroup: "suit_jacket",
    eligibleDemographics: ["unisex"],
    selectionGroup: "suit_jacket_lapel",
    displayOrder: 10,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: "suit_jacket_lapel_peak",
    label: "With Peak Lapel",
    description: "Formal peak lapel for the suit jacket.",
    priceCents: 0,
    garmentGroup: "suit_jacket",
    eligibleDemographics: ["unisex"],
    selectionGroup: "suit_jacket_lapel",
    displayOrder: 20,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: "suit_jacket_lapel_shawl",
    label: "With Shawl Lapel",
    description: "Elegant shawl lapel for the suit jacket.",
    priceCents: 0,
    garmentGroup: "suit_jacket",
    eligibleDemographics: ["unisex"],
    selectionGroup: "suit_jacket_lapel",
    displayOrder: 30,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // SUIT JACKET — VENTS
  {
    id: "suit_jacket_vent_single",
    label: "With Single Back Vent",
    description: "Single center back vent for the suit jacket.",
    priceCents: 0,
    garmentGroup: "suit_jacket",
    eligibleDemographics: ["unisex"],
    selectionGroup: "suit_jacket_vents",
    displayOrder: 10,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: "suit_jacket_vent_double",
    label: "With Double Back Vents",
    description: "Double side back vents for the suit jacket.",
    priceCents: 0,
    garmentGroup: "suit_jacket",
    eligibleDemographics: ["unisex"],
    selectionGroup: "suit_jacket_vents",
    displayOrder: 20,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: "suit_jacket_vent_none",
    label: "No Back Vent",
    description: "No back vent on the suit jacket.",
    priceCents: 0,
    garmentGroup: "suit_jacket",
    eligibleDemographics: ["unisex"],
    selectionGroup: "suit_jacket_vents",
    displayOrder: 30,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // SUIT JACKET — POCKETS
  {
    id: "suit_jacket_pocket_flap",
    label: "With Flap Pockets",
    description: "Classic flap pockets on the suit jacket.",
    priceCents: 0,
    garmentGroup: "suit_jacket",
    eligibleDemographics: ["unisex"],
    selectionGroup: "suit_jacket_pockets",
    displayOrder: 10,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: "suit_jacket_pocket_welt",
    label: "With Welt Pockets",
    description: "Formal welt pockets on the suit jacket.",
    priceCents: 0,
    garmentGroup: "suit_jacket",
    eligibleDemographics: ["unisex"],
    selectionGroup: "suit_jacket_pockets",
    displayOrder: 20,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: "suit_jacket_pocket_patch",
    label: "With Patch Pockets",
    description: "Casual patch pockets on the suit jacket.",
    priceCents: 0,
    garmentGroup: "suit_jacket",
    eligibleDemographics: ["unisex"],
    selectionGroup: "suit_jacket_pockets",
    displayOrder: 30,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: "suit_jacket_pocket_none",
    label: "No Pockets",
    description: "No pockets on the suit jacket.",
    priceCents: 0,
    garmentGroup: "suit_jacket",
    eligibleDemographics: ["unisex"],
    selectionGroup: "suit_jacket_pockets",
    displayOrder: 40,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // SUIT JACKET — LINING
  {
    id: "suit_jacket_lining_full",
    label: "Full Lining - to keep jacket firm (in shape)",
    description:
      "Full lining to keep the jacket firm and maintain its shape.",
    priceCents: 0,
    garmentGroup: "suit_jacket",
    eligibleDemographics: ["unisex"],
    selectionGroup: "suit_jacket_lining",
    displayOrder: 10,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: "suit_jacket_lining_half",
    label: "Half Lining",
    description: "Half lining for the suit jacket.",
    priceCents: 0,
    garmentGroup: "suit_jacket",
    eligibleDemographics: ["unisex"],
    selectionGroup: "suit_jacket_lining",
    displayOrder: 20,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: "suit_jacket_lining_none",
    label: "Unlined (No Lining)",
    description: "Unlined suit jacket with no lining.",
    priceCents: 0,
    garmentGroup: "suit_jacket",
    eligibleDemographics: ["unisex"],
    selectionGroup: "suit_jacket_lining",
    displayOrder: 30,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // WAISTCOAT — CONSTRUCTION
  {
    id: "waistcoat_single_breasted",
    label: "Single-Breasted Waistcoat",
    description: "Classic single-breasted waistcoat construction.",
    priceCents: 5500,
    garmentGroup: "waistcoat",
    eligibleDemographics: ["unisex"],
    selectionGroup: "waistcoat_construction",
    displayOrder: 10,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: "waistcoat_double_breasted",
    label: "Double-Breasted Waistcoat",
    description: "Formal double-breasted waistcoat construction.",
    priceCents: 6000,
    garmentGroup: "waistcoat",
    eligibleDemographics: ["unisex"],
    selectionGroup: "waistcoat_construction",
    displayOrder: 20,
    required: true,
    active: false,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // WAISTCOAT — POCKETS
  {
    id: "waistcoat_pocket_welt",
    label: "With 2 Welt Pockets",
    description: "Two welt pockets on the waistcoat.",
    priceCents: 0,
    garmentGroup: "waistcoat",
    eligibleDemographics: ["unisex"],
    selectionGroup: "waistcoat_pockets",
    displayOrder: 10,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: "waistcoat_pocket_none",
    label: "No Pockets",
    description: "No pockets on the waistcoat.",
    priceCents: 0,
    garmentGroup: "waistcoat",
    eligibleDemographics: ["unisex"],
    selectionGroup: "waistcoat_pockets",
    displayOrder: 20,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // FEMALE CROP BLAZER — CONSTRUCTION
  {
    id: "crop_blazer_standard",
    label: "Crop Blazer",
    description: "Tailored short-sleeve cropped blazer for women's Ankara suits.",
    priceCents: 9000,
    garmentGroup: "crop_blazer",
    eligibleDemographics: ["female", "unisex"],
    selectionGroup: "crop_blazer_construction",
    displayOrder: 10,
    required: true,
    active: true,
    allowMultiple: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

];
