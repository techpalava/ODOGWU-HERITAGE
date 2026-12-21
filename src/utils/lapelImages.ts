export const LAPEL_IMAGE_DIR = "/images/lapels";

/**
 * Presentation-only Lapel thumbnails. Same-origin WebP files live in
 * public/images/lapels/ so img-src 'self' can load them.
 * Keyed by the seeded suit_jacket_lapel option ids (shared by Suit Jacket
 * and Crop Blazer). None stays text-only.
 */
export const LAPEL_OPTION_IDS = [
  "suit_jacket_lapel_notch",
  "suit_jacket_lapel_peak",
  "suit_jacket_lapel_shawl",
] as const;

export type LapelOptionId = (typeof LAPEL_OPTION_IDS)[number];

export const LAPEL_IMAGES: Record<
  LapelOptionId,
  { src: string; alt: string }
> = {
  suit_jacket_lapel_notch: {
    src: `${LAPEL_IMAGE_DIR}/lapel-notch.webp`,
    alt: "Notch lapel",
  },
  suit_jacket_lapel_peak: {
    src: `${LAPEL_IMAGE_DIR}/lapel-peak.webp`,
    alt: "Peak lapel",
  },
  suit_jacket_lapel_shawl: {
    src: `${LAPEL_IMAGE_DIR}/lapel-shawl.webp`,
    alt: "Shawl lapel",
  },
};

export const CROP_BLAZER_LAPEL_IMAGES: Record<
  LapelOptionId,
  { src: string; alt: string }
> = {
  suit_jacket_lapel_notch: {
    src: `${LAPEL_IMAGE_DIR}/crop-blazer-lapel-notch.webp`,
    alt: "Notch lapel",
  },
  suit_jacket_lapel_peak: {
    src: `${LAPEL_IMAGE_DIR}/crop-blazer-lapel-peak.webp`,
    alt: "Peak lapel",
  },
  suit_jacket_lapel_shawl: {
    src: `${LAPEL_IMAGE_DIR}/crop-blazer-lapel-shawl.webp`,
    alt: "Shawl lapel",
  },
};

export const isLapelOptionId = (
  optionId: string,
): optionId is LapelOptionId =>
  (LAPEL_OPTION_IDS as readonly string[]).includes(optionId);

export const getLapelImage = (
  optionId: string,
  garmentType?: string,
): { src: string; alt: string } | null => {
  if (!isLapelOptionId(optionId)) return null;
  if (garmentType === "crop_blazer") return CROP_BLAZER_LAPEL_IMAGES[optionId];
  return LAPEL_IMAGES[optionId];
};
