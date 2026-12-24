import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useApp } from '../context/AppContext';
import { useLanguageMode } from '../hooks/useLanguageMode';
import { LANGUAGES } from '../i18n';
import { colors, spacing } from '../theme';

// The language list, opened from Settings: follow the phone, or pick one.
export function LanguageScreen() {
  const { t, language } = useApp();
  const mode = useLanguageMode();

  return (
    <ScrollView style={styles.flex} contentContainerStyle={styles.container}>
      <View style={styles.group}>
        <Option
          title={t.settings.languageAutomatic}
          subtitle={t.settings.languageAutomaticHint}
          selected={mode.automatic}
          onPress={mode.chooseAutomatic}
        />
      </View>
      <View style={[styles.group, styles.list]}>
        {LANGUAGES.map((l, i) => (
          <React.Fragment key={l.code}>
            {i > 0 && <View style={styles.separator} />}
            <Option
              title={l.nativeName}
              selected={!mode.automatic && l.code === language}
              onPress={() => mode.chooseLanguage(l.code)}
            />
          </React.Fragment>
        ))}
      </View>
      <Text style={styles.footer}>{t.settings.languageHint}</Text>
    </ScrollView>
  );
}

function Option({
  title,
  subtitle,
  selected,
  onPress,
}: {
  title: string;
  subtitle?: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      <View style={styles.rowText}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {selected && (
        <Svg width={18} height={18} viewBox="0 0 24 24">
          <Path d="M4.5 12.5l5 5L19.5 7" stroke={colors.accent} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  container: { padding: spacing.md, paddingBottom: spacing.xl * 2 },
  group: { backgroundColor: colors.surface, borderRadius: 14, borderCurve: 'continuous', overflow: 'hidden' },
  list: { marginTop: spacing.lg },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: '#D1D1D6', marginLeft: spacing.md },
  row: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  rowPressed: { backgroundColor: '#E9E9EE' },
  rowText: { flex: 1, gap: 2 },
  title: { color: colors.text, fontSize: 16 },
  subtitle: { color: colors.textMuted, fontSize: 13 },
  footer: { color: colors.textMuted, fontSize: 13, lineHeight: 18, marginTop: 7, marginHorizontal: spacing.md },
});
