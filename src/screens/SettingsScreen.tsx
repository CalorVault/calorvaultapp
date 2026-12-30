import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import {
  ActionSheetIOS,
  ActivityIndicator,
  Alert,
  KeyboardTypeOptions,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AI_PROXY_KEY, hasBuiltInBackend } from '../lib/config';
import { ChevronIcon } from '../components/CommunityIcons';
import { LogoScanFrame } from '../components/FlameLogo';
import { GradientCard } from '../components/GradientCard';
import { BadgeIcon, IconBadge } from '../components/IconBadge';
import { IdeaIcon, SparkleIcon } from '../components/NavIcons';
import { useLanguageMode } from '../hooks/useLanguageMode';
import { useApp } from '../context/AppContext';
import { isUsageStatsOn, setUsageStats } from '../lib/analytics';
import { openLegalPage, PRIVACY_POLICY_URL } from '../lib/legal';
import { LANGUAGES } from '../i18n';
import { exportBackup } from '../lib/dataExport';
import { openFeedbackBoard } from '../lib/feedback';
import { formatPrice } from '../lib/pricing';
import { openManageSubscriptions } from '../lib/purchases';
import { calculateDailyPlan, PACES, weeklyChangeKg } from '../lib/calorieCalc';
import { applyReminderSettings } from '../lib/reminders';
import { RootStackParamList } from '../navigation/types';
import { clearAllData, getReminderSettings, saveReminderSettings } from '../storage/db';
import { colors, radius, spacing } from '../theme';
import { ActivityLevel, Goal, Pace, ReminderSettings } from '../types';
import { friendlyError } from '../lib/errors';

const REMINDER_TIME_PRESETS = ['08:00', '12:00', '18:00', '20:00'];
// The premium card: black easing into a warm, low glow of the brand orange.
const PREMIUM_CARD = ['#0E0E10', '#1C1511', '#4A2413'] as const;
const SEPARATOR = '#D1D1D6';

