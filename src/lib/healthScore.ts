// A simple 0-100 Health Score for packaged food, worked out from the Open
// Food Facts data a barcode scan already returns: 60% nutrition quality
// (Nutri-Score), 30% how processed it is (NOVA group) and 10% additives.
// Without a Nutri-Score there is no score: "not enough data" beats a guess.

export type NutriGrade = 'a' | 'b' | 'c' | 'd' | 'e';
export type NovaGroup = 1 | 2 | 3 | 4;
export type HealthBand = 'excellent' | 'good' | 'poor' | 'bad';
export type HealthReason =
  | 'highSugar'
  | 'highSalt'
  | 'highSatFat'
  | 'highFat'
  | 'ultraProcessed'
  | 'goodProtein'
  | 'highFibre'
  | 'lowSugar'
  | 'noAdditives';

export interface ProductHealth {
  /** 0-100, or null when the product doesn't list enough to score it. */
  score: number | null;
  nutriGrade?: NutriGrade;
  nova?: NovaGroup;
  /** E-numbers such as "E330"; undefined when the product doesn't say. */
  additives?: string[];
  sugarLevel?: 'low' | 'moderate' | 'high';
  /** Sugar in one serving, or in 100 g (100 ml for drinks) when no serving is listed. */
  sugar?: SugarAmount;
  /** Grams of protein per 100 kcal: what the Protein Score is based on. */
  proteinPer100kcal?: number;
  reasons: { key: HealthReason; good: boolean }[];
}

export interface SugarAmount {
  grams: number;
  per: 'serving' | '100g' | '100ml';
  /** The serving as printed on the pack, e.g. "330 ml" or "1 bar (55 g)". */
  serving?: string;
}

export type ProteinGrade = 'a' | 'b' | 'c' | 'd' | 'e';

// Grams of protein per 100 kcal. For example: chicken breast about 19, a
// protein bar 10, eggs 9, milk 5, oats 3, crisps 1.
const PROTEIN_GRADES: [number, ProteinGrade][] = [
  [10, 'a'],
  [7, 'b'],
  [4, 'c'],
  [2, 'd'],
];

export function proteinGrade(per100kcal: number): ProteinGrade {
  for (const [min, grade] of PROTEIN_GRADES) if (per100kcal >= min) return grade;
  return 'e';
}

const NUTRI_POINTS: Record<NutriGrade, number> = { a: 100, b: 75, c: 50, d: 25, e: 5 };
const NOVA_POINTS: Record<NovaGroup, number> = { 1: 100, 2: 80, 3: 50, 4: 10 };
const MAX_REASONS = 4;

export function healthBand(score: number): HealthBand {
  if (score >= 75) return 'excellent';
  if (score >= 50) return 'good';
  if (score >= 25) return 'poor';
  return 'bad';
}

function additivePoints(count: number): number {
  return Math.max(0, 100 - count * 15);
}

function grade(product: Record<string, unknown>): NutriGrade | undefined {
  const raw = product.nutriscore_grade ?? product.nutrition_grades;
  const g = typeof raw === 'string' ? raw.toLowerCase() : '';
  return g === 'a' || g === 'b' || g === 'c' || g === 'd' || g === 'e' ? g : undefined;
}

function novaGroup(product: Record<string, unknown>): NovaGroup | undefined {
  const n = Number(product.nova_group);
  return n === 1 || n === 2 || n === 3 || n === 4 ? n : undefined;
}

function additiveCodes(product: Record<string, unknown>): string[] | undefined {
  const tags = product.additives_tags;
  if (Array.isArray(tags)) {
    const codes = tags
      .filter((t): t is string => typeof t === 'string')
      .map((t) => t.replace(/^[a-z]{2}:/, '').replace(/^e/, 'E'));
    // "E322" and its sub-type "E322i" are the same additive: keep the main one.
    return codes.filter((c) => !codes.some((other) => other !== c && c.startsWith(other)));
  }
  return typeof product.additives_n === 'number' && product.additives_n === 0 ? [] : undefined;
}

