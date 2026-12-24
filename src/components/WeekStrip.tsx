import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../theme';

export interface WeekStripDay {
  date: string; // ISO yyyy-mm-dd
  dayLabel: string; // "Tue", "Wed", ...
  totalCalories: number;
  target: number;
  hasEntries: boolean;
}

interface Props {
  days: WeekStripDay[];
  selectedDate: string;
  onSelect: (date: string) => void;
}

export function WeekStrip({ days, selectedDate, onSelect }: Props) {
  return (
    <View style={styles.row}>
      {days.map((day) => {
        const selected = day.date === selectedDate;
        const isFuture = day.date > selectedDate;
        const logged = day.hasEntries && !selected;
        return (
          <Pressable
            key={day.date}
            onPress={() => onSelect(day.date)}
            style={styles.dayColumn}
            accessibilityLabel={`${day.dayLabel} ${Number(day.date.slice(-2))}${logged ? ', logged' : ''}`}
            accessibilityRole="button"
            accessibilityState={{ selected }}
          >
            <Text style={[styles.dayLabel, selected && styles.dayLabelSelected]}>
              {day.dayLabel}
            </Text>
            <View style={[styles.dateCircle, selected && styles.dateCircleSelected]}>
              <Text
                style={[
                  styles.dateNum,
                  (logged || !isFuture) && styles.dateNumPast,
                  selected && styles.dateNumSelected,
                ]}
              >
                {Number(day.date.slice(-2))}
              </Text>
            </View>
            {/* An orange dot marks days with food logged, like Calendar's event dots. */}
            <View style={[styles.loggedDot, day.hasEntries && styles.loggedDotOn]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dayColumn: {
    alignItems: 'center',
    gap: 6,
    paddingTop: spacing.xs,
    paddingHorizontal: 2,
  },
  dayLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '500',
  },
  dayLabelSelected: {
    color: colors.text,
    fontWeight: '600',
  },
  dateCircle: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateCircleSelected: {
    backgroundColor: colors.ink,
  },
  dateNum: {
    color: colors.textMuted,
    fontSize: 16,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  dateNumPast: {
    color: colors.text,
  },
  dateNumSelected: {
    color: colors.white,
    fontWeight: '600',
  },
  loggedDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    marginTop: -2,
    backgroundColor: 'transparent',
  },
  loggedDotOn: {
    backgroundColor: colors.accent,
  },
});
