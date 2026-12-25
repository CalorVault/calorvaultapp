import * as StoreReview from 'expo-store-review';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { ChevronIcon } from '../components/CommunityIcons';
import { LogoScanFrame } from '../components/FlameLogo';
import { Glow } from '../components/Glow';
import { GradientCard } from '../components/GradientCard';
import { IconBadge } from '../components/IconBadge';
import { BarcodeIcon, MicIcon } from '../components/NavIcons';
import { WheelPicker } from '../components/WheelPicker';
import { useApp } from '../context/AppContext';
import { track } from '../lib/analytics';
import { calculateDailyPlan } from '../lib/calorieCalc';
import { loadPremiumOffer } from '../lib/usePremiumOffer';
import { applyReminderSettings } from '../lib/reminders';
import { saveReminderSettings } from '../storage/db';
import { colors, radius, spacing } from '../theme';
import { ActivityLevel, Diet, Goal, Obstacle, Sex, UserProfile, Workouts } from '../types';

type Step =
  | 'welcome'
  | 'name'
  | 'goal'
  | 'sex'
  | 'age'
  | 'height'
  | 'weight'
  | 'goalWeight'
  | 'daily'
  | 'workouts'
  | 'diet'
  | 'obstacles'
  | 'source'
  | 'features'
  | 'reminders'
  | 'rating'
  | 'building'
  | 'plan';

const ALL_STEPS: Step[] = [
  'welcome',
  'name',
  'goal',
  'sex',
  'age',
  'height',
  'weight',
  'goalWeight',
  'daily',
  'workouts',
  'diet',
  'obstacles',
  'source',
  'features',
  'reminders',
  'building',
  'plan',
  // Straight after the plan, when people have just got something from the app.
  'rating',
];

type Daily = 'sitting' | 'feet' | 'physical';
type Source = 'instagram' | 'tiktok' | 'youtube' | 'appStore' | 'google' | 'friend' | 'other';

const GOALS: { value: Goal; key: 'lose' | 'maintain' | 'gain' | 'buildMuscle' }[] = [
  { value: 'lose', key: 'lose' },
  { value: 'maintain', key: 'maintain' },
  { value: 'gain', key: 'gain' },
  { value: 'build_muscle', key: 'buildMuscle' },
];
const DAILY: Daily[] = ['sitting', 'feet', 'physical'];
const WORKOUTS: { value: Workouts; key: 'none' | 'few' | 'some' | 'lots' }[] = [
  { value: '0', key: 'none' },
  { value: '1-2', key: 'few' },
  { value: '3-4', key: 'some' },
  { value: '5+', key: 'lots' },
];
// Day-to-day movement and workouts together give the activity level the
// calorie maths uses (rows: daily; columns: the WORKOUTS above, in order).
const ACTIVITY: Record<Daily, ActivityLevel[]> = {
  sitting: ['sedentary', 'light', 'moderate', 'active'],
  feet: ['light', 'moderate', 'moderate', 'active'],
  physical: ['moderate', 'active', 'active', 'very_active'],
};
const DIETS: Diet[] = ['classic', 'vegetarian', 'vegan', 'pescatarian'];
const OBSTACLES: Obstacle[] = ['cravings', 'time', 'whatToEat', 'consistency', 'eatingOut'];
const SOURCES: Source[] = ['instagram', 'tiktok', 'youtube', 'appStore', 'google', 'friend', 'other'];

const AGE_MIN = 13;
const AGES = Array.from({ length: 99 - AGE_MIN + 1 }, (_, i) => String(AGE_MIN + i));
const CM_MIN = 120;
const CMS = Array.from({ length: 220 - CM_MIN + 1 }, (_, i) => `${CM_MIN + i} cm`);
const INCH_MIN = 48;
const INCHES = Array.from({ length: 86 - INCH_MIN + 1 }, (_, i) => {
  const total = INCH_MIN + i;
  return `${Math.floor(total / 12)}′ ${total % 12}″`;
});
const KG_MIN = 35;
const KGS = Array.from({ length: 250 - KG_MIN + 1 }, (_, i) => `${KG_MIN + i} kg`);
const LB_MIN = 77;
const LBS = Array.from({ length: 550 - LB_MIN + 1 }, (_, i) => `${LB_MIN + i} lb`);
const LB_PER_KG = 2.20462;
const KCAL_PER_KG = 7700;
const BUILD_MS = 3200;
const REMINDER_TIME = '12:00';
const DAY_MS = 24 * 60 * 60 * 1000;
const PRELOAD_OFFER_MS = 4000;

