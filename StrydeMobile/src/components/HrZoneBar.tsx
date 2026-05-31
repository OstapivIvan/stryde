import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

const ZONE_COLORS = ['#93C5DB', '#4FA3C7', '#5DC487', '#F4A93B', '#E5523E'];
const ZONE_LABELS = ['Z1', 'Z2', 'Z3', 'Z4', 'Z5'];

interface HrZoneBarProps {
  /** Percentage for each zone [z1, z2, z3, z4, z5]. Must sum to 100. */
  zones: [number, number, number, number, number];
  height?: number;
  showLabels?: boolean;
}

export function HrZoneBar({ zones, height = 16, showLabels = false }: HrZoneBarProps) {
  const total = zones.reduce((a, b) => a + b, 0) || 1;
  return (
    <View>
      <View style={[styles.track, { height }]}>
        {zones.map((v, i) => (
          <View
            key={i}
            style={{
              flex: v / total,
              backgroundColor: ZONE_COLORS[i],
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {v >= 10 && (
              <Text style={styles.segLabel}>{v}%</Text>
            )}
          </View>
        ))}
      </View>
      {showLabels && (
        <View style={styles.labelRow}>
          {ZONE_LABELS.map(l => (
            <Text key={l} style={styles.zoneLabel}>{l}</Text>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderRadius: 6,
    overflow: 'hidden',
  },
  segLabel: { fontSize: 9, fontWeight: '700', color: '#fff', letterSpacing: 0.4 },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  zoneLabel: { fontSize: 10, fontWeight: '600', color: '#8FAEBC', letterSpacing: 0.4 },
});
