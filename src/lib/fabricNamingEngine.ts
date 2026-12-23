import {
  getClosestColorName,
  getEditorialColorWord,
  rgbToHex,
  rgbToHsl,
} from "../utils/colorMatcher.js";

export type FabricNameSuggestionStyle =
  | "Descriptive"
  | "Heritage"
  | "Editorial"
  | "Modern";

export interface FabricNameSuggestionItem {
  readonly name: string;
  readonly style: FabricNameSuggestionStyle;
}

export interface FabricPaletteResult {
  readonly primaryHex: string;
  readonly secondaryHex: string | null;
  readonly primaryColor: string;
  readonly secondaryColor: string | null;
  readonly visualSeed: number;
}

export interface FabricNameSuggestionInput {
  readonly primaryColor?: string | null;
  readonly secondaryColor?: string | null;
  readonly category?: string | null;
  readonly existingFabricNames?: readonly string[];
  readonly previousSuggestions?: readonly string[];
  readonly seed?: number;
  readonly count?: number;
}

export interface LocalFabricNamingOptions {
  readonly category?: string | null;
  readonly fallbackColor?: string | null;
  readonly existingFabricNames?: readonly string[];
  readonly seedOffset?: number;
}

export interface LocalFabricNamingResult {
  readonly suggestions: string[];
  readonly suggestionItems: FabricNameSuggestionItem[];
  readonly primaryHex: string | null;
  readonly secondaryHex: string | null;
  readonly primaryColor: string | null;
  readonly secondaryColor: string | null;
}

const NIGERIAN_HERITAGE_ROOTS = [
  "Zaria",
  "Eko",
  "Abeokuta",
  "Benin",
  "Enugu",
  "Kano",
  "Calabar",
  "Ife",
  "Oyo",
  "Aba",
  "Nsukka",
  "Awka",
  "Owerri",
  "Ibadan",
  "Jos",
  "Kogi",
] as const;

const EDITORIAL_MODIFIERS = [
  "Sovereign",
  "Signature",
  "Atelier",
  "Noble",
  "Imperial",
  "Heirloom",
  "Grand",
  "Bespoke",
  "Monarch",
  "Classic",
  "Refined",
  "Regal",
] as const;

const DESCRIPTIVE_TONES = [
  "Deep",
  "Rich",
  "Woven",
  "Lustre",
  "Spun",
  "Artisan",
  "Textured",
  "Handloom",
] as const;

const CATEGORY_MOTIFS: Readonly<Record<string, readonly string[]>> = {
  "hitarget ankara": [
    "Wax",
    "Print",
    "Motif",
    "Tapestry",
    "Medallion",
    "Wave",
    "Ribbon",
    "Mosaic",
  ],
  "hollandis ankara": [
    "Wax",
    "Print",
    "Medallion",
    "Tapestry",
    "Lattice",
    "Wave",
    "Motif",
    "Crest",
  ],
  "aso-oke": [
    "Loom",
    "Weave",
    "Brocade",
    "Stripe",
    "Drape",
    "Band",
    "Thread",
  ],
  adire: [
    "Resist",
    "Ripple",
    "Mist",
    "Craft",
    "Drift",
    "Wave",
    "Swirl",
  ],
  "isiagu (akwa-oche)": [
    "Regalia",
    "Crest",
    "Velvet",
    "Emblem",
    "Crown",
    "Shield",
    "Sovereign",
  ],
  lace: [
    "Filigree",
    "Voile",
    "Bloom",
    "Guipure",
    "Lacework",
    "Grace",
    "Petal",
  ],
  kampala: [
    "Dyework",
    "Marbled",
    "Artisan",
    "Wave",
    "Swirl",
    "Studio",
    "Drift",
  ],
};

const GENERAL_MOTIFS = [
  "Weave",
  "Stripe",
  "Lattice",
  "Mosaic",
  "Crest",
  "Thread",
  "Wave",
  "Chevron",
  "Tapestry",
  "Crown",
  "Grid",
  "Motif",
] as const;

