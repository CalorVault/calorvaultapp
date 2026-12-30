export type Sex = 'male' | 'female';

export type ActivityLevel =
  | 'sedentary'
  | 'light'
  | 'moderate'
  | 'active'
  | 'very_active';

export type Goal = 'lose' | 'maintain' | 'gain' | 'build_muscle';

/** How fast to lose or gain weight (no effect when maintaining). */
export type Pace = 'steady' | 'balanced' | 'fast';

export type Diet = 'classic' | 'vegetarian' | 'vegan' | 'pescatarian';

export type Obstacle = 'cravings' | 'time' | 'whatToEat' | 'consistency' | 'eatingOut';

export type Workouts = '0' | '1-2' | '3-4' | '5+';

export interface UserProfile {
  name: string;
  sex: Sex;
  age: number;
  /** Always stored in centimeters internally */
  heightCm: number;
  /** Always stored in kilograms internally */
  weightKg: number;
  activityLevel: ActivityLevel;
  goal: Goal;
  createdAt: string;
  /** Answers from the longer setup (added Dec 2026); older profiles don't have them. */
  goalWeightKg?: number;
  workouts?: Workouts;
  diet?: Diet;
  obstacles?: Obstacle[];
  /** Added Dec 2026; profiles without it use 'balanced'. */
  pace?: Pace;
}

export interface DailyPlan {
  bmr: number;
  tdee: number;
  calorieTarget: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export type LogMethod = 'camera' | 'voice' | 'manual' | 'search' | 'suggested' | 'repeat' | 'recipe' | 'barcode';

/** Extra nutrients beyond calories and macros. All optional: older entries and
 * hand-typed foods may not have them. */
export interface Micros {
  fiberG?: number;
  sugarG?: number;
  satFatG?: number;
  saltG?: number;
  ironMg?: number;
  calciumMg?: number;
  potassiumMg?: number;
  vitaminCMg?: number;
  vitaminDMcg?: number;
  vitaminB12Mcg?: number;
}

export interface NutrientEstimate {
  micros?: Micros;
  foodName: string;
  quantity: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  confidence?: 'low' | 'medium' | 'high';
}

export interface FoodEntry extends NutrientEstimate {
  id: string;
  /** ISO date, e.g. 2026-08-24 */
  date: string;
  /** ISO timestamp */
  loggedAt: string;
  method: LogMethod;
  /** The user's own photo; a path inside Documents, or a full URI for older entries. */
  photoUri?: string;
  /** Recipe the meal was logged from, so it can show the recipe's photo. */
  recipeId?: string;
  imageUrl?: string;
}

export interface DayLog {
  date: string;
  entries: FoodEntry[];
}

export type SubscriptionPlan = 'monthly' | 'yearly';

export interface Subscription {
  plan: SubscriptionPlan;
  /** ISO timestamp */
  startedAt: string;
}

export interface WeightEntry {
  /** ISO date, e.g. 2026-08-24 -- one entry per day; logging again same-day overwrites it. */
  date: string;
  weightKg: number;
  /** ISO timestamp */
  loggedAt: string;
}

export interface ReminderSettings {
  enabled: boolean;
  /** 24h "HH:mm" local time, e.g. "18:00" */
  time: string;
}

export type RecipeCategory = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface Recipe {
  micros?: Micros;
  id: string;
  name: string;
  category?: RecipeCategory;
  timeMinutes: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** Real photo, from the recipe API. Local built-in recipes use `emoji`/`tint` instead. */
  imageUrl?: string;
  /** Single emoji used as the recipe's thumbnail when there's no photo. */
  emoji?: string;
  /** Thumbnail background tint when there's no photo. */
  tint?: string;
  /** Ingredients for one serving. Built-in recipes carry these; API recipes are fetched on demand. */
  ingredients?: RecipeIngredient[];
  /** Method, one step per entry. "{2}" stands for the amount of ingredient 2. */
  steps?: string[];
}

export interface RecipeIngredient {
  amount: number;
  /** e.g. "g", "ml", "tbsp"; empty for counted items like "2 eggs". */
  unit: string;
  name: string;
  /** Exact weight or volume for items measured in counts or spoons, e.g. 3 eggs = 150g. */
  metric?: { amount: number; unit: 'g' | 'ml' };
}

export interface PlannedMeal {
  slot: RecipeCategory;
  recipe: Recipe;
  /** Portion multiplier applied to the recipe so the meal hits its share of the day. */
  servings: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface DayMealPlan {
  /** ISO date the plan was built for. */
  date: string;
  /** Calorie target the plan was built against, so a changed goal triggers a rebuild. */
  calorieTarget: number;
  meals: PlannedMeal[];
  /** Meals from this plan already added to today's food log. */
  loggedSlots?: RecipeCategory[];
  /** Recipes already shown in each slot today, so Swap doesn't repeat them. */
  shown?: Partial<Record<RecipeCategory, string[]>>;
}

export interface CommunityProfile {
  id: string;
  username: string;
  createdAt: string;
  /** This week's average % of daily goals, shared so friends can be ranked. */
  weekScore?: number | null;
  /** Monday (ISO date) of the week `weekScore` belongs to. */
  weekStart?: string | null;
  streak?: number | null;
}

export interface PostNutrition {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface CommunityPost {
  id: string;
  authorId: string;
  authorUsername: string;
  caption: string;
  photoUrl?: string;
  createdAt: string;
  /** Nutrition of the meal the post is about, when the author attached one. */
  nutrition?: PostNutrition;
  likeCount: number;
  likedByMe: boolean;
  commentCount: number;
}

export interface CommunityComment {
  id: string;
  postId: string;
  authorId: string;
  authorUsername: string;
  body: string;
  createdAt: string;
}