export function SettingsScreen() {
  const {
    profile,
    plan,
    apiKey,
    recipeApiKey,
    language,
    t,
    subscription,
    isPremium,
    updateProfile,
    setApiKey,
    setRecipeApiKey,
    restorePremium,
    waterTargetMl,
    setWaterTarget,
    supabaseUrl,
    supabaseAnonKey,
    setSupabaseUrl,
    setSupabaseAnonKey,
  } = useApp();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const languageMode = useLanguageMode();
  const [keyInput, setKeyInput] = useState(apiKey && apiKey !== AI_PROXY_KEY ? apiKey : '');
  const [recipeKeyInput, setRecipeKeyInput] = useState(recipeApiKey ?? '');
  const [supabaseUrlInput, setSupabaseUrlInput] = useState(supabaseUrl ?? '');
  const [supabaseAnonKeyInput, setSupabaseAnonKeyInput] = useState(supabaseAnonKey ?? '');
  const [waterTargetInput, setWaterTargetInput] = useState(String(waterTargetMl));
  const [exporting, setExporting] = useState(false);
  const [restoringPurchases, setRestoringPurchases] = useState(false);
  const [reminder, setReminder] = useState<ReminderSettings>({ enabled: false, time: '12:00' });
  const [usageStats, setUsageStatsState] = useState(isUsageStatsOn());
  const [savingReminder, setSavingReminder] = useState(false);

  useEffect(() => {
    getReminderSettings().then(setReminder);
  }, []);
  const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
    sedentary: t.onboarding.activityOptions.sedentary.label,
    light: t.onboarding.activityOptions.light.label,
    moderate: t.onboarding.activityOptions.moderate.label,
    active: t.onboarding.activityOptions.active.label,
    very_active: t.onboarding.activityOptions.veryActive.label,
  };
  const GOAL_LABELS: Record<Goal, string> = {
    lose: t.onboarding.goalOptions.lose.label,
    maintain: t.onboarding.goalOptions.maintain.label,
    gain: t.onboarding.goalOptions.gain.label,
    build_muscle: t.onboarding.goalOptions.buildMuscle.label,
  };
  const [weightKgInput, setWeightKgInput] = useState(
    profile ? String(profile.weightKg) : ''
  );
  const [heightCmInput, setHeightCmInput] = useState(
    profile ? String(profile.heightCm) : ''
  );

  if (!profile || !plan) return null;
  const p = profile;

  async function handleSaveKey() {
    // Clearing your own key goes back to the built-in AI, if the app has one.
    await setApiKey(keyInput.trim() || (hasBuiltInBackend() ? AI_PROXY_KEY : ''));
    Alert.alert(t.settings.savedTitle, t.settings.savedApiKeyMsg);
  }

  async function handleSaveRecipeKey() {
    await setRecipeApiKey(recipeKeyInput.trim());
    Alert.alert(t.settings.savedTitle, t.settings.savedRecipeKeyMsg);
  }

  async function handleSaveCommunityConfig() {
    await Promise.all([
      setSupabaseUrl(supabaseUrlInput.trim()),
      setSupabaseAnonKey(supabaseAnonKeyInput.trim()),
    ]);
    Alert.alert(t.settings.savedTitle, t.settings.savedCommunityConfigMsg);
  }

  async function handleSaveWaterTarget() {
    const ml = parseInt(waterTargetInput, 10);
    if (Number.isNaN(ml) || ml <= 0) return;
    await setWaterTarget(ml);
    Alert.alert(t.settings.savedTitle, t.settings.waterTargetSavedMsg);
  }

  async function handleWeightUpdate() {
    const kg = parseFloat(weightKgInput);
    if (Number.isNaN(kg) || kg <= 0) return;
    await updateProfile({ ...p, weightKg: Math.round(kg * 10) / 10 });
    Alert.alert(t.settings.updatedTitle, t.settings.updatedMsg);
  }

  async function handleHeightUpdate() {
    const cm = parseFloat(heightCmInput);
    if (Number.isNaN(cm) || cm <= 0) return;
    await updateProfile({ ...p, heightCm: Math.round(cm) });
    Alert.alert(t.settings.updatedTitle, t.settings.updatedMsg);
  }

  // iPhone shows the choices in a list; elsewhere a tap moves to the next one.
  function choose<T extends string>(
    title: string,
    values: T[],
    labels: Record<T, string>,
    current: T,
    onChoose: (value: T) => void
  ) {
    if (Platform.OS !== 'ios') {
      onChoose(values[(values.indexOf(current) + 1) % values.length]);
      return;
    }
    ActionSheetIOS.showActionSheetWithOptions(
      { title, options: [...values.map((v) => labels[v]), t.common.cancel], cancelButtonIndex: values.length },
      (index) => {
        if (index < values.length && values[index] !== current) onChoose(values[index]);
      }
    );
  }

  function chooseGoal() {
    const goals: Goal[] = ['lose', 'maintain', 'gain', 'build_muscle'];
    choose(t.settings.goal, goals, GOAL_LABELS, p.goal, (goal) => updateProfile({ ...p, goal }));
  }

  // Each pace with what it means for this person, e.g. "Balanced · 0.5 kg a week".
  function choosePace() {
    const choices = {} as Record<Pace, string>;
    for (const pace of PACES) {
      const kg = Math.abs(
        weeklyChangeKg(calculateDailyPlan(p.sex, p.weightKg, p.heightCm, p.age, p.activityLevel, p.goal, pace))
      );
      const amount = `${(Math.round(kg * 20) / 20).toLocaleString(language)} kg`;
      choices[pace] = `${t.onboardingFlow.paces[pace]} · ${t.onboardingFlow.perWeek.replace('{amount}', amount)}`;
    }
    choose(t.settings.pace, PACES, choices, p.pace ?? 'balanced', (pace) => updateProfile({ ...p, pace }));
  }

  function chooseActivity() {
    const levels: ActivityLevel[] = ['sedentary', 'light', 'moderate', 'active', 'very_active'];
    choose(t.settings.activityLevel, levels, ACTIVITY_LABELS, p.activityLevel, (activityLevel) =>
      updateProfile({ ...p, activityLevel })
    );
  }

  function handleManageSubscription() {
    openManageSubscriptions().catch((err) => {
      Alert.alert(
        t.settings.manageSubscriptionFailedTitle,
        friendlyError(err, t)
      );
    });
  }

  async function handleRestorePurchases() {
    setRestoringPurchases(true);
    try {
      const found = await restorePremium();
      if (!found) {
        Alert.alert(t.paywall.restoreFailedTitle, t.paywall.noPurchasesFoundMsg);
      }
    } catch (err) {
      Alert.alert(t.paywall.restoreFailedTitle, friendlyError(err, t));
    } finally {
      setRestoringPurchases(false);
    }
  }

  async function applyAndSaveReminder(next: ReminderSettings) {
    setSavingReminder(true);
    try {
      await applyReminderSettings(next, {
        title: t.tracking.reminderNotificationTitle,
        body: t.tracking.reminderNotificationBody,
      });
      await saveReminderSettings(next);
      setReminder(next);
    } catch (err) {
      Alert.alert(
        t.settings.reminderNotSetTitle,
        friendlyError(err, t)
      );
    } finally {
      setSavingReminder(false);
    }
  }

  function handleToggleReminder(enabled: boolean) {
    applyAndSaveReminder({ ...reminder, enabled });
  }

  function handleSelectReminderTime(time: string) {
    applyAndSaveReminder({ ...reminder, time });
  }

  async function handleExportData() {
    setExporting(true);
    try {
      await exportBackup();
    } catch (err) {
      Alert.alert(t.settings.exportFailedTitle, friendlyError(err, t));
    } finally {
      setExporting(false);
    }
  }

  function handleResetData() {
    Alert.alert(t.settings.resetConfirmTitle, t.settings.resetConfirmMsg, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.settings.resetAction,
        style: 'destructive',
        onPress: async () => {
          await clearAllData();
          Alert.alert(t.settings.resetDoneTitle, t.settings.resetDoneMsg);
        },
      },
    ]);
  }

  // Builds with CalorVault's own servers don't need people to bring their own
  // keys, so the key and server boxes only appear in builds without them.
  const showKeys = !hasBuiltInBackend();
  const languageName = LANGUAGES.find((l) => l.code === language)?.nativeName ?? language;
  const planText = subscription
    ? subscription.plan === 'monthly'
      ? `${t.paywall.monthly} · ${formatPrice('monthly')}/mo`
      : `${t.paywall.yearly} · ${formatPrice('yearly')}/yr`
    : null;

  return (
    <SafeAreaView style={styles.flex} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{t.settings.title}</Text>

        <GradientCard style={styles.premiumCard} stops={PREMIUM_CARD}>
          <View style={styles.premiumTop}>
            <View style={styles.logoRing}>
              <LogoScanFrame size={44} />
            </View>
            <View style={styles.premiumHeading}>
              <Text style={styles.premiumName}>CalorVault</Text>
              <View style={[styles.pill, !isPremium && styles.pillFree]}>
                <Text style={styles.pillText}>{isPremium ? 'PREMIUM' : t.settings.freePlan}</Text>
              </View>
            </View>
          </View>
          {isPremium ? (
            <>
              {planText && <Text style={styles.premiumText}>{planText}</Text>}
              <Pressable
                style={({ pressed }) => [styles.manageButton, pressed && styles.pressedDim]}
                onPress={handleManageSubscription}
              >
                <Text style={styles.manageButtonText}>{t.settings.manageSubscription}</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.premiumText}>{t.settings.upgradeCopy}</Text>
              <Pressable
                style={({ pressed }) => [styles.upgradeButton, pressed && styles.pressedDim]}
                onPress={() => navigation.navigate('Paywall')}
              >
                <Text style={styles.upgradeButtonText}>{t.settings.upgradeButton}</Text>
              </Pressable>
            </>
          )}
        </GradientCard>
        {!isPremium && (
          <Pressable
            style={({ pressed }) => [styles.restoreLink, pressed && styles.pressedDim]}
            onPress={handleRestorePurchases}
            disabled={restoringPurchases}
            hitSlop={8}
          >
            {restoringPurchases ? (
              <ActivityIndicator color={colors.textMuted} size="small" />
            ) : (
              <Text style={styles.restoreText}>{t.paywall.restorePurchases}</Text>
            )}
          </Pressable>
        )}

        <Section title={t.settings.planSection}>
          <Row label={t.settings.calorieTarget} value={`${plan.calorieTarget} kcal`} />
          <Row label={t.settings.protein} value={`${plan.proteinG} g`} />
          <Row label={t.settings.carbs} value={`${plan.carbsG} g`} />
          <Row label={t.settings.fat} value={`${plan.fatG} g`} />
          <Row label={t.settings.bmr} value={`${plan.bmr} kcal`} />
          <Row label={t.settings.tdee} value={`${plan.tdee} kcal`} />
        </Section>

        <Section title={t.settings.profileSection}>
          <InputRow
            label={t.settings.heightLabel}
            value={heightCmInput}
            onChangeText={setHeightCmInput}
            onEndEditing={handleHeightUpdate}
            keyboardType="decimal-pad"
          />
          <InputRow
            label={t.settings.weightLabel}
            value={weightKgInput}
            onChangeText={setWeightKgInput}
            onEndEditing={handleWeightUpdate}
            keyboardType="decimal-pad"
          />
          <NavRow label={t.settings.activityLevel} value={ACTIVITY_LABELS[profile.activityLevel]} onPress={chooseActivity} />
          <NavRow label={t.settings.goal} value={GOAL_LABELS[profile.goal]} onPress={chooseGoal} />
          {profile.goal !== 'maintain' && (
            <NavRow
              label={t.settings.pace}
              value={t.onboardingFlow.paces[profile.pace ?? 'balanced']}
              onPress={choosePace}
            />
          )}
        </Section>

        <Section title={t.settings.hydrationSection}>
          <InputRow
            label={t.settings.waterTargetLabel}
            value={waterTargetInput}
            onChangeText={setWaterTargetInput}
            onEndEditing={handleSaveWaterTarget}
            keyboardType="number-pad"
          />
        </Section>

        <Section title={t.settings.languageSection}>
          <NavRow
            label={languageMode.automatic ? t.settings.languageAutomatic : languageName}
            value={languageMode.automatic ? languageName : ''}
            onPress={() => navigation.navigate('Language')}
          />
        </Section>

        <Section title={t.settings.remindersSection} footer={t.settings.reminderHint}>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>{t.settings.reminderToggleLabel}</Text>
            <Switch
              value={reminder.enabled}
              onValueChange={handleToggleReminder}
              disabled={savingReminder}
              trackColor={{ true: colors.primary, false: colors.border }}
            />
          </View>
          {reminder.enabled && (
            <View style={styles.timeRow}>
              {REMINDER_TIME_PRESETS.map((time) => {
                const active = time === reminder.time;
                return (
                  <Pressable
                    key={time}
                    style={({ pressed }) => [styles.timeChip, active && styles.timeChipActive, pressed && styles.pressedDim]}
                    onPress={() => handleSelectReminderTime(time)}
                    disabled={savingReminder}
                  >
                    <Text style={[styles.timeChipText, active && styles.timeChipTextActive]}>
                      {formatHourMinute(time)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </Section>

        <Section title={t.settings.feedbackSection}>
          <FeedbackRow
            Icon={IdeaIcon}
            title={t.settings.suggestFeature}
            subtitle={t.settings.suggestFeatureHint}
            onPress={() => openFeedbackBoard()}
          />
          <FeedbackRow
            Icon={SparkleIcon}
            title={t.settings.whatsNew}
            subtitle={t.settings.whatsNewHint}
            onPress={() => openFeedbackBoard('/changelog')}
          />
        </Section>

        <Section title={t.settings.privacySection} footer={t.settings.usageStatsHint}>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>{t.settings.usageStats}</Text>
            <Switch
              value={usageStats}
              onValueChange={(on) => {
                setUsageStatsState(on);
                setUsageStats(on).catch(() => {});
              }}
              trackColor={{ true: colors.primary, false: colors.border }}
            />
          </View>
          <NavRow label={t.paywall.privacyPolicy} onPress={() => openLegalPage(PRIVACY_POLICY_URL)} />
        </Section>

        {showKeys && (
          <>
            <Section title={t.settings.aiSection} footer={t.settings.aiHint}>
              <TextInput
                style={styles.keyInput}
                placeholder="sk-ant-..."
                placeholderTextColor={colors.textMuted}
                value={keyInput}
                onChangeText={setKeyInput}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
              />
            </Section>
            <CapsuleButton label={t.settings.saveApiKey} onPress={handleSaveKey} />

            <Section title={t.settings.recipesSection} footer={t.settings.recipesHint}>
              <TextInput
                style={styles.keyInput}
                placeholder={t.settings.recipeApiKeyPlaceholder}
                placeholderTextColor={colors.textMuted}
                value={recipeKeyInput}
                onChangeText={setRecipeKeyInput}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
              />
            </Section>
            <CapsuleButton label={t.settings.saveRecipeApiKey} onPress={handleSaveRecipeKey} />

            <Section title={t.settings.communitySection} footer={t.settings.communityHint}>
              <TextInput
                style={styles.keyInput}
                placeholder={t.settings.supabaseUrlPlaceholder}
                placeholderTextColor={colors.textMuted}
                value={supabaseUrlInput}
                onChangeText={setSupabaseUrlInput}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
              />
              <TextInput
                style={styles.keyInput}
                placeholder={t.settings.supabaseAnonKeyPlaceholder}
                placeholderTextColor={colors.textMuted}
                value={supabaseAnonKeyInput}
                onChangeText={setSupabaseAnonKeyInput}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
              />
            </Section>
            <CapsuleButton label={t.settings.saveCommunityConfig} onPress={handleSaveCommunityConfig} />
          </>
        )}

        <Section title={t.settings.exportSection} footer={t.settings.exportHint}>
          <NavRow label={t.settings.exportButton} onPress={handleExportData} busy={exporting} />
          <Pressable
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            onPress={handleResetData}
            accessibilityRole="button"
          >
            <Text style={styles.dangerText}>{t.settings.resetDataButton}</Text>
          </Pressable>
        </Section>

        <Pressable
          style={({ pressed }) => [styles.creditsLink, pressed && styles.pressedDim]}
          onPress={() => navigation.navigate('PhotoCredits')}
          hitSlop={8}
        >
          <Text style={styles.creditsLinkText}>{t.settings.photoCredits} ›</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

// A titled group of rows, like the iPhone's own Settings, with thin lines
// between the rows and an optional note underneath.
function Section({ title, footer, children }: { title: string; footer?: string; children: React.ReactNode }) {
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View>
      <Text style={styles.sectionLabel}>{title}</Text>
      <View style={styles.group}>
        {rows.map((row, i) => (
          <React.Fragment key={i}>
            {i > 0 && <View style={styles.separator} />}
            {row}
          </React.Fragment>
        ))}
      </View>
      {footer ? <Text style={styles.footer}>{footer}</Text> : null}
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

function NavRow({ label, value, onPress, busy }: { label: string; value?: string; onPress: () => void; busy?: boolean }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
    >
      <Text style={styles.rowLabel} numberOfLines={1}>
        {label}
      </Text>
      <View style={styles.rowEnd}>
        {value ? (
          <Text style={styles.rowValue} numberOfLines={1}>
            {value}
          </Text>
        ) : null}
        {busy ? <ActivityIndicator color={colors.textMuted} size="small" /> : <ChevronIcon color="#C4C4C7" />}
      </View>
    </Pressable>
  );
}

function InputRow({
  label,
  value,
  onChangeText,
  onEndEditing,
  keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  onEndEditing: () => void;
  keyboardType: KeyboardTypeOptions;
}) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, styles.inputLabel]}>{label}</Text>
      <TextInput
        style={styles.rowInput}
        value={value}
        onChangeText={onChangeText}
        onEndEditing={onEndEditing}
        keyboardType={keyboardType}
        returnKeyType="done"
        selectTextOnFocus
      />
    </View>
  );
}

function CapsuleButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable style={({ pressed }) => [styles.capsule, pressed && styles.pressedDim]} onPress={onPress}>
      <Text style={styles.capsuleText}>{label}</Text>
    </Pressable>
  );
}

function FeedbackRow({
  Icon,
  title,
  subtitle,
  onPress,
}: {
  Icon: BadgeIcon;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.feedbackRow, pressed && styles.rowPressed]}
      onPress={onPress}
      accessibilityRole="button"
    >
      <IconBadge Icon={Icon} size={32} />
      <View style={styles.feedbackText}>
        <Text style={styles.feedbackTitle}>{title}</Text>
        <Text style={styles.feedbackSubtitle}>{subtitle}</Text>
      </View>
      <ChevronIcon color="#C4C4C7" />
    </Pressable>
  );
}

