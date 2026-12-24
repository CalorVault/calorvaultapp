import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LogoScanFrame } from './FlameLogo';
import { MicIcon, PlanDayIcon, SearchIcon } from './NavIcons';
import { useApp } from '../context/AppContext';
import { LogFoodTab } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSelect: (tab: LogFoodTab, opts?: { autoStartVoice?: boolean }) => void;
}

const ICON_SIZE = 40;

// The "+" menu: a white sheet from the bottom with the four ways to log food.
export function QuickLogSheet({ visible, onClose, onSelect }: Props) {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t.common.close}>
        <Pressable style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
          <View style={styles.handle} />
          <Text style={styles.title}>{t.nav.logFood}</Text>
          <View style={styles.grid}>
            <Option
              icon={<LogoScanFrame size={ICON_SIZE} glyphScale={0.38} background={colors.ink} />}
              label={t.quickLog.scan}
              onPress={() => onSelect('camera')}
            />
            <Option
              icon={
                <View style={styles.iconWell}>
                  <MicIcon size={20} color={colors.ink} />
                </View>
              }
              label={t.quickLog.voiceTitle}
              onPress={() => onSelect('voice', { autoStartVoice: true })}
            />
            <Option
              icon={
                <View style={styles.iconWell}>
                  <SearchIcon size={20} color={colors.ink} />
                </View>
              }
              label={t.quickLog.search}
              onPress={() => onSelect('manual')}
            />
            <Option
              icon={
                <View style={styles.iconWell}>
                  <PlanDayIcon size={20} color={colors.ink} />
                </View>
              }
              label={t.quickLog.previousMeal}
              onPress={() => onSelect('recent')}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Option({ icon, label, onPress }: { icon: React.ReactNode; label: string; onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.option, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {icon}
      <Text style={styles.optionLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderCurve: 'continuous',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
    marginBottom: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  option: {
    width: '48.5%',
    flexGrow: 1,
    backgroundColor: colors.background,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    padding: spacing.md,
    gap: 12,
  },
  pressed: { opacity: 0.6 },
  iconWell: {
    width: ICON_SIZE,
    height: ICON_SIZE,
    borderRadius: ICON_SIZE / 2,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLabel: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
});
