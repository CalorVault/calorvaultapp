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
  reasons: { key: HealthReason; good: boolean }[];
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

  return { score, nutriGrade, nova, additives, sugarLevel, reasons };
}