// Light grey for the answer tiles and cards on the white setup pages.
const TILE = colors.background;
// The reminder preview's lock-screen wallpaper: black warming into the brand orange.
const WALLPAPER = ['#0E0E10', '#2A1910', '#8C4219'] as const;
const FEATURE_ICON = 56;
const RING_SIZE = 176;
const RING_STROKE = 12;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const CURVE_HEIGHT = 140;
const CURVE_TOP = 44;
const CURVE_BOTTOM = 14;
const CURVE_SIDE = 10;

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
}

function clampIndex(i: number, length: number) {
  return Math.max(0, Math.min(length - 1, i));
}

const round1 = (n: number) => Math.round(n * 10) / 10;

// Setup for a new install: a few quick questions, then the person's plan.
// `onComplete` runs just before the profile is saved, so the app can show the
// free-trial offer next.
export function OnboardingScreen({ onComplete }: { onComplete?: () => void }) {
  const { completeOnboarding, t, language } = useApp();
  const f = t.onboardingFlow;
  const [stepIndex, setStepIndex] = useState(0);
  const [name, setName] = useState('');
  const [goal, setGoal] = useState<Goal | null>(null);
  const [sex, setSex] = useState<Sex | null>(null);
  const [age, setAge] = useState(25);
  const [imperial, setImperial] = useState(false);
  const [heightInput, setHeightInput] = useState<number | null>(null);
  const [weightInput, setWeightInput] = useState<number | null>(null);
  const [goalWeightInput, setGoalWeightInput] = useState<number | null>(null);
  const [daily, setDaily] = useState<Daily | null>(null);
  const [workouts, setWorkouts] = useState<Workouts | null>(null);
  const [diet, setDiet] = useState<Diet | null>(null);
  const [obstacles, setObstacles] = useState<Obstacle[]>([]);
  const [source, setSource] = useState<Source | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const steps = useMemo(
    () => ALL_STEPS.filter((s) => s !== 'goalWeight' || goal !== 'maintain'),
    [goal]
  );
  const step = steps[Math.min(stepIndex, steps.length - 1)];

  useEffect(() => {
    track('onboarding_step', { step });
  }, [step]);

  // Ask the App Store for the plans while the person answers, so the free-trial
  // offer at the end opens straight away. Not in the first seconds after launch,
  // when the purchases library isn't safe to start yet.
  useEffect(() => {
    const timer = setTimeout(() => void loadPremiumOffer(), PRELOAD_OFFER_MS);
    return () => clearTimeout(timer);
  }, []);

  // Sensible starting points for the wheels until the person picks.
  const heightCm = heightInput ?? (sex === 'female' ? 163 : 176);
  const weightKg = weightInput ?? (sex === 'female' ? 65 : 80);
  const goalWeightKg =
    goalWeightInput ??
    (goal === 'lose' ? weightKg - 5 : goal === 'gain' || goal === 'build_muscle' ? weightKg + 5 : weightKg);
  const activityLevel =
    daily && workouts ? ACTIVITY[daily][WORKOUTS.findIndex((w) => w.value === workouts)] : null;

  const plan = useMemo(() => {
    if (!sex || !goal || !activityLevel) return null;
    return calculateDailyPlan(sex, weightKg, heightCm, age, activityLevel, goal);
  }, [sex, goal, activityLevel, weightKg, heightCm, age]);

  // When the goal weight could be reached at the plan's calorie target.
  const goalDay = useMemo(() => {
    if (!plan || !goal || goal === 'maintain') return null;
    const weeklyKg = ((plan.calorieTarget - plan.tdee) * 7) / KCAL_PER_KG;
    const diffKg = goalWeightKg - weightKg;
    if (Math.abs(weeklyKg) < 0.05 || diffKg === 0 || Math.sign(diffKg) !== Math.sign(weeklyKg)) return null;
    const weeks = diffKg / weeklyKg;
    return new Date(Date.now() + weeks * 7 * DAY_MS);
  }, [plan, goal, goalWeightKg, weightKg]);
  const goalDate = goalDay?.toLocaleDateString(language, { day: 'numeric', month: 'long', year: 'numeric' });

  function formatWeight(kg: number) {
    return imperial ? `${Math.round(kg * LB_PER_KG)} lb` : `${Math.round(kg)} kg`;
  }

  const canProceed = (() => {
    switch (step) {
      case 'name':
        return name.trim().length > 0;
      case 'goal':
        return goal !== null;
      case 'sex':
        return sex !== null;
      case 'daily':
        return daily !== null;
      case 'workouts':
        return workouts !== null;
      case 'diet':
        return diet !== null;
      case 'obstacles':
        return obstacles.length > 0;
      case 'source':
        return source !== null;
      default:
        return true;
    }
  })();

  function next() {
    if (step === 'source' && source) track('onboarding_source', { source });
    setStepIndex((i) => Math.min(i + 1, steps.length - 1));
  }

  function back() {
    // Going back from the plan skips the "creating your plan" moment.
    setStepIndex((i) => Math.max(0, i - (steps[i - 1] === 'building' ? 2 : 1)));
  }

  async function turnOnReminders() {
    const settings = { enabled: true, time: REMINDER_TIME };
    try {
      await applyReminderSettings(settings, {
        title: t.tracking.reminderNotificationTitle,
        body: t.tracking.reminderNotificationBody,
      });
      await saveReminderSettings(settings);
    } catch {
      // Notifications turned down or not available: they can turn them on in Settings.
    }
    next();
  }

  async function finish() {
    if (!sex || !goal || !activityLevel || !workouts) return;
    setSubmitting(true);
    const profile: UserProfile = {
      name: name.trim(),
      sex,
      age,
      heightCm: Math.round(heightCm),
      weightKg: round1(weightKg),
      activityLevel,
      goal,
      createdAt: new Date().toISOString(),
      goalWeightKg: goal === 'maintain' ? undefined : round1(goalWeightKg),
      workouts,
      diet: diet ?? undefined,
      obstacles,
    };
    onComplete?.();
    await completeOnboarding(profile);
  }

  // Ask Apple to show its rating pop-up when the rating page opens. Apple
  // decides whether it appears (at most three times a year).
  const reviewAsked = useRef(false);
  useEffect(() => {
    if (step !== 'rating' || reviewAsked.current) return;
    reviewAsked.current = true;
    const timer = setTimeout(() => {
      StoreReview.isAvailableAsync()
        .then((ok) => (ok ? StoreReview.requestReview() : undefined))
        .catch(() => {});
    }, 700);
    return () => clearTimeout(timer);
  }, [step]);

  if (step === 'welcome') {
    return (
      <SafeAreaView style={styles.welcome} edges={['top', 'bottom']}>
        <StatusBar style="light" />
        <View style={styles.welcomeBrand}>
          <Glow size={104} strength={0.42}>
            <LogoScanFrame size={104} />
          </Glow>
          <View style={styles.wordmarkRow}>
            <Text style={[styles.wordmark, { color: colors.white }]}>Calor</Text>
            <Text style={[styles.wordmark, { color: colors.accent }]}>Vault</Text>
          </View>
        </View>
        <View style={styles.welcomeBottom}>
          <Text style={styles.welcomeTitle}>{f.welcomeTitle}</Text>
          <Text style={styles.welcomeSubtitle}>{f.welcomeSubtitle}</Text>
          <Pressable
            style={({ pressed }) => [styles.button, styles.buttonLight, pressed && styles.pressed]}
            onPress={next}
          >
            <Text style={[styles.buttonText, { color: colors.ink }]}>{f.getStarted}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const progress = stepIndex / (steps.length - 1);
  const isLast = stepIndex >= steps.length - 1;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          {step !== 'building' ? (
            <Pressable
              onPress={back}
              style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t.common.back}
            >
              <View style={styles.flip}>
                <ChevronIcon size={16} color={colors.text} />
              </View>
            </Pressable>
          ) : (
            <View style={styles.backButtonSpace} />
          )}
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%` }]} />
          </View>
        </View>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {step === 'name' && (
            <>
              <Title text={f.nameTitle} />
              <TextInput
                style={styles.input}
                placeholder={f.namePlaceholder}
                placeholderTextColor="#AEAEB2"
                value={name}
                onChangeText={setName}
                autoFocus
                autoCapitalize="words"
                maxLength={40}
                returnKeyType="next"
                onSubmitEditing={() => canProceed && next()}
              />
            </>
          )}

          {step === 'goal' && (
            <>
              <Title text={f.goalTitle} subtitle={f.goalSubtitle} />
              {GOALS.map((g) => (
                <Option
                  key={g.value}
                  label={t.onboarding.goalOptions[g.key].label}
                  hint={t.onboarding.goalOptions[g.key].hint}
                  selected={goal === g.value}
                  onPress={() => setGoal(g.value)}
                />
              ))}
            </>
          )}

          {step === 'sex' && (
            <>
              <Title text={f.sexTitle} subtitle={f.bodySubtitle} />
              {(['male', 'female'] as Sex[]).map((s) => (
                <Option
                  key={s}
                  label={s === 'male' ? t.onboarding.male : t.onboarding.female}
                  selected={sex === s}
                  onPress={() => setSex(s)}
                />
              ))}
            </>
          )}

          {step === 'age' && (
            <>
              <Title text={f.ageTitle} subtitle={f.bodySubtitle} />
              <View style={styles.wheelArea}>
                <WheelPicker
                  items={AGES}
                  index={clampIndex(age - AGE_MIN, AGES.length)}
                  onChange={(i) => setAge(AGE_MIN + i)}
                />
              </View>
            </>
          )}

          {step === 'height' && (
            <>
              <Title text={f.heightTitle} subtitle={f.bodySubtitle} />
              <View style={styles.wheelArea}>
                <UnitToggle imperial={imperial} onChange={setImperial} metric={f.metric} imperialLabel={f.imperial} />
                {imperial ? (
                  <WheelPicker
                    items={INCHES}
                    index={clampIndex(Math.round(heightCm / 2.54) - INCH_MIN, INCHES.length)}
                    onChange={(i) => setHeightInput(Math.round((INCH_MIN + i) * 2.54))}
                  />
                ) : (
                  <WheelPicker
                    items={CMS}
                    index={clampIndex(Math.round(heightCm) - CM_MIN, CMS.length)}
                    onChange={(i) => setHeightInput(CM_MIN + i)}
                  />
                )}
              </View>
            </>
          )}

          {(step === 'weight' || step === 'goalWeight') && (
            <>
              <Title
                text={step === 'weight' ? f.weightTitle : f.goalWeightTitle}
                subtitle={step === 'weight' ? f.bodySubtitle : undefined}
              />
              <View style={styles.wheelArea}>
                <UnitToggle imperial={imperial} onChange={setImperial} metric={f.metric} imperialLabel={f.imperial} />
                {(() => {
                  const kg = step === 'weight' ? weightKg : goalWeightKg;
                  const set = step === 'weight' ? setWeightInput : setGoalWeightInput;
                  return imperial ? (
                    <WheelPicker
                      items={LBS}
                      index={clampIndex(Math.round(kg * LB_PER_KG) - LB_MIN, LBS.length)}
                      onChange={(i) => set(round1((LB_MIN + i) / LB_PER_KG))}
                    />
                  ) : (
                    <WheelPicker
                      items={KGS}
                      index={clampIndex(Math.round(kg) - KG_MIN, KGS.length)}
                      onChange={(i) => set(KG_MIN + i)}
                    />
                  );
                })()}
                {/* The space is kept when the pill hides, so the wheel doesn't jump. */}
                {step === 'goalWeight' && (
                  <View style={styles.diffSlot}>
                    {goalWeightKg !== weightKg && (
                      <View style={styles.diffPill}>
                        <Text style={styles.diffText}>
                          {fill(goalWeightKg < weightKg ? f.toLose : f.toGain, {
                            amount: formatWeight(Math.abs(goalWeightKg - weightKg)),
                          })}
                        </Text>
                      </View>
                    )}
                  </View>
                )}
              </View>
            </>
          )}

          {step === 'daily' && (
            <>
              <Title text={f.dailyTitle} subtitle={f.dailySubtitle} />
              {DAILY.map((d) => (
                <Option
                  key={d}
                  label={f.daily[d].label}
                  hint={f.daily[d].hint}
                  selected={daily === d}
                  onPress={() => setDaily(d)}
                />
              ))}
            </>
          )}

          {step === 'workouts' && (
            <>
              <Title text={f.workoutsTitle} subtitle={f.workoutsSubtitle} />
              {WORKOUTS.map((w) => (
                <Option
                  key={w.value}
                  label={f.workouts[w.key]}
                  selected={workouts === w.value}
                  onPress={() => setWorkouts(w.value)}
                />
              ))}
            </>
          )}

          {step === 'diet' && (
            <>
              <Title text={f.dietTitle} subtitle={f.dietSubtitle} />
              {DIETS.map((d) => (
                <Option
                  key={d}
                  label={f.diet[d].label}
                  hint={f.diet[d].hint}
                  selected={diet === d}
                  onPress={() => setDiet(d)}
                />
              ))}
            </>
          )}

          {step === 'obstacles' && (
            <>
              <Title text={f.obstaclesTitle} subtitle={f.obstaclesSubtitle} />
              {OBSTACLES.map((o) => (
                <Option
                  key={o}
                  label={f.obstacles[o]}
                  selected={obstacles.includes(o)}
                  multi
                  onPress={() =>
                    setObstacles((list) => (list.includes(o) ? list.filter((x) => x !== o) : [...list, o]))
                  }
                />
              ))}
            </>
          )}

          {step === 'source' && (
            <>
              <Title text={f.sourceTitle} />
              {SOURCES.map((s) => (
                <Option key={s} compact label={f.source[s]} selected={source === s} onPress={() => setSource(s)} />
              ))}
            </>
          )}

          {step === 'features' && (
            <>
              <Title text={f.featuresTitle} subtitle={f.featuresSubtitle} />
              <View style={styles.featureList}>
                <Feature
                  icon={<LogoScanFrame size={FEATURE_ICON} glyphScale={0.38} />}
                  title={f.features.photo.title}
                  text={f.features.photo.text}
                />
                <Feature
                  icon={<IconBadge Icon={MicIcon} size={FEATURE_ICON} />}
                  title={f.features.voice.title}
                  text={f.features.voice.text}
                />
                <Feature
                  icon={<IconBadge Icon={BarcodeIcon} size={FEATURE_ICON} />}
                  title={f.features.barcode.title}
                  text={f.features.barcode.text}
                />
              </View>
            </>
          )}

          {step === 'reminders' && (
            <>
              <Title text={f.remindersTitle} subtitle={f.remindersSubtitle} />
              <GradientCard style={styles.lockScreen} stops={WALLPAPER}>
                <Text style={styles.lockDate}>
                  {new Date().toLocaleDateString(language, { weekday: 'long', day: 'numeric', month: 'long' })}
                </Text>
                <Text style={styles.lockTime}>{REMINDER_TIME}</Text>
                <View style={styles.notification}>
                  <LogoScanFrame size={38} glyphScale={0.38} />
                  <View style={styles.flex}>
                    <View style={styles.notificationTop}>
                      <Text style={styles.notificationTitle}>{t.tracking.reminderNotificationTitle}</Text>
                      <Text style={styles.notificationTime}>{REMINDER_TIME}</Text>
                    </View>
                    <Text style={styles.notificationBody}>{t.tracking.reminderNotificationBody}</Text>
                  </View>
                </View>
              </GradientCard>
            </>
          )}

          {step === 'rating' && (
            <View style={styles.center}>
              <Glow size={88} strength={0.2}>
                <LogoScanFrame size={88} />
              </Glow>
              <Stars />
              <Text style={[styles.title, styles.textCenter]}>{f.ratingTitle}</Text>
              <Text style={[styles.subtitle, styles.textCenter, styles.narrow]}>{f.ratingSubtitle}</Text>
            </View>
          )}

          {step === 'building' && <Building title={f.buildingTitle} steps={f.buildingSteps} onDone={next} />}

          {step === 'plan' && plan && (
            <>
              <Title text={name.trim() ? fill(f.planTitle, { name: name.trim() }) : f.planTitleNoName} />
              <GradientCard style={styles.planHero}>
                <Text style={styles.planCalories}>{plan.calorieTarget.toLocaleString(language)}</Text>
                <Text style={styles.planCaloriesLabel}>{f.kcalPerDay}</Text>
                <View style={styles.planDivider} />
                <View style={styles.macroRow}>
                  <Macro color={colors.protein} label={t.onboarding.protein} grams={plan.proteinG} />
                  <Macro color={colors.carbs} label={t.onboarding.carbs} grams={plan.carbsG} />
                  <Macro color={colors.fat} label={t.onboarding.fat} grams={plan.fatG} />
                </View>
              </GradientCard>
              {goalDay && goalDate && (
                <View style={styles.card}>
                  <Text style={styles.goalDate}>
                    {fill(f.goalDate, { weight: formatWeight(goalWeightKg), date: goalDate })}
                  </Text>
                  <GoalCurve
                    rising={goalWeightKg > weightKg}
                    from={formatWeight(weightKg)}
                    to={formatWeight(goalWeightKg)}
                    startLabel={new Date().toLocaleDateString(language, { day: 'numeric', month: 'short' })}
                    endLabel={goalDay.toLocaleDateString(language, { month: 'short', year: 'numeric' })}
                  />
                  <Text style={styles.muted}>{f.goalDateNote}</Text>
                </View>
              )}
              {obstacles.length > 0 && (
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>{f.helpsTitle}</Text>
                  {obstacles.slice(0, 3).map((o) => (
                    <View key={o} style={styles.helpRow}>
                      <Tick />
                      <Text style={styles.helpText}>{f.helps[o]}</Text>
                    </View>
                  ))}
                </View>
              )}
              <Text style={[styles.muted, styles.textCenter]}>{f.changeLater}</Text>
            </>
          )}
        </ScrollView>

        {step === 'reminders' ? (
          <View style={styles.footer}>
            <Pressable style={({ pressed }) => [styles.button, pressed && styles.pressed]} onPress={turnOnReminders}>
              <Text style={styles.buttonText}>{f.remindersOn}</Text>
            </Pressable>
            <Pressable onPress={next} style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}>
              <Text style={styles.textButtonText}>{f.notNow}</Text>
            </Pressable>
          </View>
        ) : step !== 'building' ? (
          <View style={styles.footer}>
            <Pressable
              style={({ pressed }) => [styles.button, !canProceed && styles.buttonDisabled, pressed && styles.pressed]}
              onPress={isLast ? finish : next}
              disabled={!canProceed || submitting}
            >
              <Text style={[styles.buttonText, !canProceed && styles.buttonTextDisabled]}>
                {step === 'plan' ? f.letsGo : t.common.continue}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Title({ text, subtitle }: { text: string; subtitle?: string }) {
  return (
    <View style={styles.titleBlock}>
      <Text style={styles.title}>{text}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

// One answer. A dark outline and a ticked circle (a rounded square when
// several can be picked) show the chosen ones.
function Option({
  label,
  hint,
  selected,
  multi,
  compact,
  onPress,
}: {
  label: string;
  hint?: string;
  selected: boolean;
  multi?: boolean;
  compact?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        compact && styles.optionCompact,
        selected && styles.optionSelected,
        pressed && styles.pressed,
      ]}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={multi ? { checked: selected } : { selected }}
    >
      <View style={styles.flex}>
        <Text style={styles.optionLabel}>{label}</Text>
        {hint ? <Text style={styles.optionHint}>{hint}</Text> : null}
      </View>
      <View style={[multi ? styles.checkbox : styles.radio, selected && styles.markSelected]}>
        {selected && <Tick color={colors.white} size={13} />}
      </View>
    </Pressable>
  );
}

// Metric or imperial, drawn like the iPhone's own two-part switch.
function UnitToggle({
  imperial,
  onChange,
  metric,
  imperialLabel,
}: {
  imperial: boolean;
  onChange: (imperial: boolean) => void;
  metric: string;
  imperialLabel: string;
}) {
  return (
    <View style={styles.segmented}>
      {[false, true].map((value) => {
        const on = imperial === value;
        return (
          <Pressable
            key={String(value)}
            onPress={() => onChange(value)}
            style={[styles.segment, on && styles.segmentOn]}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
          >
            <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{value ? imperialLabel : metric}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Feature({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <View style={styles.featureRow}>
      {icon}
      <View style={styles.flex}>
        <Text style={styles.featureTitle}>{title}</Text>
        <Text style={styles.featureText}>{text}</Text>
      </View>
    </View>
  );
}

function Macro({ color, label, grams }: { color: string; label: string; grams: number }) {
  return (
    <View style={styles.macro}>
      <View style={styles.macroLabelRow}>
        <View style={[styles.macroDot, { backgroundColor: color }]} />
        <Text style={styles.macroLabel}>{label}</Text>
      </View>
      <Text style={styles.macroGrams}>{grams} g</Text>
    </View>
  );
}

// The road from today's weight to the goal: an easy curve with both weights
// on it, today's date under the start and the goal's month under the end.
function GoalCurve({
  rising,
  from,
  to,
  startLabel,
  endLabel,
}: {
  rising: boolean;
  from: string;
  to: string;
  startLabel: string;
  endLabel: string;
}) {
  const [width, setWidth] = useState(0);
  const x0 = CURVE_SIDE;
  const x1 = width - CURVE_SIDE;
  const high = CURVE_TOP;
  const low = CURVE_HEIGHT - CURVE_BOTTOM;
  const y0 = rising ? low : high;
  const y1 = rising ? high : low;
  const middle = (x0 + x1) / 2;
  const line = `M ${x0} ${y0} C ${middle} ${y0} ${middle} ${y1} ${x1} ${y1}`;
  const area = `${line} L ${x1} ${CURVE_HEIGHT} L ${x0} ${CURVE_HEIGHT} Z`;

  return (
    <View>
      <View style={styles.curve} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <>
            <Svg width={width} height={CURVE_HEIGHT}>
              <Defs>
                <LinearGradient id="goalCurveFill" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={colors.accent} stopOpacity={0.22} />
                  <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Line x1={x0} y1={y1} x2={x1} y2={y1} stroke="#C7C7CC" strokeWidth={1} strokeDasharray="3 5" />
              <Path d={area} fill="url(#goalCurveFill)" />
              <Path d={line} stroke={colors.accent} strokeWidth={3} strokeLinecap="round" fill="none" />
              <Circle cx={x0} cy={y0} r={5.5} fill={colors.white} stroke={colors.ink} strokeWidth={2.5} />
              <Circle cx={x1} cy={y1} r={11} fill={colors.accent} opacity={0.18} />
              <Circle cx={x1} cy={y1} r={6} fill={colors.accent} stroke={colors.white} strokeWidth={2.5} />
            </Svg>
            <View style={[styles.curveTag, { left: 0, top: y0 - 38 }]}>
              <Text style={styles.curveTagText}>{from}</Text>
            </View>
            <View style={[styles.curveTag, styles.curveTagGoal, { right: 0, top: y1 - 38 }]}>
              <Text style={[styles.curveTagText, styles.curveTagGoalText]}>{to}</Text>
            </View>
          </>
        )}
      </View>
      <View style={styles.curveDates}>
        <Text style={styles.curveDate}>{startLabel}</Text>
        <Text style={styles.curveDate}>{endLabel}</Text>
      </View>
    </View>
  );
}

function Tick({ color = colors.accent, size = 18 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M5 12.5L10 17.5L19 7" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function Stars() {
  return (
    <View style={styles.stars}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Svg key={i} width={30} height={30} viewBox="0 0 24 24">
          <Path
            d="M12 2.8l2.8 5.7 6.3.9-4.6 4.4 1.1 6.2L12 17l-5.6 3 1.1-6.2L2.9 9.4l6.3-.9L12 2.8z"
            fill={colors.accent}
          />
        </Svg>
      ))}
    </View>
  );
}

// A short "working on it" moment while the plan is put together.
function Building({ title, steps, onDone }: { title: string; steps: string[]; onDone: () => void }) {
  const progress = useRef(new Animated.Value(0)).current;
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    const id = progress.addListener(({ value }) => setPercent(Math.round(value * 100)));
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: BUILD_MS,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: false,
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    animation.start(({ finished }) => {
      if (finished) timer = setTimeout(onDone, 400);
    });
    return () => {
      progress.removeListener(id);
      animation.stop();
      if (timer) clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={styles.center}>
      <View style={styles.ring}>
        <Svg width={RING_SIZE} height={RING_SIZE}>
          <Circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RING_RADIUS}
            stroke={TILE}
            strokeWidth={RING_STROKE}
            fill="none"
          />
          {percent > 0 && (
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              stroke={colors.accent}
              strokeWidth={RING_STROKE}
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={RING_CIRCUMFERENCE * (1 - percent / 100)}
              fill="none"
              rotation={-90}
              originX={RING_SIZE / 2}
              originY={RING_SIZE / 2}
            />
          )}
        </Svg>
        <View style={styles.ringCenter}>
          <Text style={styles.buildPercent}>{percent}%</Text>
        </View>
      </View>
      <Text style={[styles.title, styles.textCenter]}>{title}</Text>
      <View style={styles.buildList}>
        {steps.map((s, i) => {
          const done = percent >= ((i + 1) / steps.length) * 100 - 1;
          return (
            <View key={s} style={styles.buildRow}>
              <View style={[styles.buildCheck, done && styles.buildCheckDone]}>
                {done && <Tick color={colors.white} size={13} />}
              </View>
              <Text style={[styles.buildText, !done && styles.buildTextPending]}>{s}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: colors.surface },
  pressed: { opacity: 0.7 },
  textCenter: { textAlign: 'center' },
  narrow: { maxWidth: 320 },
  muted: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },

  welcome: { flex: 1, backgroundColor: '#000000', paddingHorizontal: spacing.lg },
  welcomeBrand: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22 },
  wordmarkRow: { flexDirection: 'row' },
  wordmark: { fontSize: 38, fontWeight: '700', letterSpacing: -0.6 },
  welcomeBottom: { gap: spacing.md, paddingBottom: spacing.lg },
  welcomeTitle: { color: colors.white, fontSize: 36, fontWeight: '700', lineHeight: 42, letterSpacing: -0.6 },
  welcomeSubtitle: { color: '#98989F', fontSize: 17, lineHeight: 23, marginBottom: spacing.sm },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: TILE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButtonSpace: { width: 36, height: 36 },
  flip: { transform: [{ scaleX: -1 }] },
  progressTrack: { flex: 1, height: 4, borderRadius: 2, backgroundColor: TILE, overflow: 'hidden' },
  progressFill: { height: 4, borderRadius: 2, backgroundColor: colors.accent },

  body: { flexGrow: 1, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: 12 },
  titleBlock: { gap: spacing.sm, marginTop: spacing.sm, marginBottom: spacing.md + 4 },
  title: { color: colors.text, fontSize: 30, fontWeight: '700', lineHeight: 36, letterSpacing: -0.4 },
  subtitle: { color: colors.textMuted, fontSize: 16, lineHeight: 22 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingBottom: spacing.xl },

  input: {
    backgroundColor: TILE,
    borderRadius: 16,
    borderCurve: 'continuous',
    height: 60,
    paddingHorizontal: 20,
    color: colors.text,
    fontSize: 22,
    fontWeight: '600',
  },

  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 64,
    backgroundColor: TILE,
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 2,
    borderColor: TILE,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  optionCompact: { minHeight: 54, paddingVertical: 11 },
  optionSelected: { backgroundColor: colors.surface, borderColor: colors.ink },
  optionLabel: { color: colors.text, fontSize: 17, fontWeight: '600', letterSpacing: -0.2 },
  optionHint: { color: colors.textMuted, fontSize: 14, lineHeight: 19, marginTop: 2 },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#C7C7CC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: '#C7C7CC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markSelected: { backgroundColor: colors.ink, borderColor: colors.ink },

  segmented: {
    flexDirection: 'row',
    alignSelf: 'center',
    width: 240,
    backgroundColor: '#EEEEF0',
    borderRadius: 10,
    borderCurve: 'continuous',
    padding: 2,
    marginBottom: spacing.lg,
  },
  segment: { flex: 1, height: 32, borderRadius: 8, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  segmentOn: {
    backgroundColor: colors.surface,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  segmentText: { fontSize: 14, fontWeight: '500', color: colors.text },
  segmentTextOn: { fontWeight: '600' },
  // The wheels sit in the middle of the free space, a little above centre.
  wheelArea: { flex: 1, justifyContent: 'center', paddingBottom: 56 },
  diffSlot: { height: 52, justifyContent: 'flex-end', alignItems: 'center' },
  diffPill: {
    backgroundColor: colors.accentMuted,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  diffText: { color: colors.accentDark, fontWeight: '600', fontSize: 15 },

  card: { backgroundColor: TILE, borderRadius: 22, borderCurve: 'continuous', padding: 20, gap: 14 },
  cardTitle: { fontSize: 17, fontWeight: '600', color: colors.text },
  featureList: { gap: 28, marginTop: spacing.sm },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  featureTitle: { fontSize: 17, fontWeight: '600', color: colors.text, letterSpacing: -0.2 },
  featureText: { fontSize: 15, lineHeight: 20, color: colors.textMuted, marginTop: 3 },

  lockScreen: {
    borderRadius: 30,
    borderCurve: 'continuous',
    alignItems: 'center',
    paddingTop: 26,
    paddingBottom: 14,
    paddingHorizontal: 12,
    marginTop: spacing.sm,
  },
  lockDate: { color: 'rgba(255,255,255,0.85)', fontSize: 17, fontWeight: '600' },
  lockTime: {
    color: colors.white,
    fontSize: 76,
    lineHeight: 84,
    fontWeight: '700',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  notification: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 22,
    borderCurve: 'continuous',
    padding: 14,
    marginTop: 64,
  },
  notificationTop: { flexDirection: 'row', justifyContent: 'space-between' },
  notificationTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  notificationTime: { fontSize: 13, color: colors.textMuted },
  notificationBody: { fontSize: 15, lineHeight: 20, color: colors.text, marginTop: 1 },

  stars: { flexDirection: 'row', gap: 6, marginTop: spacing.md, marginBottom: spacing.xs },

  ring: { width: RING_SIZE, height: RING_SIZE, marginBottom: spacing.sm },
  ringCenter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buildPercent: {
    fontSize: 40,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  buildList: { alignSelf: 'stretch', gap: 14, marginTop: spacing.lg, paddingHorizontal: spacing.sm },
  buildRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  buildCheck: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#D1D1D6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buildCheckDone: { backgroundColor: colors.accent, borderColor: colors.accent },
  buildText: { fontSize: 16, fontWeight: '500', color: colors.text },
  buildTextPending: { color: '#AEAEB2' },

  planHero: { borderRadius: 24, borderCurve: 'continuous', padding: 22 },
  planCalories: {
    color: colors.white,
    fontSize: 60,
    lineHeight: 66,
    fontWeight: '700',
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
  },
  planCaloriesLabel: { color: '#A1A1A6', fontSize: 15, fontWeight: '500' },
  planDivider: { height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.18)', marginVertical: 18 },
  macroRow: { flexDirection: 'row' },
  macro: { flex: 1, gap: 6 },
  macroLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  macroDot: { width: 8, height: 8, borderRadius: 4 },
  macroLabel: { color: '#A1A1A6', fontSize: 13, fontWeight: '500' },
  macroGrams: {
    color: colors.white,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
  goalDate: { fontSize: 17, lineHeight: 23, fontWeight: '600', color: colors.text },
  curve: { height: CURVE_HEIGHT },
  curveTag: {
    position: 'absolute',
    backgroundColor: colors.surface,
    borderRadius: 8,
    borderCurve: 'continuous',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  curveTagGoal: { backgroundColor: colors.accent },
  curveTagText: { fontSize: 13, fontWeight: '600', color: colors.text, fontVariant: ['tabular-nums'] },
  curveTagGoalText: { color: colors.white },
  curveDates: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  curveDate: { fontSize: 12, fontWeight: '500', color: colors.textMuted },
  helpRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2 },
  helpText: { flex: 1, fontSize: 15, lineHeight: 20, color: colors.text },

  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md, gap: spacing.xs },
  button: {
    backgroundColor: colors.ink,
    borderRadius: 28,
    borderCurve: 'continuous',
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLight: { backgroundColor: colors.white },
  buttonDisabled: { backgroundColor: '#E5E5EA' },
  buttonText: { color: colors.white, fontSize: 17, fontWeight: '600' },
  buttonTextDisabled: { color: '#AEAEB2' },
  textButton: { alignItems: 'center', paddingVertical: spacing.md },
  textButtonText: { color: colors.textMuted, fontSize: 15, fontWeight: '500' },
});
