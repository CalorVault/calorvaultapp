import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { CarbsIcon, FatIcon, ProteinIcon } from './NutritionIcons';
import { useApp } from '../context/AppContext';
import { colors, radius, spacing } from '../theme';

const RING_SIZE = 64;
const STROKE_WIDTH = 7;
const RADIUS = (RING_SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

interface MacroCardProps {
  label: string;
  consumed: number;
  target: number;
  color: string;
  Icon: React.ComponentType<{ size?: number; color: string }>;
  showEaten: boolean;
  onToggle: () => void;
}

// One macro in its own card: a ring that fills up as the day's target is
// eaten, like the calories ring above it, with the food icon in the middle.
function MacroCard({ label, consumed, target, color, Icon, showEaten, onToggle }: MacroCardProps) {
  const { t } = useApp();
  const over = consumed > target;
  const remainingOrOver = over ? consumed - target : Math.max(0, target - consumed);
  const amount = showEaten ? consumed : remainingOrOver;
  const suffix = showEaten ? t.macroBars.eaten : over ? t.macroBars.over : t.macroBars.left;
  const percent = target > 0 ? Math.min(1, consumed / target) : 0;
  const ringColor = over ? colors.danger : color;
  const middle = RING_SIZE / 2;

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${amount} grams ${suffix}`}
      accessibilityHint="Double tap to toggle between grams eaten and grams left"
    >
      <View style={styles.ringWrap}>
        <Svg width={RING_SIZE} height={RING_SIZE}>
          <Circle cx={middle} cy={middle} r={RADIUS} stroke={colors.surfaceAlt} strokeWidth={STROKE_WIDTH} fill="none" />
          {percent > 0 && (
            <Circle
              cx={middle}
              cy={middle}
              r={RADIUS}
              stroke={ringColor}
              strokeWidth={STROKE_WIDTH}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - percent)}
              fill="none"
              rotation={-90}
              originX={middle}
              originY={middle}
            />
          )}
        </Svg>
        <View style={styles.ringCenter}>
          <Icon size={26} color={ringColor} />
        </View>
      </View>
      <Text style={[styles.amount, over && !showEaten && styles.overAmount]}>
        {amount}
        <Text style={styles.unit}> g</Text>
      </Text>
      <Text style={styles.label} numberOfLines={2}>
        {label} <Text style={styles.suffix}>{suffix}</Text>
      </Text>
    </Pressable>
  );
}

interface Props {
  protein: { consumed: number; target: number };
  carbs: { consumed: number; target: number };
  fat: { consumed: number; target: number };
  showEaten: boolean;
  onToggle: () => void;
}

// Carbs, fat and protein in three cards. Tap any of them to switch between
// grams left and grams eaten (the calories card switches with them).
export function MacroBars({ protein, carbs, fat, showEaten, onToggle }: Props) {
  const { t } = useApp();
  return (
    <View style={styles.row}>
      <MacroCard
        label={t.onboarding.carbs}
        color={colors.carbs}
        Icon={CarbsIcon}
        showEaten={showEaten}
        onToggle={onToggle}
        {...carbs}
      />
      <MacroCard
        label={t.onboarding.fat}
        color={colors.fat}
        Icon={FatIcon}
        showEaten={showEaten}
        onToggle={onToggle}
        {...fat}
      />
      <MacroCard
        label={t.onboarding.protein}
        color={colors.protein}
        Icon={ProteinIcon}
        showEaten={showEaten}
        onToggle={onToggle}
        {...protein}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm + 4,
  },
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
  },
  pressed: { opacity: 0.8 },
  ringWrap: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  amount: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  overAmount: { color: colors.danger },
  unit: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textMuted,
  },
  label: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
    marginTop: 2,
  },
  suffix: {
    color: colors.text,
    fontWeight: '600',
  },
});