const mulberry32 = (seed: number) => {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const hashString = (value: string): number => {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash | 0;
};

const rgbDistance = (
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number =>
  Math.sqrt(
    Math.pow(r2 - r1, 2) + Math.pow(g2 - g1, 2) + Math.pow(b2 - b1, 2),
  );

interface ColorBucket {
  weight: number;
  rSum: number;
  gSum: number;
  bSum: number;
  satSum: number;
  lightSum: number;
}

/**
 * Extracts primary & secondary fabric swatch colors from an RGBA pixel buffer.
 * Uses center-weighted cropping (middle 60% of the photo) and de-weights flat
 * low-saturation floor/table neutrals when chromatic fabric pixels are present.
 */
export const extractFabricPaletteFromPixels = (
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): FabricPaletteResult => {
  const buckets = new Map<number, ColorBucket>();
  const xMin = Math.floor(width * 0.2);
  const xMax = Math.max(xMin + 1, Math.ceil(width * 0.8));
  const yMin = Math.floor(height * 0.2);
  const yMax = Math.max(yMin + 1, Math.ceil(height * 0.8));

  const coreXMin = Math.floor(width * 0.3);
  const coreXMax = Math.ceil(width * 0.7);
  const coreYMin = Math.floor(height * 0.3);
  const coreYMax = Math.ceil(height * 0.7);

  let visualSeed = 17;
  let chromaticWeight = 0;
  let totalWeight = 0;

  const sampleRegion = (
    startX: number,
    endX: number,
    startY: number,
    endY: number,
    useCoreWeight: boolean,
  ) => {
    for (let y = startY; y < endY; y += 1) {
      for (let x = startX; x < endX; x += 1) {
        const idx = (y * width + x) * 4;
        const a = rgba[idx + 3];
        if (a <= 128) continue;

        const r = rgba[idx];
        const g = rgba[idx + 1];
        const b = rgba[idx + 2];

        const inCore =
          useCoreWeight &&
          x >= coreXMin &&
          x < coreXMax &&
          y >= coreYMin &&
          y < coreYMax;
        const weight = inCore ? 2 : 1;

        const hsl = rgbToHsl(r, g, b);
        if (hsl.s >= 0.18 || hsl.l <= 0.24) {
          chromaticWeight += weight;
        }
        totalWeight += weight;

        if (((x + y) & 3) === 0) {
          visualSeed = ((visualSeed << 5) - visualSeed + ((r << 16) ^ (g << 8) ^ b)) | 0;
        }

        // Quantize to 16 levels per channel (4-bit) to group similar weave shades
        const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
        const existing = buckets.get(key);
        if (existing) {
          existing.weight += weight;
          existing.rSum += r * weight;
          existing.gSum += g * weight;
          existing.bSum += b * weight;
          existing.satSum += hsl.s * weight;
          existing.lightSum += hsl.l * weight;
        } else {
          buckets.set(key, {
            weight,
            rSum: r * weight,
            gSum: g * weight,
            bSum: b * weight,
            satSum: hsl.s * weight,
            lightSum: hsl.l * weight,
          });
        }
      }
    }
  };

  sampleRegion(xMin, xMax, yMin, yMax, true);
  if (totalWeight === 0) {
    sampleRegion(0, width, 0, height, false);
  }

  if (totalWeight === 0 || buckets.size === 0) {
    return {
      primaryHex: "#2e3a1e",
      secondaryHex: null,
      primaryColor: "Forest Green",
      secondaryColor: null,
      visualSeed: 17,
    };
  }

  const hasChromaticFabric = chromaticWeight / totalWeight >= 0.18;

  const ranked = [...buckets.values()]
    .map((bucket) => {
      const r = bucket.rSum / bucket.weight;
      const g = bucket.gSum / bucket.weight;
      const b = bucket.bSum / bucket.weight;
      const avgS = bucket.satSum / bucket.weight;
      const avgL = bucket.lightSum / bucket.weight;
      const isLikelyFlatFloorNeutral =
        hasChromaticFabric && avgS < 0.16 && avgL > 0.42 && avgL < 0.88;
      const chromaBoost = avgS >= 0.25 ? 1.25 : 1;
      const score =
        bucket.weight * (isLikelyFlatFloorNeutral ? 0.3 : chromaBoost);
      const hex = rgbToHex(r, g, b);
      return {
        r,
        g,
        b,
        hex,
        colorName: getClosestColorName(hex),
        weight: bucket.weight,
        score,
      };
    })
    .sort((a, b) => b.score - a.score);

  const primary = ranked[0];
  let secondary: (typeof ranked)[number] | null = null;

  for (let i = 1; i < ranked.length; i += 1) {
    const candidate = ranked[i];
    if (candidate.weight / totalWeight < 0.05) continue;
    if (candidate.colorName === primary.colorName) continue;
    if (
      rgbDistance(
        primary.r,
        primary.g,
        primary.b,
        candidate.r,
        candidate.g,
        candidate.b,
      ) < 62
    ) {
      continue;
    }
    secondary = candidate;
    break;
  }

  return {
    primaryHex: primary.hex,
    secondaryHex: secondary ? secondary.hex : null,
    primaryColor: primary.colorName,
    secondaryColor: secondary ? secondary.colorName : null,
    visualSeed,
  };
};

const getCategoryMotifs = (category?: string | null): readonly string[] => {
  const key = (category || "").trim().toLowerCase();
  return CATEGORY_MOTIFS[key] ?? GENERAL_MOTIFS;
};

const firstWordOf = (name: string): string =>
  (name.trim().split(/\s+/)[0] || "").toLowerCase();

const lastWordOf = (name: string): string => {
  const parts = name.trim().split(/\s+/);
  return (parts[parts.length - 1] || "").toLowerCase();
};

const normalizeNameKey = (name: string): string =>
  name.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Pure, instant, catalogue-deduplicated fabric name generator.
 * Produces varied styles (Descriptive, Heritage, Editorial, Modern) aligned
 * with the selected color(s) and category without ever inventing a random category.
 */
export const generateFabricNameSuggestionsFromTraits = (
  input: FabricNameSuggestionInput,
): FabricNameSuggestionItem[] => {
  const count = Math.max(1, Math.min(6, input.count ?? 4));
  const primaryWord = getEditorialColorWord(input.primaryColor || "Heritage");
  const secondaryRaw = input.secondaryColor?.trim() || "";
  const secondaryWord =
    secondaryRaw &&
    getEditorialColorWord(secondaryRaw).toLowerCase() !==
      primaryWord.toLowerCase()
      ? getEditorialColorWord(secondaryRaw)
      : null;

  const categoryMotifs = getCategoryMotifs(input.category);
  const allMotifs = [
    ...categoryMotifs,
    ...GENERAL_MOTIFS.filter((m) => !categoryMotifs.includes(m)),
  ];

  const blockedNames = new Set<string>();
  for (const name of input.existingFabricNames ?? []) {
    if (name?.trim()) blockedNames.add(normalizeNameKey(name));
  }
  for (const name of input.previousSuggestions ?? []) {
    if (name?.trim()) blockedNames.add(normalizeNameKey(name));
  }

  const baseSeed =
    (input.seed ?? 0) ^
    hashString(
      `${primaryWord}|${secondaryWord ?? ""}|${input.category ?? ""}|${blockedNames.size}`,
    );
  const rng = mulberry32(baseSeed);

  const pick = <T,>(items: readonly T[]): T =>
    items[Math.floor(rng() * items.length)];

  const results: FabricNameSuggestionItem[] = [];
  const usedFirstWords = new Set<string>();
  const usedLastWords = new Set<string>();

  const tryAdd = (
    style: FabricNameSuggestionStyle,
    buildCandidate: (attempt: number) => string,
  ) => {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const candidate = buildCandidate(attempt).replace(/\s+/g, " ").trim();
      const key = normalizeNameKey(candidate);
      if (!candidate || blockedNames.has(key)) continue;
      const first = firstWordOf(candidate);
      const last = lastWordOf(candidate);
      // Enforce distinct opening words and distinct closing nouns within a batch
      if (attempt < 40 && (usedFirstWords.has(first) || usedLastWords.has(last))) {
        continue;
      }
      blockedNames.add(key);
      usedFirstWords.add(first);
      usedLastWords.add(last);
      results.push({ name: candidate, style });
      return true;
    }
    return false;
  };

  // 1. Descriptive (duo-color or rich color + category motif)
  tryAdd("Descriptive", () => {
    const motif = pick(categoryMotifs);
    if (secondaryWord) {
      return rng() > 0.45
        ? `${primaryWord} & ${secondaryWord} ${motif}`
        : `${primaryWord} ${secondaryWord} ${motif}`;
    }
    const tone = pick(DESCRIPTIVE_TONES);
    return `${tone} ${primaryWord} ${motif}`;
  });

  // 2. Heritage (Nigerian regional/cultural anchor + color + motif)
  if (results.length < count) {
    tryAdd("Heritage", () => {
      const place = pick(NIGERIAN_HERITAGE_ROOTS);
      const motif = pick(allMotifs);
      const colorForHeritage =
        secondaryWord && rng() > 0.65 ? secondaryWord : primaryWord;
      return `${place} ${colorForHeritage} ${motif}`;
    });
  }

  // 3. Editorial (brand luxury modifier + color + category motif)
  if (results.length < count) {
    tryAdd("Editorial", () => {
      const modifier = pick(EDITORIAL_MODIFIERS);
      const motif = pick(categoryMotifs);
      return `${modifier} ${primaryWord} ${motif}`;
    });
  }

  // 4. Modern (concise accent-forward or clean storefront title)
  if (results.length < count) {
    tryAdd("Modern", () => {
      const motif = pick(GENERAL_MOTIFS);
      if (secondaryWord) {
        const placeOrMod =
          rng() > 0.5 ? pick(NIGERIAN_HERITAGE_ROOTS) : pick(EDITORIAL_MODIFIERS);
        return `${placeOrMod} ${secondaryWord} ${motif}`;
      }
      const place = pick(NIGERIAN_HERITAGE_ROOTS);
      return `${place} ${motif} in ${primaryWord}`;
    });
  }

  // Guarantee requested count even after dozens of regenerations
  let fallbackIndex = 1;
  while (results.length < count && fallbackIndex < 200) {
    const place = NIGERIAN_HERITAGE_ROOTS[(fallbackIndex - 1) % NIGERIAN_HERITAGE_ROOTS.length];
    const motif = allMotifs[(fallbackIndex - 1) % allMotifs.length];
    const candidate = `${place} ${primaryWord} ${motif} ${fallbackIndex}`;
    const key = normalizeNameKey(candidate);
    if (!blockedNames.has(key)) {
      blockedNames.add(key);
      results.push({ name: candidate, style: "Modern" });
    }
    fallbackIndex += 1;
  }

  return results;
};

/**
 * Loads an image (preferably a local data URL to avoid CORS taint) into an
 * offscreen canvas and extracts a center-weighted fabric palette.
 */
export const extractFabricPaletteFromImage = async (
  imageBase64OrUrl: string,
): Promise<FabricPaletteResult | null> => {
  if (!imageBase64OrUrl || typeof document === "undefined") {
    return null;
  }

  return new Promise((resolve) => {
    const img = new globalThis.Image();
    if (!imageBase64OrUrl.startsWith("data:")) {
      img.crossOrigin = "anonymous";
    }

    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }

        const MAX_SIZE = 120;
        let width = img.naturalWidth || img.width || MAX_SIZE;
        let height = img.naturalHeight || img.height || MAX_SIZE;
        if (width > height) {
          if (width > MAX_SIZE) {
            height = Math.max(1, Math.round((height * MAX_SIZE) / width));
            width = MAX_SIZE;
          }
        } else if (height > MAX_SIZE) {
          width = Math.max(1, Math.round((width * MAX_SIZE) / height));
          height = MAX_SIZE;
        }

        canvas.width = width;
        canvas.height = height;
        ctx.drawImage(img, 0, 0, width, height);
        const imageData = ctx.getImageData(0, 0, width, height);
        resolve(extractFabricPaletteFromPixels(imageData.data, width, height));
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => resolve(null);
    img.src = imageBase64OrUrl;
  });
};

/**
 * Generates local fabric name suggestions and (when readable) a consistent
 * center-weighted primary + secondary color palette. Never invents a random category.
 */
export const generateLocalFabricNames = async (
  imageBase64OrUrl: string,
  previousSuggestions: readonly string[] = [],
  options: LocalFabricNamingOptions = {},
): Promise<LocalFabricNamingResult> => {
  const palette = await extractFabricPaletteFromImage(imageBase64OrUrl);
  const primaryColor = palette?.primaryColor ?? options.fallbackColor ?? "Heritage";
  const secondaryColor = palette?.secondaryColor ?? null;

  const suggestionItems = generateFabricNameSuggestionsFromTraits({
    primaryColor,
    secondaryColor,
    category: options.category,
    existingFabricNames: options.existingFabricNames,
    previousSuggestions,
    seed:
      (palette?.visualSeed ?? 0) +
      (options.seedOffset ?? previousSuggestions.length * 9973),
    count: 4,
  });

  return {
    suggestions: suggestionItems.map((item) => item.name),
    suggestionItems,
    primaryHex: palette?.primaryHex ?? null,
    secondaryHex: palette?.secondaryHex ?? null,
    primaryColor: palette?.primaryColor ?? null,
    secondaryColor,
  };
};