function formatHourMinute(time: string): string {
  const [hourStr, minuteStr] = time.split(':');
  const hour = parseInt(hourStr, 10);
  const period = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 || 12;
  return `${hour12}:${minuteStr} ${period}`;
}

const styles = StyleSheet.create({
  pressedDim: { opacity: 0.6 },
  flex: { flex: 1, backgroundColor: colors.background },
  container: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.xl * 2 },
  title: {
    color: colors.text,
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: 0.2,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
    marginLeft: spacing.xs,
  },

  premiumCard: { borderRadius: 22, borderCurve: 'continuous', padding: 20, gap: 14 },
  premiumTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  logoRing: {
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    overflow: 'hidden',
  },
  premiumHeading: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  premiumName: { color: '#FFFFFF', fontSize: 21, fontWeight: '700', letterSpacing: -0.3 },
  pill: {
    backgroundColor: colors.accent,
    borderRadius: radius.full,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  pillFree: { backgroundColor: 'rgba(255,255,255,0.16)' },
  pillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  premiumText: { color: 'rgba(255,255,255,0.72)', fontSize: 15, lineHeight: 21 },
  upgradeButton: {
    height: 50,
    borderRadius: 25,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  upgradeButtonText: { color: colors.text, fontSize: 16, fontWeight: '600' },
  manageButton: {
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  manageButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  restoreLink: { alignSelf: 'center', paddingVertical: spacing.sm, marginTop: spacing.xs },
  restoreText: { color: colors.textMuted, fontSize: 14, fontWeight: '500' },

  sectionLabel: {
    color: colors.textMuted,
    fontSize: 13,
    textTransform: 'uppercase',
    letterSpacing: 0.2,
    marginTop: spacing.lg,
    marginBottom: 7,
    marginLeft: spacing.md,
  },
  group: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: SEPARATOR, marginLeft: spacing.md },
  footer: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 7,
    marginHorizontal: spacing.md,
  },
  row: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  rowPressed: { backgroundColor: '#E9E9EE' },
  rowLabel: { color: colors.text, fontSize: 16, flexShrink: 1 },
  rowEnd: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  rowValue: { color: colors.textMuted, fontSize: 16, fontVariant: ['tabular-nums'], flexShrink: 1 },
  inputLabel: { flex: 1 },
  rowInput: {
    color: colors.textMuted,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
    width: 96,
    paddingVertical: 4,
  },
  dangerText: { color: colors.danger, fontSize: 16 },

  timeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  timeChip: {
    borderRadius: radius.full,
    backgroundColor: colors.background,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  timeChipActive: { backgroundColor: colors.primary },
  timeChipText: { color: colors.text, fontSize: 14, fontWeight: '500', fontVariant: ['tabular-nums'] },
  timeChipTextActive: { color: '#FFFFFF' },

  feedbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  feedbackText: { flex: 1, gap: 2 },
  feedbackTitle: { color: colors.text, fontSize: 16 },
  feedbackSubtitle: { color: colors.textMuted, fontSize: 13 },

  keyInput: {
    height: 48,
    paddingHorizontal: spacing.md,
    color: colors.text,
    fontSize: 16,
  },
  capsule: {
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.md,
  },
  capsuleText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },

  creditsLink: { alignSelf: 'center', marginTop: spacing.xl, paddingVertical: spacing.xs },
  creditsLinkText: { color: colors.textMuted, fontSize: 12 },
});
