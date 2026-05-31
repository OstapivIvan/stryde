import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { useTheme } from '../hooks/useTheme';

interface CardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  /** Optional left accent bar (color string) */
  accent?: string;
  padding?: number;
}

export function Card({ children, style, accent, padding = 16 }: CardProps) {
  const { colors, isDark } = useTheme();

  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: colors.border,
          overflow: 'hidden',
          // Subtle shadow — lighter in dark mode
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: isDark ? 0.22 : 0.07,
          shadowRadius: 8,
          elevation: 2,
        },
        style,
      ]}
    >
      {accent && (
        <View style={[styles.accentBar, { backgroundColor: accent }]} />
      )}
      <View style={{ padding, paddingLeft: accent ? padding + 3 : padding }}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  accentBar: {
    position: 'absolute',
    top: 0, left: 0, bottom: 0,
    width: 3,
    borderTopLeftRadius: 14,
    borderBottomLeftRadius: 14,
  },
});
