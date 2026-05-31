import React, { useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  ActivityIndicator, Alert, Modal, TextInput,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { programsApi, enrollmentsApi } from '../../src/services/api';
import { Card } from '../../src/components/Card';
import { Button } from '../../src/components/Button';
import { COLORS } from '../../src/constants';
import type { DayDto, TaskDto } from '../../src/types/programs';
import { TaskType, EnrollmentStatus } from '../../src/types/programs';

const TASK_ICON: Record<number, string> = {
  [TaskType.Cardio]: '🏃',
  [TaskType.Strength]: '🏋️',
  [TaskType.Flexibility]: '🧘',
  [TaskType.Rest]: '😴',
};

function TaskRow({ task }: { task: TaskDto }) {
  const icon = TASK_ICON[task.taskType] ?? '•';
  const details: string[] = [];
  if (task.targetDurationMinutes) details.push(`${task.targetDurationMinutes} min`);
  if (task.targetDistanceKm) details.push(`${task.targetDistanceKm} km`);
  if (task.targetRpe) details.push(`RPE ${task.targetRpe}`);
  if (task.sets && task.reps) details.push(`${task.sets}×${task.reps}`);
  if (task.targetWeightKg) details.push(`${task.targetWeightKg} kg`);
  if (task.targetStrengthRpe) details.push(`RPE ${task.targetStrengthRpe}`);

  return (
    <View style={styles.taskRow}>
      <Text style={styles.taskIcon}>{icon}</Text>
      <View style={styles.taskBody}>
        <Text style={styles.taskName}>{task.exerciseName ?? task.taskTypeName}</Text>
        {details.length > 0 && <Text style={styles.taskMeta}>{details.join(' · ')}</Text>}
        {task.notes && <Text style={styles.taskNotes}>{task.notes}</Text>}
      </View>
    </View>
  );
}

function DayBlock({ day }: { day: DayDto }) {
  const [open, setOpen] = useState(false);
  if (day.isRestDay) {
    return (
      <View style={styles.dayBlock}>
        <Text style={styles.dayLabel}>Day {day.dayNumber} — Rest 😴</Text>
        {day.notes && <Text style={styles.dayNotes}>{day.notes}</Text>}
      </View>
    );
  }
  return (
    <View style={styles.dayBlock}>
      <TouchableOpacity onPress={() => setOpen(p => !p)} style={styles.dayHeader}>
        <Text style={styles.dayLabel}>Day {day.dayNumber}</Text>
        <Text style={styles.dayCount}>{day.tasks.length} tasks {open ? '▲' : '▼'}</Text>
      </TouchableOpacity>
      {day.notes && <Text style={styles.dayNotes}>{day.notes}</Text>}
      {open && day.tasks.map(t => <TaskRow key={t.id} task={t} />)}
    </View>
  );
}

export default function ProgramDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const [enrollModal, setEnrollModal] = useState(false);
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [autoScale, setAutoScale] = useState(true);

  const { data: program, isLoading } = useQuery({
    queryKey: ['program', id],
    queryFn: () => programsApi.get(Number(id)),
  });

  const { data: enrollments } = useQuery({
    queryKey: ['enrollments'],
    queryFn: () => enrollmentsApi.list(),
  });

  const myEnrollment = enrollments?.find(e => e.programId === Number(id));
  const hasActive = enrollments?.some(e => e.status === EnrollmentStatus.Active);

  const enrollMutation = useMutation({
    mutationFn: () => enrollmentsApi.enroll({ programId: Number(id), startDate, autoScaleEnabled: autoScale }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      setEnrollModal(false);
      Alert.alert('Enrolled!', 'You have been enrolled in this program.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => programsApi.delete(Number(id)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['programs'] });
      router.back();
    },
  });

  if (isLoading) return <ActivityIndicator color={COLORS.primary} style={{ marginTop: 60 }} />;
  if (!program) return <Text style={styles.empty}>Program not found.</Text>;

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => Alert.alert('Delete', 'Delete this program?', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: () => deleteMutation.mutate() },
          ])}
        >
          <Text style={styles.deleteText}>Delete</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.title}>{program.name}</Text>
      {program.goal && <Text style={styles.goal}>{program.goal}</Text>}
      {program.description && <Text style={styles.desc}>{program.description}</Text>}
      <Text style={styles.meta}>{program.durationWeeks} weeks planned · {program.weekCount} weeks configured</Text>

      {myEnrollment ? (
        <Card style={styles.enrolledCard}>
          <Text style={styles.enrolledLabel}>You are enrolled</Text>
          <Text style={styles.enrolledMeta}>
            Week {myEnrollment.currentWeek} / {myEnrollment.programDurationWeeks} · Day {myEnrollment.currentDay} · {myEnrollment.statusName}
          </Text>
          {myEnrollment.status === EnrollmentStatus.Active && (
            <TouchableOpacity onPress={() => router.push(`/programs/enrollment/${myEnrollment.id}`)}>
              <Text style={styles.viewEnroll}>View enrollment →</Text>
            </TouchableOpacity>
          )}
        </Card>
      ) : (
        <Button
          title={hasActive ? 'Already have an active program' : 'Enroll in this program'}
          onPress={() => setEnrollModal(true)}
          disabled={!!hasActive}
          style={styles.enrollBtn}
        />
      )}

      {program.weeks.map(week => (
        <View key={week.id} style={styles.weekSection}>
          <Text style={styles.weekTitle}>Week {week.weekNumber}</Text>
          {week.notes && <Text style={styles.weekNotes}>{week.notes}</Text>}
          {week.days.map(day => <DayBlock key={day.id} day={day} />)}
        </View>
      ))}

      <Modal visible={enrollModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Enroll in {program.name}</Text>

            <Text style={styles.modalLabel}>Start date</Text>
            <TextInput
              style={styles.modalInput}
              value={startDate}
              onChangeText={setStartDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={COLORS.textMuted}
            />

            <TouchableOpacity style={styles.toggleRow} onPress={() => setAutoScale(p => !p)}>
              <View style={[styles.checkbox, autoScale && styles.checkboxOn]} />
              <Text style={styles.toggleLabel}>Enable auto-scale suggestions</Text>
            </TouchableOpacity>
            <Text style={styles.toggleHint}>
              When enabled, the app will suggest load adjustments based on your TSB and RPE. You approve each change.
            </Text>

            <View style={styles.modalButtons}>
              <Button title="Cancel" onPress={() => setEnrollModal(false)} variant="ghost" style={{ flex: 1 }} />
              <Button
                title="Enroll"
                onPress={() => enrollMutation.mutate()}
                loading={enrollMutation.isPending}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 40 },
  header: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  backBtn: {},
  backText: { color: COLORS.primary, fontSize: 16 },
  deleteText: { color: COLORS.danger, fontSize: 16 },
  title: { fontSize: 26, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 6 },
  goal: { fontSize: 15, color: COLORS.primary, marginBottom: 4 },
  desc: { fontSize: 14, color: COLORS.textSecondary, marginBottom: 6 },
  meta: { fontSize: 12, color: COLORS.textMuted, marginBottom: 16 },
  enrolledCard: { marginBottom: 16, borderColor: COLORS.success },
  enrolledLabel: { fontSize: 14, fontWeight: '700', color: COLORS.success, marginBottom: 2 },
  enrolledMeta: { fontSize: 13, color: COLORS.textSecondary, marginBottom: 6 },
  viewEnroll: { color: COLORS.primary, fontWeight: '600' },
  enrollBtn: { marginBottom: 20 },
  weekSection: { marginBottom: 16 },
  weekTitle: { fontSize: 17, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 4 },
  weekNotes: { fontSize: 13, color: COLORS.textSecondary, marginBottom: 6 },
  dayBlock: { backgroundColor: COLORS.surface, borderRadius: 10, padding: 12, marginBottom: 6 },
  dayHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dayLabel: { fontSize: 14, fontWeight: '600', color: COLORS.textPrimary },
  dayCount: { fontSize: 12, color: COLORS.textMuted },
  dayNotes: { fontSize: 12, color: COLORS.textSecondary, marginTop: 4 },
  taskRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 6, borderTopWidth: 1, borderTopColor: COLORS.border, marginTop: 6 },
  taskIcon: { fontSize: 16, marginRight: 8, marginTop: 1 },
  taskBody: { flex: 1 },
  taskName: { fontSize: 14, fontWeight: '500', color: COLORS.textPrimary },
  taskMeta: { fontSize: 12, color: COLORS.primary, marginTop: 1 },
  taskNotes: { fontSize: 12, color: COLORS.textMuted, marginTop: 1 },
  empty: { color: COLORS.textMuted, textAlign: 'center', marginTop: 80, fontSize: 16 },
  // Modal
  modalOverlay: { flex: 1, backgroundColor: '#000a', justifyContent: 'flex-end' },
  modalBox: { backgroundColor: COLORS.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24 },
  modalTitle: { fontSize: 20, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 16 },
  modalLabel: { fontSize: 13, color: COLORS.textSecondary, marginBottom: 4 },
  modalInput: {
    backgroundColor: COLORS.background, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border,
    padding: 12, color: COLORS.textPrimary, marginBottom: 16, fontSize: 15,
  },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  checkbox: { width: 20, height: 20, borderRadius: 4, borderWidth: 2, borderColor: COLORS.primary },
  checkboxOn: { backgroundColor: COLORS.primary },
  toggleLabel: { fontSize: 14, color: COLORS.textPrimary, fontWeight: '600' },
  toggleHint: { fontSize: 12, color: COLORS.textMuted, marginBottom: 20 },
  modalButtons: { flexDirection: 'row', gap: 12 },
});
