import { useNavigation } from '@react-navigation/native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  ImageSourcePropType,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { SHADED_GRADIENT } from '../components/GradientCard';
import { RECIPES } from '../data/recipes';
import { recipeImage } from '../data/recipePhotos';
import { BookmarkIcon, PlanDayIcon, SearchIcon, SettingsIcon } from '../components/NavIcons';
import { useApp } from '../context/AppContext';
import { Translations } from '../i18n';
import { searchRecipes } from '../lib/recipeApi';
import { RecipesScreenNavigationProp } from '../navigation/types';
import { colors, radius, spacing } from '../theme';
import { Recipe, RecipeCategory } from '../types';
import { friendlyError } from '../lib/errors';

// A photo from the app's own recipes for each meal.
const CATEGORY_PHOTO: Record<'breakfast' | 'lunch' | 'dinner', string> = {
  breakfast: 'pancakes-berries',
  lunch: 'chicken-caesar',
  dinner: 'salmon-potatoes',
};

function categories(t: Translations): { value: RecipeCategory; label: string; image: ImageSourcePropType | null }[] {
  return (['breakfast', 'lunch', 'dinner'] as const).map((value) => {
    const recipe = RECIPES.find((r) => r.id === CATEGORY_PHOTO[value]);
    return { value, label: t.recipes.categories[value], image: recipe ? recipeImage(recipe) : null };
  });
}

