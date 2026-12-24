import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { LogoGlyph } from './FlameLogo';
import { useApp } from '../context/AppContext';
import { colors, radius, spacing } from '../theme';

interface Props {
  consumed: number;
  target: number;
  goalLabel: string;
  showEaten: boolean;
  onToggle: () => void;
}

const RING_SIZE = 96;
const STROKE_WIDTH = 10;
const RADIUS = (RING_SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function CalorieSummary({ consumed, target, goalLabel, showEaten, onToggle }: Props) {
  const { t } = useApp();
  const over = consumed > target;
  const remainingOrOver = over ? consumed - target : Math.max(0, target - consumed);
  const bigNumber = showEaten ? consumed : remainingOrOver;
  const caption = showEaten ? t.calorieSummary.eaten : over ? t.calorieSummary.over : t.calorieSummary.left;
  const percent = target > 0 ? Math.min(1, consumed / target) : 0;
  const dashOffset = CIRCUMFERENCE * (1 - percent);

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityLabel={`${bigNumber.toLocaleString()} calories ${caption}`}
      accessibilityHint="Double tap to toggle between calories eaten and calories left"
    >
      <View style={styles.left}>
        <Text style={styles.caption}>{caption}</Text>
        <Text style={[styles.bigNumber, over && !showEaten && styles.overNumber]}>
          {bigNumber.toLocaleString()}
        </Text>
        <Text style={styles.goal} numberOfLines={1}>
          {goalLabel} · {target.toLocaleString()} kcal
        </Text>
      </View>
      <View style={styles.ringWrap}>
        <Svg width={RING_SIZE} height={RING_SIZE}>
          <Circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RADIUS}
            stroke={colors.surfaceAlt}
            strokeWidth={STROKE_WIDTH}
            fill="none"
          />
          {percent > 0 && (
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RADIUS}
              stroke={over ? colors.danger : colors.accent}
              strokeWidth={STROKE_WIDTH}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              fill="none"
              rotation={-90}
              originX={RING_SIZE / 2}
              originY={RING_SIZE / 2}
            />
          )}
        </Svg>
        <View style={styles.ringCenter}>
          <LogoGlyph size={20} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    paddingVertical: 20,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  pressed: { opacity: 0.8 },
  left: {
    flex: 1,
  },
  caption: {
    color: colors.textMuted,
    fontSize: 15,
    fontWeight: '600',
  },
  bigNumber: {
    color: colors.text,
    fontSize: 44,
    fontWeight: '700',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  overNumber: { color: colors.danger },
  goal: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 2,
  },
  ringWrap: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
