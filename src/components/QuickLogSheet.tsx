import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LogoScanFrame } from './FlameLogo';
import { GradientCard, SHADED_GRADIENT } from './GradientCard';
import { IconBadge } from './IconBadge';
import { MicIcon, PlanDayIcon, SearchIcon } from './NavIcons';
import { useApp } from '../context/AppContext';
import { LogFoodTab } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSelect: (tab: LogFoodTab, opts?: { autoStartVoice?: boolean }) => void;
}

const BADGE_SIZE = 46;
// The tab bar's height above the phone's safe area: the menu floats just above it.
const TAB_BAR_HEIGHT = 50;
// The cards are shaded, so the orange-and-white icons sit on a soft frosted square.
const BADGE_BG = 'rgba(255,255,255,0.08)';

// The "+" menu: four dark shaded boxes floating just above the tab bar, each
// with its icon and name in the middle. Scan comes first.
export function QuickLogSheet({ visible, onClose, onSelect }: Props) {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={[styles.backdrop, { paddingBottom: insets.bottom + TAB_BAR_HEIGHT + spacing.md }]}
        onPress={onClose}
        accessibilityLabel={t.common.close}
      >
        <View style={styles.grid}>
          <Tile
            badge={<LogoScanFrame size={BADGE_SIZE} glyphScale={0.38} background={BADGE_BG} />}
            label={t.quickLog.scan}
            onPress={() => onSelect('camera')}
          />
          <Tile
            badge={<IconBadge Icon={MicIcon} size={BADGE_SIZE} background={BADGE_BG} />}
            label={t.quickLog.voiceTitle}
            onPress={() => onSelect('voice', { autoStartVoice: true })}
          />
          <Tile
            badge={<IconBadge Icon={SearchIcon} size={BADGE_SIZE} background={BADGE_BG} />}
            label={t.quickLog.search}
            onPress={() => onSelect('manual')}
          />
          <Tile
            badge={<IconBadge Icon={PlanDayIcon} size={BADGE_SIZE} background={BADGE_BG} />}
            label={t.quickLog.previousMeal}
            onPress={() => onSelect('recent')}
          />
        </View>
      </Pressable>
    </Modal>
  );
}

function Tile({ badge, label, onPress }: { badge: React.ReactNode; label: string; onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.tileShadow, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <GradientCard style={styles.tile} stops={SHADED_GRADIENT}>
        {badge}
        <Text
          style={styles.tileLabel}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          maxFontSizeMultiplier={1.2}
        >
          {label}
        </Text>
      </GradientCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.md,
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tileShadow: {
    width: '48%',
    flexGrow: 1,
    borderRadius: radius.lg,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 6,
  },
  tile: {
    flexGrow: 1,
    borderRadius: radius.lg,
    paddingVertical: 18,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    gap: 10,
  },
  tileLabel: { color: colors.white, fontSize: 15, fontWeight: '700', textAlign: 'center' },
});
