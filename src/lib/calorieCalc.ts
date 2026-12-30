import { ActivityLevel, DailyPlan, Goal, Pace, Sex } from '../types';

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export const PACES: Pace[] = ['steady', 'balanced', 'fast'];

// Kilograms a week for each pace. Losing tops out at 0.75 kg (about 1% of
// bodyweight for most people); gaining stays slower so it's mostly muscle.
const WEEKLY_KG: Record<Goal, Record<Pace, number>> = {
  lose: { steady: -0.25, balanced: -0.5, fast: -0.75 },
  maintain: { steady: 0, balanced: 0, fast: 0 },
  gain: { steady: 0.1, balanced: 0.25, fast: 0.5 },
  build_muscle: { steady: 0.1, balanced: 0.25, fast: 0.5 },
};

// Roughly how many calories make up a kilogram of body weight.
export const KCAL_PER_KG = 7700;

// The pace saved with the profile. The app recalculates the plan from the
// profile's other answers, so the storage code passes the saved pace in here
// whenever the profile is read or saved, and the maths below picks it up.
let savedPace: Pace = 'balanced';

export function rememberPace(pace: Pace | undefined) {
  savedPace = pace && PACES.includes(pace) ? pace : 'balanced';
}

/** Weight change a plan gives in kilograms a week (below zero when losing). */
export function weeklyChangeKg(plan: DailyPlan): number {
  return ((plan.calorieTarget - plan.tdee) * 7) / KCAL_PER_KG;
}

// grams of protein per kg of bodyweight
const GOAL_PROTEIN_PER_KG: Record<Goal, number> = {
  lose: 2.0,
  maintain: 1.8,
  gain: 2.0,
  build_muscle: 2.2,
};

const FAT_PERCENT_OF_CALORIES = 0.25;

export function calculateBmr(
  sex: Sex,
  weightKg: number,
  heightCm: number,
  age: number
): number {
  // Mifflin-St Jeor equation
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return sex === 'male' ? base + 5 : base - 161;
}

export function calculateDailyPlan(
  sex: Sex,
  weightKg: number,
  heightCm: number,
  age: number,
  activityLevel: ActivityLevel,
  goal: Goal,
  pace: Pace = savedPace
): DailyPlan {
  const bmr = calculateBmr(sex, weightKg, heightCm, age);
  const tdee = bmr * ACTIVITY_MULTIPLIERS[activityLevel];

  const minCalories = sex === 'male' ? 1500 : 1200;
  const calorieTarget = Math.max(
    minCalories,
    Math.round(tdee + (WEEKLY_KG[goal][pace] * KCAL_PER_KG) / 7)
  );

  const proteinG = Math.round(GOAL_PROTEIN_PER_KG[goal] * weightKg);
  const fatCalories = calorieTarget * FAT_PERCENT_OF_CALORIES;
  const fatG = Math.round(fatCalories / 9);
  const remainingCalories = calorieTarget - proteinG * 4 - fatG * 9;
  const carbsG = Math.max(0, Math.round(remainingCalories / 4));

  return {
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    calorieTarget,
    proteinG,
    carbsG,
    fatG,
  };
}
