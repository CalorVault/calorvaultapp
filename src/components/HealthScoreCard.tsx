import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useApp } from '../context/AppContext';
import { HealthBand, healthBand, HealthReason, NutriGrade, ProductHealth } from '../lib/healthScore';
import { colors, radius, spacing } from '../theme';

type Tone = 'good' | 'ok' | 'bad' | 'unknown';

const TONES: Record<Tone, { bg: string; fg: string }> = {
  good: { bg: '#E6F4EC', fg: '#1E8E5A' },
  ok: { bg: '#FFF1DF', fg: '#E07A00' },
  bad: { bg: '#FDECEC', fg: '#E5484D' },
  unknown: { bg: '#F1F2F4', fg: colors.textMuted },
};

const BAND_TONE: Record<HealthBand, Tone> = { excellent: 'good', good: 'good', poor: 'ok', bad: 'bad' };
const BAND_PANEL: Record<HealthBand, string> = {
  excellent: '#E6F4EC',
  good: '#EEF6E3',
  poor: '#FFF1DF',
  bad: '#FDECEC',
};

const GRADE_COLORS: Record<NutriGrade, string> = {
  a: '#038141',
  b: '#85BB2F',
  c: '#F2B705',
  d: '#EE8100',
  e: '#E63E11',
};

// Shown as badges instead, so they aren't repeated as chips.
const BADGE_REASONS: HealthReason[] = ['ultraProcessed', 'highSugar', 'lowSugar', 'noAdditives'];

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
}