export function RecipesScreen() {
  const navigation = useNavigation<RecipesScreenNavigationProp>();
  const { savedRecipes, toggleSavedRecipe, recipeApiKey, plan, t } = useApp();
  const CATEGORIES = useMemo(() => categories(t), [t]);
  const [subTab, setSubTab] = useState<'discover' | 'saved' | 'macros'>('discover');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<RecipeCategory | null>(null);
  const [apiResults, setApiResults] = useState<Recipe[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const [macroCalories, setMacroCalories] = useState(
    plan ? String(Math.round(plan.calorieTarget / 3)) : ''
  );
  const [macroProtein, setMacroProtein] = useState(
    plan ? String(Math.round(plan.proteinG / 3)) : ''
  );
  const [macroCarbs, setMacroCarbs] = useState(plan ? String(Math.round(plan.carbsG / 3)) : '');
  const [macroFat, setMacroFat] = useState(plan ? String(Math.round(plan.fatG / 3)) : '');
  const [macroResults, setMacroResults] = useState<Recipe[] | null>(null);
  const [bannerSize, setBannerSize] = useState<{ width: number; height: number } | null>(null);

  function handleFindByMacros() {
    setMacroResults(
      closestRecipes({
        calories: Number(macroCalories) || 0,
        proteinG: Number(macroProtein) || 0,
        carbsG: Number(macroCarbs) || 0,
        fatG: Number(macroFat) || 0,
      })
    );
  }

  const searching = query.trim().length > 0;

  // The app's own list is shown by default; the online search only runs when
  // someone types, so the recommendations stay everyday food.
  useEffect(() => {
    const id = ++requestId.current;
    setApiResults(null);
    setError(null);
    setLoading(false);
    if (subTab !== 'discover' || !recipeApiKey || !searching) return;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const results = await searchRecipes(recipeApiKey, query, category);
        if (id === requestId.current) setApiResults(results);
      } catch (err) {
        if (id === requestId.current) {
          setError(friendlyError(err, t, t.recipes.searchFailed));
        }
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [subTab, recipeApiKey, searching, query, category, t]);

  const results = useMemo(() => {
    if (subTab === 'saved') {
      let list = savedRecipes;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        list = list.filter((r) => r.name.toLowerCase().includes(q));
      }
      return list;
    }
    if (subTab === 'macros') return macroResults ?? [];
    let list = RECIPES;
    if (category) list = list.filter((r) => r.category === category);
    if (searching) {
      const q = query.trim().toLowerCase();
      list = list.filter((r) => r.name.toLowerCase().includes(q));
      const own = new Set(list.map((r) => r.id));
      list = [...list, ...(apiResults ?? []).filter((r) => !own.has(r.id))];
    }
    return list;
  }, [subTab, category, query, searching, savedRecipes, apiResults, macroResults]);

  return (
    <SafeAreaView style={styles.flex} edges={['top']}>
      <FlatList
        contentContainerStyle={styles.container}
        data={results}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={
          <View>
            <View style={styles.topBar}>
              <View style={styles.titleRow}>
                <Text style={styles.title}>{t.recipes.title}</Text>
              </View>
              <Pressable
                style={({ pressed }) => [styles.settingsButton, pressed && styles.pressedDim]}
                onPress={() => navigation.navigate('Settings')}
                hitSlop={8}
                accessibilityLabel={t.common.settings}
                accessibilityRole="button"
              >
                <SettingsIcon size={18} color={colors.text} />
              </Pressable>
            </View>

            {plan && (
              <Pressable
                style={({ pressed }) => [styles.planBanner, pressed && styles.pressedDim]}
                onPress={() => navigation.navigate('MealPlan')}
                onLayout={(e) => {
                  const { width, height } = e.nativeEvent.layout;
                  if (width !== bannerSize?.width || height !== bannerSize?.height) {
                    setBannerSize({ width, height });
                  }
                }}
              >
                {/* Percentage sizes don't fill the card on iOS, so draw at the measured size. */}
                {bannerSize && (
                  <Svg
                    style={StyleSheet.absoluteFill}
                    width={bannerSize.width}
                    height={bannerSize.height}
                  >
                    <Defs>
                      <LinearGradient id="planBannerBg" x1="0" y1="0" x2="1" y2="1">
                        {SHADED_GRADIENT.map((color, i) => (
                          <Stop key={i} offset={String(i / (SHADED_GRADIENT.length - 1))} stopColor={color} />
                        ))}
                      </LinearGradient>
                    </Defs>
                    <Rect
                      x={0}
                      y={0}
                      width={bannerSize.width}
                      height={bannerSize.height}
                      fill="url(#planBannerBg)"
                    />
                  </Svg>
                )}
                <View style={styles.planBannerBadge}>
                  <PlanDayIcon size={28} color={colors.accent} fill={colors.white} />
                </View>
                <View style={styles.planBannerText}>
                  <Text style={styles.planBannerTitle}>{t.mealPlan.bannerTitle}</Text>
                  <Text style={styles.planBannerCopy}>
                    {plan.calorieTarget.toLocaleString()} kcal · {t.mealPlan.bannerCopy}
                  </Text>
                </View>
                <Text style={styles.planBannerChevron}>›</Text>
              </Pressable>
            )}

            <View style={styles.segmented}>
              {(
                [
                  ['discover', t.recipes.discover],
                  ['saved', t.recipes.saved],
                  ['macros', t.recipes.byMacros],
                ] as const
              ).map(([value, label]) => {
                const active = subTab === value;
                return (
                  <Pressable
                    key={value}
                    style={[styles.segment, active && styles.segmentActive]}
                    onPress={() => setSubTab(value)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                  >
                    <Text style={[styles.segmentText, active && styles.segmentTextActive]} numberOfLines={1}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {subTab !== 'macros' && (
              <View style={styles.searchBar}>
                <SearchIcon size={18} color="#8E8E93" />
                <TextInput
                  style={styles.searchInput}
                  placeholder={t.recipes.searchPlaceholder}
                  placeholderTextColor="#8E8E93"
                  value={query}
                  onChangeText={setQuery}
                  returnKeyType="search"
                  clearButtonMode="while-editing"
                />
              </View>
            )}

            {subTab === 'macros' && (
              <View style={styles.macroForm}>
                <Text style={styles.macroIntro}>{t.recipes.macrosIntro}</Text>
                <View style={styles.macroFieldRow}>
                  <View style={styles.macroField}>
                    <Text style={styles.macroFieldLabel}>{t.recipes.macrosCaloriesLabel}</Text>
                    <TextInput
                      style={styles.macroInput}
                      keyboardType="number-pad"
                      value={macroCalories}
                      onChangeText={setMacroCalories}
                    />
                  </View>
                  <View style={styles.macroField}>
                    <Text style={styles.macroFieldLabel}>{t.recipes.macrosProteinLabel}</Text>
                    <TextInput
                      style={styles.macroInput}
                      keyboardType="number-pad"
                      value={macroProtein}
                      onChangeText={setMacroProtein}
                    />
                  </View>
                </View>
                <View style={styles.macroFieldRow}>
                  <View style={styles.macroField}>
                    <Text style={styles.macroFieldLabel}>{t.recipes.macrosCarbsLabel}</Text>
                    <TextInput
                      style={styles.macroInput}
                      keyboardType="number-pad"
                      value={macroCarbs}
                      onChangeText={setMacroCarbs}
                    />
                  </View>
                  <View style={styles.macroField}>
                    <Text style={styles.macroFieldLabel}>{t.recipes.macrosFatLabel}</Text>
                    <TextInput
                      style={styles.macroInput}
                      keyboardType="number-pad"
                      value={macroFat}
                      onChangeText={setMacroFat}
                    />
                  </View>
                </View>
                <Pressable
                  style={({ pressed }) => [styles.macroFindButton, pressed && styles.pressedDim]}
                  onPress={handleFindByMacros}
                >
                  <Text style={styles.macroFindButtonText}>{t.recipes.macrosFindButton}</Text>
                </Pressable>
              </View>
            )}

            {subTab === 'discover' && (
              <View style={styles.categoryRow}>
                {CATEGORIES.map((c) => {
                  const active = category === c.value;
                  return (
                    <Pressable
                      key={c.value}
                      style={({ pressed }) => [styles.categoryTile, pressed && styles.pressedDim]}
                      onPress={() => setCategory(active ? null : c.value)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      {c.image && <Image source={c.image} style={styles.categoryImage} resizeMode="cover" />}
                      <View style={styles.categoryShade} />
                      <Text style={styles.categoryLabel}>{c.label}</Text>
                      {active && <View pointerEvents="none" style={styles.categoryRing} />}
                    </Pressable>
                  );
                })}
              </View>
            )}

            {subTab === 'discover' && error && <Text style={styles.errorText}>{error}</Text>}

            <Text style={styles.sectionTitle}>
              {subTab === 'saved'
                ? t.recipes.savedRecipes
                : subTab === 'macros'
                ? t.recipes.byMacros
                : searching
                ? `${t.recipes.resultsFor} "${query.trim()}"`
                : t.recipes.recommendedToday}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <RecipeCard
            recipe={item}
            saved={savedRecipes.some((r) => r.id === item.id)}
            onToggleSave={() => toggleSavedRecipe(item)}
            onPress={() => navigation.navigate('RecipeDetail', { recipe: item })}
            t={t}
          />
        )}
        ListEmptyComponent={
          subTab === 'discover' && loading ? (
            <ActivityIndicator color={colors.primary} style={styles.loadingIndicator} />
          ) : (
            <Text style={styles.emptyText}>
              {subTab === 'saved'
                ? t.recipes.emptySaved
                : subTab === 'macros'
                ? t.recipes.macrosEmptyBeforeSearch
                : t.recipes.emptySearch}
            </Text>
          )
        }
      />
    </SafeAreaView>
  );
}

interface MacroTargets {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

// Ranks the app's recipes by how close one serving is to the targets. Blank
// fields are ignored, and protein counts double like in the meal planner.
function closestRecipes(targets: MacroTargets, count = 10): Recipe[] {
  const parts: [keyof MacroTargets, number][] = [
    ['calories', 1],
    ['proteinG', 2],
    ['carbsG', 1],
    ['fatG', 1],
  ];
  const active = parts.filter(([key]) => targets[key] > 0);
  if (active.length === 0) return [];
  const distance = (r: Recipe) =>
    active.reduce((sum, [key, weight]) => sum + (weight * Math.abs(r[key] - targets[key])) / targets[key], 0);
  return [...RECIPES].sort((a, b) => distance(a) - distance(b)).slice(0, count);
}

function RecipeCard({
  recipe,
  saved,
  onToggleSave,
  onPress,
  t,
}: {
  recipe: Recipe;
  saved: boolean;
  onToggleSave: () => void;
  onPress: () => void;
  t: Translations;
}) {
  const image = recipeImage(recipe);
  return (
    <Pressable style={styles.card} onPress={onPress}>
      {image ? (
        <Image source={image} style={styles.thumb} />
      ) : (
        <View style={[styles.thumb, { backgroundColor: recipe.tint ?? colors.surfaceAlt }]}>
          <Text style={styles.thumbEmoji}>{recipe.emoji ?? '🍽️'}</Text>
        </View>
      )}
      <View style={styles.cardInfo}>
        <Text style={styles.cardName} numberOfLines={2}>
          {recipe.name}
        </Text>
        <Text style={styles.cardMeta}>
          {recipe.calories} kcal · {recipe.timeMinutes} {t.recipes.minutes}
        </Text>
        <View style={styles.macroRow}>
          <Macro letter="P" grams={recipe.proteinG} color={colors.protein} />
          <Macro letter="C" grams={recipe.carbsG} color={colors.carbs} />
          <Macro letter="F" grams={recipe.fatG} color={colors.fat} />
        </View>
      </View>
      <Pressable onPress={onToggleSave} hitSlop={12} style={styles.bookmarkButton}>
        <BookmarkIcon size={18} color={saved ? colors.text : '#AEAEB2'} filled={saved} />
      </Pressable>
    </Pressable>
  );
}

function Macro({ letter, grams, color }: { letter: string; grams: number; color: string }) {
  return (
    <Text style={styles.macroText}>
      <Text style={[styles.macroLetter, { color }]}>{letter} </Text>
      {grams}g
    </Text>
  );
}

const styles = StyleSheet.create({
  planBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginTop: spacing.md,
    overflow: 'hidden',
  },
  planBannerBadge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  planBannerText: { flex: 1, gap: 2 },
  planBannerTitle: { color: colors.white, fontSize: 16, fontWeight: '600' },
  planBannerCopy: { color: colors.white, fontSize: 13, opacity: 0.85 },
  planBannerChevron: { color: colors.white, fontSize: 26, fontWeight: '600' },
  pressedDim: { opacity: 0.6 },
  flex: { flex: 1, backgroundColor: colors.background },
  container: { padding: spacing.lg, paddingBottom: spacing.xl * 3 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  settingsButton: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  // The iPhone's segmented control: a grey track with the chosen part raised in white.
  segmented: {
    flexDirection: 'row',
    marginTop: spacing.lg,
    padding: 2,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: '#E3E3E8',
  },
  segment: {
    flex: 1,
    height: 32,
    borderRadius: 8,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  segmentActive: {
    backgroundColor: colors.surface,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  segmentText: { color: colors.text, fontSize: 14, fontWeight: '500' },
  segmentTextActive: { fontWeight: '600' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    paddingHorizontal: 10,
    borderRadius: 11,
    borderCurve: 'continuous',
    backgroundColor: '#E3E3E8',
    marginTop: spacing.md,
  },
  searchInput: {
    flex: 1,
    height: 40,
    color: colors.text,
    fontSize: 17,
  },
  categoryRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  categoryTile: {
    flex: 1,
    height: 92,
    borderRadius: 16,
    borderCurve: 'continuous',
    overflow: 'hidden',
    justifyContent: 'flex-end',
    backgroundColor: colors.surfaceAlt,
  },
  // The tile has no padding or border: on iPhone a 100% size leaves those out,
  // which left an empty strip on the right and at the bottom of the photo.
  categoryImage: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  // Drawn on top of the photo, so the chosen tile's photo still fills it.
  categoryRing: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 2.5,
    borderColor: colors.accent,
  },
  categoryShade: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.28)' },
  categoryLabel: {
    margin: 10,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowRadius: 6,
  },
  apiPrompt: {
    marginTop: spacing.lg,
    backgroundColor: colors.primaryMuted,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  macroForm: {
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  macroIntro: {
    color: colors.textMuted,
    fontSize: 13,
    marginBottom: spacing.xs,
  },
  macroFieldRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  macroField: {
    flex: 1,
    gap: 4,
  },
  macroFieldLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  macroInput: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.text,
    fontSize: 15,
  },
  macroFindButton: {
    marginTop: spacing.xs,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  macroFindButtonText: {
    color: colors.white,
    fontWeight: '600',
    fontSize: 15,
  },
  apiPromptText: {
    color: colors.primaryDark,
    fontSize: 13,
    fontWeight: '600',
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    marginTop: spacing.md,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.3,
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 10,
    marginBottom: 10,
  },
  thumb: {
    width: 76,
    height: 76,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbEmoji: { fontSize: 28 },
  cardInfo: { flex: 1, gap: 3 },
  cardName: {
    color: colors.text,
    fontWeight: '600',
    fontSize: 16,
    letterSpacing: -0.2,
  },
  cardMeta: {
    color: colors.textMuted,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  macroRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 2,
  },
  macroText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  macroLetter: { fontWeight: '700' },
  bookmarkButton: {
    alignSelf: 'flex-start',
    padding: 6,
  },
  loadingIndicator: {
    marginTop: spacing.xl,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 14,
    textAlign: 'center',
    marginTop: spacing.lg,
  },
});
