import { RECIPES } from '../data/recipes';
import { DailyPlan, DayMealPlan, PlannedMeal, Recipe, RecipeCategory } from '../types';

export const MEAL_SLOTS: RecipeCategory[] = ['breakfast', 'lunch', 'dinner'];

const SLOT_SHARE: Record<RecipeCategory, number> = {
  breakfast: 0.28,
  lunch: 0.36,
  dinner: 0.36,
  // Old saved plans may still have a snack slot; new plans don't.
  snack: 0,
};

const MIN_SERVINGS = 0.5;
const MAX_SERVINGS = 3;
// How far behind the best fit a meal can score and still be suggested. Swap and
// New plan go through every meal in that range before showing one again.
const GOOD_FIT_MARGIN = 0.8;
// Always offer at least this many, even when few recipes suit the plan.
const MIN_CHOICES = 6;

interface Targets {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

function slotTargets(plan: DailyPlan, slot: RecipeCategory): Targets {
  const share = SLOT_SHARE[slot];
  return {
    calories: plan.calorieTarget * share,
    proteinG: plan.proteinG * share,
    carbsG: plan.carbsG * share,
    fatG: plan.fatG * share,
  };
}

function roundToQuarter(n: number): number {
  return Math.round(n * 4) / 4;
}

function clampServings(n: number): number {
  return Math.min(MAX_SERVINGS, Math.max(MIN_SERVINGS, roundToQuarter(n)));
}

function portion(slot: RecipeCategory, recipe: Recipe, servings: number): PlannedMeal {
  return {
    slot,
    recipe,
    servings,
    calories: Math.round(recipe.calories * servings),
    proteinG: Math.round(recipe.proteinG * servings),
    carbsG: Math.round(recipe.carbsG * servings),
    fatG: Math.round(recipe.fatG * servings),
  };
}

function relErr(actual: number, target: number): number {
  return Math.abs(actual - target) / Math.max(target, 1);
}

// Protein is weighted highest: it's the macro people cutting or bulking care
// about most, and the one a portion tweak can't fix if the recipe is low in it.
// Going a bit over on protein is fine, so only a shortfall counts fully.
function score(meal: PlannedMeal, t: Targets): number {
  const proteinWeight = meal.proteinG < t.proteinG ? 2 : 0.5;
  return (
    relErr(meal.calories, t.calories) +
    proteinWeight * relErr(meal.proteinG, t.proteinG) +
    relErr(meal.carbsG, t.carbsG) +
    relErr(meal.fatG, t.fatG)
  );
}

// Only the app's own recipe list is used: it's everyday food people actually
// cook, where online search results are often unfamiliar dishes.
function candidatesFor(slot: RecipeCategory): Recipe[] {
  return RECIPES.filter((r) => r.category === slot);
}

interface Choice {
  meal: PlannedMeal;
  fit: number;
}

// The meals that suit this slot: every recipe portioned to the slot's calories,
// keeping those that fit nearly as well as the best one, best fit first.
function goodChoices(slot: RecipeCategory, targets: Targets): Choice[] {
  const ranked = candidatesFor(slot)
    .filter((r) => r.calories > 0)
    .map((r) => {
      const meal = portion(slot, r, clampServings(targets.calories / r.calories));
      return { meal, fit: score(meal, targets) };
    })
    .sort((a, b) => a.fit - b.fit);
  if (ranked.length === 0) return [];
  const good = ranked.filter((c) => c.fit <= ranked[0].fit + GOOD_FIT_MARGIN);
  return good.length >= MIN_CHOICES ? good : ranked.slice(0, MIN_CHOICES);
}

// A random pick among the three best fits not yet shown, so the closest fits
// still come first but the order isn't the same every time.
function pickChoice(choices: Choice[], shown: Set<string>): PlannedMeal | null {
  const fresh = choices.filter((c) => !shown.has(c.meal.recipe.id)).slice(0, 3);
  if (fresh.length === 0) return null;
  return fresh[Math.floor(Math.random() * fresh.length)].meal;
}

// Rounding each meal to quarter servings leaves the day a little off target;
// nudge the biggest meal's portion to close the calorie gap.
function rebalance(meals: PlannedMeal[], calorieTarget: number): PlannedMeal[] {
  const idx = meals.findIndex((m) => m.slot === 'lunch');
  if (idx === -1) return meals;
  const others = meals.reduce((sum, m, i) => (i === idx ? sum : sum + m.calories), 0);
  const lunch = meals[idx];
  const servings = clampServings((calorieTarget - others) / lunch.recipe.calories);
  const next = [...meals];
  next[idx] = portion('lunch', lunch.recipe, servings);
  return next;
}

export function generateMealPlan(plan: DailyPlan, date: string): DayMealPlan {
  const meals: PlannedMeal[] = [];
  MEAL_SLOTS.forEach((slot) => {
    const meal = pickChoice(goodChoices(slot, slotTargets(plan, slot)), new Set());
    if (meal) meals.push(meal);
  });
  return { date, calorieTarget: plan.calorieTarget, meals: rebalance(meals, plan.calorieTarget) };
}

// Each Swap shows a meal not seen yet today for that slot, until every good fit
// has been shown; then a new round starts (never with the same meal twice in a
// row). What's been shown is saved with the plan, so it survives closing it.
export function swapMeal(
  plan: DailyPlan,
  current: DayMealPlan,
  slot: RecipeCategory
): DayMealPlan {
  const choices = goodChoices(slot, slotTargets(plan, slot));
  const currentId = current.meals.find((m) => m.slot === slot)?.recipe.id;
  let shown = new Set(current.shown?.[slot] ?? []);
  if (currentId) shown.add(currentId);
  let replacement = pickChoice(choices, shown);
  if (!replacement) {
    shown = new Set(currentId ? [currentId] : []);
    replacement = pickChoice(choices, shown);
  }
  if (!replacement) return current;
  const meal = replacement;
  shown.add(meal.recipe.id);
  return {
    ...current,
    meals: current.meals.map((m) => (m.slot === slot ? meal : m)),
    shown: { ...current.shown, [slot]: [...shown] },
  };
}

// "New plan": a different meal in every slot, following the same rule as Swap,
// so pressing it again keeps bringing meals not seen yet today.
export function newMealPlan(plan: DailyPlan, current: DayMealPlan, date: string): DayMealPlan {
  const complete = MEAL_SLOTS.every((slot) => current.meals.some((m) => m.slot === slot));
  if (!complete || current.date !== date || current.calorieTarget !== plan.calorieTarget) {
    return generateMealPlan(plan, date);
  }
  const next = MEAL_SLOTS.reduce((acc, slot) => swapMeal(plan, acc, slot), current);
  return { ...next, meals: rebalance(next.meals, plan.calorieTarget), loggedSlots: [] };
}

export function planTotals(meals: PlannedMeal[]) {
  return meals.reduce(
    (acc, m) => ({
      calories: acc.calories + m.calories,
      proteinG: acc.proteinG + m.proteinG,
      carbsG: acc.carbsG + m.carbsG,
      fatG: acc.fatG + m.fatG,
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 }
  );
}

export function servingsText(
  servings: number,
  t: { mealPlan: { serving: string; servings: string } }
): string {
  const n = Number.isInteger(servings) ? String(servings) : servings.toFixed(2).replace(/0$/, '');
  return `${n} ${servings === 1 ? t.mealPlan.serving : t.mealPlan.servings}`;
}
