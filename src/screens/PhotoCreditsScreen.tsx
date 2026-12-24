import React from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { RECIPES } from '../data/recipes';
import { allPhotoCredits } from '../data/recipePhotos';
import { colors, spacing } from '../theme';

// The recipe photos are Creative Commons, so each photographer is credited
// here, on a page of its own reached from the bottom of Settings.
export function PhotoCreditsScreen() {
  const names = new Map(RECIPES.map((r) => [r.id, r.name]));
  const credits = allPhotoCredits();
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
});
