import { LANGUAGES } from '../i18n/languages';
import Purchases from 'react-native-purchases';
import { getCached, getInstallId, getLanguage, setCached } from '../storage/db';
import { Diet, NutrientEstimate } from '../types';
import { parseMicros } from './nutrients';
import { AI_PROXY_KEY, BUILT_IN_SUPABASE_ANON_KEY, BUILT_IN_SUPABASE_URL } from './config';
import { isPurchasesSupported } from './purchases';

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';
const MODEL = 'claude-sonnet-5';

const ESTIMATE_SYSTEM_PROMPT = `You are a nutrition estimation assistant inside a fitness app.
Given a photo of food or a spoken description of a meal, identify the food and estimate
a reasonable serving size and its nutrition. Always respond with ONLY a single JSON object
(no markdown fences, no extra text) matching exactly this shape:

{
  "foodName": string,       // short human-readable name, e.g. "Grilled chicken breast"
  "quantity": string,       // estimated serving, e.g. "1 cup (150g)"
  "calories": number,       // kcal, integer
  "proteinG": number,       // grams, integer
  "carbsG": number,         // grams, integer
  "fatG": number,           // grams, integer
  "confidence": "low" | "medium" | "high",
  "micros": {               // your best estimate for the same serving
    "fiberG": number, "sugarG": number, "satFatG": number, "saltG": number,
    "ironMg": number, "calciumMg": number, "potassiumMg": number,
    "vitaminCMg": number, "vitaminDMcg": number, "vitaminB12Mcg": number
  }
}

If multiple foods are present, combine them into one aggregate estimate for the whole
plate/meal. If you truly cannot identify any food, still return your best guess with
"confidence": "low".`;

const LABEL_SYSTEM_PROMPT = `You are reading a nutrition facts label from packaged food inside a
fitness app. Given a photo of a nutrition facts label, read the values PRINTED on it directly --
do not estimate or guess. Use the serving size shown on the label as "quantity". Always respond
with ONLY a single JSON object (no markdown fences, no extra text) matching exactly this shape:

{
  "foodName": string,       // product/food name if visible, else a short generic name
  "quantity": string,       // the serving size printed on the label, e.g. "1 cup (240ml)"
  "calories": number,       // kcal per serving, integer
  "proteinG": number,       // grams per serving, integer
  "carbsG": number,         // grams per serving, integer
  "fatG": number,           // grams per serving, integer
  "confidence": "low" | "medium" | "high",
  "micros": {               // values printed on the label; estimate any that are not shown
    "fiberG": number, "sugarG": number, "satFatG": number, "saltG": number,
    "ironMg": number, "calciumMg": number, "potassiumMg": number,
    "vitaminCMg": number, "vitaminDMcg": number, "vitaminB12Mcg": number
  }
}

If you can clearly read the label, use "confidence": "high". If part of it is blurry or cut off,
give your best reading and lower the confidence accordingly.`;

const DRINK_SYSTEM_PROMPT = `You are a nutrition estimation assistant inside a fitness app, looking
at a photo of a drink (a cup, bottle, can, or glass). Identify the drink and estimate its serving
size and nutrition, accounting for the typical size of that container. Always respond with ONLY a
single JSON object (no markdown fences, no extra text) matching exactly this shape:

{
  "foodName": string,
  "quantity": string,       // e.g. "1 can (355ml)", "1 cup (240ml)"
  "calories": number,
  "proteinG": number,
  "carbsG": number,
  "fatG": number,
  "confidence": "low" | "medium" | "high",
  "micros": {               // your best estimate for the same serving
    "fiberG": number, "sugarG": number, "satFatG": number, "saltG": number,
    "ironMg": number, "calciumMg": number, "potassiumMg": number,
    "vitaminCMg": number, "vitaminDMcg": number, "vitaminB12Mcg": number
  }
}`;

const SUGGEST_SYSTEM_PROMPT = `You are a friendly nutrition coach inside a fitness app. Given a
calorie/macro target -- and optionally a free-form question from the user, or a specific meal to
find alternatives to -- suggest realistic, everyday meals that fit. Always respond with ONLY a
JSON array (no markdown fences, no extra text) of exactly 3 suggestions, each matching this shape:

[
  {
    "icon": string,      // one emoji representing the meal, e.g. "🌯"
    "name": string,      // short name, e.g. "Chicken burrito bowl"
    "calories": number,  // kcal, integer
    "proteinG": number,  // grams, integer
    "carbsG": number,    // grams, integer
    "fatG": number        // grams, integer
  }
]

Suggestions must be common, realistic meals a person could actually go make or order (not
exotic or vague), varied from each other, and should land close to the given target. If told
to avoid repeating earlier suggestions, give genuinely different meals.`;

