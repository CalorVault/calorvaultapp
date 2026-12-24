import React, { useEffect, useRef, useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { colors } from '../theme';

const ITEM_HEIGHT = 48;
const VISIBLE = 5;

interface Props {
  items: string[];
  index: number;
  onChange: (index: number) => void;
  width?: number;
}

// A scroll wheel like the iPhone's own date picker: swipe up or down and the
// row in the middle band is the chosen one.
export function WheelPicker({ items, index, onChange, width = 220 }: Props) {
  const ref = useRef<ScrollView>(null);
  const [live, setLive] = useState(index);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep the wheel on the chosen row when the list changes (e.g. cm -> ft).
  useEffect(() => {
    setLive(index);
    ref.current?.scrollTo({ y: index * ITEM_HEIGHT, animated: false });
  }, [index, items]);

  useEffect(() => () => {
    if (settleTimer.current) clearTimeout(settleTimer.current);
  }, []);

  function indexAt(y: number) {
    return Math.max(0, Math.min(items.length - 1, Math.round(y / ITEM_HEIGHT)));
  }

  function settle(y: number) {
    const i = indexAt(y);
    setLive(i);
    if (i !== index) onChange(i);
  }

  function handleScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const y = e.nativeEvent.contentOffset.y;
    setLive(indexAt(y));
    // The web has no "momentum ended" event, so settle once scrolling stops.
    if (Platform.OS === 'web') {
      if (settleTimer.current) clearTimeout(settleTimer.current);
      settleTimer.current = setTimeout(() => settle(y), 150);
    }
  }

  return (
    <View style={[styles.wrap, { width }]}>
      <View pointerEvents="none" style={styles.band} />
      <ScrollView
        ref={ref}
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM_HEIGHT}
        decelerationRate="fast"
        scrollEventThrottle={16}
        onScroll={handleScroll}
        onMomentumScrollEnd={(e) => settle(e.nativeEvent.contentOffset.y)}
        onScrollEndDrag={(e) => {
          // A slow drag that stops without a flick has no momentum phase.
          if (Math.abs(e.nativeEvent.velocity?.y ?? 0) < 0.05) settle(e.nativeEvent.contentOffset.y);
        }}
        contentOffset={{ x: 0, y: index * ITEM_HEIGHT }}
        contentContainerStyle={{ paddingVertical: ITEM_HEIGHT * Math.floor(VISIBLE / 2) }}
      >
        {items.map((item, i) => {
          const distance = Math.abs(i - live);
          return (
            <View key={item + i} style={styles.item}>
              <Text
                style={[
                  styles.itemText,
                  distance === 0 && styles.itemTextSelected,
                  distance === 1 && styles.itemTextNear,
                  distance >= 2 && styles.itemTextFar,
                ]}
              >
                {item}
              </Text>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { height: ITEM_HEIGHT * VISIBLE, alignSelf: 'center' },
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: ITEM_HEIGHT * Math.floor(VISIBLE / 2),
    height: ITEM_HEIGHT,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: colors.background,
  },
  item: { height: ITEM_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  itemText: { fontSize: 20, fontWeight: '500', color: colors.textMuted, fontVariant: ['tabular-nums'] },
  itemTextSelected: { fontSize: 28, fontWeight: '700', color: colors.text, letterSpacing: -0.4 },
  itemTextNear: { opacity: 0.6 },
  itemTextFar: { opacity: 0.25 },
});
