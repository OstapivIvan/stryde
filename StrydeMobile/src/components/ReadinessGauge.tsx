import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import type { ReadinessLabel, FatigueLabel } from '../types';

interface Props {
  score: number;            // 0–100
  label: ReadinessLabel;
  size?: number;
}

const LABEL_CONFIG: Record<ReadinessLabel, { color: string; text: string }> = {
  very_low: { color: '#EF4444', text: 'Very Low' },
  low:      { color: '#F97316', text: 'Low' },
  moderate: { color: '#EAB308', text: 'Moderate' },
  high:     { color: '#22C55E', text: 'High' },
  optimal:  { color: '#06B6D4', text: 'Optimal' },
};

export function ReadinessGauge({ score, label, size = 120 }: Props) {
  const config = LABEL_CONFIG[label] ?? LABEL_CONFIG.moderate;

  return (
    <View style={[styles.container, { width: size, height: size, borderRadius: size / 2 }]}>
      <View
        style={[
          styles.ring,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: config.color,
            borderWidth: size * 0.07,
          },
        ]}
      />
      <View style={styles.inner}>
        <Text style={[styles.score, { fontSize: size * 0.28, color: config.color }]}>
          {Math.round(score)}
        </Text>
        <Text style={[styles.label, { fontSize: size * 0.11, color: config.color }]}>
          {config.text}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  ring: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  inner: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  score: {
    fontWeight: '700',
    lineHeight: undefined,
  },
  label: {
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 2,
  },
});