export class AiFoodError extends Error {}

function extractJson(text: string): NutrientEstimate {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) {
    throw new AiFoodError('AI response did not contain JSON: ' + text);
  }
  const parsed = JSON.parse(match[0]);
  const required = ['foodName', 'quantity', 'calories', 'proteinG', 'carbsG', 'fatG'];
  for (const key of required) {
    if (!(key in parsed)) {
      throw new AiFoodError(`AI response missing "${key}"`);
    }
  }
  return {
    foodName: String(parsed.foodName),
    quantity: String(parsed.quantity),
    calories: Math.round(Number(parsed.calories)),
    proteinG: Math.round(Number(parsed.proteinG)),
    carbsG: Math.round(Number(parsed.carbsG)),
    fatG: Math.round(Number(parsed.fatG)),
    confidence: parsed.confidence ?? 'medium',
    micros: parseMicros(parsed.micros),
  };
}

export interface MealSuggestion {
  icon: string;
  name: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

function extractJsonArray(text: string): MealSuggestion[] {
  const match = text.match(/\[[\s\S]*\]/);
  if (!match) {
    throw new AiFoodError('AI response did not contain a JSON array: ' + text);
  }
  const parsed = JSON.parse(match[0]);
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new AiFoodError('AI response array was empty');
  }
  return parsed.map((item) => ({
    icon: typeof item.icon === 'string' && item.icon ? item.icon : '🍽️',
    name: String(item.name),
    calories: Math.round(Number(item.calories)),
    proteinG: Math.round(Number(item.proteinG)),
    carbsG: Math.round(Number(item.carbsG)),
    fatG: Math.round(Number(item.fatG)),
  }));
}

// Without a personal key, the request goes to the app's `ai-proxy` Edge
// Function, which adds the real key server-side and enforces daily limits.
// The RevenueCat subscriber id, so the server can check this phone really has
// Premium before running the AI.
async function revenueCatUserId(): Promise<string | undefined> {
  if (!isPurchasesSupported()) return undefined;
  try {
    return await Purchases.getAppUserID();
  } catch {
    return undefined;
  }
}

