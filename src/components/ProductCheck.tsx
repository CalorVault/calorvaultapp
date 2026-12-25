import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { additiveName } from '../lib/additives';
import { BarcodeResult } from '../lib/barcodeApi';
import { colors, radius, spacing } from '../theme';
import { HealthierAlternatives } from './HealthierAlternatives';
import { HealthScoreCard } from './HealthScoreCard';
import { ProteinScoreCard } from './ProteinScoreCard';
import { SugarCard } from './SugarCard';

// Long ingredient lists start folded to about six lines.
const FOLD_AT_CHARS = 220;

// What a barcode scan shows: the product, its Health Score, healthier
// alternatives when it scores low, its additives and what's in it.
export function ProductCheck({
  result,
  onScanAnother,
  onOpenProduct,
  onBack,
}: {
  result: BarcodeResult;
  onScanAnother: () => void;
  /** Opens another product's check, e.g. a tapped alternative. */
  onOpenProduct?: (code: string) => Promise<void>;
  /** Shown after opening an alternative, to return to the product before. */
  onBack?: () => void;
}) {
  const { t, language } = useApp();
  const h = t.healthScore;
  const { product, health } = result;
  const [expanded, setExpanded] = useState(false);

  const ingredients =
    product.ingredients[language] ?? product.ingredients.en ?? Object.values(product.ingredients)[0];
  const foldable = !!ingredients && ingredients.length > FOLD_AT_CHARS;
  // Open Food Facts marks allergens as _milk_: show those in bold.
  const parts = ingredients ? ingredients.split(/_([^_]+)_/) : [];

  return (
    <View style={styles.wrap}>
      {onBack ? (
        <Pressable onPress={onBack} hitSlop={8} style={styles.backRow} accessibilityRole="button">
          <Text style={styles.backText}>‹ {t.common.back}</Text>
        </Pressable>
      ) : null}
      <View style={styles.productRow}>
        {product.imageUrl ? (
          <View style={styles.imageWrap}>
            <Image source={{ uri: product.imageUrl }} style={styles.productImage} resizeMode="contain" />
          </View>
        ) : null}
        <View style={styles.productText}>
          {product.brand ? <Text style={styles.productBrand}>{product.brand}</Text> : null}
          <Text style={styles.productName}>{product.name}</Text>
          {product.size ? <Text style={styles.productSize}>{product.size}</Text> : null}
        </View>
      </View>

      <HealthScoreCard health={health} />

      {health.sugar ? <SugarCard sugar={health.sugar} level={health.sugarLevel} /> : null}
      {health.proteinPer100kcal !== undefined ? <ProteinScoreCard per100kcal={health.proteinPer100kcal} /> : null}

      {onOpenProduct ? (
        <HealthierAlternatives product={product} score={health.score} onOpen={onOpenProduct} />
      ) : null}

      {health.additives && health.additives.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{h.additives}</Text>
          {health.additives.map((code) => {
            const name = additiveName(code, language);
            return (
              <View key={code} style={styles.additiveRow}>
                <View style={styles.additiveDot} />
                <Text style={styles.additiveText}>{name ? `${name} (${code})` : code}</Text>
              </View>
            );
          })}
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>{h.ingredients}</Text>
        {ingredients ? (
          <>
            <Text style={styles.ingredients} numberOfLines={foldable && !expanded ? 6 : undefined}>
              {parts.map((part, i) =>
                i % 2 === 1 ? (
                  <Text key={i} style={styles.allergen}>
                    {part}
                  </Text>
                ) : (
                  part
                )
              )}
            </Text>
            {foldable && (
              <Pressable onPress={() => setExpanded((v) => !v)} hitSlop={8}>
                <Text style={styles.more}>{expanded ? h.showLess : h.showMore}</Text>
              </Pressable>
            )}
          </>
        ) : (
          <Text style={styles.noIngredients}>{h.noIngredients}</Text>
        )}
      </View>

      <Text style={styles.source}>{h.source}</Text>

      <Pressable style={({ pressed }) => [styles.scanButton, pressed && styles.pressed]} onPress={onScanAnother}>
        <Text style={styles.scanText}>{h.scanAnother}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  backRow: { alignSelf: 'flex-start' },
  backText: { fontSize: 16, fontWeight: '600', color: colors.primaryDark },
  productRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  imageWrap: {
    width: 76,
    height: 76,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  productImage: { width: 68, height: 68 },
  productText: { flex: 1, gap: 2 },
  productBrand: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  productName: { fontSize: 20, fontWeight: '700', color: colors.text },
  productSize: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTitle: { fontSize: 17, fontWeight: '600', color: colors.text },
  additiveRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 4 },
  additiveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#EE8100' },
  additiveText: { fontSize: 15, fontWeight: '600', color: colors.text, flex: 1 },
  ingredients: { fontSize: 14, lineHeight: 20, color: colors.text },
  allergen: { fontWeight: '600' },
  more: { fontSize: 14, fontWeight: '600', color: colors.primaryDark },
  noIngredients: { fontSize: 14, color: colors.textMuted },
  source: { fontSize: 11, color: colors.textMuted, textAlign: 'center' },
  scanButton: {
    backgroundColor: colors.ink,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanText: { color: colors.white, fontWeight: '600', fontSize: 17 },
  pressed: { opacity: 0.7 },
});