function per100g(product: Record<string, unknown>, name: string): number | undefined {
  const n = (product.nutriments ?? {}) as Record<string, unknown>;
  const v = n[`${name}_100g`];
  return typeof v === 'number' ? v : undefined;
}

function isDrink(product: Record<string, unknown>): boolean {
  const categories = Array.isArray(product.categories_tags) ? product.categories_tags : [];
  const quantity = typeof product.quantity === 'string' ? product.quantity : '';
  return categories.includes('en:beverages') || /\d\s*(ml|cl|l)\b/i.test(quantity);
}

function sugarAmount(product: Record<string, unknown>): SugarAmount | undefined {
  const n = (product.nutriments ?? {}) as Record<string, unknown>;
  const serving = typeof product.serving_size === 'string' ? product.serving_size.trim() : '';
  const perServing = n.sugars_serving;
  if (typeof perServing === 'number' && perServing >= 0 && perServing < 500) {
    return { grams: perServing, per: 'serving', serving: serving || undefined };
  }
  const per100 = per100g(product, 'sugars');
  if (per100 === undefined || per100 < 0 || per100 > 100) return undefined;
  return { grams: per100, per: isDrink(product) ? '100ml' : '100g' };
}

function proteinDensity(product: Record<string, unknown>): number | undefined {
  const protein = per100g(product, 'proteins');
  const kcal = per100g(product, 'energy-kcal');
  // Too few calories to judge, e.g. water, diet drinks or black coffee.
  if (protein === undefined || kcal === undefined || protein < 0 || kcal < 5) return undefined;
  const value = Math.round((protein / kcal) * 1000) / 10;
  // A gram of protein has 4 kcal, so more than 25 g per 100 kcal means the label data is wrong.
  return value <= 25 ? value : undefined;
}

export function productHealth(product: Record<string, unknown>): ProductHealth {
  const nutriGrade = grade(product);
  const nova = novaGroup(product);
  const additives = additiveCodes(product);

  let score: number | null = null;
  if (nutriGrade) {
    const parts: [number, number][] = [[NUTRI_POINTS[nutriGrade], 0.6]];
    if (nova) parts.push([NOVA_POINTS[nova], 0.3]);
    if (additives) parts.push([additivePoints(additives.length), 0.1]);
    const weight = parts.reduce((sum, [, w]) => sum + w, 0);
    score = Math.round(parts.reduce((sum, [p, w]) => sum + p * w, 0) / weight);
  }

  const levels = (product.nutrient_levels ?? {}) as Record<string, unknown>;
  const bad: HealthReason[] = [];
  const good: HealthReason[] = [];
  if (nova === 4) bad.push('ultraProcessed');
  if (levels.sugars === 'high') bad.push('highSugar');
  if (levels.salt === 'high') bad.push('highSalt');
  if (levels['saturated-fat'] === 'high') bad.push('highSatFat');
  else if (levels.fat === 'high') bad.push('highFat');
  if ((per100g(product, 'proteins') ?? 0) >= 10) good.push('goodProtein');
  if ((per100g(product, 'fiber') ?? 0) >= 6) good.push('highFibre');
  if (levels.sugars === 'low') good.push('lowSugar');
  if (additives && additives.length === 0) good.push('noAdditives');

  const reasons = [
    ...bad.map((key) => ({ key, good: false })),
    ...good.map((key) => ({ key, good: true })),
  ].slice(0, MAX_REASONS);

  const sugars = levels.sugars;
  const sugarLevel = sugars === 'low' || sugars === 'moderate' || sugars === 'high' ? sugars : undefined;

  return {
    score,
    nutriGrade,
    nova,
    additives,
    sugarLevel,
    sugar: sugarAmount(product),
    proteinPer100kcal: proteinDensity(product),
    reasons,
  };
}
