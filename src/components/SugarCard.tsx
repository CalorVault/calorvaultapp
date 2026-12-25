import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useApp } from '../context/AppContext';
import { ProductHealth, SugarAmount } from '../lib/healthScore';
import { colors, radius, spacing } from '../theme';

// A level teaspoon of sugar weighs about 4 g, the figure health services use.
const GRAMS_PER_TEASPOON = 4;
const MAX_CUBES = 30;
// Cubes sit in rows of five, like a box of sugar cubes.
const CUBE = 40;
const CUBE_GAP = 8;
const PER_ROW = 5;

type Level = NonNullable<ProductHealth['sugarLevel']> | 'unknown';

const TONES: Record<Level, { panel: string; fg: string }> = {
  low: { panel: '#E6F4EC', fg: '#1E8E5A' },
  moderate: { panel: '#FFF1DF', fg: '#E07A00' },
  high: { panel: '#FDECEC', fg: '#E5484D' },
  unknown: { panel: '#F1F2F4', fg: colors.text },
};

// One sugar cube; `half` draws a cube half as tall, for half a teaspoon.
function Cube({ half = false }: { half?: boolean }) {
  // Half a cube sits on the same baseline as a whole one.
  const top = half ? 7.25 : 2.5;
  const mid = top + 4.75;
  const low = top + 9.5;
  return (
    <Svg width={CUBE} height={CUBE} viewBox="0 0 24 24">
      <Path d={`M12 ${top} 21.5 ${mid} 12 ${low} 2.5 ${mid}Z`} fill="#FFFFFF" />
      <Path d={`M2.5 ${mid} 12 ${low} 12 21.5 2.5 16.75Z`} fill="#EFEFF3" />
      <Path d={`M21.5 ${mid} 12 ${low} 12 21.5 21.5 16.75Z`} fill="#DADAE1" />
      <Path
        d={`M12 ${top} 21.5 ${mid} 21.5 16.75 12 21.5 2.5 16.75 2.5 ${mid}ZM2.5 ${mid} 12 ${low} 21.5 ${mid}M12 ${low} 12 21.5`}
        stroke="#B7B7C1"
        strokeWidth={0.8}
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

function formatTeaspoons(n: number): string {
  const whole = Math.floor(n);
  return n % 1 ? `${whole}½` : String(whole);
}

// Which word for "teaspoons" a number takes. Polish, Russian and Ukrainian use
// one form for 2-4 and another for 5 or more; Romanian adds "de" from 20; in
// French, Portuguese, Dutch and Romanian 1½ is still singular.
function teaspoonForm(n: number, language: string): 'one' | 'few' | 'many' {
  const whole = Math.floor(n);
  const half = n !== whole;
  const ten = whole % 10;
  const hundred = whole % 100;
  const fewNumber = ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14);
  switch (language) {
    case 'pl':
      return n === 1 ? 'one' : half || fewNumber ? 'few' : 'many';
    case 'ru':
    case 'uk':
      if (ten === 1 && hundred !== 11) return half ? 'few' : 'one';
      return fewNumber ? 'few' : 'many';
    case 'ro':
      if (n < 2) return 'one';
      return whole >= 20 && (hundred === 0 || hundred >= 20) ? 'many' : 'few';
    case 'fr':
    case 'pt':
    case 'nl':
      return n < 2 ? 'one' : 'many';
    default:
      return n === 1 ? 'one' : 'many';
  }
}

// The pack's sugar as teaspoons, drawn as sugar cubes: easy to picture.
export function SugarCard({ sugar, level }: { sugar: SugarAmount; level?: ProductHealth['sugarLevel'] }) {
  const { t, language } = useApp();
  const h = t.healthScore;
  const tone = TONES[level ?? 'unknown'];

  // Rounded to the nearest half teaspoon.
  const teaspoons = Math.round((sugar.grams / GRAMS_PER_TEASPOON) * 2) / 2;
  const cubes = Math.min(teaspoons, MAX_CUBES);

  let headline: React.ReactNode;
  if (teaspoons >= 1) {
    const form = teaspoonForm(teaspoons, language);
    const template = form === 'one' ? h.teaspoonOne : form === 'few' ? h.teaspoonsFew : h.teaspoonsMany;
    const [before, after = ''] = template.split('{n}');
    headline = (
      <>
        {before}
        <Text style={styles.number}>{formatTeaspoons(teaspoons)}</Text>
        {after}
      </>
    );
  } else {
    headline = sugar.grams === 0 ? h.noSugar : h.lessThanTeaspoon;
  }

  // "1 portion (330 ml)" reads better as just "330 ml", and "55.0g" as "55 g".
  const amount = sugar.serving
    ? (/\(([^)]+)\)/.exec(sugar.serving)?.[1] ?? sugar.serving)
        .replace(/(\d)[.,]0+(?!\d)/g, '$1')
        .replace(/(\d)\s*(g|ml|cl|kg|l|oz)\b/gi, '$1 $2')
    : '';
  const basis =
    sugar.per === 'serving'
      ? amount
        ? h.perServingAmount.replace('{amount}', amount)
        : h.perServing
      : sugar.per === '100ml'
        ? h.per100ml
        : h.per100g;
  const grams = sugar.grams.toLocaleString(undefined, { maximumFractionDigits: sugar.grams < 10 ? 1 : 0 });

  return (
    <View style={styles.card}>
      <View style={[styles.panel, { backgroundColor: tone.panel }]}>
        <View style={styles.headRow}>
          <Text style={styles.title}>{h.sugar}</Text>
          <Text style={styles.grams}>{h.sugarGrams.replace('{n}', grams)}</Text>
        </View>
        <Text style={[styles.headline, { color: tone.fg }]}>{headline}</Text>
        <Text style={styles.basis}>{basis}</Text>
        {cubes >= 1 && (
          <View style={styles.cubes}>
            {Array.from({ length: Math.floor(cubes) }, (_, i) => (
              <Cube key={i} />
            ))}
            {cubes % 1 ? <Cube half /> : null}
          </View>
        )}
      </View>
      <Text style={styles.note}>{h.teaspoonNote}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  panel: { borderRadius: radius.lg, padding: spacing.lg, gap: 2 },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1.2,
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  grams: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  headline: { fontSize: 22, fontWeight: '700', marginTop: 4 },
  number: { fontSize: 40, fontWeight: '700' },
  basis: { fontSize: 14, color: colors.textMuted, fontWeight: '500' },
  cubes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: CUBE_GAP,
    width: PER_ROW * CUBE + (PER_ROW - 1) * CUBE_GAP,
    marginTop: spacing.md,
  },
  note: { fontSize: 12, color: colors.textMuted, textAlign: 'center' },
});
