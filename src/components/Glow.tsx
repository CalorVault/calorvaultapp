import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { colors } from '../theme';

let glowCounter = 0;

/**
 * A soft orange light behind the logo on the brand moments (welcome, rating,
 * free trial). It spreads outside the logo's box without taking up any room.
 */
export function Glow({
  size,
  strength = 0.35,
  children,
}: {
  size: number;
  /** How bright the middle of the light is, 0 to 1. */
  strength?: number;
  children: React.ReactNode;
}) {
  const [id] = useState(() => `glow${glowCounter++}`);
  const spread = size * 3;
  const middle = spread / 2;
  return (
    <View style={{ width: size, height: size }}>
      <View
        pointerEvents="none"
        style={[styles.light, { width: spread, height: spread, left: (size - spread) / 2, top: (size - spread) / 2 }]}
      >
        <Svg width={spread} height={spread}>
          <Defs>
            <RadialGradient
              id={id}
              cx={middle}
              cy={middle}
              r={middle}
              fx={middle}
              fy={middle}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={colors.accent} stopOpacity={strength} />
              <Stop offset="0.35" stopColor={colors.accent} stopOpacity={strength * 0.4} />
              <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={middle} cy={middle} r={middle} fill={`url(#${id})`} />
        </Svg>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  light: { position: 'absolute' },
});
