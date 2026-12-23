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
import Svg, { Path } from 'react-native-svg';
import { ChevronIcon } from '../components/CommunityIcons';
import { LogoScanFrame } from '../components/FlameLogo';
import { IconBadge } from '../components/IconBadge';
import { BarcodeIcon, MicIcon } from '../components/NavIcons';
import { WheelPicker } from '../components/WheelPicker';
import { useApp } from '../context/AppContext';
import { track } from '../lib/analytics';
import { calculateDailyPlan } from '../lib/calorieCalc';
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
const DAILY: { value: Daily; emoji: string }[] = [
  { value: 'sitting', emoji: '🪑' },
  { value: 'feet', emoji: '🚶' },
  { value: 'physical', emoji: '🔨' },
];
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
const DIETS: { value: Diet; emoji: string }[] = [
  { value: 'classic', emoji: '🍗' },
  { value: 'vegetarian', emoji: '🥕' },
  { value: 'vegan', emoji: '🌱' },
  { value: 'pescatarian', emoji: '🐟' },
];
const OBSTACLES: { value: Obstacle; emoji: string }[] = [
  { value: 'cravings', emoji: '🍫' },
  { value: 'time', emoji: '⏱️' },
  { value: 'whatToEat', emoji: '🤔' },
  { value: 'consistency', emoji: '📅' },
  { value: 'eatingOut', emoji: '🍔' },
];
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
const REMINDER_TIME = '18:00';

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
  const goalDate = useMemo(() => {
    if (!plan || !goal || goal === 'maintain') return null;
    const weeklyKg = ((plan.calorieTarget - plan.tdee) * 7) / KCAL_PER_KG;
    const diffKg = goalWeightKg - weightKg;
    if (Math.abs(weeklyKg) < 0.05 || diffKg === 0 || Math.sign(diffKg) !== Math.sign(weeklyKg)) return null;
    const weeks = diffKg / weeklyKg;
    const date = new Date(Date.now() + weeks * 7 * 24 * 60 * 60 * 1000);
    return date.toLocaleDateString(language, { day: 'numeric', month: 'long', year: 'numeric' });
  }, [plan, goal, goalWeightKg, weightKg, language]);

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
          <LogoScanFrame size={104} />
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
                placeholderTextColor={colors.textMuted}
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
              <WheelPicker
                items={AGES}
                index={clampIndex(age - AGE_MIN, AGES.length)}
                onChange={(i) => setAge(AGE_MIN + i)}
              />
            </>
          )}

          {step === 'height' && (
            <>
              <Title text={f.heightTitle} subtitle={f.bodySubtitle} />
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
            </>
          )}

          {(step === 'weight' || step === 'goalWeight') && (
            <>
              <Title
                text={step === 'weight' ? f.weightTitle : f.goalWeightTitle}
                subtitle={step === 'weight' ? f.bodySubtitle : undefined}
              />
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
              {step === 'goalWeight' && goalWeightKg !== weightKg && (
                <View style={styles.diffPill}>
                  <Text style={styles.diffText}>
                    {fill(goalWeightKg < weightKg ? f.toLose : f.toGain, {
                      amount: formatWeight(Math.abs(goalWeightKg - weightKg)),
                    })}
                  </Text>
                </View>
              )}
            </>
          )}

          {step === 'daily' && (
            <>
              <Title text={f.dailyTitle} subtitle={f.dailySubtitle} />
              {DAILY.map((d) => (
                <Option
                  key={d.value}
                  emoji={d.emoji}
                  label={f.daily[d.value].label}
                  hint={f.daily[d.value].hint}
                  selected={daily === d.value}
                  onPress={() => setDaily(d.value)}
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
                  key={d.value}
                  emoji={d.emoji}
                  label={f.diet[d.value].label}
                  hint={f.diet[d.value].hint}
                  selected={diet === d.value}
                  onPress={() => setDiet(d.value)}
                />
              ))}
            </>
          )}

          {step === 'obstacles' && (
            <>
              <Title text={f.obstaclesTitle} subtitle={f.obstaclesSubtitle} />
              {OBSTACLES.map((o) => (
                <Option
                  key={o.value}
                  emoji={o.emoji}
                  label={f.obstacles[o.value]}
                  selected={obstacles.includes(o.value)}
                  multi
                  onPress={() =>
                    setObstacles((list) =>
                      list.includes(o.value) ? list.filter((x) => x !== o.value) : [...list, o.value]
                    )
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
              <View style={styles.card}>
                <Feature
                  icon={<LogoScanFrame size={52} glyphScale={0.38} />}
                  title={f.features.photo.title}
                  text={f.features.photo.text}
                />
                <Feature
                  icon={<IconBadge Icon={MicIcon} size={52} />}
                  title={f.features.voice.title}
                  text={f.features.voice.text}
                />
                <Feature
                  icon={<IconBadge Icon={BarcodeIcon} size={52} />}
                  title={f.features.barcode.title}
                  text={f.features.barcode.text}
                />
              </View>
            </>
          )}

          {step === 'reminders' && (
            <>
              <Title text={f.remindersTitle} subtitle={f.remindersSubtitle} />
              <View style={styles.notification}>
                <LogoScanFrame size={40} glyphScale={0.38} />
                <View style={styles.flex}>
                  <View style={styles.notificationTop}>
                    <Text style={styles.notificationTitle}>{t.tracking.reminderNotificationTitle}</Text>
                    <Text style={styles.notificationTime}>{REMINDER_TIME}</Text>
                  </View>
                  <Text style={styles.notificationBody}>{t.tracking.reminderNotificationBody}</Text>
                </View>
              </View>
            </>
          )}

          {step === 'rating' && (
            <View style={styles.center}>
              <LogoScanFrame size={96} />
              <Stars />
              <Text style={[styles.title, styles.textCenter]}>{f.ratingTitle}</Text>
              <Text style={[styles.subtitle, styles.textCenter]}>{f.ratingSubtitle}</Text>
            </View>
          )}

          {step === 'building' && <Building title={f.buildingTitle} steps={f.buildingSteps} onDone={next} />}

          {step === 'plan' && plan && (
            <>
              <Title text={name.trim() ? fill(f.planTitle, { name: name.trim() }) : f.planTitleNoName} />
              <View style={styles.planHero}>
                <Text style={styles.planCalories}>{plan.calorieTarget.toLocaleString(language)}</Text>
                <Text style={styles.planCaloriesLabel}>{f.kcalPerDay}</Text>
                <View style={styles.macroRow}>
                  <Macro color={colors.protein} label={t.onboarding.protein} grams={plan.proteinG} />
                  <Macro color={colors.carbs} label={t.onboarding.carbs} grams={plan.carbsG} />
                  <Macro color={colors.fat} label={t.onboarding.fat} grams={plan.fatG} />
                </View>
              </View>
              {goalDate && (
                <View style={styles.card}>
                  <Text style={styles.goalDate}>
                    {fill(f.goalDate, { weight: formatWeight(goalWeightKg), date: goalDate })}
                  </Text>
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
              <Text style={styles.buttonText}>{step === 'plan' ? f.letsGo : t.common.continue}</Text>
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

function Option({
  label,
  hint,
  emoji,
  selected,
  multi,
  compact,
  onPress,
}: {
  label: string;
  hint?: string;
  emoji?: string;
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
      {emoji ? (
        <View style={[styles.emojiCircle, selected && styles.emojiCircleSelected]}>
          <Text style={styles.emoji}>{emoji}</Text>
        </View>
      ) : null}
      <View style={styles.flex}>
        <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]}>{label}</Text>
        {hint ? <Text style={[styles.optionHint, selected && styles.optionHintSelected]}>{hint}</Text> : null}
      </View>
      {multi && (
        <View style={[styles.check, selected && styles.checkSelected]}>
          {selected && <Tick color={colors.ink} size={14} />}
        </View>
      )}
    </Pressable>
  );
}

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
    <View style={styles.toggle}>
      {[false, true].map((value) => (
        <Pressable
          key={String(value)}
          onPress={() => onChange(value)}
          style={[styles.toggleItem, imperial === value && styles.toggleItemSelected]}
        >
          <Text style={[styles.toggleText, imperial === value && styles.toggleTextSelected]}>
            {value ? imperialLabel : metric}
          </Text>
        </Pressable>
      ))}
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
      <View style={[styles.macroDot, { backgroundColor: color }]} />
      <Text style={styles.macroGrams}>{grams} g</Text>
      <Text style={styles.macroLabel}>{label}</Text>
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
        <Svg key={i} width={36} height={36} viewBox="0 0 24 24">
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
      <Text style={styles.buildPercent}>{percent}%</Text>
      <Text style={[styles.title, styles.textCenter]}>{title}</Text>
      <View style={styles.buildTrack}>
        <Animated.View
          style={[
            styles.buildFill,
            { width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) },
          ]}
        />
      </View>
      <View style={styles.buildList}>
        {steps.map((s, i) => {
          const done = percent >= ((i + 1) / steps.length) * 100 - 1;
          return (
            <View key={s} style={styles.buildRow}>
              <View style={[styles.check, done && styles.checkDone]}>
                {done && <Tick color={colors.white} size={14} />}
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
  safe: { flex: 1, backgroundColor: colors.background },
  pressed: { opacity: 0.7 },
  textCenter: { textAlign: 'center' },
  muted: { color: colors.textMuted, fontSize: 13 },

  welcome: { flex: 1, backgroundColor: colors.ink, paddingHorizontal: spacing.lg },
  welcomeBrand: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  wordmarkRow: { flexDirection: 'row' },
  wordmark: { fontSize: 38, fontWeight: '800' },
  welcomeBottom: { gap: spacing.md, paddingBottom: spacing.lg },
  welcomeTitle: { color: colors.white, fontSize: 34, fontWeight: '800', lineHeight: 40 },
  welcomeSubtitle: { color: '#9CA3AF', fontSize: 16, marginBottom: spacing.sm },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButtonSpace: { width: 40, height: 40 },
  flip: { transform: [{ scaleX: -1 }] },
  progressTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: colors.accent },

  body: { flexGrow: 1, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.sm + 4 },
  titleBlock: { gap: spacing.sm, marginBottom: spacing.md, marginTop: spacing.sm },
  title: { color: colors.text, fontSize: 28, fontWeight: '800', lineHeight: 34 },
  subtitle: { color: colors.textMuted, fontSize: 15, lineHeight: 21 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingBottom: spacing.xl },

  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    color: colors.text,
    fontSize: 20,
    fontWeight: '600',
  },

  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md + 4,
    paddingVertical: spacing.md + 2,
  },
  optionCompact: { paddingVertical: spacing.md - 2 },
  optionSelected: { backgroundColor: colors.ink, borderColor: colors.ink },
  optionLabel: { color: colors.text, fontSize: 17, fontWeight: '700' },
  optionLabelSelected: { color: colors.white },
  optionHint: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  optionHintSelected: { color: '#D1D5DB' },
  emojiCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiCircleSelected: { backgroundColor: '#374151' },
  emoji: { fontSize: 20 },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkSelected: { backgroundColor: colors.white, borderColor: colors.white },
  checkDone: { backgroundColor: colors.accent, borderColor: colors.accent },

  toggle: {
    flexDirection: 'row',
    alignSelf: 'center',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.full,
    padding: 4,
    marginBottom: spacing.lg,
  },
  toggleItem: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.full },
  toggleItemSelected: { backgroundColor: colors.ink },
  toggleText: { fontSize: 14, fontWeight: '700', color: colors.textMuted },
  toggleTextSelected: { color: colors.white },
  diffPill: {
    alignSelf: 'center',
    backgroundColor: colors.accentMuted,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.md,
  },
  diffText: { color: colors.accentDark, fontWeight: '800', fontSize: 15 },

  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  featureTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  featureText: { fontSize: 14, color: colors.textMuted, marginTop: 2 },

  notification: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginTop: spacing.xl,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  notificationTop: { flexDirection: 'row', justifyContent: 'space-between' },
  notificationTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  notificationTime: { fontSize: 13, color: colors.textMuted },
  notificationBody: { fontSize: 15, color: colors.text, marginTop: 2 },

  stars: { flexDirection: 'row', gap: 6, marginVertical: spacing.sm },

  buildPercent: { fontSize: 56, fontWeight: '800', color: colors.text },
  buildTrack: {
    width: '100%',
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.border,
    overflow: 'hidden',
    marginTop: spacing.sm,
  },
  buildFill: { height: 10, borderRadius: 5, backgroundColor: colors.accent },
  buildList: { alignSelf: 'stretch', gap: spacing.md, marginTop: spacing.lg },
  buildRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  buildText: { fontSize: 16, fontWeight: '600', color: colors.text },
  buildTextPending: { color: colors.textMuted },

  planHero: {
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    padding: spacing.lg,
    alignItems: 'center',
  },
  planCalories: { color: colors.white, fontSize: 56, fontWeight: '800' },
  planCaloriesLabel: { color: '#9CA3AF', fontSize: 15, fontWeight: '600' },
  macroRow: { flexDirection: 'row', alignSelf: 'stretch', marginTop: spacing.lg },
  macro: { flex: 1, alignItems: 'center', gap: 4 },
  macroDot: { width: 10, height: 10, borderRadius: 5 },
  macroGrams: { color: colors.white, fontSize: 20, fontWeight: '800' },
  macroLabel: { color: '#9CA3AF', fontSize: 13 },
  goalDate: { fontSize: 17, fontWeight: '800', color: colors.text },
  helpRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2 },
  helpText: { flex: 1, fontSize: 15, color: colors.text },

  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md, gap: spacing.xs },
  button: {
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLight: { backgroundColor: colors.white },
  buttonDisabled: { opacity: 0.35 },
  buttonText: { color: colors.white, fontSize: 17, fontWeight: '800' },
  textButton: { alignItems: 'center', paddingVertical: spacing.md },
  textButtonText: { color: colors.textMuted, fontSize: 15, fontWeight: '700' },
});
