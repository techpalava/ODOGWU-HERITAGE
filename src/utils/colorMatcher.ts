export interface RgbColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export interface HslColor {
  readonly h: number; // 0..360
  readonly s: number; // 0..1
  readonly l: number; // 0..1
}

export function hexToRgb(hex: string): RgbColor {
  const cleaned = (hex || "").trim().replace(/^#/, "");
  if (cleaned.length === 3) {
    return {
      r: Number.parseInt(cleaned[0] + cleaned[0], 16) || 0,
      g: Number.parseInt(cleaned[1] + cleaned[1], 16) || 0,
      b: Number.parseInt(cleaned[2] + cleaned[2], 16) || 0,
    };
  }
  if (cleaned.length === 6) {
    return {
      r: Number.parseInt(cleaned.substring(0, 2), 16) || 0,
      g: Number.parseInt(cleaned.substring(2, 4), 16) || 0,
      b: Number.parseInt(cleaned.substring(4, 6), 16) || 0,
    };
  }
  return { r: 46, g: 58, b: 30 };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((channel) => channel.toString(16).padStart(2, "0"))
      .join("")
  );
}

export function rgbToHsl(r: number, g: number, b: number): HslColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;

  if (delta === 0) {
    return { h: 0, s: 0, l };
  }

  const s = delta / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (max === rn) {
    h = ((gn - bn) / delta) % 6;
  } else if (max === gn) {
    h = (bn - rn) / delta + 2;
  } else {
    h = (rn - gn) / delta + 4;
  }
  h = Math.round(h * 60);
  if (h < 0) h += 360;

  return { h, s, l };
}

interface ReferencePaletteColor {
  readonly name: string;
  readonly editorial: string;
  readonly hex: string;
  readonly rgb: RgbColor;
  readonly hsl: HslColor;
}

const RAW_PALETTE: ReadonlyArray<readonly [string, string, string]> = [
  ["Navy", "Midnight", "#14244B"],
  ["Indigo", "Indigo", "#3B2878"],
  ["Royal Blue", "Royal Blue", "#2B56C5"],
  ["Cobalt", "Cobalt", "#1D4ED8"],
  ["Sky Blue", "Azure", "#60A5FA"],
  ["Teal", "Teal", "#0F766E"],
  ["Turquoise", "Turquoise", "#14B8A6"],
  ["Emerald Green", "Emerald", "#15803D"],
  ["Forest Green", "Forest", "#1B4332"],
  ["Olive", "Olive", "#6B7A2C"],
  ["Sage", "Sage", "#8FA68B"],
  ["Gold", "Gold", "#D4AF37"],
  ["Ochre", "Ochre", "#C48A2B"],
  ["Yellow", "Sunburst", "#EAB308"],
  ["Amber", "Amber", "#D97706"],
  ["Orange", "Tangerine", "#EA580C"],
  ["Burnt Orange", "Terracotta", "#B84A24"],
  ["Coral", "Coral", "#F06543"],
  ["Red", "Crimson", "#C81E1E"],
  ["Burgundy", "Burgundy", "#7F1D2C"],
  ["Wine", "Wine", "#5C162E"],
  ["Rose", "Rose", "#D96B8A"],
  ["Pink", "Blush", "#EC8FB8"],
  ["Magenta", "Magenta", "#B91C8C"],
  ["Purple", "Plum", "#6D28D9"],
  ["Brown", "Bronze", "#7C4A26"],
  ["Chocolate", "Espresso", "#4A2C1D"],
  ["Tan", "Sand", "#C8A97E"],
  ["Cream", "Cream", "#F3E8D2"],
  ["Ivory", "Ivory", "#FAF6EE"],
  ["White", "Ivory", "#FFFFFF"],
  ["Grey", "Slate", "#7C8285"],
  ["Charcoal", "Charcoal", "#363B3F"],
  ["Black", "Onyx", "#141618"],
];

const REFERENCE_PALETTE: readonly ReferencePaletteColor[] = RAW_PALETTE.map(
  ([name, editorial, hex]) => {
    const rgb = hexToRgb(hex);
    return {
      name,
      editorial,
      hex,
      rgb,
      hsl: rgbToHsl(rgb.r, rgb.g, rgb.b),
    };
  },
);

const EDITORIAL_BY_LOWER_NAME = new Map<string, string>(
  REFERENCE_PALETTE.map((entry) => [entry.name.toLowerCase(), entry.editorial]),
);

const hueDistance = (h1: number, h2: number): number => {
  const diff = Math.abs(h1 - h2);
  return Math.min(diff, 360 - diff);
};

/**
 * Classifies a hex color into a human-friendly fabric color name using
 * perceptual HSL neutrality gates + hue/lightness/RGB distance so greys,
 * creams, navies, and warm ochres are never misclassified as bright greens.
 */
export function getClosestColorName(hex: string): string {
  const rgb = hexToRgb(hex);
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);

  // 1. True darks and lights
  if (hsl.l <= 0.08) return "Black";
  if (hsl.l >= 0.94 && hsl.s <= 0.2) {
    return hsl.s >= 0.05 && hsl.h >= 25 && hsl.h <= 65 ? "Ivory" : "White";
  }

  // 2. Low-saturation neutrals (prevents #4f5b52 grey/slate from turning into Emerald)
  if (hsl.s < 0.14) {
    if (hsl.l <= 0.22) return "Black";
    if (hsl.l <= 0.38) return "Charcoal";
    if (hsl.l >= 0.85) return hsl.h >= 25 && hsl.h <= 65 ? "Ivory" : "White";
    if (hsl.l >= 0.72 && hsl.s >= 0.07 && hsl.h >= 22 && hsl.h <= 58) {
      return "Cream";
    }
    return "Grey";
  }

  // 3. Soft warm neutrals (cream / tan / beige)
  if (hsl.s < 0.28 && hsl.h >= 22 && hsl.h <= 55) {
    if (hsl.l >= 0.8) return "Cream";
    if (hsl.l >= 0.56) return "Tan";
  }

  // 4. Chromatic matching (weighted hue + lightness + saturation + RGB)
  let best = REFERENCE_PALETTE[0];
  let bestScore = Infinity;

  for (const candidate of REFERENCE_PALETTE) {
    if (candidate.hsl.s < 0.14) continue;
    const hDist = hueDistance(hsl.h, candidate.hsl.h) / 180; // 0..1
    const sDist = Math.abs(hsl.s - candidate.hsl.s);
    const lDist = Math.abs(hsl.l - candidate.hsl.l);
    const rgbDist =
      Math.sqrt(
        Math.pow(rgb.r - candidate.rgb.r, 2) +
          Math.pow(rgb.g - candidate.rgb.g, 2) +
          Math.pow(rgb.b - candidate.rgb.b, 2),
      ) / 441.67;

    const score = hDist * 2.4 + lDist * 1.45 + sDist * 0.65 + rgbDist * 0.8;
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  return best.name;
}

/**
 * Maps a form color label (e.g. "Emerald Green", "Grey", "Navy") to a concise
 * editorial color word for fabric naming without contradicting the form color.
 */
export function getEditorialColorWord(colorName: string): string {
  const trimmed = (colorName || "").trim();
  if (!trimmed || trimmed.toLowerCase() === "multi") return "Heritage";
  const mapped = EDITORIAL_BY_LOWER_NAME.get(trimmed.toLowerCase());
  if (mapped) return mapped;
  return trimmed
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}
