import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { Alternative, ALTERNATIVE_MIN_SCORE, findAlternatives } from '../lib/alternatives';
import { ProductInfo } from '../lib/barcodeApi';
import { healthBand } from '../lib/healthScore';
import { colors, radius, spacing } from '../theme';

const GOOD_GREEN = '#1E8E5A';
const BAND_BG = { excellent: '#E6F4EC', good: '#EEF6E3' } as const;
// Two cards and part of a third fit on a phone, which shows the row slides.
const CARD_WIDTH = 132;
const CARD_GAP = 12;
const PLACEHOLDER_CARDS = 3;

// Better-scoring products like the one scanned, in a row you slide sideways.
// Tapping one opens its own product check. Hidden when there's nothing better.
export function HealthierAlternatives({
  product,
  score,
  onOpen,
}: {
  product: ProductInfo;
  score: number | null;
  onOpen: (code: string) => Promise<void>;
}) {
  const { t, language } = useApp();
  const h = t.healthScore;
  const wanted = score !== null && score < ALTERNATIVE_MIN_SCORE;
  // null while searching.
  const [items, setItems] = useState<Alternative[] | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!wanted) return;
    let current = true;
    setItems(null);
    findAlternatives(product, score, language)
      .then((found) => current && setItems(found))
      .catch(() => current && setItems([]));
    return () => {
      current = false;
    };
  }, [product, score, language, wanted]);

  if (!wanted || (items && items.length === 0)) return null;

  async function open(code: string) {
    setOpening(code);
    try {
      await onOpen(code);
    } finally {
      if (mounted.current) setOpening(null);
    }
  }

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={styles.title}>{h.alternatives}</Text>
        <Text style={styles.hint}>{items === null ? h.alternativesLoading : h.alternativesHint}</Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={CARD_WIDTH + CARD_GAP}
        scrollEnabled={items !== null}
        contentContainerStyle={styles.row}
      >
        {items === null
          ? Array.from({ length: PLACEHOLDER_CARDS }, (_, i) => <PlaceholderCard key={i} />)
          : items.map((alt) => {
              const band = healthBand(alt.score) === 'excellent' ? 'excellent' : 'good';
              return (
                <Pressable
                  key={alt.code}
                  style={({ pressed }) => [styles.altCard, pressed && styles.pressed]}
                  onPress={() => open(alt.code)}
                  disabled={opening !== null}
                  accessibilityRole="button"
                  accessibilityLabel={`${alt.name}, ${alt.brand ?? ''}, ${alt.score}/100 ${h.bands[band]}`}
                >
                  <View style={styles.imageWrap}>
                    {alt.imageUrl ? (
                      <Image source={{ uri: alt.imageUrl }} style={styles.image} resizeMode="contain" />
                    ) : null}
                  </View>
                  <View style={styles.body}>
                    <Text style={styles.name} numberOfLines={2}>
                      {alt.name}
                    </Text>
                    {alt.brand ? (
                      <Text style={styles.brand} numberOfLines={1}>
                        {alt.brand}
                      </Text>
                    ) : null}
                    <View style={[styles.scorePill, { backgroundColor: BAND_BG[band] }]}>
                      <Text style={styles.scoreNumber}>{alt.score}</Text>
                      <Text style={styles.scoreBand}>{h.bands[band]}</Text>
                    </View>
                  </View>
                  {opening === alt.code ? (
                    <View style={styles.openingCover}>
                      <ActivityIndicator color={colors.accent} />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
      </ScrollView>
    </View>
  );
}

// Grey stand-in with the same shape as a product card, shown while searching.
function PlaceholderCard() {
  return (
    <View style={styles.altCard}>
      <View style={[styles.imageWrap, styles.placeholderImage]} />
      <View style={styles.body}>
        <View style={[styles.placeholderBlock, styles.placeholderName]} />
        <View style={[styles.placeholderBlock, styles.placeholderBrand]} />
        <View style={[styles.placeholderBlock, styles.placeholderPill]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    paddingVertical: spacing.lg,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  header: { gap: 2, paddingHorizontal: spacing.lg },
  title: { fontSize: 17, fontWeight: '600', color: colors.text },
  hint: { fontSize: 13, color: colors.textMuted },
  row: { paddingHorizontal: spacing.lg, gap: CARD_GAP },
  altCard: {
    width: CARD_WIDTH,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    overflow: 'hidden',
  },
  pressed: { opacity: 0.6 },
  imageWrap: {
    height: 104,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  image: { width: 92, height: 92 },
  body: { flexGrow: 1, padding: 10, gap: 4 },
  name: { fontSize: 14, lineHeight: 18, minHeight: 36, fontWeight: '600', color: colors.text },
  brand: { fontSize: 12, lineHeight: 16, fontWeight: '600', color: colors.textMuted },
  scorePill: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    alignSelf: 'flex-start',
    marginTop: 'auto',
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  scoreNumber: { fontSize: 15, fontWeight: '600', color: GOOD_GREEN },
  scoreBand: { fontSize: 11, fontWeight: '600', color: GOOD_GREEN },
  openingCover: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(255,255,255,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderImage: { backgroundColor: colors.surfaceAlt },
  placeholderBlock: { backgroundColor: colors.surfaceAlt, borderRadius: 6 },
  placeholderName: { height: 36 },
  placeholderBrand: { height: 16, width: '60%' },
  placeholderPill: { height: 25, width: 70, marginTop: 'auto', borderRadius: radius.full },
});
