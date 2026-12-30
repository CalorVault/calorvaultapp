import React from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ChevronIcon } from '../components/CommunityIcons';
import { useApp } from '../context/AppContext';
import { RECIPES } from '../data/recipes';
import { allPhotoCredits, usedLicences } from '../data/recipePhotos';
import { colors, spacing } from '../theme';

// The recipe photos are Creative Commons, so each photographer is credited
// here, on a page of its own reached from the bottom of Settings. Tapping a
// photo opens the original; the licences are linked underneath.
export function PhotoCreditsScreen() {
  const { t } = useApp();
  const names = new Map(RECIPES.map((r) => [r.id, r.name]));
  const credits = allPhotoCredits();
  const licences = usedLicences();
  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container}>
      <View style={styles.card}>
        {credits.map(({ recipeId, credit }, i) => (
          <Pressable
            key={recipeId}
            onPress={() => Linking.openURL(credit.url)}
            style={({ pressed }) => [styles.row, i > 0 && styles.rowDivider, pressed && styles.pressed]}
            accessibilityRole="link"
          >
            <Text style={styles.recipe}>{names.get(recipeId) ?? recipeId}</Text>
            <Text style={styles.credit}>
              {credit.author} · {credit.license}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.note}>{t.settings.photoCreditsNote}</Text>

      <Text style={styles.sectionLabel}>{t.settings.licences}</Text>
      <View style={styles.card}>
        {licences.map(({ name, url }, i) => (
          <Pressable
            key={name}
            onPress={() => Linking.openURL(url)}
            style={({ pressed }) => [styles.licenceRow, i > 0 && styles.rowDivider, pressed && styles.pressed]}
            accessibilityRole="link"
          >
            <Text style={styles.licence}>{name}</Text>
            <ChevronIcon color="#C4C4C7" />
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.background },
  container: { padding: spacing.md, paddingBottom: spacing.xl * 2 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  row: { paddingHorizontal: spacing.md, paddingVertical: 12 },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.surfaceAlt },
  recipe: { color: colors.text, fontSize: 15, fontWeight: '500' },
  credit: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  note: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 8,
    marginHorizontal: spacing.md,
  },
  sectionLabel: {
    color: colors.textMuted,
    fontSize: 13,
    textTransform: 'uppercase',
    letterSpacing: 0.2,
    marginTop: spacing.lg,
    marginBottom: 7,
    marginLeft: spacing.md,
  },
  licenceRow: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  licence: { color: colors.text, fontSize: 15, fontWeight: '500' },
});
