import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { ProteinGrade, proteinGrade } from '../lib/healthScore';
import { colors, radius, spacing } from '../theme';

const GRADES: ProteinGrade[] = ['a', 'b', 'c', 'd', 'e'];

const GRADE_COLORS: Record<ProteinGrade, string> = {
  a: '#038141',
  b: '#85BB2F',
  c: '#F2B705',
  d: '#EE8100',
  e: '#E63E11',
};

// Text in the grade's colour needs to be darker than the colour itself to be readable.
const LABEL_COLORS: Record<ProteinGrade, string> = {
  a: '#1E8E5A',
  b: '#4E8A1B',
  c: '#B07F00',
  d: '#E07A00',
  e: '#E5484D',
};

// How much protein the product gives for its calories, graded A to E.
export function ProteinScoreCard({ per100kcal }: { per100kcal: number }) {
  const { t } = useApp();
  const h = t.healthScore;
  const grade = proteinGrade(per100kcal);
  const amount = per100kcal.toLocaleString(undefined, { maximumFractionDigits: per100kcal < 10 ? 1 : 0 });

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{h.proteinScore}</Text>
      <View style={styles.row}>
        <Text style={[styles.band, { color: LABEL_COLORS[grade] }]} numberOfLines={2}>
          {h.proteinBands[grade]}
        </Text>
        <View style={styles.scale}>
          {GRADES.map((g) => {
            const on = g === grade;
            return (
              <View
                key={g}
                style={[styles.step, on ? [styles.stepOn, { backgroundColor: GRADE_COLORS[g] }] : { backgroundColor: GRADE_COLORS[g] + '40' }]}
              >
                <Text style={[styles.stepText, on && styles.stepTextOn]}>{g.toUpperCase()}</Text>
              </View>
            );
          })}
        </View>
      </View>
      <Text style={styles.detail}>{h.proteinPer100kcal.replace('{n}', amount)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  title: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1.2,
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  band: { flex: 1, fontSize: 22, fontWeight: '700' },
  detail: { fontSize: 14, color: colors.textMuted, fontWeight: '500' },
  scale: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  step: { width: 24, height: 30, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  stepOn: { width: 38, height: 44, borderRadius: 10 },
  stepText: { fontSize: 13, fontWeight: '700', color: 'rgba(255,255,255,0.9)' },
  stepTextOn: { fontSize: 22, color: colors.white },
});
