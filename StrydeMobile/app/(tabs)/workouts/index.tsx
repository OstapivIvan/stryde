import React from 'react';
import { View, Text, FlatList, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { workoutsApi } from '../../../src/services/api';
import { Card } from '../../../src/components/Card';
import { RADIUS } from '../../../src/constants';
import { useTheme } from '../../../src/hooks/useTheme';
import type { WorkoutDto } from '../../../src/types';

export default function WorkoutsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['workouts'],
    queryFn: () => workoutsApi.list(),
  });

  const renderItem = ({ item }: { item: WorkoutDto }) => (
    <TouchableOpacity onPress={() => router.push(`/workouts/${item.id}`)}>
      <Card style={styles.item}>
        <View style={styles.itemHeader}>
          <Text style={styles.itemName}>{item.name}</Text>
          {item.isTemplate && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>Template</Text>
            </View>
          )}
        </View>
        <Text style={styles.itemMeta}>
          {item.workoutTypeName}
          {item.plannedDate ? ` · ${item.plannedDate}` : ''}
          {item.plannedDurationMinutes ? ` · ${item.plannedDurationMinutes} min` : ''}
        </Text>
        <Text style={styles.itemSessions}>
          {item.sessionCount} session{item.sessionCount !== 1 ? 's' : ''}
        </Text>
      </Card>
    </TouchableOpacity>
  );

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.heading}>Workouts</Text>
        <TouchableOpacity style={styles.addBtn} onPress={() => router.push('/workouts/create')}>
          <Text style={styles.addBtnText}>+ New</Text>
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={data}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          onRefresh={refetch}
          refreshing={isLoading}
          ListEmptyComponent={<Text style={styles.empty}>No workouts yet. Create one!</Text>}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        />
      )}
    </View>
  );
}

const makeStyles = (colors: ReturnType<typeof useTheme>['colors']) => StyleSheet.create({
  root:        { flex: 1, backgroundColor: colors.background },
  header:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, paddingBottom: 8 },
  heading:     { fontSize: 26, fontWeight: '700', color: colors.textPrimary },
  addBtn:      { backgroundColor: colors.primary, borderRadius: RADIUS.sm, paddingHorizontal: 14, paddingVertical: 8 },
  addBtnText:  { color: '#fff', fontWeight: '600', fontSize: 14 },
  list:        { padding: 16, paddingTop: 8 },
  item:        {},
  itemHeader:  { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  itemName:    { fontSize: 16, fontWeight: '600', color: colors.textPrimary, flex: 1 },
  badge:       { backgroundColor: colors.primaryDark, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  badgeText:   { color: '#fff', fontSize: 11, fontWeight: '600' },
  itemMeta:    { fontSize: 13, color: colors.textSecondary },
  itemSessions:{ fontSize: 12, color: colors.textMuted, marginTop: 4 },
  empty:       { color: colors.textMuted, textAlign: 'center', marginTop: 60 },
});
