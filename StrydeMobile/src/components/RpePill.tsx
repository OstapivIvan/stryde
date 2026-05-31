import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { getRpeColors } from '../constants';

interface RpePillProps {
  value: number;
  size?: 'sm' | 'md';
}

export function RpePill({ value, size = 'sm' }: RpePillProps) {
  const { bg, fg } = getRpeColors(value);
  const small = size === 'sm';
  if (!value || value === 0) return null;
  return (
    <View style={[
      styles.pill,
      { backgroundColor: bg },
      small ? styles.sm : styles.md,
    ]}>
      <Text style={[styles.text, { color: fg }, small ? styles.textSm : styles.textMd]}>
        RPE {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill:    { borderRadius: 999, alignSelf: 'flex-start' },
  sm:      { paddingHorizontal: 9, paddingVertical: 4 },
  md:      { paddingHorizontal: 12, paddingVertical: 6 },
  text:    { fontWeight: '700' },
  textSm:  { fontSize: 11 },
  textMd:  { fontSize: 13 },
});