async function proxyRequest(
  systemPrompt: string,
  content: Array<Record<string, unknown>>,
  installId: string,
  cache: boolean
) {
  const appUserId = await revenueCatUserId();
  return fetch(`${BUILT_IN_SUPABASE_URL}/functions/v1/ai-proxy`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      apikey: BUILT_IN_SUPABASE_ANON_KEY,
      authorization: `Bearer ${BUILT_IN_SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify({ system: systemPrompt, content, installId, cache, appUserId }),
  });
}

// Food and meal names come back in the app's language; the JSON shape and
// numbers stay the same.
async function withAppLanguage(systemPrompt: string): Promise<string> {
  const language = await getLanguage();
  if (language === 'en') return systemPrompt;
  const name = LANGUAGES.find((l) => l.code === language)?.englishName;
  return (
    `${systemPrompt}\n\nWrite every text value (food and meal names, serving sizes) in ${name}. ` +
    'Keep the JSON keys and numbers exactly as specified.'
  );
}

// `cache` lets the server answer a repeat of the exact same request (e.g.
// "a banana" in English) from a saved answer instead of asking Claude again.
async function callClaude(
  apiKey: string,
  basePrompt: string,
  content: Array<Record<string, unknown>>,
  cache = false
): Promise<string> {
  const systemPrompt = await withAppLanguage(basePrompt);
  const response =
    apiKey === AI_PROXY_KEY
      ? await proxyRequest(systemPrompt, content, await getInstallId(), cache)
      : await directRequest(apiKey, systemPrompt, content);

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    if (response.status === 429) {
      throw new AiFoodError("You've reached today's AI limit. Try again tomorrow.");
    }
    if (response.status === 403) {
      throw new AiFoodError('AI features need CalorVault Premium. If you just subscribed, try Restore purchases.');
    }
    throw new AiFoodError(
      `Claude API error ${response.status}: ${body || response.statusText}`
    );
  }

  const data = await response.json();
  if (data?.stop_reason === 'refusal') {
    throw new AiFoodError("The AI couldn't help with that one. Try describing the food differently.");
  }
  // The answer can come after a thinking block, so read every text block
  // rather than assuming the first block is the answer.
  const blocks: Array<{ type?: string; text?: unknown }> = Array.isArray(data?.content) ? data.content : [];
  const text = blocks
    .filter((b) => b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text as string)
    .join('');
  if (!text.trim()) {
    throw new AiFoodError("Couldn't read the AI's answer. Please try again.");
  }
  return text;
}

function directRequest(
  apiKey: string,
  systemPrompt: string,
  content: Array<Record<string, unknown>>
) {
  return fetch(ANTHROPIC_API_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': ANTHROPIC_VERSION,
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    // Sonnet 5 thinks before answering when a request is harder (e.g. a meal
    // with several foods). Low effort keeps that quick, and the token limit
    // leaves room for the thinking plus the JSON answer.
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 4000,
      output_config: { effort: 'low' },
      system: systemPrompt,
      messages: [{ role: 'user', content }],
    }),
  });
}

export type PhotoScanMode = 'auto' | 'meal' | 'label' | 'drink';

const PHOTO_SCAN_SYSTEM_PROMPTS: Record<PhotoScanMode, string> = {
  auto: ESTIMATE_SYSTEM_PROMPT,
  meal: ESTIMATE_SYSTEM_PROMPT,
  label: LABEL_SYSTEM_PROMPT,
  drink: DRINK_SYSTEM_PROMPT,
};

const PHOTO_SCAN_USER_PROMPTS: Record<PhotoScanMode, string> = {
  auto: 'Identify this food and estimate its nutrition. Respond with only the JSON object.',
  meal: 'Identify this meal and estimate its nutrition. Respond with only the JSON object.',
  label: 'Read this nutrition facts label and report its printed values. Respond with only the JSON object.',
  drink: 'Identify this drink and estimate its nutrition. Respond with only the JSON object.',
};

export async function estimateNutritionFromPhoto(
  apiKey: string,
  base64Image: string,
  mode: PhotoScanMode = 'auto',
  mediaType: 'image/jpeg' | 'image/png' = 'image/jpeg'
): Promise<NutrientEstimate> {
  const text = await callClaude(apiKey, PHOTO_SCAN_SYSTEM_PROMPTS[mode], [
    {
      type: 'image',
      source: { type: 'base64', media_type: mediaType, data: base64Image },
    },
    {
      type: 'text',
      text: PHOTO_SCAN_USER_PROMPTS[mode],
    },
  ]);
  return extractJson(text);
}

const TEXT_ESTIMATE_CACHE_MS = 30 * 24 * 60 * 60 * 1000;

// The same description in the same language gives the same answer, so it's
// remembered on the phone for 30 days (instant, and no AI use counted).
export async function estimateNutritionFromText(
  apiKey: string,
  description: string
): Promise<NutrientEstimate> {
  const normalized = description.trim().toLowerCase().replace(/\s+/g, ' ');
  const cacheKey = `${await getLanguage()}|${normalized}`;
  const cached = await getCached<NutrientEstimate>('aiText2', cacheKey, TEXT_ESTIMATE_CACHE_MS);
  if (cached) return cached;

  const text = await callClaude(
    apiKey,
    ESTIMATE_SYSTEM_PROMPT,
    [
      {
        type: 'text',
        text:
          `The user said: "${normalized}". Identify everything they ate and estimate its nutrition. ` +
          'If they mention more than one food or drink, add them all together into one combined estimate ' +
          'and name it after all the items, e.g. "2 eggs + toast". Respond with only the JSON object.',
      },
    ],
    true
  );
  const estimate = extractJson(text);
  await setCached('aiText2', cacheKey, estimate);
  return estimate;
}

export interface SuggestMealsParams {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  question?: string;
  avoid?: string[];
  diet?: Diet;
}

export async function suggestMeals(
  apiKey: string,
  params: SuggestMealsParams
): Promise<MealSuggestion[]> {
  const lines: string[] = [
    `Target: about ${Math.max(0, Math.round(params.calories))} kcal, ` +
      `${Math.max(0, Math.round(params.proteinG))}g protein, ` +
      `${Math.max(0, Math.round(params.carbsG))}g carbs, ` +
      `${Math.max(0, Math.round(params.fatG))}g fat.`,
  ];
  if (params.question?.trim()) {
    lines.push(`User's question: "${params.question.trim()}"`);
  }
  if (params.diet && params.diet !== 'classic') {
    lines.push(`The user is ${params.diet}: only suggest ${params.diet} meals.`);
  }
  if (params.avoid && params.avoid.length > 0) {
    lines.push(`Don't repeat these meals, suggest different ones: ${params.avoid.join(', ')}.`);
  }
  lines.push('Respond with only the JSON array.');

  const text = await callClaude(apiKey, SUGGEST_SYSTEM_PROMPT, [
    { type: 'text', text: lines.join('\n') },
  ]);
  return extractJsonArray(text);
}
