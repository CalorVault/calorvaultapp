import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { LogoScanFrame } from '../components/FlameLogo';
import { Glow } from '../components/Glow';
import { useApp } from '../context/AppContext';
import { track } from '../lib/analytics';
import { usePremiumOffer } from '../lib/usePremiumOffer';
import { colors, radius, spacing } from '../theme';
import { PaywallView } from './PaywallScreen';

// Setup starts loading the offer early, so this is normally instant; on a slow
// connection, give the App Store a little longer before showing the plans.
const WAIT_MS = 6000;
const DAY_MS = 24 * 60 * 60 * 1000;

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
}

// Shown once, right after setup: an invitation to try Premium free (when this
// person can still get the free trial), then the plans. Both can be skipped.
export function PremiumOfferScreen({ onDone }: { onDone: () => void }) {
  const { t, language, isPremium } = useApp();
  const f = t.onboardingFlow;
  const { ready, trialDays, displayPrice } = usePremiumOffer();
  const [stage, setStage] = useState<'wait' | 'try' | 'plans'>('wait');
  const [waited, setWaited] = useState(false);
  const days = trialDays('yearly');

  useEffect(() => {
    if (isPremium) onDone();
  }, [isPremium, onDone]);

  // Give the App Store a moment to answer; without an answer, go to the plans.
  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (stage !== 'wait') return;
    if (ready && days > 0) {
      track('trial_offer_viewed', { days });
      setStage('try');
    } else if (ready || waited) {
      // Counts how often the free-trial page is skipped, and why.
      track('trial_offer_skipped', { reason: ready ? 'no_trial' : 'store_slow' });
      setStage('plans');
    }
  }, [stage, ready, waited, days]);

  if (stage === 'wait') {
    return (
      <SafeAreaView style={[styles.safe, styles.center]}>
        <ActivityIndicator color={colors.textMuted} />
      </SafeAreaView>
    );
  }

  if (stage === 'plans') {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <PaywallView onClose={onDone} showClose />
      </SafeAreaView>
    );
  }

  const format = (date: Date) => date.toLocaleDateString(language, { day: 'numeric', month: 'long' });
  const end = new Date(Date.now() + days * DAY_MS);
  const cancelBy = new Date(end.getTime() - DAY_MS);
  const rows = [
    { title: f.tryToday, text: f.tryTodayText, icon: <UnlockIcon /> },
    { title: format(cancelBy), text: f.tryCancelText, icon: <BellIcon /> },
    {
      title: format(end),
      text: fill(f.tryEndText, { price: displayPrice('yearly'), per: t.paywall.perYear }),
      icon: <StarIcon />,
    },
  ];

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.brand}>
          <Glow size={80} strength={0.2}>
            <LogoScanFrame size={80} />
          </Glow>
          <View style={styles.pill}>
            <Text style={styles.pillText}>PREMIUM</Text>
          </View>
        </View>
        {/* On iPhone, keep a single word from sitting alone on the last line. */}
        <Text style={styles.title} lineBreakStrategyIOS="push-out">
          {f.tryTitle}
        </Text>
        <Text style={styles.subtitle}>{fill(f.trySubtitle, { days })}</Text>

        <View style={styles.timeline}>
          {rows.map((row, i) => (
            <View key={i} style={styles.row}>
              <View style={styles.rail}>
                <View style={[styles.dot, i === 0 && styles.dotFirst]}>{row.icon}</View>
                {i < rows.length - 1 && <View style={[styles.line, i === 0 && styles.lineFirst]} />}
              </View>
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{row.title}</Text>
                <Text style={styles.rowBody}>{row.text}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <View style={styles.noPayment}>
          <Tick />
          <Text style={styles.noPaymentText}>{f.tryNoPayment}</Text>
        </View>
        <Pressable
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          onPress={() => {
            track('trial_offer_tapped');
            setStage('plans');
          }}
        >
          <Text style={styles.buttonText}>{f.tryButton}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function UnlockIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Path
        d="M7 11V8a5 5 0 0 1 9.6-2M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z"
        stroke={colors.white}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function BellIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16zM10 20.5a2 2 0 0 0 4 0"
        stroke={colors.white}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function StarIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path
        d="M12 2.8l2.8 5.7 6.3.9-4.6 4.4 1.1 6.2L12 17l-5.6 3 1.1-6.2L2.9 9.4l6.3-.9L12 2.8z"
        fill={colors.white}
      />
    </Svg>
  );
}

function Tick() {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <Path d="M5 12.5L10 17.5L19 7" stroke={colors.accent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  center: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  body: { flexGrow: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.xl, paddingBottom: spacing.lg },
  brand: { alignItems: 'center', gap: 14, marginBottom: spacing.lg },
  pill: {
    backgroundColor: colors.accentMuted,
    borderRadius: radius.full,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  pillText: { color: colors.accentDark, fontSize: 12, fontWeight: '600', letterSpacing: 1.5 },
  title: {
    color: colors.text,
    fontSize: 30,
    fontWeight: '700',
    lineHeight: 36,
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  subtitle: { color: colors.textMuted, fontSize: 17, lineHeight: 23, textAlign: 'center', marginTop: spacing.sm },
  timeline: { marginTop: 36, paddingHorizontal: spacing.xs },
  row: { flexDirection: 'row', gap: 16 },
  rail: { alignItems: 'center', width: 40 },
  dot: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotFirst: { backgroundColor: colors.accent },
  line: { width: 3, flex: 1, minHeight: 20, borderRadius: 2, backgroundColor: '#E5E5EA', marginVertical: 6 },
  lineFirst: { backgroundColor: colors.accent },
  rowText: { flex: 1, paddingBottom: 26, paddingTop: 8 },
  rowTitle: { fontSize: 17, fontWeight: '600', color: colors.text, letterSpacing: -0.2 },
  rowBody: { fontSize: 15, color: colors.textMuted, marginTop: 3, lineHeight: 21 },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md, gap: 12 },
  noPayment: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  noPaymentText: { fontSize: 15, fontWeight: '600', color: colors.text },
  button: {
    backgroundColor: colors.ink,
    borderRadius: 28,
    borderCurve: 'continuous',
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: colors.white, fontSize: 17, fontWeight: '600' },
});