function ProcessingIcon({ color }: { color: string }) {
  return (
    <Svg width={30} height={30} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 20V11L8 14V11L13 14V8H16V5H19V20H3Z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Path d="M7 17H9M11.5 17H13.5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

function FlaskIcon({ color }: { color: string }) {
  return (
    <Svg width={30} height={30} viewBox="0 0 24 24" fill="none">
      <Path
        d="M9 3H15M10 3V9L4.8 18.2C4.2 19.4 5 20.8 6.4 20.8H17.6C19 20.8 19.8 19.4 19.2 18.2L14 9V3"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx={10.5} cy={16} r={1.2} fill={color} />
      <Circle cx={14} cy={14} r={0.9} fill={color} />
    </Svg>
  );
}

function SugarIcon({ color }: { color: string }) {
  return (
    <Svg width={30} height={30} viewBox="0 0 24 24" fill="none">
      <Rect x={3} y={12.5} width={8} height={8} rx={1.5} stroke={color} strokeWidth={1.8} />
      <Rect x={13} y={12.5} width={8} height={8} rx={1.5} stroke={color} strokeWidth={1.8} />
      <Rect x={8} y={3.5} width={8} height={8} rx={1.5} stroke={color} strokeWidth={1.8} />
    </Svg>
  );
}

function Badge({ tone, label, Icon }: { tone: Tone; label: string; Icon: typeof FlaskIcon }) {
  const { bg, fg } = TONES[tone];
  return (
    <View style={styles.badge}>
      <View style={[styles.badgeCircle, { backgroundColor: bg }]}>
        <Icon color={fg} />
      </View>
      <Text style={[styles.badgeLabel, tone === 'unknown' && styles.badgeLabelMuted]} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

// The score out of 100, then three quick badges: how processed it is, its
// additives and its sugar, plus any other notes such as "High fat".
export function HealthScoreCard({ health }: { health: ProductHealth }) {
  const { t } = useApp();
  const h = t.healthScore;
  const band = health.score === null ? null : healthBand(health.score);
  const scoreColor = band ? TONES[BAND_TONE[band]].fg : colors.textMuted;

  const nova = health.nova;
  const processingTone: Tone = !nova ? 'unknown' : nova <= 2 ? 'good' : nova === 3 ? 'ok' : 'bad';
  const processingLabel = nova ? h.nova[`nova${nova}`] : h.processing;

  const count = health.additives?.length;
  const additivesTone: Tone =
    count === undefined ? 'unknown' : count === 0 ? 'good' : count <= 2 ? 'ok' : 'bad';
  const additivesLabel =
    count === undefined
      ? h.additives
      : count === 0
        ? h.reasons.noAdditives
        : count === 1
          ? h.additiveOne
          : fill(h.additivesMany, { n: count });

  const sugar = health.sugarLevel;
  const sugarTone: Tone = !sugar ? 'unknown' : sugar === 'low' ? 'good' : sugar === 'moderate' ? 'ok' : 'bad';
  const sugarLabel = !sugar
    ? h.sugar
    : sugar === 'low'
      ? h.reasons.lowSugar
      : sugar === 'moderate'
        ? h.mediumSugar
        : h.reasons.highSugar;

  const chips = health.reasons.filter((r) => !BADGE_REASONS.includes(r.key));

  return (
    <View style={styles.card}>
      <View style={[styles.panel, { backgroundColor: band ? BAND_PANEL[band] : TONES.unknown.bg }]}>
        <View style={styles.panelMain}>
          <Text style={styles.title}>{h.title}</Text>
          <View style={styles.scoreRow}>
            <Text style={[styles.scoreValue, { color: scoreColor }]}>{health.score ?? '?'}</Text>
            <Text style={[styles.scoreOutOf, { color: scoreColor }]}>/100</Text>
          </View>
          {band ? (
            <Text style={[styles.band, { color: scoreColor }]}>{h.bands[band]}</Text>
          ) : (
            <Text style={styles.noData}>{h.notEnoughData}</Text>
          )}
        </View>
        {health.nutriGrade && (
          <View style={styles.nutri}>
            <View style={[styles.gradePill, { backgroundColor: GRADE_COLORS[health.nutriGrade] }]}>
              <Text style={styles.gradeText}>{health.nutriGrade.toUpperCase()}</Text>
            </View>
            <Text style={styles.nutriLabel}>{h.nutriScore}</Text>
          </View>
        )}
      </View>

      <View style={styles.badges}>
        <Badge tone={processingTone} label={processingLabel} Icon={ProcessingIcon} />
        <Badge tone={additivesTone} label={additivesLabel} Icon={FlaskIcon} />
        <Badge tone={sugarTone} label={sugarLabel} Icon={SugarIcon} />
      </View>

      {chips.length > 0 && (
        <View style={styles.chips}>
          {chips.map((r) => (
            <View key={r.key} style={[styles.chip, { backgroundColor: TONES[r.good ? 'good' : 'bad'].bg }]}>
              <View style={[styles.dot, { backgroundColor: TONES[r.good ? 'good' : 'bad'].fg }]} />
              <Text style={styles.chipText}>{h.reasons[r.key]}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  panel: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  panelMain: { flex: 1 },
  title: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  scoreRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 2 },
  scoreValue: { fontSize: 52, fontWeight: '800', lineHeight: 56 },
  scoreOutOf: { fontSize: 22, fontWeight: '800', marginBottom: 7, marginLeft: 2 },
  band: { fontSize: 18, fontWeight: '800' },
  noData: { fontSize: 14, color: colors.text, fontWeight: '600', marginTop: 4 },
  nutri: { alignItems: 'center', gap: 4 },
  gradePill: { borderRadius: 10, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  gradeText: { color: colors.white, fontSize: 22, fontWeight: '800' },
  nutriLabel: { fontSize: 11, fontWeight: '700', color: colors.textMuted },
  badges: { flexDirection: 'row', justifyContent: 'space-around' },
  badge: { width: 96, alignItems: 'center', gap: 8 },
  badgeCircle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  badgeLabel: { fontSize: 13, fontWeight: '700', color: colors.text, textAlign: 'center' },
  badgeLabelMuted: { color: colors.textMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { fontSize: 12, fontWeight: '700', color: colors.text },
});
