import { getCached, setCached } from '../storage/db';
import { ProductInfo } from './barcodeApi';
import { deviceRegion } from './deviceLanguage';
import { productHealth } from './healthScore';

// Healthier alternatives for a product that scores below "Good": popular
// products from the same category, sold in the person's country, that score
// "Good" or better. Found with Open Food Facts' free search service.

const SEARCH = 'https://search.openfoodfacts.org/search';
/** Products scoring under this get alternatives, and alternatives must reach it ("Good"). */
export const ALTERNATIVE_MIN_SCORE = 50;
// Shown in a row you slide sideways.
const MAX_ALTERNATIVES = 10;
// The three most specific categories ("potato crisps", "potato snacks",
// "crisps") are searched together. One broader category is tried only if they
// found fewer than three products. The broadest two ("beverages",
// "plant-based foods") are never used.
const CORE_LEVELS = 3;
const WIDEN_BELOW = 3;
const SKIP_BROADEST = 2;
const RESULTS_PER_SEARCH = 50;
const CACHE_MS = 7 * 24 * 60 * 60 * 1000;

export interface Alternative {
  code: string;
  name: string;
  brand?: string;
  imageUrl?: string;
  score: number;
}

let countries: Record<string, string> | null = null;

// Open Food Facts files products under country names ("en:ireland"), so the
// phone's region code ("IE") is looked up in their own list.
function offCountry(region: string | undefined): string | undefined {
  if (!region) return undefined;
  if (!countries) countries = require('../data/offCountries.json') as Record<string, string>;
  return countries[region];
}

// Text typed in capitals ("WALKERS SENSATIONS") reads better as "Walkers Sensations".
function softenCaps(text: string): string {
  if (/[a-z]/.test(text)) return text;
  return text.replace(/[A-Z]{4,}/g, (word) => word[0] + word.slice(1).toLowerCase());
}

// Brands typed in lower case or as tags ("dunnes-stores") read better as "Dunnes Stores".
function tidyBrand(raw: unknown): string | undefined {
  const first = Array.isArray(raw) ? raw[0] : typeof raw === 'string' ? raw.split(',')[0] : undefined;
  if (typeof first !== 'string') return undefined;
  const brand = first.replace(/^[a-z]{2}:/, '').trim();
  if (!brand) return undefined;
  if (brand !== brand.toLowerCase()) return softenCaps(brand);
  return brand.replace(/-/g, ' ').replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}

function sameProductKey(name: string, brand?: string): string {
  return `${name.trim().toLowerCase()}|${(brand ?? '').trim().toLowerCase()}`;
}

function toAlternative(hit: Record<string, unknown>, language: string): Alternative | null {
  const health = productHealth({
    nutrition_grades: hit.nutrition_grades,
    nova_group: hit.nova_group,
    additives_tags: hit.additives,
    additives_n: hit.additives_n,
  });
  // Only suggest products we know fully: a missing processing level or
  // additive list would make the score look better than it is.
  if (health.score === null || !health.nova || !health.additives) return null;
  const localName = hit[`product_name_${language}`];
  const name = (typeof localName === 'string' && localName.trim()) || (typeof hit.product_name === 'string' && hit.product_name.trim());
  const brand = tidyBrand(hit.brands);
  const imageUrl = typeof hit.image_front_small_url === 'string' ? hit.image_front_small_url : undefined;
  if (typeof hit.code !== 'string' || !name || !brand || !imageUrl) return null;
  return { code: hit.code, name: softenCaps(name), brand, imageUrl, score: health.score };
}

async function searchCategory(category: string, country: string, language: string): Promise<Record<string, unknown>[]> {
  const q = `categories:"${category}" AND countries:"en:${country}" AND nutrition_grades:(a OR b OR c)`;
  const fields = [
    'code',
    'product_name',
    `product_name_${language}`,
    'brands',
    'image_front_small_url',
    'nutrition_grades',
    'nova_group',
    'additives',
    'additives_n',
  ].join(',');
  const query = [
    `q=${encodeURIComponent(q)}`,
    'sort_by=-unique_scans_n',
    `page_size=${RESULTS_PER_SEARCH}`,
    `fields=${encodeURIComponent(fields)}`,
  ].join('&');
  const res = await fetch(`${SEARCH}?${query}`);
  if (!res.ok) throw new Error(`Alternatives search failed (${res.status})`);
  const data = await res.json();
  return Array.isArray(data?.hits) ? data.hits : [];
}

// Empty when the product already scores "Good", can't be scored, or nothing
// better is sold nearby. Throws when the search can't be reached, so a failed
// search isn't remembered as "no alternatives".
export async function findAlternatives(
  product: ProductInfo,
  score: number | null,
  language: string
): Promise<Alternative[]> {
  if (score === null || score >= ALTERNATIVE_MIN_SCORE) return [];
  const country = offCountry(deviceRegion());
  // Most specific first.
  const levels = (product.categories ?? [])
    .filter((c) => !c.includes('"'))
    .slice(SKIP_BROADEST)
    .reverse()
    .slice(0, CORE_LEVELS + 1);
  if (!country || levels.length === 0) return [];

  const cacheKey = `${product.code}:${country}:${language}`;
  const cached = await getCached<Alternative[]>('alternatives2', cacheKey, CACHE_MS);
  if (cached) return cached;

  const found: Alternative[] = [];
  const seen = new Set([sameProductKey(product.name, product.brand)]);
  const add = (hits: Record<string, unknown>[]) => {
    for (const hit of hits) {
      if (found.length >= MAX_ALTERNATIVES) return;
      const alt = toAlternative(hit, language);
      if (!alt || alt.code === product.code || alt.score < ALTERNATIVE_MIN_SCORE) continue;
      const key = sameProductKey(alt.name, alt.brand);
      if (seen.has(key)) continue;
      seen.add(key);
      found.push(alt);
    }
  };

  // One failed search doesn't hide the others' results, but then the
  // result isn't remembered, so the next look tries again.
  let complete = true;
  const search = (category: string) =>
    searchCategory(category, country, language).catch(() => {
      complete = false;
      return null;
    });

  const core = await Promise.all(levels.slice(0, CORE_LEVELS).map(search));
  if (core.every((hits) => hits === null)) throw new Error('Alternatives search failed');
  for (const hits of core) if (hits) add(hits);
  if (found.length < WIDEN_BELOW && levels.length > CORE_LEVELS) {
    const wider = await search(levels[CORE_LEVELS]);
    if (wider) add(wider);
  }
  if (complete) await setCached('alternatives2', cacheKey, found);
  return found;
}
