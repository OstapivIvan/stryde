import React, { useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Alert, Switch } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { workoutsApi } from '../../src/services/api';
import { Input } from '../../src/components/Input';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { COLORS, WORKOUT_TYPE_LABELS } from '../../src/constants';
import { WorkoutType } from '../../src/types';
import { TouchableOpacity } from 'react-native';

export default function CreateWorkoutScreen() {
  const router = useRouter();
  const qc = useQueryClient();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [workoutType, setWorkoutType] = useState<WorkoutType>(WorkoutType.Running);
  const [plannedDuration, setPlannedDuration] = useState('');
  const [isTemplate, setIsTemplate] = useState(false);

  const mutation = useMutation({
    mutationFn: () =>
      workoutsApi.create({
        name,
        description: description || undefined,
        workoutType,
        plannedDurationMinutes: plannedDuration ? parseInt(plannedDuration) : undefined,
        isTemplate,
      }),
    onSuccess: ({ id }) => {
      qc.invalidateQueries({ queryKey: ['workouts'] });
      router.replace(`/workouts/${id}`);
    },
    onError: () => Alert.alert('Error', 'Failed to create workout'),
  });

  const handleCreate = () => {
    if (!name.trim()) {
      Alert.alert('Validation', 'Name is required');
      return;
    }
    mutation.mutate();
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.container}>
      <Input label="Workout Name *" value={name} onChangeText={setName} placeholder="e.g. Morning Run" />
      <Input label="Description" value={description} onChangeText={setDescription} placeholder="Optional" multiline numberOfLines={3} style={{ height: 80, textAlignVertical: 'top' }} />

      <Text style={styles.label}>Workout Type</Text>
      <View style={styles.typeGrid}>
        {Object.entries(WORKOUT_TYPE_LABELS).map(([key, label]) => (
          <TouchableOpacity
            key={key}
            style={[styles.typeChip, workoutType === Number(key) && styles.typeChipActive]}
            onPress={() => setWorkoutType(Number(key) as WorkoutType)}
          >
            <Text style={[styles.typeChipText, workoutType === Number(key) && styles.typeChipTextActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Input
        label="Planned Duration (min)"
        value={plannedDuration}
        onChangeText={setPlannedDuration}
        keyboardType="numeric"
        placeholder="e.g. 60"
      />

      <Card style={styles.toggleRow}>
        <Text style={styles.toggleLabel}>Save as Template</Text>
        <Switch
          value={isTemplate}
          onValueChange={setIsTemplate}
          trackColor={{ false: COLORS.border, true: COLORS.primary }}
          thumbColor="#fff"
        />
      </Card>

      <Button title="Create Workout" onPress={handleCreate} loading={mutation.isPending} style={{ marginTop: 16 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  container: { padding: 16, paddingBottom: 40 },
  label: { color: COLORS.textSecondary, fontSize: 13, marginBottom: 8, fontWeight: '500' },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  typeChip: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8 },
  typeChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  typeChipText: { color: COLORS.textSecondary, fontSize: 13 },
  typeChipTextActive: { color: '#fff', fontWeight: '600' },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  toggleLabel: { color: COLORS.textPrimary, fontSize: 15 },
});
