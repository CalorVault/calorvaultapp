import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { colors, radius, spacing } from '../theme';

interface MacroColumnProps {
  label: string;
  consumed: number;
  target: number;
  color: string;
  showEaten: boolean;
}

function MacroColumn({ label, consumed, target, color, showEaten }: MacroColumnProps) {
  const { t } = useApp();
  const over = consumed > target;
  const remainingOrOver = over ? consumed - target : Math.max(0, target - consumed);
  const amount = showEaten ? consumed : remainingOrOver;
  const suffix = showEaten ? t.macroBars.eaten : over ? t.macroBars.over : t.macroBars.left;
  const filled = target > 0 ? Math.min(1, consumed / target) : 0;

  return (
    <View
      style={styles.column}
      accessible
      accessibilityLabel={`${label}, ${amount} grams ${suffix}`}
    >
      <View style={styles.labelRow}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text style={styles.label} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text style={[styles.amount, over && !showEaten && styles.overAmount]}>
        {amount}
        <Text style={styles.unit}> g</Text>
      </Text>
      <Text style={styles.suffix}>{suffix}</Text>
      <View style={styles.track}>
        <View
          style={[styles.fill, { width: `${filled * 100}%`, backgroundColor: over ? colors.danger : color }]}
        />
      </View>
    </View>
  );
}

interface Props {
  protein: { consumed: number; target: number };
  carbs: { consumed: number; target: number };
  fat: { consumed: number; target: number };
  showEaten: boolean;
  onToggle: () => void;
}

// Carbs, fat and protein side by side in one card, each with a thin bar
// showing how much of the day's target is eaten. Tap to switch left/eaten.
export function MacroBars({ protein, carbs, fat, showEaten, onToggle }: Props) {
  const { t } = useApp();
  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityHint="Double tap to toggle between grams eaten and grams left"
    >
      <MacroColumn label={t.onboarding.carbs} color={colors.carbs} showEaten={showEaten} {...carbs} />
      <MacroColumn label={t.onboarding.fat} color={colors.fat} showEaten={showEaten} {...fat} />
      <MacroColumn label={t.onboarding.protein} color={colors.protein} showEaten={showEaten} {...protein} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.sm + 4,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    paddingVertical: spacing.md,
    paddingHorizontal: 20,
  },
  pressed: { opacity: 0.8 },
  column: {
    flex: 1,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  label: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  amount: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginTop: 6,
  },
  overAmount: { color: colors.danger },
  unit: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textMuted,
  },
  suffix: {
    color: colors.textMuted,
    fontSize: 12,
  },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.surfaceAlt,
    marginTop: 10,
    overflow: 'hidden',
  },
  fill: {
    height: 4,
    borderRadius: 2,
  },
});
